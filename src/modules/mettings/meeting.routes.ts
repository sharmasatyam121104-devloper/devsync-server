import { Router } from "express";
import { createMeeting, getMeetings, getSingleMeeting, updateMeetingStatus } from "./meeting.controller";
import { AuthMiddleware } from "../../middlewares/user.middleware";

const MeetingRouter = Router()

MeetingRouter.post("/", AuthMiddleware, createMeeting);     
MeetingRouter.get("/", AuthMiddleware, getMeetings);  
MeetingRouter.get("/:meetingId", AuthMiddleware, getSingleMeeting);  
MeetingRouter.patch("/:meetingId/status", AuthMiddleware, updateMeetingStatus);

export default MeetingRouter