// ref-kit.js — 电子版参考原理图：SVG 绘图工具与标准电气符号（白底黑线、规范符号）
export const INK = '#0f172a';
export const INK2 = '#334155';
export const MUTED = '#64748b';
export const FAINT = '#94a3b8';
export const PAPER = '#ffffff';
export const FRAME = '#cbd5e1';
export const FONT = "'Microsoft YaHei','PingFang SC','Noto Sans CJK SC','Segoe UI',sans-serif";

const fm = (v) => String(Math.round(v * 100) / 100);
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------- 基础图元 ---------------- */
export function ln(x1, y1, x2, y2, o = {}) {
  const { w = 2.2, color = INK, dash = '' } = o;
  return `<line x1="${fm(x1)}" y1="${fm(y1)}" x2="${fm(x2)}" y2="${fm(y2)}" stroke="${color}" stroke-width="${w}" stroke-linecap="${dash ? 'butt' : 'round'}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
export function wire(pts, o = {}) {
  const { w = 2.2, color = INK, dash = '', fill = 'none' } = o;
  const p = pts.map(([x, y]) => `${fm(x)},${fm(y)}`).join(' ');
  return `<polyline points="${p}" fill="${fill}" stroke="${color}" stroke-width="${w}" stroke-linejoin="miter" stroke-linecap="${dash ? 'butt' : 'round'}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
export function dpath(d, o = {}) {
  const { w = 2.2, color = INK, fill = 'none', dash = '', cap = 'round' } = o;
  return `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
export function dot(x, y, r = 3.8, color = INK) {
  return `<circle cx="${fm(x)}" cy="${fm(y)}" r="${r}" fill="${color}"/>`;
}
export function openDot(x, y, r = 4.8, color = INK) {
  return `<circle cx="${fm(x)}" cy="${fm(y)}" r="${r}" fill="${PAPER}" stroke="${color}" stroke-width="2.2"/>`;
}
export function rect(x, y, w, h, o = {}) {
  const { fill = 'none', stroke = INK, sw = 2.2, rx = 0, dash = '' } = o;
  return `<rect x="${fm(x)}" y="${fm(y)}" width="${fm(w)}" height="${fm(h)}"${rx ? ` rx="${rx}"` : ''} fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
export function circle(cx, cy, r, o = {}) {
  const { fill = 'none', stroke = INK, sw = 2.2 } = o;
  return `<circle cx="${fm(cx)}" cy="${fm(cy)}" r="${fm(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}
export function txt(x, y, s, o = {}) {
  const { size = 15, anchor = 'start', weight = 700, color = INK, rotate = 0, spacing = 1.35 } = o;
  const lines = String(s).split('\n');
  const tr = rotate ? ` transform="rotate(${rotate} ${fm(x)} ${fm(y)})"` : '';
  const body = lines.map((line, i) => `<tspan x="${fm(x)}"${i ? ` dy="${fm(size * spacing)}"` : ''}>${esc(line)}</tspan>`).join('');
  return `<text x="${fm(x)}" y="${fm(y)}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}"${tr}>${body}</text>`;
}

/* 横向导线：在 hops 指定的 x 处画半圆跨线（表示交叉不相连） */
export function hopH(xa, xb, y, hops = [], o = {}) {
  const r = o.r ?? 6;
  const dir = xb >= xa ? 1 : -1;
  const xs = hops.slice().sort((a, b) => (a - b) * dir);
  const col = o.color || INK, sw = o.w || 2.2;
  let s = '', cur = xa;
  for (const hx of xs) {
    const a = hx - dir * r, b = hx + dir * r;
    if ((b - cur) * dir > 0.5) s += ln(cur, y, a, y, { w: sw, color: col });
    s += `<path d="M ${fm(a)} ${fm(y)} A ${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${fm(b)} ${fm(y)}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
    cur = b;
  }
  s += ln(cur, y, xb, y, { w: sw, color: col });
  return s;
}

/* ---------------- 标准电气符号 ---------------- */
function arcRight(a, b, sag, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const c = Math.hypot(dx, dy) || 1;
  const R = (c * c / 4 + sag * sag) / (2 * sag);
  // 行进方向 a→b 的右侧：a 在上、b 在下（向下行进）时右侧为页面左边，弧线鼓向右侧（逆时针 sweep=0）
  return `<path d="M ${fm(a[0])} ${fm(a[1])} A ${fm(R)} ${fm(R)} 0 0 0 ${fm(b[0])} ${fm(b[1])}" fill="none" stroke="${o.color || INK}" stroke-width="${o.w || 2.2}" stroke-linecap="round"/>`;
}

/**
 * 竖向触点：上端 (x,yTop) 为固定触点（带向左短臂），下端 (x,yBot) 为动触点铰点。
 * kind: 'no' 常开 | 'nc' 常闭 | 'km-no' 接触器常开 | 'km-nc' 接触器常闭
 * 右侧留空给文字/支路，左侧为刀片张开方向（按钮顶杆与标签放左侧）。
 */
export function contact(x, yTop, yBot, kind, o = {}) {
  const arm = o.arm ?? 14;
  const isNc = kind === 'nc' || kind === 'km-nc';
  const isKm = kind === 'km-no' || kind === 'km-nc';
  const tip = isNc ? [x - arm - 3, yTop - 4] : [x - arm - 8, yTop + 12];
  const sw = o.w ?? 2.2;
  let s = ln(x, yTop, x - arm, yTop, { w: sw });
  s += ln(x, yBot, tip[0], tip[1], { w: sw });
  if (isKm) {
    const a = [x + (tip[0] - x) * 0.26, yBot + (tip[1] - yBot) * 0.26];
    const b = [x + (tip[0] - x) * 0.74, yBot + (tip[1] - yBot) * 0.74];
    s += arcRight(a, b, 6.5, { w: sw });
  }
  return s;
}

/* 按钮顶杆（E 形，位于触点左侧，虚线连到刀片中部）。标签右对齐放在 x-44 处 */
export function btn(x, ym, o = {}) {
  const xb = x - 30;
  const sw = o.w ?? 2;
  let s = ln(xb, ym - 10, xb + 9, ym - 10, { w: sw }) + ln(xb, ym + 10, xb + 9, ym + 10, { w: sw }) + ln(xb, ym - 10, xb, ym + 10, { w: sw });
  s += ln(xb + 9, ym, x - 8, ym, { w: 1.6, dash: '4 3' });
  return s;
}

/* 竖向熔断器：从 (x,y) 到 (x,y+40) */
export function fuseV(x, y, o = {}) {
  const h = o.h ?? 40, wd = o.wd ?? 18;
  return rect(x - wd / 2, y, wd, h, { fill: PAPER, sw: 2.2 }) + ln(x, y, x, y + h, { w: 2.2 });
}
/* 横向熔断器：从 (x,y) 到 (x+40,y) */
export function fuseH(x, y, o = {}) {
  const wd = o.wd ?? 40, h = o.h ?? 16;
  return rect(x, y - h / 2, wd, h, { fill: PAPER, sw: 2.2 }) + ln(x, y, x + wd, y, { w: 2.2 });
}
/* 线圈：上端 (x,y)，下端 (x,y+h) */
export function coilV(x, y, o = {}) {
  const h = o.h ?? 44, wd = o.wd ?? 44;
  return rect(x - wd / 2, y, wd, h, { fill: PAPER, sw: 2.4 });
}
/* 热继电器主回路：方波元件 + 外框（xs 为各相列 x，yTop/yBot 为外框上下边） */
export function frBlock(xs, yTop, yBot, o = {}) {
  const padX = o.padX ?? 26, amp = o.amp ?? 9, m = o.m ?? 8;
  const x0 = Math.min(...xs) - padX, x1 = Math.max(...xs) + padX;
  const h = yBot - yTop, q = (h - 2 * m) / 4;
  let s = '';
  for (const x of xs) {
    const pts = [
      [x, yTop], [x, yTop + m], [x + amp, yTop + m], [x + amp, yTop + m + q],
      [x - amp, yTop + m + q], [x - amp, yTop + m + 2 * q], [x + amp, yTop + m + 2 * q],
      [x + amp, yTop + m + 3 * q], [x - amp, yTop + m + 3 * q], [x - amp, yTop + m + 4 * q],
      [x, yTop + m + 4 * q], [x, yBot],
    ];
    s += wire(pts, { w: 2.2 });
  }
  s += rect(x0, yTop, x1 - x0, h, { fill: 'none', sw: 2.2, rx: 8 });
  return s;
}
/* 三相异步电动机 */
export function motor(cx, cy, r = 52, o = {}) {
  return circle(cx, cy, r, { fill: PAPER, sw: 2.4 })
    + txt(cx, cy + 5, 'M', { size: 26, anchor: 'middle', weight: 800 })
    + txt(cx, cy + 25, o.sub ?? '3~', { size: 13.5, anchor: 'middle', weight: 700, color: INK2 });
}
/* 接地符号：从 (x,y) 向下画三横 */
export function ground(x, y) {
  return ln(x - 16, y, x + 16, y, { w: 2.4 }) + ln(x - 10, y + 7, x + 10, y + 7, { w: 2.4 }) + ln(x - 4, y + 14, x + 4, y + 14, { w: 2.4 });
}
/* 小号端子号 */
export function pin(x, y, s, anchor = 'end') {
  return txt(x, y, s, { size: 10.5, anchor, weight: 700, color: MUTED });
}
/* 图纸外框 + 标题 */
export function sheet({ w, h, title, sub = '', body }) {
  let s = `<rect x="0" y="0" width="${w}" height="${h}" fill="${PAPER}"/>`;
  s += txt(w / 2, 38, title, { size: 20.5, anchor: 'middle', weight: 800 });
  if (sub) s += txt(w / 2, 59, sub, { size: 12.5, anchor: 'middle', weight: 600, color: MUTED });
  s += ln(26, 72, w - 26, 72, { w: 1.2, color: FRAME });
  s += body;
  return s;
}