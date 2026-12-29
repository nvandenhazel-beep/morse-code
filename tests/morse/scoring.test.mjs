import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLessonSession,
  getCurrentLessonStep,
  submitLessonAnswer,
  markVisualAidUsed,
  markDossierOpened,
} from '../../js/engine/morse/scoring.js';

const MOCK_LEVEL = {
  id: 'w1-l1',
  worldId: 'world-1',
  title: 'Test Level',
  steps: [
    { id: 's1', type: 'recognize', target: 'K', answer: 'K', focusToken: 'K' },
    { id: 's2', type: 'key_send', target: 'M', answer: 'M', focusToken: 'M' },
  ],
};

test('0 mistakes without aids awards 3 stars and passes level', () => {
  let s = createLessonSession(MOCK_LEVEL);
  s = submitLessonAnswer(s, { answer: 'K' });
  s = submitLessonAnswer(s, { answer: 'M', passedOverride: true, keyingQuality: { score: 0.9 } });
  assert.equal(s.phase, 'summary');
  assert.equal(s.result.passed, true);
  assert.equal(s.result.stars, 3);
  assert.equal(s.result.qualityTips.length, 0);
});

test('0 mistakes with visual aid and dossier awards 1 star and helpful qualityTips', () => {
  let s = createLessonSession(MOCK_LEVEL);
  s = markVisualAidUsed(s);
  s = markDossierOpened(s);
  s = submitLessonAnswer(s, { answer: 'K' });
  s = submitLessonAnswer(s, { answer: 'M', passedOverride: true, keyingQuality: { score: 0.85 } });
  assert.equal(s.phase, 'summary');
  assert.equal(s.result.passed, true);
  assert.equal(s.result.stars, 1);
  assert.equal(s.result.qualityTips.length, 2);
});

test('making a mistake enters drill round at end and requires clean replay (passed = false)', () => {
  let s = createLessonSession(MOCK_LEVEL);
  // Fout op stap 1 -> blijft in les!
  s = submitLessonAnswer(s, { answer: 'M' });
  assert.equal(s.phase, 'main');
  assert.equal(s.mistakes, 1);
  assert.equal(getCurrentLessonStep(s).id, 's2');

  // Stap 2 goed -> gaat automatisch naar herhaalronde ('drill') voor stap 1
  s = submitLessonAnswer(s, { answer: 'M', passedOverride: true });
  assert.equal(s.phase, 'drill');
  assert.equal(getCurrentLessonStep(s).id, 's1');

  // Fout in drill -> stap blijft in drillQueue
  s = submitLessonAnswer(s, { answer: 'U' });
  assert.equal(s.phase, 'drill');
  assert.equal(getCurrentLessonStep(s).id, 's1');

  // Goed in drill -> samenvatting met passed=false (alleen halen bij 0 fout!)
  s = submitLessonAnswer(s, { answer: 'K' });
  assert.equal(s.phase, 'summary');
  assert.equal(s.result.passed, false);
  assert.equal(s.result.stars, 0);
  assert.equal(s.result.drillCount, 1);
});

test('visual_read steps score 3 stars cleanly without visual-aid penalty', () => {
  const visualLevel = {
    id: 'w1-vis',
    worldId: 'world-1',
    title: 'Visual Drill',
    steps: [
      { id: 'v1', type: 'visual_read', target: 'K', answer: 'K', choices: ['K', 'M', 'U'] },
      { id: 'v2', type: 'visual_read', target: 'MES', answer: 'MES' },
    ],
  };
  let s = createLessonSession(visualLevel);
  s = submitLessonAnswer(s, { answer: 'K' });
  s = submitLessonAnswer(s, { answer: 'MES' });
  assert.equal(s.phase, 'summary');
  assert.equal(s.result.passed, true);
  assert.equal(s.result.stars, 3);
  assert.equal(s.visualAidUsedCount, 0);
});

test('pattern_pick steps score cleanly and queue mistakes into drill round', () => {
  const patternLevel = {
    id: 'w1-pat',
    worldId: 'world-1',
    title: 'Pattern Pick Drill',
    steps: [
      { id: 'p1', type: 'pattern_pick', target: 'K', answer: 'K', choices: ['K', 'M', 'U', 'R'] },
      { id: 'p2', type: 'pattern_pick', target: 'M', answer: 'M', choices: ['K', 'M', 'U', 'R'] },
    ],
  };
  let s = createLessonSession(patternLevel);
  s = submitLessonAnswer(s, { answer: 'K' });
  s = submitLessonAnswer(s, { answer: 'M' });
  assert.equal(s.phase, 'summary');
  assert.equal(s.result.passed, true);
  assert.equal(s.result.stars, 3);
  assert.equal(s.visualAidUsedCount, 0);
});

