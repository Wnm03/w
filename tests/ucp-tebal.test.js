const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const load=async()=>({...await ucp('domain/models.js'),...await ucp('engines/multi.js'),...await ucp('domain/rab.js'),...await ucp('domain/csv.js'),...await ucp('domain/inventory.js')});
const stock=(t,o={})=>({id:'s'+t,materialId:'m',name:'S'+t,lengthUm:1e6,widthUm:1e6,thicknessUm:t?t*1000:null,quantity:1,cost:t*1000,...o});
const part=(id,t,o={})=>({id,materialId:'m',projectId:'P',name:id,lengthUm:900000,widthUm:900000,quantity:1,allowRotate:true,...(t&&{thicknessUm:t*1000}),...o});
const mats=[{id:'m',name:'Multiplek'}];
const plan=(result,createdAt='2026-01-01T00:00:00Z')=>({projectId:'P',kind:'2d',materialName:'Multiplek',createdAt,result});

test('tebal: part tanpa tebal ditolak bila stok punya lebih dari satu tebal',async()=>{
  const {optimizeMulti}=await load();
  assert.throws(()=>optimizeMulti('2d',{stocks:[stock(9),stock(18)],parts:[part('a'),part('b')]}),/Isi tebal part/);
  // Memilih satu stok tidak melewati aturan.
  assert.throws(()=>optimizeMulti('2d',{stocks:[stock(9)],parts:[part('a')],thicknesses:[9000,18000]}),/Isi tebal part/);
});
test('tebal: tiap part hanya ke stok setebal; tebal tanpa stok dilaporkan',async()=>{
  const {optimizeMulti}=await load();
  const r=optimizeMulti('2d',{stocks:[stock(9),stock(18)],parts:[part('a',18),part('b',18),part('c',12)]});
  assert.deepStrictEqual(r.sheets.map(s=>[s.stockId,s.placements.map(p=>p.partId)]),[['s18',['a']]]);
  assert.deepStrictEqual(r.unplaced.map(u=>[u.partId,u.reason]).sort(),[['b','stock'],['c','tebal']]);
  assert.strictEqual(r.metrics.placed,1);
});
test('tebal: satu tebal atau tanpa tebal hasilnya sama seperti data lama',async()=>{
  const {optimizeMulti}=await load();
  const parts=[part('a',0,{lengthUm:400000,widthUm:400000}),part('b',0,{lengthUm:400000,widthUm:400000})];
  const old=optimizeMulti('2d',{stocks:[stock(0)],parts});
  const one=optimizeMulti('2d',{stocks:[stock(18,{cost:0})],parts:[part('a',18,{lengthUm:400000,widthUm:400000}),parts[1]]});
  assert.strictEqual(one.sheets.length,1);
  assert.deepStrictEqual(one.sheets[0].placements,old.sheets[0].placements);
  assert.ok(!('thicknessUm' in old.sheets[0]));
});
test('tebal RAB: nama memuat tebal hanya bila material punya lebih dari satu tebal; job dua tebal tidak saling menimpa',async()=>{
  const {optimizeMulti,cutLines}=await load();
  const stocks=[stock(9),stock(18)],parts=[part('a',9),part('b',18)];
  const j9=plan(optimizeMulti('2d',{stocks:[stocks[0]],parts:[parts[0]],thicknesses:[9000,18000]}));
  const j18=plan(optimizeMulti('2d',{stocks:[stocks[1]],parts:[parts[1]],thicknesses:[9000,18000]}),'2026-01-02T00:00:00Z');
  const out=cutLines('P',[j9,j18],parts,mats,stocks);
  assert.deepStrictEqual(out.warnings,[]);
  assert.deepStrictEqual(out.lines.map(l=>l.name).sort(),['Multiplek 1000x1000 mm tebal 18 mm','Multiplek 1000x1000 mm tebal 9 mm']);
  const single=cutLines('P',[plan(optimizeMulti('2d',{stocks:[stocks[1]],parts:[parts[1]]}))],[parts[1]],mats,[stocks[1]]);
  assert.strictEqual(single.lines[0].name,'Multiplek 1000x1000 mm');
  // Job lama tanpa informasi tebal pada material dua tebal harus dihitung ulang.
  const stale=plan({...j9.result,sheets:j9.result.sheets.map(({thicknessUm,...s})=>s)});
  assert.match(cutLines('P',[stale],[parts[0]],mats,stocks).warnings.join(),/hitung ulang/);
});
test('tebal CSV: kolom tebal_mm, CSV lama tetap terbaca dan tidak menggandakan part',async()=>{
  const {makePart,partsFromCsv,partsToCsv}=await load();
  const ctx={materials:mats,projects:[]},p=makePart({materialId:'m',name:'Sisi',lengthMm:'50',widthMm:'30',thicknessMm:'1.8',sizeUnit:'cm'});
  assert.strictEqual(p.thicknessUm,18000);
  const csv=partsToCsv([p],ctx);
  assert.match(csv,/tebal_mm/);
  assert.strictEqual(partsFromCsv(csv,{...ctx,parts:[p]}).skipped,1);
  const lama='nama;material;panjang_mm;lebar_mm;jumlah\nSisi;Multiplek;500;300;1';
  assert.strictEqual(partsFromCsv(lama,{...ctx,parts:[p]}).skipped,1);
  assert.strictEqual(partsFromCsv(lama,{...ctx,parts:[]}).add[0].thicknessUm,undefined);
  assert.ok(!partsToCsv([makePart({materialId:'m',lengthMm:'5'})],ctx).includes('tebal_mm'));
});
test('tebal: sisa potongan membawa tebal stok asalnya; poligon menyimpan tebal',async()=>{
  const {optimizeMulti,applyPlan,makePart}=await load();
  const stocks=[stock(9),stock(18)],result=optimizeMulti('2d',{stocks,parts:[part('b',18,{lengthUm:500000})]});
  const out=applyPlan({id:'j',result},stocks,100000,()=>'r');
  assert.ok(out.stocks.filter(s=>s.remnant).every(s=>s.thicknessUm===18000));
  assert.strictEqual(makePart({materialId:'m',shape:'polygon',points:'0,0; 60,0; 0,40',sizeUnit:'cm',thicknessMm:'0.9'}).thicknessUm,9000);
});
