// shop-opname.js — S3613: UI stok opname di atas ShopSotGovernance (startOpname/countOpname/approveOpname).
// Stok hanya berubah lewat approveOpname (ProductRepository + ledger). Selisih ledger bersifat read-only.
const ShopOpname = {
  _esc(v) { return typeof escapeHtml === 'function' ? escapeHtml(String(v)) : String(v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'); },
  _draft() { return (D.shopStockOpnames || []).filter((o) => o && o.status === 'COUNTING').slice(-1)[0] || null; },
  _fail(msg) { toast('⚠️ ' + msg); return { ok: false, reason: msg }; },
  // Semua perubahan opname atomik terhadap kegagalan simpan.
  _persist(mutate) {
    const keys = ['products', 'shopInventoryLedger', 'shopStockAdjustments', 'shopStockOpnames', 'shopAuditTrail'];
    const snap = keys.map((k) => JSON.stringify(D[k] || []));
    const restore = () => keys.forEach((k, i) => { D[k] = JSON.parse(snap[i]); });
    try {
      const r = mutate();
      if (!r || !r.ok) { restore(); return r || { ok: false, reason: 'Opname gagal' }; }
      if (typeof save === 'function' && save() === false) throw new Error('Penyimpanan opname gagal');
      return r;
    } catch (e) {
      restore();
      try { if (typeof save === 'function') save(); } catch { /* state memori sudah dipulihkan */ }
      return { ok: false, reason: (e && e.message) || 'Opname gagal; perubahan dibatalkan' };
    }
  },
  open() {
    this.render();
    if (typeof openModal === 'function') openModal('shopOpnameModal');
  },
  render() {
    const el = document.getElementById('shopOpnameBody');
    if (!el) return;
    const draft = this._draft();
    const counted = new Map(((draft && draft.lines) || []).map((l) => [l.productId, l]));
    const rows = (D.products || []).map((p) => {
      const l = counted.get(p.id);
      const info = l ? ' · selisih ' + (l.difference > 0 ? '+' : '') + l.difference : '';
      return '<div class="fg"><label class="fl" for="opn_' + this._esc(p.id) + '">' + this._esc(p.name) + ' (sistem ' + (Number(p.stock) || 0) + info + ')</label>'
        + '<input type="number" min="0" step="any" inputmode="decimal" class="fi" data-opn-pid="' + this._esc(p.id) + '" id="opn_' + this._esc(p.id) + '" value="' + (l ? l.physicalQty : '') + '" placeholder="hitungan fisik"></div>';
    }).join('');
    el.innerHTML = rows
      ? '<div class="u-fs12 u-t2 u-mb8">Isi hanya produk yang dihitung. Stok baru berubah setelah disetujui.</div>' + rows
        + '<button type="button" class="btn btn-primary btn-full btn-sm u-mb8" data-action="ShopOpname.approve">✅ Setujui &amp; sesuaikan stok</button>'
        + '<button type="button" class="btn btn-ghost btn-full btn-sm u-mb8" data-action="ShopOpname.saveDraft">💾 Simpan hitungan</button>'
        + (draft ? '<button type="button" class="btn btn-ghost btn-full btn-sm" data-action="ShopOpname.cancel">Batalkan opname</button>' : '')
      : '<div class="u-fs12 u-t2">Belum ada produk.</div>';
  },
  _read() {
    const out = [];
    document.querySelectorAll('#shopOpnameBody [data-opn-pid]').forEach((i) => {
      if (String(i.value).trim() === '') return;
      out.push({ productId: i.getAttribute('data-opn-pid'), qty: Number(i.value) });
    });
    return out;
  },
  // Hitungan yang tidak berubah tidak dihitung ulang: selisihnya tetap terhadap stok saat dihitung,
  // jadi penjualan di antara hitung dan setujui tidak ikut terhapus.
  _count(input) {
    let o = this._draft();
    if (!o) o = ShopSotGovernance.startOpname().opname;
    const keep = new Set(input.map((x) => x.productId));
    o.lines = o.lines.filter((l) => keep.has(l.productId));
    for (const x of input) {
      const old = o.lines.find((l) => l.productId === x.productId);
      if (old && old.physicalQty === x.qty) continue;
      const r = ShopSotGovernance.countOpname(o.id, x.productId, x.qty);
      if (!r.ok) return r;
    }
    return { ok: true, opname: o };
  },
  saveDraft() {
    const input = this._read();
    if (!input.length) return this._fail('Isi minimal satu hitungan fisik');
    const r = this._persist(() => this._count(input));
    if (!r.ok) return this._fail(r.reason);
    toast('💾 Hitungan opname tersimpan');
    this.render();
    return r;
  },
  async approve() {
    if (this._busy) return { ok: false, reason: 'sedang diproses' };
    const input = this._read();
    if (!input.length) return this._fail('Isi minimal satu hitungan fisik');
    this._busy = true;
    try {
      if (typeof askConfirm === 'function' && !await askConfirm('Sesuaikan stok sesuai hitungan fisik ' + input.length + ' produk?')) return { ok: false, reason: 'dibatalkan' };
      const r = this._persist(() => {
        const c = this._count(input);
        return c.ok ? ShopSotGovernance.approveOpname(c.opname.id) : c;
      });
      if (!r.ok) return this._fail(r.reason);
      const n = (r.opname.adjustments || []).length;
      toast(n ? '✅ Opname disetujui — ' + n + ' stok disesuaikan' : '✅ Opname disetujui — tidak ada selisih');
      if (typeof closeModal === 'function') closeModal('shopOpnameModal');
      if (typeof renderProductList === 'function') renderProductList();
      if (typeof renderStockList === 'function') renderStockList();
      return r;
    } finally { this._busy = false; }
  },
  async cancel() {
    const o = this._draft();
    if (!o) return { ok: false, reason: 'tidak ada draf' };
    if (typeof askConfirm === 'function' && !await askConfirm('Batalkan opname ini? Stok tidak berubah.')) return { ok: false, reason: 'dibatalkan' };
    const r = this._persist(() => { this._draft().status = 'CANCELLED'; return { ok: true }; });
    if (!r.ok) return this._fail(r.reason);
    this.render();
    return r;
  },
  ledgerGaps() {
    const names = new Map((D.products || []).map((p) => [p.id, p]));
    return ShopInventoryLedger.reconcileAll(D.products || []).filter((r) => r.status === 'MISMATCH' && names.has(r.productId))
      .map((r) => ({ ...r, name: names.get(r.productId).name }));
  },
  openGaps() {
    const el = document.getElementById('shopLedgerGapBody');
    if (!el) return;
    const rows = this.ledgerGaps();
    el.innerHTML = '<div class="u-fs12 u-t2 u-mb8">Hanya untuk dibaca, tidak mengubah stok. Koreksi lewat Stok Opname setelah barang dihitung.</div>'
      + (rows.length ? rows.map((r) => '<div class="setting-item"><div class="setting-label">' + this._esc(r.name) + '</div><div class="setting-sub">stok ' + r.actual + ' · menurut ledger ' + r.expected + ' · selisih ' + (r.diff > 0 ? '+' : '') + r.diff + '</div></div>').join('')
        : '<div class="u-fs12">Tidak ada selisih pada produk yang tercatat di ledger.</div>');
    if (typeof openModal === 'function') openModal('shopLedgerGapModal');
  },
};
if (typeof window !== 'undefined') window.ShopOpname = ShopOpname;
