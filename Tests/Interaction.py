"""Browser interaction tests. Synthetic by default. Optionally replay a local snapshot in memory."""
import os
import json
import tempfile
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixture import make_fixture

root = Path(__file__).resolve().parent.parent
URL = (root / "Web/index.html").as_uri()
records = []
errors = []


def check(ok, message):
    assert ok, message
    records.append(message)


def exercise(p, data):
    def go(d, fresh=False):
        p.goto(URL)
        if fresh:
            p.evaluate("localStorage.clear()")
        p.evaluate("d=>window.ReMind.load(d)", d)
        p.wait_for_timeout(100)
        tab("time")

    ev = p.evaluate

    def click(q):
        p.locator(q).first.click()

    def reset_map():
        click("#home")
        tab("time")

    def tab(name):
        click(f'[data-page="{name}"]')

    def choose(span):
        click(f'button[data-days="{span}"]:visible')

    def edit(topic, intent):
        click("#editPoint")
        p.fill("#editTopic", topic)
        p.fill("#editIntent", intent)
        click("#edits button[type=submit]")

    def close():
        click("#close")

    def search(s):
        click("#find")
        p.fill("#query", s)

    def shot(name):
        folder = os.environ.get("MM_TEST_SHOTS")
        if folder:
            p.wait_for_timeout(270)
            p.screenshot(path=str(Path(folder) / (name + ".png")))

    go(data, True)
    check(ev("new Set(all('[id]').map(o=>o.id)).size===all('[id]').length"), "unique control ids")
    check(ev("T.seq.length>2 && T.rows.length>=T.seq.length"), "collapse repeated records")
    check(ev("document.querySelectorAll('.traceRow').length>1"), "suggested questions")
    check(ev("!!$('compare')"), "comparison available")
    check(ev("T.select===keyFor(pickRecap())"), "menu and home agree")
    original = ev("JSON.stringify(stateCopy())")
    click("#compare")
    check(ev("T.bridge?.length===2&&all('.circled').length>=2"), "compare related stops")
    check(ev("T.seq.every((r,i,a)=>!i||sameWindow(a[i-1],r)||!$('transit'+i))"), "no lines crossing gaps")
    shot("compare")
    click("#resetRoute")
    check(original == ev("JSON.stringify(stateCopy())"), "restore original window")
    choices = ev("all('.traceRow').length")
    cycle = []
    for _ in range(choices):
        cycle.append(ev("T.select"))
        click("#nextStory")
    check(len(set(cycle)) == choices and cycle[0] == ev("T.select"), "full navigation cycle")
    click("#resume")
    check(
        ev("!!$('copyText').value && !!document.querySelector('#detail a[href^=\"codex://threads/\"]')"),
        "draft and link",
    )
    p.fill("#copyText", "先核实上一段依据")
    ev(
        "Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copiedForTest=t},configurable:true})"
    )
    click("#copy")
    check(ev("window.copiedForTest==='先核实上一段依据'"), "copy edited draft through mock clipboard")
    check(ev("!window.ReMind.mayRefresh()"), "protect a draft")
    close()
    click("#inspect")
    check(ev("!T.live && T.pick>=0 && T.seq[T.pos].t<=nowAt()"), "as-of inspection")
    check(ev("visibleRows().every(x=>x.t<=nowAt())"), "no future records in retrospective")
    click("#focusTopic")
    check(ev("new Set(T.seq.map(s=>s.topic)).size===1"), "single-topic filter")
    click("#resetRoute")
    check(original == ev("JSON.stringify(stateCopy())"), "unfilter")
    reset_map()
    click("#tLive")
    check(ev("T.pos===T.seq.length-1"), "latest stop")
    last = ev("T.pos")
    p.locator("#routeBody").focus()
    p.keyboard.press("ArrowLeft")
    check(ev("T.pos") == last - 1, "keyboard backward")
    p.keyboard.press("ArrowRight")
    check(ev("T.pos") == last, "keyboard forward")
    ev(
        "document.getElementById('timebar').value=0;document.getElementById('timebar').dispatchEvent(new Event('input'))"
    )
    check(ev("T.pos===0 && T.head===0 && !T.live"), "scrub first")
    p.select_option("#tSpeed", "412")
    click("#tPlay")
    p.wait_for_timeout(650)
    click("#tPlay")
    check(ev("T.timer===null && T.pos>0"), "play, change speed, pause")
    click("#pickWindow")
    click("[data-datepick]")
    check(ev("!$('modal').open&&!!$('editPoint')"), "go to date")
    reset_map()
    click("#manage")
    click('[data-mark="later"]')
    check(ev("T.muted.size===1 && prefs.muted[0][1].until===clockNow+3*DAY"), "three-day snooze")
    click("#adjustTraces")
    click("[data-more]")
    click('[data-mark="restore"]')
    check(ev("T.muted.size===0"), "restore snooze")
    click("#manage")
    click('[data-mark="pin"]')
    check(ev("prefs.pins.length===1 && prefs.pins[0]===T.select"), "pin")
    click("#manage")
    click('[data-mark="closed"]')
    check(
        ev("!prefs.pins.length&&T.muted.size===1&&T.select!==prefs.muted[0][0]"),
        "completed never recommended",
    )
    go(data)
    check(ev("muted(prefs.muted[0][0])"), "completion survives reload")
    click("#settings")
    click("#dataTab")
    click("#manageAll")
    click("[data-more]")
    click('[data-mark="restore"]')
    check(ev("!T.muted.size"), "restore completed")
    reset_map()
    click("#tLive")
    oldUID = ev("T.seq[T.pos].uid")
    orig = ev("T.seq[T.pos].intent")
    edit("手工校正的主题", '假设 <img src=x onerror=alert(1)> "分隔"')
    check(
        ev("T.seq[T.pos].topic==='手工校正的主题'&&!document.querySelector('#brief img')"),
        "label correction and markup escaping",
    )
    go(data)
    search("手工校正的主题")
    check(ev("all('[data-result]').length===1 && !$('results').querySelector('img')"), "search after reload")
    click("[data-result]")
    check(ev("T.seq[T.pos].uid") == oldUID, "edited identity unchanged")
    click("#editPoint")
    click("#undoEdits")
    check(ev("T.seq[T.pos].intent") == orig, "undo correction")
    click("#editPoint")
    p.fill("#editTopic", "持续修正")
    click("#followThread")
    click("#edits button[type=submit]")
    check(
        ev("wholeHistory.filter(o=>o.id===T.seq[T.pos].id).every(o=>o.topic==='持续修正')"),
        "thread-wide correction",
    )
    go(data)
    search("持续修正")
    click("[data-result]")
    click("#editPoint")
    check(ev("$('followThread').checked"), "thread labeling survives restart")
    click("#followThread")
    click("#edits button[type=submit]")
    check(ev("!wholeHistory.some(o=>o.topic==='持续修正')"), "undo thread rule")
    reset_map()
    check(
        ev("dailyOrder(['a','b'],Math.max(...stories.map(s=>s.follow))+86400*2)[0]==='b'"),
        "rotate after first morning",
    )
    check(
        ev("dailyOrder(['a','b'],Math.max(...stories.map(s=>s.follow))+86400)[0]==='a'"),
        "stable first morning",
    )
    click("#settings")
    click("#dataTab")
    p.select_option("#maxGap", "15")
    check(ev("!$('darkToggle') && !$('modal').innerText.includes('深色纸面')"), "theme only in toolbar")
    click("#extraToggle")
    close()
    click("#themeSwitch")
    check(ev("gap===15 && dark() && T.rows.every(o=>!o.extra)"), "gap, appearance, supplement settings")
    shot("dark")
    go(data)
    check(ev("gap===15 && dark() && T.skipExtras"), "preferences persist")
    click("#settings")
    click("#dataTab")
    click("#extraToggle")
    p.select_option("#maxGap", "30")
    close()
    click("#themeSwitch")
    tab("map")
    click("#plus")
    check(ev("zoom>1"), "map zoom")
    p.locator("#viewport").focus()
    p.keyboard.press("ArrowRight")
    check(ev("panX!==0"), "map pan")
    click("#fit")
    check(ev("panX===0&&zoom===1"), "center")
    click("[data-branch]")
    click("#crossToTime")
    check(ev("page==='time'&&!!T.focus"), "topic to timeline")
    tab("log")
    for n in (365, 30, 7, 1, 0):
        choose(n)
        count = ev("all('[data-logday]').length")
        check((count == n if n > 1 else ev("all('.daily').length===24")), f"log period {n}")
        if n == 365:
            check(
                ev(
                    "document.querySelector('.daysBar').scrollWidth<=document.querySelector('.daysBar').clientWidth+1"
                ),
                "year fits",
            )
            shot("annual")
        if n == 30:
            click("[data-logday]")
            check(ev("$('entryDay').value===day(start)"), "calendar selection")
    p.fill("#noteEditor", "下次先把上周的决定翻出来。")
    tab("time")
    go(data)
    ev("window.ReMind.memo()")
    check(ev("page==='log' && $('noteEditor').value.includes('上周的决定')"), "recover personal note")
    choose(7)
    tab("time")
    click("#peek")
    check(ev("$('modal').open&&$('dt').textContent.includes('读')"), "read map guide directly")
    close()
    tab("recap")
    check(
        ev("page==='recap' && !!$('resumeQuestion') && !!$('recapList').children.length"),
        "recap home contains topics and old question",
    )
    shot("recap")
    click('[data-period="seven"]')
    check(ev("!!document.querySelector('.memoLine')"), "recap shows personal note within period")
    click("#settings")
    for i, title in enumerate(("周一开工", "晨间回顾", "午后回来", "回到上次的问题", "晚间收尾", "重开旧话题", "旧探索有新线索", "长任务有回复")):
        click(f'[data-moment="{i}"]')
        check(ev("$('quick').open&&$('quickTitle').textContent") == title, f"return preview {i}")
        click("#closeQuick")
    close()
    tab("time")
    for n in (1, 0, 7, 30, 365, 7):
        choose(n)
        check(
            ev("!$('intro').hidden?!!$('emptySpans'):!!$('routeSheet').querySelector('button')"),
            f"safe range change {n}",
        )
    for w, h in [(1440, 900), (1200, 760), (1024, 740), (890, 700), (390, 844)]:
        p.set_viewport_size(dict(width=w, height=h))
        p.wait_for_timeout(130)
        check(ev("document.body.scrollWidth<=innerWidth+1"), f"fits {w}")
        check(
            ev(
                "all('#routeAxis button').every((x,i,a)=>!i||a[i-1].getBoundingClientRect().bottom<x.getBoundingClientRect().top)"
            ),
            f"separate lanes at {w}",
        )
        if w >= 890:
            check(
                ev("$('routeScroll').scrollWidth<=$('routeScroll').clientWidth+1"),
                f"all stops visible at {w}",
            )
        shot("view" + str(w))
    p.set_viewport_size(dict(width=1340, height=830))
    go(dict(entries=[], stories=[], now=data["now"], warning="本地索引暂不可用"), True)
    check(ev("!$('intro').hidden && $('intro').textContent.includes('索引')"), "empty source")
    click("#writeEntry")
    p.fill("#noteEditor", "离线手记")
    tab("time")
    click("#inspectSource")
    close()
    check(ev("latestMemo().text==='离线手记'"), "note even without data")
    singleton = dict(
        entries=[dict(data["entries"][-1], t=data["now"] - 50, extra=False)], now=data["now"], stories=[]
    )
    go(singleton, True)
    check(
        ev("$('tPlay').disabled && $('backWindow').disabled && $('nextWindow').disabled && T.seq.length===1"),
        "single message",
    )
    click("#manage")
    click('[data-mark="closed"]')
    check(ev("!!$('unhide')&&T.rows.length===1"), "all closed, trail remains")
    choose(1)
    click("#find")
    click('[data-sc="hidden"]')
    click("[data-more]")
    click('[data-mark="restore"]')
    check(ev("T.muted.size===0 && !$('intro').hidden"), "restore from empty day")
    go(data, True)
    click("#manage")
    click('[data-mark="later"]')
    future = dict(data, now=data["now"] + 4 * 86400)
    go(future)
    check(ev("T.muted.size===0"), "snooze expires after three days")
    check(not errors, "no scripting errors or external requests")


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as kit:
        data = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv) > 1 else make_fixture(Path(tmp))
        path = os.environ.get("MM_CHROMIUM")
        browser = kit.chromium.launch(headless=True, **({"executable_path": path} if path else {}))
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(3500)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on(
            "request",
            lambda r: errors.append("external request") if not r.url.startswith("file:") else None,
        )
        try:
            exercise(page, data)
        finally:
            browser.close()
            print(f"{len(records)} interaction checks passed", errors)


if __name__ == "__main__":
    main()
