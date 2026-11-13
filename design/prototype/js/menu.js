/* ═══════════════════════════════════════════════════════════════
 * MatLens 前端 · menu.js —— 锚点浮层菜单（会话「⋯」/ 文档「⋯」共用）
 *
 * 2026-11-13 新建（P1-B2）。原先会话行把「归档 / 重命名 / 删除」三个按钮
 * 摊在 62px 的右侧留白里，hover 才出现、还吃掉标题宽度（199px 的行里
 * 实际可用只有 ~137px）。现在统一收敛成一枚「⋯」，点开一个贴锚点的浮层。
 *
 * 材质全部走令牌（--ml-card-solid / --ml-card-border / --ml-shadow-modal /
 * --radius-* / --ml-glass-blur），与 js/dialog.js 的自有对话框同一套观感，
 * 换皮肤自动跟随；不写死任何颜色。
 *
 * 行为：贴锚点右缘对齐；下方放不下就翻到上方；关掉时把焦点还给锚点；
 * 方向键在菜单项之间移动、Esc 关闭、点外部/滚动/改尺寸即收起。
 * ═══════════════════════════════════════════════════════════════ */

let _cur = null;   // { el, anchor, idx }

function _items() {
  return _cur ? Array.from(_cur.el.querySelectorAll('.ml-pop-item')) : [];
}

function _place() {
  if (!_cur) return;
  const { el, anchor } = _cur;
  const a = anchor.getBoundingClientRect();
  const m = el.getBoundingClientRect();
  const gap = 6;
  let top = a.bottom + gap;
  if (top + m.height > window.innerHeight - 8) {
    const up = a.top - m.height - gap;
    top = up >= 8 ? up : Math.max(8, window.innerHeight - m.height - 8);
  }
  let left = a.right - m.width;
  left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - m.width - 8));
  el.style.top = Math.round(top) + 'px';
  el.style.left = Math.round(left) + 'px';
}

export function closeMenu(restoreFocus) {
  if (!_cur) return;
  const { el, anchor, prevFocus } = _cur;
  _cur = null;
  document.removeEventListener('keydown', _onKey, true);
  document.removeEventListener('pointerdown', _onOutside, true);
  window.removeEventListener('resize', _onAway, true);
  window.removeEventListener('scroll', _onAway, true);
  el.remove();
  if (restoreFocus !== false) {
    const back = (prevFocus && typeof prevFocus.focus === 'function') ? prevFocus : anchor;
    if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }
}

function _onAway() { closeMenu(false); }

function _onOutside(e) {
  if (!_cur) return;
  if (_cur.el.contains(e.target) || _cur.anchor.contains(e.target)) return;
  closeMenu(false);
}

function _onKey(e) {
  if (!_cur) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  e.stopPropagation();
  const list = _items();
  if (!list.length) return;
  const cur = list.indexOf(document.activeElement);
  const step = e.key === 'ArrowDown' ? 1 : -1;
  const next = cur < 0 ? 0 : (cur + step + list.length) % list.length;
  list[next].focus({ preventScroll: true });
  _cur.idx = next;
}

/**
 * 打开一个锚点菜单。
 * @param {HTMLElement} anchor 贴在哪个元素旁边（通常是那枚「⋯」）
 * @param {Array<{label:string, icon?:string, danger?:boolean, onSelect:Function}>} items
 * @param {{label?:string}} [opts] label 用于 aria-label
 */
export function openMenu(anchor, items, opts) {
  if (!anchor || !items || !items.length) return null;
  if (_cur && _cur.anchor === anchor) { closeMenu(false); return null; }
  closeMenu(false);

  const el = document.createElement('div');
  el.className = 'ml-pop';
  el.setAttribute('role', 'menu');
  el.setAttribute('aria-label', (opts && opts.label) || '更多操作');

  items.forEach((it, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ml-pop-item' + (it.danger ? ' is-danger' : '');
    b.setAttribute('role', 'menuitem');
    b.tabIndex = i === 0 ? 0 : -1;
    if (it.danger) b.setAttribute('data-danger', '1');
    if (it.icon) {
      const ic = document.createElement('span');
      ic.className = 'ml-pop-ic';
      ic.innerHTML = '<svg viewBox="0 0 24 24">' + it.icon + '</svg>';
      b.appendChild(ic);
    }
    const tx = document.createElement('span');
    tx.className = 'ml-pop-tx';
    tx.textContent = it.label;
    b.appendChild(tx);
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeMenu(true);
      it.onSelect && it.onSelect(ev);
    });
    el.appendChild(b);
  });

  _cur = { el, anchor, prevFocus: document.activeElement, idx: 0 };
  document.body.appendChild(el);
  el.style.visibility = 'hidden';
  _place();
  el.style.visibility = '';
  requestAnimationFrame(() => { _place(); const first = el.querySelector('.ml-pop-item'); if (first) first.focus({ preventScroll: true }); });
  document.addEventListener('keydown', _onKey, true);
  document.addEventListener('pointerdown', _onOutside, true);
  window.addEventListener('resize', _onAway, true);
  window.addEventListener('scroll', _onAway, true);
  return { close: () => closeMenu(false) };
}

/* 供键盘开菜单：在锚点上按 Enter/Space 时用同一套浮层 */
export function menuIsOpen() { return !!_cur; }
