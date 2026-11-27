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

function postJsonIPv4(
  hostname: string,
  path: string,
  headers: Record<string, string>,
  payload: Record<string, unknown>
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const json = JSON.stringify(payload);
    const req = https.request(
      {
        hostname,
        path,
        method: 'POST',
        family: 4,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(Buffer.byteLength(json)),
          ...headers,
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
      req.destroy(new Error(`Upstream API (${hostname}) timed out after 45s.`));
    });
    req.write(json);
    req.end();
  });
}

function aiProxyPlugin(cfg: {
  geminiKey: string;
  geminiModel: string;
  groqKey: string;
  groqModel: string;
}): Plugin {
  const handler = async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ) => {
    const urlPath = (req.url || '').split('?')[0];
    if (!urlPath.startsWith('/api/gemini') && !urlPath.startsWith('/api/groq')) {
      next();
      return;
    }

    const geminiServerKey = cleanKey(cfg.geminiKey || process.env.GEMINI_API_KEY || process.env.API_KEY);
    const groqServerKey = cleanKey(cfg.groqKey || process.env.GROQ_API_KEY);

    if (urlPath === '/api/gemini/status' && req.method === 'GET') {
      sendJson(res, 200, {
        serverConfigured: Boolean(geminiServerKey),
        geminiConfigured: Boolean(geminiServerKey),
        groqConfigured: Boolean(groqServerKey),
      });
      return;
    }

    if (urlPath === '/api/groq') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/groq' });
        return;
      }
      const headerKeyRaw = req.headers['x-groq-api-key'];
      const sessionKey = cleanKey(Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw);
      const activeKey = groqServerKey || sessionKey;
      if (!activeKey) {
        sendJson(res, 503, {
          error: 'GROQ_API_KEY_NOT_CONFIGURED',
          message:
            'No Groq API key is configured. Enter a session key below or set GROQ_API_KEY in .env.local on the server.',
        });
        return;
      }
      try {
        const parsed = JSON.parse((await readBody(req)) || '{}') as {
          model?: string;
          messages?: unknown;
          tools?: unknown;
          tool_choice?: unknown;
          temperature?: number;
        };
        const primary = parsed.model || cfg.groqModel || 'openai/gpt-oss-120b';
        const candidates = [
          primary,
          ...[
            'openai/gpt-oss-120b',
            'qwen/qwen3.8-27b',
            'qwen/qwen3-32b',
            'openai/gpt-oss-20b',
            'llama-3.3-70b-versatile',
            'meta-llama/llama-4-scout-17b-16e-instruct',
            'meta-llama/llama-4-maverick-17b-128e-instruct',
            'llama-3.1-8b-instant',
          ].filter((m) => m !== primary),
        ];
        let upstream = { status: 502, body: '{}' };
        for (const candidate of candidates) {
          upstream = await postJsonIPv4(
            'api.groq.com',
            '/openai/v1/chat/completions',
            { Authorization: `Bearer ${activeKey}` },
            {
              model: candidate,
              messages: parsed.messages,
              tools: parsed.tools,
              tool_choice: parsed.tool_choice || 'auto',
              temperature: parsed.temperature ?? 0.2,
            }
          );
          if (
            upstream.status !== 429 &&
            ((upstream.status !== 400 && upstream.status !== 404) ||
              !/does not exist|do not have access|model_not_found|rate_limit_exceeded/i.test(upstream.body))
          ) {
            break;
          }
        }
        res.statusCode = upstream.status;
        res.setHeader('Content-Type', 'application/json');
        res.end(upstream.body);
      } catch (err) {
        sendJson(res, 502, {
          error: 'UPSTREAM_ERROR',
          message: err instanceof Error ? err.message : 'Failed to reach Groq API.',
        });
      }
      return;
    }

    if (urlPath !== '/api/gemini' || req.method !== 'POST') {
      sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/gemini' });
      return;
    }

    const headerKeyRaw = req.headers['x-gemini-api-key'];
    const sessionKey = cleanKey(Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw);
    const activeKey = geminiServerKey || sessionKey;

    if (!activeKey) {
      sendJson(res, 503, {
        error: 'GEMINI_API_KEY_NOT_CONFIGURED',
        message:
          'No Gemini API key is configured. Enter a session key below or set GEMINI_API_KEY in .env.local on the server.',
      });
      return;
    }

    try {
      const parsed = JSON.parse((await readBody(req)) || '{}') as {
        model?: string;
        contents?: unknown;
        tools?: unknown;
        systemInstruction?: unknown;
        generationConfig?: unknown;
      };

      const targetModel = parsed.model || cfg.geminiModel || 'gemini-3-flash-preview';
      const upstream = await postJsonIPv4(
        'generativelanguage.googleapis.com',
        `/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(activeKey)}`,
        {},
        {
          contents: parsed.contents,
          tools: parsed.tools,
          systemInstruction: parsed.systemInstruction,
          generationConfig: parsed.generationConfig,
        }
      );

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
    name: 'ai-server-proxy',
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
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      aiProxyPlugin({
        geminiKey: cleanKey(env.GEMINI_API_KEY || env.API_KEY),
        geminiModel: cleanKey(env.GEMINI_MODEL) || 'gemini-3-flash-preview',
        groqKey: cleanKey(env.GROQ_API_KEY),
        groqModel: cleanKey(env.GROQ_MODEL) || 'openai/gpt-oss-120b',
      }),
    ],
  };
});
