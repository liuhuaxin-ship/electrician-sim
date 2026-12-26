// sim-engine.js — 基于图连通性 / 并查集的低压电工电路仿真引擎（纯函数核心，无 DOM 依赖）
import { TERMINALS, TERMINAL_LIST, WIRE_COLOR_BY_KEY } from './components.js';

export const MAX_ITER = 12;
export const SOURCE_TERMINALS = ['PWR:L1', 'PWR:L2', 'PWR:L3', 'PWR:N', 'PWR:PE'];
export const PHASE_TERMINALS = { 'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3' };
export const LIVE_SOURCES = ['L1', 'L2', 'L3', 'N'];

/* ------------------------------------------------------------------ */
/* 并查集                                                              */
/* ------------------------------------------------------------------ */
export class DSU {
  constructor(items = []) {
    this.parent = new Map();
    for (const it of items) this.add(it);
  }
  add(x) {
    if (!this.parent.has(x)) this.parent.set(x, x);
    return x;
  }
  find(x) {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let r = x;
    while (this.parent.get(r) !== r) r = this.parent.get(r);
    let c = x;
    while (this.parent.get(c) !== c) { const n = this.parent.get(c); this.parent.set(c, r); c = n; }
    return r;
  }
  union(a, b) {
    const ra = this.find(a), rb = this.find(b);
    if (ra === rb) return false;
    this.parent.set(ra, rb);
    return true;
  }
  groups() {
    const out = new Map();
    for (const x of this.parent.keys()) {
      const r = this.find(x);
      if (!out.has(r)) out.set(r, []);
      out.get(r).push(x);
    }
    return out;
  }
  same(a, b) { return this.find(a) === this.find(b); }
}

/* ------------------------------------------------------------------ */
/* 器件默认状态与内部连接                                              */
/* ------------------------------------------------------------------ */
export function createDefaultDevices(closed = false) {
  return {
    QF1: { closed: !!closed },
    QF2: { closed: !!closed },
    KM1: { energized: false },
    KM2: { energized: false },
    FR: { tripped: false, setting: 2.5 },
    SB1: { pressed: false }, SB2: { pressed: false }, SB3: { pressed: false },
  };
}

export function normalizeDevices(devices = {}) {
  const d = createDefaultDevices(false);
  d.QF1.closed = !!(devices.QF1 && devices.QF1.closed);
  d.QF2.closed = !!(devices.QF2 && devices.QF2.closed);
  d.KM1.energized = !!(devices.KM1 && devices.KM1.energized);
  d.KM2.energized = !!(devices.KM2 && devices.KM2.energized);
  d.FR.tripped = !!(devices.FR && devices.FR.tripped);
  d.FR.setting = devices.FR && Number.isFinite(Number(devices.FR.setting)) ? Number(devices.FR.setting) : 2.5;
  for (const sb of ['SB1', 'SB2', 'SB3']) d[sb].pressed = !!(devices[sb] && devices[sb].pressed);
  return d;
}

/**
 * 动态内部连接。返回 [{ a, b, kind:'passive', label }]。
 * km 参数允许引擎在迭代中传入“下一拍”的接触器状态，而不改动 devices。
 */
export function getPassiveLinks(devices, kmOverride = null) {
  const d = normalizeDevices(devices);
  const km = kmOverride || { KM1: d.KM1.energized, KM2: d.KM2.energized };
  const links = [];
  const add = (a, b, label) => links.push({ a, b, kind: 'passive', label });

  if (d.QF1.closed) {
    add('QF1:L1', 'QF1:T1', 'QF1 第1极合闸');
    add('QF1:L2', 'QF1:T2', 'QF1 第2极合闸');
    add('QF1:L3', 'QF1:T3', 'QF1 第3极合闸');
  }
  if (d.QF2.closed) {
    add('QF2:L', 'QF2:T1', 'QF2 L极合闸');
    add('QF2:N', 'QF2:T2', 'QF2 N极合闸');
  }
  // 热继电器：主回路三极始终导通（热元件），控制触点随脱扣状态切换
  add('FR:L1', 'FR:T1', 'FR 主回路 L1-T1');
  add('FR:L2', 'FR:T2', 'FR 主回路 L2-T2');
  add('FR:L3', 'FR:T3', 'FR 主回路 L3-T3');
  if (!d.FR.tripped) add('FR:95', 'FR:96', 'FR 95-96 常闭闭合');
  else add('FR:97', 'FR:98', 'FR 97-98 脱扣后闭合');

  // 按钮：SB1 常闭（未按下时闭合），SB2/SB3 常开（按下时闭合）
  if (!d.SB1.pressed) add('SB1:1', 'SB1:2', 'SB1 停止按钮常闭闭合');
  if (d.SB2.pressed) add('SB2:3', 'SB2:4', 'SB2 启动按钮按下闭合');
  if (d.SB3.pressed) add('SB3:3', 'SB3:4', 'SB3 反转按钮按下闭合');

  // 接触器：吸合→主触点与 NO 闭合、NC 断开；释放→仅 NC 闭合。
  // 注意：未吸合时主触点、未按下时按钮触点“断开”，因此不加入导通边。
  for (const id of ['KM1', 'KM2']) {
    const on = !!km[id];
    if (on) {
      for (let i = 1; i <= 3; i++) add(`${id}:L${i}`, `${id}:T${i}`, `${id} 主触点闭合`);
      add(`${id}:13`, `${id}:14`, `${id} 13NO-14NO 吸合闭合`);
    } else {
      add(`${id}:21`, `${id}:22`, `${id} 21NC-22NC 常闭闭合`);
    }
  }
  return links;
}

/** 静态验收/未吸合态内部连接：QF 强制闭合、FR 复位、按钮松开、KM 均未吸合 */
export function getStaticLinks() {
  return getPassiveLinks(createDefaultDevices(true), { KM1: false, KM2: false });
}

/* ------------------------------------------------------------------ */
/* 图构建                                                              */
/* ------------------------------------------------------------------ */
function normalizeWires(wires) {
  return (wires || []).filter(w => w && TERMINALS[w.from] && TERMINALS[w.to] && w.from !== w.to);
}

function buildGraph(wires, links) {
  const dsu = new DSU(TERMINAL_LIST.map(t => t.id));
  for (const w of normalizeWires(wires)) dsu.union(w.from, w.to);
  for (const l of links) dsu.union(l.a, l.b);
  // 源映射：root -> Set(source kinds)
  const rootSources = new Map();
  const rootSourceTerms = new Map();
  for (const sid of SOURCE_TERMINALS) {
    const kind = TERMINALS[sid]?.port; // L1/L2/L3/N/PE
    const r = dsu.find(sid);
    if (!rootSources.has(r)) { rootSources.set(r, new Set()); rootSourceTerms.set(r, []); }
    rootSources.get(r).add(kind);
    rootSourceTerms.get(r).push(sid);
  }
  return { dsu, rootSources, rootSourceTerms };
}

function sourcesOf(graph, terminalId) {
  const r = graph.dsu.find(terminalId);
  return graph.rootSources.get(r) || new Set();
}

/** 线圈 / 指示灯两端电压：L-N=220V，异相 L-L=380V */
export function voltageBetween(setA, setB) {
  if (!setA || !setB) return { voltage: 0, type: null };
  const phasesA = ['L1', 'L2', 'L3'].filter(p => setA.has(p));
  const phasesB = ['L1', 'L2', 'L3'].filter(p => setB.has(p));
  if (setA.has('N') && phasesB.length) return { voltage: 220, type: 'L-N' };
  if (setB.has('N') && phasesA.length) return { voltage: 220, type: 'L-N' };
  for (const a of phasesA) for (const b of phasesB) if (a !== b) return { voltage: 380, type: 'L-L' };
  return { voltage: 0, type: null };
}

/* ------------------------------------------------------------------ */
/* 短路检测：仅导线 + 无源导通边，不含任何负载                          */
/* ------------------------------------------------------------------ */
function isShortGroup(srcs) {
  if (!srcs || !srcs.size) return false;
  const phases = ['L1', 'L2', 'L3'].filter(p => srcs.has(p));
  return phases.length >= 2 || (phases.length >= 1 && (srcs.has('N') || srcs.has('PE')));
}

/** 在给定器件状态下是否仍存在短路（用于判断断开哪一只断路器可以清除故障） */
function hasShortWith(wires, devices, km) {
  const graph = buildGraph(normalizeWires(wires), getPassiveLinks(devices, km));
  for (const srcs of graph.rootSources.values()) if (isShortGroup(srcs)) return true;
  return false;
}

function detectShorts(wires, links, graph, ctx = {}) {
  const groups = graph.dsu.groups();
  const validWires = normalizeWires(wires);
  const wireById = new Map(validWires.map(w => [w.id, w]));
  const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const refPairs = new Set((ctx.referenceWires || []).map(w => pairKey(w.from, w.to)));
  const shorts = [];
  for (const [root, members] of groups) {
    const srcs = graph.rootSources.get(root);
    if (!isShortGroup(srcs)) continue;
    const phases = ['L1', 'L2', 'L3'].filter(p => srcs.has(p));
    const hasN = srcs.has('N'), hasPE = srcs.has('PE');
    const memberSet = new Set(members);
    const allWireIds = validWires.filter(w => memberSet.has(w.from)).map(w => w.id);
    // 若调用方提供 referenceWires，则优先把“非参考导线”作为故障导线报告
    const extraIds = allWireIds.filter(id => !refPairs.has(pairKey(wireById.get(id).from, wireById.get(id).to)));
    const wireIds = extraIds.length ? extraIds : allWireIds;
    const wirePairs = wireIds.map(id => { const w = wireById.get(id); return { id, from: w.from, to: w.to, color: w.color }; });
    const involvedLinks = links.filter(l => memberSet.has(l.a) && memberSet.has(l.b));
    const userTerms = wirePairs.flatMap(w => [w.from, w.to]);
    const sourceTerms = graph.rootSourceTerms.get(root) || [];
    const kinds = [];
    if (phases.length >= 2) kinds.push('相间短路');
    if (phases.length >= 1 && hasN) kinds.push('相-零短路');
    if (phases.length >= 1 && hasPE) kinds.push('相-保护线短路');

    // 跳闸目标：通过“断开 QF2 能否清障 / 断开 QF1 能否清障”决定。
    // 仅 QF2 能清障（故障只在 QF2 负载侧）→ 跳 QF2；其余（包括电源排直接短接）→ 跳 QF1。
    let trip = 'QF1';
    if (ctx.devices) {
      const dQf2 = normalizeDevices(ctx.devices); dQf2.QF2.closed = false;
      const dQf1 = normalizeDevices(ctx.devices); dQf1.QF1.closed = false;
      const clearsByQf2 = ctx.devices.QF2.closed && !hasShortWith(validWires, dQf2, ctx.km);
      const clearsByQf1 = ctx.devices.QF1.closed && !hasShortWith(validWires, dQf1, ctx.km);
      if (clearsByQf2 && !clearsByQf1) trip = 'QF2';
    }
    shorts.push({
      root, sources: [...srcs], sourceTerms, kinds, wireIds, allWireIds, wirePairs,
      links: involvedLinks, terminals: [...new Set([...userTerms, ...sourceTerms])], trip,
    });
  }
  shorts.sort((a, b) => (a.trip === 'QF1' ? 0 : 1) - (b.trip === 'QF1' ? 0 : 1));
  return shorts;
}

/* ------------------------------------------------------------------ */
/* 主仿真入口                                                          */
/* ------------------------------------------------------------------ */
/**
 * @param {object} devices 器件状态
 * @param {Array} wires 导线 [{id, from, to, color}]
 * @param {object} options { maxIter }
 */
export function simulate(devicesInput, wires, options = {}) {
  const maxIter = options.maxIter ?? MAX_ITER;
  const devices = normalizeDevices(devicesInput);
  const validWires = normalizeWires(wires);
  let km = { KM1: devices.KM1.energized, KM2: devices.KM2.energized };
  const seen = new Set([stateKey(km)]);
  let iterations = 0, stable = false, oscillation = false;
  let finalGraph = null, finalLinks = null, finalCoils = null;
  let shortInfo = null, allShorts = [];

  for (let step = 1; step <= maxIter; step++) {
    iterations = step;
    const links = getPassiveLinks(devices, km);
    const graph = buildGraph(validWires, links);
    const shorts = detectShorts(validWires, links, graph, { devices, km, referenceWires: options.referenceWires || null });
    if (shorts.length) {
      shortInfo = shorts[0];
      allShorts = shorts;
      finalGraph = graph; finalLinks = links;
      break;
    }
    const coils = evaluateCoils(graph);
    const next = { KM1: coils.KM1.active, KM2: coils.KM2.active };
    const same = next.KM1 === km.KM1 && next.KM2 === km.KM2;
    finalGraph = graph; finalLinks = links; finalCoils = coils;
    if (same) { stable = true; break; }
    const key = stateKey(next);
    if (seen.has(key)) {
      // 出现两拍振荡：采用下一状态再分析一次并标记，不再继续循环
      km = next; oscillation = true;
      const g2 = buildGraph(validWires, getPassiveLinks(devices, km));
      finalGraph = g2; finalLinks = getPassiveLinks(devices, km);
      finalCoils = evaluateCoils(g2);
      break;
    }
    seen.add(key);
    km = next;
  }

  if (shortInfo) return buildShortResult(devices, shortInfo, iterations, maxIter, allShorts);

  const graph = finalGraph;
  const coils = finalCoils || evaluateCoils(graph);
  const kmFinal = { KM1: coils.KM1.active, KM2: coils.KM2.active };
  const lamps = evaluateLamps(graph);
  const motor = evaluateMotor(graph);
  const liveInfo = evaluateLiveWires(validWires, graph);
  const nodePotentials = buildNodePotentials(graph);

  const fr = {
    tripped: devices.FR.tripped,
    setting: devices.FR.setting,
    overload: motor.running && motor.current > devices.FR.setting * 1.25,
  };
  if (fr.overload) {
    // 引擎只给出建议：过流时提示由 app 将 FR 置为脱扣
    fr.suggestTrip = true;
  }

  const messages = buildMessages({ devices, km: kmFinal, coils, lamps, motor, stable, oscillation, iterations, validWires, graph });

  return {
    ok: true,
    iterations,
    stable: stable && !oscillation,
    oscillation,
    shortCircuit: false,
    fault: null,
    tripped: [],
    devices: {
      QF1: { closed: devices.QF1.closed }, QF2: { closed: devices.QF2.closed },
      KM1: { energized: kmFinal.KM1 }, KM2: { energized: kmFinal.KM2 },
      FR: { tripped: devices.FR.tripped, setting: devices.FR.setting },
      SB1: { pressed: devices.SB1.pressed }, SB2: { pressed: devices.SB2.pressed }, SB3: { pressed: devices.SB3.pressed },
    },
    coils, lights: lamps, motor, liveWireIds: liveInfo.liveWireIds, wireSources: liveInfo.wireSources,
    nodePotentials, messages,
  };
}

function stateKey(km) { return `${km.KM1 ? 1 : 0}${km.KM2 ? 1 : 0}`; }

function evaluateCoils(graph) {
  const out = {};
  for (const id of ['KM1', 'KM2']) {
    const setA = sourcesOf(graph, `${id}:A1`), setB = sourcesOf(graph, `${id}:A2`);
    const v = voltageBetween(setA, setB);
    const sameRoot = graph.dsu.find(`${id}:A1`) === graph.dsu.find(`${id}:A2`);
    out[id] = {
      active: !sameRoot && v.voltage > 0,
      voltage: sameRoot ? 0 : v.voltage,
      type: sameRoot ? null : v.type,
      aSources: [...setA], bSources: [...setB],
    };
  }
  return out;
}

function evaluateLamps(graph) {
  const out = {};
  for (const id of ['HL1', 'HL2']) {
    const setA = sourcesOf(graph, `${id}:X1`), setB = sourcesOf(graph, `${id}:X2`);
    const v = voltageBetween(setA, setB);
    const sameRoot = graph.dsu.find(`${id}:X1`) === graph.dsu.find(`${id}:X2`);
    out[id] = { lit: !sameRoot && v.voltage > 0, voltage: sameRoot ? 0 : v.voltage, type: sameRoot ? null : v.type };
  }
  return out;
}

function evaluateMotor(graph) {
  const terminals = ['U', 'V', 'W'];
  const phaseVals = { L1: 1, L2: 2, L3: 3 };
  const assigned = {}; // U -> 'L1' | null
  const missingPhases = [];
  const roots = {};
  for (const t of terminals) {
    roots[t] = graph.dsu.find(`M:${t}`);
    const set = sourcesOf(graph, `M:${t}`);
    const phases = ['L1', 'L2', 'L3'].filter(p => set.has(p));
    if (phases.length === 1) assigned[t] = phases[0];
    else { assigned[t] = null; missingPhases.push(t); }
  }
  const presentCount = terminals.filter(t => assigned[t]).length;
  const lineVoltages = { U: 0, V: 0, W: 0 };
  const seq = terminals.map(t => assigned[t] ? phaseVals[assigned[t]] : null);
  let running = false, direction = 'stopped', phaseLoss = false;

  if (presentCount === 3) {
    // 三端均获得相线电位。正常情况三个相异；若相同则不会旋转（引擎此时通常已判短路，双接触器同时吸合时）
    const distinct = new Set(seq).size === 3;
    if (distinct) {
      running = true;
      // 正序：[1,2,3] 及其循环移位；逆序为其余排列
      direction = (seq[0] === 1 && seq[1] === 2 && seq[2] === 3) || (seq[0] === 2 && seq[1] === 3 && seq[2] === 1) || (seq[0] === 3 && seq[1] === 1 && seq[2] === 2) ? 'forward' : 'reverse';
      lineVoltages.U = 380; lineVoltages.V = 380; lineVoltages.W = 380;
    }
  } else if (presentCount > 0) {
    phaseLoss = true;
  }
  const current = running ? 1.15 : 0; // 额定约 1.15A，用于 FR 简化过载判据
  return {
    running, direction, phaseLoss, missingPhases,
    phases: assigned,
    lineVoltages,
    windingVoltages: { U: running ? 220 : 0, V: running ? 220 : 0, W: running ? 220 : 0 },
    rpm: running ? (direction === 'forward' ? 1420 : -1420) : 0,
    current,
    neutralNote: '星形中性点为虚拟节点，不接地；PE 不参与旋转判据',
  };
}

function evaluateLiveWires(wires, graph) {
  const liveWireIds = [];
  const wireSources = {};
  for (const w of wires) {
    const r = graph.dsu.find(w.from);
    const set = graph.rootSources.get(r) || new Set();
    const live = LIVE_SOURCES.some(s => set.has(s));
    wireSources[w.id] = { live, sources: [...set] };
    if (live) liveWireIds.push(w.id);
  }
  return { liveWireIds, wireSources };
}

function buildNodePotentials(graph) {
  const out = {};
  for (const t of TERMINAL_LIST) {
    const set = graph.rootSources.get(graph.dsu.find(t.id));
    const sources = set ? [...set] : [];
    const phase = ['L1', 'L2', 'L3', 'N', 'PE'].find(p => sources.includes(p)) || null;
    out[t.id] = { sources, phase, live: sources.some(s => LIVE_SOURCES.includes(s)) };
  }
  return out;
}

function buildShortResult(devices, info, iterations, maxIter, allShorts = []) {
  const tripped = [...new Set([info, ...allShorts].map(s => s.trip))];
  if (tripped.includes('QF1') && !tripped.includes('QF2') && info.trip !== 'QF1') tripped.unshift('QF1');
  const sourceNames = info.sources.map(s => ({ L1: 'L1 相线', L2: 'L2 相线', L3: 'L3 相线', N: 'N 中性线', PE: 'PE 保护线' })[s] || s);
  const label = info.kinds.join(' + ');
  let where;
  if (info.wirePairs && info.wirePairs.length) {
    const shown = info.wirePairs.slice(0, 3).map(w => `${w.from} → ${w.to}`).join('、');
    where = `导线 ${shown}${info.wirePairs.length > 3 ? ` 等 ${info.wirePairs.length} 根` : ''}`;
  } else {
    where = info.links[0]?.label || '内部连接';
  }
  const message = `短路跳闸【${label}】：${sourceNames.join(' 与 ')} 经 ${where} 直接连通，回路中没有负载。${info.trip} 已跳闸并弹回 OFF；请删除或改正短接导线后重新合闸。`;
  return {
    ok: false, iterations, stable: false, oscillation: false,
    shortCircuit: true,
    fault: {
      kinds: info.kinds, sources: info.sources, sourceTerms: info.sourceTerms,
      wireIds: info.wireIds, allWireIds: info.allWireIds || info.wireIds, wirePairs: info.wirePairs || [], links: info.links, terminals: info.terminals,
      comps: [...new Set(info.terminals.map(t => TERMINALS[t]?.comp).filter(Boolean))],
      trip: info.trip,
      label,
      message,
    },
    tripped,
    devices: {
      QF1: { closed: info.trip === 'QF1' ? false : devices.QF1.closed },
      QF2: { closed: info.trip === 'QF2' ? false : devices.QF2.closed },
      KM1: { energized: false }, KM2: { energized: false },
      FR: { tripped: devices.FR.tripped, setting: devices.FR.setting },
      SB1: { pressed: devices.SB1.pressed }, SB2: { pressed: devices.SB2.pressed }, SB3: { pressed: devices.SB3.pressed },
    },
    coils: { KM1: { active: false, voltage: 0, type: null }, KM2: { active: false, voltage: 0, type: null } },
    lights: { HL1: { lit: false, voltage: 0 }, HL2: { lit: false, voltage: 0 } },
    motor: { running: false, direction: 'stopped', phaseLoss: false, missingPhases: [], phases: { U: null, V: null, W: null }, lineVoltages: { U: 0, V: 0, W: 0 }, windingVoltages: { U: 0, V: 0, W: 0 }, rpm: 0, current: 0 },
    liveWireIds: [], wireSources: {}, nodePotentials: {},
    messages: [message],
  };
}

function buildMessages({ devices, km, coils, lamps, motor, validWires, graph }) {
  const msgs = [];
  if (!devices.QF1.closed && !devices.QF2.closed) msgs.push('QF1、QF2 均处于 OFF：主回路与控制回路未送电。');
  else if (!devices.QF2.closed) msgs.push('QF2 处于 OFF：控制回路未送电，线圈与指示灯不会动作。');
  else if (!devices.QF1.closed) msgs.push('QF1 处于 OFF：主回路未送电，电动机不会旋转。');
  else msgs.push('QF1、QF2 已合闸：主回路与控制回路电源就绪。');

  if (devices.FR.tripped) msgs.push('FR 热继电器已脱扣：95-96 常闭断开，控制回路被切断；97-98 常开闭合。请排查后按 RESET 复位。');

  const wireCount = validWires.length;
  if (wireCount === 0) msgs.push('画布上还没有导线：请点击两个端子开始接线，或打开“参考接线”观摩。');

  for (const id of ['KM1', 'KM2']) {
    const c = coils[id], on = km[id];
    if (on) {
      msgs.push(`${id} 线圈 A1-A2 形成 ${c.voltage}V（${c.type}）有效回路 → 吸合：主触点闭合，13NO-14NO 闭合，21NC-22NC 断开。`);
    } else if (c.aSources.length || c.bSources.length) {
      const src = [...new Set([...c.aSources, ...c.bSources])].join('/') || '无';
      msgs.push(`${id} 线圈尚未得电：A1 侧 [${c.aSources.join(',') || '无电源'}]，A2 侧 [${c.bSources.join(',') || '无电源'}]；需要一端接控制火线、另一端接控制零线（或另一相）。`);
    } else {
      msgs.push(`${id} 线圈 A1/A2 当前没有接到电源，未吸合（21NC-22NC 保持闭合）。`);
    }
  }
  if (lamps.HL1.lit) msgs.push(`HL1 指示灯点亮（${lamps.HL1.voltage}V，${lamps.HL1.type}）。`);
  if (lamps.HL2.lit) msgs.push(`HL2 指示灯点亮（${lamps.HL2.voltage}V，${lamps.HL2.type}）。`);
  if (motor.running) {
    msgs.push(`电动机 M 三端 U/V/W 分别得到 ${motor.phases.U}/${motor.phases.V}/${motor.phases.W} → 三相齐全，${motor.direction === 'forward' ? '正转（顺时针）' : '反转（逆时针）'}，约 ${Math.abs(motor.rpm)} r/min。`);
  } else if (motor.phaseLoss) {
    msgs.push(`电动机 M 缺相：${motor.missingPhases.join('、')} 端未取得相线电位，立即停转！请检查 KM1/KM2 主触点、FR 与 M 的接线。`);
  } else if (km.KM1 || km.KM2) {
    msgs.push('接触器已吸合，但电动机 U/V/W 未取得完整三相电源，电动机不转。');
  }
  return msgs;
}

/* ------------------------------------------------------------------ */
/* 静态验收拓扑辅助：不依赖动态状态，所有接触器均按未吸合处理            */
/* ------------------------------------------------------------------ */
/**
 * 用指定导线和内部边构建分区。返回 { dsu, groups, groupOf: Map(terminal -> groupKey) }
 * links 缺省为 []：接线验收按“纯导线网表”比较，器件内部触点/断路器不作为借路边，
 * 这样可发现“绕过 QF2 / 旁路 FR 95-96 / 从断路器负载侧借电”等静态并查集查不出的错误。
 * 动态仿真仍使用 getPassiveLinks() 的全部内部边。
 */
export function buildStaticNetlist(wires, links = []) {
  const graph = buildGraph(normalizeWires(wires), links || []);
  const groups = graph.dsu.groups();
  const groupOf = new Map();
  let idx = 0;
  for (const [root, members] of groups) {
    for (const m of members) groupOf.set(m, root);
  }
  return { graph, groups, groupOf };
}

/** 比较两个分区在指定端子集合上的等价性，返回缺失/多余合并对（每对只出现一次） */
export function comparePartitions(userWires, refWires, links = []) {
  const used = links || [];
  const ref = buildStaticNetlist(refWires, used);
  const usr = buildStaticNetlist(userWires, used);
  // 只比较在参考接线或用户接线中出现过的端子，避免未使用端子产生噪声
  const set = new Set();
  const collect = (ws) => { for (const w of normalizeWires(ws)) { set.add(w.from); set.add(w.to); } };
  collect(refWires); collect(userWires);
  const list = [...set];
  const missing = [], extra = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const rSame = ref.groupOf.get(a) === ref.groupOf.get(b);
      const uSame = usr.groupOf.get(a) === usr.groupOf.get(b);
      if (rSame && !uSame) missing.push([a, b]);
      if (!rSame && uSame) extra.push([a, b]);
    }
  }
  return { missing, extra, ref, usr };
}

