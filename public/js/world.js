import * as THREE from 'three';
import { BLOCK, BLOCK_DEFS, getTextureAtlas, getFaceUV } from './textures.js';
import { CHUNK_SIZE, CHUNK_HEIGHT, generateChunkData, idx3, getSurfaceHeight } from './noise.js';

const FACES = [
  { dir: 'top', norm: [0, 1, 0], shade: 1.0, corners: [[0,1,1,0,0],[1,1,1,1,0],[1,1,0,1,1],[0,1,0,0,1]] },
  { dir: 'bottom', norm: [0, -1, 0], shade: 0.56, corners: [[0,0,0,0,0],[1,0,0,1,0],[1,0,1,1,1],[0,0,1,0,1]] },
  { dir: 'side', norm: [1, 0, 0], shade: 0.78, corners: [[1,0,1,0,0],[1,0,0,1,0],[1,1,0,1,1],[1,1,1,0,1]] },
  { dir: 'side', norm: [-1, 0, 0], shade: 0.78, corners: [[0,0,0,0,0],[0,0,1,1,0],[0,1,1,1,1],[0,1,0,0,1]] },
  { dir: 'side', norm: [0, 0, 1], shade: 0.88, corners: [[0,0,1,0,0],[1,0,1,1,0],[1,1,1,1,1],[0,1,1,0,1]] },
  { dir: 'side', norm: [0, 0, -1], shade: 0.88, corners: [[1,0,0,0,0],[0,0,0,1,0],[0,1,0,1,1],[1,1,0,0,1]] },
];

export class VoxelWorld {
  constructor(scene, seed = 12345, terrain = 'classic') {
    this.scene = scene;
    this.seed = seed;
    this.terrain = terrain;
    this.chunks = new Map();
    this.deltas = new Map();
    this.pendingDeltas = [];
    this.renderDistance = 5;
    this.shadowsEnabled = true;
    this.atlas = getTextureAtlas();
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.torchLights = new Map();
    this.fireSources = new Map(); // "x,y,z" -> { x, y, z, isCampfire }
  }

  setShadowsEnabled(enabled) {
    this.shadowsEnabled = !!enabled;
    for (const chunk of this.chunks.values()) {
      if (chunk.opaqueMesh) {
        chunk.opaqueMesh.castShadow = this.shadowsEnabled;
        chunk.opaqueMesh.receiveShadow = this.shadowsEnabled;
      }
      if (chunk.foliageMesh) {
        chunk.foliageMesh.castShadow = this.shadowsEnabled;
        chunk.foliageMesh.receiveShadow = this.shadowsEnabled;
      }
      if (chunk.waterMesh) {
        chunk.waterMesh.receiveShadow = this.shadowsEnabled;
      }
    }
  }

  loadDeltas(blocksArray) {
    if (!Array.isArray(blocksArray)) return;
    for (const entry of blocksArray) {
      if (Array.isArray(entry) && entry.length === 4) {
        this.deltas.set(`${entry[0]},${entry[1]},${entry[2]}`, entry[3]);
      }
    }
  }

  chunkKey(cx, cz) { return `${cx},${cz}`; }

  ensureChunk(cx, cz) {
    const key = this.chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (chunk) return chunk;

    const data = generateChunkData(cx, cz, this.seed, this.terrain);
    const x0 = cx * CHUNK_SIZE;
    const z0 = cz * CHUNK_SIZE;
    for (const [k, b] of this.deltas.entries()) {
      const parts = k.split(',');
      const wx = Number(parts[0]), wy = Number(parts[1]), wz = Number(parts[2]);
      if (wx >= x0 && wx < x0 + CHUNK_SIZE && wz >= z0 && wz < z0 + CHUNK_SIZE && wy >= 0 && wy < CHUNK_HEIGHT) {
        data[idx3(wx - x0, wy, wz - z0)] = b;
      }
    }

    chunk = { cx, cz, data, opaqueMesh: null, transMesh: null, foliageMesh: null, waterMesh: null, dirty: true };
    this.chunks.set(key, chunk);
    return chunk;
  }

  getBlock(wx, wy, wz) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return BLOCK.AIR;
    const ix = Math.floor(wx), iy = Math.floor(wy), iz = Math.floor(wz);
    const cx = Math.floor(ix / CHUNK_SIZE), cz = Math.floor(iz / CHUNK_SIZE);
    const chunk = this.chunks.get(this.chunkKey(cx, cz));
    if (!chunk) {
      const dk = `${ix},${iy},${iz}`;
      if (this.deltas.has(dk)) return this.deltas.get(dk);
      return BLOCK.AIR;
    }
    const lx = ((ix % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((iz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.data[idx3(lx, iy, lz)];
  }

  isOpaqueOccluder(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    const def = BLOCK_DEFS[b];
    return !!(def && def.solid && !def.transparent);
  }

  isSolid(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    return !!(BLOCK_DEFS[b] && BLOCK_DEFS[b].solid);
  }

  isLiquid(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    return !!(BLOCK_DEFS[b] && BLOCK_DEFS[b].liquid);
  }

  isClimbable(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    return !!(BLOCK_DEFS[b] && BLOCK_DEFS[b].climbable);
  }

  setBlock(wx, wy, wz, blockId, recordDelta = true) {
    const ix = Math.floor(wx), iy = Math.floor(wy), iz = Math.floor(wz);
    if (iy < 0 || iy >= CHUNK_HEIGHT) return false;

    const dk = `${ix},${iy},${iz}`;
    this.deltas.set(dk, blockId);
    if (recordDelta) this.pendingDeltas.push([ix, iy, iz, blockId]);

    const cx = Math.floor(ix / CHUNK_SIZE), cz = Math.floor(iz / CHUNK_SIZE);
    const lx = ((ix % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((iz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;

    const chunk = this.chunks.get(this.chunkKey(cx, cz));
    if (chunk) {
      chunk.data[idx3(lx, iy, lz)] = blockId;
      chunk.dirty = true;
      if (lx === 0) this.markDirty(cx - 1, cz);
      if (lx === CHUNK_SIZE - 1) this.markDirty(cx + 1, cz);
      if (lz === 0) this.markDirty(cx, cz - 1);
      if (lz === CHUNK_SIZE - 1) this.markDirty(cx, cz + 1);
    }

    const def = BLOCK_DEFS[blockId];
    if (def?.light) {
      if (!this.torchLights.has(dk) && this.torchLights.size < 18) {
        const col = blockId === BLOCK.CAMPFIRE ? 0xff7b29 : 0xffb85c;
        const light = new THREE.PointLight(col, 2.0, 14, 1.5);
        light.position.set(ix + 0.5, iy + 0.7, iz + 0.5);
        this.group.add(light);
        this.torchLights.set(dk, light);
      }
      if (blockId === BLOCK.CAMPFIRE || blockId === BLOCK.TORCH) {
        this.fireSources.set(dk, { x: ix + 0.5, y: iy + (blockId === BLOCK.CAMPFIRE ? 0.55 : 0.78), z: iz + 0.5, isCampfire: blockId === BLOCK.CAMPFIRE });
      }
    } else {
      if (this.torchLights.has(dk)) {
        this.group.remove(this.torchLights.get(dk));
        this.torchLights.delete(dk);
      }
      this.fireSources.delete(dk);
    }
    return true;
  }

  markDirty(cx, cz) {
    const c = this.chunks.get(this.chunkKey(cx, cz));
    if (c) c.dirty = true;
  }

  flickerLights(timeSec) {
    let i = 0;
    for (const light of this.torchLights.values()) {
      light.intensity = 1.85 + Math.sin(timeSec * 8 + i * 1.7) * 0.18;
      i++;
    }
  }

  getSpawnPoint() {
    for (let r = 0; r < 24; r += 2) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const x = Math.round(Math.cos(ang) * r);
        const z = Math.round(Math.sin(ang) * r);
        const h = getSurfaceHeight(x, z, this.seed, this.terrain);
        if (h > 20) return { x: x + 0.5, y: h + 2.2, z: z + 0.5 };
      }
    }
    return { x: 0.5, y: 36, z: 0.5 };
  }

  // Time-budgeted chunk loading & meshing for silky-smooth frame pacing
  updateChunksAround(px, pz, maxBuilds = 3, budgetMs = 6.5) {
    const start = performance.now();
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    const rd = this.renderDistance;

    for (const [key, chunk] of this.chunks.entries()) {
      if (Math.abs(chunk.cx - pcx) > rd + 1 || Math.abs(chunk.cz - pcz) > rd + 1) {
        this.disposeChunkMeshes(chunk);
        this.chunks.delete(key);
      }
    }

    const toCheck = [];
    for (let dx = -rd; dx <= rd; dx++) {
      for (let dz = -rd; dz <= rd; dz++) {
        if (dx * dx + dz * dz <= (rd + 0.5) * (rd + 0.5)) {
          toCheck.push([pcx + dx, pcz + dz, dx * dx + dz * dz]);
        }
      }
    }
    toCheck.sort((a, b) => a[2] - b[2]);

    for (const [cx, cz] of toCheck) this.ensureChunk(cx, cz);

    let built = 0;
    for (const [cx, cz] of toCheck) {
      const chunk = this.chunks.get(this.chunkKey(cx, cz));
      if (chunk && chunk.dirty) {
        this.rebuildChunkMesh(chunk);
        built++;
        if (built >= maxBuilds || (maxBuilds < 10 && performance.now() - start > budgetMs)) break;
      }
    }
  }

  disposeChunkMeshes(chunk) {
    for (const key of ['opaqueMesh', 'transMesh', 'foliageMesh', 'waterMesh']) {
      if (chunk[key]) {
        this.group.remove(chunk[key]);
        chunk[key].geometry.dispose();
        chunk[key] = null;
      }
    }
  }

  computeVertexAO(wx, wy, wz, norm, cx0, cy0, cz0) {
    const [nx, ny, nz] = norm;
    const ax = wx + nx, ay = wy + ny, az = wz + nz;
    const sx = cx0 === 0 ? -1 : 1, sy = cy0 === 0 ? -1 : 1, sz = cz0 === 0 ? -1 : 1;

    let s1 = 0, s2 = 0, c = 0;
    if (ny !== 0) {
      s1 = this.isOpaqueOccluder(ax + sx, ay, az) ? 1 : 0;
      s2 = this.isOpaqueOccluder(ax, ay, az + sz) ? 1 : 0;
      c = this.isOpaqueOccluder(ax + sx, ay, az + sz) ? 1 : 0;
    } else if (nx !== 0) {
      s1 = this.isOpaqueOccluder(ax, ay + sy, az) ? 1 : 0;
      s2 = this.isOpaqueOccluder(ax, ay, az + sz) ? 1 : 0;
      c = this.isOpaqueOccluder(ax, ay + sy, az + sz) ? 1 : 0;
    } else {
      s1 = this.isOpaqueOccluder(ax + sx, ay, az) ? 1 : 0;
      s2 = this.isOpaqueOccluder(ax, ay + sy, az) ? 1 : 0;
      c = this.isOpaqueOccluder(ax + sx, ay + sy, az) ? 1 : 0;
    }
    const occ = s1 && s2 ? 3 : s1 + s2 + c;
    return [1.0, 0.85, 0.71, 0.56][occ];
  }

  rebuildChunkMesh(chunk) {
    chunk.dirty = false;
    const { cx, cz, data } = chunk;
    const ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE;
    const op = { pos: [], norm: [], uv: [], col: [], idx: [] };
    const tr = { pos: [], norm: [], uv: [], col: [], idx: [] };
    const fl = { pos: [], norm: [], uv: [], col: [], idx: [] };
    const wt = { pos: [], norm: [], uv: [], col: [], idx: [] };

    const pushCross = (buf, wx, y, wz, uv) => {
      const quads = [
        [[0.15,0,0.15,0,0],[0.85,0,0.85,1,0],[0.85,0.9,0.85,1,1],[0.15,0.9,0.15,0,1]],
        [[0.15,0,0.85,0,0],[0.85,0,0.15,1,0],[0.85,0.9,0.15,1,1],[0.15,0.9,0.85,0,1]],
      ];
      for (const q of quads) {
        const base = buf.pos.length / 3;
        for (const [qx, qy, qz, uF, vF] of q) {
          buf.pos.push(wx + qx, y + qy, wz + qz);
          buf.norm.push(0, 1, 0);
          buf.uv.push(uF ? uv.u1 : uv.u0, vF ? uv.v1 : uv.v0);
          buf.col.push(0.94, 0.98, 0.92);
        }
        buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };

    const pushScaledBox = (buf, wx, y, wz, b, sx, sy, sz, ox0, oy0, oz0, shadeBoost = 1.0) => {
      for (const face of FACES) {
        const uv = getFaceUV(b, face.dir);
        const base = buf.pos.length / 3;
        const [nx, ny, nz] = face.norm;
        const s = face.shade * shadeBoost;
        for (const [cx0, cy0, cz0, uF, vF] of face.corners) {
          buf.pos.push(wx + ox0 + cx0 * sx, y + oy0 + cy0 * sy, wz + oz0 + cz0 * sz);
          buf.norm.push(nx, ny, nz);
          buf.uv.push(uF ? uv.u1 : uv.u0, vF ? uv.v1 : uv.v0);
          buf.col.push(s, s, s);
        }
        buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };

    const pushFace = (buf, x, y, z, face, uv, shade, useAO) => {
      const baseIndex = buf.pos.length / 3;
      const [nx, ny, nz] = face.norm;
      const aos = [];
      for (const [cx0, cy0, cz0, uF, vF] of face.corners) {
        buf.pos.push(x + cx0, y + cy0, z + cz0);
        buf.norm.push(nx, ny, nz);
        buf.uv.push(uF ? uv.u1 : uv.u0, vF ? uv.v1 : uv.v0);
        const ao = useAO ? this.computeVertexAO(x, y, z, face.norm, cx0, cy0, cz0) : 1.0;
        aos.push(ao);
        const s = shade * ao;
        buf.col.push(s, s, s);
      }
      if (aos[0] + aos[2] < aos[1] + aos[3]) {
        buf.idx.push(baseIndex + 1, baseIndex + 2, baseIndex + 3, baseIndex + 1, baseIndex + 3, baseIndex);
      } else {
        buf.idx.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex, baseIndex + 2, baseIndex + 3);
      }
    };

    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const b = data[idx3(lx, y, lz)];
          if (b === BLOCK.AIR) continue;
          const def = BLOCK_DEFS[b];
          if (!def) continue;

          const wx = ox + lx, wz = oz + lz;

          if (def.cross) { pushCross(fl, wx, y, wz, getFaceUV(b, 'side')); continue; }
          if (b === BLOCK.TORCH) { pushScaledBox(tr, wx, y, wz, b, 0.24, 0.72, 0.24, 0.38, 0, 0.38, 1.12); continue; }
          if (def.halfHeight) { pushScaledBox(tr, wx, y, wz, b, 1.0, 0.52, 1.0, 0, 0, 0, def.light ? 1.15 : 1.0); continue; }
          if (def.post) { pushScaledBox(tr, wx, y, wz, b, 0.36, 1.0, 0.36, 0.32, 0, 0.32, 1.0); continue; }
          if (def.slim) { pushScaledBox(tr, wx, y, wz, b, 0.16, 1.0, 1.0, 0.0, 0, 0, 1.0); continue; }
          if (def.climbable) { pushScaledBox(tr, wx, y, wz, b, 0.9, 1.0, 0.14, 0.05, 0, 0.43, 1.0); continue; }

          const targetBuf = def.liquid ? wt : b === BLOCK.LEAVES ? fl : def.transparent ? tr : op;
          for (const face of FACES) {
            const [nx, ny, nz] = face.norm;
            const nb = this.getBlock(wx + nx, y + ny, wz + nz);
            const nDef = BLOCK_DEFS[nb];

            if (nb !== BLOCK.AIR) {
              if (!def.transparent && nDef && !nDef.transparent) continue;
              if (def.liquid && nb === b) continue;
              if (def.transparent && !def.liquid && nb === b && b === BLOCK.GLASS) continue;
              if (def.transparent && nDef && !nDef.transparent && !def.liquid) continue;
            }

            const uv = getFaceUV(b, face.dir);
            const shade = def.light ? 1.14 : face.shade;

            if (def.liquid && face.dir === 'top') {
              const baseIndex = targetBuf.pos.length / 3;
              for (const [cx0, cy0, cz0, uF, vF] of face.corners) {
                targetBuf.pos.push(wx + cx0, y + cy0 * 0.86, wz + cz0);
                targetBuf.norm.push(nx, ny, nz);
                targetBuf.uv.push(uF ? uv.u1 : uv.u0, vF ? uv.v1 : uv.v0);
                targetBuf.col.push(shade, shade, shade);
              }
              targetBuf.idx.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex, baseIndex + 2, baseIndex + 3);
            } else {
              pushFace(targetBuf, wx, y, wz, face, uv, shade, !def.transparent && !def.light);
            }
          }
        }
      }
    }

    this.disposeChunkMeshes(chunk);

    const buildMesh = (buf, mat, castShadow, receiveShadow) => {
      if (buf.pos.length === 0) return null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
      geo.setIndex(buf.idx);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow && this.shadowsEnabled;
      mesh.receiveShadow = receiveShadow && this.shadowsEnabled;
      this.group.add(mesh);
      return mesh;
    };

    chunk.opaqueMesh = buildMesh(op, this.atlas.opaqueMaterial, true, true);
    chunk.foliageMesh = buildMesh(fl, this.atlas.foliageMaterial, true, true);
    chunk.transMesh = buildMesh(tr, this.atlas.transparentMaterial, false, true);
    chunk.waterMesh = buildMesh(wt, this.atlas.waterMaterial, false, true);
  }

  raycast(origin, dir, maxDist = 6.2) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1, stepY = dir.y > 0 ? 1 : -1, stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity;
    const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity;
    const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity;

    let tMaxX = dir.x !== 0 ? ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX) : Infinity;
    let tMaxY = dir.y !== 0 ? ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY) : Infinity;
    let tMaxZ = dir.z !== 0 ? ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ) : Infinity;

    let normal = [0, 0, 0], dist = 0;
    for (let i = 0; i < 64; i++) {
      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) { dist = tMaxX; x += stepX; tMaxX += tDeltaX; normal = [-stepX, 0, 0]; }
        else { dist = tMaxZ; z += stepZ; tMaxZ += tDeltaZ; normal = [0, 0, -stepZ]; }
      } else {
        if (tMaxY < tMaxZ) { dist = tMaxY; y += stepY; tMaxY += tDeltaY; normal = [0, -stepY, 0]; }
        else { dist = tMaxZ; z += stepZ; tMaxZ += tDeltaZ; normal = [0, 0, -stepZ]; }
      }
      if (dist > maxDist) return null;
      const b = this.getBlock(x, y, z);
      if (b !== BLOCK.AIR && b !== BLOCK.WATER) {
        return { x, y, z, blockId: b, normal, placePos: [x + normal[0], y + normal[1], z + normal[2]], dist };
      }
    }
    return null;
  }

  dispose() {
    for (const chunk of this.chunks.values()) this.disposeChunkMeshes(chunk);
    this.chunks.clear();
    for (const light of this.torchLights.values()) this.group.remove(light);
    this.torchLights.clear();
    this.fireSources.clear();
    this.scene.remove(this.group);
  }
}
