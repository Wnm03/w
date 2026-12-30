const test=require('node:test'),assert=require('node:assert');
test('HPL dilebihi semua sisi, tidak ikut ke teks daftar; kerf varian dipakai',async()=>{
 const Q=await import('../ucp/src/domain/quick.js'),H=await import('../ucp/src/domain/hpl.js');
 const rows=H.expandHpl(Q.parseQuick('Sisi; 1500; 404; 2; BB'),()=>({faces:2,allow:'10',name:'HPL'}));
 assert.deepStrictEqual(rows.map(r=>[r.material,r.lengthMm,r.widthMm,r.quantity]),[['BB',1500,404,2],['HPL',1520,424,4]]);
 const sizes={};for(const g of Q.describe(rows,[],[]))sizes[g.key]={length:'2440',width:'1220',price:'0',cut:{kerfUm:4000,trimUm:5000}};
 const plan=Q.planQuick({rows,sizes,projectName:'X',projects:[],materials:[],parts:[],stocks:[]});
 assert.strictEqual(Q.quickText(plan.parts,plan.materials,plan.project.id).split('\n').length,1);
 assert.strictEqual(H.withCuts(plan.materials)[0].kerfUm,4000);
});
