/**
 * The page's only DOM writer: projects a session state onto the hooks `index.html`
 * declares. It imports nothing, formats nothing, assembles no expression and does no
 * arithmetic - every string it writes is already display text - and it keeps no state
 * between calls, so the DOM it writes is a function of the state alone.
 */

/**
 * Writes a session state into the DOM beneath `root`, resolving the three data-role hooks
 * on every call so the write always targets the nodes the page currently holds.
 * Idempotent for a given state and never throws: a missing root, a missing state or a
 * missing hook leaves the affected region untouched instead of failing.
 * @param {*} root Element containing the display, expression and history hooks.
 * @param {{display: string, expressionLine: string, history: ReadonlyArray<{expression: string, result: string}>}} state
 *   Session state whose display-facing fields are already display text.
 * @returns {void} Nothing.
 */
export function render(root, state) {
  if (!root || !state || typeof root.querySelector !== 'function') return;

  const display = root.querySelector('[data-role="display"]');
  if (display) {
    // Only the persistent live region's text node and its size tier are written; a region
    // inserted already populated is often not announced, a changed text node inside one is,
    // and rewriting an identical value would announce that value again, so the text is
    // written only when it changes while the size tier is set on every call.
    if (typeof state.display === 'string' && display.textContent !== state.display) {
      display.textContent = state.display;
    }
    if (display.dataset) display.dataset.size = sizeTier(state.display);
  }

  const expression = root.querySelector('[data-role="expression"]');
  if (expression) expression.textContent = state.expressionLine;

  const history = root.querySelector('[data-role="history"]');
  if (!history) return;
  const doc = history.ownerDocument || globalThis.document;
  if (doc && typeof doc.createElement === 'function' && typeof history.replaceChildren === 'function') {
    history.replaceChildren(...historyRows(state.history, doc));
  }
}

/**
 * Derives the type tier for a displayed value: 'lg' up to 15 characters, 'md' for 16 to 24,
 * and 'sm' from 25 - the CSS file's third tier sits at the 24px floor, so those tiers are
 * the whole of the rule and nothing here measures or truncates the text.
 */
function sizeTier(text) {
  const length = typeof text === 'string' ? text.length : 0;
  if (length <= 15) return 'lg';
  return length <= 24 ? 'md' : 'sm';
}

/**
 * Builds one inert list row per history entry, in the array's order, so the newest entry
 * stays first; replacing the whole set in one call keeps a repeated render identical, and an
 * entry that does not carry both display strings is skipped instead of rendered.
 */
function historyRows(entries, doc) {
  const rows = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry.expression !== 'string' || typeof entry.result !== 'string') continue;
    const row = doc.createElement('li');
    row.textContent = entry.expression + ' = ' + entry.result;
    rows.push(row);
  }
  return rows;
}
