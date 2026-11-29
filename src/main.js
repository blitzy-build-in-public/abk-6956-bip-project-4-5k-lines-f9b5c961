/**
 * The page's entry point and the only owner of the session object. It resolves the
 * calculator root once, carries a keypad press and a keystroke into one dispatch that runs
 * the pure reducer and renders the next state, and keeps no other state. It computes
 * nothing of its own: no arithmetic, no formatting, no expression text, no DOM text write.
 */

import { createInitialState, reduce } from './engine.js';
import { render } from './ui/render.js';
import { keyFromKeyboardEvent } from './ui/keymap.js';

/** The calculator root every DOM write is scoped to; null when the page does not hold one. */
const root = document.querySelector('[data-role="calculator"]');

/** The single session object; nothing else in the page holds state. */
let state = createInitialState();

/**
 * Applies one accepted key: the only place the session state changes, so a press issues
 * exactly one reduce call and exactly one render call.
 * @param {string} key A member of the Key union, taken verbatim from the page's hooks.
 * @returns {void} Nothing.
 */
function dispatch(key) {
  state = reduce(state, key);
  render(root, state);
}

/**
 * The delegated click listener. A press resolves to the key named by its own `[data-key]`
 * attribute and a press landing outside a key is ignored. It neither suppresses the default
 * action nor stops propagation, so a click stays an ordinary click.
 * @param {MouseEvent} event The click event bubbled to the keypad container.
 * @returns {void} Nothing.
 */
function handleClick(event) {
  const keyed = event.target instanceof Element ? event.target.closest('[data-key]') : null;
  if (!keyed) return;
  dispatch(keyed.dataset.key);
}

/**
 * The single keyboard listener. The normalizer owns the mapping and this handler acts only
 * on a mapped key, suppressing that key's default action before dispatching it. Everything
 * the normalizer declines - unmapped keys, Ctrl/Meta/Alt combinations, and Enter or Space on
 * a focused button - ends here untouched, so browser shortcuts keep working and a focused
 * key still activates once rather than twice.
 * @param {KeyboardEvent} event The keydown event.
 * @returns {void} Nothing.
 */
function handleKeyDown(event) {
  const key = keyFromKeyboardEvent(event);
  if (key === null) return;
  event.preventDefault();
  dispatch(key);
}

// The module script is deferred, so the markup is parsed and its hooks are present here;
// rendering once on load gives the display its starting text and size tier before any input.
if (root) {
  const keypad = root.querySelector('[data-role="keypad"]');
  if (keypad) keypad.addEventListener('click', handleClick);
  document.addEventListener('keydown', handleKeyDown);
  render(root, state);
}
