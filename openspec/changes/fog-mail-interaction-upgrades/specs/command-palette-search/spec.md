# command-palette-search Specification

## ADDED Requirements

### Requirement: 空查询导航直达

⌘K 面板在无查询时 SHALL 按固定顺序显示导航直达分组（收件箱、稍后、星标、所有邮件、已发送、草稿、设置等现有导航命令）。

#### Scenario: 空查询
- **WHEN** 用户打开 ⌘K 且未输入
- **THEN** 列表为导航分组，回车直达对应视图

### Requirement: 非空查询四组固定序

查询非空时结果 SHALL 按固定顺序分组：搜索邮件锚点行、邮件命中、发件人、附件、命令。

#### Scenario: 搜索邮件锚点行
- **WHEN** 用户输入任意查询
- **THEN** 第一行恒为「搜索邮件 "query"」，回车携带 query 进入搜索结果页

#### Scenario: 附件组
- **WHEN** 查询命中带附件邮件的文件名
- **THEN** 附件组显示文件名与所属邮件（上限 5 条），回车打开所属邮件

### Requirement: 底部账号身份行

⌘K 面板底部 SHALL 固定显示当前账号身份（头像+名称+邮箱）。

#### Scenario: 身份行
- **WHEN** 面板打开
- **THEN** 底部显示当前账号身份行，不随分组滚动
