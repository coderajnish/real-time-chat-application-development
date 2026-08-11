# 💬 ChatApp — Real-Time Chat Application

A production-ready, full-stack **real-time chat application** built with **React (Vite)**, **Node.js + Express**, and **Socket.io**. The frontend and backend are **two completely separate projects** inside a single repository — no monolith, no Next.js, no Firebase, no polling.

> **Live preview:** the repository root contains a self-contained mirror of the client (`src/App.tsx`) used only for the hosted preview. The canonical, structured frontend lives in **`client/`** and the backend in **`server/`** — that is the architecture described below.

---

## 🖥️ Run Locally (Quick Start)

> This app is designed to run on **your local machine** — nothing is hosted for you. You need **Node.js ≥ 18.11** installed ([nodejs.org](https://nodejs.org)).

### Option A — one command (recommended)

From the project root, run:

```bash
bash start.sh
```

This installs both projects' dependencies and starts them together:

| Service | URL | Stack |
|---|---|---|
| Frontend | **http://localhost:5173** | React (Vite) |
| Backend | **http://localhost:5000** | Express + Socket.io |

Open **http://localhost:5173** in your browser, pick a username, and chat. Open a **second tab** with a different username to see real-time typing, presence, and read receipts. Press `Ctrl+C` to stop both servers.

> On macOS/Linux you can also run `make dev`. The `start.sh` script also works in Git-Bash on Windows.

### 🪟 Windows — Option A (native)

No Git Bash needed. From the project folder, **double-click `start.bat`** (or run `start.ps1` in PowerShell). It installs dependencies if needed and opens two new windows — one for the backend (`http://localhost:5000`), one for the frontend (`http://localhost:5173`).

### Option B — two terminals (manual)

**Terminal 1 — backend:**

```bash
cd server
npm install
npm run dev        # → http://localhost:5000
```

**Terminal 2 — frontend:**

```bash
cd client
npm install
npm run dev        # → http://localhost:5173
```

No `.env` files are required — sensible defaults are built in (`PORT=5000`, `CLIENT_URL=*` meaning any origin, `VITE_API_URL=http://localhost:5000`). If `MONGO_URI` is empty, the backend automatically uses in-memory storage, so **it works out of the box with zero configuration**.

### ❓ "Connection lost — start the backend"

The frontend shows this banner when it cannot reach the backend at **http://localhost:5000**. The browser preview only renders the UI — it **cannot start the Node.js server for you**. Fix it like this:

1. Make sure the backend is running: `cd server && npm install && npm run dev`
2. Click **Retry now** in the chat (or refresh the page).
3. Verify with `curl http://localhost:5000/api/health` → should return `"status": "ok"`.

The banner shows the exact socket error and the backend URL it is trying to reach. By default the backend allows **any** origin (`CLIENT_URL=*`), so it connects from `http://localhost:5173`, the hosted preview, or any other origin. In production, set `CLIENT_URL` to your real frontend URL.

### ❓ "Nothing happens after `npm run dev`"

The server is silent **by design** (no debug logging in the codebase) — but it prints a **startup banner** when it begins listening. If you see the banner, the backend is up: open `http://localhost:5000/api/health` in your browser and you should see `{ "success": true, "status": "ok" }`.

If you instead see **"Port 5000 is already in use"**, an older ChatApp server is still running in another window — press `Ctrl+C` there, or run `taskkill /F /IM node.exe` (careful: kills all Node processes) and start again.

---

## ✨ Features

| Area | Feature |
|---|---|
| 💬 Messaging | Send / receive messages in real time — no page refresh |
| 📜 History | Previous messages are loaded via REST on every refresh |
| 👤 Login | Username-based login (no password), persisted across refreshes |
| ⌨️ Typing indicator | Live "X is typing…" with auto-expiry |
| 🟢 Presence | Online / offline user list, multi-tab aware |
| ✓✓ Read receipts | Delivered (✓) and read (✓✓) status on your messages |
| 🕒 Timestamps | Per-message time + full date tooltip |
| 📜 Auto-scroll | Smoothly follows the latest message |
| 🛡️ Error handling | API errors, socket errors, loading states, retry buttons |
| 🗄️ Storage | MongoDB preferred, automatic in-memory fallback |

---

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 (functional components + hooks), Vite, Axios, Socket.io-client |
| Backend | Node.js, Express, Socket.io, CORS, dotenv |
| Database | MongoDB (Mongoose) — falls back to in-memory storage if `MONGO_URI` is unset |
| Language | JavaScript (ESM) on both sides |

---

## 📁 Folder Structure

```
chat-app/
│
├── client/                          # ── FRONTEND (React + Vite) ──
│   ├── .env.example                 # VITE_API_URL
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx                 # React entry point
│       ├── App.jsx                  # Root: provider + page switch
│       ├── index.css                # Theme (dark chat UI)
│       ├── components/
│       │   ├── MessageBubble.jsx    # Bubble + timestamp + read ticks
│       │   ├── MessageInput.jsx     # Composer + typing events
│       │   └── ChatWindow.jsx       # Message list, auto-scroll, typing indicator
│       ├── pages/
│       │   ├── LoginPage.jsx        # Username login (no password)
│       │   └── ChatPage.jsx         # Chat screen (sidebar + feed)
│       ├── services/
│       │   └── messageService.js    # Axios REST client (history, health)
│       ├── socket/
│       │   └── socket.js            # Shared Socket.io singleton
│       ├── hooks/
│       │   └── useChat.js           # Messages, typing, read receipts, errors
│       └── context/
│           └── ChatContext.jsx      # Session, connection state, presence
│
└── server/                          # ── BACKEND (Express + Socket.io) ──
    ├── .env.example                 # PORT, MONGO_URI, CLIENT_URL
    ├── package.json
    └── src/
        ├── index.js                 # Entry: HTTP server + Socket.io + listen
        ├── app.js                   # Express app, CORS, middleware wiring
        ├── config/
        │   ├── env.js               # Centralized env config
        │   └── db.js                # MongoDB connection + fallback state
        ├── models/
        │   └── Message.js           # Mongoose schema (username, text, timestamp, readBy)
        ├── services/
        │   └── messageService.js    # Business logic + validation + storage abstraction
        ├── controllers/
        │   └── messageController.js # Thin HTTP handlers
        ├── routes/
        │   └── messageRoutes.js     # GET/POST /api/messages
        ├── sockets/
        │   └── chatSocket.js        # All socket events, presence, broadcasts
        └── middleware/
            └── errorHandler.js      # ApiError, 404 handler, central error middleware
```

---

## 🚀 Setup Instructions

### Prerequisites

- **Node.js ≥ 18.11** (required for the `node --watch` dev script and ESM)

### 1️⃣ Backend

```bash
cd server
npm install
cp .env.example .env     # optional — defaults work out of the box
npm run dev              # starts on http://localhost:5000
```

> **No MongoDB? No problem.** If `MONGO_URI` is empty or unreachable, the server automatically uses an in-memory store (300-message ring buffer). You can verify which backend is active at `GET http://localhost:5000/api/health` — the client shows it in the sidebar.

### 2️⃣ Frontend

```bash
cd client
npm install
cp .env.example .env     # optional — VITE_API_URL defaults to http://localhost:5000
npm run dev              # starts on http://localhost:5173
```

Open **http://localhost:5173**, pick a username, and chat. Open a second tab with a different username to see the real-time magic (typing, presence, read receipts).

---

## 🗄️ Connect MongoDB Atlas (recommended for persistent history)

The app works with **zero configuration** using in-memory storage, but that resets on every server restart. For persistent history, connect your **MongoDB Atlas** cluster — a ready-made `server/.env` file is already in the project:

1. **Atlas → Database Access → Add New Database User** — create a user (e.g. `chatuser`) with a strong password.
2. **Atlas → Network Access → Add IP Address** — enter `0.0.0.0/0` for development (allows any IP; restrict it later for production).
3. **Atlas → your cluster → Connect → Drivers** — copy the connection string:
   ```
   mongodb+srv://chatuser:<password>@cluster0.xxxxx.mongodb.net/
   ```
4. **Paste it into `server/.env`** on the `MONGO_URI=` line. The server automatically uses the `chat-app` database if the URI doesn't specify one. Replace `<password>` with your real password, URL-encoding special characters (`@` → `%40`, `:` → `%3A`, `/` → `%2F`, `#` → `%23`, `?` → `%3F`).
5. **Restart the server** (`npm run dev`). The startup banner prints `Storage: MongoDB` and the app's sidebar chip shows `Storage: mongodb`.

> If the connection fails, the server **never crashes** — it falls back to in-memory storage and shows the reason in the banner and at `GET /api/health`. It also reconnects automatically if the cluster becomes reachable later.

### 🔧 Atlas connection failing? Read the banner

The startup banner now prints the **actual MongoDB error** plus a fix suggestion. The most common causes, in order:

| Banner error | Cause | Fix |
|---|---|---|
| `Authentication failed` | Wrong password, or special characters not URL-encoded | Re-check the user/password; encode `@`→`%40`, `:`→`%3A`, `/`→`%2F`, `#`→`%23`, `?`→`%3F`, `%`→`%25` |
| `getaddrinfo ENOTFOUND ...` | Typo in the cluster hostname | Copy the exact string from Atlas → Connect → Drivers |
| `Could not connect to any servers` | IP not whitelisted, or cluster paused | Atlas → Network Access → `0.0.0.0/0`; check cluster isn't paused |
| `querySrv ECONNREFUSED` / `ENOTFOUND` | DNS/SRV lookup refused or failed | On Windows this is usually Node's resolver failing against an **IPv6 link-local DNS server** (e.g. `fe80::1` — your router). The server now retries automatically with public DNS (1.1.1.1/8.8.8.8). If it still fails: change your network adapter's DNS to `1.1.1.1` / `8.8.8.8` (Control Panel → Adapter → IPv4 properties), then `ipconfig /flushdns`, or try another network/VPN |
| `Invalid scheme / URI` | Malformed connection string | Ensure it starts with `mongodb+srv://` and has no spaces |

> ⚠️ **`node --watch` does not watch `.env` files** — after editing `server/.env`, press `Ctrl+C` and run `npm run dev` again so the new URI is loaded. (The server also auto-restarts when `.env` changes, as a convenience.)

**Debug tip:** run `node src/index.js --print-uri` to print the exact MongoDB URI the server builds (password masked) and exit — useful to verify the host and database without exposing credentials.

---

## 🔐 Environment Variables

### Backend (`server/.env`)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5000` | Port for Express + Socket.io |
| `MONGO_URI` | *(empty)* | MongoDB Atlas connection string (`mongodb+srv://...`); empty ⇒ in-memory storage |
| `CLIENT_URL` | `*` (any origin) | Comma-separated allowed CORS origins; set to your frontend URL in production |

### Frontend (`client/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:5000` | Base URL of the backend (REST + WebSocket) |

---

## 🔌 REST API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/messages?limit=100` | Chat history, oldest → newest (max 200) |
| `POST` | `/api/messages` | Send a message `{ username, text }` — also broadcasts to all sockets |
| `DELETE` | `/api/messages/:id` | Unsend a message — body `{ username }` (only the sender can delete); broadcasts `message:deleted` to all clients |
| `DELETE` | `/api/messages` | Clear the entire chat history; broadcasts `messages:cleared` to all clients |
| `GET` | `/api/health` | Server status: storage backend, connected clients, uptime |

**Message shape** (both REST and Socket.io):

```json
{
  "_id": "665f9c1e2a1b2c3d4e5f6a7b",
  "username": "Ada_Lovelace",
  "text": "Hello, world!",
  "timestamp": "2026-02-11T14:30:00.000Z",
  "readBy": ["Grace_Hopper"]
}
```

---

## ⚡ How the Real-Time Flow Works

```
┌──────────────┐  REST (history)   ┌──────────────────┐
│   Client A   │ ────────────────▶ │                  │
│ (Socket.io)  │  GET /api/messages│   Express app    │
└──────┬───────┘                   │   (REST APIs)    │
       │ socket.emit('message:send', { text })         │
       ▼                           └────────┬─────────┘
┌──────────────┐  saves via   ┌─────────────▼────────┐
│ Socket.io    │ ────────────▶ │ messageService       │
│ server (io)  │               │ MongoDB / in-memory  │
└──────┬───────┘               └─────────────────────┘
       │ io.emit('message:new', { message })
       ▼
┌──────────────┐  ┌──────────────┐
│   Client A   │  │   Client B   │   ← everyone receives the
│ (own echo)   │  │ (live update)│     broadcast instantly
└──────────────┘  └──────────────┘
```

1. **History on load** — the client calls `GET /api/messages` (Axios) and renders past messages, so a page refresh always restores the conversation.
2. **Join** — after login the client connects its Socket.io singleton and emits `user:join`; the server registers the socket, updates presence, and broadcasts `user:online`.
3. **Send** — typing a message emits `message:send` with an acknowledgment callback. The server **validates → persists → broadcasts `message:new` to every connected client** (including the sender). No page refresh, no polling.
4. **Typing** — `typing:start` / `typing:stop` are broadcast to everyone except the sender, with a 3.5 s client-side safety timeout.
5. **Read receipts** — when a client receives a message from someone else it emits `message:read`; the server records the reader in `readBy` and broadcasts `message:read:update`, flipping the sender's ticks to ✓✓.
6. **Presence** — disconnections broadcast `user:offline`. Multi-tab users stay "online" until their last tab closes.
7. **Resilience** — socket.io auto-reconnects; the UI shows a connection banner and disables the composer while offline.

---

## 🏗️ Design Decisions

- **Strict client/server separation** — `client/` and `server/` are independent npm projects with their own dependencies and lifecycle. They only talk over HTTP + WebSocket.
- **Service-layer abstraction** — routes and socket handlers contain no business logic; everything delegates to `messageService`, which also owns validation and storage selection (MongoDB vs in-memory via `dbState`).
- **Single socket instance per app** — a module-level Socket.io singleton in `client/src/socket/socket.js` prevents duplicate connections (especially under React StrictMode).
- **Single shared port** — Socket.io is attached to the same HTTP server as Express (one `PORT`), which removes cross-port CORS issues and simplifies deployment.
- **Server-side identity** — the server derives the sender from `socket.data.username` (set at `user:join`), so clients cannot spoof other usernames.
- **Centralized error handling** — `ApiError` + Express error middleware for REST; ack callbacks for socket operations. Every failure surfaces in the UI as a readable message.
- **Deduplicated message state** — the client upserts by `_id`, so REST-broadcast and socket-delivered copies of the same message can never render twice.
- **No console logs** — by design; server health and errors are communicated via `/api/health` and structured JSON responses instead.

---

## 🤔 Assumptions

- Usernames are unique per browser session (localStorage), not enforced server-side — two tabs may share a username.
- Messages are capped at **1000 characters**; history requests are capped at **200 messages**.
- The in-memory store intentionally resets when the server restarts; MongoDB persists.
- Read receipts mark a message as read once **any** other user has seen it (group-chat semantics).

---

## ☁️ How to Deploy the Backend (Render / Railway)

### Render

1. Push this repository to GitHub.
2. **New → Web Service** → connect the repo.
3. **Root directory:** `server`
4. **Build command:** `npm install`
5. **Start command:** `npm start`
6. Add environment variables: `PORT` (Render injects it), `MONGO_URI`, `CLIENT_URL` (your deployed frontend URL).
7. Deploy. Socket.io works out of the box — it rides on the same HTTP server, so no separate WebSocket config is needed (enable the **WebSocket** setting if your plan exposes it).

### Railway

1. **New Project → Deploy from GitHub** → select the repo.
2. Set the **root directory** to `server` (or use a Nixpacks/Procfile config).
3. Add `MONGO_URI` and `CLIENT_URL` variables.
4. Deploy — `npm start` runs `node src/index.js`.

### Frontend

Build with `npm run build` and host the `dist/` folder (Vercel, Netlify, Render Static, etc.). Point `VITE_API_URL` at the deployed backend URL and make sure that URL is listed in the server's `CLIENT_URL` (comma-separated).

---

## 🗑️ Deleting messages

- **Unsend a message** — hover your own message bubble and click the ✕ that appears (with confirmation). Only the sender can unsend; the server enforces ownership and returns `403` otherwise. The deletion is broadcast to every connected client instantly.
- **Clear the whole chat** — use the **Clear chat** button in the sidebar (with confirmation). It wipes history for everyone, in MongoDB and in-memory alike, and every connected client empties its message list live.

> Because messages are persisted in MongoDB, **unsend/clear delete them permanently** — they will not come back after a restart.

---

## 🧪 Quick Verification

```bash
# 1. Server up?
curl http://localhost:5000/api/health
# → { "success": true, "data": { "status": "ok", "storage": "in-memory", ... } }

# 2. REST history works?
curl "http://localhost:5000/api/messages?limit=5"

# 3. POST a message (also broadcasts to connected clients)
curl -X POST http://localhost:5000/api/messages \
  -H "Content-Type: application/json" \
  -d '{"username":"curl-bot","text":"hello from curl"}'
```

---

## 📄 License

MIT — use it, learn from it, ship it.
