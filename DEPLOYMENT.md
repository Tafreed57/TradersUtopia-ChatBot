# Deployment Guide

This guide covers deploying the TradersUtopia Chat Service to production.

---

## Production Checklist

Before deploying, verify:

- [ ] `OPENAI_API_KEY` is set (valid, not expired)
- [ ] `NODE_ENV=production`
- [ ] `ALLOWED_ORIGINS` set to your exact domains:
  ```
  ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
  ```
- [ ] Rate limit values are appropriate for your traffic
- [ ] After deploy: verify `/health` returns `{ status: "ok" }`
- [ ] After deploy: test `/chat` from your website (check browser console for CORS errors)

---

## Environment Variables

| Variable | Required | Default | Production Value |
|----------|----------|---------|------------------|
| `OPENAI_API_KEY` | **Yes** | — | Your API key |
| `NODE_ENV` | No | `development` | `production` |
| `PORT` | No | `3000` | Usually set by platform |
| `ALLOWED_ORIGINS` | **Yes (prod)** | — | `https://tradersutopia.com,https://www.tradersutopia.com` |
| `OPENAI_MODEL` | No | `gpt-4o` | `gpt-4o` or `gpt-4o-mini` |
| `RATE_LIMIT_WINDOW_MS` | No | `600000` | 10 min window |
| `RATE_LIMIT_MAX` | No | `30` | 30 req/window/IP |
| `MAX_CONCURRENT_REQUESTS` | No | `20` | Adjust based on load |

---

## Option A: Docker

### Build

```bash
# Build the image
docker build -t tradersutopia-chat .

# Or with a specific tag
docker build -t tradersutopia-chat:1.0.0 .
```

### Run

```bash
docker run -d \
  --name tradersutopia-chat \
  -p 3000:3000 \
  -e NODE_ENV=production \
  -e OPENAI_API_KEY=sk-your-key \
  -e ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com \
  --restart unless-stopped \
  tradersutopia-chat
```

### Docker Compose

```yaml
version: '3.8'
services:
  chat:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
      - RATE_LIMIT_MAX=30
      - MAX_CONCURRENT_REQUESTS=20
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "--spider", "-q", "http://localhost:3000/health"]
      interval: 30s
      timeout: 5s
      retries: 3
```

### Verify

```bash
# Check health
curl http://localhost:3000/health

# Test chat (should fail without proper origin in prod)
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Hello"}'
```

---

## Option B: Railway

1. **Connect Repository**
   - Link your GitHub/GitLab repo to Railway

2. **Set Environment Variables**
   ```
   NODE_ENV=production
   OPENAI_API_KEY=sk-your-key
   ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
   ```

3. **Build Settings** (auto-detected, but verify):
   - Build Command: `npm run build`
   - Start Command: `npm start`

4. **Deploy**
   - Railway auto-deploys on push
   - Get your URL: `https://your-app.up.railway.app`

5. **Custom Domain** (optional)
   - Add `chat-api.tradersutopia.com` as custom domain
   - Configure DNS CNAME to Railway's provided target

---

## Option C: Render

1. **Create New Web Service**
   - Connect your repository

2. **Configure Service**
   - Environment: `Node`
   - Build Command: `npm install && npm run build`
   - Start Command: `npm start`

3. **Set Environment Variables**
   ```
   NODE_ENV=production
   OPENAI_API_KEY=sk-your-key
   ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
   ```

4. **Deploy**
   - Auto-deploys on push
   - Get your URL: `https://your-app.onrender.com`

---

## Option D: Vercel (Not Recommended)

⚠️ **Vercel is designed for serverless/edge functions, not Express servers.**

While technically possible with `@vercel/node`, you'll face:
- Cold start latency (bad for chat UX)
- Timeout limits (may conflict with OpenAI response times)
- More complex configuration

**Recommendation:** Use Railway, Render, or Docker instead.

If you must use Vercel:
1. Create `vercel.json`:
   ```json
   {
     "builds": [{ "src": "dist/index.js", "use": "@vercel/node" }],
     "routes": [{ "src": "/(.*)", "dest": "dist/index.js" }]
   }
   ```
2. Set environment variables in Vercel dashboard
3. Deploy with `vercel --prod`

---

## CORS Behavior Summary

| Environment | ALLOWED_ORIGINS | Result |
|-------------|-----------------|--------|
| `development` | Empty or `*` | **Open** — all origins allowed |
| `development` | `https://example.com` | Whitelist — only listed origins |
| `production` | Empty | **Locked** — no cross-origin requests |
| `production` | `*` | Open — all origins (not recommended) |
| `production` | `https://example.com,https://www.example.com` | Whitelist — only listed origins |

**Production default is secure:** If you forget to set `ALLOWED_ORIGINS`, cross-origin requests are blocked.

---

## Rate Limiting

Default limits (per IP):
- **30 requests per 10 minutes** for `/chat`
- Returns `429` with code `RATE_LIMIT_LOCAL` when exceeded

For stronger protection, add:
- **Cloudflare** rate limiting rules
- **AWS API Gateway** throttling
- **nginx** rate limiting

The built-in rate limiter is per-instance. If you scale to multiple instances, each has its own counter.

---

## Monitoring

### Health Check

```bash
curl https://chat-api.tradersutopia.com/health
```

Expected response:
```json
{
  "status": "ok",
  "version": "1.0.0",
  "uptimeSeconds": 12345,
  "timestamp": "2026-01-31T12:00:00.000Z"
}
```

### Logs

Monitor for:
- `OpenAI error: RATE_LIMIT` — hitting OpenAI limits
- `BUSY_TRY_AGAIN` — too many concurrent requests
- `RATE_LIMIT_LOCAL` — per-IP rate limit triggered

---

## Recommended Hosting: Railway

**Railway is the recommended hosting platform** for this service.

### Why Railway?

| Factor | Railway |
|--------|---------|
| **HTTPS** | Automatic, free Let's Encrypt certificates |
| **Custom Domains** | One-click setup, no manual cert management |
| **Docker Support** | Native Dockerfile detection |
| **Node.js** | First-class support, auto-detects npm scripts |
| **Pricing** | Free tier available, usage-based scaling |
| **Deploy Speed** | ~60 seconds from push to live |
| **Reliability** | 99.9%+ uptime, automatic restarts |

**Alternatives:**
- **Render** — Similar to Railway, slightly slower deploys
- **Fly.io** — Better for edge/global distribution, more config required
- **AWS ECS** — Enterprise-grade, but significant operational overhead

For a standalone chat API, Railway provides the best balance of simplicity, reliability, and cost.

---

## Custom Domain & HTTPS Setup

This section explains how to expose the service at `https://chat-api.tradersutopia.com`.

### Prerequisites

- Service deployed to Railway (or Render)
- Access to DNS management for `tradersutopia.com` (Cloudflare, Namecheap, Route53, etc.)
- Service responding at the platform-provided URL (e.g., `https://xxx.up.railway.app`)

---

### Step 1: Add Custom Domain in Hosting Platform

**Railway:**
1. Open your project in Railway dashboard
2. Go to **Settings** → **Domains**
3. Click **Add Custom Domain**
4. Enter: `chat-api.tradersutopia.com`
5. Railway shows the CNAME target (copy this)

**Render:**
1. Open your service in Render dashboard
2. Go to **Settings** → **Custom Domains**
3. Click **Add Custom Domain**
4. Enter: `chat-api.tradersutopia.com`
5. Render shows the CNAME target (copy this)

---

### Step 2: Configure DNS

Add a **CNAME record** in your DNS provider:

| Field | Value |
|-------|-------|
| **Type** | `CNAME` |
| **Name** / **Host** | `chat-api` |
| **Target** / **Value** | `your-app.up.railway.app` (from Step 1) |
| **TTL** | `300` (5 minutes) or Auto |

**Example (Cloudflare):**
```
Type:    CNAME
Name:    chat-api
Target:  tradersutopia-chat-production.up.railway.app
Proxy:   DNS only (gray cloud)
TTL:     Auto
```

> ⚠️ **Cloudflare Proxy Mode:** Use "DNS only" (gray cloud) unless you explicitly configure Cloudflare's proxy features. Enabling the orange cloud proxy without proper configuration can:
> - Change the client IP seen by the server (breaks per-IP rate limiting)
> - Add unexpected caching behavior
> - Interfere with future streaming/websocket features
> 
> If you need Cloudflare's DDoS protection, enable proxy mode but configure rate limiting rules in Cloudflare instead of relying solely on the built-in rate limiter.

**Example (Namecheap):**
```
Type:    CNAME Record
Host:    chat-api
Value:   tradersutopia-chat-production.up.railway.app.
TTL:     Automatic
```

#### Why CNAME (not A record)?

- **CNAME** points to a hostname → Railway/Render can change IPs without breaking your setup
- **A record** points to an IP address → only use if the platform explicitly requires it
- Most platforms (Railway, Render, Fly.io) require CNAME for custom domains

#### DNS Propagation

- Changes take **5 minutes to 48 hours** to propagate globally
- Usually active within **15-30 minutes**
- Check propagation: https://dnschecker.org/#CNAME/chat-api.tradersutopia.com

---

### Step 3: HTTPS / TLS Certificates

**Certificate Issuance:**
- Railway and Render automatically provision **Let's Encrypt** certificates
- Certificates are issued **after DNS propagates** (platform verifies domain ownership via DNS)
- Issuance typically takes **1-10 minutes** after DNS is active

**How to Verify HTTPS is Active:**
```bash
curl -I https://chat-api.tradersutopia.com/health
```

Expected output includes:
```
HTTP/2 200
```

If you see `SSL certificate problem` or `connection refused`, the cert is still provisioning.

**What NOT to do:**
- ❌ Never expose HTTP-only endpoints (browsers block mixed content)
- ❌ Never disable HTTPS to "test faster"
- ❌ Never use self-signed certificates in production

---

### Step 4: Verify Deployment

**Test health endpoint:**
```bash
curl https://chat-api.tradersutopia.com/health
```

Expected:
```json
{"status":"ok","version":"1.0.0","uptimeSeconds":123,"timestamp":"..."}
```

**Test chat endpoint (from allowed origin):**
```bash
curl -X POST https://chat-api.tradersutopia.com/chat \
  -H "Content-Type: application/json" \
  -H "Origin: https://tradersutopia.com" \
  -d '{"message": "Hello"}'
```

Expected:
```json
{"reply":"Hello! How can I help you with trading today?"}
```

---

## Final Integration Checklist

Complete these steps in order:

### Backend Setup
- [ ] 1. Deploy service to Railway (or Render)
- [ ] 2. Verify platform-provided URL works: `curl https://xxx.up.railway.app/health`
- [ ] 3. Add custom domain: `chat-api.tradersutopia.com`
- [ ] 4. Configure DNS CNAME record
- [ ] 5. Wait for DNS propagation (check: `nslookup chat-api.tradersutopia.com`)
- [ ] 6. Wait for HTTPS certificate (check: `curl -I https://chat-api.tradersutopia.com/health`)

### Environment Variables
- [ ] 7. Set `NODE_ENV=production`
- [ ] 8. Set `OPENAI_API_KEY=sk-your-key`
- [ ] 9. Set `ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com`

### Verification
- [ ] 10. Test `/health` returns 200
- [ ] 11. Test `/chat` returns a reply (with correct Origin header)

### Frontend Integration
- [ ] 12. Copy `snippet.js` to your website's static assets
- [ ] 13. Add widget script to your HTML:
```html
<script>
  window.TradersUtopiaChat = {
    baseUrl: "https://chat-api.tradersutopia.com",
    title: "TradersUtopia Assistant"
  };
</script>
<script src="/js/snippet.js"></script>
```
- [ ] 14. Load your website in browser
- [ ] 15. Open browser DevTools → Console
- [ ] 16. Click chat button, send a message
- [ ] 17. Verify: no CORS errors, response appears

### Done!
Your AI chat widget is live at `https://tradersutopia.com`.

---

## Troubleshooting

### CORS Error in Browser

**Symptom:** Console shows `Access to fetch has been blocked by CORS policy`

**Cause:** `ALLOWED_ORIGINS` doesn't match the exact origin of your website.

**Fix:**
1. Check browser URL bar for exact origin (e.g., `https://www.tradersutopia.com`)
2. Set `ALLOWED_ORIGINS` to match exactly:
   ```
   ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
   ```
3. Redeploy the service
4. Hard refresh browser (Ctrl+Shift+R)

**Common mistakes:**
- Using `http://` instead of `https://`
- Missing `www.` variant
- Trailing slash (`https://tradersutopia.com/` is wrong)

---

### 404 Not Found on Custom Domain

**Symptom:** `curl https://chat-api.tradersutopia.com` returns 404 or DNS error

**Cause:** DNS not configured or not propagated.

**Fix:**
1. Verify CNAME record exists:
   ```bash
   nslookup chat-api.tradersutopia.com
   ```
   Should show the Railway/Render target hostname.

2. If missing, add the CNAME record (see DNS setup above)

3. If recently added, wait 15-30 minutes for propagation

4. Verify in hosting platform that custom domain is "Active" or "Verified"

---

### HTTPS Not Working / Certificate Error

**Symptom:** Browser shows "Connection not secure" or `SSL_ERROR`

**Cause:** TLS certificate not yet issued.

**Fix:**
1. Certificates are issued automatically after DNS propagates
2. Wait 5-15 minutes after DNS is active
3. Check hosting platform dashboard for certificate status
4. If stuck, remove and re-add the custom domain

---

### 429 Too Many Requests

**Symptom:** API returns `{ "error": "Too many requests", "code": "RATE_LIMIT_LOCAL" }`

**Cause:** Client IP exceeded rate limit (30 requests / 10 minutes by default).

**Fix:**
- This is expected behavior to prevent abuse
- Wait 10 minutes, or adjust `RATE_LIMIT_MAX` if limit is too low
- For production traffic, consider Cloudflare or API Gateway for smarter rate limiting

---

### 503 Server Busy

**Symptom:** API returns `{ "error": "Server is busy", "code": "BUSY_TRY_AGAIN" }`

**Cause:** Too many concurrent requests (>20 by default).

**Fix:**
- Retry after a moment
- Increase `MAX_CONCURRENT_REQUESTS` if server has capacity
- Scale to multiple instances if traffic is high

---

### Chat Widget Not Appearing

**Symptom:** No chat button visible on website

**Fix:**
1. Check browser console for JavaScript errors
2. Verify `snippet.js` is loaded (Network tab)
3. Verify `window.TradersUtopiaChat.baseUrl` is set BEFORE script loads
4. Check for CSS z-index conflicts (widget uses `z-index: 999999`)

---

## Tuning for Traffic Levels

All rate limiting and concurrency values are configurable via environment variables. Here are recommended settings for different traffic levels:

### Low Traffic (Early Stage / Testing)

```bash
RATE_LIMIT_MAX=30              # 30 requests per IP per 10 minutes
RATE_LIMIT_WINDOW_MS=600000    # 10 minute window
MAX_CONCURRENT_REQUESTS=20     # Max 20 simultaneous requests
OPENAI_TIMEOUT_MS=30000        # 30 second timeout
OPENAI_MAX_TOKENS=1000         # Standard response length
```

### Medium Traffic (Growing Site)

```bash
RATE_LIMIT_MAX=60              # 60 requests per IP per 10 minutes
RATE_LIMIT_WINDOW_MS=600000    # 10 minute window
MAX_CONCURRENT_REQUESTS=50     # Scale with traffic
OPENAI_TIMEOUT_MS=45000        # Longer timeout for complex queries
OPENAI_MAX_TOKENS=1500         # Allow longer responses
```

### High Traffic (Viral / Production Scale)

```bash
RATE_LIMIT_MAX=100             # 100 requests per IP per 10 minutes
RATE_LIMIT_WINDOW_MS=600000    # 10 minute window
MAX_CONCURRENT_REQUESTS=100    # Handle spikes
OPENAI_TIMEOUT_MS=60000        # 60 second timeout
OPENAI_MAX_TOKENS=2000         # Comprehensive responses
```

### Considerations

| Setting | Too Low | Too High |
|---------|---------|----------|
| `RATE_LIMIT_MAX` | Blocks legitimate users (shared IPs: offices, cafés) | Allows abuse, higher OpenAI costs |
| `MAX_CONCURRENT_REQUESTS` | 503 errors during traffic spikes | Memory pressure, slow responses |
| `OPENAI_TIMEOUT_MS` | Timeouts on complex queries | Hanging connections waste resources |
| `OPENAI_MAX_TOKENS` | Truncated responses | Higher costs, slower responses |

**For high traffic:** Consider adding Cloudflare rate limiting (with proxy enabled) or an API Gateway. The built-in rate limiter is per-instance and won't share state across multiple containers.

---

## Security Hardening (Production)

The service includes:
- ✅ Helmet security headers
- ✅ CORS lockdown (no cross-origin if ALLOWED_ORIGINS empty)
- ✅ Request body size limit (50KB)
- ✅ Per-IP rate limiting
- ✅ Concurrent request limiting
- ✅ No stack traces in error responses
- ✅ API key never logged

Consider adding:
- Cloudflare for DDoS protection
- WAF rules for suspicious patterns
- API key rotation schedule
- Uptime monitoring (UptimeRobot, Pingdom)
