// controllers/apiLog.controller.ts

import { Response } from "express";
import * as apiLogService from "./apiLog.service"
import { SessionInterface } from "../user/user.interface";

export const getApiLogs = async (req: SessionInterface, res: Response) => {
  try {
    if (req.session?.role !== "ADMIN") {
      return res.status(403).json({ success: false, message: "Unauthorized Access" });
    }

    const data = await apiLogService.getLogs(req.query);

    res.status(200).json({
      success: true,
      logs: data.logs,           
      pagination: data.pagination, 
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch logs",
    });
  }
};