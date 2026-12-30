// Dashboard UX estilo shadcn montado perezosamente en Shadow DOM (solo en modo extensión).
(() => {
  const ASSET_BASE = 'https://gladibot.yampi.eu/los-dioses-te-sonrien/';
  const EXT_API = typeof browser !== 'undefined' ? browser : typeof chrome !== 'undefined' ? chrome : null;

  function extAssetUrl(relPath) {
    try {
      return EXT_API?.runtime?.getURL ? EXT_API.runtime.getURL(relPath) : '';
    } catch {
      return '';
    }
  }

  function extVersionLabel() {
    try {
      return EXT_API?.runtime?.getManifest?.()?.version || '0.12.102';
    } catch {
      return '0.12.102';
    }
  }

  const MODULE_META = [
    ['arenaCircus', 'Arena y Circo Turma', 'Combates PvP individuales y por equipos según historial.'],
    ['missions', 'Misiones', 'Acepta, reinicia y cobra tareas compatibles en el Panteón.'],
    ['healing', 'Curación y recogida', 'Cura al 40 % de vida y recoge utilizables de paquetes al baúl I.'],
    ['foodMarket', 'Comprar comida en alianza', 'Compra alimento en el mercado de alianza cuando falta comida. Requiere curación.'],
    ['foodSale', 'Vender alimentos', 'Anuncia alimentos seguros en el mercado de alianza con un límite configurable.'],
    ['expedition', 'Expedición PvE', 'Ataca el enemigo elegido en la región y zona configuradas.'],
    ['dungeon', 'Mazmorra PvE', 'Avanza en la mazmorra elegida con reinicio tras límite de derrotas.'],
    ['guildGold', 'Paquetes de oro', 'Compra objetos nivel 1 (>100.000) y los anuncia en alianza.'],
    ['smelting', 'Fundición', 'Funde equipo verde/azul en baúl II. Requiere Crazy Addon.'],
    ['repair', 'Refinar equipo', 'Repara piezas al 50 % o menos usando baúl III. Requiere Crazy Addon.'],
    ['auction', 'Subastas x5', 'Vigila cierre x5 y puja Antonius/Lucius o comida según tus topes.'],
    ['training', 'Entrenamiento', 'Entrena estadísticas con oro (sin rubíes) y vende pergaminos en NPCs si falta oro.'],
  ];

  const TABS = [
    { id: 'resumen', icon: '◈', label: 'Resumen', desc: 'Estado en vivo, cooldowns, actividad e interruptores rápidos.' },
    { id: 'pve', icon: '⚔', label: 'Combate y PvE', desc: 'Configura Arena, Circo Turma, Expedición y Mazmorra por nivel.' },
    { id: 'mercado', icon: '⚖', label: 'Curación y Mercado', desc: 'Curación, paquetes de oro y exclusión de vendedores.' },
    { id: 'forja', icon: '⚒', label: 'Subastas y Forja', desc: 'Reglas de subastas x5, prioridad de fundición y refinamiento.' },
    { id: 'bot24h', icon: '🔥', label: 'Bot 24h', desc: 'Perfil dedicado de fundición continua, pergaminos y materiales.' },
    { id: 'eventos', icon: '✦', label: 'Eventos', desc: 'Microeventos y anuncios oficiales leídos del foro de Gladiatus.' },
    { id: 'rivales', icon: '⚑', label: 'Rivales', desc: 'Rendimiento histórico frente a rivales observados en Circo.' },
    { id: 'sistema', icon: '⚙', label: 'Extensión y Red', desc: 'Reglas de navegador, telemetría IA local y respaldo JSON.' },
  ];

  // Iconos propios, trazados en SVG para mantener nitidez y un estilo uniforme.
  const NAV_PATHS = {
    resumen: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    pve: 'M5 3l14 14 M19 3L5 17 M4 14l6 6 M14 20l6-6 M3 3l3 1-2 2z M21 3l-3 1 2 2z',
    mercado: 'M12 3v18 M4 7h16 M6 7l-3 6h6L6 7z M18 7l-3 6h6l-3-6z M7 21h10',
    forja: 'M4 20h16 M6 17h12l-2-4H8z M7 4l4 4-2 2-4-4z M11 8l7 7 M15 4l3-1 3 3-3 3-3-1-2 2',
    bot24h: 'M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-6 3-7 0 2 1 3 2 3-1-3 0-5 1-7z',
    eventos: 'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2 M8 17h2',
    rivales: 'M5 21V4 M5 4c5-3 9 3 14 0v9c-5 3-9-3-14 0',
    sistema: 'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.6 5.6L7 7 M17 17l1.4 1.4 M18.4 5.6L17 7 M7 17l-1.4 1.4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  };

  function navIcon(id) {
    const index = ['resumen', 'pve', 'mercado', 'forja', 'eventos', 'rivales', 'sistema'].indexOf(id);
    const spriteUrl = extAssetUrl('assets/navigation-icons-2026.png');
    if (index >= 0 && spriteUrl) {
      const art = document.createElement('span');
      art.className = 'nav-ico nav-art';
      art.setAttribute('aria-hidden', 'true');
      art.style.backgroundImage = 'url("' + spriteUrl + '")';
      art.style.backgroundPosition = (index % 4 * 100 / 3) + '% ' + (index < 4 ? '0%' : '100%');
      return art;
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'nav-ico');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', NAV_PATHS[id] || NAV_PATHS.resumen);
    svg.append(path);
    return svg;
  }

  let hostEl = null;
  let activeTab = 'resumen';
  let draft = null;
  let initialSnapshot = '';
  let draftSellersText = '';
  let initialSellersText = '';
  let netPrefs = { autoReload5xx: true, blockAds: false, blockChat: false };
  let statusBanner = null;
  let onEscHandler = null;
  let eventsState = { loading: false, error: '', data: null };

  function cloneDraft() {
    draft = toInputConfig(BUILD_CONFIG, EXT_CATALOG);
    draftSellersText = Array.isArray(state.blockedMarketSellers) ? state.blockedMarketSellers.join('\n') : '';
    initialSnapshot = JSON.stringify(draft);
    initialSellersText = draftSellersText;
    statusBanner = null;
  }

  function hasUnsavedChanges() {
    return JSON.stringify(draft) !== initialSnapshot || draftSellersText !== initialSellersText;
  }

  function makeEl(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function makeSwitch(checked, onChange, title) {
    const label = makeEl('label', 'switch');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('aria-label', title);
    input.checked = Boolean(checked);
    input.addEventListener('change', () => onChange(input.checked));
    const slider = makeEl('span', 'slider');
    label.append(input, slider);
    return label;
  }

  function makeSwitchRow(title, desc, checked, onChange, iconId = '') {
    const row = makeEl('div', 'switch-row');
    const iconNames = [ /arena|circo|combate/i, /misiones/i, /curaci[oó]n|comida/i, /expedici[oó]n/i, /mazmorra/i, /oro/i, /fundici[oó]n|forja/i, /refinar|repar/i ];
    const iconIndex = iconNames.findIndex(pattern => pattern.test(title));
    const spriteUrl = extAssetUrl('assets/module-icons-2026.png');
    if (iconIndex >= 0 && spriteUrl) {
      const icon = makeEl('span', 'module-icon module-art');
      icon.setAttribute('aria-hidden', 'true');
      icon.style.backgroundImage = 'url("' + spriteUrl + '")';
      icon.style.backgroundPosition = (iconIndex % 4 * 100 / 3) + '% ' + (iconIndex < 4 ? '0%' : '100%');
      row.append(icon);
    } else if (iconId) {
      const icon = makeEl('span', 'module-icon');
      icon.setAttribute('aria-hidden', 'true');
      icon.append(navIcon(iconId));
      row.append(icon);
    }
    const textWrap = makeEl('div', 'switch-text');
    textWrap.append(makeEl('b', '', title));
    if (desc) textWrap.append(makeEl('small', '', desc));
    row.append(textWrap, makeSwitch(checked, onChange, title));
    return row;
  }

  function loadNetPrefs() {
    if (!EXT_API?.runtime?.sendMessage) return Promise.resolve();
    return new Promise(resolve => {
      try {
        EXT_API.runtime.sendMessage({ type: 'getNetPrefs' }, resp => {
          if (resp?.ok && resp.prefs) netPrefs = { ...netPrefs, ...resp.prefs };
          resolve();
        });
      } catch {
        resolve();
      }
    });
  }

  function saveNetPrefs(next) {
    netPrefs = { ...netPrefs, ...next };
    try {
      EXT_API?.runtime?.sendMessage?.({ type: 'setNetPrefs', prefs: netPrefs }, () => {});
    } catch {}
  }

  function syncRegionTargets(region) {
    draft.campaignRegion = region;
    const areas = eligibleExpeditions(EXT_CATALOG, draft.playerLevel, region);
    if (areas.length && !areas.some(a => a.id === draft.expeditionAreaId)) {
      draft.expeditionAreaId = areas[0].id;
      draft.expeditionEnemyId = areas[0].enemies[0]?.id || '';
    }
    const dungeons = eligibleDungeons(EXT_CATALOG, draft.playerLevel, region);
    if (dungeons.length && !dungeons.some(d => d.id === draft.dungeonId)) {
      draft.dungeonId = dungeons[0].id;
    }
  }

  function validateDraftPreview() {
    try {
      return { ok: true, config: normalizeExtConfig(draft, EXT_CATALOG) };
    } catch (err) {
      return { ok: false, error: err?.message || 'Configuración no válida.' };
    }
  }

  function closeDashboard() {
    if (onEscHandler) {
      window.removeEventListener('keydown', onEscHandler);
      onEscHandler = null;
    }
    hostEl?.remove();
    hostEl = null;
    window.__GLADIBOT_DASHBOARD_OPEN__ = false;
    window.dispatchEvent(new Event('gladibot:dashboard-closed'));
  }

  function applyDraftAndSave(rerenderFn) {
    const check = validateDraftPreview();
    if (!check.ok) {
      statusBanner = { kind: 'error', text: check.error };
      rerenderFn();
      return;
    }
    try {
      const storageKey = extConfigStorageKey(host, accountName);
      applyHotConfig(BUILD_CONFIG, state, draft, EXT_CATALOG, localStorage, storageKey, log);
      state.blockedMarketSellers = [...new Set(draftSellersText.split(/\r?\n/).map(s => s.trim()).filter(Boolean))];
      save();
      initialSnapshot = JSON.stringify(toInputConfig(BUILD_CONFIG, EXT_CATALOG));
      initialSellersText = draftSellersText;
      if (typeof window.__GLADIBOT_SYNC_PANEL__ === 'function') window.__GLADIBOT_SYNC_PANEL__();
      statusBanner = { kind: 'ok', text: 'Configuración aplicada en vivo y guardada para ' + accountName + '.' };
      rerenderFn();
    } catch (err) {
      statusBanner = { kind: 'error', text: err?.message || 'No se pudo aplicar la configuración.' };
      rerenderFn();
    }
  }

  function openDashboard() {
    if (hostEl) {
      closeDashboard();
      return;
    }
    cloneDraft();
    window.__GLADIBOT_DASHBOARD_OPEN__ = true;
    hostEl = document.createElement('div');
    hostEl.id = 'gladibot-dashboard-host';
    const sRoot = hostEl.attachShadow({ mode: 'open' });
    for (const type of ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mouseup', 'click']) {
      sRoot.addEventListener(type, e => e.stopPropagation());
    }

    const style = document.createElement('style');
    style.textContent = DASHBOARD_STYLE;
    const backdrop = makeEl('div', 'backdrop');
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeDashboard();
    });
    const dialog = makeEl('div', 'dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'Dashboard de configuración');
    backdrop.append(dialog);
    sRoot.append(style, backdrop);
    document.body.append(hostEl);

    onEscHandler = e => {
      if (e.key === 'Escape') closeDashboard();
    };
    window.addEventListener('keydown', onEscHandler);

    async function ensureEventsLoaded(force = false) {
      if (!window.__GLADIBOT_EVENTS__ || eventsState.loading) return;
      if (!force && !eventsState.data) {
        const cached = window.__GLADIBOT_EVENTS__.readCachedEvents();
        if (cached) {
          eventsState = { loading: false, error: '', data: cached };
          if (hostEl && activeTab === 'eventos') render();
          return;
        }
      }
      eventsState = { ...eventsState, loading: true, error: '' };
      if (hostEl && activeTab === 'eventos') render();
      try {
        const data = await window.__GLADIBOT_EVENTS__.fetchForumEvents(force);
        eventsState = {
          loading: false,
          error: data.events?.length || data.threads?.length ? '' : 'No se pudieron leer eventos del foro (revisa permisos o conexión).',
          data,
        };
      } catch {
        eventsState = { loading: false, error: 'Error al consultar el foro oficial.', data: eventsState.data };
      }
      if (hostEl && activeTab === 'eventos') render();
    }

    let renderedTab = null;
    function render() {
      const previousScroll = renderedTab === activeTab ? dialog.querySelector('.scroll')?.scrollTop || 0 : 0;
      const focusedLabel = renderedTab === activeTab ? sRoot.activeElement?.getAttribute('aria-label') : null;
      dialog.replaceChildren();
      const liveLevel = readLiveCharacterLevel(document, draft.playerLevel);
      const hpText = (document.querySelector('#header_values_hp_percent')?.textContent || '—').trim();
      const goldVal = typeof goldBalance === 'function' ? goldBalance() : null;
      const stats = typeof sessionStats === 'function' ? sessionStats() : { wins: 0, losses: 0, combatGold: 0, missionGold: 0 };
      const versionStr = extVersionLabel();

      // Sidebar
      const sidebar = makeEl('aside', 'sidebar');
      const brand = makeEl('div', 'brand');
      const heroUrl = extAssetUrl('assets/gladiator-command-2026.png');
      if (heroUrl) {
        const bgImg = document.createElement('img');
        bgImg.className = 'brand-hero-bg';
        bgImg.src = heroUrl;
        bgImg.alt = '';
        bgImg.onerror = () => bgImg.remove();
        brand.append(bgImg);
      }
      const seal = makeEl('div', 'brand-seal');
      const sealUrl = extAssetUrl('assets/emblem-arena-v2.png');
      if (sealUrl) {
        const sImg = document.createElement('img');
        sImg.src = sealUrl;
        sImg.alt = 'Los Dioses';
        sImg.onerror = () => { sImg.remove(); seal.textContent = '✳'; };
        seal.append(sImg);
      } else {
        seal.textContent = '✳';
      }
      const brandText = makeEl('div', 'brand-text');
      brandText.append(
        makeEl('div', 'brand-name', 'Los Dioses Te Sonríen'),
        makeEl('div', 'brand-meta', `Extensión PC · v${versionStr}`)
      );
      brand.append(seal, brandText);

      const charPill = makeEl('div', 'char-pill');
      const charRow = makeEl('div', 'char-row');
      charRow.append(
        makeEl('span', 'char-name', accountName || 'Sin identificar'),
        makeEl('span', 'badge ' + (captcha() ? 'warn' : ''), captcha() ? 'CAPTCHA' : state.running ? 'Pausado al editar' : 'Pausado')
      );
      charPill.append(charRow, makeEl('div', 'char-sub', `${host.split('.')[0]} · Nv ${liveLevel} · HP ${hpText}`));

      const nav = makeEl('nav', 'nav');
      nav.setAttribute('aria-label', 'Secciones de configuración');
      for (const tab of TABS) {
        const b = makeEl('button', 'nav-btn' + (activeTab === tab.id ? ' active' : ''));
        b.type = 'button';
        if (activeTab === tab.id) b.setAttribute('aria-current', 'page');
        b.append(navIcon(tab.id), makeEl('span', '', tab.label));
        b.onclick = () => {
          activeTab = tab.id;
          render();
          if (tab.id === 'eventos' && !eventsState.data && !eventsState.loading) {
            void ensureEventsLoaded(false);
          }
        };
        nav.append(b);
      }

      const foot = makeEl('div', 'sidebar-foot', 'Sin rubíes ni reducción de tiempo. El bot espera mientras editas y continúa al cerrar si estaba activo.');
      sidebar.append(brand, charPill, nav, foot);

      // Main pane
      const main = makeEl('section', 'main');
      const tabInfo = TABS.find(t => t.id === activeTab) || TABS[0];
      const mainHead = makeEl('header', 'main-head');
      const headText = makeEl('div');
      headText.append(makeEl('div', 'main-title', tabInfo.label), makeEl('div', 'main-desc', tabInfo.desc));
      const closeBtn = makeEl('button', 'close-btn', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Cerrar dashboard');
      closeBtn.onclick = closeDashboard;
      mainHead.append(headText, closeBtn);

      const scroll = makeEl('div', 'scroll');

      if (statusBanner) {
        scroll.append(makeEl('div', 'alert ' + statusBanner.kind, statusBanner.text));
      } else {
        const previewCheck = validateDraftPreview();
        if (!previewCheck.ok) {
          scroll.append(makeEl('div', 'alert error', previewCheck.error));
        }
      }

      if (activeTab === 'resumen') {
        const welcome = makeEl('div', 'welcome');
        const bannerUrl = extAssetUrl('assets/gladiator-command-2026.png');
        if (bannerUrl) {
          const art = document.createElement('img');
          art.className = 'welcome-art'; art.src = bannerUrl; art.alt = '';
          art.onerror = () => art.remove(); welcome.append(art);
        }
        const welcomeCopy = makeEl('div', 'welcome-copy');
        welcomeCopy.append(makeEl('div', 'welcome-eyebrow', 'CENTRO DE MANDO'), makeEl('div', 'welcome-title', 'Tu gladiador, de un vistazo'), makeEl('div', 'welcome-sub', 'Consulta el estado y ajusta tus módulos desde un solo lugar.'));
        welcome.append(welcomeCopy); scroll.append(welcome);
        const kpis = makeEl('div', 'kpi-grid');
        const totalGold = (stats.combatGold || 0) + (stats.missionGold || 0);
        const kpiData = [
          ['Estado del bot', state.running ? 'Ejecutando' : 'Pausado', state.message || 'Listo'],
          ['Oro actual', goldVal != null ? goldVal.toLocaleString('es-ES') : '—', 'Saldo en personaje'],
          ['Sesión', `${stats.wins}V / ${stats.losses}D`, `${totalGold.toLocaleString('es-ES')} oro ganado`],
          ['Puntos PvE', `${(document.querySelector('#expeditionpoints_value')?.textContent || '—').trim()} Exp`, `${(document.querySelector('#dungeonpoints_value')?.textContent || '—').trim()} Maz`],
        ];
        for (const [label, val, sub] of kpiData) {
          const k = makeEl('div', 'kpi');
          k.append(makeEl('div', 'kpi-label', label), makeEl('div', 'kpi-val', val), makeEl('div', 'kpi-sub', sub));
          kpis.append(k);
        }

        const cdCard = makeEl('div', 'card');
        cdCard.append(makeEl('div', 'card-title', 'Tiempos y colas en vivo'));
        const cdStrip = makeEl('div', 'cd-strip');
        const cdSelectors = [
          ['Arena', '#cooldown_bar_arena'],
          ['Circo Turma', '#cooldown_bar_ct'],
          ['Expedición', '#cooldown_bar_expedition'],
          ['Mazmorra', '#cooldown_bar_dungeon'],
        ];
        for (const [label, sel] of cdSelectors) {
          const pill = makeEl('div', 'cd-pill');
          const txt = (document.querySelector(sel)?.textContent || 'No disponible').trim();
          pill.append(makeEl('small', '', label), makeEl('b', '', txt));
          cdStrip.append(pill);
        }
        cdCard.append(cdStrip);

        const ctrlCard = makeEl('div', 'card');
        const ctrlHead = makeEl('div', 'card-head');
        const ctrlText = makeEl('div');
        ctrlText.append(makeEl('div', 'card-title', 'Control rápido de módulos'), makeEl('div', 'card-sub', 'Inicia o pausa el bot y activa sus módulos principales.'));
        const toggleBotBtn = makeEl('button', 'btn ' + (state.running ? '' : 'primary'), state.running ? 'Detener bot' : 'Activar bot');
        toggleBotBtn.type = 'button';
        toggleBotBtn.onclick = () => {
          const panelToggle = document.querySelector('#axel-evento-panel')?.shadowRoot?.querySelector('.toggle');
          if (panelToggle) panelToggle.click();
          render();
        };
        ctrlHead.append(ctrlText, toggleBotBtn);
        ctrlCard.append(ctrlHead);

        const auxiliary = makeEl('button', 'btn', 'Preparar cuenta auxiliar');
        auxiliary.type = 'button';
        auxiliary.onclick = () => {
          for (const key of Object.keys(draft.modules)) draft.modules[key] = false;
          draft.bot24h = false;
          draft.remoteControl = true;
          render();
        };
        ctrlCard.append(auxiliary, makeEl('div', 'card-sub', 'Deja las tareas de juego desactivadas y habilita el control remoto. Guarda y aplica para entrar en espera de órdenes.'));

        const groups = makeEl('div', 'mode-groups');
        groups.setAttribute('aria-label', 'Grupos de funciones');
        for (const [label, keys] of [
          ['Combate', ['arenaCircus', 'missions', 'expedition', 'dungeon']],
          ['Subastas', ['auction']],
          ['Venta de alimentos', ['foodSale']],
          ['Fundición', ['smelting']],
        ]) {
          const enabled = keys.every(key => draft.modules[key] === true);
          const button = makeEl('button', 'mode-group' + (enabled ? ' active' : ''), label + (enabled ? ' · activo' : ' · activar'));
          button.type = 'button'; button.setAttribute('aria-pressed', String(enabled));
          button.onclick = () => {
            for (const key of keys) draft.modules[key] = !enabled;
            if (!enabled && keys.includes('arenaCircus') && !draft.pvp.arena && !draft.pvp.turma) draft.pvp = { arena: true, turma: true };
            render();
          };
          groups.append(button);
        }
        ctrlCard.append(makeEl('div', 'card-sub', 'Combina grupos o ajusta cada función. Guarda los cambios para aplicarlos.'), groups);

        const moduleIcons = { arenaCircus: 'pve', missions: 'eventos', healing: 'mercado', foodMarket: 'mercado', foodSale: 'mercado', expedition: 'pve', dungeon: 'pve', guildGold: 'mercado', smelting: 'forja', repair: 'forja', auction: 'mercado', training: 'mercado' };
        for (const [key, title, desc] of MODULE_META) {
          ctrlCard.append(makeSwitchRow(title, desc, draft.modules[key] === true, val => {
            draft.modules[key] = val;
            if (key === 'foodMarket' && val && !draft.modules.healing) {
              draft.modules.healing = true;
            }
            render();
          }, moduleIcons[key]));
        }

        const logCard = makeEl('div', 'card');
        logCard.append(makeEl('div', 'card-title', 'Actividad reciente'));
        const recentLogs = Array.isArray(state.logs) ? state.logs.slice(0, 6) : [];
        if (recentLogs.length) {
          const lList = makeEl('div', 'log-list');
          for (const item of recentLogs) {
            const row = makeEl('div', 'log-row');
            const tStr = new Date(item.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
            row.append(makeEl('span', 'log-time', tStr), makeEl('span', 'log-msg', item.message));
            lList.append(row);
          }
          logCard.append(lList);
        } else {
          logCard.append(makeEl('p', 'muted', 'Todavía no hay actividad registrada en esta sesión.'));
        }

        scroll.append(kpis, cdCard, ctrlCard, logCard);
      } else if (activeTab === 'pve') {
        const pvpCard = makeEl('div', 'card');
        pvpCard.append(makeEl('div', 'card-title', 'Combate PvP y Misiones'));
        pvpCard.append(makeSwitchRow('Activar módulo Arena / Circo', 'Habilita el bloque de combates contra jugadores.', draft.modules.arenaCircus, val => {
          draft.modules.arenaCircus = val;
          if (val && !draft.pvp.arena && !draft.pvp.turma) draft.pvp = { arena: true, turma: true };
          render();
        }));
        if (draft.modules.arenaCircus) {
          pvpCard.append(makeSwitchRow('Arena Provinciarum', 'Combates individuales.', draft.pvp.arena, val => {
            draft.pvp.arena = val;
            render();
          }));
          pvpCard.append(makeSwitchRow('Circo Turma Provinciarum', 'Combates en equipo con comprobación de participación.', draft.pvp.turma, val => {
            draft.pvp.turma = val;
            render();
          }));
          pvpCard.append(makeSwitchRow('Cazar solo Lista Negra (gestor)', 'Busca adversarios hasta que aparezca un objetivo de la lista negra compartida y no ataca a otros.', draft.pvp.blacklistOnly, val => {
            draft.pvp.blacklistOnly = val;
            render();
          }));
        }
        pvpCard.append(makeSwitchRow('Misiones del Panteón', 'Gestiona misiones durante las esperas.', draft.modules.missions, val => {
          draft.modules.missions = val;
          render();
        }));

        const levelCard = makeEl('div', 'card');
        levelCard.append(makeEl('div', 'card-title', 'Nivel y Región PvE compartida'));
        const fGrid = makeEl('div', 'field-grid');

        const lvlField = makeEl('div', 'field');
        lvlField.append(makeEl('label', '', 'Nivel de catálogo (1–104)'));
        const lvlRow = makeEl('div', 'inline-row');
        const lvlInput = makeEl('input', 'input');
        lvlInput.type = 'number';
        lvlInput.min = '1';
        lvlInput.max = '104';
        lvlInput.style.width = '90px';
        lvlInput.value = String(draft.playerLevel);
        lvlInput.onchange = () => {
          const v = Number(lvlInput.value);
          if (Number.isInteger(v) && v >= 1 && v <= 104) {
            draft.playerLevel = v;
            syncRegionTargets(draft.campaignRegion);
          }
          render();
        };
        const syncLvlBtn = makeEl('button', 'btn', `Usar nivel real (${liveLevel})`);
        syncLvlBtn.type = 'button';
        syncLvlBtn.onclick = () => {
          draft.playerLevel = liveLevel;
          syncRegionTargets(draft.campaignRegion);
          render();
        };
        lvlRow.append(lvlInput, syncLvlBtn);
        lvlField.append(lvlRow);

        const regField = makeEl('div', 'field');
        regField.append(makeEl('label', '', 'Región PvE (expedición y mazmorra)'));
        const regSel = makeEl('select', 'select');
        for (const r of EXT_CATALOG.scope.regions) {
          const opt = document.createElement('option');
          opt.value = r;
          opt.textContent = r;
          if (r === draft.campaignRegion) opt.selected = true;
          regSel.append(opt);
        }
        regSel.onchange = () => {
          syncRegionTargets(regSel.value);
          render();
        };
        regField.append(regSel);
        fGrid.append(lvlField, regField);
        levelCard.append(fGrid);

        // Expedición
        const expCard = makeEl('div', 'card');
        expCard.append(makeSwitchRow('Expedición', 'Ataca automáticamente la posición elegida.', draft.modules.expedition, val => {
          draft.modules.expedition = val;
          syncRegionTargets(draft.campaignRegion);
          render();
        }));
        const areas = eligibleExpeditions(EXT_CATALOG, draft.playerLevel, draft.campaignRegion);
        const lockedAreas = EXT_CATALOG.expeditions.filter(a => a.region === draft.campaignRegion && a.entryLevel > draft.playerLevel);
        if (areas.length) {
          const areaSel = makeEl('select', 'select');
          for (const a of areas) {
            const opt = document.createElement('option');
            opt.value = a.id;
            opt.textContent = `${a.name} (acceso Nv ${a.entryLevel})`;
            if (a.id === draft.expeditionAreaId) opt.selected = true;
            areaSel.append(opt);
          }
          for (const a of lockedAreas) {
            const opt = document.createElement('option');
            opt.value = a.id;
            opt.textContent = `${a.name} · disponible desde nivel ${a.entryLevel}`;
            opt.disabled = true;
            areaSel.append(opt);
          }
          areaSel.onchange = () => {
            draft.expeditionAreaId = areaSel.value;
            const picked = areas.find(a => a.id === areaSel.value) || areas[0];
            draft.expeditionEnemyId = picked.enemies[0]?.id || '';
            render();
          };
          expCard.append(areaSel);

          const chosenArea = areas.find(a => a.id === draft.expeditionAreaId) || areas[0];
          const gallery = makeEl('div', 'gallery');
          for (const enemy of chosenArea.enemies) {
            const btn = makeEl('button', 'pick-card' + (enemy.id === draft.expeditionEnemyId ? ' selected' : ''));
            btn.type = 'button';
            const tw = makeEl('div', 'thumb-wrap');
            if (enemy.image) {
              const img = document.createElement('img');
              img.src = ASSET_BASE + enemy.image;
              img.alt = enemy.name;
              img.loading = 'lazy';
              tw.append(img);
            }
            tw.append(makeEl('span', 'thumb-pos', '#' + enemy.position));
            if (enemy.boss) tw.append(makeEl('span', 'thumb-boss', 'Jefe'));
            btn.append(tw, makeEl('div', 'pick-title', enemy.name), makeEl('div', 'pick-meta', `Nv ${enemy.levelMin}–${enemy.levelMax}`));
            btn.onclick = () => {
              draft.expeditionAreaId = chosenArea.id;
              draft.expeditionEnemyId = enemy.id;
              render();
            };
            gallery.append(btn);
          }
          expCard.append(gallery);
        } else {
          expCard.append(makeEl('p', 'muted', 'No hay zonas desbloqueadas en esta región para el nivel seleccionado.'));
          if (lockedAreas.length) expCard.append(makeEl('p', 'muted', `Próxima: ${lockedAreas[0].name} · nivel ${lockedAreas[0].entryLevel}.`));
        }

        // Mazmorra
        const dungCard = makeEl('div', 'card');
        dungCard.append(makeSwitchRow('Mazmorra', 'Sigue la ruta hacia el jefe y reinicia tras derrotas consecutivas.', draft.modules.dungeon, val => {
          draft.modules.dungeon = val;
          syncRegionTargets(draft.campaignRegion);
          render();
        }));
        const dungeons = eligibleDungeons(EXT_CATALOG, draft.playerLevel, draft.campaignRegion);
        const lockedDungeons = EXT_CATALOG.dungeons.filter(d => d.region === draft.campaignRegion && d.entryLevel > draft.playerLevel);
        if (dungeons.length) {
          const lossField = makeEl('div', 'field');
          lossField.append(makeEl('label', '', 'Derrotas seguidas antes de reiniciar (1–10)'));
          const lossInput = makeEl('input', 'input');
          lossInput.type = 'number';
          lossInput.min = '1';
          lossInput.max = '10';
          lossInput.style.width = '110px';
          lossInput.value = String(draft.dungeonLossLimit ?? 3);
          lossInput.onchange = () => {
            draft.dungeonLossLimit = Number(lossInput.value);
            render();
          };
          lossField.append(lossInput);
          dungCard.append(lossField);

          const dGrid = makeEl('div', 'dungeon-grid');
          for (const d of dungeons) {
            const btn = makeEl('button', 'pick-card d-card' + (d.id === draft.dungeonId ? ' selected' : ''));
            btn.type = 'button';
            const tw = makeEl('div', 'd-thumb');
            if (d.image) {
              const img = document.createElement('img');
              img.src = ASSET_BASE + d.image;
              img.alt = d.boss;
              img.loading = 'lazy';
              tw.append(img);
            }
            const info = makeEl('div');
            const diffLabel = d.difficulty === 'advanced' ? 'Avanzada' : 'Normal';
            info.append(
              makeEl('div', 'pick-title', `${d.name} · ${d.boss}`),
              makeEl('div', 'pick-meta', `${diffLabel} · Nv ${d.entryLevel}+ (${d.levelMin}–${d.levelMax})`)
            );
            btn.append(tw, info);
            btn.onclick = () => {
              draft.dungeonId = d.id;
              render();
            };
            dGrid.append(btn);
          }
          for (const d of lockedDungeons) {
            const btn = makeEl('button', 'pick-card d-card');
            btn.type = 'button';
            btn.disabled = true;
            btn.append(makeEl('div', 'pick-title', d.name), makeEl('div', 'pick-meta', `Disponible desde nivel ${d.entryLevel}`));
            dGrid.append(btn);
          }
          dungCard.append(dGrid);
        } else {
          dungCard.append(makeEl('p', 'muted', 'No hay mazmorras desbloqueadas en esta región para ese nivel.'));
          if (lockedDungeons.length) dungCard.append(makeEl('p', 'muted', `Próxima: ${lockedDungeons[0].name} · nivel ${lockedDungeons[0].entryLevel}.`));
        }

        scroll.append(pvpCard, levelCard, expCard, dungCard);
      } else if (activeTab === 'mercado') {
        const healCard = makeEl('div', 'card');
        healCard.append(makeEl('div', 'card-title', 'Curación y Oro de alianza'));
        healCard.append(makeSwitchRow('Curación y recogida', 'Usa comida al 40 % o menos y mueve utilizables desde paquetes.', draft.modules.healing, val => {
          draft.modules.healing = val;
          if (!val) draft.modules.foodMarket = false;
          render();
        }));
        healCard.append(makeSwitchRow('Comprar comida en la alianza', 'Compra hasta 3 alimentos asequibles si falta comida (necesita curación).', draft.modules.foodMarket, val => {
          draft.modules.foodMarket = val;
          if (val) draft.modules.healing = true;
          render();
        }));
        healCard.append(makeSwitchRow('Paquetes de oro de alianza', 'Compra objetos nivel 1 por >100.000 de oro y los anuncia 24 h.', draft.modules.guildGold, val => {
          draft.modules.guildGold = val;
          render();
        }));

        const sellerCard = makeEl('div', 'card');
        sellerCard.append(makeEl('div', 'card-title', 'Exclusiones de mercado'));
        sellerCard.append(makeSwitchRow('Perfil huggin', 'Excluye automáticamente a FanCarrazera, PrefectAcilius, CarrazeraFan, CurioUmbrius y CassianVesper.', draft.marketProfile === 'huggin', val => {
          draft.marketProfile = val ? 'huggin' : '';
          render();
        }));
        const sField = makeEl('div', 'field');
        sField.append(makeEl('label', '', 'Vendedores excluidos manuales (uno por línea)'));
        const ta = makeEl('textarea', 'textarea');
        ta.value = draftSellersText;
        ta.placeholder = 'NombreExacto1\nNombreExacto2';
        ta.oninput = () => {
          draftSellersText = ta.value;
        };
        sField.append(ta);
        sellerCard.append(sField);

        draft.training = draft.training || { priority: 'cheapest', sellScrolls: true, goldReserve: 2000 };
        const trainCard = makeEl('div', 'card');
        trainCard.append(makeEl('div', 'card-title', 'Entrenamiento de estadísticas'));
        trainCard.append(makeSwitchRow('Entrenar automáticamente', 'Sube estadísticas con oro (nunca rubíes) respetando tu reserva mínima.', draft.modules.training, val => {
          draft.modules.training = val;
          render();
        }, 'mercado'));
        const trGrid = makeEl('div', 'field-grid');
        const trf1 = makeEl('div', 'field');
        trf1.append(makeEl('label', '', 'Prioridad'));
        const trSel = makeEl('select', 'select');
        for (const [val, label] of [
          ['cheapest', 'Estadística más barata'],
          ['balanced', 'Nivel básico más bajo'],
          ['strength', 'Fuerza'],
          ['dexterity', 'Destreza'],
          ['agility', 'Agilidad'],
          ['constitution', 'Constitución'],
          ['charisma', 'Carisma'],
          ['intelligence', 'Inteligencia'],
        ]) {
          const opt = document.createElement('option');
          opt.value = val; opt.textContent = label;
          if (draft.training.priority === val) opt.selected = true;
          trSel.append(opt);
        }
        trSel.onchange = () => { draft.training.priority = trSel.value; };
        trf1.append(trSel);
        const trf2 = makeEl('div', 'field');
        trf2.append(makeEl('label', '', 'Reserva mínima de oro'));
        const trRes = makeEl('input', 'input');
        trRes.type = 'number'; trRes.min = '0'; trRes.step = '500';
        trRes.value = String(draft.training.goldReserve ?? 2000);
        trRes.onchange = () => { draft.training.goldReserve = Number(trRes.value); };
        trf2.append(trRes);
        const trf3 = makeEl('div', 'field');
        trf3.append(makeEl('label', '', 'Objetivo básico (0 = sin límite)'));
        const trTgt = makeEl('input', 'input');
        trTgt.type = 'number'; trTgt.min = '0'; trTgt.max = '999'; trTgt.step = '10';
        trTgt.value = String(draft.training.targetBase ?? 0);
        trTgt.onchange = () => { draft.training.targetBase = Number(trTgt.value); };
        trf3.append(trTgt);
        trGrid.append(trf1, trf2, trf3);
        trainCard.append(trGrid);
        trainCard.append(makeSwitchRow('Priorizar entrenamiento antes de combatir', 'Entrena y vende pergaminos aunque haya combates listos hasta cumplir el objetivo.', draft.training.trainFirst === true, val => {
          draft.training.trainFirst = val;
          render();
        }, 'mercado'));
        trainCard.append(makeSwitchRow('Vender pergaminos si falta oro', 'Rota entre Alquimista, Mercenarios (vender e II), Armero, Herrero, Bienes y Maléfica.', draft.training.sellScrolls !== false, val => {
          draft.training.sellScrolls = val;
          render();
        }, 'mercado'));

        draft.autoSell = draft.autoSell || { categories: [20, 6, 9], maxQuality: '1', goldCap: 0, protectCore: true };
        const asCard = makeEl('div', 'card');
        asCard.append(makeEl('div', 'card-title', 'Autoventa a mercaderes'));
        asCard.append(makeSwitchRow('Autoventa automática en NPCs', 'Saca de baúles/paquetes pergaminos, anillos, amuletos o equipo sobrante y los vende al mercader (protege Core, materiales, naranja y rojo).', draft.modules.autoSell === true, val => {
          draft.modules.autoSell = val;
          render();
        }, 'mercado'));
        const asGrid = makeEl('div', 'field-grid');
        const asf1 = makeEl('div', 'field');
        asf1.append(makeEl('label', '', 'Categorías'));
        const asCatSel = makeEl('select', 'select');
        const curAsCats = Array.isArray(draft.autoSell.categories) && draft.autoSell.categories.length ? draft.autoSell.categories.join(',') : '20,6,9';
        for (const [val, label] of [
          ['20,6,9', 'Pergaminos, anillos y amuletos'],
          ['20', 'Solo pergaminos'],
          ['6,9', 'Solo anillos y amuletos'],
          ['20,6,9,1,2,3,4,5,8', 'Todo equipo y pergaminos vendibles'],
        ]) {
          const opt = document.createElement('option');
          opt.value = val; opt.textContent = label;
          if (curAsCats === val) opt.selected = true;
          asCatSel.append(opt);
        }
        asCatSel.onchange = () => { draft.autoSell.categories = asCatSel.value.split(',').map(Number).filter(Boolean); };
        asf1.append(asCatSel);
        const asf2 = makeEl('div', 'field');
        asf2.append(makeEl('label', '', 'Calidad máxima'));
        const asQSel = makeEl('select', 'select');
        for (const [val, label] of [['-1', 'Solo blanco'], ['0', 'Hasta verde'], ['1', 'Hasta azul'], ['2', 'Hasta lila']]) {
          const opt = document.createElement('option');
          opt.value = val; opt.textContent = label;
          if (String(draft.autoSell.maxQuality ?? '1') === val) opt.selected = true;
          asQSel.append(opt);
        }
        asQSel.onchange = () => { draft.autoSell.maxQuality = asQSel.value; };
        asf2.append(asQSel);
        const asf3 = makeEl('div', 'field');
        asf3.append(makeEl('label', '', 'Tope de oro en mano (0 = sin límite)'));
        const asCapInp = makeEl('input', 'input');
        asCapInp.type = 'number'; asCapInp.min = '0'; asCapInp.step = '50000';
        asCapInp.value = String(draft.autoSell.goldCap ?? 0);
        asCapInp.onchange = () => { draft.autoSell.goldCap = Number(asCapInp.value); };
        asf3.append(asCapInp);
        asGrid.append(asf1, asf2, asf3);
        asCard.append(asGrid);
        asCard.append(makeSwitchRow('Proteger Core y objetos vinculados', 'Evita vender Lucius, Antonius, Gaius, Marcellus, Ichorus, Sebastianus y piezas vinculadas al alma.', draft.autoSell.protectCore !== false, val => {
          draft.autoSell.protectCore = val;
          render();
        }, 'mercado'));

        scroll.append(healCard, trainCard, asCard, sellerCard);
      } else if (activeTab === 'forja') {
        const aucCard = makeEl('div', 'card');
        aucCard.append(makeSwitchRow('Vender alimentos en alianza', 'Prioriza el ciclo de venta y vuelve después a las demás tareas.', draft.modules.foodSale, val => {
          draft.modules.foodSale = val;
          render();
        }));
        if (draft.modules.foodSale) {
          const field = makeEl('div', 'field');
          const label = makeEl('label', '', 'Máximo de anuncios propios');
          const input = makeEl('input', 'input');
          input.type='number'; input.min='1'; input.max='100'; input.step='1';
          input.value=String(draft.foodSaleLimit ?? 10);
          input.onchange=()=>{draft.foodSaleLimit=Number(input.value);};
          field.append(label,input); aucCard.append(field);
        }
        const saleProfile = makeEl('button','btn','Usar perfil de venta');
        saleProfile.type='button';
        saleProfile.onclick=()=>{for(const key of Object.keys(draft.modules)) draft.modules[key]=key==='foodSale';render();};
        aucCard.append(saleProfile);
        aucCard.append(makeSwitchRow('Subastas x5', 'Memoriza cierre x5 y puja sin sobrepujar al equipo.', draft.modules.auction, val => {
          draft.modules.auction = val;
          render();
        }));
        if (draft.modules.auction) {
          aucCard.append(makeSwitchRow('Pujar Antonius / Lucius', 'Equipo para gladiadores y mercenarios.', draft.auction.antoniusLucius, val => {
            draft.auction.antoniusLucius = val;
            render();
          }));
          aucCard.append(makeSwitchRow('Pujar Gaius / Marcellus', 'Equipo para gladiadores y mercenarios. Requiere coordinación local para evitar pujas entre bots.', draft.auction.gaiusMarcellus === true, val => {
            draft.auction.gaiusMarcellus = val;
            render();
          }));
          aucCard.append(makeSwitchRow('Pujar comida / utilizables', 'Compra comida y utilizables hasta el límite fijado.', draft.auction.usableFood, val => {
            draft.auction.usableFood = val;
            render();
          }));
          const aGrid = makeEl('div', 'field-grid');
          const f1 = makeEl('div', 'field');
          f1.append(makeEl('label', '', 'Reserva mínima de oro'));
          const i1 = makeEl('input', 'input');
          i1.type = 'number';
          i1.min = '0';
          i1.step = '5000';
          i1.value = String(draft.auction.goldReserve ?? 50000);
          i1.onchange = () => { draft.auction.goldReserve = Number(i1.value); };
          f1.append(i1);

          const f2 = makeEl('div', 'field');
          f2.append(makeEl('label', '', 'Tope comida en paquetes (0 = sin límite)'));
          const i2 = makeEl('input', 'input');
          i2.type = 'number';
          i2.min = '0';
          i2.max = '100';
          i2.value = String(draft.auction.packageFoodLimit ?? 20);
          i2.onchange = () => { draft.auction.packageFoodLimit = Number(i2.value); };
          f2.append(i2);

          const f3 = makeEl('div', 'field');
          f3.append(makeEl('label', '', 'Máx. pujas utilizables por ciclo (1–20)'));
          const i3 = makeEl('input', 'input');
          i3.type = 'number';
          i3.min = '1';
          i3.max = '20';
          i3.value = String(draft.auction.usableLimit ?? 10);
          i3.onchange = () => { draft.auction.usableLimit = Number(i3.value); };
          f3.append(i3);

          aGrid.append(f1, f2, f3);
          aucCard.append(aGrid);
        }

        const forgeCard = makeEl('div', 'card');
        forgeCard.append(makeEl('div', 'card-title', 'Fundición y Reparación (requiere Crazy Addon)'));
        forgeCard.append(makeSwitchRow('Fundición automática', 'Funde equipo verde/azul en baúl II; protege épicos/bienes de forja.', draft.modules.smelting, val => {
          draft.modules.smelting = val;
          render();
        }));
        if (draft.modules.smelting) {
          const pField = makeEl('div', 'field');
          pField.append(makeEl('label', '', 'Prioridad de fundición'));
          const pSel = makeEl('select', 'select');
          for (const [val, label] of [['crystal', 'Cristal'], ['stamina', 'Tintura de la resistencia'], ['green-blue', 'Equipo verde o azul'], ['scrolls', 'Pergaminos y materiales (prefijos clave)']]) {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = label;
            if (draft.smeltingPriority === val) opt.selected = true;
            pSel.append(opt);
          }
          pSel.onchange = () => { draft.smeltingPriority = pSel.value; };
          pField.append(pSel);
          forgeCard.append(pField);
          forgeCard.append(makeSwitchRow('Fundir también equipo lila', 'Permite fundir equipo púrpura (lila) de paquetes/baúl II; sigue protegiendo Antonius, Lucius, Gaius, Marcellus y reservados.', draft.smeltPurple === true, val => {
            draft.smeltPurple = val;
          }));
          forgeCard.append(makeSwitchRow('Fundir también equipo naranja', 'Permite fundir equipo naranja de paquetes/baúl II; sigue protegiendo Antonius, Lucius, Gaius, Marcellus, Sebastianus y reservados.', draft.smeltOrange === true, val => {
            draft.smeltOrange = val;
          }));
          forgeCard.append(makeSwitchRow('Fundir también equipo rojo', 'Permite fundir equipo rojo de paquetes/baúl II; sigue protegiendo Antonius, Lucius, Gaius, Marcellus, Sebastianus y reservados.', draft.smeltRed === true, val => {
            draft.smeltRed = val;
          }));
        }
        forgeCard.append(makeSwitchRow('Refinar equipo del personaje', 'Repara piezas al 50 % o menos desde baúl III.', draft.modules.repair, val => {
          draft.modules.repair = val;
          render();
        }));

        draft.forge = draft.forge || { prefix: '0', base: '1-1', suffix: '0', name: '(1lvl) Garrote', goldReserve: 2000, maxSlots: 2, maxRuns: 0, storeSalvage: true };
        const smithyCard = makeEl('div', 'card');
        smithyCard.append(makeEl('div', 'card-title', 'Herrería (Forja automática)'));
        smithyCard.append(makeSwitchRow('Forjar objetos en bucle', 'Alquila ranura solo en oro, carga materiales estándar, recoge en Baúl I y nunca gasta rubíes.', draft.modules.forge, val => {
          draft.modules.forge = val;
          render();
        }));
        if (draft.modules.forge) {
          const cat = state.forgeCatalog || {};
          const buildRecipeSelect = (labelText, items, currentVal, fallbackLabel, onChange) => {
            const field = makeEl('div', 'field');
            field.append(makeEl('label', '', labelText));
            const sel = makeEl('select', 'select');
            const list = Array.isArray(items) && items.length ? [...items] : [{ value: currentVal, label: fallbackLabel }];
            if (!list.some(o => String(o.value) === String(currentVal))) {
              list.unshift({ value: String(currentVal), label: fallbackLabel || String(currentVal) });
            }
            for (const item of list) {
              const opt = document.createElement('option');
              opt.value = String(item.value);
              opt.textContent = String(item.label || item.value);
              if (String(item.value) === String(currentVal)) opt.selected = true;
              sel.append(opt);
            }
            sel.onchange = () => {
              const chosen = sel.options[sel.selectedIndex];
              onChange(sel.value, chosen?.textContent || sel.value);
            };
            field.append(sel);
            return field;
          };

          const updateForgeName = () => {
            const pList = Array.isArray(cat.prefixes) ? cat.prefixes : [];
            const bList = Array.isArray(cat.bases) ? cat.bases : [];
            const sList = Array.isArray(cat.suffixes) ? cat.suffixes : [];
            const bLabel = bList.find(o => o.value === draft.forge.base)?.label || draft.forge.name || draft.forge.base;
            const pLabel = pList.find(o => o.value === draft.forge.prefix)?.label || '';
            const sLabel = sList.find(o => o.value === draft.forge.suffix)?.label || '';
            const parts = [pLabel && pLabel !== '-' ? pLabel : '', bLabel, sLabel && sLabel !== '-' ? sLabel : ''].filter(Boolean);
            draft.forge.name = parts.join(' ').slice(0, 100) || '(1lvl) Garrote';
          };

          const fGrid = makeEl('div', 'grid-2');
          fGrid.append(
            buildRecipeSelect('Prefijo', cat.prefixes, draft.forge.prefix, draft.forge.prefix === '0' ? '-' : draft.forge.prefix, val => {
              draft.forge.prefix = val;
              updateForgeName();
            }),
            buildRecipeSelect('Objeto base', cat.bases, draft.forge.base, draft.forge.name || draft.forge.base, (val, label) => {
              draft.forge.base = val;
              draft.forge.name = label;
              updateForgeName();
            }),
            buildRecipeSelect('Sufijo', cat.suffixes, draft.forge.suffix, draft.forge.suffix === '0' ? '-' : draft.forge.suffix, val => {
              draft.forge.suffix = val;
              updateForgeName();
            })
          );

          const qualField = makeEl('div', 'field');
          qualField.append(makeEl('label', '', 'Calidad de materiales'));
          const qualSel = makeEl('select', 'select');
          for (const [val, label] of [['-1', 'Estándar'], ['0', 'Ceres (verde)'], ['1', 'Neptuno (azul)']]) {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = label;
            if (String(draft.forge.quality || '-1') === val) opt.selected = true;
            qualSel.append(opt);
          }
          qualSel.onchange = () => { draft.forge.quality = qualSel.value; };
          qualField.append(qualSel);
          fGrid.append(qualField);

          const resField = makeEl('div', 'field');
          resField.append(makeEl('label', '', 'Reserva mínima de oro'));
          const resIn = makeEl('input', 'input');
          resIn.type = 'number';
          resIn.min = '0';
          resIn.value = String(draft.forge.goldReserve ?? 2000);
          resIn.oninput = () => {
            const v = Number(resIn.value);
            if (Number.isSafeInteger(v) && v >= 0) draft.forge.goldReserve = v;
          };
          resField.append(resIn);
          fGrid.append(resField);

          const slotsField = makeEl('div', 'field');
          slotsField.append(makeEl('label', '', 'Máx. ranuras simultáneas (1–6)'));
          const slotsIn = makeEl('input', 'input');
          slotsIn.type = 'number';
          slotsIn.min = '1';
          slotsIn.max = '6';
          slotsIn.value = String(draft.forge.maxSlots ?? 2);
          slotsIn.oninput = () => {
            const v = Number(slotsIn.value);
            if (Number.isInteger(v) && v >= 1 && v <= 6) draft.forge.maxSlots = v;
          };
          slotsField.append(slotsIn);
          fGrid.append(slotsField);

          const runsField = makeEl('div', 'field');
          runsField.append(makeEl('label', '', 'Límite de tiradas (0 = continuo)'));
          const runsIn = makeEl('input', 'input');
          runsIn.type = 'number';
          runsIn.min = '0';
          runsIn.max = '100';
          runsIn.value = String(draft.forge.maxRuns ?? 0);
          runsIn.oninput = () => {
            const v = Number(runsIn.value);
            if (Number.isInteger(v) && v >= 0 && v <= 100) draft.forge.maxRuns = v;
          };
          runsField.append(runsIn);
          fGrid.append(runsField);

          smithyCard.append(fGrid);
          smithyCard.append(makeSwitchRow('Guardar restos fallidos en Depósito', 'Si falla una forja, envía los restos en paquete y los guarda en Depósito de recursos.', draft.forge.storeSalvage !== false, val => {
            draft.forge.storeSalvage = val;
            render();
          }));

          if (!Array.isArray(cat.bases) || !cat.bases.length) {
            smithyCard.append(makeEl('div', 'card-sub', 'Abre Herrería una vez con el bot activo para cargar automáticamente tus prefijos, objetos base y sufijos disponibles.'));
          }
        }

        draft.guildStorage = draft.guildStorage || { role: 'bot', depositMaterials: true, withdrawMaterials: true, storeInForge: true };
        const gsCard = makeEl('div', 'card');
        gsCard.append(makeEl('div', 'card-title', 'Baúl de la alianza (Puente de materiales y objetos)'));
        gsCard.append(makeSwitchRow('Sincronizar con Baúl de la alianza', 'Los bots depositan materiales (18-*) al baúl y la cuenta main los recoge al Depósito de recursos.', draft.modules.guildStorage, val => {
          draft.modules.guildStorage = val;
          render();
        }));
        if (draft.modules.guildStorage) {
          const rField = makeEl('div', 'field');
          rField.append(makeEl('label', '', 'Rol de esta cuenta'));
          const rSel = makeEl('select', 'select');
          for (const [val, label] of [['bot', 'Bot proveedor (deposita 18-* al baúl)'], ['main', 'Cuenta Main (recoge 18-* al Depósito de recursos)']]) {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = label;
            if (draft.guildStorage.role === val) opt.selected = true;
            rSel.append(opt);
          }
          rSel.onchange = () => { draft.guildStorage.role = rSel.value; render(); };
          rField.append(rSel);
          gsCard.append(rField);
          if (draft.guildStorage.role === 'main') {
            gsCard.append(makeSwitchRow('Guardar materiales recogidos en Depósito de recursos', 'Tras retirar materiales (18-*) del baúl de la alianza, los guarda automáticamente en Herrería.', draft.guildStorage.storeInForge !== false, val => {
              draft.guildStorage.storeInForge = val;
            }));
          }
        }

        scroll.append(aucCard, forgeCard, smithyCard, gsCard);
      } else if (activeTab === 'bot24h') {
        draft.bot24hConfig = draft.bot24hConfig || { minBid: 1, maxBid: 5000, goldReserve: 2000, sellScrolls: true, claimGold: false, categories: [8, 4, 5, 2, 3] };
        const apply24hProfile = (enable24h) => {
          draft.bot24h = enable24h;
          if (enable24h) {
            for (const key of Object.keys(draft.modules)) draft.modules[key] = false;
            draft.modules.smelting = true;
            draft.modules.auction = true;
            draft.smeltFirst = true;
            if (!['scrolls', 'crystal', 'stamina', 'green-blue'].includes(draft.smeltingPriority)) {
              draft.smeltingPriority = 'scrolls';
            }
          }
          try {
            applyHotConfig(BUILD_CONFIG, state, draft, EXT_CATALOG, localStorage, extConfigStorageKey(host, accountName), log);
            state.running = true;
            state.smeltNextAt = 0;
            state.auctionNextCheckAt = 0;
            state.message = enable24h ? 'Bot 24h activo (Subastas baratas + Fundición + Pergaminos).' : 'Modo Bot 24h desactivado; vuelve el flujo normal.';
            save();
            initialSnapshot = JSON.stringify(draft);
            if (typeof window.__GLADIBOT_SYNC_PANEL__ === 'function') window.__GLADIBOT_SYNC_PANEL__();
            statusBanner = { kind: 'ok', text: state.message };
          } catch (err) {
            statusBanner = { kind: 'err', text: String(err?.message || 'No se pudo actualizar Bot 24h.') };
          }
          render();
        };

        const p24Card = makeEl('div', 'card');
        p24Card.append(
          makeEl('div', 'card-title', 'Bot 24h · Subasta barata, Fundición y Pergaminos'),
          makeEl('div', 'card-sub', 'Flujo recortado y exclusivo: sustituye combate/PvE/mercado para pujar los ítems más baratos (Gladiadores y Mercenarios), fundir continuo y vender pergaminos si falta oro.')
        );
        const btnRow = makeEl('div', 'mode-groups');
        const active24Btn = makeEl('button', 'mode-group' + (draft.bot24h ? ' active' : ''), draft.bot24h ? 'Bot 24h activo' : 'Activar Bot 24h ahora');
        active24Btn.type = 'button';
        active24Btn.onclick = () => apply24hProfile(true);

        const normalBtn = makeEl('button', 'mode-group' + (!draft.bot24h ? ' active' : ''), 'Volver a flujo normal');
        normalBtn.type = 'button';
        normalBtn.onclick = () => apply24hProfile(false);
        btnRow.append(active24Btn, normalBtn);
        p24Card.append(btnRow);

        const bGrid = makeEl('div', 'field-grid');
        const mf1 = makeEl('div', 'field');
        mf1.append(makeEl('label', '', 'Puja mínima (oro)'));
        const mi1 = makeEl('input', 'input');
        mi1.type = 'number'; mi1.min = '1'; mi1.step = '50';
        mi1.value = String(draft.bot24hConfig.minBid ?? 1);
        mi1.onchange = () => { draft.bot24hConfig.minBid = Number(mi1.value); };
        mf1.append(mi1);

        const mf2 = makeEl('div', 'field');
        mf2.append(makeEl('label', '', 'Puja máxima (oro)'));
        const mi2 = makeEl('input', 'input');
        mi2.type = 'number'; mi2.min = '1'; mi2.step = '250';
        mi2.value = String(draft.bot24hConfig.maxBid ?? 5000);
        mi2.onchange = () => { draft.bot24hConfig.maxBid = Number(mi2.value); };
        mf2.append(mi2);

        const mf3 = makeEl('div', 'field');
        mf3.append(makeEl('label', '', 'Reserva mínima de oro'));
        const mi3 = makeEl('input', 'input');
        mi3.type = 'number'; mi3.min = '0'; mi3.step = '500';
        mi3.value = String(draft.bot24hConfig.goldReserve ?? 2000);
        mi3.onchange = () => { draft.bot24hConfig.goldReserve = Number(mi3.value); };
        mf3.append(mi3);
        bGrid.append(mf1, mf2, mf3);
        p24Card.append(bGrid);

        p24Card.append(makeSwitchRow('Cobrar oro de paquetes si falta saldo', 'Recoge paquetes de oro (f=14) antes de vender pergaminos.', draft.bot24hConfig.claimGold !== false, val => {
          draft.bot24hConfig.claimGold = val;
          render();
        }, 'mercado'));
        p24Card.append(makeSwitchRow('Vender pergaminos en tiendas NPC', 'Si falta oro, vende pergaminos 1x1 rotando las 7 pestañas válidas (incluido Mercenarios vender e II).', draft.bot24hConfig.sellScrolls !== false, val => {
          draft.bot24hConfig.sellScrolls = val;
          render();
        }, 'mercado'));

        const catRow = makeEl('div', 'mode-groups');
        for (const [catId, catName] of [[8, 'Zapatos'], [4, 'Cascos'], [5, 'Guantes'], [2, 'Escudos'], [3, 'Armaduras']]) {
          const on = Array.isArray(draft.bot24hConfig.categories) && draft.bot24hConfig.categories.includes(catId);
          const cBtn = makeEl('button', 'mode-group' + (on ? ' active' : ''), catName);
          cBtn.type = 'button';
          cBtn.onclick = () => {
            const cur = new Set(Array.isArray(draft.bot24hConfig.categories) ? draft.bot24hConfig.categories : [8, 4, 5, 2, 3]);
            if (cur.has(catId) && cur.size > 1) cur.delete(catId);
            else cur.add(catId);
            draft.bot24hConfig.categories = [...cur];
            render();
          };
          catRow.append(cBtn);
        }
        p24Card.append(makeEl('div', 'card-sub', 'Categorías en Gladiadores y Mercenarios (nivel mínimo, ordenadas de más baratas a más caras):'), catRow);

        const pField24 = makeEl('div', 'field');
        pField24.append(makeEl('label', '', 'Objetivo de fundición 24h'));
        const pSel24 = makeEl('select', 'select');
        for (const [val, label] of [
          ['scrolls', 'Pergaminos y materiales (prefijos clave)'],
          ['green-blue', 'Todo equipo verde / azul'],
          ['crystal', 'Cristal'],
          ['stamina', 'Tintura de la resistencia'],
        ]) {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = label;
          if (draft.smeltingPriority === val) opt.selected = true;
          pSel24.append(opt);
        }
        pSel24.onchange = () => { draft.smeltingPriority = pSel24.value; };
        pField24.append(pSel24);
        p24Card.append(pField24);

        const slotsCard = makeEl('div', 'card');
        const slotsHead = makeEl('div', 'card-head');
        const slotsTitle = makeEl('div');
        slotsTitle.append(
          makeEl('div', 'card-title', 'Huecos de fundición (en vivo)'),
          makeEl('div', 'card-sub', 'Protege automáticamente épicos, rojos, naranjas y piezas Antonius / Lucius.')
        );
        const goSmeltBtn = makeEl('button', 'btn', 'Abrir Fundición');
        goSmeltBtn.type = 'button';
        goSmeltBtn.onclick = () => {
          const sh = new URLSearchParams(location.search).get('sh') || '';
          if (sh) location.assign('/game/index.php?mod=forge&submod=smeltery&sh=' + encodeURIComponent(sh));
        };
        slotsHead.append(slotsTitle, goSmeltBtn);
        slotsCard.append(slotsHead);

        const slots = Array.isArray(state.smeltSlots) ? state.smeltSlots : [];
        if (slots.length) {
          const sGrid = makeEl('div', 'cd-grid');
          for (const s of slots) {
            const tile = makeEl('div', 'cd-item');
            const label = s.status === 'listo' ? 'Listo' : s.status === 'fundiendo' ? (s.timer || 'Fundiendo') : s.status === 'libre' ? 'Libre' : String(s.status || '—');
            tile.append(makeEl('div', 'cd-name', 'Hueco ' + s.slot), makeEl('div', 'cd-val', label));
            sGrid.append(tile);
          }
          slotsCard.append(sGrid);
        } else {
          slotsCard.append(makeEl('p', 'muted', 'Aún no se han leído los huecos. Abre Fundición o activa el bot para escanearlos.'));
        }

        const matsCard = makeEl('div', 'card');
        const matsHead = makeEl('div', 'card-head');
        const matsInfo = makeEl('div');
        const prefixCount = Array.isArray(state.knownScrolls?.prefixes) ? state.knownScrolls.prefixes.length : 0;
        const suffixCount = Array.isArray(state.knownScrolls?.suffixes) ? state.knownScrolls.suffixes.length : 0;
        const matCount = Array.isArray(state.horreumMaterials?.items) ? state.horreumMaterials.items.length : 0;
        matsInfo.append(
          makeEl('div', 'card-title', 'Pergaminos y Horreum'),
          makeEl('div', 'card-sub', state.knownScrolls?.at ? `${prefixCount} prefijos y ${suffixCount} sufijos conocidos · ${matCount} materiales detectados.` : 'Visita Forja y Almacén (Horreum) para actualizar el inventario.')
        );
        const goHorreumBtn = makeEl('button', 'btn', 'Abrir Horreum');
        goHorreumBtn.type = 'button';
        goHorreumBtn.onclick = () => {
          const sh = new URLSearchParams(location.search).get('sh') || '';
          if (sh) location.assign('/game/index.php?mod=forge&submod=storage&sh=' + encodeURIComponent(sh));
        };
        matsHead.append(matsInfo, goHorreumBtn);
        matsCard.append(matsHead);
        if (matCount) {
          const mGrid = makeEl('div', 'cd-grid');
          for (const m of state.horreumMaterials.items.slice(0, 8)) {
            const tile = makeEl('div', 'cd-item');
            tile.append(makeEl('div', 'cd-name', m.name), makeEl('div', 'cd-val', String(m.total)));
            mGrid.append(tile);
          }
          matsCard.append(mGrid);
        }

        scroll.append(p24Card, slotsCard, matsCard);
      } else if (activeTab === 'eventos') {
        const evtHeadCard = makeEl('div', 'card');
        const eRow = makeEl('div', 'card-head');
        const eInfo = makeEl('div');
        const updatedStr = eventsState.data?.at
          ? 'Actualizado: ' + new Date(eventsState.data.at).toLocaleString('es-ES', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
          : 'Sin caché local aún';
        eInfo.append(makeEl('div', 'card-title', 'Microeventos del foro oficial (UTC)'), makeEl('div', 'card-sub', updatedStr));
        const refreshBtn = makeEl('button', 'btn', eventsState.loading ? 'Consultando...' : '↻ Actualizar foro');
        refreshBtn.type = 'button';
        refreshBtn.disabled = eventsState.loading;
        refreshBtn.onclick = () => void ensureEventsLoaded(true);
        eRow.append(eInfo, refreshBtn);
        evtHeadCard.append(eRow);
        if (eventsState.error) evtHeadCard.append(makeEl('div', 'alert error', eventsState.error));
        scroll.append(evtHeadCard);

        const now = Date.now();
        const evts = eventsState.data?.events || [];
        const activeNow = evts.filter(ev => ev.start <= now && ev.end >= now);
        const upcoming = evts.filter(ev => ev.start > now).slice(0, 12);

        if (activeNow.length) {
          const liveCard = makeEl('div', 'card');
          liveCard.append(makeEl('div', 'card-title', 'Activos ahora'));
          for (const ev of activeNow) {
            const ec = makeEl('div', 'event-card live');
            const top = makeEl('div', 'event-top');
            top.append(
              makeEl('span', 'event-dates', `${new Date(ev.start).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} → ${new Date(ev.end).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`),
              makeEl('span', 'badge on', ev.serverClass === 'ALL' ? 'Todos los servidores' : ev.serverClass === 'NEW' ? 'Servidores nuevos' : 'Servidores antiguos')
            );
            const ul = makeEl('ul', 'event-bonuses');
            for (const b of ev.bonuses) ul.append(makeEl('li', '', '• ' + b));
            ec.append(top, ul);
            liveCard.append(ec);
          }
          scroll.append(liveCard);
        }

        const upCard = makeEl('div', 'card');
        upCard.append(makeEl('div', 'card-title', 'Próximos microeventos'));
        if (upcoming.length) {
          for (const ev of upcoming) {
            const ec = makeEl('div', 'event-card');
            const top = makeEl('div', 'event-top');
            top.append(
              makeEl('span', 'event-dates', `${new Date(ev.start).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} → ${new Date(ev.end).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`),
              makeEl('span', 'badge gold', ev.serverClass === 'ALL' ? 'Todos' : ev.serverClass === 'NEW' ? 'Nuevos' : 'Antiguos')
            );
            const ul = makeEl('ul', 'event-bonuses');
            for (const b of ev.bonuses) ul.append(makeEl('li', '', '• ' + b));
            ec.append(top, ul);
            upCard.append(ec);
          }
        } else {
          upCard.append(makeEl('p', 'muted', eventsState.loading ? 'Leyendo hilo de microeventos...' : 'No hay próximos microeventos listados.'));
        }
        scroll.append(upCard);

        const threads = eventsState.data?.threads || [];
        if (threads.length) {
          const newsCard = makeEl('div', 'card');
          newsCard.append(makeEl('div', 'card-title', 'Últimos anuncios del foro'));
          const lList = makeEl('div', 'link-list');
          for (const th of threads.slice(0, 6)) {
            const a = makeEl('a', 'link-item', th.title);
            a.href = th.url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.append(makeEl('span', '', '↗'));
            lList.append(a);
          }
          newsCard.append(lList);
          scroll.append(newsCard);
        }
      } else if (activeTab === 'rivales') {
        const rivCard = makeEl('div', 'card');
        const rHead = makeEl('div', 'card-head');
        const rText = makeEl('div');
        rText.append(
          makeEl('div', 'card-title', 'Historial de rivales en Circo'),
          makeEl('div', 'card-sub', `${state.records?.length || 0} combates registrados en este navegador.`)
        );
        const expBtn = makeEl('button', 'btn', 'Exportar historial JSON');
        expBtn.type = 'button';
        expBtn.disabled = !state.records?.length;
        expBtn.onclick = () => {
          const blob = new Blob([JSON.stringify({ version: 1, records: state.records || [] }, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `historial-rivales-${accountName || 'bot'}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };
        rHead.append(rText, expBtn);
        rivCard.append(rHead);

        const items = typeof rivals === 'function' ? rivals() : [];
        if (items.length && typeof rivalIndex !== 'undefined') {
          rivalIndex.sync(state.records || []);
          for (const r of items) {
            const c = rivalIndex.combat(r);
            const total = c.wins + c.losses;
            const wr = total ? Math.round((c.wins / total) * 100) : null;
            const row = makeEl('div', 'rival-row');
            const left = makeEl('div');
            left.append(makeEl('div', 'rival-name', r.name), makeEl('div', 'rival-meta', `Nivel ${r.rivalLevel} · ${r.server}`));
            const right = makeEl('div', 'rival-stats');
            right.append(
              makeEl('span', 'badge ' + (wr != null && wr >= 60 ? 'on' : wr != null && wr < 40 ? 'warn' : ''), total ? `${c.wins}V / ${c.losses}D (${wr}%)` : 'Sin datos')
            );
            if (c.damage != null) right.append(makeEl('span', 'badge gold', `Daño ~${Math.round(c.damage)}`));
            row.append(left, right);
            rivCard.append(row);
          }
        } else {
          rivCard.append(makeEl('p', 'muted', 'Abre Circo Turma o Circo Provinciarum en el juego para capturar la lista actual de rivales.'));
        }
        scroll.append(rivCard);
      } else {
        const netCard = makeEl('div', 'card');
        netCard.append(makeEl('div', 'card-title', 'Navegador y Red (servicio de extensión)'));
        netCard.append(makeSwitchRow('Auto-recarga en errores 5xx / 404', 'Recarga la pestaña si Gameforge devuelve error de servidor.', netPrefs.autoReload5xx, val => {
          saveNetPrefs({ autoReload5xx: val });
          render();
        }));
        netCard.append(makeSwitchRow('Bloquear anuncios de Gameforge', 'Bloquea ads-delivery.gameforge.com para aligerar páginas.', netPrefs.blockAds, val => {
          saveNetPrefs({ blockAds: val });
          render();
        }));
        netCard.append(makeSwitchRow('Bloquear chat del juego', 'Desactiva el socket de chat para cuentas automatizadas.', netPrefs.blockChat, val => {
          saveNetPrefs({ blockChat: val });
          render();
        }));

        const rcCard = makeEl('div', 'card');
        rcCard.append(makeEl('div', 'card-title', 'Control remoto, Taberna y Chat IA'));
        rcCard.append(makeSwitchRow('Enlazar con gestor-sesiones (127.0.0.1:47631)', 'Envía telemetría local y permite a la IA configurar y controlar el bot desde el chat.', draft.remoteControl, val => {
          draft.remoteControl = val;
          render();
        }));
        rcCard.append(makeSwitchRow('Sincronizar con la Taberna (taberna.yampi.eu)', 'Publica nombre, servidor y nivel del personaje para participar en la taberna compartida.', draft.tabernaSync, val => {
          draft.tabernaSync = val;
          render();
        }));
        rcCard.append(makeSwitchRow('Chat IA de Alianza, Global y correos (taberna.yampi.eu)', 'Responde en roll cuando mencionan @personaje en el chat o envían correos privados.', draft.allianceChat, val => {
          draft.allianceChat = val;
          render();
        }));

        const ioCard = makeEl('div', 'card');
        ioCard.append(makeEl('div', 'card-title', 'Respaldo e importación de configuración'));
        ioCard.append(makeEl('p', 'muted', 'Exporta, importa o restaura los ajustes de este personaje en formato JSON.'));
        const btnRow = makeEl('div', 'inline-row');
        const expBtn = makeEl('button', 'btn', 'Descargar JSON');
        expBtn.type = 'button';
        expBtn.onclick = () => {
          const blob = new Blob([JSON.stringify(toInputConfig(draft, EXT_CATALOG), null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `gladibot-${host.split('.')[0]}-${accountName || 'config'}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json,application/json';
        fileInput.style.display = 'none';
        fileInput.onchange = async () => {
          const file = fileInput.files?.[0];
          if (!file) return;
          try {
            const parsed = JSON.parse(await file.text());
            const merged = mergeConfigPatch(draft, parsed, EXT_CATALOG);
            normalizeExtConfig(merged, EXT_CATALOG);
            draft = merged;
            statusBanner = { kind: 'ok', text: 'JSON importado al borrador. Pulsa "Guardar y aplicar" para activarlo.' };
          } catch (err) {
            statusBanner = { kind: 'error', text: 'JSON no válido: ' + (err?.message || 'revisa el formato') };
          }
          render();
        };
        const impBtn = makeEl('button', 'btn', 'Importar JSON');
        impBtn.type = 'button';
        impBtn.onclick = () => fileInput.click();

        const resetDefBtn = makeEl('button', 'btn danger', 'Restaurar por defecto');
        resetDefBtn.type = 'button';
        resetDefBtn.onclick = () => {
          draft = toInputConfig(DEFAULT_CONFIG, EXT_CATALOG);
          draft.playerLevel = liveLevel;
          syncRegionTargets(draft.campaignRegion);
          statusBanner = { kind: 'ok', text: 'Borrador restaurado a valores por defecto. Pulsa "Guardar y aplicar" para confirmarlo.' };
          render();
        };
        btnRow.append(expBtn, impBtn, fileInput, resetDefBtn);
        ioCard.append(btnRow);

        scroll.append(netCard, rcCard, ioCard);
      }

      const footer = makeEl('footer', 'footer');
      const footNote = makeEl('div', 'footer-note', 'Datos aislados por servidor y personaje.');
      if (hasUnsavedChanges()) {
        footNote.append(makeEl('span', 'badge warn', 'Cambios sin guardar'));
      }
      const fActions = makeEl('div', 'footer-actions');
      const cancelBtn = makeEl('button', 'btn', 'Cerrar');
      cancelBtn.type = 'button';
      cancelBtn.onclick = closeDashboard;
      const saveBtn = makeEl('button', 'btn primary', 'Guardar y aplicar');
      saveBtn.type = 'button';
      saveBtn.onclick = () => applyDraftAndSave(render);
      fActions.append(cancelBtn, saveBtn);
      footer.append(footNote, fActions);

      main.append(mainHead, scroll);
      dialog.append(sidebar, main, footer);
      scroll.scrollTop = previousScroll;
      renderedTab = activeTab;
      if (focusedLabel) [...dialog.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === focusedLabel)?.focus({ preventScroll: true });
    }

    render();
    void loadNetPrefs().then(() => {
      if (hostEl && activeTab === 'sistema') render();
    });
  }

  window.__GLADIBOT_OPEN_DASHBOARD__ = openDashboard;
})();
