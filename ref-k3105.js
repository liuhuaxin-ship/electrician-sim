// ref-k3105.js — K31-05 三相异步电动机正反转运行电路（接触器互锁正反转，KM2 出线换相）
import {
  INK, INK2, MUTED, PAPER, FRAME,
  ln, wire, dot, rect, txt, hopH, contact, btn, fuseV, fuseH, coilV, frBlock, motor, ground, pin, sheet,
} from './ref-kit.js';

const W = 1060, H = 1130;
const c1 = 100, c2 = 170, c3 = 240;          // KM1 三极列
const c4 = 320, c5 = 390, c6 = 460;          // KM2 三极列
const RA = 580;                               // 控制回路母线（FU2 上熔断器出线）
const RB = 490;                               // FU2 下熔断器出线（回 L2）
const Y_BOT = 792;                            // 控制回路底部回线（A2 公共回线）

let b = '';

/* ---------------- 主回路 ---------------- */
// 电源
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

// FU1 三相熔断器
[c1, c2, c3].forEach((x, i) => {
  b += fuseV(x, 300);
  b += pin(x - 14, 296, String(i * 2 + 1)) + pin(x - 14, 352, String(i * 2 + 2));
});
b += txt(c1 - 22, 326, 'FU1', { anchor: 'end', size: 15, weight: 800 });

// FU1 出线并接 KM2 进线（同相序，阶梯跨线）
b += dot(c1, 366) + hopH(c1, c4, 366, [c2, c3]) + ln(c4, 366, c4, 418);
b += dot(c2, 380) + hopH(c2, c5, 380, [c3]) + ln(c5, 380, c5, 418);
b += dot(c3, 394) + hopH(c3, c6, 394, [c4, c5]) + ln(c6, 394, c6, 418);
[c1, c2, c3].forEach((x) => { b += ln(x, 340, x, 418); });
b += txt(268, 348, 'FU1 出线 → KM1/KM2 进线（同相序）', { size: 11.5, weight: 600, color: MUTED });

// KM1 / KM2 主触点（六极一排，虚线联动）
[c1, c2, c3, c4, c5, c6].forEach((x) => { b += contact(x, 418, 462, 'km-no'); });
b += ln(88, 452, 456, 452, { w: 1.8, dash: '6 4' });
b += txt(64, 446, 'KM1', { anchor: 'end', size: 15, weight: 800 });
b += txt(504, 446, 'KM2', { anchor: 'start', size: 14.5, weight: 800 });   // 让开 x=490 的 FU2:4 竖直回线
[[c1, 'L1'], [c2, 'L2'], [c3, 'L3'], [c4, 'L1'], [c5, 'L2'], [c6, 'L3']].forEach(([x, s]) => {
  b += txt(x - 12, 486, s, { anchor: 'end', size: 12.5, weight: 700, color: INK2 });
});

// 出线：KM1 正序并接 FR；KM2 出线换相（L1、L3 对调）
b += ln(c1, 462, c1, 580) + ln(c2, 462, c2, 580) + ln(c3, 462, c3, 580);
b += wire([[c4, 462], [c4, 506], [c3, 506]]);
b += wire([[c5, 462], [c5, 522]]) + hopH(c5, c2, 522, [c3]);
b += wire([[c6, 462], [c6, 538]]) + hopH(c6, c1, 538, [c3, c2]);
b += dot(c3, 506) + dot(c2, 522) + dot(c1, 538);
b += txt(280, 556, 'KM2 出线换相：L1、L3 两相对调', { size: 12.5, weight: 700, color: INK2 });
b += txt(266, 573, 'KM2:T1→FR:L3、T2→FR:L2、T3→FR:L1', { size: 10.5, weight: 600, color: MUTED });   // 右端与上一行对齐（≈470），避开 x=490 回线

// FR 热继电器主回路元件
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
b += txt(RA + 48, 352, '有铁片为常开', { size: 12.5, weight: 600, color: INK2 })
  + txt(RA + 48, 370, '无铁片为常闭', { size: 12.5, weight: 600, color: INK2 });
b += ln(RA, 386, RA, 420);
b += txt(RA + 10, 406, 'SB3:2 控制母线', { size: 11.5, weight: 600, color: MUTED });

// 控制母线 J1
const X_SB1 = 668, X_KM1S = 754, X_SB2 = 896, X_KM2S = 978;
b += ln(RA, 420, X_SB2, 420);
b += dot(RA, 420) + dot(X_SB1, 420);

// 左支路：SB1(3-4) ∥ KM1(13-14 自锁) → KM2(21-22 互锁) → KM1 线圈
b += ln(X_SB1, 420, X_SB1, 442) + ln(X_SB1, 442, X_KM1S, 442) + dot(X_SB1, 442);
b += ln(X_SB1, 442, X_SB1, 456) + ln(X_KM1S, 442, X_KM1S, 456);
b += contact(X_SB1, 456, 504, 'no') + btn(X_SB1, 480);
b += contact(X_KM1S, 456, 504, 'km-no');
b += txt(X_SB1 - 44, 485, 'SB1', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_KM1S + 24, 482, 'KM1', { anchor: 'start', size: 13.5, weight: 800 })
  + txt(X_KM1S + 24, 498, '自锁', { anchor: 'start', size: 10.5, weight: 700, color: MUTED });
b += pin(X_SB1 + 10, 460, '3', 'start') + pin(X_SB1 + 10, 512, '4', 'start');
b += pin(X_KM1S + 10, 460, '13', 'start') + pin(X_KM1S + 10, 512, '14', 'start');
b += ln(X_SB1, 504, X_SB1, 518) + ln(X_KM1S, 504, X_KM1S, 518) + ln(X_SB1, 518, X_KM1S, 518) + dot(X_SB1, 518);
b += ln(X_SB1, 518, X_SB1, 552);
b += contact(X_SB1, 552, 600, 'km-nc');
b += txt(X_SB1 - 28, 578, 'KM2', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_SB1 - 28, 594, '21-22 互锁', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
b += pin(X_SB1 + 10, 556, '21', 'start') + pin(X_SB1 + 10, 610, '22', 'start');
b += ln(X_SB1, 600, X_SB1, 650);
b += coilV(X_SB1, 650, { h: 46 });
b += txt(X_SB1 - 30, 678, 'KM1', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_SB1 + 32, 660, 'A1 进', { size: 12, weight: 700, color: INK2 })
  + txt(X_SB1 + 32, 712, 'A2 出', { size: 12, weight: 700, color: INK2 });
b += ln(X_SB1, 696, X_SB1, Y_BOT);

// 右支路：SB2(3-4) ∥ KM2(13-14 自锁) → KM1(21-22 互锁) → KM2 线圈
b += ln(X_SB2, 420, X_SB2, 442) + ln(X_SB2, 442, X_KM2S, 442) + dot(X_SB2, 442);
b += ln(X_SB2, 442, X_SB2, 456) + ln(X_KM2S, 442, X_KM2S, 456);
b += contact(X_SB2, 456, 504, 'no') + btn(X_SB2, 480);
b += contact(X_KM2S, 456, 504, 'km-no');
b += txt(X_SB2 - 44, 485, 'SB2', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_KM2S + 24, 482, 'KM2', { anchor: 'start', size: 13.5, weight: 800 })
  + txt(X_KM2S + 24, 498, '自锁', { anchor: 'start', size: 10.5, weight: 700, color: MUTED });
b += pin(X_SB2 + 10, 460, '3', 'start') + pin(X_SB2 + 10, 512, '4', 'start');
b += pin(X_KM2S + 10, 460, '13', 'start') + pin(X_KM2S + 10, 512, '14', 'start');
b += ln(X_SB2, 504, X_SB2, 518) + ln(X_KM2S, 504, X_KM2S, 518) + ln(X_SB2, 518, X_KM2S, 518) + dot(X_SB2, 518);
b += ln(X_SB2, 518, X_SB2, 552);
b += contact(X_SB2, 552, 600, 'km-nc');
b += txt(X_SB2 - 28, 578, 'KM1', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_SB2 - 28, 594, '21-22 互锁', { anchor: 'end', size: 10.5, weight: 700, color: MUTED });
b += pin(X_SB2 + 10, 556, '21', 'start') + pin(X_SB2 + 10, 610, '22', 'start');
b += ln(X_SB2, 600, X_SB2, 650);
b += coilV(X_SB2, 650, { h: 46 });
b += txt(X_SB2 - 30, 678, 'KM2', { anchor: 'end', size: 15, weight: 800 });
b += txt(X_SB2 + 32, 660, 'A1 进', { size: 12, weight: 700, color: INK2 })
  + txt(X_SB2 + 32, 712, 'A2 出', { size: 12, weight: 700, color: INK2 });
b += ln(X_SB2, 696, X_SB2, Y_BOT);

// 底部回线 RB(FU2:4) → KM1:A2、KM2:A2
b += ln(RB, 240, RB, Y_BOT) + ln(RB, Y_BOT, X_SB2, Y_BOT);
b += dot(X_SB1, Y_BOT);

/* ---------------- 底部说明 ---------------- */
b += ln(26, 1000, W - 26, 1000, { w: 1.2, color: FRAME });
b += txt(40, 1022, '注 1：KM1、KM2 进线相序相同（均取 FU1 出线的 L1 / L2 / L3），换相在出线端完成：KM2 吸合时 L1、L3 对调，电动机反转。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1042, '注 2：SB1、SB2 只用常开 3-4，无按钮联锁；互锁由 KM2 21-22（串在 KM1 线圈支路）与 KM1 21-22（串在 KM2 线圈支路）完成。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1062, '注 3：主回路线色按所带电源相色：L1 黄、L2 绿、L3 红（KM2 出线换相线按出线端所带相色）；PWR:PE→M:PE 用黄绿双色线。', { size: 12.5, weight: 600, color: INK2 });
b += txt(40, 1082, '注 4：控制回路取 L1、L2 两相 380V（不用 N 线），FU2:1 黄、FU2:3 绿；FU2:2、FU2:4 之后全为黑色控制线。', { size: 12.5, weight: 600, color: INK2 });

export const REF_K3105 = {
  w: W, h: H,
  title: 'K31-05 三相异步电动机正反转运行电路',
  sub: '电子版参考原理图 · 接触器互锁正反转（KM2 出线换相）· 按原图重绘',
  title_full: '三相异步电动机正反转运行电路的接线',
  body: b,
};