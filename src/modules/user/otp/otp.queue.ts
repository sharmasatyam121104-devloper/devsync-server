import { Queue } from "bullmq";
import { redisConfig } from "../../../config/redis";

export const otpQueue = new Queue("otpQueue", {
  connection: redisConfig,
});

otpQueue.on("error", (err) => {
  console.error("otpQueue Redis error:", err.message);
});