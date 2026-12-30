// Perbandingan skenario dan penyaringan pustaka sisa. Hanya membaca data.
import { costing, unitWaste } from './inventory.js';

export const MAX_SCENARIOS = 4;

// Kebutuhan sama = jenis dan jumlah per ukuran sama; nama part diabaikan.
const demand = (spec) => {
  const sizes = new Map();
  for (const p of spec.parts) { const k = `${p.lengthUm}x${p.widthUm ?? 0}${p.grain ? `:${p.grain}` : ''}`; sizes.set(k, (sizes.get(k) || 0) + p.quantity); }
  return `${spec.kind}|${[...sizes].sort().join('|')}`;
};

export function compareSimulations(sims) {
  if (sims.length < 2 || sims.length > MAX_SCENARIOS) throw new Error(`Pilih 2–${MAX_SCENARIOS} simulasi`);
  const same = sims.every((s) => demand(s.spec) === demand(sims[0].spec));
  const data = sims.map(({ spec, result }) => {
    const min = spec.minRemnantUm || 1, c = costing(result, min), units = unitWaste(result, min);
    const total = units.reduce((n, u) => n + u.total, 0), waste = units.reduce((n, u) => n + u.waste, 0);
    return { units: units.length, placed: result.metrics.placed, unplaced: result.metrics.unplaced, efficiency: result.metrics.utilization * 100,
      cost: c.material, waste: c.waste, remnant: c.remnant, wastePct: total ? (waste / total) * 100 : 0, kerf: spec.kerfUm / 1000, kerfX: (spec.kerfXUm ?? spec.kerfUm) / 1000, kerfY: (spec.kerfYUm ?? spec.kerfUm) / 1000, trim: spec.trimUm / 1000 };
  });
  // "Terbaik" hanya bila kebutuhannya sama, dan hanya di antara skenario yang memuat semua part.
  const complete = data.map((d, i) => (d.unplaced === 0 ? i : -1)).filter((i) => i >= 0);
  const best = (key, sign) => {
    if (!same || complete.length < 2) return [];
    const top = Math.max(...complete.map((i) => sign * data[i][key]));
    const winners = complete.filter((i) => sign * data[i][key] === top);
    return winners.length === complete.length ? [] : winners;
  };
  const row = (key, label, sign = 0) => ({ key, label, values: data.map((d) => d[key]), best: sign ? best(key, sign) : [] });
  return {
    sameDemand: same,
    rows: [row('units', 'Batang / lembar', -1), row('placed', 'Part terpasang'), row('unplaced', 'Belum terpasang'), row('efficiency', 'Efisiensi (%)', 1),
      row('wastePct', 'Limbah (%)', -1), row('cost', 'Biaya stok (Rp)', -1), row('waste', 'Nilai limbah (Rp)', -1), row('remnant', 'Nilai sisa layak (Rp)'), row('kerf', 'Kerf (mm)'),
      ...(sims.some(({ spec }) => spec.kerfXUm !== undefined || spec.kerfYUm !== undefined) ? [row('kerfX', 'Kerf menyamping (mm)'), row('kerfY', 'Kerf memanjang (mm)')] : []), row('trim', 'Trim (mm)')],
  };
}

export function filterRemnants(stocks, materials, { query = '', materialId = '', kind = '', minUm = 0 } = {}) {
  const names = new Map(materials.map((m) => [m.id, m.name]));
  const words = query.toLocaleLowerCase('id').split(/\s+/).filter(Boolean);
  return stocks.filter((s) => {
    if (!s.remnant || !(s.quantity > 0)) return false;
    if (materialId && s.materialId !== materialId || kind && (s.widthUm ? '2d' : '1d') !== kind || s.lengthUm < minUm) return false;
    const text = [s.name, names.get(s.materialId), s.lot, s.supplier].join(' ').toLocaleLowerCase('id');
    return words.every((w) => text.includes(w));
  }).sort((a, b) => String(names.get(a.materialId)).localeCompare(String(names.get(b.materialId)), 'id') || b.lengthUm * (b.widthUm || 1) - a.lengthUm * (a.widthUm || 1));
}
