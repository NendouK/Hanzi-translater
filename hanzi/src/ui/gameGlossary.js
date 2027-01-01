import { icon } from './icons.js'

// Editable suggestions for image labels. They never serve as a translation
// provider, and changes stay in this particular workspace until reload.
const examples = [
  ['设置', 'Settings'], ['角色', 'Character'], ['武器', 'Weapons'], ['军团', 'Clan'],
  ['仓库', 'Inventory'], ['军备', 'Armory'], ['商城', 'Shop'], ['交易行', 'Marketplace'],
  ['活动', 'Events'], ['背包', 'Backpack'], ['图鉴', 'Collection'],
  ['主武器', 'Primary weapon'], ['副武器', 'Secondary weapon'], ['近战武器', 'Melee weapon'],
  ['破片手雷', 'Frag grenade'], ['武器成长', 'Weapon progression'],
  ['武器合成', 'Weapon crafting'], ['枪械改造', 'Weapon mods'], ['去装备', 'Equip'],
  ['进入靶场', 'Enter firing range'], ['任务', 'Missions'], ['组队', 'Team up'],
  ['匹配', 'Matchmaking'], ['精准度', 'Accuracy'], ['伤害', 'Damage'],
]

export function createGameGlossary(button, onChange) {
  let enabled = false
  let terms = new Map(examples)
  const dialog = document.createElement('dialog')
  dialog.id = 'game-glossary'
  dialog.className = 'frame'
  dialog.setAttribute('aria-labelledby', 'glossary-title')
  dialog.setAttribute('aria-describedby', 'glossary-help')
  dialog.innerHTML = `
    <form method="dialog" autocomplete="off" novalidate>
      <div class="drawer-header">
        <h2 id="glossary-title">Game terms</h2>
        <button type="button" class="icon-btn" id="glossary-close" title="Close without saving (Esc)" aria-label="Close without saving">${icon('close')}</button>
      </div>
      <label class="toggle"><input id="glossary-enable" type="checkbox" autofocus>Use game terms in images</label>
      <p id="glossary-help">After the translator processes an image, these terms apply only to exact Chinese label matches. See the translator’s wording in OCR review. These examples are unofficial and depend on context.</p>
      <div class="glossary-tools">
        <input id="glossary-search" type="search" aria-label="Find a Chinese or English term" placeholder="Find a term" spellcheck="false">
        <button type="button" id="glossary-add">Add term</button>
      </div>
      <div class="glossary-columns hud-label" aria-hidden="true"><span>Chinese</span><span>English</span></div>
      <div id="glossary-list"></div>
      <p id="glossary-empty" hidden></p>
      <p id="glossary-error" role="alert"></p>
      <div class="glossary-actions">
        <p>Changes last until you reload or close this tab.</p>
        <button type="button" id="glossary-cancel">Cancel</button>
        <button class="primary" type="submit" id="glossary-apply">Apply</button>
      </div>
    </form>`
  document.body.append(dialog)

  const get = selector => dialog.querySelector(selector)
  const checkbox = get('#glossary-enable')
  const search = get('#glossary-search')
  const add = get('#glossary-add')
  const list = get('#glossary-list')
  const error = get('#glossary-error')
  const empty = get('#glossary-empty')
  const state = document.createElement('span')
  state.className = 'glossary-state'
  state.textContent = 'Off'
  button.append(' ', state)
  button.dataset.enabled = 'false'
  button.setAttribute('aria-controls', dialog.id)
  button.setAttribute('aria-haspopup', 'dialog')

  function filter() {
    const query = search.value.trim().toLowerCase()
    let matches = 0
    for (const row of list.children) {
      row.hidden = ![...row.querySelectorAll('input')].some(input => input.value.toLowerCase().includes(query))
      if (!row.hidden) matches++
    }
    empty.hidden = matches > 0
    empty.textContent = query ? 'No matching terms.' : 'Add a term to start your list.'
    list.hidden = !matches
  }

  function clearError() {
    error.textContent = ''
    list.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid')
  }

  function invalid(input, message) {
    // Invalid edits may be hidden by a search. Always reveal the offending row.
    search.value = ''
    filter()
    input.setAttribute('aria-invalid', 'true')
    error.textContent = message
    input.focus()
  }

  function makeRow(source, target) {
    const row = document.createElement('div')
    row.className = 'glossary-row'
    row.innerHTML = `
      <input name="chinese" lang="zh-Hans" spellcheck="false" required>
      <input name="english" lang="en" spellcheck="false" required>
      <button type="button" class="glossary-delete icon-btn" title="Delete term">${icon('delete')}</button>`
    const [chinese, english, remove] = row.children
    chinese.value = source
    english.value = target
    remove.onclick = () => {
      const visible = [...list.querySelectorAll('.glossary-row:not([hidden])')]
      const index = visible.indexOf(row)
      const next = visible[index + 1] ?? visible[index - 1]
      row.remove()
      clearError()
      numberRows()
      filter()
      const focus = next?.querySelector('input') ?? add
      focus.focus()
    }
    return row
  }

  function numberRows() {
    Array.from(list.children).forEach((row, i) => {
      const [chinese, english, remove] = row.children
      chinese.setAttribute('aria-label', 'Chinese label ' + (i + 1))
      english.setAttribute('aria-label', 'English term ' + (i + 1))
      remove.setAttribute('aria-label', 'Delete term ' + (i + 1))
    })
  }

  button.onclick = () => {
    // Edits are drafts. Cancel and Escape leave both the terms and switch intact.
    checkbox.checked = enabled
    search.value = ''
    list.replaceChildren(...Array.from(terms, ([zh, en]) => makeRow(zh, en)))
    numberRows()
    filter()
    clearError()
    dialog.showModal()
    list.scrollTop = 0
  }
  function close() {
    dialog.close()
    list.replaceChildren()
    search.value = ''
    button.focus({ preventScroll: true })
  }
  get('#glossary-close').onclick = get('#glossary-cancel').onclick = close
  dialog.oncancel = event => {
    event.preventDefault()
    close()
  }
  search.oninput = filter
  search.onkeydown = event => {
    if (event.isComposing) return
    // Chrome otherwise consumes the first Escape to clear a nonempty search.
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
    if (event.key === 'Enter') event.preventDefault()
  }
  list.oninput = clearError
  add.onclick = () => {
    clearError()
    search.value = ''
    const row = makeRow('', '')
    list.append(row)
    numberRows()
    filter()
    row.querySelector('input').focus()
  }

  get('form').onsubmit = event => {
    event.preventDefault()
    clearError()
    const proposed = new Map()
    for (const row of list.children) {
      const [chinese, english] = row.children
      const source = chinese.value.trim()
      const target = english.value.trim()
      if (!/\p{Script=Han}/u.test(source)) return invalid(chinese, 'Enter a Chinese label.')
      if (!target) return invalid(english, 'Enter the English wording for this label.')
      if (proposed.has(source)) return invalid(chinese, 'This Chinese label already has an entry. Use one entry per label.')
      proposed.set(source, target)
    }
    terms = proposed
    enabled = checkbox.checked
    state.textContent = enabled ? 'On' : 'Off'
    button.dataset.enabled = String(enabled)
    close()
    onChange()
  }

  return {
    resolve(source, nativeText) {
      // Never match a substring, rewrite a sentence, or fill a failed request.
      if (!enabled || !nativeText?.trim()) return nativeText
      return terms.get(source) ?? nativeText
    },
  }
}
