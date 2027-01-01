import { readingArea } from './ocrProvider.js'

export class SceneProvider {
  #worker
  #cancel

  async recognize(source, { crop, onProgress, signal }) {
    signal.throwIfAborted()
    const area = readingArea(source, crop, 'default')
    const image = await createImageBitmap(source.image)
    if (signal.aborted) {
      image.close()
      signal.throwIfAborted()
    }
    let worker, timer, cancel
    try {
      worker = this.#worker ??= new Worker(new URL('./sceneWorker.js', import.meta.url), { type: 'module' })
      const lines = await new Promise((resolve, reject) => {
        cancel = this.#cancel = () => reject(new DOMException('Scan cancelled', 'AbortError'))
        signal.addEventListener('abort', cancel, { once: true })
        timer = setTimeout(() => reject(Error('The scan timed out.')), 180000)
        worker.onerror = () => reject(Error('Could not start the screenshot reader.'))
        worker.onmessage = ({ data }) => {
          if (data.error) reject(Error(data.error))
          else if (data.lines) resolve(data.lines)
          else onProgress(data.label, data.fraction)
        }
        worker.postMessage({ image, area }, [image])
      })
      return lines.map(({ text, confidence, bbox }, index) => ({
        id: String(index + 1), bbox, confidence, sourceText: text, correctedText: text,
        translatedText: '', status: 'pending', error: '',
      }))
    } catch (error) {
      if (worker === this.#worker) this.dispose()
      if (signal.aborted) throw error
      throw Error('Screenshot OCR failed. Try a smaller crop or Text block OCR. ' + error.message)
    } finally {
      clearTimeout(timer)
      image.close()
      if (cancel) signal.removeEventListener('abort', cancel)
      if (worker) worker.onmessage = worker.onerror = null
      if (cancel === this.#cancel) this.#cancel = null
    }
  }

  dispose() {
    this.#cancel?.()
    this.#cancel = null
    this.#worker?.terminate()
    this.#worker = null
  }
}
