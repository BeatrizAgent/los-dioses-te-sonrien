import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  function goldBuyWithScopedConfirm('),source.indexOf('  function goldTickImpl('));
function fixture(message){let saved='',clicks=0,answer;const original=()=>{throw Error('dialogo nativo')},page={confirm:original},state={goldTx:{offerId:'123',item:{owner:'Aliado'}}};const context={window:{wrappedJSObject:page,confirm:()=>false},browser:{runtime:{id:'test'}},exportFunction:fn=>fn,KEY:'k',state,Date,JSON,localStorage:{getItem:()=>saved},save(){saved=JSON.stringify(state)}};const run=vm.runInNewContext(code+'\ngoldBuyWithScopedConfirm',context);const button={click(){clicks++;answer=page.confirm(message)}};return {state,page,original,run:()=>run(state.goldTx,button,500000,true),get clicks(){return clicks},get answer(){return answer}};}
test('acepta una vez el aviso conocido en el contexto de página y restaura confirm',()=>{const f=fixture('Este objeto está vinculado al alma\n\n¿Realmente quieres comprar este objeto?');assert.equal(f.run().ok,true);assert.equal(f.answer,true);assert.equal(f.state.goldTx.confirmed,true);assert.equal(f.clicks,1);assert.equal(f.page.confirm,f.original)});
test('rechaza avisos distintos y restaura confirm',()=>{const f=fixture('¿Comprar con rubíes?');assert.equal(f.run().ok,false);assert.equal(f.answer,false);assert.equal(f.state.goldTx.rejected,true);assert.equal(f.page.confirm,f.original)});
test('sin puente de Firefox no pulsa comprar',()=>{const f=fixture('x');f.page.confirm=null;const r=f.run();assert.equal(r.ok,false);assert.equal(f.clicks,0);assert.equal(r.uncertain,false)});
test('no pulsa comprar si no se guardó la intención',()=>{
 let clicks=0;const page={confirm:()=>false},state={goldTx:{offerId:'123',item:{owner:'Aliado'}}};const context={window:{wrappedJSObject:page},browser:{runtime:{id:'test'}},exportFunction:fn=>fn,KEY:'k',state,Date,JSON,localStorage:{getItem:()=>null},save(){}};
 const run=vm.runInNewContext(code+'\ngoldBuyWithScopedConfirm',context),r=run(state.goldTx,{click(){clicks++}},500000,true);assert.equal(r.ok,false);assert.equal(r.uncertain,false);assert.equal(clicks,0);
});
test('una excepción tras pulsar deja resultado incierto y no repite',()=>{
 let clicks=0,saved='';const page={confirm:()=>false},state={goldTx:{offerId:'123',item:{owner:'Aliado'}}};const context={window:{wrappedJSObject:page},browser:{runtime:{id:'test'}},exportFunction:fn=>fn,KEY:'k',state,Date,JSON,localStorage:{getItem:()=>saved},save(){saved=JSON.stringify(state)}};
 const run=vm.runInNewContext(code+'\ngoldBuyWithScopedConfirm',context),r=run(state.goldTx,{click(){clicks++;throw Error('interrupción')}},500000,true);assert.equal(r.ok,false);assert.equal(r.uncertain,true);assert.equal(clicks,1);
});
test('extensión Chrome compra oferta sin aviso de vinculación al alma sin puente wrappedJSObject',()=>{
 let clicks=0,saved='';const state={goldTx:{offerId:'456',item:{owner:null}}};
 const context={window:{},chrome:{runtime:{id:'ext-id'}},KEY:'k',state,Date,JSON,localStorage:{getItem:()=>saved},save(){saved=JSON.stringify(state)}};
 const run=vm.runInNewContext(code+'\ngoldBuyWithScopedConfirm',context);
 const r=run(state.goldTx,{click(){clicks++}},500000,null);
 assert.equal(r.ok,true);assert.equal(clicks,1);assert.equal(state.goldTx.stage,'buy');assert.equal(state.goldTx.confirmed,true);
});
test('extensión Chrome usa puente background scripting cuando existe aviso de vinculación al alma',()=>{
 let saved='',sent=null,paused='';const state={goldTx:{offerId:'789',item:{owner:'PRINCESA_LIA'}}};
 const context={window:{},chrome:{runtime:{id:'ext-id',sendMessage(msg,cb){sent={msg,cb};}}},KEY:'k',state,Date,JSON,localStorage:{getItem:()=>saved},save(){saved=JSON.stringify(state)},goldPause(m){paused=m;}};
 const run=vm.runInNewContext(code+'\ngoldBuyWithScopedConfirm',context);
 const r=run(state.goldTx,{click(){}},500000,'Este objeto está vinculado al alma');
 assert.equal(r.ok,true);assert.equal(r.pending,true);assert.equal(state.goldTx.stage,'buy');assert.equal(state.goldTx.chromeBridge,true);
 assert.equal(sent.msg.type,'guildGoldConfirmBuy');assert.equal(sent.msg.offerId,'789');assert.equal(sent.msg.storageKey,'k');
 sent.cb({ok:true,confirmed:true});
 assert.equal(state.goldTx.confirmed,true);assert.equal(paused,'');
});
