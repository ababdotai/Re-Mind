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

By Friday, all four routes in your walking app opened in airplane mode. It’s Monday now. Do you remember the question you left in another chat on Tuesday?

> **If I miss a turn with no signal, can the app reroute me?**

The weekly recap groups eight Codex chats into five topics. Expand **Offline maps** to see what you tried. Click **Follow up** on the note for a draft you can edit and copy back into the original chat.

<p align="center">
  <a href="screenshots/week-en.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/week-en.png" />
      <img src="screenshots/week-en.gif" width="100%" alt="Eight chats become five topics. Expand Offline maps to see five tasks, then open a follow-up draft about testing a wrong turn." />
    </picture>
  </a>
</p>

## 🔔 A quiet reminder when you come back

Revisit last week on Monday morning or pick up your last conversation after lunch. When you wake your Mac or return to Codex, a short label can appear beside the handwritten **R** in the menu bar. Click when you’re ready.

Click **Mark as read** for a hand-drawn check and a burst of confetti. Open **Reminders** to see the likely time and topic of your next recap. Choose **Manage reminders** to decide when you’d like a nudge.

<p align="center">
  <a href="screenshots/reminders-en.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/outlook-en.png" />
      <img src="screenshots/reminders-en.gif" width="100%" alt="Mark a Monday recap as read, check the next possible recap and enable Related question in reminder settings." />
    </picture>
  </a>
</p>

One of the [eight reminder options](screenshots/reminders-en.png) is **Related question**. Turn it on to bring back an earlier exchange when the topic comes up in another chat days later. Choose **Pause** for a quiet stretch.

## 🗺️ Seven topic switches in 50 minutes

Press **Play** on the **Time map** and follow the dot through Tuesday morning. At 10:06 you asked about a wrong turn. Six minutes later you were shortening the audio guide’s turn prompts.

<p align="center">
  <a href="screenshots/time-en.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/time-en.png" />
      <img src="screenshots/time-en.gif" width="100%" alt="The dark time map replays eight stops from 09:44 to 10:34 at double speed. A dot follows the colored line across four topics." />
    </picture>
  </a>
</p>

[See the full time map](screenshots/time-en.png) to see which questions came up again.

## 🧭 Remember the topic but not the date?

Select the **Offline maps** branch on the **Topic map**. The questions you explored appear on the right. Choose **Follow in time** to trace just that topic, from choosing the map boundary to testing airplane mode. You can also search with <kbd>⌘</kbd> <kbd>K</kbd>.

<p align="center">
  <a href="screenshots/topics-en.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/topics-en.png" />
      <img src="screenshots/topics-en.gif" width="100%" alt="Hover over a hand-drawn branch, select Offline maps and follow five related questions through the week." />
    </picture>
  </a>
</p>

## ✍️ Leave a note for next time

The **Journal** shows the topics you visited each day, in order. Pick Friday’s bar and leave yourself one concrete next step.

> Tomorrow, try a wrong turn in airplane mode.

Click **Recap now** or press <kbd>⌘</kbd> <kbd>R</kbd> to see your note alongside your latest progress.

<p align="center">
  <a href="screenshots/journal-en.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/journal-en.png" />
      <img src="screenshots/journal-en.gif" width="100%" alt="Switch from Tuesday to Friday, write down the test plan, then open a quick recap to find the note beneath your latest result." />
    </picture>
  </a>
</p>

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

Today Re:Mind supports **Codex only**. All recordings and screenshots use fictional conversations and sample notes. You might have settled a question elsewhere. Pin it, snooze it or dismiss it without changing your Codex history.

[How recaps work](docs/guide.md) · [Build and test](docs/development.md) · [Issues and feedback](https://github.com/ababdotai/Re-Mind/issues)
