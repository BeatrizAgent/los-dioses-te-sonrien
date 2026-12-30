import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const source=await readFile(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  // Fundición:'));
function setup(tx, extra={}) {
  const state={smeltTx:tx}, calls=[];
  const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'?i===2:s==='forge_crafting'?i===2:false}}));
  const document={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:s=>s==='#inv'?{}:s==='#inventory_nav a.current'?{getAttribute:()=> '513'}:null};
  const c={state,document,BUILD_CONFIG:{modules:{smelting:true},smeltingPriority:'crystal'},Date,Number,String,URL,location:{href:'https://s64-es.gladiatus.gameforge.com/game/index.php',origin:'https://s64-es.gladiatus.gameforge.com'},mod:'forge',sub:'smeltery',visible:()=>true,inventoryItemByHash:()=>null,log:(...a)=>calls.push(a),save:()=>{},validItemHash:x=>!!x,...extra};
  vm.createContext(c);vm.runInContext(code,c);return {c,state,calls};
}
const item=(quality,classes,type='5',name='Guantes Servius')=>({classList:{contains:c=>classes.includes(c)},getAttribute:k=>({'data-basis':type+'-7','data-quality':quality,'data-hash':'opaque','data-measurement-x':'2','data-measurement-y':'2','data-tooltip':JSON.stringify([[[name,'blue']]])}[k]??null),parentElement:{parentElement:{textContent:'Expedición'}}});
test('selección real protege calidades superiores, comida y materiales',()=>{
 const {c}=setup(null);assert.ok(c.smeltItem(item('1',['item-i-blue'])));for(const x of [item('2',['item-i-purple']),item('3',['item-i-orange']),...['7','11','12','13','14','15','18','19','20','21'].map(type=>item('1',['item-i-blue'],type)),item('1',['item-i-blue','item-i-purple'])]) assert.equal(c.smeltItem(x),null);
});
test('confirma fundición solo con hueco en marcha y baúl correcto',()=>{
 const {c,state}=setup({stage:'rent',slot:2,hash:'opaque',name:'Guantes',at:Date.now(),actionAt:Date.now()}); assert.equal(c.smeltingTick(),true);assert.equal(state.smeltTx,null);assert.ok(state.smeltNextAt>Date.now());
 const x=setup({stage:'rent',slot:2,hash:'opaque',name:'Guantes',at:Date.now(),actionAt:Date.now()-21000},{inventoryItemByHash:()=>({})});x.c.smeltingTick();assert.equal(x.state.smeltTx.blocked,true);
});
test('operación ya bloqueada no se repite',()=>{const {c,state}=setup({stage:'rent',blocked:true,at:Date.now()});assert.equal(c.smeltingTick(),false);assert.equal(state.smeltTx.blocked,true);});
test('recupera vista previa bloqueada solo si objeto y hueco se verifican de nuevo',()=>{
 let now=1000000,drags=0;
 const clock=class extends Date {static now(){return now;}};
 const good=item('1',['item-i-blue'],'5','Guantes Servius');
 const tx={stage:'place',slot:2,hash:'opaque',name:'Guantes Servius',basis:'5-7',quality:'blue',at:now-130000,dragAt:now-130000,blocked:true,problem:'Coste, saldo o vista previa no verificables.'};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===2 && ['tabActive','forge_closed'].includes(s)}}));
 const bag={classList:{contains:()=>true},getAttribute:()=> 'true'};
 const target={querySelector:()=>null};
 const doc={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?{querySelectorAll:()=>[good]}:s==='#slot-closed #itembox'?target:null};
 const x=setup(tx,{Date:clock,document:doc,inventoryItemByHash:()=>good,dragFood:()=>{drags++;return true;},parseGold:()=>1,goldBalance:()=>100000});
 x.c.smeltingTick();assert.equal(drags,1);assert.equal(tx.blocked,false);assert.equal(tx.stage,'place');
});
test('recuperación no arrastra si el objeto ya no está en baúl y nunca reinicia pagos inciertos',()=>{
 let drags=0;const now=Date.now();
 const tx={stage:'place',slot:2,hash:'opaque',name:'Guantes Servius',basis:'5-7',quality:'blue',at:now-130000,dragAt:now-130000,blocked:true,problem:'Coste, saldo o vista previa no verificables.'};
 const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===2 && ['tabActive','forge_closed'].includes(s)}}));
 const bag={classList:{contains:()=>true},getAttribute:()=> 'true'};
 const doc={querySelectorAll:()=>slots,querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?{querySelectorAll:()=>[]}:s==='#slot-closed #itembox'?{querySelector:()=>null}:null};
 const x=setup(tx,{document:doc,inventoryItemByHash:()=>null,dragFood:()=>{drags++;}});
 x.c.smeltingTick();assert.equal(drags,0);assert.equal(tx.blocked,true);assert.ok(tx.retryAt>now);
 const rent={stage:'rent',blocked:true,problem:'Inicio de fundición sin confirmar; no repetiré el pago.',at:now-130000};
 assert.equal(setup(rent).c.smeltingTick(),false);assert.equal(rent.blocked,true);
});
test('usa equipo apto del baúl II antes de buscar paquetes y protege duplicados',()=>{
 const good=item('1',['item-i-blue'],'5','Guantes Servius');const duplicate=item('1',['item-i-blue'],'5','Guantes Servius');
 let inventory=[good];const bag={classList:{contains:()=>true},getAttribute:()=> 'true'};
 const inv={querySelectorAll:()=>inventory};const doc={querySelectorAll:()=>[],querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:s==='#packages'?{}:null};
 const x=setup({stage:'packages',slot:1,at:Date.now()},{mod:'packages',document:doc});
 assert.equal(x.c.smeltingTick(),true);assert.equal(x.state.smeltTx.stage,'place');assert.equal(x.state.smeltTx.hash,'opaque');
 inventory=[good,duplicate];x.state.smeltTx={stage:'packages',slot:1,at:Date.now()};x.c.smeltingTick();assert.notEqual(x.state.smeltTx.stage,'place');
});
test('nunca procesa ni inicia fundición mientras reparación siga pendiente',()=>{for(const tx of [null,{stage:'rent',at:Date.now()}]){const x=setup(tx);x.state.repairTx={blocked:true,stage:'restore'};assert.equal(x.c.smeltingTick(),false);assert.equal(x.state.smeltTx,tx);}});

test('configuración conserva prioridad de fundición en enlace y compilación', async () => {
  const {normalizeBuildConfig}=await import('../src/lib/build-config.mjs');
  const {configToSearch,searchToConfig}=await import('../src/lib/install-link.mjs');
  const catalog=JSON.parse(await readFile(new URL('../src/data/catalog.json',import.meta.url),'utf8'));
  const input={playerLevel:99,campaignRegion:'África',modules:{smelting:true},smeltingPriority:'crystal'};
  const roundtrip=searchToConfig(configToSearch(input));
  assert.equal(normalizeBuildConfig(roundtrip,catalog).smeltingPriority,'crystal');
  assert.equal(normalizeBuildConfig(roundtrip,catalog).modules.smelting,true);
  assert.throws(()=>normalizeBuildConfig({...input,smeltingPriority:'bad'},catalog),/Prioridad/);
});
test('no pulsa oro sin verificar vista previa, saldo y objeto',()=>{
  const tx={stage:'place',slot:2,hash:'opaque',name:'Guantes Servius',basis:'5-7',quality:'blue',at:Date.now(),dragAt:Date.now()};
  let clicks=0;
  const selected={classList:{contains:s=>s==='current'},getAttribute:k=>k==='data-available'?'true':'513'};
  const displayed={getAttribute:()=> 'opaque'};
  const target={querySelector:()=>displayed};
  const rent={querySelector:s=>s==='.icon_gold'?{}:null,textContent:'2451',click:()=>clicks++};
  const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'||s==='forge_closed'?i===2:false}}));
  const document={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:s=>s.includes('data-bag-number')?selected:s==='#inv'?{}:s==='#slot-closed #itembox'?target:s==='#slot-closed [data-rent="2"]'?rent:s==='#forge_item_name'?{textContent:'Guantes Servius'}:null};
  const x=setup(tx,{document,parseGold:()=>2451,goldBalance:()=>20000,inventoryItemByHash:()=>null});
  x.c.smeltingTick();assert.equal(clicks,0);assert.equal(x.state.smeltTx.stage,'place');
});

test('ciclo simulado confirma recogida, traslado, arrastre y pago una sola vez',()=>{
  let now=1000000, page='forge', stage='finished', inventory=[], packageItems=[], boxItem=null, clicks=[];
  const itemEl=item('1',['item-i-blue'],'5','Guantes Servius');
  itemEl.hasAttribute=()=>true;itemEl.dispatchEvent=()=>clicks.push('transfer');
  const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='tabActive'?i===2:s==='forge_finished-succeeded'?i===2&&stage==='finished':s==='forge_closed'?i===2&&stage==='closed':s==='forge_crafting'?i===2&&stage==='crafting':false},click:()=>{}}));
  const bag={classList:{contains:()=>true},getAttribute:()=> 'true'};
  const inv={getBoundingClientRect:()=>({width:256,height:160}),querySelectorAll:()=>inventory};
  const packages={querySelectorAll:s=>s.includes('data-tooltip')?packageItems:packageItems};
  const saveButton={textContent:'Guardar recursos',click:()=>clicks.push('save')};
  const target={querySelector:s=>boxItem};
  const rent={textContent:'2451',querySelector:s=>s==='.icon_gold'?{}:null,click:()=>clicks.push('rent')};
  const doc={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:s=>({'#slot-finished-succeeded #forge_horreum':saveButton,'#inventory_nav a[data-bag-number="513"]':bag,'#inv':inv,'#packages':packages,'#slot-closed #itembox':target,'#slot-closed [data-rent="2"]':rent,'#forge_item_name':{textContent:'Guantes Servius'},'#inventory_nav a.current':{getAttribute:()=> '513'}}[s]||null)};
  const clock=class extends Date {static now(){return now;}};
  const {c,state}=setup({stage:'forge',at:now},{document:doc,Date:clock,params:new URLSearchParams('f=0&fq=-1&qry=Servius'),parseGold:()=>2451,goldBalance:()=>120000,goldSpace:()=>true,dragFood:()=>{clicks.push('drag');return true;},inventoryItemByHash:()=>inventory[0]||null,MouseEvent:class {},window:{}});
  c.smeltingTick();assert.deepEqual(clicks,['save']);assert.equal(state.smeltTx.stage,'save');
  stage='closed';c.smeltingTick();c.smeltingTick();assert.equal(state.smeltTx.stage,'packages');
  state.smeltTx.stage='search';state.smeltTx.query='Servius';state.smeltTx.at=now-6000;c.mod='packages';c.sub=null;packageItems=[itemEl];c.smeltingTick();assert.deepEqual(clicks,['save','transfer']);
  inventory=[itemEl];packageItems=[];c.smeltingTick();assert.equal(state.smeltTx.stage,'place');
  c.mod='forge';c.sub='smeltery';c.smeltingTick();assert.deepEqual(clicks,['save','transfer','drag']);
  boxItem=itemEl;c.smeltingTick();assert.deepEqual(clicks,['save','transfer','drag','rent']);assert.equal(state.smeltTx.stage,'rent');
  stage='crafting';inventory=[];c.smeltingTick();assert.equal(state.smeltTx,null);
});


test('fundicion no recorre paginas posteriores',()=>{
 let destination='';const now=Date.now();const bag={classList:{contains:()=>true},getAttribute:()=> 'true'};const inv={querySelectorAll:()=>[],getBoundingClientRect:()=>({width:256,height:160})};const packages={querySelectorAll:()=>[]};
 const next={getAttribute:()=>'/game/index.php?mod=packages&f=0&fq=-1&qry=Servius&page=3'};
 const document={querySelectorAll:()=>[],querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:s==='#packages'?packages:s==='.paging_right_step'?next:null};
 const x=setup({stage:'search',query:'Servius',at:now-6000},{goldSpace:()=>true,mod:'packages',sub:null,document,params:new URLSearchParams('f=0&fq=-1&qry=Servius&page=1'),location:{origin:'https://s64-es.gladiatus.gameforge.com',href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=packages',assign:u=>destination=u}});
 x.c.smeltingTick();assert.equal(destination,'');assert.equal(x.state.smeltTx,null);
});

test('excepción del módulo bloquea fundición sin romper la cola',()=>{
 const {c,state}=setup({stage:'place',slot:2,at:Date.now()},{document:{querySelectorAll:()=>{throw Error('DOM')}}});
 assert.equal(c.safeSmeltingTick(),false);assert.equal(state.smeltTx.blocked,true);assert.match(state.smeltTx.problem,/Error interno/);
});
test('búsqueda antigua reinicia lectura sin asumir la página',()=>{
 const now=Date.now(),tx={stage:'search',query:'Servius',at:now-100000};
 const {c,state}=setup(tx,{mod:'overview',params:new URLSearchParams('f=0&fq=-1&qry=Otro'),document:{querySelector:()=>null,querySelectorAll:()=>[]}});
 assert.equal(c.smeltingTick(),true);assert.equal(state.smeltTx.stage,'packages');assert.equal(state.smeltTx.blocked,undefined);
});

test('recupera timeout antiguo de búsqueda sin repetir traslado ni pago',()=>{
 let clicks=0;const tx={stage:'search',query:'Servius',blocked:true,problem:'Operación sin confirmar; revisión necesaria.',at:Date.now()-120000,pages:[1,2]};
 const x=setup(tx,{mod:'overview',document:{querySelectorAll:()=>[],querySelector:()=>null},smeltNav:()=>false});
 x.c.smeltingTick();assert.equal(tx.blocked,false);assert.equal(tx.stage,'packages');assert.equal(tx.pages,undefined);assert.equal(clicks,0);
});
test('no reanuda pago o traslado incierto por timeout genérico',()=>{for(const stage of ['rent','transfer','save','place']){const tx={stage,blocked:true,problem:'Operación sin confirmar; revisión necesaria.',at:Date.now()-120000};const x=setup(tx);assert.equal(x.c.smeltingTick(),false);assert.equal(tx.blocked,true);}});
test('fundición green-blue incluye anillos y amuletos y filtra paquetes por calidad verde (0) y azul (1)',()=>{
  const {c}=setup(null);
  assert.ok(c.smeltItem(item('0',['item-i-green'],'6','Anillo verde')));
  assert.ok(c.smeltItem(item('1',['item-i-blue'],'9','Amuleto azul')));
  const auctionItem={...item('0',['item-i-green'],'3','Coraza verde'),parentElement:{parentElement:{textContent:'Subasta'}}};
  assert.ok(c.smeltItem(auctionItem));

  const bag={classList:{contains:()=>true},getAttribute:()=> 'true'};
  const inv={querySelectorAll:()=>[],getBoundingClientRect:()=>({width:256,height:160})};
  const input={value:''}, filter={value:''}, quality={value:''};
  let submitted=0;
  const form={method:'post',getAttribute:()=>'index.php?mod=packages&submod=search',querySelector:s=>({'input[name="qry"]':input,'select[name="f"]':filter,'select[name="fq"]':quality,'input[type="submit"],button[type="submit"]':{click:()=>submitted++}}[s]||null)};
  const doc={querySelectorAll:()=>[],querySelector:s=>({'#inventory_nav a[data-bag-number="513"]':bag,'#inv':inv,'#packages':{},'#pf':form}[s]||null)};
  const x=setup({stage:'packages',at:Date.now()},{BUILD_CONFIG:{modules:{smelting:true},smeltingPriority:'green-blue'},mod:'packages',sub:null,document:doc});
  x.c.smeltingTick();
  assert.equal(submitted,1);assert.equal(input.value,'');assert.equal(quality.value,'0');assert.equal(x.state.smeltTx.qualityFilter,'0');
  x.state.smeltPrefixIndex=1;x.state.smeltTx={stage:'packages',at:Date.now()};
  x.c.smeltingTick();
  assert.equal(submitted,2);assert.equal(quality.value,'1');assert.equal(x.state.smeltTx.qualityFilter,'1');
});

test('rent selecciona hueco y baúl II tras recarga antes de confirmar fundición',()=>{
  let activeSlot=0, bagNum='512', invLoaded=false;
  const slots=Array.from({length:6},(_,i)=>({
    classList:{contains:s=>s==='tabActive'?i===activeSlot:s==='forge_crafting'?i===2:false},
    click:()=>{activeSlot=i;}
  }));
  const bag513={classList:{contains:s=>s==='current'?bagNum==='513':false},getAttribute:k=>k==='data-available'?'true':'513',click:()=>{bagNum='513';invLoaded=true;}};
  const inv={querySelectorAll:()=>invLoaded?[]:[{getAttribute:()=> '512'}]};
  const doc={
    querySelectorAll:s=>s==='#forge_nav > div'?slots:[],
    querySelector:s=>({'#inventory_nav a.current':{getAttribute:()=>bagNum},'#inventory_nav a[data-bag-number="513"]':bag513,'#inv':inv}[s]||null)
  };
  const now=Date.now();
  const {c,state}=setup({stage:'rent',slot:2,hash:'opaque',name:'Guantes',at:now,actionAt:now},{document:doc});
  assert.equal(c.smeltingTick(),true);assert.equal(activeSlot,2);assert.ok(state.smeltTx);
  assert.equal(c.smeltingTick(),true);assert.equal(bagNum,'513');assert.ok(state.smeltTx);
  assert.equal(c.smeltingTick(),true);assert.equal(state.smeltTx,null);assert.ok(state.smeltNextAt>now);
});

test('save selecciona hueco tras recarga antes de confirmar recogida',()=>{
  let activeSlot=0;
  const slots=Array.from({length:6},(_,i)=>({
    classList:{contains:s=>s==='tabActive'?i===activeSlot:s==='forge_closed'?i===3:false},
    click:()=>{activeSlot=i;}
  }));
  const doc={querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:()=>null};
  const now=Date.now();
  const {c,state}=setup({stage:'save',slot:3,at:now,actionAt:now},{document:doc});
  assert.equal(c.smeltingTick(),true);assert.equal(activeSlot,3);assert.equal(state.smeltTx.stage,'save');
  assert.equal(c.smeltingTick(),true);assert.equal(state.smeltTx.stage,'forge');
});

test('recupera automáticamente atascos transitorios previos a cualquier pago o traslado',()=>{
  const now=Date.now();
  const tx={stage:'packages',blocked:true,blockedAt:now-65000,at:now-65000,problem:'Paquetes o baúl II no disponibles.'};
  const slots=Array.from({length:6},(_,i)=>({classList:{contains:s=>i===0&&['tabActive','forge_closed'].includes(s)}}));
  const {c,state}=setup(tx,{mod:'forge',sub:'smeltery',document:{querySelectorAll:s=>s==='#forge_nav > div'?slots:[],querySelector:()=>null}});
  assert.equal(c.smeltingTick(),true);
  assert.equal(state.smeltTx.stage,'packages');
  assert.equal(state.smeltTx.blocked,undefined);
});

test('bot24h aprovecha equipo verde/azul en baúl II sin exigir prefijo de pergamino',()=>{
  const generic=item('1',['item-i-blue'],'8','Sandalias Zickezackes de la Consagración');
  const bag={classList:{contains:()=>true},getAttribute:()=>'true'};
  const inv={querySelectorAll:()=>[generic]};
  const doc={querySelectorAll:()=>[],querySelector:s=>s.includes('data-bag-number')?bag:s==='#inv'?inv:s==='#packages'?{}:null};
  const x=setup({stage:'packages',slot:1,at:Date.now()},{mod:'packages',document:doc,BUILD_CONFIG:{modules:{smelting:true},smeltingPriority:'scrolls',bot24h:true}});
  assert.equal(x.c.smeltingTick(),true);
  assert.equal(x.state.smeltTx.stage,'place');
  assert.equal(x.state.smeltTx.name,'Sandalias Zickezackes de la Consagración');
});

test('confirma traslado a baúl II aunque queden otros paquetes con el mismo data-hash',()=>{
  const now=1000000;
  const makePkg=(pid)=>({classList:{contains:c=>c==='item-i-blue'},getAttribute:k=>({'data-basis':'6-1','data-quality':'1','data-hash':'samehash','data-measurement-x':'1','data-measurement-y':'1','data-tooltip':JSON.stringify([[['Anillo Servius','blue']]])}[k]??null),hasAttribute:()=>true,parentElement:{getAttribute:k=>k==='data-container-number'?pid:null,parentElement:{textContent:'Subasta'}},dispatchEvent:()=>{}});
  let pkgList=[makePkg('-101'),makePkg('-102')], invList=[];
  const bag={classList:{contains:()=>true},getAttribute:()=>'true'};
  const inv={getBoundingClientRect:()=>({width:256,height:160}),querySelectorAll:()=>invList};
  const packages={querySelectorAll:()=>pkgList};
  const doc={querySelectorAll:()=>[],querySelector:s=>({'#inventory_nav a[data-bag-number="513"]':bag,'#inv':inv,'#packages':packages}[s]||null)};
  const {c,state}=setup({stage:'search',slot:0,query:'Servius',at:now-6000},{mod:'packages',sub:null,document:doc,Date:class extends Date{static now(){return now;}},params:new URLSearchParams('f=0&fq=-1&qry=Servius'),goldSpace:()=>true,MouseEvent:class{},window:{}});
  assert.equal(c.smeltingTick(),true);
  assert.equal(state.smeltTx.stage,'transfer');
  assert.equal(state.smeltTx.sourcePackageId,'-101');
  invList=[makePkg('513')];pkgList=[makePkg('-102')];
  assert.equal(c.smeltingTick(),true);
  assert.equal(state.smeltTx.stage,'place');
});

test('bot24h claimGold envía #pf f=14 si falta enlace en #mainnav y elige el paquete de oro mínimo suficiente',()=>{
  let clicked='', submitted=false;
  const mkPack=(hash,amount)=>{
    const el={getAttribute:k=>({'data-hash':hash,'data-price-gold':String(amount),'data-amount':'1'}[k]??null),hasAttribute:()=>true,dispatchEvent:()=>{clicked=hash;}};
    return el;
  };
  const packs=[mkPack('big250k',250000),mkPack('small5k',5000),mkPack('tiny1k',1000)];
  const pfQry={value:'old'},pfF={value:'0',options:[{value:'0'},{value:'14'}]},pfFq={value:'-1'},pfSub={click:()=>{submitted=true;}};
  const pf={querySelector:s=>({'input[name="qry"]':pfQry,'select[name="f"]':pfF,'select[name="fq"]':pfFq,'[type="submit"]':pfSub}[s]||null)};
  const box={querySelectorAll:()=>packs};
  const c1=setup(null,{mod:'packages',params:new URLSearchParams('mod=packages'),BUILD_CONFIG:{bot24h:true,bot24hConfig:{claimGold:true,goldReserve:2000,minBid:500,sellScrolls:false}},goldBalance:()=>100,document:{querySelectorAll:()=>[],querySelector:s=>s==='#pf'?pf:null},MouseEvent:class{},window:{}});
  assert.equal(c1.c.bot24hFinanceTick(),true);
  assert.equal(submitted,true);assert.equal(pfF.value,'14');
  const c2=setup(null,{mod:'packages',params:new URLSearchParams('mod=packages&f=14'),BUILD_CONFIG:{bot24h:true,bot24hConfig:{claimGold:true,goldReserve:2000,minBid:500,sellScrolls:false}},goldBalance:()=>100,document:{querySelectorAll:()=>[],querySelector:s=>s==='#packages'?box:null},MouseEvent:class{},window:{}});
  assert.equal(c2.c.bot24hFinanceTick(),true);
  assert.equal(clicked,'small5k');
  assert.equal(c2.state.bot24hGoldClaim.amount,5000);
});

test('bot24h sellScrolls usa baúl II si el baúl I está lleno',()=>{
  let currentBag='512', clickedHash='';
  const bag1={classList:{contains:c=>c==='current'&&currentBag==='512'},getAttribute:k=>k==='data-available'?'true':null,click(){currentBag='512';}};
  const bag2={classList:{contains:c=>c==='current'&&currentBag==='513'},getAttribute:k=>k==='data-available'?'true':null,click(){currentBag='513';}};
  const fullItem={getAttribute:k=>({'data-basis':'7-7','data-measurement-x':'1','data-measurement-y':'1'}[k]??null),getBoundingClientRect:()=>({left:0,top:0})};
  const inv={offsetWidth:32,offsetHeight:32,getBoundingClientRect:()=>({left:0,top:0,width:32,height:32}),querySelectorAll:()=>currentBag==='512'?[fullItem]:[]};
  const scrollEl={getAttribute:k=>({'data-basis':'20-1','data-hash':'h-scr-1','data-measurement-x':'1','data-measurement-y':'1','data-price-gold':'45000','data-tooltip':JSON.stringify([[['Pergaminos Lucius']]])}[k]??null),hasAttribute:k=>k==='data-gca-flag_double-click-event',dispatchEvent(){clickedHash='h-scr-1';}};
  const box={querySelectorAll:()=>[scrollEl]};
  const doc={querySelector:s=>({'#inventory_nav a[data-bag-number="512"]':bag1,'#inventory_nav a[data-bag-number="513"]':bag2,'#inv':inv,'#packages':box}[s]||null)};
  const x=setup(null,{mod:'packages',params:new URLSearchParams('mod=packages&f=20'),BUILD_CONFIG:{bot24h:true,bot24hConfig:{claimGold:false,sellScrolls:true,goldReserve:2000,minBid:500}},goldBalance:()=>53,goldSpace:({items})=>items.length===0,document:doc,MouseEvent:class{},window:{}});
  assert.equal(x.c.bot24hFinanceTick(),true);
  assert.equal(currentBag,'513');
  assert.equal(x.c.bot24hFinanceTick(),true);
  assert.equal(clickedHash,'h-scr-1');
  assert.equal(x.state.bot24hScrollTx.bagNumber,'513');
  assert.equal(x.state.bot24hScrollTx.stage,'transfer');
});

test('smeltItem protege piezas reservadas para equipar en remoteEquip y latido',()=>{
  const protectedEl=item('1',['item-i-blue'],'5','Brazaletes de hierro de la Invisibilidad');
  const safeEl={...item('1',['item-i-blue'],'5','Guantes Servius'), getAttribute:k=>({'data-basis':'5-7','data-quality':'1','data-hash':'other-hash','data-measurement-x':'2','data-measurement-y':'2','data-tooltip':JSON.stringify([[['Guantes Servius','blue']]])}[k]??null)};
  const x=setup(null);
  x.state.protectedEquipItems=[{basis:'5-7',name:'Brazaletes de hierro de la Invisibilidad',at:Date.now()}];
  assert.equal(x.c.smeltItem(protectedEl,false),null);
  assert.ok(x.c.smeltItem(safeEl,false));
  x.state.protectedEquipItems=[{name:'Brazaletes de hierro de la Invisibilidad',at:Date.now()}];
  assert.equal(x.c.smeltItem(protectedEl,false),null);
  x.state.protectedEquipItems=[];
  x.state.remoteEquipTx={hash:'opaque'};
  assert.equal(x.c.smeltItem(protectedEl,false),null);
});

test('smeltingTick reintenta envío de #pf cuando la URL vuelve sin filtros f/fq',()=>{
  let now=1000000;
  const bag={classList:{contains:()=>true},getAttribute:()=>'true'};
  const inv={querySelectorAll:()=>[]};
  const doc={querySelectorAll:()=>[],querySelector:s=>({'#inventory_nav a[data-bag-number="513"]':bag,'#inv':inv,'#packages':{}}[s]||null)};
  const tx={stage:'search',slot:0,query:'',typeFilter:'8',qualityFilter:'-1',at:now-7000};
  const {c,state}=setup(tx,{mod:'packages',sub:null,document:doc,Date:class extends Date{static now(){return now;}},params:new URLSearchParams('mod=packages')});
  assert.equal(c.smeltingTick(),true);
  assert.equal(state.smeltTx.stage,'packages');
  assert.equal(state.smeltTx.searchRetries,1);
  assert.notEqual(state.smeltTx.blocked,true);
});

test('smeltingTick evita buscar paquetes si baúl II está lleno y espacia huecos ocupados',()=>{
  const now=1000000, clock=class extends Date{static now(){return now;}};
  const bag={classList:{contains:()=>true},getAttribute:k=>k==='data-bag-number'?'513':'true'};
  let submitted=0;
  const form={method:'post',getAttribute:()=>'/game/index.php?mod=packages&submod=search',querySelector:s=>({'input[name="qry"]':{value:''},'select[name="f"]':{value:'0',options:[]},'select[name="fq"]':{value:'-1'},'input[type="submit"],button[type="submit"]':{click:()=>{submitted++;}}}[s]||null)};
  const docPkg={querySelectorAll:()=>[],querySelector:s=>({'#inventory_nav a[data-bag-number="513"]':bag,'#inventory_nav a.current':bag,'#inv':{querySelectorAll:()=>[]},'#packages':{},'#pf':form}[s]||null)};
  const xPkg=setup({stage:'packages',slot:0,at:now},{mod:'packages',sub:null,document:docPkg,Date:clock,BUILD_CONFIG:{modules:{smelting:true},smeltingPriority:'crystal',bot24h:true},goldBalance:()=>50000,goldSpace:()=>false});
  assert.equal(xPkg.c.smeltingTick(),true);
  assert.equal(submitted,0);
  assert.equal(xPkg.state.smeltTx,null);
  assert.equal(xPkg.state.smeltNextAt,now+240000);

  const busySlots=Array.from({length:6},(_,i)=>({classList:{contains:s=>s==='forge_crafting'||(i===0&&s==='tabActive')}}));
  const docBusy={querySelectorAll:s=>s==='#forge_nav > div'?busySlots:[],querySelector:s=>(s.includes('data-bag-number')||s==='#inventory_nav a.current')?bag:s==='#inv'?{querySelectorAll:()=>[]}:null};
  const x24=setup({stage:'forge',at:now},{document:docBusy,Date:clock,BUILD_CONFIG:{modules:{smelting:true},smeltingPriority:'crystal',bot24h:true},goldBalance:()=>50000});
  assert.equal(x24.c.smeltingTick(),true);
  assert.equal(x24.state.smeltNextAt,now+180000);
  const xNorm=setup({stage:'forge',at:now},{document:docBusy,Date:clock,BUILD_CONFIG:{modules:{smelting:true},smeltingPriority:'crystal',bot24h:false},goldBalance:()=>50000});
  assert.equal(xNorm.c.smeltingTick(),true);
  assert.equal(xNorm.state.smeltNextAt,now+300000);
});

test('smeltingTick evita viajar a fundición si oro actual está bajo reserva mínima',()=>{
  const now=1000000, clock=class extends Date{static now(){return now;}};
  let navs=0;
  const x=setup(null,{mod:'overview',sub:null,Date:clock,BUILD_CONFIG:{modules:{smelting:true},smeltingPriority:'green-blue',bot24h:false},goldBalance:()=>15000,smeltNav:()=>{navs++;return true;}});
  assert.equal(x.c.smeltingTick(),false);
  assert.equal(navs,0);
  assert.equal(x.state.smeltTx,null);
  assert.equal(x.state.smeltNextAt,now+180000);
});
