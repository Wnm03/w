'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/format-tema.js'), 'utf8');
const fn = src.slice(src.indexOf('function renderDashTiles(){'));
const body = fn.slice(0, fn.indexOf('\n}\n') + 3);
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

function render(saldo, bills) {
  const el = { innerHTML: '' };
  new Function('document', 'D', 'fmt', 'escapeHtml', 'totalSaldoAkun', 'getDanaDaruratStatus', body + 'renderDashTiles();')(
    { getElementById: (id) => (id === 'dashHubTiles' ? el : null), body: { getAttribute: () => 'ringan' } },
    { bills }, (n) => 'Rp ' + n, String, () => saldo, () => ({ pct: null }),
  );
  return el.innerHTML;
}

test('saldo kurang: selisih tampil utk tagihan yang dekat / lewat', () => {
  const bills = [{ amount: 122100, nextDue: day(-1) }, { amount: 72500, nextDue: day(-1) }, { amount: 50000, nextDue: day(-1) }];
  assert.match(render(27664, bills), /Saldo kurang Rp 216936/);
});
test('tidak tampil kalau saldo cukup atau tagihan masih lebih dari 7 hari', () => {
  assert.doesNotMatch(render(300000, [{ amount: 244600, nextDue: day(0) }]), /Saldo kurang/);
  assert.doesNotMatch(render(0, [{ amount: 1000, nextDue: day(8) }]), /Saldo kurang/);
  assert.match(render(0, [{ amount: 1000, nextDue: day(7) }]), /Saldo kurang/);
});

test('susunan Beranda: tagihan, saldo, kekayaan + dana darurat, shop, mobil; tanpa kotak Tagihan/Aset', () => {
  const html = render(1000, [{ amount: 5000, nextDue: day(0) }]);
  const urut = ['Perlu dibayar', '>Saldo<', '>Kekayaan Bersih<', '>Dana Darurat<', '>Shop<', '>Mobil<'].map((k) => html.indexOf(k));
  assert.ok(urut.every((v, i) => v >= 0 && (i === 0 || v > urut[i - 1])), urut.join(','));
  assert.doesNotMatch(html, />Tagihan<|>Aset<|>Keuangan</);
});

function renderData(D, extra) {
  const el = { innerHTML: '' };
  const qa = { innerHTML: ['TambahTransaksi', 'BackupHistory', 'FocusSearch', 'OpenAI', 'DanaTitipan']
    .map((a) => '<button type="button" data-action="dashHubQa' + a + '"><span>' + a + '</span></button>').join('') };
  const names = Object.keys(extra);
  new Function('document', 'D', 'fmt', 'escapeHtml', 'totalSaldoAkun', 'getDanaDaruratStatus', ...names, body + 'renderDashTiles();')(
    { getElementById: (id) => ({ dashHubTiles: el, dashHubQuickActions: qa }[id] || null), body: { getAttribute: () => 'tile' } },
    D, (n) => 'Rp ' + n, String, () => 0, () => ({ pct: null }), ...names.map((k) => extra[k]),
  );
  return el.innerHTML;
}

test('bulan ini kosong: saldo dan shop memakai bulan lalu dengan label jelas', () => {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15).toISOString();
  const html = renderData({ cobek: [{ date: prev }] }, {
    DashboardHubOverview: { _monthTx: (o) => (o ? { inc: 700, exp: 300, count: 2 } : { inc: 0, exp: 0, count: 0 }) },
    ShopBusinessEnginePresenter: { _selfFilter: () => () => true },
    ProfitEngine: { summarize: (l) => ({ trip: l.length, omzet: 900, untung: 100 }) },
    Kekayaan: { currentNetWorth: () => 12345 },
  });
  assert.equal((html.match(/Bulan lalu \(/g) || []).length, 2);
  assert.match(html, /Masuk Rp 700/);
  assert.match(html, /1 penjualan, untung Rp 100/);
  assert.match(html, /Rp 12345/);
});

test('mobil: servis/pajak teratas; pintasan hanya Riwayat, AI, Uang Titipan', () => {
  const html = renderData({ vehicles: [{}] }, {
    VehicleRecommendationEngine: { recommendations: () => [{ type: 'fuel', message: 'bbm' }, { type: 'tax', severity: 'overdue', message: 'Pajak lewat' }] },
    VehiclePriorityScoring: { rank: (a) => a },
  });
  assert.match(html, /Sudah lewat/);
  assert.match(html, /Pajak lewat/);
  assert.match(html, /BackupHistory[\s\S]*OpenAI[\s\S]*DanaTitipan/);
  assert.doesNotMatch(html, /TambahTransaksi|FocusSearch/);
});

test('tombol Bayar per tagihan memakai markBillPaid, tanpa tombol bersarang', () => {
  const html = render(0, [{ id: 'b1', name: 'Septictank', amount: 5000, nextDue: day(0) }]);
  assert.match(html, /data-action="markBillPaid"/);
  assert.match(html, /Bayar Septictank, Rp 5000/);
  assert.doesNotMatch(html, /<button(?:(?!<\/button>)[\s\S])*<button/);
});

test('mobil: servis teratas bisa dicatat lewat markSparepartServiced', () => {
  const html = renderData({ vehicles: [{}] }, {
    VehicleRecommendationEngine: { recommendations: () => [{ type: 'service', vehicleId: 'v1', severity: 'overdue', message: 'Servis Aki' }] },
    VehiclePriorityScoring: { rank: (a) => a },
    VehicleReminder: { serviceReminders: () => [{ message: 'Servis Aki', categoryId: 'c1' }] },
  });
  assert.match(html, /data-action="markSparepartServiced"/);
  assert.match(html, /c1/);
});

test('per kendaraan: KM, bar bensin FuelCard, tombol Update KM dengan id kendaraan', () => {
  const html = renderData({ vehicles: [{}] }, {
    VehicleReminder: { _vehicles: () => [{ id: 'v1', name: 'Vario' }, { id: 'v2', name: 'Beat' }] },
    getVehicleKm: (id) => (id === 'v1' ? 1000 : 0),
    FuelCard: { _installGaugeDelegation() {}, _gaugeHtml: (id) => (id === 'v1' ? '<div class="fuelcard-gauge"></div>' : '') },
  });
  assert.match(html, /1\.000 km[\s\S]*fuelcard-gauge[\s\S]*Update KM Vario/);
  assert.match(html, /KM belum diisi[\s\S]*Bar bensin belum ada[\s\S]*Update KM Beat/);
  assert.equal((html.match(/data-action="openKmModal"/g) || []).length, 2);
});
