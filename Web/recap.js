'use strict'

// Fetch the exact turn only while its row is visible. Never reuse an excerpt
// across different cutoffs, or attach a late reply to a recycled row.
let replyTicket = 0
const snippetQueue = new WeakMap()
const snippetObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const record = snippetQueue.get(entry.target)
    if (!entry.isIntersecting || !record || !entry.target.isConnected) continue
    snippetObserver.unobserve(entry.target)
    snippetQueue.delete(entry.target)
    const ticket = ++replyTicket
    entry.target.dataset.reply = String(ticket)
    send('reply', { uid: record.uid, ticket, until: record.until })
  }
})
function requestSnippet(record, holder, until, prefix = '') {
  if (!native || !holder) return
  holder.dataset.prefix = prefix
  snippetQueue.set(holder, { uid: record.uid, until })
  snippetObserver.observe(holder)
}
function requestReply(record, holder, until = clockNow) {
  if (!native || !holder) return
  const note = document.createElement('span')
  note.className = 'oldReply'
  note.dataset.reply = String(++replyTicket)
  note.textContent = ui('正在核对原会话…', 'Checking the original chat…')
  holder.append(note)
  send('reply', { uid: record.uid, ticket: replyTicket, until })
  setTimeout(() => {
    if (note.isConnected && note.dataset.reply)
      note.textContent = ui(
        '暂时无法读取，请打开原会话查看。',
        'Reply unavailable. Open the original chat to check.',
      )
  }, 7000)
}
function showReply(result) {
  if (!Number.isInteger(result.ticket)) return
  const host = document.querySelector('[data-reply="' + result.ticket + '"]')
  if (!host) return
  delete host.dataset.reply
  if (host.parentElement.id === 'quickReply') recapRead.reply(result.status, result.time)
  if (host.classList.contains('entrySummary')) {
    if (result.status === 'answered' && result.text) {
      host.textContent = host.dataset.prefix + ui('原回复 ·', 'Reply ·') + ' ' + result.text
      host.title = host.textContent
    }
    return
  }
  if (host._previous && ['pending', 'stopped', 'missing'].includes(result.status)) {
    host.textContent =
      result.status === 'pending'
        ? ui('当前讨论还在进行。', 'This conversation is still in progress.')
        : result.status === 'stopped'
          ? ui('这一轮中断了。', 'This turn was interrupted.')
          : ui('未匹配到这一轮的回复。', 'No matching reply for this turn.')
    const prior = document.createElement('span')
    host.append(prior)
    requestReply(host._previous, prior, host._cut)
    prior.firstChild.dataset.preceding = 'true'
    return
  }
  if (host.dataset.preceding && result.status !== 'answered') {
    host.remove()
    return
  }
  const next =
    result.status === 'answered'
      ? (host.dataset.preceding
          ? ui('上一轮回复 ·', 'Previous reply ·') + ' '
          : ui('原回复摘录 ·', 'Reply excerpt ·') + ' ') +
        fullStamp(result.time) +
        '　' +
        result.text
      : result.status === 'pending'
        ? ui('这一轮暂未看到最终回复。', 'No final reply yet.')
        : result.status === 'stopped'
          ? ui(
              `这一轮在 ${fullStamp(result.time)} 中断。`,
              `This turn was interrupted at ${fullStamp(result.time)}.`,
            )
          : ui('没有匹配到这次提问的最终回复。', 'No final reply found for this prompt.')
  host.textContent = next
}
function replyDetail(r) {
  show(
    ui('当时说到了哪一步？', 'Where did you leave off?'),
    '<p>' +
      esc(fullStamp(r.t) + '　' + r.topic + ' · ' + r.intent) +
      '</p><div id="replyArea"></div><p class="note">' +
      ui(
        '节选自这轮的最终回复，可能写在本次提问之后。进度和结论以原会话及当前产物为准。',
        'This excerpt is from the final reply, which may have arrived after the prompt. Check the original chat and current work for the latest progress.',
      ) +
      '</p>' +
      link(r.id),
  )
  requestReply(r, $('replyArea'))
}
