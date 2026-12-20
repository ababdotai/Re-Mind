"""Exercise the Re:Mind home and task details in an isolated browser.
Optionally pass a private snapshot. No local record is required by the tests.
"""

import json
import os
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright
from fixture import make_fixture

URL = (Path(__file__).resolve().parent.parent / "Web/index.html").as_uri()
checks = []


def expect(condition, message):
    assert condition, message
    checks.append(message)


def exercise(p, data):
    ev = p.evaluate
    click = lambda selector: p.locator(selector).first.click()

    def load(d):
        p.goto(URL)
        ev("localStorage.clear()")
        ev("d=>window.ReMind.load(d)", d)

    def period(key):
        click(f'[data-period="{key}"]')

    load(data)
    expect(ev("page==='recap'&&!$('recapHome').hidden&&$('space').hidden"), "default home")
    expect(ev("document.title.includes('Re:Mind')&&$('home').textContent.includes('Re:Mind')"), "brand")
    expect(ev("D.currentKey==='previous'&&D.rows.every(r=>r.t<today)"), "Monday calendar cutoff")
    expect(ev("D.tasks.reduce((n,t)=>n+t.rows.length,0)===D.rows.length"), "count each input once")
    expect(ev("D.topics.length===new Set(D.rows.map(r=>r.topic)).size"), "topic total")
    expect(ev("all('[data-row]').length===Math.min(D.topics.length,5)"), "first five topics")
    expect(ev("D.choices.length>1&&!!$('noteRoute')&&!!$('resumeQuestion')"), "one suggestion")
    expect(ev("D.choices.every(c=>c.r.t<=D.cut&&(!c.to||c.to.t<=D.cut))"), "no later suggestion")
    expect(ev("!$('modal').open && window.ReMind.mayRefresh()"), "passive refresh home")
    expect(
        ev("all('[data-period]').length===7&&all('[data-period]').every(b=>b.offsetWidth>0)"),
        "time ranges immediately visible",
    )
    expect(
        ev("all('[data-page]').length===4&&all('[data-page]').every(b=>b.offsetWidth>0)"),
        "all destinations immediately visible",
    )
    expect(ev("!!$('resumeLine').querySelector('a[href^=codex]')"), "resume from home in one click")
    click("#recapNow")
    expect(ev("$('quick').open&&!window.ReMind.mayRefresh()&&!!$('quickDraft')"), "recap button above home")
    expect(
        ev("document.querySelector('.quickLead a').href.endsWith(lastOpen().id)"),
        "latest thread, even when viewing last week",
    )
    expect(ev("all('.recentLine').length<=3&&all('.quickOld').length<=1"), "bounded shortlist")
    p.keyboard.press("Escape")
    expect(
        ev("!$('quick').open&&D.currentKey==='previous'&&document.activeElement.id==='recapNow'"),
        "escape preserves scope and focus",
    )
    p.keyboard.press("Control+r")
    expect(ev("$('quick').open&&$('quickTitle').textContent==='此刻回顾'"), "shortcut directly opens recap")
    click("#quickDraft")
    p.fill("#copyText", "保留刚才的想法")
    p.keyboard.press("Control+r")
    expect(
        ev("$('quick').open&&$('modal').open&&!$('quickDraft')&&!$('quickQuestion')"),
        "draft safe beneath recap",
    )
    click("#closeQuick")
    expect(ev("$('modal').open&&$('copyText').value==='保留刚才的想法'"), "draft text unchanged")
    ev("window.ReMind.settings()")
    expect(
        ev("$('modal').open&&$('copyText').value==='保留刚才的想法'&&!!$('copied').textContent"),
        "native command cannot clobber draft",
    )
    click("#close")
    click("#recapNow")
    ev("window.ReMind.settings()")
    expect(
        ev(
            "!$('quick').open&&$('modal').open&&document.querySelector('.aboutMind').innerText.includes('Re:Mind -- Proactively Helping Recap Your Mind Across Agents')"
        ),
        "slogan and native menu target",
    )
    click("#close")
    p.locator('[data-period="previous"]').focus()
    p.keyboard.press("ArrowRight")
    expect(ev("D.currentKey==='seven'&&document.activeElement.dataset.period==='seven'"), "period keyboard")
    p.keyboard.press("ArrowLeft")
    expect(
        ev("D.currentKey==='previous'&&document.activeElement.dataset.period==='previous'"),
        "return by keyboard",
    )
    click("#sortRows")
    expect(
        ev("D.order==='recent'&&all('[data-row]')[0].textContent.includes(displayName(D.tasks[0].name))"),
        "recent order",
    )
    click("#sortRows")
    if ev("D.topics.length>5"):
        click("#moreTopics")
        expect(ev("all('[data-row]').length>5"), "expand list")
        click("#moreTopics")
        expect(ev("all('[data-row]').length===5"), "collapse list")
    click("[data-row]")
    expect(ev("!!D.expanded&&!window.ReMind.mayRefresh()"), "preserve open disclosure")
    expect(
        ev("all('[data-subtask]').length===D.topics.find(t=>t.name===D.expanded).tasks.length"), "children"
    )
    click("[data-subtask]")
    expect(ev("!!$('taskEvidence') && !!$('taskReturn') && $('modal').open"), "task detail")
    click("#taskEvidence summary")
    expect(ev("$('taskEvidence').open&&all('.sourceLine').length>=1"), "show underlying records")
    expect(ev("$('detail').querySelector('a').href.startsWith('codex://threads/')"), "source link")
    title = p.inner_text("#dt")
    click("#taskReturn")
    expect(ev("!!$('copyText').value && !window.ReMind.mayRefresh()"), "task draft")
    click("#close")
    expect(ev("!!D.expanded"), "closing detail retains topic")
    click("#byTask")
    expect(ev("D.mode==='task'&&!D.expanded&&$('sortRows').hidden"), "tasks view")
    click("[data-row]")
    expect(ev("$('dt').textContent===D.tasks[0].title"), "newest first")
    click("#taskPin")
    click('[data-mark="closed"]')
    expect(ev("D.tasks[0].closed&&D.tasks[0].rows.every(r=>muted(keyFor(r)))"), "hide task group")
    click("[data-row]")
    click("#taskPin")
    click('[data-mark="restore"]')
    expect(ev("!D.tasks[0].closed && !T.muted.size"), "restore all grouped inputs")
    click("#byTopic")
    p.keyboard.press("Control+k")
    p.fill("#query", title)
    expect(ev("all('[data-taskhit]').length>0"), "find the grouped task")
    click("[data-taskhit]")
    expect(p.inner_text("#dt") == title, "open task from search")
    click("#close")
    click("#find")
    p.fill("#query", "empty-no-such-record-123")
    expect(ev("!all('[data-taskhit]').length&&$('matchCount').textContent.includes('0 项')"), "no matches")
    click("#moreSearch")
    expect(ev("!!$('indexFilters')"), "intent search available")
    click("#close")
    click("#resumeQuestion")
    expect(ev("!!$('copyText')&&!!$('detail').querySelector('a')"), "question continuation")
    click("#close")
    key = ev("D.choices[D.index].r.uid")
    click("#cycleQuestion")
    expect(ev("D.choices[D.index].r.uid") != key, "cycle question")
    click("#manageQuestion")
    click('[data-mark="later"]')
    expect(ev("T.muted.size===1&&D.choices.every(c=>!muted(keyFor(c.r)))"), "snooze from home")
    load(data)
    click("#noteRoute")
    expect(ev("page==='time'&&T.bridge?.length===2&&all('.circled').length>=2"), "question to paired records")
    click("#returnHome")
    expect(ev("page==='recap'&&!$('recapHome').hidden"), "return from trace")
    for k in ("today", "yesterday", "previous", "week", "seven", "month", "year"):
        period(k)
        expect(
            ev(
                """D.rows.every(r=>r.t>=rangeFor(D.range).from&&r.t<=D.cut)
            &&D.rows.length===wholeHistory.filter(r=>r.t>=rangeFor(D.range).from&&r.t<=D.cut).length"""
            ),
            f"exact {k} calendar range",
        )
        expect(
            ev("D.tasks.every(t=>t.last.t<=D.cut)&&all('[data-period][aria-pressed=true]').length===1"),
            f"period closed {k}",
        )
    expect(
        ev("$('periodDates').textContent.includes(String(new Date((clockNow+28800)*1000).getUTCFullYear()))"),
        "cross-year date labels",
    )
    period("previous")
    anchor = ev("$('recapNow').getBoundingClientRect().left")
    for dest in ("time", "map", "log", "recap"):
        click(f'[data-page="{dest}"]')
        expect(
            ev("mapRange==='previous'&&start===today-7*DAY&&end===today&&D.currentKey==='previous'"),
            f"shared week on {dest}",
        )
        expect(abs(ev("$('recapNow').getBoundingClientRect().left") - anchor) <= 1, f"fixed action on {dest}")
    click('[data-page="log"]')
    click('#logperiods [data-range="week"]')
    click("#writeMemo")
    expect(
        ev("document.activeElement.id==='noteEditor'&&$('recapNow').getBoundingClientRect().top>=0"),
        "write and sticky header",
    )
    click('[data-page="recap"]')
    expect(
        ev("D.currentKey==='week'&&start===today&&D.rows.every(r=>r.t>=today)"),
        "Monday week is a single day in all views",
    )
    click("#settings")
    click("#extraToggle")
    click("#close")
    click("#themeSwitch")
    expect(ev("T.skipExtras&&D.rows.every(r=>!r.extra)&&dark()"), "home settings")
    period("previous")
    for width, height in (
        (1600, 930),
        (1320, 848),
        (1161, 740),
        (1130, 740),
        (1011, 700),
        (970, 700),
        (890, 660),
        (768, 860),
        (390, 844),
        (320, 700),
    ):
        p.set_viewport_size({"width": width, "height": height})
        expect(ev("document.body.scrollWidth<=innerWidth+1"), f"home fits {width}")
        expect(
            ev(
                "all('#pages button,#recapNow,#periodList button').every(b=>{let r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.height>30})"
            ),
            f"controls fit {width}",
        )
        expect(
            ev("all('[data-row]').every(x=>x.getBoundingClientRect().width<=innerWidth)"), f"rows fit {width}"
        )
    p.set_viewport_size({"width": 1320, "height": 848})
    load(data)
    click("#moment")
    click('[data-moment="2"]')
    expect(ev("$('quick').open&&$('quickTitle').textContent==='午后回来'"), "see exact lunch preview")
    click("#quickPeriod")
    expect(
        ev(
            "D.currentKey==='recentSession'&&D.tasks[0].last.uid===wholeHistory.at(-1).uid&&D.order==='recent'"
        ),
        "return after lunch",
    )
    expect(ev("D.rows.every((r,i,a)=>i===0||r.t-a[i-1].t<=gap*60)"), "last continuous session")
    ev("window.ReMind.recap('晨间回顾')")
    expect(ev("D.currentKey==='yesterday'&&D.rows.every(r=>r.t<today)"), "morning")
    ev("window.ReMind.recap('周一开工')")
    expect(ev("D.currentKey==='previous'&&D.mode==='topic'"), "Monday shortcut")
    load({"now": data["now"], "entries": [], "stories": [], "warning": "本地索引暂不可用"})
    expect(
        ev("!!$('emptyAction')&&!$('recapAlert').hidden&&!D.tasks.length&&$('marginNote').hidden"),
        "empty state",
    )
    click("#recapNow")
    expect(
        ev("!!$('quickInspect')&&!!document.querySelector('.quickAlert')&&!$('quickDraft')"),
        "empty recap with explanation",
    )
    click("#closeQuick")
    click("#emptyAction")
    expect(ev("!!$('extraToggle')"), "inspect unavailable source")
    click("#close")


def isolated_cases(p):
    now = 1797814800
    ev = p.evaluate
    base = dict(source="Codex", topic="纸笔", cat="p", live=True, id="00000000-0000-0000-0000-000000000000")
    records = [
        dict(base, uid="first", turn="one", t=now - 330, intent="比较纸张"),
        dict(base, uid="second", turn="one", t=now - 315, intent="再说一下细节", extra=True),
        dict(base, uid="third", turn="two", t=now - 300, intent="继续"),
        dict(base, uid="fourth", turn="three", t=now - 270, intent="购买墨水", excerpt="输入 <img src=x> 的文字"),
    ]
    pack = dict(now=now, entries=records, stories=[])
    p.goto(URL)
    ev("localStorage.clear()")
    ev("d=>window.ReMind.load(d)", pack)
    label = dict(
        records[-1], intent="A research programme …", excerpt="A research programme … 请更新实验设计，目标是对照两种假设。"
    )
    expect(ev("r=>taskHeading(r)", label) == "对照两种假设", "pasted heading gives way to the stated goal")
    expect(ev("r=>taskHeading(r)", dict(label, edited=True)) == label["intent"], "retain manual intent")
    expect(ev("D.tasks.length===2&&D.tasks[1].rows.length===3"), "turn and short continuation grouping")
    expect(ev("D.expanded==='纸笔'&&all('[data-subtask]').length===2"), "auto-open a single topic")
    p.click("[data-subtask]")
    expect(
        ev("!$('taskEvidence').querySelector('img')&&$('taskEvidence').textContent.includes('<img')"),
        "escape input",
    )
    p.click("#close")
    annotation = dict(
        topic="纸笔",
        title="比较纸张的尺寸",
        stamps=[now - 330, now - 315],
        uids=["wrong", "wrong2"],
        outcome="尺寸已定",
        availableAt=now + 5,
    )
    pack["catalog"] = dict(names={}, tasks=[annotation])
    ev("d=>window.ReMind.load(d)", pack)
    expect(ev("D.tasks.every(t=>!t.annotation)"), "same time in a different message never matches")
    annotation["uids"] = ["first", "second"]
    pack["entries"] = records[:2]
    ev("d=>window.ReMind.load(d)", pack)
    expect(ev("D.tasks.length===1&&D.tasks[0].annotation&&!D.tasks[0].outcome"), "hide later outcome")
    pack["now"] += 10
    ev("d=>window.ReMind.load(d)", pack)
    expect(ev("D.tasks[0].outcome==='尺寸已定'"), "show outcome when available")
    pack["preferences"] = dict(edits={"first": dict(topic="新话题", intent="新问题", cat="r")})
    ev("d=>window.ReMind.load(d)", pack)
    expect(ev("D.topics.length===2&&!D.tasks.find(t=>t.name==='新话题').annotation"), "corrections beat notes")
    p.goto(URL)
    pack = dict(now=now, entries=[dict(records[-1], t=now - 4 * 86400)], stories=[])
    ev("d=>window.ReMind.load(d)", pack)
    ev("window.ReMind.recap('晨间回顾')")
    expect(ev("D.currentKey==='lastDay'&&D.rows.length===1&&D.cut<today-86400"), "last active morning")


def appearance_cases(p):
    """The same Monday, including an unedited English question, in both UIs."""
    ev = p.evaluate
    click = lambda selector: p.locator(selector).first.click()
    now = 1797814800
    rows = [
        dict(
            id=f"00000000-0000-0000-0000-{n:012d}",
            t=now - 3 * 86400 + n * 300,
            cat="p" if n % 2 == 0 else "i",
            topic="Offline maps" if n % 2 == 0 else "Audio",
            intent=prompt,
        )
        for n, prompt in enumerate(
            ["Missed turn?", "Record cues", "Save a route", "Shorten cues", "Test offline"]
        )
    ]
    story = dict(
        anchor=rows[0]["t"],
        follow=rows[-1]["t"],
        title="A wrong turn|with no signal?",
        short="Wrong turn",
        question="Can it reroute?",
        body="You switched to audio.",
        lead="Try the other street.",
        nudge="Test offline routing.",
    )
    data = dict(now=now, entries=rows, stories=[story])

    def load():
        p.goto(URL)
        ev("d => window.ReMind.load(d)", data)

    def check_english(view):
        # Only on this English-only fixture. A real journal can be multilingual.
        parts = ev(
            """() => [document.title, document.body.innerText,
            ...all('[title],[aria-label],[placeholder]').filter(el=>el.getClientRects().length)
              .flatMap(el=>[el.title,el.getAttribute('aria-label'),el.placeholder])]
            .filter(s=>s&&/[一-鿿]/.test(s))"""
        )
        expect(not parts, f"{view} has untranslated UI: {parts}")

    def toggle():
        click("#languageSwitch")
        click("#languageSwitch")

    ev("localStorage.clear()")
    load()
    expect(ev("!english && !dark() && D.currentKey==='previous'"), "original defaults")
    click("[data-row]")
    expanded = ev("D.expanded")
    click("#languageSwitch")
    expect(ev("english && !dark() && $('periodTitle').textContent==='Last week'"), "one-click English")
    expect(expanded and ev("D.expanded") == expanded, "expanded topic preserved")
    check_english("recap")
    click("#themeSwitch")
    expect(ev("english && dark() && $('themeSwitch').title.includes('light')"), "one-click dark")
    load()
    expect(ev("english && dark() && D.currentKey==='previous'"), "language and theme restored")
    for width in (1320, 1168, 1011, 890, 375):
        p.set_viewport_size({"width": width, "height": 800})
        expect(
            ev(
                """all('.headbar button').every(b=>{
            const r=b.getBoundingClientRect()
            return r.left>=0&&r.right<=innerWidth&&r.width>0&&r.bottom<=$('atlas').getBoundingClientRect().top+1
        })"""
            ),
            f"all English toolbar actions fit at {width}",
        )
    p.set_viewport_size({"width": 1168, "height": 850})
    click("#recapNow")
    check_english("quick recap")
    expect("turn with" in p.locator(".quickOld h3").inner_text(), "title keeps word boundary")
    click("#quickDraft")
    check_english("draft")
    expect("Check the original chat" in p.locator("#copyText").input_value(), "English draft template")
    click("#close")
    for button in ("find", "settings", "moment"):
        click("#" + button)
        check_english(button)
        if button == "settings":
            expect(
                ev("!$('darkToggle') && !$('modal').innerText.includes('Dark mode') && dark()"),
                "one theme control",
            )
        click("#close")
    click("#themeSwitch")
    expect(ev("!dark() && $('themeSwitch').title.includes('dark')"), "toolbar back to light")
    click("#moment")
    for i, title in enumerate(
        (
            "Monday recap",
            "Morning recap",
            "Afternoon recap",
            "Welcome back",
            "Evening wrap-up",
            "Back to a chat",
            "Related question",
            "Long task reply",
        )
    ):
        click(f'[data-moment="{i}"]')
        expect(p.locator("#quickTitle").inner_text() == title, "English reminder " + title)
        check_english(title)
        click("#closeQuick")
        expect(ev("$('modal').open"), "return from preview to reminder choices")
    click("#close")
    click('[data-page="time"]')
    click("#tPrev")
    before = ev("stateCopy()")
    toggle()
    expect(ev("stateCopy()") == before, "replay cursor preserved")
    check_english("timeline")
    click("#editPoint")
    check_english("edit")
    click("#close")
    click('[data-page="map"]')
    click("#plus")
    click("[data-branch]")
    before = ev("[zoom,panX,panY,$('brief').querySelector('h1').innerText]")
    toggle()
    expect(ev("[zoom,panX,panY,$('brief').querySelector('h1').innerText]") == before, "map view preserved")
    check_english("topic map")
    click('[data-page="log"]')
    check_english("journal")
    click("#prevDay")
    date = ev("viewedDay")
    memo = "Keep my words · 下次验证"
    p.fill("#noteEditor", memo)
    toggle()
    expect(ev("viewedDay") == date and p.locator("#noteEditor").input_value() == memo, "day and note intact")
    click("#languageSwitch")
    click("#themeSwitch")
    load()
    expect(ev("!english && dark() && $('periodTitle').textContent==='上周回顾'"), "Chinese with dark theme")
    expect(ev("Object.values(prefs.notes)") == [memo], "unchanged mixed-language note after reload")
    ev("ReMind.load({now:clockNow,entries:[],warning:{zh:'本地记录不可用',en:'Unavailable'}})")
    click("#languageSwitch")
    expect(p.locator("#recapAlert").inner_text() == "Unavailable", "warning switches in place")
    click('[data-page="time"]')
    check_english("empty state")
    click("#languageSwitch")
    expect("本地记录不可用" in p.locator("#intro").inner_text(), "Chinese empty state")


def reminder_cases(p):
    """Use the actual settings and bell, including keyboard and old journal state."""
    ev = p.evaluate
    click = lambda selector: p.locator(selector).first.click()
    now = 1797858000
    rows = [
        dict(
            t=now - 4 * 86400,
            id="00000000-0000-0000-0000-000000000001",
            uid="old",
            topic="Maps",
            intent="Old route",
            cat="p",
        ),
        dict(
            t=now - 720,
            id="00000000-0000-0000-0000-000000000002",
            uid="new",
            topic="Maps",
            intent="New route",
            cat="p",
            completedAt=now - 60,
        ),
        dict(
            t=now - 15,
            id="00000000-0000-0000-0000-000000000003",
            uid="latest",
            topic="Audio",
            intent="Speak",
            cat="i",
        ),
    ]

    def load():
        p.goto(URL)
        ev("d=>ReMind.load(d)", dict(now=now, entries=rows, preferences=dict(disabledMoments=["afternoon"])))

    ev("localStorage.clear()")
    load()
    click("#settings")
    expect(ev("selectedMoments()===3&&!$('rule-afternoon').checked"), "old setting retained")
    expect(
        ev(
            "all('.momentRow input[role=switch]').every(b=>b.getAttribute('aria-label')&&b.labels.length===1)"
        ),
        "switch labels",
    )
    p.locator("#rule-reopened").press("Space")
    click("label[for=rule-switching]")
    click("#momentToggle")
    click("#close")
    click("#moment")
    expect(
        ev(
            "!$('momentToggle').checked && $('rule-reopened').checked && !$('rule-switching').checked && $('rule-focus').checked"
        ),
        "shared switches and pause",
    )
    click("#rule-related")
    expect(ev("!$('momentToggle').checked && $('rule-related').checked"), "edit choices while paused")
    click("#momentToggle")
    expect(ev("selectedMoments()===5 && !$('rule-afternoon').checked"), "resume preserves custom selection")
    for _ in range(5):
        click("[data-moment-toggle]:checked")
    expect(
        ev("!selectedMoments() && !$('momentToggle').checked && !prefs.quiet"),
        "all off without losing one-click choices",
    )
    click("#rule-longTask")
    expect(
        ev("selectedMoments()===1 && $('momentToggle').checked && $('rule-longTask').checked"),
        "single choice from zero",
    )
    click("#close")
    click("#languageSwitch")
    click("#themeSwitch")
    load()
    click("#settings")
    expect(
        ev(
            "selectedMoments()===1 && $('rule-longTask').checked && !$('rule-switching').checked && english && dark()"
        ),
        "options survive language, theme and reload",
    )
    for width in (890, 768, 375, 320):
        p.set_viewport_size({"width": width, "height": 660})
        expect(
            ev(
                """$('modal').scrollWidth<=$('modal').clientWidth+1 && all('.momentRow input').every(input=>input.getBoundingClientRect().right<innerWidth)"""
            ),
            f"reminder switches fit {width}",
        )
    p.set_viewport_size({"width": 1168, "height": 850})
    click("#rule-longTask")
    click("#momentToggle")
    expect(
        ev("selectedMoments()===4&&!$('rule-longTask').checked && !$('rule-switching').checked"),
        "restore only defaults and keep quiet choices",
    )
    click("#close")
    ev("ReMind.instant('related',{uid:'new',earlier:'old'})")
    expect(
        ev(
            "document.querySelector('.quickLead h3').textContent==='Old route'&&document.querySelector('.quickOld h3').textContent==='New route'&&!$('quickBody').innerText.includes('Speak')"
        ),
        "matching pair instead of latest unrelated entry",
    )
    click("#closeQuick")
    ev("ReMind.instant('longTask',{uid:'new'})")
    expect(
        ev(
            "document.querySelector('.quickLead h3').textContent==='New route'&&$('quickWhen').innerText.includes('11 min')"
        ),
        "specific long reply",
    )
    click("#closeQuick")
    ev("ReMind.instant('related',{uid:'new',earlier:'gone'})")
    expect(
        ev("!$('quickDraft') && $('quickBody').innerText.includes('no longer available')"),
        "missing pair never falls back to the wrong chat",
    )
    click("#closeQuick")
    click("#moment")
    click('[data-moment="4"]')
    click("#quickNote")
    expect(
        ev(
            "page==='log' && viewedDay===day(clockNow) && document.activeElement===$('noteEditor') && !$('modal').open"
        ),
        "evening note from preview",
    )


if __name__ == "__main__":
    errors = []
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as kit:
        data = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv) > 1 else make_fixture(Path(tmp))
        path = os.environ.get("MM_CHROMIUM")
        browser = kit.chromium.launch(headless=True, **({"executable_path": path} if path else {}))
        page = browser.new_page(viewport={"width": 1320, "height": 848})
        page.set_default_timeout(3000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on(
            "request", lambda r: errors.append("external request") if not r.url.startswith("file:") else None
        )
        try:
            exercise(page, data)
            isolated_cases(page)
            appearance_cases(page)
            reminder_cases(page)
            expect(not errors, "no external requests or script errors")
        finally:
            browser.close()
            print(f"{len(checks)} digest checks passed", errors)
