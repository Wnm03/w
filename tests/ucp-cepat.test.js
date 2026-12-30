const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const load=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const empty={projects:[],materials:[],parts:[],stocks:[]};
const TEXT='Sisi; 720; 560; 2; Multipleks; 1; 0\nRangka\t2400\t\t4\tHollow';
const SIZES={'multipleks|2d':{length:'2440',width:'1220',price:'250.000'},'hollow|1d':{length:'6000',price:'95000'}};

test('kerja cepat: baris panel dan batang, kesalahan menyebut nomor baris',async()=>{
  const {parseQuick}=await load('domain/quick.js');
  const rows=parseQuick('nama; panjang; lebar; jumlah\n'+TEXT);
  assert.deepStrictEqual(rows.map(r=>[r.widthMm,r.quantity,r.material,r.edgeL]),[[560,2,'Multipleks',1],[null,4,'Hollow',0]]);
  assert.strictEqual(parseQuick('A; 100; ; 1','Besi')[0].material,'Besi');
  assert.throws(()=>parseQuick('A; 2.440; ; 1; M'),/Baris 1.*titik ribuan/);
  assert.throws(()=>parseQuick('A; 720; 560'),/Baris 1/);
  assert.throws(()=>parseQuick('A; 72O; 560; 1; M'),/Baris 1 panjang/);
  assert.throws(()=>parseQuick('A; 720; 560; 1'),/material kosong/);
});

test('kerja cepat: material dibuat sekali, ukuran diingat, ulang tidak menggandakan part',async()=>{
  const {parseQuick,planQuick,describe,quickText}=await load('domain/quick.js');
  const rows=parseQuick(TEXT),first=planQuick({...empty,rows,sizes:SIZES,projectName:'Dapur'});
  assert.deepStrictEqual(first.created,['Multipleks','Hollow']);
  assert.strictEqual(first.materials[0].quick['2d'].price,250000);
  const data={...empty,projects:[first.project],materials:first.materials,parts:first.parts};
  assert.strictEqual(describe(rows,data.materials,[])[0].size.length,'2440');
  const again=planQuick({...data,rows,sizes:SIZES,projectName:'dapur'});
  assert.deepStrictEqual([again.project.id,again.created,again.removed],[first.project.id,[],[]]);
  assert.deepStrictEqual(again.parts.map(p=>p.id),first.parts.map(p=>p.id));
  assert.deepStrictEqual(parseQuick(quickText(first.parts,first.materials,first.project.id)).map(r=>r.lengthMm),[720,2400]);
  const fewer=planQuick({...data,rows:rows.slice(0,1),sizes:SIZES,projectId:first.project.id});
  assert.deepStrictEqual(fewer.removed,[first.parts[1].id]);
  assert.throws(()=>planQuick({...empty,rows,sizes:{},projectName:'X'}),/panjang stok/);
});

test('kerja cepat: stok sendiri dipakai dulu, kekurangan jadi daftar beli, lalu bisa diterapkan',async()=>{
  const {parseQuick,planQuick,withBuyStocks,buyOf,boughtStocks}=await load('domain/quick.js');
  global.document={querySelector:()=>null,addEventListener(){},dispatchEvent(){}};
  const {computeAll}=await load('ui/allrun.js'),{optimizeMulti}=await load('engines/multi.js'),{applyPlan,available}=await load('domain/inventory.js');
  const plan=planQuick({...empty,rows:parseQuick('A; 1000; 600; 6; M'),sizes:{'m|2d':{length:'2440',width:'1220',price:'100000'}},projectName:'P'});
  const own={id:'o1',materialId:plan.materials[0].id,name:'Gudang',lengthUm:2440000,widthUm:1220000,thicknessUm:null,quantity:2,cost:50000,reservedQty:1,reservedProjectId:'lain'};
  const shop=withBuyStocks(plan.parts,plan.materials,available([own],plan.project.id));
  const out=await computeAll({parts:plan.parts,stocks:shop.stocks,materials:plan.materials,plans:[],variants:[],profiles:[]},plan.project.id,{kerf:3000,trim:0},async(e,input)=>optimizeMulti('2d',input));
  const result=out.groups[0].result;
  assert.strictEqual(result.metrics.unplaced,0);
  assert.strictEqual(result.sheets.filter(u=>u.stockId==='o1').length,1);
  const buy=buyOf(result,shop.virtual);
  assert.strictEqual(buy[0].quantity,result.sheets.length-1);
  const job={id:'j',projectId:plan.project.id,result,buy};
  assert.throws(()=>applyPlan(job,[own],1,()=>'x'),/Sudah dibeli/);
  const add=boughtStocks(job,[own]);
  assert.strictEqual(add[0].name,'M');
  assert.strictEqual(applyPlan(job,[own,...add],1,()=>Math.random().toString()).plan.applied.used.length,2);
  assert.deepStrictEqual(boughtStocks({...job,bought:{}},[own]),[]);
});

test('kerja cepat: job lama yang belum disentuh diganti, dan modul ikut cache offline',async()=>{
  const {replacedJobs}=await load('domain/quick.js');
  const base={quick:true,projectId:'p',kind:'2d',materialName:'M'};
  assert.deepStrictEqual(replacedJobs([{...base,id:'a'},{...base,id:'b',applied:{}},{...base,id:'c',bought:{}},{...base,id:'d',quick:false}],[base]),['a']);
  const sw=fs.readFileSync(path.join(__dirname,'..','ucp','sw.js'),'utf8');
  for(const f of ['ui/quick.js','domain/quick.js'])assert.ok(sw.includes(`./src/${f}`),f);
});

test('panel: part diputar bila itu menghemat lembar, serat tetap dihormati',async()=>{
  const {optimizeMulti}=await load('engines/multi.js');
  const part={id:'a',name:'Belakang',lengthUm:1200000,widthUm:720000,quantity:3,allowRotate:true};
  const stocks=[{id:'s',name:'T',lengthUm:2440000,widthUm:1220000,quantity:1,cost:85000}];
  const r=optimizeMulti('2d',{stocks,parts:[part],kerf:3000,trim:0});
  assert.deepStrictEqual([r.sheets.length,r.metrics.unplaced],[1,0]);
  assert.ok(r.sheets[0].placements.every(p=>p.rotated&&p.width===1200000));
  const grain=optimizeMulti('2d',{stocks,parts:[{...part,grain:'length'}],kerf:3000,trim:0});
  assert.strictEqual(grain.metrics.unplaced,1);
});
