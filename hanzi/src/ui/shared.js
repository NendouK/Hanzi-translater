import { pairFor } from '../core/language.js'
import { icon } from './icons.js'

export const $ = selector => document.querySelector(selector)
export const langName = code => code === 'en' ? 'English' : '简体中文'

let timer
export function notify(message) {
  const toast = $('.toast')
  clearTimeout(timer)
  toast.textContent = message
  timer = setTimeout(() => { toast.textContent = '' }, 3400)
}

export async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    notify('Copied to clipboard')
  } catch {
    notify('Clipboard blocked. Select the text and press Ctrl+C.')
  }
}

export function iconButton(name, label, id = '') {
  return `<button ${id ? 'id="' + id + '"' : ''} class="icon-btn" title="${label}" aria-label="${label}">${icon(name)}</button>`
}

const defaults = { text: 'en', image: 'zh-Hans', textAuto: true, imageAuto: false, motion: true, background: true }
export const prefs = { ...defaults }
try {
  const saved = JSON.parse(localStorage.getItem('hanzi.settings'))
  for (const [key, value] of Object.entries(defaults)) {
    if (typeof value === 'string' ? ['en', 'zh-Hans'].includes(saved?.[key]) : typeof saved?.[key] === 'boolean') {
      prefs[key] = saved[key]
    }
  }
} catch { /* Private browsing can disable storage. Session settings still work. */ }

export function savePrefs() {
  try { localStorage.setItem('hanzi.settings', JSON.stringify(prefs)) }
  catch { notify('Settings will apply to this tab only.') }
}

export function directionBar(mode, onChange) {
  const bar = document.createElement('div')
  bar.className = 'direction'
  bar.innerHTML = `
    <div class="from"><span class="language"></span>
      <label class="toggle" title="Use a Han and Latin script heuristic. Mixed or short text keeps the selected direction.">
        <input type="checkbox" id="${mode}-auto">Auto detect
      </label>
    </div>
    ${iconButton('swap', 'Swap languages', mode + '-swap')}
    <div class="to"><span class="language"></span></div>`
  const checkbox = bar.querySelector('input')
  let pair = pairFor(prefs[mode])
  function draw() {
    checkbox.checked = prefs[mode + 'Auto']
    bar.querySelectorAll('.language').forEach((el, i) => {
      const code = i ? pair.target : pair.source
      el.innerHTML = `<span class="code">${code === 'en' ? 'EN' : 'ZH'}</span><b lang="${code}">${langName(code)}</b>`
    })
  }
  function change(source, manual = false) {
    if (manual) {
      prefs[mode + 'Auto'] = false
      prefs[mode] = source
      savePrefs()
    }
    const changed = pair.source !== source
    pair = pairFor(source)
    draw()
    if (changed) onChange(manual)
  }
  bar.querySelector('button').onclick = () => change(pair.target, true)
  checkbox.onchange = () => {
    prefs[mode + 'Auto'] = checkbox.checked
    if (!checkbox.checked) prefs[mode] = pair.source
    savePrefs()
    bar.dispatchEvent(new Event('autochange'))
  }
  draw()
  return { bar, change, get pair() { return pair }, get auto() { return checkbox.checked } }
}

// An availability probe never requests a model or submits text.
export function engineStatus(container, provider) {
  const status = document.createElement('div')
  status.className = 'engine'
  status.innerHTML = '<i aria-hidden="true"><b></b><b></b><b></b><b></b></i><span>Browser Translator</span><span class="model"></span>'
  container.append(status)
  const model = status.querySelector('.model')
  const name = status.querySelector('span')
  let revision = 0
  function report(message, state) {
    status.dataset.state = state
    model.textContent = message
  }
  return async pair => {
    const id = ++revision
    report('Checking…', 'checking')
    try {
      const state = await provider.availability(pair)
      if (id !== revision) return
      name.textContent = provider.engineName?.(pair) ?? 'Browser Translator'
      report({
        available: 'Ready', downloading: 'Downloading…', downloadable: 'Setup on first use',
        unavailable: 'Unavailable · Check device support and storage',
      }[state] ?? 'Unknown', state)
    } catch (error) {
      if (id === revision) report(error.message, 'unavailable')
    }
  }
}

export const percent = progress => Number.isFinite(progress) ? ' · ' + Math.round(progress * 100) + '%' : ''
