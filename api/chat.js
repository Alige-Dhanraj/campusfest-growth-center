// Vercel serverless proxy: keeps OPENAI_API_KEY on the server and streams the reply (SSE) so text appears as it is generated.
// Tools are executed in the browser against live app data; this function only forwards messages + tool schemas.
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
      body: JSON.stringify({ model, temperature: 0.1, max_tokens: 600, stream: true, messages, tools, tool_choice: 'auto', parallel_tool_calls: true }),
    });
    let r = await call(process.env.OPENAI_MODEL || 'gpt-4.1-mini');
    if (!r.ok && (r.status === 404 || r.status === 400)) r = await call('gpt-4o-mini');
    if (!r.ok) { const j = await r.json().catch(() => ({})); return res.status(r.status).json({ error: j.error?.message || 'OpenAI error' }); }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
    const rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; res.write(value); }
    res.end();
  } catch (e) {
    if (!res.headersSent) return res.status(500).json({ error: String(e.message || e) });
    res.end();
  }
}
