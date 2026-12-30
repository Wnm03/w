import {all,put,remove} from '../storage/db.js';
import {SHAPES,SHAPE_FIELDS,DIMS,makeVariant,isLinear,usedByRows,dimensionText,filterVariants,profilesFor} from '../domain/variants.js';
import {id as newId} from '../domain/models.js';
import {assertPlain} from '../domain/units.js';

const $=s=>document.querySelector(s);
const form=$('#variant-form'),modal=$('#variant-modal'),list=$('#variant-list'),status=$('#variant-status');
const fMaterial=$('#variant-material'),fShape=$('#variant-shape'),search=$('#variant-search');
const f=form.elements;
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
let editing=null,data={materials:[],variants:[],profiles:[]};

for(const [v,label] of Object.entries(SHAPES))f.shape.add(new Option(label,v));
fShape.add(new Option('Semua bentuk',''));for(const [v,label] of Object.entries(SHAPES))fShape.add(new Option(label,v));

async function load(){const [materials,variants,profiles]=await Promise.all(['materials','materialVariants','cuttingProfiles'].map(all));data={materials,variants,profiles};}
function keep(select,options){const old=select.value;select.replaceChildren(...options);if(options.some(o=>o.value===old))select.value=old;}

async function render(){
  await load();
  keep(fMaterial,[new Option('Semua material',''),...data.materials.map(m=>new Option(m.name,m.id))]);
  const rows=filterVariants(data.variants,data.materials,{query:search.value,materialId:fMaterial.value,shape:fShape.value});
  status.textContent=`${rows.length} dari ${data.variants.length} varian`;
  list.replaceChildren(...rows.map(card));
  if(!rows.length)list.append(el('p',data.variants.length?'Tidak ada varian yang cocok.':'Belum ada varian. Tambahkan ukuran stok yang sering dipakai.','empty-state'));
}
function card(v){
  const item=el('article','','record'),main=el('div','','record-main'),actions=el('div','','record-actions');
  const material=data.materials.find(m=>m.id===v.materialId)?.name??'?',profile=data.profiles.find(p=>p.id===v.profileId);
  const detail=[material,SHAPES[v.shape],dimensionText(v),v.color,v.grade,v.code,v.supplier,v.nominal?`nominal ${v.nominal}`:'',v.sizeStatus==='aktual'?'ukuran aktual':v.sizeStatus?'ukuran belum diverifikasi':'',v.cost?`Rp ${v.cost.toLocaleString('id-ID')}`:'',profile?`profil ${profile.name} (kerf ${profile.kerfUm/1000} mm)`:''];
  main.append(el('b',v.name),el('small',detail.filter(Boolean).join(' · ')));
  for(const [label,action] of [['Salin',()=>open({...v,name:`${v.name} (salin)`,profileId:data.profiles.find(p=>p.id===v.profileId)?.variantId?'':v.profileId},null)],['Ubah',()=>open(v,v)],['Hapus',()=>drop(v)]]){
    const b=el('button',label,'record-action');b.type='button';b.setAttribute('aria-label',`${label} varian ${v.name}`);b.onclick=action;actions.append(b);
  }
  item.append(main,actions);return item;
}
async function drop(v){
  try{
    await load();
    const bound=data.profiles.filter(p=>p.variantId===v.id).length;
    if(bound){status.textContent=`Varian masih dipakai ${bound} profil potong. Hapus profilnya dulu.`;return;}
    const used=usedByRows(v,await all('stocks'),await all('parts'));
    if(used){status.textContent=`Varian masih dipakai ${used} data stok/part. Ubah datanya dulu.`;return;}
    if(!confirm(`Hapus varian “${v.name}”?`))return;
    await remove('materialVariants',v.id);await render();
  }catch(err){status.textContent=err.message;}
}
function dims(values={}){
  $('#variant-dims').replaceChildren(...SHAPE_FIELDS[f.shape.value].map(([key,label,required])=>{
    const wrap=el('label',required?label:`${label} (opsional)`),input=el('input');
    input.name=key;input.inputMode='decimal';input.required=required;input.defaultValue=values[key]??'';wrap.append(input);return wrap;
  }));
}
function profileOptions(selected=f.profileId.value){
  const usable=profilesFor({id:editing?.id??'',materialId:f.materialId.value},data.profiles);
  f.profileId.replaceChildren(new Option('Tanpa profil',''),...usable.map(p=>new Option(`${p.name} · kerf ${p.kerfUm/1000} mm`,p.id)));
  if(usable.some(p=>p.id===selected))f.profileId.value=selected;
}
async function open(source,current){
  await load();
  if(!data.materials.length){status.textContent='Tambahkan material terlebih dahulu.';return;}
  editing=current;form.reset();$('#variant-error').textContent='';
  f.materialId.replaceChildren(...data.materials.map(m=>new Option(m.name,m.id)));
  const material=data.materials.find(m=>m.id===(source?.materialId||fMaterial.value))??data.materials[0];
  f.materialId.value=material.id;
  f.shape.value=source?.shape??(Object.hasOwn(SHAPES,material.shape)?material.shape:material.category==='bar'?'bar':material.category==='roll'?'roll':'sheet');
  const unit=source?.input?.unit??'mm';f.sizeUnit.value=unit;
  const values={};for(const [key] of SHAPE_FIELDS[f.shape.value])if(source?.[key+'Um'])values[key]=source.input?.[key]??String(source[key+'Um']/1000);
  dims(values);
  for(const key of ['name','color','grade','code','supplier','note'])f[key].value=source?.[key]??'';
  f.cost.defaultValue=source?.cost??'';f.cost.value=source?.cost??'';
  profileOptions(source?.profileId??'');
  $('#variant-title').textContent=current?'Ubah varian':'Tambah varian';
  modal.showModal();
}
f.shape.addEventListener('change',()=>{const typed=Object.fromEntries([...$('#variant-dims').querySelectorAll('input')].map(i=>[i.name,i.value]));dims(typed);});
f.materialId.addEventListener('change',()=>profileOptions());
for(const b of form.querySelectorAll('[data-close]'))b.onclick=()=>modal.close();
form.addEventListener('submit',async e=>{
  e.preventDefault();
  try{
    await load();
    assertPlain([...$('#variant-dims').querySelectorAll('input'),f.cost]);
    const input=Object.fromEntries(new FormData(form));
    // Nominal tidak ada di form ubah: dibawa dari data lama. Ukuran yang diubah = belum diverifikasi lagi.
    if(editing?.sizeStatus){const same=makeVariant(input);input.nominal=editing.nominal;input.sizeStatus=DIMS.every(k=>same[k+'Um']===editing[k+'Um'])?editing.sizeStatus:'belum';}
    if(editing&&input.materialId!==editing.materialId&&data.profiles.some(p=>p.variantId===editing.id))throw new Error('Material tidak bisa diganti: ada profil potong khusus varian ini.');
    if(editing&&(input.materialId!==editing.materialId||isLinear(input.shape)!==isLinear(editing.shape))&&usedByRows(editing,await all('stocks'),await all('parts')))throw new Error('Material atau jenis bentuk tidak bisa diganti: varian dipakai data stok/part.');
    await put('materialVariants',makeVariant({...input,createdAt:editing?.createdAt},editing?.id??newId()));
    modal.close();await render();
  }catch(err){$('#variant-error').textContent=err.message;}
});
$('#variant-add').onclick=()=>open(null,null).catch(err=>{status.textContent=err.message;});
const refresh=()=>render().catch(err=>{status.textContent=err.message;});
for(const c of [fMaterial,fShape])c.addEventListener('change',refresh);
search.addEventListener('input',refresh);
document.addEventListener('ucp-saved',refresh);
document.addEventListener('ucp-variants',async e=>{await render();fMaterial.value=e.detail;search.value='';fShape.value='';await render();$('#variant-panel').scrollIntoView();});
refresh();
