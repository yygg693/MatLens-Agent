/* 骨架屏占位（2026-11-20 美术精修）
 * 替代各页面的「加载中…」纯文字：颜色全部走 --ml-card / --ml-card-deep 令牌，
 * 22 套皮肤自动跟随材质，不写死任何 hex。尺寸按各页真实列表结构给，
 * 加载完成时高度基本不跳变。 */

const bar = (w = '62%') => `<div class="ml-sk-b line" style="width:${w}"></div>`;

const row = () =>
  '<div class="ml-sk-row"><div class="ml-sk-b thumb"></div>'
  + `<div class="ml-sk-col">${bar('62%')}${bar('38%')}</div></div>`;

/** 列表骨架：缩略块 + 两行文字，用于记忆 / 论文 / 知识库 / 会话列表 */
export function skRows(n = 6) {
  return `<div class="ml-sk">${Array.from({ length: n }, row).join('')}</div>`;
}

/** 卡片网格骨架：用于工具中心这类等宽卡片墙。
 *  不套外层 grid —— 工具页的 #tool-grid 自己就是多列 grid，
 *  再包一层会让整块骨架缩成第一格里的窄条。 */
export function skCards(n = 12) {
  return '<div class="ml-sk-card"></div>'.repeat(n);
}

/** 纯文字块骨架：用于详情面板、表单 */
export function skLines(n = 4) {
  const widths = ['92%', '76%', '84%', '58%', '68%', '44%'];
  return `<div class="ml-sk">${
    Array.from({ length: n }, (_, i) => bar(widths[i % widths.length])).join('')
  }</div>`;
}
