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

export function normalizeLoadedMorseProgress(parsed) {
  const base = createInitialMorseProgress();
  if (!parsed || typeof parsed !== 'object') return base;
  return {
    ...base,
    ...parsed,
    completed: parsed.completed && typeof parsed.completed === 'object' ? parsed.completed : {},
    endless: parsed.endless && typeof parsed.endless === 'object' ? parsed.endless : {},
    charStats: parsed.charStats && typeof parsed.charStats === 'object' ? parsed.charStats : {},
    worldLastPlayed:
      parsed.worldLastPlayed && typeof parsed.worldLastPlayed === 'object'
        ? parsed.worldLastPlayed
        : {},
    streak: {
      ...base.streak,
      ...(parsed.streak && typeof parsed.streak === 'object' ? parsed.streak : {}),
    },
    settings: {
      ...base.settings,
      ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}),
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
