import { DEFAULT_CONFIG, normalizeBuildConfig } from './build-config.mjs';

export const EXTENSION_ID = 'los-dioses-bot@gladibot.yampi.eu';
export const EXTENSION_VERSION = '0.12.329';
export const EXTENSION_UPDATE_URL = 'https://gladibot.yampi.eu/los-dioses-te-sonrien/extension/updates.json';
export const EXTENSION_XPI_URL = 'https://gladibot.yampi.eu/los-dioses-te-sonrien/extension/los-dioses-te-sonrien.xpi';

function assertReplace(source, target, replacement, label) {
  if (!source.includes(target)) {
    throw new Error(`No se encontró el punto de inserción esperado para la extensión: ${label}`);
  }
  return source.replace(target, replacement);
}

export function extractExtensionVersion(bootstrapSource) {
  const match = bootstrapSource.match(/^\/\/\s*@version\s+(\S+)/m);
  if (!match) throw new Error('No se encontró @version en 00-bootstrap.js.');
  return match[1];
}

export function stripExportBuildConfig(buildConfigSource) {
  return buildConfigSource
    .replace(/export\s+function\s+buildUserscript[\s\S]*$/m, '')
    .replace(/\bexport\s+(const|function)\s+/g, '$1 ');
}

export function buildExtensionContentScript({
  fragments,
  catalog,
  buildConfigSource,
  runtimeConfigSource,
  eventsCalendarSource = '',
  dashboardThemeSource,
  dashboardSource,
  recorderSource = '',
  extensionVersion = EXTENSION_VERSION,
}) {
  if (!Array.isArray(fragments) || fragments.length !== 8 || fragments.some(f => typeof f !== 'string')) {
    throw new TypeError('Se necesitan los ocho módulos de código en el orden de compilación.');
  }

  const defaultExtConfig = normalizeBuildConfig({ ...DEFAULT_CONFIG, tabernaSync: false, allianceChat: false }, catalog);
  defaultExtConfig.tabernaSync = false;
  defaultExtConfig.allianceChat = false;

  const catalogLiteral = JSON.stringify(catalog);
  const sharedConfigHelpers = [
    stripExportBuildConfig(buildConfigSource),
    `const EXT_CATALOG = ${catalogLiteral};`,
    runtimeConfigSource,
  ].join('\n');

  let boot = fragments[0].replace(/\r\n/g, '\n');
  boot = assertReplace(
    boot,
    'const BUILD_CONFIG = Object.freeze(__BUILD_CONFIG__);',
    `const BUILD_CONFIG = JSON.parse(JSON.stringify(${JSON.stringify(defaultExtConfig)}));`,
    'BUILD_CONFIG en 00-bootstrap.js'
  );
  boot = assertReplace(
    boot,
    `    if (!navigator.locks || !window.isSecureContext) {
      showWaiting('Bot detenido: este navegador no permite proteger los datos entre pestañas.');
      return;
    }
    if (betaWantsControl()) {showWaiting('Beta activa o esperando control; el bot principal reanudará después.');setTimeout(acquireOwner,3000);return;}
    const lockName = 'axelbot.evento.owner.' + encodeURIComponent(accountName.normalize('NFKC').toLocaleLowerCase());
    navigator.locks.request(lockName, {mode:'exclusive', ifAvailable:true}, lock => {
      if (!lock) {
        showWaiting('Otra pestaña controla Axelbot. Esperando para evitar sobrescribir datos.');
        setTimeout(acquireOwner, 3000);
        return;
      }
      if (betaWantsControl()) {showWaiting('Beta esperando control.');setTimeout(acquireOwner,3000);return;}
      waitingNotice?.remove();
      ownerActive = true;
      try { if (!ownerStarted) { startBot(); ownerStarted=true; } } catch (error) {
        ownerActive = false;
        document.querySelector('#axel-evento-panel')?.remove();
        const kind = /^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
        showWaiting('Error al iniciar el panel (' + kind + '). El bot no está activo; revisa la consola.');
        console.error('[Los Dioses Te Sonríen] Error al iniciar el panel:', kind);
        return;
      }
      return new Promise(resolve => {
        let done=false; const finish=()=>{if(done)return;done=true;clearInterval(check);ownerRelease=null;ownerActive=false;resolve();};
        ownerRelease=finish;
        const check=setInterval(()=>{if(betaWantsControl() && ownerCanYield()) {showWaiting('Beta activa; el bot principal reanudará al terminar.');finish();setTimeout(acquireOwner,3000);}},1000);
        window.addEventListener('pagehide',finish,{once:true});
      });
    }).catch(error => { ownerActive = false; const kind = /^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error'; showWaiting('Error del bloqueo (' + kind + '). El bot no está activo.'); });`,
    `    if (!window.isSecureContext) {
      showWaiting('Bot detenido: este navegador no permite proteger los datos entre pestañas.');
      return;
    }
    if (betaWantsControl()) {showWaiting('Beta activa o esperando control; el bot principal reanudará después.');setTimeout(acquireOwner,3000);return;}
    const lockName = 'axelbot.evento.owner.' + encodeURIComponent(accountName.normalize('NFKC').toLocaleLowerCase());
    const extLockKey = 'gladibot.extLock.v1.' + lockName;
    const extOwnerId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
    const readLock = () => {
      try { return JSON.parse(localStorage.getItem(extLockKey) || 'null'); } catch { return null; }
    };
    const currentLock = readLock();
    if (currentLock && currentLock.id !== extOwnerId && Number(currentLock.until) > Date.now()) {
      showWaiting('Otra pestaña controla Axelbot. Esperando para evitar sobrescribir datos.');
      setTimeout(acquireOwner, 3000);
      return;
    }
    try {
      localStorage.setItem(extLockKey, JSON.stringify({ id: extOwnerId, until: Date.now() + 5000 }));
    } catch {
      showWaiting('Error del bloqueo (StorageError). El bot no está activo.');
      return;
    }
    if (readLock()?.id !== extOwnerId) {
      showWaiting('Otra pestaña controla Axelbot. Esperando para evitar sobrescribir datos.');
      setTimeout(acquireOwner, 3000);
      return;
    }
    waitingNotice?.remove();
    ownerActive = true;
    try { if (!ownerStarted) { startBot(); ownerStarted=true; } } catch (error) {
      ownerActive = false;
      try { if (readLock()?.id === extOwnerId) localStorage.removeItem(extLockKey); } catch {}
      document.querySelector('#axel-evento-panel')?.remove();
      const kind = /^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
      showWaiting('Error al iniciar el panel (' + kind + '). El bot no está activo; revisa la consola.');
      console.error('[Los Dioses Te Sonríen] Error al iniciar el panel:', kind);
      return;
    }
    let done=false;
    const finish=()=>{
      if(done)return;
      done=true;
      clearInterval(check);
      ownerRelease=null;
      ownerActive=false;
      try { if (readLock()?.id === extOwnerId) localStorage.removeItem(extLockKey); } catch {}
    };
    ownerRelease=finish;
    const check=setInterval(()=>{
      if (betaWantsControl() && ownerCanYield()) {
        showWaiting('Beta activa; el bot principal reanudará al terminar.');
        finish();
        setTimeout(acquireOwner,3000);
        return;
      }
      const holder = readLock();
      if (holder && holder.id !== extOwnerId && Number(holder.until) > Date.now()) {
        showWaiting('Otra pestaña controla Axelbot. Esperando para evitar sobrescribir datos.');
        finish();
        setTimeout(acquireOwner,3000);
        return;
      }
      try { localStorage.setItem(extLockKey, JSON.stringify({ id: extOwnerId, until: Date.now() + 5000 })); } catch {}
    },1000);
    window.addEventListener('pagehide',finish,{once:true});`,
    'bloqueo entre pestañas en 00-bootstrap.js'
  );

  let core = fragments[1].replace(/\r\n/g, '\n');
  core = assertReplace(
    core,
    '  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { state = {}; }',
    `  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { state = {}; }
  ${sharedConfigHelpers}
  {
    const __extLoaded = loadExtConfig(localStorage, extConfigStorageKey(host, accountName), BUILD_CONFIG, EXT_CATALOG);
    for (const __k of Object.keys(BUILD_CONFIG)) delete BUILD_CONFIG[__k];
    Object.assign(BUILD_CONFIG, __extLoaded);
    if (__extLoaded?.__preservedInput) attachPreservedInput(BUILD_CONFIG, __extLoaded.__preservedInput);
  }`,
    'hidratación de configuración en 10-core-and-missions.js'
  );

  let panel = fragments[7].replace(/\r\n/g, '\n');
  panel = assertReplace(
    panel,
    '  if (BUILD_CONFIG.remoteControl === true) {',
    `  let __extRcCard = null;
  let __extSyncRemoteNow = null;
  if (true) {`,
    'bloque remoteControl en 60-panel.js'
  );
  panel = assertReplace(
    panel,
    "    const remoteApiBase = 'http://127.0.0.1:47631';",
    `    const remoteApiBase = 'http://127.0.0.1:47631';
    async function __extBotFetch(url, options) {
      try {
        const boundedReply = String(url).includes('/api/bot/heartbeat') || String(url).includes('/api/bot/commands/');
        const waitForReply = async promise => {
          if (!boundedReply) return promise;
          let timer;
          try {
            return await Promise.race([promise, new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error('Tiempo de espera del enlace remoto agotado.')), 8000);
            })]);
          } finally { clearTimeout(timer); }
        };
        let resp = null;
        if (typeof browser !== 'undefined' && browser?.runtime?.sendMessage) {
          resp = await waitForReply(browser.runtime.sendMessage({
            type: 'localApiFetch',
            url,
            method: options?.method || 'GET',
            body: options?.body ?? null,
          }));
        } else if (typeof chrome !== 'undefined' && chrome?.runtime?.sendMessage) {
          resp = await waitForReply(new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(
              { type: 'localApiFetch', url, method: options?.method || 'GET', body: options?.body ?? null },
              r => {
                if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
                resolve(r);
              }
            );
          }));
        } else {
          return fetch(url, options);
        }
        if (!resp || resp.networkError === true) throw new Error('Gestor local no detectado.');
        return {
          ok: Boolean(resp.ok),
          status: Number(resp.status || 0),
          async json() { return JSON.parse(resp.text || '{}'); },
          async text() { return String(resp.text || ''); },
        };
      } catch (err) {
        if (typeof browser === 'undefined' && typeof chrome === 'undefined') return fetch(url, options);
        throw err;
      }
    }`,
    'relay localApiFetch en 60-panel.js'
  );
  panel = panel.replace(/await fetch\(`\$\{remoteApiBase\}/g, 'await __extBotFetch(`${remoteApiBase}');
  panel = assertReplace(
    panel,
    '    setInterval(() => { void sendRemoteHeartbeat(); }, 20000);',
    `    __extSyncRemoteNow = () => {
      if (remoteCfg.enabled) {
        void sendRemoteHeartbeat();
        void pollRemoteCommands();
      }
    };
    ${recorderSource.replace(/^export\s+/gm, '')}
    let __learningBusy = false;
    const __learningStatus = document.createElement('p');
    __learningStatus.className = 'small';
    __learningStatus.textContent = 'Grabación: esperando una campaña vinculada.';
    rcCard.append(__learningStatus);
    async function __learningTick() {
      if (__learningBusy || !remoteCfg.enabled || !ownerActive || !verified() || !remoteIdentityVisible()) return;
      __learningBusy = true;
      try {
        const q = new URLSearchParams({ target: remoteCfg.botId, server: host.split('.')[0], character: accountName });
        const response = await __extBotFetch(remoteApiBase + '/api/bot/learning/context?' + q.toString(), { method: 'GET' });
        if (!response.ok) { __learningStatus.textContent = 'Grabación detenida o personaje sin vincular.'; return; }
        const context = await response.json();
        context.character = accountName;
        const recorder = createPassiveRecorder({ document, storage: localStorage, context, profile: remoteCfg.botId,
          now: () => Date.now(), newId: () => crypto.randomUUID(),
          transport: async body => {
            const result = await __extBotFetch(remoteApiBase + '/api/bot/learning/events', { method: 'POST', body: JSON.stringify(body) });
            return { ok: result.ok };
          },
        });
        const outcome = await recorder.capture();
        __learningStatus.textContent = outcome.status === 'saved' ? 'Grabación activa: observación guardada.' : 'Grabación pendiente: ' + outcome.status;
      } catch { __learningStatus.textContent = 'Grabación pendiente: gestor o almacenamiento no disponible.'; }
      finally { __learningBusy = false; }
    }
    if (typeof createPassiveRecorder === 'function') { setTimeout(() => { void __learningTick(); }, 1500); setInterval(() => { void __learningTick(); }, 60000); }
    setInterval(() => { void sendRemoteHeartbeat(); }, 20000);`,
    'sync remoto inmediato en 60-panel.js'
  );
  panel = assertReplace(
    panel,
    "    root.querySelector('.actions').after(rcCard);",
    "    __extRcCard = rcCard;\n    rcCard.hidden = BUILD_CONFIG.remoteControl !== true;\n    root.querySelector('.actions').after(rcCard);",
    'rcCard en 60-panel.js'
  );
  panel = assertReplace(
    panel,
    '    async function sendOverviewSnapshot(force = false) {',
    '    async function sendOverviewSnapshot(force = false) {\n      if (BUILD_CONFIG.remoteControl !== true) return;',
    'sendOverviewSnapshot guard'
  );
  panel = assertReplace(
    panel,
    '    function runRemoteScanStep() {',
    '    function runRemoteScanStep() {\n      if (BUILD_CONFIG.remoteControl !== true) return false;',
    'runRemoteScanStep guard'
  );
  panel = assertReplace(
    panel,
    '    async function sendRemoteHeartbeat() {',
    '    async function sendRemoteHeartbeat() {\n      if (BUILD_CONFIG.remoteControl !== true) return;',
    'sendRemoteHeartbeat guard'
  );
  panel = assertReplace(
    panel,
    '    async function pollRemoteCommands() {',
    '    async function pollRemoteCommands() {\n      if (BUILD_CONFIG.remoteControl !== true) return;',
    'pollRemoteCommands guard'
  );
  panel = assertReplace(
    panel,
    '<button class="tab" data-tab="log">Actividad</button></nav>',
    '<button class="tab" data-tab="log">Actividad</button><button class="tab" data-tab="bot24h">Bot 24h</button></nav>',
    'pestaña bot24h en nav de 60-panel.js'
  );
  panel = assertReplace(
    panel,
    "    } else if (tabName === 'log') {",
    `    } else if (tabName === 'bot24h') {
      const is24hActive = BUILD_CONFIG.bot24h === true;
      const cfg24 = BUILD_CONFIG.bot24hConfig || { minBid: 1, maxBid: 5000, goldReserve: 2000 };
      content.append(
        textElement('div', 'sectionlabel', 'Bot 24h · Subasta barata + Fundición'),
        textElement('p', 'small', is24hActive ? ('Modo 24h activo (' + cfg24.minBid + '–' + cfg24.maxBid + ' oro · cascos, guantes, zapatos, escudos, armaduras + fundición + venta de pergaminos).') : 'Activa el flujo exclusivo de 24h: sustituye combate/PvE por pujas baratas en Gladiadores/Mercenarios, fundición continua y venta de pergaminos.')
      );
      const set24hMode = (enable) => {
        if (!ownerActive || !verified() || captcha()) return stop('Abre Visión general y comprueba que no haya CAPTCHA.');
        const base = toInputConfig(BUILD_CONFIG, EXT_CATALOG);
        base.bot24h = enable;
        if (enable) {
          for (const k of Object.keys(base.modules)) base.modules[k] = false;
          base.modules.smelting = true;
          base.modules.auction = true;
          base.smeltFirst = true;
          if (!['scrolls', 'crystal', 'stamina', 'green-blue'].includes(base.smeltingPriority)) base.smeltingPriority = 'scrolls';
        }
        applyHotConfig(BUILD_CONFIG, state, base, EXT_CATALOG, localStorage, extConfigStorageKey(host, accountName), log);
        state.running = true;
        state.lastNavigationAt = 0;
        state.smeltNextAt = 0;
        state.auctionNextCheckAt = 0;
        state.message = enable ? 'Bot 24h activo (Subastas baratas + Fundición + Pergaminos).' : 'Modo Bot 24h desactivado.';
        log(state.message, 'success');
        save();
        contentKey = '';
        if (typeof window.__GLADIBOT_SYNC_PANEL__ === 'function') window.__GLADIBOT_SYNC_PANEL__();
        setTimeout(combatTick, 250);
      };
      const b1 = textElement('button', 'btn ' + (is24hActive ? '' : 'primary'), is24hActive ? 'Bot 24h activo (reiniciar ciclo)' : 'Activar Bot 24h ahora');
      b1.onclick = () => set24hMode(true);
      if (is24hActive) {
        const bOff = textElement('button', 'btn', 'Salir de Bot 24h (flujo normal)');
        bOff.onclick = () => set24hMode(false);
        content.append(b1, bOff);
      } else {
        content.append(b1);
      }
      const bDash = textElement('button', 'btn', 'Configurar min/máx y categorías');
      bDash.onclick = () => window.__GLADIBOT_OPEN_DASHBOARD__?.('bot24h');
      content.append(bDash);
      const slots = Array.isArray(state.smeltSlots) ? state.smeltSlots : [];
      if (slots.length) {
        content.append(textElement('div', 'sectionlabel', 'Huecos de fundición'));
        for (const s of slots) {
          const st = s.status === 'listo' ? 'Listo para guardar' : s.status === 'fundiendo' ? (s.timer || 'Fundiendo') : s.status === 'libre' ? 'Libre' : String(s.status || '—');
          content.append(textElement('div', 'card small', 'Hueco ' + s.slot + ': ' + st));
        }
      }
    } else if (tabName === 'log') {`,
    'contenido bot24h en 60-panel.js'
  );
  panel = assertReplace(
    panel,
    "            botVersion: '0.12.281',",
    `            botVersion: 'ext-${extensionVersion}',\n            config: toInputConfig(BUILD_CONFIG, EXT_CATALOG),`,
    'telemetría de config y versión en heartbeat'
  );
  panel = assertReplace(
    panel,
    "          } else {\n            await ackRemoteCommand(cmd.id, false, 'Acción no soportada en el navegador.');\n          }",
    `          } else if (cmd.action === 'configure' || cmd.action === 'configure_extension') {
            try {
              if (cmd.action === 'configure_extension' && (cmd.params?.character !== accountName || cmd.params?.server !== host.split('.')[0])) throw new Error('El personaje o servidor ya no coincide.');
              const patch = cmd.action === 'configure_extension' ? cmd.params?.patch : cmd.params;
              if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Configuración no válida.');
              const merged = mergeConfigPatch(BUILD_CONFIG, patch, EXT_CATALOG);
              applyHotConfig(BUILD_CONFIG, state, merged, EXT_CATALOG, localStorage, extConfigStorageKey(host, accountName), log);
              if (typeof patch.running === 'boolean') {
                state.running = patch.running;
                state.message = patch.running ? 'Configuración aplicada y bot reanudado.' : 'Configuración aplicada y bot pausado.';
                save(); renderStatus();
                if (patch.running) combatTick();
              }
              if (Array.isArray(patch.blockedMarketSellers)) {
                state.blockedMarketSellers = [...new Set(patch.blockedMarketSellers.map(s => String(s || '').trim()).filter(Boolean))];
                save();
              }
              if (typeof window.__GLADIBOT_SYNC_PANEL__ === 'function') window.__GLADIBOT_SYNC_PANEL__();
              if (typeof window.__GLADIBOT_SYNC_TABERNA_RUNTIME__ === 'function') window.__GLADIBOT_SYNC_TABERNA_RUNTIME__();
              await ackRemoteCommand(cmd.id, true, 'Configuración aplicada por telemetría.');
            } catch (cfgErr) {
              await ackRemoteCommand(cmd.id, false, String(cfgErr?.message || 'Configuración no válida.'));
            }
          } else {
            await ackRemoteCommand(cmd.id, false, 'Acción no soportada en el navegador.');
          }`,
    'comando remoto configure en 60-panel.js'
  );
  panel = assertReplace(
    panel,
    '  captureRivals(); renderStatus(); setTimeout(combatTick, 250);',
    `  const __extDashHeadBtn = document.createElement('button');
  __extDashHeadBtn.className = 'min';
  __extDashHeadBtn.type = 'button';
  __extDashHeadBtn.textContent = '⚙';
  __extDashHeadBtn.title = 'Abrir Dashboard de configuración';
  __extDashHeadBtn.setAttribute('aria-label', 'Abrir Dashboard de configuración');
  __extDashHeadBtn.onclick = () => window.__GLADIBOT_OPEN_DASHBOARD__?.();
  $('.min').before(__extDashHeadBtn);

  const __extDashActionBtn = document.createElement('button');
  __extDashActionBtn.className = 'btn';
  __extDashActionBtn.type = 'button';
  __extDashActionBtn.textContent = '⚙ Configurar';
  __extDashActionBtn.onclick = () => window.__GLADIBOT_OPEN_DASHBOARD__?.();
  $('.actions').append(__extDashActionBtn);

  window.__GLADIBOT_SYNC_PANEL__ = () => {
    $('.subtitle').textContent = accountName + ' · ' + host.split('.')[0] + ' · ' + Object.entries(BUILD_CONFIG.modules).filter(([,enabled])=>enabled).map(([name])=>name).join(', ');
    if (__extRcCard) __extRcCard.hidden = BUILD_CONFIG.remoteControl !== true;
    if (BUILD_CONFIG.remoteControl === true && typeof __extSyncRemoteNow === 'function') __extSyncRemoteNow();
    contentKey = '';
    renderStatus();
  };
  ${eventsCalendarSource}
  ${dashboardThemeSource}
  ${dashboardSource}
  captureRivals(); renderStatus(); setTimeout(combatTick, 250);`,
    'montaje del dashboard en 60-panel.js'
  );

  const output = [boot, core, fragments[2], fragments[3], fragments[4], fragments[5], fragments[6], panel].join('\n');
  if (output.includes('__BUILD_CONFIG__')) {
    throw new Error('Quedó un marcador __BUILD_CONFIG__ sin resolver en la extensión.');
  }
  return output;
}

export function buildExtensionManifests(version) {
  const icons = {
    16: 'icons/icon-16.png',
    32: 'icons/icon-32.png',
    48: 'icons/icon-48.png',
    128: 'icons/icon-128.png',
  };
  const hostUrls = [
    'https://*.gladiatus.gameforge.com/*',
    '*://ads-delivery.gameforge.com/*',
    'https://forum.gladiatus.gameforge.com/*',
    'https://raw.githubusercontent.com/*',
    'https://taberna.yampi.eu/*',
    'http://127.0.0.1:47631/*',
  ];
  const contentScripts = [
    {
      matches: ['https://*.gladiatus.gameforge.com/game/index.php*'],
      js: ['content-bot.js'],
      run_at: 'document_idle',
    },
  ];
  const baseInfo = {
    name: 'Los Dioses Te Sonríen · Bot Gladiatus',
    short_name: 'Los Dioses Bot',
    version,
    description: 'Asistente configurable para Gladiatus con Dashboard integrado en el juego.',
    icons,
    content_scripts: contentScripts,
  };

  const chromeManifest = {
    manifest_version: 3,
    ...baseInfo,
    action: {
      default_title: 'Los Dioses Te Sonríen',
      default_popup: 'popup.html',
      default_icon: icons,
    },
    permissions: ['storage', 'tabs', 'scripting', 'declarativeNetRequest', 'webRequest'],
    host_permissions: hostUrls,
    web_accessible_resources: [
      {
        matches: ['https://*.gladiatus.gameforge.com/*'],
        resources: ['assets/*.png', 'icons/*.png'],
      },
    ],
    background: {
      service_worker: 'background.js',
    },
  };

  // Firefox MV2 concede permisos de host automáticamente al instalar/activar (evita origins: [] de MV3).
  const firefoxManifest = {
    manifest_version: 2,
    ...baseInfo,
    browser_action: {
      default_title: 'Los Dioses Te Sonríen',
      default_popup: 'popup.html',
      default_icon: icons,
    },
    permissions: ['storage', 'tabs', 'webRequest', 'webRequestBlocking', ...hostUrls],
    web_accessible_resources: ['assets/*.png', 'icons/*.png'],
    background: {
      scripts: ['background.js'],
    },
    browser_specific_settings: {
      gecko: {
        id: EXTENSION_ID,
        strict_min_version: '140.0',
        update_url: EXTENSION_UPDATE_URL,
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  };

  return { chromeManifest, firefoxManifest };
}

export function buildUpdatesJson(version, updateLink = EXTENSION_XPI_URL, updateHash = null) {
  const entry = { version, update_link: updateLink };
  if (updateHash) entry.update_hash = updateHash;
  return {
    addons: {
      [EXTENSION_ID]: {
        updates: [entry],
      },
    },
  };
}

// Generador ZIP estándar sin dependencias externas (método Store = 0) válido para Firefox/Chrome/AMO.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name.replace(/\\/g, '/'), 'utf8');
    const dataBuf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, dataBuf);
    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, end]);
}
