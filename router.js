// router.js — 8px 栅格 Manhattan 正交自动布线器
// 约束：只输出水平/垂直线段；避开元件壳体；已有导线共边代价很高，从而自动分配到 8px 平行通道。

export const GRID = 8;
export const STUB = 24;
export const CLEARANCE = 6; // 障碍膨胀，保证线不贴壳体
const STUB_PENALTY = 2400; // 借道其他端子引出节点（stub）的重罚：该节点是别的导线唯一出入口
const EDGE_PENALTY = 560; // 与已有导线共边的重罚
const HIST_PENALTY = 70; // 协商拥塞历史代价系数
// 多起点协商的固定乱序种子（纯函数、无随机数：同一组导线每次「自动接好」得到同一张布线图）
const MULTI_START_SEEDS = [7932, 15851, 23770, 31689, 39608, 47527, 55446, 63365];

function nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

/** 确定性洗牌（LCG），不依赖 Math.random */
function shuffleOrder(items, seed) {
  const a = items.slice();
  let s = seed >>> 0;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

const DIRS = [
  { dx: 0, dy: -1, bit: 0 },
  { dx: 1, dy: 0, bit: 1 },
  { dx: 0, dy: 1, bit: 2 },
  { dx: -1, dy: 0, bit: 3 },
];
const OPPOSITE = [2, 3, 0, 1];

class MinHeap {
  constructor() { this.a = []; }
  push(item) {
    const a = this.a; a.push(item); let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= item.f) break;
      a[i] = a[p]; i = p;
    }
    a[i] = item;
  }
  pop() {
    const a = this.a; if (!a.length) return null;
    const top = a[0]; const last = a.pop();
    if (a.length) {
      // 把末尾元素下沉到合适位置：只要还有更小的孩子就继续下沉
      let i = 0;
      while (true) {
        const l = i * 2 + 1, r = l + 1;
        if (l >= a.length) break;
        let m = l;
        if (r < a.length && a[r].f < a[l].f) m = r;
        if (a[m].f >= last.f) break;
        a[i] = a[m]; i = m;
      }
      a[i] = last;
    }
    return top;
  }
  get size() { return this.a.length; }
}

export class Router {
  /**
   * @param {object} opts { width, height, step=8, stub=24, clearance=6, margin=8, obstacles=[{x,y,w,h}] }
   */
  constructor(opts = {}) {
    this.width = opts.width ?? 1760;
    this.height = opts.height ?? 1000;
    this.step = opts.step ?? GRID;
    this.stub = opts.stub ?? STUB;
    this.clearance = opts.clearance ?? CLEARANCE;
    this.margin = opts.margin ?? 8;
    this.cols = Math.floor(this.width / this.step);
    this.rows = Math.floor(this.height / this.step);
    this.N = this.cols * this.rows;
    this.obstacles = opts.obstacles ?? [];
    this.blocked = new Uint8Array(this.N);
    this.edgeUse = new Map();
    this.nodeUse = new Uint16Array(this.N);
    this.history = []; // for rebuild
    this.stubNodes = new Set();
    // A* 代价参数（可在自检/调试中覆盖，便于比较不同布线策略）
    this.turnPenalty = opts.turnPenalty ?? 18; // 每次拐弯
    this.stubPenalty = opts.stubPenalty ?? STUB_PENALTY; // 借道其他端子引出节点
    this.edgePenalty = opts.edgePenalty ?? EDGE_PENALTY; // 与已有导线共边的基础罚分
    this.usePenalty = opts.usePenalty ?? 280; // 共边时按已占用条数追加
    this.nodePenalty = opts.nodePenalty ?? 36; // 与其他导线共点（交叉/拐角重合）的基础罚分
    this.nodeUsePenalty = opts.nodeUsePenalty ?? 20;
    this.histPenalty = opts.histPenalty ?? HIST_PENALTY; // 协商拥塞历史代价系数
    // 整图重建（rebuild）参数：单个起点最多迭代轮数、连续无进步容忍轮数、多起点总时间预算(ms)
    this.rebuildRounds = opts.rebuildRounds ?? 16;
    this.rebuildStall = opts.rebuildStall ?? 5;
    this.rebuildBudget = opts.rebuildBudget ?? 2600;
    this._buildStubNodes(opts.terminals || null);
    this._buildBlocked();
  }

  /** 记录每个端子引出段终点（stub 节点），A* 会对“借道其他端子的引出点”加罚，避免导线贴着元件顶排横穿而堵死别的线。 */
  _buildStubNodes(terminals) {
    this.stubNodes.clear();
    if (!terminals) return;
    for (const key of Object.keys(terminals)) {
      const t = terminals[key];
      if (!t || typeof t.x !== 'number' || typeof t.y !== 'number') continue;
      const A = this._stubOf(t, t.side || 'right', this.stub);
      this.stubNodes.add(this._nodeOf(A));
    }
  }

  _buildBlocked() {
    this.blocked.fill(0);
    const s = this.step, c = this.clearance, m = this.margin;
    // 边界外圈
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const px = x * s, py = y * s;
        if (px < m || py < m || px > this.width - m || py > this.height - m) this.blocked[y * this.cols + x] = 1;
      }
    }
    for (const o of this.obstacles) {
      const x0 = o.x - c, y0 = o.y - c, x1 = o.x + o.w + c, y1 = o.y + o.h + c;
      const gx0 = Math.max(0, Math.ceil(x0 / s)), gx1 = Math.min(this.cols - 1, Math.floor(x1 / s));
      const gy0 = Math.max(0, Math.ceil(y0 / s)), gy1 = Math.min(this.rows - 1, Math.floor(y1 / s));
      for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) this.blocked[gy * this.cols + gx] = 1;
    }
  }

  setObstacles(obstacles) {
    this.obstacles = obstacles || [];
    this._buildBlocked();
    this.edgeUse.clear();
    this.nodeUse.fill(0);
    for (const item of this.history) this._occupy(item.path);
  }

  setSize(width, height) {
    this.width = width; this.height = height;
    this.cols = Math.floor(width / this.step); this.rows = Math.floor(height / this.step);
    this.N = this.cols * this.rows;
    this.blocked = new Uint8Array(this.N);
    this.nodeUse = new Uint16Array(this.N);
    this.edgeUse.clear();
    this._buildBlocked();
    for (const item of this.history) this._occupy(item.path);
  }

  reset() {
    this.edgeUse.clear();
    this.nodeUse.fill(0);
    this.history = [];
  }

  _nodeOf(pt) { return Math.round(pt.y / this.step) * this.cols + Math.round(pt.x / this.step); }
  _xyOf(n) { return { x: (n % this.cols) * this.step, y: Math.floor(n / this.cols) * this.step }; }
  _edgeKey(a, b) { return a < b ? a * this.N + b : b * this.N + a; }

  _stubOf(term, side, stub) {
    const dir = side === 'top' ? [0, -1] : side === 'bottom' ? [0, 1] : side === 'left' ? [-1, 0] : [1, 0];
    const s = this.step;
    const x = Math.max(this.margin, Math.min(this.width - this.margin, Math.round((term.x + dir[0] * stub) / s) * s));
    const y = Math.max(this.margin, Math.min(this.height - this.margin, Math.round((term.y + dir[1] * stub) / s) * s));
    return { x, y, dir };
  }

  /**
   * 把简化后的导线折线换算为「纯栅格折线」：A → … → B。
   * A / B 分别是首、末端子沿本侧引出 24px 的栅格节点；端子到 A、B 到端子的引线
   * 会被同一端子的多根导线共享，不属于布线通道，不登记占用。
   */
  _gridPolyline(path) {
    if (!path || path.length < 3) return null;
    const s = this.step;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const snapStub = (term, toward) => {
      const dx = toward.x - term.x, dy = toward.y - term.y;
      let ux = 0, uy = 0;
      if (Math.abs(dx) >= Math.abs(dy)) ux = Math.sign(dx); else uy = Math.sign(dy);
      return {
        x: clamp(Math.round((term.x + ux * this.stub) / s) * s, this.margin, this.width - this.margin),
        y: clamp(Math.round((term.y + uy * this.stub) / s) * s, this.margin, this.height - this.margin),
      };
    };
    const T0 = path[0], T1 = path[path.length - 1];
    const A = snapStub(T0, path[1]);
    const B = snapStub(T1, path[path.length - 2]);
    const out = [];
    const push = (p) => {
      const q = { x: Math.round(p.x / s) * s, y: Math.round(p.y / s) * s };
      const last = out[out.length - 1];
      if (last && last.x === q.x && last.y === q.y) return;
      out.push(q);
    };
    push(A);
    for (let i = 1; i < path.length - 1; i++) push(path[i]);
    push(B);
    return out;
  }

  /** 把纯栅格折线拆成逐 8px 的单位边（按行进方向 [from,to] 节点编号）与经过的节点序列 */
  _gridSteps(path) {
    const gp = this._gridPolyline(path);
    if (!gp || gp.length < 2) return null;
    const s = this.step, cols = this.cols;
    const first = Math.round(gp[0].y / s) * cols + Math.round(gp[0].x / s);
    const edges = [];
    const nodes = [first];
    for (let i = 0; i < gp.length - 1; i++) {
      const p = gp[i], q = gp[i + 1];
      const ax = Math.round(p.x / s), ay = Math.round(p.y / s);
      const bx = Math.round(q.x / s), by = Math.round(q.y / s);
      if (ax !== bx && ay !== by) continue; // 非正交段（不应出现）
      const dx = Math.sign(bx - ax), dy = Math.sign(by - ay);
      let x = ax, y = ay, guard = 0;
      while ((x !== bx || y !== by) && guard < 4000) {
        const nx = x + dx, ny = y + dy;
        const a = y * cols + x, b = ny * cols + nx;
        edges.push([a, b]); nodes.push(b);
        x = nx; y = ny; guard++;
      }
    }
    return { edges, nodes };
  }

  /** 登记一条已完成路径对栅格通道的占用 */
  _occupy(path) {
    const st = this._gridSteps(path);
    if (!st) return;
    for (const [a, b] of st.edges) {
      const k = this._edgeKey(a, b);
      this.edgeUse.set(k, (this.edgeUse.get(k) || 0) + 1);
    }
    for (const n of st.nodes) this.nodeUse[n] = Math.min(65535, this.nodeUse[n] + 1);
  }

  /** 撤销一条路径的占用（_occupy 的逆操作） */
  _unoccupy(path) {
    const st = this._gridSteps(path);
    if (!st) return;
    for (const [a, b] of st.edges) {
      const k = this._edgeKey(a, b);
      const cur = this.edgeUse.get(k) || 0;
      if (cur <= 1) this.edgeUse.delete(k); else this.edgeUse.set(k, cur - 1);
    }
    for (const n of st.nodes) if (this.nodeUse[n] > 0) this.nodeUse[n]--;
  }

  _edgeKeysOf(path) {
    const st = this._gridSteps(path);
    return st ? st.edges.map(([a, b]) => this._edgeKey(a, b)) : [];
  }

  /** 统计一条已登记占用的路径有多少纯栅格边与别的导线共边（used > 1） */
  _overlapWithOthers(path) {
    let n = 0;
    for (const k of this._edgeKeysOf(path)) if ((this.edgeUse.get(k) || 0) > 1) n++;
    return n;
  }

  /**
   * 计算一条正交路径。
   * @param {{x:number,y:number,side?:string}} from
   * @param {{x:number,y:number,side?:string}} to
   * @param {object} opts { fromSide, toSide, stub, register=true, weight=1 }
   * @returns {{points:Array<{x,y}>, cost:number, fallback:boolean}}
   */
  route(from, to, opts = {}) {
    const stub = opts.stub ?? this.stub;
    const sf = opts.fromSide || from.side || 'right';
    const st = opts.toSide || to.side || sf;
    const s = this.step;
    const A = this._stubOf(from, sf, stub);
    const B = this._stubOf(to, st, stub);
    const direct = [{ x: from.x, y: from.y }, { x: A.x, y: A.y }];
    let gridPts = null, cost = 0, fallback = false;

    const start = this._nodeOf(A), goal = this._nodeOf(B);
    const usableA = !this.blocked[start], usableB = !this.blocked[goal];
    if (usableA && usableB) {
      if (start === goal) gridPts = { nodes: [start], cost: 0 };
      else gridPts = this._astar(start, goal, A.dir, B.dir);
    }
    // 注意：_astar 成功时返回 { nodes, cost } 对象（无 length 属性），只能用 nodes 判断是否为空
    let pts;
    if (!gridPts || !gridPts.nodes || !gridPts.nodes.length) {
      fallback = true;
      cost = 9999;
      pts = direct.concat(this._fallback(A, B));
    } else {
      cost = gridPts.cost ?? 0;
      pts = direct.concat(gridPts.nodes.map(n => this._xyOf(n)));
    }
    pts.push({ x: to.x, y: to.y });
    pts = simplifyOrthogonal(pts);
    if (opts.register !== false) this._occupy(pts);
    return { points: pts, cost, fallback };
  }

  _astar(start, goal, startDir, endDir) {
    const N = this.N, cols = this.cols, rows = this.rows, blocked = this.blocked;
    const total = N * 4;
    const g = new Float64Array(total); g.fill(Infinity);
    const came = new Int32Array(total); came.fill(-1);
    const closed = new Uint8Array(total);
    const heap = new MinHeap();
    const gx = goal % cols, gy = Math.floor(goal / cols);
    const h = (n) => (Math.abs((n % cols) - gx) + Math.abs(Math.floor(n / cols) - gy)) * 10;
    const initialDir = DIRS.findIndex(d => d.dx === startDir[0] && d.dy === startDir[1]);

    // 起点状态：方向视为“离开起点的方向”，允许立即转向但付出转弯代价
    const startState = start * 4 + initialDir;
    g[startState] = 0;
    heap.push({ f: h(start), s: startState });
    let bestGoalState = -1, bestCost = Infinity;

    while (heap.size) {
      const cur = heap.pop();
      const st = cur.s;
      if (closed[st]) continue;
      closed[st] = 1;
      const node = st >> 2, dir = st & 3;
      if (node === goal) {
        // 到达终点时，若最后方向与端口进入方向不匹配则补转弯代价（由最终评估处理）
        const extra = (dir === ((DIRS.findIndex(d => d.dx === -endDir[0] && d.dy === -endDir[1]) + 4) % 4)) ? 0 : 0;
        if (g[st] + extra < bestCost) { bestCost = g[st] + extra; bestGoalState = st; }
        // 不提前退出：可能有更低总代价（此处启发式为 0 后其余更高，因此安全）
        break;
      }
      const x = node % cols, y = Math.floor(node / cols);
      for (let nd = 0; nd < 4; nd++) {
        // 普通节点不掉头；起点允许「沿引线退回 8px 再拐弯」作为第 4 个扇出方向（端子有 4 根线时用得上）
        if (nd === OPPOSITE[dir] && node !== start) continue;
        const d = DIRS[nd];
        const nx = x + d.dx, ny = y + d.dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const nn = ny * cols + nx;
        if (blocked[nn] && nn !== goal) continue;
        // 禁止穿越元件（非端点时）；起点邻格也不能是被堵的
        let stepCost = 10;
        if (nd !== dir) stepCost += this.turnPenalty; // 转弯代价
        if (nn !== goal && this.stubNodes.has(nn)) stepCost += this.stubPenalty; // 不借道其他端子的引出节点：一个端子最多 4 个方向的出口要留给自己的线
        const ek = this._edgeKey(node, nn);
        const used = this.edgeUse.get(ek) || 0;
        if (used > 0) stepCost += this.edgePenalty + used * this.usePenalty; // 共边（平行重叠）罚分：分到相邻通道
        const hist = this._histEdge ? (this._histEdge.get(ek) || 0) : 0;
        if (hist > 0) stepCost += hist * this.histPenalty; // 协商拥塞：反复被共用的边累计历史代价，推动导线逐步让开
        const nu = this.nodeUse[nn] || 0;
        if (nu > 0) stepCost += this.nodePenalty + nu * this.nodeUsePenalty; // 共点（交叉或拐角重合）轻罚
        if (nn === goal) {
          const enterDir = DIRS.findIndex(dd => dd.dx === -endDir[0] && dd.dy === -endDir[1]);
          if (nd !== enterDir) stepCost += this.turnPenalty; // 进入端口方向不匹配，按转弯算
        }
        const ns = nn * 4 + nd;
        const ng = g[st] + stepCost;
        if (ng < g[ns]) {
          g[ns] = ng; came[ns] = st;
          heap.push({ f: ng + h(nn), s: ns });
        }
      }
    }
    if (bestGoalState < 0) return null;
    const nodes = [];
    let st = bestGoalState;
    while (st >= 0) { nodes.push(st >> 2); st = came[st]; }
    nodes.reverse();
    return { nodes, cost: bestCost };
  }

  _fallback(A, B) {
    if (A.x === B.x || A.y === B.y) return [A, B];
    return [A, { x: B.x, y: A.y }, B];
  }

  /**
   * 清空占用并重新布线（协商拥塞 + 成对冲突破局）。
   * 每项：{ id, from:{x,y,side}, to:{x,y,side} }；返回 Map(id -> {points, cost, fallback})
   */
  rebuild(items) {
    this.edgeUse.clear(); this.nodeUse.fill(0); this.history = [];
    this._histEdge = null;
    const out = new Map();
    if (!items || !items.length) return out;
    const optsOf = (item) => ({ fromSide: item.fromSide, toSide: item.toSide, stub: item.stub, weight: item.weight });
    const overlapTotal = () => {
      let n = 0;
      for (const c of this.edgeUse.values()) if (c > 1) n += c - 1;
      return n;
    };
    const measure = (entries) => {
      let len = 0, fb = 0;
      for (const e of entries) {
        len += this._edgeKeysOf(e.r.points).length;
        if (e.r.fallback) fb++;
      }
      return { len, fb };
    };
    // 比较口径：共边数 → 回溯(失败)线数 → 总长度
    const isBetter = (a, b) => !b || a.n < b.n || (a.n === b.n && (a.fb < b.fb || (a.fb === b.fb && a.len < b.len)));

    // 1) 多起点「整轮重布」协商（Rip-up & Reroute）：
    //    每个起点用不同的导线先后顺序；每一轮把全部导线依次拿起、按当前占用 + 历史代价重画。
    //    上一轮仍被共用的边累计进 hist，下一轮 A* 会主动避开。
    //    任一起点达到 0 共边即停止；否则在时间预算内取最优快照。
    const orders = [items];
    if (items.length > 1) orders.push(items.slice().reverse());
    for (const seed of MULTI_START_SEEDS) orders.push(shuffleOrder(items, seed));
    const t0 = nowMs();
    let global = null;
    for (let oi = 0; oi < orders.length; oi++) {
      if (oi > 0 && nowMs() - t0 > this.rebuildBudget) break;
      const order = orders[oi];
      this.edgeUse.clear(); this.nodeUse.fill(0);
      const hist = new Map();
      const entries = order.map((item) => ({ item, r: null }));
      let best = null, stall = 0;
      for (let round = 0; round < this.rebuildRounds; round++) {
        this._histEdge = hist;
        for (const e of entries) {
          if (e.r) this._unoccupy(e.r.points);
          e.r = this.route(e.item.from, e.item.to, optsOf(e.item));
        }
        const n = overlapTotal();
        const m = measure(entries);
        const cand = { n, len: m.len, fb: m.fb };
        if (isBetter(cand, best)) { best = { n, len: m.len, fb: m.fb, paths: entries.map(e => e.r) }; stall = 0; }
        else stall++;
        if (n === 0 || stall >= this.rebuildStall) break;
        for (const [k, c] of this.edgeUse) if (c > 1) hist.set(k, (hist.get(k) || 0) + 1);
      }
      this._histEdge = null;
      if (isBetter(best, global)) global = { n: best.n, len: best.len, fb: best.fb, order, paths: best.paths };
      if (global.n === 0) break;
    }

    // 2) 落线：恢复最优快照的占用
    const entries = global.order.map((item, i) => ({ item, r: global.paths[i] }));
    this.edgeUse.clear(); this.nodeUse.fill(0);
    for (const e of entries) this._occupy(e.r.points);

    // 3) 成对拆线重布（polish）：逐对拿下共边的两根导线，分别按两种先后顺序重画，
    //    只要这两根线贡献的共边数严格减少就采纳。单线贪心走不出的僵局，成对移动可以。
    if (overlapTotal() > 0) this._polish(entries, out, optsOf);

    // 4) 零共边后的「顺线」：逐根试画更短路径，只有保持 0 共边且更短才采纳，消除无谓绕远
    if (overlapTotal() === 0) this._shorten(entries, optsOf);

    for (const e of entries) {
      out.set(e.item.id, e.r);
      this.history.push({ id: e.item.id, path: e.r.points });
    }
    return out;
  }

  /** 零共边前提下的贪心顺线：逐根重画，只有仍为 0 共边且栅格边数更少才替换（最多 2 遍） */
  _shorten(entries, optsOf) {
    const lenOf = (r) => this._edgeKeysOf(r.points).length;
    for (let pass = 0; pass < 2; pass++) {
      let changed = false;
      for (const e of entries) {
        if (e.r.fallback) continue;
        const old = e.r;
        this._unoccupy(old.points);
        const r2 = this.route(e.item.from, e.item.to, optsOf(e.item));
        if (!r2.fallback && this._overlapWithOthers(r2.points) === 0 && lenOf(r2) < lenOf(old)) {
          e.r = r2; changed = true;
        } else {
          this._unoccupy(r2.points);
          this._occupy(old.points);
        }
      }
      if (!changed) break;
    }
  }

  /**
   * 成对拆线重布：只接受能让这两根导线贡献的共边数严格减少的改动。
   * 返回是否已无任何可改进的共边对。
   */
  _polish(entries, out, optsOf) {
    const overlapOf = (r) => {
      let n = 0;
      for (const k of this._edgeKeysOf(r.points)) if ((this.edgeUse.get(k) || 0) > 1) n++;
      return n;
    };
    for (let pass = 0; pass < 40; pass++) {
      // 每条共边上的导线集合 → 候选导线对
      const owners = new Map();
      entries.forEach((e, i) => {
        for (const k of this._edgeKeysOf(e.r.points)) {
          let a = owners.get(k);
          if (!a) { a = []; owners.set(k, a); }
          a.push(i);
        }
      });
      const pairs = [];
      const seen = new Set();
      for (const a of owners.values()) {
        if (a.length < 2) continue;
        for (let x = 0; x < a.length; x++) for (let y = x + 1; y < a.length; y++) {
          const lo = Math.min(a[x], a[y]), hi = Math.max(a[x], a[y]);
          const key = lo + ':' + hi;
          if (!seen.has(key)) { seen.add(key); pairs.push([lo, hi]); }
        }
      }
      if (!pairs.length) return true;
      let improved = false;
      for (const [i, j] of pairs) {
        const ei = entries[i], ej = entries[j];
        if (ei.r.fallback || ej.r.fallback) continue;
        const before = overlapOf(ei.r) + overlapOf(ej.r);
        if (before === 0) continue;
        this._unoccupy(ei.r.points); this._unoccupy(ej.r.points);
        let bestScore = before, bestFirst = null, bestSecond = null;
        for (const order of [[ei, ej], [ej, ei]]) {
          const ra = this.route(order[0].item.from, order[0].item.to, optsOf(order[0].item));
          const rb = ra.fallback ? null : this.route(order[1].item.from, order[1].item.to, optsOf(order[1].item));
          if (rb) {
            const score = overlapOf(ra) + overlapOf(rb);
            if (score < bestScore) { bestScore = score; bestFirst = { e: order[0], r: ra }; bestSecond = { e: order[1], r: rb }; }
            this._unoccupy(ra.points); this._unoccupy(rb.points);
          } else {
            this._unoccupy(ra.points);
          }
        }
        if (bestFirst) {
          // 用胜出的顺序重新落线（与评估时占用状态一致，结果可复现）
          const ra = this.route(bestFirst.e.item.from, bestFirst.e.item.to, optsOf(bestFirst.e.item));
          const rb = this.route(bestSecond.e.item.from, bestSecond.e.item.to, optsOf(bestSecond.e.item));
          bestFirst.e.r = ra; bestSecond.e.r = rb;
          out.set(bestFirst.e.item.id, ra); out.set(bestSecond.e.item.id, rb);
          improved = true;
        } else {
          this._occupy(ei.r.points); this._occupy(ej.r.points);
        }
      }
      if (!improved) return false;
    }
    return false;
  }

  /** 在当前占用基础上继续画一条线（不会清空） */
  add(id, from, to, opts = {}) {
    const r = this.route(from, to, opts);
    this.history.push({ id, path: r.points });
    return r;
  }

  remove(id) {
    const idx = this.history.findIndex(h => h.id === id);
    if (idx < 0) return false;
    this.history.splice(idx, 1);
    // 重建占用（历史数量有限，保证占用计数准确）
    this.edgeUse.clear(); this.nodeUse.fill(0);
    for (const h of this.history) this._occupy(h.path);
    return true;
  }

  /** 统计某条路径中有多少栅格边与已有导线共边（用于自检） */
  overlapCount(points) {
    let n = 0;
    for (const k of this._edgeKeysOf(points)) if ((this.edgeUse.get(k) || 0) > 1) n++;
    return n;
  }
}

/** 去掉共线中间点与重复点，保持起点/终点 */
export function simplifyOrthogonal(pts) {
  const out = [];
  for (const p of pts) {
    const q = { x: Math.round(p.x), y: Math.round(p.y) };
    const last = out[out.length - 1];
    if (last && last.x === q.x && last.y === q.y) continue;
    out.push(q);
    while (out.length >= 3) {
      const a = out[out.length - 3], b = out[out.length - 2], c = out[out.length - 1];
      const colX = a.x === b.x && b.x === c.x;
      const colY = a.y === b.y && b.y === c.y;
      if (colX || colY) out.splice(out.length - 2, 1); else break;
    }
  }
  return out;
}

/** 把点数组转成 SVG path d；同时断言无斜线（容错时插入直角点） */
export function pointsToPath(points) {
  if (!points || !points.length) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1], b = points[i];
    if (a.x !== b.x && a.y !== b.y) d += ` L ${b.x} ${a.y}`;
    d += ` L ${b.x} ${b.y}`;
  }
  return d;
}

/** 检查折线是否严格正交 */
export function isOrthogonal(points) {
  for (let i = 1; i < points.length; i++) {
    if (points[i].x !== points[i - 1].x && points[i].y !== points[i - 1].y) return false;
  }
  return true;
}

/** 取折线弧长中点（用于故障高亮） */
export function midpointOfPolyline(points) {
  if (!points || !points.length) return { x: 0, y: 0 };
  let total = 0; const segs = [];
  for (let i = 1; i < points.length; i++) {
    const len = Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
    segs.push(len); total += len;
  }
  let need = total / 2;
  for (let i = 0; i < segs.length; i++) {
    if (need <= segs[i] || i === segs.length - 1) {
      const a = points[i], b = points[i + 1], t = segs[i] ? Math.min(1, need / segs[i]) : 0;
      return { x: Math.round((a.x + (b.x - a.x) * t) * 10) / 10, y: Math.round((a.y + (b.y - a.y) * t) * 10) / 10 };
    }
    need -= segs[i];
  }
  return points[0];
}
