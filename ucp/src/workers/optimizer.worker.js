import {optimize1D} from '../engines/linear1d.js';
import {optimizePanel2D} from '../engines/panel2d.js';
import {optimizeMulti,purchaseNeeds} from '../engines/multi.js';
self.onmessage=(event)=>{const {requestId,engine,input}=event.data||{};try{if((input?.parts||[]).reduce((n,p)=>n+p.quantity,0)>5000)throw new Error('Maksimal 5.000 potong sekali hitung. Pecah per proyek atau material.');const result=engine.startsWith('buy-')?purchaseNeeds(engine.slice(4),input):input?.stocks?optimizeMulti(engine==='linear-1d'?'1d':'2d',input):engine==='linear-1d'?optimize1D(input):engine==='panel-2d'?optimizePanel2D(input):(()=>{throw new Error('Engine belum tersedia')})();self.postMessage({requestId,...result});}catch(error){self.postMessage({requestId,status:'ERROR',errors:[error.message]});}};
