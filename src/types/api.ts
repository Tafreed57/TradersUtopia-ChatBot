import { z } from 'zod';

// Request validation schema
export const ChatRequestSchema = z.object({
  message: z.string().min(1, 'Message is required').max(4000, 'Message too long'),
  conversationId: z.string().uuid().optional(),
});

// TypeScript types derived from schema
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export interface ChatResponse {
  reply: string;
}

export interface ErrorResponse {
  error: string;
  code?: string;
}
