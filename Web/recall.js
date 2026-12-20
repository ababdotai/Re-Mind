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
// Reminder routing uses stable keys even when the labels change.
const moments = [
  {
    key: 'monday',
    title: ['周一开工', 'Monday morning'],
    description: [
      '上周推进了什么，还有哪些问题没再提起',
      'See last week’s progress and questions you left open.',
    ],
    heading: ['周一开工', 'Monday recap'],
  },
  {
    key: 'morning',
    title: ['平日早晨', 'Other mornings'],
    description: ['接上最近一个有记录的日子', 'Return to the last day with activity.'],
    heading: ['晨间回顾', 'Morning recap'],
  },
  {
    key: 'afternoon',
    title: ['午后回来', 'Afternoon'],
    description: ['12 至 16 点，接着离开前的讨论', 'Resume your last chat from noon to 4 pm.'],
    heading: ['午后回来', 'Afternoon recap'],
  },
  {
    key: 'resumed',
    title: ['离开一阵后', 'After a break'],
    description: ['回来时先看上次停在哪儿', 'Pick up where you left off.'],
    heading: ['回到上次的问题', 'Welcome back'],
  },
]
// Older app builds sent the Chinese title instead of the key.
function reminderKey(value) {
  return moments.find(({ key, heading }) => value === key || value === heading[0])?.key || ''
}
function reminderTitle(key) {
  const moment = moments.find((m) => m.key === key)
  return moment ? ui(...moment.heading) : ui('此刻回顾', 'Quick recap')
}
function syncReminderLabel() {
  const disabled = !!prefs.quiet
  const button = $('moment')
  button.innerHTML =
    ic(disabled ? 'bellOff' : 'bell') +
    '<span>' +
    (disabled ? ui('提醒已暂停', 'Paused') : ui('主动提醒', 'Reminders')) +
    '</span>'
  button.setAttribute(
    'aria-label',
    disabled
      ? ui('主动提醒已暂停，查看时机', 'Reminders paused. Manage reminders')
      : ui('主动提醒和回顾时机', 'Manage reminders and timing'),
  )
  button.title = disabled
    ? ui('提醒已暂停，点此开启', 'Reminders paused. Click to enable')
    : ui('主动提醒已开启，点此选择回顾时机', 'Reminders on. Click to choose when')
  if ($('notifyToggle')) $('notifyToggle').checked = !disabled
  if ($('momentToggle')) $('momentToggle').checked = !disabled
  if ($('momentState'))
    $('momentState').textContent = disabled
      ? ui('已暂停，仍可随时点「立即回顾」。', 'Reminders paused. You can still use Recap now.')
      : ui(
          '切回 Codex 或唤醒 Mac 时，菜单栏会提示你。',
          'Get a reminder when you return to Codex or wake your Mac.',
        )
  all('[data-moment-toggle]').forEach((b) => {
    b.checked = !prefs.disabledMoments?.includes(b.dataset.momentToggle)
    b.disabled = disabled
  })
}
function setQuiet(value) {
  prefs.quiet = !!value
  if (!value && moments.every(({ key }) => prefs.disabledMoments?.includes(key))) prefs.disabledMoments = []
  syncReminderLabel()
}
function reminderSettings() {
  const enabled = native
    ? '<label class="momentSwitch"><span>' +
      ui('菜单栏主动提醒', 'Menu bar reminders') +
      '<small id="momentState"></small></span><input id="momentToggle" type="checkbox" role="switch"></label>'
    : '<p class="note">' +
      ui(
        '离线预览。打开 Mac 应用后可选择主动提醒的时机。',
        'Offline preview. Open the Mac app to choose when to get reminders.',
      ) +
      '</p>'
  show(
    ui('主动提醒', 'Reminders'),
    enabled +
      '<div class="momentList">' +
      moments
        .map(
          ({ key, title, description }, i) =>
            '<div class="momentRow"><button data-moment="' +
            i +
            '"><strong>' +
            ui(...title) +
            '</strong><span>' +
            ui(...description) +
            '</span><small>' +
            ui('预览', 'Preview') +
            ' ' +
            ic('right') +
            '</small></button>' +
            (native
              ? '<input type="checkbox" aria-label="' +
                ui(...title) +
                ui('提醒', ' reminder') +
                '" data-moment-toggle="' +
                key +
                '">'
              : '') +
            '</div>',
        )
        .join('') +
      '</div><p class="note momentHelp">' +
      ui(
        '早晨当天首次提问前提醒。其他时段需离开至少 45 分钟。专注、频繁切换或上海时间 23 点到次日 6 点保持安静，提示间隔至少 90 分钟。',
        'Morning recaps come before your first prompt. Other reminders follow a 45-minute break. They stay at least 90 minutes apart and pause during focus, rapid switching and 11 pm–6 am Shanghai time.',
      ) +
      '</p>',
  )
  syncReminderLabel()
  if ($('momentToggle'))
    $('momentToggle').onchange = (e) => {
      setQuiet(!e.target.checked)
      savePreferences()
    }
  all('[data-moment-toggle]').forEach(
    (b) =>
      (b.onchange = () => {
        const mutedKeys = new Set(prefs.disabledMoments || [])
        if (b.checked) mutedKeys.delete(b.dataset.momentToggle)
        else mutedKeys.add(b.dataset.momentToggle)
        prefs.disabledMoments = [...mutedKeys]
        if (moments.every(({ key }) => mutedKeys.has(key))) prefs.quiet = true
        syncReminderLabel()
        savePreferences()
      }),
  )
  all('[data-moment]').forEach(
    (b) =>
      (b.onclick = () => {
        $('modal').close()
        instantRecap(moments[+b.dataset.moment].key)
      }),
  )
}

// A one-click recap is an overlay. Its data read does not replace the visible
// graph, selection, scroll position or unsent draft underneath.
let quickTicket = 0,
  quickTimer = 0,
  quickReason = ''
function instantRecap(reason = '') {
  if (!payload) return
  stopMoving()
  quickReason = reminderKey(reason)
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
  dialog.scrollTop = 0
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
  send('instant', { ticket })
}
// A native menu command must bring its destination to the front, without
// replacing an unsent draft under the quick sheet.
function fromMenu(action) {
  return (...args) => {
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
  renderInstant(quickReason, warningText(result.warning || payload.warning))
}
function renderInstant(reason, warning) {
  const active = wholeHistory.filter((r) => (!T.skipExtras || !r.extra) && !muted(keyFor(r)))
  const bounds = reason ? rangeFor(periodForReminder(reason)) : null
  const rows = bounds ? active.filter((r) => r.t >= bounds.from && r.t <= bounds.cut) : active
  const cut = bounds ? bounds.cut : clockNow
  const tasks = collectTasks(rows, cut)
  const last = tasks[0]
  const box = $('quickBody')
  const draftOpen = !!$('copyText') && $('modal').open
  const alert = warning ? '<p class="quickAlert">' + esc(warning) + '</p>' : ''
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
      (wholeHistory.length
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
        else showSettings()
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
    const period = document.createElement('button')
    period.id = 'quickPeriod'
    period.className = 'plain'
    period.innerHTML = esc(ui('查看' + bounds.label, 'View ' + bounds.label.toLowerCase())) + ic('arrow')
    period.onclick = () => {
      closeInstant()
      recap(reason)
    }
    box.append(period)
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
}
