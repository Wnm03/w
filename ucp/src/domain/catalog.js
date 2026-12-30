import {DIMS,isValidVariant} from './variants.js';
// Katalog awal: ukuran REFERENSI, belum diverifikasi. Ukuran kosong = diisi pengguna dari produk/pengukuran.
// [kategori, nama, bentuk, kategori material, ukuran nominal "a x b" (mm), tebal referensi, panjang referensi]
const P='1220x2440';
const row=(group,names,shape,type,sizes=[],thick=[],length='')=>names.split('|').map(name=>({group,name,shape,type,sizes,thick,length}));
const flat=(group,names,sizes,thick)=>row(group,names,'sheet','panel',sizes,thick);
const bar=(group,names,sizes)=>row(group,names,'bar','bar',sizes);
export const CATALOG=Object.freeze([
  ...flat('Kayu & papan','Multipleks',[P],[3,4,6,9,12,15,18]),...flat('Kayu & papan','MDF',[P],[3,6,9,12,15,18,25]),
  ...flat('Kayu & papan','Blockboard',[P],[15,18,25]),...flat('Kayu & papan','HPL',[P]),
  ...flat('Kayu & papan','Plywood|HDF|Particle board|OSB|PVC board|SPC|Panel dekoratif|UV board|Marmer board'),
  ...bar('Kayu & papan','Kayu solid|Balok|Kaso|Reng|Papan kayu|LVL|WPC'),
  ...row('Besi & baja','Hollow besi','hollow','bar',['20x20','20x40','30x30','40x40','40x60','50x50','50x100'],[],'6000'),
  ...row('Besi & baja','Pipa besi','pipe','bar'),...bar('Besi & baja','Besi siku',['20x20','100x100']),
  ...bar('Besi & baja','Besi strip|UNP|CNP|WF|H-beam|I-beam'),
  ...row('Besi & baja','Besi beton polos|Besi beton ulir','rod','bar',['6','8','10','12','13','16','19','22','25']),
  ...row('Besi & baja','Besi polos','rod','bar'),...flat('Besi & baja','Plat besi|Wiremesh',['1000x2000','1200x2400']),
  ...row('Aluminium & nonbesi','Hollow aluminium','hollow','bar',['20x20','20x40','40x40','40x80']),
  ...bar('Aluminium & nonbesi','Siku aluminium',['20x20','25x25','30x30','40x40']),
  ...bar('Aluminium & nonbesi','Kanal aluminium|Profil kusen aluminium|Profil stainless|Strip kuningan|Strip tembaga'),
  ...flat('Aluminium & nonbesi','Plat aluminium',['1000x2000','1200x2400']),...flat('Aluminium & nonbesi','Plat stainless|Plat kuningan|Plat tembaga'),
  ...row('Plastik & polimer','Pipa PPR','pipe','bar',['20','25','32','40','50','63','75','90','110']),
  ...row('Plastik & polimer','Pipa PVC|Pipa uPVC|Pipa HDPE','pipe','bar'),
  ...flat('Plastik & polimer','Akrilik',['1000x2000',P]),...flat('Plastik & polimer','Polycarbonate|Lembaran PE|Lembaran PP|Lembaran ABS'),
  ...row('Plastik & polimer','Batang nylon|Batang PTFE','rod','bar'),
  ...flat('Kaca & batu','Kaca bening|Kaca tempered|Kaca laminated|Cermin',[],[3,5,6,8,10,12]),
  ...flat('Kaca & batu','Keramik',['300x300','400x400','600x600','600x1200']),...flat('Kaca & batu','Homogeneous tile|Granit|Marmer|Solid surface|Batu alam'),
  ...row('Gulungan & fleksibel','Kain|Kulit sintetis|Karpet|Vinyl|Karet|Busa/spons|Wallpaper','roll','roll'),
  ...flat('Konstruksi','Gypsum|Cement board',['1200x2400']),...flat('Konstruksi','GRC|Kalsiboard|Fiber cement|Papan insulasi|Sandwich panel|Rockwool|Glasswool'),
]);

// Ukuran nominal "a x b" → isian varian. Satu angka = diameter.
export function presetFields(item,size){
  const [a,b]=String(size||'').split('x');
  if(!a)return {};
  if(item.shape==='pipe'||item.shape==='rod')return {diameter:a};
  if(item.shape==='hollow')return {width:a,height:b};
  if(item.shape==='bar')return {width:a,thickness:b};
  return {width:a,length:b};
}

// Ekspor/impor katalog: hanya material dan varian. Tanpa stok, job, atau profil potong.
const MATERIAL=['name','category','unit','group','shape','section','grade','code','supplier'];
const NUMBERS=['kerfUm','trimUm','kerfXUm','kerfYUm','minRemnantUm','endAllowUm','tolUm'];
const VARIANT=['shape','name','cost','color','grade','code','supplier','note','nominal','sizeStatus','input','createdAt','updatedAt',...DIMS.map(k=>`${k}Um`)];
const pick=(row,keys)=>Object.fromEntries(keys.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));
const key=s=>String(s).trim().toLowerCase();
export const exportCatalog=(materials,variants)=>({format:'UCP-KATALOG',version:1,materials:materials.map(m=>pick(m,['id',...MATERIAL,...NUMBERS])),variants:variants.map(v=>pick(v,['materialId',...VARIANT]))});
// Hanya menambah: material bernama sama dipakai ulang, varian bernama sama dilewati.
export function importCatalog(data,materials,variants,newId=()=>crypto.randomUUID()){
  if(data?.format!=='UCP-KATALOG'||data.version!==1||!Array.isArray(data.materials)||!Array.isArray(data.variants))throw new Error('Bukan berkas katalog UCP');
  const byName=new Map(materials.map(m=>[key(m.name),m.id])),ids=new Map(),added={materials:[],materialVariants:[]};
  data.materials.forEach((m,i)=>{
    if(!m||typeof m.name!=='string'||!m.name.trim()||!['panel','bar','roll','other'].includes(m.category)||!NUMBERS.every(k=>m[k]===undefined||Number.isSafeInteger(m[k])&&m[k]>=0)||!MATERIAL.every(k=>m[k]===undefined||typeof m[k]==='string'))throw new Error(`Material ke-${i+1} tidak valid`);
    let id=byName.get(key(m.name));
    if(!id){id=newId();byName.set(key(m.name),id);added.materials.push({...pick(m,[...MATERIAL,...NUMBERS]),id});}
    ids.set(m.id,id);
  });
  const seen=new Set(variants.map(v=>`${v.materialId}|${key(v.name)}`));let skipped=0;
  data.variants.forEach((v,i)=>{
    const materialId=ids.get(v?.materialId),row=materialId&&{...pick(v,VARIANT),materialId,id:newId()};
    if(!row||!isValidVariant(row))throw new Error(`Varian ke-${i+1} tidak valid`);
    const mark=`${materialId}|${key(row.name)}`;
    if(seen.has(mark)){skipped++;return;}
    seen.add(mark);added.materialVariants.push(row);
  });
  return {added,skipped};
}
