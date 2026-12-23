import { Queue } from "bullmq";
import { redisConfig } from "../../../config/redis";

export const otpQueue = new Queue("otpQueue", {
  connection: redisConfig,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: true,
    removeOnFail: { count: 20, age: 60 * 60 },
  },
});

otpQueue.on("error", (err) => {
  console.error("otpQueue Redis error:", err.message);
});