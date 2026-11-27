import https from 'node:https';

function cleanKey(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '');
}

function callGeminiIPv4(model, apiKey, payload) {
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
    req.on('timeout', () => req.destroy(new Error('Gemini API request timed out after 45s.')));
    req.write(json);
    req.end();
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/gemini' });
  }

  const serverKey = cleanKey(process.env.GEMINI_API_KEY || process.env.API_KEY);
  const headerKeyRaw = req.headers['x-gemini-api-key'];
  const sessionKey = cleanKey(Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw);
  const activeKey = serverKey || sessionKey;

  if (!activeKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY_NOT_CONFIGURED',
      message:
        'No Gemini API key is configured. Enter a session key below or set GEMINI_API_KEY in Vercel environment variables.',
    });
  }

  try {
    const parsed = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const model = parsed.model || cleanKey(process.env.GEMINI_MODEL) || 'gemini-3-flash-preview';
    const upstream = await callGeminiIPv4(model, activeKey, {
      contents: parsed.contents,
      tools: parsed.tools,
      systemInstruction: parsed.systemInstruction,
      generationConfig: parsed.generationConfig,
    });

    res.status(upstream.status).setHeader('Content-Type', 'application/json');
    return res.send(upstream.body);
  } catch (err) {
    return res.status(502).json({
      error: 'UPSTREAM_ERROR',
      message: err instanceof Error ? err.message : 'Failed to call Gemini API.',
    });
  }
}
