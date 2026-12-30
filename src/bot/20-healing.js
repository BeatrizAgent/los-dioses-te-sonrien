  function cooldownSeconds(text) {
    const value = String(text || '').trim();
    if (/^(?:Al Circo Turma|Ir a la Arena|Ir a la Expedición|Ir a la Mazmorra|To the Circus Turma|Go to (?:the )?(?:Arena|Expedition|Dungeon)|Circus Turma|Arena|Expedition|Expedici[oó]n|Dungeon|Mazmorra)$/i.test(value)) return 0;
    const m = value.match(/(?:^|\s)(\d+):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    return m[3] === undefined ? Number(m[1])*60 + Number(m[2]) : Number(m[1])*3600 + Number(m[2])*60 + Number(m[3]);
  }
  function discardPendingFight(reason) {
    const fight = state.pendingFight;
    if (!fight) return;
    state.message = 'Resultado desconocido de ' + fight.name + '. Continúo con la cola.';
    log(state.message + ' ' + reason, 'warn');
    state.pendingFight = null; save();
  }
  function validItemHash(hash) { return typeof hash==='string' && hash.length>0 && hash.length<=256 && !/[\x00-\x1f\x7f]/.test(hash); }
  function inventoryItemByHash(hash) {
    if (!validItemHash(hash)) return null;
    return [...document.querySelectorAll('#inv .ui-draggable[data-hash]')].find(el=>el.getAttribute('data-hash')===hash) || null;
  }
  function healingFood(item) {
    if (item?.getAttribute('data-content-type') !== '64') return null;
    let rows;
    try { rows = JSON.parse(item.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    if (!Array.isArray(rows)) return null;
    const texts = rows.flat(Infinity).filter(x => typeof x === 'string');
    const match = texts.map(x => x.trim().match(/^En uso:\s*Cura\s+([\d.\s\u00a0]+)\s+punto\(s\) de vida$/i)).find(Boolean);
    const binding = texts.find(x => /^Vinculado al alma de:/i.test(x));
    if (!match || (binding && binding.slice(binding.indexOf(':') + 1).trim().toLocaleLowerCase() !== accountName.toLocaleLowerCase())) return null;
    const levelText=texts.find(x => /^Nivel\s+\d+$/i.test(x));
    const amount=Number(match[1].replace(/[.\s\u00a0]/g,''));
    if (!Number.isSafeInteger(amount) || amount<=0) return null;
    return {item, amount, name:texts[0] || 'alimento', level:levelText ? Number(levelText.match(/\d+/)[0]) : null, oneCell:item.getAttribute('data-measurement-x') === '1' && item.getAttribute('data-measurement-y') === '1'};
  }
  function packageUsable(item) {
    if (item?.getAttribute('data-content-type')!=='64' || !/^7-\d+$/.test(item.getAttribute('data-basis')||'')) return null;
    let rows; try { rows=JSON.parse(item.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    const name=rows?.[0]?.[0];
    return typeof name==='string' && name.trim() ? {item,name:name.trim()} : null;
  }
  function inventorySpace(bag,item,reserve=0) {
    const width=item?.width ?? 1, height=item?.height ?? 1;
    if (!bag || !Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 || !Number.isInteger(reserve) || reserve<0) return false;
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
    if (used.flat().filter(cell=>!cell).length < width*height+reserve) return false;
    for (let y=0;y<=rows-height;y++) for (let x=0;x<=cols-width;x++) {
      let free=true; for (let j=y;j<y+height;j++) for (let i=x;i<x+width;i++) if (used[j][i]) free=false;
      if (free) return true;
    }
    return false;
  }
  function rememberUnknownPackageFood() {
    const pending=state.pendingPackageFood;
    if (pending && validItemHash(pending.hash)) {
      state.unknownPackageFood=Array.isArray(state.unknownPackageFood) ? state.unknownPackageFood : [];
      if (!state.unknownPackageFood.includes(pending.hash)) state.unknownPackageFood.push(pending.hash);
    }
    state.pendingPackageFood=null;
  }
  function selectHealingBag(bag) {
    const now=Date.now(), curMod=typeof mod==='string'?mod:'';
    if (state.healBagSwitchAt && ((curMod && state.healBagSwitchMod && state.healBagSwitchMod!==curMod) || now-state.healBagSwitchAt>=30000)) {
      delete state.healBagSwitchAt; delete state.healBagSwitchMod;
    }
    if (!visible(bag) || (state.healBagSwitchAt && now-state.healBagSwitchAt>=15000)) {
      if (state.pendingHeal && validItemHash(state.pendingHeal.hash)) {
        state.unknownHealFood=Array.isArray(state.unknownHealFood)?state.unknownHealFood:[];
        if (!state.unknownHealFood.includes(state.pendingHeal.hash)) state.unknownHealFood.push(state.pendingHeal.hash);
      }
      rememberUnknownPackageFood();delete state.healBagSwitchAt;delete state.healBagSwitchMod;
      skipHealing('Baúl I no se pudo confirmar; curación aplazada y cola reanudada.');return;
    }
    if (state.healBagSwitchAt) return;
    state.healBagSwitchAt=now;if(curMod)state.healBagSwitchMod=curMod;state.message='Seleccionando baúl I.';save();bag.click();
  }
  function packageFoodTick() {
    const collecting=state.packageCollectTrip===true;
    if (collecting && mod!=='packages') {
      if (!goldNav('#menue_packages','packages','Buscando utilizables en paquetes.')) {state.packageCollectTrip=false;state.packageCollectAt=Date.now()+120000;save();return false;}
      return true;
    }
    const inv=document.querySelector('#inv'), packages=document.querySelector('#packages');
    if (!inv || !packages) {
      if (!state.packageWaitAt) { state.packageWaitAt=Date.now(); state.message='Esperando a que carguen los paquetes.'; save(); }
      else if (Date.now()-state.packageWaitAt>15000) { rememberUnknownPackageFood(); delete state.packageWaitAt; skipHealing('Paquetes no disponibles; sigo con la cola.'); }
      return true;
    }
    if (state.packageWaitAt) { delete state.packageWaitAt; save(); }
    if (!state.pendingPackageFood && params.get('f') !== '7') {
      const filter=document.querySelector('#mainnav a[href*="mod=packages"][href*="f=7"]');
      if (!visible(filter)) { skipHealing('Filtro de paquetes no disponible; sigo con la cola.'); return true; }
      let url; try { url=new URL(filter.getAttribute('href'),location.href); } catch { { skipHealing('Filtro de paquetes no reconocible. Curación aplazada; continúo con la cola.'); return true; } }
      if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='packages' || url.searchParams.get('f')!=='7') { skipHealing('Filtro de paquetes no reconocido. Curación aplazada; continúo con la cola.'); return true; }
      if (state.packageFilterRequestedAt) {if(Date.now()-state.packageFilterRequestedAt<15000)return true;delete state.packageFilterRequestedAt;skipHealing('Filtro de paquetes sin respuesta; revisaré después.');return true;}
      state.packagePages=[];state.packageFilterRequestedAt=Date.now();save();filter.click();return true;
    }
    if (state.packageFilterRequestedAt) {delete state.packageFilterRequestedAt;save();}
    const bag=document.querySelector('#inventory_nav a');
    if (!bag || !visible(bag)) { rememberUnknownPackageFood(); skipHealing('Baúl I no disponible; sigo con la cola.'); return true; }
    if (!bag.classList.contains('current')) { delete state.packageScan; selectHealingBag(bag); return true; }
    if (state.healBagSwitchAt && Date.now()-state.healBagSwitchAt<900) return true;
    if (state.healBagSwitchAt) {delete state.healBagSwitchAt;delete state.healBagSwitchMod;save();}
    if (bag.getAttribute?.('data-bag-number') && bag.getAttribute('data-bag-number')!=='512') { rememberUnknownPackageFood(); skipHealing('Baúl I no verificable.'); return true; }
    const inventory=[...inv.querySelectorAll('.ui-draggable')];
    if (inventory.some(x=>!validItemHash(x.getAttribute('data-hash')))) { rememberUnknownPackageFood(); skipHealing('Objetos del baúl sin identificar; revisaré después.'); return true; }
    if (inventory.some(x=>{
      const container=x.getAttribute('data-container-number');
      const arriving=state.pendingPackageFood && x.getAttribute('data-hash')===state.pendingPackageFood.hash;
      return container !== '512' && !(arriving && !container);
    })) { rememberUnknownPackageFood(); skipHealing('No se pudo verificar el baúl I; sigo con la cola.'); return true; }
    if (state.pendingPackageFood) {
      const p=state.pendingPackageFood;
      const count=inventory.filter(x=>x.getAttribute('data-hash') === p.hash).length;
      if (count>p.before) {
        state.pendingPackageFood=null; state.packageFoodTrip=false; delete state.packageScan;
        if (collecting) {state.packageCollectTrip=false;state.packageCollectAt=Date.now()+120000;if(state.foodSaleCollect){state.foodSaleCollect=false;state.foodSaleNextAt=Date.now();}log('Utilizable recibido en el baúl I: '+p.name+'.','success');save();return true;}
        log('Alimento recibido en el baúl I: '+p.name+'.','success'); save();
        navigation(document.querySelector('#mainmenu a[href*="mod=overview"]'), 'Volviendo para curar.'); return true;
      }
      if (Date.now()-p.at>15000) { rememberUnknownPackageFood(); skipHealing('Traslado de alimento sin confirmar; sigo con la cola.'); }
      return true;
    }
    if (collecting && !inventorySpace({inv,items:inventory},{width:1,height:1},1)) {
      skipHealing('Baúl I sin espacio adicional: conservo una casilla para paquetes y revisaré más tarde.');
      state.packageCollectAt=Date.now()+600000;save();return true;
    }
    if (params.getAll('page').length>1 || !/^[1-9]\d*$/.test(params.get('page')||'1')) { skipHealing('Página de paquetes ambigua; continúo.'); return true; }
    const page=Number(params.get('page')||'1');
    if (!Number.isSafeInteger(page) || page>100) {skipHealing('Página de paquetes no verificable; continúo.');return true;}
    let scan=state.packageScan;
    if (!scan || !Array.isArray(scan.pages)) {
      scan=state.packageScan={pages:[],fingerprints:{},key:scan?.key,at:scan?.at || 0,sawUnavailable:false};
    }
    const go=number=>{
      let u;try{u=new URL(location.href);}catch{return false;}
      if(u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='packages' || u.searchParams.get('f')!=='7' || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!['mod','f','fq','qry','sh','page'].includes(k)) || number<1 || number>100)return false;
      const key=page+':'+number,now=Date.now();
      if(scan.readNav?.key===key){if(now-scan.readNav.at<15000)return true;delete scan.readNav;save();return false;}
      scan.readNav={key,at:now};u.searchParams.delete('page');u.searchParams.set('page',String(number));state.message='Revisando página '+number+' de alimentos en paquetes.';save();location.assign(u.href);return true;
    };
    const expected=scan.pages.length ? scan.pages.at(-1)+1 : 1;
    if(page!==expected){if(!go(expected))skipHealing('No se pudo abrir la página necesaria de paquetes.');return true;}
    const pageKey=page+':'+params.get('f');
    if (scan.key!==pageKey) { scan.key=pageKey;scan.at=Date.now();state.message='Esperando los alimentos y el complemento de paquetes.';save();return true; }
    if (Date.now()-scan.at<5000) return true;
    const listed=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(visible);
    state.packageFoodCount={page,count:listed.length,hasMore:!!visible(document.querySelector('.paging_right_step')),at:Date.now()};save();
    const fingerprint=listed.map(x=>x.getAttribute('data-hash')).filter(validItemHash).sort().join('|');
    if(fingerprint && Object.entries(scan.fingerprints).some(([p,value])=>Number(p)!==page && value===fingerprint)){skipHealing('Página de paquetes repetida; revisaré después.');return true;}
    if(fingerprint)scan.fingerprints[page]=fingerprint;
    const hasGcaPackageClick = listed.some(x => x.hasAttribute('data-gca-flag_double-click-event'));
    if (listed.length > 0 && !hasGcaPackageClick) {
      state.noGcaPackagesUntil = Date.now() + 3600000;
      if (!collecting && typeof BUILD_CONFIG !== 'undefined' && BUILD_CONFIG.modules?.healing && !state.npcFoodTx && Date.now() >= (state.npcFoodRetryAt || 0)) state.npcFoodNeeded = true;
      skipHealing('Sin Crazy Addon para paquetes; recogida aplazada.', 1800000);
      return true;
    }
    const candidates=listed.map(collecting ? (state.foodSaleCollect ? el=>{const candidate=foodSaleCandidate(el);return candidate?{item:el,name:candidate.name}:null;} : packageUsable) : healingFood).filter(Boolean);
    const available=candidates.filter(x=>x.item.hasAttribute('data-gca-flag_double-click-event') && validItemHash(x.item.getAttribute('data-hash')) && !(Array.isArray(state.unknownPackageFood) && state.unknownPackageFood.includes(x.item.getAttribute('data-hash'))));
    const food=available.find(x=>inventorySpace({inv,items:inventory},{width:Number(x.item.getAttribute('data-measurement-x')),height:Number(x.item.getAttribute('data-measurement-y'))},collecting ? 1 : 0));
    if (!food) {
      if(candidates.length)scan.sawUnavailable=true;
      scan.pages.push(page);save();
      if(visible(document.querySelector('.paging_right_step'))){if(page>=100 || !go(page+1))skipHealing('No se pudo abrir la siguiente página de paquetes.');return true;}
      if (!collecting && BUILD_CONFIG.modules.foodMarket && !scan.sawUnavailable && !state.foodBuyTx && Date.now()>=(state.foodBuyRetryAt||0)) state.foodBuyNeeded=true;
      else if (!collecting && BUILD_CONFIG.modules.healing && !scan.sawUnavailable && !state.npcFoodTx && Date.now()>=(state.npcFoodRetryAt||0)) state.npcFoodNeeded=true;
      skipHealing(scan.sawUnavailable ? 'Sin alimentos trasladables o espacio no verificable; revisaré después.' : collecting ? 'Sin utilizables en paquetes; continúo.' : 'Sin alimento utilizable en paquetes; continúo.', collecting ? 600000 : 0, collecting ? 'info' : 'warn'); return true;
    }
    const hash=food.item.getAttribute('data-hash');
    state.pendingPackageFood={hash,name:food.name,before:inventory.filter(x=>x.getAttribute('data-hash')===hash).length,at:Date.now()};
    state.message='Recogiendo '+(collecting?'utilizable: ':'alimento: ')+food.name+'.'; log(state.message,'action'); save();
    food.item.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window})); return true;
  }
  function skipHealing(message, collectDelayMs=0, logType='warn') {
    delete state.healBagSwitchAt; delete state.healBagSwitchMod; delete state.packageFilterRequestedAt;
    if (state.packageCollectTrip) {state.packageCollectTrip=false;state.packageCollectAt=Date.now()+(collectDelayMs>0?collectDelayMs:300000);if(state.foodSaleCollect){state.foodSaleCollect=false;state.foodSaleNextAt=Date.now()+(collectDelayMs>0?collectDelayMs:300000);}delete state.packageScan;delete state.packageWaitAt;state.message=message;log(message,logType);save();return;}
    state.pendingHeal=null; state.packageFoodTrip=false; delete state.packageScan; delete state.packageWaitAt; state.healSkipUntil=Date.now()+(collectDelayMs>0?collectDelayMs:60000);
    state.message=message; log(message,'warn'); save();
  }
  function dragFood(item, target, useTouch=false) {
    const a=item.getBoundingClientRect(), b=target.getBoundingClientRect();
    const from={x:a.left+a.width/2,y:a.top+a.height/2}, to={x:b.left+b.width/2,y:b.top+b.height/2};
    if (![a.width,a.height,b.width,b.height,from.x,from.y,to.x,to.y].every(Number.isFinite) || a.width<=0 || a.height<=0 || b.width<=0 || b.height<=0) return false;
    if (useTouch && window.navigator?.maxTouchPoints > 0 && typeof window.Touch === 'function' && typeof window.TouchEvent === 'function') {
      let start,move,end,cancel;
      try {
        const point=p=>new window.Touch({identifier:1,target:item,clientX:p.x,clientY:p.y,pageX:p.x+(window.scrollX||0),pageY:p.y+(window.scrollY||0),screenX:p.x,screenY:p.y});
        const first=point(from),last=point(to);
        const event=(type,touches,changed)=>new window.TouchEvent(type,{bubbles:true,cancelable:true,view:window,touches,targetTouches:touches,changedTouches:changed});
        start=event('touchstart',[first],[first]); move=event('touchmove',[last],[last]); end=event('touchend',[],[last]); cancel=event('touchcancel',[],[first]);
      } catch { return dragFood(item,target,false); }
      const pending=state.pendingHeal;
      item.dispatchEvent(start);
      setTimeout(() => {
        if (!ownerActive || !state.running || state.pendingHeal!==pending || !mainGladiatorSelected() || !item.isConnected || !target.isConnected || captcha()) { item.dispatchEvent(cancel); return; }
        item.dispatchEvent(move);
        setTimeout(() => {
          if (!ownerActive || !state.running || state.pendingHeal!==pending || !mainGladiatorSelected() || !item.isConnected || !target.isConnected || captcha()) { item.dispatchEvent(cancel); return; }
          item.dispatchEvent(end);
        },100);
      },350);
      return true;
    }
    const mouse=(type,p,buttons=1)=>new MouseEvent(type,{bubbles:true,cancelable:true,view:window,clientX:p.x,clientY:p.y,button:0,buttons});
    item.dispatchEvent(mouse('mousedown',from));
    document.dispatchEvent(mouse('mousemove',{x:from.x+6,y:from.y+6}));
    for (let i=1;i<=4;i++) document.dispatchEvent(mouse('mousemove',{x:from.x+(to.x-from.x)*i/4,y:from.y+(to.y-from.y)*i/4}));
    document.dispatchEvent(mouse('mouseup',to,0));
    return true;
  }
  function healTick(current, maximum) {
    if (mod==='overview' && !state.pendingHeal) {
      const selection=selectMainGladiator();
      if (selection==='unavailable') { skipHealing('No se puede verificar el gladiador seleccionado; curación aplazada.'); return true; }
      if (selection!=='ready') return true;
    }
    const selectedBag=[...document.querySelectorAll('#inventory_nav a')].findIndex(a=>a.classList.contains('current'));
    if (mod === 'overview' && selectedBag !== 0) {
      const bag=document.querySelector('#inventory_nav a');
      selectHealingBag(bag); return true;
    }
    if (state.healBagSwitchAt && Date.now()-state.healBagSwitchAt<900) return true;
    if (state.healBagSwitchAt) {delete state.healBagSwitchAt;delete state.healBagSwitchMod;save();}
    if (state.pendingHeal) {
      const p=state.pendingHeal;
      if (!validItemHash(p.hash)) { skipHealing('Curación anterior no identificable; sigo con la cola.'); return true; }
      const item=inventoryItemByHash(p.hash);
      if (mod === 'overview' && document.querySelector('#inv') && Number.isInteger(p.bagIndex) && p.bagIndex === selectedBag && !item && current > p.before) {
        log('Curación confirmada: ' + p.name + '.', 'success'); state.pendingHeal=null; save(); return true;
      }
      if (current > maximum * .40 && Date.now()-p.at > 15000) {
        log('Vida recuperada; resultado de la curación anterior desconocido.', current > p.before ? 'info' : 'warn');
        state.pendingHeal=null; save(); return true;
      }
      if (mod === 'overview' && !p.refreshRequestedAt && Date.now()-p.at >= 5000) {
        const link=document.querySelector('#mainmenu a[href*="mod=overview"]');
        if (visible(link)) {
          p.refreshRequestedAt=Date.now(); save();
          if (!navigation(link,'Actualizando salud tras la curación.')) { delete p.refreshRequestedAt; save(); }
          return true;
        }
      }
      if (Date.now()-p.at > 15000) {
        state.unknownHealFood=Array.isArray(state.unknownHealFood) ? state.unknownHealFood : [];
        if (!state.unknownHealFood.includes(p.hash)) state.unknownHealFood.push(p.hash);
        skipHealing('Curación sin confirmar; continúo con la cola y revisaré más tarde.');
      }
      return true;
    }
    if (mod !== 'overview') {
      const link=document.querySelector('#mainmenu a[href*="mod=overview"]');
      if (!visible(link)) { skipHealing('No se encuentra la entrada al baúl para curar. Curación aplazada; continúo con la cola.'); return true; }
      if (!navigation(link, 'Volviendo al baúl para curar.')) {
        state.message='Esperando para abrir el baúl y curar.'; save();
      }
      return true;
    }
    const target=document.querySelector('#avatar');
    const foods=[...document.querySelectorAll('#inv .ui-draggable[data-tooltip][data-hash]')].map(healingFood).filter(x=>x && validItemHash(x.item.getAttribute('data-hash')) && !(Array.isArray(state.unknownHealFood) && state.unknownHealFood.includes(x.item.getAttribute('data-hash'))));
    foods.sort((a,b)=>Number(b.oneCell)-Number(a.oneCell) || Math.abs(maximum-current-a.amount)-Math.abs(maximum-current-b.amount));
    const food=foods[0], hash=food?.item.getAttribute('data-hash');
    if (!food) {
      if ([...document.querySelectorAll('#inv .ui-draggable[data-tooltip][data-hash]')].some(x=>healingFood(x) && Array.isArray(state.unknownHealFood) && state.unknownHealFood.includes(x.getAttribute('data-hash')))) { skipHealing('Hay comida con curación pendiente de comprobar; sigo con la cola.'); return true; }
      if (Date.now() < (state.noGcaPackagesUntil || 0)) {
        if (typeof BUILD_CONFIG !== 'undefined' && BUILD_CONFIG.modules?.healing && !state.npcFoodTx && Date.now() >= (state.npcFoodRetryAt || 0)) state.npcFoodNeeded = true;
        skipHealing('Sin comida en baúl I (paquetes sin Crazy Addon); revisaré después.', 300000);
        return true;
      }
      const link=document.querySelector('#menue_packages');
      if (!visible(link)) { skipHealing('No se encuentra la entrada a paquetes. Curación aplazada; continúo con la cola.'); return true; }
      state.packageFoodTrip=true; delete state.packageScan; delete state.packageWaitAt; save(); navigation(link,'Buscando alimentos en paquetes.'); return true;
    }
    if (!visible(target)) { skipHealing('No se reconoce el destino de curación; sigo con la cola.'); return true; }
    if (selectedBag < 0) { skipHealing('No se reconoce el baúl seleccionado para la curación. Curación aplazada; continúo con la cola.'); return true; }
    state.pendingHeal={hash,name:food.name,before:current,bagIndex:selectedBag,attempt:1,at:Date.now()}; state.message='Intentando curar con ' + food.name + '.'; log(state.message,'action'); save();
    if (!dragFood(food.item,target,true)) skipHealing('No se pudo preparar el gesto de curación.');
    return true;
  }
  // La compra de alimento no comparte estado con la compraventa de paquetes de oro.
  function foodMarketOffers(support=false) {
    const level=Number((document.querySelector('#header_values_level')?.textContent||'').replace(/\D/g,''));
    return [...document.querySelectorAll('#market_item_table tr')].map(row=>{
      const cells=[...(row.cells||[])], seller=cells[1]?.textContent.trim(), price=parseGold(cells[2]?.textContent);
      const food=healingFood(cells[0]?.querySelector('[data-tooltip][data-content-type]'));
      const button=row.querySelector('input[name="buy"]'),form=button?.form;
      let url; try { url=new URL(form?.getAttribute('action'),location.href); } catch { return null; }
      const listedLevel=cells[4]?.textContent.trim() || '';
      if (!seller || seller.normalize('NFKC').toLocaleLowerCase()===accountName.normalize('NFKC').toLocaleLowerCase() || !Number.isSafeInteger(price) || price<=0 || !food || (!support && food.level!==null && (!level || food.level>level)) || !/^\d+$/.test(listedLevel) || (food.level!==null && Number(listedLevel)!==food.level) || !visible(button) || button.disabled || button.value!=='Comprar') return null;
      const notice=form.getAttribute('data-confirm-message');
      if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || String(form.method).toLowerCase()!=='post' || (notice!==null && notice!=='Este objeto está vinculado al alma') || /rub[ií]|diamant|premium/i.test(button.outerHTML+' '+row.textContent)) return null;
      return {seller,price,food,button,notice};
    }).filter(Boolean).sort((a,b)=>a.price-b.price);
  }
  function foodMarketGoPage(target) {
    if (!Number.isSafeInteger(target)||target<1||target>100) return false;
    const allowed=['mod','fl','fq','f','qry','seller','s','p','sh'];
    const here=new URL(location.href),defaults={fl:'0',fq:'-1',f:'0',qry:'',seller:'',s:''};
    const link=[...document.querySelectorAll('a[href]')].find(a=>{try{const u=new URL(a.getAttribute('href'),location.href);return u.origin===location.origin&&u.pathname==='/game/index.php'&&u.searchParams.get('mod')==='guildMarket'&&u.searchParams.getAll('p').length===1&&u.searchParams.get('p')===String(target)&&((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).every(k=>allowed.includes(k))&&Object.keys(defaults).every(k=>(u.searchParams.get(k)??defaults[k])===(here.searchParams.get(k)??defaults[k]));}catch{return false;}});
    if(!visible(link))return false;const key=(params.get('p')||'1')+':'+target,now=Date.now();if(state.foodMarketNav?.key===key){if(now-state.foodMarketNav.at<10000)return true;delete state.foodMarketNav;save();return false;}state.foodMarketNav={key,at:now};state.message='Revisando página '+target+' de alimentos de alianza.';save();link.click();return true;
  }
  function foodSupportConfirmed() {
    state.foodSupportCount=(Number.isSafeInteger(state.foodSupportCount) && state.foodSupportCount>=0 ? state.foodSupportCount : 0)+1;
    const done=state.foodSupportCount>=3;
    state.foodSupportNeeded=!done;
    if (done) state.goldSupportSweepDone=true;
    state.message=done ? 'Tres alimentos comprados; continúo con el oro.' : 'Alimento comprado ('+state.foodSupportCount+'/3); revisaré más ofertas.';
    log(state.message,'success');save();
  }
  function foodMarketTick() {
    const sellerBlocked=name=>[...(Array.isArray(state.blockedMarketSellers) ? state.blockedMarketSellers : []), ...(typeof BUILD_CONFIG !== 'undefined' && Array.isArray(BUILD_CONFIG.blockedMarketSellers) ? BUILD_CONFIG.blockedMarketSellers : [])].some(value=>typeof value==='string' && value.trim().normalize('NFKC').toLocaleLowerCase()===String(name||'').trim().normalize('NFKC').toLocaleLowerCase());
    const tx=state.foodBuyTx;
    if (tx) {
      const now=Date.now();
      if (state.goldTx && ['baseline','readyBuy'].includes(tx.stage)) return false;
      if (['buy','verify'].includes(tx.stage) || !['baseline','readyBuy'].includes(tx.stage)) {
        if (!Number.isFinite(tx.unknownSince)) { tx.unknownSince=Number.isFinite(tx.at) ? tx.at : now; save(); }
        const progressAt=tx.stage==='verify' && Number.isFinite(tx.at) ? Math.max(tx.at,tx.unknownSince) : tx.unknownSince;
        if (now-progressAt>=60000) {
          if (!Array.isArray(state.foodUnknownOffers)) state.foodUnknownOffers=[];
          if (tx.offerId && tx.offerHash) state.foodUnknownOffers.push({id:tx.offerId,hash:tx.offerHash});
          state.foodBuyTx=null; state.foodBuyNeeded=false; state.foodSupportNeeded=false; state.goldSupportSweepDone=true;
          state.foodBuyRetryAt=now+60000; state.healSkipUntil=0;
          state.message=tx.offerId && tx.offerHash ? 'Compra de alimento sin confirmar; continúo sin repetir esa oferta.' : 'Compra de alimento antigua sin confirmar; continúo sin identificar la oferta.'; log(state.message,'warn'); save(); return false;
        }
      }
      if (!['baseline','readyBuy','buy','verify'].includes(tx.stage)) return false;
      if (Number.isFinite(tx.retryAt)) {
        if (now<tx.retryAt) return false;
        delete tx.retryAt; delete tx.scan; delete tx.loadedAt; tx.at=now; save();
      }
      const deferFoodCheck=message=>{tx.retryAt=Date.now()+60000;delete tx.scan;delete tx.loadedAt;state.message=message;save();return false;};
      if (tx.stage==='baseline' || tx.stage==='verify') {
        if (mod!=='packages') { goldNav('#menue_packages','packages','Comprobando paquetes de alimento.'); return true; }
        const packages=document.querySelector('#packages');
        if (!packages) return true;
        if (params.get('f')!=='7' || params.get('fq')!=='-1' || params.get('qry')!==tx.name) {
          if (tx.searchRequestedAt) {if(now-tx.searchRequestedAt<10000)return true;delete tx.searchRequestedAt;return deferFoodCheck('Búsqueda de alimento sin respuesta.');}
          const form=document.querySelector('#pf'),input=form?.querySelector('input[name="qry"]'),filter=form?.querySelector('select[name="f"]'),quality=form?.querySelector('select[name="fq"]'),submit=form?.querySelector('[type="submit"]'); let u;
          try {u=new URL(form?.getAttribute('action'),location.href);} catch {}
          if(!u||u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('submod')!=='search'||String(form.method).toLowerCase()!=='post'||!input||!filter||!quality||!visible(submit)||submit.disabled) return deferFoodCheck('No se pudo verificar el buscador de alimento; volveré a comprobarlo.');
          input.value=tx.name;filter.value='7';quality.value='-1';if(filter.value!=='7'||quality.value!=='-1')return deferFoodCheck('Filtro de alimento no verificable; volveré a comprobarlo.');
          tx.scan={pages:[],matches:0,fingerprints:{}};tx.searchRequestedAt=now;tx.loadedAt=0;tx.at=now;save();submit.click();return true;
        }
        if(tx.searchRequestedAt){delete tx.searchRequestedAt;save();}
        if(!tx.scan)tx.scan={pages:[],matches:0,fingerprints:{}};
        if(!tx.loadedAt){tx.loadedAt=now;save();return true;} if(now-tx.loadedAt<5000)return true;
        const values=params.getAll('page'),page=Number(values[0]||'1'),scan=tx.scan;
        if(values.length>1||!Number.isSafeInteger(page)||page<1||page>100||!scan) return deferFoodCheck('Paginación de alimento ambigua; volveré a comprobarla.');
        const go=n=>{let u;try{u=new URL(location.href);}catch{return false;}if(u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('f')!=='7'||u.searchParams.get('fq')!=='-1'||u.searchParams.get('qry')!==tx.name||((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!['mod','f','fq','qry','sh','page'].includes(k))||n<1||n>100)return false;const key='food:'+tx.stage+':'+tx.name+':'+(params.get('page')||'1')+':'+n;if(tx.readNav?.key===key){if(Date.now()-tx.readNav.at<10000)return true;delete tx.readNav;save();return false;}tx.readNav={key,at:Date.now()};u.searchParams.delete('page');u.searchParams.set('page',String(n));tx.loadedAt=0;tx.at=Date.now();save();location.assign(u.href);return true;};
        const expected=scan.pages.length ? scan.pages.at(-1)+1 : 1;
        if(page!==expected)return go(expected) || deferFoodCheck('No se pudo abrir la página necesaria de alimento.');
        const listed=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(visible),fp=listed.map(e=>e.getAttribute('data-hash')).filter(validItemHash).sort().join('|');
        if(fp&&Object.entries(scan.fingerprints).some(([p,v])=>Number(p)!==page&&v===fp))return deferFoodCheck('Página de alimento repetida; volveré a comprobarla.');
        if(fp)scan.fingerprints[page]=fp;
        scan.matches+=listed.filter(e=>{const food=healingFood(e);return food && food.name===tx.name && food.amount===tx.amount && food.level===tx.level && e.getAttribute('data-basis')===tx.basis && (e.getAttribute('data-soulbound-to')||null)===tx.soul && /\bMercado\b/i.test(e.closest('.packageItem')?.textContent||'');}).length;
        scan.pages.push(page);tx.at=now;save();
        if(tx.stage==='baseline' && scan.matches!==0 && !tx.support){state.foodBuyTx=null;state.foodBuyNeeded=false;state.healSkipUntil=0;state.packageFoodTrip=true;delete state.packageScan;state.message='Ya hay alimento en paquetes; intentaré recogerlo.';save();return true;}
        if(visible(document.querySelector('.paging_right_step')))return page<100 && go(page+1) || deferFoodCheck('No se pudo abrir la siguiente página de alimento.');
        if(tx.stage==='baseline') {
          if(scan.matches!==0 && !tx.support){state.foodBuyTx=null;state.foodBuyNeeded=false;state.healSkipUntil=0;state.packageFoodTrip=true;delete state.packageScan;state.message='Ya hay alimento en paquetes; intentaré recogerlo.';save();return true;}
          tx.baselineCount=scan.matches;tx.baselineComplete=true;tx.baselineEmpty=scan.matches===0;tx.stage='readyBuy';tx.at=now;delete tx.scan;delete tx.loadedAt;save();return true;
        }
        const expectedMatches=tx.support && Number.isSafeInteger(tx.baselineCount) ? tx.baselineCount+1 : 1;
        if(scan.matches!==expectedMatches)return deferFoodCheck('Compra de alimento sin identificar de forma única; volveré a comprobarla sin repetir.');
        const support=tx.support===true;state.foodBuyTx=null;state.foodBuyNeeded=false;state.healSkipUntil=0;
        if (support) { foodSupportConfirmed(); return true; }
        else {state.packageFoodTrip=true;delete state.packageScan;state.message='Compra de alimento confirmada; recogiendo comida.';}
        log(state.message,'success');save();return true;
      }
      if(tx.stage==='readyBuy') {
        if(mod!=='guildMarket'){goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Volviendo a la oferta de alimento.');return true;}
        if(now-goldPageOpenedAt<5000)return true;
        if (tx.support && Number(params.get('p')||'1')!==tx.offerPage) {if (!foodMarketGoPage(tx.offerPage)) return deferFoodCheck('No se pudo volver a la oferta de alimento.');return true;}
        const offers=foodMarketOffers(tx.support===true).filter(o=>!sellerBlocked(o.seller)&&o.price===tx.price&&o.seller===tx.seller&&o.food.name===tx.name&&o.food.amount===tx.amount&&o.food.level===tx.level&&o.food.item.getAttribute('data-basis')===tx.basis&&o.food.item.getAttribute('data-hash')===tx.offerHash&&/^\d+$/.test(tx.offerId||'')&&o.food.item.getAttribute('data-item-id')===tx.offerId);
        const balance=goldBalance();if(offers.length!==1||!Number.isSafeInteger(balance)||balance<tx.price){state.foodBuyTx=null;state.foodBuyRetryAt=now+60000;save();return false;}
        const offer=offers[0],original=window.confirm; if(typeof original!=='function')return false;
        tx.stage='buy';tx.at=now;tx.unknownSince=now;tx.balanceBefore=balance;tx.confirmed=!offer.notice;save();
        try {window.confirm=message=>{if(offer.notice&&!tx.confirmed&&/^Este objeto está vinculado al alma\s+¿Realmente quieres comprar este objeto\?$/.test(String(message).trim())){tx.confirmed=true;save();return true;}tx.rejected=true;save();return false;};offer.button.click();}
        catch {state.message='Compra de alimento incierta; no repetiré.';save();} finally {window.confirm=original;} return true;
      }
      if(tx.stage==='buy') {
        if(mod!=='guildMarket')return false;
        if(now-goldPageOpenedAt<5000 || now-tx.at<5000)return true;
        if(tx.support && Number(params.get('p')||'1')!==tx.offerPage){if(foodMarketGoPage(tx.offerPage))return true;state.message='Compra de alimento incierta; no repetiré.';save();return false;}
        const still=foodMarketOffers(tx.support===true).some(o=>o.price===tx.price&&o.seller===tx.seller&&o.food.name===tx.name&&o.food.item.getAttribute('data-hash')===tx.offerHash&&o.food.item.getAttribute('data-item-id')===tx.offerId);
        if(/^\d+$/.test(tx.offerId||'')&&!still&&(tx.support===true || tx.baselineEmpty===true)&&tx.confirmed&&!tx.rejected&&Number.isSafeInteger(tx.balanceBefore)&&goldBalance()===tx.balanceBefore-tx.price){
          if(tx.support){state.foodBuyTx=null;foodSupportConfirmed();return true;}
          tx.stage='verify';tx.at=now;delete tx.scan;delete tx.loadedAt;save();return true;
        }
        state.message='Compra de alimento incierta; no repetiré.';save();return false;
      }
    }
    const support=state.foodSupportNeeded===true;
    if ((!state.foodBuyNeeded && !support) || state.goldPreviousReview || state.goldTx || (state.smeltTx && !state.smeltTx.blocked) || state.repairTx) return false;
    if (mod!=='guildMarket') {
      if (!goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Buscando alimento en el mercado de la alianza.')) { state.foodBuyNeeded=false; state.foodBuyRetryAt=Date.now()+60000; save(); return false; }
      return true;
    }
    if (Date.now()-goldPageOpenedAt<1500) return true;
    const balance=goldBalance(), offer=foodMarketOffers(support).find(x=>!sellerBlocked(x.seller) && Number.isSafeInteger(balance) && x.price<=balance && !(state.foodUnknownOffers||[]).some(u=>u.id===x.food.item.getAttribute('data-item-id') && u.hash===x.food.item.getAttribute('data-hash')));
    if (!offer) {
      if (support) {const page=Number(params.get('p')||'1'),text=document.body?.innerText||'',match=text.match(/Página\s+(\d+)\s*\/\s*(\d+)/i);if(!match || Number(match[1])!==page){state.foodBuyRetryAt=Date.now()+60000;state.message='Paginación de alimentos no verificable.';save();return false;}if(page<Number(match[2])) {if(foodMarketGoPage(page+1))return true;state.foodBuyRetryAt=Date.now()+60000;state.message='No se pudo revisar la siguiente página de alimentos.';save();return false;}state.foodSupportNeeded=false;state.goldSupportSweepDone=true;state.message='Alimentos asequibles revisados; continúo con el oro.';save();return false;}
      state.foodBuyNeeded=false; state.foodBuyRetryAt=Date.now()+600000;
      if (typeof BUILD_CONFIG !== 'undefined' && BUILD_CONFIG.modules?.healing && !state.npcFoodTx && Date.now()>=(state.npcFoodRetryAt||0)) state.npcFoodNeeded=true;
      state.message='Sin alimento asequible en la alianza; revisaré Bienes generales.'; log(state.message,'warn'); save(); return false; }
    const item=offer.food.item,hash=item.getAttribute('data-hash'),basis=item.getAttribute('data-basis'),offerId=item.getAttribute('data-item-id');
    if(!validItemHash(hash)||!/^\d+-\d+$/.test(basis||'')||!/^\d+$/.test(offerId||'')){state.foodBuyNeeded=false;state.foodBuyRetryAt=Date.now()+60000;save();return false;}
    state.foodBuyTx={stage:support?'readyBuy':'baseline',support,offerPage:support?Number(params.get('p')||'1'):1,name:offer.food.name,amount:offer.food.amount,level:offer.food.level,basis,soul:item.getAttribute('data-soulbound-to')||null,offerHash:hash,offerId,price:offer.price,seller:offer.seller,at:Date.now()};
    state.foodBuyNeeded=false;state.message=support?'Preparando compra de alimento de alianza.':'Comprobando paquetes antes de comprar alimento.';save();
    return true;
  }
  function npcFoodTick() {
    const now=Date.now();
    if (!ownerActive || !state.running || captcha() || !verified()) return false;
    const tx=state.npcFoodTx;
    if (tx) {
      const gold=goldBalance();
      const inv=document.querySelector('#inv');
      const bag=document.querySelector('#inventory_nav a');
      const bagSelected=bag?.classList.contains('current');
      const items=inv ? [...inv.querySelectorAll('.ui-draggable')] : [];
      const currentCount=items.filter(x=>x.getAttribute('data-hash')===tx.hash || x.getAttribute('data-basis')===tx.basis).length;
      const goldSpent=Number.isSafeInteger(gold) && Number.isSafeInteger(tx.beforeGold) && gold===tx.beforeGold-tx.price;
      if (mod==='inventory' && params.get('sub')==='3' && bagSelected && goldSpent && currentCount>tx.beforeCount) {
        log('Alimento comprado en Bienes generales (baúl II): '+tx.name+' ('+tx.price+' oro).','success');
        state.npcFoodTx=null; state.npcFoodNeeded=false; state.healSkipUntil=0; save(); return true;
      }
      if (now-tx.at>12000) {
        log('Compra de alimento en Bienes generales sin confirmar; revisaré más tarde.','warn');
        state.npcFoodTx=null; state.npcFoodNeeded=false; state.npcFoodRetryAt=now+60000; save(); return false;
      }
      return true;
    }
    if (!state.npcFoodNeeded || !BUILD_CONFIG.modules.healing || state.goldTx || state.repairTx || (state.smeltTx && !state.smeltTx.blocked) || state.foodBuyTx) return false;
    if (now<(state.npcFoodRetryAt||0)) { state.npcFoodNeeded=false; save(); return false; }
    if (mod!=='inventory' || params.get('sub')!=='3') {
      const link=document.querySelector('#gca_shortcuts_bar a[href*="mod=inventory"][href*="sub=3"], #mainmenu a[href*="mod=inventory"][href*="sub=3"]');
      if (!link) { state.npcFoodNeeded=false; state.npcFoodRetryAt=now+60000; save(); return false; }
      if (visible(link)) { if (!navigation(link,'Abriendo Bienes generales para comprar comida.')) return true; return true; }
      try {
        const u=new URL(link.getAttribute('href'),location.href);
        if (u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')==='inventory' && u.searchParams.get('sub')==='3') {
          if (now-(state.lastNavigationAt||0)<1500) return true;
          state.lastNavigationAt=now; state.message='Abriendo Bienes generales para comprar comida.'; save(); location.assign(u.href); return true;
        }
      } catch {}
      state.npcFoodNeeded=false; state.npcFoodRetryAt=now+60000; save(); return false;
    }
    // Pestaña / baúl II de Bienes generales (subsub=1), donde están los alimentos
    const activeShopTab=document.querySelector('.shopTab.active')?.textContent?.trim() || '';
    if (params.get('subsub')!=='1' && activeShopTab!=='Ⅱ' && activeShopTab!=='II') {
      const tabLink=[...document.querySelectorAll('#shop_nav a[href*="subsub=1"], a[href*="mod=inventory"][href*="sub=3"][href*="subsub=1"]')].find(visible)
        || [...document.querySelectorAll('.shopTab')].find(el=>visible(el) && /^(?:Ⅱ|II)$/.test((el.textContent||'').trim()));
      if (!tabLink) { state.npcFoodNeeded=false; state.npcFoodRetryAt=now+60000; save(); return false; }
      if (now-(state.lastNavigationAt||0)<1200) return true;
      state.lastNavigationAt=now; state.message='Abriendo segundo baúl de Bienes generales.'; save(); tabLink.click(); return true;
    }
    const bag=document.querySelector('#inventory_nav a');
    const inv=document.querySelector('#inv');
    const shop=document.querySelector('#shop');
    if (!bag || !visible(bag) || !inv || !shop) { state.npcFoodNeeded=false; state.npcFoodRetryAt=now+60000; save(); return false; }
    if (!bag.classList.contains('current')) { selectHealingBag(bag); return true; }
    if (state.healBagSwitchAt && now-state.healBagSwitchAt<900) return true;
    if (state.healBagSwitchAt) { delete state.healBagSwitchAt; delete state.healBagSwitchMod; save(); }
    const invItems=[...inv.querySelectorAll('.ui-draggable')];
    const gold=goldBalance();
    if (!Number.isSafeInteger(gold) || gold<=0) { state.npcFoodNeeded=false; state.npcFoodRetryAt=now+60000; save(); return false; }
    const candidates=[...shop.querySelectorAll('.ui-draggable')].map(el=>{
      const basis=el.getAttribute('data-basis')||'';
      if (!/^7-\d+$/.test(basis)) return null;
      const food=healingFood(el);
      const price=Number(el.getAttribute('data-price-gold'));
      const w=Number(el.getAttribute('data-measurement-x')||'1'), h=Number(el.getAttribute('data-measurement-y')||'1');
      const hash=el.getAttribute('data-hash')||'';
      if (!food || !Number.isSafeInteger(price) || price<=0 || price>gold || /rub[ií]|diamant|premium/i.test(el.outerHTML) || !validItemHash(hash)) return null;
      if (!inventorySpace({inv,items:invItems},{width:w,height:h},0)) return null;
      return {el, food, basis, hash, price};
    }).filter(Boolean).sort((a,b)=>Number(b.food.oneCell)-Number(a.food.oneCell) || a.price-b.price || b.food.amount-a.food.amount);
    const chosen=candidates[0];
    if (!chosen) {
      state.npcFoodNeeded=false; state.npcFoodRetryAt=now+600000;
      state.message='Sin comida asequible o espacio en baúl I en Bienes generales.'; log(state.message,'warn'); save(); return false;
    }
    const beforeCount=invItems.filter(x=>x.getAttribute('data-hash')===chosen.hash || x.getAttribute('data-basis')===chosen.basis).length;
    state.npcFoodTx={hash:chosen.hash,basis:chosen.basis,name:chosen.food.name,price:chosen.price,beforeGold:gold,beforeCount,at:now};
    state.message='Comprando comida en Bienes generales: '+chosen.food.name+' ('+chosen.price+' oro).'; log(state.message,'action'); save();
    chosen.el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));
    return true;
  }
  function templePrayTick() {
    const now=Date.now();
    const remotePray = state.remoteTask?.kind === 'pray';
    if (!ownerActive || (!state.running && !remotePray) || captcha() || !verified()) return false;
    if (!remotePray && now<(state.templePrayRetryAt||0)) return false;
    if (state.goldTx || state.repairTx || state.foodBuyTx || state.npcFoodTx || (!remotePray && ((state.smeltTx && !state.smeltTx.blocked) || state.auctionTx))) return false;
    if (mod!=='guildTemple') {
      const direct=[...document.querySelectorAll('#gca_shortcuts_bar a[href*="mod=guildTemple"], #content a[href*="mod=guildTemple"]')].find(visible);
      if (direct) return navigation(direct,'Sin comida disponible; abriendo Templum para rezar por el Inframundo.');
      const sh=params.get('sh') || (()=>{ try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh'); } catch { return ''; } })();
      if (!sh) { state.templePrayRetryAt=now+300000; save(); return false; }
      if (now-(state.lastNavigationAt||0)<1500) return true;
      state.lastNavigationAt=now; state.message='Sin comida disponible; abriendo Templum para rezar por el Inframundo.'; save();
      location.assign('/game/index.php?mod=guildTemple&sh='+encodeURIComponent(sh));
      return true;
    }
    const contentText=(document.querySelector('#content')?.textContent||'').replace(/\s+/g,' ');
    if (document.querySelector('#duration') || /todav[ií]a est[aá]s sumido en tu plegaria|terminar el rezo/i.test(contentText)) {
      state.templePraying=true;
      state.templePrayRetryAt=now+900000;
      state.message='Rezando por el Inframundo en el Templum mientras se recupera comida/vida.';
      log(state.message); save(); return false;
    }
    const prayControl=[...document.querySelectorAll('#content form[action*="prayStart"] input[type="submit"], #content form[action*="prayStart"] button, #content a[href*="submod=prayStart"], #content button[onclick*="prayStart"], #content a, #content button, #content input[type="submit"], #content input[type="button"]')].find(el=>{
      if (!visible(el) || el.disabled) return false;
      const label=((el.textContent||'')+' '+(el.value||'')).replace(/\s+/g,' ').trim();
      const href=el.getAttribute('href')||'';
      const onclick=el.getAttribute('onclick')||'';
      const action=el.closest?.('form')?.getAttribute('action')||'';
      if (/rub[ií]|diamant|premium|terminar|cancelar/i.test(label+' '+el.outerHTML)) return false;
      return /submod=prayStart/i.test(href+' '+onclick+' '+action) || /^(?:comenzar\s+el\s+rezo|empezar(?:\s+a\s+rezar)?|rezar(?:\s+(?:por|al)\s+(?:el\s+)?inframundo)?)$/i.test(label) || /rezar\s+(?:por|al)\s+(?:el\s+)?inframundo/i.test(label);
    });
    if (!prayControl) {
      state.templePrayRetryAt=now+300000; log('Templum: botón de rezo no encontrado en el contenido.', 'warn'); save(); return false;
    }
    state.templePraying=true;
    state.templePrayRetryAt=now+900000;
    state.message='Sin comida disponible; iniciando rezo por el Inframundo en el Templum.';
    log(state.message,'action'); save();
    prayControl.click();
    return true;
  }
  function templeEndPrayerTick() {
    const now=Date.now();
    if (!state.templePraying || !ownerActive || !state.running || captcha() || !verified()) return false;
    if (state.goldTx || state.repairTx || (state.smeltTx && !state.smeltTx.blocked) || state.foodBuyTx || state.npcFoodTx || state.auctionTx) return false;
    const sh=params.get('sh') || (()=>{ try { return new URL(document.querySelector('#mainmenu a[href*="sh="]')?.href||'',location.href).searchParams.get('sh'); } catch { return ''; } })();
    if (mod!=='guildTemple') {
      if (!sh) return false;
      if (now-(state.lastNavigationAt||0)<1500) return true;
      state.lastNavigationAt=now; state.message='Vida recuperada; terminando rezo en el Templum para volver a combatir.'; save();
      location.assign('/game/index.php?mod=guildTemple&sh='+encodeURIComponent(sh));
      return true;
    }
    const contentText=(document.querySelector('#content')?.textContent||'').replace(/\s+/g,' ');
    const stillPraying=!!document.querySelector('#duration') || /todav[ií]a est[aá]s sumido en tu plegaria|terminar el rezo/i.test(contentText);
    if (!stillPraying) {
      state.templePraying=false; state.templePrayRetryAt=0; delete state.templeEndAt; delete state.templePrayReason; delete state.templePrayUntil;
      state.message='Rezo en el Templum finalizado; reanudando combates.'; log(state.message,'success'); save();
      return false;
    }
    if (state.templeEndAt && now-state.templeEndAt<10000) return true;
    if (!sh) return false;
    state.templeEndAt=now; state.lastNavigationAt=now; state.message='Finalizando rezo en el Templum.'; log(state.message,'action'); save();
    location.assign('/game/index.php?mod=guildTemple&submod=prayEnd&sh='+encodeURIComponent(sh));
    return true;
  }
  // Una sola operación de oro por cuenta. Las etapas con efectos se guardan antes de actuar.
  const goldPriceAllowed=price=>Number.isSafeInteger(price) && price>100000;
  const goldPageOpenedAt=Date.now();

