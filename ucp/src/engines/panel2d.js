import {validatePanelPlan} from './validator.js';
const SORTS=[(a,b)=>b.w*b.h-a.w*a.h,(a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h)||b.w*b.h-a.w*a.h,(a,b)=>b.h-a.h||b.w-a.w,(a,b)=>b.w-a.w||b.h-a.h];
// Coba beberapa urutan, arah belah, dan cara memilih ruang. Varian pertama = baseline 0.3.0.
export function optimizePanel2D(input){
 const many=input.parts.reduce((n,p)=>n+p.quantity,0)>400;let best,score;
 for(const sort of many?SORTS.slice(0,2):SORTS)for(const vertical of [false,true])for(const tight of [false,true]){
  const r=pack(input,sort,vertical,tight);if(r.status==='ERROR')return r;
  const s=[r.metrics.utilizedAreaUm2,-r.metrics.sheetCount];
  if(!best||s[0]>score[0]||s[0]===score[0]&&s[1]>score[1]){best=r;score=s;}
 }
 return best;
}
export function pack({stockWidth,stockHeight,parts,kerf=0,trim=0,maxStock},sort=SORTS[0],vertical=false,tight=false){
 if(maxStock!==undefined&&(!Number.isSafeInteger(maxStock)||maxStock<1))throw new Error('Jumlah stok tidak valid');
 const W=stockWidth-2*trim,H=stockHeight-2*trim;if(W<=0||H<=0)throw new Error('Area efektif stok tidak valid');
 const items=[];for(const p of parts)for(let i=0;i<p.quantity;i++)items.push({partId:p.id,name:p.name,w:p.widthUm,h:p.lengthUm,rotate:p.allowRotate});
 items.sort(sort);const sheets=[],unplaced=[];
 const split=(free,x,y,w,h,fw,fh)=>{if(fw-w-kerf>0)free.push({x:x+w+kerf,y,w:fw-w-kerf,h:vertical?fh:h});if(fh-h-kerf>0)free.push({x,y:y+h+kerf,w:vertical?w:fw,h:fh-h-kerf});};
 for(const p of items){let pick=null;
  search:for(const s of sheets)for(let k=0;k<s.free.length;k++){const f=s.free[k];for(const rot of [false,true]){if(rot&&!p.rotate)continue;const w=rot?p.h:p.w,h=rot?p.w:p.h;if(w>f.w||h>f.h)continue;const gap=Math.min(f.w-w,f.h-h);if(!pick||gap<pick.gap)pick={s,k,f,w,h,rot,gap};if(!tight)break search;}}
  let placed=false;if(pick){const {s,k,f,w,h,rot}=pick;s.placements.push({partId:p.partId,name:p.name,x:f.x,y:f.y,width:w,height:h,rotated:rot});s.free.splice(k,1);split(s.free,f.x,f.y,w,h,f.w,f.h);placed=true;}
 if(!placed){let w=p.w,h=p.h,rot=false;if((w>W||h>H)&&p.rotate&&p.h<=W&&p.w<=H){w=p.h;h=p.w;rot=true;}if(w>W||h>H){unplaced.push({partId:p.partId,name:p.name,width:p.w,height:p.h,reason:'oversize'});continue;}if(sheets.length>=(maxStock??Infinity)){unplaced.push({partId:p.partId,name:p.name,width:p.w,height:p.h,reason:'stock'});continue;}const s={id:`sheet-${sheets.length+1}`,placements:[{partId:p.partId,name:p.name,x:trim,y:trim,width:w,height:h,rotated:rot}],free:[]}; split(s.free,trim,trim,w,h,W,H);sheets.push(s);}}
 const cleanSheets=sheets.map(({free,...s})=>({...s,offcuts:free}));const validation=validatePanelPlan({sheets:cleanSheets,unplaced},{stockWidth,stockHeight,parts,trim,kerf});if(!validation.valid)return {status:'ERROR',errors:validation.errors};
 return {status:unplaced.length?'INFEASIBLE':'FEASIBLE',stock:{width:stockWidth,height:stockHeight,trim},unplaced,algorithm:'guillotine-shelf-baseline',version:'0.3.0',sheets:cleanSheets,validation,metrics:{sheetCount:sheets.length,required:items.length,placed:items.length-unplaced.length,unplaced:unplaced.length,utilizedAreaUm2:sheets.reduce((n,s)=>n+s.placements.reduce((m,p)=>m+p.width*p.height,0),0)}};
}
