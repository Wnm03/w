import {makePart} from './models.js';
import {assertVariantFit} from './variants.js';
const HEAD=['proyek','nama','material','panjang_mm','lebar_mm','jumlah','boleh_putar'];
const fold=s=>String(s??'').trim().toLowerCase();

// Pemisah ; atau , (dibaca dari baris judul), mendukung sel bertanda kutip.
export function parseCsv(text){
 const t=String(text).replace(/^\uFEFF/,''),first=t.split(/\r?\n/,1)[0],sep=first.includes(';')?';':',',rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<t.length;i++){const c=t[i];
  if(quoted){if(c!=='"')cell+=c;else if(t[i+1]==='"'){cell+='"';i++;}else quoted=false;}
  else if(c==='"'&&!cell)quoted=true;
  else if(c===sep){row.push(cell);cell='';}
  else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell='';}
  else if(c!=='\r')cell+=c;
 }
 if(quoted)throw new Error('Tanda kutip CSV tidak berpasangan');
 row.push(cell);rows.push(row);
 return rows.filter(r=>r.some(v=>v.trim()));
}
// Titik = pemisah ribuan bila diikuti tepat tiga angka (1.220), selain itu desimal.
const number=s=>{const t=String(s).trim();return Number(/,|^\d{1,3}(\.\d{3})+$/.test(t)?t.replace(/\./g,'').replace(',','.'):t);};
const sign=(p,thick,variant,edge)=>[...(edge?[p.edgeL||0,p.edgeW||0]:[]),...(variant?[p.variantId||'']:[]),...(thick?[p.thicknessUm||'']:[]),p.projectId??'',fold(p.name),p.materialId,p.lengthUm,p.widthUm??'',p.quantity,p.shape||'',p.notchLengthUm||'',p.notchWidthUm||'',p.points?JSON.stringify(p.points):''].join('|');

// Semua baris diperiksa dulu; satu baris salah membatalkan seluruh impor.
export function partsFromCsv(text,{materials,projects,parts,variants=[],projectId=null}){
 const [head,...rows]=parseCsv(text);
 const at=Object.fromEntries(HEAD.map(h=>[h,(head||[]).findIndex(x=>fold(x)===h)]));
 for(const h of ['nama','material','panjang_mm','jumlah'])if(at[h]<0)throw new Error(`Kolom "${h}" tidak ada`);
 if(!rows.length)throw new Error('File tidak berisi part');
 const find=(list,name,label,line)=>{const hit=list.filter(x=>fold(x.name)===fold(name));if(hit.length!==1)throw new Error(`Baris ${line}: ${label} "${name}" ${hit.length?'ganda':'belum ada'}`);return hit[0].id;};
 // CSV lama tanpa kolom tebal_mm: tebal diabaikan saat mencari part yang sudah ada.
 const thick=(head||[]).some(x=>fold(x)==='tebal_mm'),variantColumn=(head||[]).some(x=>fold(x)==='varian'),edgeColumn=(head||[]).some(x=>['sisi_panjang','sisi_lebar'].includes(fold(x))),seen=new Set(parts.map(p=>sign(p,thick,variantColumn,edgeColumn))),add=[];let skipped=0;
 rows.forEach((r,i)=>{
  const line=i+2,get=h=>at[h]<0?'':String(r[at[h]]??'').trim().replace(/^'(?=[=+\-@])/,'');
  const extra=h=>String(r[(head||[]).findIndex(x=>fold(x)===h)]??'').trim(),shape={lingkaran:'circle',l:'L',poligon:'polygon'}[fold(extra('bentuk'))]||'';
  const name=get('nama'),quantity=number(get('jumlah')),length=number(get('panjang_mm')),width=get('lebar_mm')?number(get('lebar_mm')):null;
  if(!name)throw new Error(`Baris ${line}: nama kosong`);
  if(!Number.isInteger(quantity)||quantity<1||quantity>5000)throw new Error(`Baris ${line}: jumlah harus 1 sampai 5.000`);
  if(!(length>0&&Number.isFinite(length))||width!==null&&!(width>0&&Number.isFinite(width)))throw new Error(`Baris ${line}: ukuran tidak valid`);
  const materialId=find(materials,get('material'),'material',line),variant=extra('varian').replace(/^'(?=[=+\-@])/,'');
  const part=makePart({edgeL:extra('sisi_panjang')||0,edgeW:extra('sisi_lebar')||0,shape,points:extra('titik'),notchLengthMm:number(extra('sudut_panjang_mm')),notchWidthMm:number(extra('sudut_lebar_mm')),materialId,variantId:variant?find(variants.filter(v=>v.materialId===materialId),variant,'varian',line):'',projectId:get('proyek')?find(projects,get('proyek'),'proyek',line):projectId,name,lengthMm:length,widthMm:width,thicknessMm:extra('tebal_mm')?number(extra('tebal_mm')):'',quantity,allowRotate:!['tidak','no','0'].includes(fold(get('boleh_putar')))});
  assertVariantFit(part,variants);
  if(seen.has(sign(part,thick,variantColumn,edgeColumn)))skipped++;else add.push(part);
 });
 return {add,skipped};
}
export function partsToCsv(parts,{materials,projects,variants=[]}){
 const name=(list,id)=>list.find(x=>x.id===id)?.name||'';
 const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s=`'${s}`;return /[;"\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;};
 const mm=um=>um?String(um/1000).replace('.',','):'';
 const special=parts.some(p=>p.shape),thick=parts.some(p=>p.thicknessUm),varian=parts.some(p=>p.variantId),edge=parts.some(p=>p.edgeL||p.edgeW);
 return '\uFEFF'+[[...HEAD,...(varian?['varian']:[]),...(thick?['tebal_mm']:[]),...(special?['bentuk','sudut_panjang_mm','sudut_lebar_mm','titik']:[]),...(edge?['sisi_panjang','sisi_lebar']:[])],...parts.map(p=>[name(projects,p.projectId),p.name,name(materials,p.materialId),mm(p.lengthUm),mm(p.widthUm),p.quantity,p.allowRotate?'ya':'tidak',...(varian?[name(variants,p.variantId)]:[]),...(thick?[mm(p.thicknessUm)]:[]),...(special?[{circle:'lingkaran',L:'L',polygon:'poligon'}[p.shape]||'',mm(p.notchLengthUm),mm(p.notchWidthUm),(p.points||[]).map(q=>q.map(v=>v/1000).join(',')).join(';')]:[]),...(edge?[p.edgeL||0,p.edgeW||0]:[])])].map(r=>r.map(cell).join(';')).join('\r\n');
}
