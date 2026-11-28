# sender-avatars Specification

## ADDED Requirements

### Requirement: 确定性兜底头像

无真实头像的发件人 SHALL 按 sender 名称散列分配确定性的粉彩渐变底 + 首字母头像；同一发件人在列表、徽章、身份卡中呈现一致。

#### Scenario: 散列稳定
- **WHEN** 同一发件人出现在不同界面
- **THEN** 渐变配色与首字母完全一致

### Requirement: 首次同步愉悦化

账号首次同步期间 SHALL 在首页问候区显示纸飞机漂浮动画，同步完成后消失。

#### Scenario: 同步动画
- **WHEN** 新账号完成添加且后台同步进行中
- **THEN** 问候区显示纸飞机漂浮动画（transform-only，motion-reduce 静止），同步完成后移除
