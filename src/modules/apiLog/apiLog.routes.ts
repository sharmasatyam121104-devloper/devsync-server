// routes/apiLog.routes.ts

import express from "express";
import { getApiLogs } from "./apiLog.controller";
import { AuthMiddleware } from "../../middlewares/user.middleware";

const ApiLogRouter = express.Router();

// GET all logs (admin only)
ApiLogRouter.get("/", AuthMiddleware, getApiLogs);

export default ApiLogRouter;