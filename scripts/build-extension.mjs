import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { inflateRawSync } from 'node:zlib';
import {
  buildExtensionContentScript,
  buildExtensionManifests,
  buildUpdatesJson,
  createZipBuffer,
  EXTENSION_ID,
  EXTENSION_VERSION,
} from '../src/lib/build-extension.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const moduleFiles = [
  '00-bootstrap.js',
  '10-core-and-missions.js',
  '20-healing.js',
  '30-guild-market.js',
  '40-popup-and-pve.js',
  '50-combat-and-arena.js',
  '60-panel-theme.js',
  '60-panel.js',
];

const [fragments, catalog, buildConfigSource, runtimeConfigSource, eventsCalendarSource, dashboardThemeSource, dashboardSource, backgroundSource, popupHtml, popupJs, recorderSource] = await Promise.all([
  Promise.all(moduleFiles.map(name => readFile(path.resolve(root, 'src/bot', name), 'utf8'))),
  readFile(path.resolve(root, 'src/data/catalog.json'), 'utf8').then(JSON.parse),
  readFile(path.resolve(root, 'src/lib/build-config.mjs'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/runtime-config.js'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/events-calendar.js'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/dashboard-theme.js'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/dashboard.js'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/background.js'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/popup.html'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/popup.js'), 'utf8'),
  readFile(path.resolve(root, 'src/extension/human-recorder.mjs'), 'utf8'),
]);

const version = EXTENSION_VERSION;
const contentBot = buildExtensionContentScript({
  fragments,
  catalog,
  buildConfigSource,
  runtimeConfigSource,
  eventsCalendarSource,
  dashboardThemeSource,
  dashboardSource,
  recorderSource,
  extensionVersion: version,
});

// Verificación sintáctica estricta del script generado.
new vm.Script(contentBot);
new vm.Script(backgroundSource);
new vm.Script(popupJs);

const { chromeManifest, firefoxManifest } = buildExtensionManifests(version);
const iconSizes = [16, 32, 48, 128];
const icons = await Promise.all(
  iconSizes.map(async size => ({
    name: `icons/icon-${size}.png`,
    data: await readFile(path.resolve(root, `src/extension/icons/icon-${size}.png`)),
  }))
);

const assetsDir = path.resolve(root, 'src/extension/assets');
const assetEntries = existsSync(assetsDir)
  ? await Promise.all(
      (await readdir(assetsDir))
        .filter(name => /\.(png|jpg|jpeg|webp|svg)$/i.test(name))
        .map(async name => ({
          name: `assets/${name}`,
          data: await readFile(path.join(assetsDir, name)),
        }))
    )
  : [];

async function writeTarget(targetDir, manifest) {
  await rm(targetDir, { recursive: true, force: true });
  await mkdir(path.join(targetDir, 'icons'), { recursive: true });
  await mkdir(path.join(targetDir, 'assets'), { recursive: true });
  const files = [
    { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8') },
    { name: 'background.js', data: Buffer.from(backgroundSource, 'utf8') },
    { name: 'content-bot.js', data: Buffer.from(contentBot, 'utf8') },
    { name: 'popup.html', data: Buffer.from(popupHtml, 'utf8') },
    { name: 'popup.js', data: Buffer.from(popupJs, 'utf8') },
    ...icons,
    ...assetEntries,
  ];
  await Promise.all(files.map(f => writeFile(path.join(targetDir, f.name), f.data)));
  return files;
}

const chromeDir = path.resolve(root, 'dist-extension/chrome');
const firefoxDir = path.resolve(root, 'dist-extension/firefox');
const chromeFiles = await writeTarget(chromeDir, chromeManifest);
const firefoxFiles = await writeTarget(firefoxDir, firefoxManifest);

const publicExtDir = path.resolve(root, 'public/extension');
await mkdir(publicExtDir, { recursive: true });
await writeFile(path.join(publicExtDir, 'los-dioses-te-sonrien-chrome.zip'), createZipBuffer(chromeFiles));
await writeFile(path.join(publicExtDir, 'los-dioses-te-sonrien-firefox.zip'), createZipBuffer(firefoxFiles));
const signedXpiPath = path.join(publicExtDir, 'los-dioses-te-sonrien.xpi');
let updateHash = null;
if (existsSync(signedXpiPath)) {
  const xpiBytes = await readFile(signedXpiPath);
  // Consultar el directorio central: los XPI firmados pueden usar descriptores
  // de datos, por lo que las cabeceras locales no siempre contienen tamaños.
  let versionInXpi = null;
  try {
    let eocd = -1;
    for (let i = xpiBytes.length - 22; i >= Math.max(0, xpiBytes.length - 65557); i--) {
      if (xpiBytes.readUInt32LE(i) === 0x06054b50 && i + 22 + xpiBytes.readUInt16LE(i + 20) === xpiBytes.length) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP inválido');
    let offset = xpiBytes.readUInt32LE(eocd + 16);
    const count = xpiBytes.readUInt16LE(eocd + 10);
    for (let i = 0; i < count; i++) {
      if (xpiBytes.readUInt32LE(offset) !== 0x02014b50) throw new Error('Directorio ZIP inválido');
      const method = xpiBytes.readUInt16LE(offset + 10), size = xpiBytes.readUInt32LE(offset + 20);
      const nameLength = xpiBytes.readUInt16LE(offset + 28), extraLength = xpiBytes.readUInt16LE(offset + 30), commentLength = xpiBytes.readUInt16LE(offset + 32);
      const name = xpiBytes.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
      if (name === 'manifest.json') {
        const local = xpiBytes.readUInt32LE(offset + 42);
        if (xpiBytes.readUInt32LE(local) !== 0x04034b50) throw new Error('Entrada ZIP inválida');
        const start = local + 30 + xpiBytes.readUInt16LE(local + 26) + xpiBytes.readUInt16LE(local + 28);
        const data = xpiBytes.subarray(start, start + size);
        const manifest = JSON.parse((method === 0 ? data : method === 8 ? inflateRawSync(data) : Buffer.alloc(0)).toString('utf8'));
        versionInXpi = manifest.version;
        break;
      }
      offset += 46 + nameLength + extraLength + commentLength;
    }
  } catch { versionInXpi = null; }
  if (versionInXpi === version) updateHash = 'sha256:' + createHash('sha256').update(xpiBytes).digest('hex');
  else console.warn(`XPI firmado no corresponde a ${version}; no se anunciará como actualización.`);
}
const updates = updateHash ? buildUpdatesJson(version, undefined, updateHash) : { addons: { [EXTENSION_ID]: { updates: [] } } };
await writeFile(path.join(publicExtDir, 'updates.json'), JSON.stringify(updates, null, 2) + '\n', 'utf8');

console.log(`Extensión v${version} generada en dist-extension/{chrome,firefox} y public/extension/ (${contentBot.length} caracteres en content-bot.js).`);
