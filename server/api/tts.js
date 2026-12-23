// TEMPORARY: makes the camera coach's recorded lines with Gemini TTS, using the server's key (never sent anywhere else).
// Locked by a one-off token; removed once the clips are made.
import { createHash } from 'node:crypto';
// a separate, prepaid key just for the recordings (TTS_GEMINI_KEY) keeps the app's own key on the free tier
const KEY = () => process.env.TTS_GEMINI_KEY || process.env.GEMINI_API_KEY || process.env.GEMINI_API_KE;
const LOCK = 'e1ccdf12ad3f6538b8f1c79bb80a18987f29e546af6404a843c416de08300a96'; // sha256 of the one-off token (the token itself is never in the code)
const ok = (t) => typeof t === 'string' && createHash('sha256').update(t).digest('hex') === LOCK;
export default async function handler(req, res) {
  if (!ok(req.headers['x-tts-token'])) return res.status(404).end();
  if (req.method === 'GET') {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${KEY()}`);
    const j = await r.json();
    if (req.query?.which === '1') return res.status(200).json({ separateKey: !!process.env.TTS_GEMINI_KEY });
    return res.status(200).json((j.models || []).filter((m) => /tts|audio|speech/i.test(m.name)).map((m) => ({ name: m.name, methods: m.supportedGenerationMethods })));
  }
  const { text, voice, model, system } = req.body || {};
  if (!text || !voice || !model) return res.status(400).json({ error: 'args' });
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY() },
    body: JSON.stringify({ ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return res.status(r.status).json({ error: j?.error?.message?.slice(0, 1500) || 'fail', status: j?.error?.status });
  const part = j?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!part) return res.status(502).json({ error: 'no audio' });
  return res.status(200).json({ mime: part.inlineData.mimeType, data: part.inlineData.data });
}
