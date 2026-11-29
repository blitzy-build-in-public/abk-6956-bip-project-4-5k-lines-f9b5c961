/**
 * The repository's only number-to-text path. Imports nothing; never throws.
 */

const EXPONENTIAL = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/;

const ERROR_MESSAGES = Object.freeze({
  DIVISION_BY_ZERO: 'Cannot divide by zero',
  UNBALANCED_PARENTHESES: 'Unclosed parenthesis',
  SYNTAX_ERROR: 'Invalid expression',
  OVERFLOW: 'Number out of range',
});

/** Drops the fractional part's trailing zeros and point, leaving integer zeros intact. */
function trimFractionalZeros(text) {
  const pointIndex = text.indexOf('.');
  if (pointIndex === -1) return text;
  const trimmed = text.slice(0, pointIndex) + text.slice(pointIndex).replace(/0+$/, '');
  return trimmed.endsWith('.') ? trimmed.slice(0, -1) : trimmed;
}

/** Writes an exponential string in plain decimal by moving its point, without a numeric round-trip. */
function expandExponential(text) {
  const match = EXPONENTIAL.exec(text);
  if (match === null) return text;
  const [, sign, integerPart, fractionPart = '', exponent] = match;
  const digits = integerPart + fractionPart;
  const pointPosition = integerPart.length + Number(exponent);
  if (pointPosition <= 0) return `${sign}0.${'0'.repeat(-pointPosition)}${digits}`;
  if (pointPosition >= digits.length) return sign + digits + '0'.repeat(pointPosition - digits.length);
  return `${sign}${digits.slice(0, pointPosition)}.${digits.slice(pointPosition)}`;
}

/** Rebuilds `toExponential` output as a trimmed mantissa, lowercase `e`, and a signed unpadded exponent. */
function formatExponential(text) {
  const [mantissa, exponent] = text.split('e');
  const value = Number(exponent);
  return `${trimFractionalZeros(mantissa)}e${value < 0 ? '-' : '+'}${Math.abs(value)}`;
}

/**
 * @param {number} value A finite double; a non-finite one is reported as OVERFLOW by `evaluate`
 *   and cannot reach this function from the page, so it degrades to its own string form here.
 * @returns {string} 12 significant digits in fixed notation inside `1e-9 <= |v| < 1e15`, with
 *   trailing zeros and a trailing point removed, and up to 9 significant digits in exponential
 *   form outside it; `0` and `-0` both display `0`. Never throws.
 */
export function formatNumber(value) {
  if (value === 0) return '0';
  if (!Number.isFinite(value)) return String(value);
  const magnitude = Math.abs(value);
  if (magnitude >= 1e-9 && magnitude < 1e15) {
    // toPrecision(12) goes exponential below decimal exponent -6 and at 12 or above; both
    // edges sit inside the fixed band (1e-9, 1.234e-7, 1e12, 9.99999999999e14), so its
    // output is expanded by string surgery: a numeric round-trip would go exponential again
    // below 1e-6 and reintroduce the defect.
    return trimFractionalZeros(expandExponential(value.toPrecision(12)));
  }
  return formatExponential(value.toExponential(8));
}

/**
 * @param {string} code One of the four codes the engine records on `state.errorCode`.
 * @returns {string} The message for the secondary line. Never throws; any other code yields
 *   the SYNTAX_ERROR message rather than a fifth message, and the page records only the four.
 */
export function formatError(code) {
  if (Object.hasOwn(ERROR_MESSAGES, code)) return ERROR_MESSAGES[code];
  return ERROR_MESSAGES.SYNTAX_ERROR;
}
