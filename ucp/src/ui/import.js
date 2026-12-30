// Tombol "Ambil dari file" untuk Kerja Cepat dan Studio. Foto hanya ditampilkan sebagai acuan.
import {textToLines,xlsxToLines} from '../domain/import.js';
const PROMPT='Baca daftar potongan pada gambar. Balas HANYA JSON: {"satuan":"mm","parts":[{"nama":"","panjang":0,"lebar":null,"jumlah":1,"material":""}]}. lebar null untuk batang. Jangan menebak angka yang tidak terbaca; isi null.';
const make=(tag,props={})=>Object.assign(document.createElement(tag),props);

export function attachImport(area){
 const box=make('div',{className:'import-box'}),photos=make('div',{className:'import-photos'}),note=make('p',{className:'quick-hint'});
 note.setAttribute('role','status');
 const pick=make('input',{type:'file',multiple:true,accept:'.json,.csv,.tsv,.txt,.xlsx,image/*'});
 const label=make('label',{textContent:'Ambil dari file (JSON, Excel, CSV, teks, atau foto)'});label.append(pick);
 const copy=make('button',{type:'button',className:'button button-outline',textContent:'Salin perintah AI untuk foto',hidden:true});
 box.append(label,photos,copy,note);area.closest('label').before(box);
 const add=lines=>{area.value=[area.value.trim(),...lines].filter(Boolean).join('\n');area.dispatchEvent(new Event('input',{bubbles:true}));};
 pick.onchange=async()=>{
  const messages=[];
  for(const file of pick.files){
   try{
    if(file.type.startsWith('image/')){
     const img=make('img',{src:URL.createObjectURL(file),alt:file.name});img.onclick=()=>img.classList.toggle('zoom');
     photos.append(img);copy.hidden=false;
     messages.push(`${file.name}: foto tidak dibaca otomatis. Ketik sambil melihat foto, atau tempel JSON dari AI.`);continue;
    }
    if(file.size>5e6)throw new Error('lebih dari 5 MB');
    const lines=/\.xlsx$/i.test(file.name)?await xlsxToLines(await file.arrayBuffer()):textToLines(await file.text());
    add(lines);messages.push(`${file.name}: ${lines.length} baris ditambahkan, periksa dulu.`);
   }catch(err){messages.push(`${file.name}: ${err.message}`);}
  }
  note.textContent=messages.join(' ');pick.value='';
 };
 copy.onclick=()=>navigator.clipboard.writeText(PROMPT).then(()=>note.textContent='Disalin. Kirim bersama foto ke AI, lalu tempel hasilnya di daftar.',()=>note.textContent=PROMPT);
 area.addEventListener('paste',e=>{
  const text=e.clipboardData?.getData('text')??'';
  if(!/^\s*(```\w*\s*)?[[{]/.test(text))return;
  e.preventDefault();
  try{const lines=textToLines(text);add(lines);note.textContent=`${lines.length} baris dari JSON.`;}catch(err){note.textContent=err.message;}
 });
}
