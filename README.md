# GLOKA AI

A polished, streaming AI assistant with a responsive chat interface and a Node.js/Express backend for the official OpenAI API.

## Run locally

Requires Node.js 20 or newer.

1. Run `npm install`.
2. Copy `.env.example` to `.env` and set `OPENAI_API_KEY` to your own key. Never put the key in frontend code or commit `.env`.
3. Run `npm start` and open `http://localhost:3000`.

The chat UI includes streaming responses, conversation context, local browser chat history, rename/search/delete, response regeneration, stop generation, markdown rendering, code highlighting and copy buttons, assistant modes, model discovery, dark/light appearance, and keyboard shortcuts. Chat history stays in the current browser and is not uploaded to the server.

## Hosting on GitHub Pages

GitHub Pages can host only the static `index.html`; it cannot run `server.js`. Host the Node service on a Node-compatible provider and configure its environment variables there. Set `CORS_ORIGIN` to `https://xenforallhoes.github.io` (or your exact custom Pages origin), then open the Pages site, go to **Settings**, enter the Node service base URL under **AI service URL**, and save. Keep `OPENAI_API_KEY` only in the Node host’s server-side environment.

The server exposes `GET /api/health`, `GET /api/models`, and streaming `POST /api/chat`. Model options are discovered from the configured OpenAI account. Requests are rate-limited and validated. `OPENAI_MODEL` is documented as an optional deployment preference; the UI selects an available model from the API’s model list.
