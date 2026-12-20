'use strict'
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function drawInk(reset = false, prev = -1) {
  const ss = sliceStops(),
    box = $('routeScroll')
  const tags = [...new Set(ss.map((s) => s.topic))]
  const total = ss.length,
    H = box.clientHeight
  if (!H) return
  const minimum = innerWidth <= 700 ? 84 : innerWidth <= 880 ? 68 : 54
  const W = Math.max(box.clientWidth, minimum * total + 12),
    unit = W / total
  const margin = Math.min(78, Math.max(57, H * (tags.length === 4 ? 0.178 : 0.219)), H * 0.31)
  const loc = (s) =>
    tags.length === 1 ? H * 0.51 : margin + (tags.indexOf(s.topic) * (H - 2 * margin)) / (tags.length - 1)
  const px = (i) => (i + 0.5) * unit
  const axis = $('routeAxis')
  axis.classList.toggle('packed', tags.length > 1 && (H - 2 * margin) / (tags.length - 1) < 53)
  axis.innerHTML = tags
    .map((tag, i) => {
      const s = ss.find((o) => o.topic === tag)
      return (
        '<button data-lane="' +
        i +
        '" aria-label="' +
        esc(ui('沿着' + displayName(tag) + '查看意图', 'Follow intents in ' + displayName(tag))) +
        '" style="--t:' +
        tint(s) +
        ';top:' +
        loc(s) +
        'px">' +
        doodle(s.cat) +
        '<b>' +
        esc(narrowLabel(titleFor(tag), 7.3)) +
        '</b></button>'
      )
    })
    .join('')
  all('[data-lane]').forEach(
    (b, i) =>
      (b.onclick = () =>
        goTopic(
          tags[i],
          ss.find((s) => s.topic === tags[i]),
        )),
  )
  let svg = '<defs>',
    back = '',
    above = '',
    but = '',
    marker = '',
    animation = null
  for (const [i, tag] of tags.entries()) {
    const s = ss.find((r) => r.topic === tag),
      y = loc(s)
    back +=
      '<path d="M0 ' +
      y +
      ' H' +
      W +
      '" stroke="' +
      tint(s) +
      '" opacity=".24" stroke-width="1" stroke-dasharray="3 5" fill="none"/>'
  }
  for (let i = 1; i < total; i++) {
    const a = ss[i - 1],
      b = ss[i],
      x = px(i - 1),
      y = loc(a),
      next = loc(b),
      xx = px(i)
    const future = !T.live && T.head + i > T.pos,
      on = T.pick === T.head + i
    const off = b.startIndex - a.startIndex - 1
    if (!sameWindow(a, b)) {
      const mid = x + unit / 2
      const yGap =
        unit < 79 && Math.max(y, next) > H * 0.65 ? (Math.min(y, next) < H * 0.31 ? H * 0.5 : 22) : H - 4
      const note = off > 0 ? ui('略 ' + off + ' 站', '+' + quantity(off, '站')) : stepUnits(b.t - a.end)
      back +=
        '<path d="M' +
        mid +
        ' 12V' +
        (H - 29) +
        '" stroke="var(--sub)" opacity=".34" stroke-width="1.2" stroke-dasharray="2 5"/><text x="' +
        mid +
        '" y="' +
        yGap +
        '" text-anchor="middle" stroke="var(--bg)" stroke-width="4" paint-order="stroke" fill="var(--sub)" font-size="11">' +
        note +
        '</text>'
      continue
    }
    const id = 'hop' + i,
      dir = (Math.atan2((next - y) * 1.5, unit * 0.81) * 180) / Math.PI
    const bow = y === next ? (i % 2 === 0 ? 7 : -7) : 0
    svg +=
      '<linearGradient id="' +
      id +
      '" gradientUnits="userSpaceOnUse" x1="' +
      x +
      '" y1="' +
      y +
      '" x2="' +
      xx +
      '" y2="' +
      next +
      '"><stop stop-color="' +
      tint(a) +
      '"/><stop offset="1" stop-color="' +
      tint(b) +
      '"/></linearGradient>'
    const line =
      'M' +
      x +
      ' ' +
      y +
      ' C' +
      (x + unit * 0.47) +
      ' ' +
      (y + bow) +
      ',' +
      (xx - unit * 0.47) +
      ' ' +
      (next + bow) +
      ',' +
      xx +
      ' ' +
      next
    const arrow =
      '<path transform="translate(' +
      (x + unit / 2) +
      ' ' +
      ((y + next) * 0.5 + bow * 0.75) +
      ') rotate(' +
      dir +
      ')" d="M-4 -5L3 0L-4 5" fill="none" stroke="url(#' +
      id +
      ')" stroke-width="2.9" stroke-linejoin="round" stroke-linecap="round"/>'
    back +=
      '<g opacity="' +
      (future ? 0.2 : 1) +
      '"><path d="' +
      line +
      '" stroke="url(#' +
      id +
      ')" stroke-width="' +
      (on ? 12 : 9) +
      '" opacity=".12" fill="none" transform="translate(-.7 .8)"/><path d="' +
      line +
      '" id="transit' +
      i +
      '" stroke="url(#' +
      id +
      ')" stroke-width="' +
      (on ? 3.7 : 2.7) +
      '" stroke-linecap="round" fill="none"/>' +
      arrow +
      '</g>'
    if (on && prev === T.pos - 1 && prev >= 0 && !reducedMotion()) {
      animation = { i, tint: tint(b) }
    }
  }
  for (let i = 0; i < total; i++) {
    const s = ss[i],
      x = px(i),
      y = loc(s),
      j = tags.indexOf(s.topic)
    const above =
      tags.length === 1
        ? i % 2 === 0
        : j === 0
          ? true
          : j === tags.length - 1
            ? false
            : (ss[i + 1] ? loc(ss[i + 1]) - y : 0) + (ss[i - 1] ? loc(ss[i - 1]) - y : 0) >= 0
    const isLate = !T.live && T.head + i > T.pos
    const isCircled =
      T.pick === T.head + i ||
      T.select === keyFor(s) ||
      (T.bridge && T.bridge.some((t) => s.t <= t && t <= s.end))
    const extra = s.extra ? '⁺' : ''
    const lbl = miniIntent(
      s,
      unit < 64 ? 3.6 : unit < 73 ? 4.5 : unit < 80 ? 5 : unit < 90 ? 5.8 : unit < 100 ? 6.4 : 7.5,
    )
    const flipDay = i === 0 || day(s.t) !== day(ss[i - 1].end)
    const sameMinute =
      (ss[i - 1] && fullStamp(ss[i - 1].t) === fullStamp(s.t)) ||
      (ss[i + 1] && fullStamp(ss[i + 1].t) === fullStamp(s.t))
    const markedTime = T.bridge?.find((t) => s.t <= t && t <= s.end) || s.t
    const time = hm(markedTime) + (sameMinute ? iso(markedTime).slice(16, 19) : '') + extra
    const stamp =
      day(ss[0].t) !== day(ss.at(-1).end) && (flipDay || T.focus)
        ? short(s.t) + (unit < 79 ? '<br>' : ' ') + time
        : time
    const label =
      stampStop(s) +
      ' · ' +
      displayName(s.topic) +
      ' · ' +
      s.intent +
      ' · ' +
      quantity(s.rows.length, '条') +
      (extra ? ui('，轮内补充', ', follow-up') : '')
    const ring =
      '<svg viewBox="0 0 40 38" fill="none" aria-hidden="true"><path d="M26 4C11 1 3 9 3 18C2 33 16 36 26 34C42 30 40 5 19 4" stroke="var(--t)" stroke-width="1.9" stroke-linecap="round"/></svg>'
    but +=
      '<button data-stop="' +
      (T.head + i) +
      '" class="waypoint ' +
      (above ? 'north' : 'south') +
      (isCircled ? ' circled' : '') +
      (isLate ? ' coming' : '') +
      '" aria-pressed="' +
      (T.pick === T.head + i) +
      '" title="' +
      esc(label) +
      '" aria-label="' +
      esc(label) +
      '" style="--t:' +
      tint(s) +
      ';left:' +
      x +
      'px;top:' +
      y +
      'px;--wid:' +
      unit +
      'px"><i class="station">' +
      ring +
      '</i><span class="word"><small>' +
      stamp +
      '</small><b>' +
      esc(lbl) +
      '</b></span></button>'
  }
  const plot = $('routeSheet')
  plot.classList.toggle('packed', unit < 74)
  plot.style.width = W + 'px'
  plot.innerHTML =
    '<svg id="journey" aria-hidden="true" width="' +
    W +
    '" height="' +
    H +
    '" viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '">' +
    svg +
    '</defs>' +
    back +
    (animation
      ? '<circle id="traveller" r="6.5" stroke="var(--paper)" stroke-width="2" fill="' +
        animation.tint +
        '"/>'
      : '') +
    '</svg>' +
    but
  all('#routeSheet [data-stop]').forEach((b) => (b.onclick = () => readPoint(+b.dataset.stop)))
  if (animation) {
    const circle = $('traveller'),
      p = $('transit' + animation.i),
      l = p.getTotalLength()
    const t = performance.now(),
      ms = Math.min(600, Number($('tSpeed').value) * 0.68)
    const step = () => {
      if (!circle.isConnected) return
      const u = Math.min(1, (performance.now() - t) / ms),
        p1 = p.getPointAtLength(l * u * u * (3 - 2 * u))
      circle.setAttribute('cx', p1.x)
      circle.setAttribute('cy', p1.y)
      if (u < 1) requestAnimationFrame(step)
      else circle.remove()
    }
    step()
  }
  if (T.pick >= T.head && T.pick < T.head + ss.length) {
    const x = px(T.pick - T.head)
    if (reset || x < box.scrollLeft + unit / 2 || x > box.scrollLeft + box.clientWidth - unit / 2)
      box.scrollLeft = x - box.clientWidth * 0.45
  } else if (reset) box.scrollLeft = 0
}
function drawSeek() {
  const q = T.seq.length,
    k = Math.min(200, q),
    pos = T.pos / Math.max(q - 1, 1)
  const bits = Array.from({ length: k }, (_, i) => {
    const j = Math.round((i * (q - 1)) / Math.max(1, k - 1)),
      s = T.seq[j]
    return (
      '<i style="height:' +
      Math.min(25, 6 + Math.sqrt(s.rows.length) * 4) +
      'px;background:' +
      tint(s) +
      ';opacity:' +
      (j <= T.pos ? 1 : 0.22) +
      '"></i>'
    )
  })
  const l = (100 * T.head) / Math.max(1, q),
    pct = (100 * sliceStops().length) / Math.max(1, q)
  $('miniroute').innerHTML = bits.join('') + '<b style="left:' + l + '%;width:' + pct + '%"></b>'
}
function calendar() {
  const asof = nowAt()
  let from = Math.max(first, start),
    until = archiveEnd,
    step = DAY
  if (len <= 1) {
    from = Math.floor(T.rows[0].t / 3600) * 3600
    until = Math.ceil(archiveEnd / 3600) * 3600
    step = 3600
  }
  if (len === 365) step = 7 * DAY
  const cols = []
  const loops = Math.floor((archiveEnd - from) / step) + 1
  const n = Math.max(1, Math.min(loops, 53))
  for (let i = 0; i < n; i++) {
    const t = from + step * i,
      z = Math.min(from + step * (i + 1), until + 1),
      r = T.rows.filter((o) => o.t >= t && o.t < z && (!T.focus || o.topic === T.focus))
    const daylabel = len <= 1 ? hm(t) : short(t)
    let label =
      len >= 2 && len <= 7
        ? wd(t)
        : len <= 1
          ? daylabel.slice(0, 2) + ui(' 时', ':00')
          : len === 30
            ? i % 5 === 0
              ? short(t)
              : ''
            : i === 0 || iso(t).slice(5, 7) !== iso(t - step).slice(5, 7)
              ? monthName(+iso(t).slice(5, 7))
              : ''
    cols.push({
      t,
      z,
      r,
      daylabel,
      label,
      active: sliceStops().some((s) => s.rows.some((o) => o.t >= t && o.t < z)),
    })
  }
  const max = Math.max(...cols.map((c) => c.r.length), 1)
  $('caldays').innerHTML = cols
    .map((c, i) => {
      const name =
        c.daylabel +
        (len === 365 ? ui(' 至 ', ' to ') + short(c.z - 1) : len <= 1 ? ui(' 时段', '') : '') +
        ' · ' +
        quantity(c.r.length, '条记录')
      return (
        '<button data-cal="' +
        i +
        '" title="' +
        name +
        '" aria-label="' +
        name +
        '" class="' +
        (c.active ? 'active' : '') +
        (c.t > asof ? ' coming' : '') +
        '" ' +
        (!c.r.length ? 'disabled' : '') +
        '><i style="height:' +
        Math.round(2 + 12 * Math.sqrt(c.r.length / max)) +
        'px"></i><span>' +
        c.label +
        '</span></button>'
      )
    })
    .join('')
  all('[data-cal]').forEach(
    (b, i) =>
      (b.onclick = () => {
        const col = cols[i]
        if (!col.r.length) return
        exploreTime(col.r[0].t, { topic: T.focus, start: true, save: true, live: true })
      }),
  )
  $('calname').textContent =
    len <= 1
      ? labelDate(start)
      : len === 365
        ? ui(short(from) + ' 起', 'From ' + short(from))
        : short(from) + ' – ' + short(archiveEnd)
  const map = (t) => Math.min(99.2, Math.max(0.8, ((t - from) * 100) / (n * step)))
  return { map, cols, from, endX: map(asof), asof }
}
function groupKeys(arr) {
  return grouped(arr, keyFor)
    .map(([key, rs]) => ({ key, rs, first: rs[0], last: rs.at(-1) }))
    .sort((a, b) => b.last.t - a.last.t)
}
function tailFor(key, cx) {
  const seq = wholeHistory.filter((o) => o.t <= cx.asof && keyFor(o) === key && (!T.skipExtras || !o.extra))
  if (!seq.length) return ''
  const last = seq.at(-1),
    tone = tint(last),
    when = last.t
  const prior = when < cx.from
  const story = getStory(key, cx.asof)
  const label = story?.short || miniIntent(last, 8.8)
  const events = wholeHistory.filter(
    (o) => o.topic === last.topic && o.t <= cx.asof && o.t >= cx.from && (!T.skipExtras || !o.extra),
  )
  const solid = events.filter((o) => keyFor(o) === key)
  const other = events.filter((o) => keyFor(o) !== key && o.t > when)
  const x = cx.map(when),
    endX = cx.endX
  const age = spanT(cx.asof - when)
  const span = (n, cl, txt, point) =>
    '<i aria-hidden="true" ' +
    (point
      ? 'data-moment="' + esc(point.uid) + '" title="' + esc(fullStamp(point.t) + ' · ' + point.intent) + '"'
      : '') +
    ' class="' +
    cl +
    '" style="left:' +
    n +
    '%">' +
    (txt || '') +
    '</i>'
  const spaced = (ev, hard = true) => {
    let xs = []
    for (const a of ev.slice().reverse()) {
      let v = cx.map(a.t)
      if (!hard && Math.abs(x - v) < 1.45) v = Math.min(99.5, x + 1.65)
      if (xs.every((x) => Math.abs(v - x.pos) > 1.25)) xs.push({ pos: v, row: a })
    }
    return xs.map((x) => span(x.pos, hard ? 'tracehit' : 'tracereturn', '', x.row)).join('')
  }
  const startX = seq.length > 1 ? cx.map(seq[0].t) : x
  const trail = '<i class="traceink" style="left:' + x + '%;width:' + Math.max(0, endX - x) + '%"></i>'
  const join =
    startX < x ? '<i class="tracejoin" style="left:' + startX + '%;width:' + (x - startX) + '%"></i>' : ''
  const pre = prior ? span(x, 'beforestart', '‹ ' + short(when)) : ''
  const endcap = T.live ? '' : span(endX, 'nowrule')
  const dashes = cx.cols
    .map((c, i) => '<i class="gridmark" style="left:' + (i * 100) / cx.cols.length + '%"></i>')
    .join('')
  const note =
    last.topic +
    ' · ' +
    last.intent +
    ui('，上次 ', ', last seen ') +
    fullStamp(when) +
    ui('，距此 ', ', elapsed ') +
    age +
    (other.length
      ? ui(
          '，之后同话题另有 ' + other.length + ' 条',
          ', later on this topic: ' + quantity(other.length, '条'),
        )
      : '')
  return (
    '<button class="traceRow ' +
    (T.select === key ? 'pinned' : '') +
    '" data-trace="' +
    esc(key) +
    '" title="' +
    esc(note) +
    '" aria-label="' +
    esc(note) +
    '" style="--t:' +
    tone +
    '"><span class="traceName">' +
    esc(label) +
    '</span><span class="threadTrack">' +
    dashes +
    join +
    trail +
    spaced(other, false) +
    spaced(solid) +
    pre +
    endcap +
    '</span><strong>' +
    age +
    ic('right') +
    '</strong></button>'
  )
}
function drawTraces() {
  const cx = calendar()
  const keys = traceList()
  const marked = keys.slice(0, 4)
  if (T.select && !marked.includes(T.select) && keys.includes(T.select))
    marked[marked.length >= 4 ? 3 : marked.length] = T.select
  $('fadeRows').innerHTML =
    marked.map((x) => tailFor(x, cx)).join('') ||
    '<div class="noTraces">' +
      ui('此时还没有可以回看的意图。', 'No earlier questions to show yet.') +
      '</div>'
  all('[data-trace]').forEach(
    (b) =>
      (b.onclick = (e) => {
        const uid = e.target.closest('[data-moment]')?.dataset.moment
        const r = uid && wholeHistory.find((x) => x.uid === uid)
        if (r) goRecord(r, { live: false })
        else selectTrace(b.dataset.trace)
      }),
  )
  $('calcaption').innerHTML =
    '<span>' +
    (!T.live
      ? ui('回看至', 'Replay through') + ' ' + fullStamp(cx.asof)
      : ui('截至', 'As of') + ' ' + fullStamp(archiveEnd)) +
    '　' +
    ui('色带越淡，越久没再提。', 'Fainter tracks mean longer gaps.') +
    '</span><button id="adjustTraces">' +
    (T.muted.size
      ? ui('已收起 ' + T.muted.size + ' 条', T.muted.size + ' hidden')
      : ui('怎么选的？', 'How are these chosen?')) +
    '</button>'
  $('adjustTraces').onclick = T.muted.size ? () => showIndex('hidden') : explainTrace
}
