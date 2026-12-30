const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const vm=require('vm');const path=require('path');
const SRC=fs.readFileSync(path.join(__dirname,'../modules/vehicle/fuel-dashboard.js'),'utf8');
function load(D){const c={D,window:{}};vm.createContext(c);vm.runInContext(SRC+';this.X=VehicleCostStats;',c);return c.X;}
test('hanya kendaraan terpilih, per bulan dan per km',()=>{
  const X=load({servisLogs:[{vehicleId:'a',date:'2026-01-05',km:1000,cost:100000},{vehicleId:'b',date:'2026-01-05',cost:9}],
    bbmLogs:[{vehicleId:'a',date:'2026-02-05',km:1500,cost:50000},{vehicleId:'a',date:'2026-02-06',cost:0}]});
  const s=X.build('a','2026-12-29');
  assert.deepStrictEqual([s.total,s.perMonth,s.perKm,s.noCost,s.last12],[150000,75000,300,1,150000]);
});
test('tanpa data tidak mengarang angka',()=>{
  const s=load({}).build('a','2026-12-29');
  assert.deepStrictEqual([s.total,s.perMonth,s.perKm],[0,null,null]);
});
