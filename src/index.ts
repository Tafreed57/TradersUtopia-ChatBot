import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config, getAllowedOrigins, APP_VERSION, isProd, CorsMode } from './config.js';
import chatRouter from './routes/chat.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();
const startTime = Date.now();

// Track concurrent requests for /chat
let concurrentRequests = 0;

// Security headers
app.use(helmet({
  contentSecurityPolicy: false, // Allow embedding
  crossOriginEmbedderPolicy: false,
}));

// CORS middleware with production-safe defaults
app.use((req, res, next) => {
  const { mode, origins } = getAllowedOrigins();
  const origin = req.headers.origin;

  // Locked mode: no CORS headers (blocks cross-origin)
  if (mode === 'locked') {
    // No Access-Control headers = browser blocks cross-origin requests
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
    return;
  }

  // Wildcard mode
  if (mode === 'wildcard') {
    res.header('Access-Control-Allow-Origin', '*');
  } 
  // Whitelist mode
  else if (origin && Array.isArray(origins) && origins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Vary', 'Origin');
  }

  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Body parsing with size limit to prevent abuse
app.use(express.json({ limit: '50kb' }));

// Rate limiting for /chat endpoint only
const chatRateLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  max: config.RATE_LIMIT_MAX,
  message: { error: 'Too many requests. Please try again later.', code: 'RATE_LIMIT_LOCAL' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  skip: (_req) => !isProd, // Only rate limit in production
});

// Concurrent request limiter middleware
function concurrencyLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (concurrentRequests >= config.MAX_CONCURRENT_REQUESTS) {
    res.status(503).json({ 
      error: 'Server is busy. Please try again in a moment.', 
      code: 'BUSY_TRY_AGAIN' 
    });
    return;
  }
  
  concurrentRequests++;
  
  res.on('finish', () => {
    concurrentRequests--;
  });
  
  res.on('close', () => {
    concurrentRequests--;
  });
  
  next();
}

// Health check with useful diagnostics
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: APP_VERSION,
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    timestamp: new Date().toISOString(),
  });
});

// Chat route with rate limiting and concurrency control
app.use('/chat', chatRateLimiter, concurrencyLimiter, chatRouter);

// Global error handler (must be last)
app.use(errorHandler);

// Get CORS mode description for logging
function getCorsDescription(mode: CorsMode, origins: string[] | '*'): string {
  switch (mode) {
    case 'wildcard':
      return 'OPEN (all origins) ⚠️';
    case 'whitelist':
      return `whitelist: ${Array.isArray(origins) ? origins.join(', ') : origins}`;
    case 'locked':
      return 'LOCKED (no cross-origin) 🔒';
  }
}

// Start server
app.listen(config.PORT, () => {
  const { mode, origins } = getAllowedOrigins();
  
  console.log(`\n[${new Date().toISOString()}] TradersUtopia Chat Service Started`);
  console.log(`${'─'.repeat(50)}`);
  console.log(`  Environment:     ${config.NODE_ENV}`);
  console.log(`  Port:            ${config.PORT}`);
  console.log(`  Model:           ${config.OPENAI_MODEL}`);
  console.log(`  CORS:            ${getCorsDescription(mode, origins)}`);
  console.log(`  Rate Limit:      ${config.RATE_LIMIT_MAX} req / ${config.RATE_LIMIT_WINDOW_MS / 1000}s per IP`);
  console.log(`  Max Concurrent:  ${config.MAX_CONCURRENT_REQUESTS}`);
  console.log(`${'─'.repeat(50)}`);
  console.log(`  Health: http://localhost:${config.PORT}/health`);
  console.log(`  Chat:   POST http://localhost:${config.PORT}/chat`);
  console.log('');
});
