/**
 * Studio-Werktafel voor micro-learning lessen (lessonView.js):
 * - Ondersteunt alle 6 opdrachtvormen: Morse Lezen (visual_read), Patroon Kiezen (pattern_pick), Herkennen (recognize), Vertalen (translate), Code-bouwer (build_code) en Zelf Seinen (key_send)
 * - Foutloze meesterschapsregel: fouten breken de les niet af, maar bouwen een Herhaalronde aan het eind
 * - Alleen bij 0 fouten haal je het level (1–3 kwaliteitssterren + qualityTips + completionEffect)
 * - Tactiele Straight Key, Aldis-seinlamp, Compact Seindossier en Live Signaal-Inspecteur (CW {})
 */

import {
  encodeToMorse,
  escapeMorseHtml,
  formatVisualMorse,
  getCurrentLessonStep,
  getMorsePattern,
  getTokenSoundSyllables,
  keyerGetCurrentPattern,
  keyerGetDecodedText,
  tokenizeMorseText,
} from '../../engine/morse/index.js';
import { renderSeindossierModal } from './seindossierView.js';
import { renderSignalInspector } from './signalInspectorView.js';

function renderBigStarsHtml(stars) {
  let html = '';
  for (let i = 1; i <= 3; i += 1) {
    html += `<span class="${i <= stars ? 'mc-star-filled' : 'mc-star-empty'}">★</span>`;
  }
  return html;
}

/**
 * Rendert proportionele 1:3 visuele Morse-blokken (ronde groene dit, brede amber dah)
 * gegroepeerd per teken, met data-morse-el indices voor live audio-synchronisatie.
 */
function renderVisualMorseBlocksHtml(targetText, { compact = false, asCard = false } = {}) {
  const tokens = tokenizeMorseText(targetText);
  let elIdx = 0;
  const groups = [];

  for (const tok of tokens) {
    if (tok === ' ') {
      groups.push('<span class="mc-vm-word-sep" aria-label="woordspatie"></span>');
      continue;
    }
    const pat = getMorsePattern(tok) || '';
    if (!pat) continue;
    const elsHtml = pat
      .split('')
      .map((sym) => {
        const cls = sym === '-' ? 'dah' : 'dit';
        const label = sym === '-' ? 'dah (lang)' : 'dit (kort)';
        const dataAttr = asCard ? '' : ` data-morse-el="${elIdx}"`;
        const html = `<span class="mc-vm-el ${cls}"${dataAttr} aria-label="${label}"></span>`;
        elIdx += 1;
        return html;
      })
      .join('');
    groups.push(`<span class="mc-vm-char-group">${elsHtml}</span>`);
  }

  if (asCard) {
    return `<div class="mc-pattern-blocks" aria-label="Morse-patroon">${groups.join('')}</div>`;
  }

  return `
    <div class="mc-visual-morse-stage${compact ? ' compact' : ''}" id="mc-visual-morse-stage">
      <div class="mc-vm-row">${groups.join('')}</div>
      ${
        compact
          ? ''
          : '<div class="mc-vm-legend"><span><i class="mc-vm-mini dit"></i> dit (1× kort)</span><span><i class="mc-vm-mini dah"></i> dah (3× lang)</span></div>'
      }
    </div>
  `;
}

export function renderLessonView({
  session,
  world,
  dictionary,
  nextLevel,
  keyerState,
  draftInput,
  buildCodeDraft,
  isPlayingSignal,
  signalLit,
  showVisualAidForStep,
  proactiveHintText,
  stepFeedback,
  showDossier,
  dossierWorldId,
  showInspector,
  audioMuted,
  toneHz,
  speedScale = 1.0,
  commitProgressPct,
  onBackToMap,
  onToggleDossier,
  onSelectDossierTab,
  onPreviewDossierToken,
  onToggleInspector,
  onCycleSpeedScale,
  onToggleAudio,
  onReplaySignal,
  onToggleVisualAid,
  onRequestHint,
  onSubmitChoice,
  onUpdateDraftInput,
  onSubmitTranslate,
  onAppendBuildSymbol,
  onBackspaceBuildSymbol,
  onSubmitBuildCode,
  onKeyDown,
  onKeyUp,
  onKeyBackspace,
  onKeyCommitChar,
  onKeyInsertSpace,
  onSubmitKeySend,
  onAdvanceAfterFeedback,
  onRestartLevel,
  onNextLevel,
}) {
  const root = document.createElement('div');
  root.className = 'mc-app mc-app-lesson';

  const level = session.level;
  const step = getCurrentLessonStep(session);
  const isDrill = session.phase === 'drill';
  const effectiveToneHz = level.toneHz || toneHz;
  const effCharWpm = Math.max(3, Math.round((level.charWpm || 10) * speedScale));
  const effFarnWpm = Math.min(effCharWpm, Math.max(3, Math.round((level.farnsworthWpm || 6) * speedScale)));
  const displayMistakes =
    session.mistakes + (session.phase === 'main' && stepFeedback && !stepFeedback.correct ? 1 : 0);

  // 1. Topbar
  const topbar = document.createElement('header');
  topbar.className = 'mc-topbar';

  const left = document.createElement('div');
  left.className = 'mc-brand';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.id = 'mc-back-to-map';
  backBtn.className = 'mc-btn';
  backBtn.textContent = '← Kaart';
  backBtn.addEventListener('click', onBackToMap);
  left.appendChild(backBtn);

  const titleEl = document.createElement('div');
  titleEl.innerHTML = `
    <div class="mc-lesson-head-title">
      <strong>${world ? `Wereld ${world.order}` : 'Eindeloos'} · ${escapeMorseHtml(level.title)}</strong>
      ${level.arcRole ? `<span class="mc-arc-badge">${escapeMorseHtml(level.arcRole)}</span>` : ''}
      ${level.toneHz ? `<span class="mc-freq-badge">${level.toneHz} Hz</span>` : ''}
      ${level.lampMode === 'optical_only' ? '<span class="mc-fx-badge">EMCON · Alleen licht</span>' : ''}
      ${level.qsb ? `<span class="mc-fx-badge">QSB Fading</span>` : ''}
      ${level.qrn ? `<span class="mc-fx-badge">QRN Ruis</span>` : ''}
    </div>
  `;
  left.appendChild(titleEl);

  const right = document.createElement('div');
  right.className = 'mc-topbar-actions';

  const statusChip = document.createElement('div');
  statusChip.id = 'mc-mistake-chip';
  statusChip.className = `mc-status-chip ${displayMistakes === 0 ? 'clean' : 'has-mistakes'}`;
  statusChip.innerHTML =
    displayMistakes === 0
      ? '<span class="mc-led-dot green"></span> 0 fouten · Foutloos'
      : `<span class="mc-led-dot amber"></span> ${displayMistakes} fout${displayMistakes === 1 ? '' : 'en'} · Herhaalronde volgt`;
  right.appendChild(statusChip);

  if (onCycleSpeedScale) {
    const speedBtn = document.createElement('button');
    speedBtn.type = 'button';
    speedBtn.id = 'mc-speed-toggle';
    speedBtn.className = `mc-btn${speedScale !== 1.0 ? ' mc-btn-active' : ''}`;
    speedBtn.textContent = `Tempo ${speedScale}×`;
    speedBtn.title = 'Klik om de afspeelsnelheid direct langzamer of sneller te zetten (0.6× – 1.5×)';
    speedBtn.addEventListener('click', onCycleSpeedScale);
    right.appendChild(speedBtn);
  }

  const dossierBtn = document.createElement('button');
  dossierBtn.type = 'button';
  dossierBtn.id = 'mc-dossier-toggle';
  dossierBtn.className = `mc-btn${showDossier ? ' mc-btn-active' : ''}`;
  dossierBtn.textContent = 'Seindossier';
  dossierBtn.title = 'Open ITU-naslagkaart (geen fout-straf, maar zonder dossier scoor je 3 ★)';
  dossierBtn.addEventListener('click', onToggleDossier);
  right.appendChild(dossierBtn);

  const inspectorBtn = document.createElement('button');
  inspectorBtn.type = 'button';
  inspectorBtn.id = 'mc-inspector-toggle';
  inspectorBtn.className = `mc-btn${showInspector ? ' mc-btn-active' : ''}`;
  inspectorBtn.textContent = 'CW {}';
  inspectorBtn.title = 'Open Live Signaal-Inspecteur (golfvorm, ms-ratio & WPM)';
  inspectorBtn.addEventListener('click', onToggleInspector);
  right.appendChild(inspectorBtn);

  const audioBtn = document.createElement('button');
  audioBtn.type = 'button';
  audioBtn.id = 'mc-lesson-audio-toggle';
  audioBtn.className = 'mc-btn';
  audioBtn.textContent = audioMuted ? '🔇' : '🔊';
  audioBtn.addEventListener('click', onToggleAudio);
  right.appendChild(audioBtn);

  topbar.append(left, right);
  root.appendChild(topbar);

  // 2. Voortgangsbalk (Hoofdronde vs Herhaalronde)
  const progBar = document.createElement('div');
  progBar.className = `mc-lesson-progress-bar${isDrill ? ' drill' : ''}`;
  const pct =
    session.phase === 'summary'
      ? 100
      : isDrill
        ? Math.min(
            100,
            Math.round(
              (session.drillCompletedCount / Math.max(1, session.missedStepIds.length)) * 100
            )
          )
        : Math.round((session.mainIndex / Math.max(1, session.totalMainSteps)) * 100);

  progBar.innerHTML = `
    <div class="mc-lesson-progress-meta">
      <span>${
        isDrill
          ? `↻ HERHAALRONDE — Oefen gemiste tekens (nog ${session.drillQueue.length} te gaan)`
          : `Stap ${Math.min(session.mainIndex + 1, session.totalMainSteps)} van ${session.totalMainSteps} · ${effCharWpm}/${effFarnWpm} WPM`
      }</span>
      <span>${pct}%</span>
    </div>
    <div class="mc-progress-track">
      <div class="mc-progress-fill" style="width:${pct}%;background:${isDrill ? '#f5a623' : world?.accent || '#3ddc97'}"></div>
    </div>
  `;
  root.appendChild(progBar);

  // 3. Hoofd-werktafel
  const workspace = document.createElement('div');
  workspace.className = `mc-workbench-layout${showInspector ? ' with-inspector' : ''}`;

  // Linker missie-context
  const sidebar = document.createElement('aside');
  sidebar.className = 'mc-sidebar';
  sidebar.innerHTML = `
    <div class="mc-panel-section">
      <div class="mc-section-head-row">
        <span class="mc-kicker">Opdracht</span>
        ${level.workedExample ? '<span class="mc-worked-badge">Voorbeeld</span>' : ''}
        ${level.ftue ? '<span class="mc-worked-badge">Startgids</span>' : ''}
      </div>
      <div class="mc-scenario-box">
        <p class="mc-mission-goal">${escapeMorseHtml(level.missionGoal)}</p>
        <p class="mc-mission-context">${escapeMorseHtml(level.scenario)}</p>
        ${
          level.workedExample && level.workedExampleText
            ? `<div class="mc-worked-callout">${escapeMorseHtml(level.workedExampleText)}</div>`
            : ''
        }
      </div>
    </div>
    <div class="mc-panel-section">
      <div class="mc-kicker">3-Sterren Kwaliteit</div>
      <ul class="mc-quality-list">
        <li class="${displayMistakes === 0 ? 'ok' : 'warn'}">${displayMistakes === 0 ? '✓' : '↻'} 0 fouten in hoofdronde (vereist)</li>
        <li class="${session.visualAidUsedCount === 0 ? 'ok' : 'muted'}">${session.visualAidUsedCount === 0 ? '✓' : '·'} Geen visuele punt-streep spiek-hulp</li>
        <li class="${!session.dossierOpened && session.hintsUsedCount === 0 ? 'ok' : 'muted'}">${!session.dossierOpened && session.hintsUsedCount === 0 ? '✓' : '·'} Zonder Seindossier / hint</li>
      </ul>
    </div>
  `;

  if (step && session.phase !== 'summary') {
    const hintBox = document.createElement('div');
    hintBox.className = 'mc-panel-section';
    hintBox.innerHTML = `
      <div class="mc-section-head-row">
        <span class="mc-kicker">Hulp</span>
      </div>
    `;
    const hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.id = 'mc-proactive-hint-btn';
    hintBtn.className = 'mc-btn mc-btn-block';
    hintBtn.textContent = '💡 Geef ritme-hint';
    hintBtn.addEventListener('click', onRequestHint);
    hintBox.appendChild(hintBtn);

    if (proactiveHintText) {
      const p = document.createElement('div');
      p.className = 'mc-hint-callout';
      p.textContent = proactiveHintText;
      hintBox.appendChild(p);
    }
    sidebar.appendChild(hintBox);
  }

  workspace.appendChild(sidebar);

  // Midden: Studio-stage
  const stage = document.createElement('section');
  stage.className = 'mc-lesson-stage';

  if (step && session.phase !== 'summary') {
    const isLampMode = Boolean(step.showLamp || step.lampOnly || level.lampMode);
    const isOpticalOnly = Boolean(step.lampOnly || level.lampMode === 'optical_only');
    const hasChoices = Array.isArray(step.choices) && step.choices.length > 0;
    const isTextInputStep = step.type === 'translate' || (step.type === 'visual_read' && !hasChoices);
    const replayShortcutLabel = isTextInputStep ? 'Alt+R' : 'R';
    const stepCard = document.createElement('div');
    stepCard.className = 'mc-studio-card mc-step-card';

    // Intro-badge wanneer een nieuw teken voor het eerst wordt geïntroduceerd
    if (step.showIntroToken && session.phase === 'main') {
      const introPat = getMorsePattern(step.showIntroToken) || '';
      const introSound = getTokenSoundSyllables(step.showIntroToken);
      const introBanner = document.createElement('div');
      introBanner.className = 'mc-intro-token-banner';
      introBanner.innerHTML = `
        <span class="mc-intro-pill">Nieuw teken</span>
        <strong class="mc-intro-char">${escapeMorseHtml(step.showIntroToken)}</strong>
        <span class="mc-intro-sound">"${escapeMorseHtml(introSound)}"</span>
        <span class="mc-intro-code mc-mono">${formatVisualMorse(introPat)}</span>
      `;
      stepCard.appendChild(introBanner);
    }

    // FTUE micro-aanwijzing op level 1-1
    if (level.ftue && session.phase === 'main' && session.mainIndex === 0) {
      const ftue = document.createElement('div');
      ftue.className = 'mc-ftue-tip';
      ftue.innerHTML = '<strong>Stap 1:</strong> Bekijk de strepen &amp; punten terwijl het geluid meespeelt (of klik op <em>Speel mee (R)</em>) en kies de bijbehorende letter.';
      stepCard.appendChild(ftue);
    }

    const promptHead = document.createElement('div');
    promptHead.className = 'mc-step-head';
    const typeLabel =
      step.type === 'visual_read'
        ? 'MORSE LEZEN · ZIEN + HOREN'
        : step.type === 'pattern_pick'
          ? 'PATROON KIEZEN · TEKST → MORSE'
          : step.type === 'recognize'
            ? isOpticalOnly
              ? 'HERKENNEN · SEINLAMP (EMCON)'
              : isLampMode
                ? 'HERKENNEN · SEINLAMP + GEHOOR'
                : 'HERKENNEN · GEHOOR'
            : step.type === 'translate'
              ? isOpticalOnly
                ? 'VERTALEN · SEINLAMP (EMCON)'
                : isLampMode
                  ? 'VERTALEN · SEINLAMP + GEHOOR'
                  : 'VERTALEN · GEHOOR'
              : step.type === 'build_code'
                ? 'RITME BOUWEN'
                : isOpticalOnly
                  ? 'OPTISCH SEINEN (EMCON)'
                  : 'ZELF UITSTUREN (STRAIGHT KEY)';

    promptHead.innerHTML = `
      <span class="mc-step-type-badge ${step.type}">${typeLabel}</span>
      ${isOpticalOnly ? '<span class="mc-fx-badge">EMCON · Alleen licht</span>' : ''}
      <h2 class="mc-step-prompt">${escapeMorseHtml(step.prompt)}</h2>
    `;
    stepCard.appendChild(promptHead);

    // Signaal-console (voor visual_read, recognize & translate)
    if (step.type === 'visual_read' || step.type === 'recognize' || step.type === 'translate') {
      const sigPanel = document.createElement('div');
      sigPanel.className = 'mc-signal-console';

      if (step.type === 'visual_read') {
        sigPanel.innerHTML = renderVisualMorseBlocksHtml(step.target);
      } else if (isLampMode) {
        sigPanel.innerHTML = `
          <div class="mc-aldis-lamp${signalLit ? ' lit' : ''}" id="mc-lesson-lamp">
            <div class="mc-aldis-core"></div>
          </div>
        `;
      } else {
        sigPanel.innerHTML = `
          <div class="mc-carrier-display${signalLit ? ' lit' : ''}" id="mc-carrier-display">
            <div class="mc-carrier-led${signalLit ? ' lit' : ''}"></div>
            <div class="mc-carrier-wave">
              <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
            <span class="mc-carrier-status mc-mono">${isPlayingSignal ? 'RX · ONTVANGST' : 'STANDBY'}</span>
          </div>
        `;
      }

      const sigControls = document.createElement('div');
      sigControls.className = 'mc-signal-actions';

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.id = 'mc-replay-signal-btn';
      playBtn.className = 'mc-btn mc-btn-primary';
      playBtn.textContent = isPlayingSignal
        ? isOpticalOnly
          ? '💡 Bezig met flitsen…'
          : '🔊 Bezig met zenden…'
        : step.type === 'visual_read'
          ? `🔊 Speel mee (${replayShortcutLabel})`
          : isOpticalOnly
            ? `💡 Flits opnieuw (${replayShortcutLabel})`
            : `🔊 Speel signaal (${replayShortcutLabel})`;
      playBtn.addEventListener('click', onReplaySignal);
      sigControls.appendChild(playBtn);

      if (step.type !== 'visual_read' && !step.showIntroToken) {
        const aidBtn = document.createElement('button');
        aidBtn.type = 'button';
        aidBtn.id = 'mc-visual-aid-btn';
        aidBtn.className = `mc-btn${showVisualAidForStep ? ' mc-btn-active' : ''}`;
        aidBtn.textContent = showVisualAidForStep ? '👁 Spiek-ritme aan' : '👁 Toon punt-streep';
        aidBtn.title = 'Visuele spiek-hulp (zonder hulp scoor je 3 ★)';
        aidBtn.addEventListener('click', onToggleVisualAid);
        sigControls.appendChild(aidBtn);
      }

      sigPanel.appendChild(sigControls);

      if (step.type !== 'visual_read' && showVisualAidForStep) {
        const aidWrap = document.createElement('div');
        aidWrap.className = 'mc-visual-aid-wrap';
        aidWrap.innerHTML = renderVisualMorseBlocksHtml(step.target, { compact: true });
        sigPanel.appendChild(aidWrap);
      }

      stepCard.appendChild(sigPanel);
    }

    // === INTERACTIE PER OPDRACHTTYPE ===
    const disabledByFeedback = Boolean(stepFeedback);

    if (step.type === 'recognize' || (step.type === 'visual_read' && hasChoices)) {
      const grid = document.createElement('div');
      grid.className = 'mc-choice-grid';
      (step.choices || []).forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mc-choice-card';
        btn.dataset.choice = choice;
        btn.disabled = disabledByFeedback;
        if (stepFeedback) {
          if (choice === step.answer) btn.classList.add('correct');
          else if (choice === stepFeedback.actualAnswer) btn.classList.add('wrong');
        }
        btn.innerHTML = `
          <span class="mc-choice-kbd">${idx + 1}</span>
          <span class="mc-choice-val">${escapeMorseHtml(choice)}</span>
        `;
        btn.addEventListener('click', () => onSubmitChoice(choice));
        grid.appendChild(btn);
      });
      stepCard.appendChild(grid);
    } else if (step.type === 'pattern_pick') {
      const targetBox = document.createElement('div');
      targetBox.className = 'mc-pattern-target-box';
      targetBox.innerHTML = `
        <span class="mc-kicker">Zoek het morse-patroon voor</span>
        <div class="mc-pattern-target-char mc-mono" id="mc-pattern-target">${escapeMorseHtml(step.target)}</div>
        <div class="mc-vm-legend">
          <span><i class="mc-vm-mini dit"></i> dit (1× kort)</span>
          <span><i class="mc-vm-mini dah"></i> dah (3× lang)</span>
        </div>
      `;
      stepCard.appendChild(targetBox);

      const grid = document.createElement('div');
      grid.className = 'mc-pattern-grid';
      (step.choices || []).forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mc-pattern-card';
        btn.dataset.choice = choice;
        btn.disabled = disabledByFeedback;
        if (stepFeedback) {
          if (choice === step.answer) btn.classList.add('correct');
          else if (choice === stepFeedback.actualAnswer) btn.classList.add('wrong');
        }
        btn.innerHTML = `
          <span class="mc-choice-kbd">${idx + 1}</span>
          ${renderVisualMorseBlocksHtml(choice, { asCard: true })}
          ${
            stepFeedback
              ? `<span class="mc-pattern-reveal mc-mono">${escapeMorseHtml(choice)}</span>`
              : ''
          }
        `;
        btn.addEventListener('click', () => onSubmitChoice(choice));
        grid.appendChild(btn);
      });
      stepCard.appendChild(grid);
    } else if (step.type === 'translate' || (step.type === 'visual_read' && !hasChoices)) {
      const form = document.createElement('form');
      form.className = 'mc-translate-form';
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (!disabledByFeedback) onSubmitTranslate();
      });

      const input = document.createElement('input');
      input.type = 'text';
      input.id = 'mc-translate-input';
      input.className = 'mc-text-input mc-translate-input mc-mono';
      input.autocomplete = 'off';
      input.autocapitalize = 'characters';
      input.spellcheck = false;
      input.placeholder = 'Typ de vertaling (bijv. MES, SPL of QTH?)…';
      input.value = draftInput;
      input.disabled = disabledByFeedback;
      input.addEventListener('input', (ev) => onUpdateDraftInput(ev.target.value.toUpperCase()));

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.id = 'mc-translate-submit';
      submitBtn.className = 'mc-btn mc-btn-primary';
      submitBtn.textContent = 'Controleer (Enter)';
      submitBtn.disabled = disabledByFeedback || !draftInput.trim();

      form.append(input, submitBtn);
      stepCard.appendChild(form);
    } else if (step.type === 'build_code') {
      const box = document.createElement('div');
      box.className = 'mc-build-box';
      box.innerHTML = `
        <div class="mc-build-target-badge">Doel: <strong>${escapeMorseHtml(step.target)}</strong></div>
        <div class="mc-build-preview mc-mono" id="mc-build-preview">${
          buildCodeDraft ? formatVisualMorse(buildCodeDraft) : '<span class="mc-muted">Tik · DIT of — DAH</span>'
        }</div>
      `;

      const row = document.createElement('div');
      row.className = 'mc-build-buttons';

      const ditBtn = document.createElement('button');
      ditBtn.type = 'button';
      ditBtn.id = 'mc-build-dit';
      ditBtn.className = 'mc-btn mc-key-chip dit';
      ditBtn.textContent = '· DIT (kort)';
      ditBtn.disabled = disabledByFeedback;
      ditBtn.addEventListener('click', () => onAppendBuildSymbol('.'));

      const dahBtn = document.createElement('button');
      dahBtn.type = 'button';
      dahBtn.id = 'mc-build-dah';
      dahBtn.className = 'mc-btn mc-key-chip dah';
      dahBtn.textContent = '— DAH (lang)';
      dahBtn.disabled = disabledByFeedback;
      dahBtn.addEventListener('click', () => onAppendBuildSymbol('-'));

      const backEl = document.createElement('button');
      backEl.type = 'button';
      backEl.className = 'mc-btn';
      backEl.textContent = '⌫';
      backEl.disabled = disabledByFeedback || !buildCodeDraft;
      backEl.addEventListener('click', onBackspaceBuildSymbol);

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.id = 'mc-build-submit';
      checkBtn.className = 'mc-btn mc-btn-primary';
      checkBtn.textContent = 'Controleer';
      checkBtn.disabled = disabledByFeedback || !buildCodeDraft;
      checkBtn.addEventListener('click', onSubmitBuildCode);

      row.append(ditBtn, dahBtn, backEl, checkBtn);
      box.appendChild(row);
      stepCard.appendChild(box);
    } else if (step.type === 'key_send') {
      const currentPat = keyerGetCurrentPattern(keyerState);
      const decodedSoFar = keyerGetDecodedText(keyerState);
      const lastPulse = keyerState.allPulses[keyerState.allPulses.length - 1] || null;
      const isSingleToken = tokenizeMorseText(step.target).filter((t) => t !== ' ').length <= 1;
      const hasWordSpaceTarget = String(step.target).includes(' ');
      const submittedDecoded = stepFeedback ? stepFeedback.actualAnswer || decodedSoFar : decodedSoFar;

      const keyArea = document.createElement('div');
      keyArea.className = 'mc-keysend-area';
      keyArea.innerHTML = `
        <div class="mc-keysend-target-row">
          <div>
            <span class="mc-kicker">Sein doel</span>
            <div class="mc-keysend-target mc-mono">${escapeMorseHtml(step.target)}</div>
          </div>
          <div class="mc-keysend-right">
            ${
              isLampMode
                ? `<div class="mc-aldis-lamp small${keyerState.isDown ? ' lit' : ''}" id="mc-send-lamp"><div class="mc-aldis-core"></div></div>`
                : ''
            }
            <button type="button" class="mc-btn mc-btn-sm" id="mc-key-hear-example" title="Luister voorbeeldritme">🔊 Voorbeeld</button>
            ${
              step.showGuide
                ? ''
                : `<button type="button" class="mc-btn mc-btn-sm${showVisualAidForStep ? ' mc-btn-active' : ''}" id="mc-key-aid-btn">👁 Ritme</button>`
            }
          </div>
        </div>
        ${
          step.showGuide || showVisualAidForStep
            ? renderVisualMorseBlocksHtml(step.target, { compact: true })
            : ''
        }
        <div class="mc-decoded-screen compact">
          <div class="mc-decoded-row">
            <span class="mc-muted">Ingevoerd:</span>
            <strong class="mc-mono mc-decoded-live" id="mc-key-decoded-live">${submittedDecoded ? escapeMorseHtml(submittedDecoded) : '—'}</strong>
          </div>
          ${
            stepFeedback
              ? ''
              : `<div class="mc-decoded-row">
                  <span class="mc-muted">Lopend teken:</span>
                  <strong class="mc-mono mc-pulse-live" id="mc-key-pulse-live">${currentPat ? formatVisualMorse(currentPat) : '·'}</strong>
                  ${
                    lastPulse
                      ? `<span class="mc-pulse-chip ${lastPulse.symbol === '-' ? 'dah' : 'dit'}">${lastPulse.durationMs} ms (${lastPulse.symbol === '-' ? 'dah' : 'dit'})</span>`
                      : ''
                  }
                </div>`
          }
          ${
            commitProgressPct > 0 && !stepFeedback
              ? `<div class="mc-commit-track"><div class="mc-commit-fill" style="width:${commitProgressPct}%"></div></div>`
              : ''
          }
        </div>
      `;

      keyArea.querySelector('#mc-key-hear-example').addEventListener('click', onReplaySignal);
      const keyAidBtn = keyArea.querySelector('#mc-key-aid-btn');
      if (keyAidBtn) keyAidBtn.addEventListener('click', onToggleVisualAid);

      const padWrap = document.createElement('div');
      padWrap.className = 'mc-key-stage';

      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.id = 'mc-lesson-straight-key';
      keyBtn.className = `mc-straight-key${keyerState.isDown ? ' pressed' : ''}`;
      keyBtn.disabled = disabledByFeedback;
      keyBtn.innerHTML = `
        <span class="mc-key-led${keyerState.isDown ? ' lit' : ''}"></span>
        <span class="mc-key-label">STRAIGHT KEY</span>
        <span class="mc-key-sub">Spatiebalk of ingedrukt houden · kort = dit · 3× lang = dah</span>
      `;
      keyBtn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        if (disabledByFeedback) return;
        if (keyBtn.setPointerCapture) {
          try {
            keyBtn.setPointerCapture(ev.pointerId);
          } catch {
            // Negeer
          }
        }
        onKeyDown();
      });
      const upFn = (ev) => {
        ev.preventDefault();
        onKeyUp();
      };
      keyBtn.addEventListener('pointerup', upFn);
      keyBtn.addEventListener('pointercancel', upFn);
      padWrap.appendChild(keyBtn);
      keyArea.appendChild(padWrap);

      const keyActions = document.createElement('div');
      keyActions.className = 'mc-control-row';

      if (!isSingleToken) {
        const commitBtn = document.createElement('button');
        commitBtn.type = 'button';
        commitBtn.className = 'mc-btn';
        commitBtn.textContent = 'Volgende letter';
        commitBtn.disabled = disabledByFeedback || !currentPat;
        commitBtn.addEventListener('click', onKeyCommitChar);
        keyActions.appendChild(commitBtn);
      }

      if (hasWordSpaceTarget && onKeyInsertSpace) {
        const spaceBtn = document.createElement('button');
        spaceBtn.type = 'button';
        spaceBtn.id = 'mc-key-space';
        spaceBtn.className = 'mc-btn';
        spaceBtn.textContent = 'Woordspatie';
        spaceBtn.disabled = disabledByFeedback || (!currentPat && !decodedSoFar);
        spaceBtn.addEventListener('click', onKeyInsertSpace);
        keyActions.appendChild(spaceBtn);
      }

      const backKeyBtn = document.createElement('button');
      backKeyBtn.type = 'button';
      backKeyBtn.id = 'mc-key-backspace';
      backKeyBtn.className = 'mc-btn';
      backKeyBtn.textContent = '⌫ Wis (Backspace)';
      backKeyBtn.disabled = disabledByFeedback || (!currentPat && !decodedSoFar);
      backKeyBtn.addEventListener('click', onKeyBackspace);
      keyActions.appendChild(backKeyBtn);

      const sendBtn = document.createElement('button');
      sendBtn.type = 'button';
      sendBtn.id = 'mc-key-submit';
      sendBtn.className = 'mc-btn mc-btn-primary';
      sendBtn.textContent = 'Verzend signaal (Enter)';
      sendBtn.disabled = disabledByFeedback || (!currentPat && !decodedSoFar);
      sendBtn.addEventListener('click', onSubmitKeySend);
      keyActions.appendChild(sendBtn);

      keyArea.appendChild(keyActions);
      stepCard.appendChild(keyArea);
    }

    // Diagnostische feedback-banner direct na indienen
    if (stepFeedback) {
      const fb = document.createElement('div');
      fb.id = 'mc-step-feedback';
      fb.className = `mc-feedback-banner ${stepFeedback.correct ? 'ok' : 'error'}`;
      fb.innerHTML = `
        <div class="mc-feedback-copy">
          <strong>${stepFeedback.correct ? '✓ Zuiver ontvangen!' : `✕ ${escapeMorseHtml(stepFeedback.title || 'Niet helemaal raak')}`}</strong>
          <p>${escapeMorseHtml(stepFeedback.text)}</p>
        </div>
      `;
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.id = 'mc-feedback-next';
      nextBtn.className = 'mc-btn mc-btn-primary';
      nextBtn.textContent = 'Doorgaan (Enter) →';
      nextBtn.addEventListener('click', onAdvanceAfterFeedback);
      fb.appendChild(nextBtn);
      stepCard.appendChild(fb);
    }

    stage.appendChild(stepCard);
  }

  workspace.appendChild(stage);

  // Rechterpaneel: Live Signaal-Inspecteur (CW {})
  if (showInspector) {
    const revealTargetInInspector =
      showVisualAidForStep ||
      step?.type === 'visual_read' ||
      Boolean(step?.showGuide) ||
      Boolean(stepFeedback);
    const inspector = renderSignalInspector({
      keyerState,
      targetText: revealTargetInInspector ? step?.target || '' : '',
      charWpm: effCharWpm,
      farnsworthWpm: effFarnWpm,
      toneHz: effectiveToneHz,
      onClose: onToggleInspector,
    });
    workspace.appendChild(inspector);
  }

  root.appendChild(workspace);

  // MODAL 1: Samenvatting (Gehaaid bij 0 fouten OF Herhaalronde voltooid -> opnieuw voor 0 fouten)
  if (session.phase === 'summary' && session.result) {
    const res = session.result;
    const modal = document.createElement('div');
    modal.className = 'mc-modal-backdrop';
    modal.id = 'mc-summary-modal';

    if (res.passed) {
      modal.innerHTML = `
        <div class="mc-modal-card">
          <div class="mc-modal-stars" id="mc-victory-stars">${renderBigStarsHtml(res.stars)}</div>
          <h2 class="mc-modal-title">${
            res.stars === 3 ? 'Loepzuiver Meesterschap!' : res.stars === 2 ? 'Foutloos Geseind!' : 'Level Gehaald (0 fouten)!'
          }</h2>
          ${
            level.completionEffect
              ? `<div class="mc-victory-effect">
                   <span class="mc-kicker">Effect in het scenario</span>
                   <p>${escapeMorseHtml(level.completionEffect)}</p>
                 </div>`
              : ''
          }
          <p class="mc-modal-desc">
            Je rondde <strong>${escapeMorseHtml(level.title)}</strong> foutloos af (<strong>0 fouten</strong>).
            ${
              level.endless
                ? 'Je foutloze eindeloze reeks groeit door!'
                : nextLevel
                  ? `Volgend level <strong>${escapeMorseHtml(nextLevel.title)}</strong> is nu vrijgespeeld!`
                  : 'Je hebt alle 30 campagnelevels foutloos voltooid!'
            }
          </p>
          ${
            res.qualityTips?.length
              ? `<div class="mc-modal-tips"><strong>Tip voor 3 ★:</strong><br>${res.qualityTips.map((t) => escapeMorseHtml(t)).join('<br>')}</div>`
              : ''
          }
          <div class="mc-modal-actions" id="mc-summary-actions"></div>
        </div>
      `;
    } else {
      modal.innerHTML = `
        <div class="mc-modal-card">
          <div class="mc-retry-icon">↻</div>
          <h2 class="mc-modal-title">Herhaalronde voltooid — Nog één foutloze ronde!</h2>
          <p class="mc-modal-desc">
            Je had <strong>${res.mistakes} fout${res.mistakes === 1 ? '' : 'en'}</strong> in de hoofdronde en hebt ${res.drillCount} gemist${res.drillCount === 1 ? ' teken' : 'e tekens'} direct extra geoefend.
            Om <strong>${escapeMorseHtml(level.title)}</strong> vrij te spelen moet het level in één keer met <strong>0 fouten</strong> worden gehaald.
          </p>
          <div class="mc-modal-actions" id="mc-summary-actions"></div>
        </div>
      `;
    }

    const acts = modal.querySelector('#mc-summary-actions');
    if (res.passed && (nextLevel || level.endless)) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.id = 'mc-next-level-btn';
      nextBtn.className = 'mc-btn mc-btn-primary';
      nextBtn.textContent = level.endless ? 'Volgend ticket →' : 'Volgend level →';
      nextBtn.addEventListener('click', onNextLevel);
      acts.appendChild(nextBtn);
    }

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.id = 'mc-retry-level-btn';
    retryBtn.className = res.passed ? 'mc-btn' : 'mc-btn mc-btn-primary';
    retryBtn.textContent = res.passed
      ? res.stars < 3
        ? 'Opnieuw voor 3 ★'
        : 'Opnieuw spelen'
      : '↺ Direct opnieuw voor 0 fouten';
    retryBtn.addEventListener('click', onRestartLevel);
    acts.appendChild(retryBtn);

    const mapBtn = document.createElement('button');
    mapBtn.type = 'button';
    mapBtn.id = 'mc-summary-map-btn';
    mapBtn.className = 'mc-btn';
    mapBtn.textContent = 'Naar kaart';
    mapBtn.addEventListener('click', onBackToMap);
    acts.appendChild(mapBtn);

    root.appendChild(modal);
  }

  // MODAL 2: Seindossier
  if (showDossier) {
    root.appendChild(
      renderSeindossierModal({
        activeWorldId: dossierWorldId || level.worldId || 'world-1',
        dictionary,
        onSelectTab: onSelectDossierTab,
        onPreviewToken: onPreviewDossierToken,
        onClose: onToggleDossier,
      })
    );
  }

  return root;
}
