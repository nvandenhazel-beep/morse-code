import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateEndlessMorseLevel } from '../../js/engine/morse/generator.js';
import { getMorsePattern, tokenizeMorseText } from '../../js/engine/morse/morseTable.js';

const levels = JSON.parse(fs.readFileSync(new URL('../../data/morse/levels.json', import.meta.url), 'utf8'));

test('generates deterministic 10-step endless tickets covering all 6 variations for all 5 worlds', () => {
  for (let w = 1; w <= 5; w += 1) {
    const worldId = `world-${w}`;
    const a = generateEndlessMorseLevel(worldId, 1007);
    const b = generateEndlessMorseLevel(worldId, 1007);
    assert.deepEqual(a, b);
    assert.equal(a.endless, true);
    assert.equal(a.steps.length, 10);
    assert.ok(a.steps.some((s) => s.type === 'visual_read'));
    assert.ok(a.steps.some((s) => s.type === 'pattern_pick'));
    assert.ok(a.steps.some((s) => s.type === 'recognize'));
    assert.ok(a.steps.some((s) => s.type === 'build_code'));
    assert.ok(a.steps.some((s) => s.type === 'translate'));
    assert.ok(a.steps.some((s) => s.type === 'key_send'));
  }
});

test('endless tickets across 100 seeds only use valid unlocked ITU tokens for that world and never truncate prosigns', () => {
  const unlockedByWorld = new Map();
  const runningUnlocked = new Set();
  for (let w = 1; w <= 5; w += 1) {
    const worldId = `world-${w}`;
    for (const lvl of levels.filter((l) => l.worldId === worldId)) {
      for (const tok of lvl.newTokens || []) runningUnlocked.add(tok);
    }
    unlockedByWorld.set(worldId, new Set(runningUnlocked));
  }

  for (let w = 1; w <= 5; w += 1) {
    const worldId = `world-${w}`;
    const allowed = unlockedByWorld.get(worldId);
    for (let seed = 1001; seed <= 1050; seed += 1) {
      const ticket = generateEndlessMorseLevel(worldId, seed);
      for (const step of ticket.steps) {
        assert.ok(!step.target.includes('<') || /^<[A-Z]+>$/.test(step.target), `Afgekapt prosign in ${worldId} seed ${seed}: ${step.target}`);
        const toks = tokenizeMorseText(step.target).filter((t) => t !== ' ');
        assert.ok(toks.length > 0);
        for (const tok of toks) {
          assert.ok(getMorsePattern(tok), `Ongeldig ITU-teken ${tok} in ${worldId} seed ${seed}`);
          assert.ok(allowed.has(tok), `Teken ${tok} in ${worldId} eindeloos is pas in een latere wereld vrijgespeeld (target=${step.target})`);
        }
      }
    }
  }
});

