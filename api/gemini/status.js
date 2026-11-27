function cleanKey(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '');
}

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Use GET /api/gemini/status' });
  }
  const serverKey = cleanKey(process.env.GEMINI_API_KEY || process.env.API_KEY);
  return res.status(200).json({ serverConfigured: Boolean(serverKey) });
}
