  function packageSearchPlan(item) {
    const name=typeof item?.name==='string' ? item.name.trim() : '';
    const parts=name.match(/[\p{L}\p{N}]+/gu) || [];
    const terms=parts.filter(s=>s.length>=4).sort((a,b)=>b.length-a.length);
    const match=/^(\d+)-\d+$/.exec(item?.basis||'');
    const type=match&&['1','2','3','4','5','6','8','9'].includes(match[1]) ? match[1] : '0';
    const query=terms[0] || name;
    return {query,type,optimized:!!query && (query!==name || type!=='0')};
  }
  function packageBroadPlan(item) { return {query:item.name,type:'0',optimized:false}; }
  function goldBroadPlan(item) {
    const name=typeof item?.name==='string' ? item.name.trim() : '';
    const parts=name.match(/[\p{L}\p{N}]+/gu) || [];
    const terms=parts.filter(s=>s.length>=4).sort((a,b)=>b.length-a.length);
    return {query:terms[0] || name,type:'0',optimized:false};
  }
  // Solo cierra una transacción bloqueada tras una recogida manual confirmada.
  // No mueve piezas ni interpreta un resultado incierto como una nueva forja.
  function reconcileManualForge(tx, params) {
    const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
    if (params?.confirmedManualSalvage===true) {
      if (!tx?.blocked || tx.finished || tx.server!==host.split('.')[0] || tx.character!==accountName ||
          params.server!==tx.server || params.character!==tx.character || params.slot!==tx.slot ||
          !tx.recipe?.name || norm(params.name)!==norm(tx.recipe.name) || mod!=='forge' || sub!=='storage' ||
          !Array.isArray(params.materials) || !params.materials.length || params.materials.length>20) return false;
      let stock;try {stock=JSON.parse(document.querySelector('#remove-resource-amount')?.getAttribute('data-max')||'');} catch {return false;}
      const options=[...document.querySelectorAll('#remove-resource-type option')], seen=new Set();
      for (const material of params.materials) {
        if (!material || typeof material.name!=='string' || !Number.isSafeInteger(material.quality) || material.quality< -1 || material.quality>4 ||
            !Number.isSafeInteger(material.minimum) || material.minimum<1) return false;
        const matches=options.filter(o=>norm(o.textContent)===norm(material.name));
        if (matches.length!==1 || !/^\d+$/.test(matches[0].value)) return false;
        const key=matches[0].value+':'+material.quality;
        const value=stock?.[matches[0].value]?.[String(material.quality)];
        if (seen.has(key) || !Number.isSafeInteger(value) || value<material.minimum) return false;
        seen.add(key);
      }
      tx.finished=true;tx.reconciled=true;tx.reconciledAt=Date.now();tx.stage='collected';tx.outcome='failed_salvage_packaged';delete tx.blocked;
      state.message='Fallo de forja reconciliado con recuperación manual y saldos observados.';save();return true;
    }
    if (!tx?.blocked || tx.finished || params?.confirmedManualRecovery!==true || !tx.recipe?.name ||
        norm(params.name)!==norm(tx.recipe.name) || !/^(?:[1-6]|8|9)-\d+$/.test(String(params.basis||'')) ||
        !Number.isSafeInteger(params.level) || params.level<1 || !Number.isInteger(params.bag) || params.bag<1 || params.bag>8) return false;
    const bag=document.querySelector('#inventory_nav a[data-bag-number="'+(511+params.bag)+'"]'), inv=document.querySelector('#inv');
    if (!visible(bag) || !bag.classList.contains('current') || !inv) return false;
    const items=[...inv.querySelectorAll('.ui-draggable')].map(repairItem).filter(item=>item && norm(item.name)===norm(params.name) && item.basis===params.basis && Number(item.level)===params.level);
    if (items.length!==1) return false;
    tx.finished=true;tx.reconciled=true;tx.reconciledAt=Date.now();tx.stage='collected';delete tx.blocked;
    state.message='Forja anterior reconciliada con la pieza recuperada manualmente.';save();return true;
  }
  // La orden se recibe en Visión general. Guardar intención antes de navegar;
  // el resultado solo se declara tras leer el depósito ya cargado.
  function forgeReconcileTick() {
    const pending=state.forgeReconcilePending, tx=state.forgeRecoveryTx;
    if (!pending) return false;
    const fail=()=>{delete state.forgeReconcilePending;state.message='Reconciliación de forja pendiente: no se pudo verificar.';save();return false;};
    if (!ownerActive || captcha() || !verified() || !tx?.blocked || tx.finished ||
        pending.server!==host.split('.')[0] || pending.character!==accountName ||
        !Number.isSafeInteger(pending.requestedAt) || Date.now()-pending.requestedAt>120000 || Date.now()<pending.requestedAt) return fail();
    if (mod!=='forge' || sub!=='storage') {
      if (pending.navigated) return fail();
      const sessionKey=params.get('sh') || (()=>{try {return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh')||'';} catch {return '';}})();
      if (!sessionKey) return fail();
      pending.navigated=true;save();
      location.assign('/game/index.php?mod=forge&submod=storage&sh='+encodeURIComponent(sessionKey));
      return true;
    }
    const ok=reconcileManualForge(tx,pending.params);
    delete state.forgeReconcilePending;
    if (!ok) state.message='Reconciliación de forja pendiente: saldos o identidad sin confirmar.';
    save();return false;
  }
  // La orden prepara exactamente un ciclo; no acepta valores derivados de otra cuenta.
  function prepareForgeCommand(params) {
    if (!params || typeof params!=='object' || Array.isArray(params) || !params.recipe || typeof params.recipe!=='object' || !params.item || typeof params.item!=='object') return null;
    if (Object.keys(params).some(k=>!['recipe','item','slot','goldReserve','quality','maxRuns','premium','currency','server','character'].includes(k))) return null;
    if (params.server !== undefined && params.server !== host.split('.')[0] || params.character !== undefined && params.character !== accountName) return null;
    const r=params.recipe, item=params.item, name=typeof r.name==='string'?r.name.trim():'';
    const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
    if (!name || name.length>100 || !['base','prefix','suffix'].every(k=>typeof r[k]==='string' && /^[a-z0-9_-]{1,60}$/i.test(r[k])) ||
        typeof item.name!=='string' || norm(item.name)!==norm(name) || typeof item.basis!=='string' || (item.basis!=='' && !/^(?:[1-6]|8|9)-\d+$/.test(item.basis)) ||
        !Number.isInteger(params.slot) || params.slot<0 || params.slot>5 || !Number.isSafeInteger(params.goldReserve) || params.goldReserve<0 ||
        (params.quality !== undefined && !['-1','0','1','2'].includes(params.quality)) || params.maxRuns !== undefined && params.maxRuns !== 1 ||
        params.premium !== undefined && params.premium !== false || params.currency !== undefined && params.currency !== 'gold') return null;
    return {stage:'scanBefore',server:host.split('.')[0],character:accountName,slot:params.slot,goldReserve:params.goldReserve,
      recipe:{base:r.base,prefix:r.prefix,suffix:r.suffix,name},item:{name:item.name.trim(),basis:item.basis},quality:params.quality ?? '-1',requestedAt:Date.now()};
  }
  // Adopta una fabricación iniciada fuera del bot; jamás paga ni inicia otra.
  function prepareForgeWatch(params) {
    if (!params || params.adoptOnly!==true || Object.keys(params).some(k=>!['adoptOnly','server','character','slot','name','basis'].includes(k)) ||
        params.server!==host.split('.')[0] || params.character!==accountName || !Number.isInteger(params.slot) || params.slot<0 || params.slot>5 ||
        typeof params.name!=='string' || !params.name.trim() || params.name.length>100 || !/^(?:[1-6]|8|9)-\d+$/.test(String(params.basis||''))) return null;
    const name=params.name.trim();
    return {stage:'watchValidate',server:params.server,character:params.character,slot:params.slot,recipe:{name,base:params.basis},item:{name,basis:params.basis},requestedAt:Date.now(),adopted:true};
  }
  // Captura paginada: nunca declarar completa una lista parcial o repetida.
  function forgeSnapshotProblem(scan, page, items, hasMore) {
    const expectedPage = Number.isSafeInteger(scan?.expectedPage) ? scan.expectedPage : ((scan?.pages?.length || 0) + 1);
    if (!scan || scan.complete || !Array.isArray(scan.items) || !Array.isArray(scan.pages) ||
        !Number.isSafeInteger(page) || page !== expectedPage || page > 100 ||
        (scan.pages.length && page <= scan.pages[scan.pages.length - 1]) ||
        !Array.isArray(items) || typeof hasMore !== 'boolean' || (hasMore && page === 100)) return 'paginación incompleta';
    if (scan.items.some(x => !x || !validItemHash(x.hash))) return 'identificador anterior inválido';
    const identity = item => item.packageId ? 'p:'+item.packageId : 'h:'+item.hash;
    const ids = new Set(scan.items.map(identity));
    if (ids.size !== scan.items.length) return 'identificador anterior duplicado';
    for (const item of items) {
      if (!item || !validItemHash(item.hash)) return 'identificador inválido';
      if (item.packageId && !/^-[1-9]\d*$/.test(item.packageId)) return 'identificador inválido';
      const id=identity(item);
      if (ids.has(id)) return 'identificador duplicado';
      ids.add(id);
    }
    return '';
  }
  function forgeSnapshotPage(scan, page, items, hasMore) {
    if (forgeSnapshotProblem(scan,page,items,hasMore)) return false;
    scan.items.push(...items.map(item => ({...item, page})));
    scan.pages.push(page);
    scan.complete = !hasMore;
    return true;
  }
  function forgeSnapshotItemsValid(items) {
    if (!Array.isArray(items)) return false;
    const ids=new Set();
    for (const item of items) {
      if (!item || !validItemHash(item.hash) || (item.packageId && !/^-[1-9]\d*$/.test(item.packageId))) return false;
      const id=item.packageId?'p:'+item.packageId:'h:'+item.hash;
      if(ids.has(id)) return false;
      ids.add(id);
    }
    return true;
  }
  // Solo identifica; el movimiento requiere una transacción y verificación
  // adicionales. No tratar restos de un fallo como pieza fabricada.
  function forgePackageCandidate(before, after, expected) {
    if (!before?.complete || !after?.complete || !Array.isArray(before.items) || !Array.isArray(after.items) ||
        !expected || typeof expected.name !== 'string' || !expected.name.trim() ||
        typeof expected.basis !== 'string' || (expected.basis !== '' && !/^(?:[1-6]|8|9)-\d+$/.test(expected.basis))) return null;
    if (!forgeSnapshotItemsValid(before.items) || !forgeSnapshotItemsValid(after.items)) return null;
    const old = new Set(before.items.map(x => x.hash));
    const norm = s => String(s || '').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
    const candidates = after.items.filter(x => !old.has(x.hash) && after.items.filter(y=>y.hash===x.hash).length===1 && norm(x.source) === 'herrería' && norm(x.name) === norm(expected.name) && /^(?:[1-6]|8|9)-\d+$/.test(String(x.basis || '')) && (!expected.basis || x.basis === expected.basis));
    return candidates.length === 1 ? candidates[0].hash : null;
  }
  // Los restos deben ser nuevos respecto de una captura completa anterior.
  // Un paquete de herrería previo nunca se atribuye al fallo actual.
  function forgeSalvageCandidates(before, after) {
    if (!before?.complete || !after?.complete || !Array.isArray(before.items) || !Array.isArray(after.items)) return null;
    if (!forgeSnapshotItemsValid(before.items) || !forgeSnapshotItemsValid(after.items)) return null;
    const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
    const key=x=>JSON.stringify([x.hash,norm(x.source),x.basis,x.amount,x.quality]);
    const counts=new Map();for(const item of before.items) counts.set(key(item),(counts.get(key(item))||0)+1);
    const fresh=[];for(const item of after.items) {const k=key(item), n=counts.get(k)||0;if(n) counts.set(k,n-1);else if(norm(item.source)==='herrería') fresh.push(item);}
    if (before.items.some(item=>norm(item.source)==='herrería' && (counts.get(key(item))||0)>0)) return null;
    if (!fresh.length || fresh.some(x=>!/^18-\d+$/.test(x.basis||'') || !Number.isSafeInteger(x.amount) || x.amount<1 || !Number.isSafeInteger(x.quality) || x.quality< -1 || x.quality>4)) return null;
    return fresh;
  }
  // El depósito procesa toda la fuente seleccionada. No basta con comprobar
  // los restos: se necesita un inventario completo y saldos de cada calidad.
  function forgeStorageCapacitySafe(inventory, stock) {
    if (!inventory?.complete || !Array.isArray(inventory.items) || !stock || typeof stock!=='object' || Array.isArray(stock)) return false;
    const sums=new Map();
    for (const item of inventory.items) {
      if (!item || !/^18-\d+$/.test(item.basis||'') || !Number.isSafeInteger(item.amount) || item.amount<1 ||
          !Number.isSafeInteger(item.quality) || item.quality< -1 || item.quality>4) return false;
      const id=item.basis.slice(3), q=String(item.quality), key=id+':'+q;
      const n=(sums.get(key)||0)+item.amount;
      if (!Number.isSafeInteger(n)) return false;
      sums.set(key,n);
      if (!stock[id] || !Object.prototype.hasOwnProperty.call(stock[id],q) || !Number.isSafeInteger(stock[id][q]) || stock[id][q]<0 || stock[id][q]+n>99999) return false;
    }
    return true;
  }
  // Calcula el resultado para toda la fuente, no solo para los restos.
  // Una ausencia en data-max no demuestra un saldo cero.
  function forgeStorageExpected(inventory, stock) {
    if (!forgeStorageCapacitySafe(inventory, stock) || !inventory.items.length) return null;
    const expected=Object.create(null);
    for (const item of inventory.items) {
      const id=item.basis.slice(3), quality=String(item.quality), key=id+':'+quality;
      if (!expected[key]) expected[key]={id,quality,before:stock[id][quality],amount:0};
      expected[key].amount+=item.amount;
    }
    return Object.values(expected).map(x=>({...x,after:x.before+x.amount}));
  }
  // Solo saldos de una lectura posterior a la operación permiten confirmar.
  function forgeStorageResultMatches(expected, stock) {
    if (!Array.isArray(expected) || !expected.length || !stock || typeof stock!=='object') return false;
    const seen=new Set();
    for (const item of expected) {
      if (!item || !/^\d+$/.test(String(item.id)) || !/^-?\d+$/.test(String(item.quality)) ||
          Number(item.quality)< -1 || Number(item.quality)>4 || !Number.isSafeInteger(item.before) || item.before<0 ||
          !Number.isSafeInteger(item.amount) || item.amount<1 || !Number.isSafeInteger(item.after) ||
          item.after!==item.before+item.amount || item.after>99999) return false;
      const key=item.id+':'+item.quality;
      if (seen.has(key) || !Object.prototype.hasOwnProperty.call(stock[item.id]||{},item.quality) || stock[item.id][item.quality]!==item.after) return false;
      seen.add(key);
    }
    return true;
  }
  // La fuente Paquetes puede incluir recursos ajenos a la última forja.
  // Si no conocemos el tipo de cualquier elemento, no sabemos qué procesará.
  function forgePackageStorageInventory(scan, salvage) {
    if (!scan?.complete || !forgeSnapshotItemsValid(scan.items) || !Array.isArray(salvage) || !salvage.length) return null;
    const resources=[];
    for (const item of scan.items) {
      if (!item || !validItemHash(item.hash) || !/^(?:[1-9]|1\d|2[01])-\d+$/.test(item.basis||'')) return null;
      // El botón también guarda trozos de pergamino: no moverlos en este ciclo.
      if (item.basis==='18-71') return null;
      if (/^18-\d+$/.test(item.basis)) resources.push(item);
    }
    const available=resources.slice();
    for (const item of salvage) {const i=available.findIndex(resource=>item && resource.hash===item.hash && resource.basis===item.basis && resource.amount===item.amount && resource.quality===item.quality);if(i<0)return null;available.splice(i,1);}
    return {complete:true,items:resources};
  }
  // El juego omite data-quality para algunas pilas verdes. Aceptar esa
  // representación solo cuando la clase es inequívoca; contradicciones o
  // ausencia de evidencia siguen siendo calidad desconocida.
  function forgePackageQuality(el) {
    const raw=el?.getAttribute('data-quality');
    const classes=[['white',-1],['green',0],['blue',1],['purple',2],['orange',3],['red',4]]
      .filter(([name])=>el?.classList?.contains('item-i-'+name)).map(([,quality])=>quality);
    if (classes.length>1) return null;
    if (raw===null || raw==='') return classes.length===1 && classes[0]===0 ? 0 : null;
    if (!/^-?\d+$/.test(raw)) return null;
    const quality=Number(raw);
    return Number.isSafeInteger(quality) && quality>=-1 && quality<=4 && (!classes.length || classes[0]===quality) ? quality : null;
  }
  // Escaneo de paquetes sin filtros. Se guarda cada página antes de navegar;
  // una navegación sin respuesta no permite declarar completa la captura.
  function forgeScanTick(tx) {
    const block=message=>{tx.blocked=true;tx.problem=message;state.message='Forja ('+String(tx.stage||'desconocida')+'): '+message;log(state.message,'warn');save();return false;};
    if (mod!=='packages') {
      if (Date.now()-(state.lastNavigationAt||0)<1200) return true;
      if (smeltNav('#menue_packages','packages',null,'Abriendo paquetes para revisar la forja.')) return true;
      return block('No se pudieron abrir los paquetes.');
    }
    let url;try {url=new URL(location.href);} catch {return block('Dirección de paquetes no verificable.');}
    const keys=[];url.searchParams.forEach((_,key)=>keys.push(key));
    if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='packages' ||
        keys.some(key=>!['mod','page','sh'].includes(key)) || url.searchParams.getAll('page').length>1) return block('Filtro de paquetes no verificable.');
    const current=Number(url.searchParams.get('page')||'1');
    if (!Number.isSafeInteger(current)||current<1||current>100) return block('Página de paquetes no verificable.');
    const scan=tx.scan || (tx.scan={items:[],pages:[],complete:false});
    const go=page=>{
      if (!Number.isSafeInteger(page)||page<1||page>100) return false;
      if (tx.scanNav && tx.scanNav.page===page && Date.now()-tx.scanNav.at<15000) return true;
      if (tx.scanNav && tx.scanNav.page===page) return false;
      tx.scanNav={page,at:Date.now()};save();url.searchParams.set('page',String(page));location.assign(url.href);return true;
    };
    const expected=Number.isSafeInteger(scan.expectedPage)?scan.expectedPage:scan.pages.length+1;
    if (current!==expected) return go(expected) || block('No se pudo abrir la página necesaria.');
    const container=document.querySelector('#packages');
    if (!container) return true;
    if (tx.scanNav) {delete tx.scanNav;save();}
    if (tx.scanLoadedPage!==current) {tx.scanLoadedPage=current;tx.scanLoadedAt=Date.now();save();return true;}
    if (!Number.isSafeInteger(tx.scanLoadedAt) || Date.now()-tx.scanLoadedAt<5000) return true;
    const rows=[...container.querySelectorAll('.ui-draggable')];
    const items=rows.map(el=>{const parsed=repairItem(el), amount=el.getAttribute('data-amount'), packageId=el.parentElement?.getAttribute('data-container-number')||'';let name=parsed?.name||'';if(!name){try{const value=JSON.parse(el.getAttribute('data-tooltip'))?.[0]?.[0]?.[0];if(typeof value==='string')name=value.trim();}catch{}}return {packageId,hash:el.getAttribute('data-hash'),name,basis:parsed?.basis||el.getAttribute('data-basis')||'',amount:/^\d+$/.test(amount||'')?Number(amount):null,quality:forgePackageQuality(el),source:(el.closest('.packageItem')?.textContent||'').trim().split(/\r?\n/)[0].trim()};});
    const hasMore=!!visible(document.querySelector('.paging_right_step'));
    if (!rows.length && !/no (?:hay|tienes) paquetes/i.test(container.textContent||document.querySelector('#content')?.textContent||'')) return block('Página vacía sin confirmación.');
    const problem=forgeSnapshotProblem(scan,current,items,hasMore);
    if (problem) {
      // La lista puede cambiar entre páginas o seguir mostrando contenido viejo.
      // Reiniciar solo la lectura completa: nunca repetir un efecto de juego.
      if ((tx.snapshotRetries||0)<2) {
        tx.snapshotRetries=(tx.snapshotRetries||0)+1;delete tx.scan;delete tx.scanLoadedPage;delete tx.scanLoadedAt;delete tx.scanNav;
        state.message='Lectura de paquetes cambió; reiniciando captura segura.';save();
        return go(1) || block('No se pudo reiniciar captura de paquetes.');
      }
      return block('Captura de paquetes incompleta o duplicada: '+problem+' en página '+current+'.');
    }
    if (!forgeSnapshotPage(scan,current,items,hasMore)) return block('Captura de paquetes incompleta o duplicada.');
    delete tx.scanLoadedPage;delete tx.scanLoadedAt;
    if (scan.complete) {
      if (tx.stage==='scanBefore' || tx.stage==='scanWatchBefore') {tx.before=scan;tx.stage=tx.stage==='scanWatchBefore'?'crafting':'readyForge';}
      else if (tx.stage==='scanSalvage') {
        tx.after=scan;
        const candidates=forgeSalvageCandidates(tx.before,scan);
        if (!candidates) {delete tx.scan;return block('Restos nuevos ambiguos o captura incompleta; depósito pendiente.');}
        tx.salvage=candidates;
        const inventory=forgePackageStorageInventory(scan,candidates);
        if (!inventory) {delete tx.scan;return block('Contenido completo de paquetes no verificable; depósito pendiente.');}
        tx.storageInventory=inventory;
        tx.stage='scanStorage';delete tx.scan;save();return true;
      } else if (tx.stage==='scanStorage') {
        const inventory=forgePackageStorageInventory(scan,tx.salvage);
        const signature=items=>items.map(x=>JSON.stringify([x.packageId||'',x.hash,x.basis,x.amount,x.quality])).sort().join('\n');
        if (!inventory || !tx.storageInventory?.complete || signature(inventory.items)!==signature(tx.storageInventory.items)) {
          delete tx.scan;return block('La fuente de recursos cambió durante la comprobación; depósito pendiente.');
        }
        tx.storageInventory=inventory;tx.storageScannedAt=Date.now();tx.stage='storeSalvage';delete tx.scan;save();return true;
      } else {tx.after=scan;tx.stage='collect';}
      delete tx.scan;save();return true;
    }
    const nextFromDom=()=>{
      const nextSib=document.querySelector('.paging_numbers_current')?.nextElementSibling;
      const sibTxt=nextSib?.textContent?.trim()||'';
      if (/^\d+$/.test(sibTxt)) { const n=Number(sibTxt); if (n>current && n<=current+2 && n<=100) return n; }
      const stepHref=document.querySelector('.paging_right_step')?.getAttribute?.('href');
      if (stepHref) {
        try {
          const allP=new URL(stepHref,location.href).searchParams.getAll('page');
          const last=Number(allP[allP.length-1]);
          if (Number.isSafeInteger(last) && last>current && last<=current+2 && last<=100) return last;
        } catch {}
      }
      return current+1;
    };
    const nextPage=nextFromDom();
    scan.expectedPage=nextPage;
    save();return go(nextPage) || block('No se pudo abrir la página siguiente.');
  }
  // Guardar opera sobre toda la fuente seleccionada. Persistir la intención
  // antes del único clic; recargar solo para leer y nunca repetir el envío.
  function forgeStorageTick(tx) {
    const now=Date.now();
    const block=message=>{tx.blocked=true;tx.problem=message;state.message='Forja ('+tx.stage+'): '+message;log(state.message,'warn');save();return false;};
    if (mod!=='forge' || sub!=='storage') {
      if (tx.stage==='awaitStorage') return block('Guardado sin confirmar fuera del depósito; no se repetirá.');
      const sessionKey=params.get('sh') || (()=>{try{return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh')||'';}catch{return '';}})();
      if (!sessionKey) return block('No se pudo abrir depósito.');
      if (tx.storageNavigationAt && now-tx.storageNavigationAt<15000) return true;
      if (tx.storageNavigationAt) return block('Depósito no disponible.');
      tx.storageNavigationAt=now;save();location.assign('/game/index.php?mod=forge&submod=storage&sh='+encodeURIComponent(sessionKey));return true;
    }
    const input=document.querySelector('#remove-resource-amount');let stock;
    try {stock=JSON.parse(input?.getAttribute('data-max')||'');} catch {stock=null;}
    if (tx.stage==='awaitStorage') {
      if (!tx.storageReloaded && Number.isSafeInteger(tx.actionAt) && now-tx.actionAt>=3000) {
        tx.storageReloaded=true;save();location.reload();return true;
      }
      if (tx.storageReloaded && forgeStorageResultMatches(tx.storageExpected,stock)) {
        tx.finished=true;tx.stage='collected';tx.outcome='failed_salvage_stored';delete tx.blocked;
        state.message='Restos de forja guardados y saldos confirmados.';log(state.message);save();return true;
      }
      if (!Number.isSafeInteger(tx.actionAt) || now<tx.actionAt || now-tx.actionAt>=30000) return block('Guardado sin confirmar; no se repetirá.');
      return true;
    }
    if (!Number.isSafeInteger(tx.storageScannedAt) || now<tx.storageScannedAt || now-tx.storageScannedAt>20000) return block('Captura de fuente caducada; depósito pendiente.');
    const inventory=document.querySelector('#from-inventory'),packages=document.querySelector('#from-packages'),button=document.querySelector('#store');
    if (!inventory || !packages || !visible(button) || button.disabled) return block('Controles del depósito sin confirmar.');
    const options=[...document.querySelectorAll('#remove-resource-type option')];
    const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
    if (tx.storageInventory.items.some(item=>!item.name || options.filter(o=>String(o.value)===item.basis.slice(3) && norm(o.textContent)===norm(item.name)).length!==1)) return block('Tipo de recurso sin confirmar en depósito.');
    const expected=forgeStorageExpected(tx.storageInventory,stock);
    if (!expected) return block('Capacidad de depósito o fuente sin confirmar.');
    if (inventory.checked) {inventory.click();return true;}
    if (!packages.checked) {packages.click();return true;}
    if (inventory.checked || !packages.checked) return block('Fuente del depósito sin confirmar.');
    tx.storageExpected=expected;tx.stage='awaitStorage';tx.actionAt=now;save();button.click();return true;
  }
  // Ejecutor experimental para una transacción explícita y ya identificada.
  // Las acciones quedan persistidas antes de pulsar; las pendientes no se repiten.
  function forgeCraftTick(tx) {
    const now=Date.now();
    const block=message=>{tx.blocked=true;tx.problem=message;state.message='Forja ('+String(tx.stage||'desconocida')+'): '+message;log(state.message,'warn');save();return false;};
    const pending=message=>{
      if (!Number.isSafeInteger(tx.actionAt)||now<tx.actionAt||now-tx.actionAt>=30000) return block(message+' sin confirmar; no se repetirá.');
      return true;
    };
    const stages=['watchValidate','readyForge','awaitRent','resources','awaitResources','awaitStart','crafting','package','awaitPackage','awaitDirectCollect','failedPackage','awaitFailedPackage'];
    if (!stages.includes(tx.stage)) return false;
    // Durante la fabricación no monopolizar la cola ni navegar en cada tick.
    if (tx.stage==='crafting' && Number.isSafeInteger(tx.nextForgeCheckAt) && now<tx.nextForgeCheckAt) return false;
    const onCraftForge = mod==='forge' && (sub==='forge' || (!sub && !!document.querySelector('#forge_nav') && !!document.querySelector('#basic0')));
    if (!onCraftForge) {
      const canNavigate=tx.stage==='readyForge'||tx.stage==='crafting'||tx.stage==='watchValidate';
      if (canNavigate && now-(state.lastNavigationAt||0)<1200) return true;
      if (canNavigate && smeltNav('#mainnav a[href*="mod=forge"][href*="submod=forge"],#mainmenu a[href*="mod=forge"][href*="submod=forge"]','forge','forge','Abriendo herrería para revisar fabricación.')) return true;
      if (canNavigate && smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]','map','city','Abriendo ciudad para revisar fabricación.')) return true;
      return block('Herrería o etapa pendiente fuera de la página esperada.');
    }
    const slots=[...document.querySelectorAll('#forge_nav > div')];
    const active=slots.findIndex(slot=>slot.classList.contains('tabActive'));
    if (!Number.isInteger(tx.slot)||tx.slot<0||tx.slot>5||slots.length!==6||active<0) return block('Ranura de forja sin confirmar.');
    if (active!==tx.slot) {
      const target=slots[tx.slot];
      const valid=tx.stage==='readyForge' ? target.classList.contains('forge_closed') : ['crafting','watchValidate'].includes(tx.stage) && ['forge_crafting','forge_finished-succeeded','forge_finished-failed'].some(cls=>target.classList.contains(cls));
      if (!valid) return block('Ranura de forja sin confirmar.');
      if (tx.selectSlotAt && now-tx.selectSlotAt<15000) return true;
      if (tx.selectSlotAt) return block('Selección de ranura sin confirmar.');
      tx.selectSlotAt=now;save();slots[tx.slot].click();return true;
    }
    if (tx.selectSlotAt) { delete tx.selectSlotAt; save(); }
    const slot=slots[active], norm=x=>String(x||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
    const selected=id=>document.querySelector(id)?.selectedOptions?.[0];
    const optionValue=id=>String(document.querySelector(id)?.value||'');
    const optionName=id=>selected(id)?.getAttribute?.('data-name')||selected(id)?.textContent||'';
    const preview=String(document.querySelector('#forge_infobox')?.textContent||'').replace(/\s+/g,' ');
    const previewName=/Objeto seleccionado\s*:\s*(.*?)\s*Informaci[oó]n/i.exec(preview)?.[1]||'';
    const recipe=tx.recipe;
    if (tx.stage==='watchValidate') {
      if (!['forge_crafting','forge_finished-succeeded','forge_finished-failed'].some(cls=>slot.classList.contains(cls)) || !norm(recipe?.name) || norm(previewName)!==norm(recipe.name)) return block('Fabricación observada no coincide con la pieza solicitada.');
      // Un éxito todavía en la ranura se recoge directamente con comprobación
      // del baúl; no necesita atribuir paquetes anteriores a esa pieza.
      tx.stage=slot.classList.contains('forge_finished-succeeded')?'package':'scanWatchBefore';save();return true;
    }
    const recipeOK=!!recipe && ['base','prefix','suffix'].every((key,i)=>optionValue(['#basic0','#prefix0','#suffix0'][i])===String(recipe[key]??'')) &&
      norm(previewName)===norm(recipe.name) && !!norm(recipe.name) && !!norm(optionName('#basic0'));
    if (tx.stage==='readyForge') {
      const item=tx.item;
      const recoverable=!!item && norm(item.name)===norm(recipe?.name) && typeof item.basis==='string' && (item.basis==='' || /^(?:[1-6]|8|9)-\d+$/.test(item.basis));
      if (!tx.before?.complete||!Array.isArray(tx.before.items)||!recoverable||!slot.classList.contains('forge_closed')) return block('Receta, identidad recuperable, captura previa o ranura sin confirmar.');
      for (const [key,selector] of [['base','#basic0'],['prefix','#prefix0'],['suffix','#suffix0']]) {
        const select=document.querySelector(selector),wanted=String(recipe[key]??'');
        if (!select||![...(select.options||[])].some(option=>String(option.value)===wanted)) return block('Opción de receta no disponible.');
        if (String(select.value)!==wanted) {
          if (tx.recipeSelect?.key===key) {
            if (now-tx.recipeSelect.at<15000) return true;
            return block('Selección de receta sin confirmar.');
          }
          tx.recipeSelect={key,at:now};save();
          const ns=select.nextElementSibling?.classList?.contains('nice-select')?select.nextElementSibling:null;
          const opt=ns?[...ns.querySelectorAll('li[data-value]')].find(li=>String(li.getAttribute('data-value'))===wanted):null;
          if(opt&&typeof opt.click==='function'){opt.click();}
          if(String(select.value)!==wanted){select.value=wanted;if(typeof select.dispatchEvent==='function'&&typeof Event==='function')select.dispatchEvent(new Event('change',{bubbles:true}));}
          return true;
        }
      }
      if (!recipeOK) {
        if (!tx.recipePreviewAt) {tx.recipePreviewAt=now;save();return true;}
        if (now-tx.recipePreviewAt<15000) return true;
        return block('Vista previa de receta sin confirmar.');
      }
      const pay=document.querySelector('#slot-closed [data-rent="2"]'),cost=parseGold(pay?.textContent),balance=goldBalance();
      if (!visible(pay)||!pay.querySelector('.icon_gold')||pay.querySelector('.icon_rubies')||!Number.isSafeInteger(cost)||cost<=0||
          !Number.isSafeInteger(balance)||!Number.isSafeInteger(tx.goldReserve)||tx.goldReserve<0||balance-cost<tx.goldReserve) return block('Precio en oro o reserva sin confirmar.');
      tx.stage='awaitRent';tx.actionAt=now;tx.balance=balance;tx.cost=cost;save();pay.click();return true;
    }
    if (tx.stage==='awaitRent') {
      if (slot.classList.contains('forge_opened')&&goldBalance()===tx.balance-tx.cost&&recipeOK) {tx.stage='resources';save();return true;}
      return pending('Pago');
    }
    if (tx.stage==='resources') {
      if (!slot.classList.contains('forge_opened')||!recipeOK) return block('Receta o ranura sin confirmar.');
      const select=document.querySelector('#resource-quality'),load=document.querySelector('#storage-to-warehouse');
      const wanted=tx.quality ?? '-1';
      if (!['-1','0','1','2'].includes(wanted)) return block('Calidad de recursos inválida.');
      const option=[...(select?.options||[])].find(o=>o.value===wanted&&(()=>{const m=/\((\d+)\/(\d+)\)/.exec(o.textContent||'');return !!m&&Number(m[2])>0&&Number(m[1])>=Number(m[2]);})());
      if (!option||!visible(load)) return block('Recursos o control de carga sin confirmar.');
      select.value=wanted;if(typeof select.dispatchEvent==='function'&&typeof Event==='function')select.dispatchEvent(new Event('change',{bubbles:true}));if(select.value!==wanted) return block('Calidad de recursos sin confirmar.');
      tx.stage='awaitResources';tx.actionAt=now;save();load.click();return true;
    }
    if (tx.stage==='awaitResources') {
      const start=document.querySelector('#slot-opened #forge_start');
      if (slot.classList.contains('forge_opened')&&recipeOK&&visible(start)&&!start.classList.contains('disabled')&&!start.hasAttribute('disabled')) {
        tx.stage='awaitStart';tx.actionAt=now;save();start.click();return true;
      }
      return pending('Carga de recursos');
    }
    if (tx.stage==='awaitStart') {
      if (slot.classList.contains('forge_crafting')) {tx.stage='crafting';save();return true;}
      if (slot.classList.contains('forge_finished-succeeded')) {tx.stage='package';save();return true;}
      if (slot.classList.contains('forge_finished-failed')) {tx.outcome='failed';tx.stage='failedPackage';save();return true;}
      return pending('Inicio');
    }
    if (tx.stage==='crafting') {
      if (slot.classList.contains('forge_crafting')) {
        const timer=String(document.querySelector('#forge_time_remaining')?.textContent||'').trim();
        const match=/^(\d{1,3}):(\d{2}):(\d{2})$/.exec(timer);
        const seconds=match && Number(match[2])<60 && Number(match[3])<60 ? Number(match[1])*3600+Number(match[2])*60+Number(match[3]) : 30;
        tx.nextForgeCheckAt=now+Math.max(5000,Math.min(60000,seconds*1000));save();return false;
      }
      if (slot.classList.contains('forge_finished-succeeded')) {tx.stage='package';save();return true;}
      if (slot.classList.contains('forge_finished-failed')) {tx.outcome='failed';tx.stage='failedPackage';save();return true;}
      return block('Resultado de fabricación desconocido o fallido.');
    }
    if (tx.stage==='failedPackage') {
      const send=document.querySelector('#slot-finished-failed #forge_lootbox');
      if (!tx.before?.complete || !Array.isArray(tx.before.items) || !norm(recipe?.name) || norm(previewName)!==norm(recipe.name) ||
          !slot.classList.contains('forge_finished-failed') || !visible(send) || norm(send.textContent)!=='enviar en forma de paquete') return block('Pieza, captura previa o envío de restos sin confirmar.');
      tx.stage='awaitFailedPackage';tx.actionAt=now;save();send.click();return true;
    }
    if (tx.stage==='awaitFailedPackage') {
      if (slot.classList.contains('forge_closed')) {tx.outcome='failed_salvage_packaged';tx.stage='scanSalvage';save();return true;}
      return pending('Envío de restos');
    }
    if (tx.stage==='package') {
      const bag=document.querySelector('#inventory_nav a[data-bag-number="514"]'),inv=document.querySelector('#inv');
      if (!slot.classList.contains('forge_finished-succeeded') || !visible(bag) || !inv) return block('Pieza terminada o baúl sin confirmar.');
      if (!bag.classList.contains('current')) {
        if (tx.selectBagAt && now-tx.selectBagAt<15000) return true;
        if (tx.selectBagAt) return block('Baúl de recogida sin confirmar.');
        tx.selectBagAt=now;save();bag.click();return true;
      }
      const source=document.querySelector('#itembox_forge_success .ui-draggable');
      const basis=String(recipe?.base||'');
      if (!visible(source) || !/^(?:[1-6]|8|9)-\d+$/.test(basis) || !source.classList.contains('item-i-'+basis)) return block('Tipo de pieza terminada sin confirmar.');
      const old=[...inv.querySelectorAll('.ui-draggable')].map(e=>e.getAttribute('data-hash'));
      if (old.some(h=>!validItemHash(h)) || new Set(old).size!==old.length) return block('Contenido previo del baúl sin confirmar.');
      const rect=source.getBoundingClientRect(), box=inv.getBoundingClientRect(),cols=inv.offsetWidth/32,rows=inv.offsetHeight/32;
      const width=Math.round(rect.width/(box.width/cols)),height=Math.round(rect.height/(box.height/rows));
      if (!Number.isInteger(cols)||!Number.isInteger(rows)||!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width>cols||height>rows) return block('Dimensiones de pieza sin confirmar.');
      const free=repairFreeRect(inv,{width,height});
      if (!free) return block('Espacio del baúl sin confirmar.');
      tx.stage='awaitDirectCollect';tx.actionAt=now;tx.directBefore=old;tx.directBasis=basis;save();
      if (!dragFood(source,{getBoundingClientRect:()=>free})) return block('Traslado no enviado; requiere revisión.');
      return true;
    }
    if (tx.stage==='awaitDirectCollect') {
      const bag=document.querySelector('#inventory_nav a[data-bag-number="514"]'), inv=document.querySelector('#inv');
      if (!visible(bag)||!bag.classList.contains('current')||!inv||!Array.isArray(tx.directBefore)) return pending('Recogida');
      const old=new Set(tx.directBefore);
      const matches=[...inv.querySelectorAll('.ui-draggable')].map(repairItem).filter(item=>item && !old.has(item.hash) && item.basis===tx.directBasis && norm(item.name)===norm(recipe?.name));
      if (slot.classList.contains('forge_closed') && matches.length===1 && /^\d+$/.test(matches[0].el.getAttribute('data-quality')||'')) {tx.finished=true;tx.stage='collected';tx.resultQuality=matches[0].quality;state.message='Pieza de forja identificada en baúl III; calidad observada: '+String(matches[0].quality)+'.';log(state.message);save();return true;}
      return pending('Recogida');
    }
    if (slot.classList.contains('forge_closed')) {tx.stage='scanAfter';save();return true;}
    return pending('Envío de pieza');
  }
  // Recogida de una pieza identificada mediante capturas completas. El ciclo
  // de fabricación todavía debe crear esta transacción y recorrer los paquetes.
  function forgeRecoveryTick() {
    const tx=state.forgeRecoveryTx;
    if (!tx || tx.blocked || tx.finished) return false;
    const block=message=>{tx.blocked=true;tx.problem=message;state.message='Forja ('+String(tx.stage||'desconocida')+'): '+message;log(state.message,'warn');save();return false;};
    if (!ownerActive || captcha() || !verified()) return false;
    if (tx.server!==host.split('.')[0] || tx.character!==accountName) return block('Identidad sin confirmar.');
    if (tx.stage==='scanBefore' || tx.stage==='scanWatchBefore' || tx.stage==='scanAfter' || tx.stage==='scanSalvage' || tx.stage==='scanStorage') return forgeScanTick(tx);
    if (tx.stage==='storeSalvage' || tx.stage==='awaitStorage') return forgeStorageTick(tx);
    if (['watchValidate','readyForge','awaitRent','resources','awaitResources','awaitStart','crafting','package','awaitPackage','awaitDirectCollect','failedPackage','awaitFailedPackage'].includes(tx.stage)) return forgeCraftTick(tx);
    if (mod!=='packages') {
      // Tras enviar un doble clic no podemos verificar la desaparición en otra
      // página: conservar la operación pendiente y no volver a mover la pieza.
      if (tx.stage==='awaitCollect') return block('Recogida pendiente fuera de paquetes; no se repetirá.');
      if (tx.stage==='collect' && smeltNav('#menue_packages','packages',null,'Abriendo paquetes para recuperar pieza de forja.')) return true;
      return block('Página de paquetes no disponible.');
    }
    const bag=document.querySelector('#inventory_nav a[data-bag-number="514"]'), inv=document.querySelector('#inv'), packages=document.querySelector('#packages');
    if (!visible(bag) || !bag.classList.contains('current') || !inv || !packages) return block('Baúl III o paquetes sin confirmar.');
    const bagItems=[...inv.querySelectorAll('[data-hash]')];
    const packageItems=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')];
    if (tx.stage==='awaitCollect') {
      const received=bagItems.filter(el=>el.getAttribute('data-hash')===tx.hash);
      const remaining=packageItems.filter(el=>el.getAttribute('data-hash')===tx.hash);
      const item=received.length===1 ? repairItem(received[0]) : null;
      if (item && repairSame(item,tx.recoveredItem) && remaining.length===0) {tx.finished=true;tx.stage='collected';state.message='Pieza de forja identificada en baúl III.';save();return true;}
      if (!Number.isSafeInteger(tx.actionAt) || Date.now()<tx.actionAt || Date.now()-tx.actionAt>=30000) return block('Recogida sin confirmar; no se repetirá.');
      return true;
    }
    if (tx.stage!=='collect') return block('Etapa de recuperación desconocida.');
    const hash=forgePackageCandidate(tx.before,tx.after,tx.item);
    if (!hash || bagItems.some(el=>el.getAttribute('data-hash')===hash)) return block('Pieza nueva ambigua o ya presente en el baúl.');
    const found=tx.after.items.find(item=>item.hash===hash);
    if (Number.isSafeInteger(found?.page)) {
      let url;try {url=new URL(location.href);} catch {return block('Página de la pieza no verificable.');}
      const keys=[];url.searchParams.forEach((_,key)=>keys.push(key));
      if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='packages' ||
          keys.some(key=>!['mod','page','sh'].includes(key)) || url.searchParams.getAll('page').length>1 || found.page<1 || found.page>100) return block('Página de la pieza no verificable.');
      if (Number(url.searchParams.get('page')||'1')!==found.page) {
        if (tx.scanNav && tx.scanNav.page===found.page) {
          if (Date.now()-tx.scanNav.at<15000) return true;
          return block('No se pudo volver a la página de la pieza.');
        }
        tx.scanNav={page:found.page,at:Date.now()};save();url.searchParams.set('page',String(found.page));location.assign(url.href);return true;
      }
      if (tx.scanNav) {delete tx.scanNav;save();}
    }
    const candidates=packageItems.filter(el=>el.getAttribute('data-hash')===hash && visible(el));
    const live=candidates.length===1 ? repairItem(candidates[0]) : null;
    const source=(candidates[0]?.closest('.packageItem')?.textContent || '').trim();
    const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
    if (!live || norm(live.name)!==norm(tx.item.name) || live.basis!==found?.basis || (tx.item.basis && live.basis!==tx.item.basis) || !/^Herrería\b/i.test(source) || !candidates[0].hasAttribute('data-gca-flag_double-click-event') || !repairFreeRect(inv,live)) return block('Pieza o espacio del baúl sin confirmar.');
    tx.recoveredItem={name:live.name,basis:live.basis,quality:live.quality,level:live.level,owner:live.owner,width:live.width,height:live.height};
    tx.hash=hash;tx.stage='awaitCollect';tx.actionAt=Date.now();save();
    candidates[0].dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));
    return true;
  }
  // Mantiene una transacción durable por hueco. Una transacción antigua se
  // incorpora sin modificarla; nunca se reemplaza una operación incierta.
  function forgeRecoveryJobs() {
    if (!state.forgeRecoveryJobs || typeof state.forgeRecoveryJobs!=='object' || Array.isArray(state.forgeRecoveryJobs)) state.forgeRecoveryJobs={};
    const tx=state.forgeRecoveryTx;
    if (tx && Number.isInteger(tx.slot) && tx.slot>=0 && tx.slot<6) {
      if (!state.forgeRecoveryJobs[tx.slot] || (tx.reconciled && tx.finished && !state.forgeRecoveryJobs[tx.slot].finished)) state.forgeRecoveryJobs[tx.slot]=tx;
    }
    for (const job of Object.values(state.forgeRecoveryJobs)) {
      if (job?.adopted && job.blocked && job.stage==='scanWatchBefore' && job.problem==='Captura de paquetes incompleta o duplicada.' && !job.snapshotRecoveryAttempted) {
        job.snapshotRecoveryAttempted=true;job.stage='watchValidate';delete job.blocked;delete job.problem;delete job.scan;delete job.scanNav;delete job.scanLoadedPage;delete job.scanLoadedAt;save();
      }
      // Solo bloqueos de lectura anteriores al envío: revalidar pieza y empezar
      // captura desde cero una vez. Nunca reabrir una acción ya intentada.
      if (job?.adopted && job.blocked && job.stage==='scanWatchBefore' && /^Captura de paquetes incompleta o duplicada: identificador duplicado en página \d+\.$/.test(job.problem||'') &&
          !job.multisetRecoveryAttempted && !job.actionAt && !job.before) {
        job.multisetRecoveryAttempted=true;job.stage='watchValidate';delete job.blocked;delete job.problem;delete job.scan;delete job.scanNav;delete job.scanLoadedPage;delete job.scanLoadedAt;delete job.snapshotRetries;save();
      }
      if (!job?.adopted && job?.blocked && job.stage==='scanBefore' && /^Captura de paquetes incompleta o duplicada: identificador duplicado en página \d+\.$/.test(job.problem||'') &&
          !job.doublePageRecoveryAttempted && !job.actionAt && !job.before) {
        job.doublePageRecoveryAttempted=true;delete job.blocked;delete job.problem;delete job.scan;delete job.scanNav;delete job.scanLoadedPage;delete job.scanLoadedAt;delete job.snapshotRetries;save();
      }
      if (job?.blocked && job.stage==='scanSalvage' && job.problem==='Restos y fuente de paquetes identificados; depósito pendiente de verificar capacidad.' &&
          job.before?.complete && job.after?.complete && !job.storageResumeAttempted && !job.storageExpected) {
        job.storageResumeAttempted=true;delete job.blocked;delete job.problem;delete job.scan;delete job.scanNav;delete job.scanLoadedPage;delete job.scanLoadedAt;save();
      }
    }
    return state.forgeRecoveryJobs;
  }
  function hasActiveForgeRecovery() {
    return Object.values(forgeRecoveryJobs()).some(tx=>tx && !tx.blocked && !tx.finished);
  }
  function queueForgeRecovery(tx) {
    if (!tx || !Number.isInteger(tx.slot) || tx.slot<0 || tx.slot>5) return false;
    const jobs=forgeRecoveryJobs(), existing=jobs[tx.slot];
    if (existing && !existing.finished) return false;
    // Durante pagos, movimientos y capturas no se intercala otra transacción.
    if (Object.values(jobs).some(job=>job && !job.finished && !job.blocked && job.stage!=='crafting')) return false;
    jobs[tx.slot]=tx;state.forgeRecoveryTx=tx;save();return true;
  }
  function safeForgeRecoveryTick() {
    try {
      const busyElsewhere = !!(state.guildTransferTx && !state.guildTransferTx.blocked) || !!(state.remoteMercCycleTx || state.remotePackageTx || state.remoteAuctionBidTx || state.remoteEquipTx || state.remoteMercRoleTx);
      const candidates=Object.values(forgeRecoveryJobs()).filter(tx=>tx && !tx.blocked && !tx.finished &&
        (!busyElsewhere || tx.stage!=='crafting') &&
        (tx.stage!=='crafting' || !Number.isSafeInteger(tx.nextForgeCheckAt) || Date.now()>=tx.nextForgeCheckAt));
      candidates.sort((a,b)=>(a.stage==='crafting')-(b.stage==='crafting') || (a.requestedAt||0)-(b.requestedAt||0));
      const tx=candidates[0];
      if (!tx) return false;
      state.forgeRecoveryTx=tx;
      const result = forgeRecoveryTick();
      if (tx && tx._diagnosticStage !== tx.stage) { tx._diagnosticStage = tx.stage; log('Herrería: etapa ' + String(tx.stage || 'desconocida').slice(0, 40) + '.'); save(); }
      return result;
    }
    catch {
      const tx = state.forgeRecoveryTx;
      if (tx) { tx.blocked = true; tx.problem = 'Error interno de herrería; operación pendiente sin confirmar.'; }
      state.message = 'Herrería (' + String(tx?.stage || 'desconocida') + '): error interno; operación sin confirmar.';
      log(state.message, 'warn'); save();
      return false;
    }
  }
  function gridFreeRect(container, width, height) {
    if (!container || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return null;
    const box = container.getBoundingClientRect();
    const cols = Math.round(container.offsetWidth / 32), rows = Math.round(container.offsetHeight / 32);
    if (cols < width || rows < height || cols > 20 || rows > 20 || box.width <= 0 || box.height <= 0) return null;
    const cellX = box.width / cols, cellY = box.height / rows;
    const used = Array.from({ length: rows }, () => Array(cols).fill(false));
    for (const el of container.querySelectorAll('.ui-draggable')) {
      const w = Number(el.getAttribute('data-measurement-x')) || 1, h = Number(el.getAttribute('data-measurement-y')) || 1;
      const er = el.getBoundingClientRect(), gx = Math.round((er.left - box.left) / cellX), gy = Math.round((er.top - box.top) / cellY);
      if (gx < 0 || gy < 0 || gx + w > cols || gy + h > rows) return null;
      for (let j = gy; j < gy + h; j++) for (let i = gx; i < gx + w; i++) used[j][i] = true;
    }
    for (let y = 0; y <= rows - height; y++) for (let x = 0; x <= cols - width; x++) {
      let ok = true;
      for (let j = y; j < y + height && ok; j++) for (let i = x; i < x + width && ok; i++) if (used[j][i]) ok = false;
      if (ok) return { left: box.left + x * cellX, top: box.top + y * cellY, width: width * cellX, height: height * cellY, cellX: x + 1, cellY: y + 1 };
    }
    return null;
  }
  function captureForgeCatalog() {
    const readOpts = sel => [...(document.querySelector(sel)?.options || [])].map(o => ({
      value: String(o.value || ''),
      label: String(o.textContent || '').replace(/\s+/g, ' ').trim(),
      name: String(o.getAttribute('data-name') || o.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200),
      disabled: Boolean(o.disabled),
    })).filter(o => o.value !== '');
    const prefixes = readOpts('#prefix0');
    const bases = readOpts('#basic0');
    const suffixes = readOpts('#suffix0');
    if (!bases.length) return;
    const prev = state.forgeCatalog;
    if (prev && prev.prefixes?.length === prefixes.length && prev.bases?.length === bases.length && prev.suffixes?.length === suffixes.length &&
        Date.now() - (prev.at || prev.updatedAt || 0) < 60000) return;
    const ts = Date.now();
    state.forgeCatalog = { prefixes, bases, suffixes, at: ts, updatedAt: ts };
    save();
  }
  function parseForgeDurationMs(raw) {
    const m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(String(raw || '').trim());
    if (!m) return null;
    return ((Number(m[1]) * 3600) + (Number(m[2]) * 60) + Number(m[3])) * 1000;
  }
  function forgeModuleTick() {
    if (BUILD_CONFIG.modules?.forge !== true || !ownerActive || !state.running || captcha() || !verified()) return false;
    const forgeRecoveryActive = typeof hasActiveForgeRecovery==='function' ? hasActiveForgeRecovery() : !!state.forgeRecoveryTx && !state.forgeRecoveryTx.blocked && !state.forgeRecoveryTx.finished;
    const smeltActive = !!state.smeltTx && !state.smeltTx.blocked;
    if (state.repairTx || state.goldTx || state.foodBuyTx || state.npcFoodTx || state.auctionTx || smeltActive || forgeRecoveryActive) return false;
    const now = Date.now();
    const tx = state.forgeLoopTx;
    const cfg = BUILD_CONFIG.forge || { prefix: '0', base: '1-1', suffix: '0', goldReserve: 2000, maxSlots: 2, maxRuns: 0, storeSalvage: true };
    const blockForge = message => { if (state.forgeLoopTx) state.forgeLoopTx.blocked = true; state.message = message; save(); return false; };
    if (tx?.blocked) return false;
    if (state.forgeStorePackagesPending && !tx) return blockForge('Herrería: restos pendientes; almacenamiento global sin validar.');
    const onCraftForge = mod === 'forge' && (sub === 'forge' || (!sub && !!document.querySelector('#forge_nav') && !!document.querySelector('#basic0')));
    if (!onCraftForge) {
      if (tx && (!Number.isSafeInteger(tx.actionAt) || now - tx.actionAt >= 30000)) {
        return blockForge('Herrería: acción pendiente fuera de la vista; no repetir.');
      }
      if (now < (state.forgeNextAt || 0)) return false;
      return smeltNav('#mainnav a[href*="mod=forge"][href*="submod=forge"],#mainmenu a[href*="mod=forge"][href*="submod=forge"]', 'forge', 'forge', 'Abriendo herrería para forjar.')
        || smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]', 'map', 'city', 'Abriendo ciudad para herrería.');
    }
    captureForgeCatalog();
    const slots = [...document.querySelectorAll('#forge_nav > div')];
    if (slots.length !== 6) return false;
    const active = slots.findIndex(s => s.classList.contains('tabActive'));
    if (active < 0) return false;
    if (tx) {
      const s = slots[tx.slot];
      if (!s || !Number.isSafeInteger(tx.actionAt) || now < tx.actionAt) {
        return blockForge('Herrería: transacción inválida; no repetir.');
      } else if (tx.stage === 'awaitLootbox') {
        if (s.classList.contains('forge_closed')) {
          state.forgeStats = state.forgeStats || { crafted: 0, failed: 0 };
          if (tx.outcome === 'succeeded') state.forgeStats.crafted = (state.forgeStats.crafted || 0) + 1;
          else {
            state.forgeStats.failed = (state.forgeStats.failed || 0) + 1;
            if (cfg.storeSalvage !== false) state.forgeStorePackagesPending = true;
          }
          delete state.forgeLoopTx; state.forgeNextAt = 0;
          state.message = tx.outcome === 'succeeded' ? 'Herrería: pieza enviada en paquete.' : 'Herrería: restos enviados en paquete.';
          save();
        } else if (now - tx.actionAt < 30000) return true;
        else return blockForge('Herrería: envío de paquete sin confirmar.');
      } else if (tx.stage === 'awaitDirectCollect') {
        if (s.classList.contains('forge_closed')) {
          state.forgeStats = state.forgeStats || { crafted: 0, failed: 0 };
          state.forgeStats.crafted = (state.forgeStats.crafted || 0) + 1;
          delete state.forgeLoopTx; state.forgeNextAt = 0;
          state.message = 'Herrería: pieza forjada recogida en baúl.';
          save();
        } else if (now - tx.actionAt < 30000) return true;
        else return blockForge('Herrería: recogida de pieza sin confirmar.');
      } else if (tx.stage === 'awaitRent') {
        if (s.classList.contains('forge_opened')) { delete state.forgeLoopTx; save(); }
        else if (now - tx.actionAt < 30000) return true;
        else return blockForge('Herrería: alquiler sin confirmar.');
      } else if (tx.stage === 'awaitResources') {
        const startBtn = document.querySelector('#slot-opened #forge_start');
        if (s.classList.contains('forge_opened') && visible(startBtn) && !startBtn.classList.contains('disabled') && !startBtn.hasAttribute('disabled')) {
          delete state.forgeLoopTx; save();
        } else if (now - tx.actionAt < 30000) return true;
        else return blockForge('Herrería: carga de materiales sin confirmar.');
      } else if (tx.stage === 'awaitStart') {
        if (s.classList.contains('forge_crafting') || s.classList.contains('forge_finished-succeeded') || s.classList.contains('forge_finished-failed')) {
          state.forgeRunsDone = (state.forgeRunsDone || 0) + 1;
          delete state.forgeLoopTx; save();
        } else if (now - tx.actionAt < 30000) return true;
        else return blockForge('Herrería: inicio de forja sin confirmar.');
      } else {
        return blockForge('Herrería: etapa desconocida; no repetir.');
      }
    }
    const finishedIdx = slots.findIndex(s => s.classList.contains('forge_finished-succeeded') || s.classList.contains('forge_finished-failed'));
    if (finishedIdx >= 0) {
      if (active !== finishedIdx) { slots[finishedIdx].click(); return true; }
      const isSucceeded = slots[finishedIdx].classList.contains('forge_finished-succeeded');
      if (isSucceeded) {
        const source = document.querySelector('#itembox_forge_success .ui-draggable');
        const inv = document.querySelector('#inv');
        const bagOrder = { '512': 0, '513': 1, '514': 2, '515': 3 };
        const availBags = [...document.querySelectorAll('#inventory_nav a[data-bag-number]')]
          .filter(a => visible(a) && /^51[2-5]$/.test(a.getAttribute('data-bag-number') || '') && a.getAttribute('data-available') === 'true')
          .sort((a, b) => (bagOrder[a.getAttribute('data-bag-number')] ?? 99) - (bagOrder[b.getAttribute('data-bag-number')] ?? 99));
        const tried = Array.isArray(state.forgeTriedBags) ? state.forgeTriedBags : [];
        const currentBag = availBags.find(a => a.classList.contains('current'));
        const bag = (currentBag && !tried.includes(currentBag.getAttribute('data-bag-number')) && currentBag.getAttribute('data-bag-number') === '512') ? currentBag
          : availBags.find(a => !tried.includes(a.getAttribute('data-bag-number')));
        if (!visible(source) || !inv) { state.forgeNextAt = now + 60000; save(); return false; }
        if (!bag) {
          delete state.forgeTriedBags;
          state.forgeNextAt = now + 180000; state.message = 'Herrería: inventario lleno; libera espacio para recoger la pieza.'; save(); return false;
        }
        if (!bag.classList.contains('current')) { bag.click(); return true; }
        const rect = source.getBoundingClientRect(), box = inv.getBoundingClientRect();
        const cols = Math.round(inv.offsetWidth / 32), rows = Math.round(inv.offsetHeight / 32);
        const width = Number(source.getAttribute('data-measurement-x')) || Math.max(1, Math.round(rect.width / (box.width / cols)));
        const height = Number(source.getAttribute('data-measurement-y')) || Math.max(1, Math.round(rect.height / (box.height / rows)));
        const free = gridFreeRect(inv, width, height);
        if (!free) {
          state.forgeTriedBags = [...tried, bag.getAttribute('data-bag-number')];
          const nextBag = availBags.find(a => !state.forgeTriedBags.includes(a.getAttribute('data-bag-number')));
          if (nextBag) { save(); nextBag.click(); return true; }
          delete state.forgeTriedBags;
          state.forgeNextAt = now + 180000; state.message = 'Herrería: inventario lleno; libera espacio para recoger la pieza.'; save(); return false;
        }
        delete state.forgeTriedBags;
        state.forgeLoopTx = { stage: 'awaitDirectCollect', slot: finishedIdx, actionAt: now };
        state.message = 'Herrería: recogiendo pieza forjada al inventario.';
        save();
        if (!dragFood(source, { getBoundingClientRect: () => free })) {
          return blockForge('Herrería: recogida incierta; no repetir.');
        }
        return true;
      }
      const lootBtn = document.querySelector('#slot-finished-failed #forge_lootbox') || document.querySelector('#forge_lootbox');
      if (!visible(lootBtn)) { state.forgeNextAt = now + 60000; save(); return false; }
      state.forgeLoopTx = { stage: 'awaitLootbox', slot: finishedIdx, outcome: 'failed', actionAt: now };
      state.message = 'Herrería: enviando restos en paquete.';
      save(); lootBtn.click(); return true;
    }
    const openedIdx = slots.findIndex(s => s.classList.contains('forge_opened'));
    if (openedIdx >= 0) {
      if (active !== openedIdx) { slots[openedIdx].click(); return true; }
      const startBtn = document.querySelector('#slot-opened #forge_start');
      if (visible(startBtn) && !startBtn.classList.contains('disabled') && !startBtn.hasAttribute('disabled')) {
        state.forgeLoopTx = { stage: 'awaitStart', slot: openedIdx, actionAt: now };
        state.message = 'Herrería: iniciando forja.';
        save(); startBtn.click(); return true;
      }
      const resSel = document.querySelector('#resource-quality');
      const loadBtn = document.querySelector('#storage-to-warehouse');
      const wantedQual = ['-1', '0', '1', '2'].includes(String(cfg.quality)) ? String(cfg.quality) : '-1';
      const qualOpt = [...(resSel?.options || [])].find(o => o.value === wantedQual && (() => {
        const m = /\((\d+)\/(\d+)\)/.exec(o.textContent || '');
        return !!m && Number(m[2]) > 0 && Number(m[1]) >= Number(m[2]);
      })());
      if (qualOpt && visible(loadBtn)) {
        resSel.value = wantedQual;
        resSel.dispatchEvent(new Event('change', { bubbles: true }));
        state.forgeLoopTx = { stage: 'awaitResources', slot: openedIdx, actionAt: now };
        state.message = 'Herrería: cargando materiales (' + (wantedQual === '2' ? 'Marte morado' : wantedQual === '1' ? 'Neptuno azul' : wantedQual === '0' ? 'Ceres verde' : 'Estándar') + ').';
        save(); loadBtn.click(); return true;
      }
      state.forgeNextAt = now + 300000;
      state.message = 'Herrería: faltan materiales (' + (wantedQual === '2' ? 'Marte morado' : wantedQual === '1' ? 'Neptuno azul' : wantedQual === '0' ? 'Ceres verde' : 'Estándar') + ') en el depósito.';
      save(); return false;
    }
    const craftingIdx = slots.findIndex(s => s.classList.contains('forge_crafting'));
    const activeForgeSlots = slots.filter(s => s.classList.contains('forge_crafting') || s.classList.contains('forge_opened')).length;
    const maxSlots = Number.isInteger(cfg.maxSlots) && cfg.maxSlots >= 1 && cfg.maxSlots <= 6 ? cfg.maxSlots : 2;
    const maxRuns = Number.isInteger(cfg.maxRuns) && cfg.maxRuns > 0 ? cfg.maxRuns : 0;
    const runsLimitReached = maxRuns > 0 && ((state.forgeRunsDone || 0) + activeForgeSlots) >= maxRuns;
    const closedIdx = slots.findIndex(s => s.classList.contains('forge_closed') && !s.classList.contains('image-grayed-60'));
    const targetClosedIdx = closedIdx >= 0 ? closedIdx : slots.findIndex(s => s.classList.contains('forge_closed'));
    if (targetClosedIdx >= 0 && !state.forgeStorePackagesPending && !runsLimitReached && activeForgeSlots < maxSlots && now >= (state.forgeNextAt || 0)) {
      if (active !== targetClosedIdx) { slots[targetClosedIdx].click(); return true; }
      for (const [key, selId] of [['prefix', '#prefix0'], ['base', '#basic0'], ['suffix', '#suffix0']]) {
        const select = document.querySelector(selId);
        const wanted = String(cfg[key] ?? '0');
        if (!select || ![...(select.options || [])].some(o => String(o.value) === wanted)) {
          state.forgeNextAt = now + 300000;
          state.message = 'Herrería: receta (' + key + ') no disponible en este personaje.';
          save(); return false;
        }
        if (String(select.value) !== wanted) {
          const ns = select.nextElementSibling?.classList?.contains('nice-select') ? select.nextElementSibling : null;
          const opt = ns ? [...ns.querySelectorAll('li[data-value]')].find(li => String(li.getAttribute('data-value')) === wanted) : null;
          if (opt && typeof opt.click === 'function') opt.click();
          if (String(select.value) !== wanted) {
            select.value = wanted;
            if (typeof select.dispatchEvent === 'function' && typeof Event === 'function') select.dispatchEvent(new Event('change', { bubbles: true }));
          }
          return true;
        }
      }
      const payBtn = document.querySelector('#slot-closed [data-rent="2"]');
      const cost = parseGold(payBtn?.textContent);
      const balance = goldBalance();
      const reserve = Number.isSafeInteger(cfg.goldReserve) ? cfg.goldReserve : 2000;
      if (!visible(payBtn) || !payBtn.querySelector('.icon_gold') || payBtn.querySelector('.icon_rubies') || !Number.isSafeInteger(cost) || cost <= 0) {
        if (runsLimitReached && activeForgeSlots === 0) {
      state.forgeNextAt = now + 300000;
      state.message = 'Herrería: límite de ' + maxRuns + ' tiradas alcanzado.';
      save();
      return false;
    }
    if (craftingIdx >= 0) {
          const remMs = parseForgeDurationMs(document.querySelector('#forge_time_remaining')?.textContent);
          state.forgeNextAt = now + Math.min(Math.max(remMs || 30000, 3000), 120000);
          save(); return false;
        }
        state.forgeNextAt = now + 180000;
        state.message = 'Herrería: ranura en oro no disponible.';
        save(); return false;
      }
      if (!Number.isSafeInteger(balance) || balance - cost < reserve) {
        state.forgeNextAt = now + 180000;
        state.message = 'Herrería: oro insuficiente sobre la reserva (' + reserve + ').';
        save(); return false;
      }
      state.forgeLoopTx = { stage: 'awaitRent', slot: targetClosedIdx, actionAt: now };
      state.message = 'Herrería: alquilando ranura por ' + cost + ' oro.';
      save(); payBtn.click(); return true;
    }
    if (runsLimitReached && activeForgeSlots === 0) {
      state.forgeNextAt = now + 300000;
      state.message = 'Herrería: límite de ' + maxRuns + ' tiradas alcanzado.';
      save();
      return false;
    }
    if (craftingIdx >= 0) {
      if (active !== craftingIdx) { slots[craftingIdx].click(); return true; }
      const timeText = document.querySelector('#forge_time_remaining')?.textContent?.trim() || '';
      const remMs = parseForgeDurationMs(timeText);
      state.forgeNextAt = now + Math.min(Math.max(remMs || 30000, 3000), 120000);
      state.message = 'Herrería: forjando en curso' + (timeText ? ' (' + timeText + ').' : '.');
      save();
    }
    return false;
  }
  function safeForgeModuleTick() {
    try { return forgeModuleTick(); }
    catch {
      if (state.forgeLoopTx) state.forgeLoopTx.blocked = true;
      state.forgeNextAt = Date.now() + 180000;
      state.message = 'Herrería: ciclo aplazado por error de lectura.';
      save();
      return false;
    }
  }
  function guildItemQuality(el) {
    if (typeof forgePackageQuality === 'function') {
      const q = forgePackageQuality(el);
      if (q !== null) return q;
    }
    const raw = el?.getAttribute('data-quality');
    if (/^-?\d+$/.test(raw || '')) {
      const q = Number(raw);
      if (Number.isSafeInteger(q) && q >= -1 && q <= 4) return q;
    }
    const cls = [['white', -1], ['green', 0], ['blue', 1], ['purple', 2], ['orange', 3], ['red', 4]]
      .filter(([name]) => el?.classList?.contains('item-i-' + name)).map(([, q]) => q);
    return cls.length === 1 ? cls[0] : null;
  }
  function guildItemMatches(el, spec) {
    if (!el || !spec) return false;
    if (spec.hash && el.getAttribute('data-hash') !== spec.hash) return false;
    const basis = String(el.getAttribute('data-basis') || '');
    if (spec.basisPrefix && !basis.startsWith(spec.basisPrefix)) return false;
    if (spec.basis && basis !== spec.basis) return false;
    if (spec.quality != null && guildItemQuality(el) !== spec.quality) return false;
    if (spec.amount != null && (!/^\d+$/.test(el.getAttribute('data-amount') || '') || Number(el.getAttribute('data-amount')) !== spec.amount)) return false;
    if (spec.name) {
      const norm = s => String(s || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es');
      const tip = String(el.getAttribute('data-tooltip') || '');
      let tipName = '';
      try { const rows = JSON.parse(tip)?.[0]; tipName = Array.isArray(rows?.[0]) ? rows[0][0] : ''; } catch {}
      if (norm(tipName) !== norm(spec.name)) return false;
    }
    return !!(spec.hash || spec.basisPrefix || spec.basis || spec.name);
  }
  function guildStorageModuleTick() {
    const rtx = state.guildTransferTx;
    const gsCfg = BUILD_CONFIG.guildStorage || { role: 'bot', depositMaterials: true, withdrawMaterials: true, storeInForge: true };
    const autoEnabled = BUILD_CONFIG.modules?.guildStorage === true;
    if (!ownerActive || captcha() || !verified()) return false;
    if (!rtx && !state.mainStoreInvPending && (!autoEnabled || !state.running)) return false;
    if (!rtx && (state.repairTx || state.goldTx || state.foodBuyTx || state.npcFoodTx || state.auctionTx || state.smeltTx || state.forgeLoopTx)) return false;
    const now = Date.now();
    if (rtx?.blocked) return false;
    if (rtx && Number.isSafeInteger(rtx.at) && now - rtx.at > 120000) {
      if (rtx.awaitMove || rtx.stage === 'collectPackage') {
        rtx.blocked = true;
        state.message = 'Baúl alianza: resultado incierto; pendiente de reconciliación.';
        save(); return false;
      }
      if (rtx.cmdId) state.pendingGuildAck = { id: rtx.cmdId, ok: false, detail: 'Baúl alianza: tiempo de espera agotado o sin acceso al baúl.' };
      delete state.guildTransferTx;
      delete state.gsTriedBags;
      state.guildStorageNextAt = now + 60000;
      state.message = 'Baúl alianza: transferencia expirada.';
      save();
      return false;
    }
    if (!rtx && state.mainStoreInvPending) {
      if (mod === 'forge' && sub === 'storage') {
        const fromInv = document.querySelector('#from-inventory');
        const fromPkg = document.querySelector('#from-packages');
        const storeBtn = document.querySelector('#store');
        if (fromInv && visible(storeBtn)) {
          fromInv.checked = true;
          if (typeof Event === 'function' && typeof fromInv.dispatchEvent === 'function') fromInv.dispatchEvent(new Event('change', { bubbles: true }));
          if (fromPkg) {
            fromPkg.checked = false;
            if (typeof Event === 'function' && typeof fromPkg.dispatchEvent === 'function') fromPkg.dispatchEvent(new Event('change', { bubbles: true }));
          }
          delete state.mainStoreInvPending;
          state.guildStorageNextAt = now + 60000;
          state.message = 'Baúl alianza: materiales guardados en Depósito de recursos.';
          save();
          if (!storeBtn.disabled) storeBtn.click();
          return true;
        }
        delete state.mainStoreInvPending;
        state.guildStorageNextAt = now + 60000;
        save();
        return false;
      }
      if (now - (state.lastNavigationAt || 0) < 1200) return true;
      const shKey = params.get('sh') || (()=>{try {return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh')||'';} catch {return '';}})();
      if (smeltNav('#mainnav a[href*="mod=forge"][href*="submod=storage"],#mainmenu a[href*="mod=forge"][href*="submod=storage"]', 'forge', 'storage', 'Abriendo depósito de recursos para guardar materiales.')) return true;
      if (shKey) { state.lastNavigationAt = now; save(); location.assign('/game/index.php?mod=forge&submod=storage&sh=' + encodeURIComponent(shKey)); return true; }
      delete state.mainStoreInvPending; save();
    }
    if (!rtx && now < (state.guildStorageNextAt || 0)) return false;
    if (rtx && (rtx.stage === 'pullStorage' || rtx.stage === 'collectPackage')) {
      const shKey = params.get('sh') || (()=>{try {return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh')||'';} catch {return '';}})();
      const norm = s => String(s || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es');
      if (rtx.stage === 'pullStorage') {
        if (mod !== 'forge' || sub !== 'storage') {
          if (now - (state.lastNavigationAt || 0) < 1200) return true;
          if (shKey) { state.lastNavigationAt = now; state.message = 'Baúl alianza: abriendo depósito de recursos para extraer material.'; save(); location.assign('/game/index.php?mod=forge&submod=storage&sh=' + encodeURIComponent(shKey)); return true; }
          return false;
        }
        const typeSel = document.querySelector('#remove-resource-type');
        const qualSel = document.querySelector('#remove-resource-quality');
        const amtIn = document.querySelector('#remove-resource-amount');
        const deliverBtn = document.querySelector('#remove-deliver');
        let stock = null;
        try { stock = JSON.parse(amtIn?.getAttribute('data-max') || ''); } catch {}
        if (!typeSel || !qualSel || !amtIn || !deliverBtn || !stock) {
          if (rtx.cmdId) state.pendingGuildAck = { id: rtx.cmdId, ok: false, detail: 'Depósito de recursos no legible.' };
          delete state.guildTransferTx; save(); return false;
        }
        const wantedName = rtx.spec?.name ? norm(rtx.spec.name) : '';
        const wantedTypeId = /^18-(\d+)$/.exec(String(rtx.spec?.basis || ''))?.[1] || '';
        const wantedQual = rtx.spec?.quality != null ? String(rtx.spec.quality) : null;
        const qualOrder = wantedQual ? [wantedQual] : ['-1', '0', '1', '2', '3', '4'];
        let chosen = null;
        for (const opt of [...typeSel.options]) {
          if (wantedTypeId && String(opt.value) !== wantedTypeId) continue;
          if (wantedName && norm(opt.textContent) !== wantedName) continue;
          const tStock = stock[opt.value];
          if (!tStock) continue;
          for (const q of qualOrder) {
            const avail = Number(tStock[q] || 0);
            if (avail > 0) { chosen = { type: opt.value, name: opt.textContent.trim(), quality: q, avail }; break; }
          }
          if (chosen) break;
        }
        if (!chosen) {
          if (rtx.cmdId) state.pendingGuildAck = { id: rtx.cmdId, ok: false, detail: 'Sin existencias del material solicitado en el depósito.' };
          delete state.guildTransferTx; save(); return false;
        }
        const pullQty = Math.min(chosen.avail, Math.max(1, Number(rtx.spec?.amount) || 1));
        typeSel.value = chosen.type;
        typeSel.dispatchEvent(new Event('change', { bubbles: true }));
        qualSel.value = chosen.quality;
        qualSel.dispatchEvent(new Event('change', { bubbles: true }));
        amtIn.value = String(pullQty);
        amtIn.dispatchEvent(new Event('input', { bubbles: true }));
        rtx.pulledMaterial = { basis: '18-' + chosen.type, name: chosen.name, quality: Number(chosen.quality), amount: pullQty };
        rtx.stage = 'collectPackage';
        rtx.pullAt = now;
        state.message = 'Baúl alianza: sacando ' + chosen.name + ' del depósito.';
        save();
        deliverBtn.click();
        return true;
      }
      if (rtx.stage === 'collectPackage') {
        if (now - (rtx.pullAt || 0) < 1200) return true;
        if (mod !== 'packages') {
          if (now - (state.lastNavigationAt || 0) < 1200) return true;
          if (smeltNav('#menue_packages', 'packages', null, 'Abriendo paquetes para recoger material extraído.')) return true;
          if (shKey) { state.lastNavigationAt = now; save(); location.assign('/game/index.php?mod=packages&sh=' + encodeURIComponent(shKey)); return true; }
          return false;
        }
        const inv = document.querySelector('#inv');
        const box = document.querySelector('#packages');
        const bag = [...document.querySelectorAll('#inventory_nav a[data-bag-number]')].find(a => visible(a) && a.getAttribute('data-available') === 'true' && a.classList.contains('current'))
          || document.querySelector('#inventory_nav a[data-bag-number="512"]');
        if (!inv || !box || !visible(bag)) return false;
        if (!bag.classList.contains('current')) { bag.click(); return true; }
        const pulled = rtx.pulledMaterial || {};
        const pulledSpec = {
          basis: pulled.basis || (/^18-\d+$/.test(rtx.spec?.basis || '') ? rtx.spec.basis : null),
          basisPrefix: pulled.basis || /^18-\d+$/.test(rtx.spec?.basis || '') ? null : '18-',
          name: pulled.name || rtx.spec?.name || null,
          quality: Number.isInteger(pulled.quality) ? pulled.quality : (rtx.spec?.quality ?? null),
          amount: Number.isInteger(pulled.amount) ? pulled.amount : (rtx.spec?.amount ?? null),
        };
        const invMatch = [...inv.querySelectorAll('.ui-draggable')].find(el => guildItemMatches(el, pulledSpec));
        if (invMatch) {
          rtx.stage = 'deposit';
          rtx.spec = {
            hash: invMatch.getAttribute('data-hash') || null,
            basis: invMatch.getAttribute('data-basis') || pulledSpec.basis || null,
            name: pulled.name || rtx.spec?.name || null,
            quality: guildItemQuality(invMatch) ?? pulledSpec.quality,
            amount: (/^\d+$/.test(invMatch.getAttribute('data-amount') || '') ? Number(invMatch.getAttribute('data-amount')) : pulledSpec.amount) || 1,
          };
          state.message = 'Baúl alianza: material recogido; yendo al baúl de la alianza.';
          save();
          return true;
        }
        const pkgEl = [...box.querySelectorAll('.packageItem .ui-draggable')].find(el => guildItemMatches(el, pulledSpec));
        if (!pkgEl) {
          if (now - (rtx.pkgRetryAt || 0) < 4000) return true;
          if (rtx.pkgTried) {
            if (rtx.cmdId) state.pendingGuildAck = { id: rtx.cmdId, ok: false, detail: 'Material extraído no encontrado en paquetes.' };
            delete state.guildTransferTx; save(); return false;
          }
          rtx.pkgTried = true; rtx.pkgRetryAt = now; save();
          const pf = document.querySelector('#pf'), sel = pf?.querySelector('select[name="f"]'), subBtn = pf?.querySelector('[type="submit"]');
          if (pf && sel && visible(subBtn) && [...sel.options].some(o => o.value === '18')) {
            sel.value = '18'; subBtn.click(); return true;
          }
          return true;
        }
        const w = Number(pkgEl.getAttribute('data-measurement-x')) || 1, h = Number(pkgEl.getAttribute('data-measurement-y')) || 1;
        const free = gridFreeRect(inv, w, h);
        if (!free) {
          if (rtx.cmdId) state.pendingGuildAck = { id: rtx.cmdId, ok: false, detail: 'Sin espacio en el inventario para recoger el material.' };
          delete state.guildTransferTx; save(); return false;
        }
        rtx.pkgRetryAt = now;
        save();
        if (pkgEl.hasAttribute('data-gca-flag_double-click-event')) {
          pkgEl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
        } else {
          dragFood(pkgEl, { getBoundingClientRect: () => free });
        }
        return true;
      }
    }
    if (mod !== 'guildStorage') {
      if (now - (state.lastNavigationAt || 0) < 1200) return true;
      const shKey = params.get('sh') || (()=>{try {return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh')||'';} catch {return '';}})();
      if (shKey) {
        state.lastNavigationAt = now;
        state.message = 'Abriendo baúl de la alianza.';
        save();
        location.assign('/game/index.php?mod=guildStorage&sh=' + encodeURIComponent(shKey));
        return true;
      }
      return false;
    }
    const shop = document.querySelector('#shop[data-container-number="352"]');
    const inv = document.querySelector('#inv');
    if (!shop || !inv) return false;
    const shopTabs = [...document.querySelectorAll('#shop_nav .shopTab')].filter(a => /^[ⅠⅡⅢⅣⅤⅥⅦⅧ]$/.test(a.textContent.trim()));
    const currentShopTabIdx = shopTabs.findIndex(a => a.classList.contains('active') || a.classList.contains('current'));
    if (rtx && currentShopTabIdx < 0) { rtx.blocked = true; state.message = 'Baúl alianza: pestaña activa sin confirmar.'; save(); return false; }
    const currentShopTab = currentShopTabIdx + 1;
    const bagOrder = { '512': 0, '513': 1, '514': 2, '515': 3 };
    const availBags = [...document.querySelectorAll('#inventory_nav a[data-bag-number]')]
      .filter(a => visible(a) && /^51[2-5]$/.test(a.getAttribute('data-bag-number') || '') && a.getAttribute('data-available') === 'true')
      .sort((a, b) => (bagOrder[a.getAttribute('data-bag-number')] ?? 99) - (bagOrder[b.getAttribute('data-bag-number')] ?? 99));
    const currentBag = availBags.find(a => a.classList.contains('current'));
    const mode = rtx ? (rtx.stage === 'deposit' ? 'deposit' : rtx.mode) : (gsCfg.role === 'main' ? 'withdraw' : 'deposit');
    const spec = rtx ? (rtx.spec || { basis: rtx.basis, hash: rtx.hash, name: rtx.name }) : { basisPrefix: '18-' };
    if (rtx?.hintTab && currentShopTab !== rtx.hintTab) {
      const desiredTab = shopTabs[rtx.hintTab - 1];
      if (!desiredTab) { state.message = 'Baúl alianza: pestaña solicitada no disponible.'; rtx.blocked = true; save(); return false; }
      desiredTab.click(); return true;
    }
    const finishRtx = (ok, detail, data = null) => {
      if (rtx?.cmdId) state.pendingGuildAck = { id: rtx.cmdId, ok, detail, data };
      delete state.guildTransferTx;
      delete state.gsTriedBags;
      save();
      return false;
    };
    if (rtx && rtx.awaitMove) {
      const m = rtx.awaitMove;
      const destackBtn = document.querySelector('#linkdestackConfirm');
      if (destackBtn && typeof visible === 'function' && visible(destackBtn)) { destackBtn.click(); return true; }
      const invMatches = [...inv.querySelectorAll('.ui-draggable')].filter(el => guildItemMatches(el, m.match));
      const shopMatches = [...shop.querySelectorAll('.ui-draggable')].filter(el => guildItemMatches(el, m.match));
      const atOrigShop = m.from === 'shop' && m.fromX && m.fromY && shopMatches.some(el => Number(el.getAttribute('data-position-x')) === m.fromX && Number(el.getAttribute('data-position-y')) === m.fromY);
      const atOrigInv = m.from === 'inv' && m.fromX && m.fromY && invMatches.some(el => Number(el.getAttribute('data-position-x')) === m.fromX && Number(el.getAttribute('data-position-y')) === m.fromY);
      const invDone = m.from === 'inv' && (Number.isInteger(m.prevCount) ? invMatches.length < m.prevCount : !atOrigInv && invMatches.length === 0);
      const shopDone = m.from === 'shop' && (Number.isInteger(m.prevCount) ? shopMatches.length < m.prevCount : !atOrigShop && shopMatches.length === 0);
      const destinationConfirmed = m.from === 'inv' ? shopMatches.length === 1 : invMatches.length === 1;
      if ((invDone || shopDone) && destinationConfirmed) {
        if (now - m.at < 1500) return true;
        if (rtx.mode === 'relay' && rtx.stage !== 'deposit') {
          rtx.stage = 'deposit';
          rtx.spec = { ...m.match };
          delete rtx.awaitMove;
          delete rtx.triedShopTabs;
          state.message = 'Puente Main: objeto recogido; redepositando al baúl de alianza.';
          save();
          return true;
        }
        let ackData = m.targetLoc || m.match;
        if (m.from === 'inv') {
          const placed = [...shop.querySelectorAll('.ui-draggable')].find(el =>
            (m.targetLoc && Number(el.getAttribute('data-position-x')) === m.targetLoc.x && Number(el.getAttribute('data-position-y')) === m.targetLoc.y) ||
            guildItemMatches(el, m.match)
          );
          if (placed) {
            const placedInShop = placed.getAttribute('data-container-number') === '352';
            ackData = {
              tab: currentShopTab,
              x: (placedInShop && Number(placed.getAttribute('data-position-x'))) || m.targetLoc?.x || 1,
              y: (placedInShop && Number(placed.getAttribute('data-position-y'))) || m.targetLoc?.y || 1,
              hash: rtx.mode === 'relay' ? null : (placed.getAttribute('data-hash') || m.match.hash || null),
              basis: placed.getAttribute('data-basis') || m.match.basis || null,
              name: m.match.name || null,
            };
          }
        } else if (rtx.mode === 'withdraw' && /^18-\d+$/.test(String(m.match.basis || '')) && gsCfg.storeInForge !== false) {
          state.storeMaterialsTx = { fromInventory: true, fromPackages: false, stage: 'navigate', at: now };
        }
        state.message = 'Baúl alianza: transferencia completada.';
        finishRtx(true, state.message, ackData);
        return false;
      }
      if (now - m.at < 15000) return true;
      state.guildStorageNextAt = now + 60000;
      state.message = 'Baúl alianza: movimiento sin confirmar; no se repetirá.';
      rtx.blocked = true; save();
      return false;
    }
    if (mode === 'deposit') {
      const candidates = [...inv.querySelectorAll('.ui-draggable')].filter(el => visible(el) && guildItemMatches(el, spec));
      if (rtx && candidates.length > 1) return finishRtx(false, 'Baúl alianza: objetos coincidentes ambiguos.');
      const found = candidates[0];
      if (!found) {
        const tried = Array.isArray(state.gsTriedBags) ? state.gsTriedBags : [];
        const curNum = currentBag?.getAttribute('data-bag-number');
        const nextTried = curNum && !tried.includes(curNum) ? [...tried, curNum] : tried;
        const nextBag = availBags.find(a => !nextTried.includes(a.getAttribute('data-bag-number')));
        if (nextBag) { state.gsTriedBags = nextTried; save(); nextBag.click(); return true; }
        delete state.gsTriedBags;
        if (rtx) {
          if ((rtx.spec?.basisPrefix === '18-' || /^18-\d+$/.test(rtx.spec?.basis || '')) && !rtx.pulledFromStorage) {
            rtx.pulledFromStorage = true;
            rtx.stage = 'pullStorage';
            save();
            return true;
          }
          return finishRtx(false, 'Baúl alianza: objeto a depositar no encontrado en inventario.');
        }
        state.guildStorageNextAt = now + 180000;
        state.message = 'Baúl alianza: sin materiales (18-*) en inventario.';
        save();
        return false;
      }
      delete state.gsTriedBags;
      const w = Number(found.getAttribute('data-measurement-x')) || 1, h = Number(found.getAttribute('data-measurement-y')) || 1;
      const free = gridFreeRect(shop, w, h);
      if (!free) {
        const triedTabs = rtx?.triedShopTabs || [];
        const nextTab = !rtx?.hintTab && shopTabs.find((t, idx) => idx !== currentShopTabIdx && !triedTabs.includes(idx + 1));
        if (nextTab) {
          if (rtx) { rtx.triedShopTabs = [...triedTabs, currentShopTab]; save(); }
          nextTab.click();
          return true;
        }
        if (rtx) return finishRtx(false, 'Baúl alianza: sin espacio en el baúl.');
        state.guildStorageNextAt = now + 180000;
        state.message = 'Baúl alianza: sin espacio para depositar.';
        save();
        return false;
      }
      const match = { hash: found.getAttribute('data-hash') || null, basis: found.getAttribute('data-basis') || null, name: spec.name || null, quality: spec.quality, amount: spec.amount };
      const prevInvCount = [...inv.querySelectorAll('.ui-draggable')].filter(el => guildItemMatches(el, match)).length;
      if (rtx) {
        rtx.awaitMove = { from: 'inv', match, prevCount: prevInvCount, fromX: Number(found.getAttribute('data-position-x')) || null, fromY: Number(found.getAttribute('data-position-y')) || null, targetLoc: { tab: currentShopTab, x: free.cellX, y: free.cellY, ...match }, at: now };
        save();
      }
      state.message = 'Baúl alianza: depositando ' + (match.basis || 'objeto') + '.';
      save();
      const moveStackEl = document.querySelector('#moveStack');
      if (((Number(found.getAttribute('data-amount')) || spec.amount || 1) > 1) && moveStackEl && !moveStackEl.checked) moveStackEl.click();
      if (!dragFood(found, { getBoundingClientRect: () => free })) {
        state.guildStorageNextAt = now + 60000;
        if (rtx) { rtx.blocked = true; state.message = 'Baúl alianza: arrastre incierto; pendiente de reconciliación.'; save(); return false; }
        save();
        return false;
      }
      return true;
    }
    if (mode === 'withdraw' || mode === 'relay') {
      if (rtx?.hintTab && currentShopTab !== rtx.hintTab && !rtx.hintTabTried && shopTabs[rtx.hintTab - 1]) {
        rtx.hintTabTried = true;
        save();
        shopTabs[rtx.hintTab - 1].click();
        return true;
      }
      const hinted = (rtx?.hintX && rtx?.hintY)
        ? [...shop.querySelectorAll('.ui-draggable')].find(el => visible(el) && Number(el.getAttribute('data-position-x')) === rtx.hintX && Number(el.getAttribute('data-position-y')) === rtx.hintY && guildItemMatches(el, spec))
        : null;
      const candidates = [...shop.querySelectorAll('.ui-draggable')].filter(el => visible(el) && guildItemMatches(el, spec));
      if (rtx && !hinted && candidates.length > 1) return finishRtx(false, 'Baúl alianza: objetos coincidentes ambiguos.');
      const found = hinted || candidates[0];
      if (!found) {
        const triedTabs = rtx?.triedShopTabs || [];
        const nextTab = !rtx?.hintTab && shopTabs.find((t, idx) => idx !== currentShopTabIdx && !triedTabs.includes(idx + 1));
        if (rtx && nextTab) {
          rtx.triedShopTabs = [...triedTabs, currentShopTab];
          save();
          nextTab.click();
          return true;
        }
        if (rtx) return finishRtx(false, 'Baúl alianza: objeto no encontrado (otro jugador pudo retirarlo).');
        if (gsCfg.role === 'main' && gsCfg.storeInForge !== false && [...inv.querySelectorAll('.ui-draggable')].some(el => String(el.getAttribute('data-basis') || '').startsWith('18-'))) {
          state.mainStoreInvPending = true;
          save();
          return true;
        }
        state.guildStorageNextAt = now + 180000;
        state.message = 'Baúl alianza: sin materiales (18-*) disponibles.';
        save();
        return false;
      }
      const bag = (currentBag && !(state.gsTriedBags || []).includes(currentBag.getAttribute('data-bag-number')) && currentBag.getAttribute('data-bag-number') === '512')
        ? currentBag
        : availBags.find(a => !(state.gsTriedBags || []).includes(a.getAttribute('data-bag-number')));
      if (!bag) {
        delete state.gsTriedBags;
        if (rtx) return finishRtx(false, 'Baúl alianza: inventario lleno.');
        if (gsCfg.role === 'main' && gsCfg.storeInForge !== false) { state.mainStoreInvPending = true; save(); return true; }
        state.guildStorageNextAt = now + 180000;
        save();
        return false;
      }
      if (!bag.classList.contains('current')) { bag.click(); return true; }
      const w = Number(found.getAttribute('data-measurement-x')) || 1, h = Number(found.getAttribute('data-measurement-y')) || 1;
      const free = gridFreeRect(inv, w, h);
      if (!free) {
        state.gsTriedBags = [...(state.gsTriedBags || []), bag.getAttribute('data-bag-number')];
        const nextBag = availBags.find(a => !state.gsTriedBags.includes(a.getAttribute('data-bag-number')));
        if (nextBag) { save(); nextBag.click(); return true; }
        delete state.gsTriedBags;
        if (rtx) return finishRtx(false, 'Baúl alianza: inventario lleno.');
        if (gsCfg.role === 'main' && gsCfg.storeInForge !== false) { state.mainStoreInvPending = true; save(); return true; }
        state.guildStorageNextAt = now + 180000;
        save();
        return false;
      }
      delete state.gsTriedBags;
      const match = { hash: found.getAttribute('data-hash') || null, basis: found.getAttribute('data-basis') || null, name: spec.name || null, quality: spec.quality, amount: spec.amount };
      const prevShopCount = [...shop.querySelectorAll('.ui-draggable')].filter(el => guildItemMatches(el, match)).length;
      if (rtx) { rtx.awaitMove = { from: 'shop', match, prevCount: prevShopCount, fromX: Number(found.getAttribute('data-position-x')) || null, fromY: Number(found.getAttribute('data-position-y')) || null, at: now }; save(); }
      else if (gsCfg.role === 'main' && gsCfg.storeInForge !== false) { state.mainStoreInvPending = true; }
      state.message = 'Baúl alianza: recogiendo ' + (match.basis || 'objeto') + '.';
      save();
      const moveStackEl = document.querySelector('#moveStack');
      if (((Number(found.getAttribute('data-amount')) || spec.amount || 1) > 1) && moveStackEl && !moveStackEl.checked) moveStackEl.click();
      if (!dragFood(found, { getBoundingClientRect: () => free })) {
        state.guildStorageNextAt = now + 60000;
        if (rtx) { rtx.blocked = true; state.message = 'Baúl alianza: recogida incierta; pendiente de reconciliación.'; save(); return false; }
        save();
        return false;
      }
      return true;
    }
    return false;
  }
  function safeGuildStorageTick() {
    try { return guildStorageModuleTick(); }
    catch {
      if (state.guildTransferTx?.awaitMove || state.guildTransferTx?.stage === 'collectPackage') {
        state.guildTransferTx.blocked = true;
        state.message = 'Baúl alianza: error durante acción pendiente; requiere reconciliación.';
        save(); return false;
      }
      delete state.guildTransferTx;
      state.guildStorageNextAt = Date.now() + 180000;
      state.message = 'Baúl alianza: ciclo aplazado por error de lectura.';
      save();
      return false;
    }
  }
  function storeMaterialsTick() {
    const tx = state.storeMaterialsTx;
    if (!tx || !ownerActive || !state.running || captcha() || !verified() || tx.blocked) return false;
    const now = Date.now();
    const fireChange = el => {
      if (el && typeof Event === 'function' && typeof el.dispatchEvent === 'function') el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const finishStore = (ok, message, data = {}) => {
      if (ok && tx.fromPackages) delete state.forgeStorePackagesPending;
      if (tx.cmdId && typeof ackCommand === 'function') ackCommand(tx.cmdId, { ok, detail: message, data });
      delete state.storeMaterialsTx;
      save();
      return false;
    };
    if (tx.stage !== 'awaitStore' && Number.isSafeInteger(tx.at) && now - tx.at >= 90000) {
      return finishStore(false, 'Horreum: tiempo de espera agotado antes de guardar.');
    }
    const onStorage = mod === 'forge' && sub === 'storage';
    if (!onStorage) {
      if (tx.stage === 'awaitStore') {
        tx.blocked = true;
        state.message = 'Horreum: guardado sin confirmar fuera del depósito.';
        save();
        return false;
      }
      if (now - (state.lastNavigationAt || 0) < 1200) return true;
      if (smeltNav('#mainnav a[href*="mod=forge"][href*="submod=storage"],#mainmenu a[href*="mod=forge"][href*="submod=storage"]', 'forge', 'storage', 'Abriendo depósito de recursos para guardar materiales.')) return true;
      const shKey = params.get('sh') || (() => { try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href || '', location.href).searchParams.get('sh') || ''; } catch { return ''; } })();
      if (shKey) { state.lastNavigationAt = now; state.message = 'Abriendo depósito de recursos para guardar materiales.'; save(); location.assign('/game/index.php?mod=forge&submod=storage&sh=' + encodeURIComponent(shKey)); return true; }
      return finishStore(false, 'Horreum: no se pudo navegar al depósito de recursos.');
    }
    const fromInv = document.querySelector('#from-inventory');
    const fromPkg = document.querySelector('#from-packages');
    const storeBtn = document.querySelector('#store');
    if (tx.stage === 'awaitStore') {
      if (!tx.reloaded && Number.isSafeInteger(tx.actionAt) && now - tx.actionAt >= 1800) {
        tx.reloaded = true;
        save();
        location.reload();
        return true;
      }
      if (tx.reloaded && !storeBtn?.disabled) {
        return finishStore(true, 'Horreum: materiales guardados.', { fromInventory: tx.fromInventory !== false, fromPackages: tx.fromPackages === true });
      }
      if (tx.reloaded && storeBtn?.disabled) {
        return finishStore(true, 'Horreum: materiales guardados y depósito actualizado.', { fromInventory: tx.fromInventory !== false, fromPackages: tx.fromPackages === true });
      }
      if (Number.isSafeInteger(tx.actionAt) && now - tx.actionAt >= 20000) {
        tx.blocked = true;
        state.message = 'Horreum: guardado sin confirmar; no se repetirá.';
        save();
        return false;
      }
      return true;
    }
    if (!fromInv || !storeBtn) return finishStore(false, 'Horreum: controles de almacenamiento no disponibles.');
    const wantInv = tx.fromInventory !== false;
    const wantPkg = tx.fromPackages === true;
    if (fromInv.checked !== wantInv) {
      state.message = 'Horreum: seleccionando inventario.';
      save();
      if (fromInv.disabled) return finishStore(false, 'Horreum: casilla de inventario deshabilitada.');
      fromInv.click();
      fireChange(fromInv);
      return true;
    }
    if (fromPkg && fromPkg.checked !== wantPkg) {
      state.message = 'Horreum: ajustando paquetes.';
      save();
      if (fromPkg.disabled) return finishStore(false, 'Horreum: casilla de paquetes deshabilitada.');
      fromPkg.click();
      fireChange(fromPkg);
      return true;
    }
    if (storeBtn.disabled && (wantInv || wantPkg)) {
      tx.syncTries = (tx.syncTries || 0) + 1;
      fireChange(fromInv);
      if (fromPkg) fireChange(fromPkg);
      if (storeBtn.disabled && tx.syncTries < 3) {
        save();
        return true;
      }
      if (storeBtn.disabled) return finishStore(true, 'Horreum: sin materiales pendientes para guardar.');
    }
    if (storeBtn.disabled) return finishStore(true, 'Horreum: sin materiales pendientes para guardar.');
    tx.stage = 'awaitStore';
    tx.actionAt = now;
    tx.reloaded = false;
    state.message = 'Horreum: almacenando materiales.';
    save();
    storeBtn.click();
    return true;
  }
  function safeStoreMaterialsTick() {
    try { return storeMaterialsTick(); }
    catch {
      if (state.storeMaterialsTx?.stage === 'awaitStore') {
        state.storeMaterialsTx.blocked = true;
        state.message = 'Horreum: error tras pulsar guardar; requiere revisión.';
        save();
        return false;
      }
      delete state.storeMaterialsTx;
      save();
      return false;
    }
  }
  function goldItem(el, allowMercenary=false) {
    if (!el) return null;
    let rows; try { rows=JSON.parse(el.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    if (!Array.isArray(rows)) return null;
    const texts=rows.flat(Infinity).filter(x=>typeof x==='string');
    const binding=texts.find(x=>/^Vinculado al alma de:/i.test(x));
    const name=Array.isArray(rows[0]) && typeof rows[0][0]==='string' ? rows[0][0].trim() : '';
    const owner=binding?.replace(/^Vinculado al alma de:\s*/i,'').trim() || null;
    const soul=el.getAttribute('data-soulbound-to'), basis=el.getAttribute('data-basis');
    if (!name || !/^\d+-\d+$/.test(basis||'') || (binding ? !owner || !/^\d+$/.test(soul||'') : !!soul)) return null;
    const width=Number(el.getAttribute('data-measurement-x')), height=Number(el.getAttribute('data-measurement-y'));
    const level=el.getAttribute('data-level');
    if (!/^\d+$/.test(level || '') || !Number.isSafeInteger(Number(level)) || Number(level)<1 || !Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 || width>8 || height>8) return null;
    // Los bienes de forja no se manipulan como paquetes de oro.
    if ((/^(?:1[2-8])-/.test(basis) && !(allowMercenary && /^15-/.test(basis))) || /material de forja|bien(?:es)? de forja/i.test(name)) return null;
    const usable=/^7-\d+$/.test(basis) || (/^21-\d+$/.test(basis) && el.getAttribute('data-content-type')==='64');
    return {name,owner,soul:soul || null,basis,level:Number(level),usable,width,height};
  }
  function goldSame(a,b) { return !!a && !!b && ['name','owner','soul','basis'].every(k=>a[k]===b[k]) && (b.level==null || a.level===b.level) && (b.width==null || (a.width===b.width && a.height===b.height)); }
  // Solo alimentos identificables y sin vinculación ni reserva explícita.
  // El candidato se vuelve a validar inmediatamente antes de anunciarlo.
  function foodSaleCandidate(el) {
    if (!el || el.getAttribute('data-content-type')!=='64' || !/^7-\d+$/.test(el.getAttribute('data-basis')||'')) return null;
    if (el.getAttribute('data-soulbound-to') || el.getAttribute('data-reserved')==='true') return null;
    const hash=el.getAttribute('data-hash');
    if (!validItemHash(hash)) return null;
    let rows; try { rows=JSON.parse(el.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    if (!Array.isArray(rows) || !Array.isArray(rows[0]) || typeof rows[0][0]!=='string') return null;
    const name=rows[0][0].trim(), texts=rows.flat(Infinity).filter(x=>typeof x==='string');
    if (!name || texts.some(t=>/vinculado al alma|pergamino|receta|herramienta|material(?:es)? de forja|tintura|poci[oó]n(?:es)? de percepci[oó]n/i.test(t))) return null;
    if (!texts.some(t=>/^En uso:\s*Cura\s+[\d.\s\u00a0]+\s+punto\(s\) de vida$/i.test(t.trim()))) return null;
    return {hash,name,basis:el.getAttribute('data-basis')};
  }
  function foodSaleCapacity(limit, own) {
    if (!Number.isSafeInteger(limit) || limit<1 || limit>100 || !Number.isSafeInteger(own) || own<0) return null;
    return Math.max(0,limit-own);
  }
  // La venta conserva una referencia antes de enviar el formulario. Nunca
  // vuelve a enviar una operación cuya aceptación sea desconocida.
  function safeFoodSaleTick() {
    try {return foodSaleTick();} catch (error) {
      const tx=state.foodSaleTx;
      if (tx && ['drop','verify'].includes(tx.stage)) {tx.blocked=true;tx.retryAt=Date.now()+120000;}
      else {state.foodSaleTx=null;state.foodSaleNextAt=Date.now()+120000;}
      state.message='Venta de alimentos aplazada por '+(/^[A-Za-z]+Error$/.test(error?.name||'')?error.name:'error')+'.';log(state.message,'warn');save();return false;
    }
  }
  function foodSaleTick() {
    const now=Date.now(); let tx=state.foodSaleTx;
    const defer=(message,uncertain=false)=>{
      state.message='Venta de alimentos: '+message;
      log(state.message,'warn');
      if (uncertain && tx) {tx.blocked=true;tx.retryAt=now+120000;}
      else {state.foodSaleTx=null;state.foodSaleNextAt=now+120000;}
      save(); return false;
    };
    if (tx?.blocked) {
      if (now<(tx.retryAt||0)) return false;
      tx.blocked=false;tx.at=now;delete tx.scan;save();
    }
    if (!tx) {
      if (!BUILD_CONFIG.modules.foodSale || now<(state.foodSaleNextAt||0)) return false;
      if (mod!=='packages') {
        if (now-(state.lastNavigationAt||0)<1200) return true;
        if (!goldNav('#menue_packages','packages','Buscando alimentos para vender.')) return defer('ruta a paquetes no verificable.');
        return true;
      }
      const bag=goldBag(false);
      if (!bag) {
        state.foodSaleBagWaitAt ||= now;save();
        if (now-state.foodSaleBagWaitAt<15000) return true;
        delete state.foodSaleBagWaitAt;return defer('baúl I no verificable.');
      }
      if(state.foodSaleBagWaitAt){delete state.foodSaleBagWaitAt;save();}
      const candidates=bag.items.map(el=>({el,item:foodSaleCandidate(el)})).filter(x=>x.item && visible(x.el));
      const chosen=candidates.find(x=>candidates.filter(y=>y.item.hash===x.item.hash).length===1 && !(state.foodSaleUnknown||[]).includes(x.item.hash));
      if (!chosen) {
        if (now<(state.packageCollectAt||0)) return defer('sin alimentos disponibles; revisaré más tarde.');
        state.foodSaleCollect=true;state.packageCollectTrip=true; state.packageCollectAt=now+300000; delete state.packageScan; save();
        return packageFoodTick();
      }
      tx=state.foodSaleTx={stage:'baseline',item:chosen.item,price:500,at:now,startedAt:now};save();
    }
    if (mod!=='guildMarket') {
      if (now-(state.lastNavigationAt||0)<1200) return true;
      if (!goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Preparando venta de alimento.')) return defer('ruta al mercado no verificable.',tx.stage==='verify');
      return true;
    }
    if (tx.stage==='baseline' || tx.stage==='verify') {
      // El servidor puede tardar en actualizar el mercado después del envío.
      if (tx.stage==='verify' && now-tx.at<10000) return true;
      if (now-goldPageOpenedAt<5000) return true;
      const info=goldOfferPage(), table=document.querySelector('#market_item_table');
      if (!info || !table) return defer('paginación del mercado no verificable.',tx.stage==='verify');
      const scan=tx.scan ||= {phase:tx.stage,pages:[],total:info.total,own:0,matching:0,fingerprints:{}};
      if (scan.phase!==tx.stage || scan.total!==info.total) return defer('el mercado cambió durante el recuento.',tx.stage==='verify');
      const expected=scan.pages.length ? scan.pages[scan.pages.length-1]+1 : 1;
      if (info.page!==expected) {
        if (!goldOfferGo(expected)) return defer('página del mercado no verificable.',tx.stage==='verify');
        return true;
      }
      const rows=[...table.querySelectorAll('tr')].slice(1);
      const fingerprint=rows.map(row=>{const c=row.cells||[];return [c[1]?.textContent.trim(),c[2]?.textContent.trim(),c[0]?.querySelector('[data-basis]')?.getAttribute('data-hash')||''].join('|');}).join('\n');
      if (fingerprint && Object.values(scan.fingerprints).includes(fingerprint)) return defer('página de mercado repetida.',tx.stage==='verify');
      if (fingerprint) scan.fingerprints[info.page]=fingerprint;
      for (const row of rows) {
        const c=row.cells||[], seller=String(c[1]?.textContent||'').trim().normalize('NFKC').toLocaleLowerCase('es');
        if (seller!==accountName.normalize('NFKC').trim().toLocaleLowerCase('es')) continue;
        scan.own++;
        const el=c[0]?.querySelector('[data-tooltip][data-basis]');let name='';
        try {name=JSON.parse(el?.getAttribute('data-tooltip'))?.[0]?.[0]?.[0]?.trim()||'';} catch {}
        if (name===tx.item.name && el?.getAttribute('data-basis')===tx.item.basis && parseGold(c[2]?.textContent)===tx.price) scan.matching++;
      }
      scan.pages.push(info.page);tx.at=now;save();
      if (info.page<info.total) {if(!goldOfferGo(info.page+1)) return defer('no se pudo abrir la página siguiente.',tx.stage==='verify');return true;}
      if (tx.stage==='verify') {
        const bag=goldBag(false);
        if (scan.matching>tx.before && bag && !bag.items.some(el=>el.getAttribute('data-hash')===tx.item.hash)) {state.foodSaleTx=null;state.foodSaleNextAt=now+5000;state.message='Alimento anunciado: '+tx.item.name+'.';log(state.message,'success');save();return false;}
        return defer('anuncio sin confirmar; no repetiré la venta.',true);
      }
      if (foodSaleCapacity(BUILD_CONFIG.foodSaleLimit,scan.own)===0) return defer('límite de anuncios alcanzado.');
      tx.before=scan.matching;tx.stage='prepare';delete tx.scan;tx.at=now;save();
    }
    if (tx.stage==='prepare') {
      const bag=goldBag(false), target=document.querySelector('#market_sell .ui-droppable');
      if (!bag || !visible(target) || target.querySelector('[data-basis]')) return defer('baúl o casilla de venta no verificables.');
      const matches=bag.items.filter(el=>foodSaleCandidate(el)?.hash===tx.item.hash);
      if (matches.length!==1 || foodSaleCandidate(matches[0])?.name!==tx.item.name) return defer('alimento no identificable de forma única.');
      tx.stage='drop';tx.at=now;save();
      if (!dragFood(matches[0],target)) return defer('no se pudo confirmar la colocación del alimento.',true);
      return true;
    }
    if (tx.stage==='drop') {
      const target=document.querySelector('#market_sell .ui-droppable'),clone=target?.querySelector('[data-tooltip][data-basis]'), form=document.querySelector('#sellForm');
      let name='';try {name=JSON.parse(clone?.getAttribute('data-tooltip'))?.[0]?.[0]?.[0]?.trim()||'';} catch {}
      if (!clone || name!==tx.item.name || clone.getAttribute('data-basis')!==tx.item.basis || !form?.querySelector('input[name="sellid"]')?.value) {
        if(now-tx.at>20000) return defer('alimento colocado sin confirmar.',true);return true;
      }
      const price=document.querySelector('#preis'),duration=document.querySelector('#dauer'),fee=document.querySelector('#marktgebuehren'),submit=form.querySelector('input[name="anbieten"]');let url;
      try {url=new URL(form.getAttribute('action'),location.href);} catch {return defer('formulario no verificable.',true);}
      if (!price || !duration || !fee || !visible(submit) || submit.disabled || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || String(form.method).toLowerCase()!=='post' || /rub[ií]|diamant|premium/i.test(submit.outerHTML)) return defer('formulario no verificable.',true);
      duration.value='3';price.value=String(tx.price);fee.textContent='';
      for(const [el,type] of [[duration,'change'],[price,'keyup']]) {const event=document.createEvent('Event');event.initEvent(type,true,false);el.dispatchEvent(event);}
      const cost=parseGold(fee.textContent),balance=goldBalance();
      if (duration.value!=='3' || !/^24\s*h/i.test(duration.selectedOptions?.[0]?.textContent||'') || price.value!==String(tx.price) || !Number.isSafeInteger(cost) || cost<=0 || !Number.isSafeInteger(balance) || balance<cost) return defer('tarifa o saldo no verificables.',true);
      tx.stage='verify';tx.at=now;tx.fee=cost;delete tx.scan;save();submit.click();return true;
    }
    return defer('etapa desconocida.',true);
  }
  function goldBalance() { return parseGold(document.querySelector('#sstat_gold_val')?.textContent); }
  function goldBag(requireFree=true) {
    const inv=document.querySelector('#inv'), bag=document.querySelector('#inventory_nav a');
    if (!inv || !visible(bag)) return null;
    if (bag.getAttribute('data-available')==='false' || (bag.getAttribute('data-bag-number') && bag.getAttribute('data-bag-number')!=='512')) return null;
    if (!bag.classList.contains('current')) { state.goldBagSwitchAt=Date.now(); state.message='Seleccionando baúl I para el oro.'; save(); bag.click(); return null; }
    if (state.goldBagSwitchAt && Date.now()-state.goldBagSwitchAt<5000) return null;
    if (state.goldBagSwitchAt) { delete state.goldBagSwitchAt; save(); }
    const items=[...inv.querySelectorAll('.ui-draggable')];
    if (items.some(x=>!validItemHash(x.getAttribute('data-hash')))) return null;
    if (items.some(x=>x.getAttribute('data-container-number') && x.getAttribute('data-container-number')!=='512')) return null;
    const snapshot={inv,items};
    return !requireFree || goldSpace(snapshot,{width:1,height:1}) ? snapshot : null;
  }
  // Las dimensiones lógicas se obtienen del layout; el rectángulo visual
  // solo convierte coordenadas, también con zoom o transformaciones CSS.
  function goldSpace(bag,item) {
    const width=item?.width ?? 1, height=item?.height ?? 1;
    if (!bag || !Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1) return false;
    const inv=bag.inv, box=inv.getBoundingClientRect();
    const cols=inv.offsetWidth/32, rows=inv.offsetHeight/32;
    if (!Number.isInteger(cols)||!Number.isInteger(rows)||cols<width||rows<height||cols>20||rows>20 || !Number.isFinite(box.width)||!Number.isFinite(box.height)||box.width<=0||box.height<=0) return false;
    const cellX=box.width/cols, cellY=box.height/rows, used=[];
    for (let row=0;row<rows;row++) { const cells=[]; for (let col=0;col<cols;col++) cells.push(false); used.push(cells); }
    for (const el of bag.items) {
      if (!visible(el)) return false;
      const w=Number(el.getAttribute('data-measurement-x')),h=Number(el.getAttribute('data-measurement-y')),rect=el.getBoundingClientRect();
      const dx=(rect.left-box.left)/cellX,dy=(rect.top-box.top)/cellY,x=Math.round(dx),y=Math.round(dy);
      if (!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx-x)>.1||Math.abs(dy-y)>.1||x<0||y<0||x+w>cols||y+h>rows) return false;
      for (let j=y;j<y+h;j++) for (let i=x;i<x+w;i++) { if (used[j][i]) return false; used[j][i]=true; }
    }
    for (let y=0;y<=rows-height;y++) for (let x=0;x<=cols-width;x++) {
      let free=true; for (let j=y;j<y+height;j++) for (let i=x;i<x+width;i++) if (used[j][i]) free=false;
      if (free) return true;
    }
    return false;
  }
  function goldFee(price) {
    const form=document.querySelector('#sellForm'), input=document.querySelector('#preis'), duration=document.querySelector('#dauer'), fee=document.querySelector('#marktgebuehren');
    if (!form || !input || !duration || !fee || !Number.isSafeInteger(price) || price<100000 || !/calcDues\(\)/.test(input.getAttribute('onkeyup')||'') || !/calcDues\(\)/.test(duration.getAttribute('onchange')||'')) return null;
    try {
      duration.value='3'; input.value=String(price); fee.textContent='';
      // MooTools puede sustituir window.Event; el método nativo del documento no depende de él.
      for (const [element,type] of [[duration,'change'],[input,'keyup']]) {
        const event=document.createEvent('Event'); event.initEvent(type,true,false); element.dispatchEvent(event);
      }
    } catch { return null; }
    const amount=parseGold(fee.textContent);
    const durationLabel=duration.selectedOptions?.[0]?.textContent?.trim() || '';
    return duration.value==='3' && /^24\s*h(?:oras?)?$/i.test(durationLabel) && input.value===String(price) && Number.isSafeInteger(amount) && amount>0 ? amount : null;
  }
  function goldNav(selector,expected,purpose) {
    const link=document.querySelector(selector); let url;
    try { url=new URL(link?.getAttribute('href'),location.href); } catch { return false; }
    if (!visible(link) || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!==expected) return false;
    return navigation(link,purpose);
  }
  function goldPause(message) {
    if (state.goldTx) { state.goldTx.blocked=true; state.goldTx.problem=message; state.goldTx.unresolvedSince ||= Date.now(); state.goldTx.retryAt=Date.now()+60000; }
    state.message='Oro: '+message+' Volveré a comprobarlo.'; log(state.message,'warn'); save();
  }
  function goldReview(message) {
    if (state.goldTx) { state.goldTx.blocked=true; state.goldTx.manualReview=true; state.goldTx.problem=message; state.goldTx.reviewAt=Date.now()+30000; }
    state.goldEnabled=false; state.message='Oro: '+message+' Continuaré automáticamente si no se puede verificar.'; log(state.message,'warn'); save();
  }
  function goldOffers(includeIneligible=false) {
    const rows=[...document.querySelectorAll('#market_item_table tr')];
    return rows.map(row=>{
      const cells=[...(row.cells||[])], seller=cells[1]?.textContent.trim(), price=parseGold(cells[2]?.textContent), item=goldItem(cells[0]?.querySelector('[data-tooltip][data-basis]'));
      const button=row.querySelector('input[name="buy"]'), form=button?.form;
      let url; try { url=new URL(form?.getAttribute('action'),location.href); } catch { return null; }
      if (!form || !seller || seller.normalize('NFKC').toLocaleLowerCase()===accountName.normalize('NFKC').toLocaleLowerCase() || (!includeIneligible ? !goldPriceAllowed(price) : !Number.isSafeInteger(price) || price<100000) || cells[4]?.textContent.trim()!=='1' || !item || (!includeIneligible && (item.level!==1 || item.usable)) || !visible(button) || button.disabled || button.value!=='Comprar') return null;
      const notice=form.getAttribute('data-confirm-message');
      if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || String(form.method).toLowerCase()!=='post' || (notice!==null && (notice!=='Este objeto está vinculado al alma' || !item.owner)) || /rub[ií]|diamant|premium/i.test(button.outerHTML+' '+row.textContent)) return null;
      return {seller,price,item,button,notice};
    }).filter(Boolean).sort((a,b)=>b.price-a.price);
  }
  function goldOwnCount(item,price) {
    return [...document.querySelectorAll('#market_item_table tr')].filter(row=>{
      const cells=[...(row.cells||[])];
      return cells[1]?.textContent.trim().normalize('NFKC').toLocaleLowerCase()===accountName.normalize('NFKC').toLocaleLowerCase() && parseGold(cells[2]?.textContent)===price && /^\d{1,2}(?::\d{2})?\s*h$/i.test(cells[3]?.textContent.trim()||'') && goldSame(goldItem(cells[0]?.querySelector('[data-tooltip][data-basis]')),item) && !!row.querySelector('input[value="Cancelar"]');
    }).length;
  }
  // Solo navegación de lectura; no se guarda la URL ni el token de sesión.
  function goldOfferPage() {
    const pages=params.getAll('p'), allowed=['mod','fl','fq','f','qry','seller','s','p','sh'];
    if (allowed.some(k=>params.getAll(k).length>1) || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(params).some(k=>!allowed.includes(k)) || params.get('mod')!=='guildMarket' || (params.get('f')||'0')!=='0' || (params.get('fq')||'-1')!=='-1' || (params.get('qry')||'')!=='' || (params.get('seller')||'')!=='') return null;
    const page=pages.length ? Number(pages[0]) : 1;
    const labels=[...(document.body?.innerText || document.body?.textContent || '').matchAll(/Página\s+(\d+)\s*\/\s*(\d+)/gi)];
    if (!Number.isSafeInteger(page) || page<1 || labels.length!==1) return null;
    const current=Number(labels[0][1]), total=Number(labels[0][2]);
    return current===page && Number.isSafeInteger(total) && total>=page && total<=100 ? {page,total} : null;
  }
  function goldOfferGo(page) {
    let url; try { url=new URL(location.href); } catch { return false; }
    if (!goldOfferPage() || !Number.isSafeInteger(page) || page<1 || page>100 || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || captcha() || !verified() || Date.now()-(state.lastNavigationAt||0)<3000) return false;
    const key=(params.get('p')||'1')+':'+page, now=Date.now();
    if (state.goldOfferNav?.key===key) {if(now-state.goldOfferNav.at<10000)return true;delete state.goldOfferNav;save();return false;}
    state.goldOfferNav={key,at:now};
    url.searchParams.delete('p'); url.searchParams.set('p',String(page));
    state.lastNavigationAt=now; state.message='Revisando página '+page+' del mercado de alianza.'; save(); location.assign(url.href); return true;
  }
  // Recuento completo antes y después de anunciar. Una página parcial nunca
  // sirve como línea base; navegar solo por enlaces del mismo mercado y filtro.
  function goldMarketScan(tx,phase) {
    const now=Date.now(), values=params.getAll('p');
    const page=values.length ? Number(values[0]) : 1;
    const allowed=['mod','fl','fq','f','qry','seller','s','p','sh'];
    if (values.length>1 || !Number.isSafeInteger(page) || page<1 || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(params).some(k=>!allowed.includes(k)) || (params.get('f')||'0')!=='0' || (params.get('fq')||'-1')!=='-1' || (params.get('qry')||'')!=='' || (params.get('seller')||'')!=='') { goldReview('Filtro o página del mercado ambiguos.'); return false; }
    const table=document.querySelector('#market_item_table');
    if (!table || now-goldPageOpenedAt<5000) return true;
    const text=document.body?.innerText || document.body?.textContent || '';
    const pagination=[...text.matchAll(/Página\s+(\d+)\s*\/\s*(\d+)/gi)];
    if (pagination.length!==1) { goldPause('Paginación del mercado no verificable.'); return false; }
    const current=Number(pagination[0][1]),total=Number(pagination[0][2]);
    if (current!==page || !Number.isSafeInteger(total) || total<page || total>100) { goldReview('Paginación del mercado contradictoria.'); return false; }
    let scan=tx.saleScan;
    if (!scan || scan.phase!==phase) scan=tx.saleScan={phase,pages:[],count:0,fingerprints:{}};
    const go=target=>{
      const links=[...document.querySelectorAll('a[href]')];
      const link=links.find(a=>{try {const u=new URL(a.getAttribute('href'),location.href);const here=new URL(location.href);if(u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='guildMarket'||u.searchParams.getAll('p').length!==1||u.searchParams.get('p')!==String(target)||((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!allowed.includes(k)))return false;const defaults={fl:'0',fq:'-1',f:'0',qry:'',seller:'',s:''};return Object.keys(defaults).every(k=>(u.searchParams.get(k)??defaults[k])===(here.searchParams.get(k)??defaults[k]));}catch{return false;}});
      if (!visible(link)) return false;
      const key='market:'+phase+':'+page+':'+target;
      if (tx.readNav?.key===key) {if(now-tx.readNav.at<10000)return true;delete tx.readNav;save();return false;}
      tx.readNav={key,at:now};tx.at=now;state.message='Revisando página '+target+' del mercado de alianza.';save();link.click();return true;
    };
    const expected=scan.pages.length ? scan.pages.at(-1)+1 : 1;
    if (page!==expected) { if (!go(expected)) goldPause('No se pudo abrir la página necesaria del mercado.'); return true; }
    const rows=[...table.querySelectorAll('tr')].slice(1);
    const fingerprint=rows.map(row=>{const cells=row.cells||[],item=cells[0]?.querySelector('[data-tooltip][data-basis]');return [cells[1]?.textContent.trim(),cells[2]?.textContent.trim(),item?.getAttribute('data-item-id')||item?.getAttribute('data-hash')||''].join('|');}).join('\n');
    if (fingerprint && Object.values(scan.fingerprints).includes(fingerprint)) { goldReview('Página de mercado repetida; no se puede verificar el anuncio.'); return false; }
    if (fingerprint) scan.fingerprints[page]=fingerprint;
    scan.count+=goldOwnCount(tx.item,tx.price);scan.pages.push(page);
    const progressKey='market:'+phase;
    if (!tx.readProgress || tx.readProgress.key!==progressKey || page>tx.readProgress.page) {tx.readProgress={key:progressKey,page};delete tx.unresolvedSince;}
    tx.at=now;save();
    if (page<total) { if (!go(page+1)) goldPause('No se pudo abrir la siguiente página del mercado.'); return true; }
    if (phase==='baseline') {tx.ownBefore=scan.count;tx.ownCountScope='all-pages-v2';delete tx.saleScan;tx.at=now;save();return true;}
    if (scan.count>tx.ownBefore) {tx.stage='listing_confirmed';tx.at=now;save();log('Anuncio confirmado: '+tx.price.toLocaleString('es-ES')+' durante 24 horas.','success');state.goldTx=null;state.goldSupportSweepDone=false;state.goldCheckAt=now+5000;state.message='Paquete anunciado; esperando siguiente revisión.';save();return false;}
    delete tx.saleScan; goldPause('Anuncio no confirmado tras revisar el mercado completo.'); return false;
  }
  // Reconciliación solicitada desde el gestor tras inspección independiente.
  // Se conserva la transacción completa y no se afirma que la compra truncada
  // quedara demostrada solo porque se vio después una venta coincidente.
  function reconcileGoldSale(p) {
    if(!p || typeof p!=='object' || state.goldTx || !Array.isArray(state.goldUnresolved))return false;
    const id=x=>typeof x==='string' && /^\d{1,24}$/.test(x);
    if(!id(p.offerId)||!id(p.sourcePackageId)||!id(p.saleMessageId)||!id(p.payoutPackageId)||!Number.isSafeInteger(p.price)||p.price<100000||typeof p.name!=='string'||!p.name.trim()||!/^\d+-\d+$/.test(p.basis||'')||p.attribution!=='probable')return false;
    const matches=state.goldUnresolved.filter(x=>x.offerId===p.offerId && x.price===p.price && x.item?.name===p.name && x.item?.basis===p.basis);
    if(matches.length!==1)return false;
    const oldUnresolved=state.goldUnresolved, oldReconciled=state.goldReconciled;
    const entry={...matches[0],reconciliation:{at:Date.now(),sourcePackageId:p.sourcePackageId,saleMessageId:p.saleMessageId,payoutPackageId:p.payoutPackageId,sale:'confirmed',purchaseAttribution:'probable'}};
    state.goldReconciled=[...(Array.isArray(oldReconciled)?oldReconciled:[]),entry];
    state.goldUnresolved=oldUnresolved.filter(x=>x!==matches[0]);
    save();
    let persisted;try{persisted=JSON.parse(localStorage.getItem(KEY)||'{}');}catch{}
    if(!Array.isArray(persisted?.goldReconciled)||!persisted.goldReconciled.some(x=>x.offerId===p.offerId && x.reconciliation?.saleMessageId===p.saleMessageId) || persisted.goldUnresolved?.some(x=>x.offerId===p.offerId)) {
      state.goldUnresolved=oldUnresolved;state.goldReconciled=oldReconciled;return false;
    }
    log('Venta de oro reconciliada con evidencia del gestor; atribución de compra probable.','success');save();return true;
  }
  // Solo lecturas: una línea base completa evita atribuir a una venta un
  // mensaje o paquete que ya existía. No persiste URL ni token de sesión.
  async function goldSaleSnapshot(progress={},onProgress=()=>{}) {
    async function readPages(selector,mod,extract) {
      const link=document.querySelector(selector);let start;
      try {start=new URL(link?.href,location.href);}catch {throw Error('enlace ausente');}
      if(start.origin!==location.origin||start.pathname!=='/game/index.php'||start.searchParams.get('mod')!==mod)throw Error('ruta inválida');
      start.searchParams.delete('page');
      if (mod==='packages') { start.searchParams.set('f','14'); start.searchParams.set('fq','-1'); start.searchParams.set('qry',''); }
      const entries=Array.isArray(progress[mod])?progress[mod]:(progress[mod]=[]),seen=new Set(entries.map(x=>x.id));
      if(progress[mod+'Done']===true)return entries;
      for(let page=Number(progress[mod+'Page'])||1;page<=250;page++) {
        const u=new URL(start.href);if(page>1)u.searchParams.set('page',String(page));
        const res=await fetch(u.href,{credentials:'same-origin',cache:'no-store'});if(!res.ok)throw Error('lectura fallida');
        const doc=new DOMParser().parseFromString(await res.text(),'text/html');
        if(!doc.querySelector('#menue_packages')||!doc.querySelector('#menue_messages')||!doc.querySelector(mod==='packages'?'#packages':'#content'))throw Error('sesión o vista no verificable');
        for(const entry of extract(doc)) {if(!/^\d+$/.test(entry.id))throw Error('identificador inválido');if(seen.has(entry.id))continue;seen.add(entry.id);entries.push(entry);if(entries.length>5000)throw Error('demasiados resultados');}
        const links=[...doc.querySelectorAll('.paging_right_step[href]')];
        if(!links.length){progress[mod+'Done']=true;onProgress();return entries;}
        let nextPage=null;
        const valid=links.every(a=>{try {const v=new URL(a.getAttribute('href'),u);const pages=v.searchParams.getAll('page');const target=Number(pages.at(-1));const ok=v.origin===u.origin && v.pathname===u.pathname && v.searchParams.get('mod')===mod && Number.isSafeInteger(target) && (target===page+1 || target===page+2) && (nextPage===null || nextPage===target);if(ok)nextPage=target;return ok;}catch{return false;}});
        if(!valid||!nextPage)throw Error('paginación ambigua');
        progress[mod+'Page']=nextPage;onProgress();
        page=nextPage-1;
      }
      throw Error('paginación incompleta');
    }
    const messages=await readPages('#menue_messages','messages',doc=>[...doc.querySelectorAll('#content .message_box')].map(e=>{const text=String(e.textContent||'').replace(/\s+/g,' '),m=text.match(/Has vendido el objeto\s+"([^"]+)"\s+en el mercado y recibes\s+([\d.]+)/i);return {id:String(e.id||'').replace(/^message/,''),name:m?.[1]||'',price:m?Number(m[2].replace(/\./g,'')):0};}).filter(e=>e.name && Number.isSafeInteger(e.price)));
    const packages=await readPages('#menue_packages','packages',doc=>[...doc.querySelectorAll('#packages .packageItem')].map(p=>{const el=p.querySelector('[data-tooltip][data-basis]');let tip;try{tip=JSON.parse(el?.getAttribute('data-tooltip')||'[]');}catch{}const name=tip?.[0]?.[0]?.[0]||'',m=String(name).match(/^([\d.]+)\s+Oro$/i);return {id:p.querySelector('input[name="packages[]"]')?.value||'',price:m&&el?.getAttribute('data-basis')==='14-1'&&/\bMercado\b/i.test(p.textContent||'')?Number(m[1].replace(/\./g,'')):0};}).filter(e=>Number.isSafeInteger(e.price)&&e.price>0));
    return {messages,packages,observedAt:Date.now(),complete:true};
  }
  function goldSaleCompare(w,snapshot) {
    if(!w?.baseline?.complete||!snapshot?.complete||!Array.isArray(w.baseline.messages)||!Array.isArray(w.baseline.packages)||!Array.isArray(snapshot.messages)||!Array.isArray(snapshot.packages)||snapshot.observedAt<=w.baseline.observedAt)return null;
    const oldMessages=new Set(w.baseline.messages.map(x=>x.id)),oldPackages=new Set(w.baseline.packages.map(x=>x.id));
    const messages=snapshot.messages.filter(x=>!oldMessages.has(x.id)&&x.name===w.name&&x.price===w.price);
    const packages=snapshot.packages.filter(x=>!oldPackages.has(x.id)&&x.price===w.price);
    return messages.length===1&&packages.length===1?{saleMessageId:messages[0].id,payoutPackageId:packages[0].id}:null;
  }
  let goldSaleReadBusy=false;
  function goldSaleReadBaseline(tx) {
    if(tx.saleBaseline?.complete)return true;
    if(goldSaleReadBusy||Date.now()<(tx.saleBaselineRetryAt||0))return false;
    goldSaleReadBusy=true;tx.saleScan=tx.saleScan||{};
    void goldSaleSnapshot(tx.saleScan,()=>{if(state.goldTx!==tx||tx.stage!=='drop')throw Error('operación cambiada');tx.at=Date.now();delete tx.unresolvedSince;save();}).then(snapshot=>{if(state.goldTx!==tx||tx.stage!=='drop')return;tx.saleBaseline=snapshot;tx.at=Date.now();delete tx.saleScan;delete tx.saleBaselineRetryAt;save();}).catch(()=>{if(state.goldTx===tx&&tx.stage==='drop'){tx.saleBaselineRetryAt=Date.now()+30000;tx.at=Date.now();goldPause('Referencia de venta incompleta; no se anunció el objeto.');}}).finally(()=>{goldSaleReadBusy=false;});
    return false;
  }
  function goldSaleWatchTick() {
    if(!ownerActive||!verified()||captcha()||goldSaleReadBusy)return;
    const watches=Array.isArray(state.goldSaleWatches)?state.goldSaleWatches:[],w=watches.find(x=>x.stage==='await_sale' && Date.now()>=(x.nextAt||0));
    if(!w)return;goldSaleReadBusy=true;w.nextAt=Date.now()+60000;w.scan=w.scan||{};save();
    void goldSaleSnapshot(w.scan,()=>{if(!state.goldSaleWatches?.includes(w)||w.stage!=='await_sale')throw Error('seguimiento cambiado');save();}).then(snapshot=>{const result=goldSaleCompare(w,snapshot);delete w.scan;if(!result){w.reason='Sin mensaje y paquete nuevos únicos; volveré a comprobar.';save();return;}Object.assign(w,result,{stage:'sale_and_payout_observed',observedAt:Date.now(),attribution:'probable'});delete w.baseline;delete w.reason;save();}).catch(()=>{w.reason='Lectura de mensajes o paquetes incompleta; volveré a comprobar.';save();}).finally(()=>{goldSaleReadBusy=false;});
  }
  // El gestor autoriza etapas concretas; la extensión conserva las comprobaciones
  // del juego y registra la intención antes de ejecutar cada efecto.
  function goldBackendPermit(tx,phase) {
    if(typeof BUILD_CONFIG==='undefined' || BUILD_CONFIG.remoteControl!==true)return true;
    if(!tx.flowId && /^\d{1,24}$/.test(String(tx.offerId||'')))tx.flowId='gold-'+tx.offerId+'-'+Date.now();
    if(!/^gold-\d{1,24}-\d{1,16}$/.test(tx.flowId||'') || !['buy','sell'].includes(phase))return false;
    if(tx.backendPermit===phase) {let persisted;try{persisted=JSON.parse(localStorage.getItem(KEY)||'{}').goldTx}catch{};return persisted?.flowId===tx.flowId && persisted.backendPermit===phase;}
    tx.backendRequest=phase;tx.at=Date.now();state.message='Esperando coordinación del gestor para '+(phase==='buy'?'la compra.':'el anuncio.');save();return false;
  }
  function applyGoldBackendAuthorization(t,p) {
    const phase=p?.phase;
    if(!t || !/^gold-\d{1,24}-\d{1,16}$/.test(String(p?.flowId||'')) || t.flowId!==p.flowId || t.offerId!==p.offerId || t.price!==p.price || t.backendRequest!==phase)return false;
    if(!((phase==='buy' && t.stage==='readyBuy' && t.baselineEmpty===true && t.baselineTruncated!==true) || (phase==='sell' && t.stage==='drop' && t.ownBefore===0 && t.saleBaseline?.complete===true)))return false;
    t.backendPermit=phase;return true;
  }
  let goldDiagnosticPhase='inicio';
  function goldTick(pendingOnly=false) {
    const now=Date.now();
    // Aplazar fallos de lectura sin bloquear otras tareas. Una transacción ya
    // iniciada mantiene el turno hasta poder comprobarla sin repetir efectos.
    if (now<(state.goldErrorRetryAt||0)) return !!state.goldTx;
    try {
      const result=goldTickImpl(pendingOnly);
      if (state.goldErrorRetryAt) {delete state.goldErrorRetryAt;save();}
      return result;
    } catch (error) {
      const kind=/^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
      const known=['baseline','readyBuy','buy','packages','verifyBuy','transfer','market','drop','sell'];
      const stage=known.includes(state.goldTx?.stage) ? state.goldTx.stage : state.goldTx ? 'pendiente' : goldDiagnosticPhase;
      state.goldErrorRetryAt=now+60000;
      state.message='Oro aplazado ('+kind+', '+stage+'); '+(state.goldTx ? 'conservando operación pendiente.' : 'continúan las demás tareas.');
      try {log(state.message,'warn');save();} catch {}
      return !!state.goldTx;
    }
  }
  // GCA ejecuta el submit en el contexto de la página. En Firefox el
  // content script necesita exportar el callback a ese contexto; cambiar
  // solo window.confirm en el contexto aislado no intercepta el aviso.
  function goldBuyWithScopedConfirm(tx, button, balance, notice) {
    if (!notice) {
      let attempted=false;
      try {
        tx.stage='buy';tx.at=Date.now();tx.balanceBefore=balance;tx.confirmed=true;save();
        let persisted;try{persisted=JSON.parse(localStorage.getItem(KEY)||'{}').goldTx;}catch{}
        if(persisted?.stage!=='buy'||persisted.offerId!==tx.offerId)return {ok:false,reason:'No se pudo guardar la intención de compra.',uncertain:false};
        attempted=true;button.click();
        return {ok:true};
      } catch {return {ok:false,reason:attempted?'Compra interrumpida; resultado desconocido.':'No se pudo preparar la compra.',uncertain:attempted};}
    }
    let target, original, wrapper, attempted=false;
    try {
      const page=window.wrappedJSObject;
      const isExtension=(typeof browser!=='undefined' && !!browser.runtime?.id)||(typeof chrome!=='undefined' && !!chrome.runtime?.id);
      if(page && typeof exportFunction==='function') target=page;
      else if(isExtension) {
        if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function' && /^\d{1,24}$/.test(String(tx.offerId || '')) && typeof KEY === 'string') {
          if (tx.chromeConfirmPending) return {ok:true,pending:true};
          tx.stage='buy';tx.at=Date.now();tx.balanceBefore=balance;tx.confirmed=false;tx.chromeBridge=true;tx.chromeConfirmPending=true;save();
          let persisted;try{persisted=JSON.parse(localStorage.getItem(KEY)||'{}').goldTx;}catch{}
          if(persisted?.stage!=='buy'||persisted.offerId!==tx.offerId){delete tx.chromeConfirmPending;return {ok:false,reason:'No se pudo guardar la intención de compra.',uncertain:false};}
          chrome.runtime.sendMessage({type:'guildGoldConfirmBuy',offerId:tx.offerId,storageKey:KEY},res=>{
            if(state.goldTx!==tx)return;
            delete tx.chromeConfirmPending;
            const err=chrome.runtime.lastError;
            if(err || !res || res.ok===false) {
              if(res?.rejected) tx.rejected=true;
              if(!res?.uncertain && !res?.rejected) { tx.stage='readyBuy'; delete tx.chromeBridge; }
              goldPause(res?.reason || 'El puente de confirmación de página no está disponible.');
              return;
            }
            if(res.confirmed) { tx.confirmed=true; save(); }
          });
          return {ok:true,pending:true};
        }
        return {ok:false,reason:'El puente de confirmación de página no está disponible.',uncertain:false};
      }
      else target=window;
      original=target.confirm;
      if(typeof original!=='function')return {ok:false,reason:'Confirmación nativa no disponible.',uncertain:false};
      const answer=message=>{
        if(typeof message==='string' && tx.item?.owner && !tx.confirmed && /^Este objeto está vinculado al alma\s+¿Realmente quieres comprar este objeto\?$/.test(message.trim())) {
          tx.confirmed=true;save();
          let persisted;try{persisted=JSON.parse(localStorage.getItem(KEY)||'{}').goldTx;}catch{}
          if(persisted?.stage==='buy' && persisted.offerId===tx.offerId && persisted.confirmed===true)return true;
        }
        tx.rejected=true;save();return false;
      };
      wrapper=target===page?exportFunction(answer,page):answer;
      target.confirm=wrapper;
      // Firefox puede devolver un nuevo wrapper para la misma función exportada.
      if(target.confirm===original)return {ok:false,reason:'No se pudo instalar la confirmación de página.',uncertain:false};
      tx.stage='buy';tx.at=Date.now();tx.balanceBefore=balance;tx.confirmed=!notice;save();
      let persisted;try{persisted=JSON.parse(localStorage.getItem(KEY)||'{}').goldTx;}catch{}
      if(persisted?.stage!=='buy'||persisted.offerId!==tx.offerId)return {ok:false,reason:'No se pudo guardar la intención de compra.',uncertain:false};
      attempted=true;button.click();
      return tx.rejected?{ok:false,reason:'Aviso de compra desconocido; operación detenida.',uncertain:false}:{ok:true};
    } catch {return {ok:false,reason:attempted?'Compra interrumpida; resultado desconocido.':'No se pudo preparar la confirmación.',uncertain:attempted};}
    finally {try {if(target && wrapper)target.confirm=original;}catch{}}
  }
  function goldTickImpl(pendingOnly=false) {
    goldDiagnosticPhase='inicio';
    const sellerBlocked=name=>[...(Array.isArray(state.blockedMarketSellers) ? state.blockedMarketSellers : []), ...(typeof BUILD_CONFIG !== 'undefined' && Array.isArray(BUILD_CONFIG.blockedMarketSellers) ? BUILD_CONFIG.blockedMarketSellers : [])].some(value=>typeof value==='string' && value.trim().normalize('NFKC').toLocaleLowerCase()===String(name||'').trim().normalize('NFKC').toLocaleLowerCase());
    const tx=state.goldTx;
    if (state.goldPreviousReview===true) { state.goldPreviousReview=false; state.message='Operación antigua de oro sin confirmar; continúo sin atribuirle un resultado.'; log(state.message,'warn'); save(); }
    goldDiagnosticPhase='saldo'; const now=Date.now(), balance=goldBalance();
    goldDiagnosticPhase='estado';
    const food=state.foodBuyTx;
    if (food && !(['baseline','readyBuy'].includes(food.stage) && (tx || (food.stage==='baseline' && Number.isFinite(food.retryAt) && now<food.retryAt)))) return false;
    // Las operaciones anteriores pueden haberse resuelto fuera del bot.
    if (state.goldPackageGuardV129!==true) {
      state.goldPackageGuardV129=true;
      if (tx) { goldReview('Operación iniciada con una versión anterior.'); return false; }
      save();
    }
    // Al actualizar, ninguna operación anterior se reanuda sin revisar.
    if (state.goldSafetyV1219!==true) {
      state.goldSafetyV1219=true;
      if (tx) { goldReview('Operación anterior a la actualización: comprueba el mercado y los paquetes.'); return false; }
      save();
    }
    if (tx?.manualReview || (tx?.blocked && tx?.unresolvedSince && now-tx.unresolvedSince>=120000)) {
      if (tx.manualReview && Number.isFinite(tx.reviewAt) && now<tx.reviewAt) return false;
      if (tx.stage==='sell' && Array.isArray(state.goldSaleWatches)) {
        const wIds=new Set([tx.watchId,tx.flowId].filter(Boolean));
        state.goldSaleWatches=state.goldSaleWatches.filter(w=>!(w?.stage==='await_sale' && (wIds.has(w.id) || (tx.offerId && String(w.offerId||'')===String(tx.offerId) && w.price===tx.price))));
      }
      if (!Array.isArray(state.goldUnresolved)) state.goldUnresolved=[];
      if (!['baseline','readyBuy'].includes(tx.stage)) state.goldUnresolved.push({...tx,unresolvedAt:now,retryRecoverAt:now+600000}); state.goldTx=null; state.goldEnabled=true; state.goldCheckAt=now+60000;
      state.message='Operación de oro sin confirmar; continuaré excluyendo el objeto pendiente.'; log(state.message,'warn'); save(); return false;
    }
    if (tx?.blocked) {
      // Compatibilidad con operaciones bloqueadas por versiones anteriores.
      if (!Number.isFinite(tx.retryAt)) tx.retryAt=now;
      if (now<tx.retryAt) return false;
      tx.blocked=false; tx.at=now; delete tx.retryAt; delete tx.loadedAt;
      if (tx.stage==='drop') { tx.stage='market'; delete tx.saleScan; delete tx.saleBaselineRetryAt; } // El arrastre no publica ni consume oro.
      if (tx.stage==='packages' || tx.stage==='verifyBuy') delete tx.packageScan; // Volver a comprobar la primera página.
      state.goldEnabled=true; state.message='Revisando la operación de oro pendiente.'; log(state.message); save();
    }
    // La casilla del generador controla el módulo; no existe una segunda activación.
    if (!tx && pendingOnly) return false;
    if (tx && (!Number.isFinite(tx.at) || now-tx.at>60000)) { goldPause('Operación sin confirmar.'); return false; }
    if (!tx) {
      const watches = Array.isArray(state.goldSaleWatches) ? state.goldSaleWatches : [];
      const unresolved = Array.isArray(state.goldUnresolved) ? state.goldUnresolved : [];
      const isPhantomWatch=(u,w)=>Boolean(w && w.stage==='await_sale' && (w.id===u.flowId || w.id===u.watchId || (u.stage==='sell' && u.offerId && String(w.offerId||'')===String(u.offerId) && w.price===u.price)));
      const recoverCandidate = unresolved.find(u =>
        u && ['market','drop','sell'].includes(u.stage) && u.confirmed===true && validItemHash(u.hash) && Number.isSafeInteger(u.price) && u.price>=100000 &&
        now>=(u.retryRecoverAt||0) && !watches.some(w => w?.stage==='await_sale' && w.price===u.price && !isPhantomWatch(u,w)) &&
        Number.isSafeInteger(balance) && balance>100000+(Number.isSafeInteger(u.fee)&&u.fee>0?u.fee:Math.ceil(u.price*0.04))
      );
      if (recoverCandidate) {
        if (mod!=='guildMarket') {
          const link=document.querySelector('#gca_shortcuts_bar a[href*="mod=guildMarket"]') || document.querySelector('#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]');
          const navSelector=link===document.querySelector('#gca_shortcuts_bar a[href*="mod=guildMarket"]') ? '#gca_shortcuts_bar a[href*="mod=guildMarket"]' : '#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]';
          if (visible(link) && now-(state.lastNavigationAt||0)>=3000 && goldNav(navSelector,'guildMarket','Recuperando paquete de oro del baúl I.')) return true;
        } else if (now-goldPageOpenedAt<5000) {
          state.message='Esperando a que cargue el baúl I para recuperar oro.'; save(); return true;
        } else {
          const bag=goldBag(false);
          if (bag) {
            const matches=bag.items.filter(x=>x.getAttribute('data-hash')===recoverCandidate.hash && goldSame(goldItem(x),recoverCandidate.item));
            if (matches.length===1) {
              state.goldUnresolved=unresolved.filter(u=>u!==recoverCandidate);
              if (Array.isArray(state.goldSaleWatches)) state.goldSaleWatches=state.goldSaleWatches.filter(w=>!isPhantomWatch(recoverCandidate,w));
              const recovered={...recoverCandidate,stage:'market',at:now};
              if (/^\d{1,24}$/.test(String(recoverCandidate.offerId||''))) recovered.flowId='gold-'+recoverCandidate.offerId+'-'+now;
              for (const k of ['blocked','problem','unresolvedSince','unresolvedAt','retryAt','retryRecoverAt','loadedAt','saleScan','saleBaseline','saleBaselineRetryAt','ownCountScope','ownBefore','backendRequest','backendPermit','readProgress','readNav','watchId','sellBalance']) delete recovered[k];
              state.goldTx=recovered;
              state.message='Reanudando anuncio de '+recovered.item.name+' desde baúl I.';
              log(state.message,'action'); save();
              return true;
            }
            recoverCandidate.retryRecoverAt=now+1800000;
            save();
          } else if (state.goldBagSwitchAt && now-state.goldBagSwitchAt<5000) {
            return true;
          }
        }
      }
      if (!Number.isSafeInteger(balance) || balance<=200000 || now<(state.goldCheckAt||0)) return false;
      if (mod!=='guildMarket') {
        const link=document.querySelector('#gca_shortcuts_bar a[href*="mod=guildMarket"]') || document.querySelector('#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]');
        const navSelector=link===document.querySelector('#gca_shortcuts_bar a[href*="mod=guildMarket"]') ? '#gca_shortcuts_bar a[href*="mod=guildMarket"]' : '#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]';
        if (!visible(link)) { state.goldCheckAt=now+60000; save(); return false; }
        if (now-(state.lastNavigationAt||0)<3000) return true;
        if (!goldNav(navSelector,'guildMarket','Revisando paquetes de oro de la alianza.')) { state.goldCheckAt=now+15000; save(); return false; }
        return true;
      }
      if (now-goldPageOpenedAt<5000) { state.message='Esperando a que cargue el baúl I y el mercado.'; save(); return true; }
      goldDiagnosticPhase='paginación'; const marketPage=goldOfferPage();
      if (!marketPage) { state.goldOfferScanPage=1; state.goldCheckAt=now+60000; state.message='Paginación del mercado no verificable; revisaré más tarde.'; save(); return false; }
      const scanPage=Number.isSafeInteger(state.goldOfferScanPage) && state.goldOfferScanPage>=1 && state.goldOfferScanPage<=marketPage.total ? state.goldOfferScanPage : 1;
      if (marketPage.page!==scanPage) { if (!goldOfferGo(scanPage)) return false; return true; }
      goldDiagnosticPhase='baúl'; const availableBag=goldBag();
      if (!availableBag) {
        if (state.goldBagSwitchAt && now-state.goldBagSwitchAt<5000) return true;
        state.goldCheckAt=now+60000; state.message='Baúl I sin espacio verificable; revisaré el oro más tarde.'; save(); return false;
      }
      goldDiagnosticPhase='ofertas'; let chosen=null, fee=null;
      // La geometría del baúl no cambia durante esta lectura síncrona.
      // El juego puede sustituir globales del navegador. Evitar Map del ámbito de página.
      const spaceBySize=Object.create(null), feeByPrice=Object.create(null);
      state.goldSkippedOffers=(Array.isArray(state.goldSkippedOffers)?state.goldSkippedOffers:[]).filter(x=>Number.isFinite(x.until) && x.until>now);
      for (const offer of goldOffers()) {
        if (sellerBlocked(offer.seller)) continue;
        const offerEl=offer.button?.closest?.('tr')?.querySelector('[data-tooltip][data-basis]');
        if (state.goldSkippedOffers.some(x=>x.id===offerEl?.getAttribute('data-item-id') && x.hash===offerEl?.getAttribute('data-hash'))) continue;
        const size=offer.item.width+'x'+offer.item.height;
        if (!(size in spaceBySize)) spaceBySize[size]=goldSpace(availableBag,offer.item);
        if (!spaceBySize[size]) continue;
        if (Array.isArray(state.goldUnresolved) && state.goldUnresolved.some(x=>!['baseline','readyBuy'].includes(x.stage) && goldSame(x.item,offer.item))) continue;
        if (watches.some(w=>w?.stage==='await_sale' && w.price===offer.price)) continue;
        if (balance-offer.price<100000) continue;
        if (!(offer.price in feeByPrice)) feeByPrice[offer.price]=goldFee(offer.price);
        const cost=feeByPrice[offer.price];
        if (cost!==null && balance-offer.price-cost>=100000) { chosen=offer; fee=cost; break; }
      }
      if (!chosen) {
        if (marketPage.page<marketPage.total) { state.goldOfferScanPage=marketPage.page+1; save(); if (goldOfferGo(state.goldOfferScanPage)) return true; return false; }
        state.goldOfferScanPage=1; state.goldCheckAt=now+60000; state.message='Sin oferta de oro verificable que respete la reserva.'; save(); return false;
      }
      const offerElement=chosen.button.closest('tr')?.querySelector('[data-tooltip][data-basis]');
      const t={stage:'baseline',at:now,price:chosen.price,fee,item:chosen.item,seller:chosen.seller,offerPage:marketPage.page,offerSort:params.get('s')||'',offerFl:params.get('fl')||'0',offerHash:offerElement?.getAttribute('data-hash'),offerId:offerElement?.getAttribute('data-item-id')};
      if (!validItemHash(t.offerHash)||!/^\d+$/.test(t.offerId||'')) {state.goldCheckAt=now+60000;save();return false;}
      t.flowId='gold-'+t.offerId+'-'+now;
      state.goldTx=t; state.message='Comprobando paquetes antes de comprar.'; save(); return true;
    }
    if (tx.stage==='readyBuy') {
      if (mod!=='guildMarket') { goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"],#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]','guildMarket','Volviendo a la oferta comprobada.'); return true; }
      if (now-goldPageOpenedAt<5000) return true;
      if (tx.offerPage) { const page=goldOfferPage(); if (!page || tx.offerPage>page.total || (params.get('s')||'')!==tx.offerSort || (params.get('fl')||'0')!==tx.offerFl) {state.goldTx=null;state.goldCheckAt=now+60000;state.message='Página de oferta no verificable; compra cancelada.';save();return false;} if (page.page!==tx.offerPage) { if (!goldOfferGo(tx.offerPage)) return false; return true; } }
      const candidates=goldOffers().filter(o=>{const e=o.button.closest('tr')?.querySelector('[data-tooltip][data-basis]');return !sellerBlocked(o.seller) && o.price===tx.price && o.seller===tx.seller && goldSame(o.item,tx.item) && /^\d+$/.test(tx.offerId||'') && e?.getAttribute('data-item-id')===tx.offerId && e?.getAttribute('data-hash')===tx.offerHash;});
      const availableBag=goldBag(),fee=goldFee(tx.price);
      if (!availableBag && state.goldBagSwitchAt && now-state.goldBagSwitchAt<5000) return true;
      if(candidates.length!==1 || !availableBag || !goldSpace(availableBag,tx.item) || fee===null || !Number.isSafeInteger(balance) || balance-tx.price-fee<100000) {state.goldTx=null;state.goldCheckAt=now+60000;state.message='Oferta o reserva cambiaron antes de comprar.';save();return false;}
      tx.fee=fee;
      if(!goldBackendPermit(tx,'buy'))return false;
      const chosen=candidates[0],t=tx;
      state.message='Comprando paquete de '+t.price.toLocaleString('es-ES')+' de '+t.seller+'.';log(state.message,'action');
      const result=goldBuyWithScopedConfirm(t,chosen.button,balance,chosen.notice);
      if(!result.ok){goldPause(result.reason);return false;}
      return true;
    }
    if (tx.stage==='buy') {
      if(mod==='guildMarket' && (now-goldPageOpenedAt<5000 || now-tx.at<5000)) return true;
      let marketComparable=mod==='guildMarket';
      if (marketComparable && tx.offerPage) { const page=goldOfferPage(); if (!page || tx.offerPage>page.total || (params.get('s')||'')!==tx.offerSort || (params.get('fl')||'0')!==tx.offerFl) marketComparable=false; else if (page.page!==tx.offerPage) { if (!goldOfferGo(tx.offerPage)) return false; return true; } }
      const offerStillPresent=marketComparable && goldOffers(true).some(o=>{const e=o.button.closest('tr')?.querySelector('[data-tooltip][data-basis]');return o.price===tx.price && o.seller===tx.seller && goldSame(o.item,tx.item) && e?.getAttribute('data-item-id')===tx.offerId && e?.getAttribute('data-hash')===tx.offerHash;});
      if (marketComparable && now-goldPageOpenedAt>=5000 && /^\d+$/.test(tx.offerId||'') && !offerStillPresent && tx.baselineEmpty===true && tx.confirmed && !tx.rejected && Number.isSafeInteger(tx.balanceBefore) && balance===tx.balanceBefore-tx.price) {
        tx.stage='packages';tx.at=now;delete tx.packageFilter;delete tx.packageScan;delete tx.loadedAt;save();return true;
      }
      if (!offerStillPresent && now-tx.at>=5000 && /^\d+$/.test(tx.offerId||'') && tx.baselineEmpty===true && tx.confirmed && !tx.rejected) {
        tx.stage='verifyBuy';tx.at=now;delete tx.packageFilter;delete tx.packageScan;delete tx.loadedAt;
        state.message='Comprobando automáticamente la compra en paquetes.';save();return true;
      }
      if (offerStillPresent && now-tx.at>=10000 && now-(tx.buyRefreshAt||0)>=30000) {
        tx.buyRefreshAt=now;save();
        if (goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Actualizando mercado para comprobar la compra.')) return true;
        delete tx.buyRefreshAt;save();
      }
      state.message='Compra incierta; no repetiré la operación.'; save(); return false;
    }
    if (tx.stage==='packages' || tx.stage==='baseline' || tx.stage==='verifyBuy') {
      if (mod!=='packages') { goldNav('#menue_packages','packages','Abriendo paquetes de la alianza.'); return true; }
      if (!tx.item?.name) { goldPause('Falta el nombre del objeto pendiente.'); return false; }
      if (!tx.packageFilter) {tx.packageFilter=packageSearchPlan(tx.item);delete tx.packageScan;delete tx.loadedAt;save();}
      const packageFilter=tx.packageFilter;
      const bag=goldBag(), packages=document.querySelector('#packages');
      if (!bag || !packages) { state.message='Esperando baúl I y paquetes.'; save(); return true; }
      if (!goldSpace(bag,tx.item)) { goldPause('No hay espacio verificable para el objeto en el baúl I.'); return false; }
      if (params.get('f')!==packageFilter.type || params.get('fq')!=='-1' || params.get('qry')!==packageFilter.query) {
        if (tx.searchRequestedAt) { if (now-tx.searchRequestedAt<10000) return true; delete tx.searchRequestedAt; goldPause('Búsqueda de paquetes sin respuesta.'); return false; }
        const form=document.querySelector('#pf'), input=form?.querySelector('input[name="qry"]'), filter=form?.querySelector('select[name="f"]'), quality=form?.querySelector('select[name="fq"]'), submit=form?.querySelector('[type="submit"]'); let u;
        try { u=new URL(form.getAttribute('action'),location.href); } catch { goldPause('Buscador de paquetes no verificable.'); return false; }
        if (u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='packages' || u.searchParams.get('submod')!=='search' || String(form.method).toLowerCase()!=='post' || !input || !filter || !quality || !visible(submit) || submit.disabled || !tx.item?.name) { goldPause('Buscador de paquetes no verificable.'); return false; }
        input.value=packageFilter.query; filter.value=packageFilter.type; quality.value='-1'; if (filter.value!==packageFilter.type || quality.value!=='-1') { goldPause('Filtro de paquetes no verificable.'); return false; }
        tx.searchRequestedAt=now; tx.loadedAt=0; tx.at=now; state.message='Buscando el objeto de oro por nombre.'; save(); submit.click(); return true;
      }
      if (tx.searchRequestedAt) {delete tx.searchRequestedAt;save();}
      if (!tx.loadedAt) { tx.loadedAt=now; save(); return true; }
      if (now-tx.loadedAt<5000) return true;
      const pageValues=params.getAll('page');
      if (pageValues.length>1 || (pageValues.length===1 && !/^[1-9]\d*$/.test(pageValues[0]))) { if (tx.stage==='verifyBuy') goldPause('Paginación de paquetes ambigua.'); else goldReview('Paginación de paquetes ambigua.'); return false; }
      const listed=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(visible);
      // El filtro del juego puede incluir otros nombres. Nunca tratar esa inclusión
      // como identidad: comparar los datos completos y el origen de cada objeto.
      const matches=listed.filter(el=>goldSame(goldItem(el),tx.item) && /\bMercado\b/i.test(el.closest('.packageItem')?.textContent||''));
      // Una coincidencia previa ya descarta la compra: no hace falta recorrer
      // las páginas restantes para demostrar que la línea base no está vacía.
      if (tx.stage==='baseline' && matches.length) {
        if (tx.offerId && tx.offerHash) { state.goldSkippedOffers=(Array.isArray(state.goldSkippedOffers)?state.goldSkippedOffers:[]).filter(x=>x.until>now); state.goldSkippedOffers.push({id:tx.offerId,hash:tx.offerHash,until:now+300000}); }
        state.goldTx=null;state.goldCheckAt=now+5000;state.message='Ya existe un paquete igual; buscaré otra oferta.';save();return false;
      }
      if (!matches.length && /^\s*No hay paquetes\s*$/i.test(packages.textContent || '') && (params.get('page')||'1')==='1') {
        if(packageFilter.optimized && !(tx.stage==='baseline' && ['1','2','3','4','5','6','8','9'].includes(packageFilter.type))){tx.packageFilter=goldBroadPlan(tx.item);delete tx.packageScan;delete tx.loadedAt;tx.at=now;save();return true;}
        if(tx.stage==='baseline'){tx.baselineEmpty=true;tx.baselineScope='all-filtered-pages';tx.baselineTruncated=false;tx.stage='readyBuy';tx.at=now;delete tx.packageScan;delete tx.loadedAt;save();return true;}
        if(tx.stage==='verifyBuy'){goldPause('Compra aún sin paquete verificable; volveré a comprobarla sin repetir.');return false;}
        if (!Array.isArray(state.goldUnresolved)) state.goldUnresolved=[];
        state.goldUnresolved.push({...tx,unresolvedAt:now}); state.goldTx=null; state.goldCheckAt=now+60000;
        state.message='Objeto anterior ausente en la búsqueda; operación archivada sin confirmar. Se excluyen objetos iguales.'; log(state.message,'warn'); save(); return false;
      }
      const page=Number(pageValues[0] || '1');
      const scan=tx.packageScan || (tx.packageScan={pages:[],matches:[],complete:false});
      const fingerprint=listed.map(el=>el.getAttribute('data-hash')).filter(validItemHash).sort().join('|');
      if (!scan.fingerprints) scan.fingerprints={};
      if (fingerprint && Object.entries(scan.fingerprints).some(([p,value])=>Number(p)!==page && value===fingerprint)) { if (tx.stage==='verifyBuy') goldPause('La misma página de paquetes se ha repetido.'); else goldReview('La misma página de paquetes se ha repetido.'); return false; }
      if (fingerprint) scan.fingerprints[page]=fingerprint;
      const goPage=number=>{
        let u; try { u=new URL(location.href); } catch { return false; }
        if (u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='packages' || u.searchParams.get('f')!==packageFilter.type || u.searchParams.get('fq')!=='-1' || u.searchParams.get('qry')!==packageFilter.query || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!['mod','f','fq','qry','sh','page'].includes(k)) || !Number.isSafeInteger(number) || number<1 || number>100) return false;
        const key='packages:'+tx.stage+':'+packageFilter.type+':'+packageFilter.query+':'+(params.get('page')||'1')+':'+number;
        if (tx.readNav?.key===key) {if(Date.now()-tx.readNav.at<10000)return true;delete tx.readNav;save();return false;}
        tx.readNav={key,at:Date.now()}; u.searchParams.delete('page'); u.searchParams.set('page',String(number)); tx.loadedAt=0; tx.at=Date.now(); state.message='Revisando página '+number+' de paquetes de oro.'; save(); location.assign(u.href); return true;
      };
      if (!Number.isSafeInteger(page) || page<1) { goldPause('Página de paquetes no verificable.'); return false; }
      if (page>100 || scan.pages.some(n=>n>100)) {goldPause('Más de 100 páginas de paquetes; referencia incompleta.');return false;}
      if (!scan.complete) {
        const expected=Number.isSafeInteger(scan.expectedPage) ? scan.expectedPage : (scan.pages.length ? scan.pages.at(-1)+1 : 1);
        if (page!==expected) { if (!goPage(expected)) goldPause('No se pudo abrir la página necesaria de paquetes.'); return true; }
        const progressKey='packages:'+tx.stage+':'+packageFilter.type+':'+packageFilter.query;
        if (!tx.readProgress || tx.readProgress.key!==progressKey || page>tx.readProgress.page) {tx.readProgress={key:progressKey,page};delete tx.unresolvedSince;}
        for (const match of matches) { const hash=match.getAttribute('data-hash'); if (!validItemHash(hash) || scan.matches.some(x=>x.hash===hash)) { goldPause('Identificadores de paquetes ambiguos.'); return false; } scan.matches.push({hash,page}); }
        scan.pages.push(page); save();
        if (tx.stage==='baseline' && scan.matches.length) {state.goldTx=null;state.goldCheckAt=now+60000;state.message='Ya existe un paquete igual; omito esta oferta.';save();return false;}
        const next=document.querySelector('.paging_right_step');
        // Orden reciente primero: una coincidencia única en esta página tiene
        // prioridad. No recorrer páginas antiguas para elegir otra pieza igual.
        if (tx.stage!=='baseline' && scan.matches.length>1) {goldPause('Varios objetos recientes coinciden; no puedo identificar uno con seguridad.');return false;}
        if (visible(next) && (tx.stage==='baseline' || scan.matches.length===0)) {
          let nextPage=page+1;
          const nextSib=document.querySelector('.paging_numbers_current')?.nextElementSibling;
          const sibTxt=nextSib?.textContent?.trim()||'';
          if (/^\d+$/.test(sibTxt)) { const n=Number(sibTxt); if (n>page && n<=page+2) nextPage=n; }
          else {
            const stepHref=next?.getAttribute?.('href');
            if (stepHref) { try { const allP=new URL(stepHref,location.href).searchParams.getAll('page'); const last=Number(allP[allP.length-1]); if (Number.isSafeInteger(last) && last>page && last<=page+2) nextPage=last; } catch {} }
          }
          scan.expectedPage=nextPage; save();
          if (page>=100 || !goPage(nextPage)) { goldPause('No se pudo completar la búsqueda de paquetes.'); return false; } return true;
        }
        if (scan.matches.length===0 && packageFilter.optimized && !(tx.stage==='baseline' && ['1','2','3','4','5','6','8','9'].includes(packageFilter.type))){tx.packageFilter=goldBroadPlan(tx.item);delete tx.packageScan;delete tx.loadedAt;tx.at=now;save();return true;}
        if(tx.stage==='baseline') {
          if(scan.matches.length){state.goldTx=null;state.goldCheckAt=now+60000;state.message='Ya existe un paquete igual; omito esta oferta.';save();return false;}
          tx.baselineEmpty=true;tx.baselineScope='all-filtered-pages';tx.baselineTruncated=false;tx.stage='readyBuy';tx.at=now;delete tx.packageScan;delete tx.loadedAt;save();return true;
        }
        if (scan.matches.length!==1) { if (tx.stage==='verifyBuy') goldPause('Compra aún sin paquete único verificable; volveré a comprobarla sin repetir.'); else goldReview('Objeto comprado aún no identificable de forma única en paquetes.'); return false; }
        scan.complete=true; save();
      }
      if (tx.stage==='verifyBuy') { if(tx.baselineTruncated===true){goldPause('Compra incierta: la referencia previa solo cubrió dos páginas.');return false;} tx.purchaseAttribution='verified';tx.stage='packages';tx.at=now;log('Compra confirmada por paquete reciente único tras búsqueda previa.','success');save(); }
      const found=scan.matches[0];
      if (page!==found.page) { if (!goPage(found.page)) goldPause('No se pudo volver al objeto de oro.'); return true; }
      const item=matches.find(x=>x.getAttribute('data-hash')===found.hash), hash=found.hash;
      if (matches.length!==1 || !item || !item.hasAttribute('data-gca-flag_double-click-event')) { goldPause('Objeto comprado cambió durante la búsqueda.'); return false; }
      // El identificador del juego es opaco y puede contener "!". Solo se compara
      // como atributo, nunca se interpola en un selector ni se guarda una URL.
      if (typeof hash!=='string' || !hash || hash.length>256 || /[\x00-\x1f\x7f]/.test(hash) || bag.items.some(x=>goldSame(goldItem(x),tx.item))) { goldPause('Objeto o baúl ambiguo antes del traslado.'); return false; }
      tx.stage='transfer'; tx.hash=hash; tx.at=now; state.message='Trasladando el objeto de oro al baúl I.'; log(state.message,'action'); save();
      item.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window})); return true;
    }
    if (tx.stage==='transfer') {
      if (mod!=='packages') { goldNav('#menue_packages','packages','Comprobando el traslado pendiente.'); return true; }
      const bag=goldBag(false); if (!bag) return true;
      const matches=bag.items.filter(x=>x.getAttribute('data-hash')===tx.hash && goldSame(goldItem(x),tx.item));
      const still=document.querySelector('#packages')?.querySelectorAll('.ui-draggable[data-hash]');
      if (matches.length!==1 || !still || [...still].some(x=>x.getAttribute('data-hash')===tx.hash)) { state.message='Esperando confirmación del traslado al baúl I.'; save(); return true; }
      tx.stage='market'; tx.at=now; delete tx.unresolvedSince; log('Objeto recibido en baúl I.','success'); save();
    }
    if (tx.stage==='market') {
      if (mod!=='guildMarket') { goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"],#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]','guildMarket','Preparando la venta a 24 horas.'); return true; }
      if (now-goldPageOpenedAt<5000) return true;
      if (tx.ownCountScope!=='all-pages-v2') return goldMarketScan(tx,'baseline');
      const bag=goldBag(false), target=document.querySelector('#market_sell .ui-droppable');
      if (!bag && state.goldBagSwitchAt && now-state.goldBagSwitchAt<5000) return true;
      const items=bag?.items.filter(x=>x.getAttribute('data-hash')===tx.hash && goldSame(goldItem(x),tx.item)) || [];
      if (!bag || items.length!==1 || !visible(target)) { goldPause('Objeto o casilla de venta no verificable.'); return false; }
      tx.stage='drop'; tx.at=now; state.message='Colocando el objeto en el formulario de venta.'; log(state.message,'action'); save();
      if (!dragFood(items[0],target)) goldPause('No se pudo preparar el arrastre al mercado.');
      return true;
    }
    if (tx.stage==='drop') {
      if (mod!=='guildMarket') { tx.stage='market'; save(); return true; }
      const clone=document.querySelector('#market_sell .ui-droppable [data-tooltip][data-basis]'), form=document.querySelector('#sellForm'), sellid=form?.querySelector('input[name="sellid"]');
      if (!clone || !sellid?.value || !goldSame(goldItem(clone),tx.item)) {
        if (now-tx.at>15000) { goldPause('Arrastre al mercado sin confirmar.'); return false; }
        state.message='Esperando confirmación del objeto en el mercado.'; save(); return true;
      }
      const fee=goldFee(tx.price), submit=form.querySelector('input[name="anbieten"]'); let url;
      try { url=new URL(form.getAttribute('action'),location.href); } catch { goldPause('Formulario de venta no verificable.'); return false; }
      if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || String(form.method).toLowerCase()!=='post' || !visible(submit) || submit.disabled || /rub[ií]|diamant|premium/i.test(submit.outerHTML) || !Number.isSafeInteger(balance) || fee===null || balance-fee<100000) { goldPause('No se pudo verificar la tarifa de 24 horas o la reserva.'); return false; }
      tx.fee=fee;
      if(tx.ownBefore!==0){goldPause('Existe otro anuncio idéntico; no se puede atribuir la venta.');return false;}
      if(!goldSaleReadBaseline(tx)){state.message='Comprobando mensajes y paquetes antes de anunciar.';return true;}
      if(!goldBackendPermit(tx,'sell')) {
        if (tx.backendRequest==='sell' && now-tx.at<=30000) return true;
        if (tx.backendRequest==='sell') goldPause('Coordinación de venta sin respuesta.');
        return false;
      }
      if(!Array.isArray(state.goldSaleWatches))state.goldSaleWatches=[];
      if(state.goldSaleWatches.some(w=>w.stage==='await_sale' && w.price===tx.price)){goldPause('Ya se sigue una venta del mismo importe.');return false;}
      const watch={id:tx.flowId||('gold-'+String(tx.offerId||'')+'-'+now),offerId:String(tx.offerId||''),name:tx.item.name,basis:tx.item.basis,price:tx.price,fee,stage:'await_sale',baseline:tx.saleBaseline,nextAt:now+30000};
      state.goldSaleWatches.push(watch);tx.watchId=watch.id;tx.stage='sell';tx.at=now;tx.sellBalance=balance;tx.fee=fee;state.message='Anunciando por '+tx.price.toLocaleString('es-ES')+' durante 24 horas.';log(state.message,'action');save();
      let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}');}catch{}
      if(saved?.goldTx?.stage!=='sell'||!saved.goldSaleWatches?.some(w=>w.id===watch.id)){state.goldSaleWatches=state.goldSaleWatches.filter(w=>w!==watch);delete tx.watchId;tx.stage='drop';goldPause('No se pudo guardar la intención de venta.');return false;}
      submit.click();return true;
    }
    if (tx.stage==='sell') {
      if (mod!=='guildMarket') { goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"],#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]','guildMarket','Comprobando el anuncio pendiente.'); return true; }
      if (tx.ownCountScope!=='all-pages-v2' || !Number.isSafeInteger(tx.ownBefore)) { goldReview('Venta anterior sin referencia completa del mercado; revisa el anuncio antes de continuar.'); return false; }
      return goldMarketScan(tx,'verify');
    }
    goldPause('Estado de oro no reconocido.'); return false;
  }

  // Fundición: cada efecto queda registrado antes de ejecutarse. Si no se
  // confirma, el módulo queda bloqueado sin repetir la acción.
  const smeltNames={crystal:['Servius','Manius','Gaius','Cayo','Belisarius','Titus','Quintus','Pontius','Tellus','Marcellus','Marcelo','Titanius','Dexterus','Valerius','Constantius','Amulius'],stamina:['Sentarions','Fernabasts','Tantus','Korks','Leandronimus','Barbekuus','Stoybaers','Decimus','Anchorons','Appius','Trafans','Ichorus','Opiehnzas'],scrolls:['Gaius','Cayo','Uróthiens','Táliths','Sebastianus','Servius','Manius','Belisarius','Titus','Quintus','Pontius','Tellus','Marcellus','Marcelo','Titanius','Dexterus','Valerius','Constantius','Amulius','Sentarions','Ichorus','Decimus','Appius']};
  function smeltItem(el, requireSource=true) {
    if (!el || !visible(el)) return null;
    if (el.getAttribute('data-reserved')==='true') return null;
    const basis=el.getAttribute('data-basis'), match=/^(\d+)-\d+$/.exec(basis || ''), type=Number(match?.[1]);
    // Tipos fundibles en Fundición: armas (1), escudos (2), armaduras (3), cascos (4), guantes (5), anillos (6), zapatos (8) y amuletos (9).
    if (!match || ![1,2,3,4,5,6,8,9].includes(type)) return null;
    const q=el.getAttribute('data-quality');
    const allowPurple=typeof BUILD_CONFIG!=='undefined' && BUILD_CONFIG?.smeltPurple===true;
    const allowOrange=typeof BUILD_CONFIG!=='undefined' && BUILD_CONFIG?.smeltOrange===true;
    const allowRed=typeof BUILD_CONFIG!=='undefined' && BUILD_CONFIG?.smeltRed===true;
    if (q==='-1' || (!allowPurple && q==='2') || (!allowOrange && q==='3') || (!allowRed && q==='4') || el.classList.contains('item-i-white') || (!allowPurple && el.classList.contains('item-i-purple')) || (!allowOrange && el.classList.contains('item-i-orange')) || (!allowRed && el.classList.contains('item-i-red'))) return null;
    let tip, name, color='';
    try { tip=JSON.parse(el.getAttribute('data-tooltip'))?.[0]?.[0]; name=tip?.[0]; color=String(tip?.[1]||''); } catch { return null; }
    const green=(el.classList.contains('item-i-green') || /lime|#00ff00/i.test(color)) && (q===null||q==='0');
    const blue=(el.classList.contains('item-i-blue') || q==='1') && (q===null||q==='1');
    const purple=allowPurple && (el.classList.contains('item-i-purple') || q==='2' || /#e303e0|#e39eff|purple/i.test(color)) && (q===null||q==='2');
    const orange=allowOrange && (el.classList.contains('item-i-orange') || q==='3' || /#ff6a00|#ff8000|orange/i.test(color)) && (q===null||q==='3');
    const red=allowRed && (el.classList.contains('item-i-red') || q==='4' || /#ff0000|\bred\b/i.test(color)) && (q===null||q==='4');
    if ([green, blue, purple, orange, red].filter(Boolean).length !== 1 || (green && ['item-i-blue','item-i-purple','item-i-orange','item-i-red'].some(c=>el.classList.contains(c))) || (blue && ['item-i-green','item-i-purple','item-i-orange','item-i-red'].some(c=>el.classList.contains(c)))) return null;
    const hash=el.getAttribute('data-hash'),width=Number(el.getAttribute('data-measurement-x')),height=Number(el.getAttribute('data-measurement-y'));
    if (typeof name!=='string' || !name.trim() || /\b(?:antonius|lucius|gaius|cayo|marcellus|marcelo|sebastianus)\b/i.test(name) || !validItemHash(hash) || !Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1) return null;
    const curState=typeof state!=='undefined' && state ? state : null;
    if (curState) {
      const normEq=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('es');
      const matchSpec=spec=>{
        if (!spec || typeof spec!=='object') return false;
        if (spec.hash && hash && String(spec.hash)===String(hash)) return true;
        if (spec.basis && basis && String(spec.basis)!==String(basis)) return false;
        if (spec.name && normEq(name)!==normEq(spec.name)) return false;
        return Boolean(spec.hash || spec.basis || spec.name);
      };
      const nowTs=typeof Date!=='undefined' ? Date.now() : 0;
      const prot=Array.isArray(curState.protectedEquipItems) ? curState.protectedEquipItems : [];
      if ((curState.remoteEquipTx && matchSpec(curState.remoteEquipTx))
          || (Array.isArray(curState.remoteEquipQueue) && curState.remoteEquipQueue.some(matchSpec))
          || prot.some(item=>(!item?.at || !nowTs || nowTs-Number(item.at)<=60*60*1000) && matchSpec(item))) return null;
    }
    const source=(el.closest?.('.packageItem')?.textContent || el.parentElement?.parentElement?.textContent || '').trim();
    if (requireSource && !/^(?:Expedición|Mazmorra|Jefe de la Mazmorra|Subasta|Misión|Recompensa de la misión|Arena|Evento)\b/i.test(source)) return null;
    return {el,hash,name:name.trim(),basis,width,height,quality:red?'red':orange?'orange':purple?'purple':green?'green':'blue'};
  }
  function smeltNav(selector, expected, submod, message) {
    const links=[...document.querySelectorAll(selector)].filter(visible);
    for (const link of links) { try { const u=new URL(link.getAttribute('href'),location.href); if (u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')===expected && (!submod || u.searchParams.get('submod')===submod) && !u.searchParams.has('action')) return navigation(link,message); } catch {} }
    return false;
  }
  function smeltBlock(message) { if (state.smeltTx) {state.smeltTx.blocked=true;state.smeltTx.blockedAt=Date.now();state.smeltTx.problem=message;} state.message='Fundición: '+message;log(state.message,'warn');save(); }
  function smeltDone(message, delayMs=120000, type='info') { state.smeltTx=null;state.smeltNextAt=Date.now()+delayMs;state.message=message;log(message,type);save(); }
  function smeltingTick() {
    const now=Date.now();
    if (state.repairTx) return false;
    if (!BUILD_CONFIG.modules.smelting && !state.smeltTx) return false;
    let tx=state.smeltTx;
    // Solo se reinician lecturas/navegación o etapas previas al pago: nunca rent/save inciertos.
    const readOnlyStage=()=>['forge','packages','search'].includes(tx?.stage);
    if (tx?.stage!=='rent' && tx?.stage!=='save' && mod==='forge' && sub==='smeltery') {
      const slots=[...document.querySelectorAll('#forge_nav > div')], active=slots.findIndex(e=>e.classList.contains('tabActive'));
      const finished=slots.length===6 ? slots.findIndex(e=>e.classList.contains('forge_finished-succeeded')) : -1;
      if (finished>=0 && active>=0) {
        if (active!==finished) {slots[finished].click();return true;}
        const button=document.querySelector('#slot-finished-succeeded #forge_horreum');
        if (visible(button) && button.textContent.trim()==='Guardar recursos') {
          tx=state.smeltTx={stage:'save',slot:active,actionAt:now,at:now};save();button.click();return true;
        }
      }
    }
    if (tx?.blocked) {
      if (tx.stage==='place' && tx.problem==='Coste, saldo o vista previa no verificables.') {
        if (now<(tx.retryAt || (tx.at+120000))) return false;
        tx.blocked=false; tx.recheckPlace=true; tx.recheckCount=(tx.recheckCount||0)+1; tx.at=now; delete tx.problem; save();
      } else if (BUILD_CONFIG.bot24h === true && tx.stage!=='rent' && tx.stage!=='save') {
        if (now-(tx.blockedAt || tx.at)<15000) return false;
        state.smeltTx=null;state.smeltNextAt=0;tx=null;
        state.message='Reanudando fundición tras bloqueo previo.';log(state.message);save();
      } else if (tx.problem==='El hueco cambió antes de fundir.' || (readOnlyStage() && tx.problem==='Búsqueda de paquetes sin confirmar.') || (!tx.actionAt && ['forge','packages','search','place'].includes(tx.stage) && tx.problem!=='Coste, saldo o vista previa no verificables.' && tx.problem!=='Operación sin confirmar; revisión necesaria.')) {
        if (now-(tx.blockedAt || tx.at)<60000) return false;
        state.smeltTx=null;state.smeltNextAt=0;tx=null;
        state.message='Reanudando fundición tras bloqueo previo.';log(state.message);save();
      } else if (tx.stage==='save' && tx.problem==='Recogida de recursos sin confirmar.') {
        if (now-(tx.blockedAt || tx.at)<30000) return false;
        tx.blocked=false;tx.stage='forge';delete tx.problem;delete tx.actionAt;tx.at=now;
        state.message='Reanudando comprobación de recogida en fundición.';log(state.message);save();
      } else if (tx.stage==='rent' && tx.problem==='Inicio de fundición sin confirmar; no repetiré el pago.' && (BUILD_CONFIG.bot24h === true || (Number.isSafeInteger(tx.cost) && tx.cost > 0 && tx.cost <= 10000))) {
        if (now-(tx.blockedAt || tx.at)<45000) return false;
        tx.blocked=false;tx.stage='reconcileRent';delete tx.problem;tx.at=now;
        state.message='Reconciliando hueco de fundición pendiente.';log(state.message);save();
      } else {
        if (tx.problem!=='Operación sin confirmar; revisión necesaria.' || !readOnlyStage()) return false;
        tx.blocked=false;delete tx.problem;delete tx.pages;
        if (tx.stage==='search') tx.stage='packages';
        tx.at=now;state.message='Reanudando lectura de fundición pendiente.';log(state.message);save();
      }
    }
    if (!tx) {
      if (now<(state.smeltNextAt||0)) return false;
      const smeltBal = typeof goldBalance === 'function' ? goldBalance() : null;
      if (BUILD_CONFIG.bot24h !== true && !(mod === 'forge' && sub === 'smeltery') && Number.isSafeInteger(smeltBal) && smeltBal <= 20000) {
        state.smeltNextAt = now + 180000;
        save();
        return false;
      }
      tx=state.smeltTx={stage:'forge',at:now};save();
    }
    if (!Number.isFinite(tx.at)) {smeltBlock('Fecha de operación no verificable.');return false;}
    if (now-tx.at>90000 && (readOnlyStage() || (tx.stage==='place' && !tx.actionAt && !tx.dragAt))) {
      if (tx.stage==='search') {tx.stage='packages';delete tx.pages;}
      else if (tx.stage==='place') {tx.stage='forge';delete tx.slot;delete tx.hash;delete tx.name;delete tx.basis;delete tx.quality;delete tx.recheckPlace;delete tx.recheckCount;delete tx.retryAt;}
      tx.at=now;state.message='Reanudando lectura de fundición pendiente.';save();
    }
    if (now-tx.at>90000) {smeltBlock('Operación sin confirmar; revisión necesaria.');return false;}
    if (tx.stage==='forge' || tx.stage==='save' || tx.stage==='place' || tx.stage==='rent' || tx.stage==='reconcileRent') {
      if (mod!=='forge' || sub!=='smeltery') {
        if (smeltNav('#mainmenu a[href*="submod=smeltery"],#mainnav a[href*="submod=smeltery"]','forge','smeltery','Abriendo fundición.')) return true;
        if (smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]','map','city','Abriendo ciudad para fundición.')) return true;
        return true;
      }
      const slots=[...document.querySelectorAll('#forge_nav > div')], active=slots.findIndex(e=>e.classList.contains('tabActive'));
      if (slots.length!==6 || active<0) {smeltBlock('Huecos no reconocidos.');return false;}
      if (tx.stage==='reconcileRent') {
        const s=slots[tx.slot];
        if (s?.classList.contains('forge_crafting')) {
          smeltDone('Fundición confirmada en hueco '+(tx.slot+1)+': '+(tx.name||'pieza')+'.',3000,'success');
          return true;
        }
        state.smeltSlotCooldowns={...(state.smeltSlotCooldowns||{}),[tx.slot]:now+300000};
        smeltDone('Hueco '+(tx.slot+1)+' sin fundición activa tras espera; continúo con el resto.',5000);
        return true;
      }
      if (tx.stage==='rent') {
        if (now-tx.actionAt>20000) {smeltBlock('Inicio de fundición sin confirmar; no repetiré el pago.');return false;}
        if (active!==tx.slot) { slots[tx.slot]?.click?.(); return true; }
        const selectedBag=document.querySelector('#inventory_nav a.current'), inv=document.querySelector('#inv');
        if (selectedBag?.getAttribute('data-bag-number')!=='513') {
          const bag=document.querySelector('#inventory_nav a[data-bag-number="513"]');
          if (visible(bag) && bag.getAttribute('data-available')==='true' && !bag.classList.contains('current')) bag.click();
          return true;
        }
        const invItems=[...(inv?.querySelectorAll?.('.ui-draggable') || [])];
        if (invItems.some(e=>e.getAttribute('data-container-number') && e.getAttribute('data-container-number')!=='513')) return true;
        if (slots[active].classList.contains('forge_crafting') && inv && !inventoryItemByHash(tx.hash)) {smeltDone('Fundición iniciada: '+tx.name+'.',3000,'success');return true;}
        return true;
      }
      if (tx.stage==='save') {
        if (now-tx.actionAt>20000) {smeltBlock('Recogida de recursos sin confirmar.');return false;}
        if (active!==tx.slot) { slots[tx.slot]?.click?.(); return true; }
        if (active===tx.slot && slots[active].classList.contains('forge_closed')) {
          tx.stage='forge';tx.at=now;
          if (BUILD_CONFIG.bot24h === true) { state.bot24hScrollRetryAt = 0; state.bot24hFinanceRetryAt = 0; }
          save();return true;
        }
        return true;
      }
      if (tx.stage==='forge') {
        const finished=slots.findIndex(e=>e.classList.contains('forge_finished-succeeded'));
        if (finished>=0) {
          if (active!==finished) {slots[finished].click();return true;}
          const button=document.querySelector('#slot-finished-succeeded #forge_horreum');
          if (!visible(button) || button.textContent.trim()!=='Guardar recursos') {smeltBlock('Control de recogida no reconocido.');return false;}
          tx.stage='save';tx.slot=active;tx.actionAt=now;tx.at=now;save();button.click();return true;
        }
        const freePreferred=slots.findIndex((e,i)=>e.classList.contains('forge_closed') && !((state.smeltSlotCooldowns||{})[i]>now));
        const free=freePreferred>=0 ? freePreferred : slots.findIndex(e=>e.classList.contains('forge_closed'));
        if (free<0) {smeltDone('Sin huecos libres; continúo la rutina.', BUILD_CONFIG.bot24h === true ? 180000 : 300000);return true;}
        tx.slot=free;tx.stage='packages';tx.at=now;save();return true;
      }
      if (tx.stage==='place') {
        const bag=document.querySelector('#inventory_nav a[data-bag-number="513"]'), inv=document.querySelector('#inv');
        if (!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv) {smeltBlock('Baúl II no verificable.');return false;}
        if (!bag.classList.contains('current')) {tx.bagSwitchAt=now;save();bag.click();return true;}
        const invItems=[...(inv.querySelectorAll?.('.ui-draggable') || [])];
        if (invItems.some(e=>e.getAttribute('data-container-number') && e.getAttribute('data-container-number')!=='513')) {
          if (now-(tx.bagSwitchAt||tx.at)<12000) return true;
          smeltBlock('Baúl II no terminó de cargar.');return false;
        }
        if (!slots[tx.slot]?.classList.contains('forge_closed')) {smeltBlock('El hueco cambió antes de fundir.');return false;}
        if (active!==tx.slot) {tx.slotSwitchAt=now;save();slots[tx.slot].click();return true;}
        const target=document.querySelector('#slot-closed #itembox'), item=inventoryItemByHash(tx.hash), displayed=target?.querySelector('[data-hash]');
        if (tx.recheckPlace) {
          const safe=smeltItem(item,false);
          if (!visible(target) || !safe || safe.name!==tx.name || safe.basis!==tx.basis || safe.quality!==tx.quality || (displayed && displayed.getAttribute('data-hash')!==tx.hash) || (!displayed && target.querySelector('[data-basis]'))) {
            if (!tx.actionAt && (tx.recheckCount||0)>=2) {
              smeltDone('Fundición aplazada: ' + (!safe ? 'pieza ya no está en baúl II.' : 'coste, saldo o vista previa no verificables.'), 120000);
              return false;
            }
            tx.retryAt=now+120000; delete tx.recheckPlace;
            smeltBlock('Coste, saldo o vista previa no verificables.');return false;
          }
          // Si la vista previa desapareció al navegar, solo repetir el arrastre
          // tras confirmar que el objeto sigue en el baúl y el hueco está vacío.
          if (!displayed) delete tx.dragAt;
          else tx.dragAt=now;
          delete tx.recheckPlace; delete tx.retryAt; save();
        }
        if (!tx.dragAt) {
          const safe=smeltItem(item,false);
          if (!safe || safe.name!==tx.name || safe.basis!==tx.basis || safe.quality!==tx.quality || !visible(target) || target.querySelector('[data-basis]')) {
            if (now-(tx.bagSwitchAt||tx.slotSwitchAt||tx.at)<12000) return true;
            smeltBlock('Objeto o hueco no verificable antes del arrastre.');return false;
          }
          tx.dragAt=now;tx.at=now;save();if(!dragFood(item,target)) smeltBlock('Arrastre no disponible.');return true;
        }
        if (!displayed || displayed.getAttribute('data-hash')!==tx.hash) {if(now-tx.dragAt>20000) smeltBlock('Arrastre a fundición sin confirmar.');return true;}
        const rent=document.querySelector('#slot-closed [data-rent="2"]'),goldIcon=rent?.querySelector('.icon_gold'),cost=parseGold(rent?.textContent),balance=goldBalance();
        const smeltReserve = BUILD_CONFIG.bot24h === true ? 0 : 20000;
        const itemName=document.querySelector('#forge_item_name')?.textContent || '';
        if (!visible(rent)||!goldIcon||rent.querySelector('.icon_rubies')||!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger(balance)||balance-cost<smeltReserve||!itemName.includes(tx.name)) {
          if(now-tx.dragAt>15000) {
            const reason=!visible(rent)?'botón de oro no visible':!goldIcon?'icono de oro no reconocido':rent.querySelector('.icon_rubies')?'precio premium':!Number.isSafeInteger(cost)||cost<=0?'coste ilegible':!Number.isSafeInteger(balance)?'saldo ilegible':balance-cost<smeltReserve?'reserva de oro insuficiente':'nombre de vista previa distinto';
            if (Number.isSafeInteger(balance) && Number.isSafeInteger(cost) && cost > 0 && balance - cost < smeltReserve) {
              if (BUILD_CONFIG.bot24h === true) {
                state.bot24hNeedGold = true;
                state.bot24hFinanceRetryAt = 0;
                state.bot24hScrollRetryAt = 0;
                state.bot24hGoldRetryAt = 0;
                log('Fundición aplazada: ' + reason + '; buscando financiación 24h.', 'info');
                smeltDone('Fundición aplazada: reserva de oro insuficiente.', 60000);
                return false;
              }
              smeltDone('Fundición aplazada: reserva de oro insuficiente.', 120000);
              return false;
            }
            tx.retryAt=now+120000; log('Fundición aplazada: '+reason+'.','warn');
            smeltBlock('Coste, saldo o vista previa no verificables.');
          } return true;
        }
        tx.stage='rent';tx.actionAt=now;tx.cost=cost;tx.at=now;save();rent.click();return true;
      }
    }
    if (tx.stage==='packages' || tx.stage==='search' || tx.stage==='transfer') {
      if (mod!=='packages') {if(!smeltNav('#menue_packages','packages',null,'Buscando equipo para fundición.')) return true;return true;}
      const bag=document.querySelector('#inventory_nav a[data-bag-number="513"]'),inv=document.querySelector('#inv'),packages=document.querySelector('#packages');
      if (!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv||!packages) {if(now-tx.at>15000) smeltBlock('Paquetes o baúl II no disponibles.');return true;}
      if (!bag.classList.contains('current')) {bag.click();return true;}
      const items=[...inv.querySelectorAll('.ui-draggable')];
      if (items.some(e=>!validItemHash(e.getAttribute('data-hash')) || (e.getAttribute('data-container-number') && e.getAttribute('data-container-number')!=='513'))) return true;
      if (tx.stage==='transfer') {
        const bagMatches=items.filter(e=>e.getAttribute('data-hash')===tx.hash);
        const pkgMatches=[...packages.querySelectorAll('[data-hash]')].filter(e=>e.getAttribute('data-hash')===tx.hash);
        const bagOk=Number.isInteger(tx.bagCountBefore) ? bagMatches.length===tx.bagCountBefore+1 : bagMatches.length===1;
        const pkgOk=tx.sourcePackageId ? !pkgMatches.some(e=>e.parentElement?.getAttribute?.('data-container-number')===tx.sourcePackageId)
          : (Number.isInteger(tx.pkgCountBefore) ? pkgMatches.length===tx.pkgCountBefore-1 : pkgMatches.length===0);
        if (bagOk && pkgOk) {tx.stage='place';tx.at=now;save();return true;}
        if (now-tx.actionAt>35000) {smeltBlock('Traslado a baúl II sin confirmar; no repetiré.');return false;} return true;
      }
      const customPrefixes = Array.isArray(BUILD_CONFIG.smeltPrefixes) ? BUILD_CONFIG.smeltPrefixes.filter(Boolean) : [];
    const priority=customPrefixes.length ? 'custom' : (BUILD_CONFIG.smeltingPriority || 'crystal'), names=customPrefixes.length ? customPrefixes : (smeltNames[priority] || []);
      // Antes de buscar paquetes, aprovechar equipo ya presente en baúl II.
      // Aplicar exactamente los mismos filtros de tipo, calidad y prioridad.
      const allBagItems=items.map(e=>smeltItem(e,false)).filter(Boolean);
      const prioBagItems=allBagItems.filter(item=>priority==='green-blue' || names.some(name=>item.name.normalize('NFKC').toLocaleLowerCase('es').split(/\s+/).includes(name.toLocaleLowerCase('es'))));
      const bagCandidates=prioBagItems.length ? prioBagItems : (BUILD_CONFIG.bot24h === true ? allBagItems : []);
      const bagCandidate=bagCandidates.find(item=>items.filter(e=>e.getAttribute('data-hash')===item.hash).length===1);
      if (bagCandidate) {
        Object.assign(tx,{stage:'place',hash:bagCandidate.hash,name:bagCandidate.name,basis:bagCandidate.basis,quality:bagCandidate.quality,at:now});save();return true;
      }
      const greenBlueSteps=[
        ...(BUILD_CONFIG.smeltRed === true ? [{f:'0',fq:'4'}] : []),
        ...(BUILD_CONFIG.smeltOrange === true ? [{f:'0',fq:'3'}] : []),
        ...(BUILD_CONFIG.smeltPurple === true ? [{f:'0',fq:'2'}] : []),
        {f:'0',fq:'0'},
        {f:'0',fq:'1'}
      ];
      const fast24h = BUILD_CONFIG.bot24h === true && priority !== 'green-blue';
      const fast24hSteps = [{f:'8',fq:'-1'},{f:'9',fq:'-1'},{f:'4',fq:'-1'},{f:'5',fq:'-1'},{f:'2',fq:'-1'},{f:'3',fq:'-1'},{f:'1',fq:'-1'},{f:'6',fq:'-1'}];
      const activeSteps = fast24h ? fast24hSteps : greenBlueSteps;
      const stepCount=(priority==='green-blue' || fast24h) ? activeSteps.length : Math.max(names.length,1);
      const index=fast24h ? (tx.fallbackStep || 0) % stepCount : (Number.isInteger(state.smeltPrefixIndex)?state.smeltPrefixIndex%stepCount:0);
      const query=(priority==='green-blue' || fast24h) ? '' : (names[index] || '');
      const targetF=(priority==='green-blue' || fast24h) ? activeSteps[index].f : '0';
      const targetFq=(priority==='green-blue' || fast24h) ? activeSteps[index].fq : '-1';
      if (tx.stage==='packages') {
        const form=document.querySelector('#pf'), input=form?.querySelector('input[name="qry"]'),filter=form?.querySelector('select[name="f"]'),quality=form?.querySelector('select[name="fq"]'),submit=form?.querySelector('input[type="submit"],button[type="submit"]'); let u;
        try {u=new URL(form?.getAttribute('action'),location.href);} catch {}
        if(!u||u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('submod')!=='search'||String(form.method).toLowerCase()!=='post'||!input||!filter||!quality||!visible(submit)) {smeltBlock('Buscador de paquetes no verificable.');return false;}
        if (typeof goldSpace === 'function' && !goldSpace({inv,items},{width:1,height:1})) { state.smeltNoCandidateAt = now; smeltDone('Sin equipo apto o sin espacio; continúo la rutina.', fast24h ? 240000 : 600000); return true; }
        const chosenF = (!filter.options?.length || [...filter.options].some(o => o.value === targetF)) ? targetF : '0';
        input.value=query;filter.value=chosenF;quality.value=targetFq;tx.stage='search';tx.query=query;tx.typeFilter=chosenF;tx.qualityFilter=targetFq;tx.at=now;save();submit.click();return true;
      }
      if (now-tx.at<1200) return true;
      const expectedF=tx.typeFilter || '0', expectedFq=tx.qualityFilter || '-1';
      if (params.get('f')!==expectedF || params.get('fq')!==expectedFq || (params.get('qry')||'')!==tx.query) {
        if (now-tx.at>6000 && !params.has('f') && !params.has('fq') && (tx.searchRetries||0)<2) {
          tx.stage='packages'; tx.searchRetries=(tx.searchRetries||0)+1; tx.at=now; save(); return true;
        }
        if(now-tx.at>20000) smeltBlock('Búsqueda de paquetes sin confirmar.');
        return true;
      }
      if (params.getAll('page').length>1 || (params.has('page') && !/^[1-9]\d*$/.test(params.get('page')))) {smeltBlock('Paginación de paquetes ambigua.');return false;}
      if (Number(params.get('page')||'1')!==1) {tx.stage='packages';tx.at=now;save();return true;}
      const listedPackages=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')];
      if (listedPackages.length && !listedPackages.some(e=>e.hasAttribute('data-gca-flag_double-click-event')) && now-tx.at<8000) return true;
      const missingGca = listedPackages.length > 0 && !listedPackages.some(e => e.hasAttribute('data-gca-flag_double-click-event'));
      const candidates=listedPackages.map(e=>smeltItem(e, !fast24h)).filter(x=>x && (priority==='green-blue'||fast24h||x.name.normalize('NFKC').toLocaleLowerCase('es').split(/\s+/).includes(tx.query.toLocaleLowerCase('es'))) && x.el.hasAttribute('data-gca-flag_double-click-event'));
      const hasSpace=goldSpace({inv,items},{width:1,height:1});
      const prioCandidate=hasSpace && fast24h && names.length ? candidates.find(x=>names.some(n=>x.name.normalize('NFKC').toLocaleLowerCase('es').split(/\s+/).includes(n.toLocaleLowerCase('es'))) && goldSpace({inv,items},x)) : null;
      const candidate=prioCandidate || (hasSpace ? candidates.find(x=>goldSpace({inv,items},x)) : null);
      if (!candidate) {
        if (!missingGca && fast24h) {
          tx.fallbackStep=(tx.fallbackStep||0)+1;
          if (hasSpace && tx.fallbackStep<stepCount) { tx.stage='packages'; tx.at=now; save(); return true; }
        } else if (!missingGca) {
          state.smeltPrefixIndex=index+1;
          if (priority==='green-blue' && hasSpace && index+1<stepCount) { tx.stage='packages'; tx.at=now; save(); return true; }
        }
        state.smeltNoCandidateAt = now;
        smeltDone(missingGca ? 'Fundición aplazada: sin Crazy Addon o equipo trasladable en paquetes.' : 'Sin equipo apto o sin espacio; continúo la rutina.', missingGca ? 900000 : fast24h ? 240000 : 600000);return true;
      }
      const sourcePackageId=candidate.el.parentElement?.getAttribute?.('data-container-number')||null;
      const bagCountBefore=items.filter(e=>e.getAttribute('data-hash')===candidate.hash).length;
      const pkgCountBefore=listedPackages.filter(e=>e.getAttribute('data-hash')===candidate.hash).length;
      Object.assign(tx,{stage:'transfer',hash:candidate.hash,name:candidate.name,basis:candidate.basis,quality:candidate.quality,sourcePackageId,bagCountBefore,pkgCountBefore,actionAt:now,at:now});save();candidate.el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));return true;
    }
    smeltBlock('Etapa desconocida.');return false;
  }
  function safeSmeltingTick() {
    try { return smeltingTick(); }
    catch (error) { smeltBlock('Error interno; revisar operación antes de continuar.'); return false; }
  }
  // Reparación del personaje: una sola pieza y un solo efecto por etapa.
  function repairItem(el) {
    if (!el || !visible(el)) return null;
    let rows; try { rows=JSON.parse(el.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    if (!Array.isArray(rows)) return null;
    const texts=rows.flat(Infinity).filter(x=>typeof x==='string');
    const name=rows[0]?.[0], refinement=texts.find(x=>/^Refinamiento\s/i.test(x))?.match(/^Refinamiento\s+([\d.]+)\s*\/\s*([\d.]+)\s*\((\d+)%\)/i);
    const owner=texts.find(x=>/^Vinculado al alma de:/i.test(x))?.replace(/^Vinculado al alma de:\s*/i,'').trim() || '';
    const hash=el.getAttribute('data-hash'), basis=el.getAttribute('data-basis'),quality=el.getAttribute('data-quality') ?? '0', level=el.getAttribute('data-level');
    const width=Number(el.getAttribute('data-measurement-x')),height=Number(el.getAttribute('data-measurement-y'));
    const refinementValue=refinement ? Number(refinement[1].replace(/\./g,'')) : NaN, refinementMax=refinement ? Number(refinement[2].replace(/\./g,'')) : NaN;
    if (typeof name!=='string'||!name.trim()||!refinement||!Number.isSafeInteger(refinementValue)||!Number.isSafeInteger(refinementMax)||refinementMax<=0||refinementValue>refinementMax||Number(refinement[3])>100||!validItemHash(hash)||!/^\d+-\d+$/.test(basis||'')||!/^\d+$/.test(level||'')||!/^\d+$/.test(quality||'')||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1) return null;
    return {el,name:name.trim(),refinement:Number(refinement[3]),refinementValue,refinementMax,hash,basis,quality,level,owner,width,height};
  }
  function repairSame(a,b) { return !!a && !!b && ['name','basis','quality','level','owner','width','height'].every(k=>a[k]===b[k]); }
  // Devuelve un rectángulo libre para arrastrar al centro del hueco, no al centro del baúl.
  function repairFreeRect(inv,item,containerNumber='514') {
    if (!inv || !Number.isInteger(item?.width) || !Number.isInteger(item?.height) || item.width<1 || item.height<1) return null;
    if (!/^51[2-5]$/.test(String(containerNumber))) return null;
    const box=inv.getBoundingClientRect(),cols=inv.offsetWidth/32,rows=inv.offsetHeight/32;
    if (!Number.isInteger(cols)||!Number.isInteger(rows)||cols<item.width||rows<item.height||cols>20||rows>20||!Number.isFinite(box.left)||!Number.isFinite(box.top)||!Number.isFinite(box.width)||!Number.isFinite(box.height)||box.width<=0||box.height<=0)return null;
    const cellX=box.width/cols,cellY=box.height/rows,used=[];
    for(let y=0;y<rows;y++){const row=[];for(let x=0;x<cols;x++)row.push(false);used.push(row);}
    for(const el of inv.querySelectorAll('.ui-draggable')) {
      if(!visible(el)||!validItemHash(el.getAttribute('data-hash'))||(el.getAttribute('data-container-number')&&el.getAttribute('data-container-number')!==String(containerNumber)))return null;
      const w=Number(el.getAttribute('data-measurement-x')),h=Number(el.getAttribute('data-measurement-y')),rect=el.getBoundingClientRect(),dx=(rect.left-box.left)/cellX,dy=(rect.top-box.top)/cellY,x=Math.round(dx),y=Math.round(dy);
      if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx-x)>.1||Math.abs(dy-y)>.1||x<0||y<0||x+w>cols||y+h>rows)return null;
      for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){if(used[j][i])return null;used[j][i]=true;}
    }
    for(let y=0;y<=rows-item.height;y++)for(let x=0;x<=cols-item.width;x++){
      let free=true;for(let j=y;j<y+item.height;j++)for(let i=x;i<x+item.width;i++)if(used[j][i])free=false;
      if(free)return {left:box.left+x*cellX,top:box.top+y*cellY,width:item.width*cellX,height:item.height*cellY};
    }
    return null;
  }
  function repairBlock(message) {
    if(state.repairTx){state.repairTx.blocked=true;state.repairTx.problem=message;}
    let acknowledged=false;
    try { acknowledged=repairAcknowledge(true); } catch { /* Mantener la pieza protegida si la lectura falla. */ }
    if (acknowledged) { state.message='Reparación aplazada: '+message+' Pieza verificada en su ranura; continúo con las demás tareas.';log(state.message,'warn');save();return; }
    state.message='Reparación sin confirmar: '+message+' Pauso las demás tareas hasta recuperar la pieza.'; log(state.message,'warn'); save();
  }
  function repairRestore(message) { state.repairTx.stage='restore';state.repairTx.reason=message;state.repairTx.at=Date.now();save();return true; }
  function repairAcknowledge(allowRunning=false) {
    const tx=state.repairTx;
    if (!tx?.blocked || (state.running && !allowRunning) || mod!=='overview' || !mainGladiatorSelected() || (params.has('doll')&&!['0','1'].includes(params.get('doll'))) || !/^(?:[2-9]|1[01])$/.test(String(tx.slot||''))) return false;
    const target=document.querySelector('#char > .ui-droppable[data-container-number="'+tx.slot+'"]');
    const item=repairItem(target?.querySelector('[data-tooltip][data-basis]'));
    const originalUnchanged=tx.stage==='workbench' && tx.problem==='Pieza original no identificable en baúl III.' && validItemHash(tx.item?.hash) && item?.hash===tx.item.hash && Number.isSafeInteger(tx.item.refinementValue) && Number.isSafeInteger(tx.item.refinementMax) && tx.item.refinementMax>0 && item?.refinementValue===tx.item.refinementValue && item?.refinementMax===tx.item.refinementMax;
    if(!item || !repairSame(item,tx.item) || (item.refinement!==100 && !originalUnchanged)) return false;
    state.repairTx=null;state.repairNextAt=Date.now()+300000;state.message='Pieza comprobada en su ranura; reparación pendiente resuelta.';log(state.message,'success');save();return true;
  }
  function repairBagReady(bag,inv,expected=null) {
    const now=Date.now();
    const selected=bag.classList.contains('current');
    const loading=state.repairBagSwitchAt && now-state.repairBagSwitchAt<5000;
    const entries=inv ? [...inv.querySelectorAll('.ui-draggable')] : [];
    // Traslado/re-equipamiento: una pieza única identificada en el contenedor
    // correcto prueba su ubicación aunque otro elemento tenga datos antiguos.
    const target=expected && validItemHash(expected.hash) ? entries.filter(item=>item.getAttribute('data-hash')===expected.hash) : [];
    const container=target.length===1 ? target[0].getAttribute('data-container-number') : null;
    // Crazy Addon puede dejar el atributo ausente tras recoger un paquete.
    // Solo admitirlo para la pieza reparada identificada por el hash guardado.
    const targetVerified=selected && target.length===1 && (container==='514' || (container===null && expected.allowMissingContainer===true)) && repairSame(repairItem(target[0]),expected.item);
    const stale=!inv || (!targetVerified && entries.some(item=>item.getAttribute('data-container-number')!=='514'));
    if (!selected || loading || stale) {
      if (!state.repairBagWaitAt) {state.repairBagWaitAt=now;save();}
      if (now-state.repairBagWaitAt>=30000) {delete state.repairBagWaitAt;delete state.repairBagSwitchAt;save();return null;}
      if (!selected && (!state.repairBagSwitchAt || now-state.repairBagSwitchAt>=5000)) {state.repairBagSwitchAt=now;save();bag.click();}
      return false;
    }
    if (state.repairBagSwitchAt || state.repairBagWaitAt) {delete state.repairBagSwitchAt;delete state.repairBagWaitAt;save();}
    return true;
  }
  let repairDiagnosticPhase='inicio';
  const REPAIR_STORAGE_TTL_MS = 30 * 60 * 1000;
  let repairStorageFetchInFlight = false;
  function repairItemMaterialKey(item) { return [item?.basis || '', item?.quality || '', item?.level || '', item?.name || ''].join('|'); }
  function repairShKey() {
    try {
      return (typeof params !== 'undefined' && params?.get?.('sh'))
        || new URL(document.querySelector('#mainmenu a[href*="sh="]')?.getAttribute?.('href') || '', location?.href).searchParams.get('sh')
        || new URL(location?.href).searchParams.get('sh')
        || '';
    } catch { return ''; }
  }
  function parseForgeStorageRepairTotals(doc) {
    const inp = doc?.querySelector?.('#remove-resource-amount');
    const raw = inp?.getAttribute?.('data-max');
    if (!raw) return null;
    let map;
    try { map = JSON.parse(raw); } catch { return null; }
    if (!map || typeof map !== 'object') return null;
    let stdTotal = 0, ceresTotal = 0;
    const sigParts = [];
    for (const [id, qObj] of Object.entries(map)) {
      if (!qObj || typeof qObj !== 'object') continue;
      const std = Math.max(0, Math.floor(Number(qObj['-1'] || 0) || 0));
      const ceres = Math.max(0, Math.floor(Number(qObj['0'] || 0) || 0));
      if (std > 0) { stdTotal += std; sigParts.push(id + ':-1=' + std); }
      if (ceres > 0) { ceresTotal += ceres; sigParts.push(id + ':0=' + ceres); }
    }
    sigParts.sort();
    return { stdTotal, ceresTotal, basicTotal: stdTotal + ceresTotal, hasBasic: (stdTotal + ceresTotal) > 0, sig: sigParts.join('|') || 'empty' };
  }
  function applyRepairStorageSnapshot(stock, now = Date.now()) {
    if (!stock || typeof stock !== 'object') return false;
    const curHost = typeof host === 'string' ? host : '';
    const curChar = typeof accountName === 'string' ? accountName : '';
    const prev = state.repairStorage;
    const sameOwner = prev && (!prev.host || prev.host === curHost) && (!prev.character || prev.character === curChar);
    if (sameOwner && prev.sig !== stock.sig && stock.basicTotal > (prev.basicTotal || 0)) {
      state.repairMissingMatByItem = {};
    }
    state.repairStorage = { host: curHost, character: curChar, at: now, ...stock };
    return true;
  }
  function repairTick() {
    repairDiagnosticPhase='inicio';
    let tx=state.repairTx; const now=Date.now();
    if (mod==='forge' && sub==='storage') {
      const stock=parseForgeStorageRepairTotals(document);
      if (stock) { applyRepairStorageSnapshot(stock, now); save(); }
    }
    if (!BUILD_CONFIG.modules.repair && !tx) return false;
    if (tx?.blocked) {
      if (repairAcknowledge(true)) return false;
      // Antes de pagar o enviar la pieza, comprobar una sola vez por minuto
      // si la pieza original ya está equipada; no repetir ningún movimiento.
      if (tx.stage==='workbench' && tx.problem==='Pieza original no identificable en baúl III.' && mod!=='overview' && now >= (tx.overviewCheckAt||0)) {
        const link=document.querySelector('#mainmenu a[href*="mod=overview"]'); let url;
        try { url=new URL(link?.getAttribute('href'),location.href); } catch { return false; }
        if (url.origin===location.origin && url.pathname==='/game/index.php' && url.searchParams.get('mod')==='overview' && !url.searchParams.has('doll') && navigation(link,'Comprobando si la pieza original ya está equipada.')) { tx.overviewCheckAt=now+60000; save(); return true; }
      }
      // Sólo reanudar etapas de lectura o previas al arrastre; nunca repetir
      // pagos, envíos o movimientos cuya confirmación esté pendiente.
      if (tx.problem==='Baúl III sin confirmar.' && ['workbench','search','find','collect','equip','restore'].includes(tx.stage) && now>=(tx.bagRecoveryAt||0)) {
        tx.blocked=false;tx.bagRecoveryAt=now+60000;tx.at=now;delete state.repairBagWaitAt;delete state.repairBagSwitchAt;
        state.message='Reintentando comprobar baúl III para completar reparación.';log(state.message,'warn');save();return true;
      }
      return false;
    }
    if (!tx) {
      if (now<(state.repairNextAt||0) || state.goldTx || state.smeltTx || state.pendingFight || state.pendingPve || state.pending) return false;
      repairDiagnosticPhase='saldo';
      if (!Number.isSafeInteger(goldBalance()) || goldBalance()<25000) {state.repairNextAt=now+300000;save();return false;}
      if (mod!=='overview' || (params.has('doll')&&!['0','1'].includes(params.get('doll')))) {
        const link=document.querySelector('#mainmenu a[href*="mod=overview"]'); let url;
        try {url=new URL(link?.getAttribute('href'),location.href);} catch {return false;}
        if (!visible(link)||url.origin!==location.origin||url.pathname!=='/game/index.php'||url.searchParams.get('mod')!=='overview'||url.searchParams.has('doll')||((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(url.searchParams).some(k=>!['mod','sh'].includes(k))) return false;
        return navigation(link,'Revisando refinamiento del personaje.');
      }
      repairDiagnosticPhase='personaje'; const selection=selectMainGladiator();
      if (selection==='unavailable') {state.repairNextAt=now+300000;state.message='No se puede verificar el gladiador; reparación aplazada.';save();return false;}
      if (selection!=='ready') return true;
      repairDiagnosticPhase='baúl'; const bag=document.querySelector('#inventory_nav a[data-bag-number="514"]'), inv=document.querySelector('#inv');
      if (!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv) {state.repairNextAt=now+3600000;save();return false;}
      const bagReady=repairBagReady(bag,inv);
      if (bagReady!==true) {if(bagReady===null){state.repairNextAt=now+300000;state.message='Baúl III sin confirmar; reparación aplazada.';save();return false;}return true;}
      repairDiagnosticPhase='equipo'; const equipped=[...(document.querySelectorAll?.('#char > .ui-droppable[data-container-number] > [data-tooltip][data-basis]')||[])].map(repairItem).filter(Boolean);
      const damaged=equipped.filter(x=>x.refinement<=50 && /^[2-9]$|^1[01]$/.test(x.el.parentElement?.getAttribute('data-container-number')||''));
      if (!damaged.length) {state.repairNextAt=now+300000;save();return false;}
      const curHost=typeof host==='string'?host:''; const curChar=typeof accountName==='string'?accountName:'';
      const rs=state.repairStorage;
      const storageFresh=Boolean(rs && (!rs.host || rs.host===curHost) && (!rs.character || rs.character===curChar) && Number.isFinite(rs.at) && now>=rs.at && now-rs.at<REPAIR_STORAGE_TTL_MS);
      const activeSig=storageFresh ? (rs.sig || '') : '';
      const skipMap=state.repairMissingMatByItem && typeof state.repairMissingMatByItem==='object' ? state.repairMissingMatByItem : {};
      const choice=damaged.find(x=>{
        const entry=skipMap[repairItemMaterialKey(x)];
        return !(entry && Number.isFinite(entry.until) && entry.until>now && (!activeSig || !entry.sig || entry.sig===activeSig));
      });
      if (!choice) {state.repairNextAt=now+1800000;state.message='Reparación aplazada: faltan materiales estándar o Ceres para las piezas dañadas.';save();return false;}
      if (!storageFresh && typeof fetch==='function' && typeof DOMParser==='function') {
        const sh=repairShKey();
        if (sh && !repairStorageFetchInFlight && now>=(state.repairStorageFetchRetryAt||0)) {
          repairStorageFetchInFlight=true;
          state.repairStorageFetchRetryAt=now+15000;
          fetch('/game/index.php?mod=forge&submod=storage&sh='+encodeURIComponent(sh),{credentials:'same-origin'})
            .then(res=>res.ok?res.text():'')
            .then(html=>{
              if (!html) return;
              const doc=new DOMParser().parseFromString(html,'text/html');
              const stock=parseForgeStorageRepairTotals(doc);
              if (stock) { applyRepairStorageSnapshot(stock, Date.now()); delete state.repairStorageFetchRetryAt; save(); }
            })
            .catch(()=>{})
            .finally(()=>{ repairStorageFetchInFlight=false; });
          save();return false;
        }
      }
      if (storageFresh && !rs.hasBasic) {state.repairNextAt=now+1800000;state.message='Reparación omitida: sin materiales estándar ni Ceres en el horreum.';log(state.message,'info');save();return false;}
      repairDiagnosticPhase='espacio'; const freeRect=repairFreeRect(inv,choice);
      if(!freeRect){state.repairNextAt=now+300000;state.message='Sin espacio verificable para reparar en baúl III; lo intentaré después.';save();return false;}
      const slot=choice.el.parentElement.getAttribute('data-container-number');
      tx=state.repairTx={stage:'unequip',at:now,slot,item:{name:choice.name,hash:choice.hash,basis:choice.basis,quality:choice.quality,level:choice.level,owner:choice.owner,width:choice.width,height:choice.height,refinementValue:choice.refinementValue,refinementMax:choice.refinementMax},actionAt:now};
      state.message='Retirando equipo para reparar: '+choice.name;log(state.message,'action');save();
      if (!dragFood(choice.el,{getBoundingClientRect:()=>freeRect})) repairBlock('No se pudo iniciar el traslado al baúl III.'); return true;
    }
    const fail=(message)=>{repairBlock(message);return true;};
    if (!Number.isFinite(tx.at)||now-tx.at>180000) return tx.stage==='workbench' ? repairRestore('Tiempo agotado antes de presentar pieza; restaurando.') : fail('Tiempo agotado con pieza pendiente.');
    const bag=document.querySelector('#inventory_nav a[data-bag-number="514"]'),inv=document.querySelector('#inv');
    const bagItems=()=>inv?[...inv.querySelectorAll('[data-tooltip][data-basis]')].map(repairItem).filter(Boolean):[];
    if (mod==='overview' && ['unequip','equip','verifyEquip','restore','verifyRestore'].includes(tx.stage)) {
      const selection=selectMainGladiator();
      if (selection==='unavailable') return fail('No se puede verificar el gladiador seleccionado.');
      if (selection!=='ready') return true;
    }
    if (tx.stage==='unequip') {
      if (!visible(bag)||!bag.classList.contains('current')||!inv) return true;
      const found=bagItems().filter(x=>x.hash===tx.item.hash && repairSame(x,tx.item));
      const slot=document.querySelector('#char > .ui-droppable[data-container-number="'+tx.slot+'"]');
      if(found.length===1 && slot && !slot.querySelector('[data-basis]')) {tx.stage='workbench';tx.at=now;save();return true;}
      if(now-tx.actionAt>20000)return fail('Traslado al baúl III sin confirmar.');return true;
    }
    if (['workbench','preview','rent','resources','cancel','confirmCancel','awaitCancel','start','crafting','package','awaitPackage'].includes(tx.stage)) {
      if(mod!=='forge'||sub!=='workbench') {
        if(smeltNav('#mainmenu a[href*="submod=workbench"],#mainnav a[href*="submod=workbench"]','forge','workbench','Abriendo banco de trabajo.')) {tx.at=now;save();return true;}
        if(smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]','map','city','Abriendo ciudad para el banco de trabajo.')) {tx.at=now;save();return true;}
        if(now-tx.at>25000) return tx.stage==='workbench' ? repairRestore('Banco de trabajo no disponible.') : fail('Banco de trabajo no disponible.');
        return true;
      }
      const slots=[...document.querySelectorAll('#forge_nav > div')],active=slots.findIndex(x=>x.classList.contains('tabActive'));
      if(slots.length!==6||active<0)return true;
      if(tx.stage==='workbench') {
        if(!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv)return true;
        // Aún no se ha enviado pieza ni pago al banco. Intentar devolverla a
        // su ranura original, con las mismas comprobaciones de identidad.
        {const ready=repairBagReady(bag,inv,{hash:tx.item.hash,item:tx.item});if(ready===null)return repairRestore('Baúl III sin confirmar en banco de trabajo.');if(!ready)return true;}
        const item=bagItems().filter(x=>x.hash===tx.item.hash&&repairSame(x,tx.item));
        if(item.length!==1)return fail('Pieza original no identificable en baúl III.');
        const free=slots.findIndex(x=>x.classList.contains('forge_closed'));if(free<0)return repairRestore('No hay hueco libre en el banco de trabajo.');
        tx.slotIndex=free;if(active!==free){slots[free].click();return true;}
        const target=document.querySelector('#slot-closed #itembox');if(!visible(target)||target.querySelector('[data-basis]'))return repairRestore('Casilla de reparación no verificable.');
        tx.stage='preview';tx.actionAt=now;tx.at=now;save();if(!dragFood(item[0].el,target))return fail('No se pudo presentar la pieza.');return true;
      }
      if(tx.stage==='preview') {
        const preview=repairItem(document.querySelector('#slot-closed #itembox [data-basis]'));
        if(!preview||preview.hash!==tx.item.hash||!repairSame(preview,tx.item)){if(now-tx.actionAt>20000)return fail('Vista previa de pieza no confirmada.');return true;}
        const pay=document.querySelector('#slot-closed [data-rent="2"]'), cost=parseGold(pay?.textContent), balance=goldBalance();
        if(!visible(pay)||!pay.querySelector('.icon_gold')||pay.querySelector('.icon_rubies')||!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger(balance)||balance-cost<20000)return repairRestore('Coste en oro o reserva no verificable.');
        tx.stage='rent';tx.at=now;tx.actionAt=now;tx.cost=cost;tx.balance=balance;save();pay.click();return true;
      }
      if(tx.stage==='rent') {
        if(active===tx.slotIndex && slots[active].classList.contains('forge_opened') && goldBalance()===tx.balance-tx.cost){tx.stage='resources';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Pago del banco sin confirmar.');return true;
      }
      if(tx.stage==='resources') {
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_opened'))return fail('Hueco de reparación inesperado.');
        const sel=document.querySelector('#resource-quality'),btn=document.querySelector('#storage-to-warehouse');
        if(!sel||!visible(btn)){if(!Number.isSafeInteger(tx.item.refinementValue))return fail('Crazy Addon o selector de recursos no disponible.');tx.stage='cancel';tx.reason='Falta Crazy Addon o selector de recursos.';tx.at=now;save();return true;}
        const safeOptions=[...sel.options].filter(o=>['-1','0'].includes(o.value));
        if(safeOptions.length!==2||safeOptions.some(o=>!/\(\d+\/\d+\)/.test(o.textContent))){if(now-tx.at>20000)return fail('Disponibilidad de recursos sin confirmar.');return true;}
        const option=[...sel.options].find(o=>['-1','0'].includes(o.value)&&/\((\d+)\/(\d+)\)/.test(o.textContent)&&(()=>{const m=o.textContent.match(/\((\d+)\/(\d+)\)/);return Number(m[2])>0&&Number(m[1])>=Number(m[2]);})());
        if(!option){if(!Number.isSafeInteger(tx.item.refinementValue))return fail('Refinamiento original no registrado.');tx.missingMaterials=true;tx.stage='cancel';tx.reason='Faltan recursos estándar o Ceres suficientes.';tx.at=now;save();return true;}
        sel.value=option.value;if(!['-1','0'].includes(sel.value))return fail('Calidad de recursos no verificable.');
        tx.stage='start';tx.at=now;tx.actionAt=now;tx.resourceQuality=sel.value;save();btn.click();return true;
      }
      if(tx.stage==='cancel') {
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_opened'))return fail('Ranura de cancelación no verificable.');
        const cancel=document.querySelector('#slot-opened #forge_cancel_lease');
        if(!visible(cancel)||cancel.textContent.trim()!=='Cancelar')return fail('Cancelación no disponible.');
        tx.stage='confirmCancel';tx.at=now;tx.actionAt=now;save();cancel.click();return true;
      }
      if(tx.stage==='confirmCancel') {
        const dialog=document.querySelector('#blackoutDialogForgeCancel'),confirm=document.querySelector('#linkForgeCancel');
        if(!visible(dialog)||!visible(confirm)){if(now-tx.actionAt>20000)return fail('Confirmación de cancelación no disponible.');return true;}
        const confirmLabel=(confirm.value||confirm.textContent||'').trim();
        const dialogText=String(dialog.textContent||'').normalize('NFKC');
        const safeText=/(?:recibirás de vuelta todos los objetos|¿?seguro que quieres cancelar el proceso\??)/i.test(dialogText) && !/rub[ií]|diamant|premium|reducir tiempo/i.test(dialogText);
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_opened')||!safeText||!/^s[ií]$/i.test(confirmLabel))return fail('Confirmación de cancelación ambigua.');
        tx.stage='awaitCancel';tx.at=now;tx.actionAt=now;tx.cancelled=true;save();confirm.click();return true;
      }
      if(tx.stage==='awaitCancel') {
        if(active===tx.slotIndex&&slots[active].classList.contains('forge_closed')){tx.stage='search';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Cancelación sin confirmar.');return true;
      }
      if(tx.stage==='start') {
        const start=document.querySelector('#slot-opened #forge_start');
        if(!visible(start)||start.classList.contains('disabled')){if(now-tx.actionAt>20000)return fail('Carga de recursos sin confirmar.');return true;}
        // GCA reconstruye el selector tras cargar; la opción visible puede volver
        // a estándar aunque se hayan solicitado materiales Ceres.
        if(!['-1','0'].includes(tx.resourceQuality))return fail('Calidad de recursos solicitada no verificable.');
        const finalRefinement=parseGold(document.querySelector('#forge_refinement_base')?.textContent);
        if(!document.querySelector('#content')?.textContent.includes(tx.item.name)||!Number.isSafeInteger(tx.item.refinementMax)||tx.item.refinementMax<=0||finalRefinement!==tx.item.refinementMax)return fail('Refinamiento final o pieza no verificables.');
        tx.stage='crafting';tx.at=now;tx.actionAt=now;save();start.click();return true;
      }
      if(tx.stage==='crafting') {
        if(active!==tx.slotIndex){slots[tx.slotIndex]?.click();return true;}
        if(slots[active].classList.contains('forge_finished-succeeded')){tx.stage='package';tx.at=now;save();return true;}
        if(slots[active].classList.contains('forge_crafting')) { if(now-tx.actionAt>10000 && now-(tx.refreshedAt||0)>15000){const link=document.querySelector('#mainmenu a[href*="submod=workbench"],#mainnav a[href*="submod=workbench"]');if(navigation(link,'Comprobando reparación.')){tx.refreshedAt=now;tx.at=now;save();}} return true; }
        if(now-tx.actionAt>20000)return fail('Inicio de reparación sin confirmar.');return true;
      }
      if(tx.stage==='package') {
        const send=document.querySelector('#slot-finished-succeeded #forge_lootbox');
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_finished-succeeded')||!visible(send)||send.textContent.trim()!=='Enviar en forma de paquete')return fail('Envío de la pieza reparada no verificable.');
        tx.stage='awaitPackage';tx.at=now;tx.actionAt=now;save();send.click();return true;
      }
      if(tx.stage==='awaitPackage') {
        if(active!==tx.slotIndex){slots[tx.slotIndex]?.click();return true;}
        if(slots[active]?.classList.contains('forge_closed')){tx.stage='search';tx.at=now;save();return true;}
        if(slots[active]?.classList.contains('forge_finished-succeeded')){tx.stage='package';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Envío al paquete sin confirmar.');return true;
      }
    }
    if(tx.stage==='search' || tx.stage==='find' || tx.stage==='collect') {
      if(mod!=='packages') {if(!smeltNav('#menue_packages','packages',null,'Buscando pieza reparada en paquetes.') && now-tx.at>25000)return fail('No se pudieron abrir los paquetes.');return true;}
      if(!visible(bag)||!inv||!document.querySelector('#packages'))return true;
      {const expected=tx.stage==='collect' && validItemHash(tx.newHash)?{hash:tx.newHash,item:tx.item,allowMissingContainer:true}:null;const ready=repairBagReady(bag,inv,expected);if(ready===null)return fail('Baúl III sin confirmar.');if(!ready)return true;}
      const packages=document.querySelector('#packages');
      if(tx.stage==='collect') {
        const found=bagItems().filter(x=>x.hash===tx.newHash&&repairSame(x,tx.item));
        if(found.length===1 && ![...packages.querySelectorAll('[data-hash]')].some(e=>e.getAttribute('data-hash')===tx.newHash)){tx.stage='equip';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Recepción de pieza sin confirmar.');return true;
      }
      if(tx.stage==='search') {
        if(!tx.packageFilter)tx.packageFilter=packageSearchPlan(tx.item);
        const form=document.querySelector('#pf'),input=form?.querySelector('input[name="qry"]'),filter=form?.querySelector('select[name="f"]'),quality=form?.querySelector('select[name="fq"]'),submit=form?.querySelector('[type="submit"]');let u;
        try{u=new URL(form?.getAttribute('action'),location.href);}catch{}
        if(!u||u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('submod')!=='search'||String(form.method).toLowerCase()!=='post'||!input||!filter||!quality||!visible(submit))return fail('Filtro de paquetes no verificable.');
        input.value=tx.packageFilter.query;filter.value=tx.packageFilter.type;quality.value='-1';if(filter.value!==tx.packageFilter.type||quality.value!=='-1')return fail('Filtro de paquetes no disponible.');
        tx.stage='find';tx.searchRequestedAt=now;tx.at=now;tx.loadedAt=0;tx.scan={pages:[],matches:[],fingerprints:{}};save();submit.click();return true;
      }
      if(!tx.packageFilter){tx.stage='search';tx.at=now;save();return true;}
      if(params.get('f')!==tx.packageFilter.type||params.get('fq')!=='-1'||params.get('qry')!==tx.packageFilter.query||params.getAll('page').length>1){if(tx.searchRequestedAt && now-tx.searchRequestedAt<15000)return true;return fail('Filtro o página de paquetes ambiguos.');}
      if(tx.searchRequestedAt){delete tx.searchRequestedAt;save();}
      if(!tx.loadedAt){tx.loadedAt=now;tx.at=now;save();return true;} if(now-tx.loadedAt<5000)return true;
      const page=Number(params.get('page')||'1'),scan=tx.scan,listed=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(visible);
      if(!scan||!Number.isSafeInteger(page)||page<1||page>100)return fail('Paginación de paquetes no verificable.');
      const matches=listed.map(repairItem).filter(x=>x&&(tx.cancelled?x.refinementValue===tx.item.refinementValue&&x.refinementMax===tx.item.refinementMax:x.refinement===100)&&repairSame(x,tx.item)&&/^Banco de trabajo\b/i.test((x.el.closest('.packageItem')?.textContent||'').trim()));
      const go=n=>{let u;try{u=new URL(location.href);}catch{return false;}if(u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('f')!==tx.packageFilter.type||u.searchParams.get('fq')!=='-1'||u.searchParams.get('qry')!==tx.packageFilter.query||((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!['mod','f','fq','qry','sh','page'].includes(k))||n<1||n>100)return false;const key='repair:'+tx.packageFilter.type+':'+tx.packageFilter.query+':'+page+':'+n;if(tx.readNav?.key===key){if(Date.now()-tx.readNav.at<15000)return true;delete tx.readNav;save();return false;}tx.readNav={key,at:Date.now()};u.searchParams.delete('page');u.searchParams.set('page',String(n));tx.loadedAt=0;tx.at=Date.now();save();location.assign(u.href);return true;};
      if(!scan.complete){
        const expected=scan.pages.length ? scan.pages.at(-1)+1 : 1;
        if(page!==expected){if(!go(expected))return fail('No se pudo abrir la página necesaria.');return true;}
        const fp=listed.map(e=>e.getAttribute('data-hash')).filter(validItemHash).sort().join('|');
        if(fp&&Object.entries(scan.fingerprints).some(([p,v])=>Number(p)!==page&&v===fp))return fail('Página de paquetes repetida.');
        if(fp)scan.fingerprints[page]=fp;
        for(const x of matches){if(scan.matches.some(m=>m.hash===x.hash))return fail('Pieza reparada ambigua.');scan.matches.push({hash:x.hash,page});}
        scan.pages.push(page);save();
        // Priorizar la primera coincidencia bajo el orden reciente observado.
        // No se ha verificado el orden para todas las duraciones de paquete.
        if(scan.matches.length>1)return fail('Pieza reparada ambigua en la página actual.');
        if(scan.matches.length===1){scan.complete=true;save();}
        const next=document.querySelector('.paging_right_step');
        if(!scan.complete && visible(next)){if(page>=100||!go(page+1))return fail('No se pudo abrir la siguiente página de la pieza reparada.');return true;}
        if(scan.matches.length===0&&tx.packageFilter.optimized){tx.packageFilter=packageBroadPlan(tx.item);tx.stage='search';tx.at=now;save();return true;}
        if(scan.matches.length!==1)return fail('No se identificó una pieza reparada única.');scan.complete=true;save();
      }
      const found=scan.matches[0];if(page!==found.page){if(!go(found.page))return fail('No se pudo volver a la pieza reparada.');return true;}
      const item=matches.find(x=>x.hash===found.hash);if(matches.length!==1||!item||!item.el.hasAttribute('data-gca-flag_double-click-event')||!repairFreeRect(inv,tx.item)||bagItems().some(x=>x.hash===found.hash))return fail('Pieza o espacio del baúl III ambiguos antes de recoger.');
      tx.stage='collect';tx.newHash=found.hash;tx.at=now;tx.actionAt=now;save();item.el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));return true;
    }
    if(['equip','verifyEquip','restore','verifyRestore'].includes(tx.stage)) {
      if(mod!=='overview'||(params.has('doll')&&!['0','1'].includes(params.get('doll')))){if(!smeltNav('#mainmenu a[href*="mod=overview"]','overview',null,'Volviendo al personaje para equipar.')&&now-tx.at>25000)return fail('No se pudo abrir el personaje.');return true;}
      if(!visible(bag)||!inv)return true;
      const target=document.querySelector('#char > .ui-droppable[data-container-number="'+tx.slot+'"]');
      if(!target)return fail('Ranura original no verificable.');
      const equipped=repairItem(target.querySelector('[data-tooltip][data-basis]'));
      if(tx.stage==='verifyRestore'){
        if(equipped&&equipped.hash===tx.item.hash&&repairSame(equipped,tx.item)&&!bagItems().some(x=>x.hash===tx.item.hash)){
          if(equipped.refinement===100){state.repairTx=null;state.repairNextAt=now;state.message='Pieza reparada y equipada: '+tx.item.name;log(state.message,'success');save();return true;}
          const noMatOrGca = /Faltan recursos|Crazy Addon/i.test(tx.reason || '');
          const missingMat = tx.missingMaterials===true || /Faltan recursos/i.test(tx.reason || '');
          if (missingMat) {
            state.repairMissingMatByItem = state.repairMissingMatByItem && typeof state.repairMissingMatByItem==='object' ? state.repairMissingMatByItem : {};
            state.repairMissingMatByItem[repairItemMaterialKey(tx.item)] = { until: now + 14400000, sig: state.repairStorage?.sig || '' };
          }
          const hasOtherDamaged = missingMat && [...(document.querySelectorAll?.('#char > .ui-droppable[data-container-number] > [data-tooltip][data-basis]')||[])].map(repairItem).filter(Boolean).some(x=>{
            const slot=x.el.parentElement?.getAttribute('data-container-number')||'';
            const k=repairItemMaterialKey(x);
            const entry=state.repairMissingMatByItem?.[k];
            return x.refinement<=50 && /^[2-9]$|^1[01]$/.test(slot) && k!==repairItemMaterialKey(tx.item) && !(entry && Number.isFinite(entry.until) && entry.until>now);
          });
          state.repairTx=null;state.repairNextAt=now+(noMatOrGca?(hasOtherDamaged?300000:14400000):300000);state.message='Pieza original reequipada; '+(tx.reason||'reparación aplazada.');log(state.message,'warn');save();return true;
        }
        if(now-tx.actionAt>20000)return fail('Reequipamiento original sin confirmar.');return true;
      }
      if(tx.stage==='verifyEquip'){
        if(equipped&&equipped.hash===tx.newHash&&(tx.cancelled?equipped.refinementValue===tx.item.refinementValue&&equipped.refinementMax===tx.item.refinementMax:equipped.refinement===100)&&repairSame(equipped,tx.item)&&!bagItems().some(x=>x.hash===tx.newHash)){const noMatOrGca=tx.cancelled&&/Faltan recursos|Crazy Addon/i.test(tx.reason||'');const missingMat=tx.cancelled&&(tx.missingMaterials===true||/Faltan recursos/i.test(tx.reason||''));if(missingMat){state.repairMissingMatByItem=state.repairMissingMatByItem&&typeof state.repairMissingMatByItem==='object'?state.repairMissingMatByItem:{};state.repairMissingMatByItem[repairItemMaterialKey(tx.item)]={until:now+14400000,sig:state.repairStorage?.sig||''};}const hasOtherDamaged=missingMat&&[...(document.querySelectorAll?.('#char > .ui-droppable[data-container-number] > [data-tooltip][data-basis]')||[])].map(repairItem).filter(Boolean).some(x=>{const slot=x.el.parentElement?.getAttribute('data-container-number')||'';const k=repairItemMaterialKey(x);const entry=state.repairMissingMatByItem?.[k];return x.refinement<=50&&/^[2-9]$|^1[01]$/.test(slot)&&k!==repairItemMaterialKey(tx.item)&&!(entry&&Number.isFinite(entry.until)&&entry.until>now);});state.repairTx=null;state.repairNextAt=tx.cancelled?now+(noMatOrGca?(hasOtherDamaged?300000:14400000):300000):now;state.message=tx.cancelled?'Pieza recuperada y equipada; '+tx.reason:'Pieza reparada y equipada: '+tx.item.name;log(state.message,tx.cancelled?'warn':'success');save();return true;}
        if(now-tx.actionAt>20000)return fail('Reequipamiento sin confirmar.');return true;
      }
      {const hash=tx.stage==='equip'?tx.newHash:tx.stage==='restore'?tx.item?.hash:null;const ready=repairBagReady(bag,inv,hash?{hash,item:tx.item,allowMissingContainer:tx.stage==='equip'}:null);if(ready===null)return fail('Baúl III sin confirmar.');if(!ready)return true;}
      if(tx.stage==='restore'&&equipped&&repairSame(equipped,tx.item)&&!bagItems().some(x=>repairSame(x,tx.item))){state.repairTx=null;state.repairNextAt=now+300000;state.message='Pieza original ya equipada; reparación aplazada.';log(state.message,'warn');save();return true;}
      if(equipped||target.querySelector('[data-basis]'))return fail('Ranura original ocupada.');
      if(tx.stage==='restore'){
        const original=bagItems().filter(x=>x.hash===tx.item.hash&&repairSame(x,tx.item));
        if(original.length!==1)return fail('Pieza original no identificable para restaurar.');
        tx.stage='verifyRestore';tx.at=now;tx.actionAt=now;save();if(!dragFood(original[0].el,target))return fail('No se pudo restaurar la pieza original.');return true;
      }
      const candidates=bagItems().filter(x=>x.hash===tx.newHash&&(tx.cancelled?x.refinementValue===tx.item.refinementValue&&x.refinementMax===tx.item.refinementMax:x.refinement===100)&&repairSame(x,tx.item));
      if(candidates.length!==1)return fail('Pieza reparada no identificable en baúl III.');
      tx.stage='verifyEquip';tx.at=now;tx.actionAt=now;save();if(!dragFood(candidates[0].el,target))return fail('No se pudo intentar equipar la pieza.');return true;
    }
    return fail('Etapa de reparación desconocida.');
  }
  function safeRepairTick() {
    try { return repairTick(); } catch (error) {
      const kind=/^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
      if (!state.repairTx) {
        state.repairNextAt=Date.now()+300000;
        state.message='Reparación aplazada por '+kind+' ('+repairDiagnosticPhase+') antes de mover ninguna pieza.';
        log(state.message,'warn');save();return false;
      }
      const stage=/^[A-Za-z]+$/.test(state.repairTx.stage || '') ? state.repairTx.stage : 'desconocida';
      repairBlock('Error interno ('+kind+', etapa '+stage+'); ubicación de la pieza sin confirmar.');return true;
    }
  }
  const AUCTION_TEAM_BOTS = ['cassiusferox','cassianvesper','huginnrr','prefectacilius','carrazerafan','fancarrazera','curioumbrius','carrazera1','carrazera2','magichuanca','carrazera','dreddy','el_chino[aaj]','primusflavius'];
  const ALLIANCE_ROSTER_TTL_MS = 60 * 60 * 1000;
  let allianceRosterFetchInFlight = false;
  function normalizeBidderName(raw) {
    return String(raw || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es');
  }
  function hasExactBidderName(lowerText, name) {
    if (!name) return false;
    const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(?:^|[^a-z0-9_\\[])' + escaped + '(?:$|[^a-z0-9_\\]])', 'i').test(lowerText);
  }
  function parseAllianceRosterFromDoc(doc) {
    if (!doc?.querySelector?.('#content')) return null;
    const links = [...doc.querySelectorAll('#content table a[href*="mod=player"], #content a[href*="mod=player"]')];
    const seen = new Set();
    const members = [];
    for (const a of links) {
      const n = normalizeBidderName(a.textContent);
      if (n && !seen.has(n)) { seen.add(n); members.push(n); }
    }
    const bodyText = doc.querySelector('#content')?.textContent || '';
    if (!members.length && !/alianza|miembros|fundar alianza/i.test(bodyText) && !doc.querySelector('#mainmenu a[href*="mod=guild"]')) return null;
    return members;
  }
  function getAuctionTeamNames(selfLower) {
    const out = new Set();
    for (const b of AUCTION_TEAM_BOTS) { const n = normalizeBidderName(b); if (n && n !== selfLower) out.add(n); }
    const r = state.allianceRoster;
    const curHost = typeof host === 'string' ? host : '';
    const curChar = typeof accountName === 'string' ? accountName : '';
    if (r && Array.isArray(r.members) && (!r.host || r.host === curHost) && (!r.character || r.character === curChar)) {
      for (const m of r.members) { const n = normalizeBidderName(m); if (n && n !== selfLower) out.add(n); }
    }
    return out;
  }
  function isTeamBidderMatch(form, lowerText, selfLower, teamNames) {
    const playerLinks = form?.querySelectorAll ? [...form.querySelectorAll('a[href*="mod=player"]')] : [];
    const linkNames = playerLinks.map(a => normalizeBidderName(a.textContent)).filter(Boolean);
    for (const name of teamNames) {
      if (!name || name === selfLower) continue;
      if (linkNames.includes(name) || hasExactBidderName(lowerText, name)) return true;
    }
    return false;
  }
  const AUCTION_MERC_QUERIES = ['Antonius','Lucius'];
  const AUCTION_X5_DEFAULT_CYCLE_MS = 45 * 60 * 1000;
  const AUCTION_X5_MIN_CYCLE_MS = 35 * 60 * 1000;
  const AUCTION_X5_MAX_CYCLE_MS = 70 * 60 * 1000;
  function auctionConfig() {
    const c = BUILD_CONFIG.auction || {};
    return {
      antoniusLucius: c.antoniusLucius !== false,
      gaiusMarcellus: c.gaiusMarcellus === true,
      usableFood: c.usableFood !== false,
      usableLimit: Number.isInteger(c.usableLimit) && c.usableLimit > 0 ? c.usableLimit : 10,
      packageFoodLimit: Number.isInteger(c.packageFoodLimit) && c.packageFoodLimit >= 0 ? c.packageFoodLimit : 20,
      goldReserve: Number.isSafeInteger(c.goldReserve) && c.goldReserve >= 0 ? c.goldReserve : 50000,
    };
  }
  function auctionClockFor(ttype) {
    state.auctionClock = state.auctionClock && typeof state.auctionClock === 'object' ? state.auctionClock : {};
    const key = ttype === '3' ? '3' : '2';
    if (!state.auctionClock[key] || typeof state.auctionClock[key] !== 'object') {
      state.auctionClock[key] = { phase: null, phaseAt: 0, lastResetAt: 0, estimatedCycleMs: AUCTION_X5_DEFAULT_CYCLE_MS, nextExpectedEndAt: 0, usableBidsThisCycle: 0, bidIds: {}, sampleIds: [] };
    }
    return state.auctionClock[key];
  }
  function parseAuctionPhaseText(raw) {
    const t = String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    if (/muy\s+corto|very\s+short/.test(t)) return 'muy_corto';
    if (/\bcorto\b|\bshort\b/.test(t)) return 'corto';
    if (/\bmedio\b|\bmedium\b/.test(t)) return 'medio';
    if (/muy\s+largo|very\s+long/.test(t)) return 'muy_largo';
    if (/\blargo\b|\blong\b/.test(t)) return 'largo';
    return null;
  }
  function readAuctionPhase() {
    const direct = document.querySelector('.description_span_right')?.textContent;
    const parsed = parseAuctionPhaseText(direct);
    if (parsed) return parsed;
    const body = document.querySelector('#content')?.innerText || '';
    const m = body.match(/Tiempo restante de subastas:\s*([^\n]+)/i);
    return m ? parseAuctionPhaseText(m[1]) : null;
  }
  function updateAuctionClock(ttype, now = Date.now()) {
    const clock = auctionClockFor(ttype);
    const phase = readAuctionPhase();
    const ids = [...document.querySelectorAll('form[id^="auctionForm"] input[name="auctionid"]')].map(i => i.value).filter(Boolean).slice(0, 6);
    const prevPhase = clock.phase;
    const phaseReset = (prevPhase === 'muy_corto' || prevPhase === 'corto') && (phase === 'muy_largo' || phase === 'largo');
    const idReset = ids.length >= 3 && Array.isArray(clock.sampleIds) && clock.sampleIds.length >= 3 && !ids.some(id => clock.sampleIds.includes(id)) && (now - (clock.lastResetAt || 0) > 15 * 60 * 1000);
    if (phaseReset || idReset) {
      if (clock.lastResetAt > 0) {
        const observed = now - clock.lastResetAt;
        if (observed >= AUCTION_X5_MIN_CYCLE_MS && observed <= AUCTION_X5_MAX_CYCLE_MS) {
          clock.estimatedCycleMs = Math.round(((clock.estimatedCycleMs || AUCTION_X5_DEFAULT_CYCLE_MS) * 0.6) + (observed * 0.4));
        }
      }
      clock.lastResetAt = now;
      clock.nextExpectedEndAt = now + (clock.estimatedCycleMs || AUCTION_X5_DEFAULT_CYCLE_MS);
      clock.usableBidsThisCycle = 0;
      clock.bidIds = {};
      log('Nuevo ciclo de subasta x5 detectado (' + (ttype === '3' ? 'mercenarios' : 'gladiadores') + ').');
    }
    if (phase) {
      if (phase !== clock.phase) { clock.phase = phase; clock.phaseAt = now; }
      const remainingEstimate = phase === 'muy_corto' ? 4 * 60 * 1000 : phase === 'corto' ? 11 * 60 * 1000 : phase === 'medio' ? 22 * 60 * 1000 : phase === 'largo' ? 35 * 60 * 1000 : 45 * 60 * 1000;
      if (!clock.nextExpectedEndAt || clock.nextExpectedEndAt < now || phase === 'muy_corto' || phase === 'corto') {
        clock.nextExpectedEndAt = now + remainingEstimate;
      }
    }
    if (ids.length >= 3) clock.sampleIds = ids;
    return clock;
  }
  function auctionWatchUrgency(now = Date.now()) {
    if (!BUILD_CONFIG.modules.auction) return 'off';
    const clocks = ['2', '3'].map(k => state.auctionClock?.[k]).filter(Boolean);
    if (!clocks.length) return 'watch';
    for (const c of clocks) {
      if (c.phase === 'muy_corto') return 'snipe';
      if (c.nextExpectedEndAt > 0 && c.nextExpectedEndAt - now <= 5 * 60 * 1000 && c.nextExpectedEndAt - now >= -2 * 60 * 1000) return 'snipe';
    }
    for (const c of clocks) {
      if (c.phase === 'corto') return 'watch';
      if (c.nextExpectedEndAt > 0 && c.nextExpectedEndAt - now <= 12 * 60 * 1000) return 'watch';
    }
    return 'idle';
  }
  function bot24hConfig() {
    const c = BUILD_CONFIG.bot24hConfig || {};
    const valid = [8, 9, 4, 5, 2, 3, 1, 6];
    const cats = Array.isArray(c.categories) ? c.categories.map(Number).filter(x => valid.includes(x)) : [];
    const minBid = Number.isSafeInteger(Number(c.minBid)) && Number(c.minBid) >= 1 ? Number(c.minBid) : 1;
    const maxBid = Number.isSafeInteger(Number(c.maxBid)) && Number(c.maxBid) >= minBid ? Number(c.maxBid) : Math.max(minBid, 5000);
    return {
      minBid,
      maxBid,
      goldReserve: Number.isSafeInteger(Number(c.goldReserve)) && Number(c.goldReserve) >= 0 ? Number(c.goldReserve) : 2000,
      sellScrolls: c.sellScrolls !== false,
      claimGold: c.claimGold === true,
      categories: cats.length ? cats : valid,
    };
  }
  function auctionDue(now = Date.now()) {
    if (!BUILD_CONFIG.modules.auction && BUILD_CONFIG.bot24h !== true) return false;
    if (state.auctionTx) return true;
    const gold = goldBalance();
    const is24h = BUILD_CONFIG.bot24h === true;
    const reserve = is24h ? bot24hConfig().goldReserve : auctionConfig().goldReserve;
    const canScanChivato = !is24h && (auctionConfig().antoniusLucius || auctionConfig().gaiusMarcellus);
    if (!Number.isSafeInteger(gold) || (gold <= reserve && !canScanChivato)) return false;
    return now >= (state.auctionNextCheckAt || 0);
  }
  function auctionStatusSummary(now = Date.now()) {
    if (!BUILD_CONFIG.modules.auction) return '';
    const cfg = auctionConfig();
    const c2 = state.auctionClock?.['2'], c3 = state.auctionClock?.['3'];
    const phaseLabel = { muy_largo: 'Muy largo', largo: 'Largo', medio: 'Medio', corto: 'Corto', muy_corto: 'Muy corto' };
    const phase = phaseLabel[c3?.phase] || phaseLabel[c2?.phase] || 'Sin medir';
    const nextEnd = Math.min(...[c2?.nextExpectedEndAt, c3?.nextExpectedEndAt].filter(v => Number.isFinite(v) && v > now));
    const eta = Number.isFinite(nextEnd) ? ' · ~' + Math.max(1, Math.round((nextEnd - now) / 60000)) + ' min' : '';
    const used = c2?.usableBidsThisCycle || 0;
    return 'Subasta x5: ' + phase + eta + ' · Comida ' + used + '/' + cfg.usableLimit;
  }
  function auctionItemName(form, item) {
    try {
      const tip = JSON.parse(item?.getAttribute('data-tooltip') || 'null');
      const title = tip?.[0]?.[0]?.[0];
      if (typeof title === 'string' && title.trim()) return title.trim();
    } catch {}
    return (form?.textContent || '').trim().slice(0, 120);
  }
  function auctionPlanList(scanOnly = false) {
    if (BUILD_CONFIG.bot24h === true) {
      const cfg24 = bot24hConfig();
      const plan = [];
      for (const mode of ['2', '3']) {
        for (const category of cfg24.categories) plan.push({ mode, category, query: '', cheapest: true });
      }
      if (plan.length > 1) {
        const nameSeed = String((typeof accountName === 'string' && accountName) || BUILD_CONFIG.botId || '');
        let offset = 0;
        for (let i = 0; i < nameSeed.length; i++) offset = (offset * 31 + nameSeed.charCodeAt(i)) % plan.length;
        return [...plan.slice(offset), ...plan.slice(0, offset)];
      }
      return plan;
    }
    const cfg = auctionConfig();
    const lvl = Number((typeof document !== 'undefined' ? document.querySelector('#header_values_level')?.textContent || '' : '').replace(/\D/g, '')) || Number((typeof BUILD_CONFIG !== 'undefined' ? BUILD_CONFIG?.playerLevel : 0) || 0) || 0;
    const plan = [];
    if (cfg.antoniusLucius) {
      if (lvl > 0 && lvl < 30) {
        plan.push({ mode: '2', category: 0, query: 'Uróthiens' });
      } else if (lvl >= 30 && lvl < 70) {
        plan.push({ mode: '2', category: 0, query: 'Táliths' });
        plan.push({ mode: '3', category: 0, query: 'Táliths' });
      } else {
        plan.push({ mode: '2', category: 0, query: 'Antonius' });
        plan.push({ mode: '3', category: 0, query: 'Lucius' });
      }
    }
    if (cfg.gaiusMarcellus && (lvl === 0 || lvl >= 70)) {
      plan.push({ mode: '2', category: 0, query: 'Gaius' });
      plan.push({ mode: '3', category: 0, query: 'Marcelo' });
    }
    if (!scanOnly && cfg.usableFood) {
      const c2 = auctionClockFor('2');
      if ((c2.usableBidsThisCycle || 0) < cfg.usableLimit) plan.push({ mode: '2', category: 7, query: '' });
    }
    return plan;
  }
  function desiredAuctionLevel(levelSel, step) {
    if (!levelSel?.options?.length) return '';
    const opts = [...levelSel.options].map(o => ({ v: String(o.value), n: Number(o.value) })).filter(o => Number.isFinite(o.n));
    if (!opts.length) return String(levelSel.options[0].value);
    opts.sort((a, b) => a.n - b.n);
    const q = String(step.query || '').toLowerCase();
    const lvl = Number((typeof document !== 'undefined' ? document.querySelector('#header_values_level')?.textContent || '' : '').replace(/\D/g, '')) || Number((typeof BUILD_CONFIG !== 'undefined' ? BUILD_CONFIG?.playerLevel : 0) || 0) || 0;
    const prefixMin = q === 'lucius' ? 85 : q === 'marcelo' || q === 'marcellus' ? 85 : q === 'gaius' ? 90 : q === 'antonius' ? 93 : q === 'táliths' || q === 'taliths' ? 45 : q === 'uróthiens' || q === 'urothien' ? 25 : 0;
    const targetMin = prefixMin && lvl >= 100 && prefixMin >= 85 ? Math.min(lvl - 10, prefixMin + 10) : prefixMin;
    if (!targetMin) return opts[0].v;
    const eligible = opts.filter(o => o.n <= targetMin);
    return (eligible.length ? eligible[eligible.length - 1] : opts[0]).v;
  }
  function auctionNextInterval(urgency) {
    if (BUILD_CONFIG.bot24h === true) return 15000;
    return urgency === 'snipe' ? 25000 : urgency === 'watch' ? 150000 : 600000;
  }
  let auctionReservationPending = null;
  let auctionReservationPermit = null;
  let auctionReservationRetryAt = 0;
  function auctionTick(confirmOnly = false) {
    const now = Date.now();
    if ((!BUILD_CONFIG.modules.auction && BUILD_CONFIG.bot24h !== true && !state.auctionTx) || !ownerActive || !state.running || captcha() || !verified()) return false;
    const cfg = auctionConfig();
    const is24h = BUILD_CONFIG.bot24h === true;
    const cfg24 = is24h ? bot24hConfig() : null;
    const effectiveReserve = is24h ? cfg24.goldReserve : cfg.goldReserve;
    const tx = state.auctionTx;
    if (tx) {
      if (mod !== 'auction') {
        if (now - tx.at > 15000) { const clock=auctionClockFor(tx.mode);clock.unconfirmedBidIds=clock.unconfirmedBidIds || {};clock.unconfirmedBidIds[tx.id]=true;log('Puja de subasta sin confirmar (' + tx.name + '); no se repetirá.', 'warn'); state.auctionTx = null; save(); return false; }
        return false;
      }
      const clock = updateAuctionClock(tx.mode, now);
      const gold = goldBalance();
      const accepted = [...document.querySelectorAll('.message.success,.message_box_success,.notification.success,.success,#auction_status')].some(e => visible(e) && /puja|oferta|aceptad|más alta/i.test(e.textContent || ''));
      const form = [...document.querySelectorAll('form[id^="auctionForm"]')].find(f => f.querySelector('input[name="auctionid"]')?.value === tx.id);
      const ownWin = !!(form && /ya eres el mejor postor|eres el mayor postor|oferta más alta|tu puja/i.test(form.textContent || ''));
      const goldDropped = Number.isSafeInteger(gold) && Number.isSafeInteger(tx.beforeGold) && gold === tx.beforeGold - tx.amount;
      if (goldDropped || (accepted && ownWin)) {
        clock.bidIds = clock.bidIds || {};
        clock.bidIds[tx.id] = true;
        if (is24h) state.smeltNextAt = 0;
        if (tx.category === 7) clock.usableBidsThisCycle = (clock.usableBidsThisCycle || 0) + 1;
        log('Puja confirmada (' + (tx.category === 7 ? 'utilizable ' + clock.usableBidsThisCycle + '/' + cfg.usableLimit : (tx.mode === '3' ? 'mercenarios' : 'gladiadores')) + '): ' + tx.name + ' por ' + tx.amount + ' oro.', 'success');
        state.auctionTx = null; save(); return true;
      }
      if (now - tx.at > 15000) {
        log('Puja sin confirmar (' + tx.name + '); no se repetirá.', 'warn');
        clock.unconfirmedBidIds = clock.unconfirmedBidIds || {};
        clock.unconfirmedBidIds[tx.id] = true;
        state.auctionTx = null; save(); return false;
      }
      return true;
    }
    if (confirmOnly) return false;
    if (state.goldTx || state.repairTx || (state.smeltTx && !state.smeltTx.blocked) || state.foodBuyTx || state.npcFoodTx || state.pendingHeal) return false;
    const gold = goldBalance();
    const scanOnly = !is24h && (cfg.antoniusLucius || cfg.gaiusMarcellus) && (!Number.isSafeInteger(gold) || gold <= effectiveReserve);
    if (!scanOnly && (!Number.isSafeInteger(gold) || gold <= effectiveReserve || (is24h && gold < effectiveReserve + cfg24.minBid))) {
      if (is24h) { state.bot24hNeedGold = true; save(); return false; }
      state.auctionNextCheckAt = now + 180000; save(); return false;
    }
    if (now < (state.auctionNextCheckAt || 0)) return false;
    const plan = auctionPlanList(scanOnly);
    if (!plan.length) {
      state.auctionNextCheckAt = now + auctionNextInterval(auctionWatchUrgency(now));
      save(); return false;
    }
    if (mod !== 'auction') {
      const visibleLink = [...document.querySelectorAll('#gca_shortcuts_bar a[href*="mod=auction"], #mainmenu a[href*="mod=auction"]')].find(visible);
      if (visibleLink) { if (!navigation(visibleLink, 'Revisando subastas x5.')) return true; return true; }
      const hiddenLink = document.querySelector('#mainmenu a[href*="mod=auction"]');
      if (hiddenLink) {
        try {
          const u = new URL(hiddenLink.getAttribute('href'), location.href);
          if (u.origin === location.origin && u.pathname === '/game/index.php' && u.searchParams.get('mod') === 'auction') {
            if (now - (state.lastNavigationAt || 0) < 1500) return true;
            state.lastNavigationAt = now; state.message = 'Revisando subastas x5.'; save(); location.assign(u.href); return true;
          }
        } catch {}
      }
      state.auctionNextCheckAt = now + 120000; save(); return false;
    }
    const currentMode = params.get('ttype') === '3' ? '3' : '2';
    updateAuctionClock(currentMode, now);
    const stepIdx = Number.isInteger(state.auctionStep) && state.auctionStep >= 0 && state.auctionStep < plan.length ? state.auctionStep : 0;
    const step = plan[stepIdx];
    if (currentMode !== step.mode) {
      const tab = [...document.querySelectorAll('#mainnav a[href]')].find(a => {
        try { const u = new URL(a.href, location.href); return visible(a) && u.origin === location.origin && u.searchParams.get('mod') === 'auction' && ((u.searchParams.get('ttype') || '2') === step.mode); } catch { return false; }
      });
      if (!tab) { state.auctionNextCheckAt = now + 120000; save(); return false; }
      if (!navigation(tab, 'Abriendo subasta de ' + (step.mode === '3' ? 'mercenarios' : 'gladiadores') + '.')) return true;
      return true;
    }
    const filterForm = document.querySelector('form select[name="itemType"]')?.closest('form');
    const typeSel = filterForm?.querySelector('select[name="itemType"]');
    const levelSel = filterForm?.querySelector('select[name="itemLevel"]');
    const qualitySel = filterForm?.querySelector('select[name="itemQuality"]');
    const qryInput = filterForm?.querySelector('input[name="qry"]');
    const submitBtn = filterForm?.querySelector('input[type="submit"],button[type="submit"]');
    const currentType = Number(typeSel?.value);
    const wantedLevel = desiredAuctionLevel(levelSel, step);
    const currentLevel = levelSel ? String(levelSel.value) : '';
    const currentQuality = qualitySel ? String(qualitySel.value) : '-1';
    const currentQry = String(qryInput?.value || '').trim().toLowerCase();
    const wantedQry = String(step.query || '').trim().toLowerCase();
    if (currentType !== step.category || currentQry !== wantedQry || (qualitySel && currentQuality !== '-1') || (levelSel && wantedLevel && currentLevel !== wantedLevel)) {
      if (!filterForm || !typeSel || !submitBtn || !visible(submitBtn)) {
        state.auctionStep = (stepIdx + 1) % plan.length;
        state.auctionNextCheckAt = now + 60000; save(); return false;
      }
      if (state.auctionFilterAt && now - state.auctionFilterAt < 2500) return true;
      typeSel.value = String(step.category);
      if (levelSel && wantedLevel) levelSel.value = wantedLevel;
      if (qualitySel) qualitySel.value = '-1';
      if (qryInput) qryInput.value = step.query || '';
      state.auctionFilterAt = now; state.message = 'Filtrando subasta (' + (step.query || 'utilizables') + (wantedLevel ? ' · nv ' + wantedLevel : '') + ').'; save();
      submitBtn.click(); return true;
    }
    delete state.auctionFilterAt;
    const clock = auctionClockFor(step.mode);
    const selfLower = normalizeBidderName(accountName);
    const curHost = typeof host === 'string' ? host : '';
    const curChar = typeof accountName === 'string' ? accountName : '';
    const roster = state.allianceRoster;
    const hasRoster = Boolean(roster && (!roster.host || roster.host === curHost) && (!roster.character || roster.character === curChar) && Array.isArray(roster.members));
    const rosterStale = !hasRoster || !Number.isFinite(roster.at) || now < roster.at || (now - roster.at >= ALLIANCE_ROSTER_TTL_MS);
    if (rosterStale && typeof fetch === 'function' && typeof DOMParser === 'function') {
      let sh = '';
      try {
        sh = (typeof params !== 'undefined' && params?.get?.('sh'))
          || new URL(document.querySelector('#mainmenu a[href*="sh="]')?.getAttribute?.('href') || '', location?.href).searchParams.get('sh')
          || new URL(location?.href).searchParams.get('sh')
          || '';
      } catch {}
      if (sh && !allianceRosterFetchInFlight && now >= (state.allianceRosterFetchCooldownAt || 0)) {
        allianceRosterFetchInFlight = true;
        state.allianceRosterFetchCooldownAt = now + 15000;
        fetch('/game/index.php?mod=guild&submod=memberList&sh=' + encodeURIComponent(sh), { credentials: 'same-origin' })
          .then(res => res.ok ? res.text() : '')
          .then(html => {
            if (!html) return;
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const members = parseAllianceRosterFromDoc(doc);
            if (members !== null) {
              state.allianceRoster = { host: curHost, character: curChar, at: Date.now(), members };
              delete state.allianceRosterFetchCooldownAt;
              save();
            }
          })
          .catch(() => {})
          .finally(() => { allianceRosterFetchInFlight = false; });
        if (!hasRoster) { save(); return true; }
      }
    }
    const teamNames = getAuctionTeamNames(selfLower);
    if (state.auctionTeamReservations && typeof state.auctionTeamReservations === 'object') {
      for (const [key, until] of Object.entries(state.auctionTeamReservations)) if (!Number.isSafeInteger(until) || until <= now) delete state.auctionTeamReservations[key];
    }
    const forms = [...document.querySelectorAll('form[id^="auctionForm"]')];
    const spotted = [];
    const cheapCandidates = [];
    let hasUnaffordable24h = false;
    let picked = null;
    for (const form of forms) {
      const id = form.querySelector('input[name="auctionid"]')?.value || '';
      const bidBtn = form.querySelector('input[name="bid"]');
      const amount = Number(String(form.querySelector('input[name="bid_amount"]')?.value || '').replace(/\D/g, ''));
      const item = form.querySelector('[data-basis], [data-tooltip]');
      const rawName = auctionItemName(form, item);
      const text = (form.textContent || '').replace(/\s+/g, ' ');
      const lowerText = text.toLowerCase();
      const isPremium = Boolean(bidBtn && /rub[ií]|diamant|premium/i.test(bidBtn.outerHTML + ' ' + text));
      const ownBidText = /ya eres el mejor postor|eres el mayor postor|oferta más alta|tu puja/i.test(text) || hasExactBidderName(lowerText, selfLower);
      const isPlayerItem = Boolean(form.querySelector('a[href*="mod=player"]'));
      const isTeamBid = !ownBidText && (AUCTION_TEAM_BOTS.some(b => b !== selfLower && hasExactBidderName(lowerText, b)) || isTeamBidderMatch(form, lowerText, selfLower, teamNames));
      const wasOurBid = Boolean(clock.bidIds?.[id]);
      if (wasOurBid && !ownBidText && !isTeamBid && clock.bidIds) delete clock.bidIds[id];
      const isOwnBid = ownBidText;
      const canClickBid = Boolean(id && bidBtn && visible(bidBtn) && !bidBtn.disabled && Number.isSafeInteger(amount) && amount > 0);
      if (step.category === 0 && /\b(?:antonius|lucius|gaius|cayo|marcellus|marcelo|ichorus)\b/i.test(rawName)) {
        const hasGold = Number.isSafeInteger(gold) && Number.isSafeInteger(amount) && (gold - amount >= cfg.goldReserve);
        const bidStatus = isPremium ? 'premium' : isOwnBid ? 'own_bid' : isTeamBid ? 'team_bid' : isPlayerItem ? 'player_item' : !canClickBid ? 'unavailable' : !hasGold ? 'need_gold' : 'affordable';
        spotted.push({ id, name: rawName.slice(0, 70), kind: /\blucius\b/i.test(rawName) ? 'Lucius' : /\b(?:gaius|cayo)\b/i.test(rawName) ? 'Gaius' : /\b(?:marcellus|marcelo)\b/i.test(rawName) ? 'Marcellus' : /\bichorus\b/i.test(rawName) ? 'Ichorus' : 'Antonius', amount: Number.isSafeInteger(amount) ? amount : null, mode: step.mode === '3' ? 'Mercenarios' : 'Gladiadores', bidStatus });
      }
      if (!canClickBid) continue;
      if ((state.auctionTeamReservations?.[step.mode + ':' + id] || 0) > now) continue;
      if (clock.unconfirmedBidIds?.[id]) continue;
      if (isPremium) continue;
      if (isOwnBid) { clock.bidIds = clock.bidIds || {}; clock.bidIds[id] = true; continue; }
      if (isTeamBid) continue;
      if (!is24h && step.category !== 0 && isPlayerItem && !wasOurBid) continue;
      const name = auctionItemName(form, item);
      if (step.cheapest === true && is24h) {
        const basis = item?.getAttribute('data-basis') || '';
        const bm = /^(\d+)-\d+$/.exec(basis);
        if (bm && Number(bm[1]) !== step.category) continue;
        if (amount < cfg24.minBid || amount > cfg24.maxBid) continue;
        if (gold - amount < effectiveReserve) { hasUnaffordable24h = true; continue; }
        cheapCandidates.push({ form, bidBtn, id, amount, name });
        continue;
      }
      if (gold - amount < cfg.goldReserve) continue;
      if ((step.mode === '2' || step.mode === '3') && step.category === 0) {
        if (!/\b(?:antonius|lucius)\b/i.test(name)) continue;
        if (wantedQry && !name.toLowerCase().includes(wantedQry)) continue;
      } else if (step.mode === '2' && step.category === 7) {
        const pkgFood = state.packageFoodCount;
        const pkgFoodFull = cfg.packageFoodLimit > 0 && pkgFood && (now - (pkgFood.at || 0) < 60 * 60 * 1000) && (pkgFood.page > 1 || pkgFood.count >= cfg.packageFoodLimit || (pkgFood.hasMore && pkgFood.count >= 15));
        if (pkgFoodFull) {
          if (!clock.pkgFoodLimitLogged) { clock.pkgFoodLimitLogged = true; log('Subasta: límite de comida en paquetes alcanzado (' + pkgFood.count + '/' + cfg.packageFoodLimit + '); omito pujar comida.'); save(); }
          break;
        }
        if ((clock.usableBidsThisCycle || 0) >= cfg.usableLimit) break;
        const basis = item?.getAttribute('data-basis') || '';
        if (basis && !/^7-\d+$/.test(basis)) continue;
      } else continue;
      picked = { form, bidBtn, id, amount, name };
      break;
    }
    if (!picked && cheapCandidates.length) {
      cheapCandidates.sort((a, b) => a.amount - b.amount);
      picked = cheapCandidates[0];
    }
    if (!picked && is24h && hasUnaffordable24h && now >= (state.bot24hFinanceRetryAt || 0)) {
      state.bot24hNeedGold = true;
      save();
      return false;
    }
    if (step.category === 0) {
      const stepKey = `${step.mode}:${String(step.query || 'all').toLowerCase()}`;
      const byStep = state.auctionFindsByStep && typeof state.auctionFindsByStep === 'object' ? state.auctionFindsByStep : {};
      byStep[stepKey] = { at: now, items: spotted.slice(0, 12) };
      for (const k of Object.keys(byStep)) {
        if (!byStep[k] || now - (byStep[k].at || 0) > 25 * 60 * 1000) delete byStep[k];
      }
      state.auctionFindsByStep = byStep;
      const merged = [];
      const seenFinds = new Set();
      for (const bucket of Object.values(byStep)) {
        for (const it of (bucket?.items || [])) {
          const dedupKey = it.id || `${it.mode}:${it.name}`;
          if (seenFinds.has(dedupKey)) continue;
          seenFinds.add(dedupKey);
          merged.push(it);
        }
      }
      state.auctionFinds = { at: now, items: merged.slice(0, 20) };
      save();
    }
    if (picked) {
      if (BUILD_CONFIG.remoteControl === true || cfg.gaiusMarcellus) {
        const requireReservation = cfg.gaiusMarcellus === true;
        const key = step.mode + ':' + picked.id;
        if (!auctionReservationPermit || auctionReservationPermit.key !== key || auctionReservationPermit.until <= now) {
          if (now < auctionReservationRetryAt) {
            if (requireReservation) return false;
          } else if (!auctionReservationPending) {
            const claim = window.__GLADIBOT_AUCTION_RESERVE__;
            if (typeof claim !== 'function') {
              auctionReservationRetryAt = now + 60000;
              if (requireReservation) { updateMessage('Subasta aplazada: coordinación local no disponible.'); return false; }
            } else {
              auctionReservationPending = key;
              Promise.resolve(claim({ auctionId: picked.id, mode: step.mode })).then(result => {
                if (result?.granted === true) { auctionReservationPermit = { key, until: Date.now() + 15000 }; if (typeof setTimeout === 'function') setTimeout(() => { try { combatTick(); } catch {} }, 50); }
                else if (result && result.granted === false) {
                  if (typeof result.owner === 'string' && result.owner.startsWith('balanceo 24h')) {
                    const until = Number.isSafeInteger(result.expiresAt) ? result.expiresAt : Date.now() + 12000;
                    state.auctionNextCheckAt = Math.min(until, Date.now() + 12000);
                    state.message = 'Subasta en pausa (' + result.owner + ').'; save();
                  } else {
                    state.auctionTeamReservations = state.auctionTeamReservations || {};
                    state.auctionTeamReservations[key] = Number.isSafeInteger(result.expiresAt) ? result.expiresAt : Date.now() + 60000;
                    state.message = 'Subasta reservada por otro bot; buscaré otra pieza.'; save();
                    if (typeof setTimeout === 'function') setTimeout(() => { try { combatTick(); } catch {} }, 80);
                  }
                } else {
                  auctionReservationRetryAt = Date.now() + 60000;
                  if (requireReservation) { state.message = 'Subasta aplazada: coordinación local no disponible.'; save(); }
                  else auctionReservationPermit = { key, until: Date.now() + 15000 };
                }
              }).catch(() => {
                auctionReservationRetryAt = Date.now() + 60000;
                if (requireReservation) { state.message = 'Subasta aplazada: coordinación local no disponible.'; save(); }
                else auctionReservationPermit = { key, until: Date.now() + 15000 };
              }).finally(() => { auctionReservationPending = null; });
              return false;
            }
          } else {
            return false;
          }
        }
        if (auctionReservationPermit?.key === key) auctionReservationPermit = null;
      }
      state.auctionTx = { id: picked.id, mode: step.mode, category: step.category, name: picked.name, amount: picked.amount, beforeGold: gold, at: now };
      state.message = 'Pujando en subasta: ' + picked.name + ' (' + picked.amount + ' oro).';
      log(state.message, 'action'); save();
      picked.bidBtn.click();
      return true;
    }
    const nextIdx = stepIdx + 1;
    if (nextIdx < plan.length) {
      state.auctionStep = nextIdx; save(); return true;
    }
    state.auctionStep = 0;
    const urgency = auctionWatchUrgency(now);
    state.auctionNextCheckAt = now + auctionNextInterval(urgency);
    save();
    return false;
  }
  function bot24hScrollDetails(el) {
    if (!el || !visible(el)) return null;
    const basis = el.getAttribute('data-basis') || '', match = /^(\d+)-\d+$/.exec(basis);
    if (!match || Number(match[1]) !== 20) return null;
    const hash = el.getAttribute('data-hash');
    const w = Number(el.getAttribute('data-measurement-x')), h = Number(el.getAttribute('data-measurement-y'));
    const val = Number(el.getAttribute('data-price-gold'));
    let name = '';
    try { name = JSON.parse(el.getAttribute('data-tooltip') || 'null')?.[0]?.[0]?.[0] || ''; } catch {}
    if (!validItemHash(hash) || w !== 1 || h !== 1 || !Number.isSafeInteger(val) || val <= 0 || !/^pergaminos?\b/i.test(String(name).trim())) return null;
    if (el.getAttribute('data-reserved') === 'true') return null;
    if (Array.isArray(state.bot24hBlockedScrolls) && state.bot24hBlockedScrolls.includes(hash)) {
      const blockedAt = Number(state.bot24hBlockedScrollsAt?.[hash] || 0);
      if (blockedAt && Date.now() - blockedAt >= 1800000) {
        state.bot24hBlockedScrolls = state.bot24hBlockedScrolls.filter(h => h !== hash);
        if (state.bot24hBlockedScrollsAt) delete state.bot24hBlockedScrollsAt[hash];
      } else {
        return null;
      }
    }
    return { el, hash, basis, name: String(name).trim(), value: val };
  }
  const SCROLL_SELL_TARGETS = [
    { sub: '4', subsub: '2', label: 'Alquimista · vender' },
    { sub: '5', subsub: '2', label: 'Mercenarios · vender' },
    { sub: '5', subsub: '1', label: 'Mercenarios · II' },
    { sub: '6', subsub: '2', label: 'Maléfica · vender' },
    { sub: '1', subsub: '2', label: 'Armero · vender' },
    { sub: '2', subsub: '2', label: 'Herrero · vender' },
    { sub: '3', subsub: '2', label: 'Bienes generales · vender' },
  ];
  function scrollSellCandidates() {
    const vendors = [...document.querySelectorAll('#mainmenu a[href]')].map(e => {
      try {
        const u = new URL(e.href, location.href);
        if (!visible(e) || u.origin !== location.origin || u.pathname !== '/game/index.php' || u.searchParams.get('mod') !== 'inventory' || !/^\d+$/.test(u.searchParams.get('sub') || '')) return null;
        return { el: e, sub: u.searchParams.get('sub'), name: (e.textContent || '').trim().toLowerCase() };
      } catch { return null; }
    }).filter(Boolean);
    if (!vendors.length) return { vendors, candidates: [] };
    const bySub = new Map(vendors.map(v => [v.sub, v]));
    const candidates = [];
    const seenSubs = new Set();
    for (const t of SCROLL_SELL_TARGETS) {
      if (bySub.has(t.sub)) {
        candidates.push({ ...t, key: t.sub + ':' + t.subsub, vendor: bySub.get(t.sub) });
        seenSubs.add(t.sub);
      }
    }
    for (const v of vendors) {
      if (!seenSubs.has(v.sub)) {
        candidates.push({ sub: v.sub, subsub: '2', label: (v.name || 'Vendedor') + ' · vender', key: v.sub + ':2', vendor: v });
      }
    }
    return { vendors, candidates };
  }
  function stepNpcItemSale(now, gold, opts, onSold) {
    const tx = state[opts.txKey];
    if (!tx) return false;
    const txBagNum = tx.bagNumber || '512';
    const failReset = () => {
      const list = Array.isArray(state[opts.blockedKey]) ? state[opts.blockedKey] : [];
      state[opts.blockedKey] = [...list.slice(-30), tx.hash];
      state[opts.blockedAtKey] = { ...(state[opts.blockedAtKey] || {}), [tx.hash]: now };
      state[opts.txKey] = null;
      state[opts.retryKey] = now + 120000;
      if (typeof opts.onFailClear === 'function') opts.onFailClear();
      save();
      return false;
    };
    if (tx.stage === 'transfer') {
      if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Comprobando traslado de ' + opts.itemLabel + '.'); return true; }
      const bag = document.querySelector('#inventory_nav a[data-bag-number="' + txBagNum + '"]');
      const inv = document.querySelector('#inv'), box = document.querySelector('#packages');
      if (!visible(bag) || !inv || !box) return true;
      if (!bag.classList.contains('current')) { bag.click(); return true; }
      const inInv = inventoryItemByHash(tx.hash);
      const inPkg = [...box.querySelectorAll('[data-hash]')].some(e => e.getAttribute('data-hash') === tx.hash);
      if (inInv && !inPkg) { tx.stage = 'npc'; tx.at = now; save(); return true; }
      if (now - tx.at > 25000) return failReset();
      return true;
    }
    const { vendors, candidates } = scrollSellCandidates();
    if (!vendors.length) {
      if (smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]', 'map', 'city', 'Abriendo ciudad para vender ' + opts.itemLabel + '.')) return true;
      return true;
    }
    const tried = new Set(Array.isArray(tx.triedTargets) ? tx.triedTargets : []);
    const fullMap = state.fullSellShops && typeof state.fullSellShops === 'object' ? state.fullSellShops : {};
    for (const k of Object.keys(fullMap)) {
      if (!Number.isFinite(fullMap[k]) || fullMap[k] <= now) delete fullMap[k];
    }
    let target = (tx.stage === 'npcSold' && tx.targetKey)
      ? candidates.find(c => c.key === tx.targetKey)
      : (tx.targetKey && !tried.has(tx.targetKey) ? candidates.find(c => c.key === tx.targetKey) : null)
        || candidates.find(c => !tried.has(c.key) && !(fullMap[c.key] > now))
        || candidates.find(c => !tried.has(c.key));
    if (!target) {
      state[opts.txKey] = null;
      state[opts.retryKey] = now + 120000;
      log('Sin pestañas de venta libres para ' + opts.itemLabel + '; reintento en 2 min.', 'warn');
      save();
      return false;
    }
    tx.targetKey = target.key;
    if (mod !== 'inventory' || params.get('sub') !== target.sub) {
      navigation(target.vendor.el, 'Abriendo ' + target.label + ' para vender ' + opts.itemLabel + '.');
      return true;
    }
    if (params.get('subsub') !== target.subsub) {
      const tab = [...document.querySelectorAll('#shop_nav a[href]')].find(e => {
        try { const u = new URL(e.href, location.href); return visible(e) && u.searchParams.get('sub') === target.sub && u.searchParams.get('subsub') === target.subsub; } catch { return false; }
      });
      if (tab) { navigation(tab, 'Abriendo pestaña ' + target.label + '.'); return true; }
      if (tx.stage === 'npcSold') {
        state[opts.txKey] = null; state[opts.retryKey] = now + 120000; save(); return false;
      }
      tried.add(target.key);
      tx.triedTargets = [...tried];
      delete tx.targetKey;
      const hasNext = candidates.some(c => !tried.has(c.key));
      if (hasNext) { save(); return true; }
      state[opts.txKey] = null; state[opts.retryKey] = now + 120000; save(); return false;
    }
    const bag = document.querySelector('#inventory_nav a[data-bag-number="' + txBagNum + '"]'), shop = document.querySelector('#shop');
    if (!visible(bag) || !visible(shop)) return true;
    if (!bag.classList.contains('current')) { bag.click(); return true; }
    if (tx.stage === 'npcSold') {
      const sold = [...shop.querySelectorAll('[data-hash]')].some(e => e.getAttribute('data-hash') === tx.hash);
      if (!inventoryItemByHash(tx.hash) && sold && Number.isSafeInteger(gold) && gold >= tx.balanceBefore + tx.value) {
        state[opts.txKey] = null;
        if (typeof onSold === 'function') onSold(tx, gold);
        save();
        return true;
      }
      if (now - tx.at > 25000) return failReset();
      return true;
    }
    const el = inventoryItemByHash(tx.hash), item = opts.matchEl(el);
    if (!item) { state[opts.txKey] = null; state[opts.retryKey] = now + 120000; save(); return false; }
    const sr = shop.getBoundingClientRect(), cols = shop.offsetWidth / 32, rows = shop.offsetHeight / 32;
    let cell = null;
    if (sr && Number.isInteger(cols) && Number.isInteger(rows) && cols >= 1 && rows >= 1) {
      const w = sr.width / cols, h = sr.height / rows, occ = [...shop.querySelectorAll('.ui-draggable')].filter(visible).map(e => e.getBoundingClientRect());
      outer: for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const c = { left: sr.left + x * w, top: sr.top + y * h, width: w, height: h, right: sr.left + (x + 1) * w, bottom: sr.top + (y + 1) * h };
        if (!occ.some(o => c.left < o.right && c.right > o.left && c.top < o.bottom && c.bottom > o.top)) { cell = { getBoundingClientRect: () => c }; break outer; }
      }
    }
    if (!cell) {
      tried.add(target.key);
      tx.triedTargets = [...tried];
      state.fullSellShops = { ...fullMap, [target.key]: now + 300000 };
      delete tx.targetKey;
      tx.at = now;
      if (candidates.some(c => !tried.has(c.key))) {
        log('Tienda ' + target.label + ' llena; probando siguiente casillero válido.', 'info');
        save();
        return true;
      }
      state[opts.txKey] = null;
      state[opts.retryKey] = now + 300000;
      log('Todas las tiendas NPC válidas están llenas; reintento en 5 min.', 'warn');
      save();
      return false;
    }
    if (!Number.isSafeInteger(gold)) { state[opts.txKey] = null; state[opts.retryKey] = now + 120000; save(); return false; }
    tx.stage = 'npcSold'; tx.at = now; tx.balanceBefore = gold; save();
    dragFood(el, cell);
    return true;
  }
  function stepScrollSale(now, gold, onSold) {
    return stepNpcItemSale(now, gold, {
      txKey: 'bot24hScrollTx',
      retryKey: 'bot24hScrollRetryAt',
      blockedKey: 'bot24hBlockedScrolls',
      blockedAtKey: 'bot24hBlockedScrollsAt',
      itemLabel: 'pergamino',
      matchEl: el => bot24hScrollDetails(el),
      onFailClear: () => { state.bot24hNeedGold = false; },
    }, onSold);
  }
  function acquireScrollForSale(now, purpose, reasonLabel) {
    if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Buscando pergaminos para ' + reasonLabel + '.'); return true; }
    const inv = document.querySelector('#inv'), box = document.querySelector('#packages');
    const availBags = ['512', '513', '514', '515'].map(id => ({ id, el: document.querySelector('#inventory_nav a[data-bag-number="' + id + '"]') })).filter(b => b.el && visible(b.el) && b.el.getAttribute('data-available') !== 'false');
    if (availBags.length && inv) {
      const currentBag = availBags.find(b => b.el.classList.contains('current')) || availBags[0];
      if (!currentBag.el.classList.contains('current')) { currentBag.el.click(); return true; }
      const bagScroll = [...inv.querySelectorAll('.ui-draggable[data-basis]')].map(bot24hScrollDetails).find(Boolean);
      if (bagScroll) {
        delete state.bot24hScrollCheckedBags; delete state.bot24hFreeScrollBag; delete state.scrollGcaWaitAt;
        state.bot24hScrollTx = { ...bagScroll, bagNumber: currentBag.id, purpose, stage: 'npc', at: now }; save(); return true;
      }
      const invItems = [...inv.querySelectorAll('.ui-draggable')];
      const hasSpace = goldSpace({ inv, items: invItems }, { width: 1, height: 1 });
      if (hasSpace && !state.bot24hFreeScrollBag) { state.bot24hFreeScrollBag = currentBag.id; save(); }
      const checked = Array.isArray(state.bot24hScrollCheckedBags) ? state.bot24hScrollCheckedBags : [];
      if (!checked.includes(currentBag.id)) checked.push(currentBag.id);
      state.bot24hScrollCheckedBags = checked;
      const nextBag = availBags.find(b => !checked.includes(b.id));
      if (nextBag) { save(); nextBag.el.click(); return true; }
      const freeBagId = hasSpace ? currentBag.id : (availBags.find(b => b.id === state.bot24hFreeScrollBag)?.id || null);
      if (freeBagId) {
        const form = document.querySelector('#pf'), qry = form?.querySelector('input[name="qry"]'), sel = form?.querySelector('select[name="f"]'), fq = form?.querySelector('select[name="fq"]'), subBtn = form?.querySelector('[type="submit"]');
        const pfCurScroll = sel?.value || '';
        const pfCurQry = (qry?.value || params.get('qry') || '').trim();
        if (pfCurQry !== '' || (params.get('f') !== '20' && pfCurScroll !== '20')) {
          if (form && qry && sel && fq && visible(subBtn) && [...sel.options].some(o => o.value === '20')) {
            qry.value = ''; sel.value = '20'; fq.value = '-1'; subBtn.click(); return true;
          }
        } else if (box) {
          if (currentBag.id !== freeBagId) {
            const targetBag = availBags.find(b => b.id === freeBagId);
            if (targetBag) { targetBag.el.click(); return true; }
          }
          const rawPkgNodes = [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')];
          const pkgScroll = rawPkgNodes.filter(e => e.hasAttribute('data-gca-flag_double-click-event')).map(bot24hScrollDetails).find(Boolean);
          if (pkgScroll) {
            delete state.bot24hScrollCheckedBags; delete state.bot24hFreeScrollBag; delete state.scrollGcaWaitAt;
            state.bot24hScrollTx = { ...pkgScroll, bagNumber: freeBagId, purpose, stage: 'transfer', at: now };
            save();
            pkgScroll.el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
            return true;
          }
          const waitingGca = rawPkgNodes.some(e => !e.hasAttribute('data-gca-flag_double-click-event') && bot24hScrollDetails(e));
          if (waitingGca) {
            if (!state.scrollGcaWaitAt) { state.scrollGcaWaitAt = now; save(); return true; }
            if (now - state.scrollGcaWaitAt < 4000) return true;
          }
        }
      } else {
        log('Venta de pergaminos (' + reasonLabel + '): baúles I-IV llenos.', 'warn');
      }
    }
    delete state.bot24hScrollCheckedBags; delete state.bot24hFreeScrollBag; delete state.scrollGcaWaitAt;
    const scrollRetryDelay = typeof BUILD_CONFIG !== 'undefined' && BUILD_CONFIG.bot24h === true ? 60000 : 300000;
    state.bot24hScrollRetryAt = now + scrollRetryDelay;
    log('Venta de pergaminos (' + reasonLabel + '): sin pergaminos listos en baúles/paquetes; reintento en ' + Math.round(scrollRetryDelay / 1000) + ' s.', 'info');
    return false;
  }
  function bot24hFinanceTick() {
    const now = Date.now(), cfg24 = bot24hConfig(), gold = goldBalance();
    if (state.bot24hGoldClaim) {
      const c = state.bot24hGoldClaim;
      if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Comprobando cobro de oro 24h.'); return true; }
      const box = document.querySelector('#packages');
      const still = box && [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')].some(e => e.getAttribute('data-hash') === c.hash);
      if (box && !still && Number.isSafeInteger(gold) && gold >= c.balanceBefore + c.amount) {
        state.bot24hGoldClaim = null;
        state.bot24hNeedGold = gold < cfg24.goldReserve + cfg24.minBid;
        log('Oro 24h cobrado: +' + c.amount.toLocaleString('es-ES') + '.', 'success');
        save();
        return true;
      }
      if (!c.reloaded && now - c.at >= 2500) {
        c.reloaded = true;
        save();
        location.reload();
        return true;
      }
      if (now - c.at > 25000) {
        state.bot24hGoldClaim = null;
        state.bot24hFinanceRetryAt = now + 120000;
        state.bot24hNeedGold = false;
        log('Cobro de oro 24h sin confirmar; aplazado.', 'warn');
        save();
        return false;
      }
      return true;
    }
    if (state.bot24hScrollTx && state.bot24hScrollTx.purpose !== 'training') {
      return stepScrollSale(now, gold, (tx, newGold) => {
        state.bot24hNeedGold = newGold < cfg24.goldReserve + cfg24.minBid;
        log('Pergamino vendido para 24h: ' + tx.name + ' (+' + tx.value.toLocaleString('es-ES') + ' oro).', 'success');
      });
    }
    const needGold = state.bot24hNeedGold || (Number.isSafeInteger(gold) && gold < cfg24.goldReserve + cfg24.minBid);
    if (!needGold || now < (state.bot24hFinanceRetryAt || 0)) return false;
    if (cfg24.claimGold && now >= (state.bot24hGoldRetryAt || 0)) {
      if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Buscando oro en paquetes (24h).'); return true; }
      const pfCur = document.querySelector('#pf select[name="f"]')?.value || '';
      if (params.get('f') !== '14' && pfCur !== '14') {
        const link = [...document.querySelectorAll('#mainnav a[href]')].find(a => {
          try { const u = new URL(a.href, location.href); return visible(a) && u.searchParams.get('mod') === 'packages' && u.searchParams.get('f') === '14' && !u.searchParams.has('fq'); } catch { return false; }
        });
        if (link) { navigation(link, 'Abriendo paquetes de oro (24h).'); return true; }
        const pf = document.querySelector('#pf'), qry = pf?.querySelector('input[name="qry"]'), sel = pf?.querySelector('select[name="f"]'), fq = pf?.querySelector('select[name="fq"]'), subBtn = pf?.querySelector('[type="submit"]');
        if (pf && qry && sel && fq && visible(subBtn) && [...sel.options].some(o => o.value === '14')) {
          qry.value = ''; sel.value = '14'; fq.value = '-1'; subBtn.click(); return true;
        }
      } else {
        const box = document.querySelector('#packages');
        const cands = (box ? [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')] : []).map(el => {
          const hash = el.getAttribute('data-hash'), p = Number(el.getAttribute('data-price-gold')), a = Number(el.getAttribute('data-amount'));
          const amt = p * a;
          return visible(el) && el.hasAttribute('data-gca-flag_double-click-event') && validItemHash(hash) && Number.isSafeInteger(amt) && amt > 0 ? { el, hash, amount: amt } : null;
        }).filter(Boolean).sort((a, b) => a.amount - b.amount);
        const missingGold = Number.isSafeInteger(gold) ? Math.max(1, (cfg24.goldReserve + cfg24.minBid) - gold) : 1;
        const cand = cands.find(c => c.amount >= missingGold) || cands[0];
        if (cand && Number.isSafeInteger(gold)) {
          state.bot24hGoldClaim = { hash: cand.hash, amount: cand.amount, balanceBefore: gold, at: now };
          save();
          cand.el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
          return true;
        }
        state.bot24hGoldRetryAt = now + 600000;
        log('Finanzas 24h: sin paquetes de oro (f=14) disponibles para cobrar.', 'info');
      }
    }
    if (cfg24.sellScrolls && !state.bot24hScrollTx && now >= (state.bot24hScrollRetryAt || 0)) {
      if (acquireScrollForSale(now, 'bot24h', '24h')) return true;
    }
    state.bot24hNeedGold = false;
    state.bot24hFinanceRetryAt = now + (Number.isSafeInteger(gold) && gold < cfg24.goldReserve ? 90000 : 300000);
    save();
    return false;
  }
  const TRAINING_STAT_KEYS = ['strength', 'dexterity', 'agility', 'constitution', 'charisma', 'intelligence'];
  function parseTrainingGold(text, first = false) {
    const matches = String(text || '').match(/\d{1,3}(?:\.\d{3})+|\d+/g);
    if (!matches || !matches.length) return null;
    const raw = (first ? matches[0] : matches[matches.length - 1]).replace(/\./g, '');
    const n = Number(raw);
    return Number.isSafeInteger(n) && n >= (first ? 0 : 1) ? n : null;
  }
  function parseTrainingStats(doc) {
    const rootDoc = doc || document;
    const box = rootDoc?.querySelector?.('#training_box') || rootDoc?.querySelector?.('#content');
    if (!box) return [];
    const stats = [];
    const fallbackRows = [...(box.querySelectorAll?.('.training_link') || [])];
    for (let i = 0; i < 6; i++) {
      const tt = box.querySelector('#char_f' + i + '_tt');
      const row = tt?.parentElement;
      if (!tt || !row) continue;
      const name = (tt.querySelector('.charstats_text')?.textContent || TRAINING_STAT_KEYS[i]).replace(/\s+/g, ' ').trim();
      const valContainer = box.querySelector('#char_f' + i);
      const valEls = [...(valContainer ? (valContainer.querySelectorAll('.training_value') || []) : (row.querySelectorAll('#char_f' + i + ' .training_value')?.length ? row.querySelectorAll('#char_f' + i + ' .training_value') : (row.querySelectorAll('.training_value') || [])))];
      let base = valEls[0] ? parseTrainingGold(valEls[0].textContent, true) : null;
      let total = valEls.length >= 2 ? parseTrainingGold(valEls[valEls.length - 1].textContent, true) : base;
      if (!Number.isSafeInteger(base)) {
        try {
          const tip = JSON.parse(tt.getAttribute?.('data-tooltip') || 'null');
          const findRow = re => (Array.isArray(tip) ? tip.flat(1) : []).find(pair => Array.isArray(pair) && re.test(String(pair[0]?.[0] ?? pair[0] ?? '')));
          const bPair = findRow(/b[aá]sico|basic/i);
          if (bPair && Number.isSafeInteger(Number(bPair[1] ?? bPair[0]?.[1]))) base = Number(bPair[1] ?? bPair[0]?.[1]);
        } catch {}
      }
      const linkBox = row.querySelector('.training_link') || fallbackRows[i] || null;
      const costEl = linkBox?.querySelector('.training_costs');
      if (!costEl) continue;
      // Rechazar solo si la moneda principal es rubíes; ignorar spans añadidos por GCA tras el icono de oro.
      let beforeGoldImg = '';
      let sawGoldImg = false;
      let hasRubyIcon = false;
      for (const node of [...(costEl.childNodes || [])]) {
        if (node.nodeType === 1) {
          const html = (node.outerHTML || '').toLowerCase();
          if (/icon_rubies|res3\.gif/.test(html)) { hasRubyIcon = true; break; }
          if (/res2\.gif|alt=["']?(?:oro|gold)["']?/.test(html)) { sawGoldImg = true; break; }
          if (/^gca/i.test(node.className || '') || /gca/.test(node.id || '')) continue;
          beforeGoldImg += ' ' + (node.textContent || '');
        } else {
          beforeGoldImg += ' ' + (node.textContent || '');
        }
      }
      if (!sawGoldImg && !costEl.childNodes?.length) {
        const rawHtml = (costEl.innerHTML || '') + ' ' + (costEl.textContent || '');
        if (/rub[ií]|diamant|premium|res3|icon_rubies/i.test(rawHtml)) hasRubyIcon = true;
        beforeGoldImg = costEl.textContent || '';
      }
      if (hasRubyIcon || (!sawGoldImg && /rub[ií]|diamant|premium/i.test(beforeGoldImg))) continue;
      const cost = parseTrainingGold(beforeGoldImg) ?? parseTrainingGold(costEl.textContent);
      if (!Number.isSafeInteger(base) || !Number.isSafeInteger(cost) || cost <= 0) continue;
      const skill = i + 1;
      const btn = linkBox ? [...linkBox.querySelectorAll('a[href]')].find(a => {
        try {
          const u = new URL(a.getAttribute('href'), location.href);
          if (!visible(a) || u.origin !== location.origin || u.pathname !== '/game/index.php') return false;
          if (u.searchParams.get('mod') !== 'training' || u.searchParams.get('submod') !== 'train' || u.searchParams.get('skillToTrain') !== String(skill)) return false;
          if (/rub[ií]|diamant|premium|res3|icon_rubies/i.test((a.innerHTML || '') + ' ' + (a.textContent || '') + ' ' + (a.className || ''))) return false;
          return true;
        } catch { return false; }
      }) || null : null;
      stats.push({ skill, key: TRAINING_STAT_KEYS[i], name, base, total: Number.isSafeInteger(total) ? total : base, cost, btn });
    }
    return stats;
  }
  function pickTrainingStat(stats, priority) {
    if (!Array.isArray(stats) || !stats.length) return null;
    if (TRAINING_STAT_KEYS.includes(priority)) {
      const exact = stats.find(s => s.key === priority);
      if (exact) return exact;
    }
    const sorted = [...stats];
    if (priority === 'balanced') {
      sorted.sort((a, b) => a.base - b.base || a.cost - b.cost || a.skill - b.skill);
    } else {
      sorted.sort((a, b) => a.cost - b.cost || a.base - b.base || a.skill - b.skill);
    }
    return sorted[0];
  }
  function openTrainingView() {
    const link = [...document.querySelectorAll('#mainmenu a[href]')].find(a => {
      try { const u = new URL(a.href, location.href); return visible(a) && u.origin === location.origin && u.pathname === '/game/index.php' && u.searchParams.get('mod') === 'training' && !u.searchParams.has('submod'); } catch { return false; }
    });
    if (link) return navigation(link, 'Abriendo Entrenamiento.');
    if (smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]', 'map', 'city', 'Abriendo ciudad para ir a Entrenamiento.')) return true;
    const sh = params.get('sh');
    const now = Date.now();
    if (sh && /^[a-z0-9]+$/i.test(sh) && now - (state.lastNavigationAt || 0) >= 1200) {
      state.lastNavigationAt = now;
      state.message = 'Abriendo Entrenamiento.';
      save();
      location.assign('/game/index.php?mod=training&sh=' + encodeURIComponent(sh));
      return true;
    }
    return false;
  }
  function trainingTick() {
    if (BUILD_CONFIG.modules?.training !== true || !ownerActive || !state.running || captcha() || !verified()) return false;
    const now = Date.now(), gold = goldBalance();
    const cfgT = BUILD_CONFIG.training || {};
    const priority = TRAINING_STAT_KEYS.includes(cfgT.priority) || ['cheapest', 'balanced'].includes(cfgT.priority) ? cfgT.priority : 'cheapest';
    const sellScrolls = cfgT.sellScrolls !== false;
    const goldReserve = Number.isSafeInteger(Number(cfgT.goldReserve)) && Number(cfgT.goldReserve) >= 0 ? Number(cfgT.goldReserve) : 2000;
    const targetBase = Number.isInteger(Number(cfgT.targetBase)) && Number(cfgT.targetBase) > 0 ? Number(cfgT.targetBase) : 0;
    if (state.trainingTx) {
      const tx = state.trainingTx;
      if (mod !== 'training') {
        if (now - tx.at > 15000 && openTrainingView()) return true;
        return true;
      }
      const stats = parseTrainingStats(document);
      const cur = stats.find(s => s.skill === tx.skill);
      if (cur && ((Number.isSafeInteger(gold) && gold <= tx.balanceBefore - tx.cost) || cur.base > tx.baseBefore)) {
        state.trainingTx = null;
        state.trainingNextAt = now + 400;
        delete state.trainingNeedGold;
        log('Entrenamiento completado: ' + tx.name + ' (' + tx.baseBefore + ' -> ' + cur.base + ', -' + tx.cost.toLocaleString('es-ES') + ' oro).', 'success');
        save();
        return true;
      }
      if (now - tx.at > 20000) {
        state.trainingTx = null;
        state.trainingRetryAt = now + 120000;
        log('Entrenamiento de ' + tx.name + ' sin confirmar; aplazado para evitar doble gasto.', 'warn');
        save();
        return false;
      }
      return true;
    }
    if (state.bot24hScrollTx?.purpose === 'training') {
      return stepScrollSale(now, gold, (tx) => {
        state.trainingNextAt = 0;
        state.trainingRetryAt = 0;
        log('Pergamino vendido para entrenar: ' + tx.name + ' (+' + tx.value.toLocaleString('es-ES') + ' oro).', 'success');
      });
    }
    if (now < (state.trainingRetryAt || 0) || now < (state.trainingNextAt || 0)) return false;
    if (mod !== 'training') {
      if (!state.trainingNeedGold && state.trainingLastStats?.stats?.length && Number.isFinite(state.trainingLastStats.at) && now - state.trainingLastStats.at < 900000 && Number.isSafeInteger(gold)) {
        const cachedChosen = pickTrainingStat(state.trainingLastStats.stats, priority);
        if (cachedChosen) {
          if (targetBase > 0 && cachedChosen.base >= targetBase) {
            state.trainingNextAt = now + 300000;
            save();
            return false;
          }
          const neededCached = cachedChosen.cost + goldReserve;
          if (gold < neededCached) {
            if (!sellScrolls || now < (state.bot24hScrollRetryAt || 0)) {
              state.trainingNextAt = now + 180000;
              save();
              return false;
            }
            state.trainingNeedGold = neededCached;
            save();
          }
        }
      }
      if (state.trainingNeedGold && Number.isSafeInteger(gold) && gold >= state.trainingNeedGold) {
        delete state.trainingNeedGold;
      }
      if (state.trainingNeedGold && sellScrolls && !state.bot24hScrollTx && now >= (state.bot24hScrollRetryAt || 0)) {
        if (acquireScrollForSale(now, 'training', 'Entrenamiento')) return true;
        delete state.trainingNeedGold;
        state.trainingNextAt = Math.max(state.trainingNextAt || 0, now + 300000);
        save();
        return false;
      }
      return openTrainingView();
    }
    const stats = parseTrainingStats(document);
    if (!stats.length) {
      state.trainingRetryAt = now + 120000;
      const ttCount = document.querySelector('#training_box') ? [0,1,2,3,4,5].filter(i => document.querySelector('#char_f'+i+'_tt')).length : -1;
      const c0 = (document.querySelector('.training_costs')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      log('Entrenamiento: no se encontraron estadísticas válidas (tt=' + ttCount + ', c0="' + c0 + '").', 'warn');
      save();
      return false;
    }
    state.trainingLastStats = { at: now, stats: stats.map(s => ({ skill: s.skill, key: s.key, name: s.name, base: s.base, total: s.total, cost: s.cost, affordable: !!s.btn })) };
    const chosen = pickTrainingStat(stats, priority);
    if (!chosen || !Number.isSafeInteger(gold)) {
      state.trainingNextAt = now + 60000;
      save();
      return false;
    }
    if (targetBase > 0 && chosen.base >= targetBase) {
      delete state.trainingNeedGold;
      state.trainingNextAt = now + 300000;
      const doneMsg = 'Objetivo de entrenamiento alcanzado: ' + chosen.name + ' básico ' + chosen.base + '/' + targetBase + '.';
      if (state.message !== doneMsg) { state.message = doneMsg; log(doneMsg, 'success'); }
      save();
      return false;
    }
    const neededTotal = chosen.cost + goldReserve;
    if (gold >= neededTotal && chosen.btn) {
      delete state.trainingNeedGold;
      state.trainingTx = { stage: 'awaitTrain', skill: chosen.skill, key: chosen.key, name: chosen.name, cost: chosen.cost, baseBefore: chosen.base, balanceBefore: gold, at: now };
      state.message = 'Entrenando ' + chosen.name + ' (' + chosen.cost.toLocaleString('es-ES') + ' oro).';
      log(state.message, 'action');
      save();
      chosen.btn.click();
      return true;
    }
    if (gold < neededTotal) {
      if (sellScrolls && !state.bot24hScrollTx && now >= (state.bot24hScrollRetryAt || 0)) {
        state.trainingNeedGold = neededTotal;
        save();
        if (acquireScrollForSale(now, 'training', 'Entrenamiento')) return true;
        delete state.trainingNeedGold;
        state.trainingNextAt = Math.max(state.trainingNextAt || 0, now + 300000);
        state.message = 'Oro insuficiente para entrenar ' + chosen.name + ' y sin pergaminos disponibles.';
        save();
        return false;
      }
      delete state.trainingNeedGold;
      state.trainingNextAt = now + 180000;
      state.message = 'Oro insuficiente para entrenar ' + chosen.name + ' (necesita ' + neededTotal.toLocaleString('es-ES') + ').';
      save();
      return false;
    }
    state.trainingNextAt = now + 300000;
    state.message = 'Entrenamiento de ' + chosen.name + ' no disponible en este momento.';
    save();
    return false;
  }
  function safeTrainingTick() {
    try { return trainingTick(); } catch {
      state.trainingTx = null;
      state.trainingRetryAt = Date.now() + 180000;
      log('Entrenamiento interrumpido; volveré a comprobarlo más tarde.', 'warn');
      save();
      return false;
    }
  }
  function bot24hTick() {
    if (BUILD_CONFIG.bot24h !== true || !ownerActive || !state.running || captcha() || !verified()) return false;
    if (state.trainingTx || state.bot24hScrollTx?.purpose === 'training') return false;
    if ((state.bot24hGoldClaim || state.bot24hScrollTx) && bot24hFinanceTick()) return true;
    if (state.auctionTx && auctionTick(true)) return true;
    if (state.smeltTx && !state.smeltTx.blocked && safeSmeltingTick()) return true;
    if ((state.bot24hNeedGold || (Number.isSafeInteger(goldBalance()) && goldBalance() < bot24hConfig().goldReserve)) && bot24hFinanceTick()) return true;
    if (Date.now() >= (state.smeltNextAt || 0) && safeSmeltingTick()) return true;
    if (auctionTick(false)) return true;
    if (bot24hFinanceTick()) return true;
    return false;
  }
  const AUTO_SELL_ALLOWED_CATS = [20, 6, 9, 1, 2, 3, 4, 5, 8];
  const AUTO_SELL_CORE_RE = /\b(?:lucius|antonius|gaius|cayo|marcellus|marcelo|ichorus|sebastianus)\b/i;
  const AUTO_SELL_SCROLL_CORE_RE = /\b(?:lucius|antonius|gaius|cayo|marcellus|marcelo|ichorus|sebastianus|ur[oó]thiens|t[aá]liths)\b/i;
  function autoSellConfig() {
    const raw = (typeof BUILD_CONFIG !== 'undefined' && BUILD_CONFIG.autoSell) || {};
    const cats = Array.isArray(raw.categories) ? raw.categories.map(Number).filter(c => AUTO_SELL_ALLOWED_CATS.includes(c)) : [];
    const maxQ = ['-1', '0', '1', '2'].includes(String(raw.maxQuality)) ? Number(raw.maxQuality) : 1;
    const cap = Number(raw.goldCap);
    return {
      categories: cats.length ? [...new Set(cats)] : [20, 6, 9],
      maxQuality: maxQ,
      goldCap: Number.isSafeInteger(cap) && cap > 0 ? cap : 0,
      protectCore: raw.protectCore !== false,
    };
  }
  function autoSellItemDetails(el, cfg = autoSellConfig()) {
    if (!el || !visible(el)) return null;
    if (el.getAttribute('data-reserved') === 'true') return null;
    const basis = el.getAttribute('data-basis') || '';
    const bm = /^(\d+)-(\d+)$/.exec(basis);
    if (!bm) return null;
    const cat = Number(bm[1]);
    if (!AUTO_SELL_ALLOWED_CATS.includes(cat) || !cfg.categories.includes(cat)) return null;
    const hash = el.getAttribute('data-hash');
    const w = Number(el.getAttribute('data-measurement-x') || 1);
    const h = Number(el.getAttribute('data-measurement-y') || 1);
    const val = Number(el.getAttribute('data-price-gold'));
    if (!validItemHash(hash) || !Number.isInteger(w) || !Number.isInteger(h) || w < 1 || w > 3 || h < 1 || h > 4 || !Number.isSafeInteger(val) || val <= 0) return null;
    // Calidad: nunca naranja (3) ni rojo (4), ni por encima del tope configurado.
    const cls = el.classList;
    if (cls?.contains?.('item-i-orange') || cls?.contains?.('item-i-red')) return null;
    const rawQ = el.getAttribute('data-quality');
    const q = rawQ !== null && rawQ !== '' && /^-?\d+$/.test(rawQ) ? Number(rawQ) : 0;
    if (!Number.isInteger(q) || q < -1 || q > 2 || q > cfg.maxQuality) return null;
    if (q < 2 && cls?.contains?.('item-i-purple')) return null;
    let rows = null;
    try { rows = JSON.parse(el.getAttribute('data-tooltip') || 'null')?.[0]; } catch {}
    const name = String(Array.isArray(rows) ? rows[0]?.[0] || '' : '').trim();
    if (!name) return null;
    if (cat === 20) {
      if (!/^pergaminos?\b/i.test(name)) return null;
      if (cfg.protectCore && AUTO_SELL_SCROLL_CORE_RE.test(name)) return null;
    } else {
      const flat = Array.isArray(rows) ? rows.flat(Infinity).filter(x => typeof x === 'string') : [];
      if (flat.some(t => /^Vinculado al alma de:/i.test(t))) return null;
      if (cfg.protectCore && AUTO_SELL_CORE_RE.test(name)) return null;
    }
    if (Array.isArray(state.autoSellBlockedItems) && state.autoSellBlockedItems.includes(hash)) {
      const blockedAt = Number(state.autoSellBlockedItemsAt?.[hash] || 0);
      if (blockedAt && Date.now() - blockedAt >= 1800000) {
        state.autoSellBlockedItems = state.autoSellBlockedItems.filter(x => x !== hash);
        if (state.autoSellBlockedItemsAt) delete state.autoSellBlockedItemsAt[hash];
      } else {
        return null;
      }
    }
    return { el, hash, basis, category: cat, name, value: val, width: w, height: h };
  }
  function autoSellTick() {
    if (BUILD_CONFIG.modules?.autoSell !== true || !ownerActive || !state.running || captcha() || !verified()) return false;
    const now = Date.now(), gold = goldBalance(), cfg = autoSellConfig();
    if (state.autoSellTx) {
      return stepNpcItemSale(now, gold, {
        txKey: 'autoSellTx',
        retryKey: 'autoSellRetryAt',
        blockedKey: 'autoSellBlockedItems',
        blockedAtKey: 'autoSellBlockedItemsAt',
        itemLabel: 'objeto',
        matchEl: el => autoSellItemDetails(el, cfg),
      }, (tx) => {
        state.autoSellNextAt = now + 400;
        state.autoSellRetryAt = 0;
        state.autoSellSoldCount = (state.autoSellSoldCount || 0) + 1;
        state.message = 'Autoventa: ' + tx.name + ' (+' + tx.value.toLocaleString('es-ES') + ' oro).';
        log(state.message, 'success');
      });
    }
    if (cfg.goldCap > 0 && Number.isSafeInteger(gold) && gold >= cfg.goldCap) {
      state.autoSellNextAt = now + 180000;
      delete state.autoSellCheckedBags;
      delete state.autoSellFreeBags;
      save();
      return false;
    }
    if (now < (state.autoSellRetryAt || 0) || now < (state.autoSellNextAt || 0)) return false;
    if (mod !== 'packages') {
      const inv = document.querySelector('#inv');
      const curBag = document.querySelector('#inventory_nav a.current[data-bag-number]');
      const curId = curBag?.getAttribute('data-bag-number') || '';
      if (inv && /^51[2-5]$/.test(curId) && curBag.getAttribute('data-available') !== 'false') {
        const bagItem = [...inv.querySelectorAll('.ui-draggable[data-basis]')].map(e => autoSellItemDetails(e, cfg)).find(Boolean);
        if (bagItem) {
          delete state.autoSellCheckedBags;
          delete state.autoSellFreeBags;
          state.autoSellTx = { ...bagItem, bagNumber: curId, stage: 'npc', at: now };
          save();
          return true;
        }
      }
      if (!smeltNav('#menue_packages', 'packages', null, 'Abriendo paquetes para autoventa.')) return false;
      return true;
    }
    const inv = document.querySelector('#inv'), box = document.querySelector('#packages');
    const availBags = ['512', '513', '514', '515']
      .map(id => ({ id, el: document.querySelector('#inventory_nav a[data-bag-number="' + id + '"]') }))
      .filter(b => b.el && visible(b.el) && b.el.getAttribute('data-available') !== 'false');
    if (availBags.length && inv) {
      const currentBag = availBags.find(b => b.el.classList.contains('current')) || availBags[0];
      if (!currentBag.el.classList.contains('current')) { currentBag.el.click(); return true; }
      const bagItem = [...inv.querySelectorAll('.ui-draggable[data-basis]')].map(e => autoSellItemDetails(e, cfg)).find(Boolean);
      if (bagItem) {
        delete state.autoSellCheckedBags;
        delete state.autoSellFreeBags;
        delete state.autoSellGcaWaitAt;
        state.autoSellTx = { ...bagItem, bagNumber: currentBag.id, stage: 'npc', at: now };
        save();
        return true;
      }
      const invItems = [...inv.querySelectorAll('.ui-draggable')];
      const has1x1 = goldSpace({ inv, items: invItems }, { width: 1, height: 1 });
      const has1x2 = goldSpace({ inv, items: invItems }, { width: 1, height: 2 });
      const has2x2 = goldSpace({ inv, items: invItems }, { width: 2, height: 2 });
      state.autoSellFreeBags = state.autoSellFreeBags && typeof state.autoSellFreeBags === 'object' ? state.autoSellFreeBags : {};
      if (has1x1) state.autoSellFreeBags[currentBag.id] = { w1h1: true, w1h2: has1x2, w2h2: has2x2 };
      const checked = Array.isArray(state.autoSellCheckedBags) ? state.autoSellCheckedBags : [];
      if (!checked.includes(currentBag.id)) checked.push(currentBag.id);
      state.autoSellCheckedBags = checked;
      const nextBag = availBags.find(b => !checked.includes(b.id));
      if (nextBag) { save(); nextBag.el.click(); return true; }
      const catIdx = Number.isInteger(state.autoSellCatIdx) && state.autoSellCatIdx >= 0 && state.autoSellCatIdx < cfg.categories.length ? state.autoSellCatIdx : 0;
      const wantCat = String(cfg.categories[catIdx]);
      const form = document.querySelector('#pf'), qry = form?.querySelector('input[name="qry"]'), sel = form?.querySelector('select[name="f"]'), fq = form?.querySelector('select[name="fq"]'), subBtn = form?.querySelector('[type="submit"]');
      const pfCur = sel?.value || '';
      const pfQry = (qry?.value || params.get('qry') || '').trim();
      if (pfQry !== '' || (params.get('f') !== wantCat && pfCur !== wantCat)) {
        if (form && qry && sel && fq && visible(subBtn) && [...sel.options].some(o => o.value === wantCat)) {
          qry.value = ''; sel.value = wantCat; fq.value = '-1'; save(); subBtn.click(); return true;
        }
      } else if (box) {
        const rawPkgNodes = [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')];
        const freeEntries = Object.entries(state.autoSellFreeBags || {}).filter(([id]) => availBags.some(b => b.id === id));
        if (freeEntries.length) {
          const fitting = rawPkgNodes
            .filter(e => e.hasAttribute('data-gca-flag_double-click-event'))
            .map(e => autoSellItemDetails(e, cfg))
            .filter(Boolean)
            .find(item => goldSpace({ inv, items: invItems }, { width: item.width, height: item.height }) || freeEntries.some(([, cap]) => (item.width <= 1 && item.height <= 1 && cap.w1h1) || (item.width <= 1 && item.height <= 2 && cap.w1h2) || cap.w2h2));
          if (fitting) {
            const fitsCur = goldSpace({ inv, items: invItems }, { width: fitting.width, height: fitting.height });
            const targetBagId = fitsCur ? currentBag.id : (freeEntries.find(([, cap]) => (fitting.width <= 1 && fitting.height <= 1 && cap.w1h1) || (fitting.width <= 1 && fitting.height <= 2 && cap.w1h2) || cap.w2h2)?.[0]);
            if (targetBagId && currentBag.id !== targetBagId) {
              const tBag = availBags.find(b => b.id === targetBagId);
              if (tBag) { save(); tBag.el.click(); return true; }
            }
            if (fitsCur) {
              delete state.autoSellCheckedBags;
              delete state.autoSellFreeBags;
              delete state.autoSellGcaWaitAt;
              state.autoSellTx = { ...fitting, bagNumber: currentBag.id, stage: 'transfer', at: now };
              save();
              fitting.el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
              return true;
            }
          }
          const waitingGca = rawPkgNodes.some(e => !e.hasAttribute('data-gca-flag_double-click-event') && autoSellItemDetails(e, cfg));
          if (waitingGca) {
            if (!state.autoSellGcaWaitAt) { state.autoSellGcaWaitAt = now; save(); return true; }
            if (now - state.autoSellGcaWaitAt < 4000) return true;
          }
          const nextPage = document.querySelector('.paging_right_step');
          const curPage = Number(params.get('page') || '1');
          if (visible(nextPage) && Number.isSafeInteger(curPage) && curPage < 6 && now - (state.lastNavigationAt || 0) >= 1200) {
            try {
              const u = new URL(location.href);
              u.searchParams.set('page', String(curPage + 1));
              state.lastNavigationAt = now; save(); location.assign(u.href); return true;
            } catch {}
          }
        }
      }
      if (catIdx + 1 < cfg.categories.length) {
        state.autoSellCatIdx = catIdx + 1;
        delete state.autoSellGcaWaitAt;
        save();
        return true;
      }
    }
    state.autoSellCatIdx = 0;
    delete state.autoSellCheckedBags;
    delete state.autoSellFreeBags;
    delete state.autoSellGcaWaitAt;
    state.autoSellRetryAt = now + 300000;
    state.message = 'Autoventa: sin objetos elegibles o sin espacio en baúles I–IV; revisaré en 5 min.';
    log(state.message, 'info');
    save();
    return false;
  }
  function safeAutoSellTick() {
    try { return autoSellTick(); } catch {
      state.autoSellTx = null;
      state.autoSellRetryAt = Date.now() + 180000;
      log('Autoventa interrumpida; volveré a comprobarlo más tarde.', 'warn');
      save();
      return false;
    }
  }
  function guildMarketCmdTick() {
    const tx = state.guildMarketTx;
    if (!tx || !ownerActive || captcha() || !verified()) return false;
    const now = Date.now();
    if (!tx.startedAt) { tx.startedAt = now; tx.at = now; }
    const shKey = params.get('sh') || (() => { try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href || '', location.href).searchParams.get('sh') || ''; } catch { return ''; } })();
    const norm = s => String(s || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es');
    const finishCmd = (ok, detail, data = null) => {
      const list = Array.isArray(state.pendingGuildAcks) ? state.pendingGuildAcks : [];
      if (tx.cmdId) list.push({ id: tx.cmdId, ok, detail, data });
      state.pendingGuildAcks = list;
      delete state.guildMarketTx;
      state.message = detail;
      log(detail, ok ? 'success' : 'warn');
      save();
      return false;
    };
    if (Number.isSafeInteger(tx.at) && now - tx.at > 150000) {
      return finishCmd(false, 'Mercado alianza: tiempo de espera agotado; no se repetirá.');
    }
    if (tx.kind === 'sell') {
      if (tx.stage === 'pullStorage') {
        if (mod !== 'forge' || sub !== 'storage') {
          if (now - (state.lastNavigationAt || 0) < 1200) return true;
          if (shKey) { state.lastNavigationAt = now; state.message = 'Mercado alianza: abriendo Horreum para retirar material.'; save(); location.assign('/game/index.php?mod=forge&submod=storage&sh=' + encodeURIComponent(shKey)); return true; }
          return finishCmd(false, 'Mercado alianza: no se pudo abrir Horreum.');
        }
        const typeSel = document.querySelector('#remove-resource-type');
        const qualSel = document.querySelector('#remove-resource-quality');
        const amtIn = document.querySelector('#remove-resource-amount');
        const deliverBtn = document.querySelector('#remove-deliver');
        let stock = null;
        try { stock = JSON.parse(amtIn?.getAttribute('data-max') || ''); } catch {}
        if (!typeSel || !qualSel || !amtIn || !deliverBtn || !stock) {
          return finishCmd(false, 'Mercado alianza: controles del Horreum no legibles.');
        }
        const wantedTypeId = /^18-(\d+)$/.exec(String(tx.basis || ''))?.[1] || '';
        const wantedName = tx.name ? norm(tx.name) : '';
        const qualStr = String(tx.quality);
        let chosen = null;
        for (const opt of [...typeSel.options]) {
          if (wantedTypeId && String(opt.value) !== wantedTypeId) continue;
          if (wantedName && norm(opt.textContent) !== wantedName) continue;
          const tStock = stock[opt.value];
          const avail = Number(tStock?.[qualStr] || 0);
          if (avail >= tx.amount) { chosen = { type: opt.value, name: opt.textContent.trim(), avail }; break; }
        }
        if (!chosen) return finishCmd(false, 'Mercado alianza: existencias insuficientes en Horreum para la calidad y cantidad solicitadas.');
        typeSel.value = chosen.type;
        qualSel.value = qualStr;
        amtIn.value = String(tx.amount);
        for (const [el, evName] of [[typeSel, 'change'], [qualSel, 'change'], [amtIn, 'input']]) {
          const ev = document.createEvent('Event');
          ev.initEvent(evName, true, false);
          el.dispatchEvent(ev);
        }
        tx.pulledMaterial = { basis: '18-' + chosen.type, name: chosen.name, quality: tx.quality, amount: tx.amount };
        tx.stage = 'collectPackage';
        tx.pullAt = now;
        tx.at = now;
        state.message = 'Mercado alianza: retirando ' + chosen.name + ' x' + tx.amount + ' del Horreum.';
        save();
        deliverBtn.click();
        return true;
      }
      if (tx.stage === 'collectPackage') {
        if (now - (tx.pullAt || 0) < 1200) return true;
        if (mod !== 'packages') {
          if (now - (state.lastNavigationAt || 0) < 1200) return true;
          if (smeltNav('#menue_packages', 'packages', null, 'Abriendo paquetes para recoger el material a vender.')) return true;
          if (shKey) { state.lastNavigationAt = now; save(); location.assign('/game/index.php?mod=packages&sh=' + encodeURIComponent(shKey)); return true; }
          return finishCmd(false, 'Mercado alianza: no se pudieron abrir los paquetes.');
        }
        const inv = document.querySelector('#inv');
        const box = document.querySelector('#packages');
        const availBags = ['512', '513', '514', '515']
          .map(id => ({ id, el: document.querySelector('#inventory_nav a[data-bag-number="' + id + '"]') }))
          .filter(b => b.el && visible(b.el) && b.el.getAttribute('data-available') !== 'false');
        const curBag = availBags.find(b => b.el.classList.contains('current')) || availBags[0];
        if (!inv || !box || !curBag) return false;
        if (!curBag.el.classList.contains('current')) { curBag.el.click(); return true; }
        const spec = tx.pulledMaterial || { basis: tx.basis, name: tx.name, quality: tx.quality, amount: tx.amount };
        const invMatch = [...inv.querySelectorAll('.ui-draggable')].find(el => guildItemMatches(el, spec));
        if (invMatch) {
          tx.hash = invMatch.getAttribute('data-hash') || null;
          tx.bagNumber = curBag.id;
          if (!validItemHash(tx.hash)) return finishCmd(false, 'Mercado alianza: hash del material retirado no verificable.');
          tx.stage = 'marketNav';
          tx.at = now;
          state.message = 'Mercado alianza: material recogido; abriendo mercado.';
          save();
          return true;
        }
        const checked = Array.isArray(tx.checkedBags) ? tx.checkedBags : [];
        const free = gridFreeRect(inv, 1, 1);
        if (!free) {
          if (!checked.includes(curBag.id)) checked.push(curBag.id);
          tx.checkedBags = checked;
          const nextBag = availBags.find(b => !checked.includes(b.id));
          if (nextBag) { save(); nextBag.el.click(); return true; }
          return finishCmd(false, 'Mercado alianza: sin hueco libre en baúles I–IV para recoger material.');
        }
        const pkgEl = [...box.querySelectorAll('.packageItem .ui-draggable')].find(el => guildItemMatches(el, spec));
        if (!pkgEl) {
          if (now - (tx.pkgRetryAt || 0) < 3500) return true;
          if (tx.pkgTried) return finishCmd(false, 'Mercado alianza: material retirado no encontrado en paquetes.');
          tx.pkgTried = true;
          tx.pkgRetryAt = now;
          save();
          const pf = document.querySelector('#pf'), sel = pf?.querySelector('select[name="f"]'), subBtn = pf?.querySelector('[type="submit"]');
          if (pf && sel && visible(subBtn) && [...sel.options].some(o => o.value === '18')) {
            sel.value = '18';
            subBtn.click();
            return true;
          }
          return true;
        }
        tx.pkgRetryAt = now;
        tx.at = now;
        save();
        if (pkgEl.hasAttribute('data-gca-flag_double-click-event')) {
          pkgEl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
        } else {
          dragFood(pkgEl, { getBoundingClientRect: () => free });
        }
        return true;
      }
      if (tx.stage === 'marketNav') {
        if (mod !== 'guildMarket') {
          if (now - (state.lastNavigationAt || 0) < 1200) return true;
          if (goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"],#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]', 'guildMarket', 'Mercado alianza: abriendo mercado para anunciar.')) return true;
          if (shKey) { state.lastNavigationAt = now; save(); location.assign('/game/index.php?mod=guildMarket&sh=' + encodeURIComponent(shKey)); return true; }
          return finishCmd(false, 'Mercado alianza: no se pudo navegar al mercado.');
        }
        if (now - goldPageOpenedAt < 1200) return true;
        const bag = document.querySelector('#inventory_nav a[data-bag-number="' + (tx.bagNumber || '512') + '"]');
        const target = document.querySelector('#market_sell .ui-droppable');
        if (!visible(bag) || !visible(target) || target.querySelector('[data-basis]')) {
          return finishCmd(false, 'Mercado alianza: baúl o casilla de venta ocupada/no visible.');
        }
        if (!bag.classList.contains('current')) { bag.click(); return true; }
        const el = inventoryItemByHash(tx.hash);
        if (!el) return finishCmd(false, 'Mercado alianza: objeto no encontrado en el baúl esperado.');
        tx.stage = 'marketDrop';
        tx.dropAt = now;
        tx.at = now;
        save();
        dragFood(el, target);
        return true;
      }
      if (tx.stage === 'marketDrop') {
        const target = document.querySelector('#market_sell .ui-droppable');
        const clone = target?.querySelector('[data-tooltip][data-basis]');
        const form = document.querySelector('#sellForm');
        const sellId = form?.querySelector('input[name="sellid"]')?.value || '';
        if (!clone || !sellId) {
          if (now - (tx.dropAt || now) > 20000) return finishCmd(false, 'Mercado alianza: objeto no confirmado en casilla de venta.');
          return true;
        }
        const priceEl = document.querySelector('#preis');
        const durEl = document.querySelector('#dauer');
        const feeEl = document.querySelector('#marktgebuehren');
        const submit = form.querySelector('input[name="anbieten"]');
        const durVal = ['1', '2', '3'].includes(String(tx.duration || '')) ? String(tx.duration) : '3';
        if (!priceEl || !durEl || !feeEl || !visible(submit) || submit.disabled || /rub[ií]|diamant|premium/i.test(submit.outerHTML)) {
          return finishCmd(false, 'Mercado alianza: formulario de venta no verificable.');
        }
        durEl.value = durVal;
        priceEl.value = String(tx.price);
        feeEl.textContent = '';
        for (const [el, type] of [[durEl, 'change'], [priceEl, 'keyup']]) {
          const ev = document.createEvent('Event');
          ev.initEvent(type, true, false);
          el.dispatchEvent(ev);
        }
        const rawFee = String(feeEl.textContent || '').trim();
        const fee = rawFee ? parseGold(rawFee) : 0;
        const bal = goldBalance();
        if (durEl.value !== durVal || priceEl.value !== String(tx.price) || !Number.isSafeInteger(fee) || fee < 0 || !Number.isSafeInteger(bal) || bal < fee) {
          return finishCmd(false, 'Mercado alianza: saldo insuficiente para la comisión o tarifa ilegible.');
        }
        tx.stage = 'marketVerify';
        tx.submitAt = now;
        tx.at = now;
        tx.fee = fee;
        save();
        submit.click();
        return true;
      }
      if (tx.stage === 'marketVerify') {
        if (now - (tx.submitAt || 0) < 2000) return true;
        if (mod !== 'guildMarket') {
          if (now - (state.lastNavigationAt || 0) < 1200) return true;
          if (shKey) { state.lastNavigationAt = now; save(); location.assign('/game/index.php?mod=guildMarket&sh=' + encodeURIComponent(shKey)); return true; }
          return true;
        }
        if (inventoryItemByHash(tx.hash)) {
          if (now - (tx.submitAt || now) > 20000) return finishCmd(false, 'Mercado alianza: el objeto sigue en inventario tras enviar oferta.');
          return true;
        }
        const label = tx.pulledMaterial?.name || tx.name || tx.basis;
        return finishCmd(true, 'Mercado alianza: anunciado ' + label + ' x' + tx.amount + ' por ' + tx.price.toLocaleString('es-ES') + ' oro.', {
          basis: tx.pulledMaterial?.basis || tx.basis,
          name: label,
          quality: tx.quality,
          amount: tx.amount,
          price: tx.price,
          hash: tx.hash,
        });
      }
      return finishCmd(false, 'Mercado alianza: etapa de venta desconocida.');
    }
    if (tx.kind === 'buy') {
      if (tx.stage === 'scan') {
        if (mod !== 'guildMarket') {
          if (now - (state.lastNavigationAt || 0) < 1200) return true;
          if (goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"],#mainmenu a[href*="mod=guildMarket"],#mainnav a[href*="mod=guildMarket"]', 'guildMarket', 'Mercado alianza: abriendo mercado para comprar.')) return true;
          if (shKey) { state.lastNavigationAt = now; save(); location.assign('/game/index.php?mod=guildMarket&sh=' + encodeURIComponent(shKey)); return true; }
          return finishCmd(false, 'Mercado alianza: no se pudo abrir el mercado.');
        }
        if (now - goldPageOpenedAt < 1200) return true;
        const table = document.querySelector('#market_item_table');
        if (!table) return finishCmd(false, 'Mercado alianza: tabla de ofertas no encontrada.');
        const gold = goldBalance();
        const wantSeller = norm(tx.seller);
        const wantName = tx.name ? norm(tx.name) : '';
        const rows = [...table.querySelectorAll('tr')].slice(1);
        let matched = null;
        for (const row of rows) {
          const cells = [...(row.cells || [])];
          const seller = norm(cells[1]?.textContent || '');
          if (!seller || seller !== wantSeller || seller === norm(accountName)) continue;
          const el = cells[0]?.querySelector('[data-tooltip][data-basis]');
          if (!el) continue;
          const basis = String(el.getAttribute('data-basis') || '');
          if (tx.basis && basis !== tx.basis) continue;
          let itemName = '';
          let tipColor = '';
          try {
            const tRows = JSON.parse(el.getAttribute('data-tooltip') || '[]')?.[0];
            if (Array.isArray(tRows?.[0])) {
              itemName = String(tRows[0][0] || '').trim();
              tipColor = String(tRows[0][1] || '').split(';')[0].trim().toLowerCase();
            }
          } catch {}
          const qAttr = el.getAttribute('data-quality');
          const tipQual = { white: -1, '#ffffff': -1, lime: 0, '#00ff00': 0, '#5159f7': 1, blue: 1, '#e303e0': 2, purple: 2, magenta: 2, '#ff6a00': 3, orange: 3, '#ff0000': 4, red: 4 }[tipColor] ?? null;
          const qual = /^-?\d+$/.test(qAttr || '') ? Number(qAttr) : (guildItemQuality(el) ?? tipQual);
          if (tx.quality != null && qual !== tx.quality) continue;
          const amtAttr = el.getAttribute('data-amount');
          const amount = /^\d+$/.test(amtAttr || '') ? Number(amtAttr) : 1;
          if (amount < (tx.minAmount || 1)) continue;
          if (wantName && norm(itemName) !== wantName) continue;
          const price = parseGold(cells[2]?.textContent);
          if (!Number.isSafeInteger(price) || price < 1 || price > tx.maxPrice) continue;
          if (tx.exactPrice != null && price !== tx.exactPrice) continue;
          const button = row.querySelector('input[name="buy"]');
          const form = button?.form;
          if (!button || !form || !visible(button) || button.disabled || /rub[ií]|diamant|premium/i.test(button.outerHTML + ' ' + row.textContent)) continue;
          if (!Number.isSafeInteger(gold) || gold < price) {
            return finishCmd(false, 'Mercado alianza: oro insuficiente (' + (Number.isSafeInteger(gold) ? gold : '?') + ' < ' + price + ').');
          }
          matched = {
            button,
            form,
            notice: form.getAttribute('data-confirm-message'),
            offerId: el.getAttribute('data-item-id') || '',
            offerHash: el.getAttribute('data-hash') || '',
            basis,
            itemName: itemName || basis,
            quality: qual,
            amount,
            price,
          };
          break;
        }
        if (matched) {
          tx.offerId = matched.offerId;
          tx.offerHash = matched.offerHash;
          tx.basis = matched.basis;
          tx.itemName = matched.itemName;
          tx.quality = matched.quality;
          tx.amount = matched.amount;
          tx.price = matched.price;
          tx.balanceBefore = gold;
          tx.stage = 'confirmBuy';
          tx.buyAt = now;
          tx.at = now;
          save();
          if (matched.notice !== null) {
            const origConfirm = window.confirm;
            try { window.confirm = () => true; matched.button.click(); } finally { window.confirm = origConfirm; }
          } else {
            matched.button.click();
          }
          return true;
        }
        const pagMatch = [...(document.body?.innerText || document.body?.textContent || '').matchAll(/Página\s+(\d+)\s*\/\s*(\d+)/gi)];
        const curPage = Number(params.get('p') || pagMatch[0]?.[1] || '1');
        const totalPages = Number(pagMatch[0]?.[2] || '1');
        if (Number.isSafeInteger(curPage) && Number.isSafeInteger(totalPages) && curPage < totalPages && now - (state.lastNavigationAt || 0) >= 1200) {
          try {
            const u = new URL(location.href);
            u.searchParams.set('p', String(curPage + 1));
            state.lastNavigationAt = now;
            save();
            location.assign(u.href);
            return true;
          } catch {}
        }
        return finishCmd(false, 'Mercado alianza: no se encontró oferta de ' + tx.seller + ' dentro de los criterios.');
      }
      if (tx.stage === 'confirmBuy') {
        if (now - (tx.buyAt || 0) < 2000) return true;
        const gold = goldBalance();
        if (Number.isSafeInteger(gold) && Number.isSafeInteger(tx.balanceBefore) && gold <= tx.balanceBefore - tx.price) {
          if (tx.storeAfter !== false && /^18-/.test(String(tx.basis || '')) && (!state.storeMaterialsTx || state.storeMaterialsTx.blocked)) {
            state.storeMaterialsTx = { fromInventory: true, fromPackages: true, stage: 'navigate', at: now };
          }
          return finishCmd(true, 'Mercado alianza: comprado ' + tx.itemName + ' x' + tx.amount + ' a ' + tx.seller + ' por ' + tx.price.toLocaleString('es-ES') + ' oro.', {
            seller: tx.seller,
            basis: tx.basis,
            name: tx.itemName,
            quality: tx.quality,
            amount: tx.amount,
            price: tx.price,
          });
        }
        if (now - (tx.buyAt || now) > 25000) {
          return finishCmd(false, 'Mercado alianza: compra sin confirmar por saldo; no se repetirá.');
        }
        return true;
      }
      return finishCmd(false, 'Mercado alianza: etapa de compra desconocida.');
    }
    return finishCmd(false, 'Mercado alianza: tipo de orden desconocido.');
  }
  function safeGuildMarketCmdTick() {
    try { return guildMarketCmdTick(); } catch {
      const tx = state.guildMarketTx;
      if (tx?.cmdId) {
        const list = Array.isArray(state.pendingGuildAcks) ? state.pendingGuildAcks : [];
        list.push({ id: tx.cmdId, ok: false, detail: 'Mercado alianza: error inesperado en ejecución.', data: null });
        state.pendingGuildAcks = list;
      }
      delete state.guildMarketTx;
      save();
      return false;
    }
  }

  function finishRemoteTx(txKey, cmdId, ok, detail, data = null) {
    const prevTx = state[txKey];
    if (txKey === 'remoteEquipTx' && prevTx?.diagnostic) {
      data = { ...(data || {}), diagnostic: prevTx.diagnostic };
    }
    delete state[txKey];
    if (txKey === 'remoteEquipTx' && Array.isArray(state.remoteEquipQueue) && state.remoteEquipQueue.length) {
      if (ok) {
        const next = state.remoteEquipQueue.shift();
        if (next && typeof next === 'object') {
          state.remoteEquipTx = {
            ...next,
            at: Date.now(),
            ...(prevTx?.unequipSlotDone || prevTx?.originalHash ? { needsOverviewReload: true } : {}),
          };
        }
      } else {
        if (!Array.isArray(state.pendingGuildAcks)) state.pendingGuildAcks = [];
        for (const queued of state.remoteEquipQueue) if (queued?.cmdId) state.pendingGuildAcks.push({ id: queued.cmdId, ok: false, detail: 'Cola de equipo interrumpida tras una operación no confirmada.' });
        state.remoteEquipQueue = [];
      }
    }
    if (cmdId) {
      if (!Array.isArray(state.pendingGuildAcks)) state.pendingGuildAcks = [];
      state.pendingGuildAcks.push({ id: cmdId, ok, detail, data });
    }
    state.message = detail;
    if (txKey === 'remoteEquipTx' && !state.remoteEquipTx && ok) state.remoteSnapshotRequested = true;
    log(detail, ok ? 'success' : 'warn');
    save();
    // Tras un resultado confirmado, regresar al personaje principal permite
    // renovar identidad y enviar los acuses guardados si la vista del
    // mercenario interrumpió el puente. Nunca navegar por un resultado incierto.
    if (((txKey === 'remoteEquipTx' && !state.remoteEquipTx && (ok || data?.restored === true)) || (txKey === 'remoteMercCycleTx' && (ok || data?.restored === true))) && typeof document !== 'undefined') {
      const doll = document.querySelector('#doll')?.value || document.querySelector('#plDoll')?.value || '';
      const mainDoll = document.querySelector('.charmercsel:has(.charmercpic.doll1)');
      const link = document.querySelector('#mainmenu a[href*="mod=overview"]');
      if (/^[2-6]$/.test(String(doll)) && mainDoll && visible(mainDoll)) { mainDoll.click(); return false; }
      if (/^[2-6]$/.test(String(doll)) && link && visible(link)) {
        try {
          const target = new URL(link.getAttribute('href'), location.href);
          if (target.origin === location.origin && target.pathname === '/game/index.php' && target.searchParams.get('mod') === 'overview' && !target.searchParams.has('doll')) link.click();
        } catch {}
      }
    }
    return false;
  }

  function remotePackageFail(message, uncertain = false) {
    const tx = state.remotePackageTx;
    if (!tx) return false;
    if (uncertain) {
      state.remotePackageUnresolved = Array.isArray(state.remotePackageUnresolved) ? state.remotePackageUnresolved : [];
      if (!state.remotePackageUnresolved.includes(tx.hash)) state.remotePackageUnresolved.push(tx.hash);
    }
    return finishRemoteTx('remotePackageTx', tx.cmdId, false, message, { uncertain, stage: tx.stage, name: tx.name, basis: tx.basis });
  }
  // El estado pendiente debe quedar en almacenamiento antes de cada efecto.
  function remotePackagePersist(tx, stage) {
    tx.stage = stage; tx.actionAt = Date.now(); save();
    try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}').remotePackageTx; return saved?.cmdId === tx.cmdId && saved.stage === stage; } catch { return false; }
  }
  function remotePackageTick() {
    const tx=state.remotePackageTx, now=Date.now();
    if (!tx) return false;
    const fail=(message, uncertain=false)=>remotePackageFail('Empaquetado: '+message,uncertain);
    const unsafe=['awaitDrop','awaitListing','cancelTarget','awaitCancel','awaitPackage','claimPackage','awaitClaim','verifyClaimOverview'].includes(tx.stage);
    const scanStage=['packageBaseline','awaitPackage','marketBaseline','awaitListing','awaitCancel'].includes(tx.stage);
    const lastProgress=scanStage ? Math.max(tx.at||0,tx.actionAt||0,tx.scanProgressAt||0) : (tx.actionAt||tx.at||0);
    if (now-lastProgress>180000) return fail('espera agotada; no se repetirá la acción.',unsafe);
    const navigate=(selector, expected, message)=>{
      if (now-(state.lastNavigationAt||0)<3000) return true;
      if (!goldNav(selector,expected,message)) return fail('ruta no verificable.',unsafe);
      return true;
    };
    if (tx.stage==='identify') {
      if (mod!=='guildMarket') return navigate('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Abriendo mercado de alianza.');
      if (now-goldPageOpenedAt<5000) return true;
      const tabs=[...document.querySelectorAll('#inventory_nav a[data-bag-number]')].filter(x=>visible(x) && /^51[2-5]$/.test(x.getAttribute('data-bag-number')||'') && x.getAttribute('data-available')!=='false'), id=String(511+tx.bag), tab=tabs.find(x=>x.getAttribute('data-bag-number')===id), inv=document.querySelector('#inv');
      if (!tab || !inv) return fail('baúl no disponible.');
      if (!tab.classList.contains('current')) { tx.bagSwitchAt=now;save();tab.click();return true; }
      if (tx.bagSwitchAt && now-tx.bagSwitchAt<5000) return true;
      const items=[...inv.querySelectorAll('.ui-draggable[data-hash]')].filter(x=>x.getAttribute('data-hash')===tx.hash && x.getAttribute('data-container-number')===id);
      const el=items[0], item=goldItem(el,true), tooltip=el?.getAttribute('data-tooltip')||'';
      if (items.length!==1 || !item || item.name!==tx.name || item.basis!==tx.basis || el.getAttribute('data-reserved')==='true' || /pergamino|receta|herramienta|material(?:es)? de forja/i.test(tooltip)) return fail('equipo no identificado o reservado.');
      tx.item=item;tx.stage='packageBaseline';tx.at=now;delete tx.scan;save();return true;
    }
    if (tx.stage==='packageBaseline' || tx.stage==='awaitPackage') {
      if (mod!=='packages') return navigate('#menue_packages','packages','Comprobando paquetes de mercado.');
      if (now-goldPageOpenedAt<5000) return true;
      // Antes de vender se revisa el tipo completo. Tras cancelar se busca
      // primero por nombre y, si no aparece, se amplía al tipo completo.
      if(!tx.packageFilter || tx.packageFilter.stage!==tx.stage) {
        const category=(/^(\d+)-\d+$/.exec(tx.item?.basis||'')||[])[1];
        if(!['1','2','3','4','5','6','8','9','15'].includes(category))return fail('tipo de paquete no verificable.',tx.stage==='awaitPackage');
        const words=String(tx.item.name||'').match(/[\p{L}\p{N}]+/gu)||[];
        const term=words.filter(x=>x.length>=3).sort((a,b)=>b.length-a.length)[0]||'';
        tx.packageFilter={stage:tx.stage,type:category,query:tx.stage==='awaitPackage'?term:'',broad:tx.stage==='packageBaseline'||!term};
        delete tx.scan;delete tx.packageSearchAt;save();
      }
      const filter=tx.packageFilter;
      if(params.get('f')!==filter.type || params.get('fq')!=='-1' || (params.get('qry')||'')!==filter.query) {
        if(tx.packageSearchAt){if(now-tx.packageSearchAt<15000)return true;return fail('búsqueda de paquetes sin respuesta.',tx.stage==='awaitPackage');}
        const form=document.querySelector('#pf'), input=form?.querySelector('input[name="qry"]'), type=form?.querySelector('select[name="f"]'), quality=form?.querySelector('select[name="fq"]'), submit=form?.querySelector('[type="submit"]');let u;
        try{u=new URL(form.getAttribute('action'),location.href);}catch{return fail('buscador de paquetes no verificable.',tx.stage==='awaitPackage');}
        if(u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='packages' || u.searchParams.get('submod')!=='search' || String(form.method).toLowerCase()!=='post' || !input || !type || !quality || !visible(submit) || submit.disabled)return fail('buscador de paquetes no verificable.',tx.stage==='awaitPackage');
        input.value=filter.query;type.value=filter.type;quality.value='-1';
        if(type.value!==filter.type || quality.value!=='-1')return fail('filtro de paquetes no disponible.',tx.stage==='awaitPackage');
        tx.packageSearchAt=now;save();submit.click();return true;
      }
      if(tx.packageSearchAt){delete tx.packageSearchAt;save();}
      const box=document.querySelector('#packages'), page=Number(params.get('page')||'1');
      if (!box || !Number.isSafeInteger(page) || page<1 || page>100) return fail('página de paquetes no verificable.',tx.stage==='awaitPackage');
      const scan=tx.scan ||= { stage:tx.stage, pages:[], count:0, fingerprints:[] };
      if (scan.stage!==tx.stage) return fail('lectura de paquetes contradictoria.',true);
      const go=n=>{const u=new URL(location.href);u.searchParams.set('page',String(n));state.lastNavigationAt=now;save();location.assign(u.href);return true;};
      const expected=scan.pages.length ? scan.pages[scan.pages.length-1]+1 : 1;
      if(page!==expected) return go(expected);
      const listed=[...box.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(visible);
      const matches=listed.filter(x=>goldSame(goldItem(x,true),tx.item) && /\bMercado\b/i.test(x.closest('.packageItem')?.textContent||''));
      if(matches.some(x=>!validItemHash(x.getAttribute('data-hash'))))return fail('identificador del paquete coincidente no verificable.',tx.stage==='awaitPackage');
      // Otros paquetes pueden compartir identificador: solo una página completa
      // repetida impide demostrar que la paginación avanzó.
      const fingerprint=listed.map(x=>String(x.getAttribute('data-hash')||'')).sort().join('|');
      scan.fingerprints ||= [];
      if(fingerprint && scan.fingerprints.includes(fingerprint))return fail('la página completa de paquetes se ha repetido.',tx.stage==='awaitPackage');
      if(fingerprint)scan.fingerprints.push(fingerprint);
      scan.count+=matches.length;if(matches.length===1){scan.packagePage=page;scan.packageHash=matches[0].getAttribute('data-hash');}scan.pages.push(page);tx.scanProgressAt=now;save();
      log('Empaquetado ['+String(tx.cmdId||'').slice(0,40)+']: paquetes página '+page+', visibles '+listed.length+', coincidencias '+matches.length+'.');
      if (tx.stage==='packageBaseline' && scan.count) return fail('ya existe un paquete igual; no se anuncia.');
      if (visible(document.querySelector('.paging_right_step'))) {if(page>=100)return fail('demasiadas páginas de paquetes.',tx.stage==='awaitPackage');return go(page+1);}
      if (tx.stage==='packageBaseline') {tx.stage='marketBaseline';tx.at=now;delete tx.scan;save();return true;}
      if(scan.count===0 && !filter.broad){filter.query='';filter.broad=true;delete tx.scan;delete tx.packageSearchAt;save();log('Empaquetado: búsqueda sin coincidencias; ampliando al tipo completo.');return true;}
      if (scan.count!==1) return fail('paquete no confirmado; no se repetirá la cancelación.',true);
      if(tx.destination==='bag') {tx.packagePage=scan.packagePage;tx.packageHash=scan.packageHash;tx.stage='claimPackage';tx.at=now;delete tx.scan;save();return true;}
      return finishRemoteTx('remotePackageTx',tx.cmdId,true,'Objeto devuelto a paquetes desde el mercado.',{ outcome:'packaged', name:tx.name, basis:tx.basis });
    }
    if(tx.stage==='claimPackage' || tx.stage==='awaitClaim') {
      if(mod!=='packages')return navigate('#menue_packages','packages','Comprobando devolución al baúl.');
      const box=document.querySelector('#packages'), inv=document.querySelector('#inv'), page=Number(params.get('page')||'1');
      if(!box || !inv || !Number.isInteger(tx.packagePage) || !validItemHash(tx.packageHash))return fail('paquete o baúl no verificable.',true);
      if(!tx.packageFilter || params.get('f')!==tx.packageFilter.type || params.get('fq')!=='-1' || (params.get('qry')||'')!==tx.packageFilter.query)return fail('el filtro cambió antes de recoger el paquete.',true);
      if(page!==tx.packagePage){const u=new URL(location.href);u.searchParams.set('page',String(tx.packagePage));state.lastNavigationAt=now;save();location.assign(u.href);return true;}
      const tabs=[...document.querySelectorAll('#inventory_nav a[data-bag-number]')].filter(x=>visible(x) && /^51[2-5]$/.test(x.getAttribute('data-bag-number')||'') && x.getAttribute('data-available')!=='false'), id=String(511+tx.destinationBag), tab=tabs.find(x=>x.getAttribute('data-bag-number')===id);
      if(!tab)return fail('baúl de destino no disponible.',true);
      if(!tab.classList.contains('current')){tx.bagSwitchAt=now;save();tab.click();return true;}
      if(tx.bagSwitchAt && now-tx.bagSwitchAt<5000)return true;
      const inBag=[...inv.querySelectorAll('.ui-draggable[data-hash]')].filter(x=>x.getAttribute('data-container-number')===id && goldSame(goldItem(x,true),tx.item));
      const inPackage=[...box.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(x=>x.getAttribute('data-hash')===tx.packageHash && goldSame(goldItem(x,true),tx.item) && /\bMercado\b/i.test(x.closest('.packageItem')?.textContent||''));
      if(tx.stage==='awaitClaim') {
        // El listado de paquetes puede quedar sin actualizar después del doble
        // clic. El identificador original presente una sola vez en el baúl,
        // ausente antes de recogerlo, confirma el traslado pese a esa vista.
        if(inBag.length===1 && (inPackage.length===0 || inBag[0].getAttribute('data-hash')===tx.hash))return finishRemoteTx('remotePackageTx',tx.cmdId,true,'Objeto recuperado en baúl '+tx.destinationBag+'.',{outcome:'bag',bag:tx.destinationBag,name:tx.name,basis:tx.basis});
        const evidence='baúl='+inBag.length+', paquete='+inPackage.length;
        if(tx.claimEvidence!==evidence){tx.claimEvidence=evidence;log('Empaquetado ['+String(tx.cmdId||'').slice(0,40)+']: comprobando recogida ('+evidence+').');save();}
        if(now-tx.actionAt<20000)return true;
        tx.stage='verifyClaimOverview';tx.verifyAt=now;delete tx.bagSwitchAt;save();
        log('Empaquetado: comprobando el baúl en visión general, sin repetir la recogida.');return true;
      }
      if(inBag.length || inPackage.length!==1 || typeof repairFreeRect!=='function' || !repairFreeRect(inv,tx.item,id))return fail('espacio u objeto no verificable para la recogida.',true);
      if(!remotePackagePersist(tx,'awaitClaim'))return fail('no se pudo guardar la recogida.',true);
      inPackage[0].dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));return true;
    }
    if(tx.stage==='verifyClaimOverview') {
      if(mod!=='overview')return navigate('#mainmenu a[href*="mod=overview"]','overview','Comprobando el baúl tras la recogida.');
      if(now-goldPageOpenedAt<5000)return true;
      const inv=document.querySelector('#inv'), id=String(511+tx.destinationBag), tabs=[...document.querySelectorAll('#inventory_nav a[data-bag-number]')].filter(x=>visible(x) && /^51[2-5]$/.test(x.getAttribute('data-bag-number')||'') && x.getAttribute('data-available')!=='false'), tab=tabs.find(x=>x.getAttribute('data-bag-number')===id);
      if(!inv || !tab){if(now-tx.verifyAt<30000)return true;return fail('baúl no verificable tras recogida; no se repetirá.',true);}
      if(!tab.classList.contains('current')){tx.bagSwitchAt=now;save();tab.click();return true;}
      if(tx.bagSwitchAt && now-tx.bagSwitchAt<5000)return true;
      const found=[...inv.querySelectorAll('.ui-draggable[data-hash]')].filter(x=>x.getAttribute('data-container-number')===id && x.getAttribute('data-hash')===tx.hash && x.getAttribute('data-basis')===tx.basis);
      if(found.length===1)return finishRemoteTx('remotePackageTx',tx.cmdId,true,'Objeto recuperado en baúl '+tx.destinationBag+' y confirmado en visión general.',{outcome:'bag',bag:tx.destinationBag,name:tx.name,basis:tx.basis});
      if(now-tx.verifyAt<30000)return true;
      return fail('recogida sin confirmar; no se repetirá.',true);
    }
    if (['marketBaseline','awaitListing','cancelTarget','awaitCancel'].includes(tx.stage)) {
      if (mod!=='guildMarket') return navigate('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Revisando mercado de alianza.');
      if(now-goldPageOpenedAt<5000 || (['awaitListing','awaitCancel'].includes(tx.stage) && now-tx.actionAt<10000))return true;
      const info=goldOfferPage(), table=document.querySelector('#market_item_table');
      if(!info || !table)return fail('mercado o filtros no verificables.',tx.stage!=='marketBaseline');
      const rows=[...table.querySelectorAll('tr')].slice(1), matching=rows.filter(row=>{const c=row.cells||[];return String(c[1]?.textContent||'').trim().normalize('NFKC').toLocaleLowerCase('es')===accountName.trim().normalize('NFKC').toLocaleLowerCase('es') && parseGold(c[2]?.textContent)===10000 && goldSame(goldItem(c[0]?.querySelector('[data-tooltip][data-basis]'),true),tx.item) && !!row.querySelector('input[value="Cancelar"]');});
      if(tx.stage==='cancelTarget') {
        if(info.page!==tx.listingPage){if(now-(state.lastNavigationAt||0)<3000)return true;if(!goldOfferGo(tx.listingPage))return fail('oferta no localizada.',true);return true;}
        const button=matching.length===1 ? matching[0].querySelector('input[value="Cancelar"]') : null;
        if(!visible(button) || button.disabled)return fail('oferta propia no identificada de forma única.',true);
        if(!remotePackagePersist(tx,'awaitCancel'))return fail('no se pudo guardar la cancelación.',true);
        delete tx.scan;save();button.click();return true;
      }
      const scan=tx.scan ||= {stage:tx.stage,pages:[],total:info.total,count:0,listingPage:0,fingerprints:[]};
      if(scan.stage!==tx.stage || scan.total!==info.total)return fail('mercado cambió durante lectura.',tx.stage!=='marketBaseline');
      const expected=scan.pages.length ? scan.pages[scan.pages.length-1]+1 : 1;
      if(info.page!==expected){if(now-(state.lastNavigationAt||0)<3000)return true;if(!goldOfferGo(expected))return fail('no se pudo revisar mercado.',tx.stage!=='marketBaseline');return true;}
      const fp=rows.map(row=>{const c=row.cells||[];return [c[1]?.textContent,c[2]?.textContent,c[0]?.querySelector('[data-hash]')?.getAttribute('data-hash')].join('|');}).join('\n');
      if(fp && scan.fingerprints.includes(fp))return fail('página de mercado repetida.',tx.stage!=='marketBaseline');
      if(fp)scan.fingerprints.push(fp);scan.count+=matching.length;if(matching.length)scan.listingPage=info.page;scan.pages.push(info.page);tx.scanProgressAt=now;save();
      if(info.page<info.total){if(now-(state.lastNavigationAt||0)<3000)return true;if(!goldOfferGo(info.page+1))return fail('no se pudo avanzar en mercado.',tx.stage!=='marketBaseline');return true;}
      if(tx.stage==='marketBaseline') {
        if(scan.count)return fail('ya existe oferta propia idéntica.');
        if(tx.reconcileOnly===true) {
          state.remotePackageUnresolved=(Array.isArray(state.remotePackageUnresolved)?state.remotePackageUnresolved:[]).filter(hash=>hash!==tx.hash);
          return finishRemoteTx('remotePackageTx',tx.cmdId,true,'Operación reconciliada: objeto en baúl y sin oferta ni paquete de mercado idénticos.',{outcome:'reconciled',bag:tx.bag,name:tx.name,basis:tx.basis});
        }
        tx.stage='prepare';delete tx.scan;tx.at=now;save();return true;
      }
      if(tx.stage==='awaitCancel') {if(scan.count)return fail('cancelación no confirmada; no se repetirá.',true);tx.stage='awaitPackage';tx.at=now;delete tx.scan;save();return true;}
      if(scan.count!==1)return fail('anuncio sin confirmar; no se repetirá la venta.',true);
      tx.listingPage=scan.listingPage;tx.stage='cancelTarget';delete tx.scan;save();return true;
    }
    if(tx.stage==='prepare') {
      const tabs=[...document.querySelectorAll('#inventory_nav a[data-bag-number]')].filter(x=>visible(x) && /^51[2-5]$/.test(x.getAttribute('data-bag-number')||'') && x.getAttribute('data-available')!=='false'), id=String(511+tx.bag), tab=tabs.find(x=>x.getAttribute('data-bag-number')===id), inv=document.querySelector('#inv');
      if(!tab || !inv)return fail('baúl de venta no visible.');
      if(!tab.classList.contains('current')){tx.bagSwitchAt=now;save();tab.click();return true;}
      if(tx.bagSwitchAt && now-tx.bagSwitchAt<5000)return true;
      const matches=[...inv.querySelectorAll('.ui-draggable[data-hash]')].filter(x=>x.getAttribute('data-hash')===tx.hash && x.getAttribute('data-container-number')===id && goldSame(goldItem(x,true),tx.item));
      const target=document.querySelector('#market_sell .ui-droppable');
      if(matches.length!==1 || !visible(target) || target.querySelector('[data-basis]'))return fail('objeto o casilla de venta no verificables.');
      if(!remotePackagePersist(tx,'awaitDrop'))return fail('no se pudo guardar el movimiento.');
      if(!dragFood(matches[0],target))return fail('arrastre sin confirmar.',true);return true;
    }
    if(tx.stage==='awaitDrop') {
      const form=document.querySelector('#sellForm'), clone=document.querySelector('#market_sell .ui-droppable [data-tooltip][data-basis]');
      if(!clone || !goldSame(goldItem(clone,true),tx.item) || !form?.querySelector('input[name="sellid"]')?.value){if(now-tx.actionAt<20000)return true;return fail('objeto en formulario sin confirmar.',true);}
      const price=document.querySelector('#preis'), duration=document.querySelector('#dauer'), fee=document.querySelector('#marktgebuehren'), submit=form.querySelector('input[name="anbieten"]');let u;
      try{u=new URL(form.getAttribute('action'),location.href);}catch{return fail('formulario no verificable.',true);}
      if(!price||!duration||!fee||!visible(submit)||submit.disabled||u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='guildMarket'||String(form.method).toLowerCase()!=='post'||/rub[ií]|diamant|premium/i.test(submit.outerHTML))return fail('formulario no verificable.',true);
      duration.value='3';price.value='10000';fee.textContent='';for(const [el,type] of [[duration,'change'],[price,'keyup']]){const e=document.createEvent('Event');e.initEvent(type,true,false);el.dispatchEvent(e);}
      const cost=parseGold(fee.textContent), balance=goldBalance();
      if(duration.value!=='3'||!/^24\s*h/i.test(duration.selectedOptions?.[0]?.textContent||'')||price.value!=='10000'||!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger(balance)||balance<cost)return fail('tarifa o saldo no verificables.',true);
      if(!remotePackagePersist(tx,'awaitListing'))return fail('no se pudo guardar la venta.',true);
      delete tx.scan;save();submit.click();return true;
    }
    return fail('etapa desconocida.',true);
  }

  // Diario de sustitución: no se descarta después de un efecto incierto.
  function mercCycleFinish(ok, detail, uncertain=false) {
    const tx=state.remoteMercCycleTx;if(!tx)return false;
    if(!ok && tx.effects>0)state.remoteMercCycleUnresolved={...tx,uncertain,reason:detail};
    return finishRemoteTx('remoteMercCycleTx',tx.cmdId,ok,detail,{uncertain,doll:tx.doll,stage:tx.stage,gear:tx.gear||[],originalMerc:tx.originalMerc||null,candidate:tx.candidate||null,role:tx.role||null,pending:tx.pending||null,effects:tx.effects||0});
  }
  function mercCycleFits(items,cols,rows) {
    if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<1||rows<1||cols>20||rows>20)return false;
    const cells=Array.from({length:rows},()=>Array(cols).fill(false));
    for(const item of items){let placed=false;
      for(let y=0;y<=rows-item.h&&!placed;y++)for(let x=0;x<=cols-item.w&&!placed;x++){
        let free=true;for(let j=y;j<y+item.h;j++)for(let i=x;i<x+item.w;i++)if(cells[j][i])free=false;
        if(free){for(let j=y;j<y+item.h;j++)for(let i=x;i<x+item.w;i++)cells[j][i]=true;placed=true;}
      }
      if(!placed)return false;
    }
    return true;
  }
  function mercCyclePackageOrigin(el) {
    const text=String(el?.closest?.('.packageItem')?.textContent||'').replace(/\s+/g,' ').trim();
    if (/\bCasa de subastas\b/i.test(text)) return 'Casa de subastas';
    if (/\bMercado\b/i.test(text)) return 'Mercado';
    return null;
  }
  function mercCycleStats(el) {
    const fields=['puntos de vida','fuerza','destreza','agilidad','constitucion','carisma','inteligencia'];
    let rows;try{rows=JSON.parse(el.getAttribute('data-tooltip')).flat(5);}catch{return null;}
    const values={},duplicates=new Set();
    for(const row of rows){if(typeof row!=='string')continue;const m=/^([^:]+):\s*(\d+)\s*$/.exec(row.trim());if(!m)continue;
      const key=m[1].normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();if(!fields.includes(key))continue;
      if(Object.hasOwn(values,key))duplicates.add(key);values[key]=Number(m[2]);}
    return fields.every(k=>Number.isSafeInteger(values[k])&&!duplicates.has(k))?values:null;
  }
  function mercCycleDominates(a,b,role) {
    const keys=['puntos de vida','fuerza','destreza','agilidad','constitucion','carisma','inteligencia'];
    if(!a||!b||!keys.every(k=>Number.isSafeInteger(a[k])&&Number.isSafeInteger(b[k])))return false;
    // For damage dealers permit a constitution tradeoff only when displayed
    // life and every other attribute do not fall and an attack stat rises.
    if(role==='task2')return keys.filter(k=>k!=='constitucion').every(k=>a[k]>=b[k])&&['fuerza','destreza','carisma'].some(k=>a[k]>b[k]);
    return keys.every(k=>a[k]>=b[k])&&keys.some(k=>a[k]>b[k]);
  }
  function mercCycleCompatible(candidate,original,role) {
    return candidate===original || (candidate==='15-6' && original==='15-16' && role==='task1');
  }
  function mercCycleSameStats(a,b) {
    const keys=['puntos de vida','fuerza','destreza','agilidad','constitucion','carisma','inteligencia'];
    return !!a&&!!b&&keys.every(k=>Number.isSafeInteger(a[k])&&a[k]===b[k]);
  }
  function mercCycleOriginalRect(inv,item,excludeHash='') {
    const box=inv.getBoundingClientRect(),cols=Math.round(inv.clientWidth/32),rows=Math.round(inv.clientHeight/32),x=item.origin.x-1,y=item.origin.y-1;
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x+item.w>cols||y+item.h>rows||!Number.isFinite(box.width)||!Number.isFinite(box.height)||box.width<=0||box.height<=0)return null;
    const cw=box.width/cols,ch=box.height/rows,free={left:box.left+x*cw,top:box.top+y*ch,width:item.w*cw,height:item.h*ch};
    for(const other of inv.querySelectorAll('.ui-draggable')){
      if(excludeHash&&other.getAttribute('data-hash')===excludeHash)continue;
      const r=other.getBoundingClientRect();if(![r.left,r.right,r.top,r.bottom,r.width,r.height].every(Number.isFinite)||r.width<=0||r.height<=0)return null;
      if(r.left<free.left+free.width&&r.right>free.left&&r.top<free.top+free.height&&r.bottom>free.top)return null;
    }
    return free;
  }
  function mercCycleTick() {
    const tx=state.remoteMercCycleTx,now=Date.now();if(!tx)return false;
    const fail=(msg,uncertain=false)=>mercCycleFinish(false,'Ciclo mercenario: '+msg,uncertain);
    if(now-(tx.progressAt||tx.at)>180000)return fail('espera agotada; diario conservado.',!!tx.pending);
    const doll=String(tx.doll),scrollSlot=String(Number(doll)+9);
    const enter=wanted=>{
      const current=document.querySelector('#doll')?.value||document.querySelector('#plDoll')?.value||params.get('doll')||'1';
      if(mod==='overview'&&current===String(wanted))return true;
      if(now-(state.lastNavigationAt||0)<1200)return false;
      const sh=params.get('sh')||(()=>{try{return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh');}catch{return '';}})();
      if(!sh){fail('sesión no disponible.',!!tx.pending);return false;}
      state.lastNavigationAt=now;save();location.assign('/game/index.php?mod=overview&doll='+encodeURIComponent(wanted)+'&sh='+encodeURIComponent(sh));return false;
    };
    const bag=index=>{
      const id=String(511+Number(index)),links=[...document.querySelectorAll('#inventory_nav a[data-bag-number]')].filter(x=>visible(x) && /^51[2-5]$/.test(x.getAttribute('data-bag-number')||'')),tab=links.find(x=>x.getAttribute('data-bag-number')===id),inv=document.querySelector('#inv');
      if(!tab||!inv||tab.getAttribute('data-available')!=='true'){fail('baúl '+index+' inactivo o no verificable.',!!tx.pending);return null;}
      if(!tab.classList.contains('current')){if(!tx.bagRequestedAt||now-tx.bagRequestedAt>5000){tx.bagRequestedAt=now;save();tab.click();}return null;}
      if(tx.bagRequestedAt&&now-tx.bagRequestedAt<5000)return null;
      if(tx.bagRequestedAt){delete tx.bagRequestedAt;save();}return inv;
    };
    const inSlot=(slot,hash)=>[...document.querySelectorAll('#char .ui-draggable[data-hash]')].filter(e=>e.getAttribute('data-container-number')===String(slot)&&e.getAttribute('data-hash')===hash);
    const inBag=(inv,hash)=>{const active=document.querySelector('#inventory_nav a.current')?.getAttribute('data-bag-number');return [...inv.querySelectorAll('.ui-draggable[data-hash]')].filter(e=>e.getAttribute('data-hash')===hash && active && e.getAttribute('data-container-number')===active);};
    const name=e=>{try{return String(JSON.parse(e.getAttribute('data-tooltip'))?.[0]?.[0]?.[0]||'').trim();}catch{return '';}};
    if(tx.stage==='scanMercPackages'||tx.stage==='findMercPackage'){
      const desired=tx.stage,scan=tx.packageScan ||= {stage:desired,pages:[],fingerprints:[],items:[]};
      if(scan.stage!==desired)return fail('diario de paquetes contradictorio.',!!tx.effects);
      if(mod!=='packages'||params.get('f')!=='15'||params.get('fq')!=='-1'||(params.get('qry')||'')!==''){
        if(now-(state.lastNavigationAt||0)<1200)return true;
        const sh=params.get('sh')||(()=>{try{return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh');}catch{return '';}})();
        if(!sh)return fail('sesión no disponible para buscar paquetes.');
        state.lastNavigationAt=now;save();location.assign('/game/index.php?mod=packages&f=15&fq=-1&qry=&page=1&sh='+encodeURIComponent(sh));return true;
      }
      if(now-goldPageOpenedAt<5000)return true;
      const box=document.querySelector('#packages'),page=Number(params.get('page')||'1');
      if(!box||!Number.isSafeInteger(page)||page<1||page>100)return fail('página de mercenarios no verificable.');
      const go=n=>{const u=new URL(location.href);u.searchParams.set('page',String(n));state.lastNavigationAt=now;save();location.assign(u.href);return true;};
      const expected=scan.pages.length?scan.pages[scan.pages.length-1]+1:1;if(page!==expected)return go(expected);
      const listed=[...box.querySelectorAll('.packageItem .ui-draggable[data-hash][data-basis]')].filter(visible);
      const fingerprint=listed.map(e=>String(e.getAttribute('data-hash')||'')).sort().join('|');
      const next=visible(document.querySelector('.paging_right_step'));
      if((fingerprint&&scan.fingerprints.includes(fingerprint))||(!fingerprint&&next))return fail('paginación de paquetes repetida o vacía.');
      if(fingerprint)scan.fingerprints.push(fingerprint);
      for(const e of listed){const basis=e.getAttribute('data-basis'),hash=e.getAttribute('data-hash'),stats=mercCycleStats(e),level=Number(e.getAttribute('data-level')),label=name(e),w=Number(e.getAttribute('data-measurement-x')),h=Number(e.getAttribute('data-measurement-y'));
        if(!/^15-\d+$/.test(basis||'')||!validItemHash(hash)||!label||!Number.isInteger(level)||level<1||!Number.isInteger(w)||w<1||w>8||!Number.isInteger(h)||h<1||h>5||!stats)return fail('paquete de mercenario sin datos completos.');
        const packageId=String(e.closest?.('.packageItem')?.querySelector?.('input[name="packages[]"]')?.value||'');
        scan.items.push({hash,basis,name:label,level,w,h,stats,page,origin:mercCyclePackageOrigin(e),packageId:/^\d{1,24}$/.test(packageId)?packageId:null});}
      if(JSON.stringify(scan.items).length>12000)return fail('demasiados mercenarios para devolver la captura completa.');
      scan.pages.push(page);tx.progressAt=now;save();log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: paquetes página '+page+', mercenarios '+listed.length+'.');
      if(next){if(page>=100)return fail('demasiadas páginas de paquetes.');return go(page+1);}
      if(desired==='scanMercPackages'){
        return finishRemoteTx('remoteMercCycleTx',tx.cmdId,true,'Escaneo completo de mercenarios en paquetes.',{complete:true,items:scan.items,pages:scan.pages});
      }
      const found=scan.items.filter(x=>x.hash===tx.hash&&x.basis===tx.basis&&x.name===tx.name);
      if(found.length!==1)return fail('paquete ausente o duplicado; no se recogió.');
      const level=Number((document.querySelector('#header_values_level')?.textContent||'').replace(/\D/g,''));
      if(!mercCycleCompatible(found[0].basis,tx.originalMerc.basis,tx.role)||!level||found[0].level>level+16||!mercCycleDominates(found[0].stats,tx.originalStats,tx.role))return fail('el paquete ya no representa una mejora inequívoca o supera el nivel permitido.');
      tx.packagePage=found[0].page;tx.packageStats=found[0].stats;tx.packageLevel=found[0].level;tx.packageWidth=found[0].w;tx.packageHeight=found[0].h;delete tx.packageScan;tx.stage='packageTempPreflight';tx.progressAt=now;save();return true;
    }
    if(tx.pending?.kind==='packageClaim'){
      const p=tx.pending;
      if(now-p.at<2500)return true;
      if(!enter('2'))return true;const inv=bag(p.bag);if(!inv)return true;
      const found=inBag(inv,p.hash);
      if(found.length===1&&found[0].getAttribute('data-basis')===tx.basis&&name(found[0])===tx.name&&mercCycleSameStats(mercCycleStats(found[0]),tx.packageStats)){
        log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: recogida confirmada en baúl '+p.bag+'.');delete tx.pending;tx.sourcePackage=false;tx.stage='checkCandidate';tx.progressAt=now;save();return true;}
      if(now-p.at<20000)return true;
      if(!p.refreshedAt){p.refreshedAt=now;tx.progressAt=now;save();log('Ciclo mercenario: verificando recogida tras recarga, sin repetirla.');location.reload();return true;}
      if(now-p.refreshedAt<20000)return true;return fail('recogida de paquete sin confirmar; no se repetirá.',true);
    }
    const move=(kind,item,slot,bagIndex,next,advance=false)=>{
      const inv=document.querySelector('#inv'),slotEl=document.querySelector('#char > .ui-droppable[data-container-number="'+String(slot)+'"]');
      if(!inv||!slotEl||!visible(slotEl))return fail('ranura o baúl no verificable.');
      const equipped=inSlot(slot,item.hash),stored=inBag(inv,item.hash);let from,target;
      if(kind==='toBag'){
        if(equipped.length!==1||stored.length)return fail('origen de '+item.name+' ambiguo.');
        let free;
        if(item.origin)free=mercCycleOriginalRect(inv,item);
        else free=repairFreeRect(inv,{width:item.w,height:item.h},String(511+bagIndex));
        if(!free)return fail('sin espacio verificable para '+item.name+'.');from=equipped[0];target={getBoundingClientRect:()=>free};
      }else{
        if(stored.length!==1||slotEl.querySelector('.ui-draggable')||equipped.length)return fail('destino de '+item.name+' ambiguo.');from=stored[0];target=slotEl;
      }
      tx.pending={kind,hash:item.hash,slot:String(slot),bag:bagIndex,next,advance,at:now};tx.effects=(tx.effects||0)+1;tx.progressAt=now;save();
      let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}').remoteMercCycleTx;}catch{}
      if(saved?.cmdId!==tx.cmdId||saved.pending?.hash!==item.hash||saved.pending?.kind!==kind)return fail('no se pudo guardar el diario.');
      log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: '+kind+' ranura '+slot+', '+item.name+'.');
      if(!dragFood(from,target))return fail('arrastre sin confirmar; no se repetirá.',true);return true;
    };
    if(tx.pending){
      const p=tx.pending,wanted=['strip','restoreGear'].includes(p.next)?doll:'2';
      if(!enter(wanted))return true;const inv=bag(p.bag);if(!inv)return true;
      const dialog=document.querySelector('#blackoutDialogsoulboundConfirm');
      if(dialog&&visible(dialog)){
        const text=(document.querySelector('#dialogTxtsoulboundConfirm')?.textContent||'').replace(/\s+/g,' ').trim(),confirm=document.querySelector('#linksoulboundConfirm');
        if(p.kind!=='toSlot'||!['detachNew','startRestore'].includes(p.next)||!/^Este objeto quedar[aá] vinculado al alma tan pronto como te lo pongas!$/i.test(text)||!confirm||!visible(confirm))return fail('aviso de vinculación no reconocido.',true);
        if(!p.boundConfirmedAt){p.boundConfirmedAt=now;p.at=now;save();let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}').remoteMercCycleTx;}catch{}
          if(saved?.cmdId!==tx.cmdId||saved.pending?.boundConfirmedAt!==now)return fail('no se pudo guardar la confirmación de vinculación.',true);
          log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: confirmación de vinculación enviada.');confirm.click();return true;}
        if(now-p.boundConfirmedAt<15000)return true;return fail('vinculación sin confirmar; no se repetirá.',true);
      }
      if(p.kind==='toSlot'&&['detachNew','startRestore'].includes(p.next)&&p.boundConfirmedAt&&inBag(inv,p.hash).length===0&&inSlot(p.slot,p.hash).length===0){
        const occupants=[...document.querySelectorAll('#char .ui-draggable[data-hash]')].filter(e=>e.getAttribute('data-container-number')===p.slot);
        const e=occupants[0],item=p.next==='detachNew'?tx.candidate:tx.originalMerc;
        if(occupants.length===1&&validItemHash(e.getAttribute('data-hash'))&&e.getAttribute('data-basis')===item.basis&&name(e)===item.name&&Number(e.getAttribute('data-level'))===item.level&&e.getAttribute('data-soulbound-to')){
          item.originalHash ||= item.hash;item.hash=e.getAttribute('data-hash');p.hash=item.hash;save();log('Ciclo mercenario: identificador actualizado tras vinculación confirmada.');
        }
      }
      const equipped=inSlot(p.slot,p.hash).length,stored=inBag(inv,p.hash).length;
      const confirmed=p.kind==='toBag' ? stored===1&&equipped===0 : stored===0&&equipped===1;
      if(confirmed){log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: confirmado '+p.kind+' ranura '+p.slot+'.');tx.stage=p.next;if(p.advance)tx.index++;delete tx.pending;tx.progressAt=now;save();return true;}
      if(now-p.at<20000)return true;
      if(!p.refreshedAt){p.refreshedAt=now;tx.progressAt=now;save();log('Ciclo mercenario: recargando para verificar ranura '+p.slot+', sin repetir el movimiento.');location.reload();return true;}
      if(now-p.refreshedAt<20000)return true;
      return fail('movimiento de ranura '+p.slot+' sin confirmar; no se repetirá.',true);
    }
    if(tx.stage==='captureScroll'){
      if(!enter('2'))return true;
      const els=[...document.querySelectorAll('#char .ui-draggable[data-basis^="15-"]')].filter(e=>e.getAttribute('data-container-number')===scrollSlot);
      const e=els[0];if(els.length!==1||!validItemHash(e.getAttribute('data-hash')))return fail('pergamino original no identificable.');
      tx.originalMerc={hash:e.getAttribute('data-hash'),basis:e.getAttribute('data-basis'),name:name(e),level:Number(e.getAttribute('data-level')),w:Number(e.getAttribute('data-measurement-x')),h:Number(e.getAttribute('data-measurement-y'))};
      if(!tx.originalMerc.name||!Number.isInteger(tx.originalMerc.level)||tx.originalMerc.level<1||!Number.isInteger(tx.originalMerc.w)||!Number.isInteger(tx.originalMerc.h)||tx.originalMerc.w<1||tx.originalMerc.h<1)return fail('datos del mercenario original incompletos.');
      if(tx.upgrade){const expected=tx.expectedOriginal;tx.originalStats=mercCycleStats(e);
        if(!expected||expected.name!==tx.originalMerc.name||expected.basis!==tx.originalMerc.basis||Number(expected.level)!==tx.originalMerc.level||!tx.originalStats)return fail('mercenario original o atributos cambiaron desde el análisis.');}
      tx.stage='captureGear';tx.progressAt=now;save();log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: pergamino original '+tx.originalMerc.name+', ranura '+scrollSlot+', identificador '+tx.originalMerc.hash+'.');return true;
    }
    if(tx.stage==='captureGear'){
      if(!enter(doll))return true;
      const els=[...document.querySelectorAll('#char .ui-draggable[data-basis]')].filter(visible),active=[...document.querySelectorAll('#task1.active,#task2.active,#task3.active,#task4.active')];
      const gear=els.map(e=>({slot:e.getAttribute('data-container-number'),hash:e.getAttribute('data-hash'),basis:e.getAttribute('data-basis'),name:name(e),w:Number(e.getAttribute('data-measurement-x')),h:Number(e.getAttribute('data-measurement-y'))}));
      if(active.length!==1||!Number.isInteger(tx.expectedGearCount)||gear.length!==tx.expectedGearCount||gear.some(x=>!/^([2-7]|9|10|11)$/.test(x.slot)||!validItemHash(x.hash)||!x.name||!Number.isInteger(x.w)||!Number.isInteger(x.h)||x.w<1||x.h<1)||new Set(gear.map(x=>x.slot)).size!==gear.length)return fail('equipo o rol no identificables, o cantidad distinta a la captura previa.');
      tx.role=active[0].id;tx.gear=gear.sort((a,b)=>b.h*b.w-a.h*a.w);tx.index=0;tx.stage='checkCandidate';tx.progressAt=now;save();
      log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: diario con '+gear.length+' piezas y rol '+tx.role+'.');
      for(const piece of gear)log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: ranura '+piece.slot+', identificador '+piece.hash+', '+piece.name+'.');
      return true;
    }
    if(tx.stage==='checkCandidate'){
      if(tx.sourcePackage){tx.stage='findMercPackage';tx.progressAt=now;save();return true;}
      if(!enter(doll))return true;const inv=bag(tx.bag);if(!inv)return true;
      const found=inBag(inv,tx.hash);if(found.length!==1||found[0].getAttribute('data-basis')!==tx.basis||name(found[0])!==tx.name)return fail('Lancero no identificable en el baúl.');
      const el=found[0];tx.candidate={hash:tx.hash,basis:tx.basis,name:tx.name,level:Number(el.getAttribute('data-level')),w:Number(el.getAttribute('data-measurement-x')),h:Number(el.getAttribute('data-measurement-y')),origin:{x:Number(el.getAttribute('data-position-x')),y:Number(el.getAttribute('data-position-y'))}};
      if(!Number.isInteger(tx.candidate.level)||tx.candidate.level<1||!Number.isInteger(tx.candidate.w)||!Number.isInteger(tx.candidate.h)||tx.candidate.w<1||tx.candidate.h<1||!Number.isInteger(tx.candidate.origin.x)||!Number.isInteger(tx.candidate.origin.y)||tx.candidate.origin.x<1||tx.candidate.origin.y<1)return fail('nivel, dimensiones o posición del Lancero no verificables.');
      if(tx.upgrade){const level=Number((document.querySelector('#header_values_level')?.textContent||'').replace(/\D/g,'')),stats=mercCycleStats(el);
        if(!mercCycleCompatible(tx.candidate.basis,tx.originalMerc.basis,tx.role)||!level||tx.candidate.level>level+16||!mercCycleDominates(stats,tx.originalStats,tx.role))return fail('el candidato ya no es una mejora inequívoca o no cumple nivel.');tx.candidate.stats=stats;}
      if(!mercCycleOriginalRect(inv,tx.candidate,tx.candidate.hash))return fail('la posición original del Lancero no se puede conservar.');
      tx.stage='preflight';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='packageTempPreflight'){
      if(mod!=='packages')return fail('vista de paquetes interrumpida antes de recoger.');const inv=bag(tx.tempBag);if(!inv)return true;
      if(!repairFreeRect(inv,{width:tx.originalMerc.w,height:tx.originalMerc.h},String(511+tx.tempBag)))return fail('sin espacio verificable para el mercenario original.');tx.stage='packageDestPreflight';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='packageDestPreflight'){
      if(mod!=='packages')return fail('vista de paquetes interrumpida antes de recoger.');const inv=bag(tx.bag);if(!inv)return true;
      if(!repairFreeRect(inv,{width:tx.packageWidth,height:tx.packageHeight},String(511+tx.bag)))return fail('baúl de recogida sin espacio verificable.');
      tx.stage='collectMercPackage';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='collectMercPackage'){
      if(mod!=='packages'||params.get('f')!=='15'||params.get('fq')!=='-1')return fail('filtro de paquetes cambió antes de recoger.');
      if(now-goldPageOpenedAt<5000)return true;
      const page=Number(params.get('page')||'1');if(page!==tx.packagePage){const u=new URL(location.href);u.searchParams.set('page',String(tx.packagePage));state.lastNavigationAt=now;save();location.assign(u.href);return true;}
      const inv=bag(tx.bag);if(!inv)return true;
      const found=[...document.querySelectorAll('#packages .packageItem .ui-draggable[data-hash][data-basis]')].filter(e=>visible(e)&&e.getAttribute('data-hash')===tx.hash&&e.getAttribute('data-basis')===tx.basis&&Number(e.getAttribute('data-level'))===tx.packageLevel&&Number(e.getAttribute('data-measurement-x'))===tx.packageWidth&&Number(e.getAttribute('data-measurement-y'))===tx.packageHeight&&name(e)===tx.name&&mercCycleSameStats(mercCycleStats(e),tx.packageStats));
      const free=repairFreeRect(inv,{width:tx.packageWidth,height:tx.packageHeight},String(511+tx.bag));
      if(found.length!==1||!free)return fail('paquete o espacio ya no verificables.');
      tx.pending={kind:'packageClaim',hash:tx.hash,bag:tx.bag,at:now};tx.effects=(tx.effects||0)+1;tx.progressAt=now;save();
      let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}').remoteMercCycleTx;}catch{}
      if(saved?.cmdId!==tx.cmdId||saved.pending?.kind!=='packageClaim'||saved.pending?.hash!==tx.hash)return fail('no se pudo guardar la recogida.',true);
      log('Ciclo mercenario ['+String(tx.cmdId).slice(0,40)+']: recogida enviada una sola vez.');
      if(!dragFood(found[0],{getBoundingClientRect:()=>free}))return fail('recogida enviada sin confirmar; no se repetirá.',true);return true;
    }
    if(tx.stage==='preflight'){
      if(!enter(doll))return true;const inv=bag(tx.tempBag);if(!inv)return true;
      if(!repairFreeRect(inv,{width:tx.originalMerc.w,height:tx.originalMerc.h},String(511+tx.tempBag)))return fail('sin espacio verificable para el mercenario original.');
      // El juego conserva el equipo al retirar y volver a colocar el mercenario.
      // Solo las transacciones nuevas usan este camino; las ya iniciadas conservan su diario.
      tx.preserveGear=true;tx.stage='detachOld';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='strip'){
      if(!enter(doll))return true;const inv=bag(tx.tempBag);if(!inv)return true;
      if(tx.index<tx.gear.length)return move('toBag',tx.gear[tx.index],tx.gear[tx.index].slot,tx.tempBag,'strip',true);
      tx.stage='detachOld';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='detachOld'){if(!enter('2'))return true;const inv=bag(tx.tempBag);if(!inv)return true;return move('toBag',tx.originalMerc,scrollSlot,tx.tempBag,'attachNew');}
    if(tx.stage==='attachNew'){if(!enter('2'))return true;const inv=bag(tx.bag);if(!inv)return true;return move('toSlot',tx.candidate,scrollSlot,tx.bag,'detachNew');}
    if(tx.stage==='detachNew'){
      if(tx.upgrade&&!tx.rollbackReason){tx.stage='verifyUpgradeGear';tx.progressAt=now;save();return true;}
      if(!enter('2'))return true;const inv=bag(tx.bag);if(!inv)return true;return move('toBag',tx.candidate,scrollSlot,tx.bag,'attachOld');}
    if(tx.stage==='attachOld'){if(!enter('2'))return true;const inv=bag(tx.tempBag);if(!inv)return true;return move('toSlot',tx.originalMerc,scrollSlot,tx.tempBag,'startRestore');}
    if(tx.stage==='startRestore'){tx.index=0;tx.stage=tx.preserveGear?'restoreRole':'restoreGear';tx.progressAt=now;save();return true;}
    if(tx.stage==='restoreGear'){
      if(!enter(doll))return true;const inv=bag(tx.tempBag);if(!inv)return true;
      if(tx.index<tx.gear.length)return move('toSlot',tx.gear[tx.index],tx.gear[tx.index].slot,tx.tempBag,'restoreGear',true);
      tx.stage='restoreRole';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='restoreRole'){
      if(!enter(doll))return true;const current=document.querySelector('#'+tx.role);
      if(!current||!visible(current))return fail('rol original no verificable.');
      if(current.classList.contains('active')){tx.stage='verifyScroll';tx.progressAt=now;save();return true;}
      tx.stage='awaitRole';tx.roleAt=now;tx.effects++;save();let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}').remoteMercCycleTx;}catch{}
      if(saved?.stage!=='awaitRole'||saved.cmdId!==tx.cmdId)return fail('no se pudo guardar el cambio de rol.');current.click();return true;
    }
    if(tx.stage==='awaitRole'){
      if(!enter(doll))return true;if(document.querySelector('#'+tx.role)?.classList.contains('active')){tx.stage='verifyScroll';tx.progressAt=now;save();return true;}
      if(now-tx.roleAt<15000)return true;return fail('rol original sin confirmar; no se repetirá.',true);
    }
    if(tx.stage==='verifyUpgradeGear'){
      if(!enter(doll))return true;
      const equipped=[...document.querySelectorAll('#char .ui-draggable[data-basis]')].filter(visible),role=document.querySelector('#'+tx.role);
      if(equipped.length!==tx.gear.length||tx.gear.some(x=>inSlot(x.slot,x.hash).length!==1)||!role||!visible(role)){
        tx.rollbackReason='El candidato no conserva el equipo o el rol verificables.';tx.stage='detachNew';tx.progressAt=now;save();log('Ciclo mercenario: '+tx.rollbackReason+' Restaurando original.');return true;}
      if(!role.classList.contains('active')){
        tx.stage='awaitUpgradeRole';tx.roleAt=now;tx.effects++;save();let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}').remoteMercCycleTx;}catch{}
        if(saved?.stage!=='awaitUpgradeRole'||saved.cmdId!==tx.cmdId)return fail('no se pudo guardar el cambio de rol.');role.click();return true;}
      tx.stage='verifyUpgradeScroll';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='awaitUpgradeRole'){
      if(!enter(doll))return true;if(document.querySelector('#'+tx.role)?.classList.contains('active')){tx.stage='verifyUpgradeScroll';tx.progressAt=now;save();return true;}
      if(now-tx.roleAt<15000)return true;return fail('rol del candidato sin confirmar; no se repetirá.',true);
    }
    if(tx.stage==='verifyUpgradeScroll'){
      if(!enter('2'))return true;const inv=bag(tx.tempBag);if(!inv)return true;
      if(tx.roleAt&&inSlot(scrollSlot,tx.candidate.hash).length===0&&inBag(inv,tx.originalMerc.hash).length===1){
        const found=[...document.querySelectorAll('#char .ui-draggable[data-hash]')].filter(e=>e.getAttribute('data-container-number')===scrollSlot);
        const e=found[0];if(found.length===1&&validItemHash(e.getAttribute('data-hash'))&&e.getAttribute('data-basis')===tx.candidate.basis&&Number(e.getAttribute('data-level'))===tx.candidate.level&&name(e)===tx.candidate.name&&mercCycleSameStats(mercCycleStats(e),tx.candidate.stats)){
          tx.candidate.originalHash ||= tx.candidate.hash;tx.candidate.hash=e.getAttribute('data-hash');save();log('Ciclo mercenario: identificador actualizado tras cambio de rol y comparación de atributos.');}
      }
      if(inSlot(scrollSlot,tx.candidate.hash).length!==1||inBag(inv,tx.originalMerc.hash).length!==1)return fail('destino final del candidato o del original no verificable.',true);
      return mercCycleFinish(true,'Mejora de mercenario equipada; original conservado en baúl '+tx.tempBag+'.');
    }
    if(tx.stage==='reconcileSource'){
      if(!enter('2'))return true;const inv=bag(tx.bag);if(!inv)return true;
      if(inBag(inv,tx.candidate.hash).length!==0)return fail('el candidato sigue en el baúl de origen; conciliación sin cambios.',true);
      tx.stage='reconcileScroll';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='reconcileScroll'){
      if(!enter('2'))return true;const inv=bag(tx.tempBag);if(!inv)return true;
      const found=[...document.querySelectorAll('#char .ui-draggable[data-hash]')].filter(e=>e.getAttribute('data-container-number')===scrollSlot),e=found[0];
      if(inBag(inv,tx.originalMerc.hash).length!==1||found.length!==1||!validItemHash(e.getAttribute('data-hash'))||e.getAttribute('data-basis')!==tx.candidate.basis||Number(e.getAttribute('data-level'))!==tx.candidate.level||name(e)!==tx.candidate.name||!mercCycleSameStats(mercCycleStats(e),tx.candidate.stats))return fail('identidad o ubicación sin confirmar; conciliación sin cambios.',true);
      tx.candidate.originalHash ||= tx.candidate.hash;tx.candidate.hash=e.getAttribute('data-hash');tx.stage='reconcileGear';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='reconcileGear'){
      if(!enter(doll))return true;const equipped=[...document.querySelectorAll('#char .ui-draggable[data-basis]')].filter(visible);
      if(equipped.length!==tx.gear.length||tx.gear.some(x=>inSlot(x.slot,x.hash).length!==1)||!document.querySelector('#'+tx.role)?.classList.contains('active'))return fail('equipo o rol sin confirmar; conciliación sin cambios.',true);
      if(state.remoteMercCycleUnresolved?.cmdId!==tx.reconcileOriginalCmdId)return fail('diario original ha cambiado; conciliación sin cambios.',true);
      delete state.remoteMercCycleUnresolved;save();
      return finishRemoteTx('remoteMercCycleTx',tx.cmdId,true,'Mejora reconciliada: candidato equipado, equipo y rol verificados; original conservado.',{reconciles:tx.reconcileOriginalCmdId,candidate:tx.candidate,originalMerc:tx.originalMerc,gear:tx.gear,role:tx.role,effects:0});
    }
    if(tx.stage==='verifyScroll'){
      if(!enter('2'))return true;const inv=bag(tx.bag);if(!inv)return true;
      const restored=inBag(inv,tx.candidate.hash);
      if(inSlot(scrollSlot,tx.originalMerc.hash).length!==1||restored.length!==1||Number(restored[0].getAttribute('data-position-x'))!==tx.candidate.origin.x||Number(restored[0].getAttribute('data-position-y'))!==tx.candidate.origin.y)return fail('pergaminos o posición final no verificables.',true);
      tx.stage='verifyGear';tx.progressAt=now;save();return true;
    }
    if(tx.stage==='verifyGear'){
      if(!enter(doll))return true;const inv=bag(tx.tempBag);if(!inv)return true;
      const equipped=[...document.querySelectorAll('#char .ui-draggable[data-basis]')].filter(visible);
      if(inBag(inv,tx.originalMerc.hash).length!==0||equipped.length!==tx.gear.length||!document.querySelector('#'+tx.role)?.classList.contains('active')||tx.gear.some(x=>inSlot(x.slot,x.hash).length!==1))return fail('baúl temporal, equipo o rol final no coinciden con el diario.',true);
      if(tx.rollbackReason)return finishRemoteTx('remoteMercCycleTx',tx.cmdId,false,'Mejora cancelada; mercenario original, equipo y rol restaurados.',{restored:true,reason:tx.rollbackReason,effects:tx.effects});
      return mercCycleFinish(true,'Lancero probado; mercenario original, equipo y rol restaurados.');
    }
    return fail('etapa desconocida.',true);
  }

  function safeRemoteActionTick() {
    try {
      const entries = [
        [state.remoteMercCycleTx, 'Ciclo mercenario', mercCycleTick],
        [state.remotePackageTx, 'Empaquetado', remotePackageTick],
        [state.remoteAuctionBidTx, 'Subasta', remoteAuctionBidTick],
        [state.remoteEquipTx, 'Equipo', remoteEquipTick],
        [state.remoteMercRoleTx, 'Mercenario', remoteMercRoleTick],
      ];
      for (const [tx, label, tick] of entries) if (tx) {
        const stage = String(tx.stage || 'inicio').slice(0, 40);
        if (tx._diagnosticStage !== stage) {
          tx._diagnosticStage = stage;
          if (tx === state.remoteEquipTx) {
            tx.diagnostic ||= { stages: [] };
            tx.diagnostic.stages ||= [];
            if (tx.diagnostic.stages.length < 40) tx.diagnostic.stages.push({ stage, at: Date.now() });
          }
          log(label + (tx === state.remoteEquipTx ? ' [' + String(tx.cmdId || '').slice(0, 40) + ']' : '') + ': etapa ' + stage + (tx.doll ? ', doll ' + String(tx.doll).slice(0, 2) : '') + '.'); save();
        }
        return tick();
      }
    } catch (err) {
      const msg = 'Error interno en acción remota; resultado de operación desconocido.';
      if (state.remoteMercCycleTx) return mercCycleFinish(false,msg,true);
      if (state.remotePackageTx) return remotePackageFail(msg, true);
      if (state.remoteAuctionBidTx) return finishRemoteTx('remoteAuctionBidTx', state.remoteAuctionBidTx.cmdId, false, msg);
      if (state.remoteEquipTx) return finishRemoteTx('remoteEquipTx', state.remoteEquipTx.cmdId, false, msg, { uncertain: true });
      if (state.remoteMercRoleTx) return finishRemoteTx('remoteMercRoleTx', state.remoteMercRoleTx.cmdId, false, msg);
    }
    return false;
  }

  function remoteAuctionBidTick() {
    const tx = state.remoteAuctionBidTx;
    if (!tx) return false;
    const now = Date.now();
    if (now - (tx.at || 0) > 75000) return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, tx.stage==='awaitBid' ? 'Puja enviada sin confirmar; no se repetirá.' : 'Puja remota agotó el tiempo de espera.', {auctionId:tx.auctionId, uncertain:tx.stage==='awaitBid'});
    const contract = /^15-\d+$/.test(String(tx.basis||''));
    const wantMercs = !contract && (tx.ttype === 'mercs' || String(tx.ttype) === '3');
    const basisCat = /^(\d+)-\d+$/.exec(String(tx.basis || ''))?.[1];
    const desiredType = contract ? '15' : (!tx.triedAllTypes && ['1','2','3','4','5','6','8','9'].includes(basisCat) ? basisCat : '0');
    const onRightTab = mod === 'auction' && (wantMercs ? params.get('ttype') === '3' : params.get('ttype') !== '3') && (params.get('itemType') || '0') === desiredType;
    if (!onRightTab) {
      if (now - (state.lastNavigationAt || 0) < 1200) return true;
      const shKey = params.get('sh') || (() => { try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href || '', location.href).searchParams.get('sh'); } catch { return ''; } })();
      if (!shKey) return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, 'Sesión sh no disponible para pujar.');
      state.lastNavigationAt = now; save();
      location.assign('/game/index.php?mod=auction&itemType=' + desiredType + '&itemQuality=-1' + (wantMercs ? '&ttype=3' : '') + '&sh=' + encodeURIComponent(shKey));
      return true;
    }
    const idInput = document.querySelector('form[action*="mod=auction"] input[name="auctionid"][value="' + String(tx.auctionId || '').replace(/"/g, '') + '"]');
    const form = idInput?.closest?.('form');
    if (!form) {
      if (tx.stage !== 'awaitBid' && desiredType !== '0' && !tx.triedAllTypes) {
        tx.triedAllTypes = true; save();
        return true;
      }
      return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, tx.stage==='awaitBid' ? 'Puja enviada; oferta no visible, resultado desconocido. No se repetirá.' : 'Subasta #' + tx.auctionId + ' no encontrada (puede haber terminado).', {auctionId:tx.auctionId,uncertain:tx.stage==='awaitBid'});
    }
    const bidBtn = form.querySelector('input[name="bid"]');
    const bidInput = form.querySelector('input[name="bid_amount"]');
    const box = form.closest('.auction_item_div, tr, td') || form.parentElement;
    const boxTxt = (box?.textContent || '').replace(/\s+/g, ' ');
    if (/ya eres el m[aá]ximo pujador|tu puja es la m[aá]s alta/i.test(boxTxt) || (tx.stage==='awaitBid' && /tu oferta fue aceptada/i.test(boxTxt))) {
      return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, true, 'Ya eres el máximo pujador en #' + tx.auctionId + '.', { auctionId: tx.auctionId, alreadyLeading: true });
    }
    const itemEl = form.querySelector('.ui-draggable[data-tooltip], [data-tooltip]');
    const basis = itemEl?.getAttribute?.('data-basis') || '';
    if (tx.basis && basis && basis !== tx.basis) {
      return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, 'El objeto #' + tx.auctionId + ' no coincide (' + basis + ' != ' + tx.basis + ').');
    }
    if (tx.stage === 'awaitBid') {
      if (now - (tx.actionAt || 0) < 15000) return true;
      return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, 'Puja enviada sin confirmación; resultado desconocido. No se repetirá.', { auctionId: tx.auctionId, bidAmount: tx.bidAmount, basis, uncertain: true });
    }
    const bidVal = Number(String(bidInput?.value || '').replace(/\D/g, ''));
    const bal = typeof goldBalance === 'function' ? goldBalance() : null;
    const reserve = Number.isSafeInteger(Number(tx.goldReserve)) ? Number(tx.goldReserve) : 5000;
    if (!visible(bidBtn) || !Number.isSafeInteger(bidVal) || bidVal <= 0) {
      return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, 'Botón o importe de puja no válidos.');
    }
    if (Number.isSafeInteger(Number(tx.maxBid)) && bidVal > Number(tx.maxBid)) {
      return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, 'Puja mínima (' + bidVal + ') supera el máximo (' + tx.maxBid + ').');
    }
    if (!Number.isSafeInteger(bal) || bal - bidVal < reserve) {
      return finishRemoteTx('remoteAuctionBidTx', tx.cmdId, false, 'Oro insuficiente (' + bal + ') respetando reserva ' + reserve + '.');
    }
    tx.stage = 'awaitBid'; tx.actionAt = now; tx.bidAmount = bidVal; save();
    let persisted; try { persisted=JSON.parse(localStorage.getItem(KEY)||'{}').remoteAuctionBidTx; } catch {}
    if(persisted?.cmdId!==tx.cmdId || persisted.stage!=='awaitBid' || persisted.bidAmount!==bidVal)return finishRemoteTx('remoteAuctionBidTx',tx.cmdId,false,'No se pudo guardar la puja; no se envió.');
    bidBtn.click();
    return true;
  }

  function remoteEquipTick() {
    const tx = state.remoteEquipTx;
    if (!tx) return false;
    const now = Date.now();
    const evidence = (step, values = {}) => {
      tx.diagnostic ||= { stages: [] };
      tx.diagnostic.evidence ||= [];
      if (tx.diagnostic.evidence.length >= 30) return;
      tx.diagnostic.evidence.push({ step, at: now, ...values });
      log('Equipo [' + String(tx.cmdId || '').slice(0, 40) + ']: ' + step + ' ' + JSON.stringify(values).slice(0, 240));
      save();
    };
    if (now - (tx.at || 0) > 90000) {
      const uncertain = Boolean(tx.unequipPendingHash || ['awaitDrop', 'restoreOriginal', 'awaitRestore', 'awaitClaimPackage'].includes(tx.stage));
      evidence('timeout', { uncertain });
      return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Equipar objeto agotó el tiempo de espera.', { uncertain });
    }
    const wantDoll = /^[1-6]$/.test(String(tx.doll || '1')) ? String(tx.doll) : '1';
    const norm = s => String(s || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es');
    const shKey = params.get('sh') || (() => { try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href || '', location.href).searchParams.get('sh'); } catch { return ''; } })();

    if (tx.stage === 'claimPackage') {
      const desiredQuery = (!tx.retriedPackagesWithoutQry && tx.name) ? tx.name.trim().split(/\s+/).slice(0, 3).join(' ').slice(0, 40) : '';
      const desiredType = /^(1|2|3|4|5|6|8|9|15)-\d+$/.exec(String(tx.basis || ''))?.[1] || '0';
      if (mod !== 'packages' || (desiredQuery && params.get('qry') !== desiredQuery) || (!desiredQuery && tx.retriedPackagesWithoutQry && params.get('qry')) || (params.get('f') || '0') !== desiredType) {
        if (now - (state.lastNavigationAt || 0) < 1200) return true;
        if (!shKey) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Sesión sh no disponible para recoger paquete.');
        state.lastNavigationAt = now; save();
        const q = new URLSearchParams({ mod: 'packages', sh: shKey });
        if (desiredQuery) q.set('qry', desiredQuery);
        q.set('f', desiredType); q.set('fq', '-1');
        location.assign('/game/index.php?' + q.toString());
        return true;
      }
      const bagLinks = [...document.querySelectorAll('#inventory_nav a[data-bag-number]')].filter(a => visible(a) && a.getAttribute('data-available') !== 'false' && /^51[2-5]$/.test(a.getAttribute('data-bag-number') || ''));
      const preferredBag = tx.claimTargetBag || (tx.bag ? String(511 + Number(tx.bag)) : (bagLinks.some(a => a.getAttribute('data-bag-number') === '513') ? '513' : '512'));
      const wantBag = bagLinks.some(a => a.getAttribute('data-bag-number') === preferredBag) ? preferredBag : (bagLinks[0]?.getAttribute('data-bag-number') || '512');
      const activeBag = bagLinks.find(a => a.classList.contains('current'))?.getAttribute('data-bag-number') || '512';
      if (activeBag !== wantBag) {
        const t = bagLinks.find(a => a.getAttribute('data-bag-number') === wantBag);
        if (t) { tx.bagSwitchAt = now; save(); t.click(); return true; }
      }
      const pkgInv = document.querySelector('#inv');
      const pkgBagMismatch = pkgInv ? [...pkgInv.querySelectorAll('.ui-draggable[data-container-number]')].some(e => {
        const cn = e.getAttribute('data-container-number') || '';
        return /^51[2-5]$/.test(cn) && cn !== activeBag;
      }) : false;
      if (tx.bagSwitchAt && (now - tx.bagSwitchAt < 1000 || (pkgBagMismatch && now - tx.bagSwitchAt < 4000))) return true;
      const box = document.querySelector('#packages');
      const pkgEls = box ? [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')].filter(visible) : [];
      const pkgMatches = pkgEls.filter(el => {
        if (tx.hash) return el.getAttribute('data-hash') === tx.hash;
        const b = el.getAttribute('data-basis') || '';
        if (tx.basis && b !== tx.basis) return false;
        if (tx.basisPrefix && !b.startsWith(tx.basisPrefix)) return false;
        if (tx.name) {
          let n = '';
          try { n = JSON.parse(el.getAttribute('data-tooltip'))?.[0]?.[0]?.[0] || ''; } catch {}
          if (!norm(n).includes(norm(tx.name))) return false;
        }
        return Boolean(tx.basis || tx.basisPrefix || tx.name);
      });
      if (pkgMatches.length > 1) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Varios objetos coinciden en paquetes; no se moverá ninguno.');
      const matchPkg = pkgMatches[0];
      if (!matchPkg) {
        if (!tx.retriedPackagesWithoutQry && tx.name) {
          tx.retriedPackagesWithoutQry = true;
          save();
          return true;
        }
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Objeto no encontrado en baúl ni en paquetes.');
      }
      if (!matchPkg.hasAttribute('data-gca-flag_double-click-event')) {
        if (!tx.claimGcaWaitAt) { tx.claimGcaWaitAt = now; save(); return true; }
        if (now - tx.claimGcaWaitAt < 2500) return true;
      }
      const itemW = Math.max(1, Math.min(6, Number(matchPkg.getAttribute('data-measurement-x')) || 1));
      const itemH = Math.max(1, Math.min(6, Number(matchPkg.getAttribute('data-measurement-y')) || 1));
      if (pkgInv && typeof repairFreeRect === 'function' && !repairFreeRect(pkgInv, { width: itemW, height: itemH }, activeBag)) {
        const tried = Array.isArray(tx.claimTriedBags) ? tx.claimTriedBags : [];
        if (!tried.includes(activeBag)) tried.push(activeBag);
        tx.claimTriedBags = tried;
        const order = ['513', '514', '515', '512'];
        const nextBagId = order.find(id => !tried.includes(id) && bagLinks.some(a => a.getAttribute('data-bag-number') === id));
        const nextTab = nextBagId ? bagLinks.find(a => a.getAttribute('data-bag-number') === nextBagId) : null;
        if (nextTab) {
          tx.claimTargetBag = nextBagId;
          tx.bagSwitchAt = now;
          save();
          nextTab.click();
          return true;
        }
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Baúles I–IV sin espacio suficiente para recoger el paquete.');
      }
      if (/^51[2-5]$/.test(activeBag)) tx.bag = Number(activeBag) - 511;
      tx.stage = 'awaitClaimPackage'; tx.actionAt = now;
      tx.claimedHash = matchPkg.getAttribute('data-hash');
      save();
      matchPkg.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
      return true;
    }

    if (tx.stage === 'awaitClaimPackage') {
      const inv = document.querySelector('#inv');
      const claimedEl = inv && tx.claimedHash ? [...inv.querySelectorAll('.ui-draggable[data-hash]')].find(e => e.getAttribute('data-hash') === tx.claimedHash) : null;
      if (claimedEl) {
        const cn = claimedEl.getAttribute('data-container-number') || '';
        if (/^51[2-5]$/.test(cn)) tx.bag = Number(cn) - 511;
        delete tx.bagSwitchAt;
        tx.stage = 'equip'; tx.hash = tx.claimedHash; delete tx.triedBags; save();
      } else if (now - (tx.actionAt || 0) < 10000) {
        return true;
      } else {
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'No se confirmó la recogida del paquete al baúl; no se repetirá.', { uncertain: true });
      }
    }

    const currentDoll = document.querySelector('#doll')?.value || document.querySelector('#plDoll')?.value || params.get('doll') || '1';
    if (mod !== 'overview' || currentDoll !== wantDoll || tx.needsOverviewReload) {
      if (now - (state.lastNavigationAt || 0) < 1200) return true;
      if (!shKey) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Sesión sh no disponible.');
      delete tx.needsOverviewReload;
      state.lastNavigationAt = now; save();
      location.assign('/game/index.php?mod=overview&doll=' + wantDoll + '&sh=' + encodeURIComponent(shKey));
      return true;
    }
    const inv = document.querySelector('#inv');
    if (!inv) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Inventario #inv no visible.');
    const bagLinks = [...document.querySelectorAll('#inventory_nav a[data-bag-number]')].filter(a => visible(a) && a.getAttribute('data-available') !== 'false' && /^51[2-5]$/.test(a.getAttribute('data-bag-number') || ''));
    const activeBag = bagLinks.find(a => a.classList.contains('current'))?.getAttribute('data-bag-number') || '512';
    if (['restoreOriginal', 'awaitRestore'].includes(tx.stage) && tx.originalBag && activeBag !== tx.originalBag) {
      const tab = bagLinks.find(a => a.getAttribute('data-bag-number') === tx.originalBag);
      if (!tab) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'No se puede comprobar el baúl de la operación; resultado desconocido.', { uncertain: true });
      tab.click(); return true;
    }
    if (tx.stage === 'awaitRestore') {
      const slot = document.querySelector('#char .ui-droppable[data-container-number="' + tx.originalSlot + '"], #avatar .ui-droppable[data-container-number="' + tx.originalSlot + '"]');
      const originalEquipped = slot && [...slot.querySelectorAll('.ui-draggable[data-hash]')].some(e => e.getAttribute('data-hash') === tx.originalHash);
      const originalInBag = [...inv.querySelectorAll('.ui-draggable[data-hash]')].some(e => e.getAttribute('data-hash') === tx.originalHash);
      if (originalEquipped && !originalInBag) { evidence('restore_confirmed', { originalEquipped: true, originalInBag: false }); return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'La mejora no se equipó; pieza original restaurada y confirmada.', { restored: true, doll: wantDoll, slot: tx.originalSlot }); }
      if (now - (tx.actionAt || 0) < 15000) return true;
      return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Restauración de pieza original sin confirmar; no se repetirá.', { uncertain: true, doll: wantDoll, slot: tx.originalSlot });
    }
    if (tx.stage === 'restoreOriginal') {
      const slot = document.querySelector('#char .ui-droppable[data-container-number="' + tx.originalSlot + '"], #avatar .ui-droppable[data-container-number="' + tx.originalSlot + '"]');
      const originals = [...inv.querySelectorAll('.ui-draggable[data-hash]')].filter(e => e.getAttribute('data-hash') === tx.originalHash && visible(e));
      if (!slot || !visible(slot) || slot.querySelector('.ui-draggable') || originals.length !== 1) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'No se puede confirmar la ranura vacía y pieza original; restauración pendiente.', { uncertain: true, doll: wantDoll, slot: tx.originalSlot });
      tx.stage = 'awaitRestore'; tx.actionAt = now; tx.at = now; save();
      evidence('restore_started', { slot: tx.originalSlot, bag: activeBag });
      log('Equipo: restaurando pieza original en doll ' + wantDoll + ', ranura ' + tx.originalSlot + '.', 'warn');
      if (!dragFood(originals[0], slot)) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'No se pudo iniciar restauración de pieza original.', { uncertain: true });
      return true;
    }
    if (tx.stage === 'awaitDrop') {
      const soulDialog = document.querySelector('#blackoutDialogsoulboundConfirm');
      if (soulDialog && visible(soulDialog)) {
        const text = (document.querySelector('#dialogTxtsoulboundConfirm')?.textContent || '').replace(/\s+/g, ' ').trim();
        const confirm = document.querySelector('#linksoulboundConfirm');
        if (!/^Este objeto quedar[aá] vinculado al alma tan pronto como te lo pongas!$/i.test(text) || !confirm || !visible(confirm)) {
          return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Aviso de vinculación no reconocido; resultado desconocido.', { uncertain: true });
        }
        if (!tx.soulboundConfirmedAt) {
          tx.soulboundConfirmedAt = now; tx.actionAt = now; tx.at = now; save();
          evidence('soulbound_confirm_started', { doll: wantDoll, slot: tx.targetSlot });
          confirm.click();
          return true;
        }
        if (now - tx.soulboundConfirmedAt < 15000) return true;
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Confirmación de vinculación sin resultado; no se repetirá.', { uncertain: true });
      }
      const stillInInv = tx.droppedHash && [...inv.querySelectorAll('.ui-draggable[data-hash]')].some(e => e.getAttribute('data-hash') === tx.droppedHash);
      if (!stillInInv) {
        const equipped = [...document.querySelectorAll('#char .ui-draggable[data-hash], #avatar .ui-draggable[data-hash]')].some(e =>
          (e.getAttribute('data-hash') === tx.droppedHash || (tx.soulboundConfirmedAt && tx.droppedBasis && e.getAttribute('data-basis') === tx.droppedBasis))
          && (e.getAttribute('data-container-number') === tx.targetSlot || e.closest?.('.ui-droppable[data-container-number="' + tx.targetSlot + '"]')));
        if (equipped) { evidence('equip_confirmed', { inBag: false, inSlot: true }); return finishRemoteTx('remoteEquipTx', tx.cmdId, true, 'Equipado ' + (tx.droppedName || tx.basis || 'objeto') + ' en doll ' + wantDoll + '.', { doll: wantDoll, basis: tx.droppedBasis, slot: tx.targetSlot }); }
        if (now - (tx.actionAt || 0) < 15000) return true;
        evidence('equip_unconfirmed', { inBag: false, inSlot: false });
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Objeto salió del baúl, pero no se confirmó en la ranura; resultado desconocido.', { doll: wantDoll, slot: tx.targetSlot, uncertain: true });
      }
      if (now - (tx.actionAt || 0) < 15000) return true;
      evidence('equip_still_in_bag', { inBag: true });
      if (tx.originalHash && tx.originalBag && tx.originalSlot) { tx.stage = 'restoreOriginal'; tx.at = now; save(); log('Equipo: mejora no confirmada; comprobando restauración original.', 'warn'); return true; }
      return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'El objeto no salió del baúl tras arrastrar.');
    }
    const wantBag = tx.bag ? String(511 + Number(tx.bag)) : null;
    if (tx.unequipTargetBag && !tx.unequipSlotDone && !tx.unequipPendingHash) {
      if (activeBag !== tx.unequipTargetBag) {
        const altTab = bagLinks.find(a => a.getAttribute('data-bag-number') === tx.unequipTargetBag);
        if (!altTab) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Baúl alternativo no disponible para desequipar.');
        tx.bagSwitchAt = now; save();
        altTab.click();
        return true;
      }
      if (now - (tx.bagSwitchAt || 0) < 1200) return true;
    } else if (wantBag && !tx.unequipPendingHash && activeBag !== wantBag) {
      const targetTab = bagLinks.find(a => a.getAttribute('data-bag-number') === wantBag);
      if (!targetTab) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Baúl ' + tx.bag + ' no disponible.');
      tx.bagSwitchAt = now; save();
      targetTab.click();
      return true;
    }
    const bagMismatch = [...inv.querySelectorAll('.ui-draggable[data-container-number]')].some(e => {
      const cn = e.getAttribute('data-container-number') || '';
      return /^51[2-5]$/.test(cn) && cn !== activeBag;
    });
    if (tx.bagSwitchAt && (now - tx.bagSwitchAt < 1000 || (bagMismatch && now - tx.bagSwitchAt < 4000))) return true;
    let match = null;
    if (!tx.unequipTargetBag && !tx.unequipPendingHash) {
      const items = [...inv.querySelectorAll('.ui-draggable[data-hash]')].filter(visible);
      const matches = items.filter(el => {
        if (tx.hash) return el.getAttribute('data-hash') === tx.hash;
        const b = el.getAttribute('data-basis') || '';
        if (tx.basis && b !== tx.basis) return false;
        if (tx.basisPrefix && !b.startsWith(tx.basisPrefix)) return false;
        if (tx.name) {
          let n = '';
          try { n = JSON.parse(el.getAttribute('data-tooltip'))?.[0]?.[0]?.[0] || ''; } catch {}
          if (!norm(n).includes(norm(tx.name))) return false;
        }
        return Boolean(tx.basis || tx.basisPrefix || tx.name);
      });
      if (matches.length > 1) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Varios objetos coinciden en el baúl; no se moverá ninguno.');
      match = matches[0];
      if (!match) {
        if (!wantBag) {
          tx.triedBags = tx.triedBags || [activeBag];
          const nextBag = bagLinks.find(a => !tx.triedBags.includes(a.getAttribute('data-bag-number')));
          if (nextBag) {
            tx.triedBags.push(nextBag.getAttribute('data-bag-number'));
            tx.bagSwitchAt = now;
            save();
            nextBag.click();
            return true;
          }
        }
        if (tx.allowPackages && !tx.checkedPackages) {
          tx.checkedPackages = true;
          tx.stage = 'claimPackage';
          save();
          return true;
        }
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Objeto no encontrado en el baúl.');
      }
    }
    const basis = match ? (match.getAttribute('data-basis') || '') : String(tx.basis || '');
    const cat = tx.equipCat || (/^(\d+)-/.exec(basis) || [])[1];
    if (tx.unequipPendingHash) {
      const inBag = [...inv.querySelectorAll('.ui-draggable[data-hash]')].some(e => e.getAttribute('data-hash') === tx.unequipPendingHash);
      const stillEquipped = [...document.querySelectorAll('#char .ui-draggable[data-hash], #avatar .ui-draggable[data-hash]')].some(e => e.getAttribute('data-hash') === tx.unequipPendingHash);
      if (inBag && !stillEquipped) {
        evidence('unequip_confirmed', { inBag: true, inSlot: false });
        if (tx.unequipPendingSlot) tx.unequipSlotDone = true;
        delete tx.unequipPendingHash; delete tx.unequipPendingSlot; delete tx.unequipWaitAt;
        delete tx.unequipTargetBag; delete tx.unequipTriedBags; delete tx.unequipSpaceWaitAt;
        save();
        return true;
      } else {
        if (now - (tx.unequipWaitAt || 0) < 15000) return true;
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Desequipado sin confirmar; resultado desconocido y no se repetirá.', { uncertain: true, doll: wantDoll });
      }
    }
    const BASIS_TO_SLOT = { '1': '3', '2': '4', '3': '5', '4': '2', '5': '9', '6': '6', '8': '10', '9': '11' };
    const isValidDollSlot = s => cat === '15' ? /^1[2-5]$/.test(String(s || '')) : /^([2-9]|1[01])$/.test(String(s || ''));
    let targetSlot = isValidDollSlot(tx.targetSlot) ? String(tx.targetSlot) : (isValidDollSlot(tx.slot) ? String(tx.slot) : BASIS_TO_SLOT[cat]);
    if (cat === '15') {
      // Las ranuras 12–15 de doll=2 alojan los contratos de mercenario; solo equipar directo si hay hueco libre.
      const mercSlots = (tx.slot && /^1[2-5]$/.test(String(tx.slot)))
        ? [String(tx.slot), ...['12', '13', '14', '15'].filter(s => s !== String(tx.slot))]
        : ['12', '13', '14', '15'];
      const freeSlot = wantDoll === '2' ? mercSlots.find(s => {
        const dz = document.querySelector('#char .ui-droppable[data-container-number="' + s + '"], #avatar .ui-droppable[data-container-number="' + s + '"]');
        if (!dz || !visible(dz)) return false;
        const eqInSlot = dz.querySelector('.ui-draggable[data-basis]') || document.querySelector('#char .ui-draggable[data-container-number="' + s + '"], #avatar .ui-draggable[data-container-number="' + s + '"]');
        return !(eqInSlot && visible(eqInSlot));
      }) : null;
      if (!freeSlot) {
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'El cambio de mercenario requiere un ciclo de sustitución con restauración; no se movió ninguna pieza.');
      }
      targetSlot = freeSlot;
    }
    if (!targetSlot) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Ranura destino desconocida para ' + basis + '.');
    const dropZone = document.querySelector('#char .ui-droppable[data-container-number="' + targetSlot + '"], #avatar .ui-droppable[data-container-number="' + targetSlot + '"]');
    if (!dropZone || !visible(dropZone)) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Ranura #' + targetSlot + ' no visible en doll ' + wantDoll + '.');
    if (match) {
      const itemType = match.getAttribute('data-content-type'), acceptedType = dropZone.getAttribute('data-content-type-accept');
      let requirementRows = [];
      try {
        const tip = JSON.parse(match.getAttribute('data-tooltip') || 'null');
        requirementRows = (Array.isArray(tip) ? tip.flat(Infinity) : [])
          .filter(s => typeof s === 'string')
          .map(s => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())
          .filter(s => /^(?:nivel|requiere|requisito|requerido|vinculado|ligado|solo|s[oó]lo|no puede|advertencia|clase|atributo)/i.test(s) && !/(?:https?:|\bsh\s*=|token|cookie)/i.test(s))
          .map(s => s.slice(0, 160)).slice(0, 20);
      } catch {}
      tx.diagnostic ||= { stages: [] };
      if (!tx.diagnostic.item) {
        tx.diagnostic.item = { basis: basis.slice(0, 30), level: String(match.getAttribute('data-level') || '').slice(0, 10), itemType: String(itemType || '').slice(0, 12), acceptedType: String(acceptedType || '').slice(0, 12), bag: activeBag, doll: wantDoll, slot: targetSlot, requirements: requirementRows };
        log('Equipo [' + String(tx.cmdId || '').slice(0, 40) + ']: diagnóstico previo doll ' + wantDoll + ', ranura ' + targetSlot + ', tipo ' + (itemType || '?') + ', acepta ' + (acceptedType || '?') + ', requisitos ' + (requirementRows.length ? requirementRows.join(' | ') : 'no visibles') + '.');
        save();
      }
      if (/^\d+$/.test(itemType || '') && /^\d+$/.test(acceptedType || '') && (Number(itemType) & Number(acceptedType)) === 0) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'El juego indica que la pieza no es compatible con la ranura; no se movió.');
    }
    if (cat !== '15' && !tx.unequipSlotDone) {
      const eqInSlot = dropZone.querySelector('.ui-draggable[data-basis]') || document.querySelector('#char .ui-draggable[data-container-number="' + targetSlot + '"], #avatar .ui-draggable[data-container-number="' + targetSlot + '"]');
      if (eqInSlot && visible(eqInSlot)) {
        if (typeof repairFreeRect === 'function') {
          const rect = eqInSlot.getBoundingClientRect(), box = inv.getBoundingClientRect();
          const cols = Math.round(inv.offsetWidth / 32) || 8, rows = Math.round(inv.offsetHeight / 32) || 5;
          const w = Math.max(1, Math.min(cols, Math.round(rect.width / ((box.width / cols) || 32)) || 1));
          const h = Math.max(1, Math.min(rows, Math.round(rect.height / ((box.height / rows) || 32)) || 1));
          const free = repairFreeRect(inv, { width: w, height: h }, activeBag);
          if (free) {
            const eqHash = eqInSlot.getAttribute('data-hash');
            if (!eqHash) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Objeto equipado sin identificador verificable.');
            tx.originalHash = eqHash; tx.originalBag = activeBag; tx.originalSlot = targetSlot;
            tx.unequipPendingHash = eqHash; tx.unequipPendingSlot = true; tx.unequipWaitAt = now; tx.at = now;
            delete tx.unequipSpaceWaitAt;
            save();
            evidence('unequip_started', { slot: targetSlot, bag: activeBag });
            dragFood(eqInSlot, { getBoundingClientRect: () => free });
            return true;
          }
          const waitMs = tx.bagSwitchAt && (now - tx.bagSwitchAt) < 1500 ? 1000 : 0;
          if (waitMs > 0) {
            if (!tx.unequipSpaceWaitAt) { tx.unequipSpaceWaitAt = now; save(); return true; }
            if (now - tx.unequipSpaceWaitAt < waitMs) return true;
          }
          tx.unequipTriedBags = Array.isArray(tx.unequipTriedBags) ? tx.unequipTriedBags : [];
          if (!tx.unequipTriedBags.includes(activeBag)) tx.unequipTriedBags.push(activeBag);
          delete tx.unequipSpaceWaitAt;
          const altBag = bagLinks.find(a => /^51[2-5]$/.test(a.getAttribute('data-bag-number') || '') && !tx.unequipTriedBags.includes(a.getAttribute('data-bag-number')));
          if (altBag) {
            tx.equipCat = cat;
            tx.targetSlot = targetSlot;
            tx.unequipTargetBag = altBag.getAttribute('data-bag-number');
            tx.bagSwitchAt = now;
            save();
            altBag.click();
            return true;
          }
          return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Sin espacio verificable para desequipar objeto.');
        }
        return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'No se pudo verificar espacio para desequipar objeto.');
      }
    }
    if (!match) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'Objeto no encontrado en el baúl tras desequipar.');
    let itemName = basis;
    try { itemName = JSON.parse(match.getAttribute('data-tooltip'))?.[0]?.[0]?.[0] || basis; } catch {}
    tx.stage = 'awaitDrop'; tx.actionAt = now;
    tx.droppedHash = match.getAttribute('data-hash');
    tx.droppedName = itemName;
    tx.droppedBasis = basis;
    tx.targetSlot = targetSlot;
    save();
    evidence('equip_started', { slot: targetSlot, bag: activeBag });
    log('Equipo: intentando ' + String(itemName).slice(0, 80) + ' (' + String(basis).slice(0, 20) + ', nivel ' + String(match.getAttribute('data-level') || '?').slice(0, 6) + '), baúl ' + activeBag + ', doll ' + wantDoll + ', ranura ' + targetSlot + '.');
    if (!dragFood(match, dropZone)) return finishRemoteTx('remoteEquipTx', tx.cmdId, false, 'No se pudo iniciar el arrastre.');
    return true;
  }

  function remoteMercRoleTick() {
    const tx = state.remoteMercRoleTx;
    if (!tx) return false;
    const now = Date.now();
    if (now - (tx.at || 0) > 45000) return finishRemoteTx('remoteMercRoleTx', tx.cmdId, false, 'Cambio de rol de mercenario agotó el tiempo.');
    const wantDoll = /^[2-6]$/.test(String(tx.doll || '')) ? String(tx.doll) : null;
    if (!wantDoll) return finishRemoteTx('remoteMercRoleTx', tx.cmdId, false, 'Doll de mercenario inválido (usa 2..6).');
    const currentDoll = document.querySelector('#doll')?.value || document.querySelector('#plDoll')?.value || params.get('doll') || '1';
    if (mod !== 'overview' || currentDoll !== wantDoll) {
      if (now - (state.lastNavigationAt || 0) < 1200) return true;
      const shKey = params.get('sh') || (() => { try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href || '', location.href).searchParams.get('sh'); } catch { return ''; } })();
      if (!shKey) return finishRemoteTx('remoteMercRoleTx', tx.cmdId, false, 'Sesión sh no disponible.');
      state.lastNavigationAt = now; save();
      location.assign('/game/index.php?mod=overview&doll=' + wantDoll + '&sh=' + encodeURIComponent(shKey));
      return true;
    }
    const r = String(tx.role || '').trim().toLowerCase();
    const taskId = /^(?:1|tank|tanque|bloqueador|block|llamar)$/.test(r) ? 'task1'
      : /^(?:2|damage|dps|dano|daño)$/.test(r) ? 'task2'
      : /^(?:3|heal|healer|curar|sanador)$/.test(r) ? 'task3'
      : null;
    if (!taskId) return finishRemoteTx('remoteMercRoleTx', tx.cmdId, false, 'Rol desconocido: ' + tx.role);
    const btn = document.querySelector('#' + taskId);
    if (!btn || !visible(btn)) return finishRemoteTx('remoteMercRoleTx', tx.cmdId, false, 'Selector #' + taskId + ' no visible en doll ' + wantDoll + '.');
    if (btn.classList.contains('active')) {
      return finishRemoteTx('remoteMercRoleTx', tx.cmdId, true, 'Mercenario ' + wantDoll + ' en rol ' + taskId + '.', { doll: wantDoll, taskId });
    }
    if (tx.stage === 'awaitTask') {
      if (now - (tx.actionAt || 0) < 10000) return true;
      return finishRemoteTx('remoteMercRoleTx', tx.cmdId, false, 'El rol #' + taskId + ' no quedó activo.');
    }
    tx.stage = 'awaitTask'; tx.actionAt = now; save();
    btn.click();
    return true;
  }


