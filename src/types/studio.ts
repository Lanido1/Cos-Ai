export type ApiProvider = 'gemini' | 'openai_relay';

export type RelayEndpointMode = 'chat_completions' | 'images_edits';

export interface OpenAIRelayConfig {
  baseUrl: string;
  apiKey: string;
  modelId: string;
  endpointMode: RelayEndpointMode;
  availableModels: string[];
}

export interface ApiSettings {
  provider: ApiProvider;
  relay: OpenAIRelayConfig;
}

export type AspectRatio =
  | '1:1'
  | '2:3'
  | '3:2'
  | '3:4'
  | '4:3'
  | '4:5'
  | '5:4'
  | '9:16'
  | '16:9'
  | '21:9';

export type ResolutionToken = '1K' | '2K' | '4K' | '8K';

export type BackgroundMode = 'TRANSPARENT' | 'AUTO';

export type NodeId =
  | '1A'
  | '1B'
  | '2'
  | '3A'
  | '3B'
  | '4'
  | '4B'
  | '5-8K'
  | '5-FX';

export type LiquifyIntensity = 'gentle' | 'standard_pear' | 'strong_anime';

export type BackgroundStrategy = 'match_reference' | 'preserve_original_bokeh';

export type SkinPreset =
  | 'reference_adaptive'
  | 'xhs_porcelain_promist'
  | 'film_micrograin';

export type RunMode = 'auto' | 'pause_after_node2';

export type ResolutionMode = 'preview_1k' | 'tiered_4k';

export interface StudioControls {
  liquifyIntensity: LiquifyIntensity;
  preservePearThighs: boolean;
  lockOriginalFaceShape: boolean;
  backgroundStrategy: BackgroundStrategy;
  removeFloorProps: boolean;
  skinPreset: SkinPreset;
  runMode: RunMode;
  resolutionMode: ResolutionMode;
  enableFacePatch: boolean;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface UploadedPhoto {
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  mappedAspectRatio: AspectRatio;
  fullResObjectUrl: string;
  /** Downscaled <= 2048px PNG data URL for API payloads */
  workingPngDataUrl: string;
  workingWidth: number;
  workingHeight: number;
  fileSizeBytes: number;
}

export type NodeStatus =
  | 'idle'
  | 'running'
  | 'completed'
  | 'paused'
  | 'error'
  | 'cors_manual_needed';

export interface FacePatchMeta {
  clampedNormRect: NormalizedRect;
  featheredPatchDataUrl: string;
  featheredPatchWidth: number;
  featheredPatchHeight: number;
  rawPatchDataUrl: string;
}

export interface NodeResult {
  nodeId: NodeId;
  status: NodeStatus;
  dataUrl: string | null;
  width: number;
  height: number;
  elapsedMs: number;
  hasAlpha: boolean;
  needsAlphaWarning: boolean;
  floodFillApplied: boolean;
  originalDataUrlBeforeAlphaFix?: string;
  remoteUrlForCorsFallback?: string;
  error?: string;
  facePatchMeta?: FacePatchMeta;
  updatedAt: number;
}

export type SupplementalPrompts = Record<NodeId, string>;

export interface PipelineRuntimeState {
  isRunning: boolean;
  isPausedAfterNode2: boolean;
  activeNodeIds: NodeId[];
  lastError: string | null;
}
