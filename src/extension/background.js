const api = typeof browser !== 'undefined' ? browser : chrome;

const DEFAULT_EXT_NET_PREFS = {
  blockAds: false,
  blockChat: false,
  autoReload5xx: true,
};

const RELOAD_COOLDOWN_MS = 20000;
const NET_ERROR_RELOAD_DELAY_MS = 4000;
const MAX_RELOAD_ATTEMPTS = 3;
const tabReloadState = new Map();

function scheduleGameTabReload(tabId, url, delayMs = 1500) {
  if (!cachedPrefs.autoReload5xx) return false;
  if (!Number.isInteger(tabId) || tabId < 0 || !isGladiatusGameUrl(url)) return false;

  const now = Date.now();
  const entry = tabReloadState.get(tabId) || { lastReloadAt: 0, attempts: 0 };
  if (now - entry.lastReloadAt < RELOAD_COOLDOWN_MS || entry.attempts >= MAX_RELOAD_ATTEMPTS) return false;

  entry.attempts += 1;
  entry.lastReloadAt = now;
  tabReloadState.set(tabId, entry);

  setTimeout(() => {
    api.tabs.update(tabId, { url }).catch(() => {});
  }, delayMs);
  return true;
}

let cachedPrefs = { ...DEFAULT_EXT_NET_PREFS };

function isGladiatusGameUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname.endsWith('.gladiatus.gameforge.com') && parsed.pathname.startsWith('/game/index.php');
  } catch {
    return false;
  }
}

async function applyNetRules(prefs) {
  if (!api.declarativeNetRequest?.updateDynamicRules) return;
  const removeRuleIds = [1, 2];
  const addRules = [];
  if (prefs.blockAds) {
    addRules.push({
      id: 1,
      priority: 1,
      action: { type: 'block' },
      condition: {
        urlFilter: 'ads-delivery.gameforge.com',
        resourceTypes: ['script', 'xmlhttprequest', 'image', 'sub_frame', 'other'],
      },
    });
  }
  if (prefs.blockChat) {
    addRules.push({
      id: 2,
      priority: 1,
      action: { type: 'block' },
      condition: {
        urlFilter: '/cdn/chat/socket.io',
        resourceTypes: ['script', 'xmlhttprequest', 'websocket', 'other'],
      },
    });
  }
  try {
    await api.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  } catch {
    // Ignorar si el navegador aún no concede el permiso opcional.
  }
}

if (!api.declarativeNetRequest?.updateDynamicRules && api.webRequest?.onBeforeRequest) {
  api.webRequest.onBeforeRequest.addListener(
    details => {
      const url = details?.url || '';
      if (cachedPrefs.blockAds && url.includes('ads-delivery.gameforge.com')) {
        return { cancel: true };
      }
      if (cachedPrefs.blockChat && url.includes('/cdn/chat/socket.io')) {
        return { cancel: true };
      }
      return {};
    },
    { urls: ['*://ads-delivery.gameforge.com/*', 'https://*.gladiatus.gameforge.com/cdn/chat/socket.io*'] },
    ['blocking']
  );
}

async function loadAndApplyPrefs() {
  try {
    const stored = await api.storage.local.get(['extNetPrefs']);
    cachedPrefs = {
      ...DEFAULT_EXT_NET_PREFS,
      ...(stored?.extNetPrefs && typeof stored.extNetPrefs === 'object' ? stored.extNetPrefs : {}),
    };
  } catch {
    cachedPrefs = { ...DEFAULT_EXT_NET_PREFS };
  }
  await applyNetRules(cachedPrefs);
  return cachedPrefs;
}

api.runtime.onInstalled?.addListener(() => {
  void loadAndApplyPrefs();
});

api.runtime.onStartup?.addListener(() => {
  void loadAndApplyPrefs();
});

void loadAndApplyPrefs();

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'getNetPrefs') {
    loadAndApplyPrefs()
      .then(prefs => sendResponse({ ok: true, prefs }))
      .catch(() => sendResponse({ ok: false, prefs: cachedPrefs }));
    return true;
  }

  if (msg.type === 'setNetPrefs') {
    const next = {
      blockAds: Boolean(msg.prefs?.blockAds),
      blockChat: Boolean(msg.prefs?.blockChat),
      autoReload5xx: msg.prefs?.autoReload5xx !== false,
    };
    cachedPrefs = next;
    api.storage.local
      .set({ extNetPrefs: next })
      .then(() => applyNetRules(next))
      .then(() => sendResponse({ ok: true, prefs: next }))
      .catch(() => sendResponse({ ok: false, prefs: next }));
    return true;
  }

  if (msg.type === 'gldFetch' && typeof msg.url === 'string') {
    let target;
    try {
      target = new URL(msg.url);
    } catch {
      sendResponse({ ok: false });
      return false;
    }
    const allowed =
      target.protocol === 'https:' &&
      (target.hostname === 'forum.gladiatus.gameforge.com' || target.hostname === 'raw.githubusercontent.com');
    if (!allowed) {
      sendResponse({ ok: false, error: 'Origin not allowed' });
      return false;
    }
    fetch(target.href)
      .then(res => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
      .then(html => sendResponse({ ok: true, html }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === 'localApiFetch' && typeof msg.url === 'string') {
    let target;
    try {
      target = new URL(msg.url);
    } catch {
      sendResponse({ ok: false, status: 0, text: '', networkError: true });
      return false;
    }
    const allowed =
      target.protocol === 'http:' &&
      target.hostname === '127.0.0.1' &&
      target.port === '47631' &&
      target.pathname.startsWith('/api/bot/');
    if (!allowed) {
      sendResponse({ ok: false, status: 403, text: '', error: 'Origin not allowed', networkError: false });
      return false;
    }
    const method = msg.method === 'POST' ? 'POST' : 'GET';
    const init = {
      method,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    };
    if (method === 'POST') {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = typeof msg.body === 'string' ? msg.body : JSON.stringify(msg.body ?? {});
    }
    // Forward only the public game hostname derived from the sender tab, never its URL or session query.
    try {
      const source = new URL(sender?.tab?.url || '');
      if (source.protocol === 'https:' && /^s[1-9]\d*-[a-z]{2}\.gladiatus\.gameforge\.com$/i.test(source.hostname) && source.pathname === '/game/index.php') {
        init.headers ||= {};
        init.headers['X-Gladiatus-Server'] = source.hostname.split('.')[0].toLowerCase();
      }
    } catch {}
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      init.signal = AbortSignal.timeout(5000);
    }
    fetch(target.href, init)
      .then(async res => ({
        ok: res.ok,
        status: res.status,
        text: await res.text().catch(() => ''),
        networkError: false,
      }))
      .then(payload => sendResponse(payload))
      .catch(() => sendResponse({ ok: false, status: 0, text: '', networkError: true }));
    return true;
  }

  if (msg.type === 'tabernaFetch' && typeof msg.url === 'string') {
    let target;
    try {
      target = new URL(msg.url);
    } catch {
      sendResponse({ ok: false, status: 0, text: '', networkError: true });
      return false;
    }
    const allowed =
      target.protocol === 'https:' &&
      target.hostname === 'taberna.yampi.eu' &&
      target.pathname.startsWith('/api/');
    if (!allowed) {
      sendResponse({ ok: false, status: 403, text: '', error: 'Origin not allowed', networkError: false });
      return false;
    }
    const method = msg.method === 'POST' ? 'POST' : 'GET';
    const init = {
      method,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    };
    if (method === 'POST') {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = typeof msg.body === 'string' ? msg.body : JSON.stringify(msg.body ?? {});
    }
    try {
      const source = new URL(sender?.tab?.url || '');
      if (source.protocol === 'https:' && /^s[1-9]\d*-[a-z]{2}\.gladiatus\.gameforge\.com$/i.test(source.hostname) && source.pathname === '/game/index.php') {
        init.headers ||= {};
        init.headers['X-Gladiatus-Server'] = source.hostname.split('.')[0].toLowerCase();
      }
    } catch {}
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => { try { ac.abort(); } catch {} }, 18000) : null;
    if (ac) init.signal = ac.signal;
    fetch(target.href, init)
      .then(async res => ({
        ok: res.ok,
        status: res.status,
        text: await res.text().catch(() => ''),
        networkError: false,
      }))
      .then(payload => sendResponse(payload))
      .catch(() => sendResponse({ ok: false, status: 0, text: '', networkError: true }))
      .finally(() => { if (timer) clearTimeout(timer); });
    return true;
  }

  if (msg.type === 'guildGoldConfirmBuy') {
    const offerId = String(msg.offerId || '');
    const storageKey = typeof msg.storageKey === 'string' ? msg.storageKey : '';
    const tabId = sender?.tab?.id;
    if (!isGladiatusGameUrl(sender?.tab?.url || '') || !Number.isInteger(tabId) || !/^\d{1,24}$/.test(offerId) || !storageKey || storageKey.length > 180 || typeof api.scripting?.executeScript !== 'function') {
      sendResponse({ ok: false, uncertain: false, reason: 'El puente de confirmación de página no está disponible.' });
      return false;
    }
    api.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      args: [offerId, storageKey],
      func: (targetOfferId, key) => {
        const findBtn = () => [...document.querySelectorAll('#market_item_table input[name="buy"]')].find(b => {
          const form = b.form;
          if (!form) return false;
          const elems = form.elements ? [...form.elements] : [...form.querySelectorAll('input[name="buyid"]')];
          return elems.some(el => el.name === 'buyid' && String(el.value) === targetOfferId);
        }) || null;
        const button = findBtn();
        if (!button || button.disabled || button.value !== 'Comprar') {
          return { ok: false, uncertain: false, reason: 'Oferta ya no disponible en la página.' };
        }
        const original = window.confirm;
        if (typeof original !== 'function') {
          return { ok: false, uncertain: false, reason: 'Confirmación nativa no disponible.' };
        }
        let confirmed = false;
        let rejected = false;
        let attempted = false;
        const wrapper = message => {
          if (typeof message === 'string' && /^Este objeto está vinculado al alma\s+¿Realmente quieres comprar este objeto\?$/.test(message.trim())) {
            try {
              const parsed = JSON.parse(localStorage.getItem(key) || '{}');
              if (parsed?.goldTx?.stage === 'buy' && parsed.goldTx.offerId === targetOfferId && !parsed.goldTx.rejected) {
                parsed.goldTx.confirmed = true;
                localStorage.setItem(key, JSON.stringify(parsed));
                const verify = JSON.parse(localStorage.getItem(key) || '{}');
                if (verify?.goldTx?.confirmed === true && verify.goldTx.offerId === targetOfferId) {
                  confirmed = true;
                  return true;
                }
              }
            } catch {}
          }
          rejected = true;
          try {
            const parsed = JSON.parse(localStorage.getItem(key) || '{}');
            if (parsed?.goldTx?.offerId === targetOfferId) {
              parsed.goldTx.rejected = true;
              localStorage.setItem(key, JSON.stringify(parsed));
            }
          } catch {}
          return false;
        };
        try {
          window.confirm = wrapper;
          if (window.confirm !== wrapper) {
            return { ok: false, uncertain: false, reason: 'No se pudo instalar la confirmación de página.' };
          }
          attempted = true;
          button.click();
          if (rejected) return { ok: false, uncertain: false, rejected: true, reason: 'Aviso de compra desconocido; operación detenida.' };
          return { ok: true, confirmed };
        } catch {
          return { ok: false, uncertain: attempted, reason: attempted ? 'Compra interrumpida; resultado desconocido.' : 'No se pudo preparar la confirmación.' };
        } finally {
          try { window.confirm = original; } catch {}
        }
      },
    }).then(results => {
      const payload = results?.[0]?.result;
      sendResponse(payload && typeof payload === 'object' ? payload : { ok: false, uncertain: false, reason: 'El puente de confirmación de página no está disponible.' });
    }).catch(() => {
      sendResponse({ ok: false, uncertain: false, reason: 'El puente de confirmación de página no está disponible.' });
    });
    return true;
  }

  return false;
});

api.webRequest?.onHeadersReceived?.addListener(
  details => {
    if (details.type !== 'main_frame') return;
    if (![404, 500, 502, 503, 504].includes(details.statusCode)) return;
    scheduleGameTabReload(details.tabId, details.url, 1500);
  },
  { urls: ['https://*.gladiatus.gameforge.com/game/index.php*'], types: ['main_frame'] }
);

api.webRequest?.onErrorOccurred?.addListener(
  details => {
    if (details.type !== 'main_frame') return;
    if (/abort/i.test(String(details.error || ''))) return;
    scheduleGameTabReload(details.tabId, details.url, NET_ERROR_RELOAD_DELAY_MS);
  },
  { urls: ['https://*.gladiatus.gameforge.com/game/index.php*'], types: ['main_frame'] }
);

api.tabs?.onUpdated?.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && isGladiatusGameUrl(tab?.url || '')) {
    const entry = tabReloadState.get(tabId);
    if (entry && Date.now() - entry.lastReloadAt > RELOAD_COOLDOWN_MS) {
      tabReloadState.delete(tabId);
    }
  }
});

api.tabs?.onRemoved?.addListener(tabId => {
  tabReloadState.delete(tabId);
});
