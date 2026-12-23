# DevSync Server

DevSync Server is the backend for **DevSync**, a collaboration platform for student developer teams. It provides project workspaces, issue tracking, ZIP artifact storage, project chat, scheduled meetings with reminders and browser-based WebRTC video calls, user reports, and an admin console for moderation, analytics, logs, and server health.

The API is an Express + TypeScript service backed by MongoDB, Redis/BullMQ, AWS S3, and Socket.IO. Authentication is cookie-based with short-lived JWT access tokens and a persisted refresh token. Socket.IO clients authenticate with a short-lived token from `GET /user/socket-token` (the `accessToken` cookie is also accepted during the handshake).

---
## 🚀 Live Demo

**[https://devsync-ui-nine.vercel.app/](https://devsync-ui-nine.vercel.app/)**

## 📸 Screenshots

### User Panel

| Dashboard | Issues | Upcoming Meetings |
| --- | --- | --- |
| ![User Dashboard](docs/demo/dev-sync-user-dashboard.png) | ![User Issue](docs/demo/dev-sync-user-issue.png) | ![Upcoming Meetings](docs/demo/dev-sync-user-upcomming-meetings.png) |

### Admin Panel

| Dashboard | Analytics | Logs | Reports |
| --- | --- | --- | --- |
| ![Admin Dashboard](docs/demo/dev-sync-admin-dashboard.png) | ![Admin Analytics](docs/demo/dev-sync-admin-analytics.png) | ![Admin Logs](docs/demo/dev-sync-admin-logs.png) | ![Admin Reports](docs/demo/dev-sync-admin-reports.png) |

## 🎥 Demo Videos

- **[DevSync User Panel Demo](https://www.linkedin.com/posts/satyam-sharma-dev04_i-recently-built-and-demonstrated-devsync-activity-7455238892498075648-Y216)**
- **[DevSync Admin Panel Demo](https://www.linkedin.com/posts/satyam-sharma-dev04_fullstackdevelopment-mernstack-nodejs-activity-7468269438769782784--Np9)**

## Table of Contents

- [Live Demo](#-live-demo)
- [Screenshots](#-screenshots)
- [What This Service Solves](#what-this-service-solves)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Scripts](#scripts)
- [API Reference](#api-reference)
- [Data Models](#data-models)
- [Background Jobs](#background-jobs)
- [Real-time Events](#real-time-events)
- [File Upload Flow](#file-upload-flow)
- [Admin CLI](#admin-cli)
- [Security Model](#security-model)
- [Known Limitations](#known-limitations)

---

## What This Service Solves

Small developer teams usually coordinate across separate tools for tasks, files, chat, meetings, and moderation. DevSync puts those workflows in one project-scoped workspace:

- Users create projects and invite teammates by email.
- A project **LEAD** (creator) manages membership, project completion, and meetings.
- Members create, assign, comment on, and close issues.
- Members upload project builds as ZIP files to S3 and download shared artifacts.
- Project chat is persisted in MongoDB and broadcast in real time over Socket.IO.
- Meetings are scheduled by the project lead and trigger reminder emails five minutes before start, when the join link is enabled.
- Project members can join a browser-based WebRTC mesh call (max 6) with screen sharing; the host or project lead can cancel or complete the meeting.
- Users can report other project members; admins review reports and inspect users, projects, issues, API logs, analytics, and server health.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js |
| Language | TypeScript |
| HTTP framework | Express 5 |
| Database | MongoDB with Mongoose 9 |
| Cache / queues | Redis with BullMQ |
| Real-time | Socket.IO 4 (project chat + WebRTC signaling) |
| Video | Native WebRTC mesh, max 6 participants; optional TURN relay |
| Object storage | AWS S3 with presigned URLs |
| Authentication | JWT access token + opaque refresh token in HTTP-only cookies; JWT Socket.IO handshake; bcrypt password hashing |
| Validation | Zod DTO schemas |
| Email | Nodemailer with Gmail SMTP (`EMAIL_USER` / `EMAIL_PASS`) |
| Logging | Morgan + Chalk request logs; API request audit logs stored in MongoDB |
| Admin tooling | Interactive Node CLI with Inquirer, Chalk, Boxen, Gradient String |

---

## Architecture

```text
Client (Next.js)
   |  REST (cookies)                    |  WebSocket (JWT handshake)
   v                                    v
Express app (src/app.ts)            Socket.IO (src/socket.ts)
   |                                    |
   |-- DtoMiddleware (Zod)              |-- JWT handshake (socket-token/cookie)
   |-- AuthMiddleware (JWT cookie)      |-- group chat rooms (member-checked)
   |-- requestLogger (Morgan)           |-- WebRTC signaling rooms (max 6)
   |-- apiLogger (Mongo audit log)      |
   |                                    |
   |-- User / Admin / Project / Issue / Zip / Meeting / Message / Report / Dashboard / API Log modules
   |
   |-- MongoDB (Mongoose models)
   |-- Redis + BullMQ (OTP email, meeting reminders)
   |-- AWS S3 (presigned upload/download)
   `-- Gmail SMTP via Nodemailer (transactional email)
```

Socket.IO connections verify a JWT from `handshake.auth.token` or the `accessToken` cookie. Chat joins re-check project membership; video rooms are capped at six authenticated users and only relay signaling messages, never media.

Request flow for protected routes:

1. `express.json()` and `cookie-parser` parse the request.
2. `requestLogger` prints a colored console line.
3. `apiLogger` starts a timer and writes an audit record after the response finishes.
4. Route-specific `DtoMiddleware(schema)` validates and replaces `req.body` using Zod.
5. `AuthMiddleware` verifies the `accessToken` cookie and sets `req.session = { id, email, fullname, role }`.
6. The controller calls a service function. Services enforce role checks, membership checks, and domain rules.
7. `catchError` converts known `tryError(message, status)` errors to JSON responses. In development it also returns the stack and source location.

Server boot order (`src/index.ts`):

1. Load `.env`.
2. Importing the entry point starts the meeting reminder worker, OTP worker, and Socket.IO wiring.
3. `connectRedis()` is fired without blocking startup; the app continues if Redis is unavailable.
4. `connectDB()` connects to MongoDB and exits the process on failure.
5. Listen on `PORT` (default `8080`).

---

## Project Structure

```text
backend/
├── cli/
│   ├── create-admin.js        # interactive admin account creator
│   └── cli-config/db.cli.js   # MongoDB connection for CLI scripts
├── src/
│   ├── app.ts                 # Express app, middleware, route mounting
│   ├── index.ts               # boot sequence and HTTP listener
│   ├── socket.ts              # Socket.IO setup
│   ├── config/
│   │   ├── db.ts              # Mongoose connection
│   │   └── redis.ts           # Redis client and BullMQ connection config
│   ├── middlewares/
│   │   ├── user.middleware.ts # DTO validation and JWT auth
│   │   └── apiLogger.ts       # per-request audit logging
│   ├── modules/
│   │   ├── user/              # signup, login, OTP, refresh, session, profile
│   │   ├── admin/             # admin users, reports, projects, issues, health, analytics
│   │   ├── project/           # project CRUD, members, status
│   │   ├── issue/             # issues, status changes, comments
│   │   ├── zip/               # S3 upload URL, metadata, history, download URL
│   │   ├── mettings/          # meetings, status updates, queue, worker, reminder handler
│   │   ├── message/           # persisted project chat messages
│   │   ├── chat/              # chat container model
│   │   ├── reports/           # user reports and admin moderation
│   │   ├── dashboard/         # user dashboard aggregates
│   │   ├── apiLog/            # request audit log model and queries
│   │   └── socket/            # group chat and WebRTC signaling handlers
│   ├── templates/             # OTP, welcome, and meeting email HTML
│   └── utils/
│       ├── cors.ts            # credentialed CORS for CLIENT origins + localhost
│       ├── logger.ts          # colored Morgan logger
│       ├── s3.ts              # presigned S3 URLs
│       ├── sendEmail.ts       # Gmail SMTP sender via Nodemailer
│       └── serverErrorhandler.ts
├── package.json
└── tsconfig.json
```

Each feature module generally follows `routes -> controller -> service -> model/interface`, with `dto.ts` for validated request shapes where applicable.

---

## Getting Started

### Prerequisites

- Node.js 20+ (required by current dependencies)
- MongoDB database (local or Atlas)
- Redis instance (Redis Cloud / local / Docker). Redis Cloud free tier works.
- AWS credentials and an S3 bucket for ZIP uploads
- A Gmail account with an app password for transactional email

### Install

```bash
git clone https://github.com/sharmasatyam121104-devloper/devsync-server.git
cd devsync-server
npm install
```

### Configure

Create a `.env` file in the backend root. See [Environment Variables](#environment-variables).

### Run in development

```bash
npm run dev
```

The API listens on `http://localhost:8080` by default and prints a startup banner.

### Build and run in production

```bash
npm run build
npm start
```

`npm run build` compiles TypeScript to `dist/`; `npm start` runs `dist/index.js`.

### Health check

```http
GET /
```

Returns `DevSync API Running`.

---

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | HTTP port. Default `8080`. |
| `NODE_ENV` | No | Environment label. Code expects `development` for verbose logs. |
| `MONGO_URI` | Yes | MongoDB connection string. |
| `DB_NAME` | Yes | Database name passed to Mongoose. |
| `CLIENT` | Yes | Comma-separated allowed origins for REST and Socket.IO. Any `localhost`/`127.0.0.1` origin is also allowed for local development. |
| `AUTH_SECRET` | Yes | Secret used to sign and verify JWT access tokens. |
| `ACCESS_TOKEN_EXPIRY` | Yes | Access token lifetime, e.g. `15m`. |
| `COOKIE_MAX_AGE` | Yes | Access token cookie lifetime in milliseconds. |
| `REFRESH_COOKIE_MAX_AGE` | No | Refresh cookie lifetime in milliseconds. Defaults to 30 days. |
| `REDIS_URL` | Yes* | Full Redis connection string (preferred for Redis Cloud). Use `rediss://...` when TLS is enabled. |
| `REDIS_HOST` | Yes* | Redis host (use if not using `REDIS_URL`). |
| `REDIS_PORT` | Yes* | Redis port (default `6379`). |
| `REDIS_USERNAME` | No | Redis username (Redis Cloud often uses `default`). |
| `REDIS_PASSWORD` | Yes* | Redis password. |
| `REDIS_TLS` | No | Set `true` to enable TLS when using host/port vars. |

\* Provide either `REDIS_URL` or (`REDIS_HOST` + `REDIS_PORT` + `REDIS_PASSWORD`).
| `AWS_ACCESS_KEY` | Yes | S3 access key ID. |
| `AWS_SECRET_KEY` | Yes | S3 secret access key. |
| `AWS_REGION` | Yes | S3 region. |
| `AWS_BUCKET_NAME` | Yes | Bucket for uploaded ZIP files. |
| `EMAIL_USER` | Yes | Gmail address used by the Nodemailer transport in `src/config/email.config.ts`. |
| `EMAIL_PASS` | Yes | Gmail app password for `EMAIL_USER`. |

Do not commit `.env` or place real credentials in documentation.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run with Nodemon and `ts-node`. |
| `npm run build` | Compile TypeScript to `dist/`. |
| `npm start` | Run the compiled server. |
| `npm run create-admin` | Launch the interactive admin account CLI. |

There is no test or lint script in the current `package.json`.

---

## API Reference

All routes below are relative to the server root. Routes marked **Auth** require a valid `accessToken` cookie. Role checks happen inside the services.

### Health

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/` | Public | Plain-text health message. |

### User (`/user`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/signup` | Public | Create an unverified user and enqueue a 6-digit OTP email. Validated with Zod. |
| POST | `/login` | Public | Verify credentials, set `accessToken` and `refreshToken` cookies, return role. |
| GET | `/logout` | Public | Clear both auth cookies. |
| POST | `/verify-otp` | Public | Verify signup OTP. OTP expires after 10 minutes. |
| POST | `/resend-otp` | Public | Regenerate and email a signup OTP. |
| POST | `/forgot-password` | Public | Generate and email a password-reset OTP. |
| POST | `/change-password` | Public | Reset password using email + OTP + new password. |
| GET | `/refresh-token` | Refresh cookie | Issue a new access token cookie from the stored refresh token. |
| GET | `/session` | Access cookie | Decode the access token and return its session payload. |
| GET | `/socket-token` | Access cookie | Return a short-lived JWT for the Socket.IO handshake. Used by the frontend socket client. |
| GET | `/user-profile` | Auth (USER) | Return the current user document. |

### Admin (`/admin`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/users` | Auth (ADMIN) | Paginated list of non-admin users. |
| GET | `/active-users` | Auth (ADMIN) | Paginated users with `status: ACTIVE`. |
| GET | `/blocked-users` | Auth (ADMIN) | Paginated users with `status: BLOCK`. |
| GET | `/server-status` | Auth (ADMIN) | Uptime, memory, CPU, disk, DB status, active user count. |
| GET | `/admin-profile` | Auth (ADMIN) | Current admin profile. |
| GET | `/reports` | Auth (ADMIN) | Paginated reports with reporter and reported user populated. |
| GET | `/projects` | Auth (ADMIN) | Paginated projects with creator and members populated. |
| GET | `/issues` | Auth (ADMIN) | Paginated issues with project populated. |
| GET | `/dashboard` | Auth (ADMIN) | Counts plus five most recent users, projects, issues, and reports. |
| GET | `/analytics` | Auth (ADMIN) | User growth by day and status distribution for issues, reports, and projects. |

Pagination is passed as query parameters (`page`, `limit`) in the controller.

### Project (`/project`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/` | Auth (USER) | Create a project. Creator becomes the only `LEAD`. |
| GET | `/` | Auth (USER) | List projects where the user is a member. |
| GET | `/:projectId` | Auth (USER) | Fetch a single project. |
| POST | `/:projectId/add-members` | Auth (USER, creator) | Add users by email as `MEMBER`s. Skips existing members. |
| PATCH | `/:projectId/change-status` | Auth (USER, creator) | Mark the project `COMPLETED`. |

> `change-status` mutates state through `PATCH`, matching the frontend client.

### Issue (`/issue`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/:projectId` | Auth (USER) | Create an issue in a project the user belongs to. Assignee must also be a project member. |
| GET | `/` | Auth (USER) | Issues created by or assigned to the user. |
| GET | `/active-issue` | Auth (USER) | User issues with status `Open`. |
| GET | `/close-issue` | Auth (USER) | User issues with status `Closed`. |
| PATCH | `/update-issue/:issueId` | Auth (USER) | Change status to `In Progress` or `Closed`; sets `closedAt` when closed. |
| POST | `/create-commnet/:issueId` | Auth (USER) | Add a comment. Only the assignee or issue creator may comment. |

Issue fields: `title`, `description`, `type` (`Bug | Task | Improvement`), `status` (`Open | In Progress | Closed`), `priority` (`Low | Medium | High | Critical`), `assignedTo`, `createdBy`, optional `closedAt`, and embedded `comments`.

### ZIP Files (`/zip`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/:projectId` | Auth (USER, member) | Return a presigned S3 PUT URL (valid 60 seconds) and object key. |
| POST | `/save-zip/:projectId` | Auth (USER, member) | Save uploaded file metadata after the browser PUTs to S3. |
| GET | `/zip-history` | Auth (USER) | ZIP metadata for every project the user belongs to, including project names. |
| GET | `/download-zip/:zipId` | Auth (USER, member) | Return a presigned S3 GET URL (valid 60 seconds). |

Objects are stored under `uploads/{projectId}/{uuid}.zip`.

### Meetings (`/meeting`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/` | Auth (USER, project LEAD) | Schedule a future meeting for an `ACTIVE` project, reject times within one hour of an existing meeting, snapshot participants, and enqueue a reminder. |
| GET | `/` | Auth (USER) | Meetings where the user is a participant, from two hours ago onward. Includes `status`, `canManage`, `joinEnabled`, and a `meetingLink` only for joinable meetings. |
| GET | `/:meetingId` | Auth (USER) | Single meeting with participants and project populated, plus `canManage`. Participants, creator, project lead, and admins may read it. |
| PATCH | `/:meetingId/status` | Auth (USER, host/lead/admin) | Set `status` to `CANCELLED` or `COMPLETED`. `COMPLETED` requires the start time to have passed; a completed meeting cannot be cancelled. Updates set `joinEnabled: false`. |

### Chat Messages (`/message`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/:projectId` | Auth (USER, member) | Persist a message in the project chat. Creates the chat container on first use. Rejected for completed projects. |
| GET | `/:projectId` | Auth (USER) | Paginated messages (`page`, `limit`, default 20), oldest-to-newest, plus project name and `hasMore`. |

### Reports (`/report`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/` | Auth (USER) | Report a member of a project. Requires `projectId`, `reportedUserId`, `reason`, `description`. |
| GET | `/` | Auth (USER) | Reports created by the current user. |
| DELETE | `/:reportId` | Auth (USER, reporter) | Delete a report only while it is still `pending`. |
| PUT | `/` | Auth (ADMIN) | Approve or reject a report (`status` must be `approved` or `rejected`). |

### Dashboard (`/dashboard`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/` | Auth | User dashboard aggregates: total/active projects, assigned issues, upcoming meetings, recent projects/meetings/issues, and a merged recent-activity feed. |

### API Logs (`/api-logs`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/` | Auth | Paginated request logs. Supports `status`, `method`, `search`, `page`, `limit`. |

> `GET /api-logs` requires a valid access token but has no `ADMIN` role check. The admin console is the intended consumer.

---

## Data Models

| Model | Key fields |
| --- | --- |
| `User` | `fullname`, unique `email`, bcrypt `password`, `otp`, `otpExpireTime`, `verify`, `refreshToken`, `refreshTokenExpiry`, `role` (`ADMIN | USER`), `status` (`ACTIVE | BLOCK`). |
| `Project` | `projectName`, `description`, `createdBy`, `members[{ userId, role: LEAD | MEMBER }]`, `status` (`ACTIVE | COMPLETED`). |
| `Issue` | `projectId`, `title`, `description`, `type`, `status`, `priority`, `assignedTo`, `createdBy`, `closedAt`, embedded `comments[{ user, comment, timestamp }]`. |
| `Meeting` | `title`, `description`, `projectId`, `createdBy`, `participants[]`, `dateTime`, `joinEnabled`, `notified`, `status` (`UPCOMING | ONGOING | COMPLETED`). |
| `Chat` | One per project: `projectId` (unique), `members[]`, `lastMessage`. |
| `Message` | `chatId`, `senderId`, `text`, timestamps. |
| `Zip` | `projectId`, `fileName`, `fileUrl` (S3 key), `fileDesciption`, `fileSize`, `fileType: zip`, `uploadedBy`, `uploaderName`. |
| `Report` | `reporter`, `reportedUser`, `reason` (fixed enum), `description`, `status` (`pending | approved | rejected`). |
| `ApiLog` | `method`, `url`, `status`, `time`, `user`, `ip`, `userAgent`. |

---

## Background Jobs

Redis + BullMQ run two queues:

### `otpQueue`

- `signup` stores a 6-digit OTP and enqueues `sendOtp`.
- The worker calls `sendMail`, which sends through the Nodemailer Gmail transport defined in `src/config/email.config.ts`.
- `resend-otp` and `forgot-password` currently send email synchronously instead of using the queue.

### `meetingQueue`

- Creating a meeting enqueues `meetingReminder` with a delay of `dateTime - now - 5 minutes`.
- The worker sets `joinEnabled = true`, saves the meeting, and emails every participant the reminder template.

Both workers log completed and failed jobs to the console.

---

## Real-time Events

Socket.IO shares the same HTTP server and CORS configuration as the REST API.

### Group chat

| Event | Direction | Payload / behavior |
| --- | --- | --- |
| `join_group_chat` | Client -> server | `projectId`. Joins the Socket.IO room named after the project. |
| `send_group_message` | Client -> server | `{ projectId, message, sender: { id, fullname } }`. Broadcasts to the room. |
| `receive_group_message` | Server -> client | `{ sender, message, createdAt }`. |

The frontend persists messages through `POST /message/:projectId` and uses the socket event for immediate delivery to other connected members.

### WebRTC signaling

| Event | Direction | Payload / behavior |
| --- | --- | --- |
| `register` | Client -> server | Maps a user ID to the current socket ID. |
| `join-room` | Client -> server | `roomId`. Joins a signaling room. |
| `offer` | Both | `{ to, from, roomId, offer }`. Forwarded to the target user's socket. |
| `answer` | Both | `{ to, from, answer }`. Forwarded to the target user's socket. |
| `candidate` | Both | `{ to, from, candidate }`. Forwarded to the target user's socket. |

Socket handlers do not currently verify authentication or project/meeting membership.

---

## File Upload Flow

1. Client calls `POST /zip/:projectId`.
2. Service verifies the user is a project member and returns `{ uploadUrl, key }`.
3. Client uploads the ZIP directly to S3 with `PUT uploadUrl`.
4. Client calls `POST /zip/save-zip/:projectId` with `key`, `fileName`, `fileSize`, and description.
5. Backend stores metadata in MongoDB using the S3 key as `fileUrl`.
6. History and download endpoints resolve keys to short-lived presigned GET URLs.

The backend never proxies file bytes, so S3 CORS must allow browser `PUT` requests from the frontend origin.

---

## Admin CLI

Create an admin account interactively:

```bash
npm run create-admin
```

The CLI connects to MongoDB using the same environment variables, prompts for admin details, hashes the password with bcrypt, and inserts a user with `role: ADMIN`. `cli/hashPassword.js` is available as a standalone hash utility.

---

## Security Model

- Passwords are hashed with bcrypt (10 salt rounds).
- Access tokens are JWTs signed with `AUTH_SECRET`, containing `id`, `email`, `fullname`, and `role`.
- Access and refresh tokens are stored in `httpOnly`, `secure`, `sameSite: none` cookies.
- Refresh tokens are 64 random bytes (hex) stored on the user document with a 30-day expiry.
- `AuthMiddleware` only reads the access token. Refresh tokens are only accepted by `GET /user/refresh-token`.
- Role checks are performed in services: admins cannot use user endpoints, users cannot use admin endpoints.
- Project membership and lead ownership are validated for issues, files, meetings, messages, and reports.
- Request bodies for auth routes are validated by Zod before reaching controllers.
- CORS is credentialed and restricted to the configured `CLIENT` origin.
- S3 downloads require a key under `uploads/` and are time-limited.

---

## Known Limitations

These reflect the current implementation and are useful to know before deploying or extending the service:

- ZIP upload checks compare against the misspelled string `"COMPLTED"`, so completed projects are not actually blocked from new uploads.
- `GET /issue/active-issue` filters only `status: "Open"`, so `In Progress` issues are excluded from the active list.
- The issue status update guard uses equality when checking the assignee (`assignedTo === currentUser`), which blocks the assignee instead of non-assignees; arbitrary status values are also not rejected cleanly.
- `getSingleProject` does not await the Mongoose query, so the not-found check is ineffective.
- Login does not check `verify` or `status`, so unverified and blocked users can still log in. There is no admin endpoint to block or unblock a user.
- Approving a report does not automatically block the reported user.
- `meetingLink` is referenced by the reminder handler and email template, but it is not part of the meeting model or creation payload.
- `/api-logs` is unauthenticated, and API logs record the user as `"Guest"` because `apiLogger` runs before authentication.
- API log cleanup only runs when logs are fetched and deletes successful requests faster than 1 second once the collection exceeds 100 documents.
- OTPs are stored in plaintext and there is no rate limiting or attempt counter.
- Refresh tokens are not rotated, and each login replaces the previous refresh token for that user.
- Cookies are hardcoded `secure: true` and `sameSite: "none"`, which requires HTTPS (or a browser that treats localhost as secure).
- Server status reads disk space from `C:`, which is Windows-specific.
- Socket events do not authenticate users or enforce room membership.
- `NODE_ENV` is documented as `development` in code paths for verbose logging; ensure it is set explicitly in production.
- There are no automated tests, lint script, or CI configuration in this repository.

---

## Author

**Satyam Sharma**

- GitHub: https://github.com/sharmasatyam121104-devloper
