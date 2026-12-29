# 高压电工实操台 · 验收报告（REPORT）

> 交付物：`electrician-sim/` 纯前端、零构建、离线可运行的多科目电工实操接线训练台（5 科：K31-01 ～ K31-05）。
> 当前版本：v2.2（五科 + 考场防试错闭环版）｜ 报告日期：2026-12-29
> 自检结果（Chrome headless 实测）：**`selftest.html` 187/187 通过**；`uitest.html` 51 项中 **40 通过 / 11 失败**（失败均为旧三科遗留 [01]–[31]，手机专项 [32]–[42] 与新增回归 [43]–[51] 全部通过）；临时集成探针 28/28 通过（探针文件已删除，不随仓库提交）。
> 说明：本报告取代此前 v2.1 及更早记录；当前规格以 [SPEC.md](SPEC.md) v2.2 为准。v2.1 变更摘要见 §4，提交历史见 §6。

## 1. 科目概览

| 编号 | 名称 | 画布 | 元件 | 端子 | 参考导线 | 考场限时 `examMinutes` | 难度 / 参考用时 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K31-01 | 低压配电箱安装接线 | 2000×1480 | 9 | 24 | 13 | 20 分钟 | 基础 / 约 12–20 分钟 |
| K31-02 | 单相电能表带照明电路的接线 | 2000×1480 | 12 | 38 | 21 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-03 | 三相异步电动机单向连续运转（带点动）控制电路的接线 | 2000×1480 | 10 | 56 | 28 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-04 | 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线 | 2000×1728 | 15 | 69 | 34 | 30 分钟 | 进阶 / 约 20–30 分钟 |
| K31-05 | 三相异步电动机正反转运行电路的接线 | 2000×1536 | 11 | 64 | 38 | 35 分钟 | 进阶 / 约 25–35 分钟 |

5 科均包含：任务说明（摘要 / 步骤 / 要点口诀 / 线色规则 / 操作说明）、固定布局与端子、标准参考导线（全部经 8px 栅格正交路由器生成，0 fallback）、「参考图纸」页签内嵌 SVG 原理图与缩放灯箱。

## 2. v2.2 本轮修复（1 条 P0 + 2 条 P1）

### 2.1 P0：考场防试错闭环

- **考场会话状态机**：新增纯逻辑模块 `exam-session.js`（无 DOM，时间由调用方传入）：`EXAM_CHECK_LIMIT = 1`、`EXAM_WARN_SECONDS = 300`、`EXAM_DANGER_SECONDS = 60`，以及 `createExamSession / startExam / endExam / tickExam / examElapsed / examLocked / examCheckState / useExamCheck / submitExamSession / examUrgency`。会话字段：`active, taskId, durationSec, remainingSec, startedAt, deadlineAt, submitted, submittedAt, submitReason, checksUsed, checkLimit`。
- **按科目限时倒计时 + 归零自动交卷**：`tasks.js` 五科新增 `examMinutes`（20/30/30/30/35）。进入考场或考场内切科目时按 `examMinutes × 60` 秒开启倒计时；计时器在考场显示 mm:ss，每秒递减；归零时自动走交卷流程（`remainingSec = 0`、`submitReason = 'timeout'`）。学习模式仍为正计时；页面加载、切科目、切模式时计时器复位（不持久化）。
- **计时器色态**：`.is-exam`（考试中，琥珀）→ `.is-warn`（剩余 ≤ 300 秒，橙，脉冲）→ `.is-danger`（剩余 ≤ 60 秒，红，快脉冲）→ `.is-submitted`（交卷后冻结为灰，与 `is-exam` 兼容共存，由样式表顺序覆盖）。计时器 `#timer-chip` 带 `role="timer"` 与 `aria-live="polite"`。
- **检查次数上限 1 次/场**：第 1 次「检查接线」计分（`checksUsed = 1/1`）；之后再次检查被拒并 toast 提示机会已用完，不消耗次数、不改结果。检查后改动接线只清空检查结果，**已用次数不回退**。
- **交卷前不显示错误明细**：检查后只显示分数、是否通过、分项统计、扣分项计数与摘要；不渲染错误明细列表、不提供「查看明细」按钮，面板固定显示「明细已锁定 · 交卷前不显示错误端子明细；本场检查机会剩余 n/1 次，交卷后自动解锁明细供复盘」。
- **交卷即评分并解锁明细**：顶栏「交卷」`#btn-submit`（手机竖屏在情境条、横屏在「更多」菜单）触发 `submitExam('manual')`；若没有未过期的检查结果则自动执行一次 `checkWiring` 评分（不消耗检查次数，结果带 `final: true, reason`），并自动切到「检查结果」页签、`checkExpanded = true` 展开错误明细复盘，可自由「收起明细 / 查看明细」；面板出现「已交卷」标识，超时交卷文案为「超时自动交卷」。模式提示同步为「考场模式 · 已交卷 · 画布与器件已锁定」。
- **交卷后锁定，仅「重新开始」解锁**：`commitWires` 静默拦截；`handleTerminalClick / handlePaletteClick / deleteWire / undo / redo / requestClear / requestAutoWire / applyImport / handleImportFile / toggleQF / toggleSwitch / pressFr` 经 `blockIfExamLocked()` 拦截并 toast；`setButtonPressed` 仅拦截按下（`pressed === true`）；已交卷时 `switchTask` 被拦截并 toast「已交卷，不能切换科目…」。
- **重新开始 `retakeExam()`**：保留当前接线，清空 `checkResult / checkExpanded`，复位器件（安全断电），检查次数清零，按当前科目开启新一场倒计时，解锁画布并切回「任务说明」页签。考场内未交卷时切换科目视为开启新一场；切回学习模式调用 `endExam` 结束会话。
- **UI 承载**：`index.html` 顶栏新增 `#btn-submit` / `#btn-retake`，手机端新增 `#m-slot-more-submit` / `#m-slot-more-retake` 槽位；`#app[data-exam-state]` 取 `off | active | submitted`，与 `data-mode="exam"` 共同控制两按钮显隐；手机竖屏两按钮迁入情境条（`#m-slot-ctx`），横屏迁入「更多」菜单；情境条 busy 时隐藏。考场规则文案在任务面板中同步（限时、检查 1 次、交卷后锁定明细、交卷后锁定画布、重新开始重置）。
- **自动化接口**：`__elecSim` 新增 `submitExam(reason)`、`retakeExam()`、`examState()`、`examAdvanceClock(sec)`（仅自动化：把截止时间提前 sec 秒并走一次真实计时 tick）；`getState()` 新增 `exam { active, submitted, locked, taskId, durationSec, remainingSec, elapsedSec, checksUsed, checkLimit, submitReason, urgency }`、`check.final`、`check.reason`、`overvoltage`。

### 2.2 P1-2：220V 负载误接 380V 过压不再显示点亮

- **引擎**（`sim-engine.js`）：`evaluateLamps` / `evaluateLoads` 中，额定 220V 的单相负载实际电压高于额定值时置 `burned = true`、`overvoltage = true`，并强制 `lit = false` / `live = false`；涉及灯泡（`lamp` 与灯具 `lamps` 的 HL1/HL2）、镇流器与日光灯管（`ballast / tube`）、三孔插座（`socket`）、电涌保护器（`spd`）。
- **消息**：对应消息构建器优先输出「过压烧毁：…」文案（说明额定 220V、实际误加电压与改接方法），不再落入「未点亮 / 未得电」误导分支；其后仍保留 `overvoltage` 警告条目。
- **界面层**（`app.js` + `style.css`）：`state.overvoltage` 由 `sim.warnings` 中 `type === 'overvoltage'` 推导；考场首次出现时 toast「检测到过压烧毁异常，请排查电源接线」；无 `state.fault` 时显示中性现象级横幅（`.fault-banner.is-warn`）「过压烧毁：检测到过压烧毁异常，请排查电源接线。」，不点名器件与端子；`renderDevices` 给烧毁器件写入 `data-burned="true"`（非烧毁时清理）；样式据此熄灭光晕并将灯罩/灯管/指示灯/插座置为焦黑暗态。
- **验证口径**：内置 5 科布局无法在界面里自然制造真实过压（K31-01/02 仅 L1+N+PE；K31-03/04/05 为三相且无 220V 负载端子），因此引擎状态与文案由 `selftest.html` §8.10（用 `sourceKinds` 把 PWR:N 错接为 L2 触发 380V L-L）覆盖；渲染层 `data-burned` 的端到端 DOM 实测不可行，列入遗留项。

### 2.3 P1-3：手机端两处同步 Bug

- **① 桌面 resize 进手机竖屏时情境条导线计数不刷新**：`syncMobileLayout()` 完成节点搬迁后立即调用 `renderMobileCtx()` 与 `renderMobileBadges()`，不必等完整 `renderAllDynamic`；断点切换后情境条/面板徽章立即反映当前导线数。
- **② 离开手机布局（非粗指针 844×390）残留约 193% 缩放**：`onCanvasFrameResize`（`ResizeObserver`）与 `window resize` 在 `info.breakpointChanged` 时统一调用 `syncBoardView(true)`——进入手机布局回到工作倍率，离开手机布局复位为 100% 适配一屏；`window resize` 先 `syncMobileLayout()` 再判断断点；手机端同断点内旋转/地址栏显隐仍走 `preserveScale` 保持不漂移。

## 3. v2.2 自检与实测结果

> 环境说明：本机无 Node / npm，全部浏览器验证使用 Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless：`--headless=new --virtual-time-budget=N --dump-dom` 加载 `selftest.html` / `uitest.html` / 临时探针页（经本机 `python -m http.server` 静态服务），读取结果 JSON。因此本轮未执行 `node --check` 与 `.mjs` 离线回归脚本；所有改动 JS 均由 Chrome 实际加载执行、无语法错误且零未捕获异常。

### 3.1 `selftest.html`：187/187 通过

- 基线 173 项保持全过；本轮新增 14 项：
  - **§8.10 过压烧毁（3 项）**：K31-02 两相取电 380V L-L 时灯泡/镇流器/灯管/插座 `burned = true`、`overvoltage = true`、`lit/live = false`（该场景 SPD 两端电压为 0，不参与烧毁断言）；消息含「过压烧毁：灯泡 EL 额定 220V」「过压烧毁：镇流器与日光灯管」「过压烧毁：三孔插座 XS」且不含「灯泡 EL 未点亮」「三孔插座 XS 未得电」「日光灯管得电点亮」；正常 L-N 220V 接线全部 `burned = false` 且正常点亮/得电。
  - **§8.11 考场会话状态机（11 项）**：初始未激活；五科 `examMinutes` 为 20/30/30/30/35；开始后剩余 1800 秒、检查 0/1；逐秒递减（第 1 秒 1799、第 61 秒 1739，`examElapsed` 同步）；剩余 240 秒 warn、30 秒 danger；归零 `expired`；超时自动交卷后 `submitted / submitReason = timeout / locked`、倒计时冻结、重复交卷返回 false；交卷后拒绝检查（`submitted`）；检查次数 1 次上限、第 2 次 `exhausted` 不计数；手动交卷后 `startExam` 复位（`checksUsed = 0`、倒计时回满、未锁定）；`endExam` 复位为 inactive。
- 实测输出：`total=187 passed=187 failed=0`。

### 3.2 `uitest.html`：51 项，40 通过 / 11 失败

- 失败 11 项与 v2.1 基线完全一致，均为旧三科桌面遗留用例：[01] 初始加载、[02] 科目页签、[03] 拟物元件、[06] 螺丝竖线、[23] 自动接好替换、[24] 自动合闸、[27] 线色、[28] 路由、[29] 参考路由、[30] 点动、[31] 测试流程异常（旧脚本按科目一 34 根参考线断言，与当前科目顺序/五科口径不符）。
- 通过 40 项 = 既有 31 项（含手机专项 [32]–[42] 共 11 项）+ 本轮新增 9 项：
  - **[43]–[45] 手机断点切换回归**：桌面 iframe 缩到 390×844 进入手机竖屏 `portrait`，情境条立即显示「未选起点 · 0 根导线」，检查按钮迁入 `#m-slot-ctx`；手机竖屏接线 1 根后情境条同步「未选起点 · 1 根导线」；改为非粗指针 844×390 时判定回桌面 `desktop`，视口缩放由手机工作倍率（实测 359%）复位为 `z = 1 / 100%`，检查按钮归位顶部操作区。
  - **[46]–[51] 考场 UI 闭环冒烟**（同页 iframe 内真实点击）：切入考场后会话激活（K31-04、1800 秒、检查 0/1、未锁定），「交卷」可见、「重新开始」隐藏、计时器带 `is-exam`；第 1 次检查计分但面板无 `.error-item`、无「查看明细」按钮、显示「明细已锁定…剩余 0/1 次」；第 2 次检查被拒且提示机会已用完；点「交卷」后 `submitted / locked / manual`、`data-exam-state = submitted`、自动评分并解锁错误明细列表与「收起明细」、画面出现「已交卷」、合闸被拦截、接线不变、计时器 `is-submitted`；点「重新开始」后解锁、检查 0/1、倒计时回满、旧评分清空、保留 1 根导线、合闸恢复可操作；`examAdvanceClock(2000)` 使倒计时归零 → 自动交卷 `timeout`、计时器 00:00、`is-submitted`、明细解锁并含「超时自动交卷」。
- 实测输出：`total=51 passed=40 failed=11`。
- 自动化说明：虚拟时间预算下 iframe 的 `resize` 事件/ResizeObserver 回调依赖渲染帧才派发，因此 [43]–[45] 在改变 iframe 尺寸后直接向 iframe `window` 派发 `resize` 事件（与浏览器在渲染步中的行为等价），驱动应用真实的 resize 处理器，再逐轮检查迁移/缩放条件。

### 3.3 临时集成探针：28/28 通过（已删除，不提交）

- 探针 `_probe_exam.html` + `_probe_exam.js` 放在 `electrician-sim/` 下临时运行，覆盖比 uitest 更细的端到端路径，运行后已删除：
  - **A1–A21 桌面考场流程**：初始学习态；点击模式按钮进考场；计时器文本与剩余秒数一致；真实端子点击接线；检查计分不展开；明细锁定（无按钮、无列表、剩余 0/1）；二次检查被拒；改线清空结果但不回退次数；点击交卷；交卷即评分并解锁明细；计时器冻结（等待 1.6 秒不变）；锁定扩散（按端子、删线、撤销、重做、合分闸、开关、按按钮、FR、改色、切科目全部拦截且接线/器件/线色快照完全一致）；明细复盘收起/展开；重新开始并验证可操作；`examAdvanceClock` 超时自动交卷；超时后同样锁定；未交卷切科目开新一场（K31-05 = 2100 秒）；切回学习模式结束会话；全程零页面错误。
  - **B1–B7 手机布局切换**：桌面 iframe 缩到 390×844 进手机竖屏、情境条计数立即刷新、交卷/重考按钮迁入情境条；竖屏接线后情境条同步 1 根；离手机（844×390）回桌面且缩放复位 100%、交卷按钮归位 `.top-actions`；再拉宽到 1400×800 保持桌面 100%；竖屏 → 横屏（700×390）切 `landscape`、按钮迁入「更多」菜单槽位 `#m-slot-more-submit` / `#m-slot-more-retake`；横屏回竖屏（390×844）计数据保留、按钮回情境条、工作倍率 > 1；零页面错误。
- 实测输出：`total=28 passed=28 failed=0 ok=true`。

### 3.4 离线回归与 v2.1 界面实测（未在本轮重跑，作为基线留存）

- `.mjs` 离线回归（`func-check` 65/65、`data-check` 5 科 clean / 100 分、`smoke1/2/3`）与 `node --check` 为 v2.1 基线数据，本轮环境无 Node 未重跑；`sim-engine.js` 本轮改动由 `selftest.html` 全量 187 项（含五科参考接线 clean / 100 分）覆盖，`tasks.js` 仅新增 `examMinutes` 字段。
- v2.1 界面实测结论仍然有效：滚轮缩放锚点/缩放后点击 0 偏移/平移后点击 0 偏移、侧栏折叠、五科考场中性区名与防泄题隐藏、故障红圈检查前后显隐、故障横幅长文本不滚动、`setMode` 清 Toast、Toast 队列优先级与去重、1200/1000/480 响应式、导线层级（`wire-casing → wire-glow → wire-core`）。
- 实测截图位于本机 `artifacts/`（`.gitignore` 已忽略，不随提交推送）。

## 4. v2.1 既有功能摘要（保持不变）

- 画布缩放平移：只改 `#board` 的 `viewBox`，滚轮以光标为中心 0.8×～2.5×（步进 1.25），中键/右键/空格+左键平移，≤1100px 单列下普通滚轮留给页面滚动。
- 侧栏折叠与持久化；K31-04 / K31-05 画布 2000×1728 / 2000×1536 与 `fitCrop: { top: 32, bottom: 8 }`。
- 考场防泄题：`.train-only-hint` 学习提示/标题副文本隐藏、中性区名、非跳闸故障中性横幅与检查前不落红圈。
- 仿真与评分核心规则：N-PE 检测、K31-05 双吸合竞态、电压等级与 PE 回线诊断、线色加权、重复并联、严格上下文。

## 5. 文件清单（v2.2 本轮改动）

| 文件 | 改动 |
| --- | --- |
| `exam-session.js` | **新增**：纯函数考场会话状态机（倒计时、超时判定、检查次数上限、交卷、重新开始、紧急度） |
| `app.js` | 考场会话驱动（倒计时/自动交卷/检查次数/交卷评分与锁定/重新开始/切科目与切模式规则）；全部编辑与器件操作守卫；过压状态与中性横幅；`data-burned` 渲染；手机断点切换时情境条/徽章即时同步与缩放复位；手机按钮槽位搬迁；`__elecSim` 扩展 |
| `sim-engine.js` | 220V 负载过压 → `burned/overvoltage`、`lit/live = false`；「过压烧毁：…」消息优先分支（HL1/HL2、灯泡 EL、镇流器与灯管、三孔插座 XS、SPD） |
| `tasks.js` | 五科新增 `examMinutes`（20/30/30/30/35） |
| `index.html` | 计时器 `#timer-chip` 与 `role/aria`；`#btn-submit` / `#btn-retake`；手机「更多」菜单 `#m-slot-more-submit` / `#m-slot-more-retake` |
| `style.css` | 计时器四态与脉冲动画、考场按钮显隐与样式、手机情境条/更多菜单按钮规则、烧毁态焦黑样式、过压中性横幅 `.fault-banner.is-warn`、考场锁定视觉 |
| `selftest.html` | 新增 §8.10 过压烧毁 3 项 + §8.11 考场状态机 11 项（173 → 187 项） |
| `uitest.html` | 新增断点切换回归 [43]–[45] 与考场 UI 闭环冒烟 [46]–[51]（42 → 51 项） |
| `SPEC.md` | 升级 v2.2：考场限时/自动交卷/检查次数/交卷锁定/重考规则、过压烧毁态与中性横幅、手机断点同步、文件表、接口与 187 项自检口径 |
| `REPORT.md` | 更新为 v2.2 验收报告 |

本轮不涉及：`router.js`、`layouts.js`、`extra-layouts.js`、`components.js`、`ref-*.js`、`.gitignore`。

## 6. 提交记录

| 提交 | 内容 |
| --- | --- |
| `8eba6a7` | 新增 5 科电子版参考原理图与「参考图纸」页签（含缩放灯箱） |
| `b8fde0a` | 修复 K31-02 原理图断线与 QF3 触点被母线穿过、K31-05 标注避让 FU2:4 回线；`.gitignore` 增加 `artifacts/*.html` |
| `c57558d` | 按审查做最小闭环修复：N-PE 检测、双按竞态、电压等级与 PE 回线诊断、严格上下文、线色加权、重复并联、考场明细锁定、计时器显示、故障反馈与文档同步 |
| `cae2338` | fix(ui)：防泄题 Toast 与故障横幅、导线对比度、平板截断四项体验修复 |
| `8ed4e09` | feat(ui)：画布缩放平移、侧栏收起、防泄题补漏与可读性增强 |
| `b75049d` | v2.1 收尾：修复 `toast()` 优先级淘汰漏洞、核对四项清单、同步 `SPEC.md` / `REPORT.md` 至 v2.1 |
| 本次提交 | v2.2：P0 考场防试错闭环（按科目倒计时/自动交卷/检查 1 次/交卷前锁定明细/交卷后锁定与重新开始）、P1 220V 负载过压烧毁态、P1 手机端情境条计数同步与离手机缩放复位；自检 187/187、uitest 新增 9 项全过；同步 `SPEC.md` / `REPORT.md` 至 v2.2 |

## 7. 遗留项与已知限制

- **考场会话不持久化**：刷新/重载页面即重置倒计时、已用检查次数与交卷锁定状态（遵循 SPEC「不持久化计时器与会话」约定）；这是前端会话内约束，不是服务端防作弊。
- **过压烧毁的界面复现**：内置 5 科布局没有「三相电源 + 220V 负载」的组合，无法在界面里自然制造 220V 负载承受 380V 的场景；引擎状态与「过压烧毁」文案已由 selftest 覆盖，`data-burned` 渲染路径与过压中性横幅未做端到端 DOM 实测（相关代码路径：`app.js` `renderDevices` / `renderFaultBanner` / `updateOvervoltageState`，`style.css` `[data-burned]` 与 `.fault-banner.is-warn`）。
- **`uitest.html` [01]–[31]**：旧三科（1760×1000 画布、旧文案与科目顺序）桌面遗留用例仍失败 11 项，本轮未重写，不得作为当前验收依据；手机专项与新增 [43]–[51] 可作回归依据。
- **浏览器自动化环境**：无 Node，`node --check` 与 `.mjs` 离线回归脚本本轮未重跑（见 §3.4）；iframe 尺寸切换类用例通过直接派发 `resize` 事件驱动（真实浏览器由渲染帧派发，处理逻辑相同）。
- **手机端手势/触控**：与 v2.1 相同，仅验证到 390×844 模拟视口内的 PointerEvent 状态机，未在真机验证软键盘、安全区与系统手势冲突。
- **`jpg/` 目录**：早期素材，未纳入本轮改动；除 `jpg/_k3104_*.png` 外未在 `.gitignore` 中忽略，提交时不要误加。
- **K31-05 竞态复现**：真正双吸合竞态需“QF1 断开时同时按住 SB1+SB2、再合 QF1”；顺序按压属于正常互锁，不报竞态。
- **其他设计行为**：考场非跳闸故障红圈检查前不显示；≤1100px 单列布局下普通滚轮用于页面滚动，画布缩放需 Ctrl + 滚轮 / 捏合或工具栏按钮；页面加载、切科目、切模式时器件与计时器复位到安全状态。
