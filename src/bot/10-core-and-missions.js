


  const host = new URL(location.href).hostname.toLowerCase();
  const realm = host.match(/^s\d+-([a-z]{2})\.gladiatus\.gameforge\.com$/)?.[1] || '';
  const KEY = host === 's64-es.gladiatus.gameforge.com' && accountName.toLocaleLowerCase() === 'cassiusferox' ? 'axelbot.evento.cassius.s64.v1' : 'axelbot.evento.account.v1.' + encodeURIComponent(accountName.normalize('NFKC').toLocaleLowerCase());
  const ID = 'axelbot.evento.identity';
  const UI_KEY = 'axelbot.evento.ui.v1';
  function loadUI() { try { const u=JSON.parse(localStorage.getItem(UI_KEY)); return {tab:['overview','rivals','stats','log'].includes(u?.tab) ? u.tab : 'overview', minimized:u?.minimized === true}; } catch { return {tab:'overview',minimized:false}; } }
  function saveUI(ui) { localStorage.setItem(UI_KEY, JSON.stringify({tab:ui.tab,minimized:ui.minimized})); }
  const params = new URLSearchParams(location.search);
  const mod = params.get('mod');
  const sub = params.get('submod');
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { state = {}; }
  state.records = Array.isArray(state.records) ? state.records : [];
  state.logs = Array.isArray(state.logs) ? state.logs : [];
  state.statsEvents = Array.isArray(state.statsEvents) ? state.statsEvents : [];
  const needsStatsStart = !Number.isFinite(state.statsStartedAt);
  if (needsStatsStart) state.statsStartedAt = Date.now();
  function log(message, type = 'info') {
    const msg = String(message || '').replace(/https?:\/\/\S+|\/game\/index\.php\?\S+/gi, '[URL omitida]').replace(/\b(?:sh|token|password|cookie)=\S+/gi, '[dato omitido]').slice(0, 180);
    const t = String(type || 'info').slice(0, 12);
    const entry = { at: Date.now(), message: msg, type: t };
    state.logs.unshift(entry);
    state.logs = state.logs.slice(0, 40);
    if (!Array.isArray(state.remoteLogs)) state.remoteLogs = [];
    state.remoteLogs.push(entry);
    if (state.remoteLogs.length > 200) state.remoteLogs = state.remoteLogs.slice(-200);
    if (t === 'success' || t === 'warn') {
      const low = msg.toLowerCase();
      const modKey = /fundici[oó]n|fundir/.test(low) ? 'smelt'
        : /herrer[ií]a|forj/.test(low) ? 'forge'
        : /repar|banco de trabajo/.test(low) ? 'repair'
        : /subasta|puja/.test(low) ? 'auction'
        : /curaci[oó]n|alimento|pan|poci[oó]n/.test(low) ? 'heal'
        : /expedici[oó]n|mazmorra/.test(low) ? 'pve'
        : /equip|mercenario|ba[uú]l alianza/.test(low) ? 'equip'
        : null;
      if (modKey) {
        state.moduleMetrics = state.moduleMetrics && typeof state.moduleMetrics === 'object' ? state.moduleMetrics : {};
        const cur = state.moduleMetrics[modKey] || { ok: 0, warn: 0, lastWarn: '' };
        if (t === 'success') cur.ok = (cur.ok || 0) + 1;
        else { cur.warn = (cur.warn || 0) + 1; cur.lastWarn = msg.slice(0, 100); cur.lastWarnAt = entry.at; }
        state.moduleMetrics[modKey] = cur;
      }
    }
  }
  let tabernaBusyUntil = 0;
  ownerCanYield = () => !state.remoteMercCycleTx && !state.remotePackageTx && !state.remoteEquipTx && !state.remoteAuctionBidTx && !state.remoteMercRoleTx && (!state.running || !((typeof tabernaBusyUntil === 'number' && Date.now() < tabernaBusyUntil) || state.pending || state.pendingFight || state.pendingPve || state.pendingLoot || state.pendingHeal || state.pendingPackageFood || state.foodBuyTx || (state.foodSaleTx && !state.foodSaleTx.blocked) || (state.goldTx && !state.goldTx.blocked) || (state.smeltTx && !state.smeltTx.blocked) || (state.repairTx && !state.repairTx.blocked)));
  function captureFlowJournal() {
    const kinds={remoteAuctionBidTx:'auction_bid',auctionTx:'auction_auto',remotePackageTx:'package',remoteEquipTx:'equip',remoteMercCycleTx:'mercenary',goldTx:'gold_package',foodBuyTx:'food_package'};
    state.flowJournal = state.flowJournal && typeof state.flowJournal==='object' ? state.flowJournal : {id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),seq:0,outbox:[],active:{},overflow:0};
    const journal=state.flowJournal; if(!Array.isArray(journal.outbox)||!journal.active||typeof journal.active!=='object')return;
    const text=(v,n=100)=>String(v??'').replace(/https?:\/\/\S+|\/game\/index\.php\?\S+/gi,'[URL omitida]').replace(/\b(?:sh|token|password|cookie)=\S+/gi,'[dato omitido]').slice(0,n);
    for(const [key,kind] of Object.entries(kinds)){
      const tx=state[key],prior=journal.active[key];
      if(!tx){if(!prior)continue;const ack=(Array.isArray(state.pendingGuildAcks)?state.pendingGuildAcks:[]).find(x=>x.id===prior.cmdId);const value={kind,commandId:prior.cmdId,stage:'finished',outcome:ack ? (ack.ok?'confirmed':ack.data?.uncertain?'uncertain':'failed') : 'unknown',reason:text(ack?.detail||'',160)};if(journal.outbox.length<1000)journal.outbox.push({id:journal.id+'-'+(++journal.seq),at:Date.now(),...value});else journal.overflow++;delete journal.active[key];continue;}
      const scan=tx.packageScan||tx.scan;
      const value={kind,commandId:text(tx.cmdId,80),stage:text(tx.stage||'start',48),auctionId:text(tx.auctionId,24),itemHash:text(tx.hash||tx.claimedHash||tx.candidate?.hash||tx.offerHash,256),basis:text(tx.basis||tx.candidate?.basis||tx.item?.basis,30),name:text(tx.name||tx.candidate?.name||tx.item?.name,100),doll:text(tx.doll,8),bag:Number.isInteger(tx.bag)?tx.bag:null,pending:text(tx.pending?.kind||'',48),effects:Number.isInteger(tx.effects)?tx.effects:null,blocked:!!tx.blocked,reason:text(tx.problem||tx.reason||'',160),page:Number(params.get('page')||1),scanPages:Array.isArray(scan?.pages)?scan.pages.filter(Number.isInteger).slice(-30):[],scanMatches:Array.isArray(scan?.matches)?scan.matches.length:Array.isArray(scan?.items)?scan.items.length:null,bidAmount:Number.isSafeInteger(tx.bidAmount)?tx.bidAmount:null,maxBid:Number.isSafeInteger(tx.maxBid)?tx.maxBid:null};
      if(kind==='gold_package') {
        value.commandId=text(tx.flowId||tx.cmdId,80);
        if(tx.stage==='readyBuy' && tx.backendRequest==='buy')value.stage=tx.backendPermit==='buy'?'buy_authorized':'await_buy_authorization';
        if(tx.stage==='drop' && tx.backendRequest==='sell')value.stage=tx.backendPermit==='sell'?'sell_authorized':'await_sell_authorization';
        Object.assign(value,{offerId:text(tx.offerId,24),price:Number.isSafeInteger(tx.price)?tx.price:null,fee:Number.isSafeInteger(tx.fee)?tx.fee:null,durationHours:24,purchaseAttribution:tx.purchaseAttribution==='verified'?'verified':'unknown',buyBaselineComplete:tx.baselineEmpty===true&&tx.baselineTruncated!==true,sellBaselineComplete:tx.saleBaseline?.complete===true,ownBefore:Number.isSafeInteger(tx.ownBefore)?tx.ownBefore:null});
      }
      value.scanItems=Array.isArray(scan?.items)?scan.items.slice(-20).map(i=>({packageId:text(i?.packageId,24),hash:text(i?.hash,256),basis:text(i?.basis,30),name:text(i?.name,100),origin:text(i?.origin,40),page:Number.isInteger(i?.page)?i.page:null})):[];
      const signature=JSON.stringify(value);if(prior?.signature===signature)continue;
      if(journal.outbox.length<1000){journal.outbox.push({id:journal.id+'-'+(++journal.seq),at:Date.now(),...value});journal.active[key]={signature,cmdId:value.commandId};}else journal.overflow++;
    }
    for(const watch of (Array.isArray(state.goldSaleWatches)?state.goldSaleWatches:[])) {
      if(!watch?.id || !['await_sale','sale_and_payout_observed'].includes(watch.stage))continue;
      const key='gold-sale:'+watch.id,value={kind:'gold_package',commandId:text(watch.id,80),stage:watch.stage,offerId:text(watch.offerId,24),name:text(watch.name,100),basis:text(watch.basis,30),price:Number.isSafeInteger(watch.price)?watch.price:null,fee:Number.isSafeInteger(watch.fee)?watch.fee:null,saleMessageId:text(watch.saleMessageId,24),payoutPackageId:text(watch.payoutPackageId,24),purchaseAttribution:'unknown',reason:text(watch.reason||(watch.stage==='sale_and_payout_observed'?'Mensaje y paquete nuevos coinciden con la venta; correlación probable.':'Esperando mensaje y paquete de oro nuevos.'),160)};
      if(watch.scan){value.pending=watch.scan.messagesDone?'packages':'messages';value.page=Number(watch.scan.messagesDone?watch.scan.packagesPage||1:watch.scan.messagesPage||1);}
      if(watch.stage==='sale_and_payout_observed' && /^\d+$/.test(watch.saleMessageId||'') && /^\d+$/.test(watch.payoutPackageId||'')){value.reason='Mensaje '+watch.saleMessageId+' y paquete '+watch.payoutPackageId+' nuevos; correlación probable.';value.scanItems=[{packageId:watch.payoutPackageId,name:String(watch.price)+' Oro',basis:'14-1',origin:'Mercado'}];}
      const signature=JSON.stringify(value);if(journal.active[key]?.signature===signature)continue;
      if(journal.outbox.length<1000){journal.outbox.push({id:journal.id+'-'+(++journal.seq),at:Date.now(),...value});journal.active[key]={signature,cmdId:value.commandId};}else journal.overflow++;
    }
  }
  const save = () => { if (!ownerActive) return; try { captureFlowJournal(); } catch {} try { const serialized=JSON.stringify(state); if (localStorage.getItem(KEY)!==serialized) localStorage.setItem(KEY,serialized); } catch {} };
  if (needsStatsStart) save();
  if (state.smeltTx?.blocked && ['Coste, saldo o vista previa no verificables.','Objeto o hueco no verificable antes del arrastre.'].includes(state.smeltTx.problem) && state.smeltReserveFixV1290!==true) {
    state.smeltTx=null; state.smeltReserveFixV1290=true; save();
  }
  if (state.running===false && state.message==='Identificador de alimento no verificable.') {
    state.running=true; state.message='Reanudando tras corregir el identificador de alimento.'; log(state.message); save();
  }
  // Recuperar únicamente la parada causada por el antiguo guardia de rutas.
  if (BUILD_CONFIG.modules.dungeon && state.running===false && state.message==='Ruta de mazmorra repetida; revisión necesaria. No se ha cancelado ninguna mazmorra.' && state.pveRouteGuard?.attempts>3) {
    state.running=true;state.pveTarget=null;state.dungeonRouteRetryAt=Date.now()+300000;delete state.pveRouteGuard;
    state.message='Ruta de mazmorra aplazada; continúo con las demás tareas.';log(state.message,'warn');save();
  }
  // Migración única: activar oro por defecto sin borrar estados que requieren revisión.
  if (state.goldAutoDefaultV1 !== true) {
    state.goldAutoDefaultV1=true;
    if (!state.goldTx?.blocked && !state.goldPreviousReview) state.goldEnabled=true;
    save();
  }
  const visible = el => { if (!el || el.hidden) return false; const style=getComputedStyle(el); return style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0; };
  function updateMessage(message) { if (state.message===message) return; state.message=message; save(); }
  function verified() {
    try { const x = JSON.parse(sessionStorage.getItem(ID)); return x.name.normalize('NFKC').toLocaleLowerCase() === accountName.normalize('NFKC').toLocaleLowerCase() && Date.now() - x.at >= 0 && Date.now() - x.at < 60 * 60 * 1000; } catch { return false; }
  }
  function captcha() { return [...document.querySelectorAll('iframe[src*="captcha" i], iframe[src*="turnstile" i], .g-recaptcha, .h-captcha, .cf-turnstile, #recaptcha, input[name*="captcha" i], [data-sitekey]')].some(visible); }
  function stop(message) { state.running = false; state.message = message; log(message, 'warn'); save(); renderStatus(); }
  function safeLink(el, action) {
    if (!visible(el) || el.tagName !== 'A') return false;
    try { const u = new URL(el.getAttribute('href'), location.href); return u.origin === location.origin && u.pathname === '/game/index.php' && u.searchParams.get('mod') === 'quests' && u.searchParams.get('submod') === action && /^\d+$/.test(u.searchParams.get('questPos') || '') && !/(rub[ií]|diamant|premium|reducir)/i.test(el.outerHTML); } catch { return false; }
  }
  function category(slot) { return slot.parentElement?.id || ''; }
  function relevant(slot) {
    const title = slot.querySelector('.quest_slot_title')?.textContent.trim() || '';
    return (category(slot) === 'qcategory_arena' && /^arena:.*\bo lucha en la arena provinciarum$/i.test(title)) ||
      (category(slot) === 'qcategory_grouparena' && /^circo turma:/i.test(title)) ||
      (category(slot) === 'qcategory_combat' && /^vence a \d+ enemigos en expediciones, en mazmorras o en las arenas$/i.test(title));
  }
  function parseGold(text) {
    const value=String(text || '').trim();
    if (!/^(?:\d+|\d{1,3}(?:[.\s]\d{3})+)$/.test(value)) return null;
    const number=Number(value.replace(/[.\s]/g,''));
    return Number.isSafeInteger(number) && number >= 0 ? number : null;
  }
  function reportGold(text) {
    const escaped=accountName.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const m=String(text || '').match(new RegExp(escaped+'\\s+ha conseguido:\\s*([\\d.]+)(?=\\s|$)','i'));
    return m ? parseGold(m[1]) : null;
  }
  function xpReading() {
    const text = document.querySelector('#header_values_xp_points')?.textContent || '';
    const match = text.match(/^\s*([\d.\s]+)\s*\/\s*([\d.\s]+)\s*$/);
    if (!match) return null;
    const current=parseGold(match[1]), maximum=parseGold(match[2]);
    return Number.isSafeInteger(current) && Number.isSafeInteger(maximum) && maximum > 0 && current <= maximum ? {current,maximum} : null;
  }
  function sessionStats() {
    const rows=state.records.filter(r=>r.source==='informe' && Date.parse(r.at)>=state.statsStartedAt);
    const claims=state.statsEvents.filter(e=>e.kind==='claim' && e.at>=state.statsStartedAt);
    const pve=state.statsEvents.filter(e=>e.kind==='pve' && e.at>=state.statsStartedAt);
    const known=rows.filter(r=>Number.isSafeInteger(r.gold)&&r.gold>=0), knownClaims=claims.filter(e=>e.confirmed===true && Number.isSafeInteger(e.gold)&&e.gold>=0);
    const knownPve=pve.filter(e=>e.confirmed===true && Number.isSafeInteger(e.gold) && e.gold>=0);
    return {wins:rows.filter(r=>r.result==='win').length+pve.filter(e=>e.confirmed && e.result==='win').length,losses:rows.filter(r=>r.result==='loss').length+pve.filter(e=>e.confirmed && e.result==='loss').length,combatGold:known.reduce((n,r)=>n+r.gold,0)+knownPve.reduce((n,e)=>n+e.gold,0),missionGold:knownClaims.reduce((n,e)=>n+e.gold,0),unknown:rows.length-known.length+claims.length-knownClaims.length+pve.length-knownPve.length,rows,claims};
  }
  // El historial solo recibe inserciones; sustituirlo o reducirlo invalida el índice.
  function makeRivalIndex() {
    let records = null, indexed = 0, names = new Map();
    function leaf(record, create) {
      let map=names;
      for (const part of [record.name,record.server,record.mode,record.level]) {
        if (!map.has(part)) { if (!create) return null; map.set(part,new Map()); }
        map=map.get(part);
      }
      if (!map.has('counts') && create) map.set('counts',{wins:0,losses:0,total:0,damageSum:0,damageCount:0,experienceSum:0,experienceCount:0});
      return map.get('counts') || null;
    }
    return {
      sync(rows) {
        if (records!==rows || rows.length<indexed) { records=rows; indexed=0; names=new Map(); }
        while (indexed<rows.length) {
          const row=rows[indexed++], counts=leaf(row,true);
          counts.total++; if (row.result==='win') counts.wins++; else if (row.result==='loss') counts.losses++;
          if (Number.isSafeInteger(row.damageEstimate)) { counts.damageSum+=row.damageEstimate; counts.damageCount++; }
          if (Number.isSafeInteger(row.experience)) { counts.experienceSum+=row.experience; counts.experienceCount++; }
        }
      },
      get(record) { const c=leaf(record,false); return c ? {wins:c.wins,losses:c.losses,total:c.total} : {wins:0,losses:0,total:0}; },
      combat(record) { const c=leaf(record,false); return c ? {wins:c.wins,losses:c.losses,damage:c.damageCount ? c.damageSum/c.damageCount : null,experience:c.experienceCount ? c.experienceSum/c.experienceCount : null} : {wins:0,losses:0,damage:null,experience:null}; },
    };
  }
  const rivalIndex=makeRivalIndex();
  function act(el, fingerprint) {
    delete state.questIdleRetryAt;
    state.pending = { ...fingerprint, at: Date.now() }; state.message = 'Esperando confirmación del juego…'; log(({accept:'Aceptando misión',restart:'Reiniciando misión',claim:'Cobrando misión',reroll:'Solicitando misiones nuevas'})[fingerprint.kind] + (fingerprint.title ? ': ' + fingerprint.title : ''), 'action'); save(); el.click();
  }
  function questTick() {
    if (!ownerActive || !state.running || mod !== 'quests') return;
    if (captcha()) return stop('CAPTCHA detectado. Intervención humana requerida.');
    if (!verified()) return stop('Identidad sin verificar. Abre Visión general del personaje y reactiva.');
    if (Date.now() < (state.questRetryAt || 0) && !state.pending) return;
    const slots = [...document.querySelectorAll('#content .contentboard_slot')];
    if (!document.querySelector('#qcategory_grouparena') || !document.querySelector('#quest_footer_reroll')) {
      if (state.pending?.kind === 'claim') state.statsEvents.push({kind:'claim',at:Date.now(),gold:null});
      state.pending=null;
      state.questRetryAt=Date.now()+60000; state.message='Misiones no disponibles; revisaré más tarde.'; log(state.message,'warn'); save(); return;
    }
    if (state.pending) {
      const p = state.pending;
      const same = slots.find(s => s.querySelector('.quest_slot_title')?.textContent.trim() === p.title);
      const uncertain = (p.kind === 'accept' && !same?.classList.contains('contentboard_slot_active')) ||
        (p.kind === 'restart' && (!same || !same.classList.contains('contentboard_slot_active') || category(same) === 'qcategory_restart')) ||
        (p.kind === 'claim' && same?.querySelector('.quest_slot_button_finish')) ||
        (p.kind === 'reroll' && p.signature === slots.map(s => s.querySelector('.quest_slot_title')?.textContent.trim()).join('|'));
      if (uncertain) {
        if (Number.isFinite(p.at) && Date.now() - p.at < 5000) return;
        if (p.kind === 'claim') state.statsEvents.push({kind:'claim',at:Date.now(),gold:null});
        state.pending=null; state.questRetryAt=Date.now()+60000;
        state.message='Misión sin confirmar; reanudo la cola y revisaré más tarde.'; log(state.message,'warn'); save(); return;
      }
      if (p.kind === 'claim') state.statsEvents.push({kind:'claim',at:Date.now(),gold:null});
      log(({accept:'Misión aceptada',restart:'Misión reiniciada',claim:'Misión ya no visible; cobro sin confirmar',reroll:'Misiones renovadas'})[p.kind] + (p.title ? ': ' + p.title : ''), 'success');
      state.pending = null; save();
    }
    for (const slot of slots) {
      const button = slot.querySelector('a.quest_slot_button_finish');
      if (safeLink(button, 'finishQuest')) return act(button, {kind:'claim', title:slot.querySelector('.quest_slot_title')?.textContent.trim(),gold:parseGold(slot.querySelector('.quest_slot_reward_gold')?.textContent)});
    }
    for (const slot of slots.filter(s => category(s) === 'qcategory_restart')) {
      const title = slot.querySelector('.quest_slot_title')?.textContent.trim() || '';
      if (!/^circo turma:/i.test(title) && !/^arena:.*\bo lucha en la arena provinciarum$/i.test(title) && !/^vence a \d+ enemigos en expediciones, en mazmorras o en las arenas$/i.test(title)) continue;
      const button = slot.querySelector('a.quest_slot_button_restart');
      if (safeLink(button, 'restartQuest')) return act(button, {kind:'restart', title});
    }
    for (const slot of slots.filter(s => s.classList.contains('contentboard_slot_inactive') && relevant(s))) {
      const button = slot.querySelector('a.quest_slot_button_accept');
      if (safeLink(button, 'startQuest')) return act(button, {kind:'accept', title:slot.querySelector('.quest_slot_title')?.textContent?.trim() || ''});
    }
    const count = document.querySelector('#content')?.textContent.match(/Misiones aceptadas:\s*(\d+)\s*\/\s*(\d+)/i);
    if (!count || Number(count[1]) >= Number(count[2])) { state.questIdleRetryAt = Math.max(state.questIdleRetryAt || 0, Date.now() + 300000); state.message = 'Esperando: misiones completas o plazas ocupadas.'; save(); return renderStatus(); }
    const reroll = document.querySelector('#quest_footer_reroll input[type="button"]');
    const onclick = reroll?.getAttribute('onclick') || '';
    if (visible(reroll) && !reroll.disabled && reroll.value === 'Misiones nuevas' && /submod=resetQuests(?:&|&amp;)/.test(onclick) && !/(rub[ií]|diamant|premium|reducir)/i.test(reroll.outerHTML)) {
      return act(reroll, {kind:'reroll', signature:slots.map(s => s.querySelector('.quest_slot_title')?.textContent.trim()).join('|')});
    }
    state.questIdleRetryAt = Math.max(state.questIdleRetryAt || 0, Date.now() + 180000);
    state.message = 'Esperando misiones nuevas o fin de tiempo de espera.'; save(); renderStatus();
  }
  // La selección interna puede cambiar por AJAX sin modificar la URL.
  function mainGladiatorSelected() {
    const doll=document.querySelector('#plDoll');
    const selected=document.querySelectorAll('#char .charmercsel.active');
    return doll?.value==='1' && selected.length===1 && !!selected[0].querySelector('.charmercpic.doll1');
  }
  function selectMainGladiator() {
    if (mainGladiatorSelected()) { delete state.mainDollRequestedAt; return 'ready'; }
    const button=document.querySelector('#char .charmercsel:has(.charmercpic.doll1)');
    const handler=button?.getAttribute('onclick') || '';
    const match=handler.match(/^\s*selectDoll\(\s*(['"])([^'"]+)\1\s*\)\s*;?\s*$/);
    try {
      const url=new URL(match?.[2],location.href);
      if (!visible(button) || !match || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='overview' || url.searchParams.get('doll')!=='1' || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(url.searchParams).some(k=>!['mod','doll','sh'].includes(k))) return 'unavailable';
    } catch { return 'unavailable'; }
    if (state.mainDollRequestedAt) {
      if (Date.now()-state.mainDollRequestedAt<15000) return 'waiting';
      delete state.mainDollRequestedAt; return 'unavailable';
    }
    state.mainDollRequestedAt=Date.now(); state.message='Seleccionando gladiador de batalla estándar.'; save(); button.click(); return 'waiting';
  }
  function navigation(link, purpose) {
    if (!visible(link) || captcha() || !verified()) return false;
    const now = Date.now();
    if (state.lastNavigationAt > now + 5000) state.lastNavigationAt = 0;
    if (now - (state.lastNavigationAt || 0) < 1200) return false;
    state.lastNavigationAt = now; state.message = purpose; save(); link.click(); return true;
  }
  function renewIdentity() {
    let identity;
    try { identity=JSON.parse(sessionStorage.getItem(ID)); } catch { return false; }
    if (!identity?.name || identity.name.normalize('NFKC').toLocaleLowerCase() !== accountName.normalize('NFKC').toLocaleLowerCase() || !Number.isFinite(identity.at) || Date.now()-identity.at < 45*60*1000) return false;
    const link=document.querySelector('#mainmenu a[href*="mod=overview"]');
    if (!visible(link) || captcha()) return false;
    try {
      const u=new URL(link.getAttribute('href'),location.href);
      if (u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='overview' || u.searchParams.has('doll')) return false;
    } catch { return false; }
    if (Date.now()-(state.lastNavigationAt || 0)<3000) { state.message='Esperando para actualizar identidad.'; save(); return true; }
    state.lastNavigationAt=Date.now(); state.message='Actualizando identidad del personaje.'; save(); link.click(); return true;
  }

