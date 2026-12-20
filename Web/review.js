'use strict'

// Visible events are factual. Ranked candidates and editorial connections are separate.
function series(key, until = nowAt()) {
  return wholeHistory.filter((o) => keyFor(o) === key && o.t <= until && (!T.skipExtras || !o.extra))
}
function getStory(key, until = nowAt()) {
  return stories.find(
    (s) =>
      s.key === key &&
      (!T.skipExtras || (!s.from.extra && !s.to.extra)) &&
      s.follow <= until &&
      s.anchor <= until &&
      s.to &&
      s.from &&
      !s.from.edited &&
      !s.to.edited &&
      s.anchor === series(key, until).at(-1)?.t,
  )
}
function muted(key) {
  const m = T.muted.get(key)
  return !!m && (!m.until || m.until > clockNow)
}
function rankKeys(rows, cut) {
  const topics = new Map(),
    seen = new Map()
  for (const [name, rr] of grouped(rows, (r) => r.topic)) topics.set(name, rr.at(-1).t)
  rows.forEach((x, i) => seen.set(keyFor(x), i))
  return groupKeys(rows)
    .map((g) => {
      const age = (cut - g.last.t) / DAY
      const nDays = new Set(g.rs.map((x) => day(x.t))).size
      const different = topics.get(g.last.topic) > g.last.t
      const after = rows[seen.get(g.key) + 1]
      const interrupted = after && after.t - g.last.t <= gap * 60 && after.topic !== g.last.topic
      const score =
        Math.min(nDays, 4) +
        Math.min(g.rs.length, 6) * 0.3 +
        (different ? 1.9 : 0) +
        (interrupted ? 1 : 0) +
        (age >= 1 && age <= 18 ? 2.2 : age > 45 ? -2 : 0) +
        (/能否|是否|为什么|[？?]|如何|理解|探索|研究|对比|评估|区别|讨论|设计/.test(g.last.intent)
          ? 1.8
          : 0) -
        (/发布|打包|安装|提交|修复|额度|登录|部署|维护|整理文件/.test(g.last.intent) ? 5 : 0)
      return { ...g, score, age }
    })
    .sort((a, b) => b.score - a.score || b.last.t - a.last.t)
}
// Keep a given day's prompt stable across launches. Edited, snoozed and
// finished items have already been removed before the rotation.
function dailyOrder(items, cut) {
  if (items.length < 2 || !stories.length) return items
  const origin = Math.max(...stories.filter((s) => s.follow <= cut).map((s) => s.follow))
  if (!Number.isFinite(origin)) return items
  const pivot = Math.max(0, Math.round((tick(cut) - tick(origin)) / DAY) - 1) % items.length
  return [...items.slice(pivot), ...items.slice(0, pivot)]
}
function bestRecent(ranked, cut) {
  // The quick recap and the 7-day map should choose the same new question.
  // An old record recovered from a snapshot gap is not newly asked.
  const window = ranked.filter(
    (g) => g.last.t >= tick(cut) - 6 * DAY && g.last.live && g.age >= 0.5 && g.score >= 5.3 && !muted(g.key),
  )
  return window[0]
}
function traceList() {
  const cut = nowAt(),
    all = visibleRows()
  const ranked = rankKeys(all, cut),
    chosen = [],
    taken = new Set()
  function insert(k, force = false) {
    if (!k || muted(k) || chosen.includes(k)) return
    let t
    try {
      t = JSON.parse(k)[0]
    } catch {
      return
    }
    if (!force && taken.has(t)) return
    if (chosen.length >= 6 && !force) return
    const rs = series(k, cut)
    if (!rs.length || rs.at(-1).t < today - 364 * DAY) return
    chosen.push(k)
    taken.add(t)
  }

  if (T.focus) for (const g of ranked.filter((v) => v.last.topic === T.focus).slice(0, 4)) insert(g.key, true)
  for (const p of prefs.pins || []) insert(p, true)
  const matches = stories.filter(
    (v) => v.anchor <= cut && v.anchor >= cut - 30 * DAY && getStory(v.key, cut) && v.follow >= start,
  )
  if (len >= 30) matches.sort((a, b) => a.anchor - b.anchor)
  if (len >= 7) {
    // Reserve space for new, uncurated questions as a personal history grows.
    const recent = bestRecent(ranked, cut)
    if (recent) insert(recent.key)
    for (const v of dailyOrder(
      matches.filter((v) => !muted(v.key)),
      cut,
    ))
      insert(v.key)
  }
  for (const g of ranked) insert(g.key)
  for (const g of ranked) {
    if (chosen.length >= 5) break
    insert(g.key, true)
  }
  if (T.select && !chosen.includes(T.select) && !muted(T.select)) insert(T.select, true)
  if (T.select && chosen.indexOf(T.select) > 3)
    chosen.splice(3, 0, chosen.splice(chosen.indexOf(T.select), 1)[0])
  return chosen
}
function defaultPick() {
  return traceList()[0] || null
}
function selectTrace(k) {
  const r = series(k).at(-1)
  if (!r) return
  const st = getStory(k)
  const again = wholeHistory.find(
    (x) =>
      x.t > r.t && x.t <= nowAt() && x.topic === r.topic && keyFor(x) !== k && (!T.skipExtras || !x.extra),
  )
  const later = st?.to || again
  const bridge = later && later.t > r.t && (!T.skipExtras || !later.extra) ? [r.t, later.t] : null
  exploreTime(r.t, { save: true, pin: k, live: true, bridge })
  if (innerWidth <= 880) mobileBring()
}
function setSide(content, r) {
  $('side').style.setProperty('--focus', r ? tint(r) : 'var(--deep)')
  $('brief').innerHTML = '<div class="ideaBody">' + content + '</div>'
  $('side').scrollTop = 0
}
function goRecord(r, opts = {}) {
  $('modal').close()
  if (page !== 'time' || !T.seq.length) {
    if (r.t < start || r.t >= end) mapRange = rangeContaining(r.t)
    changePage('time')
  }
  exploreTime(r.t, { save: true, uid: r.uid, ...opts })
  if (innerWidth <= 880) window.scrollTo({ top: 0, behavior: 'instant' })
}
function homeReview() {
  if (T.oldView) {
    returnView()
    if (T.pick >= 0) {
      T.live = true
      T.pick = -1
      T.select = null
      T.select = defaultPick()
      drawTime()
    }
    return
  }
  initTime()
}
const backReview = '<button class="backbtn" id="goReview">' + ic('left') + ' 返回回顾</button>'
function drawMargin() {
  if (T.pick >= 0) {
    showPoint(T.seq[T.pos])
    return
  }
  const key = T.select || defaultPick()
  if (!key || !series(key).length) {
    setSide(
      '<h1>先告一段落。</h1><p class="desc">这段时间没有待回看的问题。原始记录还在，可以随时重新展开。</p><button id="unhide" class="action">查看全部意图</button>',
    )
    $('unhide').onclick = () => showIndex('hidden')
    return
  }
  const rs = series(key),
    r = rs.at(-1),
    st = getStory(key),
    n = traceList().slice(0, 4)
  const next = wholeHistory.find(
    (o) =>
      o.t > r.t &&
      o.t <= nowAt() &&
      o.topic === r.topic &&
      o.intent !== r.intent &&
      (!T.skipExtras || !o.extra),
  )
  const num = n.indexOf(key)
  const nav =
    num >= 0 && n.length > 1
      ? '<div class="turns"><span class="mono">' +
        pad(num + 1) +
        ' / ' +
        pad(n.length) +
        '</span>' +
        turnButtons('prevStory', 'nextStory') +
        '</div>'
      : ''
  const tag =
    '<div class="tagline">' + (prefs.pins.includes(key) ? '我想跟进' : '值得再看一眼') + nav + '</div>'
  const title = st ? esc(st.title).replace('|', '<br><em>') + '</em>' : esc(narrowLabel(r.intent, 27))
  const facts = st
    ? st.body
    : rs.length +
      ' 条相关记录，跨 ' +
      count(
        rs.map((o) => ({ d: day(o.t) })),
        'd',
      ) +
      ' 天。' +
      (next
        ? '后来又提到「' + r.topic + '」，改问了「' + narrowLabel(next.intent, 22) + '」。'
        : '在选定的截止时间前，没看到这个问题的新记录。')
  const follow = st?.to || next
  let line = pointLine(r, st?.question || r.intent)
  if (follow) line += pointLine(follow, st?.lead || follow.intent)
  const sub = st?.evidence
    ? '<button id="resultProof" class="proof">查看实测依据 ' + ic('right') + '</button>'
    : ''
  const compare =
    follow && follow.t > r.t && !T.bridge
      ? '<button id="compare" class="proof">并排看两次提问 ' + ic('route') + '</button>'
      : ''
  const tail =
    '<button class="action" id="resume">继续这个问题 ' +
    ic('arrow') +
    '</button><div class="under row split"><button class="plain" id="inspect">前后发生了什么</button><button class="plain" id="manage">搁置或完成</button></div>'
  setSide(
    tag +
      '<h1>' +
      title +
      '</h1><p class="desc">' +
      esc(facts) +
      '</p><div class="stops">' +
      line +
      '</div><div class="proofs">' +
      compare +
      sub +
      '</div>' +
      tail,
    r,
  )
  if ($('prevStory')) {
    const slide = (d) => {
      stopMoving()
      const target = n[(num + n.length + d) % n.length]
      if (T.bridge) selectTrace(target)
      else {
        T.select = target
        drawTime()
      }
    }
    $('prevStory').onclick = () => slide(-1)
    $('nextStory').onclick = () => slide(1)
  }
  if ($('compare')) $('compare').onclick = () => selectTrace(key)
  if ($('resultProof'))
    $('resultProof').onclick = () =>
      show(
        '这条线索的依据',
        '<p class="longtext">' +
          esc(st.evidence) +
          '</p><p class="note">随本地历史收录的人工核对结果。不会自动重读实验文件。</p>',
      )
  $('inspect').onclick = () => goRecord(r, { live: false })
  $('resume').onclick = () => resume(r, st)
  $('manage').onclick = () => manageKey(key)
  bindStamps()
}
function turnButtons(a, b) {
  return (
    '<button aria-label="上一条线索" id="' +
    a +
    '">' +
    ic('left') +
    '</button><button aria-label="下一条线索" id="' +
    b +
    '">' +
    ic('right') +
    '</button>'
  )
}
function pointLine(r, text) {
  return (
    '<div class="stop"><button class="stamp" data-stamp="' +
    esc(r.uid) +
    '">' +
    fullStamp(r.t) +
    '　' +
    esc(narrowLabel(titleFor(r.topic), 10)) +
    ic('right') +
    '</button><div>' +
    esc(text) +
    '</div></div>'
  )
}
function bindStamps() {
  all('[data-stamp]').forEach(
    (b) =>
      (b.onclick = () => {
        const r = wholeHistory.find((o) => o.uid === b.dataset.stamp)
        if (r) goRecord(r)
      }),
  )
}
function resume(r, st) {
  const prompt =
    st?.nudge ||
    '接着「' +
      r.topic +
      '」里关于「' +
      r.intent +
      '」的讨论，帮我找回当时的目标、已有结论和待验证的问题。先核对最新进展，再给我一个最小的下一步。'
  draft('从这里继续', prompt, r.id, esc(fullStamp(r.t) + ' · ' + r.topic + ' · ' + r.intent))
}
function showPoint(s) {
  const before = T.stops[s.startIndex - 1]
  const prev = before && sameWindow(before, s)
  const last = wholeHistory.findLast((o) => o.t < s.t && o.topic === s.topic && (!T.skipExtras || !o.extra))
  const priorIntent = last && last.intent !== s.intent ? last : null
  const text = before
    ? prev
      ? before.topic === s.topic
        ? '话题没变，换了一个问题。'
        : '从「' + titleFor(before.topic) + '」转到「' + titleFor(s.topic) + '」。'
      : '间隔 ' + spanT(s.t - before.end) + ' 后重新出现记录。'
    : '这是范围内最早的一站。'
  const trace = before ? pointLine(lastOf(before), before.intent) : ''
  const source = s.rows.some((o) => o.extra) ? '　含轮内补充' : ''
  const edit = s.edited ? '已校正' : s.live ? '本地提取' : '历史归类'
  const content =
    backReview +
    '<div class="tagline pointTag">' +
    esc(stampStop(s)) +
    source +
    '</div><h1 class="intentTitle">' +
    esc(displayName(s.topic)) +
    '</h1><p class="intentName">' +
    esc(s.intent) +
    '</p><p class="desc">' +
    esc(text) +
    '</p>' +
    '<div class="row split selector"><span>' +
    s.rows.length +
    ' 条 · ' +
    edit +
    '</span><button class="plain" id="editPoint">改话题或意图</button></div>' +
    (trace ? '<h3>上一站</h3><div class="stops">' + trace + '</div>' : '') +
    (priorIntent && before?.topic !== s.topic
      ? '<h3>上次回到这个话题</h3><div class="stops">' + pointLine(priorIntent, priorIntent.intent) + '</div>'
      : '') +
    (native ? '<button id="readReply" class="proof">看看当时的回复 ' + ic('right') + '</button>' : '') +
    '<button id="focusTopic" class="action">' +
    (T.focus ? '放回完整时间线' : '只看这个话题') +
    ic('route') +
    '</button><div class="under row split"><button id="manage" class="plain">跟进或完成</button>' +
    link(s.id, '原会话') +
    '</div>'
  setSide(content, s)
  $('goReview').onclick = homeReview
  if ($('readReply')) $('readReply').onclick = () => replyDetail(lastOf(s))
  $('focusTopic').onclick = () => {
    exploreTime(s.t, { topic: T.focus ? '' : s.topic, save: true, live: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  $('editPoint').onclick = () => editPoint(s)
  $('manage').onclick = () => manageKey(keyFor(s))
  bindStamps()
}
function manageKey(key, task) {
  const [topic, intent] = JSON.parse(key)
  const keys = task ? [...new Set(task.rows.map(keyFor))] : [key]
  const pinned = keys.some((k) => prefs.pins.includes(k))
  show(
    '这件事怎么处理？',
    '<p>' +
      esc(task ? displayName(topic) + ' · ' + task.title : topic + ' · ' + intent) +
      '</p><p class="note">只影响回顾推荐，时间线不会被删除。选择保存在本机。</p>' +
      (keys.some(muted) ? '<button class="topicline" data-mark="restore">恢复到回顾</button>' : '') +
      '<button class="topicline" data-mark="pin">' +
      (pinned ? '取消置顶' : '置顶跟进') +
      '</button><button class="topicline" data-mark="later">三天后再看</button><button class="topicline" data-mark="closed">已告一段落，不再推荐</button>',
  )
  all('[data-mark]').forEach(
    (b) =>
      (b.onclick = () => {
        const how = b.dataset.mark
        prefs.pins = prefs.pins.filter((k) => !keys.includes(k))
        keys.forEach((k) => T.muted.delete(k))
        if (how === 'pin' && !pinned) prefs.pins.unshift(key)
        if (how === 'later' || how === 'closed')
          keys.forEach((k) => T.muted.set(k, { until: how === 'later' ? clockNow + 3 * DAY : 0 }))
        prefs.muted = [...T.muted]
        savePreferences()
        publishNote()
        $('modal').close()
        if (page === 'time' && T.seq.length) {
          if (T.bridge) leadIn()
          T.pick = -1
          T.select = null
          T.live = true
          T.select = defaultPick()
          drawTime()
        }
        if (page === 'recap') {
          D.index = 0
          drawDigest()
        }
        notifyLocal('已更新回顾偏好')
      }),
  )
}
function editPoint(s) {
  const vals = [...new Set(wholeHistory.map((r) => r.topic))].sort()
  const one = s.rows.length === 1
  const edited = s.rows.some((o) => prefs.edits[o.uid])
  const oneThread = s.rows.every((o) => o.id === s.id)
  show(
    '校正这段记录',
    '<p class="note">' +
      esc(stampStop(s)) +
      ' · ' +
      s.rows.length +
      ' 条，本机保存，不改 Codex。</p><form id="edits">' +
      '<label>话题<input id="editTopic" maxlength="48" list="topicsDatalist" value="' +
      esc(s.topic) +
      '" required></label><datalist id="topicsDatalist">' +
      vals.map((v) => '<option value="' + esc(v) + '"></option>').join('') +
      '</datalist>' +
      '<label>意图<input id="editIntent" maxlength="120" list="intentsDatalist" required value="' +
      esc(s.intent) +
      '"></label><datalist id="intentsDatalist"></datalist>' +
      '<label>领域<select id="editCat">' +
      Object.entries(cats)
        .map(
          ([k, v]) => '<option value="' + k + '" ' + (k === s.cat ? 'selected' : '') + '>' + v + '</option>',
        )
        .join('') +
      '</select></label>' +
      (one
        ? ''
        : '<label>应用到<select id="editScope"><option value="all">整段</option>' +
          s.rows
            .map(
              (o, i) =>
                '<option value="' +
                i +
                '">' +
                stampStop({ ...o, end: o.t }) +
                ' · 第 ' +
                (i + 1) +
                ' 条</option>',
            )
            .join('') +
          '</select></label>') +
      (oneThread
        ? '<label class="scopeLabel"><input type="checkbox" id="followThread" ' +
          (prefs.routes[s.id] ? 'checked' : '') +
          '><span>这条会话的新旧提问都沿用此话题和领域，保留各自的意图和已有校正。</span></label>'
        : '') +
      '<div class="row split"><button type="submit" class="action">保存校正</button>' +
      (edited ? '<button type="button" class="plain" id="undoEdits">恢复原归类</button>' : '') +
      '</div></form>',
  )
  function offerIntents() {
    const known = wholeHistory.filter((r) => r.topic === $('editTopic').value.trim()).reverse()
    $('intentsDatalist').innerHTML = [...new Set(known.map((r) => r.intent))]
      .slice(0, 100)
      .map((v) => '<option value="' + esc(v) + '"></option>')
      .join('')
    if (known.length && known[0].topic !== s.topic) $('editCat').value = known[0].cat
  }
  $('editTopic').oninput = offerIntents
  offerIntents()
  function apply(reset) {
    const a = $('editTopic').value.trim(),
      b = $('editIntent').value.trim(),
      c = $('editCat').value
    if (!reset && (!a || !b)) {
      notifyLocal('话题和意图不能为空')
      return
    }
    const selected = $('editScope')?.value || 'all'
    const affected = selected === 'all' ? s.rows : [s.rows[+selected]]
    if (!reset && oneThread) {
      if ($('followThread').checked) prefs.routes[s.id] = { topic: a, cat: c }
      else delete prefs.routes[s.id]
    }
    for (const r of affected) {
      if (
        reset ||
        (oneThread &&
          b === r.intent &&
          !prefs.edits[r.uid] &&
          ($('followThread').checked || (s.edited && a === s.topic && c === s.cat)))
      )
        delete prefs.edits[r.uid]
      else prefs.edits[r.uid] = { topic: a, intent: b, cat: c }
    }
    $('modal').close()
    applyRecords()
    setBounds()
    const prior = keyFor(s),
      after = wholeHistory.find((x) => x.uid === affected[0].uid)
    if (after && !wholeHistory.some((o) => keyFor(o) === prior)) {
      const updated = keyFor(after)
      prefs.pins = [...new Set(prefs.pins.map((k) => (k === prior ? updated : k)))]
      if (T.muted.has(prior)) {
        T.muted.set(updated, T.muted.get(prior))
        T.muted.delete(prior)
        prefs.muted = [...T.muted]
      }
    }
    savePreferences()
    publishNote()
    exploreTime(affected[0].t, { live: true, uid: affected[0].uid })
    T.oldView = null
    drawTime()
    notifyLocal(reset ? '已恢复原归类' : '已保存校正')
  }
  $('edits').onsubmit = (e) => {
    e.preventDefault()
    apply(false)
  }
  if ($('undoEdits')) $('undoEdits').onclick = () => apply(true)
}
function showIndex(scope = 'all') {
  const records = wholeHistory.filter((r) => !T.skipExtras || !r.extra)
  const groups = groupKeys(records),
    windowGroups = groupKeys(records.filter((o) => o.t >= start && o.t < end))
  let limit = 60
  show(
    '查找话题与意图',
    '<input id="query" type="search" placeholder="输入话题、问题或日期" aria-label="搜索话题或意图"><div class="segment" id="indexFilters">' +
      ['全部', '当前区间', '同题新问', '已收起']
        .map((x, i) => '<button data-sc="' + ['all', 'span', 'changed', 'hidden'][i] + '">' + x + '</button>')
        .join('') +
      '</div><p id="resultCount" class="note"></p><div id="results"></div>',
  )
  const last = new Map(grouped(records, (r) => r.topic).map(([topic, rs]) => [topic, lastTime(rs)]))
  function search() {
    const q = $('query').value.trim().toLowerCase()
    const found = (scope === 'span' ? windowGroups : groups)
      .filter((g) =>
        scope === 'hidden'
          ? muted(g.key)
          : scope === 'changed'
            ? last.get(g.last.topic) > g.last.t && !muted(g.key)
            : true,
      )
      .filter(
        (g) =>
          !q ||
          [
            g.key,
            displayName(g.last.topic),
            g.last.short || '',
            stories.find((st) => st.key === g.key)?.short || '',
          ]
            .join(' ')
            .toLowerCase()
            .includes(q) ||
          g.rs.some((x) => day(x.t).includes(q) || fullStamp(x.t).includes(q)),
      )
    all('[data-sc]').forEach((b) => b.setAttribute('aria-pressed', String(scope === b.dataset.sc)))
    $('resultCount').textContent = found.length + ' 个意图　·　按最后一次出现排序'
    $('results').innerHTML =
      found
        .slice(0, limit)
        .map((g, i) => {
          const mark = T.muted.get(g.key)
          const state = muted(g.key)
            ? mark.until
              ? '搁置至 ' + short(mark.until)
              : '已完成'
            : prefs.pins.includes(g.key)
              ? '置顶'
              : ''
          return (
            '<div class="resultline"><button data-result="' +
            i +
            '"><small>' +
            dot(g.last.cat) +
            ' ' +
            esc(displayName(g.last.topic)) +
            '　' +
            fullStamp(g.last.t) +
            '　' +
            state +
            '</small><b>' +
            esc(g.last.intent) +
            '</b></button><button class="plain" data-more="' +
            i +
            '">' +
            (state ? '管理' : '跟进') +
            '</button></div>'
          )
        })
        .join('') || '<p class="note">这里还没有匹配的记录。</p>'
    if (found.length > limit) {
      const more = document.createElement('button')
      more.className = 'plain'
      more.id = 'moreResults'
      more.textContent = '再显示 ' + Math.min(60, found.length - limit) + ' 条'
      more.onclick = () => {
        limit += 60
        search()
      }
      $('results').append(more)
    }
    all('[data-result]').forEach(
      (b) =>
        (b.onclick = () => {
          const g = found[+b.dataset.result]
          const r =
            g.rs.findLast(
              (o) =>
                (scope !== 'span' || (o.t >= start && o.t < end)) &&
                (!q || day(o.t).includes(q) || fullStamp(o.t).includes(q)),
            ) ||
            g.rs.findLast((o) => scope !== 'span' || (o.t >= start && o.t < end)) ||
            g.last
          goRecord(r, { live: true })
        }),
    )
    all('[data-more]').forEach((b) => (b.onclick = () => manageKey(found[+b.dataset.more].key)))
  }
  all('[data-sc]').forEach(
    (b) =>
      (b.onclick = () => {
        scope = b.dataset.sc
        limit = 60
        search()
      }),
  )
  $('query').oninput = () => {
    limit = 60
    search()
  }
  search()
  $('query').focus()
}
function explainTrace() {
  show(
    '这些线索怎么选？',
    '<p>每一行跟踪一个具体意图。实心点代表问过同一个问题，空心点代表后来回到同一个话题，问的却是别的事。颜色变淡表示距离上次提问越来越久。</p><p>线索来自置顶、这次核对过的跨会话关联和本地规则。规则偏向隔天回访、反复追问、切换前突然停下或同一话题另有进展的问题，降低安装、发布等一次性动作的优先级。已核对的线索会按天轮换，你置顶的意图优先。</p><p>没有继续提问可能是已经解决、换了工具或主动放下。这里不判断是否真的忘了。可以校正标签、标记完成，也可以重新找回来。</p><button id="viewHidden" class="action">管理已收起的问题</button>',
  )
  $('viewHidden').onclick = () => showIndex('hidden')
}
