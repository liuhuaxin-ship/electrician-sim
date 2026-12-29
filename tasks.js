// tasks.js — 多科目真题：标准参考接线、相色追踪与接线评分器
import { TERMINALS, WIRE_COLOR_BY_KEY } from './components.js';
import { getLayout } from './layouts.js';
import { comparePartitions, simulate, createDefaultDevices, DSU } from './sim-engine.js';

const w = (from, to, color) => ({ from, to, color });

/* ---------------- 相色追踪（主回路源侧端子 → 相色） ----------------
 * 规则：
 * - PWR L1/L2/L3、QF1 进出线、FU1 进出线、FU2 进线 1/3、KM1 主回路进出线、
 *   TA1–TA3 一次侧 P1/P2（按所在相）、FR 主回路进出线，都按所带电源相色（黄/绿/红）。
 * - FU2:2、FU2:4 之后为控制线；FR:95/96、SB1 3/4、SB2 1/2、KM1 13/14/A1/A2、
 *   TA 二次侧 S1/S2、电流表 A1–A3 的 1/2 端都不在追踪表中 → 统一为黑色控制线。
 * - M:U/V/W 不在追踪表中：每根导线按“源侧主回路端子”的相色判定（FR:T1 黄、T2 绿、T3 红）。
 * - PWR:PE → M:PE 由 expectedColorKey 的 PE 特判返回黄绿双色。
 */
function makeTrace() {
  const t = {
    'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3',
    'QF1:L1': 'L1', 'QF1:L2': 'L2', 'QF1:L3': 'L3',
    'QF1:T1': 'L1', 'QF1:T2': 'L2', 'QF1:T3': 'L3',
    'FU1:1': 'L1', 'FU1:2': 'L1', 'FU1:3': 'L2', 'FU1:4': 'L2', 'FU1:5': 'L3', 'FU1:6': 'L3',
    'FU2:1': 'L1', 'FU2:3': 'L2',
    'KM1:L1': 'L1', 'KM1:L2': 'L2', 'KM1:L3': 'L3',
    'KM1:T1': 'L1', 'KM1:T2': 'L2', 'KM1:T3': 'L3',
    'TA1:P1': 'L1', 'TA1:P2': 'L1',
    'TA2:P1': 'L2', 'TA2:P2': 'L2',
    'TA3:P1': 'L3', 'TA3:P2': 'L3',
    'FR:L1': 'L1', 'FR:L2': 'L2', 'FR:L3': 'L3',
    'FR:T1': 'L1', 'FR:T2': 'L2', 'FR:T3': 'L3',
  };
  return t;
}

/** 求一根导线按规范应使用的线色 key（L1/L2/L3/N/PE/control/MIXED） */
export function expectedColorKey(task, wire) {
  const T = (task.layout && task.layout.terminals) || TERMINALS;
  const a = T[wire.from], b = T[wire.to];
  if (!a || !b) return 'control';
  if (a.kind === 'pe' || b.kind === 'pe' || a.port === 'PE' || b.port === 'PE') return 'PE';
  const ta = task.phaseTrace[a.id], tb = task.phaseTrace[b.id];
  if (ta && tb && ta !== tb) return 'MIXED';
  if (ta || tb) return ta || tb;
  if (a.id === 'PWR:N' || b.id === 'PWR:N') return 'N';
  return 'control';
}

export function expectedColorLabel(key) {
  if (key === 'MIXED') return '两相混接（相色不一致）';
  return WIRE_COLOR_BY_KEY[key]?.label || key;
}

function makeTask(def) {
  const refWires = def.refWires.map((x, i) => ({ id: `ref-${def.id}-${i + 1}`, ...x }));
  return { ...def, layout: getLayout(def.id), refWires, phaseTrace: def.phaseTrace || makeTrace() };
}

/* ================================================================== */
/* K31-04：带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路接线  */
/* ================================================================== */
const k3104 = makeTask({
  id: 'k31-04',
  no: 1,
  badge: 'K31-04',
  title: '带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线',
  subtitle: '三相异步电动机 · QF1 + FU1/FU2 + TA1–TA3 + A1–A3 + KM1 + FR',
  difficulty: '进阶',
  duration: '约 20–30 分钟',
  examMinutes: 30,
  summary: '主回路：三相电源经 QF1 断路器、FU1 三相熔断器、KM1 主触点、TA1–TA3 电流互感器一次侧、FR 热继电器接到电动机 M；控制回路从 QF1 出线侧取 L1、L2 两相 380V，经 FU2、FR 95-96、停止按钮 SB2、启动按钮 SB1 与 KM1 13NO-14NO 自锁控制线圈；TA 二次侧分别经电流表 A1–A3 闭合成回路。',
  steps: [
    '先接控制回路（先控制、后主回路）：QF1:T1 → FU2:1、QF1:T2 → FU2:3 取 L1/L2 两相电；FU2:2 → FR:95 → FR:96 → SB2:1；SB2:2 → SB1:3，并从 SB1:3 分支到 KM1:13；SB1:4 → KM1:A1，KM1:14 → KM1:A1，KM1:A2 → FU2:4。',
    '再接主回路：PWR 的 L1/L2/L3 → QF1:L1/L2/L3；QF1:Tk → FU1 进线 1/3/5；FU1 出线 2/4/6 → KM1:L1/L2/L3；KM1:Tk → TAk:P1；TAk:P2 → FR:Lk；FR:T1/T2/T3 → M:U/V/W；最后接 PWR:PE → M:PE。',
    '接 TA 二次侧：TA1、TA2、TA3 的 S1 分别接 A1、A2、A3 的 1 端，S2 分别接 A1、A2、A3 的 2 端，全部用黑色线；二次侧严禁开路。',
    '接线完成后先点「检查接线」核对拓扑与线色，再合上 QF1 通电；点按绿色启动按钮 SB1：KM1 吸合并经 13NO-14NO 自锁，电动机 M 正转，电流表 A1–A3 应有约 1.15 A 读数。',
    '按红色停止按钮 SB2：KM1 释放、电机停转、电流表回到 0.00 A；再次启动后按 FR 的红色 STOP 测试键模拟过载脱扣，此时 95-96 断开，按 SB1 不能启动，按蓝色 RESET 复位后恢复。',
  ],
  keyPoints: [
    'QF1 是 3P 断路器（不是接地符号）：三极同拨，合闸后 T1/T2/T3 才带电；主回路与控制回路都从 QF1 出线侧取电。',
    '按钮口诀：“有铁片为常开、无铁片为常闭”。启动按钮 SB1 为常开 NO（3-4，按住闭合）；停止按钮 SB2 为常闭 NC（1-2，未按时闭合、按下断开）。',
    '“T字形导线连接”：FR:96 → SB2:1，SB2:2 → SB1:3，再从 SB1:3 分支到 KM1:13NO，作为自锁支路上端（与 SB1 并联）。',
    '热继电器控制触点口诀：“95进 96出”：FU2:2 → FR:95（进），FR:96（出）→ SB2:1；FR 未脱扣时 95-96 闭合，脱扣后断开。',
    '线圈口诀：“A1进线、A2出线”：启动与自锁后的控制相线进 KM1:A1，KM1:A2 经 FU2:4 回到 L2；自锁触点 14NO 接回 A1。',
    '自锁：KM1 的 13NO-14NO 并联在启动按钮 SB1（3-4）两端；点按 SB1 后松开，KM1 经 13-14 保持吸合，电动机连续运行。',
    '控制回路为 380V 两相（L1/L2）取电：从 QF1:T1/T2 分别经 FU2:1/FU2:3 引入，不使用 N 线；FU2:2、FU2:4 之后的控制线全部用黑色线。',
    'TA 二次侧：TA1/TA2/TA3 的 S1、S2 分别接 A1/A2/A3 的 1、2 端，全部用黑色线；二次侧不得开路（拆表前须先短接 S1-S2）。',
    '主回路线色按相色：L1 黄、L2 绿、L3 红；PWR:PE → M:PE 用黄绿双色线；QF1 出线到 FU2 进线按相色（FU2:1 黄、FU2:3 绿），FU2 出线之后才是黑色控制线。',
    '主回路经 TA 一次侧：KM1:Tk → TAk:P1，TAk:P2 → FR:Lk；TA 一次侧与主回路串联，不改变相序。',
  ],
  colorRule: '主回路按所带电源相色：L1 黄、L2 绿、L3 红；PWR:PE → M:PE 用黄绿双色。QF1 出线到 FU2 进线（FU2:1 黄、FU2:3 绿）按相色，FU2:2 / FU2:4 之后的控制线全部为黑色；TA 二次侧 S1/S2 与电流表的连线全为黑色（本图控制回路取 L1/L2 两相，不用 N 线）。',
  controls: '点击 QF1 拨柄合分闸；按住 SB1（绿色启动，常开 3-4）或 SB2（红色停止，常闭 1-2）；点击 FR 的 STOP / RESET。',
  refWires: [
    // 主回路 19 根
    w('PWR:L1', 'QF1:L1', 'L1'),
    w('PWR:L2', 'QF1:L2', 'L2'),
    w('PWR:L3', 'QF1:L3', 'L3'),
    w('QF1:T1', 'FU1:1', 'L1'),
    w('QF1:T2', 'FU1:3', 'L2'),
    w('QF1:T3', 'FU1:5', 'L3'),
    w('FU1:2', 'KM1:L1', 'L1'),
    w('FU1:4', 'KM1:L2', 'L2'),
    w('FU1:6', 'KM1:L3', 'L3'),
    w('KM1:T1', 'TA1:P1', 'L1'),
    w('KM1:T2', 'TA2:P1', 'L2'),
    w('KM1:T3', 'TA3:P1', 'L3'),
    w('TA1:P2', 'FR:L1', 'L1'),
    w('TA2:P2', 'FR:L2', 'L2'),
    w('TA3:P2', 'FR:L3', 'L3'),
    w('FR:T1', 'M:U', 'L1'),
    w('FR:T2', 'M:V', 'L2'),
    w('FR:T3', 'M:W', 'L3'),
    w('PWR:PE', 'M:PE', 'PE'),
    // 控制回路 9 根（380V 两相取电，FU2 出线之后为黑色）
    w('QF1:T1', 'FU2:1', 'L1'),
    w('QF1:T2', 'FU2:3', 'L2'),
    w('FU2:2', 'FR:95', 'control'),
    w('FR:96', 'SB2:1', 'control'),
    w('SB2:2', 'SB1:3', 'control'),
    w('SB1:3', 'KM1:13', 'control'),
    w('SB1:4', 'KM1:A1', 'control'),
    w('KM1:14', 'KM1:A1', 'control'),
    w('KM1:A2', 'FU2:4', 'control'),
    // TA 二次侧 6 根（全部黑色）
    w('TA1:S1', 'A1:1', 'control'),
    w('TA1:S2', 'A1:2', 'control'),
    w('TA2:S1', 'A2:1', 'control'),
    w('TA2:S2', 'A2:2', 'control'),
    w('TA3:S1', 'A3:1', 'control'),
    w('TA3:S2', 'A3:2', 'control'),
  ],
});

/* ================================================================== */
/* K31-03：三相异步电动机单向连续运转（带点动）控制电路                  */
/* ================================================================== */
const k3103 = makeTask({
  id: 'k31-03',
  no: 3,
  badge: 'K31-03',
  title: '三相异步电动机单向连续运转（带点动）控制电路的接线',
  subtitle: '三相异步电动机 · QF1 + FU1/FU2 + KM1 + FR + SB1 启动 / SB2 点动 / SB3 停止',
  difficulty: '进阶',
  duration: '约 20–30 分钟',
  examMinutes: 30,
  summary: '主回路：三相电源经 QF1 断路器、FU1 三相熔断器、KM1 主触点、FR 热继电器接到电动机 M。控制回路从 QF1 出线侧取 L1、L2 两相 380V，经 FU2、FR 95-96、停止按钮 SB3，再到启动按钮 SB1 与 KM1 13NO-14NO 自锁支路；点动按钮 SB2 为复合按钮，其常闭 1-2 串在自锁支路中，常开 3-4 与 SB1 并联——按住 SB2 时 KM1 吸合、松开即停。',
  steps: [
    '先接控制回路：QF1:T1 → FU2:1（L1）、QF1:T2 → FU2:3（L2）取两相 380V；FU2:2 → FR:95，FR:96 → SB3:1，SB3:2 → SB2:1。',
    '接自锁支路：SB2:2 → KM1:13，KM1:14 → KM1:A1（KM1 的 13NO-14NO 与 SB2 常闭 1-2 串联后并在启动支路两端）；KM1:A2 → FU2:4 回到 L2。',
    '接启动与点动支路：SB3:2 → SB1:3，SB1:4 → KM1:A1；SB2:3 → SB1:3，SB2:4 → KM1:A1（SB2 常开 3-4 与 SB1 并联）。SB1 的常闭 1-2 按图注“互锁线 不接”。',
    '再接主回路：PWR 的 L1/L2/L3 → QF1:L1/L2/L3；QF1:Tk → FU1 进线 1/3/5；FU1 出线 2/4/6 → KM1:L1/L2/L3；KM1:Tk → FR:Lk；FR:Tk → M:U/V/W；最后接 PWR:PE → M:PE。',
    '先点「检查接线」核对拓扑与线色，再合上 QF1；点按绿色 SB1 后松开，KM1 自锁保持、电机正转；按 SB3 停止。',
    '复位后测试点动：不按 SB1，直接按住黄色 SB2，KM1 吸合、电机转动；一松开 SB2，KM1 立即释放、电机停转；运行中按住 SB2 会先切断自锁，松开即停。最后按 FR 的 STOP 模拟过载，验证脱扣后不能启动、RESET 复位后需重新启动。',
  ],
  keyPoints: [
    'QF1 是 3P 断路器：合闸后 T1/T2/T3 才带电，主回路与控制回路都从 QF1 出线侧取电；控制回路取 L1、L2 两相 380V，不用 N 线。',
    '按钮口诀：“有铁片为常开、无铁片为常闭”。SB3 停止按钮只用常闭 1-2（未按闭合、按下断开）；SB1 启动按钮只用常开 3-4（按住闭合）。',
    'SB2 是复合按钮（点动）：常闭 1-2 串在自锁支路里，常开 3-4 与 SB1 并联；按住 SB2 时先断开自锁、再由 3-4 给线圈供电，所以松开就停。',
    '自锁：KM1 的 13NO-14NO 与 SB2 常闭 1-2 串联后，整体并联在 SB1（3-4）两端；松开 SB1 后线圈经 13-14、SB2 常闭保持吸合。',
    '热继电器口诀：“95 进 96 出”：FU2:2 → FR:95（进），FR:96（出）→ SB3:1；FR 未脱扣时 95-96 闭合，脱扣后断开。',
    '线圈口诀：“A1 进线、A2 出线”：KM1:A2 经 FU2:4 回到 L2；启动、点动与自锁三条支路最终都汇合到 KM1:A1。',
    'SB1 的常闭 1-2 按图注“互锁线 不接”，不要接出多余导线；SB3:2 → SB2:1 与 SB3:2 → SB1:3 是两个分支，不能互相短接。',
    '主回路线色按相色：L1 黄、L2 绿、L3 红；PWR:PE → M:PE 用黄绿双色线；FU2:1 黄、FU2:3 绿，FU2 出线之后与全部控制线均为黑色。',
  ],
  colorRule: '主回路按所带电源相色：L1 黄、L2 绿、L3 红；PWR:PE → M:PE 用黄绿双色。QF1 出线到 FU2 进线（FU2:1 黄、FU2:3 绿）按相色，FU2:2 / FU2:4 之后的控制线全部为黑色（本图控制回路取 L1/L2 两相，不用 N 线）。',
  controls: '点击 QF1 拨柄合/分闸；按住 SB1（绿色启动，常开 3-4）或 SB2（黄色点动，复合按钮），按住 SB3（红色停止，常闭 1-2）；点击 FR 的 STOP / RESET。',
  phaseTrace: {
    'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3',
    'QF1:L1': 'L1', 'QF1:L2': 'L2', 'QF1:L3': 'L3',
    'QF1:T1': 'L1', 'QF1:T2': 'L2', 'QF1:T3': 'L3',
    'FU1:1': 'L1', 'FU1:2': 'L1', 'FU1:3': 'L2', 'FU1:4': 'L2', 'FU1:5': 'L3', 'FU1:6': 'L3',
    'FU2:1': 'L1', 'FU2:3': 'L2',
    'KM1:L1': 'L1', 'KM1:L2': 'L2', 'KM1:L3': 'L3',
    'KM1:T1': 'L1', 'KM1:T2': 'L2', 'KM1:T3': 'L3',
    'FR:L1': 'L1', 'FR:L2': 'L2', 'FR:L3': 'L3',
    'FR:T1': 'L1', 'FR:T2': 'L2', 'FR:T3': 'L3',
  },
  refWires: [
    // 主回路 16 根
    w('PWR:L1', 'QF1:L1', 'L1'),
    w('PWR:L2', 'QF1:L2', 'L2'),
    w('PWR:L3', 'QF1:L3', 'L3'),
    w('QF1:T1', 'FU1:1', 'L1'),
    w('QF1:T2', 'FU1:3', 'L2'),
    w('QF1:T3', 'FU1:5', 'L3'),
    w('FU1:2', 'KM1:L1', 'L1'),
    w('FU1:4', 'KM1:L2', 'L2'),
    w('FU1:6', 'KM1:L3', 'L3'),
    w('KM1:T1', 'FR:L1', 'L1'),
    w('KM1:T2', 'FR:L2', 'L2'),
    w('KM1:T3', 'FR:L3', 'L3'),
    w('FR:T1', 'M:U', 'L1'),
    w('FR:T2', 'M:V', 'L2'),
    w('FR:T3', 'M:W', 'L3'),
    w('PWR:PE', 'M:PE', 'PE'),
    // 控制回路 12 根（L1/L2 两相取电，FU2 出线之后为黑色）
    w('QF1:T1', 'FU2:1', 'L1'),
    w('QF1:T2', 'FU2:3', 'L2'),
    w('FU2:2', 'FR:95', 'control'),
    w('FR:96', 'SB3:1', 'control'),
    w('SB3:2', 'SB2:1', 'control'),
    w('SB2:2', 'KM1:13', 'control'),
    w('KM1:14', 'KM1:A1', 'control'),
    w('SB3:2', 'SB1:3', 'control'),
    w('SB1:4', 'KM1:A1', 'control'),
    w('SB2:3', 'SB1:3', 'control'),
    w('SB2:4', 'KM1:A1', 'control'),
    w('KM1:A2', 'FU2:4', 'control'),
  ],
});

/* ================================================================== */
/* K31-05：三相异步电动机正反转运行电路                                */
/* ================================================================== */
const k3105 = makeTask({
  id: 'k31-05',
  no: 4,
  badge: 'K31-05',
  title: '三相异步电动机正反转运行电路的接线',
  subtitle: '三相异步电动机 · QF1 + FU1/FU2 + KM1/KM2 接触器互锁正反转（出线换相）+ FR',
  difficulty: '进阶',
  duration: '约 25–35 分钟',
  examMinutes: 35,
  summary: '主回路：三相电源经 QF1、FU1 后同时送到 KM1 与 KM2 的进线端（相序相同，均为 L1/L2/L3）；两只接触器的出线端换相——KM1:T1/T2/T3 与 KM2:T3/T2/T1 分别并接到 FR:L1/L2/L3，KM1 吸合时电机正转，KM2 吸合时 L1、L3 两相对调、电机反转；FR:T1/T2/T3 → M:U/V/W。控制回路从 QF1 出线侧取 L1/L2 两相 380V，经 FU2、FR 95-96、停止按钮 SB3 后分成左右两条对称支路：启动按钮（常开）与接触器常开自锁触点并联，再串入对方接触器的常闭触点 21NC-22NC 实现电气互锁。SB1、SB2 只用常开触点，不接常闭。',
  steps: [
    '主回路电源：PWR 的 L1/L2/L3 → QF1:L1/L2/L3；QF1:Tk → FU1 进线 1/3/5。',
    '接触器进线（KM1、KM2 相序相同）：FU1:2 → KM1:L1 与 KM2:L1（L1）、FU1:4 → KM1:L2 与 KM2:L2（L2）、FU1:6 → KM1:L3 与 KM2:L3（L3）。',
    '出线换相（L1、L3 互换，L2 不变）：KM1:T1 → FR:L1、KM1:T2 → FR:L2、KM1:T3 → FR:L3；KM2:T1 → FR:L3、KM2:T2 → FR:L2、KM2:T3 → FR:L1；最后 FR:T1/T2/T3 → M:U/V/W，PWR:PE → M:PE。',
    '接控制回路取电与停止：QF1:T1 → FU2:1（L1）、QF1:T2 → FU2:3（L2）；FU2:2 → FR:95，FR:96 → SB3:1，SB3:2 作为顶部控制母线。',
    '正转支路（左）：SB3:2 → SB1:3，SB1:4 → KM1:14，KM1:14 → KM2:21（KM2 常闭互锁），KM2:22 → KM1:A1；再从母线引 SB1:3 → KM1:13，与 SB1(3-4) 并联构成自锁；KM1:A2 → FU2:4。',
    '反转支路（右）：母线 SB1:3 → SB2:3，SB2:4 → KM2:14，KM2:14 → KM1:21（KM1 常闭互锁），KM1:22 → KM2:A1；同时 SB2:3 → KM2:13 构成反转自锁；KM2:A2 → FU2:4。',
    '先点「检查接线」核对 38 根参考线与线色，再合上 QF1：点按 SB1 正转自锁；正转运行中直接按 SB2，因 KM1 常闭已断开，KM2 不能吸合、正转保持，必须先按 SB3 停止再按 SB2 反转；按 FR 的 STOP 验证脱扣保护与 RESET 复位。',
  ],
  keyPoints: [
    '换相原理：KM1 与 KM2 进线相序相同（都接 FU1 的 L1/L2/L3），换相在出线端完成——KM2:T1（L1）接到 FR:L3、KM2:T3（L3）接到 FR:L1，L2 不变；KM2 吸合时电机得到 L3、L2、L1 的逆相序而反转。',
    '电气互锁：KM2 的常闭触点 21NC-22NC 串在正转线圈支路（KM1:A1 之前），KM1 的常闭触点 21NC-22NC 串在反转线圈支路（KM2:A1 之前），保证两只接触器不能同时吸合。',
    '按钮只用常开：SB1、SB2 为常开按钮（3-4，有铁片为常开），不接常闭 1-2；正转与反转的切换必须先按停止按钮 SB3 使对方接触器释放、其常闭触点复位后才能进行。',
    '每只接触器都要自锁：SB1（3-4）与 KM1 13NO-14NO 并联，SB2（3-4）与 KM2 13NO-14NO 并联，自锁触点上端都取自停止按钮 SB3 之后的同一条控制母线。',
    '停止按钮 SB3 用常闭 1-2（无铁片为常闭）；热继电器“95 进 96 出”：FU2:2 → FR:95，FR:96 → SB3:1；脱扣后 95-96 断开，正转与反转支路同时失电。',
    '线圈“A1 进线、A2 出线”：两条支路汇合后分别进入 KM1:A1 与 KM2:A1；KM1:A2、KM2:A2 都回到 FU2:4（L2）。',
    '线色：KM1 主回路按 L1 黄 / L2 绿 / L3 红；KM2 进线同相序（FU1:2→KM2:L1 黄、FU1:4→KM2:L2 绿、FU1:6→KM2:L3 红）；KM2 出线换相线按出线端所带电源相色（KM2:T1→FR:L3 黄、KM2:T2→FR:L2 绿、KM2:T3→FR:L1 红）；PWR:PE→M:PE 为黄绿双色；FU2:1 黄、FU2:3 绿，FU2 出线之后全为黑色控制线。',
  ],
  colorRule: '主回路按所带电源相色：L1 黄、L2 绿、L3 红；PWR:PE → M:PE 用黄绿双色。KM2 与 KM1 进线相序相同（黄 / 绿 / 红）；KM2 出线换相线按 KM2 出线端所带电源相色：KM2:T1 → FR:L3 用黄（L1）、KM2:T2 → FR:L2 用绿（L2）、KM2:T3 → FR:L1 用红（L3）。QF1 出线到 FU2 进线（FU2:1 黄、FU2:3 绿）按相色，FU2:2 / FU2:4 之后的控制线全部为黑色（控制回路取 L1/L2 两相，不用 N 线）。',
  controls: '点击 QF1 拨柄合/分闸；按住 SB1（绿色正转，常开 3-4）或 SB2（黄色反转，常开 3-4），按住 SB3（红色停止，常闭 1-2）；点击 FR 的 STOP / RESET。',
  // 相色追踪：KM1、KM2 进出线各自按所带电源相色（进出同相序 L1/L2/L3）；
  // FR:L1/L2/L3 是 KM1 与 KM2 换相线的汇合端（同时进两种相色），不列入追踪表，
  // 这样 KM2:T1→FR:L3 按 KM2:T1 取黄、KM2:T3→FR:L1 按 KM2:T3 取红，FR:Tk→M 仍按 FR:Tk 取色。
  phaseTrace: {
    'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3',
    'QF1:L1': 'L1', 'QF1:L2': 'L2', 'QF1:L3': 'L3',
    'QF1:T1': 'L1', 'QF1:T2': 'L2', 'QF1:T3': 'L3',
    'FU1:1': 'L1', 'FU1:2': 'L1', 'FU1:3': 'L2', 'FU1:4': 'L2', 'FU1:5': 'L3', 'FU1:6': 'L3',
    'FU2:1': 'L1', 'FU2:3': 'L2',
    'KM1:L1': 'L1', 'KM1:L2': 'L2', 'KM1:L3': 'L3',
    'KM1:T1': 'L1', 'KM1:T2': 'L2', 'KM1:T3': 'L3',
    'KM2:L1': 'L1', 'KM2:L2': 'L2', 'KM2:L3': 'L3',
    'KM2:T1': 'L1', 'KM2:T2': 'L2', 'KM2:T3': 'L3',
    'FR:T1': 'L1', 'FR:T2': 'L2', 'FR:T3': 'L3',
  },
  refWires: [
    // 主回路 22 根：电源 → QF1 → FU1 → KM1 / KM2（相序相同）→ 出线换相并接 FR → M + PE
    w('PWR:L1', 'QF1:L1', 'L1'),
    w('PWR:L2', 'QF1:L2', 'L2'),
    w('PWR:L3', 'QF1:L3', 'L3'),
    w('QF1:T1', 'FU1:1', 'L1'),
    w('QF1:T2', 'FU1:3', 'L2'),
    w('QF1:T3', 'FU1:5', 'L3'),
    w('FU1:2', 'KM1:L1', 'L1'),
    w('FU1:4', 'KM1:L2', 'L2'),
    w('FU1:6', 'KM1:L3', 'L3'),
    w('FU1:2', 'KM2:L1', 'L1'),
    w('FU1:4', 'KM2:L2', 'L2'),
    w('FU1:6', 'KM2:L3', 'L3'),
    // KM1 出线正序并接 FR
    w('KM1:T1', 'FR:L1', 'L1'),
    w('KM1:T2', 'FR:L2', 'L2'),
    w('KM1:T3', 'FR:L3', 'L3'),
    // KM2 出线换相（L1、L3 互换，L2 不变）：按 KM2 出线端所带电源相色
    w('KM2:T1', 'FR:L3', 'L1'),
    w('KM2:T2', 'FR:L2', 'L2'),
    w('KM2:T3', 'FR:L1', 'L3'),
    w('FR:T1', 'M:U', 'L1'),
    w('FR:T2', 'M:V', 'L2'),
    w('FR:T3', 'M:W', 'L3'),
    w('PWR:PE', 'M:PE', 'PE'),
    // 控制回路 16 根（L1/L2 两相取电，FU2 出线之后为黑色；SB1、SB2 只用常开 3-4，无按钮联锁）
    w('QF1:T1', 'FU2:1', 'L1'),
    w('QF1:T2', 'FU2:3', 'L2'),
    w('FU2:2', 'FR:95', 'control'),
    w('FR:96', 'SB3:1', 'control'),
    w('SB3:2', 'SB1:3', 'control'),
    w('SB1:3', 'KM1:13', 'control'),
    w('SB1:3', 'SB2:3', 'control'),
    w('SB2:3', 'KM2:13', 'control'),
    w('SB1:4', 'KM1:14', 'control'),
    w('KM1:14', 'KM2:21', 'control'),
    w('KM2:22', 'KM1:A1', 'control'),
    w('SB2:4', 'KM2:14', 'control'),
    w('KM2:14', 'KM1:21', 'control'),
    w('KM1:22', 'KM2:A1', 'control'),
    w('KM1:A2', 'FU2:4', 'control'),
    w('KM2:A2', 'FU2:4', 'control'),
  ],
});

/* ================================================================== */
/* K31-01：低压配电箱安装接线                                          */
/* ================================================================== */
const k3101 = makeTask({
  id: 'k31-01',
  no: 1,
  badge: 'K31-01',
  title: '低压配电箱安装接线',
  subtitle: '单相三线进线 · QF1 总开关 + SPD 电涌保护 + 零排 N / 地排 PE + 分路 QF2–QF5',
  difficulty: '基础',
  duration: '约 12–20 分钟',
  examMinutes: 20,
  summary: '单相三线电源（L、N、PE）接入配电箱：相线 L 经 2P 总开关 QF1 后送到 L 出线母线，再分别接到电涌保护器 SPD 的 L 端以及分路开关 QF2（厨卫插座 2P）、QF3（房间插座 2P）、QF4（照明 1，1P）、QF5（照明 2，1P）的 L 端；零线 N 经 QF1 的 N 极出线接到零排 N，再由零排分接 SPD:N、QF2:N、QF3:N；保护线 PE 从电源直接接地排 PE，SPD 的 PE 端也接地排。QF2、QF3 的出线在本题中不接负载。',
  steps: [
    '进线：PWR:L → QF1:L，PWR:N → QF1:N，PWR:PE → PE:PE（保护线不进开关，直接接地排）。',
    '总开关出线：QF1:T1 作为 L 出线母线，分别接到 QF2:L、QF3:L、QF4:L、QF5:L 和 SPD:L；QF1:T2 → N:N（零排）。',
    '零排与地排：N:N → QF2:N、N:N → QF3:N、SPD:N → N:N；SPD:PE → PE:PE。注意零排 N 与地排 PE 严禁短接。',
    'QF2、QF3、QF4、QF5 的出线端（T1/T2）按题目要求不接负载，保持空置。',
    '先点「检查接线」核对 13 根参考线与线色，再依次合上 QF1–QF5：合 QF1 后 SPD 得电监视、QF2/QF3 负载侧与 QF4/QF5 出线均带电；观察实时诊断卡片确认各支路状态。',
  ],
  keyPoints: [
    '总开关 QF1 为 2P：L 极与 N 极同拨，合闸后 T1（L）与 T2（N）才带电；分路 QF2、QF3 为 2P，QF4、QF5 为 1P（只断相线，零线不进 1P 开关）。',
    '零排 N 与地排 PE 必须严格分开：工作零线经零排走，保护线从电源 PWR:PE 直接进地排；短接 N 与 PE 是严重接线错误。',
    'SPD 电涌保护器上端 L、N 分别取自 QF1 出线 L 母线与零排 N，下端 PE 接地排 PE；三者齐全时 SPD 才处于正常监视状态。',
    '线色：L 回路（PWR:L、QF1/QF2/QF3 的 L 和 T1、QF4/QF5 的 L 和 T1、SPD:L）全部用黄色 L1；N 回路（PWR:N、QF1/QF2/QF3 的 N 和 T2、零排、SPD:N）全部用淡蓝色 N；PE 回路（PWR:PE、PE 排、SPD:PE）用黄绿双色线。',
    'QF2、QF3 出线端不接负载；QF4、QF5 只接 L 进线，T1 出线悬空待用。',
  ],
  colorRule: '单相配电箱：L 回路（PWR:L、QF1–QF3 的 L/T1、QF4/QF5 的 L/T1、SPD:L）用黄色 L1；N 回路（PWR:N、QF1–QF3 的 N/T2、零排 N:N、SPD:N）用淡蓝色 N；PE 回路（PWR:PE、PE 排 PE:PE、SPD:PE）用黄绿双色。',
  controls: '点击 QF1–QF5 的拨柄合/分闸；观察 SPD 指示灯、各分路带电状态与右侧实时诊断卡片。',
  phaseTrace: {
    'PWR:L': 'L1', 'PWR:N': 'N',
    'QF1:L': 'L1', 'QF1:N': 'N', 'QF1:T1': 'L1', 'QF1:T2': 'N',
    'SPD:L': 'L1', 'SPD:N': 'N',
    'QF2:L': 'L1', 'QF2:T1': 'L1', 'QF2:N': 'N', 'QF2:T2': 'N',
    'QF3:L': 'L1', 'QF3:T1': 'L1', 'QF3:N': 'N', 'QF3:T2': 'N',
    'QF4:L': 'L1', 'QF4:T1': 'L1',
    'QF5:L': 'L1', 'QF5:T1': 'L1',
    'N:N': 'N',
  },
  refWires: [
    // 进线 3 根
    w('PWR:L', 'QF1:L', 'L1'),
    w('PWR:N', 'QF1:N', 'N'),
    w('PWR:PE', 'PE:PE', 'PE'),
    // L 出线母线 5 根（QF1:T1 → 各分路 L 与 SPD:L）
    w('QF1:T1', 'QF2:L', 'L1'),
    w('QF1:T1', 'QF3:L', 'L1'),
    w('QF1:T1', 'QF4:L', 'L1'),
    w('QF1:T1', 'QF5:L', 'L1'),
    w('QF1:T1', 'SPD:L', 'L1'),
    // 零排 4 根
    w('QF1:T2', 'N:N', 'N'),
    w('SPD:N', 'N:N', 'N'),
    w('N:N', 'QF2:N', 'N'),
    w('N:N', 'QF3:N', 'N'),
    // SPD 接地 1 根
    w('SPD:PE', 'PE:PE', 'PE'),
  ],
});

/* ================================================================== */
/* K31-02：单相电能表带照明电路的接线                                  */
/* ================================================================== */
const k3102 = makeTask({
  id: 'k31-02',
  no: 2,
  badge: 'K31-02',
  title: '单相电能表带照明电路的接线',
  subtitle: '单相三线进线 · KWH 电能表 + QF1 总开关 + QF2 漏保插座 XS + QF3 照明（S3 单控灯管 / S1–S2 双控灯泡）',
  difficulty: '进阶',
  duration: '约 20–30 分钟',
  examMinutes: 30,
  summary: '电源 L 经单相电能表 KWH 的电流线圈 1-2 接到 QF1:L，N 经电压线圈 3-4 接到 QF1:N；QF1 出线分两路——QF2（2P 漏电保护器）给三孔插座 XS 供 L、N，XS 的 PE 端直接接电源 PWR:PE；QF3（2P）给照明支路供 L、N：相线 QF3:T1 接单控开关 S3 → 镇流器 BALLAST:L，再经两根锡焊线连到日光灯管 TUBE；同时 QF3:T1 → 双控开关 S1:COM，S1 与 S2 之间用两根联络线连接，S2:COM → 灯泡 EL；零线 QF3:T2 分别接镇流器 BALLAST:N 与灯泡 LAMP:N。',
  steps: [
    '电能表与总开关：PWR:L → KWH:1，KWH:2 → QF1:L；PWR:N → KWH:3，KWH:4 → QF1:N。',
    '插座支路：QF1:T1 → QF2:L，QF1:T2 → QF2:N；QF2:T1 → XS:L，QF2:T2 → XS:N；PWR:PE → XS:PE（保护线不进开关，直接到插座 PE 端）。',
    '照明电源：QF1:T1 → QF3:L，QF1:T2 → QF3:N。',
    '日光灯单控支路：QF3:T1 → S3:1，S3:2 → BALLAST:L；QF3:T2 → BALLAST:N；镇流器 T1/T2 与灯管 T1/T2 之间接两根锡焊线（BALLAST:T1 → TUBE:T1、BALLAST:T2 → TUBE:T2，用黑色线）。',
    '灯泡双控支路：QF3:T1 → S1:COM；S1:L1 → S2:L1，S1:L2 → S2:L2（两根联络线）；S2:COM → LAMP:L；QF3:T2 → LAMP:N。',
    '先点「检查接线」核对 21 根参考线与线色，再合上 QF1、QF2、QF3：XS 得电且 PE 接地；点击 S1/S2 切换位置，两者相同时灯泡亮、不同时灯泡灭；点击 S3 可通断日光灯管；S1/S2 各按一次可改变灯泡控制位置。',
  ],
  keyPoints: [
    '电能表 KWH 的接线：1 进 2 出为电流线圈（串在 L 回路），3 进 4 出为电压线圈（接 N）；L、N 不能接反，更不能把 1-2 与 3-4 交叉。',
    '漏电保护器 QF2 为 2P：L、N 同时进、同时出；插座 XS 的 PE 端不经过 QF2，必须从电源 PWR:PE 直接引入（黄绿双色线），否则 peOk 为 false。',
    '双控开关 S1、S2 各有 COM、L1、L2 三个端子：S1:COM 进相线，S2:COM 出线到灯泡 LAMP:L，S1 与 S2 的 L1—L1、L2—L2 用两根联络线对应连接；两个开关位置相同时电路接通、不同时断开。',
    '单控开关 S3 串联在 QF3:T1 与镇流器 BALLAST:L 之间，控制日光灯支路的通断；零线 QF3:T2 直接进镇流器 N 端与灯泡 N 端，开关只断相线。',
    '日光灯管 TUBE 本身没有 L、N 接线端，只有 T1、T2 两个灯丝端：镇流器 BALLAST:T1/T2 与灯管 TUBE:T1/T2 之间两根锡焊线缺一不可，否则灯管不亮；锡焊线用黑色线。',
    '线色：L 回路用黄色 L1，N 回路用淡蓝色 N，PE 用黄绿双色；镇流器到灯管的锡焊线用黑色控制线。',
  ],
  colorRule: '单相照明电路：L 回路（PWR:L、KWH:1/2、QF1/QF2/QF3 的 L 和 T1、XS:L、S3:1/2、S1 与 S2 各端、BALLAST:L、LAMP:L）用黄色 L1；N 回路（PWR:N、KWH:3/4、QF1/QF2/QF3 的 N 和 T2、XS:N、BALLAST:N、LAMP:N）用淡蓝色 N；PE（PWR:PE → XS:PE）用黄绿双色；镇流器 T1/T2 与灯管 T1/T2 之间的锡焊线用黑色控制线。',
  controls: '点击 QF1/QF2/QF3 拨柄合/分闸；点击 S3 切换单控通断，点击 S1、S2 切换双控位置（位置 1 / 位置 2）；观察 XS 指示灯、灯泡 EL 与灯管 TUBE 是否点亮。',
  phaseTrace: {
    'PWR:L': 'L1', 'PWR:N': 'N',
    'KWH:1': 'L1', 'KWH:2': 'L1', 'KWH:3': 'N', 'KWH:4': 'N',
    'QF1:L': 'L1', 'QF1:T1': 'L1', 'QF1:N': 'N', 'QF1:T2': 'N',
    'QF2:L': 'L1', 'QF2:T1': 'L1', 'QF2:N': 'N', 'QF2:T2': 'N',
    'QF3:L': 'L1', 'QF3:T1': 'L1', 'QF3:N': 'N', 'QF3:T2': 'N',
    'XS:L': 'L1', 'XS:N': 'N',
    'S3:1': 'L1', 'S3:2': 'L1',
    'S1:COM': 'L1', 'S1:L1': 'L1', 'S1:L2': 'L1',
    'S2:COM': 'L1', 'S2:L1': 'L1', 'S2:L2': 'L1',
    'BALLAST:L': 'L1', 'BALLAST:N': 'N',
    'LAMP:L': 'L1', 'LAMP:N': 'N',
  },
  refWires: [
    // 电能表与总开关 4 根
    w('PWR:L', 'KWH:1', 'L1'),
    w('KWH:2', 'QF1:L', 'L1'),
    w('PWR:N', 'KWH:3', 'N'),
    w('KWH:4', 'QF1:N', 'N'),
    // QF1 出线到 QF2 / QF3 4 根
    w('QF1:T1', 'QF2:L', 'L1'),
    w('QF1:T2', 'QF2:N', 'N'),
    w('QF1:T1', 'QF3:L', 'L1'),
    w('QF1:T2', 'QF3:N', 'N'),
    // 插座支路 3 根
    w('QF2:T1', 'XS:L', 'L1'),
    w('QF2:T2', 'XS:N', 'N'),
    w('PWR:PE', 'XS:PE', 'PE'),
    // 日光灯单控支路 5 根（含 2 根锡焊线）
    w('QF3:T1', 'S3:1', 'L1'),
    w('S3:2', 'BALLAST:L', 'L1'),
    w('QF3:T2', 'BALLAST:N', 'N'),
    w('BALLAST:T1', 'TUBE:T1', 'control'),
    w('BALLAST:T2', 'TUBE:T2', 'control'),
    // 灯泡双控支路 5 根
    w('QF3:T1', 'S1:COM', 'L1'),
    w('S1:L1', 'S2:L1', 'L1'),
    w('S1:L2', 'S2:L2', 'L1'),
    w('S2:COM', 'LAMP:L', 'L1'),
    w('QF3:T2', 'LAMP:N', 'N'),
  ],
});
export const TASKS = [k3101, k3102, k3103, k3104, k3105];
export function getTask(id) {
  const task = TASKS.find(t => t.id === id);
  if (!task) throw new Error('getTask: 未知科目 "' + id + '"（内置科目：' + TASKS.map(t => t.id).join('、') + '）');
  return task;
}
export function referenceWires(taskOrId) {
  const task = typeof taskOrId === 'string' ? getTask(taskOrId) : taskOrId;
  return task.refWires.map(({ from, to, color }) => ({ from, to, color }));
}

/* ================================================================== */
/* 检查接线：拓扑等价类 + 线色规范                                       */
/* ================================================================== */
/**
 * 返回：
 * { score, topologyScore, colorScore, passed, topologyCorrect, colorCorrect,
 *   missingGroups:[{terminals, text}], extraGroups:[{terminals, text}], duplicateWires:[{wireId,index,from,to,text}],
 *   colorErrors:[{wireId,index,from,to,actual,expected,text}], errors:[...], summary }
 * 评分：拓扑 80（缺失/错误连接每处 −5，重复并联导线每根 −5，短路/零地混接直接 0 分）
 *      + 线色 20（按正确接线且线色正确的参考线条数加权：round(20 × 正确条数 / 参考总条数) − 错色 5/根，限制在 0–20）
 */
export function checkWiring(taskOrId, wires) {
  const task = typeof taskOrId === 'string' ? getTask(taskOrId) : taskOrId;
  const T = task.layout.terminals;
  const userWires = (wires || []).filter(x => x && T[x.from] && T[x.to] && x.from !== x.to);

  // 1) 先检短路（各断路器合闸、按钮松开、FR 未脱扣的静态下）
  const d = createDefaultDevices(true);
  const sim = simulate(d, userWires, { referenceWires: task.refWires, layout: task.layout });
  const hasShort = sim.shortCircuit;
  const errors = [];

  if (hasShort) {
    // 有相线短路并跳闸 → short；纯零-地混接（零排-地排短接、插座 N/PE 互换等，不跳闸）→ npe
    errors.push({ type: sim.fault.trip ? 'short' : 'npe', text: sim.fault.message, terminals: sim.fault.terminals, wireIds: sim.fault.wireIds });
  }

  // 2) 拓扑：纯导线网表分区比较（不把 QF/FR/按钮/KM 的内部触点当作借路边）
  const cmp = comparePartitions(userWires, task.refWires, [], task.layout);
  const refNets = groupByRoot(cmp.ref.groupOf);
  const usrNets = groupByRoot(cmp.usr.groupOf);

  // 2a) 参考节点被拆开 → 缺失连接
  const missingGroups = [];
  for (const [, members] of refNets) {
    if (members.length < 2) continue;
    const byUserRoot = new Map();
    for (const t of members) {
      const r = cmp.usr.groupOf.get(t);
      if (!byUserRoot.has(r)) byUserRoot.set(r, []);
      byUserRoot.get(r).push(t);
    }
    if (byUserRoot.size > 1) {
      const parts = [...byUserRoot.values()].sort((a, b) => b.length - a.length);
      const text = `应连成同一节点：${members.join('、')}；当前被拆成 ${parts.length} 组（${parts.map(g => g.join('+')).join(' ／ ')}）。`;
      missingGroups.push({ terminals: members, text });
    }
  }
  // 2b) 用户把一个连通块跨到了多个参考节点 → 多余/错误连接
  const extraGroups = [];
  for (const [, members] of usrNets) {
    if (members.length < 2) continue;
    const refRoots = new Set(members.map(t => cmp.ref.groupOf.get(t)));
    if (refRoots.size > 1) {
      const parts = [];
      const seen = new Set();
      for (const t of members) {
        const rr = cmp.ref.groupOf.get(t);
        if (seen.has(rr)) continue;
        seen.add(rr);
        const grp = refNets.get(rr) || [t];
        parts.push(grp.filter(x => members.includes(x)));
      }
      const text = `不应连通却被导线接通：${members.join('、')}（把原本独立的 ${parts.length} 个节点 ${parts.map(g => g.join('+')).join(' ／ ')} 并在了一起）。`;
      extraGroups.push({ terminals: members, text });
    }
  }
  for (const g of missingGroups) errors.push({ type: 'missing', ...g });
  for (const g of extraGroups) errors.push({ type: 'extra', ...g });

  // 2c) 重复并联导线：两端子间已有导线又多接一根，或用多根线把同一节点绕成环路
  //（如 SB2:2→KM1:13 与 SB2:2→SB1:3→KM1:13 并联）。5 科参考网表均为无环森林，
  // 因此对用户导线做贪心去环：某根导线删去后两端仍由其余导线连通，即判为重复并联导线并扣分。
  const pairKeyOf = (w) => (w.from < w.to ? w.from + '|' + w.to : w.to + '|' + w.from);
  const refPairs = new Set(task.refWires.map(pairKeyOf));
  const duplicateWires = [];
  {
    const kept = new Set(userWires.map((w, i) => i));
    const order = userWires.map((w, i) => i).sort((i, j) => {
      const ai = refPairs.has(pairKeyOf(userWires[i])) ? 1 : 0;
      const aj = refPairs.has(pairKeyOf(userWires[j])) ? 1 : 0;
      return ai - aj || j - i; // 先查非参考端子对，再查参考端子对；同类按下标倒序（保留先接的那根）
    });
    const connectedWithout = (dropIdx, a, b) => {
      const dsu = new DSU(Object.keys(T));
      for (const i of kept) { if (i !== dropIdx) dsu.union(userWires[i].from, userWires[i].to); }
      return dsu.find(a) === dsu.find(b);
    };
    for (const idx of order) {
      const w = userWires[idx];
      if (connectedWithout(idx, w.from, w.to)) {
        kept.delete(idx);
        duplicateWires.push({
          wireId: w.id, index: idx + 1, from: w.from, to: w.to, terminals: [w.from, w.to],
          text: `第 ${idx + 1} 根导线 ${w.from} → ${w.to} 为重复并联导线：其余导线已把这两个端子连通，此线只形成并联环路，应删除。`,
        });
      }
    }
    duplicateWires.sort((a, b) => a.index - b.index);
    for (const dw of duplicateWires) errors.push({ type: 'duplicate', ...dw });
  }

  // 3) 线色：逐根导线按参考相色/控制线规则判断；线色分按正确接线完成度加权，
  //    避免只接 1 根正确线就拿满 20 分：round(20 × 线色正确的参考线条数 / 参考总条数) − 错色 5/根
  const colorErrors = [];
  userWires.forEach((wire, idx) => {
    const expected = expectedColorKey(task, wire);
    if (wire.color !== expected) {
      const actualLabel = WIRE_COLOR_BY_KEY[wire.color]?.label || String(wire.color || '未指定');
      const expLabel = expectedColorLabel(expected);
      const text = `第 ${idx + 1} 根导线 ${wire.from} → ${wire.to} 用了【${actualLabel}】，应使用【${expLabel}】。`;
      const ce = { type: 'color', wireId: wire.id, index: idx + 1, from: wire.from, to: wire.to, actual: wire.color, expected, text };
      colorErrors.push(ce); errors.push(ce);
    }
  });
  const userColorsByPair = new Map();
  for (const w of userWires) {
    const k = pairKeyOf(w);
    if (!userColorsByPair.has(k)) userColorsByPair.set(k, new Set());
    userColorsByPair.get(k).add(w.color);
  }
  let correctColoredRefs = 0;
  for (const rw of task.refWires) {
    const cols = userColorsByPair.get(pairKeyOf(rw));
    if (cols && cols.has(expectedColorKey(task, rw))) correctColoredRefs++;
  }
  const refTotal = task.refWires.length || 1;
  const colorScore = userWires.length === 0 ? 0
    : Math.max(0, Math.min(20, Math.round(20 * correctColoredRefs / refTotal) - 5 * colorErrors.length));
  const topologyDeduction = 5 * (missingGroups.length + extraGroups.length + duplicateWires.length);
  const topologyScore = hasShort ? 0 : Math.max(0, 80 - topologyDeduction);
  const topologyCorrect = !hasShort && missingGroups.length === 0 && extraGroups.length === 0 && duplicateWires.length === 0;
  const colorCorrect = colorErrors.length === 0 && correctColoredRefs >= task.refWires.length;
  const passed = topologyCorrect && colorCorrect;
  const score = hasShort ? 0 : topologyScore + colorScore;

  const dupText = duplicateWires.length ? `、重复并联导线 ${duplicateWires.length} 根` : '';
  const summary = passed
    ? `接线通过：${userWires.length} 根导线，拓扑正确、线色全部符合规范，用时与工艺分另计。`
    : hasShort
      ? (sim.fault.trip
        ? '存在短路，本次检查不通过（0 分）。请先按报错位置删除或改正短接导线。'
        : '存在零地混接（N 与 PE 短接或互换，严禁零地混接），本次检查不通过（0 分）。请先按报错位置恢复零线与保护线的正确接线。')
      : `未通过：缺失/错误连接 ${missingGroups.length + extraGroups.length} 处${dupText}，错色导线 ${colorErrors.length} 根；拓扑 ${topologyScore}/80，线色 ${colorScore}/20。`;

  return {
    score, topologyScore, colorScore, passed, topologyCorrect, colorCorrect, hasShort,
    missingGroups, extraGroups, duplicateWires, colorErrors, errors, summary,
    wireCount: userWires.length,
    correctColoredRefs, refWireCount: task.refWires.length,
    stats: { missing: missingGroups.length, extra: extraGroups.length, duplicate: duplicateWires.length, color: colorErrors.length },
  };
}

function groupByRoot(groupOf) {
  const m = new Map();
  for (const [terminal, root] of groupOf) {
    if (!m.has(root)) m.set(root, []);
    m.get(root).push(terminal);
  }
  return m;
}

/** 供自检/演示：返回参考导线（不带用户 id） */
export function referenceWireSet(taskOrId) {
  const task = typeof taskOrId === 'string' ? getTask(taskOrId) : taskOrId;
  return task.refWires.map(x => ({ ...x }));
}

/** 供自检：参考导线若意外触发短路则返回可读信息 */
export function assertReferenceClean(taskOrId) {
  const task = typeof taskOrId === 'string' ? getTask(taskOrId) : taskOrId;
  const sim = simulate(createDefaultDevices(true), task.refWires, { layout: task.layout });
  return { shortCircuit: sim.shortCircuit, fault: sim.fault };
}
