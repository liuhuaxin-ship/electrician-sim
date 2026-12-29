# 高压电工实操台 · 验收报告（REPORT）

> 交付物：`electrician-sim/` 纯前端、零构建、离线可运行的多科目电工实操接线训练台（5 科：K31-01 ～ K31-05）。
> 当前版本：v2.4（考场防作弊补漏 + 手机端低帧率专项）｜ 报告日期：2026-12-29
> 自检结果（Chrome headless 实测）：**`selftest.html` 240/240 通过**；`uitest.html` 60 项中 **49 通过 / 11 失败**（失败均为旧三科桌面遗留 [01]–[31]，v2.4 改动与新增用例 [32]–[60] 全部通过，0 新失败）；v2.3 临时集成探针 30/30（探针已删除，不随仓库提交）。
> 说明：本报告取代此前 v2.3 及更早记录；当前规格以 [SPEC.md](SPEC.md) v2.4 为准。v2.3 历史修复见 §3，v2.3 历史自检见 §4，提交历史见 §7。

## 1. 科目概览

| 编号 | 名称 | 画布 | 元件 | 端子 | 参考导线 | 考场限时 `examMinutes` | 难度 / 参考用时 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K31-01 | 低压配电箱安装接线 | 2000×1480 | 9 | 24 | 13 | 20 分钟 | 基础 / 约 12–20 分钟 |
| K31-02 | 单相电能表带照明电路的接线 | 2000×1480 | 12 | 38 | 21 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-03 | 三相异步电动机单向连续运转（带点动）控制电路的接线 | 2000×1480 | 10 | 56 | 28 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-04 | 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线 | 2000×1728 | 15 | 69 | 34 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-05 | 三相异步电动机正反转运行电路的接线 | 2000×1536 | 11 | 64 | 38 | 35 分钟 | 进阶 / 约 25–35 分钟 |

5 科均包含：任务说明（摘要 / 步骤 / 要点口诀 / 线色规则 / 操作说明）、固定布局与端子、标准参考导线（全部经 8px 栅格正交路由器生成，0 fallback）、「参考图纸」页签内嵌 SVG 原理图与缩放灯箱。

## 2. v2.4 本轮修复（Part A 考场防作弊补漏 4 处 + Part B 手机端低帧率 / 卡顿专项 3 项）

背景：v2.3 之后仍剩 4 处防作弊缝与手机端绘制卡顿——① 切学习只作废当前科，其他科休眠会话可保留；② 考场未禁导出且无跨标签页同步；③ `getState().check` 未交卷仍返回完整 `errors / duplicateWires`，`deadlineAt` 可被改到远未来；④ 手机拖动 / 捏合每帧改 `viewBox` 触发整棵 SVG 重排重绘，`renderBoardView` 同步读 `getScreenCTM()`，手机端还有 SVG filter、backdrop-filter 与发光动画叠加。本轮按 A-1～A-4、B-5～B-7 全部闭合。

### 2.1 A-1：切学习跨科作废全部会话

- 只要任一科目存在活跃或已交卷考场会话（扫描全部 `TASKS` 的 `examSessions`，不再只看当前科），`setMode('learning')` 就先弹确认框。`openVoidExamConfirm()` 统计涉及科目数、已交卷数、各科考场接线数与总根数；标题「作废所有科目的考场会话并切回学习模式？」，正文含「作废所有科目的未结束考场会话并清空考场接线」「共 N 个科目」「清空考场接线 M 根」，存在已交卷会话时标注「已交卷」（兼容旧断言 /已交卷|交卷结果/）；确认按钮「全部作废并切回学习」。
- `voidExamAndGoLearning()` 遍历全部 `TASKS`：`endExam`、`examSessions.delete(taskId)`、`examWiresByTask[taskId] = []`、清 `exam:<taskId>` 撤销/重做两栈，再清选中与起点并 `applyMode('learning')`。学习桶与学习撤销历史不变；作废后重进任一科均为全新一场。

### 2.2 A-2：考场禁用导出 + `storage` 跨标签页同步

- `renderModeUI()` 设 `btnExport.disabled = exam`（`btnExport` 与手机「更多」菜单 `mSlots.moreExport` 为同一节点），`title` 为「考场模式已禁用导出接线」；`exportWires()` 入口开头 `if (isExam()) { toast('考场模式已禁用导出接线', 'warn', 2800); return false; }`，脚本或快捷键绕过按钮也会被拦截；回学习模式后按钮恢复并还原 `title`。新增 `__elecSim.exportData()` 直接走该入口。
- 新增 `stableStateKey(payload)`（忽略随秒变化的 `remainingSec`）、`persistStateIfChanged()`、`syncFromExternalState(raw)`、`onWindowStorage(e)`；`bindEvents()` 绑定 `window.addEventListener('storage', onWindowStorage)`；`hydrateState(rawArg)` 改为接受可选原始字符串并返回 boolean；`saveState()` 在 `suppressSave` 为真时跳过。
- 同源其他标签页写入学习状态或变更考场会话时，本页重新载入该状态：作废本页原有考场态，同步模式 / 科目 / 线色 / 参考接线 / 两桶接线，并 toast「检测到其他标签页写入」；对方写入已交卷会话时本页立即同步锁定（`btn-submit` 禁用、合闸等操作被拦截、明细解锁）。仅当实质字段变化（如 deadlineAt 被钳制、超时自动交卷）才写回，避免多标签页互相回写形成事件回环；载入到无效 / 空数据时 `resetStateToDefaults()` 且不反向写回。

### 2.3 A-3：`getState().check` 未交卷脱敏 + `deadlineAt` 钳制

- `getState()` 计算 `detailsLocked = isExam() && !examSession.submitted`，`check` 增加 `detailsLocked`；锁定时 `errors: []`、`duplicateWires: []`，保留 `score / stats / passed / summary` 等汇总；交卷后 `detailsLocked = false` 并返回真实明细。
- `tickExam()`：当 `startedAt > 0 && durationSec > 0` 时，把非数或超过 `startedAt + durationSec * 1000` 的 `deadlineAt` 钳回上限；`rem = Math.min(durationSec, Math.max(0, Math.ceil((deadlineAt - now) / 1000)))`；发生钳制或剩余秒数变化时 `changed = true`（调用方据此刷新计时器 / 写回持久化）。
- `restoreExamSession()`：先确定 `startedAt`，再 `deadlineAt = Math.min(deadlineAt, startedAt + durationSec * 1000)`，已交卷与未交卷分支的 `remainingSec` 均按钳制后的截止时间计算；`startedAt` 缺失时由 `deadlineAt - durationSec * 1000` 反推起点（不额外放大剩余时间）。

### 2.4 A-4：明示防作弊边界

- `SPEC.md` §4 与 `REPORT.md` §8 明示：防作弊设计目标是「防止普通 UI 操作与脚本调用绕过」；本应用纯前端、无后端校验，**不防**清空或手改 `localStorage`、修改本机系统时间、更换浏览器 / 设备等本机级绕过，也不对离线成绩做可信背书。

### 2.5 B-5：手机手势期间只写 GPU transform，不改 `viewBox`

- 新增 `frameRectCache { w, h, left, top }` 与 `refreshFrameMetrics()`；`computeBoardBase()`、`setMobileWorkView()`、`syncBoardView()` 使用缓存尺寸；`boardScale()` 改为 `frameRectCache.w / (boardBase.w / boardView.z)`（无效时回退 `lastRenderedScale` 或 1），不再调用 `getScreenCTM()`；`terminalInViewport()` 改为缓存尺寸 / 位置 + `boardScale()` + `boardView` 纯计算；`renderBoardView()` 路径内不调用 `getScreenCTM()` / `getBoundingClientRect()`。
- 新增 `gesturePreview` 与 `beginGesturePreview / applyGesturePreviewFrame / flushGesturePreviewFrame / scheduleGesturePreviewFrame / cancelGesturePreviewFrame / previewPanByPx / previewZoomAt / commitGesturePreview`。单指平移 / 双指捏合期间只更新预览状态，用 rAF 合帧（并挂 16ms `setTimeout` 兜底，防后台标签页 / 隐藏 iframe 中 rAF 被节流）写 `#board.style.transform = 'translate3d(tx,ty,0) scale(s)'`，`#board` 的 `transform-origin: 50% 50%`，手势期间画布帧加 `.is-gesturing`（`will-change: transform`）；`viewBox` 与 `boardView.cx/cy/z` 保持不变。
- 预览缩放：`zCur = z0 * s`、`f = z1 / zCur`，以画布帧中心为基准 `tx = f * tx + (1 - f) * ax`、`s = z1 / z0`（`ax/ay` 为锚点相对帧中心坐标）。抬手或手势取消时 `commitGesturePreview()` 计算 `z1 = clamp(z0 * s)`、`sEff = z1 / z0`、`scale1 = scale0 * sEff`、`cx = cx0 - tx / scale1`、`cy = cy0 - ty / scale1`（手机端再按内容区钳制取景中心），清 `transform / willChange / .is-gesturing` 后 `renderBoardView()` 一次性提交 `viewBox`。
- 双指松一指继续沿用同一预览（`beginMobilePan` 仅在 `!gesturePreview.active` 时开始），不重置 `tx / ty / s`；桌面 wheel / pointermove、工具栏、`zoomAt / panBy` 仍走原 `zoomBoardAt / panBoardByPx`。
- `__elecSim.gesturePreview()` 暴露 `{ active, gesturing, tx, ty, s, z, transform, willChange }`；`boardView().base` 增加 `x0, y0, x1, y1` 内容区边界供测试钳制中心。

### 2.6 B-6：手机端关闭高开销滤镜 / 毛玻璃并暂停动画（`style.css`）

- `#board` 增加 `transform-origin: 50% 50%`。
- 移动媒体查询末尾新增：`.top-shell` 背景改为 `rgba(251,252,253,.97)`、横屏 `.m-rail` 改为 `.96`；`.fault-banner, .m-more-menu, .m-rail, .side-backdrop, .m-task-sheet, .modal-backdrop, .ref-lightbox` 一律 `backdrop-filter: none` 并使用高不透明度纯色（`.side-backdrop` `.42`、`.m-task-sheet` `.46`、`.modal-backdrop` `.55`）；`.wire .wire-glow { filter: none }`（保留半透明宽描边发光）与 `#layer-components, #layer-components * { filter: none }`。
- 手势期间：`.canvas-frame.is-gesturing #board { will-change: transform }`；`.canvas-frame.is-gesturing .wire .wire-glow, .pending-ring, .fault-ring { animation-play-state: paused }`，抬手移除 `.is-gesturing` 后恢复。

### 2.7 B-7：测试与文档同步

- `uitest.html`：[41][42] 改为新口径断言（手势期间读 `gesturePreview()` 验证预览状态与 `viewBox / boardView` 未变，抬手后验证 `transform === ''`、`viewBox` 更新、提交的 `cx/cy` 等于公式值（捏合按 `base.x0/y0/x1/y1` 钳制）、`z` 等于预览 z）；新增 [43] 手机端 GPU 降载计算样式断言（`.wire-glow` / 器件层 `filter: none`、顶栏 `backdrop-filter: none`、`.is-gesturing` 下 `pending-ring` 暂停且 `#board` `will-change: transform`、移除后恢复）；原 [43]–[59] 顺延为 [44]–[60]。
- `selftest.html`：§8.12 追加 4 项 `deadlineAt` 防篡改纯逻辑；§8.13 追加 15 项异步 iframe 用例（多科作废 / 禁导出 / 脱敏 / `storage` 同步 / 远未来 deadline 刷新钳制写回）；旧夹具 `rExp` 的 `startedAt` 由 `t0 - 2000000` 改为 `t0 - 1805000` 以符合新钳制规则。
- `SPEC.md` / `REPORT.md` 升级 v2.4。

### 2.8 v2.4 自检与实测结果

> 环境：本机无 Node / npm / bun；Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless 经本机 `python -m http.server 8791` 加载页面，`--headless=new --virtual-time-budget=N --dump-dom` 读取结果 JSON（临时 runner 脚本位于系统临时目录，不入库）。未执行 `node --check` 与 `.mjs` 离线脚本；所有改动 JS 均由 Chrome 实际加载执行。

- `selftest.html`：实测 `total=240 passed=240 failed=0`（v2.3 基线 221 项 + v2.4 新增 19 项：4 项防篡改纯逻辑 + 15 项异步 iframe 用例）。
- `uitest.html`：实测 `total=60 passed=49 failed=11`。失败 11 项仍全部为旧三科桌面遗留（[01][02][03][06][23][24][27][28][29][30][31]，与 v2.3 基线一致，0 新失败）。通过 49 项 = 旧三科中仍通过 20 项 + 手机端专项 [32]–[42] 11 项 + 新增 [43] GPU 降载 1 项 + 断点切换 [44]–[46] 3 项 + 考场 UI 闭环 [47]–[52] 6 项 + 考场防作弊 [53]–[60] 8 项，全部通过。
- `[41]` 实跑：预览 `tx=-45, ty=-35`，`transform=translate3d(-45px, -35px, 0) scale(1)`（小数点可能随版本略有差异），提交 `cx=544.2857, cy=162` 与 `cx0 - tx/scale0`（`scale0=0.7`）一致，`z` 不变；手势期间 `viewBox` 与 `cx/cy` 未变，抬手后 `transform === ''`、`gesturing === false`。
- `[42]` 实跑：捏合预览放大至 `z=6`（上限），提交 `cx=458.624` 等于公式值，`cy` 公式值 `-2.5458` 被手机端 `clampBoardCenter` 钳到内容区（测试按 `base.y0` 钳制后比对）；双指松一指后预览保持、最终抬手一次性提交。
- `[43]` 实跑：`.wire-glow` 与 `#layer-components` 的 `filter` 均为 `none`，`.top-shell` 的 `backdrop-filter` 为 `none`；未加 `.is-gesturing` 时 `#board` `will-change: auto`、`pending-ring` `animation-play-state: running`，加上后分别为 `transform` 与 `paused`，移除后恢复。
- headless iframe 中 rAF 在 90000 virtual-time budget 下可能不触发；`scheduleGesturePreviewFrame` 采用 rAF + 16ms `setTimeout` 双通道（先到者执行并取消另一路），这是 `[41][42]` 在无渲染帧环境也能稳定通过的关键，生产浏览器中 rAF 正常触发时每帧至多写一次 transform。
- v2.3 历史基线：`selftest` 221/221、`uitest` 59 项 48 通过 / 11 失败、临时探针 30/30（已删除），详见 §4。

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

## 4. v2.3 历史自检与实测结果（上一轮基线；v2.4 实测见 §2.8）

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

### 4.4 离线回归与历史基线（未在 v2.4 重跑，作为基线留存）

- `.mjs` 离线回归（`func-check` 65/65、`data-check` 5 科 clean / 100 分、`smoke1/2/3`）与 `node --check` 为 v2.1/v2.2 基线数据，本轮环境无 Node 未重跑；`exam-session.js` 在 v2.3 当时除新增的两个持久化纯函数外逻辑未改，由 `selftest.html` 全量 221 项覆盖（v2.4 的 `deadlineAt` 钳制改动见 §2.3，由 240 项覆盖）。
- v2.2 的过压烧毁态（§8.10 3 项）、手机端同步修复、断点切换回归等结论仍然有效，相关用例继续通过。

## 5. 既有功能摘要（v2.3 及更早，保持不变）

- **考场防试错闭环（v2.2）**：五科 `examMinutes`（20/30/30/30/35）倒计时与归零自动交卷；每场仅 1 次检查机会；交卷前只给分数与扣分统计、明细不进 DOM 且无「查看明细」按钮；交卷即评分并解锁明细；交卷后画布与器件只读（`blockIfExamLocked()` 拦截接线/删线/撤销/清空/一键接好/导入/合闸/开关/按钮/FR/改色）；`#btn-submit / #btn-retake`、手机槽位与 `#app[data-exam-state]`；计时器四态与 `role="timer"`。
- **220V 负载过压烧毁（v2.2）**：`sim-engine.js` 对误加 380V 的单相负载置 `burned / overvoltage`、`lit / live = false` 并优先给出「过压烧毁：…」消息；`app.js / style.css` 渲染 `data-burned` 与考场中性横幅 `.fault-banner.is-warn`。
- **手机端同步（v2.2）**：`syncMobileLayout()` 搬迁后立即 `renderMobileCtx / renderMobileBadges`；跨断点统一 `syncBoardView(true)`（进手机回工作倍率，离手机复位 100%）。
- **v2.1 及更早**：画布缩放平移、侧栏折叠、考场防泄题（`.train-only-hint` 隐藏、中性区名、非跳闸故障中性横幅与检查前不落红圈）、N-PE 检测、K31-05 双吸合竞态、电压等级与 PE 回线诊断、线色加权、重复并联、严格上下文、Toast 队列优先级与去重、参考原理图页签与灯箱。

## 6. 文件清单（v2.4 本轮改动）

| 文件 | 改动 |
| --- | --- |
| `exam-session.js` | `tickExam` / `restoreExamSession` 对 `deadlineAt` 钳制（非数或超过 `startedAt + durationSec * 1000` 一律钳回上限，`startedAt` 缺失时由 `deadlineAt - durationSec * 1000` 反推起点）；`tickExam.changed` 计入钳制 |
| `app.js` | **A**：`openVoidExamConfirm / voidExamAndGoLearning` 改为遍历全部 `TASKS` 跨科作废并持久化；`renderModeUI` 禁导出 + `exportWires` 入口拦截 + `__elecSim.exportData`；`getState().check.detailsLocked` 未交卷脱敏；`stableStateKey / persistStateIfChanged / syncFromExternalState / onWindowStorage / suppressSave`、`hydrateState(rawArg)` 返回值与 `storage` 监听。**B**：`frameRectCache / refreshFrameMetrics`，`boardScale()` / `terminalInViewport()` 纯计算、`renderBoardView()` 路径去除 `getScreenCTM()` / `getBoundingClientRect()`；`gesturePreview` 全套预览 / 提交函数（rAF + 16ms 兜底）与触控接入；`__elecSim.gesturePreview`、`boardView().base.x0/y0/x1/y1` |
| `style.css` | `#board` 增加 `transform-origin: 50% 50%`；移动媒体查询内关闭 `.wire-glow` 与器件 `filter`、顶栏 / 情境条 / 拇指条 / 抽屉 / 弹窗 / 灯箱 `backdrop-filter` 并改高不透明度纯色；`.is-gesturing` 下 `#board` 加 `will-change: transform` 并暂停 `livePulse` / `pending-ring` / `fault-ring` 动画 |
| `selftest.html` | §8.12 新增 4 项 `deadlineAt` 防篡改纯逻辑 + §8.13 新增 15 项异步 iframe 防作弊补漏用例（221 → 240 项）；旧夹具 `rExp` 的 `startedAt` 改为 `t0 - 1805000` |
| `uitest.html` | [41][42] 改为 GPU 预览新口径断言；新增 [43] 手机端 GPU 降载计算样式断言；原 [43]–[59] 顺延为 [44]–[60]（59 → 60 项） |
| `SPEC.md` | 升级 v2.4：§3 手机手势预览 / GPU 降载、§4 跨科作废 / 禁导出 / 脱敏 / 防篡改 / storage 同步 / 防作弊边界、§8 接口、§10 文件表、§11 240 项 / 60 项自检口径 |
| `REPORT.md` | 更新为 v2.4 验收报告 |

本轮不涉及：`index.html`、`sim-engine.js`、`tasks.js`、`router.js`、`layouts.js`、`extra-layouts.js`、`components.js`、`ref-*.js`、`.gitignore`。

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
| 本次提交 | v2.4：Part A 考场防作弊补漏 4 处——切学习跨科作废全部未结束考场会话与考场接线、考场禁用导出（按钮 + 入口）与 `storage` 跨标签页同步、未交卷 `getState().check` 脱敏与 `deadlineAt` 钳制防篡改、文档明示纯前端防作弊边界；Part B 手机端低帧率专项——手势期间不改 `viewBox` 只用 rAF 合帧写 GPU transform（16ms 兜底）并抬手一次性提交、`boardScale()` / `terminalInViewport()` 纯计算、移动端关闭 `.wire-glow` / 器件 filter 与各浮层 backdrop-filter、手势期间暂停脉冲 / 故障环动画；`selftest` 240/240、`uitest` 60 项 49 过 11 历史败（0 新失败）；同步 `SPEC.md` / `REPORT.md` 至 v2.4 |

## 8. 遗留项与已知限制

- **`uitest.html` [01]–[31]**：旧三科（1760×1000 画布、旧文案与科目顺序）桌面遗留用例仍失败 11 项（[01][02][03][06][23][24][27][28][29][30][31]），本轮未重写其主体，不得作为当前验收依据；手机专项 [32]–[42]、[43] GPU 降载、断点切换 [44]–[46]、考场 UI [47]–[52] 与考场防作弊 [53]–[60] 全部通过，可作回归依据。其中旧版考场段（原约 445–490 行）断言已按新口径更新，但其前旧用例仍会中途抛错跳过该段。
- **防作弊边界（A-4，重要）**：v2.4 的跨科作废、禁导出、未交卷 `getState().check` 脱敏、`deadlineAt` 钳制、`storage` 跨标签页同步，目标都是「防止普通 UI 操作与脚本调用绕过」；本应用纯前端、没有任何后端校验，**不防**清空或手改 `localStorage`（清空全部站点数据后重进即全新一场）、修改本机系统时间或更换浏览器 / 设备等本机级绕过，离线成绩不具备可信背书。`getState().check` 脱敏只约束默认接口返回，不等于对评分数据加密。
- **时钟基准**：考场截止时间以 `Date.now()` 绝对时间为准。`deadlineAt` 钳制只把截止时间限制在 `[startedAt, startedAt + durationSec*1000]` 内并保证单次剩余秒数不超过规定时长，未引入单调时钟 / 服务端时间，因此修改本机系统时间仍可能让倒计时变慢或延后超时触发。
- **过压烧毁的界面复现**：与 v2.2 相同，内置 5 科布局无法在界面里自然制造 220V 负载承受 380V 的场景；引擎状态与文案由 `selftest.html` §8.10 覆盖，`data-burned` 渲染路径与过压中性横幅未做端到端 DOM 实测。
- **浏览器自动化环境**：无 Node，`node --check` 与 `.mjs` 离线回归脚本本轮未重跑（见 §4.4）；iframe 尺寸切换类用例通过直接派发 `resize` 事件驱动；手势预览用例在 headless 虚拟时间下依赖 rAF + 16ms `setTimeout` 双通道兜底。
- **手机端手势 / 性能**：仅验证到 390×844 模拟视口内的 PointerEvent 状态机与计算样式，**未在真机 / 低端手机上实测帧率或掉帧**；rAF 合帧 + GPU transform、关闭滤镜 / 毛玻璃、手势暂停动画属于按原理降载，实际提升幅度需真机确认。软键盘、安全区与系统手势冲突同样未在真机验证。
- **`jpg/` 与 `artifacts/`**：`artifacts/` 已被忽略不入库；`jpg/` 为早期素材，未纳入本轮改动，提交时不要误加。
- **K31-05 竞态复现**：真正双吸合竞态需“QF1 断开时同时按住 SB1+SB2、再合 QF1”；顺序按压属于正常互锁，不报竞态。
- **其他设计行为**：考场非跳闸故障红圈检查前不显示；≤1100px 单列布局下普通滚轮用于页面滚动，画布缩放需 Ctrl + 滚轮 / 捏合或工具栏按钮；页面加载、切科目、切模式时器件复位到安全断电状态。