// Satu sumber untuk semua dropdown material: dikelompokkan per Kategori, dan isian mengikuti kategori.
import {all} from '../storage/db.js';
import {isLinear} from '../domain/variants.js';
const $=s=>document.querySelector(s);
export const CATEGORIES=Object.freeze({panel:'Panel / lembaran',bar:'Batang / linear',roll:'Roll',other:'Lainnya'});
const SHAPES_BY={panel:['sheet','block'],bar:['bar','hollow','pipe','rod'],roll:['roll']};
export const linearMaterial=m=>Boolean(m)&&(m.category==='bar'||isLinear(m.shape));
// Kategori "Lainnya" (atau belum diisi) tidak membatasi pilihan.
export function limitShapes(select,category){
  const ok=SHAPES_BY[category];
  for(const o of select.options){const on=!o.value||!ok||ok.includes(o.value)||o.selected;o.hidden=o.disabled=!on;}
}
const MATERIALS='select[name="materialId"],#variant-material,#remnant-material,#wall-material';
const VARIANTS='#studio-form select[name="variantId"]';
const catOf=m=>CATEGORIES[m?.category]?m.category:'other';
function build(select,entries){
  // entries: [{value,text,cat}]. Pilihan kosong ("Semua", "Pilih") tetap di atas.
  // Filter yang belum diisi modul pemiliknya dilewati, agar "Semua material" tetap jadi pilihan awal.
  if(!select.options.length&&(select.id==='remnant-material'||select.id==='variant-material'))return;
  const top=[...select.options].filter(o=>!o.value);
  const sorted=[...entries].sort((a,b)=>a.text.localeCompare(b.text,'id'));
  const sig=JSON.stringify([top.map(o=>o.text),sorted]);
  const have=JSON.stringify([top.map(o=>o.text),[...select.querySelectorAll('optgroup option')].map(o=>({value:o.value,text:o.text,cat:o.parentElement.dataset.cat}))]);
  const want=JSON.stringify([top.map(o=>o.text),Object.keys(CATEGORIES).flatMap(c=>sorted.filter(e=>e.cat===c))]);
  if(select.dataset.sig===sig&&have===want)return;
  const old=select.value,groups=[];
  for(const [cat,label] of Object.entries(CATEGORIES)){
    const rows=sorted.filter(e=>e.cat===cat);if(!rows.length)continue;
    const g=document.createElement('optgroup');g.label=label;g.dataset.cat=cat;g.append(...rows.map(e=>new Option(e.text,e.value)));groups.push(g);
  }
  select.replaceChildren(...top,...groups);select.dataset.sig=sig;
  if([...select.options].some(o=>o.value===old))select.value=old;
}
let running=false,again=false;
export async function syncMaterialSelects(){
  if(running){again=true;return;}
  running=true;
  try{
    const [materials,variants]=await Promise.all(['materials','materialVariants'].map(all));
    for(const s of document.querySelectorAll(MATERIALS))build(s,materials.map(m=>({value:m.id,text:m.name,cat:catOf(m)})));
    for(const s of document.querySelectorAll(VARIANTS))build(s,variants.map(v=>{const m=materials.find(x=>x.id===v.materialId);return {value:v.id,text:`${m?.name??'?'} · ${v.name}`,cat:catOf(m)};}));
  }finally{running=false;if(again){again=false;queueMicrotask(syncMaterialSelects);}}
}
const run=()=>syncMaterialSelects().catch(err=>console.warn('Dropdown material belum tersinkron',err));
// Modul pemilik mengisi ulang dropdown-nya sendiri; setelah itu dikelompokkan lagi di sini.
new MutationObserver(list=>{if(list.some(r=>r.target.matches?.(`${MATERIALS},${VARIANTS}`)||[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('select')||n.querySelector('select')))))run();}).observe(document.body,{childList:true,subtree:true});
for(const type of ['ucp-saved','ucp-refresh','ucp-tab'])document.addEventListener(type,run);
document.addEventListener('focusin',e=>{if(e.target.matches?.('select'))run();});
$('#tabs').addEventListener('click',run);

// Form varian: bentuk stok mengikuti kategori material terpilih.
async function variantShapes(change){
  const form=$('#variant-form'),shape=form.elements.shape,m=(await all('materials')).find(x=>x.id===form.elements.materialId.value);
  if(!m)return;
  const ok=SHAPES_BY[m.category];
  if(change&&ok&&!ok.includes(shape.value)){shape.value=ok.includes(m.shape)?m.shape:ok[0];shape.dispatchEvent(new Event('change',{bubbles:true}));}
  limitShapes(shape,m.category);
}
$('#variant-form').elements.materialId.addEventListener('change',()=>variantShapes(true));
new MutationObserver(()=>{if($('#variant-modal').open)variantShapes(false);}).observe($('#variant-modal'),{attributes:true,attributeFilter:['open']});
run();
