/**
 * Vrije Seinbank & Vertaler (sandboxView.js):
 * - Tekst -> Morse omzetter met klikvrije audio, Aldis-seinlamp en instelbare WPM/Hz
 * - Zelf Seinen -> Tekst met de grote tactiele Straight Key, automatische letter-commit en CW {} inspecteur
 */

import {
  encodeToMorse,
  escapeMorseHtml,
  formatVisualMorse,
  keyerGetCurrentPattern,
  keyerGetDecodedText,
  patternToSoundSyllables,
  tokenizeMorseText,
} from '../../engine/morse/index.js';
import { renderSignalInspector } from './signalInspectorView.js';

export function renderSandboxView({
  sandboxText,
  sandboxWpm,
  sandboxFarnsworthWpm,
  sandboxLampActive,
  keyerState,
  toneHz,
  audioMuted,
  onBackToMap,
  onToggleAudio,
  onChangeText,
  onChangeWpm,
  onPlayText,
  onStopPlay,
  onKeyDown,
  onKeyUp,
  onBackspaceKeyer,
  onClearKeyer,
  onCommitKeyer,
}) {
  const root = document.createElement('div');
  root.className = 'mc-app';

  const topbar = document.createElement('header');
  topbar.className = 'mc-topbar';
  topbar.innerHTML = `
    <div class="mc-brand">
      <button type="button" class="mc-btn" id="mc-sandbox-back">← Kaart</button>
      <div>
        <h1 class="mc-brand-title">Seinbank &amp; Vertaler</h1>
        <div class="mc-brand-sub">Vrij experimenteren · Audio, Aldis-seinlamp &amp; Straight Key</div>
      </div>
    </div>
    <div class="mc-topbar-actions">
      <button type="button" class="mc-btn" id="mc-sandbox-audio">${audioMuted ? '🔇' : '🔊'}</button>
    </div>
  `;
  topbar.querySelector('#mc-sandbox-back').addEventListener('click', onBackToMap);
  topbar.querySelector('#mc-sandbox-audio').addEventListener('click', onToggleAudio);
  root.appendChild(topbar);

  const main = document.createElement('main');
  main.className = 'mc-sandbox-layout';

  // Panel 1: Tekst -> Morse & Speler
  const encoded = encodeToMorse(sandboxText);
  const tokens = tokenizeMorseText(sandboxText).filter((t) => t !== ' ');
  const syllables = tokens
    .slice(0, 14)
    .map((t) => `${escapeMorseHtml(t)}: ${patternToSoundSyllables(encodeToMorse(t))}`)
    .join(' · ');

  const leftCard = document.createElement('section');
  leftCard.className = 'mc-studio-card';
  leftCard.innerHTML = `
    <div class="mc-kicker">Encoder · Tekst → Morse</div>
    <h2 class="mc-card-title">Vertaal &amp; Beluister</h2>
    <label class="mc-field-label" for="mc-sandbox-input">Typ tekst, cijfers of prosigns (bijv. <code>CQ DE PA3 &lt;SOS&gt;</code>)</label>
    <input type="text" id="mc-sandbox-input" class="mc-text-input mc-mono" value="${escapeMorseHtml(sandboxText)}" maxlength="64" placeholder="Typ hier je bericht…" />

    <div class="mc-morse-readout" id="mc-sandbox-encoded">${encoded ? formatVisualMorse(encoded) : '<span class="mc-muted">Typ tekst om de ITU-morsecode te zien…</span>'}</div>
    ${syllables ? `<div class="mc-syllables-line">${syllables}</div>` : ''}

    <div class="mc-sandbox-controls">
      <label class="mc-slider-label">
        <span>Snelheid: <strong class="mc-mono">${sandboxWpm} WPM</strong></span>
        <input type="range" id="mc-sandbox-wpm" min="4" max="25" step="1" value="${sandboxWpm}" />
      </label>
      <div class="mc-control-row">
        <button type="button" class="mc-btn mc-btn-primary" id="mc-sandbox-play">▶ Speel Audio + Lamp</button>
        <button type="button" class="mc-btn" id="mc-sandbox-play-lamp">💡 Alleen Seinlamp</button>
        <button type="button" class="mc-btn" id="mc-sandbox-stop">■ Stop</button>
      </div>
    </div>

    <div class="mc-aldis-mini-wrap">
      <div class="mc-aldis-lamp small${sandboxLampActive ? ' lit' : ''}" id="mc-sandbox-lamp">
        <div class="mc-aldis-core"></div>
      </div>
      <div class="mc-aldis-caption">
        <strong>Aldis Daglicht-Seinlamp</strong>
        <span>Knippert synchroon op ${sandboxWpm}/${sandboxFarnsworthWpm} WPM (${toneHz} Hz)</span>
      </div>
    </div>
  `;

  const inputEl = leftCard.querySelector('#mc-sandbox-input');
  inputEl.addEventListener('input', (ev) => onChangeText(ev.target.value));

  const wpmEl = leftCard.querySelector('#mc-sandbox-wpm');
  wpmEl.addEventListener('input', (ev) => onChangeWpm(Number(ev.target.value)));

  leftCard.querySelector('#mc-sandbox-play').addEventListener('click', () => onPlayText(false));
  leftCard.querySelector('#mc-sandbox-play-lamp').addEventListener('click', () => onPlayText(true));
  leftCard.querySelector('#mc-sandbox-stop').addEventListener('click', onStopPlay);

  // Panel 2: Live Straight Key Decoder
  const currentPat = keyerGetCurrentPattern(keyerState);
  const decodedText = keyerGetDecodedText(keyerState);

  const rightCard = document.createElement('section');
  rightCard.className = 'mc-studio-card';
  rightCard.innerHTML = `
    <div class="mc-kicker">Decoder · Handseinsleutel → Tekst</div>
    <h2 class="mc-card-title">Vrije Straight Key Oefenbank</h2>

    <div class="mc-decoded-screen">
      <div class="mc-decoded-text mc-mono" id="mc-sandbox-decoded">${decodedText ? escapeMorseHtml(decodedText) : '<span class="mc-muted">Sein met Spatiebalk of tik op de sleutel…</span>'}</div>
      <div class="mc-current-pulses mc-mono" id="mc-sandbox-current">${currentPat ? formatVisualMorse(currentPat) : '·'}</div>
    </div>

    <div class="mc-key-stage">
      <button type="button" id="mc-sandbox-key" class="mc-straight-key${keyerState.isDown ? ' pressed' : ''}">
        <span class="mc-key-led${keyerState.isDown ? ' lit' : ''}"></span>
        <span class="mc-key-label">STRAIGHT KEY</span>
        <span class="mc-key-sub">Spatiebalk of vasthouden · kort = dit · lang = dah</span>
      </button>
    </div>

    <div class="mc-control-row">
      <button type="button" class="mc-btn" id="mc-sandbox-commit">Teken afronden</button>
      <button type="button" class="mc-btn" id="mc-sandbox-backspace">⌫ Wis slag</button>
      <button type="button" class="mc-btn" id="mc-sandbox-clear">Alles wissen</button>
    </div>
  `;

  const keyBtn = rightCard.querySelector('#mc-sandbox-key');
  keyBtn.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    if (keyBtn.setPointerCapture) {
      try {
        keyBtn.setPointerCapture(ev.pointerId);
      } catch {
        // Negeer
      }
    }
    onKeyDown();
  });
  const releaseHandler = (ev) => {
    ev.preventDefault();
    onKeyUp();
  };
  keyBtn.addEventListener('pointerup', releaseHandler);
  keyBtn.addEventListener('pointercancel', releaseHandler);

  rightCard.querySelector('#mc-sandbox-commit').addEventListener('click', onCommitKeyer);
  rightCard.querySelector('#mc-sandbox-backspace').addEventListener('click', onBackspaceKeyer);
  rightCard.querySelector('#mc-sandbox-clear').addEventListener('click', onClearKeyer);

  // Live Signaal-Inspecteur eronder
  const inspector = renderSignalInspector({
    keyerState,
    targetText: sandboxText,
    charWpm: sandboxWpm,
    farnsworthWpm: sandboxFarnsworthWpm,
    toneHz,
  });
  rightCard.appendChild(inspector);

  main.append(leftCard, rightCard);
  root.appendChild(main);
  return root;
}
