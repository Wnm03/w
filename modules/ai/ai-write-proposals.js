// ai-write-proposals.js — S3438: alat `propose_action` untuk Agen AI (Claude/Gemini/OpenAI-compat).
// KENAPA: alat ini TIDAK menulis apa pun. Ia hanya memvalidasi lalu menampung usulan; kartu konfirmasi di ai-chat.js
// (jalur _pendingChatActions yang sama dengan blok [[ACTION]]) tetap satu-satunya pintu tulis, jadi pengguna selalu mengetuk Konfirmasi.
// Satu sumber kebenaran: tipe & field diturunkan dari CHAT_ACTION_EDIT_FIELDS (chat-action-handlers.js), bukan daftar ganda.
// Ketergantungan global (runtime, bukan saat parse): D, CHAT_ACTION_EDIT_FIELDS, CHAT_ACTION_MAX_PER_REPLY.
const AIWriteProposals = (function () {
  'use strict';
  const NAME = 'propose_action';
  const MAX_NUM = 1e13;      // tolak 1e308/Infinity; nominal rupiah realistis jauh di bawah ini
  const MAX_TEXT = 500;
  // Field wajib per tipe (selaras dengan validasi handler; ini hanya pagar awal agar kartu tidak berisi usulan kosong).
  const REQUIRED = {
    add_transaksi: ['amount', 'category'], add_tagihan: ['name', 'amount', 'nextDue'], add_piutang: ['name', 'amount'],
    add_utang: ['name', 'amount'], pay_tagihan: ['name'], pay_piutang: ['name'], add_titipan: ['ownerName', 'amount'],
    add_renov_proyek: ['name'], add_renov_item: ['projectName', 'name', 'harga'], add_stok_cobek: ['productName', 'qty'],
    add_servis: ['vehicleName', 'item', 'cost'], add_target: ['name', 'amount'], add_catatan_anak: ['text'], add_wishlist: ['name', 'price'],
    refresh_referensi: ['jenis'],
  };
  let _list = [];
  const _seen = new Set();

  const fields = () => (typeof CHAT_ACTION_EDIT_FIELDS !== 'undefined' && CHAT_ACTION_EDIT_FIELDS) || {};
  const maxPer = () => (typeof CHAT_ACTION_MAX_PER_REPLY === 'number' ? CHAT_ACTION_MAX_PER_REPLY : 20);
  const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();

  function validDate(s) { // tolak 2026-02-31: bentuk harus YYYY-MM-DD DAN kembali sama setelah dibulatkan Date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }

  function neutralSpec() {
    const E = fields(), types = Object.keys(E), props = {};
    types.forEach((t) => E[t].forEach((f) => {
      if (!props[f.key]) props[f.key] = f.type === 'number' ? { type: 'number' } : { type: 'string', description: f.type === 'date' ? 'YYYY-MM-DD' : undefined };
      if (props[f.key].description === undefined) delete props[f.key].description;
    }));
    return {
      name: NAME,
      description: 'Usulkan SATU aksi tulis (tidak langsung disimpan; pengguna harus mengetuk Konfirmasi). Isi data sesuai tipe. Nama tagihan/piutang/akun/proyek/kendaraan harus persis seperti di aplikasi.',
      parameters: { type: 'object', properties: { type: { type: 'string', enum: types }, data: { type: 'object', properties: props } }, required: ['type', 'data'] },
    };
  }

  // Format `tools` OpenAI-compat (ChatGPT/Groq/OpenRouter); konversi lewat adaptor S3436 agar ai-chat.js tidak menyentuh adaptor langsung.
  function openaiSpec() {
    const n = neutralSpec();
    if (typeof AIToolAdapters !== 'undefined' && AIToolAdapters) return AIToolAdapters.toOpenAI([n]);
    return [{ type: 'function', function: { name: n.name, description: n.description, parameters: n.parameters } }];
  }

  function propose(args) {
    const E = fields();
    const type = args && args.type, raw = args && args.data;
    if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(E, type)) return { error: 'tipe aksi tidak dikenal' };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'data harus objek' };
    if (_list.length >= maxPer()) return { error: 'terlalu banyak usulan dalam satu balasan (maks ' + maxPer() + ')' };
    const spec = {}; E[type].forEach((f) => { spec[f.key] = f; });
    const data = {};
    for (const k of Object.keys(raw)) {
      const f = spec[k]; if (!f) continue; // kunci di luar skema dibuang diam-diam (bukan galat) agar model tak tersandung
      let v = raw[k]; if (v === '' || v == null) continue;
      if (f.type === 'number') {
        v = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MAX_NUM) return { error: 'nominal "' + k + '" tidak valid' };
      } else {
        if (typeof v !== 'string') return { error: 'field "' + k + '" harus teks' };
        v = v.trim().slice(0, MAX_TEXT);
        if (f.type === 'date' && !validDate(v)) return { error: 'tanggal "' + k + '" harus YYYY-MM-DD yang valid' };
      }
      data[k] = v;
    }
    if (type === 'refresh_referensi' && data.jenis !== 'emas_zakat' && data.jenis !== 'bbm') return { error: 'jenis harus "emas_zakat" atau "bbm"' };
    for (const k of REQUIRED[type] || []) {
      const isNum = spec[k] && spec[k].type === 'number';
      if (data[k] == null || (isNum && !(data[k] > 0))) return { error: 'field wajib "' + k + '" kosong/tidak valid' };
    }
    // Rujukan nama dicocokkan ke data aplikasi dengan pencocokan bersama handler (chatNameMatches: typo kecil/singkatan ok): model tidak boleh mengarang
    // tagihan/akun yang tak ada; ambigu = galat berisi kandidat (agen bertanya ke user); satu cocok = nama dikanonkan ke nama di aplikasi.
    const Dd = (typeof D !== 'undefined' && D) || {};
    const canon = (arr, pick, field, label) => {
      const v = data[field]; if (!v) return null;
      const hit = typeof chatNameMatches === 'function' ? chatNameMatches(arr, pick, v) : (arr || []).filter((x) => x && norm(pick(x)) === norm(v));
      if (hit.length === 1) { data[field] = pick(hit[0]); return null; }
      if (hit.length > 1) return { error: label + ' \"' + v + '\" ambigu: ' + hit.slice(0, 6).map(pick).join(', ') + ' — tanyakan ke user yang mana' };
      return { error: label + ' \"' + v + '\" tidak ditemukan' };
    };
    const refChecks = [
      type === 'pay_tagihan' && ((arr) => canon(arr, (x) => x.name, 'name', 'tagihan'))(Dd.bills),
      type === 'pay_piutang' && ((arr) => canon(arr, (x) => x.name, 'name', 'piutang belum lunas'))((Dd.piutang || []).filter((x) => x && !x.lunas)),
      data.accountName && canon(Dd.accounts, (x) => x.name, 'accountName', 'akun'),
      data.projectName && canon(Dd.renovProjects, (x) => x.name, 'projectName', 'proyek'),
      data.vehicleName && canon(Dd.vehicles, (x) => x.name, 'vehicleName', 'kendaraan'),
    ];
    for (const e of refChecks) if (e && e.error) return e;
    // Pemilik titipan: add_titipan boleh membuat pemilik baru; tipe lain memakai pemilik yang SUDAH ada (resolver handler = satu sumber kebenaran).
    if (data.ownerName && type !== 'add_titipan' && typeof _chatResolveOwnerId === 'function') {
      try { _chatResolveOwnerId(data.ownerName); } catch (e) { return { error: String((e && e.message) || 'pemilik tidak dikenali').slice(0, 200) }; }
    }
    const key = type + '|' + Object.keys(data).sort().map((k) => k + '=' + norm(data[k])).join('&');
    if (_seen.has(key)) return { status: 'sudah_diusulkan', note: 'usulan identik sudah ada' };
    _seen.add(key);
    const id = 'p' + (_list.length + 1);
    _list.push({ type, data });
    return { status: 'menunggu_konfirmasi', id };
  }

  // Dipanggil sekali per balasan: mengosongkan penampung. `dedupe` membuang usulan yang sudah ada dari blok [[ACTION]] (jalur ganda).
  function take(existing) {
    const out = _list.slice(); _list = []; _seen.clear();
    const k = (a) => a.type + '|' + Object.keys(a.data || {}).sort().map((x) => x + '=' + norm(a.data[x])).join('&');
    const have = new Set((existing || []).map(k));
    return out.filter((a) => !have.has(k(a)));
  }
  // Gabungkan usulan alat (r.proposals) ke hasil extractChatActions (blok [[ACTION]]): tanpa duplikat, tanpa melewati batas per balasan.
  function merge(actions, proposals) {
    const k = (a) => a.type + '|' + Object.keys(a.data || {}).sort().map((x) => x + '=' + norm(a.data[x])).join('&');
    const have = new Set(actions.map(k));
    (Array.isArray(proposals) ? proposals : []).forEach((p) => {
      if (p && actions.length < maxPer() && !have.has(k(p))) { actions.push(p); have.add(k(p)); }
    });
    return actions;
  }
  function reset() { _list = []; _seen.clear(); }
  return { NAME, neutralSpec, openaiSpec, propose, take, merge, reset, validDate, REQUIRED };
})();
if (typeof window !== 'undefined') window.AIWriteProposals = AIWriteProposals;
