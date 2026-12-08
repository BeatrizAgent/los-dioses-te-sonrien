const api = typeof browser !== 'undefined' ? browser : chrome;

const ORIGIN_PATTERN = 'https://*.gladiatus.gameforge.com/*';
const versionEl = document.getElementById('ext-version');
const permStatus = document.getElementById('perm-status');
const grantBtn = document.getElementById('grant-perm');
const reloadCheck = document.getElementById('pref-reload');
const adsCheck = document.getElementById('pref-ads');
const chatCheck = document.getElementById('pref-chat');

try {
  const manifest = api.runtime.getManifest();
  if (manifest?.version && versionEl) versionEl.textContent = 'v' + manifest.version;
} catch {}

async function refreshPermissions() {
  try {
    const has = await api.permissions.contains({ origins: [ORIGIN_PATTERN] });
    if (has) {
      permStatus.textContent = 'Activo en *.gladiatus.gameforge.com';
      permStatus.className = 'perm-status ok';
      grantBtn.classList.add('hidden');
    } else {
      permStatus.textContent = 'Falta permiso para ejecutarse en Gladiatus.';
      permStatus.className = 'perm-status warn';
      grantBtn.classList.remove('hidden');
    }
  } catch {
    permStatus.textContent = 'Permisos gestionados por el navegador.';
    permStatus.className = 'perm-status';
  }
}

grantBtn?.addEventListener('click', async () => {
  try {
    await api.permissions.request({ origins: [ORIGIN_PATTERN] });
  } catch {}
  await refreshPermissions();
});

function savePrefs() {
  const prefs = {
    autoReload5xx: reloadCheck.checked,
    blockAds: adsCheck.checked,
    blockChat: chatCheck.checked,
  };
  api.runtime.sendMessage({ type: 'setNetPrefs', prefs }).catch(() => {});
}

api.runtime
  .sendMessage({ type: 'getNetPrefs' })
  .then(resp => {
    const p = resp?.prefs || {};
    reloadCheck.checked = p.autoReload5xx !== false;
    adsCheck.checked = p.blockAds === true;
    chatCheck.checked = p.blockChat === true;
  })
  .catch(() => {});

reloadCheck?.addEventListener('change', savePrefs);
adsCheck?.addEventListener('change', savePrefs);
chatCheck?.addEventListener('change', savePrefs);

void refreshPermissions();
