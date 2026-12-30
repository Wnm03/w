import {checkPolygon} from '../engines/polygon.js';
import {mmToUm,fromUnit,UNIT_UM} from './units.js';
export const id=()=>globalThis.crypto?.randomUUID?.() ?? `ucp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
export function makeProject(name){if(!String(name).trim())throw new Error('Nama proyek wajib diisi');return {id:id(),name:String(name).trim(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};}
export function makeMaterial({name,category='panel',unit='sheet',group='',kerfMm='',trimMm='',kerfXMm='',kerfYMm='',grade='',edging='',edgingPrice='',code='',supplier='',shape='',section='',sparePct='',minRemnantMm='',endAllowMm='',tolMm='',edgingThicknessMm=''}){if(!String(name).trim())throw new Error('Nama material wajib diisi');checkSection(shape,section);const m={id:id(),name:String(name).trim(),category,unit};
// Field opsional: tanpa isi, data lama dan optimasi memakai nilai umum.
if(String(group).trim())m.group=String(group).trim().slice(0,60);
for(const [key,v] of [['kerfUm',kerfMm],['trimUm',trimMm],['kerfXUm',kerfXMm],['kerfYUm',kerfYMm]])if(String(v).trim()!==''){const n=Number(v);if(!Number.isFinite(n)||n<0||n>100)throw new Error('Kerf/trim harus 0–100 mm');m[key]=Math.round(n*1000);}
if(String(sparePct).trim()!==''){const n=Number(sparePct);if(!Number.isFinite(n)||n<0||n>100)throw new Error('Cadangan harus 0–100 %');m.sparePct=n;}
if(String(minRemnantMm).trim()!==''){const n=Number(minRemnantMm);if(!Number.isFinite(n)||n<0||n>100000)throw new Error('Sisa minimum harus 0–100000 mm');m.minRemnantUm=Math.round(n*1000);}
for(const [key,v,max,label] of [['endAllowUm',endAllowMm,1000,'End allowance'],['tolUm',tolMm,100,'Toleransi'],['edgingThicknessUm',edgingThicknessMm,10,'Tebal edging']])if(String(v).trim()!==''){const n=Number(v);if(!Number.isFinite(n)||n<0||n>max)throw new Error(`${label} harus 0–${max} mm`);m[key]=Math.round(n*1000);}
if(String(edgingPrice).trim()!==''){const n=Number(edgingPrice);if(!Number.isFinite(n)||n<0)throw new Error('Harga edging harus 0 atau lebih');m.edgingPrice=n;}
for(const [key,v] of Object.entries({grade,edging,code,supplier,shape,section}))if(String(v).trim())m[key]=String(v).trim().slice(0,80);
return m;}
export function makeStock(data){const [d,extra]=fromUnit(data);return {...stockFields(d),...extra,...trace(d),...link(d)};}
const link=({variantId})=>variantId?{variantId:String(variantId)}:{};
// Lot, pemasok, dan reservasi (opsional). Reservasi: sejumlah unit hanya untuk satu proyek.
function trace({lot='',supplier='',reservedProjectId='',reservedQty='',quantity=1}){const out={};for(const [key,v] of Object.entries({lot,supplier}))if(String(v).trim())out[key]=String(v).trim().slice(0,80);
 const text=String(reservedQty).trim();if(!reservedProjectId){if(text!==''&&Number(text)!==0)throw new Error('Pilih proyek untuk unit yang dicadangkan');return out;}
 const n=text===''?quantity:Number(text);if(n===0)return out;if(!Number.isInteger(n)||n<0||n>quantity)throw new Error(`Jumlah dicadangkan harus 0–${quantity}`);return {...out,reservedProjectId,reservedQty:n};}
function stockFields({materialId,name,lengthMm,widthMm,thicknessMm,quantity=1,cost=0,priceBasis='piece'}){if(!materialId)throw new Error('Material wajib dipilih');if(!Number.isInteger(quantity)||quantity<1)throw new Error('Jumlah stok minimal 1');return {id:id(),materialId,name:String(name||'Stok').trim(),lengthUm:lengthMm?mmToUm(Number(lengthMm)):null,widthUm:widthMm?mmToUm(Number(widthMm)):null,thicknessUm:thicknessMm?mmToUm(Number(thicknessMm)):null,quantity,...unitCost(Number(cost)||0,priceBasis,Number(lengthMm)||0,Number(widthMm)||0)};}
// cost selalu per unit (dipakai optimizer); harga per m / m² disimpan agar bisa diedit lagi.
function unitCost(price,basis,l,w){if(basis!=='m'&&basis!=='m2')return {cost:price};if(!(l>0)||basis==='m2'&&!(w>0))throw new Error(basis==='m2'?'Harga per m² butuh panjang dan lebar':'Harga per meter butuh panjang');return {cost:Math.round(price*(basis==='m'?l/1000:l*w/1e6)),priceBasis:basis,unitPrice:price};}
// Titik ditulis "x,y; x,y; …" dengan desimal memakai titik.
function polygonPart(data){const unit=data.sizeUnit||'mm';if(!Object.hasOwn(UNIT_UM,unit))throw new RangeError('Satuan tidak dikenal');
const raw=String(data.points||'').split(/[;\n]+/).map(v=>v.trim()).filter(Boolean).map(v=>{const n=v.split(/[\s,]+/);if(n.length!==2||!n.every(t=>/^-?\d+(\.\d+)?$/.test(t)))throw new Error('Titik ditulis x,y; x,y; …');return n.map(t=>Math.round(Number(t)*UNIT_UM[unit]));});
const low=[0,1].map(i=>Math.min(...raw.map(q=>q[i]))),points=raw.map(q=>[q[0]-low[0],q[1]-low[1]]);checkPolygon(points);
const [w,h]=[0,1].map(i=>Math.max(...points.map(q=>q[i])));const t=data.thicknessMm;return {...partFields({...data,edgeL:0,edgeW:0,lengthMm:h/1000,widthMm:w/1000,thicknessMm:t?Number(t)*UNIT_UM[unit]/1000:''}),shape:'polygon',points,...(unit!=='mm'&&{input:{unit,points:String(data.points),...(t&&{thicknessMm:String(t)})}})};}
export function makePart(data){if(data.shape==='polygon')return polygonPart(data);const circle=data.shape==='circle',[d,extra]=fromUnit(circle?{...data,widthMm:data.lengthMm,grain:''}:data);const part={...partFields(data.shape?{...d,edgeL:0,edgeW:0}:d),...extra,...(circle&&{shape:'circle'})};
if(data.shape==='L'){const nl=mmToUm(Number(d.notchLengthMm)),nw=mmToUm(Number(d.notchWidthMm));if(!part.widthUm||nl>=part.lengthUm||nw>=part.widthUm)throw new Error('Potongan sudut L harus lebih kecil dari panjang dan lebar');Object.assign(part,{shape:'L',notchLengthUm:nl,notchWidthUm:nw});}
return part;}
function partFields({materialId,name,lengthMm,widthMm,quantity=1,allowRotate=true,projectId=null,grain='',thicknessMm='',variantId='',edgeL=0,edgeW=0}){const edge={};for(const [k,v] of [['edgeL',edgeL],['edgeW',edgeW]]){const n=Number(v||0);if(![0,1,2].includes(n))throw new Error('Sisi edging harus 0, 1, atau 2');if(n&&widthMm)edge[k]=n;}if(!['','length','width'].includes(grain))throw new Error('Arah serat tidak valid');if(!materialId)throw new Error('Material wajib dipilih');if(!Number.isInteger(quantity)||quantity<1)throw new Error('Jumlah part minimal 1');return {id:id(),materialId,name:String(name||'Part').trim(),lengthUm:mmToUm(Number(lengthMm)),widthUm:widthMm?mmToUm(Number(widthMm)):null,quantity,allowRotate:Boolean(allowRotate),projectId:projectId||null,...(grain&&{grain}),...edge,...link({variantId}),...(thicknessMm!==''&&thicknessMm!=null&&{thicknessUm:mmToUm(Number(thicknessMm))})};}
// Penampang profil (mm). Pipa: diameter×tebal; batang bulat: diameter; hollow: lebar×tinggi×tebal.
export function checkSection(shape,text){
 const need={pipe:[2,'diameter×tebal'],hollow:[3,'lebar×tinggi×tebal'],rod:[1,'diameter']}[shape];if(!need)return;
 const n=String(text).trim().split(/\s*[x×*]\s*/i).map(v=>/^\d+([.,]\d+)?$/.test(v)?Number(v.replace(',','.')):NaN);
 if(n.length!==need[0]||!n.every(v=>v>0))throw new Error(`Penampang harus ${need[1]} dalam mm`);
 if(shape==='pipe'&&2*n[1]>=n[0]||shape==='hollow'&&2*n[2]>=Math.min(n[0],n[1]))throw new Error('Tebal dinding terlalu besar untuk penampang');
}
