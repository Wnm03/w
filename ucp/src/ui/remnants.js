// Pustaka sisa = baris Persediaan yang ditandai sisa potongan; tidak ada salinan data terpisah.
import {all,put,remove} from '../storage/db.js';
import {filterRemnants} from '../domain/compare.js';
import {makeStock} from '../domain/models.js';
import {assertPlain} from '../domain/units.js';
import {stockValues,assertVariantFit,isLinear} from '../domain/variants.js';
import {addStudioStock} from './studio.js';

const $=s=>document.querySelector(s);
const form=$('#remnant-form'),f=form.elements,list=$('#remnant-list'),status=$('#remnant-status');
const search=$('#remnant-search'),fMaterial=$('#remnant-material'),fKind=$('#remnant-kind'),fMin=$('#remnant-min');
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
const nf=new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}),mm=um=>nf.format(um/1000);
const note=message=>document.dispatchEvent(new CustomEvent('ucp-note',{detail:message}));
function keep(select,options){const old=select.value;select.replaceChildren(...options);if(options.some(o=>o.value===old))select.value=old;}

async function render(){
  const [stocks,materials,variants]=await Promise.all(['stocks','materials','materialVariants'].map(all));
  keepVariants=variants;
  keep(fMaterial,[new Option('Semua material',''),...materials.map(m=>new Option(m.name,m.id))]);
  keep(f.materialId,materials.map(m=>new Option(m.name,m.id)));fillVariants();
  const rows=filterRemnants(stocks,materials,{query:search.value,materialId:fMaterial.value,kind:fKind.value,minUm:(Number(fMin.value.replace(',','.'))||0)*1000});
  const total=rows.reduce((n,s)=>n+s.quantity,0),length=rows.filter(s=>!s.widthUm).reduce((n,s)=>n+s.lengthUm*s.quantity,0),area=rows.filter(s=>s.widthUm).reduce((n,s)=>n+s.lengthUm*s.widthUm*s.quantity,0);
  status.textContent=`${total} potongan sisa${length?` · batang ${nf.format(length/1e6)} m`:''}${area?` · panel ${nf.format(area/1e12)} m²`:''}`;
  list.replaceChildren(...rows.map(s=>card(s,materials,variants)));
  if(!rows.length)list.append(el('p','Belum ada sisa yang cocok. Sisa masuk dari “Terapkan ke stok” atau tambahkan manual.','empty-state'));
}
let keepVariants=[];
function fillVariants(){keep(f.variantId,[new Option('Tanpa varian',''),...keepVariants.filter(v=>v.materialId===f.materialId.value).map(v=>new Option(v.name,v.id))]);}
f.materialId.addEventListener('change',fillVariants);
f.variantId.addEventListener('change',()=>{const v=keepVariants.find(x=>x.id===f.variantId.value);if(v){const s=stockValues(v);for(const k of Object.keys(s))if(s[k]||k==='widthMm'&&isLinear(v.shape))f[k].value=s[k];}});
function card(s,materials,variants){
  const item=el('article','','record'),main=el('div','','record-main'),actions=el('div','','record-actions');
  const material=materials.find(m=>m.id===s.materialId)?.name??'?';
  main.append(el('b',s.name),el('small',[material,variants.find(v=>v.id===s.variantId)?.name,`${mm(s.lengthUm)}${s.widthUm?' × '+mm(s.widthUm):''} mm`,s.thicknessUm&&`tebal ${mm(s.thicknessUm)} mm`,`${s.quantity} unit`,s.reservedQty&&`${s.reservedQty} dicadangkan`,s.lot&&`lot ${s.lot}`].filter(Boolean).join(' · ')));
  const use=el('button','Pakai di simulasi','record-action'),del=el('button','Hapus','record-action delete');use.type=del.type='button';
  use.onclick=()=>{const added=addStudioStock({name:s.name,length:String(s.lengthUm/1000),width:s.widthUm?String(s.widthUm/1000):'',quantity:String(s.quantity),cost:String(s.cost||''),remnant:true,remnantId:s.id,variantId:s.variantId},s.widthUm?'2d':'1d');note(added?'Sisa ditambahkan ke Simulation Studio.':'Sisa ini sudah ada di studio.');document.dispatchEvent(new CustomEvent('ucp-tab',{detail:'sim'}));$('#studio-panel').scrollIntoView();};
  del.onclick=async()=>{if(!confirm(`Hapus sisa “${s.name}” dari persediaan?`))return;try{await remove('stocks',s.id);document.dispatchEvent(new Event('ucp-refresh'));}catch(err){status.textContent=err.message;}};
  actions.append(use,del);item.append(main,actions);return item;
}
const refresh=()=>render().catch(err=>{status.textContent=err.message;});
form.addEventListener('submit',async e=>{
  e.preventDefault();const out=$('#remnant-error');out.textContent='';
  try{
    assertPlain([f.lengthMm,f.widthMm,f.thicknessMm,f.cost]);
    const d=Object.fromEntries(new FormData(form));
    for(const k of ['lengthMm','widthMm','thicknessMm','cost','quantity'])d[k]=d[k].trim().replace(',','.');
    for(const k of ['lengthMm','widthMm','thicknessMm','cost'])if(d[k]&&!(Number(d[k])>=0))throw new Error('Ukuran dan harga harus angka');
    if(!d.lengthMm)throw new Error('Panjang wajib diisi');
    const row={...makeStock({...d,name:d.name||'Sisa',quantity:Number(d.quantity),cost:Number(d.cost||0)}),remnant:true};
    assertVariantFit(row,keepVariants);await put('stocks',row);
    form.reset();document.dispatchEvent(new Event('ucp-refresh'));note('Sisa ditambahkan.');
  }catch(err){out.textContent=err.message;}
});
for(const c of [fMaterial,fKind])c.addEventListener('change',refresh);
for(const c of [search,fMin])c.addEventListener('input',refresh);
document.addEventListener('ucp-saved',refresh);refresh();
