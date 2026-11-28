# mail-list-density Specification

## ADDED Requirements

### Requirement: 列表双行极简行

邮件列表默认 SHALL 采用双行紧凑行：第一行发件人与时间，第二行主题；snippet 预览在默认密度下不渲染。

#### Scenario: 默认密度
- **WHEN** 用户浏览任意邮件文件夹列表
- **THEN** 每行只显示头像、发件人、主题、时间，无第三行预览文本

#### Scenario: 搜索态保留预览
- **WHEN** 列表处于搜索结果态且命中 snippet
- **THEN** 命中词高亮的 snippet 行恢复显示

#### Scenario: 虚拟列表一致性
- **WHEN** 密度档切换导致行高变化
- **THEN** 虚拟列表行高常量同步更新，无空洞、无错位
