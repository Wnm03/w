import {validatePanelPlan} from './validator.js';
import {packCircles} from './circle.js';
import {packShapes} from './lshape.js';
// Dicatat di hasil hanya bila berbeda dari kerf biasa, agar hasil tanpa kerf X/Y tetap sama.
export const axisKerf=(kerf,kerfX=kerf,kerfY=kerf)=>kerfX===kerf&&kerfY===kerf?{}:{kerfX,kerfY};
const SORTS=[(a,b)=>b.w*b.h-a.w*a.h,(a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h)||b.w*b.h-a.w*a.h,(a,b)=>b.h-a.h||b.w-a.w,(a,b)=>b.w-a.w||b.h-a.h];
// Coba beberapa urutan, arah belah, dan cara memilih ruang. Varian pertama = baseline 0.3.0.
export function optimizePanel2D(input){
 if(input.parts.some(p=>p.shape==='circle'))return packCircles(input);
 if(input.parts.some(p=>p.shape==='L'||p.shape==='polygon'))return packShapes(input);
 if(input.roll)return packRoll(input);
 const many=input.parts.reduce((n,p)=>n+p.quantity,0)>400;let best,score;
 for(const sort of many?SORTS.slice(0,2):SORTS)for(const vertical of [false,true])for(const tight of [false,true]){
  const r=pack(input,sort,vertical,tight);if(r.status==='ERROR')return r;
  const s=[r.metrics.utilizedAreaUm2,-r.metrics.sheetCount];
  if(!best||s[0]>score[0]||s[0]===score[0]&&s[1]>score[1]){best=r;score=s;}
 }
 // Varian tambahan: arah belah mengikuti sisa, dan pilih ruang dengan luas paling pas. Hanya dipakai bila lebih baik.
 if(input.extra)for(const sort of SORTS)for(const vertical of [false,true,'short','long'])for(const tight of [true,'area']){
  if(typeof vertical==='boolean'&&tight!=='area')continue;
  const r=pack(input,sort,vertical,tight);if(r.status==='ERROR')return r;
  const s=[r.metrics.utilizedAreaUm2,-r.metrics.sheetCount];
  if(s[0]>score[0]||s[0]===score[0]&&s[1]>score[1]){best=r;score=s;}
 }
 return best;
}
export function pack({stockWidth,stockHeight,parts,kerf=0,kerfX=kerf,kerfY=kerf,trim=0,maxStock,turn},sort=SORTS[0],vertical=false,tight=false){
 if(maxStock!==undefined&&(!Number.isSafeInteger(maxStock)||maxStock<1))throw new Error('Jumlah stok tidak valid');
 const W=stockWidth-2*trim,H=stockHeight-2*trim;if(W<=0||H<=0)throw new Error('Area efektif stok tidak valid');
 const items=[];for(const p of parts)for(let i=0;i<p.quantity;i++)items.push({partId:p.id,name:p.name,w:p.grain==='width'?p.lengthUm:p.widthUm,h:p.grain==='width'?p.widthUm:p.lengthUm,rotate:!p.grain&&p.allowRotate,flip:p.grain==='width'});
 // turn = arah yang dicoba lebih dulu untuk part yang boleh diputar: 'all' dibalik, 'wide' rebah, 'tall' tegak.
 if(turn)for(const p of items)if(p.rotate&&(turn==='all'||(turn==='wide'?p.h>p.w:p.w>p.h))){[p.w,p.h]=[p.h,p.w];p.flip=!p.flip;}
 items.sort(sort);const sheets=[],unplaced=[];
 const split=(free,x,y,w,h,fw,fh)=>{const v=typeof vertical==='boolean'?vertical:(fw-w<fh-h)===(vertical==='short');if(fw-w-kerfX>0)free.push({x:x+w+kerfX,y,w:fw-w-kerfX,h:v?fh:h});if(fh-h-kerfY>0)free.push({x,y:y+h+kerfY,w:v?w:fw,h:fh-h-kerfY});};
 for(const p of items){let pick=null;
  search:for(const s of sheets)for(let k=0;k<s.free.length;k++){const f=s.free[k];for(const rot of [false,true]){if(rot&&!p.rotate)continue;const w=rot?p.h:p.w,h=rot?p.w:p.h;if(w>f.w||h>f.h)continue;const gap=tight==='area'?f.w*f.h-w*h:Math.min(f.w-w,f.h-h);if(!pick||gap<pick.gap)pick={s,k,f,w,h,rot,gap};if(!tight)break search;}}
  let placed=false;if(pick){const {s,k,f,w,h,rot}=pick;s.placements.push({partId:p.partId,name:p.name,x:f.x,y:f.y,width:w,height:h,rotated:rot!==p.flip});s.free.splice(k,1);split(s.free,f.x,f.y,w,h,f.w,f.h);placed=true;}
 if(!placed){let w=p.w,h=p.h,rot=false;if((w>W||h>H)&&p.rotate&&p.h<=W&&p.w<=H){w=p.h;h=p.w;rot=true;}if(w>W||h>H){unplaced.push({partId:p.partId,name:p.name,width:p.flip?p.h:p.w,height:p.flip?p.w:p.h,reason:'oversize'});continue;}if(sheets.length>=(maxStock??Infinity)){unplaced.push({partId:p.partId,name:p.name,width:p.flip?p.h:p.w,height:p.flip?p.w:p.h,reason:'stock'});continue;}const s={id:`sheet-${sheets.length+1}`,placements:[{partId:p.partId,name:p.name,x:trim,y:trim,width:w,height:h,rotated:rot!==p.flip}],free:[]}; split(s.free,trim,trim,w,h,W,H);sheets.push(s);}}
 const cleanSheets=sheets.map(({free,...s})=>({...s,offcuts:free}));const validation=validatePanelPlan({sheets:cleanSheets,unplaced},{stockWidth,stockHeight,parts,trim,kerf,kerfX,kerfY});if(!validation.valid)return {status:'ERROR',errors:validation.errors};
 return {status:unplaced.length?'INFEASIBLE':'FEASIBLE',stock:{width:stockWidth,height:stockHeight,trim,kerf,...axisKerf(kerf,kerfX,kerfY)},unplaced,algorithm:'guillotine-shelf-baseline',version:'0.3.0',sheets:cleanSheets,validation,metrics:{sheetCount:sheets.length,required:items.length,placed:items.length-unplaced.length,unplaced:unplaced.length,utilizedAreaUm2:sheets.reduce((n,s)=>n+s.placements.reduce((m,p)=>m+p.width*p.height,0),0)}};
}

// Gulungan: susun per jalur melintang agar panjang yang terpakai sependek mungkin (heuristik).
export function packRoll({stockWidth,stockHeight,parts,kerf=0,kerfX=kerf,kerfY=kerf,trim=0,maxStock=Infinity}){
 const W=stockWidth-2*trim,H=stockHeight-2*trim;if(W<=0||H<=0)throw new Error('Area efektif stok tidak valid');
 const items=[];for(const p of parts)for(let i=0;i<p.quantity;i++){const flip=p.grain==='width';
  const ways=[false,true].filter(r=>!r||!p.grain&&p.allowRotate).map(r=>{const t=r!==flip;return {w:t?p.lengthUm:p.widthUm,h:t?p.widthUm:p.lengthUm,rotated:t};});
  items.push({p,ways:ways.filter(o=>o.w<=W&&o.h<=H).sort((a,b)=>a.h-b.h)});}
 items.sort((a,b)=>(b.ways[0]?.h||0)-(a.ways[0]?.h||0)||(b.ways[0]?.w||0)-(a.ways[0]?.w||0));
 const sheets=[],unplaced=[],end=trim+H,miss=(p,reason)=>unplaced.push({partId:p.id,name:p.name,width:p.widthUm,height:p.lengthUm,reason});
 for(const {p,ways} of items){
  if(!ways.length){miss(p,'oversize');continue;}
  let spot;for(const s of sheets){for(const r of s.rows){const o=ways.find(o=>o.h<=r.h&&r.x+o.w<=trim+W);if(o){spot={s,r,o};break;}}if(spot)break;}
  if(!spot){let s,o;for(const x of sheets){o=ways.find(o=>x.next+o.h<=end);if(o){s=x;break;}}
   if(!s){if(sheets.length>=maxStock){miss(p,'stock');continue;}s={id:`sheet-${sheets.length+1}`,placements:[],rows:[],next:trim};sheets.push(s);o=ways[0];}
   const r={x:trim,y:s.next,h:o.h};s.rows.push(r);s.next+=o.h+kerfY;spot={s,r,o};}
  const {s,r,o}=spot;s.placements.push({partId:p.id,name:p.name,x:r.x,y:r.y,width:o.w,height:o.h,rotated:o.rotated});r.x+=o.w+kerfX;
 }
 const clean=sheets.map(({rows,next,...s})=>({...s,usedUm:next-kerfY,offcuts:[...rows.filter(r=>r.x<trim+W).map(r=>({x:r.x,y:r.y,w:trim+W-r.x,h:r.h})),...(next<end?[{x:trim,y:next,w:W,h:end-next}]:[])]}));
 const required=items.length,used=clean.reduce((n,s)=>n+s.placements.reduce((t,q)=>t+q.width*q.height,0),0),long=clean.reduce((n,s)=>n+s.usedUm,0);
 return {status:unplaced.length?'INFEASIBLE':'FEASIBLE',algorithm:'roll-shelf',version:'0.4.0',sheets:clean,unplaced,stock:{width:stockWidth,height:stockHeight,trim,kerf,...axisKerf(kerf,kerfX,kerfY)},metrics:{required,placed:required-unplaced.length,unplaced:unplaced.length,sheetCount:clean.length,utilizedAreaUm2:used,utilization:long?used/(long*stockWidth):0}};
}
