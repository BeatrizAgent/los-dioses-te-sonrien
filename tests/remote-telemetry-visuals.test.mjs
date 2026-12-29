import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const panelSrc = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');

function extractPanelHelpers() {
  const start = panelSrc.indexOf('    function resolveCdnImg(');
  const end = panelSrc.indexOf('    async function sendOverviewSnapshot(');
  assert.ok(start > 0 && end > start, 'helpers present in 60-panel.js');
  return panelSrc.slice(start, end);
}

test('observa una forja fallida sin confundirla con pieza terminada', () => {
  const state={};
  const slot = classes => ({classList:{contains:c=>classes.includes(c)}});
  const slots=[slot(['tabActive','forge_finished-failed']),...Array.from({length:5},()=>slot(['forge_closed']))];
  const document={querySelector:()=>null,querySelectorAll:s=>s==='#forge_nav > div'?slots:[]};
  vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()', {document,state,mod:'forge',sub:'forge',params:new URLSearchParams(),Date,Number,Set,Map,JSON,visible:()=>true,save(){}});
  assert.equal(state.experimentalForgeTx.stage,'collect');
  assert.equal(state.experimentalForgeTx.outcome,'failed');
  assert.equal(state.experimentalForgeTx.slot,0);
});

test('extractores visuales detectan gfsrv.net, todas las calidades y Horreum con imagen y 6 tiers', () => {
  const code = extractPanelHelpers();
  const makeClassList = cls => ({ contains: c => cls.split(/\s+/).includes(c) });
  const iconNode = {
    tagName: 'DIV',
    className: 'icon_ressource',
    style: { backgroundImage: 'url("/cdn/img/items/horn.png")', backgroundPosition: '-32px 0px', backgroundSize: '128px 64px' },
    getAttribute: k => (k === 'style' ? 'background-image:url("/cdn/img/items/horn.png")' : ''),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const headerRow = {
    cells: [
      { textContent: 'Recurso', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Normal', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Verde', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Azul', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Púrpura', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Naranja', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Rojo', getAttribute: () => '', className: '', querySelectorAll: () => [] },
      { textContent: 'Total', getAttribute: () => '', className: '', querySelectorAll: () => [] },
    ],
  };
  const hornRow = {
    cells: [
      { textContent: 'Cuerno de toro', getAttribute: () => '', className: '', querySelector: s => (s === 'img' ? null : iconNode), querySelectorAll: () => [iconNode] },
      { textContent: '10', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '5', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '3', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '2', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '1', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '0', className: '', getAttribute: () => '', querySelectorAll: () => [] },
      { textContent: '21', className: '', getAttribute: () => '', querySelectorAll: () => [] },
    ],
  };
  const table = {
    querySelector: s => (s === 'tr' ? headerRow : null),
    querySelectorAll: s => (s === 'tr' ? [headerRow, hornRow] : []),
  };
  const itemOrange = {
    className: 'ui-draggable item-i-orange',
    classList: makeClassList('ui-draggable item-i-orange'),
    style: {},
    dataset: { level: '84' },
    getAttribute: k => (k === 'data-basis' ? '1-1' : k === 'data-tooltip' ? JSON.stringify([[['Espada de Lucius', '#ff6a00'], ['Daño 120 - 150', 'white']]]) : k === 'data-level' ? '84' : null),
    closest: () => ({ getAttribute: () => '3' }),
    querySelector: () => ({ tagName: 'IMG', src: 'https://gf1.geo.gfsrv.net/cdn/item/sword.png' }),
    querySelectorAll: () => [],
  };
  const state = {};
  const ctx = {
    mod: 'forge',
    sub: 'storage',
    params: new URLSearchParams('mod=forge&submod=storage'),
    state,
    accountName: 'CassiusFerox',
    remoteCfg: { botId: 'bot-2', enabled: true },
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=forge&submod=storage' },
    URL,
    Date,
    Number,
    Set,
    Map,
    JSON,
    getComputedStyle: n => n.style || {},
    visible: () => true,
    save() {},
    document: {
      querySelector: s => (s === '#char_f0' ? { textContent: '250' } : null),
      querySelectorAll: s => {
        if (s === '#content table') return [table];
        if (s === '#char > .ui-droppable[data-container-number] > [data-tooltip][data-basis]') return [itemOrange];
        return [];
      },
    },
  };
  vm.runInNewContext(code + '\ncaptureLocalPassiveTelemetry(); mod = "overview"; globalThis._snap = collectOverviewSnapshot(); globalThis._qWhite = readItemQuality({ className: "", getAttribute: () => "-1" }, null); globalThis._qRed = readItemQuality({ className: "item-i-red", getAttribute: () => "4" }, null);', ctx);

  assert.equal(state.horreumMaterials.items.length, 1);
  assert.equal(state.horreumMaterials.items[0].name, 'Cuerno de toro');
  assert.deepEqual(Array.from(state.horreumMaterials.items[0].tiers), [10, 5, 3, 2, 1, 0]);
  assert.equal(state.horreumMaterials.items[0].total, 21);
  assert.equal(state.horreumMaterials.items[0].img, 'https://s64-es.gladiatus.gameforge.com/cdn/img/items/horn.png');

  assert.equal(ctx._snap.gear.length, 1);
  assert.equal(ctx._snap.gear[0].img, 'https://gf1.geo.gfsrv.net/cdn/item/sword.png');
  assert.equal(ctx._snap.gear[0].quality, '3');
  assert.equal(ctx._snap.gear[0].slot, '3');
  assert.deepEqual(Array.from(ctx._snap.gear[0].stats), ['Daño 120 - 150']);
  assert.equal(ctx._qWhite, '-1');
  assert.equal(ctx._qRed, '4');
});

test('Horreum prioriza #remove-resource-amount[data-max] e ignora celdas espaciadoras vacías en tabla', () => {
  const code = extractPanelHelpers();
  const optIcon = {
    tagName: 'DIV',
    className: 'item-i-18-1',
    style: { backgroundImage: 'url("https://gf1.geo.gfsrv.net/cdn/img/items/wood.png")', backgroundPosition: '0px 0px', backgroundSize: '128px 64px' },
    getAttribute: () => '',
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const maxJson = JSON.stringify({
    1: { '-1': 63, '0': 52, '1': 42, '2': 8, '3': 2, '4': 1 },
  });
  const opt1 = { value: '1', textContent: 'Madera', dataset: { imageClass: 'item-i-18-1' }, getAttribute: k => (k === 'data-image-class' ? 'item-i-18-1' : '') };
  const stateMax = {};
  vm.runInNewContext(code + '\ncaptureLocalPassiveTelemetry();', {
    mod: 'forge',
    sub: 'storage',
    params: new URLSearchParams('mod=forge&submod=storage'),
    state: stateMax,
    accountName: 'CassiusFerox',
    remoteCfg: { botId: 'bot-2', enabled: true },
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=forge&submod=storage' },
    URL, Date, Number, Set, Map, JSON,
    getComputedStyle: n => n.style || {},
    visible: () => true,
    save() {},
    document: {
      querySelector: s => {
        if (s === '#remove-resource-amount') return { getAttribute: k => (k === 'data-max' ? maxJson : '') };
        if (s === '#resource-list .item-i-18-1' || s === '.item-i-18-1') return optIcon;
        return null;
      },
      querySelectorAll: s => (s === '#remove-resource-type option' ? [opt1] : []),
    },
  });
  assert.equal(stateMax.horreumMaterials.items.length, 1);
  assert.equal(stateMax.horreumMaterials.items[0].name, 'Madera');
  assert.deepEqual(Array.from(stateMax.horreumMaterials.items[0].tiers), [63, 52, 42, 8, 2, 1]);
  assert.equal(stateMax.horreumMaterials.items[0].total, 168);

  const emptyTd = { textContent: '   ', className: '', getAttribute: () => null, querySelectorAll: () => [] };
  const spacerRow = {
    cells: [
      { textContent: 'Colmillo', className: '', getAttribute: () => '', querySelector: () => null, querySelectorAll: () => [] },
      { textContent: '10', className: '', getAttribute: k => (k === 'data-quality' ? '-1' : ''), querySelectorAll: () => [] },
      emptyTd,
      { textContent: '326', className: '', getAttribute: k => (k === 'data-quality' ? '0' : ''), querySelectorAll: () => [] },
      emptyTd,
      { textContent: '161', className: '', getAttribute: k => (k === 'data-quality' ? '1' : ''), querySelectorAll: () => [] },
      { textContent: '14', className: '', getAttribute: k => (k === 'data-quality' ? '2' : ''), querySelectorAll: () => [] },
      { textContent: '5', className: '', getAttribute: k => (k === 'data-quality' ? '3' : ''), querySelectorAll: () => [] },
      { textContent: '2', className: '', getAttribute: k => (k === 'data-quality' ? '4' : ''), querySelectorAll: () => [] },
    ],
  };
  const tbl = { querySelector: () => null, querySelectorAll: s => (s === 'tr' ? [spacerRow] : []) };
  const stateTbl = {};
  vm.runInNewContext(code + '\ncaptureLocalPassiveTelemetry();', {
    mod: 'forge',
    sub: 'storage',
    params: new URLSearchParams('mod=forge&submod=storage'),
    state: stateTbl,
    accountName: 'CassiusFerox',
    remoteCfg: { botId: 'bot-2', enabled: true },
    location: { href: 'https://s64-es.gladiatus.gameforge.com/game/index.php?mod=forge&submod=storage' },
    URL, Date, Number, Set, Map, JSON,
    getComputedStyle: n => n.style || {},
    visible: () => true,
    save() {},
    document: {
      querySelector: () => null,
      querySelectorAll: s => (s === '#content table' ? [tbl] : []),
    },
  });
  assert.deepEqual(Array.from(stateTbl.horreumMaterials.items[0].tiers), [10, 326, 161, 14, 5, 2]);
  assert.equal(stateTbl.horreumMaterials.items[0].total, 518);
});

test('la lectura conserva atributos anidados de piezas refinadas y su durabilidad', () => {
  const start=panelSrc.indexOf('    function readTooltipDetails('), end=panelSrc.indexOf('    function ',start+10);
  assert.ok(start>0 && end>start);
  const tooltip=JSON.stringify([[['Gladius','#E303E0'],['Vinculado al alma de: Personaje','#DDD'],[['Daño +4','0'],['#DDD','#DDD']],[['Destreza +3','+1'],['#DDD','#DDD']],['Durabilidad 5/10 (50%)','#DDD']]]);
  const result=vm.runInNewContext(panelSrc.slice(start,end)+'\nreadTooltipDetails(el)',{el:{getAttribute:key=>key==='data-tooltip'?tooltip:null}});
  assert.deepEqual(Array.from(result.stats),['Daño +4','Destreza +3','Durabilidad 5/10 (50%)']);
});

test('la herrería transmite una vista previa sin iniciar fabricación ni confundir el guion con pergamino', () => {
  const code=extractPanelHelpers(); const state={}; let saved=0;
  const opt=(value,name,text)=>({value,textContent:text,getAttribute:k=>k==='data-name'?name:null});
  const prefix=opt('0','','-'), suffix=opt('20','del conflicto','del conflicto [15]');
  const el={ '#basic0':{value:'1-1',selectedOptions:[opt('1-1','','Garrote')]}, '#prefix0':{value:'0',selectedOptions:[prefix]}, '#suffix0':{value:'20',selectedOptions:[suffix]}, '#forge_start':{classList:{contains:()=>true},hasAttribute:()=>false}, '#forge_infobox':{textContent:'Objeto seleccionado: Garrote del conflicto Información'}, '#forge_chance_of_success':{textContent:'Probabilidad de éxito: 54%'}, '#forge_duration':{textContent:'Duración: 00:00:09'} };
  el['#prefix0'].options=[prefix,opt('8','Lucius','Lucius')];
  el['#suffix0'].options=[prefix,suffix];
  el['#basic0'].options=[opt('1-1','Garrote','Garrote'),opt('6-1','Anillo azul','Anillo azul')];
  const slots=Array.from({length:6},(_,i)=>({classList:{contains:cls=>i===0?['tabActive','forge_crafting'].includes(cls):cls==='forge_closed'}}));
  el['#forge_time_remaining']={textContent:'01:03:48'};
  const document={querySelector:s=>s.includes('select[name*="prefix"') ? {} : el[s]||null,querySelectorAll:s=>s==='#forge_nav > div'?slots:s.startsWith('select[name*="prefix"')?[prefix]:s.startsWith('select[name*="suffix"')?[prefix,suffix]:[]};
  const ctx={document,state,mod:'forge',sub:'forge',params:new URLSearchParams(),Date,Number,Set,Map,JSON,visible:()=>true,save(){saved++;}};
  vm.runInNewContext(code+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.forgePreview.base,'Garrote'); assert.equal(state.forgePreview.prefix,''); assert.equal(state.forgePreview.suffix,'del conflicto'); assert.equal(state.forgePreview.canStart,false);
  assert.equal(state.forgePreview.baseValue,'1-1'); assert.equal(state.forgePreview.suffixValue,'20');
  assert.equal(state.forgeCatalog.prefixes[0].name,'Lucius');
  assert.equal(state.forgeCatalog.suffixes[0].value,'20');
  assert.equal(state.forgeCatalog.bases[1].value,'6-1');
  assert.equal(state.forgeSlotsObservation.slots.length,6);assert.equal(state.forgeSlotsObservation.slots[0].status,'crafting');assert.equal(state.forgeSlotsObservation.slots[0].remaining,'01:03:48');assert.equal(state.forgeSlotsObservation.slots[1].status,'idle');
  assert.deepEqual(Array.from(state.knownScrolls.prefixes),[]); assert.deepEqual(Array.from(state.knownScrolls.suffixes),['del conflicto']); assert.equal(saved,1);
  // El servidor aún muestra la receta anterior: no registrar su probabilidad.
  el['#forge_infobox'].textContent='Objeto seleccionado: Garrote Información';
  el['#forge_chance_of_success'].textContent='Probabilidad de éxito: 1%';
  vm.runInNewContext(code+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.forgePreview.chance,'Probabilidad de éxito: 54%');
  // El juego español coloca el prefijo después del nombre base.
  const lucius=opt('122','Lucius','Lucius [84]');
  el['#prefix0'].value='122';el['#prefix0'].selectedOptions=[lucius];
  el['#basic0'].value='6-1';el['#basic0'].selectedOptions=[opt('6-1','Anillo azul','(1lvl) Anillo azul')];
  el['#suffix0'].value='96';el['#suffix0'].selectedOptions=[opt('96','de la delicadeza','de la delicadeza')];
  el['#forge_infobox'].textContent='Objeto seleccionado: Anillo azul Lucius de la delicadeza Información';
  vm.runInNewContext(code+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.forgePreview.baseValue,'6-1');assert.equal(state.forgePreview.prefixValue,'122');assert.equal(state.forgePreview.suffixValue,'96');
  // Restaurar receta anterior para comprobar ruta sin submod.
  el['#prefix0'].value='0';el['#prefix0'].selectedOptions=[prefix];
  el['#basic0'].value='1-1';el['#basic0'].selectedOptions=[opt('1-1','','Garrote')];
  el['#suffix0'].value='20';el['#suffix0'].selectedOptions=[suffix];
  // La ruta general de la herrería carece de submod en algunos enlaces.
  el['#forge_infobox'].textContent='Objeto seleccionado: Garrote del conflicto Información';
  el['#forge_nav']={};ctx.sub='';delete state.forgePreview;
  vm.runInNewContext(code+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.forgePreview.base,'Garrote');
  // Una página distinta de forja sin los controles no debe generar receta.
  delete el['#forge_nav'];delete state.forgePreview;
  vm.runInNewContext(code+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.forgePreview,undefined);
});

test('captura contratos de subasta por separado y marca vista parcial',()=>{
  const state={},tip=JSON.stringify([[['Lancero de Élite','white'],...['Puntos de vida','Fuerza','Destreza','Agilidad','Constitución','Carisma','Inteligencia'].map(k=>[k+': 274','#BA9700']),['Nivel 107','#808080']]]);
  const item={className:'item-i-15-6',getAttribute:k=>({'data-tooltip':tip,'data-basis':'15-6','data-level':'107','data-hash':'opaque-1'}[k]||null)};
  const form={querySelector(q){if(q.includes('auctionid'))return {value:'123'};if(q.includes('data-tooltip'))return item;if(q.includes('bid_amount'))return {value:'14914'};return null;},closest:()=>({textContent:'No hay pujas.'})};
  let total=1,type='15',query='';const document={querySelector:s=>s==='#content'?{textContent:'Número de objetos : '+total}:s==='#content form select[name="itemType"]'?{value:type}:s==='#content form input[name="qry"]'?{value:query}:null,querySelectorAll:s=>s==='form[action*="mod=auction"]'?[form]:[]};
  const ctx={document,state,mod:'auction',sub:'',params:new URLSearchParams('itemType=15'),Date,Number,Set,Map,JSON,visible:()=>true,save(){}};
  vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.auctionCatalog.contracts[0].basis,'15-6');assert.equal(state.auctionCatalog.contracts[0].hash,'opaque-1');assert.equal(state.auctionCatalog.contractsComplete,true);assert.equal(state.auctionCatalog.gladiator.length,0);
  type='7'; vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);assert.equal(state.auctionCatalog.contracts[0].basis,'15-6');assert.equal(state.auctionCatalog.gladiator.length,0);
  type='15';query='Antonius';vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);assert.equal(state.auctionCatalog.contracts[0].basis,'15-6');query='';
  total=2;vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);assert.equal(state.auctionCatalog.contractsComplete,false);
  total=1;item.getAttribute=k=>({'data-tooltip':JSON.stringify([[['Lancero','white'],['Fuerza: 274','#BA9700']]]),'data-basis':'15-6','data-level':'107','data-hash':'opaque-1'}[k]||null);vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);assert.equal(state.auctionCatalog.contractsComplete,false);
});

test('captura catálogo sin filtro cuando itemLevel tiene value="0" y descarta filtros con nivel',()=>{
  const state={},tip=JSON.stringify([[['Espada corta','white'],['Nivel 15','#808080']]]);
  const item={className:'item-i-1-2',getAttribute:k=>({'data-tooltip':tip,'data-basis':'1-2','data-level':'15','data-hash':'h-1'}[k]||null)};
  const form={querySelector(q){if(q.includes('auctionid'))return {value:'99'};if(q.includes('data-tooltip'))return item;if(q.includes('bid_amount'))return {value:'500'};return null;},closest:()=>({textContent:'No hay pujas.'})};
  let lvl='0';
  const document={querySelector:s=>s==='#content form select[name="itemType"]'?{value:'0'}:s==='#content form select[name="itemQuality"]'?{value:'-1'}:s==='#content form input[name="itemLevel"]'?{value:lvl}:s==='#content form input[name="qry"]'?{value:''}:null,querySelectorAll:s=>s==='form[action*="mod=auction"]'?[form]:[]};
  const ctx={document,state,mod:'auction',sub:'',params:new URLSearchParams('itemType=0&itemQuality=-1'),Date,Number,Set,Map,JSON,visible:()=>true,save(){}};
  vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.auctionCatalog.gladiator.length,1);
  assert.equal(state.auctionCatalog.gladiator[0].auctionId,'99');
  lvl='70';
  form.querySelector=q=>q.includes('auctionid')?{value:'100'}:q.includes('data-tooltip')?item:q.includes('bid_amount')?{value:'900'}:null;
  vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.auctionCatalog.gladiator.length,1);
  assert.equal(state.auctionCatalog.gladiator[0].auctionId,'99');
});

test('captura equipo en paquetes por categoría y descarta búsquedas filtradas',()=>{
  const state={},tip=JSON.stringify([[['Espada larga Solitanis','#5159f7'],['Daño 18 - 26','#BA9700'],['Nivel 26','#808080']]]);
  const item={getAttribute:k=>({'data-tooltip':tip,'data-basis':'1-2','data-level':'26','data-hash':'pkg-h1'}[k]||null),hasAttribute:k=>k==='data-tooltip'};
  const document={querySelector:()=>null,querySelectorAll:s=>s.includes('#packages .ui-draggable')?[item]:[]};
  const ctx={document,state,mod:'packages',sub:'',params:new URLSearchParams('f=1&fq=-1'),Date,Number,Set,Map,JSON,visible:()=>true,save(){}};
  vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.packageEquipment.categories['1'].items.length,1);
  assert.equal(state.packageEquipment.categories['1'].items[0].hash,'pkg-h1');
  assert.equal(state.packageEquipment.categories['1'].items[0].quality,'1');
  ctx.params=new URLSearchParams('f=3&qry=Espada');
  vm.runInNewContext(extractPanelHelpers()+'\ncaptureLocalPassiveTelemetry()',ctx);
  assert.equal(state.packageEquipment.categories['3'],undefined);
});
