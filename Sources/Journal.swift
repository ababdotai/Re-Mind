import Foundation
import SQLite3

struct Event: Codable {
  var t: Int
  var id: String
  var topic: String
  var intent: String
  var cat: String
  var extra = false
  var short = ""
  var uid: String?
  var live: Bool?
  var source: String? = nil
  var turn: String? = nil
  var excerpt: String? = nil
  // Completion is evidence of a final turn, not of a successful outcome.
  var completedAt: Int? = nil
  var recordID: String { uid ?? id + "-" + String(t) }
}

// Reviewed labels are separate from user preferences. An annotation can match
// exact timestamps, but cannot create an extra event or mark a task complete.
struct RecapTask: Codable {
  let topic: String
  let stamps: [Int]
  let uids: [String]
  let availableAt: Int?
  let title: String
  let outcome: String?
}
struct RecapCatalog: Codable {
  let names: [String: String]
  let tasks: [RecapTask]
}

struct Reflection: Codable {
  let anchor, follow: Int
  let short, question, title, body, lead, nudge: String
  var evidence: String?
}

struct TopicRule: Codable {
  let keywords: [String]
  let topic, cat: String
}

struct Import: Codable {
  var vocabulary: [TopicRule]? = nil
  let through: Int
  let entries: [Event]
  let stories: [Reflection]
  static let empty = Import(through: 0, entries: [], stories: [])
}

struct Snapshot: Codable {
  let now: Int
  var entries: [Event]
  let stories: [Reflection]
  var warning: [String: String]?
  var unmatched: Int? = nil
  var catalog: RecapCatalog? = nil
}

enum LocalError: Error {
  case unavailable, changed, busy
  // The same read may still be on screen when the interface language changes.
  static func warning(_ error: Error, _ zh: String, _ en: String) -> [String: String] {
    let detail: (String, String)
    switch error as? LocalError {
    case .unavailable:
      detail = ("未找到本机 Codex 历史库，请检查数据来源。", "No local Codex history found. Check your sources.")
    case .changed:
      detail = ("Codex 的本地索引格式发生了变化。", "The format of the local Codex index has changed.")
    case .busy: detail = ("本地索引正在更新，请稍后刷新。", "The local index is busy. Refresh in a moment.")
    case nil: detail = ("未能读取本地记录。", "Could not read local entries.")
    }
    return ["zh": detail.0 + zh, "en": detail.1 + " " + en]
  }
}

final class ReadOnlyDB {
  let db: OpaquePointer

  init(_ path: URL) throws {
    var raw: OpaquePointer?
    let result = sqlite3_open_v2(path.path, &raw, SQLITE_OPEN_READONLY | SQLITE_OPEN_NOMUTEX, nil)
    guard result == SQLITE_OK, let database = raw else {
      if let raw { sqlite3_close(raw) }
      throw LocalError.unavailable
    }
    db = database
    sqlite3_busy_timeout(db, 700)
    sqlite3_exec(db, "PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;", nil, nil, nil)
  }
  deinit { sqlite3_close(db) }

  func query(_ sql: String, arguments: [String] = [], body: ([String]) -> Void) throws {
    var stmt: OpaquePointer?
    let code = sqlite3_prepare_v2(db, sql, -1, &stmt, nil)
    guard code == SQLITE_OK, let stmt else {
      throw code == SQLITE_BUSY ? LocalError.busy : LocalError.changed
    }
    defer { sqlite3_finalize(stmt) }
    for (i, value) in arguments.enumerated() {
      let destructor = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
      sqlite3_bind_text(stmt, Int32(i + 1), value, -1, destructor)
    }
    let n = sqlite3_column_count(stmt)
    while true {
      let result = sqlite3_step(stmt)
      if result == SQLITE_DONE { return }
      guard result == SQLITE_ROW else { throw LocalError.busy }
      body(
        (0..<n).map { k in
          guard let v = sqlite3_column_text(stmt, k) else { return "" }
          return String(cString: v)
        })
    }
  }
}

enum Labels {
  private static let sensitive = try! NSRegularExpression(
    pattern:
      #"(?i)(?:[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}|(?:sk-|gh[pousr]_|xox[baprs]-)[a-z0-9_.-]{6,}|(?:api[-_ ]?key|token|password|secret|cookie|authorization|密码|密钥|验证码)\s*[=:：]\s*\S+|bearer\s+\S+|[a-z0-9_.+-]+@[a-z0-9_-]+\.[a-z.]+|(?:https?|file):\/\/[^\s]+|\/(?:Users|private|Volumes|home)\/[^\s]+|[0-9a-zA-Z_-]{35,}|[\d]{9,})"#
  )
  static func safe(_ text: String) -> String {
    let clean = sensitive.stringByReplacingMatches(
      in: text, range: NSRange(text.startIndex..., in: text), withTemplate: "…")
    return clean.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
      .trimmingCharacters(in: .whitespacesAndNewlines)
  }
  static func question(_ raw: String) -> String? {
    var q = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    let background = [
      "<heartbeat", "<automation", "<command-name", "<local-command-stdout", "<realtime_delegation",
      "<subagent_notification", "Automation:", "Automated task", "## Scheduled",
    ]
    guard !background.contains(where: q.hasPrefix) else { return nil }
    if q.hasPrefix("[Orca"), let br = q.range(of: "\n>>>", options: .backwards) {
      q = String(q[br.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
    }
    if q.hasPrefix("<send_user_message_question_reply>") {
      guard let l = q.firstIndex(of: "["), let r = q.lastIndex(of: "]"), l <= r,
        let answers = try? JSONSerialization.jsonObject(with: Data(q[l...r].utf8))
          as? [[String: Any]]
      else { return nil }
      q = answers.compactMap { $0["answer"] as? String }.joined(separator: "，")
    }
    if let boundary = q.range(of: "## My request:", options: .backwards) {
      q = String(q[boundary.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
    }
    let skip = [
      "<send_user_message_question_reply", "<environment_context", "<turn_aborted", "<system",
      "<permissions",
      "# AGENTS.md", "[Orca", "Look around: find", "<automation", "Automation:", "Automated task",
      "## Scheduled", "<subagent_notification", "<collaboration_mode", "<user_instructions>",
      "<app_context",
    ]
    guard !q.isEmpty, !skip.contains(where: q.hasPrefix) else { return nil }
    for marker in ["<image ", "<file ", "\n```", "\n<attachment"] {
      if let location = q.range(of: marker) { q = String(q[..<location.lowerBound]) }
    }
    q = q.replacingOccurrences(of: "&#x20;", with: " ")
    let clean = safe(q)
    guard !clean.isEmpty, clean != "…" else { return nil }
    // A pasted title can occupy the entire excerpt. Keep the short source
    // cue and a literal, scrubbed request when the author resumes underneath.
    if clean.count > 140, let first = q.firstIndex(of: "\n"),
      q.hasPrefix("**") || q.hasPrefix("#") || q.hasPrefix("> ")
        || q[..<first].prefix(40).allSatisfy(\.isASCII),
      let final = q.split(whereSeparator: \.isNewline).last
    {
      let ask = safe(String(final))
      if ask.count >= 6, ask.count < clean.count,
        ask.range(
          of:
            #"^(?:请|麻烦|帮我|能否|可以[，,]|我希望|我想|现在|接下来|按照|如何|分析|整理|实现|修改|更新|让|比较|Can you |Please |How (?:can|do) )"#,
          options: [.regularExpression, .caseInsensitive]) != nil
      {
        let lead = String(clean.prefix(32)).trimmingCharacters(
          in: CharacterSet(charactersIn: "*#> _"))
        return lead + " … " + ask.prefix(105)
      }
    }
    return String(clean.prefix(140))
  }
  static func inferred(
    _ text: String, title: String, previous: Event?, vocabulary: [TopicRule] = []
  ) -> (String, String) {
    for rule in vocabulary where !rule.topic.isEmpty && !rule.cat.isEmpty {
      // Only match literal strings. Personal vocabulary belongs in Application Support.
      if rule.keywords.contains(where: { !$0.isEmpty && text.localizedCaseInsensitiveContains($0) })
      {
        return (rule.topic, rule.cat)
      }
    }
    if let previous { return (previous.topic, previous.cat) }
    let heading = title.isEmpty || title == "新对话" ? text : title
    let tag = String(safe(heading).prefix(20))
    let buckets = [
      ("实验|训练|模型|算法|评测|benchmark", "r"), ("论文|精读|阅读|arxiv", "l"),
      ("安装|电脑|设备|显示|系统|连接|终端|设置", "e"), ("开发|设计|应用|产品|界面|页面|实现", "p"),
      ("网站|写作|文档|简历", "w"), ("助手|智能|协作|agent", "i"),
    ]
    let c = buckets.first {
      (heading + " " + text).range(of: $0.0, options: [.regularExpression, .caseInsensitive]) != nil
    }?.1
    return (tag.isEmpty ? "待归类" : tag, c ?? "a")
  }
  static func shortLabel(_ text: String) -> String {
    let clean = text.replacingOccurrences(
      of: #"^(?:请(?:你)?|能不能|可以帮我|麻烦你|帮我|将其|我希望|我想要?|我之前有一个|我们先|先)"#, with: "",
      options: .regularExpression)
    // Only use short phrases when their terms are explicitly present.
    if clean.contains("实现") && clean.contains("测试") {
      return clean.contains("迭代") ? "实现、测试与迭代" : "实现与测试"
    }
    if clean.contains("开源") && clean.contains("整理") { return "整理开源版本" }
    if clean.contains("调用示例") { return "调用示例" }
    return String(clean.prefix(18))
  }
  static func intent(_ text: String) -> String {
    let trimmed = text.replacingOccurrences(
      of: #"^(?:(?:好[的啊]?|嗯嗯?|对[的]?|是的|可以|谢谢|没问题|请你?|帮我|麻烦你?)[，,。\s]+)+"#, with: "",
      options: .regularExpression)
    let body = trimmed.replacingOccurrences(
      of: #"^(?:这个|这套|当前|这版).{1,12}(?:通过|可以了|不错|没问题)[，, ]+"#, with: "", options: .regularExpression)
    let pieces = body.split(whereSeparator: { "。？?！!；".contains($0) }).map(String.init)
    let q = pieces.first(where: { $0.count >= 6 }) ?? (body.isEmpty ? text : body)
    let clauses = q.split(whereSeparator: { "，,".contains($0) })
    var result = ""
    for part in clauses {
      let next = result.isEmpty ? String(part) : result + "，" + part
      if next.count > 42 && result.count >= 10 { break }
      result = next
    }
    if result.isEmpty { result = q }
    return String(result.prefix(42)) + (result.count > 42 || result.count < q.count ? "…" : "")
  }
}

/// The immutable import is a point-in-time journal. New messages always come
/// from two read-only SQLite handles. Neither transcripts nor command results are written.
final class CodexReader {
  let directory: URL
  let imported: Import
  // This reader runs on one serial queue. Only the older, verified portion
  // of the index is cached, and never on disk. An explicit reload audits it again.
  private var cache: (until: Int, events: [Event], matched: Set<String>)?
  init(directory: URL, imported: Import) {
    self.directory = directory
    self.imported = imported
  }

  func currentDB(_ prefix: String, _ fallback: String) -> URL {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: directory.path)) ?? []
    let version = names.compactMap { name -> Int? in
      guard name.hasPrefix(prefix), name.hasSuffix(".sqlite") else { return nil }
      return Int(name.dropFirst(prefix.count).dropLast(7))
    }.max()
    return directory.appendingPathComponent(
      version.map { prefix + String($0) + ".sqlite" } ?? fallback)
  }

  static func aliases(id: String, rollout: String) -> [String] {
    let base = URL(fileURLWithPath: rollout).deletingPathExtension().lastPathComponent
    guard base.contains(id + "_"), let other = base.split(separator: "_").last,
      UUID(uuidString: String(other)) != nil, other != id
    else { return [id] }
    return [id, String(other)]
  }

  func read(now: Int, audit: Bool = false) throws -> Snapshot {
    let oldest = (ReturnPolicy.day(now) - 364) * 86400 - 28800
    let stableUntil = ReturnPolicy.day(now) * 86400 - 28800 - 86401
    if audit || (cache?.until ?? 0) > stableUntil { cache = nil }
    let since = max(cache?.until ?? 0, oldest - 1)
    let state = try ReadOnlyDB(currentDB("state_", "state_5.sqlite"))
    let history = try ReadOnlyDB(currentDB("thread_history_", "thread_history_1.sqlite"))
    var events = cache?.events.filter { $0.t >= oldest } ?? []
    var latest: [String: Event] = [:]
    for ev in events { latest[ev.id] = ev }
    let historical = imported.entries.filter { $0.t >= oldest && $0.t <= now }
    let archive = Dictionary(
      historical.map { ($0.id + "-" + String($0.t), $0) }, uniquingKeysWith: { a, _ in a })
    var matched = cache?.matched ?? []
    var stableKeys = matched
    var threads = [[String]]()
    try state.query(
      """
      SELECT id,created_at,COALESCE(name,''),rollout_path,COALESCE(thread_source,'user') FROM threads
      WHERE source IN ('vscode','cli') AND COALESCE(originator,'') NOT IN ('autoswarm-child')
      AND COALESCE(thread_source,'user') != 'automation'
      AND (updated_at >= CAST(? AS INTEGER) OR recency_at >= CAST(? AS INTEGER) OR created_at >= CAST(? AS INTEGER))
      """, arguments: Array(repeating: String(since - 86400), count: 3)
    ) { threads.append($0) }
    // Reading the journal still works on indexes without completion metadata.
    // Only inspect turn metadata here. Reply text stays behind an explicit open.
    var turnColumns = Set<String>()
    try history.query("PRAGMA table_info(thread_turns)") { turnColumns.insert($0[1]) }
    let hasCompletion = turnColumns.isSuperset(of: [
      "completed_at", "status", "final_agent_item_id",
    ])
    let completion =
      hasCompletion
      ? """
      CASE WHEN t.status='completed' AND t.completed_at-t.started_at>=600 AND i.item_id=t.first_user_item_id
        AND EXISTS(SELECT 1 FROM thread_items a WHERE a.thread_id=t.thread_id AND a.turn_id=t.turn_id
          AND a.item_id=t.final_agent_item_id AND a.item_type='agentMessage'
          AND a.created_at_ms/1000 BETWEEN t.started_at AND t.completed_at)
      THEN t.completed_at END
      """
      : "NULL"
    let sql = """
      SELECT i.item_id, i.created_at_ms, t.started_at, i.item_id=t.first_user_item_id,
             CASE WHEN length(CAST(i.item_json AS BLOB))<=12582912 AND json_valid(i.item_json)
             THEN substr(json_extract(i.item_json,'$.content[0].text'),1,120000) ELSE NULL END, t.turn_id, \(completion)
      FROM thread_items i JOIN thread_turns t ON t.thread_id=i.thread_id AND i.turn_id=t.turn_id
      WHERE i.thread_id=? AND i.item_type='userMessage' AND i.created_at_ms>=CAST(? AS INTEGER)
      AND t.started_at>=CAST(? AS INTEGER) ORDER BY i.rollout_ordinal
      """
    var seen = Set<String>()
    for thread in threads where UUID(uuidString: thread[0]) != nil {
      let id = thread[0]
      let created = Int(thread[1]) ?? 0
      for storageID in Self.aliases(id: id, rollout: thread[3]) {
        try history.query(
          sql, arguments: [storageID, String((since + 1) * 1000), String(created - 2)]
        ) { r in
          guard let ms = Int(r[1]), let started = Int(r[2]), !r[0].isEmpty else { return }
          let isFirst = r[3] == "1"
          let t = isFirst ? started : ms / 1000
          // A user can continue a thread created by an agent. The initial
          // delegation itself is not evidence of a new human question.
          if thread[4] == "agent_created_thread" && t <= created + 60 { return }
          guard t > since, t <= now, ms / 1000 >= created - 2, seen.insert(r[0]).inserted,
            let body = Labels.question(r[4])
          else { return }
          let key = id + "-" + String(t)
          var event: Event
          if var known = archive[key], !matched.contains(key) {
            // An annotation is never an independent sign of activity.
            // It must match an indexed user message in this exact thread.
            known.extra = !isFirst
            known.live = false
            event = known
            matched.insert(key)
            if t <= stableUntil { stableKeys.insert(key) }
          } else {
            let answer = !isFirst && r[4].hasPrefix("<send_user_message_question_reply>")
            let previous = latest[id]
            let (topic, cat) = Labels.inferred(
              body, title: thread[2], previous: previous, vocabulary: imported.vocabulary ?? [])
            let intent = Labels.intent(body)
            if answer, let prior = previous, prior.t >= started {
              // A response to an inline prompt continues the active intent.
              // Do not echo a user-entered value as a separate suggestion.
              event = Event(
                t: t, id: id, topic: prior.topic, intent: prior.intent, cat: prior.cat,
                extra: true, short: prior.short, uid: "item-" + r[0], live: true)
            } else {
              event = Event(
                t: t, id: id, topic: topic, intent: intent, cat: cat,
                extra: !isFirst, short: Labels.shortLabel(intent), uid: "item-" + r[0], live: true)
            }
          }
          event.source = "Codex"
          event.turn = r[5]
          event.completedAt = isFirst ? Int(r[6]).flatMap { $0 >= t && $0 <= now ? $0 : nil } : nil
          // Only an in-memory, scrubbed excerpt. Never echo a form response.
          event.excerpt = r[4].contains("<send_user_message_question_reply>") ? nil : body
          events.append(event)
          latest[id] = event
        }
      }
    }
    events.sort { ($0.t, $0.uid ?? "") < ($1.t, $1.uid ?? "") }
    cache = (stableUntil, events.filter { $0.t <= stableUntil }, stableKeys)
    let unmatched = archive.keys.filter { !matched.contains($0) }.count
    return Snapshot(now: now, entries: events, stories: imported.stories, unmatched: unmatched)
  }
}
