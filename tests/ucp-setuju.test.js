const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const parts=[{id:'p',materialId:'m',projectId:'P',name:'R',lengthUm:1000000,quantity:2}],mats=[{id:'m',name:'Hollow'}];
const job=(id,day,bars,o={})=>({id,projectId:'P',kind:'1d',materialName:'Hollow',createdAt:`2026-01-0${day}T00:00:00Z`,result:{unplaced:[],bars:Array.from({length:bars},()=>({stock:{length:4000000},cost:10,items:Array.from({length:2/bars},()=>({partId:'p',lengthUm:1000000}))}))},...o});

test('setuju: RAB memakai job yang disetujui, bukan yang terbaru, dan memberi info',async()=>{
  const {cutLines}=await ucp('domain/rab.js'),{approvePlan,versionOf}=await ucp('domain/inventory.js');
  const lama=job('a',1,1),baru=job('b',2,2);
  assert.strictEqual(cutLines('P',[lama,baru],parts,mats).lines[0].qty,2);
  const [ok]=approvePlan(lama,[lama,baru]),out=cutLines('P',[ok,baru],parts,mats);
  assert.strictEqual(out.lines[0].qty,1);
  assert.match(out.notes[0],/disetujui v1/);
  assert.deepStrictEqual(out.warnings,[]);
  assert.strictEqual(versionOf(baru,[lama,baru]),2);
  // Menyetujui yang baru mencabut persetujuan lama.
  const changed=approvePlan(baru,[ok,baru]);
  assert.deepStrictEqual(changed.map(p=>[p.id,Boolean(p.approved)]),[['b',true],['a',false]]);
});
test('setuju: ditolak bila belum lengkap atau tanpa proyek; job usang tetap diperingatkan',async()=>{
  const {cutLines}=await ucp('domain/rab.js'),{approvePlan}=await ucp('domain/inventory.js');
  const a=job('a',1,1);
  assert.throws(()=>approvePlan({...a,projectId:null},[a]),/satu proyek/);
  assert.throws(()=>approvePlan({...a,result:{...a.result,unplaced:[{partId:'p'}]}},[a]),/belum terpasang/);
  const [ok]=approvePlan(a,[a]);
  assert.match(cutLines('P',[ok],[{...parts[0],quantity:3}],mats).warnings[0],/hitung ulang/);
});
