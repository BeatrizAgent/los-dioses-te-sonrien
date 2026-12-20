import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const src=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=src.slice(src.indexOf('  function remoteAuctionBidTick()'),src.indexOf('  function remoteEquipTick()'));
function setup({mod='auction',params='mod=auction&itemType=15&sh=mock',saveWorks=true}={}){
 let now=10000,saved='',clicks=0,result,navigation='',status='No hay pujas.';
 const tx={cmdId:'cmd',auctionId:'123',basis:'15-6',ttype:'gladiator',maxBid:15000,goldReserve:5000,at:now};
 const button={click(){clicks++}},input={value:'14914'},item={getAttribute:k=>k==='data-basis'?'15-6':null};
 const box={get textContent(){return status}};
 const form={closest:()=>box,querySelector(q){return q.includes('name="bid"')?button:q.includes('name="bid_amount"')?input:item;}};
 const ctx={state:{remoteAuctionBidTx:tx},KEY:'k',localStorage:{getItem:()=>saved},params:new URLSearchParams(params),mod,Date:{now:()=>now},URL,location:{href:'https://example.test/game/index.php?'+params,assign(u){navigation=u}},document:{querySelector(q){if(q.startsWith('form[action'))return {closest:()=>form};return null}},visible:x=>!!x,goldBalance:()=>100000,save(){if(saveWorks)saved=JSON.stringify(ctx.state)},finishRemoteTx(key,id,ok,detail,data){result={ok,detail,data};delete ctx.state[key];return false;}};
 const tick=vm.runInNewContext(code+'\nremoteAuctionBidTick',ctx);
 return {tick,tx,advance(ms){now+=ms},setStatus(s){status=s},get clicks(){return clicks},get result(){return result},get navigation(){return navigation},reload(){Object.assign(ctx.state,JSON.parse(saved))}};
}
test('abre filtro real de mercenarios antes de pujar',()=>{const t=setup({mod:'overview',params:'mod=overview&sh=mock'});t.tick();assert.match(t.navigation,/itemType=15/);assert.equal(t.clicks,0)});
test('confirma oferta aceptada y no repite clic tras reinicio',()=>{const t=setup();t.tick();assert.equal(t.clicks,1);t.reload();t.tick();assert.equal(t.clicks,1);t.setStatus('Tu oferta fue aceptada.');t.tick();assert.equal(t.result.ok,true);assert.equal(t.clicks,1)});
test('sin confirmación conserva incertidumbre sin volver a pujar',()=>{const t=setup();t.tick();t.reload();t.advance(16000);t.tick();assert.equal(t.result.ok,false);assert.equal(t.result.data.uncertain,true);assert.equal(t.clicks,1)});
test('si no se guarda el diario no envía puja',()=>{const t=setup({saveWorks:false});t.tick();assert.equal(t.clicks,0);assert.equal(t.result.ok,false)});
