import {all,put,change} from '../storage/db.js';
import {CATALOG,presetFields,exportCatalog,importCatalog} from '../domain/catalog.js';
import {SHAPE_FIELDS,makeVariant} from '../domain/variants.js';
import {makeMaterial,id as newId} from '../domain/models.js';

const panel=document.querySelector('#variant-panel');
const box=document.createElement('details');
box.innerHTML=`<summary>Tambah dari katalog referensi</summary><form class="studio-grid"><label>Kategori<select name="group"></select></label><label>Bahan<select name="bahan"></select></label><label>Ukuran nominal<select name="size"></select></label><label>Tebal referensi<select name="thick"></select></label><div data-dims></div><label>Ukuran sudah diukur sendiri?<select name="sizeStatus"><option value="belum">Belum diverifikasi</option><option value="aktual">Ya, isian di atas ukuran aktual</option></select></label><label>Merek / pemasok<input name="supplier" maxlength="80"></label><button class="button button-primary">Tambah varian</button><p role="status"></p></form><p>Ukuran referensi bukan standar semua merek. Yang dipakai untuk optimasi adalah angka di isian ukuran (mm).</p>`;
panel.append(box);
const form=box.querySelector('form'),f=form.elements,dims=form.querySelector('[data-dims]'),status=form.querySelector('[role=status]');
const options=(select,values,empty)=>select.replaceChildren(...(empty?[new Option(empty,'')]:[]),...values.map(v=>new Option(v,v)));
const item=()=>CATALOG.find(x=>x.name===f.bahan.value);
function fill(){
  const x=item(),values={length:x.length,...presetFields(x,f.size.value),...(f.thick.value&&{thickness:f.thick.value})};
  dims.replaceChildren(...SHAPE_FIELDS[x.shape].map(([key,label,required])=>{const l=document.createElement('label'),i=document.createElement('input');l.textContent=`${label} (mm)${required?'':', opsional'}`;i.name=key;i.inputMode='decimal';i.required=required;i.value=values[key]??'';l.append(i);return l;}));
}
function pickItem(){const x=item();options(f.size,x.sizes,'Ukuran sendiri');if(x.sizes.length)f.size.selectedIndex=1;options(f.thick,x.thick,'Isi sendiri');fill();}
function pickGroup(){options(f.bahan,CATALOG.filter(x=>x.group===f.group.value).map(x=>x.name));pickItem();}
options(f.group,[...new Set(CATALOG.map(x=>x.group))]);pickGroup();
f.group.onchange=pickGroup;f.bahan.onchange=pickItem;f.size.onchange=f.thick.onchange=fill;
form.onsubmit=async e=>{
  e.preventDefault();
  try{
    const x=item(),input=Object.fromEntries(new FormData(form));
    const nominal=[f.size.value,f.thick.value&&`tebal ${f.thick.value}`].filter(Boolean).join(', ');
    const [materials,variants]=await Promise.all(['materials','materialVariants'].map(all));
    const found=materials.find(m=>m.name.toLowerCase()===x.name.toLowerCase());
    const material=found??makeMaterial({name:x.name,category:x.type,unit:x.type==='panel'?'lembar':x.type==='roll'?'roll':'batang',group:x.group},newId());
    const variant=makeVariant({...input,materialId:material.id,shape:x.shape,nominal,note:'Dari katalog referensi'});
    variant.name=`${x.name} ${variant.name}`;
    if(variants.some(v=>v.materialId===material.id&&v.name===variant.name))throw new Error('Varian ini sudah ada.');
    if(!found)await put('materials',material);
    await put('materialVariants',variant);
    status.textContent=`${variant.name} ditambahkan. Lanjut: isi stoknya di Persediaan.`;
    document.dispatchEvent(new Event('ucp-refresh'));
    document.querySelector('#variant-search').dispatchEvent(new Event('input'));
  }catch(err){status.textContent=err.message;}
};

const io=document.createElement('div');
io.innerHTML=`<button type="button" class="button button-outline">Ekspor katalog</button> <label>Impor katalog (.json)<input type="file" accept=".json,application/json"></label><p role="status"></p>`;
box.append(io);
const [out,note]=[io.querySelector('button'),io.querySelector('[role=status]')],file=io.querySelector('input');
out.onclick=async()=>{
  const [materials,variants]=await Promise.all(['materials','materialVariants'].map(all)),a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(exportCatalog(materials,variants),null,2)],{type:'application/json'}));a.download='ucp-katalog.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  note.textContent=`${materials.length} material, ${variants.length} varian diekspor.`;
};
file.onchange=async()=>{
  try{
    const picked=file.files[0];if(!picked)return;
    const [materials,variants]=await Promise.all(['materials','materialVariants'].map(all));
    const {added,skipped}=importCatalog(JSON.parse(await picked.text()),materials,variants);
    await change({puts:added});
    note.textContent=`Ditambah ${added.materials.length} material, ${added.materialVariants.length} varian. ${skipped} varian sudah ada.`;
    document.dispatchEvent(new Event('ucp-refresh'));document.querySelector('#variant-search').dispatchEvent(new Event('input'));
  }catch(err){note.textContent=err.message;}finally{file.value='';}
};
