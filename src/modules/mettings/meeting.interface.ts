import { Types } from "mongoose";

export interface IMeeting {
  title: string;
  description?: string;

  projectId: Types.ObjectId;
  createdBy: Types.ObjectId;

  participants: string[];

  dateTime: Date;

  joinEnabled: boolean; 
  notified: boolean; 

  status: "UPCOMING" | "ONGOING" | "COMPLETED" | "CANCELLED";

  createdAt?: Date;
  updatedAt?: Date;
}