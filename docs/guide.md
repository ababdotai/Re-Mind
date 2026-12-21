# Using Re:Mind

[Product overview](../README.md) · [简体中文](guide.zh-CN.md) · [Build and test](development.md)

Re:Mind runs in the Mac menu bar and reads local conversations from the Codex desktop app and CLI.

## Pick up where you left off

In Re:Mind, click **Recap now** or press **⌘R**. In another app, click the handwritten **R** in the menu bar. If there's a reminder beside it, the click opens that reminder's recap. Right-click or Control-click for more options.

A manual recap checks for new conversations, even if you were browsing an older week. It shows the latest task you can resume, up to three other recent topics and one question worth a second look, when available. If the newest turn is still in progress, an earlier reply from the same topic and conversation may appear separately.

Use **Open chat** to open the thread in Codex. **Draft follow-up** gives you a draft to edit or copy. You choose whether to send it. Esc closes the recap and takes you back to your place, including a paused replay or an unsent draft.

When you finish reading, click the hand-drawn box or **Mark as read**. A check appears with a burst of confetti, then the recap closes. The check applies only to this recap. Tasks and questions stay open. Closing with × or Esc and trying a preview in Settings leave no read mark. With Reduce Motion enabled, you’ll see a still check and “Got it!” instead.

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

Click **Reminders** in the toolbar to see when your next recap might appear and which topic it could cover. On Monday morning, for example, you might see an invitation to revisit last week’s offline maps project before noon. Click outside the popover or press Esc to close it.

![On Monday morning the bell suggests revisiting last week’s progress on offline maps before noon.](../screenshots/outlook-en.png)

The estimate uses your current activity, choices and quiet rules. A new prompt or a return to Codex can change it. If you only selected **Long task reply** and the reply is still pending, the bell explains what will trigger the recap. Checking the bell doesn’t trigger a reminder.

Click **Pause** for some quiet and **Resume** to keep your previous choices. **Recap now** stays available.

Choose **Manage reminders** or press **⌘,** to open **Settings → Reminders**. Click a name or switch to change a moment. Click the eye to preview a recap and close it to keep choosing. **Recaps and data** contains your source, grouping preferences and privacy controls.

### Choose when to get a recap

The first four moments are on by default. The other four are opt-in. Upgrading keeps your choices. If you switch them all off, turn any one back on or use the main switch to restore the four defaults.

| Moment | Menu bar label | When and what you see |
| --- | --- | --- |
| Monday morning | Last week | Between 6 am and noon, before your first prompt, review the previous Monday through Sunday. |
| Other mornings | Morning | Between 6 am and noon, before your first prompt, revisit yesterday or the last day with activity. |
| After lunch | Afternoon | From noon to 4 pm, pick up the last conversation after at least 45 minutes away. |
| After a break | Resume | At other times, resume the latest stretch of conversation after at least 45 minutes away. |
| Evening wrap-up | Wrap up | Between 8 and 11 pm on an active day, revisit today and leave a note for tomorrow. |
| Returning to a chat | Revisit | Ask again in a chat after at least 3 days. See the previous question and reply beside your new prompt. |
| Related question | Related | When a topic returns in another chat after at least 3 days, compare the two questions. |
| Long task reply | Reply | Check the final reply to a turn that lasted at least 10 minutes. |

Re:Mind checks when you switch back to Codex, wake your Mac or resume your Mac session. A short label beside the handwritten **R** invites you to click. The reminder itself shows no chat text and opens no window. Closing the window leaves Re:Mind in the menu bar. **⌘Q** quits it. There is no login item, scheduled pop-up or background polling.

Times follow Shanghai time (UTC+8). Morning recaps require no earlier prompt or reminder that day. A break starts with your last return or prompt, whichever came later. The evening recap appears at most once a day. For topics and tasks, only the most recent matching activity in the past 90 minutes can trigger a reminder. Previews can use older examples. Topic matches rely on local labels and can be wrong. Simply opening a chat won't trigger a reminder. A final reply doesn't guarantee that a task succeeded.

### Choose when to stay quiet

Both options are on by default. Turn either off independently.

- **Deep focus** applies when the last three prompts in 20 minutes were on the same topic.
- **Rapid switching** applies after at least three topic switches in 20 minutes.

Re:Mind estimates these patterns from prompts. Reminders always stay at least 90 minutes apart and pause from 11 pm to 6 am.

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

These files stay outside the repository and app bundle. Re:Mind doesn't add its own encryption. For screen sharing, open **Settings → Recaps and data** and enable **Hide details in the menu bar and reminder popover**. This hides prompt and journal text in the right-click menu and topic names in the popover.

## If a conversation is missing

Try **1 year** and search with **⌘K**. Check **Include follow-ups within a turn** if a follow-up is missing. Click the chat count under the recap title or open **Settings → Recaps and data** for the dates covered, then press **⇧⌘R** to recheck the local index.

Opening a thread requires a local handler for `codex://threads/`, usually the Codex desktop app. You can also copy the draft into another conversation.
