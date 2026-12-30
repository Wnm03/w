import {cutOf} from '../domain/cutting-profile.js';
// Laporan dan label untuk dicetak (atau disimpan sebagai PDF lewat dialog cetak).
import {layoutHtml,linearHtml} from './layout.js';
import {edgeText} from '../domain/edging.js';
import {statsHtml} from './steps.js';
import {cutSteps,inferKerf} from '../domain/biaya.js';
import {unitWaste,minFor} from '../domain/inventory.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mm=um=>new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(um/1000);
export const JOB_STATUS={baru:'Baru',dikerjakan:'Dikerjakan',selesai:'Selesai'};
export function labelsHtml({name,projectName,materialName,result}){
 const out=[];(result.bars||result.sheets||[]).forEach((u,n)=>(u.items||u.placements).forEach((p,i)=>out.push(`<div class="label"><b>${esc(p.name)}</b><span>${p.lengthUm?mm(p.lengthUm):`${mm(p.width)} × ${mm(p.height)}`} mm${p.rotated?' (diputar)':''}${result.stock?.endAllow&&!p.points&&!p.circle?` · ukuran potong (+${mm(result.stock.endAllow)} mm)`:''}${u.thicknessUm?` · tebal ${mm(u.thicknessUm)} mm`:''}</span>${p.edge?`<span>Edging: ${esc(edgeText(p.edge))}</span>`:''}<span>${esc(materialName)}${result.stock?.grade?` · grade ${esc(result.stock.grade)}`:''}${result.stock?.edging?` · edging ${esc(result.stock.edging)}`:''}</span><span>${esc(projectName||name)}</span><small>${result.bars?'Batang':'Lembar'} ${n+1} · potongan ${i+1}</small></div>`)));
 return `<div class="labels">${out.join('')}</div>`;
}
export function reportHtml(plan,cost){
 const r=plan.result,rp=n=>`Rp ${new Intl.NumberFormat('id-ID').format(Math.round(n))}`;
 return `<h1>${esc(plan.name)}</h1><p>Status: ${JOB_STATUS[plan.jobStatus]||JOB_STATUS.baru} · Material: ${esc(plan.materialName)}${plan.projectName?' · Proyek: '+esc(plan.projectName):''} · Dibuat ${new Date(plan.createdAt).toLocaleDateString('id-ID')}</p>${plan.note?`<p>Catatan: ${esc(plan.note)}</p>`:''}<p>${Number(r.metrics.placed)} part terpasang, ${Number(r.metrics.unplaced)} belum terpasang.</p>${cost?`<p>Material ${rp(cost.material)}: part ${rp(cost.parts)}, sisa layak ${rp(cost.remnant)}, kerf ${rp(cost.kerf)}, limbah ${rp(cost.waste)}.</p>`:''}${allowNote(r.stock)}${statsHtml(r)}${r.bars?linearHtml(r,Infinity):layoutHtml(r,Infinity)}<p>Hasil heuristik. Periksa ukuran dan orientasi sebelum memotong.</p>`;
}

const specNote=s=>{const t=[s.grade&&`Grade: ${esc(s.grade)}`,s.edging&&`Edging: ${esc(s.edging)}`,s.edgingPrice!=null&&`Harga edging Rp ${new Intl.NumberFormat('id-ID').format(s.edgingPrice)}/m`,s.edgeThick&&`Tebal edging ${mm(s.edgeThick)} mm (ukuran potong part ber-edging sudah dikurangi)`].filter(Boolean);return t.length?`<p>${t.join(' · ')}</p>`:'';};
const allowNote=s=>`${specNote(s)}${s.endAllow?`<p><b>Ukuran potong sudah termasuk tambahan panjang ${mm(s.endAllow)} mm per part (bentuk L, lingkaran, poligon tidak ditambah). Ukuran jadi = panjang potong dikurangi ${mm(s.endAllow)} mm.</b></p>`:''}${s.tol!=null?`<p>Toleransi: ±${mm(s.tol)} mm.</p>`:''}`;
const rupiah=n=>`Rp ${new Intl.NumberFormat('id-ID').format(Math.round(n))}`;
const head=(title,p)=>`<h1>${esc(title)}</h1><p>${esc(p.name)} · Material: ${esc(p.materialName)}${p.projectName?' · Proyek: '+esc(p.projectName):''} · Dibuat ${new Date(p.createdAt).toLocaleDateString('id-ID')}</p>`;
const stockSize=s=>s.length?`${mm(s.length)} mm`:`${mm(s.width)} × ${mm(s.height)} mm`;
export function stepText(s){
 if(s.type==='piece')return `Ukur ${mm(s.at)} mm dari ujung, potong`;
 if(!s.size)return s.axis?`Rapikan tepi: ${s.axis==='x'?'tegak':'datar'} ${mm(s.at)} mm (trim)`:`Rapikan ujung ${mm(s.at)} mm (trim)`;
 const dir=s.axis==='x'?'tegak':'datar',from=s.axis==='x'?'kiri':'atas';
 return `Bidang ${mm(s.size[0])} × ${mm(s.size[1])} mm (dari kiri ${mm(s.pos[0])}, atas ${mm(s.pos[1])}): ${s.type==='edge'?`buang tepi ${from} ${mm(s.at)} mm`:`potong ${dir} ${mm(s.at)} mm dari ${from}`}`;
}
const cutText=(c,list)=>`${c.kerfX!=null?`Kerf potongan tegak ${mm(c.kerfX)} mm, datar ${mm(c.kerfY)} mm`:`Kerf ${mm(c.kerf??Math.max(0,...list.map(u=>inferKerf(u.placements))))} mm`}, trim ${mm(c.trim)} mm`;
// Lembar kerja operator: gambar, urutan potong dengan kotak centang, dan sisa yang disimpan.
export function operatorHtml(plan,minUm){
 const r=plan.result,list=r.bars||r.sheets||[],waste=unitWaste(r,minUm),groups=[];
 // Batang/lembar dengan susunan sama ditulis sekali.
 list.forEach((u,i)=>{const key=JSON.stringify([u.stockName,u.thicknessUm,u.stock,(u.items||u.placements).map(p=>[p.name,p.lengthUm,p.x,p.y,p.width,p.height])]),last=groups.at(-1);if(last?.key===key)last.to=i+1;else groups.push({key,u,from:i+1,to:i+1});});
 const word=r.bars?'Batang':'Lembar';
 const mixed=new Set(list.map(u=>JSON.stringify(cutOf(r.stock,u)))).size>1;
 const body=groups.map(({u,from,to})=>{
  const size=u.stock||r.stock,steps=cutSteps({...u,stock:size},r.stock),keep=waste[from-1]?.keep||[];
  const drawing=r.bars?linearHtml({bars:[u],stock:r.stock},Infinity):layoutHtml({sheets:[u],stock:r.stock},Infinity);
  return `<section class="operator-unit"><h3>${word} ${from}${to>from?`–${to} (${to-from+1}×, susunan sama)`:''} · ${esc(u.stockName||'')} ${stockSize(size)}${u.thicknessUm?` · tebal ${mm(u.thicknessUm)} mm`:''}</h3>${mixed?`<p>${cutText(cutOf(r.stock,u),[u])}.</p>`:''}${drawing.replace(/<figcaption>.*?<\/figcaption>/g,'')}${steps&&!steps.length?'<p>Tidak perlu dipotong: pakai utuh.</p>':steps?`<ol class="steps">${steps.map(s=>`<li>☐ ${esc(stepText(s))}${s.done.length?` → <b>${s.done.map(esc).join(', ')}</b>`:''}${s.rest?` → sisanya <b>${esc(s.rest)}</b>`:''}</li>`).join('')}</ol>`:'<p>Susunan ini tidak bisa dipotong lurus: ikuti gambar.</p>'}${keep.length?`<p>Simpan sisa: ${keep.map(f=>f.widthUm===null?`${mm(f.lengthUm)} mm`:`${mm(f.widthUm)} × ${mm(f.lengthUm)} mm`).join('; ')}</p>`:''}</section>`;
 }).join('');
 const missed=r.unplaced.length?`<p><b>Perhatian: ${r.unplaced.length} part belum terpasang.</b></p>`:'';
 return `${head('LEMBAR KERJA OPERATOR',plan)}<p>${mixed?'Kerf dan trim berbeda antar varian: lihat di tiap batang/lembar. ':cutText(cutOf(r.stock,list[0]),list)+'. '}Ukuran potong = bagian yang disimpan, mata gergaji di sisi luar garis; ukuran buang tepi sudah termasuk kerf. Ukur ulang sebelum memotong.</p>${allowNote(r.stock)}${statsHtml(r)}${missed}${body}<p>Operator: ................ Tanggal: ............ Catatan: ................................</p>`;
}
// Laporan waste dan sisa satu job.
export function wasteHtml(plan,minUm){
 const rows=unitWaste(plan.result,minUm),bar=Boolean(plan.result.bars),sum=f=>rows.reduce((n,r)=>n+f(r),0),total=sum(r=>r.total);
 const qty=v=>bar?`${mm(v)} mm`:`${new Intl.NumberFormat('id-ID',{maximumFractionDigits:3}).format(v/1e12)} m²`,pct=v=>total?`${(v/total*100).toFixed(1).replace('.',',')}%`:'-';
 const summary=[['Part','used'],['Kerf','kerf'],['Sisa layak','kept'],['Limbah','waste']].map(([label,k])=>`<tr><td>${label}</td><td>${qty(sum(r=>r[k]))}</td><td>${pct(sum(r=>r[k]))}</td><td>${rupiah(sum(r=>r.cost[k]))}</td></tr>`).join('');
 const sizes=new Map();for(const r of rows)for(const f of r.keep){const k=f.widthUm===null?`${mm(f.lengthUm)} mm`:`${mm(f.widthUm)} × ${mm(f.lengthUm)} mm`;sizes.set(k,(sizes.get(k)||0)+1);}
 return `${head('LAPORAN WASTE DAN SISA',plan)}<p>${rows.length} ${bar?'batang':'lembar'}, nilai bahan ${rupiah(sum(r=>r.cost.total))}. Sisa layak: minimal ${mm(minFor(plan.result,minUm))} mm.</p><table class="report-table"><thead><tr><th>Bagian</th><th>Ukuran</th><th>%</th><th>Nilai</th></tr></thead><tbody>${summary}</tbody></table><h3>Sisa yang disimpan</h3>${sizes.size?`<ul>${[...sizes].map(([k,n])=>`<li>${k}: ${n} pcs</li>`).join('')}</ul>`:'<p>Tidak ada.</p>'}<h3>Per ${bar?'batang':'lembar'}</h3><table class="report-table"><thead><tr><th>No</th><th>Part</th><th>Sisa</th><th>Limbah</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${(r.used/r.total*100).toFixed(1).replace('.',',')}%</td><td>${qty(r.kept)}</td><td>${qty(r.waste)}</td></tr>`).join('')}</tbody></table>`;
}
export const MAX_STOCK_LABELS=200;
// Satu label per batang/lembar fisik. Kode = 6 huruf terakhir ID stok.
export function stockLabelsHtml(stocks,materials){
 const out=[];let total=0;
 for(const s of stocks){const found=materials.find(m=>m.id===s.materialId),material=found?.name||'?';
  for(let i=1;i<=s.quantity;i++){if(++total>MAX_STOCK_LABELS)continue;
   out.push(`<div class="label"><b>${esc(material)}</b>${found?.grade?`<span>Grade ${esc(found.grade)}</span>`:''}<span>${s.widthUm?`${mm(s.lengthUm)} × ${mm(s.widthUm)}`:mm(s.lengthUm)} mm${s.thicknessUm?` · tebal ${mm(s.thicknessUm)} mm`:''}</span><span>${esc(s.name)}${s.remnant?' · SISA':''}</span>${s.lot||s.supplier?`<span>${[s.lot&&`Lot ${esc(s.lot)}`,s.supplier&&esc(s.supplier)].filter(Boolean).join(' · ')}</span>`:''}<small>Kode ${esc(String(s.id).slice(-6).toUpperCase())} · ${i}/${s.quantity}</small></div>`);}}
 return {total,printed:out.length,html:`<div class="labels">${out.join('')}</div>`};
}
