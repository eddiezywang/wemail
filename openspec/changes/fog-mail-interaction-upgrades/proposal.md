# Proposal: fog-mail-interaction-upgrades

## Why

Fog Mail 竞品逐帧分析（`wemail-home/WEMAIL-FOG-ZAYNHAO-ANALYSIS-20261128.md` 第 5 节）提炼出 8 项「必抄」交互，其中第 2 项（发送进度顶部胶囊，PR #24）已落地。本变更完成其余 7 项，使 WeMail 的阅读/列表/多账号体验达到 Fog Mail 实测的手感标准，全部遵循设计契约（tasteskill motion 层：150/120/90ms、唯一 UI 缓动 cubic-bezier(.2,.8,.2,1)、transform/opacity only、入场一次、滚动零触发）。

## What Changes

1. **阅读器底部动作条**：详情底部悬浮胶囊 `完成(E)│稍后(L)│星标(S)│回复(R)`，键位字母直接标注在按钮上；E/L/S/R 全局快捷键仅在阅读器聚焦时生效。
2. **列表双行极简 + 预览清洗**：MailItem 收敛为「头像/徽章 + 发件人 + 主题 + 时间」双行结构；snippet 预览默认隐藏（清洗营销噪声后仍供搜索/无障碍）；行高收窄、密度档与现有虚拟列表兼容。
3. **首页三区分组 + 折叠 + 头像徽章计数**：首页问候语下方按 来信(人)/待读(Newsletter/更新)/通知(系统) 三区组织，区头带计数与折叠 chevron；问候语内计数用发件人头像徽章串呈现。
4. **⌘K 完整规格**：空查询=导航直达分组（收件箱/稍后/星标/所有邮件/已发送/草稿/设置…）；输入后四组=邮件（第一行恒为「搜索邮件 "query"」）/发件人/附件/命令；命令组带快捷键标注；底部固定当前账号身份行。
5. **账号切换三件套**：切换时底部滑出旧账号身份卡（头像+名称+邮箱+provider 图标，200ms 6px 下落出场、120ms 收回）；整窗内容 crossfade；每账号 accent 主题色整窗重着色。
6. **单栏⇄双栏自适应**：窄窗口（<1080px 内容宽）单栏模式（列表全宽，点开进详情带返回），宽窗口双栏；切换走 200ms transform 过渡。
7. **兜底头像系统 + 首次同步愉悦化**：无头像发件人按名称散列分配粉彩渐变+首字母/表情的确定性头像；账号首次同步期间给确定性进度动画（纸飞机意象）。

## Impact

- Affected specs（全部新增）: reader-actions, mail-list-density, home-groups, command-palette-search, account-switching, panes-responsive, sender-avatars
- Affected code:
  - `app/components/email-panel/EmailPanelToolbar.tsx`、`app/components/EmailPanel.tsx`（动作条）
  - `app/components/wemail/MailItem.tsx`（密度）
  - `app/routes/folder.tsx` / `inbox.tsx` / `smart-tags.tsx` 与 `MailList`（分组/问候）
  - `app/components/CommandPalette.tsx`（四组规格）
  - `app/components/Sidebar.tsx`、`app/hooks/useUIStore.ts`、`app/styles/tokens.css`（账号切换/accent）
  - `app/routes/_workbench.tsx`（单双栏断点）
  - `app/components/wemail/SenderAvatar.tsx`（新）等
- 版本：package.json 1.1.6 → 1.1.6-dev（本地验证构建用）
- 不改变：发送链路时序（P0-1/PR #24 已定）、后端/服务器代码、现有快捷键除新增 E/L/S/R 阅读器位
