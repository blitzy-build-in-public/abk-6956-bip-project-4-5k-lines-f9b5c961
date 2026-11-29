# Calculator

A static, offline-capable calculator page: one `index.html`, one hand-written stylesheet and a graph of
native ES2022 modules. No framework, no build step, no dependency, no persistence, no request after the
page's own files load, and a history held in memory for the current page load only.

## Run it

From the repository root:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080/index.html`.

The server is required because browsers refuse to load ES modules from `file://`, so the page has no
`file://` code path and needs none.

## Test it

```sh
npm test
```

`package.json` defines that script as `node --test`, which runs every `tests/*.test.js` file on Node.js
20 LTS or newer. There is no install step: the project declares no runtime and no dev dependencies, so
there is no `node_modules` and no lockfile, and the suite uses only `node:test` and `node:assert/strict`.

## The keypad

Five rows of five buttons, top to bottom and left to right:

| Row | Keys |
| --- | --- |
| 1 | `AC` `CE` `⌫` `(` `÷` |
| 2 | `)` `√` `^` `%` `×` |
| 3 | `7` `8` `9` `±` `−` |
| 4 | `4` `5` `6` `.` `+` |
| 5 | `1` `2` `3` `0` `=` |

- Digits and `.` build a number, and one number takes at most one decimal point.
- `+` `−` `×` `÷` `^` are the arithmetic operators; pressing one directly after another replaces it,
  and `−` directly after `(` or `^` is read as a sign.
- `(` and `)` group an expression. `(` inserts `×` in front of itself after a value, so `3` then `(`
  gives `3×(`.
- `√` takes the square root of what follows it, and `%` divides the value to its left by 100.
- `±` toggles the sign of the number being typed, and negates the displayed result.
- `⌫` deletes the last character, `CE` clears only the number being typed, and `AC` clears
  everything except the history. After `=` or an error, `⌫` does nothing and `CE` clears the entry
  like `AC`, keeping the history.
- `=` evaluates the expression. `=` and `AC` are visually distinct from the other keys.
- After `=`, a binary operator or `%` continues from the result, while a digit, `(` or `√` starts a fresh
  expression; `±` negates the result.

## Operator semantics

- `^` is exponentiation and groups from the right: `2^3^2` is `512`, not `64`.
- Unary minus binds looser than `^` on its left and tighter than it on its right: `-2^2` is `-4`, while
  `2^-3` is `0.125`.
- `%` is postfix and divides the value to its left by 100: `50%` is `0.5` and `(1+1)%` is `0.02`. It is
  not retail percent.
- `√` is a prefix operator: `√(9+7)` is `4`.
- Parentheses nest, `+` and `-` are left-associative with each other, and so are `*` and `/`: `10-4-3`
  is `3` and `100/10/2` is `5`.
- There is no implicit multiplication, so `2(3+4)` is not a valid expression; the keypad inserts `×` for
  you when you press `(` or `√` after a value.
- A result shows 12 significant digits: fixed notation while `1e-9 <= |v| < 1e15`, exponential outside
  it. Trailing zeros are dropped, so `2.50` shows `2.5` and `3.0` shows `3`, while `1.23456789e+16` and
  `5e-10` show in exponential form.

A worked example: `√(9+7) + 2^3^2 × 50% − (4/8)` is `259.5`, because `4 + 512 × 0.5 − 0.5` is `259.5`.

## Keyboard map

| Key | Action |
| --- | --- |
| `0`–`9`, `.` | the digit or the decimal point |
| `+` `-` `*` `/` `^` `%` `(` `)` | the matching operator |
| `x` or `X` | `×` |
| `Enter` or `=` | `=` |
| `Backspace` | `⌫` |
| `Escape` | `AC` |
| `Delete` | `CE` |

Keys pressed with `Ctrl`, `Meta` or `Alt` are ignored, so browser shortcuts keep working. `±` and `√`
have no shortcut by design: press `Tab` to focus them, then `Enter` or `Space` to activate them.

## Errors

The display reads `Error` and the line above the keypad names the cause:

| Condition | Message |
| --- | --- |
| a division whose divisor is zero, `0/0` included | `Cannot divide by zero` |
| an unmatched `(` at `=` | `Unclosed parenthesis` |
| an expression the grammar cannot parse | `Invalid expression` |
| a result that is not a finite number | `Number out of range` |

The page stays interactive after an error, nothing is added to the history, and `AC`, `CE`, `=` or any
digit returns it to a usable state.

## History

The 20 most recent completed calculations, newest first, listed beneath the keypad. It is held in memory
for the current page load only and is read-only: an entry cannot be edited or reused with a click.

## The browser page

`http://localhost:8080/tests/browser.html`, served by the same command, is the completion gate. It loads
the real page in a same-origin iframe, drives it with real `click` and `keydown` events, and prints
`PASS n/n` or `FAIL n/m`, naming each failing scenario together with its expected and actual display
text.

## Layout and accessibility

The page is one screen, with no page scroll at 1280 × 800 and usable down to 360 px wide, where a long
value shrinks to a 24 px floor and keeps its last typed character visible. Every key is a native button
in keypad tab order with a visible focus ring, and results are announced through a polite live region.
Text contrast meets WCAG 2.1 AA, and the dark palette follows the OS colour scheme with no toggle.

### Verified manually

Criterion 14 of the acceptance baseline is a manual pass, recorded here rather than simulated. With
the network disabled in DevTools once the page's own files have loaded, at 1280 × 800 and at
360 × 640, in Chrome 158.0.8127.88 and Firefox 159.0 — Blink, which Edge 158.0.4370.33 shares, and
Gecko — the page neither scrolled nor clipped a key, a 28-digit value took the 24 px tier with its
last character still fully visible, `Tab` reached all 25 keys in keypad order with the focus ring
visible at every step and `Enter` and `Space` activated the focused `±` and `√`, the console logged
no error from the page's own code, nothing was requested after the page's own files, and the dark
palette rendered from the OS colour scheme alone with no toggle. Safari's WebKit is the one engine
family the machine that ran the pass does not provide; the page uses nothing outside the four
browsers' shared Baseline, so repeating this pass on macOS is the one check outstanding.
