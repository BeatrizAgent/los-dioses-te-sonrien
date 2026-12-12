import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../src/bot/60-panel.js', import.meta.url), 'utf8');
const fn = source.slice(source.indexOf('    function remoteIdentityVisible()'), source.indexOf('    async function sendRemoteHeartbeat()'));
function identity({mod='overview', doll=null, name='Gladiador', observed='Gladiador', visible=true} = {}) {
  const params = new URLSearchParams(doll === null ? '' : `doll=${doll}`);
  const node = { textContent: observed, getClientRects: () => visible ? [1] : [] };
  return vm.runInNewContext(`${fn}\nremoteIdentityVisible()`, {document:{querySelector:()=>node}, mod, params, accountName:name});
}
test('solo declara visible la identidad propia en la vista general', () => {
  assert.equal(identity(), true);
  assert.equal(identity({mod:'location'}), false);
  assert.equal(identity({doll:'2'}), false);
  assert.equal(identity({observed:'Otro'}), false);
  assert.equal(identity({visible:false}), false);
});
