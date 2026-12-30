// Gabungan beberapa ukuran stok: isi satu unit per putaran dengan hasil terpadat,
// lalu bandingkan dengan pemakaian satu ukuran saja. Hasil terbaik dipilih.
import {optimize1D} from './linear1d.js';
import {optimizePanel2D,pack,axisKerf} from './panel2d.js';
// Tebal tidak boleh tercampur: part bertebal hanya memakai stok bertebal sama.
// `thicknesses` = semua tebal stok material itu (juga saat hanya satu stok dipilih).
// Varian tidak boleh tercampur: part bervarian hanya memakai stok varian yang sama.
// `catalog` = semua baris stok material+jenis itu (juga saat hanya satu stok dipilih).
const variantKey=x=>x.variantId||'';
export function resolveVariants(parts,catalog){
 const live=catalog.filter(s=>s.quantity>0),keys=[...new Set((live.length?live:catalog).map(variantKey))];
 // Part tanpa varian: pakai stok tanpa varian; bila tidak ada, satu-satunya varian yang tersedia.
 const fallback=keys.includes('')?'':keys.length===1?keys[0]:null;
 const open=parts.filter(p=>!p.variantId);
 if(fallback===null&&open.length)throw new Error(`Pilih varian part: stok material ini punya ${keys.length} varian berbeda. Belum dipilih: ${open.map(p=>p.name).join(', ')}`);
 return parts.map(p=>p.variantId||fallback);
}
export function optimizeMulti(kind,input){
 const {stocks,parts,catalog=stocks}=input;
 if(!stocks?.length)throw new Error('Stok tidak tersedia');
 if(![...catalog,...parts].some(x=>x.variantId))return byThickness(kind,input);
 const keys=resolveVariants(parts,catalog),results=[];
 for(const key of new Set(keys)){
  const list=parts.filter((p,i)=>keys[i]===key),pool=stocks.filter(s=>variantKey(s)===key&&s.quantity>0);
  if(!pool.length){results.push({list,result:null,reason:catalog.some(s=>variantKey(s)===key)?'stock':'varian'});continue;}
  const thicknesses=[...new Set(catalog.filter(s=>variantKey(s)===key).map(s=>s.thicknessUm).filter(Boolean))];
  const own=input.cuts?.[key];
  if(!input.cuts||!Object.keys(input.cuts).length){results.push({list,result:byThickness(kind,{...input,stocks:pool,parts:list,thicknesses})});continue;}
  // Varian berprofil memakai kerf/trim sendiri; setiap unit mencatat nilai yang dipakai.
  const set={...input,stocks:pool,parts:list,thicknesses};if(own){delete set.kerfX;delete set.kerfY;Object.assign(set,own);}
  const result=byThickness(kind,set),{kerf=0,kerfX,kerfY,trim=0}=set,shaped=kind==='2d'&&(kerfX!=null||kerfY!=null)&&list.some(p=>p.shape);
  const cut={trim,kerf:shaped?Math.max(kerfX??kerf,kerfY??kerf):kerf,...(!shaped&&kind==='2d'&&axisKerf(kerf,kerfX,kerfY))};
  const field=kind==='1d'?'bars':'sheets';
  results.push({list,result:{...result,[field]:result[field].map(u=>({...u,stock:{...u.stock,...cut}}))}});
 }
 return results.length===1&&results[0].result?results[0].result:merge(kind,input,results);
}
function byThickness(kind,input){
 // Bentuk L, lingkaran, dan poligon hanya mengenal satu jarak: pakai yang terbesar agar tidak pernah kurang.
 if(kind==='2d'&&(input.kerfX!=null||input.kerfY!=null)&&input.parts.some(p=>p.shape)){const {kerfX,kerfY,kerf=0,...rest}=input;input={...rest,kerf:Math.max(kerfX??kerf,kerfY??kerf)};}
 const {stocks,parts}=input;
 if(!stocks?.length)throw new Error('Stok tidak tersedia');
 const known=input.thicknesses??[...new Set(stocks.map(s=>s.thicknessUm).filter(Boolean))],blank=parts.filter(p=>!p.thicknessUm);
 if(known.length>1&&blank.length)throw new Error(`Isi tebal part: stok material ini punya tebal ${known.map(t=>t/1000).join(' dan ')} mm. Belum diisi: ${blank.map(p=>p.name).join(', ')}`);
 // Semua stok satu tebal yang sama: part bertebal itu digabung dengan part tanpa tebal.
 const only=stocks.every(s=>s.thicknessUm&&s.thicknessUm===stocks[0].thicknessUm)?stocks[0].thicknessUm:null;
 const need=p=>p.thicknessUm&&p.thicknessUm!==only?p.thicknessUm:0;
 // Tebal tertentu dihitung dulu, sisanya memakai stok yang belum terpakai.
 const groups=[...new Set(parts.map(need))].sort((a,b)=>b-a);
 if(groups.length<2&&!groups[0])return nest(kind,input);
 let left=stocks.map(s=>({...s}));const results=[];
 for(const t of groups){
  const list=parts.filter(p=>need(p)===t),pool=left.filter(s=>(!t||s.thicknessUm===t)&&s.quantity>0);
  if(!pool.length){results.push({list,result:null,reason:t?'tebal':'stock',t});continue;}
  const result=nest(kind,{...input,stocks:pool,parts:list});results.push({list,result,t});
  for(const u of result.bars||result.sheets)left=left.map(s=>s.id===u.stockId?{...s,quantity:s.quantity-1}:s);
 }
 return merge(kind,input,results);
}
function merge(kind,{stocks,parts,kerf=0,kerfX,kerfY,trim=0},results){
 const bar=kind==='1d',key=bar?'bars':'sheets',units=[],unplaced=[];
 for(const {list,result,reason,t} of results){
  if(result){units.push(...result[key]);unplaced.push(...result.unplaced.map(u=>t?{...u,thicknessUm:t}:u));continue;}
  // Stok tebal itu tidak ada, atau sudah habis dipakai.
  const why=reason==='tebal'&&stocks.some(s=>s.thicknessUm===t)?'stock':reason;
  for(const p of list)for(let i=0;i<p.quantity;i++)unplaced.push({partId:p.id,name:p.name,reason:why,...(t&&{thicknessUm:t}),...(bar?{lengthUm:p.lengthUm}:{width:p.widthUm,height:p.lengthUm})});
 }
 const numbered=units.map((u,i)=>({...u,id:`${bar?'bar':'sheet'}-${i+1}`}));
 const items=u=>bar?u.items:u.placements,sum=(list,f)=>list.reduce((n,x)=>n+f(x),0);
 const used=sum(numbered,u=>sum(items(u),i=>bar?i.lengthUm:i.area??i.width*i.height)),area=sum(numbered,u=>bar?u.stock.length:u.stock.width*(u.usedUm||u.stock.height));
 const required=sum(parts,p=>p.quantity),metrics={required,placed:required-unplaced.length,unplaced:unplaced.length,estimatedCost:sum(numbered,u=>u.cost),utilization:area?used/area:0};
 const base={status:unplaced.length?'INFEASIBLE':'FEASIBLE',unplaced,version:'0.4.0'};
 return bar?{...base,algorithm:'multi-stock-FFD',bars:numbered,stock:{length:stocks[0].lengthUm,trim,kerf},metrics:{...metrics,stockCount:numbered.length,wasteUm:sum(numbered,u=>u.stock.length-(u.stock.trim??trim)-u.usedUm)}}
  :{...base,algorithm:'multi-stock-guillotine',sheets:numbered,stock:{width:stocks[0].widthUm,height:stocks[0].lengthUm,trim,kerf,...axisKerf(kerf,kerfX,kerfY)},metrics:{...metrics,sheetCount:numbered.length}};
}
// Isi satu batang sepadat mungkin (pencarian cabang-batas, dibatasi jumlah langkah).
function fullestBar(length,list,kerf,trim){
 const cap=length-trim+kerf,types=[...list].sort((a,b)=>b.lengthUm-a.lengthUm),take=types.map(()=>0),rest=[];
 for(let i=types.length-1,sum=0;i>=0;i--){sum+=(types[i].lengthUm+kerf)*types[i].quantity;rest[i]=sum;}
 let best=0,pick=null,steps=20000;
 const walk=(i,sum)=>{
  if(sum>best){best=sum;pick=[...take];}
  if(i===types.length||best===cap||steps--<=0||sum+Math.min(rest[i],cap-sum)<=best)return;
  const w=types[i].lengthUm+kerf;
  for(let n=Math.min(types[i].quantity,Math.floor((cap-sum)/w));n>=0;n--){take[i]=n;walk(i+1,sum+n*w);}
  take[i]=0;
 };
 walk(0,0);
 if(!pick)return null;
 const items=types.flatMap((p,i)=>Array.from({length:pick[i]||0},(_,k)=>({partId:p.id,name:p.name,lengthUm:p.lengthUm,instance:k+1})));
 return {id:'bar-1',items,usedUm:best-kerf,cuts:items.length};
}
// Coba ulang dengan urutan part acak (benih tetap, hasil selalu sama). Hanya untuk satu data stok,
// dan hanya menggantikan hasil bila semua part terpasang dengan stok LEBIH SEDIKIT.
function restarts(kind,{stocks,parts,kerf,kerfX,kerfY,trim,roll},best){
 const bar=kind==='1d',count=parts.reduce((n,p)=>n+p.quantity,0),[s]=stocks;
 if(stocks.length!==1||roll||count>(bar?600:150)||best.units.length<2||[...best.left.values()].some(n=>n>0)||parts.some(p=>p.shape))return null;
 let seed=1,found=null,limit=best.units.length;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const tag={stockId:s.id,stockName:s.name,cost:s.cost||0,...(s.thicknessUm&&{thicknessUm:s.thicknessUm}),...(s.variantId&&{variantId:s.variantId})};
 for(let j=0;j<200;j++){
  if(bar){
   const items=parts.flatMap(p=>Array.from({length:p.quantity},(_,i)=>({partId:p.id,name:p.name,lengthUm:p.lengthUm,instance:i+1}))).map(x=>[x.lengthUm*(0.5+random()),x]).sort((a,b)=>b[0]-a[0]),bars=[];
   for(const [,x] of items){const b=bars.find(b=>b.usedUm+kerf+x.lengthUm<=s.lengthUm-trim);if(b){b.items.push(x);b.usedUm+=kerf+x.lengthUm;b.cuts++;}else bars.push({items:[x],usedUm:x.lengthUm,cuts:1});}
   if(bars.length<limit&&bars.length<=s.quantity&&bars.every(b=>b.usedUm<=s.lengthUm-trim)){limit=bars.length;found=bars.map((b,i)=>({id:`bar-${i+1}`,...b,...tag,stock:{length:s.lengthUm}}));}
  }else{
   const weight=new Map(),of=i=>{if(!weight.has(i.partId))weight.set(i.partId,i.w*i.h*(0.3+random()*1.4));return weight.get(i.partId);};
   const r=pack({stockWidth:s.widthUm,stockHeight:s.lengthUm,parts,kerf,kerfX,kerfY,trim},(a,b)=>of(b)-of(a),[false,true,'short','long'][j%4],[true,'area',false][j%3]);
   if(r.status==='FEASIBLE'&&r.sheets.length<limit&&r.sheets.length<=s.quantity){limit=r.sheets.length;found=r.sheets.map(u=>({...u,...tag,stock:{width:s.widthUm,height:s.lengthUm,trim}}));}
  }
 }
 return found;
}
function nest(kind,{stocks,parts,kerf=0,kerfX,kerfY,trim=0,roll=false}){
 const bar=kind==='1d',len=p=>bar?p.lengthUm:p.widthUm*p.lengthUm,size=s=>bar?s.lengthUm:s.widthUm*s.lengthUm;
 const one=(s,list,alt,turn)=>{
  if(!bar&&(s.widthUm<=2*trim||s.lengthUm<=2*trim)||bar&&s.lengthUm<=trim)return null;
  if(alt&&bar){const unit=fullestBar(s.lengthUm,list,kerf,trim);if(!unit)return null;const used=unit.items.reduce((n,i)=>n+i.lengthUm,0);return {s,unit,items:unit.items,used,fill:used/size(s)};}
  const r=bar?optimize1D({stockLengthUm:s.lengthUm,parts:list,kerfUm:kerf,endTrimUm:trim,maxStock:1}):optimizePanel2D({stockWidth:s.widthUm,stockHeight:s.lengthUm,parts:list,kerf,kerfX,kerfY,trim,maxStock:1,roll,extra:alt,turn});
  if(r.status==='ERROR')throw new Error(r.errors.join('; '));
  const unit=(bar?r.bars:r.sheets)[0];if(!unit)return null;
  const items=bar?unit.items:unit.placements,used=items.reduce((n,i)=>n+(bar?i.lengthUm:i.area??i.width*i.height),0);
  return {s,unit,items,used,fill:used/size(s)};
 };
 const run=(pool,alt,turn)=>{
  const left=new Map(parts.map(p=>[p.id,p.quantity])),have=pool.map(s=>s.quantity),units=[];
  for(;;){
   const list=parts.filter(p=>left.get(p.id)>0).map(p=>({...p,quantity:left.get(p.id)}));if(!list.length)break;
   let best,at;pool.forEach((s,i)=>{if(!have[i])return;const c=one(s,list,alt,turn);if(c&&(!best||(!!s.remnant>!!best.s.remnant)||(!!s.remnant===!!best.s.remnant&&(c.fill>best.fill||c.fill===best.fill&&size(s)<size(best.s))))){best=c;at=i;}});
   if(!best)break;
   have[at]--;for(const i of best.items)left.set(i.partId,left.get(i.partId)-1);
   const s=best.s;units.push({...best.unit,id:`${bar?'bar':'sheet'}-${units.length+1}`,stockId:s.id,stockName:s.name,cost:s.cost||0,...(s.variantId&&{variantId:s.variantId}),...(s.thicknessUm&&{thicknessUm:s.thicknessUm}),stock:bar?{length:s.lengthUm}:{width:s.widthUm,height:s.lengthUm,trim}});
  }
  const amount=u=>(bar?u.items:u.placements).reduce((m,i)=>m+(bar?i.lengthUm:i.area??i.width*i.height),0),extent=u=>bar?u.stock.length:u.stock.width*u.stock.height,old=new Set(pool.filter(s=>s.remnant).map(s=>s.id));
  // fresh = ukuran stok utuh yang dibuka, reuse = isi yang masuk ke sisa potongan.
  return {fresh:units.reduce((n,u)=>n+(old.has(u.stockId)?0:extent(u)),0),reuse:units.reduce((n,u)=>n+(old.has(u.stockId)?amount(u):0),0),units,left,used:units.reduce((n,u)=>n+(bar?u.items:u.placements).reduce((m,i)=>m+(bar?i.lengthUm:i.area??i.width*i.height),0),0),area:units.reduce((n,u)=>n+(bar?u.stock.length:u.stock.width*(u.usedUm||u.stock.height)),0)};
 };
 const pools=[stocks,...(stocks.length>1?stocks.map(s=>[s]):[])];
 // Bandingkan juga cara kedua (batang: pengisian terpadat; panel: varian guillotine tambahan).
 // Hasil cara lama didahulukan bila sama baik.
 const count=parts.reduce((n,p)=>n+p.quantity,0),alt=bar?count<=600:count<=150&&!roll&&!parts.some(p=>p.shape);
 const options=[...pools.map(p=>run(p)),...(alt?pools.map(p=>run(p,true)):[])];
 const rank=(a,b)=>b.used-a.used||a.fresh-b.fresh||b.reuse-a.reuse||a.area-b.area||a.units.length-b.units.length;
 let best=options.sort(rank)[0];
 // Lembar baru selalu dimulai dengan part tegak, jadi arah lain dicoba juga. Seri = hasil lama dipakai.
 if(!bar&&!roll&&count<=400&&(best.units.length>1||[...best.left.values()].some(n=>n>0))&&parts.some(p=>!p.grain&&p.allowRotate)&&!parts.some(p=>p.shape))
  best=[best,...['all','wide','tall'].flatMap(turn=>pools.map(p=>run(p,false,turn)))].sort(rank)[0];
 const fits=p=>stocks.some(s=>one(s,[{...p,quantity:1}]));
 const unplaced=[];for(const p of parts){const n=best.left.get(p.id);if(!n)continue;const reason=fits(p)?'stock':'oversize';for(let i=0;i<n;i++)unplaced.push(bar?{partId:p.id,name:p.name,lengthUm:p.lengthUm,reason}:{partId:p.id,name:p.name,width:p.widthUm,height:p.lengthUm,reason});}
 const fewer=restarts(kind,{stocks,parts,kerf,kerfX,kerfY,trim,roll},best);if(fewer){best.units=fewer;best.left=new Map();best.area=fewer.length*(bar?stocks[0].lengthUm:stocks[0].widthUm*stocks[0].lengthUm);}
 const required=parts.reduce((n,p)=>n+p.quantity,0),{units}=best,estimatedCost=units.reduce((n,u)=>n+u.cost,0);
 const metrics={required,placed:required-unplaced.length,unplaced:unplaced.length,estimatedCost,utilization:best.area?best.used/best.area:0};
 const base={status:unplaced.length?'INFEASIBLE':'FEASIBLE',unplaced,version:'0.4.0'};
 return bar?{...base,algorithm:'multi-stock-FFD',bars:units,stock:{length:stocks[0].lengthUm,trim,kerf},metrics:{...metrics,stockCount:units.length,wasteUm:units.reduce((n,u)=>n+u.stock.length-trim-u.usedUm,0)}}
  :{...base,algorithm:'multi-stock-guillotine',sheets:units,stock:{width:stocks[0].widthUm,height:stocks[0].lengthUm,trim,kerf,...axisKerf(kerf,kerfX,kerfY)},metrics:{...metrics,sheetCount:units.length}};
}

// Kebutuhan beli: stok yang ada dipakai dulu, sisa part dihitung dengan ukuran stok utuh tanpa batas jumlah.
// `parts` = part yang belum dipotong; `stocks` = semua data stok material+jenis itu (jumlah 0 ikut sebagai ukuran).
export function purchaseNeeds(kind,input){
 const {stocks,parts}=input,owned=stocks.filter(s=>s.quantity>0);
 const thicknesses=[...new Set(stocks.map(s=>s.thicknessUm).filter(Boolean))];
 const lack=(list,unplaced)=>list.map(p=>({...p,quantity:unplaced.filter(u=>u.partId===p.id).length})).filter(p=>p.quantity);
 const catalog=stocks,rest=owned.length?lack(parts,optimizeMulti(kind,{...input,stocks:owned,thicknesses,catalog}).unplaced):parts;
 if(!rest.length)return {buy:[],unmet:[]};
 const total=rest.reduce((n,p)=>n+p.quantity,0),shop=stocks.filter(s=>!s.remnant).map(s=>({...s,quantity:total}));
 if(!shop.length)return {buy:[],unmet:rest.map(p=>({name:p.name,quantity:p.quantity,reason:'ukuran'}))};
 const r=optimizeMulti(kind,{...input,stocks:shop,parts:rest,thicknesses,catalog}),count=new Map();
 for(const u of r.bars||r.sheets)count.set(u.stockId,(count.get(u.stockId)||0)+1);
 const buy=[...count].map(([id,quantity])=>{const s=shop.find(x=>x.id===id);return {lengthUm:s.lengthUm,widthUm:s.widthUm??null,thicknessUm:s.thicknessUm??null,quantity,cost:s.cost||0,...(s.variantId&&{variantId:s.variantId})};});
 return {buy,unmet:lack(rest,r.unplaced).map(p=>({name:p.name,quantity:p.quantity,reason:r.unplaced.find(u=>u.partId===p.id).reason}))};
}
