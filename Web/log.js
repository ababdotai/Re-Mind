'use strict'

function mapOverview() {
  const top = grouped(subset, (r) => r.topic).sort((a, b) => lastTime(b[1]) - lastTime(a[1]))
  setSide(
    '<div class="tagline">最近回来过的话题</div><h1>从哪件事<br><em>接着想？</em></h1><p class="desc">选择一个分支，看同一话题里的问题如何变化。</p>' +
      topicButtons(top),
  )
  connectTopics(top)
}
function topicButtons(top) {
  return top
    .map(
      ([name, rs], i) =>
        '<button data-branch="' +
        i +
        '" class="topicline"><strong>' +
        dot(rs[0].cat) +
        ' ' +
        esc(displayName(name)) +
        '</strong><small>' +
        rs.length +
        ' 条 ' +
        ic('right') +
        '</small></button>',
    )
    .join('')
}
function connectTopics(top) {
  all('[data-branch]').forEach(
    (b) =>
      (b.onclick = () => {
        const [name, rs] = top[+b.dataset.branch]
        showBranch(name, rs)
      }),
  )
}
function chooseNode(o) {
  primary = o
  hover = null
  redraw()
  const g = rootOf(o)
  if ((o.type === 'group' && g.topics.length > 1) || o.more) {
    setSide(
      '<button id="resetMap" class="backbtn">' +
        ic('left') +
        ' 回到概览</button><h1>' +
        esc(g.title) +
        '</h1><p class="desc">' +
        g.topics.length +
        ' 个话题　·　' +
        g.rs.length +
        ' 条记录</p>' +
        topicButtons(g.topics),
      g.rs[0],
    )
    $('resetMap').onclick = () => {
      primary = null
      redraw()
      mapOverview()
    }
    connectTopics(g.topics)
  } else showBranch(o.topic || o.title, o.rs)
  mobileBring()
}
function showBranch(name, rs) {
  const groups = groupKeys(rs)
  setSide(
    '<button id="resetMap" class="backbtn">' +
      ic('left') +
      ' 回到概览</button><h1>' +
      esc(displayName(name)) +
      '</h1><p class="desc">' +
      fullStamp(rs[0].t) +
      ' – ' +
      fullStamp(rs.at(-1).t) +
      '</p><button id="crossToTime" class="action">沿时间追踪 ' +
      ic('route') +
      '</button><h3>' +
      groups.length +
      ' 个意图</h3>' +
      groups
        .map(
          (g, i) =>
            '<button class="topicline" data-intent="' +
            i +
            '"><strong>' +
            esc(g.last.intent) +
            '</strong><small>' +
            g.rs.length +
            ' 条 ' +
            ic('right') +
            '</small></button>',
        )
        .join(''),
    rs[0],
  )
  $('crossToTime').onclick = () => goRecord(rs[0], { topic: name, live: true })
  $('resetMap').onclick = () => {
    primary = null
    redraw()
    mapOverview()
  }
  all('[data-intent]').forEach(
    (b) => (b.onclick = () => goRecord(groups[+b.dataset.intent].last, { live: true })),
  )
}
const durationLabel = (t) =>
  t >= 3600
    ? Math.floor(t / 3600) + ' 小时 ' + Math.floor((t % 3600) / 60) + ' 分钟'
    : t > 0 && t < 60
      ? '不足 1 分钟'
      : Math.round(t / 60) + ' 分钟'
function distribution(rows) {
  const totals = new Map()
  rows.forEach((r, i) => {
    const d = i + 1 < rows.length ? rows[i + 1].t - r.t : Infinity
    if (!totals.has(r.topic)) totals.set(r.topic, { sec: 0, num: 0, row: r })
    const v = totals.get(r.topic)
    v.num++
    if (d <= gap * 60) v.sec += Math.min(300, d)
  })
  return [...totals.values()].sort((a, b) => b.sec - a.sec || b.num - a.num)
}
let viewedDay = null
function bar(rows, max) {
  return (
    '<i style="height:' +
    (rows.length ? 8 + Math.round((65 * rows.length) / max) : 2) +
    'px">' +
    grouped(rows, (r) => r.cat)
      .map(([c, g]) => '<em style="background:var(--' + c + ');flex:' + g.length + '"></em>')
      .join('') +
    '</i>'
  )
}
function drawLog() {
  const stats = summarize(subset),
    n = count(subset, 'topic'),
    dd = distribution(subset),
    sum = dd.reduce((s, o) => s + o.sec, 0)
  const byDate = new Map(grouped(subset, (r) => day(r.t)))
  const cells = []
  for (let t = start; t < end; t += DAY) cells.push([day(t), byDate.get(day(t)) || []])
  const max = Math.max(...cells.map((c) => c[1].length), 1)
  const offset = (new Date((start + 28800) * 1000).getUTCDay() + 6) % 7
  let title = '哪几天最密集？',
    help = '柱高表示记录数，颜色表示领域。点日期看意图轨迹。'
  let chart = cells
    .map(([d, rows], i) => {
      const hint = d + ' · ' + rows.length + ' 条 · ' + summarize(rows).turns + ' 次切换'
      const note = prefs.notes[d] ? ' written' : ''
      const props = ' data-logday="' + d + '" aria-label="' + hint + '" title="' + hint + '" '
      if (len === 365) {
        const x = 1 + Math.floor((i + offset) / 7),
          y = 2 + ((i + offset) % 7)
        const tone = rows.length ? Math.trunc(16 + 84 * Math.sqrt(rows.length / max)) : 0
        const month = (i === 0 && +d.slice(8) <= 15) || (d.slice(8) === '01' && i < cells.length - 9)
        const monthTag = month
          ? '<span class="monthLabel" style="grid-column:' +
            x +
            ';grid-row:1">' +
            parseInt(d.slice(5, 7)) +
            '月</span>'
          : ''
        return (
          monthTag +
          '<button ' +
          props +
          'class="dateTile ' +
          (dateNum(d) < first ? 'unseen' : '') +
          note +
          '" style="grid-column:' +
          x +
          ';grid-row:' +
          y +
          ';--density:' +
          tone +
          '%"></button>'
        )
      }
      const mark = len === 30 ? (i % 5 === 0 ? short(dateNum(d)) : '') : short(dateNum(d))
      return (
        '<button ' +
        props +
        'class="daily ' +
        (dateNum(d) < first ? 'unseen' : '') +
        note +
        '"><span>' +
        mark +
        '</span>' +
        bar(rows, max) +
        '<b>' +
        (rows.length || '—') +
        '</b></button>'
      )
    })
    .join('')
  if (len === 365) {
    help = '每格一天，周一在上。颜色越深，提问越多。斜线表示记录开始前，朱点表示写过手记。'
    chart =
      '<div class="tileGrid" style="--weeks:' +
      Math.ceil((offset + cells.length) / 7) +
      '">' +
      chart +
      '</div>'
  }
  if (len <= 1) {
    title = '几点最密集？'
    help = '每根柱子代表一小时，点击有记录的时段，回到第一条提问。'
    const hours = Array.from({ length: 24 }, (_, i) =>
      subset.filter((r) => r.t >= start + i * 3600 && r.t < start + (i + 1) * 3600),
    )
    const maxHour = Math.max(1, ...hours.map((r) => r.length))
    chart = hours
      .map(
        (rs, i) =>
          '<button class="daily" title="' +
          pad(i) +
          ':00 · ' +
          rs.length +
          ' 条" aria-label="' +
          i +
          ' 时 · ' +
          rs.length +
          ' 条" ' +
          (rs.length ? 'data-hour="' + i + '"' : 'disabled') +
          '><span>' +
          (i % 3 === 0 ? pad(i) + '时' : '') +
          '</span>' +
          bar(rs, maxHour) +
          '<b>' +
          (rs.length || '') +
          '</b></button>',
      )
      .join('')
  }
  const top = dd
    .map(
      ({ sec, num, row }, i) =>
        '<button class="distItem" data-dist="' +
        i +
        '"><span>' +
        dot(row.cat) +
        ' ' +
        esc(displayName(row.topic)) +
        '</span><i><em style="background:' +
        tint(row) +
        ';width:' +
        (100 * sec) / (dd[0]?.sec || 1) +
        '%"></em></i><small>' +
        num +
        ' 条　' +
        durationLabel(sec) +
        '</small></button>',
    )
    .join('')
  $('observations').innerHTML =
    '<p class="note">' +
    day(start) +
    ' – ' +
    day(end - 1) +
    '　·　' +
    (wholeHistory.length && start < first ? '仅 ' + day(first) + ' 起有记录' : '上海时间') +
    '</p><div class="stats">' +
    [
      [subset.length, '条记录'],
      [n, '个话题'],
      [stats.turns, '次跨话题'],
      [stats.drifts, '次换意图'],
    ]
      .map(([v, n]) => '<div class="stat"><b>' + v + '</b>' + n + '</div>')
      .join('') +
    '</div><div class="loggrid"><section><h2>' +
    title +
    '</h2><div class="daysBar ' +
    (len === 365 ? 'annual' : len === 30 || len <= 1 ? 'tight' : '') +
    '">' +
    chart +
    '</div><p class="note">' +
    help +
    '</p></section><section><h2>时间去了哪里？</h2><div class="distlist">' +
    (top || '没有可估算记录') +
    '</div><p class="note">合计估时 ' +
    durationLabel(sum) +
    '。间隔不超过 ' +
    gap +
    ' 分钟时，最多给前一条记 5 分钟。可能含等待时间，不代表实际工时。</p></section></div>' +
    '<section class="journal"><div class="row split"><h2>逐日手记</h2><div class="row"><button id="prevDay" class="square" aria-label="前一天">' +
    ic('left') +
    '</button><input type="date" id="entryDay" min="' +
    day(start) +
    '" max="' +
    day(end - 1) +
    '" aria-label="手记日期"><button id="nextDay" class="square" aria-label="后一天">' +
    ic('right') +
    '</button></div></div><div id="journalFlow"></div><div id="memo"><div><h3>留给下次的一句话</h3><p id="saveState" class="note"></p></div><textarea id="noteEditor" maxlength="3000" rows="3" placeholder="下次回来，先从哪里继续？"></textarea></div></section>'
  all('[data-logday]').forEach((b) => (b.onclick = () => setDay(b.dataset.logday)))
  all('[data-hour]').forEach(
    (b) =>
      (b.onclick = () =>
        goRecord(
          subset.find((x) => x.t >= start + 3600 * Number(b.dataset.hour)),
          { start: true },
        )),
  )
  all('[data-dist]').forEach(
    (b) =>
      (b.onclick = () => {
        const r = dd[+b.dataset.dist].row
        goRecord(r, { topic: r.topic, live: true })
      }),
  )
  $('entryDay').onchange = (e) => {
    if (e.target.value) setDay(e.target.value)
  }
  $('prevDay').onclick = () => setDay(day(dateNum(viewedDay) - DAY))
  $('nextDay').onclick = () => setDay(day(dateNum(viewedDay) + DAY))
  $('noteEditor').oninput = (e) => {
    if (e.target.value) prefs.notes[viewedDay] = e.target.value
    else delete prefs.notes[viewedDay]
    savePreferences()
    publishNote()
    all('[data-logday]')
      .filter((c) => c.dataset.logday === viewedDay)
      .forEach((c) => c.classList.toggle('written', !!prefs.notes[viewedDay]))
    $('saveState').textContent = viewedDay + ' · 自动保存在本机'
  }
  setDay(
    viewedDay && dateNum(viewedDay) >= start && dateNum(viewedDay) < end
      ? viewedDay
      : [...byDate.keys()].at(-1) || day(end - 1),
  )
}
function setDay(s) {
  if (!s || !Number.isFinite(dateNum(s)) || dateNum(s) < start || dateNum(s) >= end) {
    $('entryDay').value = viewedDay
    return
  }
  viewedDay = s
  $('entryDay').value = s
  $('prevDay').disabled = dateNum(s) <= start
  $('nextDay').disabled = dateNum(s) + DAY >= end
  all('[data-logday]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.logday === s)))
  const rows = subset.filter((r) => day(r.t) === s),
    stops = foldRows(rows)
  $('journalFlow').innerHTML =
    '<p class="note">' +
    labelDate(dateNum(s)) +
    '　' +
    rows.length +
    ' 条记录 · ' +
    stops.length +
    ' 站 · ' +
    summarize(rows).turns +
    ' 次切换</p>' +
    (stops
      .map((r, i) => {
        const p = stops[i - 1]
        const sep = i ? (sameWindow(p, r) ? ' → ' : '　/　') : ''
        return (
          sep +
          '<button class="inkstep" data-jump="' +
          i +
          '" title="' +
          esc(r.intent) +
          '">' +
          dot(r.cat) +
          ' ' +
          hm(r.t) +
          '　' +
          esc(titleFor(r.topic)) +
          ' · ' +
          esc(miniIntent(r, 11)) +
          '</button>'
        )
      })
      .join('') || '<p>没有可见记录。</p>')
  all('[data-jump]').forEach((b) => (b.onclick = () => goRecord(stops[+b.dataset.jump])))
  $('noteEditor').value = prefs.notes[s] || ''
  $('saveState').textContent = s + ' · 自动保存在本机'
}
