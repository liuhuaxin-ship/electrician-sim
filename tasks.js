// tasks.js — K31-04 试点科目：标准参考接线、相色追踪与接线评分器
import { TERMINALS, WIRE_COLOR_BY_KEY } from './components.js';
import { comparePartitions, simulate, createDefaultDevices } from './sim-engine.js';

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
  const a = TERMINALS[wire.from], b = TERMINALS[wire.to];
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
  return { ...def, refWires, phaseTrace: makeTrace() };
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

export const TASKS = [k3104];
export function getTask(id) { return TASKS.find(t => t.id === id) || TASKS[0]; }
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
 *   missingGroups:[{terminals, text}], extraGroups:[{terminals, text}],
 *   colorErrors:[{wireId,index,from,to,actual,expected,text}], errors:[...], summary }
 */
export function checkWiring(taskOrId, wires) {
  const task = typeof taskOrId === 'string' ? getTask(taskOrId) : taskOrId;
  const userWires = (wires || []).filter(x => x && TERMINALS[x.from] && TERMINALS[x.to] && x.from !== x.to);

  // 1) 先检短路（QF1 合闸、按钮松开、FR 未脱扣的静态下）
  const d = createDefaultDevices(true);
  const sim = simulate(d, userWires, { referenceWires: task.refWires });
  const hasShort = sim.shortCircuit;
  const errors = [];

  if (hasShort) {
    errors.push({ type: 'short', text: sim.fault.message, terminals: sim.fault.terminals, wireIds: sim.fault.wireIds });
  }

  // 2) 拓扑：纯导线网表分区比较（不把 QF/FR/按钮/KM 的内部触点当作借路边）
  const cmp = comparePartitions(userWires, task.refWires, []);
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

  // 3) 线色：逐根导线按参考相色/控制线规则判断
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

  const topologyDeduction = 5 * (missingGroups.length + extraGroups.length);
  const topologyScore = hasShort ? 0 : Math.max(0, 80 - topologyDeduction);
  const colorScore = userWires.length === 0 ? 0 : Math.max(0, 20 - 5 * colorErrors.length);
  const topologyCorrect = !hasShort && missingGroups.length === 0 && extraGroups.length === 0;
  const colorCorrect = colorErrors.length === 0;
  const passed = topologyCorrect && colorCorrect;
  const score = hasShort ? 0 : topologyScore + colorScore;

  const summary = passed
    ? `接线通过：${userWires.length} 根导线，拓扑正确、线色全部符合规范，用时与工艺分另计。`
    : hasShort
      ? '存在短路，本次检查不通过（0 分）。请先按报错位置删除或改正短接导线。'
      : `未通过：缺失/错误连接 ${missingGroups.length + extraGroups.length} 处，错色导线 ${colorErrors.length} 根；拓扑 ${topologyScore}/80，线色 ${colorScore}/20。`;

  return {
    score, topologyScore, colorScore, passed, topologyCorrect, colorCorrect, hasShort,
    missingGroups, extraGroups, colorErrors, errors, summary,
    wireCount: userWires.length,
    stats: { missing: missingGroups.length, extra: extraGroups.length, color: colorErrors.length },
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
  const sim = simulate(createDefaultDevices(true), task.refWires);
  return { shortCircuit: sim.shortCircuit, fault: sim.fault };
}
