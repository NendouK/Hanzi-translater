# Hanzi 0.2.3 — browser compatibility update

## What changed

- Native Translator remains preferred per language pair, not by browser name. Chrome and supported Edge can use it without additional services.
- When explicitly enabled at launch, a local LibreTranslate service is used if native translation is unavailable. The fixed bridge accepts only validated text and the two language codes; it maps the advertised `zh-Hans` alias to `zh`, but does not accept Traditional Chinese. It works in Vite development and production preview.
- Both typed translation and the screenshot translation queue use the same provider. OCR, scene worker, glossary matching, visual theme, image geometry, click-to-expand and crop tools have not been redesigned.
- The optional Python launcher suppresses the Argos model's verbose text logs. No hosted translation fallback or game integration was added.
- No new npm dependencies. See README for the separate optional Python service and startup commands.

## Verification — December 31, 2026

Environment: Linux, Node 24.24.0, Chromium 158.0.8127.0 (headless), Python 3.12.16, LibreTranslate 1.11.0 / Argos Translate 1.12.1, en→zh and zh→en v1.9 models. The uploaded project was tested as an independent copy.

| Check | Result |
|---|---|
| npm test | 37/37 passed, including new fallback, missing/stopped service, native priority and HTTP bridge checks. |
| npm run build | Passed with all packaged OCR assets. |
| Existing browser suite plus new fallback test | 21/22 passed on Chromium. The old T14/T15 copy assertion also fails on the unmodified uploaded source in this environment (it expects a review-only row in copied translations); not a new regression. |
| Full-image preview regression suite + new fallback browser test | 8/8 passed with real OCR and simulated translation responses. |
| Vite dev and production preview HTTP bridge | Both directions passed with simulated upstream responses. |
| Actual local service through Hanzi in Chromium, native Translator deliberately absent | Real bidirectional text translation, actual OCR with translated menu overlays, edited-region retranslation and expanded image passed. The text-only POST payload shape was checked; zero external page requests. The sample input was absent from service logs with the supplied launcher. |

Real language-model samples (not test fixture responses):

- Are you still playing? → 你还在玩吗?
- 你们还玩吗？ → Are you still playing
- 设置 / 任务 / 活动 / 仓库 → Settings / Tasks / Activities / Warehouse
- Corrected 设置 to 选项 and retranslated; the updated Options label appeared in the enlarged image.

The actual model test used a synthetic menu, not private game screenshots. Browser accuracy, slang and speech voices are not guaranteed. First-run installation and model downloading were tested on Linux, not on the user's Windows machine. Real Edge native translation and actual Firefox/Safari runtimes were not available here; those engines still need a separate test on the target device. The legacy report in HANDOFF.md describes the earlier revision, not evidence for the new provider.
