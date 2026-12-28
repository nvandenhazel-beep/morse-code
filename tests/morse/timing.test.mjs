import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTimingProfile, buildSignalTimeline } from '../../js/engine/morse/timing.js';

test('PARIS formula computes 60ms dit and 180ms dah at 20 WPM', () => {
  const t = computeTimingProfile({ charWpm: 20, farnsworthWpm: 20 });
  assert.equal(t.ditMs, 60);
  assert.equal(t.dahMs, 180);
  assert.equal(t.intraElementGapMs, 60);
  assert.equal(t.interCharGapMs, 180);
  assert.equal(t.interWordGapMs, 420);
});

test('Farnsworth keeps character speed fast while extending inter-character and word gaps', () => {
  const standard = computeTimingProfile({ charWpm: 18, farnsworthWpm: 18 });
  const farn = computeTimingProfile({ charWpm: 18, farnsworthWpm: 6 });
  assert.equal(farn.ditMs, standard.ditMs);
  assert.equal(farn.dahMs, standard.dahMs);
  assert.ok(farn.interCharGapMs > standard.interCharGapMs * 3);
  assert.ok(farn.interWordGapMs > farn.interCharGapMs * 2);
});

test('buildSignalTimeline creates exact chronological events for <SOS>', () => {
  const tl = buildSignalTimeline('<SOS>', { charWpm: 20, farnsworthWpm: 20, leadInMs: 0 });
  assert.equal(tl.events.length, 9);
  assert.equal(tl.events.map((e) => e.symbol).join(''), '...---...');
  assert.equal(tl.events[0].durationMs, 60);
  assert.equal(tl.events[3].durationMs, 180);
  assert.ok(tl.totalDurationMs > tl.events[8].endMs);
});
