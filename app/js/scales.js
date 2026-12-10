export const SCALES = Object.freeze({
  C: Object.freeze({ name: 'Celsius', symbol: '°C', minimum: -273.15 }),
  F: Object.freeze({ name: 'Fahrenheit', symbol: '°F', minimum: -459.67 }),
  K: Object.freeze({ name: 'Kelvin', symbol: 'K', minimum: 0 }),
});

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const readingLinks = {
  C: { F: (x) => x * (9 / 5) + 32, K: (x) => x + 273.15 },
  F: { C: (x) => (x - 32) * (5 / 9), K: (x) => (x + 459.67) * (5 / 9) },
  K: { C: (x) => x - 273.15, F: (x) => x * (9 / 5) - 459.67 },
};

const readingRules = {
  CF: 'F = C × 9/5 + 32', CK: 'K = C + 273.15', FC: 'C = (F − 32) × 5/9',
  FK: 'K = (F + 459.67) × 5/9', KC: 'C = K − 273.15', KF: 'F = K × 9/5 − 459.67',
};
const cleanZero = (number) => Object.is(number, -0) ? 0 : number;
export const isScale = (code) => typeof code === 'string' && Object.hasOwn(SCALES, code);
export const isMode = (mode) => mode === 'reading' || mode === 'difference';
export const isPrecision = (value) => Number.isInteger(value) && value >= 0 && value <= 6;

export function unitSymbol(code, mode) {
  return `${mode === 'difference' ? 'Δ' : ''}${SCALES[code].symbol}`;
}

export function parseTemperature(text) {
  // Check the whole string before Number(), which would turn blanks into zero.
  const input = text.trim().replaceAll('−', '-');
  if (!input) return { ok: false, code: 'blank' };
  if (input.length > 64) return { ok: false, code: 'length' };
  if (!decimal.test(input)) return { ok: false, code: 'format' };
  const value = Number(input);
  if (!Number.isFinite(value)) return { ok: false, code: 'input-range' };
  if (value === 0 && /[1-9]/.test(input.split(/e/i)[0])) {
    return { ok: false, code: 'input-range' };
  }
  return { ok: true, value: cleanZero(value) };
}

export function convertTemperature(value, from, to, mode = 'reading') {
  if (!isScale(from) || !isScale(to) || !isMode(mode)) return { ok: false, code: 'scale' };
  if (!Number.isFinite(value)) return { ok: false, code: 'input-range' };

  let converted;
  if (mode === 'difference') {
    // A temperature interval changes the unit size but has no zero-point offset.
    const factor = from === to ? 1 : to === 'F' ? 9 / 5 : from === 'F' ? 5 / 9 : 1;
    converted = factor * value;
  } else {
    if (value < SCALES[from].minimum) return { ok: false, code: 'absolute-zero' };
    if (from === to) converted = value;
    else if (value === SCALES[from].minimum) converted = SCALES[to].minimum;
    else converted = readingLinks[from][to](value);
  }
  if (!Number.isFinite(converted)) return { ok: false, code: 'result-range' };
  if (mode === 'difference' && converted === 0 && value !== 0) {
    return { ok: false, code: 'result-range' };
  }
  // Guard against float rounding just below the exact physical boundary.
  if (mode === 'reading') converted = Math.max(converted, SCALES[to].minimum);
  return { ok: true, value: cleanZero(converted) };
}

export function formulaFor(from, to, mode) {
  if (from === to) return `${unitSymbol(to, mode)} → ${unitSymbol(to, mode)}`;
  if (mode === 'reading') return readingRules[from + to];
  if (to === 'F') return `ΔF = Δ${from} × 9/5`;
  if (from === 'F') return `Δ${to} = ΔF × 5/9`;
  return `Δ${to} = Δ${from}`;
}

export function formatTemperature(value, precision = 2) {
  const magnitude = Math.abs(value);
  // Switch notation for extremes; keep numbers unrounded in the model and history.
  const display = magnitude >= 1e9 || (magnitude > 0 && magnitude < 1e-6)
    ? value.toExponential(precision)
    : value.toFixed(precision);
  return /^-0(?:\.0+)?$/.test(display) ? display.slice(1) : display.replaceAll('-', '−');
}

export function formatInput(value) {
  return String(cleanZero(value)).replaceAll('-', '−');
}
