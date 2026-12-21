import Foundation

final class JournalStore {
  let base: URL
  private(set) var preferences: [String: Any]
  private(set) var fileWarning: [String: String]?
  init(base: URL) throws {
    self.base = base
    try FileManager.default.createDirectory(
      at: base, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    let state = base.appendingPathComponent("preferences.json")
    if FileManager.default.fileExists(atPath: state.path) {
      do {
        let contents = try Data(contentsOf: state)
        guard let decoded = try JSONSerialization.jsonObject(with: contents) as? [String: Any]
        else { throw LocalError.changed }
        preferences = decoded
      } catch {
        preferences = [:]
        fileWarning = [
          "zh": "偏好文件读取失败。保留原文件，本次修改只在内存中生效。",
          "en":
            "Could not read preferences. The original file is intact. Changes will only last until you quit.",
        ]
      }
    } else {
      preferences = [:]
    }
  }
  func readImport() throws -> Import {
    let file = base.appendingPathComponent("history.json")
    guard FileManager.default.fileExists(atPath: file.path) else { return .empty }
    return try JSONDecoder().decode(Import.self, from: Data(contentsOf: file))
  }
  func save(_ state: [String: Any]) throws {
    preferences = state
    guard fileWarning == nil else { throw LocalError.changed }
    let data = try JSONSerialization.data(withJSONObject: state, options: [.sortedKeys])
    let url = base.appendingPathComponent("preferences.json")
    try data.write(to: url, options: .atomic)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
  }
}

enum ReturnKind: String, CaseIterable {
  case monday, morning, afternoon, resumed, evening, reopened, related, longTask

  static let defaults: Set<ReturnKind> = [.monday, .morning, .afternoon, .resumed]
  var key: String { rawValue }

  func title(english: Bool) -> String {
    switch self {
    case .monday: return english ? "Monday recap" : "周一开工"
    case .morning: return english ? "Morning recap" : "晨间回顾"
    case .afternoon: return english ? "Afternoon recap" : "午后回来"
    case .resumed: return english ? "Welcome back" : "回到上次的问题"
    case .evening: return english ? "Evening wrap-up" : "晚间收尾"
    case .reopened: return english ? "Back to a chat" : "重开旧话题"
    case .related: return english ? "Related question" : "旧探索有新线索"
    case .longTask: return english ? "Long task reply" : "长任务有回复"
    }
  }
  func badge(english: Bool) -> String {
    switch self {
    case .monday: return english ? "Last week" : "上周回顾"
    case .morning: return english ? "Morning" : "晨间回顾"
    case .afternoon: return english ? "Afternoon" : "午后回顾"
    case .resumed: return english ? "Resume" : "接着上次"
    case .evening: return english ? "Wrap up" : "今日收尾"
    case .reopened: return english ? "Revisit" : "重拾话题"
    case .related: return english ? "Related" : "新线索"
    case .longTask: return english ? "Reply" : "有回复"
    }
  }
}

struct ReminderOptions {
  var enabled: Set<ReturnKind>
  let focus, switching: Bool
  let paused: Bool
  var quiet: Bool { paused || enabled.isEmpty }

  init(_ preferences: [String: Any]) {
    let choices = preferences["reminders"] as? [String: Bool] ?? [:]
    // Before individual opt-ins, only the original four moments existed.
    let disabled = Set(preferences["disabledMoments"] as? [String] ?? [])
    enabled = Set(
      ReturnKind.allCases.filter {
        choices[$0.key] ?? (ReturnKind.defaults.contains($0) && !disabled.contains($0.key))
      })
    focus = choices["focus"] ?? true
    switching = choices["switching"] ?? true
    paused = preferences["quiet"] as? Bool ?? false
  }

  var choices: [String: Bool] {
    var values = ["focus": focus, "switching": switching]
    for kind in ReturnKind.allCases { values[kind.key] = enabled.contains(kind) }
    return values
  }
}

struct Reminder {
  let kind: ReturnKind
  // Freeze the exact prompt pair at notification time. A later chat must
  // not replace the question that caused the user to click the badge.
  let at: Int
  let uid: String?
  let earlier: String?

  init(_ kind: ReturnKind, at: Int = 0, uid: String? = nil, earlier: String? = nil) {
    self.kind = kind
    self.at = at
    self.uid = uid
    self.earlier = earlier
  }
  var request: [String: String] {
    var data = ["reason": kind.key]
    data["uid"] = uid
    data["earlier"] = earlier
    return data
  }
}

struct ReturnPolicy {
  static let local = TimeZone(secondsFromGMT: 8 * 3600)!
  static func day(_ now: Int) -> Int { (now + 8 * 3600) / 86400 }
  static let cooldown = 90 * 60
  static let returnDebounce = 45
  static let breakLength = 45 * 60
  static let focusWindow = 20 * 60
  let now: Int
  private let events: [Event]
  private let options: ReminderOptions
  private let hidden: Set<[String]>
  private let skipExtras: Bool

  init(now: Int, events: [Event], preferences: [String: Any]) {
    self.now = now
    options = ReminderOptions(preferences)
    let edits = preferences["edits"] as? [String: [String: Any]] ?? [:]
    let routes = preferences["routes"] as? [String: [String: Any]] ?? [:]
    skipExtras = preferences["skipExtras"] as? Bool ?? false
    var muted = Set<[String]>()
    for row in preferences["muted"] as? [[Any]] ?? [] {
      guard row.count == 2, let key = row[0] as? String,
        let state = row[1] as? [String: Any],
        let pair = try? JSONDecoder().decode([String].self, from: Data(key.utf8))
      else { continue }
      let until = state["until"] as? Int ?? 0
      if until == 0 || until > now { muted.insert(pair) }
    }
    hidden = muted
    // A hidden question still counts as activity. Removing it before the
    // comparison could turn a short interruption into a false three-day gap.
    guard !edits.isEmpty || !routes.isEmpty else {
      self.events = events
      return
    }
    self.events = events.map { event in
      var row = event
      if let edit = edits[event.recordID], let topic = edit["topic"] as? String,
        let intent = edit["intent"] as? String
      {
        row.topic = topic
        row.intent = intent
      } else if let topic = routes[event.id]?["topic"] as? String, !topic.isEmpty {
        row.topic = topic
      }
      return row
    }
  }

  private func visible(_ row: Event) -> Bool {
    (!skipExtras || !row.extra) && (hidden.isEmpty || !hidden.contains([row.topic, row.intent]))
  }

  // Previews reuse the same matching logic without the recency cutoff.
  // New prompts, not a guess about which chat is visible, supply the signal.
  private func matches() -> [ReturnKind: Reminder] {
    var chats = [String: Event]()
    var topics = [String: Event]()
    var found = [ReturnKind: Reminder]()
    for row in events where !row.extra && row.t <= now {
      let chat = chats.updateValue(row, forKey: row.id)
      let topic = topics.updateValue(row, forKey: row.topic)
      guard visible(row) else { continue }
      if let at = row.completedAt, at <= now, at - row.t >= 600, at > (found[.longTask]?.at ?? 0) {
        found[.longTask] = Reminder(.longTask, at: at, uid: row.recordID)
      }
      if let previous = chat, visible(previous), row.t - previous.t >= 3 * 86400 {
        found[.reopened] = Reminder(
          .reopened, at: row.t, uid: row.recordID, earlier: previous.recordID)
      }
      if let previous = topic, visible(previous), row.id != previous.id,
        row.topic != "待归类", !row.topic.isEmpty, row.t - previous.t >= 3 * 86400
      {
        found[.related] = Reminder(
          .related, at: row.t, uid: row.recordID, earlier: previous.recordID)
      }
    }
    return found
  }

  func preview(_ kind: ReturnKind) -> Reminder? {
    matches()[kind]
  }

  struct Outlook {
    let kind: ReturnKind
    let earliest: Int
    let topic: String?
    let noLastWeek: Bool
  }

  // No alarm is scheduled. Check only instants at which the current decision
  // can change, assuming no further prompts or returns. One week covers the
  // next Monday even when every other weekday is switched off.
  func outlook(lastPresence: Int, lastReminder: Int) -> Outlook? {
    guard !options.quiet, let activity = events.last, activity.t <= now,
      let last = events.last(where: visible)
    else { return nil }
    let earliest = max(now, lastPresence + Self.returnDebounce, lastReminder + Self.cooldown)
    let midnight = Self.day(earliest) * 86400 - 28800
    var candidates: Set<Int> = [earliest, max(lastPresence, activity.t) + Self.breakLength]
    for event in events.reversed().prefix(while: { $0.t + Self.focusWindow >= earliest })
    where !event.extra {
      candidates.insert(event.t + Self.focusWindow + 1)
    }
    for offset in 0...7 {
      for hour in [6, 12, 16, 20] {
        candidates.insert(midnight + offset * 86400 + hour * 3600)
      }
    }
    let signals = enabledMatches()
    for time in candidates.sorted() where time >= earliest {
      guard
        let reminder = decision(
          at: time, lastPresence: lastPresence, lastReminder: lastReminder,
          signals: signals)
      else { continue }
      let source = reminder.earlier ?? reminder.uid
      let record = source.flatMap { id in events.last { $0.recordID == id } } ?? last
      let outsideWeek = reminder.kind == .monday && Self.day(record.t) < Self.day(time) - 7
      return Outlook(
        kind: reminder.kind, earliest: time, topic: outsideWeek ? nil : record.topic,
        noLastWeek: outsideWeek)
    }
    return nil
  }

  private func enabledMatches() -> [ReturnKind: Reminder] {
    if options.enabled.isDisjoint(with: [.related, .reopened, .longTask]) { return [:] }
    return matches()
  }

  func decide(lastPresence: Int, lastReminder: Int) -> Reminder? {
    guard !options.quiet else { return nil }
    return decision(
      at: now, lastPresence: lastPresence, lastReminder: lastReminder,
      signals: enabledMatches())
  }

  private func decision(
    at now: Int, lastPresence: Int, lastReminder: Int,
    signals: [ReturnKind: Reminder]
  ) -> Reminder? {
    let today = Self.day(now)
    let hour = ((now + 28800) % 86400) / 3600
    guard !options.quiet, hour >= 6, hour < 23, now - lastReminder >= Self.cooldown,
      let activity = events.last, activity.t <= now
    else { return nil }
    guard let last = events.last(where: visible) else { return nil }
    let recent = events.reversed().prefix { now - $0.t <= Self.focusWindow }.filter { !$0.extra }
    if options.focus, recent.count >= 3, Set(recent.prefix(3).map(\.topic)).count == 1 {
      return nil
    }
    if options.switching,
      zip(recent, recent.dropFirst()).filter({ $0.topic != $1.topic }).count >= 3
    {
      return nil
    }

    let morning = hour < 12 && Self.day(lastReminder) < today && Self.day(activity.t) < today
    if morning {
      let kind: ReturnKind = (today + 3) % 7 == 0 ? .monday : .morning
      if options.enabled.contains(kind) { return Reminder(kind) }
    }
    if !signals.isEmpty {
      let latest = [ReturnKind.longTask, .reopened, .related]
        .filter { options.enabled.contains($0) }
        .compactMap { signals[$0] }
        .filter { $0.at > lastReminder && now - $0.at < Self.cooldown }
        .max { $0.at < $1.at }
      if let latest { return latest }
    }
    let eveningStart = today * 86400 - 28800 + 20 * 3600
    if options.enabled.contains(.evening), hour >= 20, Self.day(last.t) == today,
      lastReminder < eveningStart
    {
      return Reminder(.evening)
    }
    // A disabled morning must not be relabeled as an ordinary break.
    guard !morning, now - max(lastPresence, activity.t) >= Self.breakLength else { return nil }
    let kind: ReturnKind = (12...15).contains(hour) ? .afternoon : .resumed
    return options.enabled.contains(kind) ? Reminder(kind) : nil
  }
}
