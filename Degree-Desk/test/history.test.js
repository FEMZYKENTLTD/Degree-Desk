import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHistory, HISTORY_KEY, HISTORY_LIMIT } from '../app/js/history.js';

const datum = { value: 36, from: 'C', to: 'F', precision: 2, mode: 'reading' };
function mockStorage(items = new Map()) {
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
}

test('history persists only explicit entries and reconstructs them after reload', () => {
  const storage = mockStorage();
  const log = createHistory(storage);
  assert.equal(storage.getItem(HISTORY_KEY), null);
  assert.deepEqual(log.list(), []);
  assert.equal(log.record(datum), true);
  assert.deepEqual(createHistory(storage).list(), [datum]);
});

test('history is limited, recent-first and deduplicates exact requests', () => {
  const log = createHistory(mockStorage());
  for (let value = 0; value < 12; value++) log.record({ ...datum, value });
  assert.equal(log.list().length, HISTORY_LIMIT);
  assert.deepEqual(log.list().map((x) => x.value), [11, 10, 9, 8, 7, 6, 5, 4]);
  log.record({ ...datum, value: 6 });
  assert.deepEqual(log.list().map((x) => x.value), [6, 11, 10, 9, 8, 7, 5, 4]);
});

test('mode and precision persist and make distinct records', () => {
  const log = createHistory(mockStorage());
  log.record(datum);
  log.record({ ...datum, mode: 'difference' });
  log.record({ ...datum, precision: 6 });
  assert.deepEqual(log.list().map(({ mode, precision }) => [mode, precision]),
    [['reading', 6], ['difference', 2], ['reading', 2]]);
});

test('clear deletes only the workbench key from storage', () => {
  const storage = mockStorage(new Map([['unrelated-key', 'other data']]));
  const log = createHistory(storage);
  log.record(datum);
  assert.equal(log.clear(), true);
  assert.deepEqual(log.list(), []);
  assert.equal(storage.getItem(HISTORY_KEY), null);
  assert.equal(storage.getItem('unrelated-key'), 'other data');
});

test('invalid storage rows and malformed JSON never escape validation', () => {
  const storage = mockStorage();
  storage.setItem(HISTORY_KEY, JSON.stringify([null, [], { ...datum, precision: 12 }, { ...datum, value: '36' }, { ...datum, from: 'bad' }, datum, datum]));
  assert.deepEqual(createHistory(storage).list(), [datum]);
  storage.setItem(HISTORY_KEY, '[invalid');
  const log = createHistory(storage);
  assert.deepEqual(log.list(), []);
  assert.equal(log.record(datum), true);
  assert.deepEqual(createHistory(storage).list(), [datum]);
});

test('writes denied by the browser degrade to in-memory history', () => {
  const storage = { getItem() { return null; }, setItem() { throw new Error('Denied'); } };
  const log = createHistory(storage);
  assert.equal(log.record(datum), true);
  assert.equal(log.persists, false);
  assert.deepEqual(log.list(), [datum]);
});

test('missing storage works and callers receive independent copies', () => {
  const log = createHistory(null);
  assert.equal(log.persists, false);
  assert.equal(log.record(datum), true);
  assert.equal(log.record({ ...datum, value: NaN }), false);
  log.list()[0].value = 0;
  assert.deepEqual(log.list(), [datum]);
});


test('clear reports a denied deletion and can retry when storage recovers', () => {
  const storage = mockStorage();
  const remove = storage.removeItem;
  storage.removeItem = () => { throw new Error('Denied'); };
  const log = createHistory(storage);
  log.record(datum);
  assert.equal(log.clear(), false);
  assert.equal(log.persists, false);
  assert.deepEqual(log.list(), []);
  assert.notEqual(storage.getItem(HISTORY_KEY), null);
  storage.removeItem = remove;
  assert.equal(log.clear(), true);
  assert.equal(storage.getItem(HISTORY_KEY), null);
});
