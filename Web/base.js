'use strict'
const $ = (id) => document.getElementById(id),
  all = (s) => [...document.querySelectorAll(s)]
const icons = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
  bell: '<path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7ZM10 20c.8 1.7 3.2 1.7 4 0"/>',
  bellOff: '<path d="m3 3 18 18m-2-7v-4a7 7 0 0 0-10-6m-4 3v3c0 5-2 5-2 7h13m-6 3c.8 1.7 3.2 1.7 4 0"/>',
  return: '<path d="m9 3-6 6 6 5M3 9c7-1 17-3 18 4 1 6-5 7-12 7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  moon: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  arrow: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  eye: '<path d="M1.8 12q10.2-16 20.4 0-10.2 16-20.4 0Z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bubble: '<path d="M4 4h16v13H9l-5 4Z"/><path d="M8 9h8m-8 4h4"/>',
  layers: '<path d="M3 7l9-5 9 5-9 5Zm0 5 9 5 9-5M3 17l9 5 9-5"/>',
  switch: '<path d="M3 7h17l-4-4M21 17H4l4 4"/>',
  blocks: '<rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="10" rx="2"/>',
  share: '<path d="M7 17 18 6M8 6h10v10"/>',
}
Object.assign(icons, {
  network:
    '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="2.7"/><circle cx="18" cy="19" r="2.7"/><path d="m9 11 6.5-5M9 13l6.5 5"/>',
  route:
    '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9"/>',
  book: '<path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 16a2 2 0 0 1 2-2h13M9 8h6"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.4M3 12h.4M3 18h.4"/>',
  play: '<path d="M6 3v18l15-9Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  prev: '<path d="M5 5v14m14-1L8 12l11-6Z"/>',
  next: '<path d="M19 5v14M5 18l11-6L5 6Z"/>',
  undo: '<path d="M4 11h11a5 5 0 0 1 0 10M9 6l-5 5 5 5"/>',
})

Object.assign(icons, {
  compass: '<circle cx="12" cy="12" r="9.1"/><path d="m16.1 7.9-2.4 5.8-5.8 2.4 2.4-5.8 5.8-2.4Z"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  sort: '<path d="M4 6h15M4 12h10M4 18h5"/>',
  pen: '<path d="m5 14-1 6 6-1L21 8l-5-5Zm8-8 5 5"/>',
  tick: '<path d="m4 13 5 5L20 6"/>',
  refresh: '<path d="M20 10a8 8 0 1 0-.5 6M20 4v6h-6"/>',
  settings:
    '<path d="M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
})
function ic(id) {
  return (
    '<svg class="icon" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[id] +
    '</svg>'
  )
}
all('[data-ic]').forEach((e) => (e.outerHTML = ic(e.dataset.ic)))
const cats = {
  get r() {
    return ui('模型与实验', 'Models')
  },
  get i() {
    return ui('人机协作', 'AI work')
  },
  get p() {
    return ui('产品创作', 'Products')
  },
  get w() {
    return ui('研究表达', 'Writing')
  },
  get e() {
    return ui('设备与工具', 'Devices')
  },
  get l() {
    return ui('阅读与评测', 'Reading')
  },
  get a() {
    return ui('日常事务', 'Personal')
  },
}
const dot = (c) => '<i class="marker" style="--c:var(--' + c + ')" aria-hidden="true"></i>'
const DAY = 86400
const pad = (n) => String(n).padStart(2, '0'),
  wd = (t) =>
    ui(
      '周' + '日一二三四五六'[weekdayNumber(t)],
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekdayNumber(t)],
    )
const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
function show(title, body) {
  closeOutlook()
  $('settingsTabs').hidden = true
  stopMoving()
  $('dt').textContent = title
  $('detail').innerHTML = body
  if (!$('modal').open) $('modal').showModal()
  $('modal').scrollTop = 0
  $('close').focus({ preventScroll: true })
}
$('close').onclick = () => $('modal').close()
$('modal').onclick = (e) => {
  if (
    e.target === $('modal') &&
    (e.clientX < $('modal').getBoundingClientRect().left ||
      e.clientX > $('modal').getBoundingClientRect().right ||
      e.clientY < $('modal').getBoundingClientRect().top ||
      e.clientY > $('modal').getBoundingClientRect().bottom)
  )
    $('modal').close()
}
function draft(title, prompt, id, context) {
  show(
    title,
    '<p>' +
      context +
      '</p><div class="prompt">' +
      ui(
        '接续草稿 · 可编辑，不会自动发送',
        'Edit this draft before you copy it. Nothing is sent automatically.',
      ) +
      '</div><textarea id="copyText" aria-label="' +
      ui('接续草稿', 'Follow-up draft') +
      '">' +
      esc(prompt) +
      '</textarea><div class="row split"><button class="action" id="copy">' +
      ui('复制草稿', 'Copy draft') +
      '</button>' +
      link(id) +
      '</div><span role="status" id="copied" class="note"></span>',
  )
  $('copy').onclick = async () => {
    const field = $('copyText')
    let ok = false
    try {
      await navigator.clipboard.writeText(field.value)
      ok = true
    } catch {
      field.focus()
      field.select()
      try {
        ok = document.execCommand('copy')
      } catch {}
    }
    $('copied').textContent = ok
      ? ui('已复制，可粘贴到原会话。', 'Copied. Paste it into the original chat.')
      : ui('已选中文本，请按 ⌘C 或使用系统复制。', 'Text selected. Press ⌘C to copy.')
  }
}
const grouped = (arr, f) => {
  const g = new Map()
  for (const v of arr) {
    const k = f(v)
    if (!g.has(k)) g.set(k, [])
    g.get(k).push(v)
  }
  return [...g]
}
const rnd = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
const dark = () => document.documentElement.classList.contains('dark')
const getcol = (k) =>
  getComputedStyle(document.documentElement)
    .getPropertyValue('--' + k)
    .trim()
const alpha = (col, v) =>
  col +
  Math.round(255 * Math.max(0, Math.min(v, 1)))
    .toString(16)
    .padStart(2, '0')
const sketches = {
  r: [
    'M19 8q3 0 9 0l-1 11 11 16Q40 41 32 41L13 40Q6 40 10 34L20 19Z M17 8Q22 7 30 8M14 28q3-4 9-1T33 27 M20 12l3 0M19 17h3M28 32h.2 M21 35h.3',
    'M13 34Q16 30 19 29T27 30L32 29 37 38Q17 40 12 37Z',
    'M33 18q-1-5 3-5t1 5q-2 1-4 0M37 7l1-3M41 10l3-2M10 17l4 2',
  ],
  i: [
    'M7 24C-3 9 25 2 32 13S25 30 16 29l-9 4 3-7Z M34 17C49 18 47 32 39 34l2 7-8-5Q22 38 17 30 M13 18h.8m5-.5h.8m5-.4h.8',
    'M21 31Q37 30 35 18C46 21 46 30 37 33l1 5-6-4Q25 36 21 31Z',
    'M36 11l2-4m2 6 4-2',
  ],
  w: [
    'M6 11L27 9Q40 8 40 11L41 28M32 37L6 38 5 11M6 18L40 16M10 14h.5m4-.3h.5M11 23l12-1M11 28l7-.4M26 23l4 16 4-5 5 7 3-2-5-7 6-1Z',
    'M8 12L39 10 39 15 7 17Z',
    'M5 7L2 3M10 6l1-4',
  ],
  p: [
    'M3 24Q19 16 44 6L34 41 21 31 15 38 15 28Z M15 28L38 11M44 6L21 31 M20 31l-5 7',
    'M16 28L42 8 20 31 16 36Z',
    'M5 36l5-4M7 42l4-4M1 32l4-2',
  ],
  e: [
    'M7 11L38 9 39 31 8 32Z M8 32L3 38Q22 39 44 37L39 31 M19 35l8-.5 M13 17l3 3-3 3M20 23h5',
    'M10 27L37 25 37 29 10 30Z',
    'M39 5l1-3m3 6 3-2M4 8l-2-2',
  ],
  a: [
    'M6 19Q22 18 35 18Q35 36 24 37L17 37Q7 36 6 19 M35 20C47 13 47 32 32 30 M4 39Q19 43 39 38 M7 20Q17 24 34 20',
    'M9 23Q22 25 32 23Q32 35 21 35T9 23Z',
    'M15 14C9 10 19 8 15 4M22 13Q20 11 23 8T23 2M29 14l1-4',
  ],
  l: [
    'M4 10Q17 8 24 14Q33 8 44 10L44 36Q35 34 24 39 14 35 4 37Z M24 14L24 39 M10 18l8 1M10 24l7 1M30 19l8-2M30 25l6-2',
    'M27 15Q33 12 41 12L41 33 27 36Z',
    'M24 8V4m4 4 3-4M19 8l-2-3',
  ],
}
function doodle(c) {
  const [a, b, d] = sketches[c]
  return (
    '<svg class="sketch" aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    b +
    '" fill="var(--t)" opacity=".34" transform="translate(1 0.8)"/><path d="' +
    a +
    '" stroke="var(--t)" stroke-width="2.1"/><path d="' +
    a +
    '" stroke="var(--t)" stroke-width=".9" transform="translate(-.45 .8)" opacity=".5"/><path d="' +
    d +
    '" stroke="var(--t)" stroke-width="2"/></svg>'
  )
}
function mobileBring() {
  if (matchMedia('(max-width:880px)').matches) {
    $('side').scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
}
