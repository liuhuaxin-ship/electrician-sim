// components.js — 固定布局、端子元数据与高精度 SVG 拟物元件渲染

export const BOARD = { width: 1760, height: 1000, grid: 8 };

/** 导线颜色定义：六种线色严格对应国标习惯与本项目判定口径 */
export const WIRE_COLORS = [
  { key: 'L1', label: '黄 (L1)', short: '黄', stroke: '#d9a514', glow: '#ffd24d', phase: 'L1' },
  { key: 'L2', label: '绿 (L2)', short: '绿', stroke: '#1f9a55', glow: '#59e391', phase: 'L2' },
  { key: 'L3', label: '红 (L3)', short: '红', stroke: '#dc443b', glow: '#ff8178', phase: 'L3' },
  { key: 'N', label: '淡蓝 (N)', short: '淡蓝', stroke: '#3f9ee8', glow: '#8fd0ff', phase: 'N' },
  { key: 'PE', label: '黄绿 (PE)', short: '黄绿', stroke: '#2f9e44', second: '#f0c020', glow: '#a6ec92', phase: 'PE' },
  { key: 'control', label: '黑 (控制线)', short: '黑', stroke: '#222a32', glow: '#8f9fb0', phase: 'control' },
];

export const RAILS = [
  { y: 144, x: 12, w: 1736 },
  { y: 464, x: 12, w: 1736 },
  { y: 804, x: 12, w: 1736 },
];

const P = (comp, port, x, y, side, name, kind, desc) => ({ id: `${comp}:${port}`, comp, port, x, y, side, name, kind, desc });

/* ------------------------------------------------------------------ */
/* 元件几何与端口（坐标全部为 8 的倍数，端口位于壳体边缘）              */
/* ------------------------------------------------------------------ */
const powerPorts = [
  P('PWR', 'L1', 256, 80, 'right', 'L1 相线（黄）', 'source', '三相电源 L1 母排。主回路用黄色线；控制回路经 QF2 的 L 极取电。'),
  P('PWR', 'L2', 256, 104, 'right', 'L2 相线（绿）', 'source', '三相电源 L2 母排，主回路用绿色线。'),
  P('PWR', 'L3', 256, 128, 'right', 'L3 相线（红）', 'source', '三相电源 L3 母排，主回路用红色线。'),
  P('PWR', 'N', 256, 152, 'right', 'N 中性线（淡蓝）', 'source', '工作零线 N 母排。接 QF2 的 N 极进线用淡蓝线；控制回路经 QF2:T2 后按控制线黑色。'),
  P('PWR', 'PE', 256, 176, 'right', 'PE 保护接地（黄绿双色）', 'source', '保护接地母排，只接电动机 PE 与需要接地的金属外壳，用黄绿双色线，严禁与 N 短接。'),
];

const qf1Xs = [552, 608, 664];
const qf1Ports = [
  ...qf1Xs.map((x, i) => P('QF1', `L${i + 1}`, x, 56, 'top', `${['L1', 'L2', 'L3'][i]} 进线端`, 'in', `QF1 第 ${i + 1} 极进线端，来自电源排 ${['L1', 'L2', 'L3'][i]}（${['黄', '绿', '红'][i]}线）。拨柄 ON 时与 T${i + 1} 导通。`)),
  ...qf1Xs.map((x, i) => P('QF1', `T${i + 1}`, x, 216, 'bottom', `${['T1', 'T2', 'T3'][i]} 出线端`, 'out', `QF1 第 ${i + 1} 极出线端，合闸时带 ${['L1', 'L2', 'L3'][i]} 电位，接热继电器 FR 的 ${['L1', 'L2', 'L3'][i]}。`)),
];

const qf2Ports = [
  P('QF2', 'L', 1096, 72, 'top', 'L 极进线', 'in', 'QF2 控制回路 L 极进线，取自电源排 PWR:L1，用黄色线。'),
  P('QF2', 'N', 1160, 72, 'top', 'N 极进线', 'in', 'QF2 控制回路 N 极进线，取自电源排 PWR:N，用淡蓝色线。'),
  P('QF2', 'T1', 1096, 200, 'bottom', 'T1 控制火线出线', 'out', 'QF2 合闸时输出 220V 控制火线（L），此端之后全部为控制线，用黑色线。'),
  P('QF2', 'T2', 1160, 200, 'bottom', 'T2 控制零线出线', 'out', 'QF2 合闸时输出控制零线（N），此端之后属控制回路，用黑色线。'),
];

function contactorPorts(id, xs, y) {
  // 端口 ID 使用电气编号（13/14/21/22），显示名保留 NO/NC 说明
  const idsTop = ['L1', 'L2', 'L3', '13', '21', 'A1'];
  const idsBottom = ['T1', 'T2', 'T3', '14', '22', 'A2'];
  const namesTop = ['L1', 'L2', 'L3', '13NO', '21NC', 'A1'];
  const namesBottom = ['T1', 'T2', 'T3', '14NO', '22NC', 'A2'];
  const descTop = [
    '主触点进线 L1，接热继电器 FR:T1（L1 相，黄线）。',
    '主触点进线 L2，接热继电器 FR:T2（L2 相，绿线）。',
    '主触点进线 L3，接热继电器 FR:T3（L3 相，红线）。',
    '辅助常开触点 13NO：与 14NO 配对。线圈吸合时闭合，用于自锁或反转自锁支路。',
    '辅助常闭触点 21NC：与 22NC 配对。线圈未吸合时闭合，串入对方线圈支路作电气互锁。',
    '线圈接线端 A1（线圈首端），接控制火线侧；A1 与 A2 形成回路时接触器吸合。',
  ];
  const descBottom = [
    '主触点出线 T1：吸合时与 L1 导通，去电动机或换相。',
    '主触点出线 T2：吸合时与 L2 导通。',
    '主触点出线 T3：吸合时与 L3 导通。',
    '辅助常开触点 14NO：与 13NO 配对。线圈吸合时与 13NO 闭合；自锁时 14 接到线圈 A1 侧。',
    '辅助常闭触点 22NC：与 21NC 配对。线圈未吸合时与 21NC 导通；互锁时接对方线圈支路。',
    '线圈接线端 A2（线圈末端），接控制零线 QF2:T2；220V 线圈也可在 A1/A2 间接两个不同相线（380V）。',
  ];
  const ports = [];
  xs.forEach((x, i) => {
    ports.push(P(id, idsTop[i], x, y, 'top', namesTop[i] + (namesTop[i] === '13NO' ? ' 常开' : namesTop[i] === '21NC' ? ' 常闭' : namesTop[i] === 'A1' ? ' 线圈' : ''), namesTop[i] === '13NO' ? 'NO' : namesTop[i] === '21NC' ? 'NC' : namesTop[i] === 'A1' ? 'coil' : 'main', descTop[i]));
    ports.push(P(id, idsBottom[i], x, y + 200, 'bottom', namesBottom[i] + (namesBottom[i] === '14NO' ? ' 常开' : namesBottom[i] === '22NC' ? ' 常闭' : namesBottom[i] === 'A2' ? ' 线圈' : ''), namesBottom[i] === '14NO' ? 'NO' : namesBottom[i] === '22NC' ? 'NC' : namesBottom[i] === 'A2' ? 'coil' : 'main', descBottom[i]));
  });
  return ports;
}

const frPorts = [
  P('FR', 'L1', 760, 360, 'top', 'L1 主回路进线', 'main', '热继电器主回路 L1 进线，接 QF1:T1（黄线）。'),
  P('FR', 'L2', 792, 360, 'top', 'L2 主回路进线', 'main', '热继电器主回路 L2 进线，接 QF1:T2（绿线）。'),
  P('FR', 'L3', 824, 360, 'top', 'L3 主回路进线', 'main', '热继电器主回路 L3 进线，接 QF1:T3（红线）。'),
  P('FR', '95', 872, 360, 'top', '95 常闭控制触点', 'NC', 'FR 控制触点 95：与 96 构成常闭（NC）。未脱扣时 95-96 闭合，串联在控制回路最前端作为过载保护。'),
  P('FR', '97', 904, 360, 'top', '97 常开控制触点', 'NO', 'FR 控制触点 97：与 98 构成常开（NO），脱扣后闭合，可用于报警；本模拟器参考接线不使用。'),
  P('FR', 'T1', 760, 552, 'bottom', 'T1 主回路出线', 'main', '热继电器主回路 L1 出线，接 KM1:L1 与 KM2:L1（黄线）。'),
  P('FR', 'T2', 792, 552, 'bottom', 'T2 主回路出线', 'main', '热继电器主回路 L2 出线，接 KM1:L2 与 KM2:L2（绿线）。'),
  P('FR', 'T3', 824, 552, 'bottom', 'T3 主回路出线', 'main', '热继电器主回路 L3 出线，接 KM1:L3 与 KM2:L3（红线）。'),
  P('FR', '96', 872, 552, 'bottom', '96 常闭控制触点', 'NC', 'FR 控制触点 96：与 95 构成常闭（NC）。未脱扣时与 95 导通，接到 SB1 的 1 端。'),
  P('FR', '98', 904, 552, 'bottom', '98 常开控制触点', 'NO', 'FR 控制触点 98：与 97 构成常开（NO），脱扣后与 97 导通；参考接线不使用。'),
];

function buttonPorts(id, xs, y, kind, label) {
  const up = kind === 'NC' ? ['1', '2'] : ['3', '4'];
  return [
    P(id, up[0], xs[0], y, 'top', `${up[0]} 端（${kind}）`, kind, `${label}：${up[0]}-${up[1]} 为${kind === 'NC' ? '常闭' : '常开'}触点，${kind === 'NC' ? '未按下时闭合，按下时断开' : '未按下时断开，按住时闭合'}。`),
    P(id, up[1], xs[1], y, 'top', `${up[1]} 端（${kind}）`, kind, `${label}：与 ${up[0]} 配对的${kind === 'NC' ? '常闭' : '常开'}触点。`),
    P(id, up[0], xs[0], y + 136, 'bottom', `${up[0]} 端（${kind}）`, kind, `${label} 的 ${up[0]} 端（下侧引出）。`),
    P(id, up[1], xs[1], y + 136, 'bottom', `${up[1]} 端（${kind}）`, kind, `${label} 的 ${up[1]} 端（下侧引出）。`),
  ];
}

function lampPorts(id, x, colorName) {
  return [
    P(id, 'X1', x, 728, 'top', 'X1 灯座进线', 'lamp', `${id} ${colorName}指示灯 X1 端。与 X2 之间加额定电压时发光；参考接法并联在线圈两端。`),
    P(id, 'X2', x, 856, 'bottom', 'X2 灯座出线', 'lamp', `${id} ${colorName}指示灯 X2 端。接控制零线 QF2:T2（黑线）或另一相。`),
  ];
}

const motorPorts = [
  P('M', 'U', 1552, 640, 'top', 'U 相绕组', 'motor', '电动机 U 相绕组出线。正转时接 KM1:T1（L1，黄）；反转时接 KM2:T3（换相后仍为 L1，黄）。'),
  P('M', 'V', 1584, 640, 'top', 'V 相绕组', 'motor', '电动机 V 相绕组出线。正转接 KM1:T2，反转接 KM2:T2，均为 L2（绿）。'),
  P('M', 'W', 1616, 640, 'top', 'W 相绕组', 'motor', '电动机 W 相绕组出线。正转接 KM1:T3（L3，红）；反转接 KM2:T1（换相后为 L3，红）。'),
  P('M', 'PE', 1648, 640, 'top', 'PE 保护接地', 'pe', '电动机外壳保护接地端，只接电源排 PE（黄绿双色线），不参与绕组旋转判据。'),
];

const componentDefs = [
  { id: 'PWR', type: 'power', name: '三相五线电源排', rect: { x: 32, y: 48, w: 224, h: 160 }, ports: powerPorts },
  { id: 'QF1', type: 'breaker', name: '三相主回路断路器', rect: { x: 520, y: 56, w: 176, h: 160 }, ports: qf1Ports, poles: 3 },
  { id: 'QF2', type: 'breaker', name: '控制回路断路器', rect: { x: 1064, y: 72, w: 136, h: 128 }, ports: qf2Ports, poles: 2 },
  { id: 'KM1', type: 'contactor', name: '交流接触器 KM1', rect: { x: 48, y: 352, w: 208, h: 200 }, ports: contactorPorts('KM1', [64, 96, 128, 160, 192, 224], 352) },
  { id: 'KM2', type: 'contactor', name: '交流接触器 KM2', rect: { x: 384, y: 352, w: 208, h: 200 }, ports: contactorPorts('KM2', [400, 432, 464, 496, 528, 560], 352) },
  { id: 'FR', type: 'relay', name: '热继电器 FR', rect: { x: 736, y: 360, w: 184, h: 192 }, ports: frPorts },
  { id: 'SB1', type: 'button', name: '停止按钮 SB1', rect: { x: 1056, y: 392, w: 72, h: 136 }, ports: buttonPorts('SB1', [1072, 1104], 392, 'NC', '红色停止按钮 SB1'), variant: 'stop', kind: 'NC' },
  { id: 'SB2', type: 'button', name: '启动按钮 SB2', rect: { x: 1200, y: 392, w: 72, h: 136 }, ports: buttonPorts('SB2', [1216, 1248], 392, 'NO', '绿色启动按钮 SB2'), variant: 'start', kind: 'NO' },
  { id: 'SB3', type: 'button', name: '反转按钮 SB3', rect: { x: 1344, y: 392, w: 72, h: 136 }, ports: buttonPorts('SB3', [1360, 1392], 392, 'NO', '黄色反转按钮 SB3'), variant: 'reverse', kind: 'NO' },
  { id: 'HL1', type: 'lamp', name: '绿色运行指示灯 HL1', rect: { x: 328, y: 728, w: 80, h: 128 }, ports: lampPorts('HL1', 368, '绿色'), color: 'green' },
  { id: 'HL2', type: 'lamp', name: '红色反转指示灯 HL2', rect: { x: 928, y: 728, w: 80, h: 128 }, ports: lampPorts('HL2', 968, '红色'), color: 'red' },
  { id: 'M', type: 'motor', name: '三相异步电动机 M', rect: { x: 1488, y: 640, w: 224, h: 288 }, ports: motorPorts },
];

export const COMPONENTS = componentDefs;
export const COMPONENT_BY_ID = Object.fromEntries(componentDefs.map(c => [c.id, c]));

export const TERMINAL_LIST = componentDefs.flatMap(c => c.ports);
export const TERMINALS = Object.fromEntries(TERMINAL_LIST.map(p => [p.id, p]));
export const OBSTACLES = componentDefs.map(c => ({ id: c.id, ...c.rect }));

export const MOTOR_CENTER = { x: 1600, y: 804, r: 94 };

export const WIRE_COLOR_BY_KEY = Object.fromEntries(WIRE_COLORS.map(c => [c.key, c]));

export function getTerminal(id) { return TERMINALS[id] || null; }
export function compPorts(compId) { return COMPONENT_BY_ID[compId]?.ports || []; }
export function getPort(id, port) { return TERMINALS[`${id}:${port}`] || null; }
export function terminalLabel(id) {
  const t = TERMINALS[id];
  return t ? `${t.comp}:${t.port}（${t.name}）` : id;
}
export function kindLabel(kind) {
  return ({ NO: '常开触点 NO', NC: '常闭触点 NC', coil: '线圈', main: '主回路', source: '电源母排', in: '进线端', out: '出线端', motor: '电动机绕组', pe: '保护接地', lamp: '指示灯' })[kind] || kind;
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
  return `
    <rect x="0" y="0" width="${BOARD.width}" height="${BOARD.height}" fill="#eef1f4"/>
    <rect x="0" y="0" width="${BOARD.width}" height="${BOARD.height}" fill="url(#grid8)"/>
    <rect x="0" y="0" width="${BOARD.width}" height="${BOARD.height}" fill="url(#grid80)"/>
    <rect x="8" y="8" width="${BOARD.width - 16}" height="${BOARD.height - 16}" rx="8" fill="none" stroke="#c7d0d9" stroke-width="1.2"/>
    <rect x="0" y="0" width="${BOARD.width}" height="28" fill="#e7ebef" opacity="0.65"/>
    <text x="24" y="19" font-size="10.5" fill="#727f8c" font-weight="600" letter-spacing="1.2">低压电工实操接线训练台 · 固定元件 / 8px 栅格 / 正交布线</text>
    ${rails}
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
  // 以壳体左上角为基准的相对坐标（旧版用绝对坐标，搬到新布局时会错位）
  const bars = c.ports.map(p => {
    const key = p.port;
    const ly = p.y - y;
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
  const handleY = y + (is3 ? 82 : 64);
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
      ${label(pcx, y + 34, topLabels[i], { size: 8.5, fill: '#4b5865', weight: 700 })}
      ${label(pcx, y + h - 27, botLabels[i], { size: 8.5, fill: '#4b5865', weight: 700 })}
      <rect x="${mx + modW / 2 - 4}" y="${y + h * 0.5 - 2}" width="8" height="30" rx="3" fill="#c4ccd4" opacity="0.6"/>
    </g>`;
  }).join('');
  const windowY = y + (is3 ? 37 : 34);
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
    ${label(cx, y + h - 31, is3 ? 'QF1 · 3P C16' : 'QF2 · 2P C6', { size: 8.2, fill: '#d6dee6', weight: 700, spacing: 0.5 })}
    <circle class="trip-ring" cx="${cx}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.47}" fill="none" stroke="#ef3e36" stroke-width="4" opacity="0"/>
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
  const topKind = ['', '', '', 'NO', 'NC', 'COIL'];
  const botKind = ['', '', '', 'NO', 'NC', ''];
  const makePill = (p, txt, sub, side) => {
    const yy = side === 'top' ? p.y + 17 : p.y - 16;
    return `<g>
      <rect x="${p.x - 13}" y="${yy - 7.5}" width="26" height="11" rx="2.5" fill="#34404c" opacity="0.92"/>
      ${label(p.x, yy + 0.6, txt, { size: 7.4, fill: '#ffffff', weight: 700 })}
      ${sub ? label(p.x, side === 'top' ? yy + 19 : yy + 12, sub, { size: 6.2, fill: '#67737f', weight: 700, spacing: 0.3 }) : ''}
    </g>`;
  };
  const coilPills = `
    <rect x="${x + 12}" y="${y + 123}" width="52" height="44" rx="5" fill="#28333e" stroke="#11181f" stroke-width="1"/>
    ${label(x + 38, y + 137, 'COIL', { size: 7, fill: '#aebbc7', weight: 700, spacing: 0.8 })}
    ${label(x + 38, y + 153, 'A1 ⏚ A2', { size: 7.6, fill: '#f4f7fa', weight: 700 })}
    <path d="M ${x + 27} ${y + 160} q 4 -6 8 0 q 4 6 8 0" fill="none" stroke="#e1a545" stroke-width="1.3"/>
  `;
  const mainWindows = [0, 1, 2].map(i => {
    const wx = x + 78 + i * 24, wy = y + 123;
    return `<g>
      <rect x="${wx - 9}" y="${wy}" width="18" height="30" rx="3.5" fill="#222b34" stroke="#0f151b" stroke-width="0.9"/>
      <rect class="contact-glow" x="${wx - 6}" y="${wy + 5}" width="12" height="20" rx="2.5" fill="#ff9b45" opacity="0.12"/>
      <rect class="contact-bridge" x="${wx - 4.5}" y="${wy + 9}" width="9" height="12" rx="1.8" fill="#c7d0d8"/>
      <circle cx="${wx}" cy="${wy + 15}" r="1.7" fill="#6a7682"/>
    </g>`;
  }).join('');
  const brand = id === 'KM1' ? '正转接触器' : '反转接触器';
  return `<g class="component contactor" data-comp="${id}" data-km="${id}" data-energized="false" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="url(#contactorOuter)" stroke="#77838f" stroke-width="1.5"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="9" fill="url(#contactorFace)" stroke="#b1bbc5" stroke-width="0.9"/>
    <rect x="${x + 15}" y="${y + 25}" width="${w - 30}" height="31" rx="5" fill="#34414d" stroke="#18212a" stroke-width="1"/>
    ${label(cx, y + 39, `${id} · 交流接触器`, { size: 11.5, fill: '#ffffff', weight: 800, spacing: 0.7 })}
    ${label(cx, y + 51, `CJX2-1210 · 220V~ · ${brand}`, { size: 6.8, fill: '#b9c5d0', weight: 600 })}
    ${top.map((p, i) => makePill(p, topLabels[i], topKind[i], 'top')).join('')}
    ${bot.map((p, i) => makePill(p, botLabels[i], botKind[i], 'bottom')).join('')}
    <!-- 吸合指示窗与舌头 -->
    <rect x="${cx - 42}" y="${y + 64}" width="84" height="50" rx="6" fill="#1c252e" stroke="#0b1015" stroke-width="1.2"/>
    <rect x="${cx - 38}" y="${y + 68}" width="76" height="42" rx="4" fill="#10171d"/>
    <g clip-path="url(#tongueClip${id})">
      <g class="km-tongue" data-tongue="${id}">
        <rect x="${cx - 15}" y="${y + 67}" width="30" height="43" rx="5" fill="url(#tongueGrad)" stroke="#8d6e35" stroke-width="1"/>
        <rect class="tongue-face" x="${cx - 11}" y="${y + 72}" width="22" height="20" rx="3" fill="#ffb066" opacity="0.18" stroke="#ffb066" stroke-width="1"/>
        <line x1="${cx - 8}" y1="${y + 83}" x2="${cx + 8}" y2="${y + 83}" stroke="#fff7e8" stroke-width="1.2" opacity="0.55"/>
        <line x1="${cx - 8}" y1="${y + 91}" x2="${cx + 8}" y2="${y + 91}" stroke="#fff7e8" stroke-width="1.2" opacity="0.4"/>
      </g>
    </g>
    <clipPath id="tongueClip${id}"><rect x="${cx - 38}" y="${y + 68}" width="76" height="42" rx="4"/></clipPath>
    <path d="M ${cx - 30} ${y + 72} h 10 M ${cx + 20} ${y + 72} h 10" stroke="#ff8b45" stroke-width="1.6" opacity="0.35"/>
    ${label(cx, y + 126, '吸合指示', { size: 6.8, fill: '#f0b675', weight: 700, spacing: 0.8 })}
    ${coilPills}
    ${mainWindows}
    <rect x="${x + 14}" y="${y + 173}" width="${w - 28}" height="2" rx="1" fill="#bcc6cf"/>
    <rect x="${x + 14}" y="${y + 173}" width="${w - 28}" height="2" rx="1" fill="#ffffff" opacity="0.5"/>
    ${portsFor(id)}
  </g>`;
}

function renderRelay(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const topLabels = top.map(p => [p.port, p.x]);
  const botLabels = bot.map(p => [p.port, p.x]);
  const portX = (port) => c.ports.find(p => p.port === port)?.x ?? cx;
  const dialCx = x + 56, dialCy = y + 88, dialR = 22;
  // 刻度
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
    ${topLabels.map(([t, px]) => label(px, y + 18, t, { size: 7.8, fill: '#3d4956', weight: 800 })).join('')}
    ${botLabels.map(([t, px]) => label(px, y + h - 17, t, { size: 7.8, fill: '#3d4956', weight: 800 })).join('')}
    ${label((portX('95') + portX('96')) / 2, y + 70, '95-96 NC', { size: 6.2, fill: '#556270', weight: 700 })}
    ${label((portX('97') + portX('98')) / 2, y + 70, '97-98 NO', { size: 6.2, fill: '#556270', weight: 700 })}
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
    <rect x="${x + 118}" y="${y + 59}" width="52" height="12" rx="3" fill="#2a343e"/>
    <circle class="trip-led" cx="${x + 127}" cy="${y + 65}" r="3.2" fill="#5b2a27"/>
    ${label(x + 149, y + 68.2, 'TRIP', { size: 7, fill: '#f0c3bf', weight: 800, spacing: 0.6 })}
    <!-- STOP 测试键 -->
    <g class="fr-stop" data-fr-action="stop">
      <circle cx="${x + 130}" cy="${y + 94}" r="18" fill="#d1d8df" stroke="#a9b3bc" stroke-width="0.8"/>
      <circle class="fr-stop-btn" cx="${x + 130}" cy="${y + 94}" r="12.5" fill="url(#btnRed)" stroke="#7e1b17" stroke-width="1.1"/>
      <circle cx="${x + 126}" cy="${y + 90}" r="3.2" fill="#ffffff" opacity="0.4"/>
      ${label(x + 130, y + 120, 'STOP', { size: 7.6, fill: '#a51e18', weight: 800, spacing: 0.5 })}
    </g>
    <!-- RESET 复位键 -->
    <g class="fr-reset" data-fr-action="reset">
      <circle cx="${x + 166}" cy="${y + 96}" r="15" fill="#d1d8df" stroke="#a9b3bc" stroke-width="0.8"/>
      <circle class="fr-reset-btn" cx="${x + 166}" cy="${y + 96}" r="10" fill="url(#btnBlue)" stroke="#134a7c" stroke-width="1.1"/>
      <circle cx="${x + 163}" cy="${y + 92.5}" r="2.6" fill="#ffffff" opacity="0.45"/>
      ${label(x + 166, y + 121, 'RESET', { size: 7.2, fill: '#175a94', weight: 800, spacing: 0.3 })}
    </g>
    <!-- 复位/测试键基座 -->
    <rect x="${x + 14}" y="${y + h - 36}" width="${w - 28}" height="2" rx="1" fill="#c2ccd5"/>
    ${portsFor('FR')}
  </g>`;
}

function renderButton(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, capCy = y + 68;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const grad = c.variant === 'stop' ? 'btnRed' : c.variant === 'start' ? 'btnGreen' : 'btnYellow';
  const capStroke = c.variant === 'stop' ? '#771a16' : c.variant === 'start' ? '#0e5a2b' : '#7a560b';
  const title = c.id;
  const sub = c.variant === 'stop' ? '停止 STOP' : c.variant === 'start' ? '启动 START' : '反转 REV';
  const kindText = c.kind === 'NC' ? '常闭 NC' : '常开 NO';
  return `<g class="component pushbutton" data-comp="${c.id}" data-button="${c.id}" data-pressed="false" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#49545f" stroke="#1e262e" stroke-width="1.5"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="7" fill="url(#moduleFace)" stroke="#94a0ac" stroke-width="0.9"/>
    <rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="15" rx="3" fill="#2f3a45"/>
    ${label(cx, y + 19, `${title} · ${kindText}`, { size: 7.4, fill: '#f5f8fa', weight: 700, spacing: 0.3 })}
    ${top.map(p => label(p.x, y + 34, p.port, { size: 8, fill: '#3d4956', weight: 800 })).join('')}
    ${bot.map(p => label(p.x, y + h - 15, p.port, { size: 8, fill: '#3d4956', weight: 800 })).join('')}
    <!-- 安装套环 -->
    <circle cx="${cx}" cy="${capCy}" r="29" fill="#b9c3cc" stroke="#7f8b96" stroke-width="1"/>
    <circle cx="${cx}" cy="${capCy}" r="25" fill="#eef1f4" stroke="#9ca8b3" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${capCy}" r="21" fill="#1a222a"/>
    <!-- 可按压按钮帽 -->
    <g class="button-cap" data-cap="${c.id}">
      <ellipse cx="${cx}" cy="${capCy + 3}" rx="19" ry="19" fill="#000000" opacity="0.28"/>
      <circle cx="${cx}" cy="${capCy}" r="19" fill="url(#${grad})" stroke="${capStroke}" stroke-width="1.3"/>
      <circle cx="${cx}" cy="${capCy}" r="14.5" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.28"/>
      <ellipse cx="${cx - 5.5}" cy="${capCy - 7}" rx="6.5" ry="3.8" fill="#ffffff" opacity="0.36" transform="rotate(-28 ${cx - 5.5} ${capCy - 7})"/>
    </g>
    ${label(cx, y + 112, sub, { size: 8.6, fill: '#2d3945', weight: 800, spacing: 0.2 })}
    ${portsFor(c.id)}
  </g>`;
}

function renderLamp(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, cy = y + 66;
  const id = c.id;
  const green = c.color === 'green';
  const onFill = green ? 'url(#lampGreenOn)' : 'url(#lampRedOn)';
  const offFill = green ? '#9dc7ad' : '#d2a09c';
  const name = green ? '运行指示灯' : '反转指示灯';
  return `<g class="component lamp" data-comp="${id}" data-lit="false" data-color="${c.color}" filter="url(#dropShadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#3c4854" stroke="#1b222a" stroke-width="1.4"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="7" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>
    <rect x="${x + 10}" y="${y + 8}" width="${w - 20}" height="15" rx="3" fill="#2e3944"/>
    ${label(cx, y + 19, `${id} · 指示灯`, { size: 7.4, fill: '#ffffff', weight: 700 })}
    ${label(cx, y + 34, 'X1', { size: 7.6, fill: '#46525e', weight: 800 })}
    ${label(cx, y + h - 15, 'X2', { size: 7.6, fill: '#46525e', weight: 800 })}
    <circle cx="${cx}" cy="${cy}" r="27" fill="#c3ccd4" stroke="#7f8b96" stroke-width="1"/>
    <circle cx="${cx}" cy="${cy}" r="23" fill="#1c242c"/>
    <circle class="lamp-glow" cx="${cx}" cy="${cy}" r="20" fill="${onFill}" opacity="0"/>
    <circle class="lamp-lens" cx="${cx}" cy="${cy}" r="20" fill="${offFill}" stroke="#5c6772" stroke-width="1.2"/>
    <circle class="lamp-gloss" cx="${cx - 6}" cy="${cy - 7}" r="6" fill="#ffffff" opacity="0.35"/>
    ${Array.from({ length: 6 }, (_, i) => { const ang = i * Math.PI / 3; return `<line x1="${cx + Math.cos(ang) * 11}" y1="${cy + Math.sin(ang) * 11}" x2="${cx + Math.cos(ang) * 18}" y2="${cy + Math.sin(ang) * 18}" stroke="#ffffff" stroke-width="0.9" opacity="0.28"/>`; }).join('')}
    ${label(cx, y + 109, name, { size: 8.2, fill: '#2f3b47', weight: 800 })}
    ${portsFor(id)}
  </g>`;
}

function renderMotor(c) {
  const { x, y, w, h } = c.rect;
  const { x: cx, y: cy, r } = MOTOR_CENTER;
  // 散热筋（静态）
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
    <rect x="${cx - 92}" y="${y}" width="160" height="56" rx="7" fill="#3d5872" stroke="#1a2c3f" stroke-width="1.4"/>
    <rect x="${cx - 86}" y="${y + 8}" width="148" height="42" rx="5" fill="#557590" stroke="#273f56" stroke-width="0.9"/>
    ${c.ports.map(p => label(p.x, y + 20, p.port, { size: 8.2, fill: '#f3f7fa', weight: 800 })).join('')}
    ${label(cx - 12, y + 41, '接线盒 · 三相异步电动机', { size: 7.5, fill: '#dbe7f0', weight: 700 })}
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
      case 'contactor': return renderContactor(c);
      case 'relay': return renderRelay(c);
      case 'button': return renderButton(c);
      case 'lamp': return renderLamp(c);
      case 'motor': return renderMotor(c);
      default: return '';
    }
  }).join('\n');
}
