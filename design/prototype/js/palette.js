/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · palette.js —— 全站命令面板（⌘K / Ctrl+K）
 *
 * 2026-11-13 新建（P2-3）。7 个页面 + 26 个工具模块 + 上百条会话/文献/记忆，
 * 找东西原来是"先想它在哪一页，再点进去翻"。命令面板把这件事压成一次搜索：
 * 输入关键词 → 回车直达，不用先知道它在哪个页面。
 *
 * 索引范围（八组）：
 *   命令 · 课题 · 皮肤 · 会话 · 文献 · 论文 · 记忆 · 工具
 * 数据策略：首次唤起时并发拉一次（会话/论文/知识库/记忆），30 秒内复用缓存；
 * 工具与皮肤直接读已加载的模块缓存，不再重复请求。
 *
 * 交互：⌘K/Ctrl+K 唤起 · Esc 关 · ↑↓ 选 · Enter 执行 · 点击行执行 ·
 * 焦点锁在浮层内（复用 core.js 的 trapFocus），关闭后回到原来的焦点。
 * ═══════════════════════════════════════════════════════════════ */
import { esc, $id, jgetSilent, trapFocus } from './core.js';
import { SKINS, applyThemePreference } from './themes.js';
import { TOOL_DATA, ensureToolData } from './tools.js';
import { _docTitle } from './kb.js';
import { listProjects, setCurrentProject, currentProject, exportProjectLog } from './project.js';

let _mask = null;       // 当前浮层
let _release = null;    // 焦点陷阱释放器
let _items = [];        // 当前结果（扁平）
let _sel = 0;           // 选中下标
let _index = null;      // 数据索引缓存
let _indexAt = 0;

const INDEX_TTL = 30000;

/* ── 数据索引 ─────────────────────────────────────────── */
async function _loadIndex(force) {
  if (!force && _index && (Date.now() - _indexAt) < INDEX_TTL) return _index;
  const [sess, papers, kb, mem] = await Promise.all([
    jgetSilent('/api/sessions').catch(() => null),
    jgetSilent('/api/papers').catch(() => null),
    jgetSilent('/api/kb').catch(() => null),
    jgetSilent('/api/memory?offset=0&limit=200').catch(() => null),
  ]);
  const act = kb && (kb.kbs || []).filter((x) => x.active)[0];
  // 工具目录不在首屏加载；这里补一次，保证任意页面都能搜到工具
  try { await ensureToolData(); } catch (e) { /* 忽略：工具组为空 */ }
  _index = {
    sessions: (sess && sess.sessions) || [],
    papers: (papers && (papers.papers || papers.items)) || [],
    kbName: (act && act.name) || '',
    docs: (act && act.document_list) || [],
    memories: (mem && (mem.memories || mem.items)) || [],
  };
  _indexAt = Date.now();
  return _index;
}

/* ── 索引项构造 ───────────────────────────────────────── */
function _goto(page) {
  const nav = document.querySelector('.nav-item[data-page="' + page + '"]');
  if (nav) nav.click();
}

function _typeIn(inputId, text) {
  const box = $id(inputId);
  if (!box) return;
  box.value = text;
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

function _commands() {
  const cur = currentProject();
  const out = [
    { label: '新建会话', sub: '智能对话', kw: 'new session chat 新对话', run: () => { const b = $id('btn-new-session'); if (b) b.click(); } },
    { label: '新建论文课题', sub: '论文工坊 · 7 步', kw: 'paper new 论文', run: () => { _goto('paper'); setTimeout(() => { const b = $id('btn-new-paper'); if (b) b.click(); }, 500); } },
    { label: '新建课题', sub: '研究线', kw: 'project 研究线', run: () => { _goto('project'); setTimeout(() => { const b = $id('btn-new-proj'); if (b) b.click(); }, 500); } },
    { label: '打开知识库', sub: '文献 / RAG', kw: 'kb library 文献', run: () => _goto('kb') },
    { label: '打开工具中心', sub: '材料工具 + 通用能力', kw: 'tools 工具', run: () => _goto('tools') },
    { label: '打开实验工作流', sub: '方案 → 记录 → 图表', kw: 'experiment 实验', run: () => _goto('experiment') },
    { label: '打开记忆中心', sub: '记忆图谱 / 治理', kw: 'memory 记忆', run: () => _goto('memory') },
    { label: '打开设置', sub: '皮肤 / 模型 / 密度', kw: 'settings 设置 皮肤', run: () => { const b = $id('btn-settings'); if (b) b.click(); } },
  ];
  if (cur) {
    out.push({ label: '导出课题日志', sub: cur.name + ' · Markdown', kw: 'export 导出 日志', run: () => exportProjectLog() });
  }
  return out;
}

function _projectItems() {
  return listProjects().map((p) => ({
    label: p.name,
    sub: '课题' + (p.id === (currentProject() || {}).id ? ' · 当前' : ''),
    kw: 'project ' + p.desc,
    run: () => { setCurrentProject(p.id); _goto('project'); },
  }));
}

function _skinItems() {
  return SKINS.map((s) => ({
    label: s.label,
    sub: s.mode === 'light' ? '浅色皮肤' : '深色皮肤',
    kw: 'skin 皮肤 ' + s.id + ' ' + s.desc,
    run: () => { applyThemePreference(s.id); },
  }));
}

function _sessionItems(idx) {
  return idx.sessions.slice(0, 80).map((s) => ({
    label: s.title || '（未命名会话）',
    sub: (s.message_count || 0) + ' 条消息',
    kw: s.preview || '',
    run: () => {
      _goto('chat');
      setTimeout(() => {
        const fn = window.selectSession;
        if (fn) Promise.resolve(fn(s.id)).catch(() => {});
      }, 500);
    },
  }));
}

function _docItems(idx) {
  if (!idx.kbName) return [];
  return idx.docs.slice(0, 60).map((d) => ({
    // 与知识库列表用同一个清洗规则，免得同一条文献在两处两种名字
    label: _docTitle(d.source),
    sub: idx.kbName + ' · ' + (d.chunks || 0) + ' 分块',
    kw: d.source || '',
    run: () => {
      _goto('kb');
      setTimeout(async () => {
        const kb = await import('./kb.js');
        if (kb && kb.openDocReader) kb.openDocReader(d.id);
      }, 600);
    },
  }));
}

function _paperItems(idx) {
  return idx.papers.map((p) => ({
    label: p.title || '（未命名）',
    sub: ((p.progress && p.progress.pct) || 0) + '% · ' + (p.paper_type || ''),
    kw: p.topic || '',
    run: () => {
      _goto('paper');
      setTimeout(() => {
        const fn = window.selectPaper;
        if (fn) Promise.resolve(fn(p.id)).catch(() => {});
      }, 500);
    },
  }));
}

function _memItems(idx) {
  return idx.memories.slice(0, 80).map((m) => {
    // 记忆正文常带「[用户]」「[助手]」这类轮次前缀，列表里去掉更干净
    const raw = String(m.memory || '').replace(/^\s*\[(用户|助手|user|assistant|system)\]\s*/i, '').trim();
    return {
      label: raw.slice(0, 46),
      sub: m.category || '记忆',
      kw: raw,
      run: () => {
        _goto('memory');
        setTimeout(() => _typeIn('mem-search', raw.slice(0, 12)), 600);
      },
    };
  });
}

function _toolItems() {
  const out = [];
  const push = (t, kindLabel) => {
    if (!t) return;
    const nm = t.name || t.id || '';
    if (!nm) return;
    out.push({
      label: nm,
      sub: (t.category_cn || t.cat || kindLabel) + (t.desc ? ' · ' + String(t.desc).slice(0, 34) : ''),
      kw: (t.desc || '') + ' ' + (t.id || '') + ' ' + (t.category_cn || t.cat || ''),
      run: () => { _goto('tools'); setTimeout(() => _typeIn('tool-search', nm), 600); },
    });
  };
  // TOOL_DATA.material 是扁平的工具体列表，general 是 { items: [...] }
  ((TOOL_DATA && TOOL_DATA.material) || []).forEach((t) => push(t, '材料工具'));
  (((TOOL_DATA && TOOL_DATA.general) || {}).items || []).forEach((t) => push(t, '通用能力'));
  ((TOOL_DATA && TOOL_DATA.skills) || []).forEach((s) => {
    const nm = s.name || s.id || '';
    if (!nm) return;
    out.push({
      label: nm,
      sub: '技能 · ' + String(s.description || '').slice(0, 34),
      kw: (s.description || '') + ' skill',
      run: () => { _goto('tools'); setTimeout(() => _typeIn('tool-search', nm), 600); },
    });
  });
  return out;
}

const GROUPS = [
  ['命令', _commands],
  ['课题', _projectItems],
  ['皮肤', _skinItems],
  ['会话', (idx) => _sessionItems(idx)],
  ['文献', (idx) => _docItems(idx)],
  ['论文', (idx) => _paperItems(idx)],
  ['记忆', (idx) => _memItems(idx)],
  ['工具', _toolItems],
];

/* ── 匹配与排序 ───────────────────────────────────────── */
function _score(item, q) {
  const t = (item.label || '').toLowerCase();
  if (!q) return 1;
  if (t.startsWith(q)) return 100;
  if (t.indexOf(q) >= 0) return 70;
  const kw = (item.kw || '').toLowerCase();
  if (kw.indexOf(q) >= 0) return 40;
  const sub = (item.sub || '').toLowerCase();
  if (sub.indexOf(q) >= 0) return 20;
  return 0;
}

function _collect(index, q) {
  const idx = index || { sessions: [], papers: [], docs: [], memories: [], kbName: '' };
  const ql = q.trim().toLowerCase();
  const per = [];
  GROUPS.forEach((pair) => {
    const [name, gen] = pair;
    let list = gen(idx) || [];
    if (ql) list = list.filter((x) => _score(x, ql) > 0).sort((a, b) => _score(b, ql) - _score(a, ql));
    if (list.length) per.push({ name: name, items: list.slice(0, ql ? 6 : 3) });
  });
  return per;
}

/* ── 浮层 ─────────────────────────────────────────────── */
function _build() {
  const mask = document.createElement('div');
  mask.className = 'ml-pal-mask';
  mask.setAttribute('role', 'dialog');
  mask.setAttribute('aria-modal', 'true');
  mask.setAttribute('aria-label', '命令面板');

  const card = document.createElement('div');
  card.className = 'ml-pal';
  card.innerHTML =
    '<div class="ml-pal-head"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
    '<input class="ml-pal-input" type="text" placeholder="搜索会话 · 文献 · 论文 · 记忆 · 工具 · 课题…" aria-label="搜索" autocomplete="off">' +
    '<button type="button" class="ml-pal-esc" aria-label="关闭">Esc</button></div>' +
    '<div class="ml-pal-body" role="listbox" aria-label="搜索结果"></div>' +
    '<div class="ml-pal-foot"><span><b>↵</b> 执行</span><span><b>↑↓</b> 选择</span><span><b>Esc</b> 关闭</span>' +
    '<span class="ml-pal-tip" id="ml-pal-tip">⌘K / Ctrl+K 随时唤起</span></div>';

  mask.appendChild(card);
  return { mask, card };
}

function _paint(mask, perGroup, q) {
  const body = mask.querySelector('.ml-pal-body');
  if (!perGroup.length) {
    body.innerHTML = '<div class="ml-pal-empty">没有匹配「' + esc(q) + '」的条目<br><span>试试 会话标题、文献名、工具名、皮肤名，或直接输入「新建」</span></div>';
    _items = [];
    _sel = 0;
    return;
  }
  _items = [];
  let html = '';
  perGroup.forEach((g) => {
    html += '<div class="ml-pal-group"><span>' + esc(g.name) + '</span><i>' + g.items.length + '</i></div>';
    g.items.forEach((it) => {
      const i = _items.length;
      _items.push(it);
      html += '<div class="ml-pal-row' + (i === _sel ? ' on' : '') + '" data-i="' + i + '" role="option" aria-selected="' + (i === _sel ? 'true' : 'false') + '">' +
        '<span class="mp-rk">' + esc(it.label) + '</span>' +
        '<span class="mp-sub">' + esc(it.sub || '') + '</span></div>';
    });
  });
  body.innerHTML = html;
  body.querySelectorAll('.ml-pal-row').forEach((row) => {
    row.onmousemove = () => {
      const i = Number(row.dataset.i);
      if (i === _sel) return;
      _sel = i;
      _markSelected(body);
    };
    row.onclick = () => _run(Number(row.dataset.i));
  });
}

function _markSelected(body) {
  body.querySelectorAll('.ml-pal-row').forEach((row) => {
    const on = Number(row.dataset.i) === _sel;
    row.classList.toggle('on', on);
    row.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) {
      const r = row.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      if (r.top < b.top + 4) body.scrollTop -= (b.top + 4 - r.top);
      else if (r.bottom > b.bottom - 4) body.scrollTop += (r.bottom - b.bottom + 4);
    }
  });
}

let _refreshTimer = null;

function _run(i) {
  const it = _items[i];
  if (!it || !it.run) return;
  close();
  try { it.run(); } catch (e) { /* 单项失败不影响其它 */ }
}

export function close() {
  if (!_mask) return;
  const m = _mask;
  _mask = null;
  m.classList.remove('show');
  m.style.pointerEvents = 'none';   // 立刻不再拦截点击，避免执行动作时误触
  document.removeEventListener('keydown', _onGlobalKey, true);
  setTimeout(() => m.remove(), 150);
  if (_release) { _release(); _release = null; }
}

function _onGlobalKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); close(); }
}

export async function open() {
  if (_mask) { close(); return; }
  const { mask, card } = _build();
  _mask = mask;
  _sel = 0;
  document.body.appendChild(mask);
  _release = trapFocus(card);
  document.addEventListener('keydown', _onGlobalKey, true);
  requestAnimationFrame(() => mask.classList.add('show'));

  const input = card.querySelector('.ml-pal-input');
  const body = card.querySelector('.ml-pal-body');
  const tip = card.querySelector('#ml-pal-tip');

  mask.onclick = (e) => { if (e.target === mask) close(); };
  card.querySelector('.ml-pal-esc').onclick = () => close();

  // 首屏先给"命令"+"课题"，避免空白等待
  _paint(mask, _collect(null, ''), '');
  setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 20);

  let index = null;
  try {
    index = await _loadIndex();
  } catch (e) { index = null; }
  if (!_mask) return;   // 打开后立刻被关掉
  if (index) {
    const t = tip;
    if (t) t.textContent = '已索引：' + index.sessions.length + ' 会话 · ' + index.docs.length + ' 文献 · ' +
      index.papers.length + ' 论文 · ' + index.memories.length + ' 记忆';
    _paint(mask, _collect(index, input.value), input.value);
  }

  input.oninput = () => {
    if (_refreshTimer) clearTimeout(_refreshTimer);
    _refreshTimer = setTimeout(() => {
      if (!_mask) return;
      _sel = 0;
      _paint(mask, _collect(index, input.value), input.value);
    }, 60);
  };

  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!_items.length) return;
      e.preventDefault();
      _sel = Math.max(0, Math.min(_items.length - 1, _sel + (e.key === 'ArrowDown' ? 1 : -1)));
      _markSelected(body);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      _run(_sel);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      close();
    }
  };

  body.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); _run(_sel); }
  };
}

/* ── 初始化 ───────────────────────────────────────────── */
let _bound = false;

export function initPalette() {
  if (_bound) return;
  _bound = true;
  document.addEventListener('keydown', (e) => {
    const combo = (e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K');
    if (!combo) return;
    e.preventDefault();
    open();
  });
  const hint = $id('btn-palette');
  if (hint) hint.onclick = () => open();
}
