// Material Library: varian ukuran/bentuk milik satu material. Dimensi disimpan dalam µm.
import { UNIT_UM } from './units.js';

export const SHAPES = Object.freeze({ sheet: 'Lembaran', bar: 'Batang / profil', hollow: 'Hollow', pipe: 'Pipa', rod: 'Batang bulat', roll: 'Gulungan', block: 'Balok' });
// [kunci, label, wajib]. Hanya isian bentuk terpilih yang disimpan.
const LENGTH = ['length', 'Panjang', true];
export const SHAPE_FIELDS = Object.freeze({
  sheet: [LENGTH, ['width', 'Lebar', true], ['thickness', 'Tebal', false]],
  bar: [LENGTH, ['width', 'Lebar penampang', false], ['thickness', 'Tebal penampang', false], ['effective', 'Lebar efektif terpasang', false]],
  hollow: [LENGTH, ['width', 'Lebar penampang', true], ['height', 'Tinggi penampang', true], ['wall', 'Tebal dinding', false]],
  pipe: [LENGTH, ['diameter', 'Diameter luar', true], ['wall', 'Tebal dinding', false]],
  rod: [LENGTH, ['diameter', 'Diameter', true]],
  roll: [LENGTH, ['width', 'Lebar', true], ['thickness', 'Tebal', false]],
  block: [LENGTH, ['width', 'Lebar', true], ['thickness', 'Tebal', true]],
});
export const DIMS = Object.freeze(['length', 'width', 'height', 'thickness', 'diameter', 'wall', 'effective']);
const TEXTS = { color: 80, grade: 80, code: 80, supplier: 80, note: 500, nominal: 80, sizeStatus: 12 };
const MAX_UM = 1e9; // 1 km
const validUm = (v) => Number.isSafeInteger(v) && v > 0 && v <= MAX_UM;

function checkGeometry(v) {
  if (v.wallUm && v.shape === 'pipe' && 2 * v.wallUm >= v.diameterUm) throw new Error('Tebal dinding terlalu besar untuk diameter');
  if (v.wallUm && v.shape === 'hollow' && 2 * v.wallUm >= Math.min(v.widthUm, v.heightUm)) throw new Error('Tebal dinding terlalu besar untuk penampang');
  if (v.effectiveUm && v.widthUm && v.effectiveUm > v.widthUm) throw new Error('Lebar efektif tidak boleh melebihi lebar penampang');
}

export function dimensionText(v) {
  const mm = (um) => String(um / 1000).replace('.', ',');
  const section = v.shape === 'pipe' || v.shape === 'rod'
    ? [v.diameterUm && `Ø${mm(v.diameterUm)}`, v.wallUm && `t${mm(v.wallUm)}`]
    : v.shape === 'hollow' ? [v.widthUm, v.heightUm].filter(Boolean).map(mm).concat(v.wallUm ? `t${mm(v.wallUm)}` : [])
      : [v.widthUm, v.thicknessUm].filter(Boolean).map(mm);
  const parts = v.shape === 'sheet' || v.shape === 'roll'
    ? [mm(v.lengthUm), mm(v.widthUm), v.thicknessUm && mm(v.thicknessUm)]
    : [...section, mm(v.lengthUm)];
  return `${parts.filter(Boolean).join(' × ')} mm${v.effectiveUm ? ` (efektif ${mm(v.effectiveUm)})` : ''}`;
}

export function makeVariant(input, id = crypto.randomUUID(), now = new Date().toISOString()) {
  if (!input.materialId) throw new Error('Material wajib dipilih');
  if (!Object.hasOwn(SHAPES, input.shape)) throw new Error('Bentuk stok wajib dipilih');
  const unit = input.sizeUnit || 'mm';
  if (!Object.hasOwn(UNIT_UM, unit)) throw new RangeError('Satuan tidak dikenal');
  const variant = { id, materialId: String(input.materialId), shape: input.shape };
  const typed = { unit };
  for (const [key, label, required] of SHAPE_FIELDS[input.shape]) {
    const raw = String(input[key] ?? '').trim().replace(',', '.');
    if (!raw) { if (required) throw new Error(`${label} wajib diisi`); continue; }
    const um = Math.round(Number(raw) * UNIT_UM[unit]);
    if (!validUm(um)) throw new RangeError(`${label} harus angka lebih dari 0`);
    variant[`${key}Um`] = um;
    typed[key] = raw;
  }
  checkGeometry(variant);
  if (unit !== 'mm') variant.input = typed;
  const cost = String(input.cost ?? '').trim() === '' ? 0 : Number(input.cost);
  if (!Number.isFinite(cost) || cost < 0) throw new RangeError('Harga harus 0 atau lebih');
  variant.cost = cost;
  for (const [key, max] of Object.entries(TEXTS)) { const t = String(input[key] ?? '').trim().slice(0, max); if (t) variant[key] = t; }
  variant.name = String(input.name ?? '').trim().slice(0, 120) || dimensionText(variant);
  if (input.profileId) variant.profileId = String(input.profileId);
  variant.createdAt = input.createdAt || now;
  variant.updatedAt = now;
  return variant;
}

export function isValidVariant(row) {
  if (!row || !row.materialId || !Object.hasOwn(SHAPES, row.shape) || typeof row.name !== 'string' || !row.name.trim()) return false;
  if (!SHAPE_FIELDS[row.shape].every(([key, , required]) => (row[`${key}Um`] === undefined ? !required : validUm(row[`${key}Um`])))) return false;
  if (!DIMS.every((key) => row[`${key}Um`] === undefined || validUm(row[`${key}Um`]))) return false;
  if (row.cost !== undefined && !(Number.isFinite(row.cost) && row.cost >= 0)) return false;
  if (row.input !== undefined && !(row.input && Object.hasOwn(UNIT_UM, row.input.unit))) return false;
  if (row.profileId !== undefined && typeof row.profileId !== 'string') return false;
  try { checkGeometry(row); } catch { return false; }
  return true;
}

// Varian di stok/part bersifat opsional. Batang, hollow, pipa, dan batang bulat = 1D; sisanya panel.
export const isLinear = (shape) => ['bar', 'hollow', 'pipe', 'rod'].includes(shape);
export function assertVariantFit(row, variants) {
  if (!row.variantId) return;
  const v = variants.find((x) => x.id === row.variantId);
  if (!v || v.materialId !== row.materialId) throw new Error('Varian tidak cocok dengan material');
  if (Boolean(row.widthUm) === isLinear(v.shape)) throw new Error(isLinear(v.shape) ? 'Varian batang: kosongkan lebar' : 'Varian panel: isi lebar');
}
// Isian stok dari varian (mm). Profil batang hanya punya panjang; penampangnya melekat di varian.
export function stockValues(v) {
  const mm = (um) => (um ? String(um / 1000) : ''), flat = !isLinear(v.shape);
  return { lengthMm: mm(v.lengthUm), widthMm: flat ? mm(v.widthUm) : '', thicknessMm: flat ? mm(v.thicknessUm) : '' };
}
export const usedByRows = (variant, stocks, parts) => stocks.filter((x) => x.variantId === variant.id).length + parts.filter((x) => x.variantId === variant.id).length;

export const profilesFor = (variant, profiles) => profiles.filter((p) => p.materialId === variant.materialId && (!p.variantId || p.variantId === variant.id));

export function filterVariants(variants, materials, { query = '', materialId = '', shape = '' } = {}) {
  const names = new Map(materials.map((m) => [m.id, m.name]));
  const words = query.toLocaleLowerCase('id').split(/\s+/).filter(Boolean);
  return variants.filter((v) => {
    if (materialId && v.materialId !== materialId || shape && v.shape !== shape) return false;
    const text = [v.name, names.get(v.materialId), SHAPES[v.shape], dimensionText(v), v.color, v.grade, v.code, v.supplier, v.note].join(' ').toLocaleLowerCase('id');
    return words.every((w) => text.includes(w));
  }).sort((a, b) => String(names.get(a.materialId)).localeCompare(String(names.get(b.materialId)), 'id') || a.name.localeCompare(b.name, 'id', { numeric: true }));
}

// Relasi antar data pada backup: varian punya material, profil dan varian saling cocok.
export function checkVariantLinks({ materials, materialVariants, cuttingProfiles, stocks = [], parts = [] }) {
  const materialIds = new Set(materials.map((m) => m.id));
  const variants = new Map(materialVariants.map((v) => [v.id, v]));
  const profiles = new Map(cuttingProfiles.map((p) => [p.id, p]));
  materialVariants.forEach((v, i) => {
    if (!isValidVariant(v)) throw new Error(`Data varian ke-${i + 1} tidak valid`);
    if (!materialIds.has(v.materialId)) throw new Error(`Varian ke-${i + 1} merujuk material yang tidak ada`);
    if (v.profileId) {
      const p = profiles.get(v.profileId);
      if (!p || !profilesFor(v, [p]).length) throw new Error(`Profil potong pada varian ke-${i + 1} tidak cocok`);
    }
  });
  for (const [rows, label] of [[stocks, 'stok'], [parts, 'part']]) rows.forEach((row, i) => {
    if (row.variantId !== undefined && variants.get(row.variantId)?.materialId !== row.materialId) throw new Error(`Data ${label} ke-${i + 1} merujuk varian yang tidak cocok`);
  });
  cuttingProfiles.forEach((p, i) => {
    if (p.variantId && variants.get(p.variantId)?.materialId !== p.materialId) throw new Error(`Profil potong ke-${i + 1} merujuk varian yang tidak ada`);
  });
}
