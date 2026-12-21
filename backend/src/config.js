export const PORT = Number(process.env.PORT) || 8080;
export const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
export const PROMPT_VERSION = 'v3';
export const MAX_INPUT_LENGTH = 12_000;
export const MAX_EXPLANATION_LENGTH = 20_000;
export const CACHE_TTL_SECONDS = 2_592_000; // 30 days
export const GROQ_TIMEOUT_MS = Number(process.env.GROQ_TIMEOUT_MS) || 8_000;
export const REDIS_TIMEOUT_MS = Number(process.env.REDIS_TIMEOUT_MS) || 2_000;
export const RATE_LIMIT_WINDOW_SECONDS = 60;
export const RATE_LIMIT_MAX_REQUESTS = Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 20;
export const MAX_LOCAL_RATE_ENTRIES = 5_000;
export const ALLOWED_SPATIAL_FLAGS = new Set(['sphere', 'cube', 'particles', 'none']);

export const ALLOWED_ORIGINS = (
  process.env.FRONTEND_ORIGIN || 'http://localhost:5500,http://127.0.0.1:5500'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const hasGroqKey = Boolean(process.env.GROQ_API_KEY);
export const hasRedisConfig = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
);
