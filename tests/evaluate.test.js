import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../src/calculator/evaluate.js';
import { formatNumber } from '../src/calculator/format.js';

// Each row is [expression, expected double, expected display string]: the raw unrounded double and
// the text formatNumber makes of it, so a row pins both halves.
const valueCases = [
  ['2+3', 5, '5'],
  ['7-10', -3, '-3'],
  ['6*7', 42, '42'],
  ['20/4', 5, '5'],
  ['8/2*3', 12, '12'],
  ['2*3+4*5', 26, '26'],
  ['(1+2)*(3+4)', 21, '21'],
  ['2*(3+4)', 14, '14'],
  ['2+3*4', 14, '14'],
  ['(2+3)*4', 20, '20'],
  ['10-4-3', 3, '3'],
  ['100/10/2', 5, '5'],
  ['2^10', 1024, '1024'],
  ['2^3^2', 512, '512'],
  ['9^0.5', 3, '3'],
  ['-2^2', -4, '-4'],
  ['2^-3', 0.125, '0.125'],
  ['(-2)^2', 4, '4'],
  ['(-2)^3', -8, '-8'],
  ['2^-2', 0.25, '0.25'],
  ['-3^2', -9, '-9'],
  ['-2^-2', -0.25, '-0.25'],
  ['√16', 4, '4'],
  ['√(9+7)', 4, '4'],
  ['√(2^4)', 4, '4'],
  ['-√9', -3, '-3'],
  ['√9+√16', 7, '7'],
  ['√(16/4)', 2, '2'],
  ['50%', 0.5, '0.5'],
  ['(1+1)%', 0.02, '0.02'],
  ['200%', 2, '2'],
  ['50%%', 0.005, '0.005'],
  ['25%*4', 1, '1'],
  ['100%+1', 2, '2'],
  ['(1+2)%', 0.03, '0.03'],
  ['1+1%', 1.01, '1.01'],
  ['-(3+4)', -7, '-7'],
  ['+5', 5, '5'],
  ['3--2', 5, '5'],
  ['3+-2', 1, '1'],
  ['2*+3', 6, '6'],
  ['-(-5)', 5, '5'],
  ['0+0', 0, '0'],
  ['1-1', 0, '0'],
  ['0.1+0.2', 0.30000000000000004, '0.3'],
  ['1/3', 0.3333333333333333, '0.333333333333'],
  ['2/3', 0.6666666666666666, '0.666666666667'],
  ['1/8', 0.125, '0.125'],
  ['1.5*2', 3, '3'],
  ['2.5+2.5', 5, '5'],
  ['3.75*2', 7.5, '7.5'],
  ['12.5/2.5', 5, '5'],
  ['1000/8', 125, '125'],
  ['100/(2*5)', 10, '10'],
  ['2*(3+(4-1))', 12, '12'],
  ['(3+4)*(5-2)', 21, '21'],
  ['3*(2+1)^2', 27, '27'],
  ['2*2^3', 16, '16'],
  ['8/4/2', 1, '1'],
  ['5*(6-2)/4', 5, '5'],
  ['0-5', -5, '-5'],
  ['√(9+7)+2^3^2*50%-(4/8)', 259.5, '259.5'],
];

test('evaluate returns the exact double each expression denotes, and formatNumber its display text', () => {
  for (const [expression, expected, display] of valueCases) {
    const result = evaluate(expression);
    assert.equal(result.ok, true, expression);
    assert.equal(result.value, expected, expression);
    assert.equal(formatNumber(result.value), display, expression);
  }
});

// Rows by failure code, thirteen over the four: 2(3+4) is the grammar's implicit-multiplication
// ban, rejected in the tokenizer; 7%2 leaves a second operand after a postfix %, which the parser
// rejects as a leftover token; 5e-10 is decision C1, the number production carrying no exponent;
// ( is UNBALANCED because an open group at end of input outranks SYNTAX_ERROR; 0/0 is
// DIVISION_BY_ZERO because the divisor is checked first; 9^9^9 and (-8)^0.5 are OVERFLOW.
const errorCases = [
  ['2(3+4)', 'SYNTAX_ERROR'],
  ['1.2.3', 'SYNTAX_ERROR'],
  ['2+', 'SYNTAX_ERROR'],
  ['^2', 'SYNTAX_ERROR'],
  ['7%2', 'SYNTAX_ERROR'],
  ['5e-10', 'SYNTAX_ERROR'],
  ['(2+3', 'UNBALANCED_PARENTHESES'],
  ['(', 'UNBALANCED_PARENTHESES'],
  ['5/0', 'DIVISION_BY_ZERO'],
  ['0/0', 'DIVISION_BY_ZERO'],
  ['5/(2-2)', 'DIVISION_BY_ZERO'],
  ['9^9^9', 'OVERFLOW'],
  ['(-8)^0.5', 'OVERFLOW'],
];

test('a failed evaluation returns its code and never a value', () => {
  for (const [expression, code] of errorCases) {
    const result = evaluate(expression);
    assert.equal(result.ok, false, expression);
    assert.equal(result.error, code, expression);
    assert.equal(result.value, undefined, expression);
  }
});
