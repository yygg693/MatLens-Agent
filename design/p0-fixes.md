# P0 一致性整改记录（2026-11-12）

依据 `design/frontend-review.md` 的 P0 清单按顺序施工，本文件记录**改了什么、为什么这么改、怎么验证的**，
供后续复跑自检时对照。施工范围只在前端原型 `design/prototype/`（零构建原生 JS）与自检脚本，
不动后端接口。

---

## 1. 品牌区：不透明位图 → 内联矢量标

**症状**：左上角 logo 在浅色皮肤下是一张深 navy 方块（像是"照片贴在浅色纸上"）；
`matlens` 中段读成 `mat｜lens`；论文工坊标题的「坊」字被竖直切掉一截。

**根因（三处各不相同）**

| 细节 | 根因 | 证据 |
|---|---|---|
| logo 像贴片 | `logo.png` 实测无 alpha 通道、256×215，是一整张深色海报（含六边形+ML+字标+副标），缩到 38px 就是贴片 | Pillow 读 `mode=RGB`，四角取色为深 navy |
| `matlens` 中间断开 | `matlens-display.woff2` 只有 14 个字形（`L M a e n s t 之 得 料 材 看 见 镜`），缺小写 `m` / `l`，m、l 走回退字体导致字宽不一致 | fontTools 枚举 cmap：4c,4d,61,65,6e,73,74,4e4b,5f97,6599,6750,770b,89c1,955c |
| 「坊」被切 | 不是溢出：`background-clip:text` 只绘制**元素盒子**，斜体字形墨迹超出盒子右缘 → 竖直切口 | `range.right == box.right`，overflow 计算为 −2px |

**改法**

- 换成内联 SVG 六边形 + ML 单色渐变（`viewBox 0 0 44 44`，渐变取 `var(--ml-sky)`→`var(--ml-indigo)`），
  `.brand-logo{display:none}`，`.brand-mark{34×34}`；深色皮肤加 `drop-shadow`，浅色不加。
- 字标换可靠字体栈 `Inter, "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif`，
  加 `font-style:italic` 与 `letter-spacing:-.005em`；`.brand-name` 用 `padding + 负 margin` 撑开背景绘制盒。
- 标题渐变字同样加 `display:inline-block; padding:0 .12em .04em .02em; margin:0 -.12em -.04em -.02em`
  （`坊` 与 `记忆中心` 的 hero 数字都覆盖）。
- `@font-face` 保留但注释标明"14 字形残缺子集，无样式引用"；新建 `assets/img/favicon.svg`（同款六边形，硬编码色值，因 favicon 读不到 CSS 变量），并在 `<head>` 补 `<link rel="icon">`。

**验证**：`zoom.py` / `zoom2.py` 3× 与 6× 重拍；`brand-name` 实测宽 73.98px、`letter-spacing −0.222px`；
`document.fonts.check('19px "MatLens Display"')` 为 `false`（已无引用）。

---

## 2. 内联演示层：先迁绑定，再整段删除

**做法**：先逐条比对"内联块里真正在跑、而模块侧没有接管"的行为，迁到 `js/shell.js`
（`setPage` 导航唯一的宿主、`filterSessionList` 会话过滤、Enter/按钮发送、上传区点击、`bindShell()`），
再由 `main.js` 调用 `bindShell()`；确认行为等价后整段删除内联 `<script>` 演示层。

**删掉的东西**：假 `sessions / memories / cites / files / timeline / tools / steps` 数据与
`renderSessions / selectSession / renderMemories / renderCites / renderFiles / renderTimeline /
renderTools / renderSteps / goStep / appendMsg / typeText / simulateConversation / showCite`，
旧导航/输入/API Key/`.g-node` 绑定、内联 `toast`、启动期 4 个假渲染调用，以及设置页里为旧内联脚本
留的 5 个空壳控件。**保留** `<style>` 里的"首屏预上色" IIFE（防冷启动闪色，不属于演示层）。

**顺带补的空态**：`paper.js renderPaperSteps()` 在未选课题时不再留空条，改为
`.stepbar-empty`（「先在左侧选一个课题，这里会显示它的 7 步真实进度」）。

**验证**（`p01_check.py` 全 PASS）：假会话消失（列表读真 50 条）；6 个一级页可切；
步骤条无假进度（未选课题 n=0、选中后 7 步真实）；搜索过滤 50→0 且清空恢复；Enter/按钮都能发送；
上传区点击非演示文案；无 JS 报错。`index.html` 3429 → 3276 行，`<script>` 仍 3 个。

---

## 3. canvas / JS 写死颜色接令牌

- `core.js`：`toolCatColor()` 5 个分类改读 `--ml-sky / --ml-teal / --ml-indigo / --ml-warn / --ml-cyan`；
  token 浮层改用 `--ml-scrim / --ml-card-solid / --ml-input-bg / --ml-grad / --radius-l`。
- `graph.js`：新增 `_cv / _rgbaT / _rgbTriple / _mixHex` 四个读令牌的小工具（带缓存，`ml:skinchange` 清空）；
  `CAT_TOKENS` 取代 `NODE_COLORS`；画布底色按 `--ml-bg` 提亮/压暗三层；经纬网格、各类连线、孤立实体虚线圈、
  路径脉冲、节点标签描边与字色全部接令牌；sprite 在换肤时**重新烘焙**，且浅色皮肤用淡彩核心（白核心贴浅底是一团白雾）；
  浅底时连线 alpha ×1.5，细线才看得见。右栏文字色改 `--ml-text-dim / --ml-cyan / --ml-text / --ml-text-faint / --ml-danger`。
- `paper.js` / `settings.js` / `tools.js` / `chat.js` / `exp.js`：表面色、下拉菜单、分类色、图表色板
  （`VIZ_COLORS` → `_vizColors()` 现取 6 个令牌）、tie-line 与 hover 点统一接令牌。

**验证**：`p02_check.py` 三套皮肤画布均值 paper 220 / parchment 216 / deep-space 45，全部"画布底色随皮肤"；
`p02_overlay.py` 401 触发 token 浮层，浅色皮肤下 `bg rgb(255,255,255)`、`radius 8px`、mask `rgba(15,23,42,.42)`。
（过程中 `_mixHex` 漏一个右括号导致全量模块崩，用 `node --check` 逐文件定位修好。）

---

## 4. 原生 confirm/alert/prompt → 站内自有浮层

**为什么**：原生弹窗不跟随皮肤（浅色皮肤下弹一块 OS 灰板）、阻塞主线程（流式回答和画布动画全停）、
`prompt` 无法给示例或约束输入。

**做法**：新建 `js/dialog.js`，导出 `confirmDialog / alertDialog / promptDialog / closeDialog`，
全部返回 Promise；Enter 确认、Esc 取消、点遮罩取消、焦点落到输入框或主按钮、关闭后回焦到触发元素、
同一时刻只允许一个。DOM 结构 `.ml-dialog-mask / .ml-dialog / .ml-dialog-title / -msg / -label / -input /
-hint / -actions`，按钮 `.mld-btn(-primary / -ghost / -danger)`，危险态加 `!` 圆标。
CSS 全部走令牌：`--ml-scrim`（遮罩）、`--ml-card-solid`（卡面）、`--radius-xl`、`--ml-shadow-modal`、
`--ml-grad` / `--ml-on-accent`（主按钮）、`--ml-danger`（危险键），并尊重 `prefers-reduced-motion`。

**替换范围（19 处 → 0 处）**：`chat_panels.js`（工作区路径、移除工作区）、`chat_right.js`（删记忆）、
`exp.js`（保存记录标题、删记录）、`graph.js`（重复检测空态、删记忆、合并、撤销、保存/新增失败共 6 处）、
`kb.js`（删库、移除文献、导入路径、新建库）、`paper.js`（删除课题、质量门未过的导出确认）、
`sessions.js`（重命名、删会话）、`settings_sessions.js`（彻底删归档）、`settings.js`（清空会话、重置设置）。

文案也从"一问一答"改成"标题给结论、正文给代价"：如删除会话写清"消息将无法恢复"，
导出质量门写清"建议先跑质量巡检"，知识库导入把路径示例写进 `placeholder` + `hint` 而不是塞进 prompt 里。

**验证**（`p03_check.py` 全 PASS）：浅色皮肤下卡面 `rgb(255,255,255)`、圆角跟随 `--radius-xl`、
遮罩取 `--ml-scrim`、危险键取 `--ml-danger`、多行文案 `pre-wrap`；Esc→`false`、Enter→输入值、alert 只有一枚按钮；
**真实调用点**：知识库「新建」弹出输入浮层且取消后没有 `/api/kb` 写请求；论文「删除课题」弹窗标题带真实课题名。

---

## 5. 自检扩项 + 16 套复验

`design/tools/skin-check.py` 新增三类检查（前几项只管"CSS 表面件"，查不出品牌件/浮层/canvas 逃出令牌体系）：

1. **品牌区**（每套皮肤）：内联矢量标可见且 ≥26px、位图 logo 已隐藏、字标字体不含 `MatLens Display`、
   字距为负、页面标题有 padding/负 margin 补偿。
2. **自有对话框**（每套皮肤）：卡面 == `--ml-card-solid`、圆角落在圆角阶梯上、危险键 == `--ml-danger`、关闭后 DOM 清理。
3. **图谱 canvas**（每套皮肤）：元素截图取均值亮度，与 `--ml-bg` 亮度差 ≤60，否则判"画布没跟皮肤"。
4. **静态 lint 扩项**：JS 里不许残留原生 `confirm/alert/prompt`（`dialog.js` 豁免）、不许在 canvas 画笔/渐变/文字里写死色值、
   `index.html` 不许出现演示层痕迹、`<script>` 计数上限 3。
5. 顺手修了脚本自身两个 bug：`registry_size()` 用了未导入的 `re`（画廊卡片数会直接 NameError）、
   审计顺序导致"设置弹窗遮罩挡住侧栏导航"的点击超时。

**复验结果**：16 套皮肤 audit 全 PASS，逐套低对比 0 条；画布亮度与皮肤底色差值 25–39（阈值 60）；
`--lint` 原生弹窗 0 / canvas 写死色 0 / script 3 / 演示层痕迹 0；`--flow` 换肤链路通过；`contact-sheet.png` 1962×1394 重拼。

---

## 6. 期间发现并修掉的额外问题

**换设备/清缓存后皮肤退回深空**：`themes.js readPreference()` 把"本机没存过偏好"和"用户明确选了深空"
都归一化成 `deep-space`，导致 `settings.js` 里"本机优先、否则取后端种子"的分支永远走不到后端。
改为**未存过时返回空串**，由调用方用 `resolveSkinId()` 兜底；`--flow` 增补断言
「新浏览器应用的皮肤必须等于后端 `general.theme`」，现在 `celadon` 种子能正确落到首屏。

**图谱浅色皮肤节点发灰**：sprite 白色核心贴在浅底上会糊成一团白雾，改为浅底用淡彩核心 + 本色外圈。

---

## 7. 待拍板（未动）

- `assets/img/logo.png`（60.8KB，无 alpha）与 `assets/fonts/matlens-display.woff2`（14 字形残缺子集）
  已无任何引用，是否删除留在下次确认——保留不影响渲染，只是仓库里多两个死文件。
