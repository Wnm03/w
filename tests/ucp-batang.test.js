const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const stock=(q,L=10000)=>({id:'s',materialId:'m',name:'Utuh',lengthUm:L,widthUm:null,quantity:q,cost:1});
const parts=list=>list.map(([lengthUm,quantity],i)=>({id:'p'+i,name:'p'+i,materialId:'m',lengthUm,quantity}));

test('batang: kasus yang FFD butuh 3 batang, hasil menjadi 2',async()=>{
  const {optimizeMulti}=await ucp('engines/multi.js'),{optimize1D}=await ucp('engines/linear1d.js');
  const list=parts([[5000,1],[4000,1],[3000,3],[2000,1]]);
  assert.strictEqual(optimize1D({stockLengthUm:10000,parts:list}).bars.length,3);
  assert.strictEqual(optimizeMulti('1d',{stocks:[stock(10)],parts:list}).bars.length,2);
});
test('batang: acak 300 kasus selalu valid (kerf, trim, stok) dan tidak lebih boros dari FFD',async()=>{
  const {optimizeMulti}=await ucp('engines/multi.js'),{optimize1D}=await ucp('engines/linear1d.js'),{validate1D}=await ucp('engines/validator.js');
  let seed=7;const rnd=n=>(seed=(seed*48271)%2147483647)%n+1;
  for(let i=0;i<300;i++){
    const list=parts(Array.from({length:rnd(7)},()=>[500+rnd(6000),rnd(6)])),kerf=rnd(4)-1,trim=rnd(100);
    const r=optimizeMulti('1d',{stocks:[stock(100)],parts:list,kerf,trim});
    const check=validate1D(r,{stockLengthUm:10000,parts:list,kerfUm:kerf,endTrimUm:trim});
    assert.deepStrictEqual(check.errors,[]);
    assert.ok(r.bars.length<=optimize1D({stockLengthUm:10000,parts:list,kerfUm:kerf,endTrimUm:trim}).bars.length,'kasus '+i);
  }
});
