// fuel-dashboard.js — Fuel Dashboard (TASK-150, Fuel Dashboard Integration).
// + Export Fuel Dashboard (TASK-155A, exportVehicleHTML()/exportVehicleJSON(),
// lihat blok "TASK-155A: Export (Single Vehicle)" di bawah).
//
// PRINSIP: UI HANYA presenter, 0 rumus/skoring baru. 100% REUSE:
//   - FuelInsightEngine.getSummary(vehicleId) (TASK-149/150A) -> healthScore/
//     fuel (bar/liter/persen/reserve)/highestInsight SEMUA dibaca APA
//     ADANYA, 0 kalkulasi ulang di sini.
//   - FuelModal.open()/FuelBarCorrection.open() (SUDAH ADA, TASK-141/144)
//     -> CTA "Lihat Detail"/"⚙️ Koreksi", pola SAMA PERSIS fuel-card.js.
//   - Class CSS SUDAH ADA (dashhub-cat-head/dashhub-cat-icon/
//     dashhub-cat-label/dashhub-cat-desc/btn/btn-ghost/btn-sm/btn-row/
//     chip-btn) — 0 CSS baru ditulis.
//   - Vehicle switcher (multi-kendaraan) pakai pola chip yang SAMA PERSIS
//     renderDashServisVehChips() (modules-render.js) — 0 komponen switcher
//     baru dibuat dari nol.
//
// TIDAK disentuh sama sekali (sesuai batasan TASK-150): FuelInsightEngine,
// FuelFleetSelector — dashboard ini mengelola kendaraan aktifnya SENDIRI
// (this.curVehicleId, pola sama persis FuelModal.curVehicleId/
// FuelBarCorrection.curVehicleId, SUDAH ADA) supaya tidak perlu mengubah
// FuelFleetSelector ataupun variabel global curVehicleId (dipakai tab Car
// Notes) sama sekali. 0 storage baru (tidak menulis ke D).
//
// KONTRAK render(vehicleId?): vehicleId opsional. Kalau tidak diberikan,
// pakai this.curVehicleId (kendaraan terakhir dipilih di dashboard ini)
// atau curVehicleId global (kendaraan aktif Car Notes, SUDAH ADA) sbg
// default, pola sama persis FuelModal.open()/FuelBarCorrection.open().
// Kalau vehicleId yang diminta tidak ditemukan di D.vehicles ("Invalid
// vehicle"), fallback ke kendaraan pertama (BUKAN menyembunyikan dashboard
// begitu saja) — supaya dashboard tetap berguna walau caller memberi id
// yang sudah tidak valid (mis. kendaraan baru saja dihapus). Dashboard
// disembunyikan (wrap.style.display='none') HANYA kalau: (a) 0 kendaraan
// sama sekali ("No vehicle"), atau (b) FuelInsightEngine belum dimuat, atau
// (c) FuelInsightEngine.getSummary() balikin {ok:false} utk SEMUA kendaraan
// yang dicoba (harusnya tidak pernah terjadi selama D.vehicles konsisten,
// tapi dijaga TIDAK PERNAH throw ke pemanggil).
const FuelDashboard = {

curVehicleId: null,

// S2530: per-kendaraan Car Notes TIDAK boleh disaring ownership (kendaraan non-SELF tetap harus tampil di tab BBM; lihat komentar isVehicleOwnershipSelf di vehicle-core.js).
_vehicles() {
  return (typeof D !== 'undefined' && Array.isArray(D.vehicles)) ? D.vehicles : [];
},

// render(vehicleId?) — API publik satu-satunya utk menggambar dashboard.
// Dipanggil dari modules/shared/modules-render.js (renderCnTab(), pola
// sama persis FuelCard.render()) & FuelBarCorrection.save() (refresh
// setelah koreksi bar tersimpan).
render(vehicleId) {
  const wrap = document.getElementById('fuelDashWrap');
  const body = document.getElementById('fuelDashBody');
  if (!wrap || !body) return;

  const vehicles = this._vehicles();
  if (!vehicles.length) { wrap.style.display = 'none'; return; }
  if (typeof FuelInsightEngine === 'undefined' || typeof FuelInsightEngine.getSummary !== 'function') {
    wrap.style.display = 'none';
    return;
  }

  // Tentukan kendaraan aktif: parameter -> state dashboard sendiri ->
  // curVehicleId global (kendaraan aktif Car Notes, SUDAH ADA) -> fallback
  // kendaraan pertama kalau semuanya tidak valid/tidak ada di D.vehicles
  // ("Invalid vehicle" case — TIDAK menyembunyikan dashboard begitu saja).
  let vid = vehicleId || this.curVehicleId || (typeof curVehicleId !== 'undefined' ? curVehicleId : null);
  if (!vid || !vehicles.find((v) => v.id === vid)) vid = vehicles[0].id;

  let summary;
  try {
    summary = FuelInsightEngine.getSummary(vid);
  } catch (e) {
    wrap.style.display = 'none';
    return;
  }
  if (!summary || !summary.ok) {
    wrap.style.display = 'none';
    return;
  }

  this.curVehicleId = vid;
  wrap.style.display = '';
  body.innerHTML = this._body(vid, vehicles, summary);
},

// switchVehicle(vehicleId) — dipanggil dari tap chip kendaraan (data-action,
// lihat _vehicleChips()). Murni delegasi ke render() dgn vehicleId baru —
// 0 logic baru, supaya perilaku "kendaraan tidak ditemukan"/dsb konsisten
// dgn render() langsung.
switchVehicle(vehicleId) {
  this.render(vehicleId);
},

// _vehicleChips(vehicles, activeId) — switcher multi-kendaraan, pola SAMA
// PERSIS renderDashServisVehChips() (modules-render.js, SUDAH ADA) — 0
// komponen chip baru. Disembunyikan kalau cuma 1 kendaraan (Single
// vehicle case — tidak ada yang perlu di-switch).
_vehicleChips(vehicles, activeId) {
  if (vehicles.length < 2) return '';
  return `<div class="u-flex u-gap6 u-mb10" style="overflow-x:auto;padding-bottom:2px">`
    + vehicles.map((v) => `<button type="button" class="chip-btn${v.id === activeId ? ' active' : ''}" data-action="FuelDashboard.switchVehicle" data-args="${escapeHtml(JSON.stringify([v.id]))}">${escapeHtml(v.emoji ? v.emoji + ' ' : '')}${escapeHtml(v.name)}</button>`).join('')
    + `</div>`;
},

// _priorityColor(priority) — mapping tampilan murni (bukan rumus/skoring
// baru), pola sama persis statusCls di fuel-card.js (overdue->red/
// due-soon->orange).
_priorityColor(priority) {
  const map = { CRITICAL: 'red', HIGH: 'red', MEDIUM: 'orange', LOW: '', INFO: '' };
  return map[priority] || '';
},

// _fuelGaugeHtml(fuel) — fuel dari summary.fuel (FuelInsightEngine.
// getSummary(), TASK-150A) APA ADANYA — 0 rumus bar/liter/persen/reserve
// baru dihitung di sini. `null` (belum ada fuelState tersimpan) -> ajakan
// koreksi, pola sama persis pesan "Catat isi BBM" di fuel-card.js.
_fuelGaugeHtml(fuel) {
  if (!fuel) {
    return `<div class="u-fs12 u-t2" style="margin-bottom:10px">Belum ada estimasi BBM tersimpan — koreksi dulu dengan speedometer.</div>`;
  }
  const barLabel = (fuel.currentBar !== null && fuel.currentBar !== undefined && fuel.maxBar !== null && fuel.maxBar !== undefined)
    ? `${Math.round(fuel.currentBar)} / ${fuel.maxBar} Bar` : '-';
  const literLabel = (fuel.remainingLiter !== null && fuel.remainingLiter !== undefined) ? `${fuel.remainingLiter} Liter` : '-';
  const pctLabel = (fuel.fuelPercent !== null && fuel.fuelPercent !== undefined) ? `${fuel.fuelPercent}%` : '-';
  const reserveHtml = fuel.reserve
    ? `<div class="u-fs12 red" style="margin-top:4px;font-weight:700"><svg class="ico" aria-hidden="true"><use href="#i-alert"/></svg> Sudah masuk cadangan (reserve)</div>`
    : '';
  return `
    <div style="background:var(--surface3);border-radius:12px;padding:14px;text-align:center;margin-bottom:10px">
      <div class="u-fs11 u-t2" style="text-transform:uppercase;letter-spacing:0.8px;font-weight:700">Sisa BBM</div>
      <div style="font-family:'Space Grotesk',sans-serif;font-size:22px;font-weight:800;color:var(--accent);margin-top:4px">${escapeHtml(barLabel)}</div>
      <div class="u-fs13 u-t2" style="margin-top:2px">${escapeHtml(literLabel)} · ${escapeHtml(pctLabel)}</div>
      ${reserveHtml}
    </div>`;
},

// _healthHtml(healthScore) — healthScore dari summary APA ADANYA (0 skor
// baru dihitung di sini). `null`/`undefined` (dependency belum
// dimuat/data belum cukup) -> baris ini dilewati, TIDAK memblokir bagian
// dashboard lain.
_healthHtml(healthScore) {
  if (healthScore === null || healthScore === undefined) return '';
  const col = healthScore >= 80 ? 'green' : (healthScore >= 50 ? 'orange' : 'red');
  return `<div class="u-flex u-jcb u-aic" style="margin-bottom:10px"><span class="u-fs12 u-t2">Skor Kesehatan BBM</span><span class="u-fw800 ${col}">${healthScore}/100</span></div>`;
},

// _highestInsightHtml(insight) — summary.highestInsight APA ADANYA
// (FuelInsightEngine.getInsights(), sudah diurutkan prioritas oleh engine
// itu sendiri) — 0 logic sortir/prioritas baru ditulis di sini. `null`
// (belum ada insight sama sekali) -> baris ini dilewati.
_highestInsightHtml(insight) {
  if (!insight) return '';
  const col = this._priorityColor(insight.priority);
  return `<div class="u-fs12${col ? ' ' + col : ''}" style="margin-bottom:10px;line-height:1.5"><b>${escapeHtml(insight.title)}</b><br>${escapeHtml(insight.description)}</div>`;
},

// _body(vid, vehicles, summary) — susun 1 kartu dashboard: header + (kalau
// >1 kendaraan) switcher + gauge BBM + skor kesehatan + insight prioritas
// tertinggi + CTA (100% reuse FuelModal.open()/FuelBarCorrection.open(),
// pola SAMA PERSIS baris CTA fuel-card.js).
_body(vid, vehicles, summary) {
  const veh = vehicles.find((v) => v.id === vid);
  const name = veh ? (veh.emoji ? veh.emoji + ' ' : '') + veh.name : '';
  return `
    <div class="dashhub-cat-head">
      <div class="dashhub-cat-icon"><svg class="ico" aria-hidden="true"><use href="#i-fuel"/></svg></div>
      <div>
        <div class="dashhub-cat-label">Fuel Dashboard</div>
        <div class="dashhub-cat-desc">${escapeHtml(name)}</div>
      </div>
    </div>
    ${this._vehicleChips(vehicles, vid)}
    ${this._fuelGaugeHtml(summary.fuel)}
    ${this._healthHtml(summary.healthScore)}
    ${this._highestInsightHtml(summary.highestInsight)}
    <div class="btn-row" style="margin-bottom:0">
      <button class="btn btn-ghost btn-sm" data-action="FuelModal.open" data-args="${escapeHtml(JSON.stringify([vid]))}"><svg class="ico" aria-hidden="true"><use href="#i-chart"/></svg> Lihat Detail</button>
      <button class="btn btn-ghost btn-sm" data-action="FuelBarCorrection.open" data-args="${escapeHtml(JSON.stringify([vid]))}" aria-label="Koreksi estimasi BBM dengan speedometer"><svg class="ico" aria-hidden="true"><use href="#i-settings"/></svg> Koreksi</button>
      <button class="btn btn-ghost btn-sm" data-action="FuelDashboard.exportVehicleHTML" data-args="${escapeHtml(JSON.stringify([vid]))}" aria-label="Export Fuel Dashboard kendaraan ini"><svg class="ico" aria-hidden="true"><use href="#i-download"/></svg> Export HTML</button>
      <button class="btn btn-ghost btn-sm" data-action="FuelDashboard.exportVehicleJSON" data-args="${escapeHtml(JSON.stringify([vid]))}" aria-label="Export JSON Fuel Dashboard kendaraan ini"><svg class="ico" aria-hidden="true"><use href="#i-doc"/></svg> JSON</button>
    </div>
    <button class="btn btn-ghost btn-sm btn-full" style="margin-top:8px" data-action="VehicleRecordExport.exportJSON" data-args="${escapeHtml(JSON.stringify([vid]))}" aria-label="Unduh arsip riwayat lengkap kendaraan ini"><svg class="ico" aria-hidden="true"><use href="#i-download"/></svg> Arsip kendaraan</button>
  `;
},

// ===================== TASK-155A: Export (Single Vehicle) =====================
// PRINSIP (sama persis prinsip file ini): 0 rumus/kalkulasi baru. Seluruh
// field export dibaca APA ADANYA dari FuelInsightEngine.getSummary(vid)
// (dependency yang SUDAH dipakai render() di atas) — export HANYA
// menyalin/menyusun ulang field yang sudah ada jadi JSON/HTML, tidak pernah
// menghitung ulang healthScore/fuel/monthlyCost/dst. 0 storage baru (tidak
// pernah menulis ke D) — pola download murni file-blob-di-browser, SAMA
// PERSIS pola modules/shared/data-archive.js / backup-restore.js
// (Blob + URL.createObjectURL + <a download> + click()).

// _buildExportData(vid) — kumpulkan 1 objek data export utk 1 kendaraan.
// `null` kalau kendaraan tidak ditemukan di D.vehicles ATAU
// FuelInsightEngine belum dimuat ATAU getSummary() {ok:false}/throw
// ("Invalid vehicle" case) — TIDAK PERNAH throw ke pemanggil.
_buildExportData(vid) {
  if (!vid) return null;
  const vehicles = this._vehicles();
  const veh = vehicles.find((v) => v.id === vid);
  if (!veh) return null;
  if (typeof FuelInsightEngine === 'undefined' || typeof FuelInsightEngine.getSummary !== 'function') return null;
  let summary;
  try {
    summary = FuelInsightEngine.getSummary(vid);
  } catch (e) {
    return null;
  }
  if (!summary || !summary.ok) return null;
  return {
    exportedAt: new Date().toISOString(),
    vehicle: { id: veh.id, name: veh.name || '', emoji: veh.emoji || null },
    healthScore: summary.healthScore,
    efficiencyScore: summary.efficiencyScore,
    monthlyCost: summary.monthlyCost,
    remainingDistance: summary.remainingDistance,
    maintenanceRisk: summary.maintenanceRisk,
    fuel: summary.fuel,
    highestInsight: summary.highestInsight,
  };
},

// _dateTag()/_slug() — helper murni format nama file, 0 logic bisnis.
_dateTag() {
  if(typeof FuelExportUtils!=='undefined'&&FuelExportUtils&&typeof FuelExportUtils.dateTag==='function')return FuelExportUtils.dateTag();if(typeof todayStr==='function')return todayStr();const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');
},

_slug(name) {
  const s = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'kendaraan';
},

// _downloadFile(filename, content, mime) — trigger download via Blob +
// <a download>, pola SAMA PERSIS data-archive.js/backup-restore.js. `false`
// (bukan throw) kalau environment tidak mendukung (mis. Blob/URL/document
// tidak tersedia, seperti di harness test murni-logika) — dipakai caller
// utk memutuskan toast sukses/gagal.
_downloadFile(filename, content, mime) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    if (typeof a.remove === 'function') a.remove();
    else if (a.parentNode && typeof a.parentNode.removeChild === 'function') a.parentNode.removeChild(a);
    if (typeof URL.revokeObjectURL === 'function') setTimeout(() => URL.revokeObjectURL(url), 0);
    return true;
  } catch (e) {
    return false;
  }
},

// _vehicleHtmlReport(data) — susun laporan HTML standalone (self-contained,
// inline style — file diunduh & dibuka TERPISAH dari app, jadi TIDAK bisa
// mengandalkan var(--accent)/CSS class app). Seluruh angka/teks dibaca APA
// ADANYA dari `data` (hasil _buildExportData(), 0 kalkulasi baru).
_vehicleHtmlReport(data) {
  const v = data.vehicle;
  const fuel = data.fuel;
  const fuelLine = fuel
    ? `${(fuel.currentBar !== null && fuel.currentBar !== undefined && fuel.maxBar !== null && fuel.maxBar !== undefined) ? Math.round(fuel.currentBar) + ' / ' + fuel.maxBar + ' Bar' : '-'} &middot; ${(fuel.remainingLiter !== null && fuel.remainingLiter !== undefined) ? fuel.remainingLiter + ' Liter' : '-'} &middot; ${(fuel.fuelPercent !== null && fuel.fuelPercent !== undefined) ? fuel.fuelPercent + '%' : '-'}${fuel.reserve ? ' &mdash; ⚠️ Sudah masuk cadangan' : ''}`
    : 'Belum ada estimasi BBM tersimpan';
  const insightLine = data.highestInsight
    ? `<b>${escapeHtml(data.highestInsight.title)}</b> (${escapeHtml(data.highestInsight.priority)})<br>${escapeHtml(data.highestInsight.description)}`
    : '-';
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8">
<title>Fuel Dashboard - ${escapeHtml(v.name)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;background:#f5f5f7;color:#1a1a2e;padding:24px;margin:0}
.card{max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;box-shadow:0 1px 4px rgba(0,0,0,.08)}
h1{font-size:20px;margin:0 0 4px}
.sub{color:#888;font-size:12px;margin-bottom:16px}
p{font-size:14px;line-height:1.6;margin:8px 0}
</style></head>
<body><div class="card">
<h1>⛽ ${escapeHtml((v.emoji ? v.emoji + ' ' : '') + v.name)}</h1>
<div class="sub">Fuel Dashboard Export &middot; ${escapeHtml(data.exportedAt)}</div>
<p><b>Skor Kesehatan BBM:</b> ${(data.healthScore !== null && data.healthScore !== undefined) ? data.healthScore + '/100' : '-'}</p>
<p><b>Skor Efisiensi:</b> ${(data.efficiencyScore !== null && data.efficiencyScore !== undefined) ? data.efficiencyScore : '-'}</p>
<p><b>Sisa BBM:</b> ${fuelLine}</p>
<p><b>Estimasi Jarak Tersisa:</b> ${(data.remainingDistance !== null && data.remainingDistance !== undefined) ? Math.round(data.remainingDistance) + ' km' : '-'}</p>
<p><b>Biaya BBM/Bulan:</b> ${(data.monthlyCost !== null && data.monthlyCost !== undefined) ? 'Rp' + Math.round(data.monthlyCost).toLocaleString('id-ID') : '-'}</p>
<p><b>Risiko Servis:</b> ${escapeHtml(data.maintenanceRisk || '-')}</p>
<p><b>Insight Prioritas Tertinggi:</b><br>${insightLine}</p>
</div></body></html>`;
},

// exportVehicleJSON(vehicleId?) — API publik. vehicleId opsional -> default
// this.curVehicleId (pola sama render()). "Invalid vehicle"/kendaraan tidak
// ditemukan -> toast peringatan + {ok:false}, TIDAK throw. Mengembalikan
// {ok,data} (data === objek export yang sama dipakai HTML) supaya bisa
// diverifikasi programatik (dites) tanpa membaca file yang diunduh.
exportVehicleJSON(vehicleId) {
  const vid = vehicleId || this.curVehicleId;
  const data = this._buildExportData(vid);
  if (!data) {
    if (typeof toast === 'function') toast('⚠️ Kendaraan tidak ditemukan, export dibatalkan');
    return { ok: false, reason: 'Kendaraan tidak ditemukan' };
  }
  const fname = 'fuel-dashboard-' + this._slug(data.vehicle.name) + '-' + this._dateTag() + '.json';
  const downloaded = this._downloadFile(fname, JSON.stringify(data, null, 2), 'application/json');
  if (downloaded && typeof toast === 'function') toast('✅ Export JSON berhasil');
  return { ok: downloaded, data };
},

// exportVehicleHTML(vehicleId?) — sama kontraknya dgn exportVehicleJSON(),
// bedanya isi file yang diunduh (laporan HTML, bukan JSON mentah).
exportVehicleHTML(vehicleId) {
  const vid = vehicleId || this.curVehicleId;
  const data = this._buildExportData(vid);
  if (!data) {
    if (typeof toast === 'function') toast('⚠️ Kendaraan tidak ditemukan, export dibatalkan');
    return { ok: false, reason: 'Kendaraan tidak ditemukan' };
  }
  const fname = 'fuel-dashboard-' + this._slug(data.vehicle.name) + '-' + this._dateTag() + '.html';
  const downloaded = this._downloadFile(fname, this._vehicleHtmlReport(data), 'text/html');
  if (downloaded && typeof toast === 'function') toast('✅ Export HTML berhasil');
  return { ok: downloaded, data };
},

};

// Ekspos ke window — WAJIB supaya delegasi klik global (data-action) bisa
// menemukan modul ini lewat window['FuelDashboard']['switchVehicle'] dst.
// `const FuelDashboard = {...}` di atas HANYA membuat binding lexical-
// scope (bukan properti window), pola fix sama persis window.DashboardHub
// di dashboard-hub-search.js. Tanpa baris ini, chip pilih kendaraan,
// "📊 Lihat Detail", "⚙️ Koreksi", & "⬇️ Export" di Fuel Dashboard tidak
// akan pernah berfungsi meski test lolos (test memanggil fungsi langsung,
// bukan lewat jalur klik data-action yang sesungguhnya).
if (typeof FuelDashboard !== 'undefined') window.FuelDashboard = FuelDashboard;

// Arsip riwayat per kendaraan (JSON). Read-only: tidak menulis D maupun storage.
// Hanya record dengan vehicleId yang sama persis; tanpa vehicleId dikecualikan dan dihitung.
const VehicleRecordExport={
  SCHEMA:'kw-vehicle-records',
  VERSION:1,
  GROUPS:['servisLogs','bbmLogs','kmLogs','jalanLogs','serviceReminderPackages','serviceAuditGroups'],
  build(vehicleId){
    if(!vehicleId||typeof D==='undefined'||!D||!Array.isArray(D.vehicles))return null;
    const veh=D.vehicles.find((v)=>v&&v.id===vehicleId);
    if(!veh)return null;
    const records={},counts={},excludedWithoutVehicleId={};
    this.GROUPS.forEach((key)=>{
      const all=Array.isArray(D[key])?D[key]:[];
      records[key]=all.filter((r)=>r&&r.vehicleId===vehicleId);
      counts[key]=records[key].length;
      excludedWithoutVehicleId[key]=all.filter((r)=>r&&(r.vehicleId===undefined||r.vehicleId===null||r.vehicleId==='')).length;
    });
    return {schema:this.SCHEMA,version:this.VERSION,exportedAt:new Date().toISOString(),vehicle:veh,counts,excludedWithoutVehicleId,records};
  },
  exportJSON(vehicleId){
    const fail=(reason)=>{if(typeof toast==='function')toast('⚠️ '+reason);return {ok:false,reason};};
    let data,text;
    try{
      data=this.build(vehicleId);
      if(!data)return fail('Kendaraan tidak ditemukan, arsip dibatalkan');
      text=JSON.stringify(data,null,2);
      data=JSON.parse(text); // salinan lepas dari D
    }catch(_e){return fail('Arsip gagal dibuat, tidak ada berkas diunduh');}
    const fname='arsip-kendaraan-'+FuelDashboard._slug(data.vehicle.name)+'-'+FuelDashboard._dateTag()+'.json';
    if(!FuelDashboard._downloadFile(fname,text,'application/json'))return fail('Unduhan arsip gagal');
    if(typeof toast==='function')toast('✅ Arsip kendaraan diunduh');
    return {ok:true,filename:fname,data};
  },
};
if(typeof window!=='undefined')window.VehicleRecordExport=VehicleRecordExport;

// Statistik biaya servis + BBM per kendaraan. Read-only, tanpa pajak (itu rencana, bukan pembayaran).
const VehicleCostStats={
  build(vehicleId,today){
    if(!vehicleId||typeof D==='undefined'||!D)return null;
    const own=(k)=>(Array.isArray(D[k])?D[k]:[]).filter((r)=>r&&r.vehicleId===vehicleId);
    const servis=own('servisLogs'),bbm=own('bbmLogs');
    const cost=(r)=>{const n=Number(r.cost);return Number.isFinite(n)&&n>0?n:0;};
    const sum=(a)=>a.reduce((s,r)=>s+cost(r),0);
    const now=today||new Date().toISOString().slice(0,10);
    const since=(Number(now.slice(0,4))-1)+now.slice(4);
    const all=servis.concat(bbm),paid=all.filter((r)=>cost(r)>0);
    const months=paid.map((r)=>String(r.date||'').slice(0,7)).filter((m)=>/^\d{4}-\d{2}$/.test(m)).sort();
    const idx=(m)=>Number(m.slice(0,4))*12+Number(m.slice(5,7));
    const span=months.length?idx(months[months.length-1])-idx(months[0])+1:0;
    const kms=all.concat(own('kmLogs')).map((r)=>Number(r.km)).filter((n)=>Number.isFinite(n)&&n>0);
    const km=kms.length>1?Math.max(...kms)-Math.min(...kms):0;
    const total=sum(all);
    return {servis:sum(servis),bbm:sum(bbm),total,last12:sum(all.filter((r)=>r.date>since&&r.date<=now)),
      months:span,perMonth:span?Math.round(total/span):null,km,
      perKm:km>=100&&sum(servis)>0&&sum(bbm)>0?Math.round(total/km):null,noCost:all.length-paid.length};
  },
  html(s){
    const rp=(n)=>'Rp '+Math.round(n).toLocaleString('id-ID');
    const row=(a,b)=>`<div style="display:flex;justify-content:space-between;gap:8px"><span>${a}</span><b>${b}</b></div>`;
    return row('Total servis',rp(s.servis))+row('Total BBM',rp(s.bbm))+row('Total',rp(s.total))
      +row('12 bulan terakhir',rp(s.last12))
      +row('Rata-rata per bulan',s.perMonth===null?'Data belum cukup':rp(s.perMonth))
      +row('Perkiraan per km',s.perKm===null?'Data belum cukup':rp(s.perKm))
      +`<small>Dari catatan ${s.months} bulan, rentang odometer ${s.km.toLocaleString('id-ID')} km. ${s.noCost} catatan tanpa biaya tidak terhitung. Pajak tidak termasuk.</small>`;
  },
  toggle(vehicleId){
    const el=document.getElementById('vcs-'+vehicleId);
    if(!el)return;
    el.hidden=!el.hidden;
    if(el.hidden)return;
    const s=this.build(vehicleId);
    el.innerHTML=s?this.html(s):'';
  },
};
if(typeof window!=='undefined')window.VehicleCostStats=VehicleCostStats;

// Peran keluarga per kendaraan: catatan teks saja, bukan akun atau hak akses.
const VEH_FAMILY_FIELDS=[['pemilikNama','vehPemilikNama','Pemilik'],['pengguna','vehPengguna','Pengguna'],['pengemudi','vehPengemudi','Pengemudi'],['penanggungBiaya','vehPenanggungBiaya','Penanggung biaya']];
function _syncVehFamilyFields(v){
const anchor=document.getElementById('vehJenisFieldsWrap');
if(!document.getElementById('vehPemilikNama')){
if(!anchor||typeof anchor.insertAdjacentHTML!=='function')return;
anchor.insertAdjacentHTML('afterend',VEH_FAMILY_FIELDS.map(([,id,label])=>'<div class="fg"><label class="fl" for="'+id+'">'+label+' (opsional)</label><input class="fi" id="'+id+'" maxlength="40"></div>').join(''));
}
VEH_FAMILY_FIELDS.forEach(([key,id])=>{const el=document.getElementById(id);if(el)el.value=(v&&v[key])||'';});
}
function _applyVehFamily(target){
VEH_FAMILY_FIELDS.forEach(([key,id])=>{
const el=document.getElementById(id);
if(!el)return;
const val=String(el.value||'').trim().slice(0,40);
if(val)target[key]=val;else delete target[key];
});
}
function vehFamilyText(v){
return VEH_FAMILY_FIELDS.filter(([key])=>v&&v[key]).map(([key,,label])=>'<div class="u-fs10 u-t2">'+label+': '+escapeHtml(v[key])+'</div>').join('');
}
