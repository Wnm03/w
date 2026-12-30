import {simulationSizes} from '../domain/simulation.js';
import {variantCuts} from '../domain/cutting-profile.js';
import {all,put,remove} from '../storage/db.js';
import {id as newId,makePart} from '../domain/models.js';
import {mmToUmNonNegative,mmToUm,assertPlain} from '../domain/units.js';
import {thicknessesOf,uncut,stampMaterial,allowParts,axisKerfOf,available,heldUnits,cutNotApplied} from '../domain/inventory.js';
import {DEFAULT_TEXT,parseRab,cutLines,computeRab,toCsv,toKwCsv,kwRows,applyRules,wallStrips} from '../domain/rab.js';
import {layoutHtml,linearHtml} from './layout.js';
import {stampEdges,edgingRows} from '../domain/edging.js';
import {partCosts,scenariosOf,saveScenario} from '../domain/biaya.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),rp=n=>`Rp ${n.toLocaleString('id-ID',{maximumFractionDigits:2})}`;
const box=$('#rab-result'),text=$('#rab-text'),select=$('#rab-project');
let last=null;
// Kotak keluar untuk Keluarga W (hanya terbaca bila satu domain). RAB belum lengkap tidak dikirim.
function publish(project,rows){
 try{const box=JSON.parse(localStorage.getItem('ucp-kw-sync')||'{}'),projects=box.v===1?box.projects:{};
  projects[project.id]={name:project.name,updatedAt:new Date().toISOString(),rows};
  localStorage.setItem('ucp-kw-sync',JSON.stringify({v:1,projects}));
 }catch(err){console.warn('Sinkron ke Keluarga W dilewati',err);}
}
async function build(){
 last=null;const project=(await all('projects')).find(p=>p.id===select.value);
 if(!project){box.textContent='Pilih proyek dulu.';return;}
 const input=parseRab(text.value),[plans,parts,materials,stocks,variants]=await Promise.all(['plans','parts','materials','stocks','materialVariants'].map(all));
 const {lines,warnings,notes,used}=cutLines(project.id,plans,parts,materials,stocks,variants),own=parts.filter(p=>p.projectId===project.id),rules=applyRules(input.items,lines,own,materials,used),edging=edgingRows(own,materials),rab=computeRab(lines,{...input,items:[...edging.rows,...rules.items]});warnings.push(...rules.warnings,...edging.warnings);
 const keys=structuredClone(project.kwKeys||{});let rows=null;
 if(!warnings.length)try{rows=kwRows(rab,project.id,keys);}catch(err){console.warn('Belum ada yang dikirim ke Keluarga W',err);}
 await put('projects',{...project,rabText:text.value,kwKeys:keys});
 last={rab,input,warnings,keys,name:project.name,projectId:project.id,text:text.value};
 if(rows)publish(project,rows);
 const groups=[['potong','Bahan potong'],['edging','Edging'],['rumus','Bahan pendukung (rumus)'],['bahan','Bahan lain'],['jasa','Jasa'],['overhead','Setup / overhead'],['lain','Lain-lain']],q=n=>n.toLocaleString('id-ID');
 let no=0;
 const body=groups.map(([g,title])=>{const rows=rab.rows.filter(r=>r.group===g&&r.qty);return rows.length?`<tr><th colspan="6">${title}</th></tr>${rows.map(r=>`<tr><td>${++no}</td><td>${esc(r.name)}</td><td>${q(r.qty)}</td><td>${esc(r.unit)}</td><td>${rp(r.price)}</td><td>${rp(r.total)}</td></tr>`).join('')}<tr><td colspan="5">Subtotal ${title.toLowerCase()}</td><td>${rp(rows.reduce((n,r)=>n+r.total,0))}</td></tr>`:'';}).join('');
 const extra=[['Jasa (persentase)',Math.round(rab.bahan*input.set.jasa/100)],['Overhead (persentase)',Math.round((rab.bahan+rab.jasa)*input.set.overhead/100)],['Alokasi',rab.alokasi],['Profit',rab.profit]].filter(x=>x[1]).map(([n,v])=>`<tr><td colspan="5">${n}</td><td>${rp(v)}</td></tr>`).join('');
 box.innerHTML=`<div class="rab-doc">${notes.map(n=>`<p><strong>Info:</strong> ${esc(n)}</p>`).join('')}${warnings.map(w=>`<p><strong>Periksa:</strong> ${esc(w)}</p>`).join('')}<div class="rab-scroll"><table><thead><tr><th>No</th><th>Uraian</th><th>Jml</th><th>Sat.</th><th>Harga</th><th>Jumlah</th></tr></thead><tbody>${body}${extra}<tr class="rab-total"><td colspan="5">TOTAL${warnings.length?' (belum lengkap)':''}</td><td>${rp(rab.total)}</td></tr></tbody></table></div></div>`+extraHtml(warnings.length?null:partCosts(used,own,rab),rab,scenariosOf(project));
}
// Analisis internal: tidak ikut dicetak.
const whole=n=>rp(Math.round(n));
function extraHtml(cost,rab,list){
 const waste=cost?`<p>Nilai bahan tak terpakai (kerf, sisa, limbah): <strong>${whole(cost.unused)}</strong>, sudah termasuk dalam bahan potong.${cost.reserve?` Cadangan: ${whole(cost.reserve)}.`:''}</p>`:'';
 const per=cost?.rows.length?`<details><summary>Biaya per part</summary>${cost.unpriced?'<p><strong>Periksa:</strong> ada bahan potong tanpa harga.</p>':''}<table><thead><tr><th>Part</th><th>Jml</th><th>Bahan /pcs</th><th>Penuh /pcs</th></tr></thead><tbody>${cost.rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${r.quantity}</td><td>${whole(r.material)}</td><td>${whole(r.full)}</td></tr>`).join('')}</tbody></table><p>Bahan: harga semua batang atau lembar satu material dibagi menurut ukuran part. Penuh: seluruh TOTAL RAB (termasuk profit) dibagi sebanding dengan bahan.</p></details>`:'';
 const diff=n=>{const d=n-rab.total;return d?`${d>0?'+':'−'}${rp(Math.abs(d))}`:'sama';};
 const compare=list.length?`<details open><summary>Perbandingan skenario</summary><table><thead><tr><th>Skenario</th><th>Total</th><th>Selisih</th></tr></thead><tbody>${list.map((s,i)=>`<tr><td><b>${esc(s.name)}</b><small>Bahan ${rp(s.bahan)} · Jasa ${rp(s.jasa)} · Overhead ${rp(s.overhead)} · Alokasi ${rp(s.alokasi)} · Profit ${rp(s.profit)} · Lain ${rp(s.lain)}</small><button class="button button-outline" data-use="${i}">Pakai</button> <button class="button button-outline" data-drop="${i}">Hapus</button></td><td>${rp(s.total)}</td><td>${diff(s.total)}</td></tr>`).join('')}</tbody></table><p>Angka skenario adalah angka saat disimpan.</p></details>`:'';
 return waste||per||compare?`<div class="rab-extra">${waste}${per}${compare}</div>`:'';
}
// Dipakai Kerja Cepat: pilih proyek, hitung RAB, dan kembalikan tabelnya.
export async function showRab(projectId){
 const project=(await all('projects')).find(p=>p.id===projectId);if(!project)return '';
 for(const sel of [select,$('#project-select')]){if(![...sel.options].some(o=>o.value===projectId))sel.add(new Option(project.name,projectId));sel.value=projectId;}
 $('#project-select').dispatchEvent(new Event('change'));
 text.value=project.rabText||DEFAULT_TEXT;
 try{await build();}catch(err){last=null;box.textContent=err.message;return '';}
 return box.querySelector('.rab-doc')?.outerHTML||'';
}
const run=fn=>async e=>{try{await fn(e);}catch(err){last=null;box.textContent=err.message;}};
text.value=DEFAULT_TEXT;
select.onchange=run(async()=>{const p=(await all('projects')).find(x=>x.id===select.value);text.value=p?.rabText||DEFAULT_TEXT;last=null;box.textContent='';});
$('#rab-run').onclick=run(build);
$('#rab-export').onclick=run(async()=>{await build();if(!last)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([toCsv(last.rab,last.input)],{type:'text/csv'}));a.download=`rab-${last.name.replace(/[^\w-]+/g,'-')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
$('#rab-import').onchange=run(async e=>{const f=e.target.files[0];if(!f)return;const t=await f.text();e.target.value='';parseRab(t);text.value=t.replace(/^\uFEFF/,'');await build();});
$('#rab-kw').onclick=run(async()=>{await build();if(!last)return;if(last.warnings.length)throw new Error(`RAB belum lengkap, ekspor dibatalkan: ${last.warnings.join('; ')}`);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([toKwCsv(last.rab,select.value,last.keys)],{type:'text/csv'}));a.download=`kw-renov-${last.name.replace(/[^\w-]+/g,'-')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
$('#scenario-save').onclick=run(async()=>{
 const name=$('#scenario-name').value;await build();if(!last)return;
 if(last.warnings.length)throw new Error(`RAB belum lengkap, skenario tidak disimpan: ${last.warnings.join('; ')}`);
 const project=(await all('projects')).find(p=>p.id===last.projectId);
 await put('projects',{...project,rabScenarios:saveScenario(scenariosOf(project),name,last.rab,last.text)});
 $('#scenario-name').value='';await build();
});
box.addEventListener('click',run(async e=>{
 const b=e.target.closest('[data-use],[data-drop]');if(!b)return;
 const project=(await all('projects')).find(p=>p.id===select.value),list=scenariosOf(project),i=Number(b.dataset.use??b.dataset.drop),s=list[i];if(!s)return;
 if(b.dataset.drop!==undefined){if(!confirm(`Hapus skenario "${s.name}"?`))return;await put('projects',{...project,rabScenarios:list.filter((_,n)=>n!==i)});}
 else{if(!confirm(`Ganti isian RAB dengan skenario "${s.name}"?`))return;text.value=s.text;}
 await build();
}));
$('#rab-print').onclick=run(async()=>{await build();if(!last)return;$('#print-area').innerHTML=`<h1>RENCANA ANGGARAN BIAYA</h1><p>Proyek: ${esc(last.name)}<br>Tanggal: ${new Date().toLocaleDateString('id-ID',{dateStyle:'long'})}</p>${box.querySelector('.rab-doc').outerHTML}<div class="rab-sign"><span>Disetujui,<br><br><br>(....................)</span><span>Dibuat oleh,<br><br><br>(....................)</span></div>`;window.print();});
const wall=$('#wall-material');
const fillWall=async()=>{const old=wall.value;wall.length=1;for(const m of await all('materials'))wall.add(new Option(m.name,m.id));wall.value=old;};
wall.onfocus=wall.onpointerdown=()=>{if(wall.length<2)fillWall();};
$('#rab-panel').addEventListener('pointerenter',fillWall);
$('#wall-run').onclick=async()=>{const out=$('#wall-result');try{
 const projectId=select.value,materialId=wall.value,side=$('#wall-name').value.trim();
 if(!projectId||!materialId||!side)throw new Error('Pilih proyek RAB, material, dan isi nama dinding.');
 assertPlain([$('#wall-length'),$('#wall-height'),$('#wall-width'),$('#wall-thickness')]);
 const length=Number($('#wall-length').value),height=Number($('#wall-height').value),s=wallStrips(length,Number($('#wall-width').value));
 if(!(height>0))throw new Error('Tinggi harus lebih dari 0');
 const existing=(await all('parts')).filter(p=>p.projectId===projectId&&p.name.startsWith(`${side} - lajur `));
 if(existing.length&&!confirm(`Ganti ${existing.length} baris lajur "${side}"?`))return;
 const thickText=$('#wall-thickness').value.trim().replace(',','.'),thicknessMm=thickText?Number(thickText):existing[0]?.thicknessUm/1000||'';
 if(thickText&&!(thicknessMm>0))throw new Error('Tebal harus lebih dari 0');
 const known=thicknessesOf(await all('stocks'),materialId,false);
 if(known.length>1&&!thicknessMm)throw new Error(`Isi tebal: stok material ini punya tebal ${known.map(t=>t/1000).join(' dan ')} mm`);
 if(thicknessMm)mmToUm(thicknessMm);
 const variantId=existing.find(p=>p.materialId===materialId)?.variantId||'';
 const rows=[['utuh',s.full],[`rip ${s.ripWidth} mm`,s.rips]].filter(r=>r[1]).map(([label,quantity])=>makePart({projectId,materialId,variantId,name:`${side} - lajur ${label}`,lengthMm:height,thicknessMm,quantity,allowRotate:false}));
 for(const p of existing)await remove('parts',p.id);
 for(const p of rows)await put('parts',p);
 out.textContent=`${s.full} lajur utuh${s.rips?` + ${s.rips} rip ${s.ripWidth} mm`:''} masuk Daftar potong. Jalankan optimasi lagi.`;
}catch(err){out.textContent=err.message;}};
$('#rab-all').onclick=run(async()=>{
 const projectId=select.value;if(!projectId)throw new Error('Pilih proyek dulu.');
 const [parts,stocks,materials,projects,variants,profiles,plans]=await Promise.all(['parts','stocks','materials','projects','materialVariants','cuttingProfiles','plans'].map(all)),mine=parts.filter(p=>p.projectId===projectId),skipped=[],finished=[],drawings=[];
 const kerf=mmToUmNonNegative(Number($('#kerf').value||0)),trim=mmToUmNonNegative(Number($('#trim').value||0)),usable=available(stocks,projectId),held=heldUnits(stocks,projectId,[...new Set(mine.map(p=>p.materialId))]);let done=0;
 for(const key of new Set(mine.map(p=>`${p.materialId}|${p.widthUm?'2d':'1d'}`))){
  const [mid,kind]=key.split('|'),material=materials.find(m=>m.id===mid)?.name||'?',pool=usable.filter(s=>s.materialId===mid&&s.quantity>0&&Boolean(s.widthUm)===(kind==='2d'));
  // Semua part material ini sudah dipotong: jangan buat job baru untuk part yang sama.
  if(!uncut(mine.filter(p=>p.materialId===mid&&Boolean(p.widthUm)===(kind==='2d')),plans).length){finished.push(material);continue;}
  if(!pool.length){skipped.push(material);continue;}
  box.textContent=`Menghitung ${material}…`;
  const result=await work(kind==='1d'?'linear-1d':'panel-2d',{stocks:pool,parts:allowParts(mine.filter(p=>p.materialId===mid&&Boolean(p.widthUm)===(kind==='2d')),materials.find(m=>m.id===mid)),cuts:variantCuts(mid,variants,profiles),thicknesses:thicknessesOf(stocks,mid,kind==='2d'),catalog:stocks.filter(s=>s.materialId===mid&&Boolean(s.widthUm)===(kind==='2d')),roll:materials.find(m=>m.id===mid)?.shape==='roll',kerf:materials.find(m=>m.id===mid)?.kerfUm??kerf,...axisKerfOf(materials.find(m=>m.id===mid)),trim:materials.find(m=>m.id===mid)?.trimUm??trim});
  if(!result.stock)throw new Error(`${material}: ${result.errors?.join('; ')||'gagal dihitung'}`);
  const project=projects.find(p=>p.id===projectId);
  stampMaterial(result,materials.find(m=>m.id===mid));stampEdges(result,mine);
  await put('plans',{id:newId(),name:`${project.name} - ${material}`,kind,createdAt:new Date().toISOString(),projectId,projectName:project.name,materialName:material,stockName:pool.map(s=>s.name).join(', '),result});done++;
  drawings.push(`<section class="rab-drawing"><h3>${esc(material)} · ${kind==='1d'?'batang':'panel'}</h3>${kind==='1d'?linearHtml(result):layoutHtml(result)}</section>`);
 }
 document.dispatchEvent(new Event('ucp-refresh'));
 await build();box.insertAdjacentHTML('beforeend',drawings.join(''));box.querySelector('.rab-doc').insertAdjacentHTML('afterbegin',`<p>${done} material dihitung dan disimpan.${skipped.length?' Tanpa stok: '+esc(skipped.join(', ')):''}${cutNotApplied(plans,projectId).length?' PERIKSA: sudah dicentang dipotong tetapi stok belum dikurangi: '+esc(cutNotApplied(plans,projectId).join(', '))+'. Terapkan job itu ke stok sebelum memotong lagi.':''}${finished.length?' Sudah dipotong semua, tidak dihitung lagi: '+esc(finished.join(', ')):''}${held?` ${held} unit dicadangkan untuk proyek lain tidak dipakai.`:''}</p>`);
});
function work(engine,input){return new Promise((resolve,reject)=>{const w=new Worker(new URL('../workers/optimizer.worker.js',import.meta.url),{type:'module'}),t=setTimeout(()=>{w.terminate();reject(new Error('Waktu optimasi habis.'));},20000);w.onmessage=e=>{clearTimeout(t);w.terminate();resolve(e.data);};w.onerror=e=>{clearTimeout(t);w.terminate();reject(new Error(e.message));};w.postMessage({requestId:newId(),engine,input});});}

// Daftar pembelian: kekurangan bahan setelah stok yang ada dipakai.
const csvCell=v=>{const s=String(v??'').replace(/[;\r\n]+/g,' ');return /^[=+\-@]/.test(s)?`'${s}`:s;};
$('#rab-buy').onclick=run(async()=>{
 const projectId=select.value;if(!projectId)throw new Error('Pilih proyek dulu.');
 const spare=parseRab(text.value).set.cadangan;
 const [parts,stocks,materials,plans,projects,variants,profiles]=await Promise.all(['parts','stocks','materials','plans','projects','materialVariants','cuttingProfiles'].map(all)),mine=uncut(parts.filter(p=>p.projectId===projectId),plans),rows=[],notes=[],special=[];
 const kerf=mmToUmNonNegative(Number($('#kerf').value||0)),trim=mmToUmNonNegative(Number($('#trim').value||0));
 const usable=available(stocks,projectId),held=heldUnits(stocks,projectId,[...new Set(mine.map(p=>p.materialId))]);if(held)notes.push(`${held} unit stok dicadangkan untuk proyek lain, tidak dihitung sebagai milik proyek ini`);
 for(const key of new Set(mine.map(p=>`${p.materialId}|${p.widthUm?'2d':'1d'}`))){
  const [mid,kind]=key.split('|'),m=materials.find(x=>x.id===mid),name=m?.name||'?',pct=m?.sparePct??spare,pool=usable.filter(s=>s.materialId===mid&&Boolean(s.widthUm)===(kind==='2d'));
  const found=pool.length?null:simulationSizes(plans,parts,{projectId,materialId:mid,kind}),sim=found?.stocks.length?found:null;if(sim)pool.push(...sim.stocks);
  // Ukuran dari Kerja Cepat: jumlah 0 = hanya ukuran beli, tidak disimpan.
  const saved=pool.length?null:m?.quick?.[kind];if(saved)pool.push({id:`quick-${mid}-${kind}`,materialId:mid,name,lengthUm:mmToUm(saved.lengthMm),widthUm:kind==='2d'?mmToUm(saved.widthMm):null,quantity:0,cost:saved.price});if(saved)notes.push(`${name}: ukuran dan harga dari Kerja Cepat`);
  if(!pool.length){notes.push(`${name}: belum ada data ukuran stok, tambahkan di Persediaan`);continue;}
  if(sim)notes.push(`${name}: ukuran, harga, dan kerf diambil dari simulasi`);
  box.textContent=`Menghitung ${name}…`;
  const r=await work(`buy-${kind}`,{cuts:variantCuts(mid,variants,profiles),stocks:pool,parts:allowParts(mine.filter(p=>p.materialId===mid&&Boolean(p.widthUm)===(kind==='2d')),m),roll:m?.shape==='roll',kerf:m?.kerfUm??kerf,...axisKerfOf(m),trim:m?.trimUm??trim,...(sim&&{kerfX:undefined,kerfY:undefined,...sim.cut})});
  if(!r.buy)throw new Error(`${name}: ${r.errors?.join('; ')||'gagal dihitung'}`);
  if(m?.sparePct!=null&&r.buy.length)special.push(`${name} ${String(pct).replace('.',',')}%`);
  const catalogNames=await all('materialVariants');
  for(const b of r.buy)rows.push({name:b.variantId?`${name} (${catalogNames.find(v=>v.id===b.variantId)?.name||'varian'})`:name,size:`${b.lengthUm/1000}${b.widthUm?' x '+b.widthUm/1000:''} mm${b.thicknessUm?', tebal '+b.thicknessUm/1000+' mm':''}`,quantity:b.quantity+Math.ceil(b.quantity*pct/100-1e-9),cost:b.cost,total:b.cost*(b.quantity+Math.ceil(b.quantity*pct/100-1e-9))});
  for(const u of r.unmet)notes.push(`${name}: ${u.name}, ${u.quantity} pcs ${u.reason==='varian'?'tidak ada ukuran stok untuk varian itu':u.reason==='tebal'?'tidak ada ukuran stok dengan tebal itu':u.reason==='oversize'?'terlalu besar untuk ukuran stok':'belum ada ukuran stok utuh'}`);
 }
 const total=rows.reduce((n,r)=>n+r.total,0),project=projects.find(p=>p.id===projectId)?.name||'';
 box.innerHTML=`<div class="rab-doc"><p><strong>Daftar pembelian</strong> (perkiraan, ${special.length?`cadangan umum ${spare}%, khusus: ${esc(special.join(', '))}`:spare?`termasuk cadangan ${spare}%`:'tanpa cadangan'})</p>${notes.map(n=>`<p><strong>Periksa:</strong> ${esc(n)}</p>`).join('')}${rows.length?`<div class="rab-scroll"><table><thead><tr><th>Bahan</th><th>Ukuran</th><th>Beli</th><th>Harga</th><th>Jumlah</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.size)}</td><td>${r.quantity}</td><td>${r.cost?rp(r.cost):'belum diisi'}</td><td>${rp(r.total)}</td></tr>`).join('')}<tr class="rab-total"><td colspan="4">TOTAL BELI</td><td>${rp(total)}</td></tr></tbody></table></div><button id="buy-csv" class="button button-outline">Unduh CSV pembelian</button>`:`<p>${notes.length?'Tidak ada baris pembelian yang bisa dihitung.':'Stok yang ada sudah cukup.'}</p>`}</div>`;
 const link=box.querySelector('#buy-csv');if(link)link.onclick=()=>{const text='\uFEFF'+['bahan;ukuran;jumlah;harga;total',...rows.map(r=>[csvCell(r.name),csvCell(r.size),r.quantity,r.cost,r.total].join(';'))].join('\r\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));a.download=`beli-${project.replace(/[^\w-]+/g,'-')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
});
