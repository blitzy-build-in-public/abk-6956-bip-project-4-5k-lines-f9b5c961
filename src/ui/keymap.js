/**
 * Keyboard normalization: the sole owner of the shortcut map and of the focused-button
 * guard. Pure and total - it reads the event only, performs no side effect (suppressing
 * the browser's default action belongs to the caller), touches no DOM and no session
 * state, and never throws for any input shape.
 */

/** The event keys whose own character is already a member of the Key union. */
const DIRECT_KEYS = new Set([
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.',
  '+', '-', '*', '/', '^', '%', '(', ')', '=',
]);

/**
 * Normalizes a keyboard event into a calculator key.
 * @param {{key?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean,
 *   target?: {tagName?: string} | null} | null | undefined} event
 * @returns {string | null} A member of the Key union, or null when the event maps to
 *   nothing. Never throws.
 */
export function keyFromKeyboardEvent(event) {
  if (!event || typeof event.key !== 'string') return null;
  // Browser shortcuts keep working: a modified key never reaches the calculator.
  if (Boolean(event.ctrlKey) || Boolean(event.metaKey) || Boolean(event.altKey)) return null;
  const key = event.key;
  // A focused keypad button is activated by the browser itself, so mapping Enter or Space
  // for it here would fire the same key twice.
  if ((key === 'Enter' || key === ' ') && event.target?.tagName === 'BUTTON') return null;
  if (DIRECT_KEYS.has(key)) return key;
  if (key === 'x' || key === 'X') return '*';
  if (key === 'Enter') return '=';
  if (key === 'Backspace') return '\u232b';
  if (key === 'Escape') return 'AC';
  if (key === 'Delete') return 'CE';
  // The sign-toggle and square-root keys are deliberately unbound: this map is the complete
  // shortcut list, and both keep their parity through the native button tab order plus Enter/Space.
  return null;
}
