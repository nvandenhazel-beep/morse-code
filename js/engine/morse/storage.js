/**
 * Opslag-adapter voor Morse-Code (localStorage + JSON export/import + optionele host-sync).
 */

import { createInitialMorseProgress } from './progress.js';

export const DEFAULT_MORSE_STORAGE_KEY = 'morse_code_v1';

function getSafeMorseStorage() {
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeLoadedMorseProgress(parsed) {
  const base = createInitialMorseProgress();
  if (!isPlainObject(parsed)) return base;
  const rawSettings = isPlainObject(parsed.settings) ? parsed.settings : {};
  const toneNum = Number(rawSettings.toneHz);
  const speedNum = Number(rawSettings.speedScale);
  const validTolerances = ['ruim', 'normaal', 'strak'];

  return {
    ...base,
    version: base.version,
    completed: isPlainObject(parsed.completed) ? parsed.completed : {},
    endless: isPlainObject(parsed.endless) ? parsed.endless : {},
    charStats: isPlainObject(parsed.charStats) ? parsed.charStats : {},
    worldLastPlayed: isPlainObject(parsed.worldLastPlayed) ? parsed.worldLastPlayed : {},
    streak: {
      ...base.streak,
      ...(isPlainObject(parsed.streak) ? parsed.streak : {}),
      days: Number.isFinite(Number(parsed.streak?.days)) ? Math.max(0, Math.floor(Number(parsed.streak.days))) : 0,
    },
    settings: {
      ...base.settings,
      ...rawSettings,
      toneHz: Number.isFinite(toneNum) ? Math.max(400, Math.min(1200, Math.round(toneNum))) : base.settings.toneHz,
      speedScale: Number.isFinite(speedNum) ? Math.max(0.4, Math.min(2.0, speedNum)) : base.settings.speedScale,
      tolerance: validTolerances.includes(rawSettings.tolerance) ? rawSettings.tolerance : base.settings.tolerance,
      haptics: rawSettings.haptics !== undefined ? Boolean(rawSettings.haptics) : base.settings.haptics,
      muted: rawSettings.muted !== undefined ? Boolean(rawSettings.muted) : base.settings.muted,
    },
  };
}

export function createMorseStorageAdapter({
  storageKey = DEFAULT_MORSE_STORAGE_KEY,
  storage = getSafeMorseStorage(),
  onSync = null,
} = {}) {
  function load() {
    if (!storage) return createInitialMorseProgress();
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return createInitialMorseProgress();
      return normalizeLoadedMorseProgress(JSON.parse(raw));
    } catch {
      return createInitialMorseProgress();
    }
  }

  function save(progress) {
    if (storage) {
      try {
        storage.setItem(storageKey, JSON.stringify(progress));
      } catch {
        // Negeer private-mode/quota fouten gracieus
      }
    }
    if (typeof onSync === 'function') {
      try {
        onSync(progress);
      } catch {
        // Host-sync fout blokkeert lokale gameplay niet
      }
    }
    return progress;
  }

  function clear() {
    if (storage) {
      try {
        storage.removeItem(storageKey);
      } catch {
        // Negeer
      }
    }
    return createInitialMorseProgress();
  }

  function exportJson(progress) {
    return JSON.stringify(progress, null, 2);
  }

  function importJson(jsonString) {
    const parsed = JSON.parse(String(jsonString ?? ''));
    const normalized = normalizeLoadedMorseProgress(parsed);
    return save(normalized);
  }

  return { load, save, clear, exportJson, importJson };
}
