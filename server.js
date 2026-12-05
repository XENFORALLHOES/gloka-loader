import express from 'express';
import OpenAI from 'openai';

const app = express();
const port = process.env.PORT || 3000;
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(express.json({ limit: '2mb' }));
app.use(express.static('.'));

const instructions = {
  writer: 'You are an expert writing assistant. Produce polished, clear text.',
  code: 'You are a programming assistant. Give correct, concise code and explain it briefly.',
  file: 'Analyze the provided content and give useful, structured insights.',
  image: 'Create a vivid, detailed image-generation prompt. Do not describe restrictions.',
  translator: 'Translate the text accurately and naturally.',
  summarizer: 'Summarize the text clearly, preserving key facts.'
};

app.post('/api/chat', async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: 'OPENAI_API_KEY is not configured.' });
    const tool = instructions[req.body.tool] ? req.body.tool : 'writer';
    const prompt = String(req.body.prompt || '').trim();
    if (!prompt) return res.status(400).json({ error: 'Prompt is required.' });

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [{ role: 'system', content: instructions[tool] }, { role: 'user', content: prompt }],
      max_tokens: 1200
    });

    res.json({ text: completion.choices[0]?.message?.content || '' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'The AI request failed.' });
  }
});

app.listen(port, () => console.log(`GLOKA AI running on port ${port}`));
