import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  function mercCycleFinish('),source.indexOf('  function safeRemoteActionTick()'));

function setup({lostAt=0,occupied=false,full=false,inactive=false,nine=false,roleChanges=false,candidateRoleChanges=false,roleChangesHash=false,bindOnEquip=false,upgrade=false,crossType=false,notBetter=false,gearMismatch=false,packageCandidate=false,packageDuplicate=false,lostClaim=false,candidateLevel=83,expected=nine?9:2}={}) {
  let now=10000,saved='',doll='2',selected=1,effects=0,result,roleActive='task1',roleClicks=0,dialog=false,bindingClicks=0,packageClicks=0;
  const make=(hash,basis,label,w=1,h=1)=>({hash,basis,label,w,h,slot:'',x:1,y:1,
    getAttribute(k){return ({'data-hash':this.hash,'data-basis':this.basis,'data-level':String(this.level||83),'data-soulbound-to':this.soul,'data-container-number':this.slot,'data-tooltip':JSON.stringify([[[this.label],...(this.stats||[]).map(x=>[x])]]),'data-measurement-x':String(this.w),'data-measurement-y':String(this.h),'data-position-x':String(this.x),'data-position-y':String(this.y)})[k]||null;},
    getBoundingClientRect(){return {left:0,top:0,right:this.w*32,bottom:this.h*32,width:this.w*32,height:this.h*32};}});
  const old=make('old','15-16','Gran Maestro'),candidate=make('new','15-6','Lancero de Élite');
  candidate.level=candidateLevel;
  if(upgrade){if(!crossType)candidate.basis=old.basis;const names=['Puntos de vida','Fuerza','Destreza','Agilidad','Constitución','Carisma','Inteligencia'];old.stats=names.map(n=>n+': 100');candidate.stats=names.map(n=>n+': '+(notBetter?'99':'101'));}
  const gear=nine?[make('helm','4-12','Casco',2,2),make('weapon','1-16','Arma',2,3),make('shield','2-6','Escudo',2,2),make('ring1','6-5','Anillo 1'),make('ring2','6-1','Anillo 2'),make('armor','3-6','Armadura',2,3),make('gloves','5-4','Guantes',2,2),make('boots','8-6','Botas',2,2),make('amulet','9-3','Amuleto')]:[make('helm','4-12','Casco',2,2),make('ring','6-5','Anillo')];
  const positions=nine?['2','3','4','6','7','5','9','10','11']:['2','6'];
  const slots={'2':{'12':old},'3':{}};old.slot='12';gear.forEach((g,i)=>{g.slot=positions[i];slots['3'][g.slot]=g;});
  const bags={1:packageCandidate?[]:[candidate],2:occupied?[make('other','1-1','Otro')]:[]};candidate.slot=packageCandidate?'':'512';
  candidate.closest=()=>({textContent:'Casa de subastas'});
  const filler=make('filler','15-1','Otro');filler.stats=[...(candidate.stats||[])];
  const duplicate=make('new',candidate.basis,candidate.label);duplicate.stats=[...(candidate.stats||[])];
  const packagePages={1:[filler],2:packageCandidate?[candidate,...(packageDuplicate?[duplicate]:[])]:[]};
  candidate.dispatchEvent=()=>{packageClicks++;if(lostClaim)return;packagePages[2]=packagePages[2].filter(x=>x!==candidate);candidate.slot=String(511+selected);bags[selected].push(candidate);};
  const role={id:'task1',classList:{contains:c=>c==='active'&&roleActive==='task1'},click(){roleClicks++;roleActive='task1';if(roleChangesHash&&slots['2']['12']===candidate)candidate.hash='new-role';}};
  const nav=[1,2].map(n=>({getAttribute:(key)=>key==='data-available'?(inactive&&n===2?'false':'true'):String(511+n),classList:{contains:c=>c==='current'&&selected===n},click(){selected=n;}}));
  const inv={clientWidth:256,clientHeight:160,getBoundingClientRect:()=>({left:0,top:0,width:256,height:160,right:256,bottom:160}),
    querySelector:()=>bags[selected].length?bags[selected][0]:null,querySelectorAll:()=>bags[selected]};
  const state={remoteMercCycleTx:{cmdId:'cmd',doll:'3',bag:1,tempBag:2,hash:'new',basis:candidate.basis,name:'Lancero de Élite',expectedGearCount:expected,upgrade,sourcePackage:packageCandidate,expectedOriginal:upgrade?{name:'Gran Maestro',basis:old.basis,level:83}:null,stage:'captureScroll',at:now,progressAt:now,effects:0}};
  const context={state,KEY:'k',localStorage:{getItem:()=>saved},Date:{now:()=>now},URL,params:new URLSearchParams('mod=overview&doll=2&sh=mock'),mod:'overview',goldPageOpenedAt:0,window:{},MouseEvent:class {constructor(type){this.type=type;}},
    location:{href:'https://example.test/game/index.php?mod=overview&doll=2&sh=mock',reload(){},assign(url){const u=new URL(url,'https://example.test');this.href=u.href;doll=u.searchParams.get('doll');context.params=u.searchParams;context.mod=u.searchParams.get('mod');}},
    document:{querySelector(s){if(s==='#doll')return {value:doll};if(s==='#header_values_level')return {textContent:'97'};if(s==='#inv')return inv;if(s==='#packages')return {querySelectorAll:()=>packagePages[Number(context.params.get('page')||1)]||[]};if(s==='.paging_right_step')return Number(context.params.get('page')||1)<2?{}:null;if(s==='#inventory_nav a.current')return nav[selected-1];if(s==='#task1')return role;if(s==='#blackoutDialogsoulboundConfirm')return dialog?{}:null;if(s==='#dialogTxtsoulboundConfirm')return {textContent:'Este objeto quedara vinculado al alma tan pronto como te lo pongas!'};if(s==='#linksoulboundConfirm')return {click(){bindingClicks++;dialog=false;bags[1]=bags[1].filter(x=>x!==candidate);candidate.hash='new-bound';candidate.soul='123';candidate.slot='12';slots['2']['12']=candidate;}};const m=/^#char > \.ui-droppable\[data-container-number="(\d+)"\]$/.exec(s);if(m)return {slot:m[1],querySelector:()=>slots[doll]?.[m[1]]||null};return null;},
      querySelectorAll(s){if(s==='#packages .packageItem .ui-draggable[data-hash][data-basis]')return packagePages[Number(context.params.get('page')||1)]||[];if(s==='#inventory_nav a[data-bag-number]')return nav;if(s==='#task1.active,#task2.active,#task3.active,#task4.active')return [role];if(s.startsWith('#char .ui-draggable')){const all=Object.values(slots[doll]||{});return s.includes('data-basis^="15-"')?all.filter(x=>x.basis.startsWith('15-')):all;}return [];}},
    visible:x=>!!x,validItemHash:x=>typeof x==='string'&&!!x,repairFreeRect:()=>full&&selected===2?null:({left:0,top:0,width:32,height:32}),
    save(){saved=JSON.stringify(context.state);},log(){},
    dragFood(from,target){if(packagePages[2].includes(from)){packageClicks++;if(!lostClaim){packagePages[2]=packagePages[2].filter(x=>x!==from);from.slot=String(511+selected);bags[selected].push(from);}return true;}effects++;if(effects===lostAt)return true;if(Object.values(slots[doll]||{}).includes(from)){delete slots[doll][from.slot];from.slot=String(511+selected);bags[selected].push(from);}else{if(bindOnEquip&&doll==='2'&&from.hash==='new'){dialog=true;return true;}bags[selected]=bags[selected].filter(x=>x!==from);from.slot=target.slot;slots[doll][target.slot]=from;if(gearMismatch&&doll==='2'&&from.hash==='new')slots['3']={};if(gearMismatch&&doll==='2'&&from.hash==='old')gear.forEach((g,i)=>{g.slot=positions[i];slots['3'][g.slot]=g;});if(candidateRoleChanges&&doll==='2'&&from.hash==='new')roleActive='task2';if(roleChanges&&doll==='2'&&from.hash==='old')roleActive='task2';}return true;},
    finishRemoteTx(key,id,ok,detail,data){result={id,ok,detail,data};delete state[key];return false;}};
  const tick=vm.runInNewContext(code+'\nmercCycleTick',context);
  return {state,slots,bags,tick,advance(){now+=6000;},reload(){Object.assign(state,JSON.parse(saved));},get effects(){return effects;},get packageClicks(){return packageClicks;},get roleClicks(){return roleClicks;},get bindingClicks(){return bindingClicks;},get result(){return result;}};
}
function run(t,limit=150){for(let i=0;i<limit&&!t.result;i++){t.tick();t.advance();}return t.result;}

test('comparación de daño admite pérdida de constitución solo si conserva vida y demás atributos',()=>{
  const compare=vm.runInNewContext(code+'\nmercCycleDominates',{});
  const old={'puntos de vida':4135,fuerza:217,destreza:307,agilidad:200,constitucion:114,carisma:120,inteligencia:150};
  const candidate={'puntos de vida':4276,fuerza:244,destreza:325,agilidad:207,constitucion:102,carisma:132,inteligencia:165};
  assert.equal(compare(candidate,old,'task2'),true);assert.equal(compare(candidate,old,'task1'),false);
  assert.equal(compare({...candidate,'puntos de vida':4134},old,'task2'),false);
  assert.equal(compare({...candidate,destreza:306},old,'task2'),false);
});

test('ciclo completo conserva mercenario, equipo, rol y baúl de origen',()=>{
  const t=setup();const result=run(t);assert.equal(result?.ok,true);assert.equal(t.effects,4);
  assert.equal(t.slots['2']['12'].hash,'old');assert.equal(t.slots['3']['2'].hash,'helm');assert.equal(t.slots['3']['6'].hash,'ring');assert.deepEqual(t.bags[1].map(x=>x.hash),['new']);assert.equal(t.bags[2].length,0);
});

test('ciclo de nueve piezas del Gran Maestro conserva todas las ranuras',()=>{
  const t=setup({nine:true}),before=Object.fromEntries(Object.entries(t.slots['3']).map(([slot,item])=>[slot,item.hash]));
  const result=run(t,250);assert.equal(result?.ok,true);assert.equal(t.effects,4);
  assert.deepEqual(Object.fromEntries(Object.entries(t.slots['3']).map(([slot,item])=>[slot,item.hash])),before);assert.equal(t.slots['2']['12'].hash,'old');assert.equal(t.bags[1][0].hash,'new');assert.equal(t.bags[2].length,0);
});

test('si el cambio altera el rol, restaura el rol original una sola vez',()=>{
  const t=setup({nine:true,roleChanges:true}),result=run(t,250);assert.equal(result?.ok,true);assert.equal(t.roleClicks,1);
});

test('confirma una sola vez la vinculación y conserva el nuevo identificador',()=>{
  const t=setup({bindOnEquip:true}),result=run(t,250);assert.equal(result?.ok,true);assert.equal(t.bindingClicks,1);assert.equal(t.bags[1][0].hash,'new-bound');assert.equal(result.data.candidate.originalHash,'new');
});

test('movimiento incierto se registra y no se repite',()=>{
  const t=setup({lostAt:1});const result=run(t);assert.equal(result?.ok,false);assert.equal(result.data.uncertain,true);assert.equal(t.effects,1);assert.equal(t.state.remoteMercCycleUnresolved.pending.hash,'old');
});

test('ninguno de los cuatro movimientos inciertos se repite tras espera',()=>{
  for(let n=1;n<=4;n++){const t=setup({nine:true,lostAt:n}),result=run(t,250);assert.equal(result?.ok,false,`movimiento ${n}`);assert.equal(result.data.uncertain,true,`movimiento ${n}`);assert.equal(t.effects,n,`movimiento ${n}`);assert.ok(t.state.remoteMercCycleUnresolved.pending);}
});

test('una recarga tras cada movimiento confirmado no lo repite',()=>{
  for(let n=1;n<=4;n++){
    const t=setup({nine:true});let reloaded=false;
    for(let i=0;i<250&&!t.result;i++){t.tick();if(!reloaded&&t.effects===n&&t.state.remoteMercCycleTx?.pending){t.reload();reloaded=true;}t.advance();}
    assert.equal(reloaded,true,`movimiento ${n}`);assert.equal(t.result?.ok,true,`movimiento ${n}`);assert.equal(t.effects,4,`movimiento ${n}`);
  }
});

test('baúl temporal lleno, inactivo o equipo incompleto detiene antes de mover',()=>{
  for(const options of [{full:true},{inactive:true},{expected:3}]){const t=setup(options),result=run(t);assert.equal(result?.ok,false);assert.equal(t.effects,0);}
});

test('si el equipo cambia durante el intercambio conserva el diario y no declara éxito',()=>{
  const t=setup({nine:true});let changed=false;
  for(let i=0;i<250&&!t.result;i++){
    t.tick();
    if(!changed&&t.effects===4){delete t.slots['3']['6'];changed=true;}
    t.advance();
  }
  assert.equal(changed,true);assert.equal(t.result?.ok,false);assert.equal(t.result.data.uncertain,true);
  assert.equal(t.effects,4);assert.ok(t.state.remoteMercCycleUnresolved);
});

test('una transacción anterior que ya retiraba piezas completa la restauración antigua',()=>{
  const t=setup({nine:true});
  for(let i=0;i<80&&t.state.remoteMercCycleTx?.stage!=='detachOld';i++){t.tick();t.advance();}
  assert.equal(t.state.remoteMercCycleTx?.stage,'detachOld');
  delete t.state.remoteMercCycleTx.preserveGear;
  t.state.remoteMercCycleTx.stage='strip';t.state.remoteMercCycleTx.index=0;
  const result=run(t,250);assert.equal(result?.ok,true);assert.equal(t.effects,22);
  assert.equal(Object.keys(t.slots['3']).length,9);assert.equal(t.bags[2].length,0);
});

test('mejora permanente conserva equipo y deja original en baúl temporal',()=>{
  const t=setup({nine:true,upgrade:true}),result=run(t,250);
  assert.equal(result?.ok,true);assert.equal(t.effects,2);assert.equal(t.slots['2']['12'].hash,'new');
  assert.equal(t.bags[2][0].hash,'old');assert.equal(Object.keys(t.slots['3']).length,9);
});
test('rechaza una falsa mejora antes de mover',()=>{
  const t=setup({upgrade:true,notBetter:true}),result=run(t,250);
  assert.equal(result?.ok,false);assert.equal(t.effects,0);assert.equal(t.slots['2']['12'].hash,'old');
});
test('si el equipo del candidato no coincide restaura y verifica el original',()=>{
  const t=setup({nine:true,upgrade:true,gearMismatch:true}),result=run(t,250);
  assert.equal(result?.ok,false);assert.equal(result.data.restored,true);assert.equal(t.effects,4);
  assert.equal(t.slots['2']['12'].hash,'old');assert.equal(t.bags[1][0].hash,'new');assert.equal(Object.keys(t.slots['3']).length,9);
});
test('mejora permanente no repite ninguna acción incierta tras recarga',()=>{
  for(let n=1;n<=2;n++){const t=setup({nine:true,upgrade:true,lostAt:n}),result=run(t,250);
    assert.equal(result?.ok,false,`movimiento ${n}`);assert.equal(result.data.uncertain,true);assert.equal(t.effects,n);}
});
test('si cambia el rol del candidato lo restaura y confirma una sola vez',()=>{
  const t=setup({upgrade:true,candidateRoleChanges:true}),result=run(t,250);
  assert.equal(result?.ok,true);assert.equal(t.roleClicks,1);assert.equal(result.data.effects,3);
});
test('mejora permanente confirma vinculación una sola vez y verifica el nuevo hash',()=>{
  const t=setup({upgrade:true,bindOnEquip:true}),result=run(t,250);
  assert.equal(result?.ok,true);assert.equal(t.bindingClicks,1);assert.equal(t.slots['2']['12'].hash,'new-bound');
});
test('cambio de hash tras ajustar rol se confirma con identidad y atributos',()=>{
  const t=setup({upgrade:true,candidateRoleChanges:true,roleChangesHash:true}),result=run(t,250);
  assert.equal(result?.ok,true);assert.equal(result.data.candidate.hash,'new-role');assert.equal(result.data.candidate.originalHash,'new');assert.equal(t.effects,2);
});
test('reconciliación de solo lectura verifica fuente, destino, equipo y rol sin repetir movimientos',()=>{
  const t=setup({upgrade:true,candidateRoleChanges:true,roleChangesHash:true});
  for(let i=0;i<200&&t.state.remoteMercCycleTx?.stage!=='verifyUpgradeScroll';i++){t.tick();t.advance();}
  const u=structuredClone(t.state.remoteMercCycleTx);assert.equal(u.stage,'verifyUpgradeScroll');assert.equal(t.effects,2);
  t.state.remoteMercCycleUnresolved=u;t.state.remoteMercCycleTx={...u,cmdId:'reconcile',reconcileOriginalCmdId:u.cmdId,stage:'reconcileSource',effects:0};
  const result=run(t,250);assert.equal(result?.ok,true);assert.equal(result.data.reconciles,'cmd');assert.equal(result.data.effects,0);assert.equal(t.effects,2);assert.equal(t.state.remoteMercCycleUnresolved,undefined);
});
test('reconciliación no levanta bloqueo si los atributos del candidato no coinciden',()=>{
  const t=setup({upgrade:true,candidateRoleChanges:true,roleChangesHash:true});
  for(let i=0;i<200&&t.state.remoteMercCycleTx?.stage!=='verifyUpgradeScroll';i++){t.tick();t.advance();}
  const u=structuredClone(t.state.remoteMercCycleTx);t.state.remoteMercCycleUnresolved=u;
  t.state.remoteMercCycleTx={...u,cmdId:'reconcile',reconcileOriginalCmdId:u.cmdId,candidate:{...u.candidate,stats:{...u.candidate.stats,fuerza:999}},stage:'reconcileSource',effects:0};
  const result=run(t,250);assert.equal(result?.ok,false);assert.equal(t.effects,2);assert.ok(t.state.remoteMercCycleUnresolved);
});
test('tampoco repite una acción incierta durante la restauración',()=>{
  for(let n=3;n<=4;n++){const t=setup({nine:true,upgrade:true,gearMismatch:true,lostAt:n}),result=run(t,250);
    assert.equal(result?.ok,false,`movimiento ${n}`);assert.equal(result.data.uncertain,true);assert.equal(t.effects,n);}
});
test('encuentra en segunda página, recoge una sola vez y equipa la mejora completa',()=>{
  const t=setup({nine:true,upgrade:true,packageCandidate:true}),result=run(t,350);
  assert.equal(result?.ok,true);assert.equal(t.packageClicks,1);assert.equal(t.effects,2);assert.equal(result.data.effects,3);
  assert.equal(t.slots['2']['12'].hash,'new');assert.equal(t.bags[2][0].hash,'old');assert.equal(Object.keys(t.slots['3']).length,9);
});
test('paquete duplicado no provoca ninguna recogida ni movimiento',()=>{
  const t=setup({upgrade:true,packageCandidate:true,packageDuplicate:true}),result=run(t,350);
  assert.equal(result?.ok,false);assert.equal(t.packageClicks,0);assert.equal(t.effects,0);
});
test('baúl temporal con otros objetos permite recoger y completar mejora',()=>{
  const t=setup({upgrade:true,packageCandidate:true,occupied:true}),result=run(t,350);
  assert.equal(result?.ok,true);assert.equal(t.packageClicks,1);assert.equal(t.effects,2);assert.equal(t.bags[2].length,2);
});
test('baúl temporal lleno o inactivo impide recoger',()=>{for(const options of [{full:true},{inactive:true}]){const t=setup({upgrade:true,packageCandidate:true,...options});assert.equal(run(t,350)?.ok,false);assert.equal(t.packageClicks,0);assert.equal(t.effects,0);}});
test('paquete hasta 16 niveles superior puede procesarse y el decimoséptimo se rechaza',()=>{
  const good=setup({upgrade:true,packageCandidate:true,candidateLevel:113});assert.equal(run(good,350)?.ok,true);assert.equal(good.packageClicks,1);
  const bad=setup({upgrade:true,packageCandidate:true,candidateLevel:114});const r=run(bad,350);assert.equal(r?.ok,false);assert.equal(bad.packageClicks,0);assert.equal(bad.effects,0);
});
test('recogida incierta no se repite después de recarga y bloquea la transacción',()=>{
  const t=setup({upgrade:true,packageCandidate:true,lostClaim:true}),result=run(t,350);
  assert.equal(result?.ok,false);assert.equal(result.data.uncertain,true);assert.equal(t.packageClicks,1);assert.equal(t.effects,0);assert.equal(t.state.remoteMercCycleUnresolved.pending.kind,'packageClaim');
});
test('reinicio justo después de recoger no vuelve a hacer doble clic',()=>{
  const t=setup({upgrade:true,packageCandidate:true});let reloaded=false;
  for(let i=0;i<350&&!t.result;i++){t.tick();if(!reloaded&&t.packageClicks===1&&t.state.remoteMercCycleTx?.pending?.kind==='packageClaim'){t.reload();reloaded=true;}t.advance();}
  assert.equal(reloaded,true);assert.equal(t.result?.ok,true);assert.equal(t.packageClicks,1);
});
test('escaneo de paquetes recorre páginas y termina sin mover',()=>{
  const t=setup({upgrade:true,packageCandidate:true});t.state.remoteMercCycleTx.stage='scanMercPackages';
  const result=run(t,350);assert.equal(result?.ok,true);assert.equal(result.data.complete,true);assert.deepEqual([...result.data.pages],[1,2]);assert.equal(result.data.items.length,2);assert.equal(result.data.items[1].origin,'Casa de subastas');assert.equal(result.data.items[0].origin,null);assert.equal(t.packageClicks,0);assert.equal(t.effects,0);
});

test('mejora entre Gran Maestro y Lancero tanque con atributos superiores',()=>{const t=setup({upgrade:true,crossType:true,packageCandidate:true,nine:true}),result=run(t,350);assert.equal(result?.ok,true);assert.equal(t.packageClicks,1);assert.equal(t.effects,2);assert.equal(t.slots['2']['12'].basis,'15-6');});
test('Lancero de distinto tipo inferior no se recoge',()=>{const t=setup({upgrade:true,crossType:true,packageCandidate:true,notBetter:true}),result=run(t,350);assert.equal(result?.ok,false);assert.equal(t.packageClicks,0);assert.equal(t.effects,0);});
