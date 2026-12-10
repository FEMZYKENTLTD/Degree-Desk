import {
  SCALES, convertTemperature, formatInput, formatTemperature, formulaFor,
  isPrecision, isScale, parseTemperature, unitSymbol,
} from './scales.js';
import { createHistory } from './history.js';

const byId = (id) => document.getElementById(id);
const form = byId('converter');
const input = byId('temperature');
const sourceScale = byId('from-scale');
const targetScale = byId('to-scale');
const precision = byId('precision');
const readout = document.querySelector('.readout');
const output = byId('result');
const copy = byId('copy');
const error = byId('input-error');
const restoreButtons = [...document.querySelectorAll('.anchor')];
const clear = byId('clear-history');
let storage = null;
try { storage = window.localStorage; } catch { /* sandboxed contexts can deny storage */ }
const history = createHistory(storage);

let current = null;
const messages = {
  blank: 'Enter a temperature first.',
  length: 'Enter at most 64 characters.',
  format: 'Enter a number, for example 36, −40, or 12.5.',
  'input-range': 'That input is outside the supported numeric range.',
  'result-range': 'That result is outside the supported numeric range.',
  scale: 'Choose two temperature scales.',
};

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function preferences() {
  const mode = form.querySelector('input[name="mode"]:checked')?.value ?? 'reading';
  const places = Number(precision.value);
  return {
    from: sourceScale.value, to: targetScale.value, mode,
    precision: isPrecision(places) ? places : 2,
  };
}

function renderContext(record, mode) {
  byId('difference-context').hidden = mode !== 'difference';
  byId('reading-context').hidden = mode !== 'reading';
  if (mode !== 'reading') return;
  const position = record && convertTemperature(record.value, record.from, 'C');
  const marker = byId('rail-marker');
  const label = byId('rail-label');
  if (!position?.ok) {
    marker.setAttribute('visibility', 'hidden');
    setText(label, '−50 to 110 °C');
  } else if (position.value < -50 || position.value > 110) {
    marker.setAttribute('visibility', 'hidden');
    setText(label, position.value < -50 ? 'Below the shown range' : 'Above the shown range');
  } else {
    marker.setAttribute('cx', String(10 + ((position.value + 50) / 160) * 460));
    marker.setAttribute('visibility', 'visible');
    setText(label, `${formatTemperature(position.value, record.precision)} °C on this scale`);
  }
}

function setOutput(valid, message, config) {
  const unit = isScale(config.to) ? unitSymbol(config.to, config.mode) : '—';
  readout.dataset.state = valid ? 'valid' : message ? 'invalid' : 'idle';
  const rendered = valid ? formatTemperature(current.converted, config.precision) : '—';
  output.dataset.compact = String(rendered.length > 7);
  setText(byId('result-value'), rendered);
  setText(byId('result-unit'), unit);
  setText(byId('calculation-label'), valid
    ? `${formatInput(current.value)} ${unitSymbol(current.from, config.mode)} converts to`
    : message ? 'No valid result' : 'Awaiting input');
  copy.disabled = !valid;
  renderContext(valid ? current : null, config.mode);
}

function recalculate({ submitted = false } = {}) {
  const config = preferences();
  setText(byId('amount-label'), config.mode === 'reading' ? 'Temperature' : 'Temperature change');
  setText(byId('input-unit'), isScale(config.from) ? unitSymbol(config.from, config.mode) : '—');
  setText(byId('rule'), isScale(config.from) && isScale(config.to)
    ? formulaFor(config.from, config.to, config.mode) : 'Select a scale');
  setText(byId('copy-status'), '');
  input.removeAttribute('aria-invalid');
  sourceScale.removeAttribute('aria-invalid');
  targetScale.removeAttribute('aria-invalid');

  const typed = parseTemperature(input.value);
  const result = typed.ok
    ? convertTemperature(typed.value, config.from, config.to, config.mode) : typed;
  if (!result.ok) {
    current = null;
    const field = result.code === 'scale'
      ? (isScale(config.from) ? targetScale : sourceScale) : input;
    let message = result.code === 'absolute-zero'
      ? `A reading cannot be below ${formatInput(SCALES[config.from].minimum)} ${SCALES[config.from].symbol}.`
      : messages[result.code];
    if (result.code === 'blank' && !submitted) message = '';
    if (message) field.setAttribute('aria-invalid', 'true');
    setText(error, message);
    setOutput(false, message, config);
    if (submitted && message) field.focus();
    return null;
  }

  current = { value: typed.value, converted: result.value, ...config };
  setText(error, '');
  setOutput(true, '', config);
  return current;
}

function restore(entry) {
  byId(entry.mode).checked = true;
  sourceScale.value = entry.from;
  targetScale.value = entry.to;
  precision.value = String(entry.precision);
  input.value = formatInput(entry.value);
  recalculate();
  input.focus();
}

function renderHistory() {
  const entries = history.list();
  const list = byId('history-list');
  list.replaceChildren();
  for (const record of entries) {
    const converted = convertTemperature(record.value, record.from, record.to, record.mode);
    const calculation = `${formatInput(record.value)} ${unitSymbol(record.from, record.mode)} → `
      + `${formatTemperature(converted.value, record.precision)} ${unitSymbol(record.to, record.mode)}`;
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'history-line';
    button.type = 'button';
    button.setAttribute('aria-label', `Restore ${calculation}`);
    const value = document.createElement('span');
    value.textContent = calculation;
    const modifiers = document.createElement('small');
    modifiers.textContent = `${record.mode === 'reading' ? 'Reading' : 'Difference'} · ${record.precision} decimal ${record.precision === 1 ? 'place' : 'places'}`;
    value.append(modifiers);
    const replay = document.createElement('span');
    replay.className = 'return-mark';
    replay.textContent = '↺';
    replay.setAttribute('aria-hidden', 'true');
    button.append(value, replay);
    button.addEventListener('click', () => restore(record));
    item.append(button);
    list.append(item);
  }
  const blank = entries.length === 0;
  byId('empty-history').hidden = !blank;
  list.hidden = blank;
  clear.disabled = blank;
  setText(byId('history-note'), history.persists
    ? 'Up to 8 saved in this browser. Preview edits are not saved.'
    : 'Browser storage is unavailable. New entries stay in this tab only.');
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const record = recalculate({ submitted: true });
  if (record && history.record(record)) {
    renderHistory();
    setText(byId('history-status'), '');
    setText(byId('copy-status'), 'Saved to recent conversions.');
  }
});
input.addEventListener('input', () => recalculate());
form.addEventListener('change', (event) => {
  if (event.target !== input) recalculate();
});

byId('swap').addEventListener('click', () => {
  const { from, to } = preferences();
  if (!isScale(from) || !isScale(to)) return;
  const valid = recalculate();
  // Use the full-precision model, never the rounded readout, when reversing.
  sourceScale.value = to;
  targetScale.value = from;
  if (valid) input.value = formatInput(valid.converted);
  recalculate();
});

copy.addEventListener('click', async () => {
  const snapshot = current;
  if (!snapshot) return;
  const value = `${formatTemperature(snapshot.converted, snapshot.precision)} ${unitSymbol(snapshot.to, snapshot.mode)}`;
  try {
    await navigator.clipboard.writeText(value);
    if (current === snapshot) setText(byId('copy-status'), `Copied ${value}.`);
  } catch {
    if (current !== snapshot) return;
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(output);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    setText(byId('copy-status'), selection
      ? 'Clipboard access is blocked. Copy the selected result manually.'
      : 'Clipboard access is blocked. Select and copy the result manually.');
  }
});

clear.addEventListener('click', () => {
  const cleared = history.clear();
  byId('recent-heading').focus();
  renderHistory();
  setText(byId('history-status'), cleared ? 'Recent conversions cleared.'
    : 'Cleared in this tab. Removal from browser storage could not be confirmed.');
});
for (const button of restoreButtons) {
  button.addEventListener('click', () => restore({
    ...preferences(), value: Number(button.dataset.value), from: button.dataset.scale, mode: 'reading',
  }));
}

recalculate();
renderHistory();
for (const button of restoreButtons) button.disabled = false;
byId('controls').disabled = false;
byId('script-note').hidden = true;
