// app.js — 高压电工实操台（多科目考证练习）：状态、渲染、交互与仿真驱动
import { WIRE_COLORS, WIRE_COLOR_BY_KEY, kindLabel } from './components.js';
import { getLayout } from './layouts.js';
import { Router, pointsToPath, midpointOfPolyline } from './router.js';
import { createDefaultDevices, simulate, MAX_ITER } from './sim-engine.js';
import { TASKS, getTask, referenceWires, checkWiring, expectedColorKey } from './tasks.js';
import { getRefSchematic } from './ref-schematics.js';
import {
  createExamSession, startExam, endExam, tickExam, examElapsed, examLocked as examSessionLocked,
  examCheckState, useExamCheck, submitExamSession, examUrgency,
  serializeExamSession, restoreExamSession,
  EXAM_CHECK_LIMIT, EXAM_WARN_SECONDS, EXAM_DANGER_SECONDS,
} from './exam-session.js';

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
const btnSubmit = $('btn-submit');
const btnRetake = $('btn-retake');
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
const timerChip = $('timer-chip');
const canvasFrame = $('canvas-frame');
const stageEl = $('canvas-stage'); // 手机端画布舞台：平移 / 缩放全部施加在它的常驻 GPU transform 上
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

// 手机端外壳节点（桌面端默认隐藏，由 layoutMobileShell 按断点搬迁节点）
const sidebarEl = $('sidebar');
const mobileCtx = $('mobile-ctx');
const mCtxText = $('m-ctx-text');
const mCtxBack = $('m-ctx-back');
const mCtxCancel = $('m-ctx-cancel');
const mCtxDelete = $('m-ctx-delete');
const mBtnPanelDock = $('m-btn-panel-dock');
const mBtnPanelRail = $('m-btn-panel-rail');
const mPanelBadgeDock = $('m-panel-badge-dock');
const mPanelBadgeRail = $('m-panel-badge-rail');
const mTaskChip = $('m-task-chip');
const mTaskNum = $('m-task-num');
const mBtnRef = $('m-btn-ref');
const mBtnMore = $('m-btn-more');
const mMoreMenu = $('m-more-menu');
const mTaskSheet = $('m-task-sheet');
const mTaskList = $('m-task-list');
const mTaskSheetClose = $('m-task-sheet-close');
const mPress = $('mobile-press');
const mCandidates = $('mobile-candidates');
const mLongtip = $('mobile-longtip');
const sideBackdrop = $('side-backdrop');
const mSheetGrab = $('m-sheet-grab');
const mSheetClose = $('m-sheet-close');
const mSlots = {
  ctx: $('m-slot-ctx'),
  dockPalette: $('m-slot-dock-palette'),
  dockUndo: $('m-slot-dock-undo'),
  railPalette: $('m-slot-rail-palette'),
  railUndo: $('m-slot-rail-undo'),
  railRedo: $('m-slot-rail-redo'),
  railFit: $('m-slot-rail-fit'),
  railCheck: $('m-slot-rail-check'),
  moreAuto: $('m-slot-more-auto'),
  moreRef: $('m-slot-more-ref'),
  moreClear: $('m-slot-more-clear'),
  moreExport: $('m-slot-more-export'),
  moreImport: $('m-slot-more-import'),
  moreRedo: $('m-slot-more-redo'),
  moreSubmit: $('m-slot-more-submit'),
  moreRetake: $('m-slot-more-retake'),
};

/* ------------------------------------------------------------------ */
/* 运行时状态                                                          */
/* ------------------------------------------------------------------ */
const state = {
  version: 1,
  mode: 'learning',              // learning | exam
  taskId: 'k31-04',
  selectedColor: 'L1',
  wiresByTask: Object.fromEntries(TASKS.map(t => [t.id, []])),      // 学习模式接线（按科目）
  examWiresByTask: Object.fromEntries(TASKS.map(t => [t.id, []])),  // 考场模式接线（按科目，与学习模式隔离）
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
  overvoltage: false,            // 运行时：220V 负载当前是否处于过压烧毁态（不持久化）
};

// 考场会话按科目分开维护（纯逻辑状态机见 exam-session.js）：deadlineAt / checksUsed / submitted / submitReason 随状态持久化。
// examSession 始终指向「当前科目的考场会话」，切换科目 / 模式后由 bindExamSession() 重新绑定。
const examSessions = new Map(TASKS.map(t => [t.id, createExamSession()]));
let examSession = examSessions.get(state.taskId);

const deviceEls = { breakers: {}, kms: {}, relay: null, buttons: {}, meters: {}, motor: null };
// 撤销/重做历史按「模式 + 科目」分开（key = mode:taskId），学习与考场的接线互不串用
const undoStacks = new Map();
const redoStacks = new Map();
for (const t of TASKS) for (const m of ['learning', 'exam']) {
  undoStacks.set(m + ':' + t.id, []);
  redoStacks.set(m + ':' + t.id, []);
}
const refRouteCache = new Map();

let wireSeq = 1;
let suppressSave = false;        // 跨标签页同步期间抑制 saveState，避免 storage 事件回环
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

// 手机端运行时状态（不写入 saveState 的 sideCollapsed）
const MOBILE_BOARD_MQ = '(max-width: 768px), (pointer: coarse) and (max-height: 500px)';
const MOBILE_ZOOM_MIN = 1;
const MOBILE_ZOOM_MAX = 6;
const MOBILE_WORK_SCALE = 0.70;     // 手机端默认工作倍率：目标屏幕缩放（CSS px / 画板单位）
const MOBILE_WORK_CX = 0.28;        // 工作取景中心：电源 / 断路器区
const MOBILE_WORK_CY = 0.20;
let mobileSheetOpen = false;        // 侧栏抽屉是否展开（手机端运行时状态，不持久化）
let mobileLayoutState = '';         // '' | 'desktop' | 'portrait' | 'landscape'
let mobileLayoutActive = false;
let mobileMoreOpen = false;
let mobileTaskSheetOpen = false;
let mobileLongpressTip = null;
const mobileReloc = new Map();      // 搬迁节点 -> { parent, index } 原位置
const mobileRelocList = [];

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
// 接线桶：学习模式与考场模式分开保存，学习接线不会被带入考场，考场作废/重考也只清考场桶
function currentBucket() { return isExam() ? state.examWiresByTask : state.wiresByTask; }
function currentWires() {
  const bucket = currentBucket();
  if (!Array.isArray(bucket[state.taskId])) bucket[state.taskId] = [];
  return bucket[state.taskId];
}
function histKey(mode = state.mode, taskId = state.taskId) { return mode + ':' + taskId; }
function undoStack(mode = state.mode, taskId = state.taskId) { return undoStacks.get(histKey(mode, taskId)); }
function redoStack(mode = state.mode, taskId = state.taskId) { return redoStacks.get(histKey(mode, taskId)); }
function getExamSession(taskId) {
  let s = examSessions.get(taskId);
  if (!s) { s = createExamSession(); examSessions.set(taskId, s); }
  return s;
}
// 把当前会话指针绑定到当前科目的考场会话（切科目 / 切模式 / 状态恢复后调用）
function bindExamSession() { examSession = getExamSession(state.taskId); return examSession; }
// 当前科目会话的只读快照（学习模式下报告为未激活）
function examSnapshot() {
  const on = isExam() && !!examSession.active;
  return {
    active: on,
    submitted: !!(on && examSession.submitted),
    locked: examLockedNow(),
    taskId: on ? examSession.taskId : null,
    durationSec: on ? examSession.durationSec : 0,
    remainingSec: on ? examSession.remainingSec : 0,
    elapsedSec: on ? examElapsed(examSession) : 0,
    checksUsed: on ? examSession.checksUsed : 0,
    checkLimit: examSession.checkLimit,
    submitReason: on ? (examSession.submitReason || '') : '',
    urgency: on ? examUrgency(examSession) : 'idle',
  };
}
function newWireId() { return 'w' + (wireSeq++); }
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60), r = s % 60;
  if (m >= 60) { const h = Math.floor(m / 60); return h + ':' + String(m % 60).padStart(2, '0') + ':' + String(r).padStart(2, '0'); }
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}
function isExam() { return state.mode === 'exam'; }
// 考场规则实现：已交卷 → 画布与器件锁定；每场「检查接线」次数上限 = EXAM_CHECK_LIMIT
// 只有「考场模式 + 当前科会话已交卷」才锁定；学习模式不会被其他科目的休眠考场会话影响
function examLockedNow() { return isExam() && examSessionLocked(examSession); }
function examMinutesOf(task) {
  const m = Number(task && task.examMinutes);
  return Number.isFinite(m) && m > 0 ? m : 30;
}
function examLockedToast() {
  if (toastStack.querySelector('.toast[data-toast-msg^="已交卷"]')) return;
  toast('已交卷：画布与器件已锁定；如需重做请点「重新开始」', 'warn', 2600);
}
function blockIfExamLocked() {
  if (!examLockedNow()) return false;
  examLockedToast();
  return true;
}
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
let lastRenderedScale = 0;       // 上一次 renderBoardView 时的屏幕绝对倍率（CSS px / 画板单位）
// 画布帧尺寸/位置缓存：只在 syncBoardView / resize / 手势起手时刷新，
// 让 renderBoardView → boardScale()/terminalInViewport() 全程走纯计算，不再同步触发 getScreenCTM()/getBoundingClientRect()
const frameRectCache = { w: 0, h: 0, left: 0, top: 0 };
function refreshFrameMetrics() {
  if (!canvasFrame) return;
  const w = canvasFrame.clientWidth || 0, h = canvasFrame.clientHeight || 0;
  let left = 0, top = 0;
  if (w > 0 && h > 0 && typeof canvasFrame.getBoundingClientRect === 'function') {
    const r = canvasFrame.getBoundingClientRect();
    left = r.left; top = r.top;
  }
  frameRectCache.w = w; frameRectCache.h = h; frameRectCache.left = left; frameRectCache.top = top;
}
// 手机端手势预览状态（v2.5）：单指平移 / 双指捏合期间与静止时都不改 #board 的 viewBox，
// 只累积屏幕位移 tx/ty（相对画布帧中心）与倍率 s，rAF 合帧写入外层 #canvas-stage 的常驻 transform；
// 抬手时把累计位移与倍率提交回 boardView 后由 renderBoardView() 重写同一条 stage transform（不清空、不重绘 viewBox）
// tx/ty/s 语义：T(q) = s * q + t（q 为相对画布帧中心的屏幕偏移），与 applyGesturePreviewFrame 的 stage 变换等价
const gesturePreview = {
  active: false, raf: 0, timer: 0, tx: 0, ty: 0, s: 1,
  z0: 1, cx0: 0, cy0: 0, w0: 0, h0: 0, scale0: 1, cx: 0, cy: 0, fw: 0, fh: 0,
  labelZ: 1,   // 上次写入缩放百分比标签时的倍率（倍率变化 ≤1% 时不写 DOM）
  mode: '',    // 当前合帧通道：'raf'（前台，严格对齐 VSync）| 'timer'（仅 document.hidden 兜底）
};
let spaceHeld = false;           // 空格按下：空格 + 左键拖拽平移
let suppressBoardClickUntil = 0; // 平移结束后抑制一次 click，避免松手时误接线 / 误选
let suppressBoardCtxUntil = 0;   // 右键拖拽平移结束后抑制一次 contextmenu，避免误删导线

function isNarrowBoardLayout() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1100px)').matches;
}
// 手机端布局断点（与 style.css 的移动媒体查询完全一致）；独立于 1100px 的平板单列断点
function isMobileBoardLayout() {
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_BOARD_MQ).matches;
}
function zoomLimits() {
  return isMobileBoardLayout() ? [MOBILE_ZOOM_MIN, MOBILE_ZOOM_MAX] : [BOARD_ZOOM_MIN, BOARD_ZOOM_MAX];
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
  // 桌面端与手机端都按画布帧实际宽高比「包含」内容区，手机端竖屏不再保留内容区自身比例，避免上下大片留白
  if (isMobileBoardLayout() || !isNarrowBoardLayout()) {
    const fw = frameRectCache.w || canvasFrame.clientWidth, fh = frameRectCache.h || canvasFrame.clientHeight;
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
  if (isMobileBoardLayout()) {
    // 手机端任何倍率仅把中心钳在内容区内：取消 z<=1 强制居中，双指捏合跨越 z=1 不再跳回中心
    boardView.cx = clamp(boardView.cx, x0, x1);
    boardView.cy = clamp(boardView.cy, y0, y1);
    return;
  }
  // 适配一屏（≤100%）始终居中；放大后只要求视口中心仍在内容区内，
  // 允许视口向内容边缘外适当延伸——这样以光标为中心缩放时，任何内容点（含边缘端子）缩放前后都保持不动
  if (boardView.z <= 1 + 1e-6) { boardView.cx = cx0; boardView.cy = cy0; return; }
  boardView.cx = clamp(boardView.cx, x0, x1);
  boardView.cy = clamp(boardView.cy, y0, y1);
}
function updateZoomLabel(z = boardView.z) {
  const [zmin, zmax] = zoomLimits();
  const pct = Math.round(z * 100);
  if (zoomLabel) zoomLabel.textContent = pct + '%';
  if (btnZoomOut) btnZoomOut.disabled = z <= zmin + 0.001;
  if (btnZoomIn) btnZoomIn.disabled = z >= zmax - 0.001;
}
// 手机端外层舞台的绝对屏幕倍率（CSS px / 画板单位）：画布帧宽 × z ÷ 基准视口宽 = fw / (base.w / z)
function mobileStageScale(z = boardView.z) {
  const fw = frameRectCache.w, baseW = boardBase.w;
  const s = fw > 0 && baseW > 0 ? fw * z / baseW : 0;
  return s > 0 && Number.isFinite(s) ? s : (lastRenderedScale > 0 ? lastRenderedScale : 1);
}
// 手机端外层舞台的 transform：把画板点 (cx, cy) 映射到画布帧中心，1 画板单位 = s 屏幕像素（transform-origin: 0 0）
function mobileStageTransform(z, cx, cy) {
  const s = mobileStageScale(z);
  const fw = frameRectCache.w, fh = frameRectCache.h;
  const tx = fw / 2 - s * cx, ty = fh / 2 - s * cy;
  return 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + s.toFixed(5) + ')';
}
function renderBoardView() {
  if (!BOARD) return;
  clampBoardCenter();
  if (isMobileBoardLayout()) {
    // v2.5 手机端：<svg id="board"> 始终保持固定完整的 viewBox 与固定像素尺寸（1 画板单位 = 1px），
    // 平移 / 缩放全部施加在外层 #canvas-stage 的常驻 transform 上；全程不修改 viewBox
    const fixedVb = '0 0 ' + BOARD.width + ' ' + BOARD.height;
    if (boardEl.getAttribute('viewBox') !== fixedVb) boardEl.setAttribute('viewBox', fixedVb);
    if (stageEl) {
      const wPx = BOARD.width + 'px', hPx = BOARD.height + 'px';
      if (stageEl.style.width !== wPx) stageEl.style.width = wPx;
      if (stageEl.style.height !== hPx) stageEl.style.height = hPx;
      const tf = mobileStageTransform(boardView.z, boardView.cx, boardView.cy);
      if (stageEl.style.transform !== tf) stageEl.style.transform = tf;
    }
  } else {
    // 桌面端保持原 viewBox 方案；切回桌面时清除外层舞台的 transform 与固定像素尺寸
    const vw = boardBase.w / boardView.z, vh = boardBase.h / boardView.z;
    const vx = boardView.cx - vw / 2, vy = boardView.cy - vh / 2;
    boardEl.setAttribute('viewBox', vx.toFixed(2) + ' ' + vy.toFixed(2) + ' ' + vw.toFixed(2) + ' ' + vh.toFixed(2));
    if (stageEl) {
      if (stageEl.style.transform) stageEl.style.transform = '';
      if (stageEl.style.width) stageEl.style.width = '';
      if (stageEl.style.height) stageEl.style.height = '';
    }
  }
  updateZoomLabel();
  refreshMobileCtxBack();
  syncOverlayScreenScale();
  lastRenderedScale = boardScale();
}
// 手机端默认工作倍率：以 boardScale ≈ 0.70 对准电源 / 断路器区（cx≈0.28W, cy≈0.20H）
function setMobileWorkView() {
  const c = boardContentRect();
  const W = c.x1 - c.x0, H = c.y1 - c.y0;
  const fw = frameRectCache.w || canvasFrame.clientWidth;
  const baseScale = fw > 0 && boardBase.w > 0 ? fw / boardBase.w : 0;
  const z = baseScale > 0 ? clamp(MOBILE_WORK_SCALE / baseScale, MOBILE_ZOOM_MIN, MOBILE_ZOOM_MAX) : MOBILE_ZOOM_MIN;
  boardView.z = z;
  boardView.cx = clamp(c.x0 + W * MOBILE_WORK_CX, c.x0, c.x1);
  boardView.cy = clamp(c.y0 + H * MOBILE_WORK_CY, c.y0, c.y1);
  boardViewReady = true;
}
// reset=true：桌面端回到「适配一屏」（100%），手机端进入默认工作倍率（切科 / 跨断点进入手机布局）；
// reset=false：按新尺寸重算基准视口。手机端传 { preserveScale: true }（旋转 / 地址栏显隐）时，
// 按变化前的 boardScale 反推 z，保持取景中心与屏幕绝对缩放不漂移。
function syncBoardView(reset = false, opts = {}) {
  if (!BOARD) return;
  refreshFrameMetrics();
  const mobile = isMobileBoardLayout();
  const fw = frameRectCache.w;
  // 旋转 / 地址栏显隐时画布帧已先改变尺寸，实时 CTM 不再代表旋转前的屏幕倍率；
  // 这里用上一次渲染时记录的绝对倍率反推 z，保证取景中心与屏幕倍率不漂移
  const prevScale = opts.preserveScale && lastRenderedScale > 0 ? lastRenderedScale : (boardViewReady && fw > 0 ? boardScale() : 0);
  const prevCx = boardView.cx, prevCy = boardView.cy;
  boardBase = computeBoardBase();
  if (reset || !boardViewReady) {
    if (mobile) {
      setMobileWorkView();
    } else {
      boardView.z = 1; boardView.cx = boardBase.cx; boardView.cy = boardBase.cy; boardViewReady = true;
    }
  } else if (mobile && opts.preserveScale && prevScale > 0 && fw > 0 && boardBase.w > 0) {
    const z = clamp(prevScale * boardBase.w / fw, MOBILE_ZOOM_MIN, MOBILE_ZOOM_MAX);
    boardView.z = z;
    boardView.cx = prevCx; boardView.cy = prevCy;
  }
  const [zmin, zmax] = zoomLimits();
  boardView.z = clamp(boardView.z, zmin, zmax);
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
// 画布屏幕绝对倍率（CSS px / 画板单位）：用缓存帧宽 ÷ 当前 viewBox 宽度纯算，
// 避免在 renderBoardView() 里同步调用 getScreenCTM() 触发布局；缓存缺失时回退上次渲染倍率
function boardScale() {
  const fw = frameRectCache.w;
  const z = boardView.z > 0 ? boardView.z : 1;
  const vw = boardBase.w / z;
  if (fw > 0 && vw > 0) {
    const s = fw / vw;
    if (Number.isFinite(s) && s > 0) return s;
  }
  return lastRenderedScale > 0 ? lastRenderedScale : 1;
}
// 以视口内某客户端点为中心缩放：缩放前后该点下的画板坐标保持不变
function zoomBoardAt(factor, clientX, clientY) {
  if (!BOARD) return;
  const z0 = boardView.z;
  const [zmin, zmax] = zoomLimits();
  const z1 = clamp(z0 * factor, zmin, zmax);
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

/* ---------------- 手机端手势 GPU 预览（rAF 合帧 + transform） ---------------- */
function cancelGesturePreviewFrame() {
  const gp = gesturePreview;
  if (gp.raf) {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(gp.raf);
    else clearTimeout(gp.raf);
    gp.raf = 0;
  }
  if (gp.timer) { clearTimeout(gp.timer); gp.timer = 0; }
  gp.mode = '';
}
function beginGesturePreview() {
  if (!BOARD || gesturePreview.active) return;
  refreshFrameMetrics();
  cancelGesturePreviewFrame();
  const gp = gesturePreview;
  gp.fw = frameRectCache.w; gp.fh = frameRectCache.h;
  gp.z0 = boardView.z; gp.cx0 = boardView.cx; gp.cy0 = boardView.cy;
  gp.w0 = boardBase.w / boardView.z; gp.h0 = boardBase.h / boardView.z;
  gp.scale0 = gp.fw > 0 && gp.w0 > 0 ? gp.fw / gp.w0 : boardScale();
  gp.cx = gp.fw / 2; gp.cy = gp.fh / 2;
  gp.tx = 0; gp.ty = 0; gp.s = 1;
  gp.labelZ = gp.z0;
  gp.active = true;
  if (canvasFrame) canvasFrame.classList.add('is-gesturing');
  // 注意：不在这里开关 #board / #canvas-stage 的 will-change —— 合成层由 #canvas-stage 常驻（CSS），
  // 避免 iOS WebKit 每趟手势重建 / 销毁 GPU 纹理
}
// 手势预览累计状态 (tx, ty, s) → 外层舞台 transform：
// 提交态把画板点 x 映射到屏幕 c + scale0*(x - cx0)；预览再绕画布帧中心施加 T(q)=s*q+t，合成为 c + t + s*scale0*(x - cx0)
function gesturePreviewStageTransform(gp) {
  const sAbs = gp.scale0 * gp.s;
  const tx = gp.fw / 2 + gp.tx - sAbs * gp.cx0;
  const ty = gp.fh / 2 + gp.ty - sAbs * gp.cy0;
  return 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + sAbs.toFixed(5) + ')';
}
function applyGesturePreviewFrame() {
  const gp = gesturePreview;
  if (!gp.active) return;
  // 每帧只写外层舞台 transform（零其余 DOM 读写）；纯平移帧不调用 updateZoomLabel()
  if (stageEl) {
    const tf = gesturePreviewStageTransform(gp);
    if (stageEl.style.transform !== tf) stageEl.style.transform = tf;
  }
  // 缩放百分比仅在倍率变化超过 1% 时更新；抬手 / 提交时由 renderBoardView() 无条件更新
  const zCur = gp.z0 * gp.s;
  if (gp.labelZ > 0 && Math.abs(zCur - gp.labelZ) / gp.labelZ > 0.01) {
    gp.labelZ = zCur;
    updateZoomLabel(zCur);
  }
  // 基于最新 (tx, ty, s) 刷新「回到端子」显隐（无 pendingTerminal 或结果未变时不写 DOM）
  refreshMobileCtxBack();
}
function flushGesturePreviewFrame() {
  const gp = gesturePreview;
  if (gp.raf) {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(gp.raf);
    gp.raf = 0;
  }
  if (gp.timer) { clearTimeout(gp.timer); gp.timer = 0; }
  gp.mode = '';
  applyGesturePreviewFrame();
}
function scheduleGesturePreviewFrame() {
  const gp = gesturePreview;
  if (gp.raf || gp.timer) return; // 同一帧内多次 pointermove 合并为一次 transform 写入
  if (typeof document !== 'undefined' && document.hidden) {
    // 仅后台 / 隐藏页面（rAF 被浏览器暂停）才用 16ms 定时器兜底刷出预览
    gp.mode = 'timer';
    gp.timer = setTimeout(() => { gp.timer = 0; gp.mode = ''; applyGesturePreviewFrame(); }, 16);
    return;
  }
  // 前台可见：只用 requestAnimationFrame 严格对齐 VSync，不再挂 setTimeout(16) 抢跑
  if (typeof requestAnimationFrame === 'function') {
    gp.mode = 'raf';
    gp.raf = requestAnimationFrame(flushGesturePreviewFrame);
  } else {
    gp.mode = 'timer';
    gp.timer = setTimeout(() => { gp.timer = 0; gp.mode = ''; applyGesturePreviewFrame(); }, 16);
  }
}
function previewPanByPx(dx, dy) {
  if (!BOARD) return;
  if (!gesturePreview.active) beginGesturePreview();
  if (!gesturePreview.active) return;
  gesturePreview.tx += dx;
  gesturePreview.ty += dy;
  scheduleGesturePreviewFrame();
}
function previewZoomAt(factor, clientX, clientY) {
  if (!BOARD) return;
  if (!gesturePreview.active) beginGesturePreview();
  if (!gesturePreview.active) return;
  const gp = gesturePreview;
  const [zmin, zmax] = zoomLimits();
  const zCur = gp.z0 * gp.s;
  const z1 = clamp(zCur * factor, zmin, zmax);
  if (Math.abs(z1 - zCur) < 1e-6) return;
  const f = z1 / zCur;
  // 以双指中点（相对画布帧中心）为锚：当前预览变换 T(q)=s*q+t 先绕锚点缩放 f
  const ax = clientX - frameRectCache.left - gp.cx;
  const ay = clientY - frameRectCache.top - gp.cy;
  gp.tx = f * gp.tx + (1 - f) * ax;
  gp.ty = f * gp.ty + (1 - f) * ay;
  gp.s = z1 / gp.z0;
  scheduleGesturePreviewFrame();
}
// 抬手 / 取消时：把预览累计的位移与倍率提交回 boardView；不清空舞台 transform、不重绘 viewBox，
// 由 renderBoardView() 按提交后的 (z, cx, cy) 重写出等价的一条 stage transform（视觉无跳变、无起手 / 抬手顿挫）
function commitGesturePreview() {
  cancelGesturePreviewFrame();
  if (!gesturePreview.active) return false;
  const gp = gesturePreview;
  gp.active = false;
  const [zmin, zmax] = zoomLimits();
  const z1 = clamp(gp.z0 * gp.s, zmin, zmax);
  const sEff = gp.z0 > 0 ? z1 / gp.z0 : 1;
  const scale1 = gp.scale0 * sEff;
  if (scale1 > 0) {
    boardView.z = z1;
    // 推导：预览把画板帧局部点 q 变为 q' = s*q + t；提交后视图中心 cx1 满足
    // 同一画板点的屏幕位置不变 → cx1 = cx0 - tx / (scale0 * sEff)，cy1 同理（手机端随后按内容区钳制）
    boardView.cx = gp.cx0 - gp.tx / scale1;
    boardView.cy = gp.cy0 - gp.ty / scale1;
  }
  if (canvasFrame) canvasFrame.classList.remove('is-gesturing');
  renderBoardView(); // 手机端：固定 viewBox + 重写 stage transform；桌面端（理论上不走手势）：viewBox
  return true;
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

function hydrateState(rawArg) {
  let parsed = null;
  try {
    const raw = rawArg !== undefined ? rawArg : localStorage.getItem(STORAGE_KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('[electrician-sim] 读取本地状态失败，使用默认状态。', err);
    parsed = null;
  }
  if (!parsed || typeof parsed !== 'object' || Number(parsed.version) !== 1) return false;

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

  const examSource = parsed.examWiresByTask && typeof parsed.examWiresByTask === 'object' && !Array.isArray(parsed.examWiresByTask)
    ? parsed.examWiresByTask : {};

  let maxSuffix = 0;
  for (const list of [...Object.values(source), ...Object.values(examSource)]) {
    if (!Array.isArray(list)) continue;
    for (const w of list) {
      const m = /^w(\d+)$/.exec(String(w && w.id || ''));
      if (m) maxSuffix = Math.max(maxSuffix, Number(m[1]));
    }
  }
  wireSeq = Math.max(1, Number(parsed.nextId) || 1, maxSuffix + 1);

  // 学习模式接线与考场模式接线各自按科目恢复（共用已用 id 集合，避免重号）
  const usedIds = new Set();
  for (const t of TASKS) {
    const seenPairs = new Set();
    state.wiresByTask[t.id] = sanitizeStoredWires(source[t.id], usedIds, seenPairs, t.layout.terminals);
  }
  for (const t of TASKS) {
    const seenPairs = new Set();
    state.examWiresByTask[t.id] = sanitizeStoredWires(examSource[t.id], usedIds, seenPairs, t.layout.terminals);
  }

  // 分科考场会话：deadlineAt 是绝对时间戳，恢复时按 deadlineAt - now 重算剩余秒数；
  // 已过 deadlineAt 且未交卷的会话在进入考场（启动恢复 / 切科 / 切入考场）时立即 submitExam('timeout') 自动交卷锁定。
  const savedSessions = parsed.examSessions && typeof parsed.examSessions === 'object' && !Array.isArray(parsed.examSessions)
    ? parsed.examSessions : null;
  const now = Date.now();
  for (const t of TASKS) {
    const saved = savedSessions ? savedSessions[t.id] : null;
    const restored = restoreExamSession(saved, { taskId: t.id, minutes: examMinutesOf(t), now });
    examSessions.set(t.id, restored || createExamSession());
  }
  bindExamSession();
  return true;
}

// 把各科进行中 / 已交卷的考场会话序列化为可持久化的纯数据（未开始的会话不写入）
function serializeExamSessions(now = Date.now()) {
  const out = {};
  for (const t of TASKS) {
    const data = serializeExamSession(examSessions.get(t.id), now);
    if (data) out[t.id] = data;
  }
  return out;
}

function statePayload() {
  return {
    version: 1,
    mode: state.mode,
    taskId: state.taskId,
    wireColor: state.selectedColor,
    showRef: state.showRef,
    sideCollapsed: state.sideCollapsed,
    wiresByTask: state.wiresByTask,
    examWiresByTask: state.examWiresByTask,
    examSessions: serializeExamSessions(),
    nextId: wireSeq,
  };
}

// 清空所有「模式 + 科目」的撤销/重做栈（跨标签页同步 / 重置默认状态时使用）
function clearAllHistory() {
  for (const list of undoStacks.values()) list.length = 0;
  for (const list of redoStacks.values()) list.length = 0;
}

// 恢复出厂默认状态（本地状态缺失或非法时使用；不写入 localStorage，由下一次真实操作持久化）
function resetStateToDefaults() {
  state.mode = 'learning';
  state.taskId = 'k31-04';
  state.selectedColor = 'L1';
  state.showRef = false;
  state.sideCollapsed = false;
  state.wiresByTask = Object.fromEntries(TASKS.map(t => [t.id, []]));
  state.examWiresByTask = Object.fromEntries(TASKS.map(t => [t.id, []]));
  for (const t of TASKS) examSessions.set(t.id, createExamSession());
  wireSeq = 1;
  clearAllHistory();
  bindExamSession();
}

// 用于比较「实质状态是否变化」的稳定键：忽略 remainingSec（按 now 现算的易变字段），
// 只保留会话的持久字段，避免两个标签页因 remainingSec 秒级变化互相回写形成 storage 事件回环
function stableStateKey(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const sessions = {};
  const examSessionsObj = payload.examSessions && typeof payload.examSessions === 'object' ? payload.examSessions : {};
  for (const t of TASKS) {
    const s = examSessionsObj[t.id];
    if (!s) continue;
    sessions[t.id] = {
      durationSec: s.durationSec, startedAt: s.startedAt, deadlineAt: s.deadlineAt,
      checksUsed: s.checksUsed, submitted: s.submitted, submittedAt: s.submittedAt, submitReason: s.submitReason,
    };
  }
  return JSON.stringify({
    version: payload.version, mode: payload.mode, taskId: payload.taskId, wireColor: payload.wireColor,
    showRef: payload.showRef, sideCollapsed: payload.sideCollapsed,
    wiresByTask: payload.wiresByTask, examWiresByTask: payload.examWiresByTask,
    examSessions: sessions, nextId: payload.nextId,
  });
}

function saveState() {
  if (suppressSave) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(statePayload()));
  } catch (err) {
    console.warn('[electrician-sim] 保存本地状态失败。', err);
  }
}

// 仅当实质状态确实变化（如过期会话自动交卷、被篡改的 deadlineAt 被钳制）时写回本地存储
function persistStateIfChanged() {
  try {
    const next = statePayload();
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (err) { stored = null; }
    if (stableStateKey(next) === stableStateKey(stored)) return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch (err) {
    console.warn('[electrician-sim] 同步写入本地状态失败。', err);
    return false;
  }
}

// 跨标签页同步：同源其他标签页写入学习模式状态 / 变更考场会话（交卷、重开、作废、切科等）时，
// 本页按事件携带的 newValue 重建全部状态；若本页原本处于考场态而新状态已非考场（或已交卷），
// 会立即解除考场接线、清空其撤销栈并重新渲染/锁定，避免「一边考试、一边在另一标签页看诊断」。
function syncFromExternalState(raw) {
  if (suppressSave) return;
  const prevMode = state.mode;
  const prevSession = examSessions.get(state.taskId);
  const wasExam = prevMode === 'exam' && !!(prevSession && prevSession.active);
  suppressSave = true;
  let hydrated = false;
  try {
    closeMobileTransient();
    cancelMobileTouch('storage');
    endBoardPan();
    closeModal(false);
    closeRefLightbox(false);
    clearToasts();
    activePointerButton = null;
    clearAllHistory();
    hydrated = hydrateState(raw === undefined || raw === null ? '' : String(raw));
    if (!hydrated) resetStateToDefaults();
    // 运行时瞬时状态全部作废
    state.pendingTerminal = null;
    state.hoverTerminal = null;
    state.selectedWireId = null;
    state.checkResult = null;
    state.checkExpanded = false;
    state.overvoltage = false;
    resetDevices();
    hideTooltipOnly();
    applyLayout();
    applySidebarState();
    buildStaticSvg(); // 内部 syncBoardView(true) 重建基准视口
    updateTaskTabsState();
    const timing = beginTimingForMode();
    recomputeRoutes();
    runSimulation({ quiet: true });
    if (timing === 'expired') submitExam('timeout'); // 其他标签页写入了已过截止时间的会话：本页立即自动交卷锁定
    renderAllDynamic();
  } finally {
    suppressSave = false;
  }
  if (hydrated) persistStateIfChanged();
  const modeChanged = state.mode !== prevMode;
  if (wasExam || modeChanged) toast('检测到其他标签页写入，已同步最新状态', 'info', 2800);
}

function onWindowStorage(e) {
  if (!e) return;
  if (e.key !== null && e.key !== STORAGE_KEY) return;
  if (e.storageArea && e.storageArea !== localStorage) return;
  syncFromExternalState(e.newValue);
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
  updateOvervoltageState(sim, quiet);
  renderAllDynamic();
}

// 220V 负载过压烧毁（> 额定 220V，如 L-L 380V）：记录当前状态；
// 考场模式只在「刚出现」时给一条不泄露端子的现象级提示，并由 renderFaultBanner 常驻显示中性横幅
function updateOvervoltageState(sim, quiet) {
  const next = !!(sim && !sim.shortCircuit && (sim.warnings || []).some(w => w && w.type === 'overvoltage'));
  const fresh = next && !state.overvoltage;
  state.overvoltage = next;
  if (fresh && isExam() && !quiet) {
    clearToasts();
    toast('检测到过压烧毁异常，请排查电源接线', 'warn', 3600);
  }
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
  const setLoadAttrs = (el, st, onKey) => {
    if (!el) return;
    el.dataset[onKey] = st && st[onKey] ? 'true' : 'false';
    // 过压烧毁：运行标志为 false，另加 data-burned 供渲染层置熄灭/焦黑异常态
    if (st && st.burned) el.dataset.burned = 'true'; else delete el.dataset.burned;
  };
  if (loads) {
    setLoadAttrs(layerComponents.querySelector('.lamp[data-comp="LAMP"]'), loads.lamp, 'lit');
    setLoadAttrs(layerComponents.querySelector('.tube[data-comp="TUBE"]'), loads.tube, 'lit');
    setLoadAttrs(layerComponents.querySelector('.ballast[data-comp="BALLAST"]'), loads.ballast, 'live');
    const socketEl = layerComponents.querySelector('.socket[data-comp="XS"]');
    setLoadAttrs(socketEl, loads.socket, 'live');
    if (socketEl) socketEl.dataset.peOk = loads.socket && loads.socket.peOk ? 'true' : 'false';
    setLoadAttrs(layerComponents.querySelector('.spd[data-comp="SPD"]'), loads.spd, 'live');
  }
  // 指示灯 HL1 / HL2（K31-03 / K31-04 / K31-05）：过压烧毁时同样熄灭并标 data-burned
  layerComponents.querySelectorAll('.lamp[data-hl]').forEach(el => {
    const id = el.dataset.hl;
    const st = sim && sim.lights && sim.lights[id];
    setLoadAttrs(el, st, 'lit');
  });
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
      + (selected ? '<path class="wire-select-halo" d="' + d + '" style="stroke-width:' + (11 * overlayK()).toFixed(2) + 'px"/>' : '')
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

// 手机端浮层（电位光晕 / 起点环 / 故障红圈 / 选中 halo）按 1/boardScale() 放大，保持屏幕尺寸恒定；
// 桌面端固定为 1（不改变既有像素观感）
function overlayK() {
  if (!isMobileBoardLayout()) return 1;
  return clamp(1 / boardScale(), 0.9, 4);
}

function renderOverlay() {
  let html = '';
  const sim = state.sim;
  const k = overlayK();
  const f = (n) => (n * k).toFixed(2);

  // 学习模式：端子电位光晕
  if (!isExam() && sim && sim.nodePotentials && !sim.shortCircuit) {
    for (const t of TERMINAL_LIST) {
      const pot = sim.nodePotentials[t.id];
      if (!pot || !pot.live || !pot.phase) continue;
      if (pot.sources && pot.sources.length > 1) continue;
      const col = PHASE_COLOR[pot.phase];
      if (!col) continue;
      html += '<circle class="pot-halo" cx="' + t.x + '" cy="' + t.y + '" r="' + f(12.5) + '" fill="none" stroke="' + col + '" stroke-width="' + f(1.9) + '" opacity="0.78"/>';
    }
  }

  // 接线起点
  if (state.pendingTerminal && TERMINALS[state.pendingTerminal]) {
    const t = TERMINALS[state.pendingTerminal];
    html += '<g class="pending-terminal" data-pending="' + esc(t.id) + '">'
      + '<circle class="pending-ring" cx="' + t.x + '" cy="' + t.y + '" r="' + f(14) + '" style="stroke-width:' + f(2.4) + 'px"/>'
      + '<circle class="pending-core" cx="' + t.x + '" cy="' + t.y + '" r="' + f(4.6) + '"/>'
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
        + '<circle class="fault-ring" r="' + f(21) + '" style="stroke-width:' + f(3.2) + 'px"/><path class="fault-cross" d="M -9 -9 L 9 9 M 9 -9 L -9 9" style="stroke-width:' + f(3) + 'px" transform="scale(' + k.toFixed(3) + ')"/>'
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
  if (!state.fault && isExam() && state.overvoltage) {
    // 考场模式过压烧毁：只给现象级中性提示，不泄露具体负载端子
    faultBanner.hidden = false;
    faultBanner.classList.add('is-warn');
    faultBanner.innerHTML = '<span class="fb-icon">!</span><span><strong>过压烧毁</strong>：检测到过压烧毁异常，请排查电源接线。</span>';
    return;
  }
  if (!state.fault) {
    faultBanner.hidden = true;
    faultBanner.classList.remove('is-warn');
    faultBanner.innerHTML = '';
    return;
  }
  faultBanner.hidden = false;
  faultBanner.classList.remove('is-warn');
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
  // 手机端科目列表（底部弹层）复用同一份页签标记：独立的容器与 id，不与顶栏 taskTabs 重复
  if (mTaskList) mTaskList.innerHTML = '<div class="task-tabs" role="tablist" aria-label="实操科目">' + taskTabs.innerHTML + '</div>';
}

function updateTaskTabsState() {
  let activeTab = null;
  taskTabs.querySelectorAll('.task-tab').forEach(btn => {
    const on = btn.dataset.task === state.taskId;
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
    if (on) activeTab = btn;
  });
  if (mTaskList) mTaskList.querySelectorAll('.task-tab').forEach(btn => {
    const on = btn.dataset.task === state.taskId;
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
  });
  if (mTaskNum) mTaskNum.textContent = currentTask().badge;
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
  const exam = isExam();
  const submitted = exam && examSession.submitted;
  // data-exam-state：off（学习或未开始）| active（考试进行中）| submitted（已交卷锁定），供 CSS 与自检使用
  appEl.dataset.examState = !exam ? 'off' : (examSession.submitted ? 'submitted' : (examSession.active ? 'active' : 'off'));
  if (exam) {
    if (submitted) {
      modeHint.innerHTML = '<strong>考场模式</strong> · 已交卷 · 画布与器件已锁定';
      modeHint.title = '已交卷：画布与器件只读，错误端子明细已解锁供复盘；切换科目会保留各科考场进度，点「重新开始」可清空本科接线重开一场';
    } else {
      modeHint.innerHTML = '<strong>考场模式</strong> · 限时 ' + formatTime(examSession.durationSec) + ' · 检查 ' + EXAM_CHECK_LIMIT + ' 次 · 交卷后锁定';
      modeHint.title = '考场模式：倒计时归零自动交卷；说明、带电高亮与实时诊断已关闭；「检查接线」每场 ' + EXAM_CHECK_LIMIT + ' 次，仅显示分数与扣分项统计；交卷后锁定画布并解锁错误明细';
    }
  } else {
    modeHint.innerHTML = '<strong>学习模式</strong> · 悬停看端子说明 · 带电发光 · 实时诊断';
    modeHint.title = '学习模式：悬停端子看说明、带电导线发光、诊断具体到端子与线色';
  }
  btnAuto.disabled = exam;
  btnRef.disabled = exam;
  // 考场禁用导入：按钮置灰，文件选择与 applyImport 入口另有防护
  btnImport.disabled = exam;
  btnImport.title = exam ? '考场模式已禁用导入接线' : '从 JSON 导入接线';
  // 考场禁用导出：按钮置灰（桌面与手机「更多」菜单复用同一节点），导出入口 exportWires 另有拦截
  btnExport.disabled = exam;
  btnExport.title = exam ? '考场模式已禁用导出接线' : '把当前科目接线导出为 JSON 文件';
  btnAuto.title = exam ? '考场模式已禁用一键自动接好' : '一键按标准参考接线接好并合闸演示';
  btnRef.title = exam ? '考场模式已禁用参考接线' : '在学习模式显示/隐藏半透明虚线参考接线';
  btnRef.setAttribute('aria-pressed', !exam && state.showRef ? 'true' : 'false');
  // 考场专用按钮：交卷（进行中显示）/ 重新开始（交卷后显示）；显隐由 CSS 按 data-mode / data-exam-state 控制
  if (btnCheck) {
    btnCheck.classList.toggle('is-exam-locked', !!(exam && (submitted || !examCheckState(examSession).allowed)));
    const checkState = exam ? examCheckState(examSession) : { allowed: true, reason: '' };
    if (exam && !submitted && checkState.reason === 'exhausted') btnCheck.title = '本场「检查接线」机会已用完，请直接交卷查看结果与明细';
    else if (submitted) btnCheck.title = '已交卷，不可再次检查';
    else btnCheck.title = exam ? '考场模式每场仅可检查 ' + EXAM_CHECK_LIMIT + ' 次，仅显示分数与扣分项统计' : '检查接线：核对拓扑与线色并给出得分';
  }
  if (btnSubmit) {
    btnSubmit.disabled = !exam || submitted || !examSession.active;
    btnSubmit.title = '交卷：锁定画布与器件，并解锁错误明细供复盘';
  }
  if (btnRetake) btnRetake.title = '重新开始：清空当前科目的考场接线与撤销历史，重置倒计时与检查次数并解锁画布（从零重考）';
  updateTimerDisplay();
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
    const submitted = examSession.submitted;
    const leftChecks = Math.max(0, examSession.checkLimit - examSession.checksUsed);
    panelTask.innerHTML =
      '<div class="panel-badge-row"><span class="badge badge-amber">考场模式</span><span class="badge badge-blue">' + esc(t.badge) + '</span><span class="badge badge-gray">' + esc(t.difficulty) + '</span><span class="badge badge-gray">限时 ' + examMinutesOf(t) + ' 分钟</span></div>'
      + '<h2 class="panel-title">' + esc(t.title) + '</h2>'
      + '<p class="panel-sub">' + esc(t.summary) + '</p>'
      + '<div class="exam-note"><strong>考场规则</strong>仅显示题目要求：端子悬停说明、带电高亮、实时诊断与参考接线均已关闭；短路时只保留机械跳闸与简短提示；过压等异常只给现象级提示，不指出具体端子。'
      + '本场限时 ' + examMinutesOf(t) + ' 分钟，倒计时归零自动交卷。「检查接线」每场仅 ' + EXAM_CHECK_LIMIT + ' 次，只给出分数与扣分项统计，交卷前不显示错误端子明细。'
      + '交卷后画布与器件立即锁定、不可再接线或操作器件，错误端子明细同时解锁供复盘。考场内切换科目会原样保留各科的倒计时、已用检查次数与交卷状态，切回即恢复；如需重做本科，请点「重新开始」（清空本科接线与撤销历史后从零重考，倒计时与检查次数重置）。切回学习模式需确认，确认后本科考场会话作废并清空考场接线。</div>'
      + '<div class="section-title teal">可用操作</div>'
      + '<div class="info-card"><strong>接线：</strong>选线色 → 点击起点端子 → 点击终点端子。<br><strong>器件：</strong>' + esc(t.controls) + '<br><strong>检查：</strong>完成接线后点击「检查接线」（本场剩余 ' + (submitted ? 0 : leftChecks) + ' 次）。<br><strong>交卷：</strong>' + (submitted ? '已交卷，画布与器件已锁定；可在「检查结果」查看明细复盘，或点「重新开始」重考。' : '点击顶部「交卷」锁定并解锁明细；倒计时归零会自动交卷。') + '</div>';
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
    if (isExam()) {
      const left = Math.max(0, examSession.checkLimit - examSession.checksUsed);
      panelCheck.innerHTML = '<div class="check-empty"><span class="big-ico">☑</span>尚未检查。考场模式每场仅可「检查接线」' + EXAM_CHECK_LIMIT + ' 次（剩余 ' + left + ' 次），只显示分数与扣分项统计；错误端子明细在交卷后解锁供复盘。</div>';
      return;
    }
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
    // 考场模式：交卷前一律不显示错误端子明细（无明细按钮、无错误列表）；
    // 交卷（手动或超时自动）后自动解锁，可自由收起/展开供复盘
    const fresh = cr.wireSig === wiresSignature(currentWires());
    if (examSession.submitted) {
      const canExpand = !!state.checkExpanded;
      html += '<div class="check-actions"><span class="badge badge-teal">已交卷</span><button type="button" class="btn btn-ghost" data-check-toggle="1" aria-expanded="' + (canExpand ? 'true' : 'false') + '">' + (canExpand ? '收起明细' : '查看明细') + '</button>'
        + '<span class="check-lock-hint">已交卷' + (examSession.submitReason === 'timeout' ? '（超时自动交卷）' : '') + '：错误端子明细已解锁，可展开逐一复盘。</span></div>';
      if (canExpand) html += errorListHtml(r);
    } else {
      const left = Math.max(0, examSession.checkLimit - examSession.checksUsed);
      html += '<div class="check-actions"><span class="badge badge-amber">明细已锁定</span><span class="check-lock-hint">'
        + (fresh
          ? '交卷前不显示错误端子明细；本场检查机会剩余 ' + left + '/' + examSession.checkLimit + ' 次，交卷后自动解锁明细供复盘。'
          : '检查后接线已改动，以上统计已过期；交卷时会按最终接线重新评分并解锁明细。')
        + '</span></div>';
    }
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
  renderMobileBadges();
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
  renderMobileCtx();
}

function renderToolbarState() {
  btnUndo.disabled = undoStack().length === 0;
  btnRedo.disabled = redoStack().length === 0;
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
function toast(message, type = 'info', duration = 2400, action = null) {
  const icons = { info: 'ℹ', success: '✓', warn: '!', error: '✕' };
  if (!toastStack) return;
  const text = String(message ?? '');
  const kind = icons[type] ? type : 'info';
  toastHistory.push(text);
  if (toastHistory.length > 80) toastHistory.splice(0, toastHistory.length - 80);
  // 仍在显示的条目（正在淡出的 is-leaving 条目不占名额）
  const active = () => Array.from(toastStack.children).filter(el => !el.classList.contains('is-leaving'));
  // ① 同文案去重：同一条提示仍在显示时不新增条目，只重置停留计时；若这次带了操作按钮（如「撤销」），替换旧条目以便按钮生效
  const sameMsg = Array.from(toastStack.children).find(el => el.dataset.toastMsg === text);
  if (sameMsg && !sameMsg.classList.contains('is-leaving')) {
    if (!action || sameMsg.querySelector('.toast-action')) { armToastTimer(sameMsg, duration); return; }
    removeToast(sameMsg);
  }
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
  el.innerHTML = '<span class="toast-ico">' + icons[kind] + '</span><span class="toast-msg">' + esc(text) + '</span>'
    + (action && action.label ? '<button type="button" class="toast-action">' + esc(action.label) + '</button>' : '');
  if (action && action.label && typeof action.onClick === 'function') {
    const btn = el.querySelector('.toast-action');
    if (btn) btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      removeToast(el);
      try { action.onClick(); } catch (err) { console.warn('[electrician-sim] Toast 操作失败。', err); }
    });
  }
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
  if (examLockedNow()) return; // 已交卷：任何接线改动一律拦截
  const key = histKey();
  if (opts.history !== false) {
    const stack = undoStacks.get(key);
    stack.push(cloneWires(currentWires()));
    if (stack.length > MAX_HISTORY) stack.shift();
    redoStacks.get(key).length = 0;
  }
  currentBucket()[state.taskId] = cloneWires(nextWires);
  afterWiresChanged();
  if (opts.toastText) toast(opts.toastText, opts.toastType || 'success');
}

function undo() {
  if (blockIfExamLocked()) return;
  const stack = undoStack();
  if (!stack.length) { toast('没有可撤销的操作', 'info', 1600); return; }
  const redo = redoStack();
  redo.push(cloneWires(currentWires()));
  if (redo.length > MAX_HISTORY) redo.shift();
  currentBucket()[state.taskId] = stack.pop();
  afterWiresChanged();
  toast('已撤销', 'info', 1500);
}

function redo() {
  if (blockIfExamLocked()) return;
  const stack = redoStack();
  if (!stack.length) { toast('没有可重做的操作', 'info', 1600); return; }
  const undo = undoStack();
  undo.push(cloneWires(currentWires()));
  if (undo.length > MAX_HISTORY) undo.shift();
  currentBucket()[state.taskId] = stack.pop();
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
  if (blockIfExamLocked()) return;
  const wires = currentWires();
  const idx = wires.findIndex(w => w.id === id);
  if (idx < 0) return;
  if (state.selectedWireId === id) state.selectedWireId = null;
  const wire = wires[idx];
  const next = wires.filter(w => w.id !== id);
  commitWires(next, { history: true });
  if (opts.toast !== false) {
    const msg = '已删除第 ' + (idx + 1) + ' 根导线';
    if (isMobileBoardLayout()) {
      // 手机端误触概率更高：删除后给一条带「撤销」按钮的提示，按原位置与原导线 id 恢复
      toast(msg, 'success', 3600, {
        label: '撤销',
        onClick: () => {
          if (currentWires().some(x => x.id === wire.id)) return;
          const restored = cloneWires(currentWires());
          restored.splice(Math.min(idx, restored.length), 0, { id: wire.id, from: wire.from, to: wire.to, color: wire.color });
          commitWires(restored, { history: false });
          toast('已恢复被删除的导线', 'info', 1600);
        },
      });
    } else {
      toast(msg, 'success', 1800);
    }
  }
}

function handleTerminalClick(id) {
  if (!TERMINALS[id]) return;
  if (blockIfExamLocked()) return;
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
  if (blockIfExamLocked()) return;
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
  if (blockIfExamLocked()) return;
  const n = currentWires().length;
  if (!n) { toast('当前科目还没有导线', 'info', 1600); return; }
  const task = currentTask();
  openConfirm({
    title: '清空当前科目导线？',
    body: '<p>将删除【' + esc(task.title) + '】的 <b>' + n + '</b> 根导线，并清空该科目的撤销/重做历史，操作不可撤销。</p><p>科目、模式、线色与断路器状态保持不变。</p>',
    confirmLabel: '清空导线',
    danger: true,
    onConfirm: () => {
      currentBucket()[state.taskId] = [];
      undoStacks.set(histKey(), []);
      redoStacks.set(histKey(), []);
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
  if (blockIfExamLocked()) return;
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
      state.wiresByTask[task.id] = wires; // 一键自动接好仅在考场模式下被禁用，只会写入学习模式接线桶
      undoStacks.set(histKey('learning', task.id), []);
      redoStacks.set(histKey('learning', task.id), []);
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
  // 考场模式（进行中或已交卷）一律禁止导出：导出可把当前接线带出考场，属于作弊绕过路径
  if (isExam()) { toast('考场模式已禁用导出接线', 'warn', 2800); return false; }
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
  // 考场模式（进行中或已交卷）一律禁止导入：导入可把别人的接线一键替换进来，是明确的作弊绕过路径
  if (isExam() || examLockedNow()) return;
  const task = getTask(data.taskId);
  if (task.id !== state.taskId) switchTask(task.id);
  const wires = data.wires.map(w => ({ id: newWireId(), from: w.from, to: w.to, color: w.color }));
  if (data.wireColor) state.selectedColor = data.wireColor;
  state.wiresByTask[task.id] = wires;
  undoStacks.set(histKey('learning', task.id), []);
  redoStacks.set(histKey('learning', task.id), []);
  state.selectedWireId = null;
  state.pendingTerminal = null;
  afterWiresChanged();
  if (state.sideTab === 'check' || state.sideTab === 'diag') state.sideTab = 'task';
  renderPanels();
  toast('已导入 ' + wires.length + ' 根导线' + (data.deduped ? '（已合并 ' + data.deduped + ' 组重复端子对）' : '') + '，原接线已被替换', 'success', 3600);
}

async function handleImportFile(file) {
  if (!file) return;
  // 考场模式禁用导入（按钮虽已置灰，这里仍做入口防护，防止文件选择 / 拖放 / 脚本绕过）
  if (isExam()) { toast('考场模式已禁用导入接线', 'warn', 2800); return; }
  if (blockIfExamLocked()) return;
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
  if (examLockedNow()) { examLockedToast(); return; }
  let examChecked = false;
  if (isExam()) {
    // 考场模式：每场仅 EXAM_CHECK_LIMIT 次检查机会；用完后只提示、不消耗，也不显示明细
    const st = examCheckState(examSession);
    if (!st.allowed) {
      if (st.reason === 'exhausted') toast('本场「检查接线」机会已用完（每场 ' + EXAM_CHECK_LIMIT + ' 次）：请继续自行排查接线，然后直接「交卷」查看最终评分与错误明细', 'warn', 3600);
      else if (st.reason === 'submitted') examLockedToast();
      return;
    }
    useExamCheck(examSession);
    examChecked = true;
  }
  const result = checkWiring(state.taskId, currentWires());
  const elapsed = isExam() ? examElapsed(examSession) : timerSeconds;
  state.checkResult = { result, elapsed, at: Date.now(), wireSig: wiresSignature(currentWires()) };
  // 考场交卷前绝不自动展开错误明细；交卷后由 submitExam 解锁
  state.checkExpanded = !isExam();
  state.sideTab = 'check';
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  hideTooltipOnly();
  renderAllDynamic();
  if (result.passed) toast('检查通过：' + result.score + ' 分，拓扑与线色全部正确', 'success', 3400);
  else if (examChecked) {
    const left = Math.max(0, examSession.checkLimit - examSession.checksUsed);
    toast('检查未通过：' + result.score + ' 分（本场检查机会剩余 ' + left + '/' + examSession.checkLimit + ' 次；错误端子明细将在交卷后解锁，先查看「检查结果」中的扣分项统计）', 'warn', 4200);
  } else toast('检查未通过：' + result.score + ' 分，请查看「检查结果」', 'warn', 3200);
  if (isExam()) saveState(); // 已用检查次数随考场会话持久化（刷新后不返还）
  // 手机端：抽屉默认收起，检查后自动展开并切到「检查结果」，分数立刻可见
  if (isMobileBoardLayout()) openMobileSheet('check');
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

// 顶部计时器：学习模式正计时（00:00 起）；考场模式按科目规定时长倒计时（≤5 分钟预警、≤1 分钟危险、交卷后冻结）
function updateTimerDisplay() {
  const exam = isExam();
  const active = !!(exam && examSession.active);
  const text = exam ? formatTime(examSession.remainingSec || 0) : formatTime(timerSeconds);
  timerEl.textContent = text;
  if (!timerChip) return;
  const urgency = active ? examUrgency(examSession) : 'idle';
  const submitted = !!(exam && examSession.submitted);
  timerChip.classList.toggle('is-exam', active);
  timerChip.classList.toggle('is-warn', urgency === 'warn');
  timerChip.classList.toggle('is-danger', urgency === 'danger');
  timerChip.classList.toggle('is-submitted', submitted);
  let label, title;
  if (exam && submitted) {
    label = '已交卷，剩余时间 ' + text;
    title = examSession.submitReason === 'timeout' ? '考试时间到，已自动交卷' : '已交卷';
  } else if (active) {
    label = '考场剩余时间 ' + text + (urgency === 'warn' ? '，不足 5 分钟' : urgency === 'danger' ? '，不足 1 分钟' : '');
    title = '考场倒计时：本场限时 ' + formatTime(examSession.durationSec) + '，归零自动交卷';
  } else {
    label = '练习用时 ' + text;
    title = '本科目练习用时';
  }
  timerChip.title = title;
  timerChip.setAttribute('aria-label', label);
}

function tickTimer() {
  if (isExam()) {
    if (!examSession.active || examSession.submitted) return; // 已交卷：倒计时冻结
    const t = tickExam(examSession, Date.now());
    if (t.expired) { submitExam('timeout'); return; }
    if (t.changed) updateTimerDisplay();
    return;
  }
  timerSeconds += 1;
  updateTimerDisplay();
}

function startTimer() {
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = setInterval(tickTimer, 1000);
}

// 清空某科考场接线桶与该模式的撤销/重做历史（学习模式接线在独立桶中，不受影响）
function resetExamBucket(taskId) {
  state.examWiresByTask[taskId] = [];
  undoStacks.set(histKey('exam', taskId), []);
  redoStacks.set(histKey('exam', taskId), []);
  if (isExam() && state.taskId === taskId) {
    state.selectedWireId = null;
    state.pendingTerminal = null;
  }
}

/**
 * 进入 / 恢复当前科目的考场会话（调用前 examSession 已绑定到当前科）：
 * - 'started'：本科没有会话（首次进入考场，或切回学习作废后重进）→ 清空本科考场接线桶与历史并新开一场（从零开考）；
 * - 'restored'：本科已有会话（考场内切科切回、刷新重载恢复）→ 按绝对截止时间 deadlineAt 恢复剩余秒数；
 * - 'expired'：本科会话已过 deadlineAt 且尚未交卷 → 剩余秒数归零，由调用方在布线与仿真就绪后立即 submitExam('timeout')。
 * 已交卷的会话保持原样（冻结的剩余秒数 / 交卷原因 / 交卷时间）。
 */
function activateExamSession() {
  const s = bindExamSession();
  const now = Date.now();
  if (s.active && s.taskId === state.taskId && s.deadlineAt > 0) {
    if (s.submitted) return 'restored';
    const t = tickExam(s, now);
    return t.expired ? 'expired' : 'restored';
  }
  resetExamBucket(state.taskId);
  startExam(s, { taskId: state.taskId, minutes: examMinutesOf(currentTask()), now });
  return 'started';
}

// 恢复出的已交卷会话：评分明细不持久化，按当前考场接线重算一次最终评分并解锁明细（与交卷时的评分算法一致）
function syncCheckForLockedSession() {
  if (!isExam() || !examSession.active || !examSession.submitted) return false;
  const sig = wiresSignature(currentWires());
  if (state.checkResult && state.checkResult.wireSig === sig) return false;
  const result = checkWiring(state.taskId, currentWires());
  state.checkResult = { result, elapsed: examElapsed(examSession), at: Date.now(), wireSig: sig };
  state.checkExpanded = true;
  return true;
}

// 页面加载 / 切科目 / 切模式时按当前模式初始化计时：
// 学习模式正计时清零且不触碰任何考场会话；考场模式恢复或新开本科会话（返回 'started' | 'restored' | 'expired' | ''）。
function beginTimingForMode() {
  timerSeconds = 0;
  if (!isExam()) { updateTimerDisplay(); return ''; }
  const outcome = activateExamSession();
  syncCheckForLockedSession();
  updateTimerDisplay();
  return outcome;
}

// 交卷（手动或倒计时归零自动）：锁定画布与器件、冻结倒计时、按当前接线给出最终评分并解锁错误明细供复盘
function submitExam(reason = 'manual') {
  if (!isExam() || !examSession.active || examSession.submitted) return false;
  // 释放仍处于按下状态的按钮（不改接线的机械复位，避免交卷后卡在按下态）
  let hadPressed = false;
  for (const id of Object.keys(state.devices)) {
    const dv = state.devices[id];
    if (dv && dv.pressed) { dv.pressed = false; dv.opening = false; hadPressed = true; }
  }
  activePointerButton = null;
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  hideTooltipOnly();
  cancelMobileTouch('submit');
  const now = Date.now();
  if (reason !== 'timeout') tickExam(examSession, now); // 手动交卷：先按当前时间同步剩余秒数再冻结
  submitExamSession(examSession, { now, reason });
  // 交卷即评分：已有未过期的检查结果直接沿用，否则按最终接线重新核对（不消耗检查次数）
  const fresh = !!(state.checkResult && state.checkResult.wireSig === wiresSignature(currentWires()));
  if (!fresh) {
    const result = checkWiring(state.taskId, currentWires());
    state.checkResult = { result, elapsed: examElapsed(examSession), at: Date.now(), wireSig: wiresSignature(currentWires()) };
  } else {
    state.checkResult.elapsed = examElapsed(examSession);
  }
  state.checkExpanded = true; // 交卷后解锁错误端子明细
  state.sideTab = 'check';
  if (hadPressed) runSimulation({ quiet: true });
  renderAllDynamic();
  updateTimerDisplay();
  saveState(); // 交卷状态（submitted / submitReason / 冻结的剩余秒数）随状态持久化，刷新后保持锁定
  if (isMobileBoardLayout()) openMobileSheet('check');
  toast(
    reason === 'timeout'
      ? '考试时间到，已自动交卷：画布与器件已锁定，错误明细已解锁供复盘'
      : '已交卷：画布与器件已锁定，错误明细已解锁供复盘',
    reason === 'timeout' ? 'warn' : 'success', 3800
  );
  return true;
}

// 重新开始 / 重考：清空当前科目的考场接线与撤销/重做历史，复位器件，再重置倒计时、检查次数与锁定——真正从零重考
function retakeExam() {
  if (!isExam()) return false;
  clearToasts();
  closeMobileTransient();
  activePointerButton = null;
  hideTooltipOnly();
  cancelMobileTouch('retake');
  const taskId = state.taskId;
  // 1) 清空本科考场接线桶与撤销/重做栈（学习模式接线在独立桶中，不受影响）
  resetExamBucket(taskId);
  state.hoverTerminal = null;
  state.selectedWireId = null;
  // 2) 旧评分/明细/选中态全部作废
  state.checkResult = null;
  state.checkExpanded = false;
  if (state.sideTab !== 'ref') state.sideTab = 'task';
  // 3) 器件复位到安全断电状态
  resetDevices();
  // 4) 开启本科新一场考试（倒计时 = 规定时长、检查次数 = 0、未交卷解锁），并持久化覆盖旧会话
  startExam(examSession, { taskId, minutes: examMinutesOf(currentTask()), now: Date.now() });
  recomputeRoutes();
  runSimulation({ quiet: true });
  updateTimerDisplay();
  saveState();
  toast('已重新开始：当前科目接线与撤销历史已清空，倒计时与检查次数已重置，画布与器件已解锁（从零重考）', 'info', 3600);
  return true;
}

function switchTask(id) {
  if (!TASKS.some(t => t.id === id) || id === state.taskId) return;
  clearToasts();
  closeMobileTransient();
  // 离开当前科前先按当前时间同步本科考场会话的剩余秒数（deadlineAt 是绝对时间戳，切回时据此恢复）
  if (isExam() && examSession.active && !examSession.submitted) tickExam(examSession, Date.now());
  state.taskId = id;
  bindExamSession(); // 绑定目标科的考场会话：切科再切回时原样恢复该科状态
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
  // 学习模式：正计时清零，各科接线在独立的学习桶中；考场模式：恢复目标科会话（剩余倒计时 / 已用检查次数 / 交卷锁定态），
  // 没有会话才新开一场；已交卷的科目切换后仍保持锁定，切回时恢复。
  const timing = beginTimingForMode();
  updateTaskTabsState();
  recomputeRoutes();
  runSimulation({ quiet: true });
  if (timing === 'expired') submitExam('timeout'); // 切到的科目已过截止时间且未交卷：立即自动交卷锁定
  saveState();
  if (isExam() && timing === 'expired') return; // submitExam 已给出「超时自动交卷」提示
  if (isExam() && timing === 'restored' && examSession.submitted) {
    toast('已切换到【' + currentTask().title + '】：本科已交卷，保持锁定；错误明细可在「检查结果」复盘，如需重做请点「重新开始」清空接线重考', 'warn', 3400);
  } else if (isExam() && timing === 'restored') {
    toast('已切换到【' + currentTask().title + '】：已恢复本科考场进度（剩余 ' + formatTime(examSession.remainingSec) + '，已用检查 ' + examSession.checksUsed + '/' + EXAM_CHECK_LIMIT + ' 次）', 'info', 3000);
  } else {
    toast('已切换到【' + currentTask().title + '】，器件已复位到安全断电状态', 'info', 2600);
  }
}

// 切换模式：
// - 考场 → 学习：考场进行中或已交卷都必须先确认（提示本场作废），确认后作废当前科考场会话、清空本科考场接线与撤销/重做栈；
// - 学习 → 考场：学习接线与考场接线分桶存放，考场从零开始（不会继承学习模式接线，也不会覆盖学习接线）。
function setMode(mode) {
  if (mode !== 'learning' && mode !== 'exam') return;
  if (mode === state.mode) return;
  if (mode === 'learning' && isExam()) { openVoidExamConfirm(); return; }
  applyMode(mode);
}

// 考场 → 学习的确认框：取消则原样保持所有考场会话；确认则由 voidExamAndGoLearning() 作废全部科目
function openVoidExamConfirm() {
  let sessionCount = 0, submittedCount = 0, totalWires = 0, summaryParts = [];
  for (const t of TASKS) {
    const s = examSessions.get(t.id);
    const wires = state.examWiresByTask[t.id] || [];
    totalWires += wires.length;
    if (s && s.active) {
      sessionCount++;
      if (s.submitted) submittedCount++;
      if (wires.length) summaryParts.push(t.badge + ' ' + wires.length + ' 根');
    }
  }
  const currentN = currentWires().length;
  openConfirm({
    title: '作废所有科目的考场会话并切回学习模式？',
    body: '<p>切回学习模式将<b>作废所有科目的未结束考场会话并清空考场接线</b>：共 ' + sessionCount + ' 个科目的考场会话立即作废，清空考场接线 ' + totalWires + ' 根，并清除所有考场撤销/重做历史。</p>'
      + (submittedCount > 0 ? '<p>其中已交卷科目的交卷结果与锁定状态也会一并清除。</p>' : '')
      + '<p>当前科目【' + esc(currentTask().title) + '】考场接线 ' + currentN + ' 根'
      + (summaryParts.length ? '（全部科目：' + esc(summaryParts.join('、')) + '）' : '') + '。此操作不可恢复；切回学习模式后如需再考，所有科目都须重新开始新的限时考试。学习模式原有的接线保存在独立桶中，不受影响。</p>',
    confirmLabel: '全部作废并切回学习',
    danger: true,
    onConfirm: () => voidExamAndGoLearning(),
  });
}

// 确认作废：一次性结束并移除所有科目的考场会话（同步删除持久化记录），清空全部考场接线桶与考场撤销/重做栈，再切到学习模式
function voidExamAndGoLearning() {
  if (!isExam()) return;
  for (const t of TASKS) {
    const s = examSessions.get(t.id);
    if (s) endExam(s);
    examSessions.delete(t.id);
    state.examWiresByTask[t.id] = [];
    undoStacks.set(histKey('exam', t.id), []);
    redoStacks.set(histKey('exam', t.id), []);
  }
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  state.selectedWireId = null;
  applyMode('learning'); // applyMode 内 saveState() 将「所有考场会话与考场接线已清空」持久化
}

function applyMode(mode) {
  clearToasts(); // 切模式前先清空旧提示，防止学习模式的提示残留进考场
  closeMobileTransient();
  state.mode = mode;
  bindExamSession();
  state.pendingTerminal = null;
  state.hoverTerminal = null;
  state.selectedWireId = null;
  // 切模式后旧评分/明细不再沿用：避免把学习模式的明细带进考场，或把已交卷的考场结果带进学习模式
  state.checkResult = null;
  state.checkExpanded = false;
  if (mode === 'exam') state.showRef = false;
  hideTooltipOnly();
  cancelMobileTouch('mode');
  activePointerButton = null;
  // 释放仍按下的按钮（机械复位），避免进入考场后卡在按下态
  let hadPressed = false;
  for (const id of Object.keys(state.devices)) {
    const dv = state.devices[id];
    if (dv && dv.pressed) { dv.pressed = false; dv.opening = false; hadPressed = true; }
  }
  // 进入考场：恢复本科已有会话（按绝对截止时间），否则新开一场；学习模式：仅正计时清零
  const timing = beginTimingForMode();
  recomputeRoutes();
  runSimulation({ quiet: true });
  if (timing === 'expired') submitExam('timeout'); // 本科会话已过截止时间且未交卷：立即自动交卷锁定
  saveState();
  if (timing === 'expired') return; // submitExam 已给出「超时自动交卷」提示并完成渲染
  if (mode === 'exam') {
    if (timing === 'restored' && examSession.submitted) {
      toast('已进入考场模式：【' + currentTask().title + '】已交卷，保持锁定；错误明细可在「检查结果」复盘，或点「重新开始」清空接线重考', 'warn', 3600);
    } else if (timing === 'restored') {
      toast('已进入考场模式：已恢复本科考场进度（剩余 ' + formatTime(examSession.remainingSec) + '，已用检查 ' + examSession.checksUsed + '/' + EXAM_CHECK_LIMIT + ' 次）', 'info', 3200);
    } else {
      toast('已进入考场模式：限时 ' + formatTime(examSession.durationSec) + '（归零自动交卷），每场可检查 ' + EXAM_CHECK_LIMIT + ' 次，交卷后锁定画布并解锁明细；考场使用独立接线，从零开始', 'info', 3600);
    }
  } else {
    toast('已进入学习模式：悬停说明、带电高亮与实时诊断已开启', 'info', 3200);
  }
}

/* ------------------------------------------------------------------ */
/* 器件操作                                                            */
/* ------------------------------------------------------------------ */
function toggleQF(id) {
  if (!/^QF\d+$/.test(String(id)) || !state.devices[id] || typeof state.devices[id].closed !== 'boolean') return;
  if (blockIfExamLocked()) return;
  state.devices[id].closed = !state.devices[id].closed;
  const closed = state.devices[id].closed;
  runSimulation();
  if (!state.fault) toast(id + (closed ? ' 已合闸' : ' 已分闸'), closed ? 'success' : 'info', 1600);
}

function setButtonPressed(id, pressed) {
  const dev = state.devices[id];
  if (!dev || typeof dev.pressed !== 'boolean' || dev.pressed === pressed) return;
  // 已交卷：禁止再按下按钮；松开（pressed=false）始终放行，避免按住状态卡死
  if (pressed && blockIfExamLocked()) return;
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
  if (blockIfExamLocked()) return;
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
  if (blockIfExamLocked()) return;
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
  // 触控（手机端）的按压由独立触控状态机统一接管：避免第二指落下捏合或靠近端子按到时误触发
  if (e.pointerType === 'touch') return;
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
  if (e.key === 'Escape' && isMobileBoardLayout()) {
    if (mobileMoreOpen) { e.preventDefault(); setMobileMore(false); return; }
    if (mobileTaskSheetOpen) { e.preventDefault(); setMobileTaskSheet(false); return; }
    if (mobileSheetOpen) { e.preventDefault(); closeMobileSheet(); return; }
    if (mCandidates && !mCandidates.hidden) { e.preventDefault(); hideCandidates(true); return; }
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

/* ------------------------------------------------------------------ */
/* 手机端外壳：断点切换、节点搬迁、抽屉、情境条、拇指区 / 双轨、菜单      */
/* ------------------------------------------------------------------ */
function isMobileLandscape() {
  return !!(isMobileBoardLayout() && window.innerWidth > window.innerHeight
    && (window.innerHeight <= 500 || (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 768px)').matches)));
}

// 手机端把原桌面工具栏里的节点按断点 appendChild 到新容器（复用同一节点，不克隆 ID）
function mobileTargets(orient) {
  const land = orient === 'landscape';
  return [
    [palette, land ? mSlots.railPalette : mSlots.dockPalette],
    [btnUndo, land ? mSlots.railUndo : mSlots.dockUndo],
    [btnRedo, land ? mSlots.railRedo : mSlots.moreRedo],
    [btnZoomFit, land ? mSlots.railFit : mSlots.ctx],
    [btnCheck, land ? mSlots.railCheck : mSlots.ctx],
    [btnSubmit, land ? mSlots.moreSubmit : mSlots.ctx],
    [btnRetake, land ? mSlots.moreRetake : mSlots.ctx],
    [btnAuto, mSlots.moreAuto],
    [btnRef, mSlots.moreRef],
    [btnClear, mSlots.moreClear],
    [btnExport, mSlots.moreExport],
    [btnImport, mSlots.moreImport],
  ];
}
function placeMobileNode(node, slot, movedNodes) {
  if (!node || !slot) return;
  if (!mobileReloc.has(node)) mobileReloc.set(node, { parent: node.parentNode, next: node.nextSibling });
  if (node.parentNode === slot) return;
  slot.appendChild(node);
  movedNodes.push(node);
}
function restoreMobileNodes(movedNodes) {
  for (const [node, rec] of mobileReloc) {
    if (rec.parent && node.parentNode !== rec.parent) {
      const ref = rec.next && rec.next.parentNode === rec.parent ? rec.next : null;
      rec.parent.insertBefore(node, ref);
      movedNodes.push(node);
    }
  }
  mobileReloc.clear();
}

// 断点 / 朝向判定：仅在状态变化（或 force）时搬迁节点并写 data-morient
// 返回 { changed, breakpointChanged, prevState, mobile, state }
function syncMobileLayout(force = false) {
  const mobile = isMobileBoardLayout();
  const orient = mobile && isMobileLandscape() ? 'landscape' : 'portrait';
  const nextState = mobile ? orient : 'desktop';
  const prevState = mobileLayoutState;
  const changed = nextState !== prevState;
  if (!changed && !force) return { changed: false, breakpointChanged: false, prevState, mobile, state: nextState };
  const breakpointChanged = mobile !== mobileLayoutActive;
  if (btnZoomFit && !btnZoomFit.dataset.fullLabel) btnZoomFit.dataset.fullLabel = btnZoomFit.textContent;
  if (btnCheck && !btnCheck.dataset.fullHtml) btnCheck.dataset.fullHtml = btnCheck.innerHTML;
  const focused = document.activeElement;
  const movedNodes = [];
  mobileLayoutState = nextState;
  mobileLayoutActive = mobile;
  appEl.dataset.morient = orient;
  if (mobile) {
    for (const [node, slot] of mobileTargets(orient)) placeMobileNode(node, slot, movedNodes);
    // 手机端按钮文案精简为「全图」「检查」（回桌面时还原）
    if (btnZoomFit.textContent.trim() !== '全图') btnZoomFit.textContent = '全图';
    if (btnCheck.dataset.mLabel !== '1') { btnCheck.textContent = '检查'; btnCheck.dataset.mLabel = '1'; }
  } else {
    restoreMobileNodes(movedNodes);
    if (btnZoomFit.dataset.fullLabel) btnZoomFit.textContent = btnZoomFit.dataset.fullLabel;
    if (btnCheck.dataset.fullHtml && btnCheck.dataset.mLabel === '1') { btnCheck.innerHTML = btnCheck.dataset.fullHtml; btnCheck.dataset.mLabel = '0'; }
    setMobileMore(false);
    setMobileTaskSheet(false);
    closeMobileSheet(true);
    cancelMobileTouch('layout');
  }
  // 跨断点搬迁时若焦点落在被搬走的节点上，搬迁后恢复焦点（不滚动页面）
  if (focused && focused !== document.body && movedNodes.some(n => n === focused || (n.contains && n.contains(focused)))) {
    try { focused.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
  }
  syncTopShellHeight();
  // 跨断点后情境条与面板徽章不经过完整 renderAllDynamic，这里补一次同步（修复桌面 resize 进手机竖屏时导线计数不刷新）
  if (mobile) { renderMobileCtx(); renderMobileBadges(); }
  return { changed, breakpointChanged, prevState, mobile, state: nextState };
}

function renderMobileBadges() {
  const n = String(currentWires().length);
  const err = !!(state.checkResult && !state.checkResult.result.passed);
  for (const b of [mPanelBadgeDock, mPanelBadgeRail]) {
    if (!b) continue;
    b.textContent = n;
    b.classList.toggle('has-errors', err);
  }
}

/* ---------------- 顶栏更多菜单 / 科目列表 ---------------- */
function setMobileMore(open) {
  const next = !!open && isMobileBoardLayout();
  mobileMoreOpen = next;
  if (mMoreMenu) mMoreMenu.hidden = !next;
  if (mBtnMore) mBtnMore.setAttribute('aria-expanded', next ? 'true' : 'false');
}
function setMobileTaskSheet(open) {
  const next = !!open && isMobileBoardLayout();
  mobileTaskSheetOpen = next;
  if (mTaskSheet) mTaskSheet.hidden = !next;
  if (mTaskChip) mTaskChip.setAttribute('aria-expanded', next ? 'true' : 'false');
  if (next) setMobileMore(false);
}

/* ---------------- 侧栏抽屉 ---------------- */
const mSheetDrag = { dragging: false, startY: 0, dy: 0, pointerId: null, startT: 0 };

function setMobileSheetChrome(open) {
  if (sidebarEl) sidebarEl.classList.toggle('is-open', open);
  if (sideBackdrop) sideBackdrop.hidden = !open;
  if (mBtnPanelDock) mBtnPanelDock.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (mBtnPanelRail) mBtnPanelRail.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (appEl) appEl.classList.toggle('m-sheet-open', open);
}
function openMobileSheet(tab) {
  if (!isMobileBoardLayout()) return;
  if (tab && ['task', 'diag', 'check', 'wires', 'ref'].includes(tab)) state.sideTab = tab;
  cancelMobileTouch('sheet');
  setMobileMore(false);
  setMobileTaskSheet(false);
  if (mSheetDrag.dragging) { mSheetDrag.dragging = false; mSheetDrag.pointerId = null; }
  if (sidebarEl) sidebarEl.style.transform = '';
  mobileSheetOpen = true;
  setMobileSheetChrome(true);
  renderPanels();
  // 抽屉打开时把当前页签滚入可视区（窄屏 5 个页签可横向滚动）
  const on = sideTabs ? sideTabs.querySelector('.side-tab[aria-selected="true"]') : null;
  if (on && typeof on.scrollIntoView === 'function') {
    try { on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (err) { /* ignore */ }
  }
}
function closeMobileSheet(silent) {
  const was = mobileSheetOpen;
  if (mSheetDrag.dragging) { mSheetDrag.dragging = false; mSheetDrag.pointerId = null; }
  if (sidebarEl) sidebarEl.style.transform = '';
  mobileSheetOpen = false;
  setMobileSheetChrome(false);
  if (!silent && was) { refreshMobileCtxBack(); }
}
function toggleMobileSheet(tab) {
  if (mobileSheetOpen) closeMobileSheet();
  else openMobileSheet(tab);
}
function onSheetGrabDown(e) {
  if (!mobileSheetOpen || mobileLayoutState !== 'portrait') return;
  mSheetDrag.dragging = true; mSheetDrag.pointerId = e.pointerId;
  mSheetDrag.startY = e.clientY; mSheetDrag.dy = 0; mSheetDrag.startT = performance.now();
  if (sidebarEl) sidebarEl.style.transition = 'none';
  try { if (mSheetGrab.setPointerCapture) mSheetGrab.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  e.preventDefault();
}
function onSheetGrabMove(e) {
  if (!mSheetDrag.dragging || e.pointerId !== mSheetDrag.pointerId) return;
  const dy = Math.max(0, e.clientY - mSheetDrag.startY);
  mSheetDrag.dy = dy;
  if (sidebarEl) sidebarEl.style.transform = 'translateY(' + dy.toFixed(1) + 'px)';
}
function onSheetGrabUp(e) {
  if (!mSheetDrag.dragging || (e.pointerId != null && e.pointerId !== mSheetDrag.pointerId)) return;
  const dy = mSheetDrag.dy;
  const dt = Math.max(1, performance.now() - mSheetDrag.startT);
  mSheetDrag.dragging = false; mSheetDrag.pointerId = null;
  if (sidebarEl) sidebarEl.style.transition = '';
  const h = sidebarEl ? (sidebarEl.getBoundingClientRect().height || 400) : 400;
  const velocity = dy / dt * 1000; // px/s
  const shouldClose = e.type !== 'pointercancel' && (dy > Math.min(120, h * 0.24) || (dy > 36 && velocity > 650));
  if (shouldClose) closeMobileSheet();
  else if (sidebarEl) sidebarEl.style.transform = '';
}

/* ---------------- 情境条 / 浮层换算 ---------------- */
function renderMobileCtx() {
  if (!mobileCtx || !isMobileBoardLayout()) return;
  const wires = currentWires();
  const sel = wires.find(w => w.id === state.selectedWireId);
  const pend = state.pendingTerminal && TERMINALS[state.pendingTerminal] ? state.pendingTerminal : null;
  mCtxText.classList.toggle('is-active', !!(pend || sel));
  if (pend) {
    mCtxText.textContent = '起点 ' + pend;
    mCtxCancel.textContent = '取消';
    mCtxCancel.hidden = false;
    mCtxDelete.hidden = true;
    mCtxBack.hidden = terminalInViewport(pend);
  } else if (sel) {
    const idx = wires.findIndex(w => w.id === sel.id) + 1;
    mCtxText.textContent = '#' + idx + ' ' + sel.from + ' → ' + sel.to;
    mCtxCancel.textContent = '取消选中';
    mCtxCancel.hidden = false;
    mCtxDelete.hidden = false;
    mCtxBack.hidden = true;
  } else {
    mCtxText.textContent = '未选起点 · ' + wires.length + ' 根导线';
    mCtxCancel.textContent = '取消';
    mCtxCancel.hidden = true;
    mCtxDelete.hidden = true;
    mCtxBack.hidden = true;
  }
  mobileCtx.classList.toggle('is-shown', !!(pend || sel));
}
// 纯计算端子在画布帧内的屏幕位置：手势预览中按最新 (tx, ty, s) 推屏幕坐标，静止时用缓存帧尺寸/位置
// + boardScale() + boardView 推出；全程不调用 getScreenCTM()/getBoundingClientRect()
function terminalScreenInfo(id) {
  const t = TERMINALS[id];
  if (!t || !BOARD) return null;
  const fw = frameRectCache.w, fh = frameRectCache.h;
  if (!fw || !fh) return null;
  const gp = gesturePreview;
  if (gp.active && gp.fw > 0 && gp.fh > 0) {
    // 与 gesturePreviewStageTransform 等价：screen = c + t + s*scale0*(x - cx0)
    const sP = gp.scale0 * gp.s;
    return {
      fw: gp.fw, fh: gp.fh,
      sx: frameRectCache.left + gp.fw / 2 + gp.tx + sP * (t.x - gp.cx0),
      sy: frameRectCache.top + gp.fh / 2 + gp.ty + sP * (t.y - gp.cy0),
    };
  }
  // 用外层舞台 transform 的同一公式：screen = fw/2 + s*(x - cx)（手机端 stage / 桌面端 viewBox 同构）
  const s = boardScale();
  const vw = boardBase.w / boardView.z;
  const vx = boardView.cx - vw / 2;
  const vy = boardView.cy - boardBase.h / boardView.z / 2;
  return {
    fw, fh,
    sx: frameRectCache.left + (t.x - vx) * s,
    sy: frameRectCache.top + (t.y - vy) * s,
  };
}
function terminalInViewport(id) {
  const p = terminalScreenInfo(id);
  if (!p) return false;
  const pad = 16;
  const insetL = isMobileLandscape() ? 46 : 0, insetR = isMobileLandscape() ? 52 : 0;
  return p.sx >= frameRectCache.left + insetL + pad && p.sx <= frameRectCache.left + p.fw - insetR - pad
    && p.sy >= frameRectCache.top + pad && p.sy <= frameRectCache.top + p.fh - pad;
}
function refreshMobileCtxBack() {
  if (!mCtxBack) return;
  let hide = true;
  if (isMobileBoardLayout() && state.pendingTerminal && TERMINALS[state.pendingTerminal]) {
    hide = terminalInViewport(state.pendingTerminal);
  }
  // 仅在结果变化时写 DOM（手势纯平移帧在端子仍在 / 仍在视口外时零 DOM 写入）
  if (mCtxBack.hidden !== hide) mCtxBack.hidden = hide;
}
function centerBoardOnTerminal(id) {
  const t = TERMINALS[id];
  if (!t) return;
  boardView.cx = clamp(t.x, boardBase.x0, boardBase.x1);
  boardView.cy = clamp(t.y, boardBase.y0, boardBase.y1);
  renderBoardView();
}
// 把取景中心移到某根导线的折线中点（导线清单点选后手机端回画布高亮）
function focusBoardOnWire(id) {
  const r = routeMap.get(id);
  if (!r || !r.points || !r.points.length) return;
  const m = midpointOfPolyline(r.points);
  boardView.cx = clamp(m.x, boardBase.x0, boardBase.x1);
  boardView.cy = clamp(m.y, boardBase.y0, boardBase.y1);
  renderBoardView();
}
// 保持浮层元素屏幕尺寸恒定：只在手机端生效，桌面端 k 恒为 1（观感不变）
function syncOverlayScreenScale() {
  if (!layerOverlay) return;
  const k = overlayK();
  const f = (n) => (n * k).toFixed(2);
  layerOverlay.querySelectorAll('.pot-halo').forEach(el => { el.setAttribute('r', f(12.5)); el.style.strokeWidth = f(1.9) + 'px'; });
  const pr = layerOverlay.querySelector('.pending-ring');
  if (pr) { pr.setAttribute('r', f(14)); pr.style.strokeWidth = f(2.4) + 'px'; }
  const pc = layerOverlay.querySelector('.pending-core');
  if (pc) pc.setAttribute('r', f(4.6));
  const fr = layerOverlay.querySelector('.fault-ring');
  if (fr) { fr.setAttribute('r', f(21)); fr.style.strokeWidth = f(3.2) + 'px'; }
  const fc = layerOverlay.querySelector('.fault-cross');
  if (fc) { fc.style.strokeWidth = f(3) + 'px'; fc.setAttribute('transform', 'scale(' + k.toFixed(3) + ')'); }
  layerWires.querySelectorAll('.wire-select-halo').forEach(el => { el.style.strokeWidth = f(11) + 'px'; });
}

/* ---------------- 关闭所有手机端临时浮层 ---------------- */
function closeMobileTransient() {
  setMobileMore(false);
  setMobileTaskSheet(false);
  closeMobileSheet(true);
}

/* ------------------------------------------------------------------ */
/* 手机端触控状态机：仅处理 pointerType === 'touch'（鼠标逻辑完全不动）   */
/* idle → tap（点按候选 / 长按 / 滑动选端子 / 点动按压）→ pan（平移）     */
/*                    ↘ ambig（密集候选 chips）  ↘ pinch（双指缩放平移） */
/* ------------------------------------------------------------------ */
const TOUCH_TERM_R = 24;        // 端子命中容差（屏幕 CSS px）
const TOUCH_WIRE_R = 20;        // 导线命中容差（屏幕 CSS px）
const TOUCH_AMBIG_DIFF = 4;     // 最近 / 次近端子屏幕距离差小于该值 → 不猜测，弹候选 chips
const TOUCH_PAN_START = 10;     // 位移超过该值由点按候选转为平移
const TOUCH_TERM_SLIDE = 28;    // 从端子起手时按压滑动的最大位移（超过则转平移）
const TOUCH_LONGPRESS_MS = 450;

const mTouch = {
  mode: 'idle',            // idle | tap | ambig | pan | pinch | press
  pointers: new Map(),     // pointerId -> { x, y }
  pinchIds: [],            // 参与捏合的两根手指 id
  tapPointerId: null,
  startX: 0, startY: 0,
  lastPanX: 0, lastPanY: 0,
  hit: null,               // 起手命中分类
  candId: null,            // 当前高亮候选端子
  ambigOpen: false,        // 松手后候选 chips 是否仍展开等待点选
  pressBtnId: null,        // 已按下的点动按钮 id
  longTimer: null,
  longShown: false,
  lastMidX: 0, lastMidY: 0, lastDist: 0,
};
let mobilePreviewRaf = 0;

function scheduleMobilePreview() {
  if (mobilePreviewRaf) return;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
  mobilePreviewRaf = raf(() => { mobilePreviewRaf = 0; renderPreview(); });
}
function setMobileHover(id) {
  const next = id && id !== state.pendingTerminal ? id : null;
  if (state.hoverTerminal === next) return;
  state.hoverTerminal = next;
  scheduleMobilePreview();
}
function touchFramePoint(clientX, clientY) {
  const fr = canvasFrame.getBoundingClientRect();
  return { x: clientX - fr.left, y: clientY - fr.top, w: fr.width, h: fr.height };
}
function hideMobilePress() {
  if (mPress) { mPress.hidden = true; mPress.textContent = ''; }
}
function showMobilePress(text, clientX, clientY) {
  if (!mPress) return;
  mPress.textContent = text;
  mPress.hidden = false;
  const p = touchFramePoint(clientX, clientY);
  const w = mPress.offsetWidth || 90, h = mPress.offsetHeight || 28;
  const x = clamp(p.x - w / 2, 6, Math.max(6, p.w - w - 6));
  let y = p.y - 56 - h;
  if (y < 6) y = p.y + 38;
  mPress.style.left = x + 'px';
  mPress.style.top = y + 'px';
}
function mobilePressLabel(id) {
  const t = TERMINALS[id];
  if (!t) return String(id || '');
  return isExam() ? t.id : (t.id + ' ' + (t.name || ''));
}
function hideCandidates(clearOpen) {
  if (mCandidates) { mCandidates.hidden = true; mCandidates.innerHTML = ''; delete mCandidates.dataset.ids; }
  if (clearOpen) mTouch.ambigOpen = false;
}
function showMobileCandidates(list, clientX, clientY) {
  if (!mCandidates) return;
  // 候选 chips 只显示端子号（不露教学说明 / 参考接线）
  mCandidates.innerHTML = list.map((c, i) =>
    '<button type="button" class="m-cand' + (i === 0 ? ' is-hot' : '') + '" data-terminal="' + esc(c.id) + '" aria-label="候选端子 ' + esc(c.id) + '">' + esc(c.id) + '</button>'
  ).join('');
  mCandidates.dataset.ids = list.map(c => c.id).join(',');
  mCandidates.hidden = false;
  const p = touchFramePoint(clientX, clientY);
  const w = mCandidates.offsetWidth || 180, h = mCandidates.offsetHeight || 40;
  const x = clamp(p.x - w / 2, 6, Math.max(6, p.w - w - 6));
  let y = p.y - 56 - h;
  if (y < 6) y = p.y + 38;
  mCandidates.style.left = x + 'px';
  mCandidates.style.top = y + 'px';
}
function hideMobileLongtip() {
  if (mLongtip) { mLongtip.hidden = true; mLongtip.innerHTML = ''; }
}
function showMobileLongtip(id, clientX, clientY) {
  const t = TERMINALS[id];
  if (!t || !mLongtip) return;
  let html = '<span class="lt-title">' + esc(t.id) + '</span>';
  if (!isExam()) html += '<span>' + esc(t.name || '') + (t.desc ? '：' + esc(t.desc) : '') + '</span>';
  mLongtip.innerHTML = html;
  mLongtip.hidden = false;
  const p = touchFramePoint(clientX, clientY);
  const w = mLongtip.offsetWidth || 230, h = mLongtip.offsetHeight || 58;
  const x = clamp(p.x - w / 2, 8, Math.max(8, p.w - w - 8));
  let y = p.y - h - 48;
  if (y < 8) y = Math.min(p.y + 38, Math.max(8, p.h - h - 8));
  mLongtip.style.left = x + 'px';
  mLongtip.style.top = y + 'px';
}
function cancelLongpress() {
  if (mTouch.longTimer) { clearTimeout(mTouch.longTimer); mTouch.longTimer = null; }
}
function armLongpress() {
  cancelLongpress();
  if (!mTouch.candId) return;
  const x = mTouch.startX, y = mTouch.startY;
  mTouch.longTimer = setTimeout(() => {
    mTouch.longTimer = null;
    if (mTouch.mode !== 'tap' || !mTouch.candId) return;
    mTouch.longShown = true;
    hideMobilePress();
    hideCandidates(false);
    showMobileLongtip(mTouch.candId, x, y);
  }, TOUCH_LONGPRESS_MS);
}
function releaseMobilePressBtn() {
  if (!mTouch.pressBtnId) return;
  const id = mTouch.pressBtnId;
  mTouch.pressBtnId = null;
  setButtonPressed(id, false);
}

function distPointSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function mobileCtm() {
  return boardEl.getScreenCTM ? boardEl.getScreenCTM() : null;
}
function mobileTerminalScreen(t, ctm) {
  return { x: ctm.a * t.x + ctm.c * t.y + ctm.e, y: ctm.b * t.x + ctm.d * t.y + ctm.f };
}
// 线性扫描 TERMINAL_LIST（按屏幕距离），取容差内的全部候选并按距离排序
function mobileTerminalCandsAt(clientX, clientY) {
  const ctm = mobileCtm();
  if (!ctm) return [];
  const out = [];
  for (const t of TERMINAL_LIST) {
    const p = mobileTerminalScreen(t, ctm);
    const d = Math.hypot(p.x - clientX, p.y - clientY);
    if (d <= TOUCH_TERM_R) out.push({ id: t.id, d, sx: p.x, sy: p.y });
  }
  out.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  return out;
}
function mobileIsAmbig(cands) {
  return cands.length >= 2 && (cands[1].d - cands[0].d) < TOUCH_AMBIG_DIFF;
}
function mobileAmbigSet(cands) {
  const lim = cands[0].d + 10;
  return cands.filter(c => c.d <= lim).slice(0, 3);
}
// 导线：routeMap 折线逐段求点到线段距离（屏幕 CSS px）
function mobilePickWireAt(clientX, clientY) {
  const ctm = mobileCtm();
  if (!ctm) return null;
  let best = null;
  for (const [id, r] of routeMap) {
    const pts = r && r.points;
    if (!pts || pts.length < 2) continue;
    let prev = mobileTerminalScreen(pts[0], ctm);
    for (let i = 1; i < pts.length; i++) {
      const cur = mobileTerminalScreen(pts[i], ctm);
      const d = distPointSegment(clientX, clientY, prev.x, prev.y, cur.x, cur.y);
      if (d <= TOUCH_WIRE_R && (!best || d < best.d)) best = { id, d };
      prev = cur;
    }
  }
  return best;
}
// 起手命中分类：端子（24px）优先于器件（按钮 / 断路器 / FR / 开关），器件优先于导线（20px），最后是空白
function classifyMobileHit(e, clientX, clientY) {
  const cands = mobileTerminalCandsAt(clientX, clientY);
  if (cands.length) return { kind: 'terminal', cands };
  const el = e.target && e.target.closest ? e.target : null;
  if (el) {
    const pb = el.closest('.pushbutton');
    if (pb && pb.dataset.button) {
      // 命中 .pushbutton 本体且距最近端子 > 12px（此处已确认 24px 内无端子）→ 点动按压
      const r = pb.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) return { kind: 'press', id: pb.dataset.button };
    }
    const frStop = el.closest('.fr-stop'); if (frStop) return { kind: 'fr', action: 'stop' };
    const frReset = el.closest('.fr-reset'); if (frReset) return { kind: 'fr', action: 'reset' };
    const sw = el.closest('.switch-toggle'); if (sw && sw.dataset.switch) return { kind: 'switch', id: sw.dataset.switch };
    const br = el.closest('.breaker'); if (br && br.dataset.comp) return { kind: 'breaker', id: br.dataset.comp };
  }
  const wire = mobilePickWireAt(clientX, clientY);
  if (wire) return { kind: 'wire', id: wire.id };
  return { kind: 'blank' };
}

function confirmMobileCandidate(id) {
  if (!TERMINALS[id]) return;
  cancelLongpress();
  hideCandidates(true);
  hideMobilePress();
  hideMobileLongtip();
  releaseMobilePressBtn();
  mTouch.mode = 'idle';
  suppressBoardClickUntil = performance.now() + 450;
  handleTerminalClick(id);
  refreshMobileCtxBack();
}

// 统一复位触控状态（打开抽屉 / 切科 / 切模式 / 跨断点 / 失焦时调用）
function cancelMobileTouch(reason) {
  cancelLongpress();
  commitGesturePreview();
  if (mTouch.pressBtnId) releaseMobilePressBtn();
  mTouch.pointers.clear();
  mTouch.mode = 'idle';
  mTouch.hit = null;
  mTouch.candId = null;
  mTouch.longShown = false;
  mTouch.pinchIds = [];
  mTouch.tapPointerId = null;
  hideMobilePress();
  hideMobileLongtip();
  if (reason !== 'keep-chips') hideCandidates(true);
  if (state.hoverTerminal !== null && isMobileBoardLayout()) { state.hoverTerminal = null; scheduleMobilePreview(); }
}

function beginMobilePinch() {
  const ids = [...mTouch.pointers.keys()];
  if (ids.length < 2) return;
  mTouch.mode = 'pinch';
  mTouch.pinchIds = ids.slice(0, 2);
  const a = mTouch.pointers.get(ids[0]), b = mTouch.pointers.get(ids[1]);
  mTouch.lastMidX = (a.x + b.x) / 2; mTouch.lastMidY = (a.y + b.y) / 2;
  mTouch.lastDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
  beginGesturePreview(); // 预览期间不改 viewBox，仅用 GPU transform 合帧
}
function beginMobilePan(clientX, clientY) {
  mTouch.mode = 'pan';
  mTouch.lastPanX = clientX; mTouch.lastPanY = clientY;
  // 双指松一指转为单指平移时沿用已有预览变换（不重置、不跳变）
  if (!gesturePreview.active) beginGesturePreview();
  cancelLongpress();
  hideMobilePress();
  hideCandidates(true);
  hideMobileLongtip();
  setMobileHover(null);
  clearHover();
  canvasFrame.classList.add('is-panning');
}
function endMobileGesture() {
  cancelLongpress();
  if (mTouch.pressBtnId) releaseMobilePressBtn();
  mTouch.pointers.clear();
  mTouch.pinchIds = [];
  mTouch.hit = null;
  mTouch.candId = null;
  mTouch.longShown = false;
  mTouch.mode = 'idle';
  canvasFrame.classList.remove('is-panning');
  commitGesturePreview(); // 抬手提交预览位移/倍率到 viewBox 并清除 transform
}

function onCanvasTouchDown(e) {
  if (e.pointerType !== 'touch') return;
  if (!isMobileBoardLayout()) return;
  if (refView.open || !modal.hidden) return;
  if (mobileSheetOpen || mobileTaskSheetOpen) return;
  const target = e.target;
  // 浮层交互（候选 chips / 长按说明 / 按压浮标 / Toast 及其操作按钮）不进入画布手势，保留原生点击
  if (target && target.closest && target.closest('.m-candidates, .m-press, .m-longtip, .toast-stack')) return;
  const id = e.pointerId;
  if (mTouch.pointers.has(id)) return;
  // 已有两根手指在捏合：第三指忽略（但阻止默认滚动）
  if (mTouch.pointers.size >= 2) { e.preventDefault(); return; }
  e.preventDefault();
  if (mTouch.ambigOpen) hideCandidates(true);
  mTouch.pointers.set(id, { x: e.clientX, y: e.clientY });
  if (mTouch.pointers.size === 2) {
    // 第二指落下：立即取消点按 / 长按 / 候选 chips / 点动按压，进入双指捏合
    cancelLongpress();
    hideMobilePress(); hideCandidates(true); hideMobileLongtip();
    releaseMobilePressBtn();
    clearHover();
    setMobileHover(null);
    mTouch.moved = true;
    mTouch.candId = null;
    mTouch.hit = null;
    beginMobilePinch();
    suppressBoardClickUntil = performance.now() + 600;
    return;
  }
  // 第一根手指：开始新手势
  mTouch.mode = 'tap';
  mTouch.tapPointerId = id;
  mTouch.startX = e.clientX; mTouch.startY = e.clientY;
  mTouch.lastPanX = e.clientX; mTouch.lastPanY = e.clientY;
  mTouch.longShown = false;
  mTouch.candId = null;
  mTouch.pressBtnId = null;
  const hit = classifyMobileHit(e, e.clientX, e.clientY);
  mTouch.hit = hit;
  if (hit.kind === 'terminal') {
    mTouch.candId = hit.cands[0].id;
    if (mobileIsAmbig(hit.cands)) {
      mTouch.mode = 'ambig';
      setMobileHover(null);
      hideMobilePress();
      showMobileCandidates(mobileAmbigSet(hit.cands), e.clientX, e.clientY);
    } else {
      showMobilePress(mobilePressLabel(mTouch.candId), e.clientX, e.clientY);
      setMobileHover(hit.candId);
      armLongpress();
    }
  } else if (hit.kind === 'press') {
    mTouch.mode = 'press';
    mTouch.pressBtnId = hit.id;
    setButtonPressed(hit.id, true);
    const comp = COMPONENT_BY_ID[hit.id];
    showMobilePress((comp && comp.name) || hit.id, e.clientX, e.clientY);
  } else {
    setMobileHover(null);
  }
}

function onCanvasTouchMove(e) {
  if (e.pointerType !== 'touch') return;
  if (!mTouch.pointers.has(e.pointerId)) return;
  const p = mTouch.pointers.get(e.pointerId);
  p.x = e.clientX; p.y = e.clientY;

  if (mTouch.mode === 'pinch') {
    if (mTouch.pinchIds.length < 2) return;
    const a = mTouch.pointers.get(mTouch.pinchIds[0]), b = mTouch.pointers.get(mTouch.pinchIds[1]);
    if (!a || !b) return;
    const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const dx = midX - mTouch.lastMidX, dy = midY - mTouch.lastMidY;
    // 先以双指中点为锚缩放，再按中点位移平移（与单指平移方向一致）；手势期间只更新 GPU 预览，不改 viewBox
    if (Math.abs(dist / mTouch.lastDist - 1) > 0.0015) previewZoomAt(dist / mTouch.lastDist, midX, midY);
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) previewPanByPx(dx, dy);
    mTouch.lastMidX = midX; mTouch.lastMidY = midY; mTouch.lastDist = dist;
    suppressBoardClickUntil = performance.now() + 600;
    return;
  }
  if (mTouch.mode === 'press') {
    // 点动按压期间锁定平移；手指滑出按钮外较多时也保持按下直到抬起 / 第二指落下
    return;
  }
  if (mTouch.mode === 'pan') {
    const dx = e.clientX - mTouch.lastPanX, dy = e.clientY - mTouch.lastPanY;
    mTouch.lastPanX = e.clientX; mTouch.lastPanY = e.clientY;
    if (dx || dy) previewPanByPx(dx, dy);
    suppressBoardClickUntil = performance.now() + 500;
    return;
  }
  if (mTouch.mode === 'tap') {
    const dist = Math.hypot(e.clientX - mTouch.startX, e.clientY - mTouch.startY);
    const hit = mTouch.hit;
    if (hit && hit.kind === 'terminal') {
      if (dist > TOUCH_TERM_SLIDE) { beginMobilePan(e.clientX, e.clientY); return; }
      // 按压-滑动-松开选端子：微调（≤28px）时按当前位置实时更新候选
      if (dist > 3) {
        const cands = mobileTerminalCandsAt(e.clientX, e.clientY);
        const nearest = cands.length ? cands[0] : null;
        if (!nearest) { beginMobilePan(e.clientX, e.clientY); return; }
        if (nearest.id !== mTouch.candId) {
          cancelLongpress(); hideMobileLongtip();
          mTouch.candId = nearest.id;
          setMobileHover(nearest.id);
          if (!mTouch.longShown) showMobilePress(mobilePressLabel(nearest.id), e.clientX, e.clientY);
        } else if (mTouch.longShown) {
          // 已显示长按说明后移动超过阈值则收起
          if (dist > 14) { hideMobileLongtip(); mTouch.longShown = false; }
        } else {
          showMobilePress(mobilePressLabel(nearest.id), e.clientX, e.clientY);
        }
      } else if (mTouch.longShown) {
        hideMobileLongtip(); mTouch.longShown = false;
      }
      return;
    }
    if (mTouch.mode === 'tap' && dist > TOUCH_PAN_START) beginMobilePan(e.clientX, e.clientY);
    return;
  }
  if (mTouch.mode === 'ambig') {
    const dist = Math.hypot(e.clientX - mTouch.startX, e.clientY - mTouch.startY);
    if (dist > 14) beginMobilePan(e.clientX, e.clientY);
    return;
  }
}

function onCanvasTouchUp(e) {
  if (e.pointerType !== 'touch') return;
  if (!mTouch.pointers.has(e.pointerId)) return;
  const cancelled = e.type === 'pointercancel' || e.type === 'lostpointercapture';
  mTouch.pointers.delete(e.pointerId);

  if (mTouch.mode === 'pinch') {
    suppressBoardClickUntil = performance.now() + 600;
    if (mTouch.pointers.size >= 1 && !cancelled) {
      // 松一指后剩余手指重新基线化为「只能平移」，不再触发点按
      const rest = [...mTouch.pointers.values()][0];
      mTouch.pinchIds = [];
      beginMobilePan(rest.x, rest.y);
      mTouch.hit = null;
      mTouch.candId = null;
      return;
    }
    // 没有剩余手指或取消：结束整个手势
    endMobileGesture();
    return;
  }
  if (mTouch.pointers.size > 0) return; // 还有其他手指（不应出现，稳妥起见等全部抬起）
  if (cancelled) { endMobileGesture(); hideMobilePress(); hideCandidates(true); hideMobileLongtip(); return; }

  const mode = mTouch.mode;
  const hit = mTouch.hit;
  // 任何触控点按之后都吞掉一次合成 click，避免与鼠标逻辑（端子 / 导线 / 器件 click）双触发
  suppressBoardClickUntil = performance.now() + 450;

  if (mode === 'pan' || mode === 'press') {
    endMobileGesture();
    return;
  }
  if (mode === 'ambig') {
    // 松手不猜测：保留候选 chips 等待点选，手势复位
    hideMobilePress();
    cancelLongpress();
    mTouch.pointers.clear();
    mTouch.mode = 'idle';
    mTouch.hit = null;
    mTouch.candId = null;
    mTouch.ambigOpen = true;
    return;
  }
  if (mode === 'tap') {
    const longShown = mTouch.longShown;
    const candId = mTouch.candId;
    endMobileGesture();
    hideMobilePress();
    hideMobileLongtip();
    if (longShown) return; // 长按看过说明后松手不接线
    if (!hit) return;
    if (hit.kind === 'terminal') {
      if (candId) handleTerminalClick(candId);
      else if (state.pendingTerminal || state.selectedWireId) { state.pendingTerminal = null; state.selectedWireId = null; renderAllDynamic(); }
      return;
    }
    if (hit.kind === 'wire') { selectWire(hit.id); return; }
    if (hit.kind === 'breaker') { toggleQF(hit.id); return; }
    if (hit.kind === 'switch') { toggleSwitch(hit.id); return; }
    if (hit.kind === 'fr') { pressFr(hit.action); return; }
    // 空白处轻点：清除已选起点 / 选中导线（与桌面点击空白一致）
    if (state.pendingTerminal || state.selectedWireId) { state.pendingTerminal = null; state.selectedWireId = null; renderAllDynamic(); }
    return;
  }
  endMobileGesture();
}

/* ---------------- 手机端事件绑定 ---------------- */
function bindMobileEvents() {
  // 顶栏
  if (mTaskChip) mTaskChip.addEventListener('click', () => { setMobileTaskSheet(!mobileTaskSheetOpen); });
  if (mTaskSheetClose) mTaskSheetClose.addEventListener('click', () => setMobileTaskSheet(false));
  if (mTaskSheet) mTaskSheet.addEventListener('click', (e) => { if (e.target === mTaskSheet) setMobileTaskSheet(false); });
  if (mTaskList) mTaskList.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('.task-tab') : null;
    if (!btn) return;
    setMobileTaskSheet(false);
    if (btn.dataset.task !== state.taskId) switchTask(btn.dataset.task);
  });
  if (mBtnMore) mBtnMore.addEventListener('click', (e) => { e.stopPropagation(); setMobileMore(!mobileMoreOpen); });
  if (mMoreMenu) mMoreMenu.addEventListener('click', (e) => {
    // 点任何菜单项后收起菜单（按钮自身逻辑照常触发）
    if (e.target.closest && e.target.closest('button')) setMobileMore(false);
  });
  if (mBtnRef) mBtnRef.addEventListener('click', () => { openRefLightbox(); });

  // 情境条
  if (mCtxCancel) mCtxCancel.addEventListener('click', () => { cancelMobileTouch('ctx'); clearSelection(); });
  if (mCtxDelete) mCtxDelete.addEventListener('click', () => {
    const id = state.selectedWireId;
    if (id) deleteWire(id);
  });
  if (mCtxBack) mCtxBack.addEventListener('click', () => {
    if (state.pendingTerminal) centerBoardOnTerminal(state.pendingTerminal);
  });

  // 面板开关 / 抽屉
  if (mBtnPanelDock) mBtnPanelDock.addEventListener('click', () => toggleMobileSheet());
  if (mBtnPanelRail) mBtnPanelRail.addEventListener('click', () => toggleMobileSheet());
  if (mSheetClose) mSheetClose.addEventListener('click', () => closeMobileSheet());
  if (sideBackdrop) sideBackdrop.addEventListener('click', () => closeMobileSheet());
  if (mSheetGrab) {
    mSheetGrab.addEventListener('pointerdown', onSheetGrabDown);
    mSheetGrab.addEventListener('pointermove', onSheetGrabMove);
    mSheetGrab.addEventListener('pointerup', onSheetGrabUp);
    mSheetGrab.addEventListener('pointercancel', onSheetGrabUp);
  }

  // 候选 chips：点选确认（pointerdown 响应最快，同时阻止冒泡到画布手势）
  if (mCandidates) {
    mCandidates.addEventListener('pointerdown', (e) => {
      const chip = e.target.closest ? e.target.closest('.m-cand') : null;
      if (!chip) return;
      e.preventDefault();
      e.stopPropagation();
      confirmMobileCandidate(chip.dataset.terminal);
    });
    mCandidates.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const chip = e.target.closest ? e.target.closest('.m-cand') : null;
      if (!chip) return;
      e.preventDefault();
      confirmMobileCandidate(chip.dataset.terminal);
    });
  }

  // 点击浮层以外区域：收起更多菜单 / 科目列表 / 候选 chips
  document.addEventListener('pointerdown', (e) => {
    const t = e.target;
    const inEl = (sel) => !!(t && t.closest && t.closest(sel));
    if (mobileMoreOpen && !inEl('#m-more-menu') && !inEl('#m-btn-more')) setMobileMore(false);
    if (mobileTaskSheetOpen && !inEl('.m-task-sheet-card')) setMobileTaskSheet(false);
    if (mCandidates && !mCandidates.hidden && !inEl('#mobile-candidates')) hideCandidates(true);
  }, true);

  // 画布触控（仅 pointerType === 'touch'）
  canvasFrame.addEventListener('pointerdown', onCanvasTouchDown);
  window.addEventListener('pointermove', onCanvasTouchMove);
  window.addEventListener('pointerup', onCanvasTouchUp);
  window.addEventListener('pointercancel', onCanvasTouchUp);
  window.addEventListener('lostpointercapture', onCanvasTouchUp);
  // 上下文菜单（长按）在画布上抑制
  canvasFrame.addEventListener('contextmenu', (e) => {
    if (isMobileBoardLayout()) { e.preventDefault(); }
  });
}

/* ---------------- 画布帧 / 窗口尺寸变化 ---------------- */
function onCanvasFrameResize() {
  if (!BOARD) return;
  if (!canvasFrame.clientWidth || !canvasFrame.clientHeight) return;
  const info = syncMobileLayout();
  if (info.breakpointChanged) {
    // 跨手机断点：进入手机布局回到工作倍率；离开手机布局（回桌面 / 平板）复位为 100% 适配一屏，
    // 不再沿用手机端工作倍率（修复非粗指针横屏尺寸残留约 193% 缩放）
    syncBoardView(true);
  } else if (info.mobile) {
    // 手机端同断点内旋转 / 地址栏显隐：按旋转前绝对倍率反推 z，中心与倍率不漂移
    syncBoardView(false, { preserveScale: true });
  } else {
    syncBoardView(false);
  }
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
  if (btnSubmit) btnSubmit.addEventListener('click', () => submitExam('manual'));
  if (btnRetake) btnRetake.addEventListener('click', retakeExam);
  btnAuto.addEventListener('click', requestAutoWire);
  btnUndo.addEventListener('click', undo);
  btnRedo.addEventListener('click', redo);
  btnClear.addEventListener('click', requestClear);
  btnRef.addEventListener('click', toggleReference);
  btnExport.addEventListener('click', exportWires);
  // 跨标签页同步：其他标签页写入学习模式状态 / 变更考场会话时刷新或作废本页考场态
  window.addEventListener('storage', onWindowStorage);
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
    if (item) {
      selectWire(item.dataset.wireId);
      // 手机端：点选清单里的导线后自动收起抽屉、回到画布并把取景移到该导线中点（高亮可见）
      if (isMobileBoardLayout()) { closeMobileSheet(); focusBoardOnWire(item.dataset.wireId); }
    }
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
  if (h > 0) {
    document.documentElement.style.setProperty('--top-shell-h', h + 'px');
    document.documentElement.style.setProperty('--m-top-h', h + 'px');
  }
}

function init() {
  hydrateState();
  applyLayout();
  syncMobileLayout(true); // 先按断点确定手机 / 桌面外壳并搬迁节点，再构建 SVG 与基准视口
  applySidebarState();
  buildStaticSvg();
  buildPalette();
  renderTaskTabs();
  syncMobileLayout(true); // 先按断点确定手机 / 桌面外壳并搬迁节点，再计算顶栏高度与画布基准视口
  syncTopShellHeight();
  const shell = document.querySelector('.top-shell');
  if (shell && typeof ResizeObserver === 'function') new ResizeObserver(syncTopShellHeight).observe(shell);
  // 画布帧尺寸变化（窗口缩放、侧栏收起/展开、跨断点、手机横竖屏旋转、地址栏显隐）后重算基准视口
  if (canvasFrame && typeof ResizeObserver === 'function') new ResizeObserver(onCanvasFrameResize).observe(canvasFrame);
  window.addEventListener('resize', () => {
    const info = syncMobileLayout();
    syncTopShellHeight();
    if (!BOARD || !canvasFrame.clientWidth || !canvasFrame.clientHeight) return;
    // 跨断点：进入手机布局回到工作倍率，离开手机布局复位为 100% 适配一屏；
    // 同断点内桌面缩放只重算基准视口（手机端旋转/地址栏显隐由 ResizeObserver 的 preserveScale 处理）
    if (info.breakpointChanged) syncBoardView(true);
    else if (!isMobileBoardLayout()) syncBoardView(false);
  });
  bindEvents();
  bindMobileEvents();
  // 学习模式正计时清零；若本地状态为考场模式：按持久化的分科考场会话恢复（deadlineAt 绝对时间戳 → 剩余秒数），
  // 本科没有会话才新开一场；已过 deadlineAt 且未交卷则在布线与仿真就绪后立即自动交卷锁定。
  const bootTiming = beginTimingForMode();
  startTimer();
  recomputeRoutes();
  runSimulation({ quiet: true });
  if (bootTiming === 'expired') submitExam('timeout');
  updateTaskTabsState();
  saveState();
}

// 供无头浏览器自检与调试使用的只读/受控接口（不参与正常交互）
window.__elecSim = {
  getState: () => {
    // 考场防作弊：未交卷时锁定逐条错误明细，只保留分数与统计，交卷后才解锁供复盘
    const checkDetailsLocked = isExam() && !examSession.submitted;
    // v2.5：考场未交卷时 fault 仅保留中性摘要（label + trip，清空 message 定位文案与 wireIds），warnings 返回 []；
    // 交卷解锁后恢复完整诊断信息；学习模式始终完整返回
    const faultMasked = checkDetailsLocked && !!state.fault;
    return {
    mode: state.mode, taskId: state.taskId, selectedColor: state.selectedColor,
    showRef: state.showRef, sideTab: state.sideTab, sideCollapsed: !!state.sideCollapsed,
    refSchematic: (getRefSchematic(state.taskId) || {}).id || null,
    lightboxOpen: refView.open,
    layoutId: currentTask().layout.id,
    board: { width: BOARD.width, height: BOARD.height },
    componentCount: currentLayout().components.length,
    terminalCount: TERMINAL_LIST.length,
    wires: cloneWires(currentWires()),
    wireCounts: Object.fromEntries(TASKS.map(t => [t.id, (currentBucket()[t.id] || []).length])),
    examWireCounts: Object.fromEntries(TASKS.map(t => [t.id, (state.examWiresByTask[t.id] || []).length])),
    learningWireCounts: Object.fromEntries(TASKS.map(t => [t.id, (state.wiresByTask[t.id] || []).length])),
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
      warnings: checkDetailsLocked ? [] : (state.sim.warnings || []).map(w => ({ type: w.type, comp: w.comp, voltage: w.voltage, rated: w.rated, message: w.message })),
    } : null,
    fault: state.fault ? (faultMasked
      ? { label: state.fault.trip ? '短路跳闸' : '接线故障', trip: state.fault.trip }
      : { label: state.fault.label, message: state.fault.message, wireIds: state.fault.wireIds, trip: state.fault.trip }) : null,
    selectedWireId: state.selectedWireId, pendingTerminal: state.pendingTerminal,
    check: state.checkResult ? {
      score: state.checkResult.result.score, passed: state.checkResult.result.passed,
      topologyScore: state.checkResult.result.topologyScore, colorScore: state.checkResult.result.colorScore,
      stats: state.checkResult.result.stats,
      errors: checkDetailsLocked ? [] : state.checkResult.result.errors.map(e => ({ type: e.type, text: e.text, wireId: e.wireId })),
      duplicateWires: checkDetailsLocked ? [] : (state.checkResult.result.duplicateWires || []).map(d => ({ wireId: d.wireId, index: d.index, from: d.from, to: d.to })),
      detailsLocked: checkDetailsLocked,
      correctColoredRefs: state.checkResult.result.correctColoredRefs, refWireCount: state.checkResult.result.refWireCount,
      summary: state.checkResult.result.summary,
      final: !!(isExam() && examSession.submitted), reason: isExam() ? (examSession.submitReason || '') : '',
    } : null,
    checkExpanded: state.checkExpanded,
    overvoltage: !!state.overvoltage,
    exam: examSnapshot(),
    routeCount: routeMap.size,
    undoDepth: undoStack().length,
    redoDepth: redoStack().length,
    };
  },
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
  submitExam: (reason) => submitExam(reason || 'manual'),
  retakeExam: () => retakeExam(),
  examState: () => ({ ...examSnapshot(), readOnly: examLockedNow() }),
  // 仅用于自动化：直接走导入入口（考场模式下应被 applyImport 防护拦截）
  importData: (data) => { applyImport(data); return cloneWires(currentWires()); },
  // 仅用于自动化：直接走导出入口（考场模式下应被 exportWires 入口拦截并提示）
  exportData: () => exportWires(),
  // 仅用于自动化：查看各科考场会话（含休眠会话）的持久化字段：checksUsed / deadlineAt / submitted / submitReason / remainingSec
  examSessions: () => Object.fromEntries(TASKS.map(t => {
    const s = getExamSession(t.id);
    return [t.id, {
      active: !!s.active, submitted: !!s.submitted, checksUsed: s.checksUsed, checkLimit: s.checkLimit,
      remainingSec: s.remainingSec, deadlineAt: s.deadlineAt, startedAt: s.startedAt,
      submitReason: s.submitReason || '', submittedAt: s.submittedAt || 0,
    }];
  })),
  // 仅用于自动化：把当前科考场截止时间提前 sec 秒并立即走一次真实计时 tick（验证倒计时归零自动交卷），随后持久化
  examAdvanceClock: (sec) => {
    if (!isExam() || !examSession.active || examSession.submitted) return false;
    const ms = Math.max(0, Number(sec) || 0) * 1000;
    examSession.deadlineAt -= ms;
    examSession.startedAt -= ms;
    tickTimer();
    saveState();
    return true;
  },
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
    // v2.5：考场模式且未交卷时禁止通过控制台读出参考接线路由（交卷解锁 / 学习模式恢复正常返回）
    if (isExam() && !examSession.submitted) return [];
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
    mobile: isMobileBoardLayout(),
    stageTransform: stageEl ? stageEl.style.transform : '',
    base: { x: boardBase.x, y: boardBase.y, w: boardBase.w, h: boardBase.h, x0: boardBase.x0, y0: boardBase.y0, x1: boardBase.x1, y1: boardBase.y1 },
  }),
  clientToBoard: (x, y) => clientToBoard(x, y),
  zoomAt: (factor, clientX, clientY) => zoomBoardAt(factor, clientX, clientY),
  zoomCenter: (factor) => zoomBoardCenter(factor),
  resetView: () => resetBoardView(),
  panBy: (dx, dy) => panBoardByPx(dx, dy),
  setSideCollapsed: (flag) => setSideCollapsed(flag),
  toast: (m, t, d) => toast(m, t, d),
  clearToasts: () => clearToasts(),
  // 手机端适配接口（只读 / 受控）：断点、抽屉、情境条、触控状态与几何命中
  isMobile: () => isMobileBoardLayout(),
  mobileLayout: () => ({
    state: mobileLayoutState, orient: appEl.dataset.morient || '',
    sheetOpen: mobileSheetOpen, moreOpen: mobileMoreOpen, taskSheetOpen: mobileTaskSheetOpen,
    workScale: MOBILE_WORK_SCALE, zoomLimits: zoomLimits(), topH: getComputedStyle(document.documentElement).getPropertyValue('--m-top-h').trim(),
  }),
  openSheet: (tab) => openMobileSheet(tab),
  closeSheet: () => closeMobileSheet(),
  mobileCtx: () => ({
    text: mCtxText ? mCtxText.textContent : '',
    shown: mobileCtx ? mobileCtx.classList.contains('is-shown') : false,
    back: mCtxBack ? !mCtxBack.hidden : false,
    cancel: mCtxCancel ? mCtxCancel.textContent : '',
    cancelHidden: mCtxCancel ? mCtxCancel.hidden : true,
    delHidden: mCtxDelete ? mCtxDelete.hidden : true,
  }),
  touchState: () => ({
    mode: mTouch.mode, pointers: mTouch.pointers.size, candId: mTouch.candId,
    ambigOpen: mTouch.ambigOpen, pressBtnId: mTouch.pressBtnId, longShown: mTouch.longShown,
  }),
  mobileCandidates: () => (mCandidates && !mCandidates.hidden ? { ids: mCandidates.dataset.ids || '', shown: true } : { ids: '', shown: false }),
  boardScale: () => boardScale(),
  overlayK: () => overlayK(),
  // 仅用于自动化：读取手势预览态（rAF 合帧写入外层 #canvas-stage 的 transform 与累计位移/倍率；
  // 抬手后 active=false，但 stage transform 保留为提交后的视图、viewBox 不变；scheduler 标明合帧通道 raf/timer）
  gesturePreview: () => ({
    active: gesturePreview.active,
    gesturing: !!(canvasFrame && canvasFrame.classList.contains('is-gesturing')),
    tx: gesturePreview.tx, ty: gesturePreview.ty, s: gesturePreview.s,
    z: gesturePreview.z0 * gesturePreview.s,
    scheduler: gesturePreview.mode,
    pendingRaf: !!gesturePreview.raf, pendingTimer: !!gesturePreview.timer,
    transform: stageEl ? stageEl.style.transform : '',
    stageTransform: stageEl ? stageEl.style.transform : '',
    boardTransform: boardEl ? boardEl.style.transform : '',
    willChange: stageEl ? stageEl.style.willChange : '',
    viewBox: boardEl ? boardEl.getAttribute('viewBox') : '',
  }),
  hitTest: (clientX, clientY) => {
    const cands = mobileTerminalCandsAt(clientX, clientY);
    const wire = mobilePickWireAt(clientX, clientY);
    return { cands: cands.map(c => ({ id: c.id, d: Math.round(c.d * 10) / 10 })), wire: wire ? wire.id : null };
  },
  focusBoardOnWire: (id) => focusBoardOnWire(id),
  centerOnTerminal: (id) => centerBoardOnTerminal(id),
};

init();
