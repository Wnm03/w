const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const stock=(quantity,o={})=>({id:'s',materialId:'m',name:'Utuh',lengthUm:4000000,widthUm:null,quantity,cost:100000,...o});
const parts=[{id:'p',materialId:'m',name:'Rangka',lengthUm:1500000,quantity:5}];

test('beli: hanya kekurangan setelah stok yang ada; jumlah 0 tetap jadi ukuran beli',async()=>{
  const {purchaseNeeds}=await ucp('engines/multi.js');
  assert.deepStrictEqual(purchaseNeeds('1d',{stocks:[stock(3)],parts}).buy,[]);
  assert.strictEqual(purchaseNeeds('1d',{stocks:[stock(1)],parts}).buy[0].quantity,2);
  const none=purchaseNeeds('1d',{stocks:[stock(0)],parts});
  assert.deepStrictEqual([none.buy[0].quantity,none.buy[0].cost,none.unmet],[3,100000,[]]);
});
test('beli: terlalu besar, tebal tanpa ukuran, dan sisa potongan tidak dibeli',async()=>{
  const {purchaseNeeds}=await ucp('engines/multi.js');
  assert.strictEqual(purchaseNeeds('1d',{stocks:[stock(1)],parts:[{...parts[0],lengthUm:5000000,quantity:1}]}).unmet[0].reason,'oversize');
  assert.strictEqual(purchaseNeeds('1d',{stocks:[stock(1,{thicknessUm:9000})],parts:[{...parts[0],thicknessUm:18000}]}).unmet[0].reason,'tebal');
  const r=purchaseNeeds('1d',{stocks:[stock(1,{remnant:true,lengthUm:1600000})],parts});
  assert.deepStrictEqual([r.buy,r.unmet[0].quantity,r.unmet[0].reason],[[],4,'ukuran']);
});
test('beli: potongan dari job yang sudah diterapkan tidak dibeli lagi',async()=>{
  const {uncut}=await ucp('domain/inventory.js');
  const plan={applied:{},result:{bars:[{items:[{partId:'p'},{partId:'p'}]}]}};
  assert.strictEqual(uncut(parts,[plan])[0].quantity,3);
  assert.strictEqual(uncut(parts,[{...plan,applied:undefined}])[0].quantity,5);
});
