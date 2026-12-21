// chat-action-undo.js — S3572b: tombol "↩️ Batalkan" untuk aksi chat AI yang sudah dikonfirmasi (agen terlalu "menambah", tak bisa mengoreksi).
// Cara kerja (murni snapshot, tanpa menyentuh logika handler): sebelum handler jalan, simpan JSON tiap koleksi D yang bisa disentuh aksi chat;
// sesudahnya hanya koleksi yang BERUBAH yang diingat (before + after). Batal = kembalikan koleksi itu ke "before", asal kondisi sekarang
// MASIH sama dengan "after" (tak ada perubahan lain sejak aksi) dan aksi itu yang TERBARU (urutan LIFO). Bila tidak -> galat jelas, data tak disentuh.
// Hanya di memori (hilang saat app dimuat ulang) — sengaja: pembatalan itu untuk "salah ketik barusan", bukan riwayat.
// Dimuat SETELAH chat-action-handlers.js (pakai CHAT_ACTION_HANDLERS & _chatSaveOrRollback lewat referensi lazy).
const ChatActionUndo = {
  KEYS: ['accounts', 'bills', 'catatan', 'debts', 'ownerRegistry', 'partsStock', 'piutang', 'products', 'renovProjects', 'servisLogs', 'sparepartCats', 'targets', 'titipanCommitments', 'transactions', 'vehicles', 'wishlist'],
  SKIP_TYPES: ['refresh_referensi'], // hanya membuat draf, tak menulis data
  MAX: 5,
  UNDEF: '__undef__',
  _stack: [],

  _snap(keys) {
    const o = {};
    (keys || ChatActionUndo.KEYS).forEach((k) => {
      try { const v = D[k]; o[k] = v === undefined ? ChatActionUndo.UNDEF : JSON.stringify(v); } catch (e) { o[k] = ChatActionUndo.UNDEF; void e; }
    });
    return o;
  },

  // Jalankan handler + rekam perbedaan. Mengembalikan pesan handler (galat handler diteruskan apa adanya, tak ada rekaman).
  async run(actionId, type, data) {
    const handler = CHAT_ACTION_HANDLERS[type];
    if (ChatActionUndo.SKIP_TYPES.indexOf(type) >= 0) return handler(data);
    const before = ChatActionUndo._snap();
    const msg = await handler(data);
    try {
      const after = ChatActionUndo._snap();
      const changed = ChatActionUndo.KEYS.filter((k) => before[k] !== after[k]);
      if (changed.length) {
        const b = {}, a = {};
        changed.forEach((k) => { b[k] = before[k]; a[k] = after[k]; });
        ChatActionUndo._stack.push({ actionId: String(actionId), type, keys: changed, before: b, after: a });
        while (ChatActionUndo._stack.length > ChatActionUndo.MAX) ChatActionUndo._stack.shift();
      }
    } catch (e) { void e; }
    return msg;
  },

  _find(actionId) {
    const s = ChatActionUndo._stack;
    for (let i = s.length - 1; i >= 0; i--) if (s[i].actionId === String(actionId)) return { entry: s[i], latest: i === s.length - 1 };
    return null;
  },
  has(actionId) { return !!ChatActionUndo._find(actionId); },

  _restore(keys, snap) {
    keys.forEach((k) => {
      const raw = snap[k];
      if (raw === ChatActionUndo.UNDEF) { delete D[k]; return; }
      const val = JSON.parse(raw);
      if (k === 'transactions' && typeof FinanceTxSOT !== 'undefined' && FinanceTxSOT.replaceSnapshot) FinanceTxSOT.replaceSnapshot(val);
      else D[k] = val;
    });
  },

  undo(actionId) {
    const f = ChatActionUndo._find(actionId);
    if (!f) throw new Error('Aksi ini tidak bisa dibatalkan lagi (app dimuat ulang atau sudah dibatalkan)');
    if (!f.latest) throw new Error('Batalkan aksi yang lebih baru dulu (urutan dari yang terakhir)');
    const e = f.entry;
    const now = ChatActionUndo._snap(e.keys);
    if (e.keys.some((k) => now[k] !== e.after[k])) throw new Error('Data sudah berubah setelah aksi itu — tidak dibatalkan otomatis supaya perubahan lain tidak hilang');
    ChatActionUndo._restore(e.keys, e.before);
    const rollback = () => ChatActionUndo._restore(e.keys, e.after);
    if (typeof _chatSaveOrRollback === 'function') _chatSaveOrRollback(rollback);
    else { const ok = save(); if (ok === false) { rollback(); throw new Error('Gagal menyimpan — data dikembalikan'); } }
    ChatActionUndo._stack.splice(ChatActionUndo._stack.indexOf(e), 1);
    if (typeof refreshCurrentPage === 'function') refreshCurrentPage();
    return 'Aksi dibatalkan, data dikembalikan seperti sebelum aksi';
  },

  // S3575b: batalkan beberapa aksi sekaligus (hasil "Konfirmasi semua"), dari yang terbaru. Semua-atau-tidak: bila salah satu gagal, kondisi awal dipulihkan.
  undoMany(ids) {
    const list = (ids || []).map(String).filter((id) => ChatActionUndo.has(id));
    if (!list.length) throw new Error('Tidak ada aksi yang bisa dibatalkan lagi');
    const order = ChatActionUndo._stack.filter((e) => list.indexOf(e.actionId) >= 0).reverse();
    const saved = ChatActionUndo._stack.slice();
    const keys = []; order.forEach((e) => e.keys.forEach((k) => { if (keys.indexOf(k) < 0) keys.push(k); }));
    const pre = ChatActionUndo._snap(keys);
    try { order.forEach((e) => ChatActionUndo.undo(e.actionId)); }
    catch (err) {
      try { ChatActionUndo._restore(keys, pre); ChatActionUndo._stack = saved; if (typeof save === 'function') save(); if (typeof refreshCurrentPage === 'function') refreshCurrentPage(); } catch (e2) { void e2; }
      throw err;
    }
    return order.length;
  },

  buttonAllHtml(ids, sumId) {
    const ok = (ids || []).filter((id) => ChatActionUndo.has(id));
    if (ok.length < 2) return '';
    return '<div class="u-mt4"><button class="btn btn-ghost btn-sm" data-action="undoAllChatActions" data-args="' + escapeHtml(JSON.stringify([ok, String(sumId)])) + '">↩️ Batalkan semua (' + ok.length + ')</button></div>';
  },

  buttonHtml(actionId) {
    if (!ChatActionUndo.has(actionId)) return '';
    return '<div class="u-mt4"><button class="btn btn-ghost btn-sm" data-action="undoChatAction" data-args="' + escapeHtml(JSON.stringify([String(actionId)])) + '">↩️ Batalkan</button></div>';
  },
};
// Pembungkus global dipakai ai-chat.js (baris tak boleh bertambah: tripwire 1503) — aman bila modul ini belum termuat.
async function chatRunActionUndoable(actionId, type, data) {
  return (typeof ChatActionUndo !== 'undefined') ? ChatActionUndo.run(actionId, type, data) : CHAT_ACTION_HANDLERS[type](data);
}
function chatActionUndoAllButton(ids, sumId) { return (typeof ChatActionUndo !== 'undefined') ? ChatActionUndo.buttonAllHtml(ids, sumId) : ''; }
function chatActionUndoButton(actionId) { return (typeof ChatActionUndo !== 'undefined') ? ChatActionUndo.buttonHtml(actionId) : ''; }
// Dipanggil dinamis oleh dispatcher data-action.
// eslint-disable-next-line no-unused-vars
function undoChatAction(actionId) {
  const el = document.getElementById('chatAction_' + actionId);
  try {
    const msg = ChatActionUndo.undo(actionId);
    if (el) el.innerHTML = '<div class="u-fw700">↩️ Dibatalkan</div><div class="u-fs13 u-t2">' + escapeHtml(msg) + '</div>';
    if (typeof toast === 'function') toast('↩️ Aksi dibatalkan');
  } catch (e) {
    if (typeof toast === 'function') toast('⚠️ ' + ((e && e.message) || 'Gagal membatalkan'));
  }
}
// eslint-disable-next-line no-unused-vars
function undoAllChatActions(ids, sumId) {
  let list = ids; try { if (typeof ids === 'string') list = JSON.parse(ids); } catch (e) { void e; }
  try {
    const n = ChatActionUndo.undoMany(Array.isArray(list) ? list : []);
    (list || []).forEach((id) => { const c = document.getElementById('chatAction_' + id); if (c) c.innerHTML = '<div class="u-t2">↩️ Dibatalkan</div>'; });
    const el = document.getElementById('chatActionAll_' + sumId);
    if (el) el.innerHTML = '<div class="u-fw700">↩️ ' + n + ' aksi dibatalkan</div>';
    if (typeof toast === 'function') toast('↩️ ' + n + ' aksi dibatalkan');
  } catch (e) {
    if (typeof toast === 'function') toast('⚠️ ' + ((e && e.message) || 'Gagal membatalkan'));
  }
}
if (typeof window !== 'undefined') { window.ChatActionUndo = ChatActionUndo; window.undoChatAction = undoChatAction; window.undoAllChatActions = undoAllChatActions; }
