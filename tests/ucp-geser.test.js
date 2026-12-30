const test=require('node:test'),assert=require('node:assert');
const S={width:1000,height:1000,trim:0},K={kx:3,ky:3};
const r=(x,y,width,height)=>({x,y,width,height});
test('geser: tolak tumpuk, tempel dengan kerf, deteksi potong lurus',async()=>{
 const M=await import('../ucp/src/domain/manual.js');
 assert.strictEqual(M.fits(r(402,0,100,100),[r(0,0,400,400)],S,K),false);
 assert.deepStrictEqual(M.snap(r(415,10,100,100),[r(0,0,400,400)],S,K,40),r(403,0,100,100));
 assert.ok(M.guillotine([r(0,0,400,400),r(403,0,400,400)],S,K).length);
 // susunan kincir tidak bisa dipotong lurus
 assert.strictEqual(M.guillotine([r(0,0,600,397),r(603,0,397,600),r(400,603,600,397),r(0,400,397,600)],S,K),null);
});
