// ref-schematics.js — 电子版参考原理图索引：按科目 id 取出矢量原理图（SVG）与识图要点
import { FONT, esc, sheet } from './ref-kit.js';
import { REF_K3101 } from './ref-k3101.js';
import { REF_K3102 } from './ref-k3102.js';
import { REF_K3103 } from './ref-k3103.js';
import { REF_K3104 } from './ref-k3104.js';
import { REF_K3105 } from './ref-k3105.js';

const DEFS = [
  ['k31-01', 'K31-01', REF_K3101],
  ['k31-02', 'K31-02', REF_K3102],
  ['k31-03', 'K31-03', REF_K3103],
  ['k31-04', 'K31-04', REF_K3104],
  ['k31-05', 'K31-05', REF_K3105],
];

/* 每科 4–6 条识图要点（与图纸及 tasks.js 的接线口径一致） */
const POINTS = {
  'k31-01': [
    '单相三线进线：L 经 QF1 的 L 极（1 进 2 出）送到 L 出线母线；N 经 QF1 的 N 极（3 进 4 出）送到零排 N；PE 从电源直接进地排 PE，不进开关。',
    'SPD 的 L、N、PE 分别接 L 母线、零排 N、地排 PE；零排 N 与地排 PE 严格分开，严禁短接。',
    'QF2、QF3 为 2P（L、N 同时进、同时出）；QF4、QF5 为 1P，只断相线，零线不进 1P 开关。',
    'QF2–QF5 的出线端（T1 / T2）在本题中不接负载，保持空置。',
    '线色：L 回路黄色线（进线 BV-4.0mm²、母线 BV-2.5mm²、照明支路 BV-1.5mm²）；N 回路淡蓝色线；PE 回路黄绿双色线。',
    '在接地端子上做环形端子，并用螺丝固定。',
  ],
  'k31-02': [
    '电能表 KWH：1 进 2 出为电流线圈（串在 L 回路），3 进 4 出为电压线圈（接 N）；L、N 不得接反，1-2 与 3-4 不得交叉。',
    'QF2 为 2P 漏电保护器，L、N 同时进、同时出；插座 XS 的 PE 端由电源 PWR:PE 直接引入，不经过任何开关。',
    '双控：QF3:T1 → S1:COM；S1 与 S2 的 L1—L1、L2—L2 用两根联络线对应相连；S2:COM → 灯泡 EL:L，QF3:T2 → 灯泡 EL:N。S1、S2 位置相同时灯亮，不同位置时灯灭。',
    '单控：QF3:T1 → S3:1，S3:2 → 镇流器 BALLAST:L；QF3:T2 → 镇流器 BALLAST:N，开关只断相线。',
    '日光灯管只有 T1、T2 两个灯丝端：镇流器 BALLAST:T1/T2 → 灯管 TUBE:T1/T2 的两根锡焊线（黑色，绞接搪锡）缺一不可。',
    '线色：L 回路黄色线，N 回路淡蓝色线，PE 黄绿双色线；锡焊线用黑色控制线。',
  ],
  'k31-03': [
    '主回路：QF1 → FU1 → KM1 主触点 → FR → 电动机 M（3~）；控制回路取 L1、L2 两相 380V，不用 N 线。',
    '停止按钮 SB3 只用常闭 1-2：FU2:2 → FR（95 进 96 出）→ SB3:1，SB3:2 为控制母线。',
    '连续运转：SB1 常开 3-4 与 KM1 13-14 自锁触点并联，上端接控制母线，下端汇于 KM1:A1。',
    '点动：SB2 常闭 1-2 串在自锁支路、SB2 常开 3-4 并在 A1 前——按住时先断开自锁再给线圈供电，松开即停。',
    'SB1 的常闭触点 1-2（互锁线）不接，图中以灰显虚线框标出，仅作对照。',
    '线圈“A1 进线、A2 出线”（经 FU2:4 回 L2）；按钮口诀“有铁片为常开、无铁片为常闭”。',
  ],
  'k31-04': [
    '主回路：QF1 → FU1 → KM1 主触点 → TA1–TA3 一次侧（KM1:Tk → TA:P1，TA:P2 → FR:Lk）→ FR → 电动机 M。',
    'TA 二次侧 S1、S2 → 电流表 A1–A3 的 1、2 端：S1 接 1 端、S2 接 2 端，二次导线全部为黑色。',
    'TA 二次侧严禁开路：运行中需要拆表时必须先短接 S1、S2。',
    '控制回路：FU2:2 → FR 95-96 → SB2 常闭 1-2（停止）→ 控制母线；SB1 常开 3-4 与 KM1 13-14 自锁触点并联启动。',
    'SB1 的常闭触点 1-2（互锁线）不接，图中以灰显虚线框标出，仅作对照。',
    '按钮口诀“有铁片为常开、无铁片为常闭”；控制回路取 L1、L2 两相 380V，不用 N 线。',
  ],
  'k31-05': [
    '主回路：QF1 → FU1 → KM1 / KM2 主触点 → FR → 电动机 M；KM1、KM2 进线相序相同（L1 / L2 / L3）。',
    '换相在 KM2 出线端完成：KM2:T1 → FR:L3、KM2:T2 → FR:L2、KM2:T3 → FR:L1；KM2 吸合时 L1、L3 对调，电机反转。',
    '按钮 SB1、SB2 只用常开 3-4，没有按钮联锁；互锁仅靠 KM1 / KM2 的常闭 21-22：KM2 的 21-22 串在 KM1 线圈支路，KM1 的 21-22 串在 KM2 线圈支路。',
    '控制回路：FU2:2 → FR 95-96 → SB3 常闭 1-2 → 控制母线（SB3:2）；线圈 A1 进线、A2 出线，经 FU2:4 回 L2。',
    '线色：主回路按 KM2 出线端所带电源相色——黄（L1）、绿（L2）、红（L3）；控制回路 FU2 之后为黑色控制线；PE 为黄绿双色。',
  ],
};

function build(id, badge, def) {
  const { w, h, title, sub, title_full } = def;
  const svg = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" font-family="${FONT}" role="img" aria-label="${esc(title)} 电子版参考原理图">${sheet(def)}</svg>`;
  return {
    id, badge,
    title: title_full || title,
    heading: title,
    sub: sub || '',
    w, h,
    vb: `0 0 ${w} ${h}`,
    svg,
    points: POINTS[id] || [],
  };
}

export const REF_SCHEMATICS = DEFS.map(([id, badge, def]) => build(id, badge, def));

export function getRefSchematic(taskId) {
  return REF_SCHEMATICS.find((s) => s.id === taskId) || null;
}