import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertTemperature, formatInput, formatTemperature, formulaFor, parseTemperature, unitSymbol } from '../app/js/scales.js';

function near(observed, expected, tolerance = 1e-10) {
  assert.equal(observed.ok, true, JSON.stringify(observed));
  assert.ok(Math.abs(observed.value - expected) <= tolerance, `${observed.value} ≠ ${expected}`);
}

for (const [value, from, to, expected] of [
  [36, 'C', 'F', 96.8], [32, 'F', 'C', 0], [98.6, 'F', 'C', 37],
  [0, 'C', 'K', 273.15], [32, 'F', 'K', 273.15], [273.15, 'K', 'F', 32],
  [273.15, 'K', 'C', 0], [-40, 'C', 'F', -40], [10.25, 'K', 'K', 10.25],
]) {
  test(`reading: ${value} ${from} → ${to} is ${expected}`, () => {
    near(convertTemperature(value, from, to), expected);
  });
}

for (const [value, from, to, expected] of [
  [10, 'C', 'F', 18], [18, 'F', 'K', 10], [18, 'F', 'C', 10], [3, 'K', 'F', 5.4],
  [10, 'C', 'K', 10], [-12.5, 'K', 'C', -12.5], [0, 'C', 'F', 0], [-15.5, 'F', 'F', -15.5],
]) {
  test(`difference: ${value} Δ${from} → Δ${to} is ${expected}`, () => {
    near(convertTemperature(value, from, to, 'difference'), expected);
  });
}

test('all six absolute-zero transitions use the exact target boundary', () => {
  const limits = { C: -273.15, F: -459.67, K: 0 };
  for (const from of Object.keys(limits)) {
    for (const to of Object.keys(limits)) {
      assert.deepEqual(convertTemperature(limits[from], from, to), { ok: true, value: limits[to] });
    }
  }
});

test('values below absolute zero are rejected only in reading mode', () => {
  for (const [value, from] of [[-273.16, 'C'], [-460, 'F'], [-.01, 'K']]) {
    assert.deepEqual(convertTemperature(value, from, 'C'), { ok: false, code: 'absolute-zero' });
    assert.equal(convertTemperature(value, from, 'C', 'difference').ok, true);
  }
});

test('each unit pair can round-trip unrounded values', () => {
  for (const mode of ['reading', 'difference']) {
    for (const from of ['C', 'F', 'K']) {
      for (const to of ['C', 'F', 'K']) {
        for (const value of [0, .001, 1.234_567, 98.6, 500.000_1]) {
          const converted = convertTemperature(value, from, to, mode);
          assert.equal(converted.ok, true);
          near(convertTemperature(converted.value, to, from, mode), value);
        }
      }
    }
  }
});

test('display rounding is separate from values used in Swap', () => {
  const c = convertTemperature(100, 'F', 'C');
  assert.equal(formatTemperature(c.value, 2), '37.78');
  assert.equal(formatTemperature(c.value, 0), '38');
  near(convertTemperature(c.value, 'C', 'F'), 100);
});

test('accepts signed decimal, exponent and Unicode minus; zero is not blank', () => {
  for (const [input, value] of [['  0  ', 0], ['-0', 0], ['−40', -40], ['+.5', .5], ['5.', 5], ['1e−3', .001]]) {
    assert.deepEqual(parseTemperature(input), { ok: true, value });
  }
});

test('rejects whitespace, malformed forms, long values, overflow and underflow', () => {
  for (const [input, code] of [['  ', 'blank'], ['12abc', 'format'], ['1e+', 'format'], ['1,5', 'format'], ['0x12', 'format'], ['Infinity', 'format'], ['NaN', 'format'], ['0'.repeat(65), 'length'], ['1e309', 'input-range'], ['1e-400', 'input-range']]) {
    assert.deepEqual(parseTemperature(input), { ok: false, code });
  }
});

test('invalid routes and non-finite or out-of-range results are guarded', () => {
  for (const [value, from, to, mode, code] of [[12, 'R', 'F', 'reading', 'scale'], [12, 'F', '__proto__', 'reading', 'scale'], [12, 'C', 'K', 'other', 'scale'], [Infinity, 'C', 'F', 'reading', 'input-range'], [1e308, 'C', 'F', 'reading', 'result-range']]) {
    assert.deepEqual(convertTemperature(value, from, to, mode), { ok: false, code });
  }
});

test('notation handles readable extremes, negative zero, and Kelvin without a degree sign', () => {
  assert.equal(formatTemperature(1.8e10, 2), '1.80e+10');
  assert.equal(formatTemperature(-2e-8, 3), '−2.000e−8');
  assert.equal(formatTemperature(-.000_001, 2), '0.00');
  assert.equal(formatInput(-0), '0');
  assert.equal(unitSymbol('K', 'reading'), 'K');
  assert.equal(unitSymbol('K', 'difference'), 'ΔK');
  assert.equal(formulaFor('C', 'F', 'reading'), 'F = C × 9/5 + 32');
  assert.equal(formulaFor('C', 'F', 'difference'), 'ΔF = ΔC × 9/5');
});
