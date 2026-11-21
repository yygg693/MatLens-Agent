/**
 * MatLens 前端 · paper-cite.js（引用审计，P2-2b · 2026-11-14）
 *
 * 检索步产出「引用白名单」（refs），写作步正文里写 `[n]`。以前两者之间没有
 * 任何校验：正文可能引到不存在的 [12]、白名单里 3 条一次没被引用、同一条被
 * 重复编号、还有条目根本没有 DOI/年份。这一层把「格式像不像论文」变成
 * 「引用对不对得上」，并且给逐条核对与 GB/T 7714 文本。
 *
 * 纯前端计算：正文与 refs 都已在 paper 对象里，不发网络请求。
 */
import { esc, $id, toast, trapFocus } from './core.js';
import { ic } from './icons.js';

/* ── 解析 ─────────────────────────────────────────────── */
// 支持 [1] [1,3] [1-3] [1，3] 与全角括号；不碰 [图 1]/[Table 1] 这类非纯数字
const MARK_RE = /[\[［]\s*(\d+(?:\s*[-–—~,，、]\s*\d+)*)\s*[\]］]/g;

function _expand(spec) {
  const out = [];
  String(spec).split(/[,，、]/).forEach(part => {
    const m = part.match(/^(\d+)\s*[-–—~]\s*(\d+)$/);
    if (m) {
      const a = parseInt(m[1], 10);
      const b = parseInt(m[2], 10);
      if (a <= b && b - a <= 30) { for (let i = a; i <= b; i++) out.push(i); }
      else { out.push(a); out.push(b); }
    } else {
      const n = parseInt(part, 10);
      if (!isNaN(n)) out.push(n);
    }
  });
  return out;
}

/** 从正文里抓出所有引用标记：[{raw, nums:[...], at}] */
export function parseMarks(text) {
  const out = [];
  const s = String(text || '');
  MARK_RE.lastIndex = 0;
  let m;
  while ((m = MARK_RE.exec(s)) !== null) {
    out.push({ raw: m[0], nums: _expand(m[1]), at: m.index });
  }
  return out;
}

/** GB/T 7714 近似格式（期刊论文 [J]）：作者. 题名[J]. 来源, 年. DOI: xxx. */
export function gbtText(ref) {
  if (!ref) return '';
  const authors = String(ref.authors || '').trim();
  const title = String(ref.title || '').trim() || '（无题名）';
  const source = String(ref.source || ref.journal || '').trim();
  const year = String(ref.year || '').trim();
  const doi = String(ref.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
  let s = (authors ? authors + '. ' : '') + title + '[J]. ';
  if (source) s += source + (year ? ', ' + year : '') + '.';
  else if (year) s += year + '.';
  if (doi) s += ' DOI: ' + doi + '.';
  return s.replace(/\s+/g, ' ').trim();
}

function _lineOf(text, at) {
  return String(text || '').slice(0, at).split('\n').length;
}

/* ── 审计 ─────────────────────────────────────────────── */
/**
 * @param {string} text  正文（写作步/导出步的 markdown）
 * @param {Array}  refs  引用白名单（stages.search.refs）
 */
export function auditCitations(text, refs) {
  const list = Array.isArray(refs) ? refs : [];
  const marks = parseMarks(text);
  const rows = list.map((r, i) => {
    const index = Number(r.index || (i + 1));
    const missing = [];
    if (!String(r.title || '').trim()) missing.push('题名');
    if (!String(r.authors || '').trim()) missing.push('作者');
    if (!String(r.year || '').trim()) missing.push('年份');
    if (!String(r.doi || '').trim()) missing.push('DOI');
    return {
      index: index,
      title: String(r.title || '').trim() || '（无题名）',
      authors: String(r.authors || ''),
      year: String(r.year || ''),
      doi: String(r.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''),
      source: String(r.source || ''),
      cited: 0,
      firstAt: -1,
      firstLine: 0,
      missing: missing,
      gbt: gbtText(r),
    };
  });

  const byIndex = new Map();
  const dupIndex = [];
  rows.forEach(r => {
    if (byIndex.has(r.index)) dupIndex.push(r.index);
    else byIndex.set(r.index, r);
  });

  const outOfRange = [];   // 引用了白名单里没有的编号
  const bracketDup = [];   // 同一个括号里重复写同一个编号：[2,2]
  const seenOrder = [];

  marks.forEach(mk => {
    const uniq = Array.from(new Set(mk.nums));
    if (uniq.length < mk.nums.length) {
      bracketDup.push({ raw: mk.raw, nums: mk.nums, line: _lineOf(text, mk.at) });
    }
    uniq.forEach(n => {
      const row = byIndex.get(n);
      if (!row) {
        if (!outOfRange.some(x => x.n === n)) outOfRange.push({ n: n, line: _lineOf(text, mk.at), raw: mk.raw });
        return;
      }
      row.cited += 1;
      if (row.firstAt < 0) { row.firstAt = mk.at; row.firstLine = _lineOf(text, mk.at); }
      if (!seenOrder.includes(n)) seenOrder.push(n);
    });
  });

  const uncited = rows.filter(r => r.cited === 0).map(r => r.index);
  const missingRows = rows.filter(r => r.missing.length).map(r => ({ index: r.index, missing: r.missing }));
  // 顺序编码制：编号应随正文首次出现递增；不递增只作提示，不当错误
  let orderIssue = false;
  for (let i = 1; i < seenOrder.length; i++) {
    if (seenOrder[i] < seenOrder[i - 1]) { orderIssue = true; break; }
  }

  return {
    totalRefs: list.length,
    totalMarks: marks.length,
    totalCites: rows.reduce((a, r) => a + r.cited, 0),
    rows: rows.slice().sort((a, b) => a.index - b.index),
    outOfRange: outOfRange,
    uncited: uncited,
    dupIndex: Array.from(new Set(dupIndex)),
    bracketDup: bracketDup,
    missing: missingRows,
    orderIssue: orderIssue,
    firstOrder: seenOrder,
  };
}

/** 审计结果转 Markdown（可直接贴进课题日志或附在稿子里）。 */
export function auditMarkdown(rep, title) {
  const L = [];
  L.push('# 引用审计 · ' + (title || '未命名论文'));
  L.push('');
  L.push('- 白名单：' + rep.totalRefs + ' 条；正文引用标记：' + rep.totalMarks + ' 处；实际引用次数：' + rep.totalCites);
  L.push('- 越界引用：' + (rep.outOfRange.length ? rep.outOfRange.map(x => '[' + x.n + ']（第 ' + x.line + ' 行）').join('、') : '无'));
  L.push('- 未引用：' + (rep.uncited.length ? rep.uncited.map(n => '[' + n + ']').join('、') : '无'));
  L.push('- 括号内重复：' + (rep.bracketDup.length ? rep.bracketDup.map(x => x.raw + '（第 ' + x.line + ' 行）').join('、') : '无'));
  L.push('- 编号冲突：' + (rep.dupIndex.length ? rep.dupIndex.join('、') : '无'));
  L.push('- 缺字段：' + (rep.missing.length ? rep.missing.map(x => '[' + x.index + '] 缺 ' + x.missing.join('/')).join('；') : '无'));
  L.push('- 首次出现顺序：' + (rep.orderIssue ? '与编号不一致（建议按出现顺序重编号）' : '与编号一致'));
  L.push('');
  L.push('| 序号 | 题名 | 引用次数 | 首现行 | 字段 |');
  L.push('|---|---|---|---|---|');
  rep.rows.forEach(r => {
    L.push('| ' + r.index + ' | ' + r.title.replace(/\|/g, '\\|') + ' | ' + r.cited + ' | ' + (r.firstLine || '—') + ' | ' +
      (r.missing.length ? '缺 ' + r.missing.join('/') : '齐') + ' |');
  });
  L.push('');
  L.push('## GB/T 7714');
  rep.rows.forEach(r => L.push('[' + r.index + '] ' + r.gbt));
  L.push('');
  return L.join('\n');
}

function _copy(text, okMsg) {
  const s = String(text || '');
  if (!s) { toast('没有可复制的内容'); return; }
  const done = () => toast(okMsg || ('已复制 ' + s.length + ' 字'), 'ok');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(s).then(done).catch(() => _fallbackCopy(s, done));
  } else _fallbackCopy(s, done);
}
function _fallbackCopy(s, done) {
  const ta = document.createElement('textarea');
  ta.value = s;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选择文本', 'err'); }
  ta.remove();
}

/* ── 面板 ─────────────────────────────────────────────── */
let _mask = null;
let _panel = null;
let _escHandler = null;
let _releaseFocus = null;

function _close() {
  if (_releaseFocus) { try { _releaseFocus(); } catch (e) { /* 已移除 */ } _releaseFocus = null; }
  if (_mask) {
    _mask.classList.remove('show');
    const m = _mask, p = _panel;
    setTimeout(() => { if (m && m.parentNode) m.parentNode.removeChild(m); }, 260);
    _mask = null;
    _panel = null;
  }
  if (_escHandler) { document.removeEventListener('keydown', _escHandler); _escHandler = null; }
}

function _issueChips(rep) {
  const chips = [];
  if (rep.outOfRange.length) chips.push('<span class="ca-bad">越界 ' + rep.outOfRange.length + '</span>');
  if (rep.uncited.length) chips.push('<span class="ca-warn">未引用 ' + rep.uncited.length + '</span>');
  if (rep.dupIndex.length) chips.push('<span class="ca-bad">编号冲突 ' + rep.dupIndex.length + '</span>');
  if (rep.bracketDup.length) chips.push('<span class="ca-warn">括号内重复 ' + rep.bracketDup.length + '</span>');
  if (rep.missing.length) chips.push('<span class="ca-warn">缺字段 ' + rep.missing.length + '</span>');
  if (rep.orderIssue) chips.push('<span class="ca-warn">顺序不一致</span>');
  if (!chips.length) chips.push('<span class="ca-ok">全部对得上</span>');
  return chips.join('');
}

function _rowHtml(r, rep) {
  const over = rep.outOfRange.some(x => x.n === r.index);
  const dup = rep.dupIndex.includes(r.index) || rep.bracketDup.some(x => x.nums.includes(r.index));
  const cls = r.cited === 0 ? 'warn' : (over || dup ? 'bad' : 'ok');
  const state = r.cited === 0 ? '未引用' : ('引用 ' + r.cited + ' 次');
  return '<div class="ca-row ' + cls + '" data-ix="' + r.index + '">' +
    '<span class="ca-ix">' + r.index + '</span>' +
    '<div class="ca-main">' +
      '<div class="ca-t">' + esc(r.title) + '</div>' +
      '<div class="ca-m">' + esc(r.gbt) + '</div>' +
      '<div class="ca-tags">' +
        '<span class="ca-tag">' + state + '</span>' +
        (r.firstLine ? '<span class="ca-tag">首现第 ' + r.firstLine + ' 行</span>' : '') +
        (r.missing.length ? '<span class="ca-tag bad">缺 ' + esc(r.missing.join('/')) + '</span>' : '') +
        (dup ? '<span class="ca-tag bad">编号重复</span>' : '') +
        (over ? '<span class="ca-tag bad">正文越界</span>' : '') +
      '</div>' +
    '</div>' +
    '<div class="ca-acts">' +
      '<button class="ca-btn" data-copy-gbt="' + r.index + '">复制 GB/T</button>' +
      (r.doi ? '<a class="ca-btn" href="https://doi.org/' + esc(r.doi) + '" target="_blank" rel="noopener">DOI ↗</a>' : '') +
    '</div>' +
  '</div>';
}

/**
 * 打开引用审计面板。
 * @param {object} paper 当前论文（含 stages.search.refs / stages.write.content）
 */
export function openCitePanel(paper) {
  if (!paper) { toast('先选一篇论文'); return; }
  _close();
  const refs = (paper.stages && paper.stages.search && paper.stages.search.refs) || [];
  const text = ((paper.stages && paper.stages.write && paper.stages.write.content) || '') ||
               ((paper.stages && paper.stages.export && paper.stages.export.content) || '');
  if (!refs.length) {
    toast('这篇论文还没有引用白名单：先完成「检索」步', 'err');
    return;
  }
  const rep = auditCitations(text, refs);

  _mask = document.createElement('div');
  _mask.className = 'ca-mask';
  _panel = document.createElement('div');
  _panel.className = 'ca-drawer';
  _panel.setAttribute('role', 'dialog');
  _panel.setAttribute('aria-label', '引用审计');
  _panel.innerHTML =
    '<div class="ca-head">' +
      '<div><div class="ca-title">引用审计</div>' +
      '<div class="ca-sub">' + esc(paper.title || '未命名') + ' · 白名单 ' + rep.totalRefs + ' 条 · 正文 ' + (text ? text.length + ' 字' : '写作步还没有内容') + '</div></div>' +
      '<button type="button" class="ca-x" id="cp-close" aria-label="关闭">' + ic('x') + '</button>' +
    '</div>' +
    '<div class="ca-stats">' +
      '<div class="ca-stat"><b>' + rep.totalMarks + '</b><span>正文引用标记</span></div>' +
      '<div class="ca-stat"><b>' + rep.totalCites + '</b><span>实际引用次数</span></div>' +
      '<div class="ca-stat' + (rep.uncited.length ? ' warn' : '') + '"><b>' + rep.uncited.length + '</b><span>未引用</span></div>' +
      '<div class="ca-stat' + (rep.outOfRange.length ? ' bad' : '') + '"><b>' + rep.outOfRange.length + '</b><span>越界</span></div>' +
    '</div>' +
    '<div class="ca-issues">' + _issueChips(rep) + '</div>' +
    (!text ? '<div class="ca-note">写作步还没有正文，先「▶ 生成」或粘贴草稿，再回来核对。</div>' : '') +
    (rep.uncited.length ? '<div class="ca-note">未引用的条目：' + rep.uncited.map(n => '[' + n + ']').join('、') + ' —— 正文没用到它们，评审会问"列了却不引"。</div>' : '') +
    (rep.outOfRange.length ? '<div class="ca-note bad">正文引用了白名单外的编号：' + rep.outOfRange.map(x => '[' + x.n + ']（第 ' + x.line + ' 行）').join('、') + '</div>' : '') +
    '<div class="ca-body">' +
      rep.rows.map(r => _rowHtml(r, rep)).join('') +
    '</div>' +
    '<div class="ca-foot">' +
      '<button type="button" class="ca-btn" id="cp-copy-uncited">复制未引用编号</button>' +
      '<button type="button" class="ca-btn" id="cp-copy-gbt">复制全部 GB/T</button>' +
      '<button type="button" class="ca-btn strong" id="cp-export">导出审计 .md</button>' +
    '</div>';
  _mask.appendChild(_panel);
  document.body.appendChild(_mask);
  requestAnimationFrame(() => _mask.classList.add('show'));
  _releaseFocus = trapFocus(_panel);

  $id('cp-close').onclick = () => _close();
  _mask.addEventListener('mousedown', (e) => { if (e.target === _mask) _close(); });
  _escHandler = (e) => { if (e.key === 'Escape') _close(); };
  document.addEventListener('keydown', _escHandler);

  _panel.querySelectorAll('[data-copy-gbt]').forEach(b => {
    b.onclick = () => {
      const ix = Number(b.getAttribute('data-copy-gbt'));
      const row = rep.rows.find(r => r.index === ix);
      _copy('[' + ix + '] ' + (row ? row.gbt : ''), '已复制 [' + ix + '] 的 GB/T 文本');
    };
  });
  $id('cp-copy-uncited').onclick = () => _copy(rep.uncited.map(n => '[' + n + ']').join('、'), '已复制未引用编号');
  $id('cp-copy-gbt').onclick = () => _copy(rep.rows.map(r => '[' + r.index + '] ' + r.gbt).join('\n'), '已复制全部 GB/T 条目');
  $id('cp-export').onclick = () => _download('引用审计-' + (paper.title || 'paper').replace(/[\\/:*?"<>|]/g, '_') + '.md',
    auditMarkdown(rep, paper.title), 'text/markdown');
}

function _download(name, text, mime) {
  try {
    const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    toast('已导出 ' + name, 'ok');
  } catch (e) { toast('导出失败：' + (e.message || e), 'err'); }
}

export { _download as downloadText };
