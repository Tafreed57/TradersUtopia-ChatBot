import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ErrorResponse } from '../types/api.js';
import { OpenAIError } from '../services/openai.js';
import { isProd } from '../config.js';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response<ErrorResponse>,
  _next: NextFunction
): void {
  const timestamp = new Date().toISOString();
  
  // Zod validation errors
  if (err instanceof ZodError) {
    const message = err.errors.map(e => e.message).join(', ');
    console.error(`[${timestamp}] Validation error: ${message}`);
    res.status(400).json({
      error: message,
      code: 'VALIDATION_ERROR',
    });
    return;
  }

  // OpenAI custom errors
  if (err instanceof OpenAIError) {
    console.error(`[${timestamp}] OpenAI error: ${err.code} - ${err.message}`);
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
    return;
  }

  // Generic server error (don't leak internals)
  // Only log full stack trace in development
  if (isProd) {
    console.error(`[${timestamp}] Unhandled error: ${err.message}`);
  } else {
    console.error(`[${timestamp}] Unhandled error:`, err);
  }
  
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
