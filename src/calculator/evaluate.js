/** The grammar's precedence parser and evaluator: one function per production, each value computed
 *  as the recursion returns. Imports `./tokenize.js` only; no DOM, no timer, no module state. */

import { tokenize } from './tokenize.js';

/**
 * Evaluates an expression by recursive descent over the grammar's productions,
 * computing each value as the recursion returns: no AST, no operator stack, no second
 * pass. Parser state is local to the call, so no two evaluations interfere.
 *
 * @param {string} expression Any string, `''` included; digits, `.` and `+ - * / ^ % √ ( )`.
 * @returns {{ ok: true, value: number } | { ok: false, error: 'DIVISION_BY_ZERO'
 *   | 'UNBALANCED_PARENTHESES' | 'SYNTAX_ERROR' | 'OVERFLOW' }} The raw unrounded
 *   double, or the first failure detected; a later one never replaces it. No exception
 *   escapes this function.
 */
export function evaluate(expression) {
  const tokenized = tokenize(expression);
  if (!tokenized.ok) return tokenized;
  const tokens = tokenized.tokens;
  let pos = 0;
  let depth = 0;
  let failure = null;
  function fail(code) {
    if (failure === null) failure = code;
    return null;
  }
  function parseExpression() {
    let value = parseTerm();
    while (value !== null && isOperator(tokens[pos], '+-')) {
      const token = tokens[pos];
      pos += 1;
      const right = parseTerm();
      if (right === null) return null;
      value = isOperator(token, '-') ? value - right : value + right;
    }
    return value;
  }
  function parseTerm() {
    let value = parseUnary();
    while (value !== null && isOperator(tokens[pos], '*/')) {
      const token = tokens[pos];
      pos += 1;
      const right = parseUnary();
      if (right === null) return null;
      if (!isOperator(token, '/')) {
        value = value * right;
        continue;
      }
      // The divisor is checked before the division runs, so 0/0 is a division by
      // zero rather than the NaN the division itself would produce.
      if (right === 0) return fail('DIVISION_BY_ZERO');
      value = value / right;
    }
    return value;
  }
  function parseUnary() {
    const token = tokens[pos];
    if (!isOperator(token, '+-')) return parsePower();
    pos += 1;
    const operand = parseUnary();
    if (operand === null) return null;
    return isOperator(token, '-') ? -operand : operand;
  }
  function parsePower() {
    const base = parsePostfix();
    if (base === null) return null;
    if (!isOperator(tokens[pos], '^')) return base;
    pos += 1;
    // A whole unary on the right makes ^ right-associative (2^3^2 is 2^(3^2)) and puts a
    // sign looser than ^ on its left (-2^2 is -(2^2)) and tighter on its right (2^-3).
    const exponent = parseUnary();
    if (exponent === null) return null;
    return Math.pow(base, exponent);
  }
  function parsePostfix() {
    let value = parsePrimary();
    if (value === null) return null;
    while (isOperator(tokens[pos], '%')) {
      pos += 1;
      value = value / 100;
    }
    return value;
  }
  function parsePrimary() {
    const token = tokens[pos];
    if (token === undefined) {
      // Exhausted input is settled by the open-group depth: a group still open is an
      // unclosed parenthesis, anything else a syntax fault. A token present here is a
      // syntax fault whatever the depth, so () and (()) stay syntax.
      return fail(depth > 0 ? 'UNBALANCED_PARENTHESES' : 'SYNTAX_ERROR');
    }
    if (token.type === 'number') { pos += 1; return token.value; }
    if (isOperator(token, '√')) {
      pos += 1;
      const radicand = parseUnary();
      if (radicand === null) return null;
      return Math.sqrt(radicand);
    }
    if (!isOperator(token, '(')) return fail('SYNTAX_ERROR');
    pos += 1;
    depth += 1;
    const group = parseExpression();
    if (group === null) return null;
    if (tokens[pos] === undefined) return fail('UNBALANCED_PARENTHESES');
    if (!isOperator(tokens[pos], ')')) return fail('SYNTAX_ERROR');
    pos += 1;
    depth -= 1;
    return group;
  }
  const value = parseExpression();
  if (value === null) return { ok: false, error: failure };
  if (pos < tokens.length) return { ok: false, error: 'SYNTAX_ERROR' };
  if (!Number.isFinite(value)) return { ok: false, error: 'OVERFLOW' };
  return { ok: true, value };
}

function isOperator(token, values) {
  return token !== undefined && token.type === 'operator' && values.includes(token.value);
}
