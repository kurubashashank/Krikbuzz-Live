import { IncomingMessage, Server as HttpServer } from 'http';
import crypto from 'crypto';
import Redis from 'ioredis';
import { URL } from 'url';
import WebSocket, { WebSocketServer } from 'ws';
import { env } from '../config/env';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { logger } from '../utils/logger';

export interface WsBallPayload {
  type: 'ball';
  seq: number;
  data: {
    innings: number;
    over: number;
    ball: number;
    isLegal: boolean;
    runs: number;
    batRuns: number;
    extras: number;
    extraType: string | null;
    wicket: boolean;
    wicketType: string | null;
    batsman: string;
    bowler: string;
    commentary: string;
    timestamp: string;
  };
}

interface ClientState {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
  isReplaying: boolean;
  lastSentSeq: number;
  buffer: WsBallPayload[];
}

class WsManager {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientState>>();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private instanceId = crypto.randomBytes(6).toString('hex');
  private readonly redisChannel = 'krikbuzz:ws:events';

  public init(server: HttpServer): void {
    if (this.wss) return;

    this.wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

    if (env.REDIS_URL) {
      this.initRedisAdapter(env.REDIS_URL);
    }

    this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatInterval = setInterval(() => {
      for (const clients of this.rooms.values()) {
        for (const client of clients) {
          if (!client.isAlive) {
            clients.delete(client);
            client.ws.terminate();
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 25000);

    logger.info('WebSocket server initialized at /ws');
  }

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    let matchId = 'demo';
    let since = 0;

    try {
      const parsedUrl = new URL(req.url || '/ws', 'http://localhost');
      matchId = (parsedUrl.searchParams.get('matchId') || 'demo').trim();
      const sinceParam = parsedUrl.searchParams.get('since');
      since = sinceParam !== null ? parseInt(sinceParam, 10) : 0;
      if (Number.isNaN(since) || since < 0) since = 0;
    } catch {
      ws.close(1008, 'Invalid WebSocket URL');
      return;
    }

    if (!matchId || !/^[a-zA-Z0-9_-]{1,64}$/.test(matchId)) {
      ws.close(1008, 'Invalid matchId');
      return;
    }

    if (!this.rooms.has(matchId)) {
      const matchExists = await Match.exists({ matchId });
      if (!matchExists) {
        ws.close(1008, 'Unknown matchId');
        return;
      }
      if (!this.rooms.has(matchId)) {
        this.rooms.set(matchId, new Set());
      }
    }

    // 1. Register connection for live events FIRST (with buffering enabled)
    const client: ClientState = {
      ws,
      matchId,
      isAlive: true,
      isReplaying: true,
      lastSentSeq: since,
      buffer: [],
    };

    this.rooms.get(matchId)!.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (raw) => {
      // Handle malformed messages safely without crashing server
      try {
        const text = raw.toString();
        const msg = JSON.parse(text) as { type?: string };
        if (msg && msg.type === 'ping' && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'error', error: 'Malformed JSON message' }));
        }
      }
    });

    ws.on('close', () => {
      this.rooms.get(matchId)?.delete(client);
    });

    ws.on('error', () => {
      this.rooms.get(matchId)?.delete(client);
    });

    // 2. Fetch historical events where seq > since in ascending order
    try {
      const missedBalls = await Ball.find({ matchId, seq: { $gt: since } })
        .sort({ seq: 1 })
        .lean();

      for (const b of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (b.seq <= client.lastSentSeq) continue;

        const payload: WsBallPayload = {
          type: 'ball',
          seq: b.seq,
          data: {
            innings: b.innings,
            over: b.over,
            ball: b.ball,
            isLegal: b.isLegal,
            runs: b.runs,
            batRuns: b.batRuns,
            extras: b.extras,
            extraType: b.extraType,
            wicket: b.wicket,
            wicketType: b.wicketType,
            batsman: b.batsman,
            bowler: b.bowler,
            commentary: b.commentary,
            timestamp: new Date(b.timestamp).toISOString(),
          },
        };
        ws.send(JSON.stringify(payload));
        client.lastSentSeq = b.seq;
      }

      // 3. Drain buffered live events in ascending seq order, deduplicating by seq
      client.buffer.sort((a, b) => a.seq - b.seq);
      for (const buffered of client.buffer) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (buffered.seq <= client.lastSentSeq) continue;
        ws.send(JSON.stringify(buffered));
        client.lastSentSeq = buffered.seq;
      }
      client.buffer = [];
      client.isReplaying = false;
    } catch (err) {
      logger.error('WebSocket replay error', {
        matchId,
        error: err instanceof Error ? err.message : String(err),
      });
      client.isReplaying = false;
    }
  }

  private initRedisAdapter(redisUrl: string): void {
    try {
      this.pubClient = new Redis(redisUrl, { maxRetriesPerRequest: 2 });
      this.subClient = new Redis(redisUrl, { maxRetriesPerRequest: 2 });

      this.subClient.subscribe(this.redisChannel, (err) => {
        if (err) {
          logger.warn('Redis subscribe failed; falling back to local WS only', { error: err.message });
        } else {
          logger.info('Redis Pub/Sub WebSocket adapter connected');
        }
      });

      this.subClient.on('message', (_channel, raw) => {
        try {
          const envelope = JSON.parse(raw) as {
            sourceInstanceId: string;
            scope: 'ball' | 'event' | 'global';
            matchId?: string;
            payload: unknown;
          };
          if (envelope.sourceInstanceId === this.instanceId) return;
          if (envelope.scope === 'ball' && envelope.matchId) {
            this.deliverBallLocal(envelope.matchId, envelope.payload as WsBallPayload);
          } else if (envelope.scope === 'event' && envelope.matchId) {
            this.deliverEventLocal(envelope.matchId, envelope.payload as Record<string, unknown>);
          } else if (envelope.scope === 'global') {
            this.deliverGlobalLocal(envelope.payload as Record<string, unknown>);
          }
        } catch {
          // Ignore malformed Redis envelope
        }
      });
    } catch (err) {
      logger.warn('Failed to initialize Redis adapter; using single-instance mode', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private publishRedis(scope: 'ball' | 'event' | 'global', payload: unknown, matchId?: string): void {
    if (!this.pubClient) return;
    const envelope = JSON.stringify({
      sourceInstanceId: this.instanceId,
      scope,
      matchId,
      payload,
    });
    void this.pubClient.publish(this.redisChannel, envelope).catch(() => undefined);
  }

  public broadcastBall(matchId: string, payload: WsBallPayload): void {
    this.deliverBallLocal(matchId, payload);
    this.publishRedis('ball', payload, matchId);
  }

  private deliverBallLocal(matchId: string, payload: WsBallPayload): void {
    const clients = this.rooms.get(matchId);
    if (!clients || clients.size === 0) return;

    const serialized = JSON.stringify(payload);
    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.isReplaying) {
        client.buffer.push(payload);
        continue;
      }

      if (payload.seq <= client.lastSentSeq) continue;
      client.ws.send(serialized);
      client.lastSentSeq = payload.seq;
    }
  }

  public broadcastEvent(matchId: string, event: Record<string, unknown>): void {
    this.deliverEventLocal(matchId, event);
    this.publishRedis('event', event, matchId);
  }

  private deliverEventLocal(matchId: string, event: Record<string, unknown>): void {
    const clients = this.rooms.get(matchId);
    if (!clients || clients.size === 0) return;

    const serialized = JSON.stringify(event);
    for (const client of clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(serialized);
      }
    }
  }

  public broadcastGlobal(event: Record<string, unknown>): void {
    this.deliverGlobalLocal(event);
    this.publishRedis('global', event);
  }

  private deliverGlobalLocal(event: Record<string, unknown>): void {
    const serialized = JSON.stringify(event);
    for (const clients of this.rooms.values()) {
      for (const client of clients) {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(serialized);
        }
      }
    }
  }

  public getConnectedCount(matchId?: string): number {
    if (matchId) {
      return this.rooms.get(matchId)?.size || 0;
    }
    let total = 0;
    for (const set of this.rooms.values()) {
      total += set.size;
    }
    return total;
  }

  public async close(): Promise<void> {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.subClient) {
      await this.subClient.quit().catch(() => undefined);
      this.subClient = null;
    }
    if (this.pubClient) {
      await this.pubClient.quit().catch(() => undefined);
      this.pubClient = null;
    }
    if (this.wss) {
      for (const clients of this.rooms.values()) {
        for (const client of clients) {
          client.ws.terminate();
        }
      }
      this.rooms.clear();
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }
  }
}

export const wsManager = new WsManager();
