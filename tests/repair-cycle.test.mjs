import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=source.slice(0,source.indexOf('  function goldItem('))+source.slice(source.indexOf('  // Reparación del personaje:'));
const makeItem=(pct=50,hash='hashA')=>{const attrs={'data-tooltip':JSON.stringify([[['Botas Lucius','purple'],['Vinculado al alma de: CassiusFerox','white'],[`Durabilidad 100/100 (100%)`,'white'],[`Refinamiento ${pct}/100 (${pct}%)`,'white']]]),'data-hash':hash,'data-basis':'8-4','data-quality':'2','data-level':'104','data-measurement-x':'2','data-measurement-y':'2'};return {getAttribute:k=>attrs[k]??null,parentElement:{getAttribute:()=> '10'}}};
function setup(tx=null, overrides={}) {const state={repairTx:tx}, calls=[];const c={state,selectMainGladiator:()=> 'ready',mainGladiatorSelected:()=>true,BUILD_CONFIG:{modules:{repair:true}},Date,Number,String,URL,Object,Array,JSON,params:new URLSearchParams('mod=overview'),mod:'overview',sub:'',document:{querySelector:()=>null,querySelectorAll:()=>[]},visible:x=>!!x,validItemHash:x=>typeof x==='string'&&x.length>0,save:()=>{},log:()=>{},stop:m=>{state.running=false;state.message=m;calls.push(m)},goldBalance:()=>200000,dragFood:()=>true,...overrides};vm.createContext(c);vm.runInContext(code,c);c.realRepairFreeRect=c.repairFreeRect;c.repairFreeRect=()=>({left:0,top:0,width:64,height:64});return {c,state,calls};}
test('transacciones por hueco preservan forjas y rechazan acciones solapadas o inciertas',()=>{
 const {c,state}=setup();
 const first={slot:0,stage:'crafting',nextForgeCheckAt:Date.now()+60000};
 state.forgeRecoveryTx=first;assert.equal(c.hasActiveForgeRecovery(),true);
 const second={slot:1,stage:'scanBefore'};assert.equal(c.queueForgeRecovery(second),true);
 assert.equal(state.forgeRecoveryJobs[0],first);assert.equal(state.forgeRecoveryJobs[1],second);
 assert.equal(c.queueForgeRecovery({slot:2,stage:'scanBefore'}),false);
 second.blocked=true;assert.equal(c.queueForgeRecovery({slot:1,stage:'scanBefore'}),false);
 assert.equal(c.queueForgeRecovery({slot:2,stage:'scanBefore'}),true);
});
test('planificador reanuda otra ranura vencida tras restaurar estado persistido',()=>{
 const {c,state}=setup();const now=Date.now();
 state.forgeRecoveryJobs=JSON.parse(JSON.stringify({0:{slot:0,stage:'crafting',nextForgeCheckAt:now+60000},1:{slot:1,stage:'crafting',nextForgeCheckAt:now-1}}));
 state.forgeRecoveryTx={...state.forgeRecoveryJobs[0]};let ran=-1;
 c.forgeRecoveryTick=()=>{ran=c.state.forgeRecoveryTx.slot;return true;};
 assert.equal(c.safeForgeRecoveryTick(),true);assert.equal(ran,1);assert.equal(state.forgeRecoveryTx,state.forgeRecoveryJobs[1]);
 assert.equal(state.forgeRecoveryJobs[0].stage,'crafting');
});
test('adopción verifica identidad y ranura sin pagar ni iniciar otra forja',()=>{
 let clicks=0;const name='Anillo azul Lucius de la delicadeza';
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===1 && ['tabActive','forge_crafting'].includes(s)},click:()=>clicks++}));
 const document={querySelector:s=>s==='#forge_infobox'?{textContent:`Objeto seleccionado: ${name} Información`}:null,querySelectorAll:()=>slots};
 const {c}=setup(null,{host:'s65-es.gladiatus.gameforge.com',accountName:'PrimusFlavius',mod:'forge',sub:'forge',document});
 const args={adoptOnly:true,server:'s65-es',character:'PrimusFlavius',slot:1,name,basis:'6-1'};
 assert.equal(c.prepareForgeWatch({...args,character:'otro'}),null);
 const tx=c.prepareForgeWatch(args);assert.equal(c.forgeCraftTick(tx),true);assert.equal(tx.stage,'scanWatchBefore');assert.equal(clicks,0);
 const bad=c.prepareForgeWatch({...args,name:'Otro'});assert.equal(c.forgeCraftTick(bad),false);assert.equal(bad.blocked,true);assert.equal(clicks,0);
});
test('adopción de éxito observado pasa a recogida y revalida bloqueo anterior una sola vez',()=>{
 const name='Espada corta Antonius del Asesinato',tx={slot:0,stage:'scanWatchBefore',adopted:true,blocked:true,problem:'Captura de paquetes incompleta o duplicada.',scan:{items:[],pages:[1]}};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0 && ['tabActive','forge_finished-succeeded'].includes(s)}}));
 const document={querySelector:s=>s==='#forge_infobox'?{textContent:`Objeto seleccionado: ${name} Información`}:null,querySelectorAll:()=>slots};
 const {c,state}=setup(null,{host:'s65-es.gladiatus.gameforge.com',accountName:'PrimusFlavius',mod:'forge',sub:'forge',document});
 tx.recipe={name,base:'1-2'};state.forgeRecoveryJobs={0:tx};state.forgeRecoveryTx=tx;
 c.forgeRecoveryJobs();assert.equal(tx.stage,'watchValidate');assert.equal(tx.blocked,undefined);assert.equal(tx.scan,undefined);
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(tx.stage,'package');
 tx.stage='scanWatchBefore';tx.blocked=true;tx.problem='Captura de paquetes incompleta o duplicada.';c.forgeRecoveryJobs();assert.equal(tx.blocked,true);
});
test('revisa ranura propia tras navegar sin repetir pago ni tocar otra forja',()=>{
 let active=0,clicks=0,navigations=0;
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'?i===active:i===1&&s==='forge_finished-succeeded'},click:()=>{clicks++;active=i;}}));
 const {c}=setup(null,{mod:'overview',smeltNav:()=>{navigations++;return true;},document:{querySelector:()=>null,querySelectorAll:()=>slots}});
 const tx={stage:'crafting',slot:1,recipe:{name:'Anillo'}};
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(navigations,1);assert.equal(tx.blocked,undefined);
 c.mod='forge';c.sub='forge';assert.equal(c.forgeCraftTick(tx),true);assert.equal(clicks,1);
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(tx.stage,'package');assert.equal(clicks,1);assert.equal(tx.selectSlotAt,undefined);
});
test('orden de forja exige receta y pieza coherentes y queda ligada a la identidad actual',()=>{
 const {c}=setup(null,{host:'s64-es.gladiatus.gameforge.com',accountName:'carrazera2'});
 const args={slot:0,goldReserve:20000,recipe:{base:'1',prefix:'0',suffix:'0',name:'Garrote'},item:{name:'Garrote',basis:'1-1'}};
 const tx=c.prepareForgeCommand(args);assert.equal(tx.stage,'scanBefore');assert.equal(tx.character,'carrazera2');assert.equal(tx.server,'s64-es');
 assert.equal(c.prepareForgeCommand({...args,item:{name:'Otro',basis:'1-1'}}),null);
 assert.equal(c.prepareForgeCommand({...args,item:{name:'Garrote',basis:''}}).stage,'scanBefore');
 assert.equal(c.prepareForgeCommand({...args,item:{name:'Garrote',basis:'20-1'}}),null);
 assert.equal(c.prepareForgeCommand({...args,goldReserve:-1}),null);
 assert.equal(c.prepareForgeCommand({...args,quality:'1',maxRuns:1,premium:false,currency:'gold'}).quality,'1');
 assert.equal(c.prepareForgeCommand({...args,quality:'2'}).quality,'2');
 for(const change of [{quality:'3'},{maxRuns:2},{premium:true},{currency:'rubies'},{useRubies:true},{premiumRetry:true}]) assert.equal(c.prepareForgeCommand({...args,...change}),null);
});
test('reconciliación manual exige pieza única, baúl e identidad de receta',()=>{
 const tx={blocked:true,stage:'crafting',recipe:{name:'Botas Lucius'}};
 const bag={classList:{contains:s=>s==='current'}};let rows=[makeItem(100,'one')];
 const document={querySelector:s=>s==='#inventory_nav a[data-bag-number="512"]'?bag:s==='#inv'?{querySelectorAll:()=>rows}:null};
 const {c}=setup(null,{document});const args={confirmedManualRecovery:true,name:'Botas Lucius',basis:'8-4',level:104,bag:1};
 assert.equal(c.reconcileManualForge(tx,{...args,confirmedManualRecovery:false}),false);assert.equal(tx.blocked,true);
 rows=[makeItem(100,'one'),makeItem(100,'two')];assert.equal(c.reconcileManualForge(tx,args),false);assert.equal(tx.blocked,true);
 rows=[makeItem(100,'one')];assert.equal(c.reconcileManualForge(tx,{...args,basis:'8-5'}),false);
 assert.equal(c.reconcileManualForge(tx,args),true);assert.equal(tx.finished,true);assert.equal(tx.reconciled,true);assert.equal(tx.stage,'collected');
});
test('reconciliación de restos exige identidad y saldos observados, sin fabricar',()=>{
 const tx={blocked:true,server:'s64-es',character:'carrazera2',slot:0,recipe:{name:'Garrote del Conflicto'}};
 const stock={'1':{'-1':17},'2':{'-1':9}};
 const document={querySelector:s=>s==='#remove-resource-amount'?{getAttribute:()=>JSON.stringify(stock)}:null,querySelectorAll:s=>s==='#remove-resource-type option'?[{value:'1',textContent:'Madera'},{value:'2',textContent:'Astilla ósea'}]:[]};
 const {c}=setup(null,{document,host:'s64-es.gladiatus.gameforge.com',accountName:'carrazera2',mod:'forge',sub:'storage'});
 const args={confirmedManualSalvage:true,server:'s64-es',character:'carrazera2',slot:0,name:'Garrote del Conflicto',materials:[{name:'Madera',quality:-1,minimum:17},{name:'Astilla ósea',quality:-1,minimum:9}]};
 assert.equal(c.reconcileManualForge(tx,{...args,character:'otra'}),false);
 assert.equal(c.reconcileManualForge(tx,{...args,materials:[{name:'Madera',quality:-1,minimum:18}]}),false);
 assert.equal(tx.blocked,true);assert.equal(c.reconcileManualForge(tx,args),true);
 assert.equal(tx.finished,true);assert.equal(tx.outcome,'failed_salvage_packaged');assert.equal(tx.blocked,undefined);
});
test('reconciliación programada navega una vez y solo termina tras comprobar depósito',()=>{
 const tx={blocked:true,server:'s64-es',character:'carrazera2',slot:0,recipe:{name:'Garrote'}};
 const args={confirmedManualSalvage:true,server:'s64-es',character:'carrazera2',slot:0,name:'Garrote',materials:[{name:'Madera',quality:-1,minimum:17}]};
 const urls=[],document={querySelector:s=>s==='#remove-resource-amount'?{getAttribute:()=>JSON.stringify({'1':{'-1':17}})}:null,querySelectorAll:s=>s==='#remove-resource-type option'?[{value:'1',textContent:'Madera'}]:[]};
 const {c}=setup(null,{document,ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'carrazera2',mod:'overview',sub:'',params:new URLSearchParams('mod=overview&sh=test'),location:{assign:u=>urls.push(u)}});
 c.state.forgeRecoveryTx=tx;c.state.forgeReconcilePending={server:'s64-es',character:'carrazera2',params:args,requestedAt:Date.now()};
 assert.equal(c.forgeReconcileTick(),true);assert.equal(urls.length,1);assert.equal(tx.blocked,true);
 c.mod='forge';c.sub='storage';assert.equal(c.forgeReconcileTick(),false);assert.equal(tx.finished,true);assert.equal(c.state.forgeReconcilePending,undefined);
});
test('reconciliación sin clave de navegación no guarda intento ni navega',()=>{
 let navigations=0;const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'carrazera2',location:{href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=overview',assign:()=>navigations++}});
 c.state.forgeRecoveryTx={blocked:true};c.state.forgeReconcilePending={server:'s64-es',character:'carrazera2',requestedAt:Date.now()};
 assert.equal(c.forgeReconcileTick(),false);assert.equal(navigations,0);assert.equal(c.state.forgeRecoveryTx.blocked,true);assert.equal(c.state.forgeReconcilePending,undefined);
});
test('reconciliación no repite navegación sin respuesta',()=>{
 const tx={blocked:true};const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'carrazera2'});
 c.state.forgeRecoveryTx=tx;c.state.forgeReconcilePending={server:'s64-es',character:'carrazera2',requestedAt:Date.now(),navigated:true};
 assert.equal(c.forgeReconcileTick(),false);assert.equal(tx.blocked,true);assert.equal(c.state.forgeReconcilePending,undefined);
});
test('captura de paquetes exige páginas consecutivas y rechaza duplicados sin cambiar el estado',()=>{
 const {c}=setup(),scan={items:[],pages:[],complete:false};
 assert.equal(c.forgeSnapshotPage(scan,1,[{hash:'old'}],true),true);
 assert.equal(scan.complete,false);
 assert.equal(c.forgeSnapshotPage(scan,3,[{hash:'new'}],false),false);
 assert.equal(c.forgeSnapshotPage(scan,2,[{hash:'old'}],false),false);
 assert.equal(scan.items.length,1);
 assert.equal(c.forgeSnapshotPage(scan,2,[{hash:'new'}],false),true);
 assert.equal(scan.complete,true);assert.equal(scan.items[1].page,2);
 assert.equal(c.forgeSnapshotPage(scan,3,[],false),false);
});
test('paquetes iguales con contenedores distintos se cuentan sin aceptar la misma fila dos veces',()=>{
 const {c}=setup(),scan={items:[],pages:[],complete:false};
 const a={packageId:'-101',hash:'igual'},b={packageId:'-102',hash:'igual'};
 assert.equal(c.forgeSnapshotPage(scan,1,[a,b],true),true);
 assert.equal(c.forgeSnapshotPage(scan,2,[a],false),false);
 assert.equal(c.forgeSnapshotPage(scan,2,[{packageId:'-103',hash:'igual'}],false),true);
 assert.equal(scan.items.length,3);
});
test('restos iguales a anteriores se identifican por incremento y no por hash único',()=>{
 const {c}=setup(),old={packageId:'-101',hash:'igual',source:'Herrería',basis:'18-1',amount:2,quality:0};
 const next={...old,packageId:'-102'};
 const before={complete:true,items:[old]},after={complete:true,items:[old,next]};
 const fresh=c.forgeSalvageCandidates(before,after);
 assert.equal(fresh.length,1);assert.equal(fresh[0].packageId,'-102');
 assert.equal(c.forgePackageStorageInventory(after,fresh).items.length,2);
 assert.equal(c.forgeSalvageCandidates(before,{complete:true,items:[]}),null);
});
test('solo reanuda lectura antigua anterior a cualquier envío',()=>{
 const {c,state}=setup();
 const job={slot:3,adopted:true,blocked:true,stage:'scanWatchBefore',problem:'Captura de paquetes incompleta o duplicada: identificador duplicado en página 1.'};
 state.forgeRecoveryJobs={3:job};c.forgeRecoveryJobs();assert.equal(job.stage,'watchValidate');assert.equal(job.blocked,undefined);
 job.stage='scanWatchBefore';job.blocked=true;c.forgeRecoveryJobs();assert.equal(job.blocked,true);
});
test('recuperación abre paquetes antes de mover y no repite un traslado pendiente fuera de página',()=>{
 let nav=0;const tx={stage:'collect',server:'s64-es',character:'Cuenta'};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'overview',smeltNav:()=>{nav++;return true;}});
 c.state.forgeRecoveryTx=tx;assert.equal(c.forgeRecoveryTick(),true);assert.equal(nav,1);assert.equal(tx.stage,'collect');
 tx.stage='awaitCollect';assert.equal(c.forgeRecoveryTick(),false);assert.equal(tx.blocked,true);assert.equal(nav,1);
});
test('escaneo de forja recorre páginas y solo termina tras observar la última',()=>{
 const tx={stage:'scanBefore',server:'s64-es',character:'Cuenta'},urls=[];
 const loc={origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages',assign:u=>urls.push(u)};
 let page=1;const item=hash=>({getAttribute:k=>k==='data-hash'?hash:null,closest:()=>({textContent:'Herrería'})});
 const document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[item(page===1?'old':'new')]}:s==='.paging_right_step'&&page===1?{}:null};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'packages',location:loc,document});
 c.repairItem=()=>null;c.state.forgeRecoveryTx=tx;
 assert.equal(c.forgeRecoveryTick(),true);tx.scanLoadedAt=Date.now()-6000;
 assert.equal(c.forgeRecoveryTick(),true);assert.equal(tx.scan.complete,false);assert.equal(urls.length,1);
 page=2;loc.href=urls[0];assert.equal(c.forgeRecoveryTick(),true);tx.scanLoadedAt=Date.now()-6000;
 assert.equal(c.forgeRecoveryTick(),true);assert.equal(tx.stage,'readyForge');assert.equal(tx.before.complete,true);assert.equal(tx.before.items.length,2);
});
test('escaneo de forja soporta paginación doble de GCA sin duplicados',()=>{
 const tx={stage:'scanBefore',server:'s65-es',character:'Cuenta'},urls=[];
 const loc={origin:'https://s65-es.gladiatus.gameforge.com',href:'https://s65-es.gladiatus.gameforge.com/game/index.php?mod=packages',assign:u=>urls.push(u)};
 let page=1;const item=(id,hash)=>({getAttribute:k=>k==='data-hash'?hash:null,parentElement:{getAttribute:k=>k==='data-container-number'?id:null},closest:()=>({textContent:'Herrería'})});
 const document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[item(page===1?'-101':'-102',page===1?'h1':'h2')]}:s==='.paging_right_step'&&page===1?{getAttribute:()=>'?mod=packages&page=1&page=3'}:s==='.paging_numbers_current'?{nextElementSibling:page===1?{textContent:'3'}:null}:null};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s65-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'packages',location:loc,document});
 c.repairItem=()=>null;c.state.forgeRecoveryTx=tx;
 assert.equal(c.forgeRecoveryTick(),true);tx.scanLoadedAt=Date.now()-6000;
 assert.equal(c.forgeRecoveryTick(),true);assert.equal(tx.scan.expectedPage,3);assert.match(urls[0],/page=3/);
 page=3;loc.href=urls[0];assert.equal(c.forgeRecoveryTick(),true);tx.scanLoadedAt=Date.now()-6000;
 assert.equal(c.forgeRecoveryTick(),true);assert.equal(tx.stage,'readyForge');assert.deepEqual(Array.from(tx.before.pages),[1,3]);
});
test('escaneo de forja rechaza filtros de paquetes antes de leer o mover',()=>{
 const tx={stage:'scanBefore',server:'s64-es',character:'Cuenta'};
 const location={origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages&f=7'};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'packages',location});c.state.forgeRecoveryTx=tx;
 assert.equal(c.forgeRecoveryTick(),false);assert.equal(tx.blocked,true);assert.match(tx.problem,/Filtro/);
});
test('captura duplicada reinicia lectura limitada y conserva bloqueo al persistir',()=>{
 const tx={stage:'scanWatchBefore',server:'s64-es',character:'Cuenta',scan:{items:[{hash:'same'}],pages:[1],complete:false},scanLoadedPage:2,scanLoadedAt:Date.now()-6000},urls=[];
 const location={origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages&page=2',assign:u=>urls.push(u)};
 const item={getAttribute:k=>k==='data-hash'?'same':null,closest:()=>({textContent:'Herrería'})};
 const document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[item]}:null};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'packages',location,document});c.repairItem=()=>null;c.state.forgeRecoveryTx=tx;
 assert.equal(c.forgeRecoveryTick(),true);assert.equal(tx.snapshotRetries,1);assert.equal(tx.scan,undefined);assert.equal(urls.length,1);
 tx.snapshotRetries=2;tx.scan={items:[{hash:'same'}],pages:[1],complete:false};tx.scanLoadedPage=2;tx.scanLoadedAt=Date.now()-6000;delete tx.scanNav;
 assert.equal(c.forgeRecoveryTick(),false);assert.equal(tx.blocked,true);assert.match(tx.problem,/identificador duplicado en página 2/);assert.equal(urls.length,1);
});
test('fabricación persiste pago, recursos e inicio y espera confirmación antes de cada acción',()=>{
 const tx={stage:'readyForge',server:'s64-es',character:'Cuenta',slot:0,goldReserve:100,before:{complete:true,items:[]},item:{name:'Garrote',basis:'1-1',quality:'0',level:'1',owner:'',width:1,height:1},recipe:{base:'1',prefix:'0',suffix:'0',name:'Garrote'}};
 let kind='forge_closed',balance=1000,actions=[],persisted='';
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||s===kind)}}));
 const option=(value,text)=>({value,options:[{value}],selectedOptions:[{textContent:text,getAttribute:()=>null}]});
 const elements={'#basic0':option('1','Garrote'),'#prefix0':option('0','-'),'#suffix0':option('0','-'),'#forge_infobox':{textContent:'Objeto seleccionado: Garrote Información'},
 '#slot-closed [data-rent="2"]':{textContent:'100',querySelector:s=>s==='.icon_gold'?{}:null,click:()=>{assert.equal(persisted,'awaitRent');actions.push('pago');}},
 '#resource-quality':{value:'',options:[{value:'-1',textContent:'Estándar (4/4)'}]},'#storage-to-warehouse':{click:()=>{assert.equal(persisted,'awaitResources');actions.push('recursos');}},
 '#slot-opened #forge_start':{classList:{contains:()=>false},hasAttribute:()=>false,click:()=>{assert.equal(persisted,'awaitStart');actions.push('inicio');}},
 '#slot-finished-succeeded #forge_lootbox':{textContent:'Enviar en forma de paquete',click:()=>{assert.equal(persisted,'awaitPackage');actions.push('paquete');}}};
 const document={querySelector:s=>elements[s]||null,querySelectorAll:s=>s==='#forge_nav > div'?slots:[]};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'forge',sub:'forge',document,goldBalance:()=>balance,parseGold:Number,save:()=>{persisted=tx.stage;}});c.state.forgeRecoveryTx=tx;
 c.forgeRecoveryTick();c.forgeRecoveryTick();assert.deepEqual(actions,['pago']);
 kind='forge_opened';balance=900;c.forgeRecoveryTick();c.forgeRecoveryTick();c.forgeRecoveryTick();c.forgeRecoveryTick();assert.deepEqual(actions,['pago','recursos','inicio']);
 kind='forge_crafting';c.forgeRecoveryTick();kind='forge_finished-succeeded';c.forgeRecoveryTick();assert.equal(tx.stage,'package');assert.deepEqual(actions,['pago','recursos','inicio']);
});
test('Lucius carga exactamente recursos azules disponibles, sin sustituir por estándar',()=>{
 const tx={stage:'resources',slot:0,quality:'1',recipe:{base:'1',prefix:'122',suffix:'0',name:'Garrote Lucius'}};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||s==='forge_opened')}}));
 const option=(value,text)=>({value,selectedOptions:[{textContent:text,getAttribute:()=>null}]});
 const select={value:'',options:[{value:'-1',textContent:'Estándar (4/4)'},{value:'1',textContent:'Neptuno (4/4)'}]};let clicks=0;
 const elems={'#basic0':option('1','Garrote'),'#prefix0':option('122','Lucius'),'#suffix0':option('0','-'),'#forge_infobox':{textContent:'Objeto seleccionado: Garrote Lucius Información'},'#resource-quality':select,'#storage-to-warehouse':{click:()=>clicks++}};
 const {c}=setup(null,{mod:'forge',sub:'forge',document:{querySelector:s=>elems[s]||null,querySelectorAll:()=>slots}});
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(select.value,'1');assert.equal(clicks,1);assert.equal(tx.stage,'awaitResources');
 tx.stage='resources';tx.blocked=false;select.options[1].textContent='Neptuno (1/4)';assert.equal(c.forgeCraftTick(tx),false);assert.equal(clicks,1);assert.equal(tx.blocked,true);
});
test('Lucius de la delicadeza solicita materiales Marte solo si hay cantidad suficiente',()=>{
 const tx={stage:'resources',slot:0,quality:'2',recipe:{base:'8-1',prefix:'122',suffix:'96',name:'Anillo Lucius de la delicadeza'}};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||s==='forge_opened')}}));
 const option=(value,text)=>({value,selectedOptions:[{textContent:text,getAttribute:()=>null}]});
 const select={value:'',options:[{value:'1',textContent:'Neptuno (5/5)'},{value:'2',textContent:'Marte (5/5)'}]};let clicks=0;
 const elems={'#basic0':option('8-1','Anillo'),'#prefix0':option('122','Lucius'),'#suffix0':option('96','de la delicadeza'),'#forge_infobox':{textContent:'Objeto seleccionado: Anillo Lucius de la delicadeza Información'},'#resource-quality':select,'#storage-to-warehouse':{click:()=>clicks++}};
 const {c}=setup(null,{mod:'forge',sub:'forge',document:{querySelector:s=>elems[s]||null,querySelectorAll:()=>slots}});
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(select.value,'2');assert.equal(clicks,1);
 tx.stage='resources';select.options[1].textContent='Marte (2/5)';assert.equal(c.forgeCraftTick(tx),false);assert.equal(tx.blocked,true);assert.equal(clicks,1);
});
test('recoge directamente la pieza forjada una vez y confirma un objeto nuevo en el baúl',()=>{
 const tx={stage:'package',slot:0,recipe:{base:'8-4',name:'Botas Lucius'},item:{name:'Botas Lucius',basis:''}};
 let kind='forge_finished-succeeded',stored='',moves=0,received=false;
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||s===kind)}}));
 const bag={classList:{contains:s=>s==='current'}},item=makeItem(100,'new');
 const inv={offsetWidth:256,offsetHeight:256,getBoundingClientRect:()=>({left:0,top:0,width:256,height:256}),querySelectorAll:()=>received?[item]:[]};
 const source={classList:{contains:s=>s==='item-i-8-4'},getBoundingClientRect:()=>({width:64,height:64})};
 const document={querySelector:s=>({'#inventory_nav a[data-bag-number="514"]':bag,'#inv':inv,'#itembox_forge_success .ui-draggable':source}[s]||null),querySelectorAll:s=>s==='#forge_nav > div'?slots:[]};
 const {c}=setup(null,{mod:'forge',sub:'forge',document,save:()=>{stored=tx.stage},dragFood:()=>{assert.equal(stored,'awaitDirectCollect');moves++;return true;}});
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(moves,1);assert.equal(tx.stage,'awaitDirectCollect');
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(moves,1);
 kind='forge_closed';received=true;assert.equal(c.forgeCraftTick(tx),true);assert.equal(tx.finished,true);assert.equal(tx.stage,'collected');
});
test('herrería sin submod se reconoce solo cuando sus controles están presentes',()=>{
 const tx={stage:'crafting',slot:0,recipe:{base:'1',prefix:'0',suffix:'0',name:'Garrote'}};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&['tabActive','forge_crafting'].includes(s)}}));
 let controls=true, nav=0;
 const doc={querySelector:s=>controls && ['#forge_nav','#basic0'].includes(s)?{}:null,querySelectorAll:s=>s==='#forge_nav > div'?slots:[]};
 const {c}=setup(null,{mod:'forge',sub:'',document:doc,smeltNav:()=>{nav++;return true;}});
 assert.equal(c.forgeCraftTick(tx),false);assert.equal(tx.stage,'crafting');assert.equal(nav,0);assert.ok(tx.nextForgeCheckAt>Date.now());
 controls=false;tx.stage='readyForge';assert.equal(c.forgeCraftTick(tx),true);assert.equal(nav,1);
});

test('la espera mínima entre navegaciones no bloquea la forja',()=>{
 let nav=0; const {c}=setup(null,{mod:'overview',sub:'',smeltNav:()=>{nav++;return false;}});
 c.state.lastNavigationAt=Date.now();
 const scan={stage:'scanBefore'};assert.equal(c.forgeScanTick(scan),true);assert.equal(scan.blocked,undefined);assert.equal(nav,0);
 const craft={stage:'readyForge'};assert.equal(c.forgeCraftTick(craft),true);assert.equal(craft.blocked,undefined);assert.equal(nav,0);
});
test('una forja fallida queda identificada y nunca pulsa reintento premium',()=>{
 let clicks=0;const tx={stage:'crafting',slot:0,recipe:{base:'1-1',prefix:'0',suffix:'20',name:'Garrote del conflicto'}};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&['tabActive','forge_finished-failed'].includes(s)}}));
 const document={querySelector:s=>s==='#forge_retry'?{click:()=>clicks++}:null,querySelectorAll:s=>s==='#forge_nav > div'?slots:[]};
 const {c}=setup(null,{mod:'forge',sub:'forge',document});
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(tx.stage,'failedPackage');assert.equal(tx.outcome,'failed');
 assert.equal(c.forgeCraftTick(tx),false);assert.equal(tx.blocked,true);assert.equal(clicks,0);
});
test('candidatos de restos excluyen paquetes anteriores y rechazan datos incompletos',()=>{
 const {c}=setup();
 const old={hash:'old',source:'Herrería',basis:'18-1',amount:2,quality:0};
 const item={hash:'new',source:'Herrería',basis:'18-6',amount:5,quality:0};
 const before={complete:true,items:[old]},after={complete:true,items:[old,item]};
 assert.deepEqual(Array.from(c.forgeSalvageCandidates(before,after),x=>x.hash),['new']);
 assert.equal(c.forgeSalvageCandidates({...before,complete:false},after),null);
 assert.equal(c.forgeSalvageCandidates(before,{complete:true,items:[old,{...item,amount:null}]}),null);
 assert.equal(c.forgeSalvageCandidates(before,{complete:true,items:[old,item,item]}),null);
});
test('el envío de restos se hace una sola vez y se detiene antes del depósito',()=>{
 let clicks=0,closed=false;
 const tx={stage:'failedPackage',slot:0,recipe:{name:'Garrote'},before:{complete:true,items:[]}};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||(closed?s==='forge_closed':s==='forge_finished-failed'))}}));
 const button={textContent:'Enviar en forma de paquete',click:()=>clicks++};
 const document={querySelector:s=>s==='#slot-finished-failed #forge_lootbox'?button:s==='#forge_infobox'?{textContent:'Objeto seleccionado: Garrote Información'}:null,querySelectorAll:s=>s==='#forge_nav > div'?slots:[]};
 const {c}=setup(null,{mod:'forge',sub:'forge',document});
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(clicks,1);assert.equal(tx.stage,'awaitFailedPackage');
 assert.equal(c.forgeCraftTick(tx),true);assert.equal(clicks,1);
 closed=true;assert.equal(c.forgeCraftTick(tx),true);assert.equal(tx.stage,'scanSalvage');assert.equal(tx.outcome,'failed_salvage_packaged');assert.equal(clicks,1);
});
test('no envía restos si cambió la pieza o falta captura previa completa',()=>{
 let clicks=0,preview='Garrote';
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&['tabActive','forge_finished-failed'].includes(s)}}));
 const document={querySelector:s=>s==='#slot-finished-failed #forge_lootbox'?{textContent:'Enviar en forma de paquete',click:()=>clicks++}:s==='#forge_infobox'?{textContent:`Objeto seleccionado: ${preview} Información`}:null,querySelectorAll:()=>slots};
 const {c}=setup(null,{mod:'forge',sub:'forge',document});
 for(const before of [undefined,{complete:false,items:[]}]) {const tx={stage:'failedPackage',slot:0,recipe:{name:'Garrote'},before};assert.equal(c.forgeCraftTick(tx),false);assert.equal(tx.blocked,true);}
 preview='Otra pieza';const tx={stage:'failedPackage',slot:0,recipe:{name:'Garrote'},before:{complete:true,items:[]}};
 assert.equal(c.forgeCraftTick(tx),false);assert.equal(tx.blocked,true);assert.equal(clicks,0);
});
test('calidad de paquete verde sin atributo exige clase inequívoca',()=>{
 const {c}=setup();
 const item=(raw,classes)=>({getAttribute:()=>raw,classList:{contains:s=>classes.includes(s)}});
 assert.equal(c.forgePackageQuality(item(null,['item-i-green'])),0);
 assert.equal(c.forgePackageQuality(item(null,[])),null);
 assert.equal(c.forgePackageQuality(item(null,['item-i-green','item-i-blue'])),null);
 assert.equal(c.forgePackageQuality(item('1',['item-i-green'])),null);
 assert.equal(c.forgePackageQuality(item('1',['item-i-blue'])),1);
 assert.equal(c.forgePackageQuality(item('5',[])),null);
});
test('escaneo tras fallo identifica restos y prepara nueva comprobación de fuente',()=>{
 const tx={stage:'scanSalvage',before:{complete:true,items:[{hash:'old'}]},scan:{items:[],pages:[],complete:false},scanLoadedPage:1,scanLoadedAt:Date.now()-6000};
 const item={getAttribute:k=>({'data-hash':'new','data-basis':'18-1','data-amount':'2','data-quality':'-1'}[k]??null),closest:()=>({textContent:'Herrería'})};
 const location={origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages'};
 const document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[item]}:null};
 const {c}=setup(null,{mod:'packages',location,document});c.repairItem=()=>null;
 assert.equal(c.forgeScanTick(tx),true);assert.equal(tx.stage,'scanStorage');assert.equal(tx.salvage.length,1);assert.equal(tx.salvage[0].hash,'new');
});
test('depósito guarda solo paquetes una vez y confirma saldos tras recargar',()=>{
 let clicks=0,reloads=0,stock={'1':{'-1':10}};
 const inv={checked:true,click(){this.checked=false;}},pkg={checked:false,click(){this.checked=true;}};
 const button={disabled:false,click(){clicks++;assert.equal(tx.stage,'awaitStorage');}};
 const options=[{value:'1',textContent:'Madera'}];
 const document={querySelector:s=>({'#from-inventory':inv,'#from-packages':pkg,'#store':button,'#remove-resource-amount':{getAttribute:()=>JSON.stringify(stock)}}[s]||null),querySelectorAll:s=>s==='#remove-resource-type option'?options:[]};
 const tx={stage:'storeSalvage',storageScannedAt:Date.now(),storageInventory:{complete:true,items:[{basis:'18-1',name:'Madera',amount:3,quality:-1}]}};
 const {c}=setup(null,{mod:'forge',sub:'storage',document,location:{reload:()=>reloads++}});
 assert.equal(c.forgeStorageTick(tx),true);assert.equal(inv.checked,false);assert.equal(clicks,0);
 assert.equal(c.forgeStorageTick(tx),true);assert.equal(pkg.checked,true);assert.equal(clicks,0);
 assert.equal(c.forgeStorageTick(tx),true);assert.equal(clicks,1);assert.equal(tx.stage,'awaitStorage');
 tx.actionAt=Date.now()-4000;assert.equal(c.forgeStorageTick(tx),true);assert.equal(reloads,1);assert.equal(clicks,1);
 stock={'1':{'-1':13}};assert.equal(c.forgeStorageTick(tx),true);assert.equal(tx.finished,true);assert.equal(tx.outcome,'failed_salvage_stored');assert.equal(clicks,1);
});
test('depósito no repite envío incierto y bloquea capacidad insuficiente',()=>{
 let clicks=0;const controls={'#from-inventory':{checked:false},'#from-packages':{checked:true},'#store':{click:()=>clicks++},'#remove-resource-amount':{getAttribute:()=>JSON.stringify({'1':{'-1':99999}})}};
 const document={querySelector:s=>controls[s]||null,querySelectorAll:()=>[{value:'1',textContent:'Madera'}]};
 const {c}=setup(null,{mod:'forge',sub:'storage',document});
 const tx={stage:'storeSalvage',storageScannedAt:Date.now(),storageInventory:{complete:true,items:[{basis:'18-1',name:'Madera',amount:1,quality:-1}]}};
 assert.equal(c.forgeStorageTick(tx),false);assert.equal(tx.blocked,true);assert.equal(clicks,0);
 const pending={stage:'awaitStorage',actionAt:Date.now()-31000,storageReloaded:true,storageExpected:[{id:'1',quality:'-1',before:1,amount:1,after:2}]};
 assert.equal(c.forgeStorageTick(pending),false);assert.equal(pending.blocked,true);assert.equal(clicks,0);
});
test('depósito no procesa fuentes con trozos de pergamino',()=>{
 const {c}=setup(),salvage={hash:'resto',basis:'18-1',amount:1,quality:0};
 assert.equal(c.forgePackageStorageInventory({complete:true,items:[salvage,{hash:'scroll',basis:'18-71',amount:1,quality:0}]},[salvage]),null);
});
test('segunda lectura de paquetes bloquea si cambia la fuente antes del depósito',()=>{
 const salvage={hash:'new',basis:'18-1',amount:2,quality:-1},tx={stage:'scanStorage',salvage:[salvage],storageInventory:{complete:true,items:[salvage]},scan:{items:[],pages:[],complete:false},scanLoadedPage:1,scanLoadedAt:Date.now()-6000};
 const item=amount=>({getAttribute:k=>({'data-hash':'new','data-basis':'18-1','data-amount':String(amount),'data-quality':'-1'}[k]??null),closest:()=>({textContent:'Herrería'})});
 const document={querySelector:s=>s==='#packages'?{querySelectorAll:()=>[item(3)]}:null};
 const location={origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages'};
 const {c}=setup(null,{mod:'packages',location,document});c.repairItem=()=>null;
 assert.equal(c.forgeScanTick(tx),false);assert.equal(tx.blocked,true);assert.match(tx.problem,/fuente/);
});
test('el depósito rechaza fuentes incompletas, saldos desconocidos y excedentes acumulados',()=>{
 const {c}=setup();
 const a={basis:'18-1',amount:2,quality:-1}, b={basis:'18-1',amount:3,quality:-1};
 const stock={'1':{'-1':99994}};
 assert.equal(c.forgeStorageCapacitySafe({complete:true,items:[a,b]},stock),true);
 assert.equal(c.forgeStorageCapacitySafe({complete:true,items:[a,b]},{'1':{'-1':99995}}),false);
 assert.equal(c.forgeStorageCapacitySafe({complete:false,items:[a]},stock),false);
 assert.equal(c.forgeStorageCapacitySafe({complete:true,items:[a]},{}),false);
 assert.equal(c.forgeStorageCapacitySafe({complete:true,items:[{...a,quality:5}]},stock),false);
});
test('previsión del depósito incluye toda la fuente y exige saldo exacto posterior',()=>{
 const {c}=setup();
 const inventory={complete:true,items:[{basis:'18-1',amount:2,quality:-1},{basis:'18-1',amount:3,quality:-1},{basis:'18-6',amount:4,quality:0}]};
 const before={'1':{'-1':15},'6':{'0':12}};
 const expected=c.forgeStorageExpected(inventory,before);
 assert.equal(expected.length,2);
 assert.equal(c.forgeStorageResultMatches(expected,{'1':{'-1':20},'6':{'0':16}}),true);
 assert.equal(c.forgeStorageResultMatches(expected,{'1':{'-1':20},'6':{'0':15}}),false);
 assert.equal(c.forgeStorageResultMatches(expected,{'1':{'-1':20}}),false);
 assert.equal(c.forgeStorageExpected({...inventory,complete:false},before),null);
 assert.equal(c.forgeStorageExpected(inventory,{'1':{'-1':99998},'6':{'0':12}}),null);
});
test('fuente de paquetes incluye recursos anteriores y rechaza contenido de tipo desconocido',()=>{
 const {c}=setup();
 const old={hash:'old',basis:'18-1',amount:3,quality:-1},fresh={hash:'new',basis:'18-1',amount:2,quality:-1},gear={hash:'gear',basis:'8-4'};
 const scan={complete:true,items:[old,fresh,gear]};
 const inventory=c.forgePackageStorageInventory(scan,[fresh]);
 assert.deepEqual(Array.from(inventory.items,x=>x.hash),['old','new']);
 assert.equal(c.forgeStorageExpected(inventory,{'1':{'-1':99996}}),null);
 assert.equal(c.forgePackageStorageInventory({...scan,items:[...scan.items,{hash:'unknown',basis:''}]},[fresh]),null);
 assert.equal(c.forgePackageStorageInventory({...scan,complete:false},[fresh]),null);
 assert.equal(c.forgePackageStorageInventory(scan,[{hash:'missing'}]),null);
});

test('fabricación no paga con receta distinta o precio premium',()=>{
 for(const bad of ['receta','premium']) {
  let clicks=0;const tx={stage:'readyForge',slot:0,goldReserve:100,before:{complete:true,items:[]},item:{name:'Garrote',basis:'1-1',quality:'0',level:'1',owner:'',width:1,height:1},recipe:{base:'1',prefix:'0',suffix:'0',name:'Garrote'}};
  const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&['tabActive','forge_closed'].includes(s)}}));
  const select=value=>({value,options:[{value}],selectedOptions:[{textContent:'Garrote',getAttribute:()=>null}]});
  const elems={'#basic0':select('1'),'#prefix0':select('0'),'#suffix0':select('0'),'#forge_infobox':{textContent:bad==='receta'?'Objeto seleccionado: Otro Información':'Objeto seleccionado: Garrote Información'},'#slot-closed [data-rent="2"]':{textContent:'100',querySelector:s=>s==='.icon_gold'||bad==='premium'?{}:null,click:()=>clicks++}};
  if(bad==='receta')tx.recipePreviewAt=Date.now()-16000;
  const {c}=setup(null,{mod:'forge',sub:'forge',document:{querySelector:s=>elems[s]||null,querySelectorAll:()=>slots},parseGold:Number});c.forgeCraftTick(tx);assert.equal(clicks,0);assert.equal(tx.blocked,true);
 }
});
test('fabricación no paga si la pieza futura no se puede identificar para recuperarla',()=>{
 let clicks=0;const tx={stage:'readyForge',slot:0,goldReserve:100,before:{complete:true,items:[]},recipe:{base:'1',prefix:'0',suffix:'0',name:'Garrote'}};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&['tabActive','forge_closed'].includes(s)}}));
 const select=value=>({value,options:[{value}],selectedOptions:[{textContent:'Garrote',getAttribute:()=>null}]});
 const elems={'#basic0':select('1'),'#prefix0':select('0'),'#suffix0':select('0'),'#forge_infobox':{textContent:'Objeto seleccionado: Garrote Información'},'#slot-closed [data-rent="2"]':{textContent:'100',querySelector:s=>s==='.icon_gold'?{}:null,click:()=>clicks++}};
 const {c}=setup(null,{mod:'forge',sub:'forge',document:{querySelector:s=>elems[s]||null,querySelectorAll:()=>slots},parseGold:Number});c.forgeCraftTick(tx);
 assert.equal(clicks,0);assert.equal(tx.blocked,true);assert.match(tx.problem,/identidad recuperable/);
});
test('identifica únicamente pieza nueva de herrería con capturas completas',()=>{
 const {c}=setup();const expected={name:'Anillo azul',basis:'6-1'};
 const row=hash=>({hash,name:'Anillo azul',basis:'6-1',source:'Herrería'});
 const before={complete:true,items:[row('old')]};
 assert.equal(c.forgePackageCandidate(before,{complete:true,items:[row('old'),row('new')]},expected),'new');
 assert.equal(c.forgePackageCandidate(before,{complete:true,items:[row('new'),row('new2')]},expected),null);
 assert.equal(c.forgePackageCandidate(before,{complete:false,items:[row('new')]},expected),null);
 assert.equal(c.forgePackageCandidate(before,{complete:true,items:[{...row('new'),source:'Subasta'}]},expected),null);
 const unknownBasis={name:'Anillo azul',basis:''};
 assert.equal(c.forgePackageCandidate(before,{complete:true,items:[row('old'),row('new')]},unknownBasis),'new');
 assert.equal(c.forgePackageCandidate(before,{complete:true,items:[row('new'),{...row('new2'),basis:'6-2'}]},unknownBasis),null);
 assert.equal(c.forgePackageCandidate(before,{complete:true,items:[{...row('new'),basis:''}]},unknownBasis),null);
});
test('recogida de forja guarda intención antes de mover y confirma baúl',()=>{
 const row={hash:'new',name:'Botas Lucius',basis:'8-4',source:'Herrería'};
 const tx={stage:'collect',server:'s64-es',character:'Cuenta',before:{complete:true,items:[]},after:{complete:true,items:[row]}};
 const itemEl=makeItem(100,'new');itemEl.hasAttribute=()=>true;itemEl.closest=()=>({textContent:'Herrería'});
 let stored='',moves=0,received=false;
 const inv={querySelectorAll:()=>received?[itemEl]:[]},packages={querySelectorAll:()=>received?[]:[itemEl]},bag={classList:{contains:()=>true}};
 const document={querySelector:s=>({'#inventory_nav a[data-bag-number="514"]':bag,'#inv':inv,'#packages':packages}[s]||null)};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'packages',document,window:{},MouseEvent:class {},save:()=>{stored=tx.stage;}});
 tx.item={name:'Botas Lucius',basis:'',quality:'0'};c.state.forgeRecoveryTx=tx;
 itemEl.dispatchEvent=()=>{assert.equal(stored,'awaitCollect');moves++;};
 assert.equal(c.forgeRecoveryTick(),true);assert.equal(moves,1);assert.equal(tx.recoveredItem.quality,'2');
 assert.equal(c.forgeRecoveryTick(),true);assert.equal(moves,1);
 received=true;assert.equal(c.forgeRecoveryTick(),true);assert.equal(tx.stage,'collected');assert.equal(tx.finished,true);
});
test('recogida incierta no se repite al expirar y queda bloqueada',()=>{
 const tx={stage:'awaitCollect',server:'s64-es',character:'Cuenta',hash:'new',actionAt:Date.now()-31000,item:{}};
 let moves=0;const empty={querySelectorAll:()=>[]},bag={classList:{contains:()=>true}};
 const document={querySelector:s=>({'#inventory_nav a[data-bag-number="514"]':bag,'#inv':empty,'#packages':empty}[s]||null)};
 const {c}=setup(null,{ownerActive:true,captcha:()=>false,verified:()=>true,host:'s64-es.gladiatus.gameforge.com',accountName:'Cuenta',mod:'packages',document,window:{},save:()=>{},MouseEvent:class {constructor(){moves++;}}});
 c.state.forgeRecoveryTx=tx;assert.equal(c.forgeRecoveryTick(),false);assert.equal(tx.blocked,true);assert.match(tx.problem,/no se repetirá/);assert.equal(moves,0);
});
test('error antes de iniciar reparación se aplaza sin inventar pieza pendiente',()=>{const x=setup(null,{goldBalance:()=>{throw new TypeError('dato privado');}});assert.equal(x.c.safeRepairTick(),false);assert.equal(x.state.repairTx,null);assert.ok(x.state.repairNextAt>Date.now());assert.match(x.state.message,/antes de mover ninguna pieza/);assert.doesNotMatch(x.state.message,/dato privado/);});
test('error de saldo identifica fase sin exponer el mensaje original',()=>{const x=setup(null,{goldBalance:()=>{throw new TypeError('dato privado');}});assert.equal(x.c.safeRepairTick(),false);assert.match(x.state.message,/TypeError \(saldo\)/);assert.equal(x.state.repairTx,null);});
test('error con reparación pendiente conserva bloqueo incluso si falla lectura de equipo',()=>{const tx={stage:'equip',at:Date.now(),slot:'10',item:{name:'Botas'}};const x=setup(tx,{document:{querySelector:()=>{throw new TypeError('detalle privado');},querySelectorAll:()=>[]}});assert.equal(x.c.safeRepairTick(),true);assert.equal(tx.blocked,true);assert.match(tx.problem,/TypeError, etapa equip/);assert.doesNotMatch(tx.problem,/detalle privado/);});
test('baúl III parcialmente ocupado reserva un hueco contiguo sin mover objetos',()=>{const x=setup(),el={getAttribute:k=>({'data-hash':'reservado','data-container-number':'514','data-measurement-x':'2','data-measurement-y':'2'}[k]??null),getBoundingClientRect:()=>({left:0,top:0})};const inv={offsetWidth:128,offsetHeight:128,getBoundingClientRect:()=>({left:0,top:0,width:128,height:128}),querySelectorAll:()=>[el]};const rect=x.c.realRepairFreeRect(inv,{width:2,height:2});assert.equal(rect.left,64);assert.equal(rect.top,0);});
test('equipo remoto encuentra espacio en baúl I sin aceptar objetos de otro baúl',()=>{const x=setup(),el={getAttribute:k=>({'data-hash':'reservado','data-container-number':'512','data-measurement-x':'1','data-measurement-y':'1'}[k]??null),getBoundingClientRect:()=>({left:0,top:0})};const inv={offsetWidth:64,offsetHeight:64,getBoundingClientRect:()=>({left:0,top:0,width:64,height:64}),querySelectorAll:()=>[el]};assert.equal(x.c.realRepairFreeRect(inv,{width:1,height:1},'512').left,32);assert.equal(x.c.realRepairFreeRect(inv,{width:1,height:1},'514'),null);});
test('baúl III rechaza huecos fragmentados e identidad desconocida',()=>{const x=setup(),make=(left,top,hash)=>({getAttribute:k=>({'data-hash':hash,'data-container-number':'514','data-measurement-x':'1','data-measurement-y':'1'}[k]??null),getBoundingClientRect:()=>({left,top})});let items=[make(0,0,'a'),make(32,32,'b')];const inv={offsetWidth:64,offsetHeight:64,getBoundingClientRect:()=>({left:0,top:0,width:64,height:64}),querySelectorAll:()=>items};assert.equal(x.c.realRepairFreeRect(inv,{width:2,height:1}),null);items=[make(0,0,'')];assert.equal(x.c.realRepairFreeRect(inv,{width:1,height:1}),null);});
test('inicia reparación en baúl III parcialmente lleno apuntando al hueco',()=>{const equipped=makeItem(),other={getAttribute:k=>({'data-hash':'other','data-container-number':'514','data-measurement-x':'2','data-measurement-y':'2'}[k]??null),getBoundingClientRect:()=>({left:0,top:0})};const inv={offsetWidth:128,offsetHeight:128,getBoundingClientRect:()=>({left:0,top:0,width:128,height:128}),querySelectorAll:()=>[other]},bag={classList:{contains:()=>true},getAttribute:()=> 'true'},document={querySelector:s=>s==='#inv'?inv:s.includes('data-bag-number')?bag:null,querySelectorAll:s=>s.startsWith('#char')?[equipped]:[]};let target;const x=setup(null,{document,dragFood:(_item,dest)=>{target=dest.getBoundingClientRect();return true;}});x.c.repairFreeRect=x.c.realRepairFreeRect;assert.equal(x.c.repairTick(),true);assert.equal(x.state.repairTx.stage,'unequip');assert.equal(target.left,64);assert.equal(target.top,0);});
test('lee refinamiento y no confunde durabilidad',()=>{let x=setup();let item=x.c.repairItem(makeItem(37));assert.equal(item.refinement,37);assert.equal(item.basis,'8-4');});
test('ignora equipo sin refinamiento o con datos incompletos',()=>{let x=setup(),item=makeItem();item.getAttribute=k=>k==='data-tooltip'?JSON.stringify([[['Prueba','white'],['Durabilidad 5/100 (5%)','white']]]):null;assert.equal(x.c.repairItem(item),null);});
test('reserva de oro insuficiente no retira equipo',()=>{let {c,state}=setup(null,{goldBalance:()=>74030});assert.equal(c.repairTick(),false);assert.equal(state.repairTx,null);assert.ok(state.repairNextAt>Date.now());});
test('operacion ambigua conserva pieza y deja continuar el bot',()=>{let {c,state}=setup({stage:'desconocido',at:Date.now(),item:{name:'Botas'}});state.running=true;assert.equal(c.repairTick(),true);assert.equal(state.repairTx.blocked,true);assert.equal(state.running,true);assert.equal(c.repairTick(),false);});
test('sin recursos seguros prepara cancelación sin elegir calidad superior',()=>{const opts=[{value:'-1',textContent:'Estándar (0/4)'},{value:'0',textContent:'Ceres (1/4)'},{value:'1',textContent:'Neptuno (4/4)'}],tx={stage:'resources',at:Date.now(),slotIndex:0,item:{name:'Botas',refinementValue:10}};const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||s==='forge_opened')}}));let clicks=0;const doc={querySelectorAll:()=>slots,querySelector:s=>s==='#resource-quality'?{options:opts}:s==='#storage-to-warehouse'?{click:()=>clicks++}:null};const {c}=setup(tx,{mod:'forge',sub:'workbench',document:doc});c.repairTick();assert.equal(tx.stage,'cancel');assert.equal(clicks,0);});
test('espera disponibilidad de Crazy Addon antes de cancelar',()=>{const tx={stage:'resources',at:Date.now(),slotIndex:0,item:{name:'Botas'}},slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||s==='forge_opened')}}));const doc={querySelectorAll:()=>slots,querySelector:s=>s==='#resource-quality'?{options:[{value:'-1',textContent:'Estándar'},{value:'0',textContent:'Ceres'}]}:s==='#storage-to-warehouse'?{}:null};const {c}=setup(tx,{mod:'forge',sub:'workbench',document:doc});c.repairTick();assert.equal(tx.stage,'resources');});
test('cancelación confirma diálogo y espera cierre antes de buscar paquete',()=>{const tx={stage:'cancel',at:Date.now(),slotIndex:0,item:{name:'Botas'}},events=[];let closed=false;const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||(closed?s==='forge_closed':s==='forge_opened'))}}));const dialog={textContent:'Si cancelas el proceso, recibirás de vuelta todos los objetos depositados.'},cancel={textContent:'Cancelar',click:()=>events.push('cancel')},confirm={textContent:'Sí',click:()=>events.push('confirm')};const doc={querySelectorAll:()=>slots,querySelector:s=>({'#slot-opened #forge_cancel_lease':cancel,'#blackoutDialogForgeCancel':dialog,'#linkForgeCancel':confirm}[s]||null)};const {c}=setup(tx,{mod:'forge',sub:'workbench',document:doc});c.repairTick();c.repairTick();assert.equal(tx.stage,'awaitCancel');assert.deepEqual(events,['cancel','confirm']);closed=true;c.repairTick();assert.equal(tx.stage,'search');assert.equal(tx.cancelled,true);});
test('cancelación acepta input submit Sí con encabezado ¿Seguro que quieres cancelar el proceso?',()=>{const tx={stage:'confirmCancel',at:Date.now(),actionAt:Date.now(),slotIndex:0,item:{name:'Botas'}},events=[];const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&(s==='tabActive'||s==='forge_opened')}}));const dialog={textContent:'¿Seguro que quieres cancelar el proceso? Sí No'},confirm={textContent:'',value:'Sí',click:()=>events.push('confirm')};const doc={querySelectorAll:()=>slots,querySelector:s=>({'#blackoutDialogForgeCancel':dialog,'#linkForgeCancel':confirm}[s]||null)};const {c}=setup(tx,{mod:'forge',sub:'workbench',document:doc});c.repairTick();assert.equal(tx.stage,'awaitCancel');assert.deepEqual(events,['confirm']);assert.equal(tx.cancelled,true);});
test('pieza cancelada vuelve del paquete y se verifica equipada antes de continuar',()=>{
 const item={name:'Botas',hash:'old',basis:'8-4',quality:'2',level:'104',owner:'CassiusFerox',width:2,height:2,refinementValue:10,refinementMax:100};
 const tx={stage:'find',cancelled:true,reason:'Sin material',slot:'10',item,at:Date.now(),loadedAt:Date.now()-6000,packageFilter:{query:'Botas',type:'0'},scan:{pages:[],matches:[],fingerprints:{}}};let inventory=[],equipped=null,listed=true,drags=0;
 const el={getAttribute:k=>k==='data-hash'?'new':null,hasAttribute:()=>true,closest:()=>({textContent:'Banco de trabajo'}),dispatchEvent:()=>{listed=false;inventory=[el]}};el.mock={...item,hash:'new',refinement:10,el};
 const bag={classList:{contains:()=>true}},inv={querySelectorAll:()=>inventory},packages={querySelectorAll:()=>listed?[el]:[]},target={querySelector:()=>equipped};
 const doc={querySelector:s=>({'#inventory_nav a[data-bag-number="514"]':bag,'#inv':inv,'#packages':packages,'#char > .ui-droppable[data-container-number="10"]':target}[s]||null)};
 const {c,state}=setup(tx,{mod:'packages',document:doc,params:new URLSearchParams('f=0&fq=-1&qry=Botas'),location:{origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages&f=0&fq=-1&qry=Botas'},window:{},MouseEvent:class {},dragFood:()=>{drags++;return true;}});c.repairItem=e=>e?.mock||null;c.repairBagReady=()=>true;
 c.repairTick();assert.equal(tx.stage,'collect');c.repairTick();assert.equal(tx.stage,'equip');c.mod='overview';c.params=new URLSearchParams('mod=overview');c.repairTick();assert.equal(tx.stage,'verifyEquip');assert.equal(drags,1);assert.ok(state.repairTx);equipped=el;inventory=[];c.repairTick();assert.equal(state.repairTx,null);assert.ok(state.repairNextAt>Date.now());
});
test('la rutina se conserva activa al desmarcar el modulo',()=>{let {c,state}=setup({stage:'unknown',at:Date.now(),item:{name:'Botas'}},{BUILD_CONFIG:{modules:{repair:false}}});assert.equal(c.repairTick(),true);assert.equal(state.repairTx.blocked,true);});
test('ciclo simulado preserva la prioridad hasta reequipar la misma pieza',()=>{
 const original={name:'Botas',hash:'old',basis:'8-4',quality:'2',level:'104',owner:'CassiusFerox',width:2,height:2,refinementMax:100};
 const tx={stage:'preview',slot:'10',slotIndex:0,packageFilter:{query:'Botas',type:'0',optimized:false},item:original,at:Date.now(),actionAt:Date.now()},bag={classList:{contains:()=>true},getAttribute:()=> 'true'}, inv={querySelectorAll:s=>s==='.ui-draggable'?[]:inventory};let inventory=[],slotState='forge_closed',balance=200000, clicked=[],equipped=null;
 const old={...original,refinement:10},renewed={...original,hash:'new',refinement:100};
 const oldEl={mock:old},newEl={mock:renewed,getAttribute:k=>k==='data-hash'?'new':null,hasAttribute:()=>true,closest:()=>({textContent:'\n    Banco de trabajo\n    Caduca'}),dispatchEvent:()=>clicked.push('collect')};old.el=oldEl;renewed.el=newEl;
 const pay={textContent:'1000',querySelector:s=>s==='.icon_gold'?{}:null,click:()=>clicked.push('rent')};const option={value:'-1',textContent:'Estándar (37/37)'};const quality={value:'-1',options:[option,{value:'0',textContent:'Ceres (37/37)'}]};const add={click:()=>clicked.push('resources')};const start={classList:{contains:()=>false},click:()=>clicked.push('start')};const send={textContent:'Enviar en forma de paquete',click:()=>clicked.push('package')};const target={querySelector:()=>equipped};const packages={querySelectorAll:s=>s==='[data-hash]'?[]:[newEl]};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'?i===0:s===slotState&&i===0}}));
 const form={method:'post',getAttribute:()=>'/game/index.php?mod=packages&submod=search',querySelector:s=>s==='input[name="qry"]'?{}:s==='select[name="f"]'?{value:'0'}:s==='select[name="fq"]'?{value:'-1'}:s==='[type="submit"]'?{click:()=>clicked.push('search')}:null};
 const doc={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:s=>({'#inventory_nav a[data-bag-number="514"]':bag,'#inv':inv,'#slot-closed #itembox [data-basis]':oldEl,'#slot-closed [data-rent="2"]':pay,'#resource-quality':quality,'#content':{textContent:'Botas'},'#forge_refinement_base':{textContent:'100'},'#storage-to-warehouse':add,'#slot-opened #forge_start':start,'#slot-finished-succeeded #forge_lootbox':send,'#packages':packages,'#pf':form,'#char > .ui-droppable[data-container-number="10"]':target}[s]||null)};
 const {c,state}=setup(tx,{document:doc,mod:'forge',sub:'workbench',goldBalance:()=>balance,parseGold:s=>Number(s),location:{origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages&f=0&fq=-1&qry=Botas'},window:{},MouseEvent:class {},dragFood:()=>{clicked.push('equip');return true;}});c.repairItem=e=>e?.mock||null;
 c.repairTick();assert.equal(tx.stage,'rent');balance=199000;slotState='forge_opened';c.repairTick();assert.equal(tx.stage,'resources');c.repairTick();assert.equal(tx.stage,'start');c.repairTick();assert.equal(tx.stage,'crafting');slotState='forge_finished-succeeded';c.repairTick();c.repairTick();assert.equal(tx.stage,'awaitPackage');slotState='forge_closed';c.repairTick();assert.equal(tx.stage,'search');
 c.mod='packages';c.sub='';c.repairTick();assert.equal(tx.stage,'find');c.params=new URLSearchParams('mod=packages&f=0&fq=-1&qry=Botas');tx.loadedAt=Date.now()-6000;c.repairTick();assert.equal(tx.stage,'collect');inventory=[newEl];c.repairTick();assert.equal(tx.stage,'equip');
 c.mod='overview';c.params=new URLSearchParams('mod=overview');c.repairTick();assert.equal(tx.stage,'verifyEquip');equipped=newEl;inventory=[];c.repairTick();assert.equal(state.repairTx,null);assert.deepEqual(clicked,['rent','resources','start','package','search','collect','equip']);
});



test('programa la revisión desde otra pantalla sin iniciar una reparación',()=>{
 const link={getAttribute:()=>'/game/index.php?mod=overview'},calls=[];
 const {c,state}=setup(null,{mod:'location',location:{origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=location'},document:{querySelector:()=>link},navigation:(el,msg)=>{calls.push(msg);return true;}});
 assert.equal(c.repairTick(),true);assert.equal(state.repairTx,null);assert.match(calls[0],/refinamiento/);
});
test('navegación a reparación funciona sin iteradores URL entre ámbitos Firefox',()=>{
 const link={getAttribute:()=>'/game/index.php?mod=overview'},calls=[];
 const FirefoxURL=class extends URL{constructor(...a){super(...a);this.searchParams.keys=()=>({});}};
 const {c,state}=setup(null,{URL:FirefoxURL,mod:'location',location:{origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=location'},document:{querySelector:()=>link},navigation:()=>{calls.push('overview');return true;}});
 assert.equal(c.safeRepairTick(),true);assert.equal(state.repairTx,null);assert.deepEqual(calls,['overview']);
});
test('espera carga de baúl III antes de iniciar la pieza elegible',()=>{
 let selected=false,moved=0;const item=makeItem(50);const bag={classList:{contains:()=>selected},getAttribute:()=> 'true',click:()=>{selected=true;}};const inv={querySelector:()=>null,querySelectorAll:()=>[]};
 const doc={querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:null,querySelectorAll:s=>s.startsWith('#char')?[item]:[]};
 const {c,state}=setup(null,{document:doc,dragFood:()=>{moved++;return true;}});
 assert.equal(c.repairTick(),true);assert.equal(state.repairTx,null);assert.equal(selected,true);
 assert.equal(c.repairTick(),true);assert.equal(state.repairTx,null);assert.equal(moved,0);
 state.repairBagSwitchAt-=5000;assert.equal(c.repairTick(),true);assert.equal(state.repairTx.stage,'unequip');assert.equal(moved,1);
});
test('no inicia ni navega a reparar con transacción de oro pendiente',()=>{const {c,state}=setup();state.goldTx={manualReview:true};c.mod='location';assert.equal(c.repairTick(),false);assert.equal(state.repairTx,null);});
test('acepta Ceres confirmado aunque GCA restablezca el selector a estándar',()=>{let clicks=0,now=Date.now();const tx={stage:'start',at:now,actionAt:now,slotIndex:0,resourceQuality:'0',item:{name:'Anillo',refinementMax:100}};const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'&&i===0}}));const start={classList:{contains:()=>false},click:()=>clicks++};const doc={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:s=>({'#slot-opened #forge_start':start,'#resource-quality':{value:'-1'},'#content':{textContent:'Anillo'},'#forge_refinement_base':{textContent:'100'}}[s]||null)};const x=setup(tx,{mod:'forge',sub:'workbench',document:doc,parseGold:Number});assert.equal(x.c.repairTick(),true);assert.equal(clicks,1);assert.equal(tx.stage,'crafting');});
test('nunca inicia reparación si la calidad guardada es superior a Ceres',()=>{let clicks=0,now=Date.now();const tx={stage:'start',at:now,actionAt:now,slotIndex:0,resourceQuality:'1',item:{name:'Anillo'}};const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'&&i===0}}));const start={classList:{contains:()=>false},click:()=>clicks++};const doc={querySelectorAll:()=>slots,querySelector:s=>s==='#slot-opened #forge_start'?start:null};const x=setup(tx,{mod:'forge',sub:'workbench',document:doc});x.c.repairTick();assert.equal(clicks,0);assert.equal(tx.blocked,true);});
test('solo libera operación bloqueada al verificar pieza en la ranura original',()=>{const el=makeItem(100,'new'),parsed=setup().c.repairItem(el);const item={...parsed,hash:'old'};const tx={blocked:true,slot:'6',item};const target={querySelector:()=>el};const doc={querySelector:()=>target};const x=setup(tx,{document:doc});x.state.running=false;assert.equal(x.c.repairAcknowledge(),true);assert.equal(x.state.repairTx,null);const y=setup({...tx,slot:'7'},{document:{querySelector:()=>null}});y.state.running=false;assert.equal(y.c.repairAcknowledge(),false);assert.ok(y.state.repairTx);});
test('pieza original equipada sin reparar no libera la cola',()=>{const el=makeItem(50,'old'),parsed=setup().c.repairItem(el),tx={blocked:true,slot:'6',item:parsed};const x=setup(tx,{document:{querySelector:()=>({querySelector:()=>el})}});x.state.running=true;assert.equal(x.c.repairAcknowledge(true),false);assert.equal(x.state.repairTx,tx);});
test('comprueba pieza original antes del pago sin mover ni repetir operaciones',()=>{const el=makeItem(50,'old'),item=setup().c.repairItem(el),problem='Pieza original no identificable en baúl III.';const tx={blocked:true,stage:'workbench',problem,slot:'6',item};const x=setup(tx,{document:{querySelector:()=>({querySelector:()=>el})}});x.state.running=true;assert.equal(x.c.repairAcknowledge(true),true);assert.equal(x.state.repairTx,null);const y=setup({...tx,item:{...item,hash:'otro'}},{document:{querySelector:()=>({querySelector:()=>el})}});assert.equal(y.c.repairAcknowledge(true),false);assert.ok(y.state.repairTx);});
test('bloqueo previo al pago vuelve a visión general solo para comprobar',()=>{let calls=0;const link={getAttribute:()=>'/game/index.php?mod=overview'},tx={blocked:true,stage:'workbench',problem:'Pieza original no identificable en baúl III.',slot:'6',item:{}};const x=setup(tx,{mod:'forge',location:{origin:'https://s1-es.gladiatus.gameforge.com',href:'https://s1-es.gladiatus.gameforge.com/game/index.php'},document:{querySelector:()=>link},navigation:()=>{calls++;return true;}});assert.equal(x.c.repairTick(),true);assert.equal(tx.blocked,true);assert.equal(calls,1);assert.equal(x.c.repairTick(),false);assert.equal(calls,1);});
test('si pieza sigue equipada, error de reparación se aísla y bot continúa',()=>{const el=makeItem(100,'new'),parsed=setup().c.repairItem(el),tx={stage:'unknown',at:Date.now(),slot:'6',item:{...parsed,hash:'old'}};const x=setup(tx,{document:{querySelector:()=>({querySelector:()=>el})}});x.state.running=true;assert.equal(x.c.repairTick(),true);assert.equal(x.state.repairTx,null);assert.equal(x.state.running,true);assert.match(x.state.message,/continúo/);});
test('abre la ciudad cuando el enlace del banco no está visible',()=>{const calls=[],tx={stage:'workbench',at:Date.now(),slot:'7',item:{name:'Anillo'}};const x=setup(tx,{mod:'overview',smeltNav:(selector,mod,sub)=>{calls.push(sub);return sub==='city';}});assert.equal(x.c.repairTick(),true);assert.deepEqual(calls,['workbench','city']);assert.equal(tx.stage,'workbench');});
test('si no llega al banco intenta restaurar el equipo original',()=>{const tx={stage:'workbench',at:Date.now()-26000,slot:'7',item:{name:'Anillo'}};const x=setup(tx,{mod:'overview',smeltNav:()=>false});assert.equal(x.c.repairTick(),true);assert.equal(tx.stage,'restore');assert.notEqual(x.state.running,false);});
test('si baúl no se confirma en banco intenta restaurar pieza antes de pagar',()=>{const now=Date.now(),tx={stage:'workbench',at:now,slot:'7',item:{name:'Anillo'}},bag={classList:{contains:()=>false},getAttribute:()=> 'true',click:()=>{}},inv={querySelectorAll:()=>[]},slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'&&i===0}}));const document={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:s=>s==='#inv'?inv:s.includes('data-bag-number')?bag:null};const x=setup(tx,{mod:'forge',sub:'workbench',document});x.state.repairBagWaitAt=now-31000;assert.equal(x.c.repairTick(),true);assert.equal(tx.stage,'restore');assert.notEqual(tx.blocked,true);});


test('acepta valor final máximo aunque el incremento sea 64 por ciento',()=>{let clicks=0,now=Date.now();const tx={stage:'start',at:now,actionAt:now,slotIndex:0,resourceQuality:'-1',item:{name:'Trapos',refinementMax:67753}};const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'&&i===0}}));const doc={querySelectorAll:()=>slots,querySelector:s=>({'#slot-opened #forge_start':{classList:{contains:()=>false},click:()=>clicks++},'#content':{textContent:'Trapos'},'#forge_refinement_base':{textContent:'67753'},'#forge_refinement_modification':{textContent:'64% ≙ +43431'}}[s]||null)};const x=setup(tx,{mod:'forge',sub:'workbench',document:doc,parseGold:Number});x.c.repairTick();assert.equal(clicks,1);assert.equal(tx.stage,'crafting');});
test('detiene si el valor final no alcanza el máximo de la pieza',()=>{let clicks=0,now=Date.now();const tx={stage:'start',at:now,actionAt:now,slotIndex:0,resourceQuality:'-1',item:{name:'Trapos',refinementMax:67753}};const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'&&i===0}}));const doc={querySelectorAll:()=>slots,querySelector:s=>({'#slot-opened #forge_start':{classList:{contains:()=>false},click:()=>clicks++},'#content':{textContent:'Trapos'},'#forge_refinement_base':{textContent:'60000'}}[s]||null)};const x=setup(tx,{mod:'forge',sub:'workbench',document:doc,parseGold:Number});x.c.repairTick();assert.equal(clicks,0);assert.equal(tx.blocked,true);});

test('si el filtro preciso no encuentra la pieza reparada vuelve a búsqueda amplia',()=>{const now=Date.now(),bag={classList:{contains:()=>true}},inv={querySelectorAll:()=>[]},packages={querySelectorAll:()=>[]};const tx={stage:'find',at:now,loadedAt:now-6000,item:{name:'Anillo azul Lucius de la delicadeza'},packageFilter:{query:'delicadeza',type:'6',optimized:true},scan:{pages:[],matches:[],fingerprints:{}}};const doc={querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:s==='#packages'?packages:null};const x=setup(tx,{mod:'packages',document:doc,params:new URLSearchParams('f=6&fq=-1&qry=delicadeza&page=1')});assert.equal(x.c.repairTick(),true);assert.equal(tx.stage,'search');assert.equal(tx.packageFilter.query,tx.item.name);assert.equal(tx.packageFilter.type,'0');assert.notEqual(tx.blocked,true);});


test('no usa contenido anterior aunque el baúl III figure seleccionado',()=>{
 let container='512',moves=0;const item=makeItem(50),bag={classList:{contains:()=>true},getAttribute:()=> 'true'};
 const inv={querySelector:()=>null,querySelectorAll:()=>[{getAttribute:()=>container}]};
 const doc={querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:null,querySelectorAll:s=>s.startsWith('#char')?[item]:[]};
 const x=setup(null,{document:doc,dragFood:()=>{moves++;return true;}});
 assert.equal(x.c.repairTick(),true);assert.equal(moves,0);assert.equal(x.state.repairTx,null);
 container='514';assert.equal(x.c.repairTick(),true);assert.equal(moves,1);
});


test('baúl que no termina de cargar aplaza reparación y libera la cola',()=>{
 let selected=false,clicks=0;const bag={classList:{contains:()=>selected},getAttribute:()=> 'true',click:()=>clicks++};
 const inv={querySelector:()=>null,querySelectorAll:()=>[]};const doc={querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:null};
 const x=setup(null,{document:doc});assert.equal(x.c.repairTick(),true);assert.equal(clicks,1);
 x.state.repairBagWaitAt-=31000;assert.equal(x.c.repairTick(),false);assert.equal(clicks,1);assert.ok(x.state.repairNextAt>Date.now());
});
test('reintenta seleccionar baúl III si el primer cambio no llega',()=>{let clicks=0,now=100000;const bag={classList:{contains:()=>false},click:()=>clicks++},inv={querySelectorAll:()=>[]},x=setup(null,{Date:{now:()=>now}});assert.equal(x.c.repairBagReady(bag,inv),false);assert.equal(clicks,1);now+=5000;assert.equal(x.c.repairBagReady(bag,inv),false);assert.equal(clicks,2);});
test('pieza identificada en baúl III no queda bloqueada por otro objeto con datos antiguos',()=>{const expected={name:'Botas',basis:'8-4',quality:'2',level:'104',owner:'CassiusFerox',width:2,height:2},make=(hash,container)=>({getAttribute:k=>({'data-hash':hash,'data-container-number':container}[k]??null)}),target=make('target','514'),stale=make('other','512'),bag={classList:{contains:()=>true}},inv={querySelectorAll:()=>[target,stale]},x=setup();x.c.repairItem=e=>e===target?expected:null;assert.equal(x.c.repairBagReady(bag,inv,{hash:'target',item:expected}),true);});
test('datos antiguos no permiten aceptar pieza ausente, duplicada o de otro baúl',()=>{const expected={name:'Botas',basis:'8-4',quality:'2',level:'104',owner:'CassiusFerox',width:2,height:2},make=(hash,container)=>({getAttribute:k=>({'data-hash':hash,'data-container-number':container}[k]??null)}),bag={classList:{contains:()=>true}};for(const entries of [[make('other','512')],[make('target','512')],[make('target','514'),make('target','514'),make('other','512')]]){const x=setup();x.c.repairItem=()=>expected;assert.equal(x.c.repairBagReady(bag,{querySelectorAll:()=>entries},{hash:'target',item:expected}),false);}});
test('reparación equipa y confirma pieza pese a otro objeto con datos antiguos',()=>{const original={name:'Botas',basis:'8-4',quality:'2',level:'104',owner:'CassiusFerox',width:2,height:2},tx={stage:'equip',at:Date.now(),slot:'10',newHash:'new',item:original};const target={getAttribute:k=>({'data-hash':'new','data-container-number':'514'}[k]??null)},stale={getAttribute:k=>({'data-hash':'other','data-container-number':'512'}[k]??null)};let items=[target,stale],equipped=null,moves=0;const item={...original,hash:'new',refinement:100,el:target},slot={querySelector:()=>equipped},bag={classList:{contains:()=>true}},inv={querySelectorAll:()=>items},document={querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:s.includes('#char >')?slot:null};const x=setup(tx,{document,dragFood:()=>{moves++;return true;}});x.c.repairItem=e=>e===target?item:null;assert.equal(x.c.repairTick(),true);assert.equal(tx.stage,'verifyEquip');assert.equal(moves,1);items=[stale];equipped=target;assert.equal(x.c.repairTick(),true);assert.equal(x.state.repairTx,null);assert.equal(moves,1);});
test('reanuda etapas seguras tras fallo anterior de baúl sin repetir efectos inciertos',()=>{for(const stage of ['workbench','search','find','collect','equip','restore']){const tx={blocked:true,problem:'Baúl III sin confirmar.',stage,at:1},x=setup(tx);assert.equal(x.c.repairTick(),true);assert.equal(tx.blocked,false);assert.equal(tx.stage,stage);}for(const stage of ['rent','verifyEquip','verifyRestore','awaitPackage']){const tx={blocked:true,problem:'Baúl III sin confirmar.',stage,at:1},x=setup(tx);assert.equal(x.c.repairTick(),false);assert.equal(tx.blocked,true);}});
test('recupera pieza reparada sin atributo de contenedor, equipa y confirma sin repetir recogida',()=>{const original={name:'Pendiente',basis:'9-3',quality:'2',level:'106',owner:'CassiusFerox',width:1,height:1},tx={blocked:true,problem:'Baúl III sin confirmar.',stage:'collect',at:Date.now(),slot:'11',newHash:'new',item:original},target={getAttribute:k=>k==='data-hash'?'new':null},item={...original,hash:'new',refinement:100,el:target};let items=[target],equipped=null,moves=0;const bag={classList:{contains:()=>true}},inv={querySelectorAll:()=>items},slot={querySelector:()=>equipped},packages={querySelectorAll:()=>[]},document={querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:s==='#packages'?packages:s.includes('#char >')?slot:null};const x=setup(tx,{document,mod:'packages',dragFood:()=>{moves++;return true;}});x.c.repairItem=e=>e===target?item:null;assert.equal(x.c.repairTick(),true);assert.equal(tx.blocked,false);assert.equal(x.c.repairTick(),true);assert.equal(tx.stage,'equip');x.c.mod='overview';assert.equal(x.c.repairTick(),true);assert.equal(tx.stage,'verifyEquip');assert.equal(moves,1);items=[];equipped=target;assert.equal(x.c.repairTick(),true);assert.equal(x.state.repairTx,null);assert.equal(moves,1);});
test('no acepta contenedor ausente para pieza distinta ni contenedor contradictorio',()=>{const expected={name:'Pendiente',basis:'9-3',quality:'2',level:'106',owner:'CassiusFerox',width:1,height:1},make=(hash,container)=>({getAttribute:k=>k==='data-hash'?hash:k==='data-container-number'?container:null}),bag={classList:{contains:()=>true}};for(const el of [make('otro',null),make('new','512')]){const x=setup();x.c.repairItem=()=>expected;assert.equal(x.c.repairBagReady(bag,{querySelectorAll:()=>[el]},{hash:'new',item:expected,allowMissingContainer:true}),false);}});
