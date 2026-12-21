'use strict'

// One time vocabulary shared by the digest, both maps and the daybook.
const timeRanges = [
  { key: 'today', days: 0, label: ['今天', 'Today'] },
  { key: 'yesterday', days: 1, label: ['昨天', 'Yesterday'] },
  { key: 'week', days: 'week', label: ['本周', 'This week'] },
  { key: 'previous', days: 'previous', label: ['上周', 'Last week'] },
  { key: 'seven', days: 7, label: ['近 7 天', '7 days'] },
  { key: 'month', days: 30, label: ['近 30 天', '30 days'] },
  { key: 'year', days: 365, label: ['近一年', '1 year'] },
]
function rangeCaption(key) {
  return ui(...timeRanges.find((range) => range.key === key).label)
}
function standardRange(key) {
  if (timeRanges.some((range) => range.key === key)) return key
  if (key === 'lastDay' || key === 'recentSession') {
    const from = rangeFor(key).from
    return from >= today ? 'today' : from >= today - DAY ? 'yesterday' : rangeContaining(from)
  }
  return 'seven'
}
function drawPeriodRow(current) {
  const range = $('periodList')
  const custom = !timeRanges.some(({ key }) => key === current)
  if (!range.children.length || custom || range.querySelector('[data-special]'))
    range.innerHTML =
      (custom
        ? '<button data-special data-period="' +
          current +
          '">' +
          (current === 'recentSession' ? ui('离开前', 'Before the break') : ui('上次', 'Last active day')) +
          '</button>'
        : '') +
      timeRanges
        .map(({ key, label }) => '<button data-period="' + key + '">' + ui(...label) + '</button>')
        .join('')
  for (const btn of range.children) btn.setAttribute('aria-pressed', String(btn.dataset.period === current))
}
function drawResumeLine() {
  const task = D.tasks.find((t) => !t.closed)
  const box = $('resumeLine')
  box.hidden = !task
  if (!task) {
    box.replaceChildren()
    return
  }
  const title = displayName(task.name) + ' · ' + task.title
  const stamp = day(task.last.t) === day(clockNow) ? hm(task.last.t) : fullStamp(task.last.t)
  box.innerHTML =
    '<span class="lineLabel">' +
    ic('return') +
    ui('上次停在', 'Last time') +
    '</span>' +
    '<button id="lastDetails" title="' +
    esc(title + ' · ' + stamp) +
    '">' +
    esc(title) +
    '</button>' +
    link(task.last.id, ui('接着做', 'Resume'))
  $('lastDetails').onclick = () => taskDetail(task)
  const anchor = box.querySelector('a')
  if (anchor) anchor.title = ui(`在 ${task.source} 打开原会话`, `Open chat in ${task.source}`)
}
function setupRecall() {
  for (const host of ['spans', 'periods', 'logperiods']) {
    $(host).innerHTML = timeRanges
      .map(
        ({ key, days, label }) =>
          '<button data-range="' + key + '" data-days="' + days + '">' + ui(...label) + '</button>',
      )
      .join('')
  }
  $('periodList').onclick = (e) => {
    const button = e.target.closest('[data-period]')
    if (!button || button.dataset.period === D.currentKey) return
    D.range = button.dataset.period
    mapRange = D.range
    resetDigest()
    setBounds()
    drawDigest()
  }
  for (const id of ['pages', 'periodList', 'spans', 'periods', 'logperiods']) {
    $(id).addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
      const controls = [...$(id).querySelectorAll('button')]
      const index = controls.indexOf(e.target)
      if (index < 0) return
      e.preventDefault()
      e.stopPropagation()
      const offset = e.key === 'ArrowRight' ? 1 : -1
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? controls.length - 1
            : (index + controls.length + offset) % controls.length
      controls[next].focus()
      controls[next].click()
    })
  }
  $('writeMemo').onclick = () => {
    $('noteEditor').scrollIntoView({ block: 'center', behavior: 'instant' })
    $('noteEditor').focus({ preventScroll: true })
  }
  $('recapNow').onclick = () => instantRecap()
  $('closeQuick').onclick = () => closeInstant()
  $('quickRead').onclick = recapRead.confirm
  $('quick').addEventListener('cancel', (e) => {
    e.preventDefault()
    closeInstant()
  })
  $('quick').addEventListener('click', (e) => {
    if (e.target !== $('quick')) return
    const r = $('quick').getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeInstant()
  })
}
function mapGuide() {
  show(
    ui('怎样读话题地图', 'Reading the topic map'),
    '<p>' +
      ui(
        '从中心沿分支向外看。点一个话题，右侧会列出相关问题；点「沿时间追踪」查看它是怎么演变的。',
        'Follow a branch from the center. Choose a topic to see its questions, then select Follow in time to explore its history.',
      ) +
      '</p><p>' +
      ui(
        '拖动平移，使用加减号缩放。点中心回到总览，点「全部话题」可搜索具体问题。',
        'Drag to pan and use + or − to zoom. Click the center to return to the overview. All topics lets you search for a specific question.',
      ) +
      '</p>',
  )
}
// A one-click recap is an overlay. Its data read does not replace the visible
// graph, selection, scroll position or unsent draft underneath.
let quickTicket = 0,
  quickTimer = 0,
  quickReason = '',
  quickMatch = null
function instantRecap(reason = '', match = null, preview = false) {
  if (!payload) return
  closeOutlook()
  stopMoving()
  quickReason = reminderKey(reason)
  quickMatch = match
  recapRead.reset(preview)
  const ticket = ++quickTicket
  const dialog = $('quick')
  if (!dialog.open) dialog.showModal()
  $('quickTitle').textContent = reminderTitle(quickReason)
  $('quickWhen').textContent = ui('正在核对本机记录…', 'Checking local activity…')
  $('quickBody').innerHTML =
    '<p class="pendingRead">' +
    ui('正在找上次的进展和可以继续的问题。', 'Finding your latest progress and a question to revisit.') +
    '</p>'
  dialog.setAttribute('aria-busy', 'true')
  $('quickBody').scrollTop = 0
  $('closeQuick').focus({ preventScroll: true })
  clearTimeout(quickTimer)
  if (!native) {
    deliverInstant({ ticket })
    return
  }
  quickTimer = setTimeout(
    () =>
      deliverInstant({
        ticket,
        warning: ui(
          '本次读取较慢，先显示上次的记录。',
          'Reading is taking longer than usual. Showing the last available entries.',
        ),
      }),
    6000,
  )
  send('instant', { ticket, preview: !match && isTopicMoment(quickReason) ? quickReason : '' })
}
// A native menu command must bring its destination to the front, without
// replacing an unsent draft under the quick sheet.
function fromMenu(action) {
  return (...args) => {
    closeOutlook()
    if ($('quick').open) closeInstant()
    if ($('modal').open && $('copyText')) {
      $('copyText').focus()
      $('copied').textContent = ui(
        '草稿还在，先复制或关闭它再切换。',
        'Your draft is still here. Copy or close it before switching.',
      )
      return
    }
    if ($('modal').open) $('modal').close()
    return action(...args)
  }
}
function closeInstant() {
  ++quickTicket
  clearTimeout(quickTimer)
  quickMatch = null
  recapRead.reset()
  $('quick').close()
  $('quickBody').replaceChildren()
}
function deliverInstant(result) {
  if (result.ticket !== quickTicket || !$('quick').open || $('quick').getAttribute('aria-busy') !== 'true')
    return
  clearTimeout(quickTimer)
  const fresh = result.snapshot
  if (fresh && fresh.now >= clockNow) {
    payload = fresh
    clockNow = fresh.now
    today = tick(clockNow)
    applyRecords()
    if (page === 'recap' && !D.expanded && !$('modal').open) {
      setBounds()
      drawDigest()
    }
    $('recapNow').classList.remove('pending')
    $('recapNow').title = ui('立即回顾 · ⌘R', 'Recap now · ⌘R')
    publishNote()
    send('instantDisplayed', { time: clockNow })
  }
  $('quick').setAttribute('aria-busy', 'false')
  const records = renderInstant(
    quickReason,
    warningText(result.warning || payload.warning),
    quickMatch || result.match,
  )
  if (records) recapRead.show([day(clockNow), quickReason, quickMatch?.issuedAt, ...records])
  if (quickReason === 'evening' && !($('modal').open && $('copyText'))) offerEveningNote()
}
// A preview can use an older example. A live reminder always carries its
// original record IDs, even if another task has since moved to the top.
function renderMatch(kind, match, active, alert, draftOpen) {
  const latest = active.find((r) => r.uid === match?.uid)
  const earlier = active.find((r) => r.uid === match?.earlier)
  const task = kind === 'longTask'
  const box = $('quickBody')
  if (
    !latest ||
    (task ? !(latest.completedAt >= latest.t + 600 && latest.completedAt <= clockNow) : !earlier)
  ) {
    $('quickWhen').textContent = ''
    box.innerHTML =
      alert +
      '<section class="quickEmpty"><h3>' +
      (match?.uid
        ? ui('这条记录已不可用。', 'This entry is no longer available.')
        : ui('还没有符合这个条件的记录。', 'No matching entries yet.')) +
      '</h3><p class="note">' +
      ui(...moments.find((m) => m.key === kind).description) +
      '</p></section>'
    return
  }
  const lead = earlier || latest
  const elapsed = spanT(task ? latest.completedAt - latest.t : latest.t - earlier.t)
  $('quickWhen').textContent =
    (task ? ui('用时 ' + elapsed, elapsed + ' elapsed') : ui('相隔 ' + elapsed, elapsed + ' apart')) +
    ' · ' +
    provider(lead)
  box.innerHTML =
    alert +
    '<div class="quickLead" style="--t:' +
    tint(lead) +
    '"><div class="quickSource"><span>' +
    dot(lead.cat) +
    ' ' +
    esc(displayName(lead.topic)) +
    '</span><time>' +
    fullStamp(lead.t) +
    '</time></div><h3>' +
    esc(taskHeading(lead)) +
    '</h3><div id="quickReply"></div><div class="quickActions">' +
    link(lead.id, task ? ui('查看完整回复', 'Read full reply') : ui('打开上次的会话', 'Open earlier chat')) +
    (draftOpen
      ? ''
      : '<button id="quickDraft">' + ic('pen') + ui('接续草稿', 'Draft follow-up') + '</button>') +
    '</div></div>' +
    (task
      ? ''
      : '<section class="quickOld"><div><h4>' +
        ui('这次提到', 'This time') +
        '　<span>' +
        fullStamp(latest.t) +
        '</span></h4><h3>' +
        esc(taskHeading(latest)) +
        '</h3></div>' +
        link(latest.id, ui('打开会话', 'Open chat')) +
        '</section>')
  if (native) requestReply(lead, $('quickReply'), clockNow)
  else $('quickReply').textContent = lead.excerpt || lead.intent
  if ($('quickDraft'))
    $('quickDraft').onclick = () => {
      closeInstant()
      resume(lead, getStory(keyFor(lead), clockNow))
    }
  return [lead.uid, latest.uid, latest.completedAt]
}
function offerEveningNote() {
  const action = document.createElement('button')
  action.className = 'plain'
  action.id = 'quickNote'
  action.innerHTML = ic('pen') + ui('给明天留句话', 'Leave a note for tomorrow')
  action.onclick = () => {
    closeInstant()
    if ($('modal').open) $('modal').close()
    viewedDay = day(clockNow)
    mapRange = 'today'
    changePage('log')
    $('writeMemo').click()
  }
  const actions = $('quickBody').querySelector('.quickActions')
  if (actions) actions.append(action)
  else $('quickBody').append(action)
}
function renderInstant(reason, warning, match) {
  const active = wholeHistory.filter((r) => (!T.skipExtras || !r.extra) && !muted(keyFor(r)))
  const box = $('quickBody')
  const draftOpen = !!$('copyText') && $('modal').open
  const alert = warning ? '<p class="quickAlert">' + esc(warning) + '</p>' : ''
  if (isTopicMoment(reason)) return renderMatch(reason, match, active, alert, draftOpen)
  const bounds = reason ? rangeFor(periodForReminder(reason)) : null
  const rows = bounds ? active.filter((r) => r.t >= bounds.from && r.t <= bounds.cut) : active
  const cut = bounds ? bounds.cut : clockNow
  const tasks = collectTasks(rows, cut)
  const last = tasks[0]
  const status = native ? ui('更新至', 'Updated') + ' ' : ui('离线记录 ·', 'Offline ·') + ' '
  const stamp =
    bounds && rows.length
      ? day(rows[0].t) === day(rows.at(-1).t)
        ? short(rows[0].t) + ' · ' + hm(rows[0].t) + ' – ' + hm(rows.at(-1).t)
        : short(bounds.from) + ' – ' + short(bounds.cut)
      : status + fullStamp(clockNow)
  $('quickWhen').textContent = stamp + (last ? '  ·  ' + last.source : '')
  if (!last) {
    box.innerHTML =
      alert +
      '<section class="quickEmpty"><h3>' +
      (reason === 'evening'
        ? ui('今天还没有可回顾的任务。', 'There are no tasks to recap today.')
        : wholeHistory.length
          ? ui('这里暂时没有待回顾的任务。', 'No tasks to revisit just now.')
          : ui('还没有可回顾的对话。', 'No conversations to recap yet.')) +
      '</h3><button id="quickInspect" class="plain">' +
      (wholeHistory.length ? ui('查看全部记录', 'View all entries') : ui('查看数据来源', 'Check sources')) +
      ic('right') +
      '</button></section>'
    if (draftOpen) $('quickInspect').remove()
    else
      $('quickInspect').onclick = () => {
        closeInstant()
        if (wholeHistory.length) showIndex()
        else showDataSettings()
      }
    return
  }
  const r = last.last
  const recent = [],
    seen = new Set([last.name])
  for (const t of tasks.slice(1)) {
    if (t.last.t < r.t - 7 * DAY || recent.length === 3) break
    if (!seen.has(t.name)) {
      recent.push(t)
      seen.add(t.name)
    }
  }
  const previous = tasks.find(
    (t) => t.last.id === r.id && t.last.turn !== r.turn && t.last.t < r.t && t.name === last.name,
  )
  const chosen = pickRecap(cut)
  const q = chosen && keyFor(chosen) !== keyFor(r) && chosen.t < r.t ? chosen : null
  const story = q && getStory(keyFor(q), cut)
  const memo = latestMemo()
  const followup = last.outcome ? '<p>' + esc(last.outcome) + '</p>' : '<div id="quickReply"></div>'
  const taskTitle = last.title === displayName(last.name) ? r.excerpt || last.title : last.title
  box.innerHTML =
    alert +
    '<div class="quickLead" style="--t:' +
    tint(r) +
    '">' +
    '<div class="quickSource"><span>' +
    dot(r.cat) +
    ' ' +
    esc(displayName(last.name)) +
    '</span><time>' +
    fullStamp(r.t) +
    '</time></div>' +
    '<h3>' +
    esc(taskTitle) +
    '</h3>' +
    followup +
    '<div class="quickActions">' +
    link(r.id, ui('打开原会话', 'Open chat')) +
    (!draftOpen
      ? '<button id="quickDraft">' + ic('pen') + ui('接续草稿', 'Draft follow-up') + '</button>'
      : '') +
    '</div></div>' +
    (memo && dateNum(memo.at) <= cut
      ? '<p class="quickMemo">' +
        ui('留给自己', 'Note to self') +
        '　' +
        esc(narrowLabel(memo.text, 75)) +
        '</p>'
      : '') +
    (recent.length
      ? '<section class="recentWork"><h4>' +
        ui('最近还在做', 'Also on your mind') +
        '</h4>' +
        recent
          .map(
            (t) =>
              '<a class="recentLine" href="codex://threads/' +
              t.last.id +
              '" title="' +
              esc(ui(`在 ${t.source} 中继续`, `Continue in ${t.source}`)) +
              '"><time>' +
              short(t.last.t) +
              '</time><span><b>' +
              esc(displayName(t.name)) +
              '</b><span>' +
              esc(t.outcome || t.title) +
              '</span></span>' +
              ic('share') +
              '</a>',
          )
          .join('') +
        '</section>'
      : '') +
    (q
      ? '<section class="quickOld"><div><h4>' +
        ui('值得再想想', 'Worth another look') +
        '　<span>' +
        short(q.t) +
        ' · ' +
        esc(displayName(q.topic)) +
        '</span></h4><h3>' +
        esc(story?.title.replace(/([a-z0-9])\|(?=[a-z0-9])/gi, '$1 ').replaceAll('|', '') || q.intent) +
        '</h3>' +
        (story?.lead ? '<p>' + esc(story.lead) + '</p>' : '') +
        '</div>' +
        (draftOpen
          ? link(q.id, ui('打开原会话', 'Open chat'))
          : '<button id="quickQuestion">' + ui('继续追问', 'Follow up') + ' ' + ic('arrow') + '</button>') +
        '</section>'
      : '')
  if (reason && !draftOpen) {
    const period = $('quickPeriod')
    period.hidden = false
    period.innerHTML = esc(ui('查看' + bounds.label, 'View ' + bounds.label.toLowerCase())) + ic('arrow')
    period.onclick = () => {
      closeInstant()
      recap(reason)
    }
  }
  if ($('quickReply')) {
    if (native) {
      requestReply(r, $('quickReply'), cut)
      const holder = $('quickReply').firstChild
      holder._previous = previous?.last
      holder._cut = cut
    } else $('quickReply').textContent = ui('上次输入 ·', 'Last prompt ·') + ' ' + (r.excerpt || r.intent)
  }
  if ($('quickDraft'))
    $('quickDraft').onclick = () => {
      closeInstant()
      resumeTask(last, cut)
    }
  if ($('quickQuestion'))
    $('quickQuestion').onclick = () => {
      closeInstant()
      resume(q, story)
    }
  return [
    r.uid,
    r.completedAt,
    last.outcome ? last.annotation.availableAt : null,
    q?.uid,
    memo && dateNum(memo.at) <= cut ? memo.at : null,
    ...recent.map((task) => task.last.uid),
  ]
}
