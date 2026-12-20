'use strict'

// Only interface copy goes through these helpers. Conversation text, user edits,
// timestamps and the keys used for pinning or grouping are language independent.
let english = false
const ui = (zh, en) => (english ? en : zh)
const units = {
  条: ['entry', 'entries'],
  条记录: ['entry', 'entries'],
  个会话: ['chat'],
  个话题: ['topic'],
  项任务: ['task'],
  个意图: ['intent'],
  次切换: ['switch', 'switches'],
  次跨话题: ['topic switch', 'topic switches'],
  次换意图: ['intent change'],
  站: ['stop'],
  天: ['day'],
  轮: ['turn'],
  条轮内补充: ['follow-up'],
  条相关输入: ['related prompt'],
}
function unitLabel(n, key) {
  const [one, many = one + 's'] = units[key]
  return ui(key, n === 1 ? one : many)
}
const quantity = (n, key) => n + ' ' + unitLabel(n, key)
const weekdayNumber = (t) => new Date((t + 28800) * 1000).getUTCDay()
const monthName = (n) => ui(n + '月', 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[n - 1])

// Capture only the explicitly marked controls in index.html, before data arrives.
// Keep their original text nodes so nested icons, counts and handlers survive.
const shellLabels = [...document.querySelectorAll('[data-en], [data-en-title], [data-en-label]')].map(
  (el) => {
    const node = el.hasAttribute('data-en') ? el.firstChild : null
    const text = node?.nodeValue
    const title = el.title
    const label = el.getAttribute('aria-label')
    return () => {
      if (node) node.nodeValue = ui(text, el.dataset.en)
      if (el.dataset.enTitle) el.title = ui(title, el.dataset.enTitle)
      if (el.dataset.enLabel) el.setAttribute('aria-label', ui(label, el.dataset.enLabel))
    }
  },
)

function updateTheme() {
  const enabled = prefs.dark === true
  document.documentElement.classList.toggle('dark', enabled)
  const button = $('themeSwitch')
  button.innerHTML = ic(enabled ? 'sun' : 'moon')
  button.title = enabled
    ? ui('切换到浅色模式', 'Switch to light mode')
    : ui('切换到深色模式', 'Switch to dark mode')
  button.setAttribute('aria-label', button.title)
  if ($('darkToggle')) $('darkToggle').checked = enabled
}
function setTheme(enabled) {
  prefs.dark = enabled
  updateTheme()
  savePreferences()
  if (page === 'map') redraw()
  if (page === 'time' && T.seq.length) drawInk()
}

function updateLanguage() {
  english = prefs.language === 'en'
  document.documentElement.lang = ui('zh-Hans', 'en')
  shellLabels.forEach((apply) => apply())
  const button = $('languageSwitch')
  button.querySelector('span').textContent = ui('中', 'EN')
  button.title = ui('切换到英文', 'Switch to Chinese')
  button.setAttribute('aria-label', button.title)
  for (const b of all('[data-range]')) b.textContent = rangeCaption(b.dataset.range)
  $('periodList').replaceChildren()
  $('recapNow').title = $('recapNow').classList.contains('pending')
    ? ui('有新记录，立即回顾 · ⌘R', 'New entries. Recap now · ⌘R')
    : ui('立即回顾 · ⌘R', 'Recap now · ⌘R')
  syncReminderLabel()
  updateTheme()
}

function switchLanguage() {
  if (!payload) return
  const y = window.scrollY
  const side = $('side').scrollTop
  prefs.language = english ? 'zh' : 'en'
  updateLanguage()
  savePreferences()
  $('notice').hidden = true
  // Redraw in place. Navigating or reloading would reset the selected stretch,
  // replay position, pan/zoom, and the expanded task on the recap page.
  if (page === 'recap') drawDigest()
  else if (page === 'log') drawLog()
  else if (!subset.length) changePage(page, false)
  else if (page === 'time') {
    updatePlaybackButton()
    drawTime()
  } else {
    $('bookmark').textContent = pageStamp(archiveEnd)
    updateFigures()
    place()
    applyView()
    if (openBranch) showBranch(openBranch.name, openBranch.rs)
    else if (primary) chooseNode(primary, false)
    else mapOverview()
  }
  $('side').scrollTop = side
  window.scrollTo({ top: y, behavior: 'instant' })
  publishNote()
}

// Native errors carry both versions so a visible warning can switch in place.
// An older snapshot may still contain a plain string.
function warningText(message) {
  if (!message) return ''
  return typeof message === 'string' ? message : ui(message.zh, message.en)
}
