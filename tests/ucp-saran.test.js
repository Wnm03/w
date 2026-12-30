const test=require('node:test'),assert=require('node:assert');
test('jalur lurus memuat semua part; ikuti serat mematikan putar',async()=>{
 const {strips}=await import('../ucp/src/domain/alternatives.js'),Q=await import('../ucp/src/domain/quick.js');
 const r=strips({stocks:[{id:'s',name:'S',lengthUm:2440000,widthUm:1220000,quantity:9,cost:1}],parts:[{id:'p',name:'P',lengthUm:600000,widthUm:400000,quantity:6,allowRotate:true}],kerf:3000});
 assert.strictEqual(r.metrics.unplaced,0);assert.strictEqual(r.sheets[0].stockId,'s');
 const rows=Q.parseQuick('P; 600; 400; 1; M'),[g]=Q.describe(rows,[],[]);
 assert.deepStrictEqual([g.size.length,g.size.width],['2440','1220']);
 const plan=Q.planQuick({rows,sizes:{[g.key]:{length:'2440',width:'1220',price:'0',grain:true}},projectName:'X',projects:[],materials:[],parts:[],stocks:[]});
 assert.strictEqual(plan.parts[0].allowRotate,false);
});
