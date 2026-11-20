# -*- coding: utf-8 -*-
"""MatLens 皮肤自检：截图 / 文字对比度 / 材质一致性 / 换肤链路。

用法（需要装了 playwright 的 Python，仓库 .venv 里没有）：
    D:\\Python313\\python.exe design/tools/skin-check.py            # 全套
    D:\\Python313\\python.exe design/tools/skin-check.py --audit    # 对比度 + 材质一致性
    D:\\Python313\\python.exe design/tools/skin-check.py --flow     # 换肤链路
    D:\\Python313\\python.exe design/tools/skin-check.py --sheet    # 只重拼对照总图

校验口径（材质一致性，这是 2026-11-12 新增的硬约束）：
  1. 每套皮肤只有一条圆角阶梯（--radius-xl/l/m/s），任何页面/弹窗里的元素
     圆角必须落在这条阶梯上（或 50% 胶囊），不能出现游离的 20px/13px；
  2. 玻璃模糊只能取 --ml-glass-blur（或 strong = blur+10、或 ≤4px 的遮罩虚化）；
  3. 同一皮肤、不同一级/二级页面，卡片描边必须是同一个 --ml-card-border 解析值；
     否则就是"某页自己写了一套材质"。

产物：design/skins-preview/*.png（逐套 + 逐页 + contact-sheet.png）
退出码：0 通过；1 有断言失败。
"""
import argparse
import json
import os
import re
import sys
import urllib.request

from playwright.sync_api import sync_playwright

URL = os.environ.get("MATLENS_UI_URL", "http://127.0.0.1:7896/")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "skins-preview")

SKINS = [
    ("deep-space", "#0a0e1a", "深空 Deep Space", "深空玻璃 · 天青与靛蓝"),
    ("graphene", "#0a0c10", "石墨烯 Graphene", "石墨黑 + 钢银 · 冷冽六角晶格"),
    ("crucible", "#140a06", "熔炉 Crucible", "高温实验 · 琥珀与炉火橙"),
    ("aurora", "#05100e", "极光 Aurora", "极夜绿紫 · 低温等离子辉光"),
    ("quantum", "#0b0713", "量子紫 Quantum", "深紫近黑 · 品红高光"),
    ("abyss", "#04101c", "深海 Abyss", "深海蓝黑 · 生物荧光青"),
    ("mono-ink", "#0b0b0c", "墨白 Mono Ink", "纯灰阶 · 纸墨般克制"),
    ("cyber", "#04080a", "赛博 Cyber", "黑底霓虹 · 终端绿与电光青"),
    ("steel", "#10151c", "钢蓝 Steel", "冷轧钢 + 青灰 · 工业仪表盘"),
    ("bronze", "#0f0d08", "青铜 Bronze", "铜绿包浆 + 錾刻 · 老仪器金属"),
    ("oled", "#000000", "纯黑 OLED", "OLED 纯黑 · 只留白与灰"),
    ("nord", "#2e3440", "极圈 Nord", "Nord 官方色板 · 极夜蓝灰低饱和"),
    ("catppuccin", "#1e1e2e", "猫咖 Catppuccin", "Catppuccin Mocha · 奶油粉彩"),
    ("tokyo", "#1a1b26", "东京夜 Tokyo", "Tokyo Night · 藏青 + 蓝紫霓虹"),
    ("gruvbox", "#282828", "暖木 Gruvbox", "Gruvbox · 复古暖棕旧木面板"),
    ("everforest", "#2d353b", "森林 Everforest", "Everforest · 暖绿自然哑光"),
    ("mist", "#f4f6fb", "晨雾 Mist", "浅色默认 · 冷雾白 + 天青"),
    ("parchment", "#f7f1e6", "羊皮纸 Parchment", "米黄纸感 + 衬线字 · 读论文不刺眼"),
    ("celadon", "#eef5f2", "青瓷 Celadon", "淡青釉面 · 实验室冷光"),
    ("bloom", "#fdf2f5", "樱粉 Bloom", "樱粉暖底 · 玫红与紫罗兰"),
    ("paper", "#f5f4f1", "素纸 Paper", "无彩浅纸 · 只有墨与灰"),
    ("solarized", "#fdf6e3", "日光 Solarized", "Solarized Light · 米黄阅读色"),
]

PAGES = [("project", "课题"), ("chat", "对话"), ("kb", "知识库"), ("tools", "工具中心"),
         ("experiment", "实验"), ("paper", "论文工坊"), ("memory", "记忆图谱")]

CONTRAST_SELECTORS = [
    ".brand-sub", ".ss-title", ".session-item .s-title", ".hero-sub", ".ct-model",
    ".nav-item", ".qk-card .qk-desc",
    "#stng-nav .stng-nav-item", ".sr-label", ".sr-desc", ".skin-name", ".skin-desc",
    ".kb-item .kb-name", ".kb-item .kb-meta", ".mem-card .mc-text",
    ".proj-chip span", ".proj-empty .pe-t", ".proj-empty .pe-h",
]

# 材质一致性：这些选择器代表"表面件"（卡片/面板/输入/按钮），跨页面必须同一套材质
MATERIAL_SELECTORS = [
    ".card", ".qk-card", ".tool-tile", ".exp-tile", ".paper-panel", ".paper-item",
    ".kb-main", ".kb-item", ".stepbar", ".ps-card", ".set-group", ".mem-card",
    ".graph-main", ".input-box", ".btn-primary", ".chat-top", ".session-item",
    ".stng-prov-card", ".skin-card", ".tb-input", ".ml-select", ".badge", ".chip",
]

CONTRAST_JS = r"""
(selectors) => {
  const parse = (str) => {
    const m = str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(v => parseFloat(v));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const ratio = (a, b) => {
    const L1 = lum(a), L2 = lum(b);
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  };
  const effBg = (el) => {
    let cur = el;
    while (cur) {
      const bg = parse(getComputedStyle(cur).backgroundColor);
      if (bg && bg.a >= 0.86) return bg;
      cur = cur.parentElement;
    }
    const bg = parse(getComputedStyle(document.documentElement).backgroundColor);
    return bg && bg.a >= 0.5 ? bg : parse('rgb(10,14,26)');
  };
  const out = [];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    if (!fg) continue;
    const size = parseFloat(cs.fontSize);
    const bold = parseInt(cs.fontWeight, 10) >= 600;
    const large = size >= 18.66 || (size >= 14 && bold);
    out.push({ sel, ratio: Math.round(ratio(fg, effBg(el)) * 100) / 100, need: large ? 3 : 4.5 });
  }
  return out;
}
"""

MATERIAL_JS = r"""
(selectors) => {
  const root = document.documentElement;
  const cs0 = getComputedStyle(root);
  const px = (v) => parseFloat(String(v).trim()) || 0;
  const ladder = [
    px(cs0.getPropertyValue('--radius-xl')),
    px(cs0.getPropertyValue('--radius-l')),
    px(cs0.getPropertyValue('--radius-m')),
    px(cs0.getPropertyValue('--radius-s')),
  ];
  const blur = px(cs0.getPropertyValue('--ml-glass-blur'));
  const rgbOf = (v) => (String(v).match(/\d+/g) || []).slice(0, 3).map(Number).join(',');
  const accents = ['--ml-sky-rgb', '--ml-indigo-rgb', '--ml-teal-rgb',
                   '--ml-ok-rgb', '--ml-warn-rgb', '--ml-danger-rgb']
                  .map(k => rgbOf(cs0.getPropertyValue(k)));
  const items = [];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const cs = getComputedStyle(el);
    const radius = [cs.borderTopLeftRadius, cs.borderTopRightRadius,
                    cs.borderBottomRightRadius, cs.borderBottomLeftRadius]
                   .map(v => v.includes('%') ? -1 : px(v));
    const bf = cs.backdropFilter || cs.webkitBackdropFilter || 'none';
    const blurPx = (bf.match(/blur\(([\d.]+)px\)/) || [null, null])[1];
    items.push({
      sel, radius, pill: radius.some(r => r === -1),
      blur: blurPx === null ? null : parseFloat(blurPx),
      border: cs.borderTopWidth !== '0px' ? cs.borderTopColor : null,
      bg: cs.backgroundColor,
    });
  }
  return { ladder, blur, accents, items };
}
"""

# ── 2026-11-12 新增：品牌区 / 自有对话框 / 画布底色 三项材质自检 ──────
# 前三项管"表面件材质"，这三项管"品牌件、浮层、canvas 是否也跟皮肤走"——
# 之前 canvas 写死深色底、原生弹窗是 OS 灰板、logo 是一张不透明位图，
# 都属于逃出令牌体系的构件，只查 CSS 表面件查不出来。

BRAND_JS = r"""
() => {
  const mark = document.querySelector('.brand-mark');
  const logo = document.querySelector('.brand-logo');
  const name = document.querySelector('.brand-name');
  const pt = document.querySelector('.page-title .pt-display');
  const cs = (el) => el ? getComputedStyle(el) : null;
  const nm = cs(name), pm = cs(pt);
  return {
    markVisible: !!mark && cs(mark).display !== 'none',
    markW: mark ? Math.round(mark.getBoundingClientRect().width) : 0,
    logoHidden: !logo || cs(logo).display === 'none',
    nameFont: nm ? nm.fontFamily : '',
    nameSpacing: nm ? nm.letterSpacing : '',
    displayFaceLoaded: document.fonts.check('19px "MatLens Display"'),
    ptPadRight: pm ? parseFloat(pm.paddingRight) : null,
    ptMarginRight: pm ? parseFloat(pm.marginRight) : null,
    ptClip: pm ? (pm.webkitBackgroundClip || pm.backgroundClip || '') : '',
    ptStyle: pm ? pm.fontStyle : '',
    ptColor: pm ? pm.color : '',
  };
}
"""

RESOLVE_JS = r"""
(vars) => {
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px';
  document.body.appendChild(el);
  const out = {};
  for (const v of vars) {
    el.style.backgroundColor = '';
    el.style.backgroundColor = 'var(' + v + ')';
    out[v] = getComputedStyle(el).backgroundColor;
  }
  el.remove();
  return out;
}
"""

DIALOG_JS = r"""
async () => {
  const d = await import('/js/dialog.js');
  const p = d.confirmDialog({ title: '自检弹窗', message: '材质自检', danger: true });
  await new Promise(r => setTimeout(r, 260));
  const card = document.querySelector('.ml-dialog');
  const mask = document.querySelector('.ml-dialog-mask');
  if (!card) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return null; }
  const cs = getComputedStyle(card);
  const out = {
    bg: cs.backgroundColor,
    radius: parseFloat(cs.borderTopLeftRadius),
    mask: getComputedStyle(mask).backgroundColor,
    dangerBtn: getComputedStyle(card.querySelector('.mld-btn-danger')).color,
  };
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await p;
  await new Promise(r => setTimeout(r, 320));   // 关闭动画 160ms 后才移除 DOM
  out.cleaned = !document.querySelector('.ml-dialog-mask');
  return out;
}
"""


def backend_theme():
    with urllib.request.urlopen(URL + "api/settings", timeout=10) as r:
        return json.loads(r.read()).get("general", {}).get("theme")


def open_page(pw):
    b = pw.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 1600, "height": 960})
    page = ctx.new_page()
    page.route("**cdn.jsdelivr.net/**", lambda route: route.abort())
    return b, page


def enter_skin(page, skin):
    page.goto(URL, wait_until="commit", timeout=20000)
    page.evaluate("(s) => localStorage.setItem('ml-theme', s)", skin)
    page.reload(wait_until="commit", timeout=20000)


def open_settings(page, problems, tag=""):
    """打开设置弹窗并切到「通用」。返回是否成功（不允许静默失败）。"""
    page.click('.nav-item[data-page="chat"]', force=True)
    page.wait_for_timeout(300)
    for _ in range(3):
        is_open = page.evaluate(
            "() => !!document.querySelector('#page-settings.open')")
        if not is_open:
            # 直接用 DOM 事件调用按钮的 click handler，避免被浮层挡住坐标点击
            page.evaluate(
                "() => { const b = document.getElementById('btn-settings'); "
                "if (b) b.click(); }")
            page.wait_for_timeout(450)
        is_open = page.evaluate("() => !!document.querySelector('#page-settings.open')")
        if is_open:
            page.evaluate(
                "() => { const n = document.querySelector"
                "('#stng-nav .stng-nav-item[data-tab=\"general\"]'); if (n) n.click(); }")
            page.wait_for_timeout(450)
            return True
    problems.append(f"设置弹窗打不开{(' @' + tag) if tag else ''}")
    return False


def fresh_page(pw):
    """一套皮肤一个浏览器：连续跑十几套时 Chromium 偶发崩溃，隔离后只影响一套。"""
    b = pw.chromium.launch(headless=True)
    page = b.new_context(viewport={"width": 1600, "height": 960}).new_page()
    page.set_default_timeout(15000)
    page.route("**cdn.jsdelivr.net/**", lambda route: route.abort())
    return b, page


def registry_size():
    """画廊卡片数应以 themes.js 注册表为准（--only 只筛截图范围，不影响页面内容）。"""
    js = os.path.join(ROOT, "prototype", "js", "themes.js")
    txt = open(js, encoding="utf-8", newline=None).read()
    # 只数主题注册表里的条目（4 空格缩进的 id），避免把界面密度 compact/standard/comfortable 误算成皮肤
    return len(re.findall(r"^\s{4}id:\s*'", txt, flags=re.M))


def shot_skin(page, skin, bg, problems):
    enter_skin(page, skin)
    page.wait_for_timeout(2100)
    info = page.evaluate("""() => {
      const root = document.documentElement, cs = getComputedStyle(root);
      return { skin: root.getAttribute('data-skin'), mode: root.getAttribute('data-mode'),
               bg: cs.getPropertyValue('--ml-bg').trim() };
    }""")
    if info["bg"].lower() != bg:
        problems.append(f"{skin}: --ml-bg={info['bg']} 期望 {bg}")
    if info["skin"] != skin:
        problems.append(f"{skin}: data-skin={info['skin']}")
    page.screenshot(path=os.path.join(OUT, f"{skin}.png"))
    print(f"[shot] {skin:10s} mode={info['mode']:5s} bg={info['bg']}")


def run_shots(pw, problems):
    for skin, bg, _title, _desc in SKINS:
        b, page = fresh_page(pw)
        try:
            shot_skin(page, skin, bg, problems)
        except Exception as e:
            problems.append(f"{skin}: 截图失败 {type(e).__name__}: {str(e)[:100]}")
        finally:
            try:
                b.close()
            except Exception:
                pass

    for skin in ("deep-space", "mist"):
        b, page = fresh_page(pw)
        try:
            enter_skin(page, skin)
            page.wait_for_timeout(1900)
            if not open_settings(page, problems, skin):
                continue
            page.screenshot(path=os.path.join(OUT, f"settings-gallery-{skin}.png"))
            cards = page.evaluate("() => document.querySelectorAll('#skin-grid .skin-card').length")
            want = registry_size()
            if cards != want:
                problems.append(f"皮肤画廊卡片数={cards}，注册表 {want}")
            print(f"[shot] settings-gallery-{skin} (cards={cards})")
        except Exception as e:
            problems.append(f"settings-gallery-{skin}: {type(e).__name__}: {str(e)[:100]}")
        finally:
            try:
                b.close()
            except Exception:
                pass


def audit_skin(page, skin, problems, pages_dir):
    """单套皮肤：逐页面材质一致性 + 设置弹窗 + 文字对比度。"""
    enter_skin(page, skin)
    page.wait_for_timeout(2100)

    # 各页面的表面件材质
    surfaces = {}
    for pid, _label in PAGES:
        page.click(f'.nav-item[data-page="{pid}"]')
        page.wait_for_timeout(2100)
        page.screenshot(path=os.path.join(pages_dir, f"{skin}-{pid}.png"))
        data = page.evaluate(MATERIAL_JS, MATERIAL_SELECTORS)
        surfaces[pid] = data

        # 1) 圆角必须落在阶梯上
        for it in data["items"]:
            if it["pill"]:
                continue
            for r in it["radius"]:
                if abs(r) < 0.6:
                    continue
                if not any(abs(r - t) <= 0.6 for t in data["ladder"]):
                    problems.append(
                        f"{skin}/{pid}: {it['sel']} 圆角 {r}px 不在阶梯 {data['ladder']}")
        # 2) 玻璃模糊只能取 blur / blur+10 / ≤4
        for it in data["items"]:
            if it["blur"] is None:
                continue
            ok = [data["blur"], data["blur"] + 10]
            if any(abs(it["blur"] - v) <= 0.6 for v in ok) or it["blur"] <= 4.1:
                continue
            problems.append(f"{skin}/{pid}: {it['sel']} 模糊 {it['blur']}px 不属材质层")

    # 3) 跨页面描边一致：同一皮肤所有页面卡片描边必须是同一色
    accents = set(surfaces["chat"]["accents"]) if "chat" in surfaces else set()
    borders = {}
    for pid, data in surfaces.items():
        for it in data["items"]:
            if it["border"]:
                borders.setdefault(it["border"], set()).add(f"{pid}:{it['sel']}")
    if len(borders) > 1:
        # 只报"非强调色"的杂色（强调色描边用于选中/悬停态，允许）
        plain = {}
        for color, where in borders.items():
            if color in ("rgba(0, 0, 0, 0)", "transparent", "rgba(0,0,0,0)"):
                continue  # 无描边的胶囊/标签不算一套材质
            rgb = color.replace('rgba(', '').replace('rgb(', '').replace(')', '').split(',')[:3]
            key = ','.join(str(int(x)) for x in rgb)
            if key in accents:
                continue  # 强调色（sky/indigo/teal/ok/warn/danger）描边是状态色
            if max(int(x) for x in rgb) - min(int(x) for x in rgb) > 60:
                continue
            plain[color] = sorted(where)[:4]
        if len(plain) > 1:
            problems.append(f"{skin}: 卡片描边不统一 → {json.dumps(plain, ensure_ascii=False)}")

    # 4) 设置弹窗（三级页面）也要同一套材质
    if not open_settings(page, problems, skin):
        return
    page.screenshot(path=os.path.join(pages_dir, f"{skin}-settings.png"))
    modal = page.evaluate(MATERIAL_JS, [".stng-card", ".stng-prov-card", ".skin-card", ".stng-btn-primary"])
    ladder = modal["ladder"]
    for it in modal["items"]:
        if it["pill"]:
            continue
        for r in it["radius"]:
            if abs(r) < 0.6:
                continue
            if not any(abs(r - t) <= 0.6 for t in ladder):
                problems.append(f"{skin}/settings: {it['sel']} 圆角 {r}px 不在阶梯 {ladder}")
    for it in modal["items"]:
        if it["blur"] is None:
            continue
        ok = [modal["blur"], modal["blur"] + 10]
        if any(abs(it["blur"] - v) <= 0.6 for v in ok) or it["blur"] <= 4.1:
            continue
        problems.append(f"{skin}/settings: {it['sel']} 模糊 {it['blur']}px 不属材质层")

    # 5) 文字对比度
    rows = page.evaluate(CONTRAST_JS, CONTRAST_SELECTORS)
    bad = [r for r in rows if r["ratio"] < r["need"]]
    for r in bad:
        problems.append(f"{skin}: {r['sel']} 对比度 {r['ratio']} < {r['need']}")

    # 6) 品牌区：矢量标（不是不透明位图）+ 字标不再引用残缺字体 + 渐变字裁切补偿
    brand = page.evaluate(BRAND_JS)
    if not brand.get("markVisible") or brand.get("markW", 0) < 26:
        problems.append(f"{skin}: 品牌区没有内联矢量标（mark={brand})")
    if not brand.get("logoHidden"):
        problems.append(f"{skin}: 位图 logo 仍然显示")
    if "MatLens Display" in (brand.get("nameFont") or ""):
        problems.append(f"{skin}: 字标仍在用残缺的 MatLens Display 字体")
    if not brand.get("nameSpacing", "").startswith("-"):
        problems.append(f"{skin}: 字标字距 {brand.get('nameSpacing')} 不是负值（'matlens' 会读成 mat｜lens）")
    if brand.get("displayFaceLoaded"):
        problems.append(f"{skin}: MatLens Display 仍被加载使用（该字体只有 14 个字形）")
    # 2026-11-20 美术精修后，页面标题改为「正体纯色 + 34px 渐变短下线」，
    # 只有仍是 background-clip:text 的渐变字才需要 padding/负 margin 补偿；
    # 反过来，非渐变字绝不允许透明（那会把标题写没）。
    if (brand.get("ptClip") or "") == "text":
        pr, mr = brand.get("ptPadRight"), brand.get("ptMarginRight")
        if pr is None or not (0 < pr <= 8) or mr is None or not (-8 <= mr < 0):
            problems.append(f"{skin}: 页面标题渐变字没有 padding/负 margin 裁切补偿（pad={pr} margin={mr}）")
        if brand.get("ptStyle") not in ("italic", "oblique"):
            problems.append(f"{skin}: 渐变标题字号体不是斜体（ptStyle={brand.get('ptStyle')}）")
    else:
        if (brand.get("ptColor") or "").replace(" ", "").startswith("rgba(0,0,0,0"):
            problems.append(f"{skin}: 页面标题为透明色但未启用渐变裁切（字会消失）")

    # 7) 自有对话框：卡片/遮罩/危险键必须是皮肤令牌解析值
    dlg = page.evaluate(DIALOG_JS)
    if not dlg:
        problems.append(f"{skin}: 自检弹窗没弹出来")
    else:
        toks = page.evaluate(RESOLVE_JS, ["--ml-card-solid", "--ml-scrim", "--ml-danger"])
        if dlg["bg"] != toks["--ml-card-solid"]:
            problems.append(f"{skin}: 弹窗底色 {dlg['bg']} ≠ --ml-card-solid {toks['--ml-card-solid']}")
        if dlg["radius"] != ladder[0] and abs(dlg["radius"] - ladder[0]) > 0.6:
            problems.append(f"{skin}: 弹窗圆角 {dlg['radius']}px 不在阶梯 {ladder}")
        if dlg["dangerBtn"] != toks["--ml-danger"]:
            problems.append(f"{skin}: 危险键颜色 {dlg['dangerBtn']} ≠ --ml-danger {toks['--ml-danger']}")
        if not dlg["cleaned"]:
            problems.append(f"{skin}: 弹窗关闭后 DOM 没清理")

    # 8) 记忆图谱 canvas 底色必须跟着皮肤走（原先写死深色，浅色皮肤下是一块黑板）
    #    先关掉第 4 步打开的设置弹窗，否则全屏遮罩会挡住侧栏导航的点击
    page.evaluate("() => { const b = document.getElementById('stng-close'); if (b) b.click(); }")
    page.wait_for_timeout(400)
    page.click('.nav-item[data-page="memory"]')
    page.wait_for_timeout(1200)
    page.evaluate("() => { const t = document.querySelector('.mem-tab[data-memview=\"graph\"]'); if (t) t.click(); }")
    page.wait_for_timeout(1600)
    try:
        from PIL import Image, ImageStat
        shot = page.locator("#vis-graph-canvas").screenshot()
        tmp = os.path.join(pages_dir, f"{skin}-canvas.png")
        open(tmp, "wb").write(shot)
        mean = ImageStat.Stat(Image.open(tmp).convert("RGB")).mean
        canvas_luma = sum(mean) / 3.0
        bg_hex = page.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--ml-bg').trim()")
        h = bg_hex.lstrip("#")
        bg_luma = (int(h[0:2], 16) + int(h[2:4], 16) + int(h[4:6], 16)) / 3.0 if len(h) == 6 else None
        if bg_luma is None:
            problems.append(f"{skin}: --ml-bg={bg_hex} 解析失败，无法校验画布底色")
        elif abs(canvas_luma - bg_luma) > 60:
            problems.append(f"{skin}: 图谱画布亮度 {canvas_luma:.0f} 与皮肤底色 {bg_luma:.0f} 差 >60（画布没跟皮肤）")
        print(f"        canvas luma {canvas_luma:.0f} vs bg {bg_luma:.0f} ({bg_hex})")
    except Exception as e:
        problems.append(f"{skin}: 图谱画布取色失败 {type(e).__name__}: {str(e)[:80]}")

    # 9) 命令面板（⌘K 浮层）也是"浮层类表面"，必须同一套材质 + 文字够读
    page.keyboard.press("Control+KeyK")
    page.wait_for_timeout(1500)
    if not page.evaluate("() => !!document.querySelector('.ml-pal-mask.show')"):
        problems.append(f"{skin}: ⌘K 命令面板没弹出（浮层缺失）")
    else:
        page.screenshot(path=os.path.join(pages_dir, f"{skin}-palette.png"))
        pal = page.evaluate(MATERIAL_JS, [".ml-pal", ".ml-pal-row", ".ml-pal-foot"])
        for it in pal["items"]:
            if it["pill"]:
                continue
            for r in it["radius"]:
                if abs(r) < 0.6:
                    continue
                if not any(abs(r - t) <= 0.6 for t in pal["ladder"]):
                    problems.append(f"{skin}/palette: {it['sel']} 圆角 {r}px 不在阶梯 {pal['ladder']}")
        prows = page.evaluate(CONTRAST_JS, [".mp-rk", ".mp-sub", ".ml-pal-group span", ".ml-pal-tip"])
        pbad = [r for r in prows if r["ratio"] < r["need"]]
        for r in pbad:
            problems.append(f"{skin}/palette: {r['sel']} 对比度 {r['ratio']} < {r['need']}")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

    print(f"[audit] {skin:10s} 阶梯 {ladder} blur {modal['blur']}px "
          f"表面件 {sum(len(v['items']) for v in surfaces.values())} 个，低对比 {len(bad)}")
    page.evaluate("() => { const b = document.getElementById('stng-close'); if (b) b.click(); }")
    page.wait_for_timeout(300)


def run_audit(pw, problems):
    """每套皮肤开一个新浏览器独立采集：驱动崩溃只影响一套，不会丢掉整轮。"""
    pages_dir = os.path.join(OUT, "pages")
    os.makedirs(pages_dir, exist_ok=True)
    for skin, _bg, _t, _d in SKINS:
        b, page = fresh_page(pw)
        try:
            audit_skin(page, skin, problems, pages_dir)
        except Exception as e:  # 采集失败必须记账，不能静默当作通过
            problems.append(f"{skin}: 采集中断 {type(e).__name__}: {str(e)[:120]}")
        finally:
            try:
                b.close()
            except Exception:
                pass


def run_lint(problems):
    """静态检查：皮肤块之外的 CSS / JS 不许再出现写死颜色（除物理高光），
    不许再用原生弹窗，不许让内联演示层复活。"""
    html = os.path.join(ROOT, "prototype", "index.html")
    s = open(html, encoding="utf-8", newline=None).read()
    spans = [(m.start(), s.index('\n}', m.start()) + 2)
             for m in re.finditer(r':root(?:\[data-(?:skin|mode)="[\w-]+"\])?\{', s)]
    kept, last = [], 0
    for a, b in spans:
        kept.append(s[last:a])
        kept.append(" " * (b - a))
        last = b
    kept.append(s[last:])
    body = "".join(kept)

    ALLOW_RGB = ("rgba(255,255,255,.30)", "rgba(255,255,255,.10)")  # 镜面反光
    hexes = re.findall(r'#[0-9a-fA-F]{3,8}\b', body)
    rgbs = [m.group() for m in re.finditer(r'rgba?\((?!var\()\s*\d[^)]*\)', body)
            if m.group().replace(' ', '') not in tuple(a.replace(' ', '') for a in ALLOW_RGB)]
    outlier = [h for h in hexes if h.lower() not in ('#fff', '#ffffff')]
    if outlier:
        problems.append(f"lint: 皮肤块外写死 hex {sorted(set(outlier))[:8]}")
    if rgbs:
        problems.append(f"lint: 皮肤块外 rgb 字面量 {sorted(set(rgbs))[:6]}")

    # 静态补充：JS 里的三类"逃出令牌体系"痕迹（2026-11-12 新增）
    js_dir = os.path.join(ROOT, "prototype", "js")
    native, canvas_lit = [], []
    for name in sorted(os.listdir(js_dir)):
        if not name.endswith(".js"):
            continue
        txt = open(os.path.join(js_dir, name), encoding="utf-8").read()
        # 先把块注释抹成等长空格（保留行号），避免把注释里提到的 alert(1) 当成调用
        txt = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group()), txt, flags=re.S)
        for i, line in enumerate(txt.splitlines(), 1):
            code = line.split("//")[0]
            # ① 原生 confirm/alert/prompt（dialog.js 自己定义同名的三个导出函数，豁免）
            if name != "dialog.js" and re.search(
                    r"(?<![\w.])(?:window\.)?(confirm|alert|prompt)\s*\(", code) \
                    and "Dialog(" not in code:
                native.append(f"{name}:{i}")
            # ② canvas 画笔/文字直接吃色值字面量：canvas 读不到 CSS 变量，写死即脱钩
            if re.search(r"(fillStyle|strokeStyle|shadowColor)\s*=\s*['\"]#", code) \
                    or re.search(r"addColorStop\([^,]+,\s*['\"]#", code):
                canvas_lit.append(f"{name}:{i}")
            elif re.search(r"rgba?\(\s*\d", code) and "var(--" not in code:
                canvas_lit.append(f"{name}:{i}")
    if native:
        problems.append(f"lint: 仍有原生弹窗调用 {native[:8]}")
    if canvas_lit:
        problems.append(f"lint: JS 里写死色值 {canvas_lit[:8]}")

    # ③ 内联演示层不许复活：假数据函数 + 硬编码演示文案
    demo = [m for m in ("simulateConversation", "function renderSessions", "// 演示数据")
            if m in s]
    if demo:
        problems.append(f"lint: index.html 里仍有内联演示层痕迹 {demo}")
    scripts = len(re.findall(r"<script\b", s))
    if scripts > 3:
        problems.append(f"lint: index.html script 标签 {scripts} 个（应只有 3 个模块脚本）")

    print(f"[lint] hex {len(hexes)}（{len(outlier)} 个非纯白）| rgb 字面量 {len(rgbs)} "
          f"| 原生弹窗 {len(native)} | canvas 写死色 {len(canvas_lit)} | script {scripts} | 演示层痕迹 {len(demo)}")


def run_flow(page, problems):
    original = backend_theme()
    print("[flow] 起始后端 theme =", original)
    page.goto(URL, wait_until="commit", timeout=20000)
    page.evaluate("() => localStorage.removeItem('ml-theme')")
    page.reload(wait_until="commit", timeout=20000)
    page.wait_for_timeout(2100)
    applied = page.evaluate("() => document.documentElement.getAttribute('data-skin')")
    print("[flow] 无本地偏好时取后端 →", applied)
    # 新浏览器（本机没存过偏好）必须用后端 general.theme 种子，否则换设备/清缓存就退回默认皮肤
    if original and original != "system" and applied != original:
        problems.append(f"flow: 新浏览器应用皮肤 {applied} ≠ 后端 {original}（后端种子没生效）")

    if not open_settings(page, problems, "flow"):
        return
    page.evaluate("() => { const c = document.querySelector('#skin-grid [data-skin=\"oled\"]'); if (c) c.click(); }")
    page.wait_for_timeout(700)
    state = page.evaluate("""() => ({
      skin: document.documentElement.getAttribute('data-skin'),
      ls: localStorage.getItem('ml-theme'),
      active: document.querySelectorAll('#skin-grid .skin-card.active').length })""")
    print("[flow] 点「纯黑」→", state)
    if state["skin"] != "oled" or state["ls"] != "oled" or state["active"] != 1:
        problems.append(f"点选皮肤未生效: {state}")
    if backend_theme() != "oled":
        problems.append("点选皮肤未写回后端 general.theme")

    page.reload(wait_until="commit", timeout=20000)
    page.wait_for_timeout(2100)
    if page.evaluate("() => document.documentElement.getAttribute('data-skin')") != "oled":
        problems.append("刷新后皮肤丢失（本机偏好未生效）")
    print("[flow] 刷新后仍是 oled ✓")

    if not open_settings(page, problems, "flow2"):
        return
    page.evaluate("() => { const f = document.getElementById('skin-follow'); if (f) f.click(); }")
    page.wait_for_timeout(700)
    follow = page.evaluate("""() => ({
      skin: document.documentElement.getAttribute('data-skin'),
      mode: document.documentElement.getAttribute('data-mode'),
      ls: localStorage.getItem('ml-theme'),
      on: document.getElementById('skin-follow').classList.contains('on') })""")
    print("[flow] 打开「跟随系统」→", follow)
    if follow["ls"] != "system" or not follow["on"]:
        problems.append(f"跟随系统未生效: {follow}")
    if backend_theme() != "system":
        problems.append("跟随系统未写回后端")

    req = urllib.request.Request(
        URL + "api/settings",
        data=json.dumps({"general": {"theme": original}}).encode(),
        headers={"Content-Type": "application/json"}, method="PUT")
    urllib.request.urlopen(req, timeout=10).read()
    print("[flow] 后端 theme 已还原为", backend_theme())


def run_sheet(problems):
    from PIL import Image, ImageDraw, ImageFont
    cols, tw, th, gap, pad, label_h = 4, 470, 282, 14, 20, 46
    rows = (len(SKINS) + cols - 1) // cols
    w = pad * 2 + cols * tw + (cols - 1) * gap
    h = pad * 2 + rows * (th + label_h) + (rows - 1) * gap
    sheet = Image.new("RGB", (w, h), "#0b0f18")
    d = ImageDraw.Draw(sheet)
    fp = r"C:\Windows\Fonts\msyh.ttc"
    f1, f2 = ImageFont.truetype(fp, 17), ImageFont.truetype(fp, 12)
    for i, (sid, _bg, title, desc) in enumerate(SKINS):
        r, c = divmod(i, cols)
        x = pad + c * (tw + gap)
        y = pad + r * (th + label_h + gap)
        im = Image.open(os.path.join(OUT, f"{sid}.png")).convert("RGB").resize((tw, th), Image.LANCZOS)
        sheet.paste(im, (x, y))
        d.rectangle([x, y, x + tw - 1, y + th - 1], outline="#2b3444")
        d.text((x, y + th + 6), title, font=f1, fill="#e6edf7")
        d.text((x, y + th + 28), desc, font=f2, fill="#8fa0b8")
    path = os.path.join(OUT, "contact-sheet.png")
    sheet.save(path, quality=92)
    print("[sheet]", path, sheet.size)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--audit", action="store_true", help="只跑对比度 + 材质一致性")
    ap.add_argument("--shots", action="store_true", help="只跑逐套截图")
    ap.add_argument("--flow", action="store_true", help="只跑换肤链路")
    ap.add_argument("--sheet", action="store_true", help="只重拼对照总图")
    ap.add_argument("--lint", action="store_true", help="只跑静态颜色 lint（不启浏览器）")
    ap.add_argument("--only", default="", help="只跑这些皮肤，逗号分隔（分批跑避免驱动崩溃）")
    a = ap.parse_args()
    if a.only:
        keep = [x.strip() for x in a.only.split(",") if x.strip()]
        SKINS[:] = [s for s in SKINS if s[0] in keep]
        if not SKINS:
            sys.exit("[FAIL] --only 没有匹配到任何皮肤")
    os.makedirs(OUT, exist_ok=True)
    problems, errors = [], []
    # 不带任何开关 = 全套；带开关则只跑对应项
    full = not (a.audit or a.flow or a.sheet or a.lint or a.shots)

    if a.lint:
        run_lint(problems)
        print("\n=== 结论 ===")
        print("\n".join(problems) if problems else "全部通过")
        sys.exit(1 if problems else 0)

    if full:
        run_lint(problems)

    if a.sheet:
        run_sheet(problems)
    else:
        with sync_playwright() as pw:
            if full or a.shots or not (a.audit or a.flow):
                run_shots(pw, problems)
            if full or a.audit:
                run_audit(pw, problems)
            if full or a.flow:
                b2, page2 = open_page(pw)
                page2.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
                try:
                    run_flow(page2, problems)
                finally:
                    b2.close()

        real_errors = [e for e in errors if "ERR_FAILED" not in e and "jsdelivr" not in e]
        if real_errors:
            problems.extend("控制台错误: " + e for e in real_errors[:5])
        if full or a.audit:
            run_sheet(problems)

    print("\n=== 结论 ===")
    if problems:
        print("\n".join(problems[:40]))
        print(f"…共 {len(problems)} 条" if len(problems) > 40 else "")
        sys.exit(1)
    print("全部通过")


if __name__ == "__main__":
    main()
