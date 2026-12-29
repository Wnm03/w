const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));
const r=(name,x,y,width,height)=>({partId:name,name,x,y,width,height});
const plan=(result)=>({name:'Job <1>',materialName:'M',createdAt:'2026-01-01T00:00:00Z',result:{unplaced:[],...result}});

test('urutan potong: setiap part selesai tepat sekali, ukuran dari tepi bidang',async()=>{
  const {cutSteps,sawCuts}=await ucp('domain/biaya.js'),u={stock:{width:2003000,height:1000000},placements:[r('A',0,0,1000000,1000000),r('B',1003000,0,900000,600000)]},stock={kerf:3000};
  const steps=cutSteps(u,stock);
  assert.deepStrictEqual(steps.map(s=>[s.type,s.axis,s.at,s.done]),[['keep','x',1903000,[]],['split','x',1000000,['A']],['keep','y',600000,['B']]]);
  assert.strictEqual(sawCuts(u,stock),3);
});
test('urutan potong: semua part muncul pada susunan asli dari optimizer',async()=>{
  const {cutSteps}=await ucp('domain/biaya.js'),{pack}=await ucp('engines/panel2d.js');
  let seed=3;const n=(a,b)=>a+((seed=seed*16807%2147483647)%(b-a+1));
  for(let i=0;i<120;i++){
    const trim=i%2?10000:0,a={stockWidth:1220000,stockHeight:2440000,kerf:3000,trim,parts:Array.from({length:n(1,6)},(_,k)=>({id:'p'+k,name:'p'+k,lengthUm:n(1,12)*100000,widthUm:n(1,9)*100000,quantity:n(1,4),allowRotate:true}))};
    for(const s of pack(a).sheets){
      const steps=cutSteps({stock:{width:a.stockWidth,height:a.stockHeight},placements:s.placements},{trim,kerf:a.kerf});
      const done=steps.flatMap(x=>x.done).sort(),want=s.placements.map(p=>p.name).sort();
      // Part yang pas memenuhi lembar tidak butuh potongan apa pun.
      if(steps.length)assert.deepStrictEqual(done,want);
    }
  }
});
test('urutan potong batang: potongan terakhir yang pas tidak dipotong',async()=>{
  const {cutSteps}=await ucp('domain/biaya.js'),u={stock:{length:2000},usedUm:2000,items:[{name:'a',lengthUm:1000},{name:'b',lengthUm:1000}]};
  const s=cutSteps(u);assert.deepStrictEqual([s.length,s[0].done,s[0].rest],[1,['a'],'b']);
});
test('laporan sisa: bagian-bagiannya berjumlah nilai bahan',async()=>{
  const {unitWaste}=await ucp('domain/inventory.js'),{wasteHtml}=await ucp('ui/report.js');
  const result={stock:{length:4000000,trim:0,kerf:3000},bars:[{stock:{length:4000000},cost:40000,usedUm:1003000,items:[{name:'a',lengthUm:500000},{name:'b',lengthUm:500000}]}]};
  const [w]=unitWaste(result,300000);
  assert.strictEqual(Math.round(w.cost.used+w.cost.kerf+w.cost.kept+w.cost.waste),40000);
  assert.strictEqual(w.used+w.kerf+w.kept+w.waste,w.total);
  const html=wasteHtml(plan(result),300000);
  assert.match(html,/Job &(#60|lt);1/);assert.match(html,/2\.994 mm: 1 pcs/);
});
test('lembar operator: susunan sama digabung, ada kotak centang dan sisa',async()=>{
  const {operatorHtml}=await ucp('ui/report.js'),bar={stock:{length:4000000},cost:1,usedUm:1000000,items:[{name:'R<x>',lengthUm:1000000}]};
  const html=operatorHtml(plan({stock:{length:4000000,trim:0,kerf:0},bars:[bar,structuredClone(bar)]}),300000);
  assert.match(html,/Batang 1–2 \(2×/);assert.match(html,/☐ Ukur 1\.000 mm/);assert.match(html,/Simpan sisa: 3\.000 mm/);assert.ok(!html.includes('R<x>'));
  const bentuk=operatorHtml(plan({stock:{width:1000000,height:1000000},sheets:[{placements:[{...r('O',0,0,500000,500000),circle:true}]}]}),1);
  assert.match(bentuk,/tidak bisa dipotong lurus/);
});
test('label stok: satu per lembar fisik, dibatasi, sisa ditandai',async()=>{
  const {stockLabelsHtml,MAX_STOCK_LABELS}=await ucp('ui/report.js'),mats=[{id:'m',name:'Hollow'}];
  const out=stockLabelsHtml([{id:'abc123456',materialId:'m',name:'<s>',lengthUm:900000,quantity:2,remnant:true}],mats);
  assert.strictEqual(out.total,2);assert.match(out.html,/SISA/);assert.match(out.html,/Kode 123456 · 2\/2/);assert.ok(!out.html.includes('<s>'));
  assert.strictEqual(stockLabelsHtml([{id:'x',materialId:'m',lengthUm:1,quantity:999}],mats).printed,MAX_STOCK_LABELS);
});
test('kerf panel: tersimpan di hasil; job lama disimpulkan sehingga celah gergaji tidak dihitung iris',async()=>{
  const {sawCuts,inferKerf}=await ucp('domain/biaya.js'),{pack,packRoll}=await ucp('engines/panel2d.js'),{operatorHtml}=await ucp('ui/report.js');
  const a={stockWidth:1220000,stockHeight:2900000,kerf:3000,trim:0,parts:[{id:'a',name:'A',lengthUm:460000,widthUm:1220000,quantity:2,allowRotate:false}]};
  for(const out of [pack(a),packRoll(a)])assert.strictEqual(out.stock.kerf,3000);
  const sheet={stock:{width:1220000,height:2900000},placements:pack(a).sheets[0].placements};
  assert.strictEqual(inferKerf(sheet.placements),3000);
  assert.deepStrictEqual([sawCuts(sheet,{trim:0}),sawCuts(sheet,{trim:0,kerf:3000})],[2,2]);
  const full=operatorHtml(plan({stock:{width:1000,height:1000},sheets:[{placements:[r('P',0,0,1000,1000)]}]}),1);
  assert.match(full,/Tidak perlu dipotong/);
});
