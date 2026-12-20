'use strict'
const keyFor = (x) => JSON.stringify([x.topic, x.intent])
const dateText = (t) => short(t).replace('/', '.')
const labelDate = (t) => short(t) + ' ' + wd(t)
const fullStamp = (t) => short(t) + ' ' + hm(t)
const spanT = (t) =>
  t >= DAY
    ? Math.floor(t / DAY) + ' ' + ui('天', 'd')
    : t >= 3600
      ? Math.floor(t / 3600) + ' ' + ui('小时', 'h')
      : t >= 60
        ? Math.floor(t / 60) + ' ' + ui('分钟', 'min')
        : t > 0
          ? t + ' ' + ui('秒', 's')
          : ui('刚刚', 'just now')
const stepUnits = (t) =>
  t < 60
    ? t + ' ' + ui('秒', 's')
    : t < 3600
      ? Math.round(t / 60) + ' ' + ui('分', 'min')
      : t < DAY
        ? Math.floor(t / 3600) + ' ' + ui('小时', 'h')
        : Math.floor(t / DAY) + ' ' + ui('天', 'd')
const tick = (t) => dateNum(day(t))
const titleFor = (t) => displayName(t).split(' · ')[0] || t
const tabColor = (r) => 'var(--' + r.cat + ')'
const tint = (r) => tabColor(r)
const narrowLabel = (x, m = 6) => {
  let used = 0,
    v = ''
  for (let c of x) {
    used += c.charCodeAt(0) > 255 ? 1 : 0.56
    if (used > m + 0.01) return v + '…'
    v += c
  }
  return v
}
const miniIntent = (x, n = 6.2) => narrowLabel(x.short || x.intent, n)
const T = {
  bridge: null,
  rows: [],
  stops: [],
  seq: [],
  focus: '',
  head: 0,
  pos: 0,
  live: true,
  select: null,
  timer: null,
  pick: -1,
  oldView: null,
  muted: new Map(),
  pins: [],
  skipExtras: false,
  indexScope: 'all',
  isPeeking: false,
}
const lastOf = (s) => s.rows.at(-1)
const stampStop = (s) =>
  s.end === s.t
    ? fullStamp(s.t)
    : fullStamp(s.t) + ' – ' + (day(s.t) === day(s.end) ? hm(s.end) : fullStamp(s.end))
const nowAt = () => (T.live || !T.seq[T.pos] ? archiveEnd : T.seq[T.pos].end)
const visibleRows = () => T.rows.filter((r) => r.t <= nowAt())
const lastTime = (a) => a[a.length - 1].t
function foldRows(arr) {
  let out = []
  for (const r of arr) {
    const p = out.at(-1)
    if (!p || r.t - p.end > gap * 60 || keyFor(p) !== keyFor(r)) {
      out.push({ ...r, startIndex: out.length, rows: [r], end: r.t })
    } else {
      p.rows.push(r)
      p.end = r.t
    }
  }
  return out
}
function summarize(rows) {
  let turns = 0,
    drifts = 0,
    breaks = 0
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    if ((a.startIndex != null && b.startIndex !== a.startIndex + 1) || b.t - (a.end || a.t) > gap * 60)
      breaks++
    else if (a.topic !== b.topic) turns++
    else if (a.intent !== b.intent) drifts++
  }
  return { turns, drifts, breaks }
}
function rebuild() {
  T.rows = wholeHistory.filter((r) => r.t >= start && r.t < end && (!T.skipExtras || !r.extra))
  T.stops = foldRows(T.rows)
  if (T.focus && !T.stops.some((x) => x.topic === T.focus)) T.focus = ''
  T.seq = T.stops.filter((s) => !T.focus || s.topic === T.focus)
  if (T.bridge) {
    const [first, last] = T.bridge.map((t) => T.stops.findIndex((s) => s.t <= t && t <= s.end))
    if (first < 0 || last <= first) {
      T.bridge = null
      return
    }
    // A comparison keeps immediate neighbours, never connects omitted steps.
    const chosen = new Set([first, last])
    const tags = new Set([T.stops[first].topic, T.stops[last].topic])
    for (const dx of [1, -1, 2, -2, 3, -3]) {
      for (const ix of [first + dx, last + dx]) {
        const r = T.stops[ix]
        if (r && chosen.size < 8 && (tags.has(r.topic) || tags.size < 4)) {
          chosen.add(ix)
          tags.add(r.topic)
        }
      }
    }
    T.seq = T.stops.filter((s) => chosen.has(s.startIndex))
  }
}
const sameWindow = (a, b) => b.startIndex === a.startIndex + 1 && b.t - a.end <= gap * 60
function sliceStops(base = T.head) {
  let ss = [],
    tags = new Set()
  for (const s of T.seq.slice(base, base + 8)) {
    if (tags.size === 4 && !tags.has(s.topic)) break
    ss.push(s)
    tags.add(s.topic)
  }
  return ss
}
function startAt(ix, after = false) {
  let k = Math.max(0, Math.min(T.seq.length - 1, ix))
  let head = k
  for (let i = 0; i < (after ? 7 : 2) && head > 0; i++) {
    if (head - 1 + sliceStops(head - 1).length <= k) break
    head--
  }
  return head
}
function findPos(t) {
  const found = T.seq.findIndex((s) => s.end >= t)
  return found < 0 ? T.seq.length - 1 : found
}
function bestStretch(stops) {
  let best = -1,
    choice = 0
  for (let i = Math.max(0, stops.length - 60); i < stops.length; i++) {
    const slice = stops.slice(i, i + 8),
      stats = summarize(slice)
    if (new Set(slice.map((r) => r.topic)).size > 4) continue
    const score = stats.turns * 3 + stats.drifts * 0.65 - stats.breaks * 3 + slice.length * 0.4 + i * 0.007
    if (score > best) {
      choice = i
      best = score
    }
  }
  return choice
}
function leadIn() {
  T.focus = ''
  T.bridge = null
  rebuild()
  if (!T.seq.length) return
  T.head = bestStretch(T.seq)
  T.pos = T.head + sliceStops().length - 1
  T.live = true
  T.pick = -1
  T.oldView = null
}
function initTime() {
  stopMoving()
  leadIn()
  if (!T.seq.length) return
  T.select = defaultPick()
  drawTime(true)
}
function stateCopy() {
  return {
    mapRange,
    bridge: T.bridge,
    focus: T.focus,
    head: T.head,
    pos: T.pos,
    live: T.live,
    select: T.select,
    pick: T.pick,
  }
}
function returnView() {
  stopMoving()
  const v = T.oldView
  if (v) {
    mapRange = v.mapRange
    setBounds()
    Object.assign(T, v)
    T.oldView = null
    rebuild()
  } else {
    leadIn()
    T.select = defaultPick()
  }
  drawTime(true)
}
function exploreTime(t, opt = {}) {
  stopMoving()
  if (!T.oldView && opt.save) T.oldView = stateCopy()
  if (t < start || t >= end || opt.bridge?.[1] >= end) {
    mapRange = rangeContaining(t)
    setBounds()
  }
  $('bookmark').textContent = pageStamp(archiveEnd)
  T.focus = opt.topic || ''
  T.bridge = opt.bridge || null
  rebuild()
  if (!T.seq.length) {
    changePage('time')
    return
  }
  T.pos = opt.uid ? T.seq.findIndex((stop) => stop.rows.some((x) => x.uid === opt.uid)) : -1
  if (T.pos < 0) T.pos = findPos(t)
  T.head = T.bridge ? 0 : opt.start ? T.pos : startAt(T.pos)
  if (!opt.topic && opt.day) {
    T.head = T.pos
  }
  T.live = !!opt.live
  T.select = opt.pin || null
  T.pick = T.select ? -1 : T.pos
  drawTime(true)
}
function readPoint(i, bring = false, inMotion = false) {
  if (!inMotion) stopMoving()
  if (i < 0 || i >= T.seq.length) return
  const prev = T.pos
  if (i < T.head) T.head = startAt(i, true)
  else if (i >= T.head + sliceStops().length) T.head = Math.max(0, i - 1)
  T.pos = i
  T.live = false
  T.select = null
  T.pick = i
  drawTime(false, inMotion ? prev : -1)
  if (bring) mobileBring()
}
function goChunk(dir) {
  stopMoving()
  T.head =
    dir < 0
      ? startAt(Math.max(0, T.head - 1), true)
      : Math.min(T.seq.length - 1, T.head + sliceStops().length)
  T.pos = dir > 0 ? T.head : T.head + sliceStops().length - 1
  T.live = false
  T.pick = T.pos
  T.select = null
  drawTime(true)
}
function jumpToEnd() {
  stopMoving()
  T.focus = ''
  T.bridge = null
  T.oldView = null
  rebuild()
  T.pos = T.seq.length - 1
  T.head = startAt(T.pos, true)
  T.select = null
  T.live = true
  T.pick = T.pos
  drawTime(true)
}
function stopMoving() {
  if (T.timer !== null) clearInterval(T.timer)
  T.timer = null
  updatePlaybackButton()
}
function updatePlaybackButton() {
  const playing = !!T.timer
  const label = playing ? ui('暂停', 'Pause') : ui('回放', 'Play')
  $('tPlay').innerHTML = ic(playing ? 'pause' : 'play') + '<span>' + label + '</span>'
  $('tPlay').setAttribute(
    'aria-label',
    playing ? ui('暂停回放', 'Pause playback') : ui('播放轨迹', 'Play timeline'),
  )
}
function runTime() {
  if (T.timer) {
    stopMoving()
    return
  }
  if (T.seq.length <= 1) return
  if (T.live || T.pos === T.seq.length - 1) readPoint(T.head === T.seq.length - 1 ? 0 : T.head)
  T.timer = setInterval(() => {
    if (T.pos >= T.seq.length - 1) {
      stopMoving()
      return
    }
    readPoint(T.pos + 1, false, true)
    if (T.pos === T.seq.length - 1) stopMoving()
  }, +$('tSpeed').value)
  updatePlaybackButton()
}
function pageStamp(d) {
  return short(d) + ' ' + wd(d)
}
function goTopic(topic, s) {
  if (T.focus === topic) {
    returnView()
    return
  }
  exploreTime(s.t, { topic, save: true, live: T.live })
}
function drawTime(reset = false, prev = -1) {
  if (page !== 'time' || !T.seq.length) return
  $('bookmark').textContent = pageStamp(archiveEnd)
  const stats = summarize(T.rows)
  const metric = (n, unit) => '<b>' + n.toLocaleString() + '</b> ' + unitLabel(n, unit)
  $('periodStat').innerHTML = [
    metric(T.rows.length, '条记录'),
    metric(count(T.rows, 'topic'), '个话题'),
    metric(stats.turns, '次切换'),
  ].join('<span> · </span>')
  const ss = sliceStops(),
    u = ss[0],
    v = ss.at(-1),
    oneDay = day(u.t) === day(v.end),
    step = summarize(ss)
  $('pickWindow').innerHTML =
    '<b>' +
    (oneDay ? labelDate(u.t) : short(u.t) + ' – ' + short(v.end)) +
    '</b>' +
    (oneDay ? '<span>' + hm(u.t) + ' – ' + hm(v.end) + '</span>' : '') +
    '<i>⌄</i>'
  $('backWindow').disabled = T.head === 0
  $('nextWindow').disabled = T.head + ss.length >= T.seq.length
  const quote = $('quoteLine')
  if (T.focus) quote.textContent = ui('只看 ', 'Only ') + titleFor(T.focus)
  else if (step.drifts) {
    quote.innerHTML = metric(step.turns, '次跨话题') + ' · ' + metric(step.drifts, '次换意图')
  } else {
    const minutes = Math.floor((v.end - u.t) / 60)
    const continuous = oneDay && step.breaks === 0
    const zh = continuous ? (minutes ? minutes + ' 分钟里，' : '1 分钟内，') : '这段时间，'
    const en = continuous ? (minutes ? ' in ' + minutes + ' min' : ' in under a minute') : ' in this segment'
    quote.innerHTML = ui(zh + '<b>' + step.turns + ' 次</b>换话题', metric(step.turns, '次跨话题') + en)
  }
  if (ss.length === 1)
    quote.textContent = quantity(ss[0].rows.length, '条记录') + ' · ' + quantity(1, '个意图')
  if (T.bridge) {
    const diff = T.bridge[1] - T.bridge[0]
    const amount = diff >= DAY ? ui('约 ', 'about ') + quantity(Math.round(diff / DAY), '天') : spanT(diff)
    quote.innerHTML = ui('两次提问相隔 <b>' + amount + '</b>', 'Two prompts <b>' + amount + '</b> apart')
  }
  $('resetRoute').hidden = !T.oldView && !T.focus && !T.bridge
  $('resetRoute').innerHTML = ic('undo') + ui('回到原图', 'Back to map')
  $('tPrev').disabled = T.pos === 0
  $('tNext').disabled = T.pos === T.seq.length - 1
  $('tPlay').disabled = T.seq.length <= 1
  $('timebar').max = T.seq.length - 1
  $('timebar').value = T.pos
  $('timebar').disabled = T.seq.length <= 1
  $('timebar').setAttribute(
    'aria-valuetext',
    stampStop(T.seq[T.pos]) + ' ' + titleFor(T.seq[T.pos].topic) + ' ' + T.seq[T.pos].intent,
  )
  $('progressTime').textContent = T.pos + 1 + ' / ' + T.seq.length
  $('tLive').disabled = T.live && T.pick === T.pos && T.pos === T.seq.length - 1 && !T.focus && !T.oldView
  const fresh = T.pick >= 0 ? T.seq[T.pos] : null
  $('sceneText').textContent = fresh
    ? stampStop(fresh) +
      '　' +
      titleFor(fresh.topic) +
      ' · ' +
      fresh.intent +
      (fresh.extra ? ui('（轮内补充）', '(follow-up)') : '')
    : T.focus
      ? ui('灰色断点略过了其他话题。', 'Gray breaks skip other topics.')
      : ui(
          '每站一个意图，按先后等距排列。灰色断点表示空档。',
          'Each stop is an intent, in order. Gray breaks mark gaps.',
        )
  if (T.bridge && !fresh)
    $('sceneText').textContent = ui(
      '圈出两次相关提问，中间略去的记录已断开。关联仅供回看。',
      'The two related questions are circled. Entries between them are skipped.',
    )
  $('tLocate').innerHTML =
    (T.focus || T.bridge ? ui('结束筛选', 'Clear filter') : ui('选一段回放', 'Pick a replay')) +
    ' ' +
    ic('arrow')
  drawInk(reset, prev)
  drawSeek()
  drawTraces()
  drawMargin()
}
