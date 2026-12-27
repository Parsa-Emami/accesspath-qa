# Local keyboard and accessibility checks

R07 exercises five synthetic pages in Chromium. It uses real keyboard events to check focus order, checks the state of each page, and runs axe-core before and after interaction. A clean report still requires screen-reader and manual review.

## Reproduce the checks

Use Node.js 22 or later with npm. Run the initial setup from the repository root. It needs package and browser downloads unless your local cache already has them.

```sh
cd journeys
npm ci --ignore-scripts --no-audit --no-fund --include=dev
node_modules/.bin/playwright-core install chromium --only-shell
```

To reuse an installed Chromium, skip the browser download and set `ACCESSPATH_CHROMIUM` to its trusted executable path. This executable runs with your user permissions. Prefer the matching Playwright browser when comparing results.

The following commands run locally from `journeys/` without a server, account or network connection.

```sh
node run.mjs
npm test
node run.mjs --regressions
```

The last command deliberately exits with 1. It removes an image alternative and a button name, then drops keyboard focus on the second gallery sign. These changes exist only in that browser context. The command accepts no URLs, selectors, file arguments or real user data.

## Read the JSON report

Each journey has its own fresh browser context. Schema 1 records tool versions, mode, journey IDs, the expected and observed element IDs after each key press, and per-state results. A null focus ID means there was no identified active control. The check for each named state records whether its expected view appeared. The report lists axe violations and incomplete checks separately with their rule IDs, impact, targets and criterion tags. Counts of passing rules apply to one state and must not be added up as distinct criteria.

| Exit | Status | Interpretation |
| --- | --- | --- |
| 0 | `ok` | All scripted checks matched. Axe reported no violations or incomplete checks in the sampled states. |
| 1 | `findings` | Review focus or view mismatches, violations and incomplete checks separately. An incomplete result requires investigation. |
| 2 | `invalid_input` or `run_error` | Remove unsupported arguments or check the browser path, installed versions and local fixtures. Discard the run. |

## WCAG 2.2 review

The [WCAG 2.2 recommendation](https://www.w3.org/TR/WCAG22/) gives the full criteria. The `wcag22` field contains only reviewed associations present in the installed axe rule tags. An empty array means no association has been confirmed for this report. A tag alone cannot establish conformance.

| Evidence | Criteria to review | What a person must check |
| --- | --- | --- |
| `image-alt`, `wcag111` | [1.1.1 Non-text Content](https://www.w3.org/TR/WCAG22/#non-text-content) | Check whether the alternative conveys the sign's purpose after the change. |
| `button-name` or `label`, `wcag412` | [4.1.2 Name, Role, Value](https://www.w3.org/TR/WCAG22/#name-role-value) | Verify the announced names, control roles and changes of state. |
| Keyboard trace | [2.1.1 Keyboard](https://www.w3.org/TR/WCAG22/#keyboard), [2.4.3 Focus Order](https://www.w3.org/TR/WCAG22/#focus-order) | Try both directions. Check for lost focus and keyboard traps. |
| Visual focus | [2.4.7 Focus Visible](https://www.w3.org/TR/WCAG22/#focus-visible), [2.4.11 Focus Not Obscured](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum) | At normal and enlarged zoom, check the indicator on each control and visibility under overlays. |
| Errors and updates | [3.3.1 Error Identification](https://www.w3.org/TR/WCAG22/#error-identification), [4.1.3 Status Messages](https://www.w3.org/TR/WCAG22/#status-messages) | Check whether the right message is perceived at the right time without repeated or stale announcements. |

## Manual review protocol

Open each file in `journeys/fixtures/` in a desktop browser. Start each pass with a fresh reload and no mouse. First perform a visual keyboard pass at 100% and 200% zoom. Then repeat with a screen reader, recording the actual browser, OS and assistive technology versions. Use only the synthetic values below.

| File | Steps | Listen for and verify |
| --- | --- | --- |
| `search.html` | Type `elm`, press Enter, then Tab twice and activate Clear. | One result for Elm Street, then two results. Focus returns to the empty search field. |
| `recovery.html` | Submit the empty form. Correct it with `reader@example.test` and submit again. | The error identifies the email field, focus returns there, the error clears and success is announced. |
| `preferences.html` | Expand Display options. Tab to Larger text and press Space. Return with Shift+Tab, collapse, then Tab. | Expanded and checked states are announced. The text grows and the collapsed panel is skipped. |
| `confirmation.html` | Open the dialog, explore both directions, press Escape, reopen and confirm. | The dialog has a name, focus stays inside while open, Escape preserves the prior value and closing returns to Review route. |
| `gallery.html` | Inspect the initial sign, activate Next sign and revisit the image. | The alternative changes from blue circle to red square, the count updates and focus stays on Next sign. |

Record one row per file, state and review method outside Git. Include the commit, environment, keys, expected result, observation, criterion, outcome (`pass`, `fail`, `blocked` or `not_run`) and retest reference. For failures record the shortest reproduction and the observed focus or announcement. Keep personal details, raw speech logs and screenshots out of reports. Leave untested combinations marked `not_run`. The automated report always leaves `screenReader` and `manualReview` at `not_run`.

## Local evidence

A Linux run with Node.js 24.24.0, Playwright Core 1.66.1, axe-core 4.14.1 and Chromium 158.0.8127.0 covered five journeys, 15 states and 27 focus checks. The baseline had zero mismatches, violations or incomplete checks. The negative control returned two axe violations and one focus mismatch. No screen-reader, visual or cross-browser sign-off was performed.
