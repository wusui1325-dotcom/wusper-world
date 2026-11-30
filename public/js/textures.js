import * as THREE from 'three';

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  WOOD: 5,
  PLANKS: 6,
  LEAVES: 7,
  SAND: 8,
  WATER: 9,
  BEDROCK: 10,
  COAL_ORE: 11,
  IRON_ORE: 12,
  GOLD_ORE: 13,
  DIAMOND_ORE: 14,
  GLASS: 15,
  BRICK: 16,
  SNOW: 17,
  ICE: 18,
  CRAFTING_TABLE: 19,
  FURNACE: 20,
  TORCH: 21,
  TNT: 22,
  BOOKSHELF: 23,
  CACTUS: 24,
  WOOL_WHITE: 25,
  WOOL_RED: 26,
  WOOL_BLUE: 27,
  WOOL_YELLOW: 28,
  GLOWSTONE: 29,
  BIRCH_WOOD: 30,
  BIRCH_PLANKS: 31,
  STONE_BRICK: 32,
  OBSIDIAN: 33,
  EMERALD_ORE: 34,
  LANTERN: 35,
  CHEST: 36,
  QUARTZ: 37,
  FLOWER_RED: 38,
  FLOWER_YELLOW: 39,
  TALL_GRASS: 40,
  // New interactive & decorative blocks
  BED: 41,
  DOOR_CLOSED: 42,
  DOOR_OPEN: 43,
  LADDER: 44,
  FENCE: 45,
  MOSSY_COBBLE: 46,
  GOLD_BLOCK: 47,
  DIAMOND_BLOCK: 48,
  EMERALD_BLOCK: 49,
  HAY_BALE: 50,
  CAMPFIRE: 51,
};

export const ITEM = {
  STICK: 101,
  COAL: 102,
  IRON_INGOT: 103,
  GOLD_INGOT: 104,
  DIAMOND: 105,
  APPLE: 106,
  PORKCHOP: 107,
  BEEF: 108,
  EMERALD: 109,
  WOOD_PICKAXE: 110,
  STONE_PICKAXE: 111,
  IRON_PICKAXE: 112,
  DIAMOND_PICKAXE: 113,
  WOOD_AXE: 114,
  STONE_AXE: 115,
  IRON_AXE: 116,
  WOOD_SHOVEL: 117,
  STONE_SHOVEL: 118,
  WOOD_SWORD: 119,
  STONE_SWORD: 120,
  IRON_SWORD: 121,
  DIAMOND_SWORD: 122,
  DIAMOND_AXE: 123,
  DIAMOND_SHOVEL: 124,
  BOW: 125,
  ARROW: 126,
  CHICKEN_COOKED: 127,
};

export const BLOCK_DEFS = {
  [BLOCK.AIR]: { name: '空氣', hardness: 0, solid: false, transparent: true },
  [BLOCK.GRASS]: { name: '草地', hardness: 0.65, tool: 'shovel', drop: BLOCK.DIRT, solid: true, transparent: false, faces: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' } },
  [BLOCK.DIRT]: { name: '泥土', hardness: 0.55, tool: 'shovel', drop: BLOCK.DIRT, solid: true, transparent: false, faces: { all: 'dirt' } },
  [BLOCK.STONE]: { name: '石頭', hardness: 2.2, tool: 'pickaxe', drop: BLOCK.COBBLESTONE, solid: true, transparent: false, faces: { all: 'stone' } },
  [BLOCK.COBBLESTONE]: { name: '鵝卵石', hardness: 2.4, tool: 'pickaxe', drop: BLOCK.COBBLESTONE, solid: true, transparent: false, faces: { all: 'cobblestone' } },
  [BLOCK.WOOD]: { name: '橡木原木', hardness: 1.6, tool: 'axe', drop: BLOCK.WOOD, solid: true, transparent: false, faces: { top: 'wood_top', side: 'wood_side', bottom: 'wood_top' } },
  [BLOCK.PLANKS]: { name: '橡木木材', hardness: 1.3, tool: 'axe', drop: BLOCK.PLANKS, solid: true, transparent: false, faces: { all: 'planks' } },
  [BLOCK.LEAVES]: { name: '樹葉', hardness: 0.3, tool: null, drop: BLOCK.LEAVES, solid: true, transparent: true, faces: { all: 'leaves' } },
  [BLOCK.SAND]: { name: '沙子', hardness: 0.55, tool: 'shovel', drop: BLOCK.SAND, solid: true, transparent: false, faces: { all: 'sand' } },
  [BLOCK.WATER]: { name: '水', hardness: Infinity, tool: null, drop: 0, solid: false, transparent: true, liquid: true, faces: { all: 'water' } },
  [BLOCK.BEDROCK]: { name: '基岩', hardness: Infinity, tool: null, drop: 0, solid: true, transparent: false, faces: { all: 'bedrock' } },
  [BLOCK.COAL_ORE]: { name: '煤礦石', hardness: 2.6, tool: 'pickaxe', drop: ITEM.COAL, xp: 4, solid: true, transparent: false, faces: { all: 'coal_ore' } },
  [BLOCK.IRON_ORE]: { name: '鐵礦石', hardness: 3.2, tool: 'pickaxe', drop: ITEM.IRON_INGOT, xp: 6, solid: true, transparent: false, faces: { all: 'iron_ore' } },
  [BLOCK.GOLD_ORE]: { name: '金礦石', hardness: 3.5, tool: 'pickaxe', drop: ITEM.GOLD_INGOT, xp: 9, solid: true, transparent: false, faces: { all: 'gold_ore' } },
  [BLOCK.DIAMOND_ORE]: { name: '鑽石礦石', hardness: 4.5, tool: 'pickaxe', drop: ITEM.DIAMOND, xp: 15, solid: true, transparent: false, faces: { all: 'diamond_ore' } },
  [BLOCK.GLASS]: { name: '玻璃', hardness: 0.4, tool: null, drop: BLOCK.GLASS, solid: true, transparent: true, faces: { all: 'glass' } },
  [BLOCK.BRICK]: { name: '紅磚塊', hardness: 2.2, tool: 'pickaxe', drop: BLOCK.BRICK, solid: true, transparent: false, faces: { all: 'brick' } },
  [BLOCK.SNOW]: { name: '雪塊', hardness: 0.45, tool: 'shovel', drop: BLOCK.SNOW, solid: true, transparent: false, faces: { top: 'snow', side: 'snow_side', bottom: 'dirt' } },
  [BLOCK.ICE]: { name: '冰塊', hardness: 0.6, tool: 'pickaxe', drop: BLOCK.ICE, solid: true, transparent: true, faces: { all: 'ice' } },
  [BLOCK.CRAFTING_TABLE]: { name: '工作台', hardness: 1.5, tool: 'axe', drop: BLOCK.CRAFTING_TABLE, solid: true, transparent: false, faces: { top: 'craft_top', side: 'craft_side', bottom: 'planks' } },
  [BLOCK.FURNACE]: { name: '熔爐', hardness: 2.5, tool: 'pickaxe', drop: BLOCK.FURNACE, solid: true, transparent: false, faces: { top: 'furnace_top', side: 'furnace_side', bottom: 'furnace_top' } },
  [BLOCK.TORCH]: { name: '火把', hardness: 0.1, tool: null, drop: BLOCK.TORCH, solid: false, transparent: true, light: true, faces: { all: 'torch' } },
  [BLOCK.TNT]: { name: 'TNT 炸藥', hardness: 0.25, tool: null, drop: BLOCK.TNT, solid: true, transparent: false, faces: { top: 'tnt_top', side: 'tnt_side', bottom: 'tnt_top' } },
  [BLOCK.BOOKSHELF]: { name: '書櫃', hardness: 1.4, tool: 'axe', drop: BLOCK.BOOKSHELF, solid: true, transparent: false, faces: { top: 'planks', side: 'bookshelf', bottom: 'planks' } },
  [BLOCK.CACTUS]: { name: '仙人掌', hardness: 0.5, tool: null, drop: BLOCK.CACTUS, solid: true, transparent: false, faces: { top: 'cactus_top', side: 'cactus_side', bottom: 'cactus_top' } },
  [BLOCK.WOOL_WHITE]: { name: '白色羊毛', hardness: 0.6, tool: null, drop: BLOCK.WOOL_WHITE, solid: true, transparent: false, faces: { all: 'wool_white' } },
  [BLOCK.WOOL_RED]: { name: '紅色羊毛', hardness: 0.6, tool: null, drop: BLOCK.WOOL_RED, solid: true, transparent: false, faces: { all: 'wool_red' } },
  [BLOCK.WOOL_BLUE]: { name: '藍色羊毛', hardness: 0.6, tool: null, drop: BLOCK.WOOL_BLUE, solid: true, transparent: false, faces: { all: 'wool_blue' } },
  [BLOCK.WOOL_YELLOW]: { name: '黃色羊毛', hardness: 0.6, tool: null, drop: BLOCK.WOOL_YELLOW, solid: true, transparent: false, faces: { all: 'wool_yellow' } },
  [BLOCK.GLOWSTONE]: { name: '螢石', hardness: 0.5, tool: null, drop: BLOCK.GLOWSTONE, solid: true, transparent: false, light: true, faces: { all: 'glowstone' } },
  [BLOCK.BIRCH_WOOD]: { name: '樺木原木', hardness: 1.6, tool: 'axe', drop: BLOCK.BIRCH_WOOD, solid: true, transparent: false, faces: { top: 'birch_top', side: 'birch_side', bottom: 'birch_top' } },
  [BLOCK.BIRCH_PLANKS]: { name: '樺木木材', hardness: 1.3, tool: 'axe', drop: BLOCK.BIRCH_PLANKS, solid: true, transparent: false, faces: { all: 'birch_planks' } },
  [BLOCK.STONE_BRICK]: { name: '石磚', hardness: 2.4, tool: 'pickaxe', drop: BLOCK.STONE_BRICK, solid: true, transparent: false, faces: { all: 'stone_brick' } },
  [BLOCK.OBSIDIAN]: { name: '黑曜石', hardness: 8.5, tool: 'pickaxe', drop: BLOCK.OBSIDIAN, solid: true, transparent: false, faces: { all: 'obsidian' } },
  [BLOCK.EMERALD_ORE]: { name: '綠寶石礦石', hardness: 4.0, tool: 'pickaxe', drop: ITEM.EMERALD, xp: 14, solid: true, transparent: false, faces: { all: 'emerald_ore' } },
  [BLOCK.LANTERN]: { name: '南瓜燈', hardness: 0.9, tool: 'axe', drop: BLOCK.LANTERN, solid: true, transparent: false, light: true, faces: { top: 'pumpkin_top', side: 'lantern_side', bottom: 'pumpkin_top' } },
  [BLOCK.CHEST]: { name: '儲物箱', hardness: 1.6, tool: 'axe', drop: BLOCK.CHEST, solid: true, transparent: false, faces: { top: 'chest_top', side: 'chest_side', bottom: 'chest_top' } },
  [BLOCK.QUARTZ]: { name: '石英方塊', hardness: 1.8, tool: 'pickaxe', drop: BLOCK.QUARTZ, solid: true, transparent: false, faces: { all: 'quartz' } },
  [BLOCK.FLOWER_RED]: { name: '罌粟花', hardness: 0.05, tool: null, drop: BLOCK.FLOWER_RED, solid: false, transparent: true, cross: true, faces: { all: 'flower_red' } },
  [BLOCK.FLOWER_YELLOW]: { name: '蒲公英', hardness: 0.05, tool: null, drop: BLOCK.FLOWER_YELLOW, solid: false, transparent: true, cross: true, faces: { all: 'flower_yellow' } },
  [BLOCK.TALL_GRASS]: { name: '野草', hardness: 0.05, tool: null, drop: 0, solid: false, transparent: true, cross: true, faces: { all: 'tall_grass' } },
  // New interactive & decorative blocks
  [BLOCK.BED]: { name: '紅色床（右鍵睡覺/設重生點）', hardness: 0.6, tool: null, drop: BLOCK.BED, solid: true, transparent: true, halfHeight: true, faces: { top: 'bed_top', side: 'bed_side', bottom: 'planks' } },
  [BLOCK.DOOR_CLOSED]: { name: '橡木門（右鍵開關）', hardness: 1.4, tool: 'axe', drop: BLOCK.DOOR_CLOSED, solid: true, transparent: true, faces: { top: 'planks', side: 'door', bottom: 'planks' } },
  [BLOCK.DOOR_OPEN]: { name: '橡木門（已開啟）', hardness: 1.4, tool: 'axe', drop: BLOCK.DOOR_CLOSED, solid: false, transparent: true, slim: true, faces: { top: 'planks', side: 'door', bottom: 'planks' } },
  [BLOCK.LADDER]: { name: '梯子（可攀爬）', hardness: 0.4, tool: 'axe', drop: BLOCK.LADDER, solid: false, transparent: true, climbable: true, faces: { all: 'ladder' } },
  [BLOCK.FENCE]: { name: '木柵欄', hardness: 1.4, tool: 'axe', drop: BLOCK.FENCE, solid: true, transparent: true, post: true, faces: { all: 'planks' } },
  [BLOCK.MOSSY_COBBLE]: { name: '青苔鵝卵石', hardness: 2.3, tool: 'pickaxe', drop: BLOCK.MOSSY_COBBLE, solid: true, transparent: false, faces: { all: 'mossy_cobble' } },
  [BLOCK.GOLD_BLOCK]: { name: '黃金方塊', hardness: 3.0, tool: 'pickaxe', drop: BLOCK.GOLD_BLOCK, solid: true, transparent: false, faces: { all: 'gold_block' } },
  [BLOCK.DIAMOND_BLOCK]: { name: '鑽石方塊', hardness: 4.2, tool: 'pickaxe', drop: BLOCK.DIAMOND_BLOCK, solid: true, transparent: false, faces: { all: 'diamond_block' } },
  [BLOCK.EMERALD_BLOCK]: { name: '綠寶石方塊', hardness: 4.0, tool: 'pickaxe', drop: BLOCK.EMERALD_BLOCK, solid: true, transparent: false, faces: { all: 'emerald_block' } },
  [BLOCK.HAY_BALE]: { name: '乾草捆', hardness: 0.5, tool: null, drop: BLOCK.HAY_BALE, solid: true, transparent: false, faces: { top: 'hay_top', side: 'hay_side', bottom: 'hay_top' } },
  [BLOCK.CAMPFIRE]: { name: '營火', hardness: 1.0, tool: 'axe', drop: BLOCK.CAMPFIRE, solid: false, transparent: true, light: true, halfHeight: true, faces: { top: 'campfire_top', side: 'campfire_side', bottom: 'wood_top' } },
};

export const ITEM_DEFS = {
  [ITEM.STICK]: { name: '木棒', category: 'material', color: '#8b5a2b', iconType: 'stick' },
  [ITEM.COAL]: { name: '煤炭', category: 'material', color: '#262626', iconType: 'gem' },
  [ITEM.IRON_INGOT]: { name: '鐵錠', category: 'material', color: '#d4d4d8', iconType: 'ingot' },
  [ITEM.GOLD_INGOT]: { name: '金錠', category: 'material', color: '#facc15', iconType: 'ingot' },
  [ITEM.DIAMOND]: { name: '鑽石', category: 'material', color: '#38bdf8', iconType: 'gem' },
  [ITEM.EMERALD]: { name: '綠寶石', category: 'material', color: '#10b981', iconType: 'gem' },
  [ITEM.APPLE]: { name: '蘋果', category: 'food', food: 5, heal: 2, color: '#ef4444', iconType: 'apple' },
  [ITEM.PORKCHOP]: { name: '烤豬排', category: 'food', food: 8, heal: 4, color: '#c26b48', iconType: 'meat' },
  [ITEM.BEEF]: { name: '香煎牛排', category: 'food', food: 10, heal: 5, color: '#991b1b', iconType: 'meat' },
  [ITEM.CHICKEN_COOKED]: { name: '烤雞腿', category: 'food', food: 6, heal: 3, color: '#d97706', iconType: 'meat' },
  [ITEM.WOOD_PICKAXE]: { name: '木鎬', category: 'tool', toolType: 'pickaxe', speed: 2.5, damage: 2, color: '#a16207', iconType: 'pickaxe' },
  [ITEM.STONE_PICKAXE]: { name: '石鎬', category: 'tool', toolType: 'pickaxe', speed: 4.2, damage: 3, color: '#9ca3af', iconType: 'pickaxe' },
  [ITEM.IRON_PICKAXE]: { name: '鐵鎬', category: 'tool', toolType: 'pickaxe', speed: 6.5, damage: 4, color: '#e5e7eb', iconType: 'pickaxe' },
  [ITEM.DIAMOND_PICKAXE]: { name: '鑽石鎬', category: 'tool', toolType: 'pickaxe', speed: 10, damage: 5, color: '#38bdf8', iconType: 'pickaxe' },
  [ITEM.WOOD_AXE]: { name: '木斧', category: 'tool', toolType: 'axe', speed: 2.5, damage: 3, color: '#a16207', iconType: 'axe' },
  [ITEM.STONE_AXE]: { name: '石斧', category: 'tool', toolType: 'axe', speed: 4.2, damage: 4, color: '#9ca3af', iconType: 'axe' },
  [ITEM.IRON_AXE]: { name: '鐵斧', category: 'tool', toolType: 'axe', speed: 6.5, damage: 5, color: '#e5e7eb', iconType: 'axe' },
  [ITEM.DIAMOND_AXE]: { name: '鑽石斧', category: 'tool', toolType: 'axe', speed: 9.5, damage: 6, color: '#38bdf8', iconType: 'axe' },
  [ITEM.WOOD_SHOVEL]: { name: '木鏟', category: 'tool', toolType: 'shovel', speed: 2.8, damage: 2, color: '#a16207', iconType: 'shovel' },
  [ITEM.STONE_SHOVEL]: { name: '石鏟', category: 'tool', toolType: 'shovel', speed: 4.5, damage: 2, color: '#9ca3af', iconType: 'shovel' },
  [ITEM.DIAMOND_SHOVEL]: { name: '鑽石鏟', category: 'tool', toolType: 'shovel', speed: 9.0, damage: 3, color: '#38bdf8', iconType: 'shovel' },
  [ITEM.WOOD_SWORD]: { name: '木劍', category: 'tool', toolType: 'sword', speed: 1.5, damage: 5, color: '#a16207', iconType: 'sword' },
  [ITEM.STONE_SWORD]: { name: '石劍', category: 'tool', toolType: 'sword', speed: 1.5, damage: 7, color: '#9ca3af', iconType: 'sword' },
  [ITEM.IRON_SWORD]: { name: '鐵劍', category: 'tool', toolType: 'sword', speed: 1.5, damage: 9, color: '#e5e7eb', iconType: 'sword' },
  [ITEM.DIAMOND_SWORD]: { name: '鑽石劍', category: 'tool', toolType: 'sword', speed: 1.5, damage: 12, color: '#38bdf8', iconType: 'sword' },
  [ITEM.BOW]: { name: '弓（右鍵射箭）', category: 'tool', toolType: 'bow', speed: 1, damage: 8, color: '#92400e', iconType: 'bow' },
  [ITEM.ARROW]: { name: '箭矢', category: 'material', color: '#cbd5e1', iconType: 'arrow' },
};

export function getDef(id) {
  return BLOCK_DEFS[id] || ITEM_DEFS[id] || null;
}

export function isPlaceableBlock(id) {
  return id > 0 && id < 100 && !!BLOCK_DEFS[id] && !BLOCK_DEFS[id].liquid;
}

export const RECIPES = [
  { id: 'planks', cat: 'build', out: { id: BLOCK.PLANKS, count: 4 }, in: [{ id: BLOCK.WOOD, count: 1 }] },
  { id: 'birch_planks', cat: 'build', out: { id: BLOCK.BIRCH_PLANKS, count: 4 }, in: [{ id: BLOCK.BIRCH_WOOD, count: 1 }] },
  { id: 'sticks', cat: 'tool', out: { id: ITEM.STICK, count: 4 }, in: [{ id: BLOCK.PLANKS, count: 2 }] },
  { id: 'craft_table', cat: 'build', out: { id: BLOCK.CRAFTING_TABLE, count: 1 }, in: [{ id: BLOCK.PLANKS, count: 4 }] },
  { id: 'bed', cat: 'build', out: { id: BLOCK.BED, count: 1 }, in: [{ id: BLOCK.WOOL_WHITE, count: 2 }, { id: BLOCK.PLANKS, count: 3 }] },
  { id: 'door', cat: 'build', out: { id: BLOCK.DOOR_CLOSED, count: 2 }, in: [{ id: BLOCK.PLANKS, count: 4 }] },
  { id: 'ladder', cat: 'build', out: { id: BLOCK.LADDER, count: 4 }, in: [{ id: ITEM.STICK, count: 4 }] },
  { id: 'fence', cat: 'build', out: { id: BLOCK.FENCE, count: 4 }, in: [{ id: BLOCK.PLANKS, count: 2 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'chest', cat: 'build', out: { id: BLOCK.CHEST, count: 1 }, in: [{ id: BLOCK.PLANKS, count: 8 }] },
  { id: 'torch', cat: 'build', out: { id: BLOCK.TORCH, count: 4 }, in: [{ id: ITEM.COAL, count: 1 }, { id: ITEM.STICK, count: 1 }] },
  { id: 'campfire', cat: 'build', out: { id: BLOCK.CAMPFIRE, count: 1 }, in: [{ id: BLOCK.WOOD, count: 2 }, { id: ITEM.COAL, count: 1 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'furnace', cat: 'build', out: { id: BLOCK.FURNACE, count: 1 }, in: [{ id: BLOCK.COBBLESTONE, count: 8 }] },
  { id: 'stone_brick', cat: 'build', out: { id: BLOCK.STONE_BRICK, count: 4 }, in: [{ id: BLOCK.COBBLESTONE, count: 4 }] },
  { id: 'quartz', cat: 'build', out: { id: BLOCK.QUARTZ, count: 4 }, in: [{ id: BLOCK.SAND, count: 2 }, { id: BLOCK.COBBLESTONE, count: 2 }] },
  { id: 'lantern', cat: 'build', out: { id: BLOCK.LANTERN, count: 1 }, in: [{ id: BLOCK.TORCH, count: 1 }, { id: BLOCK.PLANKS, count: 2 }] },
  { id: 'obsidian', cat: 'build', out: { id: BLOCK.OBSIDIAN, count: 2 }, in: [{ id: BLOCK.COBBLESTONE, count: 4 }, { id: ITEM.COAL, count: 2 }] },
  { id: 'gold_block', cat: 'build', out: { id: BLOCK.GOLD_BLOCK, count: 1 }, in: [{ id: ITEM.GOLD_INGOT, count: 4 }] },
  { id: 'diamond_block', cat: 'build', out: { id: BLOCK.DIAMOND_BLOCK, count: 1 }, in: [{ id: ITEM.DIAMOND, count: 4 }] },
  { id: 'emerald_block', cat: 'build', out: { id: BLOCK.EMERALD_BLOCK, count: 1 }, in: [{ id: ITEM.EMERALD, count: 4 }] },
  { id: 'bow', cat: 'tool', out: { id: ITEM.BOW, count: 1 }, in: [{ id: ITEM.STICK, count: 3 }, { id: BLOCK.WOOL_WHITE, count: 1 }] },
  { id: 'arrow', cat: 'tool', out: { id: ITEM.ARROW, count: 6 }, in: [{ id: ITEM.STICK, count: 2 }, { id: BLOCK.COBBLESTONE, count: 1 }] },
  { id: 'wood_pick', cat: 'tool', out: { id: ITEM.WOOD_PICKAXE, count: 1 }, in: [{ id: BLOCK.PLANKS, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'stone_pick', cat: 'tool', out: { id: ITEM.STONE_PICKAXE, count: 1 }, in: [{ id: BLOCK.COBBLESTONE, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'iron_pick', cat: 'tool', out: { id: ITEM.IRON_PICKAXE, count: 1 }, in: [{ id: ITEM.IRON_INGOT, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'diamond_pick', cat: 'tool', out: { id: ITEM.DIAMOND_PICKAXE, count: 1 }, in: [{ id: ITEM.DIAMOND, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'wood_axe', cat: 'tool', out: { id: ITEM.WOOD_AXE, count: 1 }, in: [{ id: BLOCK.PLANKS, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'stone_axe', cat: 'tool', out: { id: ITEM.STONE_AXE, count: 1 }, in: [{ id: BLOCK.COBBLESTONE, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'iron_axe', cat: 'tool', out: { id: ITEM.IRON_AXE, count: 1 }, in: [{ id: ITEM.IRON_INGOT, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'diamond_axe', cat: 'tool', out: { id: ITEM.DIAMOND_AXE, count: 1 }, in: [{ id: ITEM.DIAMOND, count: 3 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'wood_shovel', cat: 'tool', out: { id: ITEM.WOOD_SHOVEL, count: 1 }, in: [{ id: BLOCK.PLANKS, count: 1 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'stone_shovel', cat: 'tool', out: { id: ITEM.STONE_SHOVEL, count: 1 }, in: [{ id: BLOCK.COBBLESTONE, count: 1 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'diamond_shovel', cat: 'tool', out: { id: ITEM.DIAMOND_SHOVEL, count: 1 }, in: [{ id: ITEM.DIAMOND, count: 1 }, { id: ITEM.STICK, count: 2 }] },
  { id: 'wood_sword', cat: 'tool', out: { id: ITEM.WOOD_SWORD, count: 1 }, in: [{ id: BLOCK.PLANKS, count: 2 }, { id: ITEM.STICK, count: 1 }] },
  { id: 'stone_sword', cat: 'tool', out: { id: ITEM.STONE_SWORD, count: 1 }, in: [{ id: BLOCK.COBBLESTONE, count: 2 }, { id: ITEM.STICK, count: 1 }] },
  { id: 'iron_sword', cat: 'tool', out: { id: ITEM.IRON_SWORD, count: 1 }, in: [{ id: ITEM.IRON_INGOT, count: 2 }, { id: ITEM.STICK, count: 1 }] },
  { id: 'diamond_sword', cat: 'tool', out: { id: ITEM.DIAMOND_SWORD, count: 1 }, in: [{ id: ITEM.DIAMOND, count: 2 }, { id: ITEM.STICK, count: 1 }] },
  { id: 'glass', cat: 'build', out: { id: BLOCK.GLASS, count: 2 }, in: [{ id: BLOCK.SAND, count: 2 }, { id: ITEM.COAL, count: 1 }] },
  { id: 'brick', cat: 'build', out: { id: BLOCK.BRICK, count: 4 }, in: [{ id: BLOCK.DIRT, count: 2 }, { id: BLOCK.COBBLESTONE, count: 2 }] },
  { id: 'bookshelf', cat: 'build', out: { id: BLOCK.BOOKSHELF, count: 1 }, in: [{ id: BLOCK.PLANKS, count: 6 }] },
  { id: 'tnt', cat: 'build', out: { id: BLOCK.TNT, count: 1 }, in: [{ id: BLOCK.SAND, count: 4 }, { id: ITEM.COAL, count: 2 }] },
  { id: 'glowstone', cat: 'build', out: { id: BLOCK.GLOWSTONE, count: 2 }, in: [{ id: ITEM.GOLD_INGOT, count: 1 }, { id: BLOCK.GLASS, count: 2 }] },
];

export const CREATIVE_CATALOG = [
  BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.COBBLESTONE, BLOCK.MOSSY_COBBLE, BLOCK.STONE_BRICK, BLOCK.QUARTZ,
  BLOCK.WOOD, BLOCK.PLANKS, BLOCK.BIRCH_WOOD, BLOCK.BIRCH_PLANKS, BLOCK.LEAVES, BLOCK.HAY_BALE,
  BLOCK.SAND, BLOCK.GLASS, BLOCK.BRICK, BLOCK.SNOW, BLOCK.ICE, BLOCK.OBSIDIAN,
  BLOCK.GOLD_BLOCK, BLOCK.DIAMOND_BLOCK, BLOCK.EMERALD_BLOCK,
  BLOCK.CRAFTING_TABLE, BLOCK.FURNACE, BLOCK.CHEST, BLOCK.BOOKSHELF,
  BLOCK.BED, BLOCK.DOOR_CLOSED, BLOCK.LADDER, BLOCK.FENCE,
  BLOCK.TORCH, BLOCK.CAMPFIRE, BLOCK.GLOWSTONE, BLOCK.LANTERN, BLOCK.TNT, BLOCK.CACTUS,
  BLOCK.FLOWER_RED, BLOCK.FLOWER_YELLOW,
  BLOCK.WOOL_WHITE, BLOCK.WOOL_RED, BLOCK.WOOL_BLUE, BLOCK.WOOL_YELLOW,
  BLOCK.COAL_ORE, BLOCK.IRON_ORE, BLOCK.GOLD_ORE, BLOCK.DIAMOND_ORE, BLOCK.EMERALD_ORE, BLOCK.BEDROCK,
  ITEM.DIAMOND_PICKAXE, ITEM.DIAMOND_SWORD, ITEM.DIAMOND_AXE, ITEM.DIAMOND_SHOVEL, ITEM.BOW, ITEM.ARROW,
  ITEM.APPLE, ITEM.BEEF, ITEM.CHICKEN_COOKED,
];

function ph(x, y, seed) {
  let n = Math.imul(x * 374761393 + y * 668265263 + seed * 1442695041, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return (n & 0xff) / 255;
}

function shade(hex, delta) {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  return `rgb(${r},${g},${b})`;
}

const TILE_NAMES = [
  'grass_top', 'grass_side', 'dirt', 'stone', 'cobblestone',
  'wood_top', 'wood_side', 'planks', 'leaves', 'sand',
  'water', 'bedrock', 'coal_ore', 'iron_ore', 'gold_ore',
  'diamond_ore', 'glass', 'brick', 'snow', 'snow_side',
  'ice', 'craft_top', 'craft_side', 'furnace_top', 'furnace_side',
  'torch', 'tnt_top', 'tnt_side', 'bookshelf', 'cactus_top',
  'cactus_side', 'wool_white', 'wool_red', 'wool_blue', 'wool_yellow',
  'glowstone', 'birch_top', 'birch_side', 'birch_planks', 'stone_brick',
  'obsidian', 'emerald_ore', 'pumpkin_top', 'lantern_side', 'chest_top',
  'chest_side', 'quartz', 'flower_red', 'flower_yellow', 'tall_grass',
  'bed_top', 'bed_side', 'door', 'ladder', 'mossy_cobble',
  'gold_block', 'diamond_block', 'emerald_block', 'hay_top', 'hay_side',
  'campfire_top', 'campfire_side',
];

const ATLAS_COLS = 8;
const ATLAS_ROWS = 8;
const TILE_SIZE = 16;

function drawTile(ctx, ox, oy, name) {
  const px = (x, y, color) => { ctx.fillStyle = color; ctx.fillRect(ox + x, oy + y, 1, 1); };
  const fillNoise = (base, amp, seed) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) px(x, y, shade(base, Math.round((ph(x, y, seed) - 0.5) * amp)));
    }
  };

  switch (name) {
    case 'grass_top': fillNoise('#5ea83f', 32, 1); break;
    case 'dirt':
      fillNoise('#866043', 28, 2);
      for (let i = 0; i < 18; i++) px((i * 7) % 16, (i * 11) % 16, '#6b4b33');
      break;
    case 'grass_side':
      fillNoise('#866043', 26, 3);
      for (let x = 0; x < 16; x++) {
        const drop = 3 + Math.floor(ph(x, 0, 99) * 3);
        for (let y = 0; y < drop; y++) px(x, y, shade('#5ea83f', Math.round((ph(x, y, 4) - 0.5) * 26)));
      }
      break;
    case 'stone':
      fillNoise('#828488', 24, 5);
      for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x++) if (ph(x, y, 6) > 0.72) px(x, y, '#6b6d70');
      break;
    case 'cobblestone':
      fillNoise('#7d7f84', 32, 7);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 3) % 6 === 0) px(x, y, '#54565a');
      }
      break;
    case 'mossy_cobble':
      fillNoise('#787b80', 30, 54);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 3) % 6 === 0) px(x, y, '#4a6b35');
        else if (ph(x, y, 55) > 0.74) px(x, y, '#538a34');
      }
      break;
    case 'stone_brick':
      fillNoise('#888b90', 18, 40);
      for (let y = 0; y < 16; y++) {
        if (y === 0 || y === 8) for (let x = 0; x < 16; x++) px(x, y, '#585a5e');
        if (y < 8) px(0, y, '#585a5e'); else px(8, y, '#585a5e');
      }
      break;
    case 'obsidian':
      fillNoise('#1a1226', 24, 41);
      for (let i = 0; i < 16; i++) px((i * 5 + 2) % 16, (i * 9 + 1) % 16, '#3b2459');
      break;
    case 'quartz':
      fillNoise('#ece9e2', 12, 42);
      for (let i = 0; i < 16; i++) { px(i, 0, '#d6d1c7'); px(0, i, '#d6d1c7'); }
      break;
    case 'gold_block':
      fillNoise('#facc15', 22, 56);
      for (let i = 0; i < 16; i++) { px(i, 0, '#ca8a04'); px(i, 15, '#ca8a04'); px(0, i, '#ca8a04'); px(15, i, '#ca8a04'); }
      for (let i = 2; i < 6; i++) px(i, 2, '#fef9c3');
      break;
    case 'diamond_block':
      fillNoise('#38bdf8', 22, 57);
      for (let i = 0; i < 16; i++) { px(i, 0, '#0284c7'); px(i, 15, '#0284c7'); px(0, i, '#0284c7'); px(15, i, '#0284c7'); }
      for (let i = 2; i < 6; i++) px(i, 2, '#e0f2fe');
      break;
    case 'emerald_block':
      fillNoise('#10b981', 24, 58);
      for (let i = 0; i < 16; i++) { px(i, 0, '#047857'); px(i, 15, '#047857'); px(0, i, '#047857'); px(15, i, '#047857'); }
      for (let i = 4; i < 12; i++) { px(i, 4, '#6ee7b7'); px(4, i, '#6ee7b7'); }
      break;
    case 'hay_top':
      fillNoise('#ca9a2e', 26, 59);
      break;
    case 'hay_side':
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (y === 4 || y === 11) px(x, y, '#b91c1c');
        else px(x, y, shade('#d4a736', (x % 2 === 0 ? -12 : 10) + Math.round((ph(x, y, 60) - 0.5) * 18)));
      }
      break;
    case 'bed_top':
      fillNoise('#dc2626', 18, 61);
      for (let y = 0; y < 5; y++) for (let x = 1; x < 15; x++) px(x, y, shade('#f8fafc', Math.round((ph(x, y, 62) - 0.5) * 12)));
      break;
    case 'bed_side':
      for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) px(x, y, y < 3 ? '#dc2626' : '#85582d');
      for (let y = 8; y < 16; y++) { px(1, y, '#6e4720'); px(2, y, '#6e4720'); px(13, y, '#6e4720'); px(14, y, '#6e4720'); }
      break;
    case 'door':
      fillNoise('#9a6d3b', 16, 63);
      for (let i = 0; i < 16; i++) { px(i, 0, '#593616'); px(i, 15, '#593616'); px(0, i, '#593616'); px(15, i, '#593616'); }
      for (let y = 2; y <= 6; y++) for (let x = 3; x <= 6; x++) ctx.clearRect(ox + x, oy + y, 1, 1);
      for (let y = 2; y <= 6; y++) for (let x = 9; x <= 12; x++) ctx.clearRect(ox + x, oy + y, 1, 1);
      px(12, 9, '#facc15'); px(12, 10, '#ca8a04');
      break;
    case 'ladder':
      for (let y = 0; y < 16; y++) { px(2, y, '#85582d'); px(3, y, '#a16207'); px(12, y, '#85582d'); px(13, y, '#a16207'); }
      for (const ry of [2, 6, 10, 14]) for (let x = 2; x <= 13; x++) { px(x, ry, '#b68952'); px(x, ry + 1, '#784c24'); }
      break;
    case 'campfire_top':
      fillNoise('#27272a', 20, 64);
      for (let y = 4; y <= 11; y++) for (let x = 4; x <= 11; x++) px(x, y, ph(x, y, 65) > 0.45 ? '#f97316' : '#facc15');
      break;
    case 'campfire_side':
      for (let y = 8; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, y % 3 === 0 ? '#593616' : '#784c24');
      for (let y = 3; y < 9; y++) for (let x = 4; x < 12; x++) if (ph(x, y, 66) > 0.35) px(x, y, y < 5 ? '#fef08a' : '#f97316');
      break;
    case 'wood_side':
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        px(x, y, shade('#6e4e2e', (x % 3 === 0 ? -18 : 6) + Math.round((ph(x, y, 8) - 0.5) * 18)));
      }
      break;
    case 'wood_top':
      fillNoise('#b8925d', 16, 9);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const dist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (dist > 6.4) px(x, y, '#593e24'); else if (Math.floor(dist) % 2 === 0) px(x, y, '#9b7746');
      }
      break;
    case 'birch_side':
      fillNoise('#e5e3dc', 16, 43);
      for (const [bx, by, w] of [[2,3,4],[9,5,5],[1,10,5],[8,12,4],[4,7,3]]) for (let dx = 0; dx < w; dx++) px(bx + dx, by, '#27272a');
      break;
    case 'birch_top':
      fillNoise('#d9c89e', 14, 44);
      for (let i = 0; i < 16; i++) { px(i, 0, '#e5e3dc'); px(i, 15, '#e5e3dc'); px(0, i, '#e5e3dc'); px(15, i, '#e5e3dc'); }
      break;
    case 'birch_planks':
      fillNoise('#d9c491', 16, 45);
      for (let y = 0; y < 16; y++) if (y % 4 === 0) for (let x = 0; x < 16; x++) px(x, y, '#b59f6b');
      break;
    case 'planks':
      fillNoise('#b68952', 18, 10);
      for (let y = 0; y < 16; y++) if (y % 4 === 0) for (let x = 0; x < 16; x++) px(x, y, '#845f34');
      for (let row = 0; row < 4; row++) { const sx = (row * 5 + 3) % 14 + 1; for (let dy = 1; dy < 4; dy++) px(sx, row * 4 + dy, '#845f34'); }
      break;
    case 'leaves':
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const v = ph(x, y, 11); if (v < 0.16) continue;
        px(x, y, v > 0.65 ? '#489132' : '#316e24');
      }
      break;
    case 'sand': fillNoise('#dfd29c', 22, 12); break;
    case 'water':
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const wave = Math.sin((x + y * 0.5) * 0.8) * 14;
        ctx.fillStyle = `rgba(${Math.round(32 + wave)}, ${Math.round(126 + wave)}, ${Math.round(224 + wave * 0.4)}, 0.72)`;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
      break;
    case 'bedrock': fillNoise('#3a3b3e', 55, 13); break;
    case 'coal_ore': case 'iron_ore': case 'gold_ore': case 'diamond_ore': case 'emerald_ore': {
      fillNoise('#828488', 22, 14);
      const c = { coal_ore: '#1e1e22', iron_ore: '#d8b498', gold_ore: '#facc15', diamond_ore: '#38bdf8', emerald_ore: '#10b981' }[name];
      for (const [sx, sy] of [[3,3],[4,3],[3,4],[10,4],[11,4],[11,5],[6,9],[7,9],[7,10],[12,11],[13,11],[3,12],[4,12]]) px(sx, sy, c);
      break;
    }
    case 'glass':
      ctx.fillStyle = 'rgba(205, 240, 255, 0.22)'; ctx.fillRect(ox, oy, 16, 16);
      for (let i = 0; i < 16; i++) { px(i, 0, '#cdeeff'); px(i, 15, '#cdeeff'); px(0, i, '#cdeeff'); px(15, i, '#cdeeff'); }
      px(3, 3, '#fff'); px(4, 3, '#fff'); px(3, 4, '#fff');
      break;
    case 'brick':
      fillNoise('#9e4736', 24, 16);
      for (let y = 0; y < 16; y++) {
        if (y % 4 === 0) for (let x = 0; x < 16; x++) px(x, y, '#c7c1b8');
        else for (let x = (Math.floor(y / 4) % 2) * 4; x < 16; x += 8) px(x, y, '#c7c1b8');
      }
      break;
    case 'snow': fillNoise('#eef6ff', 14, 17); break;
    case 'snow_side':
      fillNoise('#866043', 24, 18);
      for (let x = 0; x < 16; x++) for (let y = 0; y < 4 + Math.floor(ph(x, 1, 18) * 3); y++) px(x, y, '#eef6ff');
      break;
    case 'ice':
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const n = ph(x, y, 19);
        ctx.fillStyle = `rgba(${150 + Math.round(n * 35)}, ${210 + Math.round(n * 30)}, 255, 0.78)`;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
      break;
    case 'craft_top':
      fillNoise('#b68952', 14, 20);
      for (let i = 0; i < 16; i++) { px(i, 0, '#6e4720'); px(i, 15, '#6e4720'); px(0, i, '#6e4720'); px(15, i, '#6e4720'); }
      for (let i = 2; i < 14; i++) { px(5, i, '#593616'); px(10, i, '#593616'); px(i, 5, '#593616'); px(i, 10, '#593616'); }
      break;
    case 'craft_side':
      fillNoise('#a87943', 16, 21);
      for (let x = 0; x < 16; x++) { px(x, 0, '#6e4720'); px(x, 1, '#6e4720'); px(x, 15, '#6e4720'); }
      for (let y = 4; y < 12; y++) { px(4, y, '#475569'); px(11, y, '#334155'); }
      break;
    case 'furnace_top':
      fillNoise('#787a7f', 22, 22);
      for (let i = 0; i < 16; i++) { px(i, 0, '#52525b'); px(i, 15, '#52525b'); px(0, i, '#52525b'); px(15, i, '#52525b'); }
      break;
    case 'furnace_side':
      fillNoise('#787a7f', 22, 23);
      for (let y = 3; y <= 7; y++) for (let x = 3; x <= 12; x++) px(x, y, '#27272a');
      for (let y = 10; y <= 13; y++) for (let x = 4; x <= 11; x++) px(x, y, y === 12 ? '#f97316' : '#18181b');
      break;
    case 'torch':
      for (let y = 5; y < 16; y++) { px(7, y, '#85582d'); px(8, y, '#6e4720'); }
      for (let y = 2; y <= 5; y++) { px(7, y, '#fde047'); px(8, y, '#f97316'); }
      px(7, 1, '#fef08a'); px(8, 2, '#fb923c');
      break;
    case 'tnt_top':
      fillNoise('#b91c1c', 18, 24);
      for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) px(x, y, '#3f3f46');
      px(7, 7, '#facc15'); px(8, 8, '#facc15');
      break;
    case 'tnt_side':
      fillNoise('#dc2626', 20, 25);
      for (let y = 5; y <= 10; y++) for (let x = 0; x < 16; x++) px(x, y, '#f8fafc');
      for (let x = 2; x <= 4; x++) px(x, 6, '#111827'); for (let y = 6; y <= 9; y++) px(3, y, '#111827');
      for (let y = 6; y <= 9; y++) { px(6, y, '#111827'); px(9, y, '#111827'); }
      px(7, 7, '#111827'); px(8, 8, '#111827');
      for (let x = 11; x <= 13; x++) px(x, 6, '#111827'); for (let y = 6; y <= 9; y++) px(12, y, '#111827');
      break;
    case 'bookshelf':
      fillNoise('#b68952', 14, 26);
      for (let row of [2, 9]) {
        const colors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];
        for (let x = 1; x < 15; x++) {
          const c = colors[(x + row) % colors.length];
          for (let dy = 0; dy < 5; dy++) px(x, row + dy, x % 2 === 0 ? c : shade(c, -22));
        }
      }
      break;
    case 'cactus_top':
      fillNoise('#2f7d32', 20, 27);
      for (let i = 0; i < 16; i++) { px(i, 0, '#1b5e20'); px(i, 15, '#1b5e20'); px(0, i, '#1b5e20'); px(15, i, '#1b5e20'); }
      break;
    case 'cactus_side':
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x % 4 === 0 ? '#1b5e20' : shade('#2e7d32', Math.round((ph(x, y, 28) - 0.5) * 20)));
      px(3, 4, '#111827'); px(11, 7, '#111827'); px(7, 12, '#111827');
      break;
    case 'wool_white': fillNoise('#eceef2', 16, 29); break;
    case 'wool_red': fillNoise('#dc2626', 22, 30); break;
    case 'wool_blue': fillNoise('#2563eb', 22, 31); break;
    case 'wool_yellow': fillNoise('#eab308', 22, 32); break;
    case 'glowstone':
      fillNoise('#f5c542', 45, 33);
      for (let y = 0; y < 16; y += 3) for (let x = 0; x < 16; x += 4) px(x, y, '#fef08a');
      break;
    case 'pumpkin_top':
      fillNoise('#d97706', 20, 46);
      px(7, 7, '#4d7c0f'); px(8, 7, '#4d7c0f');
      break;
    case 'lantern_side':
      fillNoise('#ea580c', 22, 47);
      for (let x = 3; x <= 5; x++) for (let y = 4; y <= 6; y++) px(x, y, '#fef08a');
      for (let x = 10; x <= 12; x++) for (let y = 4; y <= 6; y++) px(x, y, '#fef08a');
      for (let x = 4; x <= 11; x++) px(x, 11, '#fef08a');
      break;
    case 'chest_top':
      fillNoise('#a16207', 16, 48);
      for (let i = 0; i < 16; i++) { px(i, 0, '#451a03'); px(i, 15, '#451a03'); px(0, i, '#451a03'); px(15, i, '#451a03'); }
      break;
    case 'chest_side':
      fillNoise('#a16207', 16, 49);
      for (let i = 0; i < 16; i++) { px(i, 0, '#451a03'); px(i, 15, '#451a03'); px(0, i, '#451a03'); px(15, i, '#451a03'); px(i, 5, '#451a03'); }
      px(7, 5, '#facc15'); px(8, 5, '#facc15'); px(7, 6, '#eab308'); px(8, 6, '#eab308');
      break;
    case 'flower_red':
      for (let y = 8; y < 16; y++) px(7, y, '#15803d');
      for (let x = 5; x <= 9; x++) for (let y = 4; y <= 7; y++) px(x, y, '#ef4444');
      px(7, 5, '#18181b');
      break;
    case 'flower_yellow':
      for (let y = 9; y < 16; y++) px(7, y, '#15803d');
      for (let x = 5; x <= 9; x++) for (let y = 5; y <= 8; y++) px(x, y, '#facc15');
      break;
    case 'tall_grass':
      for (const [gx, h] of [[2,7],[4,10],[6,8],[8,11],[10,9],[12,7],[14,6]]) for (let y = 16 - h; y < 16; y++) px(gx, y, y < 16 - h + 3 ? '#65a30d' : '#3f7d20');
      break;
    default: fillNoise('#ff00ff', 10, 99);
  }
}

let cachedAtlas = null;

export function getTextureAtlas() {
  if (cachedAtlas) return cachedAtlas;

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_SIZE;
  canvas.height = ATLAS_ROWS * TILE_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const uvMap = {};
  TILE_NAMES.forEach((name, idx) => {
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    drawTile(ctx, col * TILE_SIZE, row * TILE_SIZE, name);
    const u0 = col / ATLAS_COLS;
    const u1 = (col + 1) / ATLAS_COLS;
    const v1 = 1 - row / ATLAS_ROWS;
    const v0 = 1 - (row + 1) / ATLAS_ROWS;
    const pad = 0.001;
    uvMap[name] = { u0: u0 + pad, v0: v0 + pad, u1: u1 - pad, v1: v1 - pad, col, row };
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;

  // Shared shader uniforms updated every frame by GameEngine
  const shaderUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uDaylight: { value: 1.0 },
  };

  const opaqueMaterial = new THREE.MeshLambertMaterial({ map: texture, vertexColors: true });

  const transparentMaterial = new THREE.MeshLambertMaterial({
    map: texture, vertexColors: true, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide,
  });

  // Gently wind-swaying foliage/plant material
  const foliageMaterial = new THREE.MeshLambertMaterial({
    map: texture, vertexColors: true, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide,
  });
  foliageMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shaderUniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float sway = sin(uTime * 2.1 + position.x * 0.7 + position.z * 0.7) * 0.045;
       transformed.x += sway;
       transformed.z += cos(uTime * 1.7 + position.z * 0.8) * 0.03;`
    );
  };

  // Animated shimmering water material with wave ripples & sun sparkle
  const waterMaterial = new THREE.MeshPhongMaterial({
    map: texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    shininess: 85,
    specular: new THREE.Color(0xdff6ff),
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  waterMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shaderUniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float wave = sin(uTime * 2.4 + position.x * 0.85 + position.z * 0.65) * 0.055
                  + cos(uTime * 1.9 + position.z * 1.1) * 0.035;
       transformed.y += wave;`
    );
    shader.fragmentShader = 'uniform float uTime;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `float shimmer = 0.04 * sin(uTime * 3.0 + vMapUv.x * 120.0 + vMapUv.y * 90.0);
       gl_FragColor.rgb += vec3(shimmer * 0.5, shimmer * 0.8, shimmer);
       #include <dithering_fragment>`
    );
  };

  const icons = {};
  const iconCanvas = document.createElement('canvas');
  iconCanvas.width = 32; iconCanvas.height = 32;
  const ictx = iconCanvas.getContext('2d');
  ictx.imageSmoothingEnabled = false;

  for (const [idStr, def] of Object.entries(BLOCK_DEFS)) {
    const id = Number(idStr);
    if (id === 0 || !def.faces) continue;
    ictx.clearRect(0, 0, 32, 32);
    const tileName = def.faces.side || def.faces.all || def.faces.top;
    const uv = uvMap[tileName];
    if (uv) {
      ictx.drawImage(canvas, uv.col * TILE_SIZE, uv.row * TILE_SIZE, TILE_SIZE, TILE_SIZE, 2, 2, 28, 28);
      if (def.faces.top && def.faces.top !== tileName) {
        const topUv = uvMap[def.faces.top];
        ictx.drawImage(canvas, topUv.col * TILE_SIZE, topUv.row * TILE_SIZE, TILE_SIZE, TILE_SIZE, 2, 2, 28, 8);
      }
      if (!def.cross && id !== BLOCK.TORCH && id !== BLOCK.LADDER && id !== BLOCK.DOOR_CLOSED) {
        ictx.strokeStyle = 'rgba(0,0,0,0.35)';
        ictx.lineWidth = 2;
        ictx.strokeRect(2, 2, 28, 28);
      }
    }
    icons[id] = iconCanvas.toDataURL();
  }

  for (const [idStr, def] of Object.entries(ITEM_DEFS)) {
    const id = Number(idStr);
    ictx.clearRect(0, 0, 32, 32);
    drawItemIcon(ictx, def);
    icons[id] = iconCanvas.toDataURL();
  }

  const crackTextures = [];
  for (let stage = 0; stage < 5; stage++) {
    const cc = document.createElement('canvas');
    cc.width = 16; cc.height = 16;
    const cctx = cc.getContext('2d');
    cctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    cctx.lineWidth = 1.2;
    const branches = 2 + stage * 2;
    for (let b = 0; b < branches; b++) {
      const ang = (b / branches) * Math.PI * 2 + stage * 0.4;
      const len = 3 + stage * 1.6;
      cctx.beginPath();
      cctx.moveTo(8, 8);
      cctx.lineTo(8 + Math.cos(ang) * len * 0.5, 8 + Math.sin(ang) * len * 0.5);
      cctx.lineTo(8 + Math.cos(ang + 0.3) * len, 8 + Math.sin(ang + 0.3) * len);
      cctx.stroke();
    }
    const ct = new THREE.CanvasTexture(cc);
    ct.magFilter = THREE.NearestFilter;
    ct.minFilter = THREE.NearestFilter;
    crackTextures.push(ct);
  }

  cachedAtlas = { texture, opaqueMaterial, transparentMaterial, foliageMaterial, waterMaterial, shaderUniforms, uvMap, icons, crackTextures };
  return cachedAtlas;
}

function drawItemIcon(ctx, def) {
  const c = def.color;
  const handle = '#8b5a2b';
  const r = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x * 2, y * 2, w * 2, h * 2); };

  switch (def.iconType) {
    case 'stick':
      for (let i = 0; i < 10; i++) r(3 + i, 12 - i, 2, 2, handle);
      break;
    case 'gem':
      r(6, 3, 4, 10, c); r(4, 5, 8, 6, c); r(5, 4, 2, 2, '#ffffff');
      break;
    case 'ingot':
      r(3, 6, 10, 5, c); r(4, 5, 8, 2, '#ffffff'); r(3, 10, 10, 1, 'rgba(0,0,0,0.25)');
      break;
    case 'apple':
      r(5, 5, 6, 7, '#ef4444'); r(4, 6, 8, 5, '#dc2626'); r(7, 3, 2, 2, '#65a30d'); r(6, 6, 2, 2, '#fca5a5');
      break;
    case 'meat':
      r(4, 5, 8, 6, c); r(5, 6, 6, 4, '#d97706'); r(6, 7, 3, 2, '#fde68a');
      break;
    case 'pickaxe':
      for (let i = 0; i < 8; i++) r(3 + i, 12 - i, 2, 2, handle);
      r(4, 2, 8, 2, c); r(11, 3, 2, 2, c); r(12, 5, 2, 4, c);
      break;
    case 'axe':
      for (let i = 0; i < 8; i++) r(3 + i, 12 - i, 2, 2, handle);
      r(7, 2, 5, 3, c); r(9, 4, 4, 4, c);
      break;
    case 'shovel':
      for (let i = 0; i < 7; i++) r(3 + i, 12 - i, 2, 2, handle);
      r(9, 2, 4, 4, c); r(10, 3, 3, 3, c);
      break;
    case 'sword':
      r(3, 12, 2, 2, handle); r(4, 11, 2, 2, handle);
      r(4, 9, 4, 2, '#52525b'); r(6, 10, 2, 2, '#52525b');
      for (let i = 0; i < 7; i++) r(6 + i, 9 - i, 2, 2, c);
      break;
    case 'bow':
      r(5, 2, 4, 2, c); r(9, 4, 2, 3, c); r(10, 7, 2, 3, c); r(9, 10, 2, 3, c); r(5, 13, 4, 2, c);
      for (let y = 3; y <= 13; y++) r(5, y, 1, 1, '#e2e8f0');
      break;
    case 'arrow':
      for (let i = 0; i < 9; i++) r(3 + i, 12 - i, 2, 2, handle);
      r(11, 2, 3, 3, '#cbd5e1'); r(2, 12, 3, 3, '#f8fafc');
      break;
  }
}

export function getFaceUV(blockId, faceDir) {
  const atlas = getTextureAtlas();
  const def = BLOCK_DEFS[blockId];
  if (!def || !def.faces) return atlas.uvMap.dirt;
  let key = def.faces.all;
  if (!key) {
    if (faceDir === 'top') key = def.faces.top;
    else if (faceDir === 'bottom') key = def.faces.bottom;
    else key = def.faces.side;
  }
  return atlas.uvMap[key] || atlas.uvMap.dirt;
}
