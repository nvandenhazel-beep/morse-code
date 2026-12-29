/**
 * Donkere Studio/Radio Wereldkaart (worldMapView.js):
 * - Kronkelend SVG-verbonden levelpad over 5 hedendaagse werelden (30 campagnelevels + 5× ∞ Eindeloos)
 * - Strikt sequentiële ontgrendeling (pas vrij bij 0 fouten), onbeperkt herspeelbaar voor 3 ★
 * - Seinrang (SEIN-I t/m SEIN-V), dagelijkse streak, uitklapbare Vaardigheidskaart + Letter-Heatmap
 * - Herhaal-oproep (Spaced Retrieval) zodra een eindeloze modus is ontgrendeld
 */

import {
  KOCH_ORDER,
  computeMorseMasterySummary,
  escapeMorseHtml,
  getCharMasteryLevel,
  getMorseLevelStars,
  getMorseWorldLevels,
  getNextPlayableMorseLevelId,
  isMorseEndlessUnlocked,
  isMorseLevelCompleted,
  isMorseLevelUnlocked,
  pickSpacedReviewMorseWorld,
} from '../../engine/morse/index.js';

function renderMorseStarsHtml(earned) {
  let html = '';
  for (let i = 1; i <= 3; i += 1) {
    html += `<span class="${i <= earned ? 'mc-star-filled' : 'mc-star-empty'}">★</span>`;
  }
  return html;
}

function getWorldStudioEmblem(worldId) {
  switch (worldId) {
    case 'world-1':
      return `<svg viewBox="0 0 36 36" width="32" height="32" fill="none"><circle cx="11" cy="18" r="4" fill="#f5a623"/><rect x="18" y="14" width="12" height="8" rx="4" fill="#3ddc97"/></svg>`;
    case 'world-2':
      return `<svg viewBox="0 0 36 36" width="32" height="32" fill="none"><path d="M18 6v24M11 13c-3 3-3 7 0 10M25 13c3 3 3 7 0 10M7 9c-5 5-5 13 0 18M29 9c5 5 5 13 0 18" stroke="#3ddc97" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'world-3':
      return `<svg viewBox="0 0 36 36" width="32" height="32" fill="none"><polygon points="18,6 28,28 18,23 8,28" stroke="#4da6ff" stroke-width="2.2" fill="rgba(77,166,255,0.18)"/><circle cx="18" cy="17" r="2.5" fill="#f5a623"/></svg>`;
    case 'world-4':
      return `<svg viewBox="0 0 36 36" width="32" height="32" fill="none"><circle cx="18" cy="18" r="7" stroke="#2dd4bf" stroke-width="2.2" fill="rgba(45,212,191,0.22)"/><path d="M18 4v4M18 28v4M4 18h4M28 18h4M8 8l3 3M25 25l3 3M28 8l-3 3M11 25l-3 3" stroke="#f5a623" stroke-width="2" stroke-linecap="round"/></svg>`;
    default:
      return `<svg viewBox="0 0 36 36" width="32" height="32" fill="none"><path d="M4 18h6l3-9 5 18 4-12 3 3h7" stroke="#facc15" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
}

export function renderMorseWorldMapView({
  worlds,
  levels,
  progress,
  showMastery,
  audioMuted,
  isOverlay,
  onToggleMastery,
  onOpenSandbox,
  onOpenDossier,
  onOpenSettings,
  onToggleAudio,
  onSelectLevel,
  onStartEndless,
  onStartSpacedReview,
  onCloseOverlay,
}) {
  const root = document.createElement('div');
  root.className = 'mc-app';

  const mastery = computeMorseMasterySummary(progress, worlds, levels);
  const nextLevelId = getNextPlayableMorseLevelId(progress, levels);
  const nextLevel = levels.find((l) => l.id === nextLevelId);
  const spacedReviewWorld = pickSpacedReviewMorseWorld(progress, worlds, levels);

  // Topbar
  const topbar = document.createElement('header');
  topbar.className = 'mc-topbar';
  topbar.innerHTML = `
    <div class="mc-brand">
      <div class="mc-brand-mark" aria-hidden="true"><span>·</span><span>—</span></div>
      <div>
        <h1 class="mc-brand-title">Morse-Code</h1>
        <div class="mc-brand-sub">Studio &amp; Micro-Learning · ITU-R M.1677-1</div>
      </div>
    </div>
    <div class="mc-topbar-actions">
      <span class="mc-rank-chip tone-${mastery.rank.tone}" id="mc-rank-chip" title="Seinrang op basis van je kwaliteitssterren">
        <span class="mc-rank-code">${mastery.rank.code}</span>
        <span>${mastery.rank.title}</span>
      </span>
      <span class="mc-stat-chip" id="mc-total-stars" title="Verdiende kwaliteitssterren">
        <span class="mc-star-filled">★</span> ${mastery.totalEarned} / ${mastery.totalMax}
      </span>
      ${
        mastery.streakDays > 0
          ? `<span class="mc-stat-chip mc-streak-chip" id="mc-streak-chip" title="Dagelijkse oefenreeks">🔥 ${mastery.streakDays}d</span>`
          : ''
      }
    </div>
  `;

  const actions = topbar.querySelector('.mc-topbar-actions');

  const masteryBtn = document.createElement('button');
  masteryBtn.type = 'button';
  masteryBtn.id = 'mc-mastery-toggle';
  masteryBtn.className = `mc-btn${showMastery ? ' mc-btn-active' : ''}`;
  masteryBtn.textContent = `Vaardigheidskaart (${mastery.overallPercent}%)`;
  masteryBtn.addEventListener('click', onToggleMastery);
  actions.appendChild(masteryBtn);

  const sandboxBtn = document.createElement('button');
  sandboxBtn.type = 'button';
  sandboxBtn.id = 'mc-sandbox-btn';
  sandboxBtn.className = 'mc-btn';
  sandboxBtn.textContent = 'Seinbank & Vertaler';
  sandboxBtn.addEventListener('click', onOpenSandbox);
  actions.appendChild(sandboxBtn);

  const dossierBtn = document.createElement('button');
  dossierBtn.type = 'button';
  dossierBtn.id = 'mc-map-dossier-btn';
  dossierBtn.className = 'mc-btn';
  dossierBtn.textContent = 'Seindossier';
  dossierBtn.addEventListener('click', () => onOpenDossier('world-1'));
  actions.appendChild(dossierBtn);

  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.id = 'mc-settings-btn';
  settingsBtn.className = 'mc-btn';
  settingsBtn.textContent = '⚙';
  settingsBtn.title = 'Studio-instellingen (toonhoogte, tolerantie & backup)';
  settingsBtn.addEventListener('click', onOpenSettings);
  actions.appendChild(settingsBtn);

  const audioBtn = document.createElement('button');
  audioBtn.type = 'button';
  audioBtn.id = 'mc-audio-toggle';
  audioBtn.className = 'mc-btn';
  audioBtn.textContent = audioMuted ? '🔇' : '🔊';
  audioBtn.title = audioMuted ? 'Geluid aanzetten' : 'Geluid uitzetten';
  audioBtn.addEventListener('click', onToggleAudio);
  actions.appendChild(audioBtn);

  if (isOverlay && onCloseOverlay) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'mc-overlay-close';
    closeBtn.className = 'mc-btn';
    closeBtn.textContent = 'Terug naar hoofdgame ✕';
    closeBtn.addEventListener('click', onCloseOverlay);
    actions.appendChild(closeBtn);
  }

  root.appendChild(topbar);

  const main = document.createElement('main');
  main.className = 'mc-map-container';

  // Hero Bar
  const hero = document.createElement('section');
  hero.className = 'mc-hero-bar';
  hero.innerHTML = `
    <div class="mc-hero-copy">
      <div class="mc-kicker">Koch-methode · Farnsworth-timing · Handseinsleutel</div>
      <h2>Herken, vertaal en sein hedendaagse morsecode</h2>
      <p>Doorloop 5 werelden van elk 6 korte micro-lessen zonder tijdslimiet. Gemiste tekens oefen je direct aan het eind van de ronde — haal elk level foutloos (0 fouten) om verder te gaan en scoor 3 ★ op puur gehoor.</p>
    </div>
  `;

  const heroBtns = document.createElement('div');
  heroBtns.className = 'mc-control-row';
  const allCompleted = levels.length > 0 && levels.every((l) => isMorseLevelCompleted(progress, l.id));

  if (allCompleted) {
    const targetWorld = spacedReviewWorld || worlds[worlds.length - 1];
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.id = 'mc-continue-btn';
    playBtn.className = 'mc-btn mc-btn-primary';
    playBtn.textContent = '★ Campagne voltooid · Start Eindeloos ticket';
    playBtn.addEventListener('click', () => onStartEndless(targetWorld.id));
    heroBtns.appendChild(playBtn);
  } else if (nextLevel) {
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.id = 'mc-continue-btn';
    playBtn.className = 'mc-btn mc-btn-primary';
    playBtn.textContent = `▶ Verder: ${nextLevel.title}`;
    playBtn.addEventListener('click', () => onSelectLevel(nextLevel.id));
    heroBtns.appendChild(playBtn);
  }

  if (spacedReviewWorld && onStartSpacedReview) {
    const reviewBtn = document.createElement('button');
    reviewBtn.type = 'button';
    reviewBtn.id = 'mc-spaced-review-btn';
    reviewBtn.className = 'mc-btn mc-review-btn';
    reviewBtn.textContent = `↻ Herhaal-oproep (${spacedReviewWorld.unitName})`;
    reviewBtn.title = `Spaced Retrieval: herhaal zwakste signalen in ${spacedReviewWorld.title}`;
    reviewBtn.addEventListener('click', onStartSpacedReview);
    heroBtns.appendChild(reviewBtn);
  }

  hero.appendChild(heroBtns);
  main.appendChild(hero);

  // Uitklapbare Vaardigheidskaart + Letter-Meesterschap Heatmap
  if (showMastery) {
    const drawer = document.createElement('section');
    drawer.className = 'mc-mastery-drawer';
    drawer.id = 'mc-mastery-drawer';

    const worldsGrid = document.createElement('div');
    worldsGrid.className = 'mc-mastery-grid';

    for (const wm of mastery.byWorld) {
      const worldObj = worlds.find((w) => w.id === wm.worldId);
      const item = document.createElement('div');
      item.className = 'mc-mastery-item';
      item.innerHTML = `
        <div class="mc-mastery-head">
          <span>${escapeMorseHtml(wm.title)}</span>
          <span>${wm.earnedStars}/${wm.maxStars} ★</span>
        </div>
        <div class="mc-mastery-sub">${escapeMorseHtml(wm.unitName)} · ${escapeMorseHtml(wm.unitStatus.label)} · ${wm.clearedCount}/${wm.totalLevels} levels · ∞ ${wm.endlessStats.solved} (reeks ${wm.endlessStats.bestStreak})</div>
        <div class="mc-progress-track">
          <div class="mc-progress-fill" style="width:${wm.percent}%;background:${worldObj?.accent || '#f5a623'}"></div>
        </div>
      `;
      worldsGrid.appendChild(item);
    }
    drawer.appendChild(worldsGrid);

    // Per-teken Meesterschaps-heatmap
    const heatmapWrap = document.createElement('div');
    heatmapWrap.className = 'mc-heatmap-wrap';
    const heatTokens = [...KOCH_ORDER, '.', ',', '?', '/', '@', '<SOS>', '<AR>', '<SK>', '<KN>', '<BT>'];
    heatmapWrap.innerHTML = `
      <div class="mc-heatmap-head">
        <span><strong>Teken-Meesterschap (Heatmap)</strong> — klik op een teken in het Seindossier om te luisteren</span>
        <span class="mc-heatmap-legend">
          <span class="mc-hl-dot mastered"></span>Beheerst (≥90%)
          <span class="mc-hl-dot learning"></span>In opbouw
          <span class="mc-hl-dot weak"></span>Oefenen
          <span class="mc-hl-dot unseen"></span>Nieuw
        </span>
      </div>
      <div class="mc-heatmap-grid">
        ${heatTokens
          .map((tok) => {
            const st = progress?.charStats?.[tok];
            const m = getCharMasteryLevel(st);
            const safeTok = escapeMorseHtml(tok);
            return `<div class="mc-heat-cell ${m.status}" title="${safeTok}: ${m.label}${st ? ` (${m.accuracy}%, ${st.attempts}×)` : ''}">
              <span class="mc-heat-tok">${safeTok}</span>
              <span class="mc-heat-pct">${st ? `${m.accuracy}%` : '·'}</span>
            </div>`;
          })
          .join('')}
      </div>
    `;
    drawer.appendChild(heatmapWrap);
    main.appendChild(drawer);
  }

  // 5 Werelden met kronkelend levelpad + ∞ Eindeloos + Praktijkweetje
  for (const world of worlds) {
    const worldLevels = getMorseWorldLevels(world.id, levels);
    const wm = mastery.byWorld.find((x) => x.worldId === world.id);
    const endlessOpen = isMorseEndlessUnlocked(progress, world, levels);

    const zone = document.createElement('section');
    zone.className = 'mc-world-zone';
    zone.id = `mc-zone-${world.id}`;
    zone.dataset.accent = world.accent;
    zone.style.setProperty('--world-accent', world.accent);

    const header = document.createElement('div');
    header.className = 'mc-world-header';
    header.style.background = `linear-gradient(95deg, ${world.accentSoft} 0%, rgba(25, 32, 42, 0.96) 72%)`;
    header.innerHTML = `
      <div class="mc-world-header-left">
        <div class="mc-world-emblem">${getWorldStudioEmblem(world.id)}</div>
        <div>
          <div class="mc-world-kicker" style="color:${world.accent}">Wereld ${world.order} · ${escapeMorseHtml(world.subtitle)}</div>
          <h3 class="mc-world-title">${escapeMorseHtml(world.title)}</h3>
          <p class="mc-world-desc">${escapeMorseHtml(world.description)}</p>
        </div>
      </div>
      <div class="mc-world-header-right">
        <span class="mc-unit-status-pill tone-${wm.unitStatus.tone}">
          <span class="mc-unit-dot"></span>${escapeMorseHtml(wm.unitName)} · ${escapeMorseHtml(wm.unitStatus.label)}
        </span>
        <div class="mc-stat-chip">
          <span class="mc-star-filled">★</span> ${wm.earnedStars} / ${wm.maxStars}
        </div>
      </div>
    `;
    zone.appendChild(header);

    const stage = document.createElement('div');
    stage.className = 'mc-world-path-stage';

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'mc-path-svg');
    stage.appendChild(svg);

    const nodesWrap = document.createElement('div');
    nodesWrap.className = 'mc-path-nodes';

    for (const lvl of worldLevels) {
      const unlocked = isMorseLevelUnlocked(progress, lvl, levels);
      const completed = isMorseLevelCompleted(progress, lvl.id);
      const stars = getMorseLevelStars(progress, lvl.id);
      const isCurrent = unlocked && !completed && lvl.id === nextLevelId;

      const wrap = document.createElement('div');
      wrap.className = 'mc-level-node-wrap';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `mc-node-${lvl.id}`;
      btn.className = `mc-level-btn ${
        completed ? 'completed' : unlocked ? (isCurrent ? 'unlocked current' : 'unlocked') : 'locked'
      }`;
      btn.disabled = !unlocked;
      btn.title = completed
        ? `${lvl.title} — Opnieuw spelen (beste: ${stars} ★)`
        : unlocked
          ? `${lvl.title} — Start level`
          : 'Vergrendeld — haal eerst het vorige level foutloos';
      btn.textContent = unlocked ? `${world.order}-${lvl.order}` : '🔒';

      if (unlocked) {
        btn.addEventListener('click', () => onSelectLevel(lvl.id));
      }

      const starsEl = document.createElement('div');
      starsEl.className = 'mc-node-stars';
      starsEl.innerHTML = unlocked ? renderMorseStarsHtml(stars) : '';

      const labelEl = document.createElement('div');
      labelEl.className = 'mc-node-label';
      labelEl.textContent = lvl.title;

      const metaEl = document.createElement('div');
      metaEl.className = 'mc-node-meta';
      metaEl.textContent = completed
        ? 'Opnieuw speelbaar'
        : isCurrent
          ? 'Volgende stap'
          : unlocked
            ? lvl.arcRole || 'Speelbaar'
            : 'Vergrendeld';

      wrap.append(btn, starsEl, labelEl, metaEl);
      nodesWrap.appendChild(wrap);
    }

    // Eindeloze Ticket-node (∞)
    const endlessWrap = document.createElement('div');
    endlessWrap.className = 'mc-level-node-wrap';

    const endlessBtn = document.createElement('button');
    endlessBtn.type = 'button';
    endlessBtn.id = `mc-endless-${world.id}`;
    endlessBtn.className = `mc-level-btn endless ${endlessOpen ? 'unlocked' : 'locked'}`;
    endlessBtn.disabled = !endlessOpen;
    endlessBtn.title = endlessOpen
      ? `${world.endlessTitle} — Start nieuw eindeloos ticket`
      : `Haal de Meesterproef van Wereld ${world.order} foutloos om Eindeloos vrij te spelen`;
    endlessBtn.textContent = endlessOpen ? '∞' : '🔒';
    if (endlessOpen) {
      endlessBtn.addEventListener('click', () => onStartEndless(world.id));
    }

    const eMeta = document.createElement('div');
    eMeta.className = 'mc-node-stars';
    eMeta.innerHTML = endlessOpen
      ? `<span style="font-size:11px;font-weight:700;color:${world.accent}">Reeks: ${wm.endlessStats.bestStreak}</span>`
      : '';

    const eLabel = document.createElement('div');
    eLabel.className = 'mc-node-label';
    eLabel.textContent = world.endlessTitle;

    const eSub = document.createElement('div');
    eSub.className = 'mc-node-meta';
    eSub.textContent = endlessOpen ? `${wm.endlessStats.solved} opgelost` : 'Vrij na Meesterproef';

    endlessWrap.append(endlessBtn, eMeta, eLabel, eSub);
    nodesWrap.appendChild(endlessWrap);

    stage.appendChild(nodesWrap);
    zone.appendChild(stage);

    // Praktijkweetje-strook per wereld
    if (world.factTitle && world.factText) {
      const factBar = document.createElement('div');
      factBar.className = 'mc-world-fact';
      factBar.innerHTML = `<span class="mc-fact-badge">Hedendaagse praktijk</span> <strong>${escapeMorseHtml(world.factTitle)}:</strong> ${escapeMorseHtml(world.factText)}`;
      zone.appendChild(factBar);
    }

    main.appendChild(zone);

    requestAnimationFrame(() => {
      drawMorseWorldPathLine(stage, svg, world.accent);
    });
  }

  root.appendChild(main);
  return root;
}

export function redrawMorseWorldPaths(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll('.mc-world-zone').forEach((zone) => {
    const stage = zone.querySelector('.mc-world-path-stage');
    const svg = zone.querySelector('.mc-path-svg');
    const accent = zone.dataset.accent || '#f5a623';
    if (stage && svg) {
      drawMorseWorldPathLine(stage, svg, accent);
    }
  });
}

function drawMorseWorldPathLine(stage, svg, accentColor) {
  const buttons = [...stage.querySelectorAll('.mc-level-btn')];
  if (buttons.length < 2) return;
  const stageRect = stage.getBoundingClientRect();
  if (stageRect.width === 0) return;

  svg.setAttribute('viewBox', `0 0 ${stageRect.width} ${stageRect.height}`);
  svg.innerHTML = '';

  const points = buttons.map((b) => {
    const r = b.getBoundingClientRect();
    return {
      x: r.left - stageRect.left + r.width / 2,
      y: r.top - stageRect.top + r.height / 2,
      unlocked: !b.disabled,
    };
  });

  for (let i = 0; i < points.length - 1; i += 1) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const midX = (p1.x + p2.x) / 2;
    const d = `M ${p1.x} ${p1.y} C ${midX} ${p1.y}, ${midX} ${p2.y}, ${p2.x} ${p2.y}`;

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-width', '4');
    path.setAttribute('stroke-linecap', 'round');
    if (p2.unlocked) {
      path.setAttribute('stroke', accentColor);
      path.setAttribute('opacity', '0.52');
    } else {
      path.setAttribute('stroke', '#334155');
      path.setAttribute('stroke-dasharray', '6 6');
    }
    svg.appendChild(path);
  }
}
