/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · sessions.js（会话列表 / 历史消息回放 / 新建/重命名/删除）
 * ═══════════════════════════════════════════════════════════════ */
import { esc, $id, toast, renderMarkdown, jget, jpost, jput, jdel, S, TOOL_ICON, rovingKeys } from './core.js';
import { confirmDialog, promptDialog } from './dialog.js';
import { ic } from './icons.js';
import { skRows } from './skeleton.js';
import { openMenu } from './menu.js';
import { unlinkItem } from './project.js';

/* 切换并高亮「智能对话」页面（供历史会话选择时直接跳转） */
export function _gotoChatPage() {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const cn = document.querySelector('.nav-item[data-page="chat"]');
  if (cn) cn.classList.add('active');
  const cp = document.getElementById('page-chat');
  if (cp) cp.classList.add('active');
}

/* ── 会话列表（三态：loading / empty / error） ────────── */
/* 2026-10-15：新增「归档箱」视图切换 + 归档/恢复能力。
   归档入口放在**侧栏**而非工作区面板 —— 侧栏才是会话管理的主入口
   （常驻可见、有搜索框、有重命名/删除）。此前把会话列表塞进 320px 的
   工作区弹层里，与侧栏重复渲染两份，且弹层宽度根本放不下 50 条。 */

/* 会话行操作收进「⋯」锚点浮层（见 loadSessions 里的 openMenu 调用），
   原先的 OP_BTN 三连按钮已不再渲染。 */

/* ── 会话列表按时间分组 + 相对时间（2026-11-13 P1-B2）──────
   50 条会话挤在一个「会话」标题下、没有任何时间信息，找最近那次只能滚。
   分组用 last_active（接口给的是 unix 秒，没有 created_at/updated_at）。 */
const BUCKET_ORDER = ['今天', '昨天', '本周', '更早'];

function _startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function _bucketOf(ts) {
  if (!ts) return '更早';
  const t = ts * 1000;
  const t0 = _startOfToday();
  if (t >= t0) return '今天';
  if (t >= t0 - 864e5) return '昨天';
  if (t >= t0 - 6 * 864e5) return '本周';
  return '更早';
}

function _hhmm(d) {
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function _whenOf(ts) {
  if (!ts) return '';
  const t = ts * 1000;
  const now = Date.now();
  const t0 = _startOfToday();
  const diff = now - t;
  if (diff < 60e3) return '刚刚';
  if (diff < 3600e3) return Math.floor(diff / 60e3) + ' 分钟前';
  const d = new Date(t);
  if (t >= t0) return _hhmm(d);
  if (t >= t0 - 864e5) return '昨天 ' + _hhmm(d);
  if (t >= t0 - 6 * 864e5) return '周' + '日一二三四五六'[d.getDay()];
  return (d.getMonth() + 1) + '-' + String(d.getDate()).padStart(2, '0');
}

/* 行尾「⋯」菜单用到的三个图标（与归档箱里的同一套线性图标） */
const IC_ARCHIVE = '<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>';
const IC_RENAME = '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>';
const IC_DELETE = '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>';

export async function loadSessions() {
  const el = $id('session-list');
  if (!el) return;
  const grp = '<div class="s-group">会话</div>';
  el.innerHTML = grp + skRows(5);

  let d;
  try {
    d = await jget('/api/sessions');
  } catch (e) {
    d = null;
  }
  if (!d || !d.sessions) {
    el.innerHTML = grp +
      '<div style="padding:14px;color:var(--ml-danger);font-size:12px;text-align:center">会话列表加载失败</div>' +
      '<div style="text-align:center"><button class="btn btn-ghost btn-sm" id="btn-session-retry">重试</button></div>';
    const rb = $id('btn-session-retry');
    if (rb) rb.onclick = () => loadSessions();
    return;
  }
  const list = (d.sessions || []).slice().sort((a, b) => (b.last_active || 0) - (a.last_active || 0));
  if (!list.length) {
    el.innerHTML = grp + '<div style="padding:20px 14px;color:var(--ml-text-faint);font-size:12px;text-align:center">' +
      '还没有会话，点上方 + 开始</div>';
    return;
  }
  const counts = {};
  list.forEach(s => { const b = _bucketOf(s.last_active); counts[b] = (counts[b] || 0) + 1; });

  let h = '';
  let curBucket = '';
  list.forEach(s => {
    const bucket = _bucketOf(s.last_active);
    if (bucket !== curBucket) {
      curBucket = bucket;
      h += '<div class="s-group" data-bucket="' + bucket + '">' + bucket +
        '<span class="s-group-n">' + counts[bucket] + '</span></div>';
    }
    const active = S.session && s.id === S.session.id;
    const rawTitle = s.title || '未命名会话';
    const title = esc(rawTitle);
    const preview = esc(String(s.preview || '').split('\n')[0].trim());
    const sid = esc(String(s.id));
    const when = _whenOf(s.last_active);
    h += '<div class="session-item' + (active ? ' active' : '') + '" data-sid="' + sid + '" data-act="select"' +
      ' role="option" aria-selected="' + (active ? 'true' : 'false') + '" tabindex="0">' +
      '<div class="s-title">' + title + '</div>' +
      '<div class="s-meta"><span>' + (s.message_count || 0) + ' 条消息</span>' +
      (when ? '<span class="s-when">' + esc(when) + '</span>' : '') + '</div>' +
      (preview ? '<div class="s-preview">' + preview + '</div>' : '') +
      '<button type="button" class="s-more" data-more="' + sid + '" aria-haspopup="menu"' +
      ' aria-label="更多操作：' + title + '" title="更多操作">⋯</button>' +
      '</div>';
  });
  el.innerHTML = h;

  // 行尾「⋯」→ 归档 / 重命名 / 删除，收在一枚锚点浮层里
  el.querySelectorAll('.s-more').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();   // 别再冒泡到列表的 data-act=select 委托上
      const item = btn.closest('.session-item');
      if (!item) return;
      const sid = item.dataset.sid;
      const name = (item.querySelector('.s-title') || {}).textContent || '会话';
      openMenu(btn, [
        { label: '归档', icon: IC_ARCHIVE, onSelect: () => archiveSession(sid, true) },
        { label: '重命名', icon: IC_RENAME, onSelect: () => renameSession(sid) },
        { label: '删除', icon: IC_DELETE, danger: true, onSelect: () => deleteSession(sid) },
      ], { label: '会话「' + name + '」的更多操作' });
    };
  });

  // ↑↓ / Enter：列表项本身就是一条可聚焦的 option
  el.querySelectorAll('.session-item').forEach(item => {
    item.onkeydown = (e) => {
      if (e.target.closest && e.target.closest('.s-more')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectSession(item.dataset.sid);
      }
    };
  });
  if (!el.getAttribute('data-keys')) {
    rovingKeys(el, '.session-item');
    el.setAttribute('data-keys', '1');
  }
}

/** 归档会话（不删除数据）。归档箱在「设置 → 会话」里管理。 */
export async function archiveSession(id, archived) {
  const verb = archived ? '归档' : '恢复';
  try {
    const d = await jpost('/api/sessions/' + encodeURIComponent(id) + '/archive', { archived: !!archived });
    if (!d || !d.ok) { toast(verb + '失败', 'err'); return; }
    if (archived && S.session && S.session.id === id) {
      S.session = null;
      $id('chat-title').textContent = '新会话';
      $id('chat-stream').innerHTML = '';
    }
    await loadSessions();
    toast(archived ? '已归档，可在设置 → 会话里恢复' : '已恢复', 'ok');
  } catch (e) { toast(verb + '失败：' + (e.message || e), 'err'); }
}

export async function selectSession(id) {
  _gotoChatPage();
  if (S.es) { S.es.close(); S.es = null; }
  S.streaming = false;
  const d = await jget('/api/sessions');
  if (!d || !d.sessions) return;
  const s = d.sessions.find(x => x.id === id);
  if (!s) return;
  S.session = { id: id, title: s.title || '会话' };
  _rememberSession(id);
  $id('chat-title').textContent = S.session.title;
  loadMessages(id);
  loadSessions();
}

/* ── 历史消息回放 ─────────────────────────────────────── */
function _stripUntrusted(s) {
  return String(s || '').replace(/<\/?untrusted_tool_result[^>]*>/g, '').trim();
}
function _histUserBubble(text) {
  const stream = $id('chat-stream');
  const wrap = document.createElement('div');
  wrap.className = 'msg user';
  wrap.innerHTML = '<div class="avatar">你</div><div class="msg-body"><div class="bubble"></div></div>';
  wrap.querySelector('.bubble').innerHTML = esc(String(text || '')).replace(/\n/g, '<br>');
  stream.appendChild(wrap);
}
function _histAgentFlow(stream) {
  const wrap = document.createElement('div');
  wrap.className = 'msg agent';
  wrap.innerHTML = '<div class="avatar">ML</div><div class="msg-body"><div class="run-flow"></div></div>';
  stream.appendChild(wrap);
  return wrap.querySelector('.run-flow');
}
function _histTextBlock(flow, text, reasoning) {
  if (!text.trim() && !reasoning) return;
  if (reasoning) {
    const tb = document.createElement('div');
    tb.className = 'think-block collapsed';
    tb.innerHTML = '<div class="think-head"><span class="th-ic">' + ic('spark') + '</span><span class="th-label">思考过程</span><span class="th-arrow">▸</span></div><div class="think-body"></div>';
    tb.querySelector('.think-body').innerHTML = renderMarkdown(reasoning);
    tb.querySelector('.think-head').onclick = () => {
      tb.classList.toggle('collapsed');
      const ar = tb.querySelector('.th-arrow');
      if (ar) ar.textContent = tb.classList.contains('collapsed') ? '▸' : '▾';
    };
    flow.appendChild(tb);
  }
  if (text.trim()) {
    const el = document.createElement('div');
    el.className = 'rf-text';
    el.innerHTML = renderMarkdown(text);
    flow.appendChild(el);
  }
}
function _histToolCard(flow, name, result) {
  const step = document.createElement('div');
  step.className = 'run-step ok';
  step.innerHTML = '<span class="rs-icon">' + (TOOL_ICON[name] || ic('settings')) + '</span>' +
    '<span class="rs-name">' + esc(name) + '</span>' +
    '<span class="rs-status">✓ 完成</span>' +
    '<span class="rs-arrow">▸</span>';
  step.onclick = () => {
    const detail = step.querySelector('.run-step-detail');
    const arrow = step.querySelector('.rs-arrow');
    if (detail) { detail.remove(); step.classList.remove('open'); if (arrow) arrow.textContent = '▸'; return; }
    step.classList.add('open'); if (arrow) arrow.textContent = '▾';
    const dd = document.createElement('div');
    dd.className = 'run-step-detail';
    dd.innerHTML = '<div class="run-result ok">✓ 执行成功</div>' +
      '<div class="t-label" style="margin-top:4px">执行结果 · Observation</div><pre>' + esc(String(result).slice(0, 2000)) + '</pre>';
    step.appendChild(dd);
  };
  flow.appendChild(step);
}

export async function loadMessages(id) {
  const d = await jget('/api/sessions/' + id + '/messages');
  const stream = $id('chat-stream');
  stream.innerHTML = '';
  if (!d || !d.messages || !d.messages.length) {
    stream.innerHTML = '<div style="color:var(--ml-text-faint);font-size:13px;padding:40px;text-align:center">新会话 · 向 MatLens 提问开始科研协作</div>';
    return;
  }
  const msgs = d.messages;
  let flow = null;
  let i = 0;
  while (i < msgs.length) {
    const m = msgs[i];
    if (m.role === 'user') {
      flow = null;
      _histUserBubble(m.content);
      i++;
    } else if (m.role === 'assistant') {
      if (!flow) flow = _histAgentFlow(stream);
      let buf = '', reasoning = '';
      while (i < msgs.length && msgs[i].role === 'assistant') {
        buf += String(msgs[i].content || '');
        if (msgs[i].reasoning_content) reasoning += String(msgs[i].reasoning_content);
        i++;
      }
      _histTextBlock(flow, buf, reasoning);
    } else if (m.role === 'tool') {
      if (!flow) flow = _histAgentFlow(stream);
      const name = m.tool_name || 'tool';
      let result = _stripUntrusted(m.content);
      i++;
      while (i < msgs.length && msgs[i].role === 'tool' && (msgs[i].tool_name || 'tool') === name) {
        const r2 = _stripUntrusted(msgs[i].content);
        if (r2.length > result.length) result = r2;
        i++;
      }
      _histToolCard(flow, name, result);
    } else {
      i++;
    }
  }
  stream.scrollTop = stream.scrollHeight;
}

const LAST_KEY = 'ml-last-session';   // 最近一次打开的会话 id：切页回来时恢复用

function _rememberSession(id) {
  try { localStorage.setItem(LAST_KEY, id || ''); } catch (e) { /* 隐私模式 */ }
}

export function newSession() {
  if (S.es) { S.es.close(); S.es = null; }
  S.streaming = false;
  S.session = null;
  try { localStorage.removeItem(LAST_KEY); } catch (e) { /* ignore */ }
  $id('chat-title').textContent = '新会话';
  $id('chat-stream').innerHTML = '<div id="chat-empty" style="color:var(--ml-text-faint);font-size:13px;padding:40px;text-align:center">新会话 · 向 MatLens 提问开始科研协作</div>';
  loadSessions();
}

/**
 * 点导航「智能对话」时调用（2026-11-13）。
 *
 * 原先是 newSession()：从知识库/论文页切回对话，当前上下文直接消失，
 * 而"+ 新建"才是真正的新会话入口。现在改成：
 *   已有会话 → 原样保留（什么都不做）；
 *   没有会话 → 恢复本机最近一次打开的会话；确实没有才留空态。
 */
export async function restoreSession() {
  if (S.session) return;
  let last = '';
  try { last = localStorage.getItem(LAST_KEY) || ''; } catch (e) { last = ''; }
  if (!last) return;
  await selectSession(last);
}

export async function renameSession(id) {
  const title = await promptDialog({
    title: '重命名会话',
    message: '名字只影响列表显示，不改动消息内容。',
    label: '新名称',
    value: (S.session && S.session.id === id && S.session.title) || '',
    placeholder: '例如：钙钛矿退火工艺优化',
    okText: '保存',
  });
  if (title == null) return;
  const trimmed = title.trim();
  if (!trimmed) return;
  const d = await jput('/api/sessions/' + id, { title: trimmed });
  if (d && d.ok) {
    if (S.session && S.session.id === id) { S.session.title = title; $id('chat-title').textContent = title; }
    loadSessions(); toast('已重命名', 'ok');
  } else toast('重命名失败', 'err');
}

export async function deleteSession(id) {
  const ok = await confirmDialog({
    title: '删除这个会话？',
    message: '该会话的全部消息都会被删除，无法恢复。',
    okText: '删除',
    danger: true,
  });
  if (!ok) return;
  const d = await jdel('/api/sessions/' + id);
  if (d && d.ok) {
    if (S.session && S.session.id === id) {
      S.session = null; $id('chat-title').textContent = '新会话';
      $id('chat-stream').innerHTML = '';
    }
    loadSessions();
    unlinkItem('session', id);   // 课题里同步清掉
    toast('会话已删除', 'ok');
  } else toast('删除失败', 'err');
}
