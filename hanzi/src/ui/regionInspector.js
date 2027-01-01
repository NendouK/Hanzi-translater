import { copy, iconButton } from './shared.js'
import { icon } from './icons.js'

// Keep the actual textarea nodes alive while other regions finish or a user is
// composing a correction. Only a fresh OCR pass replaces the region list.
export function createInspector(root, { select, edit, retry, amend }) {
  root.innerHTML = `
    <div class="review-heading">
      <h2 class="hud-label"></h2>
      <button id="copy-ocr">${icon('copy')}Copy extracted text</button>
      <button id="copy-all">${icon('copy')}Copy all translated text</button>
    </div>
    <div class="region-list"></div>
    <dialog class="frame" aria-labelledby="amend-title" id="amend">
      <form method="dialog">
        <h2 class="hud-label" id="amend-title">Edit translation</h2>
        <p>Changes apply to this overlay only. Retranslating will replace your edit.</p>
        <textarea rows="4" required aria-label="Edited translation" spellcheck="false" autofocus></textarea>
        <div><button value="cancel" formnovalidate>Cancel</button>
        <button value="save" class="primary">Apply</button></div>
      </form>
    </dialog>`
  const dialog = root.querySelector('#amend')
  const editor = dialog.querySelector('textarea')
  let editing
  dialog.querySelector('form').onsubmit = event => {
    if (event.submitter?.value !== 'save') return
    if (!editor.value.trim()) {
      event.preventDefault()
      editor.setCustomValidity('Enter a translation or cancel.')
      editor.reportValidity()
      return
    }
    amend(editing, editor.value.trim())
  }
  editor.oninput = () => editor.setCustomValidity('')
  dialog.onclose = () => {
    editor.value = ''
    editor.setCustomValidity('')
    editing = null
  }
  const list = root.querySelector('.region-list')
  const original = root.querySelector('#copy-ocr')
  const translated = root.querySelector('#copy-all')
  const rows = new Map()
  let previous, activeRow
  original.onclick = () => copy(previous.map(r => r.correctedText).join('\n'))
  translated.onclick = () => copy(previous.map(r => r.translatedText).filter(Boolean).join('\n'))

  function makeRow(region) {
    const row = document.createElement('article')
    row.className = 'review-row'
    row.dataset.id = region.id
    row.innerHTML = `
      <div class="region-meta">
        <button class="select-region" title="Highlight in screenshot"></button>
        <span class="confidence"></span>
      </div>
      <div class="correct">
        <textarea rows="2" spellcheck="false" autocomplete="off"></textarea>
        ${iconButton('copy', 'Copy extracted region')}
      </div>
      <div class="answer">
        <div class="wording">
          <div class="region-output" tabindex="0"></div>
          <div class="native-wording" hidden></div>
        </div>
        ${iconButton('copy', 'Copy translated region')}
        ${iconButton('edit', 'Edit translation')}
      </div>
      <button class="retry">${icon('reset')}Retranslate</button>
      <div class="region-error" hidden></div>`
    const input = row.querySelector('textarea')
    const output = row.querySelector('.region-output')
    const confidence = row.querySelector('.confidence')
    const highlight = row.querySelector('.select-region')
    const again = row.querySelector('.retry')
    const low = region.status === 'review' || (region.confidence != null && region.confidence < 70)
    confidence.classList.toggle('low', low)
    confidence.textContent = region.confidence == null ? 'OCR unscored'
      : (low ? 'Review · ' : '') + 'OCR ' + region.confidence + '%'
    highlight.textContent = '#' + region.id
    highlight.setAttribute('aria-label', 'Highlight region ' + region.id)
    highlight.onclick = () => select(region.id, true)
    input.value = region.correctedText
    input.setAttribute('aria-label', 'Correct OCR region ' + region.id)
    input.title = 'Original OCR · ' + region.sourceText
    input.onfocus = () => select(region.id)
    input.oninput = () => edit(region, input.value)
    output.setAttribute('aria-label', 'Translation of region ' + region.id)
    row.querySelector('.correct button').onclick = () => copy(region.correctedText)
    row.querySelector('.answer button').onclick = () => copy(region.translatedText)
    const change = row.querySelector('.answer button:last-child')
    change.setAttribute('aria-label', 'Edit translation of region ' + region.id)
    change.onclick = () => {
      editing = region
      editor.lang = output.lang
      editor.value = region.translatedText
      dialog.showModal()
      editor.select()
    }
    again.setAttribute('aria-label', 'Retranslate region ' + region.id)
    again.onclick = () => retry(region)
    rows.set(region.id, { row, input, output, highlight, again, change })
    return row
  }

  function update(state, busy) {
    const { regions, selectedId, target } = state
    root.hidden = !regions.length
    if (previous !== regions) {
      if (dialog.open) dialog.close()
      rows.clear()
      activeRow = null
      list.replaceChildren(...regions.map(makeRow))
      previous = regions
      root.querySelector('h2').textContent = 'OCR review · ' + regions.length
    }
    if (!regions.length) return
    translated.disabled = !regions.some(region => region.translatedText)
    original.disabled = !regions.some(region => region.correctedText)
    if (activeRow !== selectedId) {
      rows.get(activeRow)?.highlight.setAttribute('aria-pressed', 'false')
      rows.get(selectedId)?.highlight.setAttribute('aria-pressed', 'true')
      activeRow = selectedId
    }
    for (const region of regions) {
      const current = rows.get(region.id)
      const { row, input, output, again, change } = current
      // Processing a new region should leave unrelated form controls alone.
      if (current.last && current.last.busy === busy && current.last.target === target &&
          current.last.nativeText === region.nativeText && current.last.manual === region.manual &&
          current.last.status === region.status && current.last.correctedText === region.correctedText &&
          current.last.translatedText === region.translatedText && current.last.error === region.error) continue
      current.last = { ...region, busy, target }
      input.lang = target === 'en' ? 'zh-Hans' : 'en'
      output.lang = target
      const value = region.translatedText || ({
        translating: 'Translating…',
        unchanged: 'Unchanged',
        review: 'Check the OCR, then translate this row.',
      }[region.status] ?? 'Awaiting translation')
      if (output.textContent !== value) output.textContent = value
      output.classList.toggle('empty', !region.translatedText)
      const note = row.querySelector('.native-wording')
      const different = region.nativeText && region.nativeText !== region.translatedText
      note.hidden = !region.translatedText || !(different || region.manual)
      note.textContent = note.hidden ? '' : (region.manual ? 'Your edit' : 'Game term') +
        (different ? ' · Translator returned “' + region.nativeText + '”' : '')
      row.querySelector('.correct button').disabled = !region.correctedText
      row.querySelector('.answer button').disabled = !region.translatedText
      change.disabled = busy || !region.correctedText.trim()
      const error = row.querySelector('.region-error')
      error.hidden = !region.error
      if (error.textContent !== region.error) error.textContent = region.error
      again.disabled = busy || !region.correctedText.trim()
    }
  }
  return { update, focus(id) { rows.get(id)?.input.focus() } }
}
