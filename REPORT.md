# 高压电工实操台 · 验收报告（REPORT）

> 交付物：`electrician-sim/` 纯前端、零构建、离线可运行的多科目电工实操接线训练台（5 科：K31-01 ～ K31-05）。
> 当前版本：v2.5（手机端外层容器常驻 GPU transform + 控制台泄题面脱敏）｜ 报告日期：2026-12-29
> 自检结果（Chrome headless 实测）：**`selftest.html` 246/246 通过**；`uitest.html` 60 项中 **49 通过 / 11 失败**（失败均为旧三科桌面遗留 [01]–[31]，v2.5 与 v2.4 改动及用例 [32]–[60] 全部通过，0 新失败）；v2.3 临时集成探针 30/30（探针已删除，不随仓库提交）。
> 说明：本报告取代此前 v2.4 及更早记录；当前规格以 [SPEC.md](SPEC.md) v2.5 为准。v2.4 历史修复摘要见 §2.8，v2.3 历史修复见 §3，v2.3 历史自检见 §4，提交历史见 §7。

## 1. 科目概览

| 编号 | 名称 | 画布 | 元件 | 端子 | 参考导线 | 考场限时 `examMinutes` | 难度 / 参考用时 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K31-01 | 低压配电箱安装接线 | 2000×1480 | 9 | 24 | 13 | 20 分钟 | 基础 / 约 12–20 分钟 |
| K31-02 | 单相电能表带照明电路的接线 | 2000×1480 | 12 | 38 | 21 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-03 | 三相异步电动机单向连续运转（带点动）控制电路的接线 | 2000×1480 | 10 | 56 | 28 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-04 | 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线 | 2000×1728 | 15 | 69 | 34 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-05 | 三相异步电动机正反转运行电路的接线 | 2000×1536 | 11 | 64 | 38 | 35 分钟 | 进阶 / 约 25–35 分钟 |

5 科均包含：任务说明（摘要 / 步骤 / 要点口诀 / 线色规则 / 操作说明）、固定布局与端子、标准参考导线（全部经 8px 栅格正交路由器生成，0 fallback）、「参考图纸」页签内嵌 SVG 原理图与缩放灯箱。

## 2. v2.5 本轮修复（Part A 手机端外层容器常驻 GPU transform 3 项 + Part B 控制台泄题面脱敏 2 项）

背景：v2.4 的手机手势虽然手势期间不再改 `viewBox`，但仍把 `transform` 写在 `#board` 上（临时 `will-change`、起手加抬手删），抬手后又清空 `transform` 再重写 `viewBox`，每帧除 rAF 外还并行挂着 `setTimeout(16)` 兜底，并调用 `updateZoomLabel()` 等，拖动手感仍有起手 / 抬手顿挫，「回到起点」按钮的显隐在手势中也按旧视口计算；另外 Muse 复核指出 2 处控制台泄题面：考场未交卷时 `getState().fault / sim.warnings` 暴露故障文案与定位导线，`refRoutes()` 可直接读出参考接线路由。本轮按 A-1～A-3、B-4～B-5 全部闭合。

### 2.1 A-1：手机端画布变换升级为外层 `#canvas-stage` 常驻 GPU transform

- `index.html`：`<div class="canvas-inner" id="canvas-stage">`。
- `style.css` 移动媒体查询：`.canvas-scroll { position: relative; … }`；`.canvas-inner` 改为 `position:absolute; left:0; top:0; display:block; transform-origin:0 0; will-change:transform; contain:layout style paint`（**常驻**，不随手势增删）；移除 `.canvas-frame.is-gesturing #board { will-change: transform; }`（`#board` 自身不再加 `will-change`），保留 `.is-gesturing` 下暂停 `.wire-glow / .pending-ring / .fault-ring` 动画。
- `app.js`：新增 `stageEl = $('canvas-stage')`、`mobileStageScale(z)`、`mobileStageTransform(z, cx, cy)`。手机端 `#board` 始终保持 `viewBox = '0 0 ' + BOARD.width + ' ' + BOARD.height` 与固定像素尺寸（不随手势或提交变化）；stage 由 JS 按 `BOARD.width × BOARD.height` 写内联 px 宽高，`#board` 宽高 100% 使 1 画板单位 = 1px。`renderBoardView()` 手机端只在 width / height / transform 字符串变化时写入 `stageEl.style`（否则零写入），transform 为 `translate3d(fw/2 - s*cx, fh/2 - s*cy, 0) scale(s)`，`s = fw * z / base.w`（与 `boardScale()` / `terminalInViewport()` 同构）；桌面端保持原 `viewBox` 方案，切回桌面时清空 stage 的 `transform / width / height` 并恢复 `viewBox`。
- 手势预览与提交：`gesturePreview` 增加 `labelZ`（上次写缩放标签时的倍率）与 `mode`（待处理通道 `'raf' | 'timer'`，flush 后清空）；新增 `gesturePreviewStageTransform(gp)`：`sAbs = scale0 * s`、`txAbs = fw/2 + tx - sAbs*cx0`、`tyAbs = fh/2 + ty - sAbs*cy0`；`applyGesturePreviewFrame()` 只写 stage transform（相等不写）；`commitGesturePreview()` 仍按 `z1 = clamp(z0*s)`、`sEff = z1/z0`、`cx1 = cx0 - tx/(scale0*sEff)`、`cy1 = cy0 - ty/(scale0*sEff)` 提交 `boardView`，然后由 `renderBoardView()` 重写同一条等价 stage transform——**不清空 transform、不重绘 viewBox**，只移除 `.is-gesturing`。`clientToBoard()` 走 `boardEl.getScreenCTM().inverse()`，自动包含 stage 的 CSS transform，点击 / 端子命中零偏移。

### 2.2 A-2：前台手势只用 rAF，隐藏页面才用 16ms 定时器兜底

- `scheduleGesturePreviewFrame()`：`document.hidden` 为假（前台可见）时只挂 `requestAnimationFrame(flushGesturePreviewFrame)`，不再同时挂 `setTimeout(16)`；仅 `document.hidden === true`（或环境无 rAF）时挂 16ms `setTimeout` 兜底；同一帧内多次 `pointermove` 合并为一次写入；`flushGesturePreviewFrame()` 清 `mode`。

### 2.3 A-3：帧内零冗余写入、缩放标签 1% 节流、预览态刷新「回到起点」

- `applyGesturePreviewFrame()` 每帧只写 stage 的 `transform`；纯平移帧不调用 `updateZoomLabel()`；缩放百分比仅在 `|zCur - labelZ| / labelZ > 1%` 时更新（抬手提交时由 `renderBoardView()` 无条件写入最终值）。
- `terminalScreenInfo(id)`：手势中按 `c + gp.fw/2 + gp.tx + scale0*gp.s*(t.x - gp.cx0)` 推算端子屏幕位置（与 stage transform 等价），静止按 `frameRect.left/top + fw/2 + s*(x - cx)`；`terminalInViewport()` 与 `refreshMobileCtxBack()` 均基于它；帧尾调用 `refreshMobileCtxBack()`，仅在按钮 hidden 状态变化时写 DOM，保证「回到起点」（`#m-ctx-back`）显隐使用最新 `(tx, ty, s)`。

### 2.4 B-4：考场未交卷 `getState().fault / sim.warnings` 脱敏

- `getState()` 复用未交卷锁定条件 `checkDetailsLocked = isExam() && !examSession.submitted`：锁定时 `fault` 仅返回 `{ label, trip }`（`label = state.fault.trip ? '短路跳闸' : '接线故障'`，清空 `message / wireIds / kinds / wirePairs / comps / terminals` 等定位与类型字段），`sim.warnings` 恒返回 `[]`；交卷后或学习模式恢复完整 `fault` 与 `warnings`（`{ type, comp, voltage, rated, message }`）。

### 2.5 B-5：考场未交卷 `refRoutes()` 返回空

- `__elecSim.refRoutes()` 开头 `if (isExam() && !examSession.submitted) return [];`；学习模式与考场交卷后恢复正常返回（`{ id, points, fallback, from, to }`）。

### 2.6 接口与文档

- `__elecSim.gesturePreview()` 现在返回 `active, gesturing, tx, ty, s, z, scheduler, pendingRaf, pendingTimer, transform, stageTransform, boardTransform, willChange, viewBox`；`boardView()` 增加 `mobile` 与 `stageTransform`；`refRoutes()` 文档化未交卷返回 `[]`。
- `SPEC.md` / `REPORT.md` 升级 v2.5。

### 2.7 测试与实测结果

> 环境：本机无 Node / npm / bun；Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless 经本机 `python -m http.server 8791` 加载页面，读取结果 JSON（临时 runner / 详情脚本位于系统临时目录，不入库）。未执行 `node --check` 与 `.mjs` 离线脚本；所有改动 JS 均由 Chrome 实际加载执行。

- `selftest.html`：实测 `total=246 passed=246 failed=0`（v2.4 基线 240 项 + v2.5 新增 6 项，均为 §8.13 异步 iframe 用例：学习 `refRoutes()` 非空 / 考场未交卷 `refRoutes()` 为空且 `pe-return` warning 脱敏为 `[]` / 交卷后恢复；相间短路未交卷 `fault` 仅 `{label:'短路跳闸', trip}` 且 `sim.warnings === []`、`refRoutes() === []`，交卷后恢复完整诊断；零地混接未交卷 `fault` 仅 `{label:'接线故障', trip:null}`，交卷后恢复真实 `label / message / wireIds`）。
- `uitest.html`：实测 `total=60 passed=49 failed=11`。失败 11 项仍全部为旧三科桌面遗留（[01][02][03][06][23][24][27][28][29][30][31]，与 v2.3 / v2.4 基线一致，0 新失败）；通过 49 项 = 旧三科中仍通过 20 项 + [32]–[42] 手机端专项 11 项 + [43] 舞台常驻样式与 GPU 降载 1 项 + [44]–[46] 断点切换 3 项 + [47]–[52] 考场 UI 闭环 6 项 + [53]–[60] 考场防作弊 8 项。测试不新增 / 不重编号用例（保持 60 项）。
- 测试适配：headless iframe 中 rAF 不可靠，`uitest.html` 在手机 iframe 内把 `requestAnimationFrame / cancelAnimationFrame` 改为 16ms 定时驱动，仍走应用真实 rAF 代码路径（不触碰应用 `document.hidden` 分支）；Chrome 把 `contain: layout style paint` 的计算值序列化为简写 `content`，断言用 `mContainOk()` 同时接受 `content` 或三词齐全。
- `[41]` 实跑：390×844 视口、`scale0=0.7`、`z=3.589743589743589`；从 `PWR:L1` 起点向上平移 `panDy=-566`（`fh=708`），`preview1: tx=0, ty=-471.67`、`transform = translate3d(-141px, -179.27px, 0px) scale(0.7)`，`sched1: scheduler='raf', pendingRaf=true, pendingTimer=false`，`boardTransform=''`，`viewBox` 恒为 `0 0 2000 1728`，`MutationObserver` 记录 `viewBox` 变更 0 次；抬手后 `cx/cy` 提交为 `(480, 761.8095)` 与公式值一致，stage transform 保持为 `translate3d(-141px, -179.27px, 0px) scale(0.7)`；「回到起点」序列 `[隐藏, 手势中显示, 抬手后显示, 重新对准后隐藏]`；重新对准 `PWR:L1` 后 `clientToBoard` 得 `(480.000008, 87.999988)`（真值 `(480, 88)`），`hitTest` 最近候选为 `PWR:L1`（距离 0）；stage 计算样式在平移前 / 手势中 / 抬手后均 `will-change: transform`、`contain: content`、`transform-origin: 0px 0px`。
- `[42]` 实跑：`z0=3.589743589743589` 捏合预览至 `z=6`（上限）、`s=1.6714`、`transform = translate3d(-266.38px, 272.41px, 0px) scale(1.17)`，`pinchSched: scheduler='raf', pendingRaf=true, pendingTimer=false`；双指松一指后预览保持、`z` 提交前不变；抬手后 `z=6`、`cx/cy = (394.3384, 69.7338)` 与按 `base.x0/y0/x1/y1` 钳制后的公式值一致、缩放标签 `600%`、`viewBox` 变更 0 次。
- `[43]` 实跑：`.wire-glow` 与 `#layer-components` 的 `filter` 均为 `none`，`.top-shell` 的 `backdrop-filter` 为 `none`；`#canvas-stage` 在静止 / `.is-gesturing` 中 / 移除后 `will-change` 恒为 `transform`、`contain` 计算值为 `content`、`transform-origin: 0px 0px`；`#board` `will-change` 恒为 `auto`；`pending-ring` 的 `animation-play-state` 为 `running → paused → running`；`viewBox` 变更 0 次。
- v2.4 历史基线：`selftest` 240/240、`uitest` 60 项 49 通过 / 11 历史失败，详见 §2.8。

### 2.8 v2.4 历史修复摘要（上一轮，仍然有效）

- **A-1 跨科作废**：任一科存在活跃或已交卷考场会话时，切学习先弹确认框；确认后遍历全部 `TASKS` 结束并移除每一科的 `examSessions`、清空全部 `examWiresByTask` 与考场撤销 / 重做栈，学习桶与学习历史保留。
- **A-2 禁导出 + `storage` 同步**：考场模式禁用导出（按钮置灰 + `exportWires` 入口拦截 + `__elecSim.exportData()` 走同一入口）；监听 `storage` 事件同步其他标签页写入，稳定键比较避免事件回环。
- **A-3 `getState().check` 脱敏 + `deadlineAt` 钳制**：未交卷时 `check.errors / duplicateWires` 为空且 `detailsLocked = true`；`tickExam / restoreExamSession` 把 `deadlineAt` 钳制在不超过 `startedAt + durationSec*1000`，刷新载入被改到远未来的截止时间时钳回并写回。
- **A-4 防作弊边界**：文档明示纯前端防作弊只防普通 UI 操作与脚本调用绕过，不防清空 / 手改 `localStorage`、改系统时间、换浏览器 / 设备。
- **B-5 / B-6 手机手势预览与 GPU 降载（v2.5 已升级为外层 stage）**：v2.4 在 `#board` 上做临时 transform 与 `will-change`、rAF + 16ms 双通道、抬手清 transform 并重绘 `viewBox`；关闭 `.wire-glow` / 器件 `filter` 与浮层 `backdrop-filter`、`.is-gesturing` 暂停脉冲 / 故障环动画的降载规则继续有效。
- **B-7 测试与文档**：`selftest` 240 项、`uitest` 60 项；[41][42] 首次改为 GPU 预览口径、新增 [43] GPU 降载计算样式。

## 3. v2.3 历史修复（上一轮，仍然有效；堵死考场 5 条作弊绕过路径）

背景：v2.2 的考场防试错闭环仍留有 5 条绕过路径——切学习/重考可保留接线、考场可导入外部接线、切科即重置会话、刷新即重置会话与次数、`uitest` 旧断言仍按「交卷前可看明细」写。本轮按 P0×4 + P1×1 全部闭合。

### 3.1 P0-1：切模式与重考不再泄露接线

- **学习 / 考场独立接线桶**：新增 `state.examWiresByTask`（考场）与既有 `state.wiresByTask`（学习）并存；`currentBucket()` 按模式取桶，`currentWires()` 读当前桶。撤销/重做栈改按 `模式:科目`（`histKey()` / `undoStack()` / `redoStack()`）分开存储，两模式 × 五科各自独立。
- **学习 → 考场**：考场直接使用独立桶，首次进入时 `resetExamBucket(taskId)` 清空本科考场桶与考场栈后再 `startExam`，因此考场从 0 根开始——既不继承学习接线，也不清空学习接线；一键自动接好与导入只写学习桶。
- **考场 → 学习（先确认后作废）**：`setMode('learning')` 在考场模式（进行中或已交卷）一律改为 `openVoidExamConfirm()`：危险确认框「作废本场考试并切回学习模式？」，正文说明该科会话、倒计时、已用检查次数、交卷结果/锁定态与本科考场接线、撤销/重做历史全部清除；取消则原样保持。确认走 `voidExamAndGoLearning()`：`endExam` 结束会话、`examSessions.delete(taskId)`、`resetExamBucket(taskId)` 清空本科考场接线与两栈，再 `applyMode('learning')`。其他科的休眠会话不受影响。`applyMode()` 统一负责清旧提示、释放按下按钮、重绑当前科会话、切换计时、重算/仿真、过期自动交卷、`saveState()` 与按 `timing` 给出对应 toast。
- **重新开始 / 重考清空接线**：`retakeExam()` 改为先 `resetExamBucket(taskId)` 清空本科考场桶与两栈、清 `checkResult / checkExpanded`、`resetDevices()`，再 `startExam()` 新场并 `recomputeRoutes / runSimulation / updateTimerDisplay / saveState`，toast「已重新开始：当前科目接线与撤销历史已清空…从零重考」。`btnRetake.title`、任务面板考场规则与 `modeHint.title` 同步为新口径。

### 3.2 P0-2：考场禁用导入

- `renderModeUI()` 设 `btnImport.disabled = exam`，`title` 为「考场模式已禁用导入接线」。
- `handleImportFile()` 开头新增 `if (isExam()) { toast('考场模式已禁用导入接线', 'warn', 2800); return; }`（读取文件前同步拦截，防文件选择 / 拖放 / 脚本绕过）；`applyImport()` 开头改为 `if (isExam() || examLockedNow()) return;`，合法导入仅写学习桶并清 `learning:taskId` 两栈（不触碰考场历史）。

### 3.3 P0-3：分科考场会话（`examSessions[taskId]`）

- `examSessions` 为 `Map(taskId → session)`，每科记录 `deadlineAt`（绝对截止时间戳）、`checksUsed`、`submitted`、`submitReason`、`startedAt`、`submittedAt`、`remainingSec` 等；`let examSession` 始终指向当前科会话，`bindExamSession()` 在切科 / 切模式 / 恢复后重新绑定；`getExamSession(taskId)` 惰性创建。
- `activateExamSession()`：本科已有活跃 / 已交卷会话 → 按 `deadlineAt` 恢复（返回 `restored` / `expired`）；无会话 → 清空本科考场桶并新开一场（`started`）。`switchTask()` 取消「已交卷不能切科」拦截：离开前先 `tickExam` 同步本科 `remainingSec`，切入后按 `timing` 恢复目标科剩余倒计时、已用检查次数、考场接线与交卷锁定态；已交卷科切走后不阻塞其他科作答，切回仍保持锁定。恢复已交卷会话时 `syncCheckForLockedSession()` 按当前考场接线重算 `checkWiring` 并设 `checkExpanded = true`。
- `examLockedNow()` 改为 `isExam() && examSessionLocked(examSession)`（学习模式不受其他科休眠会话影响）；`examSnapshot()` 提供当前科只读快照（学习模式报告未激活 / 0）；`getState().exam`、`examState()` 改用快照，`check.final / reason` 仅在考场模式取值。

### 3.4 P0-4：考场会话持久化到 localStorage

- `exam-session.js` 新增 `serializeExamSession(session, now)`（未激活返回 null；未交卷按 `deadlineAt - now` 现算 `remainingSec`；已交卷保留冻结的 `remainingSec / submitReason / submittedAt`，timeout 强制 0 秒；`checksUsed` clamp 0..1）与 `restoreExamSession(saved, { taskId, minutes, now })`（非法返回 null；未交卷 `remainingSec = clamp(ceil((deadlineAt - now) / 1000), 0, durationSec)`，过期时由调用方按 `tickExam(now).expired` 立即 `submitExam('timeout')`；已交卷保留 `remainingSec / submitReason / submittedAt`）。
- `saveState()` payload 新增 `examWiresByTask` 与 `examSessions: serializeExamSessions()`；`hydrateState()` 恢复两桶（共用 `usedIds`，`maxSuffix` 同时扫描两桶）与各科会话（`restoreExamSession(saved, { taskId, minutes: examMinutesOf(t), now })`，无效则空会话），末尾 `bindExamSession()`。
- `init()`：`beginTimingForMode()` 恢复或新开本科会话 → `startTimer()` → 重算 / 仿真 → 若 `bootTiming === 'expired'` 立即 `submitExam('timeout')` → `saveState()`。
- 写入时机：`applyMode`、`switchTask`、`submitExam`（含手动交卷前先 `tickExam` 同步剩余秒数）、`runCheck`（消耗检查次数后）、`examAdvanceClock` 均持久化。只有「重新开始」覆盖本科持久化会话并清空本科考场接线，或确认「作废并切回学习」删除该科持久化会话与考场接线。

### 3.5 P1：更新过时测试并新增防作弊断言

- `uitest.html`：
  - 旧考场断言（旧「考场模式检查后存在查看明细按钮、点击才展开、可收起」）同步为新口径：交卷前无 `.error-list / .error-item / [data-check-toggle]`，面板含「明细已锁定」与「剩余 0/1 次」；第 2 次检查被拒（机会已用完）且仍无明细、无按钮。旧「考场模式：进入后…禁用」补断言导入按钮置灰并提示「禁用导入」；旧流程中「考场切回学习」补确认框两段断言（先弹确认、确认后会话作废并清空考场桶与撤销栈）。
  - [42] 手机端双指捏合：旧断言依赖「切考场后继承学习接线 1 根」，改为学习→考场独立接线桶口径（考场 0 根、学习桶仍 1 根）。
  - [46]–[51] 考场 UI 闭环：沿用新口径；[50]「重新开始」改为断言清空本科考场接线 1→0、撤销/重做栈 0、按钮 `btn-undo / btn-clear` 禁用、检查 `0/1`、倒计时回满、旧评分清空、合闸恢复可操作、学习桶仍 1 根；[51] 重考后重新接 1 根线再 `examAdvanceClock(2000)` 验证超时自动交卷。
  - 新增 [52]–[59] 考场防作弊闭环：学习→考场独立桶；导入按钮置灰 + `#import-file` change 与 `applyImport` 双重拦截；切 K31-05 开独立新场（2100 秒 / 0 次 / 0 根）再切回 K31-04 恢复 `checksUsed=1`、`deadlineAt` 不变、剩余秒数缩短、接线 1 根、未交卷，并已写入 localStorage `examSessions / examWiresByTask`；交卷锁定不串科；切学习先弹确认（取消保持 / 确认作废清会话与持久化、考场接线清空、学习接线与 1 步撤销历史保留、导入按钮恢复可用）；作废后重进考场开新场。
- `selftest.html`：import 增加 `serializeExamSession / restoreExamSession`；新增 §8.12 持久化纯逻辑 10 项与 §8.13 异步 iframe（真实加载 `index.html`）防作弊 DOM 实测 24 项；发布逻辑改为同步 + 异步用例全部完成后统一写 `#out` 与 `window.__TEST_RESULT__`，异步段结束恢复运行前的 localStorage 状态。
- `SPEC.md` 升级 v2.3（§1 持久化 / 不持久化、§4 双模式考场规则、§8 接口、§9 数据模型、§10 文件表、§11 自检口径）；`REPORT.md` 更新为本文件。

## 4. v2.3 历史自检与实测结果（上一轮基线；v2.5 实测见 §2.7，v2.4 历史摘要见 §2.8）

> 环境说明：本机无 Node / npm / bun，全部浏览器验证使用 Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless：`--headless=new --virtual-time-budget=N --dump-dom` 加载 `selftest.html` / `uitest.html` / 临时探针页（经本机 `python -m http.server 8791` 静态服务），读取结果 JSON。因此本轮未执行 `node --check` 与 `.mjs` 离线回归脚本；所有改动 JS 均由 Chrome 实际加载执行。

### 4.1 `selftest.html`：221/221 通过（v2.3 基线）

- 实测输出：`total=221 passed=221 failed=0`。
- 组成：v2.2 基线 187 项 + 本轮新增 34 项：
  - **§8.12 考场会话持久化纯逻辑（10 项）**：未激活序列化为 null；未交卷按 `deadlineAt - now` 现算 `remainingSec`（61 秒后 = 1739）并保留 `deadlineAt / checksUsed`；已交卷保留冻结的 `remainingSec / submitReason / submittedAt`；恢复未交卷按 `deadlineAt - now` 重算 `remainingSec`、`checksUsed` 越界 clamp 1、未过期；`checksUsed` 负值 clamp 0 且 `remainingSec` 不超过规定时长；过期未交卷 `remainingSec = 0` 且 `tickExam(now).expired === true`；恢复已交卷保持 `submitted / locked / remainingSec=77 / manual / submittedAt`、`tickExam` 不再改动；已交卷 timeout 强制 `remainingSec = 0`；非法输入（null / undefined / {} / deadlineAt 0 / 'abc' / -5）返回 null；K31-04 与 K31-05 恢复后的分科会话互不影响。
  - **§8.13 异步 iframe 防作弊 DOM 实测（24 项）**：学习模式先接 1 根 → 切考场后考场 0 根、无历史、学习桶仍 1 根；导入按钮置灰 + 标题；考场接线进入考场桶；检查后 `checksUsed=1`、明细锁定（无错误明细、无按钮、面板含「明细已锁定」）；`#import-file` change 被 `handleImportFile` 拦截并 toast「考场模式已禁用导入接线」、原接线不变；`importData`（`applyImport`）同样被拦截；`examAdvanceClock(100)` 后切 K31-05 新场（2100 秒 / 0 次 / 0 根、独立 `deadlineAt`）；切回 K31-04 原样恢复 `checksUsed=1`、`deadlineAt` 不变、`remainingSec < 1800`、接线 1 根、未交卷；K31-04 交卷（`manual / locked / final / data-exam-state=submitted / btn-submit 禁用`）；K31-05 仍可作答与合闸（锁定不串科）；切回已交卷 K31-04 恢复锁定（check 重算并解锁、合闸被拦截、计时器 `is-submitted`）；持久化写入检查（`examSessions` 两科 `deadlineAt / checksUsed / submitted / submitReason` 与 `examWiresByTask`、`wiresByTask`）；刷新重载（移除旧 iframe 新建）后仍为考场 / K31-05、未交卷、剩余秒数按 `deadlineAt - now` 恢复（与刷新前差 ≤ 3 秒）、`deadlineAt` 不变；刷新后切 K31-04 恢复已交卷锁定；构造已过 `deadlineAt` 且未交卷的持久化状态刷新后立即自动超时交卷（`submitted / timeout / locked / remainingSec=0 / checksUsed=1`、计时器 `00:00` 且 `is-submitted`、`check.final / reason=timeout`、明细展开含「超时自动交卷」、toast「考试时间到，已自动交卷」、立即持久化、合闸被拦截）；`retakeExam()` 清空 2 根考场接线与撤销/重做栈、清旧评分、重置会话（0 次、倒计时回满、可合闸）、持久化同步重置、学习桶仍 1 根；切学习先弹确认框（提示作废与清空）、取消后原样保持；确认后回学习模式、会话结束并从持久化清除、考场桶与撤销栈清空、学习接线保留、导入按钮恢复可用；已交卷后切学习同样先确认、确认后解除锁定；作废后重进考场开启全新一场。

### 4.2 `uitest.html`：59 项，48 通过 / 11 失败（0 新失败，v2.3 基线）

- 实测输出：`total=59 passed=48 failed=11`。
- **失败 11 项全部为旧三科桌面遗留用例（历史问题，本轮未重写其主体）**：[01] 初始加载、[02] 科目页签、[03] 拟物元件、[06] 螺丝竖线、[23] 自动接好替换、[24] 自动合闸、[27] 线色、[28] 路由、[29] 参考路由、[30] 点动、[31] 测试流程异常（`TypeError: Cannot read properties of null (reading 'dataset')` @ uitest.html:260，旧脚本按科目一 34 根参考线 / 旧 DOM 断言，与当前五科口径不符，导致其后的旧版考场段被跳过；该段断言本轮已按新口径一并更新，以便日后重写旧三科时直接可用）。
- **通过 48 项** = 旧三科中仍通过 20 项 + 手机端专项 [32]–[42] 11 项 + 断点切换 [43]–[45] 3 项 + 考场 UI 闭环 [46]–[51] 6 项 + 新增防作弊 [52]–[59] 8 项：
  - **[32]–[42] 手机端专项（11 项全过）**：[42] 双指捏合手势与按钮/候选 chips 断言保持通过；其末尾导线数断言按新规格改为「切考场后考场 0 根、学习桶仍 1 根」（独立接线桶）。
  - **[43]–[45] 手机断点切换回归（3 项全过）**：与 v2.2 相同。
  - **[46]–[51] 考场 UI 闭环（6 项全过）**：切入考场会话激活；第 1 次检查计分不展开、无明细/无按钮、提示机会已用完；交卷锁定并解锁明细；**[50] 重新开始清空本科考场接线 1→0 与撤销/重做栈、`btn-undo / btn-clear` 禁用、检查 0/1、倒计时回满、旧评分清空、合闸恢复可操作、学习桶 1 根保留**；重接 1 根后 `examAdvanceClock(2000)` 归零自动交卷 `timeout`、计时器 00:00、`is-submitted`、明细含「超时自动交卷」。
  - **[52]–[59] 考场防作弊闭环（8 项全过）**：学习→考场独立桶（考场 0 根、无历史、学习 1 根保留）；导入按钮置灰 + 检查后 `checksUsed=1` 且明细锁定；文件选择导入与 `applyImport` 均被拦截；切 K31-05 开独立新场（2100 秒 / 0 次 / 0 根、K31-04 会话不被覆盖）；切回 K31-04 恢复 `checksUsed=1`、`deadlineAt` 不变、剩余秒数缩短、接线 1 根、未交卷且已持久化；交卷锁定不串科（K31-05 可合闸，切回 K31-04 恢复锁定并隐藏交卷 / 显示重新开始）；切学习确认框（取消保持 / 确认后作废清会话与持久化、考场接线清空、学习接线与 1 步撤销历史保留、导入恢复可用）；作废后重进考场开新场且考场撤销栈为 0。

### 4.3 临时集成探针：30/30 通过（已删除，不提交）

- 探针 `_probe_ac.html` 放在 `electrician-sim/` 下临时运行，真实加载 `index.html`（可见 iframe，`__elecSim` + DOM 交互），覆盖 A1–A6（学习/考场独立桶、导入按钮与双重入口拦截）、B1–B8（分科会话、切科再切回恢复 `checksUsed / deadlineAt`、已交卷锁定不串科）、C1–C6（localStorage 写入、刷新恢复、过期自动超时交卷并锁定）、D1–D3（重新开始清线清栈且不影响学习桶）、E1–E7（切学习确认框取消/作废、已交卷切学习确认、作废后重进）。运行后已删除，不随仓库提交。
- 实测输出：`total=30 passed=30 failed=0`。

### 4.4 离线回归与历史基线（未在 v2.4 / v2.5 重跑，作为基线留存）

- `.mjs` 离线回归（`func-check` 65/65、`data-check` 5 科 clean / 100 分、`smoke1/2/3`）与 `node --check` 为 v2.1/v2.2 基线数据，本轮环境无 Node 未重跑；`exam-session.js` 在 v2.3 当时除新增的两个持久化纯函数外逻辑未改，由 `selftest.html` 全量 221 项覆盖（v2.4 的 `deadlineAt` 钳制改动见 §2.8，由 246 项全量覆盖）。
- v2.2 的过压烧毁态（§8.10 3 项）、手机端同步修复、断点切换回归等结论仍然有效，相关用例继续通过。

## 5. 既有功能摘要（v2.3 及更早，保持不变）

- **考场防试错闭环（v2.2）**：五科 `examMinutes`（20/30/30/30/35）倒计时与归零自动交卷；每场仅 1 次检查机会；交卷前只给分数与扣分统计、明细不进 DOM 且无「查看明细」按钮；交卷即评分并解锁明细；交卷后画布与器件只读（`blockIfExamLocked()` 拦截接线/删线/撤销/清空/一键接好/导入/合闸/开关/按钮/FR/改色）；`#btn-submit / #btn-retake`、手机槽位与 `#app[data-exam-state]`；计时器四态与 `role="timer"`。
- **220V 负载过压烧毁（v2.2）**：`sim-engine.js` 对误加 380V 的单相负载置 `burned / overvoltage`、`lit / live = false` 并优先给出「过压烧毁：…」消息；`app.js / style.css` 渲染 `data-burned` 与考场中性横幅 `.fault-banner.is-warn`。
- **手机端同步（v2.2）**：`syncMobileLayout()` 搬迁后立即 `renderMobileCtx / renderMobileBadges`；跨断点统一 `syncBoardView(true)`（进手机回工作倍率，离手机复位 100%）。
- **v2.1 及更早**：画布缩放平移、侧栏折叠、考场防泄题（`.train-only-hint` 隐藏、中性区名、非跳闸故障中性横幅与检查前不落红圈）、N-PE 检测、K31-05 双吸合竞态、电压等级与 PE 回线诊断、线色加权、重复并联、严格上下文、Toast 队列优先级与去重、参考原理图页签与灯箱。

## 6. 文件清单（v2.5 本轮改动）

| 文件 | 改动 |
| --- | --- |
| `index.html` | `.canvas-inner` 增加 `id="canvas-stage"`，作为手机端承接常驻 GPU transform 的外层舞台 |
| `style.css` | 移动媒体查询：`.canvas-scroll { position: relative; … }`；`.canvas-inner`（stage）改为 absolute 0,0、`display:block; transform-origin:0 0; will-change:transform; contain:layout style paint`（常驻）；移除 `.is-gesturing #board { will-change: transform }`，保留 `.is-gesturing` 下暂停 `.wire-glow / .pending-ring / .fault-ring` 动画；其余 GPU 降载规则不变 |
| `app.js` | **A**：`stageEl / mobileStageScale / mobileStageTransform`；`renderBoardView()` 手机端固定 viewBox + 只写 stage（相等不写）/ 桌面端恢复 viewBox 并清 stage；`gesturePreview.labelZ / mode`；`gesturePreviewStageTransform`；`applyGesturePreviewFrame` 只写 stage、>1% 才更新缩放标签、帧尾 `refreshMobileCtxBack()`；`scheduleGesturePreviewFrame` 前台仅 rAF、仅 `document.hidden` 用 16ms 定时器；`commitGesturePreview` 不清 transform，由 `renderBoardView()` 重写等价 stage；`terminalScreenInfo` 支持预览态推算、`refreshMobileCtxBack` 仅在显隐变化时写 DOM。**B**：`getState()` 未交卷 `fault` 仅 `{label, trip}`、`sim.warnings` 为 `[]`；`refRoutes()` 未交卷返回 `[]`；`__elecSim.gesturePreview / boardView` 新字段 |
| `selftest.html` | §8.13 新增 6 项 v2.5 脱敏用例（240 → 246 项）：学习 / 考场未交卷 / 交卷后 `refRoutes()`、`pe-return` warning 脱敏与恢复、相间短路 `fault` 中性摘要（`短路跳闸`）与恢复、零地混接 `fault` 中性摘要（`接线故障`）与恢复 |
| `uitest.html` | [41][42] 改为 v2.5 新口径（stage rAF 调度、`transform === stageTransform`、`boardTransform === ''`、固定 viewBox、`MutationObserver` 0 变更、抬手保留 transform、`clientToBoard / hitTest` 0 偏移、「回到起点」序列、缩放标签一致）；[43] 断言 stage 常驻 `will-change / contain / transform-origin` 且 `#board will-change: auto`；新增 `mCss / mFindBlank / mContainOk` 辅助与 iframe 内 rAF 定时驱动；不增删 / 不重编号用例（保持 60 项） |
| `SPEC.md` | 升级 v2.5：§3 外层舞台架构 / rAF 单通道 / 1% 标签节流 / 预览态「回到起点」、§4 未交卷 `fault / warnings / refRoutes()` 脱敏、§8 接口、§10 文件表、§11 246 项 / 60 项自检口径 |
| `REPORT.md` | 更新为 v2.5 验收报告 |

本轮不涉及：`sim-engine.js`、`tasks.js`、`router.js`、`layouts.js`、`extra-layouts.js`、`components.js`、`exam-session.js`、`ref-*.js`、`.gitignore`。

## 7. 提交记录

| 提交 | 内容 |
| --- | --- |
| `8eba6a7` | 新增 5 科电子版参考原理图与「参考图纸」页签（含缩放灯箱） |
| `b8fde0a` | 修复 K31-02 原理图断线与 QF3 触点被母线穿过、K31-05 标注避让 FU2:4 回线；`.gitignore` 增加 `artifacts/*.html` |
| `c57558d` | 按审查做最小闭环修复：N-PE 检测、双按竞态、电压等级与 PE 回线诊断、严格上下文、线色加权、重复并联、考场明细锁定、计时器显示、故障反馈与文档同步 |
| `cae2338` | fix(ui)：防泄题 Toast 与故障横幅、导线对比度、平板截断四项体验修复 |
| `8ed4e09` | feat(ui)：画布缩放平移、侧栏收起、防泄题补漏与可读性增强 |
| `b75049d` | v2.1 收尾：修复 `toast()` 优先级淘汰漏洞、核对四项清单、同步 `SPEC.md` / `REPORT.md` 至 v2.1 |
| `8d1ef49` | v2.2：P0 考场防试错闭环（按科目倒计时/自动交卷/检查 1 次/交卷前锁定明细/交卷后锁定与重新开始）、P1 220V 负载过压烧毁态、P1 手机端情境条计数同步与离手机缩放复位；自检 187/187、uitest 新增 9 项全过；同步 `SPEC.md` / `REPORT.md` 至 v2.2 |
| `53f9040` | v2.3：堵死考场 5 条作弊绕过路径——学习/考场独立接线桶、切学习确认作废并清线、重考清空接线与撤销栈、考场禁用导入（按钮 + 双入口）、分科考场会话与切科恢复、考场会话与接线持久化（刷新恢复 / 过期自动交卷）、切科不再被已交卷拦截；`selftest` 221/221、`uitest` 59 项 48 过 11 历史败（0 新失败）；同步 `SPEC.md` / `REPORT.md` 至 v2.3 |
| 本次提交 | v2.5：Part A 手机端画布变换升级为外层 `#canvas-stage` 常驻 GPU transform——`#board` 固定完整 viewBox 与像素尺寸不再在手机端改 viewBox，平移 / 缩放 / 抬手只写 stage transform、抬手保留 transform 提交、桌面保持 viewBox 并清 stage；前台仅 rAF 单通道（仅 `document.hidden` 时 16ms 定时器兜底）、每帧只写 transform、纯平移不更新缩放标签（>1% 才更新）、预览态按最新 `(tx, ty, s)` 刷新「回到起点」显隐；Part B 控制台泄题面脱敏——考场未交卷 `getState().fault` 仅中性摘要 `{label, trip}`、`sim.warnings` 为 `[]`、`refRoutes()` 返回 `[]`，交卷后 / 学习模式恢复；`selftest` 246/246、`uitest` 60 项 49 过 11 历史败（0 新失败）；同步 `SPEC.md` / `REPORT.md` 至 v2.5 |

## 8. 遗留项与已知限制

- **`uitest.html` [01]–[31]**：旧三科（1760×1000 画布、旧文案与科目顺序）桌面遗留用例仍失败 11 项（[01][02][03][06][23][24][27][28][29][30][31]），本轮未重写其主体，不得作为当前验收依据；手机专项 [32]–[42]、[43] 舞台常驻样式与 GPU 降载、断点切换 [44]–[46]、考场 UI [47]–[52] 与考场防作弊 [53]–[60] 全部通过，可作回归依据。其中旧版考场段（原约 445–490 行）断言已按新口径更新，但其前旧用例仍会中途抛错跳过该段。
- **防作弊边界（A-4，重要）**：v2.4 的跨科作废、禁导出、未交卷 `getState().check` 脱敏、`deadlineAt` 钳制、`storage` 跨标签页同步，以及 v2.5 的未交卷 `getState().fault / sim.warnings` 脱敏与 `refRoutes()` 返回空，目标都是「防止普通 UI 操作与脚本调用绕过」；本应用纯前端、没有任何后端校验，**不防**清空或手改 `localStorage`（清空全部站点数据后重进即全新一场）、修改本机系统时间或更换浏览器 / 设备等本机级绕过，离线成绩不具备可信背书。上述脱敏只约束默认接口返回，不等于对评分 / 参考数据加密，也不阻止直接阅读页面脚本与 DOM。
- **时钟基准**：考场截止时间以 `Date.now()` 绝对时间为准。`deadlineAt` 钳制只把截止时间限制在 `[startedAt, startedAt + durationSec*1000]` 内并保证单次剩余秒数不超过规定时长，未引入单调时钟 / 服务端时间，因此修改本机系统时间仍可能让倒计时变慢或延后超时触发。
- **过压烧毁的界面复现**：与 v2.2 相同，内置 5 科布局无法在界面里自然制造 220V 负载承受 380V 的场景；引擎状态与文案由 `selftest.html` §8.10 覆盖，`data-burned` 渲染路径与过压中性横幅未做端到端 DOM 实测。
- **浏览器自动化环境**：无 Node，`node --check` 与 `.mjs` 离线回归脚本本轮未重跑（见 §4.4）；iframe 尺寸切换类用例通过直接派发 `resize` 事件驱动；手势预览用例在 headless 虚拟时间下由测试把 iframe 内的 `requestAnimationFrame` 改为 16ms 定时驱动（应用代码前台只用 rAF，仅 `document.hidden` 时用定时器兜底，该隐藏分支未做自动化覆盖）；`contain: layout style paint` 在 Chrome 计算样式中序列化为 `content`。
- **手机端手势 / 性能**：仅验证到 390×844 模拟视口内的 PointerEvent 状态机、stage transform 与计算样式，**未在真机 / 低端手机上实测帧率或掉帧，是否达到真 60 / 120 FPS 未经实测**；外层 `#canvas-stage` 常驻 GPU transform（手势全程不重绘 `viewBox`）+ 前台 rAF 单通道 + 关闭滤镜 / 毛玻璃 + 手势暂停动画属于按原理降载，实际提升幅度需真机确认。软键盘、安全区与系统手势冲突同样未在真机验证。
- **`jpg/` 与 `artifacts/`**：`artifacts/` 已被忽略不入库；`jpg/` 为早期素材，未纳入本轮改动，提交时不要误加。
- **K31-05 竞态复现**：真正双吸合竞态需“QF1 断开时同时按住 SB1+SB2、再合 QF1”；顺序按压属于正常互锁，不报竞态。
- **其他设计行为**：考场非跳闸故障红圈检查前不显示；≤1100px 单列布局下普通滚轮用于页面滚动，画布缩放需 Ctrl + 滚轮 / 捏合或工具栏按钮；页面加载、切科目、切模式时器件复位到安全断电状态。