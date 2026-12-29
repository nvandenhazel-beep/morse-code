import test from 'node:test';
import assert from 'node:assert/strict';
import { generateEndlessMorseLevel } from '../../js/engine/morse/generator.js';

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
