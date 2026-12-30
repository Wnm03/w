// HPL sebagai material kedua: tiap sisi dilebihi untuk dirapikan setelah ditempel.
import {rowKey,sizeMm,norm} from './quick.js';
export function hplOf(saved,typed={}){
 return {faces:Number(typed.hplFaces??saved?.faces??0),allow:String(typed.hplAllow??saved?.allow??'10'),name:String(typed.hplName??saved?.name??'HPL').trim()||'HPL'};
}
// `setting(key)` = setelan HPL material dasar. Baris HPL diturunkan, tidak diketik.
export function expandHpl(rows,setting){
 const extra=[];
 for(const r of rows){
  if(!r.widthMm)continue;
  const h=setting(rowKey(r));if(!h?.faces)continue;
  if(![1,2].includes(h.faces))throw new Error(`${r.material}: sisi HPL harus 1 atau 2`);
  const allow=Number(h.allow.trim()===''?NaN:h.allow.replace(',','.'));
  if(!(allow>=0&&allow<=100))throw new Error(`${r.material}: lebihan HPL harus 0–100 mm`);
  if(norm(h.name)===norm(r.material))throw new Error(`${r.material}: nama HPL harus beda dari material dasarnya`);
  const add=v=>Math.round((v+2*allow)*1000)/1000;
  extra.push({...r,name:`HPL ${r.name}`.slice(0,120),material:h.name.slice(0,120),lengthMm:add(r.lengthMm),widthMm:add(r.widthMm),quantity:r.quantity*h.faces,edgeL:0,edgeW:0,hpl:true});
 }
 return [...rows,...extra];
}
// Kerf/trim dari pilihan varian menggantikan setelan material untuk hitungan ini saja.
export const withCuts=materials=>materials.map(m=>{
 const c=m.quick?.['2d']?.cut||m.quick?.['1d']?.cut;
 if(c?.kerfUm==null)return m;
 const {kerfXUm,kerfYUm,...rest}=m;return {...rest,kerfUm:c.kerfUm,trimUm:c.trimUm??0};
});
