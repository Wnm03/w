const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const load=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const base={materialId:'m',name:'Sisi',lengthMm:720,widthMm:560,quantity:2};

test('edging: tanpa isian, part dan ukuran potong tidak berubah',async()=>{
  const {makePart}=await load('domain/models.js'),{allowParts}=await load('domain/inventory.js');
  const p=makePart(base);
  assert.ok(!('edgeL' in p)&&!('edgeW' in p));
  assert.deepStrictEqual(allowParts([p],{}),[p]);
});

test('edging: ukuran potong dikurangi tebal per sisi, panjang edging dari ukuran jadi',async()=>{
  const {makePart}=await load('domain/models.js'),{allowParts}=await load('domain/inventory.js'),{edgingRows,stampEdges,edgeTotalUm}=await load('domain/edging.js');
  const p=makePart({...base,edgeL:2,edgeW:1}),m={id:'m',name:'Multipleks',edgingThicknessUm:1000,edgingPrice:3000};
  const [c]=allowParts([p],m);
  assert.deepStrictEqual([c.lengthUm,c.widthUm],[719000,558000]);
  const {rows,warnings}=edgingRows([p],[m]);
  assert.deepStrictEqual([rows[0].qty,rows[0].price,warnings.length],[4,3000,0]); // 2×(2×720+560)=4000 mm
  const r=stampEdges({sheets:[{placements:[{partId:p.id},{partId:p.id}]}]},[p]);
  assert.strictEqual(edgeTotalUm(r),4000000);
  assert.throws(()=>allowParts([makePart({...base,widthMm:1,edgeL:2})],m),/tebal edging/);
  assert.throws(()=>makePart({...base,edgeL:3}));
});

test('edging: CSV bolak-balik, RAB CSV tidak menggandakan baris edging',async()=>{
  const {makePart}=await load('domain/models.js'),{partsToCsv,partsFromCsv}=await load('domain/csv.js'),{parseRab,computeRab}=await load('domain/rab.js');
  const ctx={materials:[{id:'m',name:'M'}],projects:[],parts:[]},p=makePart({...base,edgeL:1});
  const {add}=partsFromCsv(partsToCsv([p],ctx),ctx);
  assert.deepStrictEqual([add[0].edgeL,add[0].edgeW],[1,undefined]);
  assert.strictEqual(partsFromCsv(partsToCsv([p],ctx),{...ctx,parts:[p]}).skipped,1);
  assert.strictEqual(parseRab('edging;Edging M;m;4;3000').items.length,0);
  assert.strictEqual(computeRab([],{set:{cadangan:0,jasa:0,overhead:0,alokasi:0,profit:0},items:[{group:'edging',qty:4,price:3000}]}).total,12000);
});

test('studio: tempel part, simulasi dengan edging lolos pemeriksaan',async()=>{
  const {parseQuickParts,makeSpec,engineInput,checkSimulation}=await load('domain/simulation.js'),{optimizeMulti}=await load('engines/multi.js');
  const rows=parseQuickParts('nama\tpanjang\tlebar\tjumlah\nSisi\t720\t560\t2\t2\t1\nAmbalan\t600,5\t300',true);
  assert.deepStrictEqual(rows.map(r=>[r.quantity,r.edgeL,r.edgeW]),[['2','2','1'],['1','0','0']]);
  assert.throws(()=>parseQuickParts('A;100;x',true),/Baris 1|Tidak ada/);
  assert.throws(()=>parseQuickParts('A;100;50\nB;abc;50',true),/Baris 2/);
  const spec=makeSpec({kind:'2d',kerf:'3',trim:'0',edgeThick:'1',stocks:[{length:'2440',width:'1220',quantity:'2'}],parts:rows});
  const out=optimizeMulti('2d',engineInput(spec));
  assert.strictEqual(out.status,'FEASIBLE');
  assert.deepStrictEqual(checkSimulation(spec,out),{valid:true,errors:[]});
  assert.ok(out.sheets[0].placements.some(p=>p.width===558000||p.height===558000));
});

test('statistik potongan: dihitung dari urutan potong',async()=>{
  const {cutStats}=await load('ui/steps.js');
  const s=cutStats({stock:{trim:0,kerf:0},sheets:[{id:'sheet-1',stock:{width:1000000,height:2000000,trim:0},placements:[{name:'A',x:0,y:0,width:1000000,height:500000}]}]});
  assert.deepStrictEqual([s.cuts,s.lengthUm,s.unknown],[1,1000000,0]);
});
