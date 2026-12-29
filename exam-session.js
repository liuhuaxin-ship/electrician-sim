// exam-session.js — 考场模式会话状态机（倒计时 / 自动交卷 / 检查次数上限 / 交卷锁定）
// 纯逻辑、无 DOM、无计时器副作用：时间由调用方以 now(ms) 传入，便于 selftest 直接断言。
// 规则：
// - 考场会话按科目分开保存（app.js 用 Map<taskId, session>）：考场内切科再切回时，原样恢复该科剩余倒计时、已用检查次数与交卷锁定态；
// - 首次进入考场、或点击「重新开始」会开启该科的新一场考试：倒计时 = 规定时长，检查机会 = EXAM_CHECK_LIMIT；
// - 倒计时归零由调用方根据 tickExam().expired 触发自动交卷；
// - 交卷（手动或超时自动）后 submitted=true 即锁定：画布与器件只读，错误明细解锁供复盘；
// - 交卷前每次「检查接线」消耗 1 次机会，机会用完后只能交卷；交卷后不可再检查；
// - 会话可通过 serializeExamSession / restoreExamSession 持久化到 localStorage：deadlineAt 为绝对时间戳，
//   刷新后按 deadlineAt - now 恢复剩余时间；已过 deadlineAt 且未交卷由调用方立即按 timeout 自动交卷。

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
  // 防篡改：deadlineAt 不得晚于 startedAt + durationSec*1000，remainingSec 不得超过规定时长
  let clamped = false;
  if (session.startedAt > 0 && session.durationSec > 0) {
    const maxDeadline = session.startedAt + session.durationSec * 1000;
    let dl = Number(session.deadlineAt);
    if (!Number.isFinite(dl) || dl > maxDeadline) { dl = maxDeadline; session.deadlineAt = dl; clamped = true; }
  }
  const rem = Math.min(session.durationSec, Math.max(0, Math.ceil((session.deadlineAt - now) / 1000)));
  const changed = clamped || rem !== session.remainingSec;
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

/** 把会话序列化为可持久化的纯数据；未开始（inactive）的会话返回 null。
 *  未交卷会话的 remainingSec 按 now 与绝对截止时间现算；已交卷会话保留冻结时的 remainingSec 与交卷信息。 */
export function serializeExamSession(session, now = Date.now()) {
  if (!session || !session.active || !(Number(session.deadlineAt) > 0)) return null;
  const durationSec = toInt(session.durationSec, 60, 4 * 3600);
  const remainingSec = session.submitted
    ? toInt(session.remainingSec, 0, durationSec)
    : Math.max(0, Math.min(durationSec, Math.ceil((session.deadlineAt - now) / 1000)));
  return {
    durationSec,
    startedAt: Number(session.startedAt) || 0,
    deadlineAt: Number(session.deadlineAt),
    remainingSec,
    checksUsed: toInt(session.checksUsed, 0, EXAM_CHECK_LIMIT),
    submitted: !!session.submitted,
    submittedAt: session.submitted ? (Number(session.submittedAt) || 0) : 0,
    submitReason: session.submitted ? (session.submitReason === 'timeout' ? 'timeout' : 'manual') : '',
  };
}

/**
 * 从持久化数据恢复一场考试会话（刷新 / 重载后）：
 * - active 由数据是否有效（deadlineAt 为正常时间戳）决定；
 * - 未交卷：remainingSec = clamp(ceil((deadlineAt - now) / 1000), 0, durationSec)，过期时为 0；
 *   是否过期交给调用方用 tickExam(session, now).expired 判断，并立即 submitExam('timeout') 自动交卷锁定；
 * - 已交卷：保持冻结的 remainingSec、submitReason 与 submittedAt（超时为 0 秒）；
 * - 无效数据（非对象、deadlineAt 非法）返回 null，由调用方按「无会话」处理。
 */
export function restoreExamSession(saved, { taskId = null, minutes = 30, now = Date.now() } = {}) {
  if (!saved || typeof saved !== 'object') return null;
  const deadlineAt = Number(saved.deadlineAt);
  if (!Number.isFinite(deadlineAt) || deadlineAt <= 0) return null;
  const fallbackDur = toInt((Number(minutes) || 30) * 60, 60, 4 * 3600);
  const durRaw = Number(saved.durationSec);
  const durationSec = Number.isFinite(durRaw) && durRaw > 0 ? toInt(durRaw, 60, 4 * 3600) : fallbackDur;
  const s = createExamSession();
  s.active = true;
  s.taskId = taskId;
  s.durationSec = durationSec;
  const startedRaw = Number(saved.startedAt);
  s.startedAt = Number.isFinite(startedRaw) && startedRaw > 0 && startedRaw <= deadlineAt
    ? startedRaw
    : Math.max(0, deadlineAt - durationSec * 1000);
  // 防篡改：deadlineAt 超过 startedAt + durationSec*1000 时钳制回规定上限，再用钳制后的值计算剩余时间
  const maxDeadline = s.startedAt + durationSec * 1000;
  s.deadlineAt = Math.min(deadlineAt, maxDeadline);
  s.checkLimit = EXAM_CHECK_LIMIT;
  s.checksUsed = toInt(saved.checksUsed, 0, EXAM_CHECK_LIMIT);
  s.submitted = saved.submitted === true;
  const subAt = Number(saved.submittedAt);
  s.submittedAt = s.submitted && Number.isFinite(subAt) && subAt > 0 ? subAt : 0;
  s.submitReason = s.submitted ? (saved.submitReason === 'timeout' ? 'timeout' : 'manual') : '';
  if (s.submitted) {
    const remRaw = Number(saved.remainingSec);
    s.remainingSec = Number.isFinite(remRaw) && saved.remainingSec !== null && saved.remainingSec !== ''
      ? toInt(remRaw, 0, durationSec)
      : Math.max(0, Math.min(durationSec, Math.ceil((s.deadlineAt - now) / 1000)));
    if (s.submitReason === 'timeout') s.remainingSec = 0;
  } else {
    s.remainingSec = Math.max(0, Math.min(durationSec, Math.ceil((s.deadlineAt - now) / 1000)));
  }
  return s;
}

