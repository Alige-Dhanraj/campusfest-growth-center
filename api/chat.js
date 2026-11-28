// Vercel serverless proxy: keeps OPENAI_API_KEY on the server. Tools are executed in the browser
// against the live app data; this function only forwards messages + tool schemas to OpenAI.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(500).json({ error: 'OPENAI_API_KEY is not set on the server.' });
  try {
    const { messages, tools } = req.body || {};
    if (!Array.isArray(messages) || messages.length > 80) return res.status(400).json({ error: 'bad messages' });
    const call = model => fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, temperature: 0.1, messages, tools, tool_choice: 'auto' }),
    });
    let r = await call(process.env.OPENAI_MODEL || 'gpt-4.1-mini');
    if (!r.ok && (r.status === 404 || r.status === 400)) r = await call('gpt-4o-mini'); // fallback if model not available on this key
    const j = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: j.error?.message || 'OpenAI error' });
    return res.status(200).json({ message: j.choices[0].message, usage: j.usage });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
