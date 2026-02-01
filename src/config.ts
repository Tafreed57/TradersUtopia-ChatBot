import { config as dotenvConfig } from 'dotenv';
import { z } from 'zod';
import { resolve } from 'path';

// Load .env file - explicitly specify path for dotenv v17+
dotenvConfig({ path: resolve(process.cwd(), '.env') });

// Environment validation schema
const envSchema = z.object({
  // Required
  OPENAI_API_KEY: z.string().min(1, 'OPENAI_API_KEY is required'),

  // Optional with defaults
  PORT: z.string().default('3000').transform(Number),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  
  // CORS: "*" allows all in dev, empty string or unset = locked in prod
  ALLOWED_ORIGINS: z.string().default(''),
  
  // OpenAI configuration
  OPENAI_MODEL: z.string().default('gpt-4o'),
  OPENAI_TIMEOUT_MS: z.string().default('30000').transform(Number),
  OPENAI_MAX_TOKENS: z.string().default('1000').transform(Number),

  // Rate limiting
  RATE_LIMIT_WINDOW_MS: z.string().default('600000').transform(Number), // 10 minutes
  RATE_LIMIT_MAX: z.string().default('30').transform(Number), // 30 requests per window

  // Concurrency control
  MAX_CONCURRENT_REQUESTS: z.string().default('20').transform(Number),
});

// Parse and validate environment
function loadConfig() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('❌ Invalid environment configuration:');
    for (const error of parsed.error.errors) {
      console.error(`   ${error.path.join('.')}: ${error.message}`);
    }
    process.exit(1);
  }

  return parsed.data;
}

// Export validated config
export const config = loadConfig();

// Derived helpers
export const isDev = config.NODE_ENV === 'development';
export const isProd = config.NODE_ENV === 'production';

// CORS mode for logging
export type CorsMode = 'wildcard' | 'whitelist' | 'locked';

// Parse allowed origins for CORS with production safety
export function getAllowedOrigins(): { mode: CorsMode; origins: string[] | '*' } {
  const origins = config.ALLOWED_ORIGINS.trim();
  
  // In development, empty or '*' means allow all
  if (isDev) {
    if (!origins || origins === '*') {
      return { mode: 'wildcard', origins: '*' };
    }
  }
  
  // In production, empty means locked (no CORS headers)
  if (isProd && !origins) {
    return { mode: 'locked', origins: [] };
  }
  
  // Wildcard explicitly set
  if (origins === '*') {
    return { mode: 'wildcard', origins: '*' };
  }
  
  // Parse comma-separated list
  const parsed = origins.split(',').map(o => o.trim()).filter(Boolean);
  return { mode: 'whitelist', origins: parsed };
}

// App version (from package.json)
export const APP_VERSION = '1.0.0';
