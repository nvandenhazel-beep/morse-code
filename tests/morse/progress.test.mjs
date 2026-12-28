import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialMorseProgress,
  isMorseLevelUnlocked,
  isMorseEndlessUnlocked,
  recordMorseLevelResult,
  computeMorseMasterySummary,
  pickSpacedReviewMorseWorld,
  pickWeakTokens,
} from '../../js/engine/morse/progress.js';

const WORLDS = [
  { id: 'world-1', order: 1, title: 'Basispost', unitName: 'Basispost' },
  { id: 'world-2', order: 2, title: 'Veldpost', unitName: 'Veldpost' },
];
const LEVELS = [
  { id: 'w1-l1', worldId: 'world-1', order: 1, requiresLevelId: null },
  { id: 'w1-l2', worldId: 'world-1', order: 2, requiresLevelId: 'w1-l1' },
  { id: 'w2-l1', worldId: 'world-2', order: 1, requiresLevelId: 'w1-l2' },
  { id: 'w2-l2', worldId: 'world-2', order: 2, requiresLevelId: 'w2-l1' },
];

test('sequential unlock only progresses on passed (0-mistake) completion', () => {
  let p = createInitialMorseProgress();
  assert.equal(isMorseLevelUnlocked(p, LEVELS[0], LEVELS), true);
  assert.equal(isMorseLevelUnlocked(p, LEVELS[1], LEVELS), false);

  // Niet-foutloze run ontgrendelt NIET, maar slaat wel charStats op
  p = recordMorseLevelResult(p, LEVELS[0], {
    passed: false,
    stars: 0,
    attemptLogs: [{ token: 'K', correct: false }, { token: 'M', correct: true }],
  });
  assert.equal(isMorseLevelUnlocked(p, LEVELS[1], LEVELS), false);
  assert.equal(p.charStats.K.attempts, 1);
  assert.equal(p.charStats.K.correct, 0);

  // Foutloze run ontgrendelt volgend level & behoudt hoogste sterren
  p = recordMorseLevelResult(p, LEVELS[0], { passed: true, stars: 3 });
  assert.equal(isMorseLevelUnlocked(p, LEVELS[1], LEVELS), true);
  p = recordMorseLevelResult(p, LEVELS[0], { passed: true, stars: 1 });
  assert.equal(p.completed['w1-l1'].stars, 3);
});

test('spaced retrieval prioritizes unlocked endless world with lower star percent and weak tokens', () => {
  let p = createInitialMorseProgress();
  p = recordMorseLevelResult(p, LEVELS[0], { passed: true, stars: 3, now: 1000 });
  p = recordMorseLevelResult(p, LEVELS[1], { passed: true, stars: 3, now: 2000 });
  p = recordMorseLevelResult(p, LEVELS[2], { passed: true, stars: 2, now: 3000 });
  p = recordMorseLevelResult(p, LEVELS[3], { passed: true, stars: 1, now: 4000 });

  assert.equal(isMorseEndlessUnlocked(p, WORLDS[0], LEVELS), true);
  assert.equal(isMorseEndlessUnlocked(p, WORLDS[1], LEVELS), true);
  const reviewWorld = pickSpacedReviewMorseWorld(p, WORLDS, LEVELS);
  assert.equal(reviewWorld.id, 'world-2');

  p.charStats = {
    K: { attempts: 5, correct: 5, lastSeenAt: 100 },
    R: { attempts: 5, correct: 2, lastSeenAt: 100 },
    S: { attempts: 5, correct: 4, lastSeenAt: 100 },
  };
  assert.equal(pickWeakTokens(p, ['K', 'R', 'S'], 1)[0], 'R');

  const summary = computeMorseMasterySummary(p, WORLDS, LEVELS);
  assert.equal(summary.totalEarned, 9);
  assert.equal(summary.totalMax, 12);
  assert.equal(summary.rank.code, 'SEIN-IV');
});
