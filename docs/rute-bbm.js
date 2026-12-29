const $=id=>document.getElementById(id);
const map=L.map('map').setView([-2.5,118],5);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
const layer=L.layerGroup().addTo(map);
let points=[],route=null,seq=0;
const fmt=(n,d=1)=>n.toLocaleString('id-ID',{maximumFractionDigits:d});

async function update(){
  const my=++seq;
  route=null;draw();
  if(points.length<2)return;
  $('total').textContent='Mencari rute…';
  try{
    const c=points.map(p=>p.lng+','+p.lat).join(';');
    const r=await fetch(`https://router.project-osrm.org/route/v1/driving/${c}?overview=full&geometries=geojson`);
    const d=await r.json();
    if(my!==seq)return;
    if(d.code!=='Ok')throw new Error();
    route=d.routes[0];draw();
    map.fitBounds(L.geoJSON(route.geometry).getBounds(),{padding:[20,20]});
  }catch(e){
    if(my===seq)$('total').textContent='Rute tidak ditemukan. Cek internet atau pindahkan titik.';
  }
}

function pointAt(km){
  const c=route.geometry.coordinates.map(([x,y])=>L.latLng(y,x));
  let sum=0;
  for(let i=1;i<c.length;i++){
    const s=c[i-1].distanceTo(c[i])/1000;
    if(sum+s>=km){
      const f=s?(km-sum)/s:0;
      return L.latLng(c[i-1].lat+(c[i].lat-c[i-1].lat)*f,c[i-1].lng+(c[i].lng-c[i-1].lng)*f);
    }
    sum+=s;
  }
  return c[c.length-1];
}

function draw(){
  layer.clearLayers();$('stops').innerHTML='';$('info').textContent='';
  points.forEach(p=>L.circleMarker(p,{radius:8}).addTo(layer));
  if(!route){
    $('total').textContent=points.length?'Ketuk peta untuk menambah tujuan.':'Ketuk peta untuk titik berangkat, lalu tujuan.';
    return;
  }
  L.geoJSON(route.geometry,{style:{weight:5}}).addTo(layer);
  const [kml,tank,now,res,price]=['kml','tank','now','res','price'].map(i=>parseFloat($(i).value));
  const km=route.distance/1000,jam=route.duration/3600;
  if(!(kml>0&&res>=0&&tank>res&&now>=0&&now<=tank)){
    $('total').textContent='Periksa angka: cadangan harus di bawah kapasitas, isi tidak melebihi tangki.';
    return;
  }
  const liter=km/kml;
  $('total').textContent=`${fmt(km)} km, ${fmt(liter)} liter`+(price>0?`, Rp${fmt(liter*price,0)}`:'');
  const range=(tank-res)*kml;
  let next=Math.max(0,(now-res)*kml),n=0;
  $('info').textContent=`Sekitar ${fmt(jam)} jam. `+(next>=km?'Tidak perlu isi di jalan.':'Titik isi (tangki diisi penuh):');
  while(next<km&&n<30){
    const p=pointAt(next);n++;
    L.circleMarker(p,{radius:9,color:'#c8102e',fillOpacity:.9}).addTo(layer).bindPopup('Isi BBM '+n);
    const li=document.createElement('li');
    li.innerHTML=`<b>Isi paling lambat di km ${fmt(next,0)}</b> <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/SPBU/@${p.lat},${p.lng},14z">Cari SPBU</a>`;
    $('stops').appendChild(li);
    next+=range;
  }
}

map.on('click',e=>{points.push(e.latlng);update()});
$('undo').onclick=()=>{points.pop();update()};
$('gps').onclick=()=>{
  if(!navigator.geolocation){$('total').textContent='GPS tidak tersedia. Ketuk peta saja.';return}
  navigator.geolocation.getCurrentPosition(p=>{
    points[0]=L.latLng(p.coords.latitude,p.coords.longitude);
    map.setView(points[0],12);update();
  },()=>{$('total').textContent='Lokasi tidak bisa dibaca. Izinkan GPS atau ketuk peta.'});
};
document.querySelectorAll('input').forEach(i=>{
  try{i.value=localStorage.getItem('rb_'+i.id)??i.value}catch(e){console.warn('Penyimpanan tidak tersedia',e)}
  i.oninput=()=>{try{localStorage.setItem('rb_'+i.id,i.value)}catch(e){console.warn('Penyimpanan tidak tersedia',e)}draw()};
});

// Ambil data kendaraan dari penyimpanan aplikasi (hanya dibaca, tidak diubah).
function parse(v){try{return typeof v==='string'?JSON.parse(v):v||null}catch(e){console.warn('Data tidak terbaca',e);return null}}
function readIdb(){
  return new Promise(res=>{
    try{
      const q=indexedDB.open('kw_idb_v1',1);
      q.onupgradeneeded=()=>q.result.createObjectStore('kv');
      q.onerror=()=>res(null);
      q.onsuccess=()=>{
        const g=q.result.transaction('kv').objectStore('kv').get('kw_v4_mirror');
        g.onsuccess=()=>{res(parse(g.result));q.result.close()};
        g.onerror=()=>res(null);
      };
    }catch(e){res(null)}
  });
}
async function loadVehicles(){
  let ls=null;
  try{ls=parse(localStorage.getItem('kw_v4'))}catch(e){console.warn('Penyimpanan tidak tersedia',e)}
  const newest=d=>Math.max(0,...(d?.bbmLogs||[]).map(l=>+l.id||0));
  const idb=await readIdb();
  const d=!idb||newest(ls)>newest(idb)?ls:idb;
  if(!d?.vehicles?.length){$('vnote').textContent='Data kendaraan tidak ditemukan di perangkat ini. Isi angka di bawah secara manual.';return}
  const sel=$('veh');
  d.vehicles.forEach(v=>sel.add(new Option(v.name,v.id)));
  sel.onchange=()=>{
    try{localStorage.setItem('rb_veh',sel.value)}catch(e){console.warn('Penyimpanan tidak tersedia',e)}
    fill(d,d.vehicles.find(v=>String(v.id)===sel.value));
  };
  let saved=null;
  try{saved=localStorage.getItem('rb_veh')}catch(e){console.warn('Penyimpanan tidak tersedia',e)}
  if(d.vehicles.some(v=>String(v.id)===saved))sel.value=saved;
  if(sel.value)sel.onchange();
  else sel.selectedIndex=0;
}
function fill(d,v){
  if(!v){$('vnote').textContent='';return}
  const logs=(d.bbmLogs||[]).filter(l=>l.vehicleId===v.id&&l.km>0).sort((a,b)=>a.km-b.km);
  const full=logs.map((l,i)=>l.fullTank?i:-1).filter(i=>i>=0);
  const seg=full.slice(1).map((b,n)=>{
    const a=full[n];
    return [logs[b].km-logs[a].km,logs.slice(a+1,b+1).reduce((s,l)=>s+(+l.liter||0),0)];
  }).filter(([k,l])=>k>0&&l>0).slice(-10);
  const kml=seg.length?seg.reduce((s,x)=>s+x[0],0)/seg.reduce((s,x)=>s+x[1],0):0;
  const p=v.fuelTankProfile||{},tank=+p.tankCapacityLiter||0,last=logs[logs.length-1];
  const state=(d.fuelStateHistory||[]).filter(s=>s.vehicleId===v.id).pop();
  const set=(id,n)=>$(id).value=n>0?Math.round(n*10)/10:'';
  set('kml',kml);set('tank',tank);
  set('now',Math.min(tank,+state?.currentFuelLiter||0));
  set('res',+p.reserveLiter||tank*0.2);
  set('price',+last?.harga||0);
  const miss=[!kml&&'konsumsi',!tank&&'kapasitas tangki',!state&&'isi tangki',!last&&'harga'].filter(Boolean);
  $('vnote').textContent=[
    miss.length?'Belum ada data '+miss.join(', ')+'. Isi manual.':'Angka diambil dari catatan BBM.',
    state?'Isi tangki adalah perkiraan per '+String(state.recordedAt).slice(0,10)+', sesuaikan bila sudah dipakai.':'',
    !+p.reserveLiter&&tank?'Cadangan diisi 20% tangki.':'',
    v.jenis==='motor'?'Rute dihitung untuk mobil, jadi bisa lewat tol.':''
  ].filter(Boolean).join(' ');
  draw();
}
loadVehicles();
