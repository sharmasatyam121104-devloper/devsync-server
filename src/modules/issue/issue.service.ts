import { tryError } from "../../utils/serverErrorhandler"
import ProjectModel from "../project/project.model"
import { IssueModel } from "./issue.model"

export const createIssue = async (body: any, projectId: string, role: string, userId: string) => {
  if (role !== "USER") {
    throw tryError("Unauthorized Access", 403);
  }

  if (!projectId) {
    throw tryError("ProjectId required", 400);
  }

  const project = await ProjectModel.findById(projectId);

  if (!project) {
    throw tryError("Project not found", 404);
  }

  // Check if current user is member of this project
  const memberIds = project.members.map((member: any) =>
    member.userId.toString()
  );
  const isMember = memberIds.includes(userId);

  if (!isMember) {
    throw tryError(
      "You cannot create issue, you are not a member of this project!",
      403
    );
  }

  const { title, description, type, priority, assignedTo } = body;
  const createdBy = userId;

  // Check if assignedTo is a valid project member
  const isAssignedMember = memberIds.includes(assignedTo.toString());
  if (!isAssignedMember) {
    throw tryError(
      "You cannot assign issue to this member. He/She is not a member of this project!",
      403
    );
  }

  const payload = {
    projectId,
    title,
    description,
    type,
    priority: priority || "Medium",
    assignedTo,
    createdBy,
  };

  await IssueModel.create(payload);
  return { message: "Issue created successfully." };
};

export const getAllIssueOfUser = async(role: string, id: string)=>{
    if(role !== "USER"){
        throw tryError("Unauthorized Access",403)
    }

    const yourIssues = await IssueModel.find({$or:[{createdBy: id}, {assignedTo: id}]})
    .populate("projectId", "projectName")
    .populate("createdBy", "fullname email")
    .populate("assignedTo", "fullname email")
    .populate("comments.user", "fullname email")
    .sort({createdAt: -1})


    if(!yourIssues){
        throw tryError("Issues not found.",404)
    }
    return yourIssues
}

export const getAllActiveIssueOfUser = async(role: string, id: string)=>{
    if(role !== "USER"){
        throw tryError("Unauthorized Access",403)
    }

    const yourActiveIssues = await IssueModel.find({$or:[{createdBy: id}, {assignedTo: id}], status: { $in: ["Open", "In Progress"] }})
    .populate("projectId", "projectName")
    .populate("createdBy", "fullname email")
    .populate("assignedTo", "fullname email")
    .populate("comments.user", "fullname email")
    .sort({createdAt: -1})

    return yourActiveIssues
}

export const getAllColseIssueOfUser = async(role: string, id: string)=>{
    if(role !== "USER"){
        throw tryError("Unauthorized Access",403)
    }

    const yourCloseIssues = await IssueModel.find({$or:[{createdBy: id}, {assignedTo: id}], status: "Closed"})
    .populate("projectId", "projectName")
    .populate("createdBy", "fullname email")
    .populate("assignedTo", "fullname email")
    .populate("comments.user", "fullname email")
    .sort({createdAt: -1})

    
    return yourCloseIssues
}

export const updateStatusIssue = async(body: any, issueId: string, role: string, id: string)=>{
    if(role !== "USER"){
        throw tryError("Unauthorized Access",403)
    }

    if(!issueId){
        throw tryError("IssueId required",400)
    }

    const issue = await IssueModel.findById(issueId)

    if(!issue) {
        throw tryError("Issue not found",404)
    }

    if(issue.status === "Closed"){
        throw tryError("Issue already close, now you can't change the status.",400)
    }

    const status = body.status
    if(!status || !["In Progress", "Closed"].includes(status)) {
        throw tryError("Status must be either 'In Progress' or 'Closed'.",400)
    }

    // Only the assignee can change the status of an issue
    if(issue.assignedTo?.toString() !== id.toString()){
        throw tryError("You dont have access to change the status of issue.",403)
    }

    if(status === "In Progress"){
        await IssueModel.findByIdAndUpdate(issueId, {status})
        return {message: "Issue status update sucessfully"}
    }

    const closedAt = Date.now()
    await IssueModel.findByIdAndUpdate(issueId, {status, closedAt})
    return {message: "Issue status update sucessfully"}
}

export const createCommnetInIssue = async(body: any, issueId: string, role: string, id: string)=>{
    if(role !== "USER"){
        throw tryError("Unauthorized Access",403)
    }

    if(!issueId){
        throw tryError("IssueId required",400)
    }

    const issue = await IssueModel.findById(issueId)

    if(!issue) {
        throw tryError("Issue not found",404)
    }

    if(issue.status === "Closed"){
        throw tryError("Issue already close, now you can't change the status.",400)
    }

    // Check if user is the Assignee
    const isAssignee = issue.assignedTo?.toString() === id;

    // Check if user is the Project Lead
    const isLead = issue.createdBy?.toString() === id;

    // Agar dono mein se koi bhi nahi hai, toh block kar do
    if (!isAssignee && !isLead) {
        throw tryError("Only the Assignee or Project Lead can comment on this issue.", 403);
    }

    const comment = body.comment

    if(!comment){
        throw tryError("Comment is required",400)
    }

    const newComment = {
        user: id,
        comment: comment,
        timestamp: new Date()
    };

        await IssueModel.findByIdAndUpdate(
        issueId,
        { 
            $push: { comments: newComment }, 
            $set: { updatedAt: new Date() } 
        }
        )
    return {message: "Comment send successfully."}
};
