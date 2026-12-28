# 高压电工实操台 · 规格书（SPEC）

> 本文件是项目的最高约束。后续任何实现、修改与自检均以本文件为准。
> 版本：2.1（五科 + UI 体验增强版）｜ 更新日期：2026-12-28 ｜ 目标：纯前端、零构建、离线可运行（通过静态 HTTP 服务访问）。

## 1. 产品边界与运行形态

- 目录：`electrician-sim/`，从零实现，不引入框架、打包器、CDN、外部字体、联网接口。
- 技术：HTML5 + CSS3 + 原生 ES Modules JavaScript。浏览器需支持 ES2020（Chrome/Edge 90+）。
- 启动：在 `electrician-sim/` 目录启动任意静态 HTTP 服务（如 `python -m http.server 8000` 或仓库自带启动脚本），访问 `index.html`。不要直接双击 `index.html`（`file://` 下浏览器会拦截 ESM 模块）。
- 声音：全程静音，不添加任何音效、语音或 `AudioContext`。
- 持久化：接线（按科目分开保存）、当前科目、当前模式、当前线色、参考接线开关、右侧面板收起状态保存在 `localStorage`，键名 `electrician-sim:v1:state`；导出/导入使用 JSON 文件。
- 不持久化：器件机械/电气状态（QF1–QF5、KM1/KM2、SB1–SB3、FR、S1–S3 等）与计时器。页面加载、切换科目、切换模式时一律复位到安全断电状态（断路器分闸、接触器释放、按钮弹起、FR 正常、计时器清零并停止）。

## 2. 科目清单（5 科）

| 编号 | 名称 | 布局类型 | 画布 | 元件 | 端子 | 参考导线 |
| --- | --- | --- | --- | --- | --- | --- |
| K31-01 | 低压配电箱安装接线 | distribution | 2000×1480 | 9 | 24 | 13 |
| K31-02 | 单相电能表带照明电路的接线 | lighting | 2000×1480 | 12 | 38 | 21 |
| K31-03 | 三相异步电动机单向连续运转（带点动）控制电路的接线 | motor | 2000×1480 | 10 | 56 | 28 |
| K31-04 | 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路的接线 | motor | 2000×1728 | 15 | 69 | 34 |
| K31-05 | 三相异步电动机正反转运行电路的接线 | motor | 2000×1536 | 11 | 64 | 38 |

说明：K31-04 / K31-05 收紧了顶部与底部垂直留白（画布高度分别由 1760→1728、1600→1536），并设置 `fitCrop: { top: 32, bottom: 8 }`，默认「适配一屏」按去除上下留白后的可见内容区取景，比例更大；其余科目尺寸不变。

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
- **画布缩放与平移**（只改 `#board` 的 `viewBox`，不挪动任何 SVG 节点，端子命中仍由浏览器按 SVG 用户坐标系换算，缩放/平移后点击 0 偏移）：
  - 滚轮以光标为中心缩放，范围 0.8×～2.5×（相对「适配一屏」基准），步进倍率 1.25；工具栏提供 `−` / 当前比例 `100%` / `＋` / 「适配一屏」按钮，到达上下限时对应按钮禁用；键盘 `+` / `-` / `0` 等效。
  - 平移：中键拖拽、右键拖拽、空格 + 左键拖拽；左键点端子接线不受影响，拖拽结束抑制一次 click，右键拖拽结束抑制一次 `contextmenu`（避免误删导线）。
  - ≤1100px 单列布局下普通滚轮留给页面滚动，仅 Ctrl + 滚轮 / 触控板捏合缩放画布。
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
  - 禁用参考接线虚线、参考图纸页签与一键自动接好；切到考场时自动隐藏参考层。
  - 点击「检查接线」后只显示分数、是否通过、分项统计（缺失/多余、重复并联、错色、零地混接等计数）与摘要；**逐条错误明细与具体标准答案端子列表默认锁定**，需手动点「查看明细」才展开，按钮 `aria-expanded` 同步，再点「收起明细」折叠。
  - 检查后一旦修改任何接线，检查结果立即清空、明细重新锁定（面板回到「尚未检查」），需重新「检查接线」；若检查结果依赖的导线签名已变化（防御性兜底），同样锁定并提示“检查后接线已改动，明细已重新锁定”。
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
- 额定 220V 的单相负载实际承受电压高于 220V（如误接两相 380V）→ `type:'overvoltage'`；低于 220V 且不成正常回路时 → `type:'undervoltage'`。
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

- `window.__elecSim` 暴露：`getState()`、`clickTerminal(id)`、`setColor(key)`、`setButton(id, pressed)`、`toggleQF(id)`、`runCheck()`、`task(id)`、`mode('learning'|'exam')`、`deleteWire(id)`、`autoWire()`、`confirmModal()`、`modalOpen()`，以及画布/提示控制：`boardView()`、`clientToBoard(x, y)`、`zoomAt(factor, clientX, clientY)`、`zoomCenter(factor)`、`resetView()`、`panBy(dx, dy)`、`setSideCollapsed(flag)`、`toast(message, type, duration)`、`clearToasts()`、`toastLog()`、`toastHistory()`，供自检与 UI 实测脚本使用。
- `getState()` 至少包含：`taskId, mode, sideTab, sideCollapsed, board { width, height }, wires, routeCount, devices, sim { shortCircuit, tripped, race, warnings, km, motor, ... }, fault, check, checkExpanded, check.duplicateWires, check.correctColoredRefs, check.refWireCount, check.summary`。
- 故障横幅 `#fault-banner`：桌面端绝对定位于画布右上，`pointer-events: none`，**不再限制 max-height 或内部滚动**（完整展示长消息）；≤1100px 回到文档流。短路/零地混接时显示红色故障横幅；非跳闸故障用 amber 徽标「接线故障」，诊断面板 meta 注明「接线故障（零地混接等，不跳闸）」。
- Toast 队列规则（`toast()`）：最多同时显示 2 条（`TOAST_MAX = 2`），正在淡出的 `.is-leaving` 条目不占名额；同文案（`data-toast-msg`）仍在显示时去重并重置停留计时；同类型（info/success/warn/error）新提示替换旧提示；优先级 `info/success=1 < warn=2 < error=3`，超出上限时淘汰当前显示中「最低优先级里最旧」的一条，若新提示优先级低于栈内所有条目则直接丢弃新提示，保护 warn/error 不被低优先级顶掉。旧版独立的 `dismissToast` 已移除，统一由 `removeToast` 清理。
- 弹窗（一键自动接好确认等）具备 `role="dialog"`、`aria-modal` 与遮罩；toast 容器 `#toast-stack` 为 `aria-live="polite"`，≤1100px 固定贴视口底部。

## 9. 数据模型

- `localStorage['electrician-sim:v1:state']`：`{ version, taskId, mode, wiresByTask: { [taskId]: [{ id, from, to, color }] }, color, showRef, sideCollapsed, ... }`；读取时做容错与字段校验，无法识别的数据回退默认值。
- 导出 JSON：包含完整持久化状态；导入时校验结构后覆盖并刷新界面。
- 器件状态、导线选中态、检查展开态、撤销/重做栈不持久化。

## 10. 代码结构与职责

| 文件 | 职责 |
| --- | --- |
| `index.html` | 页面骨架：顶栏（模式/科目/计时器）、工具栏缩放控制条、SVG 画板、右侧页签与折叠/展开按钮、弹窗、toast 容器 |
| `style.css` | 全部样式与响应式断点（缩放控制条、侧栏折叠、防泄题隐藏、导线层级、故障横幅、Toast 队列、1320/1100/860/560 断点） |
| `app.js` | 状态管理、渲染（画板/面板/参考图纸灯箱）、交互事件、画布缩放平移、侧栏折叠、防泄题、故障横幅与红圈、Toast 队列、检查面板锁定逻辑、`__elecSim` |
| `sim-engine.js` | 纯函数仿真引擎：上下文解析、网表/导通求解、短路与 N-PE 检测、竞态、电压诊断、消息构建 |
| `tasks.js` | 5 科任务元数据、参考导线、颜色规则、`checkWiring` 评分 |
| `layouts.js` / `extra-layouts.js` / `components.js` | 各科元件布局与端子定义、`getLayout` |
| `router.js` | 8px 栅格正交自动布线 |
| `ref-schematics.js` / `ref-kit.js` / `ref-k3101.js`～`ref-k3105.js` | 5 科内嵌 SVG 参考原理图与灯箱数据 |
| `selftest.html` | 引擎 + 评分 + 回归自检页（浏览器打开读取 `window.__TEST_RESULT__`） |
| `uitest.html` | 旧版三科 UI 自检遗留脚本（未随五科与本轮修复同步，见 §11） |

## 11. 自检与验收要求

- `selftest.html` 必须全部通过，当前共 **173 项**，至少覆盖：
  - 5 科参考接线自检（`assertReferenceClean`：拓扑 clean、100 分、线色全对、无重复并联、自动布线 0 fallback）；
  - 短路跳闸、纯零地混接（K31-01 零排-地排短接、K31-02 插座 N/PE 互换，不跳闸、`fault.trip === null`、消息含「严禁零地混接」）；
  - K31-05 双吸合竞态先到优先 KM1、竞态提示、互锁旁路时顺序按压仍触发短路跳闸；
  - 线色加权（1 根→1 分、17 根→10 分/总分 15）、错色扣分、缺失/多余扣分；
  - 重复并联（同路径重复、并联多根、多根重复扣分、5 科参考无误报）；
  - 过压（K31-02 负载误接 L-L）、欠压（K31-04 线圈 A2 接 N 得 220V）、PE 回线诊断；
  - 严格上下文（`simulate` 不传 layout 抛错、`resolveCtx` 无效抛错、`getTask`/`getLayout` 未知 id 抛错）。
- 修改 `sim-engine.js` / `tasks.js` / `layouts.js` / `app.js` / `style.css` 后，必须：`node --check` 全部改动 JS；重跑 `selftest.html` 至 173/173；重跑离线回归脚本与关键 UI 实测（学习模式重复并联与线色加权、考场明细锁定/展开/改线重锁、考场 K31-01 零地混接横幅与 toast、K31-05 竞态提示、≤860px 计时器可见；以及画布缩放/平移后端子点击 0 偏移、侧栏折叠、五科考场中性区名与提示隐藏、故障红圈检查前后显隐、Toast 优先级与去重、1200/1000/480 响应式）。
- `uitest.html` 为旧版三科（画布 1760×1000）遗留脚本，尚未同步五科与本轮改动，不得作为当前验收依据；其重写列为遗留项。
- 文档（`SPEC.md`、`REPORT.md`）必须与当前实现同步更新，不得保留过期的三科 / 220V 控制口径。
- 提交时不得包含 `artifacts/` 下的截图/临时 HTML（`.gitignore` 已忽略 `artifacts/*.png`、`artifacts/*.html`）。
