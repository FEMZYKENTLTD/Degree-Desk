import { convertTemperature, isPrecision } from './scales.js';

export const HISTORY_KEY = 'degree-desk:v1:history';
export const HISTORY_LIMIT = 8;

function signature({ value, from, to, mode, precision }) {
  return `${value}|${from}|${to}|${mode}|${precision}`;
}

function sanitize(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const { value, from, to, mode, precision } = entry;
  if (typeof mode !== 'string' || !isPrecision(precision)) return null;
  if (!convertTemperature(value, from, to, mode).ok) return null;
  return { value, from, to, mode, precision };
}

export function createHistory(storage) {
  let entries = [];
  let persists = Boolean(storage);
  if (persists) {
    try {
      const saved = JSON.parse(storage.getItem(HISTORY_KEY) ?? '[]');
      const seen = new Set();
      if (Array.isArray(saved)) {
        for (const row of saved) {
          const entry = sanitize(row);
          if (!entry || seen.has(signature(entry))) continue;
          seen.add(signature(entry));
          entries.push(entry);
          if (entries.length === HISTORY_LIMIT) break;
        }
      }
    } catch (error) {
      // A malformed record can be replaced; blocked storage remains session-only.
      if (!(error instanceof SyntaxError)) persists = false;
    }
  }

  function commit() {
    if (!storage) return false;
    try {
      if (entries.length) storage.setItem(HISTORY_KEY, JSON.stringify(entries));
      else storage.removeItem(HISTORY_KEY);
      persists = true;
    } catch {
      persists = false;
    }
    return persists;
  }

  return {
    get persists() { return persists; },
    list() { return entries.map((entry) => ({ ...entry })); },
    record(record) {
      const entry = sanitize(record);
      if (!entry) return false;
      entries = [entry, ...entries.filter((old) => signature(old) !== signature(entry))]
        .slice(0, HISTORY_LIMIT);
      commit();
      return true;
    },
    clear() {
      entries = [];
      return commit();
    },
  };
}
