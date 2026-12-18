import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRelayBaseUrl,
  buildModelsUrl,
  buildChatCompletionsUrl,
  buildImagesEditsUrl,
} from './urlBuilder';

test('normalizeRelayBaseUrl avoids /v1/v1 duplication across common input formats', () => {
  assert.equal(normalizeRelayBaseUrl('https://api.example.com'), 'https://api.example.com/v1');
  assert.equal(normalizeRelayBaseUrl('https://api.example.com/'), 'https://api.example.com/v1');
  assert.equal(normalizeRelayBaseUrl('https://api.example.com/v1'), 'https://api.example.com/v1');
  assert.equal(normalizeRelayBaseUrl('https://api.example.com/v1/'), 'https://api.example.com/v1');
  assert.equal(
    normalizeRelayBaseUrl('https://api.example.com/v1/v1/'),
    'https://api.example.com/v1'
  );
  assert.equal(
    normalizeRelayBaseUrl('https://relay.host/proxy/v1/chat/completions'),
    'https://relay.host/proxy/v1'
  );
  assert.equal(normalizeRelayBaseUrl('  '), '');
});

test('endpoint builders produce clean URLs without duplicate /v1', () => {
  assert.equal(buildModelsUrl('https://api.example.com/v1/'), 'https://api.example.com/v1/models');
  assert.equal(
    buildChatCompletionsUrl('https://api.example.com'),
    'https://api.example.com/v1/chat/completions'
  );
  assert.equal(
    buildImagesEditsUrl('https://api.example.com/v1'),
    'https://api.example.com/v1/images/edits'
  );
});
