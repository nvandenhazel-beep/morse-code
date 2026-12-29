/**
 * Pure Straight Key (Handseinsleutel) decoder & ritme-kwaliteitsanalyser.
 * Verwerkt handmatige key-down / key-up pulsen met instelbare tolerantie,
 * berekent de werkelijke dit:dah-ratio en ondersteunt live letter-commit & Backspace.
 */

import { decodeMorsePattern, getMorsePattern, normalizeMorseSymbols } from './morseTable.js';

export const KEYER_TOLERANCES = Object.freeze({
  ruim: {
    id: 'ruim',
    label: 'Ruim (Beginner)',
    baseDitMs: 115,
    splitFactor: 2.0,
    charCommitFactor: 3.4,
    wordSpaceFactor: 7.2,
    minValidRatio: 1.75,
    maxValidRatio: 5.5,
  },
  normaal: {
    id: 'normaal',
    label: 'Normaal',
    baseDitMs: 95,
    splitFactor: 2.0,
    charCommitFactor: 3.0,
    wordSpaceFactor: 6.8,
    minValidRatio: 2.0,
    maxValidRatio: 4.6,
  },
  strak: {
    id: 'strak',
    label: 'Strak (CW-norm)',
    baseDitMs: 75,
    splitFactor: 2.0,
    charCommitFactor: 2.7,
    wordSpaceFactor: 6.4,
    minValidRatio: 2.35,
    maxValidRatio: 3.85,
  },
});

export function getToleranceConfig(toleranceId = 'normaal', customDitMs = null) {
  const base = KEYER_TOLERANCES[toleranceId] || KEYER_TOLERANCES.normaal;
  const ditMs = Number.isFinite(customDitMs) && customDitMs > 30 ? customDitMs : base.baseDitMs;
  const thresholdMs = ditMs * base.splitFactor;
  return {
    ...base,
    ditMs,
    thresholdMs,
    charCommitMs: Math.round(ditMs * base.charCommitFactor),
    wordSpaceMs: Math.round(ditMs * base.wordSpaceFactor),
  };
}

/**
 * Classificeert één enkele key-puls (duur in ms) als '.' of '-'.
 */
export function classifyKeyPulse(durationMs, { tolerance = 'normaal', ditMs = null } = {}) {
  const cfg = getToleranceConfig(tolerance, ditMs);
  const clamped = Math.max(12, Number(durationMs) || 0);
  const symbol = clamped < cfg.thresholdMs ? '.' : '-';

  // Kwaliteit van deze puls t.o.v. ideaal (1× dit of 3× dit)
  const idealMs = symbol === '.' ? cfg.ditMs : cfg.ditMs * 3;
  const relativeError = Math.abs(clamped - idealMs) / idealMs;
  let feel = 'strak';
  if (symbol === '.' && clamped > cfg.thresholdMs * 0.78) {
    feel = 'lang_dit';
  } else if (symbol === '-' && clamped < cfg.thresholdMs * 1.22) {
    feel = 'kort_dah';
  } else if (relativeError > 0.55) {
    feel = 'wisselend';
  }

  return {
    symbol,
    durationMs: Math.round(clamped),
    idealMs: Math.round(idealMs),
    thresholdMs: Math.round(cfg.thresholdMs),
    feel,
  };
}

/**
 * Analyseert een lijst pulsen [{ symbol, durationMs }] voor ritmekwaliteit (0..1)
 * en effectieve dit:dah-ratio + geschatte WPM.
 */
export function analyzeKeyingQuality(pulses = [], { tolerance = 'normaal', ditMs = null } = {}) {
  const cfg = getToleranceConfig(tolerance, ditMs);
  if (!Array.isArray(pulses) || pulses.length === 0) {
    return {
      pulseCount: 0,
      avgDitMs: cfg.ditMs,
      avgDahMs: cfg.ditMs * 3,
      ratio: 3.0,
      estimatedWpm: Math.round(1200 / cfg.ditMs),
      score: 1.0,
      rating: 'strak',
      issue: null,
    };
  }

  const dits = pulses.filter((p) => p.symbol === '.').map((p) => p.durationMs);
  const dahs = pulses.filter((p) => p.symbol === '-').map((p) => p.durationMs);

  const avgDitMs = dits.length > 0 ? dits.reduce((a, b) => a + b, 0) / dits.length : cfg.ditMs;
  const avgDahMs = dahs.length > 0 ? dahs.reduce((a, b) => a + b, 0) / dahs.length : avgDitMs * 3;
  const ratio = avgDitMs > 0 ? avgDahMs / avgDitMs : 3.0;
  const estimatedWpm = Math.max(4, Math.min(45, Math.round(1200 / Math.max(25, avgDitMs))));

  let score = 1.0;
  let issue = null;

  if (dits.length > 0 && dahs.length > 0) {
    const ratioDiff = Math.abs(ratio - 3.0);
    score -= Math.min(0.55, ratioDiff * 0.24);
    if (ratio < 2.15) {
      issue = 'dah_too_short';
    } else if (ratio > 4.6) {
      issue = 'dah_too_long';
    }
  } else {
    // Alleen dits of alleen dahs: kijk naar onderlinge consistentie
    const arr = dits.length > 0 ? dits : dahs;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const avgDev = arr.reduce((s, v) => s + Math.abs(v - mean), 0) / arr.length;
    const cv = mean > 0 ? avgDev / mean : 0;
    score -= Math.min(0.45, cv * 0.8);
    if (cv > 0.35) {
      issue = 'inconsistent_rhythm';
    }
  }

  // Subtiele check of dits/dahs dicht tegen de drempel zaten
  const borderlineCount = pulses.filter((p) => {
    const dist = Math.abs(p.durationMs - cfg.thresholdMs) / cfg.thresholdMs;
    return dist < 0.14;
  }).length;
  score -= Math.min(0.25, (borderlineCount / pulses.length) * 0.35);

  const clampedScore = Math.max(0.1, Math.min(1.0, Number(score.toFixed(2))));
  const rating = clampedScore >= 0.8 ? 'strak' : clampedScore >= 0.62 ? 'goed' : 'onregelmatig';

  return {
    pulseCount: pulses.length,
    avgDitMs: Math.round(avgDitMs),
    avgDahMs: Math.round(avgDahMs),
    ratio: Number(ratio.toFixed(2)),
    estimatedWpm,
    score: clampedScore,
    rating,
    issue,
  };
}

/**
 * Pure state machine voor een interactieve Straight Key sessie (zowel les als vrije seinbank).
 */
export function createKeyerState({ tolerance = 'normaal', ditMs = null } = {}) {
  return {
    tolerance,
    ditMs,
    isDown: false,
    downAt: null,
    currentPulses: [], // pulsen van het lopende teken
    allPulses: [], // recente pulsen voor kwaliteitsmeting & CW-inspecteur
    committedPatterns: [], // lijst van afgeronde morse-patronen
    committedPulseCounts: [], // aantal pulsen per afgerond teken (voor zuivere backspace)
    decodedTokens: [], // lijst van gedecodeerde tekens of ' '
  };
}

export function keyerPressDown(state, timestampMs) {
  if (state.isDown) return state;
  return {
    ...state,
    isDown: true,
    downAt: timestampMs,
  };
}

export function keyerReleaseUp(state, timestampMs) {
  if (!state.isDown || state.downAt === null) return state;
  const durationMs = Math.max(15, timestampMs - state.downAt);
  const classified = classifyKeyPulse(durationMs, {
    tolerance: state.tolerance,
    ditMs: state.ditMs,
  });
  const pulse = {
    symbol: classified.symbol,
    durationMs: classified.durationMs,
    feel: classified.feel,
    at: timestampMs,
  };
  return {
    ...state,
    isDown: false,
    downAt: null,
    currentPulses: [...state.currentPulses, pulse],
    allPulses: [...state.allPulses.slice(-39), pulse],
  };
}

export function keyerGetCurrentPattern(state) {
  return state.currentPulses.map((p) => p.symbol).join('');
}

export function keyerCommitCurrent(state, expectedToken = null) {
  if (state.currentPulses.length === 0) return state;
  const pattern = keyerGetCurrentPattern(state);
  const decoded = decodeMorsePattern(pattern, expectedToken) || '?';
  const prevCounts = Array.isArray(state.committedPulseCounts) ? state.committedPulseCounts : [];
  return {
    ...state,
    currentPulses: [],
    committedPatterns: [...state.committedPatterns, pattern],
    committedPulseCounts: [...prevCounts, state.currentPulses.length],
    decodedTokens: [...state.decodedTokens, decoded],
  };
}

export function keyerInsertWordSpace(state) {
  if (state.decodedTokens.length === 0) return state;
  if (state.decodedTokens[state.decodedTokens.length - 1] === ' ') return state;
  return {
    ...state,
    decodedTokens: [...state.decodedTokens, ' '],
  };
}

/**
 * Verwijdert het laatste getikte element (of het laatst afgeronde teken als lopend leeg is).
 */
export function keyerBackspace(state) {
  if (state.currentPulses.length > 0) {
    return {
      ...state,
      currentPulses: state.currentPulses.slice(0, -1),
      allPulses: state.allPulses.slice(0, -1),
    };
  }
  if (state.decodedTokens.length > 0) {
    const nextTokens = state.decodedTokens.slice(0, -1);
    const removedWasSpace = state.decodedTokens[state.decodedTokens.length - 1] === ' ';
    const prevCounts = Array.isArray(state.committedPulseCounts) ? state.committedPulseCounts : [];
    const removeCount = removedWasSpace
      ? 0
      : prevCounts.length > 0
        ? prevCounts[prevCounts.length - 1]
        : (state.committedPatterns[state.committedPatterns.length - 1] || '').length;
    return {
      ...state,
      decodedTokens: nextTokens,
      committedPatterns: removedWasSpace
        ? state.committedPatterns
        : state.committedPatterns.slice(0, -1),
      committedPulseCounts: removedWasSpace ? prevCounts : prevCounts.slice(0, -1),
      allPulses: removeCount > 0 ? state.allPulses.slice(0, Math.max(0, state.allPulses.length - removeCount)) : state.allPulses,
    };
  }
  return state;
}

export function keyerClear(state) {
  return createKeyerState({ tolerance: state.tolerance, ditMs: state.ditMs });
}

export function keyerGetDecodedText(state) {
  return state.decodedTokens.join('').replace(/\s+/g, ' ').trim();
}

/**
 * Vergelijkt een geseinde reeks (patronen + tekst) met een doel-teken of doel-woord.
 */
export function evaluateKeyedTarget(state, targetText) {
  const expectedTokens = String(targetText ?? '')
    .trim()
    .toUpperCase()
    .match(/<[A-Z]+>|[^\s]/g) || [];

  const finalized = state.currentPulses.length > 0
    ? keyerCommitCurrent(state, expectedTokens[state.decodedTokens.filter((t) => t !== ' ').length] || null)
    : state;

  const actualTokens = finalized.decodedTokens.filter((t) => t !== ' ');
  const expectedPatterns = expectedTokens.map((t) => normalizeMorseSymbols(getMorsePattern(t) || ''));
  const actualPatterns = finalized.committedPatterns.map((p) => normalizeMorseSymbols(p));

  const exactMatch =
    expectedPatterns.length > 0 &&
    expectedPatterns.length === actualPatterns.length &&
    expectedPatterns.every((pat, idx) => Boolean(pat) && pat === actualPatterns[idx]);

  const quality = analyzeKeyingQuality(finalized.allPulses, {
    tolerance: finalized.tolerance,
    ditMs: finalized.ditMs,
  });

  return {
    passed: exactMatch,
    expectedTokens,
    actualTokens,
    expectedPatterns,
    actualPatterns,
    decodedText: keyerGetDecodedText(finalized),
    quality,
  };
}
