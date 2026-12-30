// Saran susunan lain untuk panel: jalur lurus, dan tanpa putar (ikut serat).
import {pack} from '../engines/panel2d.js';
const SORTS=[(a,b)=>b.h-a.h||b.w-a.w,(a,b)=>b.w-a.w||b.h-a.h];
// Banyaknya garis potong berbeda; makin sedikit makin jarang menyetel ulang gergaji.
export const cutLines=r=>(r.sheets||[]).reduce((n,s)=>n+new Set(s.placements.map(p=>'x'+(p.x+p.width))).size+new Set(s.placements.map(p=>'y'+(p.y+p.height))).size,0);
export function strips(input){
 const {stocks,parts,cuts,kerf=0,kerfX,kerfY,trim=0,roll}=input,[s]=stocks;
 const thick=new Set([...stocks,...parts].map(x=>x.thicknessUm).filter(Boolean));
 if(stocks.length!==1||roll||thick.size>1||Object.keys(cuts||{}).length||parts.some(p=>p.shape)||parts.reduce((n,p)=>n+p.quantity,0)>400)return {errors:['jalur lurus belum mendukung susunan ini']};
 let best,score;
 for(const sort of SORTS)for(const vertical of [false,true]){
  const r=pack({stockWidth:s.widthUm,stockHeight:s.lengthUm,parts,kerf,kerfX,kerfY,trim,maxStock:s.quantity},sort,vertical,false);
  if(r.status==='ERROR')return r;
  const now=[r.unplaced.length,r.sheets.length,cutLines(r)];
  if(!best||(now[0]-score[0]||now[1]-score[1]||now[2]-score[2])<0){best=r;score=now;}
 }
 const sheets=best.sheets.map(u=>({...u,stockId:s.id,stockName:s.name,cost:s.cost||0,...(s.thicknessUm&&{thicknessUm:s.thicknessUm}),...(s.variantId&&{variantId:s.variantId}),stock:{width:s.widthUm,height:s.lengthUm,trim}}));
 const area=sheets.length*s.widthUm*s.lengthUm;
 return {...best,algorithm:'multi-stock-guillotine',sheets,metrics:{...best.metrics,utilization:area?best.metrics.utilizedAreaUm2/area:0,estimatedCost:sheets.length*(s.cost||0)}};
}
// Susunan cermin (isi lembar dan jumlah garis potong sama) dianggap satu pilihan.
export const signature=r=>JSON.stringify([cutLines(r),r.sheets.map(s=>s.placements.map(p=>p.width+'x'+p.height).sort()).sort()]);
