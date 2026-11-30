import * as THREE from 'three';
import { BLOCK, ITEM } from './textures.js';

function makeNametagSprite(text, color = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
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

    const legGeo = new THREE.BoxGeometry(0.24, 0.65, 0.24);
    this.leftLeg = new THREE.Mesh(legGeo, pantsMat); this.leftLeg.position.set(-0.14, 0.325, 0);
    this.rightLeg = new THREE.Mesh(legGeo, pantsMat); this.rightLeg.position.set(0.14, 0.325, 0);

    this.body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.28), shirtMat);
    this.body.position.set(0, 0.99, 0);

    const armGeo = new THREE.BoxGeometry(0.2, 0.62, 0.2);
    this.leftArm = new THREE.Mesh(armGeo, shirtMat); this.leftArm.position.set(-0.37, 0.99, 0);
    this.rightArm = new THREE.Mesh(armGeo, shirtMat); this.rightArm.position.set(0.37, 0.99, 0);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.56, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), eyeMat); eyeL.position.set(-0.1, 0.04, -0.23);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), eyeMat); eyeR.position.set(0.1, 0.04, -0.23);
    this.headGroup.add(head, eyeL, eyeR);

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

  dispose() { this.scene.remove(this.group); }
}

export class ProjectileManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.arrows = [];
    this.geo = new THREE.BoxGeometry(0.08, 0.08, 0.65);
    this.mat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
  }

  spawnArrow(origin, dir, fromPlayer = true, speed = 26) {
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.position.copy(origin);
    const vel = dir.clone().normalize().multiplyScalar(speed);
    mesh.lookAt(origin.clone().add(vel));
    this.scene.add(mesh);
    this.arrows.push({ mesh, vel, fromPlayer, life: 4.5, stuck: false });
  }

  update(dt, mobs, playerPos, onHitMob, onHitPlayer) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.scene.remove(a.mesh);
        this.arrows.splice(i, 1);
        continue;
      }
      if (a.stuck) continue;

      a.vel.y -= 15 * dt;
      const next = a.mesh.position.clone().addScaledVector(a.vel, dt);
      if (this.world.isSolid(next.x, next.y, next.z)) {
        a.stuck = true;
        a.life = Math.min(a.life, 2.0);
        continue;
      }
      a.mesh.position.copy(next);
      a.mesh.lookAt(next.clone().add(a.vel));

      if (a.fromPlayer && mobs) {
        for (const mob of mobs.mobs) {
          const center = mob.mesh.position.clone().add(new THREE.Vector3(0, 0.85, 0));
          if (a.mesh.position.distanceTo(center) < 0.85) {
            onHitMob?.(mob, a.vel.clone().normalize());
            this.scene.remove(a.mesh);
            this.arrows.splice(i, 1);
            break;
          }
        }
      } else if (!a.fromPlayer) {
        const pCenter = playerPos.clone().add(new THREE.Vector3(0, 0.9, 0));
        if (a.mesh.position.distanceTo(pCenter) < 0.75) {
          onHitPlayer?.(3);
          this.scene.remove(a.mesh);
          this.arrows.splice(i, 1);
        }
      }
    }
  }

  dispose() {
    for (const a of this.arrows) this.scene.remove(a.mesh);
    this.arrows = [];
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
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.95), mat); body.position.y = 0.55;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.45), mat); head.position.set(0, 0.7, -0.58);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), new THREE.MeshLambertMaterial({ color: 0xd97a92 })); snout.position.set(0, 0.62, -0.82);
      const legGeo = new THREE.BoxGeometry(0.16, 0.35, 0.16);
      for (const [lx, lz] of [[-0.2,-0.32],[0.2,-0.32],[-0.2,0.32],[0.2,0.32]]) { const l = new THREE.Mesh(legGeo, mat); l.position.set(lx, 0.18, lz); group.add(l); }
      group.add(body, head, snout);
    } else if (type === 'chicken') {
      const white = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      const beak = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
      const red = new THREE.MeshLambertMaterial({ color: 0xef4444 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.52), white); body.position.y = 0.46;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), white); head.position.set(0, 0.72, -0.28);
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), beak); bill.position.set(0, 0.7, -0.46);
      const wattle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.08), red); wattle.position.set(0, 0.62, -0.44);
      const legGeo = new THREE.BoxGeometry(0.06, 0.28, 0.06);
      const lL = new THREE.Mesh(legGeo, beak); lL.position.set(-0.1, 0.14, 0);
      const lR = new THREE.Mesh(legGeo, beak); lR.position.set(0.1, 0.14, 0);
      group.add(body, head, bill, wattle, lL, lR);
    } else if (type === 'cow') {
      const brown = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
      const spot = new THREE.MeshLambertMaterial({ color: 0xe5e7eb });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 1.1), brown); body.position.y = 0.72;
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.32, 0.42), spot); patch.position.set(0, 0.78, 0.1);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), brown); head.position.set(0, 0.95, -0.68);
      const legGeo = new THREE.BoxGeometry(0.18, 0.46, 0.18);
      for (const [lx, lz] of [[-0.24,-0.38],[0.24,-0.38],[-0.24,0.38],[0.24,0.38]]) { const l = new THREE.Mesh(legGeo, brown); l.position.set(lx, 0.23, lz); group.add(l); }
      group.add(body, patch, head);
    } else if (type === 'sheep') {
      const wool = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      const skin = new THREE.MeshLambertMaterial({ color: 0xd6b89c });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 1.0), wool); body.position.y = 0.65;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.48), skin); head.position.set(0, 0.85, -0.58);
      const legGeo = new THREE.BoxGeometry(0.16, 0.42, 0.16);
      for (const [lx, lz] of [[-0.22,-0.34],[0.22,-0.34],[-0.22,0.34],[0.22,0.34]]) { const l = new THREE.Mesh(legGeo, skin); l.position.set(lx, 0.21, lz); group.add(l); }
      group.add(body, head);
    } else if (type === 'skeleton') {
      const bone = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
      const dark = new THREE.MeshBasicMaterial({ color: 0x0f172a });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.7, 0.22), bone); body.position.y = 1.0;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), bone); head.position.y = 1.56;
      const eL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.04), dark); eL.position.set(-0.1, 1.58, -0.23);
      const eR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.04), dark); eR.position.set(0.1, 1.58, -0.23);
      const limbGeo = new THREE.BoxGeometry(0.12, 0.65, 0.12);
      const lL = new THREE.Mesh(limbGeo, bone); lL.position.set(-0.12, 0.33, 0);
      const lR = new THREE.Mesh(limbGeo, bone); lR.position.set(0.12, 0.33, 0);
      const aL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.56), bone); aL.position.set(-0.3, 1.2, -0.24);
      const aR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.56), bone); aR.position.set(0.3, 1.2, -0.24);
      group.add(body, head, eL, eR, lL, lR, aL, aR);
    } else if (type === 'creeper') {
      const green = new THREE.MeshLambertMaterial({ color: 0x3ba832 });
      const dark = new THREE.MeshBasicMaterial({ color: 0x111827 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.32), green); body.position.y = 0.85;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), green); head.position.y = 1.5;
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), dark); eyeL.position.set(-0.11, 1.56, -0.24);
      const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), dark); eyeR.position.set(0.11, 1.56, -0.24);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), dark); mouth.position.set(0, 1.4, -0.24);
      const legGeo = new THREE.BoxGeometry(0.22, 0.42, 0.22);
      for (const [lx, lz] of [[-0.14,-0.18],[0.14,-0.18],[-0.14,0.18],[0.14,0.18]]) { const l = new THREE.Mesh(legGeo, green); l.position.set(lx, 0.21, lz); group.add(l); }
      group.add(body, head, eyeL, eyeR, mouth);
    } else if (type === 'zombie') {
      const skin = new THREE.MeshLambertMaterial({ color: 0x4d7c3f });
      const shirt = new THREE.MeshLambertMaterial({ color: 0x2563eb });
      const pants = new THREE.MeshLambertMaterial({ color: 0x312e81 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.28), shirt); body.position.y = 1.0;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skin); head.position.y = 1.56;
      const armGeo = new THREE.BoxGeometry(0.18, 0.18, 0.62);
      const armL = new THREE.Mesh(armGeo, skin); armL.position.set(-0.36, 1.2, -0.32);
      const armR = new THREE.Mesh(armGeo, skin); armR.position.set(0.36, 1.2, -0.32);
      const legGeo = new THREE.BoxGeometry(0.22, 0.66, 0.22);
      const legL = new THREE.Mesh(legGeo, pants); legL.position.set(-0.14, 0.33, 0);
      const legR = new THREE.Mesh(legGeo, pants); legR.position.set(0.14, 0.33, 0);
      group.add(body, head, armL, armR, legL, legR);
    } else {
      const outer = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), new THREE.MeshLambertMaterial({ color: 0x4ade80, transparent: true, opacity: 0.78 }));
      outer.position.y = 0.425;
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: 0x16a34a })); inner.position.y = 0.425;
      group.add(outer, inner);
    }
    return group;
  }

  spawnNear(playerPos, isNight, mode) {
    if (this.mobs.length >= 14) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = 14 + Math.random() * 18;
    const x = Math.floor(playerPos.x + Math.cos(angle) * dist);
    const z = Math.floor(playerPos.z + Math.sin(angle) * dist);

    let groundY = -1;
    for (let y = 58; y > 5; y--) {
      if (this.world.isSolid(x, y, z) && !this.world.isSolid(x, y + 1, z) && !this.world.isLiquid(x, y + 1, z)) {
        groundY = y + 1;
        break;
      }
    }
    if (groundY < 0) return;

    const hostile = isNight && mode === 'survival' && Math.random() < 0.68;
    let type;
    if (hostile) {
      const r = Math.random();
      type = r < 0.34 ? 'zombie' : r < 0.62 ? 'skeleton' : r < 0.85 ? 'creeper' : 'slime';
    } else {
      const r = Math.random();
      type = r < 0.28 ? 'pig' : r < 0.55 ? 'sheep' : r < 0.8 ? 'cow' : 'chicken';
    }

    const mesh = this.createMobMesh(type);
    mesh.position.set(x + 0.5, groundY, z + 0.5);
    this.scene.add(mesh);

    this.mobs.push({
      id: Math.random().toString(36).slice(2),
      type, hostile, mesh,
      hp: hostile ? 18 : 10,
      maxHp: hostile ? 18 : 10,
      vx: 0, vy: 0, vz: 0,
      yaw: Math.random() * Math.PI * 2,
      aiTimer: 1 + Math.random() * 3,
      attackCooldown: 1.5,
      fuseTimer: 0,
      hurtFlash: 0,
    });
  }

  damageMob(mob, dir, damage = 3) {
    mob.hp -= damage;
    mob.hurtFlash = 0.25;
    mob.vy = 4.5;
    mob.vx = dir.x * 5;
    mob.vz = dir.z * 5;

    if (mob.hp <= 0) {
      this.scene.remove(mob.mesh);
      this.mobs = this.mobs.filter((m) => m !== mob);
      const drops = {
        pig: { id: ITEM.PORKCHOP, count: 1, xp: 4 },
        chicken: { id: ITEM.CHICKEN_COOKED, count: 1, xp: 3 },
        cow: { id: ITEM.BEEF, count: 1, xp: 4 },
        sheep: { id: BLOCK.WOOL_WHITE, count: 1, xp: 3 },
        zombie: { id: ITEM.COAL, count: 1, xp: 8 },
        skeleton: { id: ITEM.ARROW, count: 4, xp: 10 },
        creeper: { id: BLOCK.TNT, count: 1, xp: 12 },
        slime: { id: ITEM.APPLE, count: 1, xp: 7 },
      };
      return { killed: true, pos: mob.mesh.position.clone(), drop: drops[mob.type] || null };
    }
    return { killed: false, pos: mob.mesh.position.clone(), drop: null };
  }

  hitMob(origin, dir, damage = 3) {
    let best = null, bestDist = 4.4;
    for (const mob of this.mobs) {
      const center = mob.mesh.position.clone().add(new THREE.Vector3(0, 0.85, 0));
      const toMob = center.clone().sub(origin);
      const proj = toMob.dot(dir);
      if (proj < 0 || proj > bestDist) continue;
      if (origin.clone().addScaledVector(dir, proj).distanceTo(center) < 0.9) {
        bestDist = proj;
        best = mob;
      }
    }
    if (!best) return null;
    return this.damageMob(best, dir, damage);
  }

  update(dt, playerPos, isNight, mode, onPlayerHit, onCreeperExplode, onSkeletonShoot) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 4.2;
      this.spawnNear(playerPos, isNight, mode);
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];
      const pos = mob.mesh.position;
      const dist = pos.distanceTo(playerPos);

      if (dist > 54 || ((mob.type === 'zombie' || mob.type === 'skeleton') && !isNight)) {
        this.scene.remove(mob.mesh);
        this.mobs.splice(i, 1);
        continue;
      }

      if (mob.attackCooldown > 0) mob.attackCooldown -= dt;

      if (mob.type === 'creeper' && mode === 'survival') {
        if (dist < 3.0) {
          mob.fuseTimer += dt;
          mob.mesh.scale.setScalar(1 + Math.sin(mob.fuseTimer * 24) * 0.12 + mob.fuseTimer * 0.14);
          if (mob.fuseTimer >= 1.45) {
            this.scene.remove(mob.mesh);
            this.mobs.splice(i, 1);
            onCreeperExplode?.(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z));
            if (dist < 4.5) onPlayerHit(Math.round(8 * (1 - dist / 5)));
            continue;
          }
        } else {
          mob.fuseTimer = Math.max(0, mob.fuseTimer - dt * 1.5);
          mob.mesh.scale.setScalar(1);
        }
      } else if (mob.hurtFlash > 0) {
        mob.hurtFlash -= dt;
        mob.mesh.scale.setScalar(1 + mob.hurtFlash * 0.25);
      } else {
        mob.mesh.scale.setScalar(1);
      }

      mob.aiTimer -= dt;
      if (mob.hostile && mode === 'survival' && dist < 18) {
        const dx = playerPos.x - pos.x, dz = playerPos.z - pos.z;
        mob.yaw = Math.atan2(-dx, -dz);

        if (mob.type === 'skeleton' && dist < 14) {
          mob.vx *= 0.85; mob.vz *= 0.85;
          if (mob.attackCooldown <= 0) {
            mob.attackCooldown = 2.4;
            const origin = pos.clone().add(new THREE.Vector3(0, 1.35, 0));
            const target = playerPos.clone().add(new THREE.Vector3(0, 1.1, 0));
            const dir = target.sub(origin).normalize();
            dir.y += 0.1;
            onSkeletonShoot?.(origin, dir);
          }
        } else {
          const speed = mob.type === 'slime' ? 2.4 : mob.type === 'creeper' ? 2.6 : 2.9;
          mob.vx = THREE.MathUtils.lerp(mob.vx, (dx / Math.max(dist, 0.1)) * speed, dt * 4);
          mob.vz = THREE.MathUtils.lerp(mob.vz, (dz / Math.max(dist, 0.1)) * speed, dt * 4);
          if (mob.type !== 'creeper' && dist < 1.55 && mob.attackCooldown <= 0) {
            mob.attackCooldown = 1.2;
            onPlayerHit(mob.type === 'zombie' ? 3 : 2);
          }
        }
      } else if (mob.aiTimer <= 0) {
        mob.aiTimer = 2 + Math.random() * 3.5;
        if (Math.random() < 0.65) {
          mob.yaw = Math.random() * Math.PI * 2;
          const sp = mob.type === 'chicken' ? 1.6 : 1.3;
          mob.vx = -Math.sin(mob.yaw) * sp;
          mob.vz = -Math.cos(mob.yaw) * sp;
        } else {
          mob.vx = 0; mob.vz = 0;
        }
      }

      const grav = mob.type === 'chicken' ? 7 : 22;
      mob.vy -= grav * dt;
      const nextX = pos.x + mob.vx * dt, nextZ = pos.z + mob.vz * dt;
      const footY = Math.floor(pos.y);

      if (!this.world.isSolid(nextX, footY, pos.z) && !this.world.isSolid(nextX, footY + 1, pos.z)) pos.x = nextX;
      else if (this.world.isSolid(nextX, footY, pos.z) && !this.world.isSolid(nextX, footY + 1, pos.z) && !this.world.isSolid(nextX, footY + 2, pos.z)) mob.vy = Math.max(mob.vy, 6.2);
      else mob.vx = 0;

      if (!this.world.isSolid(pos.x, footY, nextZ) && !this.world.isSolid(pos.x, footY + 1, nextZ)) pos.z = nextZ;
      else if (this.world.isSolid(pos.x, footY, nextZ) && !this.world.isSolid(pos.x, footY + 1, nextZ) && !this.world.isSolid(pos.x, footY + 2, nextZ)) mob.vy = Math.max(mob.vy, 6.2);
      else mob.vz = 0;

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
    this.matCache = new Map();
  }

  getMat(colorHex) {
    let mat = this.matCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color: colorHex });
      this.matCache.set(colorHex, mat);
    }
    return mat;
  }

  burst(x, y, z, colorHex = 0x866043, count = 10) {
    const mat = this.getMat(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 140) break;
      const m = new THREE.Mesh(this.geo, mat);
      m.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4.5,
        vy: 1.5 + Math.random() * 3.5,
        vz: (Math.random() - 0.5) * 4.5,
        grav: 14,
        life: 0.45 + Math.random() * 0.35,
      });
    }
  }

  emitEmber(x, y, z, isCampfire = false) {
    if (this.particles.length > 140) return;
    const col = Math.random() < 0.55 ? (isCampfire ? 0x64748b : 0xf97316) : 0xfacc15;
    const m = new THREE.Mesh(this.geo, this.getMat(col));
    m.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.9 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 0.35,
      grav: -0.4,
      life: isCampfire ? 1.1 : 0.65,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.mesh); this.particles.splice(i, 1); continue; }
      p.vy -= (p.grav ?? 14) * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.y += dt * 3;
      p.mesh.scale.setScalar(Math.max(0.12, Math.min(1.1, p.life * 1.2)));
    }
  }

  dispose() {
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
  }
}

export class AtmosphereSystem {
  constructor(scene) {
    this.scene = scene;
    this.weather = 'clear';
    this.elapsed = 0;

    // Custom GLSL Atmospheric Gradient Sky Dome with Sun Halo
    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color(0x2b7de9) },
      uHorizonColor: { value: new THREE.Color(0xa6dcf8) },
      uGroundColor: { value: new THREE.Color(0x6ba7cf) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4c2) },
      uSunIntensity: { value: 1.0 },
    };
    const skyGeo = new THREE.SphereGeometry(185, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunIntensity;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizonColor, uZenithColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(uHorizonColor, uGroundColor, pow(clamp(-h, 0.0, 1.0), 0.6));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 12.0) * 0.35 + pow(sunDot, 120.0) * 0.85;
          col += uSunColor * halo * uSunIntensity;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Multi-layered soft volumetric voxel clouds
    this.cloudGroup = new THREE.Group();
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, fog: true });
    for (let i = 0; i < 28; i++) {
      const w = 7 + Math.floor(Math.random() * 14);
      const d = 6 + Math.floor(Math.random() * 11);
      const h = 1.6 + (Math.random() > 0.6 ? 1.2 : 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.cloudMat);
      m.position.set((Math.random() - 0.5) * 200, 62 + Math.random() * 8, (Math.random() - 0.5) * 200);
      this.cloudGroup.add(m);
    }
    this.scene.add(this.cloudGroup);

    // Night starfield
    const starPositions = [];
    for (let i = 0; i < 380; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 155;
      starPositions.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 1.5, transparent: true, opacity: 0, fog: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);

    // Ambient floating fireflies (night) / sunlit pollen motes (day)
    const moteCount = 90;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 28;
      motePos[i * 3 + 1] = (Math.random() - 0.3) * 14;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.moteMat = new THREE.PointsMaterial({ color: 0xfef08a, size: 0.2, transparent: true, opacity: 0.55 });
    this.motes = new THREE.Points(moteGeo, this.moteMat);
    this.scene.add(this.motes);

    // Weather rain/snow particles
    const rainCount = 460;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 32;
      rainPos[i * 3 + 1] = Math.random() * 26;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.24, transparent: true, opacity: 0.72 });
    this.rainPoints = new THREE.Points(rainGeo, this.rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  setWeather(w) {
    this.weather = w === 'rain' ? 'rain' : 'clear';
    this.rainPoints.visible = this.weather === 'rain';
  }

  setMotesEnabled(enabled) {
    this.motes.visible = !!enabled;
  }

  updateSkyColors(zenith, horizon, ground, sunDir, sunColor, sunIntensity, underwater) {
    this.skyDome.visible = !underwater;
    this.skyUniforms.uZenithColor.value.copy(zenith);
    this.skyUniforms.uHorizonColor.value.copy(horizon);
    this.skyUniforms.uGroundColor.value.copy(ground);
    this.skyUniforms.uSunDir.value.copy(sunDir).normalize();
    this.skyUniforms.uSunColor.value.copy(sunColor);
    this.skyUniforms.uSunIntensity.value = sunIntensity;
  }

  update(dt, camPos, daylight, isSnowBiome) {
    this.elapsed += dt;
    this.skyDome.position.copy(camPos);

    this.cloudGroup.position.set(camPos.x, 0, camPos.z);
    for (const c of this.cloudGroup.children) {
      c.position.x += dt * 1.45;
      if (c.position.x > 105) c.position.x = -105;
    }
    const cloudLum = this.weather === 'rain' ? 0.45 + daylight * 0.28 : 0.28 + daylight * 0.72;
    this.cloudMat.color.setRGB(cloudLum, cloudLum, cloudLum + 0.04);

    this.stars.position.copy(camPos);
    const starTwinkle = 0.85 + Math.sin(this.elapsed * 2.5) * 0.15;
    this.starMat.opacity = Math.max(0, (0.45 - daylight) * 2.1) * starTwinkle;

    // Ambient fireflies / pollen motes
    if (this.motes.visible) {
      this.motes.position.set(camPos.x, camPos.y, camPos.z);
      const isNight = daylight < 0.35;
      this.moteMat.color.setHex(isNight ? 0xa3e635 : 0xfffbeb);
      this.moteMat.opacity = isNight ? 0.72 : 0.28;
      this.moteMat.size = isNight ? 0.24 : 0.14;
      const arr = this.motes.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(this.elapsed * 0.8 + i) * dt * 0.35;
        arr[i + 1] += Math.cos(this.elapsed * 1.1 + i * 0.5) * dt * 0.25;
      }
      this.motes.geometry.attributes.position.needsUpdate = true;
    }

    if (this.weather === 'rain') {
      this.rainPoints.position.set(camPos.x, camPos.y - 6, camPos.z);
      this.rainMat.color.setHex(isSnowBiome ? 0xf8fafc : 0x93c5fd);
      this.rainMat.size = isSnowBiome ? 0.32 : 0.22;
      const arr = this.rainPoints.geometry.attributes.position.array;
      const fallSpeed = isSnowBiome ? 4.5 : 17.5;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= fallSpeed * dt;
        if (arr[i + 1] < -4) arr[i + 1] = 22;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }
  }
}
