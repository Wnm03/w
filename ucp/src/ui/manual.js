// Editor geser: seret potongan (sentuh atau mouse), putar, pindah lembar, urungkan.
import {fits,snap,finalize,kerfOf,stockOf} from '../domain/manual.js';
const NS='http://www.w3.org/2000/svg';
const node=(tag,attrs={},text='')=>{const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text)e.textContent=text;return e;};
const make=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const button=(text,fn)=>{const b=make('button',text,'button button-outline');b.type='button';b.onclick=fn;return b;};
const u=v=>v/1000;

export function openEditor(target,original,{template,limit,canRotate,onSave}){
 let result=structuredClone(original),selected=null;const history=[];
 const root=make('div','','manual'),note=make('p','Seret potongan. Ketuk untuk memilih, lalu Putar.','quick-hint'),board=make('div','','manual-board'),bar=make('div','','optimizer-actions');
 note.setAttribute('role','status');
 const say=t=>note.textContent=t;
 const remember=()=>history.push(structuredClone(result.sheets));
 function draw(){
  board.replaceChildren(...result.sheets.map((sheet,n)=>{
   const {width:W,height:H}=stockOf(result,sheet),svg=node('svg',{viewBox:`0 0 ${u(W)} ${u(H)}`,'data-sheet':n});
   svg.append(node('rect',{width:u(W),height:u(H),class:'cut-stock'}));
   sheet.placements.forEach((p,i)=>{
    const on=selected?.sheet===n&&selected.i===i,g=node('g',{'data-i':i,class:on?'piece on':'piece'});
    g.append(node('rect',{x:u(p.x),y:u(p.y),width:u(p.width),height:u(p.height),class:'cut-part'}),
     ...[p.name,`${u(p.width)}×${u(p.height)}`].map((t,line)=>node('text',{x:u(p.x+p.width/2),y:u(p.y+p.height/2)+line*u(W)/15,'font-size':u(W)/18,'text-anchor':'middle'},t)));
    svg.append(g);
   });
   const box=make('figure');box.append(make('figcaption',`Lembar ${n+1}`),svg);return box;
  }));
 }
 // Koordinat layar ke µm lembar.
 const point=(svg,e)=>{const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return {x:Math.round(q.x*1000),y:Math.round(q.y*1000)};};
 let drag=null;
 // touch-action tidak berlaku pada anak SVG: cegah gulir hanya bila sentuhan dimulai di potongan.
 board.addEventListener('touchstart',e=>{if(e.target.closest('.piece'))e.preventDefault();},{passive:false});
 board.addEventListener('pointerdown',e=>{
  const g=e.target.closest('.piece');if(!g||drag)return;
  const svg=g.closest('svg'),top=svg.getScreenCTM().f,sheet=Number(svg.dataset.sheet),i=Number(g.dataset.i),p=result.sheets[sheet].placements[i],at=point(svg,e);
  drag={g,svg,sheet,i,dx:at.x-p.x,dy:at.y-p.y,sx:e.clientX,sy:e.clientY,top,moved:false};
  board.setPointerCapture(e.pointerId);e.preventDefault();
 });
 board.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6)drag.moved=true;
  if(drag.moved&&(e.clientY<60||e.clientY>innerHeight-60))scrollBy(0,e.clientY<60?-12:12);
  const k=drag.svg.getScreenCTM().a;if(drag.moved)drag.g.setAttribute('transform',`translate(${(e.clientX-drag.sx)/k} ${(e.clientY-drag.sy+drag.top-drag.svg.getScreenCTM().f)/k})`);
 });
 board.addEventListener('pointercancel',()=>{drag=null;draw();});
 board.addEventListener('pointerup',e=>{
  if(!drag)return;const d=drag;drag=null;
  if(!d.moved){selected={sheet:d.sheet,i:d.i};draw();say(`Dipilih: ${result.sheets[d.sheet].placements[d.i].name}`);return;}
  const svg=document.elementsFromPoint(e.clientX,e.clientY).map(x=>x.closest?.('svg[data-sheet]')).find(x=>x&&board.contains(x));
  if(!svg){draw();say('Jatuhkan di dalam lembar.');return;}
  const to=Number(svg.dataset.sheet),dest=result.sheets[to],p=result.sheets[d.sheet].placements[d.i],at=point(svg,e);
  const others=dest.placements.filter(x=>x!==p),stock=stockOf(result,dest);
  const next=snap({...p,x:at.x-d.dx,y:at.y-d.dy},others,stock,kerfOf(result,dest),stock.width*.04);
  if(!next){draw();say('Tidak muat di situ (bertumpuk, melewati tepi, atau kurang jarak kerf).');return;}
  remember();result.sheets[d.sheet].placements.splice(d.i,1);dest.placements.push(next);
  selected={sheet:to,i:dest.placements.length-1};draw();say(`${p.name} dipindah.`);
 });
 function rotate(){
  const sheet=result.sheets[selected?.sheet],p=sheet?.placements[selected.i];
  if(!p)return say('Ketuk satu potongan dulu.');
  if(!canRotate(p))return say(`${p.name} tidak boleh diputar (ikut serat).`);
  const others=sheet.placements.filter(x=>x!==p),stock=stockOf(result,sheet),kerf=kerfOf(result,sheet);
  const turned={...p,width:p.height,height:p.width,rotated:!p.rotated};
  const next=fits(turned,others,stock,kerf)?turned:snap(turned,others,stock,kerf,stock.width*.15);
  if(!next)return say('Tidak ada ruang untuk memutar di situ. Geser dulu ke tempat kosong.');
  remember();sheet.placements[selected.i]=next;draw();say(`${p.name} diputar.`);
 }
 bar.append(button('Putar',rotate),
  button('＋ Lembar',()=>{
   if(!template||result.sheets.filter(s=>s.stockId===template.stockId).length>=limit)return say('Tidak ada ukuran stok untuk lembar tambahan.');
   remember();result.sheets.push({...template,placements:[]});draw();say('Lembar kosong ditambahkan.');}),
  button('Urungkan',()=>{if(!history.length)return say('Belum ada perubahan.');result.sheets=history.pop();selected=null;draw();say('Diurungkan.');}),
  button('Batal',()=>target.replaceChildren()),
  button('Simpan susunan',async()=>{
   const done=finalize(result);
   if(!done.straight&&!confirm('Susunan ini tidak bisa dipotong lurus tembus (gergaji panel), dan sisa potongnya tidak dicatat. Tetap simpan?'))return;
   try{await onSave(done.result);}catch(err){say(err.message);}
  }));
 root.append(note,bar,board);target.replaceChildren(root);draw();
}
