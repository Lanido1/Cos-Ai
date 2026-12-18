export type ParsedRelayImage =
  | { kind: 'data_url'; dataUrl: string }
  | { kind: 'remote_url'; url: string };

const DATA_URI_REGEX = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/;
const MD_HTTPS_IMAGE_REGEX = /!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i;
const RAW_HTTPS_URL_REGEX = /(https?:\/\/[^\s"'<>)\]]+)/i;

function parseTextStringForImage(text: string): ParsedRelayImage | null {
  const dataMatch = text.match(DATA_URI_REGEX);
  if (dataMatch) {
    return { kind: 'data_url', dataUrl: dataMatch[0] };
  }

  const mdUrlMatch = text.match(MD_HTTPS_IMAGE_REGEX);
  if (mdUrlMatch?.[1]) {
    return { kind: 'remote_url', url: mdUrlMatch[1] };
  }

  const rawUrlMatch = text.match(RAW_HTTPS_URL_REGEX);
  if (rawUrlMatch?.[1]) {
    return { kind: 'remote_url', url: rawUrlMatch[1] };
  }

  return null;
}

/**
 * Extracts an image (base64 data URI or remote HTTPS URL) from all common
 * OpenAI-compatible `/chat/completions` and `/images/edits` response formats.
 */
export function extractImageFromRelayResponse(payload: unknown): ParsedRelayImage {
  if (!payload || typeof payload !== 'object') {
    throw new Error('中转接口返回了空响应或非 JSON 格式数据。');
  }

  const obj = payload as Record<string, unknown>;

  // 1. Standard /images/edits or OpenAI Images format: data[0].b64_json / data[0].url
  if (Array.isArray(obj.data) && obj.data.length > 0) {
    const first = obj.data[0] as Record<string, unknown>;
    if (typeof first?.b64_json === 'string' && first.b64_json.length > 0) {
      const dataUrl = first.b64_json.startsWith('data:')
        ? first.b64_json
        : `data:image/png;base64,${first.b64_json}`;
      return { kind: 'data_url', dataUrl };
    }
    if (typeof first?.url === 'string' && first.url.startsWith('http')) {
      return { kind: 'remote_url', url: first.url };
    }
  }

  // 2. Chat Completions format: choices[0].message.content
  if (Array.isArray(obj.choices) && obj.choices.length > 0) {
    const choice = obj.choices[0] as Record<string, unknown>;
    const message = (choice?.message ?? {}) as Record<string, unknown>;
    const content = message.content;

    if (typeof content === 'string') {
      const parsed = parseTextStringForImage(content);
      if (parsed) {
        return parsed;
      }
    }

    if (Array.isArray(content)) {
      for (const block of content) {
        if (!block || typeof block !== 'object') continue;
        const item = block as Record<string, unknown>;

        if (typeof item.b64_json === 'string' && item.b64_json.length > 0) {
          const dataUrl = item.b64_json.startsWith('data:')
            ? item.b64_json
            : `data:image/png;base64,${item.b64_json}`;
          return { kind: 'data_url', dataUrl };
        }

        if (typeof item.data === 'string' && item.data.length > 0 && item.type === 'image') {
          const mime = typeof item.mime_type === 'string' ? item.mime_type : 'image/png';
          return { kind: 'data_url', dataUrl: `data:${mime};base64,${item.data}` };
        }

        if (item.image_url && typeof item.image_url === 'object') {
          const url = (item.image_url as Record<string, unknown>).url;
          if (typeof url === 'string') {
            if (url.startsWith('data:image/')) {
              return { kind: 'data_url', dataUrl: url };
            }
            if (url.startsWith('http')) {
              return { kind: 'remote_url', url };
            }
          }
        }

        if (typeof item.url === 'string' && item.url.startsWith('http')) {
          return { kind: 'remote_url', url: item.url };
        }

        if (typeof item.text === 'string') {
          const parsed = parseTextStringForImage(item.text);
          if (parsed) {
            return parsed;
          }
        }
      }
    }

    // Some relays put image URLs or b64 in message.images or choice.images
    const imagesList = (message.images ?? choice.images) as unknown;
    if (Array.isArray(imagesList) && imagesList.length > 0) {
      const firstImg = imagesList[0] as Record<string, unknown> | string;
      if (typeof firstImg === 'string') {
        const parsed = parseTextStringForImage(firstImg);
        if (parsed) return parsed;
      } else if (firstImg && typeof firstImg === 'object') {
        if (typeof firstImg.b64_json === 'string') {
          return { kind: 'data_url', dataUrl: `data:image/png;base64,${firstImg.b64_json}` };
        }
        const nestedUrl =
          typeof firstImg.url === 'string'
            ? firstImg.url
            : (firstImg.image_url as Record<string, unknown> | undefined)?.url;
        if (typeof nestedUrl === 'string') {
          if (nestedUrl.startsWith('data:image/')) {
            return { kind: 'data_url', dataUrl: nestedUrl };
          }
          if (nestedUrl.startsWith('http')) {
            return { kind: 'remote_url', url: nestedUrl };
          }
        }
      }
    }
  }

  throw new Error('未能从第三方接口响应中解析出有效图片（未找到 base64 或图片 URL）。');
}
