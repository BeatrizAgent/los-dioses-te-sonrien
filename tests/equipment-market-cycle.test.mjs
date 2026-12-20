import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  function remotePackageFail('),source.indexOf('  function safeRemoteActionTick()'));

function setup() {
  let now=10000, saved='', sold=0, cancelled=0, dragged=0, claimed=0, packagePresent=false, listing=false, inInventory=true, claimLost=false, stalePackage=false, duplicateOthers=false, finished;
  const item={name:'Escudo',basis:'2-3',level:1,width:1,height:1}, hash='item!1';
  const el={ item, getAttribute:k=>({'data-hash':hash,'data-basis':'2-3','data-container-number':'513','data-tooltip':'[]','data-reserved':'false'})[k]||'', closest:()=>({textContent:'Mercado'}),dispatchEvent(){claimed++;if(!claimLost){packagePresent=stalePackage;inInventory=true;}} };
  const tab={getAttribute:()=> '513',classList:{contains:()=>true}};
  const inv={querySelectorAll:()=>inInventory?[el]:[]};
  const target={querySelector:()=>null};
  const price={value:''}, duration={value:'',selectedOptions:[{textContent:'24 h'}],dispatchEvent(){}}, fee={textContent:'200'};
  price.dispatchEvent=()=>{fee.textContent='200';};
  const submit={outerHTML:'<input>',click(){sold++;listing=true;inInventory=false;},disabled:false};
  const form={method:'post',getAttribute:()=>'/game/index.php?mod=guildMarket',querySelector:s=>s.includes('sellid')?{value:'1'}:submit};
  const cancel={click(){cancelled++;listing=false;packagePresent=true;},disabled:false};
  const row={cells:[{querySelector:()=>el},{textContent:'Test'},{textContent:'10.000'}],querySelector:()=>cancel};
  const table={querySelectorAll:()=>listing?[{},row]:[{}]};
  const other={item:{name:'Otro',basis:'2-3'},getAttribute:()=> 'mismo-identificador',closest:()=>({textContent:'Expedición'})};
  const box={querySelectorAll:()=>[...(packagePresent?[el]:[]),...(duplicateOthers?[other,other]:[])]};
  const state={remotePackageTx:{cmdId:'cmd',hash,bag:2,basis:'2-3',name:'Escudo',stage:'identify',at:now}};
  const context={state,KEY:'state',localStorage:{getItem:()=>saved},Date:{now:()=>now},URL,location:{href:'https://example.test/game/index.php?mod=guildMarket',origin:'https://example.test',assign(){}},
    mod:'guildMarket',params:new URLSearchParams('mod=guildMarket'),goldPageOpenedAt:0,accountName:'Test',
    document:{querySelector:s=>({'#inv':inv,'#market_sell .ui-droppable':target,'#market_item_table':table,'#packages':box,'#sellForm':form,'#market_sell .ui-droppable [data-tooltip][data-basis]':el,'#preis':price,'#dauer':duration,'#marktgebuehren':fee})[s]||null,
      querySelectorAll:s=>s.startsWith('#inventory_nav')?[tab]:[],createEvent:()=>({initEvent(){}})},
    visible:x=>!!x,validItemHash:x=>!!x,goldItem:x=>x?.item||null,goldSame:(a,b)=>a?.name===b?.name&&a?.basis===b?.basis,repairFreeRect:()=>({}),window:{},MouseEvent:class {},
    parseGold:x=>Number(String(x).replace(/\./g,'')),goldBalance:()=>1000,goldOfferPage:()=>({page:1,total:1}),goldOfferGo:()=>true,goldNav:()=>true,
    save(){saved=JSON.stringify(context.state);},log(){},dragFood(){dragged++;return true;},
    finishRemoteTx:(key,id,ok,detail,data)=>{finished={id,ok,detail,data};delete state[key];return false;}};
  const tick=vm.runInNewContext(code+'\nremotePackageTick',context);
  return {context,state,tick,advance:ms=>{now+=ms;},loseClaim(){claimLost=true;},restoreInventory(){inInventory=true;},overview(){context.mod='overview';context.params=new URLSearchParams('mod=overview');},keepStalePackage(){stalePackage=true;},addDuplicateOthers(){duplicateOthers=true;},addMarketListing(){listing=true;},addPackage(){packagePresent=true;},pack(){context.mod='packages';const tx=state.remotePackageTx;const query=tx.stage==='awaitPackage'?'Escudo':'';context.params=new URLSearchParams({mod:'packages',f:'2',fq:'-1',qry:query});},market(){context.mod='guildMarket';context.params=new URLSearchParams('mod=guildMarket');},get saved(){return saved;},get claims(){return claimed;},get counts(){return {sold,cancelled,dragged};},get finished(){return finished;}};
}

test('ciclo de venta, cancelación individual y paquete confirmado',()=>{
  const t=setup();t.tick();assert.equal(t.state.remotePackageTx.stage,'packageBaseline');
  t.pack();t.tick();assert.equal(t.state.remotePackageTx.stage,'marketBaseline');
  t.market();t.tick();assert.equal(t.state.remotePackageTx.stage,'prepare');
  t.tick();assert.equal(t.state.remotePackageTx.stage,'awaitDrop');t.tick();assert.equal(t.state.remotePackageTx.stage,'awaitListing');
  t.advance(10001);t.tick();assert.equal(t.state.remotePackageTx.stage,'cancelTarget');
  t.tick();assert.equal(t.state.remotePackageTx.stage,'awaitCancel');t.advance(10001);t.tick();assert.equal(t.state.remotePackageTx.stage,'awaitPackage');t.pack();t.tick();
  assert.deepEqual(t.counts,{sold:1,cancelled:1,dragged:1});assert.equal(t.finished.ok,true);assert.equal(t.finished.data.outcome,'packaged');
});

test('recarga tras venta no vuelve a enviar venta',()=>{
  const t=setup();t.tick();t.pack();t.tick();t.market();t.tick();t.tick();t.tick();
  const snapshot=JSON.parse(t.saved);t.state.remotePackageTx=snapshot.remotePackageTx;
  t.advance(10001);t.tick();t.tick();assert.equal(t.counts.sold,1);assert.equal(t.counts.cancelled,1);
});

test('si falla la persistencia, no mueve el objeto',()=>{
  const t=setup();t.tick();t.pack();t.tick();t.market();t.tick();
  t.context.localStorage.getItem=()=>null;t.tick();
  assert.equal(t.counts.dragged,0);assert.equal(t.finished.ok,false);
});

test('recarga tras cancelar no repite cancelación',()=>{
  const t=setup();t.tick();t.pack();t.tick();t.market();t.tick();t.tick();t.tick();t.advance(10001);t.tick();t.tick();
  t.state.remotePackageTx=JSON.parse(t.saved).remotePackageTx;t.advance(10001);t.tick();t.pack();t.tick();
  assert.equal(t.counts.cancelled,1);assert.equal(t.finished.ok,true);
});

test('destino baúl recoge una sola vez y verifica la llegada',()=>{
  const t=setup();t.state.remotePackageTx.destination='bag';t.state.remotePackageTx.destinationBag=2;
  t.tick();t.pack();t.tick();t.market();t.tick();t.tick();t.tick();t.advance(10001);t.tick();t.tick();t.advance(10001);t.tick();t.pack();t.tick();
  assert.equal(t.state.remotePackageTx.stage,'claimPackage');t.tick();assert.equal(t.state.remotePackageTx.stage,'awaitClaim');
  t.state.remotePackageTx=JSON.parse(t.saved).remotePackageTx;t.tick();
  assert.equal(t.claims,1);assert.equal(t.finished.data.outcome,'bag');
});

test('fallo de recogida tras recarga no vuelve a mover el paquete',()=>{
  const t=setup();t.state.remotePackageTx.destination='bag';t.state.remotePackageTx.destinationBag=2;
  t.tick();t.pack();t.tick();t.market();t.tick();t.tick();t.tick();t.advance(10001);t.tick();t.tick();t.advance(10001);t.tick();t.pack();t.tick();t.loseClaim();t.tick();
  t.state.remotePackageTx=JSON.parse(t.saved).remotePackageTx;t.advance(20001);t.tick();assert.equal(t.state.remotePackageTx.stage,'verifyClaimOverview');
  t.overview();t.advance(30001);t.tick();assert.equal(t.claims,1);assert.equal(t.finished.data.uncertain,true);
});

test('confirma en visión general la recogida que no se reflejó en paquetes',()=>{
  const t=setup();t.state.remotePackageTx.destination='bag';t.state.remotePackageTx.destinationBag=2;
  t.tick();t.pack();t.tick();t.market();t.tick();t.tick();t.tick();t.advance(10001);t.tick();t.tick();t.advance(10001);t.tick();t.pack();t.tick();t.loseClaim();t.tick();
  t.advance(20001);t.tick();t.overview();t.restoreInventory();t.tick();
  assert.equal(t.claims,1);assert.equal(t.finished.ok,true);assert.equal(t.finished.data.outcome,'bag');
});

test('mercenario se identifica explícitamente sin permitir bienes de forja',()=>{
  const a=source.indexOf('  function goldItem('), b=source.indexOf('  function goldSame(',a);
  const read=vm.runInNewContext(source.slice(a,b)+'\ngoldItem');
  const element=basis=>({getAttribute:k=>({'data-tooltip':JSON.stringify([[['Lancero de Élite']]]),'data-basis':basis,'data-level':'83','data-measurement-x':'2','data-measurement-y':'3'})[k]||null});
  assert.equal(read(element('15-6')),null);assert.equal(read(element('15-6'),true).name,'Lancero de Élite');assert.equal(read(element('18-1'),true),null);
});

test('paquetes ajenos con identificadores repetidos no bloquean la línea base',()=>{
  const t=setup();t.tick();t.addDuplicateOthers();t.pack();t.tick();
  assert.equal(t.state.remotePackageTx.stage,'marketBaseline');assert.equal(t.counts.sold,0);
});

test('confirma el identificador original en baúl aunque el listado de paquetes siga visible',()=>{
  const t=setup();t.state.remotePackageTx.destination='bag';t.state.remotePackageTx.destinationBag=2;
  t.tick();t.pack();t.tick();t.market();t.tick();t.tick();t.tick();t.advance(10001);t.tick();t.tick();t.advance(10001);t.tick();t.pack();t.tick();t.keepStalePackage();t.tick();t.tick();
  assert.equal(t.claims,1);assert.equal(t.finished.ok,true);assert.equal(t.finished.data.outcome,'bag');
});

test('una orden posterior de inventario espera mientras empaquetado está activo',async()=>{
  const panel=await readFile(new URL('../src/bot/60-panel.js',import.meta.url),'utf8');
  const line=panel.split('\n').find(x=>x.includes('state.remotePackageTx && cmd.id!==state.remotePackageTx.cmdId'));
  assert.ok(line);
  const run=vm.runInNewContext(`(commands,state)=>{const handled=[];for(const cmd of commands){${line.trim()} handled.push(cmd.id);}return handled;}`);
  assert.deepEqual(Array.from(run([{id:'current',action:'package_equipment'},{id:'next',action:'equip_item'}],{remotePackageTx:{cmdId:'current'}})),['current']);
});

test('la línea base solicita el filtro de mercenarios y no repite el envío al esperar',()=>{
  const t=setup(), tx=t.state.remotePackageTx;
  tx.stage='packageBaseline';tx.item={name:'Lancero de Élite',basis:'15-6'};
  t.context.mod='packages';t.context.params=new URLSearchParams('mod=packages');
  const input={value:''},type={value:''},quality={value:''};let submits=0;
  const submit={click(){submits++;}},form={method:'post',getAttribute:()=>'/game/index.php?mod=packages&submod=search',querySelector:s=>({'input[name="qry"]':input,'select[name="f"]':type,'select[name="fq"]':quality,'[type="submit"]':submit})[s]};
  const original=t.context.document.querySelector;t.context.document.querySelector=s=>s==='#pf'?form:original(s);
  t.tick();t.tick();assert.equal(submits,1);assert.equal(type.value,'15');assert.equal(quality.value,'-1');assert.equal(input.value,'');
  t.context.params=new URLSearchParams('mod=packages&f=15&fq=-1&qry=');t.tick();assert.equal(tx.stage,'marketBaseline');
});

test('si la búsqueda por nombre no encuentra el paquete amplía al tipo completo',()=>{
  const t=setup(), tx=t.state.remotePackageTx;
  tx.stage='awaitPackage';tx.item={name:'Lancero de Élite',basis:'15-6'};tx.actionAt=10000;
  t.context.mod='packages';t.context.params=new URLSearchParams('mod=packages&f=15&fq=-1&qry=Lancero');
  t.tick();assert.equal(tx.packageFilter.query,'');assert.equal(tx.packageFilter.broad,true);assert.equal(tx.stage,'awaitPackage');assert.equal(t.counts.sold,0);
});

test('continúa a una página filtrada posterior sin repetir la venta',()=>{
  const t=setup(),tx=t.state.remotePackageTx;
  tx.stage='awaitPackage';tx.item={name:'Lancero de Élite',basis:'15-6'};tx.actionAt=10000;
  t.context.mod='packages';t.context.params=new URLSearchParams('mod=packages&f=15&fq=-1&qry=Lancero&page=1');
  t.context.location.href='https://example.test/game/index.php?mod=packages&f=15&fq=-1&qry=Lancero&page=1';
  let page=1;const other={item:{name:'Otro',basis:'15-2'},getAttribute:()=> 'other',closest:()=>({textContent:'Mercado'})};
  const lancero={item:tx.item,getAttribute:()=> 'mercenario',closest:()=>({textContent:'Mercado'})};
  const box={querySelectorAll:()=>page===1?[other]:[lancero]},original=t.context.document.querySelector;
  t.context.document.querySelector=s=>s==='#packages'?box:s==='.paging_right_step'?(page===1?{}:null):original(s);
  t.context.location.assign=url=>{t.context.location.href=url;t.context.params=new URL(url).searchParams;page=Number(t.context.params.get('page'));};
  t.tick();assert.equal(page,2);t.tick();assert.equal(t.finished.ok,true);assert.equal(t.counts.sold,0);
});

test('un recorrido que sigue progresando no agota el plazo por el inicio de la operación',()=>{
  const t=setup(),tx=t.state.remotePackageTx;
  tx.stage='awaitPackage';tx.item={name:'Lancero de Élite',basis:'15-6'};tx.actionAt=10000;
  t.context.mod='packages';t.context.params=new URLSearchParams('mod=packages&f=15&fq=-1&qry=Lancero&page=1');
  t.context.location.href='https://example.test/game/index.php?mod=packages&f=15&fq=-1&qry=Lancero&page=1';
  let page=1;const other={item:{name:'Otro',basis:'15-2'},getAttribute:()=> 'other',closest:()=>({textContent:'Mercado'})};
  const lancero={item:tx.item,getAttribute:()=> 'mercenario',closest:()=>({textContent:'Mercado'})};
  const original=t.context.document.querySelector;
  t.context.document.querySelector=s=>s==='#packages'?{querySelectorAll:()=>page===1?[other]:[lancero]}:s==='.paging_right_step'?(page===1?{}:null):original(s);
  t.context.location.assign=url=>{t.context.location.href=url;t.context.params=new URL(url).searchParams;page=2;};
  t.advance(175000);t.tick();t.advance(175000);t.tick();assert.equal(t.finished.ok,true);
});

test('reconciliación lee baúl, paquetes y mercado y libera solo el bloqueo correspondiente',()=>{
  const t=setup();t.state.remotePackageTx.reconcileOnly=true;t.state.remotePackageUnresolved=['item!1','otro'];
  t.tick();t.pack();t.tick();t.market();t.tick();
  assert.equal(t.finished.ok,true);assert.equal(t.finished.data.outcome,'reconciled');
  assert.deepEqual(Array.from(t.state.remotePackageUnresolved),['otro']);assert.deepEqual(t.counts,{sold:0,cancelled:0,dragged:0});assert.equal(t.claims,0);
});

test('reconciliación conserva el bloqueo si existe un paquete u oferta idéntica',()=>{
  for(const kind of ['package','market']){
    const t=setup();t.state.remotePackageTx.reconcileOnly=true;t.state.remotePackageUnresolved=['item!1'];
    t.tick();t.pack();if(kind==='package')t.addPackage();t.tick();
    if(kind==='market'){t.market();t.addMarketListing();t.tick();}
    assert.equal(t.finished.ok,false);assert.deepEqual(Array.from(t.state.remotePackageUnresolved),['item!1']);assert.equal(t.counts.sold,0);assert.equal(t.counts.cancelled,0);assert.equal(t.counts.dragged,0);
  }
});
