/**
 * Foutloze meesterschapsregel, herhaalronde & 1–3 kwaliteitssterren voor Morse-Code:
 * - Tijdens de les blijf je doorspelen (geen harde afbraak bij fouten).
 * - Foutief beantwoorde opdrachten komen aan het einde van de les terug in de Herhaalronde.
 * - Alleen bij 0 fouten in de hoofdronde is het level gehaald (volgend level komt vrij).
 * - Bij 0 fouten bepalen luister-/ritmekwaliteit en hulpmiddelengebruik of je 1, 2 of 3 sterren haalt.
 */

import { isSameMorseValue, normalizeMorseSymbols } from './morseTable.js';

export function createLessonSession(level) {
  const steps = Array.isArray(level?.steps) ? level.steps : [];
  return {
    level,
    phase: steps.length > 0 ? 'main' : 'summary', // 'main' | 'drill' | 'summary'
    mainIndex: 0,
    totalMainSteps: steps.length,
    drillQueue: [],
    drillCompletedCount: 0,
    mistakes: 0,
    missedStepIds: [],
    visualAidUsedCount: 0,
    dossierOpened: false,
    hintsUsedCount: 0,
    extraAudioReplays: 0,
    keyingScores: [], // 0..1 scores van alle Straight Key stappen
    attemptLogs: [], // { stepId, token, correct, phase, expected, actual }
    lastFeedback: null,
    result: null,
  };
}

export function getCurrentLessonStep(session) {
  if (!session) return null;
  if (session.phase === 'main') {
    return session.level.steps[session.mainIndex] || null;
  }
  if (session.phase === 'drill') {
    return session.drillQueue[0] || null;
  }
  return null;
}

export function markVisualAidUsed(session) {
  return {
    ...session,
    visualAidUsedCount: session.visualAidUsedCount + 1,
  };
}

export function markDossierOpened(session) {
  return {
    ...session,
    dossierOpened: true,
  };
}

export function markHintUsed(session) {
  return {
    ...session,
    hintsUsedCount: session.hintsUsedCount + 1,
  };
}

export function markExtraAudioReplay(session) {
  return {
    ...session,
    extraAudioReplays: session.extraAudioReplays + 1,
  };
}

/**
 * Controleert of het antwoord van een stap klopt (herkennen, vertalen, code-bouwer of zelf seinen).
 */
export function checkStepAnswer(step, userAnswer) {
  if (!step) return false;
  if (step.type === 'build_code') {
    const exp = normalizeMorseSymbols(step.expectedMorse || '');
    const got = normalizeMorseSymbols(userAnswer || '');
    return Boolean(exp) && exp === got;
  }
  if (step.type === 'key_send') {
    if (typeof userAnswer === 'object' && userAnswer !== null && 'passed' in userAnswer) {
      return Boolean(userAnswer.passed);
    }
    return isSameMorseValue(userAnswer, step.target);
  }
  return isSameMorseValue(userAnswer, step.answer ?? step.target);
}

/**
 * Berekent 1–3 kwaliteitssterren en concrete qualityTips (uitsluitend bij 0 fouten).
 */
export function evaluateMorseQuality(session) {
  if (session.mistakes > 0) {
    return {
      passed: false,
      stars: 0,
      avgTimingScore: null,
      qualityTips: [
        'Maak het level foutloos (0 fouten) om het vrij te spelen en sterren te verdienen.',
      ],
    };
  }

  const tips = [];
  let penalties = 0;

  if (session.visualAidUsedCount > 0) {
    penalties += 1;
    const isOptical = session.level?.lampMode === 'optical_only';
    tips.push(
      isOptical
        ? 'Speel zonder visuele punt-streep spiek-hulp (lees rechtstreeks van de seinlamp) voor 3 sterren.'
        : 'Speel zonder visuele punt-streep spiek-hulp (luister op klankbeeld) voor 3 sterren.'
    );
  }

  if (session.dossierOpened) {
    penalties += 1;
    tips.push('Voltooi de ronde zonder het Seindossier te openen voor 3 sterren.');
  }

  if (session.hintsUsedCount > 0) {
    penalties += 1;
    tips.push('Haal het level zonder extra diagnostische hints voor 3 sterren.');
  }

  const hasKeying = session.keyingScores.length > 0;
  const avgTimingScore = hasKeying
    ? Number(
        (
          session.keyingScores.reduce((a, b) => a + b, 0) / session.keyingScores.length
        ).toFixed(2)
      )
    : null;

  if (hasKeying && avgTimingScore < 0.72) {
    penalties += 1;
    tips.push('Houd je Straight Key dit:dah-verhouding strakker rond 1:3 voor 3 sterren.');
  }

  const stars = penalties === 0 ? 3 : penalties === 1 ? 2 : 1;

  return {
    passed: true,
    stars,
    avgTimingScore,
    qualityTips: tips,
  };
}

/**
 * Verwerkt het indienen van een antwoord op de huidige stap.
 * Houdt bij of de les naar de volgende stap, naar de Herhaalronde ('drill') of naar 'summary' gaat.
 */
export function submitLessonAnswer(session, { answer, passedOverride = null, keyingQuality = null, feedback = null }) {
  if (!session || session.phase === 'summary') return session;
  const step = getCurrentLessonStep(session);
  if (!step) return session;

  const isCorrect = passedOverride !== null ? Boolean(passedOverride) : checkStepAnswer(step, answer);
  const focusToken = String(step.focusToken || step.target || step.answer || '').toUpperCase();

  const nextLogs = [
    ...session.attemptLogs,
    {
      stepId: step.id,
      token: focusToken,
      correct: isCorrect,
      phase: session.phase,
      expected: step.answer ?? step.target,
      actual: typeof answer === 'object' ? answer?.decodedText ?? '' : String(answer ?? ''),
    },
  ];

  const nextKeyingScores =
    isCorrect && keyingQuality && Number.isFinite(keyingQuality.score)
      ? [...session.keyingScores, keyingQuality.score]
      : session.keyingScores;

  if (session.phase === 'main') {
    let nextMistakes = session.mistakes;
    let nextMissedIds = session.missedStepIds;
    let nextDrillQueue = session.drillQueue;

    if (!isCorrect) {
      nextMistakes += 1;
      if (!nextMissedIds.includes(step.id)) {
        nextMissedIds = [...nextMissedIds, step.id];
        nextDrillQueue = [...nextDrillQueue, step];
      }
    }

    const nextMainIndex = session.mainIndex + 1;
    const finishedMain = nextMainIndex >= session.totalMainSteps;

    if (!finishedMain) {
      return {
        ...session,
        mainIndex: nextMainIndex,
        mistakes: nextMistakes,
        missedStepIds: nextMissedIds,
        drillQueue: nextDrillQueue,
        keyingScores: nextKeyingScores,
        attemptLogs: nextLogs,
        lastFeedback: feedback || { correct: isCorrect, stepId: step.id },
      };
    }

    // Hoofdronde is klaar: start herhaalronde als er fouten waren, anders direct samenvatting
    if (nextDrillQueue.length > 0) {
      return {
        ...session,
        phase: 'drill',
        mainIndex: nextMainIndex,
        mistakes: nextMistakes,
        missedStepIds: nextMissedIds,
        drillQueue: nextDrillQueue,
        keyingScores: nextKeyingScores,
        attemptLogs: nextLogs,
        lastFeedback: feedback || { correct: isCorrect, stepId: step.id },
      };
    }

    const tempSession = {
      ...session,
      phase: 'summary',
      mainIndex: nextMainIndex,
      mistakes: nextMistakes,
      missedStepIds: nextMissedIds,
      drillQueue: [],
      keyingScores: nextKeyingScores,
      attemptLogs: nextLogs,
      lastFeedback: feedback || { correct: isCorrect, stepId: step.id },
    };

    return {
      ...tempSession,
      result: {
        ...evaluateMorseQuality(tempSession),
        mistakes: nextMistakes,
        totalMainSteps: session.totalMainSteps,
        drillCount: 0,
      },
    };
  }

  // Herhaalronde ('drill'): blijf oefenen tot elke gemiste stap goed is beantwoord
  const remaining = session.drillQueue.slice(1);
  const nextQueue = isCorrect ? remaining : [...remaining, step];
  const nextDrillCompleted = session.drillCompletedCount + (isCorrect ? 1 : 0);

  if (nextQueue.length > 0) {
    return {
      ...session,
      drillQueue: nextQueue,
      drillCompletedCount: nextDrillCompleted,
      keyingScores: nextKeyingScores,
      attemptLogs: nextLogs,
      lastFeedback: feedback || { correct: isCorrect, stepId: step.id },
    };
  }

  const finishedSession = {
    ...session,
    phase: 'summary',
    drillQueue: [],
    drillCompletedCount: nextDrillCompleted,
    keyingScores: nextKeyingScores,
    attemptLogs: nextLogs,
    lastFeedback: feedback || { correct: isCorrect, stepId: step.id },
  };

  return {
    ...finishedSession,
    result: {
      ...evaluateMorseQuality(finishedSession),
      mistakes: session.mistakes,
      totalMainSteps: session.totalMainSteps,
      drillCount: session.missedStepIds.length,
    },
  };
}
