# HANZI / 译 — Product specification and Codex implementation prompt

**Version:** 0.2.3 (cross-browser translation addendum; existing viewer unchanged) | **Project type:** Desktop-first browser application | **Primary languages:** English ↔ Simplified Chinese (简体中文)

> You are the implementation agent in my VS Code workspace. Treat this Markdown file as the source of truth for the product, visual direction, scope, implementation and acceptance tests. Build a working application, not a static UI demonstration. Read the entire document and inspect the existing repository before modifying files.

## 1. Product intent

I play Battle Teams 2 on its mainland Chinese service because it is active and I have Chinese friends I have known since 2023. I want to understand Chinese in-game menus, equipment descriptions, event pages, settings, error messages and conversations, and to write understandable replies to my friends. The game is the motivation, not the limit of the product: Hanzi should also work for general everyday English and Chinese.

Build a fast, personal, uncluttered translation workstation with two equally important modes:

- **TEXT:** translate typed or pasted English and Simplified Chinese in both directions.
- **IMAGE:** import a screenshot, recognize its text, translate it, and inspect the translated screenshot in a larger, full-image preview by left-clicking it. This is the defining feature of Hanzi. The user must be able to enlarge the entire screenshot without zooming the entire website.

This is a standalone website. It must not read game memory, inject into the game, automate gameplay, access an account, or require modifications to Battle Teams 2. Screenshot input is intentionally manual (paste, file upload or drag and drop). Do not build a live game overlay in this release.

The feeling should be a quiet retro-futuristic communications terminal under a midnight sky, not a conventional corporate translation website and not an arcade game. Prioritize fast reading, reliable translation, accessibility and a focused workspace.

## 2. Repository and execution instructions

An earlier Hanzi v0.1 prototype may already exist in the workspace with `index.html`, `style.css`, `app.js`, and `README.md`. It uses vanilla JavaScript, the Chrome Translator API, direction detection, speech, copy, swap and in-memory translation history. Preserve working functionality; inspect actual code before deciding what to refactor. Do not overwrite unrelated user work. If the repository is empty, scaffold the project from scratch.

Use a lightweight, modular frontend. Preferred stack for this iteration: vanilla JavaScript with ES modules, CSS and HTML, with Vite for development/build and npm for dependencies. Use TypeScript or an existing framework only if the workspace already uses it and there is a good reason to preserve it. Do not add React or a large component library merely to build two screens. No accounts, database or paid service are necessary. The optional local LibreTranslate bridge is only for browsers without native translation.

Before implementation, report a brief plan and identify which existing files will change. Then implement the phases in section 13. Install necessary dependencies, use current compatible versions and commit a lockfile if the repository uses npm. Do not fabricate installed APIs, model capabilities, test output or translation quality. Prefer current official API docs linked at the end of this file; confirm the actual dependency API rather than copying obsolete examples.

Use the attached visual reference, `reference.png` / `image.webp` (or its actual name/path). Inspect it if it is available in the repository or IDE attachment. If it is not available, follow section 3; do not halt implementation or invent an asset path. The image is a **design reference**, not a background file to reuse as-is: it contains an unrelated quiz interface, a launchpad and a rocket that should not appear in Hanzi.

Keep the code readable for a beginner who is learning through vibe coding. Comment the non-obvious OCR and coordinate-transform logic. Explain setup and any required first-run model downloads in the README. Do not silently deploy the project, create accounts, use paid services or hardcode credentials.

## 3. Art direction — midnight pixel communications HUD

### 3.1 Reference analysis

The reference shows a deep near-black navy sky at the top, shifting into saturated midnight blue, cobalt and a luminous cyan atmospheric horizon. There are small square stars, occasional cross-shaped stars, a pink-purple ringed planet, violet and rose cloud layers, a dark silhouetted ground line and subtle horizontal scanlines. The foreground controls have rectangular shapes, layered thin steel-blue borders, nearly black offset shadows, pale lettering, cyan informational accents and small pink highlights. The typography has a compact, rasterized terminal character. These are the design cues to translate into the website.

Do **not** copy the reference's quiz, game timer, score, altitude scale, question box, spaceship, ground infrastructure or menu positions literally. Create a distinct translator interface using its visual language. Avoid an overly literal military cockpit, flashy neon everywhere, or gamification that slows down translations.

### 3.2 Design tokens

Treat these as initial approximations of the reference rather than exact sampled colors. Define CSS custom properties centrally and tune only for legibility.

| Token | Suggested value | Usage |
|---|---|---|
| `--sky-top` | `#070D19` | Near-black midnight sky |
| `--sky-mid` | `#101F46` | Main night-sky layer |
| `--sky-deep-blue` | `#15336B` | Atmospheric blue |
| `--horizon` | `#43D9F0` | Distant cyan atmospheric glow |
| `--cloud-violet` | `#55548A` | Distant pixel cloud silhouettes |
| `--cloud-rose` | `#D17CA8` | Select cloud highlights |
| `--panel` | `#111C30` | Main readable panel |
| `--panel-inset` | `#0B1425` | Input and image-viewer wells |
| `--border` | `#4A6080` | Outer HUD frame |
| `--border-inner` | `#263752` | Inner bevel |
| `--border-highlight` | `#8AA4BF` | Top and left edge accents |
| `--shadow` | `#040811` | Hard offset shadow |
| `--text` | `#E9F0FA` | Primary readable text |
| `--muted` | `#A3B5CF` | Secondary labels |
| `--cyan` | `#67DCF3` | Primary actions, active state, focus |
| `--pink` | `#F477A5` | Selected accents / secondary signals |
| `--success` | `#8FE0BB` | Success status |
| `--warning` | `#F5C47B` | Warning status |
| `--error` | `#FF8C9B` | Failure status |

Use navy as the dominant tone, cyan for action and navigation, pale text for reading, and pink only for occasional secondary emphasis. Avoid pure-black page backgrounds, oversized gradients inside buttons, rainbow effects, generic white cards, pill-shaped controls and excessive rounded corners. Use roughly 0–2px corner radii on HUD controls; restrained 0–4px radii elsewhere.

### 3.3 Dynamic background (required)

Create an original full-viewport pixel-style night sky behind the app. It should remain beautiful even before any translation is made.

- Layer 1: a static dark-to-deep-blue gradient with a broad atmospheric arc near the lower part of the viewport, fading gently into cyan and violet. Position the brightest region behind empty space rather than behind text.
- Layer 2: small, crisp square stars at different apparent depths; a few larger cross-shaped glints; subtle, slow twinkling and drift. Use a seeded distribution so stars do not randomly jump every render.
- Layer 3: one small distant ringed planet in muted lavender/pink, near a side edge, optionally hidden at small widths or behind dense content. It must never overlap important controls.
- Layer 4: optional restrained, blocky cloud silhouettes along the bottom edges. Do not introduce a detailed ground scene or rocket. Background density should leave the center quiet.
- Layer 5: very faint horizontal scanlines over the background only (not the translation text or uploaded screenshots). Avoid flicker and heavy CRT distortion.

Prefer a CSS gradient plus a single lightweight Canvas 2D starfield or a similarly efficient implementation. No WebGL, particle library or video background is needed. If using a low-resolution canvas for pixel art, scale it crisply with nearest-neighbor rendering where appropriate, but never pixelate user screenshots or readable text by default. Keep the visual layer fixed, noninteractive (`pointer-events: none`), behind content, and hidden from assistive technology. Resize it correctly and avoid layout shifts.

Animation should be ambient, not a distraction: approximately 15–50-second subtle star/planet drift cycles and very slow glow changes. No constant dramatic movement, screen shake, mouse trails, or rapid flashes. Use requestAnimationFrame responsibly if needed; pause on hidden tabs and respect `prefers-reduced-motion`. Add a working Motion on/off setting, and make the reduced-motion version attractive and static. Do not let animations block OCR or cause jank when opening or closing the expanded image preview. Keep panels opaque enough for comfortable reading.

### 3.4 HUD controls and typography

Design a reusable retro HUD button system for *all* actionable controls (tabs, copy, upload, image preview close, settings, history, swap, OCR region controls). Each control should resemble a small, well-machined rectangular terminal module:

- Dark navy fill, 1px outer steel-blue frame, 1px inner inset line, subtle top/left highlight and a 2–3px hard bottom/right shadow. No soft neumorphism.
- Hover: brighter border and modest cyan edge tint; do not shift layout.
- Active/pressed: shadow compresses and inner fill darkens; selected tabs get a cyan line or small cyan square indicator. Disabled controls visibly dim but remain legible; include an explanation where necessary.
- Focus-visible: an obvious high-contrast outline separate from the decorative border. Provide a real keyboard-accessible button, not a click-only div.
- Primary actions: cyan-accented outline or controlled cyan fill with dark text. Use pink sparingly, not on every button.
- Icons: a consistent set of small, simple, pixel-like or geometric glyphs. Use inline SVG or original CSS shapes. Provide accessible names and tooltips for icon-only controls; prefer icon + text on core actions. Avoid emoji icons as the main HUD style.

Use a readable pixel/terminal font for the wordmark, short uppercase HUD labels, numbers and compact status indicators. A font such as Pixelify Sans or a locally bundled licensed equivalent can be considered. Do not use a pixel font for long translated paragraphs or Chinese characters. Use a crisp normal sans or monospace for English reading, and a high-quality Chinese font stack such as `Noto Sans SC`, `Microsoft YaHei`, `PingFang SC`, `sans-serif`. Ensure the Chinese glyphs actually render; avoid tofu squares and fake Chinese letterforms. Bundle fonts only when appropriately licensed and justified by size; document any external font dependency. Use CSS letter spacing for short English HUD labels only, never on Chinese prose.

Suggested sizes: primary content 17–19px desktop, Chinese 18–21px, HUD labels 11–13px, toolbar labels 13–14px, status 12–13px. Keep line-height about 1.5–1.65 for translated content. Make the wordmark compact, not a giant marketing headline.

## 4. Layout and navigation

Build a single-page workspace, not a landing page with several marketing sections. The translation area should be the first visible interactive element. Persistent header: small logo `译` + `HANZI`, restrained sublabel `EN / 简体中文`, compact buttons for history and settings on the right. Use a thin HUD status strip if helpful. Keep the overall UI in English, with Chinese language labels and Chinese content rendered correctly.

Directly below the header, provide two obvious mode tabs: `[ TEXT ] [ IMAGE ]`. Show the active tab clearly and preserve each mode's state when switching. Add a language direction strip: `[ English / EN ] [ ⇄ ] [ 简体中文 / ZH ]` with `Auto detect` toggle and manual override. For Image, default to Chinese → English; for Text, restore the user's last selected direction or use the existing default. Image defaults must not unexpectedly override an explicit preference. There must never be a third target language or a Traditional Chinese target selector.

At desktop widths (~1280–1920px), keep the main content centered with about 24–48px side margins and a reasonable max-width (e.g. 1440px for image mode, 1200px for text). Use 8/12/16/24px spacing increments. Main panels should appear as parts of the same HUD. Avoid large blank gaps above the workspace. On smaller screens use a stacked layout, compact header and horizontally wrapping toolbar. No horizontal page overflow at 390px. Keep the image viewer usable in a small viewport, not a tiny thumbnail.

Example information architecture (not an exact pixel-position requirement):

```text
┌─ 译 HANZI  //  EN / 简体中文 ─────────────────── [History] [Settings] ┐
│ [ TEXT ]  [ IMAGE ]                            ENGINE: Ready      │
│ [ 简体中文 · ZH ]          [ ⇄ ]          [ English · EN ]         │
│ [Paste image] [Upload] [Crop] [Read & translate]   [Auto detect]    │
│ [Original | Translated | Split]    Click an image to enlarge      │
│ ┌─────────────────────────────┬─────────────────────────────────┐ │
│ │ ORIGINAL SCREENSHOT         │ TRANSLATED SCREENSHOT            │ │
│ │ Chinese text in context     │ English overlays in same context │ │
│ │                             │                                 │ │
│ └─────────────────────────────┴─────────────────────────────────┘ │
│ [Extracted text / editable]  [Translations / copy]  [OCR review]   │
│ STATUS: Ready                     Image: 1920 × 1080              │
└────────────────────────────────────────────────────────────────────┘
```

The illustrated status and dimensions are examples, not static data. Every indicator must reflect actual state. The reference background should remain visible around the workspace; the screenshot itself must stay visually clean and free of any background effect.

## 5. Text translation — working requirements

- Input panel and output panel side by side with clear language labels. Provide character count, multi-line input, clear, swap, copy original, copy translation and speak buttons when voices exist. Text output must be selectable. Preserve line breaks and punctuation where possible. Render user content as plain text, never raw HTML.
- Use English and Simplified Chinese only. Manual direction is always available. Auto detection can use the existing Han/Latin heuristic initially; label it as a heuristic where appropriate. Optionally use the native detector with confidence checks, but fall back to manual selection for ambiguous, very short, numeric or mixed-language text. Do not pretend to identify Traditional vs Simplified reliably from a single Han character. Do not translate numbers or usernames unnecessarily.
- Translate with a primary button and `Ctrl+Enter` / `Cmd+Enter`. Respect IME composition (do not translate or trigger shortcuts while composing Chinese text). Keep live translation off by default to avoid wasted work; optional debounce mode can be added later. Editing after a translation invalidates or marks the old output stale.
- Swap direction and, when there is a completed translation, move the translated output into the input. Avoid silent truncation. For very long input show a real limit or split into natural paragraphs/sentences based on provider limits, not arbitrary misleading errors.
- Keep existing speech support if available, with `en-US` or `zh-CN` voice selection, clear stop control, and graceful failure when the requested voice is unavailable. Speech voice privacy is browser-dependent; do not claim all voices are local.
- Provide optional pinyin underneath Chinese output, preferably using a maintained local library (such as `pinyin-pro` if appropriate). Keep the Chinese translation as the primary output, not replaced by pinyin. Handle heteronyms honestly; this is a reading aid, not definitive pronunciation. Pinyin is a secondary feature; do not delay core screenshot functionality for it.
- Optional local history drawer: up to 30 recent text translations, copy/restore/delete and clear all. Session-only history by default; opt-in persistent history with a clear privacy notice. Do not save image screenshots or extracted chat text by default.

## 6. Image workflow — core feature

The priority is translating real screenshots containing small Chinese characters and dense game menus. Implement the complete path, not just a file uploader or extracted text list.

### 6.1 Import and prepare

Accept PNG, JPEG and WebP files using drag and drop, file picker and clipboard paste (`Ctrl+V` when the image workspace is active). Clipboard image paste must use real event data; optionally offer a clipboard-read button when permitted, with a paste shortcut fallback. Do not intercept ordinary text paste or paste inside an editable field. Handle unsupported types, empty/corrupt files and clipboard permission failures clearly. Start with one image at a time; replacing it must cancel or invalidate old results.

Preserve original image dimensions and pixels, and show filename/size/dimensions. Apply a documented practical resource cap (for example 20 MB and 25 megapixels, configurable if needed). Reject unreasonable images gracefully or explicitly offer a reduced-size working copy; do not silently reduce resolution because small Chinese characters depend on it. Release obsolete object URLs, canvases and buffers. Correctly handle image orientation.

Provide a real selection/crop mode to OCR a region (menu, popup, chat section). The selected rectangle must align with the original image, in both normal and expanded views; converting pointer coordinates to image coordinates is essential. Allow full-image OCR, selected-region OCR and reset selection. Cropping should not destroy the original screenshot. Include manual rotate or contrast/preprocessing only if properly implemented; never permanently alter source pixels.

### 6.2 OCR pipeline

Use a local browser OCR provider such as Tesseract.js with the Simplified Chinese model `chi_sim` and English `eng`. Verify the installed version's worker initialization syntax and coordinate output options; explicitly enable granular `blocks`/TSV or another supported bounding-box output instead of assuming it is enabled. Reuse an initialized worker when practical. Keep OCR in its worker; show first-run model loading separately from recognition and allow cancellation or logical invalidation of pending work.

Process a working copy of the input, optionally with region cropping, 2× upscaling for tiny text, grayscale, contrast or thresholding presets. The default should be the unaltered working image, because aggressive thresholding can erase colored game text. Add a retry preset for small text or sparse menus (verify page segmentation options supported by the installed version). Upscaling may help but cannot reconstruct unreadable original pixels. Keep bounding boxes in original image coordinates by applying the inverse preprocessing scale and crop offset. Avoid cropping off the last row/column and clamp boxes to image bounds.

Normalize OCR output into stable text regions with IDs, original text, bounding box, confidence if supplied, translated text, state and optional user correction. Group words/characters into appropriate lines or menu-item regions. Do not indiscriminately concatenate all text across different columns or unrelated buttons. Preserve layout and order; use geometric grouping and OCR metadata. Confidence should be displayed as an OCR indicator, not translation accuracy. Low-confidence results must be reviewable and never silently replaced with hallucinated Chinese.

Show a progress pipeline: `Loading OCR model → Recognizing → Reviewing / Translating → Ready`. If recognition yields nothing, preserve the original and provide actionable suggestions: crop to a region, use a clearer screenshot, or try the small-text preset. Offer an editable recognized-text panel and an individual region retry or retranslate action. The user must be able to correct OCR output before retranslation; corrections must update the overlay.

### 6.3 Translate recognized regions

Translate text from each region through the same provider abstraction as text mode. Use the user-selected direction; automatic mode may resolve direction from the dominant script and flag ambiguity. Keep region association stable when tasks complete out of order. Avoid joining unrelated menu items into a single string without a robust mapping back to original boxes. Preserve numbers, weapon IDs and player names where possible, and let the user override or correct problematic text. Use a bounded queue (sequential by default for the native translator), cache repeated region strings for the current session, and show completed/total counts as regions resolve. An individual failure must not discard successful OCR or translations; allow retry of failed regions only.

No mocked translations in normal operation. If the translation service is not ready or unavailable, OCR and the editable extracted-text panel should still work. The app must explicitly say why translation cannot proceed, and allow copying the recognized text for use elsewhere.

### 6.4 Translated image rendering

Show the original screenshot with visually distinct translated text overlays, positioned by OCR geometry. Provide three view modes:

1. **Original:** untouched screenshot, with optional OCR bounding box toggle.
2. **Translated:** same screenshot with translated text overlays placed near or over recognized regions.
3. **Split:** original and translated viewers alongside each other on desktop, stacked or switchable on mobile, with either screenshot independently clickable to open its expanded preview.

Do not stretch or distort the source image. Keep the same aspect ratio and original coordinate space in every view. Use SVG or absolutely positioned HTML layers inside the same transformed image wrapper (canvas is also acceptable with an accessible text region list). The translation overlay and source image must scale together in both the inline and expanded views. Provide an opacity toggle/slider for the dark overlay backgrounds, not for the underlying screenshot. Favor small, legible dark navy backing rectangles, pale text, and a subtle selected outline; no artificial inpainting or claim of perfectly replacing original pixels. Provide an explicit `Show original` toggle or equivalent.

English may be much longer than Chinese. Use wrapping, a minimum legible font size and a compact region callout when text cannot fit without obscuring adjacent information. Never hide overflow without a way to read the full text. Select a region to show its complete Chinese and English side by side in the inspector, with individual copy and edit/retranslate actions. Clicking a region in the list should highlight its image location when practical, without triggering a local zoom. Selected region outlines should not destroy the translated text contrast. Avoid overlapping callouts obscuring the entire screenshot; show only the selected expanded callout, with persistent compact overlays for other regions.

Keep the screenshot and its overlay independent of page scanlines, decorative pixels, starfield and HUD effects. Image translation must look clear, useful and readable, not intentionally vintage.

## 7. Click-to-expand full-image preview — non-negotiable

This is the principal differentiator for me. I want to enlarge an entire translated game screenshot with a single left-click, like opening a product photo in an online clothing store. Keep the interaction simple: I do not want cursor-centered magnification, manual zoom levels or a zoom toolbar.

- In Original, Translated and Split views, display each screenshot fitted to its normal panel. Hovering the image outside crop mode should show a `zoom-in` cursor and a subtle `Click to enlarge` hint. Left-click anywhere on the image opens an in-page lightbox (large image-preview modal) for that exact original or translated variant. Touch tap and keyboard Enter/Space on a focusable image-preview trigger must do the same.
- Center the entire image in the lightbox against a dark midnight-blue backdrop. Use a near-full-window layout with small margins (for example 96vw by 92vh, allowing space for the close control). Fit the whole image within the available area while preserving its intrinsic aspect ratio. Do not crop, stretch, magnify only the clicked region or change the page zoom. Clicking different points must produce the same enlarged image. Allow a naturally small source image to scale up to the preview size; use its original pixels and do not claim to recover missing detail.
- The translated preview must display the original screenshot and all translation overlays together, with the same geometry, wrapping, visibility settings and region highlights as the inline viewer. Use the original-resolution source, not a low-resolution thumbnail. Keep all overlay positions tied to intrinsic image coordinates. Recalculate fit on resize without shifting overlays or clipping image edges.
- Close using a visible retro HUD `X` button, Escape, or a click on the backdrop outside the image. Keep the image itself available for region interactions. Restore focus to the opener and preserve the previous workspace mode, OCR data, edits, selection and scroll position. Trap keyboard focus while the modal is open and prevent accidental background interaction. Reopening must work without re-running OCR or translation. Respect reduced motion.
- In Split view, clicking the original opens the original; clicking the translated image opens the translated version. Keep the normal side-by-side comparison unchanged. There is no need for synchronized zoom state or independent pan state.
- Keep crop mode and region inspection functional. Explicit crop mode takes precedence over opening the preview; dragging a crop selection must never trigger enlargement or dismissal. Support crop geometry in both inline and expanded views. Existing inspector actions and editable translations remain available; interactive region controls must not accidentally trigger the preview. Closing or resizing the preview must not delete existing results.
- Do not implement a zoom slider/bar, plus/minus zoom buttons, percentage readout, fit/reset toolbar, wheel-to-zoom, cursor-centered magnifier, pinch zoom, click-and-drag pan, synchronization control, or additional fullscreen button. The single click-to-expand lightbox is the replacement for those controls. Normal browser accessibility zoom and ordinary page scrolling remain unaffected.

Implementation geometry: compute the uniform fit scale from the smaller of the available width/image width and available height/image height ratios, and center the image inside the viewer. Keep the image and overlays inside the same scaled coordinate space (for example an SVG with an intrinsic-image `viewBox`, or a common positioned wrapper). Map crop pointer coordinates back to intrinsic pixels using the displayed image bounds and fit scale; normalize and clamp to the source dimensions. If using canvas, account for devicePixelRatio separately. Test geometry in both normal and expanded views and after resize.

Add a real `Copy all translated text` action. A useful enhancement after core image expansion works is `Export translated PNG`: composite the full original image and translation overlays at original resolution (not just the visible viewport), using the same geometry/layout as the viewer. If export is implemented, render text with loaded fonts, preserve wrapping and do not capture the website HUD or stars. If reliable export cannot be completed in this iteration, explicitly mark it as future work and do not ship a nonfunctional button. Click-to-expand is mandatory; export is optional.

## 8. Translation engine, privacy and limitations

### Default provider (required)

Use the built-in Translator API on supported desktop Chrome and Edge first, checking actual pair support. Check secure context and feature availability; check the real language pair availability; initiate model creation/download from explicit user action when required. Report actual model status/progress and catch unsupported device, storage, permissions, download, quota and network errors. Reuse translator instances per pair as appropriate and release them when no longer needed. Run this API in the supported document context; do not assume it works inside a Web Worker. The OCR worker and translator are distinct.

Internally distinguish app language codes (`en`, `zh-Hans`) from the provider's expected codes. The current Chrome documentation lists `en` and `zh`; map `zh-Hans` to the verified supported provider code (do not pass a guessed code). The UI remains English and Simplified Chinese only. Verify Simplified output during testing; if a provider may produce Traditional forms, consider an explicitly documented local Traditional-to-Simplified conversion with a compatible library, not an undocumented text rewrite. Set output `lang` attributes appropriately (`zh-Hans`, `en`).

No keys, accounts or subscription should be needed for this default path, but it is device/browser dependent and may require first-run downloads. Show an actionable unsupported state (desktop Chrome/Edge, localhost or HTTPS, sufficient device resources, or the explicitly enabled local service). OCR remains usable when possible. Do not show fake success, use undocumented public Google Translate endpoints, silently upload game screenshots, bypass service restrictions, or claim every browser works.

### Extensibility

Use small interfaces for `TranslationProvider`, `OcrProvider`, and data models; names may vary. Suggested translation contract: `availability(pair)`, `prepare(pair, progress, signal)`, `translate(text, pair, signal)` and `dispose()`. Implement cancellation where supported, otherwise use job IDs and ignore stale results. An optional, explicitly enabled local LibreTranslate provider is supported through a fixed loopback-only Vite dev/preview bridge. Query its supported pairs and send only validated text with en/zh codes; never screenshots, arbitrary URLs, or user content logs. A missing or stopped service must leave OCR and copying usable. A future remote API provider can be added behind the same contract with explicit consent and secure server-side key handling. No automatic remote fallback; if I later choose a remote provider, ask me before sending chat or screenshot data to it. Never place secrets in frontend bundles or logs.

Local-first OCR and translation are intended to process content on the device; initial scripts, fonts and OCR/translation models may require network access. Prefer bundled assets or explicit model download behavior. Document these network dependencies. Do not make absolute offline promises until tested after the models are loaded. Keep screenshot data in memory, no analytics or third-party trackers, and no default persistent chat/screenshot storage. Provide clear history/delete controls. Use safe text rendering, validate imported images, and avoid sending user text in error telemetry.

## 9. Gaming context without fake AI features

Translation should be generally useful but especially convenient for Chinese multiplayer game conversations. Include a small, optional editable local glossary/quick phrases drawer only after the core translator works. Seed with ordinary examples rather than claiming they are verified Battle Teams 2 official terminology:

| Chinese | English meaning |
|---|---|
| 设置 | Settings |
| 仓库 | Inventory / storage (context dependent) |
| 装备 | Equipment / equip (context dependent) |
| 任务 | Mission / task |
| 活动 | Event |
| 匹配 | Matchmaking / matching |
| 继续 | Continue |
| 你们还玩吗？ | Are you guys still playing? |
| 等我一下 | Wait for me a moment. |
| 一起玩吗？ | Want to play together? |
| 你们先打，我一会儿回来。 | You guys go ahead, I'll be back in a bit. |

Treat glossary examples as contextual reference or user-selected corrections, not guaranteed game-specific localization. Support copying a phrase into the text input/output where appropriate. Never blindly replace every occurrence of a character with a fixed translation. Preserve numbers and player handles whenever feasible. Chinese friends may use slang, abbreviations, homophones or mixed English: indicate that automatic translation can miss nuance.

A future optional context-aware provider could support Natural chat, Literal, Game UI and Formal tones, alternative wording and slang explanations. **Do not implement decorative tone buttons that all call the identical native translation method and imply different results.** For v0.2, omit unsupported tone controls or document them explicitly as future capabilities. A glossary is useful without pretending to have a promptable model. No automated chat posting or game integration is in scope.

## 10. State management and suggested modules

Use straightforward application state, one source of truth for each workspace, and minimal dependencies. Suggested structure (adapt to existing repo conventions):

```text
hanzi/
  index.html
  package.json
  README.md
  src/
    main.js
    styles/
      tokens.css
      base.css
      hud.css
      workspace.css
    ui/
      background.js
      textWorkspace.js
      imageWorkspace.js
      imageViewer.js
      regionInspector.js
      settings.js
      history.js
    core/
      state.js
      language.js
      geometry.js
      imageImport.js
      ocrProvider.js
      translationProvider.js
      translationQueue.js
      glossary.js
    assets/                  # original or appropriately licensed assets only
  tests/                     # unit tests, fixtures, and smoke tests
```

Represent image data as original dimensions + object URL/blob + OCR regions + revision/job ID. Example normalized region shape: `{ id, bbox: { x, y, width, height }, sourceText, correctedText, translatedText, confidence, status, error }`. Coordinates are intrinsic image pixels. Viewer state includes the active view mode and whether the original or translated image is expanded; derive fit scale and offsets from the available viewport. Text workspace stores direction, input, result and translation revision. Preserve mode state independently. Avoid stale translations after edits, tab swaps or new images. Cancel or logically invalidate pending asynchronous work; release workers, observers, event handlers and animation resources when appropriate. Keep preferences separate from private content.

## 11. Accessibility and performance

Provide real semantic headings, buttons, form labels and tabs; visible focus, keyboard navigation, appropriate `aria-selected`/`aria-pressed` states, and a concise live region for meaningful OCR/translation status. Do not announce every animation tick. Use contrast of at least 4.5:1 for normal text and 3:1 for large text and important UI boundaries where applicable. Use at least ~44px touch targets on small screens where possible. Do not depend on color alone to convey selected/error states. Ensure browser zoom is not globally disabled. Long translations should wrap without breaking the layout. Use text-region inspector as accessible fallback for image overlays; visual text must not be the only way to retrieve a translation.

Load OCR only on demand; text mode should be interactive without OCR models. Reuse the OCR worker where practical; bound image sizes and per-region translation concurrency. Avoid re-rendering full screenshots or rebuilding the starfield for every keypress. Keep image preview rendering and fit calculations lightweight. Avoid loading large external assets merely for aesthetics. Prefer testing at 1920×1080, 1366×768 and 390px width. No custom global scrollbars that prevent ordinary scrolling.

## 12. Acceptance tests / definition of done

Do not consider the MVP finished until these are implemented and tested where the environment permits. If an actual browser/device/model is unavailable, state which tests were not performed; mock-provider tests only verify app logic, not real translation quality. Never claim real OCR or translation was tested unless it was actually exercised.

| ID | Test | Expected outcome |
|---|---|---|
| T01 | Translate `Are you still playing?` EN → ZH | A real Simplified Chinese translation, readable Chinese glyphs, copy works |
| T02 | Translate `你们还玩吗？` ZH → EN | Meaningful English; manual direction and auto detection work appropriately |
| T03 | Text change, swap, IME composition, keyboard shortcut | Correct direction/state; old outputs invalidated; no accidental IME submission |
| T04 | Browser without native translator, or unavailable model | Native first; enabled local fallback checks both directions; if disabled/stopped/missing pair, clear actionable error, no fabricated output, OCR remains available where supported |
| T05 | Import PNG/JPEG/WebP via drop/file picker and screenshot via paste | Correct dimensions, correct aspect, no intercept of normal text paste |
| T06 | OCR a test screenshot containing separate labels `设置`, `任务`, `活动`, `仓库`, and English/numbers | Nonempty recognized text and region coordinates on a clear fixture; real OCR verified if possible |
| T07 | Translate OCR regions; edit one incorrect Chinese region and retry it | Translation remains tied to that region; other successful regions preserved |
| T08 | Left-click the original and translated screenshots separately | Each opens a large, complete-image lightbox; overlays remain aligned; no page zoom |
| T09 | Left-click different positions on the same screenshot | The same full-image preview opens every time; no cursor-centered magnification or clipped edges |
| T10 | Enter crop mode in normal or expanded view, select a region, then OCR | Crop maps back to correct original pixels; selection does not accidentally open or close preview; overlays land correctly |
| T11 | In Split view, open each screenshot independently, close it and switch modes | Correct original/translated preview; split view, OCR results and selection preserved; no sync or pan controls |
| T12 | Resize the expanded preview, close via X/backdrop/Escape, open via keyboard or touch | Whole image fits with preserved aspect ratio; no page overflow; focus and previous workspace restored; no zoom toolbar |
| T13 | New screenshot imported during OCR/translation | Old results never leak into the new screenshot; resources cleaned up |
| T14 | Blurry text, invalid image, partial translation error | Actionable retry states; originals and successful data preserved |
| T15 | Long translated overlay, low OCR confidence, inspector | Full text available and copyable; overflow not silently hidden |
| T16 | Switch modes and use keyboard/screen reader navigation | State preserved; functional labels/focus; Chinese text remains legible |
| T17 | Reduced motion, background disabled, mobile layout | Static or restrained appearance; functional workspace; no blocked controls |
| T18 | History, privacy and network behavior | No screenshot persistence by default; no undisclosed content uploads |
| T19 | If export is included, export while the preview is expanded or a crop is selected | Full original-sized image with overlays, independent of viewport and HUD |

Create original synthetic test fixtures with legible Chinese and English text and known region coordinates; do not rely on private game screenshots for automated tests. Where appropriate, unit test geometry math, grouping, auto-direction, job invalidation, retry logic and language mapping with mock providers. Build and run the development app. Use a browser smoke test if tooling permits; visually check the screenshot workspace, hover/focus/disabled states and both desktop/mobile layouts. Check console errors. Report commands executed and actual results. An unsupported native model on the agent's machine does not justify removing the real provider or faking translations.

## 13. Implementation phases and priorities

### Phase A — Inspect, foundation and visual shell

Read current files, choose minimal changes, configure build/dev if needed, define design tokens, create original ambient background, reusable HUD components and mode navigation. Preserve the existing text flow. Build a coherent screen before adding decorative extras, but do not finish with a visual mock only.

### Phase B — Complete core text and image pipeline (MVP)

Harden the translation provider; build screenshot import, original viewer, real OCR and normalized regions, translation queue, editing/inspector and overlay. Implement click-to-expand full-image previews, crop mapping, view modes and the original/translated split view. This is the highest-priority deliverable along with the visual theme.

### Phase C — Polish and verify

Improve accessibility, small-text OCR presets, clear errors/progress, responsive behavior, reduced motion, cleanup and automated tests. Add pinyin, local glossary/phrases or image export only if the core is stable. Do not sacrifice OCR/image preview reliability to add more features.

### Later (out of scope for this implementation unless explicitly authorized)

Optional cloud translation provider with context/tone, OCR engines specialized for difficult game text, continuous desktop capture/standalone floating window, PWA/offline packaging, cross-device sync, batch translation. None should appear as working features unless actually implemented and verified.

## 14. Deliverables and final report

Deliver working source files in the workspace, a documented setup, tests/fixtures where practical, and a production build command. The README must explain how to launch the app (e.g. `npm install`, `npm run dev`, `npm run build` if Vite is used), desktop Chrome/Edge and optional local translator prerequisites, model downloads, supported language scope, screenshot paste/crop, click-to-expand image previews, and privacy limitations. Keep a section for known issues and future improvements.

At the end, summarize changed files, implemented features, tests actually passed, untested paths, and limitations (especially OCR accuracy on small stylized game text and browser translation availability). Give me precise steps to open and test the project on my Windows computer. If any requirement cannot be completed, prioritize a functioning core, explain the blocker and leave the code in a runnable state. Do not claim that a placeholder or an unavailable model is a successful implementation. Do not create a second unrelated app just for the redesign.

## 15. Explicit implementation handoff criteria (mandatory release gate)

This section defines what must be handed back to the user, not merely what the application should contain. The implementation agent owns the work through verification and documentation. Do not stop after producing a plan, a styled shell, or a partial feature list. Do not mark the project ready solely because the build succeeds.

### 15.1 Handoff checklist

| Gate | Mandatory exit criterion | Required evidence |
|---|---|---|
| H01 — Repository | Existing user work preserved; all required source, styles, assets, configuration and dependency lockfile (if npm is used) are in the current workspace. No unrelated second application, hardcoded secrets or machine-specific absolute paths. | Changed-file summary and relevant repository status/diff if Git is available. |
| H02 — Reproducible launch | A fresh dependency installation, local development launch and production build work using documented commands. Generated output is usable with the documented local preview method. | Exact commands, actual exit results, local URL and any prerequisites. |
| H03 — Core translation | Real EN ↔ Simplified Chinese text translation and the screenshot import → OCR → translation → overlay pipeline are implemented. Unsupported providers and partial failures are handled honestly. | Results of T01–T07 and T13–T15, distinguishing real providers from mocked ones. |
| H04 — Click-to-expand image viewer | Left-clicking either screenshot opens an enlarged full-image preview; overlays stay attached to source coordinates. Crop, responsive fit and closing the preview work as specified, with no zoom toolbar or point-based zoom. | T08–T12 results, including opening both image variants, full-image fit, crop alignment, responsive resize and dismissal; screenshots or browser-test evidence if available. |
| H05 — Visual and interaction quality | Midnight-blue pixel HUD, animated background, legible Chinese glyphs, responsive layout, keyboard access, reduced motion and genuine button interactions match the specification. | T16–T17 results and visual checks of text/image workspaces at the specified viewport sizes. |
| H06 — Privacy and recovery | No undisclosed content uploads or screenshot persistence by default; no stale results after new imports; actionable errors, retry and resource cleanup. | T04, T13, T14 and T18 results; describe any external asset/model downloads and any actual network behavior inspected. |
| H07 — Code and tests | Geometry/state/provider logic is maintainable; available automated tests pass; no unresolved reproducible errors blocking the mandatory workflow. | Exact test/build commands, pass/fail counts and any observed browser console errors. |
| H08 — User documentation | A beginner can launch, use and troubleshoot the app without reading its implementation. | Updated `README.md` and `HANDOFF.md` at the project root, with the contents below. |

Optional features (pinyin, glossary, export, or later enhancements) do not block the MVP unless implemented functionality is broken or misrepresented. T19 is required only if export is included. Do not silently downgrade any mandatory requirement to optional.

### 15.2 Required handoff artifacts

- **Working project:** all changes saved in the current workspace, including tests and synthetic fixtures where practical. Do not require the user to manually assemble code from chat. Do not commit or push to a remote unless authorized.
- **`README.md`:** exact Windows/VS Code launch commands, prerequisites (including supported Chrome/Edge and optional local LibreTranslate), local URL, first-run model/download behavior, usage instructions for both translation modes, screenshot paste/crop, click-to-expand image previews, privacy and troubleshooting. Use commands that actually match the chosen stack.
- **`HANDOFF.md`:** a concise release report containing the date/version, readiness status, implementation summary, changed files, architectural decisions/deviations, dependency and environment requirements, commands actually executed with results, outstanding defects and next steps.
- **Acceptance matrix in `HANDOFF.md`:** one row for every T01–T19 and H01–H08, recording status (`PASS`, `FAIL`, `NOT RUN`, `BLOCKED`, or `N/A`), verification method (real provider, mock, automated test, or manual inspection), concrete evidence or observation, and any remaining action. `N/A` is allowed only for explicitly optional or inapplicable tests, not for untested mandatory features. Never claim screenshots, logs or reports exist unless they were actually generated.
- **Visual evidence, where browser tooling permits:** capture the text workspace, original/translated split view and an expanded translated screenshot with aligned overlays; use synthetic fixtures rather than private conversations or game screenshots. Reference actual paths in the handoff report. If capture is unavailable, state that explicitly and supply manual verification steps instead.

### 15.3 Readiness decision and release rules

Choose exactly one overall status in the final report:

| Status | Meaning |
|---|---|
| `READY` | All mandatory gates and acceptance tests have passed, including genuine OCR and both real translation directions in a supported browser. Any omitted optional feature is documented. |
| `READY FOR USER VERIFICATION` | All mandatory functionality is implemented and available build/logic checks pass, but specific real-provider, browser or device checks could not be run in the agent environment. There are no known blocking defects in the tested paths. List every unverified mandatory test and give exact user-side steps and expected results. This is not a fully verified release. |
| `INCOMPLETE / BLOCKED` | One or more mandatory features are missing, a required check failed, or a known blocker prevents a usable core workflow. Preserve the best runnable state and identify the remaining work, cause and priority. Do not describe the MVP as complete. |

A successful mock translation is not evidence that real translation works. A screenshot of an attractive UI is not evidence that its controls work. Do not conceal failed checks, suppress errors to make tests pass, substitute canned translations, or claim that an unsupported browser was verified. Fix reproducible defects within scope and rerun affected tests before handoff. If the environment lacks a required capability, document the blocker rather than faking success.

### 15.4 User-side final acceptance walkthrough

Provide a short, numbered walkthrough in `HANDOFF.md` with the exact launch commands and the following checks, including expected outcomes:

1. Open the app in supported desktop Chrome or Edge on Windows; repeat with the optional local provider on each claimed Firefox/Safari target. Complete any required model download; verify the midnight HUD loads and the app reports its actual translation readiness.
2. Translate `Are you still playing?` into Simplified Chinese, then translate `你们还玩吗？` into English. Check that the results convey the meaning and can be copied.
3. Paste a Battle Teams 2 screenshot manually (or load the supplied synthetic test fixture). Run OCR and translation, inspect the detected regions, correct a recognition error if present and retry that region.
4. Open the original/translated split view. Left-click the translated screenshot to open its enlarged full-image preview. Check that the entire screenshot is visible and overlays remain aligned. Close it using Escape or the X button, then open the original screenshot independently. Verify that clicking different positions opens the same full-image view, and that crop mode still works without accidental expansion.
5. Import a different image, verify old results do not leak, and check error/retry behavior, keyboard focus and the background animation toggle.

Separate steps the agent has personally verified from checks the user still needs to perform. The user must be able to reproduce failures without sharing private screenshots or credentials.

### 15.5 Final response format to the user

End the implementation run with a clear handoff, in this order:

1. **Readiness status** and one-sentence reason.
2. **How to run** — exact terminal commands and local URL.
3. **What changed** — main features and relevant file paths.
4. **Verification** — actual test/build results, real-provider coverage and unverified tests.
5. **Known limitations and blockers** — impact, workaround if available, and remaining work; disclose meaningful design/technical decisions not explicitly specified by the user.
6. **Handoff files** — point to `README.md`, `HANDOFF.md` and any actual test/visual evidence.

Do not merely repeat the original plan. Deliver the implementation and its evidence. Do not claim completion until the applicable handoff status is justified.

## 16. Technical references (verify against installed versions)

- Chrome Translator API: https://developer.chrome.com/docs/ai/translator-api
- Chrome Language Detector API: https://developer.chrome.com/docs/ai/language-detection
- Chrome modern translator guidance: https://developer.chrome.com/docs/modern-web-guidance/guides/built-in-ai/translator
- Tesseract.js project and documentation: https://github.com/naptha/tesseract.js
- Tesseract.js API (worker, recognize, granular output): https://github.com/naptha/tesseract.js/blob/master/docs/api.md
- Tesseract.js local asset/model configuration: https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md
- Pointer gesture considerations: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action

---

**Final instruction to Codex:** Implement Hanzi as an actual useful translation workstation. The screenshot provides the retro pixel HUD aesthetic, not the layout of an unrelated game. The mandatory outcome is a clean midnight-blue workspace with real English ↔ Simplified Chinese text translation and a complete screenshot OCR/translation viewer whose entire translated image can be enlarged with a single left-click while keeping overlays aligned. Start with the repository you have, keep all actions honest and functional, and work through the acceptance tests and mandatory implementation handoff criteria in section 15 before calling the project complete.


## Cross-browser verification addendum

Do not change the retro HUD, image geometry, scene OCR, glossary, lightbox or unrelated functionality. Native translation is preferred per pair; the opt-in bridge is configured by HANZI_LOCAL_TRANSLATOR=1. Verify native Chrome and Edge with real models, and verify Firefox/Safari with the actual local service both running and stopped. Test both translation directions and a synthetic screenshot, corrected region and whole-image alignment. Record OS/browser versions, provider state, real versus simulated output, and network checks. Do not mark untested paths READY. See README and BROWSER_COMPATIBILITY.md for the current implementation and evidence.
