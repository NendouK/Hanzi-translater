// Small, squared-off 24-unit glyphs. No external icon service or webfont.
const paths = {
  text: 'M3 8V4H21V8M12 5V20M8 20H16',
  image: 'M3 4H21V20H3ZM3 17L9 11L14 16L17 13L21 17M15 8H17V10H15Z',
  history: 'M3 4V10H9M3 10A9 9 0 1 1 4 17M12 7V13L16 15',
  settings: 'M10 2H14L15 5L17 6L20 5L22 9L20 11V13L22 15L20 19L17 18L15 19L14 22H10L9 19L7 18L4 19L2 15L4 13V11L2 9L4 5L7 6L9 5ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
  close: 'M5 5L19 19M19 5L5 19',
  swap: 'M3 8H20L15 3M21 16H4L9 21',
  translate: 'M5 4H19V6H5ZM3 10H15M3 15H11M3 20H8M13 21L17 11L21 21M15 18H19',
  copy: 'M8 8H20V21H8ZM4 16V3H15',
  edit: 'M4 20L5 15L17 3L21 7L9 19ZM14 6L18 10',
  listen: 'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
  paste: 'M8 5H4V21H20V5H16M8 3H16V7H8ZM8 12H16M8 16H14',
  upload: 'M3 15V20H21V15M12 16V3M6 9L12 3L18 9',
  arrow: 'M2 12H21M14 5L21 12L14 19',
  crop: 'M6 2V18H22M2 6H18V22M11 13L22 2',
  reset: 'M4 5V11H10M4 11A8 8 0 1 1 6 18',
  expand: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  check: 'M3 12L9 18L21 5',
  stop: 'M5 5H19V19H5Z',
  delete: 'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
  split: 'M3 4H21V20H3ZM12 4V20',
  scan: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15M2 12H22',
  keyboard: 'M2 5H22V19H2ZM5 9H7M9 9H11M13 9H15M17 9H19M5 12H7M9 12H11M13 12H15M17 12H19M8 15H16',
}

export function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="miter"><path d="${paths[name]}"/></svg>`
}

export function addIcons(parent) {
  for (const button of parent.querySelectorAll('[data-icon]')) {
    button.insertAdjacentHTML('afterbegin', icon(button.dataset.icon))
  }
}
