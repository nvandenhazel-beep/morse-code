/**
 * Sequentiële voortgangslogica, Seinrang, Wereldstatus, Letter-Meesterschap & Spaced Retrieval
 * voor Morse-Code (geïnspireerd op Logical LAN-PLAN progress.js).
 */

export function createInitialMorseProgress() {
  return {
    version: 1,
    completed: {}, // { [levelId]: { stars: 1|2|3, clears: number, bestTimingScore: number|null, lastPlayedAt: number } }
    endless: {}, // { [worldId]: { solved: number, currentStreak: number, bestStreak: number, lastSeed: number, lastPlayedAt: number } }
    charStats: {}, // { [token]: { attempts: number, correct: number, lastSeenAt: number } }
    worldLastPlayed: {},
    streak: {
      days: 0,
      lastDate: null, // 'YYYY-MM-DD'
    },
    settings: {
      toneHz: 620,
      speedScale: 1.0,
      tolerance: 'normaal', // 'ruim' | 'normaal' | 'strak'
      visualAidDefault: false,
      haptics: true,
      muted: false,
    },
  };
}

export function isMorseLevelUnlocked(progress, level, allLevels = []) {
  if (!level) return false;
  if (!level.requiresLevelId) return true;
  if (progress?.completed?.[level.id]) return true;
  if (progress?.completed?.[level.requiresLevelId]) return true;
  void allLevels;
  return false;
}

export function isMorseLevelCompleted(progress, levelId) {
  return Boolean(progress?.completed?.[levelId]);
}

export function getMorseLevelStars(progress, levelId) {
  return progress?.completed?.[levelId]?.stars ?? 0;
}

export function getMorseWorldLevels(worldId, allLevels) {
  return allLevels
    .filter((l) => l.worldId === worldId)
    .sort((a, b) => a.order - b.order);
}

export function isMorseWorldUnlocked(progress, world, allLevels) {
  const levels = getMorseWorldLevels(world.id, allLevels);
  if (levels.length === 0) return false;
  return isMorseLevelUnlocked(progress, levels[0], allLevels);
}

export function isMorseEndlessUnlocked(progress, world, allLevels) {
  const levels = getMorseWorldLevels(world.id, allLevels);
  if (levels.length === 0) return false;
  const lastLevel = levels[levels.length - 1];
  return isMorseLevelCompleted(progress, lastLevel.id);
}

export function getNextPlayableMorseLevelId(progress, allLevels) {
  for (const level of allLevels) {
    if (isMorseLevelUnlocked(progress, level, allLevels) && !isMorseLevelCompleted(progress, level.id)) {
      return level.id;
    }
  }
  return allLevels.length > 0 ? allLevels[allLevels.length - 1].id : null;
}

function toDayKey(timestampMs) {
  const d = new Date(timestampMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function updateDailyStreak(progress, now = Date.now()) {
  const today = toDayKey(now);
  const prev = progress.streak || { days: 0, lastDate: null };
  if (prev.lastDate === today) {
    return prev;
  }
  const yesterday = toDayKey(now - 86400000);
  const nextDays = prev.lastDate === yesterday ? prev.days + 1 : 1;
  return {
    days: nextDays,
    lastDate: today,
  };
}

export function mergeCharAttemptLogs(progress, attemptLogs = [], now = Date.now()) {
  const nextStats = { ...(progress.charStats || {}) };
  for (const log of attemptLogs) {
    const raw = String(log.token || '').trim().toUpperCase();
    if (!raw) continue;
    // Splits korte woorden in losse tokens (houd prosigns intact)
    const tokens = raw.match(/<[A-Z]+>|[^\s]/g) || [];
    for (const tok of tokens) {
      const prev = nextStats[tok] || { attempts: 0, correct: 0, lastSeenAt: 0 };
      nextStats[tok] = {
        attempts: prev.attempts + 1,
        correct: prev.correct + (log.correct ? 1 : 0),
        lastSeenAt: now,
      };
    }
  }
  return nextStats;
}

export function recordMorseLevelResult(
  progress,
  level,
  { passed, stars = 0, avgTimingScore = null, attemptLogs = [], now = Date.now() }
) {
  const nextCharStats = mergeCharAttemptLogs(progress, attemptLogs, now);
  const nextStreak = updateDailyStreak(progress, now);

  if (!passed) {
    return {
      ...progress,
      charStats: nextCharStats,
      streak: nextStreak,
      worldLastPlayed: {
        ...(progress.worldLastPlayed || {}),
        [level.worldId]: now,
      },
    };
  }

  const prev = progress.completed?.[level.id];
  const bestTimingScore =
    avgTimingScore === null
      ? prev?.bestTimingScore ?? null
      : prev?.bestTimingScore != null
        ? Math.max(prev.bestTimingScore, avgTimingScore)
        : avgTimingScore;

  return {
    ...progress,
    completed: {
      ...(progress.completed || {}),
      [level.id]: {
        stars: Math.max(prev?.stars ?? 0, stars),
        clears: (prev?.clears ?? 0) + 1,
        bestTimingScore,
        lastPlayedAt: now,
      },
    },
    charStats: nextCharStats,
    streak: nextStreak,
    worldLastPlayed: {
      ...(progress.worldLastPlayed || {}),
      [level.worldId]: now,
    },
  };
}

export function recordMorseEndlessResult(
  progress,
  worldId,
  { passed, seed, attemptLogs = [], now = Date.now() }
) {
  const prev = progress.endless?.[worldId] || {
    solved: 0,
    currentStreak: 0,
    bestStreak: 0,
    lastSeed: seed,
  };
  const nextCharStats = mergeCharAttemptLogs(progress, attemptLogs, now);
  const nextStreak = updateDailyStreak(progress, now);

  if (passed) {
    const currentStreak = prev.currentStreak + 1;
    return {
      ...progress,
      endless: {
        ...(progress.endless || {}),
        [worldId]: {
          solved: prev.solved + 1,
          currentStreak,
          bestStreak: Math.max(prev.bestStreak, currentStreak),
          lastSeed: seed,
          lastPlayedAt: now,
        },
      },
      charStats: nextCharStats,
      streak: nextStreak,
      worldLastPlayed: {
        ...(progress.worldLastPlayed || {}),
        [worldId]: now,
      },
    };
  }

  return {
    ...progress,
    endless: {
      ...(progress.endless || {}),
      [worldId]: {
        ...prev,
        currentStreak: 0,
        lastSeed: seed,
        lastPlayedAt: now,
      },
    },
    charStats: nextCharStats,
    streak: nextStreak,
    worldLastPlayed: {
      ...(progress.worldLastPlayed || {}),
      [worldId]: now,
    },
  };
}

export function computeMorseRank(totalEarned, totalMax) {
  const pct = totalMax > 0 ? totalEarned / totalMax : 0;
  if (totalEarned > 0 && totalEarned >= totalMax) {
    return { title: 'Meester-Telegrafist', code: 'SEIN-V', tone: 'master' };
  }
  if (pct >= 0.75) {
    return { title: 'Hoofd-Radiooperator', code: 'SEIN-IV', tone: 'high' };
  }
  if (pct >= 0.45) {
    return { title: 'Kortegolf-Seiner', code: 'SEIN-III', tone: 'mid' };
  }
  if (pct >= 0.18) {
    return { title: 'Veld-Seiner', code: 'SEIN-II', tone: 'low' };
  }
  return { title: 'Leerling-Seiner', code: 'SEIN-I', tone: 'start' };
}

export function getMorseWorldUnitStatus(worldSummary) {
  if (!worldSummary || worldSummary.clearedCount === 0) {
    return { label: 'Offline', tone: 'offline' };
  }
  if (worldSummary.clearedCount < worldSummary.totalLevels) {
    return { label: 'In opbouw', tone: 'building' };
  }
  if (worldSummary.earnedStars >= worldSummary.maxStars) {
    return { label: 'Gecertificeerd ★★★', tone: 'certified' };
  }
  return { label: 'Operationeel', tone: 'online' };
}

export function getCharMasteryLevel(charStat) {
  if (!charStat || charStat.attempts === 0) {
    return { status: 'unseen', accuracy: 0, label: 'Nieuw' };
  }
  const accuracy = Math.round((charStat.correct / charStat.attempts) * 100);
  if (charStat.attempts >= 3 && accuracy >= 90) {
    return { status: 'mastered', accuracy, label: 'Beheerst' };
  }
  if (accuracy >= 70) {
    return { status: 'learning', accuracy, label: 'In opbouw' };
  }
  return { status: 'weak', accuracy, label: 'Oefenen' };
}

export function pickWeakTokens(progress, candidateTokens = [], limit = 5) {
  const stats = progress?.charStats || {};
  const scored = candidateTokens.map((tok) => {
    const st = stats[tok];
    if (!st || st.attempts === 0) {
      return { token: tok, accuracy: 0.75, attempts: 0, lastSeenAt: 0 };
    }
    return {
      token: tok,
      accuracy: st.correct / st.attempts,
      attempts: st.attempts,
      lastSeenAt: st.lastSeenAt || 0,
    };
  });

  scored.sort((a, b) => {
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    return a.lastSeenAt - b.lastSeenAt;
  });

  return scored.slice(0, limit).map((x) => x.token);
}

/**
 * Spaced Retrieval (Herhaal-oproep): kiest de ontgrendelde eindeloze wereld die het meeste baat
 * heeft bij een korte herhalingsoefening (laagste sterren%, minst opgeloste tickets of oudste speeldatum).
 */
export function pickSpacedReviewMorseWorld(progress, worlds, allLevels) {
  const unlocked = worlds.filter((w) => isMorseEndlessUnlocked(progress, w, allLevels));
  if (unlocked.length === 0) return null;

  const summary = computeMorseMasterySummary(progress, worlds, allLevels);
  const scored = unlocked.map((w) => {
    const wm = summary.byWorld.find((x) => x.worldId === w.id);
    const lastPlayed =
      progress.worldLastPlayed?.[w.id] ??
      progress.endless?.[w.id]?.lastPlayedAt ??
      0;
    const starGap = wm ? 100 - wm.percent : 0;
    const solved = wm?.endlessStats?.solved ?? 0;
    return { world: w, starGap, solved, lastPlayed };
  });

  scored.sort((a, b) => {
    if (a.starGap !== b.starGap) return b.starGap - a.starGap;
    if (a.solved !== b.solved) return a.solved - b.solved;
    return a.lastPlayed - b.lastPlayed;
  });

  return scored[0].world;
}

export function computeMorseMasterySummary(progress, worlds, allLevels) {
  const byWorld = worlds.map((world) => {
    const levels = getMorseWorldLevels(world.id, allLevels);
    const maxStars = levels.length * 3;
    const earnedStars = levels.reduce((sum, l) => sum + getMorseLevelStars(progress, l.id), 0);
    const clearedCount = levels.filter((l) => isMorseLevelCompleted(progress, l.id)).length;
    const base = {
      worldId: world.id,
      title: world.title,
      unitName: world.unitName || world.title,
      earnedStars,
      maxStars,
      clearedCount,
      totalLevels: levels.length,
      percent: maxStars > 0 ? Math.round((earnedStars / maxStars) * 100) : 0,
      endlessUnlocked: isMorseEndlessUnlocked(progress, world, allLevels),
      endlessStats: progress.endless?.[world.id] || {
        solved: 0,
        currentStreak: 0,
        bestStreak: 0,
      },
    };
    return {
      ...base,
      unitStatus: getMorseWorldUnitStatus(base),
    };
  });

  const totalEarned = byWorld.reduce((s, w) => s + w.earnedStars, 0);
  const totalMax = byWorld.reduce((s, w) => s + w.maxStars, 0);

  return {
    totalEarned,
    totalMax,
    overallPercent: totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 0,
    rank: computeMorseRank(totalEarned, totalMax),
    streakDays: progress?.streak?.days || 0,
    byWorld,
  };
}
