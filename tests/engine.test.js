import test from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState, reduce } from '../src/engine.js';
import { formatNumber } from '../src/calculator/format.js';

// Criterion 10: every state handed to reduce is deep-frozen, history array and entries included.
const deepFreeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};

const run = (keys, start = createInitialState()) =>
  keys.reduce((state, key) => reduce(deepFreeze(state), key), deepFreeze(start));

const initial = deepFreeze({ expression: '', display: '0', expressionLine: '', status: 'input',
  errorCode: null, lastResult: null, history: [] });

// The whole Key union (AAP 0.4.1) and the seven fields a reduced state carries (AAP 0.6.2).
const KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '*', '/', '^',
  '(', ')', '%', '√', '±', '=', 'AC', 'CE', '⌫'];
const FIELDS = ['display', 'errorCode', 'expression', 'expressionLine', 'history', 'lastResult', 'status'];

test('createInitialState returns the seven fields and reduce is total over the Key union', () => {
  assert.deepEqual(createInitialState(), initial);
  assert.equal(KEYS.length, 25);
  const states = [run([]), run(['2', '+', '3', '=']), run(['5', '/', '0', '='])].map(deepFreeze);
  assert.deepEqual(states.map((state) => state.status), ['input', 'result', 'error']);
  for (const state of states) {
    for (const key of KEYS) assert.deepEqual(Object.keys(reduce(state, key)).sort(), FIELDS, key);
    assert.deepEqual(reduce(state, 'zz'), state);   // a key outside the union returns the state unchanged
  }
});

test('the display keeps the trailing literal, the last completed one, or 0 (C7, C6 glyphs, zero rule)', () => {
  assert.deepEqual([run([]).display, run(['1', '2']).display, run(['1', '2', '+']).display, run(['(']).display], ['0', '12', '12', '0']);
  const emptied = run(['1', '2', '⌫', '⌫']);
  assert.deepEqual([emptied.expression, emptied.display, emptied.status], ['', '0', 'input']);
  const glyphs = run(['2', '*', '3', '-', '1', '/', '1']);   // ASCII buffer, glyph expression line (C6)
  assert.deepEqual([glyphs.expression, glyphs.expressionLine], ['2*3-1/1', '2×3−1÷1']);
  // Exact zero is never displayed with a sign, even though the literal keeps the one C2 inserts.
  const zero = run(['0', '±']);
  assert.deepEqual([zero.display, zero.expression], ['0', '-0']);
  assert.deepEqual([run(['-', '0']).display, run(['5', '+', '0', '±']).display, run(['0', '±', '.', '5']).display], ['0', '0', '-0.5']);
});

// One row per input rule: the keys pressed and the buffer they must leave behind (AAP 0.4.1).
const bufferCases = [
  [['1', '.', '2', '.', '3'], '1.23'],       // a literal takes one point; a second is ignored
  [['2', '+', '*'], '2*'],                   // an operator replaces the pending one
  [['+'], ''], [['*'], ''], [['.', '+'], '.'],  // no binary operator on an empty buffer or after a lone '.'
  [['-', '5'], '-5'],                        // '-' begins a negative literal
  [['(', '-', '5', ')'], '(-5)'],            // ... and stays unary directly after '('
  [['2', '^', '-', '3'], '2^-3'],            // ... and directly after '^'
  [['3', '('], '3*('], [['3', '√'], '3*√'], [['.', '('], '.'],  // implicit '*' is inserted; a lone '.' takes nothing
  [['√', '*'], '√'], [['√', '/'], '√'], [['√', '^'], '√'],      // a bare '√' takes no binary operator
  [[')'], ''],                               // there is no unmatched '(' to close
  [['(', '2', ')'], '(2)'], [['(', '2', '+', ')'], '(2+'],      // ... and an open one needs a complete operand
  [['%'], ''], [['5', '%'], '5%'], [['5', '+', '%'], '5+'],     // '%' needs an operand to divide
  [['5', '0', '%', '-', '*'], '50%*'], [['5', '0', '%', '-', '3', '±'], '50%--3'],  // '-' after '%' is binary
  [['(', '2', ')', '3'], '(2)*3'], [['5', '0', '%', '3'], '50%*3'],   // a digit after ')' or '%' inserts '*'
  [['(', '2', ')', '.'], '(2)*.'], [['5', '0', '%', '.'], '50%*.'],   // ... and so does a point
  [['(', '1', '+', '1', ')', '('], '(1+1)*('], [['5', '0', '%', '('], '50%*('],  // ... and '(' or '√' too
  [['(', '2', ')', '√'], '(2)*√'], [['5', '0', '%', '√'], '50%*√'],
  [['(', '2', ')', '%'], '(2)%'], [['(', '5', '0', '%', ')'], '(50%)'],  // '%' extends, ')' closes
  [['(', '*'], '('], [['(', '/'], '('], [['(', '^'], '('],   // only '-' is unary directly after '('
  [['5', '±'], '-5'], [['5', '±', '±'], '5'], [['5', '+', '3', '±'], '5+-3'],  // ± toggles, never doubling (C2)
  [['5', '+', '3', '±', '±'], '5+3'], [['5', '+', '±'], '5+'], [['2', '^', '-', '3', '±'], '2^3'],
  [['1', '2', '⌫'], '1'],                    // backspace drops the last character
  [['1', '2', '+', '3', '4', 'CE'], '12+'],  // CE drops the trailing literal
  [['1', '2', '+', 'CE'], '12+'],            // ... and does nothing without one
];

test('the input rules keep the buffer a valid prefix of an expression (0.4.1)', () => {
  for (const [pressed, expected] of bufferCases) assert.equal(run(pressed).expression, expected, pressed.join(' '));
  assert.equal(run(['3', '(']).expressionLine, '3×(');
  // The cap ignores an over-long press: truncation would lose the head or keep the 121st press.
  const capped = run(['1', '2', '+', ...Array.from({ length: 118 }, () => '9')]);
  assert.deepEqual([capped.expression.length, capped.expression], [120, '12+' + '9'.repeat(117)]);
  assert.deepEqual(run(['7'], capped), capped);
  assert.deepEqual(run(['1', '2', 'AC']), initial);
});

test('= records the unrounded result with a display-string entry, and is a no-op where nothing evaluates (C5)', () => {
  const state = run(['2', '+', '3', '=']);
  assert.deepEqual([state.status, state.display, state.lastResult, state.expressionLine, state.errorCode], ['result', '5', 5, '2+3', null]);
  assert.deepEqual([state.history, state.history[0].result], [[{ expression: '2+3', result: '5' }], formatNumber(state.lastResult)]);
  assert.deepEqual([run(['=']), run(['2', '+', '3', '=', '=']).history.length], [initial, 1]);
});

test('history keeps the newest 20 calculations, newest first (criterion 7)', () => {
  let state = createInitialState();
  for (let i = 1; i <= 22; i += 1) state = run(['AC', ...String(i), '+', '0', '='], state);
  const history = state.history;
  assert.deepEqual([history.length, history[0], history[19].result], [20, { expression: '22+0', result: '22' }, '3']);
  for (const entry of history) assert.deepEqual(Object.keys(entry).sort(), ['expression', 'result']);
});

// One row per error: the keys pressed, the code recorded and the message on the secondary line.
const errorCases = [
  [['5', '/', '0', '='], 'DIVISION_BY_ZERO', 'Cannot divide by zero'],
  [['(', '2', '+', '3', '='], 'UNBALANCED_PARENTHESES', 'Unclosed parenthesis'],
  [['(', '(', '8', ')', '='], 'UNBALANCED_PARENTHESES', 'Unclosed parenthesis'],
  [['9', '^', '9', '^', '9', '='], 'OVERFLOW', 'Number out of range'],
  [['(', '-', '8', ')', '^', '0', '.', '5', '='], 'OVERFLOW', 'Number out of range'],  // the NaN route
  [['2', '+', '='], 'SYNTAX_ERROR', 'Invalid expression'],
];

test('every error records its code and message, keeps the history and recovers on a digit', () => {
  for (const [pressed, code, message] of errorCases) {
    const state = run(pressed);
    assert.deepEqual([state.status, state.errorCode, state.display, state.expressionLine, state.lastResult],
      ['error', code, 'Error', message, null], code);
    assert.deepEqual(state.history, [], code);
    for (const key of ['=', 'CE']) assert.deepEqual(run([key], state), initial, key);  // exactly as AC does (C4)
    const typed = run(['7'], state);
    assert.deepEqual([typed.status, typed.expression, typed.display, typed.errorCode], ['input', '7', '7', null]);
  }
  assert.deepEqual([run(['(', '2', '+', '3', ')', '=']).display, run(['(', '(', '8', ')', ')', '=']).display], ['5', '8']);
  // The other keys are ignored while the error stands, so no guard can let one start an input state.
  const failed = run(['5', '/', '0', '=']);
  for (const key of ['+', '-', '*', '/', '^', '%', '(', ')', '√', '±', '⌫', '.']) assert.deepEqual(run([key], failed), failed, key);
  // An error reached from a settled state keeps the history it had, and '='/CE recover with it (C4).
  const settled = run(['2', '+', '3', '=']);
  const fromResult = run(['5', '/', '0', '='], settled);
  assert.deepEqual([fromResult.history, fromResult.lastResult], [[{ expression: '2+3', result: '5' }], 5]);
  for (const key of ['=', 'CE']) assert.deepEqual(run([key], fromResult), { ...initial, history: settled.history }, key);
});

test('in a result, operands start fresh, no-ops change nothing, operators continue and ± negates (C13, C14)', () => {
  const result = run(['5', '0', '=']);
  assert.deepEqual([result.display, result.history.length], ['50', 1]);
  for (const key of ['7', '.', '(', '√']) assert.equal(run([key], result).expression, key, key);
  for (const key of ['+', '-', '*', '/', '^', '%']) assert.equal(run([key], result).expression, '50' + key, key);
  for (const key of [')', '⌫', '=']) assert.deepEqual(run([key], result), result, key);
  for (const key of ['AC', 'CE']) assert.deepEqual(run([key], result), { ...initial, history: result.history }, key);
  assert.equal(run(['%', '='], result).display, '0.5');
  const negated = run(['5', '+', '3', '=', '±']);
  assert.deepEqual([negated.status, negated.display, negated.lastResult, negated.expression, negated.expressionLine],
    ['result', '-8', -8, '5+3', '5+3']);
  assert.deepEqual(negated.history, [{ expression: '5+3', result: '8' }]);
  assert.deepEqual([run(['+', '2', '='], negated).display, run(['%'], negated).expression], ['-6', '-8%']);
});

// C1: continuing a result seeds the buffer with formatNumber's output verbatim, exponent included, and C7
// keeps that whole literal in the display; evaluating a seeded buffer reports SYNTAX_ERROR.
const continuationCases = [
  [['1', '0', '^', '1', '6', '='], '+', '1e+16', '1e+16+', '1e+16+'],
  [['1', '0', '^', '1', '6', '='], '%', '1e+16', '1e+16%', '1e+16%'],
  [['1', '/', '1', '0', '^', '1', '0', '='], '+', '1e-10', '1e−10+', '1e-10+'],
  [['1', '/', '1', '0', '^', '1', '0', '='], '%', '1e-10', '1e−10%', '1e-10%'],
  [['1', '/', '3', '='], '+', '0.333333333333', '0.333333333333+', '0.333333333333+'],  // fixed form unmoved
];

test('a continued result keeps a formatted exponent whole and its seed verbatim (C1, C7)', () => {
  for (const [pressed, key, display, line, expression] of continuationCases) {
    const state = run([key], run(pressed));
    assert.deepEqual([state.display, state.expressionLine, state.expression, state.status],
      [display, line, expression, 'input'], pressed.join(' ') + ' ' + key);
  }
  const tiny = run(['1', '/', '1', '0', '^', '1', '0', '=']);
  const tinyRejected = run(['1', '='], run(['+'], tiny));
  assert.deepEqual([tiny.display, formatNumber(1e-10), tinyRejected.status, tinyRejected.errorCode, tinyRejected.expressionLine],
    ['1e-10', '1e-10', 'error', 'SYNTAX_ERROR', 'Invalid expression']);
  const rejected = run(['='], run(['+'], run(['1', '0', '^', '1', '6', '='])));
  assert.deepEqual([rejected.expression, rejected.history], ['1e+16+', [{ expression: '10^16', result: '1e+16' }]]);
  assert.deepEqual([rejected.status, rejected.errorCode, rejected.display, rejected.expressionLine],
    ['error', 'SYNTAX_ERROR', 'Error', 'Invalid expression']);
});

// C11: the grammar makes this keystroke string 259.5 (4 + 512 × 0.5 − 0.5), so that is asserted.
test('the end-to-end keystroke string reaches 259.5 (criterion 13, C11)', () => {
  const state = run(['√', '(', '9', '+', '7', ')', '+', '2', '^', '3', '^', '2', '*', '5', '0',
    '%', '-', '(', '4', '/', '8', ')', '=']);
  assert.deepEqual([state.status, state.display, state.lastResult], ['result', '259.5', 259.5]);
  assert.deepEqual(state.history[0], { expression: '√(9+7)+2^3^2×50%−(4÷8)', result: '259.5' });
});
