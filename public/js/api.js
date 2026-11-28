const TOKEN_KEY = 'wusper_world_token';
const LOCAL_WORLDS_KEY = 'wusper_world_local_saves';

class ApiClient {
  constructor() {
    this.token = localStorage.getItem(TOKEN_KEY) || '';
    this.user = null;
  }

  setToken(token) {
    this.token = token || '';
    if (this.token) localStorage.setItem(TOKEN_KEY, this.token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  async req(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (opts.body && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `請求失敗 (${res.status})`);
    }
    return data;
  }

  // Auth
  async me() {
    if (!this.token) return null;
    try {
      const data = await this.req('/api/auth/me');
      this.user = data.user;
      if (!this.user) this.setToken('');
      return this.user;
    } catch {
      this.setToken('');
      this.user = null;
      return null;
    }
  }

  async register(username, password, displayName, avatarColor) {
    const data = await this.req('/api/auth/register', {
      method: 'POST',
      body: { username, password, displayName, avatarColor },
    });
    this.setToken(data.token);
    this.user = data.user;
    return data.user;
  }

  async login(username, password) {
    const data = await this.req('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    this.setToken(data.token);
    this.user = data.user;
    return data.user;
  }

  async logout() {
    try { await this.req('/api/auth/logout', { method: 'POST' }); } catch {}
    this.setToken('');
    this.user = null;
  }

  async updateProfile(displayName, avatarColor) {
    const data = await this.req('/api/auth/profile', {
      method: 'PATCH',
      body: { displayName, avatarColor },
    });
    this.user = data.user;
    return data.user;
  }

  // Friends
  async getFriends() {
    return this.req('/api/friends');
  }

  async searchUsers(q) {
    return this.req(`/api/users/search?q=${encodeURIComponent(q)}`);
  }

  async sendFriendRequest(username) {
    return this.req('/api/friends/request', { method: 'POST', body: { username } });
  }

  async respondFriendRequest(requestId, action) {
    return this.req('/api/friends/respond', { method: 'POST', body: { requestId, action } });
  }

  async removeFriend(friendId) {
    return this.req(`/api/friends/${encodeURIComponent(friendId)}`, { method: 'DELETE' });
  }

  // Cloud Worlds
  async listWorlds() {
    if (!this.user) return { worlds: this.getLocalWorlds() };
    return this.req('/api/worlds');
  }

  async createWorld({ name, mode, terrain, seed, allowFriendsJoin }) {
    if (!this.user) {
      const world = {
        id: 'local_' + Math.random().toString(36).slice(2, 10),
        isLocal: true,
        isOwner: true,
        ownerName: '本機訪客',
        name: name || '本機世界',
        mode: mode === 'creative' ? 'creative' : 'survival',
        terrain: terrain || 'classic',
        seed: seed ? Math.floor(Math.abs(Number(seed))) % 2147483647 : Math.floor(Math.random() * 2147483647),
        joinCode: 'LOCAL',
        allowFriendsJoin: false,
        timeOfDay: 0.28,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const saves = this.getLocalWorlds();
      saves.unshift(world);
      localStorage.setItem(LOCAL_WORLDS_KEY, JSON.stringify(saves));
      return { world };
    }
    return this.req('/api/worlds', {
      method: 'POST',
      body: { name, mode, terrain, seed, allowFriendsJoin },
    });
  }

  async loadWorld(worldId) {
    if (worldId.startsWith('local_')) {
      const saves = this.getLocalWorlds();
      const world = saves.find((w) => w.id === worldId);
      if (!world) throw new Error('找不到本機存檔');
      const raw = localStorage.getItem(`wusper_world_data_${worldId}`);
      const parsed = raw ? JSON.parse(raw) : { blocks: [], playerState: null };
      return { world, blocks: parsed.blocks || [], playerState: parsed.playerState || null };
    }
    return this.req(`/api/worlds/${encodeURIComponent(worldId)}`);
  }

  async savePlayerState(worldId, state) {
    if (worldId.startsWith('local_')) {
      const key = `wusper_world_data_${worldId}`;
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : { blocks: [], playerState: null };
      const map = new Map((parsed.blocks || []).map((b) => [`${b[0]},${b[1]},${b[2]}`, b]));
      if (Array.isArray(state.blocks)) {
        for (const b of state.blocks) map.set(`${b[0]},${b[1]},${b[2]}`, b);
      }
      parsed.blocks = [...map.values()];
      parsed.playerState = {
        x: state.x, y: state.y, z: state.z,
        yaw: state.yaw, pitch: state.pitch,
        health: state.health, hunger: state.hunger,
        inventory: state.inventory, hotbarSlot: state.hotbarSlot,
      };
      localStorage.setItem(key, JSON.stringify(parsed));
      const saves = this.getLocalWorlds();
      const idx = saves.findIndex((w) => w.id === worldId);
      if (idx >= 0) {
        saves[idx].updatedAt = Date.now();
        saves[idx].timeOfDay = state.timeOfDay ?? saves[idx].timeOfDay;
        localStorage.setItem(LOCAL_WORLDS_KEY, JSON.stringify(saves));
      }
      return { ok: true };
    }
    return this.req(`/api/worlds/${encodeURIComponent(worldId)}/save-player`, {
      method: 'POST',
      body: state,
    });
  }

  async leaveWorld(worldId) {
    if (worldId.startsWith('local_') || !this.user) return { ok: true };
    return this.req(`/api/worlds/${encodeURIComponent(worldId)}/leave`, { method: 'POST' }).catch(() => {});
  }

  async updateWorldSettings(worldId, settings) {
    if (worldId.startsWith('local_')) {
      const saves = this.getLocalWorlds();
      const idx = saves.findIndex((w) => w.id === worldId);
      if (idx >= 0) {
        Object.assign(saves[idx], settings, { updatedAt: Date.now() });
        localStorage.setItem(LOCAL_WORLDS_KEY, JSON.stringify(saves));
        return { ok: true, world: saves[idx] };
      }
      return { ok: false };
    }
    return this.req(`/api/worlds/${encodeURIComponent(worldId)}/settings`, {
      method: 'PATCH',
      body: settings,
    });
  }

  async deleteWorld(worldId) {
    if (worldId.startsWith('local_')) {
      const saves = this.getLocalWorlds().filter((w) => w.id !== worldId);
      localStorage.setItem(LOCAL_WORLDS_KEY, JSON.stringify(saves));
      localStorage.removeItem(`wusper_world_data_${worldId}`);
      return { ok: true };
    }
    return this.req(`/api/worlds/${encodeURIComponent(worldId)}`, { method: 'DELETE' });
  }

  async getFriendWorlds() {
    if (!this.user) return { worlds: [] };
    return this.req('/api/worlds/friends-online');
  }

  async joinWorldByCode(code) {
    return this.req('/api/worlds/join-by-code', { method: 'POST', body: { code } });
  }

  getLocalWorlds() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_WORLDS_KEY) || '[]');
    } catch {
      return [];
    }
  }
}

export const api = new ApiClient();
