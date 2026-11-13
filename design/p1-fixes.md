# P1 交互修复施工记录

> 依据 `design/frontend-review.md` 的 P1 九条，按 B1–B4 分批施工。每批改完跑截图与断言，通过后单独提交。
> 基线：`6696b70 fix(design): P0 一致性整改`（品牌矢量标 / 删内联演示层 / canvas 与 JS 接令牌 / 自有对话框）。

批次划分：

| 批次 | 条目 | 状态 |
|---|---|---|
| B1 交互主线 | ① 导航不再清会话 ② 删课题后步骤条重置 ③ 论文左列信息质量 | 已完成、已验证 |
| B2 列表规模 | ④ 会话列表分组 / 相对时间 / 单枚「⋯」 | 已完成、已验证 |
| B3 空态与可读性 | ⑤ 知识库行密度 ⑥ 记忆右栏空态 ⑦ 实验页空态 ⑧ 字号与界面密度 | 已完成、已验证 |
| B4 可达性 | ⑨ 键盘可达 + aria-current + 焦点陷阱 | 已完成、已验证 |

---

## B1 交互主线（已完成）

### ① 从别的页面切回「智能对话」不再强制开新会话

- **症状**：从知识库 / 论文页 / 工具包切回对话，当前上下文直接消失，落到「新会话」。用户回到对话页的唯一动机往往就是"接着刚才聊"，这一下把上下文抹掉了。
- **根因**：`js/main.js` 里导航监听写死 `if (it.dataset.page === 'chat') newSession()`——把"切到对话页"当成了"新建会话"，而"+ 新建"才是真正的新会话入口。
- **改法**：
  - `js/sessions.js` 新增 `LAST_KEY = 'ml-last-session'`、`_rememberSession(id)`、`restoreSession()`：已有会话原样保留；内存里没有会话时按本机记录恢复；确实没有才留空态。
  - `selectSession()` 与 `chat_sse.js` 会话创建成功后写入该 key；`newSession()` 清掉该 key（新建是真·新会话）。
  - `js/shell.js` 导航绑定在 `setPage('chat')` 之后调 `restoreSession()`。
  - `js/main.js` 删除原先的 `newSession()` 导航监听，留注释说明这条绑定已迁到 shell.js。
- **验证**（`p11_b1_check.py`）：点会话 A → 切论文页 → 切回对话，活动 `data-sid` 仍是 A、标题仍是 A 的标题、历史 4 条消息还在；刷新页面（内存无会话）后再切页，按 `ml-last-session` 恢复回 A。

### ② 删除当前课题后，步骤条残留已删课题的进度

- **根因**：`js/paper.js delPaper()` 只调 `renderPaperPanel()` 清主面板，没调 `renderPaperSteps()`，步骤条还挂着已删课题的 7 步状态。
- **改法**：删掉当前课题时同时 `curPaper = null` → `renderPaperPanel()` + `renderPaperSteps()`。
- **验证**（`p11_b1_check.py`，用 fetch 桩拦掉真实 DELETE，不改用户数据）：确认后步骤条变 `.stepbar-empty`、列表无 `active` 项、主面板回到未选态，且真实数据未被删除。

### ③ 论文左列信息质量

- **症状**：
  1. 标题在 JS 里 `esc(p.title).slice(0, 18)` 硬截断，长课题只剩半句，几篇相近的课题分不出来；
  2. 删除键是绝对定位的 12px `✕`，命中区约 8×14，标题折行会被压在下面；
  3. 刻度只写「29% + 阶段名」，读不出是"已到这一步"还是"正在跑这一步"；
  4. 8 篇课题竖排一列，没有搜索也没有排序，找老课题只能滚。
- **改法**（`js/paper.js` + `index.html`）：
  - 标题不再截断，改 CSS `-webkit-line-clamp:2`；卡片右留 34px gutter，标题右缘 432 < 删除键左缘 434，不互相侵入。
  - 删除键改成 `<button class="paper-del">`，固定 `top:5px; right:4px`、28×28 命中区、`:focus-visible` 有描边，可键盘聚焦。
  - 刻度写成人话：`已到「文献检索」· 29%` / `7 步已完成 · 100%` / `未开始 · 0%`，右侧补 `08-24` 更新日（mono），卡片底部加 2px 进度条（`--ml-grad`）。
  - 左列头改「课题列表 + 计数」，加搜索框（按标题 + 主题匹配，Esc 清空）与排序按钮（`更新` ⇄ `标题`，默认按 `updated_at` 新→旧）。
  - `loadPapers()` 拆成「拉接口 → 缓存 `_papers` → `renderPaperList()`」；筛选/排序/选中只重绘本地缓存，不打接口。
  - 全部走令牌（`--ml-card`/`--ml-input-bg`/`--ml-grad`/`--ml-card-solid`/`--ml-danger`/`--radius-*`/`--mono`），不写死颜色，换皮肤自动跟随。
- **验证**（`p11_paper_left.py`，全部 PASS）：计数 8 = 课题数；8 条标题与 API 逐条一致且无省略号；把标题换 40 字压力测试，行高 18.125px、高度 36.25px = 恰好 2 行；删除键 `BUTTON`、28×28、距右缘 5px；刻度句式与百分比与 API 一致；搜「钙钛矿」命中 2/8；无匹配给提示；排序切换顺序反转、再点回时间序、默认序确为 `updated_at` 新→旧；点选后仅 1 条 active、步骤条非空态；无 JS 报错。
- **回归**：`--lint` 全部通过（原生弹窗 0 / canvas 写死色 0 / script 3 / 演示层痕迹 0）；`paper`(浅 [10,8,6,4]) / `celadon`(浅 [12,9,7,5]) / `deep-space`(深 [14,11,9,6]) / `cyber`(深 [3,2,2,1]) 四套 audit 全 PASS，低对比 0，画布亮度差 22–33。

### B1 的取舍与遗留

- `selectPaper()` 现在只做本地重绘，不再重拉整张列表；`createPaper()` 之后仍走 `loadPapers()` 保证新课题进缓存。
- 左列宽 225px 未变（加搜索框后 8 篇课题需要滚动，但标题/搜索/排序固定，只有卡片区滚）。如果后续觉得拥挤，可以把左列提到 248px——这会牵动论文页三栏比例，留给下一批评估。
- 论文左列的 `✕` 仍是常显（opacity .5），没有做成 hover 才出现：会话列表那条"hover 才显示三个按钮"正是 P1-④ 要改掉的毛病，这里不做反向操作。

---

## B2 列表规模（已完成）

### ④ 会话列表扛不住规模

- **症状**：50 条会话全堆在一个「会话」分组下，没有任何时间信息；每行标题右留 62px 给三个"hover 才出现"的按钮（实际只能显示约 10 个汉字）；预览行 `display:none`（存了 26 字却看不见）；消息数 10px；行首还有个 `left:10px` 的绿点一直被标题字形盖住，纯装饰。
- **根因**：列表模板把"操作入口"当成常驻 chrome 预留空间，而操作只有在写字时才需要；时间维度（`last_active`）接口早就给了，前端一直没用。
- **改法**：
  - **新建 `js/menu.js`**：`openMenu(anchor, items, opts)` / `closeMenu(restoreFocus)` / `menuIsOpen()` 锚点浮层菜单。贴锚点右缘对齐、下方放不下翻到上方、左右夹进视口；Esc 关闭并把焦点还给锚点；↑↓ 在项间移动；点外部 / 滚动 / resize 收起；`ml-pop-in` 0.13s，`prefers-reduced-motion` 关掉；材质全走 `--ml-card-solid`/`--ml-card-border`/`--ml-shadow-modal`/`--radius-*`/`--ml-glass-blur`，`z-index:1100`（低于自有对话框 1200）。
  - **`js/sessions.js loadSessions()` 重写**：按 `last_active` 分 `今天/昨天/本周/更早`，组头带计数；`_whenOf()` 相对时间（刚刚 / N 分钟前 / HH:MM / 昨天 HH:MM / 周X / M-D）；行尾只留一枚 `.s-more`「⋯」（22×22、常显 opacity .45），点开菜单三项「归档 / 重命名 / 删除」（线性 SVG 图标、删除 danger），`stopPropagation` 防止冒泡到 `data-act=select`；预览改 1 行 clamp 常显；消息数回 11px；删掉 `.s-dot` 与 `OP_BTN` 三连按钮及对应 CSS；列表项补 `role="option"` / `tabindex=0` / Enter·Space 选中。
  - **`index.html`**：`.s-title` padding-right 62→26；新增 `.s-meta .s-when`（mono 10.5、`margin-left:auto`）、`.s-preview`（1 行 clamp）、`.s-group .s-group-n`、`.ml-pop*` 整套 CSS；`#session-list` 加 `role="listbox"`。
- **踩到的坑**：`.ml-menu` 与既有模型选择下拉（`index.html` line 246，默认 `display:none`、`.show` 才显示）撞命名空间，浮层渲染出来却被藏住、Playwright 判"不可见"；整套改名 `.ml-pop` 后正常。另一处是 `openMenu` 里创建了按钮却漏 `el.appendChild(b)`，菜单是空壳。
- **验证**（`p12_sessions.py` ALL PASS）：50 条分 `昨天 3 / 更早 47`（与 `last_active` 独立实算一致）；顺序即 `last_active` 新→旧；每行带「N 条消息 + 时间」且格式合法；标题右留白 26px、`⋯` 为 `BUTTON` 22×22、opacity .45；预览 `flow-root`、clamp 1、高 15.94 = 行高 15.95；浮层 3 项、贴右缘 gap 6.02px、`radius 11px`、`shadow rgba(0,0,0,.5) 0 24px 80px`、`z 1100`、不越视口、首项自动聚焦；↓ 键移动、Esc 关闭且焦点回到 `⋯`、点外部收起；点 `⋯` 不切换会话；重命名/删除都走自有 `.ml-dialog`（删除 `.is-danger`）；搜索 `zzz不存在` 时条目与组头都收起（0/0），清空恢复。
- **四档补验**（`p12_buckets.py` ALL PASS）：真实数据只有「昨天/更早」两档，另用合成时间戳（1 分钟前 / 1 天多前 / 3 天前 / 40 天前）跑出 `今天:1 昨天:1 本周:1 更早:1`，文案分别为 `1 分钟前` / `昨天 14:56` / `周二` / `10-04`。
- **回归**：`--lint` 全部通过（hex 2 且均为纯白、原生弹窗 0、canvas 写死色 0、script 3、演示层痕迹 0）；`paper`/`celadon`/`deep-space`/`cyber` 四套 audit 全 PASS，低对比 0；`--only` 覆盖掉的 `contact-sheet.png` 已用 `--sheet` 复原为 1962×1394 全量版。

### B2 的取舍与遗留

- 「归档」走的是既有接口（`archiveSession` 后重载列表），但列表里没有"归档箱"入口，归档后要去设置页找——归档终究是低频动作，暂不占列表头的一格；后续若用户真在用，再把归档箱做成列表底部一行。
- `role="option"` 的 ↑↓ 导航没有做：列表项自身可聚焦 + Enter/Space 选中已经够用，跨 50 条做 roving tabindex 收益有限，留给 B4 与全局键盘可达一起处理。
- 相对时间的"周X"只到 6 天内（与"本周"档对齐），跨周直接给 `M-D`，避免"上周三"这种需要用户自己换算的说法。
- 未因增多行高而调高侧栏高度：预览行让每行从约 40px 增到约 55px，50 条同一视口内可见条目变少，靠分组与相对时间弥补——如果后续觉得挤，可加"折叠预览（默认关）"开关，放在设置「通用」的界面密度里（B3-⑧ 一起做）。

---

## B3 空态与可读性（已完成）

### ⑤ 知识库文档行太低效、操作不可见

- **症状**：行高 61px 只放「文件名 + N 分块」；精读/移除两枚按钮实测 `opacity:0`（仅 hover 出现）；文件名里全是机器后缀（`openalex_` 前缀、`01_` 序号、`__10_1016_...` DOI 尾巴、`_20261015-213124_0` 抓取时间戳），一列 28 篇看下去除名字什么都读不出；导入只有"拖拽"与"输入绝对路径"两个不显眼入口。
- **改法**（`kb.js` + `index.html` + `main.js`）：
  - 行高层压到 **53.8px**（`padding:7px 11px`、图标 30→26、行距 gap 3）。
  - 两行信息：第一行是**清洗后的标题**（`_docTitle()` 反复剥前缀、去 DOI 尾巴与时间戳、下划线转空格），原始 `source` 完整保留在 `title` 属性与精读抽屉里；第二行 `_docMeta()` 给「来源 · 年份 · 分块」，来源按 `zenodo/openalex/题录/本地` 判定，年份从文件名尾部 `_20xx_` 解析——**解析不到就不写，不猜**。
  - 右侧两枚 hover 文字按钮 → 一枚常显 22×22「⋯」，走 `openMenu`：精读全文 / 复制文件名 / 移除（danger）。旧 `.d-ops/.d-op` 及其 CSS 删除。
  - 导入：新增「选择文件…」主位按钮（多选，`pickUpload()` 拉起系统文件选择器），拖拽改为**多文件**并复用同一条上传通路 `uploadKbFiles(files)`（原拖拽只取 `files[0]`），「按路径导入」改文案为「高级：按路径导入…」并加一句适用场景；面板底部写清"导入到哪个库 + 重复导入会新增副本"。
- **验证**（`b3_check.py`）：行高 53.84；标题无 `openalex_`/`__10`；`title` 保留原文件名；元信息 11px、标题 12.5px；旧 `.d-ops` 计数 0；`⋯` 为 `BUTTON` 22×22、opacity .45；菜单三项、点「精读全文」拉起全文抽屉；`#btn-kb-pick` 触发 `filechooser` 且 `multiple=true`；路径导入按钮文案以「高级」开头。`b3_density.py` 另验 28 条标题全部清洗、年份解析出 2025/2023/2020。

### ⑥ 记忆页右栏常驻空态 + 治理三行看不出能不能点

- **症状**：336px 宽的右栏在未选中时只有两行提示文字，整列空着；左栏「治理」三行只写数字（0 组 / 105 条 / 22 条），看不出是统计还是入口；**另有一个真 bug**：点「无来源标记」原来只是把视图切回"全部"，等于按了没反应。
- **改法**（`graph.js` + `index.html`）：
  - 右栏未选中时改 `_renderDetailIdle()`：**本库统计**（有效记忆 / 分类数 / 近 7 天新增）→ **最近变更**（按 `created_at|updated_at` 取最近 5 条，带日期、摘要、分类色，点一条直接进详情）→ **待处理建议**（疑似重复 / 无来源 / 已合并，带动作文案与箭头，命中时描边提亮）。没有重复时点「去检测」给一句自有对话框说明，不留"按了没反应"。
  - 治理三行改**两行卡片**：上行计数、下行写这一下点下去会发生什么（「去检测相似度 →」/「筛选出这些条目 →」/「查看并撤销 →」），补 `role=button`/`tabindex`/Enter·Space。
  - 新增 `_memView='nosrc'` 视图，`currentItems()` 真按 `!source_type` 过滤。
- **验证**（`b3_check.py`）：未选中时右栏 `.di-stat`×3、`.di-rec`×5、`.di-tip`×3 且每条含「→」；治理卡片都同时有 `.gv-row` 与 `.gv-act`；点右栏最近变更能选中并出详情；用桩数据（4 条里 2 条带 `source_type`）验证「无来源标记」过滤生效：4→2 且结果里 0 条带来源，卡片进 active 态、计数与结果一致。

### ⑦ 实验页数据可视化空态是纯色矩形

- **根因（比评审写的更具体）**：首屏在别的页面时这块 canvas 是 `display:none`，`_setupCanvas()` 把画布压成 **1×1**，`renderViz()` 那一刻什么也画不上去，用户第一次切进来看到的只是 CSS 底色 —— 所以"没有坐标系"。
- **改法**（`exp.js` + `index.html`）：
  - 新增 `drawEmptyGrid()`：按当前模式画一组淡色坐标系（曲线=2θ/强度，相图=成分/温度），`globalAlpha 0.42` 让它退成底纹，颜色全取令牌。
  - `initViz()` 加 `ResizeObserver`：等 canvas 真拿到宽度后再重绘一次（这正是根因修复）。
  - canvas 上叠 `#viz-empty` 引导层（`pointer-events` 只给按钮）：「这里还没有数据 + 一行说明 + 载入示例（主）/ 去粘贴数据」，数据一有就 `is-hidden`。
  - 右栏 `.page-side` 加 `padding-top:6px`，卡片顶边不再比 `page-title` 高。
- **验证**（`b3_check.py`）：空态画布非透明像素 10706（原来 0，画布是 1×1）；引导层 `display:flex`、两个动作；点「载入示例」后引导消失、`数据组：1 · 数据点：12`、文本框 102 字符；清空再渲染回到空态；右栏与标题顶差 +6px。

### ⑧ 字号偏小 + 缺界面密度

- **改法**：
  - 设置「通用」新增 **界面密度三档（紧凑 / 标准 / 舒适）**：`themes.js` 增 `DENSITIES/normalizeDensity/readDensity/applyDensity`，落 `<html data-density>`；`index.html` 首屏预上色 IIFE 里同步落地（避免模块起来后再跳一次行高）；设置页分段控件走令牌；持久化键 `ml-density`。
  - 覆盖范围**刻意受控**，只动主列表与卡片（`.doc-item`/`.mem-row`/`.session-item`/`.paper-item`/`.tool-tile`/`.stng-row`/`.mc-ov-cat`/`.di-stat`）：紧凑档文献行 53.8→49.8 并收起会话预览，舒适档 53.8→61.3、标题 12.5→13px。
  - 字号：把属于正文/元信息的 10.5px 抬到 11px（记忆元信息、会话时间、右栏统计与最近变更、分区小标题）。**没有做全站 px→rem 重排**：16 套皮肤的圆角阶梯与间距是按现有字号调的，整体缩放会把赛博的 3px 与樱粉的 18px 圆角一起弄坏；10px 仍只留给徽章。
- **验证**（`b3_density.py`）：默认标准档；三枚按钮存在且标准档标记正确；点紧凑 → `data-density=compact`、文献行更矮、会话预览收起；点舒适 → 行更高且标题 13px；**刷新后偏好保留**；可切回标准。

### B3 的取舍与遗留

- 知识库「年代/作者/被引用次数」只落地了**能从文件名确定的部分**（来源类型与年份）。`/api/kb/{name}` 的 `document_list` 只给 `id/source/chunks`，作者与被引次数后端没有，前端不编。
- `.doc-item` 的第二行没有放绝对路径：`document_list` 不含 `path`（只有打开单篇的接口才给），路径仍在精读抽屉里。要把路径放进列表，得让后端在 `document_list` 里补字段。
- 记忆右栏的"最近变更"取的是 `created_at`（后端没有单独的回写/编辑时间），所以"最近变更"实际是"最近新增 + 有 updated_at 的按它排"，语义上略窄于字面。
- 实验页空态示例数据的坐标系范围是固定的示意值（2θ 0–80 / 强度 0–1000、成分 0–100 / 温度 0–400），不是按数据自适应——因为没有数据可自适应。
- 界面密度目前不作用于对话流与论文主面板（那两处行高由内容自身决定），后续若要做，得先给它们抽出行高令牌。

---

## B4 键盘可达（已完成）

### ⑨ 只能鼠标用：导航不是按钮、浮层不锁焦点、列表不会动

- **症状**：一级导航是 `div`，Tab 走不到、键盘切不了页；对话框和文献精读抽屉打开后 Tab 会跑到背后的页面上，关掉后焦点掉到 `body`；会话历史 / 文献列表 / 记忆行只能用鼠标点。
- **改法**：
  - **导航**：6 枚 `.nav-item` 由 `div` 改 `button`，补 `background:none;border:0;font-family/size:inherit;text-align:left;width:100%`（外观实测不变：仍 37px 高、14px 字、图标 17px），加 `:focus-visible` 令牌描边；静态标记给 chat 项写 `aria-current="page"`，`setPage()` 每页重写，`bindShell()` 启动时再兜一次。
  - **焦点陷阱**：`core.js` 新增两个通用工具 —— `rovingKeys(container, sel)`（↑↓/Home/End 在列表内移动焦点，滚到可见）与 `trapFocus(container)`（Tab/Shift+Tab 在容器内循环，返回 `release()` 把焦点还给打开它的元素）。对话框在既有 keydown 里补了 Tab 分支（不引第三方 focus-trap，零构建下自写最小实现）；精读抽屉用 `trapFocus()`，并在 markup 上补 `role="dialog" aria-modal="true" tabindex="-1"`。
  - **列表**：会话行（早已有 Enter/空格）补 `rovingKeys`；文献行加 `tabindex="0" role="button"` + Enter 开精读 + `rovingKeys`；记忆行加 `tabindex="0" role="button"` + Enter/空格选中 + `rovingKeys`。三处 `rovingKeys` 都用 `data-keys` 守卫，重渲染不重复绑定。
- **验证**（`b4_check.py`，26 条全 PASS）：导航全为 `BUTTON` 且 `tabIndex 0`；焦点在「知识库」按 Enter 真切页且 `aria-current` 跟随；会话列表 ↓/↓/Home/End 焦点正确移动、Enter 选中并高亮；`⋯` 菜单可开；删除对话框打开后 Tab 连按 6 次不跑出、Shift+Tab 从末项绕回首项、Esc 关闭且焦点回到 `⋯`、取消后会话未被删；文献行 ↓ 下移、Enter 开抽屉、抽屉内 Tab 不出界、Esc 关闭且焦点回到文献行；记忆行 ↓/Enter 选中且右栏出详情。
- **回归**：`b3_check.py` / `b3_density.py` / `p12_sessions.py` / `p11_b1_check.py` 全 PASS；`--lint` 通过；`paper/bloom/mist/cyber` 四套 audit 低对比 0；contact-sheet 已复原 1962×1394。

### B4 的取舍与遗留

- 列表里的 `rovingKeys` 只处理 ↑↓/Home/End，没有做"输入首字母跳转"（会话/文献都是中文标题，拼音首字母索引需要额外词表，收益不成比例）。
- 焦点陷阱只管 Tab 循环，不做 `inert`/`aria-hidden` 把背景置灰——零构建下要手动维护"哪些兄弟节点该 inert"，容易漏；当前实现已能让焦点不逃逸，屏幕阅读器的背景可读性属于后续 P2。
- 没做快捷键面板（⌘K）——那是 P2 里的独立条目，和本批的"可达性"分开。



