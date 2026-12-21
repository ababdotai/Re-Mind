import AppKit
import WebKit

@main
final class ReMindApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler,
  WKNavigationDelegate, NSMenuDelegate
{
  private static let shared = ReMindApp()
  var window: NSWindow!
  var web: WKWebView!
  var store: JournalStore!
  var reader: CodexReader!
  var catalog: RecapCatalog?
  var statusItem: NSStatusItem!
  let statusMenu = NSMenu()
  var openingInstant = false
  var queuedInstant: [String: String]?
  var reminderOptions: ReminderOptions { ReminderOptions(store.preferences) }
  var snapshot: Snapshot?
  var reading = false
  var initialWarning: [String: String]?
  var compiledSummary: [String: String] = [:]
  var pending: Reminder?
  var lastPresence = 0
  var lastPrompt = 0
  var requestedPublish = false
  var onRead: [() -> Void] = []
  var lastDisplay = 0
  var publishing = false
  var pageReady = false
  var queuedSelection: String?
  var queuedRecap: String?
  var dirty = false
  let queue = DispatchQueue(label: "local.mindmap.reader", qos: .userInitiated)
  var now: Int {
    #if QA
      if let t = Int(ProcessInfo.processInfo.environment["MM_QA_NOW"] ?? "") { return t }
    #endif
    return Int(Date().timeIntervalSince1970)
  }
  var quiet: Bool { reminderOptions.quiet }

  var english: Bool {
    if let stored = store?.preferences["language"] as? String { return stored == "en" }
    #if QA
      return false
    #else
      // Preserve the original language for existing journals.
      return store?.preferences.isEmpty != false
        && Locale.preferredLanguages.first?.hasPrefix("en") == true
    #endif
  }
  private func ui(_ zh: String, _ en: String) -> String { english ? en : zh }

  static func main() {
    let app = NSApplication.shared
    app.delegate = shared
    app.setActivationPolicy(.regular)
    app.run()
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    let fm = FileManager.default
    let root = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
    let legacy = root.appendingPathComponent("MindMap", isDirectory: true)
    var support = root.appendingPathComponent("ReMind", isDirectory: true)
    // Continue reading an existing journal in place. Fresh installs use the new name.
    if !fm.fileExists(atPath: support.path)
      && ["preferences.json", "history.json"].contains(where: {
        fm.fileExists(atPath: legacy.appendingPathComponent($0).path)
      })
    {
      support = legacy
    }
    #if QA
      guard let dir = ProcessInfo.processInfo.environment["MM_QA_DIR"], !dir.isEmpty else {
        NSApp.terminate(nil)
        return
      }
      support = URL(fileURLWithPath: dir)
    #endif
    do { store = try JournalStore(base: support) } catch {
      let box = NSAlert()
      box.messageText = ui(
        "Re:Mind 无法访问应用数据目录。", "Re:Mind cannot access its application data folder.")
      box.informativeText = support.path
      box.runModal()
      NSApp.terminate(nil)
      return
    }
    var imported = Import.empty
    do { imported = try store.readImport() } catch {
      initialWarning = [
        "zh": "历史导入文件读取失败，已改用 Codex 本地记录。",
        "en": "Could not read the import. Using local Codex history.",
      ]
    }
    let annotations = support.appendingPathComponent("recap-notes.json")
    if fm.fileExists(atPath: annotations.path) {
      do {
        catalog = try JSONDecoder().decode(RecapCatalog.self, from: Data(contentsOf: annotations))
      } catch {
        initialWarning = [
          "zh": "任务笔记未能读取，本次按会话记录自动归类。",
          "en": "Could not read task notes. Grouping by conversation instead.",
        ]
      }
    }
    var source = fm.homeDirectoryForCurrentUser.appendingPathComponent(".codex")
    #if QA
      if let path = ProcessInfo.processInfo.environment["MM_QA_SOURCE"] {
        source = URL(fileURLWithPath: path)
      }
    #endif
    reader = CodexReader(directory: source, imported: imported)
    lastPrompt = UserDefaults.standard.integer(forKey: "lastPrompt")
    configureMenu()
    configureStatusItem()
    let config = WKWebViewConfiguration()
    // Seed only appearance, never journal content, before the first data read.
    let appearance =
      "window.reMindAppearance = {language:'" + (english ? "en" : "zh") + "', dark:"
      + String(store.preferences["dark"] as? Bool ?? false) + "}"
    config.userContentController.addUserScript(
      WKUserScript(source: appearance, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    config.userContentController.add(self, name: "journal")
    config.websiteDataStore = .nonPersistent()
    config.preferences.javaScriptCanOpenWindowsAutomatically = false
    web = WKWebView(frame: .zero, configuration: config)
    web.navigationDelegate = self
    let rect = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1360, height: 900)
    let size = NSSize(width: min(rect.width - 48, 1320), height: min(rect.height - 66, 880))
    window = NSWindow(
      contentRect: NSRect(origin: .zero, size: size),
      styleMask: [.titled, .closable, .resizable, .miniaturizable, .fullSizeContentView],
      backing: .buffered, defer: false)
    window.title = "Re:Mind"
    window.titlebarAppearsTransparent = true
    window.titleVisibility = .hidden
    window.isReleasedWhenClosed = false
    window.contentMinSize = NSSize(width: 890, height: 690)
    let bg = NSView()
    window.contentView = bg
    bg.addSubview(web)
    web.translatesAutoresizingMaskIntoConstraints = false
    NSLayoutConstraint.activate([
      web.topAnchor.constraint(equalTo: bg.safeAreaLayoutGuide.topAnchor),
      web.bottomAnchor.constraint(equalTo: bg.bottomAnchor),
      web.leadingAnchor.constraint(equalTo: bg.leadingAnchor),
      web.trailingAnchor.constraint(equalTo: bg.trailingAnchor),
    ])
    window.center()
    _ = window.setFrameAutosaveName("ReMindWindow")
    window.delegate = self
    applyPaper()
    let file = Bundle.main.resourceURL!.appendingPathComponent("Web/index.html")
    web.loadFileURL(file, allowingReadAccessTo: file.deletingLastPathComponent())
    let nc = NSWorkspace.shared.notificationCenter
    nc.addObserver(
      self, selector: #selector(appChanged(_:)),
      name: NSWorkspace.didActivateApplicationNotification, object: nil)
    nc.addObserver(
      self, selector: #selector(woke), name: NSWorkspace.didWakeNotification, object: nil)
    nc.addObserver(
      self, selector: #selector(woke), name: NSWorkspace.sessionDidBecomeActiveNotification,
      object: nil)
    lastPresence = now
    openJournal()
  }
  func applyPaper() {
    let dark = store.preferences["dark"] as? Bool ?? false
    window.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
    window.backgroundColor =
      dark
      ? NSColor(calibratedRed: 0.129, green: 0.141, blue: 0.129, alpha: 1)
      : NSColor(calibratedRed: 0.98, green: 0.977, blue: 0.95, alpha: 1)
    web.underPageBackgroundColor = window.backgroundColor
  }
  func configureMenu() {
    let bar = NSMenu()
    func section(_ title: String) -> NSMenu {
      let item = NSMenuItem()
      let menu = NSMenu(title: title)
      item.submenu = menu
      bar.addItem(item)
      return menu
    }
    let app = section("Re:Mind")
    app.addItem(withTitle: ui("设置…", "Settings…"), action: #selector(settings), keyEquivalent: ",")
      .target = self
    app.addItem(.separator())
    app.addItem(
      withTitle: ui("隐藏 Re:Mind", "Hide Re:Mind"), action: #selector(NSApplication.hide(_:)),
      keyEquivalent: "h")
    app.addItem(
      withTitle: ui("退出 Re:Mind", "Quit Re:Mind"), action: #selector(NSApplication.terminate(_:)),
      keyEquivalent: "q")
    let file = section(ui("文件", "File"))
    file.addItem(
      withTitle: ui("立即回顾", "Recap Now"), action: #selector(openInstant), keyEquivalent: "r"
    ).target =
      self
    file.addItem(
      withTitle: ui("打开对话回顾", "Open Recap"), action: #selector(openRecap), keyEquivalent: "o"
    ).target =
      self
    let reload = file.addItem(
      withTitle: ui("刷新本地记录", "Refresh Local Entries"), action: #selector(manualRefresh),
      keyEquivalent: "r")
    reload.keyEquivalentModifierMask = [.command, .shift]
    reload.target = self
    file.addItem(
      withTitle: ui("主动提醒…", "Reminders…"), action: #selector(showReminders), keyEquivalent: ""
    ).target =
      self
    file.addItem(
      withTitle: ui("关闭窗口", "Close Window"), action: #selector(NSWindow.performClose(_:)),
      keyEquivalent: "w")
    let edit = section(ui("编辑", "Edit"))
    for (name, selector, key) in [
      (ui("撤销", "Undo"), "undo:", "z"), (ui("重做", "Redo"), "redo:", "Z"),
      (ui("剪切", "Cut"), "cut:", "x"), (ui("复制", "Copy"), "copy:", "c"),
      (ui("粘贴", "Paste"), "paste:", "v"), (ui("全选", "Select All"), "selectAll:", "a"),
    ] {
      edit.addItem(withTitle: name, action: Selector(selector), keyEquivalent: key)
    }
    edit.addItem(
      withTitle: ui("查找话题与任务", "Find Topics and Tasks"), action: #selector(search),
      keyEquivalent: "k"
    ).target = self
    let windows = section(ui("窗口", "Window"))
    windows.addItem(
      withTitle: ui("最小化", "Minimize"), action: #selector(NSWindow.performMiniaturize(_:)),
      keyEquivalent: "m")
    windows.addItem(
      withTitle: ui("缩放", "Zoom"), action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
    NSApp.windowsMenu = windows
    NSApp.mainMenu = bar
  }
  func configureStatusItem() {
    statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    statusMenu.delegate = self
    statusItem.button?.target = self
    statusItem.button?.action = #selector(statusPressed(_:))
    statusItem.button?.sendAction(on: [.leftMouseUp, .rightMouseUp])
    statusItem.button?.imagePosition = .imageLeading
    if let url = Bundle.main.url(
      forResource: "signature-template", withExtension: "svg", subdirectory: "Web"),
      let mark = NSImage(contentsOf: url)
    {
      mark.size = NSSize(width: 18, height: 18)
      mark.isTemplate = true
      statusItem.button?.image = mark
    }
    updateBadge()
  }
  func updateBadge() {
    statusItem.button?.toolTip = ui(
      "Re:Mind · 单击立即回顾，右键打开菜单", "Re:Mind · Click for a recap or right-click for the menu")
    // The dot is part of the signature. A pending recap adds a short label.
    let fallback = statusItem.button?.image == nil ? "Re:Mind" : ""
    statusItem.button?.title = pending.map { " " + $0.kind.badge(english: english) } ?? fallback
    statusItem.button?.setAccessibilityLabel(
      pending.map { "Re:Mind · " + $0.kind.badge(english: english) }
        ?? ui("Re:Mind · 立即回顾", "Re:Mind · Recap Now"))
  }
  @objc func statusPressed(_ sender: NSStatusBarButton) {
    let event = NSApp.currentEvent
    if event?.type == .rightMouseUp || event?.modifierFlags.contains(.control) == true
      || event?.modifierFlags.contains(.option) == true
    {
      let y = sender.isFlipped ? sender.bounds.maxY + 3 : sender.bounds.minY - 3
      statusMenu.popUp(positioning: nil, at: NSPoint(x: 0, y: y), in: sender)
    } else {
      openInstant()
    }
  }
  func menuNeedsUpdate(_ menu: NSMenu) {
    if pageReady && !reading && now - (snapshot?.now ?? 0) > 45 { refresh(silent: true) }
    menu.removeAllItems()
    func item(_ title: String, _ action: Selector?, key: String = "") -> NSMenuItem {
      let row = menu.addItem(withTitle: title, action: action, keyEquivalent: key)
      row.target = self
      return row
    }
    _ = item(
      pending?.kind.title(english: english) ?? ui("立即回顾", "Recap Now"), #selector(openInstant))
    _ = item(ui("打开对话回顾", "Open Recap"), #selector(openRecap))
    let mask = store.preferences["mask"] as? Bool ?? false
    if let note = compiledSummary["memo"], !note.isEmpty {
      _ = item(
        mask ? ui("查看上次手记", "View Last Note") : ui("留给自己　", "Note to self · ") + note,
        #selector(openMemo))
    }
    if let last = compiledSummary["latest"], !last.isEmpty {
      _ = item(
        mask ? ui("接着上次的提问", "Resume Last Question") : ui("接着做　", "Resume · ") + last,
        #selector(openLatest))
    }
    if let old = compiledSummary["title"], !old.isEmpty {
      _ = item(
        mask ? ui("看看搁下的探索", "Revisit a Question") : ui("再想想　", "Revisit · ") + old,
        #selector(openCandidate))
    }
    menu.addItem(.separator())
    _ = item(ui("打开时间地图", "Open Time Map"), #selector(openAtlas))
    _ = item(ui("提醒概览…", "Reminder Overview…"), #selector(showReminders))
    _ = item(ui("刷新本地记录", "Refresh Local Entries"), #selector(manualRefresh))
    _ = item(
      quiet ? ui("开启菜单栏提示", "Enable Reminders") : ui("暂停菜单栏提示", "Pause Reminders"),
      #selector(toggleQuiet))
    _ = item(ui("设置…", "Settings…"), #selector(settings))
    menu.addItem(.separator())
    _ = item(ui("退出 Re:Mind", "Quit Re:Mind"), #selector(quit))
  }

  @objc func quit() { NSApp.terminate(nil) }
  @objc func settings() {
    openJournal()
    web.evaluateJavaScript("window.ReMind.settings()")
  }
  @objc func search() {
    openJournal()
    web.evaluateJavaScript("window.ReMind.search()")
  }
  @objc func showReminders() {
    openJournal()
    web.evaluateJavaScript("window.ReMind.reminders()")
  }
  @objc func openInstant() {
    var reason = pending?.request ?? [:]
    if pending != nil { reason["issuedAt"] = String(lastPrompt) }
    openingInstant = true
    openJournal()
    openingInstant = false
    guard pageReady, snapshot != nil, !publishing else {
      queuedInstant = reason
      return
    }
    script("window.ReMind.instant(value.reason, value)", value: reason)
  }
  @objc func openRecap() {
    let kind = pending?.kind.key ?? ""
    openJournal()
    if reading || publishing {
      queuedRecap = kind
      return
    }
    script("window.ReMind.recap(value)", value: kind)
  }
  @objc func openMemo() {
    openJournal()
    web.evaluateJavaScript("window.ReMind.memo()")
  }
  @objc func openAtlas() {
    openJournal()
    web.evaluateJavaScript("window.ReMind.explore()")
  }
  @objc func openCandidate() { select("uid") }
  @objc func openLatest() { select("lastID") }
  func select(_ key: String) {
    let uid = compiledSummary[key] ?? ""
    openJournal()
    if reading || publishing {
      queuedSelection = uid
      return
    }
    script("window.ReMind.openEntry(value)", value: uid)
  }
  @objc func openJournal() {
    guard let window else { return }
    if NSApp.activationPolicy() != .regular { NSApp.setActivationPolicy(.regular) }
    NSApp.activate(ignoringOtherApps: true)
    if window.isMiniaturized { window.deminiaturize(nil) }
    window.makeKeyAndOrderFront(nil)
    pending = nil
    updateBadge()
    if !openingInstant && pageReady && !publishing && (dirty || now - lastDisplay > 45) {
      refresh()
    }
  }
  func windowDidBecomeKey(_ notification: Notification) {
    pending = nil
    updateBadge()
    if !openingInstant && pageReady && !publishing && !reading && (dirty || now - lastDisplay > 45)
    {
      refresh(silent: true)
    }
  }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    if !flag || pending != nil { openRecap() } else { openJournal() }
    return true
  }
  func windowWillClose(_ notification: Notification) {
    web.evaluateJavaScript("window.ReMind.pause()")
    NSApp.setActivationPolicy(.accessory)
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
  @objc func toggleQuiet() {
    var new = store.preferences
    let next = !quiet
    new["quiet"] = next
    var options = reminderOptions
    if !next && options.enabled.isEmpty {
      options.enabled = ReturnKind.defaults
      new["reminders"] = options.choices
    }
    do {
      try store.save(new)
      pending = nil
      updateBadge()
      script("window.ReMind.setQuiet(value)", value: next)
    } catch {
      notice(ui("未能写入本地偏好，请检查目录权限。", "Could not save preferences. Check folder permissions."))
    }
  }
  @objc func appChanged(_ event: Notification) {
    guard let app = event.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
    else { return }
    // Do not store app usage. Only returning to the source app matters.
    if app.bundleIdentifier == "com.openai.codex" || app.localizedName == "Codex" { checkReturn() }
  }
  @objc func woke() { checkReturn() }
  func checkReturn() {
    guard pageReady, now - lastPresence >= ReturnPolicy.returnDebounce else { return }
    let prior = lastPresence
    lastPresence = now
    refresh(silent: true) { [weak self] in
      guard let self, let snap = self.snapshot, snap.now >= self.lastPresence,
        !self.window.isKeyWindow || !NSApp.isActive
      else {
        return
      }
      let policy = ReturnPolicy(
        now: self.now, events: snap.entries, preferences: self.store.preferences)
      if let reminder = policy.decide(lastPresence: prior, lastReminder: self.lastPrompt) {
        self.lastPrompt = self.now
        UserDefaults.standard.set(self.lastPrompt, forKey: "lastPrompt")
        self.pending = reminder
        self.updateBadge()
      }
    }
  }
  // Opening the bell is a read-only estimate. Don't consume a reminder,
  // advance the last-return time, publish a new page or disturb a draft.
  func readOutlook(_ ticket: Int) {
    let cutoff = now
    let cached = snapshot.flatMap { $0.now == cutoff && $0.warning == nil ? $0.entries : nil }
    let prior = lastPresence
    let reminder = lastPrompt
    let preferences = store.preferences
    queue.async { [weak self] in
      guard let self else { return }
      var result: [String: Any] = ["ticket": ticket, "now": cutoff]
      do {
        let entries = try cached ?? self.reader.read(now: cutoff).entries
        let policy = ReturnPolicy(now: cutoff, events: entries, preferences: preferences)
        if let plan = policy.outlook(lastPresence: prior, lastReminder: reminder) {
          result["reason"] = plan.kind.key
          result["earliest"] = plan.earliest
          if plan.noLastWeek { result["noLastWeek"] = true }
          if preferences["mask"] as? Bool != true { result["topic"] = plan.topic }
        } else {
          result["empty"] = entries.isEmpty
        }
      } catch {
        result["unavailable"] = true
      }
      DispatchQueue.main.async { [weak self, result] in
        self?.script("window.ReMind.outlook(value)", value: result)
      }
    }
  }

  // A quick read runs on the same serial, read-only connection path.
  // It does not force a redraw of a calendar, map or unsent draft.
  func readInstant(_ ticket: Int, preview: ReturnKind?) {
    let cutoff = now
    queue.async { [weak self] in
      guard let self else { return }
      let result = Result { try self.reader.read(now: cutoff) }
      DispatchQueue.main.async {
        var message: [String: Any] = ["ticket": ticket]
        switch result {
        case .success(var snap):
          snap.catalog = self.catalog
          snap.warning = self.initialWarning ?? self.store.fileWarning
          if let data = try? JSONEncoder().encode(snap),
            let encoded = try? JSONSerialization.jsonObject(with: data)
          {
            self.snapshot = snap
            self.dirty = true
            message["snapshot"] = encoded
            if let preview {
              let policy = ReturnPolicy(
                now: snap.now, events: snap.entries, preferences: self.store.preferences)
              message["match"] = policy.preview(preview)?.request
            }
          } else {
            message["warning"] = [
              "zh": "本次回顾未能载入，显示上次的记录。",
              "en": "Could not load this recap. Showing the previous entries.",
            ]
          }
        case .failure(let error):
          message["warning"] = LocalError.warning(
            error, "显示上次的记录。", "Showing the previous entries.")
        }
        self.script("window.ReMind.deliverInstant(value)", value: message)
      }
    }
  }
  @objc func manualRefresh() { refresh(audit: true) }
  func refresh(silent: Bool = false, audit: Bool = false, after: (() -> Void)? = nil) {
    if let after { onRead.append(after) }
    if !silent { requestedPublish = true }
    if reading { return }
    reading = true
    let cutoff = now
    queue.async { [weak self] in
      guard let self else { return }
      let result = Result { try self.reader.read(now: cutoff, audit: audit) }
      DispatchQueue.main.async { [self] in
        self.reading = false
        let forced = self.requestedPublish
        self.requestedPublish = false
        let callbacks = self.onRead
        self.onRead = []
        switch result {
        case .failure(let error):
          if self.snapshot == nil {
            self.snapshot = Snapshot(
              now: cutoff, entries: [], stories: [],
              warning: LocalError.warning(
                error, "保留历史归类，暂不计入统计。", "Kept previous labels and excluded them from the counts."))
            self.publish()
          } else {
            self.snapshot?.warning = LocalError.warning(
              error, "暂时保留上次的回顾。", "Showing your previous recap.")
            if forced || self.queuedSelection != nil || self.queuedRecap != nil {
              self.publish()
            } else {
              self.notice(LocalError.warning(error, "暂时保留上次的回顾。", "Showing your previous recap."))
            }
          }
        case .success(var snap):
          snap.warning = self.initialWarning ?? self.store.fileWarning
          snap.catalog = self.catalog
          self.snapshot = snap
          // Never replace a draft, a note being edited, or a replay during a passive read.
          if forced || !self.window.isVisible || self.queuedSelection != nil
            || self.queuedRecap != nil
          {
            self.publish(passive: !forced)
          } else {
            self.dirty = true
            self.web.evaluateJavaScript("window.ReMind.mayRefresh()") { [weak self] ready, _ in
              guard let self, self.dirty else { return }
              if ready as? Bool == true {
                self.publish(passive: true)
              } else {
                self.web.evaluateJavaScript("window.ReMind.pending()")
              }
            }
          }
          for callback in callbacks { callback() }
        }
      }
    }
  }
  func publish(passive: Bool = false) {
    guard let snapshot else { return }
    dirty = false
    publishing = true
    lastDisplay = snapshot.now
    do {
      var package =
        try JSONSerialization.jsonObject(with: JSONEncoder().encode(snapshot)) as! [String: Any]
      var prefs = store.preferences
      prefs["language"] = english ? "en" : "zh"
      prefs["reminders"] = reminderOptions.choices
      package["preferences"] = prefs
      package["passive"] = passive
      script("window.ReMind.load(value)", value: package)
    } catch {
      publishing = false
      notice(ui("本地数据打包失败。", "Could not prepare local entries."))
    }
  }
  func notice(_ text: Any) { script("window.ReMind.notice(value)", value: text) }
  func script(_ code: String, value: Any) {
    web.callAsyncJavaScript(code, arguments: ["value": value], in: nil, in: .page) { result in
      if case .failure(let error) = result {
        NSLog("Re:Mind presentation error: %@", error.localizedDescription)
      }
    }
  }
  func userContentController(_ ctrl: WKUserContentController, didReceive message: WKScriptMessage) {
    guard message.frameInfo.isMainFrame, message.webView === web,
      let obj = message.body as? [String: Any], let cmd = obj["cmd"] as? String
    else { return }
    switch cmd {
    case "ready":
      pageReady = true
      refresh()
    case "refresh": refresh(audit: true)
    case "outlook":
      if let ticket = obj["ticket"] as? Int { readOutlook(ticket) }
    case "instant":
      if let ticket = obj["ticket"] as? Int {
        readInstant(
          ticket, preview: (obj["preview"] as? String).flatMap(ReturnKind.init(rawValue:)))
      }
    case "instantDisplayed":
      if let shown = obj["time"] as? Int, shown == snapshot?.now {
        dirty = false
        lastDisplay = shown
      }
    case "summary":
      publishing = false
      compiledSummary = obj.compactMapValues { $0 as? String }
      if let kind = queuedInstant {
        queuedInstant = nil
        script("window.ReMind.instant(value.reason, value)", value: kind)
      }
      if let kind = queuedRecap {
        queuedRecap = nil
        script("window.ReMind.recap(value)", value: kind)
      }
      if let uid = queuedSelection {
        queuedSelection = nil
        script("window.ReMind.openEntry(value)", value: uid)
      }
      #if QA
        runChecksOnce()
      #endif
    case "reply":
      guard let uid = obj["uid"] as? String, let ticket = obj["ticket"] as? Int,
        let event = snapshot?.entries.first(where: { ($0.uid ?? $0.id + "-" + String($0.t)) == uid }
        )
      else { return }
      let until = min(now, obj["until"] as? Int ?? now)
      queue.async { [weak self] in
        guard let self else { return }
        let result = try? self.reader.reply(for: event, now: until)
        var response: [String: Any] = ["ticket": ticket, "status": result?.status ?? "missing"]
        if let text = result?.text { response["text"] = text }
        if let end = result?.occurred { response["time"] = end }
        DispatchQueue.main.async { [self, response] in
          self.script("window.ReMind.reply(value)", value: response)
        }
      }
    case "save":
      guard let state = obj["prefs"] as? [String: Any] else { return }
      let priorLanguage = english
      let priorDark = store.preferences["dark"] as? Bool ?? false
      do { try store.save(state) } catch {
        notice(
          ui("偏好未能写入磁盘，请检查本地状态文件。", "Could not save preferences. Check the local preferences file.")
        )
      }
      // The store keeps changes in memory even if the file is read-only.
      if (store.preferences["dark"] as? Bool ?? false) != priorDark { applyPaper() }
      if priorLanguage != english { configureMenu() }
      if quiet || pending.map({ !reminderOptions.enabled.contains($0.kind) }) == true {
        pending = nil
      }
      updateBadge()
    default: break
    }
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    pageReady = false
    publishing = false
    webView.reload()
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url else {
      decisionHandler(.cancel)
      return
    }
    if url.isFileURL,
      url.standardizedFileURL
        == Bundle.main.resourceURL!.appendingPathComponent("Web/index.html").standardizedFileURL
    {
      decisionHandler(.allow)
      return
    }
    if action.navigationType == .linkActivated, url.scheme == "codex", url.host == "threads",
      url.pathComponents.count == 2, let id = UUID(uuidString: url.lastPathComponent),
      let target = URL(string: "codex://threads/" + id.uuidString.lowercased())
    {
      #if QA
        // Do not launch an external app during an integration check.
        try? target.absoluteString.write(
          to: store.base.appendingPathComponent("handoff.txt"), atomically: true, encoding: .utf8)
      #else
        if !NSWorkspace.shared.open(target) {
          notice(ui("无法打开 Codex 原会话。", "Could not open the original Codex chat."))
        }
      #endif
    }
    decisionHandler(.cancel)
  }
}
