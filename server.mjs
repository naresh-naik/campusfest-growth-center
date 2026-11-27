import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function cleanKey(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function postJsonIPv4(hostname, reqPath, headers, payload) {
  return new Promise((resolve, reject) => {
    const json = JSON.stringify(payload);
    const req = https.request(
      {
        hostname,
        path: reqPath,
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
        const chunks = [];
        upstreamRes.on('data', (c) => chunks.push(c));
        upstreamRes.on('end', () => {
          resolve({
            status: upstreamRes.statusCode || 502,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error(`API (${hostname}) timed out after 45s.`)));
    req.write(json);
    req.end();
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const geminiServerKey = cleanKey(process.env.GEMINI_API_KEY || process.env.API_KEY);
  const groqServerKey = cleanKey(process.env.GROQ_API_KEY);

  if (urlPath === '/api/gemini/status' && req.method === 'GET') {
    return sendJson(res, 200, {
      serverConfigured: Boolean(geminiServerKey),
      geminiConfigured: Boolean(geminiServerKey),
      groqConfigured: Boolean(groqServerKey),
    });
  }

  if (urlPath === '/api/groq') {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/groq' });
    }
    const headerKeyRaw = req.headers['x-groq-api-key'];
    const sessionKey = cleanKey(Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw);
    const apiKey = groqServerKey || sessionKey;
    if (!apiKey) {
      return sendJson(res, 503, {
        error: 'GROQ_API_KEY_NOT_CONFIGURED',
        message: 'No Groq API key is configured. Enter a session key or set GROQ_API_KEY on the server.',
      });
    }
    try {
      const parsed = JSON.parse((await readBody(req)) || '{}');
      const primary = parsed.model || cleanKey(process.env.GROQ_MODEL) || 'openai/gpt-oss-120b';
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
          { Authorization: `Bearer ${apiKey}` },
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
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
      res.end(upstream.body);
    } catch (err) {
      return sendJson(res, 502, {
        error: 'UPSTREAM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to call Groq API.',
      });
    }
    return;
  }

  if (urlPath === '/api/gemini') {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/gemini' });
    }
    const headerKeyRaw = req.headers['x-gemini-api-key'];
    const sessionKey = cleanKey(Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw);
    const apiKey = geminiServerKey || sessionKey;
    if (!apiKey) {
      return sendJson(res, 503, {
        error: 'GEMINI_API_KEY_NOT_CONFIGURED',
        message: 'No Gemini API key is configured. Enter a session key or set GEMINI_API_KEY on the server.',
      });
    }
    try {
      const parsed = JSON.parse((await readBody(req)) || '{}');
      const model = parsed.model || cleanKey(process.env.GEMINI_MODEL) || 'gemini-3-flash-preview';
      const upstream = await postJsonIPv4(
        'generativelanguage.googleapis.com',
        `/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {},
        {
          contents: parsed.contents,
          tools: parsed.tools,
          systemInstruction: parsed.systemInstruction,
          generationConfig: parsed.generationConfig,
        }
      );
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
      res.end(upstream.body);
    } catch (err) {
      return sendJson(res, 502, {
        error: 'UPSTREAM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to call Gemini API.',
      });
    }
    return;
  }

  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`CampusFest Growth Center listening on http://0.0.0.0:${PORT}`);
});
