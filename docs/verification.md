# Verification and release guide

[← Degree Desk README](../README.md)

## Recorded results · v1.0.0

| Check | Result | What it covered |
| --- | --- | --- |
| Node.js 24.24.0 | **36 tests passed** | 25 conversion/format tests, 8 storage tests, and 3 build/HTTP tests. All six cross-scale directions, identity, physical limits, signed intervals, malformed input, numeric range, unrounded swap, and storage isolation. |
| Chromium 159.0.8154.6 | **Passed** | 12 known-answer and 10 invalid-input scenarios, keyboard path, clipboard success and fallback, save/restore/clear, blocked storage, and no-script fallback. |
| Firefox 159.0 | **Passed** | Same interaction checks except successful clipboard permission was not exercised. Clipboard fallback was tested. |
| Layout | **Passed** | Both engines at 320, 390, 768, 1024, and 1440 CSS px with no horizontal page scroll, including a long scientific result. Desktop and mobile-width captures reviewed. |
| HTML | **0 messages** | Nu HTML Checker, built `site/index.html`. |
| Accessibility sample | **0 axe violations in sampled states** | Axe 4.10.3 in reading, difference, and invalid states across both engines. Some color contrast checks required manual review; see below. |
| Static configuration | **Schema valid** | `vercel.json` checked against Vercel’s project configuration schema; `site/` contains six browser files and no docs, build tools, or tests. |

The browser interaction run observed no page exceptions or external requests from the app. See the [machine-readable browser results](browser-results.json), [desktop capture](screenshots/workbench-desktop.png), and [mobile-width capture](screenshots/workbench-mobile.png). These are local checks of the build; GitHub Actions and the Vercel production service were not run for this handoff. The responsive checks use desktop engines at varied widths, not physical phones. They do not certify assistive-technology support or WCAG conformance.

### Contrast spot checks

Axe marked `color-contrast` incomplete in the sampled states. The readout has a gradient; the dark-card text pairs below were checked against its lightest specified background (`#23385d`). Ratios are approximate values from WCAG relative luminance, not a site-wide audit.

| Pair | Ratio |
| --- | ---: |
| Muted page text `#526174` on paper `#f2f3ee` | 5.67:1 |
| White Convert label on `#1948bc` | 7.79:1 |
| Readout text `#f6faff` on `#23385d` | 11.16:1 |
| Readout labels `#b9c8df` on `#23385d` | 6.90:1 |
| Readout unit `#9cbaff` on `#23385d` | 6.06:1 |
| Mint eyebrow `#9ce3d8` on `#23385d` | 8.02:1 |
| Error text `#972d28` on `#fffefa` | 7.65:1 |
| Input/select border `#778aa0` against `#fffefa` | 3.51:1 |
| Focus outline `#2157cd` against `#f2f3ee` | 5.69:1 |

## Reproduce the checks

From the repository root on Node 24.x:

```sh
npm run verify
```

For the optional browser tests, use Python 3.10+ in a virtual environment:

```sh
python -m venv .venv
```

On macOS/Linux:

```sh
source .venv/bin/activate
python -m pip install -r test/requirements-browser.txt
python -m playwright install chromium firefox
python test/browser_check.py
```

On Windows PowerShell without activating:

```powershell
.\.venv\Scripts\python.exe -m pip install -r test/requirements-browser.txt
.\.venv\Scripts\python.exe -m playwright install chromium firefox
.\.venv\Scripts\python.exe test/browser_check.py
```

On Linux, install the Playwright system prerequisites if needed (`python -m playwright install --with-deps chromium firefox`). The harness builds the project and launches a loopback preview on a free port with the configured headers. It writes a report to the gitignored `test-results/browser/` directory, and the preview shuts down when the checks finish. Pass `--screenshots test-results/screenshots` to recapture views. For an axe run, supply your own local [axe-core](https://github.com/dequelabs/axe-core) browser script with `--axe PATH_TO_AXE_MIN_JS`; no testing script ships to the deployed site.

## Manual release checklist

1. Keyboard: follow the skip link, switch Reading/Difference with arrow keys, navigate the inputs, and press Enter to save. Confirm every focus indicator is visible and that a wrong value leaves no stale readout.
2. Math: probe `10 °C → 50.00 °F`, `10 Δ°C → 18.00 Δ°F`, `0 K → −459.67 °F`, and a reading below `0 K`. At zero places, swap `100 °F → 38 °C` back; it should return `100 °F` from the unrounded input.
3. Storage: verify no history item appears until submit. Save, reload, restore, and clear. Repeat with storage blocked. Confirm the note accurately describes what was retained.
4. Build: run `npm run verify` from a fresh checkout. Keep generated `site/` out of Git. Verify both screenshot links and the README’s deploy settings.
5. Hosting: after an authorized, permitted deployment, perform the same checks on HTTPS. Test the production and preview visibility separately while signed out. Build success does not imply that access is private.
