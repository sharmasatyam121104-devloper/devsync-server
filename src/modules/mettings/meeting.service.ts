import MeetingModel from "./meeting.model";
import ProjectModel from "../project/project.model";
import { tryError } from "../../utils/serverErrorhandler";
import { addMeetingReminderJob } from "./meeting.job";

const isProjectLead = (project: any, userId: string) => {
  return !!project?.members?.some(
    (member: any) => member.userId?.toString() === userId && member.role === "LEAD"
  );
};

export const createMeeting = async (id: string, role: string, body: any) => {
  const { projectId, title, description, dateTime, meetingLink } = body;

  const meetingTime = new Date(dateTime);
  const now = new Date();

  // 1. Past date check
  if (meetingTime <= now) {
    throw tryError("Meeting time must be in the future", 400);
  }

  // 2. Project check
  const project = await ProjectModel.findById(projectId);
  if (!project) throw tryError("Project not found", 404);

  if (project.status !== "ACTIVE") {
    throw tryError("Project is not active", 403);
  }

  // 3. Member check
  const member = project.members.find(
    (m: any) => m.userId.toString() === id
  );

  if (!member) throw tryError("Not a project member", 403);

  if (member.role !== "LEAD") {
    throw tryError("Only LEAD can create meeting", 403);
  }

  //  4. Conflict check (±1 hour)
  const start = new Date(meetingTime.getTime() - 60 * 60 * 1000);
  const end = new Date(meetingTime.getTime() + 60 * 60 * 1000);

  const existingMeeting = await MeetingModel.findOne({
    projectId,
    dateTime: {
      $gte: start,
      $lte: end,
    },
  });

  if (existingMeeting) {
    throw tryError(
      "Another meeting exists within 1 hour of this time",
      400
    );
  }

  // 5. Participants snapshot
  const participants = project.members.map((m: any) => m.userId);

  // 6. Create meeting
  const meeting = await MeetingModel.create({
    title,
    description,
    projectId,
    createdBy: id,
    participants,
    dateTime
  });

  // 7. Add queue job
  await addMeetingReminderJob(
    meeting._id.toString(),
    dateTime
  );

  return {
    success: true,
    meeting,
  };
};


export const getMeetings = async (id: string, role: string) => {
  const now = new Date();
  const recentWindow = new Date(now.getTime() - 2 * 60 * 60 * 1000);

  const meetings = await MeetingModel.find({
    participants: id,
    dateTime: { $gte: recentWindow },
  })
    .populate("projectId", "members")
    .sort({ dateTime: 1 });

  const formattedMeetings = meetings.map((meeting) => {
    const canManage =
      role === "ADMIN" ||
      meeting.createdBy?.toString() === id ||
      isProjectLead(meeting.projectId, id);

    const isFinished =
      meeting.status === "CANCELLED" || meeting.status === "COMPLETED";

    const joinEnabled = meeting.joinEnabled && !isFinished;

    return {
      _id: meeting._id,
      title: meeting.title,
      description: meeting.description,
      dateTime: meeting.dateTime,
      status: meeting.status,
      createdBy: meeting.createdBy,
      canManage,
      joinEnabled,
      meetingLink: joinEnabled ? meeting.meetingLink : null,
    };
  });

  return {
    success: true,
    meetings: formattedMeetings,
  };
};

export const getSingleMeeting = async (id: string, role: string, meetingId: string) => {
  const meeting = await MeetingModel.findById(meetingId)
    .populate("participants", "fullname email")
    .populate("projectId", "projectName members")

  if(!meeting){
    throw tryError("Meeting not found", 404)
  }

  const requesterId = id.toString()

  const isParticipant = meeting.participants.some((participant: any) => {
    const participantId = participant?._id
      ? participant._id.toString()
      : participant?.toString()
    return participantId === requesterId
  })

  const isCreator = meeting.createdBy?.toString() === requesterId
  const isLead = isProjectLead(meeting.projectId, requesterId)
  const canManage = role === "ADMIN" || isCreator || isLead

  if (role !== "ADMIN" && !isParticipant && !isCreator && !isLead) {
    throw tryError("You are not a participant of this meeting", 403)
  }

  return {
    ...meeting.toObject(),
    canManage,
  }
}

export const updateMeetingStatus = async (
  id: string,
  role: string,
  meetingId: string,
  status: string
) => {
  if (status !== "CANCELLED" && status !== "COMPLETED") {
    throw tryError("Status must be CANCELLED or COMPLETED", 400)
  }

  const meeting = await MeetingModel.findById(meetingId).populate("projectId", "members")
  if (!meeting) {
    throw tryError("Meeting not found", 404)
  }

  const requesterId = id.toString()
  const isHost = meeting.createdBy?.toString() === requesterId
  const isLead = isProjectLead(meeting.projectId, requesterId)

  if (role !== "ADMIN" && !isHost && !isLead) {
    throw tryError("Only the host or project lead can update this meeting", 403)
  }

  if (meeting.status === "COMPLETED" && status === "CANCELLED") {
    throw tryError("Completed meeting cannot be cancelled", 400)
  }

  if (status === "COMPLETED") {
    if (meeting.status === "CANCELLED") {
      throw tryError("Cancelled meeting cannot be completed", 400)
    }
    if (new Date(meeting.dateTime).getTime() > Date.now()) {
      throw tryError("Meeting has not started yet", 400)
    }
  }

  meeting.status = status
  meeting.joinEnabled = false
  await meeting.save()

  return { success: true, status: meeting.status }
};
