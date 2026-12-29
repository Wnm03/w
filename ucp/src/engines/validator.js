import {validateCircles} from './circle.js';
import {validateShapes} from './lshape.js';
export function validate1D(plan,{stockLengthUm,parts,kerfUm=0,endTrimUm=0}){
 const errors=[];const expected=new Map();for(const p of parts)expected.set(p.id,(expected.get(p.id)||0)+p.quantity);
 const actual=new Map();for(const bar of plan.bars||[]){let used=0;for(let i=0;i<(bar.items||[]).length;i++){const item=bar.items[i];actual.set(item.partId,(actual.get(item.partId)||0)+1);used+=item.lengthUm+(i?kerfUm:0);}if(used>stockLengthUm-endTrimUm)errors.push(`Batang ${bar.id} melebihi panjang efektif`);}
 for(const item of plan.unplaced||[])actual.set(item.partId,(actual.get(item.partId)||0)+1);
 for(const [id,n] of expected)if((actual.get(id)||0)!==n)errors.push(`Kuantitas part ${id}: diharapkan ${n}, ditempatkan ${actual.get(id)||0}`);
 for(const [id] of actual)if(!expected.has(id))errors.push(`Part tidak dikenal: ${id}`);
 return {valid:errors.length===0,errors};
}
export function validateRectangles(stock,placements,{kerf=0,kerfX=kerf,kerfY=kerf}={}){
 const errors=[];if(!Number.isSafeInteger(stock.width)||!Number.isSafeInteger(stock.height)||stock.width<=0||stock.height<=0)errors.push('Dimensi stok tidak valid');if(![kerf,kerfX,kerfY].every(k=>Number.isSafeInteger(k)&&k>=0))errors.push('Kerf tidak valid');
 for(let i=0;i<placements.length;i++){
  const a=placements[i];if(![a.x,a.y,a.width,a.height].every(Number.isSafeInteger)||a.x<0||a.y<0||a.width<=0||a.height<=0){errors.push(`Placement ${i} memiliki koordinat atau ukuran tidak valid`);continue;}
  if(!Number.isSafeInteger(a.x+a.width)||!Number.isSafeInteger(a.y+a.height)||a.x+a.width>stock.width||a.y+a.height>stock.height)errors.push(`Placement ${i} di luar stok`);
  for(let j=i+1;j<placements.length;j++){
   const b=placements[j];if(![b.x,b.y,b.width,b.height].every(Number.isSafeInteger)||b.x<0||b.y<0||b.width<=0||b.height<=0)continue;
   const overlapX=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x),overlapY=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
   if(overlapX>0&&overlapY>0){errors.push(`Placement ${i} bertumpuk dengan ${j}`);continue;}
   const gapX=Math.max(0,b.x-(a.x+a.width),a.x-(b.x+b.width)),gapY=Math.max(0,b.y-(a.y+a.height),a.y-(b.y+b.height));
   if((overlapY>0&&gapX<kerfX)||(overlapX>0&&gapY<kerfY)||(overlapX<=0&&overlapY<=0&&gapX<kerfX&&gapY<kerfY))errors.push(`Jarak kerf antar placement ${i} dan ${j} kurang`);
  }
 }
 return {valid:errors.length===0,errors};
}
export function validatePanelPlan(plan,{stockWidth,stockHeight,parts,trim=0,kerf=0,kerfX,kerfY}){
 if(parts.some(p=>p.shape==='circle'))return validateCircles(plan,{stockWidth,stockHeight,parts,kerf,trim});
 if(parts.some(p=>p.shape==='L'||p.shape==='polygon'))return validateShapes(plan,{stockWidth,stockHeight,parts,kerf,trim});
 const errors=[];if(!Number.isSafeInteger(trim)||trim<0)errors.push('Trim tidak valid');const expected=new Map();for(const p of parts)expected.set(p.id,(expected.get(p.id)||0)+p.quantity);const actual=new Map();
 for(const sheet of plan.sheets||[]){const r=validateRectangles({width:stockWidth,height:stockHeight},sheet.placements||[],{kerf,kerfX,kerfY});errors.push(...r.errors);for(const item of sheet.placements||[]){actual.set(item.partId,(actual.get(item.partId)||0)+1);if(item.x<trim||item.y<trim||item.x+item.width>stockWidth-trim||item.y+item.height>stockHeight-trim)errors.push(`Part ${item.partId} melewati area trim`);const part=parts.find(p=>p.id===item.partId);if(part){const normal=part.grain!=='width'&&item.width===part.widthUm&&item.height===part.lengthUm;const rotated=(part.grain==='width'||!part.grain&&part.allowRotate)&&item.width===part.lengthUm&&item.height===part.widthUm;if(!normal&&!rotated)errors.push(`Dimensi atau rotasi part ${item.partId} tidak sesuai`);}}}
 for(const item of plan.unplaced||[])actual.set(item.partId,(actual.get(item.partId)||0)+1);
 for(const [id,n] of expected)if((actual.get(id)||0)!==n)errors.push(`Kuantitas part ${id}: diharapkan ${n}, ditempatkan ${actual.get(id)||0}`);
 for(const id of actual.keys())if(!expected.has(id))errors.push(`Part tidak dikenal: ${id}`);return {valid:errors.length===0,errors};
}
