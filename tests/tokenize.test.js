import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../src/calculator/tokenize.js';

// Expected-token builders, and the one result every malformed source reduces to.
const number = (value) => ({ type: 'number', value });
const operator = (value) => ({ type: 'operator', value });
const REJECTED = { ok: false, error: 'SYNTAX_ERROR' };

const numberCases = [
  ['1', 1],
  ['12', 12],
  ['3.25', 3.25],
  ['2.', 2],
  ['.5', 0.5],
  ['0', 0],
];

test('one numeral becomes exactly one number token', () => {
  for (const [source, value] of numberCases) {
    assert.deepEqual(tokenize(source), { ok: true, tokens: [number(value)] }, source);
  }
});

const terminals = ['+', '-', '*', '/', '^', '%', '√', '(', ')'];

test('each of the nine operator terminals becomes one operator token', () => {
  for (const terminal of terminals) {
    assert.deepEqual(tokenize(terminal), { ok: true, tokens: [operator(terminal)] }, terminal);
  }
});

const sequenceCases = [
  ['1+2', [number(1), operator('+'), number(2)]],
  ['√9%', [operator('√'), number(9), operator('%')]],
  ['++', [operator('+'), operator('+')]],
];

test('a source tokenizes in order into a flat token array', () => {
  for (const [source, tokens] of sequenceCases) {
    assert.deepEqual(tokenize(source), { ok: true, tokens }, source);
  }
});

// Balance belongs to the parser, so an unclosed group tokenizes without complaint.
const balanceCases = [
  ['(', [operator('(')]],
  ['(2+3', [operator('('), number(2), operator('+'), number(3)]],
  ['(()', [operator('('), operator('('), operator(')')]],
];

test('unclosed parentheses tokenize; the parser owns balance', () => {
  for (const [source, tokens] of balanceCases) {
    assert.deepEqual(tokenize(source), { ok: true, tokens }, source);
  }
});

const rejectedCases = [
  '1.2.3', // A literal accepts one decimal point only.
  // The grammar has no implicit multiplication, so a literal may not abut '(' or '√'.
  '2(3+4)',
  '2√9',
  '2a3', // A character outside the terminal set.
  '2 3', // A space is not a terminal, so the buffer's no-space invariant is enforced here.
  '5e-10', // Decision C1: the tokenizer stays exponent-free, so an e-bearing buffer fails.
];

test('malformed source is reported as SYNTAX_ERROR, never thrown', () => {
  for (const source of rejectedCases) {
    assert.deepEqual(tokenize(source), REJECTED, source);
  }
});

const awkwardCases = ['', '√', '(()', '++', '1.2.3', '2a3', undefined, null, 42];

test('every input, awkward ones included, yields a result object', () => {
  for (const source of awkwardCases) {
    assert.equal(typeof tokenize(source).ok, 'boolean', source);
  }
});
