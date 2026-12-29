export const UM_PER_MM = 1000;
export function mmToUm(mm){ if(!Number.isFinite(mm)||mm<=0) throw new RangeError('Dimensi harus berupa angka positif'); const v=Math.round(mm*UM_PER_MM); if(!Number.isSafeInteger(v)||v<=0) throw new RangeError('Dimensi di luar batas aman'); return v; }
export function umToMm(um){ if(!Number.isSafeInteger(um)||um<0) throw new RangeError('Nilai µm tidak valid'); return um/UM_PER_MM; }
export function safeAdd(...values){let n=0; for(const v of values){if(!Number.isSafeInteger(v)||v<0)throw new RangeError('Nilai integer tidak valid'); n+=v;if(!Number.isSafeInteger(n))throw new RangeError('Overflow dimensi');} return n;}

export function mmToUmNonNegative(mm){if(!Number.isFinite(mm)||mm<0)throw new RangeError('Nilai harus nol atau positif');const v=Math.round(mm*UM_PER_MM);if(!Number.isSafeInteger(v))throw new RangeError('Nilai di luar batas aman');return v;}

export const UNIT_UM={mm:1000,cm:10000,in:25400,ft:304800};
// Ubah ukuran form ke mm; ketikan asli dan satuannya disimpan di `input`.
export function fromUnit(d){const u=d.sizeUnit||'mm';if(!Object.hasOwn(UNIT_UM,u))throw new RangeError('Satuan tidak dikenal');const out={...d},input={unit:u};for(const k of ['lengthMm','widthMm','thicknessMm','notchLengthMm','notchWidthMm'])if(d[k]){input[k]=String(d[k]);out[k]=Number(d[k])*UNIT_UM[u]/1000;}return [out,u==='mm'?{}:{input}];}
// "1.220" di form bisa berarti 1,22 atau 1220, jadi ditolak. Nilai lama yang tidak diubah tetap diterima.
export function assertPlain(fields){for(const f of fields){if(!f||f.value===f.defaultValue&&f.value!=='')continue;const v=String(f.value).trim();if(/^[1-9]\d{0,2}\.\d{3}$/.test(v))throw new Error(`"${v}" membingungkan: tulis ${v.replace('.','')} bila ribuan, atau ${Number(v)} bila desimal`);}}
