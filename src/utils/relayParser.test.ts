import test from 'node:test';
import assert from 'node:assert/strict';
import { extractImageFromRelayResponse } from './relayParser';

test('extractImageFromRelayResponse parses markdown base64, markdown https, raw url, b64_json, and array blocks', () => {
  const mdB64 = extractImageFromRelayResponse({
    choices: [
      {
        message: {
          content: '生成完成：\n![result](data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==)',
        },
      },
    ],
  });
  assert.deepEqual(mdB64, {
    kind: 'data_url',
    dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
  });

  const mdHttps = extractImageFromRelayResponse({
    choices: [{ message: { content: '![out](https://cdn.example.com/out/123.png)' } }],
  });
  assert.deepEqual(mdHttps, {
    kind: 'remote_url',
    url: 'https://cdn.example.com/out/123.png',
  });

  const rawHttps = extractImageFromRelayResponse({
    choices: [{ message: { content: 'https://cdn.example.com/raw/img.webp' } }],
  });
  assert.deepEqual(rawHttps, {
    kind: 'remote_url',
    url: 'https://cdn.example.com/raw/img.webp',
  });

  const arrayBlocks = extractImageFromRelayResponse({
    choices: [
      {
        message: {
          content: [
            { type: 'text', text: 'Here is the image' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
          ],
        },
      },
    ],
  });
  assert.deepEqual(arrayBlocks, {
    kind: 'data_url',
    dataUrl: 'data:image/png;base64,AAAA',
  });

  const b64Json = extractImageFromRelayResponse({
    data: [{ b64_json: 'BBBB' }],
  });
  assert.deepEqual(b64Json, {
    kind: 'data_url',
    dataUrl: 'data:image/png;base64,BBBB',
  });
});

test('extractImageFromRelayResponse throws a clear error when no image is present', () => {
  assert.throws(() =>
    extractImageFromRelayResponse({ choices: [{ message: { content: 'No image generated' } }] })
  );
});
