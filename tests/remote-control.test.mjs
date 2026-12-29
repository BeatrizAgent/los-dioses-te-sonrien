import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { DEFAULT_CONFIG, normalizeBuildConfig, buildUserscript } from '../src/lib/build-config.mjs';
import { configToSearch, searchToConfig } from '../src/lib/install-link.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const moduleFiles = [
  '00-bootstrap.js',
  '10-core-and-missions.js',
  '20-healing.js',
  '30-guild-market.js',
  '40-popup-and-pve.js',
  '50-combat-and-arena.js',
  '60-panel-theme.js',
  '60-panel.js',
];
const fragments = await Promise.all(moduleFiles.map(path => readFile(new URL(`../src/bot/${path}`, import.meta.url), 'utf8')));

test('una orden remota activa impide ceder el control incluso con bot pausado', () => {
  const source = fragments[1], start = source.indexOf('  ownerCanYield = () =>'), end = source.indexOf('\n', start);
  assert.ok(start >= 0 && end > start);
  const context = { state: { running: false, remoteEquipTx: { stage: 'awaitRestore' } }, ownerCanYield: null, tabernaBusyUntil: 0, Date };
  vm.runInNewContext(source.slice(start, end), context);
  assert.equal(context.ownerCanYield(), false);
  delete context.state.remoteEquipTx;
  assert.equal(context.ownerCanYield(), true);
});

test('fallo de equipo cancela cola y comunica cada orden sin iniciar otra', () => {
  const source = fragments[3];
  const start = source.indexOf('  function finishRemoteTx(');
  const end = source.indexOf('  function safeRemoteActionTick()', start);
  assert.ok(start >= 0 && end > start);
  const state = { remoteEquipTx: { cmdId: 'first' }, remoteEquipQueue: [{ cmdId: 'second' }, { cmdId: 'third' }] };
  const finish = vm.runInNewContext(`${source.slice(start, end)}\nfinishRemoteTx`, { state, log: () => {}, save: () => {}, Date });
  finish('remoteEquipTx', 'first', false, 'Sin confirmar');
  assert.equal(state.remoteEquipTx, undefined);
  assert.equal(state.remoteEquipQueue.length, 0);
  assert.deepEqual(Array.from(state.pendingGuildAcks, a => a.id), ['second', 'third', 'first']);
  assert.ok(state.pendingGuildAcks.every(a => a.ok === false));
});

test('resultado de equipo conserva diagnóstico y estado incierto en confirmación', () => {
  const source = fragments[3], start = source.indexOf('  function finishRemoteTx('), end = source.indexOf('  function safeRemoteActionTick()', start);
  const diagnostic = { stages: [{ stage: 'awaitDrop', at: 123 }], item: { requirements: ['Nivel 106'] } };
  const state = { remoteEquipTx: { diagnostic } };
  const finish = vm.runInNewContext(`${source.slice(start, end)}\nfinishRemoteTx`, { state, log() {}, save() {}, Date });
  finish('remoteEquipTx', 'equip', false, 'Sin confirmar', { uncertain: true });
  assert.equal(state.pendingGuildAcks[0].data.uncertain, true);
  assert.equal(state.pendingGuildAcks[0].data.diagnostic, diagnostic);
});

test('resultado confirmado vuelve al personaje tras guardar acuse; incierto no navega', () => {
  const source = fragments[3], start = source.indexOf('  function finishRemoteTx('), end = source.indexOf('  function safeRemoteActionTick()', start);
  const state = { remoteEquipTx: {} }; let saved = false, clicks = 0;
  const link = { getAttribute: () => '/game/index.php?mod=overview', click() { assert.equal(saved, true); clicks++; } };
  const context = { state, log() {}, save() { saved = true; }, Date, URL,
    location: { href: 'https://example.test/game/index.php?mod=overview&doll=6', origin: 'https://example.test' }, visible: () => true,
    document: { querySelector: s => s === '#doll' ? { value: '6' } : s.startsWith('#mainmenu') ? link : null } };
  const finish = vm.runInNewContext(`${source.slice(start, end)}\nfinishRemoteTx`, context);
  finish('remoteEquipTx', 'one', false, 'restaurado', { restored: true });
  assert.equal(clicks, 1);
  state.remoteEquipTx = {}; saved = false;
  finish('remoteEquipTx', 'two', false, 'incierto', { uncertain: true });
  assert.equal(clicks, 1);
});

test('desequipado sin confirmar no se repite y termina como incierto', () => {
  const source = fragments[3];
  const start = source.indexOf('  function remoteEquipTick()');
  const end = source.indexOf('  function remoteMercRoleTick()', start);
  assert.ok(start >= 0 && end > start);
  let now = 100000, drags = 0, result;
  const item = { getAttribute: name => ({ 'data-hash': 'new', 'data-basis': '4-1' })[name] || '' };
  const old = { getAttribute: name => name === 'data-hash' ? 'old' : '' };
  const inv = { querySelectorAll: () => [item] };
  const state = { remoteEquipTx: { cmdId: 'equip', doll: '2', basis: '4-1', at: now, unequipPendingHash: 'old', unequipWaitAt: now } };
  const context = {
    state, Date: { now: () => now }, mod: 'overview', params: new URLSearchParams('doll=2&sh=mock'),
    document: { querySelector: selector => selector === '#inv' ? inv : null, querySelectorAll: selector => selector.includes('#inventory_nav') ? [] : [old] },
    location: { href: 'https://example.test/' }, URL, visible: () => true, save: () => {},
    dragFood: () => { drags++; }, finishRemoteTx: (...args) => { result = args; return false; },
  };
  const tick = vm.runInNewContext(`${source.slice(start, end)}\nremoteEquipTick`, context);
  assert.equal(tick(), true);
  now += 15001;
  assert.equal(tick(), false);
  assert.equal(drags, 0);
  assert.equal(result[2], false);
  assert.equal(result[4].uncertain, true);
});

test('recogida abre el filtro solicitado aunque paquetes ya esté abierto', () => {
  const source=fragments[3],start=source.indexOf('  function remoteEquipTick()'),end=source.indexOf('  function remoteMercRoleTick()',start);
  let destination='';const state={remoteEquipTx:{cmdId:'equip',stage:'claimPackage',name:'Espada larga Lucius de la Victima',basis:'1-8',at:100000}};
  const context={state,Date:{now:()=>100000},mod:'packages',params:new URLSearchParams('mod=packages&sh=mock&qry=otra'),URLSearchParams,URL,location:{assign:u=>{destination=u}},document:{querySelector:()=>null},save(){},log(){}};
  const tick=vm.runInNewContext(source.slice(start,end)+'\nremoteEquipTick',context);assert.equal(tick(),true);
  const url=new URL(destination,'https://example.test');assert.equal(url.searchParams.get('qry'),'Espada larga Lucius');assert.equal(url.searchParams.get('f'),'1');
});

test('recogida de paquete no confirmada conserva incertidumbre sin repetir doble clic',()=>{
  const source=fragments[3],start=source.indexOf('  function remoteEquipTick()'),end=source.indexOf('  function remoteMercRoleTick()',start);let result,clicks=0;
  const state={remoteEquipTx:{cmdId:'equip',stage:'awaitClaimPackage',claimedHash:'x',actionAt:100000,at:100000}};
  const context={state,Date:{now:()=>112000},mod:'packages',params:new URLSearchParams('sh=mock'),document:{querySelector:s=>s==='#inv'?{querySelectorAll:()=>[]}:null},save(){},log(){},finishRemoteTx:(...args)=>{result=args;return false},MouseEvent:class{},window:{},click(){clicks++}};
  const tick=vm.runInNewContext(source.slice(start,end)+'\nremoteEquipTick',context);assert.equal(tick(),false);assert.equal(result[4].uncertain,true);assert.equal(clicks,0);
});

test('equipar un pergamino de mercenario no vacía su equipo mediante el flujo de piezas', () => {
  const source=fragments[3], start=source.indexOf('  function remoteEquipTick()'), end=source.indexOf('  function remoteMercRoleTick()',start);
  const item={getAttribute:n=>({'data-hash':'lancero','data-basis':'15-6'})[n]||''}, inv={querySelectorAll:()=>[item]};
  const state={remoteEquipTx:{cmdId:'merc',doll:'3',bag:1,hash:'lancero',at:10000}};let result,drags=0;
  const tick=vm.runInNewContext(source.slice(start,end)+'\nremoteEquipTick',{state,Date:{now:()=>10000},mod:'overview',params:new URLSearchParams('doll=3'),
    document:{querySelector:s=>s==='#doll'?{value:'3'}:s==='#inv'?inv:null,querySelectorAll:()=>[]},location:{href:'https://example.test/'},URL,visible:()=>true,save(){},log(){},dragFood(){drags++;},finishRemoteTx:(...args)=>{result=args;return false;}});
  assert.equal(tick(),false);assert.equal(drags,0);assert.match(result[3],/ciclo de sustitución/);
});

test('equipar un pergamino de mercenario en doll 2 con ranura vacía 12-15 lo coloca sin ciclo de sustitución', () => {
  const source=fragments[3], start=source.indexOf('  function remoteEquipTick()'), end=source.indexOf('  function remoteMercRoleTick()',start);
  let placedSlot=null, drags=0, result=null;
  const item={getAttribute:n=>({'data-hash':'lancero','data-basis':'15-6','data-level':'18'})[n]||''}, inv={querySelectorAll:()=>[item]};
  const dz12={getAttribute:()=>'',querySelector:()=>({getAttribute:()=>'15-1'})};
  const dz13={getAttribute:()=>'',querySelector:()=>null};
  const state={remoteEquipTx:{cmdId:'merc-empty',doll:'2',slot:'12',bag:1,hash:'lancero',at:10000}};
  const tick=vm.runInNewContext(source.slice(start,end)+'\nremoteEquipTick',{state,Date:{now:()=>10000},mod:'overview',params:new URLSearchParams('doll=2'),
    document:{querySelector(s){if(s==='#doll')return {value:'2'};if(s==='#inv')return inv;if(s.includes('ui-droppable')&&s.includes('"12"'))return dz12;if(s.includes('ui-droppable')&&s.includes('"13"'))return dz13;return null;},querySelectorAll:()=>[]},
    location:{href:'https://example.test/'},URL,visible:()=>true,save(){},log(){},dragFood(from,dz){drags++;placedSlot=dz===dz13?'13':'other';return true;},finishRemoteTx:(...args)=>{result=args;return false;}});
  assert.equal(tick(),true);
  assert.equal(drags,1);
  assert.equal(placedSlot,'13');
  assert.equal(state.remoteEquipTx.targetSlot,'13');
  assert.equal(result,null);
});

test('timeout durante arrastre conserva incertidumbre y no repite movimiento', () => {
  const source = fragments[3], start = source.indexOf('  function remoteEquipTick()'), end = source.indexOf('  function remoteMercRoleTick()', start);
  const state = { remoteEquipTx: { cmdId: 'equip', stage: 'awaitDrop', at: 1 } };
  let result, drags = 0;
  const tick = vm.runInNewContext(`${source.slice(start, end)}\nremoteEquipTick`, {
    state, Date: { now: () => 100000 }, save() {}, log() {}, dragFood() { drags++; },
    finishRemoteTx: (...args) => { result = args; return false; },
  });
  assert.equal(tick(), false);
  assert.equal(drags, 0);
  assert.equal(result[4].uncertain, true);
  assert.equal(state.remoteEquipTx.diagnostic.evidence[0].step, 'timeout');
});

test('aviso de vinculación conocido se confirma una sola vez incluso tras recarga', () => {
  const source = fragments[3], start = source.indexOf('  function remoteEquipTick()'), end = source.indexOf('  function remoteMercRoleTick()', start);
  let now = 100000, clicks = 0, saved, result;
  const dialog = {}, confirm = { click() { clicks++; } }, inv = { querySelectorAll: () => [] };
  const state = { remoteEquipTx: { cmdId:'equip', doll:'6', stage:'awaitDrop', targetSlot:'6', at:now, actionAt:now } };
  const context = { state, Date:{now:()=>now}, mod:'overview', params:new URLSearchParams('doll=6&sh=mock'), URL,
    location:{href:'https://example.test/'}, visible:()=>true, log(){}, save(){saved=JSON.stringify(context.state);},
    document:{querySelector:s=>s==='#inv'?inv:s==='#blackoutDialogsoulboundConfirm'?dialog:s==='#dialogTxtsoulboundConfirm'?{textContent:'Este objeto quedara vinculado al alma tan pronto como te lo pongas!'}:s==='#linksoulboundConfirm'?confirm:null,querySelectorAll:()=>[]},
    finishRemoteTx:(...args)=>{result=args;return false;} };
  const tick=vm.runInNewContext(`${source.slice(start,end)}\nremoteEquipTick`,context);
  assert.equal(tick(),true); assert.equal(clicks,1);
  context.state=JSON.parse(saved); assert.equal(tick(),true); assert.equal(clicks,1);
  now+=15001; assert.equal(tick(),false); assert.equal(clicks,1); assert.equal(result[4].uncertain,true);
});

test('si la mejora permanece en el baúl, intenta restaurar una sola vez la pieza original', () => {
  const source = fragments[3], start = source.indexOf('  function remoteEquipTick()'), end = source.indexOf('  function remoteMercRoleTick()', start);
  let now = 100000, drags = 0, finished;
  const item = hash => ({ getAttribute: name => name === 'data-hash' ? hash : '' });
  const original = item('old'), candidate = item('new');
  const inv = { querySelectorAll: () => [original, candidate] };
  const slot = { querySelector: () => null, querySelectorAll: () => [] };
  const state = { remoteEquipTx: { cmdId:'equip', doll:'6', stage:'awaitDrop', at:now, actionAt:now-16000, droppedHash:'new', originalHash:'old', originalSlot:'6', originalBag:'512' } };
  const context = { state, Date:{now:()=>now}, mod:'overview', params:new URLSearchParams('doll=6&sh=mock'),
    document:{ querySelector:s=>s==='#inv'?inv:s.includes('ui-droppable')?slot:null, querySelectorAll:()=>[] },
    location:{href:'https://example.test/'}, URL, visible:()=>true, save(){}, log(){},
    dragFood:source=>{assert.equal(source,original);drags++;return true;}, finishRemoteTx:(...args)=>{finished=args;return false;} };
  const tick=vm.runInNewContext(`${source.slice(start,end)}\nremoteEquipTick`,context);
  assert.equal(tick(),true); assert.equal(state.remoteEquipTx.stage,'restoreOriginal');
  assert.equal(tick(),true); assert.equal(drags,1); assert.equal(state.remoteEquipTx.stage,'awaitRestore');
  now+=16000; assert.equal(tick(),false); assert.equal(drags,1); assert.equal(finished[4].uncertain,true);
});

test('recarga tras restauración incierta conserva la operación y nunca repite el arrastre', () => {
  const source = fragments[3], start = source.indexOf('  function remoteEquipTick()'), end = source.indexOf('  function remoteMercRoleTick()', start);
  let now = 100000, drags = 0, stored, result;
  const item = hash => ({ getAttribute: name => name === 'data-hash' ? hash : '' });
  const original = item('old'), candidate = item('new');
  const inv = { querySelectorAll: () => [original, candidate] };
  const slot = { querySelector: () => null, querySelectorAll: () => [] };
  const state = { remoteEquipTx:{ cmdId:'equip', doll:'6', stage:'restoreOriginal', at:now, droppedHash:'new', originalHash:'old', originalSlot:'6', originalBag:'512' } };
  const context = { state, Date:{now:()=>now}, mod:'overview', params:new URLSearchParams('doll=6&sh=mock'),
    document:{ querySelector:s=>s==='#inv'?inv:s.includes('ui-droppable')?slot:null, querySelectorAll:()=>[] },
    location:{href:'https://example.test/'}, URL, visible:()=>true,
    save(){ stored=JSON.stringify(state); }, log(){},
    dragFood:()=>{ drags++; return true; }, finishRemoteTx:(...args)=>{ result=args; return false; } };
  const tick=vm.runInNewContext(`${source.slice(start,end)}\nremoteEquipTick`,context);
  assert.equal(tick(),true);
  assert.equal(drags,1);
  assert.equal(JSON.parse(stored).remoteEquipTx.stage,'awaitRestore');
  context.state = JSON.parse(stored);
  assert.equal(tick(),true);
  now += 16000;
  assert.equal(tick(),false);
  assert.equal(drags,1);
  assert.equal(result[2],false);
  assert.equal(result[4].uncertain,true);
});

test('equipar rechaza identificador ausente y candidatos ambiguos sin mover piezas', () => {
  const source=fragments[3], start=source.indexOf('  function remoteEquipTick()'), end=source.indexOf('  function remoteMercRoleTick()',start);
  const item=hash=>({getAttribute:n=>({'data-hash':hash,'data-basis':'6-1'})[n] || ''});
  let state, result, drags=0;
  const inv={querySelectorAll:()=>[item('one'),item('two')]};
  const context={ get state(){return state;}, Date:{now:()=>1000}, mod:'overview', params:new URLSearchParams('doll=6&sh=mock'),
    document:{querySelector:s=>s==='#inv'?inv:null,querySelectorAll:()=>[]},location:{href:'https://example.test/'},URL,
    visible:()=>true,save(){},log(){},dragFood(){drags++;},finishRemoteTx:(...args)=>{result=args;return false;} };
  const tick=vm.runInNewContext(`${source.slice(start,end)}\nremoteEquipTick`,context);
  state={remoteEquipTx:{cmdId:'a',doll:'6',hash:'missing',basis:'6-1',bag:1,at:1000}};
  assert.equal(tick(),false);
  assert.match(result[3],/no encontrado/);
  state={remoteEquipTx:{cmdId:'b',doll:'6',basis:'6-1',bag:1,at:1000}};
  assert.equal(tick(),false);
  assert.match(result[3],/Varios objetos/);
  assert.equal(drags,0);
});

test('no confunde mercenario visible con gladiador cuando la URL no tiene doll', () => {
  const source=fragments[3], start=source.indexOf('  function remoteEquipTick()'), end=source.indexOf('  function remoteMercRoleTick()',start);
  let destination='', drags=0;
  const state={remoteEquipTx:{cmdId:'equip',doll:'1',basis:'6-1',at:10000}};
  const context={state,Date:{now:()=>10000},mod:'overview',params:new URLSearchParams('sh=mock'),
    document:{querySelector:s=>s==='#doll'?{value:'2'}:null},
    location:{href:'https://example.test/',assign:url=>{destination=url;}},URL,save(){},
    dragFood(){drags++;},finishRemoteTx(){throw new Error('No debe finalizar');}};
  const tick=vm.runInNewContext(`${source.slice(start,end)}\nremoteEquipTick`,context);
  assert.equal(tick(),true);
  assert.match(destination,/doll=1/);
  assert.equal(drags,0);
});

test('heartbeats simultáneos no envían ni borran dos veces la misma tanda', async () => {
  const source = fragments.at(-1);
  const start = source.indexOf('    async function sendRemoteHeartbeat()');
  const end = source.indexOf('    async function sendRemoteHeartbeatOnce()', start);
  assert.ok(start >= 0 && end > start);
  let release, calls = 0;
  const context = { sendRemoteHeartbeatOnce: () => { calls++; return new Promise(resolve => { release = resolve; }); } };
  const send = vm.runInNewContext(`let remoteHeartbeatBusy = false;\n${source.slice(start, end)}\nsendRemoteHeartbeat`, context);
  const first = send();
  await send();
  assert.equal(calls, 1);
  release(); await first;
  const next = send();
  assert.equal(calls, 2);
  release(); await next;
});

test('confirmación pendiente sobrevive a fallo de red y se elimina solo tras aceptación', async () => {
  const source = fragments.at(-1);
  const start = source.indexOf('    async function pollRemoteCommands()');
  const end = source.indexOf('    setTimeout(() => { captureLocalPassiveTelemetry()', start);
  assert.ok(start >= 0 && end > start);
  const state = { pendingGuildAcks: [{ id: 'cmd-1', ok: false, detail: 'No confirmado', data: { uncertain: true } }] };
  let accept = false;
  const context = {
    state, remoteCfg: { enabled: true, botId: 'bot-2' }, ownerActive: true, verified: () => true,
    ackRemoteCommand: async () => accept, save: () => {},
    remoteApiBase: 'http://localhost', host: 's64-es.example', accountName: 'Prueba',
    fetch: async () => ({ ok: true, json: async () => ({ commands: [] }) }),
    AbortSignal, URL, encodeURIComponent,
  };
  const poll = vm.runInNewContext(`let remoteBusy = false;\n${source.slice(start, end)}\npollRemoteCommands`, context);
  await poll();
  assert.equal(state.pendingGuildAcks.length, 1);
  accept = true;
  await poll();
  assert.equal(state.pendingGuildAcks.length, 0);
});

test('escaneo remoto atascado libera el planificador y comunica fallo', async () => {
  const source = fragments.at(-1);
  const start = source.indexOf('    function runRemoteScanStep()');
  const end = source.indexOf('    function remoteIdentityVisible()', start);
  assert.ok(start >= 0 && end > start);
  let now = 100000;
  const state = { remoteScanQueue: ['doll:2'], remoteScanAck: { id: 'scan-1' } };
  const acknowledgements = [];
  let heartbeats = 0;
  const context = {
    state, window: {}, remoteCfg: { enabled: true }, ownerActive: true,
    verified: () => true, captcha: () => false, captureLocalPassiveTelemetry: () => {},
    mod: 'overview', sub: '', params: new URLSearchParams(),
    document: { querySelector: () => null }, location: { href: 'https://example.test/' },
    Date: { now: () => now }, save: () => {}, log: () => {},
    ackRemoteCommand: async (...args) => acknowledgements.push(args),
    sendRemoteHeartbeat: async () => { heartbeats++; },
    setTimeout: () => {}, URL,
  };
  const tick = vm.runInNewContext(`${source.slice(start, end)}\nrunRemoteScanStep`, context);
  assert.equal(tick(), true);
  now += 60001;
  assert.equal(tick(), false);
  assert.equal(state.remoteScanQueue, undefined);
  assert.equal(state.remoteScanAck, undefined);
  assert.match(state.remoteScanProblem, /no avanzó/);
  assert.equal(heartbeats, 1);
  assert.equal(acknowledgements.length, 1);
  assert.equal(acknowledgements[0][0], 'scan-1');
  assert.equal(acknowledgements[0][1], false);
});

test('el perfil remoto guardado conserva todos los slots válidos tras recargar', () => {
  const source = fragments.at(-1);
  const start = source.indexOf('    let remoteCfg =');
  const end = source.indexOf('    const saveRemoteCfg', start);
  assert.ok(start >= 0 && end > start);
  const load = id => vm.runInNewContext(`${source.slice(start, end)}\nremoteCfg.botId`, {
    localStorage: { getItem: () => JSON.stringify({ enabled: true, botId: id }) },
    remotePrefKey: 'test',
  });
  for (let id = 2; id <= 17; id++) assert.equal(load(`bot-${id}`), `bot-${id}`);
  for (const id of ['bot-1', 'bot-18', 'bot-02']) assert.equal(load(id), 'bot-2');
});

test('remoteControl es opcional por defecto y se serializa en enlaces de instalación', () => {
  assert.equal(normalizeBuildConfig(DEFAULT_CONFIG, catalog).remoteControl, false);
  const enabled = { ...DEFAULT_CONFIG, remoteControl: true };
  assert.equal(normalizeBuildConfig(enabled, catalog).remoteControl, true);

  const search = configToSearch(enabled);
  assert.equal(search.get('remoteControl'), '1');
  const parsed = searchToConfig(search);
  assert.equal(parsed.remoteControl, true);
  assert.equal(normalizeBuildConfig(parsed, catalog).remoteControl, true);

  assert.equal(searchToConfig(configToSearch(DEFAULT_CONFIG)).remoteControl, false);
  assert.throws(() => searchToConfig(new URLSearchParams('v=1&modules=missions&level=20&region=%C3%81frica&remoteControl=bad')), /control remoto/);
});

test('espera remota admite todos los módulos apagados y mantiene la validación sin control remoto', () => {
  const modules=Object.fromEntries(Object.keys(DEFAULT_CONFIG.modules).map(key=>[key,false]));
  const config={...DEFAULT_CONFIG,modules,remoteControl:true};
  const standby=normalizeBuildConfig(config,catalog);
  assert.equal(standby.remoteControl,true);
  assert.ok(Object.values(standby.modules).every(value=>value===false));
  assert.throws(()=>normalizeBuildConfig({...config,remoteControl:false},catalog),/al menos un módulo/);
});

test('el userscript generado incluye la configuración remoteControl solo cuando se activa', () => {
  const cfgOn = normalizeBuildConfig({ ...DEFAULT_CONFIG, remoteControl: true }, catalog);
  const scriptOn = buildUserscript(cfgOn, fragments);
  assert.ok(scriptOn.includes('"remoteControl":true'));

  const cfgOff = normalizeBuildConfig(DEFAULT_CONFIG, catalog);
  const scriptOff = buildUserscript(cfgOff, fragments);
  assert.ok(scriptOff.includes('"remoteControl":false'));
});

test('captura IDs de mensajes de subasta sin atribuirles un objeto',async()=>{
 const source=fragments.at(-1),start=source.indexOf('    function runRemoteScanStep()'),end=source.indexOf('    function remoteIdentityVisible()',start),state={remoteScanQueue:['auction_messages'],remoteScanAck:{id:'scan-1',pages:['auction_messages']}},acks=[];
 const boxes=[{id:'',querySelector:()=>null},{id:'message100',querySelector:()=>({textContent:'Has ganado una subasta.'})},{id:'message99',querySelector:()=>({textContent:'Te han sobrepujado en una subasta.'})}];
 const ctx={state,window:{},remoteCfg:{enabled:true},ownerActive:true,verified:()=>true,captcha:()=>false,captureLocalPassiveTelemetry:()=>{},mod:'messages',sub:'messageShow',params:new URLSearchParams('folder=0'),document:{querySelector:()=>null,querySelectorAll:s=>s==='#content .message_box'?boxes:[]},location:{href:'https://example.test/'},Date,Number,Set,Map,JSON,save(){},log(){},ackRemoteCommand:async(...a)=>acks.push(a),sendRemoteHeartbeat:async()=>{},setTimeout(){},URL};
 const tick=vm.runInNewContext(`${source.slice(start,end)}\nrunRemoteScanStep`,ctx);tick();await new Promise(r=>setImmediate(r));assert.equal(acks.length,1);assert.equal(acks[0][1],true);assert.deepEqual(JSON.parse(JSON.stringify(acks[0][3].auctionMessages.entries)),[{id:'100',won:true},{id:'99',won:false}]);
});

test('remoteAuctionBidTick filtra primero por categoría basis y recurre a itemType=0 si no aparece', () => {
  const market = fragments[3];
  const start = market.indexOf('  function remoteAuctionBidTick()');
  const end = market.indexOf('  function remoteEquipTick()', start);
  const dests = [];
  const finishCalls = [];
  const state = { remoteAuctionBidTx: { cmdId: 'bid-1', auctionId: '555', ttype: 'gladiator', basis: '6-1', maxBid: 5000, at: Date.now() } };
  const ctx = {
    state, mod: 'overview', params: new URLSearchParams('sh=abc'), Date, Number, String, JSON,
    document: { querySelector: () => null },
    location: { assign: url => dests.push(url), href: 'https://s65-es.gladiatus.gameforge.com/game/index.php' },
    save: () => {}, visible: () => true, goldBalance: () => 50000, localStorage: { getItem: () => null }, KEY: 'k',
    finishRemoteTx: (...a) => { finishCalls.push(a); return false; },
  };
  const fn = vm.runInNewContext(`${market.slice(start, end)}\nremoteAuctionBidTick`, ctx);
  assert.equal(fn(), true);
  assert.match(dests[0], /itemType=6/);
  ctx.mod = 'auction';
  ctx.params = new URLSearchParams('mod=auction&itemType=6&itemQuality=-1&sh=abc');
  assert.equal(fn(), true);
  assert.equal(state.remoteAuctionBidTx.triedAllTypes, true);
  assert.equal(finishCalls.length, 0);
  state.lastNavigationAt = 0;
  assert.equal(fn(), true);
  assert.match(dests[1], /itemType=0/);
});

test('remoteEquipTick recurre a otro baúl para desequipar y recarga overview al encadenar cola', () => {
  const market = fragments[3];
  const fStart = market.indexOf('  function finishRemoteTx(');
  const fEnd = market.indexOf('  function remotePackageFail(', fStart);
  const eStart = market.indexOf('  function remoteEquipTick()');
  const eEnd = market.indexOf('  function remoteMercRoleTick()', eStart);
  assert.ok(fStart >= 0 && fEnd > fStart && eStart >= 0 && eEnd > eStart);

  let now = 1000000;
  let activeBag = '512';
  let eqInChar = true;
  let newInBag512 = true;
  const dragged = [];
  const dests = [];
  const state = {
    remoteEquipTx: { cmdId: 'eq-1', doll: '6', bag: 1, slot: '6', basis: '6-1', hash: 'h-new', at: now },
    remoteEquipQueue: [{ cmdId: 'eq-2', doll: '6', bag: 1, slot: '2', basis: '4-6', hash: 'h-helm' }],
  };
  const makeEl = (attrs, parentSlot = null) => ({
    getAttribute: k => attrs[k] ?? null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 32, height: 32 }),
    closest: s => (parentSlot && s.includes(parentSlot) ? {} : null),
    querySelector: () => null,
  });
  const newItem = makeEl({ 'data-hash': 'h-new', 'data-basis': '6-1', 'data-content-type': '48', 'data-level': '10' });
  const oldItem = makeEl({ 'data-hash': 'h-old', 'data-basis': '6-7', 'data-container-number': '6' }, '6');
  const bagTabs = ['512', '513'].map(bn => ({
    getAttribute: k => (k === 'data-bag-number' ? bn : null),
    classList: { contains: c => c === 'current' && activeBag === bn },
    click: () => { activeBag = bn; },
  }));
  const dropZone = {
    getAttribute: k => (k === 'data-content-type-accept' ? '48' : null),
    querySelector: s => (eqInChar && s.includes('.ui-draggable') ? oldItem : null),
  };
  const inv = {
    offsetWidth: 256, offsetHeight: 160,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 256, height: 160 }),
    querySelectorAll: () => (activeBag === '512' ? (newInBag512 ? [newItem] : []) : (!eqInChar ? [oldItem] : [])),
  };
  const ctx = {
    state, mod: 'overview', params: new URLSearchParams('doll=6&sh=abc'),
    Date: { now: () => now }, Number, String, Array, Boolean, JSON, Math, RegExp, URL, encodeURIComponent,
    document: {
      querySelector: s => {
        if (s === '#doll') return { value: '6' };
        if (s === '#inv') return inv;
        if (s.includes('data-container-number="6"') && s.includes('.ui-droppable')) return dropZone;
        if (s.includes('data-container-number="6"') && s.includes('.ui-draggable')) return eqInChar ? oldItem : null;
        return null;
      },
      querySelectorAll: s => {
        if (s === '#inventory_nav a[data-bag-number]') return bagTabs;
        if (s.includes('#char .ui-draggable')) {
          if (!eqInChar && !newInBag512) return [makeEl({ 'data-hash': 'h-new', 'data-basis': '6-1', 'data-container-number': '6' }, '6')];
          return eqInChar ? [oldItem] : [];
        }
        return [];
      },
    },
    location: { assign: u => dests.push(u), href: 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=overview&doll=6&sh=abc' },
    save: () => {}, log: () => {}, visible: () => true,
    repairFreeRect: (_inv, _size, bag) => (bag === '513' ? { left: 0, top: 0, width: 32, height: 32 } : null),
    dragFood: (el, target) => {
      dragged.push({ hash: el.getAttribute('data-hash'), toDropZone: target === dropZone });
      if (el === oldItem) eqInChar = false;
      if (el === newItem) newInBag512 = false;
      return true;
    },
  };
  const { finishRemoteTx, remoteEquipTick } = vm.runInNewContext(
    `${market.slice(fStart, fEnd)}\n${market.slice(eStart, eEnd)}\n({ finishRemoteTx, remoteEquipTick })`,
    ctx,
  );
  ctx.finishRemoteTx = finishRemoteTx;

  assert.equal(remoteEquipTick(), true);
  now += 2600;
  assert.equal(remoteEquipTick(), true);
  assert.equal(activeBag, '513');
  assert.equal(state.remoteEquipTx.unequipTargetBag, '513');
  now += 1300;
  assert.equal(remoteEquipTick(), true);
  assert.equal(dragged[0].hash, 'h-old');
  assert.equal(remoteEquipTick(), true);
  assert.equal(state.remoteEquipTx.unequipSlotDone, true);
  assert.equal(remoteEquipTick(), true);
  assert.equal(activeBag, '512');
  now += 1100;
  assert.equal(remoteEquipTick(), true);
  assert.equal(dragged[1].hash, 'h-new');
  assert.equal(dragged[1].toDropZone, true);
  assert.equal(remoteEquipTick(), false);
  assert.equal(state.remoteEquipTx.cmdId, 'eq-2');
  assert.equal(state.remoteEquipTx.needsOverviewReload, true);
  assert.equal(remoteEquipTick(), true);
  assert.match(dests[0], /mod=overview&doll=6/);
  assert.equal(state.remoteEquipTx.needsOverviewReload, undefined);
});

test('remoteEquipTick espera a que #inv cambie de baúl antes de buscar objeto tras desequipar', () => {
  const market = fragments[3];
  const eStart = market.indexOf('  function remoteEquipTick()');
  const eEnd = market.indexOf('  function remoteMercRoleTick()', eStart);
  assert.ok(eStart >= 0 && eEnd > eStart);

  let now = 2000000;
  let staleDom = true;
  const finishCalls = [];
  const state = {
    remoteEquipTx: { cmdId: 'eq-wait', doll: '1', bag: 2, slot: '6', basis: '6-1', hash: 'h-want', unequipSlotDone: true, at: now },
  };
  const makeEl = attrs => ({
    getAttribute: k => attrs[k] ?? null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 32, height: 32 }),
    closest: () => null,
    querySelector: () => null,
  });
  const staleItem = makeEl({ 'data-hash': 'h-old', 'data-container-number': '512', 'data-basis': '6-7' });
  const wantItem = makeEl({ 'data-hash': 'h-want', 'data-container-number': '513', 'data-basis': '6-1', 'data-content-type': '48', 'data-level': '15' });
  const dropZone = { getAttribute: k => (k === 'data-content-type-accept' ? '48' : null), querySelector: () => null };
  const bagTabs = ['512', '513'].map(bn => ({
    getAttribute: k => (k === 'data-bag-number' ? bn : null),
    classList: { contains: c => c === 'current' && bn === '513' },
    click: () => {},
  }));
  const inv = {
    offsetWidth: 256, offsetHeight: 160,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 256, height: 160 }),
    querySelectorAll: () => (staleDom ? [staleItem] : [wantItem]),
  };
  let dragged = false;
  const ctx = {
    state, mod: 'overview', params: new URLSearchParams('doll=1&sh=abc'),
    Date: { now: () => now }, Number, String, Array, Boolean, JSON, Math, RegExp, URL, encodeURIComponent,
    document: {
      querySelector: s => (s === '#doll' ? { value: '1' } : s === '#inv' ? inv : s.includes('.ui-droppable') ? dropZone : null),
      querySelectorAll: s => (s === '#inventory_nav a[data-bag-number]' ? bagTabs : []),
    },
    location: { assign: () => {}, href: 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=overview&doll=1&sh=abc' },
    save: () => {}, log: () => {}, visible: () => true, repairFreeRect: () => null,
    dragFood: () => { dragged = true; return true; },
    finishRemoteTx: (...a) => { finishCalls.push(a); return false; },
  };
  state.remoteEquipTx.bagSwitchAt = now - 1100;
  const fn = vm.runInNewContext(`${market.slice(eStart, eEnd)}\nremoteEquipTick`, ctx);
  assert.equal(fn(), true);
  assert.equal(finishCalls.length, 0);
  staleDom = false;
  assert.equal(fn(), true);
  assert.equal(dragged, true);
});

test('remoteEquipTick tras unequip_confirmed en el mismo baúl busca y equipa la pieza en el siguiente tick', () => {
  const market = fragments[3];
  const eStart = market.indexOf('  function remoteEquipTick()');
  const eEnd = market.indexOf('  function remoteMercRoleTick()', eStart);
  assert.ok(eStart >= 0 && eEnd > eStart);

  const now = 3000000;
  let oldEquipped = true;
  let newInBag = true;
  const dragged = [];
  const finishCalls = [];
  const state = {
    remoteEquipTx: { cmdId: 'eq-same-bag', doll: '4', bag: 3, slot: '7', basis: '6-3', hash: 'h-new', at: now },
  };
  const makeEl = (attrs, slotParent = null) => ({
    getAttribute: k => attrs[k] ?? null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 32, height: 32 }),
    closest: s => (slotParent && s.includes(slotParent) ? {} : null),
    querySelector: () => null,
  });
  const oldEl = makeEl({ 'data-hash': 'h-old', 'data-basis': '6-1', 'data-container-number': '7' }, '7');
  const newEl = makeEl({ 'data-hash': 'h-new', 'data-basis': '6-3', 'data-container-number': '514', 'data-content-type': '48', 'data-level': '11' });
  const dropZone = {
    getAttribute: k => (k === 'data-content-type-accept' ? '48' : null),
    querySelector: s => (oldEquipped && s.includes('.ui-draggable') ? oldEl : null),
  };
  const bagTabs = ['512', '514'].map(bn => ({
    getAttribute: k => (k === 'data-bag-number' ? bn : null),
    classList: { contains: c => c === 'current' && bn === '514' },
    click: () => {},
  }));
  const inv = {
    offsetWidth: 256, offsetHeight: 160,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 256, height: 160 }),
    querySelectorAll: () => {
      const list = [];
      if (newInBag) list.push(newEl);
      if (!oldEquipped) list.push(oldEl);
      return list;
    },
  };
  const ctx = {
    state, mod: 'overview', params: new URLSearchParams('doll=4&sh=abc'),
    Date: { now: () => now }, Number, String, Array, Boolean, JSON, Math, RegExp, URL, encodeURIComponent,
    document: {
      querySelector: s => (s === '#doll' ? { value: '4' } : s === '#inv' ? inv : s.includes('data-container-number="7"') && s.includes('.ui-droppable') ? dropZone : null),
      querySelectorAll: s => {
        if (s === '#inventory_nav a[data-bag-number]') return bagTabs;
        if (s.includes('#char .ui-draggable')) return oldEquipped ? [oldEl] : [];
        return [];
      },
    },
    location: { assign: () => {}, href: 'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=overview&doll=4&sh=abc' },
    save: () => {}, log: () => {}, visible: () => true,
    repairFreeRect: () => ({ left: 64, top: 0, width: 32, height: 32 }),
    dragFood: (el, target) => {
      dragged.push({ hash: el.getAttribute('data-hash'), toDropZone: target === dropZone });
      if (el === oldEl) oldEquipped = false;
      if (el === newEl) newInBag = false;
      return true;
    },
    finishRemoteTx: (...a) => { finishCalls.push(a); return false; },
  };
  const fn = vm.runInNewContext(`${market.slice(eStart, eEnd)}\nremoteEquipTick`, ctx);
  assert.equal(fn(), true);
  assert.equal(dragged[0].hash, 'h-old');
  assert.equal(fn(), true);
  assert.equal(state.remoteEquipTx.unequipSlotDone, true);
  assert.equal(finishCalls.length, 0);
  assert.equal(fn(), true);
  assert.equal(dragged[1].hash, 'h-new');
  assert.equal(dragged[1].toDropZone, true);
  assert.equal(finishCalls.length, 0);
});
