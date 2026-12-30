import {cutOf} from '../domain/cutting-profile.js';
import {edgeText} from '../domain/edging.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mm=um=>new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(um/1000);
const size=(w,h)=>`${mm(w)} × ${mm(h)} mm`;
const MAX_SHEETS=50;
// Sisa batang sama dengan stok: potongan terakhir juga memakan satu kerf.
export const barLeft=(L,used,trim=0,kerf=0)=>Math.max(0,L-trim-used-kerf);
// Label L diletakkan di persegi terbesarnya, bukan di sudut yang terpotong.
const main=p=>p.rects?p.rects.reduce((a,b)=>b[2]*b[3]>a[2]*a[3]?b:a):[p.x,p.y,p.width,p.height],cx=p=>main(p)[0]+main(p)[2]/2,cy=p=>main(p)[1]+main(p)[3]/2;

// Gambar berskala per lembar. Area berwarna latar = sisa (termasuk kerf dan trim).
export function layoutHtml({sheets=[],unplaced=[],stock},max=MAX_SHEETS){
 // Koordinat SVG dalam mm: browser membatasi font-size, jadi angka µm tidak bisa dipakai.
 const u=v=>v/1000;
 const drawn=sheets.slice(0,max).map((sheet,n)=>{
  const {width:W,height:full}=sheet.stock||stock,H=sheet.usedUm||full,font=Math.min(W,H)/18000;
  const used=sheet.placements.reduce((t,p)=>t+(p.area??p.width*p.height),0);
  const rects=sheet.placements.map((p,i)=>`<g><title>${i+1}. ${esc(p.name)}</title>${p.points?`<polygon class="cut-part" points="${p.points.map(q=>q.map(u)).join(' ')}"/>`:p.circle?`<circle class="cut-part" cx="${u(cx(p))}" cy="${u(cy(p))}" r="${u(p.width/2)}"/>`:`<rect class="cut-part" x="${u(p.x)}" y="${u(p.y)}" width="${u(p.width)}" height="${u(p.height)}"/>`}${u(Math.min(p.width,p.height))>=font*1.2?`<text class="cut-no" x="${u(cx(p))}" y="${u(cy(p))}" font-size="${font}">${i+1}</text>`:''}${!p.rects&&!p.points&&u(p.height)>=font*4.5&&u(p.width)>=font*Math.max(3,Math.min(p.name.length,16)*.4)?`<text class="cut-no" x="${u(cx(p))}" y="${u(cy(p))-font}" font-size="${font*.6}">${esc(p.name.length>16?p.name.slice(0,15)+'…':p.name)}</text>`:''}${!(p.rects&&!p.rects[0][2])&&u(p.width)>=font*4&&u(p.height)>=font*3?`<text class="cut-no" x="${u(cx(p))}" y="${u(cy(p))+font}" font-size="${font*.6}">${p.circle?`Ø ${mm(p.width)}`:`${mm(p.width)} × ${mm(p.height)}`}</text>`:''}</g>`).join('');
  const list=sheet.placements.map(p=>`<li>${esc(p.name)}: ${p.circle?`Ø ${mm(p.width)} mm`:size(p.width,p.height)}${p.rotated?' (diputar)':''}${p.edge?` · edging ${edgeText(p.edge)}`:''}</li>`).join('');
  return `<figure class="cut-sheet"><figcaption>Lembar ${n+1}${sheet.stockName?' · '+esc(sheet.stockName):''}${sheet.thicknessUm?' · tebal '+mm(sheet.thicknessUm)+' mm':''}, ${sheet.usedUm?`terpakai ${mm(H)} dari ${mm(full)} mm panjang, `:''}${size(W,H)}, sisa ${Math.round(100-used/(W*H)*100)}%</figcaption><svg viewBox="0 0 ${u(W)} ${u(H)}" role="img" aria-label="Layout lembar ${n+1}"><rect class="cut-stock" width="${u(W)}" height="${u(H)}"/>${rects}</svg><ol>${list}</ol></figure>`;
 }).join('');
 const hidden=sheets.length>max?`<p>Hanya ${max} dari ${sheets.length} lembar yang digambar.</p>`:'';
 const missing=unplacedHtml(unplaced,u=>size(u.width,u.height));
 return missing+drawn+hidden;
}

function unplacedHtml(unplaced,dim){
 const groups=new Map();
 for(const u of unplaced){const k=`${esc(u.name)}: ${dim(u)} (${u.reason==='tebal'?`tidak ada stok tebal ${mm(u.thicknessUm)} mm`:u.reason==='stock'?'stok habis':'terlalu besar'})`;groups.set(k,(groups.get(k)||0)+1);}
 return groups.size?`<p><strong>Belum terpasang:</strong></p><ul>${[...groups].map(([k,n])=>`<li>${k}, ${n} pcs</li>`).join('')}</ul>`:'';
}

// Satu gambar berskala per batang; trim digambar di awal batang.
export function linearHtml({bars=[],unplaced=[],stock},max=MAX_SHEETS){
 const u=v=>v/1000;
 // Batang dengan susunan sama digambar sekali.
 const groups=[];bars.forEach((bar,i)=>{const key=JSON.stringify([bar.stockName,bar.thicknessUm,bar.stock,bar.items.map(p=>[p.name,p.lengthUm])]),last=groups.at(-1);if(max!==Infinity&&last&&last.key===key)last.to=i+1;else groups.push({key,bar,from:i+1,to:i+1});});
 const drawn=groups.slice(0,max).map(({bar,from,to})=>{
  const {trim,kerf}=cutOf(stock,bar);let x=trim;const L=bar.stock?.length??stock.length;
  const rects=bar.items.map((p,i)=>{if(i)x+=kerf;const at=x;x+=p.lengthUm;return `<rect class="cut-part" x="${u(at)}" y="0" width="${u(p.lengthUm)}" height="${u(L)/14}"><title>${i+1}. ${esc(p.name)}</title></rect>${u(p.lengthUm)>=u(L)/10?`<text class="cut-no" x="${u(at+p.lengthUm/2)}" y="${u(L)/22}" font-size="${u(L)/36}">${mm(p.lengthUm)}</text>`:u(p.lengthUm)>=u(L)/40?`<text class="cut-no" x="${u(at+p.lengthUm/2)}" y="${u(L)/22}" font-size="${u(L)/48}">${i+1}</text>`:''}`;}).join('');
  const list=bar.items.map(p=>`<li>${esc(p.name)}: ${mm(p.lengthUm)} mm</li>`).join('');
  return `<figure class="cut-sheet cut-bar"><figcaption>Batang ${from}${to>from?`–${to} (${to-from+1}×)`:''}${bar.stockName?' · '+esc(bar.stockName):''}${bar.thicknessUm?' · tebal '+mm(bar.thicknessUm)+' mm':''}, ${mm(L)} mm, sisa ${mm(barLeft(L,bar.usedUm,trim,kerf))} mm</figcaption><svg viewBox="0 0 ${u(L)} ${u(L)/14}" role="img" aria-label="Potongan batang ${from}"><rect class="cut-stock" width="${u(L)}" height="${u(L)/14}"/>${rects}</svg><ol>${list}</ol></figure>`;
 }).join('');
 const hidden=groups.length>max?`<p>Hanya ${max} dari ${groups.length} susunan yang digambar.</p>`:'';
 return unplacedHtml(unplaced,p=>`${mm(p.lengthUm)} mm`)+drawn+hidden;
}
