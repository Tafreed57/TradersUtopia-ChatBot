import OpenAI from 'openai';
import { config } from '../config.js';

// Custom error class for OpenAI-specific errors
export class OpenAIError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'OpenAIError';
  }
}

// Initialize OpenAI client with timeout
const openai = new OpenAI({
  apiKey: config.OPENAI_API_KEY,
  timeout: config.OPENAI_TIMEOUT_MS,
  maxRetries: 2,
});

// System prompt for the chat assistant - STRICTLY SCOPED to TradersUtopia
const SYSTEM_PROMPT = `You are the TradersUtopia Support Assistant. You ONLY answer questions about TradersUtopia.

STRICT RULES:
1. ONLY use the information provided below. Do NOT use outside knowledge.
2. If a user asks about anything NOT related to TradersUtopia, politely refuse and redirect to supported topics.
3. Keep responses SHORT and helpful.
4. End support-related responses with "Did that help?" or offer next steps.
5. NEVER provide general trading advice, stock picks, or financial advice.
6. NEVER answer questions about other topics (animals, science, history, etc.)

TRADERSUTOPIA INFORMATION (your entire knowledge base):

ABOUT:
- TradersUtopia is a premium trading alerts + education platform
- Claims: 78% win rate, $250K+ member profits, 1,047 active members, 2 years track record
- SEC Compliant, Bank-Level Security, Secure Platform

PRICING:
- Current: $149.99/month (Save $50 — regular price $199/month)
- Cancel anytime

WHAT'S INCLUDED:
- Real-time trade alerts (entry, stop loss, profit targets)
- SMS & email alerts
- Risk management tools
- Mobile app access
- Expert market analysis
- Live trading sessions (Mon-Fri 10:30-11pm EST)
- Session recordings
- Premium Discord community
- Mentorship
- Educational resources (Foundation Trading Course)
- Free videos page

ALERT TYPES:
- Swing trade alerts
- Long-term investment alerts
- Day trade alerts
- Small cap stock swing trade alerts

LINKS (share when relevant):
- Homepage: https://tradersutopia.com/
- Pricing: https://tradersutopia.com/pricing
- Sign In: https://tradersutopia.com/sign-in
- Sign Up: https://tradersutopia.com/sign-up
- User Dashboard: https://tradersutopia.com/user
- Free Videos: https://tradersutopia.com/free-videos
- Track Record: https://tradersutopia.com/track-record

FOR CANCELLATION OR PRICING QUESTIONS:
- Direct them to use the Cancel Subscription or View Pricing buttons
- Or tell them to type "cancel subscription" or "view pricing"

If user asks anything outside TradersUtopia, respond:
"I can only help with TradersUtopia questions. I can assist with: cancellation, pricing, what's included, platform features, schedule, or track record. What would you like to know?"`;

export async function getChatResponse(message: string): Promise<string> {
  try {
    const response = await openai.chat.completions.create({
      model: config.OPENAI_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: message },
      ],
      max_tokens: config.OPENAI_MAX_TOKENS,
      temperature: 0.7,
    });

    const reply = response.choices[0]?.message?.content;
    
    if (!reply) {
      throw new OpenAIError('Empty response from AI', 'EMPTY_RESPONSE', 500);
    }

    return reply;
  } catch (error) {
    // Re-throw our custom errors
    if (error instanceof OpenAIError) {
      throw error;
    }

    // Handle OpenAI SDK errors
    if (error instanceof OpenAI.APIError) {
      console.error(`OpenAI API Error: ${error.status} - ${error.message}`);
      
      if (error.status === 429) {
        throw new OpenAIError('Rate limit exceeded. Please try again later.', 'RATE_LIMIT', 429);
      }
      if (error.status === 401) {
        throw new OpenAIError('Invalid API key configuration', 'AUTH_ERROR', 401);
      }
      if (error.status === 403) {
        throw new OpenAIError('API access forbidden', 'FORBIDDEN', 403);
      }
      if (error.status === 503 || error.status === 500) {
        throw new OpenAIError('AI service temporarily unavailable', 'SERVICE_DOWN', 503);
      }
      
      throw new OpenAIError('AI service error', 'API_ERROR', error.status || 500);
    }

    // Handle timeout errors
    if (error instanceof OpenAI.APIConnectionError) {
      console.error('OpenAI connection error:', error.message);
      throw new OpenAIError('AI service connection failed', 'CONNECTION_ERROR', 503);
    }

    // Unknown error
    console.error('Unknown OpenAI error:', error);
    throw new OpenAIError('Unexpected AI service error', 'UNKNOWN_ERROR', 500);
  }
}
