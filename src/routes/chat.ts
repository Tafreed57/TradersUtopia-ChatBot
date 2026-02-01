import { Router, Request, Response, NextFunction } from 'express';
import { ChatRequestSchema } from '../types/api.js';
import { handleChat } from '../services/chatHandler.js';

const router = Router();

// Generate a default conversation ID if not provided
function generateConversationId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();
  const timestamp = new Date().toISOString();
  
  try {
    // Validate request body
    const { message, conversationId: providedId } = ChatRequestSchema.parse(req.body);
    const conversationId = providedId || generateConversationId();

    console.log(`[${timestamp}] Chat request | conversationId: ${conversationId} | message: "${message.substring(0, 50)}${message.length > 50 ? '...' : ''}"`);

    // Handle chat with workflow routing
    const result = await handleChat(message, conversationId);

    const duration = Date.now() - startTime;
    console.log(`[${timestamp}] Chat response | flow: ${result.flow || 'none'} | duration: ${duration}ms | reply length: ${result.reply.length}`);

    // Return response (includes optional flow/step for debugging, widget can ignore)
    res.json({ 
      reply: result.reply,
      flow: result.flow,
      step: result.step,
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[${timestamp}] Chat error | duration: ${duration}ms`);
    next(error);
  }
});

export default router;
