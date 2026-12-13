import { Server, Socket } from "socket.io"

interface SocketUser {
    id: string
    email: string
    fullname: string
    role: "USER" | "ADMIN"
}

interface RoomUser {
    socketId: string
    fullname: string
}

const MAX_USERS = 6
const rooms = new Map<string, Map<string, RoomUser>>()

const getUser = (socket: Socket) => socket.data?.user as SocketUser | undefined

const removeFromRoom = (io: Server, roomId: string, userId: string) => {
    const room = rooms.get(roomId)
    if (!room) return

    room.delete(userId)
    if (room.size === 0) rooms.delete(roomId)

    io.to(roomId).emit("video-user-left", { id: userId })
}

const GroupVideoCallSocket = (io: Server) => {

    io.on("connection", (socket) => {

        socket.on("join-video-room", (roomId: string) => {
            const user = getUser(socket)
            if (!user || !roomId) return

            let room = rooms.get(roomId)
            if (!room) {
                room = new Map()
                rooms.set(roomId, room)
            }

            room.delete(user.id)

            if (room.size >= MAX_USERS) {
                socket.emit("video-room-full")
                return
            }

            const existingUsers = Array.from(room.entries()).map(([id, member]) => ({
                id,
                fullname: member.fullname,
            }))

            room.set(user.id, { socketId: socket.id, fullname: user.fullname })
            socket.data.videoRoomId = roomId
            socket.join(roomId)

            socket.emit("video-room-users", existingUsers)
            socket.to(roomId).emit("video-user-joined", {
                id: user.id,
                fullname: user.fullname,
            })
        })

        socket.on("video-offer", (payload) => {
            const user = getUser(socket)
            const room = payload?.roomId ? rooms.get(payload.roomId) : undefined
            if (!user || !room || !room.has(user.id)) return

            const target = room.get(payload.to)
            if (!target) return

            io.to(target.socketId).emit("video-offer", {
                from: user.id,
                fromName: user.fullname,
                offer: payload.offer,
            })
        })

        socket.on("video-answer", (payload) => {
            const user = getUser(socket)
            const room = payload?.roomId ? rooms.get(payload.roomId) : undefined
            if (!user || !room || !room.has(user.id)) return

            const target = room.get(payload.to)
            if (!target) return

            io.to(target.socketId).emit("video-answer", {
                from: user.id,
                answer: payload.answer,
            })
        })

        socket.on("video-ice-candidate", (payload) => {
            const user = getUser(socket)
            const room = payload?.roomId ? rooms.get(payload.roomId) : undefined
            if (!user || !room || !room.has(user.id)) return

            const target = room.get(payload.to)
            if (!target) return

            io.to(target.socketId).emit("video-ice-candidate", {
                from: user.id,
                candidate: payload.candidate,
            })
        })

        socket.on("leave-video-room", () => {
            const user = getUser(socket)
            const roomId = socket.data.videoRoomId
            if (!user || !roomId) return

            removeFromRoom(io, roomId, user.id)
            socket.leave(roomId)
            socket.data.videoRoomId = undefined
        })

        socket.on("video-end-meeting", (payload) => {
            const user = getUser(socket)
            const room = payload?.roomId ? rooms.get(payload.roomId) : undefined
            if (!user || !room || !room.has(user.id)) return

            io.to(payload.roomId).emit("video-meeting-ended", { status: payload.status })
        })

        socket.on("disconnect", () => {
            const user = getUser(socket)
            const roomId = socket.data.videoRoomId
            if (!user || !roomId) return

            removeFromRoom(io, roomId, user.id)
        })

    })
}

export default GroupVideoCallSocket
