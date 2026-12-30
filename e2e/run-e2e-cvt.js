// Opt-in: CVT Tuning Lab di browser asli — isi lewat UI, foto, muat ulang, backup/restore, offline (SW asli). Data sintetis.
'use strict';
const path=require('path'),fs=require('fs'),os=require('os');
process.env.ROOT=path.join(__dirname,'..');
(async()=>{
const H=await require('./dana-proyek-browser/harness').start();const p=H.p;
const ready=async(pg)=>{await pg.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await pg.waitForTimeout(1500);};
const snap=(pg)=>pg.evaluate(()=>JSON.stringify(D.cvtLab||null));
const click=(pg,a,k)=>pg.click(`#cvtLab [data-a="${a}"]${k?`[data-k="${k}"]`:''}`);
p.on('dialog',d=>d.accept());
const res=[];const check=(n,ok)=>{res.push(ok);console.log((ok?'PASS ':'FAIL ')+n);};

await p.evaluate(()=>CvtLab.open());
await click(p,'seed');
await p.selectOption('#cv_gr','cvt_v_A');
await p.fill('#cv_gtan','8');await p.fill('#cv_gbeb','130');await p.fill('#cv_grpm','6000 6100 6050');await click(p,'uji');
check('uji terpandu: simpan dan hitung',(await p.textContent('#cvtLab')).includes('6050 rpm')&&await p.evaluate(()=>D.cvtLab.logs.length===1));
check('kondisi terisi otomatis',await p.inputValue('#cv_gbeb')==='130');
await p.evaluate(()=>{D.cvtLab.logs=[];save();CvtLab.out='';});
await p.evaluate(()=>{navigator.geolocation.watchPosition=ok=>{[0,0,10,30,50,70].forEach((v,i)=>setTimeout(()=>ok({timestamp:1000*i,coords:{speed:v/3.6,accuracy:5}}),50*i));return 1;};navigator.geolocation.clearWatch=()=>{};});
await click(p,'tab','gps');await p.fill('#cv_gtan','0');await p.fill('#cv_gbeb','130');await click(p,'gps');await p.waitForTimeout(800);
check('akselerasi GPS (simulasi) tersimpan',await p.evaluate(()=>D.cvtLab.logs.some(l=>l.jenis==='akselerasi GPS'&&Number(l.detik)>2)));
await p.evaluate(()=>{D.cvtLab.logs=[];save();});
await click(p,'tab','motors');
await p.fill('#cv_nama','Motor Uji');
const png=path.join(os.tmpdir(),'cvt.png');
fs.writeFileSync(png,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64'));
await p.setInputFiles('#cvtLab input[type=file]',png);
await p.waitForSelector('#cvtLab img[alt=foto]');
await click(p,'save');
check('foto tersimpan lewat UI',await p.evaluate(()=>D.cvtLab.motors.some(m=>m.nama==='Motor Uji'&&/^data:image\/jpeg/.test(m.foto))));
await click(p,'tab','recipes');await p.fill('#cv_nama','Racikan Uji');await p.check('#cv_komp input[value="cvt_v_r"]');await click(p,'save');
check('komponen dipilih lewat centang',await p.evaluate(()=>{const r=D.cvtLab.recipes.find(x=>x.nama==='Racikan Uji');return !!r&&r.komp.join()==='cvt_v_r';}));
await p.evaluate(()=>{D.vehicles=[{id:'uji',name:'Vario Keluarga',km:61234}];save();});
await click(p,'tab','components');await click(p,'katalog');await click(p,'katalog');
check('katalog tanpa duplikat nomor part',await p.evaluate(()=>{const n=D.cvtLab.components.map(c=>c.partNo).filter(Boolean);return n.includes('2213A-KWN-900')&&new Set(n).size===n.length;}));
await click(p,'tab','motors');await p.selectOption('#cv_vehicleId','uji');await click(p,'save');
check('motor tertaut tidak menyalin nama/km',await p.evaluate(()=>{const m=D.cvtLab.motors.find(x=>x.vehicleId==='uji');return !!m&&m.nama===''&&m.km===''&&CvtLab.calc.lihat(m).nama==='Vario Keluarga';}));
await click(p,'tab','banding');
for(const [i,k] of ['A','B','C'].entries())await p.selectOption('#cv_p'+i,'cvt_v_'+k);
await click(p,'banding');
check('banding 3 racikan',(await p.textContent('#cvtLab')).includes('90.00 g'));
await click(p,'tab','model');await p.selectOption('#cv_r','cvt_v_A');await click(p,'model');
check('tanpa road test: tidak ada rekomendasi',(await p.textContent('#cvtLab')).includes('INSUFFICIENT DATA'));
await p.waitForTimeout(1500);
const before=await snap(p);

await p.reload();await ready(p);
check('utuh setelah muat ulang',await snap(p)===before);

const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>{exportData();})]);
const file=path.join(os.tmpdir(),'kw-cvt.json');await dl.saveAs(file);
await p.evaluate(()=>{delete D.cvtLab;save();});await p.waitForTimeout(1500);
await p.evaluate(()=>{window.askConfirm=async()=>true;const i=document.createElement('input');i.type='file';i.id='_imp';i.onchange=importData;document.body.appendChild(i);});
await p.setInputFiles('#_imp',file);await p.waitForTimeout(5000);await p.reload();await ready(p);
check('utuh setelah ekspor lalu impor backup',await snap(p)===before);
check('tanpa error halaman',!H.errs.length);if(H.errs.length)console.log(H.errs.slice(0,3));

// Offline: konteks baru dengan service worker diizinkan.
const ctx=await p.context().browser().newContext({viewport:{width:390,height:844}});
const q=await ctx.newPage();const errs=[];q.on('pageerror',e=>errs.push(e.message.slice(0,200)));
await q.goto(H.base.replace('127.0.0.1','localhost'));await q.waitForFunction(()=>typeof D==='object');
await q.evaluate(()=>{localStorage.setItem('kw_v4',JSON.stringify(D));localStorage.setItem('kw_setup','1');});
await q.reload();await ready(q);
await q.evaluate(()=>navigator.serviceWorker.ready);await q.waitForTimeout(3000);
await q.reload();await ready(q);
await ctx.setOffline(true);H.srv.closeAllConnections();H.srv.close();
await q.reload().catch(e=>errs.push(e.message));
await ready(q);
await q.evaluate(()=>CvtLab.open());await click(q,'seed');await q.waitForTimeout(1500);
await q.reload();await ready(q);
check('offline: aplikasi terbuka, data CVT tersimpan',await q.evaluate(()=>D.cvtLab&&D.cvtLab.recipes.length===3)&&!errs.length);
if(errs.length)console.log(errs.slice(0,3));
process.exit(res.every(Boolean)?0:1);
})().catch((e)=>{console.log('ERROR',e.message.slice(0,600));process.exit(2);});
