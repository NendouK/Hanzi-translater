import { importImage } from '../core/imageImport.js'
import { OcrProvider } from '../core/ocrProvider.js'
import { SceneProvider } from '../core/sceneProvider.js'
import { TranslationQueue, regionState, summarize } from '../core/translationQueue.js'
import { detectSource } from '../core/language.js'
import { $, directionBar, engineStatus, iconButton, percent } from './shared.js'
import { icon } from './icons.js'
import { createViewer } from './imageViewer.js'
import { createInspector } from './regionInspector.js'
import { createGameGlossary } from './gameGlossary.js'

export function imageWorkspace(provider) {
  const panel = $('#image-mode')
  const queue = new TranslationQueue(provider)
  const ocr = new OcrProvider()
  const scene = new SceneProvider()
  const state = {
    source: null, regions: [], selectedId: null, view: 'split', boxes: false,
    cropMode: false, crop: null, opacity: .98, target: 'en',
  }
  let job, importRevision = 0
  panel.innerHTML = `
    <input type="file" id="file" accept="image/png,image/jpeg,image/webp" hidden>
    <div id="drop-zone">
      <div class="drop-art">${icon('image')}</div>
      <h2>Drop a screenshot here</h2>
      <p>PNG, JPEG or WebP · Up to 20 MB and 25 MP</p>
    </div>
    <div class="image-tools">
      <div class="imports">
        <button id="upload">${icon('upload')}Upload</button>
        <button id="paste">${icon('paste')}Paste image</button>
      </div>
      <div class="processing">
        <label class="sr-only" for="preset">OCR preset</label>
        <select id="preset">
          <option value="scene">Game UI</option>
          <option value="default">Text block</option>
          <option value="sparse">Sparse menu</option>
          <option value="small">Small text · 2×</option>
        </select>
        <button id="ocr-only">Read only</button>
        <button id="read" class="primary">${icon('scan')}Read &amp; translate</button>
        <button id="cancel" hidden>${icon('stop')}Cancel</button>
      </div>
    </div>
    <div id="metadata">
      <span id="filename"></span><span id="dimensions"></span>
      ${iconButton('delete', 'Remove image', 'remove')}
    </div>
    <div id="view-tools">
      <div role="group" aria-label="Screenshot view">
        <button data-view="original">Original</button>
        <button data-view="translated">Translated</button>
        <button data-view="split">${icon('split')}Split</button>
      </div>
      <label class="toggle"><input id="boxes" type="checkbox">OCR boxes</label>
      <label class="opacity">Backing<input type="range" min="0" max="1" step=".01" value=".98" aria-label="Overlay background opacity"></label>
      <button id="glossary">Game terms</button>
      <div class="crop-tools">
        <button id="crop">${icon('crop')}Crop</button>
        ${iconButton('reset', 'Reset crop', 'reset-crop')}
      </div>
    </div>
    <div id="crop-help"></div>
    <div id="image-status" role="status" class="message"></div>
    <div id="viewer"></div>
    <div class="image-footer">
      <div id="image-engine"></div>
      <button id="retry-failed" hidden>Retry failed</button>
      <button id="translate-regions" hidden>Translate remaining</button>
    </div>
    <div id="inspector" hidden></div>`

  const direction = directionBar('image', manual => {
    if (manual) {
      cancel()
      state.regions.forEach(resetRegion)
      message(state.regions.length ? 'Direction changed. Translate the extracted text again.' : '')
    }
    state.target = direction.pair.target
    probe(direction.pair)
    render()
  })
  state.target = direction.pair.target
  panel.prepend(direction.bar)
  const probe = engineStatus($('#image-engine'), provider)
  const glossary = createGameGlossary($('#glossary'), () => {
    for (const region of state.regions) applyTerm(region)
    render()
  })
  function applyTerm(region) {
    if (state.target === 'en' && region.status === 'done' && !region.manual && region.nativeText) {
      region.translatedText = glossary.resolve(region.correctedText, region.nativeText)
    }
  }
  const viewer = createViewer($('#viewer'), {
    onCrop(crop) {
      state.crop = crop
      state.cropMode = false
      render()
    },
    onCropMode(value) { state.cropMode = value; render() },
    onSelect(id) {
      select(id)
      if (!$('#image-preview').open) inspector.focus(id)
    },
  })
  const inspector = createInspector($('#inspector'), {
    select,
    edit(region, text) {
      cancel()
      region.correctedText = text
      resetRegion(region)
      message(region.status === 'unchanged' ? 'Check the source language or edit the wording directly.' : 'Correction saved. Retranslate the edited region.')
      render()
    },
    amend(region, text) {
      region.manual = true
      region.translatedText = text
      region.status = 'done'
      region.error = ''
      select(region.id)
      message('Manual translation applied to region #' + region.id + '.')
    },
    retry(region) { run({ subset: [region] }) },
  })
  function select(id, reveal = false) {
    state.selectedId = id
    render()
    if (reveal) $('#viewer').scrollIntoView({ block: 'center' })
  }
  function message(value, tone = '') {
    const el = $('#image-status')
    el.dataset.tone = tone
    if (el.textContent !== value) el.textContent = value
  }
  function resetRegion(region) {
    Object.assign(region, {
      translatedText: '', nativeText: '', manual: false,
      status: regionState(region, direction.pair.source), error: '',
    })
  }
  function render() {
    const { source, regions, crop, cropMode, view } = state
    panel.classList.toggle('loaded', !!source)
    $('#drop-zone').hidden = !!source
    for (const selector of ['#metadata', '#view-tools', '#viewer', '.processing']) $(selector).hidden = !source
    if (source) {
      $('#filename').textContent = source.name
      $('#dimensions').textContent = source.width + ' × ' + source.height + ' · ' + (source.size / 1e6).toFixed(2) + ' MB'
    }
    $('#crop').setAttribute('aria-pressed', cropMode)
    $('#reset-crop').disabled = !crop
    $('#crop-help').textContent = cropMode ? 'Drag on an image to select an area. Or focus it and use arrows to move, Shift + arrows to resize, then Enter.'
      : crop ? 'Next scan uses the selected ' + crop.width + ' × ' + crop.height + ' pixels. Reset crop to scan the entire image.' : ''
    for (const button of panel.querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', view === button.dataset.view)
    }
    $('#boxes').disabled = view === 'translated'
    $('.opacity input').disabled = view === 'original'
    $('#cancel').hidden = !job
    $('#read').hidden = $('#ocr-only').hidden = !!job
    $('#preset').disabled = !!job
    $('#glossary').hidden = state.target !== 'en'
    $('#glossary').disabled = !!job
    $('#retry-failed').hidden = !!job || !regions.some(r => r.status === 'error')
    $('#translate-regions').hidden = !!job || !regions.some(r => r.status === 'pending')
    viewer.update(state)
    inspector.update(state, !!job)
  }
  function cancel() {
    if (!job) return
    job.abort()
    job = null
    for (const region of state.regions) {
      if (region.status === 'translating') region.status = 'pending'
    }
    message('Cancelled. You can retry when ready.')
    render()
  }
  function replace(source) {
    cancel()
    if (state.source) {
      URL.revokeObjectURL(state.source.url)
      ocr.dispose()
      scene.dispose()
    }
    Object.assign(state, { source, regions: [], selectedId: null, crop: null, cropMode: false, view: 'split' })
    if (!source) queue.clear()
    message('')
    render()
  }
  async function load(file) {
    const revision = ++importRevision
    cancel()
    message('Opening screenshot…')
    try {
      const source = await importImage(file)
      if (revision !== importRevision) return URL.revokeObjectURL(source.url)
      replace(source)
    } catch (error) {
      if (revision === importRevision) message(error.message, 'error')
    }
  }
  function detect() {
    if (!direction.auto) return ''
    const hint = detectSource(state.regions.map(r => r.correctedText).join('\n'))
    if (hint && hint !== direction.pair.source) {
      direction.change(hint)
      state.regions.forEach(resetRegion)
      render()
    }
    return hint ? '' : ' Mixed or short text. Check the direction.'
  }

  async function run({ subset, readOnly = false } = {}) {
    if (job || !state.source) return
    job = new AbortController()
    const { signal } = job
    state.cropMode = false
    render()
    const initial = direction.pair
    let reading = !subset
    let modelProgress = ''
    const prepare = pair => provider.prepare(pair, value => {
      if (signal.aborted) return
      modelProgress = 'Loading language model' + percent(value)
      if (!reading) message(modelProgress)
    }, signal).catch(error => error)

    // Start setup during the actual button gesture, before OCR has spent the
    // activation window. A model failure must never prevent OCR review.
    const setup = readOnly ? null : prepare(initial)
    let note = ''
    try {
      if (!subset) {
        const reader = $('#preset').value === 'scene' ? scene : ocr
        const regions = await reader.recognize(state.source, {
          crop: state.crop, preset: $('#preset').value, signal,
          onProgress(label, fraction) {
            if (!signal.aborted) message(label + percent(fraction))
          },
        })
        signal.throwIfAborted()
        reading = false
        if (!regions.length) {
          message('No text found. Crop closer, try Small text, or use a clearer screenshot.' +
            (state.regions.length ? ' Previous results kept.' : ''), 'warning')
          return
        }
        state.regions = regions
        state.selectedId = null
        note = detect()
        regions.forEach(resetRegion)
        message('Reviewing ' + regions.length + ' regions…')
        render()
        if (!regions.some(r => r.status === 'pending')) {
          message(summarize(regions) + '. Check the direction, correct a region or try a closer crop.', 'warning')
          return
        }
        if (readOnly) {
          message('Review the extracted text, then translate when ready.' + note)
          return
        }
      }
      const { pair } = direction
      message(modelProgress || 'Preparing translation…')
      const problem = await (initial.source === pair.source ? setup : prepare(pair))
      signal.throwIfAborted()
      if (problem) throw problem
      const pending = subset ?? state.regions.filter(r => r.status === 'pending')
      message('Translating 0 / ' + pending.length)
      await queue.run(pending, pair, { signal, onChange(done, count, region) {
        if (region.status === 'done') {
          region.nativeText = region.translatedText
          region.manual = false
          applyTerm(region)
        }
        message('Translating ' + done + ' / ' + count)
        render()
      } })
      signal.throwIfAborted()
      const failed = state.regions.some(r => r.status === 'error')
      message(summarize(state.regions) + note, failed ? 'warning' : '')
    } catch (error) {
      if (!signal.aborted) message(error.message + (state.regions.length ? ' Extracted text is available below.' : ''), 'error')
    } finally {
      if (!signal.aborted) {
        job.abort()
        job = null
        render()
        probe(direction.pair)
      }
    }
  }

  $('#upload').onclick = () => $('#file').click()
  $('#file').onchange = event => {
    const [file] = event.target.files
    event.target.value = ''
    if (file) load(file)
  }
  $('#paste').onclick = async () => {
    const revision = ++importRevision
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find(type => type.startsWith('image/'))
        if (!type) continue
        const blob = await item.getType(type)
        if (revision === importRevision) load(blob)
        return
      }
      message('No image on the clipboard. Copy a screenshot or upload a file.', 'warning')
    } catch {
      message('Clipboard access blocked. Press Ctrl+V outside an editor or use Upload.', 'warning')
    }
  }
  const available = () => !panel.hidden && !document.querySelector('dialog[open]')
  document.addEventListener('paste', event => {
    if (!available() || event.target.closest('input, textarea, [contenteditable]')) return
    const file = [...event.clipboardData.files].find(f => f.type.startsWith('image/'))
    if (!file) return
    event.preventDefault()
    load(file)
  })
  for (const event of ['dragover', 'drop']) {
    document.addEventListener(event, e => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      if (!available()) return
      panel.classList.remove('dragging')
      if (event === 'drop') load(e.dataTransfer.files[0])
      else panel.classList.add('dragging')
    })
  }
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) panel.classList.remove('dragging') })
  $('#remove').onclick = () => { importRevision++; replace(null); $('#upload').focus() }
  $('#crop').onclick = () => { state.cropMode = !state.cropMode; render() }
  $('#reset-crop').onclick = () => { state.crop = null; state.cropMode = false; render() }
  $('#boxes').onchange = e => { state.boxes = e.target.checked; render() }
  $('.opacity input').oninput = e => { state.opacity = Number(e.target.value); viewer.update(state) }
  panel.querySelectorAll('[data-view]').forEach(button => {
    button.onclick = () => { state.view = button.dataset.view; render() }
  })
  direction.bar.addEventListener('autochange', () => {
    if (!state.regions.length) return
    cancel()
    message(detect().trim())
    render()
  })
  $('#read').onclick = () => run()
  $('#ocr-only').onclick = () => run({ readOnly: true })
  $('#cancel').onclick = cancel
  $('#retry-failed').onclick = () => run({ subset: state.regions.filter(r => r.status === 'error') })
  $('#translate-regions').onclick = () => run({ subset: state.regions.filter(r => r.status === 'pending') })
  render()
  return {
    refresh() { probe(direction.pair) },
    dispose() {
      importRevision++
      // The DOM may already be detached during page teardown. Release the
      // resources directly, without rendering a new empty workspace.
      job?.abort()
      if (state.source) URL.revokeObjectURL(state.source.url)
      queue.clear()
      viewer.destroy()
      ocr.dispose()
      scene.dispose()
    },
  }
}
