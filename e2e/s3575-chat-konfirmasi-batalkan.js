// Uji browser S3575: kartu konfirmasi chat AI + tombol Batalkan (S3572b) + edit_transaksi/delete_transaksi (S3573) + nama dikanonkan (S3574). Viewport 390x844.
// Jalankan: ROOT=<repo> BACKUP=<backup.json> node e2e/s3575-chat-konfirmasi-batalkan.js   (AI disimulasikan: callAIProviderOnce di-stub, tanpa jaringan)
const h=require('./dana-proyek-browser/harness');const fs=require('fs');
const BK=JSON.parse(fs.readFileSync(process.env.BACKUP,'utf8'));
const res=[];const ck=(n,ok,d)=>{res.push({n,ok:!!ok});console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,300):''));};
const blk=o=>'[[ACTION]]'+JSON.stringify(o)+'[[/ACTION]]';
(async()=>{
 const H=await h.start({width:390,height:844},true);const {p,errs}=H;const sleep=ms=>p.waitForTimeout(ms);
 const loaded=()=>p.evaluate(()=>(D.accounts||[]).some(a=>a.id==='acc_bri')&&(D.transactions||[]).length>1000);
 for(let i=0;i<3&&!(await loaded());i++){
  await p.evaluate(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
  await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1200);
 }
 ck('Backup termuat',await loaded());
 await p.evaluate(()=>{D.profile.apiKey='stub';D.profile.apiProvider='claude';window.__reply='';window.callAIProviderOnce=async()=>({ok:true,text:window.__reply});if(typeof showPage==='function')try{showPage('chat');}catch(e){void e;}});
 await sleep(600);
 const ask=async(reply,q)=>{await p.evaluate(({reply,q})=>{window.__reply=reply;document.getElementById('chatInput').value=q;return sendChat();},{reply,q});await sleep(900);};
 const uji=()=>p.evaluate(()=>(D.transactions||[]).filter(t=>/UJI-S3575/.test(t.note||'')).map(t=>({a:t.amount,acc:t.accountId,n:t.note})));
 const total=()=>p.evaluate(()=>(D.transactions||[]).length);
 const t0=await total();
 const card=()=>p.evaluate(()=>{const els=[...document.querySelectorAll('[id^="chatAction_"]')];const e=els[els.length-1];return e?{id:e.id,txt:e.innerText,undo:!!e.querySelector('[data-action="undoChatAction"]'),confirm:!!e.querySelector('[data-action="confirmChatAction"]')}:null;});
 const click=sel=>p.evaluate(s=>{const els=[...document.querySelectorAll('[id^="chatAction_"]')];const e=els[els.length-1];e.querySelector(s).click();},sel);
 // A. tambah (akun diketik 'cash' huruf kecil -> handler memetakan ke 'Cash')
 await ask('Oke ini usulannya.\n'+blk({type:'add_transaksi',data:{type:'expense',amount:12345,category:'Makan',accountName:'cash',note:'UJI-S3575 bakso',date:'2026-12-20'}}),'catat bakso 12345');
 let c=await card();
 ck('Kartu usulan muncul dengan tombol Konfirmasi',c&&c.confirm&&/akun cash/i.test(c.txt),c&&c.txt.slice(0,160));
 ck('Belum tersimpan sebelum konfirmasi',(await uji()).length===0);
 await click('[data-action="confirmChatAction"]');await sleep(900);
 c=await card();
 ck('Setelah konfirmasi: Tersimpan dari akun Cash + tombol Batalkan',c&&/Tersimpan/.test(c.txt)&&/dari Cash/.test(c.txt)&&c.undo,c&&c.txt.slice(0,120));
 ck('Transaksi tersimpan',(await uji()).length===1&&(await total())===t0+1);
 // B. edit lewat chat
 await ask(blk({type:'edit_transaksi',data:{matchNote:'UJI-S3575',amount:22222}}),'ubah jadi 22222');
 await click('[data-action="confirmChatAction"]');await sleep(900);
 let u=await uji();c=await card();
 ck('Edit: nominal berubah ke 22222 & kartu punya Batalkan',u.length===1&&u[0].a===22222&&c.undo,u);
 await click('[data-action="undoChatAction"]');await sleep(700);
 u=await uji();c=await card();
 ck('Batalkan edit: nominal kembali 12345, kartu Dibatalkan',u.length===1&&u[0].a===12345&&/Dibatalkan/.test(c.txt),[u,c.txt.slice(0,60)]);
 // C. hapus lewat chat lalu batalkan
 await ask(blk({type:'delete_transaksi',data:{matchNote:'UJI-S3575'}}),'hapus bakso tadi');
 await click('[data-action="confirmChatAction"]');await sleep(900);
 ck('Hapus: transaksi hilang',(await uji()).length===0&&(await total())===t0);
 await click('[data-action="undoChatAction"]');await sleep(700);
 ck('Batalkan hapus: transaksi kembali',(await uji()).length===1&&(await total())===t0+1);
 // D. Batalkan aksi pertama (tambah) ditolak karena bukan yang terbaru? -> aksi terbaru sudah dibatalkan; tambah kini terbaru: bisa dibatalkan
 // E. data berubah manual lalu batal ditolak
 await p.evaluate(()=>{const t=D.transactions.find(x=>/UJI-S3575/.test(x.note||''));t.amount=99999;});
 await ask(blk({type:'edit_transaksi',data:{matchNote:'UJI-S3575',amount:11111}}),'ubah lagi');
 await click('[data-action="confirmChatAction"]');await sleep(900);
 await p.evaluate(()=>{const t=D.transactions.find(x=>/UJI-S3575/.test(x.note||''));t.note+=' manual';});
 await click('[data-action="undoChatAction"]');await sleep(500);
 u=await uji();
 ck('Data diubah manual setelah aksi: Batalkan ditolak, perubahan manual aman',u.length===1&&u[0].a===11111&&/manual/.test(u[0].n),u);
 // F. akun asing: kartu muncul, tetapi konfirmasi gagal tanpa efek dan tanpa tombol Batalkan
 const tF=await total();
 await ask(blk({type:'add_transaksi',data:{type:'expense',amount:1000,category:'Makan',accountName:'zzzxxx',note:'UJI-S3575 asing'}}),'catat 1000');
 await click('[data-action="confirmChatAction"]');await sleep(900);
 c=await card();
 ck('Akun asing: gagal tanpa efek & tanpa Batalkan',(await total())===tF&&!c.undo&&/tidak dikenali/.test(c.txt),c&&c.txt.slice(0,140));
 // G. tiga usulan sekaligus -> Konfirmasi semua -> Batalkan semua (kembali persis)
 const tG=await total();const pG=await p.evaluate(()=>(D.piutang||[]).length);
 await ask('Rekap:\n'+blk({type:'add_transaksi',data:{type:'expense',amount:1111,category:'Makan',accountName:'Cash',note:'UJI-S3575 g1',date:'2026-12-20'}})+'\n'+blk({type:'add_transaksi',data:{type:'expense',amount:2222,category:'Makan',accountName:'Cash',note:'UJI-S3575 g2',date:'2026-12-20'}})+'\n'+blk({type:'add_piutang',data:{name:'UJI-S3575 Budi',amount:5000,date:'2026-12-20'}}),'catat tiga');
 await p.evaluate(()=>document.querySelector('[data-action="confirmAllChatActions"]').click());await sleep(1500);
 const gAfter=await p.evaluate(()=>({tx:(D.transactions||[]).length,pi:(D.piutang||[]).length,btn:!!document.querySelector('[data-action="undoAllChatActions"]')}));
 ck('Konfirmasi semua: 3 tersimpan + tombol "Batalkan semua"',gAfter.tx===tG+2&&gAfter.pi===pG+1&&gAfter.btn,gAfter);
 await p.evaluate(()=>document.querySelector('[data-action="undoAllChatActions"]').click());await sleep(1000);
 const gUndo=await p.evaluate(()=>({tx:(D.transactions||[]).length,pi:(D.piutang||[]).length,txt:(document.querySelector('[id^="chatActionAll_"]')||{}).innerText}));
 ck('Batalkan semua: data kembali persis & ringkasan diperbarui',gUndo.tx===tG&&gUndo.pi===pG&&/dibatalkan/.test(gUndo.txt||''),gUndo);
 const ow=await p.evaluate(()=>document.documentElement.scrollWidth);
 ck('Viewport 390 tanpa overflow horizontal',ow<=390,ow);
 const jsErr=errs.filter(e=>!/ERR_TUNNEL|ERR_NAME/.test(e));
 ck('Tanpa error JS (selain jaringan sandbox)',jsErr.length===0,jsErr);
 const bad=res.filter(r=>!r.ok);console.log('\nHASIL '+(res.length-bad.length)+'/'+res.length);if(bad.length)console.log('GAGAL:',bad.map(b=>b.n).join(' | '));
 await H.close();process.exit(bad.length?1:0);
})().catch(e=>{console.error('CRASH',e);process.exit(2);});
