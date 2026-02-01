# How Temporal Would Be Used in This Chat Box

## Current Architecture (No Temporal)

- **POST /chat** → `handleChat(message, conversationId)` runs in the request.
- **Workflow state** (cancel step 1–4, pricing yes/no) lives in an **in-memory Map** (`workflowState.ts`).
- **OpenAI** is called directly; failures surface as 500s.
- If the process restarts, all conversation state is lost.

## What Temporal Adds

| Benefit | Without Temporal | With Temporal |
|--------|-------------------|---------------|
| **State** | In-memory, lost on restart | Durable in Temporal history |
| **Retries** | Manual or none | Activity retries with backoff (OpenAI rate limits, timeouts) |
| **Multi-step flows** | Your code + Map | Workflow = cancel steps; signals = user "yes"/"no" |
| **Observability** | Logs only | Workflow history, replay, Temporal UI |
| **Scaling** | One process does everything | Workers run separately; API only starts workflows and queries results |

## How It Would Fit

### 1. One workflow per conversation (or per “session”)

- **Workflow ID** = `conversationId` (or a dedicated `conversationId` + session).
- The workflow encodes: “we’re in cancel flow at step 2” or “we’re in pricing flow” or “general chat.”

### 2. Activities (things that do I/O or external calls)

- **DetectIntent** – same logic as `intentRouter.ts` (input: message → output: cancel | pricing | yes | no | general).
- **GetCannedResponse** – return step text for cancel/pricing (no OpenAI).
- **CallOpenAI** – call your existing `getChatResponse(message)` with retry/backoff.
- **LoadConversationState** / **SaveConversationState** – optional if you move state into DB; otherwise Temporal workflow state is the source of truth.

### 3. Workflow logic (orchestration)

- **Single workflow** that:
  - Receives **messages** (as signals or as input).
  - Calls **DetectIntent** activity.
  - If **cancel**: run activity to get step N text; **wait for a signal** (user replied “yes” or “no”); if “no”, N+1 and repeat; if “yes”, clear flow and optionally ask “anything else?”.
  - If **pricing**: run activity to get pricing text; wait for signal (“yes”/“no”); same idea.
  - If **general**: run **CallOpenAI** activity (with retries), return reply.

So Temporal **orchestrates** the same steps you already have; it doesn’t change the product, it makes execution durable and retriable.

### 4. API layer (Express)

- **Option A – synchronous feel (current UX)**  
  - Start workflow (or get existing by `conversationId`).  
  - Send current message as **signal**.  
  - **Query** workflow for “last reply” or wait for workflow to complete this turn (e.g. with a “reply” channel or promise).  
  - Return that reply in the HTTP response.  
  - User still gets one request → one response.

- **Option B – async**  
  - Request only starts workflow / sends signal; response is “received.”  
  - Client polls or uses another channel (e.g. WebSocket, SSE) for the reply.  
  - More moving parts; only needed if you want “fire and forget” or very long-running steps.

For your current widget, **Option A** keeps the same “send message → get reply” behavior.

## Sketch: Workflow + Activities

```ts
// workflows/chatWorkflow.ts (Temporal workflow - runs in Worker)
import { proxyActivities, defineQuery, setHandler, condition } from '@temporalio/workflow';

const { detectIntent, getCannedResponse, callOpenAI } = proxyActivities({
  startToCloseTimeout: '30s',
  retry: { maximumAttempts: 3, backoffCoefficient: 2 },
});

export const getLastReplyQuery = defineQuery<string>('lastReply');

export async function chatWorkflow(input: { conversationId: string; message: string }): Promise<void> {
  let lastReply = '';
  let cancelStep = 1;
  let activeFlow: 'cancel' | 'pricing' | null = null;

  setHandler(getLastReplyQuery, () => lastReply);

  // First turn
  const intent = await detectIntent(input.message);
  if (intent === 'cancel') {
    activeFlow = 'cancel';
    lastReply = await getCannedResponse({ flow: 'cancel', step: 1 });
  } else if (intent === 'pricing') {
    activeFlow = 'pricing';
    lastReply = await getCannedResponse({ flow: 'pricing' });
  } else {
    lastReply = await callOpenAI(input.message);
  }

  // Wait for next user message (signal)
  // ... on signal: update lastReply, advance cancel step or clear flow, etc.
}
```

- **Activities**: `detectIntent`, `getCannedResponse`, `callOpenAI` wrap your existing `intentRouter`, `flowResponses`, and `getChatResponse`.
- **Query** `getLastReplyQuery` lets the API read the latest reply to send back in the HTTP response.
- **Signals** (not shown in full) would carry the next user message; the workflow would run the same logic again and update `lastReply`.

## Summary

- **Temporal** would be used to make **each conversation (or session) a durable workflow** that:
  - Runs your existing cancel/pricing/general logic as **activities**.
  - Keeps **state** (cancel step, active flow) inside the workflow instead of an in-memory Map.
  - **Retries** OpenAI and other activities.
  - Exposes the **last reply** via a **query** so the HTTP handler can return it and keep the current “one request → one response” UX.
- You don’t have to use Temporal to ship; it becomes useful when you care about durability, retries, and scaling workers separately from the API.
