import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import https from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function cleanKey(val: string | undefined): string {
  return (val || '').trim().replace(/^["']|["']$/g, '');
}

function callGeminiIPv4(
  model: string,
  apiKey: string,
  payload: Record<string, unknown>
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const json = JSON.stringify(payload);
    const req = https.request(
      {
        hostname: 'generativelanguage.googleapis.com',
        path: `/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        method: 'POST',
        family: 4,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(json),
        },
        timeout: 45000,
      },
      (upstreamRes) => {
        const chunks: Buffer[] = [];
        upstreamRes.on('data', (c: Buffer) => chunks.push(c));
        upstreamRes.on('end', () => {
          resolve({
            status: upstreamRes.statusCode || 502,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Gemini API request timed out after 45s.'));
    });
    req.write(json);
    req.end();
  });
}

function geminiProxyPlugin(apiKey: string, defaultModel: string): Plugin {
  const handler = async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ) => {
    const urlPath = (req.url || '').split('?')[0];
    if (!urlPath.startsWith('/api/gemini')) {
      next();
      return;
    }

    const serverKey = cleanKey(apiKey || process.env.GEMINI_API_KEY || process.env.API_KEY);

    if (urlPath === '/api/gemini/status' && req.method === 'GET') {
      sendJson(res, 200, { serverConfigured: Boolean(serverKey) });
      return;
    }

    if (urlPath !== '/api/gemini' || req.method !== 'POST') {
      sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/gemini' });
      return;
    }

    const headerKeyRaw = req.headers['x-gemini-api-key'];
    const sessionKey = cleanKey(Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw);
    const activeKey = serverKey || sessionKey;

    if (!activeKey) {
      sendJson(res, 503, {
        error: 'GEMINI_API_KEY_NOT_CONFIGURED',
        message:
          'No Gemini API key is configured. Enter a session key below or set GEMINI_API_KEY in .env.local on the server.',
      });
      return;
    }

    try {
      const rawBody = await readBody(req);
      const parsed = JSON.parse(rawBody || '{}') as {
        model?: string;
        contents?: unknown;
        tools?: unknown;
        systemInstruction?: unknown;
        generationConfig?: unknown;
      };

      const targetModel = parsed.model || defaultModel || 'gemini-3-flash-preview';
      const upstream = await callGeminiIPv4(targetModel, activeKey, {
        contents: parsed.contents,
        tools: parsed.tools,
        systemInstruction: parsed.systemInstruction,
        generationConfig: parsed.generationConfig,
      });

      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(upstream.body);
    } catch (err) {
      sendJson(res, 502, {
        error: 'UPSTREAM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to reach Gemini API.',
      });
    }
  };

  return {
    name: 'gemini-server-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handler(req, res, next);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handler(req, res, next);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Server-only env lookup (never exposed to browser client bundle)
  const env = loadEnv(mode, process.cwd(), '');
  const apiKey = cleanKey(env.GEMINI_API_KEY || env.API_KEY);
  const defaultModel = cleanKey(env.GEMINI_MODEL) || 'gemini-3-flash-preview';

  return {
    plugins: [react(), tailwindcss(), geminiProxyPlugin(apiKey, defaultModel)],
  };
});
