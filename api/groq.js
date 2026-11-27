import https from 'node:https';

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
    const model = parsed.model || cleanKey(process.env.GROQ_MODEL) || 'llama-3.3-70b-versatile';
    const upstream = await callGroqIPv4(activeKey, {
      model,
      messages: parsed.messages,
      tools: parsed.tools,
      tool_choice: parsed.tool_choice || 'auto',
      temperature: parsed.temperature ?? 0.2,
    });

    res.status(upstream.status).setHeader('Content-Type', 'application/json');
    return res.send(upstream.body);
  } catch (err) {
    return res.status(502).json({
      error: 'UPSTREAM_ERROR',
      message: err instanceof Error ? err.message : 'Failed to call Groq API.',
    });
  }
}
