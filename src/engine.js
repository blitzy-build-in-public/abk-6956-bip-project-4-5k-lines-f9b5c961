/**
 * The session state machine: sole owner of the expression buffer, every per-key input rule,
 * every status transition, the derived `display`/`expressionLine` and the bounded history.
 * Pure and total: no DOM, no timer, no module state, no mutation of the given state, no throw.
 */

import { evaluate } from './calculator/evaluate.js';
import { formatNumber, formatError } from './calculator/format.js';

const MAX_EXPRESSION_LENGTH = 120;
const MAX_HISTORY = 20;
const OPERATOR_CHARACTERS = '+-*/^';
const DIGITS = '0123456789';
/** Predecessors after which a '-' is a unary sign; '%' ends a term, so a '-' after it is binary. */
const UNARY_PREDECESSORS = '(^+*/-√';
/** The display glyph for each ASCII operator. This module is the only owner of the map. */
const GLYPHS = { '*': '×', '/': '÷', '-': '−' };
/** Endings after which a digit or point would read as implicit multiplication. */
const CLOSED_VALUE_END = /[)%]$/;
/** Endings after which '(' or '√' needs an explicit '*' in front of it. */
const VALUE_END = /[0-9.)%]$/;
/** Endings a ')' may follow and a '%' may extend: a closed or finished operand. */
const OPERAND_END = /[0-9)%]$/;

/**
 * The state a freshly loaded page starts from: exactly the seven session fields, with an
 * empty expression, a display of '0' and a new empty history. Never throws.
 * @returns {object} `expression`, `display`, `expressionLine`, `status`, `errorCode`,
 *   `lastResult` and `history` - the seven fields the session state is made of.
 */
export function createInitialState() {
  return {
    expression: '', display: '0', expressionLine: '',
    status: 'input', errorCode: null, lastResult: null, history: [],
  };
}

/**
 * Applies one key and returns the next state, leaving the given state untouched. Total over
 * the key union ('0'-'9' '.' '+' '-' '*' '/' '^' '(' ')' '%' '√' '±' '=' 'AC' 'CE' '⌫'):
 * every key is accepted in every status, and any other key returns the state unchanged.
 * Never throws.
 * @param {object} state A state shaped as `createInitialState()` returns.
 * @param {string} key The key pressed.
 * @returns {object} The next state, shaped as `createInitialState()` returns.
 */
export function reduce(state, key) {
  if (typeof key === 'string' && key.length === 1 && DIGITS.includes(key)) {
    return inputDigit(state, key);
  }
  switch (key) {
    case '.': return inputPoint(state);
    case '+': case '-': case '*': case '/': case '^': return inputOperator(state, key);
    case '(': return inputOperandStart(state, '(');
    case '√': return inputOperandStart(state, '√');
    case ')': return inputCloseParenthesis(state);
    case '%': return inputPercent(state);
    case '±': return toggleSign(state);
    case '⌫': return backspace(state);
    case 'CE': return clearEntry(state);
    case 'AC': return resetKeepingHistory(state.history);
    case '=': return submit(state);
    default: return state;
  }
}

/** A digit: fresh after a result, recovery from an error, otherwise an extension of the buffer. */
function inputDigit(state, digit) {
  if (state.status === 'error') return inputDigit(resetKeepingHistory(state.history), digit);
  if (state.status === 'result') return withExpression(state, digit);
  const expression = state.expression;
  // A digit after a completed value would be implicit multiplication, which the grammar
  // rejects, so the '*' that '(' and '√' insert after a value is inserted here too.
  const grown = CLOSED_VALUE_END.test(expression) ? `${expression}*${digit}` : expression + digit;
  return withExpression(state, grown);
}

/** The decimal point: starts a literal after a result, and one literal accepts at most one. */
function inputPoint(state) {
  if (state.status === 'error') return state;
  if (state.status === 'result') return withExpression(state, '.');
  const expression = state.expression;
  const literal = trailingLiteral(expression);
  if (literal !== null && literal.text.includes('.')) return state;
  const grown = CLOSED_VALUE_END.test(expression) ? `${expression}*.` : `${expression}.`;
  return withExpression(state, grown);
}

/** A binary operator: continues from a result, replaces a pending one, else extends the buffer. */
function inputOperator(state, operator) {
  if (state.status === 'error') return state;
  if (state.status === 'result') {
    if (state.lastResult === null) return state;
    // Continuation seeds the buffer with the formatted result verbatim. An exponentially
    // formatted result therefore carries 'e' and a signed exponent, and is the deliberate
    // exception to the buffer's ASCII-only character set: evaluating it reports
    // SYNTAX_ERROR rather than the grammar gaining a production it does not have.
    return withExpression(state, formatNumber(state.lastResult) + operator);
  }
  const expression = state.expression;
  if (expression === '') return operator === '-' ? withExpression(state, '-') : state;
  const last = expression[expression.length - 1];
  if (last === '(') return operator === '-' ? withExpression(state, `${expression}-`) : state;
  if (OPERATOR_CHARACTERS.includes(last)) {
    // A pending unary sign is left alone: replacing it would strand the operator before it.
    if (isUnaryMinus(expression, expression.length - 1)) return state;
    // '-' stays a sign directly after '^', which is what makes 2^-3 a valid prefix.
    if (operator === '-' && last === '^') return withExpression(state, `${expression}-`);
    const head = expression.slice(0, -1);
    return acceptsToken(head, operator) ? withExpression(state, head + operator) : state;
  }
  return acceptsToken(expression, operator) ? withExpression(state, expression + operator) : state;
}

/** '(' or '√': fresh after a result, '*' in front of it after a value, refused where nothing may follow. */
function inputOperandStart(state, symbol) {
  if (state.status === 'error') return state;
  if (state.status === 'result') return withExpression(state, symbol);
  const expression = state.expression;
  if (!acceptsToken(expression, symbol)) return state;
  const grown = VALUE_END.test(expression) ? `${expression}*${symbol}` : expression + symbol;
  return withExpression(state, grown);
}

/** A close parenthesis: closes an open group only where its operand is complete. */
function inputCloseParenthesis(state) {
  if (state.status !== 'input') return state;
  const expression = state.expression;
  if (unmatchedOpenParentheses(expression) <= 0) return state;
  if (!OPERAND_END.test(expression)) return state;
  return withExpression(state, `${expression})`);
}

/** Percent: postfix on the value to its left, so after a result it continues from the result. */
function inputPercent(state) {
  if (state.status === 'error') return state;
  if (state.status === 'result') {
    if (state.lastResult === null) return state;
    return withExpression(state, `${formatNumber(state.lastResult)}%`);
  }
  const expression = state.expression;
  if (!OPERAND_END.test(expression)) return state;
  return withExpression(state, `${expression}%`);
}

/** Toggles the sign of the trailing literal, or negates a result in place without rewriting it. */
function toggleSign(state) {
  if (state.status === 'error') return state;
  if (state.status === 'result') {
    if (state.lastResult === null) return state;
    // The negated value becomes the source a later continuation seeds from, while
    // `expression` and `expressionLine` keep describing the expression that was evaluated.
    return assembleState(state.expression, 'result', null, -state.lastResult, state.history);
  }
  const expression = state.expression;
  const literal = trailingLiteral(expression);
  if (literal === null) return state;
  // A sign is never doubled: an existing leading '-' is removed, otherwise one is inserted.
  const toggled = literal.text.startsWith('-')
    ? expression.slice(0, literal.start) + expression.slice(literal.start + 1)
    : expression.slice(0, literal.start) + '-' + expression.slice(literal.start);
  return withExpression(state, toggled);
}

/** Backspace drops the buffer's last character; an emptied buffer still displays '0'. */
function backspace(state) {
  if (state.status !== 'input') return state;
  return withExpression(state, state.expression.slice(0, -1));
}

/** Clears the trailing literal while typing, and the session (history kept) after a result or an error. */
function clearEntry(state) {
  if (state.status !== 'input') return resetKeepingHistory(state.history);
  const literal = trailingLiteral(state.expression);
  if (literal === null) return state;
  return withExpression(state, state.expression.slice(0, literal.start));
}

/** Evaluates the buffer, recording the unrounded result with a history entry, or the error code. */
function submit(state) {
  if (state.status === 'result') return state;
  // The buffer of an error state is known invalid, so '=' recovers exactly as AC does
  // rather than evaluating it into the same error a second time.
  if (state.status === 'error') return resetKeepingHistory(state.history);
  const expression = state.expression;
  if (expression === '') return state;
  const result = evaluate(expression);
  if (!result.ok) {
    return assembleState(expression, 'error', result.error, state.lastResult, state.history);
  }
  const formatted = formatNumber(result.value);
  const history = [{ expression: toGlyphs(expression), result: formatted }, ...state.history];
  return assembleState(expression, 'result', null, result.value, history.slice(0, MAX_HISTORY));
}

/** Assembles a state from the seven fields, deriving `display` and `expressionLine` from the others. */
function assembleState(expression, status, errorCode, lastResult, history) {
  const failed = status === 'error';
  const settled = status === 'result' && lastResult !== null;
  const display = failed ? 'Error' : settled ? formatNumber(lastResult) : typedDisplay(expression);
  const expressionLine = failed ? formatError(errorCode) : toGlyphs(expression);
  return { expression, display, expressionLine, status, errorCode, lastResult, history };
}

/** The initial state with `history` carried across: what AC and the error-recovery keys produce. */
function resetKeepingHistory(history) {
  return { ...createInitialState(), history: [...history] };
}

/** Enters `expression` as the buffer of an input state, keeping the last result and the history. */
function withExpression(state, expression) {
  if (expression.length > MAX_EXPRESSION_LENGTH) return state;
  return assembleState(expression, 'input', null, state.lastResult, state.history);
}

/** The primary display while typing: the trailing numeric literal, else the last completed one, else '0'. */
function typedDisplay(expression) {
  const literal = lastLiteral(expression);
  return literal === null ? '0' : literal.text;
}

/** The numeric literal the buffer ends with, its unary sign included; null when it ends otherwise. */
function trailingLiteral(expression) {
  const literal = lastLiteral(expression);
  return literal !== null && literal.end === expression.length ? literal : null;
}

/** True when `token` may follow the buffer: a bare '√' takes a sign or operand, a digitless literal none. */
function acceptsToken(expression, token) {
  const literal = trailingLiteral(expression);
  return (literal === null || /[0-9]/.test(literal.text)) && (!expression.endsWith('√') || !'*/^'.includes(token));
}

/** The last numeric literal anywhere in the buffer, its formatted exponent and unary sign included (C1, C7), or null. */
function lastLiteral(expression) {
  const found = [...expression.matchAll(/(?:\d+\.?\d*|\.\d*)(?:[eE][+-]?\d+)?/g)].pop();
  if (found === undefined) return null;
  const end = found.index + found[0].length;
  const start = isUnaryMinus(expression, found.index - 1) ? found.index - 1 : found.index;
  return { start, end, text: expression.slice(start, end) };
}
/** True when the '-' at `index` is a unary sign rather than a subtraction. */
function isUnaryMinus(expression, index) {
  if (expression[index] !== '-') return false;
  return index === 0 || UNARY_PREDECESSORS.includes(expression[index - 1]);
}
/** How many parentheses the buffer leaves open; its own rules keep the count from going negative. */
function unmatchedOpenParentheses(expression) {
  let open = 0;
  for (const character of expression) {
    if (character === '(') open += 1;
    else if (character === ')') open -= 1;
  }
  return open;
}

/** The buffer in display glyphs; the sole owner of the ASCII-to-glyph map. */
function toGlyphs(expression) {
  return expression.replace(/[*\/-]/g, (character) => GLYPHS[character]);
}
