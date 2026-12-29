const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const base={materialId:'m',name:'S',lengthMm:3000,quantity:3,cost:300};

test('UCP lot: lot, pemasok, reservasi opsional dan divalidasi',async()=>{
  const {makeStock}=await ucp('domain/models.js');
  const old=makeStock({...base,lot:'',supplier:'',reservedProjectId:'',reservedQty:''});
  assert.ok(!['lot','supplier','reservedQty','reservedProjectId'].some(k=>k in old));
  const s=makeStock({...base,lot:' L1 ',supplier:'Toko',reservedProjectId:'a',reservedQty:'2'});
  assert.deepStrictEqual([s.lot,s.supplier,s.reservedProjectId,s.reservedQty],['L1','Toko','a',2]);
  assert.strictEqual(makeStock({...base,reservedProjectId:'a'}).reservedQty,3);
  assert.ok(!('reservedQty' in makeStock({...base,reservedProjectId:'a',reservedQty:'0'})));
  for(const bad of [{reservedQty:'1'},{reservedProjectId:'a',reservedQty:'4'},{reservedProjectId:'a',reservedQty:'-1'},{reservedProjectId:'a',reservedQty:'1.5'}])assert.throws(()=>makeStock({...base,...bad}));
});

test('UCP lot: unit dicadangkan tidak tersedia untuk proyek lain atau tanpa proyek',async()=>{
  const {available,heldUnits}=await ucp('domain/inventory.js');
  const stocks=[{id:'s',materialId:'m',quantity:3,reservedProjectId:'a',reservedQty:2},{id:'t',materialId:'m',quantity:1}];
  const q=p=>available(stocks,p).map(s=>s.quantity);
  assert.deepStrictEqual([q('a'),q('b'),q('')],[[3,1],[1,1],[1,1]]);
  assert.deepStrictEqual([heldUnits(stocks,'a',['m']),heldUnits(stocks,'b',['m']),heldUnits(stocks,'b',['x'])],[0,2,0]);
  assert.strictEqual(stocks[0].quantity,3);
});

test('UCP lot: terapkan job mengurangi cadangan sendiri, menolak cadangan orang lain, batal memulihkan',async()=>{
  const {applyPlan,revertPlan}=await ucp('domain/inventory.js');
  const stock={id:'s',materialId:'m',name:'S',lengthUm:3000000,widthUm:null,quantity:2,cost:100,lot:'L1',supplier:'Toko',reservedProjectId:'a',reservedQty:1};
  const plan=(projectId,n=1)=>({id:'p',projectId,result:{unplaced:[],stock:{length:3000000,trim:0,kerf:0},bars:Array.from({length:n},()=>({stockId:'s',stock:{length:3000000},cost:100,usedUm:1000000,items:[{partId:'x',lengthUm:1000000}]}))}});
  assert.throws(()=>applyPlan(plan('b',2),[stock],1,()=>'n'),/dicadangkan/);
  const other=applyPlan(plan('b'),[stock],1,()=>'n').stocks[0];
  assert.deepStrictEqual([other.quantity,other.reservedQty],[1,1]);
  let i=0;const out=applyPlan(plan('a'),[stock],1,()=>'n'+i++);
  assert.strictEqual(out.stocks[0].quantity,1);assert.ok(!('reservedQty' in out.stocks[0])&&!('reservedProjectId' in out.stocks[0]));
  const rest=out.stocks.find(s=>s.remnant);
  assert.deepStrictEqual([rest.lot,rest.supplier,rest.reservedQty],['L1','Toko',undefined]);
  const back=revertPlan(out.plan,out.stocks).stocks[0];
  assert.deepStrictEqual([back.quantity,back.reservedQty,back.reservedProjectId],[2,1,'a']);
});

test('UCP lot: label stok memuat lot dan pemasok tanpa menjadi HTML',async()=>{
  const {stockLabelsHtml}=await ucp('ui/report.js');
  const html=stockLabelsHtml([{id:'s',materialId:'m',name:'S',lengthUm:1000,quantity:1,lot:'<L>',supplier:'Toko'}],[]).html;
  assert.match(html,/Lot &lt;L&gt; · Toko/);assert.ok(!html.includes('<L>'));
});
