# MatLens 前端 · P2 施工记录

> 对应 `design/frontend-review.md` 第 3 节「P2 · 功能增量」。
> 每批先写要改哪些，再落地，改完跑断言脚本 + 四套皮肤 audit。

## 批次表

| 批次 | 内容 | 状态 |
|---|---|---|
| P2-1 课题主线 | 软课题（会话/文献/论文/实验归属）+ 课题页 + 各页当前课题 chip + 导出日志 | 已完成、已验证 |
| P2-2 论文闭环 | 版本历史与 diff（已做）；引用审计面板 / 图表插入论文（未做） | 部分完成（P2-2a） |
| P2-3 命令面板 | ⌘K 跨页搜会话·文献·记忆·工具·课题·皮肤 | 已完成、已验证 |
| P2-4 记忆 provenance | 来源可追溯 + 分类可纠正 | 已完成、已验证 |
| P2-5 文献详情页 | 题录/摘要/分块/被引用处 | 已完成、已验证 |
| P2-6 工具工作流 | 收藏置顶 / 参数模板 / 存进课题日志 | 已完成、已验证 |
| P2-7 全局任务中心 | 气泡 + 进行中/历史 + 跳页 | 已完成、已验证 |
| P2-2b 引用审计面板 | 引用逐条核对 + 图表插入论文 | 未开始 |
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

---

## P2-3 全站命令面板（⌘K / Ctrl+K）（已完成）

### 问题

7 个一级页面、26 个工具模块、50 条会话、28 篇文献、105 条记忆。找东西的路径是"先判断它在哪一页 → 切过去 → 再在页内搜"，而页内搜索只能搜本页。评审里 3.3 的判断是：在现在的规模下，这是纯前端最划算的一个功能。

### 落地

**新建 `js/palette.js`（约 330 行）**

- 唤起：`⌘K` / `Ctrl+K`（mac 与 Windows 同一套逻辑），顶栏另有「⌘K」入口按钮；再按一次即关闭。
- 八组索引：**命令 · 课题 · 皮肤 · 会话 · 文献 · 论文 · 记忆 · 工具**
  - 命令：新建会话 / 新建论文课题 / 新建课题 / 打开知识库·工具中心·实验·记忆·设置 / 导出课题日志（有当前课题时才出现）
  - 课题、皮肤：读 `project.js` 的 `listProjects()` 与 `themes.js` 的 `SKINS`，不请求接口
  - 会话 / 文献 / 论文 / 记忆：并发拉 `/api/sessions`、`/api/kb`、`/api/papers`、`/api/memory?offset=0&limit=200`，**30 秒内复用缓存**
  - 工具：`TOOL_DATA` 是懒加载的（工具页没打开过就是空的），为此在 `tools.js` 新增 `ensureToolData()`——只取目录不渲染页面，命令面板因此能搜到 26 个工具与技能
- 排序：标题前缀命中 100 / 标题包含 70 / 关键词 40 / 副标题 20；每组留 6 条（空查询留 3 条，一屏看到八组全貌）
- 键盘：↑↓ 移动（自动滚动保持可见）、Enter 执行、Esc 关闭、Tab 被 `trapFocus` 锁在浮层内、关闭后焦点回到原处
- 执行：切页走 `.nav-item[data-page]`；会话 `window.selectSession`、论文 `window.selectPaper`；文献动态 `import('./kb.js')` 后调 `openDocReader`；记忆/工具是切页 + 填页内搜索框并派发 `input` 事件，等于"搜索框里已经打好了你的关键词"

**`index.html`**

- 对话顶栏新增 `#btn-palette`（`⌘K`，沿用 `.exec-btn` 外观，插在「执行日志」之前）
- 新增 `.ml-pal-mask` / `.ml-pal` / `.ml-pal-head` / `.ml-pal-body` / `.ml-pal-group` / `.ml-pal-row` / `.ml-pal-foot` 一整套，全部走令牌（`--ml-card-solid`、`--ml-card-border`、`--radius-l/m`、`--ml-scrim`、`--ml-glass-blur`、`--ml-sky-rgb`）
- 层序 **1150**：压在普通浮层（1100）之上、对话框（1200）之下——命令面板执行后可能立刻拉起确认框，确认框必须压得住它

**`design/tools/skin-check.py`**

- `PAGES` 增加 `("project","课题")`；对比度采样增加 `.proj-chip span` / `.proj-empty .pe-t` / `.pe-h`
- audit 新增第 9 步：每套皮肤按 `Control+K` 拉开面板、截图 `pages/<skin>-palette.png`、校验 `.ml-pal` 圆角落在皮肤阶梯内、采样 `.mp-rk` / `.mp-sub` / `.ml-pal-group span` / `.ml-pal-tip` 对比度

### 实机改掉的问题

- **浅色皮肤选中行读不出来**：第一版选中行把标题染成 `--ml-sky`，在 paper / bloom 这类浅底下等于白字。改为标题保持 `--ml-text` + 600 字重，选中态用小圆角内的左侧 2px 强调条（`inset` box-shadow）表达。审计里 `.mp-rk` 对比度在 paper 3 套浅色皮肤都过线。
- **分组标题与底部提示对比度 4.24 < 4.5**（deep-space）：`--ml-text-faint` 在这个位置偏淡，换成 `--ml-text-dim` 后过线。
- **`i is not defined`**：行点击回调写在 `forEach` 外层作用域，点行就抛异常、面板关不掉。改为从 `data-i` 现取。
- **工具组一开始是空的**：工具目录原本只随工具页打开才加载，见上面的 `ensureToolData()`。
- **文献名两套写法**：命令面板原先显示原始文件名，和知识库列表的清洗标题不一致；改为复用 `kb.js` 的 `_docTitle()`（已 export）。
- **记忆条目带轮次前缀**：列表里 `[用户]` / `[助手]` 一堆，去掉前缀再展示，关键词仍按原文匹配。

### 验证（`p2_palette_check.py`，19 条全 PASS）

- 顶栏有入口；`Ctrl+K` 唤起、焦点落在搜索框、首屏先出「命令 / 课题」两组
- 索引完成并报出规模：`已索引：50 会话 · 28 文献 · 8 论文 · 105 记忆`，八组齐全
- 搜「电解质」命中论文组（会话/论文/记忆三组）；搜「工具」同时命中命令组与工具组
- ↑↓ 改选中行、Tab 不跑出浮层、Esc 关闭、点顶栏按钮同样能开
- 点行执行「新建会话」→ 浮层关闭且标题变「新会话」；点行「赛博」→ `data-skin` 变 `cyber`；键盘 Enter 执行「深空」→ 还原 `deep-space`
- 无结果时出空态文案；全程无 JS 报错
- 四套皮肤 audit（deep-space / paper / cyber / celadon）表面件 117–119 个、低对比 0，命令面板圆角与文字对比度一并过线
- `--lint` 全部通过（hex 2、原生弹窗 0、canvas 写死色 0、演示层痕迹 0）；27 个 JS 模块 `node --check` 0 bad

### 取舍与遗留

- **只搜"已加载过一遍"的仓库**：索引是接口快照，30 秒后失效；新建的会话/论文最多晚 30 秒才出现。要即时可选，应在 `linkItem`/会话创建处主动让索引失效。
- **记忆与工具是"跳过去 + 预填搜索"，不是直接定位某一条**：记忆页没有"按 id 选中"的入口，工具页的过滤只认字符串，因此先用关键词把目标顶到第一位，再交给用户点。
- **没有做模糊匹配与拼音**：纯子串 + 前缀加权。中文输入法下够用，但错字（"粘度"→"黏度"）搜不到；后续可加同义词表。
- **索引没有分页**：会话只取前 80 条、文献 60 条、记忆 80 条参与匹配，超出部分搜不到（当前数据量远未触顶）。
- **命令组是硬编码的 8 条**：没有做成注册表，后续新增命令要改 `_commands()`。

---

## P2-2a 论文版本历史与差异对比（已完成）

### 问题

论文工坊 7 步都能「重新生成」，但旧稿直接被覆盖：改到第 3 版大纲，第 1 版写了什么就再也找不回来。而学术写作恰恰最需要"我上一稿说过什么"——这是评审 3.2 里"每步保存快照 + 步骤内对比"的直接诉求。

### 落地

**新建 `js/paper-vers.js`（约 250 行）**

- 存储：`localStorage('ml-paper-vers')`，键 `<paperId>::<stage>`，每步最多 12 条（满了丢最旧），每条记 `{n, at, chars, content}`
- 快照时机：`paper.js` 的 `selectPaper()` 拿到服务端最新内容后调 `snapshotAll()` — **内容与上一条不同才追加**，所以反复刷新不会灌一堆相同版本；保存编辑、重新生成、恢复旧版都会自然经过这里
- 差异：行级 LCS（`_rows()`），输出 `ctx / add / del` 三种行；单侧超过 260 行只比对前段并在统计里写明
- 面板：左侧版本清单（v 号 / 时间 / 字数，↑↓ 可换），右侧「vN → 当前」逐行差异（`+` 绿、`−` 红带删除线），底部「恢复此版本」
- 恢复：走同一套 `/save` 接口写回，恢复动作本身也会被记成新版本（可以来回切，不会丢中间稿）
- 与命令面板/对话框同一套浮层规范：`z-index:1200`、`role=dialog`、`aria-modal`、复用 `trapFocus`、Esc 关闭、关闭后焦点回落

**`paper.js`**

- 工具栏新增「🕘 版本 N」按钮（该步有快照才出现），点开即面板
- `delPaper()` 时 `clearVersions(id)`：论文都删了，快照不该留

**`index.html`**

- 新增 `.pvm-mask` / `.pvm-panel` / `.pvm-list` / `.pvm-item` / `.pvm-diff` / `.pvm-l` / `.pvm-foot` 一套样式，颜色全部走令牌（`--ml-ok-rgb` / `--ml-danger-rgb` / `--ml-card-solid` / `--radius-xl`），深色与浅色皮肤都验证过

### 验证（`p2_paper_ver.py`，15 条全 PASS）

- 新建临时论文 → 选题步连续保存两版：保存后按设计跳到下一步，手动切回选题步可见「🕘 版本 1」→「版本 2」
- 打开面板：版本清单「新在上」（`v2, v1`）、未选版本时「恢复此版本」禁用
- 选 v1：差异 `+4 / −3`，新增行与删除行同时存在，样式与统计正确
- 点恢复：面板关闭、服务端 `stages.topic.content` 回到 v1（`GNN` 已消失）、版本数变 3
- Esc 可关闭；全程无 JS 报错；测试结束删掉临时论文（真实论文数仍为 8）
- 浅色皮肤实测：paper / celadon 下新增行底色 `rgba(21,128,61,.1)`、正文 `rgb(28,25,23)`，删除行仍可读

### 取舍与遗留

- **快照只在本机**：换设备或清缓存就没了。真要长期存档（投稿要求保留修改痕迹时）应把 `content` 连同 `at`、模型、prompt 一起落库，建议随"论文版本"表一起做。
- **时间戳是"前端观察到的时刻"**，不是后端写入时刻；两者相差通常是一次请求的时间。
- **diff 是行级，不是字符级**：中文长段落改写会整行标红/标绿，看得清"改了哪段"，但看不出"改了几个字"。
- **不会自动清理**：删论文会清，但手动删步骤内容后旧快照仍在（这正是要的），代价是 localStorage 会慢慢变大（每步 12 条上限兜底）。
- **引用审计面板、图表插入论文两项没做**：它们要读写作步正文里的 `[n]` 与检索步 `refs` 对齐、以及实验页图表的导出链路，属于 P2-2b。

---

## P2-4 记忆来源与分类的人工纠正（已完成）

### 问题

记忆页有 105 条、分类 chip 五个、来源一栏几乎全空：**没有一条记忆能回答"这是从哪来的"**。自动抽出来的分类也错得没处改——写「锌空气电池」的条目落到「其他」，用户只能看着。评审 3.1 里"来源可追溯 + 分类可纠正"就是这一条。

### 探查结论（为什么没走 provider）

`mem0_update` 只接受 `text`，四个 backend 的 `update(memory_id, text)` 签名都不带 metadata。要改就得同时改 4 个 provider（mem0 / honcho / supermemory / byterover），成本远超这一批的收益。

改为**后端本地标注账本**（与既有 `mem0_supersede.json` 同一思路）：

- 新文件 `mem0_annotations.json`（`get_matlens_home()` 下），结构 `{id: {category?, source_type?, source_ref?, confidence?, at}}`
- `_annotations()` 按 mtime 缓存 —— 列表逐行调用也只有一次磁盘读；`_set_annotation()` 原子写（tmp + `os.replace`）
- 四项**全部清空时删掉整条**，不留 `{"at": ...}` 空壳（这是第一版真 bug：清空后 `annotated` 一直是 true，列表里"已标注"徽标擦不掉）
- `delete_memory` 顺手清账，避免 id 回收后标注串到别人身上

### 后端 `matlens_kit/api/mem_api.py`

- `_normalize()`：读账本覆盖 `category / source_type / source_ref / confidence`，并补 `annotated` / `annotated_at`（四项至少一项有值才标）
- `UpdateMemoryReq` 放宽：`text` 变可选；新增 `category / source_type / source_ref`；`confidence` 接受数字或空字符串（空 = 清除）。只写标注时不动正文
- `update_memory()`：改正文走 `mem0_update`、改标注写账本，最后回读合并后的整条记录返回
- `memory_facet()`：分类/来源统计先读标注账本再计数 —— 否则左栏治理数字与中栏列表会对不上
- `delete_memory()`：删除时清掉该 id 的标注

### 前端 `js/graph.js`

- `_cleanMemText()`：剥掉正文自带的 `[用户]/[材料]/[结论]/[实验]/[其他]` 与 `[user]/[assistant]` 前缀。列表、右栏正文都走清洗后的文本（编辑弹窗仍给原文，改的是真身）
- `SOURCE_LABELS` 补 `session / paper / manual`；新增 `SOURCE_OPTIONS`（下拉顺序：对话 / 文献 / 论文 / 用户陈述 / Agent 推断 / 网络导入 / 手动标注）
- `rowHtml`：加了 `.mr-anno`「已标注」徽标，hover 显示标注时间
- `renderDetail()` 插入 `_provBlock(item)`：分类下拉、来源下拉、引用输入、「打开来源」（来源=对话且有引用时出现）、「清除标注」（已标注时出现）、「保存标注」、状态文案
- `_bindProvBlock()`：`PATCH /api/memory/{id}`，成功后**就地改内存对象**再 `renderRows / renderOverview / renderDetail`，不整页重拉；清除走 `loadMemories()` 回到自动分类
- 「打开来源」：切到对话页后调 `window.selectSession(ref)`，引用不是有效 id 时给 warn toast

### `index.html`

`.mc-prov` 一整套令牌化：卡片走 `--ml-card-deep` + `--ml-card-border` + `--radius-m`，输入框走 `--ml-input-bg`、聚焦描边 `rgba(var(--ml-sky-rgb), .5)`。窄右栏下的换行规则（标题不拆词、副文案可折、引用输入 `flex-basis:120px`）是照着 280px 宽实测调的。

### 验证（`p2_mem_prov.py`，14 条全 PASS）

- 记忆列表 105 行加载出来（首版断言 2.2s 就数行，行还没渲染完 → 改为 `wait_for_selector`）
- 挑一条原文以 `[用户]` 开头的（`2296f2e3…`），列表渲染文本已剥掉前缀，接口里原文未动
- 选中一条 → 右栏出现「来源与分类」块与两个下拉；改成「材料 / 对话 / 引用 id」保存 → `annotated` 徽标上屏，`GET /api/memory` 里 `category=材料`、`source_type=session`、`source_ref` 一致
- 「打开来源」出现；点「清除标注」后接口回到 `annotated=false`、分类回到自动值「其他」
- 无 JS 报错；28 个 JS 模块 `node --check` 0 bad；后端 `py_compile` 过
- 深色 / paper / celadon 三套皮肤实测面板可读（截图 `p2-mem-prov.png`、`p2-mem-prov-paper.png`）

### 取舍与遗留

- **标注只在本机**：换机器或清 `~/.matlens` 就没了。它刻意不写 provider 存储，所以也不会有"污染模型记忆"的风险。
- **只覆盖四项**：正文以外的 metadata 没有开放（比如自定义标签、时间）。真要做全量元数据编辑，还是得等 provider 抽象出 `update_metadata`。
- **分类是多选一的封闭集合**：`CAT_ORDER` 五个值。用户想加"方法"这种新分类要改代码；后续可以让账本里的 `category` 自由取值，前端下拉接受自定义项。
- **`confidence` 只能标 0–1**：没法标"确定/推测"这种文字档。前端目前也没暴露这个入口（只有接口支持）。
- **来源引用没有校验**：填什么就存什么，"打开来源"失败时只在 toast 里提示，不会回滚已存的引用。

---

## P2-5 文献详情页（已完成）

### 问题

知识库只有「精读」抽屉：能看到全文，但看不到题录、不知道这篇文献被哪些会话/论文用过，也没法把它挂进课题或加进某篇论文的引用白名单。综述写作最需要的三件事（题录、摘要、被引用处）全都没有。另外顺手发现一个真 bug：**文献行鼠标点上去没反应**，只有键盘 Enter 能开精读——`_renderDocs` 只绑了 `onkeydown`，根本没绑 `onclick`。

### 落地

**新建 `js/kb-doc.js`（约 430 行）**

- `openDocPage(docId, title, raw)`：把 `.kb-grid` 收起，露出 `#kb-doc-page`；拉 `/api/kb/{kb}/documents/{id}` 拿全部分块
- 题录：DOI / 期刊 / 年份 / 作者四个输入，`_guess()` 从正文头部抓 DOI（`10.xxxx/...`）与年份（优先文件名 `_2024_`，其次正文），**抓不到就留空，不编**
- 摘要：优先匹配 `Abstract/摘要` 到 `Keywords/引言` 之间那段；没有就取首块前 420 字
- 手填的题录与摘要存 `localStorage('ml-doc-meta')`，键 `<kb>::<docId>`，不动后端 schema；保存后写 `saved_at` 回显
- 分块：编号从 `#1` 起、关键词过滤 + `<mark>` 高亮（先转义再切，防 XSS）、点分块复制正文
- 被引用处：点「扫描引用」才发请求——论文扫 7 步正文与 `refs`（命中标「正文 / 引用白名单」），会话扫最近 60 场、每场 200 条消息；结果按论文/会话分组，点一行直接跳去对应论文或会话
- 「加入课题」：走 `linkItem('doc', {id, title, kb})`，没有当前课题时提示先去建
- 「加入论文白名单」：菜单列出论文 → 读该论文检索步 refs → 追加 `{index, title, authors, year, doi, source:'知识库 · <kb>', kb, doc_id}` → `POST /api/papers/{pid}/save`，**content 传空串**（后端只在非空时覆盖，不会冲掉已有检索结果）；重复加会提示已在白名单
- Esc 返回（焦点在输入框时不抢），返回按钮复位列表

**`js/kb.js`**

- `_renderDocs()` 给每行补 `onclick` / `onkeydown` 都进详情页；`⋯` 菜单顶部新增「文献详情」
- 静态 import `openDocPage`（kb-doc 内部只在「精读全文」时才动态 `import('./kb.js')`，不形成初始化环）

**`index.html`**

- 新增 `#kb-doc-page`：头部（返回 / 标题 / 副标题 / 三个动作）+ 左右两栏（题录·摘要·被引用处 | 分块）
- `.kd-*` 一整套走令牌：`--ml-card-deep`、`--ml-card-border`、`--radius-l/m`、`--ml-input-bg`、`--ml-sky-rgb`；`kd-grid` 在 1180px 以下折成单列

### 验证（`p2_doc_page.py`，26 条全 PASS）

- 点文献行进详情页、`.kb-grid` 收起；标题/副标题（`1 分块 · 路径 · 知识库「demo-kb」`）正确
- 分块数与 `/documents/{id}` 的 `chunk_count` 一致、首块编号 `#1`
- 分块检索：输入首块前 8 字 → `1 / 1 命中「…」`，且 `<mark>` 高亮存在
- 题录/摘要保存：`ml-doc-meta` 里出现 `<kb>::<docId>` 键，DOI/期刊/年份/摘要与输入一致，状态栏显示保存时间
- 加入课题：临时课题的 `links.doc` 里出现该文献（含 `kb: demo-kb`）
- 加入论文白名单：临时论文检索步 refs 多了一条 `doc_id` 匹配、`source` 含「知识库」，且无「加入失败」提示；菜单标签不再出现 `NaN%`（`progress` 可能是字符串，改为 `Number.isFinite` 判断）
- 返回按钮与 Esc 都能收起；全程无 JS 报错；深色与 paper 皮肤截图各一（`p2-doc-page.png` / `p2-doc-page-paper.png`）
- 测试用临时论文与临时课题都在脚本末尾清掉，`ml-projects` / `ml-project` / `ml-doc-meta` 还原为测试前值

### 取舍与遗留

- **题录靠猜 + 手填**：后端没有 DOI/期刊/作者字段，OpenAlex 导入的文献文件名里倒是常带 DOI。要真正可靠，得让索引时把题录一起入库（`documents` 表加列），这块是 P3 量级。
- **被引用处是子串匹配**：只认题名、DOI、文件名基名；正文里写成「该作者(2023)」这种间接引用扫不到。也不扫记忆库与工具调用记录。
- **扫描成本**：会话 60 场 × 200 条消息 ≈ 12k 条文本，本机约 3–6 秒；没做并发与缓存，重复扫会重复发请求。
- **加入白名单不校验 DOI 真实性**：只防重复（同 DOI 或同标题），DOI 本身是否正确仍要靠人。
- **题录只在本机**：换机器／清缓存就没了，与记忆标注同一类取舍。

---

## P2-6 工具中心：从「查工具」到「攒工作流」（已完成）

### 问题

工具目录有 128 张卡，但**每次打开都从同一顺序开始**：常用的 `balance_equation`、`xrd_preprocess` 和从没用过的工具混在一起。参数填一遍、关掉、下次再填一遍；实验里「XRD 预处理 = SG 平滑 7 点 + 背景扣除 3 阶」这种固定组合没有任何地方能存；工具调用本身也不进课题日志，复现时只剩一句"我好像跑过"。

### 落地（全部本机存储，不动后端）

`localStorage` 三把键：`ml-tool-fav`（收藏，有序）、`ml-tool-recent`（最近 12 次，带参数快照）、`ml-tool-tpl`（`{工具: [{label, args, at}]}`，每工具 8 组）。

**`js/tools.js`**

- 卡片右上角 ☆/★：点击只切收藏、不打开抽屉（事件委托里先拦 `.tt-fav`）；收藏项在「全部」视图里置顶，组内保持目录原序
- 分类条新增两个伪分类：`★ 收藏`、`最近使用`；`_match()` 走收藏集合与最近列表，最近视图按使用顺序排（`_sortTools()`）
- 卡片脚步新增 `N 模板` 徽标（本机存了几组）
- 抽屉新增「参数模板」区：列表 chip（点名称填回、✕ 删除）、空态提示；按钮「存为参数模板」走 `promptDialog` 命名，同名覆盖、最多 8 组
- 抽屉新增「存进课题日志」：有当前课题才可点（无课题时按钮禁用并给出说明），写入 `linkItem('tool', {id:'tool|<名>|<ts>', title:'<中文名>：<参数 JSON>'})`；同一工具多次调用各留一条
- 「发送到对话框」时记一次最近使用，并**立刻刷新右栏卡片**（第一版只在页面加载时渲染，导致刚用完看不到）
- 右栏新增「最近使用」卡片：最多 6 条，点一条直接回到该工具抽屉；能力统计里加「收藏 N」
- 导出 `openToolByName(name)`：给课题页跳转用

**`js/project.js` / `js/main.js`**

- `KINDS` 增 `tool`（工具调用）；`projectCounts` / 课题卡 meta / 概览统计 / 导出日志概览表都加一列
- `ml:projectjump` 处理 `tool`：从 `tool|<名>|<ts>` 里取工具名 → 切到工具页 → 300ms 后 `openToolByName()` 打开抽屉

**`js/core.js`**

- toast 同时最多 3 条、存活 6s（原 8s 无限堆叠）：连点收藏/存模板/发送时，右上角会堆到遮住整个侧栏

**`index.html`**

- `.tt-fav` / `.tt-badge-tpl` / `.tw-tpl*` / `.ps-recent*` 一套令牌化样式

### 验证（`p2_tools.py`，22 条全 PASS）

- 128 张卡、128 个星标；分类条出现「★ 收藏」「最近使用」
- 收藏 `balance_equation` → 本机写入、星标变实心、收藏筛选只剩它、「全部」视图里它排第一
- 抽屉里填 `equation=7` → 存模板（弹命名框）→ `ml-tool-tpl` 落盘、chip 出现 → 清空输入后点 chip 能填回 `7`
- 存进课题日志：临时课题 `links.tool` 出现 `tool|balance_equation|<ts>`，标题带 `{"equation":7}`
- 发送到对话框：输入框预填「调用工具 化学方程式配平（balance_equation），参数：{…}」；`ml-tool-recent` 首位是它；右栏「最近使用」立刻出现 1 条
- 最近使用筛选首位 = 刚用的工具；课题页 `.proj-row[data-kind=tool]` 点进去 → 工具页 + 抽屉自动打开
- 全程无 JS 报错；截图 `p2-tools-fav.png`

### 取舍与遗留

- **模板只在本机**：换设备不同步。模板里存的是当时那组参数值，工具 schema 改了以后对不上的字段会跳过（会提示"N 个参数没对上"）。
- **收藏/最近使用没有跨设备同步，也没有"按使用频次自动置顶"**：目前只有手点收藏 + 时间序。
- **课题日志只记参数，不记返回值**：前端拿不到工具执行结果（结果在对话流里），要记结果得等任务中心（P2-7）把执行事件统一起来。
- **跳转依赖 `openToolByName` 在目录里找得到**：工具下线/改名时只给一条 warn toast，不会自动修复旧日志条目。

---

## P2-7 全局任务中心：长任务不再"看不见"（已完成）

### 问题

论文 7 步生成、对话流式回答、实验方案生成、知识库批量导入，都是几十秒到几分钟的长任务。它们在前端的全部表现是：**当前页面的按钮变灰 + 一行小字**。一旦切到工具页或知识库页，进度就彻底消失——用户看不到"还在跑"，第一反应是卡死，然后重复点一次，最后两条流叠在一起。

### 落地

**新增 `js/tasks.js`（约 260 行，无后端依赖）**

```js
const t = startTask({ kind:'paper', title:'…', detail:'…', page:'paper' });
t.update('已输出 200 字…');   // 进行中文案
t.done('已完成');            // 成功
t.fail('模型超时');          // 失败（同时弹一条 err toast）
t.cancel('已手动取消');
```

- 运行中任务只在内存（`Map`），**页面刷新就消失**（历史仍保留）：前端观察不到后端 job 的真实生死，刷新后继续显示"进行中"反而是假象
- 历史落 `localStorage('ml-tasks')`，最近 20 条，字段 `{id,kind,title,detail,status,page,at,endAt}`
- 1s ticker：有进行中任务时才刷新耗时，没有就空转（省电）

**UI**：侧栏品牌区右侧一枚圆形气泡 `#btn-tasks`

- 空闲：灰底时钟；有任务：警告色 + 呼吸光圈 + 图标慢转 + 右上角数字徽标
- 点开 `#task-panel`：上半"进行中"（标题 / 细节 / 耗时），下半"最近完成"（✓ / ✕ / · + 相对时间），底部「清空历史」
- 历史条目可点：按 `page` 跳回所属一级页面并自动收起面板；键盘 Enter 同样可跳
- Esc 关闭、点面板外关闭；`aria-haspopup` / `aria-expanded` / `aria-label` 都跟着状态走

**四条长任务接入**

| 模块 | 触发 | 细节文案 |
|---|---|---|
| `chat.js` `setBusy()` | 每轮对话开始/结束 | 「对话回答 · <会话名>」→「本轮回答结束」 |
| `paper.js` `runPaperStep()` | 7 步中任一步（含导出） | 每 200 字刷一次「已输出 N 字…」，结束按成功/取消/失败分流 |
| `exp.js` `generateExp()` | 实验方案生成 | 「实验方案 · <目标前 26 字>」→「N 步 · M 种试剂」 |
| `kb.js` `importByPaths()` / `uploadKbFiles()` | 本地路径导入 / 拖拽上传 | 逐文件「上传 3/8：xxx.pdf（成功 2 · 失败 1）」 |

**样式**：`.task-bubble` / `.task-panel` / `.tp-*` 全部走令牌（`--ml-card-solid`、`--ml-warn-rgb`、`--radius-l`、`--ml-shadow-modal`、`--ml-grad-soft`），16 套皮肤自动跟随。

**调试口子**：`window.mlTasks = { start, count }`，自检脚本用它伪造任务，不依赖真实 LLM 调用。

### 验证（`p2_tasks.py`，23 条全 PASS）

- 气泡在 7 个一级页面都可见、默认不转圈
- 开一条任务：气泡转进行中、徽标 `1`、面板出现"进行中"与标题；耗时 `0s → 1s` 真的在走
- `update()` 后细节变「已输出 320 字…」；`done()` 后气泡停转、徽标隐藏、历史落盘（`status:done, page:paper`）
- `fail()`：历史出 ✕ 行 + 弹「任务失败：模型超时」
- 点历史行 → 回论文页且面板收起；刷新后历史仍在、进行中为空（符合设计）
- 清空历史 / Esc 关闭 / 浅色 `paper` 皮肤下正常；全程无 JS 报错
- 截图 `p2-tasks-panel.png`（深色）、`p2-tasks-paper.png`（浅色）

### 取舍与遗留

- **不是后端作业队列**：没有 job id，无法在刷新后恢复、也无法从中断任务、更拿不到后端真实百分比。要做到"关掉页面还能回来看"，得让后端把长任务改成 `/api/jobs/{id}` 轮询模型。
- **只覆盖 4 类任务**：知识库检索（秒级）、图谱加载（秒级）没接；`cronjob` 触发的工作在服务端跑，前端完全看不到。
- **失败信息只有一句话**：后端 SSE 的 `stage_error` 已经把 message 传过来了，但没有堆栈/重试入口。
- `window.mlTasks` 是给自检和排障用的显式调试面，不影响正常流程。

