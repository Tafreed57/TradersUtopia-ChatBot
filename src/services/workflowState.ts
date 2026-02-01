/**
 * Workflow State Manager
 * 
 * Manages per-conversation workflow state for cancel/pricing flows.
 * Uses in-memory Map (replace with Redis for production scaling).
 */

export type FlowType = 'cancel' | 'pricing' | null;

export interface ConversationState {
  activeFlow: FlowType;
  cancelStep: number; // 1-4 for cancel flow
  lastUpdated: number;
}

// In-memory state store (per-instance, not shared across containers)
const stateStore = new Map<string, ConversationState>();

// Auto-cleanup old conversations after 1 hour
const CONVERSATION_TTL_MS = 60 * 60 * 1000;

export function getState(conversationId: string): ConversationState {
  const state = stateStore.get(conversationId);
  if (state) {
    return state;
  }
  // Default state
  return {
    activeFlow: null,
    cancelStep: 1,
    lastUpdated: Date.now(),
  };
}

export function setState(conversationId: string, state: Partial<ConversationState>): ConversationState {
  const current = getState(conversationId);
  const updated: ConversationState = {
    ...current,
    ...state,
    lastUpdated: Date.now(),
  };
  stateStore.set(conversationId, updated);
  return updated;
}

export function clearFlow(conversationId: string): void {
  const state = getState(conversationId);
  setState(conversationId, { activeFlow: null, cancelStep: 1 });
}

// Cleanup old conversations periodically
setInterval(() => {
  const now = Date.now();
  for (const [id, state] of stateStore.entries()) {
    if (now - state.lastUpdated > CONVERSATION_TTL_MS) {
      stateStore.delete(id);
    }
  }
}, 5 * 60 * 1000); // Run every 5 minutes
