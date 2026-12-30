// Unduh gambar potong yang sedang tampil sebagai PNG. Tombol: [data-png] di dalam area hasil.
const WIDTH=1200,PAD=30,LINE=28,MAX_H=12000;
const STYLE='.cut-stock{fill:#e3e5dd;stroke:#687268}.cut-part{fill:#b9d3bd;stroke:#2e4836}.cut-stock,.cut-part{vector-effect:non-scaling-stroke;stroke-width:1.5}.cut-no{fill:#1d2f22;text-anchor:middle;dominant-baseline:central;font-family:sans-serif}';
function wrap(ctx,text,max){
 const out=[];let line='';
 for(const word of String(text).split(/\s+/)){const next=line?`${line} ${word}`:word;if(line&&ctx.measureText(next).width>max){out.push(line);line=word;}else line=next;}
 return line?[...out,line]:out;
}
async function svgImage(svg){
 const [,,w,h]=svg.getAttribute('viewBox').split(' ').map(Number),scale=Math.min((WIDTH-2*PAD)/w,1600/h),copy=svg.cloneNode(true),style=document.createElementNS('http://www.w3.org/2000/svg','style');
 style.textContent=STYLE;copy.prepend(style);copy.setAttribute('width',w*scale);copy.setAttribute('height',h*scale);
 const img=new Image();img.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;await img.decode();
 return {img,w:w*scale,h:h*scale};
}
// Satu blok per lembar/batang: judul, gambar, lalu daftar potongan.
async function block(figure,measure){
 const title=figure.closest('[data-title]')?.dataset.title,max=WIDTH-2*PAD;
 measure.font='bold 22px sans-serif';const head=wrap(measure,[title,figure.querySelector('figcaption')?.textContent].filter(Boolean).join(' · '),max);
 measure.font='18px sans-serif';const list=[...figure.querySelectorAll('ol li')].flatMap((li,i)=>wrap(measure,`${i+1}. ${li.textContent}`,max));
 const picture=await svgImage(figure.querySelector('svg'));
 return {head,list,...picture,height:(head.length+list.length)*LINE+picture.h+40};
}
export async function exportImages(area,name='ucp-potong'){
 const figures=[...area.querySelectorAll('figure.cut-sheet')].filter(f=>!f.closest('.alt-box'));if(!figures.length)throw new Error('Tidak ada gambar untuk diunduh.');
 const canvas=document.createElement('canvas'),measure=canvas.getContext('2d'),pages=[[]];let used=0;
 for(const f of figures){const b=await block(f,measure);if(used&&used+b.height>MAX_H){pages.push([]);used=0;}pages.at(-1).push(b);used+=b.height;}
 for(const [n,page] of pages.entries()){
  canvas.width=WIDTH;canvas.height=Math.ceil(page.reduce((t,b)=>t+b.height,PAD));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.textBaseline='top';
  let y=PAD;const text=(lines,font,x=PAD)=>{ctx.font=font;ctx.fillStyle='#1d2f22';for(const l of lines){ctx.fillText(l,x,y);y+=LINE;}};
  for(const b of page){text(b.head,'bold 22px sans-serif');y+=8;ctx.drawImage(b.img,PAD,y,b.w,b.h);y+=b.h+8;text(b.list,'18px sans-serif');y+=24;}
  const blob=await new Promise(done=>canvas.toBlob(done,'image/png'));if(!blob)throw new Error('Gambar terlalu besar untuk perangkat ini.');
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${name}${pages.length>1?`-${n+1}`:''}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 }
 return pages.length;
}
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-png]');if(!b)return;
 b.disabled=true;
 try{await exportImages(b.closest('#optimization-result,#studio-result,#studio-multi-result,#quick-result'));}
 catch(err){document.dispatchEvent(new CustomEvent('ucp-note',{detail:`Unduh gambar gagal: ${err.message}`}));}
 finally{b.disabled=false;}
});
