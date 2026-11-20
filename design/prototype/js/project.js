/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · project.js —— 课题（研究线）主线
 *
 * 2026-11-13 新建（P2-1）。原来是 6 个页面并列：同一课题的会话、文献、
 * 实验、论文互不相通，用户没法回答"这个课题我做过什么、结论从哪来"。
 * 这一层把它们归到一条线上。
 *
 * 做法是**软课题**：只在前端维护 project → 资源 id 的映射，写 localStorage，
 * 不动后端 schema。价值验证过之后再决定是否落库（后端加 project 表 +
 * 资源 project_id 字段）。因此：
 *   · 归属是"记录"不是"迁移"——资源仍留在原位，只是被引用；
 *   · 删课题只删这层映射，不碰任何真实数据；
 *   · 资源标题在挂进来的那一刻快照一份，跨页读不到接口也能显示。
 *
 * 数据形状（ml-projects）：
 *   [{ id, name, desc, created, links: { session:[], paper:[], doc:[], run:[] } }]
 *   每项：{ id, title, at, kb? }   at = ms epoch
 *   当前课题 id 存 ml-project。
 * ═══════════════════════════════════════════════════════════════ */
import { esc, $id, toast, toastUndo, rovingKeys } from './core.js';
import { confirmDialog, promptDialog } from './dialog.js';
import { openMenu } from './menu.js';

const PKEY = 'ml-projects';
const CKEY = 'ml-project';

const KINDS = [
  { k: 'session', label: '会话', icon: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z' },
  { k: 'doc', label: '文献', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' },
  { k: 'paper', label: '论文', icon: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z' },
  { k: 'run', label: '实验', icon: 'M9 3h6M10 3v6L4 21h16L14 9V3M8 15h8' },
  // P2-6：工具调用的参数组合也进课题日志，复现时能照着参数重跑
  { k: 'tool', label: '工具调用', icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z' },
];

/* ── 存储 ─────────────────────────────────────────────── */
function _read() {
  try {
    const v = JSON.parse(localStorage.getItem(PKEY) || '[]');
    return Array.isArray(v) ? v.filter((p) => p && p.id && p.name) : [];
  } catch (e) { return []; }
}

function _write(arr) {
  try { localStorage.setItem(PKEY, JSON.stringify(arr)); } catch (e) { /* 隐私模式：只在本次会话里生效 */ }
}

function _commit(arr) {
  _write(arr);
  document.dispatchEvent(new CustomEvent('ml:projectchange', { detail: {} }));
}

function _uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function _now() { return Date.now(); }

/** MM-DD HH:mm（今年之外补年份）。 */
function _fmt(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  const md = p(d.getMonth() + 1) + '-' + p(d.getDate());
  const hm = p(d.getHours()) + ':' + p(d.getMinutes());
  return (d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '-' : '') + md + ' ' + hm;
}

/* ── 查询 ─────────────────────────────────────────────── */
export function listProjects() { return _read(); }

export function currentProjectId() {
  try { return localStorage.getItem(CKEY) || ''; } catch (e) { return ''; }
}

export function currentProject() {
  const id = currentProjectId();
  if (!id) return null;
  return _read().filter((p) => p.id === id)[0] || null;
}

export function projectCounts(p) {
  const l = (p && p.links) || {};
  return {
    session: (l.session || []).length,
    doc: (l.doc || []).length,
    paper: (l.paper || []).length,
    run: (l.run || []).length,
    tool: (l.tool || []).length,
  };
}

/* ── 增删改 ───────────────────────────────────────────── */
export function createProject(name, desc) {
  const nm = String(name || '').trim();
  if (!nm) return null;
  const p = { id: _uid(), name: nm, desc: String(desc || '').trim(), created: _now(), links: { session: [], paper: [], doc: [], run: [], tool: [] } };
  const arr = _read();
  arr.unshift(p);
  _write(arr);
  try { localStorage.setItem(CKEY, p.id); } catch (e) { /* ignore */ }
  _commit(arr);
  return p;
}

export function setCurrentProject(id) {
  const arr = _read();
  if (id && !arr.some((p) => p.id === id)) return;
  try { localStorage.setItem(CKEY, id || ''); } catch (e) { /* ignore */ }
  _commit(arr);
}

export function renameProject(id, name) {
  const nm = String(name || '').trim();
  if (!nm) return;
  const arr = _read();
  arr.forEach((p) => { if (p.id === id) p.name = nm; });
  _commit(arr);
}

export function deleteProject(id) {
  const before = _read();
  const idx = before.findIndex((p) => p.id === id);
  if (idx < 0) return null;
  const removed = before[idx];
  const arr = before.filter((p) => p.id !== id);
  if (currentProjectId() === id) {
    try { localStorage.setItem(CKEY, ''); } catch (e) { /* ignore */ }
  }
  _commit(arr);
  return { project: removed, index: idx };
}

/** 撤销删除：把课题按原位置插回去（P4-2）。 */
export function restoreProject(snapshot) {
  if (!snapshot || !snapshot.project) return;
  const arr = _read();
  if (arr.some((p) => p.id === snapshot.project.id)) return;
  const at = Math.max(0, Math.min(snapshot.index, arr.length));
  arr.splice(at, 0, snapshot.project);
  _commit(arr);
}

/**
 * 把一条资源挂到当前课题。没有当前课题时静默跳过——不打断用户原本的操作。
 * 同一 id 重复挂只更新时间，不重复计数。
 * @param {'session'|'paper'|'doc'|'run'} kind
 */
export function linkItem(kind, item) {
  const cur = currentProject();
  if (!cur || !item) return false;
  const key = String(item.id == null ? (item.title || '') : item.id);
  if (!key) return false;
  const arr = _read();
  const p = arr.filter((x) => x.id === cur.id)[0];
  if (!p) return false;
  if (!p.links) p.links = {};
  if (!p.links[kind]) p.links[kind] = [];
  const list = p.links[kind];
  const hit = list.filter((x) => String(x.id) === key)[0];
  if (hit) {
    hit.at = _now();
    if (item.title) hit.title = String(item.title);
  } else {
    list.push({ id: key, title: String(item.title || key), at: _now(), kb: item.kb || '' });
  }
  _commit(arr);
  return true;
}

export function unlinkItem(kind, id) {
  const cur = currentProject();
  if (!cur) return;
  const arr = _read();
  const p = arr.filter((x) => x.id === cur.id)[0];
  if (!p || !p.links || !p.links[kind]) return;
  p.links[kind] = p.links[kind].filter((x) => String(x.id) !== String(id));
  _commit(arr);
}

/* ── 导出课题日志（Markdown） ───────────────────────────── */
export function buildProjectLog(p) {
  const proj = p || currentProject();
  if (!proj) return '';
  const c = projectCounts(proj);
  const lines = [];
  lines.push('# 课题：' + proj.name);
  if (proj.desc) lines.push('', '> ' + proj.desc);
  lines.push('', '生成时间：' + _fmt(_now()) + '　·　MatLens 课题日志（前端软课题，资源按归属汇总）');
  lines.push('', '## 概览', '', '| 会话 | 文献 | 论文 | 实验记录 | 工具调用 |', '| --- | --- | --- | --- | --- |',
    '| ' + c.session + ' | ' + c.doc + ' | ' + c.paper + ' | ' + c.run + ' | ' + c.tool + ' |');
  const all = [];
  KINDS.forEach((K) => {
    ((proj.links && proj.links[K.k]) || []).forEach((it) => all.push({ kind: K.k, label: K.label, it: it }));
  });
  all.sort((a, b) => (b.it.at || 0) - (a.it.at || 0));
  if (all.length) {
    lines.push('', '## 时间线', '');
    all.forEach((x) => { lines.push('- ' + _fmt(x.it.at) + ' · ' + x.label + '《' + x.it.title + '》'); });
  }
  KINDS.forEach((K) => {
    const list = (proj.links && proj.links[K.k]) || [];
    if (!list.length) return;
    lines.push('', '## ' + K.label + '（' + list.length + '）', '');
    list.slice().sort((a, b) => (b.at || 0) - (a.at || 0))
      .forEach((it) => { lines.push('- ' + it.title + (it.kb ? '（' + it.kb + '）' : '') + '　' + _fmt(it.at)); });
  });
  lines.push('', '---', '', '本文件由 MatLens「课题」页导出；资源本体仍存放在各自的页面，未被移动。');
  return lines.join('\n');
}

export function exportProjectLog() {
  const proj = currentProject();
  if (!proj) { toast('先选一个课题再导出', 'err'); return; }
  const md = buildProjectLog(proj);
  const safe = proj.name.replace(/[\\/:*?"<>|]/g, '_');
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '课题-' + safe + '-日志.md';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('已导出课题日志（Markdown）', 'ok');
}

/* ── 各页「当前课题」chip ──────────────────────────────── */
const CHIP_TARGETS = [
  ['#page-kb', '.page-title'],
  ['#page-tools', '.page-title'],
  ['#page-experiment', '.page-title'],
  ['#page-paper', '.page-title'],
  ['#page-memory', '.page-title'],
];

function _chipNode() {
  const p = currentProject();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'proj-chip' + (p ? '' : ' is-empty');
  b.setAttribute('data-proj-chip', '1');
  b.title = p ? ('当前课题：' + p.name + '（点击切换）') : '还没有选课题（点击选择或新建）';
  b.setAttribute('aria-haspopup', 'menu');
  b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>' +
    '<span>' + (p ? esc(p.name) : '未选课题') + '</span><i aria-hidden="true">▾</i>';
  b.onclick = (e) => {
    e.stopPropagation();
    const items = _read().map((x) => ({
      label: (x.id === currentProjectId() ? '✓ ' : '') + x.name,
      onSelect: () => setCurrentProject(x.id),
    }));
    if (items.length) items.push({ label: '管理课题…', onSelect: () => _gotoProject() });
    else items.push({ label: '新建课题…', onSelect: () => _newProjectFlow() });
    openMenu(b, items, { label: '切换课题' });
  };
  return b;
}

function _gotoProject() {
  const nav = document.querySelector('.nav-item[data-page="project"]');
  if (nav) nav.click();
}

function mountChips() {
  CHIP_TARGETS.forEach((pair) => {
    const host = document.querySelector(pair[0] + ' ' + pair[1]);
    if (!host) return;
    const old = host.querySelector('[data-proj-chip]');
    if (old) old.remove();
    host.appendChild(_chipNode());
  });
  // 对话页：顶栏标签右侧（模型 / 知识库 chip 之后、flex 占位之前）
  const top = document.querySelector('#page-chat .chat-top');
  if (top) {
    const old = top.querySelector('[data-proj-chip]');
    if (old) old.remove();
    const anchor = top.querySelector('#chat-kb-tag');
    const chip = _chipNode();
    if (anchor && anchor.nextSibling) top.insertBefore(chip, anchor.nextSibling);
    else if (anchor) top.appendChild(chip);
  }
}

/* ── 课题页 ───────────────────────────────────────────── */
async function _newProjectFlow() {
  const name = await promptDialog({
    title: '新建课题',
    message: '课题是把同一研究线上的会话、文献、论文、实验记录串起来的一条线；资源本体仍留在各自页面。',
    label: '课题名称',
    placeholder: '例如：离子液体粘度预测',
    okText: '创建',
  });
  if (name == null) return;
  const nm = name.trim();
  if (!nm) return;
  const p = createProject(nm, '');
  toast('已创建课题：' + (p ? p.name : nm), 'ok');
  renderProjectPage();
}

function _renderStat(k, n) {
  return '<div class="proj-stat" data-kind="' + k + '"><span class="ps-n">' + n + '</span>' +
    '<span class="ps-l">' + esc(KINDS.filter((x) => x.k === k)[0].label) + '</span></div>';
}

function renderProjectPage() {
  const list = $id('proj-list');
  const cnt = $id('proj-count');
  if (!list) return;
  const arr = _read();
  if (cnt) cnt.textContent = arr.length ? (arr.length + ' 个') : '0';
  if (!arr.length) {
    // 只留一句：主区空态已经把「点左上课题 / 用右上新建」说完了，
    // 两处并排重复同一句引导，只会让人以为漏看了什么。
    list.innerHTML = '<div class="proj-list-empty">还没有课题</div>';
  } else {
    const cur = currentProjectId();
    list.innerHTML = arr.map((p) => {
      const c = projectCounts(p);
      const on = p.id === cur;
      return '<div class="proj-item' + (on ? ' active' : '') + '" data-pid="' + esc(p.id) + '" role="option"' +
        ' tabindex="0" aria-selected="' + (on ? 'true' : 'false') + '">' +
        '<div class="pi-top"><span class="pi-name">' + esc(p.name) + '</span>' +
        (on ? '<span class="pi-cur">当前</span>' : '') + '</div>' +
        '<div class="pi-meta"><span>' + c.session + ' 会话</span><span>' + c.doc + ' 文献</span>' +
        '<span>' + c.paper + ' 论文</span><span>' + c.run + ' 实验</span>' +
        (c.tool ? '<span>' + c.tool + ' 工具调用</span>' : '') + '</div>' +
        '<button type="button" class="proj-more" data-more="' + esc(p.id) + '" aria-haspopup="menu"' +
        ' aria-label="课题操作：' + esc(p.name) + '" title="更多操作">⋯</button></div>';
    }).join('');
    list.querySelectorAll('.proj-item').forEach((el) => {
      el.onclick = () => setCurrentProject(el.dataset.pid);
      el.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
      };
      const more = el.querySelector('.proj-more');
      if (more) {
        more.onclick = (e) => {
          e.stopPropagation();
          const pid = more.dataset.more;
          openMenu(more, [
            { label: '设为当前课题', onSelect: () => setCurrentProject(pid) },
            {
              label: '重命名', onSelect: async () => {
                const name = await promptDialog({ title: '重命名课题', label: '新名称', value: el.dataset.pid === pid ? (arr.filter((x) => x.id === pid)[0] || {}).name : '', okText: '保存' });
                if (name && name.trim()) renameProject(pid, name);
              },
            },
            {
              label: '删除课题', danger: true, onSelect: async () => {
                const nm = (arr.filter((x) => x.id === pid)[0] || {}).name || '';
                const ok = await confirmDialog({
                  title: '删除课题「' + nm + '」？',
                  message: '只删除这条归属关系；会话、文献、论文、实验记录本身都留在原处，不会丢数据。',
                  okText: '删除课题', danger: true,
                });
                if (ok) {
                  const removed = deleteProject(pid);
                  renderProjectPage();
                  if (removed) {
                    toastUndo('已删除课题「' + nm + '」', () => {
                      restoreProject(removed);
                      renderProjectPage();
                      toast('课题已恢复', 'ok');
                    });
                  } else toast('已删除课题');
                }
              },
            },
          ], { label: '课题操作' });
        };
      }
    });
    if (!list.getAttribute('data-keys')) {
      rovingKeys(list, '.proj-item');
      list.setAttribute('data-keys', '1');
    }
  }

  const head = $id('proj-head');
  const stats = $id('proj-stats');
  const secs = $id('proj-secs');
  const tl = $id('proj-tl');
  const proj = currentProject();
  if (!proj) {
    // 空态不能只清空 innerHTML：.proj-hero / .proj-stats 自带背景与边框，
    // 留一个空壳会在页顶横出一条「内部空白的框」，看起来像坏掉的输入框。
    if (head) { head.innerHTML = ''; head.style.display = 'none'; }
    if (stats) { stats.innerHTML = ''; stats.style.display = 'none'; }
    if (secs) secs.innerHTML = '<div class="proj-empty"><div class="pe-t">还没有当前课题</div>' +
      '<div class="pe-h">新建一个课题，之后在知识库上传文献、在论文工坊建任务、在实验页保存记录、开新对话，都会自动记进这条线。</div>' +
      '<button type="button" class="btn btn-primary btn-sm" id="proj-empty-new">新建课题</button></div>';
    if (tl) { tl.innerHTML = ''; tl.style.display = 'none'; }
    // 空态空壳会让主区只剩一张小卡片吊在顶部、下面一条空时间线框；
    // 让空态卡片吃掉整个主区高度并居中，视觉重心才落得住。
    if (secs) secs.classList.add('is-empty');
    const nb = $id('proj-empty-new');
    if (nb) nb.onclick = () => _newProjectFlow();
    return;
  }
  const c = projectCounts(proj);
  if (head) {
    head.style.display = '';
    head.innerHTML = '<div class="pj-name">' + esc(proj.name) + '</div>' +
      '<div class="pj-desc">' + (proj.desc ? esc(proj.desc) : '<span class="muted">还没有写课题说明</span>') + '</div>' +
      '<div class="pj-acts"><span class="pj-created">建于 ' + esc(_fmt(proj.created)) + '</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="proj-rename">重命名</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="proj-desc">写说明</button></div>';
    const rb = $id('proj-rename');
    if (rb) rb.onclick = async () => {
      const name = await promptDialog({ title: '重命名课题', label: '新名称', value: proj.name, okText: '保存' });
      if (name && name.trim()) { renameProject(proj.id, name); renderProjectPage(); }
    };
    const db = $id('proj-desc');
    if (db) db.onclick = async () => {
      const desc = await promptDialog({ title: '课题说明', message: '一两句话写清目标与边界，导出日志时会带上。', label: '说明', value: proj.desc, okText: '保存' });
      if (desc == null) return;
      const arr2 = _read();
      arr2.forEach((x) => { if (x.id === proj.id) x.desc = desc.trim(); });
      _commit(arr2); renderProjectPage();
    };
  }
  if (stats) {
    stats.style.display = '';
    stats.innerHTML = ['session', 'doc', 'paper', 'run', 'tool'].map((k) => _renderStat(k, c[k])).join('');
  }
  if (secs) {
    secs.classList.remove('is-empty');
    secs.innerHTML = KINDS.map((K) => {
      const list2 = ((proj.links && proj.links[K.k]) || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
      const rows = list2.length
        ? list2.map((it) => '<div class="proj-row" data-kind="' + K.k + '" data-id="' + esc(String(it.id)) + '"' +
            ' tabindex="0" role="button" title="跳转到' + K.label + '">' +
            '<span class="pr-t">' + esc(it.title) + (it.kb ? '<span class="pr-kb">' + esc(it.kb) + '</span>' : '') + '</span>' +
            '<span class="pr-d">' + esc(_fmt(it.at)) + '</span></div>').join('')
        : '<div class="proj-row-empty">还没有挂进这条线的' + K.label + '</div>';
      return '<div class="proj-group"><div class="pg-head"><span>' + K.label +
        '</span><span class="pg-n">' + list2.length + '</span></div>' + rows + '</div>';
    }).join('');
    secs.querySelectorAll('.proj-row').forEach((row) => {
      const jump = () => {
        document.dispatchEvent(new CustomEvent('ml:projectjump', { detail: { kind: row.dataset.kind, id: row.dataset.id } }));
      };
      row.onclick = jump;
      row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jump(); } };
    });
  }
  if (tl) {
    tl.style.display = '';
    const all = [];
    KINDS.forEach((K) => {
      ((proj.links && proj.links[K.k]) || []).forEach((it) => all.push({ kind: K.k, label: K.label, it: it }));
    });
    all.sort((a, b) => (b.it.at || 0) - (a.it.at || 0));
    tl.innerHTML = '<div class="pg-head"><span>时间线</span><span class="pg-n">' + all.length + '</span></div>' +
      (all.length
        ? all.slice(0, 40).map((x) => '<div class="tl-row" data-kind="' + x.kind + '" data-id="' + esc(String(x.it.id)) + '" tabindex="0" role="button">' +
            '<span class="tl-d">' + esc(_fmt(x.it.at)) + '</span>' +
            '<span class="tl-k">' + esc(x.label) + '</span>' +
            '<span class="tl-t">' + esc(x.it.title) + '</span></div>').join('')
        : '<div class="proj-row-empty">有归属之后，这里会按时间倒序排成一条线</div>');
    tl.querySelectorAll('.tl-row').forEach((row) => {
      row.onclick = () => document.dispatchEvent(new CustomEvent('ml:projectjump', { detail: { kind: row.dataset.kind, id: row.dataset.id } }));
    });
  }
}

/* ── 初始化 ───────────────────────────────────────────── */
let _bound = false;

export function initProject() {
  mountChips();
  renderProjectPage();
  if (_bound) return;
  _bound = true;

  const nb = $id('btn-new-proj');
  if (nb) nb.onclick = () => _newProjectFlow();
  const ex = $id('proj-export');
  if (ex) ex.onclick = () => exportProjectLog();

  document.addEventListener('ml:projectchange', () => {
    mountChips();
    renderProjectPage();
  });
  // 切页后补挂 chip（有些页面首屏才建出标题区）
  document.addEventListener('ml:pagechange', (e) => {
    if (e && e.detail && e.detail.page === 'project') renderProjectPage();
    else mountChips();
  });
}
