// sim-engine.js — 基于图连通性 / 并查集的电工电路仿真引擎（纯函数核心，无 DOM 依赖）
// 多科目：所有函数都显式接受「布局上下文 ctx」（端子表、电源映射）；未传或传错一律抛错，不再静默回退默认科目。
export const MAX_ITER = 12;
export const SOURCE_TERMINALS = ['PWR:L1', 'PWR:L2', 'PWR:L3', 'PWR:N', 'PWR:PE'];
export const PHASE_TERMINALS = { 'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3' };
export const LIVE_SOURCES = ['L1', 'L2', 'L3', 'N'];
export const BREAKER_IDS = ['QF1', 'QF2', 'QF3', 'QF4', 'QF5'];

/** 额定电压等级：接触器线圈按 380V 两相控制设计；单相灯泡/镇流器/插座/SPD 等负载额定 220V */
export const COIL_RATED_VOLTAGE = 380;
export const LOAD_RATED_VOLTAGE = 220;
/** 零-地混接故障类型常量（PE 保护线严禁与 N 工作零线短接或互换） */
export const NPE_KIND = '零-地混接';

function isCtx(v) {
  return !!(v && typeof v === 'object' && v.terminals && Array.isArray(v.terminalList) && v.sourceKinds
    && typeof v.terminals === 'object' && typeof v.sourceKinds === 'object');
}

/** 把 layout / { layout } / ctx 解析为上下文；缺失或无效时明确抛错（不回退默认科目） */
export function resolveCtx(input) {
  if (isCtx(input)) return input;
  if (input && isCtx(input.layout)) return input.layout;
  throw new Error('resolveCtx: 缺少或无效的布局上下文（需传入 layout 或包含 terminals/terminalList/sourceKinds 的 ctx），拒绝回退默认科目');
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
 * ctx 决定端子表（必传：layout 或 ctx，缺失时抛错）。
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
function normalizeWires(wires, ctxInput) {
  const ctx = resolveCtx(ctxInput);
  const T = ctx.terminals;
  return (wires || []).filter(w => w && T[w.from] && T[w.to] && w.from !== w.to);
}

function buildGraph(wires, links, ctxInput) {
  const ctx = resolveCtx(ctxInput);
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
/** 由一组源类型判定故障种类：相间 / 相-零 / 相-保护线 / 零-地混接 */
function faultKindsOf(srcs) {
  const kinds = [];
  if (!srcs || !srcs.size) return kinds;
  const phases = ['L1', 'L2', 'L3'].filter(p => srcs.has(p));
  const hasN = srcs.has('N'), hasPE = srcs.has('PE');
  if (phases.length >= 2) kinds.push('相间短路');
  if (phases.length >= 1 && hasN) kinds.push('相-零短路');
  if (phases.length >= 1 && hasPE) kinds.push('相-保护线短路');
  if (hasN && hasPE) kinds.push(NPE_KIND);
  return kinds;
}

/** 任一故障种类（含纯零-地混接）都算故障组 */
function isShortGroup(srcs) {
  return faultKindsOf(srcs).length > 0;
}

/** 是否含需要断路器跳闸的相线短路（相间 / 相-零 / 相-保护线）；纯零-地混接不跳闸，只报接线故障 */
function hasPhaseShort(srcs) {
  return faultKindsOf(srcs).some(k => k !== NPE_KIND);
}

/** 在给定器件状态下是否仍存在相线短路（用于判断断开哪一只断路器可以清除故障） */
function hasShortWith(wires, devices, km, ctx) {
  const graph = buildGraph(normalizeWires(wires, ctx), getPassiveLinks(devices, km, ctx), ctx);
  for (const srcs of graph.rootSources.values()) if (hasPhaseShort(srcs)) return true;
  return false;
}

function detectShorts(wires, links, graph, info = {}) {
  const ctx = resolveCtx(graph.ctx || info.layoutCtx);
  const groups = graph.dsu.groups();
  const validWires = normalizeWires(wires, ctx);
  const wireById = new Map(validWires.map(w => [w.id, w]));
  const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const refPairs = new Set((info.referenceWires || []).map(w => pairKey(w.from, w.to)));
  const shorts = [];
  const markedRoots = new Set();

  const buildEntry = (root, members, srcs, kinds, extra = {}) => {
    const phases = ['L1', 'L2', 'L3'].filter(p => srcs.has(p));
    const memberSet = new Set(members);
    const allWireIds = validWires.filter(w => memberSet.has(w.from)).map(w => w.id);
    // 若调用方提供 referenceWires，则优先把“非参考导线”作为故障导线报告
    const extraIds = allWireIds.filter(id => !refPairs.has(pairKey(wireById.get(id).from, wireById.get(id).to)));
    const wireIds = extraIds.length ? extraIds : allWireIds;
    const wirePairs = wireIds.map(id => { const w = wireById.get(id); return { id, from: w.from, to: w.to, color: w.color }; });
    const involvedLinks = links.filter(l => memberSet.has(l.a) && memberSet.has(l.b));
    const userTerms = wirePairs.flatMap(w => [w.from, w.to]);
    const sourceTerms = graph.rootSourceTerms.get(root) || [];
    // 跳闸目标：仅相线短路才跳闸；纯零-地混接（trip=null）只报接线故障，不切断任何断路器。
    // 按 QF5→QF4→QF3→QF2→QF1 顺序，选第一只“单独断开即可清障”的闭合断路器；否则 QF1。
    let trip = null;
    if (phases.length) {
      trip = 'QF1';
      if (info.devices) {
        for (const qf of ['QF5', 'QF4', 'QF3', 'QF2', 'QF1']) {
          if (!info.devices[qf] || !info.devices[qf].closed) continue;
          const dTry = normalizeDevices(info.devices); dTry[qf].closed = false;
          if (!hasShortWith(validWires, dTry, info.km, ctx)) { trip = qf; break; }
        }
      }
    }
    return {
      root, sources: [...srcs], sourceTerms, kinds, wireIds, allWireIds, wirePairs,
      links: involvedLinks, terminals: [...new Set([...userTerms, ...sourceTerms, ...(extra.terminals || [])])], trip,
      scope: extra.scope || 'group',
    };
  };

  // 组级：同一 root 内源类型组合即故障（相间 / 相-零 / 相-保护线 / 零-地混接）
  for (const [root, members] of groups) {
    const srcs = graph.rootSources.get(root);
    if (!isShortGroup(srcs)) continue;
    shorts.push(buildEntry(root, members, srcs, faultKindsOf(srcs)));
    markedRoots.add(root);
  }

  // 终端级：零排与地排被导线短接、或插座 N/PE 互换时，N、PE 源未必并进同一 root
  //（例如 PE 源单独接地排、零排只与地排相连而两排都没有源接入）。此时按端子性质补报「零-地混接」。
  const rootByTerm = new Map();
  for (const [root, members] of groups) for (const m of members) rootByTerm.set(m, root);
  const npeRoots = new Set();
  for (const t of ctx.terminalList) {
    const root = rootByTerm.get(t.id);
    if (root === undefined || markedRoots.has(root)) continue;
    const srcs = graph.rootSources.get(root) || new Set();
    if (t.kind === 'pe' || t.port === 'PE') {
      // PE 端子所在节点混入了 N 源 → 零-地混接
      if (srcs.has('N')) npeRoots.add(root);
    } else if (t.port === 'N') {
      // N 端子所在节点混入了 PE 源 → 零-地混接
      if (srcs.has('PE')) npeRoots.add(root);
    }
  }
  // 同一 root 内若既有 N 端子又有 PE 端子（如零排 N 与地排 PE 被一根导线短接，而两排均无源接入）
  for (const [root, members] of groups) {
    if (markedRoots.has(root) || npeRoots.has(root)) continue;
    let hasNPort = false, hasPEPort = false;
    for (const m of members) {
      const t = ctx.terminals[m];
      if (!t) continue;
      if (t.kind === 'pe' || t.port === 'PE') hasPEPort = true;
      else if (t.port === 'N') hasNPort = true;
    }
    if (hasNPort && hasPEPort) npeRoots.add(root);
  }
  for (const root of npeRoots) {
    const members = groups.get(root) || [];
    const srcs = graph.rootSources.get(root) || new Set();
    const kinds = faultKindsOf(srcs);
    if (!kinds.includes(NPE_KIND)) kinds.unshift(NPE_KIND);
    const entry = buildEntry(root, members, srcs, kinds, { scope: 'npe' });
    entry.trip = null;
    shorts.push(entry);
  }

  const rank = (s) => (s.trip === 'QF1' ? 0 : s.trip ? 1 : 2);
  shorts.sort((a, b) => rank(a) - rank(b));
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
  let race = null; // 双吸合竞态提示（互锁完好、两线圈同拍得电时先到优先由 KM1 吸合）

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
    let next = { KM1: coils.KM1.active, KM2: coils.KM2.active };
    // 双吸合竞态：静止时同时按下 SB1、SB2，两线圈同拍得电。
    // - 互锁完好：两只接触器不可能同时保持吸合（任一只吸合都会断开对方常闭），属同一时刻抢占的竞态，
    //   按“先到优先”由 KM1 吸合、KM2 被互锁阻止，并给出竞态提示；
    // - 互锁缺失/被旁路：两 KM 同时吸合时线圈仍能保持 → 不拦，交给下一拍主回路相间短路检测跳闸。
    if (next.KM1 && next.KM2 && !(km.KM1 && km.KM2) && !race) {
      const bothGraph = buildGraph(validWires, getPassiveLinks(devices, { KM1: true, KM2: true }, ctx), ctx);
      const bothCoils = evaluateCoils(bothGraph, ctx);
      const holdBoth = bothCoils.KM1.active && bothCoils.KM2.active;
      if (!holdBoth) {
        race = {
          winner: 'KM1',
          blocked: ['KM2'],
          message: '竞态提示：SB1、SB2 在同一时刻按下（两线圈同拍得电）。互锁正常时两只接触器不能同时吸合，先到优先由 KM1 吸合、KM2 被 KM1 常闭 21-22 互锁阻止；请松开按钮后按需要单独操作 SB1（正转）或 SB2（反转）。',
        };
        next = { KM1: true, KM2: false };
      }
    }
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
  const diag = evaluateDiagnostics({ graph, ctx, coils, lamps, loads });
  const warnings = diag.warnings;
  const liveInfo = evaluateLiveWires(validWires, graph);
  const nodePotentials = buildNodePotentials(graph, ctx);

  const fr = {
    tripped: devices.FR.tripped,
    setting: devices.FR.setting,
    overload: motor.running && motor.current > devices.FR.setting * 1.25,
  };
  if (fr.overload) fr.suggestTrip = true;

  const messages = buildMessages({ ctx, devices, km: kmFinal, coils, lamps, meters, motor, loads, stable, oscillation, iterations, validWires, graph, race, warnings });

  return {
    ok: true,
    iterations,
    stable: stable && !oscillation,
    oscillation,
    shortCircuit: false,
    fault: null,
    tripped: [],
    race, warnings,
    devices: snapshotDevices({
      ...devices,
      KM1: { energized: kmFinal.KM1 }, KM2: { energized: kmFinal.KM2 },
    }),
    coils, lights: lamps, loads, meters, motor, liveWireIds: liveInfo.liveWireIds, wireSources: liveInfo.wireSources,
    nodePotentials, messages,
  };
}

function stateKey(km) { return (km.KM1 ? '1' : '0') + (km.KM2 ? '1' : '0'); }

function evaluateCoils(graph, ctxInput) {
  const ctx = resolveCtx(ctxInput);
  const T = ctx.terminals;
  const out = {};
  for (const id of ['KM1', 'KM2']) {
    if (!T[id + ':A1'] || !T[id + ':A2']) {
      out[id] = { active: false, voltage: 0, type: null, rated: COIL_RATED_VOLTAGE, aSources: [], bSources: [] };
      continue;
    }
    const setA = sourcesOf(graph, id + ':A1'), setB = sourcesOf(graph, id + ':A2');
    const v = voltageBetween(setA, setB);
    const sameRoot = graph.dsu.find(id + ':A1') === graph.dsu.find(id + ':A2');
    const voltage = sameRoot ? 0 : v.voltage;
    out[id] = {
      // 线圈额定 380V（两相控制）：仅 220V（L-N）时欠压不吸合
      active: !sameRoot && voltage >= COIL_RATED_VOLTAGE,
      voltage,
      type: sameRoot ? null : v.type,
      rated: COIL_RATED_VOLTAGE,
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

function evaluateLamps(graph, ctxInput) {
  const ctx = resolveCtx(ctxInput);
  const T = ctx.terminals;
  const out = {};
  for (const id of ['HL1', 'HL2']) {
    if (!T[id + ':X1'] || !T[id + ':X2']) {
      out[id] = { lit: false, voltage: 0, type: null };
      continue;
    }
    const r = pairLoad(graph, id + ':X1', id + ':X2');
    // 额定 220V 指示灯误承受 380V（L-L）过压 → 烧毁熄灭，不再显示正常点亮
    const burned = r.on && r.voltage > LOAD_RATED_VOLTAGE;
    out[id] = { lit: r.on && !burned, voltage: r.voltage, type: r.type, burned, overvoltage: burned };
  }
  return out;
}

/**
 * 通用负载评估（单相照明与配电科目）：
 * - LAMP：灯泡 L-N 两端有电压且不同根 → 点亮；若两端电压超过额定 220V（如 L-L 380V）→ 过压烧毁：lit=false、burned=true
 * - BALLAST：镇流器 L-N 两端有电压且不同根 → 得电；过压时 live=false、burned=true
 * - TUBE：日光灯管 T1-T2 两端有电压且不同根（经镇流器与两路锡焊线构成回路）→ 点亮；过压时 lit=false、burned=true
 * - XS：三孔插座 L-N 有电压且不同根 → 得电；过压时 live=false、burned=true；peOk 表示 PE 端已接地
 * - SPD：电涌保护器 L-N 有电压且不同根 → 接入监视；过压时 live=false、burned=true
 * - branches：各分支断路器（QF2..QF5）负载侧得电情况
 * 所有 220V 单相负载在过压（> LOAD_RATED_VOLTAGE）时一律按「烧毁异常态」输出：运行标志（lit/live）为 false，
 * 并附带 burned/overvoltage=true，渲染层据此熄灭不再发光。
 */
function evaluateLoads(graph, ctxInput) {
  const ctx = resolveCtx(ctxInput);
  const T = ctx.terminals;
  const out = { lamp: { lit: false, voltage: 0, type: null, burned: false, overvoltage: false }, tube: { lit: false, voltage: 0, type: null, burned: false, overvoltage: false }, ballast: { live: false, voltage: 0, type: null, burned: false, overvoltage: false }, socket: { live: false, voltage: 0, type: null, peOk: false, burned: false, overvoltage: false }, spd: { live: false, voltage: 0, type: null, burned: false, overvoltage: false }, branches: {} };
  // 220V 单相负载：正常（≤220V 且有电压）→ 运行标志为 true；过压（>220V）→ 烧毁，运行标志为 false
  const loadState = (r, onKey) => {
    const burned = r.on && r.voltage > LOAD_RATED_VOLTAGE;
    const st = { voltage: r.voltage, type: r.type, burned, overvoltage: burned };
    st[onKey] = r.on && !burned;
    return st;
  };
  if (T['LAMP:L'] && T['LAMP:N']) out.lamp = loadState(pairLoad(graph, 'LAMP:L', 'LAMP:N'), 'lit');
  if (T['BALLAST:L'] && T['BALLAST:N']) out.ballast = loadState(pairLoad(graph, 'BALLAST:L', 'BALLAST:N'), 'live');
  if (T['TUBE:T1'] && T['TUBE:T2']) out.tube = loadState(pairLoad(graph, 'TUBE:T1', 'TUBE:T2'), 'lit');
  if (T['XS:L'] && T['XS:N']) {
    out.socket = loadState(pairLoad(graph, 'XS:L', 'XS:N'), 'live');
    out.socket.peOk = T['XS:PE'] ? sourcesOf(graph, 'XS:PE').has('PE') : false;
  }
  if (T['SPD:L'] && T['SPD:N']) out.spd = loadState(pairLoad(graph, 'SPD:L', 'SPD:N'), 'live');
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
function evaluateMeters(graph, motor, km, ctxInput) {
  const ctx = resolveCtx(ctxInput);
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

function evaluateMotor(graph, ctxInput) {
  const ctx = resolveCtx(ctxInput);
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

/**
 * 电压等级与回线诊断（非短路路径）：
 * - 接触器线圈（额定 380V 两相控制）：得 220V（L-N）→ 欠压警告，线圈不吸合；
 * - 220V 单相负载（灯泡/镇流器/灯管/插座/SPD/指示灯）：两端出现 380V（L-L）→ 过压警告；0 < U < 220 → 欠压警告；
 * - PE 被当作回线（一端接 PE、另一端接 L/N 而电压为 0）→ 明确诊断为违规接线，不再静默不动作。
 */
function evaluateDiagnostics({ graph, ctx, coils, lamps, loads }) {
  const T = ctx.terminals;
  const warnings = [];
  const push = (w) => { if (w && !warnings.some(x => x.comp === w.comp && x.type === w.type)) warnings.push(w); };
  const srcText = (set) => [...set].join('/') || '无电源';
  const live = new Set(['L1', 'L2', 'L3', 'N']);

  const checkPeReturn = (comp, setA, setB, sameRoot, voltage) => {
    if (sameRoot || voltage !== 0) return null;
    const aPE = setA.has('PE'), bPE = setB.has('PE');
    const aLive = [...setA].some(s => live.has(s)), bLive = [...setB].some(s => live.has(s));
    if (!((aPE && !bPE && bLive) || (bPE && !aPE && aLive))) return null;
    const peSet = aPE ? setA : setB, workSet = aPE ? setB : setA;
    return {
      type: 'pe-return', comp, voltage: 0, rated: null,
      message: 'PE 被当作回线（严禁）：' + comp + ' 的一端接工作电源 [' + srcText(workSet) + ']，另一端却接保护线 PE [' + srcText(peSet) + ']。PE 保护线只作接地保护、严禁作为工作回线，回路不能形成有效电压，' + comp + ' 不会动作；请把 PE 端改接回工作零线 N 或另一相，并恢复 PE 的独立接地。',
    };
  };

  // 1) 接触器线圈（额定 380V）
  for (const id of ['KM1', 'KM2']) {
    if (!T[id + ':A1'] || !T[id + ':A2']) continue;
    const c = coils[id];
    const setA = new Set(c.aSources || []), setB = new Set(c.bSources || []);
    const sameRoot = graph.dsu.find(id + ':A1') === graph.dsu.find(id + ':A2');
    if (!sameRoot && c.voltage > 0 && c.voltage < COIL_RATED_VOLTAGE) {
      push({
        type: 'undervoltage', comp: id, voltage: c.voltage, rated: COIL_RATED_VOLTAGE,
        message: '欠压警告：' + id + ' 线圈 A1-A2 当前仅 ' + c.voltage + 'V（' + c.type + '，A1 侧 [' + srcText(setA) + ']、A2 侧 [' + srcText(setB) + ']），低于线圈额定 ' + COIL_RATED_VOLTAGE + 'V（两相 L-L）。电压不足，线圈不能可靠吸合，' + id + ' 不会动作；请检查控制回路是否误取了 N 线，控制线圈应取两相 380V。',
      });
    }
    push(checkPeReturn(id, setA, setB, sameRoot, c.voltage));
  }

  // 2) 220V 单相负载
  const loadDefs = [];
  if (T['LAMP:L'] && T['LAMP:N']) loadDefs.push(['LAMP', '灯泡 EL', 'LAMP:L', 'LAMP:N', loads.lamp]);
  if (T['BALLAST:L'] && T['BALLAST:N']) loadDefs.push(['BALLAST', '镇流器', 'BALLAST:L', 'BALLAST:N', loads.ballast]);
  if (T['TUBE:T1'] && T['TUBE:T2']) loadDefs.push(['TUBE', '日光灯管', 'TUBE:T1', 'TUBE:T2', loads.tube]);
  if (T['XS:L'] && T['XS:N']) loadDefs.push(['XS', '三孔插座 XS', 'XS:L', 'XS:N', loads.socket]);
  if (T['SPD:L'] && T['SPD:N']) loadDefs.push(['SPD', '电涌保护器 SPD', 'SPD:L', 'SPD:N', loads.spd]);
  for (const id of ['HL1', 'HL2']) {
    if (T[id + ':X1'] && T[id + ':X2'] && lamps && lamps[id]) loadDefs.push([id, '指示灯 ' + id, id + ':X1', id + ':X2', lamps[id]]);
  }
  for (const [id, label, ta, tb, r] of loadDefs) {
    if (!r) continue;
    const setA = sourcesOf(graph, ta), setB = sourcesOf(graph, tb);
    const sameRoot = graph.dsu.find(ta) === graph.dsu.find(tb);
    if (!sameRoot && r.voltage > LOAD_RATED_VOLTAGE) {
      push({
        type: 'overvoltage', comp: id, voltage: r.voltage, rated: LOAD_RATED_VOLTAGE,
        message: '过压警告：' + label + ' 额定 ' + LOAD_RATED_VOLTAGE + 'V，当前两端实际电压 ' + r.voltage + 'V（' + r.type + '，' + ta + ' 侧 [' + srcText(setA) + ']、' + tb + ' 侧 [' + srcText(setB) + ']）。两根相线 L-L 380V 直接加在 220V 负载上，过压会烧毁器件，请改接为 L-N 220V。',
      });
    } else if (!sameRoot && r.voltage > 0 && r.voltage < LOAD_RATED_VOLTAGE) {
      push({
        type: 'undervoltage', comp: id, voltage: r.voltage, rated: LOAD_RATED_VOLTAGE,
        message: '欠压警告：' + label + ' 额定 ' + LOAD_RATED_VOLTAGE + 'V，当前两端电压仅 ' + r.voltage + 'V（' + r.type + '），不能可靠工作。',
      });
    }
    push(checkPeReturn(id, setA, setB, sameRoot, r.voltage));
  }

  return { warnings };
}

function buildNodePotentials(graph, ctxInput) {
  const ctx = resolveCtx(ctxInput);
  const out = {};
  for (const t of ctx.terminalList) {
    const set = graph.rootSources.get(graph.dsu.find(t.id));
    const sources = set ? [...set] : [];
    const phase = ['L1', 'L2', 'L3', 'N', 'PE'].find(p => sources.includes(p)) || null;
    out[t.id] = { sources, phase, live: sources.some(s => LIVE_SOURCES.includes(s)) };
  }
  return out;
}

function buildShortResult(devices, info, iterations, maxIter, allShorts = [], ctxInput) {
  const ctx = resolveCtx(ctxInput);
  const T = ctx.terminals;
  const entries = [info, ...allShorts];
  // 仅相线短路会跳闸；纯零-地混接（trip=null）不切断断路器，只报接线故障
  const tripped = [...new Set(entries.map(s => s.trip).filter(Boolean))];
  const sourceNames = info.sources.map(s => ({ L1: 'L1 相线', L2: 'L2 相线', L3: 'L3 相线', N: 'N 中性线', PE: 'PE 保护线' })[s] || s);
  const label = info.kinds.join(' + ');
  let where;
  if (info.wirePairs && info.wirePairs.length) {
    const shown = info.wirePairs.slice(0, 3).map(w => w.from + ' → ' + w.to).join('、');
    where = '导线 ' + shown + (info.wirePairs.length > 3 ? ' 等 ' + info.wirePairs.length + ' 根' : '');
  } else {
    where = info.links && info.links.length ? info.links[0].label : '导线连接';
  }
  const hasNpe = entries.some(s => (s.kinds || []).includes(NPE_KIND));
  const srcText = sourceNames.length ? sourceNames.join(' 与 ')
    : (info.sourceTerms && info.sourceTerms.length ? '端子 ' + info.sourceTerms.join('、') : '工作零线 N 与保护线 PE');
  let message;
  if (!info.trip) {
    // 纯零-地混接：零排与地排短接、或插座 N/PE 互换等，无相线参与短路 → 不跳闸，但必须明确报故障（严禁零地混接）
    message = '接线故障【' + label + '】：' + srcText + ' 经 ' + where + ' 直接连通（严禁零地混接！）。保护线 PE 严禁与工作零线 N 短接或互换；请恢复 N 与 PE 的正确接线后重新检查。';
  } else {
    message = '短路跳闸【' + label + '】：' + srcText + ' 经 ' + where + ' 直接连通，回路中没有负载。' + info.trip + ' 已跳闸并弹回 OFF；请删除或改正短接导线后重新合闸。';
    if (hasNpe) message += '注意：同时存在零地混接（严禁零地混接），须一并改正。';
  }
  const d = normalizeDevices(devices);
  for (const qf of tripped) if (d[qf]) d[qf].closed = false;
  d.KM1.energized = false; d.KM2.energized = false;
  return {
    ok: false, iterations, stable: false, oscillation: false,
    shortCircuit: true,
    fault: {
      scope: info.scope || 'group',
      kinds: info.kinds, sources: info.sources, sourceTerms: info.sourceTerms,
      wireIds: info.wireIds, allWireIds: info.allWireIds || info.wireIds, wirePairs: info.wirePairs || [], links: info.links || [], terminals: info.terminals,
      comps: [...new Set(info.terminals.map(t => (T[t] ? T[t].comp : null)).filter(Boolean))],
      trip: info.trip,
      label,
      message,
    },
    tripped,
    race: null, warnings: [],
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

function buildMessages({ ctx, devices, km, coils, lamps, meters, motor, loads, validWires, race, warnings }) {
  if (ctx.id === 'k31-04') return buildMessagesK3104({ ctx, devices, km, coils, lamps, meters, motor, validWires, race, warnings });
  return buildMessagesGeneric({ ctx, devices, km, coils, lamps, meters, motor, loads, validWires, race, warnings });
}

/** 诊断提示（竞态 / 欠压 / 过压 / PE 回线）统一追加到消息末尾 */
function appendDiag(msgs, race, warnings) {
  if (race && race.message) msgs.push(race.message);
  for (const w of (warnings || [])) if (w && w.message) msgs.push(w.message);
  return msgs;
}

/* —— K31-04 原有文案：保持不变（自检逐条断言） —— */
function buildMessagesK3104({ ctx, devices, km, coils, lamps, meters, motor, validWires, race, warnings }) {
  const T = ctx.terminals;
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
    } else if (c.voltage > 0 && c.voltage < COIL_RATED_VOLTAGE) {
      msgs.push('KM1 线圈 A1-A2 当前仅 ' + c.voltage + 'V（' + c.type + '），低于线圈额定 ' + COIL_RATED_VOLTAGE + 'V，欠压不能吸合：请检查控制回路是否误取了 N 线，A1 应得 L1、A2 应经 FU2:4 得 L2，形成 380V 两相回路。');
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
  if (lamps.HL1.burned) msgs.push('过压烧毁：HL1 指示灯额定 220V，两端误加 ' + lamps.HL1.voltage + 'V（' + lamps.HL1.type + '）过压，已烧毁熄灭（需改接 L-N 220V）。');
  else if (lamps.HL1.lit) msgs.push('HL1 指示灯点亮（' + lamps.HL1.voltage + 'V，' + lamps.HL1.type + '）。');
  if (lamps.HL2.burned) msgs.push('过压烧毁：HL2 指示灯额定 220V，两端误加 ' + lamps.HL2.voltage + 'V（' + lamps.HL2.type + '）过压，已烧毁熄灭（需改接 L-N 220V）。');
  else if (lamps.HL2.lit) msgs.push('HL2 指示灯点亮（' + lamps.HL2.voltage + 'V，' + lamps.HL2.type + '）。');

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
  return appendDiag(msgs, race, warnings);
}

/* —— 通用文案：按电路类型（motor / lighting / distribution）生成 —— */
const BRANCH_NAMES = { QF2: '厨卫插座', QF3: '房间插座', QF4: '照明 1', QF5: '照明 2' };
function buildMessagesGeneric({ ctx, devices, km, coils, lamps, meters, motor, loads, validWires, race, warnings }) {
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
    else if (c.voltage > 0 && c.voltage < COIL_RATED_VOLTAGE) msgs.push(id + ' 线圈 A1-A2 当前仅 ' + c.voltage + 'V（' + c.type + '），低于线圈额定 ' + COIL_RATED_VOLTAGE + 'V，欠压不能吸合：请检查控制回路是否误取了 N 线，线圈应取两相 380V。');
    else if (c.aSources.length || c.bSources.length) msgs.push(id + ' 线圈尚未得电：A1 侧 [' + (c.aSources.join(',') || '无电源') + ']，A2 侧 [' + (c.bSources.join(',') || '无电源') + ']；需由启动按钮或自锁支路使 A1、A2 分别取得控制电源两相。');
    else msgs.push(id + ' 线圈 A1/A2 尚未接入控制回路（或控制电源未接通），' + id + ' 未吸合。');
  }
  if (km.KM1 && km.KM2) msgs.push('KM1 与 KM2 同时吸合：主回路相间短路，应立即跳闸！');

  if (lamps.HL1.burned) msgs.push('过压烧毁：HL1 指示灯额定 220V，两端误加 ' + lamps.HL1.voltage + 'V（' + lamps.HL1.type + '）过压，已烧毁熄灭（需改接 L-N 220V）。');
  else if (lamps.HL1.lit) msgs.push('HL1 指示灯点亮（' + lamps.HL1.voltage + 'V，' + lamps.HL1.type + '）。');
  if (lamps.HL2.burned) msgs.push('过压烧毁：HL2 指示灯额定 220V，两端误加 ' + lamps.HL2.voltage + 'V（' + lamps.HL2.type + '）过压，已烧毁熄灭（需改接 L-N 220V）。');
  else if (lamps.HL2.lit) msgs.push('HL2 指示灯点亮（' + lamps.HL2.voltage + 'V，' + lamps.HL2.type + '）。');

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
    if (has('LAMP:L')) {
      if (loads.lamp.burned) msgs.push('过压烧毁：灯泡 EL 额定 220V，两端误加 ' + loads.lamp.voltage + 'V（' + loads.lamp.type + '）过压，灯丝已烧毁熄灭；请把灯泡改接为 L（相线）与 N（零线）220V。');
      else msgs.push(loads.lamp.lit ? '灯泡 EL 点亮（' + loads.lamp.voltage + 'V，' + loads.lamp.type + '）。' : '灯泡 EL 未点亮：需 QF3 合闸、S1 与 S2 位于同一位置（COM-L1 或 COM-L2），且灯泡 L、N 两端分别接到 S2:COM 与 N 节点。');
    }
    if (has('BALLAST:L')) {
      if (loads.ballast.burned || loads.tube.burned) msgs.push('过压烧毁：镇流器与日光灯管额定 220V，两端误加 ' + loads.ballast.voltage + 'V（' + loads.ballast.type + '）过压，已烧毁熄灭；请改接为 L-N 220V。');
      else if (loads.ballast.live && loads.tube.lit) msgs.push('镇流器与日光灯管得电点亮（' + loads.ballast.voltage + 'V，' + loads.ballast.type + '）。');
      else if (loads.ballast.live) msgs.push('镇流器已得电，但日光灯管未点亮：请检查镇流器 T1/T2 与灯管 T1/T2 之间的两根锡焊连线（绞接搪锡）。');
      else if (has('S3:1') && !devices.S3.closed) msgs.push('S3 单控开关处于断开位置：镇流器与日光灯管支路未送电。');
      else msgs.push('镇流器未得电：请检查 S3、镇流器 L/N 与 QF3 出线的接线。');
    }
    if (has('XS:L')) {
      if (loads.socket.burned) msgs.push('过压烧毁：三孔插座 XS 额定 220V，L、N 两端误加 ' + loads.socket.voltage + 'V（' + loads.socket.type + '）过压，已烧毁失效' + (loads.socket.peOk ? '。' : '；且 PE 端未接地，请把 XS:PE 接到 PWR:PE！') + '请改接为 L-N 220V。');
      else if (loads.socket.live) msgs.push('三孔插座 XS 已得电（' + loads.socket.voltage + 'V，' + loads.socket.type + '）' + (loads.socket.peOk ? '，PE 保护线已接地。' : '；但 PE 端未接地，请把 XS:PE 接到 PWR:PE！'));
      else msgs.push('三孔插座 XS 未得电：请检查 QF2 是否合闸，以及 L、N 分别接到 QF2 的 L/N 极出线端。');
    }
    if (has('SPD:L')) {
      if (loads.spd.burned) msgs.push('过压烧毁：电涌保护器 SPD 额定 220V，上端 L、N 误加 ' + loads.spd.voltage + 'V（' + loads.spd.type + '）过压，压敏元件已烧毁失效；请把 L、N 分别取自相线 L 与零线 N。');
      else msgs.push(loads.spd.live ? '电涌保护器 SPD 已接入 ' + loads.spd.voltage + 'V（' + loads.spd.type + '）电源，处于正常监视状态。' : '电涌保护器 SPD 未得电或接线不完整：上端 L、N 应取自 QF1 出线，PE 端接至地排。');
    }
    if (ctx.kind === 'distribution') {
      for (const id of ['QF2', 'QF3', 'QF4', 'QF5']) {
        if (!has(id + ':L')) continue;
        const b = loads.branches[id];
        if (!b) continue;
        if (b.live) msgs.push((BRANCH_NAMES[id] || id) + '（' + id + ' 负载侧）已得电。');
        else if (devices[id].closed) msgs.push((BRANCH_NAMES[id] || id) + '（' + id + '）已合闸但负载侧未完全得电：请检查 ' + (has(id + ':N') ? 'L 与 N' : 'L') + ' 接线。');
      }
    }
  }
  return appendDiag(msgs, race, warnings);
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
