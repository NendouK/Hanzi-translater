import { fitImage, toImagePoint, cropBounds, keyboardCrop, labelSlots, layoutLabel } from '../core/geometry.js'
import { icon } from './icons.js'

const names = { original: 'Original', translated: 'Translated' }
const labelFont = 'Arial, "Microsoft YaHei", "PingFang SC", sans-serif'
const cropHelp = 'Drag to select. Use arrows to move, Shift + arrows to resize, then Enter to apply.'

function svg(tag, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  return node
}

function renderLabel(group, label) {
  const { rect, lines, size, compact } = label
  group.append(svg('rect', { ...rect, class: 'translation-back' }))
  lines.forEach((line, i) => {
    const text = svg('text', {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2 + size * (0.34 + (i - (lines.length - 1) / 2) * 1.15),
      'font-size': size, 'font-family': labelFont, 'text-anchor': 'middle',
      class: compact ? 'compact-label' : 'full-label',
    })
    text.textContent = line
    group.append(text)
  })
}

function createCard(variant) {
  const card = document.createElement('figure')
  card.className = 'image-card'
  card.innerHTML = `
    <figcaption>
      <span class="hud-label">${icon(variant === 'original' ? 'image' : 'translate')}${names[variant]}</span>
      <span class="image-hint"></span>
    </figcaption>
    <div class="image-well"></div>`
  return card
}

function createModal() {
  const modal = document.createElement('dialog')
  modal.id = 'image-preview'
  modal.setAttribute('aria-labelledby', 'preview-title')
  modal.innerHTML = `
    <div class="preview-bar">
      <h2 class="hud-label" id="preview-title"></h2>
      <button id="preview-crop" title="Select an OCR area">${icon('crop')}Crop</button>
      <button id="preview-reset" class="icon-btn" title="Reset crop" aria-label="Reset crop">${icon('reset')}</button>
      <button id="preview-close" class="icon-btn" title="Close preview (Esc)" aria-label="Close preview" autofocus>${icon('close')}</button>
    </div>
    <div class="preview-well"></div>
    <div class="preview-info">
      <span class="preview-help"></span>
      <div class="preview-words" aria-live="polite" tabindex="0"></div>
      <button id="preview-inspect">Inspect</button>
    </div>`
  document.body.append(modal)
  return modal
}

export function createViewer(container, { onCrop, onSelect, onCropMode }) {
  const modal = createModal()
  const cropButton = modal.querySelector('#preview-crop')
  const resetButton = modal.querySelector('#preview-reset')
  const closeButton = modal.querySelector('#preview-close')
  const inspectButton = modal.querySelector('#preview-inspect')
  const well = modal.querySelector('.preview-well')
  const cards = new Map()
  const context = document.createElement('canvas').getContext('2d')
  context.font = 'bold 100px ' + labelFont
  const measure = text => context.measureText(text).width / 100

  let state, sourceUrl
  let slots = []
  let preview, opener, scrollPosition
  let draft, drag

  container.classList.add('image-viewer')

  function updateCrop() {
    const region = draft ?? state.crop
    for (const stage of [...cards.values(), preview]) {
      if (!stage) continue
      stage.cropLayer.replaceChildren()
      if (region) {
        stage.cropLayer.append(
          svg('rect', { ...region, class: 'crop-shadow' }),
          svg('rect', { ...region, class: 'crop-rect' }),
        )
      }
    }
  }

  function cancelDraft() {
    draft = drag = null
    updateCrop()
  }

  function handleKeys(event, expanded) {
    if (event.key === 'Escape' && state.cropMode && !expanded) {
      onCropMode(false)
      return
    }
    if (state.cropMode && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      if (draft) onCrop(draft)
      return
    }
    if (!event.key.startsWith('Arrow')) return
    if (state.cropMode) {
      event.preventDefault()
      draft = keyboardCrop(draft ?? state.crop, state.source, event.key, event.shiftKey)
      updateCrop()
    } else if (expanded && state.regions.length) {
      event.preventDefault()
      const current = state.regions.findIndex(region => region.id === state.selectedId)
      const delta = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1
      const count = state.regions.length
      const index = current === -1 ? 0 : (current + delta + count) % count
      onSelect(state.regions[index].id)
    }
  }

  function bindInput(stage) {
    const { frame, expanded, variant } = stage
    const toPoint = event => toImagePoint(event, frame.getBoundingClientRect(), state.source)
    let suppressClick = false
    frame.addEventListener('keydown', event => handleKeys(event, expanded))
    frame.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return
      suppressClick = state.cropMode
      if (!state.cropMode) return
      frame.setPointerCapture(event.pointerId)
      drag = { start: toPoint(event), pointerId: event.pointerId }
    })
    frame.addEventListener('pointermove', event => {
      if (drag?.pointerId !== event.pointerId) return
      draft = cropBounds(drag.start, toPoint(event))
      updateCrop()
    })
    frame.addEventListener('pointerup', event => {
      if (drag?.pointerId !== event.pointerId) return
      const crop = cropBounds(drag.start, toPoint(event))
      drag = draft = null
      if (crop.width > 1 && crop.height > 1) onCrop(crop)
      else updateCrop()
    })
    frame.addEventListener('lostpointercapture', event => {
      if (drag?.pointerId === event.pointerId) cancelDraft()
    })
    frame.addEventListener('click', event => {
      // A synthesized click follows pointerup even after onCrop exits crop mode.
      if ((suppressClick && event.detail) || state.cropMode) return
      if (!expanded) {
        openPreview(variant, frame)
        return
      }
      const { x, y } = toPoint(event)
      const hit = state.regions.find((region, i) => {
        const rect = variant === 'translated' && slots[i].label ? slots[i].label.rect : region.bbox
        return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height
      })
      if (hit) onSelect(hit.id)
    })
  }

  function createStage(parent, variant, expanded) {
    const { width, height, url } = state.source
    const frame = document.createElement(expanded ? 'div' : 'button')
    frame.className = 'image-stage'
    frame.dataset.variant = variant
    if (expanded) {
      frame.tabIndex = 0
      frame.setAttribute('role', 'group')
    } else {
      frame.type = 'button'
      parent.style.aspectRatio = width + ' / ' + height
    }
    const image = new Image()
    image.alt = ''
    image.draggable = false
    image.src = url
    const layers = svg('svg', { viewBox: '0 0 ' + width + ' ' + height, class: 'image-layers', 'aria-hidden': true })
    const regionsLayer = svg('g')
    const cropLayer = svg('g')
    layers.append(regionsLayer, cropLayer)
    frame.append(image, layers)
    parent.append(frame)

    const observer = new ResizeObserver(([entry]) => {
      const fit = fitImage({ width, height }, entry.contentRect)
      frame.style.width = fit.width + 'px'
      frame.style.height = fit.height + 'px'
    })
    observer.observe(parent)
    const stage = { frame, layers, regionsLayer, cropLayer, observer, expanded, variant }
    bindInput(stage)
    return stage
  }

  function renderStage(stage) {
    const { frame, variant, expanded, layers, regionsLayer } = stage
    const translated = variant === 'translated'
    const action = expanded ? ' screenshot. Use arrows to inspect text regions.' : ' screenshot. Click to enlarge.'
    frame.classList.toggle('is-cropping', state.cropMode)
    frame.setAttribute('aria-label', names[variant] + (state.cropMode ? ' screenshot. ' + cropHelp : action))
    if (stage.card) {
      frame.setAttribute('aria-haspopup', state.cropMode ? 'false' : 'dialog')
      stage.card.querySelector('.image-hint').textContent = state.cropMode ? 'Drag to select' : 'Click to enlarge'
    }
    layers.setAttribute('lang', state.target)
    layers.style.setProperty('--backing', state.opacity)
    layers.classList.toggle('show-boxes', state.boxes && !translated)
    if (stage.slots !== slots) {
      stage.slots = slots
      stage.rows = slots.map(() => ({ group: svg('g'), label: undefined }))
      regionsLayer.replaceChildren(...stage.rows.map(row => row.group))
    }
    // A completed translation updates just one group. Neither the decoded
    // image nor any of its fitted dimensions changes as the queue progresses.
    state.regions.forEach((region, i) => {
      const row = stage.rows[i]
      const label = (translated && slots[i].label) || null
      const selected = region.id === state.selectedId
      if (row.id !== region.id) {
        row.id = region.id
        row.group.dataset.regionId = region.id
      }
      if (row.label !== label) {
        row.label = label
        row.group.replaceChildren()
        if (label) renderLabel(row.group, label)
        row.group.append(svg('rect', { ...(label?.rect ?? region.bbox), class: 'region-outline' }))
      }
      if (row.selected !== selected) {
        row.selected = selected
        row.group.classList.toggle('is-selected', selected)
      }
    })
  }

  function renderPreview() {
    renderStage(preview)
    const info = modal.querySelector('.preview-info')
    const help = modal.querySelector('.preview-help')
    const words = modal.querySelector('.preview-words')
    const index = state.regions.findIndex(region => region.id === state.selectedId)
    const region = state.regions[index]
    const showWords = Boolean(region && !state.cropMode)
    cropButton.setAttribute('aria-pressed', String(state.cropMode))
    resetButton.disabled = !state.crop
    info.hidden = !state.cropMode && !state.regions.length
    help.hidden = showWords
    words.hidden = inspectButton.hidden = !showWords
    if (showWords) {
      const text = preview.variant === 'translated' && region.translatedText
      const value = '#' + (index + 1) + '  ' + (text || region.correctedText || region.sourceText)
      if (words.textContent !== value) {
        words.textContent = value
        words.scrollTop = 0
      }
      words.lang = text ? state.target : state.target === 'en' ? 'zh-Hans' : 'en'
    } else {
      help.textContent = state.cropMode ? cropHelp : 'Select a text region or use the arrow keys to inspect it.'
    }
  }

  function openPreview(variant, button) {
    opener = button
    scrollPosition = [window.scrollX, window.scrollY]
    modal.querySelector('#preview-title').textContent = names[variant]
    preview = createStage(well, variant, true)
    renderPreview()
    updateCrop()
    modal.showModal()
    closeButton.focus({ preventScroll: true })
  }

  function closePreview() {
    if (!preview) return
    preview.observer.disconnect()
    preview = null
    well.replaceChildren()
    modal.querySelector('.preview-words').textContent = ''
    cancelDraft()
    modal.close()
    opener.focus({ preventScroll: true })
    opener = null
    window.scrollTo({ left: scrollPosition[0], top: scrollPosition[1], behavior: 'instant' })
  }

  closeButton.onclick = closePreview
  cropButton.onclick = () => {
    onCropMode(!state.cropMode)
    preview.frame.focus()
  }
  resetButton.onclick = () => {
    cancelDraft()
    onCrop(null)
    preview.frame.focus()
  }
  inspectButton.onclick = () => {
    closePreview()
    onSelect(state.selectedId)
  }
  modal.oncancel = event => {
    event.preventDefault()
    closePreview()
  }
  modal.onclick = event => {
    if (event.target === modal || event.target === well) closePreview()
  }
  modal.onkeydown = event => {
    if (event.target === closeButton && event.key.startsWith('Arrow')) handleKeys(event, true)
    if (event.key !== 'Tab') return
    const stops = [...modal.querySelectorAll('button:enabled, [tabindex="0"]')].filter(el => el.getClientRects().length)
    const first = stops[0]
    const last = stops.at(-1)
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault()
      const next = event.shiftKey ? last : first
      next.focus()
    }
  }

  function removeCard(variant) {
    const stage = cards.get(variant)
    stage.observer.disconnect()
    stage.card.remove()
    cards.delete(variant)
  }

  function update(next) {
    const replaced = next.source?.url !== sourceUrl
    if (replaced) {
      closePreview()
      for (const variant of cards.keys()) removeCard(variant)
      slots = []
    }
    sourceUrl = next.source?.url
    state = next
    if (replaced || !state.cropMode) draft = drag = null
    if (!state.source) return

    if (slots.length !== state.regions.length || slots.some((slot, i) => slot.bbox !== state.regions[i].bbox)) {
      slots = labelSlots(state.regions, state.source)
    }
    slots.forEach((slot, i) => {
      const text = state.regions[i].translatedText
      if (slot.text !== text) {
        slot.text = text
        slot.label = text ? layoutLabel(slot, text, i + 1, measure) : null
      }
    })
    container.classList.toggle('is-split', state.view === 'split')
    for (const variant of Object.keys(names)) {
      if (state.view !== 'split' && state.view !== variant) {
        if (cards.has(variant)) removeCard(variant)
        continue
      }
      if (!cards.has(variant)) {
        const card = createCard(variant)
        if (variant === 'original') container.prepend(card)
        else container.append(card)
        const stage = createStage(card.querySelector('.image-well'), variant, false)
        stage.card = card
        cards.set(variant, stage)
      }
      renderStage(cards.get(variant))
    }
    if (preview) renderPreview()
    updateCrop()
  }

  function destroy() {
    closePreview()
    for (const variant of cards.keys()) removeCard(variant)
    modal.remove()
    slots = []
    state = null
  }

  return { update, destroy }
}
