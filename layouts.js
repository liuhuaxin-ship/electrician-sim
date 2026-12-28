// layouts.js — 多科目布局注册表：K31-04 复用 components.js，其余 4 科来自 extra-layouts.js
import {
  BOARD as K3104_BOARD, COMPONENTS as K3104_COMPONENTS, COMPONENT_BY_ID as K3104_COMPONENT_BY_ID,
  TERMINAL_LIST as K3104_TERMINAL_LIST, TERMINALS as K3104_TERMINALS, OBSTACLES as K3104_OBSTACLES,
  renderDefs as k3104RenderDefs, renderBoardBase as k3104RenderBoardBase, renderComponents as k3104RenderComponents,
} from './components.js';
import { EXTRA_LAYOUTS } from './extra-layouts.js';

/** K31-04 布局（直接包装 components.js 现有导出，保持原坐标、端口与渲染不变） */
const k3104 = {
  id: 'k31-04', kind: 'motor',
  board: K3104_BOARD,
  // 「适配一屏」取景范围：裁掉顶部标题条带与底部多余留白（学习/考场都生效，纯取景，不改任何器件与端子坐标）
  fitCrop: { top: 32, bottom: 8 },
  components: K3104_COMPONENTS,
  componentById: K3104_COMPONENT_BY_ID,
  terminalList: K3104_TERMINAL_LIST,
  terminals: K3104_TERMINALS,
  obstacles: K3104_OBSTACLES,
  sourceKinds: { 'PWR:L1': 'L1', 'PWR:L2': 'L2', 'PWR:L3': 'L3', 'PWR:PE': 'PE' },
  renderBoardBase: k3104RenderBoardBase,
  renderComponents: k3104RenderComponents,
  renderDefs: k3104RenderDefs,
  extraDefs: '',
};

export const LAYOUTS = [k3104, ...EXTRA_LAYOUTS];
export function getLayout(taskId) {
  const layout = LAYOUTS.find(l => l.id === taskId);
  if (!layout) throw new Error('getLayout: 未知科目布局 "' + taskId + '"（内置布局：' + LAYOUTS.map(l => l.id).join('、') + '）');
  return layout;
}
