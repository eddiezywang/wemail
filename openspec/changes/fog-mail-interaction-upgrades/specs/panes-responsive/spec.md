# panes-responsive Specification

## ADDED Requirements

### Requirement: 单双栏自适应

工作台 SHALL 依据内容宽度自适应：≥1080px 双栏（列表+详情），<1080px 单栏（列表全宽，详情覆盖滑入）。

#### Scenario: 窄窗口单栏
- **WHEN** 窗口内容宽 <1080px 且用户点开一封邮件
- **THEN** 详情以 200ms translate-x 覆盖列表，提供返回入口

#### Scenario: 宽窗口双栏
- **WHEN** 窗口内容宽 ≥1080px
- **THEN** 列表与详情并排，选中邮件在右栏打开
