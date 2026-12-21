'use strict'

// A receipt belongs to one displayed recap. Never mark a task done, mute a
// question or change its reminder schedule when the user finishes reading.
const recapRead = (() => {
  const button = $('quickRead')
  const label = $('quickReadText')
  const canvas = $('readConfetti')
  let records = null,
    preview = false,
    key = '',
    timer = 0,
    frame = 0

  function stopBurst() {
    cancelAnimationFrame(frame)
    frame = 0
    canvas.hidden = true
    canvas.width = canvas.height = 0
  }
  function reset(isPreview = false) {
    clearTimeout(timer)
    timer = 0
    if (!canvas.hidden) stopBurst()
    preview = isPreview
    records = null
    key = ''
    $('quickFoot').hidden = true
    $('quickPeriod').hidden = true
    $('quickPeriod').onclick = null
    button.classList.remove('checked', 'celebrating')
    button.disabled = false
  }
  function receipts() {
    return Array.isArray(prefs.readRecaps) ? prefs.readRecaps : []
  }
  function show(ids) {
    records = ids
    $('quickFoot').hidden = false
    reply()
  }
  function reply(status = '', time = 0) {
    if (!records || timer) return
    // Include the reply revision so that a new answer can be acknowledged
    // even if its prompt is unchanged. Keep excerpts out of preferences.
    key = JSON.stringify([records, status, time])
    const seen = !preview && receipts().includes(key)
    button.classList.toggle('checked', seen)
    label.textContent = seen ? ui('已阅', 'Read') : ui('已阅', 'Mark as read')
    button.title = seen
      ? ui('已阅，关闭回顾', 'Already read. Close recap')
      : ui('标记为已阅并关闭回顾', 'Mark as read and close recap')
  }
  function confirm() {
    if (!key || timer || !$('quick').open) return
    if (button.classList.contains('checked')) {
      closeInstant()
      return
    }
    if (!preview) {
      prefs.readRecaps = [key, ...receipts()].slice(0, 32)
      savePreferences()
    }
    button.disabled = true
    button.removeAttribute('title')
    button.classList.add('checked', 'celebrating')
    label.textContent = ui('收到！', 'Got it!')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const ticket = quickTicket
    timer = setTimeout(
      () => {
        if (ticket === quickTicket && $('quick').open) closeInstant()
      },
      reduced ? 480 : 1150,
    )
    if (!reduced) burst()
  }

  // One short spray of paper from the pen tip, clipped to the open sheet.
  function burst() {
    canvas.hidden = false
    const box = canvas.getBoundingClientRect()
    const mark = button.querySelector('svg').getBoundingClientRect()
    const x = mark.left - box.left + mark.width * 0.8
    const y = mark.top - box.top + mark.height * 0.28
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.ceil(box.width * scale)
    canvas.height = Math.ceil(box.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return stopBurst()
    ctx.scale(scale, scale)
    const colors = ['#e35c39', '#efb331', '#399f87', '#558cd6', '#ac78ce', '#e26b95']
    const rand = Math.random
    const pieces = Array.from({ length: 54 }, (_, i) => {
      const side = rand() < x / box.width ? -1 : 1
      const reach = Math.min(290, side < 0 ? x - 10 : box.width - x - 10)
      return {
        dx: side * reach * (0.06 + 0.94 * rand()),
        rise: Math.min(y - 8, 230) * (0.28 + 0.72 * rand()),
        delay: 95 + rand() * 60,
        life: 720 + rand() * 235,
        streamer: i % 9 === 0,
        phase: rand() * 6.28,
        spin: (rand() - 0.5) * 24,
        w: 5 + rand() * 6,
        h: 3 + rand() * 3,
        color: colors[i % colors.length],
      }
    })
    const start = performance.now()
    function draw(now) {
      const elapsed = now - start
      ctx.clearRect(0, 0, box.width, box.height)
      for (const p of pieces) {
        const t = (elapsed - p.delay) / p.life
        if (t < 0 || t > 1) continue
        const turn = p.phase + p.spin * t
        const flutter = Math.sin(p.phase + t * 11) * t * 10
        ctx.save()
        ctx.translate(x + p.dx * t * (1.7 - 0.7 * t) + flutter, y - 4 * p.rise * t * (1 - t) + 90 * t ** 3)
        ctx.rotate(turn)
        ctx.scale(1, 0.2 + 0.8 * Math.abs(Math.cos(turn * 1.6)))
        ctx.globalAlpha = Math.min(1, (1 - t) / 0.26)
        if (p.streamer) {
          ctx.strokeStyle = p.color
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.moveTo(-p.w, -p.h)
          ctx.bezierCurveTo(-p.w, p.h * 2, p.w, -p.h * 2, p.w, p.h)
          ctx.stroke()
        } else {
          ctx.fillStyle = p.color
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        }
        ctx.restore()
      }
      if (elapsed < 1115) frame = requestAnimationFrame(draw)
      else stopBurst()
    }
    frame = requestAnimationFrame(draw)
  }
  return { reset, show, reply, confirm }
})()
