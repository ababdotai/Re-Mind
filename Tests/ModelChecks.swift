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
      ReturnPolicy(now: time, events: events, preferences: ["quiet": quiet])
        .decide(lastPresence: presence, lastReminder: last)?.kind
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
      let blocked = ReturnPolicy(
        now: time, events: [event], preferences: ["disabledMoments": [kind.key]]
      )
      .decide(lastPresence: 0, lastReminder: 0)
      expect(blocked == nil, "suppress individual moment")
      let others = Set(ReturnKind.allCases.filter { $0 != kind }.map(\.key))
      expect(
        ReturnPolicy(now: time, events: [event], preferences: ["disabledMoments": Array(others)])
          .decide(lastPresence: 0, lastReminder: 0)?.kind == kind, "allow other moments")
    }
    let defaults = ReminderOptions([:])
    expect(
      defaults.enabled == [.morning, .monday, .afternoon, .resumed], "no new reminders by default")
    expect(defaults.focus && defaults.switching, "quiet rules default to on")
    let legacy = ReminderOptions(["disabledMoments": ["afternoon", "morning"], "quiet": true])
    expect(
      legacy.enabled == [.monday, .resumed] && legacy.quiet, "respect legacy per-moment choices")
    let noMoments = ReminderOptions(["disabledMoments": ReturnKind.defaults.map(\.key)])
    expect(noMoments.quiet && noMoments.enabled.isEmpty, "legacy all off")
    let optIn = ReminderOptions(["reminders": ["evening": true, "related": true, "focus": false]])
    let roundTrip = ReminderOptions(["reminders": optIn.choices])
    expect(
      roundTrip.enabled == optIn.enabled && !roundTrip.focus && roundTrip.switching,
      "option round trip")
    let evening = monday + 11 * 3600
    func check(
      _ now: Int, _ rows: [Event], _ choices: [String: Bool], last: Int = 0,
      other: [String: Any] = [:]
    ) -> Reminder? {
      var preferences = other
      preferences["reminders"] = choices
      return ReturnPolicy(now: now, events: rows, preferences: preferences)
        .decide(lastPresence: now - 100, lastReminder: last)
    }
    let eveningOn = ["evening": true]
    expect(check(evening, [event(1)], [:]) == nil, "evening opt-in")
    expect(check(evening - 1, [event(1)], eveningOn) == nil, "pre-evening")
    expect(check(evening, [event(1)], eveningOn)?.kind == .evening, "evening starts at 20:00")
    expect(check(evening + 10000, [event(1)], eveningOn, last: evening) == nil, "one wrap-up")
    expect(check(evening + 10800, [event(1)], eveningOn) == nil, "quiet hours at 23:00")
    expect(check(evening, [event(86400)], eveningOn) == nil, "no empty wrap-up")
    let gap = 3 * 86400
    var older = event(gap + 80)
    older.uid = "old"
    let newPrompt = event(80)
    let back = ["reopened": true]
    let related = ["related": true]
    let reply = ["longTask": true]
    expect(check(monday, [older, newPrompt], [:]) == nil, "return opt-in")
    let revisit = check(monday, [older, newPrompt], back)
    expect(
      revisit?.kind == .reopened && revisit?.uid == newPrompt.recordID && revisit?.earlier == "old",
      "exact chat after 72h")
    expect(check(monday, [event(gap + 79), newPrompt], back) == nil, "not quite 72h")
    expect(
      check(monday, [older, newPrompt], related) == nil,
      "same chat does not trigger cross-chat reminder")
    var another = newPrompt
    another.id = suffix
    another.intent = "新问题"
    expect(check(monday, [older, another], back) == nil, "distinct chat")
    let resurface = check(monday, [older, another], related)
    expect(
      resurface?.kind == .related && resurface?.request["earlier"] == "old"
        && resurface?.uid == another.recordID, "related across chats")
    expect(check(monday, [older, another], [:]) == nil, "related opt-in")
    expect(
      check(
        monday, [older, another], related,
        other: ["edits": ["old": ["topic": "B", "intent": "Other"]]]) == nil,
      "respect corrected topic")
    expect(
      check(monday, [older, another], related, other: ["routes": [id: ["topic": "B"]]]) == nil,
      "respect whole-thread routing")
    let hidden = #"["A","研究问题"]"#
    expect(
      check(
        monday, [older, another], related,
        other: ["muted": [[hidden, ["until": monday + 100] as [String: Any]] as [Any]]]) == nil,
      "snoozed")
    expect(
      check(
        monday, [older, another], related,
        other: ["muted": [[hidden, ["until": monday - 1] as [String: Any]] as [Any]]])?.kind
        == .related, "snooze expired")
    var hiddenVisit = event(3600)
    hiddenVisit.intent = "已完成"
    let closedKey = #"["A","已完成"]"#
    let closed = ["muted": [[closedKey, ["until": 0]] as [Any]]]
    expect(
      check(monday, [older, hiddenVisit, newPrompt], back, other: closed) == nil,
      "hidden visit is not time away")
    expect(
      check(monday, [older, hiddenVisit, another], related, other: closed) == nil,
      "hidden activity is not a dormant topic")
    var supplement = another
    supplement.extra = true
    expect(check(monday, [older, supplement], related) == nil, "supplement cannot reopen a topic")
    expect(
      check(monday, [older, another], related, last: monday - 5399) == nil,
      "cooldown for new moments")
    expect(check(monday, [older, another], related, other: ["quiet": true]) == nil, "master pause")
    let stale = ReturnPolicy(
      now: monday + 5400, events: [older, another], preferences: ["reminders": related])
    expect(stale.decide(lastPresence: monday + 5300, lastReminder: 0) == nil, "no stale reminder")
    expect(stale.preview(.related)?.uid == another.recordID, "older pair available in preview")
    var long = event(670)
    long.completedAt = monday - 70
    expect(check(monday, [long], [:]) == nil, "long reply opt-in")
    expect(check(monday, [long], reply)?.kind == .longTask, "10 minute reply")
    let tie = check(
      monday, [older, long, another], ["longTask": true, "related": true, "reopened": true])
    expect(tie?.uid == long.recordID && tie?.kind == .longTask, "latest signal, not latest chat")
    expect(check(monday, [event(670)], reply) == nil, "no reply yet")
    var short = long
    short.completedAt = monday - 71
    expect(check(monday, [short], reply) == nil, "no short tasks")
    var future = long
    future.completedAt = monday + 1
    expect(check(monday, [future], reply) == nil, "reply after cutoff")
    let focused = [long, event(58), event(30)]
    expect(check(monday, focused, reply) == nil, "auto quiet during sustained focus")
    expect(
      check(monday, focused, ["focus": false, "longTask": true])?.kind == .longTask,
      "disable focus rule")
    let switching = [long, event(58, topic: "B"), event(33), event(19, topic: "B")]
    expect(check(monday, switching, reply) == nil, "auto quiet during rapid switching")
    expect(
      check(monday, switching, ["switching": false, "longTask": true])?.kind == .longTask,
      "disable switching rule")
    expect(
      check(monday, focused, ["switching": false, "longTask": true]) == nil,
      "independent quiet rules")
    var overnight = event(39000)
    overnight.completedAt = monday - 20
    expect(check(monday, [overnight], reply)?.kind == .monday, "Monday comes first")
    expect(
      check(monday, [overnight], ["monday": false, "longTask": true])?.kind == .longTask,
      "independent overnight signal")
    // The bell must never suggest a return that the live policy would reject.
    func forecast(
      _ time: Int, _ rows: [Event], _ kinds: Set<ReturnKind> = ReturnKind.defaults,
      presence: Int = 0, prior: Int = 0, paused: Bool = false
    ) -> ReturnPolicy.Outlook? {
      var options = ReminderOptions([:])
      options.enabled = kinds
      let prefs: [String: Any] = ["reminders": options.choices, "quiet": paused]
      let outlook = ReturnPolicy(now: time, events: rows, preferences: prefs)
        .outlook(lastPresence: presence, lastReminder: prior)
      if let outlook {
        let actual = ReturnPolicy(now: outlook.earliest, events: rows, preferences: prefs)
          .decide(lastPresence: presence, lastReminder: prior)
        expect(
          outlook.earliest >= time && outlook.earliest - presence >= 45
            && actual?.kind == outlook.kind, "outlook agrees with return policy: \(outlook.kind)")
      }
      return outlook
    }
    let week = forecast(monday, [overnight], presence: monday)
    expect(
      week?.kind == .monday && week?.earliest == monday + 45 && week?.topic == "A",
      "next return before first Monday prompt")
    let noon = monday + 3 * 3600
    let lunch = forecast(noon, [event(-10200)], presence: noon - 300)
    expect(lunch?.kind == .afternoon && lunch?.earliest == noon + 2400, "lunch break at 12:40")
    let afterLunch = forecast(noon + 10800, [event(60)], prior: noon + 9000)
    expect(
      afterLunch?.kind == .resumed && afterLunch?.earliest == noon + 14400,
      "cooldown runs through the end of the lunch window")
    let next = forecast(evening + 10800, [event(60)])
    expect(
      next?.kind == .morning && next?.earliest == monday + 21 * 3600,
      "nothing before tomorrow at 06:00")
    let mondayOnly = forecast(monday, [event(0)], [.monday])
    expect(mondayOnly?.earliest == monday + 7 * 86400 - 10800, "next Monday after first prompt")
    let noLastWeek = forecast(monday, [event(8 * 86400)], [.monday])
    expect(
      noLastWeek?.topic == nil && noLastWeek?.noLastWeek == true,
      "do not name an older topic as last week's work")
    expect(forecast(monday, [event(0)], [.evening])?.earliest == evening, "evening with activity")
    expect(forecast(monday, [overnight], [.evening]) == nil, "no empty evening predicted")
    expect(forecast(monday, [overnight], paused: true) == nil, "no forecast during pause")
    expect(forecast(monday, [overnight], []) == nil, "no forecast with all disabled")
    expect(forecast(monday, []) == nil, "no estimate before first activity")
    expect(
      forecast(monday, [long, event(15, topic: "B")], [.longTask])?.topic == "A",
      "use matched long task rather than latest activity")
    expect(
      forecast(monday, [older, newPrompt], [.reopened])?.kind == .reopened,
      "return to a chat")
    expect(
      forecast(monday, [older, another], [.related])?.kind == .related,
      "return to a topic in a new chat")
    expect(forecast(monday, focused, [.longTask])?.earliest == long.t + 1201, "after focus expires")
    expect(
      forecast(monday, switching, [.longTask])?.earliest == long.t + 1201,
      "after rapid switches expire")
    expect(forecast(monday + 5400, [long], [.longTask]) == nil, "no stale signals")
    expect(forecast(monday, [short], [.longTask]) == nil, "no invented long task")
    expect(
      ReturnPolicy(
        now: monday, events: [older, newPrompt],
        preferences: ["reminders": back, "muted": [[hidden, ["until": 0]] as [Any]]]
      )
      .outlook(lastPresence: 0, lastReminder: 0) == nil, "do not expose hidden topics")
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
    expect(
      try reader.read(now: t + 1000).entries.first?.completedAt == nil,
      "interrupted turn has no completion")
    try exec(
      history,
      """
      UPDATE thread_turns SET status='completed',completed_at=\(t+670),final_agent_item_id='absent' WHERE turn_id='one';
      """)
    expect(
      try reader.read(now: t + 1000).entries.first?.completedAt == nil, "missing final message")
    try exec(
      history,
      """
      UPDATE thread_turns SET final_agent_item_id='final' WHERE turn_id='one';
      UPDATE thread_items SET created_at_ms=\((t+669)*1000),item_json='{"phase":"final_answer","text":"这是长任务完成后的测试回答。"}' WHERE item_id='final';
      """)
    expect(
      try reader.read(now: t + 669).entries.first?.completedAt == nil,
      "turn still running at cutoff")
    let done = try reader.read(now: t + 1000).entries
    expect(
      done.first?.completedAt == t + 670 && done.compactMap(\.completedAt).count == 1,
      "reply belongs only to the leading prompt")
    expect(
      check(t + 1000, done, reply)?.uid == done.first?.recordID, "matched long task in local index")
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
