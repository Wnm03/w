// Gabungan beberapa ukuran stok: isi satu unit per putaran dengan hasil terpadat,
// lalu bandingkan dengan pemakaian satu ukuran saja. Hasil terbaik dipilih.
import {optimize1D} from './linear1d.js';
import {optimizePanel2D} from './panel2d.js';
export function optimizeMulti(kind,{stocks,parts,kerf=0,trim=0,roll=false}){
 if(!stocks?.length)throw new Error('Stok tidak tersedia');
 const bar=kind==='1d',len=p=>bar?p.lengthUm:p.widthUm*p.lengthUm,size=s=>bar?s.lengthUm:s.widthUm*s.lengthUm;
 const one=(s,list)=>{
  if(!bar&&(s.widthUm<=2*trim||s.lengthUm<=2*trim)||bar&&s.lengthUm<=trim)return null;
  const r=bar?optimize1D({stockLengthUm:s.lengthUm,parts:list,kerfUm:kerf,endTrimUm:trim,maxStock:1}):optimizePanel2D({stockWidth:s.widthUm,stockHeight:s.lengthUm,parts:list,kerf,trim,maxStock:1,roll});
  if(r.status==='ERROR')throw new Error(r.errors.join('; '));
  const unit=(bar?r.bars:r.sheets)[0];if(!unit)return null;
  const items=bar?unit.items:unit.placements,used=items.reduce((n,i)=>n+(bar?i.lengthUm:i.area??i.width*i.height),0);
  return {s,unit,items,used,fill:used/size(s)};
 };
 const run=pool=>{
  const left=new Map(parts.map(p=>[p.id,p.quantity])),have=pool.map(s=>s.quantity),units=[];
  for(;;){
   const list=parts.filter(p=>left.get(p.id)>0).map(p=>({...p,quantity:left.get(p.id)}));if(!list.length)break;
   let best,at;pool.forEach((s,i)=>{if(!have[i])return;const c=one(s,list);if(c&&(!best||(!!s.remnant>!!best.s.remnant)||(!!s.remnant===!!best.s.remnant&&(c.fill>best.fill||c.fill===best.fill&&size(s)<size(best.s))))){best=c;at=i;}});
   if(!best)break;
   have[at]--;for(const i of best.items)left.set(i.partId,left.get(i.partId)-1);
   const s=best.s;units.push({...best.unit,id:`${bar?'bar':'sheet'}-${units.length+1}`,stockId:s.id,stockName:s.name,cost:s.cost||0,stock:bar?{length:s.lengthUm}:{width:s.widthUm,height:s.lengthUm,trim}});
  }
  const amount=u=>(bar?u.items:u.placements).reduce((m,i)=>m+(bar?i.lengthUm:i.area??i.width*i.height),0),extent=u=>bar?u.stock.length:u.stock.width*u.stock.height,old=new Set(pool.filter(s=>s.remnant).map(s=>s.id));
  // fresh = ukuran stok utuh yang dibuka, reuse = isi yang masuk ke sisa potongan.
  return {fresh:units.reduce((n,u)=>n+(old.has(u.stockId)?0:extent(u)),0),reuse:units.reduce((n,u)=>n+(old.has(u.stockId)?amount(u):0),0),units,left,used:units.reduce((n,u)=>n+(bar?u.items:u.placements).reduce((m,i)=>m+(bar?i.lengthUm:i.area??i.width*i.height),0),0),area:units.reduce((n,u)=>n+(bar?u.stock.length:u.stock.width*(u.usedUm||u.stock.height)),0)};
 };
 const options=[run(stocks),...(stocks.length>1?stocks.map(s=>run([s])):[])];
 const best=options.sort((a,b)=>b.used-a.used||a.fresh-b.fresh||b.reuse-a.reuse||a.area-b.area||a.units.length-b.units.length)[0];
 const fits=p=>stocks.some(s=>one(s,[{...p,quantity:1}]));
 const unplaced=[];for(const p of parts){const n=best.left.get(p.id);if(!n)continue;const reason=fits(p)?'stock':'oversize';for(let i=0;i<n;i++)unplaced.push(bar?{partId:p.id,name:p.name,lengthUm:p.lengthUm,reason}:{partId:p.id,name:p.name,width:p.widthUm,height:p.lengthUm,reason});}
 const required=parts.reduce((n,p)=>n+p.quantity,0),{units}=best,estimatedCost=units.reduce((n,u)=>n+u.cost,0);
 const metrics={required,placed:required-unplaced.length,unplaced:unplaced.length,estimatedCost,utilization:best.area?best.used/best.area:0};
 const base={status:unplaced.length?'INFEASIBLE':'FEASIBLE',unplaced,version:'0.4.0'};
 return bar?{...base,algorithm:'multi-stock-FFD',bars:units,stock:{length:stocks[0].lengthUm,trim,kerf},metrics:{...metrics,stockCount:units.length,wasteUm:units.reduce((n,u)=>n+u.stock.length-trim-u.usedUm,0)}}
  :{...base,algorithm:'multi-stock-guillotine',sheets:units,stock:{width:stocks[0].widthUm,height:stocks[0].lengthUm,trim},metrics:{...metrics,sheetCount:units.length}};
}
