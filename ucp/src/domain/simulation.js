import { makePart } from './models.js';
// Simulation Studio: hitung rencana potong tanpa proyek. Tidak membaca atau menulis stok.
import { mmToUm, mmToUmNonNegative } from './units.js';
import { validate1D, validatePanelPlan } from '../engines/validator.js';
import { cutLength, cutWidth } from './inventory.js';

export const KINDS = Object.freeze({ '1d': 'Batang 1D', '2d': 'Panel 2D' });
const LINEAR = ['bar', 'hollow', 'pipe', 'rod'];
export const kindOfShape = (shape) => (LINEAR.includes(shape) ? '1d' : '2d');
export const GRAINS = Object.freeze({ '': 'Bebas', length: 'Searah panjang part', width: 'Searah lebar part' });
const MAX_ROWS = 200, MAX_PIECES = 5000, MAX_UNITS = 5000;

const num = (v) => Number(String(v ?? '').trim().replace(',', '.'));
const filled = (v) => String(v ?? '').trim() !== '';
function size(v, label) {
  if (!filled(v)) throw new Error(`${label} wajib diisi`);
  try { return mmToUm(num(v)); } catch { throw new RangeError(`${label} harus angka lebih dari 0`); }
}
function gap(v, label) {
  if (!filled(v)) return 0;
  const n = num(v);
  if (!Number.isFinite(n) || n < 0 || n > 1000) throw new RangeError(`${label} harus 0–1000 mm`);
  return mmToUmNonNegative(n);
}
function count(v, label, max) {
  const n = num(v);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new RangeError(`${label} harus bilangan 1–${max}`);
  return n;
}

function grainOf(v, label) {
  if (!Object.hasOwn(GRAINS, v)) throw new Error(`${label}: arah serat tidak valid`);
  return v;
}

export function makeSpec(form, source = {}) {
  const kind = form.kind, panel = kind === '2d';
  if (!Object.hasOwn(KINDS, kind)) throw new Error('Jenis simulasi tidak dikenal');
  for (const [list, label] of [[form.stocks, 'ukuran stok'], [form.parts, 'part']]) {
    if (!list?.length) throw new Error(`Tambahkan minimal satu ${label}`);
    if (list.length > MAX_ROWS) throw new RangeError(`Maksimal ${MAX_ROWS} baris ${label}`);
  }
  const stocks = form.stocks.map((s, i) => {
    const label = `Stok ${i + 1}`, cost = filled(s.cost) ? num(s.cost) : 0;
    if (!Number.isFinite(cost) || cost < 0) throw new RangeError(`${label}: harga harus 0 atau lebih`);
    return {
      id: `s${i + 1}`, name: String(s.name ?? '').trim().slice(0, 120) || label,
      lengthUm: size(s.length, `${label}: panjang`), widthUm: panel ? size(s.width, `${label}: lebar`) : null,
      quantity: count(s.quantity, `${label}: jumlah`, MAX_UNITS), cost,
      ...(s.remnant && { remnant: true }), ...(s.remnantId && { remnantId: String(s.remnantId) }),
      ...(s.variantId && { variantId: String(s.variantId) }),
    };
  });
  const parts = form.parts.map((p, i) => {
    const label = `Part ${i + 1}`;
    return {
      id: `p${i + 1}`, name: String(p.name ?? '').trim().slice(0, 120) || label,
      lengthUm: size(p.length, `${label}: panjang`), widthUm: panel ? size(p.width, `${label}: lebar`) : null,
      quantity: count(p.quantity, `${label}: jumlah`, MAX_PIECES), allowRotate: panel && p.allowRotate !== false,
      ...(panel && p.grain && { grain: grainOf(p.grain, label) }), ...(panel && sides(p.edgeL, label) && { edgeL: sides(p.edgeL, label) }), ...(panel && sides(p.edgeW, label) && { edgeW: sides(p.edgeW, label) }), ...(p.variantId && { variantId: String(p.variantId) }),
    };
  });
  if (new Set([...stocks, ...parts].map((x) => x.variantId).filter(Boolean)).size > 1) throw new Error('Stok dan part berasal dari varian berbeda. Sisakan satu varian saja.');
  if (parts.reduce((n, p) => n + p.quantity, 0) > MAX_PIECES) throw new RangeError(`Maksimal ${MAX_PIECES} potong sekali hitung`);
  const edgeThickUm = panel ? gap(form.edgeThick, 'Tebal edging') : 0;
  return {
    ...(edgeThickUm && { edgeThickUm }), kind, title: String(form.title ?? '').trim().slice(0, 120), stocks, parts,
    kerfUm: gap(form.kerf, 'Kerf'), trimUm: gap(form.trim, 'Trim'), minRemnantUm: filled(form.minRemnant) ? mmToUmNonNegative(Math.max(0, num(form.minRemnant) || 0)) : 0,
    roll: panel && Boolean(form.roll), source: structuredClone(source),
    // Kosong = sama dengan kerf; hanya disimpan bila diisi.
    ...(panel && filled(form.kerfX) && { kerfXUm: gap(form.kerfX, 'Kerf menyamping') }), ...(panel && filled(form.kerfY) && { kerfYUm: gap(form.kerfY, 'Kerf memanjang') }),
  };
}

function sides(v, label) {
  const n = Number(v || 0);
  if (![0, 1, 2].includes(n)) throw new RangeError(`${label}: sisi edging harus 0, 1, atau 2`);
  return n;
}

// Ukuran potong part studio: ukuran jadi dikurangi tebal edging.
export const cutParts = (spec) => (spec.edgeThickUm ? spec.parts.map((p) => {
  const m = { edgingThicknessUm: spec.edgeThickUm };
  return { ...p, lengthUm: cutLength(p, m), widthUm: cutWidth(p, m) };
}) : spec.parts);

// Tempel dari spreadsheet: kolom dipisah Tab atau titik koma.
// Panel: nama, panjang, lebar, jumlah, sisi panjang, sisi lebar. Batang: nama, panjang, jumlah.
export function parseQuickParts(text, panel) {
  const rows = [];
  String(text).split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const c = line.split(line.includes('\t') ? '\t' : ';').map((v) => v.trim());
    const isNum = (v) => /^\d+([.,]\d+)?$/.test(v ?? '');
    if (!rows.length && !isNum(c[1])) return; // baris judul
    const [name, length, width, quantity, edgeL, edgeW] = panel ? c : [c[0], c[1], '', c[2]];
    if (!isNum(length) || panel && !isNum(width)) throw new Error(`Baris ${i + 1}: ukuran harus angka`);
    if (quantity && !/^\d+$/.test(quantity)) throw new Error(`Baris ${i + 1}: jumlah harus bilangan bulat`);
    rows.push({ name, length, width, quantity: quantity || '1', edgeL: String(sides(edgeL, `Baris ${i + 1}`)), edgeW: String(sides(edgeW, `Baris ${i + 1}`)) });
  });
  if (!rows.length) throw new Error('Tidak ada baris part.');
  if (rows.length > MAX_ROWS) throw new RangeError(`Maksimal ${MAX_ROWS} baris part`);
  return rows;
}

const axisOf = (spec) => ({ ...(spec.kerfXUm !== undefined && { kerfX: spec.kerfXUm }), ...(spec.kerfYUm !== undefined && { kerfY: spec.kerfYUm }) });

export const engineInput = (spec) => ({
  // Varian sudah diperiksa di makeSpec; mesin tidak perlu memisahkannya lagi.
  stocks: spec.stocks.map(({ variantId, ...s }) => s), parts: cutParts(spec).map(({ variantId, ...p }) => p),
  ...axisOf(spec), kerf: spec.kerfUm, trim: spec.trimUm, roll: spec.roll,
});

// Periksa ulang hasil mesin dengan validator yang sama, per unit (ukuran stok bisa berbeda).
export function checkSimulation(spec, result) {
  const errors = [], placed = new Map(), units = result.bars || result.sheets || [];
  const byStock = new Map(spec.stocks.map((s) => [s.id, s])), used = new Map(), sized = cutParts(spec);
  for (const unit of units) {
    const stock = byStock.get(unit.stockId), items = unit.items || unit.placements;
    if (!stock) { errors.push(`${unit.id} memakai stok yang tidak dikenal`); continue; }
    used.set(stock.id, (used.get(stock.id) || 0) + 1);
    const here = new Map();
    for (const item of items) here.set(item.partId, (here.get(item.partId) || 0) + 1);
    const parts = sized.filter((p) => here.has(p.id)).map((p) => ({ ...p, quantity: here.get(p.id) }));
    const check = spec.kind === '1d'
      ? validate1D({ bars: [unit] }, { stockLengthUm: stock.lengthUm, parts, kerfUm: spec.kerfUm, endTrimUm: spec.trimUm })
      : validatePanelPlan({ sheets: [unit] }, { stockWidth: stock.widthUm, stockHeight: stock.lengthUm, parts, trim: spec.trimUm, kerf: spec.kerfUm, ...axisOf(spec) });
    errors.push(...check.errors);
    if (spec.kind === '1d' && items.some((i) => i.lengthUm !== spec.parts.find((p) => p.id === i.partId)?.lengthUm)) errors.push(`${unit.id}: ukuran part tidak sesuai`);
    for (const [id, n] of here) placed.set(id, (placed.get(id) || 0) + n);
  }
  for (const [id, n] of used) if (n > byStock.get(id).quantity) errors.push(`Stok ${byStock.get(id).name} dipakai ${n}, tersedia ${byStock.get(id).quantity}`);
  for (const u of result.unplaced || []) placed.set(u.partId, (placed.get(u.partId) || 0) + 1);
  for (const p of spec.parts) if ((placed.get(p.id) || 0) !== p.quantity) errors.push(`Jumlah ${p.name}: diminta ${p.quantity}, tercatat ${placed.get(p.id) || 0}`);
  return { valid: !errors.length, errors };
}

// Snapshot pustaka: salinan lengkap masukan dan hasil. Tidak pernah diubah setelah disimpan.
export function makeSimulation({ spec, result }, title, id = crypto.randomUUID(), now = new Date().toISOString()) {
  const name = String(title ?? '').trim().slice(0, 120) || `${KINDS[spec.kind]} ${now.slice(0, 10)}`;
  return { id, title: name, createdAt: now, spec: structuredClone({ ...spec, title: name }), result: structuredClone(result) };
}

const int = (v, min = 0) => Number.isSafeInteger(v) && v >= min;
export function isValidSimulation(row) {
  try {
    const { spec, result } = row;
    if (typeof row.title !== 'string' || Number.isNaN(Date.parse(row.createdAt)) || !Object.hasOwn(KINDS, spec.kind)) return false;
    const sized = (x) => int(x.lengthUm, 1) && (spec.kind === '1d' || int(x.widthUm, 1)) && int(x.quantity, 1) && typeof x.id === 'string';
    if (!spec.stocks.length || !spec.parts.length || !spec.stocks.every((s) => sized(s) && Number.isFinite(s.cost) && s.cost >= 0) || !spec.parts.every(sized)) return false;
    if (![spec.edgeThickUm, spec.kerfXUm, spec.kerfYUm].every((v) => v === undefined || int(v))) return false;
    if (!spec.parts.every((p) => p.grain === undefined || Object.hasOwn(GRAINS, p.grain))) return false;
    if (![spec.kerfUm, spec.trimUm, spec.minRemnantUm].every((v) => int(v)) || typeof spec.source !== 'object' || !spec.source) return false;
    if (!Array.isArray(spec.kind === '1d' ? result.bars : result.sheets) || !Array.isArray(result.unplaced) || !result.stock) return false;
    if (!Object.values(result.metrics).every((v) => Number.isFinite(v) && v >= 0)) return false;
    return checkSimulation(spec, result).valid;
  } catch { return false; }
}

// Salinan part Daftar potong untuk studio, dikelompokkan per material, varian, dan tebal
// agar tidak tercampur. Data asli tidak diubah.
export function cutListGroups(parts, materials, variants, kind, projectId = '*') {
  const groups = new Map();
  for (const p of parts) {
    if (projectId !== '*' && (p.projectId || '') !== projectId) continue;
    // Bentuk L, lingkaran, dan poligon tidak didukung studio.
    if (p.shape || Boolean(p.widthUm) !== (kind === '2d')) continue;
    const key = [p.materialId, p.variantId || '', p.thicknessUm || 0].join('|');
    if (!groups.has(key)) {
      const material = materials.find((m) => m.id === p.materialId), v = variants.find((x) => x.id === p.variantId);
      groups.set(key, { key, material, variantId: p.variantId || '', label: [material?.name ?? '?', v?.name, p.thicknessUm && `tebal ${p.thicknessUm / 1000} mm`].filter(Boolean).join(' · '), rows: [] });
    }
    const { material } = groups.get(key);
    groups.get(key).// Studio mengurangi tebal edging sendiri, jadi di sini hanya end allowance yang ditambahkan.
    rows.push({ name: p.name, length: String(cutLength(p, material && { ...material, edgingThicknessUm: 0 }) / 1000), width: p.widthUm ? String(p.widthUm / 1000) : '', edgeL: String(p.edgeL || 0), edgeW: String(p.edgeW || 0),
      quantity: String(p.quantity), allowRotate: p.allowRotate !== false, grain: p.grain || '', variantId: p.variantId });
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'id'));
}

// Hasil simulasi → baris Daftar potong + job proyek. Stok tidak dibuat dan tidak dikurangi.
export function toProject(sim, { project, material, variant }, newId = () => crypto.randomUUID(), now = new Date().toISOString()) {
  if (!project) throw new Error('Pilih proyek dulu.');
  if (!material) throw new Error('Pilih material dulu.');
  const own = variant && variant.materialId === material.id ? variant : null, ids = new Map();
  const parts = sim.spec.parts.map((p) => {
    const id = newId(); ids.set(p.id, id);
    return makePart({ projectId: project.id, materialId: material.id, variantId: own?.id ?? '', name: p.name, lengthMm: p.lengthUm / 1000, widthMm: p.widthUm ? p.widthUm / 1000 : '', thicknessMm: own?.thicknessUm ? own.thicknessUm / 1000 : '', quantity: p.quantity, allowRotate: p.allowRotate, grain: p.grain ?? '', edgeL: p.edgeL, edgeW: p.edgeW });
  }).map((part, i) => ({ ...part, id: ids.get(sim.spec.parts[i].id) }));
  const result = structuredClone(sim.result), swap = (x) => ({ ...x, partId: ids.get(x.partId) });
  for (const u of result.bars || result.sheets) { u.stockId = `sim:${u.stockId}`; if (u.items) u.items = u.items.map(swap); else u.placements = u.placements.map(swap); }
  result.unplaced = result.unplaced.map(swap);
  const names = [...new Set((result.bars || result.sheets).map((u) => u.stockName))].join(', ');
  return { parts, plan: { id: newId(), name: `${project.name} - ${sim.title}`, kind: sim.spec.kind, createdAt: now, projectId: project.id, projectName: project.name, materialName: material.name, stockName: names, fromSimulation: sim.id, result } };
}

// Ukuran stok dari job simulasi proyek, untuk daftar beli bila Persediaan belum punya ukuran.
// Jumlah 0 = hanya ukuran; tidak disimpan. Kerf/trim mengikuti simulasi terbaru.
export function simulationSizes(plans, parts, { projectId, materialId, kind }) {
  const mine = new Map(parts.filter((p) => p.projectId === projectId && p.materialId === materialId).map((p) => [p.id, p]));
  const sizes = new Map();
  let cut = null;
  for (const plan of plans.filter((x) => x.fromSimulation && x.projectId === projectId && x.kind === kind).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    for (const u of plan.result.bars || plan.result.sheets) {
      const part = mine.get((u.items || u.placements)[0]?.partId);
      if (!part) continue;
      const size = { lengthUm: u.stock.length ?? u.stock.height, widthUm: u.stock.width ?? null, ...(part.thicknessUm && { thicknessUm: part.thicknessUm }), ...(part.variantId && { variantId: part.variantId }) };
      const key = JSON.stringify(size);
      sizes.set(key, { id: `sim:${key}`, materialId, name: u.stockName, ...size, quantity: 0, cost: u.cost || 0 });
      const { kerf = 0, kerfX, kerfY, trim = 0 } = plan.result.stock;
      cut = { kerf, trim, ...(kerfX !== undefined && { kerfX, kerfY }) };
    }
  }
  return { stocks: [...sizes.values()], cut };
}
