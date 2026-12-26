# Krikbuzz Live — System Architecture

## 1. System Architecture Diagram

```mermaid
flowchart LR
  User["Fan / Admin Browser (React + Vite)"]
  User -- "HTTPS REST API" --> API["Express + TypeScript Server"]
  User -- "WSS /ws?matchId=demo&since=seq" --> WS["Native ws WebSocket Hub"]
  API --> Auth["JWT & RBAC Middleware"]
  API --> Pred["Prediction & Scoring Service"]
  API --> Chat["Rate-Limited Moderated Chat"]
  API --> Ask["Grounded Ask-the-Match"]
  Sim["3s Ball Simulator Loop"] --> Engine["Cricket Scoring Engine"]
  Engine --> DB["MongoDB Atlas (Mongoose)"]
  Sim --> WS
  Sim -. "Async Non-Blocking" .-> AI["AI Service (Groq / Gemini)"]
  AI -. "Commentary Update" .-> DB
  AI -. "commentary event" .-> WS
  Chat --> AI
  Ask --> DB
  Ask --> AI
```

---

## 2. Frontend Architecture

- **Framework:** React 18 + TypeScript + Vite (`frontend/src/`).
- **State Management:**
  - **Zustand (`useAppStore.ts`):** Holds JWT/user session (persisted in `localStorage`), live `match` state, `balls` array, `lastProcessedSeq`, `seenSeqs` deduplication Set, `wsStatus`, `chatMessages`, and toast notifications.
  - **TanStack Query:** Manages REST polling/caching for leaderboard, personal prediction history, chat history, and profile stats.
- **WebSocket Client (`wsClient.ts`):** Connects to `/ws?matchId=demo&since=${lastProcessedSeq}`, automatically reconnects with exponential backoff (`1s` to `15s`), and deduplicates incoming deliveries by `seq`.

---

## 3. Backend Architecture

- **Modular Structure (`backend/src/`):**
  - `config/`: Environment loading (`env.ts`) and MongoDB connection (`db.ts`).
  - `models/`: Mongoose schemas (`User`, `Match`, `Ball`, `Prediction`, `ChatMessage`).
  - `middleware/`: JWT authentication & admin RBAC (`auth.ts`), Zod body validation (`validate.ts`), centralized error handler (`errorHandler.ts`).
  - `services/`: Cricket rules (`cricketEngine.ts`), simulator (`simulatorService.ts`), WebSocket hub (`wsManager.ts`), predictions (`predictionService.ts`), AI integration (`aiService.ts`), seeding (`matchSeed.ts`).
  - `controllers/` & `routes/`: REST endpoints matching the exact API contract.

---

## 4. Database Schema & Indexes

- **Users:** `name`, `email` (unique index), `passwordHash`, `role` (`fan` | `admin`), `createdAt`.
- **Matches:** `matchId` (unique index), `teams`, `innings`, `status`, `currentScore`, `currentWickets`, `legalBalls`, `currentOver`, `target`, `extras`, `striker`, `nonStriker`, `bowler`, `partnership`, `batsmanStats`, `bowlerStats`, `fallOfWickets`, `recentBalls`, `lastSeq`, `cycleNumber`.
- **Balls:** `matchId`, `innings`, `seq`, `over`, `ball`, `isLegal`, `runs`, `batRuns`, `extras`, `extraType`, `wicket`, `wicketType`, `batsman`, `bowler`, `commentary`, `timestamp`. Unique compound index `(matchId, seq)` and query index `(matchId, innings, over)`.
- **Predictions:** `userId`, `matchId`, `innings`, `over`, `bucket`, `actualRuns`, `points`, `status`, `createdAt`. Unique compound index `(userId, matchId, innings, over)`.
- **ChatMessages:** `userId`, `userName`, `matchId`, `text`, `timestamp`. Index `(matchId, timestamp: -1)`.

---

## 5. Ball Simulation Flow

1. `simulatorService` runs a singleton `setInterval` (every 3000ms) started once on server boot.
2. Checks `isTicking` guard and `match.simulatorPaused`.
3. Handles `completed` (resets match cycle while preserving monotonic `lastSeq`) and `innings_break` (transitions to 2nd innings).
4. Atomically increments `lastSeq` via `Match.findOneAndUpdate({ matchId }, { $inc: { lastSeq: 1 } }, { new: true })`.
5. Generates delivery, computes legal-ball increment, extras, strike rotation, over completion, and match result via `cricketEngine.ts`.
6. Persists `Ball` and updated `Match` in MongoDB.
7. Scores any pending predictions if the over just completed.
8. Broadcasts `ball` and `match_update` over WebSockets immediately.
9. Triggers asynchronous AI commentary enrichment in the background.

---

## 6. WebSocket Connection Flow

1. Client connects to `/ws?matchId=demo&since=<seq>`.
2. Server validates `matchId` format and existence in MongoDB.
3. Server attaches `pong` listener and 25s heartbeat interval to prune dead connections.
4. Server handles malformed client JSON safely without crashing.

---

## 7. Reconnection & Replay Algorithm (Race-Condition-Free)

```mermaid
sequenceDiagram
  participant C as Client
  participant S as WsManager
  participant DB as MongoDB
  C->>S: Connect /ws?matchId=demo&since=100
  S->>S: Register client in room (isReplaying=true, buffer=[])
  Note over S: Any new live ball (e.g. seq=103) is pushed to client.buffer
  S->>DB: Query Ball where matchId=demo AND seq > 100 ORDER BY seq ASC
  DB-->>S: Balls 101, 102
  S-->>C: Send 101, 102 (update lastSentSeq=102)
  S->>S: Sort buffer, skip seq <= lastSentSeq, send 103
  S->>S: Set isReplaying=false
  S-->>C: Stream future live balls 104, 105...
```

---

## 8. Prediction Lifecycle

- **Submit:** Authenticated fan posts `{ innings, over, bucket }`. Backend rejects if `innings < match.innings` or `over <= match.currentOver` (locked) or if a prediction already exists (HTTP `409` via unique index).
- **Score:** When an over completes, `scoreCompletedOver` sums actual runs for `(matchId, innings, over)` and atomically transitions each prediction with `findOneAndUpdate({ _id, status: 'pending' }, { $set: { status: 'scored', actualRuns, points } })`, guaranteeing idempotency.

---

## 9. Chat Moderation Lifecycle

1. Authenticate user (`requireAuth`).
2. Enforce sliding-window rate limit: max 5 messages per user in 10 seconds (HTTP `429`).
3. Sanitize HTML angle brackets and whitespace.
4. Run deterministic profanity/threat regex check + LLM moderation (`moderateChatMessage`).
5. If rejected: return HTTP `422` without saving or broadcasting.
6. If allowed: save to `ChatMessage` and broadcast `chat` event over WebSockets.

---

## 10. AI Commentary Pipeline

- Never blocks the live scoreboard or WebSocket `ball` broadcast.
- Ball is initially saved and broadcast with a deterministic factual line.
- `enrichBallCommentary` runs asynchronously via Groq (`openai/gpt-oss-20b`, configurable via `GROQ_MODEL`) with 4.5s timeout, 1 retry, Gemini (`gemini-2.0-flash`, configurable via `GEMINI_MODEL`) fallback, and an in-memory cache.
- Once resolved, updates `Ball.commentary` in MongoDB and broadcasts `{ type: 'commentary', seq, data: { commentary } }`.

---

## 11. Ask the Match Grounding Pipeline

1. Receive `{ question }` at `POST /api/matches/:id/ask`.
2. Query `Match` and `Ball` from MongoDB.
3. Compute verified statistics in TypeScript (`gatherMatchFacts`: score, overs, CRR, RRR, top scorer, striker, bowler, partnership, boundaries, last over).
4. Detect out-of-scope/ungrounded questions (weather, career stats, future predictions) and return `"I don't have enough match data to answer that question accurately."`.
5. Pass ONLY the verified JSON facts to the LLM (or return the deterministic backend answer directly if LLM is unavailable).

---

## 12. Security Considerations

- Passwords hashed with `bcryptjs` (cost 10).
- JWTs signed with `JWT_SECRET`; role (`fan` | `admin`) enforced on backend middleware (`requireAdmin`).
- All AI keys (`GROQ_API_KEY`, `GEMINI_API_KEY`) and `MONGODB_URI` stay strictly on the backend.
- Zod input validation, Helmet security headers, and strict CORS origin allowlisting.

---

## 13. Scaling Considerations (Single-Instance & Optional Redis Pub/Sub)

- **Current Single-Instance:** Supports 50+ simultaneous WebSocket clients in-memory via `wsManager.rooms` when `REDIS_URL` is unset.
- **2-Instance Horizontal Scaling (with `REDIS_URL`):**
```mermaid
flowchart LR
  LB["Load Balancer / Sticky WS"] --> N1["API Instance 1 (SIMULATOR_ENABLED=true)"]
  LB --> N2["API Instance 2 (SIMULATOR_ENABLED=false)"]
  N1 <--> R["Redis Pub/Sub (krikbuzz:ws:events)"]
  N2 <--> R
  N1 --> M["MongoDB Atlas"]
  N2 --> M
```
  1. Set `REDIS_URL=redis://...` on all API instances so `wsManager` publishes `ball`, `commentary`, `match_update`, `chat`, and `announcement` events across instances.
  2. Set `SIMULATOR_ENABLED=true` on **only one** leader instance (`SIMULATOR_ENABLED=false` on followers) so deliveries are never duplicated.
  3. **Production Deployment Note:** The live Render deployment currently runs as a single instance (`REDIS_URL` unset); multi-instance deployment is ready via `REDIS_URL` + `SIMULATOR_ENABLED`.

---

## 14. Technical Trade-Offs

- **Native `ws` vs Socket.IO:** Chose native `ws` per challenge spec for minimal frame overhead, direct `/ws?matchId=...&since=...` URL control, and explicit replay buffering.
- **In-Memory Rate Limiter vs Redis:** Chose in-memory sliding window for zero-dependency single-instance simplicity, with a clear migration path to Redis for multi-instance deployments.
- **Deterministic + LLM Hybrid:** Ensures 100% uptime and zero hallucinations even if external LLM APIs rate-limit or time out.
