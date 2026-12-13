import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const source = await readFile(new URL('../src/bot/40-popup-and-pve.js', import.meta.url), 'utf8');
const pve = source.slice(source.indexOf('  function pveTick()'), source.lastIndexOf('\n'));
function run({mode='expedition', position=4, onclick=`attack(null, '7', ${position}, 0, '')`, name='Sumo Chaman', enemyName='Sumo Chamán', enemyId='', tooltipName='', visibleButton=true, disabled=false, fightCalls=[], reset=null, unknown=null, cancelAction='cancelDungeon', entered=false, entryDisabled=false, entryAction='/game/index.php?mod=dungeon&loc=7', points='10', city=false, countryHref='/game/index.php?mod=map&submod=country', dungeonId='dungeon-test', dungeonName='Mazmorra', dungeonAliases=[], instanceName=dungeonName, peers=[], areaId='gorge', areaName='El Desfiladero', areaAliases=[], linkName=areaName, territoryHref='', originMod='', unavailableArea=false}={}) {
  let clicks = [];
  const area={id:areaId,name:areaName,nameAliases:areaAliases,entryLevel:90};
  const areaLink={textContent:linkName,getAttribute:()=>'/game/index.php?mod=location&loc=7',visible:true};
  const dungeonLink={textContent:'Mazmorra',getAttribute:()=>'/game/index.php?mod=dungeon&loc=7',visible:true};
  const bar={textContent:'00:00',querySelector:()=>({visible:true,getAttribute:()=>'/game/index.php?mod=dungeon&loc=7'})};
  const button={getAttribute:()=>onclick,visible:visibleButton,disabled,outerHTML:'<button>Atacar</button>',click:()=>clicks.push('expedition')};
  const cancelForm={method:'post',getAttribute:()=>`/game/index.php?mod=dungeon&loc=7&action=${cancelAction}`,querySelector:(q)=>q.includes('dungeonId')?{value:'instance-1'}:{value:'opaque'}};
  const cancel={value:'Cancelar Mazmorra',visible:true,disabled:false,form:cancelForm,outerHTML:'<input>',click:()=>clicks.push('cancel')};
  const enter={visible:true,disabled:entryDisabled,value:'Avanzado',form:{method:'post',getAttribute:()=>entryAction},outerHTML:'<input>',click:()=>clicks.push('enter')};
  const fights=fightCalls.map(call=>({visible:true,outerHTML:'<img>',getAttribute:()=>call,click:()=>clicks.push(call)}));
  const country={visible:true,getAttribute:()=>countryHref};
  const doc={querySelector(selector){if(selector==='#header_values_level')return {textContent:'99'};if(selector==='a')return null;if(selector==='#submenuhead1')return city?{visible:true}:null;if(selector.includes('cooldown_bar_'))return selector.endsWith(' a')?bar.querySelector():bar;if(selector.includes('points_value'))return {textContent:points};if(selector==='#content h3 .dungeon_header_open')return instanceName ? {textContent:instanceName}:null;if(selector==='#content h3')return {textContent:dungeonName+'Abierto hasta mañana'};if(selector==='#expedition_info4')return {getAttribute:()=>tooltipName ? JSON.stringify([[[tooltipName,'white']]]) : null};if(selector.includes('expedition_info'))return {textContent:name};if(selector.startsWith('#content input[type="submit"][name='))return entered?enter:null;return null;},querySelectorAll(selector){if(selector==='#submenu2 .menuitem.inactive')return unavailableArea?[{textContent:areaName,visible:true}]:[];if(selector==='#submenuhead1 a.submenuswitch')return [country];if(selector==='#mainnav a, #mainmenu a')return city?[]:[areaLink,dungeonLink];if(selector==='#expedition_list .expedition_button')return [{},{},{},button];if(selector==='#content img[onclick^="startFight"]')return fights;if(selector==='#content input[type="submit"]')return [cancel];return [];}};
  const originalQuery=doc.querySelector, originalAll=doc.querySelectorAll;
  doc.querySelector=s=>s==='#cooldown_bar_expedition a' && territoryHref?{visible:true,getAttribute:()=>territoryHref}:s===`#expedition_info${position}`?{getAttribute:()=>tooltipName?JSON.stringify([[[tooltipName,'white']]]):null}:s===`#expedition_info${position} .expedition_name`?{textContent:name}:originalQuery(s);
  doc.querySelectorAll=s=>s==='#expedition_list .expedition_button'?Array.from({length:4},(_,i)=>i===position-1?button:{}):originalAll(s);
  const context={document:doc,location:{origin:'https://s64-es.gladiatus.gameforge.com',href:`https://s64-es.gladiatus.gameforge.com/game/index.php?mod=${mode==='expedition'?'location':'dungeon'}&loc=7`},params:new URLSearchParams(`mod=${mode==='expedition'?'location':'dungeon'}&loc=7`),mod:mode==='expedition'?'location':'dungeon',URL,Date,Number,String,BUILD_CONFIG:{playerLevel:99,modules:{expedition:mode==='expedition',dungeon:mode==='dungeon'},expedition:{area,peers,enemy:{id:enemyId,position,name:enemyName,levelMin:106,levelMax:108}},dungeon:{id:dungeonId,area,entryLevel:90,name:dungeonName,nameAliases:dungeonAliases,difficulty:'advanced',boss:'Jefe',levelMin:1,levelMax:2}},state:{pveTarget:mode,dungeonReset:reset,dungeonCombatUnknown:unknown},visible:el=>!!el?.visible,cooldownSeconds:()=>0,log:()=>{},save:()=>{},stop:()=>{},navigation:()=>{clicks.push('country');}};
  if(originMod){context.mod=originMod;context.params=new URLSearchParams('mod='+originMod);context.location.href='https://s64-es.gladiatus.gameforge.com/game/index.php?mod='+originMod;}
  vm.runInNewContext(`${pve}\npveTick()`,context);
  return {clicks,state:context.state};
}
test('recupera menú de territorio tras visitar ciudad y rechaza rutas externas',()=>{
 assert.deepEqual(run({city:true}).clicks,['country']);
 assert.deepEqual(run({city:true,countryHref:'https://example.com/game/index.php?mod=map&submod=country'}).clicks,[]);
});
test('ruta de expedición ausente se aplaza sin atacar ni bloquear otras tareas',()=>{
 const result=run({linkName:'Otra zona'});assert.deepEqual(result.clicks,[]);assert.ok(result.state.expeditionRouteRetryAt>Date.now());assert.match(result.state.message,/Las demás tareas continúan/);
});
test('expedición usa la posición y acepta la llamada real de cinco argumentos aunque falte el acento',()=>{
  const result=run();assert.deepEqual(result.clicks,['expedition']);assert.equal(result.state.pendingPve.target,'Sumo Chaman');
});
test('Caravana acepta su nombre observado solo para la zona de catálogo correspondiente',()=>{
  assert.deepEqual(run({areaId:'af-caravan',areaName:'La Caravana',linkName:'Caravana',name:'Comerciante de …',enemyName:'Comerciante de Esclavos',tooltipName:'Comerciante de Esclavos'}).clicks,['expedition']);
  assert.deepEqual(run({areaId:'another',areaName:'La Caravana',linkName:'Caravana'}).clicks,[]);
});
test('Cueva Templo acepta el nombre con guion solo para su zona',()=>{
  const config={areaId:'de-temple-cave',areaName:'La Cueva Templo',linkName:'La Cueva-Templo'};
  assert.deepEqual(run(config).clicks,['expedition']);
  assert.deepEqual(run({...config, mode:'dungeon', entered:true}).clicks,['enter']);
  for (const linkName of ['La Cueva‐Templo','La Cueva‑Templo','La Cueva – Templo']) {
    assert.deepEqual(run({...config,linkName}).clicks,['expedition']);
    assert.deepEqual(run({...config,linkName,mode:'dungeon',entered:true}).clicks,['enter']);
  }
  assert.deepEqual(run({...config,areaId:'otra-zona'}).clicks,[]);
  assert.deepEqual(run({...config,linkName:'Otra Cueva-Templo'}).clicks,[]);
  assert.deepEqual(run({...config,linkName:'La Cueva-Templo Oscura'}).clicks,[]);
});
test('Señor del Pantano admite articulo, acentos y ñ sin aceptar otro enemigo',()=>{
  const config={areaId:'de-green-forest',areaName:'El Bosque Verde',position:2,enemyId:'de-green-forest-swamp-lord',enemyName:'Señor del Pantano'};
  for (const name of ['El Señor del Pantano','El Senor del Pantano','Señor del Pantano','SENOR DEL PANTANO']) assert.deepEqual(run({...config,name}).clicks,['expedition']);
  for (const name of ['Espíritu del Pantano','Señor del Pantano Oscuro','Señor del Bosque']) assert.deepEqual(run({...config,name}).clicks,[]);
  assert.deepEqual(run({...config,name:'El Señor del Pantano',onclick:"attack(null, '8', 2, 0, '')"}).clicks,[]);
});
test('coincidencia parcial se limita a palabras y exige que no coincida otro rival de la zona',()=>{
  const peers=[{id:'uno',name:'Guerrero Salvaje',position:1},{id:'dos',name:'Guerrero Salvaje de Fuego',position:2},{id:'tres',name:'Espíritu Azul',position:3},{id:'cuatro',name:'Bestia',position:4}];
  const c={areaId:'prueba',enemyId:'uno',position:1,enemyName:'Guerrero Salvaje',peers};
  assert.deepEqual(run({...c,name:'Guerrero Salvaje Antiguo'}).clicks,[]);
  assert.deepEqual(run({...c,name:'Guerrero Salvaje de Fuego'}).clicks,[]);
  assert.deepEqual(run({...c,name:'Guerrero Salvajemente'}).clicks,[]);
  assert.deepEqual(run({...c,peers:peers.map(p=>p.id==='dos'?{...p,name:'Vigía de Fuego'}:p),name:'Guerrero Salvaje Antiguo'}).clicks,['expedition']);
  assert.deepEqual(run({...c,peers:[],name:'Guerrero Salvaje Antiguo'}).clicks,[]);
  assert.deepEqual(run({...c,peers:peers.map(p=>p.id==='dos'?{...p,name:'Vigía de Fuego'}:p),name:'Guerreros Salvajes'}).clicks,['expedition']);
});
test('Soldado Renegado sin número se valida solo para su zona y posición',()=>{
 for(const position of [1,2]){
  const c={areaId:'it-bandit-camp',enemyId:`it-bandit-camp-renegade-soldier-${position}`,position,enemyName:`Soldado Renegado (${position})`,name:'Soldado Renegado'};
  assert.deepEqual(run(c).clicks,['expedition']);
  assert.deepEqual(run({...c,areaId:'otra'}).clicks,[]);
  assert.deepEqual(run({...c,position:position===1?2:1}).clicks,[]);
 }
});
test('mazmorra acepta el nombre español documentado para The True Owner',()=>{
 const c={mode:'dungeon',dungeonId:'dungeon-true-owner',dungeonName:'The True Owner',dungeonAliases:['El Verdadero Dueño'],instanceName:'El Verdadero Dueno',reset:{dungeonId:'dungeon-true-owner',phase:'needed'}};
 assert.deepEqual(run(c).clicks,['cancel']);
 assert.deepEqual(run({...c,instanceName:'El Falso Dueño'}).clicks,[]);
});
test('normaliza acentos en zona y nombre completo de mazmorra',()=>{
  assert.deepEqual(run({areaName:'Poblado Vándalo',linkName:'Poblado Vandalo'}).clicks,['expedition']);
  const reset={dungeonId:'dungeon-test',phase:'needed'};
  assert.deepEqual(run({mode:'dungeon',reset,dungeonName:'La Última Salida',instanceName:'Ultima Salida'}).clicks,['cancel']);
  assert.deepEqual(run({mode:'dungeon',reset,dungeonName:'La Última Salida',instanceName:'Otra Última Salida'}).clicks,[]);
});
test('nombres observados solo se aceptan para su zona, enemigo y posición',()=>{
 for (const [areaId,enemyId,position,enemyName,name] of [
  ['de-temple-cave','de-temple-cave-legionaries',1,'Legionarios','Legionario'],
  ['af-umpokta-tribe','af-umpokta-tribe-warrior',1,'Guerrero de la Tribu','Guerrero de Tribu'],
  ['af-blood-cave','af-blood-cave-blood-wolf',1,'Lobo Sangriento','Lobo Sanguinario'],
  ['af-lost-port','af-lost-port-giant-snake',3,'Serpiente Gigante','Serpiente Gigante de Agua']
 ]) {
  const opts={areaId,enemyId,position,enemyName,name};
  assert.deepEqual(run(opts).clicks,['expedition']);
  assert.deepEqual(run({...opts,areaId:'other'}).clicks,[]);
  assert.deepEqual(run({...opts,position:4}).clicks,[]);
 }
});
test('expedición acepta seis argumentos y rechaza posición o zona de ataque distintas',()=>{
  assert.equal(run({onclick:`attack(null, '7', 4, 0, '', '')`}).clicks.length,1);
  assert.equal(run({onclick:`attack(null, '7', 3, 0, '')`}).clicks.length,0);
  assert.equal(run({onclick:`attack(null, '8', 4, 0, '')`}).clicks.length,0);
  assert.equal(run({disabled:true}).clicks.length,0);
});
test('diagnóstico distingue nombre, llamada y botón deshabilitado',()=>{
  assert.match(run({name:'Otro'}).state.message,/nombre distinto/);
  assert.match(run({onclick:"attack(null, '8', 4, 0, '')"}).state.message,/llamada de ataque no verificable/);
  assert.match(run({disabled:true}).state.message,/botón deshabilitado/);
});
test('mazmorra elige el primer encuentro válido disponible',()=>{
  const result=run({mode:'dungeon',fightCalls:[`startFight('1', '2'); showWait(); return false;`,`startFight('3', '4');showWait();return false;`]});
  assert.deepEqual(result.clicks,[`startFight('1', '2'); showWait(); return false;`]);
});


test('cancela una sola vez y espera confirmación antes de recrear',()=>{
 const first=run({mode:'dungeon',reset:{dungeonId:'dungeon-test',phase:'needed'}});assert.deepEqual(first.clicks,['cancel']);assert.equal(first.state.dungeonReset.phase,'submitted');
 const second=run({mode:'dungeon',reset:first.state.dungeonReset});assert.deepEqual(second.clicks,[]);assert.equal(second.state.dungeonReset.phase,'submitted');
 const confirmed=run({mode:'dungeon',reset:first.state.dungeonReset,entered:true,points:'0'});assert.equal(confirmed.state.dungeonReset,null);assert.equal(confirmed.state.dungeonLosses,null);
 const bad=run({mode:'dungeon',reset:{dungeonId:'dungeon-test',phase:'needed'},cancelAction:'other'});assert.deepEqual(bad.clicks,[]);
 assert.ok(bad.state.dungeonRouteRetryAt>Date.now());assert.equal(bad.state.dungeonReset.phase,'needed');
});
test('al alcanzar límite cancela, confirma y reinicia cuando recupera puntos',()=>{
 const record=source.slice(source.indexOf('  function recordDungeonOutcome'),source.indexOf('  function pveTick()'));
 const c={state:{},String,Number,BUILD_CONFIG:{dungeon:{lossLimit:2}}};vm.runInNewContext(record,c);
 c.recordDungeonOutcome({dungeonId:'dungeon-test'},'loss','Aldeano','100');assert.equal(c.state.dungeonReset,undefined);
 c.recordDungeonOutcome({dungeonId:'dungeon-test'},'loss','Aldeano','101');
 const sent=run({mode:'dungeon',reset:c.state.dungeonReset});assert.deepEqual(sent.clicks,['cancel']);
 const waiting=run({mode:'dungeon',reset:sent.state.dungeonReset});assert.deepEqual(waiting.clicks,[]);
 const confirmed=run({mode:'dungeon',reset:sent.state.dungeonReset,entered:true,points:'0'});assert.equal(confirmed.state.dungeonReset,null);assert.deepEqual(confirmed.clicks,[]);
 const restart=run({mode:'dungeon',entered:true,points:'1'});assert.deepEqual(restart.clicks,['enter']);
});
test('confirma cancelación aunque entrada esté deshabilitada y rechaza formulario ajeno',()=>{
 const reset={dungeonId:'dungeon-test',phase:'submitted',at:Date.now()};
 const waiting=run({mode:'dungeon',reset,entered:true,entryDisabled:true});assert.equal(waiting.state.dungeonReset,null);assert.deepEqual(waiting.clicks,[]);
 const invalid=run({mode:'dungeon',reset,entered:true,entryAction:'https://example.com/game/index.php?mod=dungeon&loc=7'});assert.equal(invalid.state.dungeonReset.phase,'submitted');assert.deepEqual(invalid.clicks,[]);
});
test('cancelación incierta aísla mazmorra sin repetir ni detener las demás tareas',()=>{
 const x=run({mode:'dungeon',reset:{dungeonId:'dungeon-test',phase:'submitted',at:Date.now()-31000}});
 assert.deepEqual(x.clicks,[]);assert.equal(x.state.dungeonReset.phase,'submitted');assert.match(x.state.dungeonCombatUnknown.reason,/sin confirmar/);assert.notEqual(x.state.running,false);
});

test('reanuda mazmorra tras resultado desconocido sin repetir cancelación',()=>{const reset={dungeonId:'dungeon-test',phase:'submitted',at:Date.now()-90000};const x=run({mode:'dungeon',reset,unknown:{at:Date.now()-61000},points:'0'});assert.equal(x.state.dungeonCombatUnknown,null);assert.equal(x.state.dungeonReset,null);assert.equal(x.state.dungeonUnresolvedReset.phase,'submitted');assert.deepEqual(x.clicks,[]);});


test('nombre truncado usa tooltip completo solo si coincide el prefijo',()=>{
 assert.deepEqual(run({name:'Antílope Maldit…',enemyName:'Antílope Maldito',tooltipName:'Antílope Maldito'}).clicks,['expedition']);
 assert.deepEqual(run({name:'Araña…',enemyName:'Antílope Maldito',tooltipName:'Antílope Maldito'}).clicks,[]);
 assert.deepEqual(run({name:'Antílope Maldit…',enemyName:'Antílope Maldito',tooltipName:''}).clicks,[]);
});


test('Externsteine prioriza pastor y evita fanáticos',()=>{
 const calls=[1,2,3,8].map(n=>`startFight('${n}', '31090');showWait();return false;`);
 const options={mode:'dungeon',dungeonId:'dungeon-externsteine',dungeonName:'Externsteine'};
 assert.deepEqual(run({...options,fightCalls:calls}).clicks,[calls[3]]);
 assert.deepEqual(run({...options,fightCalls:calls.slice(0,3)}).clicks,[]);
 assert.deepEqual(run({...options,instanceName:'Otra instancia',fightCalls:calls}).clicks,[]);
 assert.deepEqual(run({...options,instanceName:'Externsteine falsa',fightCalls:calls}).clicks,[]);
 assert.deepEqual(run({...options,instanceName:'',fightCalls:calls}).clicks,[]);
});

test('cancelación identifica nombre en span aun sin espacio entre elementos',()=>{const x=run({mode:'dungeon',reset:{dungeonId:'dungeon-test',phase:'needed'}});assert.deepEqual(x.clicks,['cancel']);});

test('Campamento Teutón identifica cada rival por nombre y posición',()=>{
 for (const [position,name] of [[1,'Bárbaro'],[2,'Héroe Teutón'],[3,'Señor Teutón'],[4,'Seidr']]) {
  const opts={areaId:'de-teuton-camp',areaName:'Campamento Teutón',position,name,enemyName:name};
  assert.deepEqual(run(opts).clicks,['expedition']);
  assert.deepEqual(run({...opts,onclick:`attack(null, '7', ${position % 4 + 1}, 0, '')`}).clicks,[]);
 }
});

test('Montaña Rasgada exige enemigo y posición correctos',()=>{
 for(const [position,name] of [[1,'Gacela Saltarina Infernal'],[2,'Tigre Dientes de Sable'],[3,'Cría de Dragón'],[4,'Dragón']]){
  const opts={areaId:'de-koman-mountain',areaName:'Montaña Rasgada',position,name,enemyName:name};
  assert.deepEqual(run(opts).clicks,['expedition']);
  assert.deepEqual(run({...opts,onclick:`attack(null, '7', ${position%4+1}, 0, '')`}).clicks,[]);
  assert.deepEqual(run({...opts,name:'Rival ajeno'}).clicks,[]);
 }
});

test('mazmorra de nivel alto verifica instancia antes de combatir',()=>{
 const fight=`startFight('1', '2'); showWait(); return false;`;
 for(const [dungeonId,dungeonName] of [['dungeon-late-revenge','Venganza Aplastada'],['dungeon-alpha-omega','Alfa y Omega']]){
  const opts={mode:'dungeon',dungeonId,dungeonName,fightCalls:[fight],areaId:'de-dragon-remains',areaName:'Restos de Dragón',areaAliases:['La Permanencia del Dragón'],linkName:'La Permanencia del Dragón'};
  assert.deepEqual(run(opts).clicks,[fight]);
  assert.deepEqual(run({...opts,instanceName:'Otra instancia'}).clicks,[]);
  assert.deepEqual(run({...opts,instanceName:''}).clicks,[]);
  assert.deepEqual(run({...opts,linkName:'La Permanencia del Dragón Falsa'}).clicks,[]);
 }
});

test('regresa al territorio por enlace visible validado sin lanzar ataques',()=>{
 const base={linkName:'Otra zona',originMod:'auction'};
 assert.deepEqual(run({...base,territoryHref:'/game/index.php?mod=location&loc=7'}).clicks,['country']);
 assert.deepEqual(run({...base,territoryHref:'https://example.com/game/index.php?mod=location&loc=7'}).clicks,[]);
 assert.deepEqual(run({...base,territoryHref:'/game/index.php?mod=location&loc=7&action=attack'}).clicks,[]);
});

test('distingue zona deshabilitada por el juego de ruta no reconocida',()=>{
 const result=run({linkName:'Otra zona',unavailableArea:true});assert.deepEqual(result.clicks,[]);assert.match(result.state.message,/deshabilitada por el juego/);assert.ok(result.state.expeditionRouteRetryAt>Date.now());
});
