// Kerja Cepat: tempel daftar, material dibuat otomatis, ukuran beli diingat di material.
// Fungsi murni (tanpa DOM dan database) supaya bisa diuji.
import {id as newId,makeMaterial,makePart,makeProject} from './models.js';
import {mmToUm} from './units.js';

const MAX_ROWS=200,MAX_PIECES=5000;
export const norm=s=>String(s??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('id');
const text=mm=>String(mm).replace('.',',');

// "2.440" bisa berarti 2440 atau 2,44, jadi ditolak daripada ditebak.
export function sizeMm(value,label){
 const v=String(value??'').trim();
 if(/^[1-9]\d{0,2}\.\d{3}$/.test(v))throw new Error(`${label}: tulis tanpa titik ribuan (${v.replace('.','')}), desimal pakai koma`);
 const n=/^\d+([.,]\d+)?$/.test(v)?Number(v.replace(',','.')):NaN;
 if(!(n>0))throw new Error(`${label}: harus angka lebih dari 0`);
 return n;
}
export function priceRp(value,label){
 const v=String(value??'').trim().replace(/^rp\s*/i,'');
 if(/^\d{1,3}(\.\d{3})+$/.test(v))return Number(v.replace(/\./g,''));
 if(!/^\d+(,\d+)?$/.test(v))throw new Error(`${label}: isi harga (0 bila belum tahu)`);
 return Number(v.replace(',','.'));
}
function side(v,label){
 const n=Number(v||0);
 if(![0,1,2].includes(n))throw new Error(`${label}: sisi edging harus 0, 1, atau 2`);
 return n;
}

// Kolom: nama; panjang; lebar (kosong = batang); jumlah; material; sisi panjang; sisi lebar.
export function parseQuick(input,fallback=''){
 const rows=[];let first=true;
 String(input??'').split(/\r?\n/).forEach((line,i)=>{
  if(!line.trim())return;
  const c=line.split(line.includes('\t')?'\t':';').map(v=>v.trim());
  const header=first&&/^(panjang|length|p)\b/i.test(c[1]||'');first=false;
  if(header)return;
  const at=`Baris ${i+1}`;
  if(c.length<4)throw new Error(`${at}: isi nama; panjang; lebar (kosongkan untuk batang); jumlah`);
  const [name,length,width,quantity,material,edgeL,edgeW]=c,panel=Boolean(width);
  if(quantity&&!/^[1-9]\d*$/.test(quantity))throw new Error(`${at}: jumlah harus bilangan bulat`);
  const mat=(material||String(fallback).trim()).replace(/\s+/g,' ');
  if(!mat)throw new Error(`${at}: material kosong. Isi kolom ke-5 atau "Material bawaan"`);
  const row={line:i+1,name:(name||'Part').slice(0,120),lengthMm:sizeMm(length,`${at} panjang`),widthMm:panel?sizeMm(width,`${at} lebar`):null,
   quantity:Number(quantity||1),material:mat.slice(0,120),edgeL:side(edgeL,at),edgeW:side(edgeW,at)};
  if(!panel&&(row.edgeL||row.edgeW))throw new Error(`${at}: edging hanya untuk part panel`);
  rows.push(row);
 });
 if(!rows.length)throw new Error('Belum ada baris part.');
 if(rows.length>MAX_ROWS)throw new Error(`Maksimal ${MAX_ROWS} baris`);
 if(rows.reduce((n,r)=>n+r.quantity,0)>MAX_PIECES)throw new Error(`Maksimal ${MAX_PIECES} potong sekali hitung`);
 return rows;
}

const kindOf=r=>r.widthMm?'2d':'1d';
export const rowKey=r=>`${norm(r.material)}|${kindOf(r)}`;
function findMaterial(materials,name){
 const found=materials.filter(m=>norm(m.name)===norm(name));
 if(found.length>1)throw new Error(`Ada ${found.length} material bernama "${name}". Ubah salah satu namanya dulu.`);
 return found[0]||null;
}
const stocksOf=(stocks,materialId,kind)=>stocks.filter(s=>s.materialId===materialId&&Boolean(s.widthUm)===(kind==='2d'));
// Stok beda tebal atau varian tidak bisa dipilih dari daftar teks.
function mixedStock(stocks){
 if(new Set(stocks.map(s=>s.thicknessUm).filter(Boolean)).size>1)return 'stoknya punya lebih dari satu tebal';
 if(new Set(stocks.map(s=>s.variantId||'')).size>1)return 'stoknya punya lebih dari satu varian';
 return '';
}

// Satu kartu per material + jenis, dengan isian bawaan dari ingatan atau stok terbesar.
export function describe(rows,materials,stocks){
 const out=new Map();
 for(const r of rows){
  const key=rowKey(r),kind=kindOf(r);
  if(!out.has(key)){
   const material=findMaterial(materials,r.material),own=material?stocksOf(stocks,material.id,kind):[];
   const big=own.filter(s=>!s.remnant).sort((a,b)=>b.lengthUm*(b.widthUm||1)-a.lengthUm*(a.widthUm||1))[0];
   const saved=material?.quick?.[kind]||(big&&{lengthMm:big.lengthUm/1000,widthMm:big.widthUm?big.widthUm/1000:null,price:big.cost||0});
   const fresh=kind==='2d'?{length:'2440',width:'1220',price:''}:{length:'',width:'',price:''};
   const mixed=mixedStock(own);
   out.set(key,{key,kind,name:material?.name||r.material,material,edged:false,pieces:0,
    owned:own.reduce((n,s)=>n+s.quantity,0),
    size:saved?{length:text(saved.lengthMm),width:saved.widthMm?text(saved.widthMm):'',price:text(saved.price)}:fresh,grain:Boolean(material?.quick?.[kind]?.grain),
    problem:mixed?`${mixed}. Hitung material ini lewat Daftar potong.`:kind==='2d'&&['pipe','hollow','rod'].includes(material?.shape)?'profil batang: kosongkan lebar':''});
  }
  const g=out.get(key);g.pieces+=r.quantity;g.edged||=Boolean(r.edgeL||r.edgeW);
 }
 return [...out.values()];
}

const partKey=p=>[p.materialId,p.name,p.lengthUm,p.widthUm||0,p.edgeL||0,p.edgeW||0].join('|');
const managed=(p,projectId)=>p.projectId===projectId&&p.quick&&!p.shape;

// Semua perubahan data disiapkan dulu; bila satu isian salah, tidak ada yang ditulis.
export function planQuick({rows,sizes,edging={},projectId,projectName,projects,materials,parts,stocks}){
 let project=projects.find(p=>p.id===projectId)||(String(projectName??'').trim()&&projects.find(p=>norm(p.name)===norm(projectName)));
 const isNew=!project;if(isNew)project=makeProject(projectName??'');
 const byName=new Map(),puts=new Map(),created=[],grains=new Map();
 for(const g of describe(rows,materials,stocks)){
  if(g.problem)throw new Error(`${g.name}: ${g.problem}`);
  const s=sizes[g.key]||{},panel=g.kind==='2d';
  const quick={lengthMm:sizeMm(s.length,`${g.name}: panjang stok`),widthMm:panel?sizeMm(s.width,`${g.name}: lebar stok`):null,price:priceRp(s.price,`${g.name}: harga`)};
  let m=byName.get(norm(g.name))||g.material;
  if(!m){m=makeMaterial({name:g.name,category:panel?'panel':'bar',unit:panel?'sheet':'batang'});created.push(m.name);}
  const grain=panel&&Boolean(s.grain??g.grain);
  if(grain)quick.grain=true;
  const prev=g.material?.quick?.[g.kind],cut=s.cut===undefined?prev?.cut:s.cut,hpl=s.hpl===undefined?prev?.hpl:s.hpl;
  if(cut)quick.cut=cut;
  if(hpl?.faces)quick.hpl=hpl;
  grains.set(rowKey({material:g.name,widthMm:panel}),{grain,was:g.grain});
  m={...m,quick:{...m.quick,[g.kind]:quick}};
  const extra=edging[g.key]||{};
  if(g.edged){
   if(String(extra.price??'').trim()!=='')m.edgingPrice=priceRp(extra.price,`${g.name}: harga edging`);
   if(String(extra.thickness??'').trim()!==''){const t=sizeMm(extra.thickness,`${g.name}: tebal edging`);if(t>10)throw new Error(`${g.name}: tebal edging maksimal 10 mm`);m.edgingThicknessUm=Math.round(t*1000);}
  }
  byName.set(norm(g.name),m);puts.set(m.id,m);
 }
 // Part lama dari Kerja Cepat diganti; baris yang sama mempertahankan ID agar riwayat potong tetap terhubung.
 const old=parts.filter(p=>managed(p,project.id)),spare=new Map();
 for(const p of old){const k=partKey(p);spare.set(k,[...(spare.get(k)||[]),p]);}
 const next=rows.map(r=>{
  const m=byName.get(norm(r.material));
  const fresh=makePart({projectId:project.id,materialId:m.id,name:r.name,lengthMm:r.lengthMm,widthMm:r.widthMm??'',quantity:r.quantity,edgeL:r.edgeL,edgeW:r.edgeW});
  const same=spare.get(partKey(fresh))?.shift();
  const extra=r.hpl?{hpl:true}:{};
  const {grain,was}=grains.get(rowKey(r))||{},turn=grain?{allowRotate:false}:was?{allowRotate:true}:{};
  return same?{...same,quantity:r.quantity,...turn,...extra}:{...fresh,quick:true,...turn,...extra};
 });
 const kept=new Set(next.map(p=>p.id));
 return {project,isNew,materials:[...puts.values()],created,parts:next,removed:old.filter(p=>!kept.has(p.id)).map(p=>p.id)};
}

// Teks dibangun dari part yang tersimpan, jadi selalu sesuai dengan Daftar potong.
export function quickText(parts,materials,projectId){
 return parts.filter(p=>managed(p,projectId)&&!p.hpl).map(p=>{
  const m=materials.find(x=>x.id===p.materialId),row=[p.name.replace(/[;\t\r\n]+/g,' '),text(p.lengthUm/1000),p.widthUm?text(p.widthUm/1000):'',p.quantity,(m?.name||'').replace(/[;\t\r\n]+/g,' ')];
  if(p.edgeL||p.edgeW)row.push(p.edgeL||0,p.edgeW||0);
  return row.join('; ');
 }).join('\n');
}

// Stok milik sendiri didahulukan (ditandai seperti sisa); kekurangannya memakai "stok beli" bayangan.
// `stocks` = stok yang boleh dipakai proyek ini. Tidak ada yang ditulis ke Persediaan.
export function withBuyStocks(projectParts,materials,stocks,makeId=newId){
 const virtual=[];
 for(const key of new Set(projectParts.map(p=>`${p.materialId}|${p.widthUm?'2d':'1d'}`))){
  const [mid,kind]=key.split('|'),m=materials.find(x=>x.id===mid),size=m?.quick?.[kind];
  const own=stocksOf(stocks,mid,kind);
  if(!size||mixedStock(own))continue;
  const thicknessUm=own.find(s=>s.thicknessUm)?.thicknessUm??(own.length?null:size.cut?.thicknessUm??null),variantId=own.find(s=>s.variantId)?.variantId;
  const pieces=projectParts.filter(p=>p.materialId===mid&&Boolean(p.widthUm)===(kind==='2d')).reduce((n,p)=>n+p.quantity,0);
  virtual.push({id:`beli-${makeId()}`,materialId:mid,name:`Beli ${m.name}`,lengthUm:mmToUm(size.lengthMm),widthUm:kind==='2d'?mmToUm(size.widthMm):null,thicknessUm,quantity:pieces,cost:size.price,...(variantId&&{variantId})});
 }
 // Cadangan sudah dikurangi oleh pemanggil; dibuang di sini agar tidak dikurangi dua kali.
 return {stocks:[...stocks.map(({reservedQty,reservedProjectId,...s})=>({...s,remnant:true})),...virtual],virtual};
}

// Unit bayangan yang benar-benar dipakai hasil = daftar beli job itu.
export function buyOf(result,virtual){
 const count=new Map();
 for(const u of result.bars||result.sheets||[])count.set(u.stockId,(count.get(u.stockId)||0)+1);
 return virtual.filter(s=>count.has(s.id)).map(s=>({...s,quantity:count.get(s.id)}));
}
// "Sudah dibeli": baris stok yang perlu ditambahkan untuk satu job.
export function boughtStocks(plan,stocks){
 if(!plan?.buy?.length||plan.bought||plan.applied)return [];
 return plan.buy.filter(s=>String(s.id).startsWith('beli-')&&Number.isSafeInteger(s.lengthUm)&&s.lengthUm>0&&Number.isSafeInteger(s.quantity)&&s.quantity>0&&!stocks.some(x=>x.id===s.id)).map(s=>({...s,name:String(s.name).replace(/^Beli /,'')}));
}
// Job Kerja Cepat lama yang belum disentuh digantikan hitungan baru, agar tidak menumpuk.
export function replacedJobs(plans,jobs){
 return plans.filter(p=>p.quick&&!p.applied&&!p.approved&&!p.bought&&!p.cutDone?.length&&!p.jobStatus&&!p.note&&jobs.some(j=>j.projectId===p.projectId&&j.kind===p.kind&&j.materialName===p.materialName)).map(p=>p.id);
}
