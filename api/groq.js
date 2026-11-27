import https from 'node:https';

const GROQ_FALLBACK_MODELS = [
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'qwen/qwen3-32b',
  'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
  'llama-3.1-8b-instant',
];

function cleanKey(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '');
}

function callGroqIPv4(apiKey, payload) {
  return new Promise((resolve, reject) => {
    const json = JSON.stringify(payload);
    const req = https.request(
      {
        hostname: 'api.groq.com',
        path: '/openai/v1/chat/completions',
        method: 'POST',
        family: 4,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(json),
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
    req.on('timeout', () => req.destroy(new Error('Groq API request timed out after 45s.')));
    req.write(json);
    req.end();
  });
}

function shouldTryNextModel(status, body) {
  if (status === 429) return true;
  if (status !== 400 && status !== 404) return false;
  return /does not exist|do not have access|model_not_found|rate_limit_exceeded/i.test(body);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/groq' });
  }

  const serverKey = cleanKey(process.env.GROQ_API_KEY);
  const headerKeyRaw = req.headers['x-groq-api-key'];
  const sessionKey = cleanKey(Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw);
  const activeKey = serverKey || sessionKey;

  if (!activeKey) {
    return res.status(503).json({
      error: 'GROQ_API_KEY_NOT_CONFIGURED',
      message:
        'No Groq API key is configured. Enter a session key below or set GROQ_API_KEY on the server.',
    });
  }

  try {
    const parsed = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const primary = parsed.model || cleanKey(process.env.GROQ_MODEL) || 'openai/gpt-oss-120b';
    const candidates = [primary, ...GROQ_FALLBACK_MODELS.filter((m) => m !== primary)];

    let upstream = { status: 502, body: '{}' };
    for (const candidate of candidates) {
      upstream = await callGroqIPv4(activeKey, {
        model: candidate,
        messages: parsed.messages,
        tools: parsed.tools,
        tool_choice: parsed.tool_choice || 'auto',
        temperature: parsed.temperature ?? 0.2,
      });
      if (!shouldTryNextModel(upstream.status, upstream.body)) {
        break;
      }
    }

    res.status(upstream.status).setHeader('Content-Type', 'application/json');
    return res.send(upstream.body);
  } catch (err) {
    return res.status(502).json({
      error: 'UPSTREAM_ERROR',
      message: err instanceof Error ? err.message : 'Failed to call Groq API.',
    });
  }
}
