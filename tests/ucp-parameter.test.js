const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));

test('UCP parameter: cadangan dan sisa minimum opsional, 0 disimpan, nilai salah ditolak',async()=>{
  const {makeMaterial}=await ucp('domain/models.js');
  const old=makeMaterial({name:'Lama',sparePct:'',minRemnantMm:''});
  assert.ok(!('sparePct' in old)&&!('minRemnantUm' in old));
  const m=makeMaterial({name:'M',sparePct:'0',minRemnantMm:'250.5'});
  assert.deepStrictEqual([m.sparePct,m.minRemnantUm],[0,250500]);
  for(const bad of [{sparePct:'-1'},{sparePct:'101'},{minRemnantMm:'-1'},{minRemnantMm:'x'}])assert.throws(()=>makeMaterial({name:'X',...bad}));
});

test('UCP parameter: RAB memakai cadangan material, 0 mengalahkan global, kosong ikut global',async()=>{
  const {computeRab,cutLines}=await ucp('domain/rab.js'),set={cadangan:10,jasa:0,overhead:0,alokasi:0,profit:0};
  const line=(name,spare)=>({group:'potong',name,unit:'batang',qty:10,price:100,...(spare!==undefined&&{spare})});
  assert.deepStrictEqual(computeRab([line('a'),line('b',0),line('c',25)],{set,items:[]}).rows.map(r=>r.qty),[11,10,13]);
  const parts=[{id:'p',projectId:'j',materialId:'m',name:'p',lengthUm:1000,widthUm:null,quantity:1}];
  const plans=[{projectId:'j',kind:'1d',materialName:'M',createdAt:'2026-01-01',result:{unplaced:[],bars:[{stock:{length:2000},cost:5,items:[{partId:'p',lengthUm:1000}]}]}}];
  const out=cutLines('j',plans,parts,[{id:'m',name:'M',sparePct:5}]);
  assert.strictEqual(out.lines[0].spare,5);assert.match(out.notes.join(),/cadangan khusus 5%/);
  assert.ok(!('spare' in cutLines('j',plans,parts,[{id:'m',name:'M'}]).lines[0]));
});

test('UCP parameter: sisa minimum material dipakai biaya, laporan, dan penerapan stok',async()=>{
  const {stampMaterial,costing,unitWaste,applyPlan}=await ucp('domain/inventory.js'),{wasteHtml}=await ucp('ui/report.js');
  const make=material=>stampMaterial({unplaced:[],stock:{length:3000000,trim:0,kerf:0},bars:[{stockId:'s',stock:{length:3000000},cost:300,usedUm:2500000,items:[{partId:'p',lengthUm:2500000}]}]},material);
  const stocks=[{id:'s',materialId:'m',name:'S',lengthUm:3000000,widthUm:null,quantity:1,cost:300}];
  const left=(r,min)=>applyPlan({id:'x',result:r},stocks,min,()=>'n').stocks.filter(s=>s.remnant).length;
  // Sisa 500 mm: nilai umum 300 menyimpannya, material 600 membuangnya.
  assert.strictEqual(left(make({}),300000),1);
  assert.strictEqual(left(make({minRemnantUm:600000}),300000),0);
  assert.strictEqual(left(make({minRemnantUm:400000}),900000),1);
  assert.strictEqual(left(make({minRemnantUm:0}),900000),1);
  const high=make({minRemnantUm:600000});
  assert.strictEqual(costing(high,300000).remnant,0);
  assert.strictEqual(unitWaste(high,300000)[0].kept,0);
  assert.match(wasteHtml({name:'J',materialName:'M',createdAt:'2026-01-01',result:high},300000),/minimal 600 mm/);
});

test('UCP parameter: end allowance dan toleransi opsional dan divalidasi',async()=>{
  const {makeMaterial}=await ucp('domain/models.js');
  const old=makeMaterial({name:'Lama',endAllowMm:'',tolMm:''});
  assert.ok(!('endAllowUm' in old)&&!('tolUm' in old));
  const m=makeMaterial({name:'M',endAllowMm:'5',tolMm:'0.5'});
  assert.deepStrictEqual([m.endAllowUm,m.tolUm],[5000,500]);
  for(const bad of [{endAllowMm:'-1'},{endAllowMm:'1001'},{tolMm:'101'},{tolMm:'x'}])assert.throws(()=>makeMaterial({name:'X',...bad}));
});

test('UCP parameter: end allowance memanjangkan potongan, ukuran part tetap, RAB cocok, operator diberi tahu',async()=>{
  const {allowParts,stampMaterial}=await ucp('domain/inventory.js'),{optimizeMulti}=await ucp('engines/multi.js'),{cutLines}=await ucp('domain/rab.js'),{operatorHtml,reportHtml,labelsHtml}=await ucp('ui/report.js');
  const material={id:'m',name:'M',endAllowUm:5000,tolUm:500};
  const parts=[{id:'p',projectId:'j',materialId:'m',name:'p',lengthUm:1000000,widthUm:null,quantity:3}];
  const stocks=[{id:'s',materialId:'m',name:'S',lengthUm:3000000,widthUm:null,quantity:5,cost:10}];
  const run=list=>stampMaterial(optimizeMulti('1d',{stocks,parts:list}),material);
  // Tanpa tambahan 3×1000 muat satu batang; dengan +5 butuh dua.
  assert.strictEqual(optimizeMulti('1d',{stocks,parts}).bars.length,1);
  const result=run(allowParts(parts,material));
  assert.strictEqual(result.bars.length,2);
  assert.ok(result.bars.every(b=>b.items.every(i=>i.lengthUm===1005000)));
  assert.strictEqual(parts[0].lengthUm,1000000);
  assert.strictEqual(allowParts(parts,{}),parts);
  assert.strictEqual(allowParts([{...parts[0],shape:'L'}],material)[0].lengthUm,1000000);
  const plan={name:'J',materialName:'M',projectId:'j',kind:'1d',createdAt:'2026-01-01',result};
  assert.deepStrictEqual(cutLines('j',[plan],parts,[material],stocks).warnings,[]);
  // Job lama tanpa tambahan harus diminta hitung ulang setelah allowance diisi.
  const old={...plan,result:optimizeMulti('1d',{stocks,parts})};
  assert.match(cutLines('j',[old],parts,[material],stocks).warnings.join(),/hitung ulang/);
  for(const html of [operatorHtml(plan,1),reportHtml(plan)]){assert.match(html,/tambahan panjang 5 mm/);assert.match(html,/±0,5 mm/);}
  assert.match(labelsHtml(plan),/ukuran potong \(\+5 mm\)/);
  assert.doesNotMatch(operatorHtml({...plan,result:old.result},1),/tambahan panjang/);
});

test('UCP parameter: end allowance pada panel menambah sisi panjang part',async()=>{
  const {allowParts}=await ucp('domain/inventory.js'),{optimizeMulti}=await ucp('engines/multi.js'),{cutLines}=await ucp('domain/rab.js');
  const material={id:'m',name:'M',endAllowUm:10000},parts=[{id:'p',projectId:'j',materialId:'m',name:'p',lengthUm:500000,widthUm:300000,quantity:2,allowRotate:true}];
  const stocks=[{id:'s',materialId:'m',name:'S',widthUm:1220000,lengthUm:2440000,quantity:1,cost:10}];
  const result=optimizeMulti('2d',{stocks,parts:allowParts(parts,material)});
  assert.ok(result.sheets[0].placements.every(q=>[q.width,q.height].sort().join()===[300000,510000].sort().join()));
  assert.deepStrictEqual(cutLines('j',[{projectId:'j',kind:'2d',materialName:'M',createdAt:'2026-01-01',result}],parts,[material],stocks).warnings,[]);
});

test('UCP parameter: kerf X/Y opsional dan divalidasi',async()=>{
  const {makeMaterial}=await ucp('domain/models.js'),{axisKerfOf}=await ucp('domain/inventory.js');
  assert.deepStrictEqual(axisKerfOf(makeMaterial({name:'Lama',kerfXMm:'',kerfYMm:''})),{});
  assert.deepStrictEqual(axisKerfOf(makeMaterial({name:'M',kerfXMm:'0',kerfYMm:'4.5'})),{kerfX:0,kerfY:4500});
  for(const bad of [{kerfXMm:'-1'},{kerfYMm:'101'}])assert.throws(()=>makeMaterial({name:'X',...bad}));
});

test('UCP parameter: kerf X/Y dipakai per arah oleh panel, validator, urutan potong, dan lembar operator',async()=>{
  const {optimizeMulti}=await ucp('engines/multi.js'),{validatePanelPlan}=await ucp('engines/validator.js'),{cutSteps}=await ucp('domain/biaya.js'),{operatorHtml}=await ucp('ui/report.js');
  const parts=[{id:'p',name:'p',widthUm:500000,lengthUm:500000,quantity:4,allowRotate:false}];
  const sheet=(w,h)=>[{id:'s',materialId:'m',name:'S',widthUm:w,lengthUm:h,quantity:1,cost:1}];
  // Lebar pas 500+2+500, panjang pas 500+10+500.
  const stocks=sheet(1002000,1010000),input={stocks,parts,kerf:3000,kerfX:2000,kerfY:10000};
  const result=optimizeMulti('2d',input);
  assert.strictEqual(result.unplaced.length,0);
  assert.deepStrictEqual([...new Set(result.sheets[0].placements.map(q=>`${q.x},${q.y}`))].sort(),['0,0','0,510000','502000,0','502000,510000']);
  assert.ok(optimizeMulti('2d',{stocks,parts,kerf:3000}).unplaced.length>0);
  const check={stockWidth:1002000,stockHeight:1010000,parts,kerf:3000};
  assert.ok(validatePanelPlan(result,{...check,kerfX:2000,kerfY:10000}).valid);
  assert.ok(!validatePanelPlan(result,{...check,kerfX:3000,kerfY:10000}).valid);
  assert.ok(!validatePanelPlan(result,{...check,kerfX:2000,kerfY:11000}).valid);
  assert.deepStrictEqual([result.stock.kerfX,result.stock.kerfY],[2000,10000]);
  assert.ok(!('kerfX' in optimizeMulti('2d',{stocks,parts,kerf:3000}).stock));
  assert.ok(cutSteps(result.sheets[0],result.stock));
  assert.match(operatorHtml({name:'J',materialName:'M',createdAt:'2026-01-01',result},1),/tegak 2 mm, datar 10 mm/);
});

test('UCP parameter: gulungan memakai kerf per arah; bentuk L memakai kerf terbesar',async()=>{
  const {optimizeMulti}=await ucp('engines/multi.js');
  const stocks=[{id:'s',materialId:'m',name:'S',widthUm:1002000,lengthUm:5000000,quantity:1,cost:1}];
  const parts=[{id:'p',name:'p',widthUm:500000,lengthUm:500000,quantity:4,allowRotate:false}];
  const roll=optimizeMulti('2d',{stocks,parts,kerf:3000,kerfX:2000,kerfY:10000,roll:true});
  assert.strictEqual(roll.sheets[0].usedUm,1010000);
  const shaped=[{id:'l',name:'l',shape:'L',widthUm:200000,lengthUm:200000,notchWidthUm:100000,notchLengthUm:100000,quantity:2,allowRotate:true}];
  const out=optimizeMulti('2d',{stocks,parts:shaped,kerf:3000,kerfX:1000,kerfY:8000});
  assert.strictEqual(out.stock.kerf,8000);assert.ok(!('kerfX' in out.stock));
});

test('UCP parameter: grade dan edging opsional, divalidasi, tampil di laporan dan label tanpa menjadi HTML',async()=>{
  const {makeMaterial}=await ucp('domain/models.js'),{stampMaterial,costing}=await ucp('domain/inventory.js'),{optimizeMulti}=await ucp('engines/multi.js'),{operatorHtml,reportHtml,labelsHtml,stockLabelsHtml}=await ucp('ui/report.js');
  const old=makeMaterial({name:'Lama',grade:'',edging:'',edgingPrice:''});
  assert.ok(!['grade','edging','edgingPrice'].some(k=>k in old));
  assert.throws(()=>makeMaterial({name:'X',edgingPrice:'-1'}));assert.throws(()=>makeMaterial({name:'X',edgingPrice:'x'}));
  const material=makeMaterial({name:'M',grade:'<A>',edging:'PVC 1 mm',edgingPrice:'2500'});
  const stocks=[{id:'s',materialId:material.id,name:'S',widthUm:1000000,lengthUm:1000000,quantity:1,cost:100}];
  const parts=[{id:'p',name:'p',widthUm:500000,lengthUm:500000,quantity:1,allowRotate:true}];
  const run=()=>optimizeMulti('2d',{stocks,parts}),result=stampMaterial(run(),material),plan={name:'J',materialName:'M',createdAt:'2026-01-01',result};
  assert.deepStrictEqual(costing(result,1),costing(run(),1));
  for(const html of [operatorHtml(plan,1),reportHtml(plan),labelsHtml(plan)]){assert.match(html,/&lt;A&gt;/);assert.match(html,/PVC 1 mm/);assert.ok(!html.includes('<A>'));}
  assert.match(operatorHtml(plan,1),/Rp 2\.500\/m/);
  assert.match(stockLabelsHtml(stocks,[material]).html,/Grade &lt;A&gt;/);
  assert.doesNotMatch(operatorHtml({...plan,result:run()},1),/Grade|Edging/);
});
