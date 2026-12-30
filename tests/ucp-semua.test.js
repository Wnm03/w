const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const src=path.join(__dirname,'..','ucp','src');

test('hitung semua material: tiap material + jenis dihitung, yang gagal dilaporkan',async()=>{
  global.document={querySelector:()=>null,addEventListener(){},dispatchEvent(){}};
  const {computeAll}=await import(pathToFileURL(path.join(src,'ui','allrun.js')));
  const {optimizeMulti}=await import(pathToFileURL(path.join(src,'engines','multi.js')));
  const run=async(engine,input)=>optimizeMulti(engine==='linear-1d'?'1d':'2d',input);
  const part=(id,materialId,widthUm)=>({id,materialId,name:id,lengthUm:500000,widthUm,quantity:2,allowRotate:true,projectId:'x'});
  const stock=(id,materialId,widthUm)=>({id,materialId,name:id,lengthUm:2440000,widthUm,quantity:1,cost:1000});
  const data={parts:[part('a','panel',300000),part('b','besi',null),part('c','habis',null)],stocks:[stock('s1','panel',1220000),stock('s2','besi',null)],materials:[{id:'panel',name:'Panel'},{id:'besi',name:'Besi'},{id:'habis',name:'Habis'}],plans:[],variants:[],profiles:[]};
  const out=await computeAll(data,'x',{kerf:3000,trim:0},run);
  assert.deepStrictEqual(out.groups.map(g=>[g.materialName,g.kind,g.result.metrics.placed]),[['Panel','2d',2],['Besi','1d',2]]);
  assert.deepStrictEqual(out.skipped,['Habis: tidak ada stok']);
  const bad=await computeAll(data,'x',{kerf:3000,trim:0},async()=>{throw new Error('rusak');});
  assert.deepStrictEqual([bad.groups.length,bad.skipped.length],[0,3]);
  delete global.document;
});

test('unduh gambar: modul baru ikut cache offline',()=>{
  const sw=fs.readFileSync(path.join(__dirname,'..','ucp','sw.js'),'utf8');
  for(const f of ['ui/image.js','ui/allrun.js','ui/steps.js','domain/edging.js'])assert.ok(sw.includes(`./src/${f}`),f);
});
