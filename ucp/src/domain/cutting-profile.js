// Cutting Profile: validasi, versi, snapshot. Terikat ke material; variantId opsional.
import { mmToUmNonNegative } from './units.js';

export const CUT_METHODS = Object.freeze(['circular_saw','table_saw','panel_saw','bandsaw','jigsaw','cnc_router','laser','plasma','waterjet','shearing','guillotine','pipe_cutter','glass_cutter','tile_cutter','fabric_cutter']);
export const DIRECTIONS = Object.freeze(['', 'length', 'width']);
const LIMITS = { kerf: 100, trimStart: 1000, trimEnd: 1000, clearance: 100, tolerance: 100, minRemnant: 100000 };

export function makeCuttingProfile(input, id = crypto.randomUUID()) {
  const name = String(input.name ?? '').trim().slice(0, 80);
  if (!name) throw new Error('Nama profil wajib diisi');
  if (!input.materialId) throw new Error('Material wajib dipilih');
  if (!CUT_METHODS.includes(input.method)) throw new Error('Metode potong tidak dikenal');
  const profile = { id, version: 1, materialId: String(input.materialId), name, method: input.method };
  for (const [key, max] of Object.entries(LIMITS)) {
    const raw = input[`${key}Mm`];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      if (key === 'kerf') throw new Error('Kerf wajib diisi (boleh 0)');
      profile[`${key}Um`] = 0;
      continue;
    }
    const mm = Number(String(raw).trim().replace(',', '.'));
    if (!Number.isFinite(mm) || mm < 0 || mm > max) throw new RangeError(`${key} harus 0–${max} mm`);
    profile[`${key}Um`] = mmToUmNonNegative(mm);
  }
  for (const key of ['grain', 'pattern']) {
    const v = input[key] ?? '';
    if (!DIRECTIONS.includes(v)) throw new Error(`Arah ${key} tidak valid`);
    profile[key] = v;
  }
  profile.allowRotate = input.allowRotate !== false && !profile.grain && !profile.pattern;
  profile.note = String(input.note ?? '').trim().slice(0, 500);
  if (input.variantId) profile.variantId = String(input.variantId);
  return profile;
}

export function reviseCuttingProfile(current, changes) {
  const merged = { ...current, ...changes };
  for (const key of Object.keys(LIMITS)) {
    if (changes[`${key}Mm`] === undefined) merged[`${key}Mm`] = current[`${key}Um`] / 1000;
  }
  return { ...makeCuttingProfile(merged, current.id), version: current.version + 1 };
}

const deepFreeze = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v)); return Object.freeze(o); };
export const snapshotProfile = (profile) => deepFreeze(structuredClone(profile));

export function profileWarnings(categoryOrName) {
  return /tempered/i.test(String(categoryOrName))
    ? ['Kaca tempered tidak bisa dipotong. Potong sebelum proses tempering.'] : [];
}

// Salin kerf/trim profil ke material yang dipakai optimizer. Trim memakai nilai terbesar (konservatif).
export function applyProfile(material, profile) {
  if (material.id !== profile.materialId) throw new Error('Profil milik material lain');
  const out = { ...material, kerfUm: profile.kerfUm, trimUm: Math.max(profile.trimStartUm, profile.trimEndUm) };
  delete out.kerfXUm; delete out.kerfYUm;
  return out;
}

// Kerf/trim profil milik varian. Profil menang atas setelan material, termasuk kerf X/Y.
export function variantCuts(materialId, variants, profiles) {
  const out = {};
  for (const v of variants) {
    const p = v.materialId === materialId && profiles.find((x) => x.id === v.profileId);
    if (p && p.materialId === materialId && (!p.variantId || p.variantId === v.id)) out[v.id] = { kerf: p.kerfUm, trim: Math.max(p.trimStartUm, p.trimEndUm) };
  }
  return out;
}

// Kerf/trim yang berlaku untuk satu batang/lembar. Unit tanpa catatan sendiri memakai setelan job.
export const cutOf = (stock = {}, unit) => {
  const own = unit?.stock?.kerf != null ? unit.stock : stock;
  return { trim: own.trim || 0, kerf: own.kerf, kerfX: own.kerfX, kerfY: own.kerfY };
};

export function isValidProfile(row) {
  return Boolean(row.materialId) && (row.variantId === undefined || typeof row.variantId === 'string' && row.variantId !== '') && Boolean(String(row.name ?? '').trim()) && CUT_METHODS.includes(row.method)
    && Object.keys(LIMITS).every((k) => Number.isSafeInteger(row[`${k}Um`]) && row[`${k}Um`] >= 0 && row[`${k}Um`] <= LIMITS[k] * 1000);
}
