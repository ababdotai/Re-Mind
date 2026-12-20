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
function drawMargin() {
  if (T.pick >= 0) {
    showPoint(T.seq[T.pos])
    return
  }
  const key = T.select || defaultPick()
  if (!key || !series(key).length) {
    setSide(
      '<h1>' +
        ui('先告一段落。', 'All caught up.') +
        '</h1><p class="desc">' +
        ui(
          '这段时间没有待回看的问题。原始记录还在，可以随时重新展开。',
          'Nothing is waiting for a follow-up in this period. Your original entries are still available.',
        ) +
        '</p><button id="unhide" class="action">' +
        ui('查看全部意图', 'View all intents') +
        '</button>',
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
    '<div class="tagline">' +
    (prefs.pins.includes(key)
      ? ui('我想跟进', 'Pinned for follow-up')
      : ui('值得再看一眼', 'Worth another look')) +
    nav +
    '</div>'
  const title = st ? esc(st.title).replace('|', '<br><em>') + '</em>' : esc(narrowLabel(r.intent, 27))
  const facts = st
    ? st.body
    : quantity(rs.length, '条记录') +
      ui('，跨 ', ' across ') +
      quantity(new Set(rs.map((o) => day(o.t))).size, '天') +
      ui('。', '. ') +
      (next
        ? ui(
            `后来又提到「${r.topic}」，改问了「${narrowLabel(next.intent, 22)}」。`,
            `You returned to “${r.topic}” with a new question, “${narrowLabel(next.intent, 22)}”.`,
          )
        : ui(
            '在选定的截止时间前，没看到这个问题的新记录。',
            'No later entry for this question before the cutoff.',
          ))
  const follow = st?.to || next
  let line = pointLine(r, st?.question || r.intent)
  if (follow) line += pointLine(follow, st?.lead || follow.intent)
  const sub = st?.evidence
    ? '<button id="resultProof" class="proof">' +
      ui('查看实测依据', 'Review the evidence') +
      ' ' +
      ic('right') +
      '</button>'
    : ''
  const compare =
    follow && follow.t > r.t && !T.bridge
      ? '<button id="compare" class="proof">' +
        ui('并排看两次提问', 'Compare both prompts') +
        ' ' +
        ic('route') +
        '</button>'
      : ''
  const tail =
    '<button class="action" id="resume">' +
    ui('继续这个问题', 'Follow up') +
    ' ' +
    ic('arrow') +
    '</button><div class="under row split"><button class="plain" id="inspect">' +
    ui('前后发生了什么', 'See what happened') +
    '</button><button class="plain" id="manage">' +
    ui('搁置或完成', 'Snooze or finish') +
    '</button></div>'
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
        ui('这条线索的依据', 'Evidence for this suggestion'),
        '<p class="longtext">' +
          esc(st.evidence) +
          '</p><p class="note">' +
          ui(
            '随本地历史收录的人工核对结果。不会自动重读实验文件。',
            'This was checked manually when the history was recorded. Re:Mind does not reread experiment files.',
          ) +
          '</p>',
      )
  $('inspect').onclick = () => goRecord(r, { live: false })
  $('resume').onclick = () => resume(r, st)
  $('manage').onclick = () => manageKey(key)
  bindStamps()
}
function turnButtons(a, b) {
  return (
    '<button aria-label="' +
    ui('上一条线索', 'Previous suggestion') +
    '" id="' +
    a +
    '">' +
    ic('left') +
    '</button><button aria-label="' +
    ui('下一条线索', 'Next suggestion') +
    '" id="' +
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
    ui(
      `接着「${r.topic}」里关于「${r.intent}」的讨论，帮我找回当时的目标、已有结论和待验证的问题。先核对最新进展，再给我一个最小的下一步。`,
      `Let’s return to “${r.intent}” in “${r.topic}”. What was our goal, what did we learn, and what still needs checking? Review the latest progress and suggest one small next step.`,
    )
  draft(
    ui('从这里继续', 'Continue from here'),
    prompt,
    r.id,
    esc(fullStamp(r.t) + ' · ' + r.topic + ' · ' + r.intent),
  )
}
function showPoint(s) {
  const before = T.stops[s.startIndex - 1]
  const prev = before && sameWindow(before, s)
  const last = wholeHistory.findLast((o) => o.t < s.t && o.topic === s.topic && (!T.skipExtras || !o.extra))
  const priorIntent = last && last.intent !== s.intent ? last : null
  const text = before
    ? prev
      ? before.topic === s.topic
        ? ui('话题没变，换了一个问题。', 'Same topic, different question.')
        : ui(
            `从「${titleFor(before.topic)}」转到「${titleFor(s.topic)}」。`,
            `You switched from “${titleFor(before.topic)}” to “${titleFor(s.topic)}”.`,
          )
      : ui(
          `间隔 ${spanT(s.t - before.end)} 后重新出现记录。`,
          `Activity resumed after ${spanT(s.t - before.end)}.`,
        )
    : ui('这是范围内最早的一站。', 'This is the first stop in this period.')
  const trace = before ? pointLine(lastOf(before), before.intent) : ''
  const source = s.rows.some((o) => o.extra) ? '　' + ui('含轮内补充', 'Includes follow-ups') : ''
  const edit = s.edited
    ? ui('已校正', 'Corrected')
    : s.live
      ? ui('本地提取', 'Local label')
      : ui('历史归类', 'Imported label')
  const content =
    '<button class="backbtn" id="goReview">' +
    ic('left') +
    ui(' 返回回顾', ' Back to recap') +
    '</button>' +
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
    quantity(s.rows.length, '条') +
    ' · ' +
    edit +
    '</span><button class="plain" id="editPoint">' +
    ui('改话题或意图', 'Edit topic or intent') +
    '</button></div>' +
    (trace ? '<h3>' + ui('上一站', 'Previous stop') + '</h3><div class="stops">' + trace + '</div>' : '') +
    (priorIntent && before?.topic !== s.topic
      ? '<h3>' +
        ui('上次回到这个话题', 'Last visit to this topic') +
        '</h3><div class="stops">' +
        pointLine(priorIntent, priorIntent.intent) +
        '</div>'
      : '') +
    (native
      ? '<button id="readReply" class="proof">' +
        ui('看看当时的回复', 'Read the reply') +
        ' ' +
        ic('right') +
        '</button>'
      : '') +
    '<button id="focusTopic" class="action">' +
    (T.focus ? ui('放回完整时间线', 'Show full timeline') : ui('只看这个话题', 'Only this topic')) +
    ic('route') +
    '</button><div class="under row split"><button id="manage" class="plain">' +
    ui('跟进或完成', 'Manage follow-up') +
    '</button>' +
    link(s.id, ui('原会话', 'Open chat')) +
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
    ui('这件事怎么处理？', 'What should happen next?'),
    '<p>' +
      esc(task ? displayName(topic) + ' · ' + task.title : topic + ' · ' + intent) +
      '</p><p class="note">' +
      ui(
        '只影响回顾推荐，时间线不会被删除。选择保存在本机。',
        'This only changes your recap suggestions. The timeline stays intact. Your choice is saved on this Mac.',
      ) +
      '</p>' +
      (keys.some(muted)
        ? '<button class="topicline" data-mark="restore">' +
          ui('恢复到回顾', 'Restore to recaps') +
          '</button>'
        : '') +
      '<button class="topicline" data-mark="pin">' +
      (pinned ? ui('取消置顶', 'Unpin') : ui('置顶跟进', 'Pin for follow-up')) +
      '</button><button class="topicline" data-mark="later">' +
      ui('三天后再看', 'Snooze for three days') +
      '</button><button class="topicline" data-mark="closed">' +
      ui('已告一段落，不再推荐', 'Mark done and stop suggesting') +
      '</button>',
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
        notifyLocal(ui('已更新回顾偏好', 'Recap preferences updated'))
      }),
  )
}
function editPoint(s) {
  const vals = [...new Set(wholeHistory.map((r) => r.topic))].sort()
  const one = s.rows.length === 1
  const edited = s.rows.some((o) => prefs.edits[o.uid])
  const oneThread = s.rows.every((o) => o.id === s.id)
  show(
    ui('校正这段记录', 'Edit this entry'),
    '<p class="note">' +
      esc(stampStop(s)) +
      ' · ' +
      quantity(s.rows.length, '条') +
      ui('，本机保存，不改 Codex。', '. Saved on this Mac. Codex is unchanged.') +
      '</p><form id="edits">' +
      '<label>' +
      ui('话题', 'Topic') +
      '<input id="editTopic" maxlength="48" list="topicsDatalist" value="' +
      esc(s.topic) +
      '" required></label><datalist id="topicsDatalist">' +
      vals.map((v) => '<option value="' + esc(v) + '"></option>').join('') +
      '</datalist>' +
      '<label>' +
      ui('意图', 'Intent') +
      '<input id="editIntent" maxlength="120" list="intentsDatalist" required value="' +
      esc(s.intent) +
      '"></label><datalist id="intentsDatalist"></datalist>' +
      '<label>' +
      ui('领域', 'Category') +
      '<select id="editCat">' +
      Object.entries(cats)
        .map(
          ([k, v]) => '<option value="' + k + '" ' + (k === s.cat ? 'selected' : '') + '>' + v + '</option>',
        )
        .join('') +
      '</select></label>' +
      (one
        ? ''
        : '<label>' +
          ui('应用到', 'Apply to') +
          '<select id="editScope"><option value="all">' +
          ui('整段', 'Entire stop') +
          '</option>' +
          s.rows
            .map(
              (o, i) =>
                '<option value="' +
                i +
                '">' +
                stampStop({ ...o, end: o.t }) +
                ui(` · 第 ${i + 1} 条`, ` · Entry ${i + 1}`) +
                '</option>',
            )
            .join('') +
          '</select></label>') +
      (oneThread
        ? '<label class="scopeLabel"><input type="checkbox" id="followThread" ' +
          (prefs.routes[s.id] ? 'checked' : '') +
          '><span>' +
          ui(
            '这条会话的新旧提问都沿用此话题和领域，保留各自的意图和已有校正。',
            'Use this topic and category for past and future prompts in this chat. Keep each prompt’s intent and existing corrections.',
          ) +
          '</span></label>'
        : '') +
      '<div class="row split"><button type="submit" class="action">' +
      ui('保存校正', 'Save changes') +
      '</button>' +
      (edited
        ? '<button type="button" class="plain" id="undoEdits">' +
          ui('恢复原归类', 'Restore original labels') +
          '</button>'
        : '') +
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
      notifyLocal(ui('话题和意图不能为空', 'Enter both a topic and an intent.'))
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
    notifyLocal(reset ? ui('已恢复原归类', 'Original labels restored') : ui('已保存校正', 'Changes saved'))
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
    ui('查找话题与意图', 'Find topics and intents'),
    '<input id="query" type="search" placeholder="' +
      ui('输入话题、问题或日期', 'Topic, question or date') +
      '" aria-label="' +
      ui('搜索话题或意图', 'Search topics or intents') +
      '"><div class="segment" id="indexFilters">' +
      [
        ui('全部', 'All'),
        ui('当前区间', 'This period'),
        ui('同题新问', 'New question'),
        ui('已收起', 'Hidden'),
      ]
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
    $('resultCount').textContent =
      quantity(found.length, '个意图') + ui('　·　按最后一次出现排序', ' · Most recent first')
    $('results').innerHTML =
      found
        .slice(0, limit)
        .map((g, i) => {
          const mark = T.muted.get(g.key)
          const state = muted(g.key)
            ? mark.until
              ? ui('搁置至', 'Snoozed until') + ' ' + short(mark.until)
              : ui('已完成', 'Done')
            : prefs.pins.includes(g.key)
              ? ui('置顶', 'Pinned')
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
            (state ? ui('管理', 'Manage') : ui('跟进', 'Follow up')) +
            '</button></div>'
          )
        })
        .join('') || '<p class="note">' + ui('这里还没有匹配的记录。', 'No matching entries yet.') + '</p>'
    if (found.length > limit) {
      const more = document.createElement('button')
      more.className = 'plain'
      more.id = 'moreResults'
      more.textContent = ui(
        '再显示 ' + quantity(Math.min(60, found.length - limit), '条'),
        'Show ' + Math.min(60, found.length - limit) + ' more',
      )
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
    ui('这些线索怎么选？', 'How are questions chosen?'),
    '<p>' +
      ui(
        '每一行跟踪一个具体意图。实心点代表问过同一个问题，空心点代表后来回到同一个话题，问的却是别的事。颜色变淡表示距离上次提问越来越久。',
        'Each row follows one intent. Filled dots show the same question. Hollow dots show a different question on the same topic. Tracks fade as time passes since you last asked.',
      ) +
      '</p><p>' +
      ui(
        '线索来自置顶、这次核对过的跨会话关联和本地规则。规则偏向隔天回访、反复追问、切换前突然停下或同一话题另有进展的问题，降低安装、发布等一次性动作的优先级。已核对的线索会按天轮换，你置顶的意图优先。',
        'Pins come first. Other suggestions come from reviewed connections between chats and local rules. The rules favor questions you revisited, left behind when switching topics, or set aside while the topic progressed. One-off actions like installing or publishing get less weight. Reviewed suggestions rotate daily.',
      ) +
      '</p><p>' +
      ui(
        '没有继续提问可能是已经解决、换了工具或主动放下。这里不判断是否真的忘了。可以校正标签、标记完成，也可以重新找回来。',
        'A question may have been resolved, moved to another tool or deliberately set aside. Re:Mind cannot tell whether you forgot it. You can correct labels, mark an item done or bring it back.',
      ) +
      '</p><button id="viewHidden" class="action">' +
      ui('管理已收起的问题', 'Manage hidden questions') +
      '</button>',
  )
  $('viewHidden').onclick = () => showIndex('hidden')
}
