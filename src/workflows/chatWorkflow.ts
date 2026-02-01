/**
 * Chat Workflow Abstraction
 * 
 * This module provides a workflow abstraction for chat processing.
 * Currently runs synchronously, but designed to be replaced with
 * Temporal workflow when ready.
 * 
 * TEMPORAL MIGRATION GUIDE:
 * 1. Install @temporalio/client and @temporalio/worker
 * 2. Replace executeChatWorkflow() with Temporal client.workflow.execute()
 * 3. Move getChatResponse() to activities
 * 4. Add workflow definition with retry policies
 */

import { getChatResponse } from '../services/openai.js';

export interface ChatWorkflowInput {
  message: string;
  conversationId?: string;
  userId?: string;  // For future user tracking
}

export interface ChatWorkflowOutput {
  reply: string;
  workflowId: string;
  timestamp: string;
}

/**
 * Execute the chat workflow.
 * 
 * Current: Direct execution (synchronous)
 * Future: Temporal workflow execution (durable, retryable)
 */
export async function executeChatWorkflow(input: ChatWorkflowInput): Promise<ChatWorkflowOutput> {
  const workflowId = generateWorkflowId();
  const timestamp = new Date().toISOString();

  console.log(`[Workflow ${workflowId}] Starting chat workflow`);

  // Current implementation: direct call
  // Temporal implementation would be:
  // const handle = await temporalClient.workflow.start(chatWorkflow, {
  //   taskQueue: 'chat-tasks',
  //   workflowId,
  //   args: [input],
  // });
  // return await handle.result();

  const reply = await getChatResponse(input.message);

  console.log(`[Workflow ${workflowId}] Completed`);

  return {
    reply,
    workflowId,
    timestamp,
  };
}

/**
 * Generate a unique workflow ID.
 * Uses timestamp + random suffix for simplicity.
 */
function generateWorkflowId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `chat-${timestamp}-${random}`;
}

/**
 * TEMPORAL ACTIVITIES (for future use)
 * 
 * When migrating to Temporal, extract these as activities:
 * 
 * export async function sendToOpenAI(message: string): Promise<string> {
 *   return getChatResponse(message);
 * }
 * 
 * export async function logConversation(workflowId: string, input: ChatWorkflowInput, output: string): Promise<void> {
 *   // Store in database
 * }
 */
