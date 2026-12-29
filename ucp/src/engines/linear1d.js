import {safeAdd} from '../domain/units.js';
import {validate1D} from './validator.js';
export function optimize1D({stockLengthUm,parts,kerfUm=0,endTrimUm=0,stockCost=0,maxStock}){
 if(maxStock!==undefined&&(!Number.isSafeInteger(maxStock)||maxStock<1))throw new Error('Jumlah stok tidak valid');
 if(!Number.isSafeInteger(stockLengthUm)||stockLengthUm<=0)throw new Error('Panjang stok tidak valid');
 if(!Number.isSafeInteger(kerfUm)||kerfUm<0||!Number.isSafeInteger(endTrimUm)||endTrimUm<0||endTrimUm>=stockLengthUm)throw new Error('Kerf/trim tidak valid');
 const items=[];for(const p of parts){if(!Number.isSafeInteger(p.lengthUm)||p.lengthUm<=0||!Number.isInteger(p.quantity)||p.quantity<1)throw new Error(`Part ${p.name||''} tidak valid`);for(let i=0;i<p.quantity;i++)items.push({partId:p.id,name:p.name,lengthUm:p.lengthUm,instance:i+1});}
 items.sort((a,b)=>b.lengthUm-a.lengthUm||String(a.partId).localeCompare(String(b.partId)));
 const usable=stockLengthUm-endTrimUm,unplaced=items.filter(item=>item.lengthUm>usable).map(item=>({...item,reason:'oversize'})),placeable=items.filter(item=>item.lengthUm<=usable),bars=[];
 for(const item of placeable){let target=null;for(const bar of bars){const extra=item.lengthUm+(bar.cuts?kerfUm:0);if(bar.usedUm+extra<=usable){target=bar;break;}}
  if(!target){if(bars.length>=(maxStock??Infinity)){unplaced.push({...item,reason:'stock'});continue;}target={id:`bar-${bars.length+1}`,items:[],usedUm:0,cuts:0};bars.push(target);}
  const extra=item.lengthUm+(target.cuts?kerfUm:0);target.usedUm=safeAdd(target.usedUm,extra);target.items.push(item);target.cuts++;
 }
 const placedItems=bars.flatMap(b=>b.items),placed=placedItems.length,wasteUm=bars.reduce((n,b)=>n+usable-b.usedUm,0),status=unplaced.length?'INFEASIBLE':'FEASIBLE';
 const check=validate1D({bars,unplaced},{stockLengthUm,parts,kerfUm,endTrimUm});if(!check.valid)return {status:'ERROR',errors:check.errors};
 return {status,stock:{length:stockLengthUm,trim:endTrimUm,kerf:kerfUm},algorithm:'FFD-kerf-between-parts',version:'1.1.0',bars,unplaced,metrics:{required:items.length,placed,unplaced:unplaced.length,stockCount:bars.length,totalPartLengthUm:placedItems.reduce((n,x)=>safeAdd(n,x.lengthUm),0),kerfUm:bars.reduce((n,b)=>n+Math.max(0,b.items.length-1)*kerfUm,0),wasteUm,estimatedCost:bars.length*stockCost}};
}
