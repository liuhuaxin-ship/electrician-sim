// ref-k3102.js — K31-02 单相电能表带照明电路的接线（KWH + QF1 + QF2 漏保 → XS；QF3 → S3 单控灯管 / S1–S2 双控灯泡）
import {
  INK, INK2, MUTED, FAINT, PAPER, FRAME,
  ln, wire, dpath, dot, openDot, rect, circle, txt, hopH, contact, btn, pin, sheet,
} from './ref-kit.js';

const W = 1000, H = 1190;
const X_K1 = 100, X_K2 = 180, X_K3 = 250, X_K4 = 310;   // KWH 端子 1 / 2 / 3 / 4
const X_QL = 180, X_QN = 310;                           // 主相线 L 列 / 工作零线 N 列
const Y_MB = 244;                                       // 电能表下沿（端子所在高度）

let b = '';

/* ---------------- 电能表 KWH：1-2 电流线圈、3-4 电压线圈 ---------------- */
function coilArc(xa, xb, y, n, r) {
  const step = (xb - xa) / n;
  let d = `M ${xa} ${y}`;
  for (let i = 0; i < n; i++) d += ` a ${r} ${r} 0 0 1 ${step} 0`;
  return dpath(d, { w: 2.2 });
}
b += rect(58, 94, 286, Y_MB - 94, { fill: PAPER, sw: 2.4, rx: 6 });
b += txt(74, 122, 'KWH', { size: 15.5, weight: 800 }) + txt(130, 122, '单相电能表', { size: 11.5, weight: 600, color: MUTED });
b += txt(334, 112, 'DD', { anchor: 'end', size: 10.5, weight: 700, color: FAINT });
// 电流线圈（1 进 2 出，串在 L 回路）
b += ln(X_K1, Y_MB, X_K1, 196) + ln(X_K2, Y_MB, X_K2, 196) + coilArc(X_K1, X_K2, 196, 4, 10);
b += txt((X_K1 + X_K2) / 2, 178, '电流线圈 1-2', { anchor: 'middle', size: 10.5, weight: 700, color: INK2 });
// 电压线圈（3 进 4 出，接 N）
b += ln(X_K3, Y_MB, X_K3, 204) + ln(X_K4, Y_MB, X_K4, 204) + coilArc(X_K3, X_K4, 204, 3, 10);
b += txt((X_K3 + X_K4) / 2, 178, '电压线圈 3-4', { anchor: 'middle', size: 10.5, weight: 700, color: INK2 });
// 端子号
b += pin(X_K1 - 8, 240, '1') + pin(X_K2 + 8, 240, '2', 'start') + pin(X_K3 - 8, 240, '3') + pin(X_K4 + 8, 240, '4', 'start');

/* ---------------- 电源进线 L / N / PE ---------------- */
b += txt(52, 268, '电源进线', { size: 11.5, weight: 700, color: MUTED });
// L → KWH:1；N → KWH:3（跨越 KWH:2→QF1:L 的导线，用半圆跨线表示不连接）
b += circle(72, 286, 5.5, { fill: PAPER, sw: 2.2 }) + txt(58, 291, 'L', { anchor: 'end', size: 15, weight: 800 });
b += wire([[77.5, 286], [X_K1, 286], [X_K1, Y_MB]]);
b += circle(72, 332, 5.5, { fill: PAPER, sw: 2.2 }) + txt(58, 337, 'N', { anchor: 'end', size: 15, weight: 800 });
b += hopH(77.5, X_K3, 332, [X_K2], { r: 7 }) + ln(X_K3, 332, X_K3, Y_MB);
// PE：不经过电能表与任何开关，直接引到插座 XS:PE
b += circle(72, 362, 5.5, { fill: PAPER, sw: 2.2 }) + txt(58, 367, 'PE', { anchor: 'end', size: 15, weight: 800 });
b += hopH(77.5, 760, 362, [X_K2, X_K4], { r: 7 }) + ln(760, 362, 760, 536);
b += txt(792, 352, 'PE 保护线直进插座（不经开关）', { size: 10.5, weight: 600, color: MUTED });

/* ---------------- KWH → QF1 总开关（2P） ---------------- */
b += ln(X_K2, Y_MB, X_QL, 390) + ln(X_K4, Y_MB, X_QN, 390);
b += contact(X_QL, 390, 438, 'no') + contact(X_QN, 390, 438, 'no');
b += ln(X_QL - 4, 434, X_QN - 4, 434, { w: 1.8, dash: '5 3' });
b += pin(X_QL - 8, 384, '1') + pin(X_QL - 8, 452, '2');
b += pin(X_QN + 8, 384, '3', 'start') + pin(X_QN + 8, 452, '4', 'start');
b += txt(334, 408, 'QF1', { size: 14.5, weight: 800 }) + txt(334, 424, '2P 总开关', { size: 10.5, weight: 600, color: MUTED });

/* ---------------- QF1 出线：L 母线（x=180）与 N 母线（x=310） ---------------- */
// L：QF1:T1 → 节点 (180,474) → 一路给 QF2、一路下行到 QF3:L（556 进）
// N：QF1:T2 → 节点 (310,500) → 一路给 QF2、一路下行到 QF3:N（556 进）
// 母线在 QF3 触点处断开，由 QF3 出线端（604）继续下行——导线不得从触点中间穿过
b += ln(X_QL, 438, X_QL, 556) + dot(X_QL, 474);
b += ln(X_QN, 438, X_QN, 556) + dot(X_QN, 500);

/* ---------------- QF2 漏电保护器（2P）→ 三孔插座 XS ---------------- */
const X_Q2L = 470, X_Q2N = 560;
b += hopH(X_QL, X_Q2L, 474, [X_QN], { r: 7 }) + ln(X_Q2L, 474, X_Q2L, 506);
b += hopH(X_QN, X_Q2N, 500, [X_Q2L], { r: 7 }) + ln(X_Q2N, 500, X_Q2N, 506);
b += contact(X_Q2L, 506, 554, 'no') + contact(X_Q2N, 506, 554, 'no');
b += ln(X_Q2L - 4, 550, X_Q2N - 4, 550, { w: 1.8, dash: '5 3' });
b += pin(X_Q2L + 8, 492, 'L', 'start') + pin(X_Q2N + 8, 494, 'N', 'start');
b += pin(X_Q2L - 8, 572, 'T1') + pin(X_Q2N + 8, 572, 'T2', 'start');
b += txt(436, 518, 'QF2', { anchor: 'end', size: 14.5, weight: 800 });
b += txt(436, 534, '漏电保护器', { anchor: 'end', size: 10.5, weight: 600, color: MUTED });

// 三孔插座 XS：圆 + 三个插孔（上 PE 竖孔、下 L / N 斜孔）
const XSX = 760, XSY = 580, XSR = 44;
const xsN = [726, 608], xsL = [794, 608];
b += circle(XSX, XSY, XSR, { fill: PAPER, sw: 2.4 });
b += rect(XSX - 5, 548, 10, 22, { fill: PAPER, sw: 2 });
b += ln(742, 603, 752, 595, { w: 6 }) + ln(768, 595, 778, 603, { w: 6 });
b += txt(748, 532, 'PE', { anchor: 'end', size: 11, weight: 700, color: INK2 });
b += txt(720, 601, 'N', { anchor: 'end', size: 11, weight: 700, color: INK2 });
b += txt(801, 601, 'L', { size: 11, weight: 700, color: INK2 });
b += txt(814, 574, 'XS', { size: 14.5, weight: 800 }) + txt(814, 590, '三孔插座', { size: 10.5, weight: 600, color: MUTED });
b += dot(xsL[0], xsL[1]) + dot(xsN[0], xsN[1]) + dot(XSX, 536);
// QF2:T1 → XS:L；QF2:T2 → XS:N
b += wire([[X_Q2L, 554], [X_Q2L, 664], [xsL[0], 664], [xsL[0], xsL[1]]]);
b += wire([[X_Q2N, 554], [X_Q2N, xsN[1]], [xsN[0], xsN[1]]]);

/* ---------------- QF3 照明支路（2P） ---------------- */
b += contact(X_QL, 556, 604, 'no') + contact(X_QN, 556, 604, 'no');
// QF3 出线：L 极 T1（180,604）→ 节点 (180,672)；N 极 T2（310,604）→ 节点 (310,726)
b += ln(X_QL, 604, X_QL, 672) + ln(X_QN, 604, X_QN, 726);
b += ln(X_QL - 4, 600, X_QN - 4, 600, { w: 1.8, dash: '5 3' });
b += pin(X_QL - 8, 550, 'L') + pin(X_QN + 8, 550, 'N', 'start');
b += pin(X_QL - 8, 620, 'T1') + pin(X_QN + 8, 620, 'T2', 'start');
b += txt(330, 580, 'QF3', { size: 14.5, weight: 800 }) + txt(330, 596, '2P 照明', { size: 10.5, weight: 600, color: MUTED });

/* ---------------- 日光灯单控支路：QF3:T1 → S3 → 镇流器 → 灯管（两根锡焊线） ---------------- */
const X_S3 = 426, BAL_X = 366, BAL_W = 180, BAL_Y = 790, BAL_H = 110;
const X_BL = 426, X_BN = 486;                              // 镇流器 L / N 进线（上沿）
const Y_BT1 = 825, Y_BT2 = 865;                             // 镇流器 T1 / T2 出线（左沿）
// S3 单控开关（竖放：上端 1 进、下端 2 出）
b += ln(X_QL, 672, X_S3, 672);
b += contact(X_S3, 672, 720, 'no') + btn(X_S3, 696);
b += ln(X_S3, 720, X_S3, BAL_Y);
b += txt(X_S3 - 48, 692, 'S3', { anchor: 'end', size: 14.5, weight: 800 });
b += txt(X_S3 - 48, 708, '单控', { anchor: 'end', size: 10.5, weight: 600, color: MUTED });
b += pin(X_S3 + 10, 663, '1', 'start') + pin(X_S3 + 10, 738, '2', 'start');

// 镇流器
b += rect(BAL_X, BAL_Y, BAL_W, BAL_H, { fill: PAPER, sw: 2.4 });
b += txt(BAL_X + BAL_W / 2, 842, '镇流器', { anchor: 'middle', size: 17, weight: 800 });
b += txt(BAL_X + BAL_W / 2, 864, 'BALLAST', { anchor: 'middle', size: 11, weight: 600, color: MUTED });
b += pin(X_BL + 8, 784, 'L', 'start') + pin(X_BN + 8, 784, 'N', 'start');
b += pin(BAL_X + 28, Y_BT1 - 8, 'T1', 'start') + pin(BAL_X + 28, Y_BT2 + 16, 'T2', 'start');

// 灯管 TUBE（左）
const TUB_X = 198, TUB_W = 124;
b += rect(TUB_X, 800, TUB_W, 80, { fill: PAPER, sw: 2.4, rx: 16 });
b += txt(TUB_X + TUB_W / 2, 838, '日光灯', { anchor: 'middle', size: 16, weight: 800 });
b += txt(TUB_X + TUB_W / 2, 858, 'TUBE 灯管', { anchor: 'middle', size: 10.5, weight: 600, color: MUTED });
b += pin(TUB_X + TUB_W - 10, Y_BT1 - 8, 'T1') + pin(TUB_X + TUB_W - 10, Y_BT2 - 8, 'T2');
// 两根锡焊线（黑色控制线）
const SW_X1 = TUB_X + TUB_W, SW_X2 = BAL_X;
b += ln(SW_X1, Y_BT1, SW_X2, Y_BT1, { w: 2.8 }) + dot(SW_X1, Y_BT1, 3.4) + dot(SW_X2, Y_BT1, 3.4);
b += ln(SW_X1, Y_BT2, SW_X2, Y_BT2, { w: 2.8 }) + dot(SW_X1, Y_BT2, 3.4) + dot(SW_X2, Y_BT2, 3.4);
b += txt(344, 926, '锡焊线（绞接搪锡）', { anchor: 'middle', size: 11.5, weight: 700, color: INK2 });
b += txt(344, 943, 'BALLAST:T1/T2 → TUBE:T1/T2（黑色线）', { anchor: 'middle', size: 10.5, weight: 600, color: MUTED });

// N 回路：QF3:T2 → 节点 (310,726) → 镇流器 N（x=486 下引）；同时沿 y=726 向右、x=960 下引给灯泡
b += dot(X_QN, 726);
b += hopH(X_QN, 960, 726, [X_S3], { r: 7 });
b += dot(X_BN, 726) + ln(X_BN, 726, X_BN, BAL_Y);
b += ln(960, 726, 960, 1060) + ln(960, 1060, 854, 1060) + ln(854, 1060, 854, 1000);

/* ---------------- 灯泡双控支路：QF3:T1 → S1:COM —L1/L2— S2:COM → 灯泡 EL ---------------- */
// L 馈线：节点 (180,672)（与 QF3:T1 下行线、S3 进线三线交汇，补连接圆点）→ 下行到底部 y=1040 → 右行 → 上行到 S1:COM
b += dot(X_QL, 672);
b += wire([[X_QL, 672], [X_QL, 1040], [560, 1040], [560, 930], [600, 930]]);
// S1（左，COM 在左）：公共端 pivot (600,930)，静触点 L1 (648,900)、L2 (648,960)
const S1X = 600, S2X = 760, Y_COM = 930, Y_L1 = 900, Y_L2 = 960;
const TH1 = 42;                                       // 静触点距 COM 铰点的水平距离
b += ln(S1X, Y_COM, S1X + TH1, Y_COM, { w: 2.2 });
b += openDot(S1X + TH1 + 6, Y_L1, 4.2) + openDot(S1X + TH1 + 6, Y_L2, 4.2);
b += ln(S1X + 4, Y_COM - 4, S1X + TH1, Y_L1 + 5, { w: 2.8 });          // 刀片：位置 1（打向 L1）
b += txt(S1X, 954, 'S1', { anchor: 'middle', size: 15, weight: 800 });
b += txt(S1X, 970, '双控开关', { anchor: 'middle', size: 10.5, weight: 600, color: MUTED });
// S2（右，COM 在右）
b += ln(S2X, Y_COM, S2X - TH1, Y_COM, { w: 2.2 });
b += openDot(S2X - TH1 - 6, Y_L1, 4.2) + openDot(S2X - TH1 - 6, Y_L2, 4.2);
b += ln(S2X - 4, Y_COM - 4, S2X - TH1, Y_L1 + 5, { w: 2.8 });
b += txt(S2X, 954, 'S2', { anchor: 'middle', size: 15, weight: 800 });
b += txt(S2X, 970, '双控开关', { anchor: 'middle', size: 10.5, weight: 600, color: MUTED });
// 两根联络线：L1—L1（上）、L2—L2（下）
const LK1A = S1X + TH1 + 10, LK1B = S2X - TH1 - 10;
b += ln(LK1A, Y_L1, LK1B, Y_L1) + ln(LK1A, Y_L2, LK1B, Y_L2);
b += pin(LK1A - 4, Y_L1 - 8, 'L1', 'start') + pin(LK1B + 4, Y_L1 - 8, 'L1', 'end');
b += pin(LK1A - 4, Y_L2 + 18, 'L2', 'start') + pin(LK1B + 4, Y_L2 + 18, 'L2', 'end');
b += pin(S1X - 48, Y_COM - 6, 'COM') + txt(S1X - 42, 950, '公共端', { anchor: 'end', size: 10.5, weight: 600, color: MUTED });
// S2 的 COM 引出线向右走 y=930：标签分列导线上、下方，避免压线
b += pin(S2X + 24, Y_COM - 12, 'COM', 'start') + txt(S2X + 24, Y_COM + 20, '公共端', { size: 10.5, weight: 600, color: MUTED });

// S2:COM → 灯泡 EL:L
const LMPX = 880, LMPY = 1000, LMPR = 26;
b += wire([[S2X, Y_COM], [940, Y_COM], [940, LMPY], [LMPX + LMPR, LMPY]]);
b += dot(S2X, Y_COM);
// 灯泡
b += circle(LMPX, LMPY, LMPR, { fill: PAPER, sw: 2.4 });
b += ln(LMPX - 16, LMPY - 16, LMPX + 16, LMPY + 16, { w: 2.2 }) + ln(LMPX - 16, LMPY + 16, LMPX + 16, LMPY - 16, { w: 2.2 });
b += txt(LMPX, 962, 'EL 灯泡', { anchor: 'middle', size: 14, weight: 800 });
b += pin(LMPX - 32, LMPY - 7, 'N') + pin(LMPX + 32, LMPY - 7, 'L', 'start');
b += dot(LMPX - LMPR, LMPY) + dot(LMPX + LMPR, LMPY);
b += txt(690, 1032, 'S1、S2 同位置 → 灯亮；不同位置 → 灯灭', { anchor: 'middle', size: 11.5, weight: 700, color: INK2 });

/* ---------------- 底部说明 ---------------- */
b += ln(26, 1085, W - 26, 1085, { w: 1.2, color: FRAME });
b += txt(40, 1108, '注 1：电能表 KWH 的 1 进 2 出为电流线圈（串在 L 回路），3 进 4 出为电压线圈（接 N）；L、N 不得接反，1-2 与 3-4 不得交叉。', { size: 12, weight: 600, color: INK2 });
b += txt(40, 1128, '注 2：QF2 为 2P 漏电保护器，L、N 同时进、同时出；插座 XS 的 PE 端不经过任何开关，由电源 PWR:PE 直接引入（黄绿双色线）。', { size: 12, weight: 600, color: INK2 });
b += txt(40, 1148, '注 3：双控——QF3:T1 → S1:COM，S1 与 S2 的 L1—L1、L2—L2 用两根联络线对应相连，S2:COM → 灯泡 EL；S1、S2 同位置灯亮、不同位置灯灭。', { size: 12, weight: 600, color: INK2 });
b += txt(40, 1168, '注 4：线色——L 回路用黄色线，N 回路用淡蓝色线，PE 用黄绿双色线；镇流器 T1/T2 到灯管 T1/T2 的两根锡焊线用黑色线（锡焊连接：绞接搪锡）。', { size: 12, weight: 600, color: INK2 });

export const REF_K3102 = {
  w: W, h: H,
  title: 'K31-02 单相电能表带照明电路',
  sub: '电子版参考原理图 · KWH + QF1 + QF2 漏保 → XS；QF3 → S3 单控灯管 / S1–S2 双控灯泡 · 按原图重绘',
  title_full: '单相电能表带照明设备的接线',
  body: b,
};