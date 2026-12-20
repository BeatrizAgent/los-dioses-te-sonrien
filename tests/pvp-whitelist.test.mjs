import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source = await readFile(new URL('../src/bot/50-combat-and-arena.js', import.meta.url), 'utf8');
const begin = source.indexOf('    function protectedPvpName(name) {');
const end = source.indexOf('    const candidates = [...table.rows]', begin);
assert.ok(begin >= 0 && end > begin);
const fn = source.slice(begin, end);
function protectedName(name, host, sharedBlacklist) {
  return vm.runInNewContext(fn + '\nprotectedPvpName(name)', { name, host, state: {sharedBlacklist} });
}
test('la protección del 65 reconoce ambos nombres sin confundir nombres más largos', () => {
  const host = 's65-es.gladiatus.gameforge.com';
  for (const name of ['Zeus', 'zeus', 'Zeus[AAA]', 'PrimusFlavius', 'PrimusFlavius [AAA]']) assert.equal(protectedName(name,host,{}), true, name);
  assert.equal(protectedName('ZeusOtro',host,{}),false);
  assert.equal(protectedName('Zeus','s64-es.gladiatus.gameforge.com',{}),false);
});
test('la lista sincronizada sustituye la inicial y se aplica antes de elegir rivales en ambos modos', () => {
  const host='s65-es.gladiatus.gameforge.com';
  assert.equal(protectedName('Rival',host,{protectedNames:['Rival']}),true);
  assert.equal(protectedName('Zeus',host,{protectedNames:[]}),false);
  const candidates = source.indexOf('    const candidates = [...table.rows]', end);
  const normalOrBlacklist = source.indexOf('    if (BUILD_CONFIG.pvp?.blacklistOnly === true)', candidates);
  assert.match(source.slice(candidates,normalOrBlacklist), /!protectedPvpName\(r\.name\)/);
});
