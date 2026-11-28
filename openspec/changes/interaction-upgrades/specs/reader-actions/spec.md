# reader-actions Specification

## ADDED Requirements

### Requirement: 阅读器底部动作条

邮件详情打开时，系统 SHALL 在详情底部居中显示悬浮动作胶囊，包含四个动作：完成、稍后、星标、回复，每个按钮以角标形式标注其快捷键字母（E/L/S/R）。

#### Scenario: 动作条呈现
- **WHEN** 用户打开一封邮件详情
- **THEN** 详情底部居中出现动作胶囊，四个按钮按固定顺序排列且各带键位角标

#### Scenario: 快捷键触发
- **WHEN** 详情可见且焦点不在任何输入框，用户按下 E
- **THEN** 触发「完成」动作，与点击对应按钮等效

#### Scenario: 输入焦点不误触
- **WHEN** 焦点位于正文/输入框内，用户键入字母 e
- **THEN** 不触发任何动作条快捷键

#### Scenario: 动效契约
- **WHEN** 动作条出现、按钮 hover/按压
- **THEN** 出现为一次性 200ms 浮现；hover 150ms；按压 90ms 且 scale .985；motion-reduce 下全部静止
