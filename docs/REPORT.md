# 电工实操台 · 验收报告（REPORT）

> 交付物：`electrician-sim/` 纯前端、零构建、离线可运行的多科目电工实操接线训练台（5 科：K31-01 ～ K31-05）。
> 当前版本：v2.6（轻量化收口：`uitest.html` 桌面段按五科 v2.5 口径全量重写 + 静态资源 `?v=2.6` 版本串与 importmap + 文档同步）｜ 报告日期：2026-12-30
> 自检结果（Chrome headless 实测）：**`selftest.html` 246/246 通过**；**`uitest.html` 120/120 通过（0 失败、0 异常中断）**；`index.html` / `selftest.html` / `uitest.html` 三页控制台 **0 error / 0 warning**。
> 说明：本报告取代此前 v2.5 及更早记录；当前规格以 [SPEC.md](SPEC.md) v2.6 为准。v2.6 本轮改动见 §2，v2.5 历史修复见 §3，v2.4 历史修复摘要见 §3.8，v2.3 历史修复见 §4，v2.3 历史自检见 §5，文件清单见 §7，提交历史见 §8，遗留项与已知限制见 §9。

## 1. 科目概览

| 编号 | 名称 | 画布 | 元件 | 端子 | 参考导线 | 考场限时 `examMinutes` | 难度 / 参考用时 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K31-01 | 低压配电箱安装接线 | 2000×1480 | 9 | 24 | 13 | 30 分钟 | 基础 / 约 12–20 分钟 |
| K31-02 | 单相电能表带照明电路的接线 | 2000×1480 | 12 | 38 | 21 | 45 分钟 | 进阶 / 约 20–30 分钟 |
| K31-03 | 三相异步电动机单向连续运转（带点动）控制电路的接线 | 2000×1480 | 10 | 56 | 28 | 45 分钟 | 进阶 / 约 20–30 分钟 |
| K31-04 | 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线 | 2000×1728 | 15 | 69 | 34 | 50 分钟 | 进阶 / 约 20–30 分钟 |
| K31-05 | 三相异步电动机正反转运行电路的接线 | 2000×1536 | 11 | 64 | 38 | 50 分钟 | 进阶 / 约 25–35 分钟 |

5 科均包含：任务说明（摘要 / 步骤 / 要点口诀 / 线色规则 / 操作说明）、固定布局与端子、标准参考导线（全部经 8px 栅格正交路由器生成，0 fallback）、「参考图纸」页签内嵌 SVG 原理图与缩放灯箱。

## 2. v2.6 本轮改动（轻量化收口：`uitest.html` 桌面段重写 + 版本串 / importmap + 文档同步）

背景：v2.5 收口后 `uitest.html` 前半段仍是旧三科口径（1760×1000 画板、旧文案、旧考场明细口径），其中 11 项历史失败，不能作为当前验收依据；静态资源也没有版本串，静态服务或浏览器升级后可能命中旧缓存。本轮只做轻量化收口：把 `uitest.html` 前半段重写为五科 v2.5 口径并全绿、给静态资源加 `?v=2.6` 版本串与 importmap、同步 `SPEC.md` / `REPORT.md`、清理临时探针后提交（**不 push**）。本轮**不改动** `sim-engine.js`、`router.js`、`tasks.js`、`layouts.js`、`extra-layouts.js`、`components.js`、`exam-session.js`、`ref-*.js`、`style.css` 及手机端 GPU 手势架构（`#canvas-stage` 常驻 transform、rAF 单通道等 v2.5 实现保持原样）。

### 2.1 `uitest.html` 桌面段按 K31-04 五科口径整体重写（[01]–[91]，9 节 91 项）

- **第 1 节 初始渲染与学习提示（5 项）**：学习模式、默认 `k31-04`、15 个元件 / 69 个端子热区 / 0 根导线；5 个科目页签且仅选中 K31-04；画板 2000×1728、QF1 分闸、KM1 / KM2 / FR / SB1 / SB2 复位、电机停转；K31-04 仅有本体器件（无旧口径的 QF2 / HL1 指示灯 / SB3 按钮）；悬停 `PWR:L1` 显示浮动说明与「参考接线 → QF1:L1」。
- **第 2 节 手动接线、短路与删线（10 项）**：第一次点击设为起点并高亮、悬停终点出现橡皮筋预览、第二次点击生成 1 根 L1 导线并清空起点；`PWR:L1–PWR:L2` 直接短接立即报短路（`fault.label` 含「短路」、`trip = QF1`、消息含两端子）；故障点红圈 + 含端子定位的文字横幅；学习模式 tooltip 显示「当前电位：短路保护中」；`api.toggleQF('QF1')` 合闸尝试立即跳闸弹回 OFF 且接触器 / 电机不动作；导线清单显示记录、点击条目选中并同步当前线色；Delete 删除选中导线后导线 / 路由 / 故障 / 红圈 / 横幅一并清除。
- **第 3 节 一键自动接好（8 项）**：确认框标题「一键自动接好？」且正文含 34 根；确认后 34 根导线 / 34 条路由 / 34 条参考路由，toast「已自动接好并合上断路器」（含 QF1）；QF1 合闸、`fault = null`、`shortCircuit = false`、`warnings = []`、KM1 / KM2 释放、电机停转、三只电流表为 0；撤销 / 重做历史清空；8 个线色样例（`PWR:L1>QF1:L1:L1`、`QF1:T1>FU1:1:L1`、`QF1:T1>FU2:1:L1`、`FR:T2>M:V:L2`、`PWR:PE>M:PE:PE`、`FU2:2>FR:95:control`、`SB1:4>KM1:A1:control`、`TA1:S1>A1:1:control`）全部正确；当前路由与参考路由几何校验通过；合闸后端子 tooltip 显示当前电位。
- **第 4 节 K31-04 功能闭环（8 项）**：按住 SB1（常开 3-4）→ KM1 吸合、电机正转（1.15 A / 1420 r/min）、三只电流表 1.15 A、`.contactor[data-km="KM1"]` 为 `energized=true`、`.motor` 为 `forward`、`.ammeter-readout` 全为 `1.15 A`；松开 SB1 后经 13NO-14NO 自锁保持；按住 SB2（常闭 1-2）→ KM1 释放、电机停转、电流表归零、DOM 同步为 `false / stopped`；松开 SB2 不自行重启；运行中点击 `.fr-stop` → FR 脱扣（`dataset.frState = tripped`）、KM1 释放、电机停转、电流表归零、`warnings = []`；脱扣状态下按 SB1 无法启动；点击 `.fr-reset` → 复位（`normal`）；复位后 SB1 可重新启动并自锁、SB2 可正常停止。
- **第 5 节 检查与撤销 / 重做（12 项）**：标准接线 100 分通过（拓扑 80 + 线色 20、`errors = []`、`stats` 全 0），自动切到检查页签并展示「拓扑 80/80」「线色 20/20」「未发现拓扑或线色错误」；在导线清单选中 `SB2:2 → SB1:3`（控制线黑）→ 改红（L3）后立即生效、旧检查结果清空、`undoDepth = 1`、导线清单提示「与规范不符」；复检 94 分未通过（拓扑 80 / 线色 14、`stats.color = 1`），错误文本为「第 24 根导线 SB2:2 → SB1:3 用了【红 (L3)】，应使用【黑 (控制线)】。」并渲染 1 条 `.error-item.err-color`；撤销按钮 → 重做按钮 → Ctrl+Z → Ctrl+Y 四个往返各断言导线颜色与 `undoDepth / redoDepth`。
- **第 6 节 清空与参考接线虚线（3 项）**：清空按钮弹二次确认框，取消后 34 根不变；确认后导线 / 路由 / 撤销重做 / 检查结果 / 选中导线清空，科目 / 模式 / QF1 合闸状态不变；参考接线开关显示 34 根 `.ref-wire` / `.ref-core`（`stroke-dasharray="7 6"`、`aria-pressed="true"`），不参与仿真与路由，再次点击隐藏。
- **第 7 节 其余四科切换（2 项）**：循环切换 K31-01 / K31-02 / K31-03 / K31-05，每科都是独立空接线区、`fault = null`、页签回到任务说明、器件复位安全断电（QF1 分闸、KM1 / KM2 释放、FR 正常且整定 2.5 A、SB1 / SB2 / SB3 弹起、S1 / S2 在 1 位、S3 闭合）、参考虚线关闭、撤销重做清空，并对每科做参考路由几何校验；切回 K31-04 仍为空接线、器件复位、参考路由仍为 34 根。
- **第 8 节 学习模式导入 / 导出 / 持久化（15 项）**：准备（K31-04 已自动接好 34 根）→ 4 类非法文件（`version: 2` / 未知端子 `NOPE:1` / 线色 `pink` / 非 JSON `{ not json`）均被拒绝并保持 34 根不变，toast 以「导入失败：」开头并说明具体原因与「现有接线未改动。」；合法文件（4 根、其中 1 组反向重复端子对）在目标科目已有 34 根时弹「导入并替换接线？」确认框，正文含科目名、「3 根导线」、「1 组重复端子对将被合并」、「34 根导线」；确认后去重合并为 3 根并替换原接线、应用文件 `wireColor = control`、清空历史与旧检查、toast「已导入 3 根导线（已合并 1 组重复端子对），原接线已被替换」，导入后路由几何校验通过；目标科目 K31-05 为空的文件（`wireColor = L1`、1 根）自动切换科目、无需确认、直接替换为 1 根并提示「已导入 1 根导线，原接线已被替换」，换科后器件复位安全断电、导入后路由几何校验通过；导出生成 `electrician-sim-k31-05.json`（`blob:` 链接、1 根导线）并提示「已导出 1 根导线为 JSON 文件」，JSON 负载含 `app / version / taskId / mode / wireColor / wires[{from,to,color}]`；localStorage `electrician-sim:v1:state` 写入 `version / mode / taskId / wireColor / wiresByTask（K31-05 1 根、K31-04 保留 3 根）/ examWiresByTask / examSessions / nextId`；新建 iframe 重载后恢复学习模式、K31-05、1 根导线与线色，器件从安全断电状态开始，K31-05 页签选中、`app[data-mode="learning"]`、`learningWireCounts` 与各科一致。
- **第 9 节 考场模式（21 项）**：学习模式 K31-04 保留 3 根导入 + 手动 1 根（`PWR:L1 → QF1:L1`）= 4 根 → 切考场：独立考场接线桶从 0 开始、学习 4 根保留、限时 3000 秒、每场检查 1 次、未交卷未锁定、`undo / redo = 0`、参考虚线关闭、`refRoutes()` 为 0；`btn-ref / btn-auto / btn-import / btn-export` 全部禁用，导入 / 导出按钮 title 含「考场模式已禁用导入 / 导出接线」；任务面板含「考场规则」、无「接线要点」，诊断面板含「不提供实时教学诊断」；悬停端子 tooltip 保持隐藏；PE 回线场景（`PWR:L1→KM1:A1` + `PWR:PE→KM1:A2`，均 L3 色）未交卷 `fault = null`、`warnings = []`、`refRoutes()` 为 0、诊断面板不出现「PE 被当作回线」；再接 `PWR:L2–PWR:L3` 短路：未交卷 `fault` 仅 `{label:'短路跳闸', trip:'QF1'}` 两键、QF1 分闸、`warnings = []`、`refRoutes()` 为 0；红圈 ≥ 1、横幅与 `.fault-label` 仅显示「短路跳闸」不泄露端子 / 导线；删除短接线后故障 / 红圈 / 横幅消失，仅剩 2 根；第 1 次检查：0 分未通过、`detailsLocked = true`、`errors = []`、`duplicateWires = []`、`checkExpanded = false`、无 `.error-item / .error-list / [data-check-toggle]`、`checksUsed = 1`；摘要含「扣分项：缺失 30 处 · 多余 2 处 · 重复并联 0 根 · 错色 2 根」「明细已锁定」「剩余 0/1 次」且不出现具体端子；第 2 次点击被拒：toast「本场「检查接线」机会已用完（每场 1 次）：请继续自行排查接线，然后直接「交卷」查看最终评分与错误明细」，`checksUsed` 仍为 1、仍无明细；交卷：`submitted / locked / manual`、`app[data-exam-state="submitted"]`、交卷按钮 `display:none`、重新开始按钮 `display:flex`、计时器带 `is-exam is-submitted`；检查结果自动解锁并展开：`checkExpanded = true`、`check.final = true`、`reason = manual`、`detailsLocked = false`、0 分、34 条错误、34 个 `.error-item`、`[data-check-toggle]` 文案「收起明细」；面板含「已交卷」「错误端子明细已解锁」与扣分项统计；诊断解锁：`fault = null`、`warnings` 恢复 1 条 `pe-return`（`comp = KM1`、`voltage = 0`、`rated = null`、消息含「PE 被当作回线（严禁）」）、`refRoutes()` 恢复 34 根；交卷后 `api.toggleQF('QF1')` 与端子点击被拦截（QF1 仍分闸、导线不变、无起点、toast 含「已交卷：画布与器件已锁定」与「重新开始」）；点击重新开始：`mode = exam`、`active / !submitted / !locked`、`checksUsed = 0`、`remainingSec` 回到 3000、考场接线清空为 0、学习桶 4 根保留、历史清空、`check = null`、`data-exam-state = active`；重考后接 `PWR:L1–PWR:L2` 短路未交卷仍只给中性摘要且 `warnings = []`、`refRoutes()` 为 0；交卷后 `fault` 恢复完整定位：`label = 相间短路`、`trip = QF1`、消息含「PWR:L1 → PWR:L2」「L1 相线」「L2 相线」「QF1 已跳闸并弹回 OFF」、`wireIds = [lastWireId]`；检查 0 分未通过、`final = true`、`detailsLocked = false`、`errors` 含 `type = short`、1 个 `.error-item.err-short`、`[data-check-toggle]` 存在、`refRoutes()` 为 34 根。

### 2.2 几何校验 helper 与导出测试适配

- `uitest.html` 的 `gridPolyline()` / `validateGeometry()` 与 `router.js` 的 `_gridPolyline()` / `_gridSteps()` 完全同口径：按 `route.from / to` 对应端子与 `points[1] / points[length-2]` 求 24px 引出点（clamp 在 8px 边距内），只登记 A→…→B 纯栅格 8px 单位边；板宽高按当前科目动态传入（K31-04 为 2000×1728，K31-01/02/03 为 2000×1480，K31-05 为 2000×1536），不写死旧版 1760×1000。
- **两点直线**：端子到端子共线、`points.length < 3` 的导线与 `router._gridPolyline()` 一样返回 `null`（不登记占用、不产生共边），helper 对这类直线**跳过**，不计 `badStub`。K31-04 的 34 根参考线中有 10 根属于这种直线（`FU1:2→KM1:L1` 等主回路短直线），修正前被误计为 `badStub = 10`。
- **共边断言**：K31-04 / K31-02 / K31-03 / K31-05 参考路由与 K31-04 当前路由均为 0 共边；**K31-01 参考路由实测放行 ≤ 1 段**——`ref-k31-01-5`（QF1:T1→QF3:L）与 `ref-k31-01-6`（QF1:T1→QF4:L）在 QF1:T1 引出口下方（x=448，y 392→400）共用 1 段 8px 边，是冻结版 `router.js` 参考线快照的真实结果，按约束不改路由算法，仅对该科设 `maxShared = 1` 并在断言标题与 detail 中写明。
- **导出不触发真实下载**：点击 `#btn-export` 前临时覆盖 iframe 的 `HTMLAnchorElement.prototype.click`（只记录 `href / download`，不真正点击）与 `URL.createObjectURL`（记录 Blob 后照常返回 `blob:` URL），读取 Blob 文本后立即还原原型，避免 headless 虚拟时钟因真实下载而暂停（上一轮临时探针曾因此 180s 超时）。

### 2.3 保留段与测试结构

- 保留原手机端专项 [32]–[42]、[43] GPU 降载 / 舞台常驻样式、[44]–[46] 断点切换、[47]–[52] 考场 UI 闭环、[53]–[60] 考场防作弊闭环共 29 项，内容与断言不改，编号整体后移 32 位为 **[92]–[120]**。
- 桌面段使用 `#stage` iframe（1680×1080）并在段末 `frame.remove()`；持久化重载使用独立 `frame2` 并用后移除；`check()` 仍只在失败时记录 detail；保留 3 处异常兜底（`测试流程异常` / `手机端专项异常` / `断点切换/考场 UI 回归异常`）。总项数 60 → **120**。

### 2.4 静态资源版本串与 importmap（`index.html`）

- `style.css?v=2.6`、`<script type="module" src="./app.js?v=2.6">`。
- 新增 `<script type="importmap">`（位于 `app.js` 模块脚本之前），用相对 URL key 把 14 个核心模块映射到 `?v=2.6`：`./components.js`、`./layouts.js`、`./extra-layouts.js`、`./router.js`、`./sim-engine.js`、`./tasks.js`、`./ref-schematics.js`、`./ref-kit.js`、`./ref-k3101.js`～`./ref-k3105.js`、`./exam-session.js` 各映射到 `./<同名>.js?v=2.6`。
- 零侵入：各 JS 内部 `import` 路径保持原样；后续升级只需同步 `index.html` 的 3 处版本号（CSS、入口模块、importmap 14 条）与文档版本号。importmap 随 `uitest.html` 全部 iframe 实际加载验证通过（`__elecSim` 就绪、全部用例照常运行）。

### 2.5 文档同步与临时文件清理

- `SPEC.md` 升级 v2.6（版本头、§1 静态资源版本化 / importmap、§10 `index.html` / `uitest.html` 职责、§11 自检口径 120 项与几何校验 / K31-01 共边说明）；`REPORT.md` 更新为本文件（新增 §2，原 v2.5 / v2.3 / 历史基线章节顺延为 §3–§9，清理过期的 60 项 / 49 通过 / 11 失败 / 旧三科遗留表述）。
- 删除本轮临时探针 `_probe_v26.html` 与几何诊断用 `_probe_geo.html`；临时 runner / 脚本均位于系统临时目录，不入库。

### 2.6 测试与实测结果

> 环境：本机无 Node / npm / bun；Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless 经本机 `python -m http.server 8791`（`--bind 127.0.0.1`，加载 `electrician-sim/`）读取页面结果 JSON；控制台检查使用 `--enable-logging=stderr` 抓取 `CONSOLE` 行，并用故意输出 `console.error / console.warn` 的 sanity 页面确认该抓取方式有效。未执行 `node --check`，所有改动的 JS / HTML 均由 Chrome 实际加载执行。

- `selftest.html`：实测 `total=246 passed=246 failed=0`（与 v2.5 持平，本轮未增删用例）。
- `uitest.html`：实测 `total=120 passed=120 failed=0`（桌面段 [01]–[91] 91 项 + 保留段 [92]–[120] 29 项）；0 失败、0 异常中断。
- 控制台：`index.html`、`selftest.html`、`uitest.html` 三页均为 **0 条 console 输出（0 error / 0 warning）**。
- 单页耗时（Chrome headless，本机）：`selftest.html` 约 3 秒；`uitest.html` 约 1–2 分钟（含 91 项桌面交互、导入轮询、两处 iframe 新建与多次路由重建）。
## 3. v2.5 历史修复（仍然有效；Part A 手机端外层容器常驻 GPU transform 3 项 + Part B 控制台泄题面脱敏 2 项）

背景：v2.4 的手机手势虽然手势期间不再改 `viewBox`，但仍把 `transform` 写在 `#board` 上（临时 `will-change`、起手加抬手删），抬手后又清空 `transform` 再重写 `viewBox`，每帧除 rAF 外还并行挂着 `setTimeout(16)` 兜底，并调用 `updateZoomLabel()` 等，拖动手感仍有起手 / 抬手顿挫，「回到起点」按钮的显隐在手势中也按旧视口计算；另外 Muse 复核指出 2 处控制台泄题面：考场未交卷时 `getState().fault / sim.warnings` 暴露故障文案与定位导线，`refRoutes()` 可直接读出参考接线路由。本轮按 A-1～A-3、B-4～B-5 全部闭合。

### 3.1 A-1：手机端画布变换升级为外层 `#canvas-stage` 常驻 GPU transform

- `index.html`：`<div class="canvas-inner" id="canvas-stage">`。
- `style.css` 移动媒体查询：`.canvas-scroll { position: relative; … }`；`.canvas-inner` 改为 `position:absolute; left:0; top:0; display:block; transform-origin:0 0; will-change:transform; contain:layout style paint`（**常驻**，不随手势增删）；移除 `.canvas-frame.is-gesturing #board { will-change: transform; }`（`#board` 自身不再加 `will-change`），保留 `.is-gesturing` 下暂停 `.wire-glow / .pending-ring / .fault-ring` 动画。
- `app.js`：新增 `stageEl = $('canvas-stage')`、`mobileStageScale(z)`、`mobileStageTransform(z, cx, cy)`。手机端 `#board` 始终保持 `viewBox = '0 0 ' + BOARD.width + ' ' + BOARD.height` 与固定像素尺寸（不随手势或提交变化）；stage 由 JS 按 `BOARD.width × BOARD.height` 写内联 px 宽高，`#board` 宽高 100% 使 1 画板单位 = 1px。`renderBoardView()` 手机端只在 width / height / transform 字符串变化时写入 `stageEl.style`（否则零写入），transform 为 `translate3d(fw/2 - s*cx, fh/2 - s*cy, 0) scale(s)`，`s = fw * z / base.w`（与 `boardScale()` / `terminalInViewport()` 同构）；桌面端保持原 `viewBox` 方案，切回桌面时清空 stage 的 `transform / width / height` 并恢复 `viewBox`。
- 手势预览与提交：`gesturePreview` 增加 `labelZ`（上次写缩放标签时的倍率）与 `mode`（待处理通道 `'raf' | 'timer'`，flush 后清空）；新增 `gesturePreviewStageTransform(gp)`：`sAbs = scale0 * s`、`txAbs = fw/2 + tx - sAbs*cx0`、`tyAbs = fh/2 + ty - sAbs*cy0`；`applyGesturePreviewFrame()` 只写 stage transform（相等不写）；`commitGesturePreview()` 仍按 `z1 = clamp(z0*s)`、`sEff = z1/z0`、`cx1 = cx0 - tx/(scale0*sEff)`、`cy1 = cy0 - ty/(scale0*sEff)` 提交 `boardView`，然后由 `renderBoardView()` 重写同一条等价 stage transform——**不清空 transform、不重绘 viewBox**，只移除 `.is-gesturing`。`clientToBoard()` 走 `boardEl.getScreenCTM().inverse()`，自动包含 stage 的 CSS transform，点击 / 端子命中零偏移。

### 3.2 A-2：前台手势只用 rAF，隐藏页面才用 16ms 定时器兜底

- `scheduleGesturePreviewFrame()`：`document.hidden` 为假（前台可见）时只挂 `requestAnimationFrame(flushGesturePreviewFrame)`，不再同时挂 `setTimeout(16)`；仅 `document.hidden === true`（或环境无 rAF）时挂 16ms `setTimeout` 兜底；同一帧内多次 `pointermove` 合并为一次写入；`flushGesturePreviewFrame()` 清 `mode`。

### 3.3 A-3：帧内零冗余写入、缩放标签 1% 节流、预览态刷新「回到起点」

- `applyGesturePreviewFrame()` 每帧只写 stage 的 `transform`；纯平移帧不调用 `updateZoomLabel()`；缩放百分比仅在 `|zCur - labelZ| / labelZ > 1%` 时更新（抬手提交时由 `renderBoardView()` 无条件写入最终值）。
- `terminalScreenInfo(id)`：手势中按 `c + gp.fw/2 + gp.tx + scale0*gp.s*(t.x - gp.cx0)` 推算端子屏幕位置（与 stage transform 等价），静止按 `frameRect.left/top + fw/2 + s*(x - cx)`；`terminalInViewport()` 与 `refreshMobileCtxBack()` 均基于它；帧尾调用 `refreshMobileCtxBack()`，仅在按钮 hidden 状态变化时写 DOM，保证「回到起点」（`#m-ctx-back`）显隐使用最新 `(tx, ty, s)`。

### 3.4 B-4：考场未交卷 `getState().fault / sim.warnings` 脱敏

- `getState()` 复用未交卷锁定条件 `checkDetailsLocked = isExam() && !examSession.submitted`：锁定时 `fault` 仅返回 `{ label, trip }`（`label = state.fault.trip ? '短路跳闸' : '接线故障'`，清空 `message / wireIds / kinds / wirePairs / comps / terminals` 等定位与类型字段），`sim.warnings` 恒返回 `[]`；交卷后或学习模式恢复完整 `fault` 与 `warnings`（`{ type, comp, voltage, rated, message }`）。

### 3.5 B-5：考场未交卷 `refRoutes()` 返回空

- `__elecSim.refRoutes()` 开头 `if (isExam() && !examSession.submitted) return [];`；学习模式与考场交卷后恢复正常返回（`{ id, points, fallback, from, to }`）。

### 3.6 接口与文档

- `__elecSim.gesturePreview()` 现在返回 `active, gesturing, tx, ty, s, z, scheduler, pendingRaf, pendingTimer, transform, stageTransform, boardTransform, willChange, viewBox`；`boardView()` 增加 `mobile` 与 `stageTransform`；`refRoutes()` 文档化未交卷返回 `[]`。
- `SPEC.md` / `REPORT.md` 升级 v2.5。

### 3.7 测试与实测结果

> 编号说明：本节保留 v2.5 当时的 `uitest.html` 编号；保留用例在 v2.6 中整体后移 32 位（[41] / [42] / [43] 现为 [101] / [102] / [103]，[44]–[46] 现为 [104]–[106]，[47]–[52] 现为 [107]–[112]，[53]–[60] 现为 [113]–[120]），断言内容未改。

> 环境：本机无 Node / npm / bun；Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless 经本机 `python -m http.server 8791` 加载页面，读取结果 JSON（临时 runner / 详情脚本位于系统临时目录，不入库）。未执行 `node --check` 与 `.mjs` 离线脚本；所有改动 JS 均由 Chrome 实际加载执行。

- `selftest.html`：实测 `total=246 passed=246 failed=0`（v2.4 基线 240 项 + v2.5 新增 6 项，均为 §8.13 异步 iframe 用例：学习 `refRoutes()` 非空 / 考场未交卷 `refRoutes()` 为空且 `pe-return` warning 脱敏为 `[]` / 交卷后恢复；相间短路未交卷 `fault` 仅 `{label:'短路跳闸', trip}` 且 `sim.warnings === []`、`refRoutes() === []`，交卷后恢复完整诊断；零地混接未交卷 `fault` 仅 `{label:'接线故障', trip:null}`，交卷后恢复真实 `label / message / wireIds`）。
- `uitest.html`：v2.5 当时为 60 项（49 通过 / 11 历史失败），失败均为尚未重写的桌面遗留段；v2.6 已把该段整体重写为 K31-04 五科口径，现为 **120/120 全绿**（见 §2.6），原 [32]–[60] 保留用例编号顺延为 [92]–[120]、内容不变。
- 测试适配：headless iframe 中 rAF 不可靠，`uitest.html` 在手机 iframe 内把 `requestAnimationFrame / cancelAnimationFrame` 改为 16ms 定时驱动，仍走应用真实 rAF 代码路径（不触碰应用 `document.hidden` 分支）；Chrome 把 `contain: layout style paint` 的计算值序列化为简写 `content`，断言用 `mContainOk()` 同时接受 `content` 或三词齐全。
- `[41]` 实跑：390×844 视口、`scale0=0.7`、`z=3.589743589743589`；从 `PWR:L1` 起点向上平移 `panDy=-566`（`fh=708`），`preview1: tx=0, ty=-471.67`、`transform = translate3d(-141px, -179.27px, 0px) scale(0.7)`，`sched1: scheduler='raf', pendingRaf=true, pendingTimer=false`，`boardTransform=''`，`viewBox` 恒为 `0 0 2000 1728`，`MutationObserver` 记录 `viewBox` 变更 0 次；抬手后 `cx/cy` 提交为 `(480, 761.8095)` 与公式值一致，stage transform 保持为 `translate3d(-141px, -179.27px, 0px) scale(0.7)`；「回到起点」序列 `[隐藏, 手势中显示, 抬手后显示, 重新对准后隐藏]`；重新对准 `PWR:L1` 后 `clientToBoard` 得 `(480.000008, 87.999988)`（真值 `(480, 88)`），`hitTest` 最近候选为 `PWR:L1`（距离 0）；stage 计算样式在平移前 / 手势中 / 抬手后均 `will-change: transform`、`contain: content`、`transform-origin: 0px 0px`。
- `[42]` 实跑：`z0=3.589743589743589` 捏合预览至 `z=6`（上限）、`s=1.6714`、`transform = translate3d(-266.38px, 272.41px, 0px) scale(1.17)`，`pinchSched: scheduler='raf', pendingRaf=true, pendingTimer=false`；双指松一指后预览保持、`z` 提交前不变；抬手后 `z=6`、`cx/cy = (394.3384, 69.7338)` 与按 `base.x0/y0/x1/y1` 钳制后的公式值一致、缩放标签 `600%`、`viewBox` 变更 0 次。
- `[43]` 实跑：`.wire-glow` 与 `#layer-components` 的 `filter` 均为 `none`，`.top-shell` 的 `backdrop-filter` 为 `none`；`#canvas-stage` 在静止 / `.is-gesturing` 中 / 移除后 `will-change` 恒为 `transform`、`contain` 计算值为 `content`、`transform-origin: 0px 0px`；`#board` `will-change` 恒为 `auto`；`pending-ring` 的 `animation-play-state` 为 `running → paused → running`；`viewBox` 变更 0 次。
- v2.4 历史基线：`selftest` 240/240（`uitest` 当时为 60 项旧口径，已在 v2.6 重写为 120 项全过），详见 §3.8。

### 3.8 v2.4 历史修复摘要（上一轮，仍然有效）

- **A-1 跨科作废**：任一科存在活跃或已交卷考场会话时，切学习先弹确认框；确认后遍历全部 `TASKS` 结束并移除每一科的 `examSessions`、清空全部 `examWiresByTask` 与考场撤销 / 重做栈，学习桶与学习历史保留。
- **A-2 禁导出 + `storage` 同步**：考场模式禁用导出（按钮置灰 + `exportWires` 入口拦截 + `__elecSim.exportData()` 走同一入口）；监听 `storage` 事件同步其他标签页写入，稳定键比较避免事件回环。
- **A-3 `getState().check` 脱敏 + `deadlineAt` 钳制**：未交卷时 `check.errors / duplicateWires` 为空且 `detailsLocked = true`；`tickExam / restoreExamSession` 把 `deadlineAt` 钳制在不超过 `startedAt + durationSec*1000`，刷新载入被改到远未来的截止时间时钳回并写回。
- **A-4 防作弊边界**：文档明示纯前端防作弊只防普通 UI 操作与脚本调用绕过，不防清空 / 手改 `localStorage`、改系统时间、换浏览器 / 设备。
- **B-5 / B-6 手机手势预览与 GPU 降载（v2.5 已升级为外层 stage）**：v2.4 在 `#board` 上做临时 transform 与 `will-change`、rAF + 16ms 双通道、抬手清 transform 并重绘 `viewBox`；关闭 `.wire-glow` / 器件 `filter` 与浮层 `backdrop-filter`、`.is-gesturing` 暂停脉冲 / 故障环动画的降载规则继续有效。
- **B-7 测试与文档**：`selftest` 240 项、`uitest` 当时 60 项（v2.6 起为 120 项）；[41][42] 首次改为 GPU 预览口径、新增 [43] GPU 降载计算样式。

## 4. v2.3 历史修复（上一轮，仍然有效；堵死考场 5 条作弊绕过路径）

背景：v2.2 的考场防试错闭环仍留有 5 条绕过路径——切学习/重考可保留接线、考场可导入外部接线、切科即重置会话、刷新即重置会话与次数、`uitest` 旧断言仍按「交卷前可看明细」写。本轮按 P0×4 + P1×1 全部闭合。

### 4.1 P0-1：切模式与重考不再泄露接线

- **学习 / 考场独立接线桶**：新增 `state.examWiresByTask`（考场）与既有 `state.wiresByTask`（学习）并存；`currentBucket()` 按模式取桶，`currentWires()` 读当前桶。撤销/重做栈改按 `模式:科目`（`histKey()` / `undoStack()` / `redoStack()`）分开存储，两模式 × 五科各自独立。
- **学习 → 考场**：考场直接使用独立桶，首次进入时 `resetExamBucket(taskId)` 清空本科考场桶与考场栈后再 `startExam`，因此考场从 0 根开始——既不继承学习接线，也不清空学习接线；一键自动接好与导入只写学习桶。
- **考场 → 学习（先确认后作废）**：`setMode('learning')` 在考场模式（进行中或已交卷）一律改为 `openVoidExamConfirm()`：危险确认框「作废本场考试并切回学习模式？」，正文说明该科会话、倒计时、已用检查次数、交卷结果/锁定态与本科考场接线、撤销/重做历史全部清除；取消则原样保持。确认走 `voidExamAndGoLearning()`：`endExam` 结束会话、`examSessions.delete(taskId)`、`resetExamBucket(taskId)` 清空本科考场接线与两栈，再 `applyMode('learning')`。其他科的休眠会话不受影响。`applyMode()` 统一负责清旧提示、释放按下按钮、重绑当前科会话、切换计时、重算/仿真、过期自动交卷、`saveState()` 与按 `timing` 给出对应 toast。
- **重新开始 / 重考清空接线**：`retakeExam()` 改为先 `resetExamBucket(taskId)` 清空本科考场桶与两栈、清 `checkResult / checkExpanded`、`resetDevices()`，再 `startExam()` 新场并 `recomputeRoutes / runSimulation / updateTimerDisplay / saveState`，toast「已重新开始：当前科目接线与撤销历史已清空…从零重考」。`btnRetake.title`、任务面板考场规则与 `modeHint.title` 同步为新口径。

### 4.2 P0-2：考场禁用导入

- `renderModeUI()` 设 `btnImport.disabled = exam`，`title` 为「考场模式已禁用导入接线」。
- `handleImportFile()` 开头新增 `if (isExam()) { toast('考场模式已禁用导入接线', 'warn', 2800); return; }`（读取文件前同步拦截，防文件选择 / 拖放 / 脚本绕过）；`applyImport()` 开头改为 `if (isExam() || examLockedNow()) return;`，合法导入仅写学习桶并清 `learning:taskId` 两栈（不触碰考场历史）。

### 4.3 P0-3：分科考场会话（`examSessions[taskId]`）

- `examSessions` 为 `Map(taskId → session)`，每科记录 `deadlineAt`（绝对截止时间戳）、`checksUsed`、`submitted`、`submitReason`、`startedAt`、`submittedAt`、`remainingSec` 等；`let examSession` 始终指向当前科会话，`bindExamSession()` 在切科 / 切模式 / 恢复后重新绑定；`getExamSession(taskId)` 惰性创建。
- `activateExamSession()`：本科已有活跃 / 已交卷会话 → 按 `deadlineAt` 恢复（返回 `restored` / `expired`）；无会话 → 清空本科考场桶并新开一场（`started`）。`switchTask()` 取消「已交卷不能切科」拦截：离开前先 `tickExam` 同步本科 `remainingSec`，切入后按 `timing` 恢复目标科剩余倒计时、已用检查次数、考场接线与交卷锁定态；已交卷科切走后不阻塞其他科作答，切回仍保持锁定。恢复已交卷会话时 `syncCheckForLockedSession()` 按当前考场接线重算 `checkWiring` 并设 `checkExpanded = true`。
- `examLockedNow()` 改为 `isExam() && examSessionLocked(examSession)`（学习模式不受其他科休眠会话影响）；`examSnapshot()` 提供当前科只读快照（学习模式报告未激活 / 0）；`getState().exam`、`examState()` 改用快照，`check.final / reason` 仅在考场模式取值。

### 4.4 P0-4：考场会话持久化到 localStorage

- `exam-session.js` 新增 `serializeExamSession(session, now)`（未激活返回 null；未交卷按 `deadlineAt - now` 现算 `remainingSec`；已交卷保留冻结的 `remainingSec / submitReason / submittedAt`，timeout 强制 0 秒；`checksUsed` clamp 0..1）与 `restoreExamSession(saved, { taskId, minutes, now })`（非法返回 null；未交卷 `remainingSec = clamp(ceil((deadlineAt - now) / 1000), 0, durationSec)`，过期时由调用方按 `tickExam(now).expired` 立即 `submitExam('timeout')`；已交卷保留 `remainingSec / submitReason / submittedAt`）。
- `saveState()` payload 新增 `examWiresByTask` 与 `examSessions: serializeExamSessions()`；`hydrateState()` 恢复两桶（共用 `usedIds`，`maxSuffix` 同时扫描两桶）与各科会话（`restoreExamSession(saved, { taskId, minutes: examMinutesOf(t), now })`，无效则空会话），末尾 `bindExamSession()`。
- `init()`：`beginTimingForMode()` 恢复或新开本科会话 → `startTimer()` → 重算 / 仿真 → 若 `bootTiming === 'expired'` 立即 `submitExam('timeout')` → `saveState()`。
- 写入时机：`applyMode`、`switchTask`、`submitExam`（含手动交卷前先 `tickExam` 同步剩余秒数）、`runCheck`（消耗检查次数后）、`examAdvanceClock` 均持久化。只有「重新开始」覆盖本科持久化会话并清空本科考场接线，或确认「作废并切回学习」删除该科持久化会话与考场接线。

### 4.5 P1：更新过时测试并新增防作弊断言

- `uitest.html`：
  - 旧考场断言（旧「考场模式检查后存在查看明细按钮、点击才展开、可收起」）同步为新口径：交卷前无 `.error-list / .error-item / [data-check-toggle]`，面板含「明细已锁定」与「剩余 0/1 次」；第 2 次检查被拒（机会已用完）且仍无明细、无按钮。旧「考场模式：进入后…禁用」补断言导入按钮置灰并提示「禁用导入」；旧流程中「考场切回学习」补确认框两段断言（先弹确认、确认后会话作废并清空考场桶与撤销栈）。
  - [42] 手机端双指捏合：旧断言依赖「切考场后继承学习接线 1 根」，改为学习→考场独立接线桶口径（考场 0 根、学习桶仍 1 根）。
  - [46]–[51] 考场 UI 闭环：沿用新口径；[50]「重新开始」改为断言清空本科考场接线 1→0、撤销/重做栈 0、按钮 `btn-undo / btn-clear` 禁用、检查 `0/1`、倒计时回满、旧评分清空、合闸恢复可操作、学习桶仍 1 根；[51] 重考后重新接 1 根线再 `examAdvanceClock(2000)` 验证超时自动交卷。
  - 新增 [52]–[59] 考场防作弊闭环：学习→考场独立桶；导入按钮置灰 + `#import-file` change 与 `applyImport` 双重拦截；切 K31-05 开独立新场（2100 秒 / 0 次 / 0 根；v2.3 当时口径，现 K31-05 为 50 分钟 = 3000 秒）再切回 K31-04 恢复 `checksUsed=1`、`deadlineAt` 不变、剩余秒数缩短、接线 1 根、未交卷，并已写入 localStorage `examSessions / examWiresByTask`；交卷锁定不串科；切学习先弹确认（取消保持 / 确认作废清会话与持久化、考场接线清空、学习接线与 1 步撤销历史保留、导入按钮恢复可用）；作废后重进考场开新场。
- `selftest.html`：import 增加 `serializeExamSession / restoreExamSession`；新增 §8.12 持久化纯逻辑 10 项与 §8.13 异步 iframe（真实加载 `index.html`）防作弊 DOM 实测 24 项；发布逻辑改为同步 + 异步用例全部完成后统一写 `#out` 与 `window.__TEST_RESULT__`，异步段结束恢复运行前的 localStorage 状态。
- `SPEC.md` 升级 v2.3（§1 持久化 / 不持久化、§4 双模式考场规则、§8 接口、§9 数据模型、§10 文件表、§11 自检口径）；`REPORT.md` 更新为本文件。

## 5. v2.3 历史自检与实测结果（历史基线；v2.6 实测见 §2.6，v2.5 实测见 §3.7，v2.4 历史摘要见 §3.8）

> 环境说明：本机无 Node / npm / bun，全部浏览器验证使用 Chrome（`C:\Program Files\Google\Chrome\Application\chrome.exe`）headless：`--headless=new --virtual-time-budget=N --dump-dom` 加载 `selftest.html` / `uitest.html` / 临时探针页（经本机 `python -m http.server 8791` 静态服务），读取结果 JSON。因此本轮未执行 `node --check` 与 `.mjs` 离线回归脚本；所有改动 JS 均由 Chrome 实际加载执行。

### 5.1 `selftest.html`：221/221 通过（v2.3 基线）

- 实测输出：`total=221 passed=221 failed=0`。
- 组成：v2.2 基线 187 项 + 本轮新增 34 项：
  - **§8.12 考场会话持久化纯逻辑（10 项）**：未激活序列化为 null；未交卷按 `deadlineAt - now` 现算 `remainingSec`（61 秒后 = 1739）并保留 `deadlineAt / checksUsed`；已交卷保留冻结的 `remainingSec / submitReason / submittedAt`；恢复未交卷按 `deadlineAt - now` 重算 `remainingSec`、`checksUsed` 越界 clamp 1、未过期；`checksUsed` 负值 clamp 0 且 `remainingSec` 不超过规定时长；过期未交卷 `remainingSec = 0` 且 `tickExam(now).expired === true`；恢复已交卷保持 `submitted / locked / remainingSec=77 / manual / submittedAt`、`tickExam` 不再改动；已交卷 timeout 强制 `remainingSec = 0`；非法输入（null / undefined / {} / deadlineAt 0 / 'abc' / -5）返回 null；K31-04 与 K31-05 恢复后的分科会话互不影响。
  - **§8.13 异步 iframe 防作弊 DOM 实测（24 项）**：学习模式先接 1 根 → 切考场后考场 0 根、无历史、学习桶仍 1 根；导入按钮置灰 + 标题；考场接线进入考场桶；检查后 `checksUsed=1`、明细锁定（无错误明细、无按钮、面板含「明细已锁定」）；`#import-file` change 被 `handleImportFile` 拦截并 toast「考场模式已禁用导入接线」、原接线不变；`importData`（`applyImport`）同样被拦截；`examAdvanceClock(100)` 后切 K31-05 新场（2100 秒 / 0 次 / 0 根、独立 `deadlineAt`；v2.3 当时口径）；切回 K31-04 原样恢复 `checksUsed=1`、`deadlineAt` 不变、`remainingSec < 1800`（v2.3 当时口径）、接线 1 根、未交卷；K31-04 交卷（`manual / locked / final / data-exam-state=submitted / btn-submit 禁用`）；K31-05 仍可作答与合闸（锁定不串科）；切回已交卷 K31-04 恢复锁定（check 重算并解锁、合闸被拦截、计时器 `is-submitted`）；持久化写入检查（`examSessions` 两科 `deadlineAt / checksUsed / submitted / submitReason` 与 `examWiresByTask`、`wiresByTask`）；刷新重载（移除旧 iframe 新建）后仍为考场 / K31-05、未交卷、剩余秒数按 `deadlineAt - now` 恢复（与刷新前差 ≤ 3 秒）、`deadlineAt` 不变；刷新后切 K31-04 恢复已交卷锁定；构造已过 `deadlineAt` 且未交卷的持久化状态刷新后立即自动超时交卷（`submitted / timeout / locked / remainingSec=0 / checksUsed=1`、计时器 `00:00` 且 `is-submitted`、`check.final / reason=timeout`、明细展开含「超时自动交卷」、toast「考试时间到，已自动交卷」、立即持久化、合闸被拦截）；`retakeExam()` 清空 2 根考场接线与撤销/重做栈、清旧评分、重置会话（0 次、倒计时回满、可合闸）、持久化同步重置、学习桶仍 1 根；切学习先弹确认框（提示作废与清空）、取消后原样保持；确认后回学习模式、会话结束并从持久化清除、考场桶与撤销栈清空、学习接线保留、导入按钮恢复可用；已交卷后切学习同样先确认、确认后解除锁定；作废后重进考场开启全新一场。

### 5.2 `uitest.html`：v2.3 基线（历史记录）

- v2.3 当时 `uitest.html` 为 59 项（48 通过 / 11 失败）：失败均为尚未重写的桌面遗留用例（旧三科画布与旧文案），通过项由手机端专项 [32]–[42]、断点切换、考场 UI 闭环与考场防作弊闭环组成。
- 该桌面遗留段已在 v2.6 整体重写为 K31-04 五科口径（[01]–[91]），保留用例编号顺延为 [92]–[120]，当前共 **120 项全部通过**；v2.3 的逐项失败清单不再保留，历史结论以本节文字为准（详见 §2 与 §2.6）。

### 5.3 临时集成探针：30/30 通过（已删除，不提交）

- 探针 `_probe_ac.html` 放在 `electrician-sim/` 下临时运行，真实加载 `index.html`（可见 iframe，`__elecSim` + DOM 交互），覆盖 A1–A6（学习/考场独立桶、导入按钮与双重入口拦截）、B1–B8（分科会话、切科再切回恢复 `checksUsed / deadlineAt`、已交卷锁定不串科）、C1–C6（localStorage 写入、刷新恢复、过期自动超时交卷并锁定）、D1–D3（重新开始清线清栈且不影响学习桶）、E1–E7（切学习确认框取消/作废、已交卷切学习确认、作废后重进）。运行后已删除，不随仓库提交。
- 实测输出：`total=30 passed=30 failed=0`。

### 5.4 离线回归与历史基线（未在 v2.4 / v2.5 / v2.6 重跑，作为基线留存）

- `.mjs` 离线回归（`func-check` 65/65、`data-check` 5 科 clean / 100 分、`smoke1/2/3`）与 `node --check` 为 v2.1/v2.2 基线数据，本轮环境无 Node 未重跑；`exam-session.js` 在 v2.3 当时除新增的两个持久化纯函数外逻辑未改，由 `selftest.html` 全量 221 项覆盖（v2.4 的 `deadlineAt` 钳制改动见 §3.8，由 246 项全量覆盖）。
- v2.2 的过压烧毁态（§8.10 3 项）、手机端同步修复、断点切换回归等结论仍然有效，相关用例继续通过。

## 6. 既有功能摘要（v2.3 及更早，保持不变）

- **考场防试错闭环（v2.2）**：五科 `examMinutes`（20/30/30/30/35，v2.2 当时口径；v2.6 当前为 30/45/45/50/50，见 §1 与 [SPEC.md](SPEC.md)）倒计时与归零自动交卷；每场仅 1 次检查机会；交卷前只给分数与扣分统计、明细不进 DOM 且无「查看明细」按钮；交卷即评分并解锁明细；交卷后画布与器件只读（`blockIfExamLocked()` 拦截接线/删线/撤销/清空/一键接好/导入/合闸/开关/按钮/FR/改色）；`#btn-submit / #btn-retake`、手机槽位与 `#app[data-exam-state]`；计时器四态与 `role="timer"`。
- **220V 负载过压烧毁（v2.2）**：`sim-engine.js` 对误加 380V 的单相负载置 `burned / overvoltage`、`lit / live = false` 并优先给出「过压烧毁：…」消息；`app.js / style.css` 渲染 `data-burned` 与考场中性横幅 `.fault-banner.is-warn`。
- **手机端同步（v2.2）**：`syncMobileLayout()` 搬迁后立即 `renderMobileCtx / renderMobileBadges`；跨断点统一 `syncBoardView(true)`（进手机回工作倍率，离手机复位 100%）。
- **v2.1 及更早**：画布缩放平移、侧栏折叠、考场防泄题（`.train-only-hint` 隐藏、中性区名、非跳闸故障中性横幅与检查前不落红圈）、N-PE 检测、K31-05 双吸合竞态、电压等级与 PE 回线诊断、线色加权、重复并联、严格上下文、Toast 队列优先级与去重、参考原理图页签与灯箱。

## 7. 文件清单（v2.6 本轮改动）

| 文件 | 改动 |
| --- | --- |
| `index.html` | `style.css?v=2.6`、`<script type="module" src="./app.js?v=2.6">`；新增 `<script type="importmap">`，把 14 个核心模块（`components / layouts / extra-layouts / router / sim-engine / tasks / ref-schematics / ref-kit / ref-k3101`～`ref-k3105 / exam-session`）映射到 `./<模块>.js?v=2.6`；其余结构不变 |
| `uitest.html` | 前半段旧桌面段整体替换为 K31-04 五科口径的 9 节 91 项（[01]–[91]）；保留的原 29 项内容与断言不变、编号后移 32 位为 [92]–[120]，总 **120 项**；`gridPolyline / validateGeometry / validateCurrentRoutes / validateRefRoutes` 与 `router.js` 同口径（两点直线跳过、按当前科目动态传入 `board.width / height`、K31-01 参考路由共边上限 1）；导出测试临时拦截 `<a download>` 点击与 `createObjectURL` 捕获文件名 / Blob 负载后还原 |
| `SPEC.md` | 升级 v2.6：版本头、§1 静态资源版本化与 importmap、§10 `index.html` / `uitest.html` 职责、§11 自检口径 120 项与几何校验 / K31-01 共边 / 导出测试说明，清理 60 项 / 49 通过 / 11 失败 / 旧三科遗留等过期表述 |
| `REPORT.md` | 更新为 v2.6 验收报告（新增 §2 本轮改动，历史章节顺延为 §3–§9，同步文件清单、提交记录与遗留项） |

本轮不涉及：`sim-engine.js`、`router.js`、`tasks.js`、`layouts.js`、`extra-layouts.js`、`components.js`、`exam-session.js`、`ref-*.js`、`style.css`、`app.js`、`selftest.html`、`.gitignore`。临时探针 `_probe_v26.html`、`_probe_geo.html` 已删除、不入库。
## 8. 提交记录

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
| `877980e` | v2.5：Part A 手机端画布变换升级为外层 `#canvas-stage` 常驻 GPU transform——`#board` 固定完整 viewBox 与像素尺寸不再在手机端改 viewBox，平移 / 缩放 / 抬手只写 stage transform、抬手保留 transform 提交、桌面保持 viewBox 并清 stage；前台仅 rAF 单通道（仅 `document.hidden` 时 16ms 定时器兜底）、每帧只写 transform、纯平移不更新缩放标签（>1% 才更新）、预览态按最新 `(tx, ty, s)` 刷新「回到起点」显隐；Part B 控制台泄题面脱敏——考场未交卷 `getState().fault` 仅中性摘要 `{label, trip}`、`sim.warnings` 为 `[]`、`refRoutes()` 返回 `[]`，交卷后 / 学习模式恢复；`selftest` 246/246、`uitest` 60 项 49 过 11 历史败（0 新失败）；同步 `SPEC.md` / `REPORT.md` 至 v2.5 |
| 本次提交 | v2.6：轻量化收口——① `uitest.html` 旧桌面段整体重写为 K31-04 五科 v2.5 口径 9 节 91 项（初始渲染、接线 / 短路 / 删线、自动接好 34 根与线色 / 几何校验、SB1 自锁 / SB2 停止 / FR 脱扣复位闭环、100 分与错色 94 分 / 撤销重做、清空与参考虚线、四科切换与参考路由、导入导出与持久化重载、考场独立桶 / 脱敏 / 检查锁定 / 交卷解锁 / 重新开始），保留 29 项内容不变、编号顺延为 [92]–[120]，总 120 项；② `index.html` 静态资源加 `?v=2.6` 版本串并以 importmap 映射 14 个核心模块（各 JS 的 `import` 路径不改）；③ 同步 `SPEC.md` / `REPORT.md` 至 v2.6，删除临时探针；`selftest` 246/246、`uitest` 120/120、三页控制台 0 error / 0 warning；不改动 `sim-engine.js` / `router.js` / `tasks.js` / 手机 GPU 手势架构 |

## 9. 遗留项与已知限制

- **`uitest.html` 桌面段已重写（v2.6）**：旧三科桌面遗留用例已整体移除，现桌面段 [01]–[91] 为 K31-04 五科口径，保留用例 [92]–[120] 内容不变，共 120 项全部通过，可作为当前验收依据。已知口径说明：① 几何校验 helper 与冻结版 `router.js` 一致，两点直线不登记占用、K31-01 参考路由实测放行 ≤ 1 段共边（见 §2.2）；② 导出用例拦截 `<a download>` 点击以免 headless 虚拟时钟被真实下载暂停，验证的是文件名、Blob 负载与提示，不是浏览器落盘行为；③ 桌面段 iframe 在段末移除、持久化重载 iframe 用后移除，测试之间仍共享同一 localStorage，重载用例只断言恢复后的模式 / 科目 / 导线 / 线色与器件安全复位。
- **防作弊边界（A-4，重要）**：v2.4 的跨科作废、禁导出、未交卷 `getState().check` 脱敏、`deadlineAt` 钳制、`storage` 跨标签页同步，以及 v2.5 的未交卷 `getState().fault / sim.warnings` 脱敏与 `refRoutes()` 返回空，目标都是「防止普通 UI 操作与脚本调用绕过」；本应用纯前端、没有任何后端校验，**不防**清空或手改 `localStorage`（清空全部站点数据后重进即全新一场）、修改本机系统时间或更换浏览器 / 设备等本机级绕过，离线成绩不具备可信背书。上述脱敏只约束默认接口返回，不等于对评分 / 参考数据加密，也不阻止直接阅读页面脚本与 DOM。
- **时钟基准**：考场截止时间以 `Date.now()` 绝对时间为准。`deadlineAt` 钳制只把截止时间限制在 `[startedAt, startedAt + durationSec*1000]` 内并保证单次剩余秒数不超过规定时长，未引入单调时钟 / 服务端时间，因此修改本机系统时间仍可能让倒计时变慢或延后超时触发。
- **过压烧毁的界面复现**：与 v2.2 相同，内置 5 科布局无法在界面里自然制造 220V 负载承受 380V 的场景；引擎状态与文案由 `selftest.html` §8.10 覆盖，`data-burned` 渲染路径与过压中性横幅未做端到端 DOM 实测。
- **浏览器自动化环境**：无 Node，`node --check` 与 `.mjs` 离线回归脚本本轮未重跑（见 §5.4）；iframe 尺寸切换类用例通过直接派发 `resize` 事件驱动；手势预览用例在 headless 虚拟时间下由测试把 iframe 内的 `requestAnimationFrame` 改为 16ms 定时驱动（应用代码前台只用 rAF，仅 `document.hidden` 时用定时器兜底，该隐藏分支未做自动化覆盖）；`contain: layout style paint` 在 Chrome 计算样式中序列化为 `content`。
- **手机端手势 / 性能**：仅验证到 390×844 模拟视口内的 PointerEvent 状态机、stage transform 与计算样式，**未在真机 / 低端手机上实测帧率或掉帧，是否达到真 60 / 120 FPS 未经实测**；外层 `#canvas-stage` 常驻 GPU transform（手势全程不重绘 `viewBox`）+ 前台 rAF 单通道 + 关闭滤镜 / 毛玻璃 + 手势暂停动画属于按原理降载，实际提升幅度需真机确认。软键盘、安全区与系统手势冲突同样未在真机验证。
- **`jpg/` 与 `artifacts/`**：`artifacts/` 已被忽略不入库；`jpg/` 为早期素材，未纳入本轮改动，提交时不要误加。
- **K31-05 竞态复现**：真正双吸合竞态需“QF1 断开时同时按住 SB1+SB2、再合 QF1”；顺序按压属于正常互锁，不报竞态。
- **其他设计行为**：考场非跳闸故障红圈检查前不显示；≤1100px 单列布局下普通滚轮用于页面滚动，画布缩放需 Ctrl + 滚轮 / 捏合或工具栏按钮；页面加载、切科目、切模式时器件复位到安全断电状态。