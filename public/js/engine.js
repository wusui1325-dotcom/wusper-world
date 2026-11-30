import * as THREE from 'three';
import { BLOCK, ITEM, BLOCK_DEFS, ITEM_DEFS, getDef, isPlaceableBlock, RECIPES, getTextureAtlas } from './textures.js';
import { VoxelWorld } from './world.js';
import { RemotePlayer, MobManager, ParticleManager, AtmosphereSystem, ProjectileManager } from './entities.js';
import { getBiome } from './noise.js';
import { sound } from './audio.js';
import { api } from './api.js';

const PLAYER_HALF_W = 0.3;
const PLAYER_HEIGHT = 1.75;
const STAND_EYE_HEIGHT = 1.56;
const CROUCH_EYE_HEIGHT = 1.24;

export class GameEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches);
    this.touchControlsEnabled = this.isTouchDevice;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0xa6dcf8, 0.0115);

    this.graphicsQuality = localStorage.getItem('wusper_world_quality') || (this.isTouchDevice ? 'medium' : 'high');
    this.emberTimer = 0;

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 240);
    this.scene.add(this.camera);

    // First-person held item / hand viewmodel
    this.handGroup = new THREE.Group();
    this.handGroup.position.set(0.46, -0.36, -0.62);
    this.handMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshLambertMaterial({ color: 0xf1c27d })
    );
    this.handMesh.rotation.set(0.22, -0.5, 0.1);
    this.handGroup.add(this.handMesh);
    this.camera.add(this.handGroup);
    this.handSwing = 0;
    this.walkBob = 0;
    this.lastHeldId = -1;
    this.heldTextureCache = new Map();

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x4b5563, 0.82);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
    this.sunLight.position.set(40, 80, 30);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const sExtent = 44;
    this.sunLight.shadow.camera.left = -sExtent;
    this.sunLight.shadow.camera.right = sExtent;
    this.sunLight.shadow.camera.top = sExtent;
    this.sunLight.shadow.camera.bottom = -sExtent;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sun & Moon
    this.sunMesh = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9), new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false }));
    this.moonMesh = new THREE.Mesh(new THREE.BoxGeometry(6.5, 6.5, 6.5), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false }));
    this.scene.add(this.sunMesh, this.moonMesh);

    this.atmosphere = new AtmosphereSystem(this.scene);
    const atlasForAniso = getTextureAtlas();
    atlasForAniso.texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.applyGraphicsQuality(this.graphicsQuality);

    // Selection wireframe + 3D crack overlay
    const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.008, 1.008, 1.008));
    this.highlightMesh = new THREE.LineSegments(boxGeo, new THREE.LineBasicMaterial({ color: 0x0f172a, linewidth: 2 }));
    this.highlightMesh.visible = false;
    this.scene.add(this.highlightMesh);

    const atlas = getTextureAtlas();
    this.crackMat = new THREE.MeshBasicMaterial({
      map: atlas.crackTextures[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    });
    this.crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), this.crackMat);
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);

    // State
    this.mode = 'menu';
    this.paused = false;
    this.inventoryOpen = false;
    this.chatOpen = false;
    this.dead = false;
    this.debugOpen = false;
    this.layoutEditing = false;

    this.worldMeta = null;
    this.world = null;
    this.mobs = null;
    this.projectiles = null;
    this.particles = new ParticleManager(this.scene);
    this.remotePlayers = new Map();
    this.ws = null;
    this.wsTimer = 0;

    // Player state
    this.pos = new THREE.Vector3(0.5, 34, 0.5);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.customSpawn = null;
    this.yaw = 0;
    this.pitch = 0;
    this.eyeHeight = STAND_EYE_HEIGHT;
    this.onGround = false;
    this.inWater = false;
    this.wasInWater = false;
    this.headUnderwater = false;
    this.onLadder = false;
    this.flying = false;
    this.crouching = false;
    this.lastSpaceTime = 0;
    this.fallStartY = null;

    this.health = 20;
    this.hunger = 20;
    this.oxygen = 10;
    this.drownTimer = 0;
    this.xp = 0;
    this.level = 0;
    this.hungerTimer = 0;
    this.regenTimer = 0;
    this.stepTimer = 0;
    this.timeOfDay = 0.28;

    this.inventory = new Array(36).fill(null);
    this.hotbarSlot = 0;

    // Input state
    this.keys = new Set();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.miningTarget = null;
    this.miningProgress = 0;
    this.placeCooldown = 0;
    this.creativeBreakCooldown = 0;
    this.sensitivity = 0.0022;

    // Mobile Split-Screen Touch State
    this.longPressMs = Number(localStorage.getItem('wusper_world_longpress_ms')) || 260;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchJump = false;
    this.touchCrouch = false;
    this.touchMining = false;

    this.joyTouchId = null;
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyMaxRadius = 46;

    this.rightTouchId = null;
    this.rightStartX = 0;
    this.rightStartY = 0;
    this.rightLastX = 0;
    this.rightLastY = 0;
    this.rightStartTime = 0;
    this.rightDragged = false;
    this.rightLongPressTriggered = false;
    this.rightLongPressTimer = null;

    this.saveTimer = 0;
    this.hudTimer = 0;
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.fps = 60;

    this.menuAngle = 0;
    this.menuWorld = null;
    this.initMenuPanorama();

    this.bindEvents();
    this.lastTime = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  isControlActive() {
    if (this.mode !== 'playing' || this.paused || this.inventoryOpen || this.chatOpen || this.dead || this.layoutEditing) return false;
    if (this.touchControlsEnabled) return true;
    return document.pointerLockElement === this.canvas;
  }

  setTouchControlsEnabled(enabled) {
    this.touchControlsEnabled = !!enabled;
    if (this.touchControlsEnabled) this.exitPointerLock();
    this.resetTouchStates();
    this.emitHud(true);
  }

  setLongPressMs(ms) {
    this.longPressMs = Math.max(120, Math.min(700, Math.round(Number(ms) || 260)));
    localStorage.setItem('wusper_world_longpress_ms', String(this.longPressMs));
  }

  setWeather(weather) { this.atmosphere.setWeather(weather); }

  setGraphicsQuality(q) {
    this.graphicsQuality = ['low', 'medium', 'high'].includes(q) ? q : 'medium';
    localStorage.setItem('wusper_world_quality', this.graphicsQuality);
    this.applyGraphicsQuality(this.graphicsQuality);
  }

  applyGraphicsQuality(q) {
    const dpr = window.devicePixelRatio || 1;
    if (q === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      this.atmosphere?.setMotesEnabled(false);
      if (this.world) this.world.setShadowsEnabled(false);
    } else if (q === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      if (this.sunLight.shadow.map) { this.sunLight.shadow.map.dispose(); this.sunLight.shadow.map = null; }
      this.atmosphere?.setMotesEnabled(true);
      if (this.world) this.world.setShadowsEnabled(true);
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      if (this.sunLight.shadow.map) { this.sunLight.shadow.map.dispose(); this.sunLight.shadow.map = null; }
      this.atmosphere?.setMotesEnabled(true);
      if (this.world) this.world.setShadowsEnabled(true);
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  resetTouchStates() {
    this.joyTouchId = null;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.cb.onFloatingJoystick?.({ active: false });
    this.clearRightTouch();
    this.touchJump = false;
    this.touchCrouch = false;
  }

  clearRightTouch() {
    if (this.rightLongPressTimer) { clearTimeout(this.rightLongPressTimer); this.rightLongPressTimer = null; }
    this.rightTouchId = null;
    this.touchMining = false;
    this.rightLongPressTriggered = false;
    this.miningProgress = 0;
    this.miningTarget = null;
  }

  setTouchJump(down) {
    if (down && !this.touchJump && this.worldMeta?.mode === 'creative') {
      const now = performance.now();
      if (now - this.lastSpaceTime < 300) {
        this.flying = !this.flying;
        this.vel.y = 0;
        this.lastSpaceTime = 0;
        this.emitHud(true);
      } else this.lastSpaceTime = now;
    }
    this.touchJump = !!down;
  }

  setTouchCrouch(down) { this.touchCrouch = !!down; }

  selectHotbarSlot(index) {
    if (index >= 0 && index < 9) {
      this.hotbarSlot = index;
      sound.playClick();
      this.emitHud(true);
    }
  }

  togglePause(forceState) {
    if (this.mode !== 'playing' || this.dead) return;
    const next = forceState !== undefined ? !!forceState : !this.paused;
    this.paused = next;
    if (next) {
      this.inventoryOpen = false;
      this.chatOpen = false;
      this.mouseDownLeft = false;
      this.resetTouchStates();
      this.exitPointerLock();
      this.cb.onInventoryToggle?.(false);
      this.cb.onChatToggle?.(false);
    } else if (!this.touchControlsEnabled) this.requestPointerLock();
    this.cb.onPauseToggle?.(next);
  }

  toggleInventory(forceState) {
    if (this.mode !== 'playing' || this.paused || this.dead) return;
    const next = forceState !== undefined ? !!forceState : !this.inventoryOpen;
    this.inventoryOpen = next;
    if (next) { this.mouseDownLeft = false; this.resetTouchStates(); this.exitPointerLock(); }
    else if (!this.touchControlsEnabled) this.requestPointerLock();
    this.cb.onInventoryToggle?.(next);
  }

  toggleChat(forceState) {
    if (this.mode !== 'playing' || this.paused || this.inventoryOpen || this.dead) return;
    const next = forceState !== undefined ? !!forceState : !this.chatOpen;
    this.chatOpen = next;
    if (next) { this.mouseDownLeft = false; this.resetTouchStates(); this.exitPointerLock(); }
    else if (!this.touchControlsEnabled) this.requestPointerLock();
    this.cb.onChatToggle?.(next);
  }

  addXp(amount) {
    if (!amount || amount <= 0) return;
    this.xp += amount;
    const needed = 20 + this.level * 12;
    if (this.xp >= needed) {
      this.xp -= needed;
      this.level++;
      sound.playLevelUp();
      this.cb.onToast?.(`✨ 升級！目前等級 Lv.${this.level}`);
    } else {
      sound.playXp();
    }
    this.emitHud(true);
  }

  initMenuPanorama() {
    if (this.menuWorld) this.menuWorld.dispose();
    this.menuWorld = new VoxelWorld(this.scene, 202611, 'classic');
    this.menuWorld.renderDistance = this.isTouchDevice ? 2 : 3;
    this.menuWorld.updateChunksAround(0, 0, 60);
    this.handGroup.visible = false;
    this.updateSky(0.32);
  }

  async startWorld(worldMeta, blocksArray, savedPlayerState) {
    if (this.menuWorld) { this.menuWorld.dispose(); this.menuWorld = null; }
    this.cleanupWorld();

    this.worldMeta = worldMeta;
    this.timeOfDay = worldMeta.timeOfDay ?? 0.28;
    this.world = new VoxelWorld(this.scene, worldMeta.seed || 12345, worldMeta.terrain || 'classic');
    if (this.isTouchDevice) this.world.renderDistance = 4;
    this.world.setShadowsEnabled(this.graphicsQuality !== 'low');
    this.world.loadDeltas(blocksArray);

    const spawn = this.world.getSpawnPoint();
    this.customSpawn = null;
    if (savedPlayerState) {
      this.pos.set(savedPlayerState.x ?? spawn.x, savedPlayerState.y ?? spawn.y, savedPlayerState.z ?? spawn.z);
      this.yaw = savedPlayerState.yaw || 0;
      this.pitch = savedPlayerState.pitch || 0;
      this.health = savedPlayerState.health ?? 20;
      this.hunger = savedPlayerState.hunger ?? 20;
      this.hotbarSlot = savedPlayerState.hotbarSlot ?? 0;
      if (Array.isArray(savedPlayerState.inventory) && savedPlayerState.inventory.length > 0) {
        this.inventory = new Array(36).fill(null);
        for (let i = 0; i < Math.min(36, savedPlayerState.inventory.length); i++) this.inventory[i] = savedPlayerState.inventory[i] || null;
      } else this.giveStarterKit();
    } else {
      this.pos.set(spawn.x, spawn.y, spawn.z);
      this.yaw = 0; this.pitch = 0;
      this.health = 20; this.hunger = 20;
      this.hotbarSlot = 0;
      this.giveStarterKit();
    }

    this.oxygen = 10;
    this.xp = 0;
    this.level = 0;
    this.vel.set(0, 0, 0);
    this.flying = worldMeta.mode === 'creative';
    this.dead = false; this.paused = false; this.inventoryOpen = false; this.chatOpen = false;
    this.mode = 'playing';
    this.handGroup.visible = true;

    this.world.updateChunksAround(this.pos.x, this.pos.z, 25);

    this.mobs = new MobManager(this.scene, this.world);
    this.projectiles = new ProjectileManager(this.scene, this.world);
    this.connectMultiplayer();
    this.updateHeldVisual();
    this.emitHud(true);
    if (!this.touchControlsEnabled) this.requestPointerLock();
  }

  giveStarterKit() {
    this.inventory = new Array(36).fill(null);
    if (this.worldMeta?.mode === 'creative') {
      const defaults = [
        BLOCK.GRASS, BLOCK.STONE_BRICK, BLOCK.PLANKS, BLOCK.DOOR_CLOSED, BLOCK.GLASS,
        BLOCK.QUARTZ, BLOCK.LANTERN, BLOCK.BED, BLOCK.TNT,
      ];
      defaults.forEach((id, i) => { this.inventory[i] = { id, count: 64 }; });
    } else {
      this.inventory[0] = { id: ITEM.WOOD_PICKAXE, count: 1 };
      this.inventory[1] = { id: ITEM.WOOD_SWORD, count: 1 };
      this.inventory[2] = { id: BLOCK.TORCH, count: 8 };
      this.inventory[3] = { id: ITEM.APPLE, count: 4 };
      this.inventory[4] = { id: BLOCK.PLANKS, count: 8 };
    }
  }

  cleanupWorld() {
    if (this.ws) { try { this.ws.close(); } catch {} this.ws = null; }
    for (const rp of this.remotePlayers.values()) rp.dispose();
    this.remotePlayers.clear();
    if (this.mobs) { this.mobs.dispose(); this.mobs = null; }
    if (this.projectiles) { this.projectiles.dispose(); this.projectiles = null; }
    if (this.world) { this.world.dispose(); this.world = null; }
    this.particles.dispose();
    this.highlightMesh.visible = false;
    this.crackMesh.visible = false;
  }

  async exitToMenu() {
    if (this.mode === 'playing' && this.worldMeta) {
      await this.saveNow();
      await api.leaveWorld(this.worldMeta.id);
    }
    this.exitPointerLock();
    this.cleanupWorld();
    this.worldMeta = null;
    this.mode = 'menu';
    this.paused = false; this.inventoryOpen = false; this.chatOpen = false; this.dead = false;
    this.resetTouchStates();
    this.initMenuPanorama();
  }

  connectMultiplayer() {
    if (!this.worldMeta || this.worldMeta.isLocal || !api.token) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${location.host}/api/ws/world/${encodeURIComponent(this.worldMeta.id)}?token=${encodeURIComponent(api.token)}`;
    try {
      this.ws = new WebSocket(wsUrl);
      this.ws.onopen = () => { this.cb.onToast?.('已連線至多人世界伺服器'); this.emitPlayersList(); };
      this.ws.onmessage = (ev) => { try { this.handleWsMessage(JSON.parse(ev.data)); } catch {} };
      this.ws.onclose = () => { this.ws = null; };
    } catch {}
  }

  handleWsMessage(msg) {
    switch (msg.type) {
      case 'init':
        for (const p of msg.players || []) {
          if (p.userId === api.user?.id) continue;
          this.remotePlayers.set(p.userId, new RemotePlayer(this.scene, p));
        }
        this.emitPlayersList();
        break;
      case 'player_join':
        if (msg.player && msg.player.userId !== api.user?.id) {
          if (this.remotePlayers.has(msg.player.userId)) this.remotePlayers.get(msg.player.userId).dispose();
          this.remotePlayers.set(msg.player.userId, new RemotePlayer(this.scene, msg.player));
          this.cb.onChatMessage?.({ system: true, text: `${msg.player.displayName} 加入了世界` });
          this.emitPlayersList();
        }
        break;
      case 'player_move': {
        const rp = this.remotePlayers.get(msg.userId);
        if (rp) rp.setTarget(msg.x, msg.y, msg.z, msg.yaw, msg.pitch);
        break;
      }
      case 'player_leave': {
        const rp = this.remotePlayers.get(msg.userId);
        if (rp) {
          rp.dispose();
          this.remotePlayers.delete(msg.userId);
          this.cb.onChatMessage?.({ system: true, text: `${msg.displayName || rp.displayName} 離開了世界` });
          this.emitPlayersList();
        }
        break;
      }
      case 'block_update':
        if (this.world) this.world.setBlock(msg.x, msg.y, msg.z, msg.blockId, false);
        break;
      case 'chat':
        this.cb.onChatMessage?.(msg);
        break;
      case 'world_settings':
        if (this.worldMeta) {
          if (msg.allowFriendsJoin !== undefined) this.worldMeta.allowFriendsJoin = msg.allowFriendsJoin;
          if (msg.mode) {
            this.worldMeta.mode = msg.mode;
            if (msg.mode === 'survival') this.flying = false;
          }
          if (msg.name) this.worldMeta.name = msg.name;
          this.cb.onWorldSettingsSync?.(this.worldMeta);
          this.cb.onChatMessage?.({
            system: true,
            text: `房主更新了世界設定（模式：${this.worldMeta.mode === 'creative' ? '創造' : '生存'}，好友可加入：${this.worldMeta.allowFriendsJoin ? '開啟' : '關閉'}）`,
          });
        }
        break;
      case 'time_sync':
        if (Number.isFinite(msg.timeOfDay)) this.timeOfDay = msg.timeOfDay;
        break;
    }
  }

  emitPlayersList() {
    const list = [];
    if (api.user) list.push({ userId: api.user.id, displayName: api.user.displayName + ' (你)', avatarColor: api.user.avatarColor });
    else list.push({ userId: 'local', displayName: '本機玩家 (你)', avatarColor: '#4ade80' });
    for (const rp of this.remotePlayers.values()) list.push({ userId: rp.userId, displayName: rp.displayName, avatarColor: rp.avatarColor });
    this.cb.onPlayersChange?.(list);
  }

  // ==================== CHAT & SLASH COMMANDS ====================
  sendChat(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    if (clean.startsWith('/')) {
      this.handleSlashCommand(clean);
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat', text: clean }));
    } else {
      this.cb.onChatMessage?.({
        displayName: api.user?.displayName || '本機玩家',
        avatarColor: api.user?.avatarColor || '#4ade80',
        text: clean,
      });
    }
  }

  handleSlashCommand(cmdStr) {
    const parts = cmdStr.slice(1).trim().split(/\s+/);
    const cmd = (parts[0] || '').toLowerCase();
    const sys = (t) => this.cb.onChatMessage?.({ system: true, text: t });

    if (cmd === 'help') {
      sys('指令清單：/spawn | /tp x y z | /time day/noon/sunset/night | /weather clear/rain | /gm s/c | /give <編號> [數量]');
      return;
    }
    if (cmd === 'spawn') {
      const sp = this.customSpawn || this.world?.getSpawnPoint() || { x: 0.5, y: 34, z: 0.5 };
      this.pos.set(sp.x, sp.y, sp.z);
      this.vel.set(0, 0, 0);
      sys(`已傳送至重生點 (${sp.x.toFixed(1)}, ${sp.y.toFixed(1)}, ${sp.z.toFixed(1)})`);
      return;
    }
    if (cmd === 'tp' && parts.length >= 4) {
      const x = Number(parts[1]), y = Number(parts[2]), z = Number(parts[3]);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        this.pos.set(x, Math.max(2, Math.min(62, y)), z);
        this.vel.set(0, 0, 0);
        sys(`已傳送至 (${x}, ${y}, ${z})`);
      } else sys('用法：/tp <x> <y> <z>');
      return;
    }
    if (cmd === 'time') {
      const map = { day: 0.26, morning: 0.26, noon: 0.5, sunset: 0.74, night: 0.02 };
      const val = map[parts[1]?.toLowerCase()];
      if (val !== undefined) { this.setTimeOfDay(val); sys(`世界時間已設為 ${parts[1]}`); }
      else sys('用法：/time day | noon | sunset | night');
      return;
    }
    if (cmd === 'weather') {
      const w = parts[1]?.toLowerCase() === 'rain' ? 'rain' : 'clear';
      this.setWeather(w);
      sys(`天氣已設為 ${w === 'rain' ? '雨雪' : '晴天'}`);
      return;
    }
    if (cmd === 'gm' || cmd === 'gamemode') {
      if (!this.worldMeta?.isOwner) { sys('只有房主可以切換遊戲模式'); return; }
      const m = ['c', 'creative', '1'].includes(parts[1]?.toLowerCase()) ? 'creative' : 'survival';
      this.worldMeta.mode = m;
      if (m === 'survival') this.flying = false;
      api.updateWorldSettings(this.worldMeta.id, { mode: m }).catch(() => {});
      this.cb.onWorldSettingsSync?.(this.worldMeta);
      this.emitHud(true);
      sys(`已切換為${m === 'creative' ? '創造' : '生存'}模式`);
      return;
    }
    if (cmd === 'give' && parts.length >= 2) {
      const id = Number(parts[1]);
      const count = Math.max(1, Math.min(64, Number(parts[2]) || 16));
      const def = getDef(id);
      if (def) { this.addItem(id, count); sys(`已獲得 ${def.name} x${count}`); }
      else sys('找不到該物品編號，請輸入有效方塊或道具 ID（例如 /give 125 1 獲得弓）');
      return;
    }
    sys(`未知指令「/${cmd}」，輸入 /help 查看可用指令`);
  }

  setTimeOfDay(val) {
    this.timeOfDay = ((val % 1) + 1) % 1;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'time', timeOfDay: this.timeOfDay }));
    }
  }

  setRenderDistance(rd) { if (this.world) this.world.renderDistance = Math.max(3, Math.min(8, Number(rd) || 5)); }
  setSensitivity(val) { this.sensitivity = 0.0008 + (Number(val) || 5) * 0.0003; }

  async saveNow() {
    if (!this.worldMeta || !this.world) return;
    const blocks = this.world.pendingDeltas.splice(0, 100);
    try {
      await api.savePlayerState(this.worldMeta.id, {
        x: this.pos.x, y: this.pos.y, z: this.pos.z,
        yaw: this.yaw, pitch: this.pitch,
        health: this.health, hunger: this.hunger,
        inventory: this.inventory, hotbarSlot: this.hotbarSlot,
        timeOfDay: this.timeOfDay, blocks,
      });
    } catch { this.world.pendingDeltas.unshift(...blocks); }
  }

  // ==================== INVENTORY & CRAFTING ====================
  addItem(id, count = 1) {
    if (!id || count <= 0) return false;
    const def = getDef(id);
    const maxStack = def?.category === 'tool' ? 1 : 64;
    if (maxStack > 1) {
      for (let i = 0; i < 36; i++) {
        if (this.inventory[i] && this.inventory[i].id === id && this.inventory[i].count < maxStack) {
          const add = Math.min(count, maxStack - this.inventory[i].count);
          this.inventory[i].count += add;
          count -= add;
          if (count <= 0) { this.emitHud(true); return true; }
        }
      }
    }
    for (let i = 0; i < 36; i++) {
      if (!this.inventory[i]) {
        const add = Math.min(count, maxStack);
        this.inventory[i] = { id, count: add };
        count -= add;
        if (count <= 0) { this.emitHud(true); return true; }
      }
    }
    this.emitHud(true);
    return count <= 0;
  }

  countItem(id) {
    let total = 0;
    for (const slot of this.inventory) if (slot && slot.id === id) total += slot.count;
    return total;
  }

  consumeItem(id, count = 1) {
    if (this.countItem(id) < count) return false;
    for (let i = 0; i < 36 && count > 0; i++) {
      if (this.inventory[i] && this.inventory[i].id === id) {
        const take = Math.min(count, this.inventory[i].count);
        this.inventory[i].count -= take;
        count -= take;
        if (this.inventory[i].count <= 0) this.inventory[i] = null;
      }
    }
    this.emitHud(true);
    return true;
  }

  canCraft(recipe) { return recipe.in.every((req) => this.countItem(req.id) >= req.count); }

  craft(recipeId) {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe || !this.canCraft(recipe)) return false;
    for (const req of recipe.in) this.consumeItem(req.id, req.count);
    this.addItem(recipe.out.id, recipe.out.count);
    sound.playCraft();
    return true;
  }

  setHotbarItemCreative(itemId) {
    const def = getDef(itemId);
    this.inventory[this.hotbarSlot] = { id: itemId, count: def?.category === 'tool' ? 1 : 64 };
    sound.playClick();
    this.emitHud(true);
  }

  swapSlots(a, b) {
    if (a < 0 || a >= 36 || b < 0 || b >= 36) return;
    const tmp = this.inventory[a];
    this.inventory[a] = this.inventory[b];
    this.inventory[b] = tmp;
    this.emitHud(true);
  }

  updateHeldVisual() {
    const held = this.inventory[this.hotbarSlot];
    const id = held ? held.id : 0;
    if (id === this.lastHeldId) return;
    this.lastHeldId = id;

    if (this.handMesh.material) this.handMesh.material.dispose();

    const atlas = getTextureAtlas();
    if (!id) {
      this.handMesh.scale.set(0.75, 1.45, 0.75);
      this.handMesh.material = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
    } else if (id < 100 && atlas.icons[id]) {
      this.handMesh.scale.set(1.0, 1.0, 1.0);
      let tex = this.heldTextureCache.get(id);
      if (!tex) {
        tex = new THREE.TextureLoader().load(atlas.icons[id]);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        this.heldTextureCache.set(id, tex);
      }
      this.handMesh.material = new THREE.MeshLambertMaterial({ map: tex });
    } else {
      const def = getDef(id);
      this.handMesh.scale.set(0.35, 1.5, 0.35);
      this.handMesh.material = new THREE.MeshLambertMaterial({ color: new THREE.Color(def?.color || '#cbd5e1') });
    }
  }

  // ==================== MINIMAP RENDERER HELPER ====================
  drawMinimap(canvas) {
    if (!canvas || !this.world || this.mode !== 'playing') return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const radius = 16; // 32x32 blocks around player
    const px = Math.floor(this.pos.x), pz = Math.floor(this.pos.z);
    const cell = w / (radius * 2);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const colors = {
      [BLOCK.GRASS]: '#5ea83f', [BLOCK.DIRT]: '#866043', [BLOCK.STONE]: '#7c7e82',
      [BLOCK.SAND]: '#dfd29c', [BLOCK.WATER]: '#2563eb', [BLOCK.SNOW]: '#eef6ff',
      [BLOCK.ICE]: '#93c5fd', [BLOCK.WOOD]: '#6e4e2e', [BLOCK.BIRCH_WOOD]: '#e5e3dc',
      [BLOCK.LEAVES]: '#316e24', [BLOCK.PLANKS]: '#b68952', [BLOCK.BRICK]: '#9e4736',
      [BLOCK.STONE_BRICK]: '#888b90', [BLOCK.MOSSY_COBBLE]: '#538a34', [BLOCK.CAMPFIRE]: '#f97316',
    };

    for (let dz = -radius; dz < radius; dz++) {
      for (let dx = -radius; dx < radius; dx++) {
        let col = '#1e293b';
        for (let y = 56; y >= 5; y--) {
          const b = this.world.getBlock(px + dx, y, pz + dz);
          if (b !== BLOCK.AIR && b !== BLOCK.TALL_GRASS) {
            col = colors[b] || '#94a3b8';
            break;
          }
        }
        ctx.fillStyle = col;
        ctx.fillRect((dx + radius) * cell, (dz + radius) * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }

    // Remote friends dots
    for (const rp of this.remotePlayers.values()) {
      const rx = (rp.group.position.x - px + radius) * cell;
      const rz = (rp.group.position.z - pz + radius) * cell;
      if (rx >= 0 && rx <= w && rz >= 0 && rz <= h) {
        ctx.fillStyle = rp.avatarColor || '#38bdf8';
        ctx.beginPath();
        ctx.arc(rx, rz, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Center player arrow
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-this.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ==================== INPUT & SPLIT-SCREEN TOUCH ====================
  requestPointerLock() {
    if (this.touchControlsEnabled) return;
    if (document.pointerLockElement !== this.canvas) this.canvas.requestPointerLock?.();
  }

  exitPointerLock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    document.addEventListener('pointerlockchange', () => {
      if (this.touchControlsEnabled) return;
      const locked = document.pointerLockElement === this.canvas;
      if (!locked && this.mode === 'playing' && !this.inventoryOpen && !this.chatOpen && !this.dead) {
        this.paused = true;
        this.mouseDownLeft = false; this.mouseDownRight = false;
        this.cb.onPauseToggle?.(true);
      } else if (locked && this.mode === 'playing') {
        this.paused = false; this.inventoryOpen = false; this.chatOpen = false;
        this.cb.onPauseToggle?.(false);
        this.cb.onInventoryToggle?.(false);
      }
    });

    // Mobile Split-Screen Touch Controls
    this.canvas.addEventListener('touchstart', (e) => {
      if (!this.isControlActive() || !this.touchControlsEnabled) return;
      e.preventDefault();
      const halfW = window.innerWidth * 0.5;

      for (const t of e.changedTouches) {
        if (t.clientX < halfW) {
          if (this.joyTouchId === null) {
            this.joyTouchId = t.identifier;
            this.joyOriginX = t.clientX;
            this.joyOriginY = t.clientY;
            this.touchMoveX = 0; this.touchMoveY = 0;
            this.cb.onFloatingJoystick?.({ active: true, originX: this.joyOriginX, originY: this.joyOriginY, knobX: 0, knobY: 0 });
          }
        } else {
          if (this.rightTouchId === null) {
            this.rightTouchId = t.identifier;
            this.rightStartX = t.clientX; this.rightStartY = t.clientY;
            this.rightLastX = t.clientX; this.rightLastY = t.clientY;
            this.rightStartTime = performance.now();
            this.rightDragged = false;
            this.rightLongPressTriggered = false;

            if (this.rightLongPressTimer) clearTimeout(this.rightLongPressTimer);
            this.rightLongPressTimer = setTimeout(() => {
              if (this.rightTouchId === t.identifier && !this.rightDragged && this.isControlActive()) {
                this.rightLongPressTriggered = true;
                this.touchMining = true;
                if (this.worldMeta?.mode === 'creative') {
                  this.breakTargetedBlockCreative();
                  this.creativeBreakCooldown = 0.24;
                }
              }
            }, this.longPressMs);
          }
        }
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      if (!this.isControlActive() || !this.touchControlsEnabled) return;
      e.preventDefault();

      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          let dx = t.clientX - this.joyOriginX, dy = t.clientY - this.joyOriginY;
          const dist = Math.hypot(dx, dy);
          if (dist > this.joyMaxRadius) { dx = (dx / dist) * this.joyMaxRadius; dy = (dy / dist) * this.joyMaxRadius; }
          this.touchMoveX = dx / this.joyMaxRadius;
          this.touchMoveY = -dy / this.joyMaxRadius;
          this.cb.onFloatingJoystick?.({ active: true, originX: this.joyOriginX, originY: this.joyOriginY, knobX: dx, knobY: dy });
        } else if (t.identifier === this.rightTouchId) {
          const dx = t.clientX - this.rightLastX, dy = t.clientY - this.rightLastY;
          this.rightLastX = t.clientX; this.rightLastY = t.clientY;
          if (Math.hypot(t.clientX - this.rightStartX, t.clientY - this.rightStartY) > 11 && !this.rightLongPressTriggered) {
            this.rightDragged = true;
            if (this.rightLongPressTimer) { clearTimeout(this.rightLongPressTimer); this.rightLongPressTimer = null; }
          }
          const touchSens = this.sensitivity * 2.15;
          this.yaw -= dx * touchSens;
          this.pitch -= dy * touchSens;
          this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
        }
      }
    }, { passive: false });

    const onCanvasTouchEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          this.joyTouchId = null; this.touchMoveX = 0; this.touchMoveY = 0;
          this.cb.onFloatingJoystick?.({ active: false });
        } else if (t.identifier === this.rightTouchId) {
          const wasShortTap = !this.rightDragged && !this.rightLongPressTriggered;
          this.clearRightTouch();
          if (wasShortTap && this.isControlActive()) this.handleRightHalfShortTap();
        }
      }
    };
    this.canvas.addEventListener('touchend', onCanvasTouchEnd, { passive: true });
    this.canvas.addEventListener('touchcancel', onCanvasTouchEnd, { passive: true });

    // Desktop Mouse & Keyboard
    window.addEventListener('mousemove', (e) => {
      if (this.mode !== 'playing' || document.pointerLockElement !== this.canvas) return;
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch -= e.movementY * this.sensitivity;
      this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
    });

    window.addEventListener('mousedown', (e) => {
      if (this.mode !== 'playing' || document.pointerLockElement !== this.canvas) return;
      if (e.button === 0) { this.mouseDownLeft = true; this.handleLeftClickAction(); }
      else if (e.button === 2) { this.mouseDownRight = true; this.handleRightClickAction(); }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.mouseDownLeft = false; this.miningProgress = 0; this.miningTarget = null; }
      else if (e.button === 2) this.mouseDownRight = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (this.mode !== 'playing' || this.paused || this.inventoryOpen || this.chatOpen) return;
      this.hotbarSlot = (this.hotbarSlot + (e.deltaY > 0 ? 1 : 8)) % 9;
      this.emitHud(true);
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'playing') return;
      if (this.chatOpen) { if (e.code === 'Escape') this.toggleChat(false); return; }
      if (e.code === 'KeyE' && !this.paused && !this.dead) { e.preventDefault(); this.toggleInventory(); return; }
      if (e.code === 'KeyT' && !this.paused && !this.inventoryOpen && !this.dead) { e.preventDefault(); this.toggleChat(true); return; }
      if (e.code === 'F3') { e.preventDefault(); this.debugOpen = !this.debugOpen; this.emitHud(true); return; }
      if (e.code === 'Escape') {
        if (this.inventoryOpen) this.toggleInventory(false);
        else if (this.touchControlsEnabled) this.togglePause();
        return;
      }
      if (this.paused || this.inventoryOpen || this.dead) return;

      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 1 && n <= 9) { this.hotbarSlot = n - 1; this.emitHud(true); }
      }
      if (e.code === 'Space' && !e.repeat && this.worldMeta?.mode === 'creative') {
        const now = performance.now();
        if (now - this.lastSpaceTime < 280) { this.flying = !this.flying; this.vel.y = 0; this.lastSpaceTime = 0; }
        else this.lastSpaceTime = now;
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
  }

  getEyeOrigin() { return new THREE.Vector3(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z); }
  getLookDir() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    return dir.normalize();
  }

  tryAttackMob() {
    if (!this.mobs) return false;
    const held = this.inventory[this.hotbarSlot];
    const heldDef = held ? getDef(held.id) : null;
    const hitMob = this.mobs.hitMob(this.getEyeOrigin(), this.getLookDir(), heldDef?.damage || 2);
    if (!hitMob) return false;

    this.handSwing = 1.0;
    sound.playHurt();
    this.particles.burst(hitMob.pos.x, hitMob.pos.y + 0.6, hitMob.pos.z, 0xef4444, 8);
    if (hitMob.killed && hitMob.drop) {
      this.addItem(hitMob.drop.id, hitMob.drop.count);
      if (hitMob.drop.xp) this.addXp(hitMob.drop.xp);
      this.cb.onToast?.(`獲得 ${getDef(hitMob.drop.id)?.name || '戰利品'} x${hitMob.drop.count}`);
    }
    return true;
  }

  handleRightHalfShortTap() {
    if (this.tryAttackMob()) return;
    this.handleRightClickAction();
  }

  breakTargetedBlockCreative() {
    if (!this.world) return;
    const hit = this.world.raycast(this.getEyeOrigin(), this.getLookDir());
    if (hit) { this.handSwing = 1.0; this.breakBlockAt(hit.x, hit.y, hit.z, hit.blockId); }
  }

  handleLeftClickAction() {
    if (!this.world) return;
    this.handSwing = 1.0;
    if (this.tryAttackMob()) return;
    if (this.worldMeta?.mode === 'creative') this.breakTargetedBlockCreative();
  }

  handleRightClickAction() {
    if (!this.world || this.placeCooldown > 0) return;
    const held = this.inventory[this.hotbarSlot];
    const heldDef = held ? getDef(held.id) : null;

    // 1) Shoot Bow!
    if (held && held.id === ITEM.BOW) {
      const isCreative = this.worldMeta?.mode === 'creative';
      if (isCreative || this.consumeItem(ITEM.ARROW, 1)) {
        const origin = this.getEyeOrigin().addScaledVector(this.getLookDir(), 0.5);
        this.projectiles?.spawnArrow(origin, this.getLookDir(), true, 28);
        this.handSwing = 0.85;
        sound.playBow();
        this.placeCooldown = 0.35;
      } else {
        this.cb.onToast?.('背包沒有箭矢！請先在工作台合成箭矢', true);
        this.placeCooldown = 0.5;
      }
      return;
    }

    // 2) Eat Food
    if (held && heldDef?.category === 'food' && this.worldMeta?.mode === 'survival') {
      if (this.hunger < 20 || this.health < 20) {
        this.hunger = Math.min(20, this.hunger + (heldDef.food || 4));
        this.health = Math.min(20, this.health + (heldDef.heal || 2));
        this.consumeItem(held.id, 1);
        this.handSwing = 0.8;
        sound.playEat();
        this.placeCooldown = 0.25;
        this.emitHud(true);
        return;
      }
    }

    const hit = this.world.raycast(this.getEyeOrigin(), this.getLookDir());
    if (!hit) return;

    // 3) Interactive Blocks (when not sneaking)
    if (!this.crouching) {
      if (hit.blockId === BLOCK.CRAFTING_TABLE) { this.toggleInventory(true); return; }
      if (hit.blockId === BLOCK.DOOR_CLOSED || hit.blockId === BLOCK.DOOR_OPEN) {
        const nextDoor = hit.blockId === BLOCK.DOOR_CLOSED ? BLOCK.DOOR_OPEN : BLOCK.DOOR_CLOSED;
        this.applyBlockEdit(hit.x, hit.y, hit.z, nextDoor);
        sound.playDoor();
        this.placeCooldown = 0.22;
        return;
      }
      if (hit.blockId === BLOCK.BED) {
        this.customSpawn = { x: hit.x + 0.5, y: hit.y + 1.2, z: hit.z + 0.5 };
        const isNight = this.timeOfDay < 0.22 || this.timeOfDay > 0.76;
        if (isNight) {
          this.setTimeOfDay(0.26);
          this.health = Math.min(20, this.health + 4);
          this.cb.onToast?.('🛏️ 睡了一覺，天亮了！已設定此處為重生點');
        } else {
          this.cb.onToast?.('🛏️ 已設定此處為重生點（夜晚可睡覺跳過黑夜）');
        }
        this.placeCooldown = 0.4;
        return;
      }
      if (hit.blockId === BLOCK.TNT) {
        this.detonateExplosion(hit.x, hit.y, hit.z, 3);
        this.placeCooldown = 0.3;
        return;
      }
    }

    // 4) Place block
    if (!held || !isPlaceableBlock(held.id)) return;
    const [px, py, pz] = hit.placePos;
    if (py < 0 || py >= 63) return;

    const blockDef = BLOCK_DEFS[held.id];
    if (blockDef?.solid) {
      const overlaps =
        px + 1 > this.pos.x - PLAYER_HALF_W && px < this.pos.x + PLAYER_HALF_W &&
        pz + 1 > this.pos.z - PLAYER_HALF_W && pz < this.pos.z + PLAYER_HALF_W &&
        py + 1 > this.pos.y && py < this.pos.y + PLAYER_HEIGHT;
      if (overlaps) return;
    }

    this.applyBlockEdit(px, py, pz, held.id);
    this.handSwing = 0.9;
    sound.playPlace();
    this.placeCooldown = 0.18;
    if (this.worldMeta?.mode === 'survival') this.consumeItem(held.id, 1);
  }

  detonateExplosion(tx, ty, tz, radius = 3) {
    sound.playExplosion();
    this.particles.burst(tx, ty, tz, 0xf97316, 24);
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (dx * dx + dy * dy + dz * dz <= radius * radius + 1) {
            const bx = tx + dx, by = ty + dy, bz = tz + dz;
            const b = this.world.getBlock(bx, by, bz);
            if (b !== BLOCK.AIR && b !== BLOCK.BEDROCK && b !== BLOCK.OBSIDIAN) this.applyBlockEdit(bx, by, bz, BLOCK.AIR);
          }
        }
      }
    }
  }

  breakBlockAt(x, y, z, blockId) {
    const def = BLOCK_DEFS[blockId];
    if (!def) return;
    if (blockId === BLOCK.BEDROCK && this.worldMeta?.mode === 'survival') return;

    this.applyBlockEdit(x, y, z, BLOCK.AIR);
    sound.playBreak();
    const pCol = blockId === BLOCK.GRASS ? 0x5da641 : blockId === BLOCK.STONE ? 0x828488 : blockId === BLOCK.SAND ? 0xdfd29c : 0x866043;
    this.particles.burst(x, y, z, pCol, 10);

    if (this.worldMeta?.mode === 'survival') {
      if (def.drop) this.addItem(def.drop, 1);
      if (def.xp) this.addXp(def.xp);
      if (blockId === BLOCK.LEAVES && Math.random() < 0.2) this.addItem(ITEM.APPLE, 1);
    }
  }

  applyBlockEdit(x, y, z, blockId) {
    this.world.setBlock(x, y, z, blockId, true);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'block', x, y, z, blockId }));
    }
  }

  takeDamage(amount) {
    if (this.worldMeta?.mode === 'creative' || this.dead) return;
    this.health = Math.max(0, this.health - amount);
    sound.playHurt();
    this.cb.onDamageFlash?.();
    if (this.health <= 0) {
      this.dead = true;
      this.resetTouchStates();
      this.exitPointerLock();
      this.cb.onDeath?.(true);
    }
    this.emitHud(true);
  }

  respawn() {
    if (!this.world) return;
    const spawn = this.customSpawn || this.world.getSpawnPoint();
    this.pos.set(spawn.x, spawn.y, spawn.z);
    this.vel.set(0, 0, 0);
    this.health = 20; this.hunger = 20; this.oxygen = 10;
    this.fallStartY = null;
    this.dead = false;
    this.cb.onDeath?.(false);
    this.emitHud(true);
    if (!this.touchControlsEnabled) this.requestPointerLock();
  }

  // ==================== PHYSICS, LADDER, WATER OXYGEN & CROUCH ====================
  collidesAt(x, y, z) {
    const minX = Math.floor(x - PLAYER_HALF_W), maxX = Math.floor(x + PLAYER_HALF_W);
    const minY = Math.floor(y), maxY = Math.floor(y + PLAYER_HEIGHT - 0.02);
    const minZ = Math.floor(z - PLAYER_HALF_W), maxZ = Math.floor(z + PLAYER_HALF_W);
    for (let bx = minX; bx <= maxX; bx++)
      for (let by = minY; by <= maxY; by++)
        for (let bz = minZ; bz <= maxZ; bz++)
          if (this.world.isSolid(bx, by, bz)) return true;
    return false;
  }

  hasGroundSupportAt(x, y, z) {
    const footY = Math.floor(y - 0.12);
    const minX = Math.floor(x - PLAYER_HALF_W), maxX = Math.floor(x + PLAYER_HALF_W);
    const minZ = Math.floor(z - PLAYER_HALF_W), maxZ = Math.floor(z + PLAYER_HALF_W);
    for (let bx = minX; bx <= maxX; bx++)
      for (let bz = minZ; bz <= maxZ; bz++)
        if (this.world.isSolid(bx, footY, bz)) return true;
    return false;
  }

  updatePhysics(dt) {
    const active = this.isControlActive();
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const move = new THREE.Vector3();
    let sprinting = false;
    if (active) {
      if (this.keys.has('KeyW')) move.add(forward);
      if (this.keys.has('KeyS')) move.sub(forward);
      if (this.keys.has('KeyD')) move.add(right);
      if (this.keys.has('KeyA')) move.sub(right);

      if (Math.abs(this.touchMoveX) > 0.08 || Math.abs(this.touchMoveY) > 0.08) {
        move.addScaledVector(forward, this.touchMoveY);
        move.addScaledVector(right, this.touchMoveX);
        if (Math.hypot(this.touchMoveX, this.touchMoveY) > 0.88) sprinting = true;
      }
      if (move.lengthSq() > 1) move.normalize();
      if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) sprinting = true;
    }

    const wantJump = active && (this.keys.has('Space') || this.touchJump);
    const wantCrouch = active && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchCrouch);
    this.crouching = wantCrouch && !this.flying;
    if (this.crouching) sprinting = false;

    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, this.crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT, Math.min(1, dt * 16));

    // Dynamic FOV sprint boost
    const targetFov = (sprinting && move.lengthSq() > 0.1) || this.flying ? 82 : 75;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
      this.camera.updateProjectionMatrix();
    }

    this.wasInWater = this.inWater;
    this.inWater = this.world.isLiquid(this.pos.x, this.pos.y + 0.5, this.pos.z);
    if (this.inWater && !this.wasInWater) sound.playSplash();

    this.headUnderwater = this.world.isLiquid(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
    this.onLadder = this.world.isClimbable(this.pos.x, this.pos.y + 0.3, this.pos.z) || this.world.isClimbable(this.pos.x, this.pos.y + 1.1, this.pos.z);

    if (this.flying) {
      const speed = sprinting ? 14 : 8.5;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, move.x * speed, Math.min(1, dt * 10));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, move.z * speed, Math.min(1, dt * 10));
      let vy = 0;
      if (wantJump) vy += 8;
      if (wantCrouch) vy -= 8;
      this.vel.y = THREE.MathUtils.lerp(this.vel.y, vy, Math.min(1, dt * 10));
      this.fallStartY = null;
    } else if (this.onLadder) {
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, move.x * 3.0, Math.min(1, dt * 12));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, move.z * 3.0, Math.min(1, dt * 12));
      if (wantJump || move.lengthSq() > 0.2) this.vel.y = 4.2;
      else if (wantCrouch) this.vel.y = 0;
      else this.vel.y = -2.2;
      this.fallStartY = null;
    } else {
      const baseSpeed = this.inWater ? 3.2 : this.crouching ? 2.1 : (sprinting && this.hunger > 4 ? 6.8 : 4.6);
      const accel = this.onGround ? 14 : 4.5;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, move.x * baseSpeed, Math.min(1, dt * accel));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, move.z * baseSpeed, Math.min(1, dt * accel));

      if (this.inWater) {
        this.vel.y -= 7 * dt;
        if (wantJump) this.vel.y = 4.2;
        if (wantCrouch) this.vel.y = -3.2;
        this.vel.y = Math.max(-4, this.vel.y);
        this.fallStartY = null;
      } else {
        this.vel.y -= 24 * dt;
        if (wantJump && this.onGround) { this.vel.y = 8.4; this.onGround = false; }
      }
    }

    const nx = this.pos.x + this.vel.x * dt;
    if (!this.collidesAt(nx, this.pos.y, this.pos.z)) {
      if (this.crouching && this.onGround && !this.hasGroundSupportAt(nx, this.pos.y, this.pos.z)) this.vel.x = 0;
      else this.pos.x = nx;
    } else this.vel.x = 0;

    const nz = this.pos.z + this.vel.z * dt;
    if (!this.collidesAt(this.pos.x, this.pos.y, nz)) {
      if (this.crouching && this.onGround && !this.hasGroundSupportAt(this.pos.x, this.pos.y, nz)) this.vel.z = 0;
      else this.pos.z = nz;
    } else this.vel.z = 0;

    const wasOnGround = this.onGround;
    const ny = this.pos.y + this.vel.y * dt;
    if (!this.collidesAt(this.pos.x, ny, this.pos.z)) {
      this.pos.y = ny;
      this.onGround = false;
      if (this.vel.y < -1 && this.fallStartY === null && !this.flying && !this.inWater && !this.onLadder) {
        this.fallStartY = this.pos.y;
      }
    } else {
      if (this.vel.y < 0) {
        this.pos.y = Math.floor(ny) + 1.0001;
        this.onGround = true;
        if (!wasOnGround && this.fallStartY !== null && !this.flying && !this.inWater && !this.onLadder) {
          const drop = this.fallStartY - this.pos.y;
          if (drop > 4.2) this.takeDamage(Math.floor(drop - 3.5));
          this.fallStartY = null;
        }
      }
      this.vel.y = 0;
    }

    if (this.pos.y < -12) {
      if (this.worldMeta?.mode === 'survival') this.takeDamage(20);
      else this.pos.y = 45;
    }

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && horizSpeed > 0.6 && !this.flying) {
      this.walkBob += dt * (sprinting ? 12 : 8.5);
      this.stepTimer -= dt * (sprinting ? 1.5 : this.crouching ? 0.6 : 1);
      if (this.stepTimer <= 0) { this.stepTimer = 0.36; if (!this.crouching) sound.playStep(); }
    }

    // Survival Hunger, Regen & Underwater Oxygen
    if (this.worldMeta?.mode === 'survival' && !this.dead) {
      this.hungerTimer += dt * (sprinting && move.lengthSq() > 0.1 ? 2.2 : 0.45);
      if (this.hungerTimer >= 32) { this.hungerTimer = 0; this.hunger = Math.max(0, this.hunger - 1); this.emitHud(true); }
      if (this.hunger >= 16 && this.health < 20) {
        this.regenTimer += dt;
        if (this.regenTimer >= 4) { this.regenTimer = 0; this.health = Math.min(20, this.health + 1); this.emitHud(true); }
      }
      if (this.headUnderwater) {
        this.oxygen = Math.max(0, this.oxygen - dt * 0.85);
        if (this.oxygen <= 0) {
          this.drownTimer += dt;
          if (this.drownTimer >= 1.2) { this.drownTimer = 0; this.takeDamage(2); }
        }
      } else {
        this.oxygen = Math.min(10, this.oxygen + dt * 4);
        this.drownTimer = 0;
      }
    }

    this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    this.updateHeldVisual();
    if (this.handSwing > 0) this.handSwing = Math.max(0, this.handSwing - dt * 5.2);
    const swingAngle = Math.sin(this.handSwing * Math.PI) * 0.9;
    const bobX = Math.cos(this.walkBob) * 0.025;
    const bobY = Math.abs(Math.sin(this.walkBob)) * 0.025;
    this.handGroup.position.set(0.46 + bobX, -0.36 - bobY - swingAngle * 0.12, -0.62 - swingAngle * 0.14);
    this.handGroup.rotation.set(-swingAngle * 0.85, 0, swingAngle * 0.35);
  }

  updateMining(dt) {
    if (this.placeCooldown > 0) this.placeCooldown -= dt;
    if (this.creativeBreakCooldown > 0) this.creativeBreakCooldown -= dt;

    const hit = this.world.raycast(this.getEyeOrigin(), this.getLookDir());
    if (hit) { this.highlightMesh.visible = true; this.highlightMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5); }
    else this.highlightMesh.visible = false;

    const miningActive = this.isControlActive() && (this.mouseDownLeft || this.touchMining);
    if (this.worldMeta?.mode === 'creative' && this.touchMining && hit && this.creativeBreakCooldown <= 0) {
      this.handSwing = 1.0;
      this.breakBlockAt(hit.x, hit.y, hit.z, hit.blockId);
      this.creativeBreakCooldown = 0.24;
      this.crackMesh.visible = false;
      return;
    }

    if (this.worldMeta?.mode === 'survival' && miningActive && hit) {
      const key = `${hit.x},${hit.y},${hit.z}`;
      if (this.miningTarget !== key) { this.miningTarget = key; this.miningProgress = 0; }
      const def = BLOCK_DEFS[hit.blockId];
      if (!def || def.hardness === Infinity) {
        this.miningProgress = 0; this.crackMesh.visible = false;
      } else {
        if (this.handSwing <= 0.05) this.handSwing = 0.75;
        let speed = 1.0;
        const held = this.inventory[this.hotbarSlot];
        const heldDef = held ? getDef(held.id) : null;
        if (heldDef?.toolType && def.tool === heldDef.toolType) speed = heldDef.speed || 2.5;
        this.miningProgress += (dt * speed) / Math.max(0.12, def.hardness);

        const atlas = getTextureAtlas();
        this.crackMat.map = atlas.crackTextures[Math.min(4, Math.floor(this.miningProgress * 5))];
        this.crackMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
        this.crackMesh.visible = true;

        if (this.miningProgress >= 1) {
          this.breakBlockAt(hit.x, hit.y, hit.z, hit.blockId);
          this.miningProgress = 0; this.miningTarget = null; this.crackMesh.visible = false;
        }
      }
    } else {
      this.miningProgress = 0; this.miningTarget = null; this.crackMesh.visible = false;
    }
  }

  updateSky(t) {
    const angle = (t - 0.25) * Math.PI * 2;
    const sunY = Math.sin(angle), sunX = Math.cos(angle);
    const sunDir = new THREE.Vector3(sunX, sunY, -0.35).normalize();

    this.sunMesh.position.set(this.camera.position.x + sunDir.x * 130, this.camera.position.y + sunDir.y * 130, this.camera.position.z + sunDir.z * 130);
    this.moonMesh.position.set(this.camera.position.x - sunDir.x * 130, this.camera.position.y - sunDir.y * 130, this.camera.position.z - sunDir.z * 130);

    // Snap shadow target to 2-unit grid to prevent shadow swimming
    const tx = Math.round(this.pos.x * 0.5) * 2;
    const ty = Math.round(this.pos.y * 0.5) * 2;
    const tz = Math.round(this.pos.z * 0.5) * 2;
    const lightDir = sunY > -0.05 ? sunDir : sunDir.clone().negate();
    this.sunLight.target.position.set(tx, ty, tz);
    this.sunLight.position.set(tx + lightDir.x * 65, ty + Math.max(18, lightDir.y * 65), tz + lightDir.z * 65);

    const isRain = this.atmosphere.weather === 'rain';
    const dayZenith = new THREE.Color(isRain ? 0x475569 : 0x2574e8);
    const dayHorizon = new THREE.Color(isRain ? 0x7b8ea3 : 0xaadff9);
    const sunsetZenith = new THREE.Color(0x3b2d6b);
    const sunsetHorizon = new THREE.Color(0xfb923c);
    const nightZenith = new THREE.Color(0x060a1c);
    const nightHorizon = new THREE.Color(0x131d3b);

    const zenith = new THREE.Color();
    const horizon = new THREE.Color();
    const sunColor = new THREE.Color(0xfff5cc);

    if (sunY > 0.22) {
      zenith.copy(dayZenith);
      horizon.copy(dayHorizon);
    } else if (sunY > -0.16) {
      const f = (sunY + 0.16) / 0.38;
      if (f < 0.5) {
        const k = f * 2;
        zenith.copy(nightZenith).lerp(sunsetZenith, k);
        horizon.copy(nightHorizon).lerp(sunsetHorizon, k);
      } else {
        const k = (f - 0.5) * 2;
        zenith.copy(sunsetZenith).lerp(dayZenith, k);
        horizon.copy(sunsetHorizon).lerp(dayHorizon, k);
      }
      sunColor.setHex(0xffa94d);
    } else {
      zenith.copy(nightZenith);
      horizon.copy(nightHorizon);
      sunColor.setHex(0x93c5fd);
    }

    const groundCol = horizon.clone().multiplyScalar(0.68);
    const daylight = THREE.MathUtils.clamp((sunY + 0.18) / 0.48, 0, 1);
    const rainDim = isRain ? 0.68 : 1.0;

    this.atmosphere.updateSkyColors(zenith, horizon, groundCol, sunDir, sunColor, (isRain ? 0.25 : 0.95) * (0.2 + daylight * 0.8), this.headUnderwater);

    if (this.headUnderwater) {
      this.scene.background.setHex(0x1d4ed8);
      this.scene.fog.color.setHex(0x1e40af);
      this.scene.fog.density = 0.065;
    } else {
      this.scene.background.copy(horizon);
      this.scene.fog.color.copy(horizon);
      const rd = this.world ? this.world.renderDistance : 5;
      const baseDensity = isRain ? 0.02 : (0.048 / Math.max(3, rd));
      this.scene.fog.density = baseDensity;
    }

    // Warm sunlight in day/sunset, soft cool moonlight at night
    this.sunLight.color.copy(sunY > -0.05 ? sunColor : new THREE.Color(0x94b8ff));
    this.sunLight.intensity = (0.22 + daylight * 0.95) * rainDim;
    this.hemiLight.color.copy(horizon);
    this.hemiLight.groundColor.setHex(daylight > 0.3 ? 0x4b5c43 : 0x1e293b);
    this.hemiLight.intensity = (0.28 + daylight * 0.58) * rainDim;

    // Update water & foliage shader uniforms
    const atlas = getTextureAtlas();
    if (atlas.shaderUniforms) {
      atlas.shaderUniforms.uSunDir.value.copy(sunDir);
      atlas.shaderUniforms.uDaylight.value = daylight;
    }
    return daylight;
  }

  emitHud(force = false) {
    if (!force && this.hudTimer < 0.08) return;
    this.hudTimer = 0;
    const biomeKey = this.worldMeta ? getBiome(Math.floor(this.pos.x), Math.floor(this.pos.z), this.worldMeta.seed) : 'plains';
    const biomeNames = { plains: '平原', forest: '森林', desert: '沙漠', snow: '雪原' };

    let longPressCharge = 0;
    if (this.rightTouchId !== null && !this.rightDragged && !this.rightLongPressTriggered) {
      longPressCharge = Math.min(1, (performance.now() - this.rightStartTime) / this.longPressMs);
    }

    const xpNeeded = 20 + this.level * 12;
    this.cb.onHudUpdate?.({
      health: this.health,
      hunger: this.hunger,
      oxygen: this.oxygen,
      xpFrac: Math.min(1, this.xp / xpNeeded),
      level: this.level,
      mode: this.worldMeta?.mode || 'survival',
      flying: this.flying,
      crouching: this.crouching,
      headUnderwater: this.headUnderwater,
      touchControlsEnabled: this.touchControlsEnabled,
      inventory: this.inventory,
      hotbarSlot: this.hotbarSlot,
      miningProgress: this.miningProgress,
      longPressCharge,
      debugOpen: this.debugOpen,
      debug: {
        x: this.pos.x.toFixed(1), y: this.pos.y.toFixed(1), z: this.pos.z.toFixed(1),
        biome: biomeNames[biomeKey] || '平原',
        fps: this.fps,
        chunks: this.world ? this.world.chunks.size : 0,
        players: this.remotePlayers.size + 1,
        timeStr: this.formatTimeOfDay(),
      },
    });
  }

  formatTimeOfDay() {
    const totalMinutes = Math.floor(this.timeOfDay * 24 * 60);
    return `${String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0; this.fpsTime = 0;
    }

    const atlas = getTextureAtlas();
    if (atlas.shaderUniforms) atlas.shaderUniforms.uTime.value = now * 0.001;

    if (this.mode === 'menu') {
      this.menuAngle += dt * 0.14;
      this.camera.position.set(Math.cos(this.menuAngle) * 24, 35 + Math.sin(this.menuAngle * 0.7) * 2.5, Math.sin(this.menuAngle) * 24);
      this.camera.lookAt(0, 22, 0);
      this.atmosphere.update(dt, this.camera.position, 0.9, false);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.world) {
      this.timeOfDay = (this.timeOfDay + dt / 600) % 1;
      const daylight = this.updateSky(this.timeOfDay);
      this.world.flickerLights(now * 0.001);
      this.emberTimer += dt;
      if (this.emberTimer >= 0.22 && this.world.fireSources.size > 0) {
        this.emberTimer = 0;
        for (const f of this.world.fireSources.values()) {
          if (Math.hypot(f.x - this.pos.x, f.z - this.pos.z) < 22 && Math.random() < (f.isCampfire ? 0.65 : 0.28)) {
            this.particles.emitEmber(f.x, f.y, f.z, f.isCampfire);
          }
        }
      }

      const biomeKey = getBiome(Math.floor(this.pos.x), Math.floor(this.pos.z), this.worldMeta?.seed || 1);
      this.atmosphere.update(dt, this.camera.position, daylight, biomeKey === 'snow');

      this.world.updateChunksAround(this.pos.x, this.pos.z, this.isTouchDevice ? 2 : 3);
      this.updatePhysics(dt);
      this.updateMining(dt);
      this.particles.update(dt);

      const isNight = this.timeOfDay < 0.22 || this.timeOfDay > 0.78;
      if (this.mobs) {
        this.mobs.update(
          dt, this.pos, isNight, this.worldMeta?.mode || 'survival',
          (dmg) => this.takeDamage(dmg),
          (cx, cy, cz) => this.detonateExplosion(cx, cy, cz, 2),
          (origin, dir) => { sound.playBow(); this.projectiles?.spawnArrow(origin, dir, false, 18); }
        );
      }

      if (this.projectiles) {
        this.projectiles.update(
          dt, this.mobs, this.pos,
          (mob, dir) => {
            const res = this.mobs.damageMob(mob, dir, 8);
            sound.playHurt();
            this.particles.burst(res.pos.x, res.pos.y + 0.6, res.pos.z, 0xef4444, 8);
            if (res.killed && res.drop) {
              this.addItem(res.drop.id, res.drop.count);
              if (res.drop.xp) this.addXp(res.drop.xp);
              this.cb.onToast?.(`🏹 箭矢擊殺！獲得 ${getDef(res.drop.id)?.name || '戰利品'} x${res.drop.count}`);
            }
          },
          (dmg) => this.takeDamage(dmg)
        );
      }

      for (const rp of this.remotePlayers.values()) rp.update(dt);

      this.wsTimer += dt;
      if (this.wsTimer >= 0.066 && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.wsTimer = 0;
        const held = this.inventory[this.hotbarSlot];
        this.ws.send(JSON.stringify({
          type: 'move',
          x: Number(this.pos.x.toFixed(2)), y: Number(this.pos.y.toFixed(2)), z: Number(this.pos.z.toFixed(2)),
          yaw: Number(this.yaw.toFixed(3)), pitch: Number(this.pitch.toFixed(3)),
          heldBlock: held ? held.id : 0,
        }));
      }

      this.saveTimer += dt;
      if (this.saveTimer >= 15) { this.saveTimer = 0; this.saveNow(); }

      this.hudTimer += dt;
      this.emitHud(false);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
