/**
 * Modular Character Customization, Armor/Weapon Loadout & Wardrobe Kitbasher
 * (`equipCharacter`, `generateWardrobeKit`, `EQUIPMENT_CATALOG`).
 *
 * Solves a core game-dev & 3D avatar bottleneck: equipping weapons, shields,
 * helmets, hats, capes, backpacks, and pauldrons onto any semantic `clayform/1`
 * character without floating meshes, manual `[x, y, z]` coordinates, or clipping —
 * and exporting ready-to-swap modular RPG wardrobe manifests + Godot/Unity scripts.
 *
 * Pure isomorphic TypeScript — zero `node:*` imports.
 */

import { buildScene } from './core/build.js';
import { compile } from './core/compile.js';
import type { Part, Scene } from './core/schema.js';
import { simplifyBuild } from './core/simplify.js';
import { exportGlb } from './export/gltf.js';
import { VERSION } from './version.js';

export type EquipmentSlot = 'head' | 'hand_r' | 'hand_l' | 'back' | 'shoulders' | 'waist';

export type BodyBuildPreset = 'balanced' | 'heroic' | 'stout' | 'agile';

export type EquipmentItemId =
	| 'iron_helm'
	| 'wizard_hat'
	| 'cyber_visor'
	| 'royal_crown'
	| 'knight_sword'
	| 'arcane_staff'
	| 'plasma_blade'
	| 'battle_hammer'
	| 'kite_shield'
	| 'buckler_shield'
	| 'lantern_offhand'
	| 'hero_cape'
	| 'adventurer_pack'
	| 'jetpack'
	| 'plate_pauldrons'
	| 'utility_belt';

export interface EquipmentDescriptor {
	id: EquipmentItemId;
	slot: EquipmentSlot;
	title: string;
	tags: string[];
	buildParts: (hostPartId: string, accentHex: string) => Part[];
}

export interface EquipCharacterOptions {
	items?: EquipmentItemId[];
	bodyBuild?: BodyBuildPreset;
	accentColor?: string;
	factionPalette?: Partial<Record<'primary' | 'metal' | 'trim' | 'cloth' | 'glow', string>>;
	ensureSockets?: boolean;
}

export interface EquipCharacterResult {
	scene: Scene;
	equipped: { itemId: EquipmentItemId; slot: EquipmentSlot; hostPart: string; partIds: string[] }[];
	sockets: string[];
	bodyBuild: BodyBuildPreset;
}

export interface WardrobeKitOptions {
	slug?: string;
	loadouts?: {
		name: string;
		items: EquipmentItemId[];
		bodyBuild?: BodyBuildPreset;
		accentColor?: string;
	}[];
	engine?: 'godot' | 'unity';
	resolution?: number;
}

export interface WardrobeLoadoutEntry {
	id: string;
	name: string;
	items: EquipmentItemId[];
	bodyBuild: BodyBuildPreset;
	glbFilename: string;
	sceneFilename: string;
	glb: Uint8Array;
	scene: Scene;
	triangles: number;
	sockets: string[];
}

export interface WardrobeKitResult {
	slug: string;
	loadouts: WardrobeLoadoutEntry[];
	manifest: {
		generator: string;
		slug: string;
		slots: EquipmentSlot[];
		loadouts: {
			id: string;
			name: string;
			items: EquipmentItemId[];
			bodyBuild: BodyBuildPreset;
			file: string;
			triangles: number;
			sockets: string[];
		}[];
	};
	engineScript: { filename: string; code: string };
}

export const EQUIPMENT_CATALOG: Record<EquipmentItemId, EquipmentDescriptor> = {
	iron_helm: {
		id: 'iron_helm',
		slot: 'head',
		title: 'Tempered Iron Greathelm',
		tags: ['medieval', 'armor', 'head'],
		buildParts: (host, accent) => [
			{
				id: 'eq_helm_dome',
				role: 'hat',
				shape: { type: 'sphere', radius: 0.165 },
				attach: { to: host, side: 'top', embed: 0.55 },
				scale: [1.05, 0.95, 1.08],
				separate: true,
				material: { color: '#7b8494', roughness: 0.34, metalness: 0.85, preset: { kind: 'metal' } }
			},
			{
				id: 'eq_helm_crest',
				role: 'hat',
				shape: { type: 'box', size: [0.036, 0.08, 0.24], rounding: 0.01 },
				attach: { to: 'eq_helm_dome', side: 'top', embed: 0.25 },
				separate: true,
				material: { color: accent, roughness: 0.55, metalness: 0.15 }
			}
		]
	},
	wizard_hat: {
		id: 'wizard_hat',
		slot: 'head',
		title: 'Pointed Arcane Brim Hat',
		tags: ['fantasy', 'magic', 'head'],
		buildParts: (host, accent) => [
			{
				id: 'eq_wiz_brim',
				role: 'hat',
				shape: { type: 'cylinder', radius: 0.26, height: 0.042 },
				attach: { to: host, side: 'top', embed: 0.2 },
				separate: true,
				material: { color: accent, roughness: 0.78, metalness: 0.05, preset: { kind: 'fabric' } }
			},
			{
				id: 'eq_wiz_cone',
				role: 'hat',
				shape: { type: 'cone', radius: 0.15, height: 0.34 },
				attach: { to: 'eq_wiz_brim', side: 'top', embed: 0.15 },
				rotation: [-8, 0, 0],
				separate: true,
				material: { color: accent, roughness: 0.78, metalness: 0.05 }
			}
		]
	},
	cyber_visor: {
		id: 'cyber_visor',
		slot: 'head',
		title: 'Emissive Cyber HUD Visor',
		tags: ['scifi', 'cyber', 'head'],
		buildParts: (host, accent) => [
			{
				id: 'eq_cyber_visor',
				role: 'prop',
				shape: { type: 'box', size: [0.24, 0.065, 0.08], rounding: 0.02 },
				attach: { to: host, side: 'front', offset: [0, 0.04], embed: 0.35 },
				separate: true,
				edges: 'sharp',
				material: { color: accent, roughness: 0.12, metalness: 0.2, emissive: accent, emissiveStrength: 1.8 }
			}
		]
	},
	royal_crown: {
		id: 'royal_crown',
		slot: 'head',
		title: 'Gilded Royal Crown',
		tags: ['fantasy', 'royal', 'head'],
		buildParts: (host, accent) => [
			{
				id: 'eq_crown_band',
				role: 'hat',
				shape: { type: 'torus', radius: 0.135, tube: 0.028 },
				attach: { to: host, side: 'top', embed: 0.25 },
				rotation: [90, 0, 0],
				separate: true,
				material: { color: '#eab308', roughness: 0.24, metalness: 0.92 }
			},
			{
				id: 'eq_crown_gem',
				role: 'prop',
				shape: { type: 'sphere', radius: 0.032 },
				attach: { to: 'eq_crown_band', side: 'front', embed: 0.2 },
				separate: true,
				material: { color: accent, roughness: 0.1, metalness: 0.1, emissive: accent, emissiveStrength: 0.8 }
			}
		]
	},
	knight_sword: {
		id: 'knight_sword',
		slot: 'hand_r',
		title: 'Broad Steel Longsword',
		tags: ['medieval', 'weapon', 'melee'],
		buildParts: (host, accent) => [
			{
				id: 'eq_sword_hilt',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.028, height: 0.16 },
				attach: { to: host, side: 'front', embed: 0.35 },
				rotation: [75, 0, 0],
				separate: true,
				material: { color: '#5c4033', roughness: 0.72, metalness: 0.1 }
			},
			{
				id: 'eq_sword_guard',
				role: 'prop',
				shape: { type: 'box', size: [0.18, 0.036, 0.048], rounding: 0.008 },
				attach: { to: 'eq_sword_hilt', side: 'front', embed: 0.15 },
				separate: true,
				edges: 'sharp',
				material: { color: accent, roughness: 0.3, metalness: 0.88 }
			},
			{
				id: 'eq_sword_blade',
				role: 'prop',
				shape: { type: 'box', size: [0.065, 0.034, 0.56], rounding: 0.005 },
				attach: { to: 'eq_sword_guard', side: 'front', embed: 0.1 },
				separate: true,
				edges: 'sharp',
				material: { color: '#dce3ec', roughness: 0.2, metalness: 0.94, preset: { kind: 'metal' } }
			}
		]
	},
	arcane_staff: {
		id: 'arcane_staff',
		slot: 'hand_r',
		title: 'Crystal-Tipped Arcane Staff',
		tags: ['fantasy', 'magic', 'weapon'],
		buildParts: (host, accent) => [
			{
				id: 'eq_staff_shaft',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.024, height: 1.05 },
				attach: { to: host, side: 'front', embed: 0.45 },
				separate: true,
				material: { color: '#6b4423', roughness: 0.78, metalness: 0.05, preset: { kind: 'wood' } }
			},
			{
				id: 'eq_staff_orb',
				role: 'prop',
				shape: { type: 'sphere', radius: 0.075 },
				attach: { to: 'eq_staff_shaft', side: 'top', embed: 0.15 },
				separate: true,
				material: { color: accent, roughness: 0.12, metalness: 0.1, emissive: accent, emissiveStrength: 2.0 }
			}
		]
	},
	plasma_blade: {
		id: 'plasma_blade',
		slot: 'hand_r',
		title: 'High-Energy Plasma Saber',
		tags: ['scifi', 'cyber', 'weapon'],
		buildParts: (host, accent) => [
			{
				id: 'eq_plasma_grip',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.024, height: 0.18 },
				attach: { to: host, side: 'front', embed: 0.35 },
				rotation: [78, 0, 0],
				separate: true,
				material: { color: '#334155', roughness: 0.32, metalness: 0.85 }
			},
			{
				id: 'eq_plasma_core',
				role: 'prop',
				shape: { type: 'capsule', radius: 0.02, length: 0.58 },
				attach: { to: 'eq_plasma_grip', side: 'front', embed: 0.1 },
				rotation: [90, 0, 0],
				separate: true,
				material: { color: accent, roughness: 0.08, metalness: 0.05, emissive: accent, emissiveStrength: 2.8 }
			}
		]
	},
	battle_hammer: {
		id: 'battle_hammer',
		slot: 'hand_r',
		title: 'Forged Dwarven Warhammer',
		tags: ['medieval', 'weapon', 'heavy'],
		buildParts: (host, accent) => [
			{
				id: 'eq_hammer_haft',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.024, height: 0.68 },
				attach: { to: host, side: 'front', embed: 0.35 },
				rotation: [65, 0, 0],
				separate: true,
				material: { color: '#5b3a29', roughness: 0.75, metalness: 0.08, preset: { kind: 'wood' } }
			},
			{
				id: 'eq_hammer_head',
				role: 'prop',
				shape: { type: 'box', size: [0.22, 0.13, 0.13], rounding: 0.016 },
				attach: { to: 'eq_hammer_haft', side: 'top', embed: 0.35 },
				separate: true,
				edges: 'sharp',
				material: { color: accent, roughness: 0.36, metalness: 0.86, preset: { kind: 'metal' } }
			}
		]
	},
	kite_shield: {
		id: 'kite_shield',
		slot: 'hand_l',
		title: 'Heraldic Kite Shield',
		tags: ['medieval', 'armor', 'shield'],
		buildParts: (host, accent) => [
			{
				id: 'eq_kite_shield',
				role: 'prop',
				shape: { type: 'box', size: [0.055, 0.46, 0.32], rounding: 0.022 },
				attach: { to: host, side: 'left', embed: 0.2 },
				separate: true,
				edges: 'sharp',
				material: { color: accent, roughness: 0.42, metalness: 0.55 }
			},
			{
				id: 'eq_kite_boss',
				role: 'prop',
				shape: { type: 'sphere', radius: 0.06 },
				attach: { to: 'eq_kite_shield', side: 'left', embed: 0.5 },
				separate: true,
				material: { color: '#cbd5e1', roughness: 0.25, metalness: 0.92 }
			}
		]
	},
	buckler_shield: {
		id: 'buckler_shield',
		slot: 'hand_l',
		title: 'Round Iron Buckler',
		tags: ['medieval', 'shield'],
		buildParts: (host, accent) => [
			{
				id: 'eq_buckler',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.19, height: 0.045 },
				attach: { to: host, side: 'left', embed: 0.2 },
				rotation: [0, 0, 90],
				separate: true,
				material: { color: accent, roughness: 0.34, metalness: 0.82, preset: { kind: 'metal' } }
			}
		]
	},
	lantern_offhand: {
		id: 'lantern_offhand',
		slot: 'hand_l',
		title: 'Warm Dungeon Lantern',
		tags: ['fantasy', 'light', 'offhand'],
		buildParts: (host, accent) => [
			{
				id: 'eq_lantern_cage',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.065, height: 0.16 },
				attach: { to: host, side: 'bottom', embed: 0.15 },
				separate: true,
				material: { color: '#334155', roughness: 0.45, metalness: 0.78 }
			},
			{
				id: 'eq_lantern_flame',
				role: 'prop',
				shape: { type: 'sphere', radius: 0.042 },
				attach: { to: 'eq_lantern_cage', side: 'front', embed: 0.6 },
				separate: true,
				material: { color: accent, roughness: 0.2, metalness: 0.0, emissive: '#f59e0b', emissiveStrength: 2.2 }
			}
		]
	},
	hero_cape: {
		id: 'hero_cape',
		slot: 'back',
		title: 'Draped Collision Cloth Cape',
		tags: ['fantasy', 'cloth', 'back'],
		buildParts: (host, accent) => [
			{
				id: 'eq_hero_cape',
				role: 'cape',
				shape: {
					type: 'sheet',
					size: [0.38, 0.66],
					thickness: 0.022
				},
				attach: { to: host, side: 'back', offset: [0, 0.12], embed: 0.15 },
				rotation: [-10, 0, 0],
				separate: true,
				cloth: { pin: 'top', wind: 4.5, collide: true, gravity: 0.05 },
				material: { color: accent, roughness: 0.82, metalness: 0.04, preset: { kind: 'fabric' } }
			}
		]
	},
	adventurer_pack: {
		id: 'adventurer_pack',
		slot: 'back',
		title: 'Leather Explorer Backpack',
		tags: ['adventure', 'prop', 'back'],
		buildParts: (host, accent) => [
			{
				id: 'eq_pack_main',
				role: 'prop',
				shape: { type: 'box', size: [0.28, 0.32, 0.16], rounding: 0.04 },
				attach: { to: host, side: 'back', embed: 0.22 },
				separate: true,
				material: { color: '#7c4a27', roughness: 0.74, metalness: 0.06, preset: { kind: 'leather' } }
			},
			{
				id: 'eq_pack_bedroll',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.055, height: 0.28 },
				attach: { to: 'eq_pack_main', side: 'top', embed: 0.2 },
				rotation: [0, 0, 90],
				separate: true,
				material: { color: accent, roughness: 0.82, metalness: 0.04 }
			}
		]
	},
	jetpack: {
		id: 'jetpack',
		slot: 'back',
		title: 'Twin-Thruster Sci-Fi Jetpack',
		tags: ['scifi', 'back'],
		buildParts: (host, accent) => [
			{
				id: 'eq_jetpack_core',
				role: 'prop',
				shape: { type: 'box', size: [0.26, 0.28, 0.13], rounding: 0.03 },
				attach: { to: host, side: 'back', embed: 0.22 },
				separate: true,
				edges: 'sharp',
				material: { color: '#475569', roughness: 0.3, metalness: 0.84 }
			},
			{
				id: 'eq_jetpack_glow',
				role: 'prop',
				shape: { type: 'cylinder', radius: 0.048, height: 0.05 },
				attach: { to: 'eq_jetpack_core', side: 'bottom', offset: [0.07, 0], embed: 0.2 },
				separate: true,
				material: { color: accent, roughness: 0.15, metalness: 0.1, emissive: accent, emissiveStrength: 2.4 }
			}
		]
	},
	plate_pauldrons: {
		id: 'plate_pauldrons',
		slot: 'shoulders',
		title: 'Mirrored Steel Shoulder Pauldrons',
		tags: ['medieval', 'armor', 'shoulders'],
		buildParts: (host, accent) => [
			{
				id: 'eq_pauldron',
				role: 'prop',
				shape: { type: 'sphere', radius: 0.105 },
				attach: { to: host, side: 'left', offset: [0, 0.18], embed: 0.35 },
				scale: [1.15, 0.78, 1.05],
				mirror: true,
				separate: true,
				material: { color: accent, roughness: 0.3, metalness: 0.86, preset: { kind: 'metal' } }
			}
		]
	},
	utility_belt: {
		id: 'utility_belt',
		slot: 'waist',
		title: 'Tactical Pouch Utility Belt',
		tags: ['armor', 'waist'],
		buildParts: (host, accent) => [
			{
				id: 'eq_belt_ring',
				role: 'prop',
				shape: { type: 'torus', radius: 0.175, tube: 0.028 },
				attach: { to: host, side: 'bottom', offset: [0, 0.08], embed: 0.45 },
				rotation: [90, 0, 0],
				separate: true,
				material: { color: '#4a321f', roughness: 0.68, metalness: 0.12 }
			},
			{
				id: 'eq_belt_buckle',
				role: 'prop',
				shape: { type: 'box', size: [0.07, 0.055, 0.03], rounding: 0.008 },
				attach: { to: 'eq_belt_ring', side: 'front', embed: 0.3 },
				separate: true,
				material: { color: accent, roughness: 0.25, metalness: 0.9 }
			}
		]
	}
};

function findHostPartForSlot(scene: Scene, slot: EquipmentSlot): string {
	const parts = scene.parts.filter((p) => p.op !== 'carve' && !p.hidden);
	const byIdOrRole = (patterns: RegExp[]): Part | undefined => {
		for (const re of patterns) {
			const hit = parts.find((p) => re.test(p.id) || (p.role && re.test(p.role)));
			if (hit) return hit;
		}
		return undefined;
	};

	switch (slot) {
		case 'head': {
			return byIdOrRole([/^head$/i, /head|skull|face|helm/i, /^body$|^torso$/i])?.id ?? parts[0]?.id ?? 'body';
		}
		case 'hand_r': {
			const rightHand = parts.find((p) => /hand_r|arm_r|forearm_r|wrist_r/i.test(p.id));
			if (rightHand) return rightHand.id;
			// Non-mirrored or base arm/hand
			const anyHand = byIdOrRole([/hand|fist|paw/i, /forearm|arm/i, /body|torso/i]);
			return anyHand?.id ?? parts[0]?.id ?? 'body';
		}
		case 'hand_l': {
			const leftHand = parts.find((p) => /hand_l|arm_l|forearm_l/i.test(p.id));
			if (leftHand) return leftHand.id;
			const anyHand = byIdOrRole([/hand|arm/i, /body|torso/i]);
			return anyHand?.id ?? parts[0]?.id ?? 'body';
		}
		case 'back':
		case 'shoulders':
		case 'waist': {
			return byIdOrRole([/^torso$|^chest$|^body$/i, /torso|chest|body|hull/i])?.id ?? parts[0]?.id ?? 'body';
		}
	}
}

function applyBodyBuildPreset(scene: Scene, preset: BodyBuildPreset): void {
	if (preset === 'balanced') return;
	for (const p of scene.parts) {
		const isTorso = p.role === 'body' || /torso|body|chest/i.test(p.id);
		const isHead = p.role === 'head' || /head/i.test(p.id);
		const isLimb = p.role === 'leg' || p.role === 'arm' || /leg|arm/i.test(p.id);

		const curScale: [number, number, number] =
			typeof p.scale === 'number'
				? [p.scale, p.scale, p.scale]
				: Array.isArray(p.scale)
					? [...p.scale]
					: [1, 1, 1];

		if (preset === 'heroic') {
			if (isTorso) p.scale = [Number((curScale[0] * 1.16).toFixed(3)), Number((curScale[1] * 1.06).toFixed(3)), Number((curScale[2] * 1.1).toFixed(3))];
			else if (isLimb) p.scale = [Number((curScale[0] * 1.08).toFixed(3)), Number((curScale[1] * 1.05).toFixed(3)), Number((curScale[2] * 1.08).toFixed(3))];
		} else if (preset === 'stout') {
			if (isTorso) p.scale = [Number((curScale[0] * 1.24).toFixed(3)), Number((curScale[1] * 0.88).toFixed(3)), Number((curScale[2] * 1.22).toFixed(3))];
			else if (isLimb) p.scale = [Number((curScale[0] * 1.15).toFixed(3)), Number((curScale[1] * 0.84).toFixed(3)), Number((curScale[2] * 1.15).toFixed(3))];
		} else if (preset === 'agile') {
			if (isTorso) p.scale = [Number((curScale[0] * 0.9).toFixed(3)), Number((curScale[1] * 1.08).toFixed(3)), Number((curScale[2] * 0.92).toFixed(3))];
			else if (isLimb) p.scale = [Number((curScale[0] * 0.92).toFixed(3)), Number((curScale[1] * 1.12).toFixed(3)), Number((curScale[2] * 0.92).toFixed(3))];
			else if (isHead) p.scale = [Number((curScale[0] * 0.96).toFixed(3)), Number((curScale[1] * 0.96).toFixed(3)), Number((curScale[2] * 0.96).toFixed(3))];
		}
	}
}

/**
 * Equip modular armor, headgear, weapons, shields, and back gear onto any `clayform/1` character
 * scene, automatically resolving semantic host anchors and tagging engine `SOCKET_*` nodes.
 */
export function equipCharacter(baseScene: Scene, opts: EquipCharacterOptions = {}): EquipCharacterResult {
	const next: Scene = JSON.parse(JSON.stringify(baseScene));
	const bodyBuild = opts.bodyBuild ?? 'balanced';
	const accent = opts.accentColor ?? '#1c3f94';
	applyBodyBuildPreset(next, bodyBuild);

	if (opts.factionPalette && next.palette) {
		if (opts.factionPalette.primary) {
			for (const k of Object.keys(next.palette)) {
				if (/shirt|tunic|armor|coat|primary|cloth/i.test(k)) {
					next.palette[k] = opts.factionPalette.primary;
				}
			}
		}
		if (opts.factionPalette.metal) {
			for (const k of Object.keys(next.palette)) {
				if (/steel|iron|metal|plate/i.test(k)) {
					next.palette[k] = opts.factionPalette.metal;
				}
			}
		}
	}

	const existingIds = new Set(next.parts.map((p) => p.id));
	const equipped: EquipCharacterResult['equipped'] = [];

	// Ensure standard runtime sockets on core anatomical parts when requested (default true)
	if (opts.ensureSockets !== false) {
		const headId = findHostPartForSlot(next, 'head');
		const torsoId = findHostPartForSlot(next, 'back');
		const handId = findHostPartForSlot(next, 'hand_r');
		for (const p of next.parts) {
			if (p.id === headId && !p.socket) p.socket = 'head';
			else if (p.id === torsoId && !p.socket) p.socket = 'back';
			else if (p.id === handId && !p.socket) p.socket = 'hand_r';
		}
	}

	for (const itemId of opts.items ?? []) {
		const desc = EQUIPMENT_CATALOG[itemId];
		if (!desc) continue;
		const hostPart = findHostPartForSlot(next, desc.slot);
		const rawParts = desc.buildParts(hostPart, accent);

		// Deduplicate IDs if an item or slot is equipped onto a complex template
		const idMap = new Map<string, string>();
		for (const rp of rawParts) {
			let candidate = rp.id;
			let n = 2;
			while (existingIds.has(candidate)) {
				candidate = `${rp.id}_${n++}`;
			}
			idMap.set(rp.id, candidate);
			existingIds.add(candidate);
		}

		const finalPartIds: string[] = [];
		for (const rp of rawParts) {
			const mappedId = idMap.get(rp.id)!;
			const cloned: Part = JSON.parse(JSON.stringify(rp));
			cloned.id = mappedId;
			if (cloned.attach && idMap.has(cloned.attach.to)) {
				cloned.attach.to = idMap.get(cloned.attach.to)!;
			}
			if (cloned.parent && idMap.has(cloned.parent)) {
				cloned.parent = idMap.get(cloned.parent)!;
			}
			next.parts.push(cloned);
			finalPartIds.push(mappedId);
		}

		equipped.push({
			itemId,
			slot: desc.slot,
			hostPart,
			partIds: finalPartIds
		});
	}

	// Verify scene compiles cleanly and collect active sockets
	const compiled = compile(next);
	const sockets = compiled.prims.filter((pr) => pr.part.socket).map((pr) => `SOCKET_${pr.part.socket}`);

	return {
		scene: next,
		equipped,
		sockets: [...new Set(sockets)],
		bodyBuild
	};
}

/**
 * Generate a multi-loadout RPG / Roguelike Character Wardrobe Kit (`.glb` per class loadout +
 * `wardrobe.json` manifest + Godot 4 `.gd` or Unity `.cs` runtime loadout switcher).
 */
export async function generateWardrobeKit(
	baseScene: Scene,
	opts: WardrobeKitOptions = {}
): Promise<WardrobeKitResult> {
	const slug = (opts.slug ?? baseScene.name ?? 'hero')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_|_$/g, '') || 'hero';
	const engine = opts.engine ?? 'godot';
	const resolution = opts.resolution ?? 46;

	const specs = opts.loadouts ?? [
		{
			name: 'Vanguard Knight',
			items: ['iron_helm', 'knight_sword', 'kite_shield', 'plate_pauldrons'] as EquipmentItemId[],
			bodyBuild: 'heroic' as BodyBuildPreset,
			accentColor: '#1d4ed8'
		},
		{
			name: 'Arcane Battlemage',
			items: ['wizard_hat', 'arcane_staff', 'lantern_offhand', 'hero_cape'] as EquipmentItemId[],
			bodyBuild: 'balanced' as BodyBuildPreset,
			accentColor: '#7c3aed'
		},
		{
			name: 'Cyber Vanguard',
			items: ['cyber_visor', 'plasma_blade', 'jetpack', 'utility_belt'] as EquipmentItemId[],
			bodyBuild: 'agile' as BodyBuildPreset,
			accentColor: '#0ea5e9'
		}
	];

	const loadouts: WardrobeLoadoutEntry[] = [];
	for (const spec of specs) {
		const id = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
		const eq = equipCharacter(baseScene, {
			items: spec.items,
			bodyBuild: spec.bodyBuild ?? 'balanced',
			accentColor: spec.accentColor ?? '#1c3f94'
		});
		eq.scene.name = `${baseScene.name} — ${spec.name}`;
		const built = await simplifyBuild(buildScene(eq.scene, { resolution }));
		const exported = exportGlb(built, { rig: true, collision: 'hull', naming: engine });
		loadouts.push({
			id,
			name: spec.name,
			items: spec.items,
			bodyBuild: eq.bodyBuild,
			glbFilename: `${slug}_${id}.glb`,
			sceneFilename: `${slug}_${id}.clay.json`,
			glb: exported.glb,
			scene: eq.scene,
			triangles: exported.stats.triangles,
			sockets: eq.sockets
		});
	}

	const manifest: WardrobeKitResult['manifest'] = {
		generator: `Clayform v${VERSION}`,
		slug,
		slots: ['head', 'hand_r', 'hand_l', 'back', 'shoulders', 'waist'],
		loadouts: loadouts.map((l) => ({
			id: l.id,
			name: l.name,
			items: l.items,
			bodyBuild: l.bodyBuild,
			file: l.glbFilename,
			triangles: l.triangles,
			sockets: l.sockets
		}))
	};

	const pascal = slug.replace(/(^|_)([a-z])/g, (_, __, c: string) => c.toUpperCase());
	const engineScript =
		engine === 'godot'
			? {
					filename: `${slug}_wardrobe.gd`,
					code: `extends Node3D
class_name ${pascal}Wardrobe
## Generated by Clayform v${VERSION} — switches modular character loadouts & attaches items to SOCKET_* nodes.

const LOADOUTS := {
${loadouts.map((l) => `\t"${l.id}": "res://${l.glbFilename}"`).join(',\n')}
}

var current_instance: Node3D = null

func apply_loadout(loadout_id: String) -> Node3D:
	if not LOADOUTS.has(loadout_id):
		push_warning("Unknown Clayform loadout: " + loadout_id)
		return current_instance
	if current_instance:
		current_instance.queue_free()
	var packed: PackedScene = load(LOADOUTS[loadout_id])
	if packed:
		current_instance = packed.instantiate()
		add_child(current_instance)
	return current_instance

func attach_to_socket(socket_name: String, item: Node3D) -> bool:
	if not current_instance:
		return false
	var target := current_instance.find_child("SOCKET_" + socket_name, true, false)
	if target:
		target.add_child(item)
		item.transform = Transform3D.IDENTITY
		return true
	return false
`
				}
			: {
					filename: `${pascal}Wardrobe.cs`,
					code: `using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Generated by Clayform v${VERSION} — runtime modular character loadout & SOCKET_* attachment controller.
/// </summary>
public class ${pascal}Wardrobe : MonoBehaviour
{
    [System.Serializable]
    public struct LoadoutPrefab
    {
        public string id;
        public GameObject prefab;
    }

    public List<LoadoutPrefab> loadouts = new List<LoadoutPrefab>();
    private GameObject _activeInstance;

    public GameObject ApplyLoadout(string id)
    {
        foreach (var entry in loadouts)
        {
            if (entry.id == id && entry.prefab != null)
            {
                if (_activeInstance != null) Destroy(_activeInstance);
                _activeInstance = Instantiate(entry.prefab, transform);
                return _activeInstance;
            }
        }
        return _activeInstance;
    }

    public bool AttachToSocket(string socketName, Transform item)
    {
        if (_activeInstance == null) return false;
        var target = FindDeepChild(_activeInstance.transform, "SOCKET_" + socketName);
        if (target == null) return false;
        item.SetParent(target, false);
        item.localPosition = Vector3.zero;
        item.localRotation = Quaternion.identity;
        return true;
    }

    private static Transform FindDeepChild(Transform parent, string exactName)
    {
        foreach (Transform child in parent)
        {
            if (child.name == exactName) return child;
            var hit = FindDeepChild(child, exactName);
            if (hit != null) return hit;
        }
        return null;
    }
}
`
				};

	return {
		slug,
		loadouts,
		manifest,
		engineScript
	};
}
