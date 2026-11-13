# P1 交互修复施工记录

> 依据 `design/frontend-review.md` 的 P1 九条，按 B1–B4 分批施工。每批改完跑截图与断言，通过后单独提交。
> 基线：`6696b70 fix(design): P0 一致性整改`（品牌矢量标 / 删内联演示层 / canvas 与 JS 接令牌 / 自有对话框）。

批次划分：

| 批次 | 条目 | 状态 |
|---|---|---|
| B1 交互主线 | ① 导航不再清会话 ② 删课题后步骤条重置 ③ 论文左列信息质量 | 已完成、已验证 |
| B2 列表规模 | ④ 会话列表分组 / 相对时间 / 单枚「⋯」 | 已完成、已验证 |
| B3 空态与可读性 | ⑤ 知识库行密度 ⑥ 记忆右栏空态 ⑦ 实验页空态 ⑧ 字号与界面密度 | 未开始 |
| B4 可达性 | ⑨ 键盘可达 + aria-current + 焦点陷阱 | 未开始 |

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

