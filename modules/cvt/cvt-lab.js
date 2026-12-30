/* CVT Tuning Lab (inti). Data: D.cvtLab -> ikut save/backup/restore. */
(function(){
'use strict';
const num=v=>{if(typeof v==='string')v=v.trim();if(v===''||v==null)return null;const n=Number(String(v).replace(',','.'));return Number.isFinite(n)?n:null;};
const G=9.80665, ST=['VERIFIED','REPORTED','ESTIMATED','UNKNOWN'];
const UNIT={mm:['p',1],cm:['p',10],m:['p',1000],in:['p',25.4],inch:['p',25.4],g:['b',1],gr:['b',1],kg:['b',1000],nm:['t',1],kgfm:['t',G]};
// SATU-SATUNYA definisi katalog KZR. Sumber: Parts Catalog Honda Vario Techno 125, 20 Jan 2013 (18KZRCI2).
const SUMBER='Katalog Honda Vario Techno 125, 20.01.2013';
const KZR=('22132-KWN-900|Piece set slide|16|1|1;22102-KZR-600|Face drive|16|2|1;22105-KWN-901|Boss drive face|16|3|1;22109-KZL-840|Ratchet starter|16|4|1;22110-KZR-600|Face comp movable drive|16|5|1;2213A-KWN-900|Roller set weight|16|6|1;22131-KWN-900|Ramp plate|16|7|1;'+
'22100-KWN-900|Outer comp clutch|17|1|1;22350-KVB-900|Plate comp drive|17|2|1;22361-KVB-900|Plate clutch side|17|3|1;22401-KGF-912|Spring clutch|17|4|3;22535-KWN-900|Weight set clutch|17|5|1;22804-148-000|Rubber clutch damper|17|6|3;23100-KZR-601|Belt drive|17|7|1;23205-KWN-640|Face set driven|17|8|1;23224-KZR-600|Face set movable driven|17|9|1;23225-KSY-900|Pin roller guide|17|10|3;23226-KVB-900|Roller guide|17|11|3;23233-KZR-600|Spring driven face|17|12|1;23237-KWN-900|Collar seal|17|13|1;23238-KZR-600|Collar spring|17|14|1').split(';').map(x=>{const [partNo,nama,blok,ref,qty]=x.split('|');return {id:'kat_'+partNo,nama,partNo,kategori:'E-'+blok+' no. '+ref,qty,merek:'Honda',tipe:'OEM',harga:'',specs:'',status:'REPORTED',sumber:SUMBER};})
.concat({id:'kat_22123-KWN-900',nama:'Roller set weight (jilid katalog lain)',partNo:'22123-KWN-900',kategori:'E-16',qty:'1',merek:'Honda',tipe:'OEM',harga:'',specs:'berat|18|g|REPORTED|hondacengkareng.com/produk/22123kwn900',status:'REPORTED',sumber:'Katalog Vario Techno 125 jilid 1; bukan dianggap sama dengan 2213A'});
// Satu catatan per nomor part; data milik pengguna tidak pernah ditimpa.
function pasangKatalog(d){
 const ada=new Set(d.components.map(c=>String(c.partNo||'').trim().toUpperCase()).filter(Boolean));
 const baru=KZR.filter(c=>!ada.has(c.partNo));d.components.push(...baru.map(c=>({...c})));
 // Contoh lama menyimpan per OEM KZR tanpa nomor part: satukan ke entri katalog.
 const lama=d.components.find(c=>c.id==='cvt_v_o'),kat=d.components.find(c=>c.partNo==='23233-KZR-600');
 if(lama&&kat&&!lama.partNo&&!lama.harga&&!lama.foto&&!lama.specs){
  const ganti=r=>{if(r&&Array.isArray(r.komp))r.komp=r.komp.map(i=>i==='cvt_v_o'?kat.id:i);};
  d.recipes.forEach(ganti);d.logs.forEach(l=>l.snapshot&&ganti(l.snapshot.r));d.components=d.components.filter(c=>c!==lama);
 }
 return baru.length;
}
// Nama dan km motor yang ditautkan dibaca dari data Kendaraan aplikasi, tidak disalin.
function lihat(m){
 const v=m&&m.vehicleId&&typeof D!=='undefined'&&(D.vehicles||[]).find(x=>x.id===m.vehicleId);
 if(!v)return m;
 return {...m,nama:v.name,km:typeof getVehicleKm==='function'?getVehicleKm(v.id):m.km};
}
const calc={
 katalog:KZR,pasangKatalog,lihat,
 convert(v,from,to){
  const a=UNIT[String(from).toLowerCase()],b=UNIT[String(to).toLowerCase()];
  if(from===to)return v;
  return a&&b&&a[0]===b[0]?v*a[1]/b[1]:null;
 },
 priceLog(old,harga,date){
  const log=((old&&old.hargaLog)||[]).slice(),h=num(harga),prev=old?num(old.harga):null;
  if(!log.length&&prev!==null&&prev!==h)log.push({tanggal:'',harga:prev});
  if(h!==null&&h!==(log.length?log[log.length-1].harga:null))log.push({tanggal:date,harga:h});
  return log;
 },
 list(items,q,sort){
  const s=String(q||'').toLowerCase();
  const name=x=>String(x.nama||((x.jenis||'')+' '+(x.tanggal||'')));
  const out=items.filter(x=>!s||Object.entries(x).some(([k,v])=>k!=='id'&&typeof v==='string'&&v.toLowerCase().includes(s)));
  if(sort==='nama')out.sort((a,b)=>name(a).localeCompare(name(b),'id'));
  if(sort==='baru')out.reverse();
  return out;
 },
 rollers(text){
  const w=String(text||'').trim().split(/[\s;]+/).filter(Boolean).map(num);
  if(!w.length||w.some(x=>x===null||x<=0))return null;
  const total=w.reduce((a,b)=>a+b,0),n=w.length;
  let x=0,y=0;w.forEach((m,i)=>{x+=m*Math.cos(2*Math.PI*i/n);y+=m*Math.sin(2*Math.PI*i/n);});
  return {n,total,avg:total/n,offset:n>1?Math.hypot(x,y)/total:1,weights:w};
 },
 // Kenapa: satu kali baca takometer tidak cukup; beberapa ulangan dirata-rata dan sebarannya ditampilkan.
 stat(text){
  const a=String(text==null?'':text).trim().split(/[\s;]+/).filter(Boolean).map(num);
  if(!a.length||a.some(x=>x===null||x<=0))return null;
  const n=a.length,mean=a.reduce((p,q)=>p+q,0)/n;
  return {n,mean,sd:n>1?Math.sqrt(a.reduce((p,q)=>p+(q-mean)**2,0)/(n-1)):null};
 },
 actualRatio(rpm,kmh,final,circ){
  return [rpm,kmh,final,circ].every(v=>v>0)?rpm*circ*60/1000/(kmh*final):null;
 },
 // Hanya tes dengan kondisi setara tes lengkap terakhir: kecepatan ±3 km/jam, tanjakan ±1%, beban ±10 kg.
 sebanding(data){
  const ok=data.filter(q=>q.kmh!==null&&q.tanjakan!==null&&q.beban!==null),ref=ok[ok.length-1];
  const out=ref?ok.filter(q=>Math.abs(q.kmh-ref.kmh)<=3&&Math.abs(q.tanjakan-ref.tanjakan)<=1&&Math.abs(q.beban-ref.beban)<=10):[];
  return {data:out,ref:ref||null,dibuang:data.length-out.length};
 },
 speed(rpm,cvt,final,circ){
  if(![rpm,cvt,final,circ].every(v=>v>0))return null;
  return rpm/(cvt*final)*circ*60/1000;
 },
 roadLoad(p){
  if(!(p.mass>0)||p.grade===null||![p.kmh,p.crr,p.cda,p.rho].every(v=>v!==null&&v>=0))return null;
  const v=p.kmh/3.6,t=Math.atan(p.grade/100);
  const force=p.mass*G*Math.sin(t)+p.crr*p.mass*G*Math.cos(t)+0.5*p.rho*p.cda*v*v+p.mass*(p.accel||0);
  const wheel=force*v;
  return {force,wheel,engine:p.eff>0&&p.eff<=1&&wheel>0?wheel/p.eff:null};
 },
 specs(text){
  return String(text||'').split('\n').filter(l=>l.trim()).map(l=>{
   const [nama,nilai,satuan,status,sumber,tanggal]=l.split('|').map(s=>(s||'').trim());
   let s=ST.includes((status||'').toUpperCase())?status.toUpperCase():'UNKNOWN';
   if(s==='VERIFIED'&&!sumber)s='REPORTED';
   return {nama:nama.toLowerCase(),nilai:num(nilai),satuan:satuan||'',status:s,sumber:sumber||'',tanggal:tanggal||''};
  });
 },
 compat(a,b,tol){
  const A=calc.specs(a),B=calc.specs(b),names=[...new Set([...A,...B].map(s=>s.nama))];
  const rows=names.map(n=>{
   const x=A.find(s=>s.nama===n),y=B.find(s=>s.nama===n);
   const yv=x&&y&&x.nilai!==null&&y.nilai!==null?calc.convert(y.nilai,y.satuan,x.satuan):null;
   if(yv===null)return {n,hasil:'BELUM DIKETAHUI',x,y};
   const d=Math.abs(x.nilai-yv);
   return {n,x,y,d,hasil:d<=(tol||0)+1e-9?'SESUAI':'TIDAK SESUAI'};
  });
  let status='CONDITIONAL';
  if(rows.some(r=>r.hasil==='TIDAK SESUAI'))status='INCOMPATIBLE';
  else if(rows.length&&rows.every(r=>r.hasil==='SESUAI'&&r.x.status==='VERIFIED'&&r.y.status==='VERIFIED'))status='DIMENSION VERIFIED';
  return {status,rows};
 },
 cost(recipe,comps){
  const miss=[];let t=num(recipe.jasa)||0;
  (recipe.komp||[]).forEach(id=>{const c=comps.find(k=>k.id===id),h=c&&num(c.harga);if(h===null||h===undefined)miss.push(id);else t+=h*(num(c.qty)||1);});
  return {total:t,tanpaHarga:miss.length};
 },
 ratioCheck(r,min,max){
  if(!(r>0))return 'Rasio belum diisi.';
  if((min>0&&r<min)||(max>0&&r>max))return 'PERINGATAN: rasio di luar rentang min/maks motor.';
  return '';
 },
 compare(ids,d){
  return ids.map(id=>d.recipes.find(r=>r.id===id)).filter(Boolean).map(r=>{
   const w=calc.rollers(r.rollers),c=calc.cost(r,d.components),m=d.motors.find(x=>x.id===r.motorId);
   const tes=d.logs.filter(l=>l.recipeId===r.id&&(calc.stat(l.rpm)||num(l.kmh)!==null)).sort((a,b)=>String(b.tanggal).localeCompare(String(a.tanggal)));
   const kurang=[];
   if(!w)kurang.push('berat roller');if(!m||num(m.final)===null)kurang.push('rasio final');if(!m||num(m.keliling)===null)kurang.push('keliling roda');if(c.tanpaHarga)kurang.push('harga komponen');if(!tes.length)kurang.push('road test');
   const komp=d.components.filter(k=>(r.komp||[]).includes(k.id));
   return {r,w,c,komp,tes:tes[0]||null,kurang};
  });
 },
 // Kenapa: model ideal (tanpa slip) - CVT menahan RPM kerja selagi rasio bergeser rmax -> rmin.
 behavior(rpm,rmin,rmax,final,circ,kmh){
  if(![rpm,rmin,rmax,final,circ,kmh].every(v=>v>0)||rmin>rmax)return null;
  const low=calc.speed(rpm,rmax,final,circ),high=calc.speed(rpm,rmin,final,circ);
  if(kmh<low)return {fase:'rasio awal',ratio:rmax,rpm:rpm*kmh/low,low,high};
  if(kmh>high)return {fase:'rasio akhir',ratio:rmin,rpm:rpm*kmh/high,low,high};
  return {fase:'pergeseran',ratio:rpm*final===0?null:rpm*circ*60/1000/(kmh*final),rpm,low,high};
 },
 // Kenapa: pakai snapshot saat tes agar edit racikan tidak mengubah riwayat; hanya berat roller yang boleh beda.
 samples(recipe,logs){
  const key=r=>[r.motorId,...(r.komp||[]).slice().sort()].join('|');
  return logs.map(l=>{const r=(l.snapshot&&l.snapshot.r)||null,w=r&&calc.rollers(r.rollers),t=calc.stat(l.rpm),rpm=t&&t.mean;
   return w&&rpm>0&&key(r)===key(recipe)?{g:w.avg,rpm,kmh:num(l.kmh),tanjakan:num(l.tanjakan),beban:num(l.beban)}:null;}).filter(Boolean);
 },
 recommend(samples,target){
  const n=samples.length,gs=[...new Set(samples.map(q=>q.g))];
  if(gs.length<2)return {status:'INSUFFICIENT DATA',alasan:'Perlu road test ber-RPM pada minimal 2 berat roller, komponen lain sama.'};
  const mg=samples.reduce((a,q)=>a+q.g,0)/n,mr=samples.reduce((a,q)=>a+q.rpm,0)/n;
  const b=samples.reduce((a,q)=>a+(q.g-mg)*(q.rpm-mr),0)/samples.reduce((a,q)=>a+(q.g-mg)**2,0);
  if(!(b<0))return {status:'INCONCLUSIVE',alasan:'Data tidak menunjukkan RPM turun saat roller diperberat. Ulangi tes di rute yang sama.'};
  if(!(target>0))return {status:'INSUFFICIENT DATA',alasan:'Isi target RPM.'};
  const g=mg+(target-mr)/b;
  if(g<Math.min(...gs)||g>Math.max(...gs))return {status:'DI LUAR DATA',alasan:'Target di luar rentang RPM yang pernah diukur; tidak diekstrapolasi.'};
  const sxx=samples.reduce((a,q)=>a+(q.g-mg)**2,0);
  const se=n>2?Math.sqrt(samples.reduce((a,q)=>a+(q.rpm-mr-b*(q.g-mg))**2,0)/(n-2))/Math.abs(b)*Math.sqrt(1/n+(g-mg)**2/sxx):null;
  return {status:'ESTIMATED',g,n,se,alasan:'Garis lurus dari data Anda; uji ulang sebelum dipakai.'};
 },
 // Kenapa: pengguna cukup tahu satu tindakan berikutnya, bukan membaca status model.
 langkah(data,target,rec){
  const berat=new Set(data.map(q=>q.g)).size;
  if(rec.status==='PERIKSA DULU')return 'Periksa kopling, belt, dan pulley, lalu isi tanggalnya di Garage.';
  if(!data.length)return 'Lengkapi satu tes: RPM, km/jam, tanjakan, dan beban.';
  if(berat<2)return 'Salin racikan ini, ubah roller 1 g, lalu uji pada kondisi yang sama.';
  if(!(target>0))return 'Isi target RPM.';
  if(rec.status==='INCONCLUSIVE')return 'Hasil bertentangan. Ulangi tes kedua racikan di rute yang sama.';
  if(rec.status==='DI LUAR DATA'){const hi=Math.max(...data.map(q=>q.rpm));return 'Coba roller 1 g lebih '+(target>hi?'ringan':'berat')+', lalu uji lagi.';}
  if(data.length<3)return 'Tambah satu tes lagi agar ketidakpastian bisa dihitung.';
  return 'Pasang roller terdekat dari hasil, lalu uji ulang untuk memastikan.';
 },
 // Waktu dari mulai bergerak (>=3 km/jam) sampai target, diinterpolasi antar titik GPS (+-1 detik).
 akselerasi(titik,target){
  let mulai=null,max=0,diam=false;
  for(let i=1;i<titik.length;i++){
   const a=titik[i-1],b=titik[i],x=(v)=>a.t+(v-a.v)/(b.v-a.v)*(b.t-a.t);
   if(a.v<3){diam=true;mulai=null;}
   if(diam&&mulai===null&&a.v<3&&b.v>=3)mulai=x(3);
   if(mulai!==null&&b.t-a.t>2500)return {status:'SINYAL PUTUS'};
   if(mulai!==null)max=Math.max(max,b.v);
   if(mulai!==null&&b.v>=target)return {status:'OK',detik:(x(target)-mulai)/1000,max};
  }
  return {status:'BELUM SAMPAI'};
 },
 // Beda dianggap nyata hanya bila >=3 tes per racikan dan melebihi sebaran (~2 galat baku) serta ambang alat.
 selisih(a,b,ambang){
  const st=l=>{const n=l.length,m=l.reduce((p,q)=>p+q,0)/n;return {n,m,v:n>1?l.reduce((p,q)=>p+(q-m)**2,0)/(n-1):0};};
  if(!a.length||!b.length)return null;
  const A=st(a),B=st(b),d=B.m-A.m;
  const hasil=A.n<3||B.n<3?'BELUM CUKUP TES':Math.abs(d)>Math.max(ambang,2*Math.sqrt(A.v/A.n+B.v/B.n))?'BEDA NYATA':'MASIH DALAM SEBARAN';
  return {a:A.m,b:B.m,na:A.n,nb:B.n,d,hasil};
 },
 // Hanya tes pada kondisi setara dengan tes terakhir racikan pertama.
 bandingUji(idA,idB,logs){
  const ambil=(id,f)=>logs.filter(l=>l.recipeId===id&&f(l)!==null&&num(l.beban)!==null&&num(l.tanjakan)!==null);
  const out=[];
  [['Waktu akselerasi (detik)',l=>num(l.detik),l=>num(l.target),1],['RPM',l=>{const q=calc.stat(l.rpm);return q&&q.mean;},l=>num(l.kmh),100]].forEach(([nama,f,kunci,ambang])=>{
   const A=ambil(idA,f),ref=A[A.length-1];if(!ref||kunci(ref)===null)return;
   const sama=l=>kunci(l)!==null&&Math.abs(kunci(l)-kunci(ref))<=3&&Math.abs(num(l.beban)-num(ref.beban))<=10&&Math.abs(num(l.tanjakan)-num(ref.tanjakan))<=1;
   const r=calc.selisih(A.filter(sama).map(f),ambil(idB,f).filter(sama).map(f),ambang);if(r)out.push({nama,...r});
  });
  return out;
 },
 advice(row,gredek){
  const out=[];
  if(!row.tes)out.push('Ukur dulu konfigurasi ini (RPM dan km/jam di tanjakan yang sama) sebagai acuan.');
  if(/tanjak|bonceng|akselerasi|beban/i.test(row.r.tujuan||''))out.push('HIPOTESIS: roller sedikit lebih ringan cenderung menaikkan RPM kerja. Ubah satu variabel saja, lalu uji di rute yang sama.');
  if(gredek)out.push('Gredek diperiksa terpisah: kampas, rumah kopling, pegas kopling, damper, pulley belakang, permukaan gesek, belt.');
  return out;
 }
};

const E={
 motors:['Garage',[['vehicleId','Kendaraan di aplikasi (nama & km ikut dari sana)','vehicles'],['nama','Nama (bila tidak ditautkan)'],['model','Merek/model/tahun'],['mesin','Kode & kapasitas mesin'],['final','Rasio final'],['rmin','Rasio CVT min'],['rmax','Rasio CVT maks'],['keliling','Keliling roda (m)'],['cekCvt','Terakhir periksa kopling/belt/pulley','date'],['massa','Berat motor (kg)'],['km','Kilometer'],['catatan','Kondisi/catatan','area']]],
 components:['Komponen',[['nama','Nama'],['kategori','Kategori'],['tipe','OEM/aftermarket'],['merek','Merek'],['partNo','Part number'],['status','Status (REPORTED / VERIFIED)'],['sumber','Sumber / bukti'],['harga','Harga satuan (Rp)'],['qty','Jumlah'],['specs','Spesifikasi per baris: nama|nilai|satuan|status|sumber|tanggal','area']]],
 recipes:['Racikan',[['nama','Nama'],['motorId','Motor','motors'],['tujuan','Tujuan'],['rollers','Berat tiap roller (g), urut melingkar, pisah spasi'],['komp','Komponen','multi'],['jasa','Jasa + biaya lain (Rp)'],['catatan','Catatan','area']]],
 logs:['Riwayat',[['jenis','Jenis (road test/servis/gejala)'],['tanggal','Tanggal','date'],['recipeId','Racikan','recipes'],['km','Kilometer'],['rpm','RPM terukur (beberapa ulangan: pisah spasi)'],['kmh','Km/jam saat ukur RPM'],['tanjakan','Tanjakan saat ukur (%)'],['beban','Beban orang + barang (kg)'],['catatan','Hasil/gejala','area'],['nextKm','Servis berikut (km)'],['nextDate','Servis berikut (tanggal)','date']]]
};
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const db=()=>{const d=D.cvtLab||(D.cvtLab={v:1});[...Object.keys(E),'sims'].forEach(k=>{if(!Array.isArray(d[k]))d[k]=[];});return d;};
const opts=(list,sel)=>list.map(o=>`<option value="${esc(o.id)}"${[].concat(sel).includes(o.id)?' selected':''}>${esc(o.nama||o.tanggal)}</option>`).join('');
const DESIMAL=['gkmh','gtan','gbeb','gtar','kmh','target','wrpm'];
const inp=(id,label,val,type)=>`<label style="display:block;margin:8px 0">${esc(label)}<br>${type==='area'?`<textarea id="cv_${id}" rows="4" style="width:100%">${esc(val)}</textarea>`:`<input id="cv_${id}"${DESIMAL.includes(id)?' inputmode="decimal"':''} type="${type||'text'}" value="${esc(val)}" style="width:100%">`}</label>`;
const sel=(id,label,list,val,multi)=>`<label style="display:block;margin:8px 0">${label}<br><select id="cv_${id}"${multi?' multiple':''} style="width:100%">${multi?'':'<option value="">-</option>'}${opts(list,val)}</select></label>`;
const centang=(id,label,list,pilih)=>`<fieldset id="cv_${id}" data-multi="1"><legend>${esc(label)}</legend>${list.map(o=>`<label class="cek"><input type="checkbox" value="${esc(o.id)}"${[].concat(pilih).includes(o.id)?' checked':''}> ${esc(o.nama)}</label>`).join('')||'<small>Belum ada komponen. Tambahkan di tab Komponen.</small>'}</fieldset>`;
const val=id=>{const e=document.getElementById('cv_'+id);return e.dataset&&e.dataset.multi?[...e.querySelectorAll('input:checked')].map(o=>o.value):e.value.trim();};
const ring=w=>w?`<svg width="90" height="90" viewBox="0 0 90 90">${w.weights.map((g,i)=>{const a=2*Math.PI*i/w.n-Math.PI/2,x=45+30*Math.cos(a),y=45+30*Math.sin(a);return `<circle cx="${x}" cy="${y}" r="12" fill="none" stroke="currentColor"/><text x="${x}" y="${y+4}" font-size="10" text-anchor="middle" fill="currentColor">${g}</text>`;}).join('')}</svg>`:'';
function seed(d){
 if(d.motors.some(m=>m.id==='cvt_vario'))return;
 pasangKatalog(d);
 const spec=n=>({id:'cvt_v_'+n[0],nama:n[1],kategori:n[2],partNo:n[3],specs:n[4],tipe:'',merek:n[5],harga:'',qty:n[6]});
 d.motors.push({id:'cvt_vario',nama:'Vario 125 KZR Helm-In 2012 (contoh)',model:'Honda 2012',km:'60000',catatan:'REPORTED: km >60.000, pengendara ±40 kg, total boncengan ±130 kg, rute Magelang-Sukorejo-Pekalongan, berat di tanjakan 40-60 km/jam, gredek awal jalan.'});
 d.components.push(...[['r','Roller eSP','Roller','2212A-K36-T00','','','6'],['b','Belt Michelin khusus KZR','V-belt','','','Michelin','1'],['s','Contra spring terpasang (eSP standar)','Contra spring','','','','1']].map(spec));
 [['A','s','16','Konfigurasi berjalan'],['B','o','16','Pembanding pegas OEM'],['C','o','15','Eksperimen']].forEach(([k,sp,g,t])=>d.recipes.push({id:'cvt_v_'+k,nama:k+' - '+t,motorId:'cvt_vario',tujuan:'Tanjakan boncengan',rollers:Array(6).fill(g).join(' '),komp:['cvt_v_r','cvt_v_b',sp==='o'?d.components.find(c=>c.partNo==='23233-KZR-600').id:'cvt_v_'+sp],jasa:'',catatan:'Berat roller belum dikonfirmasi timbang (REPORTED).'}));
}
const chart=(cap,series)=>{
 const pts=series.flatMap(q=>q.pts);if(!pts.length)return '';
 const X=Math.max(...pts.map(p=>p[0]))||1,Y=Math.max(...pts.map(p=>p[1]))||1;
 return `<p>${cap} (maks ${Math.round(Y)})<br><svg viewBox="0 0 300 140" style="width:100%;max-width:480px"><path d="M20 5V120H295" fill="none" stroke="currentColor"/>${series.map((q,i)=>`<polyline fill="none" stroke="currentColor" stroke-width="2"${i?' stroke-dasharray="5 3"':''} points="${q.pts.map(p=>`${20+p[0]/X*275},${120-Math.max(0,p[1])/Y*115}`).join(' ')}"/>`).join('')}<text x="20" y="135" font-size="10" fill="currentColor">0</text><text x="295" y="135" font-size="10" text-anchor="end" fill="currentColor">${Math.round(X)}</text></svg><br><small>${series.map((q,i)=>(i?'putus-putus: ':'garis: ')+q.n).join(', ')}</small></p>`;
};
const bars=(judul,rows,get,unit)=>{
 const data=rows.map(x=>[x.r.nama,get(x)]),max=Math.max(0,...data.map(q=>q[1]||0));
 return max?`<h4>${judul}</h4>`+data.map(([n,v])=>`<div style="margin:6px 0"><small>${esc(n)}: ${v===null?'belum lengkap':v.toLocaleString('id-ID')+' '+unit}</small><div style="height:8px;background:currentColor;width:${v===null?0:v/max*100}%"></div></div>`).join(''):''; // lint-ok-no-escape: judul konstanta dari kode
};
const photo=f=>/^data:image\//.test(f||'')?`<img src="${esc(f)}" alt="foto" style="max-width:160px;display:block"><button data-a="nofoto">Hapus foto</button>`:'';
const fmt=(v,d=2)=>v===null||v===undefined?'INSUFFICIENT DATA':v.toFixed(d);

const CvtLab={
 tab:'uji',pilih:'',edit:null,foto:null,out:'',calc,
 open(){let el=document.getElementById('cvtLab');if(!el){el=document.createElement('div');el.id='cvtLab';el.style.cssText='position:fixed;inset:0;z-index:9000;overflow:auto;padding:16px;background:var(--bg,#111);color:var(--text,#eee)';document.body.appendChild(el);el.addEventListener('click',CvtLab.click);el.addEventListener('change',CvtLab.pickFoto);}el.hidden=false;CvtLab.render();},
 render(){
  const d=db(),t=CvtLab.tab;
  const tabs=[['uji','Uji Terpandu'],['gps','Akselerasi GPS'],['dash','Dashboard'],...Object.keys(E).map(k=>[k,E[k][0]]),['banding','Banding'],['cek','Cocok?'],['sim','Simulator'],['model','Model CVT']];
  let h=`<button data-a="close">✕ Tutup</button><h2>CVT Tuning Lab</h2><div class="tabs">${tabs.map(([k,l])=>`<button data-a="tab" data-k="${k}"${k===t?' aria-current="true" style="font-weight:700"':''}>${l}</button>`).join(' ')}</div>`;
  h='<style>#cvtLab button,#cvtLab input,#cvtLab select{min-height:44px;font-size:16px;border-radius:10px;padding:6px 12px;margin:2px 0}#cvtLab .tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px}#cvtLab .tabs button{flex:none}#cvtLab [aria-current],#cvtLab [data-a=uji],#cvtLab [data-a=save]{background:#1d4ed8;color:#fff;border-color:#1d4ed8}#cvtLab [data-a=uji],#cvtLab [data-a=save]{width:100%;font-weight:700;margin-top:8px}#cvtLab fieldset{border:0;padding:0;margin:8px 0}#cvtLab .cek{display:flex;align-items:center;gap:10px;min-height:44px}#cvtLab .cek input{width:22px;height:22px;min-height:0;margin:0;flex:none}#cvtLab .besar{font-size:28px;font-weight:700;margin:8px 0}</style>'+h;
  if(t==='uji'){
   if(!d.recipes.length)h+='<p>Belum ada racikan. Buat di tab Garage dan Racikan, atau mulai dari contoh.</p><button data-a="seed">Muat contoh Vario 125</button>';
   else{
    const r=d.recipes.find(x=>x.id===CvtLab.pilih)||d.recipes[0],ids=d.recipes.filter(x=>x.motorId===r.motorId).map(x=>x.id);
    const last=d.logs.filter(l=>ids.includes(l.recipeId)&&num(l.beban)!==null).pop()||{};
    h+=sel('gr','1. Racikan yang terpasang',d.recipes,r.id)+'<p><b>2. Kondisi uji</b> (disalin dari tes terakhir)</p>'+inp('gkmh','Km/jam saat baca RPM',last.kmh||'40')+inp('gtan','Tanjakan (%)',last.tanjakan||'')+inp('gbeb','Beban orang + barang (kg)',last.beban||'')+inp('grpm','3. RPM terbaca, pisah spasi (mis. 6000 6100 6050)','')+inp('gtar','Target RPM',r.target||'')+'<button data-a="uji">Simpan & hitung</button>'+CvtLab.out;
   }
  }else if(t==='gps'){
   const r=d.recipes.find(x=>x.id===CvtLab.pilih)||d.recipes[0],last=d.logs.filter(l=>num(l.beban)!==null).pop()||{};
   h+=!r?'<p>Buat atau muat racikan dulu.</p>':sel('gr','Racikan yang terpasang',d.recipes,r.id)+inp('gtar','Kecepatan target (km/jam)','60')+inp('gtan','Tanjakan (%)',last.tanjakan||'')+inp('gbeb','Beban orang + barang (kg)',last.beban||'')+'<p><b>Utamakan keselamatan:</b> tekan Mulai saat berhenti, simpan HP, lalu jalan. Jangan melihat layar saat berkendara. Uji di jalan sepi dan patuhi batas kecepatan.</p><button data-a="gps">Mulai (saat berhenti)</button><button data-a="stop">Batal</button><p id="cv_status" class="besar"></p>';
  }else if(t==='dash'){
   const today=new Date().toISOString().slice(0,10);
   const due=d.logs.filter(l=>(l.nextDate&&l.nextDate<=today)||(num(l.nextKm)!==null&&d.motors.some(m=>num(lihat(m).km)>=num(l.nextKm)&&d.recipes.some(r=>r.id===l.recipeId&&r.motorId===m.id))));
   h+=`<p>Motor ${d.motors.length} · Komponen ${d.components.length} · Racikan ${d.recipes.length} · Riwayat ${d.logs.length} · Servis jatuh tempo ${due.length}</p><button data-a="seed">Muat contoh Vario 125</button>`;
  }else if(E[t]){
   const item=d[t].find(x=>x.id===CvtLab.edit)||{};
   h+=`<h3>${CvtLab.edit?'Ubah':'Tambah'} ${E[t][0]}</h3>`+E[t][1].map(([k,l,ty])=>ty==='multi'?centang(k,l,d.components,item[k]||[]):ty==='vehicles'?sel(k,l,(D.vehicles||[]).map(v=>({id:v.id,nama:v.name})),item[k]):d[ty]?sel(k,l,ty==='motors'?d.motors.map(lihat):d[ty],item[k]):inp(k,l,item[k],ty)).join('')+((t==='motors'||t==='components')?`<label style="display:block;margin:8px 0">Foto<br><input type="file" accept="image/*" data-foto="1"></label>${photo(CvtLab.foto===null?item.foto:CvtLab.foto)}`:'')+'<button data-a="save">Simpan</button><hr>';
   if(t==='components')h+='<button data-a="katalog">Muat katalog Vario 125 KZR</button><p><small>Berat roller dan ukuran fisik tetap perlu ditimbang dan diukur.</small></p>';
   h+=inp('q','Cari',CvtLab.q||'')+sel('sort','Urutkan',[{id:'nama',nama:'Nama A-Z'},{id:'baru',nama:'Terbaru dulu'}],CvtLab.sort)+'<button data-a="filter">Terapkan</button>';
   h+=calc.list(t==='motors'?d[t].map(lihat):d[t],CvtLab.q,CvtLab.sort).map(x=>{
    let info='';
    if(t==='recipes'){const r=calc.rollers(x.rollers),c=calc.cost(x,d.components);info=(r?`${r.n} roller, total ${fmt(r.total)} g, rata ${fmt(r.avg)} g, offset massa ${fmt(r.offset*100)}%`:'Roller belum valid')+` · Biaya Rp${c.total.toLocaleString('id-ID')}${c.tanpaHarga?` (${c.tanpaHarga} tanpa harga)`:''}`;}
    if(t==='components')info=(x.partNo?x.partNo+' · '+(x.status||'UNKNOWN')+' · ':'')+calc.specs(x.specs).map(s=>`${s.nama} ${s.nilai??'?'}${s.satuan} [${s.status}]`).join(', ')+((x.hargaLog||[]).length>1?` · Riwayat harga: ${x.hargaLog.map(p=>`${p.tanggal||'awal'} Rp${p.harga.toLocaleString('id-ID')}`).join(' → ')}`:'');
    return `<p><b>${esc(x.nama||x.jenis+' '+x.tanggal)}</b><br>${photo(x.foto).replace(/<button.*/,'')}${t==='recipes'?ring(calc.rollers(x.rollers)):''}<small>${esc(info||x.catatan||'')}</small><br><button data-a="edit" data-k="${esc(x.id)}">Ubah</button> <button data-a="del" data-k="${esc(x.id)}">Hapus</button>${t==='recipes'?` <button data-a="salin" data-k="${esc(x.id)}">Salin</button>`:''}</p>`;
   }).join('')||`<p>${d[t].length?'Tidak ada yang cocok.':'Belum ada data.'}</p>`;
  }else if(t==='banding'){
   const pick=CvtLab.pick||[];
   h+=[0,1,2].map(i=>sel('p'+i,'Racikan '+(i+1),d.recipes,pick[i])).join('')+'<button data-a="banding">Bandingkan</button>';
   if(pick[0]&&pick[1]){const u=calc.bandingUji(pick[0],pick[1],d.logs);h+='<h3>Sebelum (1) vs sesudah (2)</h3>'+(u.map(x=>`<p><b>${esc(x.nama)}</b>: ${fmt(x.a,1)} → ${fmt(x.b,1)} (${x.d>0?'+':''}${fmt(x.d,1)}), ${x.na} vs ${x.nb} tes. <b>${esc(x.hasil)}</b></p>`).join('')||'<p>Belum ada tes dengan kondisi setara.</p>');}
   const rows=calc.compare(pick,d),gredek=/gredek/i.test(JSON.stringify([d.logs,d.motors.filter(m=>rows.some(x=>x.r.motorId===m.id))]));
   h+=bars('Total berat roller',rows,x=>x.w?x.w.total:null,'g')+bars('Biaya (Rp)',rows,x=>x.c.tanpaHarga?null:x.c.total,'')+bars('Km/jam terukur',rows,x=>x.tes?num(x.tes.kmh):null,'km/jam');
   h+=rows.map(x=>`<h3>${esc(x.r.nama)}</h3>${ring(x.w)}<p>Roller: ${x.w?`${fmt(x.w.total)} g (rata ${fmt(x.w.avg)})`:'belum valid'}<br>Komponen: ${esc(x.komp.map(k=>k.nama).join(', ')||'-')}<br>Biaya: Rp${x.c.total.toLocaleString('id-ID')}${x.c.tanpaHarga?' (belum lengkap)':''}<br>Road test terakhir: ${x.tes?esc(`${x.tes.rpm||'?'} rpm, ${x.tes.kmh||'?'} km/jam (MEASURED)`):'belum ada'}<br>Data kurang: ${x.kurang.join(', ')||'-'}</p><ul>${calc.advice(x,gredek).map(a=>`<li>${a}</li>`).join('')}</ul>`).join('');
  }else if(t==='cek'){
   h+=sel('a','Komponen / referensi A',d.components)+sel('b','Komponen B',d.components)+inp('tol','Toleransi (satuan sama)','0')+'<button data-a="cek">Periksa</button>'+CvtLab.out;
  }else if(t==='model'){
   h+=sel('r','Racikan',d.recipes)+inp('wrpm','RPM kerja (kosong = median road test)','')+inp('kmh','Kecepatan (km/jam)','')+inp('target','Target RPM kerja','')+'<button data-a="model">Hitung</button>'+CvtLab.out;
  }else{
   h+=sel('m','Motor',d.motors.map(lihat))+inp('rpm','RPM mesin','')+inp('ratio','Rasio CVT (estimasi)','')+inp('mass','Massa total (kg)','')+inp('grade','Tanjakan (%)','')+inp('kmh','Kecepatan (km/jam)','')+inp('crr','Crr','')+inp('cda','Cd × A (m²)','')+inp('rho','Kepadatan udara (kg/m³)','')+inp('eff','Efisiensi (0–1)','')+'<button data-a="sim">Hitung</button>'+CvtLab.out+'<h3>Hasil tersimpan</h3>'+(d.sims.slice().reverse().map(x=>`<p>${esc(String(x.tanggal||"").slice(0,10))} · ${esc(x.motor.nama||'-')} · ${esc(x.label)} · ${fmt(x.hasil.kmh,1)} km/jam · ${fmt(x.hasil.beban?x.hasil.beban.force:null,0)} N</p>`).join('')||'<p>Belum ada.</p>');
  }
  const el=document.getElementById('cvtLab');el.innerHTML=h;
  // Kenapa: tab baru dibaca dari atas, dan tab aktif tetap terlihat di baris yang bisa digeser.
  if(CvtLab.shown!==t){CvtLab.shown=t;el.scrollTop=0;}
  const on=el.querySelector&&el.querySelector('.tabs [aria-current]');if(on)on.parentNode.scrollLeft=on.offsetLeft-on.parentNode.offsetLeft-40;
 },
 // Kenapa: foto diperkecil agar data dan file backup tidak membengkak.
 pickFoto(ev){
  if(ev.target.id==='cv_gr'){CvtLab.pilih=ev.target.value;CvtLab.out='';CvtLab.render();return;}
  const f=ev.target.dataset&&ev.target.dataset.foto&&ev.target.files[0];if(!f)return;
  const img=new Image(),url=URL.createObjectURL(f);
  img.onload=()=>{const k=Math.min(1,800/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);CvtLab.foto=c.toDataURL('image/jpeg',0.75);URL.revokeObjectURL(url);ev.target.insertAdjacentHTML('afterend',photo(CvtLab.foto));};
  img.onerror=()=>{URL.revokeObjectURL(url);alert('Foto tidak bisa dibaca.');};
  img.src=url;
 },
 stopGps(){if(CvtLab.watch!==null){navigator.geolocation.clearWatch(CvtLab.watch);CvtLab.watch=null;clearTimeout(CvtLab.timer);}},
 watch:null,
 click(ev){
  const b=ev.target.closest('[data-a]');if(!b)return;
  const a=b.dataset.a,k=b.dataset.k,d=db(),t=CvtLab.tab;
  if(a==='close'||a==='tab'||a==='stop')CvtLab.stopGps();
  if(a==='stop'){document.getElementById('cv_status').textContent='Dibatalkan.';return;}
  if(a==='gps'){
   const r=d.recipes.find(x=>x.id===val('gr')),target=num(val('gtar')),tan=num(val('gtan')),beb=num(val('gbeb'));
   if(!r||!(target>0)||tan===null||!(beb>0))return alert('Isi target, tanjakan, dan beban.');
   if(!navigator.geolocation)return alert('GPS tidak tersedia di perangkat ini.');
   CvtLab.stopGps();const titik=[],st=document.getElementById('cv_status'),selesai=teks=>{CvtLab.stopGps();st.textContent=teks;};
   st.textContent='Menunggu GPS… tetap berhenti.';
   CvtLab.timer=setTimeout(()=>selesai('Waktu habis, tidak disimpan.'),90000);
   CvtLab.watch=navigator.geolocation.watchPosition(p=>{
    const c=p.coords;if(c.speed===null||!(c.accuracy<=20)){st.textContent='Sinyal GPS belum cukup baik…';return;}
    titik.push({t:p.timestamp,v:c.speed*3.6});const h=calc.akselerasi(titik,target);
    if(h.status==='SINYAL PUTUS')return selesai('Sinyal putus, ulangi tes.');
    if(h.status!=='OK'){st.textContent=titik.length>1&&c.speed*3.6>=3?'Merekam…':'Siap. Silakan jalan.';return;}
    const now=new Date(),tgl=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10),m=d.motors.find(x=>x.id===r.motorId)||{};
    d.logs.push({id:'cvt_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),jenis:'akselerasi GPS',tanggal:tgl,recipeId:r.id,detik:h.detik.toFixed(1),target:String(target),tanjakan:String(tan),beban:String(beb),rpm:'',kmh:'',km:lihat(m).km||'',catatan:`0–${target} km/jam: ${h.detik.toFixed(1)} detik (±1, GPS)`,snapshot:JSON.parse(JSON.stringify({r,komp:d.components.filter(x=>(r.komp||[]).includes(x.id))}))});
    save();selesai(`${h.detik.toFixed(1)} detik ke ${target} km/jam. Tersimpan.`);
   },e=>selesai(e.code===1?'Izin lokasi ditolak.':'GPS gagal, coba di tempat terbuka.'),{enableHighAccuracy:true,maximumAge:0,timeout:30000});
   return;
  }
  if(a==='close'){document.getElementById('cvtLab').hidden=true;return;}
  if(a==='filter'){CvtLab.q=val('q');CvtLab.sort=val('sort');}
  if(a==='tab'){CvtLab.q='';CvtLab.sort='';CvtLab.tab=k;CvtLab.edit=null;CvtLab.out='';}
  if(a==='seed'){seed(d);save();}
  if(a==='banding')CvtLab.pick=[0,1,2].map(i=>val('p'+i));
  if(a==='keep'){if(CvtLab.last){d.sims.push(CvtLab.last);CvtLab.last=null;save();alert('Tersimpan.');}return;}
  if(a==='tab'||a==='edit')CvtLab.foto=null;
  if(a==='edit')CvtLab.edit=k;
  if(a==='salin'){const r=d.recipes.find(x=>x.id===k);if(!r)return;const n={...r,komp:(r.komp||[]).slice(),id:'cvt_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),nama:r.nama+' (salinan)'};d.recipes.push(n);CvtLab.edit=n.id;CvtLab.foto=null;save();}
  if(a==='uji'){
   const r=d.recipes.find(x=>x.id===(val('gr')||CvtLab.pilih))||d.recipes[0];if(!r)return;
   const q=calc.stat(val('grpm')),kmh=num(val('gkmh')),tan=num(val('gtan')),beb=num(val('gbeb')),target=num(val('gtar'));
   if(!q||!(kmh>0)||tan===null||!(beb>0))return alert('Isi RPM, km/jam, tanjakan, dan beban.');
   if(!calc.rollers(r.rollers))return alert('Berat roller racikan belum valid.');
   const m=d.motors.find(x=>x.id===r.motorId)||{},now=new Date(),tgl=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
   r.target=val('gtar');CvtLab.pilih=r.id;
   d.logs.push({id:'cvt_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),jenis:'road test',tanggal:tgl,recipeId:r.id,rpm:val('grpm'),kmh:val('gkmh'),tanjakan:val('gtan'),beban:val('gbeb'),km:lihat(m).km||'',catatan:'',snapshot:JSON.parse(JSON.stringify({r,komp:d.components.filter(c=>(r.komp||[]).includes(c.id))}))});
   save();
   const seb=calc.sebanding(calc.samples(r,d.logs));
   const gredek=/gredek/i.test(JSON.stringify([m.catatan,d.logs.filter(l=>d.recipes.some(x=>x.id===l.recipeId&&x.motorId===m.id))]));
   const rec=gredek&&!m.cekCvt?{status:'PERIKSA DULU'}:calc.recommend(seb.data,target);
   const rasio=calc.actualRatio(q.mean,kmh,num(m.final),num(m.keliling));
   CvtLab.out=`<div class="besar">${fmt(q.mean,0)} rpm</div><p>${q.n} bacaan${q.sd===null?'':', sebaran ±'+fmt(q.sd,0)}${q.sd>300?' (terlalu besar, sebaiknya ulangi)':''}${rasio===null?'':' · rasio aktual '+fmt(rasio)}</p>${rec.g?`<div class="besar">Saran ${fmt(rec.g,1)} g</div><p>per roller${rec.se===null?'':', ± '+fmt(rec.se,1)+' g'}</p>`:''}<p><b>Langkah berikutnya:</b> ${calc.langkah(seb.data,target,rec)}</p><p><small>${seb.data.length} tes setara dipakai.</small></p>`;
  }
  if(a==='katalog'){const n=pasangKatalog(d);save();alert(n?n+' komponen ditambahkan.':'Katalog sudah lengkap.');}
  if(a==='nofoto'){CvtLab.foto='';b.previousElementSibling.remove();b.remove();return;}
  if(a==='del'){if(!confirm('Hapus data ini?'))return;d[t]=d[t].filter(x=>x.id!==k);CvtLab.edit=null;save();}
  if(a==='save'){
   const old=d[t].find(x=>x.id===CvtLab.edit),o=old?{...old}:{id:'cvt_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)};
   E[t][1].forEach(([f])=>o[f]=val(f));
   if(CvtLab.foto!==null)o.foto=CvtLab.foto;
   if(t==='motors'&&o.vehicleId){o.nama='';o.km='';}
   if(!(o.nama||o.jenis||o.vehicleId))return alert('Nama/jenis wajib diisi.');
   if(t==='logs'&&(!old||old.recipeId!==o.recipeId)){const r=d.recipes.find(x=>x.id===o.recipeId);o.snapshot=r?JSON.parse(JSON.stringify({r,komp:d.components.filter(c=>(r.komp||[]).includes(c.id))})):null;}
   if(t==='components')o.hargaLog=calc.priceLog(old,o.harga,new Date().toISOString().slice(0,10));
   if(old)Object.assign(old,o);else d[t].push(o);
   CvtLab.edit=null;CvtLab.foto=null;save();
  }
  if(a==='cek'||a==='sim'||a==='model'){
   const keep=[...document.querySelectorAll('#cvtLab [id^=cv_]')].map(e=>[e.id,e.value]);
   if(a==='cek'){
    const x=d.components.find(c=>c.id===val('a')),y=d.components.find(c=>c.id===val('b'));
    if(!x||!y)return alert('Pilih dua komponen.');
    const r=calc.compat(x.specs,y.specs,num(val('tol')));
    CvtLab.out=`<h3>${r.status}</h3>`+r.rows.map(q=>`<p>${esc(q.n)}: ${q.x?.nilai??'?'} vs ${q.y?.nilai??'?'} → ${q.hasil}</p>`).join('')+'<p><small>Cocok dimensi bukan jaminan fungsi atau keselamatan.</small></p>';
   }else if(a==='model'){
    const r=d.recipes.find(x=>x.id===val('r'));if(!r)return alert('Pilih racikan.');
    const m=d.motors.find(x=>x.id===r.motorId)||{},data=calc.samples(r,d.logs),w=calc.rollers(r.rollers);
    const seb=calc.sebanding(data),own=seb.data.filter(q=>w&&q.g===w.avg).map(q=>q.rpm).sort((x,y)=>x-y),med=own.length?(own[(own.length-1)>>1]+own[own.length>>1])/2:null;
    const rpm=num(val('wrpm'))||med,arg=[rpm,num(m.rmin),num(m.rmax),num(m.final),num(m.keliling)];
    const now=calc.behavior(...arg,num(val('kmh'))),gredek=/gredek/i.test(JSON.stringify([m.catatan,d.logs.filter(l=>d.recipes.some(x=>x.id===l.recipeId&&x.motorId===m.id))]));
    const rec=gredek&&!m.cekCvt?{status:'PERIKSA DULU',alasan:'Ada catatan gredek. Periksa kopling, belt, dan pulley, lalu isi tanggalnya di Garage.'}:calc.recommend(seb.data,num(val('target')));
    const tes=d.logs.filter(l=>l.recipeId===r.id&&calc.stat(l.rpm)).map(l=>{
     const q=calc.stat(l.rpm),i=calc.actualRatio(q.mean,num(l.kmh),num(m.final),num(m.keliling));
     const aneh=i!==null&&num(m.rmin)>0&&num(m.rmax)>0&&(i<num(m.rmin)*0.95||i>num(m.rmax)*1.05);
     return `<p>${esc(l.tanggal||'-')}: ${fmt(q.mean,0)} rpm (${q.n}x${q.sd===null?'':', sebaran ±'+fmt(q.sd,0)})${i===null?'':', rasio aktual '+fmt(i)}${q.sd>300?' — sebaran besar, ulangi':''}${aneh?' — rasio di luar rentang: cek selip atau data':''}</p>`;
    }).join('');
    const info=(seb.ref?`<p>Kondisi acuan: ${seb.ref.kmh} km/jam, ${seb.ref.tanjakan}%, ${seb.ref.beban} kg. Dipakai ${seb.data.length} tes, diabaikan ${seb.dibuang}.</p>`:'<p>Isi km/jam, tanjakan, dan beban di Riwayat agar tes bisa dibandingkan.</p>')+tes;
    const pts=[10,20,30,40,50,60,70,80,90].map(k=>[k,calc.behavior(...arg,k)]).filter(q=>q[1]).map(([k,v])=>[k,v.rpm]);
    CvtLab.out=(pts.length?chart('RPM terhadap km/jam (MODELED, tanpa slip)',[{n:'RPM',pts}]):'<p>Model: INSUFFICIENT DATA (rasio min/maks, final, keliling, RPM kerja).</p>')+(now?`<p>Fase ${now.fase}: ${fmt(now.rpm,0)} rpm, rasio ${fmt(now.ratio)}. Pergeseran ${fmt(now.low,1)}–${fmt(now.high,1)} km/jam.</p>`:'')+`<h3>Rekomendasi roller: ${rec.status}</h3><p>${rec.g?`${fmt(rec.g,1)} g per roller${rec.se===null?' (ketidakpastian belum bisa dihitung, perlu 3 tes)':' ± '+fmt(rec.se,1)+' g (1 galat baku)'}, ${rec.n} tes. `:''}${esc(rec.alasan)}</p>${info}`;
   }else{
    const m=d.motors.find(x=>x.id===val('m'))||{},n=f=>num(val(f));
    const v=calc.speed(n('rpm'),n('ratio'),num(m.final),num(m.keliling));
    const p=calc.roadLoad({mass:n('mass'),grade:n('grade'),kmh:n('kmh'),crr:n('crr'),cda:n('cda'),rho:n('rho'),eff:n('eff')});
    const rpms=[2000,4000,6000,8000,10000];
    const gear=[['rasio min',num(m.rmin)],['rasio maks',num(m.rmax)]].map(([nm,r])=>({n:nm,pts:rpms.map(x=>[x,calc.speed(x,r,num(m.final),num(m.keliling))]).filter(q=>q[1]!==null)})).filter(q=>q.pts.length);
    const daya=p?[{n:'daya roda (W) terhadap km/jam',pts:[10,20,30,40,50,60,70,80].map(k=>[k,calc.roadLoad({mass:n('mass'),grade:n('grade'),kmh:k,crr:n('crr'),cda:n('cda'),rho:n('rho')}).wheel])}]:[];
    CvtLab.last={tanggal:new Date().toISOString(),model:'road-load-v1',label:p?'MODELED':'INSUFFICIENT DATA',motor:{...lihat(m)},input:Object.fromEntries(['rpm','ratio','mass','grade','kmh','crr','cda','rho','eff'].map(f=>[f,n(f)])),hasil:{kmh:v,beban:p}};
    CvtLab.out=`<p>${calc.ratioCheck(n('ratio'),num(m.rmin),num(m.rmax))}</p>${chart('RPM terhadap km/jam',gear)}${chart('Kebutuhan daya (MODELED)',daya)}<button data-a="keep">Simpan hasil</button><p>Kecepatan teoritis (CALCULATED dari rasio input): ${fmt(v,1)} km/jam</p><p>Gaya total (MODELED): ${fmt(p&&p.force,1)} N<br>Daya roda: ${fmt(p?p.wheel/1000:null)} kW<br>Daya mesin: ${fmt(p&&p.engine!==null?p.engine/1000:null)} kW</p>`;
   }
   CvtLab.render();keep.forEach(([i,v])=>{const e=document.getElementById(i);if(e)e.value=v;});return;
  }
  CvtLab.render();
 }
};
if(typeof window!=='undefined')window.CvtLab=CvtLab;
if(typeof module!=='undefined')module.exports=calc;
})();
