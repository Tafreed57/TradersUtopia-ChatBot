/**
 * Chat Handler
 * 
 * Main router that handles:
 * 1. Workflow flows (cancel, pricing) - no OpenAI
 * 2. General questions - OpenAI with scoped prompt
 */

import { getState, setState, clearFlow, FlowType } from './workflowState.js';
import { detectIntent, Intent } from './intentRouter.js';
import {
  CANCEL_STEPS,
  CANCEL_SUCCESS,
  CANCEL_FINAL,
  PRICING_RESPONSE,
  PRICING_SUCCESS,
  OUT_OF_SCOPE_RESPONSE,
  GENERAL_HELP,
} from './flowResponses.js';
import { getChatResponse } from './openai.js';

export interface ChatResult {
  reply: string;
  flow?: FlowType;
  step?: number;
}

export async function handleChat(message: string, conversationId: string): Promise<ChatResult> {
  const state = getState(conversationId);
  const intent = detectIntent(message);

  console.log(`[Chat] conversationId: ${conversationId} | intent: ${intent} | activeFlow: ${state.activeFlow} | step: ${state.cancelStep}`);

  // If in active cancel flow, handle step progression
  if (state.activeFlow === 'cancel') {
    return handleCancelFlow(conversationId, intent, state.cancelStep);
  }

  // If in active pricing flow, handle confirmation
  if (state.activeFlow === 'pricing') {
    return handlePricingFlow(conversationId, intent);
  }

  // Not in a flow - check for new flow triggers
  if (intent === 'cancel') {
    setState(conversationId, { activeFlow: 'cancel', cancelStep: 1 });
    return {
      reply: CANCEL_STEPS[1],
      flow: 'cancel',
      step: 1,
    };
  }

  if (intent === 'pricing') {
    setState(conversationId, { activeFlow: 'pricing' });
    return {
      reply: PRICING_RESPONSE,
      flow: 'pricing',
    };
  }

  // General message - use OpenAI with scoped prompt
  return handleGeneralQuestion(message, conversationId);
}

function handleCancelFlow(conversationId: string, intent: Intent, currentStep: number): ChatResult {
  // User confirmed it worked
  if (intent === 'yes_confirm') {
    clearFlow(conversationId);
    return {
      reply: CANCEL_SUCCESS,
      flow: null,
    };
  }

  // User said it didn't work - advance to next step
  if (intent === 'no_confirm') {
    const nextStep = currentStep + 1;
    
    if (nextStep > 4) {
      // All steps exhausted
      clearFlow(conversationId);
      return {
        reply: CANCEL_FINAL,
        flow: null,
      };
    }

    setState(conversationId, { cancelStep: nextStep });
    return {
      reply: CANCEL_STEPS[nextStep],
      flow: 'cancel',
      step: nextStep,
    };
  }

  // User asked something else while in cancel flow
  // Check if they want to switch to pricing
  if (intent === 'pricing') {
    setState(conversationId, { activeFlow: 'pricing', cancelStep: 1 });
    return {
      reply: PRICING_RESPONSE,
      flow: 'pricing',
    };
  }

  // User asked a new cancel-related question - restart flow
  if (intent === 'cancel') {
    setState(conversationId, { cancelStep: 1 });
    return {
      reply: CANCEL_STEPS[1],
      flow: 'cancel',
      step: 1,
    };
  }

  // Unclear response - repeat current step with clarification
  return {
    reply: `I'm helping you cancel your subscription.\n\n${CANCEL_STEPS[currentStep]}\n\n(Reply "yes" if it worked, or "no" to try the next option)`,
    flow: 'cancel',
    step: currentStep,
  };
}

function handlePricingFlow(conversationId: string, intent: Intent): ChatResult {
  // User confirmed they viewed pricing
  if (intent === 'yes_confirm') {
    clearFlow(conversationId);
    return {
      reply: PRICING_SUCCESS,
      flow: null,
    };
  }

  // User said no - offer alternative
  if (intent === 'no_confirm') {
    clearFlow(conversationId);
    return {
      reply: `If you're having trouble viewing the pricing page, try this direct link:\n\nhttps://tradersutopia.com/pricing\n\nCurrent offer: $149.99/month (regularly $199). Cancel anytime.\n\nIs there anything specific about pricing you'd like to know?`,
      flow: null,
    };
  }

  // Check if they want to switch to cancel
  if (intent === 'cancel') {
    setState(conversationId, { activeFlow: 'cancel', cancelStep: 1 });
    return {
      reply: CANCEL_STEPS[1],
      flow: 'cancel',
      step: 1,
    };
  }

  // Unclear - remind them
  return {
    reply: `${PRICING_RESPONSE}\n\n(Reply "yes" if you could view it, or ask me a specific question about pricing)`,
    flow: 'pricing',
  };
}

async function handleGeneralQuestion(message: string, conversationId: string): Promise<ChatResult> {
  // Check for common off-topic patterns before calling OpenAI
  const lower = message.toLowerCase();
  const offTopicPatterns = [
    'how many', 'what is a', 'tell me about', 'facts about',
    'who is', 'where is', 'when did', 'why do', 'can you tell me',
    'what are', 'explain', 'describe'
  ];
  
  const tradersUtopiaKeywords = [
    'traders', 'utopia', 'tradersutopia', 'subscription', 'member',
    'alert', 'trade', 'trading', 'price', 'cost', 'cancel', 'sign',
    'login', 'account', 'class', 'session', 'discord', 'course',
    'included', 'offer', 'feature', 'schedule'
  ];

  // If message looks off-topic (has off-topic pattern but no TradersUtopia keywords)
  const hasOffTopicPattern = offTopicPatterns.some(p => lower.includes(p));
  const hasTUKeyword = tradersUtopiaKeywords.some(k => lower.includes(k));
  
  if (hasOffTopicPattern && !hasTUKeyword) {
    return {
      reply: OUT_OF_SCOPE_RESPONSE,
      flow: null,
    };
  }

  // Call OpenAI with scoped prompt
  try {
    const reply = await getChatResponse(message);
    return {
      reply,
      flow: null,
    };
  } catch (error) {
    console.error('OpenAI error in general question:', error);
    // Fallback to general help if OpenAI fails
    return {
      reply: GENERAL_HELP,
      flow: null,
    };
  }
}
