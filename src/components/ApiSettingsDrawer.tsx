import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { ApiProvider, ApiSettings, RelayEndpointMode } from '../types/studio';
import {
  buildChatCompletionsUrl,
  buildImagesEditsUrl,
  buildModelsUrl,
  normalizeRelayBaseUrl,
} from '../utils/urlBuilder';
import { fetchRelayModels } from '../services/apiClient';

interface ApiSettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ApiSettings;
  onChange: (next: ApiSettings) => void;
  geminiServerConfigured: boolean;
}

export function ApiSettingsDrawer({
  isOpen,
  onClose,
  settings,
  onChange,
  geminiServerConfigured,
}: ApiSettingsDrawerProps) {
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const setProvider = (provider: ApiProvider) => {
    setStatusMessage(null);
    onChange({ ...settings, provider });
  };

  const updateRelay = (patch: Partial<ApiSettings['relay']>) => {
    onChange({
      ...settings,
      relay: { ...settings.relay, ...patch },
    });
  };

  const normalizedBase = normalizeRelayBaseUrl(settings.relay.baseUrl);
  const resolvedEndpointPreview =
    settings.relay.endpointMode === 'images_edits'
      ? buildImagesEditsUrl(settings.relay.baseUrl)
      : buildChatCompletionsUrl(settings.relay.baseUrl);
  const resolvedModelsPreview = buildModelsUrl(settings.relay.baseUrl);

  const handleFetchModels = async () => {
    setIsFetchingModels(true);
    setStatusMessage(null);
    const res = await fetchRelayModels(settings.relay);
    setIsFetchingModels(false);
    if (res.ok) {
      updateRelay({
        availableModels: res.models,
        modelId:
          res.models.length > 0 && !res.models.includes(settings.relay.modelId)
            ? res.models[0]
            : settings.relay.modelId,
      });
      setStatusMessage({
        type: res.error ? 'info' : 'success',
        text: res.error ?? `成功拉取 ${res.models.length} 个可用模型。`,
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: res.error ?? '拉取模型失败。',
      });
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setStatusMessage(null);
    const res = await fetchRelayModels(settings.relay);
    setIsTesting(false);
    if (res.ok) {
      if (res.models.length > 0) {
        updateRelay({ availableModels: res.models });
      }
      setStatusMessage({
        type: 'success',
        text: `连接测试通过！中转站接口可达，检测到 ${res.models.length} 个模型。`,
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: res.error ?? '连接测试失败。',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-title"
    >
      <div
        className="fixed inset-0"
        aria-hidden="true"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-white/10 bg-[#13151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 id="api-settings-title" className="text-base font-semibold text-zinc-100">
              API 设置与协议切换
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              所有中转配置仅保存在本地浏览器 localStorage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 API 设置"
            className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Provider Toggle */}
          <div>
            <label className="mb-2 block text-xs font-medium text-zinc-300">
              选择图像生成服务引擎
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#0B0C10] p-1">
              <button
                type="button"
                onClick={() => setProvider('gemini')}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  settings.provider === 'gemini'
                    ? 'bg-[#E2B75B] text-[#0B0C10] shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Google 官方 Gemini API
              </button>
              <button
                type="button"
                onClick={() => setProvider('openai_relay')}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  settings.provider === 'openai_relay'
                    ? 'bg-[#E2B75B] text-[#0B0C10] shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                第三方 OpenAI 兼容协议
              </button>
            </div>
          </div>

          {settings.provider === 'gemini' ? (
            <div className="space-y-4 rounded-xl border border-white/10 bg-[#0B0C10] p-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#E2B75B]" />
                <div className="space-y-1.5">
                  <h3 className="text-sm font-medium text-zinc-100">
                    Google 官方 Gemini Nano Banana 3（默认）
                  </h3>
                  <p className="text-xs leading-relaxed text-zinc-400">
                    通过服务端代理调用 <code className="text-zinc-200">gemini-nano-banana-3</code>（
                    <code className="text-zinc-200">v1beta</code>），自动过滤中间思考帧并仅提取最终非思考图像。
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#13151B] px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">服务端密钥状态</span>
                  <span
                    className={`font-medium ${
                      geminiServerConfigured ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {geminiServerConfigured
                      ? '已关联 AI Studio 环境变量密钥'
                      : '未检测到 GEMINI_API_KEY'}
                  </span>
                </div>
                {!geminiServerConfigured && (
                  <p className="mt-2 text-[11px] leading-relaxed text-amber-300/90">
                    请在 AI Studio 的 Secrets 面板中配置已启用计费的 GEMINI_API_KEY，或直接切换至右侧「第三方 OpenAI 兼容协议」。
                  </p>
                )}
              </div>

              <div className="space-y-1.5 border-t border-white/10 pt-3 text-xs text-zinc-400">
                <div className="font-medium text-zinc-300">透明通道与输出安全策略</div>
                <p>
                  • 全节点强制请求 <code className="text-zinc-200">image/png</code>，规避 JPEG+透明通道冲突。
                </p>
                <p>
                  • 仅在 <code className="text-zinc-200">Node 1B / 2 / 3A / 5-FX</code> 启用{' '}
                  <code className="text-zinc-200">TRANSPARENT</code>，其余节点锁定{' '}
                  <code className="text-zinc-200">AUTO</code>。
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="relay-base-url"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Base URL（支持填写根域名或带 /v1 后缀）
                </label>
                <input
                  id="relay-base-url"
                  type="url"
                  placeholder="https://api.example.com/v1"
                  value={settings.relay.baseUrl}
                  onChange={(e) => updateRelay({ baseUrl: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-[#0B0C10] px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#E2B75B] focus:outline-none"
                />
                <div className="mt-1.5 space-y-0.5 rounded-md bg-[#0B0C10]/80 px-2.5 py-1.5 font-mono text-[11px] text-zinc-400">
                  <div className="truncate">
                    模型检测：<span className="text-zinc-300">{resolvedModelsPreview || '等待填写 Base URL'}</span>
                  </div>
                  <div className="truncate">
                    出图地址：<span className="text-[#E2B75B]">{resolvedEndpointPreview || '等待填写 Base URL'}</span>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="relay-api-key"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  API Key
                </label>
                <div className="relative">
                  <input
                    id="relay-api-key"
                    type={showKey ? 'text' : 'password'}
                    placeholder="sk-..."
                    value={settings.relay.apiKey}
                    onChange={(e) => updateRelay({ apiKey: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0C10] py-2 pr-10 pl-3 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#E2B75B] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-200"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="relay-model-id"
                    className="text-xs font-medium text-zinc-300"
                  >
                    Model ID
                  </label>
                  <button
                    type="button"
                    onClick={handleFetchModels}
                    disabled={isFetchingModels || !normalizedBase}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-40"
                  >
                    {isFetchingModels ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    拉取模型
                  </button>
                </div>
                <input
                  id="relay-model-id"
                  type="text"
                  placeholder="gemini-nano-banana-3"
                  value={settings.relay.modelId}
                  onChange={(e) => updateRelay({ modelId: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-[#0B0C10] px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#E2B75B] focus:outline-none"
                />
                {settings.relay.availableModels.length > 0 && (
                  <div className="mt-2">
                    <label htmlFor="relay-model-select" className="sr-only">
                      选择已拉取的模型
                    </label>
                    <select
                      id="relay-model-select"
                      value={
                        settings.relay.availableModels.includes(settings.relay.modelId)
                          ? settings.relay.modelId
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) updateRelay({ modelId: e.target.value });
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0C10] px-3 py-1.5 font-mono text-xs text-zinc-200 focus:border-[#E2B75B] focus:outline-none"
                    >
                      <option value="">-- 从已拉取列表中选择模型 ({settings.relay.availableModels.length}) --</option>
                      {settings.relay.availableModels.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="relay-endpoint-mode"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  接口模式
                </label>
                <select
                  id="relay-endpoint-mode"
                  value={settings.relay.endpointMode}
                  onChange={(e) =>
                    updateRelay({ endpointMode: e.target.value as RelayEndpointMode })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0B0C10] px-3 py-2 text-xs text-zinc-100 focus:border-[#E2B75B] focus:outline-none"
                >
                  <option value="chat_completions">
                    Chat Completions (/chat/completions) — 默认多模态推荐
                  </option>
                  <option value="images_edits">
                    Images Edits (/images/edits) — Multipart 图像编辑
                  </option>
                </select>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={isTesting || !normalizedBase}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E2B75B]/40 bg-[#E2B75B]/15 px-4 py-2 text-xs font-medium text-[#FDE68A] transition-colors hover:bg-[#E2B75B]/25 disabled:opacity-40"
                >
                  {isTesting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Server className="h-3.5 w-3.5" />
                  )}
                  测试连接
                </button>
                <span className="text-[11px] text-zinc-400">
                  支持中转去底兜底与跨域 URL 引导
                </span>
              </div>

              {statusMessage && (
                <div
                  className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs leading-relaxed ${
                    statusMessage.type === 'success'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : statusMessage.type === 'error'
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-white/10 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#E2B75B] px-5 py-2 text-xs font-semibold text-[#0B0C10] transition-colors hover:bg-[#ecc776]"
          >
            保存并返回工作台
          </button>
        </div>
      </aside>
    </div>
  );
}
