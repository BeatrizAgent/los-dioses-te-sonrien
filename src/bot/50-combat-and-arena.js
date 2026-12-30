  function healthReading() {
    const text=document.querySelector('#header_values_hp_points')?.textContent || '';
    const match=text.match(/^\s*([\d.\s]+)\s*\/\s*([\d.\s]+)\s*$/);
    let current=match ? parseGold(match[1]) : null, maximum=match ? parseGold(match[2]) : null;
    if (!match) {
      const bar=document.querySelector('#header_values_hp_bar');
      const value=bar?.getAttribute('data-value'), max=bar?.getAttribute('data-max-value');
      if (/^\d+$/.test(value || '') && /^\d+$/.test(max || '')) { current=Number(value); maximum=Number(max); }
    }
    return Number.isSafeInteger(current) && Number.isSafeInteger(maximum) && maximum>0 && current>=0 && current<=maximum ? {current,maximum} : null;
  }
  function navigateProvinciarum(type) {
    if (!['2', '3'].includes(type) || captcha() || !verified()) return false;
    const matches = link => {
      try {
        const u = new URL(link.getAttribute('href'), location.href);
        return u.origin === location.origin && u.pathname === '/game/index.php' && u.searchParams.get('mod') === 'arena' && u.searchParams.get('submod') === 'serverArena' && u.searchParams.get('aType') === type;
      } catch { return false; }
    };
    const link = [...document.querySelectorAll('a[href]')].find(a => visible(a) && matches(a));
    const label = 'Abriendo ' + (type === '2' ? 'Arena' : 'Circo') + ' Provinciarum.';
    if (link) return navigation(link, label);
    const session = params.get('sh');
    if (!session || !/^[a-z0-9]+$/i.test(session)) return false;
    const now = Date.now();
    if (state.lastNavigationAt > now + 5000) state.lastNavigationAt = 0;
    if (now - (state.lastNavigationAt || 0) < 1200) return false;
    const url = new URL('/game/index.php', location.origin);
    url.searchParams.set('mod', 'arena'); url.searchParams.set('submod', 'serverArena');
    url.searchParams.set('aType', type); url.searchParams.set('sh', session);
    state.lastNavigationAt = now; state.message = label; save(); location.assign(url.href); return true;
  }
  function turmaListMiss(bar) {
    const now=Date.now(), retry=state.turmaListRetry || {count:0,next:0};
    if (now<retry.next) return;
    if (retry.count<2 && now-(state.lastNavigationAt||0)<3000) return;
    retry.count++; retry.next=now+15000; state.turmaListRetry=retry;
    if (retry.count>=3) {
      state.turmaSkipUntil=now+300000; delete state.turmaListRetry;
      state.message='Turma sin adversarios tras tres intentos; lo revisaré en cinco minutos.';
      log(state.message,'warn'); save(); return;
    }
    state.message='Turma sin adversarios; buscando de nuevo ('+retry.count+'/3).'; save();
    if (!navigation(document.querySelector(bar+' a'),'Actualizando lista de adversarios de Turma.')) { retry.count--; retry.next=0; save(); }
  }
  function readTurmaParticipation() {
    if (mod !== 'arena' || sub !== 'grouparena') return null;
    const matches=[...document.querySelectorAll('#content p')].map(p => {
      const text=(p.textContent || '').replace(/\s+/g,' ').trim();
      const match=text.match(/^Estado de participaci[oó]n actual:\s*(Activo|Pasivo)\s*$/i);
      return match ? match[1].toLocaleLowerCase('es') : null;
    }).filter(Boolean);
    return matches.length===1 ? matches[0] : null;
  }
  function turmaUnlocked() {
    if (typeof document === 'undefined') return true;
    const raw = (document.querySelector('#header_values_level')?.textContent || '').trim();
    const lvl = /^\d+$/.test(raw) ? Number(raw) : NaN;
    return !Number.isInteger(lvl) || lvl >= 10;
  }
  function checkTurmaParticipation() {
    if (!turmaUnlocked()) return false;
    const now=Date.now(), observed=readTurmaParticipation();
    if (observed) {
      if (state.turmaParticipation?.status!==observed || now-(state.turmaParticipation?.checkedAt||0)>=3600000 || state.turmaCheckRequested) {
        state.turmaParticipation={status:observed,checkedAt:now}; state.turmaCheckRequested=false;
        delete state.turmaListRetry; delete state.turmaSkipUntil;
        log('Circo Turma: participación '+observed+'.'); save();
      }
      return false;
    }
    if (now<(state.turmaCheckRetryAt||0)) return false;
    if (!state.turmaCheckRequested && now-(state.turmaParticipation?.checkedAt||0)<3600000) return false;
    if (mod==='arena' && sub==='grouparena') {
      state.turmaCheckRetryAt=now+300000; state.turmaCheckRequested=false;
      log('No se pudo leer el estado de participación de Turma; volveré a comprobarlo.','warn'); save(); return false;
    }
    if (now-(state.lastNavigationAt||0)<3000) return false;
    const link=document.querySelector('#mainmenu a[href*="mod=overview"]');
    try {
      const url=new URL(link?.getAttribute('href'),location.href);
      if (!visible(link) || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='overview' || url.searchParams.has('doll') || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(url.searchParams).some(k=>!['mod','sh'].includes(k))) return false;
      url.searchParams.set('mod','arena'); url.searchParams.set('submod','grouparena');
      state.turmaCheckRetryAt=now+300000; state.lastNavigationAt=now;
      state.message='Comprobando participación en Circo Turma.'; save(); location.assign(url.href); return true;
    } catch { return false; }
  }
  let stallObservation=null;
  function stallRecoveryTick(force=false) {
    if (typeof window !== 'undefined' && window.__GLADIBOT_DASHBOARD_OPEN__ === true) { stallObservation=null; return false; }
    if (!ownerActive || !state.running || captcha() || !verified()) {stallObservation=null;return false;}
    if (state.auctionTx || state.remoteAuctionBidTx || state.remoteEquipTx || state.remoteMercRoleTx || state.remoteScanQueue?.length || (typeof hasActiveForgeRecovery==='function' ? hasActiveForgeRecovery() : state.forgeRecoveryTx && !state.forgeRecoveryTx.blocked && !state.forgeRecoveryTx.finished)) { stallObservation=null; return false; }
    const now=Date.now();
    if (Number.isFinite(state.lastNavigationAt) && state.lastNavigationAt > now + 5000) { state.lastNavigationAt = now; save(); }
    const hp=healthReading();
    if (BUILD_CONFIG.modules.healing && hp && hp.current<=hp.maximum*.4) {stallObservation=null;return false;}
    const txKeys=['goldTx','foodBuyTx','foodSaleTx','smeltTx','repairTx','trainingTx','bot24hScrollTx','autoSellTx','guildMarketTx'];
    const pendingKeys=['pending','pendingFight','pendingPve','pendingHeal','pendingPackageFood','pendingLoot'];
    const activeTx=txKeys.some(k=>!!state[k] && !state[k].blocked);
    const pending=pendingKeys.some(k=>!!state[k]) || activeTx || !!state.packageCollectTrip || !!state.packageFoodTrip;
    const readyBar=selector=>cooldownSeconds(document.querySelector(selector)?.textContent)===0;
    const pveReady=(BUILD_CONFIG.modules.expedition && now>=(state.expeditionRouteRetryAt||0) && readyBar('#cooldown_bar_expedition') && Number((document.querySelector('#expeditionpoints_value')?.textContent||'').trim().split('/')[0])>0) || (BUILD_CONFIG.modules.dungeon && !state.dungeonCombatUnknown && now>=(state.dungeonRouteRetryAt||0) && readyBar('#cooldown_bar_dungeon') && Number((document.querySelector('#dungeonpoints_value')?.textContent||'').trim().split('/')[0])>0);
    const pvpBlacklistReady=BUILD_CONFIG.pvp?.blacklistOnly!==true || (Array.isArray(state.sharedBlacklist?.targets) && state.sharedBlacklist.targets.some(Boolean) && now>=(state.blacklistCooldownUntil||0));
    const pvpEmptyWait=!!state.emptyListReloadAt && now-state.emptyListReloadAt<60000;
    const pvpReady=BUILD_CONFIG.modules.arenaCircus && pvpBlacklistReady && !pvpEmptyWait && now>=(state.fightRetryAt||0) && ((BUILD_CONFIG.pvp?.arena!==false && readyBar('#cooldown_bar_arena')) || (BUILD_CONFIG.pvp?.turma!==false && turmaUnlocked() && state.turmaParticipation?.status!=='pasivo' && now>=(state.turmaSkipUntil||0) && readyBar('#cooldown_bar_ct')));
    if (!force && !pending && !pveReady && !pvpReady) {stallObservation=null;return false;}
    const signature=JSON.stringify([mod,sub,params.get('loc'),params.get('page'),params.get('p'),state.pveTarget,state.lastAction,state.lastPveAt,state.lastFightMode,...txKeys.map(k=>[state[k]?.stage,state[k]?.blocked,state[k]?.at,state[k]?.scan?.pages?.length,state[k]?.packageScan?.pages?.length,state[k]?.saleScan?.pages?.length]),...pendingKeys.map(k=>[state[k]?.kind,state[k]?.mode,state[k]?.at]),state.packageScan?.pages?.length]);
    const repeatedExpedition=mod==='location' && BUILD_CONFIG.modules.expedition && pveReady && !pending && Number.isFinite(state.expeditionMismatchSince) && now-state.expeditionMismatchSince>=45000;
    if (!repeatedExpedition) {
      if (!stallObservation || stallObservation.signature!==signature) {stallObservation={signature,since:now};return false;}
      if (now-stallObservation.since<45000) return false;
    }
    // Nivel 1: limpiar bloqueos transitorios caducados sin recargar la página si es posible.
    let clearedLock = false;
    if (state.pveEntryAt && now - state.pveEntryAt >= 20000) { delete state.pveEntryAt; clearedLock = true; }
    if (state.pending && (mod !== 'quests' || now - (state.pending.at || 0) >= 25000)) { state.pending = null; clearedLock = true; }
    if (state.pendingLoot && now - (state.pendingLoot.at || 0) >= 25000) { state.pendingLoot = null; clearedLock = true; }
    if (state.packageFoodTrip && !state.pendingPackageFood && now - (state.packageWaitAt || state.packageCollectAt || 0) >= 45000) { state.packageFoodTrip = false; delete state.packageWaitAt; clearedLock = true; }
    if (clearedLock) {
      stallObservation = null;
      state.message = 'Desbloqueo automático de estado transitorio caducado.';
      log(state.message, 'warn'); save(); return true;
    }
    if (now-(state.stallRecoveryAt||0)<90000) return false;
    if (now-(state.stallRecoveryWindowAt||0)>=600000) { state.stallRecoveryWindowAt=now; state.stallRecoveryCount=0; }
    if ((state.stallRecoveryCount||0)>=3) return false;
    const allowed={overview:['mod','doll','sh'],location:['mod','loc','sh'],map:['mod','submod','sh'],arena:['mod','submod','aType','sh'],packages:['mod','f','fq','qry','page','sh'],guildMarket:['mod','fl','fq','f','qry','seller','s','p','sh'],forge:['mod','submod','sh'],quests:['mod','sh'],reports:['mod','submod','t','reportId','sh'],auction:['mod','ttype','sh'],inventory:['mod','sub','subsub','sh'],guildTemple:['mod','submod','sh'],training:['mod','sh']};
    let url;try {url=new URL(location.href);} catch {return false;}
    if (!allowed[mod] || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.getAll('mod').length!==1 || url.searchParams.get('mod')!==mod || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(url.searchParams).some(k=>!allowed[mod].includes(k)) || allowed[mod].some(k=>url.searchParams.getAll(k).length>1)) return false;
    if (mod==='map' && !['city','country'].includes(sub)) return false;
    if (mod==='arena' && !['grouparena','serverArena'].includes(sub)) return false;
    if (mod==='reports' && (sub!=='showCombatReport' || !/^\d+$/.test(params.get('reportId')||'') || !['0','1','2','3'].includes(params.get('t')))) return false;
    if (mod==='forge' && !['forge','smeltery','workbench','storage'].includes(sub)) return false;
    // Nivel 2: si estamos en una página auxiliar sin transacción activa o es un atasco repetido, volver a overview.
    const offRoute = ['reports','packages','guildMarket','forge','quests','auction'].includes(mod);
    const shouldResetToOverview = (!pending && offRoute) || ((state.stallRecoveryCount || 0) >= 1 && now - (state.stallRecoveryAt || 0) < 300000);
    let targetUrl = url.href;
    if (shouldResetToOverview) {
      const overviewLink = document.querySelector('#mainmenu a[href*="mod=overview"]');
      try {
        const ov = new URL(overviewLink?.getAttribute('href'), location.href);
        if (ov.origin === location.origin && ov.pathname === '/game/index.php' && ov.searchParams.get('mod') === 'overview') targetUrl = ov.href;
      } catch {}
    }
    state.stallRecoveryAt=now; state.stallRecoveryCount=(state.stallRecoveryCount||0)+1;
    state.message = targetUrl !== url.href ? 'Sin avance; volviendo a Visión general para recuperar la rutina.' : 'Sin avance; recargando la página para recuperar la cola.';
    log(state.message,'warn');save();stallObservation=null;location.assign(targetUrl);return true;
  }
  function combatTick() {
    if (typeof window !== 'undefined' && window.__GLADIBOT_DASHBOARD_OPEN__ === true) return;
    const turmaReadyByLevel = typeof turmaUnlocked === 'function' ? turmaUnlocked() : (typeof document === 'undefined' || !/^\d+$/.test((document.querySelector('#header_values_level')?.textContent || '').trim()) || Number((document.querySelector('#header_values_level')?.textContent || '').trim()) >= 10);
    const forgeActive=typeof hasActiveForgeRecovery==='function' ? hasActiveForgeRecovery() : !!state.forgeRecoveryTx && !state.forgeRecoveryTx.blocked && !state.forgeRecoveryTx.finished;
    const forgeReconcileActive=!!state.forgeReconcilePending;
    const guildTransferActive=!!state.guildTransferTx;
    const guildMarketActive=!!state.guildMarketTx;
    const remoteOpsActive=!!(state.remoteMercCycleTx || state.remotePackageTx || state.remoteAuctionBidTx || state.remoteEquipTx || state.remoteMercRoleTx);
    const remoteStandby=BUILD_CONFIG.remoteControl === true && !BUILD_CONFIG.bot24h && !Object.values(BUILD_CONFIG.modules).some(Boolean);
    if (!ownerActive || (!state.running && !state.remoteTask && !state.preparingSleep && !forgeActive && !forgeReconcileActive && !guildTransferActive && !guildMarketActive && !remoteOpsActive)) return;
    if (captcha()) return stop('CAPTCHA detectado. Intervención humana requerida.');
    if (!verified()) { if (renewIdentity()) return; if (mod === 'overview' && (!params.has('doll') || ['0','1'].includes(params.get('doll')))) return stop('Identidad sin verificar. Abre Visión general del personaje y reactiva.'); return; }
    if (forgeReconcileActive && forgeReconcileTick()) return;
    if (state.preparingSleep) {
      const sleepAt = typeof state.preparingSleep === 'number' ? state.preparingSleep : 0;
      if (!sleepAt || Date.now() - sleepAt > 90000) {
        delete state.preparingSleep;
        if (state.message === 'Preparando apagado seguro: cerrando operaciones en curso.') {
          state.message = 'Apagado seguro completado; bot pausado.';
        }
        save();
      } else {
        if (state.repairTx && safeRepairTick()) return;
        if (state.goldTx && goldTick(true)) return;
        if (state.foodBuyTx && foodMarketTick()) return;
        if (state.npcFoodTx && npcFoodTick()) return;
        if (state.smeltTx && !state.smeltTx.blocked && safeSmeltingTick()) return;
        return;
      }
    }
    if (state.remoteTask) {
      if (Date.now() < (state.remoteTask.until || 0)) {
        const k = state.remoteTask.kind;
        const busy = k === 'smelt' ? (typeof safeSmeltingTick === 'function' && safeSmeltingTick())
          : k === 'auction' ? (typeof auctionTick === 'function' && auctionTick(true))
          : k === 'pray' ? (typeof templePrayTick === 'function' && templePrayTick())
          : false;
        if (busy) return;
      }
      delete state.remoteTask; save();
    }
    if (forgeActive && !state.repairTx && !state.goldTx && (!state.smeltTx || state.smeltTx.blocked) && !state.foodBuyTx && !state.npcFoodTx && !state.auctionTx && safeForgeRecoveryTick()) return;
    if (guildTransferActive && !state.repairTx && !state.goldTx && (!state.smeltTx || state.smeltTx.blocked) && !state.foodBuyTx && !state.npcFoodTx && !state.auctionTx && typeof safeGuildStorageTick === 'function' && safeGuildStorageTick()) return;
    if (guildMarketActive && !state.repairTx && !state.goldTx && (!state.smeltTx || state.smeltTx.blocked) && !state.foodBuyTx && !state.npcFoodTx && !state.auctionTx && typeof safeGuildMarketCmdTick === 'function' && safeGuildMarketCmdTick()) return;
    const bidCanRun = Boolean(state.remoteAuctionBidTx && !state.remoteMercCycleTx && !state.remotePackageTx && (
      Date.now() - (state.remoteAuctionBidTx.at || 0) > 75000
      || ((!state.smeltTx || state.smeltTx.blocked || !['place', 'confirm', 'transfer', 'rent', 'save'].includes(state.smeltTx.stage))
        && (!state.auctionTx || state.auctionTx.stage !== 'awaitBid'))
    ));
    const remoteActionTx = state.remoteEquipTx || state.remoteMercCycleTx || state.remotePackageTx || state.remoteMercRoleTx;
    const equipCanRun = Boolean(remoteActionTx && (
      Date.now() - (remoteActionTx.at || 0) > 45000
      || ((!state.smeltTx || state.smeltTx.blocked || !['place', 'confirm', 'transfer', 'rent', 'save'].includes(state.smeltTx.stage))
        && (!state.auctionTx || state.auctionTx.stage !== 'awaitBid'))
    ));
    if (remoteOpsActive && !state.repairTx && !state.goldTx && !state.foodBuyTx && !state.npcFoodTx && (bidCanRun || equipCanRun || ((!state.smeltTx || state.smeltTx.blocked) && !state.auctionTx))) { if (typeof safeRemoteActionTick === 'function') safeRemoteActionTick(); return; }
    if (!state.running) return;
    if (typeof tabernaBusyUntil === 'number' && Date.now() < tabernaBusyUntil) return;
    if (Array.isArray(state.remoteScanQueue) && state.remoteScanQueue.length) return;
    if (!state.repairTx && (!remoteStandby || state.pendingLoot) && lootTick()) return;
    const levelDialog=document.querySelector('#blackoutDialognotification');
    if (levelDialog && !visible(levelDialog)) noticeAttempts.delete(levelDialog);
    if (visible(levelDialog)) {
      if (/(?:subid[oa]|alcanzad[oa]|nuevo).{0,40}nivel|nivel.{0,40}(?:subid[oa]|alcanzad[oa]|nuevo)/i.test(levelDialog.textContent || '') && !/rub[ií]|diamant|premium|reducir tiempo/i.test(levelDialog.textContent || '')) return recoverUnexpectedPopup(levelDialog,'nivel');
      return recoverUnexpectedPopup(levelDialog,'notificación desconocida');
    }
    for (const selector of ['#blackoutDialog','#blackoutDialogLoginBonus']) {
      const dialog=document.querySelector(selector);
      if (dialog && !visible(dialog)) noticeAttempts.delete(dialog);
      if (visible(dialog)) return recoverUnexpectedPopup(dialog,'aviso desconocido');
    }
    if (mod === 'overview' && params.has('doll') && !['0','1'].includes(params.get('doll'))) {
      navigation(document.querySelector('#mainmenu a[href*="mod=overview"]'), 'Volviendo al personaje principal.'); return;
    }
    const dialog = document.querySelector('#blackoutDialogbod');
    if (visible(dialog)) {
      const header=dialog.querySelector('#header_bod')?.textContent.trim() || '';
      const text=(dialog.querySelector('#bashtext')?.textContent || '').replace(/\s+/g,' ').trim();
      const confirm=dialog.querySelector('#linkbod');
      const match=text.match(/^Hoy ya has luchado (\d+) veces contra ([\s\S]+), por lo que este sería un ataque deshonroso\. En caso de victoria, no le quitarás oro a tu adversario\.$/);
      const recognized=match && Number(match[1])>=5 && match[2].trim().length>0;
      if (!/^¿Deseas atacar de todos modos\?$/i.test(header) || !recognized || !visible(confirm) || confirm.disabled || confirm.value!=='¡Ir!' || !/^\s*startProvinciarumFightConfirmed\(\)\s*;?\s*$/.test(confirm.getAttribute('onclick') || '') || /rub[ií]|diamant|premium|reducir tiempo/i.test(dialog.textContent)) return recoverUnexpectedPopup(dialog,'combate desconocido');
      const shownRival=match[2].trim();
      if (!state.pendingFight) state.pendingFight={name:shownRival,mode:params.get('aType')==='2'?'arena-provinciarum':'turma-provinciarum',at:Date.now(),unattributed:true};
      const fight=state.pendingFight;
      if (shownRival.toLocaleLowerCase()!==String(fight.name).trim().toLocaleLowerCase()) {
        if (!fight.unattributed) log('El aviso menciona a '+shownRival+', distinto del rival pendiente '+fight.name+'; resultado sin atribuir.','warn');
        fight.unattributed=true;
      }
      const attempts=fight.confirmAttempts || (fight.confirmedAt ? 1 : 0);
      if (!attempts || (attempts<2 && Date.now()-fight.confirmedAt>=20000)) {
        fight.confirmAttempts=attempts+1; fight.confirmedAt=Date.now(); fight.at=Date.now();
        state.message=(attempts ? 'Reintentando aviso de combate contra ' : 'Confirmando combate sin botín de oro contra ')+shownRival+'.';
        log(state.message,'action'); save(); confirm.click(); return;
      }
      if (attempts>=2 && Date.now()-fight.confirmedAt>=30000) {
        const cancel=dialog.querySelector('input[onclick="blackoutDialog(false)"]');
        if (visible(cancel) && !cancel.disabled) {
          state.fightRetryAt=Date.now()+45000; discardPendingFight('El aviso siguió abierto tras dos intentos; esperaré antes de combatir.'); cancel.click();
        } else {
          state.message='Aviso sin confirmar; esperando antes de volver a comprobar.'; save();
        }
      }
      return;
    }
    // No ejecutar otras tareas mientras la ubicación del equipo siga pendiente.
    if (state.repairTx) { safeRepairTick(); return; }
    if (BUILD_CONFIG.bot24h === true) {
      if (typeof bot24hTick === 'function' && bot24hTick()) return;
      const hasFallbackFarm = BUILD_CONFIG.modules.expedition || BUILD_CONFIG.modules.dungeon || BUILD_CONFIG.modules.arenaCircus || BUILD_CONFIG.modules.missions || BUILD_CONFIG.modules.healing || BUILD_CONFIG.modules.training;
      if (!hasFallbackFarm) return;
    }
    const standbyPending=['pending','pendingFight','pendingPve','pendingHeal','pendingPackageFood','pendingLoot','foodSaleTx','foodBuyTx','npcFoodTx','goldTx','auctionTx','smeltTx','packageCollectTrip','packageFoodTrip'].some(key=>!!state[key]);
    if (remoteStandby && !standbyPending) {
      updateMessage('En espera de órdenes del gestor.');
      return;
    }
    const hpText = (document.querySelector('#header_values_hp_percent')?.textContent || '').trim();
    const hpMatch = hpText.match(/^(\d{1,3})\s*%$/);
    const reading=healthReading(), current=reading?.current, maximum=reading?.maximum;
    const hp = hpMatch ? Number(hpMatch[1]) : NaN;
    if ((hpMatch && hp > 100) || current === null || !Number.isSafeInteger(current) || !Number.isSafeInteger(maximum) || maximum <= 0 || current > maximum) {
      if (state.message !== 'Esperando datos fiables de salud; volveré a comprobarlos.') { state.message='Esperando datos fiables de salud; volveré a comprobarlos.'; log(state.message,'warn'); save(); }
      return;
    }
    const healthPercent=Number.isFinite(hp) ? Math.min(hp, 100 * current / maximum) : 100 * current / maximum;
    if (pveStallTick(healthPercent)) return;
    if (state.pendingFight) {
      const isArenaPending = state.pendingFight.mode === 'arena-provinciarum';
      if (mod === 'reports' && sub === 'showCombatReport' && params.get('t') === (isArenaPending ? '2' : '3')) {
        const fight = state.pendingFight;
        if (fight.unattributed) { discardPendingFight('El aviso previo mostraba un rival distinto; resultado sin atribuir.'); return; }
        const arenaFight = fight.mode === 'arena-provinciarum';
        const defenderNode = document.querySelector('#defenderAvatar11');
        const directName = defenderNode?.childNodes ? [...defenderNode.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim() : '';
        const defender = defenderNode?.innerText?.split('\n').map(s=>s.trim()).find(Boolean) || directName || defenderNode?.textContent.trim() || '';
        const attackerNode = arenaFight ? document.querySelector('#attackerAvatar1') : null;
        const attacker = attackerNode?.innerText?.split('\n').map(s=>s.trim()).find(Boolean) || attackerNode?.textContent.trim() || '';
        const defenderMatches = !!defender && new RegExp('^' + fight.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\s|$)', 'i').test(defender);
        if (arenaFight && (!attacker || attacker.toLocaleLowerCase() !== accountName.toLocaleLowerCase() || !defenderMatches) && Date.now() - fight.at <= 15000) return;
        if (arenaFight && attacker.toLocaleLowerCase() !== accountName.toLocaleLowerCase()) { discardPendingFight('Atacante de Arena no verificable.'); return; }
        if (!defenderMatches) { discardPendingFight('El informe corresponde a otro rival o no es reconocible.'); return; }
        const winner = [...document.querySelectorAll('#content td')].map(e => e.textContent.trim()).find(t => /^Ganador:\s*/i.test(t));
        if (!winner) { discardPendingFight('No se pudo identificar el ganador.'); return; }
        const winnerName = winner.replace(/^Ganador:\s*/i, '').trim();
        if (winnerName.toLocaleLowerCase() !== accountName.toLocaleLowerCase() && winnerName.toLocaleLowerCase() !== fight.name.toLocaleLowerCase()) { discardPendingFight('El ganador no coincide con el combate pendiente.'); return; }
        const result = winnerName.toLocaleLowerCase() === accountName.toLocaleLowerCase() ? 'win' : 'loss';
        const gold = reportGold(document.querySelector('#content')?.innerText);
        const damageEstimate = Number.isSafeInteger(fight.healthBefore) ? Math.max(0, fight.healthBefore-current) : null;
        const xp=xpReading();
        const experience = xp && fight.xpBefore && xp.maximum === fight.xpBefore.maximum && xp.current >= fight.xpBefore.current ? xp.current - fight.xpBefore.current : null;
        state.records.push({name:fight.name,server:fight.server,mode:fight.mode || 'turma-provinciarum',level:fight.level,rivalLevel:fight.rivalLevel,result,gold,damageEstimate,experience,source:'informe',at:new Date().toISOString()});
        const blTargets = Array.isArray(state.sharedBlacklist?.targets) ? state.sharedBlacklist.targets : [];
        const fKey = String(fight.name || '').trim().toLocaleLowerCase();
        if (fight.blacklist === true || (fKey && blTargets.some(t => String(t || '').trim().toLocaleLowerCase() === fKey))) {
          state.blacklistHits = state.blacklistHits && typeof state.blacklistHits === 'object' ? state.blacklistHits : {};
          const prevHit = state.blacklistHits[fKey] || { name: fight.name, count: 0, lastAt: 0 };
          state.blacklistHits[fKey] = { name: fight.name, count: (prevHit.count || 0) + 1, lastAt: Date.now() };
        }
        log((result === 'win' ? 'Victoria' : 'Derrota') + ' contra ' + fight.name + '.');
        delete state.questIdleRetryAt;
        state.pendingFight = null; state.message = 'Combate registrado. Esperando disponibilidad.'; save();
      } else if (Date.now() - state.pendingFight.at > 15000) { discardPendingFight('El informe no llegó a tiempo.'); return; }
      else return;
    }
    if (state.pendingPve) {
      const p=state.pendingPve, expected=p.mode==='expedition'?'0':'1';
      if (mod==='reports' && sub==='showCombatReport' && params.get('t')===expected) {
        const attacker=(document.querySelector('#attackerAvatar1')?.innerText || document.querySelector('#attackerAvatar1')?.textContent || '').trim();
        const winner=[...document.querySelectorAll('#content div')].map(x=>x.textContent.trim()).find(x=>/^Ganador:\s*[^\n]+$/.test(x));
        const winnerName=winner?.replace(/^Ganador:\s*/i,'').trim() || '';
        const defenderNode=document.querySelector('#defenderAvatar11');
        const defender=(defenderNode?.innerText || defenderNode?.textContent || '').split('\n').map(x=>x.trim()).find(Boolean) || '';
        const normal=value=>String(value || '').normalize('NFKC').trim().toLocaleLowerCase('es');
        const attackerOK=normal(attacker)===normal(accountName);
        const defenders=[defender,...[...document.querySelectorAll('[id^="defenderAvatar"]')].map(node=>(node.innerText || node.textContent || '').split('\n').map(x=>x.trim()).find(Boolean) || '')].filter(Boolean);
        const enemyWon=defender && winnerName && normal(winnerName)!==normal(accountName) && defenders.some(name=>normal(name)===normal(winnerName));
        const result=attackerOK && winnerName && normal(winnerName)===normal(accountName) ? 'win' : attackerOK && enemyWon ? 'loss' : null;
        // El informe puede aparecer antes de que el juego termine de rellenar sus participantes.
        if (!result && Date.now()-p.at<15000) return;
        const confirmed=!!result;
        if (p.mode==='dungeon') recordDungeonOutcome(p,result,defender,params.get('reportId'));
        if (p.mode==='dungeon' && !confirmed) { state.dungeonCombatUnknown={dungeonId:p.dungeonId,at:p.at,reason:'Informe no concluyente'}; if (state.dungeonLosses) state.dungeonLosses.uncertain=true; }
        const gold=confirmed ? reportGold(document.querySelector('#content')?.innerText) : null;
        const cfgRef = typeof BUILD_CONFIG !== 'undefined' ? BUILD_CONFIG : null;
        const pveTarget = p.mode === 'expedition' ? [cfgRef?.expedition?.area?.name, cfgRef?.expedition?.enemy?.name].filter(Boolean).join(' · ') : [cfgRef?.dungeon?.name, defender].filter(Boolean).join(' · ');
        state.statsEvents.push({kind:'pve',mode:p.mode,target:pveTarget.slice(0,80),at:Date.now(),confirmed,result,gold});
        log((p.mode==='expedition'?'Expedición':'Mazmorra')+': '+(result==='win'?'victoria':result==='loss'?'derrota':'resultado desconocido')+'.',confirmed?'success':'warn');
        delete state.questIdleRetryAt;
        state.pendingPve=null; state.pendingLoot=null; save(); return;
      }
      if (Date.now()-p.at<30000) return;
      if (p.mode==='dungeon') { state.dungeonCombatUnknown={dungeonId:p.dungeonId,at:p.at,reason:'Informe no recibido a tiempo'}; if (state.dungeonLosses) state.dungeonLosses.uncertain=true; }
      log('Resultado de '+(p.mode==='expedition'?'expedición':'mazmorra')+' desconocido.','warn'); state.pendingPve=null; save(); return;
    }
    if (state.foodSaleTx && !state.goldTx && !state.foodBuyTx && !state.auctionTx && !state.smeltTx && !state.pendingPackageFood && safeFoodSaleTick()) return;
    if (state.foodBuyTx && foodMarketTick()) return;
    if (state.npcFoodTx && npcFoodTick()) return;
    if (goldTick(true)) return;
    // Terminar la comprobación de una puja enviada antes de cambiar de página.
    if (state.auctionTx && auctionTick(true)) return;
    if (state.packageCollectTrip) { if (packageFoodTick()) return; }
    if (healthPercent > 40 && (state.pendingHeal || state.packageFoodTrip || state.pendingPackageFood)) {
      const p=state.pendingHeal;
      const selected=[...document.querySelectorAll('#inventory_nav a')].findIndex(a=>a.classList.contains('current'));
      const item=p && inventoryItemByHash(p.hash);
      const confirmed=p && validItemHash(p.hash) && mod==='overview' && !!document.querySelector('#inv') && Number.isInteger(p.bagIndex) && selected===p.bagIndex && !item && current>p.before;
      if (p && !confirmed && mod==='overview' && !!item && Date.now()-(p.at||0)<3500) return;
      if (confirmed) log('Curación confirmada: '+p.name+'.','success');
      else if (p) log('Vida recuperada; resultado de la curación anterior desconocido.', current > p.before ? 'info' : 'warn');
      if (state.pendingPackageFood) log('Búsqueda de alimento interrumpida: vida suficiente; traslado anterior sin confirmar.','warn');
      state.pendingHeal=null; rememberUnknownPackageFood(); state.packageFoodTrip=false; state.healSkipUntil=0;
      state.message='Vida suficiente; continuando con la cola.'; log(state.message); save();
    }
    if (BUILD_CONFIG.modules.foodMarket && state.foodBuyNeeded && healthPercent<=40 && foodMarketTick()) return;
    if (BUILD_CONFIG.modules.healing && state.npcFoodNeeded && healthPercent<=40 && npcFoodTick()) return;
    if (state.packageFoodTrip && mod === 'packages') return packageFoodTick();
    if (state.pendingHeal || state.packageFoodTrip || state.pendingPackageFood || (BUILD_CONFIG.modules.healing && healthPercent <= 40 && Date.now() >= (state.healSkipUntil || 0))) return healTick(current, maximum);
    if (state.smeltTx && safeSmeltingTick()) return;
    // Espera remota: la recepción de órdenes y latidos sigue en el panel;
    // las operaciones pendientes se atienden antes de llegar aquí.
    if (remoteStandby) {
      updateMessage('En espera de órdenes del gestor.');
      return;
    }
    if (state.pending && mod !== 'quests' && (!Number.isFinite(state.pending.at) || Date.now() - state.pending.at >= 15000)) { state.pending = null; save(); }
    if (mod === 'quests' && BUILD_CONFIG.modules.missions && (state.pending || Date.now() - (state.lastQuestVisit || 0) >= 30000)) {
      questTick();
      if (!state.running || state.pending) return;
      state.lastQuestVisit = Date.now(); save();
    }
    if (BUILD_CONFIG.modules.smelting && BUILD_CONFIG.smeltFirst && !state.smeltTx && Date.now()>=(state.smeltNextAt||0) && safeSmeltingTick()) return;
    if (BUILD_CONFIG.modules.foodSale && !state.foodSaleTx && !state.goldTx && !state.foodBuyTx && !state.auctionTx && !state.smeltTx && !state.repairTx && !state.pending && !state.pendingHeal && !state.pendingPackageFood && !state.packageCollectTrip && Date.now()>=(state.foodSaleNextAt||0) && safeFoodSaleTick()) return;
    const hasCooldownFn = typeof cooldownSeconds === 'function';
    const readPointsNow = sel => { const raw = (document.querySelector(sel)?.textContent || '').trim(); const m = /^(\d+)(?:\s*\/\s*\d+)?$/.exec(raw); return m ? Number(m[1]) : null; };
    const expReadyNow = BUILD_CONFIG.modules.expedition && Date.now() >= (state.expeditionRouteRetryAt || 0) && hasCooldownFn && cooldownSeconds(document.querySelector('#cooldown_bar_expedition')?.textContent) === 0 && (readPointsNow('#expeditionpoints_value') || 0) > 0;
    const dungReadyNow = BUILD_CONFIG.modules.dungeon && !state.dungeonCombatUnknown && Date.now() >= (state.dungeonRouteRetryAt || 0) && hasCooldownFn && cooldownSeconds(document.querySelector('#cooldown_bar_dungeon')?.textContent) === 0 && (readPointsNow('#dungeonpoints_value') || 0) > 0;
    const arenaReadyNow = BUILD_CONFIG.modules.arenaCircus && BUILD_CONFIG.pvp?.arena !== false && hasCooldownFn && cooldownSeconds(document.querySelector('#cooldown_bar_arena')?.textContent) === 0;
    const turmaReadyNow = BUILD_CONFIG.modules.arenaCircus && BUILD_CONFIG.pvp?.turma !== false && turmaReadyByLevel && state.turmaParticipation?.status !== 'pasivo' && Date.now() >= (state.turmaSkipUntil || 0) && hasCooldownFn && cooldownSeconds(document.querySelector('#cooldown_bar_ct')?.textContent) === 0;
    const combatReadyNow = expReadyNow || dungReadyNow || arenaReadyNow || turmaReadyNow;
    const auctionSnipeNow = BUILD_CONFIG.modules.auction && typeof auctionWatchUrgency === 'function' && auctionWatchUrgency() === 'snipe' && typeof auctionDue === 'function' && auctionDue();
    if (auctionSnipeNow && auctionTick(false)) return;
    if ((!combatReadyNow || mod === 'forge') && BUILD_CONFIG.modules.repair && safeRepairTick()) return;
    if ((!combatReadyNow || state.forgeLoopTx || state.experimentalForgeTx?.stage === 'collect' || (mod === 'forge' && sub === 'forge')) && BUILD_CONFIG.modules.forge && (state.forgeLoopTx || state.experimentalForgeTx?.stage === 'collect' || Date.now() >= (state.forgeNextAt || 0)) && typeof safeForgeModuleTick === 'function' && safeForgeModuleTick()) return;
    if ((state.storeMaterialsTx && !state.storeMaterialsTx.blocked) && typeof safeStoreMaterialsTick === 'function' && safeStoreMaterialsTick()) return;
    if ((state.guildTransferTx || state.mainStoreInvPending || ((!combatReadyNow || mod === 'guildStorage') && BUILD_CONFIG.modules.guildStorage && Date.now() >= (state.guildStorageNextAt || 0))) && typeof safeGuildStorageTick === 'function' && safeGuildStorageTick()) return;
    if ((!combatReadyNow || mod === 'guildMarket') && BUILD_CONFIG.modules.guildGold && BUILD_CONFIG.modules.foodMarket && !state.goldTx && !state.goldPreviousReview) {
      const balance=goldBalance();
      if (Number.isSafeInteger(balance) && balance<=200000 && state.goldSupportSweepDone) {state.goldSupportSweepDone=false;save();}
      if (Number.isSafeInteger(balance) && balance>200000 && !state.goldSupportSweepDone && !state.foodSupportNeeded) {state.foodSupportNeeded=true;state.foodSupportCount=0;save();}
      if (state.foodSupportNeeded && Date.now()>=(state.foodBuyRetryAt||0) && foodMarketTick()) return;
    }
    // Una búsqueda de apoyo aplazada no debe bloquear el ciclo de oro; una
    // compra incierta sigue protegida por foodBuyTx dentro de goldTick.
    const goldCanRun=BUILD_CONFIG.modules.guildGold && (!BUILD_CONFIG.modules.foodMarket || !state.foodSupportNeeded || Date.now()<(state.foodBuyRetryAt||0));
    if (goldCanRun) {
      if (combatReadyNow && mod!=='guildMarket' && Date.now()>=(state.goldCheckAt||0) && !state.goldWaitingSince) {state.goldWaitingSince=Date.now();save();}
      const goldTurn=!combatReadyNow || mod==='guildMarket' || (state.goldWaitingSince && Date.now()-state.goldWaitingSince>=120000);
      if (goldTurn) {if(state.goldWaitingSince){delete state.goldWaitingSince;save();}if(goldTick())return;}
    } else if (state.goldWaitingSince) {delete state.goldWaitingSince;save();}
    const canAutoCollectPackages = BUILD_CONFIG.remoteControl === true || Date.now() >= (state.noGcaPackagesUntil || 0);
    if ((!combatReadyNow || mod === 'packages') && canAutoCollectPackages && BUILD_CONFIG.modules.healing && healthPercent>40 && !state.goldTx && !state.smeltTx && !state.repairTx && !state.auctionTx && Date.now()>=(state.packageCollectAt||0)) {
      state.packageCollectTrip=true; state.packageCollectAt=Date.now()+300000; delete state.packageScan; delete state.packageWaitAt; save();
      if (packageFoodTick()) return;
    }
    // Un combate continuamente listo no debe dejar fundición esperando para siempre.
    if (BUILD_CONFIG.modules.smelting && !state.smeltTx && Date.now()>=(state.smeltNextAt||0)) {
      if (combatReadyNow && !state.smeltWaitingSince) {state.smeltWaitingSince=Date.now();save();}
      const smeltTurn=!combatReadyNow || mod==='forge' || Date.now()-(state.smeltWaitingSince||Date.now())>=120000;
      if (smeltTurn && safeSmeltingTick()) {delete state.smeltWaitingSince;save();return;}
    } else if (!BUILD_CONFIG.modules.smelting && state.smeltWaitingSince) {delete state.smeltWaitingSince;save();}
    if ((!combatReadyNow || mod === 'auction') && BUILD_CONFIG.modules.auction && auctionTick(true)) return;
    if ((state.trainingTx || state.bot24hScrollTx?.purpose === 'training' || ((BUILD_CONFIG.training?.trainFirst === true || !combatReadyNow) && BUILD_CONFIG.modules.training && Date.now() >= (state.trainingNextAt || 0) && Date.now() >= (state.trainingRetryAt || 0))) && !state.repairTx && !state.goldTx && !state.foodBuyTx && !state.npcFoodTx && (!state.smeltTx || state.smeltTx.blocked) && !state.auctionTx && !state.autoSellTx && typeof safeTrainingTick === 'function' && safeTrainingTick()) return;
    if ((state.autoSellTx || (!combatReadyNow && BUILD_CONFIG.modules?.autoSell === true && Date.now() >= (state.autoSellNextAt || 0) && Date.now() >= (state.autoSellRetryAt || 0))) && !state.repairTx && !state.goldTx && !state.foodBuyTx && !state.npcFoodTx && (!state.smeltTx || state.smeltTx.blocked) && !state.auctionTx && !state.trainingTx && !state.bot24hScrollTx && typeof safeAutoSellTick === 'function' && safeAutoSellTick()) return;
    if (BUILD_CONFIG.modules.healing && healthPercent<=40) {
      if (BUILD_CONFIG.modules.auction && auctionDue() && auctionTick(false)) return;
      if (BUILD_CONFIG.modules.missions && mod!=='quests' && Date.now()>=Math.max(state.questRetryAt||0, state.questIdleRetryAt||0) && Date.now()-(state.lastQuestVisit||0)>=30000 && navigation(document.querySelector('#mainmenu a[href*="mod=quests"]'),'Revisando misiones mientras recupero vida.')) return;
      if (state.message!=='Vida baja; esperando curación antes de combatir.') {state.message='Vida baja; esperando curación antes de combatir.';log(state.message,'warn');save();}
      return;
    }
    if (!state.templePraying && healthPercent>40 && Date.now()>=(state.templeProbeAt||0)) {
      const allDashes=['#cooldown_bar_arena','#cooldown_bar_ct','#cooldown_bar_expedition','#cooldown_bar_dungeon'].every(s=>{const el=document.querySelector(s);return !!el && (el.textContent||'').trim()==='-';});
      if (allDashes) {
        state.templeDashSince ||= Date.now();
        if (Date.now()-state.templeDashSince>=5000) {
          state.templePraying=true; state.templeProbeAt=Date.now()+120000; delete state.templeDashSince; save();
        }
      } else if (state.templeDashSince) { delete state.templeDashSince; save(); }
    }
    const readPoints=sel=>{ const raw=(document.querySelector(sel)?.textContent||'').trim(); const m=/^(\d+)\s*\//.exec(raw); return m?Number(m[1]):null; };
    const expPtsNow=BUILD_CONFIG.modules.expedition ? readPoints('#expeditionpoints_value') : 0;
    const dungPtsNow=BUILD_CONFIG.modules.dungeon ? readPoints('#dungeonpoints_value') : 0;
    const pveConfigured=BUILD_CONFIG.modules.expedition || BUILD_CONFIG.modules.dungeon;
    const pveExhausted=pveConfigured && (!BUILD_CONFIG.modules.expedition || expPtsNow===0) && (!BUILD_CONFIG.modules.dungeon || dungPtsNow===0);
    if (!pveExhausted && state.smeltDoneForEmptyPve) { delete state.smeltDoneForEmptyPve; save(); }
    if (state.templePraying && (state.templePrayReason==='pvePoints' || state.templePrayReason==='remote')) {
      if (BUILD_CONFIG.modules.auction && auctionDue() && auctionTick(false)) return;
      const timerDone=Date.now()>=(state.templePrayUntil||0);
      const ptsBack=state.templePrayReason==='pvePoints' && !pveExhausted;
      if (!timerDone && !ptsBack) {
        updateMessage('Rezando en el Inframundo esperando recuperación (~1 h) · subastas activas.');
        return;
      }
      if (typeof templeEndPrayerTick==='function' && templeEndPrayerTick()) return;
    } else if (state.templePraying && typeof templeEndPrayerTick==='function' && templeEndPrayerTick()) {
      return;
    }
    if (BUILD_CONFIG.modules.missions && mod !== 'quests' && !state.pending && !state.pveEntryAt && !state.pendingFight && !state.pendingPve && Date.now() >= Math.max(state.questRetryAt || 0, state.questIdleRetryAt || 0) && Date.now() - (state.lastQuestVisit || 0) >= (combatReadyNow ? 180000 : 60000)) {
      if (navigation(document.querySelector('#mainmenu a[href*="mod=quests"]'), 'Revisando misiones del Panteón.')) return;
    }
    if (BUILD_CONFIG.modules.arenaCircus && BUILD_CONFIG.pvp?.turma!==false && checkTurmaParticipation()) return;
    if (pveTick()) return;
    if (pveExhausted && BUILD_CONFIG.modules.smelting && !state.smeltDoneForEmptyPve && !state.smeltTx) {
      state.smeltNextAt=0; state.smeltDoneForEmptyPve=true; save();
      if (safeSmeltingTick()) return;
    }
    if (BUILD_CONFIG.modules.missions && !BUILD_CONFIG.modules.arenaCircus && mod !== 'quests' && Date.now() >= Math.max(state.questRetryAt || 0, state.questIdleRetryAt || 0) && Date.now() - (state.lastQuestVisit || 0) >= 60000) {
      if (navigation(document.querySelector('#mainmenu a[href*="mod=quests"]'), 'Revisando misiones del Panteón.')) return;
    }
    if (BUILD_CONFIG.modules.auction && !BUILD_CONFIG.modules.arenaCircus && auctionDue() && auctionTick(false)) return;
    if (!BUILD_CONFIG.modules.arenaCircus) { updateMessage('Esperando disponibilidad de los módulos elegidos.'); return; }
    const identity = JSON.parse(sessionStorage.getItem(ID) || '{}');
    if (Date.now() - identity.at > 12 * 60 * 1000 && mod !== 'overview') {
      navigation(document.querySelector('#mainmenu a[href*="mod=overview"]'), 'Verificando personaje.'); return;
    }
    const ctRemaining = cooldownSeconds(document.querySelector('#cooldown_bar_ct')?.textContent);
    const arenaRemaining = cooldownSeconds(document.querySelector('#cooldown_bar_arena')?.textContent);
    const arenaReady = BUILD_CONFIG.pvp?.arena!==false && arenaRemaining === 0;
    const ctReady = BUILD_CONFIG.pvp?.turma!==false && turmaReadyByLevel && ctRemaining === 0 && state.turmaParticipation?.status !== 'pasivo' && Date.now() >= (state.turmaSkipUntil || 0);
    const type = arenaReady && (!ctReady || state.lastFightMode !== 'arena-provinciarum') ? '2' : '3';
    const mode = type === '2' ? 'arena-provinciarum' : 'turma-provinciarum';
    const bar = type === '2' ? '#cooldown_bar_arena' : '#cooldown_bar_ct';
    const remaining = type === '2' ? arenaRemaining : ctRemaining;
    if (BUILD_CONFIG.modules.missions && !arenaReady && !ctReady && (remaining === null || remaining > 12) && Date.now() >= Math.max(state.questRetryAt || 0, state.questIdleRetryAt || 0) && Date.now() - (state.lastQuestVisit || 0) >= 60000) {
      const quest = document.querySelector('#mainmenu a[href*="mod=quests"]');
      if (navigation(quest, 'Revisando misiones del Panteón.')) return;
    }
    if (BUILD_CONFIG.modules.auction && !arenaReady && !ctReady && auctionDue() && auctionTick(false)) return;
    if (!arenaReady && !ctReady && (state.turmaParticipation?.status === 'pasivo' || Date.now() < (state.turmaSkipUntil || 0))) { updateMessage('Turma aplazado; esperando otras tareas.'); return; }
    if (!arenaReady && !ctReady) {
      const waits=[BUILD_CONFIG.pvp?.arena!==false ? arenaRemaining : null,BUILD_CONFIG.pvp?.turma!==false ? ctRemaining : null].filter(Number.isFinite);
      updateMessage(waits.length ? 'Esperando disponibilidad: '+Math.min(...waits)+' s.' : 'Esperando tiempos de combate verificables.'); return;
    }
    if (mod !== 'arena' || sub !== 'serverArena' || params.get('aType') !== type) {
      if (!navigateProvinciarum(type)) updateMessage('No se pudo verificar la ruta a Provinciarum; volveré a comprobarla.');
      return;
    }
    const cooldown = document.querySelector(bar);
    if (remaining !== 0) {
      updateMessage('Esperando disponibilidad: ' + (cooldown?.textContent.trim() || 'tiempo desconocido')); return;
    }
    captureRivals();
    const table = [...document.querySelectorAll('#content table')].find(t => /Nombre\s+Nivel/.test(t.innerText));
    const level = Number((document.querySelector('#header_values_level')?.textContent || '').replace(/\D/g,''));
    if (!table || !level) {
      if (type === '3') { turmaListMiss(bar); return; }
      state.message='Lista de rivales no disponible; volveré a comprobarla.';
      if (Date.now()-(state.lastListWarningAt || 0)>=60000) { state.lastListWarningAt=Date.now(); log(state.message,'warn'); }
      save(); return;
    }
    rivalIndex.sync(state.records);
    function findServerArenaSearchButton() {
      return [...document.querySelectorAll('#content input[type="submit"], #content button[type="submit"], #content button')].find(btn => {
        if (!visible(btn) || btn.disabled || btn.classList?.contains('attack')) return false;
        const label = (btn.value || btn.textContent || '').trim();
        if (!/buscar\s+adversarios|search\s+opponents|nuevos\s+adversarios/i.test(label)) return false;
        if (/rub[ií]|diamant|premium/i.test(btn.outerHTML + ' ' + label)) return false;
        return true;
      }) || null;
    }
    function protectedPvpName(name) {
      const fallback = host === 's65-es.gladiatus.gameforge.com' ? ['Zeus', 'PrimusFlavius'] : [];
      const names = Array.isArray(state.sharedBlacklist?.protectedNames) ? state.sharedBlacklist.protectedNames : fallback;
      const norm = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase('es');
      const candidate = norm(name);
      return names.some(value => {
        const protectedName = norm(value);
        return protectedName && (candidate === protectedName || candidate.startsWith(protectedName + '[') || candidate.startsWith(protectedName + ' [') || candidate.startsWith(protectedName + '\n'));
      });
    }
    const candidates = [...table.rows].slice(1).map(row => {
      const cells=[...row.cells], name=cells[0]?.innerText.trim(), rivalLevel=Number(cells[1]?.innerText.trim()), server=cells[2]?.innerText.trim(), button=row.querySelector('.attack');
      const {wins,losses,damage,experience}=rivalIndex.combat({name,server,mode,level});
      return {name,rivalLevel,server,button,wins,losses,damage,experience};
    }).filter(r => realm && r.name && !protectedPvpName(r.name) && r.server && Number.isInteger(r.rivalLevel) && visible(r.button) && new RegExp('^startProvinciarumFight\\(this,\\s*' + type + ',\\s*\\d+,\\s*\\d+,\\s*[\'"]' + realm + '[\'"]\\);?$').test(r.button.getAttribute('onclick') || '') && !/(rub[ií]|diamant|premium)/i.test(r.button.outerHTML));
    let target = null;
    if (BUILD_CONFIG.pvp?.blacklistOnly === true) {
      const rawTargets = Array.isArray(state.sharedBlacklist?.targets) ? state.sharedBlacklist.targets : [];
      const blNames = rawTargets.map(n => String(n || '').trim().toLocaleLowerCase()).filter(Boolean);
      if (!blNames.length) {
        updateMessage('Lista negra vacía; esperando objetivos desde el gestor.');
        return;
      }
      const blMatches = candidates
        .map(c => ({ c, idx: blNames.indexOf(c.name.trim().toLocaleLowerCase()) }))
        .filter(x => x.idx >= 0)
        .sort((a, b) => a.idx - b.idx);
      if (blMatches.length) {
        target = blMatches[0].c;
        state.blacklistSearches = 0;
        delete state.blacklistCooldownUntil;
      } else {
        const now = Date.now();
        if (now < (state.blacklistCooldownUntil || 0)) {
          updateMessage('Esperando siguiente búsqueda de lista negra.');
          return;
        }
        if (now - (state.blacklistSearchAt || 0) < 2500) return;
        const maxSearches = Number.isInteger(state.sharedBlacklist?.maxSearches) && state.sharedBlacklist.maxSearches > 0 ? state.sharedBlacklist.maxSearches : 10;
        const goldReserve = Number.isSafeInteger(state.sharedBlacklist?.goldReserve) && state.sharedBlacklist.goldReserve >= 0 ? state.sharedBlacklist.goldReserve : 5000;
        const currentGold = typeof goldBalance === 'function' ? goldBalance() : null;
        if (Number.isSafeInteger(currentGold) && currentGold < goldReserve) {
          state.blacklistCooldownUntil = now + 60000;
          state.message = 'Oro insuficiente para buscar adversarios de lista negra (reserva ' + goldReserve + ').';
          log(state.message, 'warn'); save(); return;
        }
        if ((state.blacklistSearches || 0) >= maxSearches) {
          state.blacklistCooldownUntil = now + 60000;
          state.blacklistSearches = 0;
          state.message = 'Lista negra: límite de ' + maxSearches + ' búsquedas alcanzado; reintento en 1 min.';
          log(state.message, 'warn'); save(); return;
        }
        const searchBtn = findServerArenaSearchButton();
        if (!searchBtn) {
          state.blacklistCooldownUntil = now + 60000;
          updateMessage('Botón de buscar adversarios no disponible; reintentaré en 1 min.');
          save(); return;
        }
        state.blacklistSearches = (state.blacklistSearches || 0) + 1;
        state.blacklistSearchAt = now;
        state.message = 'Lista negra: buscando adversario (' + state.blacklistSearches + '/' + maxSearches + ').';
        log(state.message, 'action'); save();
        searchBtn.click();
        return;
      }
    } else {
      candidates.sort((a,b) => (a.losses>0)-(b.losses>0) || (b.wins>0)-(a.wins>0) || (a.experience === null)-(b.experience === null) || (b.experience ?? 0)-(a.experience ?? 0) || (a.damage === null)-(b.damage === null) || (a.damage ?? 0)-(b.damage ?? 0) || a.rivalLevel-b.rivalLevel);
      target=candidates[0];
    }
    if (!target) {
      if (type === '3') { turmaListMiss(bar); return; }
      if (Date.now() - (state.emptyListReloadAt || 0) > 60000) { if (navigation(document.querySelector(bar + ' a'), 'Actualizando lista de adversarios.')) { state.emptyListReloadAt=Date.now(); save(); } return; }
      updateMessage('Sin adversarios reconocidos; volveré a revisar la lista.'); return;
    }
    if (Date.now() < (state.fightRetryAt || 0)) { updateMessage('Esperando para volver a combatir tras un aviso sin confirmar.'); return; }
    state.emptyListReloadAt=0;
    if (type === '3') { delete state.turmaListRetry; delete state.turmaSkipUntil; }
    state.pendingFight={name:target.name,server:target.server,rivalLevel:target.rivalLevel,level,mode,blacklist:BUILD_CONFIG.pvp?.blacklistOnly===true,healthBefore:current,xpBefore:xpReading(),at:Date.now()};
    state.lastFightMode=mode;
    state.lastAction='pvp'; delete state.pvpWaitSince;
    state.message='Iniciando combate contra '+target.name+'.'; log(state.message, 'action'); save(); target.button.click();
  }

