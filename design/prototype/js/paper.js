/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · paper.js（论文工坊 7 步：选题→检索→大纲→写作→
 * 质量→审稿→导出；含导出 Word / 回流知识库）
 * ═══════════════════════════════════════════════════════════════ */
import { esc, $id, toast, renderMarkdown, jget, jpost, psCard, S, trapFocus } from './core.js';
import { confirmDialog } from './dialog.js';
import { skRows } from './skeleton.js';
import { ic } from './icons.js';
import { linkItem, unlinkItem } from './project.js';
// 2026-11-13（P2-2a）：每步留快照 + 版本差异对比
import { snapshotAll, versionCount, openVersions, clearVersions } from './paper-vers.js';
// 2026-11-14 P2-7：7 步生成进任务中心
import { startTask } from './tasks.js';
// 2026-11-14 P2-2b：引用审计 / 图件插入
import { openCitePanel } from './paper-cite.js';
import { openFigPanel } from './paper-figs.js';

export const PAPER_STAGES = ['topic', 'search', 'outline', 'write', 'quality', 'review', 'export'];
export const PAPER_LABELS = {
  topic: '选题设定', search: '文献检索', outline: '大纲生成', write: '逐章写作',
  quality: '质量巡检', review: '模拟审稿', export: '导出',
};
export let curPaper = null;
export let curStage = 'topic';
let _paperAbort = null;
let _paperMode = 'view';
let _paperDataOpen = false;   // write 步「实验数据」面板展开态
let pError = '';

function lastDoneStage(stages) {
  for (let i = PAPER_STAGES.length - 1; i >= 0; i--) {
    const s = stages[PAPER_STAGES[i]];
    if (s && s.status === 'done') return PAPER_STAGES[i];
  }
  return null;
}
function firstPendingStage(stages) {
  for (const s of PAPER_STAGES) {
    const st = stages[s];
    if (!st || st.status !== 'done') return s;
  }
  return 'export';
}

/* ── 课题列表（2026-11-13 P1-3 论文左列信息质量）────────────────
   原先三处硬伤：① 标题 esc().slice(0,18) 在 JS 里硬截断，长标题只剩「钙钛矿
   稳定性双通道验…」，两篇相近的课题分不出来；② ✕ 是绝对定位的 12px span，
   命中区只有约 8×14，问号标题折行会被压住；③ 刻度写「29% + 阶段名」，
   读不出是"已到这一步"还是"正在跑这一步"。
   现在：标题交给 CSS 两行 line-clamp（不丢字），删除键固定 28×28 命中区
   钉在右上角，刻度写成「已到「文献检索」· 29%」，并支持按标题搜索、
   按 updated_at 排序（/api/papers 每篇都带 updated_at）。 */
let _papers = [];
let _paperQuery = '';
let _paperSort = 'updated';   // updated：更新时间新→旧；title：标题

function _paperDay(p) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((p && p.updated_at) || '');
  return m ? m[2] + '-' + m[3] : '';
}

function paperStatusText(p) {
  const pct = (p && p.progress && p.progress.pct) || 0;
  if (pct >= 100) return PAPER_STAGES.length + ' 步已完成';
  const last = lastDoneStage((p && p.stages) || {});
  if (!last) return '未开始';
  return '已到「' + (PAPER_LABELS[last] || last) + '」';
}

function _paperHit(p, q) {
  if (!q) return true;
  return ((p.title || '') + ' ' + (p.topic || '')).toLowerCase().indexOf(q) >= 0;
}

export function renderPaperList() {
  const el = $id('paper-list');
  if (!el) return;
  const cnt = $id('paper-count');
  const q = _paperQuery.trim().toLowerCase();
  const list = _papers.filter(p => _paperHit(p, q)).slice().sort((a, b) => {
    if (_paperSort === 'title') {
      return String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN');
    }
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  });
  if (cnt) cnt.textContent = q ? list.length + '/' + _papers.length : String(_papers.length);
  if (!list.length) {
    el.innerHTML = '<div class="paper-empty">' + (q
      ? '没有匹配「' + esc(_paperQuery.trim()) + '」的课题'
      : '还没有课题，点右上角「新建论文课题」开始 ' + PAPER_STAGES.length + ' 步论文之旅') + '</div>';
    return;
  }
  el.innerHTML = list.map(p => {
    const active = curPaper && p.id === curPaper.id;
    const pct = Math.max(0, Math.min(100, (p.progress && p.progress.pct) || 0));
    const day = _paperDay(p);
    const tip = '更新于 ' + ((p.updated_at || '—')) + (p.topic ? '\n主题：' + p.topic : '');
    return '<div class="kb-item paper-item' + (active ? ' active' : '') + '" data-pid="' + esc(p.id) + '"'
      + ' role="option" aria-selected="' + (active ? 'true' : 'false') + '" tabindex="0"'
      + ' title="' + esc(tip) + '">'
      + '<div class="k-name">' + esc(p.title || '未命名课题') + '</div>'
      + '<div class="k-meta"><span class="pm-stage">' + esc(paperStatusText(p)) + '</span>'
      + '<span class="pm-pct">' + pct + '%</span>'
      + (day ? '<span class="pm-day">' + day + '</span>' : '') + '</div>'
      + '<div class="paper-track"><i style="width:' + pct + '%"></i></div>'
      + '<button type="button" class="paper-del" data-pid="' + esc(p.id) + '"'
      + ' data-title="' + esc(p.title || '') + '" title="删除课题"'
      + ' aria-label="删除课题「' + esc(p.title || '') + '」">' + ic('x') + '</button>'
      + '</div>';
  }).join('');
  el.querySelectorAll('.paper-item').forEach(item => {
    const pick = () => selectPaper(item.dataset.pid);
    item.onclick = (e) => { if (e.target.closest('.paper-del')) return; pick(); };
    item.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
    };
  });
  el.querySelectorAll('.paper-del').forEach(b => {
    b.onclick = (e) => {
      e.stopPropagation();
      delPaper(b.dataset.pid, b.dataset.title);
    };
  });
}

export async function loadPapers() {
  const el = $id('paper-list');
  if (!el) return;
  el.innerHTML = skRows(8);
  const d = await jget('/api/papers');
  if (!d || !d.papers) {
    el.innerHTML = '<div class="paper-empty" style="color:var(--ml-danger)">课题列表加载失败</div>'
      + '<div style="text-align:center"><button class="btn btn-ghost btn-sm" id="btn-paper-retry">重试</button></div>';
    const rb = $id('btn-paper-retry'); if (rb) rb.onclick = () => loadPapers();
    return;
  }
  _papers = d.papers;
  renderPaperList();
  // 列表加载完成后同步一次步骤条：没有 curPaper 时它显示空态指引，
  // 有 curPaper 时按真实 stages 重画（原先内联演示层会在这里塞 7 个假步骤）
  renderPaperSteps();
  // 同一时刻把主面板也刷一次：否则 index.html 里那段静态占位文案会一直挂着，
  // 和顶部提示条重复（P2-9 空态整理）
  if (!curPaper) renderPaperPanel();
}

export function createPaper() {
  const m = document.getElementById('paper-modal');
  if (m) { m.classList.add('show'); const t = document.getElementById('paper-title'); if (t) t.focus(); }
}

export function bindPaperUI() {
  // 左列搜索 + 排序（P1-3）：只重绘本地缓存，不打接口
  const search = $id('paper-search');
  if (search) {
    search.value = _paperQuery;
    search.oninput = () => { _paperQuery = search.value; renderPaperList(); };
    search.onkeydown = (e) => {
      if (e.key === 'Escape' && search.value) {
        e.stopPropagation();
        search.value = ''; _paperQuery = ''; renderPaperList();
      }
    };
  }
  const sortBtn = $id('paper-sort');
  if (sortBtn) {
    const paintSort = () => {
      const byTime = _paperSort === 'updated';
      sortBtn.textContent = byTime ? '更新' : '标题';
      const label = '当前排序：' + (byTime ? '按更新时间（新→旧）' : '按标题') + '，点击切换';
      sortBtn.title = label;
      sortBtn.setAttribute('aria-label', label);
    };
    paintSort();
    sortBtn.onclick = () => {
      _paperSort = _paperSort === 'updated' ? 'title' : 'updated';
      paintSort();
      renderPaperList();
    };
  }
  const cancelBtn = document.getElementById('btn-paper-cancel');
  if (cancelBtn) cancelBtn.onclick = () => { const m = document.getElementById('paper-modal'); if (m) m.classList.remove('show'); };
  const createBtn = document.getElementById('btn-paper-create');
  if (createBtn) createBtn.onclick = async () => {
    const title = document.getElementById('paper-title').value.trim();
    if (!title) { document.getElementById('paper-title').focus(); return; }
    const topic = document.getElementById('paper-topic').value.trim();
    const d = await jpost('/api/papers', { title: title, topic: topic || title, paper_type: 'research' });
    if (d && d.id) {
      const m = document.getElementById('paper-modal'); if (m) m.classList.remove('show');
      document.getElementById('paper-title').value = '';
      document.getElementById('paper-topic').value = '';
      await loadPapers(); selectPaper(d.id); toast('课题已创建，从选题设定开始', 'ok');
      linkItem('paper', { id: d.id, title: title });   // 归入当前课题（无课题则静默跳过）
    } else toast('创建失败：' + ((d && d.detail) || ''), 'err');
  };
  const modal = document.getElementById('paper-modal');
  if (modal) modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); };
}

export async function selectPaper(id) {
  const d = await jget('/api/papers/' + id);
  if (!d || !d.id) { toast('课题不存在', 'err'); return; }
  curPaper = d;
  curStage = firstPendingStage(d.stages) || 'export';
  _paperMode = 'view';
  snapshotAll(d);   // 内容一落库就留一版，重复刷新不会灌重复版本
  renderPaperSteps();
  renderPaperPanel();
  fillPaperProgress();
  renderPaperList();   // 只刷新选中态，不重新拉整张列表
}

export function renderPaperSteps() {
  const el = $id('stepbar');
  if (!el) return;
  if (!curPaper) {
    // 没选课题时不再留空条：给一句真实指引（原先这里由内联演示层塞 7 个假步骤，
    // 还硬写死第 4 步 active / 前 3 步 done，会让用户误以为已经有进度）
    el.innerHTML = '<div class="stepbar-empty">未选择课题'
      + '<span class="sbe-note">从左侧列表选一个，或用右上「新建论文课题」</span></div>';
    return;
  }
  const st = curPaper.stages || {};
  el.innerHTML = PAPER_STAGES.map((s, i) => {
    const stt = (st[s] && st[s].status) || 'pending';
    const cls = stt === 'done' ? 'done' : stt === 'running' ? 'active' : stt === 'error' ? 'error' : '';
    const num = stt === 'done' ? '✓' : i + 1;
    const isCur = s === curStage ? ' cur' : '';
    return (i ? '<span class="step-arrow">›</span>' : '') +
      '<div class="step ' + cls + isCur + '" data-stage="' + s + '" title="' + PAPER_LABELS[s] + '">' +
      '<span class="s-num">' + num + '</span>' + PAPER_LABELS[s] + '</div>';
  }).join('');
  el.querySelectorAll('.step').forEach(step => {
    step.onclick = () => viewStage(step.dataset.stage);
  });
}

export function viewStage(s) {
  if (!curPaper) return;
  curStage = s;
  renderPaperSteps();
  renderPaperPanel();
}

export function renderPaperPanel() {
  const panel = $id('paper-panel');
  if (!panel) return;
  if (!curPaper) {
    // 空面板给一条"看得见流程"的空态：7 个灰步骤告诉新手这篇论文会怎么走，
    // 比原来一句"← 选择左侧课题"更有信息量，也不再和顶部提示条重复。
    panel.innerHTML = '<div class="pp-empty">'
      + '<div class="ppe-t">还没有选中课题</div>'
      + '<div class="ppe-h">在左侧点一个课题就开始；7 步进度、正文、引用与导出都在这一块完成。</div>'
      + '<div class="ppe-flow">' + PAPER_STAGES.map((s, i) =>
        '<span class="ppe-step"><i>' + (i + 1) + '</i>' + PAPER_LABELS[s] + '</span>').join('') + '</div>'
      + '</div>';
    return;
  }
  const st = (curPaper.stages && curPaper.stages[curStage]) || {};
  const status = st.status || 'pending';
  const content = st.content || '';
  const statusText = { pending: '未开始', running: '生成中…', done: '已完成', error: '出错' }[status] || status;
  const isLast = curStage === 'export';
  const prev = PAPER_STAGES[PAPER_STAGES.indexOf(curStage) - 1];
  const prevDone = !prev || (curPaper.stages[prev] && curPaper.stages[prev].status === 'done');
  const vers = versionCount(curPaper.id, curStage);

  panel.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">' +
      '<div style="display:flex;align-items:center;gap:10px">' +
        '<span style="font-weight:700;font-size:14px">' + PAPER_LABELS[curStage] + '</span>' +
        '<span class="tag" id="p-status" style="' + (status === 'done' ? 'color:var(--ml-ok)' : status === 'error' ? 'color:var(--ml-danger)' : status === 'running' ? 'color:var(--ml-warn)' : 'color:var(--ml-text-faint)') + '">' + statusText + '</span>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        (content ? '<button class="btn btn-ghost btn-sm" id="btn-p-mode">' + (_paperMode === 'edit' ? '查看' : '编辑') + '</button>' : '') +
        (vers ? '<button class="btn btn-ghost btn-sm" id="btn-p-ver" title="这一步留了 ' + vers + ' 个历史版本：可逐行对比差异，也可恢复旧版">版本 ' + vers + '</button>' : '') +
        '<button class="btn btn-ghost btn-sm" id="btn-p-save">保存编辑</button>' +
        (curStage === 'write' ? '<button class="btn btn-ghost btn-sm" id="btn-p-data" title="录入/导入实验数据：必须标注拟议或实测，AI 不得编造数据冒充实验结果">实验数据' + ((curPaper.data && curPaper.data.status === 'measured') ? ' <span style="color:var(--ml-ok)">●实测</span>' : (curPaper.data ? ' <span style="color:var(--ml-warn)">●拟议</span>' : '')) + '</button>' : '') +
        (curStage === 'write' ? '<button class="btn btn-ghost btn-sm" id="btn-p-cite" title="核对正文 [n] 与引用白名单：越界、未引用、重复编号、缺字段">引用审计</button>' : '') +
        ((curStage === 'write' || curStage === 'export') ? '<button class="btn btn-ghost btn-sm" id="btn-p-fig" title="列出/生成论文图件，可一键插入写作步">图件</button>' : '') +
        (!isLast ? '<button class="btn btn-primary btn-sm" id="btn-p-run" ' + (prevDone ? '' : 'disabled title="先完成上一步"') + ' style="' + (prevDone ? '' : 'opacity:.45;cursor:not-allowed') + '">' + (prevDone ? (status === 'done' ? '重新生成' : '生成') : '先完成上一步') + '</button>' : '') +
        '<button class="btn btn-ghost btn-sm" id="btn-p-cancel" style="display:none">停止</button>' +
        '<button class="btn btn-ghost btn-sm" id="btn-p-word" title="按设置页默认格式导出成稿（docx/tex/md）">导出成稿</button>' +
        '<button class="btn btn-ghost btn-sm" id="btn-p-tokb" title="把成稿回流到知识库">回流知识库</button>' +
      '</div>' +
    '</div>' +
    (prev && !prevDone ? '<div style="font-size:12px;color:var(--ml-warn);margin-bottom:10px">前置步骤「' + PAPER_LABELS[prev] + '」未完成，请先完成上一步</div>' : '') +
    (curStage === 'search' ? _renderRefCards() : '') +
    (curStage === 'write' ? _renderDataBlock() : '') +
    '<div style="flex:1;min-height:0;display:flex;flex-direction:column">' +
      '<div style="font-size:12px;color:var(--ml-text-faint);margin-bottom:6px" id="p-gen-label"></div>' +
      '<div id="p-stream" style="display:none;font-size:13px;line-height:1.7;white-space:pre-wrap;color:var(--ml-text);max-height:45%;overflow-y:auto;background:var(--ml-card-deep);border:1px solid var(--ml-card-border);border-radius:var(--radius-l);padding:12px;margin-bottom:10px"></div>' +
      '<div id="p-view" style="' + (_paperMode === 'edit' ? 'display:none' : '') + ';flex:1;min-height:200px;overflow-y:auto;border:1px solid var(--ml-card-border);border-radius:10px;padding:13px;color:var(--ml-text);font-size:13px;line-height:1.75;background:var(--ml-input-bg)">' + (content ? renderMarkdown(content) : '<span style="color:var(--ml-text-faint)">（该步骤暂无内容，点击「▶ 生成」或「保存编辑」开始）</span>') + '</div>' +
      '<textarea id="p-editor" spellcheck="false" style="' + (_paperMode === 'edit' ? '' : 'display:none') + ';flex:1;min-height:200px;background:transparent;border:1px solid var(--ml-card-border);border-radius:10px;padding:13px;color:var(--ml-text);font:13px/1.7 Consolas,Menlo,monospace;resize:none;outline:none">' + esc(content) + '</textarea>' +
    '</div>';

  // 绑定按钮
  const modeBtn = $id('btn-p-mode'); if (modeBtn) modeBtn.onclick = () => { _paperMode = _paperMode === 'edit' ? 'view' : 'edit'; renderPaperPanel(); };
  const saveBtn = $id('btn-p-save'); if (saveBtn) saveBtn.onclick = () => savePaperStep();
  const verBtn = $id('btn-p-ver'); if (verBtn) verBtn.onclick = () => openVersions({
    pid: curPaper.id,
    stage: curStage,
    stageLabel: PAPER_LABELS[curStage],
    current: (curPaper.stages && curPaper.stages[curStage] && curPaper.stages[curStage].content) || '',
    trapFocus,
    restore: async (content) => {
      const d = await jpost('/api/papers/' + curPaper.id + '/save', { stage: curStage, content });
      if (d && d.ok) {
        toast('已恢复「' + PAPER_LABELS[curStage] + '」的旧版本', 'ok');
        await selectPaper(curPaper.id);
      } else {
        toast('恢复失败', 'err');
      }
    },
  });
  const dataBtn = $id('btn-p-data'); if (dataBtn) dataBtn.onclick = () => { _paperDataOpen = !_paperDataOpen; renderPaperPanel(); };
  const citeBtn = $id('btn-p-cite');
  if (citeBtn) citeBtn.onclick = () => openCitePanel(curPaper);
  const figBtn = $id('btn-p-fig');
  if (figBtn) figBtn.onclick = () => openFigPanel(curPaper, () => { selectPaper(curPaper.id).catch(() => {}); });
  const dataTpl = $id('btn-p-data-tpl'); if (dataTpl) dataTpl.onclick = () => { const ta = $id('p-data-tables'); if (ta) ta.value = JSON.stringify([{ name: 'Table 1', caption: '', rows: [[]] }], null, 2); };
  const dataSave = $id('btn-p-data-save'); if (dataSave) dataSave.onclick = () => savePaperData();
  const runBtn = $id('btn-p-run'); if (runBtn && prevDone) runBtn.onclick = () => runPaperStep(curStage);
  const cancelBtn = $id('btn-p-cancel'); if (cancelBtn) cancelBtn.onclick = () => cancelPaperRun();
  const wordBtn = $id('btn-p-word'); if (wordBtn) wordBtn.onclick = () => exportPaper();
  const tokbBtn = $id('btn-p-tokb'); if (tokbBtn) tokbBtn.onclick = () => toKb();

  // 检索步的文献卡片：绑定「找 OA 全文」按钮
  document.querySelectorAll('[data-oa-resolve]').forEach(b => {
    b.onclick = (e) => { e.preventDefault(); resolveRefOa(b, Number(b.dataset.oaResolve)); };
  });
}

/* ══════════════════════════════════════════════════════════
 * 检索步 · 文献卡片区
 *
 * 为什么要有：检索步只产出**题录**（题名/作者/DOI），写作时需要的是
 * **正文** —— 引言要写别人的结论、方法要引用具体做法，只有题录的话
 * LLM 只能编。所以每条文献给一个「找 OA 全文」入口：
 *   点一下 → Unpaywall 按 DOI 解析合法开放获取版本 → 抓正文 → 索引进知识库
 * 之后写作时 RAG 就能检索到这篇的正文。
 *
 * 合规：只取合法 OA 版本（作者自存/机构库/预印本），不碰付费墙。
 * 抓不到就如实说明，不编造正文。
 * ══════════════════════════════════════════════════════════ */
function _renderRefCards() {
  const st = (curPaper && curPaper.stages && curPaper.stages.search) || {};
  const refs = st.refs || [];
  if (!refs.length) return '';

  const hasText = refs.filter(r => (r.text || '').trim()).length;

  let html = '<div class="p-refs">' +
    '<div class="p-refs-head">' +
      '<b>核验文献 ' + refs.length + ' 条</b>' +
      (hasText ? '<span class="p-refs-ok">其中 ' + hasText + ' 条已抓到正文</span>'
               : '<span class="p-refs-tip">点击「找 OA 全文」可把正文抓下来并入库，写作时就能引用原文</span>') +
    '</div>' +
    '<div class="p-refs-list">' +
    refs.map((r, i) => {
      const idx = r.index || (i + 1);
      const gotText = (r.text || '').trim();
      const doi = (r.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
      return '<div class="p-ref" data-refi="' + i + '">' +
        '<span class="p-ref-i">' + idx + '</span>' +
        '<div class="p-ref-main">' +
          '<div class="p-ref-t">' + esc(r.title || '（无题名）') + '</div>' +
          '<div class="p-ref-m">' +
            (r.authors ? '<span title="' + esc(r.authors) + '">' + esc(String(r.authors).slice(0, 52)) + '</span>' : '') +
            (r.year ? '<span>' + esc(r.year) + '</span>' : '') +
            (r.source ? '<span>' + esc(String(r.source).slice(0, 34)) + '</span>' : '') +
            (doi ? '<span class="p-ref-doi mono">' + esc(doi) + '</span>' : '') +
          '</div>' +
          (gotText ? '<div class="p-ref-have">已抓到正文 ' + (r.text_chars || gotText.length) + ' 字' +
            (r.resolved_via ? '（' + esc(r.resolved_via) + '）' : '') + '</div>' : '') +
        '</div>' +
        '<div class="p-ref-acts">' +
          (doi
            ? '<button class="p-ref-act' + (gotText ? ' done' : '') + '" data-oa-resolve="' + i + '" ' +
              'title="按 DOI 查询合法开放获取版本（Unpaywall），抓到正文后自动索引进知识库">' +
              (gotText ? '重新抓取' : '找 OA 全文') + '</button>'
            : '<span class="p-ref-act dead" title="该条没有 DOI，无法自动解析开放版本">无 DOI</span>') +
          (r.oa_url ? '<a class="p-ref-act" href="' + esc(r.oa_url) + '" target="_blank" rel="noopener" title="打开已知 OA 链接">OA 链接 ↗</a>' : '') +
        '</div>' +
        '<div class="p-ref-msg" id="p-ref-msg-' + i + '"></div>' +
      '</div>';
    }).join('') +
    '</div></div>';
  return html;
}

/** 解析并抓取某条文献的 OA 全文，可选索引进知识库。 */
async function resolveRefOa(btn, idx) {
  const st = (curPaper && curPaper.stages && curPaper.stages.search) || {};
  const refs = st.refs || [];
  const ref = refs[idx];
  if (!ref) return;

  const msgEl = $id('p-ref-msg-' + idx);
  const doi = (ref.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  if (!doi) {
    if (msgEl) msgEl.textContent = '该条没有 DOI，无法自动解析开放版本';
    return;
  }

  const old = btn.textContent;
  btn.textContent = '解析中…';
  btn.disabled = true;
  if (msgEl) msgEl.className = 'p-ref-msg busy';

  // 有激活知识库就直接入库 —— 抓下来的正文只有进了 RAG 才能被写作引用
  const kb = (S.kb && S.kb.name) || '';

  try {
    const r = await jpost('/api/web/resolve-oa', {
      doi: doi,
      title: ref.title || '',
      authors: ref.authors || '',
      year: ref.year || '',
      fetch: true,
      kb: kb,
    });

    if (r && r.ok && r.text) {
      // 回写到 refs，下次打开面板仍能看到「已抓到正文」
      ref.text = r.text;
      ref.text_chars = r.text_chars;
      ref.resolved_via = r.resolved_via || '';
      ref.oa_url = r.oa_url || ref.oa_url;
      // 存回后端（保存该步内容以带上更新后的 refs）
      try {
        await jpost('/api/papers/' + curPaper.id + '/save', {
          stage: 'search',
          content: st.content || '',
          refs: refs,
        });
      } catch (e) { /* 保存失败不阻塞提示 */ }

      if (msgEl) {
        msgEl.className = 'p-ref-msg ok';
        msgEl.textContent = (r.note || ('已抓取正文 ' + r.text_chars + ' 字'))
          + (kb ? '' : '（未入库：未选中知识库）');
      }
      toast(r.note || '已抓取正文', 'ok');
      renderPaperPanel();
    } else {
      if (msgEl) {
        msgEl.className = 'p-ref-msg bad';
        msgEl.textContent = (r && r.note) || '未找到开放获取版本';
      }
      btn.textContent = '找 OA 全文';
    }
  } catch (e) {
    if (msgEl) {
      msgEl.className = 'p-ref-msg bad';
      msgEl.textContent = '解析失败：' + (e.message || e);
    }
    btn.textContent = old;
  } finally {
    btn.disabled = false;
  }
}

/* write 步「实验数据」区块：摘要条（已存数据时常驻）+ 展开编辑器 */
function _renderDataBlock() {
  const d = (curPaper && curPaper.data) || null;
  let html = '';
  // 摘要条：已存数据时常驻显示（状态徽标 + notes + 表数 + 更新时间）
  if (d) {
    const measured = d.status === 'measured';
    const badge = measured
      ? '<span class="tag" style="color:var(--ml-ok)">● 实测数据</span>'
      : '<span class="tag" style="color:var(--ml-warn)">● 拟议数据（待实验确认）</span>';
    const tcount = Array.isArray(d.tables) ? d.tables.length : 0;
    const note = d.notes ? esc(d.notes) : '（无说明）';
    html += '<div style="display:flex;align-items:center;gap:10px;font-size:12px;color:var(--ml-text-faint);margin-bottom:8px;flex-wrap:wrap">' +
      badge +
      '<span style="flex:1;min-width:120px;color:var(--ml-text)">' + note + '</span>' +
      '<span>表 ' + tcount + ' 张</span>' +
      (d.updated_at ? '<span>更新于 ' + esc(d.updated_at) + '</span>' : '') +
      '</div>';
  }
  // 展开编辑器
  if (_paperDataOpen) {
    const status = (d && d.status) || 'proposed';
    const notes = (d && d.notes) || '';
    const tablesJson = (d && Array.isArray(d.tables) && d.tables.length) ? JSON.stringify(d.tables, null, 2) : '';
    html += '<div id="p-data-panel" style="border:1px solid var(--ml-card-border);border-radius:var(--radius-l);padding:12px;margin-bottom:10px;background:var(--ml-card-deep)">' +
      '<div style="font-size:12.5px;font-weight:700;margin-bottom:8px;color:var(--ml-text)">实验数据录入' +
        '<span style="font-weight:400;color:var(--ml-text-faint)">　学术诚信：请如实标注「拟议/实测」，AI 不会、也不得编造数据冒充实验结果</span>' +
      '</div>' +
      '<div style="margin-bottom:8px;font-size:12.5px;display:flex;gap:16px;flex-wrap:wrap">' +
        '<label style="cursor:pointer"><input type="radio" name="p-data-status" value="proposed"' + (status === 'proposed' ? ' checked' : '') + '> 拟议（待实验确认）</label>' +
        '<label style="cursor:pointer"><input type="radio" name="p-data-status" value="measured"' + (status === 'measured' ? ' checked' : '') + '> 实测数据</label>' +
      '</div>' +
      '<div style="font-size:12px;color:var(--ml-text-faint);margin-bottom:4px">数据来源 / 说明</div>' +
      '<textarea id="p-data-notes" spellcheck="false" placeholder="例：2026-10-11 在 SOFC 实验室测得；或拟议值仅用于方法演示" style="width:100%;min-height:48px;background:var(--ml-input-bg);border:1px solid var(--ml-card-border);border-radius:8px;padding:8px;color:var(--ml-text);font:12.5px/1.6 inherit;resize:vertical;outline:none">' + esc(notes) + '</textarea>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin:8px 0 4px">' +
        '<span style="font-size:12px;color:var(--ml-text-faint)">数据表（JSON，可选，数组）</span>' +
        '<button class="btn btn-ghost btn-sm" id="btn-p-data-tpl" style="padding:2px 8px;font-size:11px">载入模板</button>' +
      '</div>' +
      '<textarea id="p-data-tables" spellcheck="false" placeholder=\'[{"name":"Table 1","caption":"","rows":[[1,2],[3,4]]}]\' style="width:100%;min-height:80px;background:var(--ml-input-bg);border:1px solid var(--ml-card-border);border-radius:8px;padding:8px;color:var(--ml-text);font:12px/1.5 Consolas,Menlo,monospace;resize:vertical;outline:none">' + esc(tablesJson) + '</textarea>' +
      '<div style="margin-top:8px;text-align:right"><button class="btn btn-primary btn-sm" id="btn-p-data-save">保存数据</button></div>' +
    '</div>';
  }
  return html;
}

/* 保存实验数据：POST /api/papers/{pid}/data → 局部刷新 curPaper（保持当前步骤/展开态） */
export async function savePaperData() {
  if (!curPaper) return;
  const statusEl = document.querySelector('input[name="p-data-status"]:checked');
  const status = statusEl ? statusEl.value : 'proposed';
  const notes = ($id('p-data-notes') ? $id('p-data-notes').value : '');
  let tables = [];
  const tablesRaw = ($id('p-data-tables') ? $id('p-data-tables').value : '').trim();
  if (tablesRaw) {
    try {
      tables = JSON.parse(tablesRaw);
    } catch (e) {
      toast('数据表 JSON 格式错误：' + (e.message || e), 'err');
      return;
    }
    if (!Array.isArray(tables)) { toast('数据表 JSON 应为数组 [{...}]', 'err'); return; }
  }
  const d = await jpost('/api/papers/' + curPaper.id + '/data', { data: { status: status, notes: notes, tables: tables } });
  if (d && d.ok) {
    toast('实验数据已保存（' + (status === 'measured' ? '实测' : '拟议') + '）', 'ok');
    const fresh = await jget('/api/papers/' + curPaper.id);
    if (fresh && fresh.id) curPaper = fresh;
    renderPaperPanel();
  } else {
    toast('保存失败：' + ((d && d.detail) || ''), 'err');
  }
}

export async function runPaperStep(stage) {
  if (!curPaper) return;
  const btn = $id('btn-p-run');
  if (btn) { btn.disabled = true; btn.textContent = '生成中…'; }
  const cancelBtn = $id('btn-p-cancel');
  if (cancelBtn) { cancelBtn.style.display = ''; cancelBtn.disabled = false; }
  const statusEl = $id('p-status');
  if (statusEl) { statusEl.textContent = '生成中…'; statusEl.style.color = 'var(--ml-warn)'; }
  const streamEl = $id('p-stream');
  if (streamEl) { streamEl.style.display = 'block'; streamEl.textContent = ''; }
  const genLabel = $id('p-gen-label');
  if (genLabel) genLabel.textContent = stage === 'quality' ? '● 本地规则巡检中…' : '● 正在生成（AI 流式输出）…';
  pError = '';
  let cancelled = false;
  const task = startTask({
    kind: 'paper',
    title: '论文生成 · ' + ((curPaper && curPaper.title) || '未命名') + ' · ' + (PAPER_LABELS[stage] || stage),
    detail: stage === 'quality' ? '本地规则巡检…' : '等待模型首个输出…',
    page: 'paper',
  });
  let _lastLen = 0;
  _paperAbort = new AbortController();
  try {
    const res = await fetch('/api/papers/' + curPaper.id + '/run/' + stage, { method: 'POST', signal: _paperAbort.signal });
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const frames = buf.split('\n\n');
      buf = frames.pop();
      for (const f of frames) {
        if (!f.startsWith('data: ')) continue;
        let d; try { d = JSON.parse(f.slice(6)); } catch (_) { continue; }
        handlePaperEvent(d);
      }
      // 每 200 字刷一次，别把任务面板打成高频重排
      const nowLen = (streamEl && streamEl.textContent) ? streamEl.textContent.length : 0;
      if (nowLen - _lastLen >= 200) { _lastLen = nowLen; task.update('已输出 ' + nowLen + ' 字…'); }
    }
  } catch (e) {
    if (e && e.name === 'AbortError') { cancelled = true; if (genLabel) genLabel.textContent = '✕ 已取消生成'; }
    else if (genLabel) genLabel.textContent = '生成中断：' + (e.message || e);
  }
  _paperAbort = null;
  if (cancelled) task.cancel('已手动取消（已生成的部分保留）');
  else if (pError) task.fail(pError);
  else task.done(stage === 'export' ? '导出完成' : '「' + (PAPER_LABELS[stage] || stage) + '」已完成');
  if (cancelBtn) cancelBtn.style.display = 'none';
  if (!cancelled && !pError) _paperMode = 'view';
  await selectPaper(curPaper.id);
  if (curStage === stage) renderPaperPanel();
  if (pError) toast('「' + PAPER_LABELS[stage] + '」失败：' + pError, 'err');
  else if (!cancelled) toast(stage === 'export' ? '导出完成' : '「' + PAPER_LABELS[stage] + '」已完成', 'ok');
}

export function cancelPaperRun() {
  const btn = $id('btn-p-cancel');
  if (btn) btn.disabled = true;
  if (_paperAbort) _paperAbort.abort();
}

export function handlePaperEvent(d) {
  switch (d.type) {
    case 'stream_text': {
      const el = $id('p-stream');
      if (el) el.textContent += (d.data && d.data.text) || '';
      break;
    }
    case 'stage_error':
      pError = (d.data && d.data.message) || '生成失败';
      { const g = $id('p-gen-label'); if (g) g.textContent = '✕ ' + pError; }
      break;
    case 'error':
      pError = (d.data && d.data.message) || '未知错误';
      { const g = $id('p-gen-label'); if (g) g.textContent = '✕ ' + pError; }
      break;
    case 'done': {
      const r = d.data || {};
      const g = $id('p-gen-label');
      if (!r.ok) { pError = r.error || '前置未完成'; if (g) g.textContent = '✕ ' + pError; }
      else if (g) g.textContent = '✓ 生成完成';
      break;
    }
  }
}

export async function savePaperStep() {
  if (!curPaper) return;
  const content = $id('p-editor') ? $id('p-editor').value : '';
  const d = await jpost('/api/papers/' + curPaper.id + '/save', { stage: curStage, content: content });
  if (d && d.ok) {
    _paperMode = 'view';
    toast('已保存「' + PAPER_LABELS[curStage] + '」', 'ok');
    selectPaper(curPaper.id);
  } else toast('保存失败', 'err');
}

/* 导出成稿（不传 fmt → 走设置页默认导出格式；传 fmt 显式导出该格式）
   导出前先过质量门（GET /quality_gate）：分数过低/有严重问题时二次确认，
   确认则带 force=true 强行导出（后端不再带警告）。 */
export async function exportPaper(fmt, force) {
  if (!curPaper) return;

  // 质量门预检：仅在首次（非 force）时问一次
  if (!force) {
    let gate = null;
    try {
      gate = await jget('/api/papers/' + curPaper.id + '/quality_gate');
    } catch (_) { /* 门不可用不阻断导出 */ }
    if (gate && gate.checked && gate.passed === false) {
      const lines = [];
      (gate.reasons || []).forEach(r => lines.push('· ' + r));
      (gate.blocking || []).forEach(b => lines.push('  ' + b));
      const msg = '这篇论文尚未达到导出质量标准\n\n'
        + lines.join('\n')
        + '\n\n建议先执行「质量巡检」并按建议修订。';
      const ok = await confirmDialog({
        title: '还没达到导出质量标准',
        message: lines.join('\n') + '\n\n建议先跑一次「质量巡检」并按建议修订。仍要导出吗？',
        okText: '仍然导出',
        cancelText: '先去修订',
      });
      if (!ok) { toast('已取消导出', 'warn'); return; }
      force = true;
    }
  }

  const btn = $id('btn-p-word');
  if (btn) { btn.disabled = true; btn.textContent = '导出中…'; }
  try {
    const url = '/api/papers/' + curPaper.id + '/export' + (fmt ? '/' + fmt : '') + (force ? '?force=true' : '');
    const res = await fetch(url);
    if (!res.ok) { toast('导出失败（' + res.status + '）', 'err'); return; }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/);
    const safe = (curPaper.title || 'paper').replace(/[\\/:*?"<>|]/g, '_');
    const fname = m ? decodeURIComponent(m[1]) : (safe + '.' + (fmt || 'bin'));
    const url2 = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url2; a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url2);
    try {
      await jpost('/api/papers/' + curPaper.id + '/save', { stage: 'export', content: '已导出成稿：' + fname });
      await selectPaper(curPaper.id);
    } catch (_) { /* 标记失败不影响下载 */ }
    toast('已导出：' + fname, 'ok');
  } catch (e) {
    toast('导出失败：' + (e.message || e), 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '导出成稿'; }
  }
}

/* 回流知识库：POST /api/papers/{pid}/to_kb */
export async function toKb() {
  if (!curPaper) return;
  const btn = $id('btn-p-tokb');
  if (btn) { btn.disabled = true; btn.textContent = '回流中…'; }
  try {
    const d = await jpost('/api/papers/' + curPaper.id + '/to_kb', {});
    if (d && d.ok) {
      toast('已回流到知识库' + (d.kb_name ? '（' + d.kb_name + '）' : ''), 'ok');
    } else {
      toast('回流失败：' + ((d && d.detail) || '请先完成论文写作'), 'err');
    }
  } catch (e) {
    toast('回流失败：' + (e.message || e), 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '回流知识库'; }
  }
}

export async function delPaper(id, title) {
  const ok = await confirmDialog({
    title: '删除课题「' + (title || '') + '」？',
    message: '该课题的 7 步产物（检索结果、大纲、正文、质量报告、审稿意见、导出文件）会一起删除，无法恢复。',
    okText: '删除课题',
    danger: true,
  });
  if (!ok) return;
  let d = null;
  try {
    const res = await fetch('/api/papers/' + id, { method: 'DELETE' });
    d = await res.json().catch(() => null);
  } catch (e) { d = null; }
  if (!d || !d.ok) { toast('删除失败', 'err'); return; }
  // 2026-11-13：删掉当前课题时，步骤条必须同步回空态。
  // 原先只调 renderPaperPanel()，步骤条还挂着已删课题的进度（P1-2）。
  if (curPaper && curPaper.id === id) {
    curPaper = null; curStage = 'topic';
    renderPaperPanel();
    renderPaperSteps();
  }
  loadPapers();
  unlinkItem('paper', id);   // 资源没了，课题里也不该再挂着这条（否则课题页会出现幽灵条目）
  clearVersions(id);         // 论文都删了，它的步骤快照也没意义了
  toast('课题已删除', 'ok');
}

/* 右侧论文进度环 */
export function fillPaperProgress() {
  const box = $id('ps-paper-progress');
  if (!box) return;
  if (!curPaper) { box.innerHTML = '<div style="font-size:12px;color:var(--ml-text-faint)">选择课题后显示进度</div>'; return; }
  const p = curPaper.progress || {};
  const st = curPaper.stages || {};
  const refs = (st.search && st.search.refs) || [];
  const qScore = (st.quality && st.quality.content) || '';
  const m = qScore.match(/质量评分：(\d+)\s*\/\s*100/);
  box.innerHTML =
    '<div style="display:flex;align-items:center;gap:12px;margin-bottom:6px">' +
      '<div style="position:relative;width:52px;height:52px">' +
        '<svg viewBox="0 0 36 36" style="width:52px;height:52px;transform:rotate(-90deg)">' +
        '<circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--ml-ring-track)" stroke-width="4"/>' +
        '<circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--ml-sky)" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + ((p.pct || 0) * 0.986) + ' 100"/>' +
        '</svg>' +
        '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:var(--ml-text)">' + (p.pct || 0) + '%</div>' +
      '</div>' +
      '<div style="font-size:12px;line-height:1.7">' +
        '<div>完成 <b style="color:var(--ml-sky)">' + (p.done || 0) + '</b> / ' + (p.total || 7) + ' 步</div>' +
        '<div>引用白名单 <b style="color:var(--ml-ok)">' + refs.length + '</b> 条</div>' +
        (m ? '<div>质量评分 <b style="color:' + (Number(m[1]) >= 80 ? 'var(--ml-ok)' : 'var(--ml-warn)') + '">' + m[1] + '</b> 分</div>' : '') +
      '</div>' +
    '</div>';
}
