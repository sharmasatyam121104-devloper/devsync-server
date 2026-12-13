import { Server } from "socket.io";
import jwt, { JwtPayload } from "jsonwebtoken";
import server from "./app";
import corsConfig from "./utils/cors";
import GroupChatSocket from "./modules/socket/groupChat.socket";
import GroupVideoCallSocket from "./modules/socket/groupVideoCall.socket";

const io = new Server(server, { cors: corsConfig })

// Attach the authenticated user (from the accessToken cookie) to the socket.
// Unauthenticated sockets may connect but cannot join chats or signal calls.
io.use((socket, next) => {
    try {
        const rawCookie = socket.handshake.headers.cookie || "";

        const authToken = typeof socket.handshake.auth?.token === "string"
            ? socket.handshake.auth.token
            : undefined;

        const tokenCookie = rawCookie
            .split(";")
            .map((part) => part.trim())
            .find((part) => part.startsWith("accessToken="));

        const cookieToken = tokenCookie
            ? decodeURIComponent(tokenCookie.slice("accessToken=".length))
            : undefined;

        const token = authToken || cookieToken;

        if (token) {
            const payload = jwt.verify(token, process.env.AUTH_SECRET!) as JwtPayload;
            socket.data.user = {
                id: payload.id,
                email: payload.email,
                fullname: payload.fullname,
                role: payload.role,
            };
        }
    } catch {
        // invalid or expired token: leave the socket unauthenticated
    }

    next();
});

GroupChatSocket(io);
GroupVideoCallSocket(io)

export default io;
