# Design: fog-mail-interaction-upgrades

## Context

WeMail 渲染层为 React Router + zustand + Tailwind（4px 栅格、语义字号 token、Geist/暖灰纸感）。动效设计契约见 `wemail-home/WEMAIL-FOG-ZAYNHAO-ANALYSIS-20261128.md` 第 6 节：hover 150/120ms、按压 90ms、浮层 200/120ms、唯一 UI 缓动 cubic-bezier(.2,.8,.2,1)、入场 cubic-bezier(.22,1,.36,1)、只动 transform/opacity、入场动画只在挂载时出现一次、滚动触发浮现一律禁止、motion-reduce 退化为静止。

## Goals

- 七项交互全部落地且视觉语言与现有 paper/ink/coral token 一致（不引入新色，accent 重着色用既有 accent 变量乘法）。
- 不破坏现有键盘体系（⌘K 面板、Cmd/Ctrl+Enter 发送、方向键列表导航）与虚拟列表性能（行高变化须同步 rowHeight 常量与 memo 比较）。

## Decisions

### D1. 底部动作条 = 独立胶囊组件，不并入 Toolbar
`EmailActionBar.tsx`（新）挂在 EmailPanel 详情根部底部居中，`fixed` 于面板内（absolute bottom-4），四键+分隔线+键位角标（`<kbd>` 风格 12px）。动作复用 EmailPanel 现有回调（完成=标记已读+归档语义走现有 moveEmail；稍后=现有 snooze/Later；星标=toggleStar；回复=onReply）。快捷键用现有全局 keydown 体系在 EmailPanel 聚焦时拦截 E/L/S/R（输入框聚焦时不拦截）。

### D2. 列表密度：隐藏 snippet，不改数据
MailItem 保留 snippet prop（搜索高亮与无障碍用），渲染层按密度档（默认 compact 双行）隐藏；`mailItemPropsEqual` 与行高常量同步调整。虚拟列表行高来源统一为一个导出常量，避免双源。

### D3. 首页三区 = 列表上方分组头，不动查询层
首页列表在渲染层按现有分类字段切成三区（人来信=会话/个人域名；待读=newsletter 类；通知=系统通知类），区头为可折叠 sticky 行（计数+chevron，折叠态存 useUIStore 持久化字段）。问候语计数徽章串直接用各区前 N 个发件人头像（SenderAvatar 16px 负 margin 叠放）。

### D4. ⌘K 四组 = Palette 增加 source 维度，第一行恒为搜索锚点
CommandPalette 已有 section 分组；新增：query 非空时组序固定 [搜索邮件(高亮锚点，回车进结果页并带 query), 邮件命中, 发件人, 附件, 命令]；query 为空时组序=导航直达（现有命令的导航子集）。底部身份行读 useCurrentAccount。附件组数据源用现有 mailDatabase 查询（按文件名 includes，上限 5 条）。

### D5. 账号切换三件套走 CSS 变量 + 一次性动画层
- accent：tokens.css 增加 `--accent` 由 JS 在切换时按账号主题写入（账号→色相映射表），主色/焦点色引用 `var(--accent)`。
- crossfade：切换瞬间给 workbench 主区挂一次性 class（opacity .0→1 200ms），动画结束移除。
- 身份卡：`AccountSwitchCard.tsx`（新）固定左下、由切换事件驱动（监听账号 store 变更 diff），200ms 6px 滑入、1.6s 后 120ms 收回。

### D6. 单双栏断点
workbench 主区用 container query（或窗口宽度 hook，<1080px 单栏）。单栏下列表占满、详情全屏覆盖（translate-x 过渡 200ms），详情头部已有返回（EmailPanelToolbar onBack）。

### D7. 兜底头像 = 确定性散列
`SenderAvatar.tsx`（新）：对 sender 字符串做简单散列 → 12 组粉彩渐变对 + 首字母；同发件人永远同头像。邮件列表/首页徽章/账号身份卡共用。首次同步动画：账号添加后同步期间在首页问候区显示纸飞机漂浮动画（CSS keyframes，transform only，完成后消失）。

## Risks / Trade-offs

- 列表行高变化影响虚拟列表与既有截图基线 → 行高常量单点修改 + 全量 renderer 测试兜底。
- E/L/S/R 与现有快捷键冲突风险 → 只在详情可见且无输入焦点时生效，实现时先跑现有 shortcut 测试。
- accent 变量未覆盖所有用色点 → 第一版只染侧栏激活态/主按钮/焦点环，逐步替换硬编码 coral。

## Migration Plan

1. 分支 `feat/fog-interaction-upgrades`，按 tasks.md 顺序逐项提交，每项过 typecheck + 相关 renderer 测试。
2. 全部完成后版本号 1.1.6 → 1.1.6-dev，`npm run package:desktop:dir` 构建开源解包版启动验证。
3. 验证通过后由用户决定是否合入 main。

## Open Questions

- 「完成」的归档语义在 WeMail 对应哪个目标文件夹（Archive vs All Mail 已读）？实现时按现有 moveEmail 能力取「标记已读 + 移动到 Archive（若无则仅已读+关面板）」。
