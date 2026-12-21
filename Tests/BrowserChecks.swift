import AppKit
import WebKit

// Only linked into ReMind-QA. The state path is deliberately separate from the user's.
private var checked = false
private let probeNote = "仅供本次验收的旁注"
private var results = [String]()

extension ReMindApp {
  func endCheck(_ error: String? = nil) {
    let report = (error.map { "FAIL " + $0 } ?? "PASS") + " · " + results.joined(separator: " | ")
    print(report)
    try? report.write(
      to: store.base.appendingPathComponent("check.txt"), atomically: true, encoding: .utf8)
    NSApp.terminate(nil)
  }
  func later(_ ms: Int = 250, run: @escaping () -> Void) {
    DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(ms), execute: run)
  }
  func verifyJS(_ code: String, done: @escaping () -> Void) {
    let header = """
      const get=id=>document.getElementById(id)
      const push=id=>get(id).click()
      const assert=(v,s)=>{if(!v)throw Error(s)}
      const press=q=>document.querySelector(q).click()
      """
    web.callAsyncJavaScript(
      header + "\n" + code,
      arguments: [
        "previous": ProcessInfo.processInfo.environment["MM_QA_REOPEN"] == "1", "memo": probeNote,
        "fixture": ProcessInfo.processInfo.environment["MM_QA_SOURCE"] != nil,
      ], in: nil, in: .page
    ) { result in
      switch result {
      case .failure(let error): self.endCheck(String(describing: error))
      case .success(let val):
        if let str = val as? String { results.append(str) }
        done()
      }
    }
  }
  func shoot(_ file: String, done: @escaping () -> Void) {
    web.takeSnapshot(with: nil) { image, _ in
      guard let image, let data = image.tiffRepresentation, let rep = NSBitmapImageRep(data: data),
        let bytes = rep.representation(using: .png, properties: [:])
      else {
        self.endCheck("snapshot")
        return
      }
      do { try bytes.write(to: self.store.base.appendingPathComponent(file)) } catch {
        self.endCheck("snapshot path")
        return
      }
      done()
    }
  }
  func tapMenu(_ action: Selector) -> Bool {
    let menu = statusMenu
    menuNeedsUpdate(menu)
    menu.update()
    guard let i = menu.items.firstIndex(where: { $0.action == action }), menu.items[i].isEnabled
    else { return false }
    menu.performActionForItem(at: i)
    return true
  }
  // Optional, private captures before the first test mutation. Deliberately
  // writes only to the explicitly configured QA directory.
  func tour(_ step: Int = 0) {
    let steps = [
      ("home.png", "push('home')"),
      ("instant.png", "push('recapNow')"),
      ("reminders.png", "push('closeQuick');push('moment')"),
      ("morning.png", "push('manageReminders');press('.previewMoment')"),
      ("settings.png", "push('closeQuick');push('close');push('settings')"),
      ("today.png", "push('close');press('[data-period= today]')"),
      ("week.png", "press('[data-period= previous]')"),
      ("expanded.png", "press('[data-row]')"),
      ("task.png", "press('[data-subtask]')"),
      ("tasks.png", "push('close');push('byTask')"),
      ("return.png", "push('byTopic');push('resumeQuestion')"),
      ("compare.png", "push('close');press('[data-page=\"time\"]');push('compare')"),
      ("topics.png", "push('home');press('[data-page=\"map\"]')"),
      ("annual.png", "press('[data-page=\"log\"]');press('#logperiods [data-days=\"365\"]')"),
    ]
    guard step < steps.count else {
      results.append("tour")
      endCheck()
      return
    }
    let (file, click) = steps[step]
    verifyJS(click + ";return true") {
      self.later(425) {
        self.shoot(file) { self.tour(step + 1) }
      }
    }
  }
  // Exercise each choice via Settings, both as a preview and after a
  // simulated return. A newer, unrelated prompt is always present.
  func checkReminderChoices(_ step: Int = 0) {
    let cases: [(ReturnKind, String, String, String)] = [
      (.reopened, "旧潮位", "新潮位", "潮汐"),
      (.related, "旧站名", "新站名", "车站"),
      (.longTask, "核对长路线", "", "步行"),
      (.evening, "再选一支笔", "", "给明天"),
    ]
    guard step < cases.count else {
      endCheck()
      return
    }
    let (kind, first, follow, subject) = cases[step]
    lastPresence = now - 300
    lastPrompt = 0
    let check = """
      assert(get('quick').open && get('quickTitle').textContent==='\(kind.title(english:false))','wrong recap')
      assert(document.querySelector('.quickLead h3')?.textContent==='\(first)','wrong prompt')
      assert(!get('quickFoot').hidden && !get('quickRead').disabled, 'missing read button')
      assert(get('quickReply')?.innerText.includes('\(first)的测试回复'),'wrong reply')
      if ('\(follow)') assert(document.querySelector('.quickOld h3')?.innerText==='\(follow)','wrong pair')
      """
    verifyJS(
      """
      push('settings')
      for(const input of all('[data-moment-toggle]:checked')) input.click()
      assert(!get('momentToggle').checked && !selectedMoments(),'no selection')
      push('rule-\(kind.key)')
      assert(get('momentToggle').checked && selectedMoments()===1,'select a single moment')
      get('rule-\(kind.key)').parentElement.querySelector('.previewMoment').click()
      """
    ) {
      self.later(480) {
        self.verifyJS(
          check + """
            \n if ('\(kind.key)'==='longTask') {
              const before=JSON.stringify(prefs)
              push('quickRead')
              assert(get('quickRead').classList.contains('checked'),'preview tick')
              for(let i=0;i<80&&get('quick').open;i++) await new Promise(resolve=>setTimeout(resolve,25))
              assert(!get('quick').open && JSON.stringify(prefs)===before,'preview wrote a receipt')
            } else push('closeQuick')
            assert(get('modal').open && get('rule-\(kind.key)').checked,'return from preview')
            push('close');push('moment')
            for(let i=0;i<60&&get('outlookBody').getAttribute('aria-busy')==='true';i++)
              await new Promise(resolve=>setTimeout(resolve,25))
            assert(!get('reminderPopover').hidden && get('outlookBody').getAttribute('aria-busy')==='false' &&
              get('outlookSummary').innerText.includes('\(subject)'), 'outlook \(kind.key)')
            push('moment')
            """
        ) {
          guard self.pending == nil, self.lastPrompt == 0, self.lastPresence == self.now - 300
          else {
            self.endCheck("checking the outlook consumed a reminder")
            return
          }
          guard self.reminderOptions.enabled == [kind] else {
            self.endCheck("switch did not reach native layer")
            return
          }
          self.window.performClose(nil)
          self.checkReturn()
          self.later(410) {
            guard self.pending?.kind == kind,
              self.statusItem.button?.title == " " + kind.badge(english: false)
            else {
              self.endCheck("badge " + kind.key)
              return
            }
            self.statusItem.button?.performClick(nil)
            self.later(520) {
              let action =
                kind == .evening
                ? """
                push('quickNote')
                assert(page==='log' && viewedDay===day(clockNow) && document.activeElement===get('noteEditor'),'today note')
                """ : "push('closeQuick')"
              self.verifyJS(
                check + "\n" + action + "\nreturn '\(kind.key) preview, outlook and menu bar'"
              ) {
                self.checkReminderChoices(step + 1)
              }
            }
          }
        }
      }
    }
  }

  func runChecksOnce() {
    if checked { return }
    checked = true
    guard let mark = statusItem.button?.image, mark.isTemplate,
      mark.size == NSSize(width: 18, height: 18)
    else {
      endCheck("menu bar signature")
      return
    }
    later(550) {
      if ProcessInfo.processInfo.environment["MM_QA_TOUR"] == "1" {
        self.tour()
        return
      }
      if ProcessInfo.processInfo.environment["MM_QA_REMINDERS"] == "1" {
        self.checkReminderChoices()
        return
      }
      let reopening = ProcessInfo.processInfo.environment["MM_QA_REOPEN"] == "1"
      guard self.english == reopening,
        self.window.appearance?.name == (reopening ? .darkAqua : .aqua)
      else {
        self.endCheck("native language or appearance not restored")
        return
      }
      self.shoot("window.png") {
        self.verifyJS(
          """
          assert(english===previous && dark()===previous,'web preferences on launch')
          if(previous){
            assert(get('periodTitle').textContent==='Last week','English on reopen')
            push('languageSwitch');push('themeSwitch')
          }
          assert(!get('recapHome').hidden&&get('space').hidden,'recap not first')
          const signature = get('home').querySelector('img')
          assert(signature && signature.naturalWidth>0 && signature.src.endsWith('/signature-color.svg'),'app signature')
          assert(get('periodTitle').textContent==='上周回顾','Monday period')
          assert(+get('topicTotal').textContent&&+get('taskTotal').textContent,'missing tasks')
          press('[data-row]');press('[data-subtask]')
          assert(get('taskReturn')&&get('detailReply')&&get('taskEvidence'),'missing detail')
          push('taskReturn');assert(get('copyText').value.length>10,'task handoff');push('close')
          push('byTask');press('[data-row]')
          assert(get('taskReturn'),'direct detail');push('close');push('byTopic')
          assert(document.querySelectorAll('#pages button').length===4,'navigation')
          assert(document.querySelectorAll('[data-period]').length===7,'time ranges')
          assert(get('resumeLine').querySelector('a'),'direct open')
          push('settings')
          const rule=k=>get('rule-'+k)
          assert(!get('darkToggle') && !get('modal').innerText.includes('深色纸面'),'duplicate dark setting')
          assert(get('momentToggle') && all('[data-moment-toggle]').length===8 &&
            all('[data-quiet-rule]').length===2 && all('.previewMoment').length===8, 'all moments in settings')
          assert(get('momentToggle').checked===!previous,'master restored')
          assert(rule('afternoon').checked===!previous && rule('evening').checked===previous &&
            rule('focus').checked===!previous && rule('switching').checked, 'individual choices restored')
          rule('afternoon').click();rule('evening').click();rule('focus').click()
          push('momentToggle');push('momentToggle')
          push('close');push('moment')
          assert(!get('modal').open&&!get('reminderPopover').hidden&&!get('reminderPopover').querySelector('input'),'nonmodal bell')
          push('manageReminders')
          assert(get('modal').open&&!get('reminderPanel').hidden && get('reminderPopover').hidden, 'manage timings')
          assert(rule('afternoon').checked===previous && rule('evening').checked===!previous &&
            rule('focus').checked===previous && get('momentToggle').checked===!previous, 'both entries agree')
          rule('related').click()
          push('close');push('settings')
          assert(rule('related').checked===!previous, 'reminder to settings')
          push('close')
          press('[data-page="time"]')
          assert(mapRange==='previous'&&end===today&&start===today-7*DAY,'same calendar week')
          assert(get('routeSheet').querySelectorAll('[data-stop]').length>0,'no map')
          assert(!get('modal').open,'dialog at launch')
          assert(get('compare'),'missing compare')
          const s=get('periodStat').textContent+' · '+get('quoteLine').textContent
          push('compare')
          assert(get('quoteLine').textContent.includes('相隔')&&document.querySelectorAll('.circled').length>=2,'compare')
          return s
          """
        ) {
          self.later(330) {
            self.shoot("compare.png") { self.pageChecks() }
          }
        }
      }
    }
  }
  func pageChecks() {
    verifyJS(
      """
      push('resetRoute')
      push('tPrev');push('tNext')
      press('[data-page="map"]')
      assert(get('dots').querySelector('button.part'),'topic map')
      push('plus');assert(get('zoom').textContent==='120%','zoom');push('fit')
      press('[data-page="log"]')
      push('writeMemo')
      assert(document.activeElement===get('noteEditor'),'write memo focus')
      if(previous)assert(get('noteEditor').value===memo,'missing note on reopen')
      get('noteEditor').value=memo
      get('noteEditor').dispatchEvent(new Event('input'))
      press('[data-page="time"]')
      push('themeSwitch');push('themeSwitch');push('settings')
      assert(get('momentToggle').checked===!previous,'quiet not persisted')
      push('close')
      push('find');assert(get('results').textContent.length>0,'search');push('close')
      push('resume');assert(get('copyText').value.length>10,'draft')
      press('#detail a[href^="codex://threads/"]')
      push('close')
      return 'map, compare, draft, search, notes, '+(previous?'reopened':'first run')
      """
    ) {
      self.later {
        guard
          let url = try? String(
            contentsOf: self.store.base.appendingPathComponent("handoff.txt"), encoding: .utf8),
          url.hasPrefix("codex://threads/"), UUID(uuidString: String(url.suffix(36))) != nil
        else {
          self.endCheck("invalid handoff")
          return
        }
        guard self.compiledSummary["memo"] == probeNote else {
          self.endCheck("menu note")
          return
        }
        let was = self.quiet
        guard self.tapMenu(#selector(self.toggleQuiet)), self.quiet != was else {
          self.endCheck("pause")
          return
        }
        self.window.performClose(nil)
        self.later {
          guard !self.window.isVisible, NSApp.activationPolicy() == .accessory else {
            self.endCheck("close")
            return
          }
          if ProcessInfo.processInfo.environment["MM_QA_NOW"] == "1797814800" {
            self.lastPresence = self.now - 86400
            self.lastPrompt = 0
            self.checkReturn()
            self.later(500) {
              guard self.quiet ? self.pending == nil : self.pending?.kind == .monday else {
                self.endCheck("Monday wake")
                return
              }
              results.append(self.quiet ? "quiet on Monday" : "Monday reminder")
              self.returnViaMenu()
            }
          } else {
            self.returnViaMenu()
          }
        }
      }
    }
  }
  func returnViaMenu() {
    if pending == nil {
      pending = Reminder(.monday)
      updateBadge()
    }
    guard tapMenu(#selector(openRecap)), window.isVisible, pending == nil,
      NSApp.activationPolicy() == .regular
    else {
      endCheck("menu reopen")
      return
    }
    later(400) {
      self.verifyJS(
        """
        assert(!get('modal').open&&!get('recapHome').hidden&&get('periodTitle').textContent==='上周回顾','recap')
        assert(get('resumeQuestion')&&get('recapList').children.length,'both return paths')
        assert(!!get('marginNote').querySelector('.memoLine')===(dateNum(latestMemo().at)<=D.cut),'note cutoff')
        return 'menu reopen, badge, recap, question'
        """
      ) {
        self.shoot("recap.png") {
          guard self.tapMenu(#selector(self.openCandidate)) else {
            self.endCheck("candidate selector")
            return
          }
          self.later {
            self.verifyJS(
              """
              assert(get('resume'),'menu candidate')
              assert(get('quoteLine').textContent.includes('相隔'),'related pair via menu')
              return 'candidate'
              """
            ) { self.menuChecks() }
          }
        }
      }
    }
  }
  func menuChecks() {
    guard tapMenu(#selector(openLatest)) else {
      endCheck("last selector")
      return
    }
    later {
      self.verifyJS(
        """
        assert(get('taskReturn')&&get('modal').open,'latest task')
        assert(get('detailReply').querySelector('.oldReply')&&!get('detailReply').textContent.includes('正在核对'),'reply lookup')
        if (fixture) assert(get('detailReply').textContent.includes('虚构的回顾样本')&&get('detailReply').textContent.includes('原回复摘录'),'answer attribution')
        assert(get('detail').querySelector('a').href.endsWith(lastOpen().id),'wrong last thread')
        push('close')
        return 'latest entry, reply'
        """
      ) {
        guard self.tapMenu(#selector(self.openMemo)) else {
          self.endCheck("memo selector")
          return
        }
        self.later {
          self.verifyJS(
            """
            assert(!get('logbook').hidden&&get('noteEditor').value===memo,'menu -> note')
            return 'menu to daily note'
            """
          ) {
            self.checkInstant()
          }
        }
      }
    }
  }
  func checkInstant() {
    window.performClose(nil)
    later {
      // Replay the same notification on the second launch, even when
      // the earlier simulated wake was silenced by the quiet rule.
      self.lastPrompt = self.now
      self.pending = Reminder(.monday)
      self.updateBadge()
      guard self.statusItem.button?.image?.isTemplate == true,
        self.statusItem.button?.title.contains("上周") == true
      else {
        self.endCheck("missing proactive label")
        return
      }
      self.statusItem.button?.performClick(nil)
      self.later(620) {
        guard self.window.isVisible, self.pending == nil else {
          self.endCheck("status click")
          return
        }
        self.verifyJS(
          """
            assert(get('quick').open && get('quickTitle').textContent==='周一开工','one click from status')
            assert(get('quick').getAttribute('aria-busy')==='false','fresh instant snapshot')
            assert(get('quickBody').querySelector('.quickActions a[href^=codex]'),'direct thread')
            assert(get('quickQuestion')&&!get('quickPeriod').hidden,'question and period')
            assert(!get('quickFoot').hidden && get('quickReadText').textContent==='已阅','read button')
            assert(get('quickRead').classList.contains('checked')===previous, 'receipt on relaunch')
            push('quickRead')
            if (!previous) {
              assert(get('quickRead').disabled && get('quickReadText').textContent==='收到！','acknowledged')
              assert(get('readConfetti').hidden===matchMedia('(prefers-reduced-motion: reduce)').matches,'motion preference')
              for(let i=0;i<80&&get('quick').open;i++) await new Promise(resolve=>setTimeout(resolve,25))
            }
            assert(!get('quick').open && get('readConfetti').hidden && prefs.readRecaps.length===1,'read once and close')
            assert(!get('logbook').hidden&&get('noteEditor').value===memo,'restore journal')
            press('[data-page=time]')
            push('tPrev')
            window.beforeQuick=JSON.stringify(stateCopy())
            push('recapNow')
            return 'menu reminder, acknowledgment, return to journal'
          """
        ) {
          self.later(520) {
            self.verifyJS(
              """
                assert(get('quick').open&&!get('quickBody').querySelector('.quickAlert'),'instant')
                assert(get('quickTitle').textContent==='此刻回顾','manual update')
                if(fixture)assert(get('quickBody').textContent.includes('虚构的回顾样本'),'matching reply')
                push('closeQuick')
                assert(window.beforeQuick===JSON.stringify(stateCopy()),'timeline lost')
                return 'quick read, resume original map'
              """
            ) { self.checkAppearance() }
          }
        }
      }
    }
  }

  // Leave both switches on so the second launch checks disk persistence.
  func checkAppearance() {
    verifyJS(
      """
      push('languageSwitch')
      assert(english && !dark() && document.documentElement.lang==='en','switch only language')
      push('themeSwitch')
      assert(dark() && english && window.beforeQuick===JSON.stringify(stateCopy()),'lost selection')
      push('moment')
      assert(!get('reminderPopover').hidden && !/[一-鿿]/.test(get('reminderPopover').innerText),'reminder labels')
      push('manageReminders')
      assert(dark() && !get('darkToggle') && get('dt').textContent==='Settings','settings sync')
      assert(!/[一-鿿]/.test(get('modal').innerText),'settings labels')
      const top=get('dataTab').getBoundingClientRect().y
      push('dataTab')
      assert(!get('dataPanel').hidden && get('reminderPanel').hidden && !/[一-鿿]/.test(get('modal').innerText),'data tab')
      assert(Math.abs(get('dataTab').getBoundingClientRect().y-top)<1,'settings jumped')
      push('reminderTab')
      assert(get('momentToggle').checked===previous && get('rule-evening').checked===!previous,
        'status menu and settings agree')
      assert(get('rule-switching').getAttribute('role')==='switch' &&
        get('rule-longTask').getAttribute('aria-label').includes('reply'), 'accessible English switches')
      push('close')
      return 'one-click language and appearance'
      """
    ) {
      self.later {
        self.pending = Reminder(.monday)
        self.updateBadge()
        self.menuNeedsUpdate(self.statusMenu)
        guard self.english, self.window.appearance?.name == .darkAqua,
          NSApp.mainMenu?.items.contains(where: { $0.submenu?.title == "File" }) == true,
          self.statusItem.button?.title == " Last week",
          self.statusMenu.items.first?.title == "Monday recap",
          self.statusItem.button?.image?.isTemplate == true
        else {
          self.endCheck("English application menu, status menu or dark window")
          return
        }
        self.statusItem.button?.performClick(nil)
        self.later(620) {
          self.verifyJS(
            """
            assert(get('quickTitle').textContent==='Monday recap','English status click')
            assert(get('quickPeriod')?.textContent.includes('last week'),'Monday range')
            assert(get('quickRead').classList.contains('checked') && get('quickReadText').textContent==='Read','receipt in English')
            push('closeQuick')
            assert(window.beforeQuick===JSON.stringify(stateCopy()),'replay position')
            return 'English menus and Monday recap, dark window'
            """
          ) { self.endCheck() }
        }
      }
    }
  }
}
