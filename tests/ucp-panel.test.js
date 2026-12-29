const test=require('node:test');
const assert=require('node:assert');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const ucp=f=>import(pathToFileURL(path.join(__dirname,'..','ucp','src',f)));

// Bisa dipotong lurus tembus: selalu ada garis potong yang tidak menabrak part mana pun.
function guillotine(list,kerf){
  if(list.length<2)return true;
  for(const [at,size] of [['x','width'],['y','height']])for(const p of list){
    const cut=p[at]+p[size],a=list.filter(q=>q[at]+q[size]<=cut),b=list.filter(q=>q[at]>=cut+kerf);
    if(a.length&&b.length&&a.length+b.length===list.length)return guillotine(a,kerf)&&guillotine(b,kerf);
  }
  return false;
}
test('panel: acak 150 kasus valid, bisa dipotong lurus, dan lembar tidak lebih banyak dari cara lama',async()=>{
  const {optimizeMulti}=await ucp('engines/multi.js'),{optimizePanel2D}=await ucp('engines/panel2d.js'),{validatePanelPlan}=await ucp('engines/validator.js');
  let seed=11;const rnd=n=>(seed=(seed*48271)%2147483647)%n+1;
  const stocks=[{id:'s',lengthUm:2440,widthUm:1220,quantity:100,cost:1}];
  for(let i=0;i<150;i++){
    const parts=Array.from({length:1+rnd(6)},(_,k)=>({id:'p'+k,name:'p',lengthUm:100+rnd(1100),widthUm:100+rnd(1000),quantity:rnd(5),allowRotate:rnd(2)===1}));
    const kerf=rnd(5)-1,trim=rnd(10),r=optimizeMulti('2d',{stocks,parts,kerf,trim});
    assert.deepStrictEqual(validatePanelPlan(r,{stockWidth:1220,stockHeight:2440,parts,kerf,trim}).errors,[],'kasus '+i);
    for(const s of r.sheets)assert.ok(guillotine(s.placements,kerf),'kasus '+i+' tidak bisa dipotong lurus');
    // Cara lama per lembar, diisi berulang.
    let left=parts.map(p=>({...p})),old=0;
    while(left.length){
      const one=optimizePanel2D({stockWidth:1220,stockHeight:2440,parts:left,kerf,trim,maxStock:1});
      if(!one.sheets.length)break;old++;
      left=left.map(p=>({...p,quantity:p.quantity-one.sheets[0].placements.filter(q=>q.partId===p.id).length})).filter(p=>p.quantity);
    }
    assert.ok(r.sheets.length<=old,'kasus '+i);
  }
});
