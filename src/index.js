import { WorldRoom } from './worldRoom.js';
export { WorldRoom };

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ONLINE_WINDOW_MS = 120 * 1000; // 2 minutes

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function errorJson(message, status = 400) {
  return json({ error: message }, status);
}

function bufToHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBuf(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBuf(saltHex), iterations: 60000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return bufToHex(bits);
}

function randomHex(bytesLen = 16) {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  return bufToHex(bytes);
}

function generateJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
  return code;
}

async function getAuthUser(request, env) {
  const authHeader = request.headers.get('Authorization') || '';
  let token = '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const url = new URL(request.url);
    token = url.searchParams.get('token') || '';
  }
  if (!token) return null;

  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_color, u.created_at, u.last_seen, u.current_world_id, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`
  )
    .bind(token, now)
    .first();

  if (!row) return null;
  return { ...row, token };
}

async function areFriends(env, userA, userB) {
  if (userA === userB) return true;
  const row = await env.DB.prepare(
    `SELECT id FROM friendships
     WHERE status = 'accepted'
       AND ((user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?))
     LIMIT 1`
  )
    .bind(userA, userB, userB, userA)
    .first();
  return !!row;
}

function sanitizeUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    avatarColor: u.avatar_color,
    createdAt: u.created_at,
    currentWorldId: u.current_world_id || null,
  };
}

function sanitizeWorld(w, extra = {}) {
  return {
    id: w.id,
    ownerId: w.owner_id,
    ownerName: w.owner_display_name || w.owner_username || extra.ownerName || '',
    ownerUsername: w.owner_username || extra.ownerUsername || '',
    name: w.name,
    mode: w.mode,
    terrain: w.terrain || 'classic',
    seed: w.seed,
    joinCode: w.join_code,
    allowFriendsJoin: !!w.allow_friends_join,
    timeOfDay: w.time_of_day ?? 0.28,
    spawn: { x: w.spawn_x ?? 0, y: w.spawn_y ?? 32, z: w.spawn_z ?? 0 },
    createdAt: w.created_at,
    updatedAt: w.updated_at,
    ...extra,
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // WebSocket upgrade for multiplayer world room
    if (path.startsWith('/api/ws/world/')) {
      const worldId = path.slice('/api/ws/world/'.length);
      if (!worldId) return errorJson('Missing worldId', 400);

      const user = await getAuthUser(request, env);
      if (!user) return errorJson('請先登入以連線至多人世界', 401);

      const world = await env.DB.prepare('SELECT * FROM worlds WHERE id = ?').bind(worldId).first();
      if (!world) return errorJson('找不到此世界', 404);

      if (world.owner_id !== user.id) {
        if (!world.allow_friends_join) {
          return errorJson('房主目前未開放好友加入', 403);
        }
      }

      const id = env.WORLD_ROOM.idFromName(worldId);
      const stub = env.WORLD_ROOM.get(id);
      const doUrl = new URL('https://world-room/ws');
      doUrl.searchParams.set('worldId', worldId);
      doUrl.searchParams.set('userId', user.id);
      doUrl.searchParams.set('username', user.username);
      doUrl.searchParams.set('displayName', user.display_name);
      doUrl.searchParams.set('avatarColor', user.avatar_color);
      return stub.fetch(new Request(doUrl.toString(), request));
    }

    // API routes
    if (path.startsWith('/api/')) {
      try {
        return await handleApi(request, env, ctx, url, path, method);
      } catch (err) {
        console.error('API Error:', err);
        return errorJson(err?.message || '伺服器內部錯誤', 500);
      }
    }

    // Static assets (frontend)
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Wusper World API Ready', { status: 200 });
  },
};

async function handleApi(request, env, ctx, url, path, method) {
  if (path === '/api/health' && method === 'GET') {
    return json({ ok: true, service: 'wusper-world', time: Date.now() });
  }

  // ==================== AUTH ====================
  if (path === '/api/auth/register' && method === 'POST') {
    const body = await request.json().catch(() => null);
    if (!body) return errorJson('無效的請求格式');

    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const displayName = String(body.displayName || username).trim().slice(0, 24) || username;
    const avatarColor = /^#[0-9a-fA-F]{6}$/.test(body.avatarColor || '') ? body.avatarColor : '#4ade80';

    if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
      return errorJson('帳號名稱須為 3-20 字元的英數字、底線或連字號');
    }
    if (password.length < 4 || password.length > 72) {
      return errorJson('密碼長度須為 4-72 字元');
    }

    const existing = await env.DB.prepare('SELECT id FROM users WHERE username_lower = ?')
      .bind(username.toLowerCase())
      .first();
    if (existing) return errorJson('此帳號名稱已被註冊', 409);

    const userId = crypto.randomUUID();
    const salt = randomHex(16);
    const passHash = await hashPassword(password, salt);
    const now = Date.now();
    const token = randomHex(32);

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO users (id, username, username_lower, display_name, password_hash, password_salt, avatar_color, created_at, last_seen)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(userId, username, username.toLowerCase(), displayName, passHash, salt, avatarColor, now, now),
      env.DB.prepare(
        `INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`
      ).bind(token, userId, now, now + SESSION_TTL_MS),
    ]);

    return json({
      token,
      user: { id: userId, username, displayName, avatarColor, createdAt: now, currentWorldId: null },
    });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await request.json().catch(() => null);
    if (!body) return errorJson('無效的請求格式');

    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) return errorJson('請輸入帳號與密碼');

    const user = await env.DB.prepare('SELECT * FROM users WHERE username_lower = ?')
      .bind(username.toLowerCase())
      .first();
    if (!user) return errorJson('帳號或密碼錯誤', 401);

    const computed = await hashPassword(password, user.password_salt);
    if (computed !== user.password_hash) return errorJson('帳號或密碼錯誤', 401);

    const now = Date.now();
    const token = randomHex(32);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .bind(token, user.id, now, now + SESSION_TTL_MS),
      env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(now, user.id),
    ]);

    return json({ token, user: sanitizeUser(user) });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const user = await getAuthUser(request, env);
    if (user) {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(user.token),
        env.DB.prepare('UPDATE users SET current_world_id = NULL WHERE id = ?').bind(user.id),
      ]);
    }
    return json({ ok: true });
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ user: null });
    ctx.waitUntil(env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(Date.now(), user.id).run());
    return json({ user: sanitizeUser(user) });
  }

  if (path === '/api/auth/profile' && method === 'PATCH') {
    const user = await getAuthUser(request, env);
    if (!user) return errorJson('請先登入', 401);
    const body = await request.json().catch(() => ({}));
    const displayName = String(body.displayName || user.display_name).trim().slice(0, 24) || user.username;
    const avatarColor = /^#[0-9a-fA-F]{6}$/.test(body.avatarColor || '') ? body.avatarColor : user.avatar_color;
    await env.DB.prepare('UPDATE users SET display_name = ?, avatar_color = ? WHERE id = ?')
      .bind(displayName, avatarColor, user.id)
      .run();
    return json({ user: { ...sanitizeUser(user), displayName, avatarColor } });
  }

  // ==================== AUTH REQUIRED BELOW ====================
  const user = await getAuthUser(request, env);
  if (!user) return errorJson('請先登入帳號', 401);

  // Heartbeat
  ctx.waitUntil(env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(Date.now(), user.id).run());

  // ==================== FRIENDS ====================
  if (path === '/api/users/search' && method === 'GET') {
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    if (q.length < 1) return json({ users: [] });
    const rows = await env.DB.prepare(
      `SELECT id, username, display_name, avatar_color, last_seen
       FROM users
       WHERE id != ? AND (username_lower LIKE ? OR LOWER(display_name) LIKE ?)
       LIMIT 12`
    )
      .bind(user.id, `%${q}%`, `%${q}%`)
      .all();
    return json({
      users: (rows.results || []).map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.display_name,
        avatarColor: u.avatar_color,
        online: Date.now() - (u.last_seen || 0) < ONLINE_WINDOW_MS,
      })),
    });
  }

  if (path === '/api/friends' && method === 'GET') {
    const now = Date.now();
    // Accepted friends
    const acceptedRows = await env.DB.prepare(
      `SELECT f.id AS friendship_id, u.id, u.username, u.display_name, u.avatar_color, u.last_seen, u.current_world_id,
              w.id AS world_id, w.name AS world_name, w.mode AS world_mode, w.allow_friends_join, w.join_code, w.owner_id AS world_owner_id
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
       LEFT JOIN worlds w ON w.id = u.current_world_id
       WHERE f.status = 'accepted' AND (f.user_id = ? OR f.friend_id = ?)
       ORDER BY u.last_seen DESC`
    )
      .bind(user.id, user.id, user.id)
      .all();

    const incomingRows = await env.DB.prepare(
      `SELECT f.id AS request_id, f.created_at, u.id, u.username, u.display_name, u.avatar_color
       FROM friendships f
       JOIN users u ON u.id = f.user_id
       WHERE f.friend_id = ? AND f.status = 'pending'
       ORDER BY f.created_at DESC`
    )
      .bind(user.id)
      .all();

    const outgoingRows = await env.DB.prepare(
      `SELECT f.id AS request_id, f.created_at, u.id, u.username, u.display_name, u.avatar_color
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ? AND f.status = 'pending'
       ORDER BY f.created_at DESC`
    )
      .bind(user.id)
      .all();

    const friends = (acceptedRows.results || []).map((r) => {
      const online = now - (r.last_seen || 0) < ONLINE_WINDOW_MS;
      const inWorld = !!(r.world_id && online);
      const canJoin = !!(inWorld && r.allow_friends_join);
      return {
        friendshipId: r.friendship_id,
        id: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarColor: r.avatar_color,
        online,
        inWorld,
        canJoin,
        activeWorld: r.world_id
          ? {
              id: r.world_id,
              name: r.world_name,
              mode: r.world_mode,
              allowFriendsJoin: !!r.allow_friends_join,
              joinCode: r.allow_friends_join ? r.join_code : null,
            }
          : null,
      };
    });

    return json({
      friends,
      incoming: (incomingRows.results || []).map((r) => ({
        requestId: r.request_id,
        userId: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarColor: r.avatar_color,
        createdAt: r.created_at,
      })),
      outgoing: (outgoingRows.results || []).map((r) => ({
        requestId: r.request_id,
        userId: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarColor: r.avatar_color,
        createdAt: r.created_at,
      })),
    });
  }

  if (path === '/api/friends/request' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const targetUsername = String(body.username || '').trim().toLowerCase();
    if (!targetUsername) return errorJson('請輸入好友帳號名稱');

    const target = await env.DB.prepare('SELECT id, username, display_name FROM users WHERE username_lower = ?')
      .bind(targetUsername)
      .first();
    if (!target) return errorJson('找不到該使用者帳號', 404);
    if (target.id === user.id) return errorJson('無法新增自己為好友');

    const existing = await env.DB.prepare(
      `SELECT * FROM friendships
       WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)
       LIMIT 1`
    )
      .bind(user.id, target.id, target.id, user.id)
      .first();

    const now = Date.now();
    if (existing) {
      if (existing.status === 'accepted') return errorJson('你們已經是好友了', 409);
      // If the other person already sent us a request, auto-accept!
      if (existing.user_id === target.id && existing.status === 'pending') {
        await env.DB.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?')
          .bind('accepted', now, existing.id)
          .run();
        return json({ ok: true, status: 'accepted', message: `已與 ${target.display_name} 成為好友！` });
      }
      return errorJson('已經寄出好友邀請，請等待對方確認', 409);
    }

    await env.DB.prepare(
      `INSERT INTO friendships (id, user_id, friend_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)`
    )
      .bind(crypto.randomUUID(), user.id, target.id, now, now)
      .run();

    return json({ ok: true, status: 'pending', message: `已向 ${target.display_name} 寄出好友邀請` });
  }

  if (path === '/api/friends/respond' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const requestId = String(body.requestId || '');
    const action = body.action === 'accept' ? 'accept' : 'reject';

    const reqRow = await env.DB.prepare(
      `SELECT * FROM friendships WHERE id = ? AND friend_id = ? AND status = 'pending'`
    )
      .bind(requestId, user.id)
      .first();
    if (!reqRow) return errorJson('找不到該好友邀請', 404);

    if (action === 'accept') {
      await env.DB.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?')
        .bind('accepted', Date.now(), requestId)
        .run();
      return json({ ok: true, status: 'accepted' });
    } else {
      await env.DB.prepare('DELETE FROM friendships WHERE id = ?').bind(requestId).run();
      return json({ ok: true, status: 'rejected' });
    }
  }

  if (path.startsWith('/api/friends/') && method === 'DELETE') {
    const friendId = path.slice('/api/friends/'.length);
    await env.DB.prepare(
      `DELETE FROM friendships
       WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)`
    )
      .bind(user.id, friendId, friendId, user.id)
      .run();
    return json({ ok: true });
  }

  // ==================== WORLDS ====================
  if (path === '/api/worlds' && method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT w.*, u.username AS owner_username, u.display_name AS owner_display_name
       FROM worlds w
       JOIN users u ON u.id = w.owner_id
       WHERE w.owner_id = ?
       ORDER BY w.updated_at DESC`
    )
      .bind(user.id)
      .all();

    return json({
      worlds: (rows.results || []).map((w) => sanitizeWorld(w, { isOwner: true })),
    });
  }

  if (path === '/api/worlds' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name || '我的新世界').trim().slice(0, 32) || '我的新世界';
    const mode = body.mode === 'creative' ? 'creative' : 'survival';
    const terrain = ['classic', 'islands', 'flat'].includes(body.terrain) ? body.terrain : 'classic';
    const seedInput = body.seed !== undefined && body.seed !== '' ? Number(body.seed) : Math.floor(Math.random() * 2147483647);
    const seed = Number.isFinite(seedInput) ? Math.floor(Math.abs(seedInput)) % 2147483647 : Math.floor(Math.random() * 2147483647);
    const allowFriendsJoin = body.allowFriendsJoin === false ? 0 : 1;

    const worldId = crypto.randomUUID();
    const joinCode = generateJoinCode();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO worlds (id, owner_id, name, mode, terrain, seed, join_code, allow_friends_join, time_of_day, spawn_x, spawn_y, spawn_z, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.28, 0, 34, 0, ?, ?)`
    )
      .bind(worldId, user.id, name, mode, terrain, seed, joinCode, allowFriendsJoin, now, now)
      .run();

    const created = await env.DB.prepare('SELECT * FROM worlds WHERE id = ?').bind(worldId).first();
    return json({
      world: sanitizeWorld(created, {
        isOwner: true,
        ownerName: user.display_name,
        ownerUsername: user.username,
      }),
    });
  }

  if (path === '/api/worlds/friends-online' && method === 'GET') {
    const now = Date.now();
    // Get all worlds owned by accepted friends where allow_friends_join = 1
    const rows = await env.DB.prepare(
      `SELECT w.*, u.username AS owner_username, u.display_name AS owner_display_name, u.avatar_color AS owner_color,
              u.last_seen AS owner_last_seen, u.current_world_id AS owner_current_world
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
       JOIN worlds w ON w.owner_id = u.id
       WHERE f.status = 'accepted'
         AND (f.user_id = ? OR f.friend_id = ?)
         AND w.allow_friends_join = 1
       ORDER BY (CASE WHEN u.current_world_id = w.id AND (? - u.last_seen) < ? THEN 1 ELSE 0 END) DESC, w.updated_at DESC
       LIMIT 30`
    )
      .bind(user.id, user.id, user.id, now, ONLINE_WINDOW_MS)
      .all();

    const worlds = (rows.results || []).map((w) => {
      const ownerOnline = now - (w.owner_last_seen || 0) < ONLINE_WINDOW_MS;
      const hostInWorld = ownerOnline && w.owner_current_world === w.id;
      return sanitizeWorld(w, {
        isOwner: false,
        ownerColor: w.owner_color,
        ownerOnline,
        hostInWorld,
      });
    });

    return json({ worlds });
  }

  if (path === '/api/worlds/join-by-code' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) return errorJson('請輸入世界代碼');

    const world = await env.DB.prepare(
      `SELECT w.*, u.username AS owner_username, u.display_name AS owner_display_name
       FROM worlds w
       JOIN users u ON u.id = w.owner_id
       WHERE w.join_code = ?`
    )
      .bind(code)
      .first();

    if (!world) return errorJson('找不到對應此代碼的世界', 404);
    if (world.owner_id !== user.id && !world.allow_friends_join) {
      return errorJson('房主目前關閉了多人加入權限', 403);
    }

    return json({ world: sanitizeWorld(world, { isOwner: world.owner_id === user.id }) });
  }

  // Single world routes: /api/worlds/:id[/...]
  const worldMatch = path.match(/^\/api\/worlds\/([^/]+)(?:\/([^/]+))?$/);
  if (worldMatch) {
    const worldId = worldMatch[1];
    const subAction = worldMatch[2] || '';

    const world = await env.DB.prepare(
      `SELECT w.*, u.username AS owner_username, u.display_name AS owner_display_name
       FROM worlds w
       JOIN users u ON u.id = w.owner_id
       WHERE w.id = ?`
    )
      .bind(worldId)
      .first();

    if (!world) return errorJson('找不到該世界', 404);
    const isOwner = world.owner_id === user.id;

    // GET /api/worlds/:id — Load world + block deltas + player state
    if (!subAction && method === 'GET') {
      if (!isOwner && !world.allow_friends_join) {
        return errorJson('房主目前未開放好友加入此世界', 403);
      }

      const [blocksRes, playerState] = await Promise.all([
        env.DB.prepare('SELECT x, y, z, block_id FROM world_blocks WHERE world_id = ?').bind(worldId).all(),
        env.DB.prepare('SELECT * FROM world_players WHERE world_id = ? AND user_id = ?').bind(worldId, user.id).first(),
      ]);

      // Mark user as currently playing in this world
      const now = Date.now();
      ctx.waitUntil(
        env.DB.batch([
          env.DB.prepare('UPDATE users SET current_world_id = ?, last_seen = ? WHERE id = ?').bind(worldId, now, user.id),
          env.DB.prepare('UPDATE worlds SET updated_at = ? WHERE id = ?').bind(now, worldId),
        ])
      );

      return json({
        world: sanitizeWorld(world, { isOwner }),
        blocks: (blocksRes.results || []).map((b) => [b.x, b.y, b.z, b.block_id]),
        playerState: playerState
          ? {
              x: playerState.pos_x,
              y: playerState.pos_y,
              z: playerState.pos_z,
              yaw: playerState.yaw,
              pitch: playerState.pitch,
              health: playerState.health,
              hunger: playerState.hunger,
              inventory: JSON.parse(playerState.inventory_json || '[]'),
              hotbarSlot: playerState.hotbar_slot || 0,
            }
          : null,
      });
    }

    // POST /api/worlds/:id/leave
    if (subAction === 'leave' && method === 'POST') {
      await env.DB.prepare('UPDATE users SET current_world_id = NULL WHERE id = ?').bind(user.id).run();
      return json({ ok: true });
    }

    // PATCH /api/worlds/:id/settings
    if (subAction === 'settings' && method === 'PATCH') {
      if (!isOwner) return errorJson('只有房主可以修改世界設定', 403);
      const body = await request.json().catch(() => ({}));
      const allowFriendsJoin =
        body.allowFriendsJoin !== undefined ? (body.allowFriendsJoin ? 1 : 0) : world.allow_friends_join;
      const mode = body.mode === 'creative' || body.mode === 'survival' ? body.mode : world.mode;
      const name = body.name ? String(body.name).trim().slice(0, 32) : world.name;
      const timeOfDay = Number.isFinite(Number(body.timeOfDay)) ? Number(body.timeOfDay) : world.time_of_day;

      await env.DB.prepare(
        `UPDATE worlds SET allow_friends_join = ?, mode = ?, name = ?, time_of_day = ?, updated_at = ? WHERE id = ?`
      )
        .bind(allowFriendsJoin, mode, name, timeOfDay, Date.now(), worldId)
        .run();

      // Notify connected Durable Object room
      const doId = env.WORLD_ROOM.idFromName(worldId);
      const stub = env.WORLD_ROOM.get(doId);
      ctx.waitUntil(
        stub.fetch('https://world-room/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ allowFriendsJoin: !!allowFriendsJoin, mode, name }),
        })
      );

      return json({
        ok: true,
        world: sanitizeWorld({ ...world, allow_friends_join: allowFriendsJoin, mode, name, time_of_day: timeOfDay }, { isOwner: true }),
      });
    }

    // POST /api/worlds/:id/save-player
    if (subAction === 'save-player' && method === 'POST') {
      if (!isOwner && !world.allow_friends_join) {
        return errorJson('無權限儲存至此世界', 403);
      }
      const body = await request.json().catch(() => ({}));
      const now = Date.now();
      const stmts = [
        env.DB.prepare(
          `INSERT INTO world_players (world_id, user_id, pos_x, pos_y, pos_z, yaw, pitch, health, hunger, inventory_json, hotbar_slot, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(world_id, user_id) DO UPDATE SET
             pos_x = excluded.pos_x, pos_y = excluded.pos_y, pos_z = excluded.pos_z,
             yaw = excluded.yaw, pitch = excluded.pitch,
             health = excluded.health, hunger = excluded.hunger,
             inventory_json = excluded.inventory_json, hotbar_slot = excluded.hotbar_slot,
             updated_at = excluded.updated_at`
        ).bind(
          worldId,
          user.id,
          Number(body.x) || 0,
          Number(body.y) || 34,
          Number(body.z) || 0,
          Number(body.yaw) || 0,
          Number(body.pitch) || 0,
          Number(body.health ?? 20),
          Number(body.hunger ?? 20),
          JSON.stringify(Array.isArray(body.inventory) ? body.inventory : []),
          Math.floor(Number(body.hotbarSlot) || 0),
          now
        ),
        env.DB.prepare('UPDATE users SET last_seen = ?, current_world_id = ? WHERE id = ?').bind(now, worldId, user.id),
      ];

      if (isOwner && Number.isFinite(Number(body.timeOfDay))) {
        stmts.push(
          env.DB.prepare('UPDATE worlds SET time_of_day = ?, updated_at = ? WHERE id = ?')
            .bind(Number(body.timeOfDay), now, worldId)
        );
      }

      // Optional batch block sync (fallback if WS dropped)
      if (Array.isArray(body.blocks) && body.blocks.length > 0) {
        for (const b of body.blocks.slice(0, 100)) {
          if (Array.isArray(b) && b.length === 4) {
            stmts.push(
              env.DB.prepare(
                `INSERT INTO world_blocks (world_id, x, y, z, block_id, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON CONFLICT(world_id, x, y, z) DO UPDATE SET block_id = excluded.block_id, updated_at = excluded.updated_at`
              ).bind(worldId, Math.floor(b[0]), Math.floor(b[1]), Math.floor(b[2]), Math.floor(b[3]), now)
            );
          }
        }
      }

      await env.DB.batch(stmts);
      return json({ ok: true, savedAt: now });
    }

    // DELETE /api/worlds/:id
    if (!subAction && method === 'DELETE') {
      if (!isOwner) return errorJson('只有房主可以刪除世界', 403);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM world_blocks WHERE world_id = ?').bind(worldId),
        env.DB.prepare('DELETE FROM world_players WHERE world_id = ?').bind(worldId),
        env.DB.prepare('UPDATE users SET current_world_id = NULL WHERE current_world_id = ?').bind(worldId),
        env.DB.prepare('DELETE FROM worlds WHERE id = ?').bind(worldId),
      ]);
      return json({ ok: true });
    }
  }

  return errorJson('找不到 API 路徑', 404);
}
