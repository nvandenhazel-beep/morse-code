/**
 * Compact Seindossier (naslag-spiekkaart per wereld, geïnspireerd op LAN-PLAN Velddossier).
 * Bevat klikbare voorbeluister-tegels, ITU 1:3:7 timing, VOR 1020 Hz bakens,
 * cijfersymmetrie en Q-codes.
 */

import {
  escapeMorseHtml,
  formatVisualMorse,
  getMorsePattern,
  getTokenSoundSyllables,
} from '../../engine/morse/morseTable.js';

function renderTokenChipsHtml(tokens) {
  return `<div class="mc-dossier-chip-grid">${tokens
    .map((tok) => {
      const pat = getMorsePattern(tok) || '';
      const sound = getTokenSoundSyllables(tok);
      const safeTok = escapeMorseHtml(tok);
      return `
        <button type="button" class="mc-dossier-chip" data-preview-token="${safeTok}" title="Klik om ${safeTok} te beluisteren">
          <span class="mc-dossier-chip-tok">${safeTok}</span>
          <span class="mc-dossier-chip-code">${formatVisualMorse(pat)}</span>
          <span class="mc-dossier-chip-sound">${escapeMorseHtml(sound)}</span>
        </button>
      `;
    })
    .join('')}</div>`;
}

function buildDossierSections(dictionary) {
  const beacons = dictionary?.beacons || [];
  const qCodes = dictionary?.qCodes || [];
  const prosigns = dictionary?.prosigns || [];

  return [
    {
      id: 'world-1',
      tab: '1 · Basis & 1:3:7',
      title: 'ITU-R M.1677-1 Timing & Basispost',
      html: `
        <div class="mc-dossier-callout">
          <strong>Ritme-regel (1 : 3 : 1 : 3 : 7):</strong>
          <code>dit = 1</code> · <code>dah = 3</code> · pauze binnen letter = <code>1</code> · tussen letters = <code>3</code> · tussen woorden = <code>7</code>.
          Luister naar het <em>gehele klankbeeld</em>, tel geen puntjes!
        </div>
        ${renderTokenChipsHtml(['K', 'M', 'U', 'R', 'E', 'S', 'O', '<SOS>'])}
        <p class="mc-dossier-note">Klik op een tegel om direct het klankbeeld te horen. <strong>&lt;SOS&gt;</strong> wordt zonder letterpauzes aaneengesloten geseind.</p>
      `,
    },
    {
      id: 'world-2',
      tab: '2 · Veldpost',
      title: 'Off-Grid Letters & Spiegelparen',
      html: `
        ${renderTokenChipsHtml(['N', 'A', 'P', 'T', 'L', 'W', 'I'])}
        <ul class="mc-dossier-list">
          <li><strong>Spiegelparen:</strong> <code>N</code> (—·) ↔ <code>A</code> (·—) en <code>K</code> (—·—) ↔ <code>R</code> (·—·).</li>
          <li><strong>Dit-trap:</strong> <code>E</code> (1) · <code>I</code> (2) · <code>S</code> (3) · later <code>H</code> (4) en <code>5</code> (5).</li>
          <li><strong>QSB (Fading):</strong> wisselend volume op de kortegolf — blijf op het ritme focussen!</li>
        </ul>
      `,
    },
    {
      id: 'world-3',
      tab: '3 · Luchtvaart',
      title: 'Luchtvaartbakens (VOR / ILS · 1020 Hz)',
      html: `
        ${renderTokenChipsHtml(['J', 'Z', 'F', 'Y', 'C', 'V', 'G'])}
        <table class="mc-dossier-table">
          <thead><tr><th>ID</th><th>Station</th><th>Kenmerk</th></tr></thead>
          <tbody>
            ${beacons
              .map(
                (b) => `
                <tr>
                  <td><strong>${escapeMorseHtml(b.id)}</strong></td>
                  <td>${escapeMorseHtml(b.name)}</td>
                  <td class="mc-mono">${escapeMorseHtml(b.freq)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `,
    },
    {
      id: 'world-4',
      tab: '4 · Kustwacht & 0–9',
      title: 'Volledig Alfabet, Cijferlogica & Aldis Seinlamp',
      html: `
        ${renderTokenChipsHtml(['H', 'B', 'D', 'X', 'Q'])}
        <div class="mc-dossier-callout">
          <strong>5-Elementen Cijferlogica:</strong> elk cijfer heeft 5 slagen. <code>1–5</code> beginnen met dat aantal dits; <code>6–0</code> beginnen met dahs (<code>6 = —····</code>, <code>0 = —————</code>).
        </div>
        ${renderTokenChipsHtml(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'])}
        <p class="mc-dossier-note"><strong>SOLAS V &amp; EMCON:</strong> Schepen boven 150 GT dragen verplicht een daglicht-seinlamp voor optische morse onder radiostilte.</p>
      `,
    },
    {
      id: 'world-5',
      tab: '5 · CW & Q-codes',
      title: 'Prosigns, Moderne Tekens & Q-codes',
      html: `
        ${renderTokenChipsHtml(['.', ',', '?', '/', '@', '<AR>', '<SK>', '<KN>', '<BT>'])}
        <table class="mc-dossier-table">
          <thead><tr><th>Code</th><th>Betekenis op de band</th></tr></thead>
          <tbody>
            ${prosigns
              .map(
                (p) =>
                  `<tr><td class="mc-mono"><strong>${escapeMorseHtml(p.code)}</strong></td><td>${escapeMorseHtml(p.meaning)}</td></tr>`
              )
              .join('')}
            ${qCodes
              .map(
                (q) =>
                  `<tr><td class="mc-mono"><strong>${escapeMorseHtml(q.code)}</strong></td><td>${escapeMorseHtml(q.meaning)}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
      `,
    },
  ];
}

export function renderSeindossierModal({ activeWorldId, dictionary, onSelectTab, onPreviewToken, onClose }) {
  const sections = buildDossierSections(dictionary);
  const current = sections.find((s) => s.id === activeWorldId) || sections[0];

  const backdrop = document.createElement('div');
  backdrop.className = 'mc-modal-backdrop';
  backdrop.id = 'mc-seindossier-modal';
  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) onClose();
  });

  const card = document.createElement('div');
  card.className = 'mc-modal-card mc-dossier-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Morse Seindossier');

  const head = document.createElement('div');
  head.className = 'mc-dossier-head';
  head.innerHTML = `
    <div>
      <div class="mc-kicker">ITU-R M.1677-1 Naslag · Geen fout-straf</div>
      <h2 class="mc-dossier-title">Seindossier</h2>
    </div>
  `;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'mc-dossier-close';
  closeBtn.className = 'mc-btn';
  closeBtn.textContent = 'Sluiten (Esc)';
  closeBtn.addEventListener('click', onClose);
  head.appendChild(closeBtn);
  card.appendChild(head);

  const tabs = document.createElement('div');
  tabs.className = 'mc-tabs';
  tabs.setAttribute('role', 'tablist');
  for (const sec of sections) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mc-tab${sec.id === current.id ? ' active' : ''}`;
    btn.textContent = sec.tab;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', sec.id === current.id ? 'true' : 'false');
    btn.addEventListener('click', () => onSelectTab(sec.id));
    tabs.appendChild(btn);
  }
  card.appendChild(tabs);

  const body = document.createElement('div');
  body.className = 'mc-dossier-body';
  body.innerHTML = `
    <h3 class="mc-dossier-sub">${current.title}</h3>
    ${current.html}
  `;

  body.querySelectorAll('[data-preview-token]').forEach((el) => {
    el.addEventListener('click', () => {
      const tok = el.getAttribute('data-preview-token');
      if (tok && onPreviewToken) onPreviewToken(tok);
    });
  });

  card.appendChild(body);

  const foot = document.createElement('div');
  foot.className = 'mc-dossier-foot';
  foot.innerHTML = `
    <span>Tip: zonder Seindossier én zonder punt-streep-hulp haal je <strong>3 ★</strong>! · <kbd class="mc-kbd">Esc</kbd> sluiten</span>
  `;
  card.appendChild(foot);

  backdrop.appendChild(card);
  return backdrop;
}
