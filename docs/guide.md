# Using Re:Mind

[Product overview](../README.md) · [简体中文](guide.zh-CN.md) · [Build and test](development.md)

Re:Mind runs in the Mac menu bar and reads local conversations from the Codex desktop app and CLI.

## Pick up where you left off

In Re:Mind, click **Recap now** or press **⌘R**. In another app, click the handwritten **R** in the menu bar. If there's a reminder beside it, the click opens that reminder's recap. Right-click or Control-click for more options.

A manual recap checks for new conversations, even if you were browsing an older week. It shows the latest task you can resume, up to three other recent topics and one question worth a second look, when available. If the newest turn is still in progress, an earlier reply from the same topic and conversation may appear separately.

Use **Open chat** to open the thread in Codex. **Draft follow-up** gives you a draft to edit or copy. You choose whether to send it. Esc closes the recap and takes you back to your place, including a paused replay or an unsent draft.

## Change language and appearance

The **globe** in the top toolbar shows the current language. Click it once to switch between English and Simplified Chinese. Click the **moon** for dark mode or the **sun** for light mode. Both choices are saved separately on this Mac.

The interface, Mac menus and reminder labels change together. Your selected period and replay position stay in place. Original prompts, replies, topic names and your notes stay in the language you wrote them in.

## Find your way around

| View | What you can do |
| --- | --- |
| Recap | Start with the five highlighted topics, switch to **Tasks** for recent tasks or expand a topic to see the underlying questions and replies. **Last time** points to the latest available task in the selected period. |
| Time map | Click **Play** or step through the conversation with the arrow keys. Select a stop to correct the topic of a single prompt or a whole thread. |
| Topic map | Choose a branch to browse the questions behind it and follow that topic over time. |
| Journal | Compare daily activity, switches and estimated time. Pick a date and click **Write a note** to leave a note. |

Choose today, yesterday, this week, last week, the last 7 or 30 days, or the past year. The four views share the selected period. Weeks start on Monday.

**⌘K** searches topics, tasks, prompt excerpts and dates. **⌘O** opens the default recap. **⇧⌘R** rechecks the local index.

## When reminders appear

Open **Reminders** to choose reminders. Click a row to preview it with your own history. You can pause all reminders and still open a manual recap.

| When | Menu bar label | What you see |
| --- | --- | --- |
| Monday morning | Last week | The previous Monday through Sunday |
| Other mornings | Morning | Yesterday, or the most recent earlier day with activity |
| Noon to just before 4 pm | Afternoon | The most recent stretch of conversation |
| Returning after a break at other times | Resume | Where the latest discussion paused |

Re:Mind checks when you switch back to Codex, wake your Mac or resume your Mac session. The dot is part of the R. A short label appears next to it when a recap is waiting. The reminder itself doesn't show conversation text or open a window.

Times follow Shanghai time (UTC+8). Morning prompts appear before the first recorded input or reminder of the day. Other return reminders require at least 45 minutes since both your last return and your last prompt. Reminders are at least 90 minutes apart and quiet from 11 pm to 6 am. A run of related questions or rapid topic switches can also suppress them.

Closing the window leaves Re:Mind in the menu bar. **⌘Q** quits it. Re:Mind doesn't add a login item, run a scheduled job or poll in the background.

## How to read a recap

- **Topics and tasks.** Conversation titles, nearby prompts and an optional local vocabulary help group related work. A short follow-up can stay with the previous task. Pins, activity across days, prompt and task counts, and recency help select the highlights. You can correct misclassifications.
- **Progress.** Re:Mind can match optional task notes to the source, topic, timestamps and record IDs. Manual corrections take precedence. Otherwise it tries to show an excerpt from the final reply to that turn, up to the selected cutoff. It falls back to the task title. An old reply describes what was said at the time. Re:Mind doesn't check current Git history, files or experiment results.
- **Questions.** A question can resurface if you switched topics soon after asking it, came back to the subject or pinned it. You may already have resolved it elsewhere. You can pick another, pin it, snooze it for three days or dismiss it. The original conversation stays intact.
- **Attention.** The time map shows sequence and return visits. A gap over 30 minutes breaks a session by default, adjustable to 15 or 60 minutes. The journal assigns at most five minutes of the gap to the preceding prompt and adds nothing after the last one. This estimate can include waiting and miss thinking time.

The walking app in the README is a fictional example with prepared task notes. A fresh install can work without either optional file below. The wording and detail of automatic recaps will vary.

## Local data and privacy

Re:Mind opens `~/.codex/state_*.sqlite` and `~/.codex/thread_history_*.sqlite` read-only and considers up to 365 calendar days of indexed user input. It filters recognizable background messages, subagent work and inherited history. Images, oversized messages and missing index entries can leave gaps. The bundled web interface blocks external connections. Excerpts are processed in memory with best-effort redaction. Check for sensitive content before sharing screenshots.

New installations store data in `~/Library/Application Support/ReMind/`. Existing MindMap journals can continue using `~/Library/Application Support/MindMap/`. The application identifier is retained for upgrades.

| File | Contents |
| --- | --- |
| `preferences.json` | Journal notes, pins, snoozes, completed items, corrections and settings |
| `history.json` | Optional imported labels, vocabulary and connections across dates |
| `recap-notes.json` | Optional task titles, linked record IDs, availability times and progress notes |

These files stay outside the repository and app bundle. Re:Mind doesn't add its own encryption. For screen sharing, enable **Hide prompts and notes in the menu bar** in settings to hide prompt and journal text in the right-click menu.

## If a conversation is missing

Try **1 year** and search with **⌘K**. Check **Include follow-ups within a turn** if a follow-up is missing. Open **Settings and sources** for the dates covered, then press **⇧⌘R** to recheck the local index.

Opening a thread requires a local handler for `codex://threads/`, usually the Codex desktop app. You can also copy the draft into another conversation.
