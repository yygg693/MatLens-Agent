/* 统一线性图标库（2026-11-20）
 * 目的：UI 壳层不再出现 emoji。emoji 是彩色字形，不随 22 套皮肤变色，
 * 与侧栏/页头的 24×24 stroke 图标不是同一套材质，也是"像 AI 生成"最重的来源。
 * 规则：所有图标走同一个 viewBox、同一 stroke 宽度、同一圆角趋势；
 *       颜色交给 currentColor，尺寸由所在容器的 CSS 决定（.ml-ic 默认 1em）。
 * 关闭键 ✕、收藏星 ☆/★、窄屏汉堡 ☰ 也已全部换成 stroke 图形：字符字形随
 * 字体与字号漂移，和侧栏细线图标不是一套材质，看着就是"拼凑"出来的界面。
 * 只有 → ↑ ↓ · × 这类出现在文案/数字之间的排版指向符仍用字符。 */

const G = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3.2 9h17.6M3.2 15h17.6"/><ellipse cx="12" cy="12" rx="4.5" ry="9"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3"/><path d="M12 16h5"/>',
  code: '<path d="M8 6L2 12l6 6"/><path d="M16 6l6 6-6 6"/>',
  calculator: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1L10 5"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20l2-2"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2.5-1.5H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3z"/><circle cx="7.5" cy="10" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="15.5" cy="8.5" r="1"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  checkSquare: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-.6 5.4A3 3 0 0 0 7 17a3 3 0 0 0 2 3.6V6a2 2 0 0 0 0-2z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 .6 5.4A3 3 0 0 1 17 17a3 3 0 0 1-2 3.6V6a2 2 0 0 1 0-2z"/><path d="M9 10h2M15 12h-2M9 15h2"/>',
  users: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M15 20a5 5 0 0 1 6-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.2A2.5 2.5 0 1 1 13 11.6c-.8.4-1 .9-1 1.6"/><path d="M12 17h.01"/>',
  scale: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-3 6h6z"/><path d="M19 7l3 6h-6z"/><path d="M8 21h8"/>',
  microscope: '<path d="M6 18h12"/><path d="M6 21h13"/><path d="M9 18a6 6 0 0 0 9-5"/><path d="M11 4l5 5-3 3-5-5z"/><path d="M9 8l-2 2"/>',
  chart: '<path d="M4 20v-6M10 20V8M16 20v-9"/><path d="M3 20h18"/>',
  rainbow: '<path d="M4 17a8 8 0 0 1 16 0"/><path d="M7.5 17a4.5 4.5 0 0 1 9 0"/><path d="M11 17a1 1 0 0 1 2 0"/>',
  fire: '<path d="M12 21c4 0 6-2.6 6-6 0-4-4-6-4-11-3 2-3 5-3 6-1.5-1-2-2-2-3-2 2-3 4-3 7 0 3.4 2 7 6 7z"/>',
  flask: '<path d="M9 3h6"/><path d="M10 3v6L4.6 19a1.6 1.6 0 0 0 1.4 2.3h12A1.6 1.6 0 0 0 19.4 19L14 9V3"/><path d="M7.4 15h9.2"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9z"/><path d="M8 11h8M8 15h5"/>',
  trend: '<path d="M3 18l6-7 4 4 7-9"/><path d="M15 6h5v5"/>',
  shield: '<path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  note: '<path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5"/><path d="M8 13h8M8 17h5"/>',
  notebook: '<rect x="4" y="3" width="15" height="18" rx="2"/><path d="M8 3v18"/><path d="M11 8h5M11 12h5"/>',
  ruler: '<rect x="3" y="8" width="18" height="8" rx="1"/><path d="M7 8v4M11 8v3M15 8v4M19 8v3"/>',
  trash: '<path d="M4 7h16"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/>',
  upload: '<path d="M12 21V9"/><path d="M7 14l5-5 5 5"/><path d="M4 3h16"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7"/><path d="M8 14h8v7H8z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-8 8H6l-3 2 1-5A8 8 0 0 1 13 4a8 8 0 0 1 8 8z"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18 16l.9 2.1L21 19l-2.1.9L18 21l-.9-2.1L15 19l2.1-.9z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/><rect x="10" y="10" width="4" height="4" rx="1"/>',
  atom: '<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-60 12 12)"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  alert: '<path d="M12 3l9 16H3z"/><path d="M12 9v5"/><path d="M12 17h.01"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  bolt: '<path d="M13 2L5 14h5l-1 8 8-12h-5z"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.4v3.6c0 2 3 3 6 3s6-1 6-3v-3.6"/>',
  paperclip: '<path d="M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.6"/>',
  wand: '<path d="M4 20l10-10"/><path d="M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>',
  pill: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-30 12 12)"/><path d="M9.2 7.2l5.6 9.6"/>',
  db: '<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5v13c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8v-13"/><path d="M4 12c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8"/>',
  filter: '<path d="M3 5h18l-7 8v7l-4-2v-5z"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  arrowRight: '<path d="M4 12h15"/><path d="M14 6l6 6-6 6"/>',
  arrowLeft: '<path d="M20 12H5"/><path d="M10 6L4 12l6 6"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M12 11v5"/>',
  minus: '<path d="M5 12h14"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  music: '<circle cx="7" cy="17" r="3"/><circle cx="18" cy="15" r="2.5"/><path d="M10 17V5l11-2v12"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  send: '<path d="M3 12l18-8-6 18-4-7z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  wifi: '<path d="M3 9a15 15 0 0 1 18 0"/><path d="M6.5 13a10 10 0 0 1 11 0"/><path d="M10 16.5a4 4 0 0 1 4 0"/><path d="M12 20h.01"/>',
  /* 收藏：原来是 ☆ / ★ 两个字体符号，字形随字体/皮肤变、基线还会偏；
     这里用同一套 stroke 星形，选中态只换 fill，尺寸完全一致。 */
  star: '<path d="M12 3.7l2.6 5.3 5.8.85-4.2 4.05 1 5.75-5.2-2.75-5.2 2.75 1-5.75-4.2-4.05 5.8-.85z"/>',
  starFill: '<path d="M12 3.7l2.6 5.3 5.8.85-4.2 4.05 1 5.75-5.2-2.75-5.2 2.75 1-5.75-4.2-4.05 5.8-.85z" fill="currentColor" stroke="none"/>',
};

/** 生成一个图标片段。cls 追加到 .ml-ic 之后（如 "ic-lg"）。 */
export function ic(name, cls = '') {
  const body = G[name] || G.spark;
  return `<svg class="ml-ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** 工具名 → 图标语义。替代原来那张 40 项 emoji 表。 */
const TOOL_MAP = {
  web_search: 'search', web_search_merged: 'search', browser_exec: 'globe', browser_navigate: 'globe',
  read_file: 'file', write_file: 'pen', patch: 'wrench', terminal: 'terminal', execute_code: 'code',
  web_fetch: 'link', web_extract: 'link', kb_search: 'book', pdf_extract: 'file', image_gen: 'palette',
  todo: 'checkSquare', memory: 'brain', delegate_task: 'users', cronjob: 'clock', clarify: 'help',
  molar_mass: 'scale', xrd_dspacing: 'microscope', xrd_preprocess: 'chart', tauc_bandgap: 'rainbow',
  thermo_gibbs: 'fire', solution_prep: 'flask', experiment_protocol: 'clipboard', experiment_plot: 'trend',
  chemical_safety: 'shield', energy_convert: 'refresh', lever_rule: 'scale', citation_format: 'note',
  lab_notebook_template: 'notebook', data_normalize: 'ruler', matlens_kb: 'book', rag_search: 'search',
  mem0_search: 'brain', mem0_add: 'brain', mem0_update: 'pen', mem0_delete: 'trash',
};

/* 工具目录共 128 项，逐条手写映射跟不上插件增长。下面是两级兜底：
 *   ① 前缀规则 —— 同一族工具的图标天然一致（kanban_* / browser_* / spotify_* …）；
 *   ② 分类兜底 —— 后端下发的 cat（材料计算 / 数据处理 / 看板协作 …）。
 * 命中不了才退回汉字首字方块。之前 100+ 张卡全是单字方块，远看像占位符。 */
const PREFIX = [
  [/^a2a_/, 'users'],
  [/^spotify_/, 'music'],
  [/^(discord|yb_)|\breact_to_message/, 'chat'],
  [/^feishu_/, 'file'],
  [/^(video_|xai_video|bfl_flux3)/, 'play'],
  [/^x_/, 'search'],
  [/^project_/, 'folder'],
  [/^tool_(search|describe|call)/, 'wrench'],
  [/^(open_preview|read_preview|browser_vision|vision_)/, 'eye'],
  [/^(read_terminal|close_terminal|focus_pane|read_window_below)/, 'terminal'],
  [/^kanban_/, 'grid'],
  [/^browser_/, 'globe'],
  [/^ha_/, 'wifi'],
  [/^(skill_|skills_|setup_mcp)/, 'layers'],
  [/^il_viscosity/, 'flask'],
  [/^data_/, 'chart'],
  [/^xrd_/, 'chart'],
];

const CAT_MAP = {
  '材料计算': 'calculator', '实验辅助': 'clipboard', '数据处理': 'chart', '写作': 'note',
  '知识库': 'book', '材料工具': 'flask', 'Web 检索': 'search', '看板协作': 'grid',
  '浏览器': 'globe', '视频生成': 'play', '智能家居': 'wifi', '技能管理': 'layers',
  '进程管理': 'cpu', '终端': 'terminal', '澄清提问': 'help', '语音合成': 'mic',
  '文件写入': 'pen', '文件检索': 'search', '文件读取': 'file', '文件编辑': 'wrench',
  '代码执行': 'code', '定时任务': 'clock', '视觉理解': 'eye', '子任务委派': 'users',
  '任务管理': 'checkSquare', '会话检索': 'history', '计算机控制': 'grid',
  '记忆': 'brain', '图像生成': 'palette',
};

function _glyph(name, cat) {
  if (!name) return null;
  if (TOOL_MAP[name]) return TOOL_MAP[name];
  for (const [re, g] of PREFIX) if (re.test(name)) return g;
  return (cat && CAT_MAP[cat]) || null;
}

/** 工具图标：未知工具回落到 spark，不再用 emoji 兜底。 */
export function toolIcon(name, cat) {
  return ic(_glyph(name, cat) || 'spark');
}

/** 该工具是否有语义图标（没有就让调用方退回汉字首字，避免一堆同款 spark）。 */
export function hasToolIcon(name, cat) {
  return !!_glyph(name, cat);
}

/** 兼容旧调用：TOOL_ICON[name] 直接得到 SVG 片段。 */
export const TOOL_ICON = new Proxy({}, {
  get(_t, key) { return typeof key === 'string' ? toolIcon(key) : undefined; },
});
