import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../src/bot/10-core-and-missions.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  function captureFlowJournal()'),source.indexOf('  const save ='));
test('registra transiciones y resultado incierto sin duplicar tras recarga',()=>{
 const state={remoteEquipTx:{cmdId:'cmd',stage:'claimPackage',name:'Espada',hash:'abc'}};
 const capture=()=>vm.runInNewContext(code+'\ncaptureFlowJournal()', {state,Date,Math,JSON,Number,Object,String,Array,params:new URLSearchParams('page=1')});
 capture();capture();assert.equal(state.flowJournal.outbox.length,1);
 state.remoteEquipTx.stage='awaitClaimPackage';capture();assert.equal(state.flowJournal.outbox.length,2);
 delete state.remoteEquipTx;state.pendingGuildAcks=[{id:'cmd',ok:false,detail:'Sin confirmar',data:{uncertain:true}}];capture();capture();
 assert.equal(state.flowJournal.outbox.length,3);assert.equal(state.flowJournal.outbox[2].outcome,'uncertain');
});
test('registra identidad de la oferta de oro pendiente',()=>{
 const state={goldTx:{stage:'buy',blocked:true,problem:'Operación sin confirmar.',offerId:'114440',price:250000,fee:10000,offerHash:'offer-1',item:{name:'Anillo de oro',basis:'6-3'}}};
 vm.runInNewContext(code+'\ncaptureFlowJournal()', {state,Date,Math,JSON,Number,Object,String,Array,params:new URLSearchParams('page=1')});
 const event=state.flowJournal.outbox[0];assert.equal(event.kind,'gold_package');assert.equal(event.name,'Anillo de oro');assert.equal(event.itemHash,'offer-1');assert.equal(event.blocked,true);assert.equal(event.offerId,'114440');assert.equal(event.price,250000);assert.equal(event.fee,10000);assert.equal(event.purchaseAttribution,'unknown');
 state.goldTx.stage='packages';state.goldTx.purchaseAttribution='verified';vm.runInNewContext(code+'\ncaptureFlowJournal()', {state,Date,Math,JSON,Number,Object,String,Array,params:new URLSearchParams('page=1')});assert.equal(state.flowJournal.outbox[1].purchaseAttribution,'verified');
});
