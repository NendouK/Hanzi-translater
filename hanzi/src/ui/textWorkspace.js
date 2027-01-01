import { detectSource } from '../core/language.js'
import { $, copy, directionBar, engineStatus, iconButton, notify, percent } from './shared.js'
import { icon } from './icons.js'

export function textWorkspace(provider, record) {
  const panel = $('#text-mode')
  const direction = directionBar('text', swapped => {
    if (swapped && result.value) input.value = result.value
    invalidate()
    probe(direction.pair)
    if (swapped) input.focus()
  })
  const tools = (side, label) => `
    ${iconButton('listen', 'Listen to ' + label, side + '-listen')}
    ${iconButton('copy', 'Copy ' + label, side + '-copy')}`
  panel.innerHTML = `
    <div class="fields">
      <div class="field input">
        <textarea id="source" placeholder="Type or paste text here…" aria-label="Source text" spellcheck="false" autocomplete="off"></textarea>
        <div class="field-tools">
          <span id="characters"></span>
          ${iconButton('close', 'Clear text', 'clear')}
          ${tools('source','original')}
        </div>
      </div>
      <div class="field result">
        <textarea id="result" placeholder="Translation will appear here" aria-label="Translation" readonly></textarea>
        <div class="field-tools">${tools('result','translation')}</div>
      </div>
    </div>
    <div class="actions">
      <div class="action-status"><div id="text-status" class="message" role="status"></div></div>
      <span class="shortcut" aria-hidden="true">${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} + Enter</span>
      <button id="translate" class="primary">Translate ${icon('arrow')}</button>
    </div>`
  panel.prepend(direction.bar)
  const input = $('#source')
  const result = $('#result')
  const action = $('#translate')
  const status = $('#text-status')
  const probe = engineStatus(panel.querySelector('.action-status'), provider)
  const speech = window.speechSynthesis
  let utterance, speaking, active, composing

  function voiceFor(code) {
    const target = code === 'en' ? 'en-us' : 'zh-cn'
    return speech?.getVoices().find(v => v.lang.toLowerCase().replace('_','-') === target)
  }
  function render() {
    const { source, target } = direction.pair
    input.lang = source
    result.lang = target
    const count = Array.from(input.value).length
    $('#characters').textContent = count + (count === 1 ? ' character' : ' characters')
    $('#clear').disabled = !input.value
    action.disabled = !input.value.trim()
    action.innerHTML = active ? 'Cancel ' + icon('stop') : 'Translate ' + icon('arrow')
    for (const field of [input, result]) {
      const control = $('#' + field.id + '-listen')
      const stop = field === speaking
      const available = !!voiceFor(field.lang)
      const title = stop ? 'Stop speaking' : 'Listen to ' + (field === input ? 'original' : 'translation')
      control.title = available ? title : 'No ' + (field.lang === 'en' ? 'en-US' : 'zh-CN') + ' speech voice found on this device'
      control.setAttribute('aria-label', control.title)
      control.innerHTML = icon(stop ? 'stop' : 'listen')
      control.disabled = !field.value || !available
      $('#' + field.id + '-copy').disabled = !field.value
    }
  }
  function stopSpeech() {
    if (!utterance) return
    utterance = speaking = null
    speech.cancel()
    render()
  }
  function speak(field) {
    const stop = speaking === field
    stopSpeech()
    if (stop) return
    const voice = voiceFor(field.lang)
    if (!voice) return notify('No matching voice on this device.')
    const line = new SpeechSynthesisUtterance(field.value)
    line.voice = voice
    line.lang = voice.lang
    speaking = field
    utterance = line
    line.onend = line.onerror = event => {
      if (utterance !== line) return
      if (event.type === 'error') notify('Speech failed. Check your browser voice settings.')
      utterance = speaking = null
      render()
    }
    render()
    speech.speak(line)
  }
  function invalidate() {
    active?.abort()
    active = null
    stopSpeech()
    result.value = ''
    status.textContent = ''
    render()
  }
  function edit() {
    invalidate()
    if (!composing && direction.auto) {
      const hint = detectSource(input.value)
      if (hint && hint !== direction.pair.source) direction.change(hint)
      if (!hint && input.value.trim()) {
        status.textContent = 'Check the direction for short or mixed text.'
        status.dataset.tone = 'warning'
      }
    }
  }
  async function translate() {
    if (composing || !input.value.trim()) return
    if (active) return invalidate()
    invalidate()
    const { pair } = direction
    active = new AbortController()
    const { signal } = active
    render()
    status.dataset.tone = ''
    status.textContent = 'Preparing translation…'
    try {
      await provider.prepare(pair, fraction => {
        if (!signal.aborted) status.textContent = 'Loading language model' + percent(fraction)
      }, signal)
      signal.throwIfAborted()
      status.textContent = 'Translating…'
      const output = await provider.translate(input.value, pair, signal)
      signal.throwIfAborted()
      result.value = output
      record({ source: pair.source, text: input.value, output })
      status.textContent = 'Translation ready'
    } catch (error) {
      if (signal.aborted) return
      status.dataset.tone = 'error'
      status.textContent = error.message
    } finally {
      if (!signal.aborted) {
        active = null
        render()
        probe(pair)
      }
    }
  }
  for (const field of [input, result]) {
    $('#' + field.id + '-copy').onclick = () => copy(field.value)
    $('#' + field.id + '-listen').onclick = () => speak(field)
  }
  input.addEventListener('compositionstart', () => { composing = true })
  input.addEventListener('compositionend', () => { composing = false; edit() })
  input.oninput = edit
  direction.bar.addEventListener('autochange', edit)
  $('#clear').onclick = () => { input.value = ''; edit(); input.focus() }
  action.onclick = translate
  document.addEventListener('keydown', event => {
    if (panel.hidden || composing || event.isComposing || event.keyCode === 229 || document.querySelector('dialog[open]')) return
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.repeat) {
      event.preventDefault()
      if (!active) translate()
    }
  })
  speech?.addEventListener('voiceschanged', render)
  render()
  probe(direction.pair)
  return {
    stopSpeech,
    restore(item) {
      invalidate()
      direction.change(item.source, true)
      input.value = item.text
      result.value = item.output
      render()
      input.focus()
    },
    refresh() { probe(direction.pair) },
    dispose() {
      active?.abort()
      speech?.removeEventListener('voiceschanged', render)
      stopSpeech()
    },
  }
}
