// ride-ui.js — RideUI (S525, "Ride UI Foundation"). HARD SCOPE sesi ini:
// PRESENTER/orkestrasi tipis yang menyatukan 3 fondasi ride yang sudah ada
// (S522 RideActivityMetrics, S523 RideGpsRecorder, S524 RideStorage) jadi
// satu alur start/pause/resume/stop/recover yang bisa dipakai UI — TIDAK
// ADA rumus/persistence/GPS-lifecycle baru di sini, 100% REUSE 3 modul
// tsb apa adanya.
//
// TIDAK ADA di file ini (sengaja, sesuai scope S525):
//   - 0 perubahan ke modules/vehicle/ride-activity-metrics.js (S522),
//     ride-gps-recorder.js (S523), ride-storage.js (S524) — reuse murni.
//   - 0 perubahan ke TripEngine/LogisticsEngine/vehicle-core/fuel/
//     maintenance/Map/Route/History/Analytics.
//   - 0 perubahan ke index.html/app_production.html/MODAL_HTML/build.js/
//     modules/shared/modals.js — lihat catatan "WIRING STATUS" di bawah.
//
// WIRING STATUS (tab 'jalan'): tab id `jalan` di setCnTab()
// (modules/vehicle/vehicle-core.js) sudah lama jadi "dead id" (tidak ada
// pane #cnTab-jalan di index.html/app_production.html — dicatat eksplisit
// di komentar setCnTab() sblm sesi ini). Menyalakan tab itu perlu markup
// HTML baru + entri MODAL_HTML baru, yang wajib divalidasi lewat
// `node scripts/build.js` (lint drift index/MODAL_HTML). Build itu SUDAH
// GAGAL di baseline sebelum sesi ini disentuh sama sekali, gara-gara drift
// versi pre-existing di modules/shared/modals.js (MODAL_VERSION tidak
// sinkron thd versi lain) — bukan sesuatu yang dibuat sesi ini. Sesuai
// instruksi sesi ("Jangan sentuh modals.js" + "Build blocker" -> revert
// wiring yang tidak terverifikasi), markup HTML/tab wiring TIDAK
// disertakan sesi ini — RideUI ini murni presenter module yang siap
// dipanggil dari markup manapun nanti (data-action="RideUI.start"/
// "RideUI.pause"/dst, pola sama persis FuelTankProfileUI/VehicleCatalogUI)
// begitu blocker modals.js sudah diperbaiki di sesi lain & build bisa
// diverifikasi ulang.
//
// PRINSIP UMUM:
//   - render() SELALU guard `document.getElementById(...)` (bisa null,
//     krn pane belum ada di markup — lihat WIRING STATUS di atas), TIDAK
//     PERNAH throw kalau elemen target belum ada.
//   - Semua dependency modul lain dicek `typeof X !== 'undefined'` dulu
//     (pola sama semua UI module lain di repo ini) — RideUI tidak pernah
//     throw kalau salah satu dari RideActivityMetrics/RideGpsRecorder/
//     RideStorage belum ter-load.
//   - rideId dibuat oleh CALLER (RideUI), BUKAN oleh RideStorage (sesuai
//     kontrak S524 §6) — lihat _genRideId().
//   - RideStorage session contract HANYA {rideId,status,startedAt,endedAt,
//     updatedAt} (lihat validateSession() ride-storage.js) — vehicleId
//     TIDAK ikut dipersist ke RideStorage (di luar kontrak S524), disimpan
//     di state runtime RideUI saja.
//   - Trackpoint dari RideGpsRecorder TIDAK punya rideId/sequence (kontrak
//     S522/S523 murni) — RideUI yang menempelkan rideId+sequence sebelum
//     diteruskan ke RideStorage.saveTrackpoint (kontrak S524).
//   - Storage write per trackpoint fire-and-forget dari sisi caller GPS
//     (tidak boleh block callback watchPosition), tapi promise-nya selalu
//     disimpan di `_lastWrite` supaya test/caller lain bisa `await` sampai
//     tulis storage selesai kalau perlu determinism.
//   - Ride yang gagal di-recover (mis. storage error) TIDAK PERNAH bikin
//     RideUI throw — selalu balik `{ok:false,error}` + toast, sama pola
//     semua UI module lain.

'use strict';

const RideUI = {

// --- state runtime (bukan D, bukan persisted langsung — lihat catatan
// vehicleId di atas) --------------------------------------------------
_recorder: null,
_state: {
  rideId: null,
  vehicleId: null,
  status: 'IDLE', // IDLE | RECORDING | PAUSED | STOPPED
  startedAt: null,
  endedAt: null,
  sequence: 0,
  lastError: null,
  summary: null,
},
_lastWrite: null, // promise tulis storage terakhir (trackpoint/session) — awaitable
_segments: [], // index trackpoint awal tiap segmen (jeda tidak dihitung sebagai jarak)
_activeMs: 0,
_activeSince: null,
_timer: null,
_wakeLock: null,
_historyToken: 0,

// _nowFn — dipisah supaya test bisa override determinstic (bukan
// Date.now() langsung dipanggil di seluruh file), pola umum dipakai utk
// modul yang butuh timestamp tapi harus dites deterministic.
_nowFn: () => Date.now(),

_genRideId() {
  return 'ride_' + this._nowFn() + '_' + Math.random().toString(36).slice(2, 8);
},

_vehicles() {
  return (typeof D !== 'undefined' && D.vehicles) ? D.vehicles : [];
},

_vehicle(vehicleId) {
  return this._vehicles().find((v) => v.id === vehicleId) || null;
},

_modulesReady() {
  return typeof RideGpsRecorder !== 'undefined'
    && typeof RideStorage !== 'undefined'
    && typeof RideActivityMetrics !== 'undefined';
},

_toast(msg) {
  if (typeof toast === 'function') toast(msg);
},

// getState() — defensive copy shallow, pola sama getTrackpoints()
// RideGpsRecorder/getRide() RideStorage (caller tidak bisa mutate state
// internal RideUI secara tidak sengaja).
getState() {
  return { ...this._state };
},

// --- lifecycle: start/pause/resume/stop -------------------------------

// start(vehicleId?) — mulai rekaman baru. vehicleId opsional (boleh null
// kalau UI belum kasih pilihan kendaraan); kalau diisi, divalidasi
// terhadap D.vehicles (0 rekaman untuk kendaraan yang tidak ada).
start(vehicleId) {
  // tombol Mulai tidak mengirim argumen -> pakai kendaraan yang sedang dipilih
  if (typeof vehicleId !== 'string') {
    vehicleId = (typeof curVehicleId !== 'undefined' && this._vehicle(curVehicleId)) ? curVehicleId : null;
  }
  if (this._state.status === 'RECORDING' || this._state.status === 'PAUSED') {
    return { ok: false, error: { code: 'ALREADY_ACTIVE', message: 'ride lain sedang berjalan' } };
  }
  if (!this._modulesReady()) {
    this._toast('⚠️ Modul Ride belum lengkap dimuat');
    return { ok: false, error: { code: 'MODULE_MISSING', message: 'RideGpsRecorder/RideStorage/RideActivityMetrics belum ter-load' } };
  }
  if (vehicleId && !this._vehicle(vehicleId)) {
    this._toast('⚠️ Kendaraan tidak ditemukan');
    return { ok: false, error: { code: 'VEHICLE_NOT_FOUND', message: 'vehicleId tidak ditemukan di D.vehicles' } };
  }

  const rideId = this._genRideId();
  const now = this._nowFn();
  this._recorder = RideGpsRecorder.create({
    enableHighAccuracy: true,
    maximumAge: 0,
    onTrackpoint: (point) => this._onTrackpoint(point),
    onError: (err) => this._onRecorderError(err),
    onStateChange: () => { /* state RideUI sendiri yang jadi source of truth, bukan echo recorder */ },
  });

  const result = this._recorder.start();
  if (!result.ok) {
    this._state = { ...this._state, rideId: null, vehicleId: vehicleId || null, status: 'IDLE', lastError: result.error };
    this._toast('⚠️ Gagal mulai rekam: ' + ((result.error && result.error.message) || 'unknown'));
    this.render();
    return result;
  }

  this._state = {
    rideId,
    vehicleId: vehicleId || null,
    status: 'RECORDING',
    startedAt: now,
    endedAt: null,
    sequence: 0,
    lastError: null,
    summary: null,
  };
  this._segments = [0];
  this._activeMs = 0;
  this._activeSince = now;
  this._startTicking();

  this._lastWrite = RideStorage.createRide({
    rideId, status: 'RECORDING', startedAt: now, endedAt: null, updatedAt: now, vehicleId,
  }).catch((e) => { this._state.lastError = { code: e.code || 'STORAGE_ERROR', message: e.message }; });

  this._toast('🚴 Rekaman perjalanan dimulai');
  this.render();
  return { ok: true, rideId };
},

// _onTrackpoint(rawPoint) — callback dari RideGpsRecorder (kontrak
// S522/S523, TANPA rideId/sequence) -> tempelkan rideId+sequence lalu
// persist via RideStorage.saveTrackpoint (kontrak S524). Sequence dijaga
// selalu naik walau storage gagal (retry sequence yang sama akan bentrok
// primary key kalau di-retry manual — bukan tanggung jawab sesi ini).
_onTrackpoint(rawPoint) {
  if (this._state.status !== 'RECORDING') return; // trackpoint basi (race pause/stop), diabaikan
  this._state.lastError = null; // titik masuk lagi -> pesan GPS lama dihapus
  const point = { ...rawPoint, rideId: this._state.rideId, sequence: this._state.sequence };
  this._state.sequence += 1;
  this._lastWrite = RideStorage.saveTrackpoint(point).catch((e) => {
    this._state.lastError = { code: e.code || 'STORAGE_ERROR', message: e.message };
  });
  this.render();
},

_onRecorderError(err) {
  const pesan = {
    PERMISSION_DENIED: 'Izin lokasi ditolak. Aktifkan izin lokasi untuk aplikasi ini, lalu mulai lagi.',
    POSITION_UNAVAILABLE: 'Sinyal GPS tidak tersedia. Pastikan lokasi HP aktif.',
    TIMEOUT: 'GPS terlalu lama merespons.',
  }[err && err.code];
  this._state.lastError = pesan ? { ...err, message: pesan } : err;
  this.render();
},

// pause() — jeda rekaman GPS (recorder RECORDING->PAUSED), trackpoints
// yang sudah terekam TETAP tersimpan (0 clear). Session storage
// di-touch (updatedAt) tapi status TETAP 'RECORDING' pada state RideUI
// diganti 'PAUSED' — session storage disamakan status-nya juga (lihat
// _touchSession()), TIDAK ada state baru di luar yang sudah didukung
// storage.
pause() {
  if (!this._recorder || this._state.status !== 'RECORDING') {
    return { ok: false, error: { code: 'INVALID_STATE', message: `cannot pause() from status ${this._state.status}` } };
  }
  const result = this._recorder.pause();
  if (!result.ok) {
    this._state.lastError = result.error;
    this.render();
    return result;
  }
  this._state.status = 'PAUSED';
  this._activeMs = this._activeNow();
  this._activeSince = null;
  this._stopTicking();
  this._touchSession();
  this.render();
  return { ok: true };
},

// resume() — lanjut rekaman GPS (PAUSED->RECORDING), trackpoints lama
// dipertahankan (RideGpsRecorder.resume() sendiri tidak reset points).
resume() {
  if (!this._recorder || this._state.status !== 'PAUSED') {
    return { ok: false, error: { code: 'INVALID_STATE', message: `cannot resume() from status ${this._state.status}` } };
  }
  const result = this._recorder.resume();
  if (!result.ok) {
    this._state.lastError = result.error;
    this.render();
    return result;
  }
  this._state.status = 'RECORDING';
  this._segments.push(this._recorder.getTrackpoints().length);
  this._activeSince = this._nowFn();
  this._startTicking();
  this._touchSession();
  this.render();
  return { ok: true };
},

// stop() — selesaikan rekaman: hentikan GPS, hitung summary via
// RideActivityMetrics dari trackpoints yang sudah direkam recorder
// (defensive copy, bukan baca ulang dari storage — deterministic & 0
// round-trip tambahan), lalu update session storage jadi status
// 'STOPPED' + endedAt. Aman dipanggil dari RECORDING maupun PAUSED
// (sama seperti RideGpsRecorder.stop() sendiri, idempotent kalau
// dipanggil berkali-kali stlh STOPPED).
stop() {
  if (!this._recorder || (this._state.status !== 'RECORDING' && this._state.status !== 'PAUSED')) {
    return { ok: false, error: { code: 'INVALID_STATE', message: `cannot stop() from status ${this._state.status}` } };
  }
  this._recorder.stop();
  const points = this._recorder.getTrackpoints();
  const endedAt = this._nowFn();
  const summary = this._liveSummary(points);
  this._activeMs = this._activeNow();
  this._activeSince = null;
  this._stopTicking();

  this._state.status = 'STOPPED';
  this._state.endedAt = endedAt;
  this._state.summary = summary;

  this._lastWrite = RideStorage.updateRide({
    rideId: this._state.rideId, status: 'STOPPED', startedAt: this._state.startedAt, endedAt, updatedAt: endedAt,
    vehicleId: this._state.vehicleId, summary,
  }).then(() => this.renderHistory()).catch((e) => { this._state.lastError = { code: e.code || 'STORAGE_ERROR', message: e.message }; });

  this._toast('🏁 Rekaman perjalanan selesai');
  this.render();
  return { ok: true, summary };
},

// discard() — batalkan ride yang sedang berjalan/di-pause TANPA
// menyimpan summary: stop recorder, hapus ride+trackpoints dari storage
// (RideStorage.deleteRide, sudah menghapus dua object store sekaligus),
// lalu reset state ke IDLE. Beda dari stop(): tidak pernah menghitung
// summary, ride dianggap tidak pernah terjadi.
discard() {
  if (!this._state.rideId) {
    return { ok: false, error: { code: 'INVALID_STATE', message: 'tidak ada ride aktif' } };
  }
  const rideId = this._state.rideId;
  if (this._recorder) this._recorder.stop();
  this._lastWrite = RideStorage.deleteRide(rideId).catch((e) => {
    this._state.lastError = { code: e.code || 'STORAGE_ERROR', message: e.message };
  });
  this._resetState();
  this._toast('🗑 Rekaman perjalanan dibatalkan');
  this.render();
  return { ok: true };
},

_resetState() {
  this._stopTicking();
  this._activeMs = 0;
  this._activeSince = null;
  this._segments = [];
  this._recorder = null;
  this._state = {
    rideId: null, vehicleId: null, status: 'IDLE', startedAt: null,
    endedAt: null, sequence: 0, lastError: null, summary: null,
  };
},

_touchSession() {
  if (!this._modulesReady() || !this._state.rideId) return;
  const now = this._nowFn();
  this._lastWrite = RideStorage.updateRide({
    rideId: this._state.rideId, status: this._state.status, startedAt: this._state.startedAt,
    endedAt: this._state.endedAt, updatedAt: now, vehicleId: this._state.vehicleId,
  }).catch((e) => { this._state.lastError = { code: e.code || 'STORAGE_ERROR', message: e.message }; });
},

// _computeSummary(points) — 100% REUSE RideActivityMetrics (S522), 0
// rumus baru. Semua field selalu angka (safe default 0/null bawaan
// RideActivityMetrics sendiri, lihat catatan header modul itu).
_computeSummary(points) {
  return {
    distanceKm: RideActivityMetrics.calculateTotalDistanceKm(points),
    durationSec: RideActivityMetrics.calculateDurationSec(points),
    movingTimeSec: RideActivityMetrics.calculateMovingTimeSec(points),
    stoppedTimeSec: RideActivityMetrics.calculateStoppedTimeSec(points),
    averageSpeedKmh: RideActivityMetrics.calculateAverageSpeedKmh(points),
    maxSpeedKmh: RideActivityMetrics.calculateMaxSpeedKmh(points),
    elevationGainM: RideActivityMetrics.calculateElevationGainM(points),
    elevationLossM: RideActivityMetrics.calculateElevationLossM(points),
    boundingBox: RideActivityMetrics.calculateBoundingBox(points),
    pointCount: points.length,
  };
},

// --- recovery (§12 brief ride-storage.js: "storage cuma detect &
// return, keputusan resume/stop/finalize milik layer berikutnya" — RideUI
// ADALAH layer itu) ------------------------------------------------------

// checkRecoverable() — daftar ride berstatus RECORDING yang belum
// di-finalisasi (mis. app ditutup paksa saat rekaman). TIDAK PERNAH throw
// (reject storage -> [] aman), TIDAK mutate apa pun.
//
// CATATAN vehicleId: RideStorage session contract (§5 brief S524, lihat
// validateSession() ride-storage.js) HANYA {rideId,status,startedAt,
// endedAt,updatedAt} — vehicleId TIDAK ikut dipersist (lihat catatan
// header file ini). Akibatnya checkRecoverable() TIDAK BISA difilter per
// kendaraan sesi ini — selalu mengembalikan SEMUA ride recoverable lintas
// kendaraan. Filter per-vehicleId butuh perluasan kontrak storage S524
// (di luar scope S525, sengaja tidak dikerjakan di sini).
// Buang titik tak akurat & goyangan GPS saat diam (< 8 m dari titik terpakai sebelumnya).
_cleanPoints(points) {
  const out = [];
  points.forEach((p) => {
    if (typeof p.accuracy === 'number' && p.accuracy > 50) return;
    const last = out[out.length - 1];
    if (last && RideActivityMetrics.calculateDistanceMeters([last, p]) < 8) return;
    out.push(p);
  });
  return out;
},

_activeNow() {
  return this._activeMs + (this._activeSince === null ? 0 : Math.max(0, this._nowFn() - this._activeSince));
},

// Ringkasan perjalanan: jarak per segmen (jeda tidak dihitung), durasi = waktu aktif (bukan jarak antar titik GPS).
_liveSummary(points) {
  const segments = this._segments.length ? this._segments : [0];
  const base = this._computeSummary(points);
  let km = 0;
  segments.forEach((from, i) => {
    km += RideActivityMetrics.calculateTotalDistanceKm(this._cleanPoints(points.slice(from, segments[i + 1])));
  });
  const durationSec = this._activeNow() / 1000;
  return {
    ...base,
    distanceKm: km,
    durationSec,
    averageSpeedKmh: durationSec > 0 ? km / (durationSec / 3600) : 0,
  };
},

_startTicking() {
  this._stopTicking();
  if (typeof document !== 'undefined' && typeof setInterval === 'function') {
    this._timer = setInterval(() => this.render(), 1000);
    if (this._timer && typeof this._timer.unref === 'function') this._timer.unref();
  }
  this._keepAwake();
},

_stopTicking() {
  if (this._timer !== null) clearInterval(this._timer);
  this._timer = null;
  if (this._wakeLock) { this._wakeLock.release().catch(() => {}); this._wakeLock = null; }
},

// GPS di browser berhenti kalau layar mati -> tahan layar menyala selama merekam.
_keepAwake() {
  if (typeof navigator === 'undefined' || !navigator.wakeLock) return;
  navigator.wakeLock.request('screen').then((lock) => {
    if (this._state.status !== 'RECORDING') { lock.release().catch(() => {}); return; }
    this._wakeLock = lock;
  }).catch(() => {});
  if (!this._visibilityBound && typeof document !== 'undefined' && document.addEventListener) {
    this._visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this._state.status === 'RECORDING') this._keepAwake();
    });
  }
},

_formatDuration(sec) {
  const s = Math.round(sec);
  if (s < 60) return s + ' dtk';
  const m = Math.floor(s / 60);
  return m < 60 ? m + ' mnt ' + (s % 60) + ' dtk' : Math.floor(m / 60) + ' jam ' + (m % 60) + ' mnt';
},

async renderHistory() {
  const box = (typeof document !== 'undefined') ? document.getElementById('rideHistoryList') : null;
  if (!box || typeof RideStorage === 'undefined') return;
  const token = ++this._historyToken;
  let rides;
  try { rides = await RideStorage.listRides(); } catch (e) { box.textContent = 'Riwayat tidak bisa dibaca.'; return; }
  rides = rides.filter((r) => !(r.rideId === this._state.rideId && r.status !== 'STOPPED'))
    .sort((a, b) => b.startedAt - a.startedAt).slice(0, 20);
  const rows = [];
  for (const r of rides) {
    let sum = r.summary;
    if (!sum) {
      try { sum = this._computeSummary(await RideStorage.getTrackpoints(r.rideId)); } catch (e) { sum = null; }
    }
    const v = this._vehicle(r.vehicleId);
    const when = new Date(r.startedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const info = (sum ? sum.distanceKm.toFixed(2) + ' km · ' + this._formatDuration(sum.durationSec) : '-') + (v ? ' · ' + v.name : '');
    const unfinished = r.status !== 'STOPPED';
    const btn = (action, label) => '<button type="button" class="btn btn-ghost btn-sm" style="min-height:44px" data-action="' + action + '" data-args=\'["' + escapeHtml(r.rideId) + '"]\'>' + label + '</button>';
    rows.push('<div class="u-flex u-jcb u-aic u-gap6" style="padding:8px 0;border-top:1px solid var(--border)"><div><div class="u-fs13 u-fw700">' + escapeHtml(when) + (unfinished ? ' · belum selesai' : '') + '</div><div class="u-fs11 u-t2">' + escapeHtml(info) + '</div></div><div class="u-flex u-gap6">'
      + (unfinished ? btn('RideUI.finishOld', 'Simpan') : '') + btn('RideUI.removeRide', 'Hapus') + '</div></div>');
  }
  if (token !== this._historyToken) return; // render yang lebih baru sudah jalan
  box.innerHTML = rows.join('') || '<div class="u-fs12 u-t2">Belum ada perjalanan tersimpan.</div>';
},

async finishOld(rideId) {
  await this.finalizeRecovered(rideId);
  await this.renderHistory();
},

async removeRide(rideId) {
  if (typeof confirm === 'function' && !(await this._confirm('Hapus perjalanan ini?'))) return;
  await this.discardRecovered(rideId);
  await this.renderHistory();
},

_confirm(msg) {
  if (typeof askConfirm === 'function') return askConfirm(msg);
  return Promise.resolve(confirm(msg));
},

async checkRecoverable() {
  if (typeof RideStorage === 'undefined') return [];
  try {
    return await RideStorage.getRecoverableRides();
  } catch (e) {
    return [];
  }
},

// finalizeRecovered(rideId) — untuk ride yang ditemukan checkRecoverable():
// GPS recorder LAMA sudah hilang (reload halaman), jadi tidak bisa
// "resume" watch asli — pilihan yang tersedia cuma finalize (hitung
// summary dari trackpoints yang SUDAH tersimpan di storage, tandai
// STOPPED) atau discardRecovered() (hapus). 0 GPS baru dimulai di sini.
async finalizeRecovered(rideId) {
  if (!this._modulesReady()) {
    this._toast('⚠️ Modul Ride belum lengkap dimuat');
    return { ok: false, error: { code: 'MODULE_MISSING' } };
  }
  try {
    const points = await RideStorage.getTrackpoints(rideId);
    const ride = await RideStorage.getRide(rideId);
    if (!ride) {
      this._toast('⚠️ Ride tidak ditemukan');
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }
    const summary = this._computeSummary(points);
    const endedAt = this._nowFn();
    const updated = await RideStorage.updateRide({
      rideId, status: 'STOPPED', startedAt: ride.startedAt, endedAt, updatedAt: endedAt,
      vehicleId: ride.vehicleId,
    });
    this._toast('🏁 Rekaman perjalanan lama diselesaikan');
    return { ok: true, summary, ride: updated };
  } catch (e) {
    this._state.lastError = { code: e.code || 'STORAGE_ERROR', message: e.message };
    this._toast('⚠️ Gagal menyelesaikan rekaman lama');
    return { ok: false, error: this._state.lastError };
  }
},

// discardRecovered(rideId) — hapus ride+trackpoints lama tanpa finalize.
async discardRecovered(rideId) {
  if (typeof RideStorage === 'undefined') {
    return { ok: false, error: { code: 'MODULE_MISSING' } };
  }
  try {
    await RideStorage.deleteRide(rideId);
    this._toast('🗑 Rekaman perjalanan lama dihapus');
    return { ok: true };
  } catch (e) {
    this._state.lastError = { code: e.code || 'STORAGE_ERROR', message: e.message };
    this._toast('⚠️ Gagal menghapus rekaman lama');
    return { ok: false, error: this._state.lastError };
  }
},

// --- render (pure DOM sync, 0 logic baru — semua angka dari state/summary
// yang sudah dihitung method lain) --------------------------------------

// render() — sinkron elemen DOM (kalau ADA — lihat catatan "WIRING
// STATUS" di header file, pane #cnTab-jalan belum ada di markup sesi ini)
// dengan state berjalan. SELALU guard getElementById null, TIDAK PERNAH
// throw kalau target belum ada di markup.
render() {
  const s = this._state;
  const set = (id, text) => {
    const el = (typeof document !== 'undefined') ? document.getElementById(id) : null;
    if (el) el.textContent = text;
  };
  const toggle = (id, show) => {
    const el = (typeof document !== 'undefined') ? document.getElementById(id) : null;
    if (el && el.classList && typeof el.classList.toggle === 'function') el.classList.toggle('u-dnone', !show);
  };

  set('rideStatusText', this._statusLabel(s.status));
  toggle('rideStartBtn', s.status === 'IDLE' || s.status === 'STOPPED');
  toggle('ridePauseBtn', s.status === 'RECORDING');
  toggle('rideResumeBtn', s.status === 'PAUSED');
  toggle('rideStopBtn', s.status === 'RECORDING' || s.status === 'PAUSED');
  toggle('rideDiscardBtn', s.status === 'RECORDING' || s.status === 'PAUSED');

  const live = (s.status === 'RECORDING' || s.status === 'PAUSED') && this._recorder;
  const sum = live ? this._liveSummary(this._recorder.getTrackpoints()) : s.summary;
  set('rideDistanceText', (sum ? sum.distanceKm : 0).toFixed(2) + ' km');
  set('rideDurationText', this._formatDuration(sum ? sum.durationSec : 0));
  set('rideAvgSpeedText', (sum ? sum.averageSpeedKmh : 0).toFixed(1) + ' km/j');
  set('rideMaxSpeedText', (sum ? sum.maxSpeedKmh : 0).toFixed(1) + ' km/j');
  set('rideErrorText', s.lastError ? (s.lastError.message || String(s.lastError.code || '')) : '');
},

_statusLabel(status) {
  switch (status) {
    case 'RECORDING': return '🔴 Merekam';
    case 'PAUSED': return '⏸ Dijeda';
    case 'STOPPED': return '✅ Selesai';
    default: return 'Siap merekam';
  }
},

};

// pola fix sama persis window.FuelTankProfileUI di fuel-tank-profile-ui.js
// — tanpa baris ini, data-action="RideUI.start"/"RideUI.pause"/dst tidak
// pernah ditemukan lewat window.<path> walau const-nya sudah ada di scope
// module (top-level `const` hasil concat TIDAK otomatis jadi properti
// window, beda dari `var`/function declaration).
if (typeof RideUI !== 'undefined') window.RideUI = RideUI;
