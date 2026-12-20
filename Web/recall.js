'use strict'

// One time vocabulary shared by the digest, both maps and the daybook.
const timeRanges = [
  ['today', '今天', 0],
  ['yesterday', '昨天', 1],
  ['week', '本周', 'week'],
  ['previous', '上周', 'previous'],
  ['seven', '近 7 天', 7],
  ['month', '近 30 天', 30],
  ['year', '近一年', 365],
]
function standardRange(key) {
  if (timeRanges.some(([id]) => id === key)) return key
  if (key === 'lastDay' || key === 'recentSession') {
    const from = rangeFor(key).from
    return from >= today ? 'today' : from >= today - DAY ? 'yesterday' : rangeContaining(from)
  }
  return 'seven'
}
function drawPeriodRow(current) {
  const range = $('periodList')
  const custom = !timeRanges.some(([k]) => k === current)
  if (!range.children.length || custom || range.querySelector('[data-special]'))
    range.innerHTML =
      (custom
        ? '<button data-special data-period="' +
          current +
          '">' +
          (current === 'recentSession' ? '离开前' : '上次') +
          '</button>'
        : '') +
      timeRanges.map(([k, label]) => '<button data-period="' + k + '">' + label + '</button>').join('')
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
    '上次停在</span>' +
    '<button id="lastDetails" title="' +
    esc(title + ' · ' + stamp) +
    '">' +
    esc(title) +
    '</button>' +
    link(task.last.id, '接着做')
  $('lastDetails').onclick = () => taskDetail(task)
  const anchor = box.querySelector('a')
  if (anchor) anchor.title = '在 ' + task.source + ' 打开原会话'
}
function setupRecall() {
  for (const host of ['spans', 'periods', 'logperiods']) {
    $(host).innerHTML = timeRanges
      .map(([k, label, n]) => '<button data-range="' + k + '" data-days="' + n + '">' + label + '</button>')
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
    '怎样读话题地图',
    '<p>从中心沿分支向外看。点一个话题，右侧会列出相关问题；点「沿时间追踪」查看它是怎么演变的。</p><p>拖动平移，使用加减号缩放。点中心回到总览，点「全部话题」可搜索具体问题。</p>',
  )
}
const moments = [
  ['monday', '周一开工', '上周推进了什么，还有哪些问题没再提起', '周一开工'],
  ['morning', '平日早晨', '接上最近一个有记录的日子', '晨间回顾'],
  ['afternoon', '午后回来', '12 至 16 点，接着离开前的讨论', '午后回来'],
  ['resumed', '离开一阵后', '回来时先看上次停在哪儿', '回到上次的问题'],
]
function syncReminderLabel() {
  const disabled = !!prefs.quiet
  const button = $('moment')
  button.innerHTML =
    ic(disabled ? 'bellOff' : 'bell') + '<span>' + (disabled ? '提醒已暂停' : '主动提醒') + '</span>'
  button.setAttribute('aria-label', disabled ? '主动提醒已暂停，查看时机' : '主动提醒和回顾时机')
  button.title = disabled ? '提醒已暂停，点此开启' : '主动提醒已开启，点此选择回顾时机'
  if ($('notifyToggle')) $('notifyToggle').checked = !disabled
  if ($('momentToggle')) $('momentToggle').checked = !disabled
  if ($('momentState'))
    $('momentState').textContent = disabled
      ? '已暂停，仍可随时点「立即回顾」。'
      : '切回 Codex 或唤醒 Mac 时，菜单栏会提示你。'
  all('[data-moment-toggle]').forEach((b) => {
    b.checked = !prefs.disabledMoments?.includes(b.dataset.momentToggle)
    b.disabled = disabled
  })
}
function setQuiet(value) {
  prefs.quiet = !!value
  if (!value && moments.every(([k]) => prefs.disabledMoments?.includes(k))) prefs.disabledMoments = []
  syncReminderLabel()
}
function reminderSettings() {
  const enabled = native
    ? '<label class="momentSwitch"><span>菜单栏主动提醒<small id="momentState"></small></span><input id="momentToggle" type="checkbox" role="switch"></label>'
    : '<p class="note">离线预览。打开 Mac 应用后可选择主动提醒的时机。</p>'
  show(
    '主动提醒',
    enabled +
      '<div class="momentList">' +
      moments
        .map(
          ([key, title, reason], i) =>
            '<div class="momentRow"><button data-moment="' +
            i +
            '"><strong>' +
            title +
            '</strong><span>' +
            reason +
            '</span><small>预览 ' +
            ic('right') +
            '</small></button>' +
            (native
              ? '<input type="checkbox" aria-label="' + title + '提醒" data-moment-toggle="' + key + '">'
              : '') +
            '</div>',
        )
        .join('') +
      '</div><p class="note momentHelp">早晨当天首次提问前提醒。其他时段需离开至少 45 分钟。专注、频繁切换或上海时间 23 点到次日 6 点保持安静，提示间隔至少 90 分钟。</p>',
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
        if (moments.every(([k]) => mutedKeys.has(k))) prefs.quiet = true
        syncReminderLabel()
        savePreferences()
      }),
  )
  all('[data-moment]').forEach(
    (b) =>
      (b.onclick = () => {
        $('modal').close()
        instantRecap(moments[+b.dataset.moment][3])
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
  quickReason = reason
  const ticket = ++quickTicket
  const dialog = $('quick')
  if (!dialog.open) dialog.showModal()
  $('quickTitle').textContent = reason || '此刻回顾'
  $('quickWhen').textContent = '正在核对本机记录…'
  $('quickBody').innerHTML = '<p class="pendingRead">正在找上次的进展和可以继续的问题。</p>'
  dialog.setAttribute('aria-busy', 'true')
  dialog.scrollTop = 0
  $('closeQuick').focus({ preventScroll: true })
  clearTimeout(quickTimer)
  if (!native) {
    deliverInstant({ ticket })
    return
  }
  quickTimer = setTimeout(() => deliverInstant({ ticket, warning: '本次读取较慢，先显示上次的记录。' }), 6000)
  send('instant', { ticket })
}
// A native menu command must bring its destination to the front, without
// replacing an unsent draft under the quick sheet.
function fromMenu(action) {
  return (...args) => {
    if ($('quick').open) closeInstant()
    if ($('modal').open && $('copyText')) {
      $('copyText').focus()
      $('copied').textContent = '草稿还在，先复制或关闭它再切换。'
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
    $('recapNow').title = '立即回顾 · ⌘R'
    publishNote()
    send('instantDisplayed', { time: clockNow })
  }
  $('quick').setAttribute('aria-busy', 'false')
  renderInstant(quickReason, result.warning || payload.warning)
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
  const status = native ? '更新至 ' : '离线记录 · '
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
      (wholeHistory.length ? '这里暂时没有待回顾的任务。' : '还没有可回顾的对话。') +
      '</h3><button id="quickInspect" class="plain">' +
      (wholeHistory.length ? '查看全部记录' : '查看数据来源') +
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
    link(r.id, '打开原会话') +
    (!draftOpen ? '<button id="quickDraft">' + ic('pen') + '接续草稿</button>' : '') +
    '</div></div>' +
    (memo && dateNum(memo.at) <= cut
      ? '<p class="quickMemo">留给自己　' + esc(narrowLabel(memo.text, 75)) + '</p>'
      : '') +
    (recent.length
      ? '<section class="recentWork"><h4>最近还在做</h4>' +
        recent
          .map(
            (t) =>
              '<a class="recentLine" href="codex://threads/' +
              t.last.id +
              '" title="在 ' +
              esc(t.source) +
              ' 中继续"><time>' +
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
      ? '<section class="quickOld"><div><h4>值得再想想　<span>' +
        short(q.t) +
        ' · ' +
        esc(displayName(q.topic)) +
        '</span></h4><h3>' +
        esc(story?.title.replace('|', '') || q.intent) +
        '</h3>' +
        (story?.lead ? '<p>' + esc(story.lead) + '</p>' : '') +
        '</div>' +
        (draftOpen
          ? link(q.id, '打开原会话')
          : '<button id="quickQuestion">继续追问 ' + ic('arrow') + '</button>') +
        '</section>'
      : '')
  if (reason && !draftOpen) {
    const period = document.createElement('button')
    period.id = 'quickPeriod'
    period.className = 'plain'
    period.innerHTML = '查看' + esc(bounds.label) + ic('arrow')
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
    } else $('quickReply').textContent = '上次输入 · ' + (r.excerpt || r.intent)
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
