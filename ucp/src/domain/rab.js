import {sawCuts} from './biaya.js';
import {polyArea} from '../engines/polygon.js';
import {thicknessesOf,versionOf,cutLength,cutWidth} from './inventory.js';
const KEYS=['cadangan','jasa','overhead','alokasi','profit'];
const BASIS=/^(part|meter|batang|lembar|iris|m2(@\d+(,\d+)?)?)(:|$)/i;
export const DEFAULT_TEXT='kelompok;nama;satuan;jumlah;harga\nsetelan;cadangan;%;0;\nsetelan;jasa;%;0;\nsetelan;overhead;%;0;\nsetelan;alokasi;%;0;\nsetelan;profit;%;0;\nbahan;Klip WPC;pcs;0;0\njasa;Upah tukang;ls;0;0\njasa;Jasa potong;potongan;0;0;part\njasa;Tenaga kerja;jam;0;0;part\njasa;Finishing;m2;0;0;m2\noverhead;Setup;ls;0;0\nlain;Ongkir;ls;0;0';
const num=s=>{const t=String(s??'').trim(),n=Number(/,|^[1-9]\d{0,2}(\.\d{3})+$/.test(t)?t.replace(/\./g,'').replace(',','.'):t||0);if(!Number.isFinite(n)||n<0)throw new Error(`Angka tidak valid: ${t}`);return n;};
export function parseRab(text){
 const set=Object.fromEntries(KEYS.map(k=>[k,0])),items=[];
 String(text).replace(/^\uFEFF/,'').split(/\r?\n/).forEach((line,i)=>{
  const [g='',name='',unit='',qty,price,basis='']=line.split(';').map(c=>c.trim().replace(/^"(.*)"$/,'$1').replace(/^'(?=[=+\-@])/,''));
  const group=g.toLowerCase();
  if(!group||group==='kelompok'||group==='potong'||group==='edging'||group==='total')return;
  if(group==='setelan'){if(!KEYS.includes(name))throw new Error(`Baris ${i+1}: setelan tidak dikenal`);set[name]=num(qty);return;}
  if(group==='rumus'){if(!name||!BASIS.test(basis))throw new Error(`Baris ${i+1}: rumus butuh nama dan dasar part, meter, batang, lembar, iris, atau m2`);items.push({group,name,unit,factor:num(qty),price:num(price),basis});return;}
  if(!['bahan','jasa','overhead','lain'].includes(group)||!name)throw new Error(`Baris ${i+1}: kelompok harus bahan, jasa, overhead, atau lain, dan nama diisi`);
  // Jasa dan overhead boleh punya dasar otomatis di kolom 6. Angka di kolom itu = total dari CSV ekspor.
  if((group==='jasa'||group==='overhead')&&basis){
   if(BASIS.test(basis)){items.push({group,name,unit,factor:num(qty),price:num(price),basis});return;}
   if(!/^[\d.,]+$/.test(basis))throw new Error(`Baris ${i+1}: dasar "${basis}" tidak dikenal (part, meter, batang, lembar, iris, m2)`);
  }
  items.push({group,name,unit,qty:num(qty),price:num(price)});
 });
 return {set,items};
}
// Baris bahan potong dari job terbaru per material dan jenis; peringatan bila job tidak cocok dengan daftar potong.
export function cutLines(projectId,plans,parts,materials,stocks=[],variants=[]){
 const lines=new Map(),warnings=[],notes=new Set(),used=[];
 const mine=parts.filter(p=>p.projectId===projectId);
 for(const key of new Set(mine.map(p=>`${p.materialId}|${p.widthUm?'2d':'1d'}`))){
  const [mid,kind]=key.split('|'),found=materials.find(m=>m.id===mid),material=found?.name||'?',spare=found?.sparePct,need=mine.filter(p=>p.materialId===mid&&(p.widthUm?'2d':'1d')===kind);
  // Varian dipisah seperti tebal: tiap (varian, tebal) boleh punya job sendiri.
  const own=stocks.filter(s=>s.materialId===mid&&Boolean(s.widthUm)===(kind==='2d')),mixed=new Set(need.map(p=>p.variantId||'')).size>1;
  const jobs=plans.filter(x=>x.projectId===projectId&&x.kind===kind&&x.materialName===material).sort((a,b)=>Boolean(b.approved)-Boolean(a.approved)||b.createdAt.localeCompare(a.createdAt));
  if(!jobs.length){warnings.push(`${material}: belum ada job tersimpan`);continue;}
  // Lebih dari satu tebal: tiap tebal memakai job terbarunya sendiri.
  const sections=new Map();
  for(const p of need){const v=p.variantId||'';
   const scope=v?own.filter(s=>s.variantId===v):own.some(s=>!s.variantId)?own.filter(s=>!s.variantId):own,known=thicknessesOf(scope,mid,kind==='2d'),multi=known.length>1,t=multi?p.thicknessUm||0:0,key=`${mixed?v:''}|${t}`;
   if(!sections.has(key))sections.set(key,{v,t,multi,known,group:[]});sections.get(key).group.push(p);}
  for(const {v,t,multi,known,group} of sections.values()){
   const vname=mixed&&v?variants.find(x=>x.id===v)?.name:'',label=`${material}${vname?' '+vname:''}${t?` tebal ${t/1000} mm`:''}`;
   if(multi&&!t){warnings.push(`${material}: isi tebal part (${group.map(p=>p.name).join(', ')})`);continue;}
   const has=r=>[...(r.bars||r.sheets||[]).flatMap(u=>u.items||u.placements),...r.unplaced].some(x=>group.some(p=>p.id===x.partId));
   const split=multi||mixed,plan=split?jobs.find(x=>has(x.result)):jobs[0];
   if(!plan){warnings.push(`${label}: belum ada job tersimpan`);continue;}
   if(plan.approved&&jobs.some(x=>x.createdAt>plan.createdAt&&has(x.result)))notes.add(`${label}: memakai job disetujui v${versionOf(plan,plans)}, ada job lebih baru`);
   const r=plan.result,units=r.bars||r.sheets||[];
   const got=[...units.flatMap(u=>(u.items||u.placements).map(x=>({...x,thick:u.thicknessUm,variant:u.variantId}))),...r.unplaced.map(x=>({...x,free:true}))];
   const same=group.every(p=>{const g=got.filter(x=>x.partId===p.id);return g.length===p.quantity&&g.every(x=>{const d=x.lengthUm?[x.lengthUm]:[x.width,x.height];return d.includes(cutLength(p,found))&&(!p.widthUm||d.includes(cutWidth(p,found)))&&(x.free||!p.thicknessUm||x.thick===p.thicknessUm)&&(x.free||!p.variantId||x.variant===p.variantId);});})&&got.every(x=>need.some(p=>p.id===x.partId));
   if(!same)warnings.push(`${label}: daftar potong berubah sejak job dibuat, hitung ulang`);
   const missed=r.unplaced.filter(x=>group.some(p=>p.id===x.partId));
   if(missed.length)warnings.push(`${label}: ${missed.length} part belum terpasang${missed.some(x=>x.reason==='tebal')?' (tidak ada stok dengan tebal itu)':missed.some(x=>x.reason==='varian')?' (tidak ada stok varian itu)':''}`);
   for(const u of units){if(split&&!(u.items||u.placements).some(x=>group.some(p=>p.id===x.partId)))continue;
    const thick=u.thicknessUm||u.stock.thicknessUm||(known.length===1?known[0]:0),roll=materials.find(m=>m.id===mid)?.shape==='roll';
    const s=u.stock,size=s.width?`${s.width/1000}x${s.height/1000}`:`${s.length/1000}`,th=multi&&u.thicknessUm?` tebal ${u.thicknessUm/1000}`:'',k=`${material}|${size}|${u.cost}${th}${u.variantId?'|'+u.variantId:''}`,l=lines.get(k)||{group:'potong',name:`${material} ${size} mm${th?th+' mm':''}`,unit:s.width?roll?'roll':'lembar':'batang',qty:0,price:u.cost,variantId:u.variantId,plain:`${material} ${size} mm`,tebal:thick,idUnit:s.width?'lembar':'batang',...(spare!=null&&{spare})};if(spare!=null)notes.add(`${material}: cadangan khusus ${String(spare).replace('.',',')}%`);l.qty++;lines.set(k,l);used.push({...u,jobStock:r.stock,materialName:material});}
  }
 }
 // Nama baris diberi nama varian hanya bila tanpa itu dua varian terlihat sama (menjaga ID Keluarga W).
 const list=[...lines.values()],seen=new Map();for(const l of list)seen.set(l.name,(seen.get(l.name)||new Set()).add(l.variantId||''));
 for(const l of list){if(seen.get(l.name).size>1&&l.variantId){const n=variants.find(x=>x.id===l.variantId)?.name||l.variantId;l.name+=` (${n})`;l.plain+=` (${n})`;}delete l.variantId;}
 return {lines:list,warnings,notes:[...notes],used};
}
// rumus: jumlah = dasar x faktor, dibulatkan ke atas. Filter cocok dengan nama part atau material.
// Luas sebenarnya (mm²·1e6 = µm²): L, lingkaran, dan poligon tidak memakai kotak pembatas.
const areaOf=(p,barWidth)=>!p.widthUm?p.lengthUm*barWidth:p.shape==='polygon'&&p.points?polyArea(p.points):p.shape==='circle'?Math.PI*p.widthUm**2/4:p.lengthUm*p.widthUm-(p.shape==='L'?p.notchLengthUm*p.notchWidthUm:0);
export function applyRules(items,lines,parts,materials,used=[]){
 const warnings=[];
 const out=items.map(it=>{if(!it.basis)return it;
  const i=it.basis.indexOf(':'),head=(i<0?it.basis:it.basis.slice(0,i)).toLowerCase(),f=i<0?'':it.basis.slice(i+1).trim().toLowerCase(),has=s=>String(s).toLowerCase().includes(f);
  const [type,width]=head.split('@'),barWidth=width?num(width)*1000:0;
  const list=parts.filter(p=>has(p.name)||has(materials.find(m=>m.id===p.materialId)?.name||''));
  let base=0,cannot=false;
  if(type==='batang'||type==='lembar')base=lines.filter(l=>has(l.name)&&(type==='batang'||l.unit==='lembar')).reduce((n,l)=>n+l.qty,0);
  else if(type==='iris')for(const u of used.filter(u=>has(u.materialName))){const n=sawCuts(u,u.jobStock);if(n===null)cannot=true;else base+=n;}
  else base=list.reduce((n,p)=>n+p.quantity*(type==='meter'?p.lengthUm/1e6:type==='m2'?areaOf(p,barWidth)/1e12:1),0);
  // Faktor 0 = baris belum dipakai; tidak perlu diperingatkan.
  if(it.factor){
   if(cannot)warnings.push(`${it.name}: ada susunan yang tidak bisa dipotong lurus, jumlah iris tidak bisa dihitung`);
   else if(type==='m2'&&!barWidth&&list.some(p=>!p.widthUm))warnings.push(`${it.name}: luas batang butuh m2@lebar_mm; tanpa itu hanya part panel yang dihitung (saring dengan m2:nama)`);
   else if(!base)warnings.push(`${it.name}: dasar "${it.basis}" tidak cocok`);
  }
  // Bahan dibulatkan ke atas; jasa dan overhead sampai 4 desimal agar totalnya tepat.
  return {...it,qty:it.group==='rumus'?Math.ceil(base*it.factor-1e-9):Math.round(base*it.factor*1e4)/1e4};});
 return {items:out,warnings};
}
// Lajur vertikal. Sisa dibagi dua dengan satu lajur utuh agar tepi kiri dan kanan sama.
export function wallStrips(length,width){
 if(!(length>0&&width>0))throw new Error('Panjang dinding dan lebar lajur harus lebih dari 0');
 const full=Math.floor(length/width+1e-9),rest=Math.round((length-full*width)*100)/100;
 if(!rest)return {full,rips:0,ripWidth:0};
 return full?{full:full-1,rips:2,ripWidth:(width+rest)/2}:{full:0,rips:1,ripWidth:rest};
}
export function computeRab(lines,{set,items}){
 const cut=lines.map(l=>({...l,qty:l.qty+Math.ceil(l.qty*(l.spare??set.cadangan)/100-1e-9)}));
 const rows=[...cut,...items].map(r=>({...r,total:Math.round(r.qty*r.price)}));
 const sum=g=>rows.filter(r=>g.includes(r.group)).reduce((n,r)=>n+r.total,0);
 const bahan=sum(['potong','bahan','rumus','edging']),jasa=sum(['jasa'])+Math.round(bahan*set.jasa/100),overhead=sum(['overhead'])+Math.round((bahan+jasa)*(set.overhead||0)/100),alokasi=Math.round(bahan*set.alokasi/100),profit=Math.round((bahan+jasa+overhead)*set.profit/100),lain=sum(['lain']);
 return {rows,bahan,jasa,overhead,alokasi,profit,lain,total:bahan+jasa+overhead+alokasi+profit+lain};
}
const cell=v=>{const s=String(v??'').replace(/[;\r\n]+/g,' ');return /^[=+\-@]/.test(s)?`'${s}`:s;};
const dec=n=>String(Math.round(n*100)/100).replace('.',',');
export function toCsv(rab,{set}){
 return '\uFEFF'+['kelompok;nama;satuan;jumlah;harga;total;hasil_jumlah;hasil_total',...KEYS.map(k=>`setelan;${k};%;${dec(set[k])};`),
  ...rab.rows.map(r=>[r.group,cell(r.name),cell(r.unit),r.basis?String(r.factor).replace('.',','):dec(r.qty),dec(r.price),...(r.basis?[cell(r.basis),dec(r.qty),dec(r.total)]:[dec(r.total)])].join(';')),
  ...['bahan','jasa','overhead','alokasi','profit','lain','total'].map(k=>`total;${k};;;;${dec(rab[k])}`)].join('\r\n');
}

// Format impor CSV proyek Renov di Keluarga W. Hanya belanja nyata: jasa, alokasi, dan profit tidak ikut.
// keys (disimpan di proyek) mengingat nomor urut tiap item bernama sama, agar tidak tertukar saat baris berharga lain ditambah.
// Bahan potong dikenali dari nama tanpa tebal + tebalnya, sehingga menambah atau menghapus tebal kedua tidak menggandakan item di KW.
function stableBases(rows,projectId,keys){
 const out=new Map(),taken=new Map(),alias=keys['~tebal']||{};
 const baseOf=(r,name,unit)=>[projectId,r.group,name,unit].map(v=>String(v).trim().toLowerCase().replace(/~/g,'-')).join('~');
 const identity=r=>`${baseOf(r,r.plain,r.idUnit)}@${r.tebal||0}`,free=(b,id)=>!taken.has(b)||taken.get(b)===id;
 const cut=rows.filter(r=>r.plain);
 for(const r of rows)if(!r.plain)out.set(r,baseOf(r,r.name,r.unit));
 for(const r of cut){const id=identity(r),b=alias[id];if(b&&free(b,id)){out.set(r,b);taken.set(b,id);}}
 for(const r of cut){
  if(out.has(r))continue;
  const id=identity(r),named=baseOf(r,r.name,r.idUnit),plain=baseOf(r,r.plain,r.idUnit),suffixed=r.tebal?baseOf(r,`${r.plain} tebal ${r.tebal/1000} mm`,r.idUnit):plain;
  let b=[named,suffixed].find(x=>keys[x]&&free(x,id));
  // Data lama tanpa catatan tebal: pakai ID polos hanya bila harganya menunjuk ke satu tebal saja.
  if(!b&&keys[plain]&&free(plain,id)&&Object.values(keys[plain]).includes(r.price)&&new Set(cut.filter(x=>x.price===r.price&&baseOf(x,x.plain,x.idUnit)===plain).map(identity)).size===1)b=plain;
  b||=free(named,id)?named:suffixed;
  out.set(r,b);taken.set(b,id);
 }
 if(cut.length){keys['~tebal']=alias;for(const r of cut)alias[identity(r)]=out.get(r);}
 return out;
}
export function kwRows(rab,projectId,keys={}){
 const rows=rab.rows.filter(r=>r.group!=='jasa'&&r.group!=='overhead'&&Math.round(r.total)>0);
 if(!rows.length)throw new Error('Belum ada belanja berharga lebih dari 0');
 // ID tetap: tidak memuat jumlah/harga, sehingga impor ulang memperbarui item yang sama.
 const groups=new Map(),ids=new Map(),bases=stableBases(rows,projectId,keys);
 for(const r of [...rows].sort((a,b)=>a.price-b.price)){const base=bases.get(r);if(!groups.has(base))groups.set(base,[]);groups.get(base).push(r);}
 for(const [base,list] of groups){
  const known=keys[base]||={},free=Object.keys(known).map(Number).sort((a,b)=>known[a]-known[b]),take=(r,n)=>{const i=free.indexOf(n);if(i>=0)free.splice(i,1);ids.set(r,`${base}~${n}`);known[n]=r.price;};
  for(const r of list){const n=free.find(n=>known[n]===r.price);if(n!==undefined)take(r,n);}
  for(const r of list)if(!ids.has(r))take(r,free[0]??Math.max(0,...Object.keys(known).map(Number))+1);
 }
 return rows.map(r=>({key:ids.get(r),name:String(r.name),ukuran:`${dec(r.qty)} ${r.unit} x Rp${dec(r.price)}`,harga:Math.round(r.total)}));
}
export function toKwCsv(rab,projectId,keys){
 const q=v=>`"${cell(v).replace(/"/g,'""')}"`;
 return '\uFEFF'+['ID UCP;Item;Ukuran;Harga',...kwRows(rab,projectId,keys).map(r=>[q(r.key),q(r.name),q(r.ukuran),r.harga].join(';'))].join('\r\n');
}
