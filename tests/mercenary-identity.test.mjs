import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/bot/00-bootstrap.js', import.meta.url), 'utf8');
const prelude = source.slice(source.indexOf('  const ID ='), source.indexOf('  let waitingNotice'));
function identify({ doll = null, active = 'doll1', hasMercs = true, name, saved }) {
  const data = new Map(saved ? [['axelbot.evento.identity', JSON.stringify({name:saved,at:Date.now()})]] : []);
  const character = {textContent:name, getClientRects:()=>[{}]};
  const context = {
    location:{search:'?mod=overview'+(doll ? '&doll='+doll : '')}, URLSearchParams, Date, JSON,
    document:{querySelector:selector => selector.includes('.charmercsel.active') ? (hasMercs && active ? {classList:{contains:x=>x===active}} : null) : selector === '.charmercsel' ? (hasMercs ? {} : null) : character},
    sessionStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},
  };
  return vm.runInNewContext(prelude+'\naccountName', context);
}
test('overview sin doll con mercenario activo conserva la identidad del jugador', () => {
  assert.equal(identify({active:'doll3',name:'El Gran Maestro',saved:'HuginNRR'}),'HuginNRR');
  assert.equal(identify({active:'doll3',name:'El Gran Maestro'}),'');
});
test('overview con gladiador activo identifica al jugador', () => {
  assert.equal(identify({name:'HuginNRR',saved:'El Gran Maestro'}),'HuginNRR');
  assert.equal(identify({doll:'1',name:'HuginNRR'}),'HuginNRR');
});
test('overview sin selector de mercenarios (nivel bajo) identifica al jugador', () => {
  assert.equal(identify({hasMercs:false,active:null,name:'Novato65'}),'Novato65');
  assert.equal(identify({hasMercs:false,active:null,doll:'2',name:'Novato65'}),'');
});
