import {all,put,change} from '../storage/db.js';
import {makeCuttingProfile,applyProfile,profileWarnings,CUT_METHODS} from '../domain/cutting-profile.js';

const form=document.querySelector('#profile-form'),list=document.querySelector('#profile-list'),status=document.querySelector('#profile-status');
const select=form.elements.materialId,variantSelect=form.elements.variantId;
for(const m of CUT_METHODS)form.elements.method.add(new Option(m.replaceAll('_',' '),m));
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};

async function render(){
  const [materials,profiles,variants]=await Promise.all([all('materials'),all('cuttingProfiles'),all('materialVariants')]);
  const old=select.value;
  select.replaceChildren(...materials.map(m=>new Option(m.name,m.id)));
  if(materials.some(m=>m.id===old))select.value=old;
  const oldVariant=variantSelect.value,own=variants.filter(v=>v.materialId===select.value);
  variantSelect.replaceChildren(new Option('Semua varian material ini',''),...own.map(v=>new Option(v.name,v.id)));
  if(own.some(v=>v.id===oldVariant))variantSelect.value=oldVariant;
  list.replaceChildren(...profiles.map(p=>{
    const m=materials.find(x=>x.id===p.materialId),v=p.variantId&&variants.find(x=>x.id===p.variantId),li=el('li',`${m?m.name:'(material dihapus)'}${v?' · '+v.name:''} · ${p.name} · kerf ${p.kerfUm/1000} mm · trim ${p.trimStartUm/1000} mm `);
    const use=el('button','Pakai'),del=el('button','Hapus');use.type=del.type='button';use.disabled=!m;
    if(v)use.textContent='Pakai di varian';
    use.onclick=()=>run(async()=>{if(v){await put('materialVariants',{...v,profileId:p.id,updatedAt:new Date().toISOString()});return `Profil dipilih untuk varian ${v.name}. Hitung ulang job untuk memakainya.`;}await put('materials',applyProfile(m,p));return `Kerf/trim ${m.name} diganti. Hitung ulang job untuk memakainya.`;});
    del.onclick=()=>{if(confirm(`Hapus profil ${p.name}?`))run(async()=>{await change({puts:{materialVariants:variants.filter(x=>x.profileId===p.id).map(({profileId,...x})=>x)},dels:{cuttingProfiles:[p.id]}});return 'Profil dihapus.';});};
    li.append(use,del);return li;
  }));
}
async function run(action){try{status.textContent=await action();await render();}catch(err){status.textContent=err.message;}}
form.addEventListener('submit',e=>{e.preventDefault();run(async()=>{
  const data=Object.fromEntries(new FormData(form));
  const profile=makeCuttingProfile({...data,trimEndMm:data.trimStartMm});
  await put('cuttingProfiles',profile);
  const name=select.selectedOptions[0]?.textContent??'';form.reset();
  return ['Profil tersimpan.',...profileWarnings(name)].join(' ');
});});
// Daftar material bisa berubah dari bagian lain (tambah, hapus, impor).
document.addEventListener('ucp-saved',()=>render().catch(()=>{}));
select.addEventListener('focus',()=>render().catch(()=>{}));
select.addEventListener('change',()=>render().catch(()=>{}));
variantSelect.addEventListener('focus',()=>render().catch(()=>{}));
render().catch(err=>{status.textContent=err.message;});
