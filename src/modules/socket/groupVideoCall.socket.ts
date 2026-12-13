import { Server } from "socket.io"

const userSocketMap = new Map<string, string>();

interface SocketUser {
    id: string;
    email: string;
    fullname: string;
    role: "USER" | "ADMIN";
}

const GroupVideoCallSocket = async (io: Server) => {

    io.on("connection", (socket) => {

        const getUser = () => socket.data?.user as SocketUser | undefined;

        // register the authenticated user's socket for signaling
        socket.on("register", () => {
            const user = getUser();
            if (!user) return;
            userSocketMap.set(user.id, socket.id);
        });

        socket.on("join-room", (roomId) => {
            const user = getUser();
            if (!user || !roomId) return;
            socket.join(roomId);
        });

        socket.on("offer", (payload) => {
            const user = getUser();
            if (!user) return;

            const targetSocketId = userSocketMap.get(payload.to);

            if (targetSocketId) {
                io.to(targetSocketId).emit("offer", {
                    offer: payload.offer,
                    from: user.id,
                    roomId: payload.roomId
                });
            }
        });

        socket.on("candidate", (payload) => {
            const user = getUser();
            if (!user) return;

            const targetSocketId = userSocketMap.get(payload.to);

            if (targetSocketId) {
                io.to(targetSocketId).emit("candidate", {
                    candidate: payload.candidate,
                    from: user.id
                });
            }
        });

        socket.on("answer", (payload) => {
            const user = getUser();
            if (!user) return;

            const targetSocketId = userSocketMap.get(payload.to);

            if (targetSocketId) {
                io.to(targetSocketId).emit("answer", {
                    answer: payload.answer,
                    from: user.id
                });
            }
        });

        socket.on("disconnect", () => {
            for (let [userId, sockId] of userSocketMap.entries()) {
                if (sockId === socket.id) {
                    userSocketMap.delete(userId);
                    break;
                }
            }
        });

    })
}

export default GroupVideoCallSocket
