# Calculator

A static, offline-capable calculator page: one `index.html`, one hand-written stylesheet and a graph of
native ES2022 modules. No framework, no build step, no dependency, no persistence, no request after the
page's own files load, and a history of the last 20 calculations beneath the keypad, newest first, read-only.

## Run it

From the repository root:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080/index.html`. The server is required because browsers refuse to load
ES modules from `file://`, so the page has no `file://` code path and needs none.

## Test it

```sh
npm test
```

`package.json` defines that script as `node --test`, Node's own runner and assertions, which runs every
`tests/*.test.js` file on Node.js 20 LTS or newer, with `git` on `PATH` because the guardrails test lists
the tracked files through `git ls-files --cached --others --exclude-standard`. There is no install step: the
project declares no runtime and no dev dependencies, so there is no `node_modules` and no lockfile.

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
- An operator pressed directly after another replaces it, except after a sign (`−` directly after `(` or
  `^` is one), where the press is ignored: `(` `−` `+` stays `(−`. A digit or `.` after `)` or `%` inserts
  `×`, as `(` or `√` do after a digit, `.`, `)` or `%`: `3` `(` gives `3×(`; `(2)` `7` gives `(2)×7`.
- `±` toggles the sign of the number being typed, or negates the displayed result.
- `⌫` deletes the last character, `CE` clears only the number being typed, and `AC` clears everything
  except the history; after `=` or an error `⌫` does nothing and `CE` clears the entry like `AC`.
- `=` evaluates the expression, and `=` and `AC` are visually distinct from the other keys.
- After `=`, a binary operator or `%` continues from the result, while a digit, `.`, `(` or `√` starts a
  fresh expression; `±` negates the result.

## Operator semantics

- `^` is exponentiation and groups from the right: `2^3^2` is `512`, not `64`.
- Unary minus binds looser than `^` on its left, tighter on its right: `-2^2` is `-4`, `2^-3` is `0.125`.
- `%` is postfix and divides the value to its left by 100: `50%` is `0.5` and `(1+1)%` is `0.02`.
- `√` is a prefix operator: `√(9+7)` is `4`.
- Parentheses nest, and `+` `-` `*` `/` are left-associative: `10-4-3` is `3` and `100/10/2` is `5`.
- There is no implicit multiplication, so `2(3+4)` is not a valid expression.

A worked example: `√(9+7) + 2^3^2 × 50% − (4÷8)` is `259.5`, because `4 + 512 × 0.5 − 0.5` is `259.5`.

## Number formatting

A result shows 12 significant digits in fixed notation while `1e-9 <= |v| < 1e15`, and a mantissa of up
to 9 significant digits in exponential notation outside that band. Trailing zeros are dropped, so `2.50`
shows `2.5` and `3.0` shows `3`, while `1.23456789e+16` and `5e-10` take exponential form.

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

The page stays interactive after an error, history is untouched, and `AC`, `CE`, `=` or a digit restores it.

## The browser page

`http://localhost:8080/tests/browser.html`, served by the same command, is the completion gate: it loads
the real page in a same-origin iframe, drives it with real `click` and `keydown` events, and prints
`PASS n/n` or `FAIL n/m`, naming each failing scenario with its expected and actual display text.

## Layout, accessibility and the manual pass

Keys are native buttons in keypad tab order with a visible focus ring, results are announced through a
polite live region, and text contrast meets WCAG 2.1 AA.

Criterion 14's manual pass, recorded here rather than simulated, is partial: one build, headless Chrome
158.0.8127.88 — this machine's only one, a patch below the 158.0.8127.89 target — at 1280 × 800 and
360 × 640. Nothing scrolled there in either axis (`scrollHeight` 800 and `scrollWidth` 1280 at 1280 ×
800; at 360 × 640 the document was exactly 360 × 640), no key was clipped (all 25 key rects stayed
inside the viewport at both sizes), and a 28-digit value took the 24 px tier with its last character
fully visible (computed font-size 24px, `scrollWidth` equal to `clientWidth`). `Tab` reached all 25 keys in
keypad order with a 3 px focus ring at each step; `Enter` on the focused `±` took `5` to `-5`, and `Space`
on the focused `√` inserted the square root. The page declares its own document as its icon, so no icon
file was requested, the console stayed silent, and every request was for one of its own files on the same
origin; with the network then set to Offline in DevTools, every key worked and no further request was
attempted. A dark `prefers-color-scheme` gave background `#111318` with no toggle. Criterion 14 stays
outstanding for the 158.0.8127.89 build itself, Firefox 161.0, Edge 158.0.4370.33 and Safari 27.2; no build
of any exists on this machine.
