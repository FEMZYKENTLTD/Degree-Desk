# Degree Desk

**A temperature workbench, not just a unit switcher.** Convert absolute readings and signed differences across Celsius, Fahrenheit, and Kelvin. Inspect the applied rule, choose display precision, and save selected results for later recall. Everything runs in the browser.

**First release:** `v1.0.0` · `Node.js 24.x for build and tests` · `Zero npm dependencies` · `Static Vercel output`

[Run locally](#run-locally) · [Upload to GitHub](#upload-to-github) · [Deploy on Vercel](#deploy-on-vercel) · [Verification evidence](docs/verification.md)

![Degree Desk desktop workbench showing 36 °C converted to 96.80 °F, the Celsius reference scale, and saved conversions.](docs/screenshots/workbench-desktop.png)

> **Before publishing:** This workbench is packaged separately from the coursework. The [UoPeople Code of Academic Integrity](https://catalog.uopeople.edu/ug_term1_item/general-code-of-conduct/code-of-academic-integrity) restricts public sharing of work completed at or for the university until two calendar years after the end of your final term of study. A redesign does not establish permission to publish. Keep this local or in a private repository while you confirm what you can share. A private GitHub repository does **not** make its Vercel URL private.

## Use the workbench

| Control | Behavior |
| --- | --- |
| **Reading / Difference** | A reading is a point on a scale. A difference is a signed interval and does not use a zero-point offset. |
| **Temperature** | Accepts a decimal point, sign, and optional exponent (for example `−40`, `12.5`, `1e2`). A comma is not a decimal point in this app. |
| **From / To** | Choose any pair, including the same scale. Kelvin is labeled `K`, not `°K`. |
| **Precision** | Displays 0–6 decimal places, or 0–6 places in the mantissa for scientific notation. This does not change the stored number. |
| **Swap** | Exchanges the two scales. With valid input, it moves the unrounded result into the input so you can reverse the conversion. If the input is invalid, it keeps the original text for correction. |
| **Convert / Enter** | Live edits update the preview. Only a valid submit saves a recent entry. |
| **Copy** | Copies the displayed number and unit. If the browser denies clipboard access, the app selects the result for manual copying where possible. |
| **Recents** | Restores input, mode, scales, and precision. Keeps up to eight entries; saving the same request moves it to the top. **Clear history** clears the app’s history for the current origin when storage is available. |
| **Reference readings** | Loads nominal 0, 20, or 100 °C readings without saving them. The rail shows the reading on a −50 to 110 °C reference window; values outside this window are still convertible. |

The default preview is **36 °C → 96.80 °F**. To see why the mode matters, keep Celsius → Fahrenheit and enter `10`: **Reading** gives **50.00 °F**; **Difference** gives **18.00 Δ°F**. A negative change such as **−12.5 ΔK → −22.500 Δ°F** is valid. A reading of **−12.5 K** is not.

[View the mobile workbench in Difference mode](docs/screenshots/workbench-mobile.png).

## Run locally

1. Extract the source ZIP. Open **the extracted `Degree-Desk` folder**, the one containing `package.json` and `vercel.json`, in a terminal.
2. Install [Node.js 24.x](https://nodejs.org/en/download) if it is not already available. If you use `nvm`, run `nvm install` and `nvm use` from this folder.
3. Run:

   ```sh
   node --version
   npm run verify
   npm start
   ```

4. Visit **http://127.0.0.1:4173/**. Press `Ctrl+C` in the terminal to stop the preview. No `npm install`, environment variables, database, or API credentials are needed.

`npm start` builds `site/` and serves it over local HTTP. Do not double-click `app/index.html`: browsers may block ES modules under `file://`. The standalone classroom converter, if needed, is a different file and is not part of this repo.

| Command | Purpose |
| --- | --- |
| `npm start` | Rebuild and preview locally, with the deployment headers. |
| `npm run build` | Recreate `site/` from an explicit allowlist of browser files. |
| `npm test` | Check parsing, formulas, precision, and history using Node’s built-in runner. |
| `npm run test:site` | Check the existing `site/` output, headers, MIME type, and local routes. Build first. |
| `npm run verify` | Build and run all Node checks. This is also the CI entry point. |

## Architecture and numeric contract

```text
Form controls → parse and validate → convert → format → readout / copy / Celsius rail
                          └── valid submit only → history → browser storage when available
app/ → npm run build → site/ → static hosting
```

| Component | Responsibility |
| --- | --- |
| [`app/index.html`](app/index.html), [`app/styles.css`](app/styles.css) | Landmarks, labeled native controls, responsive layout, and no-script fallback. |
| [`app/js/scales.js`](app/js/scales.js) | Pure parse, conversion, formula, and display functions. No DOM or storage. |
| [`app/js/history.js`](app/js/history.js) | Validates stored records, deduplicates by request, caps list size, and falls back to memory. |
| [`app/js/app.js`](app/js/app.js) | Synchronizes model and DOM. Owns clipboard permission handling, focus, save, and recall. |
| [`scripts/build.mjs`](scripts/build.mjs), [`scripts/site-files.mjs`](scripts/site-files.mjs) | Byte-for-byte static build of six allowlisted assets. Not a bundler and not a server runtime. |
| [`scripts/serve.mjs`](scripts/serve.mjs) | Local HTTP preview of those assets with the configured response headers. Not deployed. |
| [`test/`](test/), [`.github/workflows/checks.yml`](.github/workflows/checks.yml) | Node, HTTP, and optional browser checks. GitHub Actions verifies `main` pushes and pull requests. |

### Calculation policy

| Route | Reading | Difference |
| --- | --- | --- |
| °C → °F | `F = C × 9/5 + 32` | `ΔF = ΔC × 9/5` |
| °F → °C | `C = (F − 32) × 5/9` | `ΔC = ΔF × 5/9` |
| °C → K | `K = C + 273.15` | `ΔK = ΔC` |
| K → °C | `C = K − 273.15` | `ΔC = ΔK` |
| °F → K | `K = (F + 459.67) × 5/9` | `ΔK = ΔF × 5/9` |
| K → °F | `F = K × 9/5 − 459.67` | `ΔF = ΔK × 9/5` |

- Same-scale conversions preserve the numeric value. Readings below **−273.15 °C / −459.67 °F / 0 K** are rejected; exact boundary inputs map to the exact configured target boundary. Signed differences have no absolute-zero check.
- The entire trimmed input is validated before conversion. Empty values, malformed notation, non-finite results, and inputs that underflow to zero are not silently accepted. An invalid input clears the previous result and disables Copy.
- Calculations use JavaScript’s binary floating-point `Number`. Expect representational limits (including near the physical boundary) and ordinary rounding. The precision setting is a **presentation** preference, not measurement accuracy or arbitrary precision. Scientific notation is displayed for a nonzero magnitude below `1e-6` or a magnitude of at least `1e9`.

### Browser data and accessibility

The only app-specific storage key is `degree-desk:v1:history`. It holds up to eight compact requests (`value`, `from`, `to`, `mode`, `precision`); results are recomputed rather than stored. History is scoped by browser profile and origin. It is not synchronized, encrypted, or an audit log. Do not save sensitive measurements on shared browsers. If the browser blocks access, new entries are held in memory; clearing the in-memory list does not guarantee that blocked storage was erased.

No measurements are sent to a server. There are no external fonts, CDN scripts, analytics, cookies set by the app, or calls to a backend. The NIST source is an ordinary external link and is not fetched by the converter. A host may still log ordinary page requests or set cookies for access protection. The static configuration limits script/style sources to the site, blocks data connections and form actions, and disables camera, microphone, and geolocation permissions. **These headers are not access control.**

The layout supports keyboard navigation, visible focus, native radio/select controls, descriptive errors, a live readout, and a text equivalent for the reference rail. When JavaScript is disabled, controls stay disabled and the formula and references remain readable. Automated checks sample key states and are not a claim of WCAG conformance.

## Upload to GitHub

Keep the repository **private** unless publication is permitted. Create an **empty** `degree-desk` repository on GitHub. Do not initialize it with a README, license, or gitignore; the package already includes its own README and gitignore. From inside the extracted `Degree-Desk` folder:

```sh
git init -b main
git add .
git status --short
git commit -m "Release Degree Desk v1.0.0"
git remote add origin YOUR_PRIVATE_REPO_HTTPS_URL
git push -u origin main
```

Replace `YOUR_PRIVATE_REPO_HTTPS_URL` with the HTTPS clone URL GitHub gives you. Verify that the staged list is only this project before committing. Do not run `git add .` in a parent coursework folder. If you already have a repository, clone it and copy the package files into its root instead of reinitializing or force-pushing. The package has no embedded `.git` history, course reports, account credentials, `.vercel` state, or generated `site/`.

Check GitHub’s **Actions → Workbench checks** after pushing. The workflow builds from source and runs the Node suite with read-only repository permissions. Browser checks are an optional release step, not a dependency of this workflow.

## Deploy on Vercel

**Do not deploy restricted work to an unprotected URL.** If you need private hosting and it is permitted, configure **All Deployments** on the empty Degree Desk project before connecting Git, or confirm that it inherits an equivalent existing team default. Verify that the option covers preview **and** production under your plan. Vercel’s **Standard Protection** excludes production domains. If you cannot confirm protection before the first deploy, use the local preview instead. See [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection).

1. When you are ready and have verified visibility, use **Add New → Project** in Vercel to import the `degree-desk` GitHub repo. If you already have a Degree Desk project, connect its Git repository instead of creating a duplicate. Grant the Vercel GitHub integration access to that repo if it is not listed.
2. Confirm these settings. The included [`vercel.json`](vercel.json) pins the build command, install skip, and output path. `.nvmrc` and `package.json` declare Node 24.

   | Setting | Value |
   | --- | --- |
   | Framework Preset | **Other** |
   | Root Directory | Repository root (leave default; `vercel.json` is here) |
   | Production Branch | `main` |
   | Node.js | `24.x` |
   | Install Command | Skip (`""` in `vercel.json`) |
   | Build Command | `npm run build` |
   | Output Directory | `site` |
   | Environment Variables | None |

3. Deploy. Review build logs for the six-file output. On the authorized deployment, verify the welcome result, Difference mode, Copy on HTTPS, and save/reload/clear. Confirm that `/README.md` is not served as a public asset. For private hosting, open both the preview and production URLs in a signed-out private window and verify that access is blocked.
4. With the Git integration connected, subsequent pushes to `main` can create production deployments. Verify repository and project settings before merging; do not remove protection until publication is permitted and intended.

**Troubleshooting:** If you see a 404 at `/`, check the root and output directory. If the page displays its JavaScript fallback on a hosted URL, check the browser network tab for missing JS modules or incorrect MIME types. A build error about Node usually means Vercel and `engines.node` don’t agree. **Do not** set a start command for Vercel: `npm start` is a local preview, not a production process.

## Verify and maintain

- Run `npm run verify` for every change. In [`docs/verification.md`](docs/verification.md), see recorded results, a two-engine browser test guide, and the release checklist.
- When adding a scale, update limits, reading formulas, and interval factors in the model; then add known-answer, boundary, identity, and round-trip tests. Update selectors and examples together. Changes to history shape should include validation and a versioned key or migration.
- When adding a browser asset, update the allowlist, rebuild, test its MIME type, and confirm that the Vercel content policy still allows only what the app needs. Keep documentation and tests out of `site/`.
- Review `git diff` and verify screenshots after changes to the UI. Review visibility and account settings separately from build success.

## Sources and distribution

- National Institute of Standards and Technology. [SI Units – Temperature](https://www.nist.gov/pml/owm/si-units-temperature). Scale units, offsets, and the Celsius/Fahrenheit table.
- National Institute of Standards and Technology. [Guide to the SI, Appendix B.9](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9#temperature). Separate rules for temperature readings and [temperature intervals](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9#temperature-interval).
- Vercel. [Project configuration](https://vercel.com/docs/project-configuration/vercel-json), [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), and [Vercel for GitHub](https://vercel.com/docs/git/vercel-for-github). Build and Git integration settings.

No public repository, production URL, or open-source license is implied by this package. Confirm rights and publication eligibility before sharing or licensing it publicly.
