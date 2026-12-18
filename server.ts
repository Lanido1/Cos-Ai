import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: 300_000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('输入图像格式无效，必须为 base64 Data URL。');
  }
  return { mimeType: match[1], base64: match[2] };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '60mb' }));

  app.get('/api/gemini/status', (_req, res) => {
    const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({ configured, model: 'gemini-nano-banana-3', apiVersion: 'v1beta' });
  });

  app.post('/api/gemini/generate', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            '未检测到服务端 GEMINI_API_KEY。请在 AI Studio 的 Secrets 面板配置付费版 Gemini API Key，或切换至「第三方 OpenAI 兼容协议」。',
        });
        return;
      }

      const {
        nodeId,
        prompt,
        images,
        aspectRatio,
        imageSize,
        background,
      } = req.body as {
        nodeId?: string;
        prompt?: string;
        images?: string[];
        aspectRatio?: string;
        imageSize?: string;
        background?: 'TRANSPARENT' | 'AUTO';
      };

      if (!prompt || !Array.isArray(images) || images.length === 0) {
        res.status(400).json({ error: '请求缺少提示词或输入图像。' });
        return;
      }

      // Enforce strict per-node background safety server-side as well
      const transparentNodes = new Set(['1B', '2', '3A', '5-FX']);
      const resolvedBackground =
        nodeId && transparentNodes.has(nodeId) ? 'TRANSPARENT' : 'AUTO';
      if (background && background !== resolvedBackground) {
        res.status(400).json({
          error: `节点 ${nodeId} 的背景模式配置不匹配（预期 ${resolvedBackground}）。`,
        });
        return;
      }

      const parts: Array<
        | { inlineData: { mimeType: string; data: string } }
        | { text: string }
      > = [];

      for (const dataUrl of images) {
        const parsed = parseDataUrl(dataUrl);
        parts.push({
          inlineData: {
            mimeType: parsed.mimeType,
            data: parsed.base64,
          },
        });
      }

      parts.push({ text: prompt });

      const imageConfig: Record<string, unknown> = {
        aspectRatio: aspectRatio || '3:4',
        imageSize: imageSize || '2K',
        mimeType: 'image/png',
        background: resolvedBackground,
      };

      const response = await ai.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: imageConfig as never,
        },
      });

      const candidateParts = response.candidates?.[0]?.content?.parts ?? [];
      let finalImageData: { mimeType: string; data: string } | null = null;

      // Filter out intermediate `part.thought === true` frames and retain only final non-thought image
      for (const part of candidateParts) {
        const typedPart = part as {
          thought?: boolean;
          inlineData?: { mimeType?: string; data?: string };
        };
        if (typedPart.thought === true) {
          continue;
        }
        if (typedPart.inlineData?.data) {
          finalImageData = {
            mimeType: typedPart.inlineData.mimeType || 'image/png',
            data: typedPart.inlineData.data,
          };
        }
      }

      if (!finalImageData) {
        res.status(502).json({
          error:
            'Gemini 模型未返回最终非思考帧图像，请检查提示词或稍后重试。',
        });
        return;
      }

      res.json({
        dataUrl: `data:${finalImageData.mimeType};base64,${finalImageData.data}`,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : '调用 Google Gemini API 时发生未知错误';
      const statusCode =
        message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : message.includes('403') || message.includes('PERMISSION_DENIED')
            ? 403
            : 500;
      res.status(statusCode).json({ error: message });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CosPro Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
