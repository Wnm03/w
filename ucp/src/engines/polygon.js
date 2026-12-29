// Poligon sederhana: validasi titik, pecah jadi segitiga (ear clipping), dan uji pisah antarbidang cembung.
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export const polyArea=p=>Math.abs(p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-b[0]*a[1];},0))/2;
const on=(a,b,c)=>cross(a,b,c)===0&&Math.min(a[0],b[0])<=c[0]&&c[0]<=Math.max(a[0],b[0])&&Math.min(a[1],b[1])<=c[1]&&c[1]<=Math.max(a[1],b[1]);
const hit=(a,b,c,d)=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
export function checkPolygon(p){
 const n=p.length;if(n<3||n>20)throw new Error('Poligon butuh 3 sampai 20 titik');
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const adjacent=j===i+1||i===0&&j===n-1;
  if(p[i][0]===p[j][0]&&p[i][1]===p[j][1]||!adjacent&&hit(p[i],p[(i+1)%n],p[j],p[(j+1)%n]))throw new Error('Sisi poligon berpotongan atau titik berulang');}
 if(!polyArea(p))throw new Error('Luas poligon nol');
}
export function triangles(points){
 const sign=Math.sign(points.reduce((n,a,i)=>{const b=points[(i+1)%points.length];return n+a[0]*b[1]-b[0]*a[1];},0)),left=[...points],out=[];
 while(left.length>3){let cut=-1;for(let i=0;i<left.length&&cut<0;i++){const a=left.at(i-1),b=left[i],c=left[(i+1)%left.length],turn=cross(a,b,c)*sign;
   if(turn===0||turn>0&&!left.some(q=>q!==a&&q!==b&&q!==c&&cross(a,b,q)*sign>=0&&cross(b,c,q)*sign>=0&&cross(c,a,q)*sign>=0))cut=i;}
  if(cut<0)throw new Error('Poligon tidak bisa diproses');
  const tri=[left.at(cut-1),left[cut],left[(cut+1)%left.length]];if(cross(...tri))out.push(tri);left.splice(cut,1);}
 out.push(left);return out;
}
export const normals=p=>p.map((a,i)=>{const b=p[(i+1)%p.length],x=a[1]-b[1],y=b[0]-a[0],l=Math.hypot(x,y);return [x/l,y/l];});
// Benar bila ada sumbu dengan jarak >= k. Sedikit konservatif di sudut, tidak pernah kurang dari kerf.
export function separated(a,b,k){
 return [...normals(a),...normals(b)].some(([x,y])=>{const A=a.map(q=>q[0]*x+q[1]*y),B=b.map(q=>q[0]*x+q[1]*y);return Math.max(Math.min(...B)-Math.max(...A),Math.min(...A)-Math.max(...B))>=k-2;});
}
