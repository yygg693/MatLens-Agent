/**
 * MatLens 前端 · paper-figs.js（论文图件面板 + 图表插入，P2-2b · 2026-11-14）
 *
 * 后端已有「图件」能力：按写作步正文里的图注 + 实验数据表画图，落到
 * `<paper>/figures/fig_N_xxx.png|pdf|svg`，并通过 /figures 列表回传。
 * 前端此前只在导出时被动用到，用户看不到「有哪些图、为什么这张没画出来」，
 * 也没法把实验页自己画的曲线塞进论文。这一层补三件事：
 *   1. 图件抽屉：列出已有图（含跳过原因）、可现场生成、可复制链接
 *   2. 插入写作步：往 write 正文追加 `![图 N](url)` + 图注并保存
 *   3. 上传：把前端 Canvas 导出的 PNG 落到同一目录（走新加的 upload 接口）
 */
import { esc, $id, toast, jget, jpost, trapFocus } from './core.js';
import { ic } from './icons.js';
import { downloadText as _download } from './paper-cite.js';

let _mask = null, _panel = null, _release = null, _esc = null;

function _close() {
  if (_release) { try { _release(); } catch (e) { /* ignore */ } _release = null; }
  if (_mask) {
    _mask.classList.remove('show');
    const m = _mask;
    setTimeout(() => { if (m && m.parentNode) m.parentNode.removeChild(m); }, 260);
    _mask = null;
    _panel = null;
  }
  if (_esc) { document.removeEventListener('keydown', _esc); _esc = null; }
}

function _figNum(stem) {
  const m = String(stem || '').match(/^fig_(\d+)_/i);
  return m ? Number(m[1]) : 0;
}

async function _listFigures(pid) {
  const d = await jget('/api/papers/' + pid + '/figures');
  return (d && d.figures) || [];
}

/** 往写作步追加一张图（图注 + 图片），并保存。返回最终正文字符数。 */
export async function insertFigure(pid, url, caption) {
  const d = await jget('/api/papers/' + pid);
  if (!d || !d.id) throw new Error('论文不存在');
  const write = ((d.stages || {}).write || {}).content || '';
  const used = (write.match(/!\[[^\]]*\]/g) || []).length;
  const n = used + 1;
  const block = '\n\n![图 ' + n + '](' + url + ')\n\n图 ' + n + '. ' + (caption || '') + '\n';
  const next = write.replace(/\s+$/, '') + block;
  const r = await jpost('/api/papers/' + pid + '/save', { stage: 'write', content: next });
  if (!r || r.ok === false) throw new Error('保存失败');
  return next.length;
}

/** 把 dataURL 图片落到论文图件目录（名字按 fig_N_viz.png 递增）。 */
export async function uploadFigure(pid, dataUrl, kind) {
  const figs = await _listFigures(pid);
  const maxNum = figs.reduce((a, f) => Math.max(a, _figNum(f.stem)), 0);
  const name = 'fig_' + (maxNum + 1) + '_' + (kind || 'viz') + '.png';
  const r = await jpost('/api/papers/' + pid + '/figures/upload', { name: name, data_url: dataUrl });
  if (!r || !r.ok) {
    const msg = (r && (r.detail || r.error)) || '上传失败';
    // 老进程还没加载这条路由时给一句能照做的提示（P2-2b 刚上线时容易踩）
    if (String(msg).indexOf('Method Not Allowed') >= 0 || String(msg).indexOf('404') >= 0) {
      throw new Error('当前 MatLens 服务还没加载图件上传接口，重启服务后再试一次');
    }
    throw new Error(msg);
  }
  return { name: name, url: r.url, file: r.file };
}

/** 实验页「插入论文」用：上传 + 插进写作步，一步到位。 */
export async function pushCanvasFigure(pid, dataUrl, caption, kind) {
  const up = await uploadFigure(pid, dataUrl, kind || 'viz');
  await insertFigure(pid, up.url, caption || '实验数据可视化');
  return up;
}

function _figCard(f, pid) {
  const num = _figNum(f.stem);
  const isImg = (f.ext || '').toLowerCase() === 'png';
  return '<div class="fg-card">' +
    (isImg
      ? '<img class="fg-img" src="' + f.url + '?v=' + Date.now() + '" alt="图 ' + num + '" loading="lazy">'
      : '<div class="fg-noimg">' + esc(f.ext || 'file') + '</div>') +
    '<div class="fg-meta"><b>图 ' + (num || '?') + '</b><span class="fg-ext">' + esc(f.ext || '') + '</span></div>' +
    '<div class="fg-file mono">' + esc(f.file || '') + '</div>' +
    '<div class="fg-acts">' +
      '<button type="button" class="ca-btn" data-insert="' + esc(f.url) + '" data-num="' + num + '">插入写作步</button>' +
      '<a class="ca-btn" href="' + esc(f.url) + '" target="_blank" rel="noopener" download>下载</a>' +
    '</div>' +
  '</div>';
}

/**
 * 打图件面板。
 * @param {object} paper 当前论文
 * @param {function} onSaved 插入/生成后回调（让论文主面板重新拉一次）
 */
export function openFigPanel(paper, onSaved) {
  if (!paper) { toast('先选一篇论文'); return; }
  _close();
  const pid = paper.id;
  const write = ((paper.stages || {}).write || {}).content || '';

  _mask = document.createElement('div');
  _mask.className = 'ca-mask';
  _panel = document.createElement('div');
  _panel.className = 'ca-drawer fg-drawer';
  _panel.setAttribute('role', 'dialog');
  _panel.setAttribute('aria-label', '论文图件');
  _panel.innerHTML =
    '<div class="ca-head">' +
      '<div><div class="ca-title">论文图件</div>' +
      '<div class="ca-sub">' + esc(paper.title || '未命名') + ' · 图件按「写作步正文里的图注 + 实验数据表」生成</div></div>' +
      '<button type="button" class="ca-x" id="fg-close" aria-label="关闭">' + ic('x') + '</button>' +
    '</div>' +
    '<div class="fg-toolbar">' +
      '<button type="button" class="ca-btn" id="fg-refresh">刷新列表</button>' +
      '<button type="button" class="ca-btn strong" id="fg-gen">按正文生成图件</button>' +
      '<span class="fg-hint" id="fg-hint"></span>' +
    '</div>' +
    (!write.trim() ? '<div class="ca-note bad">写作步还没有正文，图件生成需要正文里的图注（如「图 1 …」）。</div>' : '') +
    '<div class="fg-body" id="fg-body"><div class="fg-empty">读取中…</div></div>' +
    '<div class="ca-foot">' +
      '<button type="button" class="ca-btn" id="fg-note">图注写法说明</button>' +
      '<button type="button" class="ca-btn" id="fg-list">导出图件清单 .md</button>' +
    '</div>';
  _mask.appendChild(_panel);
  document.body.appendChild(_mask);
  requestAnimationFrame(() => _mask.classList.add('show'));
  _release = trapFocus(_panel);

  const body = $id('fg-body');
  const hint = $id('fg-hint');
  let cache = [];

  async function render() {
    body.innerHTML = '<div class="fg-empty">读取中…</div>';
    let figs = [];
    try { figs = await _listFigures(pid); } catch (e) { body.innerHTML = '<div class="ca-note bad">读取图件失败：' + esc(e.message || e) + '</div>'; return; }
    cache = figs;
    if (hint) hint.textContent = figs.length ? ('已有 ' + figs.length + ' 个文件') : '';
    if (!figs.length) {
      body.innerHTML = '<div class="fg-empty">' +
        '还没有图件。<br>正文里写「图 1 …」这样的图注后点上面的「按正文生成图件」；<br>' +
        '数据图需要写作步「实验数据」里有 <b>实测</b> 数据表，没数据会被跳过（不编造数据）。' +
        '</div>';
      return;
    }
    body.innerHTML = '<div class="fg-grid">' + figs.map(f => _figCard(f, pid)).join('') + '</div>';
    body.querySelectorAll('[data-insert]').forEach(b => {
      b.onclick = async () => {
        const url = b.getAttribute('data-insert');
        const num = Number(b.getAttribute('data-num')) || 0;
        b.disabled = true;
        b.textContent = '插入中…';
        try {
          const len = await insertFigure(pid, url, '（图 ' + num + ' 的图注，请在此补一句说明）');
          toast('已插入写作步（正文 ' + len + ' 字）', 'ok');
          if (onSaved) onSaved();
        } catch (e) {
          toast('插入失败：' + (e.message || e), 'err');
        }
        b.disabled = false;
        b.textContent = '插入写作步';
      };
    });
  }

  $id('fg-close').onclick = () => _close();
  _mask.addEventListener('mousedown', (e) => { if (e.target === _mask) _close(); });
  _esc = (e) => { if (e.key === 'Escape') _close(); };
  document.addEventListener('keydown', _esc);
  $id('fg-refresh').onclick = () => render();
  $id('fg-gen').onclick = async () => {
    const btn = $id('fg-gen');
    btn.disabled = true; btn.textContent = '生成中…';
    try {
      const r = await jpost('/api/papers/' + pid + '/figures', {});
      const gen = (r && r.generated) || 0;
      const skip = (r && r.skipped) || 0;
      toast('图件生成完成：' + gen + ' 张' + (skip ? ('，跳过 ' + skip + ' 张（缺数据）') : ''), gen ? 'ok' : 'err');
      if (r && Array.isArray(r.results)) {
        const skipped = r.results.filter(x => x.status === 'skipped');
        if (skipped.length) {
          body.insertAdjacentHTML('afterbegin', '<div class="ca-note">跳过原因：' +
            skipped.map(s => esc((s.num ? '图 ' + s.num + ' ' : '') + (s.reason || '缺数据'))).join('；') + '</div>');
        }
      }
      await render();
      if (onSaved) onSaved();
    } catch (e) {
      toast('生成失败：' + (e.message || e), 'err');
    }
    btn.disabled = false; btn.textContent = '按正文生成图件';
  };
  $id('fg-note').onclick = () => {
    toast('正文里写「图 1 …」「图 2 …」，数据图从「实验数据」表取数；示意/机理图不需要数据', 'ok');
  };
  $id('fg-list').onclick = () => {
    if (!cache.length) { toast('还没有图件可导出'); return; }
    const lines = ['# 图件清单 · ' + (paper.title || ''), '',
      '| 序号 | 文件 | 链接 |', '|---|---|---|',
      cache.map(f => '| ' + (_figNum(f.stem) || '?') + ' | ' + f.file + ' | ' + f.url + ' |').join('\n'), ''];
    _download('图件清单-' + (paper.title || 'paper').replace(/[\\/:*?"<>|]/g, '_') + '.md', lines.join('\n'), 'text/markdown');
  };

  render();
}
