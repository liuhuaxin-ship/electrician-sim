// exam-session.js — 考场模式会话状态机（倒计时 / 自动交卷 / 检查次数上限 / 交卷锁定）
// 纯逻辑、无 DOM、无计时器副作用：时间由调用方以 now(ms) 传入，便于 selftest 直接断言。
// 规则：
// - 进入考场模式、切换科目（未交卷时）或点击「重新开始」都会开启一场新考试：倒计时 = 规定时长，检查机会 = EXAM_CHECK_LIMIT；
// - 倒计时归零由调用方根据 tickExam().expired 触发自动交卷；
// - 交卷（手动或超时自动）后 submitted=true 即锁定：画布与器件只读，错误明细解锁供复盘；
// - 交卷前每次「检查接线」消耗 1 次机会，机会用完后只能交卷；交卷后不可再检查。

export const EXAM_CHECK_LIMIT = 1;      // 考场模式每场允许的「检查接线」次数上限
export const EXAM_WARN_SECONDS = 300;   // 剩余 ≤ 5 分钟 → 计时器预警变色
export const EXAM_DANGER_SECONDS = 60;  // 剩余 ≤ 1 分钟 → 计时器危险变色

export function createExamSession() {
  return {
    active: false,        // 是否处于考场会话中（学习模式为 false）
    taskId: null,         // 本场考试对应的科目
    durationSec: 0,       // 规定时长（秒）
    remainingSec: 0,      // 剩余秒数（显示值）
    startedAt: 0,         // 开始时间戳（ms）
    deadlineAt: 0,        // 截止时间戳（ms）
    submitted: false,     // 是否已交卷（交卷后锁定画布与器件）
    submittedAt: 0,
    submitReason: '',     // 'manual' | 'timeout'
    checksUsed: 0,        // 已用检查次数
    checkLimit: EXAM_CHECK_LIMIT,
  };
}

function toInt(v, lo, hi) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

/** 开始一场新考试（覆盖旧会话） */
export function startExam(session, { taskId = null, minutes = 30, now = Date.now() } = {}) {
  const durationSec = toInt((Number(minutes) || 30) * 60, 60, 4 * 3600);
  session.active = true;
  session.taskId = taskId;
  session.durationSec = durationSec;
  session.remainingSec = durationSec;
  session.startedAt = now;
  session.deadlineAt = now + durationSec * 1000;
  session.submitted = false;
  session.submittedAt = 0;
  session.submitReason = '';
  session.checksUsed = 0;
  session.checkLimit = EXAM_CHECK_LIMIT;
  return session;
}

/** 结束考场会话（切回学习模式时调用） */
export function endExam(session) {
  session.active = false;
  session.taskId = null;
  session.durationSec = 0;
  session.remainingSec = 0;
  session.startedAt = 0;
  session.deadlineAt = 0;
  session.submitted = false;
  session.submittedAt = 0;
  session.submitReason = '';
  session.checksUsed = 0;
  return session;
}

/**
 * 把会话推进到 now：更新 remainingSec。
 * 返回 { remainingSec, expired, changed }；expired=true 表示倒计时归零且尚未交卷（调用方据此自动交卷）。
 * 已交卷或非考场会话时不做任何事。
 */
export function tickExam(session, now = Date.now()) {
  if (!session.active || session.submitted) {
    return { remainingSec: session.remainingSec, expired: false, changed: false };
  }
  const rem = Math.max(0, Math.ceil((session.deadlineAt - now) / 1000));
  const changed = rem !== session.remainingSec;
  session.remainingSec = rem;
  return { remainingSec: rem, expired: rem <= 0, changed };
}

/** 已用答题时间（秒） */
export function examElapsed(session) {
  if (!session.active) return 0;
  return Math.max(0, session.durationSec - session.remainingSec);
}

/** 是否处于「已交卷」锁定态 */
export function examLocked(session) {
  return !!(session.active && session.submitted);
}

/** 本场是否还能点「检查接线」；reason: 'inactive' | 'submitted' | 'exhausted' | '' */
export function examCheckState(session) {
  if (!session.active) return { allowed: false, reason: 'inactive' };
  if (session.submitted) return { allowed: false, reason: 'submitted' };
  if (session.checksUsed >= session.checkLimit) return { allowed: false, reason: 'exhausted' };
  return { allowed: true, reason: '' };
}

/** 消耗一次检查机会；成功返回 true */
export function useExamCheck(session) {
  if (!examCheckState(session).allowed) return false;
  session.checksUsed += 1;
  return true;
}

/** 交卷（手动或超时自动）：只允许交卷 1 次，成功返回 true。交卷后会话进入锁定态。 */
export function submitExamSession(session, { now = Date.now(), reason = 'manual' } = {}) {
  if (!session.active || session.submitted) return false;
  session.submitted = true;
  session.submittedAt = now;
  session.submitReason = reason === 'timeout' ? 'timeout' : 'manual';
  if (session.submitReason === 'timeout') session.remainingSec = 0;
  return true;
}

/** 计时器紧急度：'idle'（未激活或已交卷）| 'normal' | 'warn'（≤5 分钟）| 'danger'（≤1 分钟） */
export function examUrgency(session) {
  if (!session.active || session.submitted) return 'idle';
  if (session.remainingSec <= EXAM_DANGER_SECONDS) return 'danger';
  if (session.remainingSec <= EXAM_WARN_SECONDS) return 'warn';
  return 'normal';
}
