'use strict'

let payload,
  wholeHistory = [],
  stories = [],
  prefs = {},
  subset = [],
  first,
  clockNow,
  today,
  start,
  end,
  archiveEnd
let len = 7,
  page = 'recap',
  gap = 30,
  toastTimer = null
const iso = (t) => new Date((t + 28800) * 1000).toISOString()
const day = (t) => iso(t).slice(0, 10),
  short = (t) => iso(t).slice(5, 10).replace('-', '/'),
  hm = (t) => iso(t).slice(11, 16)
const dateNum = (s) => Date.parse(s + 'T00:00:00+08:00') / 1000
const count = (a, k) => new Set(a.map((v) => v[k])).size
const native = window.webkit?.messageHandlers?.journal
const safeID = (s) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s)
const link = (id, txt = ui('打开原会话', 'Open chat')) =>
  safeID(id) ? '<a href="codex://threads/' + id + '">' + esc(txt) + ' ' + ic('share') + '</a>' : ''
function send(cmd, body = {}) {
  if (native) native.postMessage({ cmd, ...body })
}
function notifyLocal(text) {
  $('notice').hidden = false
  $('notice').textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('notice').hidden = true), 3400)
}
function savePreferences() {
  if (native) send('save', { prefs })
  else
    try {
      localStorage.setItem('mindmap.web.2', JSON.stringify(prefs))
    } catch {
      notifyLocal(ui('当前浏览器未允许持久化', 'This browser cannot save your preferences.'))
    }
}
function prepareEntries(pack) {
  const oldest = tick(pack.now) - 364 * DAY
  const clean = pack.entries.filter(
    (o) =>
      o && o.t >= oldest && safeID(o.id) && Number.isFinite(o.t) && o.t <= pack.now && o.topic && o.intent,
  )
  return clean
    .map((rec) => {
      const uid = rec.uid || rec.id + '-' + rec.t
      const rule = prefs.routes[rec.id]
      const linked = rule && typeof rule.topic === 'string' && rule.topic.length > 0
      const patch = prefs.edits[uid]
      const row =
        patch && typeof patch.topic === 'string' && typeof patch.intent === 'string'
          ? { ...rec, topic: patch.topic, intent: patch.intent, cat: patch.cat, edited: true, short: '' }
          : linked
            ? { ...rec, topic: rule.topic, cat: rule.cat, edited: true }
            : { ...rec }
      return { ...row, uid, cat: Object.hasOwn(cats, row.cat) ? row.cat : 'a' }
    })
    .sort((a, b) => a.t - b.t)
}
function applyRecords() {
  wholeHistory = prepareEntries(payload)
  const byTime = new Map(wholeHistory.map((o) => [o.t, o]))
  stories = (payload.stories || [])
    .map((s) => {
      const from = byTime.get(s.anchor),
        to = byTime.get(s.follow)
      return { ...s, from, to, key: from && keyFor(from) }
    })
    .filter((s) => s.from && s.to)
  first = wholeHistory.length ? tick(wholeHistory[0].t) : today
}
let mapRange = 'seven'
function setBounds() {
  const range = rangeFor(mapRange)
  start = range.from
  archiveEnd = range.cut
  end = tick(archiveEnd) + DAY
  len =
    mapRange === 'yesterday'
      ? 1
      : mapRange === 'today' || end - start === DAY
        ? 0
        : Math.round((end - start) / DAY)
  subset = wholeHistory.filter((o) => o.t >= start && o.t < end && (!T.skipExtras || !o.extra))
  all('[data-days]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.range === mapRange)))
}
function rangeContaining(t) {
  return t < today - 29 * DAY ? 'year' : t < today - 6 * DAY ? 'month' : 'seven'
}
function navigate(target) {
  if (target === page) {
    window.scrollTo(0, 0)
    return
  }
  if (target === 'recap') {
    recap()
    window.scrollTo({ top: D.returnScroll || 0, behavior: 'instant' })
    return
  }
  changePage(target)
}
function changePage(target, reset = true) {
  stopMoving()
  if (page === 'recap' && target !== 'recap') D.returnScroll = window.scrollY
  page = target
  if (target === 'recap') mapRange = standardRange(rangeFor(D.range).key)
  primary = hover = null
  setBounds()
  all('[data-page]').forEach((b) => {
    const active = target === b.dataset.page
    b.setAttribute('aria-pressed', String(active))
    if (active) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
  $('recapHome').hidden = target !== 'recap'
  if (target === 'recap') {
    $('space').hidden = $('intro').hidden = $('logbook').hidden = true
    if (reset) window.scrollTo({ top: 0, behavior: 'instant' })
    drawDigest()
    return
  }
  snippetObserver.disconnect()
  const noEvents = !subset.length
  $('intro').replaceChildren()
  $('intro').hidden = !noEvents || target === 'log'
  $('space').hidden = target === 'log' || noEvents
  $('classic').hidden = target !== 'map'
  $('temporal').hidden = target !== 'time'
  $('logbook').hidden = target !== 'log'
  $('bookmark').textContent = pageStamp(archiveEnd)
  if (reset) window.scrollTo({ top: 0, behavior: 'instant' })
  if (target === 'log') {
    drawLog()
    return
  }
  if (noEvents) {
    T.seq = []
    T.rows = []
    T.stops = []
    T.oldView = null
    const available = wholeHistory.filter((o) => !T.skipExtras || !o.extra)
    const help =
      warningText(payload.warning) ||
      (!wholeHistory.length
        ? ui(
            '还没在这台电脑上读到 Codex 提问。可以先写一句话，稍后再刷新。',
            'No Codex prompts found on this Mac yet. Write a note or refresh later.',
          )
        : !available.length
          ? ui(
              '过滤后没有可见记录。可以在设置中打开轮内补充。',
              'No entries match your filters. Try including follow-ups in Settings.',
            )
          : ui(
              `最近一条记录在 ${fullStamp(available.at(-1).t)}。可以换个时间范围，或给这一天写点什么。`,
              `Your last entry was on ${fullStamp(available.at(-1).t)}. Try another range or write a note for that day.`,
            ))
    $('intro').innerHTML =
      '<h1>' +
      (!wholeHistory.length ? 'Re:Mind' : ui('这段时间没有记录', 'No entries in this period')) +
      '</h1><p>' +
      esc(help) +
      '</p><div class="segment" id="emptySpans">' +
      $('spans').innerHTML +
      '</div><div class="row"><button class="plain" id="writeEntry">' +
      ui('写手记', 'Write a note') +
      '</button><button class="plain" id="inspectSource">' +
      ui('查看来源', 'Check sources') +
      '</button></div>'
    all('#emptySpans [data-days]').forEach((b) => (b.onclick = () => setPeriod(b.dataset.range)))
    $('writeEntry').onclick = () => {
      viewedDay = day(archiveEnd)
      changePage('log')
      $('noteEditor').focus()
    }
    $('inspectSource').onclick = showSettings
    return
  }
  if (target === 'time') initTime()
  else {
    updateFigures()
    resetView()
    place()
    mapOverview()
  }
}
function setPeriod(key) {
  mapRange = standardRange(key)
  D.range = mapRange
  D.returnScroll = 0
  resetDigest()
  changePage(page)
}
function loadJournal(pack) {
  const old = payload
  stopMoving()
  payload = pack
  clockNow = pack.now
  today = tick(clockNow)
  let saved = pack.preferences || {}
  if (!native)
    try {
      saved = JSON.parse(localStorage.getItem('mindmap.web.2')) || saved
    } catch {}
  prefs = {
    edits: {},
    notes: {},
    pins: [],
    muted: [],
    quiet: false,
    gap: 30,
    skipExtras: false,
    ...saved,
    language: saved.language === 'en' ? 'en' : 'zh',
    dark: saved.dark === true,
  }
  const struct = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
  prefs.edits = struct(prefs.edits)
  prefs.notes = struct(prefs.notes)
  prefs.routes = struct(prefs.routes)
  prefs.pins = Array.isArray(prefs.pins)
    ? prefs.pins.filter((k) => typeof k === 'string' && k.startsWith('["'))
    : []
  gap = [15, 30, 60].includes(+prefs.gap) ? +prefs.gap : 30
  const allowed = Array.isArray(prefs.muted)
    ? prefs.muted.filter(
        (p) => Array.isArray(p) && p.length === 2 && p[1] && (!p[1].until || p[1].until > clockNow),
      )
    : []
  T.muted = new Map(allowed)
  prefs.muted = allowed
  T.skipExtras = !!prefs.skipExtras
  $('recapNow').classList.remove('pending')
  updateLanguage()
  applyRecords()
  changePage(page, !pack.passive)
  if (payload.warning) notifyLocal(warningText(payload.warning))
  else if (old && !pack.passive)
    notifyLocal(
      ui('已刷新到 ', 'Updated through ') +
        fullStamp(clockNow) +
        ' · ' +
        quantity(wholeHistory.length, '条记录'),
    )
  publishNote()
}
function latestMemo() {
  const at = Object.keys(prefs.notes)
    .filter(
      (d) =>
        typeof prefs.notes[d] === 'string' &&
        prefs.notes[d].trim().length > 0 &&
        dateNum(d) >= today - 364 * DAY &&
        dateNum(d) <= today,
    )
    .sort()
    .at(-1)
  return at ? { at, text: prefs.notes[at].trim() } : null
}
function openMemo() {
  const m = latestMemo()
  if (!m) return
  $('modal').close()
  viewedDay = m.at
  if (dateNum(m.at) < start || dateNum(m.at) >= end) mapRange = rangeContaining(dateNum(m.at))
  changePage('log')
  $('noteEditor').scrollIntoView({ block: 'center' })
  $('noteEditor').focus({ preventScroll: true })
}
function lastOpen() {
  return wholeHistory.findLast((o) => (!T.skipExtras || !o.extra) && !muted(keyFor(o)))
}
function publishNote() {
  if (!native) return
  const r = lastOpen(),
    m = latestMemo()
  const candidate = pickRecap()
  const task =
    r &&
    collectTasks(wholeHistory.filter((x) => x.topic === r.topic && (!T.skipExtras || !x.extra))).find((t) =>
      t.rows.some((x) => x.uid === r.uid),
    )
  send('summary', {
    memo: m ? narrowLabel(m.text.replace(/\s+/g, ' '), 22) : '',
    title:
      candidate && candidate.uid !== r?.uid
        ? narrowLabel(getStory(keyFor(candidate), clockNow)?.short || candidate.intent, 23)
        : '',
    latest: r ? narrowLabel(displayName(r.topic) + ' · ' + (task?.title || r.intent), 25) : '',
    uid: candidate?.uid || '',
    lastID: r?.uid || '',
  })
}
function pickRecap(cut = clockNow) {
  const currentDay = tick(cut)
  const rows = wholeHistory.filter(
    (o) => o.t >= currentDay - 29 * DAY && o.t <= cut && (!T.skipExtras || !o.extra),
  )
  const pins = prefs.pins || []
  for (const k of pins) {
    const r = series(k, cut).at(-1)
    if (r && !muted(k)) return r
  }
  const ranked = rankKeys(rows, cut).filter((g) => !muted(g.key))
  const weekly = rankKeys(
    rows.filter((r) => r.t >= currentDay - 6 * DAY),
    cut,
  )
  const live = bestRecent(weekly, cut)
  const picked = stories.filter(
    (st) =>
      st.anchor >= cut - 30 * DAY &&
      st.follow >= currentDay - 6 * DAY &&
      !muted(st.key) &&
      getStory(st.key, cut),
  )
  if (live) return live.last
  if (picked.length) return dailyOrder(picked, cut)[0].from
  const candidate =
    weekly.find((g) => g.age > 0.5 && g.score > 3 && !muted(g.key)) ||
    ranked.find((g) => g.age > 0.5 && g.score > 3)
  return candidate?.last
}
function openNote(uid) {
  const row = wholeHistory.find((o) => o.uid === uid)
  if (!row) {
    changePage('time')
    return
  }
  if ($('modal').open) $('modal').close()
  if (T.skipExtras && row.extra) {
    notifyLocal(ui('该条是轮内补充，已按你的设置隐藏。', 'This follow-up is hidden by your settings.'))
    return
  }
  if (row.uid === lastOpen()?.uid) goRecord(row, { live: true })
  else {
    goRecord(row, { live: true, pin: keyFor(row) })
    if (getStory(keyFor(row))) selectTrace(keyFor(row))
  }
}
function showSettings() {
  const n = wholeHistory.length,
    flag = T.skipExtras ? '' : 'checked'
  show(
    ui('设置与数据来源', 'Settings and sources'),
    '<div class="aboutMind"><b>Re:Mind -- Proactively Helping Recap Your Mind Across Agents</b><p>' +
      ui(
        '离开一阵再回来，先找回你和 AI 正在推进的事。当前接入本机 Codex。',
        'Pick up where you left off with AI. Re:Mind currently reads local Codex conversations.',
      ) +
      '</p></div>' +
      '<div class="opts"><label>' +
      ui('显示轮内补充', 'Include follow-ups within a turn') +
      '<input type="checkbox" id="extraToggle" ' +
      flag +
      '></label>' +
      '<label>' +
      ui('连续记录的最长间隔', 'Maximum gap between entries') +
      '<select id="maxGap">' +
      [15, 30, 60]
        .map(
          (k) =>
            '<option value="' +
            k +
            '" ' +
            (k === gap ? 'selected' : '') +
            '>' +
            k +
            ' ' +
            ui('分钟', 'min') +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      '<label>' +
      ui('深色纸面', 'Dark mode') +
      '<input type="checkbox" id="darkToggle" ' +
      (prefs.dark ? 'checked' : '') +
      '></label>' +
      (native
        ? '<label>' +
          ui('菜单栏隐藏提问和手记内容', 'Hide prompts and notes in the menu bar') +
          '<input id="maskToggle" type="checkbox" ' +
          (prefs.mask ? 'checked' : '') +
          '></label>'
        : '') +
      (native
        ? '<label>' +
          ui('菜单栏主动提示', 'Menu bar reminders') +
          '<input id="notifyToggle" type="checkbox" ' +
          (prefs.quiet ? '' : 'checked') +
          '></label>'
        : '') +
      '</div><p class="note">' +
      (native
        ? ui(
            '菜单栏图标单击立即回顾，右键打开菜单。主动提醒仅在应用运行时出现。',
            'Click the menu bar icon for a recap or right-click for more options. Reminders work while Re:Mind is running.',
          )
        : ui(
            '离线浏览副本 · 截止导出时刻，不会自行更新或显示系统提醒。',
            'Offline copy. Entries are frozen at export. Live updates and menu bar reminders are unavailable.',
          )) +
      '</p>' +
      '<h3>' +
      ui('话题和任务如何整理', 'How topics and tasks are grouped') +
      '</h3><p>' +
      (payload.catalog?.tasks?.length
        ? ui(
            '部分历史任务和进展根据原对话整理。',
            'Some earlier tasks and outcomes were summarized from the original conversations. ',
          )
        : '') +
      ui(
        '新记录按会话、话题和意图就地归并，轮内补充跟随该轮提问。重点排序优先考虑置顶、活跃天数、任务数及近期输入。任务划分和回顾建议可能有误，可展开核对原始输入和回复。',
        'Re:Mind groups new entries by chat, topic and intent on your Mac. Follow-ups belong to the original turn. Priority considers pins, active days, task count and recent prompts. Check the original prompts and replies if a grouping or suggestion seems off.',
      ) +
      '</p>' +
      '<div class="row split"><h3>' +
      ui('当前数据', 'Local data') +
      '</h3>' +
      (native
        ? '<button id="refreshSource" class="plain">' +
          ic('refresh') +
          ' ' +
          ui('刷新记录', 'Refresh entries') +
          '</button>'
        : '') +
      '</div><p>' +
      esc(warningText(payload.warning)) +
      ' ' +
      quantity(n, '条') +
      ' · ' +
      quantity(count(wholeHistory, 'id'), '个会话') +
      ' · ' +
      (n ? day(first) + ui(' 至 ', ' to ') : '') +
      day(clockNow) +
      ' ' +
      hm(clockNow) +
      ui('（上海）', ' (Shanghai time)') +
      '</p><p>' +
      ui(
        `已匹配历史归类 ${wholeHistory.filter((o) => !o.live).length} 条，按本地规则归类 ${wholeHistory.filter((o) => o.live).length} 条。`,
        `Matched to prior labels: ${wholeHistory.filter((o) => !o.live).length}. Grouped locally: ${wholeHistory.filter((o) => o.live).length}. `,
      ) +
      (payload.unmatched
        ? ui(
            `另有 ${payload.unmatched} 条旧记录缺少可核对的对应输入，未计入统计。`,
            `Excluded older entries without a matching prompt: ${payload.unmatched}. `,
          )
        : '') +
      ui(
        '较早部分按标题粗分。只统计能匹配到 Codex 用户消息的记录，过滤可识别的子任务、后台消息及分支继承内容。轮内补充包含你在确认框里的回答。查看回顾或原回复时，会按会话与时间读取对应轮次的最终回复摘录。摘录仅在内存中使用。原始提问通常会被截短，标签可以校正。可能存在漏记和误归类。',
        'Older entries may be grouped by title. Only matching Codex user messages count. Recognizable subtasks, background events and inherited messages from forks are excluded. Follow-ups include answers to confirmation prompts. Recaps can load final reply excerpts by chat and time. These excerpts stay in memory. Prompts may be shortened and some entries missed or mislabeled. You can correct labels.',
      ) +
      '</p>' +
      '<p>' +
      ui(
        '数据只在本机处理。应用仅保存导入的摘要、校正、偏好和旁注。不会写入 Codex 的数据文件。点击原会话会交给 Codex 打开。',
        'Re:Mind stores imported summaries, corrections, preferences and notes on your Mac. It never writes to Codex files. Opening a conversation takes you back to Codex.',
      ) +
      '</p>' +
      '<div class="row"><button id="manageAll" class="plain">' +
      ui('管理已收起的问题', 'Manage hidden questions') +
      '</button><button class="plain" id="howRead">' +
      ui('读图说明', 'How to read the map') +
      '</button></div>',
  )
  if ($('refreshSource'))
    $('refreshSource').onclick = () => {
      $('modal').close()
      send('refresh')
    }
  $('maxGap').onchange = (e) => {
    gap = prefs.gap = +e.target.value
    savePreferences()
    changePage(page, false)
    publishNote()
  }
  $('extraToggle').onchange = (e) => {
    T.skipExtras = prefs.skipExtras = !e.target.checked
    savePreferences()
    changePage(page, false)
    publishNote()
  }
  $('darkToggle').onchange = (e) => setTheme(e.target.checked)
  if ($('maskToggle'))
    $('maskToggle').onchange = (e) => {
      prefs.mask = e.target.checked
      savePreferences()
    }
  if ($('notifyToggle'))
    $('notifyToggle').onchange = (e) => {
      setQuiet(!e.target.checked)
      savePreferences()
    }
  $('manageAll').onclick = () => showIndex('hidden')
  $('howRead').onclick = readGuide
}
function readGuide() {
  const r = summarize(subset),
    n = subset.filter((v) => v.extra).length
  show(
    ui('怎样读这张图', 'Reading the time map'),
    '<p>' +
      ui('当前区间共 ', 'In this period, ') +
      quantity(subset.length - n, '轮') +
      (n ? ui('，另含 ', ' plus ') + quantity(n, '条轮内补充') : '') +
      ui('。共 ', '. ') +
      quantity(r.turns, '次跨话题') +
      ui('切换，', ', ') +
      quantity(r.drifts, '次换意图') +
      ui('。输入间隔超过 ', '. Gaps over ') +
      gap +
      ' ' +
      ui(
        '分钟时断开，长空档前后不计切换。',
        'min break the sequence. Switches across those gaps are excluded.',
      ) +
      '</p><h3>' +
      ui('上方看顺序', 'Read the sequence') +
      '</h3><p>' +
      ui(
        '每行一个话题。每一站是连续讨论同一意图的一条或多条记录，时间右上角 ⁺ 标记补充。横向距离等分，不代表耗时。向上或向下换行时换了话题，沿一行走是换了问题。点左边话题名可单独追踪，省略的记录以断点标出。',
        'Each row is a topic. Each stop groups consecutive entries with the same intent. A ⁺ marks a follow-up. The spacing shows order, not elapsed time. Moving between rows means a topic change. Moving along a row means a new question. Click a topic on the left to follow it. Breaks mark skipped entries.',
      ) +
      '</p><p>' +
      ui(
        '默认展开最近 60 站中切换较密的一段。点日期挑选其他片段，或拖动滑块按顺序回看。日期下的短柱反映记录数，点选跳到对应时段。',
        'The map opens on a busy segment among the latest 60 stops. Click the date to choose a different segment or drag the slider to replay it. The bars under the dates show entry counts. Click one to jump there.',
      ) +
      '</p><h3>' +
      ui('下方看时间', 'Read the calendar') +
      '</h3><p>' +
      ui(
        '色带对应真实日历。点行名对照两段经历，点圆点可直接回到那一刻。实心点表示问起同一意图，空心点是之后回到同一话题的其他问题。过近的点会合并。左侧带日期的是更早的线索。回放时，线索的截止点跟着时间移动。',
        'Colored tracks follow calendar time. Click a row label to compare two visits, or click a dot to jump to that moment. Filled dots mark the same intent. Hollow dots show a different question on the same topic. Nearby dots may merge. Dates at the left mark earlier threads. During replay, the cutoff moves with you.',
      ) +
      '</p><p class="note">' +
      ui(
        '记录表示向 Codex 提交问题的时刻，无法直接测量注意力或判断是否遗忘。估时另见观察日志。',
        'Entries show when you sent a prompt to Codex. They cannot measure focus or tell whether you forgot something. See Journal for time estimates.',
      ) +
      '</p><button id="configure" class="action">' +
      ui('修改统计口径', 'Adjust counting rules') +
      '</button>',
  )
  $('configure').onclick = showSettings
}
function pickWindow() {
  const days = grouped(T.rows, (r) => day(r.t)).reverse()
  const scenes = []
  for (let i = 0; i < T.stops.length; ) {
    const ss = [T.stops[i++]]
    while (
      i < T.stops.length &&
      ss.length < 8 &&
      sameWindow(ss.at(-1), T.stops[i]) &&
      new Set([...ss, T.stops[i]].map((o) => o.topic)).size <= 4
    )
      ss.push(T.stops[i++])
    scenes.push(ss)
  }
  const hits = scenes
    .filter((a) => a.length >= 3)
    .sort((a, b) => summarize(b).turns - summarize(a).turns || b.length - a.length)
    .slice(0, 4)
  show(
    ui('跳到一段时间', 'Jump to a moment'),
    '<p class="note">' +
      ui('按日选取，或回看切换较多的片段。', 'Pick a day or replay a segment with frequent switches.') +
      '</p><div class="datepick">' +
      days
        .map(
          ([d, r], i) =>
            '<button data-datepick="' +
            i +
            '">' +
            labelDate(r[0].t) +
            '<small>' +
            quantity(r.length, '条') +
            '</small></button>',
        )
        .join('') +
      '</div><h3>' +
      ui('选一段回放', 'Choose a replay') +
      '</h3>' +
      hits
        .map(
          (ss, i) =>
            '<button class="topicline" data-replay="' +
            i +
            '"><strong>' +
            fullStamp(ss[0].t) +
            ' · ' +
            esc(narrowLabel(ss[0].topic, 9)) +
            '</strong><small>' +
            quantity(summarize(ss).turns, '次切换') +
            ' ' +
            ic('play') +
            '</small></button>',
        )
        .join('') +
      '<button class="topicline" id="dense"><strong>' +
      ui('回到默认片段', 'Return to default segment') +
      '</strong>' +
      ic('undo') +
      '</button>',
  )
  all('[data-datepick]').forEach(
    (b) =>
      (b.onclick = () => {
        const s = days[+b.dataset.datepick][1][0]
        goRecord(s, { live: true, start: true })
      }),
  )
  all('[data-replay]').forEach(
    (b) =>
      (b.onclick = () => {
        goRecord(hits[+b.dataset.replay][0], { start: true })
        runTime()
      }),
  )
  $('dense').onclick = () => {
    $('modal').close()
    initTime()
  }
}
$('backWindow').innerHTML = ic('left')
$('nextWindow').innerHTML = ic('right')
$('tPrev').innerHTML = ic('prev')
$('tPlay').innerHTML = ic('play')
$('tNext').innerHTML = ic('next')
$('pickWindow').onclick = pickWindow
$('backWindow').onclick = () => goChunk(-1)
$('nextWindow').onclick = () => goChunk(1)
$('tPrev').onclick = () => readPoint(T.pos - 1)
$('tNext').onclick = () => readPoint(T.pos + 1)
$('tPlay').onclick = runTime
$('tLive').onclick = jumpToEnd
$('tSpeed').onchange = () => {
  if (T.timer) {
    stopMoving()
    runTime()
  }
}
$('timebar').oninput = (e) => readPoint(+e.target.value)
$('tLocate').onclick = () => (T.focus || T.bridge ? returnView() : pickWindow())
$('resetRoute').onclick = returnView
$('periodStat').onclick = readGuide
$('traceLegend').onclick = explainTrace
$('allIntents').onclick = () => showIndex('span')
$('list').onclick = () => showIndex()
$('find').onclick = searchTasks
setupDigest()
$('settings').onclick = showSettings
$('languageSwitch').onclick = switchLanguage
$('themeSwitch').onclick = () => {
  if (payload) setTheme(!prefs.dark)
}
$('peek').onclick = () => (page === 'time' ? readGuide() : mapGuide())
$('home').onclick = () => navigate('recap')
all('[data-page]').forEach((b) => (b.onclick = () => navigate(b.dataset.page)))
all('[data-days]').forEach((b) => (b.onclick = () => setPeriod(b.dataset.range)))
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'r' && !e.shiftKey) {
    e.preventDefault()
    if (!e.repeat) instantRecap()
    return
  }
  if ($('quick').open) return
  if (e.key === 'Escape' && !$('modal').open && page === 'time' && T.seq.length) homeReview()
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    window.ReMind.search()
    return
  }
  if (page !== 'time' || $('modal').open || !T.seq.length || e.target.closest('select,input,textarea')) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    readPoint(T.pos + (e.key === 'ArrowRight' ? 1 : -1))
  }
  if (e.key === ' ' && !e.target.closest('button,a')) {
    e.preventDefault()
    runTime()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMoving()
})
window.addEventListener('blur', stopMoving)
let resize
const layoutObserver = new ResizeObserver(() => {
  cancelAnimationFrame(resize)
  resize = requestAnimationFrame(() => {
    if (!payload || !subset.length) return
    if (page === 'time') drawInk()
    if (page === 'map') {
      place()
      applyView()
    }
  })
})
layoutObserver.observe($('space'))
layoutObserver.observe($('routeBody'))
window.ReMind = {
  memo: fromMenu(openMemo),
  openEntry: fromMenu(openEntry),
  explore: fromMenu(() => navigate('time')),
  instant: instantRecap,
  deliverInstant,
  reminders: fromMenu(reminderSettings),
  recap: fromMenu((kind) => {
    if (!kind) {
      D.range = 'auto'
      D.mode = 'topic'
      D.order = 'focus'
      resetDigest()
    }
    recap(kind)
  }),
  reply: showReply,
  mayRefresh: () =>
    !$('modal').open &&
    !T.timer &&
    !$('quick').open &&
    ((page === 'recap' && !D.expanded) ||
      (page === 'time' &&
        !T.oldView &&
        T.live &&
        T.pick < 0 &&
        (!T.seq.length || T.select === defaultPick()))),
  pending: () => {
    $('recapNow').classList.add('pending')
    $('recapNow').title = ui('有新记录，立即回顾 · ⌘R', 'New entries. Recap now · ⌘R')
  },
  setQuiet,
  load: loadJournal,
  openNote: fromMenu(openNote),
  settings: fromMenu(showSettings),
  notice: (message) => notifyLocal(warningText(message)),
  refresh: () => send('refresh'),
  search: fromMenu(searchTasks),
  pause: stopMoving,
}
if (native) {
  if (window.reMindAppearance) {
    prefs = window.reMindAppearance
    updateLanguage()
  }
  send('ready')
} else if (window.reMindData || window.mindmapData) loadJournal(window.reMindData || window.mindmapData)
else {
  $('recapHome').hidden = true
  $('space').hidden = true
  $('intro').hidden = false
  $('intro').textContent = ui(
    '请使用 ReMind.app 打开本机日志。',
    'Open ReMind.app to view your local journal.',
  )
}
