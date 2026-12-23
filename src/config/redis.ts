import dotenv from 'dotenv';
dotenv.config();


import chalk from "chalk";
import { createClient } from "redis";

const isDev = process.env.NODE_ENV === "development";

const log = {
  error: (msg: string) =>
    isDev
      ? console.error(chalk.bgRed.white.bold(" ERROR "), chalk.red(msg))
      : console.error(msg),

  success: (msg: string) =>
    isDev
      ? console.log(chalk.bgGreen.white.bold(" SUCCESS "), chalk.green(msg))
      : console.log(msg),

  info: (msg: string) =>
    isDev
      ? console.log(chalk.bgBlue.white.bold(" INFO "), chalk.blue(msg))
      : console.log(msg),
};

const redisUrl = process.env.REDIS_URL;
const redisHost = process.env.REDIS_HOST;
const redisPort = process.env.REDIS_PORT ? Number(process.env.REDIS_PORT) : undefined;
const redisUsername = process.env.REDIS_USERNAME;
const redisPassword = process.env.REDIS_PASSWORD;
const redisTls = process.env.REDIS_TLS === "true";

const hasRedisConfig = Boolean(redisUrl || redisHost);

if (!hasRedisConfig) {
  log.error("Redis config missing. Set REDIS_URL or REDIS_HOST/REDIS_PORT/REDIS_PASSWORD. Queues will be unavailable.");
}

const buildRedisConfig = () => {
  if (redisUrl) {
    try {
      const parsed = new URL(redisUrl);
      return {
        host: parsed.hostname,
        port: Number(parsed.port) || 6379,
        username: decodeURIComponent(parsed.username || "") || undefined,
        password: decodeURIComponent(parsed.password || "") || undefined,
        tls: parsed.protocol === "rediss:" ? {} : undefined,
        maxRetriesPerRequest: null as null,
      };
    } catch {
      log.error("Invalid REDIS_URL. Falling back to REDIS_HOST/REDIS_PORT.");
    }
  }

  if (redisHost) {
    return {
      host: redisHost,
      port: redisPort || 6379,
      username: redisUsername || undefined,
      password: redisPassword || undefined,
      tls: redisTls ? {} : undefined,
      maxRetriesPerRequest: null as null,
    };
  }

  return { host: "127.0.0.1", port: 6379, maxRetriesPerRequest: null as null };
};

const buildRedisUrl = () => {
  if (redisUrl) return redisUrl;
  if (!redisHost) return undefined;
  const auth = redisPassword
    ? `${encodeURIComponent(redisUsername || "default")}:${encodeURIComponent(redisPassword)}@`
    : "";
  const scheme = redisTls ? "rediss" : "redis";
  return `${scheme}://${auth}${redisHost}:${redisPort || 6379}`;
};

// Shared BullMQ/ioredis connection config (works with Redis Cloud rediss:// or host/port/password).
export const redisConfig = buildRedisConfig();

let redisClient: ReturnType<typeof createClient> | null = null;
let connecting = false;
const resolvedRedisUrl = buildRedisUrl();

if (resolvedRedisUrl) {
  redisClient = createClient({
    url: resolvedRedisUrl,
    socket: {
      connectTimeout: 10000,
      reconnectStrategy: (retries) => Math.min(retries * 200, 3000),
    },
  });

  redisClient.on("error", (err) => log.error(`Redis Error: ${err.message}`));
  redisClient.on("reconnecting", () => log.info("Redis reconnecting..."));
  redisClient.on("ready", () => log.success("Redis Connected"));
}

export const connectRedis = async () => {
  if (!redisClient) {
    log.info("Running app without Redis...");
    return;
  }

  if (connecting) return;
  connecting = true;

  try {
    await redisClient.connect();
  } catch (error) {
    log.error(
      `Failed to connect Redis: ${error instanceof Error ? error.message : String(error)}`
    );
    log.info("Running app without Redis...");
  } finally {
    connecting = false;
  }
};

export default redisClient;
