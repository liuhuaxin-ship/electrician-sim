// sim-engine.js — 基于图连通性 / 并查集的电工电路仿真引擎（纯函数核心，无 DOM 依赖）
// 多科目：所有函数都接受「布局上下文 ctx」（端子表、电源映射）；缺省为 K31-04（components.js 默认导出）。
import { TERMINALS, TERMINAL_LIST } from './components.js';

export const MAX_ITER = 12;
export const SOURCE_TERMINALS = ['PWR:L1', 'PWR:L2', 'PWR:L3', 'PWR:N', 'PWR:PE'];
export const PHASE_TERMINALS = { 'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3' };
export const LIVE_SOURCES = ['L1', 'L2', 'L3', 'N'];
export const BREAKER_IDS = ['QF1', 'QF2', 'QF3', 'QF4', 'QF5'];

/** 默认上下文：K31-04（与 components.js 默认导出一致） */
export const DEFAULT_CTX = Object.freeze({
  id: 'k31-04', kind: 'motor',
  terminals: TERMINALS, terminalList: TERMINAL_LIST,
  sourceKinds: Object.freeze({ 'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3', 'PWR:PE': 'PE' }),
});

/** 把 layout / { layout } / 空值 统一解析为上下文 */
export function resolveCtx(input) {
  if (!input) return DEFAULT_CTX;
  if (input.terminals && input.terminalList && input.sourceKinds) return input;
  if (input.layout && input.layout.terminals) return input.layout;
  return DEFAULT_CTX;
}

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
    QF1: { closed: !!closed }, QF2: { closed: !!closed }, QF3: { closed: !!closed },
    QF4: { closed: !!closed }, QF5: { closed: !!closed },
    KM1: { energized: false },
    KM2: { energized: false },
    FR: { tripped: false, setting: 2.5 },
    SB1: { pressed: false }, SB2: { pressed: false }, SB3: { pressed: false },
    S1: { pos: 1 }, S2: { pos: 1 }, S3: { closed: true },
  };
}

export function normalizeDevices(devices = {}) {
  const d = createDefaultDevices(false);
  for (const qf of BREAKER_IDS) d[qf].closed = !!(devices[qf] && devices[qf].closed);
  d.KM1.energized = !!(devices.KM1 && devices.KM1.energized);
  d.KM2.energized = !!(devices.KM2 && devices.KM2.energized);
  d.FR.tripped = !!(devices.FR && devices.FR.tripped);
  d.FR.setting = devices.FR && Number.isFinite(Number(devices.FR.setting)) ? Number(devices.FR.setting) : 2.5;
  // opening：复合按钮松开瞬间的“先断常开、后合常闭”过渡态（常闭尚未闭合）
  for (const sb of ['SB1', 'SB2', 'SB3']) { d[sb].pressed = !!(devices[sb] && devices[sb].pressed); d[sb].opening = !!(devices[sb] && devices[sb].opening); }
  for (const sw of ['S1', 'S2']) d[sw].pos = Number(devices[sw] && devices[sw].pos) === 2 ? 2 : 1;
  // S3 未显式给出时默认闭合（与 createDefaultDevices 一致）
  d.S3.closed = devices.S3 && typeof devices.S3.closed === 'boolean' ? devices.S3.closed : true;
  return d;
}

export function snapshotDevices(devices) {
  const d = normalizeDevices(devices);
  const out = {};
  for (const qf of BREAKER_IDS) out[qf] = { closed: d[qf].closed };
  out.KM1 = { energized: d.KM1.energized }; out.KM2 = { energized: d.KM2.energized };
  out.FR = { tripped: d.FR.tripped, setting: d.FR.setting };
  for (const sb of ['SB1', 'SB2', 'SB3']) out[sb] = { pressed: d[sb].pressed, opening: d[sb].opening };
  out.S1 = { pos: d.S1.pos }; out.S2 = { pos: d.S2.pos }; out.S3 = { closed: d.S3.closed };
  return out;
}

/**
 * 动态内部连接。返回 [{ a, b, kind:'passive', label }]。
 * km 参数允许引擎在迭代中传入“下一拍”的接触器状态，而不改动 devices。
 * ctx 决定端子表（缺省 K31-04）。
 */
export function getPassiveLinks(devices, kmOverride = null, ctxInput = null) {
  const ctx = resolveCtx(ctxInput);
  const T = ctx.terminals;
  const d = normalizeDevices(devices);
  const km = kmOverride || { KM1: d.KM1.energized, KM2: d.KM2.energized };
  const links = [];
  const has = (id) => !!T[id];
  const add = (a, b, label) => { if (has(a) && has(b)) links.push({ a, b, kind: 'passive', label }); };

  // 断路器 / 漏电保护器：3P（L1..L3 / T1..T3）、2P（L/N / T1/T2）、1P（L / T1）
  for (const qf of BREAKER_IDS) {
    if (!d[qf].closed) continue;
    if (has(qf + ':L1')) {
      for (let i = 1; i <= 3; i++) add(qf + ':L' + i, qf + ':T' + i, qf + ' 第' + i + '极合闸');
    } else if (has(qf + ':L') && has(qf + ':T1')) {
      add(qf + ':L', qf + ':T1', qf + ' L极合闸');
      add(qf + ':N', qf + ':T2', qf + ' N极合闸');
    }
  }

  // 熔断器：熔体完好时进线端与出线端直通（FU1 三相 1-2/3-4/5-6，FU2 两相 1-2/3-4）
  for (const [id, pairs] of [['FU1', [['1', '2'], ['3', '4'], ['5', '6']]], ['FU2', [['1', '2'], ['3', '4']]]]) {
    for (const [a, b] of pairs) add(id + ':' + a, id + ':' + b, id + ' 熔断器 ' + a + '-' + b + ' 导通');
  }

  // 电流互感器一次侧：P1-P2 为穿芯导体，与主回路串联直通
  for (let i = 1; i <= 3; i++) add('TA' + i + ':P1', 'TA' + i + ':P2', 'TA' + i + ' 一次侧 P1-P2 导通');

  // 热继电器：主回路三极始终导通（热元件），控制触点随脱扣状态切换
  for (let i = 1; i <= 3; i++) add('FR:L' + i, 'FR:T' + i, 'FR 主回路 L' + i + '-T' + i);
  if (!d.FR.tripped) add('FR:95', 'FR:96', 'FR 95-96 常闭闭合');
  else add('FR:97', 'FR:98', 'FR 97-98 脱扣后闭合');

  // 按钮触点：由端口存在性决定常开/常闭（同一按钮可同时带 1-2 常闭与 3-4 常开）
  const sbLabels = { SB1: 'SB1', SB2: 'SB2', SB3: 'SB3' };
  for (const sb of ['SB1', 'SB2', 'SB3']) {
    // opening：复合按钮松开过渡态 → 常开已断开、常闭尚未闭合（保证点动按钮松开即释放）
    const ncOpen = d[sb].pressed || d[sb].opening;
    const noClosed = d[sb].pressed && !d[sb].opening;
    if (has(sb + ':1') && has(sb + ':2') && !ncOpen) add(sb + ':1', sb + ':2', sbLabels[sb] + ' 常闭 1-2 闭合');
    if (has(sb + ':3') && has(sb + ':4') && noClosed) add(sb + ':3', sb + ':4', sbLabels[sb] + ' 常开 3-4 按下闭合');
  }

  // 接触器：吸合→主触点与 NO 闭合、NC 断开；释放→仅 NC 闭合。
  for (const id of ['KM1', 'KM2']) {
    if (!has(id + ':A1')) continue;
    const on = !!km[id];
    if (on) {
      if (has(id + ':L1')) for (let i = 1; i <= 3; i++) add(id + ':L' + i, id + ':T' + i, id + ' 主触点闭合');
      add(id + ':13', id + ':14', id + ' 13NO-14NO 吸合闭合');
    } else {
      add(id + ':21', id + ':22', id + ' 21NC-22NC 常闭闭合');
    }
  }

  // 单相电能表：1-2（L 进/出）、3-4（N 进/出）为内部直通导体
  add('KWH:1', 'KWH:2', 'KWH 电流线圈 1-2 导通');
  add('KWH:3', 'KWH:4', 'KWH 电压线圈 3-4 导通');

  // 镇流器：电感线圈 L-T1 与 N-T2 内部直通（L-N 之间仍是负载，不直通），
  // 灯管 T1/T2 经两根锡焊线接到镇流器 T1/T2 后才能取得 L/N 电位差而点亮
  add('BALLAST:L', 'BALLAST:T1', '镇流器线圈 L-T1 导通');
  add('BALLAST:N', 'BALLAST:T2', '镇流器 N-T2 导通');

  // 单控开关 S3：闭合 1-2 导通
  if (d.S3.closed) add('S3:1', 'S3:2', 'S3 单控开关闭合');
  // 双控开关 S1/S2：pos=1 → COM-L1，pos=2 → COM-L2
  for (const sw of ['S1', 'S2']) {
    const target = d[sw].pos === 2 ? 'L2' : 'L1';
    add(sw + ':COM', sw + ':' + target, sw + ' 双控开关 COM-' + target);
  }
  return links;
}

/** 静态验收/未吸合态内部连接：断路器强制闭合、FR 复位、按钮松开、KM 均未吸合 */
export function getStaticLinks(ctxInput = null) {
  return getPassiveLinks(createDefaultDevices(true), { KM1: false, KM2: false }, ctxInput);
}

/* ------------------------------------------------------------------ */
/* 图构建                                                              */
/* ------------------------------------------------------------------ */
function normalizeWires(wires, ctx = DEFAULT_CTX) {
  const T = ctx.terminals;
  return (wires || []).filter(w => w && T[w.from] && T[w.to] && w.from !== w.to);
}

function buildGraph(wires, links, ctx = DEFAULT_CTX) {
  const dsu = new DSU(ctx.terminalList.map(t => t.id));
  for (const w of normalizeWires(wires, ctx)) dsu.union(w.from, w.to);
  for (const l of links) dsu.union(l.a, l.b);
  // 源映射：root -> Set(source kinds)
  const rootSources = new Map();
  const rootSourceTerms = new Map();
  for (const [sid, kind] of Object.entries(ctx.sourceKinds || {})) {
    if (!ctx.terminals[sid]) continue;
    const r = dsu.find(sid);
    if (!rootSources.has(r)) { rootSources.set(r, new Set()); rootSourceTerms.set(r, []); }
    rootSources.get(r).add(kind);
    rootSourceTerms.get(r).push(sid);
  }
  return { dsu, rootSources, rootSourceTerms, ctx };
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
function hasShortWith(wires, devices, km, ctx) {
  const graph = buildGraph(normalizeWires(wires, ctx), getPassiveLinks(devices, km, ctx), ctx);
  for (const srcs of graph.rootSources.values()) if (isShortGroup(srcs)) return true;
  return false;
}

function detectShorts(wires, links, graph, info = {}) {
  const lctx = info.layoutCtx || DEFAULT_CTX;
  const groups = graph.dsu.groups();
  const validWires = normalizeWires(wires, lctx);
  const wireById = new Map(validWires.map(w => [w.id, w]));
  const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const refPairs = new Set((info.referenceWires || []).map(w => pairKey(w.from, w.to)));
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

    // 跳闸目标：按 QF5→QF4→QF3→QF2→QF1 顺序，选第一只“单独断开即可清障”的闭合断路器；否则 QF1。
    let trip = 'QF1';
    if (info.devices) {
      for (const qf of ['QF5', 'QF4', 'QF3', 'QF2', 'QF1']) {
        if (!info.devices[qf] || !info.devices[qf].closed) continue;
        const dTry = normalizeDevices(info.devices); dTry[qf].closed = false;
        if (!hasShortWith(validWires, dTry, info.km, lctx)) { trip = qf; break; }
      }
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
 * @param {object} options { maxIter, layout, referenceWires }
 */
export function simulate(devicesInput, wires, options = {}) {
  const ctx = resolveCtx(options.layout || options.ctx);
  const T = ctx.terminals;
  const maxIter = options.maxIter ?? MAX_ITER;
  const devices = normalizeDevices(devicesInput);
  const validWires = normalizeWires(wires, ctx);
  let km = { KM1: devices.KM1.energized, KM2: devices.KM2.energized };
  const seen = new Set([stateKey(km)]);
  let iterations = 0, stable = false, oscillation = false;
  let finalGraph = null, finalLinks = null, finalCoils = null;
  let shortInfo = null, allShorts = [];

  for (let step = 1; step <= maxIter; step++) {
    iterations = step;
    const links = getPassiveLinks(devices, km, ctx);
    const graph = buildGraph(validWires, links, ctx);
    const shorts = detectShorts(validWires, links, graph, { devices, km, referenceWires: options.referenceWires || null, layoutCtx: ctx });
    if (shorts.length) {
      shortInfo = shorts[0];
      allShorts = shorts;
      finalGraph = graph; finalLinks = links;
      break;
    }
    const coils = evaluateCoils(graph, ctx);
    const next = { KM1: coils.KM1.active, KM2: coils.KM2.active };
    const same = next.KM1 === km.KM1 && next.KM2 === km.KM2;
    finalGraph = graph; finalLinks = links; finalCoils = coils;
    if (same) { stable = true; break; }
    const key = stateKey(next);
    if (seen.has(key)) {
      // 出现两拍振荡：采用下一状态再分析一次并标记，不再继续循环
      km = next; oscillation = true;
      const l2 = getPassiveLinks(devices, km, ctx);
      const g2 = buildGraph(validWires, l2, ctx);
      finalGraph = g2; finalLinks = l2;
      finalCoils = evaluateCoils(g2, ctx);
      break;
    }
    seen.add(key);
    km = next;
  }

  if (shortInfo) return buildShortResult(devices, shortInfo, iterations, maxIter, allShorts, ctx);

  const graph = finalGraph;
  const coils = finalCoils || evaluateCoils(graph, ctx);
  const kmFinal = { KM1: coils.KM1.active, KM2: coils.KM2.active };
  const lamps = evaluateLamps(graph, ctx);
  const motor = evaluateMotor(graph, ctx);
  const meters = evaluateMeters(graph, motor, kmFinal, ctx);
  const loads = evaluateLoads(graph, ctx);
  const liveInfo = evaluateLiveWires(validWires, graph);
  const nodePotentials = buildNodePotentials(graph, ctx);

  const fr = {
    tripped: devices.FR.tripped,
    setting: devices.FR.setting,
    overload: motor.running && motor.current > devices.FR.setting * 1.25,
  };
  if (fr.overload) fr.suggestTrip = true;

  const messages = buildMessages({ ctx, devices, km: kmFinal, coils, lamps, meters, motor, loads, stable, oscillation, iterations, validWires, graph });

  return {
    ok: true,
    iterations,
    stable: stable && !oscillation,
    oscillation,
    shortCircuit: false,
    fault: null,
    tripped: [],
    devices: snapshotDevices({
      ...devices,
      KM1: { energized: kmFinal.KM1 }, KM2: { energized: kmFinal.KM2 },
    }),
    coils, lights: lamps, loads, meters, motor, liveWireIds: liveInfo.liveWireIds, wireSources: liveInfo.wireSources,
    nodePotentials, messages,
  };
}

function stateKey(km) { return (km.KM1 ? '1' : '0') + (km.KM2 ? '1' : '0'); }

function evaluateCoils(graph, ctx = DEFAULT_CTX) {
  const T = ctx.terminals;
  const out = {};
  for (const id of ['KM1', 'KM2']) {
    if (!T[id + ':A1'] || !T[id + ':A2']) {
      out[id] = { active: false, voltage: 0, type: null, aSources: [], bSources: [] };
      continue;
    }
    const setA = sourcesOf(graph, id + ':A1'), setB = sourcesOf(graph, id + ':A2');
    const v = voltageBetween(setA, setB);
    const sameRoot = graph.dsu.find(id + ':A1') === graph.dsu.find(id + ':A2');
    out[id] = {
      active: !sameRoot && v.voltage > 0,
      voltage: sameRoot ? 0 : v.voltage,
      type: sameRoot ? null : v.type,
      aSources: [...setA], bSources: [...setB],
    };
  }
  return out;
}

function pairLoad(graph, ta, tb) {
  const setA = sourcesOf(graph, ta), setB = sourcesOf(graph, tb);
  const v = voltageBetween(setA, setB);
  const sameRoot = graph.dsu.find(ta) === graph.dsu.find(tb);
  return { on: !sameRoot && v.voltage > 0, voltage: sameRoot ? 0 : v.voltage, type: sameRoot ? null : v.type };
}

function evaluateLamps(graph, ctx = DEFAULT_CTX) {
  const T = ctx.terminals;
  const out = {};
  for (const id of ['HL1', 'HL2']) {
    if (!T[id + ':X1'] || !T[id + ':X2']) {
      out[id] = { lit: false, voltage: 0, type: null };
      continue;
    }
    const r = pairLoad(graph, id + ':X1', id + ':X2');
    out[id] = { lit: r.on, voltage: r.voltage, type: r.type };
  }
  return out;
}

/**
 * 通用负载评估（单相照明与配电科目）：
 * - LAMP：灯泡 L-N 两端有电压且不同根 → 点亮
 * - BALLAST：镇流器 L-N 两端有电压且不同根 → 得电
 * - TUBE：日光灯管 T1-T2 两端有电压且不同根（经镇流器与两路锡焊线构成回路）→ 点亮
 * - XS：三孔插座 L-N 有电压且不同根 → 得电；peOk 表示 PE 端已接地
 * - SPD：电涌保护器 L-N 有电压且不同根 → 接入监视
 * - branches：各分支断路器（QF2..QF5）负载侧得电情况
 */
function evaluateLoads(graph, ctx = DEFAULT_CTX) {
  const T = ctx.terminals;
  const out = { lamp: { lit: false, voltage: 0, type: null }, tube: { lit: false, voltage: 0, type: null }, ballast: { live: false, voltage: 0, type: null }, socket: { live: false, voltage: 0, type: null, peOk: false }, spd: { live: false, voltage: 0, type: null }, branches: {} };
  if (T['LAMP:L'] && T['LAMP:N']) { const r = pairLoad(graph, 'LAMP:L', 'LAMP:N'); out.lamp = { lit: r.on, voltage: r.voltage, type: r.type }; }
  if (T['BALLAST:L'] && T['BALLAST:N']) { const r = pairLoad(graph, 'BALLAST:L', 'BALLAST:N'); out.ballast = { live: r.on, voltage: r.voltage, type: r.type }; }
  if (T['TUBE:T1'] && T['TUBE:T2']) { const r = pairLoad(graph, 'TUBE:T1', 'TUBE:T2'); out.tube = { lit: r.on, voltage: r.voltage, type: r.type }; }
  if (T['XS:L'] && T['XS:N']) {
    const r = pairLoad(graph, 'XS:L', 'XS:N');
    out.socket = { live: r.on, voltage: r.voltage, type: r.type, peOk: T['XS:PE'] ? sourcesOf(graph, 'XS:PE').has('PE') : false };
  }
  if (T['SPD:L'] && T['SPD:N']) { const r = pairLoad(graph, 'SPD:L', 'SPD:N'); out.spd = { live: r.on, voltage: r.voltage, type: r.type }; }
  // 分支断路器负载侧
  const defs = [
    ['QF2', ['T1', 'T2'], ['L', 'N']],
    ['QF3', ['T1', 'T2'], ['L', 'N']],
    ['QF4', ['T1'], ['L']],
    ['QF5', ['T1'], ['L']],
  ];
  for (const [id, outs, kinds] of defs) {
    if (!T[id + ':' + outs[0]]) continue;
    const got = {};
    outs.forEach((p, i) => {
      const s = sourcesOf(graph, id + ':' + p);
      got[kinds[i]] = kinds[i] === 'N' ? s.has('N') : ['L1', 'L2', 'L3'].some(x => s.has(x));
    });
    const live = outs.every((p, i) => got[kinds[i]]);
    out.branches[id] = { live, ...got };
  }
  return out;
}

/**
 * 电流表读数：TAk 一次侧所在相有电流（KM1 吸合且电机运行），
 * 且二次侧 S1/S2 经电流表 Ak 的 1、2 端构成闭合回路时才有读数；开路或停机为 0。
 * 电流表线圈是负载，不作为无源导通边参与短路检测。
 */
function evaluateMeters(graph, motor, km, ctx = DEFAULT_CTX) {
  const T = ctx.terminals;
  const out = { A1: 0, A2: 0, A3: 0 };
  const reading = motor && motor.running ? Math.round((motor.current || 0) * 100) / 100 : 0;
  if (!reading || !km.KM1) return out;
  for (let i = 1; i <= 3; i++) {
    const ta = 'TA' + i, meter = 'A' + i, phase = 'L' + i;
    if (!T[ta + ':P1'] || !T[ta + ':S1'] || !T[meter + ':1'] || !T[meter + ':2']) continue;
    const primaryLive = sourcesOf(graph, ta + ':P1').has(phase) && sourcesOf(graph, ta + ':P2').has(phase);
    const rS1 = graph.dsu.find(ta + ':S1'), rS2 = graph.dsu.find(ta + ':S2');
    const r1 = graph.dsu.find(meter + ':1'), r2 = graph.dsu.find(meter + ':2');
    const closed = rS1 !== rS2 && ((rS1 === r1 && rS2 === r2) || (rS1 === r2 && rS2 === r1));
    if (primaryLive && closed) out[meter] = reading;
  }
  return out;
}

function stoppedMotor() {
  return {
    running: false, direction: 'stopped', phaseLoss: false, missingPhases: [],
    phases: { U: null, V: null, W: null },
    lineVoltages: { U: 0, V: 0, W: 0 }, windingVoltages: { U: 0, V: 0, W: 0 },
    rpm: 0, current: 0, neutralNote: '星形中性点为虚拟节点，不接地；PE 不参与旋转判据',
  };
}

function evaluateMotor(graph, ctx = DEFAULT_CTX) {
  const T = ctx.terminals;
  if (!T['M:U'] || !T['M:V'] || !T['M:W']) return stoppedMotor();
  const terminals = ['U', 'V', 'W'];
  const phaseVals = { L1: 1, L2: 2, L3: 3 };
  const assigned = {}; // U -> 'L1' | null
  const missingPhases = [];
  const roots = {};
  for (const t of terminals) {
    roots[t] = graph.dsu.find('M:' + t);
    const set = sourcesOf(graph, 'M:' + t);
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

function buildNodePotentials(graph, ctx = DEFAULT_CTX) {
  const out = {};
  for (const t of ctx.terminalList) {
    const set = graph.rootSources.get(graph.dsu.find(t.id));
    const sources = set ? [...set] : [];
    const phase = ['L1', 'L2', 'L3', 'N', 'PE'].find(p => sources.includes(p)) || null;
    out[t.id] = { sources, phase, live: sources.some(s => LIVE_SOURCES.includes(s)) };
  }
  return out;
}

function buildShortResult(devices, info, iterations, maxIter, allShorts = [], ctx = DEFAULT_CTX) {
  const T = ctx.terminals;
  const tripped = [...new Set([info, ...allShorts].map(s => s.trip))];
  const sourceNames = info.sources.map(s => ({ L1: 'L1 相线', L2: 'L2 相线', L3: 'L3 相线', N: 'N 中性线', PE: 'PE 保护线' })[s] || s);
  const label = info.kinds.join(' + ');
  let where;
  if (info.wirePairs && info.wirePairs.length) {
    const shown = info.wirePairs.slice(0, 3).map(w => w.from + ' → ' + w.to).join('、');
    where = '导线 ' + shown + (info.wirePairs.length > 3 ? ' 等 ' + info.wirePairs.length + ' 根' : '');
  } else {
    where = info.links[0]?.label || '内部连接';
  }
  const message = '短路跳闸【' + label + '】：' + sourceNames.join(' 与 ') + ' 经 ' + where + ' 直接连通，回路中没有负载。' + info.trip + ' 已跳闸并弹回 OFF；请删除或改正短接导线后重新合闸。';
  const d = normalizeDevices(devices);
  for (const qf of tripped) if (d[qf]) d[qf].closed = false;
  d.KM1.energized = false; d.KM2.energized = false;
  return {
    ok: false, iterations, stable: false, oscillation: false,
    shortCircuit: true,
    fault: {
      kinds: info.kinds, sources: info.sources, sourceTerms: info.sourceTerms,
      wireIds: info.wireIds, allWireIds: info.allWireIds || info.wireIds, wirePairs: info.wirePairs || [], links: info.links, terminals: info.terminals,
      comps: [...new Set(info.terminals.map(t => (T[t] ? T[t].comp : null)).filter(Boolean))],
      trip: info.trip,
      label,
      message,
    },
    tripped,
    devices: snapshotDevices(d),
    coils: { KM1: { active: false, voltage: 0, type: null }, KM2: { active: false, voltage: 0, type: null } },
    lights: { HL1: { lit: false, voltage: 0 }, HL2: { lit: false, voltage: 0 } },
    loads: { lamp: { lit: false, voltage: 0, type: null }, tube: { lit: false, voltage: 0, type: null }, ballast: { live: false, voltage: 0, type: null }, socket: { live: false, voltage: 0, type: null, peOk: false }, spd: { live: false, voltage: 0, type: null }, branches: {} },
    meters: { A1: 0, A2: 0, A3: 0 },
    motor: stoppedMotor(),
    liveWireIds: [], wireSources: {}, nodePotentials: {},
    messages: [message],
  };
}

function buildMessages({ ctx, devices, km, coils, lamps, meters, motor, loads, validWires }) {
  if (ctx.id === 'k31-04') return buildMessagesK3104({ devices, km, coils, lamps, meters, motor, validWires });
  return buildMessagesGeneric({ ctx, devices, km, coils, lamps, meters, motor, loads, validWires });
}

/* —— K31-04 原有文案：保持不变（自检逐条断言） —— */
function buildMessagesK3104({ devices, km, coils, lamps, meters, motor, validWires }) {
  const T = TERMINALS;
  const msgs = [];
  const has = (id) => !!T[id];
  const hasQf2 = has('QF2:L');

  if (hasQf2) {
    if (!devices.QF1.closed && !devices.QF2.closed) msgs.push('QF1、QF2 均处于 OFF：主回路与控制回路未送电。');
    else if (!devices.QF2.closed) msgs.push('QF2 处于 OFF：控制回路未送电，线圈与指示灯不会动作。');
    else if (!devices.QF1.closed) msgs.push('QF1 处于 OFF：主回路未送电，电动机不会旋转。');
    else msgs.push('QF1、QF2 已合闸：主回路与控制回路电源就绪。');
  } else if (!devices.QF1.closed) {
    msgs.push('QF1 处于 OFF：主回路与控制回路均未送电，KM1、电流表 A1–A3 与电动机 M 不会动作。');
  } else {
    msgs.push('QF1 已合闸：主回路与控制回路电源就绪（控制回路经 FU2 取 L1、L2 两相 380V）。');
  }

  if (devices.FR.tripped) msgs.push('FR 热继电器已脱扣：95-96 常闭断开，控制回路被切断；97-98 常开闭合。请排查后按 RESET 复位。');

  const wireCount = validWires.length;
  if (wireCount === 0) msgs.push('画布上还没有导线：请点击两个端子开始接线，或打开“参考接线”观摩。');

  if (has('KM1:A1') && has('KM1:A2')) {
    const c = coils.KM1, on = km.KM1;
    if (on) {
      msgs.push('KM1 线圈 A1-A2 形成 ' + c.voltage + 'V（' + c.type + '）有效回路 → 吸合：主触点闭合，13NO-14NO 闭合自锁，21NC-22NC 断开。');
    } else if (c.aSources.length || c.bSources.length) {
      msgs.push('KM1 线圈尚未得电：A1 侧 [' + (c.aSources.join(',') || '无电源') + ']，A2 侧 [' + (c.bSources.join(',') || '无电源') + ']；需按下启动按钮 SB1（或经 13NO-14NO 自锁）使 A1 得 L1、A2 经 FU2:4 得 L2，形成 380V 回路。');
    } else {
      msgs.push('KM1 线圈 A1/A2 尚未接入控制回路（或 FU2 控制电源未接通），KM1 未吸合，21NC-22NC 保持闭合。');
    }
  }
  if (has('KM2:A1')) {
    const c = coils.KM2, on = km.KM2;
    if (on) msgs.push('KM2 线圈 A1-A2 形成 ' + c.voltage + 'V（' + c.type + '）有效回路 → 吸合：主触点与 13NO-14NO 闭合，21NC-22NC 断开。');
  }
  if (lamps.HL1.lit) msgs.push('HL1 指示灯点亮（' + lamps.HL1.voltage + 'V，' + lamps.HL1.type + '）。');
  if (lamps.HL2.lit) msgs.push('HL2 指示灯点亮（' + lamps.HL2.voltage + 'V，' + lamps.HL2.type + '）。');

  const meterIds = ['A1', 'A2', 'A3'].filter(id => has(id + ':1'));
  if (meterIds.length && motor.running) {
    const vals = meterIds.map(id => meters[id] || 0);
    const shown = meterIds.map((id, i) => id + ' ' + vals[i].toFixed(2) + ' A').join('、');
    if (vals.every(v => v > 0)) {
      msgs.push('电流互感器 TA1–TA3 二次侧经电流表闭合：读数 ' + shown + '（一次侧约 ' + vals[0].toFixed(2) + ' A）。');
    } else {
      msgs.push('电动机已运行，但电流表读数不全（' + shown + '）：请检查对应 TA 的 S1/S2 与电流表 1/2 端是否接成闭合回路；TA 二次侧不得开路。');
    }
  }

  if (motor.running) {
    msgs.push('电动机 M 三端 U/V/W 分别得到 ' + motor.phases.U + '/' + motor.phases.V + '/' + motor.phases.W + ' → 三相齐全，' + (motor.direction === 'forward' ? '正转（顺时针）' : '反转（逆时针）') + '，约 ' + Math.abs(motor.rpm) + ' r/min。');
  } else if (motor.phaseLoss) {
    msgs.push('电动机 M 缺相：' + motor.missingPhases.join('、') + ' 端未取得相线电位，立即停转！请检查 KM1 主触点、FU1、TA 一次侧、FR 与 M 的接线。');
  } else if (km.KM1 || km.KM2) {
    msgs.push('接触器已吸合，但电动机 U/V/W 未取得完整三相电源，电动机不转。');
  }
  return msgs;
}

/* —— 通用文案：按电路类型（motor / lighting / distribution）生成 —— */
const BRANCH_NAMES = { QF2: '插座（漏电保护）支路', QF3: '照明 1 支路', QF4: '照明 2 支路', QF5: '备用支路' };
function buildMessagesGeneric({ ctx, devices, km, coils, lamps, meters, motor, loads, validWires }) {
  const T = ctx.terminals;
  const msgs = [];
  const has = (id) => !!T[id];
  const qfs = BREAKER_IDS.filter(id => has(id + ':L1') || has(id + ':L'));
  const closed = qfs.filter(id => devices[id].closed);
  const open = qfs.filter(id => !devices[id].closed);

  if (validWires.length === 0) msgs.push('画布上还没有导线：请点击两个端子开始接线，或打开“参考接线”观摩。');
  if (!closed.length) msgs.push((qfs.join('、') || '断路器') + ' 均处于 OFF：电路未送电。');
  else if (ctx.kind === 'distribution') msgs.push('已合闸：' + closed.join('、') + (open.length ? '；分闸：' + open.join('、') : '') + '。进线经 QF1 送到 L 出线母线，零排 N 与地排 PE 已接入。');
  else if (ctx.kind === 'lighting') msgs.push('已合闸：' + closed.join('、') + (open.length ? '；分闸：' + open.join('、') : '') + '。');

  if (devices.FR.tripped) msgs.push('FR 热继电器已脱扣：95-96 常闭断开，控制回路被切断；97-98 常开闭合。请排查后按 RESET 复位。');

  for (const id of ['KM1', 'KM2']) {
    if (!has(id + ':A1')) continue;
    const c = coils[id], on = km[id];
    if (on) msgs.push(id + ' 线圈 A1-A2 形成 ' + c.voltage + 'V（' + c.type + '）有效回路 → 吸合：主触点与 13NO-14NO 闭合，21NC-22NC 断开。');
    else if (c.aSources.length || c.bSources.length) msgs.push(id + ' 线圈尚未得电：A1 侧 [' + (c.aSources.join(',') || '无电源') + ']，A2 侧 [' + (c.bSources.join(',') || '无电源') + ']；需由启动按钮或自锁支路使 A1、A2 分别取得控制电源两相。');
    else msgs.push(id + ' 线圈 A1/A2 尚未接入控制回路（或控制电源未接通），' + id + ' 未吸合。');
  }
  if (km.KM1 && km.KM2) msgs.push('KM1 与 KM2 同时吸合：主回路相间短路，应立即跳闸！');

  if (lamps.HL1.lit) msgs.push('HL1 指示灯点亮（' + lamps.HL1.voltage + 'V，' + lamps.HL1.type + '）。');
  if (lamps.HL2.lit) msgs.push('HL2 指示灯点亮（' + lamps.HL2.voltage + 'V，' + lamps.HL2.type + '）。');

  const meterIds = ['A1', 'A2', 'A3'].filter(id => has(id + ':1'));
  if (meterIds.length && motor.running) {
    const vals = meterIds.map(id => meters[id] || 0);
    const shown = meterIds.map((id, i) => id + ' ' + vals[i].toFixed(2) + ' A').join('、');
    if (vals.every(v => v > 0)) msgs.push('电流互感器 TA1–TA3 二次侧经电流表闭合：读数 ' + shown + '（一次侧约 ' + vals[0].toFixed(2) + ' A）。');
    else msgs.push('电动机已运行，但电流表读数不全（' + shown + '）：请检查对应 TA 的 S1/S2 与电流表 1/2 端是否接成闭合回路；TA 二次侧不得开路。');
  }

  if (has('M:U')) {
    if (motor.running) {
      msgs.push('电动机 M 三端 U/V/W 分别得到 ' + motor.phases.U + '/' + motor.phases.V + '/' + motor.phases.W + ' → 三相齐全，' + (motor.direction === 'forward' ? '正转（顺时针）' : '反转（逆时针）') + '，约 ' + Math.abs(motor.rpm) + ' r/min' + (ctx.kind === 'motor' && devices.FR.tripped ? '。' : '。'));
    } else if (motor.phaseLoss) {
      msgs.push('电动机 M 缺相：' + motor.missingPhases.join('、') + ' 端未取得相线电位，立即停转！请检查接触器主触点、熔断器、热继电器与 M 的接线。');
    } else if (km.KM1 || km.KM2) {
      msgs.push('接触器已吸合，但电动机 U/V/W 未取得完整三相电源，电动机不转。');
    }
  }

  if (loads) {
    if (has('LAMP:L')) msgs.push(loads.lamp.lit ? '灯泡 EL 点亮（' + loads.lamp.voltage + 'V，' + loads.lamp.type + '）。' : '灯泡 EL 未点亮：需 QF3 合闸、S1 与 S2 位于同一位置（COM-L1 或 COM-L2），且灯泡 L、N 两端分别接到 S2:COM 与 N 节点。');
    if (has('BALLAST:L')) {
      if (loads.ballast.live && loads.tube.lit) msgs.push('镇流器与日光灯管得电点亮（' + loads.ballast.voltage + 'V，' + loads.ballast.type + '）。');
      else if (loads.ballast.live) msgs.push('镇流器已得电，但日光灯管未点亮：请检查镇流器 T1/T2 与灯管 T1/T2 之间的两根锡焊连线（绞接搪锡）。');
      else if (has('S3:1') && !devices.S3.closed) msgs.push('S3 单控开关处于断开位置：镇流器与日光灯管支路未送电。');
      else msgs.push('镇流器未得电：请检查 S3、镇流器 L/N 与 QF3 出线的接线。');
    }
    if (has('XS:L')) {
      if (loads.socket.live) msgs.push('三孔插座 XS 已得电（' + loads.socket.voltage + 'V，' + loads.socket.type + '）' + (loads.socket.peOk ? '，PE 保护线已接地。' : '；但 PE 端未接地，请把 XS:PE 接到 PWR:PE！'));
      else msgs.push('三孔插座 XS 未得电：请检查 QF2 是否合闸，以及 L、N 分别接到 QF2 的 L/N 极出线端。');
    }
    if (has('SPD:L')) msgs.push(loads.spd.live ? '电涌保护器 SPD 已接入 ' + loads.spd.voltage + 'V（' + loads.spd.type + '）电源，处于正常监视状态。' : '电涌保护器 SPD 未得电或接线不完整：上端 L、N 应取自 QF1 出线，PE 端接至地排。');
    if (ctx.kind === 'distribution') {
      for (const id of ['QF2', 'QF3', 'QF4', 'QF5']) {
        if (!has(id + ':L') || id === 'QF2') continue;
        const b = loads.branches[id];
        if (!b) continue;
        if (id === 'QF5') continue; // QF5 为备用 1P 支路，不单独播报
        if (b.live) msgs.push((BRANCH_NAMES[id] || id) + '（' + id + ' 负载侧）已得电。');
        else if (devices[id].closed) msgs.push((BRANCH_NAMES[id] || id) + '（' + id + '）已合闸但负载侧未完全得电：请检查 L 与 N 接线。');
      }
    }
  }
  return msgs;
}

/* ------------------------------------------------------------------ */
/* 静态验收拓扑辅助：不依赖动态状态，所有接触器均按未吸合处理            */
/* ------------------------------------------------------------------ */
/**
 * 用指定导线和内部边构建分区。返回 { dsu, groups, groupOf: Map(terminal -> groupKey) }
 * links 缺省为 []：接线验收按“纯导线网表”比较，器件内部触点/断路器不作为借路边，
 * 这样可发现“绕过断路器 / 旁路 FR 95-96 / 从断路器负载侧借电”等静态并查集查不出的错误。
 */
export function buildStaticNetlist(wires, links = [], ctxInput = null) {
  const ctx = resolveCtx(ctxInput);
  const graph = buildGraph(normalizeWires(wires, ctx), links || [], ctx);
  const groups = graph.dsu.groups();
  const groupOf = new Map();
  for (const [root, members] of groups) {
    for (const m of members) groupOf.set(m, root);
  }
  return { graph, groups, groupOf };
}

/** 比较两个分区在指定端子集合上的等价性，返回缺失/多余合并对（每对只出现一次） */
export function comparePartitions(userWires, refWires, links = [], ctxInput = null) {
  const ctx = resolveCtx(ctxInput);
  const used = links || [];
  const ref = buildStaticNetlist(refWires, used, ctx);
  const usr = buildStaticNetlist(userWires, used, ctx);
  // 只比较在参考接线或用户接线中出现过的端子，避免未使用端子产生噪声
  const set = new Set();
  const collect = (ws) => { for (const w of normalizeWires(ws, ctx)) { set.add(w.from); set.add(w.to); } };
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
