// extra-layouts.js — K31-01 / K31-02 / K31-03 / K31-05 四个科目的布局、端子表与 SVG 渲染
// 统一 2000 宽画布（K31-01/02/03 高 1480，K31-05 上下留白收紧为 1536）；K31-03 / K31-05 沿用「左主右控」，K31-01 / K31-02 按图纸自左向右排布。
import { renderDefs, WIRE_COLORS } from './components.js';

const BOARD = { width: 2000, height: 1480, grid: 8 };

const P = (comp, port, x, y, side, name, kind, desc) => ({
  id: comp + ':' + port, comp, port, x, y, side, name, kind, desc,
});

const lab = (x, y, text, o = {}) => {
  const { size = 9.5, fill = '#3b4652', weight = 700, anchor = 'middle', opacity = 1, family = 'inherit' } = o;
  const cls = fill === '#22303d' ? ' class="port-label"' : '';
  return '<text' + cls + ' x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill + '" font-weight="' + weight + '" text-anchor="' + anchor + '" opacity="' + opacity + '" font-family="' + family + '">' + text + '</text>';
};

/* 粗略估算文本宽度（全角按 1em，半角按 0.6em），用于自动拉长区带标签底板避免文字溢出 */
function estW(s, fs) {
  let w = 0;
  for (const ch of String(s)) {
    const o = ch.codePointAt(0);
    const cjk = (o >= 0x2E80 && o <= 0x9FFF) || (o >= 0xF900 && o <= 0xFAFF) || (o >= 0xFF00 && o <= 0xFFEF) || (o >= 0x3000 && o <= 0x303F) || (o >= 0x2010 && o <= 0x2BFF);
    w += cjk ? fs : fs * 0.6;
  }
  return w;
}

function portEl(p) {
  const x = p.x, y = p.y;
  return '<g class="terminal" data-terminal="' + p.id + '" data-comp="' + p.comp + '" data-side="' + p.side + '">'
    + '<circle class="terminal-halo" cx="' + x + '" cy="' + y + '" r="12.5" fill="none" stroke="transparent" stroke-width="2"/>'
    + '<circle class="terminal-ring" cx="' + x + '" cy="' + y + '" r="8.8" fill="#cfd6dd" stroke="#596571" stroke-width="1.3"/>'
    + '<circle cx="' + x + '" cy="' + y + '" r="6.6" fill="url(#screwMetal)" stroke="#7f8a95" stroke-width="0.8"/>'
    + '<g transform="rotate(' + ((x + y) % 35 - 17) + ' ' + x + ' ' + y + ')" pointer-events="none">'
    + '<path d="M ' + (x - 4.3) + ' ' + y + ' H ' + (x + 4.3) + ' M ' + x + ' ' + (y - 4.3) + ' V ' + (y + 4.3) + '" stroke="#5f6a75" stroke-width="1.7" stroke-linecap="round"/>'
    + '<path d="M ' + (x - 3.6) + ' ' + (y - 0.6) + ' H ' + (x + 3.6) + '" stroke="#eef2f5" stroke-width="0.55" opacity="0.7"/></g>'
    + '<circle class="terminal-hit" data-terminal="' + p.id + '" cx="' + x + '" cy="' + y + '" r="15" fill="transparent" pointer-events="all"/>'
    + '</g>';
}
function portsFor(c) { return c.ports.map(portEl).join(''); }

/* ================================================================== */
/* 元件构造器（坐标全部为 8 的倍数，端口位于壳体边缘）                  */
/* ================================================================== */
const SRC_NAME = { L1: 'L1 相线', L2: 'L2 相线', L3: 'L3 相线', L: 'L 相线', N: 'N 中性线', PE: 'PE 保护接地' };

function power(id, x, y, w, h, keys, label) {
  const relY = keys.length >= 5 ? [24, 48, 72, 96, 120] : keys.length === 4 ? [32, 56, 80, 104] : [32, 56, 80];
  const ports = keys.map((k, i) => P(id, k, x + w, y + relY[i], 'right', SRC_NAME[k] || k, k === 'PE' ? 'pe' : 'source', '电源' + (SRC_NAME[k] || k) + '母排端子。'));
  return { id, type: 'power', name: label || '电源', rect: { x, y, w, h }, ports, label: label || '电源 · 单相 220V 50Hz' };
}

function breaker(id, x, y, w, h, poles, name) {
  const top = poles === 3 ? ['L1', 'L2', 'L3'] : poles === 2 ? ['L', 'N'] : ['L'];
  const bot = poles === 3 ? ['T1', 'T2', 'T3'] : poles === 2 ? ['T1', 'T2'] : ['T1'];
  const xs = poles === 3 ? [x + 40, x + 96, x + 152] : poles === 2 ? [x + 48, x + 120] : [x + 48];
  const ports = [];
  xs.forEach((px, i) => ports.push(P(id, top[i], px, y, 'top', top[i] + ' 进线端', 'in', name + ' 第 ' + (i + 1) + ' 极进线端；合闸时与 ' + bot[i] + ' 导通。')));
  xs.forEach((px, i) => ports.push(P(id, bot[i], px, y + h, 'bottom', bot[i] + ' 出线端', 'out', name + ' 第 ' + (i + 1) + ' 极出线端；拨柄 ON 且断路器闭合时带进线电位。')));
  return { id, type: 'breaker', name, rect: { x, y, w, h }, ports, poles };
}

function fuse(id, x, y, w, h, n, name) {
  const top = n === 3 ? ['1', '3', '5'] : ['1', '3'];
  const bot = n === 3 ? ['2', '4', '6'] : ['2', '4'];
  const xs = n === 3 ? [x + 40, x + 80, x + 120] : [x + 32, x + 96];
  const ports = [];
  xs.forEach((px, i) => ports.push(P(id, top[i], px, y, 'top', top[i] + ' 进线端', 'in', name + ' 第 ' + (i + 1) + ' 路熔断器进线端；熔体完好时与 ' + bot[i] + ' 直通。')));
  xs.forEach((px, i) => ports.push(P(id, bot[i], px, y + h, 'bottom', bot[i] + ' 出线端', 'out', name + ' 第 ' + (i + 1) + ' 路熔断器出线端；与 ' + top[i] + ' 经熔体直通。')));
  return { id, type: 'fuse', name, rect: { x, y, w, h }, ports, poles: n };
}

function contactor(id, x, y, name) {
  const w = 232, h = 200;
  const xs = [x + 16, x + 56, x + 96, x + 136, x + 176, x + 216];
  const top = ['L1', 'L2', 'L3', '13', '21', 'A1'];
  const bot = ['T1', 'T2', 'T3', '14', '22', 'A2'];
  const kindOf = (p) => p === '13' || p === '14' ? 'NO' : p === '21' || p === '22' ? 'NC' : p === 'A1' || p === 'A2' ? 'coil' : 'main';
  const ports = [];
  xs.forEach((px, i) => ports.push(P(id, top[i], px, y, 'top', top[i], kindOf(top[i]), name + ' 上端子 ' + top[i])));
  xs.forEach((px, i) => ports.push(P(id, bot[i], px, y + h, 'bottom', bot[i], kindOf(bot[i]), name + ' 下端子 ' + bot[i])));
  return { id, type: 'contactor', name, rect: { x, y, w, h }, ports };
}

function relay(x, y, name) {
  const w = 184, h = 192;
  const top = [['L1', x + 24], ['L2', x + 56], ['L3', x + 88], ['95', x + 136], ['97', x + 168]];
  const bot = [['T1', x + 24], ['T2', x + 56], ['T3', x + 88], ['96', x + 136], ['98', x + 168]];
  const ports = [];
  top.forEach(([p, px]) => ports.push(P('FR', p, px, y, 'top', p, p === '95' || p === '97' ? 'NC' : 'main', 'FR 上端子 ' + p)));
  bot.forEach(([p, px]) => ports.push(P('FR', p, px, y + h, 'bottom', p, p === '96' ? 'NC' : p === '98' ? 'NO' : 'main', 'FR 下端子 ' + p)));
  return { id: 'FR', type: 'relay', name, rect: { x, y, w, h }, ports };
}

function motor(x, y, name) {
  const w = 224, h = 288;
  const ports = [
    P('M', 'U', x + 64, y, 'top', 'U 相绕组', 'motor', '电动机 U 相绕组出线。'),
    P('M', 'V', x + 96, y, 'top', 'V 相绕组', 'motor', '电动机 V 相绕组出线。'),
    P('M', 'W', x + 128, y, 'top', 'W 相绕组', 'motor', '电动机 W 相绕组出线。'),
    P('M', 'PE', x + 160, y, 'top', 'PE 保护接地', 'pe', '电动机外壳保护接地端，只接电源 PWR:PE（黄绿双色线）。'),
  ];
  return { id: 'M', type: 'motor', name, rect: { x, y, w, h }, ports };
}

function button(id, x, y, w, h, variant, mode, name) {
  // mode: 'nc2' → 1、2 在顶部（停止按钮）；'composite' → 1、3 在顶部，2、4 在底部；'no2' → 仅 3、4 在顶部（只要常开的启动按钮）
  const ports = [];
  if (mode === 'no2') {
    [['3', x + 16], ['4', x + 48]].forEach(([p, px]) => ports.push(P(id, p, px, y, 'top', p + ' 端（NO）', 'NO', name + ' ' + p + ' 端，常开 3-4 按住闭合、松开断开。')));
  } else if (mode === 'composite') {
    [['1', 'NC', x + 16, y, 'top'], ['3', 'NO', x + 48, y, 'top'], ['2', 'NC', x + 16, y + h, 'bottom'], ['4', 'NO', x + 48, y + h, 'bottom']]
      .forEach(([p, k, px, py, side]) => ports.push(P(id, p, px, py, side, p + ' 端（' + k + '）', k, name + ' ' + p + ' 端，' + (k === 'NC' ? '常闭 1-2 未按闭合、按下断开' : '常开 3-4 按住闭合') + '。')));
  } else {
    [['1', x + 16], ['2', x + 48]].forEach(([p, px]) => ports.push(P(id, p, px, y, 'top', p + ' 端（NC）', 'NC', name + ' ' + p + ' 端，常闭 1-2 未按闭合、按下断开。')));
  }
  return { id, type: 'button', name, rect: { x, y, w, h }, ports, variant, composite: mode === 'composite' };
}

function kwh(x, y, name) {
  const w = 256, h = 168;
  const ports = ['1', '2', '3', '4'].map((p, i) => P('KWH', p, x + 32 + i * 64, y + h, 'bottom', p + ' 端', 'in', '单相电能表端子 ' + p + '：1-2 为 L 电流线圈进出，3-4 为 N 电压线圈进出。'));
  return { id: 'KWH', type: 'kwh', name, rect: { x, y, w, h }, ports };
}

function lamp(id, x, y, w, h, name) {
  const ports = [
    P(id, 'N', x + 32, y, 'top', 'N 端', 'in', name + ' N 端，接零线节点。'),
    P(id, 'L', x + 80, y, 'top', 'L 端', 'in', name + ' L 端，经双控开关 S2:COM 引来的相线。'),
  ];
  return { id, type: 'lamp', name, rect: { x, y, w, h }, ports };
}

function tube(x, y, name) {
  const w = 192, h = 80;
  const ports = [
    P('TUBE', 'T1', x + w, y + 24, 'right', 'T1 灯丝端', 'out', '日光灯管 T1 灯丝端，与镇流器 T1 用锡焊线连接。'),
    P('TUBE', 'T2', x + w, y + 56, 'right', 'T2 灯丝端', 'out', '日光灯管 T2 灯丝端，与镇流器 T2 用锡焊线连接。'),
  ];
  return { id: 'TUBE', type: 'tube', name, rect: { x, y, w, h }, ports };
}

function ballast(x, y, name) {
  const w = 152, h = 128;
  const ports = [
    P('BALLAST', 'T1', x, y + 32, 'left', 'T1 灯丝端', 'out', '镇流器 T1 端，与灯管 T1 用锡焊线连接。'),
    P('BALLAST', 'T2', x, y + 88, 'left', 'T2 灯丝端', 'out', '镇流器 T2 端，与灯管 T2 用锡焊线连接。'),
    P('BALLAST', 'L', x + w, y + 32, 'right', 'L 进线端', 'in', '镇流器 L 进线端，经单控开关 S3 取照明相线。'),
    P('BALLAST', 'N', x + w, y + 88, 'right', 'N 进线端', 'in', '镇流器 N 进线端，接照明回路零线节点。'),
  ];
  return { id: 'BALLAST', type: 'ballast', name, rect: { x, y, w, h }, ports };
}

function socket(x, y, name) {
  const w = 160, h = 160;
  const ports = [
    P('XS', 'L', x, y + 48, 'left', 'L 端', 'in', '三孔插座 XS 的 L 端，接 QF2 漏电保护器 L 极出线。'),
    P('XS', 'N', x, y + 88, 'left', 'N 端', 'in', '三孔插座 XS 的 N 端，接 QF2 漏电保护器 N 极出线。'),
    P('XS', 'PE', x + 80, y, 'top', 'PE 端', 'pe', '三孔插座 XS 的 PE 端，直接接电源 PWR:PE（黄绿双色线）。'),
  ];
  return { id: 'XS', type: 'socket', name, rect: { x, y, w, h }, ports };
}

function spd(x, y, name) {
  const w = 112, h = 160;
  const ports = [
    P('SPD', 'L', x + 32, y, 'top', 'L 进线端', 'in', '电涌保护器 SPD 的 L 端，接 QF1 出线 L 母线。'),
    P('SPD', 'N', x + 80, y, 'top', 'N 进线端', 'in', '电涌保护器 SPD 的 N 端，接零排 N。'),
    P('SPD', 'PE', x + 56, y + h, 'bottom', 'PE 接地端', 'pe', '电涌保护器 SPD 的 PE 端，接地排 PE。'),
  ];
  return { id: 'SPD', type: 'spd', name, rect: { x, y, w, h }, ports };
}

function busbar(id, x, y, w, h, key, name) {
  const port = P(id, key, x + w / 2, y, 'top', key + ' 排', 'source', name + ' 公共汇流排，所有 N/PE 线均接到此端子。');
  return { id, type: 'bar', name, rect: { x, y, w, h }, ports: [port], barKey: key };
}

function switchComp(id, x, y, w, h, ports, swKind, name) {
  return { id, type: 'switch', name, rect: { x, y, w, h }, ports, swKind };
}

/* ================================================================== */
/* 渲染：底板                                                          */
/* ================================================================== */
function renderBoardBase(def) {
  const B = { width: BOARD.width, height: def.height || BOARD.height };
  const rails = (def.rails || []).map(cy =>
    '<g class="din-rail"><rect x="24" y="' + (cy - 15 + 3) + '" width="' + (B.width - 48) + '" height="30" rx="3" fill="#5e6b78" opacity="0.18"/>'
    + '<rect x="24" y="' + (cy - 15) + '" width="' + (B.width - 48) + '" height="30" rx="3" fill="url(#railMetal)" stroke="#8e9aa7" stroke-width="1"/>'
    + '<rect x="26" y="' + (cy - 13) + '" width="' + (B.width - 52) + '" height="26" fill="url(#railSlots)" opacity="0.86"/></g>').join('');
  // 区带标签双版本：完整版（含走线顺序等学习提示，归入 train-only-hint，考场隐藏）+ 中性区名版（z.neutral，仅考场显示）
  const zones = (def.zones || []).map(z => {
    const tw = Math.ceil(estW(z.tag, 14)) + 36;
    const tx = z.tagX != null ? z.tagX : z.x + 16;
    const neutral = z.neutral || '';
    const nw = Math.ceil(estW(neutral, 14)) + 36;
    const tagFill = z.tagFill || '#3f6f9f';
    return '<g class="zone-frame"><rect x="' + z.x + '" y="' + z.y + '" width="' + z.w + '" height="' + z.h + '" rx="14" fill="' + (z.fill || 'rgba(43,123,240,0.028)') + '" stroke="#9fb3c8" stroke-width="1.2" stroke-dasharray="10 8"/>'
      + '<g class="zone-tag-full train-only-hint"><rect class="zone-tag" x="' + tx + '" y="' + (z.y + 8) + '" width="' + tw + '" height="30" rx="15" fill="' + tagFill + '" stroke="#ffffff" stroke-width="1" opacity="0.94"/>'
      + '<text x="' + (tx + 18) + '" y="' + (z.y + 29.5) + '" font-size="14" font-weight="800" fill="#ffffff" letter-spacing="0.2">' + z.tag + '</text></g>'
      + '<g class="zone-tag-neutral"><rect class="zone-tag" x="' + tx + '" y="' + (z.y + 8) + '" width="' + nw + '" height="30" rx="15" fill="' + tagFill + '" stroke="#ffffff" stroke-width="1" opacity="0.94"/>'
      + '<text x="' + (tx + 18) + '" y="' + (z.y + 29.5) + '" font-size="14" font-weight="800" fill="#ffffff" letter-spacing="0.2">' + neutral + '</text></g></g>';
  }).join('');
  return '<rect x="0" y="0" width="' + B.width + '" height="' + B.height + '" fill="#eef1f4"/>'
    + '<rect x="0" y="0" width="' + B.width + '" height="' + B.height + '" fill="url(#grid8)"/>'
    + '<rect x="0" y="0" width="' + B.width + '" height="' + B.height + '" fill="url(#grid80)"/>'
    + '<rect x="8" y="8" width="' + (B.width - 16) + '" height="' + (B.height - 16) + '" rx="8" fill="none" stroke="#c7d0d9" stroke-width="1.2"/>'
    + '<rect x="0" y="0" width="' + B.width + '" height="28" fill="#e7ebef" opacity="0.65"/>'
    + '<text x="24" y="20" font-size="13" fill="#5c6b7a" font-weight="700" letter-spacing="0.6">' + def.boardTitle + (def.boardTitleHint ? '<tspan class="train-only-hint">' + def.boardTitleHint + '</tspan>' : '') + '</text>'
    + rails + zones
    + (def.notes || '');
}

/* ================================================================== */
/* 渲染：元件                                                          */
/* ================================================================== */
/* 端子标签与元件代号统一放大加粗：在 1280×800（约 0.42 倍）与 1440×900（约 0.49 倍）整屏缩放下仍清晰可读 */
function renderPower(c) {
  const { x, y, w, h } = c.rect;
  const rows = c.ports.map(p => {
    const key = p.port;
    const col = key === 'PE' ? 'url(#busPE)' : key === 'N' ? 'url(#busN)' : key === 'L1' || key === 'L' ? 'url(#busL1)' : key === 'L2' ? 'url(#busL2)' : 'url(#busL3)';
    return '<g><rect x="' + (x + 10) + '" y="' + (p.y - 12) + '" width="42" height="24" rx="5" fill="#2d3742" stroke="#1e262e" stroke-width="0.8"/>'
      + lab(x + 31, p.y + 7.2, key, { size: 21, fill: '#ffffff', weight: 900 })
      + '<rect x="' + (x + 56) + '" y="' + (p.y - 8) + '" width="' + (w - 80) + '" height="16" rx="3" fill="' + col + '" stroke="#1b232b" stroke-width="0.9"/>'
      + '<rect x="' + (x + 58) + '" y="' + (p.y - 6.2) + '" width="' + (w - 84) + '" height="3" rx="1.5" fill="#ffffff" opacity="0.35"/></g>';
  }).join('');
  return '<g class="component power" data-comp="' + c.id + '" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="11" fill="url(#housingDark)" stroke="#1a222a" stroke-width="1.4"/>'
    + '<rect x="' + (x + 5) + '" y="' + (y + 5) + '" width="' + (w - 10) + '" height="' + (h - 10) + '" rx="8" fill="#f8fafb" stroke="#aab5c0" stroke-width="1"/>'
    + '<rect x="' + (x + 10) + '" y="' + (y + 3) + '" width="' + (w - 20) + '" height="17" rx="4" fill="#33404c"/>'
    + lab(x + w / 2, y + 16.4, c.label, { size: 12.5, fill: '#f2f6fa', weight: 800 })
    + rows + portsFor(c) + '</g>';
}

function renderBreaker(c) {
  const { x, y, w, h } = c.rect;
  const poles = c.poles || 3;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const cx = x + w / 2;
  const modW = poles === 3 ? 52 : poles === 2 ? 64 : 56, gap = 4;
  const totalW = top.length * modW + (top.length - 1) * gap;
  const startX = x + (w - totalW) / 2;
  const is3 = poles === 3;
  const handleY = y + (is3 ? 75 : poles === 2 ? 69 : 65);
  const handleW = totalW - 14;
  const modules = top.map((p, i) => {
    const mx = startX + i * (modW + gap);
    return '<rect x="' + mx + '" y="' + (y + 5) + '" width="' + modW + '" height="' + (h - 10) + '" rx="4" fill="url(#moduleFace)" stroke="#8894a0" stroke-width="1"/>'
      + lab(p.x, y + 31, p.port, { size: 21, fill: '#22303d', weight: 900 })
      + lab(bot[i].x, y + h - 12, bot[i].port, { size: 21, fill: '#22303d', weight: 900 });
  }).join('');
  const winW = poles === 3 ? 72 : 60, winH = is3 ? 22 : poles === 2 ? 20 : 18;
  const winY = y + (is3 ? 38 : poles === 2 ? 35 : 33);
  // 代号铭牌（深色底板 + 白字）：位于拨柄与下端子标签之间，避开白色模块面
  let plate;
  if (poles === 1) {
    plate = '<rect x="' + (cx - 26) + '" y="' + (y + 77) + '" width="52" height="21" rx="4" fill="#232d37" stroke="#0f151b" stroke-width="0.8"/>'
      + lab(cx, y + 92.5, c.id, { size: 16, fill: '#ffffff', weight: 900 });
  } else {
    const pTop = y + (is3 ? 88 : 81), pH = is3 ? 40 : 34;
    plate = '<rect x="' + (cx - 40) + '" y="' + pTop + '" width="80" height="' + pH + '" rx="5" fill="#232d37" stroke="#0f151b" stroke-width="0.8"/>'
      + lab(cx, pTop + (is3 ? 18.5 : 16), c.id, { size: is3 ? 22 : 20, fill: '#ffffff', weight: 900, spacing: 0.4 })
      + lab(cx, pTop + pH - (is3 ? 6.5 : 5.5), poles + 'P · 断路器', { size: is3 ? 10.5 : 9.6, fill: '#cfd9e3', weight: 800 });
  }
  return '<g class="component breaker" data-comp="' + c.id + '" data-qf-state="off" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="7" fill="url(#breakerBody)" stroke="#1d252d" stroke-width="1.5"/>'
    + modules
    + '<rect x="' + (cx - winW / 2) + '" y="' + winY + '" width="' + winW + '" height="' + winH + '" rx="4" fill="#1e262e" stroke="#0f151b" stroke-width="0.9"/>'
    + '<rect class="status-on" x="' + (cx - winW / 2 + 3) + '" y="' + (winY + 3.5) + '" width="' + (winW / 2 - 5) + '" height="' + (winH - 7) + '" rx="2.5" fill="#28c76f"/>'
    + '<rect class="status-off" x="' + (cx + 2) + '" y="' + (winY + 3.5) + '" width="' + (winW / 2 - 5) + '" height="' + (winH - 7) + '" rx="2.5" fill="#ef4b42"/>'
    + lab(cx - winW / 4 + 0.5, winY + winH / 2 + 4, 'ON', { size: 10.5, fill: '#062e17', weight: 900 })
    + lab(cx + winW / 4 - 0.5, winY + winH / 2 + 4, 'OFF', { size: 10.5, fill: '#3b0907', weight: 900 })
    + '<g class="breaker-handle" data-handle="' + c.id + '">'
    + '<rect x="' + (cx - handleW / 2) + '" y="' + (handleY - 9) + '" width="' + handleW + '" height="18" rx="5" fill="url(#handleGrad)" stroke="#0d1217" stroke-width="1"/>'
    + '<rect x="' + (cx - handleW / 2 + 4) + '" y="' + (handleY - 6.5) + '" width="' + (handleW - 8) + '" height="2.6" rx="1.3" fill="#9ba7b4" opacity="0.55"/>'
    + '<circle cx="' + cx + '" cy="' + handleY + '" r="4" fill="#e9eef2" stroke="#0e141a" stroke-width="0.8"/></g>'
    + plate
    + '<circle class="trip-ring" cx="' + cx + '" cy="' + (y + h / 2) + '" r="' + (Math.min(w, h) * 0.46) + '" fill="none" stroke="#ef3e36" stroke-width="4" opacity="0"/>'
    + portsFor(c) + '</g>';
}

function renderFuse(c) {
  const { x, y, w, h } = c.rect;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const xs = top.map(p => p.x).sort((a, b) => a - b);
  const poles = top.map((p, i) => '<g class="fuse-pole">'
    + '<rect x="' + (p.x - 14) + '" y="' + (y + 39) + '" width="28" height="' + (h - 78) + '" rx="7" fill="url(#ceramic)" stroke="#a89b82" stroke-width="1.1"/>'
    + '<rect x="' + (p.x - 10) + '" y="' + (y + 44) + '" width="5" height="' + (h - 88) + '" rx="2.5" fill="#ffffff" opacity="0.45"/>'
    + '<rect x="' + (p.x - 17) + '" y="' + (y + 33) + '" width="34" height="14" rx="3.5" fill="url(#railMetal)" stroke="#77838f" stroke-width="1"/>'
    + '<rect x="' + (p.x - 17) + '" y="' + (y + h - 47) + '" width="34" height="14" rx="3.5" fill="url(#railMetal)" stroke="#77838f" stroke-width="1"/>'
    + '<rect class="fuse-ind" x="' + (p.x - 8) + '" y="' + (y + 55) + '" width="16" height="' + (h - 110) + '" rx="4.5" fill="#232c35" stroke="#0f151b" stroke-width="0.9"/>'
    + '<line x1="' + p.x + '" y1="' + (y + 59) + '" x2="' + p.x + '" y2="' + (y + h - 59) + '" stroke="#ffcf7a" stroke-width="1.8" stroke-linecap="round" opacity="0.9"/>'
    + '<circle cx="' + p.x + '" cy="' + (y + h / 2) + '" r="2.8" fill="#ffb24d"/>'
    + lab(p.x, y + 31, p.port, { size: 21, fill: '#22303d', weight: 900 }) + lab(bot[i].x, y + h - 12, bot[i].port, { size: 21, fill: '#22303d', weight: 900 }) + '</g>').join('');
  // 代号竖牌：优先放第一极左侧空隙；双极熔断器放两极之间
  let codeX = null;
  if (xs.length && xs[0] - 17 - x >= 21) codeX = x + 12;
  else {
    let best = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const gap = xs[i + 1] - xs[i] - 34;
      if (gap >= 16 && (!best || gap > best.gap)) best = { gap, cx: (xs[i] + xs[i + 1]) / 2 };
    }
    if (best) codeX = best.cx;
  }
  const codePlate = codeX == null ? '' : '<rect x="' + (codeX - 10) + '" y="' + (y + h / 2 - 28) + '" width="20" height="56" rx="5" fill="#2f3a45" stroke="#18212a" stroke-width="0.8"/>'
    + '<text x="' + codeX + '" y="' + (y + h / 2 + 5.4) + '" transform="rotate(-90 ' + codeX + ' ' + (y + h / 2) + ')" text-anchor="middle" font-size="15" font-weight="900" fill="#ffffff" letter-spacing="0.8">' + c.id + '</text>';
  return '<g class="component fuse" data-comp="' + c.id + '" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + (y + 4) + '" width="' + w + '" height="' + (h - 8) + '" rx="9" fill="#39434e" stroke="#1a222a" stroke-width="1.5"/>'
    + '<rect x="' + (x + 4) + '" y="' + (y + 8) + '" width="' + (w - 8) + '" height="' + (h - 16) + '" rx="6" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>'
    + poles + codePlate + portsFor(c) + '</g>';
}

function renderContactor(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, id = c.id;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const pill = (p, side) => {
    const py = side === 'top' ? y + 4 : y + h - 32;
    return '<rect x="' + (p.x - 16) + '" y="' + py + '" width="32" height="28" rx="5" fill="#26313c" stroke="#0f161d" stroke-width="0.7"/>'
      + lab(p.x, py + 20.2, p.port, { size: 21, fill: '#ffffff', weight: 900 });
  };
  const wins = [0, 1, 2].map(i => {
    const wx = x + w - 32 - (2 - i) * 24, wy = y + 136;
    return '<rect x="' + (wx - 9) + '" y="' + wy + '" width="18" height="28" rx="3.5" fill="#222b34" stroke="#0f151b" stroke-width="0.9"/>'
      + '<rect class="contact-glow" x="' + (wx - 6) + '" y="' + (wy + 5) + '" width="12" height="18" rx="2.5" fill="#ff9b45" opacity="0.12"/>'
      + '<rect class="contact-bridge" x="' + (wx - 4.5) + '" y="' + (wy + 9) + '" width="9" height="11" rx="1.8" fill="#c7d0d8"/>';
  }).join('');
  return '<g class="component contactor" data-comp="' + id + '" data-km="' + id + '" data-energized="false" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="url(#contactorOuter)" stroke="#77838f" stroke-width="1.5"/>'
    + '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="' + (h - 8) + '" rx="9" fill="url(#contactorFace)" stroke="#b1bbc5" stroke-width="0.9"/>'
    + '<rect x="' + (x + 12) + '" y="' + (y + 36) + '" width="' + (w - 24) + '" height="42" rx="6" fill="#34414d" stroke="#18212a" stroke-width="1"/>'
    + lab(cx - 6, y + 67, id, { size: 30, fill: '#ffffff', weight: 900, anchor: 'end' })
    + lab(cx + 6, y + 66, '交流接触器', { size: 13, fill: '#e1e9f0', weight: 800, anchor: 'start' })
    + top.map(p => pill(p, 'top')).join('') + bot.map(p => pill(p, 'bottom')).join('')
    + '<rect x="' + (cx - 42) + '" y="' + (y + 82) + '" width="84" height="48" rx="6" fill="#10171d" stroke="#0b1015" stroke-width="1.2"/>'
    + '<clipPath id="tongueClip' + id + '"><rect x="' + (cx - 38) + '" y="' + (y + 86) + '" width="76" height="40" rx="4"/></clipPath>'
    + '<g clip-path="url(#tongueClip' + id + ')"><g class="km-tongue" data-tongue="' + id + '">'
    + '<rect x="' + (cx - 15) + '" y="' + (y + 86) + '" width="30" height="40" rx="5" fill="url(#tongueGrad)" stroke="#8d6e35" stroke-width="1"/>'
    + '<rect class="tongue-face" x="' + (cx - 11) + '" y="' + (y + 104) + '" width="22" height="16" rx="3" fill="#ffb066" opacity="0.18" stroke="#ffb066" stroke-width="1"/>'
    + '</g></g>'
    + '<rect x="' + (x + 14) + '" y="' + (y + 136) + '" width="78" height="28" rx="5" fill="#28333e" stroke="#11181f" stroke-width="1"/>'
    + lab(x + 53, y + 154, 'COIL · A1 A2', { size: 10.5, fill: '#f4f7fa', weight: 800 })
    + wins + portsFor(c) + '</g>';
}

function renderRelay(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const dialCx = x + 48, dialCy = y + 108, dialR = 19;
  return '<g class="component relay" data-comp="FR" data-fr-state="normal" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="url(#relayOuter)" stroke="#161d24" stroke-width="1.5"/>'
    + '<rect x="' + (x + 5) + '" y="' + (y + 5) + '" width="' + (w - 10) + '" height="' + (h - 10) + '" rx="7" fill="url(#relayFace)" stroke="#aab4be" stroke-width="0.9"/>'
    + '<rect x="' + (x + 10) + '" y="' + (y + 36) + '" width="' + (w - 20) + '" height="42" rx="6" fill="#33404c"/>'
    + lab(cx - 6, y + 67, 'FR', { size: 30, fill: '#ffffff', weight: 900, anchor: 'end' })
    + lab(cx + 6, y + 66, '热继电器', { size: 13, fill: '#e1e9f0', weight: 800, anchor: 'start' })
    + top.map(p => lab(p.x, y + 30, p.port, { size: 21, fill: '#22303d', weight: 900 })).join('')
    + bot.map(p => lab(p.x, y + h - 12, p.port, { size: 21, fill: '#22303d', weight: 900 })).join('')
    + '<circle cx="' + dialCx + '" cy="' + dialCy + '" r="' + (dialR + 10) + '" fill="#dfe5eb" stroke="#b6c0ca" stroke-width="0.8"/>'
    + '<circle cx="' + dialCx + '" cy="' + dialCy + '" r="' + dialR + '" fill="#3a4652" stroke="#151c23" stroke-width="1.4"/>'
    + '<circle cx="' + dialCx + '" cy="' + dialCy + '" r="' + (dialR - 4) + '" fill="url(#handleGrad)" stroke="#0d1217" stroke-width="0.8"/>'
    + '<line x1="' + dialCx + '" y1="' + dialCy + '" x2="' + (dialCx + 10) + '" y2="' + (dialCy - 9) + '" stroke="#ff6a3d" stroke-width="2.6" stroke-linecap="round"/>'
    + lab(dialCx, dialCy + 44, '整定 2.5 A', { size: 11.5, fill: '#1e2b37', weight: 900 })
    + '<rect x="' + (x + 94) + '" y="' + (y + 84) + '" width="76" height="20" rx="4" fill="#2a343e"/>'
    + '<circle class="trip-led" cx="' + (x + 105) + '" cy="' + (y + 94) + '" r="4" fill="#5b2a27"/>' + lab(x + 138, y + 98.2, 'TRIP', { size: 11, fill: '#f6d3cf', weight: 900 })
    + '<g class="fr-stop" data-fr-action="stop"><circle cx="' + (x + 113) + '" cy="' + (y + 127) + '" r="16" fill="#d1d8df" stroke="#a9b3bc" stroke-width="0.8"/>'
    + '<circle class="fr-stop-btn" cx="' + (x + 113) + '" cy="' + (y + 127) + '" r="11.5" fill="url(#btnRed)" stroke="#7e1b17" stroke-width="1.1"/>'
    + lab(x + 113, y + 157, 'STOP', { size: 10.5, fill: '#a51e18', weight: 900 }) + '</g>'
    + '<g class="fr-reset" data-fr-action="reset"><circle cx="' + (x + 152) + '" cy="' + (y + 127) + '" r="13.5" fill="#d1d8df" stroke="#a9b3bc" stroke-width="0.8"/>'
    + '<circle class="fr-reset-btn" cx="' + (x + 152) + '" cy="' + (y + 127) + '" r="9.5" fill="url(#btnBlue)" stroke="#134a7c" stroke-width="1.1"/>'
    + lab(x + 152, y + 157, 'RESET', { size: 9.6, fill: '#175a94', weight: 900 }) + '</g>'
    + portsFor(c) + '</g>';
}

function renderButton(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  const top = c.ports.filter(p => p.side === 'top');
  const bot = c.ports.filter(p => p.side === 'bottom');
  const capCy = y + (h >= 140 ? 80 : 79);
  const grad = c.variant === 'stop' ? 'btnRed' : c.variant === 'start' ? 'btnGreen' : c.variant === 'reverse' ? 'btnYellow' : 'btnYellow';
  const capStroke = c.variant === 'stop' ? '#771a16' : c.variant === 'start' ? '#0e5a2b' : '#7a560b';
  const sub = c.variant === 'stop' ? '停止 STOP' : c.variant === 'start' ? '启动 START' : c.variant === 'reverse' ? '反转 REV' : '点动 JOG';
  const topLabels = top.map(p => lab(p.x, y + 27, p.port, { size: 21, fill: '#22303d', weight: 900 })).join('');
  const botLabels = bot.map(p => lab(p.x, y + h - 10, p.port, { size: 21, fill: '#22303d', weight: 900 })).join('');
  return '<g class="component pushbutton" data-comp="' + c.id + '" data-button="' + c.id + '" data-pressed="false" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="#49545f" stroke="#1e262e" stroke-width="1.5"/>'
    + '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="' + (h - 8) + '" rx="7" fill="url(#moduleFace)" stroke="#94a0ac" stroke-width="0.9"/>'
    + '<rect x="' + (x + 5) + '" y="' + (y + 31) + '" width="' + (w - 10) + '" height="24" rx="4" fill="#2f3a45"/>'
    + lab(cx, y + 49.2, c.id, { size: 22, fill: '#f5f8fa', weight: 900 })
    + topLabels + botLabels
    + '<circle cx="' + cx + '" cy="' + capCy + '" r="21" fill="#b9c3cc" stroke="#7f8b96" stroke-width="1"/>'
    + '<circle cx="' + cx + '" cy="' + capCy + '" r="18" fill="#eef1f4" stroke="#9ca8b3" stroke-width="0.8"/>'
    + '<circle cx="' + cx + '" cy="' + capCy + '" r="15.5" fill="#1a222a"/>'
    + '<g class="button-cap" data-cap="' + c.id + '"><circle cx="' + cx + '" cy="' + capCy + '" r="14" fill="url(#' + grad + ')" stroke="' + capStroke + '" stroke-width="1.3"/>'
    + '<circle cx="' + cx + '" cy="' + capCy + '" r="10.5" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.28"/>'
    + '<ellipse cx="' + (cx - 4) + '" cy="' + (capCy - 5) + '" rx="5" ry="3" fill="#ffffff" opacity="0.36" transform="rotate(-28 ' + (cx - 4) + ' ' + (capCy - 5) + ')"/></g>'
    + '<g class="ring-press" opacity="0"><circle cx="' + cx + '" cy="' + capCy + '" r="23" fill="none" stroke="#2b7bf0" stroke-width="3"/></g>'
    + lab(cx, bot.length ? y + h - 30 : y + h - 12, sub, { size: bot.length ? 10.5 : 11.5, fill: '#26333f', weight: 900 })
    + portsFor(c) + '</g>';
}

function renderMotor(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, cy = y + 164, r = 90;
  const fins = Array.from({ length: 15 }, (_, i) => {
    const ang = (-150 + i * (300 / 14)) * Math.PI / 180;
    return '<line x1="' + (cx + Math.cos(ang) * (r - 14)).toFixed(1) + '" y1="' + (cy + Math.sin(ang) * (r - 14)).toFixed(1) + '" x2="' + (cx + Math.cos(ang) * (r - 3)).toFixed(1) + '" y2="' + (cy + Math.sin(ang) * (r - 3)).toFixed(1) + '" stroke="#1d334a" stroke-width="3.2" stroke-linecap="round" opacity="0.75"/>';
  }).join('');
  const spokes = Array.from({ length: 8 }, (_, i) => {
    const ang = i * Math.PI / 4;
    return '<line x1="' + (cx + Math.cos(ang) * 38).toFixed(1) + '" y1="' + (cy + Math.sin(ang) * 38).toFixed(1) + '" x2="' + (cx + Math.cos(ang) * 64).toFixed(1) + '" y2="' + (cy + Math.sin(ang) * 64).toFixed(1) + '" stroke="#bfd3e5" stroke-width="4" stroke-linecap="round" opacity="0.55"/>';
  }).join('');
  return '<g class="component motor" data-comp="M" data-motor-state="stopped" data-direction="stopped" filter="url(#dropShadow)">'
    + '<path d="M ' + (cx - 78) + ' ' + (cy + 68) + ' L ' + (cx + 78) + ' ' + (cy + 68) + ' L ' + (cx + 92) + ' ' + (cy + 104) + ' L ' + (cx - 92) + ' ' + (cy + 104) + ' Z" fill="#324b63" stroke="#1b2d40" stroke-width="1.4"/>'
    + '<rect x="' + (cx - 100) + '" y="' + (cy + 102) + '" width="200" height="14" rx="4" fill="#263c52" stroke="#152535" stroke-width="1.3"/>'
    + '<rect x="' + (cx - 100) + '" y="' + y + '" width="184" height="56" rx="7" fill="#3d5872" stroke="#1a2c3f" stroke-width="1.4"/>'
    + '<rect x="' + (cx - 94) + '" y="' + (y + 5) + '" width="172" height="46" rx="5" fill="#557590" stroke="#273f56" stroke-width="0.9"/>'
    + c.ports.map(p => lab(p.x, y + 27, p.port, { size: 21, fill: '#ffffff', weight: 900 })).join('')
    + lab(cx, y + 46, '接线盒 · U  V  W  PE', { size: 10.2, fill: '#dbe7f0', weight: 800 })
    + '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#motorBody)" stroke="#16293c" stroke-width="2.4"/>' + fins
    + '<g class="motor-rotor" data-rotor="M" style="transform-origin: ' + cx + 'px ' + cy + 'px">' + spokes
    + '<circle cx="' + cx + '" cy="' + cy + '" r="68" fill="none" stroke="#a8c2d8" stroke-width="2" stroke-dasharray="10 9" opacity="0.45"/>'
    + '<path d="M ' + cx + ' ' + (cy - 68) + ' l -8 14 l 16 0 z" fill="#ffb24d" stroke="#7d4c10" stroke-width="0.8"/></g>'
    + '<circle cx="' + cx + '" cy="' + cy + '" r="34" fill="#2b4864" stroke="#142538" stroke-width="1.6"/>'
    + '<circle cx="' + cx + '" cy="' + cy + '" r="27" fill="url(#handleGrad)" stroke="#0b131b" stroke-width="1"/>'
    + '<text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-size="30" font-weight="900" fill="#f1f5f8" font-family="Georgia, serif">M</text>'
    + '<text x="' + cx + '" y="' + (cy + 20) + '" text-anchor="middle" font-size="10.5" font-weight="800" fill="#c9d5e0">3~</text>'
    + '<g class="motor-badge"><rect x="' + (cx - 76) + '" y="' + (cy + 78) + '" width="152" height="22" rx="11" fill="#1e2d3b" stroke="#0c141c" stroke-width="1" opacity="0.95"/>'
    + '<circle class="motor-led" cx="' + (cx - 58) + '" cy="' + (cy + 89) + '" r="4.4" fill="#ffb24d" opacity="0.35"/>'
    + '<text class="motor-status-text" x="' + (cx + 8) + '" y="' + (cy + 93.4) + '" text-anchor="middle" font-size="12.5" font-weight="800" fill="#e4eef6">停转 · 待机</text></g>'
    + portsFor(c) + '</g>';
}

function renderKWH(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  return '<g class="component kwh" data-comp="KWH" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="#eef1f4" stroke="#7b8794" stroke-width="1.5"/>'
    + '<rect x="' + (x + 6) + '" y="' + (y + 6) + '" width="' + (w - 12) + '" height="' + (h - 12) + '" rx="7" fill="#fbfcfd" stroke="#b7c2cd" stroke-width="0.9"/>'
    + '<rect x="' + (x + 10) + '" y="' + (y + 9) + '" width="' + (w - 20) + '" height="27" rx="5" fill="#33404c"/>'
    + lab(cx - 6, y + 29, 'KWH', { size: 26, fill: '#ffffff', weight: 900, anchor: 'end' })
    + lab(cx + 6, y + 28.4, '单相电能表', { size: 12.5, fill: '#e1e9f0', weight: 800, anchor: 'start' })
    + '<circle cx="' + cx + '" cy="' + (y + 85) + '" r="36" fill="#dbe2e8" stroke="#6f7b87" stroke-width="1.2"/>'
    + '<circle cx="' + cx + '" cy="' + (y + 85) + '" r="30" fill="url(#meterDial)" stroke="#55616d" stroke-width="1"/>'
    + '<line x1="' + (cx - 16) + '" y1="' + (y + 63) + '" x2="' + (cx + 7) + '" y2="' + (y + 94) + '" stroke="#d0352c" stroke-width="2.4" stroke-linecap="round"/>'
    + '<circle cx="' + cx + '" cy="' + (y + 93) + '" r="4" fill="#39434e"/>'
    + lab(cx, y + 134, 'kWh · 220V 5(20)A', { size: 10.5, fill: '#4c5966', weight: 800 })
    + c.ports.map(p => lab(p.x, y + h - 12, p.port, { size: 21, fill: '#22303d', weight: 900 })).join('')
    + portsFor(c) + '</g>';
}

function renderLamp(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, cy = y + 62, r = 28;
  return '<g class="component lamp" data-comp="' + c.id + '" data-lit="false" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="#3a4652" stroke="#1a222a" stroke-width="1.4"/>'
    + '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="' + (h - 8) + '" rx="9" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>'
    + '<circle class="lamp-glow" cx="' + cx + '" cy="' + cy + '" r="30" fill="#ffe48a" opacity="0"/>'
    + '<circle class="lamp-lens" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#lampYellow)" stroke="#9a7a2c" stroke-width="1.4"/>'
    + '<path d="M ' + (cx - 13) + ' ' + (cy + 14) + ' h 26 M ' + (cx - 9) + ' ' + (cy + 20) + ' h 18" stroke="#7b6322" stroke-width="2.4" stroke-linecap="round"/>'
    + '<path d="M ' + (cx - 8) + ' ' + (cy - 2) + ' q 8 -12 16 0" fill="none" stroke="#7b6322" stroke-width="2"/>'
    + '<ellipse class="lamp-gloss" cx="' + (cx - 9) + '" cy="' + (cy - 11) + '" rx="7.5" ry="4.6" fill="#ffffff" opacity="0.35" transform="rotate(-28 ' + (cx - 9) + ' ' + (cy - 11) + ')"/>'
    + lab(cx - 13, y + h - 7.5, 'EL', { size: 15.5, fill: '#26333f', weight: 900 })
    + lab(cx + 0.5, y + h - 8, '灯泡', { size: 10.8, fill: '#3c4b59', weight: 800, anchor: 'start' })
    + c.ports.map(p => lab(p.x, y + 28, p.port, { size: 21, fill: '#22303d', weight: 900 })).join('')
    + portsFor(c) + '</g>';
}

function renderTube(c) {
  const { x, y, w, h } = c.rect;
  const rightPort = x + w;
  return '<g class="component tube" data-comp="TUBE" data-lit="false" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="14" fill="#37424d" stroke="#1a222a" stroke-width="1.4"/>'
    + '<rect x="' + (x + 6) + '" y="' + (y + 6) + '" width="' + (w - 12) + '" height="' + (h - 12) + '" rx="10" fill="#e9edf1" stroke="#9aa6b1" stroke-width="0.9"/>'
    + '<rect class="tube-glow" x="' + (x + 22) + '" y="' + (y + 19) + '" width="' + (w - 72) + '" height="26" rx="13" fill="#eaf6ff" stroke="#b7c9d8" stroke-width="1.2"/>'
    + '<rect class="tube-core" x="' + (x + 28) + '" y="' + (y + 26) + '" width="' + (w - 84) + '" height="12" rx="6" fill="#ffffff" opacity="0.8"/>'
    + '<rect x="' + (x + 8) + '" y="' + (y + 17) + '" width="14" height="30" rx="3" fill="#8a96a2" stroke="#596571" stroke-width="0.8"/>'
    + '<rect x="' + (x + w - 50) + '" y="' + (y + 17) + '" width="14" height="30" rx="3" fill="#8a96a2" stroke="#596571" stroke-width="0.8"/>'
    + lab(x + 12, y + 70, 'TUBE', { size: 18, fill: '#26333f', weight: 900, anchor: 'start' })
    + lab(x + 60, y + 69.2, '日光灯管', { size: 10.8, fill: '#3c4b59', weight: 800, anchor: 'start' })
    + c.ports.map(p => lab(rightPort - 14, p.y + 7.2, p.port, { size: 21, fill: '#22303d', weight: 900, anchor: 'end' })).join('')
    + portsFor(c) + '</g>';
}

function renderBallast(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  return '<g class="component ballast" data-comp="BALLAST" data-live="false" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="9" fill="#3b4652" stroke="#1a222a" stroke-width="1.4"/>'
    + '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="' + (h - 8) + '" rx="6" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>'
    + '<rect x="' + (x + 40) + '" y="' + (y + 10) + '" width="' + (w - 80) + '" height="' + (h - 20) + '" rx="6" fill="#2e3944" stroke="#131a20" stroke-width="1"/>'
    + '<circle class="ballast-led" cx="' + (x + 49) + '" cy="' + (y + 21) + '" r="3.8" fill="#7a858f"/>'
    + '<path d="M ' + (x + 58) + ' ' + (y + 34) + ' q 5 -11 10 0 q 5 11 10 0 q 5 -11 10 0 q 5 11 10 0" fill="none" stroke="#f0b350" stroke-width="2.2" stroke-linecap="round"/>'
    + lab(cx, y + 67, '镇流器', { size: 22, fill: '#ffffff', weight: 900 })
    + lab(cx, y + 86, 'BALLAST', { size: 11, fill: '#cfd9e3', weight: 800 })
    + c.ports.map(p => lab(p.x === x ? x + 14 : x + w - 14, p.y + 7.2, p.port, { size: 21, fill: '#22303d', weight: 900, anchor: p.x === x ? 'start' : 'end' })).join('')
    + portsFor(c) + '</g>';
}

function renderSocket(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + 88, cy = y + 88;
  return '<g class="component socket" data-comp="XS" data-live="false" data-pe-ok="false" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="#f4f6f8" stroke="#8b97a3" stroke-width="1.5"/>'
    + '<circle cx="' + cx + '" cy="' + cy + '" r="52" fill="#ffffff" stroke="#aab5bf" stroke-width="1.2"/>'
    + '<circle class="socket-glow" cx="' + cx + '" cy="' + cy + '" r="48" fill="none" stroke="#ffd257" stroke-width="4" opacity="0"/>'
    + '<rect x="' + (cx - 5) + '" y="' + (cy - 29) + '" width="10" height="23" rx="4" fill="#2b3540"/>'
    + '<rect x="' + (cx - 25) + '" y="' + (cy + 4) + '" width="10" height="23" rx="4" fill="#2b3540" transform="rotate(32 ' + (cx - 20) + ' ' + (cy + 15.5) + ')"/>'
    + '<rect x="' + (cx + 15) + '" y="' + (cy + 4) + '" width="10" height="23" rx="4" fill="#2b3540" transform="rotate(-32 ' + (cx + 20) + ' ' + (cy + 15.5) + ')"/>'
    + '<circle cx="' + cx + '" cy="' + (cy + 4) + '" r="4" fill="#b9c3cc" stroke="#6d7883" stroke-width="0.8"/>'
    + lab(cx - 33, y + h - 8.5, 'XS', { size: 16, fill: '#26333f', weight: 900, anchor: 'start' })
    + lab(cx - 8.5, y + h - 8.5, '三孔插座', { size: 10.5, fill: '#3c4b59', weight: 800, anchor: 'start' })
    + lab(x + 12, y + 48 + 7.2, 'L', { size: 21, fill: '#22303d', weight: 900, anchor: 'start' })
    + lab(x + 12, y + 88 + 7.2, 'N', { size: 21, fill: '#22303d', weight: 900, anchor: 'start' })
    + lab(cx, y + 28, 'PE', { size: 21, fill: '#22303d', weight: 900 })
    + portsFor(c) + '</g>';
}

function renderSPD(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2;
  return '<g class="component spd" data-comp="SPD" data-live="false" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="#3b4652" stroke="#1a222a" stroke-width="1.4"/>'
    + '<rect x="' + (x + 5) + '" y="' + (y + 5) + '" width="' + (w - 10) + '" height="' + (h - 10) + '" rx="5" fill="url(#moduleFace)" stroke="#98a4af" stroke-width="0.9"/>'
    + '<rect x="' + (x + 20) + '" y="' + (y + 38) + '" width="' + (w - 40) + '" height="46" rx="6" fill="#2b3641" stroke="#12191f" stroke-width="1"/>'
    + '<path d="M ' + (cx + 1) + ' ' + (y + 46) + ' l -9 14 h 11 l -6 16 l 16 -20 h -11 l 8 -10 z" fill="#ffd15c" stroke="#8a6410" stroke-width="0.8"/>'
    + '<circle class="spd-led" cx="' + (x + 30) + '" cy="' + (y + 46) + '" r="4" fill="#7b8792"/>'
    + lab(cx, y + 112, 'SPD', { size: 28, fill: '#182634', weight: 900 })
    + lab(cx, y + 126.5, '电涌保护器', { size: 11.5, fill: '#33404c', weight: 800 })
    + c.ports.map(p => p.side === 'top' ? lab(p.x, y + 28, p.port, { size: 21, fill: '#22303d', weight: 900 }) : lab(p.x, y + h - 12, p.port, { size: 21, fill: '#22303d', weight: 900 })).join('')
    + portsFor(c) + '</g>';
}

function renderBar(c) {
  const { x, y, w, h } = c.rect;
  const key = c.barKey;
  const fill = key === 'PE' ? 'url(#busPE)' : 'url(#railMetal)';
  const dots = Array.from({ length: 6 }, (_, i) => '<circle cx="' + (x + 28 + i * ((w - 56) / 5)) + '" cy="' + (y + 44) + '" r="6.5" fill="url(#screwMetal)" stroke="#596571" stroke-width="1"/>').join('');
  return '<g class="component busbar" data-bar="' + key + '" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="9" fill="#f4f6f8" stroke="#8e9aa6" stroke-width="1.3"/>'
    + '<rect x="' + (x + 12) + '" y="' + (y + 32) + '" width="' + (w - 24) + '" height="26" rx="6" fill="' + fill + '" stroke="#3f4a55" stroke-width="1.1"/>' + dots
    + lab(x + w / 2, y + 72, key === 'N' ? 'N · 零排' : 'PE · 地排', { size: 13.5, fill: '#1f2d3a', weight: 900 })
    + lab(x + w / 2, y + 28, key, { size: 21, fill: '#22303d', weight: 900 })
    + portsFor(c) + '</g>';
}

function renderSwitch(c) {
  const { x, y, w, h } = c.rect;
  const cx = x + w / 2, cy = y + h / 2;
  const isS3 = c.swKind === 'S3';
  const sub = isS3 ? 'S3 · 单控' : c.id + ' · 双控';
  const left = c.ports.filter(p => p.side === 'left');
  const right = c.ports.filter(p => p.side === 'right');
  const fs = isS3 ? 20 : 18;
  const pos = (p) => lab(p.x + (p.side === 'left' ? 11 : -11), p.y + 6.6, p.port, { size: fs, fill: '#22303d', weight: 900, anchor: p.side === 'left' ? 'start' : 'end' });
  // 拨柄放在两侧端子标签之间的空档：单控居中；双控放在双端子一侧（S1 在右侧，S2 在左侧）
  const lx = isS3 ? cx : (left.length >= 2 ? x + 27 : x + w - 27);
  const knobX = lx - 6, knobY = isS3 ? cy - 6 : y + 37;
  return '<g class="component switch-toggle" data-switch="' + c.id + '" data-position="1" data-closed="true" filter="url(#dropShadow)">'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="9" fill="#49545f" stroke="#1e262e" stroke-width="1.5"/>'
    + '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="' + (h - 8) + '" rx="6" fill="url(#moduleFace)" stroke="#94a0ac" stroke-width="0.9"/>'
    + lab(cx, y + 15.5, sub, { size: 11.5, fill: '#22303d', weight: 900 })
    + left.concat(right).map(pos).join('')
    + '<rect x="' + (lx - 16) + '" y="' + (isS3 ? cy + 1 : y + 31) + '" width="32" height="12" rx="6" fill="#1f2933"/>'
    + '<g class="switch-lever"><circle cx="' + knobX + '" cy="' + knobY + '" r="' + (isS3 ? 7 : 5.5) + '" fill="url(#handleGrad)" stroke="#0c1218" stroke-width="1"/>'
    + '<line x1="' + knobX + '" y1="' + knobY + '" x2="' + knobX + '" y2="' + (knobY - (isS3 ? 15 : 12)) + '" stroke="#e1e8ee" stroke-width="' + (isS3 ? 3 : 2.6) + '" stroke-linecap="round"/></g>'
    + '<circle class="switch-led" cx="' + (isS3 ? x + w - 9 : cx + 22) + '" cy="' + (y + 10) + '" r="3.4" fill="#51c97a"/>'
    + '<text class="switch-pos-text" x="' + cx + '" y="' + (y + h - 6) + '" text-anchor="middle" font-size="11.5" font-weight="900" fill="#1c6b3a">' + (isS3 ? '闭合' : '位置 1') + '</text>'
    + portsFor(c) + '</g>';
}

const RENDERERS = {
  power: renderPower, breaker: renderBreaker, fuse: renderFuse, contactor: renderContactor, relay: renderRelay,
  button: renderButton, motor: renderMotor, kwh: renderKWH, lamp: renderLamp, tube: renderTube, ballast: renderBallast,
  socket: renderSocket, spd: renderSPD, bar: renderBar, switch: renderSwitch,
};

function buildLayout(def) {
  const components = def.components;
  const componentById = Object.fromEntries(components.map(c => [c.id, c]));
  const terminalList = components.flatMap(c => c.ports);
  const terminals = Object.fromEntries(terminalList.map(p => [p.id, p]));
  const obstacles = components.map(c => ({ id: c.id, ...c.rect }));
  return {
    id: def.id, kind: def.kind, board: { width: BOARD.width, height: def.height || BOARD.height, grid: BOARD.grid }, fitCrop: def.fitCrop || null, components, componentById, terminalList, terminals, obstacles,
    sourceKinds: def.sourceKinds,
    renderBoardBase: () => renderBoardBase(def),
    renderComponents: () => components.map(c => RENDERERS[c.type](c)).join('\n'),
    renderDefs,
    extraDefs: [
      '<radialGradient id="lampYellow" cx="0.38" cy="0.32" r="0.8">',
      '<stop offset="0" stop-color="#fffbe6"/><stop offset="0.42" stop-color="#ffe066"/><stop offset="0.8" stop-color="#e8a91d"/><stop offset="1" stop-color="#b57c0c"/>',
      '</radialGradient>',
    ].join(''),
  };
}

/* ================================================================== */
/* K31-03：三相异步电动机单向连续运转（带点动）                        */
/* ================================================================== */
const k3103 = buildLayout({
  id: 'k31-03', kind: 'motor',
  boardTitle: 'K31-03 · 三相异步电动机单向连续运转（带点动）控制电路',
  boardTitleHint: ' · 左列主回路 / 右列控制回路 · 8px 栅格 / 正交布线',
  sourceKinds: { 'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3', 'PWR:PE': 'PE' },
  rails: [152, 408, 656, 936, 1080, 1304],
  zones: [
    { x: 24, y: 40, w: 1000, h: 1400, tagX: 720, tag: '主回路 · QF1→FU1→KM1→FR→M', neutral: '主回路' },
    { x: 1536, y: 40, w: 440, h: 1400, tag: '控制回路 · FU2 → SB3 停止 → SB2 点动 / SB1 启动', fill: 'rgba(20,150,130,0.03)', tagFill: '#14857a', neutral: '控制回路' },
  ],
  components: [
    power('PWR', 128, 56, 224, 160, ['L1', 'L2', 'L3', 'PE'], '电源排 · 三相四线 380V'),
    breaker('QF1', 512, 80, 192, 160, 3, '三相主回路断路器'),
    fuse('FU1', 472, 336, 160, 144, 3, '主回路三相熔断器 FU1'),
    contactor('KM1', 520, 560, '交流接触器 KM1'),
    relay(544, 864, '热继电器 FR'),
    motor(520, 1144, '三相异步电动机 M'),
    fuse('FU2', 1568, 336, 128, 144, 2, '控制回路熔断器 FU2'),
    button('SB3', 1640, 584, 72, 136, 'stop', 'nc2', '停止按钮 SB3'),
    button('SB2', 1640, 792, 72, 144, 'jog', 'composite', '点动按钮 SB2（复合按钮）'),
    button('SB1', 1640, 1008, 72, 144, 'start', 'composite', '启动按钮 SB1（复合按钮）'),
  ],
});

/* ================================================================== */
/* K31-05：三相异步电动机正反转运行电路                                */
/* 网表（对照纸质原图）：KM1/KM2 进线相序相同（L1/L2/L3），KM2 出线端换相 */
/* （KM2:T1→FR:L3、KM2:T2→FR:L2、KM2:T3→FR:L1，即 L1、L3 互换，L2 不变）； */
/* 控制回路：SB1/SB2 只用常开 3-4，互锁仅靠 KM2(21-22) / KM1(21-22) 常闭。 */
/* ================================================================== */
const K3105_NOTES = (() => {
  const pill = (x, y, w, h) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="#ffffff" fill-opacity="0.92" stroke="#c3d1de" stroke-width="0.9"/>';
  // 左侧主回路 5 步速记（与左侧元件行对齐）
  const mainSteps = [
    [152, '①', '电源 + 断路器', 'PWR 三相五线 → QF1 3P'],
    [408, '②', '主回路熔断器', 'FU1 → KM1/KM2 进线'],
    [684, '③', '交流接触器', 'KM1 正转 · KM2 反转换相'],
    [992, '④', '热继电器', 'FR 主回路 + 95-96 常闭'],
    [1352, '⑤', '电动机', 'M 三相绕组 U/V/W + PE'],
  ].map(([cy, no, title, sub]) => '<g class="zone-note train-only-hint">'
    + pill(38, cy - 25, 208, 48)
    + '<circle cx="62" cy="' + (cy - 1) + '" r="12.5" fill="#ffffff" stroke="#8fa7bf" stroke-width="1.2"/>'
    + '<text x="62" y="' + (cy + 3.6) + '" text-anchor="middle" font-size="12.5" font-weight="900" fill="#2b6cb0">' + no + '</text>'
    + '<text x="84" y="' + (cy - 3) + '" font-size="14" font-weight="900" fill="#2a4258">' + title + '</text>'
    + '<text x="84" y="' + (cy + 15) + '" font-size="10.5" font-weight="700" fill="#5d7186">' + sub + '</text></g>').join('');
  // 右侧控制回路速记（位于 SB1 / SB2 下方）
  const tx = 1562;
  const row = (y, text, o = {}) => '<text x="' + tx + '" y="' + y + '" font-size="' + (o.size || 10.5) + '" font-weight="' + (o.weight || 700) + '" fill="' + (o.fill || '#3a4c5e') + '">' + text + '</text>';
  const ctrlCard = '<g class="zone-note train-only-hint">' + pill(1548, 1096, 416, 304)
    + '<text x="' + tx + '" y="1126" font-size="13" font-weight="900" fill="#24575e">控制回路速记</text>'
    + '<text x="' + (tx + 88) + '" y="1126" font-size="10.5" font-weight="700" fill="#5d7186">按钮只用常开 · 仅接触器常闭互锁</text>'
    + '<line x1="' + tx + '" y1="1137" x2="1948" y2="1137" stroke="#d3dee8" stroke-width="0.8"/>'
    + row(1160, '① 取电：QF1:T1 → FU2:1（黄）· QF1:T2 → FU2:3（绿）')
    + row(1187, '② 停止/保护：FU2:2 → FR:95-96 → SB3:1（红，NC）')
    + row(1214, '③ 母线：SB3:2 → SB1:3 → KM1:13 / SB2:3 / KM2:13')
    + row(1241, '④ 正转：SB1 ‖ KM1(13-14) → KM2(21-22) → KM1:A1；A2 回 FU2:4')
    + row(1268, '⑤ 反转：SB2 ‖ KM2(13-14) → KM1(21-22) → KM2:A1；A2 回 FU2:4')
    + '<line x1="' + tx + '" y1="1281" x2="1948" y2="1281" stroke="#d3dee8" stroke-width="0.8"/>'
    + row(1304, '互锁：KM2(21-22) 串正转、KM1(21-22) 串反转，两 KM 不能同时吸合', { fill: '#1c7a6e', weight: 800 })
    + row(1331, '换相：KM2 出线 L1/L3 互换（T1→FR:L3、T3→FR:L1），L2 不变')
    + row(1358, '线色：KM1 出线黄/绿/红；KM2 换相线按所带电源相色（黄/绿/红）')
    + '</g>';
  const corridor = '<g class="zone-corridor train-only-hint">'
    + '<line x1="1332" y1="44" x2="1332" y2="1500" stroke="#9fb3c8" stroke-width="1.2" stroke-dasharray="4 10" opacity="0.85"/>'
    + '<line x1="1524" y1="44" x2="1524" y2="1500" stroke="#9fb3c8" stroke-width="1.2" stroke-dasharray="4 10" opacity="0.85"/>'
    + '<text x="1428" y="68" text-anchor="middle" font-size="13" font-weight="900" fill="#4d6275" letter-spacing="2">走线走廊</text>'
    + '<text x="1428" y="88" text-anchor="middle" font-size="10.8" font-weight="700" fill="#7a8c9c">控制线回左列：</text>'
    + '<text x="1428" y="103" text-anchor="middle" font-size="10.8" font-weight="700" fill="#7a8c9c">KM1 / KM2 线圈 · 自锁 · 互锁</text>'
    + '<text x="1428" y="118" text-anchor="middle" font-size="10.8" font-weight="700" fill="#7a8c9c">FR 95-96 · FU2 取电</text>'
    + '<path d="M 1470 132 H 1388 M 1396 125 L 1388 132 L 1396 139" fill="none" stroke="#9fb3c8" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'
    + '</g>';
  return mainSteps + corridor + ctrlCard;
})();

const k3105 = buildLayout({
  id: 'k31-05', kind: 'motor',
  height: 1536,
  // 「适配一屏」取景范围：裁掉顶部标题条带与底部多余留白（纯取景，不改任何器件与端子坐标）
  fitCrop: { top: 32, bottom: 8 },
  boardTitle: 'K31-05 · 三相异步电动机正反转运行电路',
  boardTitleHint: ' · 左列主回路（KM1/KM2 出线换相）/ 右列控制回路（接触器互锁）· 8px 栅格',
  sourceKinds: { 'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3', 'PWR:PE': 'PE' },
  rails: [152, 408, 684, 992, 1352],
  zones: [
    { x: 24, y: 36, w: 1296, h: 1472, tagX: 720, tag: '主回路（左列）· PWR + QF1 → FU1 → KM1 / KM2（出线换相）→ FR → M', tagFill: '#2b6cb0', neutral: '主回路' },
    { x: 1536, y: 36, w: 440, h: 1472, tag: '控制回路 · FU2→SB3→SB1 正转 / SB2 反转（互锁）', fill: 'rgba(20,150,130,0.03)', tagFill: '#14857a', neutral: '控制回路' },
  ],
  notes: K3105_NOTES,
  components: [
    power('PWR', 264, 56, 224, 160, ['L1', 'L2', 'L3', 'PE'], '电源排 · 三相四线 380V'),
    breaker('QF1', 520, 80, 192, 160, 3, '三相主回路断路器'),
    fuse('FU1', 392, 336, 160, 144, 3, '主回路三相熔断器 FU1'),
    contactor('KM1', 304, 584, '交流接触器 KM1（正转）'),
    contactor('KM2', 736, 584, '交流接触器 KM2（反转）'),
    relay(520, 896, '热继电器 FR'),
    motor(496, 1208, '三相异步电动机 M'),
    fuse('FU2', 1640, 336, 128, 144, 2, '控制回路熔断器 FU2'),
    button('SB3', 1672, 616, 72, 136, 'stop', 'nc2', '停止按钮 SB3（常闭）'),
    button('SB1', 1576, 896, 72, 144, 'start', 'no2', '正转启动按钮 SB1（常开）'),
    button('SB2', 1768, 896, 72, 144, 'reverse', 'no2', '反转启动按钮 SB2（常开）'),
  ],
});

/* ================================================================== */
/* K31-01：低压配电箱安装接线                                          */
/* ================================================================== */
const k3101 = buildLayout({
  id: 'k31-01', kind: 'distribution',
  boardTitle: 'K31-01 · 低压配电箱安装接线',
  boardTitleHint: ' · 总开关 QF1 → 电涌保护 SPD / 零排 N / 地排 PE / 分路 QF2–QF5 · 8px 栅格',
  sourceKinds: { 'PWR:L': 'L1', 'PWR:N': 'N', 'PWR:PE': 'PE' },
  rails: [224, 552, 1000, 1200],
  zones: [
    { x: 24, y: 40, w: 1952, h: 800, tag: '进线总开关 + 电涌保护 + 分路开关（QF1 → SPD / QF2 厨卫插座 / QF3 房间插座 / QF4 照明1 / QF5 照明2）', neutral: '进线开关、电涌保护与分路开关' },
    { x: 24, y: 860, w: 1952, h: 580, tag: '零排 N（工作零线） / 地排 PE（保护接地）', fill: 'rgba(20,150,130,0.03)', tagFill: '#14857a', neutral: '零排 N / 地排 PE' },
  ],
  components: [
    power('PWR', 96, 184, 176, 160, ['L', 'N', 'PE'], '电源 · 单相三线 220V'),
    breaker('QF1', 400, 224, 168, 144, 2, '总开关（2P）'),
    spd(728, 536, '电涌保护器 SPD'),
    breaker('QF2', 1016, 536, 168, 144, 2, '厨卫插座开关（2P）'),
    breaker('QF3', 1280, 536, 168, 144, 2, '房间插座开关（2P）'),
    breaker('QF4', 1584, 552, 96, 128, 1, '照明 1 开关（1P）'),
    breaker('QF5', 1760, 552, 96, 128, 1, '照明 2 开关（1P）'),
    busbar('N', 688, 920, 224, 80, 'N', '零排 N'),
    busbar('PE', 688, 1160, 224, 80, 'PE', '地排 PE'),
  ],
});

/* ================================================================== */
/* K31-02：单相电能表带照明电路的接线                                  */
/* ================================================================== */
const BAR 	= { x: 1104, y: 1024, w: 120, h: 56 };
const k3102 = buildLayout({
  id: 'k31-02', kind: 'lighting',
  boardTitle: 'K31-02 · 单相电能表带照明电路的接线',
  boardTitleHint: ' · KWH → QF1 → QF2 漏保 / 插座 XS 与 QF3 照明（S3 单控 + S1/S2 双控 + 镇流器/灯管）· 8px 栅格',
  sourceKinds: { 'PWR:L': 'L1', 'PWR:N': 'N', 'PWR:PE': 'PE' },
  rails: [248, 816, 1064],
  zones: [
    { x: 24, y: 40, w: 1952, h: 560, tag: '电能计量 + 总开关 + 漏电保护插座支路（KWH → QF1 → QF2 → XS，PE 直接引自电源）', neutral: '电能表、总开关与插座支路' },
    { x: 24, y: 640, w: 1952, h: 800, tag: '照明支路（QF3 → S3 单控日光灯 / S1–S2 双控灯泡）', fill: 'rgba(20,150,130,0.03)', tagFill: '#14857a', neutral: '照明支路' },
  ],
  components: [
    power('PWR', 80, 200, 176, 144, ['L', 'N', 'PE'], '电源 · 单相三线 220V'),
    kwh(352, 144, '单相电能表 KWH'),
    breaker('QF1', 736, 232, 168, 144, 2, '总开关 QF1（2P）'),
    breaker('QF2', 1008, 232, 168, 144, 2, '漏电保护器 QF2（2P）'),
    socket(1280, 208, '三孔插座 XS'),
    breaker('QF3', 976, 744, 168, 144, 2, '照明支路开关 QF3（2P）'),
    tube(168, 1056, '日光灯管 TUBE'),
    ballast(416, 1040, '镇流器 BALLAST'),
    switchComp('S3', 760, 1024, 80, 64, [
      P('S3', '1', 760, 1056, 'left', '1 进线端', 'in', '单控开关 S3 进线端，接 QF3:T1 照明相线。'),
      P('S3', '2', 840, 1056, 'right', '2 出线端', 'out', '单控开关 S3 出线端，接镇流器 L 端。'),
    ], 'S3', '单控开关 S3'),
    switchComp('S1', 1000, 1000, 96, 80, [
      P('S1', 'COM', 1000, 1040, 'left', '公共端 COM', 'in', '双控开关 S1 公共端，接 QF3:T1 照明相线。'),
      P('S1', 'L1', 1096, 1024, 'right', 'L1 端', 'out', '双控开关 S1 的 L1 端，接 S2:L1。'),
      P('S1', 'L2', 1096, 1056, 'right', 'L2 端', 'out', '双控开关 S1 的 L2 端，接 S2:L2。'),
    ], 'S1', '双控开关 S1'),
    switchComp('S2', 1320, 1000, 96, 80, [
      P('S2', 'L1', 1320, 1024, 'left', 'L1 端', 'in', '双控开关 S2 的 L1 端，接 S1:L1。'),
      P('S2', 'L2', 1320, 1056, 'left', 'L2 端', 'in', '双控开关 S2 的 L2 端，接 S1:L2。'),
      P('S2', 'COM', 1416, 1040, 'right', '公共端 COM', 'out', '双控开关 S2 公共端，接灯泡 LAMP:L。'),
    ], 'S2', '双控开关 S2'),
    lamp('LAMP', 1584, 1000, 112, 112, '灯泡 EL'),
  ],
});

export const EXTRA_LAYOUTS = [k3101, k3102, k3103, k3105];
