export const UM_PER_MM = 1000;
export function mmToUm(mm){ if(!Number.isFinite(mm)||mm<=0) throw new RangeError('Dimensi harus berupa angka positif'); const v=Math.round(mm*UM_PER_MM); if(!Number.isSafeInteger(v)||v<=0) throw new RangeError('Dimensi di luar batas aman'); return v; }
export function umToMm(um){ if(!Number.isSafeInteger(um)||um<0) throw new RangeError('Nilai µm tidak valid'); return um/UM_PER_MM; }
export function safeAdd(...values){let n=0; for(const v of values){if(!Number.isSafeInteger(v)||v<0)throw new RangeError('Nilai integer tidak valid'); n+=v;if(!Number.isSafeInteger(n))throw new RangeError('Overflow dimensi');} return n;}

export function mmToUmNonNegative(mm){if(!Number.isFinite(mm)||mm<0)throw new RangeError('Nilai harus nol atau positif');const v=Math.round(mm*UM_PER_MM);if(!Number.isSafeInteger(v))throw new RangeError('Nilai di luar batas aman');return v;}

export const UNIT_UM={mm:1000,cm:10000,in:25400,ft:304800};
// Ubah ukuran form ke mm; ketikan asli dan satuannya disimpan di `input`.
export function fromUnit(d){const u=d.sizeUnit||'mm';if(!Object.hasOwn(UNIT_UM,u))throw new RangeError('Satuan tidak dikenal');const out={...d},input={unit:u};for(const k of ['lengthMm','widthMm','thicknessMm','notchLengthMm','notchWidthMm'])if(d[k]){input[k]=String(d[k]);out[k]=Number(d[k])*UNIT_UM[u]/1000;}return [out,u==='mm'?{}:{input}];}
