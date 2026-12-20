'use strict'
let ovalH = 0
function updateFigures() {
  $('figures').textContent =
    quantity(subset.length, '条记录') + ' · ' + quantity(count(subset, 'topic'), '个话题')
}
let zoom = 1,
  panX = 0,
  panY = 0,
  w = 0,
  h = 0,
  center,
  rad,
  nodes = [],
  groupsMap = [],
  primary = null,
  hover = null
const compact = () => w < 562
function makeNodes() {
  nodes = []
  groupsMap = []
  const small = compact(),
    byCategory = Object.fromEntries(grouped(subset, (v) => v.cat))
  let sides = [
    ['r', 'w', 'a'],
    ['i', 'p', 'e'],
  ]
  if (byCategory.l)
    sides = [
      ['r', 'w', 'a'],
      ['i', 'p', 'e', 'l'],
    ]
  if (Object.keys(byCategory).length < 5) {
    const keys = Object.keys(byCategory)
    sides = [keys.filter((x, i) => i % 2 === 0), keys.filter((x, i) => i % 2 === 1)]
  }
  const node = (o) => {
    o.idx = nodes.length
    nodes.push(o)
    return o
  }
  center = { x: w / 2, y: h * 0.49 }
  rad = small ? Math.min(100, w * 0.194) : Math.min(w * 0.116, 146)
  ovalH = Math.min(rad * 0.56, h * 0.152)
  frame.classList.toggle('compact', small)
  frame.classList.toggle('low', h < 480)
  frame.classList.toggle('narrow', w < 795)
  frame.classList.toggle('tiny', w < 352)
  frame.classList.toggle('short', h < 386)
  for (let a = 0; a < 2; a++) {
    const sign = a ? 1 : -1,
      cs = sides[a].filter((k) => byCategory[k])
    cs.forEach((c, index) => {
      const rs = byCategory[c],
        cp = grouped(rs, (v) => v.topic).sort((a, b) => b[1].length - a[1].length)
      const multi = cp.length > 1
      const fractions =
        cs.length === 4
          ? [0.156, 0.386, 0.623, 0.862]
          : cs.length === 3
            ? [0.19, 0.505, 0.819]
            : cs.length === 1
              ? [0.5]
              : [0.28, 0.705]
      const f = fractions[index]
      let fraction = small
        ? 0.325 + (0.5 - Math.abs(f - 0.5)) * 0.052
        : 0.18 + (0.5 - Math.abs(f - 0.5)) * 0.068
      const x = center.x + sign * w * fraction,
        y = h * f
      const main = node({
        type: 'group',
        cat: c,
        title: multi ? cats[c] : cp[0][0],
        topics: cp,
        rs,
        x,
        y,
        sign,
        children: [],
        index,
        side: cs.length,
      })
      main.hw = small ? Math.min(43, w * 0.119) : Math.min(63, w * 0.061)
      groupsMap.push(main)
      if (small) return
      let leaves = cp.map(([title, rs]) => ({ title, rs, topic: title }))
      if (!multi) {
        const name = cp[0][0]
        const bracket = (v) => v.intent
        leaves = grouped(rs, bracket).map(([title, arr]) => ({ title, rs: arr, topic: name }))
      }
      const limit = cs.length === 4 ? (h < 475 ? 2 : 3) : h > 475 ? 4 : h > 354 ? 3 : 2
      if (leaves.length > limit) {
        const rest = leaves.splice(limit - 1)
        leaves.push({
          title: ui(
            '另 ' + rest.length + (multi ? ' 个话题' : ' 个意图'),
            '+' + quantity(rest.length, multi ? '个话题' : '个意图'),
          ),
          more: true,
          rs: rest.flatMap((o) => o.rs),
        })
      }
      const rowH = Math.min(
        66,
        ((cs.length === 4 ? 0.226 : 0.31) * h - 40) / Math.max(1, leaves.length - 1),
        h * 0.112,
      )
      leaves.forEach((opt, k) => {
        let pos = k - (leaves.length - 1) * 0.5,
          yy = y + pos * rowH
        let side = Math.max(0, Math.min(1, Math.abs(pos)))
        let xx = w * (0.5 + sign * (0.333 + 0.015 * Math.cos(index * 3 + k * 1.2) - side * 0.009))
        if (w < 820) {
          let minX = w < 635 ? (opt.title.length > 10 ? 107 : 98) : 118
          xx = sign < 0 ? Math.max(minX, xx) : Math.min(w - minX, xx)
        }
        let leaf = node({ ...opt, type: 'leaf', cat: c, parent: main, sign, x: xx, y: yy })
        main.children.push(leaf)
      })
    })
  }
}
function drawMap() {
  const canvas = $('threads'),
    scale = Math.min(3, Math.max(2, devicePixelRatio)),
    ctx = canvas.getContext('2d')
  const rand = rnd(714)
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const C = center,
    R = rad
  function branch(p, q, major, g, active) {
    const color = getcol(g.cat),
      sign = g.sign,
      dx = q.x - p.x,
      dy = q.y - p.y
    const a = { x: p.x + dx * (major ? 0.48 : 0.5), y: p.y + dy * (major ? 0.16 : 0.025) }
    const b = { x: p.x + dx * (major ? 0.46 : 0.5), y: q.y - dy * 0.025 }
    const intensity = active ? 0.97 : primary ? 0.34 : 0.84
    const size = major ? (compact() ? 2.7 : 3.7) : 1.48
    ctx.strokeStyle = alpha(color, intensity)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.bezierCurveTo(a.x, a.y, b.x, b.y, q.x, q.y)
    ctx.lineWidth = size
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(p.x, p.y + 1)
    ctx.bezierCurveTo(
      a.x + rand() * 6 - 3,
      a.y + rand() * 9 - 4,
      b.x + rand() * 6 - 3,
      b.y - 3,
      q.x,
      q.y + rand() * 1.5,
    )
    ctx.lineWidth = major ? 1.14 : 0.8
    ctx.strokeStyle = alpha(color, intensity * 0.83)
    ctx.stroke()
  }
  for (const g of groupsMap) {
    const sign = g.sign,
      active = activeNode(g),
      dir = (g.y - C.y) / (h * 0.34)
    const p = {
      x: C.x + sign * R * (0.94 - Math.abs(dir) * 0.27),
      y: C.y + Math.max(-1, Math.min(dir, 1)) * ovalH * 0.64,
    }
    const near = { x: g.x - sign * g.hw, y: g.y },
      far = { x: g.x + sign * g.hw, y: g.y }
    branch(p, near, true, g, active)
    ctx.beginPath()
    ctx.moveTo(near.x - sign * 1, near.y)
    ctx.quadraticCurveTo(g.x, g.y + 3 * sign, far.x, far.y)
    ctx.lineWidth = compact() ? 2 : 2.55
    ctx.strokeStyle = alpha(getcol(g.cat), active ? 0.97 : primary ? 0.43 : 0.85)
    ctx.stroke()
    g.children.forEach((leaf) => branch(far, leaf, false, g, activeNode(leaf)))
  }
}
function rootOf(o) {
  return o.parent || o
}

function activeNode(o) {
  if (hover) return rootOf(hover) === rootOf(o)
  if (primary) return o === primary || rootOf(o) === primary || o === rootOf(primary)
  return o.rs.some((v) => v.topic === subset.at(-1)?.topic)
}
function markNodes() {
  all('#dots [data-node]').forEach((el) => {
    const o = nodes[+el.dataset.node]
    el.classList.toggle('picked', !!activeNode(o) && (o.type === 'group' || o === primary))
    el.classList.toggle('fade', !activeNode(o) && !!(primary || hover))
    el.setAttribute('aria-pressed', String(o === primary))
  })
}
function redraw() {
  if (page !== 'map' || !w) return
  drawMap()
  markNodes()
}
function place() {
  w = $('viewport').clientWidth
  h = $('viewport').clientHeight
  if (!w || !h) return
  const prev = primary
  makeNodes()
  if (prev)
    primary =
      nodes.find(
        (v) =>
          (v.title === prev.title || (v.more && prev.more)) && v.type === prev.type && prev.cat === v.cat,
      ) || groupsMap.find((v) => v.cat === prev.cat)
  const C = center
  $('sparkline').setAttribute('viewBox', '0 0 ' + w + ' ' + h)
  const label = len <= 1 ? dateText(start) : dateText(Math.max(start, first)) + ' – ' + dateText(end - 1)
  const caption = {
    today: ui('今天', 'Today'),
    yesterday: ui('昨天', 'Yesterday'),
    week: ui('本周', 'This week'),
    previous: ui('上周', 'Last week'),
    seven: ui('这几天', 'Past 7 days'),
    month: ui('最近', 'Past month'),
    year: ui('这年', 'Past year'),
  }[mapRange]
  const size = Math.min(31, rad * 0.221)
  const coron =
    '<svg viewBox="0 0 240 132" preserveAspectRatio="none" aria-hidden="true" fill="var(--bg)" stroke="var(--ink)" stroke-linecap="round"><path d="M163 9C112 -3 25 11 9 51C-11 98 45 126 114 126C187 125 237 100 234 61C231 25 184 4 128 6" stroke-width="2.1"/><path d="M188 15C137 -5 37 9 13 46C-8 79 19 119 88 123M161 121C201 113 239 87 231 52" fill="none" stroke-width="1.15"/></svg>'
  $('dots').innerHTML =
    '<button class="core" aria-label="' +
    ui('回到话题概览', 'Back to topic overview') +
    '" style="width:' +
    rad * 2 +
    'px;height:' +
    ovalH * 2 +
    'px;left:' +
    C.x +
    'px;top:' +
    C.y +
    'px;font-size:' +
    size +
    'px">' +
    coron +
    '<strong>' +
    ui(caption + '在想什么？', caption) +
    '</strong><small>' +
    label +
    '</small></button>' +
    nodes
      .map((o, i) => {
        const group = o.type === 'group'
        const s = group ? 'part' : 'tip ' + (o.sign < 0 ? 'left' : 'right') + (o.more ? ' more' : '')
        const desc =
          quantity(o.rs.length, '条') +
          (!compact() && o.topics?.length > 1 && w > 755 ? ' · ' + quantity(o.topics.length, '个话题') : '')
        let label = group
          ? doodle(o.cat) +
            '<strong>' +
            esc(english ? titleFor(o.title) : narrowLabel(titleFor(o.title), 5.1)) +
            '</strong><small>' +
            desc +
            '</small>'
          : '<i class="ball" aria-hidden="true"></i><b>' + esc(narrowLabel(titleFor(o.title), 6.9)) + '</b>'
        return (
          '<button class="' +
          s +
          '" data-node="' +
          i +
          '" aria-label="' +
          esc(displayName(o.title)) +
          ui('，', ', ') +
          quantity(o.rs.length, '条') +
          ui('，查看详情', ', view details') +
          '" style="--t:var(--' +
          o.cat +
          ');left:' +
          o.x +
          'px;top:' +
          o.y +
          'px">' +
          label +
          '</button>'
        )
      })
      .join('')
  $('dots').querySelector('.core').onclick = () => {
    primary = hover = null
    redraw()
    mapOverview()
  }
  all('[data-node]').forEach((b, i) => {
    const o = nodes[i]
    b.onclick = () => chooseNode(o)
    b.onpointerenter = (e) => {
      if (e.pointerType === 'mouse' && page === 'map' && !primary) {
        hover = o
        markVisual()
      }
    }
    b.onpointerleave = () => {
      if (hover === o) {
        hover = null
        markVisual()
      }
    }
  })
  redraw()
}
function markVisual() {
  all('#dots [data-node]').forEach((el) => {
    const o = nodes[+el.dataset.node]
    el.classList.toggle('fade', !!hover && !activeNode(o))
  })
}
function applyView() {
  const xlim = w * zoom * 0.46,
    ylim = h * zoom * 0.46
  panX = Math.max(-xlim, Math.min(xlim, panX))
  panY = Math.max(-ylim, Math.min(ylim, panY))
  frame.style.touchAction = innerWidth <= 880 && zoom <= 1 ? 'pan-y' : 'none'
  $('world').style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')'
  $('zoom').textContent = Math.round(zoom * 100) + '%'
  $('minus').disabled = zoom <= 0.65
  $('plus').disabled = zoom >= 2.4
}
function zoomTo(next, ox = 0, oy = 0) {
  next = Math.min(2.4, Math.max(0.65, next))
  panX = ox - ((ox - panX) * next) / zoom
  panY = oy - ((oy - panY) * next) / zoom
  zoom = next
  applyView()
}
function resetView() {
  zoom = 1
  panX = panY = 0
  applyView()
}
$('plus').onclick = () => zoomTo(zoom + 0.2)
$('minus').onclick = () => zoomTo(zoom - 0.2)
$('zoom').onclick = $('fit').onclick = resetView
const frame = $('viewport')
frame.addEventListener(
  'wheel',
  (ev) => {
    if (!ev.metaKey && !ev.ctrlKey) return
    ev.preventDefault()
    let b = frame.getBoundingClientRect()
    zoomTo(zoom * Math.exp(-ev.deltaY * 0.004), ev.clientX - b.x - w / 2, ev.clientY - b.y - h / 2)
  },
  { passive: false },
)
let pointers = new Map(),
  dragging = false
const pinch = () => {
  const [p, q] = [...pointers.values()]
  return Math.hypot(q.x - p.x, q.y - p.y)
}
frame.onpointerdown = (e) => {
  if (e.button !== 0 || e.target.closest('button')) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  frame.setPointerCapture(e.pointerId)
  dragging = false
}
frame.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return
  const p = pointers.get(e.pointerId),
    d = pointers.size === 2 ? pinch() : 0
  let x = e.clientX - p.x,
    y = e.clientY - p.y
  if (!dragging && Math.abs(x) + Math.abs(y) < 3) return
  if (innerWidth <= 880 && e.pointerType === 'touch' && zoom <= 1 && pointers.size === 1) y = 0
  dragging = true
  p.x = e.clientX
  p.y = e.clientY
  if (d) {
    zoomTo((zoom * pinch()) / d)
    return
  }
  panX += x
  panY += y
  applyView()
}
frame.onpointercancel = frame.onlostpointercapture = frame.onpointerup = (e) => pointers.delete(e.pointerId)
frame.onkeydown = (e) => {
  let d = { ArrowUp: [0, 40], ArrowDown: [0, -40], ArrowLeft: [40, 0], ArrowRight: [-40] }[e.key]
  if (d) {
    e.preventDefault()
    panX += d[0]
    panY += d[1]
    applyView()
  } else if (e.key === '+' || e.key === '=') zoomTo(zoom + 0.2)
  else if (e.key === '-') zoomTo(zoom - 0.2)
  else if (e.key === '0') resetView()
}
