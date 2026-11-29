# account-switching Specification

## ADDED Requirements

### Requirement: 每账号主题重着色

切换账号时应用 SHALL 将整窗 accent 主题色切换为目标账号的映射色（侧栏激活态、主按钮、焦点环引用同一 accent 变量）。

#### Scenario: 切换重着色
- **WHEN** 用户从账号 A 切换到账号 B
- **THEN** 整窗 accent 更新为 B 的映射色，过渡 200ms

### Requirement: 切换内容过渡

切换账号时主内容区 SHALL 做一次 200ms crossfade（opacity），不产生白闪或跳变。

#### Scenario: crossfade
- **WHEN** 账号切换发生
- **THEN** 主内容区 opacity 0→1 一次性过渡后移除动画类

### Requirement: 旧账号身份卡

切换完成后 SHALL 从左下角滑出旧账号身份卡（头像+名称+邮箱+provider 图标），1.6s 后自动收回。

#### Scenario: 身份卡出现与收回
- **WHEN** 账号切换完成
- **THEN** 身份卡 200ms/6px 滑入，停留 1.6s 后 120ms 收回
