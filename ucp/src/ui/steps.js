// Statistik potongan dan urutan potong di layar. Centang disimpan di perangkat ini saja.
import {cutSteps} from '../domain/biaya.js';
import {edgeTotalUm} from '../domain/edging.js';
import {stepText} from './report.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=new Intl.NumberFormat('id-ID',{maximumFractionDigits:2});
const MAX_UNITS=50;
const unitList=r=>r.bars||r.sheets||[];
const stepsOf=(r,u)=>cutSteps({...u,stock:u.stock||r.stock},r.stock);
export function cutStats(result){
 let cuts=0,length=0,unknown=0;
 for(const u of unitList(result)){
  const steps=stepsOf(result,u);if(!steps){unknown++;continue;}
  cuts+=steps.length;
  if(u.items)continue;
  const {width:W,height:H}=u.stock||result.stock;
  for(const s of steps)length+=s.size?s.size[s.axis==='x'?1:0]:s.axis==='x'?H:W;
 }
 return {cuts,lengthUm:length,unknown,edgeUm:edgeTotalUm(result)};
}
export function statsHtml(result){
 if(!unitList(result).length)return '';
 const s=cutStats(result);
 return `<p class="cut-stats">Potongan: <strong>${nf.format(s.cuts)}</strong>${s.lengthUm?` · panjang potong ${nf.format(s.lengthUm/1e6)} m`:''}${s.edgeUm?` · edging ${nf.format(s.edgeUm/1e6)} m`:''}${s.unknown?` · ${s.unknown} lembar tidak bisa dipotong lurus (tidak ikut dihitung)`:''}</p>`;
}
export function mountSteps(target,result,key){
 const store=key?`ucp-steps:${key}`:'';let done=new Set();
 try{if(store)done=new Set(JSON.parse(localStorage.getItem(store)||'[]'));}catch(err){console.warn('Centang urutan potong tidak terbaca',err);}
 const word=result.bars?'Batang':'Lembar';
 target.className='cut-steps';
 target.innerHTML=unitList(result).slice(0,MAX_UNITS).map((u,n)=>{
  const steps=stepsOf(result,u),id=i=>`${u.id}:${i}`;
  if(!steps)return `<p>Urutan potong ${word.toLowerCase()} ${n+1}: susunan tidak bisa dipotong lurus, ikuti gambar.</p>`;
  if(!steps.length)return `<p>${word} ${n+1}: pakai utuh.</p>`;
  return `<details><summary>Urutan potong ${word.toLowerCase()} ${n+1} (<span data-count>${steps.filter((s,i)=>done.has(id(i))).length}</span>/${steps.length})</summary><ol>${steps.map((s,i)=>`<li><label class="check"><input type="checkbox" data-step="${esc(id(i))}" ${done.has(id(i))?'checked':''}> <span>${esc(stepText(s))}${s.done.length?` → <b>${s.done.map(esc).join(', ')}</b>`:''}${s.rest?` → sisanya <b>${esc(s.rest)}</b>`:''}</span></label></li>`).join('')}</ol></details>`;
 }).join('');
 target.onchange=e=>{
  const box=e.target.closest('[data-step]');if(!box)return;
  e.stopPropagation();box.checked?done.add(box.dataset.step):done.delete(box.dataset.step);
  const d=box.closest('details');d.querySelector('[data-count]').textContent=d.querySelectorAll('input:checked').length;
  try{if(store)localStorage.setItem(store,JSON.stringify([...done]));}catch(err){console.warn('Centang urutan potong tidak tersimpan',err);}
 };
}
