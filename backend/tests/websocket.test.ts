import http from 'http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../src/app';
import { ensureDemoMatch } from '../src/services/matchSeed';
import { simulatorService } from '../src/services/simulatorService';
import { wsManager } from '../src/services/wsManager';

interface BallMsg {
  type: string;
  seq: number;
  data: Record<string, unknown>;
}

function connectClient(url: string): Promise<{ ws: WebSocket; messages: BallMsg[] }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages: BallMsg[] = [];
    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString()) as BallMsg;
      if (parsed.type === 'ball') {
        messages.push(parsed);
      }
    });
    ws.on('open', () => resolve({ ws, messages }));
    ws.on('error', reject);
  });
}

function waitFor(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

describe('WebSocket Real-Time & Replay System', () => {
  let server: http.Server;
  let port: number;

  beforeEach(async () => {
    await ensureDemoMatch();
    const app = createApp();
    server = http.createServer(app);
    wsManager.init(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await wsManager.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('broadcasts live balls, replays missed balls on reconnect, and prevents duplicates', async () => {
    const { ws: ws1, messages: msgs1 } = await connectClient(
      `ws://127.0.0.1:${port}/ws?matchId=demo&since=0`
    );

    await simulatorService.tick('demo', {
      batRuns: 1,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });
    await simulatorService.tick('demo', {
      batRuns: 4,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });

    await waitFor(100);
    expect(msgs1.map((m) => m.seq)).toEqual([1, 2]);

    // Disconnect client
    ws1.close();
    await waitFor(50);

    // Emit 2 balls while disconnected
    await simulatorService.tick('demo', {
      batRuns: 2,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });
    await simulatorService.tick('demo', {
      batRuns: 6,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });

    // Reconnect with since=2
    const { ws: ws2, messages: msgs2 } = await connectClient(
      `ws://127.0.0.1:${port}/ws?matchId=demo&since=2`
    );
    await waitFor(100);
    expect(msgs2.map((m) => m.seq)).toEqual([3, 4]);

    // Live ball after reconnect
    await simulatorService.tick('demo', {
      batRuns: 0,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });
    await waitFor(100);
    expect(msgs2.map((m) => m.seq)).toEqual([3, 4, 5]);

    ws2.close();
  });

  it('supports 50 simultaneous WebSocket clients receiving live broadcasts', async () => {
    const clients = await Promise.all(
      Array.from({ length: 50 }, () =>
        connectClient(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`)
      )
    );

    try {
      const deadline = Date.now() + 3000;
      while (wsManager.getConnectedCount('demo') < 50 && Date.now() < deadline) {
        await waitFor(50);
      }
      expect(wsManager.getConnectedCount('demo')).toBe(50);

      await simulatorService.tick('demo', {
        batRuns: 4,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
      });

      await waitFor(250);

      for (const c of clients) {
        expect(c.messages).toHaveLength(1);
        expect(c.messages[0].seq).toBe(1);
      }
    } finally {
      for (const c of clients) {
        c.ws.close();
      }
    }
  });
});
