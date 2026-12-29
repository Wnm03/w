const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const lines=[{group:'potong',name:'Panel 2440x1220 mm',unit:'lembar',qty:2,price:100000},{group:'potong',name:'Hollow 4000 mm',unit:'batang',qty:3,price:20000}];
const mats=[{id:'b',name:'Hollow'},{id:'p',name:'Panel'}];
const parts=[{id:'1',materialId:'p',name:'Pintu',lengthUm:2000000,widthUm:500000,quantity:2},{id:'2',materialId:'b',name:'Rangka',lengthUm:3000000,quantity:4}];
const run=async text=>{const R=await ucp('domain/rab.js'),input=R.parseRab(text),r=R.applyRules(input.items,lines,parts,mats);return {R,input,warnings:r.warnings,rab:R.computeRab(lines,{...input,items:r.items})};};

test('biaya: jasa potong, finishing, dan setup dihitung dari dasar otomatis',async()=>{
  const {rab,warnings}=await run('jasa;Potong;pcs;1;1000;part\njasa;Finishing;m2;2;10000;m2:pintu\njasa;Per meter;m;1;100;meter:rangka\njasa;Per lembar;lbr;1;5000;lembar\noverhead;Setup;ls;1;50000\noverhead;Mesin;unit;1;2000;batang');
  assert.deepStrictEqual(warnings,[]);
  assert.deepStrictEqual(rab.rows.filter(r=>r.group==='jasa').map(r=>[r.qty,r.total]),[[6,6000],[4,40000],[12,1200],[2,10000]]);
  assert.strictEqual(rab.overhead,60000);
  assert.strictEqual(rab.total,260000+57200+60000);
});
test('biaya: overhead persen masuk dasar profit; teks lama hasilnya sama',async()=>{
  const {rab}=await run('setelan;overhead;%;10;\nsetelan;profit;%;20;\njasa;Upah;ls;1;40000');
  assert.deepStrictEqual([rab.overhead,rab.profit,rab.total],[30000,66000,396000]);
  const lama=await run('setelan;profit;%;20;\njasa;Upah;ls;1;40000');
  assert.deepStrictEqual([lama.rab.overhead,lama.rab.total],[0,360000]);
});
test('biaya: faktor 0 diam, m2 pada batang diperingatkan, dasar salah ketik ditolak',async()=>{
  assert.deepStrictEqual((await run('jasa;Finishing;m2;0;0;m2:hollow')).warnings,[]);
  assert.match((await run('jasa;Finishing;m2;1;100;m2')).warnings[0],/part panel/);
  await assert.rejects(run('jasa;X;ls;1;100;pintu'),/tidak dikenal/);
});
test('biaya: CSV ekspor bisa diimpor lagi dengan angka sama, overhead tidak ikut ke KW',async()=>{
  const {R,input,rab}=await run('setelan;overhead;%;5;\njasa;Potong;pcs;1;1000;part\njasa;Upah;ls;1;40000\noverhead;Setup;ls;1;50000\nlain;Ongkir;ls;1;7000');
  const csv=R.toCsv(rab,input),again=R.parseRab(csv),rules=R.applyRules(again.items.filter(x=>x.group!=='potong'),lines,parts,mats);
  assert.strictEqual(R.computeRab(lines,{...again,items:rules.items}).total,rab.total);
  assert.deepStrictEqual(R.kwRows(rab,'x').map(r=>r.name),['Panel 2440x1220 mm','Hollow 4000 mm','Ongkir']);
});
test('biaya per part: jumlahnya sama dengan total RAB; nilai tak terpakai',async()=>{
  const {partCosts}=await ucp('domain/biaya.js');
  const used=[{stock:{length:4000000},cost:20000,items:[{partId:'2',lengthUm:3000000}]},{stock:{width:2000000,height:1000000},cost:100000,placements:[{partId:'1',width:2000000,height:500000}]}];
  const own=[{id:'1',name:'A',materialId:'p',quantity:1},{id:'2',name:'B',materialId:'b',quantity:1}];
  const out=partCosts(used,own,{rows:[{group:'potong',total:140000}],total:240000});
  assert.deepStrictEqual(out.rows.map(r=>[r.name,r.material,r.full]),[['A',100000,200000],['B',20000,40000]]);
  near(out.unused,5000+50000);assert.strictEqual(out.reserve,20000);
  assert.deepStrictEqual(partCosts([{...used[0],cost:0}],own,{rows:[],total:5}).rows,[]);
});
test('biaya per part: ukuran sama berharga sama walau beda isi batang',async()=>{
  const {partCosts}=await ucp('domain/biaya.js'),bar=ids=>({stock:{length:4000000},cost:100,items:ids.map(partId=>({partId,lengthUm:1000000}))});
  const own=[{id:'x',name:'X',materialId:'m',quantity:4},{id:'y',name:'Y',materialId:'m',quantity:1}];
  const out=partCosts([bar(['x','x','x','x']),bar(['y'])],own,{rows:[{group:'potong',total:200}],total:200});
  assert.deepStrictEqual(out.rows.map(r=>r.material),[40,40]);
});
test('skenario: simpan, perbarui nama sama, batas, data rusak diabaikan',async()=>{
  const {saveScenario,scenariosOf,PARTS,MAX_SCENARIOS}=await ucp('domain/biaya.js'),rab=Object.fromEntries(PARTS.map(k=>[k,1]));
  let list=saveScenario([],' A ',rab,'t');
  list=saveScenario(list,'a',{...rab,total:9},'u');
  assert.deepStrictEqual(list.map(s=>[s.name,s.total,s.text]),[['a',9,'u']]);
  assert.throws(()=>saveScenario(list,' ',rab,'t'),/nama/);
  for(let i=1;i<MAX_SCENARIOS;i++)list=saveScenario(list,`s${i}`,rab,'t');
  assert.throws(()=>saveScenario(list,'lebih',rab,'t'),/Maksimal/);
  assert.deepStrictEqual(scenariosOf({rabScenarios:[null,{name:'x'},list[0]]}),[list[0]]);
  assert.deepStrictEqual(scenariosOf({rabScenarios:'x'}),[]);
});
test('biaya: modul baru ikut cache offline',()=>{
  assert.match(fs.readFileSync(path.join(__dirname,'..','ucp','sw.js'),'utf8'),/\.\/src\/domain\/biaya\.js/);
});

test('iris: batang dan panel dihitung, susunan tidak lurus ditolak',async()=>{
  const {sawCuts}=await ucp('domain/biaya.js');
  const bar=(used,n)=>({stock:{length:4000},usedUm:used,items:Array(n).fill({})});
  assert.deepStrictEqual([sawCuts(bar(4000,4)),sawCuts(bar(3000,3)),sawCuts(bar(3000,3),{trim:10})],[3,3,4]);
  const sheet=(placements,width=2003,height=1000)=>({stock:{width,height},placements}),r=(x,y,width,height)=>({x,y,width,height});
  assert.strictEqual(sawCuts(sheet([r(0,0,1000,1000),r(1003,0,1000,1000)]),{kerf:3}),1);
  assert.strictEqual(sawCuts(sheet([r(0,0,1000,1000),r(1003,0,900,1000)]),{kerf:3}),2);
  assert.strictEqual(sawCuts(sheet([r(0,0,2,1),r(2,0,1,2),r(1,2,2,1),r(0,1,1,2)],3,3)),null);
  const R=await ucp('domain/rab.js'),used=[{...bar(4000,4),materialName:'Hollow',jobStock:{}}];
  assert.strictEqual(R.applyRules(R.parseRab('jasa;Iris;x;1;500;iris:hollow').items,[],[],[],used).items[0].qty,3);
});
test('m2: luas nyata L dan lingkaran, batang memakai lebar, faktor kecil tetap utuh di CSV',async()=>{
  const R=await ucp('domain/rab.js'),own=[{materialId:'m',name:'L',shape:'L',lengthUm:1000000,widthUm:1000000,notchLengthUm:500000,notchWidthUm:500000,quantity:2},{materialId:'m',name:'O',shape:'circle',lengthUm:2000000,widthUm:2000000,quantity:1},{materialId:'m',name:'H',lengthUm:3000000,quantity:2}];
  const q=t=>R.applyRules(R.parseRab(t).items,[],own,[]);
  assert.strictEqual(q('jasa;F;m2;1;1;m2:l').items[0].qty,1.5);
  assert.strictEqual(q('jasa;F;m2;1;1;m2:o').items[0].qty,3.1416);
  assert.deepStrictEqual([q('jasa;F;m2;1;1;m2@120:h').items[0].qty,q('jasa;F;m2;1;1;m2@120:h').warnings],[0.72,[]]);
  assert.match(q('jasa;F;m2;1;1;m2:h').warnings[0],/m2@/);
  const input=R.parseRab('jasa;Tenaga;jam;0.125;20000;part'),rows=R.applyRules(input.items,[],own,[]).items,csv=R.toCsv(R.computeRab([],{...input,items:rows}),input);
  assert.strictEqual(R.parseRab(csv).items[0].factor,0.125);
  assert.match(csv,/jasa;Tenaga;jam;0,125;20000;part;0,63;12500/);
});
test('KW: menambah dan menghapus tebal kedua tidak menggandakan item; gulungan tertulis roll dengan ID tetap',async()=>{
  const R=await ucp('domain/rab.js'),line=(tebal,price,multi)=>({group:'potong',name:`M 4000 mm${multi?` tebal ${tebal/1000} mm`:''}`,plain:'M 4000 mm',tebal,unit:'batang',idUnit:'batang',qty:1,price});
  const ids=(keys,...lines)=>R.kwRows(R.computeRab(lines,{set:{cadangan:0,jasa:0,alokasi:0,profit:0},items:[]}),'p',keys).map(r=>r.key);
  for(const keys of [{},{'p~potong~m 4000 mm~batang':{1:10}}]){
    const [one]=ids(keys,line(20000,10));
    const two=ids(keys,line(20000,10,true),line(30000,20,true));
    assert.strictEqual(two[0],one);assert.notStrictEqual(two[1],one);
    assert.deepStrictEqual(ids(keys,line(20000,10)),[one]);
    assert.deepStrictEqual(ids(keys,line(20000,12,true),line(30000,20,true)),two);
  }
  const plan={id:'j',projectId:'P',kind:'2d',materialName:'G',createdAt:'2026-01-01',result:{unplaced:[],sheets:[{stock:{width:1000000,height:5000000},cost:5,placements:[{partId:'a',width:500000,height:500000}]}]}};
  const out=R.cutLines('P',[plan],[{id:'a',materialId:'g',projectId:'P',lengthUm:500000,widthUm:500000,quantity:1}],[{id:'g',name:'G',shape:'roll'}]);
  assert.deepStrictEqual([out.lines[0].unit,out.lines[0].idUnit],['roll','lembar']);
});
test('form: "1.220" ditolak, nilai lama yang tidak diubah diterima; job diterapkan tidak bisa dihapus',async()=>{
  const {assertPlain}=await ucp('domain/units.js'),f=(value,defaultValue='')=>({value,defaultValue});
  assert.throws(()=>assertPlain([f('1.220')]),/membingungkan/);
  assertPlain([f('1220'),f('1.22'),f('0.125'),f('12.375','12.375'),undefined]);
  assert.match(fs.readFileSync(path.join(__dirname,'..','ucp','src','main.js'),'utf8'),/row\.applied\)\{notify\('Job sudah diterapkan/);
});
