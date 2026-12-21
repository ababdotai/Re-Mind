# Building and testing Re:Mind

[English overview](../README.md) · [中文介绍](../README.zh-CN.md) · [0.3.0 验收记录](验收.md)

## Build on macOS

Use macOS 14 or later with the Swift toolchain and Xcode Command Line Tools. From the repository root, run

```sh
./scripts/build.sh
open .build/ReMind.app
```

The script builds a native AppKit and WebKit app, packages its local web assets, generates the icon and applies an ad hoc signature. The output is `.build/ReMind.app`. The executable is `ReMind` and the display name is **Re:Mind**. Quit any installed copy before launching a development build to avoid simultaneous writes to the same preferences.

## Test with fictional conversations

```sh
./scripts/test.sh --model
./scripts/test.sh
```

The first command runs the Swift checks alone. The second includes those checks, builds an isolated QA app, checks preferences across two launches, then exercises all four opt-in reminders against a separate evening fixture. Both SQLite fixtures contain fictional conversations. The full suite needs a graphical macOS session and Python 3. The QA app intercepts requests to open Codex threads.

For the browser checks, install Python Playwright and Chromium in your development environment. Set `MM_CHROMIUM` to an existing Chromium executable if needed.

```sh
python3 -B Tests/Digest.py
python3 -B Tests/Interaction.py
```

Both scripts use the synthetic fixture by default. Keep real conversations, local index databases, preferences and personal screenshots out of commits and issue reports.

## Interface language and appearance

Use [locale.js](../Web/locale.js) for language selection, counts and appearance. Static labels in [index.html](../Web/index.html) use `data-en`, `data-en-title` and `data-en-label`. For generated controls use `ui(zh, en)` at render time. Keep reminder IDs, grouping keys and conversation content independent of the current language. The Mac menu bar icon is a system template and follows the menu bar appearance.

The bell requests a read-only estimate from the same policy that checks returns. Test new moments against both the next possible return and the actual reminder, including cooldowns, masks and missing activity. Opening the bell must leave the last return, pending reminder and current view untouched.

## Code map

| Area | Start here |
| --- | --- |
| Codex index and reply lookup | [Journal.swift](../Sources/Journal.swift) and [Reply.swift](../Sources/Reply.swift) |
| Reminder rules, next possible recap and preferences | [State.swift](../Sources/State.swift) |
| Menu bar, windows and WebKit bridge | [App.swift](../Sources/App.swift) |
| Recaps and task grouping | [digest.js](../Web/digest.js) and [journal.css](../Web/journal.css) |
| Instant recap and periods | [recall.js](../Web/recall.js) and [recall.css](../Web/recall.css) |
| Bell popover and settings | [reminders.js](../Web/reminders.js), [app.js](../Web/app.js) and [settings.css](../Web/settings.css) |
| Time, topics and the journal | [timeline.js](../Web/timeline.js), [map.js](../Web/map.js) and [log.js](../Web/log.js) |
| Menu bar and app marks | [Template](../Web/signature-template.svg), [color](../Web/signature-color.svg) and [Dock icon generator](../scripts/Icon.swift) |

Codex is the only current source. A new provider needs local record discovery, stable source and conversation identifiers, turn-specific reply matching with a time cutoff, and a way to return to the original thread.
