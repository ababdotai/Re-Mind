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
  case monday = "周一开工"
  case morning = "晨间回顾"
  case afternoon = "午后回来"
  case resumed = "回到上次的问题"

  var key: String {
    switch self {
    case .monday: return "monday"
    case .morning: return "morning"
    case .afternoon: return "afternoon"
    case .resumed: return "resumed"
    }
  }
  func title(english: Bool) -> String {
    guard english else { return rawValue }
    switch self {
    case .monday: return "Monday recap"
    case .morning: return "Morning recap"
    case .afternoon: return "Afternoon recap"
    case .resumed: return "Welcome back"
    }
  }
  func badge(english: Bool) -> String {
    switch self {
    case .monday: return english ? "Last week" : "上周回顾"
    case .morning: return english ? "Morning" : "晨间回顾"
    case .afternoon: return english ? "Afternoon" : "午后回顾"
    case .resumed: return english ? "Resume" : "接着上次"
    }
  }
}

struct ReturnPolicy {
  static let local = TimeZone(secondsFromGMT: 8 * 3600)!
  static func day(_ now: Int) -> Int { (now + 8 * 3600) / 86400 }
  static func decide(
    now: Int, lastPresence: Int, lastReminder: Int, events: [Event], quiet: Bool,
    disabled: Set<String> = []
  )
    -> ReturnKind?
  {
    guard !quiet, let last = events.last, last.t <= now else { return nil }
    let today = day(now)
    let hour = ((now + 28800) % 86400) / 3600
    guard hour >= 6 && hour < 23, now - lastReminder >= 5400 else { return nil }
    let recent = events.suffix(7).filter { now - $0.t <= 1200 }
    if recent.count >= 3 {
      let allSame = Set(recent.map(\.topic)).count == 1
      let changes = zip(recent, recent.dropFirst()).filter { $0.topic != $1.topic }.count
      if allSame || changes >= 3 { return nil }
    }
    let morning = hour < 12 && day(lastReminder) < today && day(last.t) < today
    if morning {
      let kind: ReturnKind = (today + 3) % 7 == 0 ? .monday : .morning
      return disabled.contains(kind.key) ? nil : kind
    }
    let idle = now - max(lastPresence, last.t)
    guard idle >= 2700 else { return nil }
    let kind: ReturnKind = (12...15).contains(hour) ? .afternoon : .resumed
    return disabled.contains(kind.key) ? nil : kind
  }
}
