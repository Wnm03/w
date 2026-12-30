import {all,put,putMany} from '../storage/db.js';
import {id as newId} from '../domain/models.js';
import {partsFromCsv,partsToCsv} from '../domain/csv.js';
const $=s=>document.querySelector(s),FIELDS=['kerf','trim','min-remnant'],DEFAULT={kerf:'3',trim:'0','min-remnant':'300'};
const read=key=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
const note=message=>document.dispatchEvent(new CustomEvent('ucp-note',{detail:message}));

// Input number menyimpan "100,5" sebagai 1005 di sebagian HP; pakai teks dan koma jadi titik.
export function decimalFields(root){
 for(const el of root.querySelectorAll('input[type=number]')){
  const step=el.getAttribute('step'),min=el.getAttribute('min'),max=el.getAttribute('max');
  el.type='text';el.inputMode=step==='1'?'numeric':'decimal';
  const check=()=>{const v=el.value.trim(),n=Number(v);el.setCustomValidity(v===''?'':!/^-?(\d+(\.\d*)?|\.\d+)$/.test(v)?'Isi dengan angka, contoh 100,5':min!==null&&n<Number(min)?`Nilai minimal ${min.replace('.',',')}`:max!==null&&n>Number(max)?`Nilai maksimal ${max.replace('.',',')}`:step==='1'&&!Number.isInteger(n)?'Harus bilangan bulat':'');};
  el.addEventListener('input',()=>{if(el.value.includes(',')){const at=el.selectionStart;el.value=el.value.replace(/,/g,'.');el.setSelectionRange(at,at);}check();});
  check();
 }
}
decimalFields(document);

// Kerf, trim, dan sisa minimum: tersimpan per proyek; "Semua part" memakai setelan perangkat.
async function loadCut(projectId){
 const project=projectId&&(await all('projects')).find(p=>p.id===projectId),saved=project?.cut||read('ucp-cut')||{};
 for(const f of FIELDS){const v=saved[f];$('#'+f).value=v!==undefined&&v!==''&&Number(v)>=0?v:DEFAULT[f];}
}
async function saveCut(){
 const cut=Object.fromEntries(FIELDS.map(f=>{const el=$('#'+f);if(el.value.trim()===''){el.value=DEFAULT[f];el.setCustomValidity('');}return [f,el.value];})),projectId=$('#project-select').value;
 if(!projectId){localStorage.setItem('ucp-cut',JSON.stringify(cut));return;}
 const project=(await all('projects')).find(p=>p.id===projectId);if(project)await put('projects',{...project,cut});
}
for(const f of FIELDS)$('#'+f).addEventListener('change',saveCut);
// Dua pilihan proyek disamakan agar angka di layar selalu milik proyek yang dihitung.
for(const [from,to] of [['#project-select','#rab-project'],['#rab-project','#project-select']])$(from).addEventListener('change',async()=>{
 const id=$(from).value;
 if(id&&$(to).value!==id){$(to).value=id;if(to==='#rab-project')$(to).dispatchEvent(new Event('change'));}
 await loadCut(id);
});
loadCut('');

$('#csv-export').onclick=async()=>{
 const [parts,materials,projects,variants]=await Promise.all(['parts','materials','projects','materialVariants'].map(all)),pid=$('#project-select').value;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([partsToCsv(pid?parts.filter(p=>p.projectId===pid):parts,{materials,projects,variants})],{type:'text/csv'}));a.download='ucp-daftar-potong.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('#csv-import').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  if(file.size>1024*1024)throw new Error('Ukuran CSV maksimal 1 MB');
  const [materials,projects,parts,variants]=await Promise.all(['materials','projects','parts','materialVariants'].map(all)),projectId=$('#project-select').value||null;
  const {add,skipped}=partsFromCsv(await file.text(),{materials,projects,parts,variants,projectId});
  const target=projects.find(p=>p.id===projectId)?.name||'tanpa proyek';
  if(!add.length){note(`Tidak ada part baru. ${skipped} sudah ada.`);return;}
  if(!confirm(`Tambahkan ${add.length} part? Baris tanpa kolom proyek masuk ke: ${target}.${skipped?` ${skipped} baris sama dilewati.`:''}`))return;
  await putMany({parts:add});note(`${add.length} part diimpor.`);document.dispatchEvent(new Event('ucp-refresh'));
 }catch(err){note(`Impor gagal: ${err.message}`);}finally{e.target.value='';}
};

// Salin proyek beserta daftar potongnya; job dan kunci sinkron KW tidak ikut.
export async function copyProject(row){
 const {kwKeys,rabScenarios,...rest}=row,copy={...rest,id:newId(),name:`${row.name} (salin)`,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 const parts=(await all('parts')).filter(p=>p.projectId===row.id).map(p=>({...p,id:newId(),projectId:copy.id}));
 await putMany({projects:[copy],parts});return parts.length;
}

// Pengingat: ada perubahan yang belum dibackup dan backup terakhir lebih dari 7 hari (atau belum pernah).
function remind(){
 const last=Number(localStorage.getItem('ucp-last-backup'))||0,due=localStorage.getItem('ucp-dirty')==='1'&&Date.now()-last>7*864e5;
 $('#backup-reminder').hidden=!due;
 $('#backup-age').textContent=last?`Backup terakhir ${Math.floor((Date.now()-last)/864e5)} hari lalu.`:'Data ini belum pernah dibackup.';
}
$('#backup-now').onclick=()=>$('#backup').click();
document.addEventListener('ucp-saved',remind);
remind();
