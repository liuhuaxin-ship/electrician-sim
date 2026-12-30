# 高压电工实操台 · 规格书（SPEC）

> 本文件是项目的最高约束。后续任何实现、修改与自检均以本文件为准。
> 版本：2.6（轻量化收口：`uitest.html` 桌面段按五科 v2.5 口径全量重写 + 静态资源版本串与 importmap + 文档同步）｜ 更新日期：2026-12-30 ｜ 目标：纯前端、零构建、离线可运行（通过静态 HTTP 服务访问）。

## 1. 产品边界与运行形态

- 目录：`electrician-sim/`，从零实现，不引入框架、打包器、CDN、外部字体、联网接口。
- 技术：HTML5 + CSS3 + 原生 ES Modules JavaScript。浏览器需支持 ES2020（Chrome/Edge 90+）。
- 启动：在 `electrician-sim/` 目录启动任意静态 HTTP 服务（如 `python -m http.server 8000` 或仓库自带启动脚本），访问 `index.html`。不要直接双击 `index.html`（`file://` 下浏览器会拦截 ESM 模块）。
- 静态资源版本化（v2.6）：`index.html` 以查询串 `?v=2.6` 引用 `style.css` 与 `app.js`（`<script type="module" src="./app.js?v=2.6">`），并用 `<script type="importmap">` 把 14 个核心模块（`components` / `layouts` / `extra-layouts` / `router` / `sim-engine` / `tasks` / `ref-schematics` / `ref-kit` / `ref-k3101`～`ref-k3105` / `exam-session`）统一映射到 `./<模块>.js?v=2.6`；各 JS 文件内部的 `import` 路径保持原样不改（零侵入）。后续升级版本只需同步 `index.html` 的 3 处版本号（`style.css`、`app.js`、importmap 14 条）与本文档版本号。
- 声音：全程静音，不添加任何音效、语音或 `AudioContext`。
- 持久化：接线（按科目分开保存；学习模式 `wiresByTask` 与考场模式 `examWiresByTask` 为两个独立接线桶）、当前科目、当前模式、当前线色、参考接线开关、右侧面板收起状态，以及分科考场会话 `examSessions`（每科 `durationSec / startedAt / deadlineAt`（绝对截止时间戳）` / remainingSec / checksUsed / submitted / submittedAt / submitReason`）保存在 `localStorage`，键名 `electrician-sim:v1:state`；导出/导入使用 JSON 文件（导入仅学习模式可用）。
- 不持久化：器件机械/电气状态（QF1–QF5、KM1/KM2、SB1–SB3、FR、S1–S3 等）、检查评分结果与错误明细、撤销/重做栈、学习模式正计时。页面加载、切换科目、切换模式时器件一律复位到安全断电状态（断路器分闸、接触器释放、按钮弹起、FR 正常），学习模式计时清零。考场会话按科目持久化：刷新后按 `deadlineAt - Date.now()` 恢复该科剩余时间、已用检查次数与交卷锁定态（已交卷会话的评分明细按当前考场接线重算 `checkWiring` 并解锁明细）；若已过 `deadlineAt` 且未交卷，进入时立即 `submitExam('timeout')` 自动交卷锁定。只有「重新开始」（清空本科接线与会话后重开）或确认「全部作废并切回学习」（清空所有科目的未结束考场会话与考场接线）才清除持久化考场会话与考场接线。

## 2. 科目清单（5 科）

| 编号 | 名称 | 布局类型 | 画布 | 元件 | 端子 | 参考导线 |
| --- | --- | --- | --- | --- | --- | --- |
| K31-01 | 低压配电箱安装接线 | distribution | 2000×1480 | 9 | 24 | 13 |
| K31-02 | 单相电能表带照明电路的接线 | lighting | 2000×1480 | 12 | 38 | 21 |
| K31-03 | 三相异步电动机单向连续运转（带点动）控制电路的接线 | motor | 2000×1480 | 10 | 56 | 28 |
| K31-04 | 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线 | motor | 2000×1728 | 15 | 69 | 34 |
| K31-05 | 三相异步电动机正反转运行电路的接线 | motor | 2000×1536 | 11 | 64 | 38 |

说明：K31-04 / K31-05 收紧了顶部与底部垂直留白（画布高度分别由 1760→1728、1600→1536），并设置 `fitCrop: { top: 32, bottom: 8 }`，默认「适配一屏」按去除上下留白后的可见内容区取景，比例更大；其余科目尺寸不变。

考场限时（各科 `examMinutes`，单位分钟）：K31-01 = 20、K31-02 = 30、K31-03 = 30、K31-04 = 30、K31-05 = 35。进入考场或考场内切换科目时按该科 `examMinutes × 60` 秒开启倒计时。

各科目标题、副标题、难度、参考用时、任务摘要、接线步骤、要点口诀、线色规则、操作说明均定义在 `tasks.js` 的 `TASKS` 中，界面直接读取，不在 `app.js` 重复维护文案。

### 2.1 各科固定接线口径（不得回退）

- **K31-01**：单相三线 L/N/PE 进线；零排 N 与地排 PE 严格分开；SPD 分别接 QF1 出线 L 母线、零排 N、地排 PE；QF4/QF5 为 1P 只进 L；QF2/QF3 出线不接负载。
- **K31-02**：KWH 的 1-2 为电流线圈串在 L、3-4 为电压线圈接 N；QF2 为 2P 漏保，XS 的 PE 端直接取电源 PWR:PE；S3 单控日光灯管（镇流器到灯管两根黑色锡焊线）；S1/S2 双控灯泡，与原图一致（COM 进/出、L1–L1、L2–L2 两根联络线）。
- **K31-03**：控制回路取 L1/L2 两相 380V；SB2 为复合按钮（常闭 1-2 串自锁、常开 3-4 与 SB1 并联）；自锁支路三根导线并联到 KM1:A1；SB1 常闭 1-2 按图注“互锁线 不接”，画布上以灰显提示，不接出导线。
- **K31-04**：主回路经 TA1–TA3 一次侧；TA 二次侧 S1/S2 分别接电流表 A1–A3 的 1/2 端，全部黑色线，二次侧严禁开路；SB1 常闭 1-2 不接。
- **K31-05**：无按钮联锁（SB1、SB2 只用常开 3-4，SB3 用常闭 1-2）；仅 KM1/KM2 常闭 21-22 互锁；KM1、KM2 进线相序相同，KM2 出线换相（T1→FR:L3、T3→FR:L1）；KM2 出线换相线按出线端所带电源相色。

## 3. 视觉与布局

- 浅色、清爽的考试台面板：浅灰纯色底板（`#eef1f4` 附近）+ 极淡 8px 路由栅格。
- 所有元件按 `layouts.js` / `extra-layouts.js` / `components.js` 的固定坐标落位在导轨上，**不可拖动**，不提供拖拽逻辑。用户只做两件事：点端子接线、点按钮/拨柄/复位键。
- 每个科目的布局自带 `board.width/height`、元件、端子表与网格；SVG 视图 `#board` 按科目布局缩放适配。
- **画布缩放与平移**（桌面端只改 `#board` 的 `viewBox`；手机端 `#board` 固定完整 `viewBox` 与固定像素尺寸，平移 / 缩放全部施加在外层 `#canvas-stage`（`.canvas-inner`）的常驻 GPU `transform` 上。两种方案都不挪动任何 SVG 节点，端子命中仍由浏览器按 SVG 用户坐标系换算（`clientToBoard()` 走 `getScreenCTM().inverse()`），缩放/平移后点击 0 偏移）：
  - 滚轮以光标为中心缩放，范围 0.8×～2.5×（相对「适配一屏」基准），步进倍率 1.25；工具栏提供 `−` / 当前比例 `100%` / `＋` / 「适配一屏」按钮，到达上下限时对应按钮禁用；键盘 `+` / `-` / `0` 等效。
  - 平移：中键拖拽、右键拖拽、空格 + 左键拖拽；左键点端子接线不受影响，拖拽结束抑制一次 click，右键拖拽结束抑制一次 `contextmenu`（避免误删导线）。
  - ≤1100px 单列布局下普通滚轮留给页面滚动，仅 Ctrl + 滚轮 / 触控板捏合缩放画布。
  - **手机端外层舞台（`#canvas-stage`，v2.5）**：手机布局下 `#board` 始终保持固定完整的 `viewBox="0 0 W H"`（W/H 为科目 `board.width/height`）与固定像素尺寸，不再在手机端修改 `viewBox`。外层 `.canvas-inner` 带 `id="canvas-stage"`，移动媒体查询内 `position:absolute; left:0; top:0; transform-origin:0 0; will-change:transform; contain:layout style paint`（**常驻**，不随手势起手 / 抬手增删）；JS 按 `BOARD.width × BOARD.height` 写其内联像素宽高，`#board` 宽高 100% 使 1 画板单位 = 1px。`renderBoardView()` 手机端只在属性 / 样式字符串变化时写 stage 的 `width/height/transform`（否则零写入；`viewBox` 全程 0 次变更），公式：`s = fw * z / base.w`（与 `boardScale()` 同构）、`transform: translate3d(fw/2 - s*cx, fh/2 - s*cy, 0) scale(s)`（fw/fh 为画布帧尺寸）。静止、单指平移、双指捏合与抬手都只更新该 stage 的 `transform`；抬手时 `commitGesturePreview()` 把累计位移与倍率一次性提交进 `boardView`（`z1 = clamp(z0 * s)`、`sEff = z1 / z0`、`cx1 = cx0 - tx / (scale0 * sEff)`、`cy1 = cy0 - ty / (scale0 * sEff)`，手机端再按内容区钳制取景中心），随后 `renderBoardView()` 重写同一条等价 stage transform（不清空、不重绘 `viewBox`），只移除 `.is-gesturing`。桌面端保持原 `viewBox` 方案；切回桌面时清空 stage 的 `transform / width / height` 并恢复 `viewBox`。
  - **手机端手势预览合帧（v2.5）**：`gesturePreview` 保存 `{ active, z0, cx0, cy0, scale0, fw, fh, cx, cy, tx, ty, s, labelZ, raf, timer, mode }`（`T(q) = s*q + t`，q 相对画布帧中心）。`scheduleGesturePreviewFrame()` 在 `!document.hidden` 时**只用 `requestAnimationFrame`**（不同时挂 `setTimeout(16)`）；仅 `document.hidden === true`（或环境无 rAF）时用 `setTimeout(…, 16)` 兜底；同一帧内多次 `pointermove` 合并为一次写入。每帧回调只写 stage `transform`（`gesturePreviewStageTransform()`：`sAbs = scale0 * s`、`txAbs = fw/2 + tx - sAbs*cx0`、`tyAbs = fh/2 + ty - sAbs*cy0`）；纯平移帧不调用 `updateZoomLabel()`，缩放百分比仅在倍率相对上次标签变化 > 1%（`labelZ`）时更新，抬手提交时由 `renderBoardView()` 无条件更新。帧尾调用 `refreshMobileCtxBack()`，按最新 `(tx, ty, s)` 推算起点端子是否在视口内（`terminalScreenInfo()` 预览中为 `c + t + s*scale0*(x - cx0)`，静止为 `fw/2 + s*(x - cx)`），仅在「回到起点」按钮显隐变化时写 DOM。
  - `boardScale()` 与 `terminalInViewport()` 走缓存的画布帧尺寸纯计算，`renderBoardView()` 路径内不调用 `getScreenCTM()` / `getBoundingClientRect()`。桌面滚轮 / 拖拽与工具栏缩放、`zoomAt / panBy` 仍直接走 `zoomBoardAt` / `panBoardByPx`。
  - **手机端 GPU 降载**：手机媒体查询内关闭导线 `.wire-glow` 与器件层 `filter`（带电发光保留半透明宽描边），关闭顶栏、情境条、拇指条、抽屉、弹窗、灯箱的 `backdrop-filter` 并改用高不透明度纯色；`#canvas-stage` 常驻 `will-change: transform` 与 `contain: layout style paint`（`#board` 自身不再加 `will-change`），手势期间 `.is-gesturing` 只暂停 `.wire .wire-glow`（`livePulse`）/ `.pending-ring` / `.fault-ring` 动画，抬手恢复。
- **右侧面板折叠**：面板顶部有折叠按钮（`#btn-side-collapse`），收起后显示竖向展开轨（`#btn-side-expand`）；折叠状态下网格列为 `minmax(0, 1fr) 32px`，画布占满剩余宽度；收起状态持久化，`ResizeObserver` 监听画布尺寸变化并按新宽度重算基准视口，保持当前缩放倍率与取景中心。
- **导线层级与对比度**：每根导线按 `wire-casing` → `wire-glow`（仅带电时）→ `wire-core` 顺序绘制，光晕位于护套之上、芯线之下且 `pointer-events:none`；护套宽 5.6（选中态 6.8）。
- **响应式断点**：
  - ≤1320px：允许工具栏换行（`.canvas-toolbar { flex-wrap: wrap }`），操作按钮不再被裁切；
  - ≤1100px：单列布局，Toast 容器改为 `position: fixed` 贴视口底部（左右 10px、bottom 10px），故障横幅回到文档流；
  - ≤860px：进入窄屏布局，顶栏计时器（`.timer-chip`）必须保持可见（`display:flex`），不得被隐藏或覆盖；
  - ≤560px：状态栏折行、隐藏右侧分隔符，Toast 贴底 8px；不得出现横向溢出。
- 右侧边栏为页签结构：**任务说明 / 实时诊断 / 检查结果 / 导线清单 / 参考图纸**。

## 4. 双模式

- **学习模式（learning）**：可使用参考虚线、一键自动接好、查看参考图纸页签与灯箱；检查结果明细直接展开。
- **考场模式（exam）**：
  - 禁用参考接线虚线、参考图纸页签、一键自动接好与「导入」：切到考场时自动隐藏参考层；`#btn-import` 置灰并提示「考场模式已禁用导入接线」，`handleImportFile()` 与 `applyImport()` 入口均拦截（防止文件选择、拖放或脚本调用把外部接线导入考场）。
  - **分科考场会话**：按 `taskId` 维护 `examSessions[taskId]`，记录 `deadlineAt`（绝对截止时间戳）、`checksUsed`、`submitted`、`submitReason` 等（会话逻辑在纯函数模块 `exam-session.js`，时间由调用方传入）。首次进入某科考场（或该科会话已作废/被重开覆盖后）才按该科 `examMinutes` 开启新一场倒计时；考场内切换科目不清空会话——切回原科原样恢复剩余倒计时（恒按 `deadlineAt - Date.now()` 计算，离场时间照常流逝）、已用检查次数、考场接线与已交卷锁定态；已交卷的科目切走不阻塞其他科作答。
  - **限时与自动交卷**：倒计时归零自动交卷：`remainingSec = 0`、`submitReason = 'timeout'`，其余行为与手动交卷一致；刷新、切入或切科时若发现该科已过 `deadlineAt` 且未交卷，同样立即自动交卷锁定。
  - **检查次数限制**：每场仅 1 次（`EXAM_CHECK_LIMIT = 1`）。第 1 次「检查接线」计分并消耗次数；之后再次点击被拒，toast 提示检查机会已用完，不再计分也不改变结果。改线只清空检查结果，**不回退已用次数**。
  - **交卷前不显示错误明细**：点击「检查接线」后只显示分数、是否通过、分项统计（缺失/多余、重复并联、错色、零地混接等计数）、扣分项与摘要；**不显示逐条错误明细与具体标准答案端子列表，也不提供「查看明细」按钮**，面板固定显示「明细已锁定 · 交卷前不显示错误端子明细；本场检查机会剩余 n/1 次，交卷后自动解锁明细供复盘」。
  - 检查后一旦修改任何接线，检查结果立即清空（面板回到未检查状态，仍不显示明细），需重新检查（但次数已上限）；若检查结果依赖的导线签名已变化（防御性兜底），同样锁定并提示“检查后接线已改动，明细已重新锁定”。
  - **交卷即评分并解锁明细**：顶栏「交卷」（`#btn-submit`，手机端在情境条或「更多」菜单）手动交卷；若交卷时没有未过期的检查结果，自动执行一次评分（不消耗检查次数）。交卷后 `submitted = true`、面板标注「已交卷」，错误明细默认展开并出现「收起明细 / 查看明细」按钮，可自由折叠/展开复盘；超时交卷的说明文案为「超时自动交卷」。
  - **交卷后锁定**：交卷后画布与器件只读——点端子接线、删线、撤销/重做、清空、一键自动接好、导入、合/分闸、切换开关、按压按钮、复位 FR、切换线色全部被拦截并 toast 提示（切换科目仍允许，用于切换各科的独立考场会话；切回已交卷科目仍保持锁定）；只有「重新开始」（`#btn-retake`）能解锁该科。
  - **重新开始 / 重考**：清空当前科目的考场接线桶（`examWiresByTask[taskId]`）与考场撤销/重做栈，清空检查结果与展开态、复位器件到安全断电状态、检查次数清零、按当前科目重新开启一场倒计时并覆盖该科持久化会话（`data-exam-state = active`）——真正从零重考；学习模式接线在独立桶中不受影响。
  - **学习 / 考场独立接线桶**：`wiresByTask`（学习）与 `examWiresByTask`（考场）分开保存，撤销/重做栈也按 `模式:科目` 分开。学习→考场时考场从 0 根开始（不继承学习接线，也不覆盖学习接线）；一键自动接好、导入只写入学习桶；`getState().wireCounts` 为当前模式桶，`learningWireCounts / examWireCounts` 分别给出两桶计数。
  - **切回学习须确认作废（跨科）**：只要任一科目存在进行中或已交卷的考场会话（含休眠会话），点击学习模式就先弹出危险确认框「作废所有科目的考场会话并切回学习模式？」——正文明确「作废所有科目的未结束考场会话并清空考场接线」，并给出涉及科目数、各科接线根数与会话状态（存在已交卷会话时标注「已交卷」）。取消则原样保持；确认（「全部作废并切回学习」）后遍历全部科目：`endExam` 结束并移除每一科的 `examSessions`、清空全部 `examWiresByTask` 与考场撤销/重做栈、删除持久化中的会话记录与考场接线，再切到学习模式（`data-exam-state = off`，计时器复位为正计时）。学习接线桶与学习撤销历史不受影响；作废后重进任一科考场均为全新一场。
  - **禁用导出 + 出口拦截**：考场模式（进行中或已交卷）下导出按钮（`#btn-export`，与手机「更多」菜单共用同一节点）置灰并提示「考场模式已禁用导出接线」；`exportWires()` 入口同样拦截（toast 同样文案并返回 false），防止脚本或快捷键绕过按钮；回到学习模式后按钮恢复可用并还原提示。自动化接口 `exportData()` 直接走该入口以便验收。
  - **未交卷接口脱敏**：`getState().check` 在考场未交卷时为脱敏视图——保留 `score / stats / passed / summary` 等汇总字段，但 `errors` 与 `duplicateWires` 恒为空数组、`detailsLocked = true`；交卷后（`submitted = true`）解锁为真实明细且 `detailsLocked = false`。DOM 层面交卷前同样不渲染 `.error-item`。同一锁定状态（`isExam() && !examSession.submitted`）下还约束控制台泄题面（v2.5）：`getState().fault` 仅保留中性摘要 `{ label, trip }`——`trip` 非空时 `label = '短路跳闸'`，`trip === null` 时 `label = '接线故障'`，不含 `message / wireIds / kinds / wirePairs / comps / terminals` 等定位与故障类型字段；`getState().sim.warnings` 恒为 `[]`；`__elecSim.refRoutes()` 直接返回 `[]`。交卷后（`submitted = true`）或学习模式下：`fault` 恢复完整诊断（`label / message / wireIds / trip` 等全部字段）、`sim.warnings` 返回真实 `{ type, comp, voltage, rated, message }` 列表、`refRoutes()` 恢复参考接线路由数组（`{ id, points, fallback, from, to }`）。
  - **倒计时防篡改**：`tickExam()` 与 `restoreExamSession()` 均把 `deadlineAt` 钳制为不超过 `startedAt + durationSec × 1000`（非数也回退到该上限），`remainingSec` 用钳制后的截止时间按 now 现算且永不超过 `durationSec`；`tickExam` 的 `changed` 在发生钳制或剩余秒数变化时为 true，调用方据此刷新计时器 / 写回持久化。刷新载入被改到远未来的 `deadlineAt` 时会被钳回并写回 localStorage。
  - **跨标签页 storage 同步**：监听 `window` 的 `storage` 事件；同源其他标签页写入学习状态或变更考场会话后，本页重新载入该状态（作废本页原有考场态、同步模式 / 科目 / 线色 / 参考接线 / 接线桶，并 toast「检测到其他标签页写入」）；若对方把某科会话标为已交卷，本页立即同步锁定（交卷按钮禁用、合闸等操作被拦截、明细解锁）。写回采用稳定键比较（忽略随秒变化的 `remainingSec`），仅在实质字段变化时持久化，避免两个标签页互相回写形成事件回环；载入到无效 / 空数据时不反向写回，避免把对方的内容覆盖掉。
  - **防作弊边界（纯前端）**：以上规则的设计目标是防止普通 UI 操作与脚本调用绕过（如交卷前查看明细、从导出 / 导入夹带、单科切学习残留其他科会话、跨标签页保留旧考场态）；本应用没有任何后端校验，**不防**清空或手改 `localStorage`、修改本机系统时间、更换浏览器 / 设备等本机级绕过，也不对离线成绩做可信背书。
  - **计时器与按钮**：学习模式为正计时；考场为 mm:ss 倒计时，色态依次为 `.is-exam`（考试中，琥珀）→ `.is-warn`（剩余 ≤ 300 秒，橙并脉冲）→ `.is-danger`（剩余 ≤ 60 秒，红并快脉冲）→ `.is-submitted`（交卷后冻结为灰，与 `is-exam` 兼容共存）。`#app[data-exam-state]` 取 `off | active | submitted`，据此与 `data-mode="exam"` 共同控制「交卷 / 重新开始」按钮显隐；手机端竖屏两按钮迁入情境条槽位（`#m-slot-ctx`），横屏迁入「更多」菜单槽位（`#m-slot-more-submit` / `#m-slot-more-retake`）。
  - **画布防泄题**：五科区带标签的完整版（含走线顺序、元件清单等学习提示）与各科 `boardTitle` 的答案性副文本均归入 `.train-only-hint`，考场一律隐藏；考场只显示中性区名（如「主回路」「控制回路」「进线开关、电涌保护与分路开关」「零排 N / 地排 PE」）。「一键自动接好」在考场保持 `display: none`。
  - **故障通知防泄题**：考场中非跳闸类接线故障（零地混接等）的横幅固定为简短中性提示「接线故障：检测到接线故障，请自行排查后重新验证。」，toast 为通用文案「接线故障：请排查接线错误」；故障红圈在点击「检查接线」前不落点定位导线，点击检查后才出现；检查后再改线导致 `checkResult` 清空时红圈再次隐藏。短路跳闸属于器件机械反馈，照常标出并显示「短路跳闸…」。学习模式横幅、红圈与诊断显示带标签的详细消息（含「严禁零地混接」）。
  - 切换模式时 `setMode()` 先 `clearToasts()`，防止学习模式提示残留进考场。

## 5. 接线交互与自动布线

- 点击一个端子、再点击另一个端子即生成一根导线（使用当前选中的线色）；再次点击同一端子取消选择；点击导线可选中/删除；支持撤销/重做（按科目独立的历史栈）。
- 线色选择器提供主回路相色（L1 黄、L2 绿、L3 红）、N 淡蓝、PE 黄绿双色、黑色控制线等；默认线色按当前科目推荐。
- 自动布线（`router.js`）：8px 栅格正交路由，端子出线短桩、避让元件外壳、减少共边与交叉、交叉处上层导线带浅色底衬；参考导线全部由同一路由器计算并保证 0 fallback。
- 一键自动接好：学习模式专用，把当前科目标准参考导线与正确线色写入当前接线，清空该科目撤销/重做历史，完成后自动合上全部断路器通电演示。

## 6. 仿真引擎（`sim-engine.js`）

### 6.1 上下文与输入

- `resolveCtx(input)` 解析并严格校验布局上下文（接受布局对象或 `{ id }` 等），**缺少或无效时直接抛错**（`resolveCtx: 缺少或无效的布局上下文…拒绝回退默认科目`），不再存在默认科目回退。
- `simulate(devices, wires, options)` 必须通过 `options.layout` 或 `options.task` 提供上下文；未提供时由 `resolveCtx` 抛错。`getTask(id)`、`getLayout(id)` 遇到未知 id 同样抛错并列出可用项。
- 接线故障/拓扑比较类导出函数（`getPassiveLinks`、`getStaticLinks`、`buildStaticNetlist`、`comparePartitions`、`referenceWireSet` 等）均要求显式上下文。
- 导出的额定值常量：`COIL_RATED_VOLTAGE = 380`（接触器线圈）、`LOAD_RATED_VOLTAGE = 220`（单相负载）、`NPE_KIND = '零-地混接'`。

### 6.2 电路模型

- 控制回路按图取 L1/L2 两相 380V；线圈有效回路按 A1–A2 两端电位差判定，支持自锁、互锁、按钮常开/常闭、FR 95-96、复合按钮 SB2。
- 交流接触器：主触点与辅助触点随线圈状态联动；KM1/KM2 同时吸合时按互锁与竞态规则处理（见 6.4）。
- 负载与仪表：单相负载按 220V 额定评估；灯具（灯泡双控、日光灯管）、三孔插座、SPD、电流表（TA 二次侧）、电动机（三相齐全/缺相、正反转、转速、电流）均有对应输出。
- 断路器 QF1–QF5 机械独立；短路跳闸时断开对应断路器。

### 6.3 短路与 N-PE 故障检测

- `detectShorts` 同时做两类检测：
  - **组级短路**（`scope:'group'`）：不同相电源（L1/L2/L3）经导线/闭合触点被短接 → `shortCircuit:true`、`fault.trip` 为跳闸信息（跳开相关断路器），`fault.label` 为短路类标签。
  - **零-地混接 / 短接**（`scope:'npe'`，`kind: NPE_KIND`）：零排 N 与地排 PE 短接、插座/负载 N 与 PE 端子互换或短接、PE 被当作载流回线等 → `shortCircuit:true`，但 `fault.trip = null`（**不跳闸**），`fault.label = '零-地混接'`，消息含「严禁零地混接」及具体导线/端子。
- `buildShortResult`：仅零地混接时 `shortCircuit:true, tripped:[], race:null, warnings:[]`，诊断消息为危险级；短路跳闸时附跳闸清单。

### 6.4 双吸合竞态（K31-05 等）

- 两线圈在同一拍同时得电（如 QF1 断开时先同时按住 SB1+SB2，再合 QF1）时：
  - 互锁正常：按**先到优先**规则只允许 KM1 吸合，KM2 被 KM1 常闭 21-22 阻止；不跳闸；输出 `race = { winner:'KM1', blocked:['KM2'], message:'竞态提示：…' }`，并在诊断面板以 warn 级别显示竞态提示。
  - 互锁缺失或被旁路：无法阻止双吸合时，下一拍判定相间短路并跳闸。
  - 顺序按压（先按 SB1 再按 SB2）属于正常互锁过程，`race` 为 `null`，不报竞态。

### 6.5 电压等级与 PE 回线诊断（`evaluateDiagnostics` → `warnings`）

- 接触器线圈实际电压低于额定 380V（如 A1 误接 N、得到 220V L-N）→ `type:'undervoltage'`。
- 额定 220V 的单相负载实际承受电压高于 220V（如误接两相 380V）→ `type:'overvoltage'`，同时该负载置为**过压烧毁异常态**：`burned = true`、`overvoltage = true`，点亮/带电标志 `lit / live` 一律为 `false`（不再显示正常点亮）；涉及灯泡（`lamp` / 灯具 `lamps` 的 HL1/HL2）、镇流器与日光灯管（`ballast` / `tube`）、三孔插座（`socket`）、电涌保护器（`spd`）。消息构建器优先输出「过压烧毁：…」文案（说明额定 220V、实际电压与改接方法），不再落到「未点亮 / 未得电」误导分支，其后仍保留 `overvoltage` 警告条目。低于 220V 且不成正常回路时 → `type:'undervoltage'`。
- PE 保护线被当作载流回线使用（PE 与 N 混用、负载回线经 PE 返回且无 N 回路）→ `type:'pe-return'`，明确诊断。
- 两套诊断消息构建器（K31-04 专用与通用）末尾统一追加竞态提示与警告消息；界面 `msgClass` 将 `过压|严禁|混接` 归为 danger、`欠压|回线|竞态` 归为 warn。

### 6.6 `simulate` 输出结构（关键字段）

```js
{
  shortCircuit,          // boolean：短路或零-地混接
  tripped,               // 跳闸断路器 id 数组（纯零地混接为空）
  fault,                 // null | { label, message, terminals, wireIds, trip }
  race,                  // null | { winner, blocked, message }
  warnings,              // [{ comp, type, message, ... }] 电压等级/PE 回线诊断
  km: { KM1, KM2 }, motor, coils, lamps, meters, loads, nodePotentials, messages, ...
}
```

- `loads.lamp / tube / ballast / socket / spd` 等负载结果带 `voltage, type, burned, overvoltage, lit | live`；过压时 `burned/overvoltage` 为 `true`、`lit/live` 为 `false`（正常 L-N 220V 接线均为 `false`，不误报）。
- 渲染层：`app.js` 的 `renderDevices` 按仿真结果给对应器件元素写入 `data-burned="true"`（非烧毁时移除）；`style.css` 据此熄灭光晕并把灯罩/灯管/指示灯置为焦黑暗态。界面层 `state.overvoltage` 由 `sim.warnings` 中 `type === 'overvoltage'` 推导。

## 7. 评分与检查（`tasks.js` 的 `checkWiring`）

### 7.1 检查方式

- 静态检查：各断路器合闸、按钮松开、FR 未脱扣状态下仿真，先判短路 / 零地混接，再做纯导线网表分区比较（不把 QF/FR/按钮/KM 内部触点当借路边），最后逐根判线色与重复并联。
- 短路或零地混接：`score = 0`、`passed = false`；错误类型 `sim.fault.trip ? 'short' : 'npe'`，明细标签分别为「短路」「零地混接」。

### 7.2 拓扑分（满分 80）

- 对参考节点按用户导线分组：参考中应连通的一组被拆开 → **缺失连接**；用户把参考中不连通的组连到一起 → **多余连接**。
- **重复并联导线**：对用户导线做贪心去环（生成树），落在环上的导线即重复并联（同一对端子之间或经已有路径重复并联），每根扣 5 分，明细类型 `duplicate`、标签「重复并联」。
- `topologyScore = hasShort ? 0 : max(0, 80 − 5 × (缺失组数 + 多余组数 + 重复并联根数))`。
- `topologyCorrect = !hasShort && 缺失组数 === 0 && 多余组数 === 0 && 重复并联根数 === 0`。

### 7.3 线色分（满分 20，按正确接线完成度加权）

- `correctColoredRefs`：线色正确且该线色对应参考导线的条数（同一端子对存在多根不同线色时，只要包含正确线色即计该条参考线正确）。
- `colorErrors`：用户导线颜色 ≠ 期望颜色（按颜色规则逐根判断），标签「错色」。
- `colorScore = 空接线 ? 0 : clamp(round(20 × correctColoredRefs / refWireCount) − 5 × 错色根数, 0, 20)`。
- 效果：只接 1 根正确线只能拿到约 1 分（K31-04 为 `round(20×1/34)=1`），接满且全对才 20 分；接一半正确线约 10 分，再错色继续扣。
- `colorCorrect = 错色根数 === 0 && correctColoredRefs >= refWireCount`。

### 7.4 通过条件与返回

- `score = hasShort ? 0 : topologyScore + colorScore`；`passed = topologyCorrect && colorCorrect`（存在重复并联导线即不通过）。
- 返回字段：`score, topologyScore, colorScore, passed, topologyCorrect, colorCorrect, hasShort, missingGroups, extraGroups, duplicateWires, colorErrors, errors, summary, wireCount, correctColoredRefs, refWireCount, stats { missing, extra, duplicate, color }`。
- `summary` 按通过 / 短路 / 零地混接 / 未通过四类给出中文摘要；零地混接摘要明确「严禁零地混接」并提示恢复 N 与 PE 的正确接线。
- 重复并联只扣拓扑分并阻止通过，不等同于短路，不触发跳闸；界面在明细中以 `.err-duplicate`「重复并联」展示并提示可删除。

## 8. 界面状态与自动化接口

- `window.__elecSim` 暴露：`getState()`、`clickTerminal(id)`、`setColor(key)`、`setButton(id, pressed)`、`toggleQF(id)`、`runCheck()`、`submitExam(reason)`、`retakeExam()`、`examState()`、`examSessions()`（仅自动化：返回各科会话的 `active, submitted, checksUsed, checkLimit, remainingSec, deadlineAt, startedAt, submitReason, submittedAt`）、`importData(data)`（仅自动化：直接调用 `applyImport` 以验证考场防护）、`examAdvanceClock(sec)`（仅自动化：把当前科截止时间提前 sec 秒、立即走一次真实计时 tick 并持久化，验证倒计时归零自动交卷）、`task(id)`、`mode('learning'|'exam')`、`deleteWire(id)`、`autoWire()`、`confirmModal()`、`cancelModal()`、`modalOpen()`、`exportData()`（仅自动化：直接调用受考场拦截的导出入口，返回 boolean）、`gesturePreview()`（仅自动化：返回手机手势预览的 `active, gesturing, tx, ty, s, z, scheduler（'raf' | 'timer' | ''，表示待处理通道，flush 后清空）, pendingRaf, pendingTimer, transform, stageTransform, boardTransform, willChange, viewBox`）、`refRoutes()`（仅自动化：返回当前科参考接线路由；考场未交卷时返回 `[]`）、`hitTest(x, y)`、`focusBoardOnWire(id)`、`centerOnTerminal(id)`，以及画布/提示控制：`boardView()`（额外给出 `mobile` 与 `stageTransform`，`base` 额外给出 `x0, y0, x1, y1` 内容区边界）、`clientToBoard(x, y)`、`zoomAt(factor, clientX, clientY)`、`zoomCenter(factor)`、`resetView()`、`panBy(dx, dy)`、`setSideCollapsed(flag)`、`toast(message, type, duration)`、`clearToasts()`、`toastLog()`、`toastHistory()`，供自检与 UI 实测脚本使用。
- `getState()` 至少包含：`taskId, mode, sideTab, sideCollapsed, board { width, height }, wires, wireCounts（当前模式接线桶）, learningWireCounts, examWireCounts, routeCount, devices, sim { shortCircuit, tripped, race, warnings, km, motor, ... }, fault, check, checkExpanded, check.duplicateWires, check.correctColoredRefs, check.refWireCount, check.summary, check.final, check.reason, check.detailsLocked, overvoltage, exam { active, submitted, locked, taskId, durationSec, remainingSec, elapsedSec, checksUsed, checkLimit, submitReason, urgency }, undoDepth, redoDepth`。其中 `check.final` 表示该结果是交卷时的最终评分、`check.reason` 为 `manual | timeout`（仅考场模式取值）；`check.detailsLocked` 在考场未交卷时为 true（此时 `check.errors` 与 `check.duplicateWires` 脱敏为空数组），交卷后为 false；同一未交卷锁定态下 `sim.warnings` 恒为 `[]`、`fault` 仅返回 `{ label, trip }`（无 `message / wireIds` 等定位字段），交卷后或学习模式恢复完整诊断（v2.5）；`exam` 为当前科会话的只读快照（学习模式报告未激活、0 次、0 秒）；`exam.urgency` 为 `idle | normal | warn | danger`；`examState()` 返回同一组考场字段外加 `readOnly`。`undoDepth / redoDepth` 为当前 `模式:科目` 撤销/重做栈深度。
- **手机端布局判定**（`isMobileBoardLayout` / `syncMobileLayout`）：命中手机断点（窄屏或粗指针）时为 `portrait | landscape`，否则 `desktop`；跨越手机断点时统一调用 `syncBoardView(true)`——进入手机布局回到工作倍率，离开手机布局（含非粗指针横屏尺寸）复位为 100% 适配一屏。`onCanvasFrameResize`（ResizeObserver）与 `window resize` 都在 `info.breakpointChanged` 时复位；`syncMobileLayout` 完成搬迁后立即 `renderMobileCtx()` 与 `renderMobileBadges()`，保证桌面 resize 进手机竖屏时情境条导线计数即刻刷新。
- 故障横幅 `#fault-banner`：桌面端绝对定位于画布右上，`pointer-events: none`，**不再限制 max-height 或内部滚动**（完整展示长消息）；≤1100px 回到文档流。短路/零地混接时显示红色故障横幅；非跳闸故障用 amber 徽标「接线故障」，诊断面板 meta 注明「接线故障（零地混接等，不跳闸）」。考场中出现过压烧毁（`state.overvoltage`）且无 `state.fault` 时，显示中性现象级横幅（`.fault-banner.is-warn`）「过压烧毁：检测到过压烧毁异常，请排查电源接线。」，并在首次出现时 toast「检测到过压烧毁异常，请排查电源接线」；不点名具体器件与端子。
- Toast 队列规则（`toast()`）：最多同时显示 2 条（`TOAST_MAX = 2`），正在淡出的 `.is-leaving` 条目不占名额；同文案（`data-toast-msg`）仍在显示时去重并重置停留计时；同类型（info/success/warn/error）新提示替换旧提示；优先级 `info/success=1 < warn=2 < error=3`，超出上限时淘汰当前显示中「最低优先级里最旧」的一条，若新提示优先级低于栈内所有条目则直接丢弃新提示，保护 warn/error 不被低优先级顶掉。旧版独立的 `dismissToast` 已移除，统一由 `removeToast` 清理。
- 弹窗（一键自动接好确认等）具备 `role="dialog"`、`aria-modal` 与遮罩；toast 容器 `#toast-stack` 为 `aria-live="polite"`，≤1100px 固定贴视口底部。

## 9. 数据模型

- `localStorage['electrician-sim:v1:state']`：`{ version: 1, mode, taskId, wireColor, showRef, sideCollapsed, wiresByTask: { [taskId]: [{ id, from, to, color }] }, examWiresByTask: { [taskId]: [{ id, from, to, color }] }, examSessions: { [taskId]: { durationSec, startedAt, deadlineAt, remainingSec, checksUsed, submitted, submittedAt, submitReason } }, nextId }`；读取时做容错与字段校验（导线按合法端子过滤、两桶共用已用 id 集合避免重号；`examSessions` 经 `restoreExamSession` 校验，非法条目丢弃按无会话处理），无法识别的数据回退默认值。`examSessions` 仅收录进行中或已交卷的会话（未开始的科目不写入）。
- 导出 JSON：仅学习模式可用，包含当前科目接线与线色等；导入时校验结构后覆盖并刷新界面（写入学习桶并清空该科学习撤销/重做栈）。考场模式（进行中或已交卷）导出/导入按钮禁用，`exportWires` / `handleImportFile` / `applyImport` 入口一律拦截。
- 不持久化：器件状态、导线选中态、检查评分结果与展开态、撤销/重做栈（含考场栈）、过压异常态、学习模式正计时。分科考场会话（`deadlineAt` 绝对时间戳、`checksUsed`、`submitted`、`submitReason`）与考场接线桶 `examWiresByTask` 持久化，刷新后恢复；刷新恢复出的已交卷会话由当前考场接线重算评分并解锁明细。

## 10. 代码结构与职责

| 文件 | 职责 |
| --- | --- |
| `index.html` | 页面骨架：顶栏（模式/科目/计时器）、工具栏缩放控制条、SVG 画板与外层画布舞台 `#canvas-stage`（`.canvas-inner`，手机端承接常驻 transform）、右侧页签与折叠/展开按钮、弹窗、toast 容器。v2.6：`style.css?v=2.6`、`<script type="module" src="./app.js?v=2.6">`，以及 `<script type="importmap">` 将 14 个核心模块映射到 `?v=2.6`（位于 `app.js` 模块脚本之前） |
| `style.css` | 全部样式与响应式断点（缩放控制条、侧栏折叠、防泄题隐藏、导线层级、故障横幅、Toast 队列、1320/1100/860/560 断点）；移动媒体查询内 `#canvas-stage` 常驻 `transform-origin:0 0 / will-change:transform / contain:layout style paint`、关闭高开销滤镜与 `backdrop-filter`、`.is-gesturing` 仅暂停脉冲 / 故障环动画 |
| `app.js` | 状态管理、渲染（画板/面板/参考图纸灯箱）、交互事件、画布缩放平移、侧栏折叠、防泄题、故障横幅与红圈、Toast 队列、检查面板锁定逻辑、考场会话驱动（分科会话 `examSessions`、学习/考场独立接线桶、按 `模式:科目` 分开的撤销/重做栈、倒计时/自动交卷/检查次数/交卷锁定/重新开始清线/切科恢复/切学习确认作废/禁用导入/手机按钮搬迁）、考场会话与接线持久化、过压烧毁态与中性横幅、手机断点切换时的情境条同步与缩放复位、跨科作废全部会话、考场禁导出与入口拦截、未交卷 `getState().check` 脱敏、`storage` 跨标签页同步、手机手势预览（前台仅 rAF 单通道合帧、仅 `document.hidden` 时 16ms 定时器兜底；帧内只写外层 `#canvas-stage` 常驻 GPU transform、>1% 才更新缩放标签、按最新 `(tx, ty, s)` 刷新「回到起点」显隐；抬手保留 transform 提交平移且全程不改 `viewBox`）、`renderBoardView()` 手机端固定 viewBox 只写 stage / 桌面端恢复 viewBox 并清 stage、缓存画布尺寸纯计算、控制台泄题面脱敏（未交卷 `fault` 中性摘要 / `sim.warnings` 空 / `refRoutes()` 空）、`__elecSim` |
| `exam-session.js` | 纯函数考场会话状态机（无 DOM，时间由调用方传入）：`EXAM_CHECK_LIMIT = 1`、`EXAM_WARN_SECONDS = 300`、`EXAM_DANGER_SECONDS = 60`、`createExamSession`、`startExam`、`endExam`、`tickExam`、`examElapsed`、`examLocked`、`examCheckState`、`useExamCheck`、`submitExamSession`、`examUrgency`、`serializeExamSession`、`restoreExamSession`（持久化序列化/恢复） |
| `sim-engine.js` | 纯函数仿真引擎：上下文解析、网表/导通求解、短路与 N-PE 检测、竞态、电压诊断、过压烧毁状态与消息构建 |
| `tasks.js` | 5 科任务元数据（含 `examMinutes` 考场限时）、参考导线、颜色规则、`checkWiring` 评分 |
| `layouts.js` / `extra-layouts.js` / `components.js` | 各科元件布局与端子定义、`getLayout` |
| `router.js` | 8px 栅格正交自动布线 |
| `ref-schematics.js` / `ref-kit.js` / `ref-k3101.js`～`ref-k3105.js` | 5 科内嵌 SVG 参考原理图与灯箱数据 |
| `selftest.html` | 引擎 + 评分 + 考场会话状态机 + 过压烧毁 + 考场会话持久化（含 deadlineAt 钳制防篡改）+ 防作弊闭环 DOM 回归自检页（浏览器打开读取 `window.__TEST_RESULT__`，当前 246 项；v2.5 新增 6 项未交卷 `fault / warnings / refRoutes()` 脱敏与交卷恢复断言） |
| `uitest.html` | UI 自检页，共 **120 项**：[01]–[91] 为 v2.6 重写的 K31-04 五科口径桌面段（9 节：初始渲染与 tooltip、手动接线 / 短路 / 删线、一键自动接好 34 根与几何 / 线色校验、SB1 启动自锁 / SB2 停止 / FR 脱扣复位闭环、100 分与错色 94 分检查 / 撤销重做、清空与参考虚线、其余四科切换与各科参考路由、学习模式导入校验 / 导出 / localStorage 持久化重载、考场独立接线桶 / 脱敏 / 检查锁定 / 交卷解锁 / 重新开始）；[92]–[120] 为保留的 29 项（手机端专项 [41][42] 口径、GPU 降载 / 舞台常驻样式 [43]、断点切换 [44]–[46]、考场 UI 闭环 [47]–[52]、考场防作弊闭环 [53]–[60]，编号整体后移 +32；见 §11） |

## 11. 自检与验收要求

- `selftest.html` 必须全部通过，当前共 **246 项**（v2.3 基线 221 项 + v2.4 新增 19 项 + v2.5 新增 6 项异步 iframe 脱敏断言），至少覆盖：
  - 5 科参考接线自检（`assertReferenceClean`：拓扑 clean、100 分、线色全对、无重复并联、自动布线 0 fallback）；
  - 短路跳闸、纯零地混接（K31-01 零排-地排短接、K31-02 插座 N/PE 互换，不跳闸、`fault.trip === null`、消息含「严禁零地混接」）；
  - K31-05 双吸合竞态先到优先 KM1、竞态提示、互锁旁路时顺序按压仍触发短路跳闸；
  - 线色加权（1 根→1 分、17 根→10 分/总分 15）、错色扣分、缺失/多余扣分；
  - 重复并联（同路径重复、并联多根、多根重复扣分、5 科参考无误报）；
  - 过压（K31-02 负载误接 L-L）、欠压（K31-04 线圈 A2 接 N 得 220V）、PE 回线诊断；
  - 严格上下文（`simulate` 不传 layout 抛错、`resolveCtx` 无效抛错、`getTask`/`getLayout` 未知 id 抛错）；
  - **（§8.10 新增 3 项）过压烧毁异常态**：K31-02 两相取电 380V L-L 时灯泡/镇流器/灯管/插座 `burned/overvoltage = true` 且 `lit/live = false`，消息给出「过压烧毁：…」文案且不落入「未点亮 / 未得电」分支；正常 L-N 220V 接线不误报烧毁；
  - **（§8.11 新增 11 项）考场会话状态机（`exam-session.js`）**：初始 inactive、五科 `examMinutes`（20/30/30/30/35）、`startExam` 设定剩余秒数、`tickExam` 逐秒递减与 `examElapsed`、剩余 240 秒 warn / 30 秒 danger、归零 `expired`、超时自动交卷（`submitReason = timeout`、冻结倒计时、重复交卷返回 false）、交卷后拒绝检查、检查次数 1 次上限与 `exhausted`、手动交卷与「重新开始」复位、`endExam` 结束会话。
- `selftest.html` v2.4 新增覆盖（19 项）：
  - **（§8.12 新增 4 项）倒计时防篡改纯逻辑**：`tickExam` 遇到被改到远未来的 `deadlineAt` 时钳回 `startedAt + durationSec*1000`（`remainingSec` 不超过规定时长，且 `changed === true`）；`deadlineAt` 变为 `NaN` 时同样钳回上限并按 now 计算剩余；`restoreExamSession` 载入远未来 `deadlineAt` 时钳回 `startedAt + durationSec*1000` 并按钳制后截止时间算剩余；`startedAt` 缺失时由 `deadlineAt - durationSec*1000` 反推起点。
  - **（§8.13 新增 15 项，异步 iframe 真实加载 index.html）防作弊补漏 DOM 实测**：多科考场载入（K31-04 进行中 + K31-05 休眠会话并存）；考场导出按钮置灰、`exportData() === false` 且 toast 拦截；未交卷 `getState().check` 脱敏（`errors/duplicateWires` 为空、`detailsLocked === true`、DOM 无明细）；切到 K31-05 休眠会话原样恢复；切学习确认框文案含「所有科目 / 未结束考场会话 / 清空考场接线 / 共 2 个科目 / 清空考场接线 3 根」；取消保留两科会话与接线；确认后一次性清空两科会话 / 考场接线 / 撤销重做栈并持久化、学习桶保留、导出按钮恢复；作废后重进 K31-05 / K31-04 均为全新一场；交卷后明细解锁（`detailsLocked === false`、`errors` 非空）；`storage` 事件同步（其他标签页写入 learning 状态后本页作废考场态、同步模式 / 线色 / 参考开关 / 学习接线并 toast「检测到其他标签页写入」；其他标签页把会话改为已交卷后本页立即锁定、交卷按钮禁用、明细解锁且合闸被拦截）；刷新载入 `deadlineAt` 被改到远未来的 payload 时剩余时间与截止时间被钳回并写回持久化。
- `selftest.html` v2.5 新增覆盖（6 项，均为 §8.13 异步 iframe 真实加载 index.html）：
  - **未交卷 `refRoutes()` 返回空与告警脱敏**：学习模式 `refRoutes()` 非空；切考场未交卷后 `refRoutes()` 返回 `[]`；接 `PWR:L1→KM1:A1` 与 `PWR:PE→KM1:A2`（PE 被当作回线）后，未交卷 `getState().sim.warnings === []` 且 `fault === null`（内部确实产生了 `pe-return` 告警）；交卷后 `sim.warnings` 恢复含 `KM1 / pe-return / message` 的诊断、`refRoutes()` 恢复非空且每项含 `points`。
  - **未交卷相间短路 `fault` 脱敏**：接 `PWR:L1–PWR:L2` 后未交卷 `getState().fault` 仅含 `label`、`trip` 两键，`label === '短路跳闸'`、`trip` 非空、无 `message / wireIds`，`sim.warnings === []`，`refRoutes() === []`；交卷后 `fault` 恢复 `label / message（含「短路跳闸」与定位文案）/ wireIds（非空）/ trip（与脱敏摘要一致）`，`refRoutes()` 恢复非空。
  - **未交卷零地混接 `fault` 脱敏**：接 `PWR:N–PWR:PE`（纯零地混接、不跳闸）后未交卷 `getState().fault` 仅 `{ label: '接线故障', trip: null }`（不暴露「零-地混接」与 `message / wireIds`）；交卷后恢复真实 `label`（含「零-地混接」）/ `message`（含「严禁零地混接」）/ 非空 `wireIds`，`trip` 保持 `null`。
- `selftest.html` v2.3 新增覆盖：
  - **（§8.12 新增 10 项）考场会话持久化纯逻辑（`serializeExamSession` / `restoreExamSession`）**：未激活会话序列化为 null；未交卷按 `deadlineAt - now` 现算 remainingSec、保留 deadlineAt 与 checksUsed；已交卷保留冻结的 remainingSec / submitReason / submittedAt；恢复未交卷时按 `deadlineAt - now` 重算 remainingSec、checksUsed 越界 clamp、负值 clamp 0、remainingSec 不超过规定时长；过期未交卷 `remainingSec = 0` 且 `tickExam(now).expired === true`；恢复已交卷保持 submitted / locked / 冻结秒数 / reason（timeout 强制 0 秒）且 `tickExam` 不再判超时；非法输入（null / 缺 deadlineAt / NaN / 负数）返回 null；分科会话互不影响。
  - **（§8.13 新增 24 项，异步 iframe 真实加载 index.html）防作弊闭环 DOM 实测**：学习→考场独立接线桶（考场从 0 根、学习接线保留、无历史）；考场导入按钮置灰 + 文件选择导入被 `handleImportFile` 拦截并 toast「考场模式已禁用导入接线」+ `applyImport` 直接调用也被拦截；考场检查后明细锁定（无 `.error-item` / `.error-list` / `[data-check-toggle]`、面板含「明细已锁定」）；切到 K31-05 开启该科独立新场（2100 秒、0 次、0 根）再切回 K31-04 原样恢复 `checksUsed=1`、`deadlineAt` 不变、剩余秒数缩短、接线 1 根、未交卷；交卷后锁定不串科（K31-05 仍可合闸作答，切回 K31-04 恢复已交卷锁定并重算解锁明细）；localStorage 写入 `examSessions` 与 `examWiresByTask`；刷新重载后恢复考场/科目/会话（剩余秒数按 `deadlineAt - now`、与刷新前差 ≤ 3 秒）；刷新后切回已交卷科恢复锁定；构造已过 `deadlineAt` 的持久化状态刷新后立即自动超时交卷（`submitted / timeout / remainingSec=0`、计时器 00:00、`is-submitted`、明细解锁含超时文案、立即持久化、器件锁定）；「重新开始」清空考场接线（2→0）与撤销/重做栈、重置会话、重置持久化且不影响学习桶；切回学习先弹确认框（取消原样保持 / 确认后会话作废并清除持久化、考场接线清空、学习接线与撤销历史保留、导入按钮恢复可用）；已交卷切学习同样先确认；作废后重进考场开启全新一场。异步用例结束后恢复运行前的 localStorage 状态。
- 修改 `sim-engine.js` / `tasks.js` / `layouts.js` / `app.js` / `style.css` / `exam-session.js` / `index.html` 后，必须：对全部改动 JS 做语法检查（有 Node 时 `node --check`；无 Node 的环境以浏览器加载页面无语法/运行期错误为准）；重跑 `selftest.html` 至 **246/246**；重跑 `uitest.html` 确认手机端专项与新增回归全部通过（见下条）；并做关键 UI 实测（学习模式重复并联与线色加权、考场交卷前明细锁定、交卷后解锁与锁定、重新开始清空接线与撤销栈后解锁、倒计时归零自动交卷、切科再切回恢复分科会话与已交卷锁定、切学习确认作废并清线、考场导入按钮禁用与入口拦截、刷新恢复与过期自动交卷、考场 K31-01 零地混接横幅与 toast、K31-05 竞态提示、≤860px 计时器可见；以及画布缩放/平移后端子点击 0 偏移、侧栏折叠、五科考场中性区名与提示隐藏、故障红圈检查前后显隐、Toast 优先级与去重、1200/1000/480 响应式、手机布局进出时的情境条刷新与缩放复位；以及 v2.4 的考场禁导出、跨科作废确认、未交卷 `getState().check` 脱敏、`storage` 跨标签页同步、刷新恢复时 `deadlineAt` 钳制写回、手机手势期间不改 `viewBox` 只写 GPU transform 与抬手提交、手机 GPU 降载计算样式；以及 v2.5 的手机端平移 / 捏合只驱动外层 `#canvas-stage` 常驻 transform 且全程 `viewBox` 0 变更、前台仅 rAF 单通道（`document.hidden` 才用定时器兜底）、抬手保留 transform 提交与缩放标签 1% 节流、「回到起点」显隐随最新视口刷新、端子命中 0 偏移、切回桌面清 stage 并恢复 viewBox、考场未交卷 `fault / warnings / refRoutes()` 脱敏与交卷恢复）。
- `uitest.html` 当前共 **120 项，实测 120 通过 / 0 失败**（v2.6；`selftest.html` 保持 246/246 不变，三页控制台 0 error / 0 warning）：
  - **[01]–[91] 桌面段（v2.6 重写，K31-04 五科口径，iframe 1680×1080）**：
    - 第 1 节 初始渲染与学习提示：学习模式、默认 `k31-04`、15 个元件 / 69 个端子热区 / 0 根导线、5 个科目页签且仅选中 K31-04、画板 2000×1728、QF1 分闸 / KM / FR / 按钮复位 / 电机停转、无旧口径的 QF2 / HL1 / SB3、悬停 `PWR:L1` 显示浮动说明与「参考接线 →」。
    - 第 2 节 手动接线、短路与删线：起点高亮与橡皮筋预览、生成 1 根 L1 导线、`PWR:L1–PWR:L2` 立即报短路（故障红圈 + 含端子定位的横幅 + tooltip「当前电位：短路保护中」）、QF1 合闸尝试弹回 OFF 且 KM / 电机不动作、导线清单选中同步线色、Delete 删除后故障与横幅一并清除。
    - 第 3 节 一键自动接好：确认框说明 34 根并自动合闸 → 34 根导线 / 34 条路由 / 34 条参考路由、toast「已自动接好并合上断路器」、QF1 合闸且无短路无告警、KM1 / KM2 释放 / 电机停转 / 三只电流表 0、撤销重做清空、8 个线色样例（相色 / PE / 控制线黑）、当前路由与参考路由几何校验、tooltip 显示当前电位。
    - 第 4 节 K31-04 功能闭环：按住 SB1（常开 3-4）→ KM1 吸合、电机正转 1.15 A / 1420 r/min、三只电流表 1.15 A、DOM 反馈同步；松开 SB1 自锁保持；按住 SB2（常闭 1-2）→ KM1 释放、电机停转、电流表归零，松开不重启；运行中点击 `.fr-stop` → FR 脱扣（`dataset.frState=tripped`）、KM1 释放、电机停转、电流表归零；脱扣时按 SB1 无法启动；点击 `.fr-reset` → 复位（`normal`），复位后 SB1 可再启动自锁、SB2 可停止。
    - 第 5 节 检查与撤销重做：标准接线 100 分（拓扑 80 + 线色 20、0 错误）、自动切到检查页签并展示明细；在导线清单选中 `SB2:2 → SB1:3` 改红（L3）→ 立即生效并清空旧检查、导线清单提示「与规范不符」；复检 94 分（拓扑 80 / 线色 14、`stats.color = 1`），错误文本精确指出「第 24 根导线 SB2:2 → SB1:3 用了【红 (L3)】，应使用【黑 (控制线)】。」并渲染 1 条 `err-color`；撤销按钮 / 重做按钮 / Ctrl+Z / Ctrl+Y 四个往返。
    - 第 6 节 清空与参考接线虚线：清空二次确认取消后 34 根不变；确认后导线 / 历史 / 检查结果清空而科目 / 模式 / QF1 合闸状态不变；参考接线开关显示 34 根 `stroke-dasharray="7 6"` 虚线且不参与仿真 / 路由，再次点击隐藏。
    - 第 7 节 其余四科切换：K31-01 / K31-02 / K31-03 / K31-05 均为独立空接线区、器件复位安全断电、页签回到任务说明，并对每科做参考路由几何校验；切回 K31-04 仍为空接线、参考路由 34 根。
    - 第 8 节 学习模式导入 / 导出 / 持久化：非法 version / 未知端子 / 非法线色（pink）/ 非 JSON 均拒绝并保持 34 根不变；合法文件在目标科目已有导线时弹出「导入并替换接线？」说明 3 根、合并 1 组重复端子对、替换 34 根；确认后去重合并为 3 根、应用文件 `wireColor=control`、清空历史与旧检查、toast 含「已导入 3 根导线（已合并 1 组重复端子对），原接线已被替换」，并做导入后路由几何校验；目标科目 K31-05 为空时自动切换科目、无需确认、替换为 1 根、器件复位安全断电；导出生成 `electrician-sim-k31-05.json`（1 根导线）且 JSON 负载字段正确；localStorage `electrician-sim:v1:state` 写入 `version / mode / taskId / wireColor / wiresByTask / examWiresByTask / examSessions / nextId`；新建 iframe 重载后恢复学习模式 / K31-05 / 1 根导线 / 线色，器件从安全断电状态开始。
    - 第 9 节 考场模式：进入考场（学习桶 4 根保留、考场桶从 0 开始、限时 1800 秒、每场检查 1 次、`refRoutes()` 为 0）；`btn-ref / btn-auto / btn-import / btn-export` 全部禁用并提示原因；任务面板显示「考场规则」无「接线要点」、诊断面板提示不提供实时教学诊断；tooltip 保持隐藏；PE 回线场景未交卷 `fault` 为空、`warnings` 脱敏为 `[]`、参考路由为空且诊断面板不泄露；短路未交卷 `fault` 仅 `{label:'短路跳闸', trip:'QF1'}`、横幅与故障标签仅中性摘要，删除短接线后故障 / 红圈 / 横幅消失；第 1 次检查 0 分未通过且 `detailsLocked = true`（`errors / duplicateWires` 为空、不展开、无错误列表与查看明细按钮）、面板含扣分项统计 /「明细已锁定」/「剩余 0/1 次」且不出现具体端子，第 2 次点击被拒（toast 提示机会已用完）且次数仍为 1；交卷后 `submitted / locked / manual`、隐藏交卷按钮显示重新开始、计时器 `is-submitted`，检查结果自动解锁并展开（34 条明细：30 缺失 + 2 多余 + 2 错色），面板含「已交卷」「错误端子明细已解锁」，`pe-return` 告警恢复（`KM1`）且参考路由恢复 34 根、`fault` 仍为空；交卷后合闸与接线点击被拦截并提示已锁定；点击重新开始后清空本科考场接线 / 历史 / 检查、重置倒计时与次数、学习桶 4 根保留；重考后短路未交卷仍为中性摘要，交卷后 `fault` 恢复完整定位（相间短路、L1 / L2 相线、`PWR:L1 → PWR:L2` 导线、跳闸说明）且检查明细解锁并含 `err-short × 1`、参考路由 34 根。
    - **几何校验 helper 口径（与冻结版 `router.js` 同口径）**：`gridPolyline()` / `validateGeometry()` 复刻 `_gridPolyline` / `_gridSteps`，按当前科目动态传入 `board.width / height`；两点直线（端子到端子共线、`points.length < 3`）与 `router._gridPolyline` 一样返回 `null`，**不登记占用、不计共边也不计 `badStub`**；其余折线检查端点精确、全程正交、8px 栅格对齐、0 fallback、不穿壳体（内缩容差）、无过短段、引出点合法（`badStub = 0`）。共边上限：K31-04 / K31-02 / K31-03 / K31-05 全部 0 共边；**K31-01 实测放行 ≤ 1 段**——参考线 `ref-k31-01-5`（QF1:T1→QF3:L）与 `ref-k31-01-6`（QF1:T1→QF4:L）在 QF1:T1 引出口下方共用 1 段 8px 边（x=448，y 392→400），为冻结版路由器参考线快照的真实结果，本轮不改路由算法，仅对该科设上限 1。
    - **导出测试不触发真实下载**：点击 `#btn-export` 前临时覆盖 iframe 的 `HTMLAnchorElement.prototype.click` 与 `URL.createObjectURL`，捕获下载文件名与 Blob 负载后立即还原，避免 headless 虚拟时钟因真实下载而暂停。
  - **[92]–[120] 保留的 29 项（编号整体 +32，用例内容不变）**：[92]–[102] 为手机端专项（原 [32]–[42]；[101] 单指拖动与 [102] 双指捏合为 v2.5 新口径：手机端固定 `viewBox === '0 0 W H'`，手势期间读取 `gesturePreview()` 断言 `active/gesturing/pendingTimer === false`、pointermove 后立即读取 `scheduler === 'raf' && pendingRaf && !pendingTimer`、`transform === stageTransform === boardView().stageTransform`、`boardTransform === ''`、`tx/ty` 变化而 `viewBox` 与 `boardView.cx/cy` 不变，并以 iframe 内 `MutationObserver` 监视 `viewBox` 属性全程 0 次变更；抬手后 `gesturing === false`、stage `transform` 保留为提交后的等价变换、提交的 `cx/cy` 等于公式值（按 `base.x0/y0/x1/y1` 钳制后比对）、`z` 保持（捏合为预览 z 且缩放标签与提交倍率一致）；[101] 还断言「回到起点」按钮在平移前隐藏 → 手势中显示 → 抬手后仍显示（端子已移出视口）→ 重新对准后恢复隐藏，以及平移 / 重新对准后 `clientToBoard()` 与 `hitTest()` 对 PWR:L1 命中 0 偏移（< 0.6 画板单位）；手势前、中、后 stage 计算样式 `will-change: transform`、`contain`（layout/style/paint）、`transform-origin: 0px 0px` 不变；测试把 iframe 内 `requestAnimationFrame / cancelAnimationFrame` 改为 16ms 定时驱动，以走真实 rAF 代码路径）；[103] 手机端 GPU 降载与舞台常驻样式（导线发光与器件 `filter: none`、顶栏 `backdrop-filter: none`；`#canvas-stage` 在静止、手势中、抬手后均 `will-change: transform`、`contain` 覆盖 layout/style/paint（Chrome 计算值序列化为 `content`）、`transform-origin: 0px 0px`；`#board` `will-change: auto`；`.is-gesturing` 暂停 `pending-ring` 动画、移除后恢复；`viewBox` 变更数 0）；[104]–[106] 手机断点切换回归（3 项）；[107]–[112] 考场 UI 闭环冒烟（6 项；[108] 为交卷前无明细、无按钮、面板标注「明细已锁定」与剩余 0/1 次、二次检查被拒；[111] 断言「重新开始」清空本科考场接线 1→0 与撤销/重做栈并重置持久化、学习接线保留）；[113]–[120] 考场防作弊闭环（8 项：学习→考场独立接线桶；导入按钮置灰且 `#import-file` change 与 `applyImport` 均被拦截；切到 K31-05 开启独立新场、切回 K31-04 恢复 checksUsed/deadlineAt/接线/未交卷并已持久化；交卷锁定不串科；切学习先弹确认框、取消保持、确认后会话作废并清除持久化且考场接线清空、学习接线与撤销历史保留；作废后重进考场开新场）。
  - **遗留**：旧版三科（1760×1000 画布、旧文案）桌面用例已整体移除，不再存在「历史失败用例」；`uitest.html` 全部 120 项均为当前验收依据。学习模式考场段与保留段之间会移除桌面 iframe（`frame.remove()`）、持久化重载用的第二个 iframe 用后移除，避免跨段互相干扰。
- 文档（`SPEC.md`、`REPORT.md`）必须与当前实现同步更新，不得保留过期的三科 / 220V 控制口径或过期用例数量。
- 提交时不得包含 `artifacts/` 下的截图/临时 HTML（`.gitignore` 已忽略 `artifacts/*.png`、`artifacts/*.html`）以及 `jpg/` 目录和任何 `_probe*` / `_shot*` / `_dbg*` 等临时探针文件。
