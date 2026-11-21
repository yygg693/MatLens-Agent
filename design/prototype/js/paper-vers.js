/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · paper-vers.js —— 论文分步「版本历史 + 差异对比」
 *
 * 2026-11-13 新建（P2-2a）。论文工坊 7 步都能「重新生成」，但旧稿直接
 * 被覆盖：改完第 3 版大纲，就再也看不到第 1 版怎么写的。学术写作最需要
 * 的恰恰是"我上一稿说过什么"。这一层给每一步留快照：
 *   · 每次内容落库（保存编辑 / 重新生成 / 后端刷新）都会比对最新快照，
 *     内容变了才新增一条，重复刷新不会灌一堆相同版本；
 *   · 每步最多留 12 条，满了丢最旧的；
 *   · 打开面板可以逐行看「旧版 → 当前」的差异，也能一键恢复旧版。
 *
 * 存在哪：localStorage('ml-paper-vers')，键是 `<paperId>::<stage>`。
 * 为什么不做后端：版本是"过程留痕"，不是论文本体；前端留一份就够，
 * 也避免为它改一次 schema（真要长期存档，后续再落库）。
 * ═══════════════════════════════════════════════════════════════ */
import { esc } from './core.js';
import { ic } from './icons.js';

const STORE_KEY = 'ml-paper-vers';
const MAX_VERS = 12;

function _load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; }
}

function _save(obj) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(obj)); } catch (e) { /* 配额满就放弃，不阻断写作 */ }
}

function _key(pid, stage) { return String(pid) + '::' + stage; }

/** 该步已留了几个版本（工具栏按钮显示用）。 */
export function versionCount(pid, stage) {
  const all = _load();
  return (all[_key(pid, stage)] || []).length;
}

/** 内容落库后调用：与最新快照不同才追加一条。 */
export function snapshotAll(paper) {
  if (!paper || !paper.id || !paper.stages) return;
  const all = _load();
  let dirty = false;
  Object.keys(paper.stages).forEach((stage) => {
    const c = (paper.stages[stage] || {}).content || '';
    if (!String(c).trim()) return;
    const k = _key(paper.id, stage);
    const arr = all[k] || [];
    if (arr.length && arr[arr.length - 1].content === c) return;
    arr.push({ at: Date.now(), chars: c.length, content: c });
    while (arr.length > MAX_VERS) arr.shift();
    arr.forEach((v, i) => { v.n = i + 1; });
    all[k] = arr;
    dirty = true;
  });
  if (dirty) _save(all);
}

export function clearVersions(pid) {
  const all = _load();
  let dirty = false;
  Object.keys(all).forEach((k) => { if (k.indexOf(String(pid) + '::') === 0) { delete all[k]; dirty = true; } });
  if (dirty) _save(all);
}

/* ── 行级 diff（LCS）────────────────────────────────────── */
const LINE_CAP = 260;   // 超过就只比对前 260 行，避免 O(n²) 卡住界面

function _rows(oldText, newText) {
  let a = String(oldText || '').replace(/\r\n/g, '\n').split('\n');
  let b = String(newText || '').replace(/\r\n/g, '\n').split('\n');
  const capped = a.length > LINE_CAP || b.length > LINE_CAP;
  if (a.length > LINE_CAP) a = a.slice(0, LINE_CAP);
  if (b.length > LINE_CAP) b = b.slice(0, LINE_CAP);

  const n = a.length;
  const m = b.length;
  const dp = new Array((n + 1) * (m + 1)).fill(0);
  const at = (i, j) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[at(i, j)] = a[i] === b[j] ? dp[at(i + 1, j + 1)] + 1 : Math.max(dp[at(i + 1, j)], dp[at(i, j + 1)]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ t: 'ctx', s: a[i] }); i++; j++; }
    else if (dp[at(i + 1, j)] >= dp[at(i, j + 1)]) { out.push({ t: 'del', s: a[i] }); i++; }
    else { out.push({ t: 'add', s: b[j] }); j++; }
  }
  while (i < n) { out.push({ t: 'del', s: a[i] }); i++; }
  while (j < m) { out.push({ t: 'add', s: b[j] }); j++; }
  return { rows: out, capped };
}

function _hits(rows) {
  let add = 0;
  let del = 0;
  rows.forEach((r) => { if (r.t === 'add') add++; else if (r.t === 'del') del++; });
  return { add, del };
}

function _when(ts) {
  const d = new Date(ts || 0);
  const p = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

/* ── 浮层 ─────────────────────────────────────────────── */
let _mask = null;
let _releaseFocus = null;

export function closeVersions() {
  if (!_mask) return;
  const m = _mask;
  _mask = null;
  m.classList.remove('show');
  m.style.pointerEvents = 'none';
  document.removeEventListener('keydown', _onKey, true);
  setTimeout(() => m.remove(), 160);
  if (_releaseFocus) { _releaseFocus(); _releaseFocus = null; }
}

function _onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeVersions(); }
}

/**
 * 打开版本面板。
 * @param {{pid:string, stage:string, stageLabel:string, current:string,
 *          restore:(content:string)=>Promise<void>, trapFocus:Function}} opt
 */
export function openVersions(opt) {
  closeVersions();
  const all = _load();
  const arr = (all[_key(opt.pid, opt.stage)] || []).slice().reverse();   // 新 → 旧
  let sel = -1;

  const mask = document.createElement('div');
  mask.className = 'pvm-mask';
  mask.setAttribute('role', 'dialog');
  mask.setAttribute('aria-modal', 'true');
  mask.setAttribute('aria-label', opt.stageLabel + ' 版本记录');

  const curText = opt.current || '';
  let html =
    '<div class="pvm-panel">' +
      '<div class="pvm-head"><b>版本记录 · ' + esc(opt.stageLabel) + '</b>' +
        '<span class="pvm-count">' + arr.length + ' 个版本（当前内容另算）</span>' +
        '<button type="button" class="pvm-x" data-ver-close aria-label="关闭">' + ic('x') + '</button></div>' +
      '<div class="pvm-body">' +
        '<div class="pvm-list" role="listbox" aria-label="历史版本">' +
          (arr.length ? arr.map((v, i) => '<div class="pvm-item" data-vi="' + i + '" role="option" tabindex="0">' +
            '<b>v' + v.n + '</b><span>' + _when(v.at) + '</span><i>' + v.chars + ' 字</i></div>').join('')
            : '<div class="pvm-none">这一步还没有历史版本。保存编辑或重新生成后再来看看。</div>') +
        '</div>' +
        '<div class="pvm-diff">' +
          '<div class="pvm-diff-head"><span id="pvm-diff-title">选一个版本看差异</span>' +
            '<span class="pvm-stat" id="pvm-diff-stat"></span></div>' +
          '<div class="pvm-diff-body" id="pvm-diff-body"><div class="pvm-hint">左侧点一个版本，这里逐行显示「它 → 当前内容」的差异' +
            '<br>绿色 = 当前新增，红色 = 后来被删掉</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="pvm-foot">' +
        '<span>恢复会把该版本写回这一步并保存，当前内容会再存为一个新版本</span>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-ver-close>关闭</button>' +
        '<button type="button" class="btn btn-primary btn-sm" id="pvm-restore" disabled>恢复此版本</button>' +
      '</div>' +
    '</div>';

  mask.innerHTML = html;
  document.body.appendChild(mask);
  _mask = mask;
  if (opt.trapFocus) _releaseFocus = opt.trapFocus(mask.querySelector('.pvm-panel'));
  document.addEventListener('keydown', _onKey, true);
  requestAnimationFrame(() => mask.classList.add('show'));

  mask.onclick = (e) => {
    if (e.target === mask) closeVersions();
    if (e.target.closest('[data-ver-close]')) closeVersions();
  };

  const list = mask.querySelector('.pvm-list');
  const dbody = mask.querySelector('#pvm-diff-body');
  const dtitle = mask.querySelector('#pvm-diff-title');
  const dstat = mask.querySelector('#pvm-diff-stat');
  const rbtn = mask.querySelector('#pvm-restore');

  function pick(i) {
    sel = i;
    list.querySelectorAll('.pvm-item').forEach((el) => {
      const on = Number(el.dataset.vi) === i;
      el.classList.toggle('on', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const v = arr[i];
    if (!v) return;
    const { rows, capped } = _rows(v.content, curText);
    const h = _hits(rows);
    dtitle.textContent = 'v' + v.n + ' → 当前';
    dstat.textContent = '+' + h.add + ' / −' + h.del + (capped ? '　（超过 ' + LINE_CAP + ' 行，只比对前段）' : '');
    let rowsHtml = '';
    let blankRun = 0;
    rows.forEach((r) => {
      const sign = r.t === 'add' ? '+' : r.t === 'del' ? '−' : ' ';
      // 连续未改动的空行压成一条，长文里才有得看
      if (r.t === 'ctx' && !r.s.trim()) { blankRun++; if (blankRun > 1) return; } else blankRun = 0;
      rowsHtml += '<div class="pvm-l ' + r.t + '"><span class="pvm-s">' + sign + '</span><span class="pvm-t">' + esc(r.s || '') + '</span></div>';
    });
    dbody.innerHTML = rowsHtml || '<div class="pvm-hint">这一版和当前内容完全一样</div>';
    rbtn.disabled = false;
    rbtn.dataset.vi = String(i);
  }

  list.querySelectorAll('.pvm-item').forEach((el) => {
    el.onclick = () => pick(Number(el.dataset.vi));
    el.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(Number(el.dataset.vi)); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = Number(el.dataset.vi) + (e.key === 'ArrowDown' ? 1 : -1);
        const target = list.querySelector('.pvm-item[data-vi="' + next + '"]');
        if (target) { target.focus(); pick(next); }
      }
    };
  });

  rbtn.onclick = async () => {
    const v = arr[Number(rbtn.dataset.vi || sel)];
    if (!v) return;
    rbtn.disabled = true;
    rbtn.textContent = '恢复中…';
    try {
      await opt.restore(v.content);
      closeVersions();
    } catch (e) {
      rbtn.disabled = false;
      rbtn.textContent = '恢复此版本';
    }
  };
}
