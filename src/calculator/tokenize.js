/**
 * The grammar's terminals and the flat token stream they become. Imports nothing; never throws.
 */

/**
 * The operator terminals the grammar admits, in the source's own characters.
 * `√` is U+221A.
 */
const TERMINALS = '+-*/^%√()';

/**
 * Tokenizes an expression into the flat terminal stream the grammar admits.
 *
 * The scan understands numeric literals (`2`, `2.`, `.5`) and the nine operator
 * terminals above. It does not balance parentheses, evaluate or apply
 * precedence - those belong to the parser - so `(2+3` and `(` both tokenize.
 * Malformed input is returned as a result; no exception escapes this function.
 *
 * @param {*} source Expression text; any string is accepted, `''` included, and a non-string is
 *   reported as SYNTAX_ERROR rather than dereferenced.
 * @returns {{ ok: true, tokens: Array<{ type: 'number', value: number }
 *   | { type: 'operator', value: string }> }
 *   | { ok: false, error: 'SYNTAX_ERROR' }}
 *   A flat token array in source order, or the single syntax-error result.
 */
export function tokenize(source) {
  if (typeof source !== 'string') return syntaxError();
  const tokens = [];
  let index = 0;

  while (index < source.length) {
    const character = source[index];

    if (isDigit(character) || character === '.') {
      const start = index;
      while (index < source.length && isDigit(source[index])) index += 1;
      if (source[index] === '.') {
        index += 1;
        while (index < source.length && isDigit(source[index])) index += 1;
      }

      const value = Number(source.slice(start, index));
      if (!Number.isFinite(value)) return syntaxError();

      // A literal ends at the first non-digit and may carry one point only, so a
      // following '.' means a second one. A following '(' or '√' is the sole
      // place the grammar's ban on implicit multiplication is enforced, which is
      // what rejects 2(3+4).
      const next = source[index];
      if (next === '.' || next === '(' || next === '√') return syntaxError();

      tokens.push({ type: 'number', value });
      continue;
    }

    // Anything outside the terminal set - a space, '=', ',', a display glyph such
    // as '×', or an exponent's 'e' - is malformed. The exponent rejection is
    // deliberate: a buffer continued from an exponentially formatted result must
    // fail here rather than gain a number production the grammar lacks.
    if (!TERMINALS.includes(character)) return syntaxError();

    tokens.push({ type: 'operator', value: character });
    index += 1;
  }

  return { ok: true, tokens };
}

function isDigit(character) {
  return character >= '0' && character <= '9';
}

function syntaxError() {
  return { ok: false, error: 'SYNTAX_ERROR' };
}
