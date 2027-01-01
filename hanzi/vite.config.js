import { defineConfig } from 'vite'
import { copyFileSync, createReadStream, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { localTranslationPlugin } from './tools/localTranslationMiddleware.js'

// Both OCR engines load their own assets on demand, from this origin only.
// Only the working browser's core variant is requested on first recognition.
const modules = 'node_modules/'
const core = modules + 'tesseract.js-core/'
const assets = new Map([['worker.min.js', modules + 'tesseract.js/dist/worker.min.js']])
const paddle = modules + 'pdfmarkdown-ppocrv5-models/'
assets.set('detect.ort', paddle + 'detection/PP-OCRv5_mobile_det_infer.ort')
assets.set('read.onnx', paddle + 'recognition/PP-OCRv5_mobile_rec_infer.onnx')
assets.set('chars.txt', paddle + 'recognition/ppocrv5_dict.txt')
for (const name of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs', 'ort.wasm.min.mjs']) {
  assets.set(name, modules + 'onnxruntime-web/dist/' + name)
}
for (const name of readdirSync(core).filter(name => name.endsWith('.wasm.js'))) {
  assets.set(name, core + name)
}
for (const lang of ['eng', 'chi_sim']) {
  const name = lang + '.traineddata.gz'
  assets.set(name, modules + '@tesseract.js-data/' + lang + '/4.0.0_best_int/' + name)
}

export default defineConfig({
  base: '/Hanzi-translater/',
  server: { host: 'localhost', port: 5173, strictPort: true },
  preview: { host: 'localhost', port: 4173, strictPort: true },
  plugins: [localTranslationPlugin(), {
    name: 'local-ocr',
    configureServer(server) {
      server.middlewares.use('/ocr', (req, res, next) => {
        const name = req.url.slice(1).split('?')[0]
        if (!assets.has(name)) return next()
        const type = name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'
        res.setHeader('Content-Type', /\.m?js$/.test(name) ? 'text/javascript' : type)
        createReadStream(assets.get(name)).on('error', next).pipe(res)
      })
    },
    writeBundle({ dir }) {
      mkdirSync(join(dir, 'ocr'), { recursive: true })
      for (const [name, path] of assets) copyFileSync(path, join(dir, 'ocr', name))
      mkdirSync(join(dir, 'licenses'), { recursive: true })
      for (const pkg of ['@fontsource/pixelify-sans', '@fontsource/ibm-plex-mono', 'tesseract.js', 'tesseract.js-core', 'pdfmarkdown-ppocrv5-models']) {
        const license = pkg === 'tesseract.js' ? '/LICENSE.md' : '/LICENSE'
        copyFileSync(modules + pkg + license, join(dir, 'licenses', pkg.split('/').pop() + '.txt'))
      }
      copyFileSync(modules + 'tesseract.js/dist/worker.min.js.LICENSE.txt', join(dir, 'ocr/worker.min.js.LICENSE.txt'))
    },
  }],
})
