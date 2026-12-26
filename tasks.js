// tasks.js — 三个内置实操科目、标准参考接线、相色追踪与接线评分器
import { TERMINALS, TERMINAL_LIST, WIRE_COLOR_BY_KEY } from './components.js';
import { comparePartitions, buildStaticNetlist, simulate, createDefaultDevices } from './sim-engine.js';

const w = (from, to, color) => ({ from, to, color });

/* ---------------- 公共主回路 ---------------- */
const powerToQf1 = [
  w('PWR:L1', 'QF1:L1', 'L1'),
  w('PWR:L2', 'QF1:L2', 'L2'),
  w('PWR:L3', 'QF1:L3', 'L3'),
];
const qf1ToFr = [
  w('QF1:T1', 'FR:L1', 'L1'),
  w('QF1:T2', 'FR:L2', 'L2'),
  w('QF1:T3', 'FR:L3', 'L3'),
];
const qf2Feed = [
  w('PWR:L1', 'QF2:L', 'L1'),
  w('PWR:N', 'QF2:N', 'N'),
];

/* ---------------- 相色追踪（主回路源侧端子 → 相色） ----------------
 * 说明：M:U/V/W 不在追踪表中。换相后同一电机端子可能同时接两根不同相色的线，
 * 每根导线按“源侧主回路端子”的相色判定（例如 KM2:T3→M:U 为 L3 红色）。
 * QF2 进线取自 PWR 的 L1/N 按主回路源色；QF2 出线之后为控制线黑色。
 */
function makeTrace(variant) {
  const t = {
    'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3',
    'QF1:L1': 'L1', 'QF1:L2': 'L2', 'QF1:L3': 'L3',
    'QF1:T1': 'L1', 'QF1:T2': 'L2', 'QF1:T3': 'L3',
    'FR:L1': 'L1', 'FR:L2': 'L2', 'FR:L3': 'L3',
    'FR:T1': 'L1', 'FR:T2': 'L2', 'FR:T3': 'L3',
    'KM1:L1': 'L1', 'KM1:L2': 'L2', 'KM1:L3': 'L3',
    'KM1:T1': 'L1', 'KM1:T2': 'L2', 'KM1:T3': 'L3',
    'KM2:L1': 'L1', 'KM2:L2': 'L2', 'KM2:L3': 'L3',
    'KM2:T1': 'L1', 'KM2:T2': 'L2', 'KM2:T3': 'L3',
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
  // 电源排 N 母排至 QF2:N 进线：淡蓝
  if (a.id === 'PWR:N' || b.id === 'PWR:N') return 'N';
  return 'control';
}

export function expectedColorLabel(key) {
  if (key === 'MIXED') return '两相混接（相色不一致）';
  return WIRE_COLOR_BY_KEY[key]?.label || key;
}

function makeTask(def) {
  const refWires = def.refWires.map((x, i) => ({ id: `ref-${def.id}-${i + 1}`, ...x }));
  return { ...def, refWires, phaseTrace: makeTrace(def.id) };
}

/* ================================================================== */
/* 科目一：点动控制                                                     */
/* ================================================================== */
const jog = makeTask({
  id: 'jog', no: 1, badge: '科目一', title: '点动控制电路', subtitle: '三相异步电动机 · 点动',
  difficulty: '入门', duration: '约 6–10 分钟',
  summary: '按住启动按钮 SB2 时 KM1 吸合、电机正转；松开 SB2 后 KM1 立即释放、电机停止。控制回路不接自锁触点。',
  steps: [
    '合上 QF2，再合上 QF1（先控制、后主回路）。',
    '按住绿色启动按钮 SB2 不放：观察 KM1 吸合舌缩回变橙、电机正转、HL1 亮。',
    '松开 SB2：KM1 立即释放，电机停转、HL1 熄灭。',
    '按 FR 的红色 STOP 测试键模拟过载，再按蓝色 RESET 复位。',
  ],
  keyPoints: [
    '控制链：QF2:T1 → FR:95 → FR:96 → SB1:1 → SB1:2 → SB2:3 → SB2:4 → KM1:A1。',
    'KM1:A2 与 HL1:X2 汇总接 QF2:T2；HL1:X1 并联在 KM1:A1。',
    '没有自锁：SB2 两端未并联 KM1 的 13NO-14NO。',
  ],
  refWires: [
    ...powerToQf1, ...qf1ToFr, ...qf2Feed,
    w('FR:T1', 'KM1:L1', 'L1'), w('FR:T2', 'KM1:L2', 'L2'), w('FR:T3', 'KM1:L3', 'L3'),
    w('KM1:T1', 'M:U', 'L1'), w('KM1:T2', 'M:V', 'L2'), w('KM1:T3', 'M:W', 'L3'),
    w('PWR:PE', 'M:PE', 'PE'),
    w('QF2:T1', 'FR:95', 'control'),
    w('FR:96', 'SB1:1', 'control'),
    w('SB1:2', 'SB2:3', 'control'),
    w('SB2:4', 'KM1:A1', 'control'),
    w('KM1:A2', 'QF2:T2', 'control'),
    w('SB2:4', 'HL1:X1', 'control'),
    w('HL1:X2', 'QF2:T2', 'control'),
  ],
});

/* ================================================================== */
/* 科目二：连续运行（自锁）                                             */
/* ================================================================== */
const continuous = makeTask({
  id: 'continuous', no: 2, badge: '科目二', title: '连续运行（自锁）控制电路', subtitle: '三相异步电动机 · 自锁',
  difficulty: '基础', duration: '约 10–15 分钟',
  summary: '点按 SB2 后，KM1 的 13NO-14NO 并联在 SB2 两端保持线圈得电，电机持续运行；按 SB1 或 FR 脱扣即停止。',
  steps: [
    '合上 QF2，再合上 QF1。',
    '点按一下绿色启动按钮 SB2 后松开：KM1 经 13NO-14NO 自锁保持，电机持续正转、HL1 常亮。',
    '按一下红色停止按钮 SB1：KM1 释放、电机停止。',
    '再次启动后按 FR 的 STOP 测试键：95-96 断开使 KM1 释放；按 RESET 复位。',
  ],
  keyPoints: [
    '自锁支路：SB1:2 → KM1:13NO，KM1:14NO → KM1:A1（与 SB2 的 3-4 并联）。',
    '停止与保护：SB1 常闭串在 SB1:1-SB1:2 之间；FR 95-96 常闭串在控制链最前端。',
    'KM1:A2、HL1:X2 接控制零线 QF2:T2；HL1:X1 与 KM1:A1 同节点。',
  ],
  refWires: [
    ...powerToQf1, ...qf1ToFr, ...qf2Feed,
    w('FR:T1', 'KM1:L1', 'L1'), w('FR:T2', 'KM1:L2', 'L2'), w('FR:T3', 'KM1:L3', 'L3'),
    w('KM1:T1', 'M:U', 'L1'), w('KM1:T2', 'M:V', 'L2'), w('KM1:T3', 'M:W', 'L3'),
    w('PWR:PE', 'M:PE', 'PE'),
    w('QF2:T1', 'FR:95', 'control'),
    w('FR:96', 'SB1:1', 'control'),
    w('SB1:2', 'SB2:3', 'control'),
    w('SB1:2', 'KM1:13', 'control'),
    w('SB2:4', 'KM1:A1', 'control'),
    w('KM1:14', 'KM1:A1', 'control'),
    w('KM1:A2', 'QF2:T2', 'control'),
    w('KM1:A1', 'HL1:X1', 'control'),
    w('HL1:X2', 'QF2:T2', 'control'),
  ],
});

/* ================================================================== */
/* 科目三：接触器联锁正反转                                              */
/* ================================================================== */
const forwardReverse = makeTask({
  id: 'forward-reverse', no: 3, badge: '科目三', title: '接触器联锁正反转控制电路', subtitle: '双重自锁 + 接触器 21NC-22NC 电气互锁',
  difficulty: '进阶', duration: '约 15–25 分钟',
  summary: 'KM1 正转、KM2 反转，主回路对调 U、W 两相；控制回路把对方 21NC-22NC 串入各支路，实现“先停后反”的接触器联锁。',
  steps: [
    '合上 QF2，再合上 QF1。',
    '点按 SB2：KM1 吸合并自锁，电机正转、HL1 亮；此时直接按 SB3，KM2 不应吸合。',
    '按 SB1 停止，KM1 释放；再点按 SB3：KM2 吸合并自锁，电机反转、HL2 亮。',
    'KM2 运行时直接按 SB2 也不应吸合；必须先按 SB1 停止再换向。',
  ],
  keyPoints: [
    '主回路换相：KM2:T3→M:U（L3 红）、KM2:T1→M:W（L1 黄）、KM2:T2→M:V（L2 绿）。',
    '正转支路：SB2:4 → KM2:21NC-22NC → KM1:A1；自锁 KM1:13-14 并联在 SB2 与 KM2 常闭的串联组合两端。',
    '反转支路：SB3:4 → KM1:21NC-22NC → KM2:A1；自锁 KM2:13-14 并联在 SB3 与 KM1 常闭的串联组合两端。',
    '两只接触器 A2 与 HL1:X2、HL2:X2 均接控制零线 QF2:T2；HL1:X1 并 KM1:A1，HL2:X1 并 KM2:A1。',
  ],
  refWires: [
    ...powerToQf1, ...qf1ToFr, ...qf2Feed,
    w('FR:T1', 'KM1:L1', 'L1'), w('FR:T2', 'KM1:L2', 'L2'), w('FR:T3', 'KM1:L3', 'L3'),
    w('FR:T1', 'KM2:L1', 'L1'), w('FR:T2', 'KM2:L2', 'L2'), w('FR:T3', 'KM2:L3', 'L3'),
    w('KM1:T1', 'M:U', 'L1'), w('KM1:T2', 'M:V', 'L2'), w('KM1:T3', 'M:W', 'L3'),
    w('KM2:T3', 'M:U', 'L3'), w('KM2:T1', 'M:W', 'L1'), w('KM2:T2', 'M:V', 'L2'),
    w('PWR:PE', 'M:PE', 'PE'),
    w('QF2:T1', 'FR:95', 'control'),
    w('FR:96', 'SB1:1', 'control'),
    w('SB1:2', 'SB2:3', 'control'),
    w('SB1:2', 'SB3:3', 'control'),
    w('SB1:2', 'KM1:13', 'control'),
    w('SB1:2', 'KM2:13', 'control'),
    // 正转支路：SB2 与 KM1 自锁并联后，经 KM2 的 21NC-22NC 进 KM1 线圈
    w('SB2:4', 'KM1:14', 'control'),
    w('SB2:4', 'KM2:21', 'control'),
    w('KM2:22', 'KM1:A1', 'control'),
    w('KM1:A1', 'HL1:X1', 'control'),
    // 反转支路：SB3 与 KM2 自锁并联后，经 KM1 的 21NC-22NC 进 KM2 线圈
    w('SB3:4', 'KM2:14', 'control'),
    w('SB3:4', 'KM1:21', 'control'),
    w('KM1:22', 'KM2:A1', 'control'),
    w('KM2:A1', 'HL2:X1', 'control'),
    // 线圈与指示灯零线
    w('KM1:A2', 'QF2:T2', 'control'),
    w('KM2:A2', 'QF2:T2', 'control'),
    w('HL1:X2', 'QF2:T2', 'control'),
    w('HL2:X2', 'QF2:T2', 'control'),
  ],
});

export const TASKS = [jog, continuous, forwardReverse];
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

  // 1) 先检短路（在 QF1、QF2 均合闸、按钮松开、FR 未脱扣的静态下）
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

/** 供自检/演示：返回某科目的参考导线（带 ref- 前缀 id，不带用户 id） */
export function referenceWireSet(taskOrId) {
  const task = typeof taskOrId === 'string' ? getTask(taskOrId) : taskOrId;
  return task.refWires.map(x => ({ ...x }));
}

/** 供自检：参考导线若意外触发短路则抛出可读信息 */
export function assertReferenceClean(taskOrId) {
  const task = typeof taskOrId === 'string' ? getTask(taskOrId) : taskOrId;
  const sim = simulate(createDefaultDevices(true), task.refWires);
  return { shortCircuit: sim.shortCircuit, fault: sim.fault };
}
