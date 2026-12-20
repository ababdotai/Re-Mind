<h1 align="center">
  <img src="screenshots/cover-zh.png" alt="Re:Mind — 上次，想到哪儿了？" width="100%" />
</h1>

<p align="center">
  <strong>Re:Mind -- Proactively Helping Recap Your Mind Across Agents</strong><br/>
  从 Mac 菜单栏回到上次的对话，捡起那个差点忘了追问的问题。
</p>

<p align="center">
  <a href="#开始使用"><strong>🚀 开始使用</strong></a> ·
  <a href="docs/guide.zh-CN.md">使用指南</a> ·
  <a href="README.md">English</a>
</p>

<p align="center">macOS 14+ &nbsp; · &nbsp; Codex 桌面端与 CLI &nbsp; · &nbsp; 本机处理 &nbsp; · &nbsp; 中英文界面</p>

## ☕ 周一早上，接着哪件事做？

你在做一款城市漫步 App。周五，四条步行路线终于都能在飞行模式下打开。还记得周二问过的这句话吗？

> **没信号时走错了路，地图还能帮我重新规划吗？**

一周的讨论散落在八个 Codex 会话里。你记得地图能用了，却差点忘了还得试着走错一次。

Re:Mind 把散落在各个对话里的内容按**话题和任务**串起来。打开上周回顾，左边是周五的进展，右边的便签留着周二的问题。点「接着做」回到最近的会话，或点「继续这个问题」写下一次追问。

<img src="screenshots/week-zh.png" alt="上周回顾把八个会话归入五个话题，左边是离线地图的进展，右边是走错路后能否重新规划的便签。" width="100%" />

## 🔔 等你回来，轻轻提醒一下

唤醒 Mac 或切回 Codex 时，如果有回顾，菜单栏里的手写 **R** 旁会出现一个短标题。想看时，点一下就好。

- **周一开工。** 回顾上一个完整自然周。其他早晨，回到最近有记录的那一天。
- **午休回来，或离开了一阵。** 接上离开前的最后一段讨论。点「主动提醒」选择时机。
- **随时想回顾。** 在 Re:Mind 里点「立即回顾」或按 <kbd>⌘</kbd> <kbd>R</kbd>，看手头的任务、最近还在做的事，以及一个值得再想想的问题。按 Esc 回到刚才的位置。

<p align="center">
  <img src="screenshots/now-zh.png" width="377" alt="此刻回顾列出最近的飞行模式测试、其他三个话题和一个值得再想想的问题。" />
  <img src="screenshots/reminders-zh.png" width="386" alt="主动提醒设置中，周一开工、平日早晨、午后回来和离开一阵后均可单独开关或预览。" />
</p>

## 🗺️ 注意力都去了哪里？

周二 10:06，你问了走错路怎么办。六分钟后，你已经在改语音导览的转弯提示。打开**时间地图**，可以回放这几次切换，也能看见你后来哪天又回到了离线地图。

<img src="screenshots/time-zh.png" alt="深色模式下的时间地图记录了 50 分钟内的七次话题切换，从 10:06 的离线走错路问题转到了 10:12 的语音提示。" width="100%" />

只记得聊过什么，想不起是哪一天？从**话题地图**点进一个分支，或者按 <kbd>⌘</kbd> <kbd>K</kbd> 搜索。离开前，还可以在**观察日志**给下次的自己留一句话。

> 明天开飞行模式，在第一个路口故意走错一次。

## 开始使用

准备一台运行 macOS 14 或更高版本的 Mac，安装带 Swift 的 Xcode 命令行工具，并确保本机有 Codex 对话记录。当前版本从源码构建。

```sh
git clone https://github.com/ababdotai/Re-Mind.git
cd Re-Mind
./scripts/build.sh
open .build/ReMind.app
```

点顶部的**地球图标**，一键切换中文和英文。点旁边的**月亮或太阳**，切换深色和浅色。两项选择都会保存在这台 Mac 上，对话和手记保留原文。

第一次打开，按 **⌘R** 看看上次停在哪里。想提前看看周一会收到什么，点「主动提醒 → 周一开工」。关闭窗口后，Re:Mind 留在菜单栏。按 **⌘Q** 完全退出，提醒随之停止。

## 🔐 对话留在你的 Mac 上

Re:Mind 只读访问本机 Codex 历史，不需要 API 密钥，不调用云端模型，也不会替你发送草稿。主动提醒仅在应用运行时生效，时间按上海时区计算。

目前只接入 **Codex**。截图使用虚构对话和示例任务笔记。一个问题没再出现，可能已经解决，也可能只是搁下了。你可以置顶、推迟或收起它，原始对话会保留。

[回顾依据与使用指南](docs/guide.zh-CN.md) · [构建和测试](docs/development.md) · [问题与建议](https://github.com/ababdotai/Re-Mind/issues)
