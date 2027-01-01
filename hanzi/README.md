# Hanzi / 译

Hanzi translates English and Simplified Chinese in text and screenshots. It runs in a browser and uses manual screenshot input. No game installation, account or API key is needed. Native Chrome/Edge translation needs no separate service; Firefox and Safari can use the optional local translation service below.

[Open the test gallery and download menu.png](evidence/index.html) · [Read the verification report](HANDOFF.md)

## Start on Windows

1. Install current **desktop Chrome or Edge** and **Node.js with npm**. Use Node 22.12 or newer, preferably a current LTS release. Chrome's [Translator API](https://developer.chrome.com/docs/ai/translator-api) is available starting in desktop Chrome 138+ and [Edge 148+](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/148#detect-language-and-translate-text), subject to language model support, sufficient disk space and permission to download components. Install Windows Simplified Chinese language fonts if Chinese appears as squares.
2. Open the `hanzi` folder in VS Code. Choose **Terminal → New Terminal** and run the following in PowerShell.

```powershell
node --version
npm.cmd --version
npm.cmd run local
```

3. Wait for Vite's Local line. Open [http://localhost:5173/](http://localhost:5173/) in Chrome or Edge. Keep the terminal open. Stop the server with **Ctrl+C**.

**Why use `local` here?** This OneDrive folder rejected npm's attempt to create `node_modules`. The launcher in `tools/local.js` copies the application, tests, configuration and lockfile into a fresh `%TEMP%\hanzi-run-…` directory. It prints the directory, runs a clean npm install and starts Vite there. You can edit the original source while the development server is running. Restart after deleting files or changing dependencies. Each invocation creates a separate temporary folder. Windows can clean these folders after the servers stop. No OneDrive or Windows protection settings need to change.

For a production build and local preview, use a second terminal.

```powershell
npm.cmd run local -- preview
```

Open [http://localhost:4173/](http://localhost:4173/). The launcher builds `dist` inside the printed directory. To build without starting the preview, use `npm.cmd run local -- build`.

### Standard development in a writable folder

If npm can create files in the project directory, the shorter development cycle uses one install per lockfile change.

```powershell
npm.cmd ci
npm.cmd run dev
```

For production, run these from the same directory.

```powershell
npm.cmd run build
npm.cmd run preview
```

The same two localhost URLs apply. Use one server per port. Serve `dist` at the site root so `/ocr/` resolves. Opening `index.html` through a file URL will not start the app.

## Optional: Firefox or Safari, with local translation

The native browser Translator remains the first choice, including Edge. Its availability is checked for each language pair, not by browser name. If your browser has no usable native API, the app can route English ↔ Simplified Chinese text to LibreTranslate on **your own computer**. It does not send screenshots or text to a public translation service.

### Windows setup (one time)

Use Python 3.12 and its Windows launcher (`py`). In PowerShell, create a virtual environment outside OneDrive and install the optional service:

```powershell
py -3.12 -m venv "$env:LOCALAPPDATA\HanziTranslator"
& "$env:LOCALAPPDATA\HanziTranslator\Scripts\python.exe" -m pip install libretranslate
```

If you prefer Docker, see the [official installation guide](https://docs.libretranslate.com/guides/installation/). Bind any Docker host port to `127.0.0.1:5000`, not all interfaces. The Python steps below do not require Docker.

### Start both services when you need the fallback

In the first PowerShell terminal at the Hanzi project root, use the included launcher (first startup may download language models; wait until the server is ready). It disables the Argos model’s verbose text logging:

```powershell
& "$env:LOCALAPPDATA\HanziTranslator\Scripts\python.exe" tools/start_local_translator.py
```

Open [the local language list](http://127.0.0.1:5000/languages) and check that `en` lists `zh` (or `zh-Hans`) as a target and vice versa. For a first installation, network access and free disk space are required.

In a **second** PowerShell terminal at the Hanzi project root:

```powershell
$env:HANZI_LOCAL_TRANSLATOR = '1'
npm.cmd run local
```

If you're using a writable local folder with dependencies already installed, `npm.cmd run dev` is equivalent. Open [localhost:5173](http://localhost:5173/) in Firefox or Safari (Safari is on macOS; install the service on that same Mac using a Python virtual environment and `python tools/start_local_translator.py`). For macOS/Linux, start Vite with `HANZI_LOCAL_TRANSLATOR=1 npm run dev`. Use the same opt-in environment variable when starting `npm run preview`; the bridge works in Vite development and preview, not on a static-only host.

The engine status should show **Local LibreTranslate · Ready** when that pair is available. Try `Are you still playing?` and `你们还玩吗？` in the two directions, then import a synthetic screenshot. If the service is stopped or a model missing, you will see a recovery message; OCR and copying remain available. No translation is invented. The model may translate gaming slang literally; review the output.

To disable the fallback, stop Hanzi and remove the environment variable with `Remove-Item Env:HANZI_LOCAL_TRANSLATOR`, then launch normally. Stop LibreTranslate with Ctrl+C. This local server is optional and should never be exposed publicly. No API keys, screenshot pixels, history or logs of input text are sent by the bridge.

## First translation

- **Text** starts English → 简体中文. **Image** starts 简体中文 → English. Each has its own direction and Auto detect preference. The middle arrows set a manual direction and switch off Auto detect. A script heuristic uses Han and Latin characters. Short, numeric or mixed input keeps the current direction. Check the labels for names, slang and mixed chat. The heuristic cannot establish which Chinese writing system a single character belongs to.
- **Setup on first use** means the browser reports the pair as downloadable. A first **Translate** or **Read & translate** click allows the browser to prepare the pair. Keep the page open and connected. The progress comes from the browser when available. The browser can report setup separately for different sites or ports, even with cached data.
- The first scan loads the local Tesseract worker, a WebAssembly core and English and Simplified Chinese OCR data. Development and production serve them from this app's own `/ocr/` directory, about 9.5 MB for the variant tested. Text mode does not request these assets.
- If translation is unavailable, you can still scan, edit and copy the extracted text. If explicitly enabled, the local fallback can translate; there is no hosted fallback.

## Translate text

Type or paste a message, then click **Translate** or press **Ctrl+Enter** (**Cmd+Enter** on macOS). Try `Are you still playing?` and `你们还玩吗？`. Shortcuts wait for Chinese input composition to finish. Changing the input invalidates its previous translation. After a successful translation, swapping puts that result into the input.

The lower buttons clear the input, copy either side and read text aloud. A speaker becomes a stop button during playback. A missing en-US or zh-CN voice disables its button. **History** keeps up to 30 successful text translations in memory. Restore, copy, delete individual entries or clear the list. Switching modes retains your work.

## Translate a screenshot

1. Choose **Image**. Use **Upload**, drag a file onto the workspace, press **Ctrl+V** outside an editor, or choose **Paste image**. Use one still PNG, JPEG or WebP up to 20 MB and 25 megapixels. The app preserves the original dimensions and uses the browser's image orientation. To try it without a private screenshot, open `evidence/index.html` in Chrome and choose **Download menu.png**.
2. Optionally select **Crop**, then drag a rectangle on either image. This only changes the input for the next scan. **Reset crop** restores full-image scanning. For a keyboard selection, focus the image in crop mode, use arrows to position the rectangle, Shift+arrows to resize it, then Enter. You can also draw a selection in the expanded preview and close it before scanning.
3. Choose **Read & translate**. For a review first, choose **Read only**, correct the text, then **Translate remaining**. Default OCR reads unmodified pixels. **Sparse menu** looks for separated labels. **Small text · 2×** enlarges a working copy and requires at most 6.25 megapixels before enlargement. Try a tighter crop first. A successful rescan replaces the previous regions and edits.
4. Choose **Original**, **Translated** or **Split**. The OCR boxes toggle applies to the original. **Backing** changes the opacity behind translated labels. The image stays unchanged. Select a region number in **OCR review** to locate it. Low confidence refers to recognition quality only. A compact numbered overlay means the complete text is in the inspector.
5. Correct a source field and choose **Retranslate** for that row. The pencil edits an existing overlay directly. Retranslating replaces that manual wording. Copy individual regions or all extracted or translated text. **Retry failed** keeps successful regions. **Cancel** stops the current work. Remove or replace the screenshot to clear the current review.
6. **Left-click anywhere on either screenshot** outside crop mode to enlarge that exact image. A tap, Enter or Space also works. The whole screenshot fits the window. Select a region in the preview or use the arrow keys to read it, then choose **Inspect** to reach its editor. Close with the X, Escape or the surrounding backdrop. The split view, selection, edits and scroll position are preserved.

## Privacy and troubleshooting

- Hanzi processes OCR in a local worker and sends text to the browser's built-in on-device translator, or the explicitly enabled loopback service. npm downloads dependencies at install time. Chrome and Edge handle their own model downloads; LibreTranslate downloads its own local models. The app has no analytics or screenshot upload endpoint. This is not a guarantee of offline use.
- Text history, screenshots, corrections and a bounded region translation cache stay in memory. Removing an image clears the region cache. Reloading clears the workspaces and history. Only display and language preferences use local storage. Browser caches may retain application assets. Clipboard data is managed by the OS. Speech voices may use online services, so avoid speech for sensitive text unless you trust the voice.
- For a model error, use current desktop Chrome or Edge on localhost or HTTPS, or check the enabled local service on port 5000. Check browser policies, network access and free space, then click the translation button again. If paste permission is denied, use Ctrl+V or Upload. If either port is occupied, stop its previous server first.
- An npm warning about the optional Tesseract fundraising postinstall script can appear. The verified build uses the packaged assets and does not require that script.
- In **Settings**, switch **Motion** off for static stars, or turn off **Night sky** entirely. OS reduced motion takes priority.
- Very small, stylized, low-contrast or overlapping labels can be wrong or missing. Try the original-resolution screenshot, a crop and a different preset. Enlarging cannot restore lost detail. Chrome may translate menus literally, for example 设置 as “Set up”. Review names and context before sending anything. Nothing is posted to a game.
- Optional pinyin, a local glossary, persistent history and PNG export are future work. There is no live capture, in-game overlay, background chat monitoring or cloud provider.

## Test and maintain

Run these commands from the VS Code terminal. Leave the development server running on port 5173 for the native walkthrough. The browser tests use the installed Chrome, exercise the clipboard with synthetic content and can change clipboard contents.

```powershell
npm.cmd run local -- test
npm.cmd run local -- test:browser
npm.cmd run local -- test:native
```

In a writable installation the equivalents are `npm.cmd test`, `npm.cmd run test:browser` and `npm.cmd run test:native`. The first two suites cover logic, accessibility, browser interactions, real OCR and simulated failure cases. Only the native walkthrough verifies genuine translations. It uses a fresh test profile by default, may download a language model, and writes PNGs into `evidence` under the run directory. To test the preview, set `$env:HANZI_URL = 'http://localhost:4173'` in that terminal before the native test. Remove that override with `Remove-Item Env:HANZI_URL` afterwards.

The app uses vanilla ES modules, Vite, [Tesseract.js](https://github.com/naptha/tesseract.js) and its local trained data. The [local asset configuration](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) lives in `vite.config.js`. Fontsource supplies licensed Latin subsets of Pixelify Sans and IBM Plex Mono. Chinese uses installed system fonts. The production build includes font and engine licenses. The original background is drawn in `src/ui/background.js`. The supplied `image.webp` is design reference material only.
