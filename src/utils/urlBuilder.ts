/**
 * Safely normalizes an OpenAI-compatible base URL so entering either
 * `https://api.example.com` or `https://api.example.com/v1/` never
 * produces duplicated `/v1/v1/...` paths.
 */
export function normalizeRelayBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }

  // Strip accidentally pasted full endpoint suffixes first
  let cleaned = trimmed.replace(/\/(chat\/completions|images\/edits|models)$/i, '');
  cleaned = cleaned.replace(/\/+$/, '');

  // Collapse any accidental repeated /v1 segments at the tail
  cleaned = cleaned.replace(/(\/v1)+$/i, '/v1');

  // Append /v1 if the URL doesn't already end with /v1 or /v1beta
  if (/\/v1(beta)?$/i.test(cleaned)) {
    return cleaned;
  }

  return `${cleaned}/v1`;
}

export function buildModelsUrl(baseUrl: string): string {
  const normalized = normalizeRelayBaseUrl(baseUrl);
  return normalized ? `${normalized}/models` : '';
}

export function buildChatCompletionsUrl(baseUrl: string): string {
  const normalized = normalizeRelayBaseUrl(baseUrl);
  return normalized ? `${normalized}/chat/completions` : '';
}

export function buildImagesEditsUrl(baseUrl: string): string {
  const normalized = normalizeRelayBaseUrl(baseUrl);
  return normalized ? `${normalized}/images/edits` : '';
}
