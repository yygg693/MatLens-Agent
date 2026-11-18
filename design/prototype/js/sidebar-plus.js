/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · sidebar-plus.js —— 侧栏增强（P3）
 *
 * 2026-11-18 新建。四件事：
 *   1. 品牌区下方的「上下文条」：当前课题 / 激活知识库 / 当前模型。
 *      原来这三个状态散在页面标题和对话顶栏的 chip 里，侧栏本身反而
 *      是"无色"的；收进一条之后，不看主区也知道自己在哪个上下文里。
 *   2. 导航项计数徽标：课题 / 会话 / 文献 / 实验 / 论文 / 记忆的真实数量。
 *   3. 归档箱入口下沉到会话列表底部（原来只能在设置 → 会话里管理）。
 *   4. 桌面端侧栏可折叠为 60px 图标栏，状态存 localStorage。
 *
 * 全部样式走 --ml-* 令牌，不写死颜色；数据走已有接口，不新增后端。
 * ═══════════════════════════════════════════════════════════════ */
import { $id, esc, jget, toast, S } from './core.js';
import { listProjects, currentProject, setCurrentProject } from './project.js';
import { openMenu } from './menu.js';
import { setPage } from './shell.js';

const MINI_KEY = 'ml-side-mini';
const BADGE_TTL = 20000;   // 计数缓存 20s，避免每次切页都打一串接口
let _badgeAt = 0;
let _ctxBuilt = false;

/* ── 1. 上下文条 ─────────────────────────────────────────── */
function _buildCtx() {
  const sidebar = $id('sidebar');
  if (!sidebar || $id('ctx-strip')) return;
  const nav = $id('nav');
  const strip = document.createElement('div');
  strip.id = 'ctx-strip';
  strip.className = 'ctx-strip';
  strip.innerHTML =
    '<button type="button" class="ctx-item ctx-proj" id="ctx-proj" title="当前课题 · 点击切换">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>' +
      '<span id="ctx-proj-name">未选课题</span>' +
    '</button>' +
    '<div class="ctx-row">' +
      '<button type="button" class="ctx-item ctx-kb" id="ctx-kb" title="激活知识库 · 点击去知识库页切换">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>' +
        '<span id="ctx-kb-name">—</span>' +
      '</button>' +
      '<button type="button" class="ctx-item ctx-model" id="ctx-model" title="当前模型 · 点击打开设置">' +
        '<i class="dot-online" aria-hidden="true"></i><span id="ctx-model-name">—</span>' +
      '</button>' +
    '</div>';
  sidebar.insertBefore(strip, nav);

  $id('ctx-proj').addEventListener('click', (e) => {
    const ps = listProjects();
    const cur = currentProject();
    const items = ps.map((p) => ({
      label: (cur && cur.id === p.id ? '✓ ' : '') + p.name,
      onSelect: () => { setCurrentProject(p.id); renderCtx(); toast('当前课题：' + p.name); },
    }));
    items.push({
      label: '不归属任何课题',
      onSelect: () => { setCurrentProject(''); renderCtx(); toast('已切为「未选课题」'); },
    });
    if (!ps.length) {
      items.unshift({ label: '去课题页新建一个', onSelect: () => setPage('project') });
    }
    openMenu(e.currentTarget, items, { label: '切换当前课题' });
  });
  $id('ctx-kb').addEventListener('click', () => setPage('kb'));
  $id('ctx-model').addEventListener('click', () => {
    const b = $id('btn-settings');
    if (b) b.click();
  });

  // 模型 / 知识库文字在别处被改时同步过来（不侵入 settings.js / kb.js）
  const watch = ['foot-model', 'chat-kb-tag'];
  watch.forEach((id) => {
    const el = $id(id);
    if (!el) return;
    new MutationObserver(() => renderCtx()).observe(el, { childList: true, characterData: true, subtree: true });
  });
  // 底部模型 chip：窄屏省略号时悬停读全名，点击进设置查看/切换（不做无确认直切）
  const foot = $id('foot-model');
  if (foot) {
    foot.style.cursor = 'pointer';
    foot.addEventListener('click', () => {
      const b = $id('btn-settings');
      if (b) b.click();
    });
  }
  document.addEventListener('ml:projectchange', renderCtx);
  _ctxBuilt = true;
}

/** 刷新上下文条文字（其他地方改了模型/知识库/课题时也会调到） */
export function renderCtx() {
  if (!_ctxBuilt) return;
  const p = currentProject();
  const pn = $id('ctx-proj-name');
  if (pn) {
    pn.textContent = p ? p.name : '未选课题';
    $id('ctx-proj').classList.toggle('is-empty', !p);
    $id('ctx-proj').title = p ? ('当前课题：' + p.name + ' · 点击切换') : '未选课题 · 点击选择';
  }
  const kn = $id('ctx-kb-name');
  if (kn) {
    kn.textContent = (S.kb && (S.kb.display_name || S.kb.name)) || '未选库';
    $id('ctx-kb').title = '激活知识库：' + kn.textContent + ' · 点击去知识库页切换';
  }
  const mn = $id('ctx-model-name');
  if (mn) {
    mn.textContent = ($id('foot-model') && $id('foot-model').textContent) || '—';
    $id('ctx-model').title = '当前模型：' + mn.textContent + ' · 点击打开设置';
    const foot = $id('foot-model');
    if (foot) foot.title = '当前模型：' + mn.textContent + ' · 点击打开设置查看/切换';
  }
}

/* ── 2. 导航计数徽标 ─────────────────────────────────────── */
function _setBadge(page, n) {
  const item = document.querySelector('.nav-item[data-page="' + page + '"]');
  if (!item) return;
  let b = item.querySelector('.nav-badge');
  if (n === null || n === undefined) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement('span');
    b.className = 'nav-badge';
    item.appendChild(b);
  }
  b.textContent = n > 999 ? '999+' : String(n);
  b.title = item.textContent.replace(b.textContent, '').trim() + '：' + n + ' 条';
}

/** 重新拉一次计数（带 TTL 缓存，切页不会每下都打接口） */
export async function refreshNavBadges(force) {
  const now = Date.now();
  if (!force && now - _badgeAt < BADGE_TTL) return;
  _badgeAt = now;
  _setBadge('project', listProjects().length);
  const [papers, sessions, kb, exps, mem] = await Promise.allSettled([
    jget('/api/papers'),
    jget('/api/sessions?limit=80'),
    jget('/api/kb'),
    jget('/api/experiment/list'),
    fetch('/api/memory/facet').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (papers.status === 'fulfilled' && papers.value) {
    _setBadge('paper', (papers.value.papers || []).length);
  }
  if (sessions.status === 'fulfilled' && sessions.value) {
    _setBadge('chat', (sessions.value.sessions || []).length);
  }
  if (kb.status === 'fulfilled' && kb.value) {
    const docs = (kb.value.kbs || []).reduce((a, k) => a + (k.docs || 0), 0);
    _setBadge('kb', docs);
  }
  if (exps.status === 'fulfilled' && exps.value) {
    _setBadge('experiment', (exps.value.records || []).length);
  }
  if (mem.status === 'fulfilled' && mem.value && typeof mem.value.total === 'number') {
    _setBadge('memory', mem.value.total);
  }
}

/* ── 3. 归档箱入口 ───────────────────────────────────────── */
function _buildArchiveEntry() {
  const box = $id('side-sessions');
  if (!box || $id('btn-archive-entry')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-archive-entry';
  btn.className = 'ss-arch-btn';
  btn.title = '查看 / 恢复已归档的会话';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="5" rx="1"/>' +
    '<path d="M4 9v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></svg><span>归档箱</span>';
  btn.addEventListener('click', () => {
    const old = $id('btn-manage-archive');
    if (old) old.click();
  });
  box.appendChild(btn);
}

/* ── 4. 桌面端侧栏折叠 ───────────────────────────────────── */
function _buildFold() {
  const sidebar = $id('sidebar');
  if (!sidebar || $id('btn-side-fold')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-side-fold';
  btn.className = 'side-fold';
  btn.setAttribute('aria-label', '收起 / 展开侧栏');
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>';
  btn.addEventListener('click', () => setSideMini(!document.body.classList.contains('side-mini')));
  sidebar.appendChild(btn);
  let mini = false;
  try { mini = localStorage.getItem(MINI_KEY) === '1'; } catch (e) { /* ignore */ }
  if (mini) setSideMini(true);
}

/** 展开 / 收起侧栏（60px 图标栏）。状态持久化。 */
export function setSideMini(on) {
  const mini = !!on;
  document.body.classList.toggle('side-mini', mini);
  try { localStorage.setItem(MINI_KEY, mini ? '1' : '0'); } catch (e) { /* ignore */ }
  const btn = $id('btn-side-fold');
  if (btn) {
    btn.title = mini ? '展开侧栏' : '收起侧栏';
    btn.setAttribute('aria-expanded', mini ? 'false' : 'true');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      (mini ? 'M10 6l6 6-6 6' : 'M14 6l-6 6 6 6') + '"/></svg>';
  }
  // 折叠后布局宽度变了，canvas / 图表需要重算
  window.dispatchEvent(new Event('resize'));
}

/* ── 入口 ────────────────────────────────────────────────── */
export function initSidebarPlus() {
  _buildCtx();
  _buildArchiveEntry();
  _buildFold();
  renderCtx();
  refreshNavBadges(true).catch(() => {});
  document.addEventListener('ml:pagechange', () => { refreshNavBadges(false).catch(() => {}); });
  document.addEventListener('ml:projectchange', () => { refreshNavBadges(true).catch(() => {}); });
}
