import {cutOf} from './cutting-profile.js';
// Analisis biaya: bahan tak terpakai, biaya per part, dan skenario RAB. Tidak mengubah RAB.
const items=u=>u.items||u.placements;
const size=p=>p.lengthUm??p.area??p.width*p.height;
// used: unit (batang/lembar) yang dihitung RAB. Harga digabung per material dan tebal, lalu dibagi menurut
// panjang atau luas part, agar part berukuran sama tidak beda harga hanya karena masuk batang yang berbeda.
export function partCosts(used,parts,rab){
 const pools=new Map();let cost=0,unused=0,unpriced=0;
 for(const u of used){
  const list=items(u),sum=list.reduce((n,p)=>n+size(p),0),price=u.cost||0;if(!u.stock||!sum)continue;
  cost+=price;unused+=price*Math.max(0,1-sum/(u.stock.length??u.stock.width*u.stock.height));if(!price)unpriced++;
  const key=`${parts.find(p=>p.id===list[0].partId)?.materialId}|${u.stock.length?1:2}|${u.thicknessUm||0}`,pool=pools.get(key)||{price:0,sum:0,list:[]};
  pool.price+=price;pool.sum+=sum;pool.list.push(...list);pools.set(key,pool);
 }
 const direct=new Map();
 for(const pool of pools.values())for(const p of pool.list)direct.set(p.partId,(direct.get(p.partId)||0)+pool.price*size(p)/pool.sum);
 const reserve=rab.rows.filter(r=>r.group==='potong').reduce((n,r)=>n+r.total,0)-cost;
 const rows=cost?parts.filter(p=>direct.has(p.id)).map(p=>({name:p.name,quantity:p.quantity,material:direct.get(p.id)/p.quantity,full:direct.get(p.id)*rab.total/cost/p.quantity})):[];
 return {rows,unused,reserve,unpriced};
}
export const PARTS=['bahan','jasa','overhead','alokasi','profit','lain','total'];
export const MAX_SCENARIOS=8;
const valid=s=>s&&typeof s.name==='string'&&typeof s.text==='string'&&PARTS.every(k=>Number.isFinite(s[k]));
export const scenariosOf=project=>(Array.isArray(project?.rabScenarios)?project.rabScenarios:[]).filter(valid);
// Nama sama = perbarui. Angka disimpan apa adanya saat itu, tidak dihitung ulang.
export function saveScenario(list,name,rab,text,now=new Date().toISOString()){
 const title=String(name??'').trim().slice(0,40);if(!title)throw new Error('Isi nama skenario');
 const row={name:title,savedAt:now,text,...Object.fromEntries(PARTS.map(k=>[k,rab[k]]))},i=list.findIndex(s=>s.name.toLowerCase()===title.toLowerCase());
 if(i>=0)return list.map((s,n)=>n===i?row:s);
 if(list.length>=MAX_SCENARIOS)throw new Error(`Maksimal ${MAX_SCENARIOS} skenario, hapus salah satu dulu`);
 return [...list,row];
}
// Job panel lama tidak menyimpan kerf: pakai celah terkecil (maks. 10 mm) antar part yang bersebelahan.
export function inferKerf(list=[]){
 let best=Infinity;
 for(const p of list)for(const q of list)for(const [a,size,b,other] of [['x','width','y','height'],['y','height','x','width']]){
  const gap=q[a]-p[a]-p[size];if(gap>0&&gap<best&&q[b]<p[b]+p[other]&&p[b]<q[b]+q[other])best=gap;
 }
 return best<=10000?best:0;
}
// Urutan potong lurus satu batang/lembar. null = susunan tidak bisa dipotong lurus.
// Ukuran `at` diukur dari tepi kiri/atas bidang yang sedang dipotong (`size`), `pos` = letak bidang itu di stok.
export function cutSteps(u,stock={}){
 const cut=cutOf(stock,u),trim=cut.trim,kerf=cut.kerf??inferKerf(u.placements),gapAxis=[cut.kerfX??kerf,cut.kerfY??kerf],steps=[];
 if(u.items){
  const L=u.stock.length,exact=L-trim-u.usedUm<=0;
  if(trim>0)steps.push({type:'trim',at:trim,done:[]});
  u.items.forEach((p,i)=>{if(exact&&i===u.items.length-1){const last=steps.at(-1);if(last)last.rest=p.name;}else steps.push({type:'piece',at:p.lengthUm,done:[p.name]});});
  return steps;
 }
 const list=u.placements;if(list.some(p=>p.points||p.circle||p.rects))return null;
 const add=(type,axis,at,box)=>{const s={type,axis,at,size:[box[2]-box[0],box[3]-box[1]],pos:[box[0],box[1]],done:[]};steps.push(s);return s;};
 const split=(start,parts,from)=>{
  if(!parts.length)return true;
  const box=[...start],low=[Math.min(...parts.map(p=>p.x)),Math.min(...parts.map(p=>p.y))],high=[Math.max(...parts.map(p=>p.x+p.width)),Math.max(...parts.map(p=>p.y+p.height))];
  // Buang tepi kosong dulu; tiap tepi satu potongan.
  for(const [type,axis,i] of [['edge','x',0],['edge','y',1],['keep','x',2],['keep','y',3]]){
   const k=i%2,gap=type==='edge'?low[k]-box[i]:box[i]-high[k];if(!(gap>0))continue;
   from=add(type,axis,type==='edge'?gap:high[k]-box[k],box);box[i]=type==='edge'?low[k]:high[k];
  }
  if(parts.length===1){from?.done.push(parts[0].name);return true;}
  for(const [a,side] of [['x','width'],['y','height']]){
   const sorted=[...parts].sort((p,q)=>p[a]-q[a]),axis=a==='x'?0:1;let end=0;
   for(let i=0;i<sorted.length-1;i++){
    end=Math.max(end,sorted[i][a]+sorted[i][side]);if(sorted[i+1][a]<end)continue;
    const first=[...box],rest=[...box];first[axis+2]=end;rest[axis]=Math.min(sorted[i+1][a],end+gapAxis[axis]);
    const step=add('split',a,end-box[axis],box);
    return split(first,sorted.slice(0,i+1),step)&&split(rest,sorted.slice(i+1),step);
   }
  }
  return false;
 };
 const W=u.stock.width,H=u.stock.height;
 if(trim>0)for(const [axis,at] of [['x',trim],['y',trim],['x',W-2*trim],['y',H-2*trim]])steps.push({type:'trim',axis,at,done:[]});
 return split([trim,trim,W-trim,H-trim],list,null)?steps:null;
}
export const sawCuts=(u,stock)=>cutSteps(u,stock)?.length??null;
