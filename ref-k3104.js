// ref-k3104.js — K31-04 三相异步电动机电流测量（TA 电流互感器 + 电流表）控制电路
import {
  INK, INK2, MUTED, FAINT, PAPER, FRAME,
  ln, wire, dot, rect, circle, txt, hopH, contact, btn, fuseV, fuseH, coilV, frBlock, motor, ground, pin, sheet,
} from './ref-kit.js';

const W = 1000, H = 1130;
const c1 = 90, c2 = 210, c3 = 330;           // 主回路三列（加宽列距，给 TA 与电流表留位置）
const RA = 580;                               // 控制回路母线（FU2 上熔断器出线）
const RB = 490;                               // FU2 下熔断器出线（回 L2）
const Y_BOT = 800;                            // 控制回路底部回线（A2 回线）

let b = '';

/* ---------------- 主回路 ---------------- */
b += txt(c1, 100, 'L1', { anchor: 'middle', size: 15, weight: 800 })
  + txt(c2, 100, 'L2', { anchor: 'middle', size: 15, weight: 800 })
  + txt(c3, 100, 'L3', { anchor: 'middle', size: 15, weight: 800 });
b += ln(c1, 108, c1, 146) + ln(c2, 108, c2, 146) + ln(c3, 108, c3, 146);

// QF1 三极断路器 + 操作机构
[c1, c2, c3].forEach((x, i) => {
  b += contact(x, 146, 194, 'no');
  b += pin(x + 9, 138, String(i * 2 + 1), 'start') + pin(x + 9, 210, String(i * 2 + 2), 'start');
});
b += ln(76, 185, 230, 185, { w: 1.8, dash: '6 4' });
b += rect(56, 175, 20, 20, { fill: PAPER, sw: 2 }) + ln(66, 175, 66, 195, { w: 2 }) + ln(56, 185, 76, 185, { w: 2 })
  + ln(66, 195, 66, 203, { w: 2.4 }) + ln(52, 203, 80, 203, { w: 2.4 });
b += txt(84, 122, 'QF1', { anchor: 'end', size: 15, weight: 800 }) + txt(84, 139, '3P 断路器', { anchor: 'end', size: 11, weight: 600, color: MUTED });

// 主回路列（QF1 出线 → FU1 进线）
[c1, c2, c3].forEach((x) => { b += ln(x, 194, x, 300); });

// 控制电源取自 QF1 出线侧（FU1 之前）
b += dot(c1, 214) + hopH(c1, 520, 214, [c2, c3]);
b += fuseH(520, 214) + ln(560, 214, RA, 214);
b += dot(c2, 240) + hopH(c2, 450, 240, [c3]);
b += fuseH(450, 240) + ln(490, 240, RB, 240);
b += txt(540, 196, 'FU2', { anchor: 'middle', size: 15, weight: 800 });
b += pin(526, 241, '1', 'start') + pin(554, 241, '2', 'end') + pin(456, 267, '3', 'start') + pin(484, 267, '4', 'end');
b += txt(446, 231, '取 L1、L2 两相 380V', { anchor: 'end', size: 11, weight: 600, color: MUTED });

// FU1 三相熔断器
[c1, c2, c3].forEach((x, i) => {
  b += fuseV(x, 300);
  b += pin(x - 14, 296, String(i * 2 + 1)) + pin(x - 14, 352, String(i * 2 + 2));
});
b += txt(c1 - 22, 326, 'FU1', { anchor: 'end', size: 15, weight: 800 });

// FU1 出线 → KM1 主触点
[c1, c2, c3].forEach((x) => { b += ln(x, 340, x, 418); });
b += txt(362, 372, 'FU1 出线 → KM1 进线', { size: 11.5, weight: 600, color: MUTED });

// KM1 主触点（三极一排）
[c1, c2, c3].forEach((x) => { b += contact(x, 418, 462, 'km-no'); });
b += txt(c1 - 22, 446, 'KM1', { anchor: 'end', size: 15, weight: 800 });
b += txt(c1 - 22, 462, '主触点', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
[[c1, 'L1'], [c2, 'L2'], [c3, 'L3']].forEach(([x, s]) => {
  b += txt(x - 12, 478, s, { anchor: 'end', size: 12.5, weight: 700, color: INK2 });
});

// KM1 出线 → TA1–TA3 一次侧（P1 进、P2 出）
const TA_Y = 506, TA_H = 60, TA_HALF = 24;
const TAs = [[c1, 'TA1'], [c2, 'TA2'], [c3, 'TA3']];
b += ln(c1, 462, c1, TA_Y) + ln(c2, 462, c2, TA_Y) + ln(c3, 462, c3, TA_Y);
TAs.forEach(([x, name]) => {
  // 电流互感器：一次侧导体穿过铁芯（矩形框），框内圆为二次绕组
  b += rect(x - TA_HALF, TA_Y, TA_HALF * 2, TA_H, { fill: PAPER, sw: 2.2, rx: 4 });
  b += circle(x - 10, TA_Y + TA_H / 2, 5.5, { fill: PAPER, sw: 1.8 });
  b += txt(x - 34, TA_Y + 26, name, { anchor: 'end', size: 14.5, weight: 800 });
  // 一次端子 P1 / P2
  b += pin(x + 8, TA_Y - 5, 'P1', 'start') + pin(x + 8, TA_Y + TA_H + 16, 'P2', 'start');
  // 二次端子 S1（上）/ S2（下）
  b += ln(x + TA_HALF, TA_Y + 10, x + TA_HALF + 10, TA_Y + 10, { w: 2 });
  b += ln(x + TA_HALF, TA_Y + TA_H - 10, x + TA_HALF + 10, TA_Y + TA_H - 10, { w: 2 });
  b += pin(x + TA_HALF + 4, TA_Y + 24, 'S1', 'start') + pin(x + TA_HALF + 4, TA_Y + 46, 'S2', 'start');
});
b += ln(c1, TA_Y + TA_H, c1, 612) + ln(c2, TA_Y + TA_H, c2, 612) + ln(c3, TA_Y + TA_H, c3, 612);

// TA 二次侧 S1 / S2 → 电流表 A1–A3 的 1 / 2 端（全部黑色导线）
const AM_X = [400, 470, 540], AM_Y = 536, AM_R = 19;
const S1_Y = [484, 490, 496], S2_Y = [596, 590, 584];
TAs.forEach(([x], i) => {
  const xs = x + TA_HALF + 10, ax = AM_X[i];
  const hops = [];
  if (i === 0) hops.push(c2, c3);
  if (i === 1) hops.push(c3, AM_X[0]);
  if (i === 2) hops.push(AM_X[0], AM_X[1]);
  // S1 支路：端子 → 右 → 上到走线层 → 跨线 → 表头上端（1 端）
  b += wire([[xs, TA_Y + 10], [xs + 6, TA_Y + 10], [xs + 6, S1_Y[i]]], { w: 2, color: '#1e293b' });
  b += hopH(xs + 6, ax, S1_Y[i], hops, { w: 2, r: 5, color: '#1e293b' });
  b += ln(ax, S1_Y[i], ax, AM_Y - AM_R, { w: 2, color: '#1e293b' });
  // S2 支路：端子 → 右 → 下到走线层 → 跨线 → 表头下端（2 端）
  b += wire([[xs, TA_Y + TA_H - 10], [xs + 6, TA_Y + TA_H - 10], [xs + 6, S2_Y[i]]], { w: 2, color: '#1e293b' });
  b += hopH(xs + 6, ax, S2_Y[i], hops, { w: 2, r: 5, color: '#1e293b' });
  b += ln(ax, S2_Y[i], ax, AM_Y + AM_R, { w: 2, color: '#1e293b' });
  // 电流表
  b += circle(ax, AM_Y, AM_R, { fill: PAPER, sw: 2.4 });
  b += txt(ax, AM_Y + 6.5, 'A', { anchor: 'middle', size: 19, weight: 800 });
  b += txt(ax - 8, AM_Y - AM_R - 5, 'A' + (i + 1), { anchor: 'end', size: 13, weight: 800 });
  b += pin(ax + 7, AM_Y - AM_R - 5, '1', 'start') + pin(ax + 7, AM_Y + AM_R + 18, '2', 'start');
});
b += txt(360, 640, 'TA 二次侧 S1/S2 → 电流表 A1–A3 的 1、2 端', { size: 11.5, weight: 700, color: INK2 });
b += txt(360, 658, '（二次侧严禁开路；S1 接 1 端、S2 接 2 端）', { size: 11, weight: 600, color: MUTED });

// FR 热继电器主回路元件
b += frBlock([c1, c2, c3], 612, 672);
b += txt(c1 - 34, 646, 'FR', { anchor: 'end', size: 15, weight: 800 });
['L1', 'L2', 'L3'].forEach((s, i) => { b += pin([c1, c2, c3][i] - 14, 604, s); });
['T1', 'T2', 'T3'].forEach((s, i) => { b += pin([c1, c2, c3][i] - 14, 688, s); });

// FR 出线 → 电动机 M
const mcx = c2, mcy = 910, mr = 54;
const dxu = Math.sqrt(mr * mr - 24 * 24);
b += wire([[c1, 672], [c1, mcy - 24], [mcx - dxu, mcy - 24]]);
b += ln(c2, 672, c2, mcy - mr);
b += wire([[c3, 672], [c3, mcy - 24], [mcx + dxu, mcy - 24]]);
b += txt(c1 - 14, 872, 'U', { anchor: 'end', size: 13, weight: 800 })
  + txt(c2 - 12, 838, 'V', { anchor: 'end', size: 13, weight: 800 })
  + txt(c3 + 16, 880, 'W', { anchor: 'start', size: 13, weight: 800 });
b += motor(mcx, mcy, mr);
// PE 保护线（外壳接地）
const dxpe = Math.sqrt(mr * mr - 20 * 20);
b += wire([[mcx - dxpe, mcy + 20], [86, mcy + 20], [86, 968]]);
b += ground(86, 968);
b += dot(86, mcy + 20);
b += txt(50, mcy + 25, 'PE', { anchor: 'start', size: 15, weight: 800 });

/* ---------------- 控制回路 ---------------- */
// FU2 上熔断器出线沿 RA 向下：FR(95-96) → SB2(1-2 停止) → 控制母线
b += ln(RA, 214, RA, 252);
b += contact(RA, 252, 300, 'nc');
b += txt(RA - 34, 277, 'FR', { anchor: 'end', size: 15, weight: 800 });
b += pin(RA + 12, 266, '95', 'start') + pin(RA + 12, 310, '96', 'start');
b += txt(RA + 48, 290, '95 进 96 出', { size: 13.5, weight: 700 });
b += ln(RA, 300, RA, 338);
b += contact(RA, 338, 386, 'nc') + btn(RA, 362);
b += txt(RA - 44, 367, 'SB2', { anchor: 'end', size: 15, weight: 800 });
b += pin(RA + 12, 352, '1', 'start') + pin(RA + 12, 394, '2', 'start');
b += txt(RA + 48, 350, 'SB2 停止按钮', { size: 12.5, weight: 700, color: INK2 })
  + txt(RA + 48, 368, '只用常闭 1-2（无铁片）', { size: 11.5, weight: 600, color: MUTED });
b += ln(RA, 386, RA, 420);
b += txt(RA + 10, 406, 'SB2:2 控制母线', { size: 11.5, weight: 600, color: MUTED });

// 启动支路：SB1(3-4) ∥ KM1(13-14 自锁) → KM1 线圈
const X_SB1 = 668, X_KM1S = 780;
b += ln(RA, 420, X_KM1S, 420);
b += dot(X_SB1, 420);
b += ln(X_SB1, 420, X_SB1, 442) + ln(X_SB1, 442, X_KM1S, 442) + dot(X_SB1, 442);
b += ln(X_SB1, 442, X_SB1, 456) + ln(X_KM1S, 442, X_KM1S, 456);
b += contact(X_SB1, 456, 504, 'no') + btn(X_SB1, 480);
b += contact(X_KM1S, 456, 504, 'km-no');
b += txt(X_SB1 - 44, 485, 'SB1', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_SB1 - 44, 501, '常开 3-4 启动', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
b += txt(X_KM1S + 24, 482, 'KM1', { anchor: 'start', size: 13.5, weight: 800 })
  + txt(X_KM1S + 24, 498, '自锁', { anchor: 'start', size: 10.5, weight: 700, color: MUTED });
b += pin(X_SB1 + 10, 460, '3', 'start') + pin(X_SB1 + 10, 516, '4', 'start');
b += pin(X_KM1S + 10, 460, '13', 'start') + pin(X_KM1S + 10, 516, '14', 'start');
b += ln(X_SB1, 504, X_SB1, 518) + ln(X_KM1S, 504, X_KM1S, 518) + ln(X_SB1, 518, X_KM1S, 518) + dot(X_SB1, 518);
b += ln(X_SB1, 518, X_SB1, 652);
b += coilV(X_SB1, 652, { h: 46 });
b += txt(X_SB1 - 32, 680, 'KM1', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_SB1 + 32, 662, 'A1 进', { size: 12, weight: 700, color: INK2 })
  + txt(X_SB1 + 32, 714, 'A2 出', { size: 12, weight: 700, color: INK2 });
b += ln(X_SB1, 698, X_SB1, Y_BOT);

// 底部回线 RB(FU2:4) → KM1:A2
b += ln(RB, 240, RB, Y_BOT) + ln(RB, Y_BOT, X_SB1, Y_BOT);
b += txt(RB + 10, 470, 'FU2:4 回 L2', { size: 11.5, weight: 600, color: MUTED, rotate: -90 });

// 灰显说明：SB1 常闭 1-2（互锁线）不接
b += rect(590, 852, 320, 56, { stroke: FAINT, sw: 1.5, rx: 8, dash: '6 4' });
b += txt(750, 876, 'SB1 的常闭触点 1-2 不接（互锁线不接）', { anchor: 'middle', size: 12.5, weight: 700, color: MUTED });
b += txt(750, 896, '图中以灰显虚线表示，仅作对照', { anchor: 'middle', size: 11.5, weight: 600, color: FAINT });

/* ---------------- 底部说明 ---------------- */
b += ln(26, 1000, W - 26, 1000, { w: 1.2, color: FRAME });
b += txt(40, 1022, '注 1：电流互感器 TA 一次侧串联在主回路中（KM1:Tk → TA:P1，TA:P2 → FR:Lk），不改变相序；二次侧 S1、S2 接电流表的 1、2 端。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1042, '注 2：TA 二次侧严禁开路——运行中拆表必须先短接 S1、S2；S1 为同名端（接表 1 端）、S2 接表 2 端，二次导线全部为黑色。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1062, '注 3：按钮口诀“有铁片为常开、无铁片为常闭”，T 字交叉处为导线连接点（实心圆点）；SB2 只用常闭 1-2，SB1 只用常开 3-4 并与 KM1 13-14 自锁触点并联。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1082, '注 4：控制回路取 L1、L2 两相 380V（不用 N 线），FU2:1 黄、FU2:3 绿；FU2:2、FU2:4 之后全为黑色控制线；主回路按相色 L1 黄 / L2 绿 / L3 红。', { size: 12.5, weight: 600, color: INK2 });

export const REF_K3104 = {
  w: W, h: H,
  title: 'K31-04 三相异步电动机电流测量电路',
  sub: '电子版参考原理图 · QF1 + FU1/FU2 + KM1 + TA1–TA3 / A1–A3 + FR · 按原图重绘',
  title_full: '三相异步电动机电流测量控制电路的接线',
  body: b,
};