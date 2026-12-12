import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../src/bot/20-healing.js',import.meta.url),'utf8');
const code=src.slice(src.indexOf('  function foodMarketOffers('),src.indexOf('  // Una sola operación de oro'));
function setup() {
 let clicks=0; const state={foodBuyNeeded:true}; const food={name:'Pan',amount:1000,level:1,item:{getAttribute:k=>({'data-hash':'foodhash','data-basis':'7-1','data-item-id':'123'}[k]??null)}};
 const c={state,Date,Number,String,URL,mod:'guildMarket',goldPageOpenedAt:0,goldBalance:()=>2000000,goldNav:()=>true,save:()=>{},log:()=>{},validItemHash:()=>true,window:{confirm:()=>false},foodMarketOffers:()=>[],location:{origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php'},accountName:'Cassius',visible:x=>!!x};
 vm.createContext(c);vm.runInContext(code,c);
 c.foodMarketOffers=()=>[{price:1500000,food,seller:'Aliado',notice:null,button:{click(){clicks++;}}}];
 return {c,state,get clicks(){return clicks}};
}
test('sin acceso al mercado de alianza busca comida en Bienes generales',()=>{
 const x=setup();x.c.mod='overview';x.c.BUILD_CONFIG={modules:{healing:true}};x.c.goldNav=()=>false;
 assert.equal(x.c.foodMarketTick(),false);assert.equal(x.state.foodBuyNeeded,false);assert.equal(x.state.npcFoodNeeded,true);assert.ok(x.state.foodBuyRetryAt>Date.now());
});
test('si la ruta de alianza devuelve otra página no entra en bucle',()=>{
 const x=setup();x.c.mod='overview';x.c.BUILD_CONFIG={modules:{healing:true}};x.state.foodMarketEntryAt=Date.now()-6000;
 x.c.goldNav=()=>{throw Error('no debe volver a navegar');};assert.equal(x.c.foodMarketTick(),false);assert.equal(x.state.npcFoodNeeded,true);
});
test('sin Templum visible no navega por una dirección de alianza inventada',()=>{
 const x=setup();x.c.mod='overview';x.c.ownerActive=true;x.state.running=true;x.c.captcha=()=>false;x.c.verified=()=>true;
 x.c.document={querySelectorAll:()=>[]};x.c.location.assign=()=>{throw Error('navegación no permitida');};
 assert.equal(x.c.templePrayTick(),false);assert.ok(x.state.templePrayRetryAt>Date.now());
});
test('compra a NPC sin confirmar permanece pendiente y no se repite',()=>{
 const x=setup();x.c.mod='overview';x.c.ownerActive=true;x.state.running=true;x.c.captcha=()=>false;x.c.verified=()=>true;
 x.c.document={querySelector:()=>null};x.state.npcFoodTx={hash:'h',basis:'7-1',price:10,beforeGold:100,beforeCount:0,at:Date.now()-13000};
 assert.equal(x.c.npcFoodTick(),false);assert.ok(x.state.npcFoodTx.unknownAt);assert.equal(x.c.npcFoodTick(),false);assert.ok(x.state.npcFoodTx);
});
test('comprueba paquetes antes de comprar alimento asequible',()=>{const x=setup();assert.equal(x.c.foodMarketTick(),true);assert.equal(x.clicks,0);assert.equal(x.state.foodBuyTx.price,1500000);assert.equal(x.state.foodBuyTx.stage,'baseline');});
test('compra incierta no se repite ni se confirma por saldo',()=>{const x=setup();x.state.foodBuyTx={stage:'buy',price:1500000,balanceBefore:3500000,confirmed:true,name:'Pan'};for(let i=0;i<3;i++)assert.equal(x.c.foodMarketTick(),false);assert.equal(x.clicks,0);assert.equal(x.state.foodBuyTx.stage,'buy');});
test('solo una oferta igual con referencia previa inicia compra una vez',()=>{const x=setup();x.state.foodBuyTx={stage:'readyBuy',price:1500000,seller:'Aliado',name:'Pan',amount:1000,level:1,basis:'7-1',offerHash:'foodhash',offerId:'123',baselineEmpty:true};assert.equal(x.c.foodMarketTick(),true);assert.equal(x.clicks,1);assert.equal(x.state.foodBuyTx.stage,'buy');assert.equal(x.c.foodMarketTick(),true);assert.equal(x.clicks,1);});
test('referencia sin coincidencias seguida de paquete único confirma alimento',()=>{const x=setup();const now=Date.now();const tx=x.state.foodBuyTx={stage:'baseline',name:'Pan',amount:1000,level:1,basis:'7-1',soul:null,at:now,loadedAt:now-6000,scan:{pages:[],matches:0,fingerprints:{}}};x.c.mod='packages';x.c.params=new URLSearchParams('f=7&fq=-1&qry=Pan');let items=[];x.c.document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>items}:null};x.c.healingFood=e=>e.food;assert.equal(x.c.foodMarketTick(),true);assert.equal(tx.stage,'readyBuy');assert.equal(tx.baselineEmpty,true);tx.stage='verify';tx.loadedAt=now-6000;tx.scan={pages:[],matches:0,fingerprints:{}};items=[{food:{name:'Pan',amount:1000,level:1},getAttribute:k=>({'data-hash':'new','data-basis':'7-1'}[k]??null),closest:()=>({textContent:'Mercado'})}];assert.equal(x.c.foodMarketTick(),true);assert.equal(x.state.foodBuyTx,null);assert.equal(x.state.packageFoodTrip,true);});
test('paquete incierto conserva compra y programa nueva comprobación sin repetir',()=>{const x=setup();const now=Date.now();const tx=x.state.foodBuyTx={stage:'verify',name:'Pan',amount:1000,level:1,basis:'7-1',at:now,loadedAt:now-6000,scan:{pages:[],matches:0,fingerprints:{}}};x.c.mod='packages';x.c.params=new URLSearchParams('f=7&fq=-1&qry=Pan');x.c.document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[]}:null};assert.equal(x.c.foodMarketTick(),false);assert.equal(tx.stage,'verify');assert.ok(tx.retryAt>now);assert.equal(tx.scan,undefined);assert.equal(x.c.foodMarketTick(),false);assert.equal(x.clicks,0);});
test('si alimento ya existe en paquetes intenta recogerlo sin comprar',()=>{const x=setup();const now=Date.now();x.state.foodBuyTx={stage:'baseline',name:'Pan',amount:1000,level:1,basis:'7-1',soul:null,at:now,loadedAt:now-6000,scan:{pages:[],matches:0,fingerprints:{}}};x.c.mod='packages';x.c.params=new URLSearchParams('f=7&fq=-1&qry=Pan');const el={food:{name:'Pan',amount:1000,level:1},getAttribute:k=>({'data-hash':'old','data-basis':'7-1'}[k]??null),closest:()=>({textContent:'Mercado'})};x.c.document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[el]}:null};x.c.healingFood=e=>e.food;assert.equal(x.c.foodMarketTick(),true);assert.equal(x.state.foodBuyTx,null);assert.equal(x.state.packageFoodTrip,true);assert.equal(x.clicks,0);});
test('no compra alimento si hay operación de oro pendiente',()=>{const x=setup();x.state.goldTx={stage:'buy'};assert.equal(x.c.foodMarketTick(),false);assert.equal(x.clicks,0);});
test('no compra si no puede pagarlo',()=>{const x=setup();x.c.goldBalance=()=>100;assert.equal(x.c.foodMarketTick(),false);assert.equal(x.clicks,0);});
test('solo admite ofertas de alimentos compatibles, excluye las propias y ordena por precio',()=>{
 const x=setup(); const make=(seller,price,isFood,level=1)=>{const button={value:'Comprar',disabled:false,outerHTML:'',form:{method:'post',getAttribute:k=>k==='action'?'/game/index.php?mod=guildMarket':null}};return {cells:[{querySelector:()=>isFood?{level}:null},{textContent:seller},{textContent:String(price)},{textContent:'24 h'},{textContent:String(level)}],textContent:'',querySelector:()=>button};};
 const rows=[make('Aliado',900000,true),make('Aliado',300000,true,17),make('Cassius',1,true),make('Aliado',2,false),make('Aliado',3,true,101)];
 x.c.document={querySelector:()=>({textContent:'96'}),querySelectorAll:()=>rows};x.c.parseGold=Number;x.c.healingFood=el=>el?{name:'Pan',amount:100,level:el.level}:null;
 vm.runInContext(code,x.c);const offers=x.c.foodMarketOffers();assert.deepEqual(Array.from(offers,o=>o.price),[300000,900000]);
});

test('apoyo compra alimento aunque ya existan paquetes iguales y verifica incremento',()=>{
 const x=setup(),now=Date.now(),tx=x.state.foodBuyTx={support:true,offerPage:1,stage:'baseline',name:'Pan',amount:1000,level:1,basis:'7-1',soul:null,at:now,loadedAt:now-6000,scan:{pages:[],matches:0,fingerprints:{}}};
 x.c.mod='packages';x.c.params=new URLSearchParams('f=7&fq=-1&qry=Pan');let items=[{food:{name:'Pan',amount:1000,level:1},getAttribute:k=>({'data-hash':'old','data-basis':'7-1'}[k]??null),closest:()=>({textContent:'Mercado'})}];x.c.document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>items}:null};x.c.healingFood=e=>e.food;
 assert.equal(x.c.foodMarketTick(),true);assert.equal(tx.stage,'readyBuy');assert.equal(tx.baselineCount,1);assert.equal(tx.baselineComplete,true);
 tx.stage='verify';tx.loadedAt=now-6000;tx.scan={pages:[],matches:0,fingerprints:{}};items.push({food:{name:'Pan',amount:1000,level:1},getAttribute:k=>({'data-hash':'new','data-basis':'7-1'}[k]??null),closest:()=>({textContent:'Mercado'})});
 assert.equal(x.c.foodMarketTick(),true);assert.equal(x.state.foodBuyTx,null);assert.equal(x.state.foodSupportNeeded,true);assert.equal(x.state.packageFoodTrip,undefined);
});
test('apoyo sin incremento no repite compra',()=>{
 const x=setup(),now=Date.now(),tx=x.state.foodBuyTx={support:true,stage:'verify',baselineCount:1,name:'Pan',amount:1000,level:1,basis:'7-1',at:now,loadedAt:now-6000,scan:{pages:[],matches:0,fingerprints:{}}};
 x.c.mod='packages';x.c.params=new URLSearchParams('f=7&fq=-1&qry=Pan');x.c.document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[]}:null};assert.equal(x.c.foodMarketTick(),false);assert.equal(tx.stage,'verify');assert.equal(x.clicks,0);
});
test('apoyo continúa hasta agotar todas las páginas de mercado',()=>{
 const x=setup();x.state.foodBuyNeeded=false;x.state.foodSupportNeeded=true;x.c.foodMarketOffers=()=>[];x.c.params=new URLSearchParams('mod=guildMarket&p=1');x.c.document={body:{innerText:'Página 1 / 2'}};let page=0;x.c.foodMarketGoPage=n=>{page=n;return true;};assert.equal(x.c.foodMarketTick(),true);assert.equal(page,2);assert.equal(x.state.goldSupportSweepDone,undefined);
 x.c.params=new URLSearchParams('mod=guildMarket&p=2');x.c.document.body.innerText='Página 2 / 2';assert.equal(x.c.foodMarketTick(),false);assert.equal(x.state.goldSupportSweepDone,true);assert.equal(x.state.foodSupportNeeded,false);
});

test('apoyo acepta precio alto si hay saldo y conserva identidad de página',()=>{
 const x=setup();x.state.foodBuyNeeded=false;x.state.foodSupportNeeded=true;x.c.params=new URLSearchParams('mod=guildMarket&p=2');assert.equal(x.c.foodMarketTick(),true);assert.equal(x.clicks,0);assert.equal(x.state.foodBuyTx.price,1500000);assert.equal(x.state.foodBuyTx.offerPage,2);assert.equal(x.state.foodBuyTx.support,true);assert.equal(x.state.foodBuyTx.stage,'readyBuy');
});
test('apoyo continúa sin recorrer paquetes tras comprobar saldo y desaparición',()=>{const x=setup();x.c.params=new URLSearchParams('mod=guildMarket&p=1');x.c.foodMarketOffers=()=>[];x.c.goldBalance=()=>500000;x.state.foodBuyTx={support:true,offerPage:1,stage:'buy',offerId:'123',offerHash:'foodhash',price:1500000,balanceBefore:2000000,confirmed:true,at:Date.now()-6000};assert.equal(x.c.foodMarketTick(),true);assert.equal(x.state.foodBuyTx,null);assert.equal(x.state.foodSupportNeeded,true);assert.equal(x.clicks,0);});
test('tercera compra confirmada termina apoyo y permite revisar oro',()=>{const x=setup();x.c.params=new URLSearchParams('mod=guildMarket&p=1');x.c.foodMarketOffers=()=>[];x.c.goldBalance=()=>500000;x.state.foodSupportCount=2;x.state.foodBuyTx={support:true,offerPage:1,stage:'buy',offerId:'123',offerHash:'foodhash',price:1500000,balanceBefore:2000000,confirmed:true,at:Date.now()-6000};assert.equal(x.c.foodMarketTick(),true);assert.equal(x.state.foodSupportCount,3);assert.equal(x.state.foodSupportNeeded,false);assert.equal(x.state.goldSupportSweepDone,true);assert.equal(x.state.foodBuyTx,null);});
test('compra incierta no incrementa el contador de apoyo',()=>{const x=setup();x.c.params=new URLSearchParams('mod=guildMarket&p=1');x.c.foodMarketOffers=()=>[];x.c.goldBalance=()=>2000000;x.state.foodSupportCount=2;x.state.foodBuyTx={support:true,offerPage:1,stage:'buy',offerId:'123',price:1500000,balanceBefore:2000000,confirmed:true,at:Date.now()-6000};assert.equal(x.c.foodMarketTick(),false);assert.equal(x.state.foodSupportCount,2);assert.ok(x.state.foodBuyTx);});
test('apoyo mantiene pendiente la compra si el saldo no confirma',()=>{const x=setup();x.c.params=new URLSearchParams('mod=guildMarket&p=1');x.c.foodMarketOffers=()=>[];x.state.foodBuyTx={support:true,offerPage:1,stage:'buy',offerId:'123',price:1500000,balanceBefore:2000000,confirmed:true,at:Date.now()-6000};assert.equal(x.c.foodMarketTick(),false);assert.equal(x.state.foodBuyTx.stage,'buy');assert.equal(x.clicks,0);});
test('compra de apoyo sin saldo no intenta pagar',()=>{const x=setup();x.state.foodBuyNeeded=false;x.state.foodSupportNeeded=true;x.c.goldBalance=()=>100;x.c.params=new URLSearchParams('mod=guildMarket&p=1');x.c.document={body:{innerText:'Página 1 / 1'}};assert.equal(x.c.foodMarketTick(),false);assert.equal(x.clicks,0);assert.equal(x.state.foodBuyTx,undefined);});

test('compra incierta antigua se archiva y excluye oferta sin atribuir éxito',()=>{const x=setup();x.state.foodBuyTx={support:true,stage:'buy',offerId:'123',offerHash:'foodhash',at:Date.now()-61000};assert.equal(x.c.foodMarketTick(),false);assert.equal(x.state.foodBuyTx,null);assert.equal(x.state.foodUnknownOffers[0].id,'123');assert.equal(x.state.foodSupportCount,undefined);});


test('revisa dos páginas de alimento sin repetir navegación',()=>{
 const x=setup(),now=Date.now();const tx=x.state.foodBuyTx={stage:'baseline',name:'Pan',amount:1000,level:1,basis:'7-1',at:now,loadedAt:now-6000,scan:{pages:[],matches:0,fingerprints:{}}};
 x.c.mod='packages';x.c.params=new URLSearchParams('mod=packages&f=7&fq=-1&qry=Pan');let visits=0;
 x.c.location.href='https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages&f=7&fq=-1&qry=Pan';x.c.location.assign=()=>visits++;
 let next=true;x.c.document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[]}:s==='.paging_right_step'&&next?{}:null};
 assert.equal(x.c.foodMarketTick(),true);assert.equal(visits,1);tx.loadedAt=now-6000;assert.equal(x.c.foodMarketTick(),true);assert.equal(visits,1);
 x.c.params=new URLSearchParams('mod=packages&f=7&fq=-1&qry=Pan&page=2');x.c.location.href+='&page=2';tx.loadedAt=now-6000;next=false;
 assert.equal(x.c.foodMarketTick(),true);assert.equal(tx.stage,'readyBuy');assert.equal(tx.baselineEmpty,true);
});
test('alimento sin compra espera hasta que termine oro pendiente',()=>{
 const x=setup();x.state.goldTx={stage:'packages'};x.state.foodBuyTx={stage:'baseline',at:Date.now()};assert.equal(x.c.foodMarketTick(),false);assert.equal(x.clicks,0);
});

test('alimento reciente evita recorrer páginas antiguas antes de recoger',()=>{const x=setup(),now=Date.now();x.state.foodBuyTx={stage:'baseline',name:'Pan',amount:1000,level:1,basis:'7-1',soul:null,at:now,loadedAt:now-6000,scan:{pages:[],matches:0,fingerprints:{}}};x.c.mod='packages';x.c.params=new URLSearchParams('f=7&fq=-1&qry=Pan');const el={food:{name:'Pan',amount:1000,level:1},getAttribute:k=>({'data-hash':'recent','data-basis':'7-1'}[k]??null),closest:()=>({textContent:'Mercado'})};x.c.document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[el]}:s==='.paging_right_step'?{}:null};x.c.healingFood=e=>e.food;assert.equal(x.c.foodMarketTick(),true);assert.equal(x.state.foodBuyTx,null);assert.equal(x.state.packageFoodTrip,true);assert.equal(x.clicks,0);});
