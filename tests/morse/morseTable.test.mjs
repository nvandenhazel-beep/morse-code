import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeToMorse,
  decodeMorsePattern,
  decodeMorseSequence,
  tokenizeMorseText,
  patternToSoundSyllables,
  getConfusionNeighbors,
} from '../../js/engine/morse/morseTable.js';

test('encodes ITU-R M.1677-1 letters, digits, @ and prosigns accurately', () => {
  assert.equal(encodeToMorse('SOS'), '... --- ...');
  assert.equal(encodeToMorse('<SOS>'), '...---...');
  assert.equal(encodeToMorse('CQ 73'), '-.-. --.- / --... ...--');
  assert.equal(encodeToMorse('A@B'), '.- .--.-. -...');
  assert.equal(encodeToMorse('<AR> <SK>'), '.-.-. / ...-.-');
});

test('tokenizes prosigns without splitting them into separate letters', () => {
  assert.deepEqual(tokenizeMorseText('CQ <AR> <SOS>'), ['C', 'Q', ' ', '<AR>', ' ', '<SOS>']);
});

test('decodes patterns and sequences including equivalents', () => {
  assert.equal(decodeMorsePattern('.-.'), 'R');
  assert.equal(decodeMorsePattern('...---...'), '<SOS>');
  assert.equal(decodeMorsePattern('.-.-.', '<AR>'), '<AR>');
  assert.equal(decodeMorsePattern('-...-', '<BT>'), '<BT>');
  assert.equal(decodeMorseSequence('... .--. .-.. / --... ...--'), 'SPL 73');
});

test('generates auditory sound syllables and confusion neighbors', () => {
  assert.equal(patternToSoundSyllables('.-.'), 'di-dah-dit');
  assert.equal(patternToSoundSyllables('-.-'), 'dah-di-dah');
  assert.ok(getConfusionNeighbors('H').includes('S'));
  assert.ok(getConfusionNeighbors('H').includes('5'));
});
