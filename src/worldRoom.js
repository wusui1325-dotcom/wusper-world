export class WorldRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sessions = new Map(); // socketId -> { ws, userId, username, displayName, avatarColor, x, y, z, yaw, pitch, heldBlock }
    this.worldId = null;
  }

  async fetch(request) {
    const url = new URL(request.url);

    // Internal broadcast endpoint when world settings change
    if (url.pathname === '/settings' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      this.broadcast(null, {
        type: 'world_settings',
        allowFriendsJoin: body.allowFriendsJoin,
        mode: body.mode,
        name: body.name,
      });
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.pathname === '/stats') {
      const players = [];
      for (const s of this.sessions.values()) {
        players.push({
          userId: s.userId,
          username: s.username,
          displayName: s.displayName,
          avatarColor: s.avatarColor,
        });
      }
      return new Response(JSON.stringify({ count: players.length, players }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const userId = url.searchParams.get('userId') || 'guest';
    const username = url.searchParams.get('username') || 'Player';
    const displayName = url.searchParams.get('displayName') || username;
    const avatarColor = url.searchParams.get('avatarColor') || '#4ade80';
    const worldId = url.searchParams.get('worldId') || '';
    if (worldId) this.worldId = worldId;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    server.accept();
    const socketId = crypto.randomUUID();
    const session = {
      socketId,
      ws: server,
      userId,
      username,
      displayName,
      avatarColor,
      x: 0,
      y: 34,
      z: 0,
      yaw: 0,
      pitch: 0,
      heldBlock: 1,
    };

    // Close any previous socket for the same userId in this room to prevent ghost clones
    for (const [oldId, oldSess] of this.sessions.entries()) {
      if (oldSess.userId === userId) {
        try { oldSess.ws.close(1000, 'Replaced by new connection'); } catch {}
        this.sessions.delete(oldId);
        this.broadcast(oldId, { type: 'player_leave', userId });
      }
    }

    this.sessions.set(socketId, session);

    // Send existing players to the newly connected client
    const existingPlayers = [];
    for (const [id, s] of this.sessions.entries()) {
      if (id !== socketId) {
        existingPlayers.push({
          userId: s.userId,
          username: s.username,
          displayName: s.displayName,
          avatarColor: s.avatarColor,
          x: s.x,
          y: s.y,
          z: s.z,
          yaw: s.yaw,
          pitch: s.pitch,
          heldBlock: s.heldBlock,
        });
      }
    }

    this.safeSend(server, {
      type: 'init',
      players: existingPlayers,
    });

    // Notify everyone else
    this.broadcast(socketId, {
      type: 'player_join',
      player: {
        userId: session.userId,
        username: session.username,
        displayName: session.displayName,
        avatarColor: session.avatarColor,
        x: session.x,
        y: session.y,
        z: session.z,
        yaw: session.yaw,
        pitch: session.pitch,
        heldBlock: session.heldBlock,
      },
    });

    server.addEventListener('message', (event) => {
      this.handleMessage(socketId, event.data);
    });

    server.addEventListener('close', () => {
      this.handleDisconnect(socketId);
    });

    server.addEventListener('error', () => {
      this.handleDisconnect(socketId);
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  handleMessage(socketId, rawData) {
    const session = this.sessions.get(socketId);
    if (!session) return;

    let msg;
    try {
      msg = JSON.parse(rawData);
    } catch {
      return;
    }

    switch (msg.type) {
      case 'move': {
        session.x = Number(msg.x) || 0;
        session.y = Number(msg.y) || 0;
        session.z = Number(msg.z) || 0;
        session.yaw = Number(msg.yaw) || 0;
        session.pitch = Number(msg.pitch) || 0;
        if (msg.heldBlock !== undefined) session.heldBlock = msg.heldBlock;
        this.broadcast(socketId, {
          type: 'player_move',
          userId: session.userId,
          x: session.x,
          y: session.y,
          z: session.z,
          yaw: session.yaw,
          pitch: session.pitch,
          heldBlock: session.heldBlock,
        });
        break;
      }

      case 'block': {
        const x = Math.floor(Number(msg.x));
        const y = Math.floor(Number(msg.y));
        const z = Math.floor(Number(msg.z));
        const blockId = Math.floor(Number(msg.blockId));
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(blockId)) return;
        if (y < 0 || y > 127) return;

        this.broadcast(socketId, {
          type: 'block_update',
          x,
          y,
          z,
          blockId,
          by: session.displayName,
        });

        // Persist block delta to D1 asynchronously
        if (this.worldId && this.env.DB) {
          const now = Date.now();
          this.state.waitUntil(
            this.env.DB.prepare(
              `INSERT INTO world_blocks (world_id, x, y, z, block_id, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(world_id, x, y, z) DO UPDATE SET block_id = excluded.block_id, updated_at = excluded.updated_at`
            )
              .bind(this.worldId, x, y, z, blockId, now)
              .run()
              .catch(() => {})
          );
        }
        break;
      }

      case 'chat': {
        const text = String(msg.text || '').trim().slice(0, 200);
        if (!text) return;
        this.broadcast(null, {
          type: 'chat',
          userId: session.userId,
          username: session.username,
          displayName: session.displayName,
          avatarColor: session.avatarColor,
          text,
          ts: Date.now(),
        });
        break;
      }

      case 'time': {
        const timeOfDay = Number(msg.timeOfDay);
        if (Number.isFinite(timeOfDay)) {
          this.broadcast(socketId, {
            type: 'time_sync',
            timeOfDay,
          });
        }
        break;
      }

      case 'ping': {
        this.safeSend(session.ws, { type: 'pong', ts: Date.now() });
        break;
      }
    }
  }

  handleDisconnect(socketId) {
    const session = this.sessions.get(socketId);
    if (!session) return;
    this.sessions.delete(socketId);
    this.broadcast(socketId, {
      type: 'player_leave',
      userId: session.userId,
      displayName: session.displayName,
    });
  }

  broadcast(excludeSocketId, payload) {
    const str = JSON.stringify(payload);
    for (const [id, s] of this.sessions.entries()) {
      if (id === excludeSocketId) continue;
      try {
        s.ws.send(str);
      } catch {
        this.sessions.delete(id);
      }
    }
  }

  safeSend(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }
}
