// Laporan dan label untuk dicetak (atau disimpan sebagai PDF lewat dialog cetak).
import {layoutHtml,linearHtml} from './layout.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mm=um=>new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(um/1000);
export const JOB_STATUS={baru:'Baru',dikerjakan:'Dikerjakan',selesai:'Selesai'};
export function labelsHtml({name,projectName,materialName,result}){
 const out=[];(result.bars||result.sheets||[]).forEach((u,n)=>(u.items||u.placements).forEach((p,i)=>out.push(`<div class="label"><b>${esc(p.name)}</b><span>${p.lengthUm?mm(p.lengthUm):`${mm(p.width)} × ${mm(p.height)}`} mm${p.rotated?' (diputar)':''}</span><span>${esc(materialName)}</span><span>${esc(projectName||name)}</span><small>${result.bars?'Batang':'Lembar'} ${n+1} · potongan ${i+1}</small></div>`)));
 return `<div class="labels">${out.join('')}</div>`;
}
export function reportHtml(plan,cost){
 const r=plan.result,rp=n=>`Rp ${new Intl.NumberFormat('id-ID').format(Math.round(n))}`;
 return `<h1>${esc(plan.name)}</h1><p>Status: ${JOB_STATUS[plan.jobStatus]||JOB_STATUS.baru} · Material: ${esc(plan.materialName)}${plan.projectName?' · Proyek: '+esc(plan.projectName):''} · Dibuat ${new Date(plan.createdAt).toLocaleDateString('id-ID')}</p>${plan.note?`<p>Catatan: ${esc(plan.note)}</p>`:''}<p>${Number(r.metrics.placed)} part terpasang, ${Number(r.metrics.unplaced)} belum terpasang.</p>${cost?`<p>Material ${rp(cost.material)}: part ${rp(cost.parts)}, sisa layak ${rp(cost.remnant)}, kerf ${rp(cost.kerf)}, limbah ${rp(cost.waste)}.</p>`:''}${r.bars?linearHtml(r,Infinity):layoutHtml(r,Infinity)}<p>Hasil heuristik. Periksa ukuran dan orientasi sebelum memotong.</p>`;
}
