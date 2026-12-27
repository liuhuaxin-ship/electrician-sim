// ref-k3103.js — K31-03 三相异步电动机单向连续运转（带点动）控制电路
import {
  INK, INK2, MUTED, FAINT, PAPER, FRAME,
  ln, wire, dot, rect, txt, hopH, contact, btn, fuseV, fuseH, coilV, frBlock, motor, ground, pin, sheet,
} from './ref-kit.js';

const W = 1000, H = 1130;
const c1 = 100, c2 = 170, c3 = 240;          // 主回路三列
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
b += txt(444, 231, '两相 380V 取电（L1、L2）', { anchor: 'end', size: 11.5, weight: 600, color: MUTED });

// FU1 三相熔断器
[c1, c2, c3].forEach((x, i) => {
  b += fuseV(x, 300);
  b += pin(x - 14, 296, String(i * 2 + 1)) + pin(x - 14, 352, String(i * 2 + 2));
});
b += txt(c1 - 22, 326, 'FU1', { anchor: 'end', size: 15, weight: 800 });

// FU1 出线 → KM1 主触点
[c1, c2, c3].forEach((x) => { b += ln(x, 340, x, 418); });
b += txt(290, 372, 'FU1 出线 → KM1 进线（L1 / L2 / L3）', { size: 11.5, weight: 600, color: MUTED });

// KM1 主触点（三极一排）
[c1, c2, c3].forEach((x) => { b += contact(x, 418, 462, 'km-no'); });
b += txt(c1 - 22, 446, 'KM1', { anchor: 'end', size: 15, weight: 800 });
b += txt(c1 - 22, 462, '主触点', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
[[c1, 'L1'], [c2, 'L2'], [c3, 'L3']].forEach(([x, s]) => {
  b += txt(x - 12, 486, s, { anchor: 'end', size: 12.5, weight: 700, color: INK2 });
});

// KM1 出线 → FR 热继电器主回路元件
b += ln(c1, 462, c1, 580) + ln(c2, 462, c2, 580) + ln(c3, 462, c3, 580);
b += txt(c2 + 14, 524, 'KM1:T1 / T2 / T3 → FR:L1 / L2 / L3', { size: 11.5, weight: 600, color: MUTED });
b += frBlock([c1, c2, c3], 580, 640);
b += txt(c1 - 34, 614, 'FR', { anchor: 'end', size: 15, weight: 800 });
['L1', 'L2', 'L3'].forEach((s, i) => { b += pin([c1, c2, c3][i] - 14, 574, s); });
['T1', 'T2', 'T3'].forEach((s, i) => { b += pin([c1, c2, c3][i] - 14, 656, s); });

// FR 出线 → 电动机 M
const mcx = c2, mcy = 896, mr = 54;
const dxu = Math.sqrt(mr * mr - 24 * 24);
b += wire([[c1, 640], [c1, 872], [mcx - dxu, 872]]);
b += ln(c2, 640, c2, mcy - mr);
b += wire([[c3, 640], [c3, 872], [mcx + dxu, 872]]);
b += txt(c1 - 14, 866, 'U', { anchor: 'end', size: 13, weight: 800 })
  + txt(c2 - 12, 834, 'V', { anchor: 'end', size: 13, weight: 800 })
  + txt(c3 + 16, 864, 'W', { anchor: 'start', size: 13, weight: 800 });
b += motor(mcx, mcy, mr);
// PE 保护线（外壳接地）
const dxpe = Math.sqrt(mr * mr - 20 * 20);
b += wire([[mcx - dxpe, mcy + 20], [86, mcy + 20], [86, 964]]);
b += ground(86, 964);
b += dot(86, mcy + 20);
b += txt(50, mcy + 25, 'PE', { anchor: 'start', size: 15, weight: 800 });

/* ---------------- 控制回路 ---------------- */
// FU2 上熔断器出线沿 RA 向下：FR(95-96) → SB3(1-2) → 控制母线
b += ln(RA, 214, RA, 252);
b += contact(RA, 252, 300, 'nc');
b += txt(RA - 34, 277, 'FR', { anchor: 'end', size: 15, weight: 800 });
b += pin(RA + 12, 266, '95', 'start') + pin(RA + 12, 310, '96', 'start');
b += txt(RA + 48, 290, '95 进 96 出', { size: 13.5, weight: 700 });
b += ln(RA, 300, RA, 338);
b += contact(RA, 338, 386, 'nc') + btn(RA, 362);
b += txt(RA - 44, 367, 'SB3', { anchor: 'end', size: 15, weight: 800 });
b += pin(RA + 12, 352, '1', 'start') + pin(RA + 12, 394, '2', 'start');
b += txt(RA + 48, 350, 'SB3 停止按钮', { size: 12.5, weight: 700, color: INK2 })
  + txt(RA + 48, 368, '只用常闭 1-2（无铁片）', { size: 11.5, weight: 600, color: MUTED });
b += ln(RA, 386, RA, 420);
b += txt(RA + 10, 406, 'SB3:2 控制母线', { size: 11.5, weight: 600, color: MUTED });

// 三条并联支路汇合于 KM1:A1（节点 Q）
const X_A = 652, X_B = 800, X_C = 920;        // 支路 A（SB2 常闭 + KM1 自锁）/ B（SB1）/ C（SB2 常开）
const Y_J = 630;                               // A1 汇合线
b += ln(RA, 420, X_C, 420);
b += dot(X_A, 420) + dot(X_B, 420);

// 支路 A：SB2 常闭 1-2 → KM1 常开 13-14（自锁）→ A1
b += ln(X_A, 420, X_A, 456);
b += contact(X_A, 456, 504, 'nc') + btn(X_A, 480);
b += txt(X_A - 44, 485, 'SB2', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_A - 44, 501, '常闭 1-2', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
b += pin(X_A + 10, 460, '1', 'start') + pin(X_A + 10, 516, '2', 'start');
b += ln(X_A, 504, X_A, 544);
b += contact(X_A, 544, 592, 'km-no');
b += txt(X_A - 32, 566, 'KM1', { anchor: 'end', size: 13.5, weight: 800 })
  + txt(X_A - 32, 582, '13-14 自锁', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
b += pin(X_A + 10, 548, '13', 'start') + pin(X_A + 10, 600, '14', 'start');
b += ln(X_A, 592, X_A, Y_J);

// 支路 B：SB1 常开 3-4（连续启动）
b += ln(X_B, 420, X_B, 456);
b += contact(X_B, 456, 504, 'no') + btn(X_B, 480);
b += txt(X_B - 44, 485, 'SB1', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_B - 44, 501, '常开 3-4 启动', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
b += pin(X_B + 10, 460, '3', 'start') + pin(X_B + 10, 516, '4', 'start');
b += ln(X_B, 504, X_B, Y_J);

// 支路 C：SB2 常开 3-4（点动）
b += ln(X_C, 420, X_C, 456);
b += contact(X_C, 456, 504, 'no') + btn(X_C, 480);
b += txt(X_C - 44, 485, 'SB2', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_C - 44, 501, '常开 3-4 点动', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
b += pin(X_C + 10, 460, '3', 'start') + pin(X_C + 10, 516, '4', 'start');
b += ln(X_C, 504, X_C, Y_J);

// A1 汇合线（三支路并联）→ KM1 线圈
b += ln(X_A, Y_J, X_C, Y_J);
b += dot(X_B, Y_J) + dot(X_C, Y_J);
b += ln(X_A, Y_J, X_A, 652);
b += coilV(X_A, 652, { h: 46 });
b += txt(X_A - 32, 680, 'KM1', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_A + 32, 662, 'A1 进', { size: 12, weight: 700, color: INK2 })
  + txt(X_A + 32, 714, 'A2 出', { size: 12, weight: 700, color: INK2 });
b += txt(X_A - 90, Y_J - 8, '三支路汇合于 A1', { anchor: 'middle', size: 11.5, weight: 600, color: MUTED });
b += ln(X_A, 698, X_A, Y_BOT);

// 底部回线 RB(FU2:4) → KM1:A2
b += ln(RB, 240, RB, Y_BOT) + ln(RB, Y_BOT, X_A, Y_BOT);
b += txt(RB + 10, 470, 'FU2:4 回 L2', { size: 11.5, weight: 600, color: MUTED, rotate: -90 });

// 灰显说明：SB1 的常闭 1-2 互锁线不接
b += rect(540, 852, 330, 56, { stroke: FAINT, sw: 1.5, rx: 8, dash: '6 4' });
b += txt(705, 876, '灰显说明：SB1 的常闭触点 1-2 互锁线不接', { anchor: 'middle', size: 12.5, weight: 700, color: MUTED });
b += txt(705, 896, '（原图此支路保留作参考，本电路不接出导线）', { anchor: 'middle', size: 11.5, weight: 600, color: FAINT });

/* ---------------- 底部说明 ---------------- */
b += ln(26, 990, W - 26, 990, { w: 1.2, color: FRAME });
b += txt(40, 1012, '注 1：连续运转（自锁）——按下 SB1（常开 3-4），KM1 线圈得电吸合，KM1 13-14 闭合；松开 SB1 后电流经 SB2 常闭 1-2 → KM1 13-14 继续供电，电机保持运转。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1032, '注 2：点动——按住 SB2 时其常闭 1-2 先断开自锁支路、常开 3-4 闭合给 KM1:A1 供电，KM1 吸合；松开 SB2 即失电释放，电机停转。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1052, '注 3：按钮口诀“有铁片为常开、无铁片为常闭”；SB3 只用常闭 1-2；热继电器“95 进 96 出”；线圈“A1 进线、A2 出线”。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1072, '注 4：控制回路取 L1、L2 两相 380V（不用 N 线），FU2:1 黄、FU2:3 绿；FU2:2、FU2:4 之后全为黑色控制线；主回路按相色 L1 黄 / L2 绿 / L3 红，PE 为黄绿双色线。', { size: 12.5, weight: 600, color: INK2 });

export const REF_K3103 = {
  w: W, h: H,
  title: 'K31-03 单向连续运转（带点动）控制电路',
  sub: '电子版参考原理图 · QF1 + FU1/FU2 + KM1 + FR + SB1 启动 / SB2 点动 / SB3 停止 · 按原图重绘',
  title_full: '三相异步电动机单向连续运转（带点动）控制电路的接线',
  body: b,
};