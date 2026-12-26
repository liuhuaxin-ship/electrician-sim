// components.js — 固定布局、端子元数据与高精度 SVG 拟物元件渲染
// K31-04 布局（对照纸质图纸）：2000×1760；左列主回路自上而下（PWR+QF1 → FU1 → KM1 → TA/A → FR → M），
// 右列控制回路自上而下（FU2 → SB2 停止 → SB1 启动），中间留出控制线走线走廊回到 KM1 线圈/自锁与 FR 95-96。
// 行距：相邻两排元件之间留 96–112px 纵向通道，供主回路/控制回线折弯。

export const BOARD = { width: 2000, height: 1760, grid: 8 };

/** 导线颜色定义：六种线色严格对应国标习惯与本项目判定口径 */
export const WIRE_COLORS = [
  { key: 'L1', label: '黄 (L1)', short: '黄', stroke: '#d9a514', glow: '#ffd24d', phase: 'L1' },
  { key: 'L2', label: '绿 (L2)', short: '绿', stroke: '#1f9a55', glow: '#59e391', phase: 'L2' },
  { key: 'L3', label: '红 (L3)', short: '红', stroke: '#dc443b', glow: '#ff8178', phase: 'L3' },
  { key: 'N', label: '淡蓝 (N)', short: '淡蓝', stroke: '#3f9ee8', glow: '#8fd0ff', phase: 'N' },
  { key: 'PE', label: '黄绿 (PE)', short: '黄绿', stroke: '#2f9e44', second: '#f0c020', glow: '#a6ec92', phase: 'PE' },
  { key: 'control', label: '黑 (控制线)', short: '黑', stroke: '#222a32', glow: '#8f9fb0', phase: 'control' },
];

// 导轨与各排元件中心对齐：PWR/QF1 排、FU1/FU2 排、KM1/SB2 排、TA+A/SB1 排、FR 排
export const RAILS = [
  { y: 152, x: 12, w: 1976 },
  { y: 408, x: 12, w: 1976 },
  { y: 680, x: 12, w: 1976 },
  { y: 960, x: 12, w: 1976 },
  { y: 1216, x: 12, w: 1976 },
];

const P = (comp, port, x, y, side, name, kind, desc) => ({ id: `${comp}:${port}`, comp, port, x, y, side, name, kind, desc });

/* ------------------------------------------------------------------ */
/* 元件几何与端口（坐标全部为 8 的倍数，端口位于壳体边缘）              */
/* ------------------------------------------------------------------ */
/* —— 布局基准（全部为 8 的倍数）——
 * 左列主回路：PWR + QF1 并排 → FU1 → KM1 → TA1–TA3（每只互感器右侧紧邻对应电流表 A1–A3）→ FR → M
 * 右列控制回路：FU2 → SB2（停止，红/NC）→ SB1（启动，绿/NO），其下方与中间走廊留给回线
 */
const PWR_RECT = { x: 256, y: 56, w: 224, h: 160 };
const QF1_RECT = { x: 512, y: 80, w: 192, h: 160 };
/* 纵向行距：QF1 底 240 → FU 顶 336（96）；FU 底 480 → KM1 顶 584（104）；KM1 底 784 → TA 顶 896（112）；
 * TA 底 1024 → FR 顶 1120（96）；FR 底 1312 → M 顶 1416（104）；M 底 1704，画布底 1760 */
const FU1_RECT = { x: 360, y: 336, w: 160, h: 144 };
const KM1_RECT = { x: 384, y: 584, w: 232, h: 200 };
const TA_X = [352, 680, 1008], TA_Y = 896;            // TAk:P1 = x+48 → 400 / 728 / 1056，其中 TA1 与 KM1:T1 垂直对齐
const METER_X = [552, 880, 1208], METER_Y = 896;      // Ak 紧邻 TAk 右侧 48px，端口与 TAk:S1/S2 同高
const FR_RECT = { x: 408, y: 1120, w: 184, h: 192 };
const MOTOR_RECT = { x: 384, y: 1416, w: 224, h: 288 };
const FU2_RECT = { x: 1560, y: 336, w: 128, h: 144 };
const SB2_RECT = { x: 1592, y: 616, w: 72, h: 136 };   // 中心 684，与 KM1 中心对齐
const SB1_RECT = { x: 1592, y: 896, w: 72, h: 136 };   // 顶边与 TA 排对齐，中心 964

const powerPorts = [
  P('PWR', 'L1', PWR_RECT.x + PWR_RECT.w, PWR_RECT.y + 32, 'right', 'L1 相线（黄）', 'source', '三相电源 L1 母排：经 QF1 第 1 极 → FU1:1，是主回路 L1 相（黄线）的源头。'),
  P('PWR', 'L2', PWR_RECT.x + PWR_RECT.w, PWR_RECT.y + 56, 'right', 'L2 相线（绿）', 'source', '三相电源 L2 母排：经 QF1 第 2 极 → FU1:3，主回路 L2 相用绿色线。'),
  P('PWR', 'L3', PWR_RECT.x + PWR_RECT.w, PWR_RECT.y + 80, 'right', 'L3 相线（红）', 'source', '三相电源 L3 母排：经 QF1 第 3 极 → FU1:5，主回路 L3 相用红色线。'),
  P('PWR', 'N', PWR_RECT.x + PWR_RECT.w, PWR_RECT.y + 104, 'right', 'N 中性线（淡蓝）', 'source', '工作零线 N 母排。K31-04 的控制回路为 380V 两相取电（L1/L2），不使用 N 线。'),
  P('PWR', 'PE', PWR_RECT.x + PWR_RECT.w, PWR_RECT.y + 128, 'right', 'PE 保护接地（黄绿双色）', 'source', '保护接地母排：只接电动机外壳 M:PE，用黄绿双色线，严禁与 N 或相线短接。'),
];

const qf1Xs = [QF1_RECT.x + 40, QF1_RECT.x + 96, QF1_RECT.x + 152];
const qf1Ports = [
  ...qf1Xs.map((x, i) => P('QF1', `L${i + 1}`, x, QF1_RECT.y, 'top', `L${i + 1} 进线端`, 'in', `QF1 第 ${i + 1} 极进线端，来自电源排 PWR:L${i + 1}（${['黄', '绿', '红'][i]}线）。拨柄 ON 时与 T${i + 1} 导通。`)),
  ...qf1Xs.map((x, i) => P('QF1', `T${i + 1}`, x, QF1_RECT.y + QF1_RECT.h, 'bottom', `T${i + 1} 出线端`, 'out', [
    'QF1 第 1 极出线端，合闸时带 L1 电位：一路向下经 FU1:1 给主回路，另一路向右经 FU2:1 给控制回路（黄线）。',
    'QF1 第 2 极出线端，合闸时带 L2 电位：一路经 FU1:3 给主回路，另一路经 FU2:3 给控制回路（绿线）。',
    'QF1 第 3 极出线端，合闸时带 L3 电位，接 FU1:5（红线）。',
  ][i])),
];

const fu1Xs = [FU1_RECT.x + 40, FU1_RECT.x + 80, FU1_RECT.x + 120];
const fu1Ports = [
  ...fu1Xs.map((x, i) => P('FU1', ['1', '3', '5'][i], x, FU1_RECT.y, 'top', `${['1', '3', '5'][i]} 进线端`, 'in', `FU1 第 ${i + 1} 相熔断器进线端，接 QF1:T${i + 1}（${['L1 黄', 'L2 绿', 'L3 红'][i]}线）；熔体完好时与 ${['2', '4', '6'][i]} 端直通。`)),
  ...fu1Xs.map((x, i) => P('FU1', ['2', '4', '6'][i], x, FU1_RECT.y + FU1_RECT.h, 'bottom', `${['2', '4', '6'][i]} 出线端`, 'out', `FU1 第 ${i + 1} 相熔断器出线端，接 KM1:L${i + 1}（接触器主触点进线）；经熔体与 ${['1', '3', '5'][i]} 端导通。`)),
];

const fu2Ports = [
  P('FU2', '1', FU2_RECT.x + 32, FU2_RECT.y, 'top', '1 进线端（L1 支路）', 'in', 'FU2 第 1 个熔断器进线端：从 QF1:T1 取 L1 相电（黄线）。'),
  P('FU2', '3', FU2_RECT.x + 96, FU2_RECT.y, 'top', '3 进线端（L2 支路）', 'in', 'FU2 第 2 个熔断器进线端：从 QF1:T2 取 L2 相电（绿线）。'),
  P('FU2', '2', FU2_RECT.x + 32, FU2_RECT.y + FU2_RECT.h, 'bottom', '2 出线端（去 FR:95）', 'out', 'FU2 第 1 个熔断器出线端，接 FR:95；此端之后为控制线，用黑色线。'),
  P('FU2', '4', FU2_RECT.x + 96, FU2_RECT.y + FU2_RECT.h, 'bottom', '4 出线端（接 KM1:A2）', 'out', 'FU2 第 2 个熔断器出线端，接 KM1:A2（线圈出线端），用黑色线。'),
];

function contactorPorts(id, xs, y) {
  // 端口 ID 使用电气编号（13/14/21/22），显示名保留 NO/NC 说明
  const idsTop = ['L1', 'L2', 'L3', '13', '21', 'A1'];
  const idsBottom = ['T1', 'T2', 'T3', '14', '22', 'A2'];
  const namesTop = ['L1', 'L2', 'L3', '13NO 常开', '21NC 常闭（不用）', 'A1 线圈'];
  const namesBottom = ['T1', 'T2', 'T3', '14NO 常开', '22NC 常闭（不用）', 'A2 线圈'];
  const descTop = [
    '主触点进线 L1，接 FU1:2（L1 相，黄线）。',
    '主触点进线 L2，接 FU1:4（L2 相，绿线）。',
    '主触点进线 L3，接 FU1:6（L3 相，红线）。',
    '辅助常开触点 13NO：与 14NO 配对，线圈吸合时闭合。K31-04 中把 13 接到 SB1:3，作为自锁支路上端（与 SB1 并联）。',
    '辅助常闭触点 21NC：与 22NC 配对。K31-04 没有互锁，参考接线不使用。',
    '线圈接线端 A1（进线端）：接 SB1:4，并与自锁触点 14NO 汇合；A1 与 A2 之间形成 380V 回路时接触器吸合。口诀：A1 进线、A2 出线。',
  ];
  const descBottom = [
    '主触点出线 T1：吸合时与 L1 导通，接 TA1 一次侧 P1（L1 相）。',
    '主触点出线 T2：吸合时与 L2 导通，接 TA2 一次侧 P1（L2 相）。',
    '主触点出线 T3：吸合时与 L3 导通，接 TA3 一次侧 P1（L3 相）。',
    '辅助常开触点 14NO：与 13NO 配对。自锁时 14 接回到线圈进线端 A1，与 SB1:4 汇合。',
    '辅助常闭触点 22NC：与 21NC 配对。K31-04 参考接线不使用。',
    '线圈接线端 A2（出线端）：接 FU2:4（L2 相熔断器出线），回到控制电源另一相（黑线）。',
  ];
  const ports = [];
  xs.forEach((x, i) => {
    ports.push(P(id, idsTop[i], x, y, 'top', namesTop[i], idsTop[i] === '13' ? 'NO' : idsTop[i] === '21' ? 'NC' : idsTop[i] === 'A1' ? 'coil' : 'main', descTop[i]));
    ports.push(P(id, idsBottom[i], x, y + 200, 'bottom', namesBottom[i], idsBottom[i] === '14' ? 'NO' : idsBottom[i] === '22' ? 'NC' : idsBottom[i] === 'A2' ? 'coil' : 'main', descBottom[i]));
  });
  return ports;
}

function ctPorts(id, x, y) {
  const idx = id.slice(2);
  const meter = 'A' + idx;
  return [
    P(id, 'P1', x + 48, y, 'top', 'P1 一次侧进线', 'main', `${id} 一次侧进线端 P1：主回路导线从互感器铁芯中穿过（穿芯 1 匝），接 KM1:T${idx}；与 P2 直通。`),
    P(id, 'P2', x + 48, y + 128, 'bottom', 'P2 一次侧出线', 'main', `${id} 一次侧出线端 P2：接热继电器 FR:L${idx}（一次侧串在 ${['U', 'V', 'W'][Number(idx) - 1]} 相主回路中）。`),
    P(id, 'S1', x + 152, y + 40, 'right', 'S1 二次侧', 'ct', `${id} 二次侧端子 S1：接电流表 ${meter}:1（黑线）。二次侧经电流表闭合后才有感应电流，严禁开路。`),
    P(id, 'S2', x + 152, y + 88, 'right', 'S2 二次侧', 'ct', `${id} 二次侧端子 S2：接电流表 ${meter}:2（黑线），与 S1 一起接到同一块电流表。`),
  ];
}

function meterPorts(id, x, y) {
  const idx = id.slice(1);
  return [
    P(id, '1', x, y + 40, 'left', '1 进线端', 'meter', `${id} 电流表进线端 1：接 TA${idx}:S1（二次侧 S1，黑线）。`),
    P(id, '2', x, y + 88, 'left', '2 出线端', 'meter', `${id} 电流表出线端 2：接 TA${idx}:S2（二次侧 S2，黑线）。电流表串联在二次侧回路中。`),
  ];
}

const frX = FR_RECT.x, frY = FR_RECT.y;
const frPorts = [
  P('FR', 'L1', frX + 24, frY, 'top', 'L1 主回路进线', 'main', '热继电器主回路 L1 进线，接 TA1:P2（L1 相，黄线）。'),
  P('FR', 'L2', frX + 56, frY, 'top', 'L2 主回路进线', 'main', '热继电器主回路 L2 进线，接 TA2:P2（L2 相，绿线）。'),
  P('FR', 'L3', frX + 88, frY, 'top', 'L3 主回路进线', 'main', '热继电器主回路 L3 进线，接 TA3:P2（L3 相，红线）。'),
  P('FR', '95', frX + 136, frY, 'top', '95 常闭控制触点（进）', 'NC', 'FR 控制触点 95（95 进）：接 FU2:2；与 96 构成常闭（NC），未脱扣时 95-96 闭合，串在控制回路最前端作过载保护。'),
  P('FR', '97', frX + 168, frY, 'top', '97 常开控制触点', 'NO', 'FR 控制触点 97：与 98 构成常开（NO），脱扣后闭合，可用于报警；K31-04 参考接线不使用。'),
  P('FR', 'T1', frX + 24, frY + 192, 'bottom', 'T1 主回路出线', 'main', '热继电器主回路 L1 出线，接电动机 M:U（黄线）。'),
  P('FR', 'T2', frX + 56, frY + 192, 'bottom', 'T2 主回路出线', 'main', '热继电器主回路 L2 出线，接电动机 M:V（绿线）。'),
  P('FR', 'T3', frX + 88, frY + 192, 'bottom', 'T3 主回路出线', 'main', '热继电器主回路 L3 出线，接电动机 M:W（红线）。'),
  P('FR', '96', frX + 136, frY + 192, 'bottom', '96 常闭控制触点（出）', 'NC', 'FR 控制触点 96（96 出）：与 95 构成常闭（NC），未脱扣时与 95 导通，接停止按钮 SB2:1。口诀：FR 95 进、96 出。'),
  P('FR', '98', frX + 168, frY + 192, 'bottom', '98 常开控制触点', 'NO', 'FR 控制触点 98：与 97 构成常开（NO），脱扣后与 97 导通；K31-04 参考接线不使用。'),
];

function buttonPorts(id, xs, y, kind, label) {
  const up = kind === 'NC' ? ['1', '2'] : ['3', '4'];
  const verb = kind === 'NC' ? '常闭 NC，无铁片为常闭：未按下时 1-2 闭合，按下断开' : '常开 NO，有铁片为常开：未按下时 3-4 断开，按住时闭合';
  return [
    P(id, up[0], xs[0], y, 'top', `${up[0]} 端（${kind}）`, kind, `${label}：${verb}。`),
    P(id, up[1], xs[1], y, 'top', `${up[1]} 端（${kind}）`, kind, `${label}：与 ${up[0]} 配对的${kind === 'NC' ? '常闭' : '常开'}触点（${up[0]}-${up[1]}）。`),
  ];
}

const motorPorts = [
  P('M', 'U', MOTOR_RECT.x + 64, MOTOR_RECT.y, 'top', 'U 相绕组', 'motor', '电动机 U 相绕组出线，接热继电器 FR:T1（L1，黄线）。'),
  P('M', 'V', MOTOR_RECT.x + 96, MOTOR_RECT.y, 'top', 'V 相绕组', 'motor', '电动机 V 相绕组出线，接热继电器 FR:T2（L2，绿线）。'),
  P('M', 'W', MOTOR_RECT.x + 128, MOTOR_RECT.y, 'top', 'W 相绕组', 'motor', '电动机 W 相绕组出线，接热继电器 FR:T3（L3，红线）。'),
  P('M', 'PE', MOTOR_RECT.x + 160, MOTOR_RECT.y, 'top', 'PE 保护接地', 'pe', '电动机外壳保护接地端，只接电源排 PWR:PE（黄绿双色线），不参与绕组旋转判据。'),
];

const componentDefs = [
  // 左列主回路（自上而下）
  { id: 'PWR', type: 'power', name: '三相五线电源排', rect: { ...PWR_RECT }, ports: powerPorts },
  { id: 'QF1', type: 'breaker', name: '三相主回路断路器', rect: { ...QF1_RECT }, ports: qf1Ports, poles: 3 },
  { id: 'FU1', type: 'fuse', name: '主回路三相熔断器 FU1', rect: { ...FU1_RECT }, ports: fu1Ports, poles: 3 },
  { id: 'KM1', type: 'contactor', name: '交流接触器 KM1', rect: { ...KM1_RECT }, ports: contactorPorts('KM1', [KM1_RECT.x + 16, KM1_RECT.x + 56, KM1_RECT.x + 96, KM1_RECT.x + 136, KM1_RECT.x + 176, KM1_RECT.x + 216], KM1_RECT.y) },
  { id: 'TA1', type: 'ct', name: '电流互感器 TA1（L1 相）', rect: { x: TA_X[0], y: TA_Y, w: 152, h: 128 }, ports: ctPorts('TA1', TA_X[0], TA_Y), phase: 'L1' },
  { id: 'TA2', type: 'ct', name: '电流互感器 TA2（L2 相）', rect: { x: TA_X[1], y: TA_Y, w: 152, h: 128 }, ports: ctPorts('TA2', TA_X[1], TA_Y), phase: 'L2' },
  { id: 'TA3', type: 'ct', name: '电流互感器 TA3（L3 相）', rect: { x: TA_X[2], y: TA_Y, w: 152, h: 128 }, ports: ctPorts('TA3', TA_X[2], TA_Y), phase: 'L3' },
  { id: 'A1', type: 'meter', name: '电流表 A1（L1 相）', rect: { x: METER_X[0], y: METER_Y, w: 88, h: 128 }, ports: meterPorts('A1', METER_X[0], METER_Y), phase: 'L1' },
  { id: 'A2', type: 'meter', name: '电流表 A2（L2 相）', rect: { x: METER_X[1], y: METER_Y, w: 88, h: 128 }, ports: meterPorts('A2', METER_X[1], METER_Y), phase: 'L2' },
  { id: 'A3', type: 'meter', name: '电流表 A3（L3 相）', rect: { x: METER_X[2], y: METER_Y, w: 88, h: 128 }, ports: meterPorts('A3', METER_X[2], METER_Y), phase: 'L3' },
  { id: 'FR', type: 'relay', name: '热继电器 FR', rect: { x: FR_RECT.x, y: FR_RECT.y, w: 184, h: 192 }, ports: frPorts },
  { id: 'M', type: 'motor', name: '三相异步电动机 M', rect: { ...MOTOR_RECT }, ports: motorPorts },
  // 右列控制回路（自上而下：FU2 → SB2 停止 → SB1 启动）
  { id: 'FU2', type: 'fuse', name: '控制回路熔断器 FU2', rect: { ...FU2_RECT }, ports: fu2Ports, poles: 2 },
  { id: 'SB2', type: 'button', name: '停止按钮 SB2', rect: { ...SB2_RECT }, ports: buttonPorts('SB2', [SB2_RECT.x + 16, SB2_RECT.x + 48], SB2_RECT.y, 'NC', '红色停止按钮 SB2'), variant: 'stop', kind: 'NC' },
  { id: 'SB1', type: 'button', name: '启动按钮 SB1', rect: { ...SB1_RECT }, ports: buttonPorts('SB1', [SB1_RECT.x + 16, SB1_RECT.x + 48], SB1_RECT.y, 'NO', '绿色启动按钮 SB1'), variant: 'start', kind: 'NO' },
];

export const COMPONENTS = componentDefs;
export const COMPONENT_BY_ID = Object.fromEntries(componentDefs.map(c => [c.id, c]));

export const TERMINAL_LIST = componentDefs.flatMap(c => c.ports);
export const TERMINALS = Object.fromEntries(TERMINAL_LIST.map(p => [p.id, p]));
export const OBSTACLES = componentDefs.map(c => ({ id: c.id, ...c.rect }));

export const MOTOR_CENTER = { x: MOTOR_RECT.x + 112, y: MOTOR_RECT.y + 164, r: 94 };

export const WIRE_COLOR_BY_KEY = Object.fromEntries(WIRE_COLORS.map(c => [c.key, c]));

export function getTerminal(id) { return TERMINALS[id] || null; }
export function compPorts(compId) { return COMPONENT_BY_ID[compId]?.ports || []; }
export function getPort(id, port) { return TERMINALS[`${id}:${port}`] || null; }
export function terminalLabel(id) {
  const t = TERMINALS[id];
  return t ? `${t.comp}:${t.port}（${t.name}）` : id;
}
export function kindLabel(kind) {
  return ({
    NO: '常开触点 NO', NC: '常闭触点 NC', coil: '线圈', main: '主回路', source: '电源母排', in: '进线端', out: '出线端',
    motor: '电动机绕组', pe: '保护接地', lamp: '指示灯', ct: '电流互感器二次侧', meter: '电流表',
  })[kind] || kind;
}

/* ------------------------------------------------------------------ */
/* SVG defs / 底板 / 导轨                                              */
/* ------------------------------------------------------------------ */
export function renderDefs() {
  return `
  <pattern id="grid8" width="8" height="8" patternUnits="userSpaceOnUse">
    <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#d6dde4" stroke-width="0.45"/>
  </pattern>
  <pattern id="grid80" width="80" height="80" patternUnits="userSpaceOnUse">
    <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#cbd4dd" stroke-width="0.8"/>
  </pattern>
  <pattern id="railSlots" width="32" height="28" patternUnits="userSpaceOnUse">
    <rect x="8" y="10" width="16" height="8" rx="4" fill="#7d8996" stroke="#64707c" stroke-width="0.7"/>
    <rect x="10" y="11.5" width="12" height="2" rx="1" fill="#aeb9c4" opacity="0.55"/>
  </pattern>
  <linearGradient id="railMetal" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f9fbfc"/><stop offset="0.16" stop-color="#dfe5ea"/>
    <stop offset="0.5" stop-color="#b7c1cb"/><stop offset="0.82" stop-color="#d9e0e6"/><stop offset="1" stop-color="#98a4b0"/>
  </linearGradient>
  <linearGradient id="housingDark" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#4b5662"/><stop offset="0.5" stop-color="#343e49"/><stop offset="1" stop-color="#252d36"/>
  </linearGradient>
  <linearGradient id="breakerBody" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#5a6572"/><stop offset="0.12" stop-color="#3f4954"/><stop offset="1" stop-color="#2c343d"/>
  </linearGradient>
  <linearGradient id="moduleFace" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#eef1f4"/><stop offset="1" stop-color="#d9dfe5"/>
  </linearGradient>
  <linearGradient id="contactorOuter" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fdfdfe"/><stop offset="0.5" stop-color="#e9edf1"/><stop offset="1" stop-color="#cdd5dd"/>
  </linearGradient>
  <linearGradient id="contactorFace" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f7f9fb"/><stop offset="1" stop-color="#e2e7ec"/>
  </linearGradient>
  <linearGradient id="relayOuter" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#56616e"/><stop offset="1" stop-color="#2e3741"/>
  </linearGradient>
  <linearGradient id="relayFace" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fbfcfd"/><stop offset="1" stop-color="#e5eaef"/>
  </linearGradient>
  <linearGradient id="ceramic" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#d8cdb6"/><stop offset="0.22" stop-color="#fbf7ee"/><stop offset="0.6" stop-color="#f1eadb"/><stop offset="1" stop-color="#c9bda4"/>
  </linearGradient>
  <linearGradient id="coreIron" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#d3dce5"/><stop offset="0.45" stop-color="#93a2b2"/><stop offset="1" stop-color="#5d6c7c"/>
  </linearGradient>
  <radialGradient id="meterDial" cx="0.5" cy="0.28" r="0.85">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.72" stop-color="#eef2f5"/><stop offset="1" stop-color="#cfd7de"/>
  </radialGradient>
  <radialGradient id="screwMetal" cx="0.35" cy="0.3" r="0.8">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="#d7dde2"/><stop offset="0.75" stop-color="#9da7b0"/><stop offset="1" stop-color="#6f7a85"/>
  </radialGradient>
  <radialGradient id="brass" cx="0.35" cy="0.3" r="0.85">
    <stop offset="0" stop-color="#fff2bd"/><stop offset="0.45" stop-color="#e5b94c"/><stop offset="1" stop-color="#9b7121"/>
  </radialGradient>
  <radialGradient id="copper" cx="0.35" cy="0.3" r="0.85">
    <stop offset="0" stop-color="#ffd7ae"/><stop offset="0.45" stop-color="#d98545"/><stop offset="1" stop-color="#8f4c1f"/>
  </radialGradient>
  <linearGradient id="handleGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#5f6b79"/><stop offset="0.5" stop-color="#262e37"/><stop offset="1" stop-color="#11161b"/>
  </linearGradient>
  <linearGradient id="tongueGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff7df"/><stop offset="0.5" stop-color="#f1d28d"/><stop offset="1" stop-color="#c99c4e"/>
  </linearGradient>
  <linearGradient id="busL1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe07a"/><stop offset="0.5" stop-color="#e8b21e"/><stop offset="1" stop-color="#b4830c"/></linearGradient>
  <linearGradient id="busL2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fdf9d"/><stop offset="0.5" stop-color="#23a85a"/><stop offset="1" stop-color="#16763e"/></linearGradient>
  <linearGradient id="busL3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9b8f"/><stop offset="0.5" stop-color="#e24a3f"/><stop offset="1" stop-color="#a82d25"/></linearGradient>
  <linearGradient id="busN" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ed8ff"/><stop offset="0.5" stop-color="#3f9fe8"/><stop offset="1" stop-color="#2673b3"/></linearGradient>
  <linearGradient id="busPE" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#2eaa55"/><stop offset="0.28" stop-color="#2eaa55"/><stop offset="0.28" stop-color="#f3c62c"/><stop offset="0.5" stop-color="#f3c62c"/><stop offset="0.5" stop-color="#2eaa55"/><stop offset="0.78" stop-color="#2eaa55"/><stop offset="0.78" stop-color="#f3c62c"/><stop offset="1" stop-color="#f3c62c"/>
  </linearGradient>
  <linearGradient id="motorBody" x1="0" y1="0" x2="0.8" y2="1">
    <stop offset="0" stop-color="#7e9cb4"/><stop offset="0.3" stop-color="#4d7090"/><stop offset="0.75" stop-color="#31516f"/><stop offset="1" stop-color="#223b54"/>
  </linearGradient>
  <radialGradient id="lampGreenOn" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#e8ffe9"/><stop offset="0.45" stop-color="#55e079"/><stop offset="1" stop-color="#128b3c"/></radialGradient>
  <radialGradient id="lampRedOn" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#ffeceb"/><stop offset="0.45" stop-color="#ff6b5f"/><stop offset="1" stop-color="#b3201a"/></radialGradient>
  <linearGradient id="btnRed" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#ff8a7a"/><stop offset="0.45" stop-color="#e33b31"/><stop offset="1" stop-color="#9a1d18"/></linearGradient>
  <linearGradient id="btnGreen" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#8df0a1"/><stop offset="0.45" stop-color="#22a552"/><stop offset="1" stop-color="#126b33"/></linearGradient>
  <linearGradient id="btnYellow" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#ffe890"/><stop offset="0.45" stop-color="#e5ae21"/><stop offset="1" stop-color="#9a6d0e"/></linearGradient>
  <linearGradient id="btnBlue" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#a9d8ff"/><stop offset="0.45" stop-color="#2d8fe0"/><stop offset="1" stop-color="#175b99"/></linearGradient>
  <filter id="dropShadow" x="-15%" y="-15%" width="130%" height="140%">
    <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#1b2733" flood-opacity="0.22"/>
  </filter>
  <filter id="wireGlow" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="lampGlow" x="-80%" y="-80%" width="260%" height="260%">
    <feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="softBlur"><feGaussianBlur stdDeviation="1.4"/></filter>
  `;
}

export function renderBoardBase() {
  const rails = RAILS.map(r => `
    <g class="din-rail">
      <rect x="${r.x}" y="${r.y - 15}" width="${r.w}" height="30" rx="3" fill="#5e6b78" opacity="0.22" transform="translate(0,3)"/>
      <rect x="${r.x}" y="${r.y - 15}" width="${r.w}" height="30" rx="3" fill="url(#railMetal)" stroke="#8e9aa7" stroke-width="1"/>
      <rect x="${r.x + 2}" y="${r.y - 13}" width="${r.w - 4}" height="26" fill="url(#railSlots)" opacity="0.9"/>
      <line x1="${r.x + 4}" y1="${r.y - 11.5}" x2="${r.x + r.w - 4}" y2="${r.y - 11.5}" stroke="#ffffff" stroke-width="1.2" opacity="0.75"/>
      <line x1="${r.x + 4}" y1="${r.y + 12}" x2="${r.x + r.w - 4}" y2="${r.y + 12}" stroke="#6d7a88" stroke-width="1" opacity="0.7"/>
      <rect x="${r.x}" y="${r.y - 15}" width="${r.w}" height="30" rx="3" fill="none" stroke="#ffffff" stroke-width="0.6" opacity="0.5"/>
    </g>`).join('');
  // —— 图纸对应分区：左列主回路 / 中间走线走廊 / 右列控制回路 ——
  const zone = (x, y, w, h, fill, tagX, tagW, tag, tagFill) => `
    <g class="zone-frame">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${fill}" stroke="#9fb3c8" stroke-width="1.2" stroke-dasharray="10 8"/>
      <rect x="${tagX}" y="${y + 8}" width="${tagW}" height="24" rx="12" fill="${tagFill}" stroke="#ffffff" stroke-width="1" opacity="0.94"/>
      <text x="${tagX + 14}" y="${y + 24.5}" font-size="11.2" font-weight="800" fill="#ffffff" letter-spacing="0.3">${tag}</text>
    </g>`;
  // 左侧主回路 6 步速记（对应纸质图纸自上而下；每块带浅色底板，避免压在导轨上看不清）
  const notePill = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#ffffff" fill-opacity="0.9" stroke="#c3d1de" stroke-width="0.9"/>`;
  const mainSteps = [
    [152, '① 电源 + 断路器', 'PWR 三相五线 → QF1 3P'],
    [408, '② 主回路熔断器', 'FU1 三相（L1 / L2 / L3）'],
    [684, '③ 交流接触器', 'KM1 主触点 + 线圈 + 辅助'],
    [960, '④ 电流互感器 + 电流表', 'TA 串主回路；S1/S2 → 电流表'],
    [1216, '⑤ 热继电器', 'FR 主回路 + 95-96 常闭'],
    [1560, '⑥ 电动机', 'M 三相绕组 U/V/W + PE'],
  ].map(([cy, title, sub]) => `
    <g class="zone-note">
      ${notePill(38, cy - 21, 208, 40)}
      <circle cx="60" cy="${cy - 1}" r="10.5" fill="#ffffff" stroke="#8fa7bf" stroke-width="1.2"/>
      <text x="60" y="${cy + 3}" text-anchor="middle" font-size="10.8" font-weight="800" fill="#2b6cb0">${title.slice(0, 1)}</text>
      <text x="80" y="${cy - 2}" font-size="10.2" font-weight="800" fill="#3a536b">${title.slice(2)}</text>
      <text x="80" y="${cy + 12}" font-size="8.2" font-weight="600" fill="#6f8296">${sub}</text>
    </g>`).join('');
  // 右侧控制回路 3 步 + 回线说明
  const ctrlSteps = [
    [408, '① 控制熔断器', 'FU2 两相取电 L1 / L2'],
    [684, '② 停止按钮', 'SB2 红色 · 常闭 NC（1-2）'],
    [964, '③ 启动按钮', 'SB1 绿色 · 常开 NO（3-4）'],
  ].map(([cy, title, sub]) => `
    <g class="zone-note">
      ${notePill(1694, cy - 21, 276, 40)}
      <circle cx="1716" cy="${cy - 1}" r="10.5" fill="#ffffff" stroke="#8fa7bf" stroke-width="1.2"/>
      <text x="1716" y="${cy + 3}" text-anchor="middle" font-size="10.8" font-weight="800" fill="#1c7a6e">${title.slice(0, 1)}</text>
      <text x="1736" y="${cy - 2}" font-size="10.2" font-weight="800" fill="#35555b">${title.slice(2)}</text>
      <text x="1736" y="${cy + 12}" font-size="8.2" font-weight="600" fill="#6f8296">${sub}</text>
    </g>`).join('');
  const returnNote = `
    <g class="zone-note">
      ${notePill(1694, 1128, 276, 112)}
      <circle cx="1716" cy="1148" r="10.5" fill="#ffffff" stroke="#8fa7bf" stroke-width="1.2"/>
      <text x="1716" y="1152" text-anchor="middle" font-size="10.8" font-weight="800" fill="#1c7a6e">④</text>
      <text x="1736" y="1145" font-size="10.2" font-weight="800" fill="#35555b">回线到主回路</text>
      <text x="1736" y="1159" font-size="8.2" font-weight="600" fill="#6f8296">经走线走廊折回左列</text>
      <line x1="1736" y1="1166" x2="1958" y2="1166" stroke="#d3dee8" stroke-width="0.8"/>
      <text x="1736" y="1180" font-size="8.6" font-weight="700" fill="#4f6477">KM1:A2 → FU2:4</text>
      <text x="1736" y="1195" font-size="8.6" font-weight="700" fill="#4f6477">SB1:4 / 14NO → KM1:A1</text>
      <text x="1736" y="1210" font-size="8.6" font-weight="700" fill="#4f6477">SB1:3 → KM1:13（自锁上端）</text>
      <text x="1736" y="1225" font-size="8.6" font-weight="700" fill="#4f6477">FU2:2 → FR:95；FR:96 → SB2:1</text>
    </g>`;
  return `
    <rect x="0" y="0" width="${BOARD.width}" height="${BOARD.height}" fill="#eef1f4"/>
    <rect x="0" y="0" width="${BOARD.width}" height="${BOARD.height}" fill="url(#grid8)"/>
    <rect x="0" y="0" width="${BOARD.width}" height="${BOARD.height}" fill="url(#grid80)"/>
    <rect x="8" y="8" width="${BOARD.width - 16}" height="${BOARD.height - 16}" rx="8" fill="none" stroke="#c7d0d9" stroke-width="1.2"/>
    <rect x="0" y="0" width="${BOARD.width}" height="28" fill="#e7ebef" opacity="0.65"/>
    <text x="24" y="19" font-size="10.5" fill="#727f8c" font-weight="600" letter-spacing="1.2">K31-04 · 带熔断器（断路器）、仪表、电流互感器的三相异步电动机电路 · 左列主回路 / 右列控制回路 · 8px 栅格 / 正交布线</text>
    ${rails}
    ${zone(24, 40, 1296, 1704, 'rgba(43, 123, 240, 0.028)', 724, 566, '主回路（左列）· 电源 PWR + QF1 → FU1 → KM1 → TA1–3 / A1–3 → FR → M', '#2b6cb0')}
    ${zone(1536, 40, 440, 1704, 'rgba(20, 150, 130, 0.03)', 1598, 316, '控制回路（右列）· FU2 → SB2 停止 → SB1 启动', '#14857a')}
    <g class="zone-corridor">
      <line x1="1332" y1="48" x2="1332" y2="1736" stroke="#9fb3c8" stroke-width="1.2" stroke-dasharray="4 10" opacity="0.85"/>
      <line x1="1524" y1="48" x2="1524" y2="1736" stroke="#9fb3c8" stroke-width="1.2" stroke-dasharray="4 10" opacity="0.85"/>
      <text x="1428" y="66" text-anchor="middle" font-size="11.5" font-weight="800" fill="#5c7083" letter-spacing="2">走线走廊</text>
      <text x="1428" y="84" text-anchor="middle" font-size="8.6" font-weight="600" fill="#8798a8">控制线回左列：</text>
      <text x="1428" y="97" text-anchor="middle" font-size="8.6" font-weight="600" fill="#8798a8">KM1 线圈 / 自锁 · FR 95-96</text>
      <path d="M 1470 118 H 1388 M 1396 111 L 1388 118 L 1396 125" fill="none" stroke="#9fb3c8" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    ${mainSteps}
    ${ctrlSteps}
    ${returnNote}
  `;
}

/* ------------------------------------------------------------------ */
/* 通用小部件                                                          */
/* ------------------------------------------------------------------ */
function portEl(p, inset = 0) {
  const { x, y } = p;
  return `<g class="terminal" data-terminal="${p.id}" data-comp="${p.comp}" data-side="${p.side}">
    <circle class="terminal-halo" cx="${x}" cy="${y}" r="12.5" fill="none" stroke="transparent" stroke-width="2"/>
    <circle class="terminal-ring" cx="${x}" cy="${y}" r="8.8" fill="#cfd6dd" stroke="#596571" stroke-width="1.3"/>
    <circle cx="${x}" cy="${y}" r="6.6" fill="url(#screwMetal)" stroke="#7f8a95" stroke-width="0.8"/>
    <g transform="rotate(${(p.x + p.y) % 35 - 17} ${x} ${y})" pointer-events="none">
      <path d="M ${x - 4.3} ${y} H ${x + 4.3} M ${x} ${y - 4.3} V ${y + 4.3}" stroke="#5f6a75" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M ${x - 3.6} ${y - 0.6} H ${x + 3.6}" stroke="#eef2f5" stroke-width="0.55" opacity="0.7"/>
    </g>
    <circle class="terminal-hit" data-terminal="${p.id}" cx="${x}" cy="${y}" r="15" fill="transparent" pointer-events="all"/>
  </g>`;
}

function portsFor(compId) {
  return compPorts(compId).map(p => portEl(p)).join('');
}

function label(x, y, text, opts = {}) {
  const { size = 9.5, fill = '#3b4652', weight = 600, anchor = 'middle', family = 'inherit', opacity = 1, spacing = 0 } = opts;
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}" opacity="${opacity}" letter-spacing="${spacing}">${text}</text>`;
}

function screwDecor(cx, cy, r = 4.2, rot = 0) {
  return `<g transform="rotate(${rot} ${cx} ${cy})">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#screwMetal)" stroke="#6d7883" stroke-width="0.7"/>
    <path d="M ${cx - r * 0.62} ${cy} H ${cx + r * 0.62} M ${cx} ${cy - r * 0.62} V ${cy + r * 0.62}" stroke="#5b6671" stroke-width="1.1" stroke-linecap="round"/>
  </g>`;
}

function topScrew(x, y) { return screwDecor(x, y, 4.4, 15); }

/* ------------------------------------------------------------------ */
/* 各元件                                                              */
/* ------------------------------------------------------------------ */
function renderPower(c) {
  const { x, y, w, h } = c.rect;
  const bars = c.ports.map(p => {
    const key = p.port;
    const lefts = { L1: 14, L2: 14, L3: 14, N: 22, PE: 16 };
    return `<g>
      <rect x="${x + lefts[key]}" y="${p.y - 8}" width="46" height="16" rx="4" fill="#2d3742" stroke="#1e262e" stroke-width="0.8"/>
      ${label(x + lefts[key] + 23, p.y + 3.8, key, { size: 10, fill: '#ffffff', weight: 700, spacing: 0.6 })}
      <rect x="${x + 62}" y="${p.y - 7}" width="152" height="14" rx="3" fill="url(#bus${key})" stroke="#1b232b" stroke-width="0.9"/>
      <rect x="${x + 64}" y="${p.y - 5.6}" width="146" height="2.6" rx="1.3" fill="#ffffff" opacity="0.38"/>
      <rect x="${x + 206}" y="${p.y - 9}" width="16" height="18" rx="2.5" fill="url(#brass)" stroke="#6e521e" stroke-width="0.8"/>
    </g>`;
  }).join('');
  return `<g class="component" data-comp="PWR" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="11" fill="url(#housingDark)" stroke="#1a222a" stroke-width="1.4"/>
    <rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}" rx="8" fill="#f8fafb" stroke="#aab5c0" stroke-width="1"/>
    <rect x="${x + 10}" y="${y + 7}" width="${w - 20}" height="18" rx="4" fill="#33404c"/>
    ${label(x + w / 2, y + 20, '电源排 · 3~ 380V 50Hz', { size: 9, fill: '#f2f6fa', weight: 700, spacing: 0.4 })}
    <rect x="${x + 8}" y="${y + 26}" width="${w - 20}" height="114" rx="6" fill="#eef3f7" stroke="#bcc8d3" stroke-width="0.8" opacity="0.75"/>
    ${bars}
    <rect x="${x + 10}" y="${y + 145}" width="${w - 24}" height="8" rx="3" fill="#cfd7df" opacity="0.8"/>
    ${portsFor('PWR')}
  </g>`;
}

function renderBreaker(c) {
  const { x, y, w, h } = c.rect;
  const is3 = c.poles === 3;
  const centers = c.ports.filter(p => p.side === 'top').map(p => p.x);
  const modW = is3 ? 52 : 60, gap = 4;
  const totalW = centers.length * modW + (centers.length - 1) * gap;
  const startX = x + (w - totalW) / 2;
  const cx = x + w / 2;
  const handleY = y + (is3 ? 80 : 64);
  const handleW = totalW - (is3 ? 22 : 14);
  const topLabels = is3 ? ['L1', 'L2', 'L3'] : ['L', 'N'];
  const botLabels = is3 ? ['T1', 'T2', 'T3'] : ['T1', 'T2'];
  const modules = centers.map((pcx, i) => {
    const mx = startX + i * (modW + gap);
    return `<g>
      <rect x="${mx}" y="${y + 5}" width="${modW}" height="${h - 10}" rx="4" fill="url(#moduleFace)" stroke="#8894a0" stroke-width="1"/>
      <rect x="${mx + 1.5}" y="${y + 6.5}" width="${modW - 3}" height="4" rx="2" fill="#ffffff" opacity="0.85"/>
      <rect x="${mx + 7}" y="${y + 7}" width="${modW - 14}" height="15" rx="2.5" fill="#2f3943"/>
      <rect x="${mx + 7}" y="${y + h - 22}" width="${modW - 14}" height="15" rx="2.5" fill="#2f3943"/>
      ${topScrew(pcx, y + 14.5)}
      ${topScrew(pcx, y + h - 14.5)}
      ${label(pcx, y + 35, topLabels[i], { size: 8.5, fill: '#4b5865', weight: 700 })}
      ${label(pcx, y + h - 27, botLabels[i], { size: 8.5, fill: '#4b5865', weight: 700 })}
      <rect x="${mx + modW / 2 - 4}" y="${y + h * 0.5 - 2}" width="8" height="30" rx="3" fill="#c4ccd4" opacity="0.6"/>
    </g>`;
  }).join('');
  const windowY = y + (is3 ? 41 : 34);
  // 铭牌位置：放在第 3 极模块下方与外壳之间（不与拨柄重叠）
  return `<g class="component breaker" data-comp="${c.id}" data-qf-state="on" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="url(#breakerBody)" stroke="#1d252d" stroke-width="1.5"/>
    <rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" rx="5" fill="none" stroke="#7f8b97" stroke-width="0.7" opacity="0.55"/>
    ${modules}
    <!-- 状态指示窗 -->
    <rect x="${cx - 31}" y="${windowY}" width="62" height="14" rx="4" fill="#1e262e" stroke="#0f151b" stroke-width="0.9"/>
    <rect class="status-on" x="${cx - 28}" y="${windowY + 3}" width="26" height="8" rx="2.5" fill="#28c76f"/>
    <rect class="status-off" x="${cx + 2}" y="${windowY + 3}" width="26" height="8" rx="2.5" fill="#ef4b42"/>
    ${label(cx - 15, windowY + 10, 'ON', { size: 6.8, fill: '#062e17', weight: 800 })}
    ${label(cx + 15, windowY + 10, 'OFF', { size: 6.8, fill: '#3b0907', weight: 800 })}
    <!-- 联体拨柄 -->
    <g class="breaker-handle" data-handle="${c.id}">
      <rect x="${cx - handleW / 2}" y="${handleY - 9}" width="${handleW}" height="18" rx="5" fill="#0f1419" opacity="0.35" transform="translate(0,2.5)"/>
      <rect x="${cx - handleW / 2}" y="${handleY - 9}" width="${handleW}" height="18" rx="5" fill="url(#handleGrad)" stroke="#0d1217" stroke-width="1"/>
      <rect x="${cx - handleW / 2 + 4}" y="${handleY - 6.8}" width="${handleW - 8}" height="2.6" rx="1.3" fill="#9ba7b4" opacity="0.55"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<line x1="${cx - handleW / 2 + 12 + i * ((handleW - 24) / 7)}" y1="${handleY - 3.5}" x2="${cx - handleW / 2 + 12 + i * ((handleW - 24) / 7)}" y2="${handleY + 3.5}" stroke="#b9c4ce" stroke-width="1.4" opacity="0.65"/>`).join('')}
      <circle cx="${cx}" cy="${handleY}" r="4.2" fill="#e9eef2" stroke="#0e141a" stroke-width="0.8"/>
    </g>
    ${label(cx, y + h - 28, 'QF1 · 3P C16 · 断路器', { size: 7.8, fill: '#d6dee6', weight: 700, spacing: 0.4 })}
    <circle class="trip-ring" cx="${cx}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.47}" fill="none" stroke="#ef3e36" stroke-width="4" opacity="0"/>
    ${portsFor(c.id)}
  </g>`;
}

function renderFuse(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const poles = top.map((p, i) => {
    const px = p.x;
    const wy = y + 48;
    return `<g class="fuse-pole" data-pole="${i + 1}">
      <!-- 瓷管 -->
      <rect x="${px - 17}" y="${y + 23}" width="34" height="${h - 46}" rx="7" fill="url(#ceramic)" stroke="#a89b82" stroke-width="1.1"/>
      <rect x="${px - 13}" y="${y + 27}" width="6" height="${h - 54}" rx="3" fill="#ffffff" opacity="0.5"/>
      <!-- 两端金属帽 -->
      <rect x="${px - 18}" y="${y + 10}" width="36" height="15" rx="3.5" fill="url(#railMetal)" stroke="#77838f" stroke-width="1"/>
      <rect x="${px - 18}" y="${y + h - 25}" width="36" height="15" rx="3.5" fill="url(#railMetal)" stroke="#77838f" stroke-width="1"/>
      <circle cx="${px}" cy="${y + 17.5}" r="2.8" fill="url(#screwMetal)" stroke="#5f6a75" stroke-width="0.6"/>
      <circle cx="${px}" cy="${y + h - 17.5}" r="2.8" fill="url(#screwMetal)" stroke="#5f6a75" stroke-width="0.6"/>
      <!-- 熔断指示窗 -->
      <rect x="${px - 10}" y="${wy}" width="20" height="44" rx="5" fill="#232c35" stroke="#0f151b" stroke-width="0.9"/>
      <rect class="fuse-ind" x="${px - 6.5}" y="${wy + 4}" width="13" height="36" rx="3.5" fill="#3a4652"/>
      <line x1="${px}" y1="${wy + 8}" x2="${px}" y2="${wy + 36}" stroke="#ffcf7a" stroke-width="1.6" stroke-linecap="round" opacity="0.9"/>
      <circle cx="${px}" cy="${wy + 22}" r="2.6" fill="#ffb24d" opacity="0.95"/>
      <!-- 编号 -->
      ${label(px, y + 40, top[i].port, { size: 8.4, fill: '#3d4956', weight: 800 })}
      ${label(px, y + h - 30, bot[i].port, { size: 8.4, fill: '#3d4956', weight: 800 })}
    </g>`;
  }).join('');
  return `<g class="component fuse" data-comp="${c.id}" filter="url(#dropShadow)">
    <rect x="${x}" y="${y + 4}" width="${w}" height="${h - 8}" rx="9" fill="#39434e" stroke="#1a222a" stroke-width="1.5"/>
    <rect x="${x + 4}" y="${y + 8}" width="${w - 8}" height="${h - 16}" rx="6" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>
    ${poles}
    <text x="${x + 11}" y="${y + h / 2}" font-size="7.4" font-weight="800" fill="#5d6a77" letter-spacing="0.6" text-anchor="middle" transform="rotate(-90 ${x + 11} ${y + h / 2})">${c.id} · 熔断器</text>
    ${portsFor(c.id)}
  </g>`;
}

function renderContactor(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  const id = c.id;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const topLabels = ['L1', 'L2', 'L3', '13', '21', 'A1'];
  const botLabels = ['T1', 'T2', 'T3', '14', '22', 'A2'];
  const topKind = ['main', 'main', 'main', 'NO', 'NC', 'COIL'];
  const botKind = ['main', 'main', 'main', 'NO', 'NC', 'COIL'];
  const kindFill = { main: '#34404c', NO: '#1f6b46', NC: '#8a5a12', COIL: '#1d4f8a' };
  const makePill = (p, txt, kind, side) => {
    const yy = side === 'top' ? p.y + 16 : p.y - 16;
    return `<g>
      <rect x="${p.x - 14}" y="${yy - 7.5}" width="28" height="11.5" rx="2.6" fill="${kindFill[kind]}" stroke="#0f161d" stroke-width="0.6"/>
      ${label(p.x, yy + 0.8, txt, { size: 7.6, fill: '#ffffff', weight: 800 })}
    </g>`;
  };
  const coilPills = `
    <rect x="${x + 16}" y="${y + 130}" width="58" height="44" rx="5" fill="#28333e" stroke="#11181f" stroke-width="1"/>
    ${label(x + 45, y + 144, 'COIL', { size: 7, fill: '#aebbc7', weight: 700, spacing: 0.8 })}
    ${label(x + 45, y + 158, 'A1 ⏚ A2', { size: 7.4, fill: '#f4f7fa', weight: 700 })}
    <path d="M ${x + 34} ${y + 167} q 4 -6 8 0 q 4 6 8 0" fill="none" stroke="#e1a545" stroke-width="1.3"/>
  `;
  const mainWindows = [0, 1, 2].map(i => {
    const wx = x + w - 42 - (2 - i) * 26, wy = y + 132;
    return `<g>
      <rect x="${wx - 9}" y="${wy}" width="18" height="30" rx="3.5" fill="#222b34" stroke="#0f151b" stroke-width="0.9"/>
      <rect class="contact-glow" x="${wx - 6}" y="${wy + 5}" width="12" height="20" rx="2.5" fill="#ff9b45" opacity="0.12"/>
      <rect class="contact-bridge" x="${wx - 4.5}" y="${wy + 9}" width="9" height="12" rx="1.8" fill="#c7d0d8"/>
      <circle cx="${wx}" cy="${wy + 15}" r="1.7" fill="#6a7682"/>
    </g>`;
  }).join('');
  return `<g class="component contactor" data-comp="${id}" data-km="${id}" data-energized="false" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="url(#contactorOuter)" stroke="#77838f" stroke-width="1.5"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="9" fill="url(#contactorFace)" stroke="#b1bbc5" stroke-width="0.9"/>
    <rect x="${x + 15}" y="${y + 31}" width="${w - 30}" height="31" rx="5" fill="#34414d" stroke="#18212a" stroke-width="1"/>
    ${label(cx, y + 45, `${id} · 交流接触器`, { size: 11.5, fill: '#ffffff', weight: 800, spacing: 0.7 })}
    ${label(cx, y + 57, 'CJX2-1210 · 线圈 380V~ · 3NO+1NO', { size: 6.8, fill: '#b9c5d0', weight: 600 })}
    ${top.map((p, i) => makePill(p, topLabels[i], topKind[i], 'top')).join('')}
    ${bot.map((p, i) => makePill(p, botLabels[i], botKind[i], 'bottom')).join('')}
    <!-- 吸合指示窗与舌头 -->
    <rect x="${cx - 44}" y="${y + 68}" width="88" height="48" rx="6" fill="#1c252e" stroke="#0b1015" stroke-width="1.2"/>
    <rect x="${cx - 40}" y="${y + 72}" width="80" height="40" rx="4" fill="#10171d"/>
    <g clip-path="url(#tongueClip${id})">
      <g class="km-tongue" data-tongue="${id}">
        <rect x="${cx - 15}" y="${y + 70}" width="30" height="43" rx="5" fill="url(#tongueGrad)" stroke="#8d6e35" stroke-width="1"/>
        <rect class="tongue-face" x="${cx - 11}" y="${y + 75}" width="22" height="20" rx="3" fill="#ffb066" opacity="0.18" stroke="#ffb066" stroke-width="1"/>
        <line x1="${cx - 8}" y1="${y + 86}" x2="${cx + 8}" y2="${y + 86}" stroke="#fff7e8" stroke-width="1.2" opacity="0.55"/>
        <line x1="${cx - 8}" y1="${y + 94}" x2="${cx + 8}" y2="${y + 94}" stroke="#fff7e8" stroke-width="1.2" opacity="0.4"/>
      </g>
    </g>
    <clipPath id="tongueClip${id}"><rect x="${cx - 40}" y="${y + 72}" width="80" height="40" rx="4"/></clipPath>
    <path d="M ${cx - 32} ${y + 76} h 10 M ${cx + 22} ${y + 76} h 10" stroke="#ff8b45" stroke-width="1.6" opacity="0.35"/>
    ${label(cx, y + 127, '吸合指示', { size: 6.8, fill: '#b07835', weight: 700, spacing: 0.8 })}
    ${coilPills}
    ${mainWindows}
    ${label(x + 86, y + 152, '主触点', { size: 6.4, fill: '#7b8793', weight: 700, spacing: 0.4 })}
    <rect x="${x + 14}" y="${y + 180}" width="${w - 28}" height="2" rx="1" fill="#bcc6cf"/>
    <rect x="${x + 14}" y="${y + 180}" width="${w - 28}" height="2" rx="1" fill="#ffffff" opacity="0.5"/>
    ${portsFor(id)}
  </g>`;
}

function renderCT(c) {
  const { x, y, w, h } = c.rect;
  const p1 = c.ports.find(p => p.port === 'P1');
  const px = p1.x, py = y + 64;
  const idx = c.id.slice(2);
  // 二次侧引线：从铁芯右侧绕组到右边缘 S1 / S2 端子
  const s1 = c.ports.find(p => p.port === 'S1'), s2 = c.ports.find(p => p.port === 'S2');
  return `<g class="component ct" data-comp="${c.id}" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#3b4652" stroke="#1a222a" stroke-width="1.4"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="6" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>
    <!-- 穿芯一次导体（与 P1/P2 直通） -->
    <rect x="${px - 5}" y="${y + 4}" width="10" height="${h - 8}" rx="3" fill="url(#copper)" stroke="#7a3f18" stroke-width="0.9"/>
    <rect x="${px - 2}" y="${y + 8}" width="1.8" height="${h - 16}" fill="#ffe6cf" opacity="0.55"/>
    <!-- 环形铁芯 -->
    <path d="M ${px} ${py - 34} a 34 34 0 1 0 0.01 0 Z M ${px} ${py - 17} a 17 17 0 1 1 -0.01 0 Z" fill="url(#coreIron)" fill-rule="evenodd" stroke="#39434e" stroke-width="1.2"/>
    <circle cx="${px}" cy="${py}" r="25.5" fill="none" stroke="#6d7b89" stroke-width="5" stroke-dasharray="2.4 2.6" opacity="0.55"/>
    <!-- 二次绕组示意（铁芯右半边） -->
    <path d="M ${px + 12} ${py - 28} A 31 31 0 0 1 ${px + 12} ${py + 28}" fill="none" stroke="#c9853d" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="2 4.4" opacity="0.9"/>
    <!-- 二次侧端子到铁芯的引线 -->
    <path d="M ${px + 17} ${py - 14} C ${px + 52} ${py - 20}, ${x + w - 40} ${s1.y - 6}, ${x + w - 14} ${s1.y}" fill="none" stroke="#222a32" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/>
    <path d="M ${px + 17} ${py + 14} C ${px + 52} ${py + 20}, ${x + w - 40} ${s2.y + 6}, ${x + w - 14} ${s2.y}" fill="none" stroke="#222a32" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/>
    <!-- 铭牌 -->
    <rect x="${x + 88}" y="${y + 10}" width="52" height="16" rx="3.5" fill="#33404c"/>
    ${label(x + 114, y + 22, `${c.id} · ${idx}相`, { size: 7.8, fill: '#ffffff', weight: 800, spacing: 0.2 })}
    ${label(x + 114, y + 38, '电流互感器', { size: 6.8, fill: '#4d5a67', weight: 700 })}
    ${label(x + 114, y + 48, '400/5A · 0.5级', { size: 6.2, fill: '#68747f', weight: 600 })}
    ${label(px, y + 18, 'P1', { size: 7.6, fill: '#3d4956', weight: 800 })}
    ${label(px, y + h - 10, 'P2', { size: 7.6, fill: '#3d4956', weight: 800 })}
    ${label(x + 22, y + h - 10, '一次侧', { size: 6.8, fill: '#8a5a12', weight: 800 })}
    ${label(x + w - 22, y + s1.y - 16, 'S1', { size: 7.2, fill: '#3d4956', weight: 800 })}
    ${label(x + w - 22, y + s2.y - 16, 'S2', { size: 7.2, fill: '#3d4956', weight: 800 })}
    ${label(x + w - 26, y + 16, '二次侧', { size: 6.4, fill: '#1d5a8a', weight: 800 })}
    ${portsFor(c.id)}
  </g>`;
}

function renderMeter(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  const p1 = c.ports.find(p => p.port === '1');
  const cy = y + 46, r = 34;
  // 圆弧刻度
  let ticks = '';
  for (let i = 0; i <= 10; i++) {
    const ang = (-200 + i * 22) * Math.PI / 180;
    const r1 = r - 7, r2 = r - (i % 5 === 0 ? 1.5 : 3.5);
    ticks += `<line x1="${(cx + Math.cos(ang) * r1).toFixed(1)}" y1="${(cy + Math.sin(ang) * r1).toFixed(1)}" x2="${(cx + Math.cos(ang) * r2).toFixed(1)}" y2="${(cy + Math.sin(ang) * r2).toFixed(1)}" stroke="#46525e" stroke-width="${i % 5 === 0 ? 1.3 : 0.8}"/>`;
  }
  return `<g class="component ammeter" data-comp="${c.id}" data-meter="${c.id}" data-live="false" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#2f3943" stroke="#161d24" stroke-width="1.5"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="6" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>
    <!-- 表盘 -->
    <circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="#c9d1d9" stroke="#7f8b96" stroke-width="1"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#meterDial)" stroke="#55616d" stroke-width="1.2"/>
    ${ticks}
    <path d="M ${cx - 11} ${cy - 12} A 18 18 0 0 1 ${cx + 11} ${cy - 12}" fill="none" stroke="#d0352c" stroke-width="2"/>
    <g class="meter-needle" data-needle="${c.id}" style="transform-origin: ${cx}px ${cy + 8}px; transform: rotate(-62deg)">
      <line x1="${cx}" y1="${cy + 8}" x2="${cx}" y2="${cy - 26}" stroke="#1c242c" stroke-width="1.8" stroke-linecap="round"/>
    </g>
    <circle cx="${cx}" cy="${cy + 8}" r="4.2" fill="#39434e" stroke="#0d1217" stroke-width="0.8"/>
    <text x="${cx}" y="${cy - 10}" text-anchor="middle" font-size="12" font-weight="800" fill="#1c2833" font-family="Georgia, 'Times New Roman', serif">A</text>
    <!-- 读数窗 -->
    <rect x="${x + 10}" y="${y + 90}" width="${w - 20}" height="22" rx="4" fill="#10171d" stroke="#0b1015" stroke-width="1"/>
    <text class="ammeter-readout" data-reading="${c.id}" x="${cx}" y="${y + 105.5}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#8fe3b0" font-family="'Consolas', 'Courier New', monospace">0.00 A</text>
    ${label(cx, y + 20, c.id, { size: 8.6, fill: '#33404c', weight: 800 })}
    <circle cx="${x + 14}" cy="${y + 14}" r="3.2" fill="#c7d0d8" stroke="#6d7883" stroke-width="0.7"/>
    <circle cx="${x + w - 14}" cy="${y + 14}" r="3.2" fill="#c7d0d8" stroke="#6d7883" stroke-width="0.7"/>
    ${portsFor(c.id)}
  </g>`;
}

function renderRelay(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const portX = (port) => c.ports.find(p => p.port === port)?.x ?? cx;
  const dialCx = x + 56, dialCy = y + 88, dialR = 22;
  let ticks = '';
  for (let i = 0; i < 9; i++) {
    const ang = (-210 + i * 30) * Math.PI / 180;
    const r1 = dialR + 5, r2 = dialR + 9;
    ticks += `<line x1="${(dialCx + Math.cos(ang) * r1).toFixed(1)}" y1="${(dialCy + Math.sin(ang) * r1).toFixed(1)}" x2="${(dialCx + Math.cos(ang) * r2).toFixed(1)}" y2="${(dialCy + Math.sin(ang) * r2).toFixed(1)}" stroke="#5e6b78" stroke-width="1.1"/>`;
  }
  return `<g class="component relay" data-comp="FR" data-fr-state="normal" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="url(#relayOuter)" stroke="#161d24" stroke-width="1.5"/>
    <rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}" rx="7" fill="url(#relayFace)" stroke="#aab4be" stroke-width="0.9"/>
    <rect x="${x + 18}" y="${y + 26}" width="${w - 36}" height="26" rx="4" fill="#33404c"/>
    ${label(cx, y + 38, 'FR · 热继电器', { size: 10.5, fill: '#ffffff', weight: 800, spacing: 0.6 })}
    ${label(cx, y + 48, 'JR36-20 · 0.63–5A · 三极', { size: 6.5, fill: '#bcc8d3', weight: 600 })}
    ${top.map((p, i) => label(p.x, y + 18, p.port, { size: 7.8, fill: '#3d4956', weight: 800 })).join('')}
    ${bot.map((p, i) => label(p.x, y + h - 17, p.port, { size: 7.8, fill: '#3d4956', weight: 800 })).join('')}
    ${label((portX('95') + portX('96')) / 2, y + 68, '95进 96出', { size: 6.2, fill: '#8a5a12', weight: 800 })}
    <!-- 整定旋钮 -->
    <circle cx="${dialCx}" cy="${dialCy}" r="${dialR + 12}" fill="#dfe5eb" stroke="#b6c0ca" stroke-width="0.8"/>
    ${ticks}
    <circle cx="${dialCx}" cy="${dialCy}" r="${dialR}" fill="#3a4652" stroke="#151c23" stroke-width="1.4"/>
    <circle cx="${dialCx}" cy="${dialCy}" r="${dialR - 4}" fill="url(#handleGrad)" stroke="#0d1217" stroke-width="0.8"/>
    ${Array.from({ length: 12 }, (_, i) => { const ang = i * Math.PI / 6; return `<line x1="${dialCx + Math.cos(ang) * (dialR - 5)}" y1="${dialCy + Math.sin(ang) * (dialR - 5)}" x2="${dialCx + Math.cos(ang) * (dialR - 1)}" y2="${dialCy + Math.sin(ang) * (dialR - 1)}" stroke="#c2ccd5" stroke-width="1.1"/>`; }).join('')}
    <g class="fr-dial" data-dial="FR">
      <line x1="${dialCx}" y1="${dialCy}" x2="${dialCx + 11}" y2="${dialCy - 10}" stroke="#ff6a3d" stroke-width="2.6" stroke-linecap="round"/>
    </g>
    <circle cx="${dialCx}" cy="${dialCy}" r="4" fill="#cfd7de" stroke="#2a333c" stroke-width="0.8"/>
    ${label(dialCx, dialCy + 37, '整定电流', { size: 7, fill: '#4f5c69', weight: 700 })}
    ${label(dialCx, dialCy + 48, 'Ie = 2.5 A', { size: 8.2, fill: '#1e2b37', weight: 800 })}
    <!-- 脱扣指示 -->
    <rect x="${x + 104}" y="${y + 84}" width="68" height="12" rx="3" fill="#2a343e"/>
    <circle class="trip-led" cx="${x + 113}" cy="${y + 90}" r="3.2" fill="#5b2a27"/>
    ${label(x + 140, y + 93.2, 'TRIP', { size: 7, fill: '#f0c3bf', weight: 800, spacing: 0.6 })}
    <!-- STOP 测试键 -->
    <g class="fr-stop" data-fr-action="stop">
      <circle cx="${x + 126}" cy="${y + 116}" r="18" fill="#d1d8df" stroke="#a9b3bc" stroke-width="0.8"/>
      <circle class="fr-stop-btn" cx="${x + 126}" cy="${y + 116}" r="12.5" fill="url(#btnRed)" stroke="#7e1b17" stroke-width="1.1"/>
      <circle cx="${x + 122}" cy="${y + 112}" r="3.2" fill="#ffffff" opacity="0.4"/>
      ${label(x + 126, y + 142, 'STOP', { size: 7.2, fill: '#a51e18', weight: 800, spacing: 0.5 })}
    </g>
    <!-- RESET 复位键 -->
    <g class="fr-reset" data-fr-action="reset">
      <circle cx="${x + 164}" cy="${y + 116}" r="15" fill="#d1d8df" stroke="#a9b3bc" stroke-width="0.8"/>
      <circle class="fr-reset-btn" cx="${x + 164}" cy="${y + 116}" r="10" fill="url(#btnBlue)" stroke="#134a7c" stroke-width="1.1"/>
      <circle cx="${x + 161}" cy="${y + 112.5}" r="2.6" fill="#ffffff" opacity="0.45"/>
      ${label(x + 164, y + 142, 'RESET', { size: 6.8, fill: '#175a94', weight: 800, spacing: 0.2 })}
    </g>
    <rect x="${x + 14}" y="${y + h - 30}" width="${w - 28}" height="2" rx="1" fill="#c2ccd5"/>
    ${portsFor('FR')}
  </g>`;
}

function renderButton(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, capCy = y + 70;
  const top = c.ports.filter(p => p.side === 'top');
  const grad = c.variant === 'stop' ? 'btnRed' : c.variant === 'start' ? 'btnGreen' : 'btnYellow';
  const capStroke = c.variant === 'stop' ? '#771a16' : c.variant === 'start' ? '#0e5a2b' : '#7a560b';
  const title = c.id;
  const sub = c.variant === 'stop' ? '停止 STOP' : c.variant === 'start' ? '启动 START' : '反转 REV';
  const kindText = c.kind === 'NC' ? '常闭 NC' : '常开 NO';
  const tip = c.kind === 'NC' ? '无铁片为常闭' : '有铁片为常开';
  return `<g class="component pushbutton" data-comp="${c.id}" data-button="${c.id}" data-pressed="false" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#49545f" stroke="#1e262e" stroke-width="1.5"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="7" fill="url(#moduleFace)" stroke="#94a0ac" stroke-width="0.9"/>
    <rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="15" rx="3" fill="#2f3a45"/>
    ${label(cx, y + 19, `${title} · ${kindText}`, { size: 7.4, fill: '#f5f8fa', weight: 700, spacing: 0.3 })}
    ${top.map(p => label(p.x, y + 35, p.port, { size: 8.4, fill: '#3d4956', weight: 800 })).join('')}
    <!-- 安装套环 -->
    <circle cx="${cx}" cy="${capCy}" r="28" fill="#b9c3cc" stroke="#7f8b96" stroke-width="1"/>
    <circle cx="${cx}" cy="${capCy}" r="24" fill="#eef1f4" stroke="#9ca8b3" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${capCy}" r="20.5" fill="#1a222a"/>
    <!-- 可按压按钮帽 -->
    <g class="button-cap" data-cap="${c.id}">
      <ellipse cx="${cx}" cy="${capCy + 3}" rx="18.5" ry="18.5" fill="#000000" opacity="0.28"/>
      <circle cx="${cx}" cy="${capCy}" r="18.5" fill="url(#${grad})" stroke="${capStroke}" stroke-width="1.3"/>
      <circle cx="${cx}" cy="${capCy}" r="14" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.28"/>
      <ellipse cx="${cx - 5.5}" cy="${capCy - 7}" rx="6.5" ry="3.8" fill="#ffffff" opacity="0.36" transform="rotate(-28 ${cx - 5.5} ${capCy - 7})"/>
    </g>
    <g class="ring-press" opacity="0">${label(cx, y + 114, sub, { size: 8.4, fill: '#1f7a3f', weight: 800, spacing: 0.2 })}</g>
    ${label(cx, y + 114, sub, { size: 8.4, fill: '#2d3945', weight: 800, spacing: 0.2 })}
    ${label(cx, y + 126, tip, { size: 6.8, fill: '#8a5a12', weight: 700 })}
    ${portsFor(c.id)}
  </g>`;
}

function renderMotor(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, cy = y + 164, r = 94;
  const fins = Array.from({ length: 17 }, (_, i) => {
    const ang = (-150 + i * (300 / 16)) * Math.PI / 180;
    const x1 = cx + Math.cos(ang) * (r - 14), y1 = cy + Math.sin(ang) * (r - 14);
    const x2 = cx + Math.cos(ang) * (r - 3), y2 = cy + Math.sin(ang) * (r - 3);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#1d334a" stroke-width="3.2" stroke-linecap="round" opacity="0.75"/>`;
  }).join('');
  const rotorSpokes = Array.from({ length: 8 }, (_, i) => {
    const ang = i * Math.PI / 4;
    return `<line x1="${(cx + Math.cos(ang) * 38).toFixed(1)}" y1="${(cy + Math.sin(ang) * 38).toFixed(1)}" x2="${(cx + Math.cos(ang) * 68).toFixed(1)}" y2="${(cy + Math.sin(ang) * 68).toFixed(1)}" stroke="#bfd3e5" stroke-width="4" stroke-linecap="round" opacity="0.55"/>`;
  }).join('');
  return `<g class="component motor" data-comp="M" data-motor-state="stopped" data-direction="stopped" filter="url(#dropShadow)">
    <!-- 底座 -->
    <path d="M ${cx - 82} ${cy + 72} L ${cx + 82} ${cy + 72} L ${cx + 96} ${cy + 108} L ${cx - 96} ${cy + 108} Z" fill="#324b63" stroke="#1b2d40" stroke-width="1.4"/>
    <rect x="${cx - 106}" y="${cy + 106}" width="212" height="14" rx="4" fill="#263c52" stroke="#152535" stroke-width="1.3"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="#172a3d" opacity="0.32" transform="translate(0,5)"/>
    <!-- 接线盒 -->
    <rect x="${cx - 100}" y="${y}" width="176" height="56" rx="7" fill="#3d5872" stroke="#1a2c3f" stroke-width="1.4"/>
    <rect x="${cx - 94}" y="${y + 8}" width="164" height="42" rx="5" fill="#557590" stroke="#273f56" stroke-width="0.9"/>
    ${c.ports.map(p => label(p.x, y + 21, p.port, { size: 8.4, fill: '#f3f7fa', weight: 800 })).join('')}
    ${label(cx, y + 42, '接线盒 · U  V  W  PE', { size: 7.6, fill: '#dbe7f0', weight: 700 })}
    <!-- 机身 -->
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#motorBody)" stroke="#16293c" stroke-width="2.4"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 10}" fill="none" stroke="#9ab4cb" stroke-width="1.2" opacity="0.45"/>
    ${fins}
    <!-- 旋转部分 -->
    <g class="motor-rotor" data-rotor="M" style="transform-origin: ${cx}px ${cy}px">
      ${rotorSpokes}
      <circle cx="${cx}" cy="${cy}" r="72" fill="none" stroke="#a8c2d8" stroke-width="2" stroke-dasharray="10 9" opacity="0.45"/>
      <path d="M ${cx} ${cy - 72} l -8 14 l 16 0 z" fill="#ffb24d" stroke="#7d4c10" stroke-width="0.8"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="34" fill="#2b4864" stroke="#142538" stroke-width="1.6"/>
    <circle cx="${cx}" cy="${cy}" r="27" fill="url(#handleGrad)" stroke="#0b131b" stroke-width="1"/>
    <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="25" font-weight="800" fill="#f1f5f8" font-family="Georgia, 'Times New Roman', serif">M</text>
    <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="7.8" font-weight="700" fill="#c9d5e0">3~</text>
    <!-- 铭牌 -->
    <rect x="${cx - 58}" y="${cy + 84}" width="116" height="20" rx="3" fill="#182a3c" stroke="#0c1a28" stroke-width="0.9"/>
    ${label(cx, cy + 97.5, 'YE3-802-4 · 0.55kW · 380V', { size: 7.6, fill: '#e4edf4', weight: 700, spacing: 0.2 })}
    <!-- 状态角标 -->
    <g class="motor-badge">
      <rect x="${cx - 74}" y="${cy - 120}" width="148" height="20" rx="10" fill="#1e2d3b" stroke="#0c141c" stroke-width="1" opacity="0.94"/>
      <circle class="motor-led" cx="${cx - 59}" cy="${cy - 110}" r="4" fill="#ffb24d" opacity="0.35"/>
      <text class="motor-status-text" x="${cx + 5}" y="${cy - 106.4}" text-anchor="middle" font-size="8.6" font-weight="700" fill="#dbe7f0">停转 · 缺相</text>
    </g>
    ${portsFor('M')}
  </g>`;
}

export function renderComponents() {
  return COMPONENTS.map(c => {
    switch (c.type) {
      case 'power': return renderPower(c);
      case 'breaker': return renderBreaker(c);
      case 'fuse': return renderFuse(c);
      case 'contactor': return renderContactor(c);
      case 'ct': return renderCT(c);
      case 'meter': return renderMeter(c);
      case 'relay': return renderRelay(c);
      case 'button': return renderButton(c);
      case 'motor': return renderMotor(c);
      default: return '';
    }
  }).join('\n');
}
