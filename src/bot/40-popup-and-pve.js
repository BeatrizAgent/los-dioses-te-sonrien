  const noticeAttempts=new WeakMap();
  function dismissCostumeNotice(dialog) {
    if (dialog?.id!=='blackoutDialognotification') return false;
    const header=String(dialog.querySelector('#header_notification')?.textContent || '').normalize('NFKC').trim();
    const body=String(dialog.querySelector('#dialogTxtnotification')?.textContent || '').normalize('NFKC').replace(/\s+/g,' ').trim();
    const costume=/^Has encontrado parte de un disfraz:\s*.+?\s*¿Ver disfraces\?$/i.test(body);
    const chest=/^Tras una gloriosa batalla, los dioses te bendicen con su voluntad y te conceden un Baúl de la providencia divina\. Es posible conseguir un baúl cada día en las arenas\. ¿Ir a la cámara del tesoro\?$/i.test(body);
    if (!/^¡?Enhorabuena!?$/i.test(header) || (!costume && !chest) || /captcha|turnstile|verificaci[oó]n|rub[ií]|diamant|premium|comprar|pagar|coste|precio|gastar/i.test(body)) return false;
    const button=dialog.querySelector('#linkcancelnotification');
    if (!visible(button) || button.disabled || button.form || button.tagName!=='INPUT' || button.type!=='submit' || button.value!=='No' || !/^\s*blackoutDialog\(\s*false\s*\)\s*;?\s*$/.test(button.getAttribute('onclick') || '')) return false;
    const previous=noticeAttempts.get(dialog);
    if (previous) { if (Date.now()-previous<15000) return true; return recoverPopup('aviso persistente'); }
    noticeAttempts.set(dialog,Date.now());state.message=chest?'Baúl de arena recibido; cerrando aviso y continuando.':'Disfraz encontrado; cerrando aviso y continuando.';log(state.message);save();button.click();return true;
  }
  function dismissCompletionNotice(dialog) {
    if (!['blackoutDialognotification','blackoutDialog','blackoutDialogLoginBonus'].includes(dialog?.id)) return false;
    const text=String(dialog.textContent || '').normalize('NFKC');
    if (/captcha|turnstile|verificaci[oó]n|verificar|rub[ií]|diamant|premium|comprar|pagar|coste|precio|gastar/i.test(text)) return false;
    const header=String(dialog.querySelector('#header_notification, #header_, .blackoutDialog_header')?.textContent || '').normalize('NFKC').replace(/\s+/g,' ').trim();
    if (!/^(?:objetivo\s+(?:alcanzado|completado)|(?:nuevo\s+)?logro(?:\s+(?:alcanzado|conseguido|desbloqueado))?|(?:nuevo\s+)?t[ií]tulo(?:\s+(?:conseguido|desbloqueado))?|(?:nuevo\s+)?(?:ba[uú]l|cofre)(?:\s+(?:conseguido|recibido|desbloqueado|abierto))?)\s*[!¡.:]*$/i.test(header)) return false;
    const buttons=[...(dialog.querySelectorAll?.('.blackoutDialog_buttons input, .blackoutDialog_buttons button') || [])];
    const candidates=buttons.filter(b=>visible(b) && !b.disabled && !b.form && /^(?:aceptar|cerrar|continuar|ok)$/i.test(String(b.value || b.textContent || '').trim()) && /^(?:INPUT|BUTTON)$/.test(b.tagName || '') && !/rub[ií]|diamant|premium|comprar|pagar|gastar/i.test(b.outerHTML || ''));
    if (candidates.length!==1) return false;
    const button=candidates[0],handler=button.getAttribute('onclick') || '';
    if (handler && !/^\s*blackoutDialog(?:notification)?\(\s*false\s*\)\s*;?\s*$/.test(handler)) return false;
    const previous=noticeAttempts.get(dialog);
    if (previous) { if (Date.now()-previous<15000) return true; return recoverPopup('aviso persistente'); }
    noticeAttempts.set(dialog,Date.now());state.message='Cerrando aviso: '+header+'.';log(state.message);save();button.click();return true;
  }
  function dismissInformationalNotice(dialog) {
    const text=String(dialog?.textContent || '').normalize('NFKC');
    if (!/\b(?:logro|logros|t[ií]tulo|t[ií]tulos|nivel)\b/i.test(text) || /captcha|turnstile|verificaci[oó]n|rub[ií]|diamant|premium|comprar|pagar|coste|precio/i.test(text)) return false;
    const button=dialog.querySelector('#breakDiv, #linknotification');
    const handler=button?.getAttribute('onclick') || '';
    const levelHeader=dialog.querySelector('#header_notification')?.textContent?.trim() || '';
    const levelBody=dialog.querySelector('#dialogTxtnotification')?.textContent || '';
    // El juego asigna el manejador de este botón por JavaScript, sin atributo onclick.
    const levelNotice=dialog.id==='blackoutDialognotification' && /^Nivel\s+\d+$/i.test(levelHeader) && /has subido al nivel\s+\d+/i.test(levelBody) && button?.id==='linknotification' && button.tagName==='INPUT' && button.type==='submit' && button.value==='Aceptar' && !handler;
    const closeHandler=/^\s*blackoutDialog(?:notification)?\(\s*false\s*\)\s*;?\s*$/.test(handler);
    if (!visible(button) || button.disabled || button.form || !/^(?:BUTTON|INPUT|DIV|SPAN)$/.test(button.tagName || '') || (!closeHandler && !levelNotice)) return false;
    const previous=noticeAttempts.get(dialog);
    if (previous) { if (Date.now()-previous<15000) return true; return recoverPopup('aviso persistente'); }
    noticeAttempts.set(dialog,Date.now());state.message='Cerrando aviso informativo del juego.';save();button.click();return true;
  }
  function recoverPopup(kind) {
    if (captcha()) { stop('CAPTCHA detectado. Intervención humana requerida.'); return true; }
    const reportId=params.get('reportId'), type=params.get('t');
    const safeReport=mod==='reports' && sub==='showCombatReport' && /^\d+$/.test(reportId || '') && ['0','1'].includes(type) && ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(params).every(k=>['mod','submod','reportId','t','sh'].includes(k));
    const key=kind+':' +(safeReport ? type+':'+reportId : 'overview');
    if (state.popupRecovery?.key===key && Date.now()-state.popupRecovery.at<60000) {
      if (!state.popupRecovery.waiting) {state.popupRecovery.waiting=true;state.message='Aviso persistente; volveré a comprobarlo sin repetir acciones.';log(state.message,'warn');save();}
      return true;
    }
    let target;
    if (safeReport) target=location.href;
    else {
      const link=document.querySelector('#mainmenu a[href*="mod=overview"]');
      try { const u=new URL(link?.getAttribute('href'),location.href); if (visible(link) && u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')==='overview' && !u.searchParams.has('doll') && ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).every(k=>['mod','sh'].includes(k))) target=u.href; } catch {}
    }
    if (!target) {
      if (Date.now()>=(state.popupRetryAt||0)) {state.popupRetryAt=Date.now()+60000;state.message='No hay una página segura para recuperar el aviso; volveré a comprobarlo.';log(state.message,'warn');save();}
      return true;
    }
    state.popupRecovery={key,at:Date.now()}; state.message='Recargando para recuperar aviso de '+kind+'; resultado anterior no confirmado.'; log(state.message,'warn'); save(); location.assign(target); return true;
  }
  function recoverUnexpectedPopup(dialog, kind) {
    const text=(dialog?.textContent || '').normalize('NFKC');
    if (captcha() || /captcha|turnstile|verificaci[oó]n|verificar.{0,30}(?:humano|identidad|cuenta)|security\s*check|human\s*verification/i.test(text)) {
      stop('Posible verificación detectada. Intervención humana requerida.'); return true;
    }
    if (dismissCostumeNotice(dialog) || dismissCompletionNotice(dialog) || dismissInformationalNotice(dialog)) return true;
    return recoverPopup(kind);
  }
  function lootTick() {
    const dialog=document.querySelector('#blackoutDialog.loot-modal');
    if (!visible(dialog)) return false;
    const reportId=params.get('reportId'), type=params.get('t');
    const buttons=[...dialog.querySelectorAll('button')];
    const button=buttons.find(b=>b.textContent.trim()==='Búsqueda exhaustiva');
    const handler=button?.getAttribute('onclick') || '';
    if (/rub[ií]|diamant|premium|reducir tiempo/i.test(dialog.textContent+' '+(button?.outerHTML || ''))) return recoverPopup('botín con coste no verificado');
    if (mod!=='reports' || sub!=='showCombatReport' || !['0','1'].includes(type) || !/^\d+$/.test(reportId || '') || !/Desvalijar a /i.test(dialog.querySelector('#header_')?.textContent || '')) return recoverUnexpectedPopup(dialog,'botín desconocido');
    if (!visible(button) || button.disabled) return recoverPopup('botín');
    const expected=new RegExp('^\\s*runAction\\(this,\\s*'+type+',\\s*'+reportId+',\\s*4,\\s*function\\s*\\(\\)\\s*\\{\\s*location\\.reload\\(\\)\\s*\\}\\)\\s*;?\\s*$');
    if (!expected.test(handler)) return recoverPopup('botín');
    if (state.pendingLoot?.reportId===reportId && state.pendingLoot?.type===type) { if (Date.now()-state.pendingLoot.at>=15000) return recoverPopup('botín'); state.message='Esperando confirmación de búsqueda exhaustiva.'; save(); return true; }
    state.pendingLoot={reportId,type,at:Date.now()}; state.message='Buscando botín de forma exhaustiva.'; log(state.message,'action'); save(); button.click(); return true;
  }
  function recordDungeonOutcome(p, result, rival, reportId) {
    const dungeonId=p.dungeonId, enemy=String(rival || '').normalize('NFKC').trim().toLocaleLowerCase('es');
    if (!dungeonId || !/^\d+$/.test(reportId || '') || !enemy || !['win','loss'].includes(result)) return;
    const prev=state.dungeonLosses;
    if (prev?.lastReport===reportId) return;
    if (result==='win') { if (prev?.dungeonId===dungeonId && prev.enemy===enemy) state.dungeonLosses=null; return; }
    const count=prev?.dungeonId===dungeonId && prev.enemy===enemy && !prev.uncertain ? prev.count+1 : 1;
    state.dungeonLosses={dungeonId,enemy,count,lastReport:reportId};
    const limit=Number.isInteger(BUILD_CONFIG.dungeon?.lossLimit) ? BUILD_CONFIG.dungeon.lossLimit : 3;
    if (count>=limit && state.dungeonUnresolvedReset?.dungeonId!==dungeonId) state.dungeonReset={dungeonId,phase:'needed'};
  }
  function pveStallTick(healthPercent) {
    if (Date.now()<(state.pveWatchRetryAt||0)) return false;
    let phase='preparación';
    try {
    const now=Date.now(), busy=state.pendingPve || state.pendingFight || state.pendingLoot || state.pending || state.goldTx || state.foodBuyTx || state.smeltTx || state.repairTx || state.pendingHeal || state.pendingPackageFood || state.packageFoodTrip || state.packageCollectTrip || state.dungeonReset || state.pveEntryAt;
    const watches=state.pveWatch && typeof state.pveWatch==='object' && !Array.isArray(state.pveWatch) ? state.pveWatch : (state.pveWatch={});
    let changed=false, stalled=null;
    for (const [mode,selector,bar] of [['expedition','#expeditionpoints_value','#cooldown_bar_expedition'],['dungeon','#dungeonpoints_value','#cooldown_bar_dungeon']]) {
      phase=mode;
      const text=(document.querySelector(selector)?.textContent || '').trim(), match=text.match(/^(\d+)(?:\s*\/\s*\d+)?$/), points=match ? Number(match[1]) : NaN;
      const cooldown=document.querySelector(bar), enabled=BUILD_CONFIG.modules[mode] && BUILD_CONFIG[mode];
      const eligible=enabled && !(mode==='expedition' && now<(state.expeditionRouteRetryAt||0)) && !(mode==='dungeon' && (state.dungeonCombatUnknown || now<(state.dungeonRouteRetryAt||0))) && Number.isSafeInteger(points) && points>0 && cooldownSeconds(cooldown?.textContent)===0 && visible(cooldown?.querySelector('a'));
      if (!eligible) {if(watches[mode]) {delete watches[mode];changed=true;} continue;}
      const previous=watches[mode] && typeof watches[mode]==='object' && !Array.isArray(watches[mode]) ? watches[mode] : null;
      if (busy || healthPercent<=40) {if(previous && !previous.pausedAt){previous.pausedAt=now;changed=true;}continue;}
      if (previous?.pausedAt) {previous.since+=Math.max(0,now-previous.pausedAt);delete previous.pausedAt;changed=true;}
      if (!previous || !Number.isFinite(previous.since) || points<previous.points) {watches[mode]={points,since:now};changed=true;continue;}
      if (now-previous.since>=120000 && now-(state.pveStallRecoveryAt||0)>=120000) stalled=stalled||mode;
    }
    phase='guardar'; if(changed)save();
    if (!stalled || captcha() || !verified()) return false;
    phase='recuperación'; const link=document.querySelector('#mainmenu a[href*="mod=overview"]'); let url;
    try {url=new URL(link?.getAttribute('href'),location.href);} catch {return false;}
    if(!visible(link) || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='overview' || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(url.searchParams).some(k=>!['mod','sh'].includes(k))) return false;
    if(!navigation(link,'Recuperando '+(stalled==='expedition'?'expedición':'mazmorra')+' sin avance; vuelvo a comprobar el juego.')) return false;
    state.pveStallRecoveryAt=now;state.pveWatch={};state.pveTarget=null;delete state.pveRouteGuard;log('PvE sin avance durante dos minutos: reinicio seguro de navegación.','warn');save();return true;
    } catch (error) {
      const kind=/^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
      state.pveWatchRetryAt=Date.now()+300000;
      state.message='Vigilancia PvE aplazada ('+kind+', '+phase+'); continúo las demás tareas.';
      try { log(state.message,'warn'); save(); } catch {}
      return false;
    }
  }
  function pveTick() {
    function deferDungeon(message,uncertain=false) {
      state.pveTarget=null;
      if (uncertain) state.dungeonCombatUnknown={dungeonId:BUILD_CONFIG.dungeon?.id,at:Date.now(),reason:message};
      else state.dungeonRouteRetryAt=Date.now()+300000;
      state.message='Mazmorra aplazada: '+message+' Las demás tareas continúan.';log(state.message,'warn');save();return false;
    }
    if (state.dungeonCombatUnknown && Date.now()-(state.dungeonCombatUnknown.at||0)>=60000) {
      if (state.dungeonReset?.phase==='submitted') { state.dungeonUnresolvedReset=state.dungeonReset; state.dungeonReset=null; }
      state.dungeonCombatUnknown=null; state.message='Resultado de mazmorra desconocido; continuaré automáticamente.'; log(state.message,'warn'); save();
    }
    const definitions={expedition:{mod:'location',bar:'#cooldown_bar_expedition',points:'#expeditionpoints_value',label:'expedición'},dungeon:{mod:'dungeon',bar:'#cooldown_bar_dungeon',points:'#dungeonpoints_value',label:'mazmorra'}};
    const choices=[];
    if (BUILD_CONFIG.modules.expedition && BUILD_CONFIG.expedition && Date.now()>=(state.expeditionRouteRetryAt||0)) choices.push('expedition');
    if (BUILD_CONFIG.modules.dungeon && BUILD_CONFIG.dungeon && !state.dungeonCombatUnknown && Date.now()>=(state.dungeonRouteRetryAt||0)) choices.push('dungeon');
    if (!choices.length) { if (state.pveTarget==='dungeon') { state.pveTarget=null; save(); } return false; }
    const ready=key=>{const d=definitions[key],bar=document.querySelector(d.bar),text=document.querySelector(d.points)?.textContent.trim() || '',match=text.match(/^(\d+)(?:\s*\/\s*\d+)?$/),points=match ? Number(match[1]) : NaN;return Number.isSafeInteger(points)&&points>0&&cooldownSeconds(bar?.textContent)===0&&visible(bar?.querySelector('a'));};
    let selected=choices.includes(state.pveTarget) ? state.pveTarget : null;
    if (state.dungeonReset && choices.includes('dungeon')) selected='dungeon';
    if (!selected || (!ready(selected) && !(selected==='dungeon' && state.dungeonReset))) {
      const arenaReady=BUILD_CONFIG.modules.arenaCircus && ((BUILD_CONFIG.pvp?.arena!==false && cooldownSeconds(document.querySelector('#cooldown_bar_arena')?.textContent)===0) || (BUILD_CONFIG.pvp?.turma!==false && state.turmaParticipation?.status!=='pasivo' && Date.now()>=(state.turmaSkipUntil||0) && cooldownSeconds(document.querySelector('#cooldown_bar_ct')?.textContent)===0));
      if (arenaReady && state.lastAction==='pve') {
        if (!state.pvpWaitSince) {state.pvpWaitSince=Date.now();save();}
        if (Date.now()-state.pvpWaitSince<12000) return false;
      } else if (state.pvpWaitSince) {delete state.pvpWaitSince;save();}
      if (Date.now()-(state.lastPveAt||0)<4000) return false;
      const options=choices.filter(ready);
      selected=options.find(x=>x!==state.lastPveMode) || options[0];
      if (!selected) return false;
      state.pveTarget=selected; save();
    }
    const d=definitions[selected],link=document.querySelector(d.bar+' a');
    const chosen=selected==='expedition' ? BUILD_CONFIG.expedition : BUILD_CONFIG.dungeon;
    const area=chosen?.area;
    const levelText=(document.querySelector('#header_values_level')?.textContent || '').trim();
    const realLevel=/^\d+$/.test(levelText) ? Number(levelText) : NaN;
    const required=selected==='dungeon' ? chosen?.entryLevel : area?.entryLevel;
    if (!area?.id || !area?.name || !Number.isInteger(area.entryLevel) || !Number.isInteger(required) || !Number.isSafeInteger(realLevel) || realLevel<1 || realLevel<area.entryLevel || realLevel<required) {
      state.pveTarget=null; state.lastPveAt=Date.now(); if (selected==='dungeon') state.dungeonRouteRetryAt=Date.now()+300000;
      state.message='PvE aplazado: nivel real ausente o insuficiente, o configuración incompleta.'; log(state.message,'warn'); save(); return false;
    }
    const links=[...document.querySelectorAll('#mainnav a, #mainmenu a')];
    const sameName=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
    const pveName=value=>sameName(value).replace(/\s*[-\u2010-\u2015]\s*/g,' ').replace(/^(?:el|la|los|las)\s+/,'');
    const templeName=value=>sameName(value).replace(/\s*[-\u2010-\u2015]\s*/g,' ');
    const areaMatches=value=>[area.name,...(Array.isArray(area.nameAliases)?area.nameAliases:[])].some(name=>sameName(value)===sameName(name)) || (area.id==='af-caravan' && sameName(value)==='caravana') || (area.id==='de-temple-cave' && templeName(value)==='la cueva templo');
    const areaLink=links.find(a=>areaMatches(a.textContent) && visible(a));
    let areaLoc=null;
    try { const u=new URL(areaLink?.getAttribute('href'),location.href); if (u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')==='location' && /^\d+$/.test(u.searchParams.get('loc')||'') && !u.searchParams.has('action')) areaLoc=u.searchParams.get('loc'); } catch {}
    const currentArea=links.some(a=>areaMatches(a.textContent) && visible(a));
    const inConfiguredArea=currentArea && areaLoc!==null && params.get('loc')===areaLoc;
    let dungeonLink=null,dungeonLoc=null;
    if (selected==='dungeon') {
      dungeonLink=links.find(a=>{
        if (!visible(a) || sameName(a.textContent)!=='mazmorra') return false;
        try { const u=new URL(a.getAttribute('href'),location.href); return u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')==='dungeon' && u.searchParams.get('loc')===areaLoc && !u.searchParams.has('action'); } catch { return false; }
      });
      if (dungeonLink) dungeonLoc=areaLoc;
      if (mod==='dungeon' && params.get('loc')!==areaLoc && [...document.querySelectorAll('#content input, #content button')].some(el=>visible(el) && (el.value || el.textContent || '').trim()==='Cancelar Mazmorra')) {
        state.pveTarget=null; state.dungeonRouteRetryAt=Date.now()+300000; delete state.pveRouteGuard; state.message='Mazmorra aplazada: hay una instancia activa en otra zona; no se ha cancelado.'; log(state.message,'warn'); save(); return false;
      }
    }
    if (!areaLink || areaLoc===null || (selected==='dungeon' && inConfiguredArea && (!dungeonLink || dungeonLoc===null))) {
      // El juego muestra zonas inaccesibles como SPAN.inactive, sin enlace.
      // No deducir si es por nivel, rezo o cualquier otra restricción.
      const unavailable=(!areaLink || areaLoc===null) && [...document.querySelectorAll('#submenu2 .menuitem.inactive')].some(item=>visible(item) && areaMatches(item.textContent));
      if (unavailable) {
        state.pveTarget=null;state.lastPveAt=Date.now();
        if (selected==='dungeon') state.dungeonRouteRetryAt=Date.now()+300000;
        else state.expeditionRouteRetryAt=Date.now()+300000;
        state.message='Zona '+area.name+' deshabilitada por el juego; '+(selected==='dungeon'?'mazmorra':'expedición')+' aplazada cinco minutos. Las demás tareas continúan.';log(state.message,'warn');save();return false;
      }
      // Tras visitar la ciudad, sus enlaces sustituyen el menú de zonas.
      // Volver al territorio solo mediante el enlace GET visible y conocido.
      if ((!areaLink || areaLoc===null) && visible(document.querySelector('#submenuhead1'))) {
        const country=[...document.querySelectorAll('#submenuhead1 a.submenuswitch')].find(a=>{
          if (!visible(a)) return false;
          try { const u=new URL(a.getAttribute('href'),location.href); return u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')==='map' && u.searchParams.get('submod')==='country' && ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).every(k=>['mod','submod','sh'].includes(k)); } catch { return false; }
        });
        if (country) { navigation(country,'Volviendo al territorio para encontrar la zona PvE.'); return true; }
      }
      // Si el menú de ciudad oculta las zonas, el enlace visible de expedición
      // puede devolvernos al territorio. Nunca iniciar un combate con este enlace.
      if ((!areaLink || areaLoc===null) && Date.now()>=(state.pveTerritoryRetryAt||0)) {
        const territory=document.querySelector('#cooldown_bar_expedition a');
        try {
          const u=new URL(territory?.getAttribute('href'),location.href);
          const safe=visible(territory) && u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')==='location' && /^\d+$/.test(u.searchParams.get('loc')||'') && ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).every(k=>['mod','loc','sh'].includes(k));
          if (safe && (mod!=='location' || params.get('loc')!==u.searchParams.get('loc')) && navigation(territory,'Volviendo al territorio para comprobar la zona PvE.')) {
            state.pveTerritoryRetryAt=Date.now()+120000;save();return true;
          }
        } catch {}
      }
      state.pveTarget=null; state.lastPveAt=Date.now();
      if (selected==='dungeon') state.dungeonRouteRetryAt=Date.now()+300000;
      else state.expeditionRouteRetryAt=Date.now()+300000;
      state.message='Ruta de '+(selected==='dungeon'?'mazmorra':'expedición')+' no verificable; aplazada cinco minutos. Las demás tareas continúan.'; log(state.message,'warn'); save(); return false;
    }
    if (selected==='expedition' && (mod!=='location' || !inConfiguredArea)) {
      navigation(areaLink,'Abriendo '+area.name+' para la expedición elegida.'); return true;
    }
    if (selected==='dungeon') {
      if (!inConfiguredArea || mod!=='dungeon') {
        // No contar como intento las comprobaciones durante la espera entre navegaciones.
        if (Date.now()-(state.lastNavigationAt||0)<3000) return true;
        const leg=!inConfiguredArea || (mod!=='location' && mod!=='dungeon') ? 'area' : 'dungeon';
        const key=chosen.id+':'+areaLoc, previous=state.pveRouteGuard;
        const attempts=previous?.key===key && previous.leg===leg && Date.now()-previous.at<120000 ? previous.attempts+1 : 1;
        if (attempts>3) {
          state.pveTarget=null;state.dungeonRouteRetryAt=Date.now()+300000;delete state.pveRouteGuard;
          state.message='Ruta de mazmorra sin avance; aplazada cinco minutos. No se ha cancelado ninguna mazmorra.';log(state.message,'warn');save();return false;
        }
        state.pveRouteGuard={key,leg,attempts,at:Date.now()}; save();
        const routeLink=leg==='area' ? areaLink : dungeonLink;
        const purpose=leg==='area' ? 'Abriendo '+area.name+' para la mazmorra elegida.' : 'Abriendo '+chosen.name+' ('+(chosen.difficulty==='advanced'?'avanzada':'normal')+').';
        if (!navigation(routeLink,purpose)) {state.pveRouteGuard=previous;save();}
        return true;
      } else if (state.pveRouteGuard) { delete state.pveRouteGuard; save(); }
    }
    if (selected==='expedition') {
      const enemy=BUILD_CONFIG.expedition.enemy,position=enemy?.position,loc=params.get('loc');
      const button=Number.isInteger(position)&&position>=1&&position<=4 ? document.querySelectorAll('#expedition_list .expedition_button')[position-1] : null;
      const info=Number.isInteger(position) ? document.querySelector('#expedition_info'+position) : null;
      const label=Number.isInteger(position) ? document.querySelector('#expedition_info'+position+' .expedition_name')?.textContent.trim() || '' : '';
      let tooltipName='';
      try { const rows=JSON.parse(info?.getAttribute('data-tooltip') || 'null'); if (typeof rows?.[0]?.[0]?.[0]==='string') tooltipName=rows[0][0][0].trim(); } catch {}
      const norm=value=>String(value||'').normalize('NFKC').trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      const truncated=/…|\.\.\.$/.test(label);
      const prefix=norm(label.replace(/(?:…|\.\.\.)$/, ''));
      const rival=truncated && tooltipName && prefix && norm(tooltipName).startsWith(prefix) ? tooltipName : label;
      const onclick=button?.getAttribute('onclick') || '';
      const call=onclick.match(/^\s*attack\(null,\s*(['"])(\d+)\1,\s*(\d+),\s*0,\s*(['"])[^'"]*\4(?:,\s*(['"])[^'"]*\5)?\)\s*;?\s*$/);
      const safeCall=call?.[2]===loc && Number(call?.[3])===position;
      const enemyName=value=>pveName(value);
      const observedAliases={
        'it-bandit-camp-renegade-soldier-1':{area:'it-bandit-camp',position:1,name:'Soldado Renegado'},
        'it-bandit-camp-renegade-soldier-2':{area:'it-bandit-camp',position:2,name:'Soldado Renegado'},
        'de-temple-cave-legionaries':{area:'de-temple-cave',position:1,name:'Legionario'},
        'af-umpokta-tribe-warrior':{area:'af-umpokta-tribe',position:1,name:'Guerrero de Tribu'},
        'af-blood-cave-blood-wolf':{area:'af-blood-cave',position:1,name:'Lobo Sanguinario'},
        'af-lost-port-giant-snake':{area:'af-lost-port',position:3,name:'Serpiente Gigante de Agua'}
      };
      const alias=observedAliases[enemy?.id];
      const words=value=>enemyName(value).split(/\s+/).filter(word=>word && !['el','la','los','las','de','del'].includes(word));
      const equivalentWord=(a,b)=>a===b || (Math.min(a.length,b.length)>=4 && (a===b+'s' || b===a+'s' || a===b+'es' || b===a+'es'));
      const relatedNames=(left,right)=>{
        const a=words(left),b=words(right); if (!a.length || !b.length || Math.abs(a.length-b.length)>1) return false;
        const short=a.length<=b.length?a:b,long=a.length<=b.length?b:a;
        if (short.length===1 && long.length!==1) return false;
        return long.some((_,start)=>start+short.length<=long.length && short.every((word,i)=>equivalentWord(word,long[start+i])));
      };
      const peers=BUILD_CONFIG.expedition.peers;
      const validPeers=Array.isArray(peers) && peers.length===4 && peers.every(item=>item && typeof item.name==='string' && typeof item.id==='string' && Number.isInteger(item.position)) && new Set(peers.map(item=>item.position)).size===4 && peers.some(item=>item.id===enemy?.id && item.position===position && item.name===enemy.name);
      const containsMatch=validPeers && relatedNames(rival,enemy?.name) && !peers.some(item=>item.id!==enemy.id && (relatedNames(rival,item.name) || relatedNames(enemy.name,item.name)));
      const matchesEnemy=enemyName(rival)===enemyName(enemy?.name) || (alias && area.id===alias.area && position===alias.position && enemyName(rival)===enemyName(alias.name)) || containsMatch;
      if (!enemy?.name || !rival || !matchesEnemy || !safeCall || !visible(button) || button.disabled || /rub[ií]|diamant|premium/i.test(button.outerHTML)) {
        const reason=!enemy?.name?'enemigo configurado ausente':!rival?'nombre del enemigo no visible':!matchesEnemy?'nombre distinto (esperado '+enemy.name+', visto '+rival.slice(0,80)+')':!button?'botón ausente':!safeCall?'llamada de ataque no verificable':!visible(button)?'botón no visible':button.disabled?'botón deshabilitado':'botón premium rechazado';
        state.expeditionMismatchSince ||= Date.now();state.pveTarget=null; state.lastPveAt=Date.now(); state.message='Expedición aplazada: '+reason+'.'; log(state.message,'warn'); save(); return false;
      }
      delete state.expeditionMismatchSince;
      state.pendingPve={mode:selected,at:Date.now(),target:rival || enemy.name,area:area.name,spawn:[enemy.levelMin,enemy.levelMax],declaredPlayerLevel:BUILD_CONFIG.playerLevel};
      state.pveTarget=null; state.lastPveAt=Date.now(); state.lastPveMode=selected; state.lastAction='pve';
      state.message='Atacando posición '+position+' · '+(rival || enemy.name)+' · rango de catálogo '+enemy.levelMin+'–'+enemy.levelMax+'.'; log(state.message,'action'); save(); button.click(); return true;
    }
    const dungeon=BUILD_CONFIG.dungeon,difficulty=dungeon.difficulty==='advanced'?'advanced':'normal',inputName=difficulty==='advanced'?'dif2':'dif1',inputLabel=difficulty==='advanced'?'Avanzado':'Normal';
    const enter=document.querySelector('#content input[type="submit"][name="'+inputName+'"]');
    const reset=state.dungeonReset;
    if (reset) {
      if (reset.dungeonId!==dungeon.id) return deferDungeon('Reinicio pendiente de otra mazmorra.',true);
      if (reset.phase==='submitted') {
        const form=enter?.form; let entryUrl; try { entryUrl=new URL(form?.getAttribute('action'),location.href); } catch {}
        const entryMatches=visible(enter) && enter.value===inputLabel && String(form?.method).toLowerCase()==='post' && entryUrl?.origin===location.origin && entryUrl.pathname==='/game/index.php' && entryUrl.searchParams.get('mod')==='dungeon' && !entryUrl.searchParams.has('action') && entryUrl.searchParams.get('loc')===params.get('loc') && !/rub[ií]|diamant|premium/i.test(enter.outerHTML || '');
        if (entryMatches) { state.dungeonReset=null; state.dungeonLosses=null; state.pveEntryAt=0; state.message='Cancelación de mazmorra confirmada; esperando para crearla de nuevo.'; log(state.message,'success'); save(); if (enter.disabled || !ready('dungeon')) {state.pveTarget=null; save(); return true;} }
        else { if (Date.now()-reset.at>30000) return deferDungeon('Cancelación de mazmorra sin confirmar; no se repetirá.',true); return true; }
      } else if (reset.phase==='needed') {
        const cancel=[...document.querySelectorAll('#content input[type="submit"]')].find(x=>x.value==='Cancelar Mazmorra' && visible(x) && !x.disabled);
        const instanceName=document.querySelector('#content h3 .dungeon_header_open')?.textContent;
        const instanceTitle=document.querySelector('#content h3')?.textContent || '';
        const dungeonNames=[dungeon.name,...(Array.isArray(dungeon.nameAliases)?dungeon.nameAliases:[])].filter(name=>typeof name==='string' && name.trim());
        const titleMatches=dungeonNames.some(name=>instanceName ? pveName(instanceName)===pveName(name) : pveName(instanceTitle).startsWith(pveName(name)+' '));
        const form=cancel?.form; let u; try { u=new URL(form?.getAttribute('action'),location.href); } catch {}
        const id=form?.querySelector('input[type="hidden"][name="dungeonId"]');
        const csrf=form?.querySelector('input[type="hidden"][name="csrf_token"]');
        if (!titleMatches || !cancel || !form || !u || u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='dungeon' || u.searchParams.get('action')!=='cancelDungeon' || u.searchParams.get('loc')!==params.get('loc') || String(form.method).toLowerCase()!=='post' || !id?.value || !csrf?.value || /rub[ií]|diamant|premium|reducir tiempo/i.test(cancel.outerHTML)) return deferDungeon('Control de cancelación no verificable; lo revisaré más tarde.');
        state.dungeonReset={dungeonId:dungeon.id,phase:'submitted',at:Date.now()}; state.message='Límite de derrotas confirmado: cancelando mazmorra.'; log(state.message,'warn'); save(); cancel.click(); return true;
      } else return deferDungeon('Estado de reinicio desconocido; no se repetirá.',true);
    }
    if (visible(enter) && !enter.disabled) {
      const form=enter.form; let u; try { u=new URL(form.getAttribute('action'),location.href); } catch { return deferDungeon('Entrada de mazmorra no reconocida.'); }
      if (u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='dungeon' || u.searchParams.has('action') || u.searchParams.get('loc')!==params.get('loc') || String(form.method).toLowerCase()!=='post' || enter.value!==inputLabel || !inConfiguredArea || sameName(area.name)!==sameName(dungeon.area.name) || /rub[ií]|diamant|premium/i.test(enter.outerHTML)) return deferDungeon('Entrada no coincide con zona y dificultad configuradas.');
      if (state.pveEntryAt) { if (Date.now()-state.pveEntryAt<30000) return true; state.pveEntryAt=0; state.pveTarget=null; state.lastPveAt=Date.now(); state.message='Entrada de mazmorra sin confirmar; esperaré antes de revisar.'; log(state.message,'warn'); save(); return true; }
      state.pveEntryAt=Date.now(); state.message='Iniciando '+dungeon.name+' ('+difficulty+') · enemigos nivel '+dungeon.levelMin+'–'+dungeon.levelMax+'.'; log(state.message,'action'); save(); enter.click(); return true;
    }
    state.pveEntryAt=0;
    const fights=[...document.querySelectorAll('#content img[onclick^="startFight"]')].filter(x=>visible(x) && /^\s*startFight\(\s*(['"])\d+\1\s*,\s*(['"])\d+\2\s*\)\s*;\s*showWait\(\s*\)\s*;\s*return\s+false\s*;?\s*$/.test(x.getAttribute('onclick') || '') && !/rub[ií]|diamant|premium/i.test(x.outerHTML));
    let fight=fights[0];
    if (['dungeon-late-revenge','dungeon-alpha-omega'].includes(dungeon.id)) {
      const instanceName=document.querySelector('#content h3 .dungeon_header_open')?.textContent;
      const dungeonNames=[dungeon.name,...(Array.isArray(dungeon.nameAliases)?dungeon.nameAliases:[])];
      if (!instanceName || !dungeonNames.some(name=>pveName(instanceName)===pveName(name))) return deferDungeon('La instancia activa no coincide con la mazmorra elegida.');
    }
    if (dungeon.id==='dungeon-externsteine') {
      const instanceName=document.querySelector('#content h3 .dungeon_header_open')?.textContent;
      if (sameName(instanceName)!=='externsteine') return deferDungeon('La instancia activa no coincide con Externsteine.');
      const fightId=x=>Number((x.getAttribute('onclick') || '').match(/^\s*startFight\(\s*['"](\d+)['"]/)?.[1]);
      // Ruta observada: pastor, sacerdotes, doncella y jefe; 1–3 son fanáticos opcionales.
      fight=[8,6,9,7].map(id=>fights.find(x=>fightId(x)===id)).find(Boolean);
    }
    if (!fight) { state.pveTarget=null; state.lastPveAt=Date.now(); state.message='Sin encuentro reconocible en '+dungeon.name+'; no atacaré.'; log(state.message,'warn'); save(); return true; }
    state.pendingPve={mode:selected,dungeonId:dungeon.id,at:Date.now(),target:dungeon.name,boss:dungeon.boss,area:area.name,spawn:[dungeon.levelMin,dungeon.levelMax],declaredPlayerLevel:BUILD_CONFIG.playerLevel};
    state.pveTarget=null; state.lastPveAt=Date.now(); state.lastPveMode=selected; state.lastAction='pve'; state.message='Iniciando encuentro de '+dungeon.name+' · jefe '+dungeon.boss+' · nivel '+dungeon.levelMin+'–'+dungeon.levelMax+'.'; log(state.message,'action'); save(); fight.click(); return true;
  }

