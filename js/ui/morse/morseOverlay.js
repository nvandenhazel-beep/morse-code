/**
 * Hoofdcontroller & Host-game Overlay API voor Morse-Code (morseOverlay.js).
 * Exporteert (identiek contract aan Logical LAN-PLAN):
 *  - mountMorseCode(container, options): laadt Morse-Code direct in een container
 *  - openMorseCode(options): opent Morse-Code als modaal overlay-scherm in een hoofdgame
 */

import { createRng } from '../../engine/rng.js';
import {
  KEYER_TOLERANCES,
  buildSignalTimeline,
  checkStepAnswer,
  computeProactiveHint,
  createKeyerState,
  createLessonSession,
  createMorseStorageAdapter,
  diagnoseMorseMistake,
  encodeToMorse,
  escapeMorseHtml,
  evaluateKeyedTarget,
  formatVisualMorse,
  generateEndlessMorseLevel,
  getCurrentLessonStep,
  getToleranceConfig,
  isMorseLevelUnlocked,
  keyerBackspace,
  keyerClear,
  keyerCommitCurrent,
  keyerGetCurrentPattern,
  keyerInsertWordSpace,
  keyerPressDown,
  keyerReleaseUp,
  markDossierOpened,
  markExtraAudioReplay,
  markHintUsed,
  markVisualAidUsed,
  patternToSoundSyllables,
  pickSpacedReviewMorseWorld,
  recordMorseEndlessResult,
  recordMorseLevelResult,
  submitLessonAnswer,
  tokenizeMorseText,
} from '../../engine/morse/index.js';
import { createMorseAudio } from './morseAudio.js';
import { renderLessonView } from './lessonView.js';
import { renderSandboxView } from './sandboxView.js';
import { renderSeindossierModal } from './seindossierView.js';
import { redrawMorseWorldPaths, renderMorseWorldMapView } from './worldMapView.js';

async function loadMorseJson(relativePath) {
  const url = new URL(relativePath, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Kan ${relativePath} niet laden (${res.status})`);
  return res.json();
}

export async function mountMorseCode(
  container,
  {
    rngFactory = createRng,
    storageKey = 'morse_code_v1',
    muted = null,
    isOverlay = false,
    onStatsChange = null,
    onCloseOverlay = null,
  } = {}
) {
  const [worlds, levels, dictionary] = await Promise.all([
    loadMorseJson('../../../data/morse/worlds.json'),
    loadMorseJson('../../../data/morse/levels.json'),
    loadMorseJson('../../../data/morse/dictionary.json'),
  ]);

  const storage = createMorseStorageAdapter({ storageKey, onSync: onStatsChange });
  let progress = storage.load();

  const initialMuted = muted !== null ? Boolean(muted) : Boolean(progress.settings?.muted);
  const audio = createMorseAudio({
    muted: initialMuted,
    toneHz: progress.settings?.toneHz || 620,
    haptics: progress.settings?.haptics !== false,
  });

  // UI-toestand
  let view = 'map'; // 'map' | 'lesson' | 'sandbox'
  let showMastery = false;
  let showDossier = false;
  let dossierWorldId = 'world-1';
  let showInspector = false;
  let showSettings = false;
  let settingsNotice = '';

  // Les-toestand
  let session = null;
  let keyerState = createKeyerState({ tolerance: progress.settings?.tolerance || 'normaal' });
  let draftInput = '';
  let buildCodeDraft = '';
  let isPlayingSignal = false;
  let signalLit = false;
  let showVisualAidForStep = false;
  let proactiveHintText = '';
  let stepFeedback = null;
  let pendingStepCommit = null; // wachtend op klik "Doorgaan" na feedback
  let commitTimer = null;
  let wordSpaceTimer = null;
  let autoPlayTimer = null;
  let resizeTimer = null;
  let commitProgressPct = 0;

  // Zandbak-toestand
  let sandboxText = 'CQ DE PA3 <SOS>';
  let sandboxWpm = 10;
  let sandboxLampActive = false;

  const SPEED_SCALES = [0.6, 0.8, 1.0, 1.25, 1.5];

  function getSpeedScale() {
    const val = Number(progress.settings?.speedScale);
    return Number.isFinite(val) && val >= 0.4 && val <= 2.0 ? val : 1.0;
  }

  function cycleSpeedScale() {
    const cur = getSpeedScale();
    const idx = SPEED_SCALES.findIndex((s) => Math.abs(s - cur) < 0.05);
    const next = SPEED_SCALES[(idx + 1) % SPEED_SCALES.length];
    progress = storage.save({
      ...progress,
      settings: { ...progress.settings, speedScale: next },
    });
    render();
  }

  function clearKeyerTimers() {
    if (commitTimer) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
    if (wordSpaceTimer) {
      clearTimeout(wordSpaceTimer);
      wordSpaceTimer = null;
    }
    commitProgressPct = 0;
  }

  function clearAutoPlayTimer() {
    if (autoPlayTimer) {
      clearTimeout(autoPlayTimer);
      autoPlayTimer = null;
    }
  }

  function updateLampDomInPlace(lit, ev = null) {
    signalLit = lit;
    sandboxLampActive = lit;
    const ids = ['#mc-lesson-lamp', '#mc-carrier-display', '#mc-sandbox-lamp'];
    for (const sel of ids) {
      const el = container.querySelector(sel);
      if (el) el.classList.toggle('lit', lit);
    }
    const led = container.querySelector('.mc-carrier-led');
    if (led) led.classList.toggle('lit', lit);

    // Synchroniseer individuele visuele punt/streep-blokken (1:3) met de audio
    const vmEls = container.querySelectorAll('[data-morse-el]');
    if (vmEls.length > 0) {
      vmEls.forEach((node) => {
        const isMatch = lit && ev && Number(node.getAttribute('data-morse-el')) === ev.elementIndex;
        node.classList.toggle('active', Boolean(isMatch));
      });
    }
  }

  function resetScrollPosition() {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    if (container) {
      container.scrollTop = 0;
      const frame = container.closest?.('.mc-overlay-frame');
      if (frame) frame.scrollTop = 0;
    }
  }

  function findNextSequentialLevel(currentLevel) {
    if (!currentLevel || currentLevel.endless) return null;
    const idx = levels.findIndex((l) => l.id === currentLevel.id);
    if (idx === -1 || idx >= levels.length - 1) return null;
    return levels[idx + 1];
  }

  function resetStepLocalState() {
    clearKeyerTimers();
    clearAutoPlayTimer();
    audio.stopPlayback();
    audio.stopKeyTone();
    keyerState = createKeyerState({ tolerance: progress.settings?.tolerance || 'normaal' });
    draftInput = '';
    buildCodeDraft = '';
    isPlayingSignal = false;
    signalLit = false;
    showVisualAidForStep = false;
    proactiveHintText = '';
    stepFeedback = null;
    pendingStepCommit = null;
  }

  function playCurrentStepSignal({ countAsExtra = false } = {}) {
    if (!session || session.phase === 'summary') return;
    const step = getCurrentLessonStep(session);
    if (!step) return;
    clearAutoPlayTimer();
    if (countAsExtra) {
      session = markExtraAudioReplay(session);
    }
    const lvl = session.level;
    const scale = getSpeedScale();
    const timeline = buildSignalTimeline(step.target, {
      charWpm: (lvl.charWpm || 10) * scale,
      farnsworthWpm: (lvl.farnsworthWpm || 6) * scale,
      leadInMs: 60,
    });
    const isOpticalOnly = Boolean(step.lampOnly || lvl.lampMode === 'optical_only');
    const hasChoices = Array.isArray(step.choices) && step.choices.length > 0;
    const shortcutLabel =
      step.type === 'translate' || (step.type === 'visual_read' && !hasChoices) ? 'Alt+R' : 'R';

    isPlayingSignal = true;
    render();

    audio.playSignalTimeline(timeline, {
      freqHz: lvl.toneHz || audio.getToneHz(),
      qsb: lvl.qsb || 0,
      qrn: lvl.qrn || 0,
      silentOptical: isOpticalOnly,
      onPulseChange: (lit, ev) => {
        updateLampDomInPlace(lit, ev);
      },
      onComplete: () => {
        isPlayingSignal = false;
        updateLampDomInPlace(false, null);
        const btn = container.querySelector('#mc-replay-signal-btn');
        if (btn) {
          btn.textContent =
            step.type === 'visual_read'
              ? `🔊 Speel mee (${shortcutLabel})`
              : isOpticalOnly
                ? `💡 Flits opnieuw (${shortcutLabel})`
                : `🔊 Speel signaal (${shortcutLabel})`;
        }
        const statusEl = container.querySelector('.mc-carrier-status');
        if (statusEl) statusEl.textContent = 'STANDBY';
      },
    });
  }

  function startLevel(level) {
    resetStepLocalState();
    session = createLessonSession(level);
    dossierWorldId = level.worldId || 'world-1';
    showDossier = false;
    view = 'lesson';
    render();
    resetScrollPosition();
    // Auto-speel bij visueel-lezen, luister- en vertaalstappen na korte pauze
    const firstStep = getCurrentLessonStep(session);
    if (
      firstStep &&
      (firstStep.type === 'visual_read' || firstStep.type === 'recognize' || firstStep.type === 'translate')
    ) {
      autoPlayTimer = setTimeout(() => {
        autoPlayTimer = null;
        if (view === 'lesson' && session?.level?.id === level.id && !stepFeedback && !showDossier) {
          playCurrentStepSignal({ countAsExtra: false });
        }
      }, 260);
    }
  }

  function startLevelById(levelId) {
    const lvl = levels.find((l) => l.id === levelId);
    if (!lvl) return;
    if (!isMorseLevelUnlocked(progress, lvl, levels)) return;
    startLevel(lvl);
  }

  function startEndlessForWorld(worldId) {
    const prevSeed = progress.endless?.[worldId]?.lastSeed ?? 1000;
    const nextSeed = prevSeed + 1;
    const lvl = generateEndlessMorseLevel(worldId, nextSeed, rngFactory, progress);
    startLevel(lvl);
  }

  function startSpacedReview() {
    const target = pickSpacedReviewMorseWorld(progress, worlds, levels);
    if (!target) return;
    startEndlessForWorld(target.id);
  }

  function finalizeAnswerEvaluation({ answer, passedOverride = null, keyingQuality = null, actualPattern = '' }) {
    if (!session || stepFeedback) return;
    const step = getCurrentLessonStep(session);
    if (!step) return;

    clearAutoPlayTimer();
    audio.stopPlayback();
    audio.stopKeyTone();
    clearKeyerTimers();
    isPlayingSignal = false;
    signalLit = false;

    const isCorrect = passedOverride !== null ? Boolean(passedOverride) : checkStepAnswer(step, answer);

    if (isCorrect) {
      audio.playUiSuccess();
      const extraQuality =
        keyingQuality && step.type === 'key_send'
          ? ` Ritmekwaliteit: ${keyingQuality.rating} (ratio 1:${keyingQuality.ratio.toFixed(1)}, ~${keyingQuality.estimatedWpm} WPM).`
          : '';
      stepFeedback = {
        correct: true,
        actualAnswer: typeof answer === 'object' ? answer?.decodedText || '' : String(answer ?? ''),
        title: 'Zuiver ontvangen!',
        text: `Exact goed: "${step.answer ?? step.target}".${extraQuality}`,
      };
    } else {
      audio.playUiMistake();
      const diag = diagnoseMorseMistake({
        step,
        actualAnswer: typeof answer === 'object' ? answer?.decodedText || '' : String(answer ?? ''),
        actualPattern,
        keyingQuality,
      });
      stepFeedback = {
        correct: false,
        actualAnswer: typeof answer === 'object' ? answer?.decodedText || '' : String(answer ?? ''),
        title: diag.title,
        text: diag.text,
      };
    }

    pendingStepCommit = { answer, passedOverride, keyingQuality, feedback: stepFeedback };
    render();
    requestAnimationFrame(() => {
      const fbEl = container.querySelector('#mc-step-feedback');
      if (fbEl && typeof fbEl.scrollIntoView === 'function') {
        fbEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }

  function advanceAfterFeedback() {
    if (!session || !pendingStepCommit) return;
    const prevPhase = session.phase;
    const nextSession = submitLessonAnswer(session, pendingStepCommit);
    session = nextSession;
    resetStepLocalState();

    if (prevPhase === 'main' && session.phase === 'drill') {
      audio.playUiDrill();
    }

    if (session.phase === 'summary' && session.result) {
      const res = session.result;
      if (res.passed) {
        audio.playUiVictory(res.stars);
      } else {
        audio.playUiDrill();
      }
      if (session.level.endless) {
        progress = storage.save(
          recordMorseEndlessResult(progress, session.level.worldId, {
            passed: res.passed,
            seed: session.level.seed,
            attemptLogs: session.attemptLogs,
          })
        );
      } else {
        progress = storage.save(
          recordMorseLevelResult(progress, session.level, {
            passed: res.passed,
            stars: res.stars,
            avgTimingScore: res.avgTimingScore,
            attemptLogs: session.attemptLogs,
          })
        );
      }
      render();
      return;
    }

    render();
    resetScrollPosition();
    const nextStep = getCurrentLessonStep(session);
    if (
      nextStep &&
      (nextStep.type === 'visual_read' || nextStep.type === 'recognize' || nextStep.type === 'translate')
    ) {
      autoPlayTimer = setTimeout(() => {
        autoPlayTimer = null;
        if (view === 'lesson' && session?.phase !== 'summary' && !stepFeedback && !showDossier) {
          playCurrentStepSignal({ countAsExtra: false });
        }
      }, 220);
    }
  }

  // Straight Key handlers (gedeeld tussen les en vrije seinbank)
  function handleStraightKeyDown() {
    if (view === 'lesson' && stepFeedback) return;
    if (keyerState.isDown) return;
    clearKeyerTimers();
    const step = view === 'lesson' ? getCurrentLessonStep(session) : null;
    const isOpticalOnly = Boolean(step?.lampOnly || session?.level?.lampMode === 'optical_only');
    const freq = view === 'lesson' ? session?.level?.toneHz || audio.getToneHz() : audio.getToneHz();

    keyerState = keyerPressDown(keyerState, performance.now());
    if (!isOpticalOnly) {
      audio.startKeyTone(freq);
    }

    const btn = container.querySelector('#mc-lesson-straight-key, #mc-sandbox-key');
    if (btn) btn.classList.add('pressed');
    const led = btn?.querySelector('.mc-key-led');
    if (led) led.classList.add('lit');
    const sendLamp = container.querySelector('#mc-send-lamp');
    if (sendLamp) sendLamp.classList.add('lit');
  }

  function handleStraightKeyUp() {
    if (!keyerState.isDown) return;
    audio.stopKeyTone();
    keyerState = keyerReleaseUp(keyerState, performance.now());

    const tolCfg = getToleranceConfig(keyerState.tolerance, keyerState.ditMs);
    const step = view === 'lesson' ? getCurrentLessonStep(session) : null;
    const target = String(step?.target || '');
    const targetToks = tokenizeMorseText(target).filter((t) => t !== ' ');
    const isMultiCharLesson =
      view === 'lesson' &&
      step?.type === 'key_send' &&
      targetToks.length > 1;
    const lessonHasWordSpace = isMultiCharLesson && target.includes(' ');

    // Auto-commit teken na letterpauze in Sandbox en bij meer-letterige woorden in les
    if (view === 'sandbox' || isMultiCharLesson) {
      commitTimer = setTimeout(() => {
        const nextIdx = keyerState.decodedTokens.filter((t) => t !== ' ').length;
        keyerState = keyerCommitCurrent(keyerState, targetToks[nextIdx] || null);
        commitTimer = null;
        render();

        if (view === 'sandbox' || lessonHasWordSpace) {
          wordSpaceTimer = setTimeout(() => {
            keyerState = keyerInsertWordSpace(keyerState);
            wordSpaceTimer = null;
            render();
          }, Math.max(200, tolCfg.wordSpaceMs - tolCfg.charCommitMs));
        }
      }, tolCfg.charCommitMs);
    }

    render();
  }

  function handleSubmitKeySend() {
    if (!session || stepFeedback) return;
    const step = getCurrentLessonStep(session);
    if (!step || step.type !== 'key_send') return;
    clearKeyerTimers();
    const evalRes = evaluateKeyedTarget(keyerState, step.target);
    finalizeAnswerEvaluation({
      answer: evalRes,
      passedOverride: evalRes.passed,
      keyingQuality: evalRes.quality,
      actualPattern: evalRes.actualPatterns.join(' '),
    });
  }

  function renderSettingsModal() {
    const backdrop = document.createElement('div');
    backdrop.className = 'mc-modal-backdrop';
    backdrop.id = 'mc-settings-modal';
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) {
        showSettings = false;
        settingsNotice = '';
        render();
      }
    });

    const s = progress.settings || {};
    const card = document.createElement('div');
    card.className = 'mc-modal-card mc-settings-card';
    card.innerHTML = `
      <div class="mc-dossier-head">
        <div>
          <div class="mc-kicker">Studio Configuratie</div>
          <h2 class="mc-dossier-title">Instellingen &amp; Backup</h2>
        </div>
        <button type="button" class="mc-btn" id="mc-settings-close">Sluiten (Esc)</button>
      </div>

      <div class="mc-settings-body">
        <label class="mc-setting-row">
          <div>
            <strong>CW-Toonhoogte (Sidetone)</strong>
            <div class="mc-muted">Standaard 620 Hz (luchtvaartlevels gebruiken altijd 1020 Hz)</div>
          </div>
          <div class="mc-setting-ctrl">
            <input type="range" id="mc-set-tone" min="480" max="860" step="10" value="${s.toneHz || 620}" />
            <span class="mc-mono" id="mc-set-tone-val">${s.toneHz || 620} Hz</span>
          </div>
        </label>

        <label class="mc-setting-row">
          <div>
            <strong>Afspeeltempo (Morse-snelheid)</strong>
            <div class="mc-muted">Vertraag of versnel alle ontvangen tonen en lichtflitsen</div>
          </div>
          <select id="mc-set-speed" class="mc-select">
            <option value="0.6" ${getSpeedScale() === 0.6 ? 'selected' : ''}>0.6× Extra rustig</option>
            <option value="0.8" ${getSpeedScale() === 0.8 ? 'selected' : ''}>0.8× Rustig</option>
            <option value="1" ${getSpeedScale() === 1.0 ? 'selected' : ''}>1.0× Standaard (9–14 WPM)</option>
            <option value="1.25" ${getSpeedScale() === 1.25 ? 'selected' : ''}>1.25× Vlot</option>
            <option value="1.5" ${getSpeedScale() === 1.5 ? 'selected' : ''}>1.5× Snel</option>
          </select>
        </label>

        <label class="mc-setting-row">
          <div>
            <strong>Straight Key Tolerantie</strong>
            <div class="mc-muted">Bepaalt hoe ruim de dit/dah-grens staat tijdens het seinen</div>
          </div>
          <select id="mc-set-tol" class="mc-select">
            ${Object.values(KEYER_TOLERANCES)
              .map(
                (t) =>
                  `<option value="${t.id}" ${(s.tolerance || 'normaal') === t.id ? 'selected' : ''}>${t.label}</option>`
              )
              .join('')}
          </select>
        </label>

        <label class="mc-setting-row">
          <div>
            <strong>Haptische trilling (mobiel)</strong>
            <div class="mc-muted">Subtiele trilling bij seinslagen en feedback</div>
          </div>
          <input type="checkbox" id="mc-set-haptics" ${s.haptics !== false ? 'checked' : ''} />
        </label>

        <div class="mc-settings-divider"></div>

        <div class="mc-settings-backup">
          <strong>Voortgang Backup (Lokaal)</strong>
          <p class="mc-muted">Exporteer of importeer je JSON-voortgang tussen telefoon en laptop.</p>
          <div class="mc-control-row">
            <button type="button" class="mc-btn" id="mc-export-json">⬇ Exporteer JSON</button>
            <button type="button" class="mc-btn" id="mc-import-json-btn">⬆ Importeer JSON</button>
            <button type="button" class="mc-btn mc-btn-danger" id="mc-reset-all-btn">Voortgang wissen</button>
          </div>
          <input type="file" id="mc-import-file" accept=".json,application/json" style="display:none" />
          ${settingsNotice ? `<div class="mc-settings-notice">${escapeMorseHtml(settingsNotice)}</div>` : ''}
        </div>
      </div>
    `;

    card.querySelector('#mc-settings-close').addEventListener('click', () => {
      showSettings = false;
      settingsNotice = '';
      render();
    });

    const toneSlider = card.querySelector('#mc-set-tone');
    const toneVal = card.querySelector('#mc-set-tone-val');
    toneSlider.addEventListener('input', (ev) => {
      const hz = Number(ev.target.value);
      toneVal.textContent = `${hz} Hz`;
      audio.setToneHz(hz);
      progress = storage.save({
        ...progress,
        settings: { ...progress.settings, toneHz: hz },
      });
    });

    card.querySelector('#mc-set-speed').addEventListener('change', (ev) => {
      const sc = Number(ev.target.value) || 1.0;
      progress = storage.save({
        ...progress,
        settings: { ...progress.settings, speedScale: sc },
      });
    });

    card.querySelector('#mc-set-tol').addEventListener('change', (ev) => {
      const tol = ev.target.value;
      progress = storage.save({
        ...progress,
        settings: { ...progress.settings, tolerance: tol },
      });
      keyerState = createKeyerState({ tolerance: tol });
    });

    card.querySelector('#mc-set-haptics').addEventListener('change', (ev) => {
      const val = Boolean(ev.target.checked);
      audio.setHaptics(val);
      progress = storage.save({
        ...progress,
        settings: { ...progress.settings, haptics: val },
      });
    });

    card.querySelector('#mc-export-json').addEventListener('click', () => {
      const dataStr = storage.exportJson(progress);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'morse-code-voortgang.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      settingsNotice = 'Backup gedownload als morse-code-voortgang.json.';
      render();
    });

    const fileInput = card.querySelector('#mc-import-file');
    card.querySelector('#mc-import-json-btn').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        progress = storage.importJson(text);
        audio.setToneHz(progress.settings?.toneHz || 620);
        audio.setMuted(Boolean(progress.settings?.muted));
        audio.setHaptics(progress.settings?.haptics !== false);
        keyerState = createKeyerState({ tolerance: progress.settings?.tolerance || 'normaal' });
        settingsNotice = 'Voortgang succesvol hersteld!';
      } catch {
        settingsNotice = 'Kon JSON-bestand niet inlezen — controleer het bestand.';
      }
      render();
    });

    card.querySelector('#mc-reset-all-btn').addEventListener('click', () => {
      if (typeof window !== 'undefined' && !window.confirm('Alle voortgang en sterren voor Morse-Code wissen?')) {
        return;
      }
      progress = storage.clear();
      audio.setToneHz(progress.settings?.toneHz || 620);
      audio.setMuted(Boolean(progress.settings?.muted));
      audio.setHaptics(progress.settings?.haptics !== false);
      keyerState = createKeyerState({ tolerance: progress.settings?.tolerance || 'normaal' });
      showSettings = false;
      settingsNotice = '';
      view = 'map';
      render();
    });

    backdrop.appendChild(card);
    return backdrop;
  }

  function handlePreviewToken(tok) {
    clearAutoPlayTimer();
    isPlayingSignal = false;
    signalLit = false;
    const wpm = 10 * getSpeedScale();
    const timeline = buildSignalTimeline(tok, { charWpm: wpm, farnsworthWpm: wpm, leadInMs: 25 });
    audio.playSignalTimeline(timeline, { freqHz: audio.getToneHz() });
  }

  function render() {
    container.innerHTML = '';

    if (view === 'map') {
      const mapEl = renderMorseWorldMapView({
        worlds,
        levels,
        progress,
        showMastery,
        audioMuted: audio.isMuted(),
        isOverlay,
        onToggleMastery: () => {
          showMastery = !showMastery;
          render();
        },
        onOpenSandbox: () => {
          resetStepLocalState();
          view = 'sandbox';
          render();
          resetScrollPosition();
        },
        onOpenDossier: (wId) => {
          dossierWorldId = wId || 'world-1';
          showDossier = true;
          render();
        },
        onOpenSettings: () => {
          showSettings = true;
          settingsNotice = '';
          render();
        },
        onToggleAudio: () => {
          const m = audio.toggleMute();
          progress = storage.save({ ...progress, settings: { ...progress.settings, muted: m } });
          render();
        },
        onSelectLevel: startLevelById,
        onStartEndless: startEndlessForWorld,
        onStartSpacedReview: startSpacedReview,
        onCloseOverlay,
      });

      if (showDossier) {
        mapEl.appendChild(
          renderSeindossierModal({
            activeWorldId: dossierWorldId,
            dictionary,
            onSelectTab: (wId) => {
              dossierWorldId = wId;
              render();
            },
            onPreviewToken: handlePreviewToken,
            onClose: () => {
              showDossier = false;
              render();
            },
          })
        );
      }

      if (showSettings) {
        mapEl.appendChild(renderSettingsModal());
      }

      container.appendChild(mapEl);
      return;
    }

    if (view === 'sandbox') {
      const sbEl = renderSandboxView({
        sandboxText,
        sandboxWpm,
        sandboxFarnsworthWpm: Math.min(sandboxWpm, Math.max(8, sandboxWpm - 4)),
        sandboxLampActive,
        keyerState,
        toneHz: audio.getToneHz(),
        audioMuted: audio.isMuted(),
        onBackToMap: () => {
          audio.stopPlayback();
          audio.stopKeyTone();
          clearKeyerTimers();
          view = 'map';
          render();
          resetScrollPosition();
        },
        onToggleAudio: () => {
          const m = audio.toggleMute();
          progress = storage.save({ ...progress, settings: { ...progress.settings, muted: m } });
          render();
        },
        onChangeText: (val) => {
          sandboxText = val;
          // Werk alleen de uitvoer in-place bij zodat de input-focus behouden blijft
          const enc = encodeToMorse(val);
          const outEl = container.querySelector('#mc-sandbox-encoded');
          if (outEl) {
            outEl.innerHTML = enc
              ? formatVisualMorse(enc)
              : '<span class="mc-muted">Typ tekst om de ITU-morsecode te zien…</span>';
          }
          const sylEl = container.querySelector('.mc-syllables-line');
          if (sylEl) {
            const toks = tokenizeMorseText(val).filter((t) => t !== ' ');
            sylEl.textContent = toks
              .slice(0, 14)
              .map((t) => `${t}: ${patternToSoundSyllables(encodeToMorse(t))}`)
              .join(' · ');
          }
        },
        onChangeWpm: (val) => {
          sandboxWpm = val;
          render();
        },
        onPlayText: (opticalOnly) => {
          if (!sandboxText.trim()) return;
          const tl = buildSignalTimeline(sandboxText, {
            charWpm: sandboxWpm,
            farnsworthWpm: Math.min(sandboxWpm, Math.max(8, sandboxWpm - 4)),
            leadInMs: 40,
          });
          audio.playSignalTimeline(tl, {
            freqHz: audio.getToneHz(),
            silentOptical: opticalOnly,
            onPulseChange: (lit) => updateLampDomInPlace(lit),
            onComplete: () => updateLampDomInPlace(false),
          });
        },
        onStopPlay: () => {
          audio.stopPlayback();
          updateLampDomInPlace(false);
        },
        onKeyDown: handleStraightKeyDown,
        onKeyUp: handleStraightKeyUp,
        onBackspaceKeyer: () => {
          clearKeyerTimers();
          keyerState = keyerBackspace(keyerState);
          render();
        },
        onClearKeyer: () => {
          clearKeyerTimers();
          keyerState = keyerClear(keyerState);
          render();
        },
        onCommitKeyer: () => {
          clearKeyerTimers();
          keyerState = keyerCommitCurrent(keyerState);
          render();
        },
      });
      container.appendChild(sbEl);
      return;
    }

    // Lesson View
    const world = worlds.find((w) => w.id === session.level.worldId) || null;
    const nextLevel = findNextSequentialLevel(session.level);

    const lessonEl = renderLessonView({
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
      audioMuted: audio.isMuted(),
      toneHz: audio.getToneHz(),
      speedScale: getSpeedScale(),
      commitProgressPct,
      onBackToMap: () => {
        resetStepLocalState();
        view = 'map';
        render();
        resetScrollPosition();
      },
      onToggleDossier: () => {
        showDossier = !showDossier;
        if (showDossier && session) {
          session = markDossierOpened(session);
        }
        render();
      },
      onSelectDossierTab: (wId) => {
        dossierWorldId = wId;
        render();
      },
      onPreviewDossierToken: handlePreviewToken,
      onToggleInspector: () => {
        showInspector = !showInspector;
        render();
      },
      onCycleSpeedScale: () => {
        cycleSpeedScale();
        const st = getCurrentLessonStep(session);
        if (st && (st.type === 'visual_read' || st.type === 'recognize' || st.type === 'translate') && !stepFeedback) {
          playCurrentStepSignal({ countAsExtra: false });
        }
      },
      onToggleAudio: () => {
        const m = audio.toggleMute();
        if (m) {
          isPlayingSignal = false;
          signalLit = false;
        }
        progress = storage.save({ ...progress, settings: { ...progress.settings, muted: m } });
        render();
      },
      onReplaySignal: () => playCurrentStepSignal({ countAsExtra: true }),
      onToggleVisualAid: () => {
        showVisualAidForStep = !showVisualAidForStep;
        if (showVisualAidForStep && session) {
          session = markVisualAidUsed(session);
        }
        render();
      },
      onRequestHint: () => {
        const step = getCurrentLessonStep(session);
        if (!step) return;
        session = markHintUsed(session);
        proactiveHintText = computeProactiveHint(step);
        render();
      },
      onSubmitChoice: (choice) => {
        finalizeAnswerEvaluation({ answer: choice });
      },
      onUpdateDraftInput: (val) => {
        draftInput = val;
        const submitBtn = container.querySelector('#mc-translate-submit');
        if (submitBtn) submitBtn.disabled = Boolean(stepFeedback) || !val.trim();
      },
      onSubmitTranslate: () => {
        if (!draftInput.trim()) return;
        finalizeAnswerEvaluation({ answer: draftInput.trim() });
      },
      onAppendBuildSymbol: (sym) => {
        audio.playUiClick();
        buildCodeDraft += sym;
        render();
      },
      onBackspaceBuildSymbol: () => {
        buildCodeDraft = buildCodeDraft.slice(0, -1);
        render();
      },
      onSubmitBuildCode: () => {
        if (!buildCodeDraft) return;
        finalizeAnswerEvaluation({ answer: buildCodeDraft, actualPattern: buildCodeDraft });
      },
      onKeyDown: handleStraightKeyDown,
      onKeyUp: handleStraightKeyUp,
      onKeyBackspace: () => {
        clearKeyerTimers();
        keyerState = keyerBackspace(keyerState);
        render();
      },
      onKeyCommitChar: () => {
        clearKeyerTimers();
        const step = getCurrentLessonStep(session);
        const expectedToks = tokenizeMorseText(step?.target || '').filter((t) => t !== ' ');
        const idx = keyerState.decodedTokens.filter((t) => t !== ' ').length;
        keyerState = keyerCommitCurrent(keyerState, expectedToks[idx] || null);
        render();
      },
      onKeyInsertSpace: () => {
        clearKeyerTimers();
        const step = getCurrentLessonStep(session);
        const expectedToks = tokenizeMorseText(step?.target || '').filter((t) => t !== ' ');
        const idx = keyerState.decodedTokens.filter((t) => t !== ' ').length;
        if (keyerGetCurrentPattern(keyerState)) {
          keyerState = keyerCommitCurrent(keyerState, expectedToks[idx] || null);
        }
        keyerState = keyerInsertWordSpace(keyerState);
        render();
      },
      onSubmitKeySend: handleSubmitKeySend,
      onAdvanceAfterFeedback: advanceAfterFeedback,
      onRestartLevel: () => {
        if (session.level.endless) {
          startEndlessForWorld(session.level.worldId);
        } else {
          startLevel(session.level);
        }
      },
      onNextLevel: () => {
        if (session.level.endless) {
          startEndlessForWorld(session.level.worldId);
        } else if (nextLevel) {
          startLevel(nextLevel);
        }
      },
    });

    container.appendChild(lessonEl);

    // Focus automatisch op vertaal-invoerveld
    const tInput = container.querySelector('#mc-translate-input');
    if (tInput && !stepFeedback && document.activeElement !== tInput) {
      tInput.focus();
    }
  }

  // Globale toetsenbord-sneltoetsen (Space voor Straight Key, R / Alt+R voor replay, 1-4 voor keuzes, . / - voor bouwen, Enter, Esc)
  function onWindowKeyDown(ev) {
    const tag = ev.target?.tagName;
    const isTypingInField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (ev.key === 'Escape') {
      if (showSettings) {
        showSettings = false;
        settingsNotice = '';
        render();
        return;
      }
      if (showDossier) {
        showDossier = false;
        render();
        return;
      }
      return;
    }

    if (showDossier || showSettings) return;

    // Straight Key op Spatiebalk (in key_send stap of sandbox)
    if (ev.code === 'Space' && !isTypingInField) {
      const step = view === 'lesson' ? getCurrentLessonStep(session) : null;
      if (view === 'sandbox' || (view === 'lesson' && step?.type === 'key_send' && !stepFeedback)) {
        ev.preventDefault();
        if (!ev.repeat) handleStraightKeyDown();
        return;
      }
    }

    if (view !== 'lesson' || !session) return;

    if (ev.key === 'Enter' && stepFeedback) {
      ev.preventDefault();
      advanceAfterFeedback();
      return;
    }

    const step = getCurrentLessonStep(session);
    if (!step || stepFeedback) return;

    if (step.type === 'build_code' && !isTypingInField) {
      if (ev.key === '.' || ev.key === ',') {
        ev.preventDefault();
        audio.playUiClick();
        buildCodeDraft += '.';
        render();
        return;
      }
      if (ev.key === '-' || ev.key === '_') {
        ev.preventDefault();
        audio.playUiClick();
        buildCodeDraft += '-';
        render();
        return;
      }
      if (ev.key === 'Backspace' && buildCodeDraft) {
        ev.preventDefault();
        buildCodeDraft = buildCodeDraft.slice(0, -1);
        render();
        return;
      }
      if (ev.key === 'Enter' && buildCodeDraft) {
        ev.preventDefault();
        finalizeAnswerEvaluation({ answer: buildCodeDraft, actualPattern: buildCodeDraft });
        return;
      }
    }

    if (ev.key === 'Enter' && step.type === 'key_send' && !isTypingInField) {
      if (keyerGetCurrentPattern(keyerState) || keyerState.decodedTokens.length > 0) {
        ev.preventDefault();
        handleSubmitKeySend();
      }
      return;
    }

    if (ev.key === 'Backspace' && step.type === 'key_send' && !isTypingInField) {
      ev.preventDefault();
      clearKeyerTimers();
      keyerState = keyerBackspace(keyerState);
      render();
      return;
    }

    if (
      (ev.key === 'r' || ev.key === 'R') &&
      (ev.altKey || !isTypingInField) &&
      (step.type === 'visual_read' || step.type === 'recognize' || step.type === 'translate' || step.type === 'key_send')
    ) {
      ev.preventDefault();
      playCurrentStepSignal({ countAsExtra: true });
      return;
    }

    if (
      (step.type === 'recognize' || step.type === 'visual_read' || step.type === 'pattern_pick') &&
      Array.isArray(step.choices) &&
      !isTypingInField
    ) {
      const idx = Number(ev.key) - 1;
      if (idx >= 0 && idx < step.choices.length) {
        ev.preventDefault();
        finalizeAnswerEvaluation({ answer: step.choices[idx] });
      }
    }
  }

  function onWindowKeyUp(ev) {
    if (ev.code === 'Space' && keyerState.isDown) {
      ev.preventDefault();
      handleStraightKeyUp();
    }
  }

  function onWindowBlur() {
    if (keyerState.isDown) {
      handleStraightKeyUp();
    } else {
      audio.stopKeyTone();
    }
  }

  function onWindowResize() {
    if (view !== 'map') return;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      if (view === 'map') {
        redrawMorseWorldPaths(container);
      }
    }, 100);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onWindowKeyDown);
    window.addEventListener('keyup', onWindowKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onWindowResize);
  }

  render();

  return {
    getProgress: () => progress,
    openLevel: startLevelById,
    destroy: () => {
      audio.stopPlayback();
      audio.stopKeyTone();
      clearKeyerTimers();
      clearAutoPlayTimer();
      if (resizeTimer) {
        clearTimeout(resizeTimer);
        resizeTimer = null;
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', onWindowKeyDown);
        window.removeEventListener('keyup', onWindowKeyUp);
        window.removeEventListener('blur', onWindowBlur);
        window.removeEventListener('resize', onWindowResize);
      }
      container.innerHTML = '';
    },
  };
}

/**
 * Opent Morse-Code als modaal overlay-scherm bovenop een bestaande hoofdgame (Casual Games-suite).
 */
export async function openMorseCode(options = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'mc-overlay-backdrop';

  const frame = document.createElement('div');
  frame.className = 'mc-overlay-frame';
  backdrop.appendChild(frame);
  document.body.appendChild(backdrop);

  let controller = null;
  function close() {
    if (controller) controller.destroy();
    backdrop.remove();
    if (typeof options.onClose === 'function') options.onClose();
  }

  controller = await mountMorseCode(frame, {
    ...options,
    isOverlay: true,
    onCloseOverlay: close,
  });

  return {
    close,
    getProgress: () => controller?.getProgress(),
  };
}
