import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {normalizeBuildConfig,DEFAULT_CONFIG} from '../src/lib/build-config.mjs';

const source=readFileSync(new URL('../src/bot/30-guild-market.js',import.meta.url),'utf8');
const catalog=JSON.parse(readFileSync(new URL('../src/data/catalog.json',import.meta.url),'utf8'));
const fragment=source.slice(source.indexOf('  function foodSaleCandidate('),source.indexOf('  function goldBalance('));
const context={validItemHash:x=>typeof x==='string' && x.length>0 && x.length<=256 && !/[\x00-\x1f\x7f]/.test(x)};
vm.createContext(context);vm.runInContext(fragment,context);
function item(overrides={}, texts=['Pan','En uso: Cura 100 punto(s) de vida']) {
  const attrs={'data-content-type':'64','data-basis':'7-1','data-hash':'item-1','data-tooltip':JSON.stringify([[...texts.map(x=>[x])]]),...overrides};
  return {getAttribute:key=>attrs[key] ?? null};
}
test('acepta alimento identificable no vinculado',()=>{
  assert.equal(context.foodSaleCandidate(item())?.name,'Pan');
});
test('perfil de venta es independiente y conserva el límite configurable',()=>{
  const config=normalizeBuildConfig({...DEFAULT_CONFIG,modules:{foodSale:true},foodSaleLimit:23},catalog);
  assert.equal(config.modules.foodSale,true);assert.equal(config.modules.auction,false);assert.equal(config.modules.smelting,false);assert.equal(config.foodSaleLimit,23);
  assert.equal(normalizeBuildConfig({...DEFAULT_CONFIG,modules:{foodSale:true}},catalog).foodSaleLimit,10);
  for (const limit of [0,101,1.5]) assert.throws(()=>normalizeBuildConfig({...DEFAULT_CONFIG,modules:{foodSale:true},foodSaleLimit:limit},catalog));
});
test('rechaza reservas, vinculaciones, pergaminos y objetos no alimenticios',()=>{
  for (const candidate of [item({'data-reserved':'true'}),item({'data-soulbound-to':'123'}),item({'data-basis':'20-1'}),item({'data-hash':''}),item({},['Pergamino','En uso: Cura 100 punto(s) de vida']),item({},['Pan','Vinculado al alma de: alguien','En uso: Cura 100 punto(s) de vida']),item({},['Poción de percepción','En uso: Cura 100 punto(s) de vida']),item({},['Trozo de equipo'])]) assert.equal(context.foodSaleCandidate(candidate),null);
});
test('respeta el límite configurable sin requerir nivel ni permisos de alianza',()=>{
  assert.equal(context.foodSaleCapacity(6,4),2);
  assert.equal(context.foodSaleCapacity(10,9),1);
  assert.equal(context.foodSaleCapacity(10,10),0);
  for (const [level,own] of [[0,0],[1,-1],[null,0],[2,NaN]]) assert.equal(context.foodSaleCapacity(level,own),null);
});

function marketFixture({stage='baseline',own=0,matching=0,bagItems=[],before=0,limit=10}={}) {
  const rows=Array.from({length:own},(_,i)=>{
    const same=i<matching;
    const food={getAttribute:k=>k==='data-tooltip'?JSON.stringify([[['Pan']]]):k==='data-basis'?'7-1':k==='data-hash'?'listed-'+i:null};
    return {cells:[{querySelector:()=>same?food:null},{textContent:'Jugador'},{textContent:same?'500':'123'}]};
  });
  const table={querySelectorAll:()=>[{},...rows]};
  const state={foodSaleTx:{stage,item:{hash:'original',name:'Pan',basis:'7-1'},price:500,at:Date.now()-11000,before}};
  const c={state,BUILD_CONFIG:{modules:{foodSale:true},foodSaleLimit:limit},mod:'guildMarket',goldPageOpenedAt:0,
    document:{querySelector:sel=>sel==='#market_item_table'?table:null},goldOfferPage:()=>({page:1,total:1}),goldOfferGo:()=>true,
    goldBag:()=>({items:bagItems}),accountName:'Jugador',parseGold:x=>Number(x),save:()=>{},log:()=>{},Date,Number,Object,Array,String,JSON};
  vm.createContext(c);vm.runInContext(fragment,c);return {c,state};
}
test('no prepara otra venta cuando se alcanza el límite configurado',()=>{
  const {c,state}=marketFixture({own:12,limit:12});
  assert.equal(c.foodSaleTick(),false);assert.equal(state.foodSaleTx,null);assert.ok(state.foodSaleNextAt>Date.now());
});
test('venta enviada sin confirmación conserva estado y no vuelve a enviarse',()=>{
  const {c,state}=marketFixture({stage:'verify',own:1,matching:1,before:1});
  assert.equal(c.foodSaleTick(),false);assert.equal(state.foodSaleTx.stage,'verify');assert.equal(state.foodSaleTx.blocked,true);
  assert.equal(c.foodSaleTick(),false);assert.equal(state.foodSaleTx.stage,'verify');
});
test('da tiempo al servidor antes de comprobar una venta recién enviada',()=>{
  const {c,state}=marketFixture({stage:'verify'});state.foodSaleTx.at=Date.now();
  assert.equal(c.foodSaleTick(),true);assert.equal(state.foodSaleTx.blocked,undefined);assert.equal(state.foodSaleTx.stage,'verify');
});
test('solo confirma anuncio nuevo cuando el objeto ya no está en el baúl',()=>{
  const missing=marketFixture({stage:'verify',own:2,matching:2,before:1});
  assert.equal(missing.c.foodSaleTick(),false);assert.equal(missing.state.foodSaleTx,null);
  const present=marketFixture({stage:'verify',own:2,matching:2,before:1,bagItems:[{getAttribute:()=> 'original'}]});
  assert.equal(present.c.foodSaleTick(),false);assert.equal(present.state.foodSaleTx.blocked,true);
});
test('registra la intención antes de enviar y solo una vez',()=>{
  const {c,state}=marketFixture({stage:'drop'});let clicks=0,stageAtClick='';
  const clone={getAttribute:k=>k==='data-tooltip'?JSON.stringify([[['Pan']]]):k==='data-basis'?'7-1':null};
  const target={querySelector:()=>clone};
  const price={value:'',dispatchEvent(){}},duration={value:'',selectedOptions:[{textContent:'24 h'}],dispatchEvent(){}};
  const fee={textContent:'20'},submit={disabled:false,outerHTML:'<input name="anbieten">',click(){clicks++;stageAtClick=state.foodSaleTx.stage;}};
  const form={method:'post',getAttribute:()=>'/game/index.php?mod=guildMarket',querySelector:s=>s.includes('sellid')?{value:'7'}:submit};
  c.document={querySelector:s=>({'#market_sell .ui-droppable':target,'#sellForm':form,'#preis':price,'#dauer':duration,'#marktgebuehren':fee}[s]||null),createEvent:()=>({initEvent(){}})};
  Object.defineProperty(fee,'textContent',{get(){return '20';},set(){}});
  Object.assign(c,{visible:()=>true,URL,location:{href:'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=guildMarket',origin:'https://s64-es.gladiatus.gameforge.com'},goldBalance:()=>1000});
  assert.equal(c.foodSaleTick(),true);assert.equal(clicks,1);assert.equal(stageAtClick,'verify');
  assert.equal(state.foodSaleTx.stage,'verify');
});
