import {isValidProfile} from '../domain/cutting-profile.js';
import {checkVariantLinks} from '../domain/variants.js';
import {isValidSimulation} from '../domain/simulation.js';
import {SCHEMA_VERSION as VERSION,migratePart,migrateBackup} from '../domain/migrate.js';
const DB='ucp-local',STORES=['projects','materials','stocks','parts','plans','cuttingProfiles','materialVariants','simulations'];
export function openDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,VERSION);req.onupgradeneeded=event=>{const db=req.result;for(const s of STORES)if(!db.objectStoreNames.contains(s))db.createObjectStore(s,{keyPath:'id'});if(event.oldVersion===1){req.transaction.objectStore('parts').openCursor().onsuccess=e=>{const c=e.target.result;if(c){c.update(migratePart(c.value));c.continue();}};}};req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};req.onblocked=()=>reject(new Error('Tutup tab UCP lain, lalu muat ulang'));req.onerror=()=>reject(req.error);});}
export async function all(store){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readonly'),r=tx.objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();tx.onerror=()=>db.close();});}
// Tandai ada perubahan yang belum dibackup (diabaikan di luar browser).
function mark(dirty){try{localStorage.setItem('ucp-dirty',dirty?'1':'0');if(!dirty)localStorage.setItem('ucp-last-backup',String(Date.now()));globalThis.document?.dispatchEvent(new Event('ucp-saved'));}catch{/* penanda cadangan opsional; simpan data tetap berjalan */}}
export const markBackedUp=()=>mark(false);
export async function putMany(data){const db=await openDb(),names=Object.keys(data);return new Promise((resolve,reject)=>{const tx=db.transaction(names,'readwrite');tx.oncomplete=()=>{db.close();mark(true);resolve();};tx.onabort=()=>{db.close();reject(tx.error||new Error('Transaksi penyimpanan dibatalkan'));};try{for(const s of names)for(const row of data[s])tx.objectStore(s).put(row);}catch(err){tx.abort();reject(err);}});}
export async function put(store,value){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(value);tx.oncomplete=()=>{db.close();mark(true);resolve(value);};tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=()=>{db.close();reject(tx.error||new Error('Transaksi penyimpanan dibatalkan'));};});}
export async function remove(store,id){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).delete(id);tx.oncomplete=()=>{db.close();mark(true);resolve();};tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=()=>{db.close();reject(tx.error||new Error('Transaksi penghapusan dibatalkan'));};});}
// Beberapa tulis/hapus lintas store dalam satu transaksi.
export async function change({puts={},dels={}}){const db=await openDb(),names=[...new Set([...Object.keys(puts),...Object.keys(dels)])];return new Promise((resolve,reject)=>{const tx=db.transaction(names,'readwrite');tx.oncomplete=()=>{db.close();mark(true);resolve();};tx.onabort=()=>{db.close();reject(tx.error||new Error('Transaksi penyimpanan dibatalkan'));};try{for(const [s,rows] of Object.entries(puts))for(const row of rows)tx.objectStore(s).put(row);for(const [s,ids] of Object.entries(dels))for(const id of ids)tx.objectStore(s).delete(id);}catch(err){tx.abort();reject(err);}});}
export async function backup(){const data={format:'UCP-BACKUP',schemaVersion:VERSION,createdAt:new Date().toISOString(),stores:{}};for(const s of STORES)data.stores[s]=await all(s);return data;}
// Nilai yang dipakai mesin optimasi harus angka yang masuk akal.
const size=v=>Number.isSafeInteger(v)&&v>0,optional=v=>v===null||v===undefined||size(v),count=(v,min)=>Number.isSafeInteger(v)&&v>=min;
const RULES={
 parts:{lengthUm:size,widthUm:optional,thicknessUm:optional,quantity:v=>count(v,1),edgeL:v=>v===undefined||[1,2].includes(v),edgeW:v=>v===undefined||[1,2].includes(v)},
 stocks:{lengthUm:size,widthUm:optional,thicknessUm:optional,quantity:v=>count(v,0),reservedQty:v=>v===undefined||count(v,0),cost:v=>v===undefined||Number.isFinite(v)&&v>=0}
};
function validateValues(data){
 for(const [store,rules] of Object.entries(RULES))data.stores[store].forEach((row,i)=>{for(const [key,ok] of Object.entries(rules))if(!ok(row[key]))throw new Error(`Nilai ${key} tidak valid pada data ${store} ke-${i+1}`);});
}
// Job dan tanggal yang cacat membuat daftar gagal tampil, jadi ditolak sebelum menimpa data.
const date=v=>typeof v==='string'&&!Number.isNaN(Date.parse(v)),num=v=>Number.isFinite(v)&&v>=0;
function validatePlans({plans,projects}){
 projects.forEach((p,i)=>{if(p.createdAt!==undefined&&!date(p.createdAt))throw new Error(`Tanggal proyek ke-${i+1} tidak valid`);});
 plans.forEach((p,i)=>{const r=p.result,ok=date(p.createdAt)&&(p.kind==='1d'||p.kind==='2d')&&r&&r.stock&&Array.isArray(p.kind==='1d'?r.bars:r.sheets)&&Array.isArray(r.unplaced)&&r.metrics&&Object.values(r.metrics).every(num)&&(!p.applied||Array.isArray(p.applied.used)&&Array.isArray(p.applied.added)&&p.applied.used.every(u=>num(u?.quantity)))&&(!p.approved||date(p.approved.at));if(!ok)throw new Error(`Data job ke-${i+1} tidak valid`);});
}
function validateBackup(data){
 if(data?.format!=='UCP-BACKUP'||data.schemaVersion!==VERSION||!data.stores||typeof data.stores!=='object')throw new Error('Format backup atau versi schema tidak didukung');
 for(const s of STORES){const rows=data.stores[s];if(!Array.isArray(rows))throw new Error(`Data ${s} tidak valid`);const ids=new Set();for(let i=0;i<rows.length;i++){const row=rows[i];if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.id!=='string'||!row.id.trim())throw new Error(`Record ${s} ke-${i+1} tanpa id yang valid`);if(ids.has(row.id))throw new Error(`ID duplikat pada data ${s}: ${row.id}`);ids.add(row.id);}}
}
export async function restore(data){
 // Validate the complete payload before opening a write transaction. A rejected
 // backup must never clear or partially replace the currently stored data.
 data=migrateBackup(data);
 validateBackup(data);
 validateValues(data);
 validatePlans(data.stores);
 data.stores.cuttingProfiles.forEach((row,i)=>{if(!isValidProfile(row))throw new Error(`Data profil potong ke-${i+1} tidak valid`);});
 checkVariantLinks(data.stores);
 data.stores.simulations.forEach((row,i)=>{if(!isValidSimulation(row))throw new Error(`Data simulasi ke-${i+1} tidak valid`);});
 const db=await openDb();try{await new Promise((resolve,reject)=>{let tx;try{tx=db.transaction(STORES,'readwrite');}catch(err){reject(err);return;}tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Restore gagal'));tx.onabort=()=>reject(tx.error||new Error('Restore dibatalkan'));// Lemparan sinkron harus membatalkan transaksi, kalau tidak clear() ikut tersimpan.
  try{for(const s of STORES){const os=tx.objectStore(s);os.clear();for(const row of data.stores[s])os.put(row);}}catch(err){tx.abort();reject(err);}});}finally{db.close();}
}
// Baca dan tulis stok + hasil dalam satu transaksi: berhasil semua atau tidak sama sekali.
export async function updateInventory(planId,change){const db=await openDb();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(['stocks','plans','parts'],'readwrite'),stocks=tx.objectStore('stocks'),plans=tx.objectStore('plans');let out,failure;const s=stocks.getAll(),p=plans.getAll(),parts=tx.objectStore('parts').getAll();parts.onsuccess=()=>{try{out=change(p.result.find(x=>x.id===planId),s.result,p.result,parts.result);for(const row of out.stocks)stocks.put(row);for(const gone of out.removed||[])stocks.delete(gone);plans.put(out.plan);}catch(err){failure=err;tx.abort();}};tx.oncomplete=()=>{mark(true);resolve(out);};tx.onabort=()=>reject(failure||tx.error||new Error('Perubahan stok dibatalkan'));});}finally{db.close();}}
