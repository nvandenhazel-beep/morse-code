import test from 'node:test';
import assert from 'node:assert/strict';
import { isSameMorseValue } from '../../js/engine/morse/morseTable.js';
import { diagnoseMorseMistake, computeProactiveHint } from '../../js/engine/morse/hints.js';
import { normalizeLoadedMorseProgress } from '../../js/engine/morse/storage.js';

test('isSameMorseValue accepts ITU equivalent prosigns (<AR>/+, <BT>/=)', () => {
  assert.equal(isSameMorseValue('+', '<AR>'), true);
  assert.equal(isSameMorseValue('=', '<BT>'), true);
  assert.equal(isSameMorseValue('<BT>', '='), true);
  assert.equal(isSameMorseValue('K', 'R'), false);
});

test('hints diagnose build_code confusion pairs, tailor pattern_pick text, and tokenize prosign hints', () => {
  const buildDiag = diagnoseMorseMistake({
    step: { type: 'build_code', target: 'K', answer: 'K', expectedMorse: '-.-' },
    actualAnswer: '.-.',
    actualPattern: '.-.',
  });
  assert.equal(buildDiag.code, 'CONFUSION_PAIR');
  assert.ok(buildDiag.title.includes('K / R'));

  const patternDiag = diagnoseMorseMistake({
    step: { type: 'pattern_pick', target: 'M', answer: 'M' },
    actualAnswer: 'S',
  });
  assert.equal(patternDiag.code, 'RHYTHM_MISMATCH');
  assert.ok(patternDiag.title.includes('Bekijk het patroon'));

  const prosignHint = computeProactiveHint({
    type: 'translate',
    target: '<AR> OK',
    answer: '<AR> OK',
  });
  assert.ok(prosignHint.includes('<AR>'));
  assert.ok(prosignHint.includes('3 tekens'));
});

test('normalizeLoadedMorseProgress sanitizes corrupt arrays and out-of-range settings', () => {
  const fromArray = normalizeLoadedMorseProgress(['bad']);
  assert.deepEqual(fromArray.completed, {});
  assert.equal(fromArray.settings.toneHz, 620);

  const sanitized = normalizeLoadedMorseProgress({
    completed: ['not-an-object'],
    charStats: null,
    streak: { days: -5, lastDate: '2026-12-29' },
    settings: {
      toneHz: 99999,
      speedScale: 50,
      tolerance: 'invalid',
      haptics: 0,
      muted: 1,
    },
  });
  assert.deepEqual(sanitized.completed, {});
  assert.deepEqual(sanitized.charStats, {});
  assert.equal(sanitized.streak.days, 0);
  assert.equal(sanitized.settings.toneHz, 1200);
  assert.equal(sanitized.settings.speedScale, 2.0);
  assert.equal(sanitized.settings.tolerance, 'normaal');
  assert.equal(sanitized.settings.haptics, false);
  assert.equal(sanitized.settings.muted, true);
});
