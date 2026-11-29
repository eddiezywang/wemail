# home-groups Specification

## ADDED Requirements

### Requirement: 首页三区分组

首页 SHALL 将邮件按 来信（人）、待读（newsletter/更新）、通知（系统）三个区分组呈现，每区带计数与可折叠区头。

#### Scenario: 三区呈现
- **WHEN** 用户打开首页且各分区均有邮件
- **THEN** 列表按 来信 → 待读 → 通知 顺序分组，区头显示名称与计数

#### Scenario: 折叠持久化
- **WHEN** 用户折叠某区后重新打开首页
- **THEN** 该区保持折叠状态

#### Scenario: 空分区隐藏
- **WHEN** 某分区没有邮件
- **THEN** 该区头与内容均不显示

### Requirement: 问候语头像徽章计数

首页问候语中的各分区计数 SHALL 以该区前若干发件人的头像徽章串 + 数字呈现。

#### Scenario: 徽章串呈现
- **WHEN** 首页问候语渲染且分区有邮件
- **THEN** 计数前显示该区最多 3 个发件人的头像徽章（负 margin 叠放）
