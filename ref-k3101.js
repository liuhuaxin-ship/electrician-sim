// ref-k3101.js — K31-01 低压配电箱安装接线（单相三线进线 · QF1 总开关 + SPD + 零排 N / 地排 PE + QF2–QF5）
import {
  INK, INK2, MUTED, FAINT, PAPER, FRAME,
  ln, wire, dot, rect, circle, txt, hopH, contact, pin, ground, sheet,
} from './ref-kit.js';

const W = 950, H = 880;
const X_L1 = 150, X_N1 = 210;                 // QF1 的 L 极 / N 极
const BUS_Y = 290;                             // L 出线母线
const X_SPD = 350, X_SPD_L = 334, X_SPD_N = 366;   // SPD（L 在左、N 在右、PE 在下）
const X_Q2L = 530, X_Q2N = 580, X_Q3L = 650, X_Q3N = 700, X_Q4 = 790, X_Q5 = 870;
const N_BAR_Y = 560, N_BAR_X0 = 340, N_BAR_X1 = 724;
const PE_BAR_Y = 668, PE_BAR_X0 = 104, PE_BAR_X1 = 430;

let b = '';

/* ---------------- 顶部功能分区条 ---------------- */
const zones = [
  [40, 232, '总开关'],
  [232, 486, '电涌保护'],
  [486, 618, '厨卫插座开关'],
  [618, 760, '房间插座开关'],
  [760, 848, '照明 1'],
  [848, 910, '照明 2'],
];
zones.forEach(([x0, x1, name]) => {
  b += rect(x0, 88, x1 - x0, 38, { fill: '#f8fafc', sw: 1.8 });
  b += txt((x0 + x1) / 2, 113, name, { anchor: 'middle', size: 13.5, weight: 800, color: INK });
});

/* ---------------- 电源进线：L → QF1:1，N → QF1:3，PE → 地排 PE ---------------- */
b += txt(44, 142, '电源进线', { size: 11.5, weight: 700, color: MUTED });
b += ln(78, 190, X_L1, 190);
b += wire([[78, 168], [184, 168], [184, 190], [X_N1, 190]]);
b += wire([[78, 268], [104, 268], [104, PE_BAR_Y]]);
b += txt(70, 195, 'L', { anchor: 'end', size: 15, weight: 800 })
  + txt(70, 173, 'N', { anchor: 'end', size: 15, weight: 800 })
  + txt(70, 273, 'PE', { anchor: 'end', size: 15, weight: 800 });
b += txt(92, 160, 'BV-4.0mm²', { size: 11, weight: 700, color: INK2 });

/* ---------------- QF1 总开关（2P） ---------------- */
b += contact(X_L1, 190, 238, 'no') + contact(X_N1, 190, 238, 'no');
b += ln(X_L1 - 4, 234, X_N1 - 4, 234, { w: 1.8, dash: '5 3' });
b += pin(X_L1 - 8, 183, '1') + pin(X_L1 - 8, 256, '2');
b += pin(X_N1 + 8, 183, '3', 'start') + pin(X_N1 + 8, 256, '4', 'start');
b += txt(252, 142, 'QF1', { anchor: 'middle', size: 14.5, weight: 800 });
b += txt(252, 158, '2P 总开关', { anchor: 'middle', size: 10.5, weight: 600, color: MUTED });

/* ---------------- L 出线母线（QF1:T1 → 各分路与 SPD） ---------------- */
b += ln(X_L1, 238, X_L1, BUS_Y);
b += ln(X_L1, BUS_Y, X_Q5, BUS_Y);
[X_SPD_L, X_Q2L, X_Q3L, X_Q4].forEach((x) => { b += dot(x, BUS_Y); });
b += txt(430, 279, 'BV-2.5mm²', { anchor: 'middle', size: 11, weight: 700, color: INK2 });
b += txt(746, 279, 'BV-1.5mm²', { anchor: 'middle', size: 11, weight: 700, color: INK2 });

/* ---------------- SPD 电涌保护器（L、N 取自 L 母线与零排，PE 接地排） ---------------- */
b += ln(X_SPD_L, BUS_Y, X_SPD_L, 362);                 // L 进线取自 L 母线
b += wire([[X_SPD_N, 362], [X_SPD_N, 320], [436, 320], [436, N_BAR_Y]]);   // N 进线取自零排（经 436 列上引）
b += dot(436, N_BAR_Y);
b += rect(312, 362, 78, 74, { fill: PAPER, sw: 2.2, rx: 4 });
// 内部：L、N 端子汇入压敏电阻（矩形 + 斜箭头），下端经 PE 端子引出
b += ln(X_SPD_L, 362, X_SPD_L, 378) + ln(X_SPD_N, 362, X_SPD_N, 378) + ln(X_SPD_L, 378, X_SPD_N, 378, { w: 1.8 });
b += rect(X_SPD - 12, 380, 24, 28, { fill: PAPER, sw: 2 }) + ln(X_SPD - 12, 412, X_SPD + 12, 376, { w: 1.8 });
b += ln(X_SPD, 408, X_SPD, 436);
b += txt(304, 392, 'SPD', { anchor: 'end', size: 14.5, weight: 800 });
b += txt(304, 408, '电涌保护器', { anchor: 'end', size: 10.5, weight: 600, color: MUTED });
b += pin(X_SPD_L - 6, 356, 'L', 'end') + pin(X_SPD_N + 6, 356, 'N', 'start');
b += pin(X_SPD + 8, 452, 'PE', 'start');
b += ln(X_SPD, 436, X_SPD, PE_BAR_Y);                  // SPD:PE → 地排 PE
b += dot(X_SPD, PE_BAR_Y + 7, 3.6);

/* ---------------- 分路开关 QF2 / QF3（2P）与 QF4 / QF5（1P） ---------------- */
function breaker2P(xl, xn, name, zoneName) {
  let s = '';
  // L 进线取自 L 母线；N 进线取自零排（N 汇流线 y=338 自 436 列引向各 N 极）
  s += ln(xl, BUS_Y, xl, 392);
  s += ln(xn, 338, xn, 392);
  s += contact(xl, 392, 440, 'no') + contact(xn, 392, 440, 'no');
  s += ln(xl - 4, 436, xn - 4, 436, { w: 1.8, dash: '5 3' });    // 2P 同拨联动
  s += pin(xl - 8, 388, 'L', 'end') + pin(xn + 8, 388, 'N', 'start');
  s += pin(xl - 8, 456, 'T1', 'end') + pin(xn + 8, 454, 'T2', 'start');
  s += txt(xl - 30, 414, name, { anchor: 'end', size: 14.5, weight: 800 });
  s += txt(xl - 30, 430, zoneName, { anchor: 'end', size: 10.5, weight: 600, color: MUTED });
  // 出线端（T1/T2）空置，不接负载
  s += ln(xl, 440, xl, 476) + ln(xn, 440, xn, 476);
  s += txt(xl - 22, 478, '出线空置', { anchor: 'end', size: 10.5, weight: 600, color: FAINT });
  return s;
}
b += breaker2P(X_Q2L, X_Q2N, 'QF2', '厨卫插座');
b += breaker2P(X_Q3L, X_Q3N, 'QF3', '房间插座');

// N 汇流线：零排 436 列 → QF2:N、QF3:N（跨越 L 进线处以半圆跨线表示不连接）
b += ln(436, 320, 436, 338);
b += hopH(436, X_Q3N, 338, [X_Q2L, X_Q3L], { w: 2 });
b += dot(X_Q2N, 338) + dot(X_Q3N, 338);

function breaker1P(x, name, zoneName) {
  let s = '';
  s += ln(x, BUS_Y, x, 392);
  s += contact(x, 392, 440, 'no');
  s += pin(x - 8, 388, 'L', 'end');
  s += txt(x - 30, 414, name, { anchor: 'end', size: 14.5, weight: 800 });
  s += txt(x - 30, 430, zoneName, { anchor: 'end', size: 10.5, weight: 600, color: MUTED });
  s += ln(x, 440, x, 476);
  s += txt(x - 22, 478, '出线空置', { anchor: 'end', size: 10.5, weight: 600, color: FAINT });
  return s;
}
b += breaker1P(X_Q4, 'QF4', '照明 1');
b += breaker1P(X_Q5, 'QF5', '照明 2');

/* ---------------- 零排 N 与 地排 PE（严格分开） ---------------- */
// QF1:T2（N 出线）→ 零排
b += wire([[X_N1, 238], [X_N1, 540], [352, 540], [352, N_BAR_Y]]);
b += rect(N_BAR_X0, N_BAR_Y, N_BAR_X1 - N_BAR_X0, 14, { fill: PAPER, sw: 2.2 });
[352, 436].forEach((x) => { b += dot(x, N_BAR_Y + 7, 3.6); });
[382, 404, 468, 492, 516, 608, 632, 656, 676, 706].forEach((x) => { b += circle(x, N_BAR_Y + 7, 5.2, { fill: PAPER, sw: 1.8 }); });
b += txt(N_BAR_X0 - 8, N_BAR_Y + 11, '零排 N', { anchor: 'end', size: 13.5, weight: 800 });
b += txt(226, 531, 'N（工作零线）', { size: 11.5, weight: 700, color: INK2 });
b += txt(600, N_BAR_Y - 12, '零排分接 SPD:N、QF2:N、QF3:N', { anchor: 'middle', size: 11, weight: 600, color: MUTED });

// 地排 PE：PWR:PE 与 SPD:PE 接地排；与零排严格分开
b += rect(PE_BAR_X0, PE_BAR_Y, PE_BAR_X1 - PE_BAR_X0, 14, { fill: PAPER, sw: 2.2 });
b += dot(104, PE_BAR_Y + 7, 3.6);
[132, 164, 196, 228, 260, 292, 324, 396].forEach((x) => { b += circle(x, PE_BAR_Y + 7, 5.2, { fill: PAPER, sw: 1.8 }); });
b += txt(PE_BAR_X1 + 10, PE_BAR_Y + 11, '地排 PE', { anchor: 'start', size: 13.5, weight: 800 });
b += ln(132, 682, 132, 708, { w: 2 }) + ground(132, 708);
b += txt(132, 748, 'PE 保护接地', { anchor: 'middle', size: 10.5, weight: 600, color: MUTED });
b += txt(238, 612, '零排与地排严禁短接', { anchor: 'middle', size: 11.5, weight: 700, color: MUTED });

/* ---------------- 底部说明 ---------------- */
b += ln(26, 780, W - 26, 780, { w: 1.2, color: FRAME });
b += txt(40, 802, '注 1：在接地端子上做环形端子，并用螺丝固定；零排 N 与地排 PE 严格分开，工作零线走零排、保护线从电源直接进地排。', { size: 12, weight: 600, color: INK2 });
b += txt(40, 822, '注 2：L 回路用黄色线（进线 BV-4.0mm²，母线 BV-2.5mm²，照明支路 BV-1.5mm²）；N 回路用淡蓝色线；PE 回路用黄绿双色线。', { size: 12, weight: 600, color: INK2 });
b += txt(40, 842, '注 3：QF1 为 2P 总开关（L、N 同拨）；QF2、QF3 为 2P（L、N 同时进、同时出）；QF4、QF5 为 1P，只断相线，零线不进 1P 开关；各分路出线空置。', { size: 12, weight: 600, color: INK2 });

export const REF_K3101 = {
  w: W, h: H,
  title: 'K31-01 低压配电箱安装接线',
  sub: '电子版参考原理图 · 单相三线进线 · QF1 + SPD + 零排 N / 地排 PE + 分路 QF2–QF5 · 按原图重绘',
  title_full: '低压配电箱安装接线',
  body: b,
};