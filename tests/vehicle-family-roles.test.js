const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const vm=require('vm');const path=require('path');
const SRC=fs.readFileSync(path.join(__dirname,'../modules/vehicle/fuel-dashboard.js'),'utf8');
const CODE=SRC.slice(SRC.indexOf('const VEH_FAMILY_FIELDS'));
test('isi, kosongkan, dan escape peran keluarga',()=>{
  const els={vehPemilikNama:{value:' Ayah '},vehPengguna:{value:''},vehPengemudi:{value:'<b>'},vehPenanggungBiaya:{value:''}};
  const c={document:{getElementById:(i)=>els[i]},escapeHtml:(x)=>String(x).replace(/</g,'&lt;')};
  vm.createContext(c);vm.runInContext(CODE,c);
  const v={pengguna:'lama'};c._applyVehFamily(v);
  assert.deepStrictEqual(Object.assign({},v),{pemilikNama:'Ayah',pengemudi:'<b>'});
  assert.ok(c.vehFamilyText(v).includes('&lt;b>'));
  c._syncVehFamilyFields(null);assert.strictEqual(els.vehPemilikNama.value,'');
});
