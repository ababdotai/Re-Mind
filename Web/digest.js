'use strict'

// The primary unit is a user's task. A provider supplies source, turn, id,
// timestamps, labels, and a route back to the original conversation.
const D = {
  range: 'auto',
  mode: 'topic',
  order: 'focus',
  expanded: '',
  limit: 5,
  index: 0,
  topics: [],
  tasks: [],
  rows: [],
  choices: [],
  cut: 0,
}
const provider = (r) => r.source || 'Codex'
const displayName = (name) =>
  Object.hasOwn(payload.catalog?.names || {}, name) ? payload.catalog.names[name] : name
// A quoted heading or link can fill the whole truncated intent. Prefer a
// literal goal clause if present, keeping the source excerpt and key intact.
function taskHeading(r) {
  if (!r.live || r.edited || !r.excerpt || !r.intent.includes('…')) return r.intent
  const phrases = r.excerpt
    .split(/[，,。！？?!；;\n]/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 6 && t.length <= 36)
  const goal = phrases.find((t) =>
    /^(让(?:人|我|用户|它|大家)|目标是|希望能|需要让|我希望|做出一个)/u.test(t),
  )
  const action = phrases.find((t) =>
    /^(?:请|请你|我希望|我想要?|帮我|麻烦你|我认为应|需要|能否|能不能)?(?:尽量|直接|先)?(?:添加|更新|增加|对比|分析|排查|查找|整理|核对|优化|调整|重写|简化|减少|修复|实现|设计|评估|移除|删除|保留|修改|支持|提供|检查|验证|测试|计算|部署)/u.test(
      t,
    ),
  )
  const phrase = goal || action
  return phrase
    ? phrase.replace(/^(?:目标是|我希望能?|请你?|帮我|我认为应|麻烦你)/u, '')
    : r.intent.replace(/^\*{2}|^#+\s+|\*{2}$/g, '')
}
// Only attach an ambiguous follow-up to the preceding task in the same thread.
function isContinuation(r, previous) {
  if (!previous || !r.live || r.edited || previous.last.edited || r.t - previous.last.t > 2 * 3600)
    return false
  if (
    r.t - previous.last.t < 45 * 60 &&
    r.intent.length <= 15 &&
    /^(?:这[个是里样]|那[个是里样]|刚才|上面|它|上一[个次])/.test(r.intent)
  )
    return true
  return /^(?:继续(?:吧|做|试试|之前的|刚才的)?|好[的啊]?|没问题|可以[了的]?|再试[试下]?|试一下|就这样|按这个来|然后呢|进度如何|现在怎么样了|你是在干啥|确认)[。！!？?]*$/u.test(
    r.intent,
  )
}
function collectTasks(rows, cut = clockNow, catalog = payload.catalog) {
  const annotations = new Map()
  const exact = (r) => JSON.stringify([provider(r), r.topic, r.t, r.uid])
  for (const [index, d] of (catalog?.tasks || []).entries()) {
    if (!d.stamps?.length || d.uids?.length !== d.stamps.length || !d.title || d.stamps.at(-1) > cut) continue
    d.stamps.forEach((t, i) =>
      annotations.set(JSON.stringify(['Codex', d.topic, t, d.uids[i]]), { index, d }),
    )
  }
  const tasks = new Map(),
    turnTask = new Map(),
    latest = new Map()
  for (const r of rows) {
    const source = provider(r),
      turn = JSON.stringify([source, r.id, r.turn, r.topic])
    const thread = JSON.stringify([source, r.id, r.topic])
    const prior = latest.get(thread)
    const tagged = r.edited ? undefined : annotations.get(exact(r))
    let key = tagged ? 'task.' + tagged.index : JSON.stringify([source, r.id, r.topic, r.intent])
    if (!tagged && !r.edited && r.extra && r.turn && turnTask.has(turn)) key = turnTask.get(turn)
    else if (!tagged && !r.extra && isContinuation(r, prior)) key = prior.key
    if (!r.extra && r.turn) turnTask.set(turn, key)
    if (!tasks.has(key))
      tasks.set(key, {
        key,
        name: r.topic,
        title: tagged?.d.title || taskHeading(r),
        source,
        rows: [],
        annotation: tagged?.d,
      })
    const task = tasks.get(key)
    task.rows.push(r)
    task.last = r
    latest.set(thread, task)
  }
  for (const task of tasks.values()) {
    const meta = task.annotation
    task.outcome =
      meta?.uids.at(-1) === task.last.uid && (meta.availableAt || task.last.t) <= cut
        ? meta.outcome || ''
        : ''
    task.pinned = task.rows.some((r) => prefs.pins.includes(keyFor(r)))
    task.closed = task.rows.every((r) => muted(keyFor(r)))
  }
  return Array.from(tasks.values()).sort((a, b) => b.last.t - a.last.t)
}
function collectTopics(tasks, cut) {
  return grouped(tasks, (t) => t.name).map(([name, tasks]) => {
    const last = tasks[0].last,
      rows = tasks.flatMap((t) => t.rows)
    const days = new Set(rows.map((r) => day(r.t))).size
    const weight =
      (tasks.some((t) => t.pinned) ? 1000 : 0) +
      Math.min(days, 5) * 1.5 +
      Math.sqrt(Math.min(14, rows.length)) +
      Math.min(tasks.length, 5) * 1.15 +
      5 / (1 + (cut - last.t) / DAY)
    return { name, tasks, last, weight }
  })
}
function rangeFor(which) {
  const week = today - ((weekdayNumber(today) + 6) % 7) * DAY
  const opts = {
    today: [ui('今日回顾', 'Today'), today, clockNow],
    yesterday: [ui('昨日回顾', 'Yesterday'), today - DAY, today - 1],
    previous: [ui('上周回顾', 'Last week'), week - 7 * DAY, week - 1],
    week: [ui('本周回顾', 'This week'), week, clockNow],
    seven: [ui('近 7 天', 'Past 7 days'), today - 6 * DAY, clockNow],
    month: [ui('近 30 天', 'Past 30 days'), today - 29 * DAY, clockNow],
    year: [ui('近一年', 'Past year'), today - 364 * DAY, clockNow],
  }
  if (which === 'recentSession' || which === 'lastDay') {
    const rows = wholeHistory.filter(
      (r) => (!T.skipExtras || !r.extra) && (which !== 'lastDay' || r.t < today),
    )
    const last = rows.at(-1)
    if (last && which === 'lastDay')
      opts.lastDay = [ui('上次回顾', 'Last active day'), tick(last.t), tick(last.t) + DAY - 1]
    if (last && which === 'recentSession') {
      let first = rows.length - 1
      while (first > 0 && rows[first].t - rows[first - 1].t <= gap * 60) first--
      opts.recentSession = [ui('离开前的讨论', 'Before your break'), rows[first].t, clockNow]
    }
  }
  const has = (k) =>
    wholeHistory.some((r) => r.t >= opts[k][1] && r.t <= opts[k][2] && (!T.skipExtras || !r.extra))
  const auto =
    weekdayNumber(clockNow) === 1 && has('previous')
      ? 'previous'
      : has('seven')
        ? 'seven'
        : has('month')
          ? 'month'
          : wholeHistory.length
            ? 'year'
            : 'seven'
  const key = Object.hasOwn(opts, which) ? which : auto
  const [label, from, cut] = opts[key] || opts[auto]
  return { key, label, from, cut, opts }
}
function dateRange(a, b) {
  const label = (t) => {
    const month = Number(iso(t).slice(5, 7)),
      date = Number(iso(t).slice(8, 10))
    return ui(`${month} 月 ${date} 日`, `${monthName(month)} ${date}`)
  }
  if (iso(a).slice(0, 4) !== iso(b).slice(0, 4))
    return day(a).replaceAll('-', '.') + ' — ' + day(b).replaceAll('-', '.')
  if (day(a) === day(b)) return label(a) + ' · ' + wd(a)
  if (iso(a).slice(0, 7) === iso(b).slice(0, 7))
    return label(a) + ' — ' + Number(iso(b).slice(8, 10)) + ui(' 日', '')
  return label(a) + ' — ' + label(b)
}
function resetDigest() {
  D.limit = 5
  D.expanded = ''
  D.index = 0
  D.openSingle = true
}
function periodForReminder(kind) {
  if (kind === 'evening') return 'today'
  if (isTopicMoment(kind)) return 'seven'
  const hasYesterday = wholeHistory.some(
    (r) => r.t >= today - DAY && r.t < today && (!T.skipExtras || !r.extra),
  )
  const requested =
    kind === 'monday'
      ? 'previous'
      : kind === 'morning'
        ? hasYesterday
          ? 'yesterday'
          : 'lastDay'
        : 'recentSession'
  const bounds = rangeFor(requested)
  return wholeHistory.some((r) => r.t >= bounds.from && r.t <= bounds.cut && (!T.skipExtras || !r.extra))
    ? requested
    : 'auto'
}
function recap(reason = '') {
  const kind = reminderKey(reason)
  if ($('modal').open) $('modal').close()
  if (kind) {
    D.range = periodForReminder(kind)
    D.mode = 'topic'
    D.order = kind === 'monday' ? 'focus' : 'recent'
    resetDigest()
  }
  changePage('recap')
}
function drawDigest() {
  const range = rangeFor(D.range)
  if (D.currentKey !== range.key) {
    resetDigest()
    D.currentKey = range.key
  }
  D.cut = range.cut
  if (mapRange !== standardRange(range.key)) {
    mapRange = standardRange(range.key)
    setBounds()
  }
  D.rows = wholeHistory.filter((r) => r.t >= range.from && r.t <= D.cut && (!T.skipExtras || !r.extra))
  D.tasks = collectTasks(D.rows, D.cut)
  D.topics = collectTopics(D.tasks, D.cut)
  if (
    D.openSingle &&
    D.mode === 'topic' &&
    D.topics.length === 1 &&
    D.tasks.length >= 2 &&
    D.tasks.length <= 5
  )
    D.expanded = D.topics[0].name
  D.openSingle = false
  if (!D.topics.some((t) => t.name === D.expanded)) D.expanded = ''
  $('periodTitle').textContent = range.label
  $('periodDates').textContent =
    range.key === 'recentSession' && D.rows.length
      ? day(range.from) === day(D.rows.at(-1).t)
        ? short(range.from) + ' · ' + hm(range.from) + ' — ' + hm(D.rows.at(-1).t)
        : fullStamp(range.from) + ' — ' + fullStamp(D.rows.at(-1).t)
      : dateRange(range.from, D.cut)
  drawPeriodRow(range.key)
  drawResumeLine()
  const agents = [...new Set(D.rows.map(provider))]
  const sessions = new Set(D.rows.map((r) => JSON.stringify([provider(r), r.id]))).size
  $('recapSources').innerHTML =
    '<i></i>' +
    esc(agents.join(ui('、', ', ')) || 'Codex') +
    (sessions ? ' · ' + quantity(sessions, '个会话') : '')
  $('recapAlert').hidden = !payload.warning
  $('recapAlert').textContent = warningText(payload.warning)
  $('topicTotal').textContent = D.topics.length
  $('taskTotal').textContent = D.tasks.length
  drawEntries()
  drawQuestion()
}
function drawEntries() {
  snippetObserver.disconnect()
  const byTopic = D.mode === 'topic'
  $('byTopic').setAttribute('aria-pressed', String(byTopic))
  $('byTask').setAttribute('aria-pressed', String(!byTopic))
  $('sortRows').hidden = !byTopic || D.topics.length < 2
  $('sortRows').querySelector('span').textContent =
    D.order === 'focus' ? ui('重点在前', 'Priority first') : ui('最近在前', 'Recent first')
  const topics = D.topics
    .slice()
    .sort((a, b) => (D.order === 'focus' ? b.weight - a.weight : 0) || b.last.t - a.last.t)
  const items = byTopic ? topics : D.tasks
  const shown = items.slice(0, D.limit)
  let html = ''
  for (const [i, item] of shown.entries()) {
    const r = item.last,
      task = byTopic ? item.tasks[0] : item
    const opened = byTopic && D.expanded === item.name
    const state = task.closed ? ui('已收起', 'Hidden') : task.pinned ? ui('已置顶', 'Pinned') : ''
    const meta = byTopic ? quantity(item.tasks.length, '项任务') : state || short(r.t)
    const title = byTopic ? displayName(item.name) : task.title
    const body = byTopic
      ? task.outcome || task.title
      : displayName(task.name) + (task.outcome ? ' · ' + task.outcome : '')
    html +=
      '<article class="digestEntry' +
      (opened ? ' expanded' : '') +
      '" style="--t:' +
      tint(r) +
      '"><button class="summaryBtn" data-row="' +
      i +
      '" ' +
      (byTopic ? 'aria-expanded="' + opened + '"' : '') +
      '>' +
      '<span class="entryArt">' +
      doodle(r.cat) +
      '</span><span class="entryCopy"><strong>' +
      esc(title) +
      '</strong><span class="entrySummary" data-blurb="' +
      i +
      '">' +
      esc(body) +
      '</span></span>' +
      '<small>' +
      meta +
      '</small>' +
      ic(byTopic ? 'down' : 'right') +
      '</button>'
    if (opened) {
      html +=
        '<div class="taskList">' +
        item.tasks
          .map(
            (t, j) =>
              '<button data-subtask="' +
              j +
              '"><time>' +
              short(t.last.t) +
              '</time><span>' +
              esc(t.title) +
              '</span>' +
              ic('right') +
              '</button>',
          )
          .join('') +
        '</div>'
    }
    html += '</article>'
  }
  $('recapList').innerHTML =
    html ||
    '<section class="emptyDigest"><h2>' +
      (wholeHistory.length
        ? ui('这段时间没有新对话。', 'No new conversations in this period.')
        : ui('还没有可回顾的对话。', 'No conversations to recap yet.')) +
      '</h2><button class="plain" id="emptyAction">' +
      (wholeHistory.length && D.currentKey !== 'year'
        ? ui('查看近一年', 'See the past year')
        : ui('查看数据来源', 'Check sources')) +
      ic('right') +
      '</button></section>'
  if ($('emptyAction'))
    $('emptyAction').onclick = () => {
      if (!wholeHistory.length || D.range === 'year') showDataSettings()
      else {
        D.range = 'year'
        resetDigest()
        drawDigest()
      }
    }
  all('[data-row]').forEach((b) => {
    const i = +b.dataset.row,
      item = shown[i]
    b.onclick = () => {
      if (!byTopic) {
        taskDetail(item)
        return
      }
      D.expanded = D.expanded === item.name ? '' : item.name
      drawEntries()
      const active = document.querySelector('[data-row="' + i + '"]')
      active?.focus({ preventScroll: true })
      if (active && D.expanded)
        active.closest('article').scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    if (byTopic && item.name === D.expanded)
      all('[data-subtask]').forEach((x) => (x.onclick = () => taskDetail(item.tasks[+x.dataset.subtask])))
    const task = byTopic ? item.tasks[0] : item
    if (!task.outcome)
      requestSnippet(
        task.last,
        b.querySelector('[data-blurb]'),
        D.cut,
        byTopic ? '' : displayName(task.name) + ' · ',
      )
  })
  $('moreTopics').hidden = items.length <= 5
  const more = Math.min(20, items.length - D.limit)
  const subject = byTopic ? '个话题' : '项任务'
  $('moreTopics').innerHTML =
    (D.limit >= items.length
      ? ui('收起', 'Show less')
      : items.length <= 30
        ? ui('查看全部 ', 'Show all ') + quantity(items.length, subject)
        : ui(`再看 ${more} 个${byTopic ? '话题' : '任务'}`, `Show ${more} more`)) + ic('down')
  $('moreTopics').onclick = () => {
    const collapse = D.limit >= items.length
    D.limit = collapse ? 5 : items.length <= 30 ? items.length : D.limit + 20
    if (collapse) D.expanded = ''
    drawEntries()
    if (collapse) $('digest').scrollIntoView({ block: 'start' })
  }
}
function taskDetail(task, cut = D.cut) {
  if (!task) return
  const r = task.last
  show(
    task.title,
    '<div class="taskDetail"><p class="taskMeta">' +
      esc(displayName(task.name)) +
      '　·　' +
      esc(task.source) +
      '　·　' +
      fullStamp(r.t) +
      '</p>' +
      (task.outcome ? '<div class="taskOutcome">' + esc(task.outcome) + '</div>' : '') +
      '<h3>' +
      ui('上次回复', 'Last reply') +
      '</h3><div id="detailReply"></div>' +
      '<details id="taskEvidence"><summary>' +
      quantity(task.rows.length, '条相关输入') +
      ui(' · 节选', ' · excerpts') +
      '</summary>' +
      task.rows
        .slice()
        .reverse()
        .map(
          (a, i) =>
            '<button class="sourceLine" data-source="' +
            i +
            '"><time>' +
            fullStamp(a.t) +
            '</time><span>' +
            esc(a.excerpt || a.intent) +
            '</span>' +
            ic('right') +
            '</button>',
        )
        .join('') +
      '</details>' +
      '<div class="taskActions"><button id="taskReturn" class="action">' +
      ui('接着做', 'Resume') +
      ' ' +
      ic('arrow') +
      '</button>' +
      link(r.id, ui('打开原会话', 'Open chat')) +
      '<button class="plain" id="taskPin">' +
      ui('跟进或完成', 'Manage follow-up') +
      '</button></div></div>',
  )
  if (native) requestReply(r, $('detailReply'), cut)
  else
    $('detailReply').textContent = ui(
      '打开本机应用可查看原回复摘录。',
      'Open the Mac app to see a reply excerpt.',
    )
  $('taskReturn').onclick = () => resumeTask(task, cut)
  $('taskPin').textContent = task.closed
    ? ui('已收起 · 管理', 'Hidden · Manage')
    : task.pinned
      ? ui('已置顶 · 管理', 'Pinned · Manage')
      : ui('跟进或完成', 'Manage follow-up')
  $('taskPin').onclick = () => manageKey(keyFor(r), task)
  all('[data-source]').forEach(
    (b) => (b.onclick = () => goRecord(task.rows.at(-1 - Number(b.dataset.source)), { live: true })),
  )
}
function resumeTask(task, cut = clockNow) {
  const r = task.last
  const st = getStory(keyFor(r), cut)
  if (st) {
    resume(r, st)
    return
  }
  const name = displayName(task.name)
  const summary = task.outcome
    ? ui(`上次回顾记下的是「${task.outcome}」。`, `The last recap said “${task.outcome}”. `)
    : ''
  draft(
    ui('从这里继续', 'Continue from here'),
    ui(
      `接着「${name}」里的任务「${task.title}」。${summary}先核对原会话和最新进展，告诉我做到哪一步、还需验证什么，再建议下一步。`,
      `Let’s continue “${task.title}” in “${name}”. ${summary}Check the original chat and the latest progress. What have we done, what still needs verification, and what should we do next?`,
    ),
    r.id,
    esc(fullStamp(r.t) + ' · ' + name + ' · ' + task.title),
  )
}

function openEntry(uid) {
  const r = wholeHistory.find((r) => r.uid === uid)
  if (!r) {
    recap()
    return
  }
  if ($('modal').open) $('modal').close()
  if (page !== 'recap') recap()
  if (uid === pickRecap()?.uid && uid !== lastOpen()?.uid) {
    openNote(uid)
    return
  }
  const task = collectTasks(
    wholeHistory.filter((o) => o.topic === r.topic && o.t <= r.t && (!T.skipExtras || !o.extra)),
  ).find((t) => t.rows.some((row) => row.uid === r.uid))
  if (task) taskDetail(task, clockNow)
}
function searchTasks() {
  if (page !== 'recap') {
    showIndex()
    return
  }
  const tasks = collectTasks(wholeHistory.filter((r) => !T.skipExtras || !r.extra))
  show(
    ui('查找话题和任务', 'Find topics and tasks'),
    '<input id="query" type="search" aria-label="' +
      ui('查找话题和任务', 'Find topics and tasks') +
      '" placeholder="' +
      ui('话题、任务或日期', 'Topic, task or date') +
      '"><div id="matchCount" class="row split"><p class="note"></p><button class="plain" id="moreSearch">' +
      ui('按意图查找', 'Search by intent') +
      '</button></div><div id="results"></div>',
  )
  $('moreSearch').onclick = () => showIndex()
  let limit = 40
  function search() {
    const q = $('query').value.trim().toLowerCase()
    const hits = tasks.filter(
      (t) =>
        !q ||
        [t.name, displayName(t.name), t.title, t.outcome || '', t.source].some((x) =>
          x.toLowerCase().includes(q),
        ) ||
        t.rows.some(
          (r) =>
            r.intent.toLowerCase().includes(q) ||
            (r.excerpt || '').toLowerCase().includes(q) ||
            fullStamp(r.t).includes(q) ||
            day(r.t).includes(q),
        ),
    )
    $('matchCount').firstElementChild.textContent =
      ui('近一年 · ', 'Past year · ') + quantity(hits.length, '项任务')
    $('results').innerHTML =
      hits
        .slice(0, limit)
        .map(
          (t, i) =>
            '<div class="resultline"><button data-taskhit="' +
            i +
            '"><small>' +
            dot(t.last.cat) +
            ' ' +
            esc(displayName(t.name)) +
            '　' +
            fullStamp(t.last.t) +
            '</small><b>' +
            esc(t.title) +
            '</b></button>' +
            ic('right') +
            '</div>',
        )
        .join('') +
      (hits.length > limit
        ? '<button id="moreHits" class="plain">' + ui('查看更多', 'Show more') + '</button>'
        : '')
    all('[data-taskhit]').forEach((b) => (b.onclick = () => taskDetail(hits[+b.dataset.taskhit], clockNow)))
    if ($('moreHits'))
      $('moreHits').onclick = () => {
        limit += 40
        search()
      }
  }
  $('query').oninput = () => {
    limit = 40
    search()
  }
  search()
  $('query').focus()
}

// Keep the right margin to one question. Suggestions never imply that work
// was forgotten or unfinished. Do not pull a later event into an older page.
function questionChoices() {
  const rows = D.rows
  const cut = D.cut,
    picked = pickRecap(cut)
  if (!rows.length && cut !== clockNow) return []
  const choices = new Map(),
    ids = new Set(rows.map((r) => r.uid))
  const add = (r) => {
    if (!r || r.t > cut || muted(keyFor(r)) || choices.has(keyFor(r)) || (T.skipExtras && r.extra)) return
    const st = getStory(keyFor(r), cut)
    if (!ids.has(r.uid) && !ids.has(st?.to?.uid)) return
    const to = st?.to || rows.find((x) => x.t > r.t && x.topic === r.topic && keyFor(x) !== keyFor(r))
    choices.set(keyFor(r), { r, st, to })
  }
  for (const k of prefs.pins) add(series(k, cut).at(-1))
  add(picked)
  for (const st of dailyOrder(
    stories.filter((st) => getStory(st.key, cut)),
    cut,
  ))
    add(st.from)
  for (const g of rankKeys(rows, cut)) {
    if (choices.size >= 10) break
    if (g.age >= 0.5 && g.score >= 5.1 && g.age <= 45) add(g.last)
  }
  // A short current session rarely has an older question of its own.
  // Keep the carry-over explicitly separate from its visible task count.
  if (
    !choices.size &&
    cut === clockNow &&
    picked &&
    picked.t < rangeFor(D.range).from &&
    !muted(keyFor(picked))
  ) {
    const st = getStory(keyFor(picked), cut)
    choices.set(keyFor(picked), { r: picked, st, to: st?.to, earlier: true })
  }
  return [...choices.values()]
}
function drawQuestion() {
  D.choices = questionChoices()
  const box = $('marginNote')
  const memo = latestMemo()
  const available = memo && dateNum(memo.at) <= D.cut
  box.hidden = !D.choices.length && !available
  box.parentElement.classList.toggle('noQuestion', box.hidden)
  box.replaceChildren()
  if (D.choices.length) {
    D.index = D.index % D.choices.length
    const { r, st, to, earlier } = D.choices[D.index]
    const title = st?.title?.split('|') || [r.intent]
    const known = D.tasks.find((t) => t.rows.some((a) => a.uid === r.uid))
    const reason =
      st?.lead ||
      (to
        ? ui(
            `后来你又回到了这个话题，接着讨论「${narrowLabel(to.intent, 30)}」。`,
            `You returned to this topic to discuss “${narrowLabel(to.intent, 30)}”.`,
          )
        : known?.outcome ||
          ui(
            `上次提到这件事是在 ${fullStamp(r.t)}。这段时间里还没看到同一问题的后续。`,
            `Last asked on ${fullStamp(r.t)}. No follow-up on this question appears in this period.`,
          ))
    const route = to
      ? '<svg class="trail" viewBox="0 0 248 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M11 21C58 20 79 5 116 14S171 29 233 10" stroke-dasharray="4 5"/><path d="M220 7l14 2-9 10" stroke-linejoin="round"/><circle cx="10" cy="21" r="4.2" fill="currentColor"/><circle cx="235" cy="9" r="7" opacity=".19" fill="currentColor" stroke="none"/></svg>' +
        '<span><time>' +
        short(r.t) +
        ' ' +
        ui('提问', 'Asked') +
        '</time><time>' +
        short(to.t) +
        ' ' +
        ui('回到话题', 'Revisited') +
        '</time></span>'
      : '<span><time>' +
        short(r.t) +
        ' ' +
        ui('提问', 'Asked') +
        '</time>' +
        ui('查看当时的讨论', 'View discussion') +
        ' ' +
        ic('right') +
        '</span>'
    box.innerHTML =
      '<div class="paperNote"><div class="noteKicker">' +
      (prefs.pins.includes(keyFor(r))
        ? ui('置顶跟进', 'Pinned')
        : earlier
          ? ui('之前的问题', 'Earlier question')
          : ui('值得再想想', 'Worth another look')) +
      '</div>' +
      '<div class="questionTopic">' +
      esc(displayName(r.topic)) +
      '</div><h2>' +
      esc(title[0]) +
      (title[1] ? '<br><em>' + esc(title[1]) + '</em>' : '') +
      '</h2>' +
      '<p>' +
      esc(reason) +
      '</p><button id="noteRoute" title="' +
      ui('在时间地图查看', 'Show on time map') +
      '" aria-label="' +
      ui('在时间地图查看这段经历', 'Show this thread on the time map') +
      '">' +
      route +
      '</button>' +
      '<button class="action" id="resumeQuestion">' +
      ui('继续这个问题', 'Follow up') +
      ' ' +
      ic('arrow') +
      '</button></div>' +
      '<div class="paperActions">' +
      (D.choices.length > 1
        ? '<button id="cycleQuestion">' + ic('refresh') + ui('换一个', 'Another question') + '</button>'
        : '') +
      '<button id="manageQuestion">' +
      ui('跟进或收起', 'Pin or hide') +
      '</button></div>'
    $('noteRoute').onclick = () =>
      goRecord(r, { live: true, pin: keyFor(r), bridge: to ? [r.t, to.t] : null })
    $('resumeQuestion').onclick = () => resume(r, st)
    $('manageQuestion').onclick = () => manageKey(keyFor(r))
    if ($('cycleQuestion'))
      $('cycleQuestion').onclick = () => {
        D.index++
        drawQuestion()
        $('cycleQuestion')?.focus({ preventScroll: true })
      }
  }
  if (available) {
    const btn = document.createElement('button')
    btn.className = 'memoLine'
    btn.innerHTML =
      ic('book') +
      '<span><small>' +
      short(dateNum(memo.at)) +
      ' ' +
      ui('手记', 'Note') +
      '</small>' +
      esc(narrowLabel(memo.text, 50)) +
      '</span>'
    btn.onclick = openMemo
    box.append(btn)
  }
}
function setupDigest() {
  $('recapSources').onclick = showDataSettings
  $('moment').onclick = toggleOutlook
  setupRecall()
  for (const [name, mode] of [
    ['byTopic', 'topic'],
    ['byTask', 'task'],
  ]) {
    $(name).onclick = () => {
      if (D.mode !== mode) {
        D.mode = mode
        D.limit = 5
        D.expanded = ''
        drawEntries()
      }
    }
  }
  $('sortRows').onclick = () => {
    D.order = D.order === 'focus' ? 'recent' : 'focus'
    D.expanded = ''
    drawEntries()
  }
}
