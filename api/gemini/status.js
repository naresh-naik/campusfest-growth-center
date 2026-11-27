function cleanKey(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '');
}

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Use GET /api/gemini/status' });
  }
  const geminiKey = cleanKey(process.env.GEMINI_API_KEY || process.env.API_KEY);
  const groqKey = cleanKey(process.env.GROQ_API_KEY);
  return res.status(200).json({
    serverConfigured: Boolean(geminiKey),
    geminiConfigured: Boolean(geminiKey),
    groqConfigured: Boolean(groqKey),
  });
}
