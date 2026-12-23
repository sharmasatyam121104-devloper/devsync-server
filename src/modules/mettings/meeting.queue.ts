import { Queue } from "bullmq";
import { redisConfig } from "../../config/redis";

export const meetingQueue = new Queue("meetingQueue", {
  connection: redisConfig,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: true,
    removeOnFail: { count: 50, age: 6 * 60 * 60 },
  },
});

meetingQueue.on("error", (err) => {
  console.error("meetingQueue Redis error:", err.message);
});