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

if (!redisUrl) {
  log.error("REDIS_URL is missing. Redis features (queues) will be unavailable.");
}

const buildRedisConfig = (url?: string) => {
  if (!url) {
    return { host: "127.0.0.1", port: 6379, maxRetriesPerRequest: null };
  }

  try {
    const parsed = new URL(url);

    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 6379,
      username: parsed.username || undefined,
      password: parsed.password || undefined,
      tls: parsed.protocol === "rediss:" ? {} : undefined,
      maxRetriesPerRequest: null,
    };
  } catch {
    log.error("Invalid REDIS_URL. Falling back to localhost.");
    return { host: "127.0.0.1", port: 6379, maxRetriesPerRequest: null };
  }
};

// Single connection string (REDIS_URL) parsed into BullMQ/ioredis options.
// redis:// = plain TCP, rediss:// = TCP with TLS.
export const redisConfig = buildRedisConfig(redisUrl);

let redisClient: ReturnType<typeof createClient> | null = null;
let connecting = false;

if (redisUrl) {
  redisClient = createClient({
    url: redisUrl,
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
