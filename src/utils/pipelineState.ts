import type {
  ApiProvider,
  NodeId,
  NodeResult,
  ResolutionMode,
  StudioControls,
} from '../types/studio';

export interface NodeDescriptor {
  id: NodeId;
  stageLabel: string;
  title: string;
  subtitle: string;
  isManualOnly?: boolean;
}

export const PIPELINE_NODES: readonly NodeDescriptor[] = [
  {
    id: '1A',
    stageLabel: 'Node 1A',
    title: '纯净背景板拆层',
    subtitle: '并发移除人物与穿帮杂物，按原透视无痕补全场景',
  },
  {
    id: '1B',
    stageLabel: 'Node 1B',
    title: '透明主体精细抠层',
    subtitle: '并发提取发丝/蕾丝/皮草透明底人物，严格锁位',
  },
  {
    id: '2',
    stageLabel: 'Node 2',
    title: '结构精雕与洁净初修',
    subtitle: '液化塑形、去瑕疵暗影与杂毛整理（人物第一遍）',
  },
  {
    id: '3A',
    stageLabel: 'Node 3A',
    title: '人像影调与质感迁移',
    subtitle: '高低频磨皮、中性灰塑形、丝袜高光与妆面精修（第二遍）',
  },
  {
    id: '3B',
    stageLabel: 'Node 3B',
    title: '背景氛围与虚化迁移',
    subtitle: '参考图抽色定调、大光圈电影感虚化与顶光晕影',
  },
  {
    id: '4',
    stageLabel: 'Node 4',
    title: '物理融光与光学定调',
    subtitle: '边缘冷白环境光包裹、接触阴影与 1/2 黑柔光晕合图',
  },
  {
    id: '4B',
    stageLabel: 'Node 4B',
    title: '脸部高清特写拼回',
    subtitle: '1:1 2K 原片五官锁定精修 + 椭圆余弦羽化无缝拼回',
  },
] as const;

export function createInitialNodeResults(): Record<NodeId, NodeResult> {
  const ids: NodeId[] = ['1A', '1B', '2', '3A', '3B', '4', '4B', '5-8K', '5-FX'];
  const record = {} as Record<NodeId, NodeResult>;
  for (const id of ids) {
    record[id] = {
      nodeId: id,
      status: 'idle',
      dataUrl: null,
      width: 0,
      height: 0,
      elapsedMs: 0,
      hasAlpha: false,
      needsAlphaWarning: false,
      floodFillApplied: false,
      updatedAt: 0,
    };
  }
  return record;
}

/**
 * Checks whether all required upstream node outputs are available to run `nodeId`
 * independently via 单步重跑 (Re-run).
 */
export function canRunSingleNode(
  nodeId: NodeId,
  outputs: Record<NodeId, NodeResult>,
  hasSourcePhoto: boolean,
  hasReferencePhoto: boolean,
  controls: StudioControls
): { ok: boolean; reason?: string } {
  if (!hasSourcePhoto) {
    return { ok: false, reason: '请先上传原片' };
  }

  switch (nodeId) {
    case '1A':
    case '1B':
      return { ok: true };
    case '2':
      if (!outputs['1B']?.dataUrl) {
        return { ok: false, reason: '需先完成 Node 1B 透明主体层' };
      }
      return { ok: true };
    case '3A':
      if (!outputs['2']?.dataUrl) {
        return { ok: false, reason: '需先完成 Node 2 初修人物层' };
      }
      if (!hasReferencePhoto) {
        return { ok: false, reason: '请先上传质感参考图' };
      }
      return { ok: true };
    case '3B':
      if (!outputs['1A']?.dataUrl) {
        return { ok: false, reason: '需先完成 Node 1A 背景板' };
      }
      if (controls.backgroundStrategy === 'match_reference' && !hasReferencePhoto) {
        return { ok: false, reason: '跟随参考图抽色需上传参考图' };
      }
      return { ok: true };
    case '4':
      if (!outputs['3A']?.dataUrl || !outputs['3B']?.dataUrl) {
        return { ok: false, reason: '需先完成 Node 3A 与 Node 3B' };
      }
      if (!hasReferencePhoto) {
        return { ok: false, reason: '请先上传质感参考图' };
      }
      return { ok: true };
    case '4B':
      if (!outputs['4']?.dataUrl) {
        return { ok: false, reason: '需先完成 Node 4 合图' };
      }
      if (!hasReferencePhoto) {
        return { ok: false, reason: '请先上传质感参考图' };
      }
      return { ok: true };
    case '5-8K':
    case '5-FX':
      if (!outputs['4']?.dataUrl) {
        return { ok: false, reason: '需先完成 Node 4 主流程合图' };
      }
      return { ok: true };
  }
}

/**
 * Estimates total API cost in USD for display in the studio workspace bar.
 */
export function estimatePipelineCost(
  resolutionMode: ResolutionMode,
  enableFacePatch: boolean,
  has8K: boolean,
  hasFx: boolean,
  provider: ApiProvider
): { estimatedUsd: number; callCount: number; summaryLabel: string } {
  // Base pipeline calls: 1A, 1B, 2, 3A, 3B, 4 (+ optional 4B) + optional 5-8K / 5-FX
  let callCount = 6 + (enableFacePatch ? 1 : 0);
  if (has8K) callCount += 1;
  if (hasFx) callCount += 1;

  // Indicative per-resolution cost weights (Nano Banana 3 official pricing tier)
  const cost1K = 0.039;
  const cost2K = 0.075;
  const cost4K = 0.145;
  const cost8K = 0.28;

  let total = 0;
  if (resolutionMode === 'preview_1k') {
    total += 6 * cost1K;
    if (enableFacePatch) total += cost2K;
  } else {
    // 2K: 1A, 1B, 2, 3B (4 calls); 4K: 3A, 4 (2 calls); 2K: 4B
    total += 4 * cost2K + 2 * cost4K;
    if (enableFacePatch) total += cost2K;
  }

  if (has8K) total += cost8K;
  if (hasFx) total += cost4K;

  const prefix = provider === 'gemini' ? '约 $' : '参考估值 ~$';
  return {
    estimatedUsd: Number(total.toFixed(2)),
    callCount,
    summaryLabel: `${prefix}${total.toFixed(2)}（${callCount} 次出图）`,
  };
}
