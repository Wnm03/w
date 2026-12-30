// Pilihan "material / ukuran" tersimpan: varian dan ukuran beli yang diingat. Material bernama sama didahulukan.
import {kindOfShape} from './simulation.js';
const fold=s=>String(s??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('id');
export const cutText=c=>c?[c.kerfUm!=null&&`kerf ${c.kerfUm/1000} mm`,c.trimUm!=null&&`trim ${c.trimUm/1000} mm`,c.thicknessUm&&`tebal ${c.thicknessUm/1000} mm`].filter(Boolean).join(' · '):'';
const text=n=>n?String(n).replace('.',','):'';
export function sizeOptions(kind,name,materials,variants,profiles=[]){
 const out=[],add=(id,m,label,length,width,price,thick,cut=null)=>{
  if(!(length>0)||(kind==='2d')!==(width>0))return;
  out.push({id,cut,same:fold(m.name)===fold(name),length:text(length),width:text(width),price:price>0?text(price):'',
   label:`${m.name} · ${label}${text(length)}${width?' × '+text(width):''} mm${thick?` · tebal ${text(thick)}`:''}`});
 };
 for(const v of variants){const m=materials.find(x=>x.id===v.materialId);if(!m||kindOfShape(v.shape)!==kind)continue;const p=profiles.find(x=>x.id===v.profileId&&x.materialId===m.id),cut={...(p&&{kerfUm:p.kerfUm,trimUm:Math.max(p.trimStartUm||0,p.trimEndUm||0)}),...(v.thicknessUm&&{thicknessUm:v.thicknessUm})};add(`v:${v.id}`,m,`${v.name} · `,v.lengthUm/1000,kind==='2d'?v.widthUm/1000:0,v.cost,v.thicknessUm/1000||0,Object.keys(cut).length?cut:null);}
 for(const m of materials){const q=m.quick?.[kind];if(q)add(`m:${m.id}`,m,'terakhir dipakai · ',q.lengthMm,q.widthMm||0,q.price,q.cut?.thicknessUm/1000||0,q.cut??null);}
 return out.sort((a,b)=>b.same-a.same||a.label.localeCompare(b.label,'id'));
}
