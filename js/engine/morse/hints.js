/**
 * Contextbewuste diagnostische hints voor Morse-Code (geïnspireerd op LAN-PLAN hints.js).
 * Analyseert verwarringsparen, elementlengte, Straight Key ritme-ratio en praktijkcodes.
 */

import {
  decodeMorsePattern,
  formatVisualMorse,
  getConfusionNeighbors,
  getMorsePattern,
  getTokenSoundSyllables,
  normalizeMorseSymbols,
  tokenizeMorseText,
} from './morseTable.js';

export function diagnoseMorseMistake({ step, actualAnswer = '', actualPattern = '', keyingQuality = null }) {
  const expectedToken = String(step?.answer ?? step?.target ?? '').trim().toUpperCase();
  const rawActual = String(actualAnswer ?? '').trim().toUpperCase();
  const expPattern = normalizeMorseSymbols(step?.expectedMorse || getMorsePattern(expectedToken) || '');
  const gotPattern = normalizeMorseSymbols(actualPattern || getMorsePattern(rawActual) || '');
  const actualToken =
    step?.type === 'build_code' && gotPattern
      ? decodeMorsePattern(gotPattern) || rawActual
      : rawActual;

  // 1. Straight Key timing-probleem eerst herkennen
  if (step?.type === 'key_send' && keyingQuality) {
    if (keyingQuality.issue === 'dah_too_short') {
      return {
        code: 'DAH_TOO_SHORT',
        title: 'Dah was te kort',
        text: `Je verhouding was ${keyingQuality.ratio}:1 (ideaal is 3:1). Houd de seinsleutel voor een dah merkbaar langer ingedrukt voor "${expectedToken}" (${getTokenSoundSyllables(expectedToken)}).`,
      };
    }
    if (keyingQuality.issue === 'dah_too_long') {
      return {
        code: 'DAH_TOO_LONG',
        title: 'Dah erg lang aangehouden',
        text: `Je dah was ${keyingQuality.ratio}× langer dan je dit. Streef naar een vlot 1:3-ritme voor "${expectedToken}" (${getTokenSoundSyllables(expectedToken)}).`,
      };
    }
  }

  // 2. Specifiek luchtvaart-onderhoudsbaken (TEST)
  if (expectedToken === 'TEST' || step?.specialHint) {
    return {
      code: 'SCENARIO_TIP',
      title: 'Praktijk-tip',
      text: step.specialHint || 'Een luchtvaartbaken dat T-E-S-T uitzendt is in onderhoud en mag niet voor navigatie worden gebruikt.',
    };
  }

  // 3. Elementenvergelijking bij enkel teken of code-bouwer
  if (expPattern && gotPattern && expPattern !== gotPattern) {
    const neighbors = getConfusionNeighbors(expectedToken);
    if (actualToken && neighbors.includes(actualToken)) {
      return {
        code: 'CONFUSION_PAIR',
        title: `Verwarringspaar ${expectedToken} / ${actualToken}`,
        text: `Je koos/seinde ${actualToken} (${getTokenSoundSyllables(actualToken)}), maar het gezochte ritme was ${expectedToken} (${getTokenSoundSyllables(expectedToken)}). Let op het verschil in lengte of slotklank!`,
      };
    }

    if (expPattern.length === gotPattern.length + 1 && expPattern.startsWith(gotPattern)) {
      const missing = expPattern[expPattern.length - 1] === '-' ? 'dah (—)' : 'dit (·)';
      return {
        code: 'MISSING_ELEMENT',
        title: 'Eén element te weinig',
        text: `Bijna goed! Voor ${expectedToken} miste je aan het eind nog één ${missing} (${getTokenSoundSyllables(expectedToken)}).`,
      };
    }

    if (gotPattern.length === expPattern.length + 1 && gotPattern.startsWith(expPattern)) {
      return {
        code: 'EXTRA_ELEMENT',
        title: 'Eén element te veel',
        text: `Je seinde één element te veel. ${expectedToken} stopt eerder: ${getTokenSoundSyllables(expectedToken)} (${formatVisualMorse(expPattern)}).`,
      };
    }

    // Gespiegeld (dit <-> dah omgedraaid)
    const flipped = gotPattern.replace(/\./g, 'x').replace(/-/g, '.').replace(/x/g, '-');
    if (flipped === expPattern) {
      return {
        code: 'MIRRORED_PATTERN',
        title: 'Dit en dah omgewisseld',
        text: `Je had het spiegelbeeld! ${expectedToken} klinkt als ${getTokenSoundSyllables(expectedToken)} (${formatVisualMorse(expPattern)}).`,
      };
    }
  }

  // 4. Algemene duidelijke ritme-feedback
  const sound = getTokenSoundSyllables(expectedToken);
  if (sound) {
    const isPatternOnly = step?.type === 'pattern_pick';
    return {
      code: 'RHYTHM_MISMATCH',
      title: isPatternOnly
        ? `Bekijk het patroon van ${expectedToken}`
        : `Luister naar het ritme van ${expectedToken}`,
      text: `Het juiste antwoord is ${expectedToken} — klankbeeld: "${sound}" (${formatVisualMorse(expPattern)}). Deze komt in de herhaalronde direct terug!`,
    };
  }

  return {
    code: 'TEXT_MISMATCH',
    title: `Verwacht: ${expectedToken}`,
    text: `Jouw invoer was "${actualToken || '—'}", maar het signaal was "${expectedToken}". Luister rustig opnieuw in de herhaalronde.`,
  };
}

/**
 * Geeft een proactieve hint vóór het indienen van een antwoord (telt mee voor 3-sterren kwaliteitsregel).
 */
export function computeProactiveHint(step) {
  if (!step) return 'Luister naar het volledige klankbeeld voordat je kiest.';
  if (step.hint) return step.hint;
  const expectedToken = String(step.answer ?? step.target ?? '').trim().toUpperCase();
  const pat = getMorsePattern(expectedToken);
  if (pat) {
    const first = pat[0] === '-' ? 'een lange dah (—)' : 'een korte dit (·)';
    return `Dit teken bestaat uit ${pat.length} element${pat.length === 1 ? '' : 'en'} en begint met ${first}. Klankritme: ${getTokenSoundSyllables(expectedToken)}.`;
  }
  const toks = tokenizeMorseText(expectedToken).filter((t) => t !== ' ');
  const firstTok = toks[0] || '';
  const firstPat = getMorsePattern(firstTok);
  return firstPat
    ? `Het bericht telt ${toks.length} tekens en begint met "${firstTok}" (${getTokenSoundSyllables(firstTok)}).`
    : `Focus op de pauzes tussen de letters: elk blokje vormt één teken.`;
}
