import { BLOCK } from './textures.js';

export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 64;
export const WATER_LEVEL = 20;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash3D(ix, iy, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(a, b, t) { return a + (b - a) * t; }

export function valueNoise2D(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = fade(x - ix), fz = fade(z - iz);
  return lerp(
    lerp(hash2D(ix, iz, seed), hash2D(ix + 1, iz, seed), fx),
    lerp(hash2D(ix, iz + 1, seed), hash2D(ix + 1, iz + 1, seed), fx),
    fz
  );
}

export function fbm2D(x, z, seed, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

export function valueNoise3D(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const x00 = lerp(hash3D(ix, iy, iz, seed), hash3D(ix + 1, iy, iz, seed), fx);
  const x10 = lerp(hash3D(ix, iy + 1, iz, seed), hash3D(ix + 1, iy + 1, iz, seed), fx);
  const x01 = lerp(hash3D(ix, iy, iz + 1, seed), hash3D(ix + 1, iy, iz + 1, seed), fx);
  const x11 = lerp(hash3D(ix, iy + 1, iz + 1, seed), hash3D(ix + 1, iy + 1, iz + 1, seed), fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

export function getBiome(wx, wz, seed) {
  const temp = fbm2D(wx * 0.006, wz * 0.006, seed + 500, 3);
  const humid = fbm2D(wx * 0.006, wz * 0.006, seed + 900, 3);
  if (temp > 0.63 && humid < 0.48) return 'desert';
  if (temp < 0.36) return 'snow';
  if (humid > 0.54) return 'forest';
  return 'plains';
}

export function getSurfaceHeight(wx, wz, seed, terrain = 'classic') {
  if (terrain === 'flat') return 22;
  if (terrain === 'islands') {
    const island = fbm2D(wx * 0.025, wz * 0.025, seed + 77, 3);
    if (island < 0.48) return 0;
    return Math.min(52, Math.floor(24 + (island - 0.48) * 32));
  }
  const base = fbm2D(wx * 0.015, wz * 0.015, seed, 4);
  const ridge = fbm2D(wx * 0.008, wz * 0.008, seed + 313, 3);
  const mountainFactor = Math.max(0, ridge - 0.55) * 38;
  return Math.max(6, Math.min(54, Math.floor(14 + base * 20 + mountainFactor)));
}

export function idx3(lx, y, lz) {
  return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
}

export function generateChunkData(cx, cz, seed, terrain = 'classic') {
  const data = new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
  const set = (lx, y, lz, b) => {
    if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE && y >= 0 && y < CHUNK_HEIGHT) {
      data[idx3(lx, y, lz)] = b;
    }
  };

  for (let lz = 0; lz < CHUNK_SIZE; lz++) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = cx * CHUNK_SIZE + lx;
      const wz = cz * CHUNK_SIZE + lz;
      const biome = getBiome(wx, wz, seed);
      const h = getSurfaceHeight(wx, wz, seed, terrain);

      if (terrain === 'flat') {
        set(lx, 0, lz, BLOCK.BEDROCK);
        for (let y = 1; y < h - 3; y++) set(lx, y, lz, BLOCK.STONE);
        for (let y = h - 3; y < h; y++) set(lx, y, lz, BLOCK.DIRT);
        set(lx, h, lz, BLOCK.GRASS);
        continue;
      }

      if (terrain === 'islands') {
        if (h === 0) continue;
        const bottom = Math.max(10, h - Math.floor(4 + hash2D(wx, wz, seed + 19) * 6));
        for (let y = bottom; y <= h; y++) {
          if (y === h) set(lx, y, lz, biome === 'desert' ? BLOCK.SAND : biome === 'snow' ? BLOCK.SNOW : BLOCK.GRASS);
          else if (y > h - 3) set(lx, y, lz, biome === 'desert' ? BLOCK.SAND : BLOCK.DIRT);
          else set(lx, y, lz, BLOCK.STONE);
        }
        if (biome !== 'desert' && h > 25 && lx >= 2 && lx <= 13 && lz >= 2 && lz <= 13 && hash2D(wx, wz, seed + 777) > 0.975) {
          placeTree(data, lx, h + 1, lz, hash2D(wx, wz, seed + 779) > 0.65 ? BLOCK.BIRCH_WOOD : BLOCK.WOOD);
        }
        continue;
      }

      set(lx, 0, lz, BLOCK.BEDROCK);
      for (let y = 1; y <= h; y++) {
        if (y > 3 && y < h - 3) {
          if (valueNoise3D(wx * 0.08, y * 0.1, wz * 0.08, seed + 404) > 0.74) continue;
        }
        if (y === h) {
          if (h <= WATER_LEVEL + 1 || biome === 'desert') set(lx, y, lz, BLOCK.SAND);
          else if (biome === 'snow' || h > 39) set(lx, y, lz, BLOCK.SNOW);
          else set(lx, y, lz, BLOCK.GRASS);
        } else if (y > h - 4) {
          set(lx, y, lz, biome === 'desert' || h <= WATER_LEVEL + 1 ? BLOCK.SAND : BLOCK.DIRT);
        } else {
          let b = BLOCK.STONE;
          const r = hash3D(wx, y, wz, seed + 888);
          if (y < 14 && r > 0.992) b = BLOCK.DIAMOND_ORE;
          else if (y < 20 && r > 0.989 && h > 34) b = BLOCK.EMERALD_ORE;
          else if (y < 22 && r > 0.985) b = BLOCK.GOLD_ORE;
          else if (y < 32 && r > 0.968) b = BLOCK.IRON_ORE;
          else if (r > 0.955) b = BLOCK.COAL_ORE;
          set(lx, y, lz, b);
        }
      }

      if (h < WATER_LEVEL) {
        for (let y = h + 1; y <= WATER_LEVEL; y++) {
          set(lx, y, lz, biome === 'snow' && y === WATER_LEVEL ? BLOCK.ICE : BLOCK.WATER);
        }
      }

      if (h > WATER_LEVEL + 1 && h < 48) {
        const treeRoll = hash2D(wx, wz, seed + 777);
        const floraRoll = hash2D(wx, wz, seed + 912);
        if (biome === 'desert') {
          if (lx >= 2 && lx <= 13 && lz >= 2 && lz <= 13 && treeRoll > 0.99) {
            const ch = 2 + Math.floor(hash2D(wx, wz, seed + 778) * 3);
            for (let dy = 1; dy <= ch; dy++) set(lx, h + dy, lz, BLOCK.CACTUS);
          }
        } else {
          const threshold = biome === 'forest' ? 0.964 : biome === 'snow' ? 0.988 : 0.986;
          if (lx >= 2 && lx <= 13 && lz >= 2 && lz <= 13 && treeRoll > threshold) {
            const trunk = biome === 'forest' && hash2D(wx, wz, seed + 779) > 0.65 ? BLOCK.BIRCH_WOOD : BLOCK.WOOD;
            placeTree(data, lx, h + 1, lz, trunk);
          } else if (biome !== 'snow' && h <= 39 && data[idx3(lx, h + 1, lz)] === BLOCK.AIR) {
            if (floraRoll > 0.978) set(lx, h + 1, lz, BLOCK.FLOWER_RED);
            else if (floraRoll > 0.956) set(lx, h + 1, lz, BLOCK.FLOWER_YELLOW);
            else if (floraRoll > 0.87) set(lx, h + 1, lz, BLOCK.TALL_GRASS);
          }
        }
      }
    }
  }

  // Procedural Ancient Ruins / Camp Site (~4% of non-flat chunks)
  if (terrain === 'classic' && (cx !== 0 || cz !== 0)) {
    const structRoll = hash2D(cx, cz, seed + 1337);
    if (structRoll > 0.94) {
      const lx = 7, lz = 7;
      const wx = cx * CHUNK_SIZE + lx, wz = cz * CHUNK_SIZE + lz;
      const h = getSurfaceHeight(wx, wz, seed, terrain);
      if (h > WATER_LEVEL + 2 && h < 42) {
        // Ancient mossy stone ruin with campfire & chest!
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            set(lx + dx, h, lz + dz, (dx + dz) % 2 === 0 ? BLOCK.MOSSY_COBBLE : BLOCK.STONE_BRICK);
          }
        }
        // Corner pillars
        for (const [px, pz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
          const ph = 2 + Math.floor(hash2D(cx + px, cz + pz, seed + 1338) * 3);
          for (let dy = 1; dy <= ph; dy++) set(lx + px, h + dy, lz + pz, dy === ph ? BLOCK.LANTERN : BLOCK.MOSSY_COBBLE);
        }
        set(lx, h + 1, lz, BLOCK.CAMPFIRE);
        set(lx + 1, h + 1, lz, BLOCK.CHEST);
        set(lx - 1, h + 1, lz, BLOCK.HAY_BALE);
      }
    }
  }

  return data;
}

function placeTree(data, lx, baseY, lz, woodBlock = BLOCK.WOOD) {
  const height = 4 + ((lx * 7 + lz * 13) % 2);
  const set = (x, y, z, b) => {
    if (x >= 0 && x < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE && y >= 0 && y < CHUNK_HEIGHT) {
      const cur = data[idx3(x, y, z)];
      if (cur === BLOCK.AIR || cur === BLOCK.TALL_GRASS || b === woodBlock) data[idx3(x, y, z)] = b;
    }
  };
  for (let dy = 0; dy < height; dy++) set(lx, baseY + dy, lz, woodBlock);
  const top = baseY + height;
  for (let dy = -2; dy <= 1; dy++) {
    const rad = dy <= -1 ? 2 : 1;
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        if (dy === 1 && Math.abs(dx) + Math.abs(dz) > 1) continue;
        if (dx === 0 && dz === 0 && dy < 0) continue;
        set(lx + dx, top + dy, lz + dz, BLOCK.LEAVES);
      }
    }
  }
}
