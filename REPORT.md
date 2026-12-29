# 高压电工实操台 · 验收报告（REPORT）

> 交付物：`electrician-sim/` 纯前端、零构建、离线可运行的多科目电工实操接线训练台（5 科：K31-01 ～ K31-05）。
> 当前版本：v2.3（五科 + 考场防作弊闭环版）｜ 报告日期：2026-12-29
> 自检结果（Chrome headless 实测）：**`selftest.html` 221/221 通过**；`uitest.html` 59 项中 **48 通过 / 11 失败**（失败均为旧三科桌面遗留 [01]–[31]，本轮改动与新增用例 [32]–[59] 全部通过，0 新失败）；临时集成探针 30/30 通过（探针文件已删除，不随仓库提交）。
> 说明：本报告取代此前 v2.2 及更早记录；当前规格以 [SPEC.md](SPEC.md) v2.3 为准。v2.2 变更摘要见 §4，提交历史见 §6。

## 1. 科目概览

| 编号 | 名称 | 画布 | 元件 | 端子 | 参考导线 | 考场限时 `examMinutes` | 难度 / 参考用时 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K31-01 | 低压配电箱安装接线 | 2000×1480 | 9 | 24 | 13 | 20 分钟 | 基础 / 约 12–20 分钟 |
| K31-02 | 单相电能表带照明电路的接线 | 2000×1480 | 12 | 38 | 21 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-03 | 三相异步电动机单向连续运转（带点动）控制电路的接线 | 2000×1480 | 10 | 56 | 28 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-04 | 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线 | 2000×1728 | 15 | 69 | 34 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-05 | 三相异步电动机正反转运行电路的接线 | 2000×1536 | 11 | 64 | 38 | 35 分钟 | 进阶 / 约 25–35 分钟 |

5 科均包含：任务说明（摘要 / 步骤 / 要点口诀 / 线色规则 / 操作说明）、固定布局与端子、标准参考导线（全部经 8px 栅格正交路由器生成，0 fallback）、「参考图纸」页签内嵌 SVG 原理图与缩放灯箱。

## 2. v2.3 本轮修复（堵死考场 5 条作弊绕过路径）

背景：v2.2 的考场防试错闭环仍留有 5 条绕过路径——切学习/重考可保留接线、考场可导入外部接线、切科即重置会话、刷新即重置会话与次数、`uitest` 旧断言仍按「交卷前可看明细」写。本轮按 P0×4 + P1×1 全部闭合。

### 2.1 P0-1：切模式与重考不再泄露接线

- **学习 / 考场独立接线桶**：新增 `state.examWiresByTask`（考场）与既有 `state.wiresByTask`（学习）并存；`currentBucket()` 按模式取桶，`currentWires()` 读当前桶。撤销/重做栈改按 `模式:科目`（`histKey()` / `undoStack()` / `redoStack()`）分开存储，两模式 × 五科各自独立。
- **学习 → 考场**：考场直接使用独立桶，首次进入时 `resetExamBucket(taskId)` 清空本科考场桶与考场栈后再 `startExam`，因此考场从 0 根开始——既不继承学习接线，也不清空学习接线；一键自动接好与导入只写学习桶。
- **考场 → 学习（先确认后作废）**：`setMode('learning')` 在考场模式（进行中或已交卷）一律改为 `openVoidExamConfirm()`：危险确认框「作废本场考试并切回学习模式？」，正文说明该科会话、倒计时、已用检查次数、交卷结果/锁定态与本科考场接线、撤销/重做历史全部清除；取消则原样保持。确认走 `voidExamAndGoLearning()`：`endExam` 结束会话、`examSessions.delete(taskId)`、`resetExamBucket(taskId)` 清空本科考场接线与两栈，再 `applyMode('learning')`。其他科的休眠会话不受影响。`applyMode()` 统一负责清旧提示、释放按下按钮、重绑当前科会话、切换计时、重算/仿真、过期自动交卷、`saveState()` 与按 `timing` 给出对应 toast。
- **重新开始 / 重考清空接线**：`retakeExam()` 改为先 `resetExamBucket(taskId)` 清空本科考场桶与两栈、清 `checkResult / checkExpanded`、`resetDevices()`，再 `startExam()` 新场并 `recomputeRoutes / runSimulation / updateTimerDisplay / saveState`，toast「已重新开始：当前科目接线与撤销历史已清空…从零重考」。`btnRetake.title`、任务面板考场规则与 `modeHint.title` 同步为新口径。

### 2.2 P0-2：考场禁用导入

- `renderModeUI()` 设 `btnImport.disabled = exam`，`title` 为「考场模式已禁用导入接线」。
- `handleImportFile()` 开头新增 `if (isExam()) { toast('考场模式已禁用导入接线', 'warn', 2800); return; }`（读取文件前同步拦截，防文件选择 / 拖放 / 脚本绕过）；`applyImport()` 开头改为 `if (isExam() || examLockedNow()) return;`，合法导入仅写学习桶并清 `learning:taskId` 两栈（不触碰考场历史）。

### 2.3 P0-3：分科考场会话（`examSessions[taskId]`）

- `examSessions` 为 `Map(taskId → session)`，每科记录 `deadlineAt`（绝对截止时间戳）、`checksUsed`、`submitted`、`submitReason`、`startedAt`、`submittedAt`、`remainingSec` 等；`let examSession` 始终指向当前科会话，`bindExamSession()` 在切科 / 切模式 / 恢复后重新绑定；`getExamSession(taskId)` 惰性创建。
- `activateExamSession()`：本科已有活跃 / 已交卷会话 → 按 `deadlineAt` 恢复（返回 `restored` / `expired`）；无会话 → 清空本科考场桶并新开一场（`started`）。`switchTask()` 取消「已交卷不能切科」拦截：离开前先 `tickExam` 同步本科 `remainingSec`，切入后按 `timing` 恢复目标科剩余倒计时、已用检查次数、考场接线与交卷锁定态；已交卷科切走后不阻塞其他科作答，切回仍保持锁定。恢复已交卷会话时 `syncCheckForLockedSession()` 按当前考场接线重算 `checkWiring` 并设 `checkExpanded = true`。
- `examLockedNow()` 改为 `isExam() && examSessionLocked(examSession)`（学习模式不受其他科休眠会话影响）；`examSnapshot()` 提供当前科只读快照（学习模式报告未激活 / 0）；`getState().exam`、`examState()` 改用快照，`check.final / reason` 仅在考场模式取值。

### 2.4 P0-4：考场会话持久化到 localStorage

- `exam-session.js` 新增 `serializeExamSession(session, now)`（未激活返回 null；未交卷按 `deadlineAt - now` 现算 `remainingSec`；已交卷保留冻结的 `remainingSec / submitReason / submittedAt`，timeout 强制 0 秒；`checksUsed` clamp 0..1）与 `restoreExamSession(saved, { taskId, minutes, now })`（非法返回 null；未交卷 `remainingSec = clamp(ceil((deadlineAt - now) / 1000), 0, durationSec)`，过期时由调用方按 `tickExam(now).expired` 立即 `submitExam('timeout')`；已交卷保留 `remainingSec / submitReason / submittedAt`）。
- `saveState()` payload 新增 `examWiresByTask` 与 `examSessions: serializeExamSessions()`；`hydrateState()` 恢复两桶（共用 `usedIds`，`maxSuffix` 同时扫描两桶）与各科会话（`restoreExamSession(saved, { taskId, minutes: examMinutesOf(t), now })`，无效则空会话），末尾 `bindExamSession()`。
- `init()`：`beginTimingForMode()` 恢复或新开本科会话 → `startTimer()` → 重算 / 仿真 → 若 `bootTiming === 'expired'` 立即 `submitExam('timeout')` → `saveState()`。
- 写入时机：`applyMode`、`switchTask`、`submitExam`（含手动交卷前先 `tickExam` 同步剩余秒数）、`runCheck`（消耗检查次数后）、`examAdvanceClock` 均持久化。只有「重新开始」覆盖本科持久化会话并清空本科考场接线，或确认「作废并切回学习」删除该科持久化会话与考场接线。

### 2.5 P1：更新过时测试并新增防作弊断言

- `uitest.html`：
  - 旧考场断言（旧「考场模式检查后存在查看明细按钮、点击才展开、可收起」）同步为新口径：交卷前无 `.error-list / .error-item / [data-check-toggle]`，面板含「明细已锁定」与「剩余 0/1 次」；第 2 次检查被拒（机会已用完）且仍无明细、无按钮。旧「考场模式：进入后…禁用」补断言导入按钮置灰并提示「禁用导入」；旧流程中「考场切回学习」补确认框两段断言（先弹确认、确认后会话作废并清空考场桶与撤销栈）。
  - [42] 手机端双指捏合：旧断言依赖「切考场后继承学习接线 1 根」，改为学习→考场独立接线桶口径（考场 0 根、学习桶仍 1 根）。
  - [46]–[51] 考场 UI 闭环：沿用新口径；[50]「重新开始」改为断言清空本科考场接线 1→0、撤销/重做栈 0、按钮 `btn-undo / btn-clear` 禁用、检查 `0/1`、倒计时回满、旧评分清空、合闸恢复可操作、学习桶仍 1 根；[51] 重考后重新接 1 根线再 `examAdvanceClock(2000)` 验证超时自动交卷。
  - 新增 [52]–[59] 考场防作弊闭环：学习→考场独立桶；导入按钮置灰 + `#import-file` change 与 `applyImport` 双重拦截；切 K31-05 开独立新场（2100 秒 / 0 次 / 0 根）再切回 K31-04 恢复 `checksUsed=1`、`deadlineAt` 不变、剩余秒数缩短、接线 1 根、未交卷，并已写入 localStorage `examSessions / examWiresByTask`；交卷锁定不串科；切学习先弹确认（取消保持 / 确认作废清会话与持久化、考场接线清空、学习接线与 1 步撤销历史保留、导入按钮恢复可用）；作废后重进考场开新场。
- `selftest.html`：import 增加 `serializeExamSession / restoreExamSession`；新增 §8.12 持久化纯逻辑 10 项与 §8.13 异步 iframe（真实加载 `index.html`）防作弊 DOM 实测 24 项；发布逻辑改为同步 + 异步用例全部完成后统一写 `#out` 与 `window.__TEST_RESULT__`，异步段结束恢复运行前的 localStorage 状态。
- `SPEC.md` 升级 v2.3（§1 持久化 / 不持久化、§4 双模式考场规则、§8 接口、§9 数据模型、§10 文件表、§11 自检口径）；`REPORT.md` 更新为本文件。

## 3. v2.3 自检与实测结果

> 环境说明：本机无 Node / npm / bun，全部浏览器验证使用 Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless：`--headless=new --virtual-time-budget=N --dump-dom` 加载 `selftest.html` / `uitest.html` / 临时探针页（经本机 `python -m http.server 8791` 静态服务），读取结果 JSON。因此本轮未执行 `node --check` 与 `.mjs` 离线回归脚本；所有改动 JS 均由 Chrome 实际加载执行。

### 3.1 `selftest.html`：221/221 通过

- 实测输出：`total=221 passed=221 failed=0`。
- 组成：v2.2 基线 187 项 + 本轮新增 34 项：
  - **§8.12 考场会话持久化纯逻辑（10 项）**：未激活序列化为 null；未交卷按 `deadlineAt - now` 现算 `remainingSec`（61 秒后 = 1739）并保留 `deadlineAt / checksUsed`；已交卷保留冻结的 `remainingSec / submitReason / submittedAt`；恢复未交卷按 `deadlineAt - now` 重算 `remainingSec`、`checksUsed` 越界 clamp 1、未过期；`checksUsed` 负值 clamp 0 且 `remainingSec` 不超过规定时长；过期未交卷 `remainingSec = 0` 且 `tickExam(now).expired === true`；恢复已交卷保持 `submitted / locked / remainingSec=77 / manual / submittedAt`、`tickExam` 不再改动；已交卷 timeout 强制 `remainingSec = 0`；非法输入（null / undefined / {} / deadlineAt 0 / 'abc' / -5）返回 null；K31-04 与 K31-05 恢复后的分科会话互不影响。
  - **§8.13 异步 iframe 防作弊 DOM 实测（24 项）**：学习模式先接 1 根 → 切考场后考场 0 根、无历史、学习桶仍 1 根；导入按钮置灰 + 标题；考场接线进入考场桶；检查后 `checksUsed=1`、明细锁定（无错误明细、无按钮、面板含「明细已锁定」）；`#import-file` change 被 `handleImportFile` 拦截并 toast「考场模式已禁用导入接线」、原接线不变；`importData`（`applyImport`）同样被拦截；`examAdvanceClock(100)` 后切 K31-05 新场（2100 秒 / 0 次 / 0 根、独立 `deadlineAt`）；切回 K31-04 原样恢复 `checksUsed=1`、`deadlineAt` 不变、`remainingSec < 1800`、接线 1 根、未交卷；K31-04 交卷（`manual / locked / final / data-exam-state=submitted / btn-submit 禁用`）；K31-05 仍可作答与合闸（锁定不串科）；切回已交卷 K31-04 恢复锁定（check 重算并解锁、合闸被拦截、计时器 `is-submitted`）；持久化写入检查（`examSessions` 两科 `deadlineAt / checksUsed / submitted / submitReason` 与 `examWiresByTask`、`wiresByTask`）；刷新重载（移除旧 iframe 新建）后仍为考场 / K31-05、未交卷、剩余秒数按 `deadlineAt - now` 恢复（与刷新前差 ≤ 3 秒）、`deadlineAt` 不变；刷新后切 K31-04 恢复已交卷锁定；构造已过 `deadlineAt` 且未交卷的持久化状态刷新后立即自动超时交卷（`submitted / timeout / locked / remainingSec=0 / checksUsed=1`、计时器 `00:00` 且 `is-submitted`、`check.final / reason=timeout`、明细展开含「超时自动交卷」、toast「考试时间到，已自动交卷」、立即持久化、合闸被拦截）；`retakeExam()` 清空 2 根考场接线与撤销/重做栈、清旧评分、重置会话（0 次、倒计时回满、可合闸）、持久化同步重置、学习桶仍 1 根；切学习先弹确认框（提示作废与清空）、取消后原样保持；确认后回学习模式、会话结束并从持久化清除、考场桶与撤销栈清空、学习接线保留、导入按钮恢复可用；已交卷后切学习同样先确认、确认后解除锁定；作废后重进考场开启全新一场。

### 3.2 `uitest.html`：59 项，48 通过 / 11 失败（0 新失败）

- 实测输出：`total=59 passed=48 failed=11`。
- **失败 11 项全部为旧三科桌面遗留用例（历史问题，本轮未重写其主体）**：[01] 初始加载、[02] 科目页签、[03] 拟物元件、[06] 螺丝竖线、[23] 自动接好替换、[24] 自动合闸、[27] 线色、[28] 路由、[29] 参考路由、[30] 点动、[31] 测试流程异常（`TypeError: Cannot read properties of null (reading 'dataset')` @ uitest.html:260，旧脚本按科目一 34 根参考线 / 旧 DOM 断言，与当前五科口径不符，导致其后的旧版考场段被跳过；该段断言本轮已按新口径一并更新，以便日后重写旧三科时直接可用）。
- **通过 48 项** = 旧三科中仍通过 20 项 + 手机端专项 [32]–[42] 11 项 + 断点切换 [43]–[45] 3 项 + 考场 UI 闭环 [46]–[51] 6 项 + 新增防作弊 [52]–[59] 8 项：
  - **[32]–[42] 手机端专项（11 项全过）**：[42] 双指捏合手势与按钮/候选 chips 断言保持通过；其末尾导线数断言按新规格改为「切考场后考场 0 根、学习桶仍 1 根」（独立接线桶）。
  - **[43]–[45] 手机断点切换回归（3 项全过）**：与 v2.2 相同。
  - **[46]–[51] 考场 UI 闭环（6 项全过）**：切入考场会话激活；第 1 次检查计分不展开、无明细/无按钮、提示机会已用完；交卷锁定并解锁明细；**[50] 重新开始清空本科考场接线 1→0 与撤销/重做栈、`btn-undo / btn-clear` 禁用、检查 0/1、倒计时回满、旧评分清空、合闸恢复可操作、学习桶 1 根保留**；重接 1 根后 `examAdvanceClock(2000)` 归零自动交卷 `timeout`、计时器 00:00、`is-submitted`、明细含「超时自动交卷」。
  - **[52]–[59] 考场防作弊闭环（8 项全过）**：学习→考场独立桶（考场 0 根、无历史、学习 1 根保留）；导入按钮置灰 + 检查后 `checksUsed=1` 且明细锁定；文件选择导入与 `applyImport` 均被拦截；切 K31-05 开独立新场（2100 秒 / 0 次 / 0 根、K31-04 会话不被覆盖）；切回 K31-04 恢复 `checksUsed=1`、`deadlineAt` 不变、剩余秒数缩短、接线 1 根、未交卷且已持久化；交卷锁定不串科（K31-05 可合闸，切回 K31-04 恢复锁定并隐藏交卷 / 显示重新开始）；切学习确认框（取消保持 / 确认后作废清会话与持久化、考场接线清空、学习接线与 1 步撤销历史保留、导入恢复可用）；作废后重进考场开新场且考场撤销栈为 0。

### 3.3 临时集成探针：30/30 通过（已删除，不提交）

- 探针 `_probe_ac.html` 放在 `electrician-sim/` 下临时运行，真实加载 `index.html`（可见 iframe，`__elecSim` + DOM 交互），覆盖 A1–A6（学习/考场独立桶、导入按钮与双重入口拦截）、B1–B8（分科会话、切科再切回恢复 `checksUsed / deadlineAt`、已交卷锁定不串科）、C1–C6（localStorage 写入、刷新恢复、过期自动超时交卷并锁定）、D1–D3（重新开始清线清栈且不影响学习桶）、E1–E7（切学习确认框取消/作废、已交卷切学习确认、作废后重进）。运行后已删除，不随仓库提交。
- 实测输出：`total=30 passed=30 failed=0`。

### 3.4 离线回归与历史基线（未在本轮重跑，作为基线留存）

- `.mjs` 离线回归（`func-check` 65/65、`data-check` 5 科 clean / 100 分、`smoke1/2/3`）与 `node --check` 为 v2.1/v2.2 基线数据，本轮环境无 Node 未重跑；`exam-session.js` 除新增的两个持久化纯函数外逻辑未改，由 `selftest.html` 全量 221 项覆盖。
- v2.2 的过压烧毁态（§8.10 3 项）、手机端同步修复、断点切换回归等结论仍然有效，相关用例继续通过。

## 4. 既有功能摘要（v2.2 及更早，保持不变）

- **考场防试错闭环（v2.2）**：五科 `examMinutes`（20/30/30/30/35）倒计时与归零自动交卷；每场仅 1 次检查机会；交卷前只给分数与扣分统计、明细不进 DOM 且无「查看明细」按钮；交卷即评分并解锁明细；交卷后画布与器件只读（`blockIfExamLocked()` 拦截接线/删线/撤销/清空/一键接好/导入/合闸/开关/按钮/FR/改色）；`#btn-submit / #btn-retake`、手机槽位与 `#app[data-exam-state]`；计时器四态与 `role="timer"`。
- **220V 负载过压烧毁（v2.2）**：`sim-engine.js` 对误加 380V 的单相负载置 `burned / overvoltage`、`lit / live = false` 并优先给出「过压烧毁：…」消息；`app.js / style.css` 渲染 `data-burned` 与考场中性横幅 `.fault-banner.is-warn`。
- **手机端同步（v2.2）**：`syncMobileLayout()` 搬迁后立即 `renderMobileCtx / renderMobileBadges`；跨断点统一 `syncBoardView(true)`（进手机回工作倍率，离手机复位 100%）。
- **v2.1 及更早**：画布缩放平移、侧栏折叠、考场防泄题（`.train-only-hint` 隐藏、中性区名、非跳闸故障中性横幅与检查前不落红圈）、N-PE 检测、K31-05 双吸合竞态、电压等级与 PE 回线诊断、线色加权、重复并联、严格上下文、Toast 队列优先级与去重、参考原理图页签与灯箱。

## 5. 文件清单（v2.3 本轮改动）

| 文件 | 改动 |
| --- | --- |
| `exam-session.js` | 新增 `serializeExamSession` / `restoreExamSession`（分科会话持久化纯函数），更新头部注释 |
| `app.js` | `state.examWiresByTask`、`examSessions` Map、按 `模式:科目` 的撤销/重做栈；`currentBucket / currentWires / histKey / undoStack / redoStack / getExamSession / bindExamSession / examSnapshot / resetExamBucket / activateExamSession / syncCheckForLockedSession / beginTimingForMode / serializeExamSessions`；切学习确认框 `openVoidExamConfirm / voidExamAndGoLearning / applyMode`；`retakeExam` 清线清栈、`switchTask` 分科恢复、`setMode` 确认；导入按钮禁用与 `handleImportFile / applyImport` 防护；`hydrateState / saveState` 恢复/写入考场桶与会话；`init` 过期自动交卷；`getState` 新字段与 `__elecSim.examSessions / importData`、`examAdvanceClock` 持久化 |
| `selftest.html` | 新增 §8.12 持久化纯逻辑 10 项 + §8.13 异步 iframe 防作弊 DOM 实测 24 项（187 → 221 项）；发布逻辑改为同步 + 异步完成后统一发布，并恢复运行前 localStorage |
| `uitest.html` | 旧考场断言同步为新口径；[42] 改独立桶口径；[50] 改为重考清空接线与撤销栈；新增 [52]–[59] 考场防作弊闭环（51 → 59 项） |
| `SPEC.md` | 升级 v2.3：持久化/不持久化、独立接线桶、分科会话、切学习确认作废、重考清线、禁用导入、接口、数据模型、文件表与 221 项 / 59 项自检口径 |
| `REPORT.md` | 更新为 v2.3 验收报告 |

本轮不涉及：`index.html`、`style.css`、`sim-engine.js`、`tasks.js`、`router.js`、`layouts.js`、`extra-layouts.js`、`components.js`、`ref-*.js`、`.gitignore`。

## 6. 提交记录

| 提交 | 内容 |
| --- | --- |
| `8eba6a7` | 新增 5 科电子版参考原理图与「参考图纸」页签（含缩放灯箱） |
| `b8fde0a` | 修复 K31-02 原理图断线与 QF3 触点被母线穿过、K31-05 标注避让 FU2:4 回线；`.gitignore` 增加 `artifacts/*.html` |
| `c57558d` | 按审查做最小闭环修复：N-PE 检测、双按竞态、电压等级与 PE 回线诊断、严格上下文、线色加权、重复并联、考场明细锁定、计时器显示、故障反馈与文档同步 |
| `cae2338` | fix(ui)：防泄题 Toast 与故障横幅、导线对比度、平板截断四项体验修复 |
| `8ed4e09` | feat(ui)：画布缩放平移、侧栏收起、防泄题补漏与可读性增强 |
| `b75049d` | v2.1 收尾：修复 `toast()` 优先级淘汰漏洞、核对四项清单、同步 `SPEC.md` / `REPORT.md` 至 v2.1 |
| `8d1ef49` | v2.2：P0 考场防试错闭环（按科目倒计时/自动交卷/检查 1 次/交卷前锁定明细/交卷后锁定与重新开始）、P1 220V 负载过压烧毁态、P1 手机端情境条计数同步与离手机缩放复位；自检 187/187、uitest 新增 9 项全过；同步 `SPEC.md` / `REPORT.md` 至 v2.2 |
| 本次提交 | v2.3：堵死考场 5 条作弊绕过路径——学习/考场独立接线桶、切学习确认作废并清线、重考清空接线与撤销栈、考场禁用导入（按钮 + 双入口）、分科考场会话与切科恢复、考场会话与接线持久化（刷新恢复 / 过期自动交卷）、切科不再被已交卷拦截；`selftest` 221/221、`uitest` 59 项 48 过 11 历史败（0 新失败）；同步 `SPEC.md` / `REPORT.md` 至 v2.3 |

## 7. 遗留项与已知限制

- **`uitest.html` [01]–[31]**：旧三科（1760×1000 画布、旧文案与科目顺序）桌面遗留用例仍失败 11 项（[01][02][03][06][23][24][27][28][29][30][31]），本轮未重写其主体，不得作为当前验收依据；手机专项 [32]–[42]、[43]–[51] 与新增防作弊 [52]–[59] 全部通过，可作回归依据。其中旧版考场段（原约 445–490 行）断言已按新口径更新，但其前旧用例仍会中途抛错跳过该段。
- **前端持久化的边界**：考场会话与考场接线已持久化到 `localStorage`，刷新可恢复剩余时间与锁定态，超时未交卷会自动交卷；但 `localStorage` 可被用户手动清空或改写，这仍是浏览器端会话约束，不是服务端防作弊。清空全部站点数据后重进相当于全新一场。
- **时钟基准**：考场截止时间以 `Date.now()` 绝对时间为准，修改本机系统时间可影响倒计时（未做单调时钟校验）。
- **过压烧毁的界面复现**：与 v2.2 相同，内置 5 科布局无法在界面里自然制造 220V 负载承受 380V 的场景；引擎状态与文案由 `selftest.html` §8.10 覆盖，`data-burned` 渲染路径与过压中性横幅未做端到端 DOM 实测。
- **浏览器自动化环境**：无 Node，`node --check` 与 `.mjs` 离线回归脚本本轮未重跑（见 §3.4）；iframe 尺寸切换类用例通过直接派发 `resize` 事件驱动。
- **手机端手势/触控**：与 v2.1/v2.2 相同，仅验证到 390×844 模拟视口内的 PointerEvent 状态机，未在真机验证软键盘、安全区与系统手势冲突。
- **`jpg/` 与 `artifacts/`**：`artifacts/` 已被忽略不入库；`jpg/` 为早期素材，未纳入本轮改动，提交时不要误加。
- **K31-05 竞态复现**：真正双吸合竞态需“QF1 断开时同时按住 SB1+SB2、再合 QF1”；顺序按压属于正常互锁，不报竞态。
- **其他设计行为**：考场非跳闸故障红圈检查前不显示；≤1100px 单列布局下普通滚轮用于页面滚动，画布缩放需 Ctrl + 滚轮 / 捏合或工具栏按钮；页面加载、切科目、切模式时器件复位到安全断电状态。