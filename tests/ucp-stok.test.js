const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const load=async()=>({...await ucp('domain/inventory.js'),...await ucp('engines/multi.js')});
const stocks=[{id:'s',materialId:'m',name:'Utuh',lengthUm:4000000,widthUm:null,quantity:3,cost:100000}];
const parts=[{id:'p',materialId:'m',name:'Rangka',lengthUm:1500000,quantity:2}];
const job=(opt,id)=>({id,name:id,result:opt('1d',{stocks,parts})});
const merge=(list,out)=>[...list.filter(s=>!(out.removed||[]).includes(s.id)&&!out.stocks.some(x=>x.id===s.id)),...out.stocks];

test('stok: job kedua untuk part yang sama ditolak; batch yang masih kurang boleh',async()=>{
  const {optimizeMulti,applyPlan,assertNotCutTwice}=await load();
  const a=job(optimizeMulti,'A'),b=job(optimizeMulti,'B'),done=applyPlan(a,stocks,100000,()=>'r').plan;
  assert.throws(()=>assertNotCutTwice(b,[done,b],parts),/sudah dipotong 2 dari 2/);
  assert.doesNotThrow(()=>assertNotCutTwice(b,[done,b],[{...parts[0],quantity:4}]));
  assert.doesNotThrow(()=>assertNotCutTwice(b,[a,b],parts));
});
test('stok: batalkan mengembalikan jumlah dan menghapus sisa; tidak bisa dua kali',async()=>{
  const {optimizeMulti,applyPlan,revertPlan}=await load();
  const out=applyPlan(job(optimizeMulti,'A'),stocks,100000,()=>'r'),after=merge(stocks,out);
  assert.strictEqual(after.find(s=>s.id==='s').quantity,2);
  const back=revertPlan(out.plan,after);
  assert.deepStrictEqual(merge(after,back),stocks);
  assert.ok(!back.plan.applied);
  assert.strictEqual(back.plan.reverted.length,1);
  assert.throws(()=>revertPlan(back.plan,stocks),/belum diterapkan/);
});
test('stok: batalkan ditolak bila sisa sudah dipakai atau stok asal dihapus',async()=>{
  const {optimizeMulti,applyPlan,revertPlan}=await load();
  const out=applyPlan(job(optimizeMulti,'A'),stocks,100000,()=>'r'),after=merge(stocks,out);
  assert.throws(()=>revertPlan(out.plan,after.map(s=>s.id==='r'?{...s,quantity:0}:s)),/sudah dipakai/);
  assert.throws(()=>revertPlan(out.plan,after.filter(s=>s.id!=='s')),/sudah dihapus/);
});
