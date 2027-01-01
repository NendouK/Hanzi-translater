# Hanzi 0.2.2 · Historical implementation handoff

> This report documents the previous Chrome-only revision. For current 0.2.3 changes and verification, read [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md). The historical READY status is not evidence that the new fallback has been tested with a real model.

**31 December 2026 · READY**

All eight mandatory gates and T01–T18 passed in the documented Windows and Chrome environment. The production preview translated in both directions, recognized the synthetic menu, placed and updated overlays, and passed the crop and preview checks. T19 is inapplicable because PNG export was omitted.

[Launch guide](README.md) · [Visual evidence and downloadable fixture](evidence/index.html)

## What changed

The workspace originally contained only `HANZI_CODEX_SPEC.md` and `image.webp`. Both files remain untouched. No Git checkout was present and Git was unavailable. No commit, push or deployment was made.

- `index.html`, `public/mark.svg`, `src/main.js` and `src/styles/` implement the responsive workspace, two independent modes, session history, settings and HUD. `src/ui/background.js` draws an original seeded sky, planet, horizon and cloud banks. Only decorative pixels receive scanlines.
- `src/core/language.js`, `translationProvider.js` and `translationQueue.js` provide script detection, Chrome model readiness and cancellation, quota splitting, sequential region work and an in-memory cache of up to 500 strings. Chrome receives `en` and `zh` for the app's `en` and `zh-Hans`. There is no remote fallback.
- `src/core/imageImport.js`, `ocrProvider.js` and `geometry.js` handle file validation, local Tesseract blocks, line and column grouping, inverse crop and scale transforms and label layout. `src/ui/` contains the text and image controllers, inspector, lightbox, icons and shared controls. A full-resolution image and an SVG share the fitted stage. Compact numbered labels link to complete text in the inspector.
- `package.json`, `package-lock.json`, `vite.config.js`, `tools/local.js`, `.gitignore` and `playwright.config.js` provide the build, local OCR assets, Windows launch workaround and test setup. `tests/` includes unit tests, browser suites, the synthetic fixture generator and the real-provider walkthrough.
- `README.md`, `HANDOFF.md` and `evidence/index.html` contain setup, test results and original PNG captures. Download **menu.png** from the gallery. No private screenshot is required.

## Environment and decisions

Windows PowerShell, Node 26.15.1, npm 11.21.3, Google Chrome 159.0.8154.113 in isolated headless profiles, Microsoft YaHei, Vite 8.4.6, Playwright 1.66.1, Tesseract.js 7.0.0 and both OCR data packages 1.0.0. Earlier checks also used Node 24.19.0. Use Node 22.12+ with npm, installed desktop Chrome 138+ with model support, localhost or HTTPS, and network access for installation and initial Chrome setup.

The application uses vanilla ES modules. Fontsource packages supply licensed Latin font subsets. Vite serves local OCR data and copies the worker, core variants, trained data and licenses into the build. English loads before Chinese with the full core and LSTM recognition to avoid parameter diagnostics observed with the slim core. Default OCR reads unmodified pixels. The two presets target sparse layouts or small type. The original source stays intact.

The workspace rejected npm writes with `ENOENT` when creating `node_modules`. The tested `local` script stages the same source and lockfile in a fresh temporary folder and mirrors development edits there. It requires no system settings changes. It creates a new run directory per invocation, which can be removed after use. This workaround is optional in a writable location.

## Commands and outcomes

Commands ran from the VS Code workspace unless a temporary working copy is specified. Long-running servers were checked by opening their URLs in Chrome. The exit results below refer to finite commands.

| Command | Observed outcome |
|---|---|
| `node -v`, `npm.cmd -v` | Exit 0. Versions shown above. |
| `npm.cmd ci --no-fund --no-audit` | Direct workspace install failed with ENOENT. The same command in the staged copy exited 0 and added 36 packages. npm warned about an optional Tesseract fundraising script, which was unnecessary. |
| `npm.cmd run local` | Fresh install and Vite dev startup succeeded at [localhost:5173](http://localhost:5173/). Checked source mirroring against the workspace. |
| `npm.cmd run local -- preview` | Fresh install, production build and preview succeeded at [localhost:4173](http://localhost:4173/). |
| `npm.cmd run local -- test` | Exit 0. 20 passed, 0 failed, 0 skipped. |
| `npm.cmd run local -- test:browser` | Exit 0. 18 passed, 0 failed, 0 skipped. Installed Chrome, real OCR and clipboard, synthetic viewer regions and controlled provider scenarios. |
| `npm.cmd run local -- test:native` | Exit 0. Fresh Chrome profile on port 5173. Real models, clipboard, both directions, five OCR regions, edited overlay, both crop paths and captures. |
| `npm.cmd run build` in the synchronized working copy | Exit 0. 45 modules transformed. Verified the production OCR worker, core, language files and license output. |
| `$env:HANZI_URL = 'http://localhost:4173'` followed by `npm.cmd run test:native` in the preview copy | Exit 0. Used a separate test profile via `HANZI_TEST_PROFILE` containing the earlier downloaded models. The complete production walkthrough passed again after the teardown fix. |

Earlier test runs exposed Windows clipboard CRLF differences, a transient narrow-layout overflow, a pressed-button crop offset and a detached-DOM teardown error in the isolated viewer harness. The comparison now normalizes line endings, the image stage is bounded during resize, the pressed style excludes image triggers and cleanup runs without rerendering. An intermediate build copied the wrong Tesseract license filename. It now uses `LICENSE.md`. A temporary port conflict was cleared before retesting. Early sandbox process restrictions required rerunning Node workers with permission. The initial Vite file watcher encountered locked files when an isolated Chrome profile was under its served directory. The launcher and default native test keep profiles separate.

No browser console or page errors occurred in the final suites. A separate sparse-mode experiment emitted Tesseract's resolution estimate through the error console and still returned the five labels. The Playwright runner also reported a terminal color setting warning. Neither warning affected results.

## Acceptance matrix

The methods distinguish **native** Chrome Translator, **real OCR** in Tesseract, **shim** for controlled browser behavior, and **fixture** for known positions or confidence values. A simulated provider never contributes evidence of translation quality.

| ID | Status | Method | Evidence and remaining action |
|---|---|---|---|
| T01 | PASS | Native, clipboard, visual | `Are you still playing?` → `你还在玩吗？`. Chinese glyphs visible, copied value matched. |
| T02 | PASS | Native, browser and unit | `你们还玩吗？` → `Are you still playing?`. Manual swap and auto detection exercised. Clipboard matched. |
| T03 | PASS | Native, shim, keyboard | Swap moved the result. Editing cancelled stale work. Ctrl/Cmd+Enter worked, simulated IME composition blocked submission. |
| T04 | PASS | Hidden API, mock, real OCR | No invented output. Desktop Chrome guidance appeared. OCR remained editable and copyable. Unit tests covered unavailable pairs and failed downloads. |
| T05 | PASS | Browser, clipboard, real decode | WebP chooser, JPEG drop, PNG picker and Ctrl+V, Paste image and ordinary text paste passed. Dimensions 1280 × 720, aspect 16:9. Separate EXIF orientation 6 test decoded 720 × 1280. |
| T06 | PASS | Real OCR, known fixture | Separate regions for LEVEL 19, 设置, 任务, 活动, 仓库. The first Chinese label was near (212, 288). |
| T07 | PASS | Native and real OCR | Outputs included Set up, Task, Activity and Warehouse. Changing region 2 to 继续 produced Continue and preserved other regions. Manual overlay editing, retranslation and reverse image direction passed. |
| T08 | PASS | Chrome viewer fixture and native captures | Original and translated triggers opened distinct full-image previews. Original had no translated backing. Tested label centers matched within one CSS pixel. |
| T09 | PASS | Automated Chrome | Opposite corners produced identical full-image bounds. No point magnifier. |
| T10 | PASS | Chrome, real OCR and native | Inline and expanded drag selections did not open or close the modal. Both scans returned only 设置. Measured overlay center (212, 288). Reverse drags also passed. |
| T11 | PASS | Browser and fixture | Independent Split previews, view switching and return retained selection, crop and edited label. No pan or sync controls. |
| T12 | PASS | Chrome and emulated touch | Whole-image fit and centering, 1920 and 390 widths, keyboard opening, focus trap and return, tap, X, Escape and backdrop passed. No zoom slider. |
| T13 | PASS | Real worker startup and delayed shim | Replaced the source while loading OCR and during a late translation. Old URLs changed, old rows and overlays stayed absent. Cancel and restart worked. |
| T14 | PASS | Real OCR and failure shim | Empty and damaged files preserved the source. Heavily blurred text offered crop and preset recovery. Only the failed region was retried. |
| T15 | PASS | Browser fixtures, real OCR and shim | OCR 28% fixture produced a review warning. Long output became a numbered callout with complete, copyable inspector text. |
| T16 | PASS | Keyboard, Chrome accessibility tree, visual | Active mode, text and image survived switching. Chrome exposed named focus from tab to preview, close, Inspect and region 2 textbox. Chinese was legible. No external screen reader audio was tested. |
| T17 | PASS | Emulated motion and viewport, visual | Reduced motion kept star pixels static. Motion resumed on demand. Night sky off persisted. Checked stacked layout and no horizontal overflow at 390 × 844. |
| T18 | PASS | Network and storage inspection, shim | Only same-origin HTTP GETs observed in the app. No app storage entries for screenshot or chat. History capped at 30, restored, copied, deleted and cleared on reload. |
| T19 | N/A | Optional feature omitted | PNG export is future work. No export button is present. |

| Gate | Status | Method | Evidence and remaining action |
|---|---|---|---|
| H01 | PASS | Filesystem and source inspection | Original references preserved. Project, lockfile, tests, documents and gallery present. No credentials or hardcoded user paths in source. |
| H02 | PASS | Fresh installs and real launch | Both documented launcher commands served the same app successfully. Use the launcher for this OneDrive path. |
| H03 | PASS | Native, real OCR, recovery tests | T01–T07 and T13–T15 passed. Chrome and Tesseract worked together in dev and production. |
| H04 | PASS | Viewer suite and native | T08–T12 passed. See the [split](evidence/index.html#split-large) and [expanded](evidence/index.html#expanded) captures. |
| H05 | PASS | Browser, keyboard and visual inspection | T16–T17 passed. Checked text and image at 1366 × 768, 1920 × 1080 and 390 × 844. Hover turned cyan, keyboard focus showed a 3px white outline, empty actions were disabled. |
| H06 | PASS | Network, storage and lifecycle tests | T04, T13, T14 and T18 passed. Cancellation, replacement, URL revocation, worker termination and non-rendering page cleanup are implemented. |
| H07 | PASS | Automated tests and production build | 20 unit and 18 browser tests passed. Native scripts exited 0. No reproducible blocking issue remains in the tested workflow. |
| H08 | PASS | Document and gallery review | Root README and handoff supplied. Chrome decoded all eight gallery PNGs and downloaded a byte-identical copy of the test fixture. |

## Coverage limits and next steps

- Chrome and Tesseract were real on Windows. The app requested the worker, one WebAssembly core, `eng.traineddata.gz` and `chi_sim.traineddata.gz` from localhost. Browser component downloads are separate from the page traffic captured by Playwright. No offline guarantee is made.
- The menu is synthetic. Chrome's literal “Set up” for 设置 and “Warehouse” for 仓库 illustrate why game-specific wording needs review. No private Battle Teams 2 screenshots were used. A small-text trial improved four 16px labels from two correct to four, while 10–12px text remained unreliable. The 2× preset also degraded a large label in a separate trial. Start with Default OCR.
- Touch, reduced motion and composition events were simulated. Screen-reader semantics were checked through Chrome's actual accessibility tree. Physical mobile hardware, a particular Windows IME, audible speech and Narrator or NVDA output were not exercised. Headless Chrome listed zh-CN voices but no en-US voice. Voice selection and stop were separately checked with a speech shim.
- No mandatory test is outstanding. For additional confidence, try a representative local screenshot, your installed voices and assistive tools. Optional pinyin, a local glossary, persistent history and PNG export were left for later.

## Reproduce the acceptance walkthrough

These are repeatable checks for your own machine. The agent's observed results are in the matrix above.

1. In VS Code PowerShell, run `npm.cmd run local` from the project root and open [localhost:5173](http://localhost:5173/) in desktop Chrome. Expect the starfield and the real model state. Allow the first translation action to finish any download.
2. Enter `Are you still playing?`, translate and copy. Swap, enter `你们还玩吗？`, then press Ctrl+Enter and copy. Expect the same meaning in each language. Wording can vary by model.
3. Download [menu.png from the gallery](evidence/index.html#menu), choose Image → Upload, and run **Read & translate** in the default Chinese → English direction. Alternatively paste a screenshot manually. Expect five regions on the fixture. Change 设置 to 继续 and choose **Retranslate** on that row. Only that label should change.
4. Choose **Split**. Click the translated image, inspect all four corners and the overlays, then close with Escape. Open the original separately and close with X. Try different click locations and the backdrop. Each variant should fit the window identically. Choose **Crop**, drag around 设置 and scan again. The drag should select without opening a preview, with the result at the same image location.
5. Import a different image during a scan. Old results should disappear. Try an invalid file, then a valid one and retry. Tab through controls, verify visible focus and switch Motion or Night sky off in Settings. Stop the terminal server with Ctrl+C when finished.
