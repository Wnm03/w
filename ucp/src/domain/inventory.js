// Sisa potongan, rincian biaya, dan penerapan hasil ke stok.
const units=r=>r.bars||r.sheets||[];
// Ukuran per unit: total, part, ruang bebas (calon sisa), dan kerf.
function measure(result,u){
 const {trim=0,kerf=0}=result.stock;
 if(u.items){const L=u.stock.length,free=Math.max(0,L-trim-u.usedUm-kerf),used=u.items.reduce((n,i)=>n+i.lengthUm,0);return {total:L,used,kerf:L-trim-used-free,free:free?[{lengthUm:free,widthUm:null}]:[]};}
 const {width:W,height:H}=u.stock,used=u.placements.reduce((n,p)=>n+(p.area??p.width*p.height),0),rects=u.offcuts||[],freeArea=rects.reduce((n,f)=>n+f.w*f.h,0);
 return {total:W*H,used,kerf:u.offcuts&&!u.strip?(W-2*trim)*(H-2*trim)-used-freeArea:0,free:rects.map(f=>({lengthUm:f.h,widthUm:f.w}))};
}
const usable=(f,min)=>f.lengthUm>=min&&(f.widthUm===null||f.widthUm>=min);
const area=f=>f.lengthUm*(f.widthUm??1);
export function costing(result,minUm){
 const c={material:0,parts:0,remnant:0,kerf:0,waste:0};
 for(const u of units(result)){
  if(!u.stock)continue;const m=measure(result,u),rate=(u.cost||0)/m.total,keep=m.free.filter(f=>usable(f,minUm)).reduce((n,f)=>n+area(f),0);
  c.material+=u.cost||0;c.parts+=rate*m.used;c.remnant+=rate*keep;c.kerf+=rate*m.kerf;c.waste+=rate*(m.total-m.used-keep-m.kerf);
 }
 return c;
}
export function applyPlan(plan,stocks,minUm,makeId,now=new Date().toISOString()){
 if(!plan)throw new Error('Simpan hasil terlebih dahulu');
 if(plan.applied)throw new Error('Hasil ini sudah diterapkan');
 const changed=new Map(),added=[],used=new Map(),list=units(plan.result);
 if(!list.length||list.some(u=>!u.stockId))throw new Error('Hasil lama tidak bisa diterapkan. Jalankan optimasi ulang.');
 for(const u of list){
  const s=changed.get(u.stockId)||{...stocks.find(x=>x.id===u.stockId)};
  const same=u.items?s.lengthUm===u.stock.length&&!s.widthUm:s.lengthUm===u.stock.height&&s.widthUm===u.stock.width;
  if(!s.id||!same)throw new Error('Stok sudah berubah atau dihapus. Jalankan optimasi ulang.');
  if(s.quantity<1)throw new Error(`Jumlah stok "${s.name}" tidak cukup`);
  s.quantity--;changed.set(s.id,s);
  const entry=used.get(s.id)||{stockId:s.id,name:s.name,quantity:0};entry.quantity++;used.set(s.id,entry);
  const m=measure(plan.result,u);
  for(const f of m.free.filter(f=>usable(f,minUm)))added.push({id:makeId(),materialId:s.materialId,name:s.remnant?s.name:`Sisa ${s.name}`,...f,thicknessUm:s.thicknessUm??null,quantity:1,cost:Math.round((u.cost||0)*area(f)/m.total),remnant:true,fromPlanId:plan.id});
 }
 return {stocks:[...changed.values(),...added],plan:{...plan,applied:{at:now,used:[...used.values()],added:added.map(({name,lengthUm,widthUm})=>({name,lengthUm,widthUm}))}}};
}
