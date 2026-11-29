import test from 'node:test';
import assert from 'node:assert/strict';

import { formatNumber, formatError } from '../src/calculator/format.js';

// Each row is [value expression, expected display string]. Expectations are exact text, never a
// compared double: formatNumber is the repository's only number-to-text path.
const formatCases = [
  [0, '0'],
  [-0, '0'],
  [0.1 + 0.2, '0.3'],
  [3, '3'],
  [100, '100'],
  [2.5, '2.5'],
  [259.5, '259.5'],
  [1 / 3, '0.333333333333'],
  [-(1 / 3), '-0.333333333333'],
  [2 / 3, '0.666666666667'],
  [1 / 7, '0.142857142857'],
  [Math.sqrt(2), '1.41421356237'],
  [1234567.8912345679, '1234567.89123'],
  [0.000001, '0.000001'],
  [1e-7, '0.0000001'],
  [-1e-7, '-0.0000001'],
  [1.234e-7, '0.0000001234'],
  [1e-9, '0.000000001'],
  [-1e-9, '-0.000000001'],
  [9.99999999999e14, '999999999999000'],
  [1e15, '1e+15'],
  [-1e15, '-1e+15'],
  [1e21, '1e+21'],
  [1e-10, '1e-10'],
  [5e-10, '5e-10'],
  [1.23456789e16, '1.23456789e+16'],
  [Number.MIN_VALUE, '4.94065646e-324'],
];

test('formatNumber rounds to 12 significant digits, fixed inside the band and exponential outside', () => {
  for (const [value, expected] of formatCases) {
    assert.equal(formatNumber(value), expected, `formatNumber(${value})`);
  }
});

const inBand = [1e-9, 1.234e-7, 0.000001, 9.99999999999e14, 259.5, 1 / 3];

test('formatNumber writes every in-band value without an exponent', () => {
  for (const value of inBand) assert.ok(!formatNumber(value).includes('e'), `formatNumber(${value})`);
});

test('formatNumber never leaves a trailing point or a trailing fractional zero', () => {
  for (const value of [...inBand, 1e15, -1e15, 1.23456789e16, 5e-10, Number.MIN_VALUE]) {
    const [mantissa] = formatNumber(value).split('e');
    assert.ok(!/\.\d*0$/.test(mantissa) && !mantissa.endsWith('.'), `formatNumber(${value}) = ${mantissa}`);
  }
});

const errorCases = [
  ['DIVISION_BY_ZERO', 'Cannot divide by zero'],
  ['UNBALANCED_PARENTHESES', 'Unclosed parenthesis'],
  ['SYNTAX_ERROR', 'Invalid expression'],
  ['OVERFLOW', 'Number out of range'],
];

test('formatError returns the four messages the specification fixes', () => {
  for (const [code, message] of errorCases) {
    assert.equal(formatError(code), message, code);
  }
});
