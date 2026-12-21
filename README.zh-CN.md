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

周五，你确认了城市漫步 App 里的四条路线都能在飞行模式下打开。周一回来，还记得周二留在另一个会话里的问题吗？

> **没信号时走错了路，地图还能帮我重新规划吗？**

**上周回顾**把八个 Codex 会话归成五个话题。展开「离线地图」看进展，再点右侧便签上的**继续这个问题**。Re:Mind 会帮你起草下一句追问，你可以编辑后复制到原会话。

<p align="center">
  <a href="screenshots/week-zh.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/week-zh.png" />
      <img src="screenshots/week-zh.gif" width="100%" alt="八个会话归成五个话题。展开离线地图的五项任务，从右侧便签打开离线重新规划的测试草稿。" />
    </picture>
  </a>
</p>

## 🔔 回来时，轻轻提醒一下

周一早上回看上周，午休后接上离开前的讨论。唤醒 Mac 或切回 Codex 时，如果有回顾，菜单栏里的手写 **R** 旁会出现一个短标题。点一下就能看。

看完点一下**已阅**，手绘的勾落下，彩纸散开。想知道下次会回顾什么？点铃铛看预计时间和话题，再进**管理时机**选择你想收到的提醒。

<p align="center">
  <a href="screenshots/reminders-zh.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/outlook-zh.png" />
      <img src="screenshots/reminders-zh.gif" width="100%" alt="勾选周一回顾卡上的已阅，彩纸散开。点铃铛查看下一次回顾，再打开管理时机，启用旧探索有新线索。" />
    </picture>
  </a>
</p>

[八种回顾时机](screenshots/reminders-zh.png)都可以单独开关。打开**旧探索有新线索**后，隔几天在另一个会话聊到离线地图时，Re:Mind 可以带回上次的问题和回复。想安静一会儿，点**暂停提醒**。

## 🗺️ 50 分钟里，话题换了七次

在**时间地图**里点**回放**，跟着圆点看一遍周二上午。10:06 还在问走错路怎么办，六分钟后，你已经在改语音导览的转弯提示。

<p align="center">
  <a href="screenshots/time-zh.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/time-zh.png" />
      <img src="screenshots/time-zh.gif" width="100%" alt="深色时间地图以两倍速回放周二 09:44 到 10:34 的八个停靠点，圆点沿彩色轨迹在四个话题之间移动。" />
    </picture>
  </a>
</p>

[查看完整时间地图](screenshots/time-zh.png)，看看哪些问题后来又被提起。

## 🧭 只记得话题，想不起哪天聊的？

在**话题地图**上点「离线地图」，右边会列出你问过的问题。点**沿时间追踪**，看看这个话题怎么从选定地图范围，一路走到飞行模式测试。也可以按 <kbd>⌘</kbd> <kbd>K</kbd> 直接搜索。

<p align="center">
  <a href="screenshots/topics-zh.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/topics-zh.png" />
      <img src="screenshots/topics-zh.gif" width="100%" alt="悬停时手绘分支亮起。选中离线地图，查看五个意图，再沿时间追踪这一周的进展。" />
    </picture>
  </a>
</p>

## ✍️ 给明天的自己留句话

**观察日志**按顺序列出每天聊过的话题。点周五的柱子，写下明天想试的一件事。

> 明天开飞行模式，在第一个路口故意走错一次。

点右上角的**立即回顾**，或按 <kbd>⌘</kbd> <kbd>R</kbd>，这句话就会和最近的进展一起出现。

<p align="center">
  <a href="screenshots/journal-zh.gif">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="screenshots/journal-zh.png" />
      <img src="screenshots/journal-zh.gif" width="100%" alt="从周二切到周五，在当天的日志写下测试计划。打开立即回顾，手记出现在最近进展下方，点已阅回到日志。" />
    </picture>
  </a>
</p>

## 开始使用

准备一台运行 macOS 14 或更高版本的 Mac，安装带 Swift 的 Xcode 命令行工具，并确保本机有 Codex 对话记录。当前版本从源码构建。

```sh
git clone https://github.com/ababdotai/Re-Mind.git
cd Re-Mind
./scripts/build.sh
open .build/ReMind.app
```

点顶部的**地球图标**，一键切换中文和英文。点旁边的**月亮或太阳**，切换深色和浅色。两项选择都会保存在这台 Mac 上，对话和手记保留原文。

第一次打开，按 **⌘R** 看看上次停在哪里。想试试周一的回顾，打开「设置 → 主动提醒」，点「周一开工」旁的眼睛图标。关闭窗口后，Re:Mind 留在菜单栏。按 **⌘Q** 完全退出，提醒随之停止。

## 🔐 对话留在你的 Mac 上

Re:Mind 只读访问本机 Codex 历史，不需要 API 密钥，不调用云端模型，也不会替你发送草稿。主动提醒仅在应用运行时生效，时间按上海时区计算。

目前只接入 **Codex**。动图和截图均使用虚构对话与示例笔记。一个问题没再出现，可能已经解决，也可能只是搁下了。你可以置顶、推迟或收起它，原始对话会保留。

[回顾依据与使用指南](docs/guide.zh-CN.md) · [构建和测试](docs/development.md) · [问题与建议](https://github.com/ababdotai/Re-Mind/issues)
