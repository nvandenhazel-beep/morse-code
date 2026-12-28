import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getMorsePattern, tokenizeMorseText } from '../../js/engine/morse/morseTable.js';

const worlds = JSON.parse(fs.readFileSync(new URL('../../data/morse/worlds.json', import.meta.url), 'utf8'));
const levels = JSON.parse(fs.readFileSync(new URL('../../data/morse/levels.json', import.meta.url), 'utf8'));

test('campaign has 5 worlds and 30 sequential Kishōtenketsu levels (6 per world)', () => {
  assert.equal(worlds.length, 5);
  assert.equal(levels.length, 30);

  for (const w of worlds) {
    const wl = levels.filter((l) => l.worldId === w.id);
    assert.equal(wl.length, 6, `Wereld ${w.id} moet exact 6 levels hebben`);
  }

  for (let i = 0; i < levels.length; i += 1) {
    if (i === 0) {
      assert.equal(levels[i].requiresLevelId, null);
    } else {
      assert.equal(levels[i].requiresLevelId, levels[i - 1].id);
    }
  }
});

test('every level target only uses valid ITU-R M.1677-1 tokens unlocked up to that level', () => {
  const unlocked = new Set();
  for (const lvl of levels) {
    for (const tok of lvl.newTokens || []) {
      assert.ok(getMorsePattern(tok), `Ongeldig nieuw teken ${tok} in ${lvl.id}`);
      unlocked.add(tok);
    }
    for (const step of lvl.steps) {
      const toks = tokenizeMorseText(step.target).filter((t) => t !== ' ');
      assert.ok(toks.length > 0, `Lege target in ${step.id}`);
      for (const tok of toks) {
        assert.ok(getMorsePattern(tok), `Ongeldig ITU-teken ${tok} in ${step.id}`);
        assert.ok(unlocked.has(tok), `Teken ${tok} in ${step.id} gebruikt voordat het vrijgespeeld is`);
      }
    }
  }
});
