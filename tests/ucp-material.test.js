const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

test('UCP material: kerf/trim opsional disimpan, kosong tidak menambah field, nilai salah ditolak',async()=>{
  const {makeMaterial}=await import(pathToFileURL(path.join(__dirname,'..','ucp','src','domain','models.js')));
  const m=makeMaterial({name:'Plat 201',group:'Logam',kerfMm:'1.5',trimMm:'0'});
  assert.deepStrictEqual([m.group,m.kerfUm,m.trimUm],['Logam',1500,0]);
  assert.ok(!('kerfUm' in makeMaterial({name:'Lama'})));
  assert.throws(()=>makeMaterial({name:'X',kerfMm:'-1'}));
});

test('UCP stok: harga per meter dan m² jadi biaya per unit; dimensi kurang ditolak',async()=>{
  const {makeStock}=await import(pathToFileURL(path.join(__dirname,'..','ucp','src','domain','models.js')));
  assert.strictEqual(makeStock({materialId:'a',lengthMm:6000,cost:10000,priceBasis:'m'}).cost,60000);
  assert.strictEqual(makeStock({materialId:'a',lengthMm:2440,widthMm:1220,cost:30000,priceBasis:'m2'}).cost,89304);
  assert.strictEqual(makeStock({materialId:'a',lengthMm:6000,cost:5000}).cost,5000);
  assert.throws(()=>makeStock({materialId:'a',lengthMm:6000,cost:1,priceBasis:'m2'}));
});

const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
test('UCP satuan: cm/inci/feet jadi µm integer, ketikan asli tersimpan, mm tetap seperti data lama',async()=>{
  const {makePart,makeStock}=await ucp('domain/models.js');
  const p=makePart({materialId:'m',lengthMm:'2',widthMm:'0.125',sizeUnit:'ft'});
  assert.deepStrictEqual([p.lengthUm,p.widthUm,p.input],[609600,38100,{unit:'ft',lengthMm:'2',widthMm:'0.125'}]);
  assert.strictEqual(makeStock({materialId:'m',lengthMm:'96',widthMm:'48',sizeUnit:'in',cost:10,priceBasis:'m2'}).lengthUm,2438400);
  assert.ok(!('input' in makePart({materialId:'m',lengthMm:'5'})));
  assert.throws(()=>makePart({materialId:'m',lengthMm:'5',sizeUnit:'yd'}));
});
test('UCP serat: orientasi dikunci walau boleh putar, dan validator menolak yang salah',async()=>{
  const {optimizePanel2D}=await ucp('engines/panel2d.js');const {validatePanelPlan}=await ucp('engines/validator.js');
  const run=(grain,w,l)=>{const parts=[{id:'a',name:'a',widthUm:w,lengthUm:l,quantity:1,allowRotate:true,grain}],input={stockWidth:1000,stockHeight:2000,parts};return {input,r:optimizePanel2D(input)};};
  assert.strictEqual(run('length',1500,800).r.unplaced.length,1);
  assert.strictEqual(run(undefined,1500,800).r.unplaced.length,0);
  const {input,r}=run('width',1500,800);const q=r.sheets[0].placements[0];
  assert.deepStrictEqual([q.width,q.height,q.rotated],[800,1500,true]);
  assert.ok(validatePanelPlan(r,input).valid);
  Object.assign(q,{width:1500,height:800});assert.ok(!validatePanelPlan(r,input).valid);
});

test('UCP profil: penampang pipa/hollow/batang bulat divalidasi',async()=>{
  const {makeMaterial}=await ucp('domain/models.js'),make=(shape,section)=>makeMaterial({name:'P',shape,section});
  make('pipe','25,4×1,2');make('hollow','20x40x1.2');make('rod','12');
  for(const [s,v] of [['pipe',''],['pipe','20×10'],['hollow','20×40'],['hollow','20×40×10'],['rod','a']])assert.throws(()=>make(s,v),`${s} ${v}`);
});
test('UCP gulungan: panjang terpakai pendek, serat dihormati, sisa gulungan jadi stok',async()=>{
  const {optimizeMulti}=await ucp('engines/multi.js'),{validatePanelPlan}=await ucp('engines/validator.js'),{applyPlan}=await ucp('domain/inventory.js');
  const parts=[{id:'a',name:'a',widthUm:500,lengthUm:300,quantity:4,allowRotate:true}],stocks=[{id:'s',materialId:'m',name:'Roll',widthUm:1000,lengthUm:10000,quantity:1,cost:100}];
  const r=optimizeMulti('2d',{stocks,parts,roll:true});
  assert.strictEqual(r.sheets[0].usedUm,600);
  assert.ok(validatePanelPlan(r,{stockWidth:1000,stockHeight:10000,parts}).valid);
  const next=applyPlan({id:'p',result:r},stocks,1,()=>'n').stocks.find(s=>s.remnant);
  assert.deepStrictEqual([next.widthUm,next.lengthUm],[1000,9400]);
  const locked=optimizeMulti('2d',{stocks,parts:[{...parts[0],grain:'length'}],roll:true});
  assert.ok(locked.sheets[0].placements.every(p=>p.width===500&&p.height===300));
});

test('UCP lingkaran: susun selang-seling, jarak kerf sah, tumpukan ditolak',async()=>{
  const {makePart}=await ucp('domain/models.js'),{optimizeMulti}=await ucp('engines/multi.js'),{validatePanelPlan}=await ucp('engines/validator.js'),csv=await ucp('domain/csv.js');
  const part=makePart({materialId:'m',name:'c',lengthMm:'100',quantity:23,shape:'circle'});
  const stocks=[{id:'s',materialId:'m',name:'S',widthUm:500000,lengthUm:460000,quantity:1,cost:0}];
  const r=optimizeMulti('2d',{stocks,parts:[part],kerf:0}),input={stockWidth:500000,stockHeight:460000,parts:[part]};
  assert.strictEqual(r.unplaced.length,0); // 23 muat hanya bila selang-seling; grid persegi maksimal 20
  assert.ok(validatePanelPlan(r,input).valid);
  assert.ok(!validatePanelPlan(r,{...input,kerf:3000}).valid);
  r.sheets[0].placements[1].x-=5000;assert.ok(!validatePanelPlan(r,input).valid);
  const text=csv.partsToCsv([part],{materials:[{id:'m',name:'M'}],projects:[]});
  assert.strictEqual(csv.partsFromCsv(text,{materials:[{id:'m',name:'M'}],projects:[],parts:[]}).add[0].shape,'circle');
});

test('UCP bentuk L: saling mengisi, campur persegi, validator dan CSV',async()=>{
  const {makePart}=await ucp('domain/models.js'),{optimizeMulti}=await ucp('engines/multi.js'),{validatePanelPlan}=await ucp('engines/validator.js'),csv=await ucp('domain/csv.js');
  const L=makePart({materialId:'m',name:'L',lengthMm:'100',widthMm:'100',notchLengthMm:'50',notchWidthMm:'50',shape:'L',quantity:2});
  const box=makePart({materialId:'m',name:'kotak',lengthMm:'50',widthMm:'50',quantity:2});
  // 2 L + 2 kotak = 20.000 mm², pas mengisi 200×100 hanya bila sudut L terisi.
  const stocks=[{id:'s',materialId:'m',name:'S',widthUm:200000,lengthUm:100000,quantity:1,cost:0}],parts=[L,box],input={stockWidth:200000,stockHeight:100000,parts};
  const r=optimizeMulti('2d',{stocks,parts});
  assert.strictEqual(r.unplaced.length,0);assert.ok(validatePanelPlan(r,input).valid);
  assert.ok(!validatePanelPlan(r,{...input,kerf:1000}).valid);
  assert.throws(()=>makePart({materialId:'m',lengthMm:'10',widthMm:'10',notchLengthMm:'10',notchWidthMm:'5',shape:'L'}));
  const list={materials:[{id:'m',name:'M'}],projects:[]},back=csv.partsFromCsv(csv.partsToCsv(parts,list),{...list,parts:[]}).add;
  assert.deepStrictEqual([back[0].shape,back[0].notchWidthUm,back[1].shape],['L',50000,undefined]);
});

test('UCP poligon: segitiga berpasangan, kerf dijaga, titik salah ditolak, CSV utuh',async()=>{
  const {makePart}=await ucp('domain/models.js'),{optimizeMulti}=await ucp('engines/multi.js'),{validatePanelPlan}=await ucp('engines/validator.js'),csv=await ucp('domain/csv.js');
  const tri=makePart({materialId:'m',name:'t',shape:'polygon',points:'0,0; 100,0; 0,100',quantity:2});
  const stocks=[{id:'s',materialId:'m',name:'S',widthUm:105000,lengthUm:105000,quantity:2,cost:0}],input={stockWidth:105000,stockHeight:105000,parts:[tri]};
  const r=optimizeMulti('2d',{stocks,parts:[tri]});
  assert.strictEqual(r.sheets.length,1);assert.ok(validatePanelPlan(r,input).valid);
  const k=optimizeMulti('2d',{stocks,parts:[tri],kerf:3000});
  assert.ok(validatePanelPlan(k,{...input,kerf:3000}).valid);assert.strictEqual(k.unplaced.length,0);
  assert.throws(()=>makePart({materialId:'m',shape:'polygon',points:'0,0; 10,10; 10,0; 0,10'}));
  const list={materials:[{id:'m',name:'M'}],projects:[]};
  assert.deepStrictEqual(csv.partsFromCsv(csv.partsToCsv([tri],list),{...list,parts:[]}).add[0].points,tri.points);
});
