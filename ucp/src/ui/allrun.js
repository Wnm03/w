// Hitung semua material sekali jalan (per material dan jenis). Hasil baru tersimpan setelah ditekan "Simpan semua".
import {all,change} from '../storage/db.js';
import {id as newId} from '../domain/models.js';
import {allowParts,stampMaterial,uncut,available,heldUnits,thicknessesOf,axisKerfOf,cutNotApplied} from '../domain/inventory.js';
import {variantCuts} from '../domain/cutting-profile.js';
import {mmToUmNonNegative} from '../domain/units.js';
import {stampEdges} from '../domain/edging.js';
import {layoutHtml,linearHtml} from './layout.js';
import {statsHtml} from './steps.js';
import './image.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=new Intl.NumberFormat('id-ID',{maximumFractionDigits:2});
const note=detail=>document.dispatchEvent(new CustomEvent('ucp-note',{detail}));
export function work(engine,input){return new Promise((resolve,reject)=>{const w=new Worker(new URL('../workers/optimizer.worker.js',import.meta.url),{type:'module'}),t=setTimeout(()=>{w.terminate();reject(new Error('Waktu optimasi habis.'));},20000);w.onmessage=e=>{clearTimeout(t);w.terminate();resolve(e.data);};w.onerror=e=>{clearTimeout(t);w.terminate();reject(new Error(e.message));};w.postMessage({requestId:newId(),engine,input});});}

// Satu kelompok per material + jenis. Kelompok yang gagal dilaporkan, yang lain tetap dihitung.
export async function computeAll({parts,stocks,materials,plans,variants,profiles},projectId,defaults,run){
 const mine=projectId?parts.filter(p=>p.projectId===projectId):parts,usable=available(stocks,projectId),groups=[],skipped=[];
 for(const key of new Set(mine.map(p=>`${p.materialId}|${p.widthUm?'2d':'1d'}`))){
  const [mid,kind]=key.split('|'),m=materials.find(x=>x.id===mid),name=m?.name||'?',same=s=>s.materialId===mid&&Boolean(s.widthUm)===(kind==='2d');
  const own=mine.filter(p=>p.materialId===mid&&Boolean(p.widthUm)===(kind==='2d')),pool=usable.filter(s=>same(s)&&s.quantity>0);
  if(!uncut(own,plans).length){skipped.push(`${name}: sudah dipotong semua`);continue;}
  if(!pool.length){skipped.push(`${name}: tidak ada stok`);continue;}
  try{
   const result=await run(kind==='1d'?'linear-1d':'panel-2d',{stocks:pool,parts:allowParts(own,m),cuts:variantCuts(mid,variants,profiles),thicknesses:thicknessesOf(stocks,mid,kind==='2d'),catalog:stocks.filter(same),roll:m?.shape==='roll',kerf:m?.kerfUm??defaults.kerf,...axisKerfOf(m),trim:m?.trimUm??defaults.trim});
   if(!result.stock)throw new Error(result.errors?.join('; ')||'gagal dihitung');
   stampMaterial(result,m);stampEdges(result,own);
   groups.push({materialName:name,kind,result});
  }catch(err){skipped.push(`${name}: ${err.message}`);}
 }
 const held=heldUnits(stocks,projectId,[...new Set(mine.map(p=>p.materialId))]);
 return {groups,skipped,held,pending:cutNotApplied(plans,projectId)};
}

const button=$('#run-all');
if(button)button.onclick=async()=>{
 const box=$('#optimization-result');button.disabled=true;
 try{
  const [parts,stocks,materials,projects,plans,variants,profiles]=await Promise.all(['parts','stocks','materials','projects','plans','materialVariants','cuttingProfiles'].map(all));
  const projectId=$('#project-select').value,project=projects.find(p=>p.id===projectId);
  box.textContent='Menghitung semua material…';
  const out=await computeAll({parts,stocks,materials,plans,variants,profiles},projectId,{kerf:mmToUmNonNegative(Number($('#kerf').value||0)),trim:mmToUmNonNegative(Number($('#trim').value||0))},work);
  const notes=[...out.skipped,...(out.held?[`${out.held} unit dicadangkan untuk proyek lain tidak dipakai`]:[]),...(out.pending.length?[`Sudah dicentang dipotong tetapi stok belum dikurangi: ${out.pending.join(', ')}`]:[])];
  const sections=out.groups.map(g=>{const r=g.result,units=r.bars||r.sheets,title=`${g.materialName} · ${g.kind==='1d'?'batang':'panel'}`;
   return `<section data-title="${esc(title)}"><h3>${esc(title)}</h3><p>${units.length} ${r.bars?'batang':'lembar'} · ${nf.format(r.metrics.placed)} terpasang · ${nf.format(r.metrics.unplaced)} belum · biaya stok Rp ${nf.format(Math.round(r.metrics.estimatedCost||0))}</p>${statsHtml(r)}${r.bars?linearHtml(r):layoutHtml(r)}</section>`;}).join('');
  box.innerHTML=`<div><strong>${out.groups.length} material dihitung</strong>${notes.map(n=>`<p><strong>Periksa:</strong> ${esc(n)}</p>`).join('')}${out.groups.length?'<div class="optimizer-actions"><button type="button" class="button button-primary" id="save-all">Simpan semua</button><button type="button" class="button button-outline" data-png>Unduh gambar (PNG)</button></div>':''}${sections}</div>`;
  const save=box.querySelector('#save-all');
  if(save)save.onclick=async()=>{save.disabled=true;try{
   const createdAt=new Date().toISOString();
   const rows=out.groups.map(g=>({id:newId(),name:`${g.kind.toUpperCase()} ${project?`${project.name} - `:''}${g.materialName}`,kind:g.kind,createdAt,projectId:projectId||null,projectName:project?.name||null,materialName:g.materialName,stockName:[...new Set((g.result.bars||g.result.sheets).map(u=>u.stockName))].join(', '),result:g.result}));
   await change({puts:{plans:rows}});save.textContent='Tersimpan';note(`${rows.length} job disimpan. Buka dari Hasil optimasi.`);document.dispatchEvent(new Event('ucp-refresh'));
  }catch(err){save.disabled=false;note(`Gagal menyimpan: ${err.message}`);}};
 }catch(err){box.textContent=`Optimasi gagal: ${err.message}`;}finally{button.disabled=false;}
};
