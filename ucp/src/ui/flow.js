// Alur kerja per langkah: hanya mengatur tampilan. Data dan hitungan tidak disentuh.
const $=s=>document.querySelector(s);
const TABS=['data','potong','rab','sim'];
function show(tab,top=true){
  if(!TABS.includes(tab))tab='data';
  document.body.dataset.tabview=tab; // bukan data-view: nama itu dipakai tombol "Lihat" hasil
  for(const b of document.querySelectorAll('#tabs [data-go]'))b.setAttribute('aria-current',b.dataset.go===tab?'page':'false');
  try{sessionStorage.setItem('ucp-tab',tab);}catch{/* penyimpanan diblokir: mulai dari Data */}
  if(top)window.scrollTo(0,0);
}
document.addEventListener('ucp-tab',e=>show(e.detail,false));
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)show(b.dataset.go);});

// Panduan: langkah pertama yang belum terisi ditandai sebagai langkah berikutnya.
const STEPS=[['materials','Material','count-materials'],['stocks','Stok','count-stocks'],['parts','Part (potongan)','count-parts']];
function guide(){
  const counts=STEPS.map(s=>Number($('#'+s[2]).textContent.replace(/\D/g,''))||0),next=counts.indexOf(0);
  $('#guide-steps').innerHTML=STEPS.map(([store,label],i)=>`<li class="${counts[i]?'done':i===next?'next':''}"><button type="button" data-step="${store}"><b>${counts[i]?'✓':i+1}</b><span>${label}</span><small>${counts[i]?counts[i]+' data':'belum ada'}</small></button></li>`).join('');
  $('#guide-go').hidden=next!==-1;
}
$('#guide').addEventListener('click',e=>{
  if(e.target.closest('#guide-go'))return show('potong');
  const b=e.target.closest('[data-step]');if(!b)return;
  $(`#nav [data-store="${b.dataset.step}"]`).click();
  $('#records').closest('.workspace-panel').scrollIntoView({block:'start'});
});
const watch=new MutationObserver(guide);
for(const s of STEPS)watch.observe($('#'+s[2]),{childList:true,characterData:true,subtree:true});

function cutSummary(){$('#cut-summary').textContent=`mata potong ${$('#kerf').value||0} mm · trim ${$('#trim').value||0} mm · sisa min ${$('#min-remnant').value||0} mm`;}
$('#cut-settings').addEventListener('input',cutSummary);
let start='data';try{start=sessionStorage.getItem('ucp-tab')||start;}catch{/* lihat di atas */}
guide();cutSummary();show(start);
