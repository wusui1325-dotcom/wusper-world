import * as THREE from 'three';
import { BLOCK, ITEM } from './textures.js';

function makeNametagSprite(text, color = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(16, 12, 224, 40, 10);
  ctx.fill();
  ctx.font = 'bold 24px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.8, 0.45, 1);
  return sprite;
}

export class RemotePlayer {
  constructor(scene, info) {
    this.scene = scene;
    this.userId = info.userId;
    this.username = info.username;
    this.displayName = info.displayName || info.username;
    this.avatarColor = info.avatarColor || '#4ade80';

    this.group = new THREE.Group();
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
    const shirtMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(this.avatarColor) });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.24, 0.65, 0.24);
    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.14, 0.325, 0);
    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.14, 0.325, 0);

    // Torso
    this.body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.28), shirtMat);
    this.body.position.set(0, 0.99, 0);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.2, 0.62, 0.2);
    this.leftArm = new THREE.Mesh(armGeo, shirtMat);
    this.leftArm.position.set(-0.37, 0.99, 0);
    this.rightArm = new THREE.Mesh(armGeo, shirtMat);
    this.rightArm.position.set(0.37, 0.99, 0);

    // Head
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.56, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), eyeMat);
    eyeL.position.set(-0.1, 0.04, -0.23);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), eyeMat);
    eyeR.position.set(0.1, 0.04, -0.23);
    this.headGroup.add(head, eyeL, eyeR);

    // Nametag
    const tag = makeNametagSprite(this.displayName, '#f8fafc');
    tag.position.set(0, 2.15, 0);

    this.group.add(this.leftLeg, this.rightLeg, this.body, this.leftArm, this.rightArm, this.headGroup, tag);
    this.targetPos = new THREE.Vector3(info.x || 0, info.y || 34, info.z || 0);
    this.group.position.copy(this.targetPos);
    this.targetYaw = info.yaw || 0;
    this.targetPitch = info.pitch || 0;
    this.walkPhase = 0;

    this.scene.add(this.group);
  }

  setTarget(x, y, z, yaw, pitch) {
    this.targetPos.set(x, y, z);
    this.targetYaw = yaw;
    this.targetPitch = pitch;
  }

  update(dt) {
    const prev = this.group.position.clone();
    this.group.position.lerp(this.targetPos, Math.min(1, dt * 12));
    const speed = prev.distanceTo(this.group.position) / Math.max(dt, 0.001);

    // Smooth yaw
    let dy = this.targetYaw - this.group.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.group.rotation.y += dy * Math.min(1, dt * 12);
    this.headGroup.rotation.x = THREE.MathUtils.clamp(this.targetPitch, -1.2, 1.2);

    if (speed > 0.3) {
      this.walkPhase += dt * 10;
      const swing = Math.sin(this.walkPhase) * 0.55;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.8;
      this.rightArm.rotation.x = swing * 0.8;
    } else {
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.leftArm.rotation.x *= 0.85;
      this.rightArm.rotation.x *= 0.85;
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

export class MobManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.mobs = [];
    this.spawnTimer = 2;
  }

  createMobMesh(type) {
    const group = new THREE.Group();
    if (type === 'pig') {
      const mat = new THREE.MeshLambertMaterial({ color: 0xf4a3b5 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.95), mat);
      body.position.y = 0.55;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.45), mat);
      head.position.set(0, 0.7, -0.58);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), new THREE.MeshLambertMaterial({ color: 0xd97a92 }));
      snout.position.set(0, 0.62, -0.82);
      const legGeo = new THREE.BoxGeometry(0.16, 0.35, 0.16);
      for (const [lx, lz] of [[-0.2, -0.32], [0.2, -0.32], [-0.2, 0.32], [0.2, 0.32]]) {
        const leg = new THREE.Mesh(legGeo, mat);
        leg.position.set(lx, 0.18, lz);
        group.add(leg);
      }
      group.add(body, head, snout);
    } else if (type === 'sheep') {
      const wool = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      const skin = new THREE.MeshLambertMaterial({ color: 0xd6b89c });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 1.0), wool);
      body.position.y = 0.65;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.48), skin);
      head.position.set(0, 0.85, -0.58);
      const legGeo = new THREE.BoxGeometry(0.16, 0.42, 0.16);
      for (const [lx, lz] of [[-0.22, -0.34], [0.22, -0.34], [-0.22, 0.34], [0.22, 0.34]]) {
        const leg = new THREE.Mesh(legGeo, skin);
        leg.position.set(lx, 0.21, lz);
        group.add(leg);
      }
      group.add(body, head);
    } else if (type === 'zombie') {
      const skin = new THREE.MeshLambertMaterial({ color: 0x4d7c3f });
      const shirt = new THREE.MeshLambertMaterial({ color: 0x2563eb });
      const pants = new THREE.MeshLambertMaterial({ color: 0x312e81 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.28), shirt);
      body.position.y = 1.0;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skin);
      head.position.y = 1.56;
      const armGeo = new THREE.BoxGeometry(0.18, 0.18, 0.62);
      const armL = new THREE.Mesh(armGeo, skin);
      armL.position.set(-0.36, 1.2, -0.32);
      const armR = new THREE.Mesh(armGeo, skin);
      armR.position.set(0.36, 1.2, -0.32);
      const legGeo = new THREE.BoxGeometry(0.22, 0.66, 0.22);
      const legL = new THREE.Mesh(legGeo, pants); legL.position.set(-0.14, 0.33, 0);
      const legR = new THREE.Mesh(legGeo, pants); legR.position.set(0.14, 0.33, 0);
      group.add(body, head, armL, armR, legL, legR);
    } else {
      // Slime
      const outer = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.85, 0.85),
        new THREE.MeshLambertMaterial({ color: 0x4ade80, transparent: true, opacity: 0.78 })
      );
      outer.position.y = 0.425;
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: 0x16a34a }));
      inner.position.y = 0.425;
      group.add(outer, inner);
    }
    return group;
  }

  spawnNear(playerPos, isNight, mode) {
    if (this.mobs.length >= 12) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = 14 + Math.random() * 18;
    const x = Math.floor(playerPos.x + Math.cos(angle) * dist);
    const z = Math.floor(playerPos.z + Math.sin(angle) * dist);

    // Find ground Y
    let groundY = -1;
    for (let y = 58; y > 5; y--) {
      if (this.world.isSolid(x, y, z) && !this.world.isSolid(x, y + 1, z) && !this.world.isLiquid(x, y + 1, z)) {
        groundY = y + 1;
        break;
      }
    }
    if (groundY < 0) return;

    const hostile = isNight && mode === 'survival' && Math.random() < 0.6;
    const type = hostile ? (Math.random() < 0.65 ? 'zombie' : 'slime') : (Math.random() < 0.5 ? 'pig' : 'sheep');

    const mesh = this.createMobMesh(type);
    mesh.position.set(x + 0.5, groundY, z + 0.5);
    this.scene.add(mesh);

    this.mobs.push({
      id: Math.random().toString(36).slice(2),
      type,
      hostile,
      mesh,
      hp: hostile ? 18 : 10,
      maxHp: hostile ? 18 : 10,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.random() * Math.PI * 2,
      aiTimer: 1 + Math.random() * 3,
      attackCooldown: 0,
      hurtFlash: 0,
    });
  }

  hitMob(origin, dir, damage = 3) {
    let best = null;
    let bestDist = 4.2;
    for (const mob of this.mobs) {
      const center = mob.mesh.position.clone().add(new THREE.Vector3(0, 0.85, 0));
      const toMob = center.clone().sub(origin);
      const proj = toMob.dot(dir);
      if (proj < 0 || proj > bestDist) continue;
      const closest = origin.clone().addScaledVector(dir, proj);
      if (closest.distanceTo(center) < 0.85) {
        bestDist = proj;
        best = mob;
      }
    }
    if (!best) return null;

    best.hp -= damage;
    best.hurtFlash = 0.25;
    best.vy = 4.5;
    best.vx = dir.x * 5;
    best.vz = dir.z * 5;

    if (best.hp <= 0) {
      this.scene.remove(best.mesh);
      this.mobs = this.mobs.filter((m) => m !== best);
      const drops = {
        pig: { id: ITEM.PORKCHOP, count: 1 },
        sheep: { id: BLOCK.WOOL_WHITE, count: 1 },
        zombie: { id: ITEM.COAL, count: 1 },
        slime: { id: ITEM.APPLE, count: 1 },
      };
      return { killed: true, pos: best.mesh.position.clone(), drop: drops[best.type] || null };
    }
    return { killed: false, pos: best.mesh.position.clone(), drop: null };
  }

  update(dt, playerPos, isNight, mode, onPlayerHit) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 4.5;
      this.spawnNear(playerPos, isNight, mode);
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];
      const pos = mob.mesh.position;
      const dist = pos.distanceTo(playerPos);

      // Despawn far mobs or zombies in daytime
      if (dist > 52 || (mob.type === 'zombie' && !isNight)) {
        this.scene.remove(mob.mesh);
        this.mobs.splice(i, 1);
        continue;
      }

      if (mob.attackCooldown > 0) mob.attackCooldown -= dt;
      if (mob.hurtFlash > 0) {
        mob.hurtFlash -= dt;
        mob.mesh.scale.setScalar(1 + mob.hurtFlash * 0.25);
      } else {
        mob.mesh.scale.setScalar(1);
      }

      // AI Movement
      mob.aiTimer -= dt;
      if (mob.hostile && mode === 'survival' && dist < 18) {
        const dx = playerPos.x - pos.x;
        const dz = playerPos.z - pos.z;
        mob.yaw = Math.atan2(-dx, -dz);
        const speed = mob.type === 'slime' ? 2.4 : 2.8;
        mob.vx = THREE.MathUtils.lerp(mob.vx, (dx / Math.max(dist, 0.1)) * speed, dt * 4);
        mob.vz = THREE.MathUtils.lerp(mob.vz, (dz / Math.max(dist, 0.1)) * speed, dt * 4);

        if (dist < 1.55 && mob.attackCooldown <= 0) {
          mob.attackCooldown = 1.2;
          onPlayerHit(mob.type === 'zombie' ? 3 : 2);
        }
      } else if (mob.aiTimer <= 0) {
        mob.aiTimer = 2 + Math.random() * 3.5;
        if (Math.random() < 0.65) {
          mob.yaw = Math.random() * Math.PI * 2;
          const sp = 1.3;
          mob.vx = -Math.sin(mob.yaw) * sp;
          mob.vz = -Math.cos(mob.yaw) * sp;
        } else {
          mob.vx = 0;
          mob.vz = 0;
        }
      }

      // Gravity & simple collision
      mob.vy -= 22 * dt;
      const nextX = pos.x + mob.vx * dt;
      const nextZ = pos.z + mob.vz * dt;
      const footY = Math.floor(pos.y);

      if (!this.world.isSolid(nextX, footY, pos.z) && !this.world.isSolid(nextX, footY + 1, pos.z)) {
        pos.x = nextX;
      } else if (this.world.isSolid(nextX, footY, pos.z) && !this.world.isSolid(nextX, footY + 1, pos.z) && !this.world.isSolid(nextX, footY + 2, pos.z)) {
        mob.vy = Math.max(mob.vy, 6.2); // Jump over 1-block obstacle
      } else {
        mob.vx = 0;
      }

      if (!this.world.isSolid(pos.x, footY, nextZ) && !this.world.isSolid(pos.x, footY + 1, nextZ)) {
        pos.z = nextZ;
      } else if (this.world.isSolid(pos.x, footY, nextZ) && !this.world.isSolid(pos.x, footY + 1, nextZ) && !this.world.isSolid(pos.x, footY + 2, nextZ)) {
        mob.vy = Math.max(mob.vy, 6.2);
      } else {
        mob.vz = 0;
      }

      const nextY = pos.y + mob.vy * dt;
      if (mob.vy < 0 && this.world.isSolid(pos.x, Math.floor(nextY), pos.z)) {
        pos.y = Math.floor(nextY) + 1;
        mob.vy = 0;
      } else {
        pos.y = nextY;
      }

      mob.mesh.rotation.y = mob.yaw;
    }
  }

  dispose() {
    for (const m of this.mobs) this.scene.remove(m.mesh);
    this.mobs = [];
  }
}

export class ParticleManager {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  }

  burst(x, y, z, colorHex = 0x866043, count = 10) {
    const mat = new THREE.MeshLambertMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geo, mat);
      m.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4.5,
        vy: 1.5 + Math.random() * 3.5,
        vz: (Math.random() - 0.5) * 4.5,
        life: 0.45 + Math.random() * 0.35,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 4;
      p.mesh.scale.setScalar(Math.max(0.1, p.life * 1.4));
    }
  }

  dispose() {
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
  }
}
