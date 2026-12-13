import { Server, Socket } from "socket.io";
import ProjectModel from "../project/project.model";

interface GroupMessagePayload {
    projectId: string;
    message: string;
    sender: {
        id: string;
        fullname: string;
    };
}

interface SocketUser {
    id: string;
    email: string;
    fullname: string;
    role: "USER" | "ADMIN";
}

const GroupChatSocket = (io: Server) => {
    io.on("connection", (socket: Socket) => {
        const getUser = () => socket.data?.user as SocketUser | undefined;

        // join a project chat room (members only)
        socket.on("join_group_chat", async (projectId: string) => {
            const user = getUser();
            if (!user || !projectId) return;

            try {
                const project = await ProjectModel.findById(projectId);
                if (!project) return;

                const memberIds = project.members.map((member: any) =>
                    member.userId.toString()
                );

                if (!memberIds.includes(user.id.toString())) return;

                socket.join(projectId);
            } catch (error) {
                console.error("Join group chat error:", error);
            }
        });

        // send a group message
        socket.on("send_group_message", (payload: GroupMessagePayload) => {
            try {
                const user = getUser();
                if (!user || !payload?.projectId || !payload?.message?.trim()) return;

                // must have joined the project room first
                if (!socket.rooms.has(payload.projectId)) return;

                const messageData = {
                    sender: { id: user.id, fullname: user.fullname },
                    message: payload.message,
                    createdAt: new Date(),
                };

                io.to(payload.projectId).emit("receive_group_message", messageData);
            }
            catch (error) {
                console.error("Group chat error:", error);
            }
        });
    });
};

export default GroupChatSocket;
