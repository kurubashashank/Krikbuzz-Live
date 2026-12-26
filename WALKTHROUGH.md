# Krikbuzz Live — Technical Walkthrough Guide

This guide explains the exact implementation in the codebase for a 20-minute technical walkthrough.

---

### 1. How the Backend Simulator Generates a Ball
- Implemented in `backend/src/services/simulatorService.ts` (`SimulatorService.tick`) and `backend/src/services/cricketEngine.ts`.
- On server boot (`backend/src/server.ts`), `simulatorService.start()` registers a singleton `setInterval` every `3000ms` (`SIMULATOR_INTERVAL_MS`).
- An `isTicking` boolean guard prevents overlapping ticks if a DB operation takes longer than 3 seconds, and `started` prevents duplicate intervals.
- `generateRandomDelivery()` produces realistic cricket outcomes: ~4% wides, ~2% no-balls, ~3% byes/leg-byes, ~5% wickets, and weighted bat runs (`0, 1, 2, 3, 4, 6`).
- Legal deliveries (`extraType !== 'wide' && extraType !== 'no_ball'`) increment `legalBalls`, while wides/no-balls add extras without advancing the over count.

### 2. How a Ball Gets a Unique Sequence Number
- Every match document in MongoDB stores `lastSeq`.
- Inside `simulatorService.tick()`, before creating the `Ball` document, we execute:
  `Match.findOneAndUpdate({ matchId }, { $inc: { lastSeq: 1 } }, { new: true })`
- MongoDB's atomic `$inc` guarantees strictly increasing, collision-free sequence numbers, backed by a unique compound index `{ matchId: 1, seq: 1 }` on the `Ball` collection.

### 3. How the Ball Is Persisted
- `Ball.create(...)` writes the complete delivery record (`matchId`, `innings`, `seq`, `over`, `ball`, `isLegal`, `runs`, `batRuns`, `extras`, `extraType`, `wicket`, `wicketType`, `batsman`, `bowler`, `commentary`, `timestamp`) to MongoDB.
- Immediately after, `match.save()` persists the updated scoreboard (`currentScore`, `currentWickets`, `legalBalls`, `currentOver`, `extras`, `striker`, `nonStriker`, `bowler`, `partnership`, `batsmanStats`, `bowlerStats`, `fallOfWickets`, `recentBalls`).

### 4. How WebSocket Broadcasts Work
- Implemented in `backend/src/services/wsManager.ts` using the native `ws` package mounted at `/ws`.
- Clients are grouped in `rooms: Map<string, Set<ClientState>>` keyed by `matchId`.
- When a ball is persisted, `wsManager.broadcastBall(matchId, payload)` serializes `{ type: "ball", seq, data }` once and sends it to every open client in that room.
- A 25-second `ping`/`pong` heartbeat terminates dead connections.

### 5. How Reconnection Retrieves Missed Balls
- On the frontend (`frontend/src/lib/wsClient.ts`), Zustand tracks `lastProcessedSeq` and a `seenSeqs` Set.
- When a socket drops, `wsClient` schedules reconnection with exponential backoff (`1s`, `2s`, `4s`, `8s`, capped at `15s`) and connects to `/ws?matchId=demo&since=${lastProcessedSeq}`.
- The server queries `Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 })` and streams every missed delivery in ascending order.

### 6. How Replay Avoids Race Conditions
- Simply querying the DB *before* subscribing to live events can miss balls emitted during the DB query.
- In `wsManager.handleConnection()`:
  1. The client is registered in `rooms.get(matchId)` **first** with `isReplaying = true` and `buffer = []`.
  2. Any live ball broadcast while the DB query is in flight is pushed into `client.buffer`.
  3. Historical balls (`seq > since`) are fetched and sent in ascending order, updating `client.lastSentSeq`.
  4. `client.buffer` is sorted by `seq`, any item with `seq <= client.lastSentSeq` is skipped (deduplicated), and remaining items are sent.
  5. `client.isReplaying` is set to `false` for normal live streaming.

### 7. How Predictions Lock and Get Scored
- Implemented in `backend/src/services/predictionService.ts`.
- **Locking:** `submitPrediction()` rejects any request where `innings < match.innings` or `innings === match.innings && over <= match.currentOver`.
- **Uniqueness:** A unique compound index `{ userId: 1, matchId: 1, innings: 1, over: 1 }` on `Prediction` prevents duplicate picks at the database level (returning HTTP `409`).
- **Idempotent Scoring:** When an over completes, `scoreCompletedOver()` sums actual runs from `Ball` for that `(matchId, innings, over)`, awards `10` (exact), `3` (adjacent), or `0` points, and uses `Prediction.findOneAndUpdate({ _id, status: 'pending' }, { $set: { status: 'scored', actualRuns, points } })` so no over can ever be scored twice.

### 8. How Chat Rate Limiting Works
- Implemented in `backend/src/controllers/chatController.ts` (`checkRateLimit`).
- Maintains a per-user sliding window of timestamps (`userMessageTimestamps: Map<string, number[]>`).
- On each request, timestamps older than `10,000ms` are filtered out. If `recent.length >= 5`, the server throws `RateLimitError` (HTTP `429`).

### 9. How AI Moderation Works
- Implemented in `backend/src/services/aiService.ts` (`moderateChatMessage`).
- First runs a deterministic regex check (`PROHIBITED_PATTERNS`) for profanity, slurs, and threats so obvious abuse is always blocked even offline.
- Next calls Groq (`llama-3.1-8b-instant`) with Gemini fallback to classify `{ allowed, reason }`.
- If rejected, `postChatMessage` throws `UnprocessableEntityError` (HTTP `422`), and the message is neither saved to MongoDB nor broadcast.

### 10. How Commentary Avoids Blocking the Live Feed
- In `simulatorService.tick()`, the ball is saved with a fast deterministic commentary string and broadcast immediately over WebSockets (`wsManager.broadcastBall`).
- `this.enrichBallCommentary(...)` is invoked asynchronously without `await`. When Groq/Gemini responds, it updates `Ball.commentary` in MongoDB and broadcasts `{ type: "commentary", seq, data: { commentary } }`.

### 11. How Ask the Match Avoids Hallucinating Statistics
- Implemented in `backend/src/services/aiService.ts` (`answerMatchQuestion`).
- Uses a strict **data-grounding pipeline**:
  1. Queries `Match` and `Ball` from MongoDB.
  2. Computes all numbers in TypeScript (`gatherMatchFacts`: score, overs, CRR, RRR, top scorer, partnership, boundaries, last over).
  3. Checks for out-of-scope/ungrounded queries (weather, future winner predictions, external player careers) and returns `"I don't have enough match data to answer that question accurately."`.
  4. Passes ONLY the verified JSON facts to the LLM (or falls back to the deterministic backend answer).

### 12. System Limitations at 100,000 Concurrent Fans
- The current single-instance Node process holds WebSocket rooms, chat rate-limit maps, and the simulator timer in memory.
- At 100,000 concurrent fans, a single process hits file-descriptor, CPU serialization, and memory limits.
- Scaling requires: (1) multiple WS gateway instances coordinated via **Redis Pub/Sub**, (2) a single-leader **simulator worker** with a distributed lock, (3) **Redis-backed rate limiting**, and (4) **MongoDB read replicas** with short-TTL caching for `/api/matches` and `/balls`.

### 13. Admin CMS, Bonus Features & Optional Redis Adapter
- **Admin CMS (`/admin` & `/api/admin/*`):** Protected server-side by `requireAuth` + `requireAdmin`. Every admin mutation (match CRUD, soft-delete/restore, live force-outcome/undo, team/player/series/standings edits, chat moderation, user disable/role changes, announcements, settings) writes to `AdminAuditLog` and broadcasts live updates via `wsManager`. The `demo` match is protected from deletion and permanent stop.
- **AI Innings Summary (`GET /api/matches/:id/innings-summary`):** Computes Top Scorer, Best Bowler, and Turning Point deterministically from stored `Match`/`Ball` records and formats a concise summary with Groq/Gemini + deterministic fallback.
- **Voice Ask & PWA & Wicket Push:** `voice.ts` wraps Web Speech API STT/TTS; `manifest.json` + `sw.js` cache the app shell and last known match/scorecard for offline reloads; `pushService.ts` sends Web Push notifications on wickets when VAPID keys are configured (with in-app `Notification` fallback when omitted).
- **Optional Redis Adapter (`REDIS_URL` + `SIMULATOR_ENABLED`):** Implemented in `wsManager.ts` using `ioredis` pub/sub when `REDIS_URL` is provided, leaving single-instance mode untouched when unset.
