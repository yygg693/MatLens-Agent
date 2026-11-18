/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · themes.js（主题皮肤注册表 + 应用逻辑）
 *
 * 设计约定（2026-11-12）：
 *  - 配色事实来源在 index.html 的 <style> 里（`:root[data-skin="..."]`），
 *    这样首屏内联脚本只要切属性即可上色，不会闪白；本模块只做「注册表 +
 *    偏好解析 + 属性切换」，不往 :root 写内联样式（避免与 CSS 皮肤块打架）。
 *  - 持久化键仍是 localStorage('ml-theme') 与后端 general.theme，值为皮肤 id；
 *    历史值 dark/light 通过 SKIN_ALIASES 映射到深空/晨雾，旧数据不会丢。
 *  - 模式（深/浅）由皮肤自身决定，写在 <html data-mode="dark|light">，
 *    浅色模式的组件级覆盖块由 index.html 的 [data-mode="light"] 规则负责。
 * ═══════════════════════════════════════════════════════════════ */

export const STORAGE_KEY = 'ml-theme';

/** 历史偏好值 → 皮肤 id（旧版本只存 dark/light/system）。 */
export const SKIN_ALIASES = {
  dark: 'deep-space',
  light: 'mist',
};

/** 跟随系统时用的默认皮肤对。 */
export const SYSTEM_SKIN = { dark: 'deep-space', light: 'mist' };

/** 皮肤注册表：顺序即设置页画廊的展示顺序（深色在前、浅色在后）。 */
export const SKINS = [
  {
    id: 'deep-space', label: '深空', mode: 'dark',
    desc: '深空玻璃 · 天青与靛蓝（默认）',
    swatch: ['#0a0e1a', '#38bdf8', '#6366f1'],
  },
  {
    id: 'graphene', label: '石墨烯', mode: 'dark',
    desc: '石墨黑 + 钢银 · 冷冽六角晶格',
    swatch: ['#0a0c10', '#9fc7dd', '#64748b'],
  },
  {
    id: 'crucible', label: '熔炉', mode: 'dark',
    desc: '高温实验 · 琥珀与炉火橙',
    swatch: ['#140a06', '#ffb35c', '#c2410c'],
  },
  {
    id: 'aurora', label: '极光', mode: 'dark',
    desc: '极夜绿紫 · 低温等离子辉光',
    swatch: ['#05100e', '#34d399', '#a78bfa'],
  },
  {
    id: 'quantum', label: '量子紫', mode: 'dark',
    desc: '深紫近黑 · 品红高光',
    swatch: ['#0b0713', '#a855f7', '#f472b6'],
  },
  {
    id: 'abyss', label: '深海', mode: 'dark',
    desc: '深海蓝黑 · 生物荧光青',
    swatch: ['#04101c', '#22d3ee', '#1d4ed8'],
  },
  {
    id: 'mono-ink', label: '墨白', mode: 'dark',
    desc: '纯灰阶 · 纸墨般克制',
    swatch: ['#0b0b0c', '#e6e6e6', '#8a8a8a'],
  },
  {
    id: 'cyber', label: '赛博', mode: 'dark',
    desc: '黑底霓虹 · 终端绿与电光青',
    swatch: ['#04080a', '#00ffa3', '#00d9ff'],
  },
  {
    id: 'steel', label: '钢蓝', mode: 'dark',
    desc: '冷轧钢 + 青灰 · 工业仪表盘',
    swatch: ['#10151c', '#8fb6d8', '#5a7c99'],
  },
  {
    id: 'bronze', label: '青铜', mode: 'dark',
    desc: '铜绿包浆 + 錾刻 · 老仪器金属',
    swatch: ['#0f0d08', '#d8b26a', '#79b4a0'],
  },
  {
    id: 'oled', label: '纯黑', mode: 'dark',
    desc: 'OLED 纯黑 · 只留白与灰，夜间省电',
    swatch: ['#000000', '#fafafa', '#6b6b6b'],
  },
  {
    id: 'nord', label: '极圈', mode: 'dark',
    desc: 'Nord 官方色板 · 极夜蓝灰，低饱和',
    swatch: ['#2e3440', '#88c0d0', '#81a1c1'],
  },
  {
    id: 'catppuccin', label: '猫咖', mode: 'dark',
    desc: 'Catppuccin Mocha · 奶油粉彩，柔圆角',
    swatch: ['#1e1e2e', '#cba6f7', '#89b4fa'],
  },
  {
    id: 'tokyo', label: '东京夜', mode: 'dark',
    desc: 'Tokyo Night · 藏青夜色 + 蓝紫霓虹',
    swatch: ['#1a1b26', '#7aa2f7', '#bb9af7'],
  },
  {
    id: 'gruvbox', label: '暖木', mode: 'dark',
    desc: 'Gruvbox · 复古暖棕，旧木仪器面板',
    swatch: ['#282828', '#fabd2f', '#fe8019'],
  },
  {
    id: 'everforest', label: '森林', mode: 'dark',
    desc: 'Everforest · 暖绿自然，哑光低刺激',
    swatch: ['#2d353b', '#a7c080', '#7fbbb3'],
  },
  {
    id: 'mist', label: '晨雾', mode: 'light',
    desc: '浅色默认 · 冷雾白 + 天青',
    swatch: ['#f4f6fb', '#0ea5e9', '#6366f1'],
  },
  {
    id: 'parchment', label: '羊皮纸', mode: 'light',
    desc: '米黄纸感 + 衬线字 · 读论文不刺眼',
    swatch: ['#f7f1e6', '#a16207', '#92400e'],
  },
  {
    id: 'celadon', label: '青瓷', mode: 'light',
    desc: '淡青釉面 · 实验室冷光',
    swatch: ['#eef5f2', '#0f766e', '#0369a1'],
  },
  {
    id: 'bloom', label: '樱粉', mode: 'light',
    desc: '樱粉底色 · 玫红与紫罗兰',
    swatch: ['#fdf2f5', '#be185d', '#7c3aed'],
  },
  {
    id: 'paper', label: '素纸', mode: 'light',
    desc: '无彩浅纸 · 只有墨与灰',
    swatch: ['#f5f4f1', '#1c1917', '#78716c'],
  },
  {
    id: 'solarized', label: '日光', mode: 'light',
    desc: 'Solarized Light · 精确对比的米黄阅读色',
    swatch: ['#fdf6e3', '#268bd2', '#2aa198'],
  },
];

const LIGHT_SKIN_IDS = SKINS.filter((s) => s.mode === 'light').map((s) => s.id);

export function isLightSkin(id) {
  return LIGHT_SKIN_IDS.indexOf(id) !== -1;
}

export function getSkin(id) {
  return SKINS.filter((s) => s.id === id)[0] || null;
}

/** 读取当前媒体查询下的系统深浅（无 matchMedia 时按深色处理）。 */
export function systemPrefersLight() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
  } catch (e) {
    return false;
  }
}

/**
 * 归一化任意来源的偏好值（localStorage / 后端 / URL）→ 合法偏好
 * ('system' 或某个皮肤 id)。未知值回落到默认深色皮肤。
 */
export function normalizePreference(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (!v) return SYSTEM_SKIN.dark;
  if (v === 'system') return 'system';
  const alias = SKIN_ALIASES[v];
  const id = alias || v;
  return getSkin(id) ? id : SYSTEM_SKIN.dark;
}

/** 偏好 → 实际要上色的皮肤 id（'system' 时按系统深浅取默认皮肤）。 */
export function resolveSkinId(preference) {
  const pref = normalizePreference(preference);
  if (pref === 'system') {
    return systemPrefersLight() ? SYSTEM_SKIN.light : SYSTEM_SKIN.dark;
  }
  return pref;
}

/**
 * 读取本机保存的偏好。**没存过时返回空串**，不要回落成默认皮肤——
 * 调用方要区分"用户明确选了深空"和"这台机器还没有偏好"：
 * 前者不能覆盖，后者应该去取后端 general.theme 作为种子。
 * 需要可用皮肤 id 时再走 resolveSkinId()。
 */
export function readPreference() {
  let raw = '';
  try {
    raw = localStorage.getItem(STORAGE_KEY) || '';
  } catch (e) {
    raw = '';
  }
  const v = String(raw).trim();
  if (!v) return '';
  return normalizePreference(v);
}

/**
 * 把偏好落到 <html>（data-skin / data-mode / data-theme 兼容属性）。
 * persist=true 时写 localStorage；后端写回由 settings.js 负责（它有 jput）。
 * 返回 { preference, skinId, mode }。
 */
export function applyThemePreference(preference, options) {
  const opts = options || {};
  const pref = normalizePreference(preference);
  const skinId = resolveSkinId(pref);
  const mode = isLightSkin(skinId) ? 'light' : 'dark';

  const root = document.documentElement;
  root.setAttribute('data-skin', skinId);
  root.setAttribute('data-mode', mode);
  // 兼容属性：早期版本与第三方截图脚本沿用 data-theme=light/dark
  root.setAttribute('data-theme', mode);

  if (opts.persist !== false) {
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch (e) {
      /* 隐私模式/配额满：忽略，内存态仍然生效 */
    }
  }
  // 画布类组件（记忆图谱）缓存了 CSS 颜色，换肤后需要重新取一次
  try {
    window.dispatchEvent(new CustomEvent('ml:skinchange', {
      detail: { skin: skinId, mode: mode, preference: pref },
    }));
  } catch (e) {
    /* 老环境不支持 CustomEvent 构造器时静默降级 */
  }
  return { preference: pref, skinId: skinId, mode: mode };
}

/** 系统深浅变化时回调（只在偏好为 'system' 时由调用方决定是否重上色）。 */
export function onSystemSchemeChange(handler) {
  if (!window.matchMedia) return function () {};
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const fn = function () {
    handler(systemPrefersLight());
  };
  if (mq.addEventListener) {
    mq.addEventListener('change', fn);
    return function () { mq.removeEventListener('change', fn); };
  }
  // 老 Safari
  mq.addListener(fn);
  return function () { mq.removeListener(fn); };
}

/* ── 界面密度（2026-11-13 P1-B3-⑧）──────────────────────
 * 三档只改"看得见的那几处"：主列表行高、卡片内边距、正文字号。
 * 不做 px→rem 全站重排 —— 16 套皮肤的比例是按现在的字号调的，
 * 整体缩放会把 3px 圆角的赛博和 18px 圆角的樱粉一起弄坏。
 * 落点是 <html data-density="compact|standard|comfortable">，
 * 具体覆盖规则在 index.html 的 `:root[data-density=...]` 块里。 */
export const DENSITY_KEY = 'ml-density';
export const DENSITIES = [
  { id: 'compact', label: '紧凑', desc: '列表一屏多看几行' },
  { id: 'standard', label: '标准', desc: '默认比例' },
  { id: 'comfortable', label: '舒适', desc: '行距与留白更大' },
];
const DENSITY_IDS = DENSITIES.map((d) => d.id);

export function normalizeDensity(raw) {
  const v = String(raw == null ? '' : raw).trim();
  return DENSITY_IDS.indexOf(v) !== -1 ? v : 'standard';
}

export function readDensity() {
  try {
    return normalizeDensity(localStorage.getItem(DENSITY_KEY) || '');
  } catch (e) {
    return 'standard';
  }
}

export function applyDensity(id, options) {
  const opts = options || {};
  const d = normalizeDensity(id);
  document.documentElement.setAttribute('data-density', d);
  if (opts.persist !== false) {
    try {
      localStorage.setItem(DENSITY_KEY, d);
    } catch (e) {
      /* 配额满/隐私模式：只在本次会话生效 */
    }
  }
  return d;
}
