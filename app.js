// app.js — 高压电工实操台（多科目考证练习）：状态、渲染、交互与仿真驱动
import { WIRE_COLORS, WIRE_COLOR_BY_KEY, kindLabel } from './components.js';
import { getLayout } from './layouts.js';
import { Router, pointsToPath, midpointOfPolyline } from './router.js';
import { createDefaultDevices, simulate, MAX_ITER } from './sim-engine.js';
import { TASKS, getTask, referenceWires, checkWiring, expectedColorKey } from './tasks.js';
import { getRefSchematic } from './ref-schematics.js';

/* ------------------------------------------------------------------ */
/* 基础常量与 DOM                                                      */
/* ------------------------------------------------------------------ */
const STORAGE_KEY = 'electrician-sim:v1:state';
const MAX_HISTORY = 80;
const SOURCE_NAMES = { L1: 'L1 相线', L2: 'L2 相线', L3: 'L3 相线', N: 'N 中性线', PE: 'PE 保护线' };
const PHASE_COLOR = { L1: '#d99000', L2: '#1f9a55', L3: '#dc443b', N: '#0284c7', PE: '#2f9e44' };

const $ = (id) => document.getElementById(id);
const appEl = $('app');
const boardEl = $('board');
const layerBoard = $('layer-board');
const layerRef = $('layer-ref');
const layerComponents = $('layer-components');
const layerWires = $('layer-wires');
const layerPreview = $('layer-preview');
const layerOverlay = $('layer-overlay');
const layerHits = $('layer-hits');
const modeSwitch = $('mode-switch');
const modeHint = $('mode-hint');
const taskTabs = $('task-tabs');
const palette = $('color-palette');
const btnCheck = $('btn-check');
const btnAuto = $('btn-auto');
const btnUndo = $('btn-undo');
const btnRedo = $('btn-redo');
const btnClear = $('btn-clear');
const btnRef = $('btn-ref');
const btnExport = $('btn-export');
const btnImport = $('btn-import');
const importFile = $('import-file');
const btnZoomOut = $('btn-zoom-out');
const btnZoomIn = $('btn-zoom-in');
const btnZoomFit = $('btn-zoom-fit');
const zoomLabel = $('zoom-label');
const btnSideCollapse = $('btn-side-collapse');
const btnSideExpand = $('btn-side-expand');
const sideTabs = $('side-tabs');
const sideBody = $('side-body');
const panelTask = $('panel-task');
const panelDiag = $('panel-diag');
const panelCheck = $('panel-check');
const panelWires = $('panel-wires');
const panelRef = $('panel-ref');
const wiresTabCount = $('wires-count');
const statusColor = $('status-color');
const statusPending = $('status-pending');
const statusCount = $('status-count');
const timerEl = $('timer');
const canvasFrame = $('canvas-frame');
const tooltip = $('tooltip');
const faultBanner = $('fault-banner');
const toastStack = $('toast-stack');
const modal = $('modal');
const modalCard = modal.querySelector('.modal-card');
const modalIcon = $('modal-icon');
const modalTitle = $('modal-title');
const modalBody = $('modal-body');
const modalCancel = $('modal-cancel');
const modalConfirm = $('modal-confirm');
const refLightbox = $('ref-lightbox');
const refLightboxTitle = $('ref-lightbox-title');
const refLightboxStage = $('ref-lightbox-stage');
const refLightboxCanvas = $('ref-lightbox-canvas');
const refZoomLabel = $('ref-zoom-label');

/* ------------------------------------------------------------------ */
/* 运行时状态                                                          */
/* ------------------------------------------------------------------ */
const state = {
  version: 1,
  mode: 'learning',              // learning | exam
  taskId: 'k31-04',
  selectedColor: 'L1',
  wiresByTask: Object.fromEntries(TASKS.map(t => [t.id, []])),
  showRef: false,
  sideTab: 'task',               // task | diag | check | wires | ref
  sideCollapsed: false,          // 右侧信息面板是否收起（收起后画布占满整行）
  // 以下为运行时状态，不持久化
  devices: createDefaultDevices(false),
  sim: null,
  fault: null,
  selectedWireId: null,
  pendingTerminal: null,
  hoverTerminal: null,
  checkResult: null,             // { result, elapsed, at }
  checkExpanded: false,
};

const deviceEls = { breakers: {}, kms: {}, relay: null, buttons: {}, meters: {}, motor: null };
const undoStacks = new Map(TASKS.map(t => [t.id, []]));
const redoStacks = new Map(TASKS.map(t => [t.id, []]));
const refRouteCache = new Map();

let wireSeq = 1;
let userRouter = null;
let routeMap = new Map();
let timerSeconds = 0;
let timerHandle = null;
let activePointerButton = null;
let frPressTimer = null;
let modalConfirmHandler = null;
let modalLastFocus = null;
const tripTimers = { QF1: null, QF2: null, QF3: null, QF4: null, QF5: null };
const openModalEls = {};
// 参考图纸灯箱视图（不持久化）：z 为缩放倍率，x/y 为图纸左上角在舞台内的像素偏移
const refView = { id: null, w: 0, h: 0, z: 1, fitZ: 1, x: 0, y: 0, open: false };
let refLastFocus = null;
let refDragging = null;

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function wireKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
function cloneWires(wires) { return (wires || []).map(w => ({ id: w.id, from: w.from, to: w.to, color: w.color })); }
function currentTask() { return getTask(state.taskId); }
function currentWires() { return state.wiresByTask[state.taskId] || []; }
function newWireId() { return 'w' + (wireSeq++); }
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60), r = s % 60;
  if (m >= 60) { const h = Math.floor(m / 60); return h + ':' + String(m % 60).padStart(2, '0') + ':' + String(r).padStart(2, '0'); }
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}
function isExam() { return state.mode === 'exam'; }
// 当前科目布局：applyLayout 把下列全局变量指向 currentTask().layout（所有渲染/布线/仿真都读这些变量）
let BOARD = null, TERMINAL_LIST = [], TERMINALS = {}, OBSTACLES = [], COMPONENT_BY_ID = {};
function currentLayout() { return currentTask().layout; }
function applyLayout() {
  const L = currentLayout();
  BOARD = L.board; TERMINAL_LIST = L.terminalList; TERMINALS = L.terminals; OBSTACLES = L.obstacles; COMPONENT_BY_ID = L.componentById;
}
function makeRouter() {
  return new Router({ width: BOARD.width, height: BOARD.height, step: BOARD.grid, stub: 24, clearance: 6, margin: 8, obstacles: OBSTACLES, terminals: TERMINALS });
}

/* ------------------------------------------------------------------ */
/* 画布视图：缩放 / 平移                                               */
/* 做法：只改 #board 的 viewBox，不挪动任何 SVG 节点；端子命中仍走 DOM 事件、 */
/* 坐标换算仍由浏览器按 SVG 用户坐标系完成，所以缩放平移后点击 0 偏移。      */
/* ------------------------------------------------------------------ */
const BOARD_ZOOM_MIN = 0.8;
const BOARD_ZOOM_MAX = 2.5;
const BOARD_ZOOM_STEP = 1.25;
// z：相对「适配一屏」的倍率；cx / cy：当前视口中心在画板坐标系中的位置
const boardView = { z: 1, cx: 0, cy: 0 };
let boardViewReady = false;
let boardBase = { x: 0, y: 0, w: 2000, h: 1500, cx: 1000, cy: 750, x0: 0, y0: 0, x1: 2000, y1: 1500 };
let boardPan = null;             // { pointerId, button, startX, startY, lastX, lastY, moved }
let spaceHeld = false;           // 空格按下：空格 + 左键拖拽平移
let suppressBoardClickUntil = 0; // 平移结束后抑制一次 click，避免松手时误接线 / 误选
let suppressBoardCtxUntil = 0;   // 右键拖拽平移结束后抑制一次 contextmenu，避免误删导线

function isNarrowBoardLayout() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1100px)').matches;
}
// 画板可见内容区（fitCrop 用于裁掉顶部标题条 / 底部多余留白，让默认适配一屏的比例更大）
function boardContentRect() {
  const L = currentLayout();
  const crop = (L && L.fitCrop) || {};
  const top = clamp(Number(crop.top) || 0, 0, BOARD.height / 2);
  const bottom = clamp(Number(crop.bottom) || 0, 0, BOARD.height / 2 - top);
  return { x0: 0, y0: top, x1: BOARD.width, y1: BOARD.height - bottom };
}
// 基准视口：桌面端把内容区按画布帧宽高比「包含」居中；单列布局（≤1100px）保持内容区自身宽高比，
// 这样缩放只改变取景范围，SVG 高度（width:100%; height:auto）不会跳动。
function computeBoardBase() {
  const c = boardContentRect();
  const cw = c.x1 - c.x0, ch = c.y1 - c.y0;
  const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2;
  let vw = cw, vh = ch;
  if (!isNarrowBoardLayout()) {
    const fw = canvasFrame.clientWidth, fh = canvasFrame.clientHeight;
    if (fw > 0 && fh > 0) {
      const ar = fw / fh;
      if (cw / ch < ar) vw = ch * ar; else vh = cw / ar;
    }
  }
  return { x: mx - vw / 2, y: my - vh / 2, w: vw, h: vh, cx: mx, cy: my, x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 };
}
function clampBoardCenter() {
  const x0 = boardBase.x0, x1 = boardBase.x1, y0 = boardBase.y0, y1 = boardBase.y1;
  const vw = boardBase.w / boardView.z, vh = boardBase.h / boardView.z;
  const cx0 = (x0 + x1) / 2, cy0 = (y0 + y1) / 2;
  // 适配一屏（≤100%）始终居中；放大后只要求视口中心仍在内容区内，
  // 允许视口向内容边缘外适当延伸——这样以光标为中心缩放时，任何内容点（含边缘端子）缩放前后都保持不动
  if (boardView.z <= 1 + 1e-6) { boardView.cx = cx0; boardView.cy = cy0; return; }
  boardView.cx = clamp(boardView.cx, x0, x1);
  boardView.cy = clamp(boardView.cy, y0, y1);
}
function updateZoomLabel() {
  const pct = Math.round(boardView.z * 100);
  if (zoomLabel) zoomLabel.textContent = pct + '%';
  if (btnZoomOut) btnZoomOut.disabled = boardView.z <= BOARD_ZOOM_MIN + 0.001;
  if (btnZoomIn) btnZoomIn.disabled = boardView.z >= BOARD_ZOOM_MAX - 0.001;
}
function renderBoardView() {
  if (!BOARD) return;
  clampBoardCenter();
  const vw = boardBase.w / boardView.z, vh = boardBase.h / boardView.z;
  const vx = boardView.cx - vw / 2, vy = boardView.cy - vh / 2;
  boardEl.setAttribute('viewBox', vx.toFixed(2) + ' ' + vy.toFixed(2) + ' ' + vw.toFixed(2) + ' ' + vh.toFixed(2));
  updateZoomLabel();
}
// reset=true 时回到「适配一屏」（100%）；否则保留当前倍率与中心，仅按新尺寸重算基准视口
function syncBoardView(reset = false) {
  if (!BOARD) return;
  boardBase = computeBoardBase();
  if (reset || !boardViewReady) {
    boardView.z = 1; boardView.cx = boardBase.cx; boardView.cy = boardBase.cy; boardViewReady = true;
  }
  renderBoardView();
}
function resetBoardView() {
  boardView.z = 1; boardView.cx = boardBase.cx; boardView.cy = boardBase.cy;
  renderBoardView();
}
// 客户端坐标 → 画板坐标（SVG 用户坐标系，缩放 / 平移后自动 0 偏移）
function clientToBoard(clientX, clientY) {
  const ctm = boardEl.getScreenCTM ? boardEl.getScreenCTM() : null;
  if (!ctm) return null;
  try {
    const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: pt.x, y: pt.y };
  } catch (err) { return null; }
}
function boardScale() {
  const ctm = boardEl.getScreenCTM ? boardEl.getScreenCTM() : null;
  const s = ctm && ctm.a ? ctm.a : 1;
  return s > 0 ? s : 1;
}
// 以视口内某客户端点为中心缩放：缩放前后该点下的画板坐标保持不变
function zoomBoardAt(factor, clientX, clientY) {
  if (!BOARD) return;
  const z0 = boardView.z;
  const z1 = clamp(z0 * factor, BOARD_ZOOM_MIN, BOARD_ZOOM_MAX);
  if (Math.abs(z1 - z0) < 1e-4) { updateZoomLabel(); return; }
  const anchor = (clientX == null || clientY == null) ? null : clientToBoard(clientX, clientY);
  if (anchor) {
    boardView.cx = anchor.x - (anchor.x - boardView.cx) * (z0 / z1);
    boardView.cy = anchor.y - (anchor.y - boardView.cy) * (z0 / z1);
  } else {
    boardView.cx = boardBase.cx + (boardView.cx - boardBase.cx) * (z0 / z1);
    boardView.cy = boardBase.cy + (boardView.cy - boardBase.cy) * (z0 / z1);
  }
  boardView.z = z1;
  renderBoardView();
}
function zoomBoardCenter(factor) {
  zoomBoardAt(factor, null, null);
}
// 按屏幕像素平移（拖拽方向与内容移动方向一致）
function panBoardByPx(dx, dy) {
  if (!BOARD) return;
  const s = boardScale();
  boardView.cx -= dx / s;
  boardView.cy -= dy / s;
  renderBoardView();
}
function onBoardWheel(e) {
  if (refView.open || !modal.hidden) return;
  if (e.target && e.target.closest && e.target.closest('.ref-lightbox, .modal-backdrop')) return;
  // 单列布局页面本身纵向滚动：普通滚轮留给页面，仅捏合 / Ctrl+滚轮缩放画布
  if (isNarrowBoardLayout() && !e.ctrlKey) return;
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 100 : 1);
  const delta = clamp(e.deltaY * unit, -240, 240);
  zoomBoardAt(Math.exp(-delta * 0.0018), e.clientX, e.clientY);
}
function isEditableTarget(t) {
  if (!t || !t.closest) return false;
  return !!t.closest('input, textarea, select, button, a, [contenteditable="true"]');
}
function onBoardPointerDown(e) {
  if (refView.open || !modal.hidden || boardPan) return;
  if (e.pointerType === 'touch') return;
  const wantMiddle = e.button === 1;
  const wantRight = e.button === 2;
  const wantSpaceLeft = e.button === 0 && spaceHeld;
  if (!wantMiddle && !wantRight && !wantSpaceLeft) return;
  if (wantSpaceLeft && isEditableTarget(e.target)) return;
  e.preventDefault();
  boardPan = { pointerId: e.pointerId, button: e.button, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
  clearHover();
  canvasFrame.classList.add('is-panning');
  try { if (canvasFrame.setPointerCapture) canvasFrame.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}
function onBoardPointerMove(e) {
  if (!boardPan || e.pointerId !== boardPan.pointerId) return;
  const dx = e.clientX - boardPan.lastX, dy = e.clientY - boardPan.lastY;
  boardPan.lastX = e.clientX; boardPan.lastY = e.clientY;
  if (!boardPan.moved && Math.hypot(e.clientX - boardPan.startX, e.clientY - boardPan.startY) > 4) boardPan.moved = true;
  if (dx || dy) panBoardByPx(dx, dy);
}
function endBoardPan(e) {
  if (!boardPan) return;
  if (e && e.pointerId != null && e.pointerId !== boardPan.pointerId) return;
  const pan = boardPan;
  boardPan = null;
  canvasFrame.classList.remove('is-panning');
  if (e && e.type === 'pointercancel') pan.moved = true;
  try { if (canvasFrame.releasePointerCapture) canvasFrame.releasePointerCapture(pan.pointerId); } catch (err) { /* ignore */ }
  // 右键：只有「拖动过」才拦截随后的 contextmenu；原地右键仍交给导线删除逻辑
  if (pan.button === 2 && pan.moved) suppressBoardCtxUntil = performance.now() + 600;
  // 空格 + 左键（或任何拖动过的平移）松手后抑制一次 click，避免误触端子接线 / 器件开关
  if (pan.button === 0 || pan.moved) suppressBoardClickUntil = performance.now() + 400;
}
function onBoardClickCapture(e) {
  if (performance.now() < suppressBoardClickUntil) {
    suppressBoardClickUntil = 0;
    e.preventDefault();
    e.stopPropagation();
  }
}
function onBoardContextMenuCapture(e) {
  if (performance.now() < suppressBoardCtxUntil) {
    suppressBoardCtxUntil = 0;
    e.preventDefault();
    e.stopPropagation();
  }
}


/* ------------------------------------------------------------------ */
/* 持久化                                                              */
/* ------------------------------------------------------------------ */
function sanitizeStoredWires(raw, usedIds, seenPairs, T) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const from = String(item.from || ''), to = String(item.to || '');
    if (!T || !T[from] || !T[to] || from === to) continue;
    const key = wireKey(from, to);
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    let id = typeof item.id === 'string' && item.id ? item.id : '';
    if (!id || usedIds.has(id)) id = newWireId();
    usedIds.add(id);
    const color = WIRE_COLOR_BY_KEY[item.color] ? item.color : 'control';
    out.push({ id, from, to, color });
    if (out.length >= 400) break;
  }
  return out;
}

function hydrateState() {
  let parsed = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('[electrician-sim] 读取本地状态失败，使用默认状态。', err);
    parsed = null;
  }
  if (!parsed || typeof parsed !== 'object' || Number(parsed.version) !== 1) return;

  const taskIds = new Set(TASKS.map(t => t.id));
  state.mode = parsed.mode === 'exam' ? 'exam' : 'learning';
  state.taskId = taskIds.has(parsed.taskId) ? parsed.taskId : 'k31-04';
  state.selectedColor = WIRE_COLOR_BY_KEY[parsed.wireColor] ? parsed.wireColor : 'L1';
  state.showRef = state.mode === 'learning' && !!parsed.showRef;
  state.sideCollapsed = !!parsed.sideCollapsed;

  let source = parsed.wiresByTask;
  if (!source || typeof source !== 'object') {
    source = Array.isArray(parsed.wires) ? { [state.taskId]: parsed.wires } : {};
  }

  let maxSuffix = 0;
  for (const list of Object.values(source)) {
    if (!Array.isArray(list)) continue;
    for (const w of list) {
      const m = /^w(\d+)$/.exec(String(w && w.id || ''));
      if (m) maxSuffix = Math.max(maxSuffix, Number(m[1]));
    }
  }
  wireSeq = Math.max(1, Number(parsed.nextId) || 1, maxSuffix + 1);

  const usedIds = new Set();
  for (const t of TASKS) {
    const seenPairs = new Set();
    state.wiresByTask[t.id] = sanitizeStoredWires(source[t.id], usedIds, seenPairs, t.layout.terminals);
  }
}

function saveState() {
  try {
    const payload = {
      version: 1,
      mode: state.mode,
      taskId: state.taskId,
      wireColor: state.selectedColor,
      showRef: state.showRef,
      sideCollapsed: state.sideCollapsed,
      wiresByTask: state.wiresByTask,
      nextId: wireSeq,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('[electrician-sim] 保存本地状态失败。', err);
  }
}

/* ------------------------------------------------------------------ */
/* 自动布线                                                            */
/* ------------------------------------------------------------------ */
function routeWires(wires, router) {
  const items = [];
  for (const w of wires) {
    const a = TERMINALS[w.from], b = TERMINALS[w.to];
    if (!a || !b) continue;
    items.push({ id: w.id, from: a, to: b, fromSide: a.side, toSide: b.side });
  }
  return router.rebuild(items);
}

function recomputeRoutes() {
  userRouter = makeRouter();
  routeMap = routeWires(currentWires(), userRouter);
}

function getRefRoutes(task) {
  if (!refRouteCache.has(task.id)) {
    const L = task.layout;
    const router = new Router({ width: L.board.width, height: L.board.height, step: L.board.grid, stub: 24, clearance: 6, margin: 8, obstacles: L.obstacles, terminals: L.terminals });
    const items = task.refWires.map(w => {
      const a = L.terminals[w.from], b = L.terminals[w.to];
      return { id: w.id, from: a, to: b, fromSide: a.side, toSide: b.side };
    });
    refRouteCache.set(task.id, router.rebuild(items));
  }
  return refRouteCache.get(task.id);
}

/* ------------------------------------------------------------------ */
/* 仿真驱动                                                            */
/* ------------------------------------------------------------------ */
function flashBreaker(id) {
  const el = deviceEls.breakers[id];
  if (!el) return;
  if (tripTimers[id]) clearTimeout(tripTimers[id]);
  el.classList.remove('trip-flash');
  // 强制重排以重新触发动画
  void el.getBoundingClientRect();
  el.classList.add('trip-flash');
  tripTimers[id] = setTimeout(() => { el.classList.remove('trip-flash'); tripTimers[id] = null; }, 1900);
}

function runSimulation(options = {}) {
  const quiet = !!options.quiet;
  const task = currentTask();
  const sim = simulate(state.devices, currentWires(), { referenceWires: task.refWires, layout: task.layout });
  if (sim.shortCircuit) {
    const trippedNew = [];
    for (const qf of sim.tripped) {
      if (deviceEls.breakers[qf] && state.devices[qf].closed) trippedNew.push(qf);
      if (state.devices[qf]) state.devices[qf].closed = false;
    }
    for (const kmId of ['KM1', 'KM2']) if (state.devices[kmId]) state.devices[kmId].energized = false;
    state.sim = sim;
    state.fault = sim.fault;
    if (trippedNew.length) {
      trippedNew.forEach(flashBreaker);
      if (!quiet) {
        const msg = isExam()
          ? '保护动作：断路器已跳闸并弹回 OFF'
          : '短路保护：' + trippedNew.join('、') + ' 已跳闸并弹回 OFF';
        clearToasts();
        toast(msg, 'error', 3600);
      }
    } else if (!quiet) {
      // 无相线短路的接线故障（如零排-地排短接、插座 N/PE 互换）：不跳闸，但必须明确提示
      const msg = isExam()
        ? '接线故障：请排查接线错误'
        : '接线故障：' + ((sim.fault && sim.fault.label) || '接线错误') + '，请查看故障提示';
      clearToasts();
      toast(msg, 'error', 3600);
    }
  } else {
    state.sim = sim;
    state.fault = null;
    for (const kmId of ['KM1', 'KM2']) if (state.devices[kmId] && sim.devices && sim.devices[kmId]) state.devices[kmId].energized = !!sim.devices[kmId].energized;
  }
  renderAllDynamic();
}

/* ------------------------------------------------------------------ */
/* 渲染：器件机械状态                                                  */
/* ------------------------------------------------------------------ */
function renderDevices() {
  const d = state.devices, sim = state.sim;
  for (const id of Object.keys(deviceEls.breakers)) {
    const el = deviceEls.breakers[id];
    if (el && d[id]) el.dataset.qfState = d[id].closed ? 'on' : 'off';
  }
  for (const id of Object.keys(deviceEls.kms)) {
    const el = deviceEls.kms[id];
    const on = !!(sim && sim.devices && sim.devices[id] && sim.devices[id].energized);
    if (el) el.dataset.energized = on ? 'true' : 'false';
  }
  if (deviceEls.relay) deviceEls.relay.dataset.frState = d.FR.tripped ? 'tripped' : 'normal';
  for (const id of Object.keys(deviceEls.buttons)) {
    const el = deviceEls.buttons[id];
    if (el && d[id]) el.dataset.pressed = d[id].pressed ? 'true' : 'false';
  }
  // 电流表：读数来自 sim.meters（TA 二次侧闭合 + 电机运行 → 约 1.15 A，否则 0.00 A）
  for (const id of ['A1', 'A2', 'A3']) {
    const el = deviceEls.meters[id];
    if (!el) continue;
    const raw = sim && sim.meters ? Number(sim.meters[id]) : 0;
    const reading = Number.isFinite(raw) && raw > 0 ? raw : 0;
    el.dataset.live = reading > 0 ? 'true' : 'false';
    const readout = el.querySelector('.ammeter-readout');
    if (readout) readout.textContent = reading.toFixed(2) + ' A';
    const needle = el.querySelector('.meter-needle');
    if (needle) needle.style.transform = 'rotate(' + (-62 + clamp(reading / 5, 0, 1) * 110).toFixed(1) + 'deg)';
  }
  if (deviceEls.motor) {
    let motorState = 'stopped';
    let direction = 'stopped';
    if (sim && sim.motor) {
      direction = sim.motor.direction || 'stopped';
      if (sim.motor.running) motorState = sim.motor.direction === 'reverse' ? 'reverse' : 'forward';
      else if (sim.motor.phaseLoss) motorState = 'phase-loss';
    }
    deviceEls.motor.dataset.motorState = motorState;
    deviceEls.motor.dataset.direction = direction;
    const statusText = deviceEls.motor.querySelector('.motor-status-text');
    if (statusText) {
      statusText.textContent = motorState === 'forward' ? '运行 · 正转'
        : motorState === 'reverse' ? '运行 · 反转'
        : motorState === 'phase-loss' ? '停转 · 缺相'
        : '停转 · 待机';
    }
  }
  // 单相科开关：S3 单控通断；S1 / S2 双控位置（位置 1 / 位置 2）
  layerComponents.querySelectorAll('.switch-toggle').forEach(el => {
    const id = el.dataset.switch;
    const txt = el.querySelector('.switch-pos-text');
    if (id === 'S3') {
      const closed = !!(d.S3 && d.S3.closed);
      el.dataset.closed = closed ? 'true' : 'false';
      el.dataset.position = closed ? '1' : '2';
      if (txt) txt.textContent = closed ? '闭合' : '断开';
    } else if (d[id] && typeof d[id].pos === 'number') {
      el.dataset.position = String(d[id].pos);
      el.dataset.closed = 'true';
      if (txt) txt.textContent = '位置 ' + d[id].pos;
    }
  });
  // 负载状态：灯泡 EL / 灯管 TUBE / 镇流器 BALLAST / 插座 XS / 电涌保护器 SPD
  const loads = sim && sim.loads;
  if (loads) {
    const lampEl = layerComponents.querySelector('.lamp[data-comp="LAMP"]');
    if (lampEl) lampEl.dataset.lit = loads.lamp && loads.lamp.lit ? 'true' : 'false';
    const tubeEl = layerComponents.querySelector('.tube[data-comp="TUBE"]');
    if (tubeEl) tubeEl.dataset.lit = loads.tube && loads.tube.lit ? 'true' : 'false';
    const ballastEl = layerComponents.querySelector('.ballast[data-comp="BALLAST"]');
    if (ballastEl) ballastEl.dataset.live = loads.ballast && loads.ballast.live ? 'true' : 'false';
    const socketEl = layerComponents.querySelector('.socket[data-comp="XS"]');
    if (socketEl) {
      socketEl.dataset.live = loads.socket && loads.socket.live ? 'true' : 'false';
      socketEl.dataset.peOk = loads.socket && loads.socket.peOk ? 'true' : 'false';
    }
    const spdEl = layerComponents.querySelector('.spd[data-comp="SPD"]');
    if (spdEl) spdEl.dataset.live = loads.spd && loads.spd.live ? 'true' : 'false';
  }
}

/* ------------------------------------------------------------------ */
/* 渲染：导线、参考线、预览、浮层                                      */
/* ------------------------------------------------------------------ */
/** 把正交折线拆成水平/垂直线段（坐标归一化，便于求交） */
function wireSegments(points) {
  const segs = [];
  if (!points) return segs;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (a.y === b.y && a.x !== b.x) segs.push({ o: 'h', y: a.y, x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x) });
    else if (a.x === b.x && a.y !== b.y) segs.push({ o: 'v', x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) });
  }
  return segs;
}

/** 上层导线在本线内部与下层导线的正交交叉处，加一小段浅色底衬（跨线桥 halo） */
function jumpHaloPaths(points, lowerSegLists) {
  const mine = wireSegments(points);
  const halos = [];
  const eps = 0.5, half = 7.5;
  for (const list of lowerSegLists) {
    for (const s of mine) {
      for (const t of list) {
        if (s.o === t.o) continue;
        const h = s.o === 'h' ? s : t;
        const v = s.o === 'v' ? s : t;
        const x = v.x, y = h.y;
        // 只处理两条线的内部交叉点，T 形端点不算跨线
        if (x <= h.x1 + eps || x >= h.x2 - eps || y <= v.y1 + eps || y >= v.y2 - eps) continue;
        const key = x + ',' + y;
        if (halos.some(q => q.key === key)) continue;
        const d = s.o === 'h'
          ? 'M ' + (x - half) + ' ' + y + ' L ' + (x + half) + ' ' + y
          : 'M ' + x + ' ' + (y - half) + ' L ' + x + ' ' + (y + half);
        halos.push({ key, d });
      }
    }
  }
  return halos.map(q => q.d);
}

function renderWiresLayer() {
  const wires = currentWires();
  if (!wires.length) { layerWires.innerHTML = ''; return; }
  const live = new Set(!isExam() && state.sim ? state.sim.liveWireIds : []);
  // DOM 顺序即层叠顺序：后画的线在上层；上层线在交叉点画浅色底衬，遮住下层线
  const lowerSegLists = [];
  layerWires.innerHTML = wires.map((w) => {
    const r = routeMap.get(w.id);
    const d = r ? pointsToPath(r.points) : '';
    const segs = r ? wireSegments(r.points) : [];
    const halos = segs.length ? jumpHaloPaths(r.points, lowerSegLists) : [];
    if (segs.length) lowerSegLists.push(segs);
    const c = WIRE_COLOR_BY_KEY[w.color] || WIRE_COLOR_BY_KEY.control;
    const selected = w.id === state.selectedWireId;
    const isLive = live.has(w.id);
    const cls = 'wire' + (isLive ? ' is-live' : '') + (selected ? ' is-selected' : '');
    return '<g class="' + cls + '" data-wire-id="' + esc(w.id) + '">'
      + (selected ? '<path class="wire-select-halo" d="' + d + '"/>' : '')
      + halos.map(hd => '<path class="wire-jump-halo" d="' + hd + '"/>').join('')
      + '<path class="wire-casing" d="' + d + '"/>'
      + (isLive ? '<path class="wire-glow" d="' + d + '" stroke="' + c.glow + '"/>' : '')
      + '<path class="wire-core" d="' + d + '" stroke="' + c.stroke + '"/>'
      + (c.second ? '<path class="wire-pe-y" d="' + d + '" stroke="' + c.second + '" stroke-dasharray="5 5"/>' : '')
      + '<path class="wire-hit" d="' + d + '" data-wire-id="' + esc(w.id) + '"/>'
      + '</g>';
  }).join('');
}

function renderReferenceLayer() {
  if (isExam() || !state.showRef) { layerRef.innerHTML = ''; return; }
  const task = currentTask();
  const refMap = getRefRoutes(task);
  layerRef.innerHTML = task.refWires.map((w) => {
    const r = refMap.get(w.id);
    if (!r) return '';
    const d = pointsToPath(r.points);
    const c = WIRE_COLOR_BY_KEY[w.color] || WIRE_COLOR_BY_KEY.control;
    return '<g class="wire-ref ref-wire" data-ref-id="' + esc(w.id) + '">'
      + '<path class="ref-core" d="' + d + '" stroke="' + c.stroke + '" stroke-dasharray="' + (c.second ? '7 6' : '7 6') + '"/>'
      + (c.second ? '<path class="ref-pe-y" d="' + d + '" stroke="' + c.second + '" stroke-dasharray="2 11"/>' : '')
      + '</g>';
  }).join('');
}

function getFaultPoints(fault) {
  const pts = [];
  const seen = new Set();
  if (!fault) return pts;
  const pairs = (fault.wirePairs && fault.wirePairs.length) ? fault.wirePairs : (fault.wireIds || []).map(id => ({ id }));
  for (const wp of pairs.slice(0, 2)) {
    const r = routeMap.get(wp.id);
    if (r && r.points && r.points.length) {
      const m = midpointOfPolyline(r.points);
      const key = Math.round(m.x / 12) + '-' + Math.round(m.y / 12);
      if (!seen.has(key)) { seen.add(key); pts.push(m); }
    }
  }
  if (!pts.length && Array.isArray(fault.terminals) && fault.terminals.length) {
    const coords = [...new Set(fault.terminals)].map(id => TERMINALS[id]).filter(Boolean);
    if (coords.length) {
      pts.push({
        x: coords.reduce((s, p) => s + p.x, 0) / coords.length,
        y: coords.reduce((s, p) => s + p.y, 0) / coords.length,
      });
    }
  }
  return pts.slice(0, 2);
}

function renderOverlay() {
  let html = '';
  const sim = state.sim;

  // 学习模式：端子电位光晕
  if (!isExam() && sim && sim.nodePotentials && !sim.shortCircuit) {
    for (const t of TERMINAL_LIST) {
      const pot = sim.nodePotentials[t.id];
      if (!pot || !pot.live || !pot.phase) continue;
      if (pot.sources && pot.sources.length > 1) continue;
      const col = PHASE_COLOR[pot.phase];
      if (!col) continue;
      html += '<circle class="pot-halo" cx="' + t.x + '" cy="' + t.y + '" r="12.5" fill="none" stroke="' + col + '" stroke-width="1.9" opacity="0.78"/>';
    }
  }

  // 接线起点
  if (state.pendingTerminal && TERMINALS[state.pendingTerminal]) {
    const t = TERMINALS[state.pendingTerminal];
    html += '<g class="pending-terminal" data-pending="' + esc(t.id) + '">'
      + '<circle class="pending-ring" cx="' + t.x + '" cy="' + t.y + '" r="14"/>'
      + '<circle class="pending-core" cx="' + t.x + '" cy="' + t.y + '" r="4.6"/>'
      + '</g>';
  }

  // 短路故障点红圈：考场模式下，非跳闸类接线故障在点击「检查接线」前不落点定位到故障导线（避免直接泄题）；
  // 实时短路跳闸属于器件机械反馈，照常标出；检查后再改动接线会清空 checkResult，红圈随之隐藏
  const examFaultPending = isExam() && state.fault && !state.fault.trip
    && !(state.checkResult && state.checkResult.wireSig === wiresSignature(currentWires()));
  if (state.fault && !examFaultPending) {
    const label = isExam() ? (state.fault.trip ? '短路跳闸' : '接线故障') : (state.fault.label || '短路');
    const pts = getFaultPoints(state.fault);
    for (const p of pts) {
      const py = clamp(p.y, 34, BOARD.height - 70);
      const px = clamp(p.x, 28, BOARD.width - 28);
      const tx = clamp(px, 62, BOARD.width - 62);
      const labelBelow = py < 112;
      const ly = labelBelow ? py + 52 : py - 42;
      const w = label.length * 12 + 22;
      html += '<g class="fault-marker">'
        + '<g transform="translate(' + px + ',' + py + ')">'
        + '<circle class="fault-ring" r="21"/><path class="fault-cross" d="M -9 -9 L 9 9 M 9 -9 L -9 9"/>'
        + '</g>'
        + '<g transform="translate(' + tx + ',' + ly + ')">'
        + '<rect class="fault-label-bg" x="' + (-w / 2) + '" y="-10" width="' + w + '" height="20" rx="6"/>'
        + '<text class="fault-label" x="0" y="4" text-anchor="middle">' + esc(label) + '</text>'
        + '</g>'
        + '</g>';
    }
  }
  layerOverlay.innerHTML = html;
}

function renderFaultBanner() {
  if (!state.fault) {
    faultBanner.hidden = true;
    faultBanner.innerHTML = '';
    return;
  }
  faultBanner.hidden = false;
  if (isExam()) {
    faultBanner.innerHTML = state.fault.trip
      ? '<span class="fb-icon">!</span><span><strong>短路跳闸</strong>：保护断路器已跳闸并弹回 OFF，请排查短接线后重新合闸。</span>'
      : '<span class="fb-icon">!</span><span><strong>接线故障</strong>：检测到接线故障，请自行排查后重新验证。</span>';
  } else {
    faultBanner.innerHTML = '<span class="fb-icon">!</span><span>' + esc(state.fault.message) + '</span>';
  }
}

function renderPreview() {
  if (!state.pendingTerminal || !TERMINALS[state.pendingTerminal]) { layerPreview.innerHTML = ''; return; }
  const a = TERMINALS[state.pendingTerminal];
  const b = state.hoverTerminal && state.hoverTerminal !== state.pendingTerminal ? TERMINALS[state.hoverTerminal] : null;
  if (!b || !userRouter) { layerPreview.innerHTML = ''; return; }
  let r = null;
  try {
    r = userRouter.route(a, b, { fromSide: a.side, toSide: b.side, stub: 24, register: false });
  } catch (err) {
    console.warn('[electrician-sim] 预览布线失败。', err);
  }
  if (!r || !r.points || !r.points.length) { layerPreview.innerHTML = ''; return; }
  const d = pointsToPath(r.points);
  const c = WIRE_COLOR_BY_KEY[state.selectedColor] || WIRE_COLOR_BY_KEY.L1;
  layerPreview.innerHTML = '<path id="preview-wire" d="' + d + '" stroke="' + c.stroke + '"/>'
    + (c.second ? '<path class="preview-pe" d="' + d + '" fill="none" stroke="' + c.second + '" stroke-width="2.2" stroke-dasharray="4 7" stroke-linecap="round" stroke-linejoin="round" opacity="0.82"/>' : '')
    + '<circle id="preview-dot" cx="' + b.x + '" cy="' + b.y + '" r="5" fill="' + c.stroke + '" stroke="#fff" stroke-width="1.6"/>';
}

/* ------------------------------------------------------------------ */
/* 悬停提示                                                            */
/* ------------------------------------------------------------------ */
let lastHoverPos = { clientX: 0, clientY: 0 };

function hideTooltipOnly() {
  tooltip.hidden = true;
  tooltip.innerHTML = '';
  tooltip.dataset.tid = '';
}

function clearHover() {
  if (state.hoverTerminal !== null) {
    state.hoverTerminal = null;
    renderPreview();
  }
  hideTooltipOnly();
}

function showTooltipFor(id, evt) {
  if (isExam()) { hideTooltipOnly(); return; }
  const t = TERMINALS[id];
  if (!t) return;
  const pot = state.sim && state.sim.nodePotentials ? state.sim.nodePotentials[id] : null;
  let potText = '';
  if (state.sim && state.sim.shortCircuit) {
    potText = '<div class="tt-ref">当前电位：<b>短路保护中</b>（检查下方故障说明）</div>';
  } else if (pot) {
    const names = (pot.sources || []).map(s => SOURCE_NAMES[s] || s);
    potText = '<div class="tt-ref">当前电位：<b>' + esc(names.length ? names.join(' / ') : '未接电源') + '</b></div>';
  }
  const task = currentTask();
  const links = task.refWires.filter(w => w.from === id || w.to === id);
  let refText;
  if (!links.length) refText = '参考接线中不接此端子';
  else {
    const shown = links.slice(0, 3).map(w => {
      const other = w.from === id ? w.to : w.from;
      const color = WIRE_COLOR_BY_KEY[w.color]?.short || w.color;
      return '<b>' + esc(other) + '</b>（' + esc(color) + '）';
    }).join('、');
    refText = '参考接线 → ' + shown + (links.length > 3 ? ' 等 ' + links.length + ' 根' : '');
  }
  const kind = t.kind || 'terminal';
  tooltip.innerHTML = '<div class="tt-head"><span class="tt-title">' + esc(t.comp + ':' + t.port) + '</span>'
    + '<span class="tt-kind kind-' + esc(kind) + '">' + esc(kindLabel(kind)) + '</span></div>'
    + '<div class="tt-name">' + esc(t.name) + '</div>'
    + '<div class="tt-desc">' + esc(t.desc) + '</div>'
    + potText
    + '<div class="tt-ref">' + refText + '</div>';
  tooltip.hidden = false;
  const frameRect = canvasFrame.getBoundingClientRect();
  const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
  let x = evt.clientX - frameRect.left + 16;
  let y = evt.clientY - frameRect.top + 16;
  if (x + tw > canvasFrame.clientWidth - 8) x = evt.clientX - frameRect.left - tw - 14;
  if (y + th > canvasFrame.clientHeight - 8) y = evt.clientY - frameRect.top - th - 14;
  tooltip.style.left = clamp(x, 8, Math.max(8, canvasFrame.clientWidth - tw - 8)) + 'px';
  tooltip.style.top = clamp(y, 8, Math.max(8, canvasFrame.clientHeight - th - 8)) + 'px';
}

// 状态变化（接线、按钮、跳闸等）后，若 tooltip 仍显示则用同一悬停位置刷新内容
function refreshTooltipIfVisible() {
  if (tooltip.hidden || isExam()) return;
  const id = state.hoverTerminal;
  if (!id || !TERMINALS[id]) return;
  tooltip.dataset.tid = id;
  showTooltipFor(id, lastHoverPos);
}

/* ------------------------------------------------------------------ */
/* 侧栏渲染                                                            */
/* ------------------------------------------------------------------ */
// 顶栏单行胶囊只显示短标题；完整题目与副标题放在 title 悬停提示和右侧任务说明面板中
const TASK_SHORT_TITLES = {
  'k31-01': '低压配电箱',
  'k31-02': '电能表照明电路',
  'k31-03': '单向连续运转',
  'k31-04': '带互感器电动机',
  'k31-05': '正反转运行',
};

function renderTaskTabs() {
  taskTabs.innerHTML = TASKS.map(t => {
    const shortTitle = TASK_SHORT_TITLES[t.id] || t.title;
    const tip = t.badge + ' ' + t.title + (t.subtitle ? ' — ' + t.subtitle : '');
    return '<button type="button" class="task-tab" role="tab" data-task="' + t.id + '" aria-selected="' + (t.id === state.taskId ? 'true' : 'false') + '" tabindex="' + (t.id === state.taskId ? '0' : '-1') + '" title="' + esc(tip) + '">'
      + '<span class="task-num">' + esc(t.badge) + '</span>'
      + '<span class="task-name">' + esc(shortTitle) + '</span>'
      + '</button>';
  }).join('');
}

function updateTaskTabsState() {
  let activeTab = null;
  taskTabs.querySelectorAll('.task-tab').forEach(btn => {
    const on = btn.dataset.task === state.taskId;
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
    if (on) activeTab = btn;
  });
  // 隐藏原生滚动条后，切换科目时把当前胶囊滚入可视区（仅横向最近滚动）
  if (activeTab && typeof activeTab.scrollIntoView === 'function') {
    try { activeTab.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (err) { /* ignore */ }
  }
}

function buildPalette() {
  palette.innerHTML = WIRE_COLORS.map(c => {
    const dot = c.second
      ? '<span class="swatch-dot is-pe" aria-hidden="true"></span>'
      : '<span class="swatch-dot" style="background:' + c.stroke + '" aria-hidden="true"></span>';
    const keyText = c.key === 'control' ? 'CTRL' : c.key;
    return '<button type="button" class="color-swatch" data-color="' + c.key + '" aria-pressed="false" title="' + esc(c.label) + '">'
      + dot + '<span class="swatch-label">' + esc(c.short) + '</span><span class="swatch-key">' + esc(keyText) + '</span></button>';
  }).join('');
}

function renderPalette() {
  palette.querySelectorAll('.color-swatch').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.color === state.selectedColor ? 'true' : 'false');
  });
}

function renderModeUI() {
  appEl.dataset.mode = state.mode;
  modeSwitch.querySelectorAll('.mode-btn').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.mode === state.mode ? 'true' : 'false');
  });
  if (isExam()) {
    modeHint.innerHTML = '<strong>考场模式</strong> · 说明与诊断已关闭，仅保留机械反馈';
    modeHint.title = '考场模式：悬停说明、带电高亮与实时诊断已关闭，仅保留器件机械反馈；检查结果默认折叠';
  } else {
    modeHint.innerHTML = '<strong>学习模式</strong> · 悬停看端子说明 · 带电发光 · 实时诊断';
    modeHint.title = '学习模式：悬停端子看说明、带电导线发光、诊断具体到端子与线色';
  }
  btnAuto.disabled = isExam();
  btnRef.disabled = isExam();
  btnAuto.title = isExam() ? '考场模式已禁用一键自动接好' : '一键按标准参考接线接好并合闸演示';
  btnRef.title = isExam() ? '考场模式已禁用参考接线' : '在学习模式显示/隐藏半透明虚线参考接线';
  btnRef.setAttribute('aria-pressed', !isExam() && state.showRef ? 'true' : 'false');
}

function legendChips() {
  return '<div class="legend-row">' + WIRE_COLORS.map(c => {
    const dot = c.second
      ? '<span class="legend-dot" style="background:linear-gradient(135deg,#2f9e44 0 36%,#f0c020 36% 64%,#2f9e44 64% 100%)"></span>'
      : '<span class="legend-dot" style="background:' + c.stroke + '"></span>';
    return '<span class="legend-chip">' + dot + esc(c.label) + '</span>';
  }).join('') + '</div>';
}

function renderTaskPanel() {
  const t = currentTask();
  if (isExam()) {
    panelTask.innerHTML =
      '<div class="panel-badge-row"><span class="badge badge-amber">考场模式</span><span class="badge badge-blue">' + esc(t.badge) + '</span><span class="badge badge-gray">' + esc(t.difficulty) + '</span><span class="badge badge-gray">' + esc(t.duration) + '</span></div>'
      + '<h2 class="panel-title">' + esc(t.title) + '</h2>'
      + '<p class="panel-sub">' + esc(t.summary) + '</p>'
      + '<div class="exam-note"><strong>考场模式要求</strong>仅显示题目要求。端子悬停说明、带电高亮、实时诊断与参考接线均已关闭；短路时只保留机械跳闸与简短提示；「检查接线」只给出分数与扣分项统计，具体错误端子明细在检查前锁定、检查后需手动点「查看明细」才展开，检查后一旦改动接线立即重新锁定。</div>'
      + '<div class="section-title teal">可用操作</div>'
      + '<div class="info-card"><strong>接线：</strong>选线色 → 点击起点端子 → 点击终点端子。<br><strong>器件：</strong>' + esc(t.controls) + '<br><strong>检查：</strong>完成接线后点击右上角「检查接线」。</div>';
    return;
  }
  panelTask.innerHTML =
    '<div class="panel-badge-row"><span class="badge badge-blue">' + esc(t.badge) + '</span><span class="badge badge-teal">' + esc(t.difficulty) + '</span><span class="badge badge-gray">' + esc(t.duration) + '</span></div>'
    + '<h2 class="panel-title">' + esc(t.title) + '</h2>'
    + '<p class="panel-sub">' + esc(t.summary) + '</p>'
    + '<div class="section-title">操作步骤</div>'
    + '<ol class="steps-list">' + t.steps.map((s, i) => '<li><span class="step-no">' + (i + 1) + '</span><span>' + esc(s) + '</span></li>').join('') + '</ol>'
    + '<div class="section-title teal">接线要点</div>'
    + '<ul class="keypoints">' + t.keyPoints.map(k => '<li>' + esc(k) + '</li>').join('') + '</ul>'
    + '<div class="section-title amber">线色规范</div>'
    + '<div class="info-card">' + esc(t.colorRule) + legendChips() + '</div>'
    + '<div class="section-title">评分</div>'
    + '<div class="info-card">拓扑 80 分 + 线色 20 分。每处缺失/多余连接扣 5 分，每根重复并联导线扣 5 分；线色 20 分按正确接线且线色正确的参考线条数加权（round(20 × 正确条数 ÷ 参考总条数)），每根错色再扣 5 分；各项扣至 0 分为止。存在相间/相-零/相-保护线短路或零地混接（PE 与 N 短接、互换）时本次检查 0 分。</div>';
}

function msgClass(text) {
  if (/短路|缺相|过压|严禁|混接/.test(text)) return 'msg-danger';
  if (/尚未得电|没有接|未取得|不转|OFF|脱扣|没有导线|没有接|不接|欠压|回线|竞态/.test(text)) return 'msg-warn';
  if (/形成|吸合：|点亮|三相齐全|已合闸|恢复闭合/.test(text)) return 'msg-ok';
  return '';
}

function renderDiagPanel() {
  if (isExam()) {
    panelDiag.innerHTML =
      '<div class="panel-badge-row"><span class="badge badge-amber">诊断已关闭</span></div>'
      + '<h2 class="panel-title">考场模式</h2>'
      + '<div class="exam-note"><strong>不提供实时教学诊断</strong>带电导线高亮、端子电位、线圈电压、电流表读数文字与逐步说明均已隐藏。请观察器件机械反馈（断路器 ON/OFF、接触器吸合指示、开关位置、指示灯与电机转向等），自行判断电路是否按题目要求工作。</div>'
      + '<div class="section-title amber">可以观察的机械反馈</div>'
      + '<div class="info-card">各断路器的拨柄与 ON/OFF 状态窗、接触器吸合指示舌与主触点窗口、FR 脱扣指示、按钮按压、开关位置、指示灯与插座 / 负载指示、电动机 M 正转 / 反转 / 缺相停转。</div>';
    return;
  }
  const sim = state.sim;
  if (!sim) { panelDiag.innerHTML = '<div class="check-empty">仿真尚未启动。</div>'; return; }
  const task = currentTask();
  const d = state.devices;
  const loads = sim.loads || {};
  const cards = [];
  const addQf = (id, label) => {
    if (!COMPONENT_BY_ID[id] || !d[id] || typeof d[id].closed !== 'boolean') return;
    cards.push({ label: label || (id + ' 断路器'), value: d[id].closed ? 'ON 合闸' : 'OFF 分闸', cls: d[id].closed ? 'is-on' : 'is-off' });
  };
  const addCoil = (id, label) => {
    const c = sim.coils && sim.coils[id];
    if (!c || !COMPONENT_BY_ID[id]) return;
    cards.push({ label: label || (id + ' 线圈'), value: c.active ? c.voltage + 'V ' + (c.type || '') + ' 吸合' : '未吸合', cls: c.active ? 'is-on' : 'is-off' });
  };
  const addCard = (label, value, cls) => cards.push({ label, value, cls });
  const kind = task.layout.kind;
  if (kind === 'motor') {
    addQf('QF1', 'QF1 主回路');
    addCoil('KM1', 'KM1 线圈');
    addCoil('KM2', 'KM2 线圈');
    if (deviceEls.meters.A1) {
      const meters = sim.meters || { A1: 0, A2: 0, A3: 0 };
      const meterVal = 'A1 ' + Number(meters.A1 || 0).toFixed(2) + ' / A2 ' + Number(meters.A2 || 0).toFixed(2) + ' / A3 ' + Number(meters.A3 || 0).toFixed(2) + ' A';
      const meterLive = Number(meters.A1 || 0) > 0 || Number(meters.A2 || 0) > 0 || Number(meters.A3 || 0) > 0;
      addCard('电流表 A1–A3', meterVal, meterLive ? 'is-on' : 'is-off');
    }
    const motorVal = sim.motor.running
      ? (sim.motor.direction === 'forward' ? '正转' : '反转') + ' · ' + Math.abs(sim.motor.rpm) + ' r/min'
      : sim.motor.phaseLoss ? '缺相停转' : '停止';
    addCard('电动机 M', motorVal, sim.motor.running ? 'is-on' : sim.motor.phaseLoss ? 'is-warn' : 'is-off');
  } else if (kind === 'distribution') {
    addQf('QF1', 'QF1 总开关');
    addQf('QF2', 'QF2 厨卫插座');
    addQf('QF3', 'QF3 房间插座');
    addQf('QF4', 'QF4 照明 1');
    addQf('QF5', 'QF5 照明 2');
    const spd = loads.spd || {};
    addCard('电涌保护器 SPD', spd.live ? '得电 ' + spd.voltage + 'V ' + (spd.type || '') : '未得电', spd.live ? 'is-on' : 'is-off');
    for (const q of ['QF2', 'QF3']) {
      const b = (loads.branches && loads.branches[q]) || {};
      addCard(q + ' 出线负载', b.live ? 'L、N 带电 220V' : (b.L || b.N) ? (b.L ? '仅 L 带电，缺 N' : '仅 N 带电，缺 L') : '失电', b.live ? 'is-on' : (b.L || b.N) ? 'is-warn' : 'is-off');
    }
    for (const q of ['QF4', 'QF5']) {
      const b = (loads.branches && loads.branches[q]) || {};
      addCard(q + ' 出线负载', b.live ? 'L 带电' : '失电', b.live ? 'is-on' : 'is-off');
    }
    const np = (sim.nodePotentials && sim.nodePotentials['N:N']) || {};
    const pp = (sim.nodePotentials && sim.nodePotentials['PE:PE']) || {};
    const peOk = !!(pp.sources && pp.sources.includes('PE'));
    addCard('零排 N / 地排 PE', (np.live ? 'N 排带电' : 'N 排未带电') + ' · ' + (peOk ? 'PE 排接地' : 'PE 排未接地') + '（严禁短接）', (np.live && peOk) ? 'is-on' : (np.live || peOk) ? 'is-warn' : 'is-off');
  } else if (kind === 'lighting') {
    addQf('QF1', 'QF1 总开关');
    addQf('QF2', 'QF2 漏电保护器');
    addQf('QF3', 'QF3 照明支路');
    const xs = loads.socket || {};
    addCard('三孔插座 XS', xs.live ? xs.voltage + 'V ' + (xs.type || '') + (xs.peOk ? ' · PE 接地' : ' · PE 未接地') : (xs.peOk ? '失电 · PE 接地' : '失电 · PE 未接地'), xs.live ? (xs.peOk ? 'is-on' : 'is-warn') : 'is-off');
    const lampL = loads.lamp || {};
    addCard('灯泡 EL（S1/S2 双控）', lampL.lit ? '点亮 ' + lampL.voltage + 'V' : '熄灭', lampL.lit ? 'is-on' : 'is-off');
    const tubeL = loads.tube || {}, bal = loads.ballast || {};
    addCard('日光灯管 TUBE / 镇流器', tubeL.lit ? '灯管点亮 ' + tubeL.voltage + 'V · 镇流器得电' : (bal.live ? '镇流器得电，灯管未亮（查锡焊线）' : '灯管熄灭 · 镇流器失电'), tubeL.lit ? 'is-on' : bal.live ? 'is-warn' : 'is-off');
  } else {
    addQf('QF1');
  }
  const msgs = (sim.messages || []).map(m => '<div class="msg-item ' + msgClass(m) + '"><span class="msg-bullet"></span><span>' + esc(m) + '</span></div>').join('');
  let meta;
  if (sim.shortCircuit) meta = '第 ' + sim.iterations + ' 轮迭代 · ' + ((sim.fault && sim.fault.trip) ? '短路保护动作 · 跳闸 ' + sim.tripped.join('、') : '接线故障（零地混接等，不跳闸）');
  else if (sim.oscillation) meta = '第 ' + sim.iterations + '/' + MAX_ITER + ' 轮迭代 · 检测到振荡，已停止';
  else meta = '第 ' + sim.iterations + '/' + MAX_ITER + ' 轮迭代 · ' + (sim.stable ? '状态已稳定' : '达到迭代上限');
  const anyOn = !!(sim.motor.running || (loads.lamp && loads.lamp.lit) || (loads.tube && loads.tube.lit) || (loads.socket && loads.socket.live) || (loads.spd && loads.spd.live));
  const faultTrips = !!(sim.fault && sim.fault.trip);
  const badgeText = sim.shortCircuit ? (faultTrips ? '短路保护' : '接线故障') : anyOn ? (kind === 'motor' ? '电机运行' : '负载得电') : '实时仿真';
  const badgeCls = sim.shortCircuit ? (faultTrips ? 'badge-red' : 'badge-amber') : anyOn ? 'badge-green' : 'badge-blue';
  panelDiag.innerHTML =
    '<div class="panel-badge-row"><span class="badge ' + badgeCls + '">' + badgeText + '</span><span class="badge badge-gray">学习模式</span></div>'
    + '<h2 class="panel-title">实时诊断</h2>'
    + '<p class="panel-sub">状态由图连通性与节点电位实时推导，每个动作都经过线圈—触点迭代。</p>'
    + '<div class="metric-grid">' + cards.map(c => '<div class="metric-card ' + c.cls + '"><div class="metric-label"><span class="metric-dot"></span>' + esc(c.label) + '</div><div class="metric-value">' + esc(c.value) + '</div></div>').join('') + '</div>'
    + '<div class="section-title red">仿真说明</div>'
    + '<div class="msg-list">' + msgs + '</div>'
    + '<div class="sim-meta">' + esc(meta) + '</div>';
}

function errorListHtml(result) {
  if (!result.errors.length) {
    return '<div class="check-empty"><span class="big-ico">✓</span>未发现拓扑或线色错误。可继续模拟操作验证功能。</div>';
  }
  const tagMap = { short: '短路', npe: '零地混接', missing: '缺失', extra: '多余', duplicate: '重复并联', color: '线色' };
  return '<div class="error-list">' + result.errors.map((e) => {
    const tag = tagMap[e.type] || '错误';
    return '<div class="error-item err-' + esc(e.type) + '"><span class="error-tag">' + tag + '</span>' + esc(e.text) + '</div>';
  }).join('') + '</div>';
}

/** 当前接线的指纹：考场模式据此判断检查结果的错误明细是否已过期（检查后又改线 → 重新锁定） */
function wiresSignature(list) {
  return (list || []).map(w => w.from + '>' + w.to + ':' + w.color).sort().join('|');
}

function renderCheckPanel() {
  const cr = state.checkResult;
  if (!cr) {
    if (state.checkExpanded) state.checkExpanded = false;
    panelCheck.innerHTML = '<div class="check-empty"><span class="big-ico">☑</span>尚未检查。完成接线后点击顶部「检查接线」，系统会同时核对拓扑与线色规范。</div>';
    return;
  }
  const r = cr.result;
  const pass = r.passed;
  const stats = r.stats || { missing: 0, extra: 0, color: 0, duplicate: 0 };
  let subText;
  if (isExam()) {
    const firstErr = r.errors && r.errors[0];
    const shortPart = r.hasShort ? ((firstErr && firstErr.type === 'npe') ? '零地混接 1 处 · ' : '短路 1 处 · ') : '';
    subText = '扣分项：' + shortPart + '缺失 ' + stats.missing + ' 处 · 多余 ' + stats.extra + ' 处 · 重复并联 ' + (stats.duplicate || 0) + ' 根 · 错色 ' + stats.color + ' 根';
  } else {
    subText = r.summary + (cr.elapsed != null ? ' 用时 ' + formatTime(cr.elapsed) + '。' : '');
  }
  let html =
    '<div class="check-summary-card ' + (pass ? 'is-pass' : 'is-fail') + '">'
    + '<div class="score-dial" style="--pct:' + r.score + '"><div class="score-num"><b>' + r.score + '</b><small>/ 100</small></div></div>'
    + '<div><div class="check-headline">' + (pass ? '接线通过' : '未通过') + ' <span class="' + (pass ? 'pass-stamp' : 'fail-stamp') + '">' + (pass ? '✓ PASS' : '✕ FAIL') + '</span></div>'
    + '<div class="check-sub">' + esc(subText) + '</div>'
    + '<div class="subscore-row"><span class="subscore ' + (r.topologyCorrect ? 'good' : 'bad') + '">拓扑 ' + r.topologyScore + '/80</span><span class="subscore ' + (r.colorCorrect ? 'good' : 'bad') + '">线色 ' + r.colorScore + '/20</span><span class="subscore">导线 ' + r.wireCount + ' 根</span></div>'
    + '</div></div>';
  if (isExam()) {
    // 考场模式：具体错误端子/参考连接明细默认锁定，只有本次检查且未改动接线时才允许手动展开
    const fresh = cr.wireSig === wiresSignature(currentWires());
    const canExpand = !!state.checkExpanded && fresh;
    html += '<div class="check-actions"><button type="button" class="btn btn-ghost" data-check-toggle="1" aria-expanded="' + (canExpand ? 'true' : 'false') + '">' + (canExpand ? '收起明细' : '查看明细') + '</button>'
      + '<span class="check-lock-hint">' + (fresh ? '明细已锁定：请先自行对照题目排查；确实需要时再点「查看明细」展开具体端子。' : '检查后接线已改动，明细已重新锁定；请重新「检查接线」后再查看。') + '</span></div>';
    if (canExpand) html += errorListHtml(r);
  } else {
    html += errorListHtml(r);
  }
  panelCheck.innerHTML = html;
}

function renderWiresPanel() {
  const wires = currentWires();
  if (!wires.length) {
    panelWires.innerHTML = '<div class="empty-state"><strong>还没有导线</strong>点击画布上的两个端子即可开始接线；也可以在学习模式打开「参考接线」或使用「一键自动接好」。</div>';
    return;
  }
  const task = currentTask();
  panelWires.innerHTML = '<div class="wire-list">' + wires.map((w, i) => {
    const c = WIRE_COLOR_BY_KEY[w.color] || WIRE_COLOR_BY_KEY.control;
    const expected = expectedColorKey(task, w);
    const mismatch = !isExam() && w.color !== expected;
    const dot = c.second ? '<span class="wire-dot is-pe"></span>' : '<span class="wire-dot" style="background:' + c.stroke + '"></span>';
    return '<div class="wire-row">'
      + '<button type="button" class="wire-item' + (w.id === state.selectedWireId ? ' is-selected' : '') + '" data-wire-id="' + esc(w.id) + '" title="点击选中导线，再点色板改色；Delete 删除">'
      + '<span class="wire-index">#' + (i + 1) + '</span>' + dot
      + '<span class="wire-main"><span class="wire-path">' + esc(w.from) + ' → ' + esc(w.to) + '</span><span class="wire-meta">' + esc(c.label) + (mismatch ? ' · 与规范不符' : '') + '</span></span>'
      + '</button>'
      + '<button type="button" class="wire-del" data-wire-del="' + esc(w.id) + '" title="删除这根导线" aria-label="删除第 ' + (i + 1) + ' 根导线">×</button>'
      + '</div>';
  }).join('') + '</div>';
}

function renderRefPanel() {
  const ref = getRefSchematic(state.taskId);
  if (!ref) {
    panelRef.innerHTML = '<div class="empty-state"><strong>暂无参考图纸</strong>当前科目没有配套的电子版参考原理图。</div>';
    return;
  }
  const exam = isExam();
  const examNote = exam
    ? '<div class="ref-exam-note"><strong>考场模式也可查看图纸</strong>真实考场会发放原理图照着接线，所以这里保留查看入口；「识图要点」与画布上的参考接线虚线叠加在考场模式下不显示。</div>'
    : '';
  const points = !exam && ref.points.length
    ? '<div class="section-title teal">识图要点</div><ul class="ref-points">' + ref.points.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul>'
    : '';
  panelRef.innerHTML = '<div class="panel-badge-row"><span class="badge badge-blue">' + esc(ref.badge) + '</span><span class="badge badge-teal">电子版参考原理图</span><span class="badge badge-gray">矢量重绘</span></div>'
    + '<h2 class="panel-title">' + esc(ref.heading) + '</h2>'
    + '<p class="panel-sub">' + esc(ref.sub) + '</p>'
    + '<button type="button" class="ref-card" data-ref-open="1" title="点击放大查看" aria-label="放大查看 ' + esc(ref.title) + ' 电子版参考原理图">'
    + ref.svg
    + '<span class="ref-card-foot"><span class="ref-card-zoom">🔍 点击放大查看</span><span class="ref-card-hint">滚轮缩放 · 拖动平移</span></span>'
    + '</button>'
    + '<p class="ref-tip">图纸按考场原图用文字与线条重绘，元件代号、端子号与线色说明均已标全；接线时对照图纸选端子、选线色即可。</p>'
    + examNote + points;
}

// 右侧面板收起 / 展开：收起时 .layout 变为「画布 + 细竖条」，画布自动占满整行
function applySidebarState() {
  const collapsed = !!state.sideCollapsed;
  const layoutEl = document.querySelector('.layout');
  const sidebarEl = $('sidebar');
  if (layoutEl) layoutEl.classList.toggle('side-collapsed', collapsed);
  if (sidebarEl) sidebarEl.classList.toggle('is-collapsed', collapsed);
  if (btnSideCollapse) btnSideCollapse.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  if (btnSideExpand) btnSideExpand.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
}
function setSideCollapsed(flag) {
  const next = !!flag;
  if (!!state.sideCollapsed === next) return;
  state.sideCollapsed = next;
  applySidebarState();
  saveState();
  syncBoardView(false); // 画布宽度变化：按新尺寸重算基准视口，保持当前缩放倍率与取景中心
}

function renderPanels() {
  sideTabs.querySelectorAll('.side-tab').forEach(btn => {
    const on = btn.dataset.tab === state.sideTab;
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  panelTask.hidden = state.sideTab !== 'task';
  panelDiag.hidden = state.sideTab !== 'diag';
  panelCheck.hidden = state.sideTab !== 'check';
  panelWires.hidden = state.sideTab !== 'wires';
  panelRef.hidden = state.sideTab !== 'ref';
  renderTaskPanel();
  renderDiagPanel();
  renderCheckPanel();
  renderWiresPanel();
  renderRefPanel();
  wiresTabCount.textContent = String(currentWires().length);
  wiresTabCount.classList.toggle('has-errors', !!(state.checkResult && !state.checkResult.result.passed));
}

/* ------------------------------------------------------------------ */
/* 状态栏与工具栏状态                                                  */
/* ------------------------------------------------------------------ */
function renderStatus() {
  const c = WIRE_COLOR_BY_KEY[state.selectedColor] || WIRE_COLOR_BY_KEY.L1;
  const dot = c.second
    ? '<span class="status-color-dot" style="background:linear-gradient(135deg,#2f9e44 0 36%,#f0c020 36% 64%,#2f9e44 64% 100%)"></span>'
    : '<span class="status-color-dot" style="background:' + c.stroke + '"></span>';
  statusColor.innerHTML = dot + '<span>当前线色：<b>' + esc(c.label) + '</b></span>';

  const wires = currentWires();
  const sel = wires.find(w => w.id === state.selectedWireId);
  if (state.pendingTerminal) {
    statusPending.className = 'status-item status-pending-active';
    statusPending.textContent = '起点 ' + state.pendingTerminal + ' → 请选择终点端子（Esc 取消）';
  } else if (sel) {
    const idx = wires.findIndex(w => w.id === sel.id) + 1;
    statusPending.className = 'status-item status-pending-active';
    statusPending.textContent = '已选中第 ' + idx + ' 根导线 · 点色板改色 · Delete 删除';
  } else {
    statusPending.className = 'status-item';
    statusPending.textContent = '未选择起点';
  }
  statusCount.textContent = wires.length + ' 根导线';
}

function renderToolbarState() {
  const id = state.taskId;
  btnUndo.disabled = undoStacks.get(id).length === 0;
  btnRedo.disabled = redoStacks.get(id).length === 0;
  btnClear.disabled = currentWires().length === 0;
  btnRef.setAttribute('aria-pressed', !isExam() && state.showRef ? 'true' : 'false');
}

function renderAllDynamic() {
  renderModeUI();
  renderDevices();
  renderWiresLayer();
  renderReferenceLayer();
  renderOverlay();
  renderFaultBanner();
  renderPreview();
  renderPanels();
  renderStatus();
  renderToolbarState();
  renderPalette();
  refreshTooltipIfVisible();
}

/* ------------------------------------------------------------------ */
/* 提示与确认框                                                        */
/* ------------------------------------------------------------------ */
const toastHistory = [];
const TOAST_MAX = 2;
const TOAST_LEAVE_MS = 220;
// 低优先级（info / success）先被淘汰；warn / error 只有在同优先级或高优先级提示到来时才会让位
const TOAST_RANK = { info: 1, success: 1, warn: 2, error: 3 };

// 立刻移除一条提示并清理它的计时器（旧版独立的 dismissToast 已并入这里的队列逻辑）
function removeToast(el) {
  if (!el) return;
  if (el._toastTimer) { clearTimeout(el._toastTimer); el._toastTimer = null; }
  if (el._toastRemoveTimer) { clearTimeout(el._toastRemoveTimer); el._toastRemoveTimer = null; }
  if (el.parentNode) el.remove();
}
function clearToasts() {
  if (!toastStack) return;
  Array.from(toastStack.children).forEach(removeToast);
}
// 重新开始某条提示的停留计时（用于同文案去重后延长展示）
function armToastTimer(el, duration) {
  if (el._toastTimer) { clearTimeout(el._toastTimer); el._toastTimer = null; }
  if (el._toastRemoveTimer) { clearTimeout(el._toastRemoveTimer); el._toastRemoveTimer = null; }
  el.classList.remove('is-leaving');
  el._toastTimer = setTimeout(() => {
    el._toastTimer = null;
    el.classList.add('is-leaving');
    el._toastRemoveTimer = setTimeout(() => { el._toastRemoveTimer = null; if (el.parentNode) el.remove(); }, TOAST_LEAVE_MS);
  }, duration);
}
function toast(message, type = 'info', duration = 2400) {
  const icons = { info: 'ℹ', success: '✓', warn: '!', error: '✕' };
  if (!toastStack) return;
  const text = String(message ?? '');
  const kind = icons[type] ? type : 'info';
  toastHistory.push(text);
  if (toastHistory.length > 80) toastHistory.splice(0, toastHistory.length - 80);
  // 仍在显示的条目（正在淡出的 is-leaving 条目不占名额）
  const active = () => Array.from(toastStack.children).filter(el => !el.classList.contains('is-leaving'));
  // ① 同文案去重：同一条提示仍在显示时不新增条目，只重置停留计时
  const sameMsg = Array.from(toastStack.children).find(el => el.dataset.toastMsg === text);
  if (sameMsg && !sameMsg.classList.contains('is-leaving')) { armToastTimer(sameMsg, duration); return; }
  // ② 同类型替换：同类提示只留最新一条（如连续点击端子 / 重复操作），不再纵向堆叠
  active().forEach(el => { if (el.dataset.toastType === kind) removeToast(el); });
  // ③ 数量上限：按「仍在显示」的条数统计，超出时优先淘汰低优先级里最旧的一条，保护 error / warn 不被瞬时顶掉
  const rank = TOAST_RANK[kind] || 1;
  let shown = active();
  while (shown.length >= TOAST_MAX) {
    // 找当前显示中最旧的最低优先级条目
    let minRank = Infinity;
    let victimIdx = -1;
    shown.forEach((el, i) => {
      const r = TOAST_RANK[el.dataset.toastType] || 1;
      if (r < minRank) { minRank = r; victimIdx = i; }
    });
    // 新提示的优先级比栈内所有条目都低：直接丢弃新提示，不挤掉 warn / error
    if (minRank > rank) return;
    removeToast(shown[victimIdx]);
    shown = active();
  }
  const el = document.createElement('div');
  el.className = 'toast type-' + kind;
  el.dataset.toastType = kind;
  el.dataset.toastMsg = text;
  el.innerHTML = '<span class="toast-ico">' + icons[kind] + '</span><span class="toast-msg">' + esc(text) + '</span>';
  toastStack.appendChild(el);
  armToastTimer(el, duration);
}

function openConfirm(opts) {
  modalTitle.textContent = opts.title || '确认操作';
  modalBody.innerHTML = opts.body || '';
  modalConfirm.textContent = opts.confirmLabel || '确认';
  modalIcon.textContent = opts.danger ? '!' : opts.success ? '✓' : '?';
  modalCard.classList.toggle('is-danger', !!opts.danger);
  modalCard.classList.toggle('is-success', !!opts.success);
  modalConfirm.className = 'btn ' + (opts.danger ? 'btn-danger' : opts.success ? 'btn-teal' : 'btn-primary');
  modalConfirmHandler = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
  modalLastFocus = document.activeElement;
  modal.hidden = false;
  setTimeout(() => { try { modalConfirm.focus(); } catch (err) { /* ignore */ } }, 0);
}

function closeModal(restoreFocus = true) {
  modal.hidden = true;
  modalConfirmHandler = null;
  if (restoreFocus && modalLastFocus && typeof modalLastFocus.focus === 'function') {
    try { modalLastFocus.focus(); } catch (err) { /* ignore */ }
  }
  modalLastFocus = null;
}

/* ------------------------------------------------------------------ */
/* 导线编辑、撤销与重做                                                */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* 参考图纸灯箱（放大查看）                                            */
/* ------------------------------------------------------------------ */
function refStageSize() {
  return { sw: refLightboxStage.clientWidth || 1, sh: refLightboxStage.clientHeight || 1 };
}

// 限制平移范围：图纸在视野内至少保留一段边距，不会被拖到完全看不见
function refClampPan() {
  const { sw, sh } = refStageSize();
  const marginX = Math.min(90, sw * 0.4), marginY = Math.min(90, sh * 0.4);
  refView.x = clamp(refView.x, marginX - refView.w * refView.z, sw - marginX);
  refView.y = clamp(refView.y, marginY - refView.h * refView.z, sh - marginY);
}

function applyRefView() {
  if (!refView.id) return;
  refLightboxCanvas.style.width = refView.w + 'px';
  refLightboxCanvas.style.height = refView.h + 'px';
  refLightboxCanvas.style.transform = 'translate(' + refView.x.toFixed(2) + 'px,' + refView.y.toFixed(2) + 'px) scale(' + refView.z.toFixed(4) + ')';
  refZoomLabel.textContent = Math.round(refView.z * 100) + '%';
}

// 适应窗口：整张图纸缩放到舞台内并居中
function refFit() {
  if (!refView.open || !refView.id) return;
  const { sw, sh } = refStageSize();
  if (refLightboxStage.clientWidth < 2 || refLightboxStage.clientHeight < 2) return;
  const fitZ = Math.min(sw / refView.w, sh / refView.h) * 0.97;
  refView.fitZ = fitZ;
  refView.z = fitZ;
  refView.x = (sw - refView.w * fitZ) / 2;
  refView.y = (sh - refView.h * fitZ) / 2;
  applyRefView();
}

// 以 (cx, cy)（相对舞台左上角）为锚点缩放：缩放前后光标下的图纸位置不变
function refZoomAt(factor, cx, cy) {
  if (!refView.open || !refView.id) return;
  const oldZ = refView.z;
  const newZ = clamp(oldZ * factor, 0.15, 6);
  if (Math.abs(newZ - oldZ) < 1e-6) return;
  const k = newZ / oldZ;
  refView.x = cx - (cx - refView.x) * k;
  refView.y = cy - (cy - refView.y) * k;
  refView.z = newZ;
  refClampPan();
  applyRefView();
}

function refZoomCenter(factor) {
  const { sw, sh } = refStageSize();
  refZoomAt(factor, sw / 2, sh / 2);
}

// 原始大小 100%（1 个图纸单位 = 1 CSS 像素）并居中
function refResetZoom() {
  if (!refView.open || !refView.id) return;
  const { sw, sh } = refStageSize();
  refView.z = 1;
  refView.x = (sw - refView.w) / 2;
  refView.y = (sh - refView.h) / 2;
  applyRefView();
}

function openRefLightbox() {
  const ref = getRefSchematic(state.taskId);
  if (!ref || refView.open) return;
  refLastFocus = document.activeElement;
  refView.open = true;
  refView.id = ref.id; refView.w = ref.w; refView.h = ref.h;
  refView.z = 1; refView.fitZ = 1; refView.x = 0; refView.y = 0;
  refLightboxTitle.textContent = ref.badge + ' · ' + ref.title;
  refLightboxCanvas.innerHTML = ref.svg;
  refLightboxStage.classList.remove('is-dragging');
  refDragging = null;
  refLightbox.hidden = false;
  refFit();
  try { refLightboxStage.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
}

function closeRefLightbox(restoreFocus = true) {
  if (!refView.open) return;
  refView.open = false;
  refView.id = null;
  refDragging = null;
  refLightboxStage.classList.remove('is-dragging');
  refLightbox.hidden = true;
  refLightboxCanvas.innerHTML = '';
  refLightboxCanvas.removeAttribute('style');
  if (restoreFocus && refLastFocus && typeof refLastFocus.focus === 'function') {
    try { refLastFocus.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
  }
  refLastFocus = null;
}

// 灯箱开着时切换科目：换成新科目的图纸并重新适应窗口
function refreshRefLightbox() {
  if (!refView.open) return;
  const ref = getRefSchematic(state.taskId);
  if (!ref) { closeRefLightbox(false); return; }
  if (ref.id === refView.id) return;
  refView.id = ref.id; refView.w = ref.w; refView.h = ref.h;
  refLightboxTitle.textContent = ref.badge + ' · ' + ref.title;
  refLightboxCanvas.innerHTML = ref.svg;
  refDragging = null;
  refLightboxStage.classList.remove('is-dragging');
  refFit();
}

function onRefStageWheel(e) {
  if (!refView.open) return;
  e.preventDefault();
  const raw = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 300 : e.deltaY;
  const factor = Math.exp(-raw * 0.0018);
  const rect = refLightboxStage.getBoundingClientRect();
  refZoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
}

function onRefStagePointerDown(e) {
  if (!refView.open || e.button !== 0) return;
  refDragging = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: refView.x, oy: refView.y, moved: false };
  try { refLightboxStage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}

function onRefStagePointerMove(e) {
  if (!refDragging || e.pointerId !== refDragging.id) return;
  const dx = e.clientX - refDragging.sx, dy = e.clientY - refDragging.sy;
  if (!refDragging.moved && Math.abs(dx) + Math.abs(dy) > 4) {
    refDragging.moved = true;
    refLightboxStage.classList.add('is-dragging');
  }
  if (!refDragging.moved) return;
  refView.x = refDragging.ox + dx;
  refView.y = refDragging.oy + dy;
  refClampPan();
  applyRefView();
  e.preventDefault();
}

function onRefStagePointerUp(e) {
  if (!refDragging || e.pointerId !== refDragging.id) return;
  try { refLightboxStage.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  refDragging = null;
  refLightboxStage.classList.remove('is-dragging');
}

// 双击：未放大时以双击位置为中心放大（至少到 100%），已放大时还原为适应窗口
function onRefStageDblClick(e) {
  if (!refView.open) return;
  e.preventDefault();
  if (refView.z > refView.fitZ * 1.2 + 1e-6) { refFit(); return; }
  const rect = refLightboxStage.getBoundingClientRect();
  const targetZ = Math.max(refView.z * 1.8, 1);
  refZoomAt(targetZ / refView.z, e.clientX - rect.left, e.clientY - rect.top);
}

function afterWiresChanged() {
  state.pendingTerminal = null;
  if (state.selectedWireId && !currentWires().some(w => w.id === state.selectedWireId)) state.selectedWireId = null;
  state.checkResult = null;
  state.checkExpanded = false;
  if (isExam()) state.showRef = false;
  recomputeRoutes();
  runSimulation();
  saveState();
}

function commitWires(nextWires, opts = {}) {
  const id = state.taskId;
  if (opts.history !== false) {
    const stack = undoStacks.get(id);
    stack.push(cloneWires(state.wiresByTask[id]));
    if (stack.length > MAX_HISTORY) stack.shift();
    redoStacks.get(id).length = 0;
  }
  state.wiresByTask[id] = cloneWires(nextWires);
  afterWiresChanged();
  if (opts.toastText) toast(opts.toastText, opts.toastType || 'success');
}

function undo() {
  const stack = undoStacks.get(state.taskId);
  if (!stack.length) { toast('没有可撤销的操作', 'info', 1600); return; }
  const redo = redoStacks.get(state.taskId);
  redo.push(cloneWires(currentWires()));
  if (redo.length > MAX_HISTORY) redo.shift();
  state.wiresByTask[state.taskId] = stack.pop();
  afterWiresChanged();
  toast('已撤销', 'info', 1500);
}

function redo() {
  const stack = redoStacks.get(state.taskId);
  if (!stack.length) { toast('没有可重做的操作', 'info', 1600); return; }
  const undoStack = undoStacks.get(state.taskId);
  undoStack.push(cloneWires(currentWires()));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  state.wiresByTask[state.taskId] = stack.pop();
  afterWiresChanged();
  toast('已重做', 'info', 1500);
}

function selectWire(id, opts = {}) {
  const w = currentWires().find(x => x.id === id);
  if (!w) return;
  state.selectedWireId = id;
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  hideTooltipOnly();
  if (WIRE_COLOR_BY_KEY[w.color]) state.selectedColor = w.color;
  if (opts.switchTab) state.sideTab = 'wires';
  renderAllDynamic();
  saveState();
}

function clearSelection() {
  if (!state.selectedWireId && !state.pendingTerminal) return;
  state.selectedWireId = null;
  state.pendingTerminal = null;
  renderAllDynamic();
}

function deleteWire(id, opts = {}) {
  const wires = currentWires();
  const idx = wires.findIndex(w => w.id === id);
  if (idx < 0) return;
  if (state.selectedWireId === id) state.selectedWireId = null;
  const next = wires.filter(w => w.id !== id);
  commitWires(next, { history: true });
  if (opts.toast !== false) toast('已删除第 ' + (idx + 1) + ' 根导线', 'success', 1800);
}

function handleTerminalClick(id) {
  if (!TERMINALS[id]) return;
  if (!state.pendingTerminal) {
    state.pendingTerminal = id;
    state.selectedWireId = null;
    renderAllDynamic();
    return;
  }
  if (state.pendingTerminal === id) {
    state.pendingTerminal = null;
    renderAllDynamic();
    return;
  }
  const from = state.pendingTerminal, to = id;
  const existing = currentWires().find(w => wireKey(w.from, w.to) === wireKey(from, to));
  if (existing) {
    state.pendingTerminal = null;
    state.selectedWireId = existing.id;
    state.selectedColor = existing.color;
    renderAllDynamic();
    toast('这两个端子之间已有导线，已为你选中它；可直接改色或按 Delete 删除', 'warn', 3000);
    return;
  }
  const wire = { id: newWireId(), from, to, color: state.selectedColor };
  state.pendingTerminal = null;
  state.selectedWireId = null;
  commitWires(currentWires().concat([wire]));
}

function handlePaletteClick(key) {
  if (!WIRE_COLOR_BY_KEY[key]) return;
  const sel = currentWires().find(w => w.id === state.selectedWireId);
  if (sel) {
    if (sel.color === key) {
      state.selectedColor = key;
      renderPalette();
      renderStatus();
      saveState();
      return;
    }
    state.selectedColor = key;
    const next = currentWires().map(w => w.id === sel.id ? { ...w, color: key } : w);
    commitWires(next, { toastText: '已把选中的导线改为' + WIRE_COLOR_BY_KEY[key].label, toastType: 'success' });
    return;
  }
  state.selectedColor = key;
  saveState();
  renderPalette();
  renderStatus();
  renderPreview();
  if (state.pendingTerminal) renderWiresPanel();
}

/* ------------------------------------------------------------------ */
/* 清空、参考接线、自动接好                                            */
/* ------------------------------------------------------------------ */
function requestClear() {
  const n = currentWires().length;
  if (!n) { toast('当前科目还没有导线', 'info', 1600); return; }
  const task = currentTask();
  openConfirm({
    title: '清空当前科目导线？',
    body: '<p>将删除【' + esc(task.title) + '】的 <b>' + n + '</b> 根导线，并清空该科目的撤销/重做历史，操作不可撤销。</p><p>科目、模式、线色与断路器状态保持不变。</p>',
    confirmLabel: '清空导线',
    danger: true,
    onConfirm: () => {
      state.wiresByTask[state.taskId] = [];
      undoStacks.set(state.taskId, []);
      redoStacks.set(state.taskId, []);
      state.selectedWireId = null;
      state.pendingTerminal = null;
      afterWiresChanged();
      toast('已清空当前科目的导线与历史', 'success');
    },
  });
}

function toggleReference() {
  if (isExam()) return;
  state.showRef = !state.showRef;
  saveState();
  renderReferenceLayer();
  renderModeUI();
  renderToolbarState();
  toast(state.showRef ? '已显示参考接线虚线（不参与仿真与评分）' : '已隐藏参考接线', 'info', 2000);
}

function requestAutoWire() {
  if (isExam()) { toast('考场模式已禁用一键自动接好', 'warn'); return; }
  const task = currentTask();
  const refs = referenceWires(task);
  const n = currentWires().length;
  openConfirm({
    title: '一键自动接好？',
    body: '<p>将用【' + esc(task.title) + '】的标准参考接线替换当前 <b>' + n + '</b> 根导线，共接入 <b>' + refs.length + '</b> 根并自动使用正确线色。</p><p>当前科目的撤销/重做历史会被清空；完成后自动合上全部断路器通电演示。之后按「接线要点」操作：' + esc(task.controls) + '</p>',
    confirmLabel: '自动接好并通电',
    success: true,
    onConfirm: () => {
      const wires = refs.map(w => ({ id: newWireId(), from: w.from, to: w.to, color: w.color }));
      state.wiresByTask[task.id] = wires;
      undoStacks.set(task.id, []);
      redoStacks.set(task.id, []);
      state.selectedWireId = null;
      state.pendingTerminal = null;
      state.checkResult = null;
      state.checkExpanded = false;
      state.devices = createDefaultDevices(false);
      for (const qf of Object.keys(COMPONENT_BY_ID)) if (/^QF\d+$/.test(qf) && state.devices[qf] && typeof state.devices[qf].closed === 'boolean') state.devices[qf].closed = true;
      recomputeRoutes();
      runSimulation({ quiet: true });
      saveState();
      toast('已自动接好并合上断路器：' + task.controls, 'success', 4200);
    },
  });
}

/* ------------------------------------------------------------------ */
/* 导入 / 导出                                                         */
/* ------------------------------------------------------------------ */
function exportWires() {
  const task = currentTask();
  const payload = {
    app: 'electrician-sim',
    version: 1,
    taskId: task.id,
    mode: state.mode,
    wireColor: state.selectedColor,
    exportedAt: new Date().toISOString(),
    wires: currentWires().map(w => ({ from: w.from, to: w.to, color: w.color })),
  };
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'electrician-sim-' + task.id + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    toast('已导出 ' + payload.wires.length + ' 根导线为 JSON 文件', 'success');
  } catch (err) {
    toast('导出失败：浏览器未允许下载', 'error');
  }
}

function validateImport(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('文件内容不是有效的 JSON 对象');
  if (Number(data.version) !== 1) throw new Error('仅支持 version 为 1 的接线文件');
  const task = TASKS.find(t => t.id === data.taskId);
  if (!task) throw new Error('文件中的 taskId 不属于内置科目');
  if (!Array.isArray(data.wires)) throw new Error('缺少 wires 数组');
  if (data.wires.length > 400) throw new Error('导线数量异常（超过 400 根）');
  const T = task.layout.terminals;
  const seen = new Set();
  const wires = [];
  let deduped = 0;
  for (let i = 0; i < data.wires.length; i++) {
    const w = data.wires[i];
    if (!w || typeof w !== 'object') throw new Error('第 ' + (i + 1) + ' 根导线格式错误');
    const from = String(w.from || ''), to = String(w.to || ''), color = String(w.color || '');
    if (!T[from] || !T[to]) throw new Error('第 ' + (i + 1) + ' 根导线包含未知端子');
    if (from === to) throw new Error('第 ' + (i + 1) + ' 根导线起止端子相同');
    if (!WIRE_COLOR_BY_KEY[color]) throw new Error('第 ' + (i + 1) + ' 根导线线色非法：' + color);
    const key = wireKey(from, to);
    if (seen.has(key)) { deduped++; continue; }
    seen.add(key);
    wires.push({ from, to, color });
  }
  return {
    taskId: task.id,
    wires,
    deduped,
    wireColor: WIRE_COLOR_BY_KEY[data.wireColor] ? data.wireColor : null,
  };
}

function applyImport(data) {
  const task = getTask(data.taskId);
  if (task.id !== state.taskId) switchTask(task.id);
  const wires = data.wires.map(w => ({ id: newWireId(), from: w.from, to: w.to, color: w.color }));
  if (data.wireColor) state.selectedColor = data.wireColor;
  state.wiresByTask[task.id] = wires;
  state.selectedWireId = null;
  state.pendingTerminal = null;
  afterWiresChanged();
  if (state.sideTab === 'check' || state.sideTab === 'diag') state.sideTab = 'task';
  renderPanels();
  toast('已导入 ' + wires.length + ' 根导线' + (data.deduped ? '（已合并 ' + data.deduped + ' 组重复端子对）' : '') + '，原接线已被替换', 'success', 3600);
}

async function handleImportFile(file) {
  if (!file) return;
  let text;
  try { text = await file.text(); }
  catch (err) { toast('导入失败：无法读取文件，现有接线未改动。', 'error', 3600); return; }
  let data;
  try {
    data = validateImport(JSON.parse(text));
  } catch (err) {
    toast('导入失败：' + (err && err.message ? err.message : '文件格式错误') + '。现有接线未改动。', 'error', 4400);
    return;
  }
  const task = getTask(data.taskId);
  const targetWires = state.wiresByTask[task.id] || [];
  const doApply = () => applyImport(data);
  if (targetWires.length > 0) {
    openConfirm({
      title: '导入并替换接线？',
      body: '<p>文件属于【' + esc(task.title) + '】，包含 <b>' + data.wires.length + '</b> 根导线' + (data.deduped ? '（另有 ' + data.deduped + ' 组重复端子对将被合并）' : '') + '。</p><p>导入后会替换该科目现有的 <b>' + targetWires.length + '</b> 根导线。</p>',
      confirmLabel: '导入并替换',
      success: true,
      onConfirm: doApply,
    });
  } else {
    doApply();
  }
}

/* ------------------------------------------------------------------ */
/* 检查接线                                                            */
/* ------------------------------------------------------------------ */
function runCheck() {
  const result = checkWiring(state.taskId, currentWires());
  state.checkResult = { result, elapsed: timerSeconds, at: Date.now(), wireSig: wiresSignature(currentWires()) };
  state.checkExpanded = !isExam();
  state.sideTab = 'check';
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  hideTooltipOnly();
  renderAllDynamic();
  if (result.passed) toast('检查通过：' + result.score + ' 分，拓扑与线色全部正确', 'success', 3400);
  else toast('检查未通过：' + result.score + ' 分，请查看「检查结果」', 'warn', 3200);
}

/* ------------------------------------------------------------------ */
/* 科目与模式切换                                                      */
/* ------------------------------------------------------------------ */
function resetDevices() {
  state.devices = createDefaultDevices(false);
}

function resetTimer() {
  timerSeconds = 0;
  updateTimerDisplay();
}

function updateTimerDisplay() {
  timerEl.textContent = formatTime(timerSeconds);
}

function startTimer() {
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = setInterval(() => { timerSeconds += 1; updateTimerDisplay(); }, 1000);
}

function switchTask(id) {
  if (!TASKS.some(t => t.id === id) || id === state.taskId) return;
  clearToasts();
  state.taskId = id;
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  state.selectedWireId = null;
  state.checkResult = null;
  state.checkExpanded = false;
  if (state.sideTab !== 'ref') state.sideTab = 'task';
  if (isExam()) state.showRef = false;
  resetDevices();
  hideTooltipOnly();
  applyLayout();
  refreshRefLightbox();
  buildStaticSvg();
  resetTimer();
  updateTaskTabsState();
  recomputeRoutes();
  runSimulation({ quiet: true });
  saveState();
  toast('已切换到【' + currentTask().title + '】，器件已复位到安全断电状态', 'info', 2600);
}

function setMode(mode) {
  if (mode !== 'learning' && mode !== 'exam') return;
  if (mode === state.mode) return;
  clearToasts(); // 切模式前先清空旧提示，防止学习模式的提示残留进考场
  state.mode = mode;
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  if (mode === 'exam') state.showRef = false;
  state.checkExpanded = mode === 'learning' && !!state.checkResult;
  hideTooltipOnly();
  saveState();
  renderAllDynamic();
  toast(
    mode === 'exam'
      ? '已进入考场模式：悬停说明、带电高亮与实时诊断已关闭，检查明细默认折叠'
      : '已进入学习模式：悬停说明、带电高亮与实时诊断已开启',
    'info', 3000
  );
}

/* ------------------------------------------------------------------ */
/* 器件操作                                                            */
/* ------------------------------------------------------------------ */
function toggleQF(id) {
  if (!/^QF\d+$/.test(String(id)) || !state.devices[id] || typeof state.devices[id].closed !== 'boolean') return;
  state.devices[id].closed = !state.devices[id].closed;
  const closed = state.devices[id].closed;
  runSimulation();
  if (!state.fault) toast(id + (closed ? ' 已合闸' : ' 已分闸'), closed ? 'success' : 'info', 1600);
}

function setButtonPressed(id, pressed) {
  const dev = state.devices[id];
  if (!dev || typeof dev.pressed !== 'boolean' || dev.pressed === pressed) return;
  const comp = COMPONENT_BY_ID[id];
  const composite = !!(comp && comp.composite);
  if (pressed === false && composite) {
    // 复合按钮松开：常开 3-4 先断开、常闭 1-2 后闭合（两步仿真，保证点动按钮松开即停）
    dev.pressed = false;
    dev.opening = true;
    runSimulation({ quiet: true });
    dev.opening = false;
    runSimulation({ quiet: true });
    return;
  }
  dev.opening = false;
  dev.pressed = pressed;
  runSimulation({ quiet: true });
}

function toggleSwitch(id) {
  if (!id || !state.devices[id]) return;
  if (id === 'S3') {
    state.devices.S3.closed = !state.devices.S3.closed;
    runSimulation({ quiet: true });
    if (!state.fault) toast('S3 单控开关已' + (state.devices.S3.closed ? '闭合' : '断开'), state.devices.S3.closed ? 'success' : 'info', 1600);
    return;
  }
  if ((id === 'S1' || id === 'S2') && typeof state.devices[id].pos === 'number') {
    state.devices[id].pos = state.devices[id].pos === 1 ? 2 : 1;
    runSimulation({ quiet: true });
    if (!state.fault) toast(id + ' 双控开关已切到位置 ' + state.devices[id].pos, 'info', 1600);
  }
}

function pressFr(action) {
  if (!deviceEls.relay) return;
  deviceEls.relay.dataset.frPress = action;
  if (frPressTimer) clearTimeout(frPressTimer);
  frPressTimer = setTimeout(() => { if (deviceEls.relay) delete deviceEls.relay.dataset.frPress; }, 190);
  if (action === 'stop') {
    if (state.devices.FR.tripped) { toast('FR 已处于脱扣状态', 'info', 1600); return; }
    state.devices.FR.tripped = true;
    runSimulation({ quiet: true });
    toast('FR 过载脱扣：95-96 断开，控制回路被切断；点击 RESET 复位', 'warn', 3000);
  } else {
    if (!state.devices.FR.tripped) { toast('FR 当前未脱扣，无需复位', 'info', 1600); return; }
    state.devices.FR.tripped = false;
    runSimulation({ quiet: true });
    toast('FR 已复位：95-96 恢复闭合，97-98 断开复位', 'success', 2200);
  }
}

function releaseActiveButton() {
  if (!activePointerButton) return;
  const id = activePointerButton;
  activePointerButton = null;
  setButtonPressed(id, false);
}

/* ------------------------------------------------------------------ */
/* 事件处理                                                            */
/* ------------------------------------------------------------------ */
function onHitsPointerMove(e) {
  const hit = e.target.closest ? e.target.closest('.terminal-hit-top') : null;
  if (!hit) return;
  const id = hit.dataset.terminal;
  if (!TERMINALS[id]) return;
  lastHoverPos = { clientX: e.clientX, clientY: e.clientY };
  if (state.hoverTerminal !== id) {
    state.hoverTerminal = id;
    renderPreview();
  }
  if (isExam()) { hideTooltipOnly(); return; }
  if (tooltip.hidden || tooltip.dataset.tid !== id) {
    tooltip.dataset.tid = id;
    showTooltipFor(id, e);
  }
}

function onHitsPointerLeave() {
  clearHover();
}

function onHitsClick(e) {
  const hit = e.target.closest ? e.target.closest('.terminal-hit-top') : null;
  if (!hit) return;
  handleTerminalClick(hit.dataset.terminal);
}

function onWiresClick(e) {
  const wireEl = e.target.closest ? e.target.closest('[data-wire-id]') : null;
  if (!wireEl) return;
  selectWire(wireEl.dataset.wireId);
}

function onWiresContextMenu(e) {
  const wireEl = e.target.closest ? e.target.closest('[data-wire-id]') : null;
  if (!wireEl) return;
  e.preventDefault();
  deleteWire(wireEl.dataset.wireId);
}

function onBoardClick(e) {
  const t = e.target;
  if (t === boardEl || (t.closest && (t.closest('#layer-board') || t.closest('#layer-preview') || t.closest('#layer-overlay') || t.closest('#layer-ref')))) {
    if (state.pendingTerminal || state.selectedWireId) {
      state.pendingTerminal = null;
      state.selectedWireId = null;
      renderAllDynamic();
    }
  }
}

function onComponentsClick(e) {
  const frStop = e.target.closest ? e.target.closest('.fr-stop') : null;
  if (frStop) { pressFr('stop'); return; }
  const frReset = e.target.closest ? e.target.closest('.fr-reset') : null;
  if (frReset) { pressFr('reset'); return; }
  const sw = e.target.closest ? e.target.closest('.switch-toggle') : null;
  if (sw) { toggleSwitch(sw.dataset.switch); return; }
  const breaker = e.target.closest ? e.target.closest('.breaker') : null;
  if (breaker) toggleQF(breaker.dataset.comp);
}

function onComponentsPointerDown(e) {
  const btn = e.target.closest ? e.target.closest('.pushbutton') : null;
  if (!btn) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  activePointerButton = btn.dataset.button;
  setButtonPressed(activePointerButton, true);
}

function onComponentsKeyDown(e) {
  if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Spacebar') return;
  const target = e.target.closest ? e.target.closest('.pushbutton, .breaker, .fr-stop, .fr-reset, .switch-toggle') : null;
  if (!target) return;
  e.preventDefault();
  if (e.repeat) return;
  if (target.classList.contains('pushbutton')) { activePointerButton = target.dataset.button; setButtonPressed(activePointerButton, true); }
  else if (target.classList.contains('breaker')) toggleQF(target.dataset.comp);
  else if (target.classList.contains('fr-stop')) pressFr('stop');
  else if (target.classList.contains('fr-reset')) pressFr('reset');
  else if (target.classList.contains('switch-toggle')) toggleSwitch(target.dataset.switch);
}

function onComponentsKeyUp(e) {
  if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Spacebar') return;
  const target = e.target.closest ? e.target.closest('.pushbutton') : null;
  if (!target) return;
  e.preventDefault();
  if (activePointerButton === target.dataset.button) activePointerButton = null;
  setButtonPressed(target.dataset.button, false);
}

function onComponentsFocusOut(e) {
  const target = e.target.closest ? e.target.closest('.pushbutton') : null;
  if (!target) return;
  if (activePointerButton === target.dataset.button) activePointerButton = null;
  setButtonPressed(target.dataset.button, false);
}

function onGlobalKeyDown(e) {
  if (!modal.hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
    return;
  }
  if (refView.open) {
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); closeRefLightbox(); }
    else if (k === '+' || k === '=') { e.preventDefault(); refZoomCenter(1.25); }
    else if (k === '-' || k === '_') { e.preventDefault(); refZoomCenter(0.8); }
    else if (k === '0') { e.preventDefault(); refFit(); }
    else if (k === '1') { e.preventDefault(); refResetZoom(); }
    return; // 灯箱打开时屏蔽画布快捷键（Delete / Ctrl+Z 等）
  }
  const t = e.target;
  const tag = (t && t.tagName ? t.tagName : '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable);
  if (typing) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === ' ' || e.code === 'Space') {
    // 空格按住 = 平移修饰键（空格 + 左键拖拽画布）；焦点在按钮 / 器件上时交给它们自己处理
    spaceHeld = true;
    const ae = document.activeElement;
    if (ae === document.body || ae === document.documentElement || ae === boardEl || ae === canvasFrame) e.preventDefault();
  }
  if (!ctrl && !e.altKey) {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBoardCenter(BOARD_ZOOM_STEP); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBoardCenter(1 / BOARD_ZOOM_STEP); return; }
    if (e.key === '0') { e.preventDefault(); resetBoardView(); return; }
  }
  if (ctrl && !e.altKey) {
    const k = String(e.key || '').toLowerCase();
    if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (k === 'y') { e.preventDefault(); redo(); return; }
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (state.selectedWireId) { e.preventDefault(); deleteWire(state.selectedWireId); }
    return;
  }
  if (e.key === 'Escape') {
    if (state.pendingTerminal || state.selectedWireId) {
      state.pendingTerminal = null;
      state.selectedWireId = null;
      renderAllDynamic();
    }
    clearHover();
  }
}

function onGlobalKeyUp(e) {
  if (e.key === ' ' || e.code === 'Space') spaceHeld = false;
}

function bindEvents() {
  modeSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('.mode-btn') : null;
    if (btn) setMode(btn.dataset.mode);
  });
  taskTabs.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('.task-tab') : null;
    if (btn) switchTask(btn.dataset.task);
  });
  taskTabs.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const tabs = [...taskTabs.querySelectorAll('.task-tab')];
    const idx = tabs.findIndex(b => b.dataset.task === state.taskId);
    if (idx < 0) return;
    e.preventDefault();
    const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    if (next) { switchTask(next.dataset.task); next.focus(); }
  });
  palette.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('.color-swatch') : null;
    if (btn) handlePaletteClick(btn.dataset.color);
  });
  btnCheck.addEventListener('click', runCheck);
  btnAuto.addEventListener('click', requestAutoWire);
  btnUndo.addEventListener('click', undo);
  btnRedo.addEventListener('click', redo);
  btnClear.addEventListener('click', requestClear);
  btnRef.addEventListener('click', toggleReference);
  btnExport.addEventListener('click', exportWires);
  btnImport.addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', async () => {
    const file = importFile.files && importFile.files[0];
    importFile.value = '';
    await handleImportFile(file);
  });
  btnZoomOut.addEventListener('click', () => zoomBoardCenter(1 / BOARD_ZOOM_STEP));
  btnZoomIn.addEventListener('click', () => zoomBoardCenter(BOARD_ZOOM_STEP));
  btnZoomFit.addEventListener('click', () => resetBoardView());
  if (btnSideCollapse) btnSideCollapse.addEventListener('click', () => setSideCollapsed(true));
  if (btnSideExpand) btnSideExpand.addEventListener('click', () => setSideCollapsed(false));

  sideTabs.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('.side-tab') : null;
    if (!btn) return;
    state.sideTab = btn.dataset.tab;
    renderPanels();
  });
  sideBody.addEventListener('click', (e) => {
    const refOpen = e.target.closest ? e.target.closest('[data-ref-open]') : null;
    if (refOpen) { openRefLightbox(); return; }
    const del = e.target.closest ? e.target.closest('[data-wire-del]') : null;
    if (del) { deleteWire(del.dataset.wireDel); return; }
    const toggle = e.target.closest ? e.target.closest('[data-check-toggle]') : null;
    if (toggle) {
      if (!state.checkResult) return; // 尚未检查：没有可展开的明细
      if (isExam() && state.checkResult.wireSig !== wiresSignature(currentWires())) { state.checkExpanded = false; renderCheckPanel(); return; }
      state.checkExpanded = !state.checkExpanded;
      renderCheckPanel();
      return;
    }
    const item = e.target.closest ? e.target.closest('.wire-item[data-wire-id]') : null;
    if (item) selectWire(item.dataset.wireId);
  });
  sideBody.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const item = e.target.closest ? e.target.closest('.wire-item[data-wire-id]') : null;
    if (!item) return;
    e.preventDefault();
    selectWire(item.dataset.wireId);
  });

  layerHits.addEventListener('pointermove', onHitsPointerMove);
  layerHits.addEventListener('pointerleave', onHitsPointerLeave);
  layerHits.addEventListener('click', onHitsClick);
  layerWires.addEventListener('click', onWiresClick);
  layerWires.addEventListener('contextmenu', onWiresContextMenu);
  boardEl.addEventListener('click', onBoardClick);
  // 画布视图：滚轮缩放 + 中键 / 右键 / 空格+左键拖拽平移
  canvasFrame.addEventListener('wheel', onBoardWheel, { passive: false });
  canvasFrame.addEventListener('pointerdown', onBoardPointerDown);
  canvasFrame.addEventListener('pointermove', onBoardPointerMove);
  canvasFrame.addEventListener('pointerup', endBoardPan);
  canvasFrame.addEventListener('pointercancel', endBoardPan);
  canvasFrame.addEventListener('click', onBoardClickCapture, true);
  canvasFrame.addEventListener('contextmenu', onBoardContextMenuCapture, true);
  canvasFrame.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  canvasFrame.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });

  layerComponents.addEventListener('click', onComponentsClick);
  layerComponents.addEventListener('pointerdown', onComponentsPointerDown);
  layerComponents.addEventListener('keydown', onComponentsKeyDown);
  layerComponents.addEventListener('keyup', onComponentsKeyUp);
  layerComponents.addEventListener('focusout', onComponentsFocusOut);
  window.addEventListener('pointerup', releaseActiveButton);
  window.addEventListener('pointercancel', releaseActiveButton);
  window.addEventListener('blur', releaseActiveButton);

  window.addEventListener('keydown', onGlobalKeyDown);
  window.addEventListener('keyup', onGlobalKeyUp);
  window.addEventListener('blur', () => { spaceHeld = false; if (boardPan) endBoardPan(); });

  modalCancel.addEventListener('click', () => closeModal());
  modalConfirm.addEventListener('click', () => {
    const fn = modalConfirmHandler;
    closeModal(false);
    if (fn) fn();
  });
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  // 参考图纸灯箱
  refLightbox.addEventListener('click', (e) => {
    if (e.target === refLightbox) { closeRefLightbox(); return; }
    const tool = e.target.closest ? e.target.closest('[data-ref-zoom]') : null;
    if (!tool) return;
    const act = tool.dataset.refZoom;
    if (act === 'in') refZoomCenter(1.25);
    else if (act === 'out') refZoomCenter(0.8);
    else if (act === 'fit') refFit();
    else if (act === 'reset') refResetZoom();
    else if (act === 'close') closeRefLightbox();
  });
  refLightboxStage.addEventListener('wheel', onRefStageWheel, { passive: false });
  refLightboxStage.addEventListener('pointerdown', onRefStagePointerDown);
  refLightboxStage.addEventListener('pointermove', onRefStagePointerMove);
  refLightboxStage.addEventListener('pointerup', onRefStagePointerUp);
  refLightboxStage.addEventListener('pointercancel', onRefStagePointerUp);
  refLightboxStage.addEventListener('dblclick', onRefStageDblClick);
  window.addEventListener('resize', () => { if (refView.open) refFit(); });
}

/* ------------------------------------------------------------------ */
/* 初始化                                                              */
/* ------------------------------------------------------------------ */
function buildStaticSvg() {
  const L = currentLayout();
  const task = currentTask();
  $('svg-defs').innerHTML = L.renderDefs() + (L.extraDefs || '');
  boardEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  syncBoardView(true); // 切换科目后回到「适配一屏」（viewBox 由画布视图统一维护）
  boardEl.setAttribute('aria-label', task.badge + ' ' + task.title + ' 接线图');
  layerBoard.innerHTML = L.renderBoardBase();
  layerComponents.innerHTML = L.renderComponents();
  layerHits.innerHTML = TERMINAL_LIST.map(t =>
    '<circle class="terminal-hit-top" data-terminal="' + esc(t.id) + '" cx="' + t.x + '" cy="' + t.y + '" r="18" fill="transparent" aria-label="' + esc(t.id + ' ' + t.name) + '"></circle>'
  ).join('');
  layerRef.innerHTML = '';
  layerWires.innerHTML = '';
  layerPreview.innerHTML = '';
  layerOverlay.innerHTML = '';

  // 重建器件元素引用（供 renderDevices 使用）
  for (const k of Object.keys(deviceEls)) {
    if (k === 'relay' || k === 'motor') deviceEls[k] = null;
    else deviceEls[k] = {};
  }
  layerComponents.querySelectorAll('.breaker[data-comp]').forEach(el => { deviceEls.breakers[el.dataset.comp] = el; });
  layerComponents.querySelectorAll('.contactor[data-km]').forEach(el => { deviceEls.kms[el.dataset.km] = el; });
  layerComponents.querySelectorAll('.pushbutton[data-button]').forEach(el => { deviceEls.buttons[el.dataset.button] = el; });
  layerComponents.querySelectorAll('.ammeter[data-meter]').forEach(el => { deviceEls.meters[el.dataset.meter] = el; });
  deviceEls.relay = layerComponents.querySelector('.relay[data-comp="FR"]');
  deviceEls.motor = layerComponents.querySelector('.motor[data-comp="M"]');

  for (const id of Object.keys(deviceEls.breakers)) {
    const el = deviceEls.breakers[id];
    const name = COMPONENT_BY_ID[id]?.name || id;
    el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button');
    el.setAttribute('aria-label', id + ' ' + name + '，按回车或空格切换 ON/OFF');
  }
  for (const id of Object.keys(deviceEls.buttons)) {
    const el = deviceEls.buttons[id];
    const comp = COMPONENT_BY_ID[id];
    const name = comp?.name || id;
    const ports = (comp?.ports || []).map(p => p.port);
    let kindText;
    if (comp && comp.composite) kindText = '复合按钮：常开 NO 3-4 与常闭 NC 1-2，按住动作，松开复位';
    else if (ports.includes('3') || ports.includes('4')) kindText = '常开 NO 3-4，按住闭合，松开断开';
    else kindText = '常闭 NC 1-2，按住断开，松开闭合';
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', name + '（' + kindText + '）');
  }
  for (const el of layerComponents.querySelectorAll('.switch-toggle')) {
    const id = el.dataset.switch;
    const comp = COMPONENT_BY_ID[id];
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', (comp?.name || id) + (id === 'S3' ? '，按回车或空格切换通断' : '，按回车或空格切换位置 1 / 位置 2'));
  }
  for (const sel of ['.fr-stop', '.fr-reset']) {
    const el = layerComponents.querySelector(sel);
    if (el) { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); el.setAttribute('aria-label', sel === '.fr-stop' ? 'FR 红色 STOP 测试键，模拟过载脱扣' : 'FR 蓝色 RESET 复位键'); }
  }
}

/* 把顶部吸顶栏的真实高度写入 --top-shell-h：页签换行、模式切换或窗口缩放后，
   侧栏吸顶偏移与 Toast 位置都会跟着更新，不会被吸顶栏盖住。 */
function syncTopShellHeight() {
  const shell = document.querySelector('.top-shell');
  if (!shell) return;
  const h = Math.ceil(shell.getBoundingClientRect().height);
  if (h > 0) document.documentElement.style.setProperty('--top-shell-h', h + 'px');
}

function init() {
  hydrateState();
  applyLayout();
  applySidebarState();
  buildStaticSvg();
  buildPalette();
  renderTaskTabs();
  syncTopShellHeight();
  const shell = document.querySelector('.top-shell');
  if (shell && typeof ResizeObserver === 'function') new ResizeObserver(syncTopShellHeight).observe(shell);
  // 画布帧尺寸变化（窗口缩放、侧栏收起/展开、跨 1100px 断点、地址栏显隐）后重算基准视口
  if (canvasFrame && typeof ResizeObserver === 'function') new ResizeObserver(() => { if (BOARD) syncBoardView(false); }).observe(canvasFrame);
  window.addEventListener('resize', () => { syncTopShellHeight(); if (BOARD) syncBoardView(false); });
  bindEvents();
  resetTimer();
  startTimer();
  recomputeRoutes();
  runSimulation({ quiet: true });
  updateTaskTabsState();
  saveState();
}

// 供无头浏览器自检与调试使用的只读/受控接口（不参与正常交互）
window.__elecSim = {
  getState: () => ({
    mode: state.mode, taskId: state.taskId, selectedColor: state.selectedColor,
    showRef: state.showRef, sideTab: state.sideTab, sideCollapsed: !!state.sideCollapsed,
    refSchematic: (getRefSchematic(state.taskId) || {}).id || null,
    lightboxOpen: refView.open,
    layoutId: currentTask().layout.id,
    board: { width: BOARD.width, height: BOARD.height },
    componentCount: currentLayout().components.length,
    terminalCount: TERMINAL_LIST.length,
    wires: cloneWires(currentWires()),
    wireCounts: Object.fromEntries(TASKS.map(t => [t.id, (state.wiresByTask[t.id] || []).length])),
    devices: JSON.parse(JSON.stringify(state.devices)),
    sim: state.sim ? {
      shortCircuit: state.sim.shortCircuit, tripped: state.sim.tripped, iterations: state.sim.iterations, stable: state.sim.stable,
      km: { KM1: !!(state.sim.devices && state.sim.devices.KM1 && state.sim.devices.KM1.energized), KM2: !!(state.sim.devices && state.sim.devices.KM2 && state.sim.devices.KM2.energized) },
      coils: state.sim.coils ? Object.fromEntries(['KM1', 'KM2'].filter(id => state.sim.coils[id]).map(id => [id, { active: !!state.sim.coils[id].active, voltage: state.sim.coils[id].voltage, type: state.sim.coils[id].type }])) : null,
      meters: { A1: Number(state.sim.meters?.A1 || 0), A2: Number(state.sim.meters?.A2 || 0), A3: Number(state.sim.meters?.A3 || 0) },
      loads: state.sim.loads ? JSON.parse(JSON.stringify(state.sim.loads)) : null,
      lamps: { HL1: false, HL2: false },
      motor: { running: state.sim.motor.running, direction: state.sim.motor.direction, phaseLoss: state.sim.motor.phaseLoss, current: state.sim.motor.current, rpm: state.sim.motor.rpm },
      liveWireIds: state.sim.liveWireIds,
      race: state.sim.race || null,
      warnings: (state.sim.warnings || []).map(w => ({ type: w.type, comp: w.comp, voltage: w.voltage, rated: w.rated, message: w.message })),
    } : null,
    fault: state.fault ? { label: state.fault.label, message: state.fault.message, wireIds: state.fault.wireIds, trip: state.fault.trip } : null,
    selectedWireId: state.selectedWireId, pendingTerminal: state.pendingTerminal,
    check: state.checkResult ? {
      score: state.checkResult.result.score, passed: state.checkResult.result.passed,
      topologyScore: state.checkResult.result.topologyScore, colorScore: state.checkResult.result.colorScore,
      stats: state.checkResult.result.stats, errors: state.checkResult.result.errors.map(e => ({ type: e.type, text: e.text, wireId: e.wireId })),
      duplicateWires: (state.checkResult.result.duplicateWires || []).map(d => ({ wireId: d.wireId, index: d.index, from: d.from, to: d.to })),
      correctColoredRefs: state.checkResult.result.correctColoredRefs, refWireCount: state.checkResult.result.refWireCount,
      summary: state.checkResult.result.summary,
    } : null,
    checkExpanded: state.checkExpanded,
    routeCount: routeMap.size,
    undoDepth: undoStacks.get(state.taskId).length,
    redoDepth: redoStacks.get(state.taskId).length,
  }),
  // 仅用于自动化：通过真实的端子点击逻辑接线、改色、检查
  clickTerminal: (id) => handleTerminalClick(id),
  setColor: (key) => handlePaletteClick(key),
  selectWire: (id) => selectWire(id),
  deleteWire: (id) => deleteWire(id),
  setButton: (id, pressed) => setButtonPressed(id, pressed),
  toggleQF: (id) => toggleQF(id),
  toggleSwitch: (id) => toggleSwitch(id),
  switchPos: () => ({ S1: state.devices.S1.pos, S2: state.devices.S2.pos, S3: state.devices.S3.closed }),
  fr: (action) => pressFr(action),
  runCheck,
  undo, redo,
  task: (id) => switchTask(id),
  mode: (m) => setMode(m),
  autoWire: () => { document.querySelector('#modal-confirm').click(); },
  modalOpen: () => !modal.hidden,
  confirmModal: () => { if (!modal.hidden) modalConfirm.click(); },
  cancelModal: () => { if (!modal.hidden) modalCancel.click(); },
  focusWireOnBoard: () => {
    const r = routeMap.get(state.selectedWireId);
    if (!r) return null;
    return { points: r.points.map(p => ({ x: p.x, y: p.y })), isOrthogonal: r.points.every((p, i) => i === 0 || p.x === r.points[i - 1].x || p.y === r.points[i - 1].y) };
  },
  get obstacles() { return currentLayout().obstacles; },
  get terminals() { return currentLayout().terminals; },
  allRoutes: () => {
    const out = [];
    const byId = new Map(currentWires().map(w => [w.id, w]));
    for (const [id, r] of routeMap) {
      const w = byId.get(id);
      out.push({ id, points: r.points, fallback: !!r.fallback, from: w ? w.from : null, to: w ? w.to : null });
    }
    return out;
  },
  refRoutes: () => {
    const task = currentTask();
    const m = getRefRoutes(task);
    const byId = new Map(task.refWires.map(w => [w.id, w]));
    return [...m.entries()].map(([id, r]) => {
      const w = byId.get(id);
      return { id, points: r.points, fallback: !!r.fallback, from: w ? w.from : null, to: w ? w.to : null };
    });
  },
  toastLog: () => [...toastStack.querySelectorAll('.toast')].map(el => el.textContent),
  toastHistory: () => [...toastHistory],
  // 画布视图（缩放 / 平移）与侧栏折叠：供自动化验证命中 0 偏移与控制条状态
  boardView: () => ({
    z: boardView.z, cx: boardView.cx, cy: boardView.cy,
    label: zoomLabel ? zoomLabel.textContent : '',
    viewBox: boardEl.getAttribute('viewBox'),
    base: { x: boardBase.x, y: boardBase.y, w: boardBase.w, h: boardBase.h },
  }),
  clientToBoard: (x, y) => clientToBoard(x, y),
  zoomAt: (factor, clientX, clientY) => zoomBoardAt(factor, clientX, clientY),
  zoomCenter: (factor) => zoomBoardCenter(factor),
  resetView: () => resetBoardView(),
  panBy: (dx, dy) => panBoardByPx(dx, dy),
  setSideCollapsed: (flag) => setSideCollapsed(flag),
  toast: (m, t, d) => toast(m, t, d),
  clearToasts: () => clearToasts(),
};

init();
