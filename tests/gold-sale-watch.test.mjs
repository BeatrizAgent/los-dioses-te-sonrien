import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  function goldSaleCompare('),source.indexOf('  let goldSaleReadBusy='));
const compare=vm.runInNewContext(code+'\ngoldSaleCompare',{Set,Array});
const base={complete:true,observedAt:100,messages:[{id:'11',name:'Anillo',price:250000}],packages:[{id:'22',price:250000}]};
const watch={name:'Anillo',price:250000,baseline:base};
test('requiere mensaje y paquete nuevos después de la referencia completa',()=>{
 const snapshot={complete:true,observedAt:101,messages:[...base.messages,{id:'12',name:'Anillo',price:250000}],packages:[...base.packages,{id:'23',price:250000}]};
 const got=compare(watch,snapshot);assert.equal(got.saleMessageId,'12');assert.equal(got.payoutPackageId,'23');
 assert.equal(compare(watch,{...snapshot,observedAt:100}),null);assert.equal(compare(watch,{...snapshot,complete:false}),null);
 assert.equal(compare(watch,{...snapshot,packages:base.packages}),null);assert.equal(compare(watch,{...snapshot,messages:base.messages}),null);
});
test('no atribuye importes o nombres distintos ni coincidencias múltiples',()=>{
 const current={complete:true,observedAt:101,messages:[{id:'12',name:'Anillo',price:250000}],packages:[{id:'23',price:250000}]};
 assert.equal(compare(watch,{...current,messages:[{id:'12',name:'Otro',price:250000}]}),null);
 assert.equal(compare(watch,{...current,packages:[{id:'23',price:100000}]}),null);
 assert.equal(compare(watch,{...current,packages:[...current.packages,{id:'24',price:250000}]}),null);
 assert.equal(compare(watch,{...current,messages:[...current.messages,{id:'13',name:'Anillo',price:250000}]}),null);
});
test('el diario publica cambios del seguimiento sin duplicarlos',async()=>{
 const core=await readFile(new URL('../src/bot/10-core-and-missions.js',import.meta.url),'utf8');
 const capture=core.slice(core.indexOf('  function captureFlowJournal()'),core.indexOf('  const save ='));
 const state={goldSaleWatches:[{id:'gold-12-123',offerId:'12',name:'Anillo',basis:'6-3',price:250000,fee:10000,stage:'await_sale'}]};
 const ctx={state,Date,Math,JSON,Number,Object,String,Array,params:new URLSearchParams()};vm.createContext(ctx);vm.runInContext(capture,ctx);
 ctx.captureFlowJournal();ctx.captureFlowJournal();assert.equal(state.flowJournal.outbox.length,1);
 Object.assign(state.goldSaleWatches[0],{stage:'sale_and_payout_observed',saleMessageId:'42',payoutPackageId:'43'});ctx.captureFlowJournal();
 assert.equal(state.flowJournal.outbox.length,2);assert.equal(state.flowJournal.outbox[1].saleMessageId,'42');assert.equal(state.flowJournal.outbox[1].payoutPackageId,'43');
});
test('requiere coordinación exacta antes de compra y anuncio remotos',()=>{
 const part=source.slice(source.indexOf('  function goldBackendPermit('),source.indexOf('  let goldDiagnosticPhase='));
 const state={},ctx={state,BUILD_CONFIG:{remoteControl:true},Date,String,JSON,KEY:'k',localStorage:{getItem:()=>JSON.stringify({goldTx:state.goldTx})},save(){}};
 const permit=vm.runInNewContext(part+'\ngoldBackendPermit',ctx),tx={offerId:'123'};
 assert.equal(permit(tx,'buy'),false);assert.match(tx.flowId,/^gold-123-\d+$/);assert.equal(tx.backendRequest,'buy');
 tx.backendPermit='buy';assert.equal(permit(tx,'buy'),false);state.goldTx=tx;assert.equal(permit(tx,'buy'),true);assert.equal(permit(tx,'sell'),false);assert.equal(tx.backendRequest,'sell');
 tx.backendPermit='sell';assert.equal(permit(tx,'sell'),true);
 const standalone=vm.runInNewContext(part+'\ngoldBackendPermit',{state:{},BUILD_CONFIG:{remoteControl:false},Date,String,save(){}});assert.equal(standalone({},'buy'),true);
});
test('rechaza coordinación de otra oferta, etapa o referencia incompleta',()=>{
 const part=source.slice(source.indexOf('  function applyGoldBackendAuthorization('),source.indexOf('  let goldDiagnosticPhase='));
 const apply=vm.runInNewContext(part+'\napplyGoldBackendAuthorization',{String});
 const tx={flowId:'gold-123-12345',offerId:'123',price:250000,stage:'readyBuy',backendRequest:'buy',baselineEmpty:true,baselineTruncated:false},p={flowId:tx.flowId,offerId:'123',price:250000,phase:'buy'};
 assert.equal(apply(tx,{...p,offerId:'124'}),false);assert.equal(apply(tx,{...p,price:100000}),false);assert.equal(tx.backendPermit,undefined);
 assert.equal(apply({...tx,baselineTruncated:true},p),false);assert.equal(apply(tx,p),true);assert.equal(tx.backendPermit,'buy');
 const sale={...tx,stage:'drop',backendRequest:'sell',ownBefore:0,saleBaseline:{complete:true}};assert.equal(apply(sale,{...p,phase:'sell'}),true);assert.equal(apply({...sale,ownBefore:1},{...p,phase:'sell'}),false);
});
test('lectura completa pagina mensajes y paquetes sin guardar rutas',async()=>{
 const snapshotCode=source.slice(source.indexOf('  async function goldSaleSnapshot('),source.indexOf('  function goldSaleCompare('));
 const origin='https://s64-es.gladiatus.gameforge.com',location={origin,href:origin+'/game/index.php?mod=overview'};const seen=[];
 const root={querySelector:s=>({href:origin+'/game/index.php?mod='+(s==='#menue_messages'?'messages':'packages')})};
 function doc(mod,page){return {querySelector:s=>s==='#menue_packages'||s==='#menue_messages'||s===(mod==='packages'?'#packages':'#content')?{}:null,querySelectorAll:s=>{
  if(s==='.paging_right_step[href]')return page===1?[{getAttribute:()=>'/game/index.php?mod='+mod+'&page=2'}]:[];
  if(s==='#content .message_box')return mod==='messages'?[{id:'message'+(page===1?'1':'2'),textContent:'Has vendido el objeto "Anillo" en el mercado y recibes 250.000'}]:[];
  if(s==='#packages .packageItem')return mod==='packages'?[{textContent:'Mercado',querySelector:q=>q==='input[name="packages[]"]'?{value:String(10+page)}:{getAttribute:k=>k==='data-basis'?'14-1':'[[["250.000 Oro","white"]]]'}}]:[];return []}}}
 const c={document:root,location,URL,Date,JSON,Number,String,Set,Array,DOMParser:class{parseFromString(s){return doc(...JSON.parse(s))}},fetch:async href=>{let u=new URL(href),mod=u.searchParams.get('mod'),page=Number(u.searchParams.get('page')||1);seen.push([mod,page]);return {ok:true,text:async()=>JSON.stringify([mod,page])}}};
 const run=vm.runInNewContext(snapshotCode+'\ngoldSaleSnapshot',c),got=await run();assert.equal(got.complete,true);assert.equal(got.messages.length,2);assert.equal(got.packages.length,2);assert.deepEqual(seen,[['messages',1],['messages',2],['packages',1],['packages',2]]);assert.doesNotMatch(JSON.stringify(got),/https|sh=/);
 const progress={},normalFetch=c.fetch;let failed=false;seen.length=0;c.fetch=async href=>{let u=new URL(href);if(!failed&&u.searchParams.get('mod')==='messages'&&u.searchParams.get('page')==='2'){failed=true;throw Error('desconexión')}return normalFetch(href)};
 await assert.rejects(run(progress),/desconexión/);assert.equal(progress.messagesPage,2);assert.equal(progress.messages.length,1);
 seen.length=0;const resumed=await run(progress);assert.equal(resumed.complete,true);assert.deepEqual(seen,[['messages',2],['packages',1],['packages',2]]);
});
test('lectura completa admite paginación doble de GCA (+2 páginas) sin marcar paginación ambigua',async()=>{
 const snapshotCode=source.slice(source.indexOf('  async function goldSaleSnapshot('),source.indexOf('  function goldSaleCompare('));
 const origin='https://s65-es.gladiatus.gameforge.com',location={origin,href:origin+'/game/index.php?mod=overview'};const seen=[];
 const root={querySelector:s=>({href:origin+'/game/index.php?mod='+(s==='#menue_messages'?'messages':'packages')})};
 function doc(mod,page){return {querySelector:s=>s==='#menue_packages'||s==='#menue_messages'||s===(mod==='packages'?'#packages':'#content')?{}:null,querySelectorAll:s=>{
  if(s==='.paging_right_step[href]')return page===1?[{getAttribute:()=>'/game/index.php?mod='+mod+'&page=1&page=3'}]:[];
  if(s==='#content .message_box')return mod==='messages'?[{id:'message'+page,textContent:'Has vendido el objeto "Anillo" en el mercado y recibes 250.000'}]:[];
  if(s==='#packages .packageItem')return mod==='packages'?[{textContent:'Mercado',querySelector:q=>q==='input[name="packages[]"]'?{value:String(10+page)}:{getAttribute:k=>k==='data-basis'?'14-1':'[[["250.000 Oro","white"]]]'}}]:[];return []}}}
 const c={document:root,location,URL,Date,JSON,Number,String,Set,Array,DOMParser:class{parseFromString(s){return doc(...JSON.parse(s))}},fetch:async href=>{let u=new URL(href),mod=u.searchParams.get('mod'),page=Number(u.searchParams.get('page')||1);seen.push([mod,page]);return {ok:true,text:async()=>JSON.stringify([mod,page])}}};
 const run=vm.runInNewContext(snapshotCode+'\ngoldSaleSnapshot',c),got=await run();
 assert.equal(got.complete,true);assert.deepEqual(seen,[['messages',1],['messages',3],['packages',1],['packages',3]]);
});
test('lectura de paquetes filtra f=14 Oro y supera 50 páginas si hay muchas',async()=>{
 const snapshotCode=source.slice(source.indexOf('  async function goldSaleSnapshot('),source.indexOf('  function goldSaleCompare('));
 const origin='https://s65-es.gladiatus.gameforge.com',location={origin,href:origin+'/game/index.php?mod=overview'}, seenPkgFilters=[];
 const root={querySelector:s=>({href:origin+'/game/index.php?mod='+(s==='#menue_messages'?'messages':'packages')})};
 function doc(mod,page){return {querySelector:s=>s==='#menue_packages'||s==='#menue_messages'||s===(mod==='packages'?'#packages':'#content')?{}:null,querySelectorAll:s=>{
  if(s==='.paging_right_step[href]')return mod==='messages'&&page<55?[{getAttribute:()=>'/game/index.php?mod=messages&page='+(page+1)}]:[];
  if(s==='#content .message_box')return mod==='messages'?[{id:'message'+page,textContent:'Has vendido el objeto "Anillo" en el mercado y recibes 250.000'}]:[];
  if(s==='#packages .packageItem')return mod==='packages'?[{textContent:'Mercado',querySelector:q=>q==='input[name="packages[]"]'?{value:'10'}:{getAttribute:k=>k==='data-basis'?'14-1':'[[["250.000 Oro","white"]]]'}}]:[];return []}}}
 const c={document:root,location,URL,Date,JSON,Number,String,Set,Array,DOMParser:class{parseFromString(s){return doc(...JSON.parse(s))}},fetch:async href=>{let u=new URL(href),mod=u.searchParams.get('mod'),page=Number(u.searchParams.get('page')||1);if(mod==='packages')seenPkgFilters.push(u.searchParams.get('f'));return {ok:true,text:async()=>JSON.stringify([mod,page])}}};
 const run=vm.runInNewContext(snapshotCode+'\ngoldSaleSnapshot',c),got=await run();
 assert.equal(got.complete,true);assert.equal(got.messages.length,55);assert.deepEqual(seenPkgFilters,['14']);
});
