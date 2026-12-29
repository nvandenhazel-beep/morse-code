/**
 * Internationale Morsecode-tabel volgens ITU-R M.1677-1 & ITU-R M.1172.
 * Pure, DOM-vrije module voor encoderen, decoderen, klankritmes en verwarringsparen.
 */

export const MORSE_TABLE = Object.freeze({
  // 26 Latijnse letters
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  // 10 Cijfers (altijd 5 elementen)
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
  '0': '-----',
  // Leestekens (incl. @ uit 2004)
  '.': '.-.-.-',
  ',': '--..--',
  '?': '..--..',
  '/': '-..-.',
  '@': '.--.-.',
  '-': '-....-',
  '=': '-...-',
  ':': '---...',
  '+': '.-.-.',
  // Prosigns (zonder letterspatie aan elkaar geseind)
  '<SOS>': '...---...',
  '<AR>': '.-.-.',
  '<SK>': '...-.-',
  '<KN>': '-.--.',
  '<BT>': '-...-',
});

export const REVERSE_MORSE_TABLE = Object.freeze(
  Object.entries(MORSE_TABLE).reduce((acc, [token, code]) => {
    // Voorkeur voor standaard prosigns of primaire tekens bij gelijke patronen
    if (!acc[code]) {
      acc[code] = token;
    }
    return acc;
  }, {})
);

/**
 * Alternatieve geldige matches voor gelijke ITU-patronen (bijv. <BT> en =, <AR> en +).
 */
export const MORSE_EQUIVALENTS = Object.freeze({
  '<AR>': ['<AR>', '+'],
  '+': ['+', '<AR>'],
  '<BT>': ['<BT>', '='],
  '=': ['=', '<BT>'],
});

/**
 * Veelvoorkomende verwarringsparen uit de moderne CW-leerpraktijk.
 */
export const MORSE_CONFUSION_PAIRS = Object.freeze({
  E: ['I', 'T'],
  I: ['E', 'S', 'U'],
  S: ['I', 'H', 'U', 'V'],
  H: ['S', '5', 'V'],
  '5': ['H', '4', '6'],
  T: ['E', 'M', 'N'],
  M: ['T', 'O', 'G'],
  O: ['M', '0'],
  K: ['R', 'C', 'X'],
  R: ['K', 'A', 'W', 'L'],
  U: ['S', 'V', 'F', 'A'],
  V: ['U', 'H', '4', 'S'],
  A: ['N', 'U', 'W', 'R'],
  N: ['A', 'D', 'T'],
  D: ['B', 'N', 'K', 'G'],
  B: ['D', '6', 'X'],
  '6': ['B', '5', '7'],
  F: ['L', 'U', 'P'],
  L: ['F', 'R', 'P'],
  P: ['X', 'J', 'W'],
  W: ['G', 'J', 'A', 'R'],
  G: ['W', 'Z', 'M', 'Q'],
  Q: ['Y', 'G', 'Z'],
  Y: ['Q', 'C', 'K'],
  C: ['Y', 'K', 'X'],
  X: ['P', 'B', 'K'],
  J: ['1', 'W', 'P'],
  Z: ['7', 'G', 'Q'],
});

export const KOCH_ORDER = Object.freeze([
  'K', 'M', 'U', 'R', 'E', 'S', 'O',
  'N', 'A', 'P', 'T', 'L', 'W', 'I',
  'J', 'Z', 'F', 'Y', 'C', 'V', 'G',
  'H', 'B', 'D', 'X', 'Q',
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '0',
]);

/**
 * Splitst een tekststring in Morse-tokens (herkent prosigns zoals <SOS>, <AR>, <SK>, <KN>, <BT> en spaties).
 */
export function tokenizeMorseText(input) {
  const upper = String(input ?? '').trim().toUpperCase();
  const tokens = [];
  let i = 0;
  while (i < upper.length) {
    if (upper[i] === ' ') {
      while (i < upper.length && upper[i] === ' ') i += 1;
      if (tokens.length > 0 && tokens[tokens.length - 1] !== ' ') {
        tokens.push(' ');
      }
      continue;
    }
    if (upper[i] === '<') {
      const end = upper.indexOf('>', i);
      if (end !== -1) {
        const prosign = upper.slice(i, end + 1);
        if (MORSE_TABLE[prosign]) {
          tokens.push(prosign);
          i = end + 1;
          continue;
        }
      }
    }
    tokens.push(upper[i]);
    i += 1;
  }
  return tokens;
}

export function getMorsePattern(token) {
  const key = String(token ?? '').toUpperCase();
  return MORSE_TABLE[key] || null;
}

export function encodeToMorse(text) {
  const tokens = tokenizeMorseText(text);
  const parts = [];
  for (const tok of tokens) {
    if (tok === ' ') {
      parts.push('/');
    } else if (MORSE_TABLE[tok]) {
      parts.push(MORSE_TABLE[tok]);
    }
  }
  return parts.join(' ');
}

export function decodeMorsePattern(pattern, expectedToken = null) {
  const normalized = normalizeMorseSymbols(pattern);
  if (!normalized) return null;
  if (expectedToken) {
    const exp = String(expectedToken).toUpperCase();
    const eqs = MORSE_EQUIVALENTS[exp];
    if (eqs) {
      for (const candidate of eqs) {
        if (MORSE_TABLE[candidate] === normalized) return exp;
      }
    }
    if (MORSE_TABLE[exp] === normalized) return exp;
  }
  return REVERSE_MORSE_TABLE[normalized] || null;
}

export function decodeMorseSequence(morseString) {
  const raw = String(morseString ?? '').trim();
  if (!raw) return '';
  const words = raw.split(/\s*\/\s*/);
  return words
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((code) => decodeMorsePattern(code) || '?')
        .join('')
    )
    .join(' ');
}

export function normalizeMorseSymbols(pattern) {
  return String(pattern ?? '')
    .replace(/[·•∙]/g, '.')
    .replace(/[—–−_]/g, '-')
    .replace(/[^.-]/g, '');
}

export function formatVisualMorse(pattern) {
  return String(pattern ?? '')
    .replace(/\./g, '·')
    .replace(/-/g, '—');
}

/**
 * Zet een morse-patroon om in uitgesproken ritmeklank (bijv. ".-." -> "di-dah-dit").
 * Ondersteunt geluidsgericht leren in het Seindossier.
 */
export function patternToSoundSyllables(pattern) {
  const norm = normalizeMorseSymbols(pattern);
  if (!norm) return '';
  const els = norm.split('');
  return els
    .map((el, idx) => {
      if (el === '-') return 'dah';
      return idx === els.length - 1 ? 'dit' : 'di';
    })
    .join('-');
}

export function getTokenSoundSyllables(token) {
  const pat = getMorsePattern(token);
  return pat ? patternToSoundSyllables(pat) : '';
}

export function getConfusionNeighbors(token) {
  const key = String(token ?? '').toUpperCase();
  return MORSE_CONFUSION_PAIRS[key] || [];
}

export function isSameMorseValue(a, b) {
  const na = String(a ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  const nb = String(b ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (na === nb) return true;
  const eqs = MORSE_EQUIVALENTS[nb];
  return Boolean(eqs && eqs.includes(na));
}

export function escapeMorseHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
