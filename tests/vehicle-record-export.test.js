const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const vm=require('vm');const path=require('path');
const SRC=fs.readFileSync(path.join(__dirname,'../modules/vehicle/fuel-dashboard.js'),'utf8');
const G=['servisLogs','bbmLogs','kmLogs','jalanLogs','serviceReminderPackages','serviceAuditGroups'];
function fixture(){
  const D={vehicles:[{id:'a',name:'Motor A'},{id:'b',name:'Mobil B'},{id:'c',name:'Motor C'},{id:'d',name:'Baru'}]};
  G.forEach((k)=>{D[k]=[{id:k+'a',vehicleId:'a',item:'oli'},{id:k+'b',vehicleId:'b'},{id:k+'c',vehicleId:'c'},{id:k+'x'},{id:k+'e',vehicleId:''},null];});
  return D;
}
function load(D,ok=true){
  const files=[],toasts=[];
  const storage={setItem(){throw new Error('tulis terlarang');}};
  const ctx={D,localStorage:storage,toast:(m)=>toasts.push(m),window:{},todayStr:()=>'2026-12-29',setTimeout,
    Blob:class{constructor(p){this.c=p[0];}},URL:{createObjectURL:(b)=>{if(!ok)throw new Error('x');files.push({c:b.c});return 'u';},revokeObjectURL(){}},
    document:{createElement:()=>({click(){},remove(){}})}};
  vm.createContext(ctx);vm.runInContext(SRC+';this.X=VehicleRecordExport;',ctx);
  return {X:ctx.X,files,toasts};
}
test('hanya record kendaraan terpilih; tanpa vehicleId dikecualikan dan dihitung',()=>{
  const {X,files}=load(fixture());
  for(const id of ['a','b','c']){
    assert.strictEqual(X.exportJSON(id).ok,true);
    const j=JSON.parse(files.at(-1).c);
    assert.strictEqual(j.vehicle.id,id);
    for(const k of G){
      assert.deepStrictEqual(j.records[k].map((r)=>r.id),[k+id]);
      assert.strictEqual(j.counts[k],1);
      assert.strictEqual(j.excludedWithoutVehicleId[k],2);
    }
    assert.strictEqual(j.schema,'kw-vehicle-records');assert.strictEqual(j.version,1);assert.ok(j.exportedAt);
  }
});
test('kendaraan tanpa riwayat atau kelompok kosong tetap valid',()=>{
  const {X}=load({vehicles:[{id:'d',name:'Baru'}]});
  const r=X.exportJSON('d');assert.strictEqual(r.ok,true);
  for(const k of G)assert.strictEqual(r.data.counts[k],0);
});
test('kendaraan tidak ditemukan: tidak ada berkas',()=>{
  const {X,files}=load(fixture());
  for(const id of ['zz','',undefined])assert.strictEqual(X.exportJSON(id).ok,false);
  assert.strictEqual(files.length,0);
});
test('sumber tidak berubah, hasil adalah salinan lepas',()=>{
  const D=fixture();const before=JSON.stringify(D);
  const r=load(D).X.exportJSON('a');
  r.data.records.servisLogs[0].item='diubah';r.data.vehicle.name='diubah';
  assert.strictEqual(JSON.stringify(D),before);
});
test('gagal serialisasi atau unduhan: fail-closed',()=>{
  const D=fixture();D.servisLogs[0].self=D.servisLogs[0];
  const a=load(D);assert.strictEqual(a.X.exportJSON('a').ok,false);assert.strictEqual(a.files.length,0);
  const b=load(fixture(),false);assert.strictEqual(b.X.exportJSON('a').ok,false);
  assert.ok(!b.toasts.some((m)=>m.startsWith('✅')));
});
test('berkas sumber arsip ikut di-bundle',()=>{
  assert.ok(fs.readFileSync(path.join(__dirname,'../scripts/build.js'),'utf8').includes("'modules/vehicle/fuel-dashboard.js'"));
  assert.ok(fs.readFileSync(path.join(__dirname,'../app-bundle-b.min.js'),'utf8').includes('kw-vehicle-records'));
});
