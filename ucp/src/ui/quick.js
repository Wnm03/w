// Kerja Cepat: satu layar dari daftar part sampai RAB.
import {all,change} from '../storage/db.js';
import {id as newId} from '../domain/models.js';
import {mmToUmNonNegative} from '../domain/units.js';
import {available,heldUnits} from '../domain/inventory.js';
import {parseQuick,describe,planQuick,quickText,withBuyStocks,buyOf,replacedJobs} from '../domain/quick.js';
import {strips,cutLines,signature} from '../domain/alternatives.js';
import {hplOf,expandHpl,withCuts} from '../domain/hpl.js';
import {rowKey} from '../domain/quick.js';
import {sizeOptions,cutText} from '../domain/sizes.js';
import {openEditor} from './manual.js';
import {computeAll,work} from './allrun.js';
import {showRab} from './rab.js';
import {layoutHtml,linearHtml} from './layout.js';
import {statsHtml} from './steps.js';

import {attachImport} from './import.js';

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}),rp=n=>`Rp ${nf.format(Math.round(n))}`;
const form=$('#quick-form'),list=$('#quick-text'),select=$('#quick-project'),nameBox=$('#quick-name'),fallback=$('#quick-material'),cards=$('#quick-cards'),status=$('#quick-status'),box=$('#quick-result');
const typed=new Map();
let last=null;
const sectionBody=(g,title,i)=>{const r=g.result,units=r.bars||r.sheets;return `<h3>${esc(title)}</h3><p>${units.length} ${r.bars?'batang':'lembar'} · ${nf.format(r.metrics.placed)} terpasang · ${nf.format(r.metrics.unplaced)} belum</p>${statsHtml(r)}${r.bars?linearHtml(r):layoutHtml(r)+`<button type="button" class="button button-outline" data-alt="${i}">Saran susunan lain</button> <button type="button" class="button button-outline" data-manual="${i}">Geser manual</button><div class="alt-box"></div>`}`;};
const buyItems=jobs=>jobs.flatMap(j=>(j.buy||[]).map(s=>`<li>${esc(j.materialName)}: <strong>${s.quantity} ${s.widthUm?'lembar':'batang'}</strong> ${nf.format(s.lengthUm/1000)}${s.widthUm?' × '+nf.format(s.widthUm/1000):''} mm, ${s.cost?rp(s.cost*s.quantity):'harga belum diisi'}</li>`)).join('');
let filled='',timer,seq=0;

const readJson=key=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
const cutOfProject=project=>{const c=project?.cut||readJson('ucp-cut')||{};return {kerf:Number(c.kerf??3),trim:Number(c.trim??0)};};

async function fillProjects(){
 const [projects,materials]=await Promise.all(['projects','materials'].map(all)),old=select.value;
 select.length=1;for(const p of projects)select.add(new Option(p.name,p.id));
 select.value=projects.some(p=>p.id===old)?old:'';
 $('#quick-materials').replaceChildren(...materials.map(m=>new Option(m.name)));
 nameBox.closest('label').hidden=Boolean(select.value);
}

async function renderCards(){
 const mine=++seq;
 const [materials,stocks,projects,variants,profiles]=await Promise.all(['materials','stocks','projects','materialVariants','cuttingProfiles'].map(all));
 if(mine!==seq)return;
 const cut=cutOfProject(projects.find(p=>p.id===select.value));
 $('#quick-cut').textContent=`Kerf ${nf.format(cut.kerf)} mm, trim ${nf.format(cut.trim)} mm (ubah di Optimasi pemotongan).`;
 if(!list.value.trim()){cards.innerHTML='';status.textContent='';return;}
 let groups;
 let hpl,derived;
 try{const own=parseQuick(list.value,fallback.value);hpl=hplMap(own,materials,stocks);const rows=expandHpl(own,k=>hpl.get(k));derived=new Set(rows.filter(r=>r.hpl).map(rowKey));groups=describe(rows,materials,stocks);status.textContent=`${rows.length} baris, ${rows.reduce((n,r)=>n+r.quantity,0)} potong.`;}
 catch(err){cards.innerHTML='';status.textContent=err.message;return;}
 choices.clear();
 cards.innerHTML=groups.map(g=>{
  const options=sizeOptions(g.kind,g.name,materials,variants,profiles),h=derived.has(g.key)?null:hpl.get(g.key);choices.set(g.key,options);
  const panel=g.kind==='2d',v={...g.size,...typed.get(g.key)},m=g.material;
  const edgeMissing=g.edged&&!(m?.edgingPrice>0),ready=v.length&&(!panel||v.width)&&v.price!==''&&!edgeMissing;
  const field=(f,label,value,hint='')=>`<label>${label}<input data-f="${f}" inputmode="decimal" autocomplete="off" value="${esc(value)}" placeholder="${hint}"></label>`;
  const head=`<b>${esc(g.name)}</b> · ${panel?'panel':'batang'} · ${g.pieces} potong${m?'':' · <em>material baru</em>'}`;
  if(g.problem)return `<p class="quick-card"><span>${head}</span><br><strong>Periksa:</strong> ${esc(g.problem)}</p>`;
  const grain=panel?`<label class="check"><input type="checkbox" data-f="grain"${v.grain?' checked':''}> Ikuti serat (jangan diputar)</label>`:'';
  const summary=ready?`<small>Beli: ${esc(v.length)}${panel?' × '+esc(v.width):''} mm · Rp ${esc(v.price)} (ubah)</small>`:'<small><strong>Isi ukuran dan harga</strong></small>';
  return `<details class="quick-card" data-key="${esc(g.key)}"${ready?'':' open'}><summary>${head}${summary}</summary>${g.owned?`<p>Ada ${g.owned} unit di Persediaan, dipakai dulu. Isian ini untuk kekurangannya.</p>`:''}${options.length?`<label>Pilih material / ukuran<select data-pick><option value="">Isi manual</option>${options.map(o=>`<option value="${esc(o.id)}"${v.pick===o.id?' selected':''}>${esc(o.label)}</option>`).join('')}</select></label>`:''}${cutText(v.cut===undefined?m?.quick?.[g.kind]?.cut:v.cut)?`<p class="quick-hint">Dipakai: ${esc(cutText(v.cut===undefined?m?.quick?.[g.kind]?.cut:v.cut))}</p>`:''}<div class="studio-grid">${field('length',`Panjang ${panel?'lembar':'batang'} (mm)`,v.length,panel?'2440':'6000')}${panel?field('width','Lebar lembar (mm)',v.width,'1220'):''}${field('price',`Harga per ${panel?'lembar':'batang'} (Rp)`,v.price)}${g.edged?field('edgePrice','Harga edging per meter (Rp)',v.edgePrice??m?.edgingPrice??''):''}${g.edged?field('edgeThick','Tebal edging (mm, kosong = ukuran potong tetap)',v.edgeThick??(m?.edgingThicknessUm?String(m.edgingThicknessUm/1000).replace('.',','):'')):''}</div>${grain}${h?`<div class="studio-grid"><label>Lapis HPL<select data-f="hplFaces">${[['0','Tidak'],['1','1 sisi'],['2','2 sisi']].map(([n,t])=>`<option value="${n}"${String(h.faces)===n?' selected':''}>${t}</option>`).join('')}</select></label>${h.faces?field('hplAllow','Lebihan tiap sisi (mm)',h.allow)+`<label>Nama HPL<input data-f="hplName" maxlength="120" value="${esc(h.name)}"></label>`:''}</div>`:''}</details>`;
 }).join('');
}
const later=()=>{clearTimeout(timer);timer=setTimeout(()=>renderCards().catch(err=>status.textContent=err.message),300);};

const choices=new Map();
// Setelan HPL per material dasar: isian terbaru, lalu ingatan di material.
const hplMap=(rows,materials,stocks)=>new Map(describe(rows,materials,stocks).filter(g=>g.kind==='2d').map(g=>[g.key,hplOf(g.material?.quick?.['2d']?.hpl,typed.get(g.key))]));
const reopen=key=>renderCards().then(()=>{const d=cards.querySelector(`[data-key="${CSS.escape(key)}"]`);if(d)d.open=true;}).catch(err=>status.textContent=err.message);
cards.addEventListener('change',e=>{
 const card=e.target.closest('[data-key]');if(!card)return;
 const key=card.dataset.key;
 if(e.target.dataset.f?.startsWith('hpl')){reopen(key);return;}
 if(!e.target.matches('[data-pick]'))return;
 const o=choices.get(key)?.find(x=>x.id===e.target.value);
 typed.set(key,{...typed.get(key),pick:e.target.value,cut:o?.cut??null,...(o&&{length:o.length,width:o.width,...(o.price&&{price:o.price})})});
 reopen(key);
});
cards.addEventListener('input',e=>{const card=e.target.closest('[data-key]'),f=e.target.dataset.f;if(card&&f){typed.set(card.dataset.key,{...typed.get(card.dataset.key),[f]:e.target.type==='checkbox'?e.target.checked:e.target.value});status.textContent='';}});
list.addEventListener('input',later);fallback.addEventListener('input',later);
select.onchange=async()=>{
 nameBox.closest('label').hidden=Boolean(select.value);box.innerHTML='';
 // Daftar yang diketik sendiri tidak ditimpa.
 if(list.value===filled){const [parts,materials]=await Promise.all(['parts','materials'].map(all));list.value=filled=select.value?quickText(parts,materials,select.value):'';}
 await renderCards();
};

async function run(){
 const own=parseQuick(list.value,fallback.value);
 const [projects,materials,parts,stocks]=await Promise.all(['projects','materials','parts','stocks'].map(all));
 const hpl=hplMap(own,materials,stocks),rows=expandHpl(own,k=>hpl.get(k));
 const sizes={},edging={};
 for(const g of describe(rows,materials,stocks)){const v={...g.size,...typed.get(g.key)};sizes[g.key]={...v,hpl:hpl.get(g.key)};edging[g.key]={price:v.edgePrice,thickness:v.edgeThick};}
 const plan=planQuick({rows,sizes,edging,projectId:select.value,projectName:nameBox.value,projects,materials,parts,stocks});
 const {project,removed}=plan;
 const loose=parts.filter(p=>p.projectId===project.id&&!p.quick).length;
 if(removed.length&&!confirm(`${removed.length} baris part lama dari Kerja Cepat di "${project.name}" akan diganti atau dihapus. Lanjutkan?`))return false;
 status.textContent='Menyimpan part…';
 await change({puts:{projects:[project],materials:plan.materials,parts:plan.parts},dels:{parts:removed}});
 await fillProjects();select.value=project.id;nameBox.value='';nameBox.closest('label').hidden=true;
 filled=list.value;typed.clear();

 status.textContent='Menghitung semua material…';
 const [allParts,allMaterials,plans,variants,profiles]=await Promise.all(['parts','materials','plans','materialVariants','cuttingProfiles'].map(all));
 const mine=allParts.filter(p=>p.projectId===project.id),shop=withBuyStocks(mine,allMaterials,available(stocks,project.id));
 const cut=cutOfProject(project);
 const out=await computeAll({parts:allParts,stocks:shop.stocks,materials:withCuts(allMaterials),plans,variants,profiles},project.id,{kerf:mmToUmNonNegative(cut.kerf),trim:mmToUmNonNegative(cut.trim)},work);
 const createdAt=new Date().toISOString();
 const jobs=out.groups.map(g=>{const buy=buyOf(g.result,shop.virtual);return {id:newId(),name:`${g.kind.toUpperCase()} ${project.name} - ${g.materialName}`,kind:g.kind,createdAt,projectId:project.id,projectName:project.name,materialName:g.materialName,stockName:[...new Set((g.result.bars||g.result.sheets).map(u=>u.stockName))].join(', '),result:g.result,quick:true,...(buy.length&&{buy})};});
 if(jobs.length)await change({puts:{plans:jobs},dels:{plans:replacedJobs(plans,jobs)}});
 document.dispatchEvent(new Event('ucp-refresh'));
 status.textContent='Menyusun RAB…';
 const rab=await showRab(project.id);

 const held=heldUnits(stocks,project.id,[...new Set(mine.map(p=>p.materialId))]);
 const notes=[...out.skipped,
  ...(plan.created.length?[`Material baru dibuat: ${plan.created.join(', ')}`]:[]),
  ...(loose?[`${loose} baris part lain di proyek ini (bukan dari Kerja Cepat) ikut dihitung`]:[]),
  ...(held?[`${held} unit dicadangkan untuk proyek lain tidak dipakai`]:[]),
  ...(plans.some(p=>p.projectId===project.id&&p.applied)?['Sebagian proyek ini sudah diterapkan ke stok. Hitungan baru mencakup semua part, jangan potong ulang yang sudah dipotong.']:[]),
  ...(out.pending.length?[`Sudah dicentang dipotong tetapi stok belum dikurangi: ${out.pending.join(', ')}`]:[])];
 const buys=buyItems(jobs);
 const drawings=out.groups.map(g=>{const r=g.result,units=r.bars||r.sheets,title=`${g.materialName} · ${g.kind==='1d'?'batang':'panel'}`;
  return `<section data-title="${esc(title)}">${sectionBody(g,title,out.groups.indexOf(g))}</section>`;}).join('');
 box.innerHTML=`<div><strong>${esc(project.name)}: ${jobs.length} job disimpan</strong>${notes.map(n=>`<p><strong>Periksa:</strong> ${esc(n)}</p>`).join('')}
  <h3>Bahan yang perlu dibeli</h3>${buys?`<ul id="quick-buys">${buys}</ul><p>Setelah dibeli: buka job di Hasil optimasi, tekan "Sudah dibeli".</p>`:'<p>Cukup dari Persediaan.</p>'}
  <h3>RAB</h3><div id="quick-rab">${rab||'<p>RAB tidak bisa disusun. Lihat panel RAB.</p>'}</div>
  <div class="optimizer-actions"><button type="button" class="button button-primary" data-quick="print">Cetak RAB</button><button type="button" class="button button-outline" data-quick="rab">Ubah jasa / profit di RAB</button>${jobs.length?'<button type="button" class="button button-outline" data-png>Unduh gambar (PNG)</button>':''}</div>
  ${drawings?`<details><summary>Gambar potong</summary>${drawings}</details>`:''}</div>`;
 last={project,jobs,groups:out.groups,shop,cut,data:{parts:mine,materials:withCuts(allMaterials),plans,variants,profiles}};
 status.textContent='Selesai.';
 box.scrollIntoView({block:'start'});
 return true;
}

form.onsubmit=async e=>{
 e.preventDefault();const button=$('#quick-run');button.disabled=true;box.innerHTML='';
 try{const done=await run();await renderCards();status.textContent=done?'Selesai.':'Dibatalkan, tidak ada yang diubah.';}
 catch(err){status.textContent=err.message;cards.querySelectorAll('details').forEach(d=>d.open=true);}
 finally{button.disabled=false;}
};
// Pilihan yang susunannya sama digabung. Tidak ada yang disimpan sebelum "Pakai ini".
async function suggest(button){
 const {groups,shop,cut,data,project}=last,group=groups[button.dataset.alt],target=button.nextElementSibling;
 const material=data.materials.find(m=>m.name===group.materialName),parts=data.parts.filter(p=>p.materialId===material.id&&p.widthUm);
 const defaults={kerf:mmToUmNonNegative(cut.kerf),trim:mmToUmNonNegative(cut.trim)};
 const attempt=async(list,run)=>(await computeAll({...data,parts:list,stocks:shop.stocks},project.id,defaults,run)).groups[0]?.result;
 button.disabled=true;target.textContent='Menghitung pilihan…';
 const found=[['Paling hemat lembar',await attempt(parts,work)],['Jalur potong lurus',await attempt(parts,async(e,input)=>strips(input))],['Tanpa putar (ikut serat)',await attempt(parts.map(p=>({...p,allowRotate:false})),work)]];
 const options=[];
 for(const [label,result] of found){
  if(!result)continue;
  const key=signature(result),same=options.find(o=>o.key===key);
  if(same)same.label+=` = ${label}`;else options.push({label,result,key});
 }
 target.innerHTML=options.map((o,i)=>`<details class="quick-card"><summary><b>${esc(o.label)}</b><small>${o.result.sheets.length} lembar · terpakai ${nf.format(o.result.metrics.utilization*100)}% · ${cutLines(o.result)} garis potong${o.result.metrics.unplaced?` · ${o.result.metrics.unplaced} TIDAK muat`:''}</small></summary>${layoutHtml(o.result)}<button type="button" class="button button-primary" data-use="${i}"${o.result.metrics.unplaced?' disabled':''}>Pakai ini</button></details>`).join('')+(options.length<2?'<p>Tidak ada susunan berbeda untuk material ini.</p>':'');
 target.onclick=async e=>{
  const i=e.target.dataset?.use;if(i===undefined)return;
  try{await apply(group,options[i].result,target.closest('section'),button.dataset.alt);}catch(err){status.textContent=err.message;return;}
  status.textContent=`${group.materialName}: susunan "${options[i].label}" dipakai.`;
 };
 button.disabled=false;
}
const jobOf=group=>last.jobs.find(j=>j.kind==='2d'&&j.materialName===group.materialName);
async function apply(group,result,section,index){
 const {shop,project}=last,job=jobOf(group),saved=(await all('plans')).find(p=>p.id===job.id);
 if(!saved||saved.bought||saved.applied||saved.approved||saved.cutDone?.length)throw new Error('Job sudah diproses; susunan tidak diganti. Hitung ulang bila perlu.');
 const buy=buyOf(result,shop.virtual),stockName=[...new Set(result.sheets.map(u=>u.stockName))].join(', ');
 await change({puts:{plans:[{...saved,result,buy,stockName}]}});
 Object.assign(job,{result,buy,stockName});group.result=result;
 section.innerHTML=sectionBody(group,section.dataset.title,index);
 const items=box.querySelector('#quick-buys');if(items)items.innerHTML=buyItems(last.jobs);
 document.dispatchEvent(new Event('ucp-refresh'));
 const rab=await showRab(project.id);if(rab)box.querySelector('#quick-rab').innerHTML=rab;
}
function manual(opener){
 const index=opener.dataset.manual,group=last.groups[index],section=opener.closest('section'),{shop,data}=last,result=group.result;
 const material=data.materials.find(m=>m.name===group.materialName),ids=new Map(shop.virtual.map(s=>[s.id,s]));
 if(result.sheets.some(s=>s.usedUm||s.placements.some(p=>p.circle||p.points||p.area!==undefined))){status.textContent='Geser manual hanya untuk part persegi pada lembar.';return;}
 const template=result.sheets.find(s=>ids.has(s.stockId));
 const locked=new Set(data.parts.filter(p=>p.materialId===material.id&&(p.grain||p.allowRotate===false)).map(p=>p.id));
 openEditor(section.querySelector('.alt-box'),result,{template,limit:ids.get(template?.stockId)?.quantity??0,canRotate:p=>!locked.has(p.partId),
  onSave:async next=>{await apply(group,next,section,index);status.textContent=`${group.materialName}: susunan manual disimpan.`;}});
}
box.addEventListener('click',e=>{
 const hand=e.target.closest('[data-manual]');if(hand){manual(hand);return;}
 const alt=e.target.closest('[data-alt]');if(alt){suggest(alt).catch(err=>{alt.disabled=false;status.textContent=err.message;});return;}
 const b=e.target.closest('[data-quick]');if(!b)return;
 if(b.dataset.quick==='print')$('#rab-print').click();else $('#rab-panel').scrollIntoView();
});

attachImport(list);
const panel=$('#quick');
try{if(localStorage.getItem('ucp-quick-closed')==='1')panel.open=false;}catch{/* penyimpanan opsional */}
panel.addEventListener('toggle',()=>{try{localStorage.setItem('ucp-quick-closed',panel.open?'0':'1');}catch{/* penyimpanan opsional */}});
document.addEventListener('ucp-saved',()=>fillProjects().catch(()=>{}));
fillProjects().then(renderCards).catch(err=>status.textContent=err.message);
