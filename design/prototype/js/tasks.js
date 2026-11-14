/**
 * 全局任务中心（P2-7 · 2026-11-14）
 *
 * 论文 7 步生成、对话流式回答、实验方案生成、知识库导入都是长任务，
 * 以前它们只体现在"当前页面的按钮变灰"，人切到另一页就再也看不到进度，
 * 于是很容易以为卡死、重复点一次。这里给一个全站可见的气泡：
 *
 *   · 正在跑的任务：标题 + 细节 + 已耗时（每秒刷新）
 *   · 刚结束的任务：成功 / 失败 / 取消，保留最近 20 条（localStorage）
 *   · 点历史条目跳回它所属的页面
 *
 * 边界：任务是"前端观察到的"任务，不是后端作业队列；页面刷新会让正在
 * 跑的那几条消失（历史仍保留）。要跨刷新追踪，得后端给 job id。
 */
import { $id, esc, toast } from './core.js';

const HKEY = 'ml-tasks';
const HIST_MAX = 20;
const ICONS = {
  chat: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  paper: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
  experiment: 'M9 3h6M10 3v6L4 21h16L14 9V3M8 15h8',
  kb: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z',
  task: 'M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
};

let _seq = 0;
const _running = new Map();     // id -> task
let _tick = null;
let _open = false;
const _seenDetail = new Map();  // 用于节流刷新

function _hist() {
  try {
    const v = JSON.parse(localStorage.getItem(HKEY) || '[]');
    return Array.isArray(v) ? v.filter(x => x && x.title) : [];
  } catch (e) { return []; }
}
function _histSet(list) {
  try { localStorage.setItem(HKEY, JSON.stringify(list.slice(0, HIST_MAX))); } catch (e) { /* 配额满不落盘 */ }
}

function _dur(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + 'm' + (r ? ' ' + r + 's' : '');
}

function _rel(ts) {
  const d = Date.now() - ts;
  if (d < 60000) return '刚刚';
  if (d < 3600000) return Math.floor(d / 60000) + ' 分钟前';
  if (d < 86400000) return Math.floor(d / 3600000) + ' 小时前';
  return new Date(ts).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

function _icon(kind) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="' + (ICONS[kind] || ICONS.task) + '"/></svg>';
}

/* ── 气泡 ─────────────────────────────────────────────── */
function _renderBubble() {
  const btn = $id('btn-tasks');
  if (!btn) return;
  const n = _running.size;
  btn.classList.toggle('busy', n > 0);
  const badge = $id('task-bubble-n');
  if (badge) {
    badge.textContent = String(n);
    badge.style.display = n ? 'inline-flex' : 'none';
  }
  btn.setAttribute('aria-label', n ? (n + ' 个任务进行中') : '任务中心（无进行中任务）');
  btn.title = n ? (n + ' 个任务进行中 · 点开看进度与产物') : '任务中心 · 查看最近完成的任务';
  // 侧栏品牌区放不下字，"跑着的进度条"用一条细高亮表示
  btn.classList.toggle('idle', n === 0);
}

/* ── 面板 ─────────────────────────────────────────────── */
function _renderPanel() {
  const body = $id('task-panel-body');
  const sub = $id('task-panel-sub');
  if (!body) return;
  const n = _running.size;
  if (sub) sub.textContent = n ? (n + ' 个进行中') : '没有进行中的任务';
  const hist = _hist();
  let html = '';
  if (n) {
    html += '<div class="tp-sec">进行中</div>';
    _running.forEach((t) => {
      html += '<div class="tp-row running" data-id="' + esc(t.id) + '">' +
        '<span class="tp-ic busy">' + _icon(t.kind) + '</span>' +
        '<div class="tp-main"><div class="tp-t">' + esc(t.title) + '</div>' +
        '<div class="tp-d">' + esc(t.detail || '进行中…') + '</div></div>' +
        '<span class="tp-time">' + _dur(Date.now() - t.at) + '</span></div>';
    });
  } else {
    html += '<div class="tp-empty">当前没有进行中的任务。论文生成、对话回答、实验方案、知识库导入都会出现在这里。</div>';
  }
  if (hist.length) {
    html += '<div class="tp-sec">最近完成</div>';
    hist.forEach((h) => {
      const ok = h.status === 'done';
      const cls = ok ? 'done' : (h.status === 'cancel' ? 'cancel' : 'fail');
      const mark = ok ? '✓' : (h.status === 'cancel' ? '·' : '✕');
      html += '<div class="tp-row ' + cls + '" data-page="' + esc(h.page || '') + '" tabindex="0" role="button"' +
        ' title="' + esc((h.detail || '') + (h.page ? ' · 点击回到该页面' : '')) + '">' +
        '<span class="tp-ic ' + cls + '">' + mark + '</span>' +
        '<div class="tp-main"><div class="tp-t">' + esc(h.title) + '</div>' +
        '<div class="tp-d">' + esc(h.detail || '') + '</div></div>' +
        '<span class="tp-time">' + _rel(h.endAt || h.at) + '</span></div>';
    });
  }
  body.innerHTML = html;
  body.querySelectorAll('.tp-row[data-page]').forEach((row) => {
    const go = () => {
      const page = row.getAttribute('data-page');
      if (!page) return;
      const nav = document.querySelector('.nav-item[data-page="' + page + '"]');
      if (nav) nav.click();
      _toggle(false);
    };
    row.onclick = go;
    row.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } };
  });
}

function _toggle(force) {
  const panel = $id('task-panel');
  const btn = $id('btn-tasks');
  if (!panel) return;
  _open = force == null ? !_open : !!force;
  panel.hidden = !_open;
  if (_open) {
    _renderPanel();
    panel.classList.add('show');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  } else {
    panel.classList.remove('show');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
}

/* ── 对外接口 ─────────────────────────────────────────── */
/**
 * 开一条任务。返回句柄：update(detail) / done(detail) / fail(msg)。
 * 任务只在"当前这一页活得够久"的时长里有意义，所以不落 running 历史。
 */
export function startTask(opts) {
  const o = opts || {};
  const id = 't' + (++_seq) + Date.now().toString(36);
  const t = {
    id: id,
    kind: o.kind || 'task',
    title: o.title || '任务',
    detail: o.detail || '已开始…',
    page: o.page || '',
    at: Date.now(),
    status: 'running',
  };
  _running.set(id, t);
  _renderBubble();
  if (_open) _renderPanel();
  return {
    id: id,
    update(detail) {
      if (!_running.has(id)) return;
      t.detail = String(detail || '');
      // 细节刷新节流：同一句话不重复重排面板
      if (_seenDetail.get(id) === t.detail) return;
      _seenDetail.set(id, t.detail);
      if (_open) _renderPanel();
    },
    done(detail) { _finish(id, 'done', detail); },
    fail(msg) { _finish(id, 'fail', msg); },
    cancel(msg) { _finish(id, 'cancel', msg); },
  };
}

function _finish(id, status, detail) {
  const t = _running.get(id);
  if (!t) return;
  t.status = status;
  t.endAt = Date.now();
  _running.delete(id);
  _seenDetail.delete(id);
  const entry = {
    id: t.id, kind: t.kind, title: t.title,
    detail: String(detail || t.detail || ''),
    status: status, page: t.page, at: t.at, endAt: t.endAt,
  };
  const list = _hist();
  list.unshift(entry);
  _histSet(list);
  _renderBubble();
  if (_open) _renderPanel();
  if (status === 'fail') toast('任务失败：' + (detail || t.title), 'err');
}

/** 供其它模块查"现在忙不忙"（例如避免重复触发同一批生成）。 */
export function runningCount() { return _running.size; }

/* ── 初始化 ───────────────────────────────────────────── */
export function initTasks() {
  const btn = $id('btn-tasks');
  const panel = $id('task-panel');
  if (!btn || !panel) return;
  btn.onclick = (e) => { e.stopPropagation(); _toggle(); };
  const x = $id('task-panel-x');
  if (x) x.onclick = () => _toggle(false);
  const clr = $id('task-clear');
  if (clr) clr.onclick = () => {
    _histSet([]);
    _renderPanel();
    toast('已清空任务历史', 'ok');
  };
  // 点面板外面关掉（气泡与面板都在，用 document 捕获原始目标）
  document.addEventListener('click', (e) => {
    if (!_open) return;
    if (panel.contains(e.target) || btn.contains(e.target)) return;
    _toggle(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && _open) _toggle(false);
  });
  _renderBubble();
  _renderPanel();
  // 调试/自检口子：外部可以手动开一条任务看气泡与面板行为（不影响正常流程）
  window.mlTasks = { start: startTask, count: runningCount };
  if (_tick) clearInterval(_tick);
  _tick = setInterval(() => {
    if (!_running.size) return;
    _renderBubble();
    if (_open) _renderPanel();
  }, 1000);
}
