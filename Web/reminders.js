'use strict'

// Stable IDs also identify menu bar actions. New moments are opt-in.
const dailyMoments = [
  {
    key: 'monday',
    title: ['周一开工', 'Monday morning'],
    description: ['首次提问前，回看上周进展和搁下的问题', 'Before your first prompt, revisit last week.'],
    heading: ['周一开工', 'Monday recap'],
  },
  {
    key: 'morning',
    title: ['其他早晨', 'Other mornings'],
    description: ['首次提问前，回到最近有记录的那一天', 'Start with the last day you used Codex.'],
    heading: ['晨间回顾', 'Morning recap'],
  },
  {
    key: 'afternoon',
    title: ['午休回来', 'After lunch'],
    description: ['12–16 点，离开 45 分钟后接着上次的讨论', 'Noon–4 pm, after a break of at least 45 min.'],
    heading: ['午后回来', 'Afternoon recap'],
  },
  {
    key: 'resumed',
    title: ['离开一阵后', 'After a break'],
    description: ['其他时段离开 45 分钟后回顾上次进展', 'Resume after 45 min away at other times.'],
    heading: ['回到上次的问题', 'Welcome back'],
  },
  {
    key: 'evening',
    title: ['晚间收尾', 'Evening wrap-up'],
    description: ['20–23 点，回看今天，给明天留句话', '8–11 pm, review today and write a note.'],
    heading: ['晚间收尾', 'Evening wrap-up'],
    optIn: true,
  },
]
const topicMoments = [
  {
    key: 'reopened',
    title: ['重开旧话题', 'Returning to a chat'],
    description: ['间隔 3 天后在同一会话再次提问', 'Pick up a chat after 3 or more days away.'],
    heading: ['重开旧话题', 'Back to a chat'],
    optIn: true,
  },
  {
    key: 'related',
    title: ['旧探索有新线索', 'Related question'],
    description: ['间隔 3 天后在另一会话提到同一话题', 'A topic returns in another chat after 3 days.'],
    heading: ['旧探索有新线索', 'Related question'],
    optIn: true,
  },
  {
    key: 'longTask',
    title: ['长任务有回复', 'Long task reply'],
    description: ['耗时至少 10 分钟的任务收到最终回复', 'A final reply arrives after 10 min or more.'],
    heading: ['长任务有回复', 'Long task reply'],
    optIn: true,
  },
]
const moments = [...dailyMoments, ...topicMoments]
const isTopicMoment = (kind) => topicMoments.some(({ key }) => key === kind)
const quietRules = [
  {
    key: 'focus',
    title: ['正在专注', 'Deep focus'],
    description: ['20 分钟内连续 3 次提问围绕同一话题', '3 or more prompts on one topic in 20 min.'],
  },
  {
    key: 'switching',
    title: ['频繁切换', 'Rapid switching'],
    description: ['20 分钟内切换话题至少 3 次', '3 or more topic switches in 20 min.'],
  },
]
function reminderOptions(saved) {
  return Object.fromEntries(
    [...moments, ...quietRules].map(({ key, optIn }) => {
      const choice = saved.reminders?.[key]
      const previous = Array.isArray(saved.disabledMoments) && saved.disabledMoments.includes(key)
      return [key, typeof choice === 'boolean' ? choice : !optIn && !previous]
    }),
  )
}
// Older app builds sent the Chinese title instead of the key.
function reminderKey(value) {
  return moments.find(({ key, heading }) => value === key || value === heading[0])?.key || ''
}
function reminderTitle(key) {
  const moment = moments.find((m) => m.key === key)
  return moment ? ui(...moment.heading) : ui('此刻回顾', 'Quick recap')
}
function selectedMoments() {
  return moments.filter(({ key }) => prefs.reminders[key]).length
}
function syncReminderLabel() {
  const count = selectedMoments()
  const disabled = !count || !!prefs.quiet
  const button = $('moment')
  const label = !count
    ? ui('提醒已关闭', 'Reminders off')
    : disabled
      ? ui('提醒已暂停', 'Paused')
      : ui('主动提醒', 'Reminders')
  button.innerHTML = ic(disabled ? 'bellOff' : 'bell') + '<span>' + label + '</span>'
  button.title = disabled
    ? count
      ? ui('主动提醒已暂停，查看状态', 'Reminders paused. View status')
      : ui('主动提醒已关闭，选择时机', 'Reminders off. Choose a moment')
    : ui('主动提醒已开启，查看下次可能的回顾', 'Reminders on. See the next possible recap')
  button.setAttribute('aria-label', button.title)
  if (!$('reminderPopover').hidden) queueMicrotask(refreshOutlook)
  if (!$('momentToggle')) return
  $('momentToggle').checked = !disabled
  $('momentState').textContent = !count
    ? ui(
        '单独打开任一时机，或用总开关恢复四项常用提醒。',
        'Choose a moment below or enable the four defaults here.',
      )
    : disabled
      ? ui(
          '已暂停，保留所选时机。仍可随时点「立即回顾」。',
          'Paused. Your choices are saved. Recap now is still available.',
        )
      : ui('切回 Codex 或唤醒 Mac 时检查', 'Checked when you return to Codex or wake your Mac')
  $('momentCount').textContent = ui('已选 ', '') + count + ' / ' + moments.length + ui('', ' selected')
  for (const b of $('detail').querySelectorAll('[data-moment-toggle], [data-quiet-rule]')) {
    b.checked = prefs.reminders[b.dataset.momentToggle || b.dataset.quietRule]
  }
}
function setQuiet(value) {
  prefs.quiet = !!value
  if (!value && !selectedMoments()) {
    for (const { key, optIn } of moments) prefs.reminders[key] = !optIn
  }
  syncReminderLabel()
}
function reminderControls() {
  function row(moment) {
    const { key, title, description } = moment
    const index = moments.indexOf(moment)
    const name = ui(...title)
    const preview =
      index !== -1
        ? '<button class="previewMoment" data-moment="' +
          index +
          '" aria-label="' +
          ui('预览', 'Preview ') +
          name +
          '" title="' +
          ui('预览', 'Preview ') +
          name +
          '">' +
          ic('eye') +
          '</button>'
        : ''
    return (
      '<div class="momentRow"><label for="rule-' +
      key +
      '"><strong>' +
      name +
      '</strong><span id="help-' +
      key +
      '">' +
      ui(...description) +
      '</span></label>' +
      preview +
      '<input type="checkbox" role="switch" id="rule-' +
      key +
      '" aria-label="' +
      (preview
        ? ui(name + '提醒', name + ' reminder')
        : ui(name + '时暂不提醒', 'Stay quiet during ' + name.toLowerCase())) +
      '" aria-describedby="help-' +
      key +
      '" ' +
      (preview ? 'data-moment-toggle' : 'data-quiet-rule') +
      '="' +
      key +
      '"></div>'
    )
  }
  function group(heading, rows) {
    return (
      '<fieldset class="momentList"><legend>' + heading + '</legend>' + rows.map(row).join('') + '</fieldset>'
    )
  }
  return (
    '<section class="reminderControls">' +
    (!native
      ? '<p class="note">' +
        ui(
          '离线预览。这里的选择仅供试用，不会发送提醒或同步到 Mac 应用。',
          'Offline preview. Choices here won’t send reminders or sync to the Mac app.',
        ) +
        '</p>'
      : '') +
    '<label class="momentSwitch"><span>' +
    ui('菜单栏提醒', 'Menu bar reminders') +
    '<small id="momentState" role="status"></small></span><span id="momentCount"></span><input id="momentToggle" aria-label="' +
    ui('菜单栏提醒', 'Menu bar reminders') +
    '" type="checkbox" role="switch"></label>' +
    group(ui('日常回顾', 'Daily recaps'), dailyMoments) +
    group(
      ui('话题与任务', 'Topics and tasks') +
        '<small>' +
        ui('近 90 分钟内的新动态', 'Activity in the past 90 min') +
        '</small>',
      topicMoments,
    ) +
    group(ui('暂不打扰', 'Stay quiet during'), quietRules) +
    '<p class="note momentHelp">' +
    ui(
      '上海时间 23 点至次日 6 点静默。提醒至少间隔 90 分钟，仅在应用运行时显示。',
      'Quiet 11 pm–6 am (Shanghai). At least 90 min between reminders. Keep Re:Mind running.',
    ) +
    '</p></section>'
  )
}
function bindReminderControls() {
  syncReminderLabel()
  $('momentToggle').onchange = (e) => {
    setQuiet(!e.target.checked)
    savePreferences()
  }
  for (const b of $('detail').querySelectorAll('[data-moment-toggle], [data-quiet-rule]')) {
    b.onchange = () => {
      prefs.reminders[b.dataset.momentToggle || b.dataset.quietRule] = b.checked
      syncReminderLabel()
      savePreferences()
    }
  }
  // The time map also uses data-moment. Do not replace its click handlers.
  for (const b of $('detail').querySelectorAll('.previewMoment')) {
    b.onclick = () => instantRecap(moments[+b.dataset.moment].key, null, true)
  }
}
// The bell only shows a read-only outlook and a pause action. A request is
// scoped to this opening, so a late response cannot undo pause or reopen it.
let outlookTicket = 0
let outlookTimer
function positionOutlook() {
  const panel = $('reminderPopover')
  if (panel.hidden) return
  const anchor = $('moment').getBoundingClientRect()
  const left = Math.max(
    10,
    Math.min(innerWidth - panel.offsetWidth - 10, anchor.left + (anchor.width - panel.offsetWidth) / 2),
  )
  panel.style.left = left + 'px'
  panel.style.top = Math.max(8, anchor.bottom + 10) + 'px'
  panel.style.maxHeight = Math.max(100, innerHeight - anchor.bottom - 22) + 'px'
}
function closeOutlook(restore = false) {
  if ($('reminderPopover').hidden) return
  ++outlookTicket
  clearTimeout(outlookTimer)
  $('reminderPopover').hidden = true
  $('moment').setAttribute('aria-expanded', 'false')
  if (restore) $('moment').focus({ preventScroll: true })
}
function openOutlook() {
  if (!payload || $('modal').open || $('quick').open) return
  const panel = $('reminderPopover')
  panel.hidden = false
  $('moment').setAttribute('aria-expanded', 'true')
  refreshOutlook()
  panel.focus({ preventScroll: true })
}
function toggleOutlook() {
  if ($('reminderPopover').hidden) openOutlook()
  else closeOutlook(true)
}
function outlookContent(when, time, text, note = '') {
  $('outlookWhen').textContent = when
  $('outlookTime').textContent = time
  $('outlookSummary').textContent = text
  $('outlookNote').textContent = note
  positionOutlook()
}
function refreshOutlook() {
  const panel = $('reminderPopover')
  if (panel.hidden) return
  const ticket = ++outlookTicket
  clearTimeout(outlookTimer)
  const count = selectedMoments()
  const paused = !count || prefs.quiet
  panel.classList.toggle('paused', !!paused)
  $('outlookHeading').textContent = paused
    ? ui('主动提醒', 'Reminders')
    : ui('下次可能的回顾', 'Next possible recap')
  $('outlookState').textContent = !count
    ? ui('已关闭', 'Off')
    : paused
      ? ui('已保留 ' + count + ' 项', count + ' saved')
      : ui('已开启 ' + count + ' 项', count + ' enabled')
  $('pauseReminders').hidden = !count
  $('pauseReminders').textContent = paused ? ui('恢复提醒', 'Resume') : ui('暂停提醒', 'Pause')
  $('manageReminders').innerHTML = ui('管理时机', 'Manage reminders') + ic('right')
  $('outlookBody').setAttribute('aria-busy', 'false')
  if (!count) {
    outlookContent(
      ui('尚未选择时机', 'No reminders selected'),
      '',
      ui(
        '在设置里选一个合适的时机，或随时点「立即回顾」。',
        'Choose when to be reminded in Settings. Recap now is always available.',
      ),
    )
    return
  }
  if (paused) {
    outlookContent(
      ui('提醒已暂停', 'Reminders paused'),
      '',
      ui('需要时仍可点「立即回顾」。', 'Recap now is still available.'),
    )
    return
  }
  if (!native) {
    // The offline journal has no live clock or native return history.
    const example = moments.find((m) => prefs.reminders[m.key])
    $('outlookHeading').textContent = ui('离线预览', 'Offline preview')
    outlookContent(
      ui(...example.title),
      '',
      ui(...example.description),
      ui(
        '仅展示已选时机的示例。主动提醒需要 Mac 应用。',
        'A selected example. Live reminders require the Mac app.',
      ),
    )
    return
  }
  outlookContent(ui('正在查看…', 'Checking…'), '', '', '')
  $('outlookBody').setAttribute('aria-busy', 'true')
  outlookTimer = setTimeout(() => deliverOutlook({ ticket, unavailable: true }), 5000)
  send('outlook', { ticket })
}
function deliverOutlook(plan) {
  if (
    plan.ticket !== outlookTicket ||
    $('reminderPopover').hidden ||
    $('outlookBody').getAttribute('aria-busy') !== 'true'
  )
    return
  clearTimeout(outlookTimer)
  $('outlookBody').setAttribute('aria-busy', 'false')
  if (plan.unavailable) {
    outlookContent(
      ui('暂时无法预估', 'Outlook unavailable'),
      '',
      ui('未能读取本机记录，稍后再试。', 'Couldn’t read local activity. Try again in a moment.'),
    )
    return
  }
  if (plan.empty) {
    outlookContent(
      ui('有对话后再回顾', 'No activity yet'),
      '',
      ui(
        '记录到第一条 Codex 提问后，就能根据你的选择估算回顾时机。',
        'Once you have a Codex prompt, Re:Mind can estimate your next recap.',
      ),
    )
    return
  }
  const kind = plan.reason
  const onReturn = ui('切回 Codex 或唤醒 Mac 时检查。', 'Checked when you return to Codex or wake your Mac.')
  if (!kind) {
    // Waiting for a future signal is different from a scheduled time.
    const conditions = [...topicMoments, dailyMoments.find((m) => m.key === 'evening')].filter(
      (m) => prefs.reminders[m.key],
    )
    if (conditions.length === 1) {
      const m = conditions[0]
      const [when, summary] = {
        reopened: [
          ui('再次提问时', 'When you return to a chat'),
          ui(
            '同一会话相隔至少 3 天再提问，回看上次的回复。',
            'Ask again in a chat after at least 3 days to revisit the last reply.',
          ),
        ],
        related: [
          ui('话题再出现时', 'When a topic returns'),
          ui(
            '相隔至少 3 天，在另一会话提到旧话题时，一起回看两次提问。',
            'Mention a topic in another chat after at least 3 days to see both questions together.',
          ),
        ],
        longTask: [
          ui('长任务有回复时', 'When a long task gets a reply'),
          ui(
            '回看耗时至少 10 分钟的任务和最终回复。',
            'Review the task and its final reply if it takes 10 minutes or more.',
          ),
        ],
        evening: [ui('有记录的晚上', 'On an active evening'), ui(...m.description)],
      }[m.key]
      outlookContent(when, '', summary, onReturn)
    } else if (conditions.length) {
      outlookContent(
        ui('有新动态时', 'When there’s new activity'),
        '',
        conditions.map((m) => ui(...m.title)).join(' · '),
        onReturn,
      )
    } else {
      outlookContent(
        ui('等待新记录', 'Waiting for activity'),
        '',
        ui('有新的对话记录后再检查回顾时机。', 'Re:Mind will check again after your next prompt.'),
      )
    }
    return
  }
  showNextRecap(plan, onReturn)
}
function showNextRecap(plan, onReturn) {
  const { reason: kind, earliest: at } = plan
  const days = (tick(at) - tick(plan.now)) / DAY
  const date = days === 0 ? ui('今天', 'Today') : days === 1 ? ui('明天', 'Tomorrow') : labelDate(at)
  const morning = kind === 'morning' || kind === 'monday'
  const nextDay = days > 1
  const when = morning
    ? nextDay
      ? date
      : days
        ? ui('明早', 'Tomorrow morning')
        : ui('今天上午', 'This morning')
    : kind === 'afternoon'
      ? days
        ? ui('明天午后', 'Tomorrow afternoon')
        : ui('今天午后', 'This afternoon')
      : kind === 'evening'
        ? ui('今晚', 'This evening')
        : at <= plan.now + 60
          ? ui('下次回来时', 'On your return')
          : date
  const endHour = morning ? 12 : kind === 'afternoon' ? 16 : 23
  const start = Math.ceil(at / 60) * 60
  const end = tick(at) + endHour * 3600
  const time =
    at > plan.now + 60 && start < end
      ? ui('最早 ' + hm(start), 'From ' + hm(start))
      : morning || ['afternoon', 'evening'].includes(kind)
        ? ui(hm(end) + ' 前', 'Before ' + hm(end))
        : ''
  const topic =
    !prefs.mask && plan.topic && plan.topic !== '待归类'
      ? narrowLabel(titleFor(plan.topic), english ? 34 : 17)
      : ''
  const focus = topic ? ui('「' + topic + '」', '“' + topic + '”') : ''
  const content = {
    monday: focus
      ? ui(
          '回看上周' + focus + '的进展和搁下的问题。',
          'Revisit last week’s progress on ' + focus + ' and questions left open.',
        )
      : plan.noLastWeek
        ? ui('上周没有可回顾的记录，回看最近的进展。', 'No entries last week. Revisit your latest progress.')
        : ui('回看上周的进展和搁下的问题。', 'Revisit last week’s progress and open questions.'),
    morning: focus
      ? ui('看看' + focus + '上次做到哪一步。', 'Pick up where you left off with ' + focus + '.')
      : ui('接上最近一个有记录的日子。', 'Return to the last day you used Codex.'),
    afternoon: focus
      ? ui('接上离开前关于' + focus + '的讨论。', 'Resume your conversation about ' + focus + '.')
      : ui('接上离开前最后一段讨论。', 'Resume the conversation you left before your break.'),
    resumed: focus
      ? ui('回到' + focus + '上次停下的地方。', 'Pick up where you left off with ' + focus + '.')
      : ui('回到上次停下的任务。', 'Pick up the last task you were working on.'),
    evening: focus
      ? ui(
          '回看今天' + focus + '的进展，给明天的自己留句话。',
          'Review today’s progress on ' + focus + ' and leave a note for tomorrow.',
        )
      : ui('回看今天的进展，给明天的自己留句话。', 'Review today’s progress and leave a note for tomorrow.'),
    reopened: ui(
      '对照' + focus + '上次的回复和这次的提问。',
      'Compare your previous reply and latest question' + (focus ? ' on ' + focus : '') + '.',
    ),
    related: ui(
      '把' + (focus || '同一话题') + '在两个会话里的问题放在一起看。',
      'Connect questions about ' + (focus || 'the same topic') + ' across two chats.',
    ),
    longTask: ui(
      '查看' + (focus || '长任务') + '的最终回复。',
      'Read the final reply for ' + (focus || 'your long task') + '.',
    ),
  }
  const condition = morning
    ? ui(
        '当天首次提问前，切回 Codex 或唤醒 Mac 时检查。',
        'Checked on return to Codex or wake, before your first prompt.',
      )
    : ['afternoon', 'resumed'].includes(kind)
      ? ui(
          '离开满 45 分钟，切回 Codex 或唤醒 Mac 时检查。',
          'Checked on return to Codex or wake after 45 minutes away.',
        )
      : onReturn
  outlookContent(when, time, content[kind], condition)
}
$('pauseReminders').onclick = () => {
  setQuiet(!prefs.quiet)
  savePreferences()
}
$('manageReminders').onclick = () => {
  closeOutlook(true)
  showSettings()
}
function dismissOutside(event) {
  if (
    !$('reminderPopover').hidden &&
    !$('moment').contains(event.target) &&
    !$('reminderPopover').contains(event.target)
  )
    closeOutlook()
}
document.addEventListener('pointerdown', dismissOutside, true)
document.addEventListener('focusin', dismissOutside)
document.addEventListener(
  'keydown',
  (event) => {
    if ($('reminderPopover').hidden || event.key !== 'Escape') return
    event.stopPropagation()
    event.preventDefault()
    closeOutlook(true)
  },
  true,
)
window.addEventListener('resize', positionOutlook)
window.addEventListener('blur', () => closeOutlook())
