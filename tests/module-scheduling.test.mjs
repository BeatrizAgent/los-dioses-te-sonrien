import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const combat = readFileSync(new URL('../src/bot/50-combat-and-arena.js', import.meta.url), 'utf8');
const pveSource = readFileSync(new URL('../src/bot/40-popup-and-pve.js', import.meta.url), 'utf8');
const pve = pveSource.slice(pveSource.indexOf('  function pveTick()'), pveSource.indexOf('  function cooldownSeconds(text)'));

test('PvE continúa después de un combate cuando Arena está desactivada', () => {
  const link = { textContent: 'Zona', getAttribute: () => '/game/index.php?mod=location&loc=1' };
  const bar = { textContent: '0:00', querySelector: () => link };
  let navigated = false;
  const state = { lastAction: 'pve', lastPveAt: 0 };
  const context = { state, Date, URL, Number, String, params: new URLSearchParams('mod=overview'), mod: 'overview',
    location: { href: 'https://s1-es.gladiatus.gameforge.com/game/index.php?mod=overview', origin: 'https://s1-es.gladiatus.gameforge.com' },
    BUILD_CONFIG: { playerLevel: 20, modules: { expedition: true, arenaCircus: false }, expedition: { area: { id: 'zone', name: 'Zona', entryLevel: 20 } } },
    document: { querySelector: s => s==='#header_values_level' ? {textContent:'20'} : s.includes('points_value') ? { textContent: '1' } : s.includes('cooldown_bar') ? bar : null, querySelectorAll: () => [link] },
    visible: x => !!x, cooldownSeconds: () => 0, save() {}, log() {}, navigation() { navigated = true; return true; } };
  vm.runInNewContext(pve + '\npveTick()', context);
  assert.equal(navigated, true);
});

function runCombat(mod, state = {}) {
  const calls = [];
  const context = { state: { running: true, ...state }, ownerActive: true, mod, sub: '', params: new URLSearchParams(), Date, Number,
    BUILD_CONFIG: { modules: { missions: true, arenaCircus: false } },
    document: { querySelector: s => s.includes('mod=quests') ? {} : null, querySelectorAll: () => [] },
    visible: () => false, captcha: () => false, verified: () => true, lootTick: () => false, pveStallTick: () => false, updateMessage: message => { context.state.message=message; },
    healthReading: () => ({ current: 100, maximum: 100 }), goldTick: () => false, pveTick: () => { calls.push('pve'); return false; },
    questTick: () => calls.push('quest'), navigation: () => { calls.push('navigation'); return true; }, save() {}, log() {} };
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()')) + '\ncombatTick()', context);
  return { calls, state: context.state };
}

test('una forja solicitada ejecuta su ciclo con el bot general pausado',()=>{
 let calls=0;const state={running:false,forgeRecoveryTx:{stage:'scanBefore'}};
 const context={state,ownerActive:true,BUILD_CONFIG:{modules:{}},captcha:()=>false,verified:()=>true,safeForgeRecoveryTick:()=>{calls++;return true;},Date,Number,save(){}};
 vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
 assert.equal(calls,1);assert.equal(state.running,false);
});
test('espera remota permanece activa sin iniciar misiones ni navegación',()=>{
 const calls=[],state={running:true};
 const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,
   BUILD_CONFIG:{remoteControl:true,bot24h:false,modules:{arenaCircus:false,missions:false,healing:false,expedition:false,dungeon:false,smelting:false,foodSale:false,auction:false}},
   document:{querySelector:()=>null,querySelectorAll:()=>[]},visible:()=>false,captcha:()=>false,verified:()=>true,
   lootTick:()=>{calls.push('loot');return false;},pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),goldTick:()=>false,
   pveTick:()=>{calls.push('pve');return false;},navigation:()=>{calls.push('navigation');return true;},
   updateMessage:message=>{state.message=message;},save(){},log(){}};
 vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
 assert.deepEqual(calls,[]);assert.equal(state.running,true);assert.equal(state.message,'En espera de órdenes del gestor.');
});

test('misiones tiene prioridad +1 sobre PvE y Arena al visitar Panteón', () => {
  assert.deepEqual(runCombat('overview').calls, ['navigation']);
  const first = runCombat('quests');
  assert.deepEqual(first.calls, ['quest', 'pve']);
  assert.deepEqual(runCombat('quests', { lastQuestVisit: first.state.lastQuestVisit }).calls, ['pve']);
});

test('misiones pendientes en Panteón no cambian de trabajo a fundición ni PvE antes de confirmar', () => {
  const calls = [], state = { running: true, pending: { kind: 'accept', title: 'Prueba', at: Date.now() } };
  const context = { state, ownerActive: true, mod: 'quests', sub: '', params: new URLSearchParams(), Date, Number,
    BUILD_CONFIG: { smeltFirst: true, modules: { missions: true, smelting: true, expedition: true, arenaCircus: true } },
    document: { querySelector: () => null, querySelectorAll: () => [] }, visible: () => false, captcha: () => false, verified: () => true,
    lootTick: () => false, pveStallTick: () => false, healthReading: () => ({ current: 100, maximum: 100 }), goldTick: () => false,
    safeSmeltingTick: () => { calls.push('smelt'); return true; },
    pveTick: () => { calls.push('pve'); return true; },
    questTick: () => calls.push('quest'), checkTurmaParticipation: () => false, navigation: () => { calls.push('nav'); return true; },
    save() {}, log() {} };
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()')) + '\ncombatTick()', context);
  assert.deepEqual(calls, ['quest']);
});

test('sin enlace de Circo, misiones cede paso a PvE y no se repite cada ciclo', () => {
  const calls=[], state={running:true};
  const context={state,ownerActive:true,mod:'quests',sub:'',params:new URLSearchParams(),Date,Number,
    BUILD_CONFIG:{modules:{missions:true,arenaCircus:true}},
    document:{querySelector:()=>null,querySelectorAll:()=>[]},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,
    healthReading:()=>({current:100,maximum:100}),goldTick:()=>false,pveTick:()=>{calls.push('pve');return true;},
    questTick:()=>calls.push('quest'),checkTurmaParticipation:()=>false,navigation:()=>false,save(){},log(){}};
  vm.createContext(context);vm.runInContext(combat.slice(combat.indexOf('  function combatTick()')),context);
  context.combatTick();context.combatTick();
  assert.deepEqual(calls,['quest','pve','pve']);
});

test('temporizadores de Arena ausentes permiten visitar misiones', () => {
  const calls=[],state={running:true};
  const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,
    BUILD_CONFIG:{modules:{missions:true,arenaCircus:true}},ID:'identity',sessionStorage:{getItem:()=>JSON.stringify({at:Date.now()})},
    document:{querySelector:s=>s.includes('mod=quests')?{}:null,querySelectorAll:()=>[]},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,
    healthReading:()=>({current:100,maximum:100}),goldTick:()=>false,pveTick:()=>false,checkTurmaParticipation:()=>false,cooldownSeconds:()=>null,
    navigation:(_link,purpose)=>{calls.push(purpose);return true;},save(){},log(){}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
  assert.deepEqual(calls,['Revisando misiones del Panteón.']);
});

test('con más de 6 módulos activos, entrenamiento y autoventa ceden paso a mazmorra lista', () => {
  const calls = [];
  const bars = {
    '#cooldown_bar_dungeon': { textContent: '0:00' },
    '#dungeonpoints_value': { textContent: '12 / 12' },
  };
  const state = { running: true, lastQuestVisit: Date.now() - 90000, packageCollectAt: Date.now() + 60000 };
  const context = {
    state, ownerActive: true, mod: 'packages', sub: '', params: new URLSearchParams(), Date, Number,
    BUILD_CONFIG: { modules: { arenaCircus: true, missions: true, healing: true, expedition: true, dungeon: true, smelting: true, auction: true, training: true, autoSell: true }, training: { trainFirst: false } },
    document: { querySelector: s => bars[s] || (s.includes('mod=quests') ? {} : null), querySelectorAll: () => [] },
    visible: () => false, captcha: () => false, verified: () => true, lootTick: () => false, pveStallTick: () => false,
    healthReading: () => ({ current: 1000, maximum: 1000 }), cooldownSeconds: s => (s === '0:00' ? 0 : 10),
    goldTick: () => false, packageFoodTick: () => false, safeSmeltingTick: () => { calls.push('smelt'); return true; },
    auctionTick: () => { calls.push('auction'); return true; },
    safeTrainingTick: () => { calls.push('training'); return true; },
    safeAutoSellTick: () => { calls.push('autoSell'); return true; },
    checkTurmaParticipation: () => false,
    pveTick: () => { calls.push('pve'); return true; },
    navigation: (_link, purpose) => { calls.push(purpose); return true; },
    save() {}, log() {},
  };
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()')) + '\ncombatTick()', context);
  assert.deepEqual(calls, ['pve']);
});

test('búsqueda de alimento aplazada no bloquea oro', () => {
  const calls=[],state={running:true,foodSupportNeeded:true,foodBuyRetryAt:Date.now()+60000};
  const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,
    BUILD_CONFIG:{modules:{guildGold:true,foodMarket:true}},
    document:{querySelector:()=>null,querySelectorAll:()=>[]},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,
    healthReading:()=>({current:100,maximum:100}),goldBalance:()=>500000,goldTick:pending=>{calls.push(pending?'pendiente':'oro');return !pending;},
    foodMarketTick:()=>{throw Error('alimento aplazado');},save(){},log(){}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
  assert.deepEqual(calls,['pendiente','oro']);
});

test('apoyo de comida antiguo no bloquea oro si el módulo de comida está desactivado', () => {
  const calls=[],state={running:true,foodSupportNeeded:true};
  const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,
    BUILD_CONFIG:{modules:{guildGold:true,foodMarket:false}},document:{querySelector:()=>null},visible:()=>false,
    captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),
    goldTick:pending=>{calls.push(pending?'pendiente':'oro');return !pending;},save(){},log(){}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
  assert.deepEqual(calls,['pendiente','oro']);
});

test('vida baja aplazada no inicia recogida periódica de utilizables', () => {
  const state={running:true,healSkipUntil:Date.now()+60000};let collected=false;
  const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,
    BUILD_CONFIG:{modules:{healing:true}},document:{querySelector:()=>null},visible:()=>false,
    captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:10,maximum:100}),goldTick:()=>false,
    packageFoodTick:()=>{collected=true;return true;},save(){},log(){}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
  assert.equal(collected,false);assert.equal(state.packageCollectTrip,undefined);assert.match(state.message,/Vida baja/);
});

test('reparación recuperable tiene prioridad sobre lectura de fundición',()=>{
 const calls=[],state={running:true,repairTx:{blocked:true},smeltTx:{stage:'search'}};
 const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,BUILD_CONFIG:{modules:{repair:true}},document:{querySelector:()=>null},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),goldTick:()=>false,safeRepairTick:()=>{calls.push('repair');return true;},safeSmeltingTick:()=>{calls.push('smelt');return true;},save(){},log(){}};
 vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);assert.deepEqual(calls,['repair']);
});
test('una puja pendiente se comprueba antes de iniciar otro ciclo',()=>{
 const calls=[],state={running:true,auctionTx:{at:Date.now()}};
 const context={state,ownerActive:true,mod:'auction',sub:'',params:new URLSearchParams(),Date,Number,BUILD_CONFIG:{modules:{auction:false,expedition:true}},document:{querySelector:()=>null},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),goldTick:()=>false,auctionTick:only=>{calls.push(only);return true;},pveTick:()=>{calls.push('pve');return true;},save(){},log(){}};
 vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);assert.deepEqual(calls,[true]);
});
test('fundición con pago pendiente queda intacta mientras hay reparación',()=>{
 const calls=[],state={running:true,repairTx:{blocked:true},smeltTx:{stage:'rent'}};
 const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,BUILD_CONFIG:{modules:{repair:true}},document:{querySelector:()=>null},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),goldTick:()=>false,safeRepairTick:()=>{calls.push('repair');return true;},safeSmeltingTick:()=>{calls.push('smelt');return true;},save(){},log(){}};
 vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);assert.deepEqual(calls,['repair']);assert.equal(state.smeltTx.stage,'rent');
});
test('reparación bloqueada mantiene detenida la cola aunque no pueda reanudarse',()=>{
 const calls=[],state={running:true,repairTx:{blocked:true},smeltTx:{stage:'search'}};
 const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,BUILD_CONFIG:{modules:{repair:true}},document:{querySelector:()=>null},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),safeRepairTick:()=>{calls.push('repair');return false;},safeSmeltingTick:()=>{calls.push('smelt');return true;},goldTick:()=>{calls.push('gold');return false;},pveTick:()=>{calls.push('pve');return false;},save(){},log(){}};
 vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);assert.deepEqual(calls,['repair']);
});
test('editor abierto detiene la cola sin cambiar el estado activo o pausado',()=>{
 for(const running of [true,false]) {
  const state={running},calls=[];
  const c={window:{__GLADIBOT_DASHBOARD_OPEN__:true},state,ownerActive:true,captcha:()=>{calls.push('captcha');return false;}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',c);
  assert.equal(state.running,running);assert.deepEqual(calls,[]);
 }
});

test('espera en página actual cuando arena y circo están en enfriamiento', () => {
  const state={running:true};let navigations=0,message='';
  const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,ID:'id',
    sessionStorage:{getItem:()=>JSON.stringify({at:Date.now()})},BUILD_CONFIG:{modules:{arenaCircus:true}},
    document:{querySelector:s=>s==='#cooldown_bar_arena'?{textContent:'0:20'}:s==='#cooldown_bar_ct'?{textContent:'0:30'}:null},
    visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),
    goldTick:()=>false,checkTurmaParticipation:()=>false,pveTick:()=>false,cooldownSeconds:s=>s==='0:20'?20:30,
    navigation:()=>{navigations++;return true;},updateMessage:m=>{message=m;},save(){},log(){}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
  assert.equal(navigations,0);assert.match(message,/20 s/);
});
test('navega solo al modo PvP seleccionado y no comprueba participación de Turma cuando está apagado',()=>{
 for (const [pvp,expected] of [[{arena:true,turma:false},'Arena'],[{arena:false,turma:true},'Circo']]) {
  const calls=[],state={running:true};
  const c={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,ID:'id',sessionStorage:{getItem:()=>JSON.stringify({at:Date.now()})},
   BUILD_CONFIG:{modules:{arenaCircus:true},pvp},document:{querySelector:s=>s.includes('cooldown_bar')?{textContent:'0:00'}:null},visible:x=>!!x,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,healthReading:()=>({current:100,maximum:100}),
   goldTick:()=>false,checkTurmaParticipation:()=>{calls.push('check');return false;},pveTick:()=>false,cooldownSeconds:()=>0,navigateProvinciarum:type=>{calls.push('Abriendo '+(type==='2'?'Arena':'Circo'));return true;},save(){},log(){}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',c);
  assert.equal(calls.some(x=>x.includes('Abriendo '+expected)),true);
  assert.equal(calls.includes('check'),pvp.turma);
 }
});

test('vida baja con curación aplazada permite misiones pero no inicia PvE', () => {
  const calls=[],state={running:true,healSkipUntil:Date.now()+60000,packageCollectAt:Date.now()+60000};
  const context={state,ownerActive:true,mod:'overview',sub:'',params:new URLSearchParams(),Date,Number,
    BUILD_CONFIG:{modules:{missions:true,arenaCircus:true,healing:true}},
    document:{querySelector:s=>s.includes('mod=quests')?{}:null,querySelectorAll:()=>[]},visible:()=>false,captcha:()=>false,verified:()=>true,lootTick:()=>false,pveStallTick:()=>false,
    healthReading:()=>({current:1000,maximum:10000}),goldTick:()=>false,pveTick:()=>{calls.push('pve');return true;},
    navigation:(_link,purpose)=>{calls.push(purpose);return true;},save(){},log(){}};
  vm.runInNewContext(combat.slice(combat.indexOf('  function combatTick()'))+'\ncombatTick()',context);
  assert.deepEqual(calls,['Revisando misiones mientras recupero vida.']);assert.equal(state.running,true);
});


test('Arena disponible sin atacar no impide expediciones indefinidamente',()=>{
 let now=1000000,navigations=0;const area={id:'zone',name:'Zona',entryLevel:20};
 const link={textContent:'Zona',getAttribute:()=>'/game/index.php?mod=location&loc=1'},bar={textContent:'0:00',querySelector:()=>link};
 const state={lastAction:'pve',lastPveAt:now-60000};
 const c={state,Date:{now:()=>now},URL,Number,String,params:new URLSearchParams('mod=overview'),mod:'overview',location:{href:'https://s1-es.gladiatus.gameforge.com/game/index.php?mod=overview',origin:'https://s1-es.gladiatus.gameforge.com'},
 BUILD_CONFIG:{playerLevel:20,modules:{expedition:true,arenaCircus:true},expedition:{area}},document:{querySelector:s=>s==='#header_values_level'?{textContent:'20'}:s.includes('points_value')?{textContent:'1'}:s.includes('cooldown_bar')?bar:null,querySelectorAll:()=>[link]},visible:x=>!!x,cooldownSeconds:()=>0,save(){},log(){},navigation(){navigations++;return true;}};
 vm.createContext(c);vm.runInContext(pve,c);assert.equal(c.pveTick(),false);assert.equal(navigations,0);now+=31000;assert.equal(c.pveTick(),true);assert.equal(navigations,1);
});
