// Edging per sisi. Panjang edging dihitung dari ukuran jadi part, bukan ukuran potong.
export const edgeLength=p=>p.widthUm&&!p.shape?(p.edgeL||0)*p.lengthUm+(p.edgeW||0)*p.widthUm:0;
export const edgeText=([l,w])=>[l&&`panjang ×${l}`,w&&`lebar ×${w}`].filter(Boolean).join(', ');
// Catat sisi edging di setiap potongan hasil. `parts` = part asli (ukuran jadi).
export function stampEdges(result,parts){
 const by=new Map(parts.map(p=>[p.id,p]));
 for(const u of result?.sheets||[])for(const x of u.placements){const p=by.get(x.partId),len=p?edgeLength(p):0;if(len)Object.assign(x,{edge:[p.edgeL||0,p.edgeW||0],edgeUm:len});}
 return result;
}
export const edgeTotalUm=result=>(result?.sheets||[]).reduce((n,u)=>n+u.placements.reduce((m,p)=>m+(p.edgeUm||0),0),0);
// Baris RAB kelompok edging (dilewati saat CSV RAB diimpor lagi, agar tidak dobel): meter edging per material × harga per meter.
export function edgingRows(parts,materials){
 const total=new Map(),warnings=[];
 for(const p of parts){const len=edgeLength(p)*p.quantity;if(len)total.set(p.materialId,(total.get(p.materialId)||0)+len);}
 const rows=[...total].map(([id,um])=>{const m=materials.find(x=>x.id===id),name=`Edging ${m?.name||'?'}`;
  if(!(m?.edgingPrice>0))warnings.push(`${name}: harga edging per meter belum diisi di Material`);
  return {group:'edging',name,unit:'m',qty:Math.ceil(um/1e4-1e-9)/100,price:m?.edgingPrice||0};});
 return {rows,warnings};
}
