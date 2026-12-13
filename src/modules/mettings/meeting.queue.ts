import { Queue } from "bullmq";
import { redisConfig } from "../../config/redis";

export const meetingQueue = new Queue("meetingQueue", {
  connection: redisConfig,
});

meetingQueue.on("error", (err) => {
  console.error("meetingQueue Redis error:", err.message);
});