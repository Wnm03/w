const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');

const src=fs.readFileSync(path.join(__dirname,'..','modules','home','renovasi.js'),'utf8');
const body=src.slice(src.indexOf('_ucpPlan(data,items){'),src.indexOf('async _ucpImport('));
const paidAmount=it=>(it.payments||[]).reduce((s,p)=>s+p.amount,0);
const plan=new Function('_renovItemPaidAmount',`return ({${body}})._ucpPlan;`)(paidAmount);
const row=(key,harga,name='WPC')=>({key,name,ukuran:'u',harga});

test('UCP sync: item sama tidak digandakan, yang dibayar tidak diubah, tidak ada hapus',()=>{
  const items=[{ucpKey:'p~a',name:'WPC',ukuran:'u',harga:100},{ucpKey:'p~b',name:'B',ukuran:'u',harga:50,paid:true},{ucpKey:'p~c',name:'C',harga:1}];
  const r=plan([row('p~a',120),row('p~b',70,'B'),row('p~d',10,'D')],items);
  assert.deepStrictEqual([r.add.length,r.update.length,r.locked.length,r.orphan.length],[1,1,1,1]);
});

test('UCP sync: file cacat ditolak utuh',()=>{
  assert.throws(()=>plan([row('p~a',1),row('p~a',2)],[]));
  assert.throws(()=>plan([row('p~a',0)],[]));
  assert.throws(()=>plan([row('',5)],[]));
});
