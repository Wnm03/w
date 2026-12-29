// Susun lingkaran: tiap lingkaran diletakkan di titik paling atas-kiri yang menyinggung tepi atau lingkaran lain.
const EPS=2; // µm, toleransi pembulatan
const fits=(c,r,done,box,kerf)=>c[0]>=box.x0+r-EPS&&c[0]<=box.x1-r+EPS&&c[1]>=box.y0+r-EPS&&c[1]<=box.y1-r+EPS&&done.every(o=>Math.hypot(c[0]-o.cx,c[1]-o.cy)>=r+o.r+kerf-EPS);
function spot(r,done,box,kerf){
 const xs=[box.x0+r,box.x1-r],y0=box.y0+r,out=xs.map(x=>[x,y0]);
 done.forEach((a,i)=>{const A=a.r+r+kerf;
  for(const x of xs){const h=A*A-(x-a.cx)**2;if(h>=0)out.push([x,a.cy+Math.sqrt(h)],[x,a.cy-Math.sqrt(h)]);}
  const w=A*A-(y0-a.cy)**2;if(w>=0)out.push([a.cx+Math.sqrt(w),y0],[a.cx-Math.sqrt(w),y0]);
  for(let j=i+1;j<done.length;j++){const b=done[j],B=b.r+r+kerf,dx=b.cx-a.cx,dy=b.cy-a.cy,d=Math.hypot(dx,dy);if(!d||d>A+B)continue;const l=(A*A-B*B+d*d)/(2*d),h=Math.sqrt(Math.max(0,A*A-l*l)),x=a.cx+l*dx/d,y=a.cy+l*dy/d;out.push([x-h*dy/d,y+h*dx/d],[x+h*dy/d,y-h*dx/d]);}});
 let best;for(const c of out)if((!best||c[1]<best[1]-EPS||Math.abs(c[1]-best[1])<=EPS&&c[0]<best[0])&&fits(c,r,done,box,kerf))best=c;
 return best;
}
export function packCircles({stockWidth,stockHeight,parts,kerf=0,trim=0,maxStock=Infinity,roll=false}){
 if(parts.some(p=>p.shape!=='circle'))throw new Error('Lingkaran dan persegi pada material yang sama belum bisa digabung. Pisahkan materialnya.');
 const box={x0:trim,y0:trim,x1:stockWidth-trim,y1:stockHeight-trim};if(box.x1<=box.x0||box.y1<=box.y0)throw new Error('Area efektif stok tidak valid');
 const items=parts.flatMap(p=>Array(p.quantity).fill(p)).sort((a,b)=>b.widthUm-a.widthUm);if(items.length>300)throw new Error('Maksimal 300 lingkaran per material');
 const sheets=[],unplaced=[];
 for(const p of items){const D=p.widthUm,r=D/2,miss=reason=>unplaced.push({partId:p.id,name:p.name,width:D,height:D,reason});
  if(D>box.x1-box.x0||D>box.y1-box.y0){miss('oversize');continue;}
  let s,c;for(const x of sheets){c=spot(r,x.done,box,kerf);if(c){s=x;break;}}
  if(!s){if(sheets.length>=maxStock){miss('stock');continue;}s={done:[],placements:[]};sheets.push(s);c=spot(r,s.done,box,kerf);}
  s.done.push({cx:c[0],cy:c[1],r});s.placements.push({partId:p.id,name:p.name,x:Math.round(c[0]-r),y:Math.round(c[1]-r),width:D,height:D,rotated:false,circle:true,area:Math.PI*r*r});}
 const clean=sheets.map((s,i)=>{const low=Math.max(...s.placements.map(q=>q.y+q.height)),y=low+kerf;return {id:`sheet-${i+1}`,strip:true,placements:s.placements,...(roll&&{usedUm:low}),offcuts:y<box.y1?[{x:trim,y,w:box.x1-trim,h:box.y1-y}]:[]};});
 const required=items.length,used=clean.reduce((n,s)=>n+s.placements.reduce((t,q)=>t+q.area,0),0);
 return {status:unplaced.length?'INFEASIBLE':'FEASIBLE',algorithm:'circle-tangent',version:'0.4.0',sheets:clean,unplaced,stock:{width:stockWidth,height:stockHeight,trim},metrics:{required,placed:required-unplaced.length,unplaced:unplaced.length,sheetCount:clean.length,utilizedAreaUm2:used,utilization:clean.length?used/clean.reduce((n,s)=>n+stockWidth*(s.usedUm||stockHeight),0):0}};
}
// Pemeriksa terpisah: jarak antarpusat, tepi, ukuran, dan jumlah.
export function validateCircles(plan,{stockWidth,stockHeight,parts,kerf=0,trim=0}){
 const errors=[],count=new Map(),add=id=>count.set(id,(count.get(id)||0)+1),box={x0:trim,y0:trim,x1:stockWidth-trim,y1:stockHeight-trim};
 for(const s of plan.sheets||[]){const done=[];for(const q of s.placements){add(q.partId);const part=parts.find(p=>p.id===q.partId),r=q.width/2,c=[q.x+r,q.y+r];
   if(!part||q.width!==part.widthUm||q.height!==q.width)errors.push(`Diameter part ${q.partId} tidak sesuai`);
   if(!fits(c,r,done,box,kerf))errors.push(`Part ${q.partId} bertumpuk, melanggar kerf, atau keluar area`);done.push({cx:c[0],cy:c[1],r});}}
 for(const q of plan.unplaced||[])add(q.partId);
 for(const p of parts)if((count.get(p.id)||0)!==p.quantity)errors.push(`Kuantitas part ${p.id} tidak sesuai`);
 return {valid:!errors.length,errors};
}
