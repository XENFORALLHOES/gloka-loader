import express from 'express';
import OpenAI from 'openai';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const port = Number(process.env.PORT) || 3000;
const root = path.dirname(fileURLToPath(import.meta.url));
const apiKey = process.env.OPENAI_API_KEY;
const openai = apiKey ? new OpenAI({ apiKey }) : null;
const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map(value => value.trim()).filter(Boolean);
let modelsCache = { expires: 0, ids: new Set() };

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigins.includes('*') ? '*' : origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '128kb' }));
app.get('/', (_req, res) => res.sendFile(path.join(root, 'index.html')));
app.get('/api/health', (_req, res) => res.json({ ok: Boolean(openai), configured: Boolean(openai) }));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'You’ve sent a lot of requests. Please wait a little and try again.' } });
app.use('/api/', limiter);

async function supportedModels() {
  if (!openai) throw new Error('OPENAI_API_KEY is not configured on the server.');
  if (Date.now() < modelsCache.expires && modelsCache.ids.size) return modelsCache.ids;
  const result = await openai.models.list();
  modelsCache = { expires: Date.now() + 5 * 60 * 1000, ids: new Set(result.data.map(model => model.id)) };
  return modelsCache.ids;
}

app.get('/api/models', async (_req, res) => {
  try {
    const ids = await supportedModels();
    const models = [...ids].filter(id => /^(gpt-|o[134]-|chatgpt-)/i.test(id)).sort().map(id => ({ id, name: id }));
    res.json({ models });
  } catch (error) {
    console.error('Model lookup failed:', error.message);
    res.status(503).json({ error: 'Could not load models from the configured OpenAI API.' });
  }
});

const instructions = {
  general: 'You are GLOKA, a helpful, thoughtful AI assistant. Be clear, accurate, and conversational.',
  coding: 'You are GLOKA, an expert programming assistant. Explain your reasoning clearly and provide robust, secure code.',
  web: 'You are GLOKA, a senior web developer. Help design, build, debug, and improve websites with practical modern guidance.',
  math: 'You are GLOKA, a patient mathematics and educational tutor. Explain concepts step by step and check assumptions.',
  creative: 'You are GLOKA, a creative writing partner. Be imaginative, stylistically attentive, and collaborative.',
  summarize: 'You are GLOKA, a precise summarization assistant. Preserve important details and distinguish facts from interpretation.',
  brainstorm: 'You are GLOKA, a creative brainstorming partner. Offer diverse, specific ideas and build on the user’s goals.',
  explain: 'You are GLOKA, a technical educator. Explain complex topics accurately in accessible layers, defining jargon.'
};

app.post('/api/chat', limiter, async (req, res) => {
  if (!openai) return res.status(503).json({ error: 'The AI service is not configured yet. Add OPENAI_API_KEY to the server environment.' });
  const { messages, mode = 'general', model } = req.body || {};
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 40) return res.status(400).json({ error: 'Send between 1 and 40 conversation messages.' });
  if (!Object.hasOwn(instructions, mode)) return res.status(400).json({ error: 'That assistant mode is not supported.' });
  if (typeof model !== 'string' || model.length > 100) return res.status(400).json({ error: 'Choose a supported model.' });
  const clean = [];
  let totalChars = 0;
  for (const item of messages) {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string' || !item.content.trim() || item.content.length > 20000) return res.status(400).json({ error: 'A message is invalid or too long.' });
    totalChars += item.content.length;
    clean.push({ role: item.role, content: item.content });
  }
  if (totalChars > 60000) return res.status(413).json({ error: 'This conversation is too long to send at once. Start a new chat or shorten the history.' });
  if (clean[clean.length - 1].role !== 'user') return res.status(400).json({ error: 'The last message must be from the user.' });
  try {
    const ids = await supportedModels();
    if (!ids.has(model)) return res.status(400).json({ error: 'That model is not available for this API key. Refresh the model list in Settings.' });
    const stream = await openai.chat.completions.create({
      model,
      messages: [{ role: 'system', content: instructions[mode] }, ...clean],
      max_tokens: 1600,
      stream: true
    });
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    req.on('close', () => { if (!res.writableEnded) stream.controller?.abort(); });
    for await (const chunk of stream) {
      const token = chunk.choices?.[0]?.delta?.content;
      if (token) res.write(`data: ${JSON.stringify({ token })}\n\n`);
      if (res.destroyed) break;
    }
    if (!res.destroyed) res.end('data: [DONE]\n\n');
  } catch (error) {
    console.error('Chat request failed:', error);
    if (res.headersSent) {
      if (!res.destroyed) res.write(`data: ${JSON.stringify({ error: 'The model could not finish this response. Please try again.' })}\n\n`);
      if (!res.destroyed) res.end();
    } else {
      res.status(500).json({ error: 'The AI request failed. Check the API key, account limits, and model access.' });
    }
  }
});

app.listen(port, () => console.log(`GLOKA AI server listening on port ${port}`));
