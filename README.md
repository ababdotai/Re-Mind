<h1 align="center">
  <img src="screenshots/cover-en.png" alt="Re:Mind — Where did I leave off?" width="100%" />
</h1>

<p align="center">
  <strong>Re:Mind -- Proactively Helping Recap Your Mind Across Agents</strong><br/>
  From your Mac menu bar, pick up a Codex task or revisit a question you left open.
</p>

<p align="center">
  <a href="#get-started"><strong>🚀 Get started</strong></a> ·
  <a href="docs/guide.md">User guide</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">macOS 14+ &nbsp; · &nbsp; Codex desktop &amp; CLI &nbsp; · &nbsp; On-device &nbsp; · &nbsp; English &amp; Simplified Chinese</p>

## ☕ Monday morning. Which chat was it?

By Friday, all four routes in your walking app opened in airplane mode. But buried in Tuesday’s chat was another question.

> **If I miss a turn with no signal, can the app reroute me?**

Eight Codex conversations later, it’s easy to remember that the map works and forget to test the wrong turn.

Re:Mind groups your conversations by **topic and task**. The weekly recap puts Friday’s result beside Tuesday’s question. Click **Resume** to reopen the latest thread, or **Follow up** to draft a follow-up to the earlier one.

<img src="screenshots/week-en.png" alt="Weekly recap grouping eight Codex conversations into five topics. A note beside Offline maps brings back Tuesday’s question about a wrong turn." width="100%" />

## 🔔 A quiet reminder when you come back

When you wake your Mac or switch back to Codex, a short label can appear beside the handwritten **R** in the menu bar. Click it when you’re ready.

- **Monday morning.** Revisit the past week. On other mornings, catch up on the last day you used Codex.
- **After lunch or a long break.** Pick up the last stretch of conversation.
- **A question resurfaces.** You mention offline maps in another chat days later. Bring back the earlier question and reply to check whether you ever tested that wrong turn.
- **Any time.** Click **Recap now** or press <kbd>⌘</kbd> <kbd>R</kbd> in Re:Mind. See your latest task, other recent work and a question worth revisiting. Click **Mark as read** for a handwritten check and a burst of confetti, then pick up where you left off. Esc just closes the recap.

Click **Reminders** to see when your next recap might appear and which topic it could bring back. Choose **Pause** for a quiet stretch. **Manage reminders** takes you straight to the eight moments and two quiet rules in Settings.

<p align="center">
  <img src="screenshots/now-en.png" width="364" alt="Recap now shows the airplane mode test, three other topics and the question about rerouting." />
  <img src="screenshots/reminders-en.png" width="399" alt="Four of eight reminders are selected. Both quiet rules are enabled for deep focus and rapid switching." />
</p>

## 🗺️ See where your attention went

At 10:06 on Tuesday you asked about the wrong turn. Six minutes later you were shortening voice prompts. The **Time map** lets you replay those switches and see when you returned to the topic.

<img src="screenshots/time-en.png" alt="Time map in dark mode tracing seven topic changes in 50 minutes. The offline detour question at 10:06 leads to audio prompts at 10:12." width="100%" />

Remember the subject but not the date? Open the **Topic map** or press <kbd>⌘</kbd> <kbd>K</kbd>. In **Journal**, leave a note for next time.

> Turn on airplane mode and deliberately miss the first turn.

## Get started

You’ll need a Mac running macOS 14 or later, Xcode Command Line Tools with Swift, and local Codex conversations. Build the app from source.

```sh
git clone https://github.com/ababdotai/Re-Mind.git
cd Re-Mind
./scripts/build.sh
open .build/ReMind.app
```

Click the **globe** in the toolbar to switch between English and Simplified Chinese. Click the **moon or sun** for dark or light mode. Re:Mind remembers both choices on this Mac and leaves your conversations as written.

Try **⌘R** for your first recap. To preview a Monday recap, open **Settings → Reminders** and click the eye beside **Monday morning**. Close the window to keep Re:Mind in the menu bar. **⌘Q** quits the app and stops reminders.

## 🔐 Your conversations stay on your Mac

Re:Mind reads local Codex history in read-only mode. It needs no API key, makes no cloud model calls and never sends a draft for you. Reminders run while the app is open and follow Shanghai time.

Today Re:Mind supports **Codex only**. The screenshots use fictional conversations and sample task notes. You might have settled a question elsewhere. Pin it, snooze it or dismiss it without changing your Codex history.

[How recaps work](docs/guide.md) · [Build and test](docs/development.md) · [Issues and feedback](https://github.com/ababdotai/Re-Mind/issues)
