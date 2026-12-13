const api = typeof browser !== 'undefined' ? browser : chrome;

const DEFAULT_EXT_NET_PREFS = {
  blockAds: false,
  blockChat: false,
  autoReload5xx: true,
};

const RELOAD_COOLDOWN_MS = 20000;
const MAX_RELOAD_ATTEMPTS = 3;
const tabReloadState = new Map();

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

  return false;
});

api.webRequest?.onHeadersReceived?.addListener(
  details => {
    if (!cachedPrefs.autoReload5xx) return;
    if (details.type !== 'main_frame') return;
    if (![404, 500, 502, 503, 504].includes(details.statusCode)) return;
    if (!isGladiatusGameUrl(details.url)) return;

    const now = Date.now();
    const entry = tabReloadState.get(details.tabId) || { lastReloadAt: 0, attempts: 0 };
    if (now - entry.lastReloadAt < RELOAD_COOLDOWN_MS || entry.attempts >= MAX_RELOAD_ATTEMPTS) return;

    entry.attempts += 1;
    entry.lastReloadAt = now;
    tabReloadState.set(details.tabId, entry);

    setTimeout(() => {
      api.tabs.update(details.tabId, { url: details.url }).catch(() => {});
    }, 1500);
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
