/* ═══════════════════════════════════════════════════════════════
 * MatLens前端 · shell.js  —— 应用壳层交互
 *
 * 2026-11-12 新建。来源：index.html 末尾内联脚本被整体删除
 * （那段是零构建原型期的演示层，含假会话/假记忆/假步骤条，
 *   且会在启动时用假数据覆盖真实渲染结果）。删除前把其中
 *   **真正在跑、模块侧没有接管**的绑定迁到这里：
 *     · 一级导航 .nav-item → 页面切换（原先全站只有内联一份）
 *     · 输入框 Enter 发送（chat_input.js 只管增高/草稿/历史，
 *       chat.js 只管 @ 选择器键盘 —— 发送键一直是内联的）
 *     · #btn-send / #btn-stop 点击
 *     · 点空白收起 @ 选择器
 *     · 会话搜索过滤 / 新建会话 / 知识库上传区点击
 *   其余演示用的假渲染（renderSessions/renderMemories/renderTools/
 *   renderSteps/simulateConversation）与方法已随演示层一起删除。
 *
 * 2026-11-13：导航点「智能对话」改为**保留/恢复会话**（见下方 nav 绑定），
 *             不再调用 newSession()。
 * ═══════════════════════════════════════════════════════════════ */
import { $id } from './core.js';
import { ic } from './icons.js';
import { sendMsg, stop } from './chat_sse.js';
import { newSession, restoreSession } from './sessions.js';
import { pickUpload } from './kb.js';

/* ── 一级导航：切页（唯一宿主） ─────────────────────────── */
export function setPage(name) {
  const page = $id('page-' + name);
  if (!page) return null;
  document.querySelectorAll('.nav-item').forEach(n => {
    const on = n.dataset.page === name;
    n.classList.toggle('active', on);
    if (on) n.setAttribute('aria-current', 'page');
    else n.removeAttribute('aria-current');
  });
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  page.classList.add('active');
  document.dispatchEvent(new CustomEvent('ml:pagechange', { detail: { page: name } }));
  return page;
}

/* ── 会话列表过滤 ───────────────────────────────────────── */
export function filterSessionList(q) {
  const key = String(q || '').trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('#session-list .session-item').forEach(it => {
    const title = (it.querySelector('.s-title') || {}).textContent || '';
    const hit = !key || title.toLowerCase().includes(key);
    it.style.display = hit ? '' : 'none';
    if (hit) shown++;
  });
  // 分组的日期小标题：组内全被过滤掉时一并收起，避免留下空标题
  document.querySelectorAll('#session-list .s-group').forEach(g => {
    let any = false;
    let n = g.nextElementSibling;
    while (n && !n.classList.contains('s-group')) {
      if (n.classList.contains('session-item') && n.style.display !== 'none') any = true;
      n = n.nextElementSibling;
    }
    g.style.display = any ? '' : 'none';
  });
  return shown;
}

/* ── 绑定 ───────────────────────────────────────────────── */
export function bindShell() {
  // 1) 导航
  // 首屏 active 项补 aria-current（静态标记只在 chat 上写了一份，切页由 setPage 维护）
  document.querySelectorAll('.nav-item.active').forEach((n) => {
    if (n.dataset.page) n.setAttribute('aria-current', 'page');
  });
  document.querySelectorAll('.nav-item').forEach(it => {
    if (!it.dataset.page) return;
    it.addEventListener('click', () => {
      setPage(it.dataset.page);
      // 2026-11-13：切回「智能对话」不再清空会话。原先是 newSession()，
      // 去知识库查完东西回来上下文就没了；现在保留当前会话，
      // 本机有"上次打开的会话"时顺手恢复，真正的新会话只走「+ 新建」。
      if (it.dataset.page === 'chat') restoreSession();
    });
  });

  // 2) 输入框 Enter 发送
  const inp = $id('input');
  if (inp) {
    inp.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      if (e.isComposing || e.keyCode === 229) return;   // 中文输入法组字中，别抢
      if (window.ML && window.ML._tpActive) return;     // @ 选择器打开时由它接管
      e.preventDefault();
      sendMsg();
    });
  }
  const send = $id('btn-send');
  if (send) send.addEventListener('click', () => sendMsg());
  const stopBtn = $id('btn-stop');
  if (stopBtn) stopBtn.addEventListener('click', () => stop());

  // 3) 点空白收起 @ 选择器
  document.addEventListener('click', e => {
    if (!window.ML || !window.ML._tpActive) return;
    if (e.target.closest && (e.target.closest('.tool-picker') || e.target.closest('#input'))) return;
    if (typeof window.ML._hideToolPicker === 'function') window.ML._hideToolPicker();
  });

  // 4) 会话搜索 / 新建会话
  const ss = $id('session-search');
  if (ss) ss.addEventListener('input', () => filterSessionList(ss.value));
  const nb = $id('btn-new-session');
  if (nb) nb.addEventListener('click', () => newSession());

  // 5) 知识库上传区：点击走文件选择（拖拽已由 main.js 绑定）
  const uz = $id('upload-zone');
  if (uz) uz.addEventListener('click', () => pickUpload());

  // 6) 窄屏右栏抽屉（2026-11-14）
  bindRailDrawer();
}

/* ── 窄屏右栏抽屉 ───────────────────────────────────────────
 * 1120px 以下 .chat-right / .page-side 原本 display:none，右栏里的记忆、
 * 引用、文件、时间线、工具统计全部看不到。这里加一个悬浮入口，点开把
 * 右栏原样以覆盖层显示；不改 DOM、不重渲染，关掉就回到窄屏布局。      */
export function bindRailDrawer() {
  if (!document.getElementById('btn-rail')) {
    const fab = document.createElement('button');
    fab.id = 'btn-rail';
    fab.type = 'button';
    fab.className = 'rail-fab';
    fab.title = '展开右栏（记忆 / 引用 / 文件 / 时间线）';
    fab.setAttribute('aria-controls', 'rail-scrim');
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/>' +
      '<path d="M15 4v16"/></svg><span>右栏</span>';
    document.body.appendChild(fab);

    const scrim = document.createElement('div');
    scrim.id = 'rail-scrim';
    scrim.className = 'rail-scrim';
    // 必须挂在 #main 里：`#main{z-index:1}` 自成层叠上下文，挂 body 的遮罩
    // 会盖在 z-index:940 的右栏上（看上去右栏一片雾、字看不清）。
    (document.getElementById('main') || document.body).appendChild(scrim);

    fab.addEventListener('click', () => setRailOpen(true));
    scrim.addEventListener('click', () => setRailOpen(false));

    const close = document.createElement('button');
    close.id = 'btn-rail-close';
    close.type = 'button';
    close.className = 'rail-close';
    close.title = '收起右栏';
    close.setAttribute('aria-label', '收起右栏');
    close.innerHTML = ic('x');
    close.addEventListener('click', () => setRailOpen(false));
    (document.getElementById('main') || document.body).appendChild(close);
  }
  if (document.body.getAttribute('data-rail-bound')) return;
  document.body.setAttribute('data-rail-bound', '1');
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('rail-open')) setRailOpen(false);
  });
  // 切页时先收起：抽屉里是上一页的右栏
  document.addEventListener('ml:pagechange', () => setRailOpen(false));
}

/** 开/关窄屏右栏抽屉。桌面上没有这个入口，调用也不会产生副作用。 */
export function setRailOpen(on) {
  const open = !!on;
  document.body.classList.toggle('rail-open', open);
  const fab = document.getElementById('btn-rail');
  if (fab) fab.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    const rail = document.querySelector('.page.active .page-side') ||
      document.querySelector('.page.active .chat-right') ||
      document.querySelector('.chat-right');
    if (rail && typeof rail.scrollIntoView === 'function') rail.scrollTop = 0;
  }
}
