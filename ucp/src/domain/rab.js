const KEYS=['cadangan','jasa','alokasi','profit'];
export const DEFAULT_TEXT='kelompok;nama;satuan;jumlah;harga\nsetelan;cadangan;%;0;\nsetelan;jasa;%;0;\nsetelan;alokasi;%;0;\nsetelan;profit;%;0;\nbahan;Klip WPC;pcs;0;0\njasa;Upah tukang;ls;0;0\nlain;Ongkir;ls;0;0';
const num=s=>{const t=String(s??'').trim(),n=Number(/,|^\d{1,3}(\.\d{3})+$/.test(t)?t.replace(/\./g,'').replace(',','.'):t||0);if(!Number.isFinite(n)||n<0)throw new Error(`Angka tidak valid: ${t}`);return n;};
export function parseRab(text){
 const set=Object.fromEntries(KEYS.map(k=>[k,0])),items=[];
 String(text).replace(/^\uFEFF/,'').split(/\r?\n/).forEach((line,i)=>{
  const [g='',name='',unit='',qty,price,basis='']=line.split(';').map(c=>c.trim().replace(/^"(.*)"$/,'$1').replace(/^'(?=[=+\-@])/,''));
  const group=g.toLowerCase();
  if(!group||group==='kelompok'||group==='potong'||group==='total')return;
  if(group==='setelan'){if(!KEYS.includes(name))throw new Error(`Baris ${i+1}: setelan tidak dikenal`);set[name]=num(qty);return;}
  if(group==='rumus'){if(!name||!/^(part|meter|batang)(:|$)/i.test(basis))throw new Error(`Baris ${i+1}: rumus butuh nama dan dasar part, meter, atau batang`);items.push({group,name,unit,factor:num(qty),price:num(price),basis});return;}
  if(!['bahan','jasa','lain'].includes(group)||!name)throw new Error(`Baris ${i+1}: kelompok harus bahan, jasa, atau lain, dan nama diisi`);
  items.push({group,name,unit,qty:num(qty),price:num(price)});
 });
 return {set,items};
}
// Baris bahan potong dari job terbaru per material dan jenis; peringatan bila job tidak cocok dengan daftar potong.
export function cutLines(projectId,plans,parts,materials){
 const lines=new Map(),warnings=[];
 const mine=parts.filter(p=>p.projectId===projectId);
 for(const key of new Set(mine.map(p=>`${p.materialId}|${p.widthUm?'2d':'1d'}`))){
  const [mid,kind]=key.split('|'),material=materials.find(m=>m.id===mid)?.name||'?',need=mine.filter(p=>p.materialId===mid&&(p.widthUm?'2d':'1d')===kind);
  const plan=plans.filter(x=>x.projectId===projectId&&x.kind===kind&&x.materialName===material).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
  if(!plan){warnings.push(`${material}: belum ada job tersimpan`);continue;}
  const r=plan.result,units=r.bars||r.sheets||[];
  const got=[...units.flatMap(u=>u.items||u.placements),...r.unplaced];
  const same=need.every(p=>{const g=got.filter(x=>x.partId===p.id);return g.length===p.quantity&&g.every(x=>{const d=x.lengthUm?[x.lengthUm]:[x.width,x.height];return d.includes(p.lengthUm)&&(!p.widthUm||d.includes(p.widthUm));});})&&got.every(x=>need.some(p=>p.id===x.partId));
  if(!same)warnings.push(`${material}: daftar potong berubah sejak job dibuat, hitung ulang`);
  if(r.unplaced.length)warnings.push(`${material}: ${r.unplaced.length} part belum terpasang`);
  for(const u of units){const s=u.stock,size=s.width?`${s.width/1000}x${s.height/1000}`:`${s.length/1000}`,k=`${material}|${size}|${u.cost}`,l=lines.get(k)||{group:'potong',name:`${material} ${size} mm`,unit:s.width?'lembar':'batang',qty:0,price:u.cost};l.qty++;lines.set(k,l);}
 }
 return {lines:[...lines.values()],warnings};
}
// rumus: jumlah = dasar x faktor, dibulatkan ke atas. Filter cocok dengan nama part atau material.
export function applyRules(items,lines,parts,materials){
 const warnings=[];
 const out=items.map(it=>{if(it.group!=='rumus')return it;
  const i=it.basis.indexOf(':'),type=(i<0?it.basis:it.basis.slice(0,i)).toLowerCase(),f=i<0?'':it.basis.slice(i+1).trim().toLowerCase(),has=s=>String(s).toLowerCase().includes(f);
  const list=parts.filter(p=>has(p.name)||has(materials.find(m=>m.id===p.materialId)?.name||''));
  const base=type==='batang'?lines.filter(l=>has(l.name)).reduce((n,l)=>n+l.qty,0):list.reduce((n,p)=>n+p.quantity*(type==='meter'?p.lengthUm/1e6:1),0);
  if(!base)warnings.push(`${it.name}: dasar "${it.basis}" tidak cocok`);
  return {...it,qty:Math.ceil(base*it.factor-1e-9)};});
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
 const cut=lines.map(l=>({...l,qty:l.qty+Math.ceil(l.qty*set.cadangan/100-1e-9)}));
 const rows=[...cut,...items].map(r=>({...r,total:Math.round(r.qty*r.price)}));
 const sum=g=>rows.filter(r=>g.includes(r.group)).reduce((n,r)=>n+r.total,0);
 const bahan=sum(['potong','bahan','rumus']),jasa=sum(['jasa'])+Math.round(bahan*set.jasa/100),alokasi=Math.round(bahan*set.alokasi/100),profit=Math.round((bahan+jasa)*set.profit/100),lain=sum(['lain']);
 return {rows,bahan,jasa,alokasi,profit,lain,total:bahan+jasa+alokasi+profit+lain};
}
const cell=v=>{const s=String(v??'').replace(/[;\r\n]+/g,' ');return /^[=+\-@]/.test(s)?`'${s}`:s;};
const dec=n=>String(Math.round(n*100)/100).replace('.',',');
export function toCsv(rab,{set}){
 return '\uFEFF'+['kelompok;nama;satuan;jumlah;harga;total',...KEYS.map(k=>`setelan;${k};%;${dec(set[k])};`),
  ...rab.rows.map(r=>[r.group,cell(r.name),cell(r.unit),dec(r.factor??r.qty),dec(r.price),r.basis?cell(r.basis):dec(r.total)].join(';')),
  ...['bahan','jasa','alokasi','profit','lain','total'].map(k=>`total;${k};;;;${dec(rab[k])}`)].join('\r\n');
}

// Format impor CSV proyek Renov di Keluarga W. Hanya belanja nyata: jasa, alokasi, dan profit tidak ikut.
// keys (disimpan di proyek) mengingat nomor urut tiap item bernama sama, agar tidak tertukar saat baris berharga lain ditambah.
export function kwRows(rab,projectId,keys={}){
 const rows=rab.rows.filter(r=>r.group!=='jasa'&&Math.round(r.total)>0);
 if(!rows.length)throw new Error('Belum ada belanja berharga lebih dari 0');
 // ID tetap: tidak memuat jumlah/harga, sehingga impor ulang memperbarui item yang sama.
 const groups=new Map(),ids=new Map();
 for(const r of [...rows].sort((a,b)=>a.price-b.price)){const base=[projectId,r.group,r.name,r.unit].map(v=>String(v).trim().toLowerCase().replace(/~/g,'-')).join('~');if(!groups.has(base))groups.set(base,[]);groups.get(base).push(r);}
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
