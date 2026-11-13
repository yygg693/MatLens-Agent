# MatLens 前端 · P2 施工记录

> 对应 `design/frontend-review.md` 第 3 节「P2 · 功能增量」。
> 每批先写要改哪些，再落地，改完跑断言脚本 + 四套皮肤 audit。

## 批次表

| 批次 | 内容 | 状态 |
|---|---|---|
| P2-1 课题主线 | 软课题（会话/文献/论文/实验归属）+ 课题页 + 各页当前课题 chip + 导出日志 | 已完成、已验证 |
| P2-2 论文闭环 | 版本历史与 diff / 引用审计面板 / 图表插入论文 | 未开始 |
| P2-3 命令面板 | ⌘K 跨页搜会话·文献·记忆·工具·课题·皮肤 | 未开始 |
| P2-4 记忆 provenance | 来源可追溯 + 分类可纠正 | 未开始 |
| P2-5 文献详情页 | 题录/摘要/分块/被引用处 | 未开始 |
| P2-6 工具工作流 | 收藏置顶 / 参数模板 / 存进课题日志 | 未开始 |
| P2-7 全局任务中心 | 顶栏任务气泡（进行中 + 历史） | 未开始 |

---

## P2-1 课题主线（已完成）

### 问题

6 个页面并列：同一课题的会话、文献、实验、论文互不相通。用户回答不了「这个课题我做过什么、结论是从哪次对话来的」，而项目目标里写着「科研建模全过程详细记录、便于复现与追溯」。评审建议把「课题」提为一等公民。

### 做法：先做**软课题**

只在前端维护 `project → 资源 id` 的映射，写 localStorage，**不动后端 schema**：

- 归属是「记录」不是「迁移」：资源仍在原页面，只是被引用；删课题只删这层映射，任何真实数据都不动。
- 归属时快照一份标题与时间，所以课题页不依赖任何接口也能读、能导出。
- 数据：`ml-projects = [{id,name,desc,created,links:{session,paper,doc,run}}]`，当前课题 `ml-project`。

### 落地

**新建 `js/project.js`**（约 380 行）
- `createProject / renameProject / deleteProject / setCurrentProject / currentProject`
- `linkItem(kind,item) / unlinkItem(kind,id)`：同 id 重复挂只更新时间；**没有当前课题时静默跳过**，不打断用户原本的操作
- `buildProjectLog(p)` / `exportProjectLog()`：Markdown 日志（概览表 + 时间线 + 按类型清单），Blob 下载 `课题-<名>-日志.md`，不经过后端
- `mountChips()`：往 5 个页面的 `.page-title` 与对话页 `.chat-top` 注入「当前课题」chip；chip 点开走 `openMenu`（切换 / 管理课题… / 新建课题…）
- `renderProjectPage()`：左列课题清单（当前标记、四类计数、行尾 `⋯` 重命名/删除）、主区 hero（名称·说明·建立时间·设为当前）、四格统计、四组产物清单（可点跳转）、合并时间线（最近 40 条）
- `initProject()`：绑定新建/导出、`ml:projectchange` 与 `ml:pagechange` 刷新

**`index.html`**
- 侧栏新增「研究线 → 课题」一级入口（第 7 个 nav-item，仍是 button 语义）
- 新增 `#page-project`（左列 225px，对齐论文工坊节奏）+ 一整套 `.proj-*` / `.proj-chip` 样式，材质全走 `--ml-card`/`--ml-card-border`/`--ml-radius`/`--ml-sky-rgb` 令牌

**自动归属四处**（都只加一行，失败不阻断主流程）
- `chat_sse.js`：会话创建成功 → `linkItem('session', …)`
- `paper.js`：论文课题创建成功 → `linkItem('paper', …)`
- `kb.js`：文献上传成功（多文件逐个）→ `linkItem('doc', {id, title, kb})`
- `exp.js`：保存实验记录成功 → `linkItem('run', …)`

**解绑三处（防止幽灵条目）**
- 删论文 `delPaper`、移除文献、删会话 → 同步 `unlinkItem`。这一条是实机验证后补的：第一版删论文后课题页计数仍显示 1，清单里还挂着已不存在的那条。

**跨页跳转**
- 课题页点资源行 → `ml:projectjump` 事件 → `main.js` 切页并定位（会话 `selectSession`、论文 `selectPaper`、文献/实验给一句位置提示）

**自检脚本**
- `design/tools/skin-check.py`：`PAGES` 增加 `("project", "课题")`，对比度采样增加 `.proj-chip span` / `.proj-empty .pe-t` / `.pe-h`——新页面必须进 16 套皮肤的 audit 覆盖面。

### 验证（`p2_proj_check.py`，23 条全 PASS）

- 侧栏有「课题」入口；页面空态有新建 CTA；**6 个页面都挂上了 chip**，初始文案「未选课题」
- 新建课题后左列出现、自动成为当前、6 处 chip 同步显示名称
- 在论文工坊建一篇论文 → 课题页论文计数 1、产物清单出现该标题、时间线同步 1 条
- 导出：文件名 `课题-P2 课题归属检查-日志.md`，内容以 `# 课题：…` 开头、含概览表、`## 论文（1）`、并写明「资源本体未被移动」
- 点产物清单跳到论文页；删论文后归属归零、清单里也不再残留
- 删课题走确认框且文案写明「不会丢数据」，删后列表清空、chip 回到「未选课题」
- 回归：`b3_check` / `b3_density` / `b4_check` / `p12_sessions` / `p11_b1_check` 全 PASS；`--lint` 通过；`paper/celadon/deep-space/cyber` 四套 audit 表面件 117–119 个、低对比 0；contact-sheet 已复原 1962×1394

### 取舍与遗留

- **没有落库**：`project` 目前只在本机 localStorage。换设备 / 清缓存就丢。要成为真正的一等公民，后端需一张 `projects` 表 + 现有资源的 `project_id`，这一步建议在价值验证后再做。
- **只自动挂"新建"的资源**：历史会话、已有 8 篇论文、28 篇文献不会自动回填。补录入口（从已有资源里挑）没做——批量回填要先定"归属规则"，否则会把不相关的灌进来。
- **时间线用的是"归属时间"**：文献接口没有导入时间、会话只有 `last_active`，所以同一件事在时间线上的位置等于被挂进课题的时刻，而不是论文创建/实验保存的真实时刻。落库后应改用资源的 `created_at`。
- **归档不等于解绑**：会话归档（数据仍在）不触发 `unlinkItem`，因为它没被删。
- 导出只有 Markdown 下载，没有 PDF、也没有直接写回某个文档；PDF 需要额外依赖，零构建下不做。
