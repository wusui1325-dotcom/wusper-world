import { api } from './api.js';
import { GameEngine } from './engine.js';
import { getTextureAtlas, getDef, RECIPES, CREATIVE_CATALOG } from './textures.js';
import { sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const atlas = getTextureAtlas();

const LAYOUT_KEY = 'wusper_world_touch_layout_v1';
const DEFAULT_LAYOUT = {
  inv: { x: 74, y: 7 },
  chat: { x: 84, y: 7 },
  pause: { x: 94, y: 7 },
  jump: { x: 90, y: 72 },
  crouch: { x: 78, y: 76 },
};

let touchLayout = loadTouchLayout();
let selectedSwapSlot = -1;
let currentWorldMeta = null;
let weatherRain = false;
let craftFilter = 'all';
let minimapEnabled = true;
let lastMinimapTime = 0;

function loadTouchLayout() {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) return { ...DEFAULT_LAYOUT, ...JSON.parse(raw) };
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
}

function saveTouchLayout() {
  localStorage.setItem(LAYOUT_KEY, JSON.stringify(touchLayout));
}

function applyTouchLayout() {
  document.querySelectorAll('.movable-btn').forEach((btn) => {
    const id = btn.dataset.btnId;
    const pos = touchLayout[id] || DEFAULT_LAYOUT[id];
    if (pos) {
      btn.style.left = `${pos.x}%`;
      btn.style.top = `${pos.y}%`;
    }
  });
}

function toast(msg, isError = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = msg;
  $('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('zh-Hant', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

// ==================== ENGINE INIT ====================
const engine = new GameEngine($('game-canvas'), {
  onHudUpdate: renderHud,
  onChatMessage: appendChat,
  onPlayersChange: renderPlayersList,
  onFloatingJoystick: (j) => {
    const el = $('floating-joystick');
    const knob = $('floating-joystick-knob');
    if (!j.active) {
      el.classList.add('hidden');
      knob.style.transform = 'translate(0px, 0px)';
    } else {
      el.classList.remove('hidden');
      el.style.left = `${j.originX}px`;
      el.style.top = `${j.originY}px`;
      knob.style.transform = `translate(${j.knobX}px, ${j.knobY}px)`;
    }
  },
  onPauseToggle: (paused) => {
    $('pause-menu').classList.toggle('hidden', !paused);
    if (paused) syncPauseMenu();
  },
  onInventoryToggle: (open) => {
    $('inventory-modal').classList.toggle('hidden', !open);
    selectedSwapSlot = -1;
    if (open) renderInventoryModal();
  },
  onChatToggle: (open) => {
    $('chat-form').classList.toggle('hidden', !open);
    if (open) {
      $('chat-input').value = '';
      setTimeout(() => $('chat-input').focus(), 20);
    }
  },
  onDamageFlash: () => {
    $('damage-flash').classList.add('active');
    setTimeout(() => $('damage-flash').classList.remove('active'), 160);
  },
  onDeath: (isDead) => {
    $('death-overlay').classList.toggle('hidden', !isDead);
  },
  onToast: (m) => toast(m),
  onWorldSettingsSync: (meta) => {
    currentWorldMeta = meta;
    updateHudWorldPill();
    syncPauseMenu();
  },
});

// ==================== MOVABLE TOUCH CONTROLS & LAYOUT EDITOR ====================
function syncTouchControlsVisibility() {
  const show = engine.touchControlsEnabled || engine.layoutEditing;
  $('touch-controls').classList.toggle('hidden', !show);
  $('opt-touch-controls').checked = engine.touchControlsEnabled;
  applyTouchLayout();
}

function bindHoldActionBtn(el, onDown, onUp) {
  const down = (e) => {
    if (engine.layoutEditing) return;
    e.preventDefault();
    e.stopPropagation();
    el.classList.add('pressed');
    onDown();
  };
  const up = (e) => {
    if (engine.layoutEditing) return;
    e.preventDefault();
    e.stopPropagation();
    el.classList.remove('pressed');
    onUp();
  };
  el.addEventListener('touchstart', down, { passive: false });
  el.addEventListener('touchend', up, { passive: false });
  el.addEventListener('touchcancel', up, { passive: false });
  el.addEventListener('mousedown', down);
  el.addEventListener('mouseup', up);
  el.addEventListener('mouseleave', up);
}

bindHoldActionBtn(
  $('btn-touch-jump'),
  () => engine.setTouchJump(true),
  () => engine.setTouchJump(false)
);

bindHoldActionBtn(
  $('btn-touch-crouch'),
  () => engine.setTouchCrouch(true),
  () => engine.setTouchCrouch(false)
);

$('btn-touch-inv').addEventListener('click', (e) => {
  if (engine.layoutEditing) return;
  e.stopPropagation();
  engine.toggleInventory();
});
$('btn-touch-chat').addEventListener('click', (e) => {
  if (engine.layoutEditing) return;
  e.stopPropagation();
  engine.toggleChat();
});
$('btn-touch-pause').addEventListener('click', (e) => {
  if (engine.layoutEditing) return;
  e.stopPropagation();
  engine.togglePause();
});

// Drag-to-position logic for Layout Editor mode
let draggingBtn = null;
document.querySelectorAll('.movable-btn').forEach((btn) => {
  const startDrag = (clientX, clientY) => {
    if (!engine.layoutEditing) return;
    draggingBtn = btn;
    updateDragPos(clientX, clientY);
  };
  btn.addEventListener('pointerdown', (e) => {
    if (!engine.layoutEditing) return;
    e.preventDefault();
    e.stopPropagation();
    btn.setPointerCapture?.(e.pointerId);
    startDrag(e.clientX, e.clientY);
  });
  btn.addEventListener('pointermove', (e) => {
    if (!engine.layoutEditing || draggingBtn !== btn) return;
    e.preventDefault();
    updateDragPos(e.clientX, e.clientY);
  });
  btn.addEventListener('pointerup', () => {
    if (draggingBtn === btn) draggingBtn = null;
  });
  btn.addEventListener('pointercancel', () => {
    if (draggingBtn === btn) draggingBtn = null;
  });
});

function updateDragPos(clientX, clientY) {
  if (!draggingBtn) return;
  const xPct = Math.max(5, Math.min(95, (clientX / window.innerWidth) * 100));
  const yPct = Math.max(5, Math.min(92, (clientY / window.innerHeight) * 100));
  const id = draggingBtn.dataset.btnId;
  touchLayout[id] = { x: Number(xPct.toFixed(1)), y: Number(yPct.toFixed(1)) };
  draggingBtn.style.left = `${xPct}%`;
  draggingBtn.style.top = `${yPct}%`;
}

$('btn-edit-layout').addEventListener('click', () => {
  engine.layoutEditing = true;
  if (!engine.touchControlsEnabled) {
    engine.setTouchControlsEnabled(true);
  }
  $('pause-menu').classList.add('hidden');
  $('layout-editor-bar').classList.remove('hidden');
  $('touch-controls').classList.add('editing');
  syncTouchControlsVisibility();
});

$('btn-layout-reset').addEventListener('click', () => {
  touchLayout = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
  applyTouchLayout();
  saveTouchLayout();
  toast('已重設為預設按鍵位置');
});

$('btn-layout-done').addEventListener('click', () => {
  saveTouchLayout();
  engine.layoutEditing = false;
  draggingBtn = null;
  $('layout-editor-bar').classList.add('hidden');
  $('touch-controls').classList.remove('editing');
  $('pause-menu').classList.remove('hidden');
  syncPauseMenu();
  toast('觸控按鍵佈局已儲存！');
});

$('opt-touch-controls').addEventListener('change', (e) => {
  engine.setTouchControlsEnabled(e.target.checked);
  syncTouchControlsVisibility();
});

$('opt-longpress').addEventListener('input', (e) => {
  const ms = Number(e.target.value);
  $('val-longpress').textContent = `${ms}ms`;
  engine.setLongPressMs(ms);
});

// ==================== NAVIGATION ====================
function switchTab(tabName) {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
  if (tabName === 'saves') loadSaves();
  if (tabName === 'join') loadJoinWorlds();
  if (tabName === 'friends') loadFriends();
  if (tabName === 'account') renderAccountTab();
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => { sound.playClick(); switchTab(btn.dataset.tab); });
});

$('btn-goto-create').addEventListener('click', () => switchTab('create'));
$('btn-friends-goto-account').addEventListener('click', () => switchTab('account'));

// ==================== ACCOUNT UI ====================
function renderHeaderAccount() {
  const box = $('header-account');
  if (api.user) {
    box.innerHTML = `
      <div class="account-pill" id="pill-account">
        <span class="avatar-dot" style="background:${escapeHtml(api.user.avatarColor)}"></span>
        <span><b>${escapeHtml(api.user.displayName)}</b> <span class="muted">@${escapeHtml(api.user.username)}</span></span>
      </div>`;
  } else {
    box.innerHTML = `
      <div class="account-pill" id="pill-account">
        <span class="avatar-dot" style="background:#64748b"></span>
        <span>訪客模式（登入）</span>
      </div>`;
  }
  $('pill-account').addEventListener('click', () => switchTab('account'));
}

function renderAccountTab() {
  if (api.user) {
    $('account-auth-box').classList.add('hidden');
    $('account-profile-box').classList.remove('hidden');
    $('profile-avatar').style.background = api.user.avatarColor;
    $('profile-avatar').textContent = (api.user.displayName || api.user.username).slice(0, 1).toUpperCase();
    $('profile-display').textContent = api.user.displayName;
    $('profile-username').textContent = `@${api.user.username}`;
    $('prof-display').value = api.user.displayName;
    $('prof-color').value = api.user.avatarColor;
  } else {
    $('account-auth-box').classList.remove('hidden');
    $('account-profile-box').classList.add('hidden');
  }
}

document.querySelectorAll('.subtab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.subtab').forEach((b) => b.classList.toggle('active', b === btn));
    const isLogin = btn.dataset.auth === 'login';
    $('login-form').classList.toggle('hidden', !isLogin);
    $('register-form').classList.toggle('hidden', isLogin);
  });
});

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api.login($('login-username').value.trim(), $('login-password').value);
    toast('登入成功！歡迎回來');
    renderHeaderAccount(); renderAccountTab(); loadSaves(); loadFriends();
  } catch (err) { toast(err.message, true); }
});

$('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api.register($('reg-username').value.trim(), $('reg-password').value, $('reg-display').value.trim(), $('reg-color').value);
    toast('帳號創建成功！已自動登入');
    renderHeaderAccount(); renderAccountTab(); loadSaves();
  } catch (err) { toast(err.message, true); }
});

$('profile-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api.updateProfile($('prof-display').value.trim(), $('prof-color').value);
    toast('個人資料已更新');
    renderHeaderAccount(); renderAccountTab();
  } catch (err) { toast(err.message, true); }
});

$('btn-logout').addEventListener('click', async () => {
  await api.logout();
  toast('已登出帳號');
  renderHeaderAccount(); renderAccountTab(); loadSaves();
});

// ==================== SAVES TAB ====================
async function loadSaves() {
  $('saves-subtitle').textContent = api.user
    ? `雲端存檔（已登入：${api.user.displayName}）`
    : '本機訪客存檔（登入帳號即可雲端同步與好友連線）';
  const listEl = $('saves-list');
  listEl.innerHTML = '<div class="muted">載入存檔中...</div>';
  try {
    const { worlds } = await api.listWorlds();
    if (!worlds || worlds.length === 0) {
      listEl.innerHTML = `
        <div class="empty-box" style="grid-column:1/-1;">
          <p>目前還沒有任何世界存檔</p>
          <button class="btn btn-primary" id="empty-create-btn">✨ 創建第一個世界</button>
        </div>`;
      $('empty-create-btn').addEventListener('click', () => switchTab('create'));
      return;
    }

    listEl.innerHTML = worlds
      .map((w) => {
        const modeTag = w.mode === 'creative' ? '<span class="tag tag-creative">🪽 創造</span>' : '<span class="tag tag-survival">⚔️ 生存</span>';
        const joinTag = w.isLocal
          ? '<span class="tag tag-closed">本機單人</span>'
          : w.allowFriendsJoin
          ? '<span class="tag tag-open">好友可加入</span>'
          : '<span class="tag tag-closed">僅限自己</span>';
        return `
          <div class="world-card">
            <div class="wc-top">
              <div class="wc-title">${escapeHtml(w.name)}</div>
              <div style="display:flex;gap:5px;">${modeTag}${joinTag}</div>
            </div>
            <div class="wc-meta">
              <span>種子: ${w.seed}</span>
              ${!w.isLocal ? `<span>代碼: <b>${escapeHtml(w.joinCode)}</b></span>` : ''}
              <span>更新: ${fmtDate(w.updatedAt)}</span>
            </div>
            <div class="wc-actions">
              <button class="btn btn-primary" style="flex:1" data-enter="${escapeHtml(w.id)}">▶ 進入世界</button>
              <button class="btn btn-danger btn-sm" data-del="${escapeHtml(w.id)}" data-name="${escapeHtml(w.name)}">刪除</button>
            </div>
          </div>`;
      })
      .join('');

    listEl.querySelectorAll('[data-enter]').forEach((btn) => {
      btn.addEventListener('click', () => enterWorld(btn.dataset.enter));
    });
    listEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm(`確定要刪除世界「${btn.dataset.name}」嗎？此動作無法復原。`)) return;
        try { await api.deleteWorld(btn.dataset.del); toast('世界已刪除'); loadSaves(); }
        catch (err) { toast(err.message, true); }
      });
    });
  } catch (err) {
    listEl.innerHTML = `<div class="empty-box">${escapeHtml(err.message)}</div>`;
  }
}

// ==================== CREATE WORLD TAB ====================
document.querySelectorAll('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.mode-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    card.querySelector('input').checked = true;
  });
});

$('create-world-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const mode = document.querySelector('input[name="cw-mode"]:checked')?.value || 'survival';
  try {
    const { world } = await api.createWorld({
      name: $('cw-name').value.trim(),
      mode,
      terrain: $('cw-terrain').value,
      seed: $('cw-seed').value.trim(),
      allowFriendsJoin: $('cw-allow-friends').checked,
    });
    toast(`世界「${world.name}」創建完成！`);
    await enterWorld(world.id);
  } catch (err) { toast(err.message, true); }
});

// ==================== JOIN WORLD TAB ====================
async function loadJoinWorlds() {
  const el = $('join-friends-worlds');
  if (!api.user) {
    el.innerHTML = '<div class="empty-box" style="grid-column:1/-1;"><p>請先登入帳號以查看好友開放的世界並連線遊玩</p></div>';
    return;
  }
  el.innerHTML = '<div class="muted">搜尋好友世界中...</div>';
  try {
    const { worlds } = await api.getFriendWorlds();
    if (!worlds || worlds.length === 0) {
      el.innerHTML = '<div class="empty-box" style="grid-column:1/-1;"><p>目前沒有開放中的好友世界。你可以到「好友管理」新增好友，或直接輸入上方世界代碼加入！</p></div>';
      return;
    }
    el.innerHTML = worlds
      .map((w) => {
        const modeTag = w.mode === 'creative' ? '<span class="tag tag-creative">🪽 創造</span>' : '<span class="tag tag-survival">⚔️ 生存</span>';
        const liveTag = w.hostInWorld ? '<span class="tag tag-live">● 房主遊玩中</span>' : '<span class="tag tag-open">開放加入</span>';
        return `
          <div class="world-card">
            <div class="wc-top">
              <div class="wc-title">${escapeHtml(w.name)}</div>
              <div style="display:flex;gap:5px;">${modeTag}${liveTag}</div>
            </div>
            <div class="wc-meta">
              <span>房主: <b>${escapeHtml(w.ownerName)}</b> (@${escapeHtml(w.ownerUsername)})</span>
              <span>代碼: ${escapeHtml(w.joinCode)}</span>
            </div>
            <div class="wc-actions">
              <button class="btn btn-primary" style="flex:1" data-join-id="${escapeHtml(w.id)}">🚀 加入好友世界</button>
            </div>
          </div>`;
      })
      .join('');
    el.querySelectorAll('[data-join-id]').forEach((b) => {
      b.addEventListener('click', () => enterWorld(b.dataset.joinId));
    });
  } catch (err) { el.innerHTML = `<div class="empty-box">${escapeHtml(err.message)}</div>`; }
}

$('btn-refresh-join').addEventListener('click', loadJoinWorlds);

$('join-code-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!api.user) { toast('請先登入帳號才能加入多人世界', true); switchTab('account'); return; }
  try {
    const { world } = await api.joinWorldByCode($('join-code-input').value.trim());
    toast(`正在加入 ${world.ownerName} 的世界「${world.name}」...`);
    await enterWorld(world.id);
  } catch (err) { toast(err.message, true); }
});

// ==================== FRIENDS TAB ====================
async function loadFriends() {
  if (!api.user) {
    $('friends-guest-notice').classList.remove('hidden');
    $('friends-content').classList.add('hidden');
    $('friend-req-badge').classList.add('hidden');
    return;
  }
  $('friends-guest-notice').classList.add('hidden');
  $('friends-content').classList.remove('hidden');

  try {
    const { friends, incoming, outgoing } = await api.getFriends();
    const badge = $('friend-req-badge');
    badge.textContent = incoming.length;
    badge.classList.toggle('hidden', incoming.length === 0);

    $('friend-requests-section').classList.toggle('hidden', incoming.length === 0);
    $('friend-requests-list').innerHTML = incoming
      .map(
        (r) => `
      <div class="friend-row">
        <div class="friend-info">
          <div class="avatar-md" style="background:${escapeHtml(r.avatarColor)}">${escapeHtml(r.displayName.slice(0, 1).toUpperCase())}</div>
          <div>
            <div class="bold">${escapeHtml(r.displayName)} <span class="muted small">@${escapeHtml(r.username)}</span></div>
            <div class="muted small">想加你為好友</div>
          </div>
        </div>
        <div class="btn-group">
          <button class="btn btn-primary btn-sm" data-accept="${escapeHtml(r.requestId)}">接受</button>
          <button class="btn btn-danger btn-sm" data-reject="${escapeHtml(r.requestId)}">拒絕</button>
        </div>
      </div>`
      )
      .join('');

    $('friend-requests-list').querySelectorAll('[data-accept]').forEach((b) => {
      b.addEventListener('click', async () => { await api.respondFriendRequest(b.dataset.accept, 'accept'); toast('已接受好友邀請！'); loadFriends(); });
    });
    $('friend-requests-list').querySelectorAll('[data-reject]').forEach((b) => {
      b.addEventListener('click', async () => { await api.respondFriendRequest(b.dataset.reject, 'reject'); toast('已拒絕邀請'); loadFriends(); });
    });

    if (friends.length === 0) {
      $('friends-list').innerHTML = '<div class="empty-box"><p>還沒有好友，輸入對方的帳號名稱來發送邀請吧！</p></div>';
    } else {
      $('friends-list').innerHTML = friends
        .map((f) => {
          const dotClass = f.inWorld ? 'status-playing' : f.online ? 'status-online' : 'status-offline';
          const statusText = f.inWorld
            ? `正在遊玩「${escapeHtml(f.activeWorld.name)}」（${f.activeWorld.mode === 'creative' ? '創造' : '生存'}）${f.canJoin ? '' : ' · 未開放加入'}`
            : f.online ? '在線（主選單）' : '離線';
          return `
            <div class="friend-row">
              <div class="friend-info">
                <div class="avatar-md" style="background:${escapeHtml(f.avatarColor)}">${escapeHtml(f.displayName.slice(0, 1).toUpperCase())}</div>
                <div>
                  <div class="bold">${escapeHtml(f.displayName)} <span class="muted small">@${escapeHtml(f.username)}</span></div>
                  <div class="small muted"><span class="status-dot ${dotClass}"></span>${statusText}</div>
                </div>
              </div>
              <div class="btn-group">
                ${f.canJoin ? `<button class="btn btn-primary btn-sm" data-join-friend="${escapeHtml(f.activeWorld.id)}">🚀 加入世界</button>` : ''}
                <button class="btn btn-danger btn-sm" data-remove-friend="${escapeHtml(f.id)}">移除</button>
              </div>
            </div>`;
        })
        .join('');

      $('friends-list').querySelectorAll('[data-join-friend]').forEach((b) => {
        b.addEventListener('click', () => enterWorld(b.dataset.joinFriend));
      });
      $('friends-list').querySelectorAll('[data-remove-friend]').forEach((b) => {
        b.addEventListener('click', async () => {
          if (!confirm('確定要移除這位好友嗎？')) return;
          await api.removeFriend(b.dataset.removeFriend);
          toast('已移除好友');
          loadFriends();
        });
      });
    }

    $('friend-outgoing-section').classList.toggle('hidden', outgoing.length === 0);
    $('friend-outgoing-list').innerHTML = outgoing
      .map(
        (o) => `
      <div class="friend-row">
        <div class="friend-info">
          <div class="avatar-md" style="background:${escapeHtml(o.avatarColor)}">${escapeHtml(o.displayName.slice(0, 1).toUpperCase())}</div>
          <div>
            <div class="bold">${escapeHtml(o.displayName)} <span class="muted small">@${escapeHtml(o.username)}</span></div>
            <div class="small muted">等待對方確認...</div>
          </div>
        </div>
      </div>`
      )
      .join('');
  } catch (err) { toast(err.message, true); }
}

$('btn-refresh-friends').addEventListener('click', loadFriends);
$('add-friend-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api.sendFriendRequest($('add-friend-input').value.trim());
    toast(res.message || '已發送好友邀請');
    $('add-friend-input').value = '';
    loadFriends();
  } catch (err) { toast(err.message, true); }
});

// ==================== ENTER WORLD ====================
async function enterWorld(worldId) {
  try {
    const data = await api.loadWorld(worldId);
    currentWorldMeta = data.world;
    $('main-menu').classList.add('hidden');
    $('game-hud').classList.remove('hidden');
    $('chat-messages').innerHTML = '';
    syncTouchControlsVisibility();
    updateHudWorldPill();
    await engine.startWorld(data.world, data.blocks, data.playerState);
    appendChat({
      system: true,
      text: engine.touchControlsEnabled
        ? `歡迎進入「${data.world.name}」（左半屏拖動移動 · 右半屏短按放置攻擊／長按挖掘／拖動視角）`
        : `歡迎進入「${data.world.name}」（按 E 開啟背包/合成，按 Shift 蹲下防摔落，按 ESC 開啟選單）`,
    });
  } catch (err) { toast(err.message, true); }
}

function updateHudWorldPill() {
  if (!currentWorldMeta) return;
  $('hud-world-name').textContent = currentWorldMeta.name;
  $('hud-world-mode').textContent = currentWorldMeta.mode === 'creative' ? '🪽 創造' : '⚔️ 生存';
  $('hud-world-code').textContent = currentWorldMeta.isLocal ? '本機' : `代碼: ${currentWorldMeta.joinCode}`;
  $('hud-friends-status').textContent = currentWorldMeta.isLocal
    ? ''
    : currentWorldMeta.allowFriendsJoin
    ? '● 好友可加入'
    : '○ 已關閉加入';
}

$('hud-world-code').addEventListener('click', () => {
  if (currentWorldMeta && !currentWorldMeta.isLocal) {
    navigator.clipboard?.writeText(currentWorldMeta.joinCode);
    toast(`已複製世界代碼：${currentWorldMeta.joinCode}`);
  }
});

// ==================== HUD RENDERING ====================
function renderHud(state) {
  $('underwater-tint').classList.toggle('active', !!state.headUnderwater);

  // Mobile right-half long-press charge ring
  const ring = $('longpress-ring');
  if (ring) {
    if (state.longPressCharge > 0.12 && state.longPressCharge < 1) {
      ring.classList.remove('hidden');
      ring.style.transform = `scale(${(0.45 + state.longPressCharge * 0.75).toFixed(2)})`;
      ring.style.opacity = String(0.35 + state.longPressCharge * 0.65);
    } else {
      ring.classList.add('hidden');
    }
  }

  const mb = $('mining-bar-wrap');
  if (state.miningProgress > 0.02) {
    mb.classList.remove('hidden');
    $('mining-bar-fill').style.width = `${Math.min(100, Math.round(state.miningProgress * 100))}%`;
  } else {
    mb.classList.add('hidden');
  }

  const isCreative = state.mode === 'creative';
  $('survival-bars').classList.toggle('hidden', isCreative);
  $('xp-bar-wrap')?.classList.toggle('hidden', isCreative);
  $('creative-badge').classList.toggle('hidden', !isCreative);

  // Underwater oxygen bubbles
  const oxyEl = $('oxygen-bar');
  if (oxyEl) {
    if (!isCreative && (state.headUnderwater || state.oxygen < 9.9)) {
      oxyEl.classList.remove('hidden');
      const bubbles = Math.max(0, Math.ceil(state.oxygen));
      oxyEl.textContent = '🫧'.repeat(bubbles) + '▫️'.repeat(Math.max(0, 10 - bubbles));
    } else {
      oxyEl.classList.add('hidden');
    }
  }

  // XP bar
  if (!isCreative && $('xp-bar-fill')) {
    $('xp-bar-fill').style.width = `${Math.round((state.xpFrac || 0) * 100)}%`;
    $('xp-level').textContent = state.level > 0 ? `Lv.${state.level}` : '';
  }

  // Minimap redraw at ~4Hz
  const now = performance.now();
  if (minimapEnabled && now - lastMinimapTime > 240) {
    lastMinimapTime = now;
    engine.drawMinimap($('minimap-canvas'));
  }

  // Update Crouch button label when flying
  const crouchLabel = $('btn-touch-crouch')?.querySelector('span');
  if (crouchLabel) crouchLabel.textContent = state.flying ? '下降' : '蹲下';

  if (isCreative) {
    $('creative-badge').textContent = state.flying ? '🪽 飛行中（跳躍上升 / 蹲下下降）' : '🪽 創造模式（連按跳躍飛行）';
  } else {
    const fullHearts = Math.ceil(state.health / 2);
    const fullFood = Math.ceil(state.hunger / 2);
    $('health-bar').textContent = '❤️'.repeat(Math.max(0, fullHearts)) + '🖤'.repeat(Math.max(0, 10 - fullHearts));
    $('hunger-bar').textContent = '🍗'.repeat(Math.max(0, fullFood)) + '▫️'.repeat(Math.max(0, 10 - fullFood));
  }

  const hotbarEl = $('hotbar');
  let html = '';
  for (let i = 0; i < 9; i++) {
    const slot = state.inventory[i];
    const active = i === state.hotbarSlot ? ' active' : '';
    const icon = slot && atlas.icons[slot.id] ? `<img src="${atlas.icons[slot.id]}" alt="" />` : '';
    const count = slot && slot.count > 1 && !isCreative ? `<span class="slot-count">${slot.count}</span>` : '';
    html += `<div class="slot${active}" data-hotbar="${i}"><span class="slot-key">${i + 1}</span>${icon}${count}</div>`;
  }
  hotbarEl.innerHTML = html;

  const held = state.inventory[state.hotbarSlot];
  $('held-item-name').textContent = held ? getDef(held.id)?.name || '' : '';

  const dbg = $('debug-panel');
  dbg.classList.toggle('hidden', !state.debugOpen);
  if (state.debugOpen) {
    dbg.innerHTML = `
      <div>XYZ: ${state.debug.x} / ${state.debug.y} / ${state.debug.z} ${state.crouching ? '[潛行]' : ''}</div>
      <div>生態域: ${state.debug.biome} | 時間: ${state.debug.timeStr}</div>
      <div>FPS: ${state.debug.fps} | 區塊: ${state.debug.chunks} | 玩家: ${state.debug.players}</div>
    `;
  }
}

$('hotbar').addEventListener('pointerdown', (e) => {
  const slotEl = e.target.closest('[data-hotbar]');
  if (!slotEl) return;
  e.preventDefault();
  e.stopPropagation();
  engine.selectHotbarSlot(Number(slotEl.dataset.hotbar));
});

function appendChat(msg) {
  const el = document.createElement('div');
  el.className = 'chat-msg' + (msg.system ? ' system' : '');
  if (msg.system) el.textContent = msg.text;
  else el.innerHTML = `<b style="color:${escapeHtml(msg.avatarColor || '#4ade80')}">${escapeHtml(msg.displayName)}</b>: ${escapeHtml(msg.text)}`;
  const list = $('chat-messages');
  list.appendChild(el);
  while (list.children.length > 8) list.removeChild(list.firstChild);
}

$('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const txt = $('chat-input').value.trim();
  if (txt) engine.sendChat(txt);
  $('chat-input').value = '';
  engine.toggleChat(false);
});

// ==================== INVENTORY & CRAFTING MODAL ====================
function renderInventoryModal() {
  const isCreative = currentWorldMeta?.mode === 'creative';
  $('inv-title').textContent = isCreative ? '創造模式方塊圖鑑' : '背包與合成工作台';
  $('inv-survival-view').classList.toggle('hidden', isCreative);
  $('inv-creative-view').classList.toggle('hidden', !isCreative);

  if (isCreative) {
    const cat = $('creative-catalog');
    cat.innerHTML = CREATIVE_CATALOG.map((id) => {
      const def = getDef(id);
      return `<div class="slot" title="${escapeHtml(def?.name || '')}" data-creative-id="${id}">
        <img src="${atlas.icons[id] || ''}" alt="" />
      </div>`;
    }).join('');
    cat.querySelectorAll('[data-creative-id]').forEach((el) => {
      el.addEventListener('click', () => {
        engine.setHotbarItemCreative(Number(el.dataset.creativeId));
        toast(`已放入快捷欄 ${engine.hotbarSlot + 1}：${getDef(Number(el.dataset.creativeId))?.name}`);
      });
    });
    return;
  }

  const renderSlot = (i) => {
    const slot = engine.inventory[i];
    const sel = i === selectedSwapSlot ? ' selected-swap' : '';
    const def = slot ? getDef(slot.id) : null;
    const icon = slot && atlas.icons[slot.id] ? `<img src="${atlas.icons[slot.id]}" alt="" />` : '';
    const count = slot && slot.count > 1 ? `<span class="slot-count">${slot.count}</span>` : '';
    return `<div class="slot${sel}" data-slot="${i}" title="${escapeHtml(def?.name || '空')}">${icon}${count}</div>`;
  };

  let bpHtml = '';
  for (let i = 9; i < 36; i++) bpHtml += renderSlot(i);
  $('inv-backpack').innerHTML = bpHtml;

  let hbHtml = '';
  for (let i = 0; i < 9; i++) hbHtml += renderSlot(i);
  $('inv-hotbar-mirror').innerHTML = hbHtml;

  $('inv-survival-view').querySelectorAll('[data-slot]').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.dataset.slot);
      if (selectedSwapSlot === -1) selectedSwapSlot = idx;
      else { engine.swapSlots(selectedSwapSlot, idx); selectedSwapSlot = -1; }
      renderInventoryModal();
    });
  });

  const filteredRecipes = RECIPES.filter((r) => {
    if (craftFilter === 'craftable') return engine.canCraft(r);
    if (craftFilter === 'tool') return r.cat === 'tool';
    if (craftFilter === 'build') return r.cat === 'build';
    return true;
  });
  $('crafting-list').innerHTML = (filteredRecipes.length ? filteredRecipes : []).map((r) => {
    const outDef = getDef(r.out.id);
    const can = engine.canCraft(r);
    const reqStr = r.in
      .map((req) => `${getDef(req.id)?.name || req.id} x${req.count} (現有 ${engine.countItem(req.id)})`)
      .join(' + ');
    return `
      <div class="craft-row">
        <div class="craft-info">
          <img src="${atlas.icons[r.out.id] || ''}" alt="" />
          <div>
            <div class="bold small">${escapeHtml(outDef?.name || '')} x${r.out.count}</div>
            <div class="craft-req">${escapeHtml(reqStr)}</div>
          </div>
        </div>
        <button class="btn ${can ? 'btn-primary' : 'btn-ghost'} btn-sm" ${can ? '' : 'disabled style="opacity:0.45;cursor:not-allowed"'} data-craft="${r.id}">合成</button>
      </div>`;
  }).join('');

  $('crafting-list').querySelectorAll('[data-craft]').forEach((b) => {
    b.addEventListener('click', () => { if (engine.craft(b.dataset.craft)) renderInventoryModal(); });
  });
}

$('btn-close-inv').addEventListener('click', () => engine.toggleInventory(false));

// ==================== PAUSE MENU ====================
function syncPauseMenu() {
  if (!currentWorldMeta) return;
  $('pause-world-title').textContent = currentWorldMeta.name;
  $('pause-world-meta').textContent = `模式：${currentWorldMeta.mode === 'creative' ? '創造' : '生存'} · 種子：${currentWorldMeta.seed}`;
  $('pause-code-display').textContent = currentWorldMeta.isLocal ? 'LOCAL' : currentWorldMeta.joinCode;
  $('pause-allow-friends').checked = !!currentWorldMeta.allowFriendsJoin;
  $('pause-owner-controls').classList.toggle('hidden', !currentWorldMeta.isOwner || currentWorldMeta.isLocal);
  $('opt-touch-controls').checked = engine.touchControlsEnabled;
  $('opt-longpress').value = engine.longPressMs;
  $('val-longpress').textContent = `${engine.longPressMs}ms`;
  syncQualityButtons();
}

function renderPlayersList(players) {
  $('pause-players-list').innerHTML = players
    .map(
      (p) => `
    <div class="player-chip">
      <span class="avatar-dot" style="background:${escapeHtml(p.avatarColor || '#4ade80')}"></span>
      <span>${escapeHtml(p.displayName)}</span>
    </div>`
    )
    .join('');
}

$('btn-resume').addEventListener('click', () => engine.togglePause(false));

$('pause-allow-friends').addEventListener('change', async (e) => {
  if (!currentWorldMeta || !currentWorldMeta.isOwner) return;
  const allow = e.target.checked;
  try {
    const res = await api.updateWorldSettings(currentWorldMeta.id, { allowFriendsJoin: allow });
    if (res.world) {
      currentWorldMeta = res.world;
      engine.worldMeta = res.world;
      updateHudWorldPill();
      toast(allow ? '已開啟「允許好友加入此世界」' : '已關閉「允許好友加入此世界」');
    }
  } catch (err) { e.target.checked = !allow; toast(err.message, true); }
});

$('btn-copy-code').addEventListener('click', () => {
  if (currentWorldMeta && !currentWorldMeta.isLocal) {
    navigator.clipboard?.writeText(currentWorldMeta.joinCode);
    toast(`已複製世界代碼：${currentWorldMeta.joinCode}`);
  }
});

$('btn-mode-survival').addEventListener('click', () => switchWorldMode('survival'));
$('btn-mode-creative').addEventListener('click', () => switchWorldMode('creative'));

async function switchWorldMode(mode) {
  if (!currentWorldMeta || !currentWorldMeta.isOwner) return;
  try {
    const res = await api.updateWorldSettings(currentWorldMeta.id, { mode });
    if (res.world) {
      currentWorldMeta = res.world;
      engine.worldMeta = res.world;
      if (mode === 'survival') engine.flying = false;
      updateHudWorldPill(); syncPauseMenu(); engine.emitHud(true);
      toast(`已切換為${mode === 'creative' ? '創造' : '生存'}模式`);
    }
  } catch (err) { toast(err.message, true); }
}

document.querySelectorAll('[data-time]').forEach((btn) => {
  btn.addEventListener('click', () => { engine.setTimeOfDay(Number(btn.dataset.time)); toast('已調整世界時間'); });
});

$('btn-weather-toggle').addEventListener('click', () => {
  weatherRain = !weatherRain;
  engine.setWeather(weatherRain ? 'rain' : 'clear');
  toast(weatherRain ? '天氣已切換為雨雪' : '天氣已切換為晴天');
});

$('opt-rd').addEventListener('input', (e) => { $('val-rd').textContent = e.target.value; engine.setRenderDistance(e.target.value); });
$('opt-sens').addEventListener('input', (e) => { $('val-sens').textContent = e.target.value; engine.setSensitivity(e.target.value); });
$('opt-vol').addEventListener('input', (e) => { $('val-vol').textContent = `${e.target.value}%`; sound.setVolume(Number(e.target.value) / 100); });
$('btn-save-now').addEventListener('click', async () => { await engine.saveNow(); toast('世界存檔已完成！'); });

async function backToMainMenu() {
  engine.layoutEditing = false;
  $('layout-editor-bar').classList.add('hidden');
  $('touch-controls').classList.remove('editing');
  await engine.exitToMenu();
  $('game-hud').classList.add('hidden');
  $('pause-menu').classList.add('hidden');
  $('inventory-modal').classList.add('hidden');
  $('death-overlay').classList.add('hidden');
  $('main-menu').classList.remove('hidden');
  loadSaves();
}

$('btn-exit-menu').addEventListener('click', backToMainMenu);
$('btn-death-exit').addEventListener('click', backToMainMenu);
$('btn-respawn').addEventListener('click', () => engine.respawn());


document.querySelectorAll('.cf-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    craftFilter = btn.dataset.cf || 'all';
    document.querySelectorAll('.cf-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderInventoryModal();
  });
});

$('opt-minimap')?.addEventListener('change', (e) => {
  minimapEnabled = e.target.checked;
  $('minimap-wrap')?.classList.toggle('hidden', !minimapEnabled);
});


function syncQualityButtons() {
  document.querySelectorAll('[data-quality]').forEach((b) => {
    const active = b.dataset.quality === engine.graphicsQuality;
    b.classList.toggle('btn-primary', active);
    b.classList.toggle('btn-ghost', !active);
  });
}

document.querySelectorAll('[data-quality]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const q = btn.dataset.quality;
    engine.setGraphicsQuality(q);
    syncQualityButtons();
    const names = { low: '流暢（無陰影／高幀率）', medium: '標準（柔光陰影）', high: '極致（高解析軟陰影）' };
    toast(`畫質已切換為：${names[q] || q}`);
  });
});

// ==================== BOOTSTRAP ====================
(async function init() {
  applyTouchLayout();
  syncTouchControlsVisibility();
  await api.me();
  renderHeaderAccount();
  renderAccountTab();
  await loadSaves();
  if (api.user) loadFriends();
})();
