import * as THREE from 'three';
import { BLOCK, BLOCK_DEFS, getTextureAtlas, getFaceUV } from './textures.js';
import { CHUNK_SIZE, CHUNK_HEIGHT, generateChunkData, idx3, getSurfaceHeight } from './noise.js';

const FACES = [
  {
    dir: 'top',
    norm: [0, 1, 0],
    shade: 1.0,
    corners: [
      [0, 1, 1, 0, 0],
      [1, 1, 1, 1, 0],
      [1, 1, 0, 1, 1],
      [0, 1, 0, 0, 1],
    ],
  },
  {
    dir: 'bottom',
    norm: [0, -1, 0],
    shade: 0.58,
    corners: [
      [0, 0, 0, 0, 0],
      [1, 0, 0, 1, 0],
      [1, 0, 1, 1, 1],
      [0, 0, 1, 0, 1],
    ],
  },
  {
    dir: 'side',
    norm: [1, 0, 0],
    shade: 0.78,
    corners: [
      [1, 0, 1, 0, 0],
      [1, 0, 0, 1, 0],
      [1, 1, 0, 1, 1],
      [1, 1, 1, 0, 1],
    ],
  },
  {
    dir: 'side',
    norm: [-1, 0, 0],
    shade: 0.78,
    corners: [
      [0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0],
      [0, 1, 1, 1, 1],
      [0, 1, 0, 0, 1],
    ],
  },
  {
    dir: 'side',
    norm: [0, 0, 1],
    shade: 0.88,
    corners: [
      [0, 0, 1, 0, 0],
      [1, 0, 1, 1, 0],
      [1, 1, 1, 1, 1],
      [0, 1, 1, 0, 1],
    ],
  },
  {
    dir: 'side',
    norm: [0, 0, -1],
    shade: 0.88,
    corners: [
      [1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0],
      [0, 1, 0, 1, 1],
      [1, 1, 0, 0, 1],
    ],
  },
];

export class VoxelWorld {
  constructor(scene, seed = 12345, terrain = 'classic') {
    this.scene = scene;
    this.seed = seed;
    this.terrain = terrain;
    this.chunks = new Map(); // "cx,cz" -> { cx, cz, data, opaqueMesh, transMesh, dirty }
    this.deltas = new Map(); // "x,y,z" -> blockId
    this.pendingDeltas = []; // unsaved deltas queue
    this.renderDistance = 5;
    this.atlas = getTextureAtlas();
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.torchLights = new Map();
  }

  loadDeltas(blocksArray) {
    if (!Array.isArray(blocksArray)) return;
    for (const entry of blocksArray) {
      if (Array.isArray(entry) && entry.length === 4) {
        const [x, y, z, b] = entry;
        this.deltas.set(`${x},${y},${z}`, b);
      }
    }
  }

  chunkKey(cx, cz) {
    return `${cx},${cz}`;
  }

  ensureChunk(cx, cz) {
    const key = this.chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (chunk) return chunk;

    const data = generateChunkData(cx, cz, this.seed, this.terrain);
    // Apply any deltas falling into this chunk
    const x0 = cx * CHUNK_SIZE;
    const z0 = cz * CHUNK_SIZE;
    for (const [k, b] of this.deltas.entries()) {
      const parts = k.split(',');
      const wx = Number(parts[0]);
      const wy = Number(parts[1]);
      const wz = Number(parts[2]);
      if (wx >= x0 && wx < x0 + CHUNK_SIZE && wz >= z0 && wz < z0 + CHUNK_SIZE && wy >= 0 && wy < CHUNK_HEIGHT) {
        data[idx3(wx - x0, wy, wz - z0)] = b;
      }
    }

    chunk = { cx, cz, data, opaqueMesh: null, transMesh: null, dirty: true };
    this.chunks.set(key, chunk);
    return chunk;
  }

  getBlock(wx, wy, wz) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return BLOCK.AIR;
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    const cx = Math.floor(ix / CHUNK_SIZE);
    const cz = Math.floor(iz / CHUNK_SIZE);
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

  isSolid(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    return !!(BLOCK_DEFS[b] && BLOCK_DEFS[b].solid);
  }

  isLiquid(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    return !!(BLOCK_DEFS[b] && BLOCK_DEFS[b].liquid);
  }

  setBlock(wx, wy, wz, blockId, recordDelta = true) {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (iy < 0 || iy >= CHUNK_HEIGHT) return false;

    const dk = `${ix},${iy},${iz}`;
    if (recordDelta) {
      this.deltas.set(dk, blockId);
      this.pendingDeltas.push([ix, iy, iz, blockId]);
    } else {
      this.deltas.set(dk, blockId);
    }

    const cx = Math.floor(ix / CHUNK_SIZE);
    const cz = Math.floor(iz / CHUNK_SIZE);
    const lx = ((ix % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((iz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;

    const chunk = this.chunks.get(this.chunkKey(cx, cz));
    if (chunk) {
      chunk.data[idx3(lx, iy, lz)] = blockId;
      chunk.dirty = true;
      // Mark neighbor chunks dirty if on border
      if (lx === 0) this.markDirty(cx - 1, cz);
      if (lx === CHUNK_SIZE - 1) this.markDirty(cx + 1, cz);
      if (lz === 0) this.markDirty(cx, cz - 1);
      if (lz === CHUNK_SIZE - 1) this.markDirty(cx, cz + 1);
    }

    // Manage torch / glowstone dynamic lights (capped for performance)
    if (blockId === BLOCK.TORCH || blockId === BLOCK.GLOWSTONE) {
      if (!this.torchLights.has(dk) && this.torchLights.size < 16) {
        const light = new THREE.PointLight(0xffb454, 1.8, 12, 1.6);
        light.position.set(ix + 0.5, iy + 0.7, iz + 0.5);
        this.group.add(light);
        this.torchLights.set(dk, light);
      }
    } else if (this.torchLights.has(dk)) {
      this.group.remove(this.torchLights.get(dk));
      this.torchLights.delete(dk);
    }

    return true;
  }

  markDirty(cx, cz) {
    const c = this.chunks.get(this.chunkKey(cx, cz));
    if (c) c.dirty = true;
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

  updateChunksAround(px, pz, maxBuildsPerFrame = 3) {
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    const rd = this.renderDistance;

    // Unload distant chunks
    for (const [key, chunk] of this.chunks.entries()) {
      if (Math.abs(chunk.cx - pcx) > rd + 1 || Math.abs(chunk.cz - pcz) > rd + 1) {
        if (chunk.opaqueMesh) {
          this.group.remove(chunk.opaqueMesh);
          chunk.opaqueMesh.geometry.dispose();
        }
        if (chunk.transMesh) {
          this.group.remove(chunk.transMesh);
          chunk.transMesh.geometry.dispose();
        }
        this.chunks.delete(key);
      }
    }

    // Ensure chunks in spiral order (nearest first)
    const toCheck = [];
    for (let dx = -rd; dx <= rd; dx++) {
      for (let dz = -rd; dz <= rd; dz++) {
        if (dx * dx + dz * dz <= (rd + 0.5) * (rd + 0.5)) {
          toCheck.push([pcx + dx, pcz + dz, dx * dx + dz * dz]);
        }
      }
    }
    toCheck.sort((a, b) => a[2] - b[2]);

    let built = 0;
    for (const [cx, cz] of toCheck) {
      const chunk = this.ensureChunk(cx, cz);
      if (chunk.dirty && built < maxBuildsPerFrame) {
        this.rebuildChunkMesh(chunk);
        built++;
      }
    }
  }

  rebuildChunkMesh(chunk) {
    chunk.dirty = false;
    const { cx, cz, data } = chunk;
    const ox = cx * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;

    const op = { pos: [], norm: [], uv: [], col: [], idx: [] };
    const tr = { pos: [], norm: [], uv: [], col: [], idx: [] };

    const pushFace = (buf, x, y, z, face, uv, shade, scale = 1, offsetX = 0, offsetY = 0, offsetZ = 0) => {
      const baseIndex = buf.pos.length / 3;
      const [nx, ny, nz] = face.norm;
      for (const [cx0, cy0, cz0, uFrac, vFrac] of face.corners) {
        buf.pos.push(x + offsetX + cx0 * scale, y + offsetY + cy0 * scale, z + offsetZ + cz0 * scale);
        buf.norm.push(nx, ny, nz);
        buf.uv.push(uFrac ? uv.u1 : uv.u0, vFrac ? uv.v1 : uv.v0);
        buf.col.push(shade, shade, shade);
      }
      buf.idx.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex, baseIndex + 2, baseIndex + 3);
    };

    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const b = data[idx3(lx, y, lz)];
          if (b === BLOCK.AIR) continue;
          const def = BLOCK_DEFS[b];
          if (!def) continue;

          const wx = ox + lx;
          const wz = oz + lz;

          // Torch: slim glowing stick
          if (b === BLOCK.TORCH) {
            const uv = getFaceUV(b, 'side');
            for (const face of FACES) {
              pushFace(tr, wx, y, wz, face, uv, 1.0, 0.24, 0.38, 0.0, 0.38);
            }
            continue;
          }

          const targetBuf = def.transparent ? tr : op;

          for (const face of FACES) {
            const [nx, ny, nz] = face.norm;
            const nb = this.getBlock(wx + nx, y + ny, wz + nz);
            const nDef = BLOCK_DEFS[nb];

            // Cull face if neighbor is opaque, or same liquid/glass
            if (nb !== BLOCK.AIR) {
              if (!def.transparent && nDef && !nDef.transparent) continue;
              if (def.liquid && nb === b) continue;
              if (def.transparent && !def.liquid && nb === b && b === BLOCK.GLASS) continue;
              if (def.transparent && nDef && !nDef.transparent && !def.liquid) continue;
            }

            const uv = getFaceUV(b, face.dir);
            let shade = face.shade;
            if (def.light) shade = 1.05;
            // Water surface slightly lowered
            if (def.liquid && face.dir === 'top') {
              const baseIndex = targetBuf.pos.length / 3;
              for (const [cx0, cy0, cz0, uFrac, vFrac] of face.corners) {
                targetBuf.pos.push(wx + cx0, y + cy0 * 0.88, wz + cz0);
                targetBuf.norm.push(nx, ny, nz);
                targetBuf.uv.push(uFrac ? uv.u1 : uv.u0, vFrac ? uv.v1 : uv.v0);
                targetBuf.col.push(shade, shade, shade);
              }
              targetBuf.idx.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex, baseIndex + 2, baseIndex + 3);
            } else {
              pushFace(targetBuf, wx, y, wz, face, uv, shade);
            }
          }
        }
      }
    }

    if (chunk.opaqueMesh) {
      this.group.remove(chunk.opaqueMesh);
      chunk.opaqueMesh.geometry.dispose();
      chunk.opaqueMesh = null;
    }
    if (chunk.transMesh) {
      this.group.remove(chunk.transMesh);
      chunk.transMesh.geometry.dispose();
      chunk.transMesh = null;
    }

    if (op.pos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(op.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(op.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(op.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(op.col, 3));
      geo.setIndex(op.idx);
      chunk.opaqueMesh = new THREE.Mesh(geo, this.atlas.opaqueMaterial);
      this.group.add(chunk.opaqueMesh);
    }

    if (tr.pos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(tr.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(tr.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(tr.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(tr.col, 3));
      geo.setIndex(tr.idx);
      chunk.transMesh = new THREE.Mesh(geo, this.atlas.transparentMaterial);
      this.group.add(chunk.transMesh);
    }
  }

  // Fast DDA Voxel Raycast
  raycast(origin, dir, maxDist = 6.2) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;

    const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity;
    const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity;
    const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity;

    let tMaxX = dir.x !== 0 ? ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX) : Infinity;
    let tMaxY = dir.y !== 0 ? ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY) : Infinity;
    let tMaxZ = dir.z !== 0 ? ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ) : Infinity;

    let normal = [0, 0, 0];
    let dist = 0;

    for (let i = 0; i < 64; i++) {
      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          dist = tMaxX;
          x += stepX;
          tMaxX += tDeltaX;
          normal = [-stepX, 0, 0];
        } else {
          dist = tMaxZ;
          z += stepZ;
          tMaxZ += tDeltaZ;
          normal = [0, 0, -stepZ];
        }
      } else {
        if (tMaxY < tMaxZ) {
          dist = tMaxY;
          y += stepY;
          tMaxY += tDeltaY;
          normal = [0, -stepY, 0];
        } else {
          dist = tMaxZ;
          z += stepZ;
          tMaxZ += tDeltaZ;
          normal = [0, 0, -stepZ];
        }
      }

      if (dist > maxDist) return null;
      const b = this.getBlock(x, y, z);
      if (b !== BLOCK.AIR && b !== BLOCK.WATER) {
        return {
          x,
          y,
          z,
          blockId: b,
          normal,
          placePos: [x + normal[0], y + normal[1], z + normal[2]],
          dist,
        };
      }
    }
    return null;
  }

  dispose() {
    for (const chunk of this.chunks.values()) {
      if (chunk.opaqueMesh) {
        this.group.remove(chunk.opaqueMesh);
        chunk.opaqueMesh.geometry.dispose();
      }
      if (chunk.transMesh) {
        this.group.remove(chunk.transMesh);
        chunk.transMesh.geometry.dispose();
      }
    }
    this.chunks.clear();
    for (const light of this.torchLights.values()) {
      this.group.remove(light);
    }
    this.torchLights.clear();
    this.scene.remove(this.group);
  }
}
