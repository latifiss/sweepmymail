import dotenv from "dotenv";
dotenv.config({ override: process.env.NODE_ENV !== "production" });

function parsePositiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseBoolean(value: string | undefined, fallback: boolean) {
  if (value === undefined) return fallback;
  return value.toLowerCase() === "true";
}

const frontendUrl = process.env.FRONTEND_URL || "https://www.mymagicmail.app";

export const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: process.env.PORT || "3000",
  SUPABASE_URL: process.env.SUPABASE_URL || "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  DATABASE_URL: process.env.DATABASE_URL || "",
  DATABASE_POOL_MAX: parsePositiveInt(process.env.DATABASE_POOL_MAX, 20),
  DATABASE_IDLE_TIMEOUT_MS: parsePositiveInt(process.env.DATABASE_IDLE_TIMEOUT_MS, 30000),
  DATABASE_CONNECTION_TIMEOUT_MS: parsePositiveInt(process.env.DATABASE_CONNECTION_TIMEOUT_MS, 10000),
  DATABASE_SSL: parseBoolean(process.env.DATABASE_SSL, true),
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || "http://localhost:7000",
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || "",
  AUTH_TRUSTED_ORIGINS: (process.env.AUTH_TRUSTED_ORIGINS || frontendUrl)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || "",
  JWT_SECRET: process.env.JWT_SECRET || "",
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY?.trim() || "",
  AGENT_MODEL: process.env.AGENT_MODEL || "cohere/north-mini-code:free",
  AGENT_FALLBACK_MODELS: (process.env.AGENT_FALLBACK_MODELS || "openrouter/free")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean),
  PADDLE_API_KEY: process.env.PADDLE_API_KEY || "",
  PADDLE_WEBHOOK_SECRET: process.env.PADDLE_WEBHOOK_SECRET || "",
  PADDLE_ENVIRONMENT: process.env.PADDLE_ENVIRONMENT === "production" ? "production" : "sandbox",
  PADDLE_API_BASE_URL: process.env.PADDLE_ENVIRONMENT === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com",
  PADDLE_PRICE_ID_STARTER: process.env.PADDLE_PRICE_ID_STARTER || "",
  PADDLE_PRICE_ID_GROWTH: process.env.PADDLE_PRICE_ID_GROWTH || "",
  PADDLE_PRICE_ID_PRO: process.env.PADDLE_PRICE_ID_PRO || "",
  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || "",
  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: process.env.SMTP_PORT || "587",
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: process.env.SMTP_PASS || "",
  REDIS_URL: process.env.REDIS_URL || "redis://localhost:6379",
  FRONTEND_URL: frontendUrl,
  AGENT_REQUESTS_PER_MINUTE: parsePositiveInt(process.env.AGENT_REQUESTS_PER_MINUTE, 20),
  AGENT_REQUESTS_PER_DAY: parsePositiveInt(process.env.AGENT_REQUESTS_PER_DAY, 200),
  AGENT_DAILY_TOKEN_LIMIT: parsePositiveInt(process.env.AGENT_DAILY_TOKEN_LIMIT, 1000000),
  AGENT_MAX_MESSAGES: parsePositiveInt(process.env.AGENT_MAX_MESSAGES, 100),
  AGENT_MAX_MESSAGE_BYTES: parsePositiveInt(process.env.AGENT_MAX_MESSAGE_BYTES, 200000),
};
