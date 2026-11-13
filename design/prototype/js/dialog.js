/* ═══════════════════════════════════════════════════════════════
 * MatLens前端 · dialog.js —— 站内自有对话框（替代原生 confirm/alert/prompt）
 *
 * 2026-11-12 新建。原生 confirm/alert/prompt 的问题不是"不好看"，是：
 *   · 样式由浏览器/OS 决定，完全不跟随 16 套皮肤（浅色皮肤下弹一块系统灰色框）
 *   · 阻塞主线程，弹窗期间 SSE 流、图谱动画、输入框全停
 *   · prompt 无法约束输入、无法给示例；confirm 无法表达"危险操作"的视觉分量
 *
 * 三个函数都返回 Promise，调用点用 await：
 *   await confirmDialog({ title, message, okText, danger })  → boolean
 *   await alertDialog(message | { title, message })          → void
 *   await promptDialog({ title, label, value, placeholder, hint }) → string | null
 *
 * 交互：Esc 取消 · Enter 确认（输入框里 Enter 同样确认）· 点遮罩取消 ·
 * 焦点落在主按钮/输入框，关闭后焦点回到触发元素。DOM 只建一次用完即删。
 * ═══════════════════════════════════════════════════════════════ */

let _open = null;   // 同一时刻只允许一个对话框

/** 关掉当前对话（比如切页/换皮肤时外部可调用）。 */
export function closeDialog() {
  if (_open) _open('cancel');
}

function _build(kind, opts) {
  const o = (typeof opts === 'string') ? { message: opts } : (opts || {});
  const title = o.title || (kind === 'prompt' ? '请输入' : kind === 'alert' ? '提示' : '确认操作');
  const danger = !!o.danger;
  const okText = o.okText || (kind === 'alert' ? '知道了' : kind === 'prompt' ? '确定' : '确认');

  const mask = document.createElement('div');
  mask.className = 'ml-dialog-mask';
  mask.setAttribute('role', 'dialog');
  mask.setAttribute('aria-modal', 'true');
  mask.setAttribute('aria-label', title);

  const card = document.createElement('div');
  card.className = 'ml-dialog' + (danger ? ' is-danger' : '');

  const h = document.createElement('div');
  h.className = 'ml-dialog-title';
  h.innerHTML = (danger ? '<span class="mld-ic" aria-hidden="true">!</span>' : '') + title;

  const msg = document.createElement('div');
  msg.className = 'ml-dialog-msg';
  msg.textContent = o.message || '';

  card.appendChild(h);
  if (o.message) card.appendChild(msg);

  let input = null;
  if (kind === 'prompt') {
    if (o.label) {
      const lb = document.createElement('div');
      lb.className = 'ml-dialog-label';
      lb.textContent = o.label;
      card.appendChild(lb);
    }
    input = document.createElement('input');
    input.className = 'ml-dialog-input';
    input.type = 'text';
    input.value = o.value || '';
    input.placeholder = o.placeholder || '';
    card.appendChild(input);
    if (o.hint) {
      const hint = document.createElement('div');
      hint.className = 'ml-dialog-hint';
      hint.textContent = o.hint;
      card.appendChild(hint);
    }
  }

  const row = document.createElement('div');
  row.className = 'ml-dialog-actions';
  let cancelBtn = null;
  if (kind !== 'alert') {
    cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'mld-btn mld-btn-ghost';
    cancelBtn.textContent = o.cancelText || '取消';
    row.appendChild(cancelBtn);
  }
  const okBtn = document.createElement('button');
  okBtn.type = 'button';
  okBtn.className = 'mld-btn ' + (danger ? 'mld-btn-danger' : 'mld-btn-primary');
  okBtn.textContent = okText;
  row.appendChild(okBtn);
  card.appendChild(row);

  mask.appendChild(card);
  return { mask, card, input, okBtn, cancelBtn, title };
}

/**
 * @param {'confirm'|'alert'|'prompt'} kind
 * @returns {Promise<boolean|string|null>}
 */
function show(kind, opts) {
  // 已有对话框没关：先取消它，避免叠两层
  if (_open) _open('cancel');
  const prevFocus = document.activeElement;
  const d = _build(kind, opts);
  document.body.appendChild(d.mask);
  // 让过渡跑起来（插入后再加 class）
  requestAnimationFrame(() => d.mask.classList.add('show'));

  return new Promise((resolve) => {
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      _open = null;
      document.removeEventListener('keydown', onKey, true);
      d.mask.classList.remove('show');
      setTimeout(() => d.mask.remove(), 160);
      try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) { /* ignore */ }
      resolve(val);
    };
    _open = finish;

    const onKey = (e) => {
      if (e.key === 'Tab') {
        // 焦点陷阱：Tab 只在对话框内循环，不跑到背后的页面上（P1-⑨）
        const f = Array.prototype.slice.call(d.card.querySelectorAll('button, input, [href], select, textarea'))
          .filter((el) => !el.disabled && el.getAttribute('tabindex') !== '-1');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (!d.card.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); finish(kind === 'prompt' ? null : false); }
      else if (e.key === 'Enter') {
        // 输入框里的 Enter 也当确认；textarea 不存在于此，放心拦
        e.preventDefault();
        finish(kind === 'prompt' ? (d.input.value || '') : true);
      }
    };
    document.addEventListener('keydown', onKey, true);

    d.okBtn.onclick = () => finish(kind === 'prompt' ? (d.input.value || '') : true);
    if (d.cancelBtn) d.cancelBtn.onclick = () => finish(kind === 'prompt' ? null : false);
    d.mask.onclick = (e) => { if (e.target === d.mask) finish(kind === 'prompt' ? null : false); };

    // 焦点：输入框优先，其次主按钮
    setTimeout(() => {
      try {
        if (d.input) { d.input.focus(); d.input.select(); }
        else d.okBtn.focus();
      } catch (e) { /* ignore */ }
    }, 30);
  });
}

export function confirmDialog(opts) { return show('confirm', opts).then(v => v === true); }
export function alertDialog(opts) { return show('alert', opts).then(() => undefined); }
export function promptDialog(opts) {
  return show('prompt', opts).then(v => (typeof v === 'string' ? v : null));
}
