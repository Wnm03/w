import {all,put,remove} from '../storage/db.js';
import {id as newId,makePart} from '../domain/models.js';
import {mmToUmNonNegative} from '../domain/units.js';
import {DEFAULT_TEXT,parseRab,cutLines,computeRab,toCsv,toKwCsv,kwRows,applyRules,wallStrips} from '../domain/rab.js';
import {layoutHtml,linearHtml} from './layout.js';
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
 const input=parseRab(text.value),[plans,parts,materials]=await Promise.all(['plans','parts','materials'].map(all));
 const {lines,warnings}=cutLines(project.id,plans,parts,materials),own=parts.filter(p=>p.projectId===project.id),rules=applyRules(input.items,lines,own,materials),rab=computeRab(lines,{...input,items:rules.items});warnings.push(...rules.warnings);
 const keys=structuredClone(project.kwKeys||{});let rows=null;
 if(!warnings.length)try{rows=kwRows(rab,project.id,keys);}catch(err){console.warn('Belum ada yang dikirim ke Keluarga W',err);}
 await put('projects',{...project,rabText:text.value,kwKeys:keys});
 last={rab,input,warnings,keys,name:project.name};
 if(rows)publish(project,rows);
 const groups=[['potong','Bahan potong'],['rumus','Bahan pendukung (rumus)'],['bahan','Bahan lain'],['jasa','Jasa'],['lain','Lain-lain']],q=n=>n.toLocaleString('id-ID');
 let no=0;
 const body=groups.map(([g,title])=>{const rows=rab.rows.filter(r=>r.group===g&&r.qty);return rows.length?`<tr><th colspan="6">${title}</th></tr>${rows.map(r=>`<tr><td>${++no}</td><td>${esc(r.name)}</td><td>${q(r.qty)}</td><td>${esc(r.unit)}</td><td>${rp(r.price)}</td><td>${rp(r.total)}</td></tr>`).join('')}<tr><td colspan="5">Subtotal ${title.toLowerCase()}</td><td>${rp(rows.reduce((n,r)=>n+r.total,0))}</td></tr>`:'';}).join('');
 const extra=[['Jasa (persentase)',Math.round(rab.bahan*input.set.jasa/100)],['Alokasi',rab.alokasi],['Profit',rab.profit]].filter(x=>x[1]).map(([n,v])=>`<tr><td colspan="5">${n}</td><td>${rp(v)}</td></tr>`).join('');
 box.innerHTML=`<div class="rab-doc">${warnings.map(w=>`<p><strong>Periksa:</strong> ${esc(w)}</p>`).join('')}<div class="rab-scroll"><table><thead><tr><th>No</th><th>Uraian</th><th>Jml</th><th>Sat.</th><th>Harga</th><th>Jumlah</th></tr></thead><tbody>${body}${extra}<tr class="rab-total"><td colspan="5">TOTAL${warnings.length?' (belum lengkap)':''}</td><td>${rp(rab.total)}</td></tr></tbody></table></div></div>`;
}
const run=fn=>async e=>{try{await fn(e);}catch(err){last=null;box.textContent=err.message;}};
text.value=DEFAULT_TEXT;
select.onchange=run(async()=>{const p=(await all('projects')).find(x=>x.id===select.value);text.value=p?.rabText||DEFAULT_TEXT;last=null;box.textContent='';});
$('#rab-run').onclick=run(build);
$('#rab-export').onclick=run(async()=>{await build();if(!last)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([toCsv(last.rab,last.input)],{type:'text/csv'}));a.download=`rab-${last.name.replace(/[^\w-]+/g,'-')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
$('#rab-import').onchange=run(async e=>{const f=e.target.files[0];if(!f)return;const t=await f.text();e.target.value='';parseRab(t);text.value=t.replace(/^\uFEFF/,'');await build();});
$('#rab-kw').onclick=run(async()=>{await build();if(!last)return;if(last.warnings.length)throw new Error(`RAB belum lengkap, ekspor dibatalkan: ${last.warnings.join('; ')}`);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([toKwCsv(last.rab,select.value,last.keys)],{type:'text/csv'}));a.download=`kw-renov-${last.name.replace(/[^\w-]+/g,'-')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
$('#rab-print').onclick=run(async()=>{await build();if(!last)return;$('#print-area').innerHTML=`<h1>RENCANA ANGGARAN BIAYA</h1><p>Proyek: ${esc(last.name)}<br>Tanggal: ${new Date().toLocaleDateString('id-ID',{dateStyle:'long'})}</p>${box.innerHTML}<div class="rab-sign"><span>Disetujui,<br><br><br>(....................)</span><span>Dibuat oleh,<br><br><br>(....................)</span></div>`;window.print();});
const wall=$('#wall-material');
const fillWall=async()=>{const old=wall.value;wall.length=1;for(const m of await all('materials'))wall.add(new Option(m.name,m.id));wall.value=old;};
wall.onfocus=wall.onpointerdown=()=>{if(wall.length<2)fillWall();};
$('#rab-panel').addEventListener('pointerenter',fillWall);
$('#wall-run').onclick=async()=>{const out=$('#wall-result');try{
 const projectId=select.value,materialId=wall.value,side=$('#wall-name').value.trim();
 if(!projectId||!materialId||!side)throw new Error('Pilih proyek RAB, material, dan isi nama dinding.');
 const length=Number($('#wall-length').value),height=Number($('#wall-height').value),s=wallStrips(length,Number($('#wall-width').value));
 if(!(height>0))throw new Error('Tinggi harus lebih dari 0');
 const existing=(await all('parts')).filter(p=>p.projectId===projectId&&p.name.startsWith(`${side} - lajur `));
 if(existing.length&&!confirm(`Ganti ${existing.length} baris lajur "${side}"?`))return;
 const rows=[['utuh',s.full],[`rip ${s.ripWidth} mm`,s.rips]].filter(r=>r[1]).map(([label,quantity])=>makePart({projectId,materialId,name:`${side} - lajur ${label}`,lengthMm:height,quantity,allowRotate:false}));
 for(const p of existing)await remove('parts',p.id);
 for(const p of rows)await put('parts',p);
 out.textContent=`${s.full} lajur utuh${s.rips?` + ${s.rips} rip ${s.ripWidth} mm`:''} masuk Daftar potong. Jalankan optimasi lagi.`;
}catch(err){out.textContent=err.message;}};
$('#rab-all').onclick=run(async()=>{
 const projectId=select.value;if(!projectId)throw new Error('Pilih proyek dulu.');
 const [parts,stocks,materials,projects]=await Promise.all(['parts','stocks','materials','projects'].map(all)),mine=parts.filter(p=>p.projectId===projectId),skipped=[],drawings=[];
 const kerf=mmToUmNonNegative(Number($('#kerf').value||0)),trim=mmToUmNonNegative(Number($('#trim').value||0));let done=0;
 for(const key of new Set(mine.map(p=>`${p.materialId}|${p.widthUm?'2d':'1d'}`))){
  const [mid,kind]=key.split('|'),material=materials.find(m=>m.id===mid)?.name||'?',pool=stocks.filter(s=>s.materialId===mid&&s.quantity>0&&Boolean(s.widthUm)===(kind==='2d'));
  if(!pool.length){skipped.push(material);continue;}
  box.textContent=`Menghitung ${material}…`;
  const result=await work(kind==='1d'?'linear-1d':'panel-2d',{stocks:pool,parts:mine.filter(p=>p.materialId===mid&&Boolean(p.widthUm)===(kind==='2d')),roll:materials.find(m=>m.id===mid)?.shape==='roll',kerf:materials.find(m=>m.id===mid)?.kerfUm??kerf,trim:materials.find(m=>m.id===mid)?.trimUm??trim});
  if(!result.stock)throw new Error(`${material}: ${result.errors?.join('; ')||'gagal dihitung'}`);
  const project=projects.find(p=>p.id===projectId);
  await put('plans',{id:newId(),name:`${project.name} - ${material}`,kind,createdAt:new Date().toISOString(),projectId,projectName:project.name,materialName:material,stockName:pool.map(s=>s.name).join(', '),result});done++;
  drawings.push(`<section class="rab-drawing"><h3>${esc(material)} · ${kind==='1d'?'batang':'panel'}</h3>${kind==='1d'?linearHtml(result):layoutHtml(result)}</section>`);
 }
 await build();box.insertAdjacentHTML('beforeend',drawings.join(''));box.querySelector('.rab-doc').insertAdjacentHTML('afterbegin',`<p>${done} material dihitung dan disimpan.${skipped.length?' Tanpa stok: '+esc(skipped.join(', ')):''}</p>`);
});
function work(engine,input){return new Promise((resolve,reject)=>{const w=new Worker(new URL('../workers/optimizer.worker.js',import.meta.url),{type:'module'}),t=setTimeout(()=>{w.terminate();reject(new Error('Waktu optimasi habis.'));},20000);w.onmessage=e=>{clearTimeout(t);w.terminate();resolve(e.data);};w.onerror=e=>{clearTimeout(t);w.terminate();reject(new Error(e.message));};w.postMessage({requestId:newId(),engine,input});});}
