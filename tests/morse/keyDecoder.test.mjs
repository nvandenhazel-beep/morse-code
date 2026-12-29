import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyKeyPulse,
  analyzeKeyingQuality,
  createKeyerState,
  keyerPressDown,
  keyerReleaseUp,
  keyerCommitCurrent,
  keyerBackspace,
  evaluateKeyedTarget,
} from '../../js/engine/morse/keyDecoder.js';

test('classifies short pulse as dit and long pulse as dah', () => {
  const dit = classifyKeyPulse(80, { tolerance: 'normaal' });
  const dah = classifyKeyPulse(270, { tolerance: 'normaal' });
  assert.equal(dit.symbol, '.');
  assert.equal(dah.symbol, '-');
});

test('analyzes keying quality ratio and flags short dahs', () => {
  const clean = analyzeKeyingQuality([
    { symbol: '.', durationMs: 85 },
    { symbol: '-', durationMs: 255 },
    { symbol: '.', durationMs: 90 },
  ]);
  assert.equal(clean.rating, 'strak');
  assert.ok(clean.ratio >= 2.7 && clean.ratio <= 3.3);

  const sloppy = analyzeKeyingQuality([
    { symbol: '.', durationMs: 140 },
    { symbol: '-', durationMs: 215 },
  ]);
  assert.equal(sloppy.issue, 'dah_too_short');
  assert.ok(sloppy.score < 0.72);
});

test('state machine decodes K (-.-), supports backspace, and evaluates target word', () => {
  let st = createKeyerState({ tolerance: 'normaal' });
  // K = - . -
  st = keyerPressDown(st, 100);
  st = keyerReleaseUp(st, 370); // dah (270ms)
  st = keyerPressDown(st, 450);
  st = keyerReleaseUp(st, 540); // dit (90ms)
  st = keyerPressDown(st, 620);
  st = keyerReleaseUp(st, 700); // oeps extra dit
  st = keyerBackspace(st); // wis laatste dit
  st = keyerPressDown(st, 800);
  st = keyerReleaseUp(st, 1080); // dah (280ms)
  st = keyerCommitCurrent(st, 'K');

  const res = evaluateKeyedTarget(st, 'K');
  assert.equal(res.passed, true);
  assert.equal(res.decodedText, 'K');
  assert.equal(st.allPulses.length, 3);
  assert.ok(res.quality.score >= 0.75);
});

test('keyerBackspace removes committed token pulses from allPulses and empty targets never pass', () => {
  let st = createKeyerState({ tolerance: 'normaal' });
  // Sein M (--) en commit
  st = keyerPressDown(st, 100);
  st = keyerReleaseUp(st, 380);
  st = keyerPressDown(st, 450);
  st = keyerReleaseUp(st, 730);
  st = keyerCommitCurrent(st, 'M');
  assert.equal(st.allPulses.length, 2);

  // Backspace verwijdert hele M inclusief diens 2 pulsen
  st = keyerBackspace(st);
  assert.equal(st.decodedTokens.length, 0);
  assert.equal(st.allPulses.length, 0);

  // Lege target mag nooit slagen
  const emptyRes = evaluateKeyedTarget(st, '');
  assert.equal(emptyRes.passed, false);
});

