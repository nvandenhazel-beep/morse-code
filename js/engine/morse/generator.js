/**
 * Procedurele generator voor de 5× ∞ Eindeloze modi en Spaced Retrieval (Herhaal-oproep).
 * Gebruikt deterministische seeded PRNG uit rng.js zodat elk ticket reproduceerbaar is.
 */

import { createRng } from '../rng.js';
import { getConfusionNeighbors, getMorsePattern } from './morseTable.js';
import { pickWeakTokens } from './progress.js';

const ENDLESS_WORLD_POOLS = Object.freeze({
  'world-1': {
    title: 'Eindeloze Basisdienst',
    charWpm: 18,
    farnsworthWpm: 8,
    toneHz: null,
    mode: 'audio',
    tokens: ['K', 'M', 'U', 'R', 'E', 'S', 'O'],
    words: ['ROK', 'MES', 'OOR', 'SOM', 'KUS', 'REM', 'OOM', 'KURK', '<SOS>'],
    scenario: 'Korte herhaaloproep op de basispost: herken, vertaal en sein feilloos op gehoor.',
    completionEffect: 'Basisverbinding bevestigd met een loepzuiver ritme.',
  },
  'world-2': {
    title: 'Eindeloze Nooddienst',
    charWpm: 18,
    farnsworthWpm: 10,
    toneHz: null,
    mode: 'audio',
    qsb: 0.2,
    tokens: ['N', 'A', 'P', 'T', 'L', 'W', 'I', 'K', 'M', 'U', 'R', 'E', 'S', 'O'],
    words: ['WATER', 'LAMP', 'PAD', 'NOOD', 'POST', 'WIND', 'KAMP', 'PLAN', 'TOON'],
    scenario: 'Off-grid veldbericht met lichte signaalvariatie: houd de hulplijn foutloos open.',
    completionEffect: 'Het veldteam heeft je noodcoördinatie zonder fouten ontvangen.',
  },
  'world-3': {
    title: 'Eindeloze Bakenwacht',
    charWpm: 18,
    farnsworthWpm: 11,
    toneHz: 1020,
    mode: 'audio',
    tokens: ['J', 'Z', 'F', 'Y', 'C', 'V', 'G', 'S', 'P', 'L', 'R', 'T', 'M', 'A', 'E'],
    words: ['SPL', 'RTM', 'PAM', 'AMS', 'EEL', 'SPY', 'GZR', 'VLF', 'JFK', 'TEST'],
    scenario: 'Cockpit-check op 1020 Hz: verifieer 3-letterige VOR/ILS-bakens en ontmasker TEST.',
    completionEffect: 'Alle navigatiebakens op de nadering zijn betrouwbaar geverifieerd.',
  },
  'world-4': {
    title: 'Eindeloze Kustwacht',
    charWpm: 18,
    farnsworthWpm: 12,
    toneHz: null,
    mode: 'lamp',
    tokens: ['H', 'B', 'D', 'X', 'Q', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    words: ['KUST', 'BOOT', 'H5', 'B6', 'N52', 'E04', 'Q2', 'X9', 'D4'],
    scenario: 'Optische wacht met de SOLAS Aldis-seinlamp: lees lichtflitsen en sein kort terug.',
    completionEffect: 'Het passerende schip bevestigt jouw koers- en seinlampbericht.',
  },
  'world-5': {
    title: 'Eindeloze DX-Dienst',
    charWpm: 20,
    farnsworthWpm: 18,
    toneHz: null,
    mode: 'audio',
    qrn: 0.14,
    tokens: ['.', ',', '?', '/', '@', '<AR>', '<SK>', '<KN>', '<BT>'],
    words: ['CQ', 'QTH', 'QSL', 'QRS', 'QRM', 'QRN', 'RST', '599', '73', 'PA3NL', 'PD2CW', '<AR>', '<SK>'],
    scenario: 'Kortegolf CW-oproep op 20 WPM met subtiele bandruis: verwerk Q-codes en roepnamen.',
    completionEffect: 'DX-verbinding gelogd met signaalrapport 599 — 73!',
  },
});

function buildChoices(rng, correct, pool, count = 4) {
  const chosen = [correct];
  const neighbors = getConfusionNeighbors(correct).filter((n) => pool.includes(n) && n !== correct);
  for (const nb of rng.shuffle(neighbors)) {
    if (chosen.length >= count) break;
    if (!chosen.includes(nb)) chosen.push(nb);
  }
  const rest = rng.shuffle(pool.filter((x) => !chosen.includes(x)));
  for (const item of rest) {
    if (chosen.length >= count) break;
    chosen.push(item);
  }
  return rng.shuffle(chosen);
}

/**
 * Genereert een deterministisch eindeloos ticket (6 gevarieerde micro-opdrachten) voor een wereld.
 */
export function generateEndlessMorseLevel(worldId, seed = 1001, rngFactory = createRng, progress = null) {
  const cfg = ENDLESS_WORLD_POOLS[worldId] || ENDLESS_WORLD_POOLS['world-1'];
  const rng = rngFactory(`morse:${worldId}:${seed}`);

  // Prioriteer zwakkere tekens voor spaced retrieval
  const weak = progress ? pickWeakTokens(progress, cfg.tokens, 4) : [];
  const tokenPool = [...new Set([...weak, ...rng.shuffle(cfg.tokens)])];
  const wordPool = rng.shuffle(cfg.words);

  const t1 = tokenPool[0] || cfg.tokens[0];
  const t2 = tokenPool[1] || cfg.tokens[1 % cfg.tokens.length];
  const w1 = wordPool[0] || 'SOS';
  const w2 = wordPool[1] || wordPool[0] || 'CQ';
  const t3 = tokenPool[2] || cfg.tokens[2 % cfg.tokens.length];
  const w3 = wordPool[2] || w1;

  const isLamp = cfg.mode === 'lamp';

  const steps = [
    {
      id: `end-${seed}-1`,
      type: 'recognize',
      prompt: isLamp ? 'Lees het lichtsignaal op de seinlamp' : 'Herken dit teken op gehoor',
      target: t1,
      answer: t1,
      focusToken: t1,
      choices: buildChoices(rng, t1, cfg.tokens, 4),
      lampOnly: false,
      showLamp: isLamp,
    },
    {
      id: `end-${seed}-2`,
      type: 'recognize',
      prompt: isLamp ? 'Welk teken flitst hier over de brug?' : 'Welk klankbeeld hoor je?',
      target: t2,
      answer: t2,
      focusToken: t2,
      choices: buildChoices(rng, t2, cfg.tokens, 4),
      lampOnly: false,
      showLamp: isLamp,
    },
    {
      id: `end-${seed}-3`,
      type: 'translate',
      prompt: 'Vertaal het ontvangen signaal',
      target: w1,
      answer: w1,
      focusToken: w1,
      showLamp: isLamp,
    },
    {
      id: `end-${seed}-4`,
      type: 'build_code',
      prompt: `Bouw het morse-ritme voor "${t3}"`,
      target: t3,
      answer: t3,
      expectedMorse: getMorsePattern(t3) || '.-',
      focusToken: t3,
    },
    {
      id: `end-${seed}-5`,
      type: 'key_send',
      prompt: `Sein "${t1}" met de handseinsleutel`,
      target: t1,
      answer: t1,
      focusToken: t1,
      showLamp: isLamp,
    },
    {
      id: `end-${seed}-6`,
      type: 'key_send',
      prompt: `Sluit het ticket af: sein "${w2.length <= 4 ? w2 : w3.slice(0, 3)}"`,
      target: w2.length <= 4 ? w2 : w3.slice(0, 3),
      answer: w2.length <= 4 ? w2 : w3.slice(0, 3),
      focusToken: w2.length <= 4 ? w2 : w3.slice(0, 3),
      showLamp: isLamp,
    },
  ];

  return {
    id: `endless-${worldId}-${seed}`,
    worldId,
    order: 99,
    endless: true,
    seed,
    title: `${cfg.title} #${seed - 1000}`,
    missionGoal: 'Voltooi 6 wisselende signalen (herkennen, vertalen & seinen) foutloos voor je reeks.',
    scenario: cfg.scenario,
    completionEffect: cfg.completionEffect,
    charWpm: cfg.charWpm,
    farnsworthWpm: cfg.farnsworthWpm,
    toneHz: cfg.toneHz,
    qsb: cfg.qsb || 0,
    qrn: cfg.qrn || 0,
    steps,
  };
}
