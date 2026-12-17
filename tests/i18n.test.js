// Jeder im Programm verwendete Text braucht eine englische Fassung mit denselben Platzhaltern.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hasTranslation, setLang, t } from '../js/i18n.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Alle Texte sind übersetzt', () => {
  const keys = new Set();
  for (const f of readdirSync(new URL('../js/', import.meta.url))) {
    if (f === 'i18n.js') continue;
    const s = read(`js/${f}`);
    for (const m of s.matchAll(/\bt\('([^']+)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/\b(?:number|check|color)\('\w+', '([^']+)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/\b(?:group)\('([^']+)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/\bseg\('\w+', '([^']+)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/\blabel: '([^']+)'/g)) keys.add(m[1]);
  }
  const html = read('index.html');
  for (const m of html.matchAll(/data-t>([^<]+)</g)) keys.add(m[1]);
  for (const m of html.matchAll(/aria-label="([^"]+)" data-t-label/g)) keys.add(m[1]);
  assert.ok(keys.size > 70, `nur ${keys.size} Texte gefunden`);
  assert.deepEqual([...keys].filter((k) => !hasTranslation(k)), []);
  setLang('en');
  const vars = (s) => (s.match(/\{\w+\}/g) || []).sort();
  for (const k of keys) assert.deepEqual(vars(t(k)), vars(k), k);
});
