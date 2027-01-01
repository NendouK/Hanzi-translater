import '@fontsource/pixelify-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './styles/hud.css'
import './styles/workspace.css'
import './styles/viewer.css'
import './styles/glossary.css'
import { TranslationProvider } from './core/translationProvider.js'
import { pairFor } from './core/language.js'
import { createBackground } from './ui/background.js'
import { textWorkspace } from './ui/textWorkspace.js'
import { imageWorkspace } from './ui/imageWorkspace.js'
import { addIcons, icon } from './ui/icons.js'
import { $, iconButton, prefs, savePrefs } from './ui/shared.js'

addIcons(document)
const sky = createBackground()
sky(prefs)
const history = []
const provider = new TranslationProvider()
const text = textWorkspace(provider, item => {
  history.unshift(item)
  if (history.length > 30) history.pop()
})
const image = imageWorkspace(provider)
const tabs = [...document.querySelectorAll('[role=tab]')]

function activate(tab) {
  for (const button of tabs) {
    const current = button === tab
    button.setAttribute('aria-selected', current)
    button.tabIndex = current ? 0 : -1
    document.getElementById(button.getAttribute('aria-controls')).hidden = !current
  }
  const inImage = tab === tabs[1]
  $('main').classList.toggle('wide', inImage)
  if (inImage) text.stopSpeech()
  const workspace = inImage ? image : text
  workspace.refresh()
}
for (const tab of tabs) {
  tab.onclick = () => activate(tab)
  tab.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] : tabs.find(item => item !== tab)
    activate(next)
    next.focus()
  }
}

const drawer = $('#drawer')
const content = $('#drawer-content')
const close = drawer.querySelector('button')
close.onclick = () => drawer.close()
drawer.onclose = () => content.replaceChildren()
drawer.onclick = event => {
  if (event.target !== drawer) return
  const { top, bottom, left, right } = drawer.getBoundingClientRect()
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) drawer.close()
}
function show(title) {
  $('#drawer-title').textContent = title
  if (!drawer.open) drawer.showModal()
}

function showHistory() {
  content.innerHTML = '<p>Up to 30 text translations stay in this tab until you reload or close it.</p>'
  if (!history.length) content.insertAdjacentHTML('beforeend', '<p>No translations yet.</p>')
  else {
    const clear = document.createElement('button')
    clear.textContent = 'Clear all'
    clear.onclick = () => { history.length = 0; showHistory(); close.focus() }
    content.append(clear)
    history.forEach((item, index) => {
      const row = document.createElement('article')
      row.className = 'history-item'
      row.innerHTML = `<p></p><p></p><div>
        <button>${icon('reset')}Restore</button>
        ${iconButton('copy', 'Copy translation')}
        ${iconButton('delete', 'Delete translation')}</div>`
      const [input, output] = row.querySelectorAll('p')
      input.lang = item.source
      output.lang = pairFor(item.source).target
      input.textContent = item.text
      output.textContent = item.output
      const [restore, clipboard, remove] = row.querySelectorAll('button')
      restore.onclick = () => {
        drawer.close()
        activate(tabs[0])
        text.restore(item)
      }
      clipboard.onclick = async () => {
        try {
          await navigator.clipboard.writeText(item.output)
          clipboard.innerHTML = icon('check')
          clipboard.title = 'Copied'
        } catch { clipboard.textContent = 'Select text to copy' }
      }
      remove.onclick = () => { history.splice(index, 1); showHistory(); close.focus() }
      content.append(row)
    })
  }
  show('History')
}
$('#history').onclick = showHistory

$('#settings').onclick = () => {
  content.innerHTML = `
    <label class="toggle"><input type="checkbox" name="background">Night sky</label>
    <label class="toggle"><input type="checkbox" name="motion">Motion</label>
    <p>Motion follows your device’s reduced motion setting. Turn off the night sky for a plain background.</p>
    <h3>Translation &amp; privacy</h3>
    <p>Chrome or Edge may download models on first use. If you enable local LibreTranslate, only text is sent to the translator on this computer; screenshots stay in this tab. No hosted translation fallback. The browser or OS may use an online service for speech.</p>
    <p>Only display and language preferences are saved. Auto detect uses Han and Latin characters. Check the direction for slang, names and mixed chat.</p>`
  for (const field of content.querySelectorAll('input')) {
    field.checked = prefs[field.name]
    field.onchange = () => {
      prefs[field.name] = field.checked
      savePrefs()
      sky(prefs)
    }
  }
  show('Settings')
}

window.addEventListener('pagehide', event => {
  text.stopSpeech()
  if (event.persisted) return
  image.dispose()
  text.dispose()
  provider.dispose()
})
