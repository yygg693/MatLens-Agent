# MatLens 工作台 · 主题皮肤（Skins）

> 作用域：`design/prototype`（FastAPI `:7896` 托管的那套零构建原生 JS 工作台）。
> 上游 `web/`（dashboard）与 `apps/desktop`（Electron）各有一套独立主题系统，本文件不涉及。
> 建立 2026-11-12；同日完成第四轮（材质统一 + 扩到 16 套）。
> 核心约定一句话：**组件只认令牌，令牌由皮肤块提供；换肤 = 换一个 `data-skin` 属性。**

---

## 1. 交付了什么

| # | 能力 | 落点 |
|---|---|---|
| 1 | **16 套皮肤**（深色 11 / 浅色 5） | `index.html` 的 `<style>` 末尾 16 个 `:root[data-skin="…"]` 块 |
| 2 | 全站颜色令牌化（强调色 / 面板 / 墨色 / 语义色 / 按钮前景 / 渐变文字） | `index.html` `:root` + 全部组件规则 |
| 3 | **全站材质令牌化**（圆角阶梯 / 玻璃模糊 / 浮层阴影 / 内高光 / 薄罩 / 遮罩） | `index.html` `:root` + 44 选择器浅色块 + 组件规则 |
| 4 | 设置页「通用 → 主题皮肤」画廊（**4 列 × 4 行 16 卡** + 跟随系统开关） | `index.html`（DOM + CSS）＋ `js/settings.js` |
| 5 | 皮肤注册表与偏好解析（单一事实来源） | `js/themes.js` |
| 6 | 首屏预上色（不闪默认配色） | `index.html` 末尾内联 IIFE |
| 7 | 记忆图谱 canvas 强调色跟随皮肤 | `js/graph.js`（`_themeSky()` + `ml:skinchange`） |
| 8 | 自检脚本（静态 lint / 截图 / 材质一致性 / 对比度 / 换肤链路 / 对照总图） | `design/tools/skin-check.py` |
| 9 | 16 套对照总图 + 逐套 + 逐页截图（16×7=112 张） | `design/skins-preview/` |

---

## 2. 16 套皮肤

深色 11 套在前、浅色 5 套在后（顺序 = `js/themes.js` 的 `SKINS` = 画廊顺序）。

| id | 名称 | 明暗 | 底色 | 强调色 | 圆角阶梯 xl/l/m/s | 玻璃 blur | 质感要点 |
|---|---|---|---|---|---|---|---|
| `deep-space` | 深空 | 深 | `#0a0e1a` | 天青 `#38bdf8` | 14/11/9/6 | 18px | 默认皮肤（`:root` 本体，没有独立别名块） |
| `graphene` | 石墨烯 | 深 | `#0a0c10` | 钢银 `#9fc7dd` | 10/8/6/4 | 14px | 石墨黑 + 钢银 · 冷冽六角晶格 |
| `crucible` | 熔炉 | 深 | `#140a06` | 琥珀 | 12/9/7/5 | 16px | 高温实验 · 琥珀与炉火橙 |
| `aurora` | 极光 | 深 | `#05100e` | 青绿 `#2dd4bf` | 16/12/9/7 | 22px | 极夜绿紫 · 低温等离子辉光 |
| `quantum` | 量子紫 | 深 | `#0b0713` | 品红 | 14/11/9/6 | 18px | 深紫近黑 · 品红高光 |
| `abyss` | 深海 | 深 | `#04101c` | 荧光青 `#22d3ee` | 14/11/9/6 | 20px | 深海蓝黑 · 生物荧光青 |
| `mono-ink` | 墨白 | 深 | `#0b0b0c` | 中性灰 | 6/4/3/2 | 8px | 纯灰阶 · 纸墨般克制 |
| `cyber` | 赛博 | 深 | `#04080a` | 终端绿 `#00ffa3` | 3/2/2/1 | 10px | 黑底霓虹 · 直角硬边 |
| `steel` | 钢蓝 | 深 | `#10151c` | 钢蓝 `#8fb6d8` | 10/8/6/4 | 14px | 冷轧钢 + 青灰 · 工业仪表盘（青绿做副色） |
| `bronze` | 青铜 | 深 | `#0f0d08` | 铜金 `#d8b26a` | 12/9/7/5 | 12px | 铜绿包浆 + 錾刻 · 老仪器金属 |
| `oled` | 纯黑 | 深 | `#000000` | 纯白 `#fafafa` | 6/4/3/2 | 8px | OLED 纯黑，只留白与灰（`--ml-on-accent:#0a0a0a`，白底按钮压黑字） |
| `mist` | 晨雾 | 浅 | `#f4f6fb` | 天青 `#0ea5e9` | 14/11/9/6 | 18px | **浅色默认**，等价于旧的 `light` |
| `parchment` | 羊皮纸 | 浅 | `#f7f1e6` | 棕金 | 8/6/5/3 | 10px | 米黄纸感 + **衬线正文**（`--font` 换 Noto Serif SC） |
| `celadon` | 青瓷 | 浅 | `#eef5f2` | 青釉 `#0f766e` | 12/9/7/5 | 16px | 淡青釉面 · 实验室冷光 |
| `bloom` | 樱粉 | 浅 | `#fdf2f5` | 玫红 `#be185d` | 18/14/11/8 | 16px | 樱粉暖底 · 玫红与紫罗兰（最圆润） |
| `paper` | 素纸 | 浅 | `#f5f4f1` | 墨灰 `#57534e` | 10/8/6/4 | 10px | 无彩浅纸 · 只有墨与灰 |

深色皮肤只切「深色表面」那套令牌；浅色皮肤额外复用文件里已有的
`:root[data-mode="light"]` 覆盖块（44 个选择器），并把自己的 `--ml-panel-rgb`
写成白色系，所以浅色皮肤的玻璃面板、弹层、代码洼地不会翻黑。

---

## 3. 令牌契约（改皮肤只碰这些）

`index.html` 的 `:root` 定义全部默认值（= 深空），皮肤块按需覆盖。

### 3.1 颜色
| 令牌 | 用途 | 备注 |
|---|---|---|
| `--ml-bg` / `--ml-bg-soft` | 页面底 / 次级底 | 皮肤必须覆盖 |
| `--ml-card` / `--ml-card-solid` / `--ml-card-deep` | 玻璃卡片 / 实心卡片 / 薄层 | 深浅两套语义 |
| `--ml-card-border` / `--ml-ring-track` | 细边框 / 进度环轨道 | 浅色皮肤要换成墨色系，否则白上白看不见 |
| `--ml-text` / `--ml-text-dim` / `--ml-text-faint` | 主 / 次 / 弱文字 | **faint 用于 10~11px 小字，必须 ≥ 4.6:1** |
| `--ml-sky` `--ml-indigo` `--ml-teal` `--ml-cyan` | 实色强调 | `--ml-sky` 是主强调 |
| `--ml-sky-rgb` `--ml-indigo-rgb` `--ml-teal-rgb` `--ml-ok-rgb` `--ml-warn-rgb` `--ml-danger-rgb` | 通道值 `r,g,b` | 组件里所有半透明强调都写成 `rgba(var(--ml-sky-rgb),.2)`，换肤自动跟着变 |
| `--ml-ok` / `--ml-warn` / `--ml-danger` | 语义色 | 状态点、标签、危险按钮 |
| `--ml-on-status` | 状态徽章上的字色 | 深色 `#04121f` / 浅色 `#ffffff`（压在 ok/warn 亮底上） |
| `--ml-grad` | 主渐变 | **必须能承载白字**（`--ml-on-accent`），用于主按钮/激活态 |
| `--ml-brand-grad` | 品牌渐变 | 只给渐变文字（`.brand-name` / 页面标题 / 图谱标题数字），不铺背景 |
| `--ml-grad-soft` | 淡渐变叠加 | 选中行、激活 tile 的底 |
| `--ml-panel-rgb` / `--ml-panel-deep-rgb` | 玻璃面板底 / 浮层底 | 深色给深值，浅色给 255,255,255 系 |
| `--ml-ink-rgb` | 浅色模式下的深墨 | 浅色皮肤用它做淡阴影/淡填充 |
| `--ml-sunken` | 凹陷面（pre/代码块/引用片段/编辑框） | 深色 `rgba(0,0,0,.22)`；浅色 `rgba(15,23,42,.05)` |
| `--ml-input-bg` / `--ml-lattice` | 输入框底 / 背景网格线 | |
| `--ml-on-accent` | 强调填充上的文字色 | 默认白；纯黑皮肤压黑字 |
| `--ml-inset` | 卡片顶部 1px 内高光 | 深色白 .09／浅色白 .92——**与 `--ml-wash` 一起取代写死的 `rgba(255,255,255,.0x)`** |
| `--ml-wash` | 悬停 / 徽章薄罩 | 深色白 .07／浅色墨 .05（浅色下不能再用白罩，否则悬停没反馈） |
| `--ml-scrim` | 遮罩层底 | 深色夜蓝 .55／浅色墨 .42（弹窗、抽屉、读稿层共用） |

### 3.2 材质（这是「每套皮肤自带一套材质」的落点）
| 令牌 | 用途 | 例子（同一角色在三套皮肤里的值） |
|---|---|---|
| `--radius-xl` | 大面：卡片、弹窗、气泡、输入框 | deep-space 14 / cyber 3 / bloom 18 |
| `--radius-l` | 中面：导航项、面板分组、按钮、列表项 | 11 / 2 / 14 |
| `--radius-m` | 小面：标签、徽章、小按钮、缩略图标 | 9 / 2 / 11 |
| `--radius-s` | 微面：状态点底、分隔条、行内小件 | 6 / 1 / 8 |
| `--ml-glass-blur` | 玻璃模糊基数 | 8~22px，随皮肤从「实心」到「厚玻璃」 |
| `--ml-glass-blur-strong` | 强玻璃（浮层）= blur + 10px | calc 派生，不用单独写 |
| `--ml-shadow` | 常驻卡片投影 | 每套皮肤自己一支（冷/暖不同） |
| `--ml-shadow-float` | 浮层投影（菜单/气泡/引用卡/抽屉） | 深色黑影／浅色墨影 |
| `--ml-shadow-modal` | 弹窗投影 | 同上 |
| `--ml-inset` / `--ml-wash` / `--ml-scrim` | 见 3.1 | |

**角色 → 阶梯映射**（迁移时按这套规则落地；新写样式照此选令牌，禁止再写 px）：

| 原字号 | 资质 | 令牌 |
|---|---|---|
| 20 / 16 / 15 / 14 / 13px | 弹窗、大卡片、气泡、输入框 | `--radius-xl` |
| 12 / 11 / 10px | 导航项、按钮、分组、列表项 | `--radius-l` |
| 9 / 8px（含 `0 8px 8px 0` 组合角） | 标签、徽章、小按钮 | `--radius-m` |
| 7 / 6 / 5 / 4 / 3 / 2 / 1px | 状态点底、分隔条、行内小件 | `--radius-s` |
| 50% / 9999px | 胶囊、圆点、头像 | 保持百分比，不算字面量 |

### 3.3 前景与模式
`--ml-on-accent`（强调填充上的文字色）、`--ml-on-status`、`color-scheme: dark|light`。
深色皮肤的 `--font` 用默认无衬线；parchment 换 `Noto Serif SC`（正文可读性优先）。

---

## 4. 状态与持久化

```
localStorage['ml-theme']  ──┐
                            ├─ 页面属性：data-skin（皮肤 id 或 'system' 解析结果）
后端 general.theme          ─┘            data-mode（dark|light）
（→ config.yaml display.theme）            data-theme（= data-mode，兼容旧脚本）
```

- **本机偏好优先**：`localStorage` 有值就听它；没有才用后端 `general.theme` 作种子（并写入本机）。
  这样刷新不会被其它设备的旧值拽走，第一次打开的机器又能继承账号配置。
- 点卡片 / 拨「跟随系统」→ 立即生效（`applyThemePreference`）→ 同时 `PUT /api/settings {general:{theme}}`
  （失败不影响本机上色，只是不同步）。
- 别名：`dark → deep-space`，`light → mist`。后端默认值仍是 `"dark"`
  （`tests/kit/test_settings_store.py` 断言它，不改），前端靠别名兼容。
- `system`：按 `prefers-color-scheme` 解析为 `mist`（浅）或 `deep-space`（深），
  并且只有偏好为 `system` 时才响应系统切换（选了具体皮肤不被系统打扰）。
- 换肤后 `window.dispatchEvent(new CustomEvent('ml:skinchange', {detail:{skin,mode,preference}}))`；
  canvas 类组件（记忆图谱）据此清颜色缓存。

---

## 5. 新增一套皮肤（三处同步 + 一条材质阶梯）

1. **CSS 块**：在 `index.html` 皮肤区末尾加
   ```css
   /* 名字 —— 一句话质感描述 */
   :root[data-skin="my-skin"]{
     --ml-bg:#…; --ml-bg-soft:#…; --ml-sunken:…;
     --ml-card:…; --ml-card-solid:…; --ml-card-deep:…;
     --ml-card-border:…; --ml-ring-track:…;
     --ml-text:#…; --ml-text-dim:#…; --ml-text-faint:#…;   /* faint ≥ 4.6:1 */
     --ml-sky:#…; --ml-indigo:#…; --ml-teal:#…; --ml-cyan:#…;
     --ml-sky-rgb:…; --ml-indigo-rgb:…; --ml-teal-rgb:…;
     --ml-grad:linear-gradient(...);          /* 能承载白字 */
     --ml-brand-grad:linear-gradient(...);
     --ml-grad-soft:linear-gradient(...);
     --ml-shadow:…; --ml-lattice:…; --ml-input-bg:…;
     --ml-ok/--ml-warn/--ml-danger + 对应 -rgb;
     --ml-panel-rgb:…; --ml-panel-deep-rgb:…; --ml-ink-rgb:…;
     --ml-on-accent:#ffffff;                  /* 纯黑类皮肤可压黑字 */
     --ml-glass-blur:…px; --ml-blob-opacity:…;
     --radius-xl:…px; --radius-l:…px; --radius-m:…px; --radius-s:…px;  /* 必须单调递减 */
     color-scheme:dark;                        /* 浅色皮肤写 light */
   }
   ```
2. **注册表**：`js/themes.js` 的 `SKINS` 加一条
   `{ id:'my-skin', label:'名字', mode:'dark'|'light', desc:'一句话', swatch:['#底','#次','#强调'] }`。
3. **浅色皮肤**：`index.html` 末尾内联 IIFE 的 `LIGHT` 清单加 `my-skin:1`
   （它只负责首屏那一瞬间判断该不该套 `data-mode="light"`；漏了会在冷启动闪一下深色）。
4. **材质自洽**：皮肤块必须自带完整 `--radius-xl/l/m/s` + `--ml-glass-blur`（deep-space 除外，它继承 `:root`）。
   `--radius`（单数）是历史别名，已指向 `--radius-xl`，不要再单独写。

`SKINS` 的顺序 = 画廊顺序，深色放前、浅色放后。画廊 4 列，16 套正好 4 行铺满。

---

## 6. 自检

```powershell
# 全套（lint + 16 套截图 + 材质一致性 + 对比度 + 换肤链路 + 对照总图）
D:\Python313\python.exe design\tools\skin-check.py

# 单跑某一项
D:\Python313\python.exe design\tools\skin-check.py --lint    # 静态：皮肤块外不许有写死颜色
D:\Python313\python.exe design\tools\skin-check.py --shots
D:\Python313\python.exe design\tools\skin-check.py --audit
D:\Python313\python.exe design\tools\skin-check.py --flow
D:\Python313\python.exe design\tools\skin-check.py --sheet   # 只重拼 4×4 对照总图

# 分批跑（Chromium 驱动连跑十几套偶发崩溃时用；每批独立进程）
D:\Python313\python.exe design\tools\skin-check.py --shots --only steel,bronze,oled,mist
```

脚本做六件事：

1. **静态 lint**：把 `:root` / 皮肤块遮掉后，全站不许再有写死的 `#hex`（纯白除外）或 `rgb()` 字面量；
   只允许镜面反光 `rgba(255,255,255,.30/.10)`。
2. **逐套截图**：`localStorage` 设偏好 → 刷新 → 断言 `data-skin` / `data-mode` / `--ml-bg` 与注册表一致。
3. **材质一致性**（每套 × 6 个页面 + 设置弹窗）：
   - 所有表面件的圆角必须落在该皮肤的 `--radius-xl/l/m/s` 阶梯上（或 50% 胶囊）→ 挡住「某页自己写了个 20px」；
   - 玻璃模糊只能取 `--ml-glass-blur` / `+10px` / ≤4px（遮罩虚化）→ 挡住「某层自己写了个 28px」；
   - 同一皮肤跨页面卡片描边必须是同一色（强调色状态描边豁免）→ 挡住「某页自己写了一套材质」。
4. **对比度审计**：采样 15 个文字选择器（正文 ≥ 4.5、大字 ≥ 3）。
5. **换肤链路**：点卡片 → 立即生效 + 写回后端 / 刷新仍生效 / 「跟随系统」落到浅色；跑完把后端 theme 还原。
6. **对照总图**：16 套 4×4 拼图 `skins-preview/contact-sheet.png`。

**2026-11-12 验收记录**（本机 `:7896`，Chromium headless 1600×960）：

- 16/16 套 `--ml-bg` / `data-skin` / `data-mode` 全对；画廊 16 卡 4×4 一屏收下（卡片底部不裁切）。
- 材质一致性 16/16 通过：阶梯实测 `[14,11,9,6] … [3,2,2,1]` 与皮肤块声明一致；模糊实测 8~22px；
  每套抽 92~96 个表面件，跨页面描边零冲突（3 套曾报「accent 描边混入」，已按强调色豁免）。
- 对比度 16/16 低对比 0 项（修前浅色皮肤 faint 只有 2.37~2.98，已按皮肤逐套抬到 ≥4.6）。
- 静态 lint 通过：皮肤块外 hex 2 个（均为纯白物理高光）、rgb 字面量 0。
- 换肤链路全通：`oled` 点选即时生效 → 刷新保持 → 后端 `general.theme=oled`；
  「跟随系统」→ `mist` + `data-mode=light` + 后端 `system`；跑完后端还原 `dark`。
- 逐页截图 112 张（16 套 × 7 页）在 `skins-preview/pages/`。
- 控制台 0 错误（唯一被拦的是公网 KaTeX CDN，脚本主动 abort，属截图需要）。

---

## 7. 本次改动的文件

| 文件 | 改动 |
|---|---|
| `design/prototype/index.html` | `:root` 颜色 + 材质令牌；全站字面量令牌化：强调色 sky 166 / indigo 8 / ok 37 / warn 20 / danger 37；圆角 268 → 0 字面量（237 处接阶梯 + 组合角 3 处）；玻璃模糊 13 处接 `--ml-glass-blur`；黑影 11 处接 `--ml-shadow-float/modal`；内高光 31 处接 `--ml-inset`；遮罩 7 处接 `--ml-scrim`；语义标签/状态点/危险按钮接 `--ml-ok/--ml-warn/--ml-danger`；浅色覆盖块 44 选择器改挂 `data-mode`；16 套皮肤 CSS；画廊 4 列；首屏预上色；设置弹窗 640→760 高（16 卡不裁切） |
| `design/prototype/js/themes.js` | 新增：`SKINS` 16 条、偏好解析、`applyThemePreference`、`onSystemSchemeChange`、`ml:skinchange` |
| `design/prototype/js/settings.js` | 画廊渲染 + 点选/键盘 + 跟随系统开关；本机偏好优先；防重复绑定 |
| `design/prototype/js/graph.js` | `_themeSky()` 读 `--ml-sky` 并缓存，`ml:skinchange` 失效；6 处 canvas 强调色与 2 处内联高亮接令牌 |
| `design/frontend-design.md` | §10 皮肤说明指向本文件 |
| `design/tools/skin-check.py` | lint / shots / audit（材质一致性）/ flow / sheet，支持 `--only` 分批 |
| `design/skins-preview/` | 16 套 + 2 张画廊 + 112 张逐页 + `contact-sheet.png`（1962×1394） |

不改的：`web/src/themes/presets.ts`（dashboard 8 套）、`apps/desktop/src/themes/presets.ts`（桌面 6 套）、
`matlens_cli/skin_engine.py`（CLI 皮肤）——它们是不同前端的独立体系。

---

## 8. 坑位备忘

- **组件里不要再写 `rgba(255,255,255,.0x)` / `rgba(0,0,0,.2x)` 当表面色**：那等于假定底色是深色，
  浅色皮肤下会白上白、悬停没反馈。要用 `--ml-card-deep` / `--ml-input-bg` / `--ml-sunken` /
  `--ml-inset` / `--ml-wash` / `--ml-scrim` / `--ml-panel-deep-rgb`。
- **圆角只准写 `--radius-*`**。历史遗留的 `--radius`（单数）已别名到 `--radius-xl`；
  `:root` 里曾同时存在 `--radius-s:9px`，会盖掉阶梯里的 6px，已删——新加皮肤时别再写单数版。
- **小字（≤11.5px）不要用比 `--ml-text-faint` 更淡的颜色**，否则浅色皮肤过不了 WCAG AA；
  调 faint 时按皮肤底色算，别用同一支灰跨皮肤。
- **`--ml-grad` 会被白字压着**，浅色皮肤要给它足够深的渐变，否则白字读不清。渐变文字只走 `--ml-brand-grad`。
- **canvas 吃不了 CSS 变量**：取 `getComputedStyle(root).getPropertyValue('--ml-sky')` 再转 rgba，
  记得在 `ml:skinchange` 里清缓存，否则换肤后线还是旧色。
- **`bindTheme` 会被 `loadSettings` 重入**：监听必须只绑一次（`_themeBound` 守卫），
  否则一次点击切两次（表现为「跟随系统」点了却没开）。
- **画廊顺序与 `SKINS` 顺序一致**；`data-built` 标记保证只建一次卡片。
- **迁移脚本的三个老坑**（下次改皮肤前先看）：
  1. 读 `index.html` 必须 `newline=None`、写必须 `newline='\r\n'`（文件是 CRLF 无 BOM）；
  2. 分段替换的写法（`outside(blocks)` 之类）容易静默返回 0 处替换，改为全局替换 + 计数 + 断言更可靠；
  3. Python 改 JS 别用 `rindex('];')` 定位数组结尾——它命中的是文件里最后一个 `];`，
     曾把 `themes.js` 的 `const alias = SKIN_ALIASES[v];` 劈开，导致整页 JS 语法错误、设置弹窗点不开。
     改成定位具体条目锚点（如 `id: 'mist'`）。
- **Playwright 截图三件套**：`page.route("**cdn.jsdelivr.net/**", abort)` + `wait_until="commit"`
  + `wait_for_timeout(2200)`；默认 `load` 会被公网 KaTeX 拖到 30s 超时。
- **连跑十几套会让 Chromium 驱动崩**：现在 `run_shots` / `run_audit` 每套开一个浏览器，
  另留 `--only` 分批入口；崩了只影响那一套并记进问题清单，不会静默当通过。
- **`skin-check.py` 会写后端 `general.theme`**（测试换肤链路），跑完自动还原起始值；
  异常中断时手动 `PUT /api/settings {"general":{"theme":"dark"}}` 还原。
- **`:7896` 后端可能已不在**（长时间调试后进程被杀）：
  `cd D:\MatLens; .venv\Scripts\python.exe -m matlens_kit.api.server` 隐藏窗口重启，首次启动约 15s
  （要加载记忆库与工具索引，`Invoke-WebRequest` 头几秒会 Connection refused，属正常）。
