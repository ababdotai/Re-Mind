import Foundation

struct RecallReply: Codable {
  let status: String
  let occurred: Int?
  let text: String?
}

extension Labels {
  static func excerpt(_ raw: String) -> String? {
    // This is a reference to an earlier answer. It does not certify completion.
    var prose = String(raw.prefix(2300))
    for boundary in ["<oai-mem-citation>", "\n```"] {
      if let split = prose.range(of: boundary) { prose = String(prose[..<split.lowerBound]) }
    }
    guard !prose.trimmingCharacters(in: .whitespacesAndNewlines).hasPrefix("```") else {
      return nil
    }
    prose = prose.replacingOccurrences(
      of: #"!?\[([^\]\n]+)\]\([^\n]*?\)"#, with: "$1", options: .regularExpression
    )
    .replacingOccurrences(
      of: #"[\x{60}*_#]|::[a-z-]+\{[^\n]*\}"#, with: "", options: .regularExpression)
    for row in prose.split(separator: "\n") {
      var note = safe(String(row)).trimmingCharacters(in: CharacterSet(charactersIn: " -*•|\t"))
      guard note.count > 5, !note.hasPrefix("{"), !note.hasPrefix("<"), !note.hasPrefix("["),
        !note.contains("│")
      else { continue }
      if let i = note.firstIndex(where: { "。！？".contains($0) }),
        note.distance(from: note.startIndex, to: i) > 9
      {
        note = String(note[...i])
      }
      if note.count > 92 { note = String(note.prefix(92)) + "…" }
      return note
    }
    return nil
  }
}

extension CodexReader {
  // Resolve a reply only for an explicitly opened recap or a request for evidence.
  // Match both the source thread and a recorded time. A nearby reply is not enough.
  func reply(for event: Event, now: Int) throws -> RecallReply? {
    guard UUID(uuidString: event.id) != nil, event.t <= now else { return nil }
    let state = try ReadOnlyDB(currentDB("state_", "state_5.sqlite"))
    let history = try ReadOnlyDB(currentDB("thread_history_", "thread_history_1.sqlite"))
    var aliases: [String] = []
    try state.query("SELECT rollout_path FROM threads WHERE id=?", arguments: [event.id]) { row in
      aliases = Self.aliases(id: event.id, rollout: row[0])
    }
    let sql = """
      SELECT t.status,t.completed_at,a.created_at_ms,
      CASE WHEN t.status='completed' AND a.item_type='agentMessage' AND length(a.item_json)<250000
      AND json_valid(a.item_json) AND json_extract(a.item_json,'$.phase')='final_answer'
      THEN substr(json_extract(a.item_json,'$.text'),1,2300) END
      FROM thread_turns t
      JOIN thread_items i ON i.thread_id=t.thread_id AND i.turn_id=t.turn_id AND i.item_type='userMessage'
      LEFT JOIN thread_items a ON a.thread_id=t.thread_id AND a.turn_id=t.turn_id AND a.item_id=t.final_agent_item_id
      WHERE i.thread_id=? AND
      (CASE WHEN i.item_id=t.first_user_item_id THEN t.started_at ELSE i.created_at_ms/1000 END)=CAST(? AS INTEGER)
      AND (?='' OR i.item_id=?)
      LIMIT 2
      """
    let uid = event.uid ?? ""
    let item = uid.hasPrefix("item-") ? String(uid.dropFirst(5)) : ""
    var found = [[String]]()
    for storage in aliases {
      try history.query(sql, arguments: [storage, String(event.t), item, item]) { found.append($0) }
    }
    guard found.count == 1, let row = found.first else { return nil }
    if row[0] == "inProgress" { return RecallReply(status: "pending", occurred: nil, text: nil) }
    guard let ended = Int(row[1]), ended <= now, ended >= event.t else { return nil }
    if row[0] == "interrupted" || row[0] == "failed" {
      return RecallReply(status: "stopped", occurred: ended, text: nil)
    }
    guard row[0] == "completed", let ms = Int(row[2]), ms / 1000 <= now, ms / 1000 >= event.t,
      let text = Labels.excerpt(row[3])
    else { return nil }
    return RecallReply(status: "answered", occurred: ended, text: text)
  }
}
