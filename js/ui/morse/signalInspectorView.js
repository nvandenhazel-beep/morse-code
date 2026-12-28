/**
 * Live Signaal-Inspecteur (CW {}) — het Morse-equivalent van de IOS-inspecteur in LAN-PLAN.
 * Toont real-time golfvorm/pulslengtes, werkelijke dit:dah-ratio in ms, WPM-schatting en ITU-code.
 */

import { analyzeKeyingQuality, getToleranceConfig } from '../../engine/morse/keyDecoder.js';
import { encodeToMorse, formatVisualMorse } from '../../engine/morse/morseTable.js';

export function renderSignalInspector({
  keyerState,
  targetText = '',
  charWpm = 18,
  farnsworthWpm = 8,
  toneHz = 620,
  onClose = null,
}) {
  const panel = document.createElement('aside');
  panel.className = 'mc-inspector-panel';
  panel.id = 'mc-signal-inspector';

  const pulses = keyerState?.allPulses || [];
  const quality = analyzeKeyingQuality(pulses, {
    tolerance: keyerState?.tolerance || 'normaal',
    ditMs: keyerState?.ditMs || null,
  });
  const tolCfg = getToleranceConfig(keyerState?.tolerance || 'normaal', keyerState?.ditMs || null);

  // Bouw visuele puls-balkjes (laatste 14 slagen)
  const recent = pulses.slice(-14);
  const barsHtml = recent.length
    ? recent
        .map((p) => {
          const widthPx = Math.max(10, Math.min(54, Math.round(p.durationMs / 6)));
          const cls = p.symbol === '-' ? 'dah' : 'dit';
          return `<div class="mc-scope-bar ${cls}" style="width:${widthPx}px" title="${p.symbol === '-' ? 'Dah' : 'Dit'}: ${p.durationMs} ms"><span>${p.durationMs}</span></div>`;
        })
        .join('')
    : '<div class="mc-scope-empty">Sein met de handseinsleutel om je live golfvorm en ms-timing te zien…</div>';

  const ratioTone =
    quality.rating === 'strak' ? 'ok' : quality.rating === 'goed' ? 'warn' : 'bad';

  const encodedTarget = targetText ? formatVisualMorse(encodeToMorse(targetText)) : '—';

  panel.innerHTML = `
    <div class="mc-inspector-head">
      <div>
        <div class="mc-kicker">CW {} · Live Signaal-Inspecteur</div>
        <div class="mc-inspector-sub">${toneHz} Hz · ${charWpm}/${farnsworthWpm} WPM</div>
      </div>
      ${onClose ? '<button type="button" class="mc-btn mc-btn-sm" id="mc-inspector-close">✕</button>' : ''}
    </div>

    <div class="mc-scope-screen">
      <div class="mc-scope-grid"></div>
      <div class="mc-scope-bars">${barsHtml}</div>
    </div>

    <div class="mc-inspector-metrics">
      <div class="mc-metric-box">
        <span class="mc-metric-lbl">Gem. Dit</span>
        <strong class="mc-mono">${quality.avgDitMs} ms</strong>
      </div>
      <div class="mc-metric-box">
        <span class="mc-metric-lbl">Gem. Dah</span>
        <strong class="mc-mono">${quality.avgDahMs} ms</strong>
      </div>
      <div class="mc-metric-box">
        <span class="mc-metric-lbl">Ratio (doel 3.0)</span>
        <strong class="mc-mono mc-tone-${ratioTone}">1 : ${quality.ratio.toFixed(1)}</strong>
      </div>
      <div class="mc-metric-box">
        <span class="mc-metric-lbl">Eigen Tempo</span>
        <strong class="mc-mono">${quality.estimatedWpm} WPM</strong>
      </div>
    </div>

    <div class="mc-inspector-meta">
      <div><span>Drempel dit/dah:</span> <code class="mc-mono">${Math.round(tolCfg.thresholdMs)} ms</code></div>
      <div><span>Ritmekwaliteit:</span> <span class="mc-pill mc-pill-${ratioTone}">${quality.rating} (${Math.round(quality.score * 100)}%)</span></div>
      ${
        targetText
          ? `<div class="mc-inspector-ref"><span>ITU-referentie:</span> <code class="mc-mono">${encodedTarget}</code></div>`
          : ''
      }
    </div>
  `;

  if (onClose) {
    const closeBtn = panel.querySelector('#mc-inspector-close');
    if (closeBtn) closeBtn.addEventListener('click', onClose);
  }

  return panel;
}
