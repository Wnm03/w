import {all,put,remove,change} from '../storage/db.js';
import {makeSpec,makeSimulation,toProject,engineInput,checkSimulation,kindOfShape,cutListGroups,parseQuickParts,GRAINS,KINDS} from '../domain/simulation.js';
import {dimensionText,profilesFor,SHAPES} from '../domain/variants.js';
import {costing} from '../domain/inventory.js';
import {assertPlain} from '../domain/units.js';
import {layoutHtml,linearHtml} from './layout.js';
import {operatorHtml,labelsHtml} from './report.js';
import {statsHtml,mountSteps} from './steps.js';
import {stampEdges} from '../domain/edging.js';
import {compareSimulations,MAX_SCENARIOS} from '../domain/compare.js';

import {parseQuick,describe,sizeMm,priceRp} from '../domain/quick.js';
import {attachImport} from './import.js';

import {hplOf,expandHpl} from '../domain/hpl.js';
import {rowKey} from '../domain/quick.js';
import {sizeOptions,cutText} from '../domain/sizes.js';
import {openEditor} from './manual.js';

const $=s=>document.querySelector(s);
const form=$('#studio-form'),f=form.elements,result=$('#studio-result'),stockRows=$('#studio-stocks'),partRows=$('#studio-parts');
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
const nf=new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}),mm=um=>String(um/1000);
let data={materials:[],variants:[],profiles:[],projects:[],parts:[]},last=null,runId=0;
export const lastRun=()=>last;

async function load(){const [materials,variants,profiles,projects,parts]=await Promise.all(['materials','materialVariants','cuttingProfiles','projects','parts'].map(all));data={materials,variants,profiles,projects,parts};}
function input(name,label,value='',attrs={}){
  const wrap=el('label',label),i=el('input');i.name=name;i.defaultValue=value;Object.assign(i,attrs);if(!attrs.type)i.inputMode='decimal';
  if(attrs.type==='checkbox'){i.checked=attrs.checked;wrap.className='check';wrap.prepend(i);}else wrap.append(i);return wrap;
}
function row(container,fields){
  const box=el('div','','studio-row');box.append(...fields);
  const del=el('button','Hapus baris','record-action delete');del.type='button';
  del.onclick=()=>{if(container.children.length>1){box.remove();stale();}};
  box.append(del);container.append(box);return box;
}
const panel=()=>f.kind.value==='2d';
function addStock(s={}){
  const box=row(stockRows,[input('name','Nama stok',s.name??'',{inputMode:'text',maxLength:120}),input('length','Panjang (mm)',s.length??''),input('width','Lebar (mm)',s.width??''),input('quantity','Jumlah tersedia',s.quantity??'10'),input('cost','Harga per unit (Rp)',s.cost??'')]);
  if(s.variantId)box.dataset.variant=s.variantId;if(s.remnant)box.dataset.remnant='1';if(s.remnantId)box.dataset.remnantId=s.remnantId;syncKind();return box;
}
function grainSelect(value=''){
  const wrap=el('label','Arah serat'),sel=el('select');sel.name='grain';
  for(const [v,label] of Object.entries(GRAINS))sel.add(new Option(label,v));sel.value=value;wrap.append(sel);return wrap;
}
function sideSelect(name,label,value=0){
  const wrap=el('label',label),sel=el('select');sel.name=name;
  for(const [v,t] of [['0','Tidak'],['1','1 sisi'],['2','2 sisi']])sel.add(new Option(t,v));sel.value=String(value||0);wrap.append(sel);return wrap;
}
function addPart(p={}){
  const box=row(partRows,[input('name','Nama part',p.name??'',{inputMode:'text',maxLength:120}),input('length','Panjang (mm)',p.length??''),input('width','Lebar (mm)',p.width??''),input('quantity','Jumlah',p.quantity??'1'),input('allowRotate','Boleh diputar','',{type:'checkbox',checked:p.allowRotate!==false}),grainSelect(p.grain??''),sideSelect('edgeL','Edging sisi panjang',p.edgeL),sideSelect('edgeW','Edging sisi lebar',p.edgeW)]);
  if(p.variantId)box.dataset.variant=p.variantId;syncKind();
}
function syncKind(){
  for(const i of form.querySelectorAll('.studio-row [name=width],.studio-row [name=allowRotate],.studio-row [name=grain],.studio-row [name=edgeL],.studio-row [name=edgeW]'))i.closest('label').hidden=!panel();
  for(const l of form.querySelectorAll('.axis'))l.hidden=!panel();
  // Serat yang dipilih mengalahkan opsi putar.
  for(const s of partRows.querySelectorAll('[name=grain]'))s.closest('.studio-row').querySelector('[name=allowRotate]').disabled=Boolean(s.value);
  f.roll.closest('label').hidden=!panel();
  f.edgeThick.closest('label').hidden=!panel();
}
function stale(){runId++;if(last){last=null;result.replaceChildren(el('p','Isian berubah. Hitung ulang untuk melihat hasil.'));}document.dispatchEvent(new Event('ucp-studio'));}
const readRows=c=>[...c.children].map(box=>{const o={remnant:box.dataset.remnant==='1',remnantId:box.dataset.remnantId,variantId:box.dataset.variant};for(const i of box.querySelectorAll('input,select'))o[i.name]=i.type==='checkbox'?i.checked:i.value;return o;});

function options(select,first,items){const old=select.value;select.replaceChildren(new Option(first,''),...items);if(items.some(o=>o.value===old))select.value=old;}
function fillSelects(){
  options(f.variantId,'Ukuran manual',data.variants.map(v=>new Option(`${data.materials.find(m=>m.id===v.materialId)?.name??'?'} · ${v.name}`,v.id)));
  const v=data.variants.find(x=>x.id===f.variantId.value);
  options(f.profileId,'Isi manual',(v?profilesFor(v,data.profiles):data.profiles).map(p=>new Option(`${p.name} · kerf ${p.kerfUm/1000} mm`,p.id)));
}
function useProfile(p){if(!p)return;f.kerf.value=mm(p.kerfUm);f.kerfX.value=f.kerfY.value='';f.trim.value=mm(Math.max(p.trimStartUm,p.trimEndUm));if(p.minRemnantUm)f.minRemnant.value=mm(p.minRemnantUm);}
function useMaterial(m){
  if(m?.kerfUm!=null)f.kerf.value=mm(m.kerfUm);if(m?.trimUm!=null)f.trim.value=mm(m.trimUm);if(m?.minRemnantUm!=null)f.minRemnant.value=mm(m.minRemnantUm);
  f.kerfX.value=m?.kerfXUm!=null?mm(m.kerfXUm):'';f.kerfY.value=m?.kerfYUm!=null?mm(m.kerfYUm):'';
}
// Ambil part dari Daftar potong: hanya membaca, hasilnya salinan yang bebas diubah.
const groupsNow=()=>cutListGroups(data.parts,data.materials,data.variants,f.kind.value,f.sourceProject.value);
function fillSources(){
  const old=f.sourceProject.value;
  f.sourceProject.replaceChildren(new Option('Semua part','*'),new Option('Tanpa proyek',''),...data.projects.map(p=>new Option(p.name,p.id)));
  if(old&&[...f.sourceProject.options].some(o=>o.value===old))f.sourceProject.value=old;
  const chosen=f.sourceGroup.value,groups=groupsNow();
  f.sourceGroup.replaceChildren(...groups.map(g=>new Option(`${g.label} (${g.rows.length} baris)`,g.key)));
  if(!groups.length)f.sourceGroup.add(new Option('Tidak ada part persegi untuk jenis ini',''));
  else if(groups.some(g=>g.key===chosen))f.sourceGroup.value=chosen;
}
async function importParts(){
  const out=$('#studio-import-status');out.textContent='';
  await load();
  const group=groupsNow().find(g=>g.key===f.sourceGroup.value);
  if(!group){out.textContent='Tidak ada part untuk disalin.';return;}
  const filledRows=[...partRows.children].filter(b=>b.querySelector('[name=length]').value.trim()).length;
  if(filledRows&&!confirm(`Ganti ${filledRows} baris part di studio?`))return;
  partRows.replaceChildren();for(const r of group.rows)addPart(r);
  useMaterial(group.material);
  f.edgeThick.value=group.material?.edgingThicknessUm?mm(group.material.edgingThicknessUm):'';
  // Varian diisikan hanya bila stok masih kosong, agar ukuran yang sudah diketik tidak tertimpa.
  if(group.variantId&&![...stockRows.querySelectorAll('[name=length]')].some(i=>i.value.trim())&&data.variants.some(v=>v.id===group.variantId)){f.variantId.value=group.variantId;useVariant();f.kind.value=group.rows[0].width?'2d':'1d';}
  syncKind();stale();
  out.textContent=`${group.rows.length} baris disalin. Daftar potong tidak diubah.${group.material?.endAllowUm?' Panjang sudah termasuk tambahan potong material.':''}`;
}
function useVariant(){
  const v=data.variants.find(x=>x.id===f.variantId.value);fillSelects();if(!v){f.profileId.value='';delete stockRows.firstElementChild.dataset.variant;return;}
  const m=data.materials.find(x=>x.id===v.materialId);
  f.kind.value=kindOfShape(v.shape);f.roll.checked=v.shape==='roll';
  const first=stockRows.firstElementChild;
  for(const [name,value] of [['name',v.name],['length',mm(v.lengthUm)],['width',v.widthUm?mm(v.widthUm):''],['cost',String(v.cost||'')]]){const i=first.querySelector(`[name=${name}]`);i.defaultValue=value;i.value=value;}
  delete first.dataset.remnant;delete first.dataset.remnantId;first.dataset.variant=v.id;
  useMaterial(m);
  f.profileId.value=v.profileId&&data.profiles.some(p=>p.id===v.profileId)?v.profileId:'';
  useProfile(data.profiles.find(p=>p.id===f.profileId.value));syncKind();
}
// Sumber disimpan sebagai salinan nilai, bukan acuan, agar hasil lama tidak ikut berubah.
function source(){
  const v=data.variants.find(x=>x.id===f.variantId.value),p=data.profiles.find(x=>x.id===f.profileId.value);
  return {...(v&&{variantId:v.id,variantName:v.name,variantSize:dimensionText(v),shape:SHAPES[v.shape],materialName:data.materials.find(m=>m.id===v.materialId)?.name??''}),...(p&&{profile:p})};
}

export function showSimulation(target,spec,out){
  const box=el('div'),m=out.metrics,units=out.bars||out.sheets||[],c=costing(out,spec.minRemnantUm||1);
  box.append(el('strong',out.status==='FEASIBLE'?'Semua part terpasang':'Sebagian part tidak muat'),
    el('p',`${nf.format(units.length)} ${spec.kind==='1d'?'batang':'lembar'} · ${nf.format(m.placed)} terpasang · ${nf.format(m.unplaced)} belum · efisiensi ${nf.format(m.utilization*100)}%`),
    el('p',`Biaya stok Rp ${nf.format(Math.round(c.material))} = part ${nf.format(Math.round(c.parts))} + sisa layak ${nf.format(Math.round(c.remnant))} + kerf ${nf.format(Math.round(c.kerf))} + limbah ${nf.format(Math.round(c.waste))}`),
    el('p',`Kerf ${spec.kerfUm/1000} mm${spec.kerfXUm!==undefined||spec.kerfYUm!==undefined?` (menyamping ${(spec.kerfXUm??spec.kerfUm)/1000}, memanjang ${(spec.kerfYUm??spec.kerfUm)/1000})`:''} · trim ${spec.trimUm/1000} mm · validasi lolos · stok tidak dikurangi`));
  const drawing=el('div');drawing.innerHTML=spec.kind==='1d'?linearHtml(out):layoutHtml(out);const stats=el('div');stats.innerHTML=statsHtml(out);box.append(stats,drawing);
  const actions=el('div','','optimizer-actions'),plan=()=>({name:spec.title||'Simulasi',materialName:spec.source.materialName||'Simulasi',createdAt:new Date().toISOString(),result:out});
  const print=html=>{$('#print-area').innerHTML=html;window.print();};
  for(const [label,make] of [['Cetak lembar operator',()=>operatorHtml(plan(),spec.minRemnantUm||1)],['Cetak label',()=>labelsHtml(plan())]]){const b=el('button',label,'button button-outline');b.type='button';b.onclick=()=>print(make());actions.append(b);}
  const png=el('button','Unduh gambar (PNG)','button button-outline');png.type='button';png.dataset.png='';actions.append(png);
  const steps=el('div');box.append(actions,steps);mountSteps(steps,out,'');
  target.current=out;
  if(spec.kind==='2d'&&!spec.roll&&units.length){
    const editor=el('div'),hand=el('button','Geser manual','button button-outline');hand.type='button';hand.dataset.manual='';
    hand.onclick=()=>{
      const template=out.sheets[0],part=id=>spec.parts.find(p=>p.id===id);
      openEditor(editor,out,{template,limit:spec.stocks.find(s=>s.id===template.stockId)?.quantity??0,
        canRotate:p=>{const x=part(p.partId);return Boolean(x?.allowRotate)&&!x.grain;},
        onSave:async next=>{
          const check=checkSimulation(spec,next);
          if(!check.valid)throw new Error(`Susunan tidak lolos validasi: ${check.errors.slice(0,3).join('; ')}`);
          showSimulation(target,spec,next);
          if(target===result){last={spec,result:next};offerSave();document.dispatchEvent(new Event('ucp-studio'));}
          target.firstElementChild.prepend(el('p','Susunan diubah manual. Simpan ke pustaka bila ingin disimpan.'));
        }});
    };
    actions.append(hand);box.append(editor);
  }
  target.replaceChildren(box);
}
function calculate(spec){
  return new Promise((resolve,reject)=>{
    const w=new Worker(new URL('../workers/optimizer.worker.js',import.meta.url),{type:'module'}),requestId=String(Date.now())+Math.random();
    const timer=setTimeout(()=>{w.terminate();reject(new Error('Waktu optimasi habis.'));},20000);
    w.onmessage=e=>{if(e.data.requestId!==requestId)return;clearTimeout(timer);w.terminate();resolve(e.data);};
    w.onerror=e=>{clearTimeout(timer);w.terminate();reject(new Error(e.message||'Worker gagal dijalankan.'));};
    w.postMessage({requestId,engine:spec.kind==='1d'?'linear-1d':'panel-2d',input:engineInput(spec)});
  });
}
form.addEventListener('submit',async e=>{
  e.preventDefault();
  stale();const mine=runId,button=$('#studio-run');button.disabled=true;
  try{
    await load();
    assertPlain([...form.querySelectorAll('input[inputmode=decimal]')]);
    const spec=makeSpec({kind:f.kind.value,title:f.title.value,kerf:f.kerf.value,trim:f.trim.value,minRemnant:f.minRemnant.value,roll:f.roll.checked,edgeThick:f.edgeThick.value,kerfX:f.kerfX.value,kerfY:f.kerfY.value,stocks:readRows(stockRows),parts:readRows(partRows)},source());
    result.replaceChildren(el('p','Menghitung…'));
    const {requestId,...out}=await calculate(spec);
    if(mine!==runId)return;
    if(out.status==='ERROR')throw new Error(out.errors.join('; '));
    const check=checkSimulation(spec,out);
    if(!check.valid)throw new Error(`Hasil tidak lolos validasi: ${check.errors.slice(0,5).join('; ')}`);
    stampEdges(out,spec.parts);if(spec.edgeThickUm)out.stock.edgeThick=spec.edgeThickUm;
    last={spec,result:out};showSimulation(result,spec,out);offerSave();document.dispatchEvent(new Event('ucp-studio'));
  }catch(err){if(mine===runId)result.replaceChildren(el('p',err.message));}finally{button.disabled=false;}
});

function offerSave(){
  const b=el('button','Simpan ke pustaka','button button-outline');b.type='button';
  b.onclick=async()=>{if(!last)return;b.disabled=true;try{await put('simulations',makeSimulation(last,f.title.value));b.textContent='Tersimpan';}catch(err){b.disabled=false;result.append(el('p',`Gagal menyimpan: ${err.message}`));}};
  result.firstElementChild.append(b);
}
export async function loadSpec(spec){
  await load();runId++;last=null;
  const keep=$('#studio-multi-text').value;form.reset();$('#studio-multi-text').value=keep;stockRows.replaceChildren();partRows.replaceChildren();
  f.kind.value=spec.kind;f.title.value=spec.title;f.kerf.value=mm(spec.kerfUm);f.trim.value=mm(spec.trimUm);f.minRemnant.value=mm(spec.minRemnantUm);f.roll.checked=spec.roll;f.kerfX.value=spec.kerfXUm!==undefined?mm(spec.kerfXUm):'';f.kerfY.value=spec.kerfYUm!==undefined?mm(spec.kerfYUm):'';f.edgeThick.value=spec.edgeThickUm?mm(spec.edgeThickUm):'';
  for(const s of spec.stocks)addStock({name:s.name,length:mm(s.lengthUm),width:s.widthUm?mm(s.widthUm):'',quantity:String(s.quantity),cost:String(s.cost||''),remnant:s.remnant,remnantId:s.remnantId,variantId:s.variantId});
  for(const p of spec.parts)addPart({name:p.name,length:mm(p.lengthUm),width:p.widthUm?mm(p.widthUm):'',quantity:String(p.quantity),allowRotate:p.allowRotate,grain:p.grain,edgeL:p.edgeL,edgeW:p.edgeW,variantId:p.variantId});
  fillSelects();
  // Varian atau profil yang sudah dihapus dibiarkan kosong; ukuran tetap dari salinan simulasi.
  if(data.variants.some(v=>v.id===spec.source.variantId)){f.variantId.value=spec.source.variantId;fillSelects();}
  if(data.profiles.some(p=>p.id===spec.source.profile?.id))f.profileId.value=spec.source.profile.id;
  result.replaceChildren();$('#studio').open=true;
}
export function addStudioStock(stock,kind){
  $('#studio').open=true;
  if(stock.remnantId&&f.kind.value===kind&&[...stockRows.children].some(b=>b.dataset.remnantId===stock.remnantId))return false;
  // Ganti jenis: ukuran stok jenis lama tidak berlaku. Baris kosong juga dibuang.
  const drop=f.kind.value!==kind?[...stockRows.children]:[...stockRows.children].filter(b=>!b.querySelector('[name=length]').value.trim());
  f.kind.value=kind;addStock(stock);for(const b of drop)b.remove();syncKind();stale();return true;
}

f.variantId.addEventListener('change',useVariant);
f.profileId.addEventListener('change',()=>useProfile(data.profiles.find(p=>p.id===f.profileId.value)));
f.kind.addEventListener('change',()=>{syncKind();fillSources();});
f.sourceProject.addEventListener('change',fillSources);
partRows.addEventListener('change',syncKind);
$('#studio-import').addEventListener('toggle',()=>load().then(fillSources).catch(err=>{$('#studio-import-status').textContent=err.message;}));
$('#studio-import-run').onclick=()=>importParts().catch(err=>{$('#studio-import-status').textContent=err.message;});
// Judul bukan bagian dari hitungan, jadi tidak membatalkan hasil.
for(const type of ['input','change'])form.addEventListener(type,e=>{if(e.target.name!=='title'&&e.target.id!=='studio-paste-text'&&!e.target.closest('#studio-multi')&&!e.target.name.startsWith('source'))stale();});
$('#studio-paste-run').onclick=()=>{
  const out=$('#studio-paste-status');
  try{
    const rows=parseQuickParts($('#studio-paste-text').value,panel());
    const filledRows=[...partRows.children].filter(b=>b.querySelector('[name=length]').value.trim()).length;
    if(filledRows&&!confirm(`Ganti ${filledRows} baris part di studio?`))return;
    partRows.replaceChildren();for(const r of rows)addPart(r);
    syncKind();stale();out.textContent=`${rows.length} baris part dimasukkan.`;
  }catch(err){out.textContent=err.message;}
};
// Banyak material: satu simulasi per material dan jenis; stok dan proyek tidak diubah.
const multiText=$('#studio-multi-text'),multiCards=$('#studio-multi-cards'),multiOut=$('#studio-multi-result'),multiStatus=$('#studio-multi-status'),sizes=new Map();
let groups=[],rows=[];
async function multiRender(){
  await load();multiOut.replaceChildren();multiCards.replaceChildren();groups=[];multiStatus.textContent='';
  if(!multiText.value.trim())return;
  const own=parseQuick(multiText.value),hpl=new Map(describe(own,data.materials,[]).filter(g=>g.kind==='2d').map(g=>[g.key,hplOf(g.material?.quick?.['2d']?.hpl,sizes.get(g.key))]));
  rows=expandHpl(own,k=>hpl.get(k));groups=describe(rows,data.materials,[]);
  const derived=new Set(rows.filter(r=>r.hpl).map(rowKey));
  for(const g of groups){
    const two=g.kind==='2d',v={length:g.size.length||(two?'2440':'6000'),width:g.size.width||(two?'1220':''),price:g.size.price,...sizes.get(g.key)};sizes.set(g.key,v);
    const box=el('div','','studio-grid multi-card');box.append(el('b',`${g.name} · ${two?'panel':'batang'} · ${g.pieces} potong`));
    const options=sizeOptions(g.kind,g.name,data.materials,data.variants,data.profiles);
    if(options.length){
      const wrap=el('label','Pilih material / ukuran'),sel=el('select');sel.dataset.pick=g.key;sel.add(new Option('Isi manual',''));
      for(const o of options)sel.add(new Option(o.label,o.id));sel.value=v.pick??'';
      sel.onchange=()=>{const o=options.find(x=>x.id===sel.value);Object.assign(v,{pick:sel.value,cut:o?.cut??null},o&&{length:o.length,width:o.width},o?.price&&{price:o.price});multiRender().catch(err=>{multiStatus.textContent=err.message;});};
      wrap.append(sel);box.append(wrap);
    }
    for(const [name,label] of [['length','Panjang stok (mm)'],...(two?[['width','Lebar stok (mm)']]:[]),['price','Harga (opsional)']]){const w=input(name,label,v[name]);const field=w.querySelector('input');field.inputMode='numeric';field.onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};field.oninput=e=>{v[name]=e.target.value;multiOut.replaceChildren();};box.append(w);}
    if(cutText(v.cut))box.append(el('small',`Dipakai: ${cutText(v.cut)}`));
    const h=derived.has(g.key)?null:hpl.get(g.key);
    if(h){
      const redo=()=>multiRender().catch(err=>{multiStatus.textContent=err.message;});
      const wrap=el('label','Lapis HPL'),faces=el('select');faces.dataset.hpl=g.key;
      for(const [n,t] of [['0','Tidak'],['1','1 sisi'],['2','2 sisi']])faces.add(new Option(t,n));faces.value=String(h.faces);
      faces.onchange=()=>{v.hplFaces=faces.value;redo();};wrap.append(faces);box.append(wrap);
      if(h.faces){const a=input('hplAllow','Lebihan tiap sisi (mm)',h.allow);a.querySelector('input').onchange=e=>{v.hplAllow=e.target.value;redo();};box.append(a);}
    }
    multiCards.append(box);
  }
}
let multiTimer;
multiText.addEventListener('input',()=>{clearTimeout(multiTimer);multiTimer=setTimeout(()=>multiRender().catch(err=>{multiStatus.textContent=err.message;}),300);});
$('#studio-multi-run').onclick=async e=>{
  const button=e.currentTarget;button.disabled=true;
  try{
    clearTimeout(multiTimer);await multiRender();
    if(!groups.length)throw new Error('Isi daftar atau ambil dari file dulu.');
    for(const g of groups){
      multiStatus.textContent=`Menghitung ${g.name}…`;
      const v=sizes.get(g.key),two=g.kind==='2d';
      sizeMm(v.length,`${g.name}: panjang stok`);if(two)sizeMm(v.width,`${g.name}: lebar stok`);
      const spec=makeSpec({kind:g.kind,title:g.name,kerf:v.cut?.kerfUm!=null?mm(v.cut.kerfUm):f.kerf.value,trim:v.cut?.trimUm!=null?mm(v.cut.trimUm):f.trim.value,minRemnant:f.minRemnant.value,
        stocks:[{name:g.name,length:v.length,width:v.width,quantity:String(Math.min(g.pieces,5000)),cost:String(v.price?priceRp(v.price,`${g.name}: harga`):'')}],
        parts:rows.filter(r=>rowKey(r)===g.key).map(r=>({name:r.name,length:String(r.lengthMm),width:r.widthMm?String(r.widthMm):'',quantity:String(r.quantity),edgeL:r.edgeL,edgeW:r.edgeW}))},{materialName:g.name});
      const {requestId,...out}=await calculate(spec);
      if(out.status==='ERROR')throw new Error(`${g.name}: ${out.errors.join('; ')}`);
      const check=checkSimulation(spec,out);if(!check.valid)throw new Error(`${g.name}: hasil tidak lolos validasi`);
      stampEdges(out,spec.parts);
      const section=el('section'),target=el('div'),openOne=el('button','Buka di studio (untuk simpan)','button button-outline');openOne.type='button';
      section.dataset.title=g.name;section.append(el('h3',g.name),target,openOne);multiOut.append(section);
      showSimulation(target,spec,out);
      openOne.onclick=async()=>{const current=target.current;await loadSpec(spec);last={spec,result:current};showSimulation(result,spec,current);offerSave();document.dispatchEvent(new Event('ucp-studio'));result.scrollIntoView();};
    }
    multiStatus.textContent=`${groups.length} material dihitung. Persediaan tidak diubah.`;
  }catch(err){multiStatus.textContent=err.message;}finally{button.disabled=false;}
};
attachImport(multiText);
$('#studio-add-stock').onclick=()=>{addStock();stale();};
$('#studio-add-part').onclick=()=>{addPart();stale();};
const refresh=()=>load().then(()=>{fillSelects();fillSources();}).catch(err=>result.replaceChildren(el('p',err.message)));
document.addEventListener('ucp-saved',refresh);
addStock();addPart();refresh();

// Pustaka simulasi: buka menampilkan hasil tersimpan apa adanya, tanpa dihitung ulang.
const list=$('#sim-list'),status=$('#sim-status'),search=$('#sim-search');
const when=iso=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso));
async function open(sim){
  await loadSpec(sim.spec);last={spec:sim.spec,result:sim.result};
  showSimulation(result,sim.spec,sim.result);
  result.firstElementChild.prepend(el('p',`Snapshot “${sim.title}”, disimpan ${when(sim.createdAt)}. Mengubah isian tidak mengubah snapshot.`));
  result.scrollIntoView();
}
async function renderLibrary(){
  const sims=await all('simulations'),q=search.value.trim().toLocaleLowerCase('id');
  const rows=sims.filter(s=>`${s.title} ${s.spec.source.materialName??''} ${s.spec.source.variantName??''}`.toLocaleLowerCase('id').includes(q)).sort((a,b)=>Boolean(b.preferred)-Boolean(a.preferred)||b.createdAt.localeCompare(a.createdAt));
  await load();status.textContent=`${rows.length} dari ${sims.length} simulasi`;
  for(const id of selected)if(!sims.some(s=>s.id===id)){selected.delete(id);comparison.replaceChildren();}
  list.replaceChildren(...rows.map(card));syncCompare();
  if(!rows.length)list.append(el('p',sims.length?'Tidak ada simulasi yang cocok.':'Belum ada simulasi tersimpan.','empty-state'));
}
function card(sim){
  const item=el('article','','record'),main=el('div','','record-main'),actions=el('div','','record-actions'),m=sim.result.metrics;
  const units=(sim.result.bars||sim.result.sheets).length;
  main.append(el('b',`${sim.preferred?'★ ':''}${sim.title}`),el('small',[KINDS[sim.spec.kind],sim.spec.source.materialName,`${units} ${sim.spec.kind==='1d'?'batang':'lembar'}`,`${m.placed}/${m.required} part`,`efisiensi ${nf.format(m.utilization*100)}%`,when(sim.createdAt)].filter(Boolean).join(' · ')));
  const actionsList=[['Buka',()=>open(sim)],
    [sim.preferred?'Lepas preferensi':'Jadikan preferensi',async()=>{await put('simulations',{...sim,preferred:!sim.preferred});await renderLibrary();}],
    // Setelan (stok, kerf, trim) dipakai lagi dengan part baru.
    ...(sim.preferred?[['Pakai setelan',async()=>{await loadSpec(sim.spec);partRows.replaceChildren();addPart();f.title.value='';$('#studio').scrollIntoView();}]]:[]),
    ['Duplikasi',()=>put('simulations',{...structuredClone(sim),id:crypto.randomUUID(),title:`${sim.title} (salin)`.slice(0,120),createdAt:new Date().toISOString()})],
    ['Hapus',async()=>{if(confirm(`Hapus simulasi “${sim.title}”?`)){await remove('simulations',sim.id);await renderLibrary();}}]];
  for(const [label,action] of actionsList){
    const b=el('button',label,'record-action');b.type='button';b.setAttribute('aria-label',`${label} simulasi ${sim.title}`);
    b.onclick=()=>Promise.resolve(action()).catch(err=>{status.textContent=err.message;});actions.append(b);
  }
  const pick=el('label','','check'),box=el('input');box.type='checkbox';box.checked=selected.has(sim.id);box.setAttribute('aria-label',`Bandingkan ${sim.title}`);
  box.onchange=()=>{if(box.checked&&selected.size>=MAX_SCENARIOS){box.checked=false;status.textContent=`Maksimal ${MAX_SCENARIOS} simulasi dibandingkan.`;return;}box.checked?selected.add(sim.id):selected.delete(sim.id);comparison.replaceChildren();syncCompare();};
  pick.append(box,' Bandingkan');main.append(pick);
  main.append(projectBox(sim));
  item.append(main,actions);return item;
}
function projectBox(sim){
  const box=el('details'),note=el('p'),button=el('button','Pakai untuk proyek','button button-outline');button.type='button';note.setAttribute('role','status');
  const pick=(label,rows,value='')=>{const wrap=el('label',label),sel=el('select');sel.add(new Option('Pilih…',''));for(const r of rows)sel.add(new Option(r.name,r.id));sel.value=rows.some(r=>r.id===value)?value:'';wrap.append(sel);box.append(wrap);return sel;};
  box.append(el('summary','Gunakan di proyek'));
  const variant=data.variants.find(v=>v.id===sim.spec.source.variantId);
  const project=pick('Proyek',data.projects),material=pick('Material',data.materials,variant?.materialId);
  button.onclick=async()=>{button.disabled=true;try{
    const [plans]=await Promise.all([all('plans'),load()]);
    if(plans.some(p=>p.fromSimulation===sim.id&&p.projectId===project.value))throw new Error('Simulasi ini sudah dipakai di proyek tersebut.');
    const {parts,plan}=toProject(sim,{project:data.projects.find(p=>p.id===project.value),material:data.materials.find(m=>m.id===material.value),variant});
    await change({puts:{parts,plans:[plan]}});note.textContent=`${parts.length} baris part dan 1 job masuk proyek ${plan.projectName}. Stok tidak berubah.`;document.dispatchEvent(new CustomEvent('ucp-note',{detail:note.textContent}));
    document.dispatchEvent(new Event('ucp-refresh'));
  }catch(err){note.textContent=err.message;}finally{button.disabled=false;}};
  box.append(button,note);return box;
}
const selected=new Set(),comparison=$('#sim-compare'),compareButton=$('#sim-compare-run');
function syncCompare(){compareButton.disabled=selected.size<2;compareButton.textContent=`Bandingkan (${selected.size})`;}
compareButton.onclick=async()=>{
  try{
    const sims=(await all('simulations')).filter(s=>selected.has(s.id)).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
    const {sameDemand,rows}=compareSimulations(sims),table=el('table'),head=el('tr');
    head.append(el('th','Ukuran'),...sims.map(s=>el('th',s.title)));table.append(head);
    for(const r of rows){const tr=el('tr');tr.append(el('th',r.label),...r.values.map((v,i)=>el('td',nf.format(v)+(r.best.includes(i)?' ★':''),r.best.includes(i)?'best':'')));table.append(tr);}
    const scroll=el('div','','rab-scroll');scroll.append(table);
    comparison.replaceChildren(el('p',sameDemand?'Kebutuhan part sama. ★ = terbaik di antara skenario yang memuat semua part.':'Daftar part berbeda, jadi tidak ada yang ditandai terbaik.'),scroll);
  }catch(err){status.textContent=err.message;}
};
const refreshLibrary=()=>renderLibrary().catch(err=>{status.textContent=err.message;});
search.addEventListener('input',refreshLibrary);document.addEventListener('ucp-saved',refreshLibrary);refreshLibrary();
