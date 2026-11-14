/**
 * 文献详情页（P2-5 · 2026-11-14）
 *
 * 知识库此前只有一个「精读」抽屉：能看到全文，但看不到题录、不知道这篇
 * 文献被哪些会话/论文引用过，也没法把它挂进某个课题或加进论文的引用
 * 白名单。综述写作恰恰需要这三件事，所以这里补一个二级页面。
 *
 * 数据来源与边界：
 *   · 题录/摘要：后端没有字段（只有 source + path + chunks），因此从正文
 *     头部启发式识别 DOI/年份，识别不出就留空；用户手填的部分存
 *     localStorage('ml-doc-meta')，键 <kb>::<docId>，不动后端 schema。
 *   · 被引用处：按需扫描（点按钮才发请求）。论文扫 7 步正文 + refs，
 *     会话扫最近 60 场对话的消息；都只做子串匹配，不做语义检索。
 *   · 加入论文白名单：写论文检索步的 refs（content 传空串，后端只在
 *     非空时覆盖正文，所以不会把已有检索结果冲掉）。
 */
import { esc, $id, toast, jget, jpost, S } from './core.js';
import { openMenu } from './menu.js';
import { linkItem, currentProject } from './project.js';

const META_KEY = 'ml-doc-meta';
const IC_BOOK = '<svg viewBox="0 0 24 24"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';

let _cur = null;        // {docId, kb, title, raw, source, path, chunks}
let _meta = {};         // 当前文献的题录/摘要
let _citeSeq = 0;

function _readStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(META_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (e) { return {}; }
}

function _writeStore(all) {
  try { localStorage.setItem(META_KEY, JSON.stringify(all)); } catch (e) { /* 配额满就放弃 */ }
}

function _mkey(kb, docId) { return String(kb || '') + '::' + String(docId); }

function _getMeta(kb, docId) {
  const all = _readStore();
  const m = all[_mkey(kb, docId)];
  return m && typeof m === 'object' ? m : {};
}

function _saveMeta(kb, docId, patch) {
  const all = _readStore();
  const key = _mkey(kb, docId);
  all[key] = Object.assign({}, (all[key] && typeof all[key] === 'object') ? all[key] : {}, patch);
  _writeStore(all);
}

function _fileBase(raw) {
  return String(raw || '').split(/[\\/]/).pop() || '';
}

/** 从正文头部猜 DOI / 年份 / 摘要。猜不到就返回空字符串，不编。 */
function _guess(chunks, raw) {
  const head = chunks.slice(0, 4).map(c => c.text || '').join('\n');
  const doiM = head.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
  const doi = doiM ? doiM[0].replace(/[.,;]$/, '') : '';
  // 文件名里的 `_2024_` 比正文里随便一个 4 位数更可信
  const ym = _fileBase(raw).match(/_(19|20)\d{2}_?/) || head.match(/\b(19|20)\d{2}\b/);
  const year = ym ? ym[0].replace(/_/g, '') : '';
  let abstract = '';
  const am = head.match(/(?:^|\n)\s*(?:[A-Z]{0,4}\s*)?(?:ABSTRACT|Abstract|摘\s*要)\s*[:：]?\s*([\s\S]{60,1400}?)(?=\n\s*\n|\n\s*(?:Keywords|KEYWORDS|关键词)\b|\n\s*1[.、]\s|\n\s*(?:INTRODUCTION|Introduction|引\s*言))/);
  if (am) abstract = am[1].replace(/\s+/g, ' ').trim();
  if (!abstract) {
    const t = (chunks[0] && chunks[0].text) || '';
    if (t.length > 120) abstract = t.replace(/\s+/g, ' ').slice(0, 420).trim();
  }
  return { doi, year, abstract };
}

/** 关键字高亮（先转义再切，避免 XSS）。 */
function _hl(text, q) {
  const s = String(text || '');
  if (!q) return esc(s);
  const lower = s.toLowerCase();
  const needle = q.toLowerCase();
  let out = '';
  let i = 0;
  while (true) {
    const at = lower.indexOf(needle, i);
    if (at < 0) { out += esc(s.slice(i)); break; }
    out += esc(s.slice(i, at)) + '<mark>' + esc(s.slice(at, at + needle.length)) + '</mark>';
    i = at + needle.length;
  }
  return out;
}

export function docPageOpen() {
  const page = $id('kb-doc-page');
  return !!(page && !page.hasAttribute('hidden'));
}

/** 打开二级页：加载全文 + 题录 + 摘要，渲染左右两栏。 */
export async function openDocPage(docId, title, rawName) {
  const page = $id('kb-doc-page');
  const grid = document.querySelector('#page-kb .kb-grid');
  if (!page) return;
  if (!S.kb || !S.kb.name) { toast('请先选择知识库', 'warn'); return; }

  page.removeAttribute('hidden');
  if (grid) grid.style.display = 'none';
  const titleEl = $id('kd-title');
  const subEl = $id('kd-sub');
  if (titleEl) titleEl.textContent = title || '文献';
  if (subEl) subEl.textContent = '加载中…';
  if ($id('kd-chunks')) $id('kd-chunks').innerHTML = '<div class="kd-loading">加载全文…</div>';
  if ($id('kd-cites')) $id('kd-cites').innerHTML = '';
  if ($id('kd-cite-stat')) $id('kd-cite-stat').textContent = '尚未扫描';

  try {
    const d = await jget('/api/kb/' + encodeURIComponent(S.kb.name) + '/documents/' + encodeURIComponent(docId));
    if (!d) throw new Error('无返回');
    _cur = {
      docId: String(docId),
      kb: S.kb.name,
      title: title || _fileBase(d.source),
      raw: rawName || d.source || '',
      source: d.source || '',
      path: d.path || '',
      chunks: (d.chunks || []).slice().sort((a, b) => (a.chunk_idx || 0) - (b.chunk_idx || 0)),
    };
  } catch (e) {
    if (subEl) subEl.textContent = '';
    if ($id('kd-chunks')) {
      $id('kd-chunks').innerHTML = '<div class="kd-loading" style="color:var(--ml-danger)">加载失败：' + esc(e.message || e) + '</div>';
    }
    return;
  }

  _meta = _getMeta(_cur.kb, _cur.docId);
  const guess = _guess(_cur.chunks, _cur.raw);
  if (subEl) {
    const parts = [_cur.chunks.length + ' 分块'];
    if (_cur.path) parts.push(_cur.path);
    parts.push('知识库「' + _cur.kb + '」');
    subEl.textContent = parts.join(' · ');
  }
  const doiEl = $id('kd-doi'), yearEl = $id('kd-year'), journalEl = $id('kd-journal'), auEl = $id('kd-authors');
  if (doiEl) doiEl.value = _meta.doi != null ? _meta.doi : guess.doi;
  if (yearEl) yearEl.value = _meta.year != null ? _meta.year : guess.year;
  if (journalEl) journalEl.value = _meta.journal || '';
  if (auEl) auEl.value = _meta.authors || '';
  const absEl = $id('kd-abstract');
  if (absEl) absEl.value = _meta.abstract != null ? _meta.abstract : guess.abstract;
  if ($id('kd-meta-msg')) {
    $id('kd-meta-msg').textContent = _meta.saved_at ? ('上次保存 ' + _meta.saved_at) : '未保存手填内容';
  }

  renderChunks('');
  bindDocPage();
  try { page.focus(); } catch (e) { /* ignore */ }
}

export function closeDocPage() {
  const page = $id('kb-doc-page');
  const grid = document.querySelector('#page-kb .kb-grid');
  if (page) page.setAttribute('hidden', '');
  if (grid) grid.style.display = '';
  _cur = null;
  const back = $id('kd-back');
  if (back) back.blur();
}

function _chunkRow(c, q) {
  const n = Number(c.chunk_idx) + 1;
  return '<div class="kd-chunk"><span class="kd-cn">#' + n + '</span>' +
    '<div class="kd-ct">' + _hl(c.text || '', q) + '</div></div>';
}

export function renderChunks(q) {
  const box = $id('kd-chunks');
  const stat = $id('kd-chunk-stat');
  if (!box || !_cur) return;
  const needle = String(q || '').trim();
  const list = needle
    ? _cur.chunks.filter(c => String(c.text || '').toLowerCase().includes(needle.toLowerCase()))
    : _cur.chunks;
  if (stat) {
    stat.textContent = needle
      ? (list.length + ' / ' + _cur.chunks.length + ' 命中「' + needle + '」')
      : (_cur.chunks.length + ' 个分块');
  }
  if (!list.length) {
    box.innerHTML = '<div class="kd-loading">没有匹配的分块</div>';
    return;
  }
  box.innerHTML = list.map(c => _chunkRow(c, needle)).join('');
}

/** 分块里找关键字时，命中片段可以直接复制出来给论文用。 */
function _bindChunks() {
  const input = $id('kd-chunk-filter');
  if (input && !input.getAttribute('data-bound')) {
    let t = null;
    input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => renderChunks(input.value), 220);
    });
    input.setAttribute('data-bound', '1');
  }
  const box = $id('kd-chunks');
  if (box && !box.getAttribute('data-bound')) {
    box.addEventListener('click', (ev) => {
      const row = ev.target.closest('.kd-chunk');
      if (!row) return;
      const text = row.querySelector('.kd-ct').textContent || '';
      const done = () => toast('已复制该分块', 'ok');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(() => toast('复制失败：浏览器拒绝访问剪贴板', 'err'));
        } else { toast('当前浏览器不支持剪贴板', 'err'); }
      } catch (e) { toast('复制失败：' + (e.message || e), 'err'); }
    });
    box.setAttribute('data-bound', '1');
    box.title = '点分块可复制正文';
  }
}

/* ── 题录与摘要：本地保存 ──────────────────────────────── */
function _bindMeta() {
  const save = $id('kd-meta-save');
  if (!save || save.getAttribute('data-bound')) return;
  save.onclick = () => {
    if (!_cur) return;
    const patch = {
      doi: ($id('kd-doi') || {}).value || '',
      journal: ($id('kd-journal') || {}).value || '',
      year: ($id('kd-year') || {}).value || '',
      authors: ($id('kd-authors') || {}).value || '',
      abstract: ($id('kd-abstract') || {}).value || '',
      saved_at: new Date().toLocaleString('zh-CN', { hour12: false }),
    };
    _saveMeta(_cur.kb, _cur.docId, patch);
    _meta = Object.assign({}, _meta, patch);
    if ($id('kd-meta-msg')) $id('kd-meta-msg').textContent = '已保存 ' + patch.saved_at;
    toast('题录与摘要已保存（本机）', 'ok');
  };
  save.setAttribute('data-bound', '1');
}

/* ── 加入当前课题 ──────────────────────────────────────── */
function _bindAddProject() {
  const btn = $id('kd-add-proj');
  if (!btn || btn.getAttribute('data-bound')) return;
  btn.onclick = () => {
    if (!_cur) return;
    const p = currentProject();
    if (!p) { toast('还没有当前课题，先在「课题」页新建一个', 'warn'); return; }
    linkItem('doc', { id: _cur.docId, title: _cur.title, kb: _cur.kb });
    toast('已加入课题「' + p.name + '」', 'ok');
  };
  btn.setAttribute('data-bound', '1');
}

/* ── 加入论文引用白名单 ────────────────────────────────── */
function _bindAddPaper() {
  const btn = $id('kd-add-paper');
  if (!btn || btn.getAttribute('data-bound')) return;
  btn.onclick = async () => {
    if (!_cur) return;
    let list = [];
    try {
      const d = await jget('/api/papers');
      list = (d && d.papers) || [];
    } catch (e) { toast('读取论文列表失败：' + (e.message || e), 'err'); return; }
    if (!list.length) { toast('还没有论文项目，先到论文工坊新建一篇', 'warn'); return; }
    openMenu(btn, list.slice(0, 12).map(p => {
      // progress 可能是 null / 字符串，别算出 NaN%
      const pct = Number(p.progress);
      const suffix = Number.isFinite(pct) ? '  ·  ' + Math.round(pct * 100) + '%' : '';
      return {
        label: (p.title || p.id) + suffix,
        icon: IC_BOOK,
        onSelect: () => { addToPaperWhite(p.id, p.title); },
      };
    }), { label: '把这篇文章加进哪篇论文的引用白名单' });
  };
  btn.setAttribute('data-bound', '1');
}

export async function addToPaperWhite(paperId, paperTitle) {
  if (!_cur) return;
  try {
    const p = await jget('/api/papers/' + encodeURIComponent(paperId));
    const st = (p && p.stages && p.stages.search) || {};
    const refs = Array.isArray(st.refs) ? st.refs.slice() : [];
    const doi = ($id('kd-doi') || {}).value || '';
    const title = _cur.title;
    const exists = refs.find(r => (doi && String(r.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') === doi) ||
      String(r.title || '').trim() === title.trim());
    if (exists) { toast('这篇文献已在该论文的白名单里', 'info'); return; }
    const ref = {
      index: refs.length + 1,
      title: title,
      authors: ($id('kd-authors') || {}).value || '',
      year: ($id('kd-year') || {}).value || '',
      source: '知识库 · ' + _cur.kb,
      doi: doi,
      kb: _cur.kb,
      doc_id: _cur.docId,
    };
    // content 传空串：后端只在非空时覆盖，因此不会冲掉已有的检索结果
    const r = await jpost('/api/papers/' + encodeURIComponent(paperId) + '/save', {
      stage: 'search', content: '', refs: refs.concat([ref]),
    });
    if (r && r.ok) {
      toast('已加入《' + (paperTitle || paperId) + '》的引用白名单（第 ' + ref.index + ' 条）', 'ok');
    } else {
      toast('加入失败：接口没有返回保存结果', 'err');
    }
  } catch (e) {
    toast('加入失败：' + (e.message || e), 'err');
  }
}

/* ── 被引用处扫描 ──────────────────────────────────────── */
function _needles() {
  if (!_cur) return [];
  const out = new Set();
  const doi = (($id('kd-doi') || {}).value || '').trim();
  if (doi) out.add(doi);
  if (_cur.title && _cur.title.length >= 6) out.add(_cur.title.trim());
  const base = _fileBase(_cur.raw).replace(/\.(pdf|md|txt|docx|csv|xlsx)$/i, '');
  if (base && base.length >= 8) out.add(base);
  return Array.from(out);
}

function _hitOf(text, needles) {
  const t = String(text || '');
  for (const n of needles) {
    if (!n) continue;
    const at = t.toLowerCase().indexOf(n.toLowerCase());
    if (at >= 0) return { needle: n, at: at };
  }
  return null;
}

function _snippet(text, at, len) {
  const start = Math.max(0, at - 40);
  return String(text || '').slice(start, start + (len || 160)).replace(/\s+/g, ' ');
}

async function _scanCitations() {
  const btn = $id('kd-cite-scan');
  const stat = $id('kd-cite-stat');
  const box = $id('kd-cites');
  if (!_cur || !box) return;
  const needles = _needles();
  if (!needles.length) { if (stat) stat.textContent = '缺少题名/DOI，无法扫描'; return; }
  const seq = ++_citeSeq;
  if (btn) btn.disabled = true;
  box.innerHTML = '';
  const found = { papers: [], sessions: [] };

  try {
    // 论文：只读 7 步正文 + refs
    let papers = [];
    try { const d = await jget('/api/papers'); papers = (d && d.papers) || []; } catch (e) { papers = []; }
    for (let i = 0; i < papers.length; i++) {
      if (seq !== _citeSeq) return;
      if (stat) stat.textContent = '扫描论文 ' + (i + 1) + '/' + papers.length + '…';
      const meta = papers[i];
      try {
        const p = await jget('/api/papers/' + encodeURIComponent(meta.id));
        const stages = (p && p.stages) || {};
        Object.keys(stages).forEach(k => {
          const s = stages[k] || {};
          const hit = _hitOf(String(s.content || ''), needles);
          let refHit = null;
          (Array.isArray(s.refs) ? s.refs : []).forEach(r => {
            if (refHit) return;
            const t = String(r.title || '') + ' ' + String(r.doi || '');
            if (_hitOf(t, needles)) refHit = r;
          });
          if (hit) found.papers.push({ id: meta.id, title: p.title || meta.title, stage: k, kind: '正文', snippet: _snippet(s.content, hit.at) });
          else if (refHit) found.papers.push({ id: meta.id, title: p.title || meta.title, stage: k, kind: '引用白名单', snippet: String(refHit.title || refHit.doi || '') });
        });
      } catch (e) { /* 单篇失败不影响整体 */ }
    }

    // 会话：最近 80 场里扫 60 场，每场最多 200 条消息
    let sessions = [];
    try { const d = await jget('/api/sessions?limit=80'); sessions = (d && d.sessions) || []; } catch (e) { sessions = []; }
    const take = sessions.slice(0, 60);
    for (let i = 0; i < take.length; i++) {
      if (seq !== _citeSeq) return;
      if (stat) stat.textContent = '扫描会话 ' + (i + 1) + '/' + take.length + '…';
      const s = take[i];
      try {
        const d = await jget('/api/sessions/' + encodeURIComponent(s.id) + '/messages?limit=200');
        const msgs = (d && d.messages) || [];
        for (let j = 0; j < msgs.length; j++) {
          const hit = _hitOf(msgs[j].content, needles);
          if (hit) {
            found.sessions.push({ id: s.id, title: s.title || s.id, at: msgs[j].created_at || '', snippet: _snippet(msgs[j].content, hit.at) });
            break;
          }
        }
      } catch (e) { /* ignore */ }
    }

    if (seq !== _citeSeq) return;
    _renderCites(found);
    if (stat) stat.textContent = '论文 ' + found.papers.length + ' 处 · 会话 ' + found.sessions.length + ' 处';
  } catch (e) {
    if (stat) stat.textContent = '扫描失败：' + (e.message || e);
  }
  if (btn) btn.disabled = false;
}

function _renderCites(found) {
  const box = $id('kd-cites');
  if (!box) return;
  const papers = found.papers, sessions = found.sessions;
  if (!papers.length && !sessions.length) {
    box.innerHTML = '<div class="kd-loading">没有找到引用（扫了论文 7 步正文与会话最近 60 场）</div>';
    return;
  }
  let html = '';
  if (papers.length) {
    html += '<div class="kd-cite-g"><div class="kd-cite-gh">论文里 ' + papers.length + ' 处</div>' +
      papers.map(p => '<div class="kd-cite" data-paper="' + esc(p.id) + '" tabindex="0" role="button" title="打开这篇论文">' +
        '<span class="kd-cite-k">' + esc(p.title || p.id) + '</span>' +
        '<span class="kd-cite-m">' + esc(p.kind) + (p.stage ? ' · ' + esc(p.stage) : '') + '</span>' +
        '<span class="kd-cite-s">' + esc(p.snippet || '') + '</span></div>').join('') + '</div>';
  }
  if (sessions.length) {
    html += '<div class="kd-cite-g"><div class="kd-cite-gh">会话里 ' + sessions.length + ' 处</div>' +
      sessions.map(s => '<div class="kd-cite" data-session="' + esc(s.id) + '" tabindex="0" role="button" title="回到这次对话">' +
        '<span class="kd-cite-k">' + esc(s.title || s.id) + '</span>' +
        (s.at ? '<span class="kd-cite-m">' + esc(String(s.at).slice(0, 16)) + '</span>' : '') +
        '<span class="kd-cite-s">' + esc(s.snippet || '') + '</span></div>').join('') + '</div>';
  }
  box.innerHTML = html;
  box.querySelectorAll('.kd-cite[data-paper]').forEach(el => {
    const go = () => {
      const nav = document.querySelector('.nav-item[data-page="paper"]');
      if (nav) nav.click();
      setTimeout(() => { if (typeof window.selectPaper === 'function') window.selectPaper(el.dataset.paper); }, 420);
    };
    el.onclick = go;
    el.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } };
  });
  box.querySelectorAll('.kd-cite[data-session]').forEach(el => {
    const go = () => {
      const nav = document.querySelector('.nav-item[data-page="chat"]');
      if (nav) nav.click();
      setTimeout(() => { if (typeof window.selectSession === 'function') window.selectSession(el.dataset.session); }, 420);
    };
    el.onclick = go;
    el.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } };
  });
}

/* ── 事件绑定（只绑一次，切换文献不重复挂） ─────────────── */
function bindDocPage() {
  const back = $id('kd-back');
  if (back && !back.getAttribute('data-bound')) {
    back.onclick = () => closeDocPage();
    back.setAttribute('data-bound', '1');
  }
  const read = $id('kd-read');
  if (read && !read.getAttribute('data-bound')) {
    read.onclick = async () => {
      if (!_cur) return;
      const mod = await import('./kb.js');
      mod.openDocReader(_cur.docId);
    };
    read.setAttribute('data-bound', '1');
  }
  const scan = $id('kd-cite-scan');
  if (scan && !scan.getAttribute('data-bound')) {
    scan.onclick = () => { _scanCitations(); };
    scan.setAttribute('data-bound', '1');
  }
  // Esc 返回列表（不在输入框里时）
  if (!document.body.getAttribute('data-kd-esc')) {
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !docPageOpen()) return;
      const tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      ev.preventDefault();
      closeDocPage();
    });
    document.body.setAttribute('data-kd-esc', '1');
  }
  _bindChunks();
  _bindMeta();
  _bindAddProject();
  _bindAddPaper();
}

/** 供命令面板/其他模块判断是否在详情页，避免切页后残留。 */
export function docPageReset() {
  if (_cur) closeDocPage();
}
