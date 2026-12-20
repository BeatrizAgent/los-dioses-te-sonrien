import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  function reconcileGoldSale('),source.indexOf('  let goldDiagnosticPhase='));
function fixture(){
 let saved=''; const state={goldUnresolved:[{offerId:'114440',price:250000,item:{name:'Anillo de oro',basis:'6-3'},confirmed:false,baselineTruncated:true},{offerId:'42',price:500000,item:{name:'Otro',basis:'6-4'}}]};
 const c={state,KEY:'k',Date,Number,String,Array,JSON,localStorage:{getItem:()=>saved},log(){},save(){saved=JSON.stringify(state)}};vm.createContext(c);vm.runInContext(code,c);
 return {state,c,p:{offerId:'114440',sourcePackageId:'1647202',saleMessageId:'670835',payoutPackageId:'1647432',price:250000,name:'Anillo de oro',basis:'6-3',attribution:'probable'}};
}
test('reconcilia solo la oferta indicada y conserva evidencia y resultado original',()=>{const {state,c,p}=fixture();assert.equal(c.reconcileGoldSale(p),true);assert.equal(state.goldUnresolved.length,1);assert.equal(state.goldUnresolved[0].offerId,'42');assert.equal(state.goldReconciled[0].confirmed,false);assert.equal(state.goldReconciled[0].baselineTruncated,true);assert.equal(state.goldReconciled[0].reconciliation.purchaseAttribution,'probable');assert.equal(state.goldReconciled[0].reconciliation.payoutPackageId,'1647432');assert.equal(c.reconcileGoldSale(p),false)});
test('rechaza identidad, prueba o transacción activa contradictorias',()=>{for(const bad of [{offerId:'999'},{price:100000},{basis:'6-4'},{saleMessageId:'x'},{attribution:'verified'}]){const {state,c,p}=fixture();assert.equal(c.reconcileGoldSale({...p,...bad}),false);assert.equal(state.goldUnresolved.length,2)}const {state,c,p}=fixture();state.goldTx={stage:'buy'};assert.equal(c.reconcileGoldSale(p),false);assert.equal(state.goldUnresolved.length,2)});
test('si no se persiste, conserva la operación pendiente',()=>{const {state,c,p}=fixture();c.localStorage.getItem=()=>null;assert.equal(c.reconcileGoldSale(p),false);assert.equal(state.goldUnresolved.length,2)});
