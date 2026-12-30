// Geser manual: tempel ke tepi, periksa tabrakan, dan hitung ulang sisa potong.
export function fits(p,others,{width,height,trim=0},{kx=0,ky=0}){
 if(p.x<trim||p.y<trim||p.x+p.width>width-trim||p.y+p.height>height-trim)return false;
 return others.every(o=>p.x>=o.x+o.width+kx||o.x>=p.x+p.width+kx||p.y>=o.y+o.height+ky||o.y>=p.y+p.height+ky);
}
// Cari posisi sah terdekat: titik jatuh, atau menempel pada tepi lembar / potongan lain dalam jarak `reach`.
export function snap(p,others,stock,kerf,reach){
 const {width,height,trim=0}=stock,{kx=0,ky=0}=kerf;
 const near=(v,list)=>[...new Set([...list.filter(c=>Math.abs(c-v)<=reach),v])];
 const xs=near(p.x,[trim,width-trim-p.width,...others.flatMap(o=>[o.x,o.x+o.width+kx,o.x-kx-p.width])]);
 const ys=near(p.y,[trim,height-trim-p.height,...others.flatMap(o=>[o.y,o.y+o.height+ky,o.y-ky-p.height])]);
 let best=null,score;
 for(const x of xs)for(const y of ys){
  const c={...p,x,y};if(!fits(c,others,stock,kerf))continue;
  // Sumbu yang menempel didahulukan, lalu yang paling dekat.
  const s=[(x===p.x)+(y===p.y),Math.abs(x-p.x)+Math.abs(y-p.y)];
  if(!best||s[0]<score[0]||s[0]===score[0]&&s[1]<score[1]){best=c;score=s;}
 }
 return best;
}
// Sisa potong bila susunan bisa dipotong lurus tembus (gergaji panel); null bila tidak bisa.
export function guillotine(rects,{width,height,trim=0},{kx=0,ky=0}){
 const out=[];
 const cut=(x0,y0,x1,y1,list)=>{
  if(x1<=x0||y1<=y0)return true;
  if(!list.length){out.push({x:x0,y:y0,w:x1-x0,h:y1-y0});return true;}
  if(list.length===1){const [r]=list;if(r.x===x0&&r.y===y0&&r.x+r.width===x1&&r.y+r.height===y1)return true;}
  for(const [at,len,k,lo,hi,vertical] of [['x','width',kx,x0,x1,true],['y','height',ky,y0,y1,false]])
   for(const c of list.flatMap(r=>[r[at]+r[len],r[at]-k])){
    if(c<=lo||c>=hi||list.some(r=>r[at]<c+k&&r[at]+r[len]>c))continue;
    const a=list.filter(r=>r[at]+r[len]<=c),b=list.filter(r=>r[at]>=c+k);
    return vertical?cut(x0,y0,c,y1,a)&&cut(c+k,y0,x1,y1,b):cut(x0,y0,x1,c,a)&&cut(x0,c+k,x1,y1,b);
   }
  return false;
 };
 return cut(trim,trim,width-trim,height-trim,rects)?out:null;
}
export const kerfOf=(result,sheet)=>{const s={...result.stock,...sheet.stock};return {kx:s.kerfX??s.kerf??0,ky:s.kerfY??s.kerf??0};};
export const stockOf=(result,sheet)=>({...result.stock,...sheet.stock});
// Lembar kosong dibuang, nomor dan angka ringkas dihitung ulang.
export function finalize(result){
 let straight=true,area=0,used=0;
 const sheets=result.sheets.filter(s=>s.placements.length).map((sheet,i)=>{
  const stock=stockOf(result,sheet),{offcuts,strip,...rest}=sheet,free=guillotine(sheet.placements,stock,kerfOf(result,sheet));
  if(!free)straight=false;
  area+=stock.width*stock.height;used+=sheet.placements.reduce((n,p)=>n+p.width*p.height,0);
  return {...rest,id:`sheet-${i+1}`,...(free&&{offcuts:free})};
 });
 return {straight,result:{...result,sheets,metrics:{...result.metrics,sheetCount:sheets.length,utilization:area?used/area:0,estimatedCost:sheets.reduce((n,s)=>n+(s.cost||0),0)}}};
}
