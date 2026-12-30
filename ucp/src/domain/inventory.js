// Sisa potongan, rincian biaya, dan penerapan hasil ke stok.
import {cutOf} from './cutting-profile.js';
const units=r=>r.bars||r.sheets||[];
// Daftar tebal (µm) yang dimiliki stok satu material dan jenis; stok tanpa tebal tidak dihitung.
export const thicknessesOf=(stocks,materialId,panel)=>[...new Set(stocks.filter(s=>s.materialId===materialId&&Boolean(s.widthUm)===panel&&s.thicknessUm).map(s=>s.thicknessUm))].sort((a,b)=>a-b);
// Ukuran per unit: total, part, ruang bebas (calon sisa), dan kerf.
function measure(result,u){
 const {trim,kerf=0}=cutOf(result.stock,u);
 if(u.items){const L=u.stock.length,free=Math.max(0,L-trim-u.usedUm-kerf),used=u.items.reduce((n,i)=>n+i.lengthUm,0);return {total:L,used,kerf:L-trim-used-free,free:free?[{lengthUm:free,widthUm:null}]:[]};}
 const {width:W,height:H}=u.stock,used=u.placements.reduce((n,p)=>n+(p.area??p.width*p.height),0),rects=u.offcuts||[],freeArea=rects.reduce((n,f)=>n+f.w*f.h,0);
 return {total:W*H,used,kerf:u.offcuts&&!u.strip?(W-2*trim)*(H-2*trim)-used-freeArea:0,free:rects.map(f=>({lengthUm:f.h,widthUm:f.w}))};
}
// Sisa minimum milik material dicatat di hasil saat dihitung; tanpa itu (job lama) memakai nilai umum.
export const minFor=(result,minUm)=>result.stock?.minRemnant!=null?result.stock.minRemnant||1:minUm;
export function stampMaterial(result,material){if(result?.stock)for(const [from,to] of [['minRemnantUm','minRemnant'],['endAllowUm','endAllow'],['tolUm','tol'],['grade','grade'],['edging','edging'],['edgingPrice','edgingPrice'],['edgingThicknessUm','edgeThick']])if(material?.[from]!=null)result.stock[to]=material[from];return result;}
// End allowance: tambahan panjang potong per part, ukuran jadi tetap. Bentuk L, lingkaran, dan poligon tidak ditambah.
// Edging: edgeL = jumlah sisi searah panjang part yang diedging (0–2), edgeW = searah lebar.
// Bila tebal edging material diisi, ukuran potong dikurangi agar ukuran jadi tetap.
const edged=(part,material)=>!part.shape&&Boolean(part.edgeL||part.edgeW)&&material?.edgingThicknessUm||0;
const positive=(v,part)=>{if(!(v>0))throw new Error(`Part "${part.name}": tebal edging melebihi ukuran part`);return v;};
export const cutLength=(part,material)=>part.shape?part.lengthUm:positive(part.lengthUm+(material?.endAllowUm||0)-(part.edgeW||0)*edged(part,material),part);
export const cutWidth=(part,material)=>part.widthUm&&!part.shape?positive(part.widthUm-(part.edgeL||0)*edged(part,material),part):part.widthUm;
// Kerf X = jarak menyamping (arah lebar stok), Y = memanjang. Hanya dikirim bila diisi.
export const axisKerfOf=m=>({...(m?.kerfXUm!=null&&{kerfX:m.kerfXUm}),...(m?.kerfYUm!=null&&{kerfY:m.kerfYUm})});
export const allowParts=(parts,material)=>material?.endAllowUm||material?.edgingThicknessUm?parts.map(p=>({...p,lengthUm:cutLength(p,material),widthUm:cutWidth(p,material)})):parts;
const usable=(f,min)=>f.lengthUm>=min&&(f.widthUm===null||f.widthUm>=min);
const area=f=>f.lengthUm*(f.widthUm??1);
// Rincian per batang/lembar: luas (atau panjang) part, kerf, sisa layak, dan limbah, beserta nilainya.
export function unitWaste(result,minUm){
 minUm=minFor(result,minUm);
 // Hasil lama tanpa data stok per unit memakai ukuran stok job.
 return units(result).map(x=>x.stock?x:{...x,stock:result.stock}).map(u=>{
  const m=measure(result,u),keep=m.free.filter(f=>usable(f,minUm)),kept=keep.reduce((n,f)=>n+area(f),0),waste=Math.max(0,m.total-m.used-kept-m.kerf),rate=(u.cost||0)/m.total;
  return {bar:Boolean(u.items),name:u.stockName||'',total:m.total,used:m.used,kerf:m.kerf,kept,waste,keep,cost:{used:rate*m.used,kerf:rate*m.kerf,kept:rate*kept,waste:rate*waste,total:u.cost||0}};
 });
}
export function costing(result,minUm){
 minUm=minFor(result,minUm);
 const c={material:0,parts:0,remnant:0,kerf:0,waste:0};
 for(const u of units(result)){
  if(!u.stock)continue;const m=measure(result,u),rate=(u.cost||0)/m.total,keep=m.free.filter(f=>usable(f,minUm)).reduce((n,f)=>n+area(f),0);
  c.material+=u.cost||0;c.parts+=rate*m.used;c.remnant+=rate*keep;c.kerf+=rate*m.kerf;c.waste+=rate*(m.total-m.used-keep-m.kerf);
 }
 return c;
}
// Unit yang dicadangkan untuk proyek lain tidak boleh dipakai. Tanpa proyek = semua cadangan dikecualikan.
const heldBy=(s,projectId)=>s.reservedQty&&s.reservedProjectId!==projectId?Math.min(s.reservedQty,s.quantity):0;
export const available=(stocks,projectId)=>stocks.map(s=>heldBy(s,projectId)?{...s,quantity:s.quantity-heldBy(s,projectId)}:s);
export const heldUnits=(stocks,projectId,materialIds)=>stocks.filter(s=>materialIds.includes(s.materialId)).reduce((n,s)=>n+heldBy(s,projectId),0);
const release=s=>{if(!s.reservedQty){delete s.reservedQty;delete s.reservedProjectId;}return s;};
export function applyPlan(plan,stocks,minUm,makeId,now=new Date().toISOString()){
 if(!plan)throw new Error('Simpan hasil terlebih dahulu');
 if(plan.applied)throw new Error('Hasil ini sudah diterapkan');
 if(plan.fromSimulation)throw new Error('Job dari simulasi: untuk mengurangi stok, isi Persediaan lalu hitung ulang proyek.');
 const changed=new Map(),added=[],used=new Map(),list=units(plan.result);
 minUm=minFor(plan.result,minUm);
 if(!list.length||list.some(u=>!u.stockId))throw new Error('Hasil lama tidak bisa diterapkan. Jalankan optimasi ulang.');
 for(const u of list){
  const s=changed.get(u.stockId)||{...stocks.find(x=>x.id===u.stockId)};
  const same=u.items?s.lengthUm===u.stock.length&&!s.widthUm:s.lengthUm===u.stock.height&&s.widthUm===u.stock.width;
  if(!s.id&&String(u.stockId).startsWith('beli-'))throw new Error('Bahan job ini belum ada di Persediaan. Tekan "Sudah dibeli" dulu.');
  if(!s.id||!same||u.variantId&&s.variantId!==u.variantId||u.thicknessUm&&s.thicknessUm!==u.thicknessUm)throw new Error('Stok sudah berubah atau dihapus. Jalankan optimasi ulang.');
  if(s.quantity<1)throw new Error(`Jumlah stok "${s.name}" tidak cukup`);
  if(s.quantity-heldBy(s,plan.projectId)<1)throw new Error(`Stok "${s.name}" dicadangkan untuk proyek lain. Jalankan optimasi ulang.`);
  const own=Boolean(s.reservedQty)&&s.reservedProjectId===plan.projectId;if(own){s.reservedQty--;release(s);}
  s.quantity--;changed.set(s.id,s);
  const entry=used.get(s.id)||{stockId:s.id,name:s.name,quantity:0};entry.quantity++;if(own)entry.reserved=(entry.reserved||0)+1;used.set(s.id,entry);
  const m=measure(plan.result,u);
  for(const f of m.free.filter(f=>usable(f,minUm)))added.push({id:makeId(),materialId:s.materialId,name:s.remnant?s.name:`Sisa ${s.name}`,...f,thicknessUm:s.thicknessUm??null,quantity:1,cost:Math.round((u.cost||0)*area(f)/m.total),remnant:true,fromPlanId:plan.id,...(s.variantId&&{variantId:s.variantId}),...(s.lot&&{lot:s.lot}),...(s.supplier&&{supplier:s.supplier})});
 }
 return {stocks:[...changed.values(),...added],plan:{...plan,applied:{at:now,used:[...used.values()],added:added.map(({name,lengthUm,widthUm})=>({name,lengthUm,widthUm}))}}};
}

const pieces=(plan,partId)=>units(plan.result).flatMap(u=>u.items||u.placements).filter(x=>x.partId===partId).length;
// Job berbeda untuk part yang sama tidak boleh mengurangi stok melebihi jumlah part.
export function assertNotCutTwice(plan,plans,parts){
 for(const p of parts){
  const now=pieces(plan,p.id);if(!now)continue;
  const done=plans.filter(x=>x.id!==plan.id&&x.applied),cut=done.reduce((n,x)=>n+pieces(x,p.id),0);
  if(cut&&cut+now>p.quantity)throw new Error(`Part "${p.name}" sudah dipotong ${cut} dari ${p.quantity} lewat job "${done.find(x=>pieces(x,p.id)).name}". Batalkan penerapan job itu dulu, atau Salin proyek untuk potong ulang.`);
 }
}
// Kebalikan applyPlan: stok utuh dikembalikan, sisa dari job ini dihapus. Ditolak bila sisa sudah berubah.
export function revertPlan(plan,stocks,now=new Date().toISOString()){
 if(!plan?.applied)throw new Error('Hasil ini belum diterapkan');
 const {used,added,at}=plan.applied,mine=stocks.filter(s=>s.fromPlanId===plan.id),left=[...mine];
 for(const a of added){
  const i=left.findIndex(s=>s.quantity===1&&s.lengthUm===a.lengthUm&&(s.widthUm??null)===(a.widthUm??null));
  if(i<0)throw new Error(`Sisa "${a.name}" sudah dipakai, diubah, atau dihapus. Pembatalan tidak bisa dilakukan.`);
  left.splice(i,1);
 }
 if(left.length)throw new Error('Data sisa job ini tidak cocok. Pembatalan tidak bisa dilakukan.');
 const back=used.map(u=>{const s=stocks.find(x=>x.id===u.stockId);if(!s)throw new Error(`Stok "${u.name}" sudah dihapus. Pembatalan tidak bisa dilakukan.`);const next={...s,quantity:s.quantity+u.quantity};
  if(u.reserved&&(!s.reservedProjectId||s.reservedProjectId===plan.projectId))Object.assign(next,{reservedProjectId:plan.projectId,reservedQty:(s.reservedQty||0)+u.reserved});
  return next;});
 const {applied,...rest}=plan;
 return {stocks:back,removed:mine.map(s=>s.id),plan:{...rest,reverted:[...(plan.reverted||[]),{at:now,appliedAt:at}]}};
}

// Jumlah part dikurangi potongan dari job yang sudah diterapkan ke stok.
export const uncut=(parts,plans)=>parts.map(p=>({...p,quantity:p.quantity-plans.filter(x=>x.applied).reduce((n,x)=>n+pieces(x,p.id),0)})).filter(p=>p.quantity>0);

const partIds=plan=>new Set([...units(plan.result).flatMap(u=>u.items||u.placements),...plan.result.unplaced].map(x=>x.partId));
const sameGroup=(a,b)=>a.projectId===b.projectId&&a.kind===b.kind&&a.materialName===b.materialName;
// Nomor versi job per proyek, jenis, dan material, urut waktu dibuat.
export const versionOf=(plan,plans)=>plans.filter(x=>sameGroup(x,plan)&&x.createdAt<=plan.createdAt).length;
// Setujui satu job untuk RAB; persetujuan job lain untuk part yang sama dicabut.
export function approvePlan(plan,plans,now=new Date().toISOString()){
 if(!plan.projectId)throw new Error('Hanya job milik satu proyek yang bisa disetujui');
 if(plan.result.unplaced.length)throw new Error('Masih ada part belum terpasang, job tidak bisa disetujui');
 const ids=partIds(plan),dropped=plans.filter(x=>x.id!==plan.id&&x.approved&&sameGroup(x,plan)&&[...partIds(x)].some(i=>ids.has(i))).map(({approved,...rest})=>rest);
 return [{...plan,approved:{at:now}},...dropped];
}

// Checklist potong per batang/lembar, hanya untuk job yang memakai stok Persediaan (bukan simulasi).
export function cutChecklist(plan){
 const list=plan&&!plan.fromSimulation?units(plan.result):[];
 if(!list.length||list.some(u=>!u.stockId))return null;
 const done=new Set(plan.cutDone||[]);
 return list.map((u,i)=>{const count=new Map();for(const x of u.items||u.placements)count.set(x.name,(count.get(x.name)||0)+1);
  return {id:u.id,done:done.has(u.id),at:done.has(u.id)?plan.cutAt?.[u.id]??null:null,label:`${u.items?'Batang':'Lembar'} ${i+1} · ${u.stockName||''} · ${[...count].map(([n,q])=>`${n} ×${q}`).join(', ')}`};});
}
// id = satu id atau daftar id. Tanggal centang pertama dipertahankan.
export function markCut(plan,id,done,now=new Date().toISOString()){
 const ids=[].concat(id),at={...plan.cutAt};
 for(const x of ids)if(done)at[x]??=now;else delete at[x];
 return {...plan,cutDone:[...(plan.cutDone||[]).filter(x=>!ids.includes(x)),...(done?ids:[])],cutAt:at};
}
// Material yang sudah dicentang dipotong tetapi stoknya belum dikurangi.
export const cutNotApplied=(plans,projectId)=>[...new Set(plans.filter(x=>x.projectId===projectId&&!x.applied&&cutChecklist(x)?.some(r=>r.done)).map(x=>x.materialName))];
export const cutProgress=plan=>{const rows=cutChecklist(plan);return rows?`dipotong ${rows.filter(r=>r.done).length}/${rows.length}`:'';};
