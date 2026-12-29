// Bentuk L = persegi panjang×lebar dengan satu sudut dipotong. Disusun dari paling atas-kiri, boleh saling mengisi.
import {triangles,polyArea,normals,separated} from './polygon.js';
const boxed=t=>{const x=t.map(q=>q[0]),y=t.map(q=>q[1]),a=Math.min(...x),b=Math.min(...y);return [a,b,Math.max(...x)-a,Math.max(...y)-b,t];};
const corners=r=>r[4]||[[r[0],r[1]],[r[0]+r[2],r[1]],[r[0]+r[2],r[1]+r[3]],[r[0],r[1]+r[3]]];
export function shapeOf(p,angle){
 let w=p.widthUm,h=p.lengthUm,rects=[[0,0,w,h]],points=[[0,0],[w,0],[w,h],[0,h]];
 if(p.shape==='L'){const nw=p.notchWidthUm,nh=p.notchLengthUm;rects=[[0,0,w-nw,h],[w-nw,nh,nw,h-nh]];points=[[0,0],[w-nw,0],[w-nw,nh],[w,nh],[w,h],[0,h]];}
 if(p.shape==='polygon'){points=p.points;rects=[];}
 for(let a=0;a<angle;a+=90){rects=rects.map(([x,y,rw,rh])=>[h-y-rh,x,rh,rw]);points=points.map(([x,y])=>[h-y,x]);[w,h]=[h,w];}
 if(p.shape==='polygon')rects=triangles(points).map(boxed);
 return {w,h,rects,points,angle};
}
const centre=r=>{const t=r.map(a=>a[4]).reduce((a,b)=>polyArea(b)>polyArea(a)?b:a);return [(t[0][0]+t[1][0]+t[2][0])/3,(t[0][1]+t[1][1]+t[2][1])/3,0,0];};
const angles=p=>p.grain==='length'?[0,180]:p.grain==='width'?[90,270]:p.allowRotate?[0,90,180,270]:[0];
const area=p=>p.shape==='polygon'?polyArea(p.points):p.widthUm*p.lengthUm-(p.shape==='L'?p.notchWidthUm*p.notchLengthUm:0);
const move=(rects,x,y)=>rects.map(r=>[r[0]+x,r[1]+y,r[2],r[3],...(r[4]?[r[4].map(q=>[q[0]+x,q[1]+y])]:[])]);
const clash=(a,b,k)=>a[0]<b[0]+b[2]+k&&b[0]<a[0]+a[2]+k&&a[1]<b[1]+b[3]+k&&b[1]<a[1]+a[3]+k&&(!a[4]&&!b[4]||!separated(corners(a),corners(b),k));
const free=(rects,done,box,k)=>rects.every(r=>r[0]>=box.x0&&r[1]>=box.y0&&r[0]+r[2]<=box.x1&&r[1]+r[3]<=box.y1&&!done.some(o=>clash(r,o,k)));
function polySpot(o,done,box,k,key){
 const maxX=box.x1-o.w,maxY=box.y1-o.h,list=[[box.x0,box.y0],[maxX,box.y0]],own=o.points,steps=[[0,0],[1,0],[-1,0],[0,1],[0,-1],...(k?normals(own).flatMap(([x,y])=>[[x,y],[-x,-y]]):[])];
 const theirs=done.flatMap(corners);
 for(const v of theirs)for(const u of own){const x=v[0]-u[0],y=v[1]-u[1];for(const [a,b] of steps){const dx=Math.sign(a)*Math.ceil(Math.abs(a)*k),dy=Math.sign(b)*Math.ceil(Math.abs(b)*k);list.push([x+dx,y+dy]);}list.push([box.x0,y+k],[x+k,box.y0]);}
 const order=list.map(([x,y])=>[Math.round(x),Math.round(y)]).filter(([x,y])=>x>=box.x0&&x<=maxX&&y>=box.y0&&y<=maxY).map(([x,y])=>({x,y,key:key(x,y)})).sort((a,b)=>a.key[0]-b.key[0]||a.key[1]-b.key[1]);
 return order.find(c=>free(move(o.rects,c.x,c.y),done,box,k));
}
function spot(o,done,box,k){
 const axis=(i,start,end,size)=>{const set=new Set([start,end-size]);for(const d of done)for(const r of o.rects){set.add(d[i]+d[i+2]+k-r[i]);set.add(d[i]-k-r[i]-r[i+2]);}return [...set].filter(v=>v>=start&&v<=end-size).sort((a,b)=>a-b);};
 const xs=axis(0,box.x0,box.x1,o.w);
 for(const y of axis(1,box.y0,box.y1,o.h))for(const x of xs)if(free(move(o.rects,x,y),done,box,k))return {x,y};
}
// Beberapa strategi dicoba; diambil yang paling banyak terpasang, lalu lembar dan panjang terpakai paling sedikit.
export function packShapes(input){
 const score=r=>[r.metrics.unplaced,r.sheets.length,r.sheets.reduce((n,s)=>n+s.low,0)],better=(a,b)=>{const x=score(a),y=score(b),i=x.findIndex((v,k)=>v!==y[k]);return i>=0&&x[i]<y[i];};
 let best;for(const turn of [[0,90,180,270],[0,180],[90,270]])for(const across of [false,true]){const r=pass(input,turn,across);if(!best||better(r,best))best=r;}
 return best;
}
function pass({stockWidth,stockHeight,parts,kerf=0,trim=0,maxStock=Infinity,roll=false},turn,across){
 const box={x0:trim,y0:trim,x1:stockWidth-trim,y1:stockHeight-trim};if(box.x1<=box.x0||box.y1<=box.y0)throw new Error('Area efektif stok tidak valid');
 const items=parts.flatMap(p=>Array(p.quantity).fill(p)).sort((a,b)=>area(b)-area(a));if(parts.some(p=>p.shape==='polygon')&&items.length>60)throw new Error('Maksimal 60 potong per material bila ada poligon');if(items.length>150)throw new Error('Maksimal 150 potong per material bila ada bentuk L');
 const sheets=[],unplaced=[];
 for(const p of items){
  const own=angles(p),limited=own.filter(a=>turn.includes(a)),ways=(limited.length?limited:own).map(a=>shapeOf(p,a)).filter(o=>o.w<=box.x1-box.x0&&o.h<=box.y1-box.y0),miss=reason=>unplaced.push({partId:p.id,name:p.name,width:p.widthUm,height:p.lengthUm,reason});
  if(!ways.length){miss('oversize');continue;}
  const best=s=>{let b;for(const o of ways){const rank=(x,y)=>across?[x+o.w,y]:[y+o.h,x],c=parts.some(p=>p.shape==='polygon')?polySpot(o,s.done,box,kerf,rank):spot(o,s.done,box,kerf);if(!c)continue;const key=across?[c.x+o.w,c.y]:[c.y+o.h,c.x];if(!b||key[0]<b.key[0]||key[0]===b.key[0]&&key[1]<b.key[1])b={...c,o,key};}return b;};
  let s,b;for(const x of sheets){b=best(x);if(b){s=x;break;}}
  if(!s){if(sheets.length>=maxStock){miss('stock');continue;}s={done:[],placements:[]};sheets.push(s);b=best(s);}
  const {x,y,o}=b,rects=move(o.rects,x,y);s.done.push(...rects);
  s.placements.push({partId:p.id,name:p.name,x,y,width:o.w,height:o.h,angle:o.angle,rotated:o.angle%180!==0,area:area(p),...((p.shape==='L'||p.shape==='polygon')&&{points:o.points.map(q=>[q[0]+x,q[1]+y]),rects:p.shape==='L'?rects:[centre(rects)]})});
 }
 const clean=sheets.map((s,i)=>{const low=Math.max(...s.done.map(r=>r[1]+r[3])),y=low+kerf;return {id:`sheet-${i+1}`,low,strip:true,placements:s.placements,...(roll&&{usedUm:low}),offcuts:y<box.y1?[{x:trim,y,w:box.x1-trim,h:box.y1-y}]:[]};});
 const required=items.length,used=clean.reduce((n,s)=>n+s.placements.reduce((t,q)=>t+q.area,0),0);
 return {status:unplaced.length?'INFEASIBLE':'FEASIBLE',algorithm:'polyrect-bottom-left',version:'0.4.0',sheets:clean,unplaced,stock:{width:stockWidth,height:stockHeight,trim},metrics:{required,placed:required-unplaced.length,unplaced:unplaced.length,sheetCount:clean.length,utilizedAreaUm2:used,utilization:clean.length?used/clean.reduce((n,s)=>n+stockWidth*(s.usedUm||stockHeight),0):0}};
}
export function validateShapes(plan,{stockWidth,stockHeight,parts,kerf=0,trim=0}){
 const errors=[],count=new Map(),add=id=>count.set(id,(count.get(id)||0)+1),box={x0:trim,y0:trim,x1:stockWidth-trim,y1:stockHeight-trim};
 for(const s of plan.sheets||[]){const done=[];for(const q of s.placements){add(q.partId);const p=parts.find(x=>x.id===q.partId);
   if(!p||!angles(p).includes(q.angle)){errors.push(`Part atau arah putar ${q.partId} tidak sah`);continue;}
   const o=shapeOf(p,q.angle),rects=move(o.rects,q.x,q.y);
   if(!free(rects,done,box,kerf))errors.push(`Part ${q.partId} bertumpuk, melanggar kerf, atau keluar area`);done.push(...rects);}}
 for(const q of plan.unplaced||[])add(q.partId);
 for(const p of parts)if((count.get(p.id)||0)!==p.quantity)errors.push(`Kuantitas part ${p.id} tidak sesuai`);
 return {valid:!errors.length,errors};
}
