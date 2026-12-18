import type {
  ApiSettings,
  AspectRatio,
  NodeId,
  OpenAIRelayConfig,
  ResolutionToken,
} from '../types/studio';
import { NODE_BACKGROUND_MODE } from '../utils/prompts';
import {
  buildChatCompletionsUrl,
  buildImagesEditsUrl,
  buildModelsUrl,
} from '../utils/urlBuilder';
import { extractImageFromRelayResponse } from '../utils/relayParser';
import {
  CorsBlockedError,
  convertRemoteUrlToPngDataUrl,
  dataUrlToPngBlob,
} from '../utils/imageProcessing';

const STORAGE_KEY = 'cospro_studio_api_settings_v1';

export const DEFAULT_API_SETTINGS: ApiSettings = {
  provider: 'gemini',
  relay: {
    baseUrl: '',
    apiKey: '',
    modelId: 'gemini-nano-banana-3',
    endpointMode: 'chat_completions',
    availableModels: [],
  },
};

export function loadApiSettings(): ApiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_API_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ApiSettings>;
    return {
      provider: parsed.provider === 'openai_relay' ? 'openai_relay' : 'gemini',
      relay: {
        baseUrl: parsed.relay?.baseUrl ?? '',
        apiKey: parsed.relay?.apiKey ?? '',
        modelId: parsed.relay?.modelId || 'gemini-nano-banana-3',
        endpointMode:
          parsed.relay?.endpointMode === 'images_edits'
            ? 'images_edits'
            : 'chat_completions',
        availableModels: Array.isArray(parsed.relay?.availableModels)
          ? parsed.relay.availableModels
          : [],
      },
    };
  } catch {
    return DEFAULT_API_SETTINGS;
  }
}

export function saveApiSettings(settings: ApiSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export async function checkGeminiServerStatus(): Promise<{
  configured: boolean;
  model: string;
}> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) {
      return { configured: false, model: 'gemini-nano-banana-3' };
    }
    return (await res.json()) as { configured: boolean; model: string };
  } catch {
    return { configured: false, model: 'gemini-nano-banana-3' };
  }
}

export async function fetchRelayModels(
  relay: OpenAIRelayConfig
): Promise<{ ok: boolean; models: string[]; error?: string }> {
  const modelsUrl = buildModelsUrl(relay.baseUrl);
  if (!modelsUrl) {
    return { ok: false, models: [], error: '请先填写有效的 Base URL。' };
  }

  try {
    const headers: Record<string, string> = {};
    if (relay.apiKey.trim()) {
      headers.Authorization = `Bearer ${relay.apiKey.trim()}`;
    }
    const response = await fetch(modelsUrl, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return {
        ok: false,
        models: [],
        error: `拉取模型失败（HTTP ${response.status}）：${text.slice(0, 180) || response.statusText}`,
      };
    }

    const json = (await response.json()) as {
      data?: Array<{ id?: string }>;
      models?: Array<{ id?: string; name?: string }>;
    };

    const extracted = new Set<string>();
    if (Array.isArray(json.data)) {
      for (const item of json.data) {
        if (typeof item?.id === 'string' && item.id.trim()) {
          extracted.add(item.id.trim());
        }
      }
    }
    if (Array.isArray(json.models)) {
      for (const item of json.models) {
        const id = item?.id ?? item?.name;
        if (typeof id === 'string' && id.trim()) {
          extracted.add(id.trim());
        }
      }
    }

    const models = Array.from(extracted).sort();
    return {
      ok: true,
      models,
      error: models.length === 0 ? '连接成功，但接口返回的模型列表为空，可手动输入 Model ID。' : undefined,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const isCorsOrNetwork =
      msg.includes('Failed to fetch') ||
      msg.includes('NetworkError') ||
      msg.includes('Load failed') ||
      err instanceof TypeError;

    return {
      ok: false,
      models: [],
      error: isCorsOrNetwork
        ? '浏览器请求被跨域（CORS）拦截或地址不可达。请检查：1) Base URL 是否正确；2) 第三方中转站是否已允许当前域名的 CORS 跨域请求头（Access-Control-Allow-Origin）。'
        : `连接失败：${msg}`,
    };
  }
}

export interface NodeApiCallParams {
  settings: ApiSettings;
  nodeId: NodeId;
  prompt: string;
  images: string[];
  aspectRatio: AspectRatio;
  imageSize: ResolutionToken;
}

export type NodeApiCallResponse =
  | { kind: 'ok'; dataUrl: string }
  | { kind: 'cors_blocked'; remoteUrl: string; message: string };

function resolutionToOpenAISize(
  aspectRatio: AspectRatio,
  imageSize: ResolutionToken
): string {
  const base = imageSize === '8K' || imageSize === '4K' ? 2048 : imageSize === '2K' ? 1536 : 1024;
  const [wStr, hStr] = aspectRatio.split(':');
  const rw = Number(wStr) || 1;
  const rh = Number(hStr) || 1;
  if (rw === rh) return `${base}x${base}`;
  if (rw > rh) {
    const h = Math.round((base * rh) / rw);
    return `${base}x${h}`;
  }
  const w = Math.round((base * rw) / rh);
  return `${w}x${base}`;
}

export async function callNodeApi(
  params: NodeApiCallParams
): Promise<NodeApiCallResponse> {
  const { settings, nodeId, prompt, images, aspectRatio, imageSize } = params;

  if (settings.provider === 'gemini') {
    const response = await fetch('/api/gemini/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nodeId,
        prompt,
        images,
        aspectRatio,
        imageSize,
        background: NODE_BACKGROUND_MODE[nodeId],
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      dataUrl?: string;
      error?: string;
    };

    if (!response.ok || !data.dataUrl) {
      throw new Error(
        data.error || `Google Gemini API 请求失败（HTTP ${response.status}）`
      );
    }

    return { kind: 'ok', dataUrl: data.dataUrl };
  }

  // OpenAI-Compatible Relay Mode
  const { relay } = settings;
  if (!relay.baseUrl.trim()) {
    throw new Error('请先在「API 设置」中填写第三方中转 Base URL。');
  }
  if (!relay.apiKey.trim()) {
    throw new Error('请先在「API 设置」中填写第三方中转 API Key。');
  }
  const modelId = relay.modelId.trim() || 'gemini-nano-banana-3';

  let payload: unknown;

  try {
    if (relay.endpointMode === 'images_edits') {
      const url = buildImagesEditsUrl(relay.baseUrl);
      const formData = new FormData();
      formData.append('model', modelId);
      formData.append('prompt', prompt);
      formData.append('response_format', 'b64_json');
      formData.append('size', resolutionToOpenAISize(aspectRatio, imageSize));

      for (let i = 0; i < images.length; i++) {
        const blob = await dataUrlToPngBlob(images[i]);
        formData.append('image[]', blob, `input_${i + 1}.png`);
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${relay.apiKey.trim()}`,
        },
        body: formData,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`中转 /images/edits 失败（HTTP ${res.status}）：${errText.slice(0, 220)}`);
      }
      payload = await res.json();
    } else {
      const url = buildChatCompletionsUrl(relay.baseUrl);
      const contentBlocks: Array<
        | { type: 'image_url'; image_url: { url: string } }
        | { type: 'text'; text: string }
      > = images.map((imgUrl) => ({
        type: 'image_url',
        image_url: { url: imgUrl },
      }));
      contentBlocks.push({ type: 'text', text: prompt });

      const body = {
        model: modelId,
        messages: [
          {
            role: 'user',
            content: contentBlocks,
          },
        ],
        aspect_ratio: aspectRatio,
        image_size: imageSize,
        size: resolutionToOpenAISize(aspectRatio, imageSize),
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${relay.apiKey.trim()}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(
          `中转 /chat/completions 失败（HTTP ${res.status}）：${errText.slice(0, 220)}`
        );
      }
      payload = await res.json();
    }
  } catch (err: unknown) {
    if (err instanceof TypeError || (err instanceof Error && err.message.includes('Failed to fetch'))) {
      throw new Error(
        '请求第三方中转接口时遭遇网络或浏览器 CORS 跨域限制，请确认中转站已启用 CORS 支持并检查网络连通性。'
      );
    }
    throw err;
  }

  const parsed = extractImageFromRelayResponse(payload);
  if (parsed.kind === 'data_url') {
    return { kind: 'ok', dataUrl: parsed.dataUrl };
  }

  try {
    const pngDataUrl = await convertRemoteUrlToPngDataUrl(parsed.url);
    return { kind: 'ok', dataUrl: pngDataUrl };
  } catch (err) {
    if (err instanceof CorsBlockedError) {
      return {
        kind: 'cors_blocked',
        remoteUrl: err.remoteUrl,
        message: err.message,
      };
    }
    throw err;
  }
}
