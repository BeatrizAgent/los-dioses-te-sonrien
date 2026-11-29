import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bootstrap = await readFile(new URL('../src/bot/00-bootstrap.js', import.meta.url), 'utf8');

test('el bot principal exige pertenencia a la alianza OLD_SCHOOL [TOXIC] antes de arrancar', () => {
  assert.ok(bootstrap.includes('ALLOWED_GUILD_RE'));
  assert.ok(bootstrap.includes('OLD_SCHOOL'));
  assert.ok(bootstrap.includes('TOXIC'));
  assert.ok(bootstrap.includes('if (!checkGuildMembership()) return;'));
  assert.ok(bootstrap.includes("redirect: 'manual'"));
});
