# Tasks: fog-mail-interaction-upgrades

## 1. 阅读器底部动作条（reader-actions）

- [x] 1.1 新建 `EmailActionBar.tsx`：底部居中悬浮胶囊，四键（完成/稍后/星标/回复）+ `<kbd>` 键位角标，动效按契约（150/120/90ms、按压 scale .985、入场一次 200ms）
- [x] 1.2 EmailPanel 详情根部挂载动作条；回调映射到现有能力（完成=已读+归档、稍后=现有 Later、星标、回复）
- [x] 1.3 E/L/S/R 快捷键：仅详情可见且焦点不在输入框时生效；S 与现有逻辑不冲突
- [x] 1.4 回归测试：动作条渲染 + 快捷键拦截 + 输入焦点不误触

## 2. 列表双行极简（mail-list-density）

- [x] 2.1 MailItem 密度档：默认隐藏 snippet 预览（prop 保留），行结构=头像 + 发件人+主题 + 时间
- [x] 2.2 行高常量单点化并同步虚拟列表；`mailItemPropsEqual` 更新
- [x] 2.3 搜索态保留高亮 snippet 行（密度档仅在普通浏览态收起）
- [x] 2.4 回归：MailList 测试更新 + 虚拟列表无空洞

## 3. 首页三区 + 折叠 + 头像徽章计数（home-groups）

- [x] 3.1 分组规则：人来信/待读/通知 三区（渲染层切片，不动查询）
- [x] 3.2 区头组件：计数 + 折叠 chevron（200ms 展收，状态持久化 useUIStore）
- [x] 3.3 问候语头像徽章串：各区前 N 个发件人头像叠放 + 计数
- [x] 3.4 回归：分组切片正确性 + 折叠持久化

## 4. ⌘K 完整规格（command-palette-search）

- [x] 4.1 空查询=导航直达分组（现有导航命令子集，固定顺序）
- [x] 4.2 非空查询四组固定序：搜索邮件锚点行（高亮，回车带 query 进结果页）→ 邮件 → 发件人 → 附件（mailDatabase 文件名查询，上限 5）→ 命令
- [x] 4.3 命令组快捷键角标；底部固定当前账号身份行
- [x] 4.4 回归：组序稳定性 + 锚点行行为 + 附件查询

## 5. 账号切换三件套（account-switching）

- [x] 5.1 `--accent` 变量接入：账号→色相映射，切换时写入 tokens；侧栏激活态/主按钮/焦点环引用
- [x] 5.2 整窗 crossfade：切换时主区一次性 opacity 过渡（200ms，动画后移除 class）
- [x] 5.3 `AccountSwitchCard.tsx`：切换时左下滑出旧账号身份卡（头像+名+邮箱+provider 图标），200ms/6px 入场，1.6s 后 120ms 收回
- [x] 5.4 回归：切换流程无闪烁、卡片出现/收回时序

## 6. 单栏⇄双栏自适应（panes-responsive）

- [x] 6.1 断点 hook：<1080px 单栏
- [x] 6.2 单栏：列表全宽、详情覆盖式滑入（200ms translate-x）+ 返回
- [x] 6.3 回归：两档宽度布局、详情返回路径

## 7. 兜底头像 + 首次同步愉悦化（sender-avatars）

- [x] 7.1 `SenderAvatar.tsx`：名称散列 → 12 组粉彩渐变 + 首字母；列表/徽章/身份卡共用
- [x] 7.2 接入 MailItem 与首页徽章串
- [x] 7.3 首次同步动画：账号首同步期间问候区纸飞机漂浮（CSS keyframes，transform only，完成即消失）
- [x] 7.4 回归：散列稳定性（同发件人同头像）

## 8. 收尾

- [x] 8.1 全量 renderer 测试 + typecheck 绿
- [x] 8.2 package.json 版本 → 1.1.6-dev
- [x] 8.3 `npm run package:desktop:dir` 构建解包版并启动
- [x] 8.4 openspec validate --strict 通过

## 9. 追加交互（动效反推循环 2026-11-29）

- [x] 9.1 发送胶囊对齐 Fog 60fps 实测：✓已发送绿勾 + 1400ms 保持、入场 150ms 原位淡入、120ms 阶段 crossfade、250ms 退场（commit 311952a；宽度收缩按契约跳过）
- [x] 9.2 动效 token 统一：`--duration-base` 200ms、浮层/view-transition 切 `--ease-ui` 契约曲线；加载循环保留 ease-out-quart（commit dd99e68）
- [x] 9.3 稍后回来标签（B-11）：过期 snoozedUntil 即标记，端到端透传 toSummary→schema→Email→MailItem（commit 05cddfa）
- [x] 9.4 待读区按月归档（B-14）：跨月插入月份子头,单月不加噪,折叠键 zone:reading:<y>-<m>（commit 3fa81dc）
- [x] 9.5 Greeting 计数 odometer 滚动：per-digit translateY,300ms 契约缓动（commit eead4c2）
- [x] 9.6 列表滚动位置记忆：验收通过——列表常驻不卸载,开合详情行高变化但 scrollTop 保持,返回列表即原位（现有系统,无新代码）
- [x] 9.7 跳过：B-13 内联动作 chips（需反垃圾建议数据源）、纯字符状态语言（设计口味需用户拍板）
