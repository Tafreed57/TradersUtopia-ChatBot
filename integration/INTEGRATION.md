# TradersUtopia Chat Widget - Integration Guide

This guide explains how to add the TradersUtopia Assistant chat widget to your website.

The widget is designed with a **premium dark glass aesthetic** that matches the TradersUtopia landing page — featuring glassmorphism, gold accents, and smooth animations.

---

## Prerequisites

1. The chat backend service is deployed and accessible
2. You have the service URL (e.g., `https://chat-api.tradersutopia.com`)
3. `ALLOWED_ORIGINS` is set on the backend to **exactly match** your website origin(s)

---

## Production Configuration

### Backend Environment

```bash
NODE_ENV=production
OPENAI_API_KEY=sk-your-key
ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
```

⚠️ **Important:** The origin must match exactly, including:
- Protocol (`https://` not `http://`)
- Subdomain (`www.` if used)
- No trailing slash

### Frontend Widget

```html
<script>
  window.TradersUtopiaChat = {
    baseUrl: "https://chat-api.tradersutopia.com",
    title: "TradersUtopia Assistant",
    accent: { gold: "#F5C84B", blue: "#4B7CFF" }
  };
</script>
<script src="/js/snippet.js"></script>
```

Copy `snippet.js` to your website's static assets folder.

---

## Quick Start (2 minutes)

### Option A: Plain HTML/JavaScript (any website)

Add this to your HTML, just before `</body>`:

```html
<script>
  window.TradersUtopiaChat = {
    baseUrl: "https://chat-api.tradersutopia.com"  // Your deployed service URL
  };
</script>
<script src="https://your-cdn.com/snippet.js"></script>
```

Or copy `snippet.js` to your site and reference it locally:

```html
<script>
  window.TradersUtopiaChat = {
    baseUrl: "https://chat-api.tradersutopia.com",
    title: "TradersUtopia Assistant",   // Optional: customize header
    timeout: 20000               // Optional: request timeout in ms
  };
</script>
<script src="/js/snippet.js"></script>
```

### Option B: React / Next.js

1. Copy `ReactChatWidget.tsx` to your components folder
2. Import and use:

```tsx
import { ChatWidget } from '@/components/ReactChatWidget';

export default function Layout({ children }) {
  return (
    <>
      {children}
      <ChatWidget 
        baseUrl="https://chat-api.tradersutopia.com"
        title="TradersUtopia Assistant"
      />
    </>
  );
}
```

Props:
| Prop | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `baseUrl` | string | Yes | — | Your chat service URL (no trailing slash) |
| `title` | string | No | "TradersUtopia Assistant" | Header title |
| `timeout` | number | No | 20000 | Request timeout in ms |

---

## Configuration Reference

### window.TradersUtopiaChat (for snippet.js)

```javascript
window.TradersUtopiaChat = {
  // REQUIRED: Your deployed chat service URL
  baseUrl: "https://chat-api.tradersutopia.com",
  
  // OPTIONAL: Widget title (default: "TradersUtopia Assistant")
  title: "TradersUtopia Assistant",
  
  // OPTIONAL: Request timeout in milliseconds (default: 20000)
  timeout: 30000,
  
  // OPTIONAL: Customize accent colors
  accent: {
    gold: "#F5C84B",   // Launcher button, send button, highlights
    blue: "#4B7CFF"    // User message bubbles
  }
};
```

---

## Theming

The widget uses a **dark glassmorphism design** with customizable accent colors.

### Default Color Palette

| Element | Color | Usage |
|---------|-------|-------|
| Gold | `#F5C84B` | Launcher icon, send button, TU badge |
| Blue | `#4B7CFF` | User message bubbles, focus states |
| Background | `rgba(12, 17, 35, 0.85)` | Panel background (glass) |
| Text | `#EAF0FF` | Primary text |
| Muted | `#A9B4D0` | Secondary text, status |
| Border | `rgba(255, 255, 255, 0.12)` | Subtle borders |

### Customizing Colors

Override accent colors to match your brand:

```javascript
window.TradersUtopiaChat = {
  baseUrl: "https://...",
  accent: {
    gold: "#FFD700",   // Your brand gold
    blue: "#0066FF"    // Your brand blue
  }
};
```

### React Component Theming

```tsx
<ChatWidget 
  baseUrl="https://..."
  accent={{ gold: "#FFD700", blue: "#0066FF" }}
/>
```

### Advanced CSS Customization

For deeper customization, the widget uses CSS custom properties. You can override them by targeting the `#tu-chat-widget` selector:

```css
#tu-chat-widget {
  --tu-gold: #YOUR_GOLD;
  --tu-blue: #YOUR_BLUE;
  --tu-bg-panel: rgba(YOUR_BG);
  /* etc. */
}
```

---

## Backend Setup Checklist

Before the widget will work, ensure:

1. **Deploy the backend** to Vercel, Railway, Render, or Docker

2. **Set environment variables** on your deployment:
   ```
   OPENAI_API_KEY=sk-your-key
   ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
   ```

3. **Verify the backend is running**:
   ```bash
   curl https://chat-api.tradersutopia.com/health
   ```
   Should return: `{"status":"ok","version":"1.0.0",...}`

4. **Test the chat endpoint**:
   ```bash
   curl -X POST https://chat-api.tradersutopia.com/chat \
     -H "Content-Type: application/json" \
     -d '{"message": "Hello"}'
   ```
   Should return: `{"reply":"..."}`

---

## Testing Locally

1. Start the backend:
   ```bash
   cd tradersutopia-chat
   npm run dev
   ```

2. Open `integration/embed.html` in your browser
   - Edit `CHAT_API_BASE_URL` in the file to `http://localhost:3000`
   - The widget should appear in the bottom-right corner

---

## Troubleshooting

### CORS Error

**Symptom:** Browser console shows "Access to fetch blocked by CORS policy"

**Fix:** Set `ALLOWED_ORIGINS` on your backend:
```
ALLOWED_ORIGINS=https://tradersutopia.com,https://www.tradersutopia.com
```

For local development, use:
```
ALLOWED_ORIGINS=*
```

### Wrong baseUrl

**Symptom:** Console shows "Failed to fetch" or network error

**Fix:** 
- Ensure `baseUrl` has no trailing slash
- Ensure the URL is correct and accessible
- Check that HTTPS/HTTP matches (can't call HTTP from HTTPS page)

### 401 AUTH_ERROR

**Symptom:** Widget shows "Invalid API key configuration"

**Fix:** The `OPENAI_API_KEY` on your backend is invalid or missing. Check your deployment's environment variables.

### 429 RATE_LIMIT

**Symptom:** Widget shows "Rate limit exceeded"

**Fix:** You've hit OpenAI's rate limits. Wait a moment and try again, or upgrade your OpenAI plan.

### 503 SERVICE_DOWN

**Symptom:** Widget shows "AI service temporarily unavailable"

**Fix:** OpenAI's API is experiencing issues. Check [OpenAI Status](https://status.openai.com/).

### Widget doesn't appear

**Symptom:** No chat button visible

**Fixes:**
1. Check browser console for JavaScript errors
2. Ensure `snippet.js` is loaded (Network tab)
3. Ensure `window.TradersUtopiaChat.baseUrl` is set BEFORE the script loads
4. Check for CSS conflicts (z-index issues)

---

## Action Buttons & Workflows

The widget includes two prominent action buttons:

### Cancel Subscription Button
- Click the button or type: "cancel", "cancel subscription", "refund", "stop billing"
- Triggers a multi-step cancellation workflow:
  1. Phone support: +1 (833) 402-7530
  2. WhatsApp: +1 (833) 545-7515
  3. Self-cancel video guide
  4. Email support fallback
- Each step asks "Did that work?" — reply yes/no to proceed

### View Pricing Button
- Click the button or type: "pricing", "cost", "price", "how much"
- Shows pricing link: https://tradersutopia.com/pricing
- Current offer: $149.99/month (save $50)

### Keyword Triggers
The assistant also recognizes these phrases:
- **Cancel flow:** cancel, refund, unsubscribe, stop billing
- **Pricing flow:** pricing, cost, price, how much, what does it cost

### Scope Restriction
The assistant ONLY answers questions about TradersUtopia:
- Pricing and what's included
- Cancellation help
- Platform features and schedule
- Track record and results
- Sign in / Sign up help

Off-topic questions (e.g., "how many chickens exist") are politely refused.

---

## Widget UX Behavior

The widget includes premium UX features out of the box:

### Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Enter` | Send message |
| `Shift+Enter` | Insert newline (multiline input) |
| `Escape` | Close/minimize chat panel |

### Auto-Scroll Behavior

- **Smart scroll**: Auto-scrolls to new messages only if user is near the bottom
- **Respects reading**: If user scrolls up to read history, won't yank them back down
- **Force scroll on send**: Always scrolls to bottom when you send a message

### Retry on Failure

- If a request fails (timeout, network error, server error), shows a **Retry** button
- Clicking Retry resends the last message without retyping
- Prevents duplicate sends while loading

### Request Timeout

- Client-side timeout: **20 seconds** (configurable via `timeout` option)
- Uses `AbortController` to cancel hung requests
- Shows friendly error message on timeout

### State Persistence (localStorage)

| Key | Purpose |
|-----|---------|
| `tu-chat-conversation-id` | Unique ID for conversation tracking |
| `tu-chat-panel-open` | Remembers if panel was open on page refresh |

### Loading State

- Send button disabled while awaiting response
- Animated typing dots indicator
- Input remains enabled so user can prepare next message

---

## Security Notes

- **Never expose your OpenAI API key** in frontend code
- The widget only calls your backend; your backend holds the API key
- Set `ALLOWED_ORIGINS` to restrict which domains can use your API
- Consider adding rate limiting at your infrastructure level (Cloudflare, API Gateway)

---

## Custom Domain & HTTPS

For instructions on setting up `https://chat-api.tradersutopia.com`:

👉 See **[DEPLOYMENT.md → Custom Domain & HTTPS Setup](../DEPLOYMENT.md#custom-domain--https-setup)**

This includes:
- DNS configuration (CNAME record)
- HTTPS certificate provisioning
- Final integration checklist
- Troubleshooting guide

---

## Files in This Folder

| File | Purpose |
|------|---------|
| `embed.html` | Standalone demo page with embedded widget |
| `snippet.js` | Drop-in JavaScript widget (use this for production) |
| `ReactChatWidget.tsx` | React component version |
| `INTEGRATION.md` | This guide |

---

## Example: Adding to tradersutopia.com

```html
<!DOCTYPE html>
<html>
<head>
  <title>TradersUtopia</title>
</head>
<body>
  <!-- Your existing site content -->
  
  <!-- Chat Widget (add just before </body>) -->
  <script>
    window.TradersUtopiaChat = {
      baseUrl: "https://chat-api.tradersutopia.com",
      title: "TradersUtopia Assistant"
    };
  </script>
  <script src="/js/snippet.js"></script>
</body>
</html>
```

That's it! The chat button will appear in the bottom-right corner.
