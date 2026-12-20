import Foundation
import SQLite3

@main struct ModelChecks {
  static func main() throws {
    var tested = 0
    func expect(_ ok: Bool, _ name: String) {
      if !ok { fatalError(name) }
      tested += 1
    }
    let fm = FileManager.default
    let folder = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: folder) }
    let store = try JournalStore(base: folder)
    try store.save([
      "notes": ["monday": "午后回来"], "quiet": true, "muted": [["topic", ["until": 1]]],
    ])
    let reopened = try JournalStore(base: folder)
    expect(reopened.preferences["quiet"] as? Bool == true, "preferences")
    expect(
      (reopened.preferences["notes"] as? [String: String])?["monday"] == "午后回来", "journal note")
    let path = folder.appendingPathComponent("preferences.json")
    let mask = try fm.attributesOfItem(atPath: path.path)[.posixPermissions] as? Int
    expect(mask == 0o600, "private state")
    try "{".write(to: path, atomically: true, encoding: .utf8)
    let broken = try JournalStore(base: folder)
    expect(broken.fileWarning != nil, "flag malformed content")
    do {
      try broken.save([:])
      fatalError("overwrote broken state")
    } catch {}
    expect(try String(contentsOf: path, encoding: .utf8) == "{", "retain malformed file")
    let id = UUID().uuidString.lowercased()
    let suffix = UUID().uuidString.lowercased()
    let monday = 1_797_814_800  // 2026-12-21 09:00 +08
    func event(_ age: Int, topic: String = "A") -> Event {
      Event(t: monday - age, id: id, topic: topic, intent: "研究问题", cat: "r")
    }
    func decide(_ time: Int, _ presence: Int, _ last: Int, _ events: [Event], _ quiet: Bool = false)
      -> ReturnKind?
    {
      ReturnPolicy.decide(
        now: time, lastPresence: presence, lastReminder: last, events: events, quiet: quiet)
    }
    expect(decide(monday, 0, 0, [event(39000)]) == .monday, "Monday")
    expect(decide(monday + 86400, 0, 0, [event(0)]) == .morning, "morning")
    expect(decide(monday + 18000, monday + 14399, 0, [event(-13900)]) == .afternoon, "after lunch")
    expect(decide(monday + 32000, monday, 0, [event(100)]) == .resumed, "long absence")
    expect(decide(monday + 32000, monday + 31900, 0, [event(100)]) == nil, "immediate return")
    expect(decide(monday + 15 * 3600, monday, 0, [event(10)]) == nil, "night")
    expect(decide(monday, 0, 0, [event(39000)], true) == nil, "pause")
    expect(decide(monday, 0, monday - 3700, [event(39000)]) == nil, "cooldown")
    expect(decide(monday, 0, 0, [event(45), event(42), event(20)]) == nil, "recent focus")
    expect(
      decide(monday, 0, 0, [event(90), event(80, topic: "B"), event(40), event(3, topic: "C")])
        == nil, "recent switches")
    expect(decide(monday, 0, 0, []) == nil, "empty")
    for (time, event, kind) in [
      (monday, event(39000), ReturnKind.monday), (monday + 86400, event(0), .morning),
      (monday + 18000, event(0), .afternoon), (monday + 32000, event(100), .resumed),
    ] {
      let blocked = ReturnPolicy.decide(
        now: time, lastPresence: 0, lastReminder: 0, events: [event], quiet: false,
        disabled: [kind.key])
      expect(blocked == nil, "suppress individual moment")
      let others = Set(ReturnKind.allCases.filter { $0 != kind }.map(\.key))
      expect(
        ReturnPolicy.decide(
          now: time, lastPresence: 0, lastReminder: 0, events: [event], quiet: false,
          disabled: others) == kind, "allow other moments")
    }
    expect(Labels.question("<environment_context>") == nil, "skip context")
    expect(Labels.question("<send_user_message_question_reply>") == nil, "skip control response")
    expect(
      Labels.question("# Selected text:\nblob\n## My request:\n我的问题") == "我的问题", "omit selection")
    let heading =
      "**A research programme and notes on previous publications**\n"
      + String(repeating: "背景说明", count: 38)
    let request = Labels.question(heading + "\n\n请整理下一版的实验步骤，目标是对照两种假设。 token=redacted") ?? ""
    expect(
      request.count <= 140 && request.contains("对照两种假设") && !request.contains("redacted"),
      "request following a pasted title")
    expect(
      Labels.question(heading + "\n引用的最后一句")?.contains("最后一句") == false,
      "ordinary quoted text stays truncated")
    let scrubbed = Labels.safe(
      "请查看 https://example.org?q=private and token=demo /Users/Someone/Documents/pay.pdf")
    expect(
      !scrubbed.contains("private") && !scrubbed.contains("demo") && !scrubbed.contains("pay.pdf"),
      "label minimization")
    expect(
      CodexReader.aliases(id: id, rollout: "rollout-\(id)_\(suffix).jsonl") == [id, suffix],
      "history shard")
    expect(
      CodexReader.aliases(id: id, rollout: "rollout-\(suffix).jsonl") == [id],
      "avoid unrelated file")
    let t = monday - 160
    func exec(_ file: String, _ statement: String) throws {
      var raw: OpaquePointer?
      precondition(sqlite3_open(folder.appendingPathComponent(file).path, &raw) == SQLITE_OK)
      defer { sqlite3_close(raw) }
      precondition(sqlite3_exec(raw, statement, nil, nil, nil) == SQLITE_OK)
    }
    let bot = UUID().uuidString
    let state = "state_6.sqlite"
    let history = "thread_history_2.sqlite"
    try exec(
      state,
      """
      CREATE TABLE threads (id TEXT, created_at INTEGER, updated_at INTEGER, recency_at INTEGER, name TEXT, source TEXT, thread_source TEXT,originator TEXT,rollout_path TEXT);
      INSERT INTO threads VALUES ('\(id)',\(t),\(monday),\(monday),'研究笔记','vscode','user','Codex Desktop','\(id)_\(suffix).jsonl');
      INSERT INTO threads VALUES ('\(bot)',\(t),\(monday),\(monday),'自动运行','vscode','automation',null,'auto.jsonl');
      """)
    try exec(
      history,
      """
      CREATE TABLE thread_turns (thread_id TEXT,turn_id TEXT,started_at INTEGER,first_user_item_id TEXT);
      CREATE TABLE thread_items (item_id TEXT,thread_id TEXT,turn_id TEXT,item_type TEXT,item_json TEXT,created_at_ms INTEGER,rollout_ordinal INTEGER);
      INSERT INTO thread_turns VALUES ('\(suffix)','one',\(t),'u1'),('\(id)','earlier',\(t-900),'u0'),('\(bot)','bot',\(t),'u3');
      INSERT INTO thread_items VALUES
        ('u0','\(id)','earlier','userMessage','{"content":[{"text":"父会话"}]}',\(t*1000),1),
        ('u1','\(suffix)','one','userMessage','{"content":[{"text":"比较学习方法"}]}',\(t*1000),2),
        ('u2','\(suffix)','one','userMessage','{"content":[{"text":"补充一个背景"}]}',\((t+24)*1000),3),
        ('u3','\(bot)','bot','userMessage','{"content":[{"text":"后台运行"}]}',\(t*1000),4),
        ('u4','\(suffix)','one','agentMessage','{"content":[{"text":"回复"}]}',\(t*1000),5);
      """)
    let reader = CodexReader(directory: folder, imported: .empty)
    let a = try reader.read(now: monday)
    expect(a.entries.count == 2, "only genuine user records")
    expect(a.entries.map { $0.t } == [t, t + 24], "follow-up timestamp")
    expect(a.entries.map { $0.extra } == [false, true], "supplement")
    expect(a.entries.allSatisfy { $0.id == id }, "canonical thread")
    expect(a.entries.allSatisfy { $0.source == "Codex" && $0.turn == "one" }, "provider and turn")
    expect(a.entries.last?.excerpt == "补充一个背景", "source excerpt")
    let seed = Import(through: t, entries: [a.entries[0]], stories: [])
    let incremental = CodexReader(directory: folder, imported: seed)
    expect(try incremental.read(now: monday).entries.count == 2, "boundary")
    let before = try Data(contentsOf: folder.appendingPathComponent(history))
    _ = try incremental.read(now: monday)
    expect(try Data(contentsOf: folder.appendingPathComponent(history)) == before, "read only")
    try exec(
      history,
      "INSERT INTO thread_items VALUES ('u5','\(suffix)','one','userMessage','{\"content\":[{\"text\":\"追加问题\"}]}',\((t+100)*1000),6)"
    )
    let b = try incremental.read(now: monday)
    expect(
      b.entries.count == 3 && b.entries.last?.intent == "追加问题", "live refresh without duplication")
    expect(
      Labels.excerpt("**可回到[会话](https://example.test/path)查看结果。**\n别的内容") == "可回到会话查看结果。",
      "Markdown cleaning")
    expect(Labels.excerpt("\u{60}\u{60}\u{60}json\n{}") == nil, "no code dump")
    let vocab = [TopicRule(keywords: ["NOTEBOOK"], topic: "随手记", cat: "p")]
    expect(
      Labels.inferred("切换到 Notebook", title: "", previous: nil).0 != "随手记",
      "no private vocabulary in source")
    expect(
      Labels.inferred("切换到 Notebook", title: "", previous: nil, vocabulary: vocab).0 == "随手记",
      "custom labels")
    try exec(
      history,
      """
      ALTER TABLE thread_turns ADD COLUMN status TEXT;
      ALTER TABLE thread_turns ADD COLUMN completed_at INTEGER;
      ALTER TABLE thread_turns ADD COLUMN final_agent_item_id TEXT;
      UPDATE thread_turns SET status='inProgress' WHERE turn_id='one';
      """)
    expect(try reader.reply(for: a.entries[0], now: monday)?.status == "pending", "ongoing turn")
    try exec(
      history,
      """
      UPDATE thread_turns SET status='completed',completed_at=\(t+120),final_agent_item_id='final' WHERE turn_id='one';
      INSERT INTO thread_items VALUES ('final','\(suffix)','one','agentMessage','{"phase":"final_answer","text":"已经对照原始记录完成检查。第二句不保留。"}',\((t+119)*1000),7);
      """)
    expect(try reader.reply(for: a.entries[0], now: t + 60) == nil, "no future reply")
    expect(
      try reader.reply(for: a.entries[1], now: monday)?.text == "已经对照原始记录完成检查。", "follow-up reply")
    var missing = a.entries[1]
    missing.t -= 1
    expect(try reader.reply(for: missing, now: monday) == nil, "do not guess by nearby time")
    var forged = a.entries[0]
    forged.uid = "item-other"
    expect(try reader.reply(for: forged, now: monday) == nil, "match exact user item")
    try exec(
      history,
      "UPDATE thread_items SET item_json='{\"phase\":\"commentary\",\"text\":\"临时状态信息\"}' WHERE item_id='final'"
    )
    expect(try reader.reply(for: a.entries[0], now: monday) == nil, "commentary is not final")
    try exec(history, "UPDATE thread_turns SET status='interrupted' WHERE turn_id='one'")
    expect(try reader.reply(for: a.entries[0], now: monday)?.status == "stopped", "interruption")
    expect(Labels.shortLabel("实现一个阅读器，测试后继续迭代") == "实现、测试与迭代", "short action")
    expect(Labels.intent("好的，先比较两个样例。") == "先比较两个样例", "intro cleanup")
    expect(Labels.question("<heartbeat>\n## My request:\n自动检查") == nil, "skip heartbeat")
    expect(
      Labels.question("[Orca rules update: test]\n<<<\ncontext\n>>>\n\n比较两种工作流") == "比较两种工作流",
      "extract wrapped prompt")
    expect(
      Labels.question(
        "<send_user_message_question_reply>\n[{\"question\":\"示例\",\"answer\":\"继续\"}]\n</send_user_message_question_reply>"
      ) == "继续", "only the selected answer")
    try exec(
      history,
      """
      INSERT INTO thread_turns (thread_id,turn_id,started_at,first_user_item_id) VALUES ('\(suffix)','screenshot',\(t+129),'u6');
      INSERT INTO thread_items VALUES ('u6','\(suffix)','screenshot','userMessage','{"content":[{"text":"## My request: 阅读图中文字"},{"image":"' || hex(zeroblob(180000)) || '"}]}',\((t+129)*1000),8);
      """)
    expect(
      try incremental.read(now: monday).entries.last?.intent == "阅读图中文字",
      "text accompanying a screenshot")
    var unverified = event(60 * 60 * 24 * 30)
    unverified.intent = "仅有旧标签"
    let auditSeed = Import(through: monday, entries: [unverified] + a.entries, stories: [])
    let auditReader = CodexReader(directory: folder, imported: auditSeed)
    let audit = try auditReader.read(now: monday)
    expect(
      audit.unmatched == 1 && !audit.entries.contains(where: { $0.t == unverified.t }),
      "exclude unverified imports")
    expect(audit.entries.filter { $0.live != true }.count == 2, "annotated records joined once")
    expect(audit.entries.count == 4, "index supplements beyond archive")
    let later = monday + 3 * 86400
    let warm = try auditReader.read(now: later)
    let cached = try auditReader.read(now: later + 1)
    let again = try auditReader.read(now: later + 2, audit: true)
    expect(
      warm.entries.map(\.t) == cached.entries.map(\.t)
        && cached.entries.map(\.t) == again.entries.map(\.t), "cache and full refresh agree")
    expect(again.unmatched == cached.unmatched, "cache does not re-count missing labels")
    print("\(tested) model checks passed")
  }
}
