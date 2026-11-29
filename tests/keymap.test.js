import test from 'node:test';
import assert from 'node:assert/strict';

import { keyFromKeyboardEvent } from '../src/ui/keymap.js';

// [event key, expected Key]: digits, point, eight ASCII operators, x/X, Enter/=, Backspace, Escape, Delete.
const MAPPED = [
  ...[...'0123456789', '.', '+', '-', '*', '/', '^', '%', '(', ')'].map((key) => [key, key]),
  ['x', '*'],
  ['X', '*'],
  ['Enter', '='],
  ['=', '='],
  ['Backspace', '\u232b'],
  ['Escape', 'AC'],
  ['Delete', 'CE'],
];

test('keyFromKeyboardEvent maps every shortcut in the specification to its Key', () => {
  assert.equal(MAPPED.length, 26, 'every shortcut is asserted');
  for (const [key, expected] of MAPPED) assert.equal(keyFromKeyboardEvent({ key }), expected, key);
});

// '±' and '√' stay unbound (C12): parity comes from the native button tab order plus Enter/Space.
const UNMAPPED = [' ', '±', '√', 'a', 'F5', 'Shift', 'Tab', 'ArrowLeft'];
test('keyFromKeyboardEvent returns null for every unbound key and every degenerate event', () => {
  for (const key of UNMAPPED) assert.equal(keyFromKeyboardEvent({ key }), null, key);
  for (const event of [null, undefined, {}, { key: 7 }]) assert.equal(keyFromKeyboardEvent(event), null, JSON.stringify(event));
});

// Modified keys never reach the calculator, and suppressing the default belongs to the caller (C10).
test('keyFromKeyboardEvent ignores Ctrl, Meta and Alt and never calls preventDefault', () => {
  for (const flag of ['ctrlKey', 'metaKey', 'altKey']) {
    for (const value of [true, 1, 'true', {}]) assert.equal(keyFromKeyboardEvent({ key: '7', [flag]: value }), null, flag);
  }
  let prevented = false;
  assert.equal(keyFromKeyboardEvent({ key: '7', preventDefault() { prevented = true; } }), '7');
  assert.equal(prevented, false);
});

// Enter/Space on a focused button is the browser's activation, so mapping it here would fire twice.
const GUARD = [
  [{ key: 'Enter', target: { tagName: 'BUTTON' } }, null],
  [{ key: ' ', target: { tagName: 'BUTTON' } }, null],
  [{ key: 'Enter', target: { tagName: 'BODY' } }, '='],
  [{ key: 'Enter' }, '='],
  [{ key: ' ' }, null],
];
test('keyFromKeyboardEvent defers a focused button and tolerates a missing target', () => {
  for (const [event, expected] of GUARD) assert.equal(keyFromKeyboardEvent(event), expected, event.key);
});
