# Krikbuzz Live

**Live Demo:** https://krikbuzz-live-navy-nine.vercel.app  
**GitHub:** https://github.com/kurubashashank/Krikbuzz-Live

**Every Ball. Every Moment. Every Fan.**

Krikbuzz Live is a production-quality, real-time cricket match centre featuring an autonomous ball-by-ball simulator, native WebSocket live streaming with race-free reconnection replay, over-by-over fan predictions, an AI-moderated fan chat, and a zero-hallucination AI match assistant.

---

## Screenshots

### Home & Live Stadium Match Centre
![Homepage Live Match Centre](./docs/screenshots/homepage-live-match.png)

### Over-by-Over Fan Predictions
![Over-by-Over Predictions](./docs/screenshots/predictions.png)

### Ask Match AI Assistant
![Ask Match AI Chat](./docs/screenshots/ask-ai-chat.png)

---

## 1. Project Overview

Krikbuzz Live is built to deliver sub-second live cricket updates to 50+ concurrent WebSocket clients without blocking on LLM calls. Every delivery is persisted atomically in MongoDB with a strictly increasing sequence number, broadcast immediately to connected fans, and asynchronously enriched with AI commentary.

---

## 2. Features

- **Authentication & Roles (M1):** JWT-based signup/login, bcrypt password hashing, `fan` and `admin` roles enforced on backend routes.
- **Live Match Centre (M2):** Permanent `demo` match (*Bengaluru Blasters vs Mumbai Mavericks*) with accurate cricket scoring rules (legal balls, wides, no-balls, byes, leg-byes, overs `10.4` notation, CRR, RRR, striker rotation, partnerships, fall of wickets).
- **Automatic Ball Simulator:** Backend-driven 3-second delivery loop with singleton guard, atomic `$inc` sequence generation, two-innings transitions, and automatic match cycle restarts. Admin-only `POST /api/matches/:id/simulate` control.
- **Real-Time WebSocket System (M3):** Native `ws` server at `/ws?matchId=<id>&since=<seq>` with heartbeat ping/pong, buffered replay to eliminate race conditions, exponential backoff reconnect, and client-side sequence deduplication.
- **Prediction System (M4):** Over-by-over run bucket predictions (`0-5`, `6-10`, `11+`), automatic lock when an over begins, unique DB constraint (1 prediction per fan per over), idempotent scoring (`10` exact / `3` adjacent / `0` miss), and live leaderboard.
- **Fan Chat (M5):** Match-specific real-time chat via WebSockets, sliding-window rate limit (max 5 messages per 10 seconds -> HTTP `429`), and AI + deterministic moderation (HTTP `422` on violations).
- **AI Commentary & Ask the Match (M6):** Asynchronous non-blocking ball commentary via Groq (Gemini fallback) with deterministic fallback, plus a strictly data-grounded Q&A assistant (`POST /api/matches/:id/ask`) that refuses unsupported/hallucinatory queries.

---

## 3. Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React, React Router, TanStack Query, Zustand, Recharts
- **Backend:** Node.js, Express.js, TypeScript, `ws` (native WebSockets), JWT (`jsonwebtoken`), `bcryptjs`, Zod, Helmet
- **Database:** MongoDB Atlas + Mongoose ODM
- **AI Providers:** Groq API (primary), Gemini API (fallback), deterministic backend fallbacks
- **Testing:** Vitest, Supertest, `mongodb-memory-server`, `ws`

---

## 4. Architecture Overview

See [ARCHITECTURE.md](./ARCHITECTURE.md) for full Mermaid diagrams, database schemas, WebSocket replay algorithms, and scaling analysis.

---

## 5. Installation Instructions

```bash
# 1. Clone repository
git clone https://github.com/kurubashashank/Krikbuzz-Live.git
cd Krikbuzz-Live

# 2. Install backend dependencies
cd backend
npm install

# 3. Install frontend dependencies
cd ../frontend
npm install
```

---

## 6. Environment Variables & 7. `.env.example`

Copy `.env.example` to `backend/.env` (and `frontend/.env` for local Vite overrides) and fill in your values. Never commit `.env` files.

| Variable | Description | Example |
|---|---|---|
| `PORT` | Backend HTTP/WS port | `4000` |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://...` |
| `JWT_SECRET` | Secret for signing JWT tokens | 32+ char random string |
| `ADMIN_EMAIL` | Default seeded admin email | `admin@krikbuzz.live` |
| `ADMIN_PASSWORD` | Default seeded admin password | Strong password |
| `GROQ_API_KEY` | Groq API key (backend only) | `gsk_...` |
| `GROQ_MODEL` | Primary Groq LLM model | `openai/gpt-oss-20b` |
| `GEMINI_API_KEY` | Optional Gemini fallback key | `AIza...` |
| `GEMINI_MODEL` | Fallback Gemini LLM model | `gemini-2.0-flash` |
| `CORS_ORIGIN` | Allowed frontend origin(s) | `http://localhost:5173` |
| `SIMULATOR_INTERVAL_MS` | Delivery interval in ms | `3000` |
| `VITE_API_URL` | Frontend REST API base URL | `http://localhost:4000` |
| `VITE_WS_URL` | Frontend WebSocket base URL | `ws://localhost:4000` |

---

## 8. Backend Startup Instructions

```bash
cd backend
npm run dev
```

Production build:
```bash
cd backend
npm run build
npm start
```

---

## 9. Frontend Startup Instructions

```bash
cd frontend
npm run dev
```

Production build:
```bash
cd frontend
npm run build
```

---

## 10. Database Setup

1. Create a free MongoDB Atlas cluster.
2. Create a database user and whitelist network access (`0.0.0.0/0` for Render/cloud hosting).
3. Copy the connection string into `MONGODB_URI`.
4. Mongoose automatically creates unique indexes on `users.email`, `matches.matchId`, `balls.(matchId, seq)`, and `predictions.(userId, matchId, innings, over)` at startup.

---

## 11. API Documentation

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Register fan account (`201`) |
| `POST` | `/api/auth/login` | Public | Authenticate & return JWT (`200`) |
| `GET` | `/api/auth/me` | Bearer | Current user & prediction stats |
| `GET` | `/api/matches` | Public | List matches including `demo` |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Fetch balls with `seq > since` |
| `POST` | `/api/matches/:id/simulate` | Admin | Control simulator (`tick`, `pause`, `resume`, `reset`) |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit over prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/predictions` | Bearer | Current user's predictions |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked prediction leaderboard |
| `POST` | `/api/matches/:id/chat` | Bearer | Post moderated chat message |
| `GET` | `/api/matches/:id/chat` | Public | Recent chat history |
| `POST` | `/api/matches/:id/ask` | Public | Grounded Ask the Match AI Q&A |

---

## 12. WebSocket Documentation

- **URL:** `ws://localhost:4000/ws?matchId=demo&since=0` (use `wss://` in production)
- **Server Events:**
  - `ball`: `{ "type": "ball", "seq": 101, "data": { "innings": 1, "over": 10, "ball": 2, "runs": 4, "wicket": false, ... } }`
  - `commentary`: `{ "type": "commentary", "seq": 101, "data": { "commentary": "..." } }`
  - `match_update`: `{ "type": "match_update", "data": { ... } }`
  - `chat`: `{ "type": "chat", "data": { "_id": "...", "userName": "...", "text": "...", "timestamp": "..." } }`
  - `match_reset`: `{ "type": "match_reset", "cycleNumber": 2 }`

---

## 13. Test Instructions & Results

Run automated backend tests (Vitest + Supertest + `mongodb-memory-server` + 50-client WebSocket test):
```bash
cd backend
npm test
```

Latest verified test run: **34 / 34 tests passed** across 7 test suites (`websiteQueryEngine.test.ts`: 5, `askIntelligence.test.ts`: 5, `api.test.ts`: 9, `admin.test.ts`: 4, `statisticsIntentEngine.test.ts`: 2, `websocket.test.ts`: 2, `cricketEngine.test.ts`: 7), plus clean production builds for both `backend` (`tsc`) and `frontend` (`tsc -b && vite build`).

---

## 14. Demo Account Instructions & Demo Login for Evaluators

### Demo Login for Evaluators
- **One-Click Demo Fan Login:** Click **"Try Demo Login"** on `/auth`, `/predictions`, or `/chat` to sign in immediately with the pre-seeded fan account (no typing required):
  - **Email:** `demo@krikbuzz.live`
  - **Password:** `demo1234`
  - **Role:** `fan` (can lock over predictions and post in fan chat; no admin simulator access).
- **Fan Account (Manual Signup):** Register a new fan account directly on `/auth` (or via `POST /api/auth/signup`) with any name, email, and password.
- **Admin Account (Simulator & CMS Controls):**
  - Seeded automatically at backend startup from `ADMIN_EMAIL` (`admin@krikbuzz.live`) and `ADMIN_PASSWORD`.
  - **How to Set a Strong `ADMIN_PASSWORD` on Render:**
    1. Open your Render Dashboard -> select the `krikbuzz-live` backend Web Service -> **Environment** tab.
    2. Set `ADMIN_PASSWORD` to a strong unique password (20+ chars) and click **Save Changes** (or **Save, rebuild, and deploy**).
    3. On startup, `ensureDefaultAdmin()` syncs `ADMIN_PASSWORD` directly into MongoDB, overriding any previous/default password.
    4. Verify live: confirm the old password fails with `401 Invalid email or password` at `/auth`, and the new `ADMIN_PASSWORD` succeeds and unlocks `/admin`.
    5. Only after confirming in Render, update any evaluator test notes if needed.

---

## 15. Admin Panel (`/admin`)

The `/admin` Match Centre CMS is strictly protected server-side (`requireAuth` + `requireAdmin`, returning `403` for fans and `401` when signed out):
- **12 CMS Sections:** Dashboard (live counts, WS clients, simulator status), Matches (search/filter, Add Match, Edit, Soft-Delete + Trash Restore, Duplicate, Pin to Hero; `demo` match is protected from deletion/permanent stop), Live Scoring (force `0/1/2/3/4/6/wicket/wide/no_ball`, undo last ball, manual score/overs edit, DLS target, rain delay banner, swap players), Teams & Players CRUD, Series & Standings overrides, Ball-by-Ball Commentary Editor, Fan Chat Moderation (delete, clear, mute user, blocked words), Predictions & Leaderboard controls, User Management (role toggle, disable/enable with seeded admin/demo protection), Global Fan Announcements & Test Wicket Alerts, Audit Log, and Platform Settings.
- **How Evaluators Test in 1 Minute:**
  1. Sign in at `/auth` with `ADMIN_EMAIL` (`admin@krikbuzz.live`) and your configured `ADMIN_PASSWORD`.
  2. Click **Admin CMS** in the left sidebar (or visit `/admin`).
  3. Open **Matches** -> click **Add Match**, create a test T20, edit its status banner, verify it appears live for fans, then soft-delete it (and verify clicking delete on `demo` is blocked).
  4. Open **Live Scoring** -> click **6** or **Wicket** under Force Outcome -> watch `/live` update immediately via WebSocket, then click **Undo Last Ball**.

---

## 16. Bonus / Good-to-Have Features

| Feature | Status | How to Test in 30 Seconds |
|---|---|---|
| **G2 AI Innings Summary** | **Live** | Open `/live` or any completed match (`/matches/:matchId`) and click **View innings summary** to see 3 data-grounded highlights (Top Scorer, Best Bowler, Turning Point) via `GET /api/matches/:id/innings-summary`. |
| **Voice Ask-the-Match** | **Live** | Open the Ask Match AI bubble (or `/ask`), click the **Mic** icon to speak a question (auto-submits), and click **Listen** on any reply to hear it read aloud. Gracefully falls back with a toast if unsupported/denied. |
| **PWA Offline Scorecard** | **Live** | Installable via `manifest.json` (`192x192` & `512x512` icons, `standalone`) and `sw.js` (versioned cache, network-first match API fallback). Toggle Offline in DevTools and reload to see `"You're offline — showing last known score"`. |
| **Push & In-App Notifications** | **Live** | Click **Notify me on wickets** or enable per-user opt-in toggles in `/profile` (**Wickets**, **Match alerts**, **Prediction results**, **Announcements**) — permission is requested only on click. **Wickets** use real Web Push (`POST /api/push/subscribe`) when `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` are configured; match start, toss, innings break, match result, prediction points, announcements, and fallback wicket alerts are delivered in-app via the header notification bell (and browser `Notification` while the tab is open) when push keys are not configured. |
| **G1 Redis Pub/Sub Scaling** | **Adapter Ready (Single Instance Live)** | Redis Pub/Sub adapter (`wsManager.ts`) + `SIMULATOR_ENABLED` leader flag are wired. Live Render currently runs as a **single instance** (`REDIS_URL` unset); set `REDIS_URL` on all nodes and `SIMULATOR_ENABLED=true` on 1 leader (`false` on followers) for 2+ instances. |

---

## 17. Deployment Instructions

- **Backend (Render):** Deploy `backend/` as a Web Service using `render.yaml` (`npm install && npm run build`, start `npm start`). Set `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GROQ_API_KEY`, `CORS_ORIGIN`, plus optional `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `REDIS_URL`, and `SIMULATOR_ENABLED`.
- **Frontend (Vercel):** Deploy `frontend/` with Vite framework preset (`vercel.json` handles SPA rewrites). Set `VITE_API_URL` and `VITE_WS_URL` (`wss://...`).

---

## 16. Implemented Features & Limitations

- All M1–M7 mandatory requirements are implemented and verified, including multi-match live simulation (`T20`, `ODI`, `TEST`), stadium broadcast UI with dynamic stand-embedded fan banners, previous match history with scorecards/stats/awards, and `UniversalKrikbuzzAI` + `WebsiteQueryEngine` across all website features and general cricket knowledge.
- Single-instance WebSocket hub scales cleanly past 50+ concurrent clients (`maxPayload: 16KB`, heartbeat/ping-pong); multi-instance horizontal scaling beyond single-node capacity requires a Redis Pub/Sub adapter (documented in `ARCHITECTURE.md`).
- Career player statistics combine deterministic format profiles with live `Match`, `Ball`, and completed `MatchHistory` records rather than an external historical ball-by-ball archive.

---

## 17. AI Tools & Usage Log

- **Runtime AI:** Groq (`openai/gpt-oss-20b`, via `GROQ_MODEL`) primary with Gemini (`gemini-2.0-flash`, via `GEMINI_MODEL`) fallback for asynchronous ball commentary, chat moderation, and grounded match Q&A phrasing.
- **Development Assistance:** AI-assisted engineering used for scaffolding, TypeScript type definitions, test suite authoring, and documentation, with all business logic, cricket rules, and security boundaries verified via automated tests.
