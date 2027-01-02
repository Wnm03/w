'use strict';
const test=require('node:test'),assert=require('node:assert');
const {loadBundlesVm,evalIn}=require('./helpers/loadBundleVm');
test('coolant: KM untuk periksa, ganti menurut waktu',()=>{
  const c=loadBundlesVm();
  const s=evalIn(c,`(()=>{D.vehicles=[{id:'v1',name:'Vario 125'}];
    const cat={id:'c1',vehicleId:'v1',name:'Coolant',serviceComponentId:'coolant',intervalKm:4000,intervalBulan:24};
    D.sparepartCats=[cat];D.servisLogs=[];
    const s=getMaintenanceSchedule('v1',cat);return JSON.stringify([s.inspectKm,s.replaceKm,s.replaceMonths])})()`);
  assert.deepStrictEqual(JSON.parse(s),[4000,null,24]);
});
