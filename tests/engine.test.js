import test from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState, reduce } from '../src/engine.js';
import { formatNumber } from '../src/calculator/format.js';

// Criterion 10: ESM is strict mode, so a write to a frozen object throws. Every state handed to
// reduce is therefore deep-frozen — the history array and its entries included, since
// Object.freeze is shallow — and a TypeError escaping any case is a failed criterion 10.
const deepFreeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};

const run = (keys, start = createInitialState()) =>
  keys.reduce((state, key) => reduce(deepFreeze(state), key), deepFreeze(start));

const initial = {
  expression: '', display: '0', expressionLine: '',
  status: 'input', errorCode: null, lastResult: null, history: [],
};

test('createInitialState returns exactly the seven session fields', () => {
  assert.deepEqual(createInitialState(), initial);
});

test('the display keeps the trailing literal, else the last completed one, else 0 (C7)', () => {
  assert.equal(run([]).display, '0');
  assert.equal(run(['1', '2']).display, '12');
  assert.equal(run(['1', '2', '+']).display, '12');
  assert.equal(run(['(']).display, '0');
  const emptied = run(['1', '2', '⌫', '⌫']);
  assert.deepEqual([emptied.expression, emptied.display, emptied.status], ['', '0', 'input']);
});

test('the buffer stays ASCII while the expression line carries the display glyphs (C6)', () => {
  const state = run(['2', '*', '3', '-', '1', '/', '1']);
  assert.equal(state.expression, '2*3-1/1');
  assert.equal(state.expressionLine, '2×3−1÷1');
});

// One row per input rule: the keys pressed and the buffer they must leave behind (AAP 0.4.1).
const bufferCases = [
  [['1', '.', '2', '.', '3'], '1.23'],       // a literal takes one point; a second is ignored
  [['2', '+', '*'], '2*'],                   // an operator replaces the pending one
  [['+'], ''], [['*'], ''], [['.', '+'], '.'],  // no binary operator on an empty buffer or after a lone '.'
  [['-', '5'], '-5'],                        // '-' begins a negative literal
  [['(', '-', '5', ')'], '(-5)'],            // ... and stays unary directly after '('
  [['2', '^', '-', '3'], '2^-3'],            // ... and directly after '^'
  [['3', '('], '3*('],                       // implicit multiplication is inserted, never parsed
  [['3', '√'], '3*√'], [['√', '*'], '√'], [['.', '('], '.'],  // '*' '/' '^' take no bare '√'; a lone '.' takes nothing
  [[')'], ''],                               // there is no unmatched '(' to close
  [['(', '2', ')'], '(2)'],
  [['(', '2', '+', ')'], '(2+'],             // the operand is incomplete
  [['%'], ''], [['5', '%'], '5%'], [['5', '+', '%'], '5+'],
  [['5', '0', '%', '-', '*'], '50%*'], [['5', '0', '%', '-', '3', '±'], '50%--3'],  // '-' after '%' is binary, not a sign
  [['1', '2', '⌫'], '1'],                    // backspace drops the last character
  [['1', '2', '+', '3', '4', 'CE'], '12+'],  // CE drops the trailing literal
  [['1', '2', '+', 'CE'], '12+'],            // ... and does nothing without one
];

test('the input rules keep the buffer a valid prefix of an expression', () => {
  for (const [pressed, expected] of bufferCases) {
    assert.equal(run(pressed).expression, expected, pressed.join(' '));
  }
  assert.equal(run(['3', '(']).expressionLine, '3×(');
  assert.equal(run(Array.from({ length: 130 }, () => '9')).expression.length, 120);
  assert.deepEqual(run(['1', '2', 'AC']), initial);
});

test('± toggles the trailing literal sign and never doubles it (C2)', () => {
  assert.equal(run(['5', '±']).expression, '-5');
  assert.equal(run(['5', '±', '±']).expression, '5');
  assert.equal(run(['5', '+', '3', '±']).expression, '5+-3');
  assert.equal(run(['5', '+', '3', '±', '±']).expression, '5+3');
  assert.equal(run(['2', '^', '-', '3', '±']).expression, '2^3');
  assert.equal(run(['5', '+', '±']).expression, '5+');
});

test('= records the unrounded result and prepends a display-string history entry (C5)', () => {
  const state = run(['2', '+', '3', '=']);
  assert.equal(state.status, 'result');
  assert.equal(state.display, '5');
  assert.equal(state.lastResult, 5);
  assert.equal(state.expressionLine, '2+3');
  assert.equal(state.errorCode, null);
  assert.deepEqual(state.history, [{ expression: '2+3', result: '5' }]);
  assert.equal(state.history[0].result, formatNumber(state.lastResult));
});

test('= is a no-op on an empty buffer and while a result stands', () => {
  assert.deepEqual(run(['=']), initial);
  assert.equal(run(['2', '+', '3', '=', '=']).history.length, 1);
});

test('history keeps the newest 20 calculations, newest first (criterion 7)', () => {
  let state = createInitialState();
  for (let i = 1; i <= 22; i += 1) state = run(['AC', ...String(i), '+', '0', '='], state);
  assert.equal(state.history.length, 20);
  assert.deepEqual(state.history[0], { expression: '22+0', result: '22' });
  assert.equal(state.history[19].result, '3');
  for (const entry of state.history) assert.deepEqual(Object.keys(entry).sort(), ['expression', 'result']);
});

// One row per error: the keys pressed, the code recorded and the message on the secondary line.
const errorCases = [
  [['5', '/', '0', '='], 'DIVISION_BY_ZERO', 'Cannot divide by zero'],
  [['(', '2', '+', '3', '='], 'UNBALANCED_PARENTHESES', 'Unclosed parenthesis'],
  [['(', '(', '8', ')', '='], 'UNBALANCED_PARENTHESES', 'Unclosed parenthesis'],
  [['9', '^', '9', '^', '9', '='], 'OVERFLOW', 'Number out of range'],
  [['2', '+', '='], 'SYNTAX_ERROR', 'Invalid expression'],
];

test('every error records its code and message, adds no history and recovers on a digit', () => {
  for (const [pressed, code, message] of errorCases) {
    const state = run(pressed);
    assert.equal(state.status, 'error', code);
    assert.equal(state.errorCode, code);
    assert.equal(state.display, 'Error');
    assert.equal(state.expressionLine, message);
    assert.deepEqual(state.history, []);
    assert.equal(state.lastResult, null);
    assert.deepEqual(run(['='], state), initial);  // '=' and 'CE' recover exactly as AC does (C4)
    assert.deepEqual(run(['CE'], state), initial);
    const typed = run(['7'], state);
    assert.deepEqual([typed.status, typed.expression, typed.display, typed.errorCode], ['input', '7', '7', null]);
  }
  assert.equal(run(['(', '2', '+', '3', ')', '=']).display, '5');
  assert.equal(run(['(', '(', '8', ')', ')', '=']).display, '8');
});

test('in a result, operands start fresh, no-ops change nothing and operators continue (C13)', () => {
  const result = run(['5', '0', '=']);
  assert.deepEqual([result.display, result.history.length], ['50', 1]);
  assert.equal(run(['('], result).expression, '(');
  assert.equal(run(['√'], result).expression, '√');
  assert.equal(run(['*'], result).expression, '50*');
  assert.equal(run(['%'], result).expression, '50%');
  for (const key of [')', '⌫', '=']) assert.deepEqual(run([key], result), result, key);
  assert.equal(run(['5', '0', '=', '%', '=']).display, '0.5');
  for (const key of ['AC', 'CE']) {
    assert.deepEqual(run([key], result), { ...initial, history: result.history }, key);
  }
});

test('± on a result negates the value without rewriting the expression (C14)', () => {
  const negated = run(['5', '+', '3', '=', '±']);
  assert.deepEqual([negated.status, negated.display, negated.lastResult], ['result', '-8', -8]);
  assert.equal(negated.expression, '5+3');
  assert.equal(negated.expressionLine, '5+3');
  assert.deepEqual(negated.history, [{ expression: '5+3', result: '8' }]);
  assert.equal(run(['+', '2', '='], negated).display, '-6');
});

test('a result continued with an operator seeds the buffer verbatim, exponents included (C1)', () => {
  const tiny = run(['1', '/', '1', '0', '^', '1', '0', '=']);
  assert.equal(tiny.display, formatNumber(1e-10));
  assert.equal(tiny.display, '1e-10');
  const continued = run(['+'], tiny);
  assert.deepEqual([continued.expression, continued.display], ['1e-10+', '1e-10']); // C1's seed, kept by C7
  const rejected = run(['1', '='], continued);
  assert.deepEqual([rejected.status, rejected.errorCode, rejected.expressionLine],
    ['error', 'SYNTAX_ERROR', 'Invalid expression']);
});

// C7 on the C1 continuation buffer: the seeded exponent is part of the literal, so the display
// keeps the whole operand while the expression line carries it plus the operator. The rows are
// the completed result's keys, the continuing key, and the display and expression line it must leave.
const continuationDisplayCases = [
  [['1', '0', '^', '1', '6', '='], '+', '1e+16', '1e+16+'],
  [['1', '0', '^', '1', '6', '='], '%', '1e+16', '1e+16%'],
  [['1', '/', '1', '0', '^', '1', '0', '='], '+', '1e-10', '1e−10+'],
  [['1', '/', '1', '0', '^', '1', '0', '='], '%', '1e-10', '1e−10%'],
  [['1', '/', '3', '='], '+', '0.333333333333', '0.333333333333+'],  // fixed notation is unmoved
];

test('the display keeps a formatted exponent whole when a result is continued (C7)', () => {
  for (const [pressed, key, display, expressionLine] of continuationDisplayCases) {
    const state = run([key], run(pressed));
    assert.equal(state.display, display, `${pressed.join(' ')} ${key}`);
    assert.equal(state.expressionLine, expressionLine, `${pressed.join(' ')} ${key}`);
    assert.equal(state.status, 'input', `${pressed.join(' ')} ${key}`);
  }
  // The same seeded buffer still evaluates to SYNTAX_ERROR, which is what C1 records.
  const rejected = run(['='], run(['+'], run(['1', '0', '^', '1', '6', '='])));
  assert.equal(rejected.expression, '1e+16+');
  assert.deepEqual([rejected.status, rejected.errorCode, rejected.display, rejected.expressionLine],
    ['error', 'SYNTAX_ERROR', 'Error', 'Invalid expression']);
});

// C11: the source document's expected display for these keystrokes is a numeral no rule produces;
// under the normative grammar the string evaluates to 259.5 (4 + 512 × 0.5 − 0.5). The keystrokes
// stand and 259.5 is asserted, so no assertion here encodes the document's derived numeral.
test('the end-to-end keystroke string reaches 259.5 (criterion 13, C11)', () => {
  const state = run(['√', '(', '9', '+', '7', ')', '+', '2', '^', '3', '^', '2', '*', '5', '0',
    '%', '-', '(', '4', '/', '8', ')', '=']);
  assert.equal(state.status, 'result');
  assert.equal(state.display, '259.5');
  assert.equal(state.lastResult, 259.5);
  assert.equal(state.history[0].expression, '√(9+7)+2^3^2×50%−(4÷8)');
  assert.equal(state.history[0].result, '259.5');
});
