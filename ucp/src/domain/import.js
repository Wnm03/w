// Ubah JSON, CSV, TSV, TXT, atau XLSX menjadi baris teks "nama; panjang; lebar; jumlah; material; sisi panjang; sisi lebar".
// Pemeriksaan nilai tetap dilakukan parseQuick, supaya pesan galat sama dengan daftar yang diketik.
import {parseCsv} from './csv.js';
const ALIAS={name:['nama','name','part','label','komponen','keterangan'],length:['panjang','length','p','pjg'],width:['lebar','width','l','lbr'],
 quantity:['jumlah','qty','quantity','jml','pcs'],material:['material','bahan'],edgeL:['sisi_panjang','edgel','edging_panjang'],edgeW:['sisi_lebar','edgew','edging_lebar']};
const FIELDS=Object.keys(ALIAS),UNIT={mm:1,cm:10,m:1000};
function keyOf(raw){
 const k=String(raw??'').trim().toLowerCase(),unit=k.match(/[\s_(]+(mm|cm|m)\)?$/),bare=(unit?k.slice(0,unit.index):k).replace(/[\s-]+/g,'_');
 const field=FIELDS.find(f=>ALIAS[f].includes(bare));
 return field&&{field,factor:unit?UNIT[unit[1]]:null};
}
const clean=v=>String(v??'').replace(/[;\t\r\n]+/g,' ').trim();
function size(v,factor){
 if(typeof v==='number')return String(Math.round(v*factor*1000)/1000).replace('.',',');
 const s=clean(v);
 if(factor===1||!/^\d+([.,]\d+)?$/.test(s))return s;
 return size(Number(s.replace(',','.')),factor);
}
function line(record,unit){
 const out={},factor={};
 for(const [k,v] of Object.entries(record)){const hit=keyOf(k);if(hit){out[hit.field]=v;factor[hit.field]=hit.factor;}}
 for(const f of ['length','width'])out[f]=size(out[f]??'',factor[f]??unit);
 const cells=FIELDS.map(f=>clean(out[f]));
 if(!cells[5]&&!cells[6])cells.length=5;
 return cells.join('; ');
}
const unitOf=v=>{const u=String(v??'mm').trim().toLowerCase();if(!UNIT[u])throw new Error(`Satuan "${v}" tidak dikenal (mm, cm, m)`);return UNIT[u];};

function fromTable(table){
 const rows=table.filter(r=>r.some(v=>clean(v)));
 const head=(rows[0]||[]).map(keyOf),titled=head.some(h=>h?.field==='length');
 const names=titled?rows[0]:FIELDS;
 return rows.slice(titled?1:0).map(r=>line(Object.fromEntries(names.map((n,i)=>[n,r[i]??''])),1));
}
function fromJson(data,unit=1,material=''){
 if(Array.isArray(data)){
  if(data.every(Array.isArray))return fromTable(data);
  return data.flatMap(item=>{
   if(!item||typeof item!=='object')throw new Error('JSON: setiap part harus berupa objek');
   if(Array.isArray(item.parts||item.potongan))return fromJson(item.parts||item.potongan,item.satuan||item.unit?unitOf(item.satuan||item.unit):unit,item.material||item.bahan||item.nama||item.name||material);
   return [line({...(material&&{material}),...item},unit)];
  });
 }
 const list=data?.parts||data?.potongan||data?.items||data?.materials||data?.material;
 if(!Array.isArray(list))throw new Error('JSON: daftar part tidak ditemukan (pakai "parts" atau "materials")');
 return fromJson(list,data.satuan||data.unit?unitOf(data.satuan||data.unit):unit,material);
}
export function textToLines(input){
 const text=String(input??'').replace(/^\uFEFF/,'').trim().replace(/^```\w*\s*|\s*```$/g,'');
 if(!text)throw new Error('File kosong');
 if(/^[[{]/.test(text)){let data;try{data=JSON.parse(text);}catch{throw new Error('JSON tidak bisa dibaca. Periksa koma dan tanda kutip.');}return fromJson(data);}
 const first=text.split(/\r?\n/,1)[0];
 const table=first.includes('\t')?text.split(/\r?\n/).map(l=>l.split('\t')):/[;,]/.test(first)?parseCsv(text):text.split(/\r?\n/).map(l=>[l]);
 return fromTable(table);
}

// XLSX = ZIP berisi XML. Dibaca dengan DecompressionStream bawaan, tanpa pustaka.
async function unzip(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),files=new Map();
 let end=bytes.length-22;while(end>=0&&view.getUint32(end,true)!==0x06054b50)end--;
 if(end<0)throw new Error('File XLSX rusak atau bukan XLSX');
 let at=view.getUint32(end+16,true);
 for(let i=view.getUint16(end+10,true);i>0;i--){
  const method=view.getUint16(at+10,true),packed=view.getUint32(at+20,true),n=view.getUint16(at+28,true),local=view.getUint32(at+42,true);
  const name=new TextDecoder().decode(bytes.subarray(at+46,at+46+n));
  const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
  files.set(name,{method,data:bytes.subarray(start,start+packed)});
  at+=46+n+view.getUint16(at+30,true)+view.getUint16(at+32,true);
 }
 return async name=>{
  const f=files.get(name);if(!f)return '';
  if(!f.method)return new TextDecoder().decode(f.data);
  return new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
 };
}
const decode=s=>s.replace(/&(lt|gt|quot|apos|amp|#\d+);/g,(_,e)=>e[0]==='#'?String.fromCodePoint(Number(e.slice(1))):{lt:'<',gt:'>',quot:'"',apos:"'",amp:'&'}[e]);
const texts=xml=>decode([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>m[1]).join(''));
export async function xlsxToLines(buffer){
 const read=await unzip(new Uint8Array(buffer));
 const shared=[...(await read('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>texts(m[1]));
 const sheet=await read('xl/worksheets/sheet1.xml');
 if(!sheet)throw new Error('Lembar pertama tidak ditemukan');
 const table=[...sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map(([,body=''])=>{
  const row=[];
  for(const [,attrs,inner=''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const ref=attrs.match(/r="([A-Z]+)/)?.[1],type=attrs.match(/t="(\w+)"/)?.[1],raw=inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
   const col=ref?[...ref].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1:row.length;
   row[col]=type==='s'?shared[Number(raw)]??'':type==='inlineStr'?texts(inner):raw===undefined?'':type==='str'?decode(raw):Number(raw);
  }
  return Array.from(row,v=>v??'');
 });
 return fromTable(table);
}
