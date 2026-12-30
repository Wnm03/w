// Opt-in: foto komponen servis selamat lewat ekspor lalu impor backup (UI asli). Data sintetis.
'use strict';
process.env.ROOT=require('path').join(__dirname,'..');
(async()=>{
const H=await require('./dana-proyek-browser/harness').start();const p=H.p;
const boot=async()=>{await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await p.waitForTimeout(1500);};
const IMG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
await p.evaluate((img)=>{D.vehicles=[{id:'va',name:'A'},{id:'vb',name:'B'}];D.servisLogs=['va','vb'].map((v,i)=>({id:'s'+i,vehicleId:v,date:'2026-12-0'+(i+1),item:'Oli',km:100,cost:1000,checklist:[{itemId:'oli',actionType:'ganti',photos:[img+'#'+v]}]}));save();},IMG);
await p.waitForTimeout(1500);
const read=()=>p.evaluate(()=>D.servisLogs.map((s)=>[s.vehicleId,((s.checklist||[])[0]||{}).photos]));
const before=JSON.stringify(await read());
const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>{exportData();})]);
const file=require('path').join(require('os').tmpdir(),'kw-foto.json');await dl.saveAs(file);
await p.evaluate(()=>{D.servisLogs=[];save();});await p.waitForTimeout(1500);
await p.evaluate(()=>{window.askConfirm=async()=>true;const i=document.createElement('input');i.type='file';i.id='_imp';i.onchange=importData;document.body.appendChild(i);});
await p.setInputFiles('#_imp',file);await p.waitForTimeout(5000);await boot();
const after=JSON.stringify(await read());
const ok=before===after&&before.includes('base64')&&!H.errs.length;
console.log(ok?'E2E FOTO PASS':'E2E FOTO FAIL',after.slice(0,300),H.errs.slice(0,3));
await H.close();process.exit(ok?0:1);
})().catch((e)=>{console.log(e.message.slice(0,500));process.exit(2);});
