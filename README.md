# TradersUtopia Chat Service

A standalone AI chat backend service powered by OpenAI. Designed for easy integration into any website.

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and add your OpenAI API key:

```
OPENAI_API_KEY=sk-your-actual-api-key
```

### 3. Run the server

**Development (auto-reload):**

```bash
npm run dev
```

**Production:**

```bash
npm run build
npm start
```

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OPENAI_API_KEY` | **Yes** | — | Your OpenAI API key. Keep secret, never expose in frontend. |
| `PORT` | No | `3000` | HTTP server port |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `ALLOWED_ORIGINS` | No | `*` | CORS origins. Use `*` for dev, comma-separated URLs for prod. |
| `OPENAI_MODEL` | No | `gpt-4o` | OpenAI model to use |
| `OPENAI_TIMEOUT_MS` | No | `30000` | Request timeout in milliseconds |
| `OPENAI_MAX_TOKENS` | No | `1000` | Maximum tokens in AI response |

### Production CORS Example

For tradersutopia.com, set:

```
ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
```

---

## API Reference

### Health Check

```bash
curl http://localhost:3000/health
```

**Response:**

```json
{
  "status": "ok",
  "version": "1.0.0",
  "uptimeSeconds": 123,
  "timestamp": "2026-01-31T12:00:00.000Z"
}
```

---

### Chat

```bash
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What is a moving average?"}'
```

**Request body:**

```json
{
  "message": "What is a moving average?",
  "conversationId": "optional-uuid"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `message` | string | Yes | User message (1–4000 characters) |
| `conversationId` | string (UUID) | No | For future conversation tracking |

**Success response (200):**

```json
{
  "reply": "A moving average is a technical indicator..."
}
```

**Error response:**

```json
{
  "error": "Message is required",
  "code": "VALIDATION_ERROR"
}
```

**HTTP Status Codes:**

| Status | Code | Description |
|--------|------|-------------|
| 200 | — | Success |
| 400 | `VALIDATION_ERROR` | Invalid request body |
| 401 | `AUTH_ERROR` | Invalid API key (server config issue) |
| 403 | `FORBIDDEN` | API access denied |
| 429 | `RATE_LIMIT` | OpenAI rate limit exceeded |
| 500 | `INTERNAL_ERROR` | Server error |
| 503 | `SERVICE_DOWN` | OpenAI unavailable |

---

## Integration Guide

### From a web frontend (JavaScript)

```javascript
async function sendMessage(message) {
  const response = await fetch('https://your-chat-service.com/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error);
  }

  const { reply } = await response.json();
  return reply;
}
```

### From a backend (Node.js)

```javascript
const response = await fetch('http://localhost:3000/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: 'What is RSI?' }),
});

const { reply } = await response.json();
console.log(reply);
```

---

## Deployment

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for complete deployment instructions including:

- Docker / Docker Compose
- Railway
- Render
- Production checklist
- CORS configuration
- Rate limiting settings
- Custom domain setup

### Quick Start (Docker)

```bash
# Build
docker build -t tradersutopia-chat .

# Run
docker run -d -p 3000:3000 \
  -e NODE_ENV=production \
  -e OPENAI_API_KEY=sk-xxx \
  -e ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com \
  tradersutopia-chat
```

---

## Project Structure

```
src/
├── index.ts              # Entry point, Express server
├── config.ts             # Environment validation + typed config
├── routes/
│   └── chat.ts           # POST /chat endpoint
├── services/
│   └── openai.ts         # OpenAI client with error handling
├── workflows/
│   └── chatWorkflow.ts   # Temporal-ready workflow abstraction
├── middleware/
│   └── errorHandler.ts   # Global error handler
└── types/
    └── api.ts            # Request/response schemas
```

---

## Security Notes

- **Never expose `OPENAI_API_KEY` in frontend code.** This service keeps the key server-side.
- **Set `ALLOWED_ORIGINS`** in production to restrict which domains can call your API.
- **Request body is limited to 50KB** to prevent abuse.
- **No authentication is included.** Add your own auth layer or API gateway for production.

---

## Temporal Migration

The service includes a workflow abstraction layer (`src/workflows/chatWorkflow.ts`) for future Temporal integration.

**Current behavior:** `executeChatWorkflow()` runs synchronously.

**To migrate to Temporal:**

1. Install Temporal SDK:
   ```bash
   npm install @temporalio/client @temporalio/worker @temporalio/workflow
   ```
2. Replace `executeChatWorkflow()` with Temporal client call
3. Move `getChatResponse()` to Temporal activities
4. Add workflow definition with retry policies

See comments in `chatWorkflow.ts` for detailed migration steps.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with auto-reload |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run production build |

---

## License

UNLICENSED — Private package for TradersUtopia
