const test=require('node:test'),assert=require('node:assert');
test('pilihan ukuran: jenis cocok, material senama didahulukan',async()=>{
 const {sizeOptions}=await import('../ucp/src/domain/sizes.js');
 const m=[{id:'a',name:'MDF',quick:{'2d':{lengthMm:2440,widthMm:1220,price:5}}},{id:'b',name:'Blockboard'}];
 const v=[{id:'x',materialId:'b',name:'Jumbo',shape:'sheet',lengthUm:3000000,widthUm:1220000,cost:0},{id:'y',materialId:'b',name:'Pipa',shape:'pipe',lengthUm:6000000,cost:1}];
 const o=sizeOptions('2d','blockboard',m,v);
 assert.deepStrictEqual(o.map(x=>[x.id,x.length,x.width,x.price]),[['v:x','3000','1220',''],['m:a','2440','1220','5']]);
 assert.deepStrictEqual(sizeOptions('1d','x',m,v).map(x=>x.id),['v:y']);
});
