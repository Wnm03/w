const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const count=r=>(r.bars||r.sheets).length;
// Data stok kedua berjumlah 0 mematikan percobaan ulang: dipakai sebagai pembanding cara lama.
async function compare(kind,stock,parts){
  const {optimizeMulti}=await ucp('engines/multi.js');
  const run=stocks=>optimizeMulti(kind,{stocks,parts,kerf:3000});
  const before=run([stock,{...stock,id:'z',quantity:0}]),after=run([stock]);
  assert.strictEqual(count(before),5);
  assert.strictEqual(count(after),4);
  assert.strictEqual(after.metrics.unplaced,0);
  assert.strictEqual(after.metrics.placed,parts.reduce((n,p)=>n+p.quantity,0));
  assert.deepStrictEqual(run([stock]),after);
  // Jumlah stok yang tersedia tetap dipatuhi.
  assert.ok(count(run([{...stock,quantity:3}]))<=3);
}
test('UCP optimizer: batang hemat satu lewat percobaan ulang',()=>compare('1d',{id:'s',quantity:99,lengthUm:4000000},
  [[46,1],[112,5],[112,4],[89,1],[78,5]].map(([l,q],i)=>({id:'p'+i,name:'p'+i,lengthUm:l*10000,quantity:q}))));
test('UCP optimizer: panel hemat satu lembar lewat percobaan ulang',()=>compare('2d',{id:'s',quantity:99,widthUm:1220000,lengthUm:2440000},
  [[82,115,3],[65,143,4],[58,65,2]].map(([w,l,q],i)=>({id:'p'+i,name:'p'+i,widthUm:w*10000,lengthUm:l*10000,quantity:q,allowRotate:true}))));
