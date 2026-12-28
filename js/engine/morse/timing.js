/**
 * PARIS-snelheidsberekening en Farnsworth-timing volgens ITU-R M.1677-1 en ARRL-standaard.
 * Bouwt een deterministische tijdlijn voor perfecte synchronisatie tussen Web Audio,
 * de Aldis-seinlamp en de visuele signaalmeter.
 */

import { getMorsePattern, tokenizeMorseText } from './morseTable.js';

export const STANDARD_WORD_UNITS = 50; // "PARIS " = 50 dit-eenheden

export function clampWpm(wpm, min = 4, max = 45) {
  const n = Number(wpm);
  if (!Number.isFinite(n)) return 18;
  return Math.max(min, Math.min(max, n));
}

/**
 * Berekent exacte dit-, dah- en pauzeduren in milliseconden.
 * Bij Farnsworth (farnsworthWpm < charWpm) blijven de tekens snel (18–20 WPM),
 * maar worden uitsluitend de pauzes tussen letters en woorden opgerekt.
 */
export function computeTimingProfile({ charWpm = 18, farnsworthWpm = charWpm } = {}) {
  const cWpm = clampWpm(charWpm, 5, 45);
  const fWpm = Math.min(cWpm, clampWpm(farnsworthWpm, 4, cWpm));

  const ditMs = 1200 / cWpm;
  const dahMs = ditMs * 3;
  const intraElementGapMs = ditMs;

  if (fWpm >= cWpm - 0.01) {
    return {
      charWpm: cWpm,
      farnsworthWpm: cWpm,
      ditMs,
      dahMs,
      intraElementGapMs,
      interCharGapMs: ditMs * 3,
      interWordGapMs: ditMs * 7,
    };
  }

  // ARRL Farnsworth-formule:
  // ta = (60*c - 37.2*f) / (c*f) seconden voor 19 standaard pauze-eenheden per woord (4*3 + 7 = 19)
  const taSeconds = (60 * cWpm - 37.2 * fWpm) / (cWpm * fWpm);
  const farnsworthUnitMs = Math.max(ditMs, (taSeconds * 1000) / 19);

  return {
    charWpm: cWpm,
    farnsworthWpm: fWpm,
    ditMs,
    dahMs,
    intraElementGapMs,
    interCharGapMs: farnsworthUnitMs * 3,
    interWordGapMs: farnsworthUnitMs * 7,
  };
}

/**
 * Bouwt een chronologische lijst van AAN-segmenten voor audio & lichtflitsen.
 * Retourneert { timing, events, totalDurationMs }.
 */
export function buildSignalTimeline(text, { charWpm = 18, farnsworthWpm = charWpm, leadInMs = 40 } = {}) {
  const timing = computeTimingProfile({ charWpm, farnsworthWpm });
  const tokens = tokenizeMorseText(text);
  const events = [];

  let cursor = Math.max(0, Number(leadInMs) || 0);
  let elementIndex = 0;

  for (let tIdx = 0; tIdx < tokens.length; tIdx += 1) {
    const tok = tokens[tIdx];
    if (tok === ' ') {
      // Vervang de voorgaande letterpauze door een volledige woordpauze
      if (events.length > 0) {
        cursor += Math.max(0, timing.interWordGapMs - timing.interCharGapMs);
      }
      continue;
    }

    const pattern = getMorsePattern(tok);
    if (!pattern) continue;

    for (let eIdx = 0; eIdx < pattern.length; eIdx += 1) {
      const symbol = pattern[eIdx];
      const durationMs = symbol === '-' ? timing.dahMs : timing.ditMs;
      events.push({
        token: tok,
        tokenIndex: tIdx,
        elementIndex,
        symbol,
        startMs: cursor,
        endMs: cursor + durationMs,
        durationMs,
      });
      elementIndex += 1;
      cursor += durationMs;
      if (eIdx < pattern.length - 1) {
        cursor += timing.intraElementGapMs;
      }
    }

    const nextTok = tokens[tIdx + 1];
    if (nextTok && nextTok !== ' ') {
      cursor += timing.interCharGapMs;
    } else if (nextTok === ' ') {
      cursor += timing.interCharGapMs;
    }
  }

  const totalDurationMs = events.length > 0 ? events[events.length - 1].endMs + timing.ditMs : 0;
  return {
    timing,
    tokens,
    events,
    totalDurationMs,
  };
}
