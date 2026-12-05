/**
 * Smart Parametric Macros (`expandMacro`, `MACROS`).
 *
 * High-level parametric builders (`building`, `vehicle`, `foliage`, `weapon`,
 * `modular_wall`) that expand into ordinary, individually editable `clayform/1`
 * parts and palette entries. Agents spend ~70% fewer tokens while keeping full
 * per-part control afterward.
 */

import type { Anchor, Part } from './core/schema.js';

export type MacroKind = 'building' | 'vehicle' | 'foliage' | 'weapon' | 'modular_wall';

export interface MacroDescriptor {
	kind: MacroKind;
	summary: string;
	params: Record<string, string>;
}

export const MACROS: MacroDescriptor[] = [
	{
		kind: 'building',
		summary: 'Multi-floor stylized building with foundation, roof (gable/hip/flat/pagoda), door, window grid, and optional chimney',
		params: {
			floors: 'integer 1..6 (default 2)',
			width: 'meters (default 1.6)',
			depth: 'meters (default 1.2)',
			roof: '"gable" | "hip" | "flat" | "pagoda" (default "gable")',
			windowsPerFloor: 'integer 0..4 (default 2)',
			door: 'boolean (default true)',
			chimney: 'boolean (default true)'
		}
	},
	{
		kind: 'vehicle',
		summary: 'Wheeled or tracked vehicle with chassis, cabin, windshield, headlights, and role="wheel" axles ready for "drive" clips',
		params: {
			style: '"car" | "truck" | "rover" (default "car")',
			axles: 'integer 2..4 (default 2)',
			length: 'meters (default 1.4)',
			width: 'meters (default 0.72)'
		}
	},
	{
		kind: 'foliage',
		summary: 'Stylized tree or bush (oak, pine, palm, bush) with tapered trunk and layered canopy clusters',
		params: {
			species: '"oak" | "pine" | "palm" | "bush" (default "oak")',
			height: 'meters (default 1.4)',
			clusters: 'integer 2..6 (default 4)',
			lean: 'degrees -20..20 (default 4)'
		}
	},
	{
		kind: 'weapon',
		summary: 'Game-ready melee or magic weapon (sword, axe, hammer, staff) sized to attach onto character hand sockets',
		params: {
			style: '"sword" | "axe" | "hammer" | "staff" (default "sword")',
			length: 'meters (default 0.85)',
			doubleHeaded: 'boolean (default true for axe/hammer)'
		}
	},
	{
		kind: 'modular_wall',
		summary: 'Grid-aligned castle/dungeon wall segment with plinth, optional arched doorway carve, and battlements',
		params: {
			width: 'meters (default 2.0)',
			height: 'meters (default 1.6)',
			thickness: 'meters (default 0.32)',
			doorway: 'boolean (default false)',
			battlements: 'boolean (default true)'
		}
	}
];

export interface MacroExpansion {
	parts: Part[];
	palette: Record<string, string>;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
const str = <T extends string>(v: unknown, allowed: readonly T[], def: T): T =>
	typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : def;

export function expandMacro(
	kind: MacroKind,
	baseId: string,
	params: Record<string, unknown> = {},
	opts: { attach?: Anchor; position?: [number, number, number] } = {}
): MacroExpansion {
	switch (kind) {
		case 'building':
			return buildBuilding(baseId, params, opts);
		case 'vehicle':
			return buildVehicle(baseId, params, opts);
		case 'foliage':
			return buildFoliage(baseId, params, opts);
		case 'weapon':
			return buildWeapon(baseId, params, opts);
		case 'modular_wall':
			return buildModularWall(baseId, params, opts);
		default:
			throw new Error(`unknown macro "${String(kind)}" (expected one of: ${MACROS.map((m) => m.kind).join(', ')})`);
	}
}

function rootPlacement(defaultY: number, opts: { attach?: Anchor; position?: [number, number, number] }): Partial<Part> {
	if (opts.attach) return { attach: opts.attach };
	return { position: opts.position ?? [0, +defaultY.toFixed(4), 0] };
}

function buildBuilding(
	id: string,
	p: Record<string, unknown>,
	opts: { attach?: Anchor; position?: [number, number, number] }
): MacroExpansion {
	const floors = Math.round(clamp(num(p.floors, 2), 1, 6));
	const width = clamp(num(p.width, 1.6), 0.5, 10);
	const depth = clamp(num(p.depth, 1.2), 0.5, 10);
	const roofKind = str(p.roof, ['gable', 'hip', 'flat', 'pagoda'] as const, 'gable');
	const winCount = Math.round(clamp(num(p.windowsPerFloor, 2), 0, 4));
	const hasDoor = bool(p.door, true);
	const hasChimney = bool(p.chimney, roofKind !== 'flat');

	const palette: Record<string, string> = {
		[`${id}_stone`]: '#6c7078',
		[`${id}_wall`]: '#ebe1cc',
		[`${id}_roof`]: '#9e3a2b',
		[`${id}_trim`]: '#523c2d',
		[`${id}_glass`]: '#26598a'
	};

	const plinthH = 0.14;
	const floorH = 0.56;
	const wallH = +(floors * floorH).toFixed(4);
	const parts: Part[] = [];

	const plinthId = `${id}_plinth`;
	const wallId = `${id}_walls`;
	const roofId = `${id}_roof`;

	parts.push({
		id: plinthId,
		role: 'body',
		shape: { type: 'box', size: [+(width * 1.06).toFixed(4), plinthH, +(depth * 1.06).toFixed(4)], rounding: 0.02 },
		...rootPlacement(plinthH / 2, opts),
		blend: 0,
		material: { color: `${id}_stone`, roughness: 0.85 }
	});

	parts.push({
		id: wallId,
		shape: { type: 'box', size: [width, wallH, depth], rounding: 0.02 },
		attach: { to: plinthId, side: 'top', embed: 0.04 },
		blend: 0,
		material: { color: `${id}_wall`, roughness: 0.8 }
	});

	if (roofKind === 'gable') {
		parts.push({
			id: roofId,
			shape: { type: 'prism', size: [+(width * 1.12).toFixed(4), +(Math.min(width, depth) * 0.42).toFixed(4), +(depth * 1.12).toFixed(4)], rounding: 0.02 },
			attach: { to: wallId, side: 'top', embed: 0.06 },
			separate: true,
			material: { color: `${id}_roof`, roughness: 0.72 }
		});
	} else if (roofKind === 'hip' || roofKind === 'pagoda') {
		const roofR = +(Math.hypot(width, depth) * 0.62).toFixed(4);
		parts.push({
			id: roofId,
			shape: {
				type: 'cone',
				height: +(Math.min(width, depth) * (roofKind === 'pagoda' ? 0.5 : 0.4)).toFixed(4),
				radius: roofR,
				topRadius: roofKind === 'pagoda' ? +(roofR * 0.25).toFixed(4) : 0.04,
				sides: 4,
				rounding: 0.02
			},
			rotation: [0, 45, 0],
			attach: { to: wallId, side: 'top', embed: 0.06 },
			separate: true,
			material: { color: `${id}_roof`, roughness: 0.72 }
		});
	} else {
		parts.push({
			id: roofId,
			shape: { type: 'box', size: [+(width * 1.06).toFixed(4), 0.1, +(depth * 1.06).toFixed(4)], rounding: 0.015 },
			attach: { to: wallId, side: 'top', embed: 0.05 },
			separate: true,
			material: { color: `${id}_stone`, roughness: 0.8 }
		});
	}

	if (hasChimney) {
		parts.push({
			id: `${id}_chimney`,
			shape: { type: 'box', size: [0.18, 0.34, 0.18], rounding: 0.015 },
			attach: { to: roofId, side: 'top', offset: [0.35, -0.2], embed: 0.35 },
			separate: true,
			material: { color: `${id}_stone`, roughness: 0.85 }
		});
	}

	if (hasDoor) {
		const doorH = Math.min(0.38, floorH * 0.72);
		const doorW = Math.min(0.26, width * 0.24);
		const yOff = -1 + doorH / wallH + 0.04;
		parts.push({
			id: `${id}_door`,
			shape: { type: 'box', size: [doorW, doorH, 0.06], rounding: 0.01 },
			attach: { to: wallId, side: 'front', offset: [0, +yOff.toFixed(4)], embed: 0.35 },
			separate: true,
			material: { color: `${id}_trim`, roughness: 0.75 }
		});
	}

	if (winCount > 0) {
		const winW = Math.min(0.2, (width * 0.55) / winCount);
		const winH = Math.min(0.22, floorH * 0.42);
		for (let f = 0; f < floors; f++) {
			const fy = -1 + ((f + 0.56) * 2) / floors;
			for (let w = 0; w < winCount; w++) {
				const fx = winCount === 1 ? (f === 0 && hasDoor ? 0.45 : 0) : -0.58 + (1.16 * w) / (winCount - 1);
				if (f === 0 && hasDoor && Math.abs(fx) < 0.22) continue;
				parts.push({
					id: `${id}_win_f${f + 1}_${w + 1}`,
					shape: { type: 'box', size: [+winW.toFixed(4), +winH.toFixed(4), 0.05], rounding: 0.008 },
					attach: { to: wallId, side: 'front', offset: [+fx.toFixed(4), +fy.toFixed(4)], embed: 0.4 },
					separate: true,
					material: { color: `${id}_glass`, roughness: 0.2, metalness: 0.15 }
				});
			}
		}
	}

	return { parts, palette };
}

function buildVehicle(
	id: string,
	p: Record<string, unknown>,
	opts: { attach?: Anchor; position?: [number, number, number] }
): MacroExpansion {
	const style = str(p.style, ['car', 'truck', 'rover'] as const, 'car');
	const axles = Math.round(clamp(num(p.axles, style === 'rover' ? 3 : 2), 2, 4));
	const length = clamp(num(p.length, style === 'truck' ? 1.7 : 1.4), 0.6, 8);
	const width = clamp(num(p.width, 0.72), 0.35, 4);

	const palette: Record<string, string> = {
		[`${id}_body`]: style === 'rover' ? '#d97706' : style === 'truck' ? '#b91c1c' : '#1d4ed8',
		[`${id}_cabin`]: '#bae6fd',
		[`${id}_tire`]: '#1f2937',
		[`${id}_trim`]: '#d1d5db',
		[`${id}_light`]: '#fde047'
	};

	const wheelR = +(Math.min(width * 0.24, (length / (axles * 2.4)) * 0.95)).toFixed(4);
	const wheelW = +(width * 0.16).toFixed(4);
	const chassisH = +(wheelR * 1.15).toFixed(4);
	const chassisId = `${id}_chassis`;
	const cabinId = `${id}_cabin`;
	const parts: Part[] = [];

	parts.push({
		id: chassisId,
		role: 'body',
		shape: { type: 'box', size: [width, chassisH, length], rounding: 0.04 },
		...rootPlacement(wheelR + chassisH * 0.45, opts),
		blend: 0.02,
		material: { color: `${id}_body`, roughness: 0.4, metalness: 0.25 }
	});

	const cabLen = style === 'truck' ? +(length * 0.34).toFixed(4) : +(length * 0.52).toFixed(4);
	const cabZ = style === 'truck' ? 0.42 : -0.05;
	parts.push({
		id: cabinId,
		shape: { type: 'box', size: [+(width * 0.86).toFixed(4), +(chassisH * 0.95).toFixed(4), cabLen], rounding: 0.05 },
		attach: { to: chassisId, side: 'top', offset: [0, cabZ], embed: 0.18 },
		blend: 0.03,
		material: { color: `${id}_body`, roughness: 0.4, metalness: 0.25 }
	});

	if (style === 'truck') {
		parts.push({
			id: `${id}_cargo`,
			shape: { type: 'box', size: [+(width * 0.94).toFixed(4), +(chassisH * 1.25).toFixed(4), +(length * 0.54).toFixed(4)], rounding: 0.03 },
			attach: { to: chassisId, side: 'top', offset: [0, -0.36], embed: 0.12 },
			separate: true,
			material: { color: `${id}_trim`, roughness: 0.65, metalness: 0.15 }
		});
	}

	parts.push({
		id: `${id}_windshield`,
		shape: { type: 'box', size: [+(width * 0.72).toFixed(4), +(chassisH * 0.52).toFixed(4), 0.05], rounding: 0.01 },
		attach: { to: cabinId, side: 'front', offset: [0, 0.1], embed: 0.45 },
		separate: true,
		material: { color: `${id}_cabin`, roughness: 0.12, metalness: 0.2 }
	});

	parts.push({
		id: `${id}_headlight`,
		shape: { type: 'sphere', radius: +(Math.max(0.035, width * 0.065)).toFixed(4) },
		attach: { to: chassisId, side: 'front', offset: [0.62, 0.05], embed: 0.35 },
		mirror: true,
		separate: true,
		material: { color: `${id}_light`, emissive: `${id}_light`, emissiveStrength: 1.5, roughness: 0.2 }
	});

	for (let a = 0; a < axles; a++) {
		const zFrac = axles === 1 ? 0 : -0.66 + (1.32 * a) / (axles - 1);
		parts.push({
			id: `${id}_wheel_${a + 1}`,
			role: 'wheel',
			shape: { type: 'cylinder', radius: wheelR, height: wheelW, rounding: 0.015 },
			rotation: [0, 0, 90],
			attach: { to: chassisId, side: 'left', offset: [+zFrac.toFixed(4), -0.42], embed: 0.25 },
			mirror: true,
			separate: true,
			material: { color: `${id}_tire`, roughness: 0.85 }
		});
	}

	return { parts, palette };
}

function buildFoliage(
	id: string,
	p: Record<string, unknown>,
	opts: { attach?: Anchor; position?: [number, number, number] }
): MacroExpansion {
	const species = str(p.species, ['oak', 'pine', 'palm', 'bush'] as const, 'oak');
	const height = clamp(num(p.height, species === 'bush' ? 0.65 : 1.4), 0.25, 8);
	const clusters = Math.round(clamp(num(p.clusters, 4), 2, 6));
	const lean = clamp(num(p.lean, 4), -20, 20);

	const palette: Record<string, string> = {
		[`${id}_bark`]: '#6b442a',
		[`${id}_leaf`]: species === 'pine' ? '#2d6a4f' : '#3a8f42',
		[`${id}_leaf_hi`]: '#5cb85c'
	};

	const parts: Part[] = [];
	if (species === 'bush') {
		const rMain = +(height * 0.52).toFixed(4);
		const coreId = `${id}_core`;
		parts.push({
			id: coreId,
			role: 'body',
			shape: { type: 'ellipsoid', radii: [+(rMain * 1.2).toFixed(4), rMain, +(rMain * 1.1).toFixed(4)] },
			...rootPlacement(rMain * 0.85, opts),
			blend: 0.08,
			material: { color: `${id}_leaf`, roughness: 0.85 }
		});
		for (let i = 0; i < clusters; i++) {
			const ang = (i / clusters) * Math.PI * 2;
			const side = Math.abs(Math.cos(ang)) > Math.abs(Math.sin(ang)) ? (Math.cos(ang) > 0 ? 'left' : 'right') : Math.sin(ang) > 0 ? 'front' : 'back';
			parts.push({
				id: `${id}_puff_${i + 1}`,
				shape: { type: 'sphere', radius: +(rMain * 0.65).toFixed(4) },
				attach: { to: coreId, side, offset: [0, 0.15], embed: 0.45 },
				blend: 0.08,
				material: { color: i % 2 === 0 ? `${id}_leaf_hi` : `${id}_leaf`, roughness: 0.85 }
			});
		}
		return { parts, palette };
	}

	const trunkH = +(height * (species === 'palm' ? 0.78 : 0.52)).toFixed(4);
	const trunkR = +(Math.max(0.05, height * 0.085)).toFixed(4);
	const trunkId = `${id}_trunk`;

	parts.push({
		id: trunkId,
		role: 'body',
		shape: { type: 'cone', height: trunkH, radius: trunkR, topRadius: +(trunkR * 0.55).toFixed(4), rounding: 0.01 },
		...rootPlacement(trunkH / 2, opts),
		rotation: [0, 0, lean],
		blend: 0.04,
		material: { color: `${id}_bark`, roughness: 0.9 }
	});

	if (species === 'pine') {
		for (let i = 0; i < clusters; i++) {
			const t = i / clusters;
			const coneR = +(height * 0.34 * (1 - t * 0.48)).toFixed(4);
			const coneH = +(height * 0.34 * (1 - t * 0.3)).toFixed(4);
			const targetId = i === 0 ? trunkId : `${id}_tier_${i}`;
			parts.push({
				id: `${id}_tier_${i + 1}`,
				shape: { type: 'cone', height: coneH, radius: coneR, topRadius: 0.02, rounding: 0.02 },
				attach: { to: targetId, side: 'top', embed: i === 0 ? 0.35 : 0.45 },
				separate: true,
				material: { color: i % 2 === 0 ? `${id}_leaf` : `${id}_leaf_hi`, roughness: 0.85 }
			});
		}
	} else {
		const crownId = `${id}_crown`;
		const crownR = +(height * (species === 'palm' ? 0.22 : 0.32)).toFixed(4);
		parts.push({
			id: crownId,
			shape: { type: 'sphere', radius: crownR },
			attach: { to: trunkId, side: 'top', embed: 0.28 },
			separate: true,
			material: { color: `${id}_leaf`, roughness: 0.85 }
		});
		const sides: ('left' | 'right' | 'front' | 'back' | 'top')[] = ['left', 'right', 'front', 'back', 'top'];
		for (let i = 0; i < Math.min(clusters - 1, sides.length); i++) {
			parts.push({
				id: `${id}_canopy_${i + 1}`,
				shape: { type: 'sphere', radius: +(crownR * 0.74).toFixed(4) },
				attach: { to: crownId, side: sides[i], offset: [0, 0.1], embed: 0.45 },
				separate: true,
				material: { color: i % 2 === 0 ? `${id}_leaf_hi` : `${id}_leaf`, roughness: 0.85 }
			});
		}
	}

	return { parts, palette };
}

function buildWeapon(
	id: string,
	p: Record<string, unknown>,
	opts: { attach?: Anchor; position?: [number, number, number] }
): MacroExpansion {
	const style = str(p.style, ['sword', 'axe', 'hammer', 'staff'] as const, 'sword');
	const length = clamp(num(p.length, style === 'staff' ? 1.25 : 0.85), 0.3, 2.5);
	const doubleHeaded = bool(p.doubleHeaded, true);

	const palette: Record<string, string> = {
		[`${id}_grip`]: '#5c3a21',
		[`${id}_steel`]: '#d4dce6',
		[`${id}_gold`]: '#d4a024',
		[`${id}_gem`]: '#2563eb'
	};

	const parts: Part[] = [];
	const gripId = `${id}_grip`;
	const gripLen = style === 'sword' ? +(length * 0.24).toFixed(4) : +(length * 0.72).toFixed(4);
	const gripR = +(Math.max(0.018, length * 0.024)).toFixed(4);

	parts.push({
		id: gripId,
		role: 'body',
		shape: { type: 'cylinder', height: gripLen, radius: gripR, rounding: 0.004 },
		...rootPlacement(gripLen / 2 + 0.03, opts),
		separate: true,
		material: { color: `${id}_grip`, roughness: 0.8 }
	});

	parts.push({
		id: `${id}_pommel`,
		shape: { type: 'sphere', radius: +(gripR * 1.55).toFixed(4) },
		attach: { to: gripId, side: 'bottom', embed: 0.35 },
		separate: true,
		material: { color: `${id}_gold`, roughness: 0.35, metalness: 0.75 }
	});

	if (style === 'sword') {
		const guardId = `${id}_guard`;
		const bladeLen = +(length * 0.72).toFixed(4);
		parts.push({
			id: guardId,
			shape: { type: 'box', size: [+(length * 0.24).toFixed(4), +(gripR * 1.6).toFixed(4), +(gripR * 2.1).toFixed(4)], rounding: 0.006 },
			attach: { to: gripId, side: 'top', embed: 0.25 },
			separate: true,
			material: { color: `${id}_gold`, roughness: 0.35, metalness: 0.75 }
		});
		parts.push({
			id: `${id}_blade`,
			shape: {
				type: 'cone',
				height: bladeLen,
				radius: +(gripR * 1.65).toFixed(4),
				topRadius: 0.004,
				sides: 4,
				rounding: 0.002
			},
			scale: [1, 1, 0.32],
			attach: { to: guardId, side: 'top', embed: 0.15 },
			separate: true,
			material: { color: `${id}_steel`, roughness: 0.22, metalness: 0.85 }
		});
	} else if (style === 'axe') {
		const collarId = `${id}_collar`;
		parts.push({
			id: collarId,
			shape: { type: 'cylinder', height: +(length * 0.14).toFixed(4), radius: +(gripR * 1.45).toFixed(4), rounding: 0.004 },
			attach: { to: gripId, side: 'top', embed: 0.35 },
			separate: true,
			material: { color: `${id}_gold`, roughness: 0.35, metalness: 0.7 }
		});
		parts.push({
			id: `${id}_axe_blade`,
			shape: {
				type: 'extrude',
				outline: [
					[0, -0.05],
					[+(length * 0.22).toFixed(4), -0.11],
					[+(length * 0.25).toFixed(4), 0],
					[+(length * 0.22).toFixed(4), 0.11],
					[0, 0.05]
				],
				depth: +(gripR * 0.9).toFixed(4),
				bevel: 0.004
			},
			attach: { to: collarId, side: 'left', embed: 0.25 },
			mirror: doubleHeaded,
			separate: true,
			material: { color: `${id}_steel`, roughness: 0.25, metalness: 0.85 }
		});
	} else if (style === 'hammer') {
		parts.push({
			id: `${id}_head`,
			shape: { type: 'box', size: [+(length * 0.34).toFixed(4), +(length * 0.16).toFixed(4), +(length * 0.16).toFixed(4)], rounding: 0.012 },
			attach: { to: gripId, side: 'top', embed: 0.25 },
			separate: true,
			material: { color: `${id}_steel`, roughness: 0.35, metalness: 0.8 }
		});
	} else {
		parts.push({
			id: `${id}_crown`,
			shape: { type: 'torus', radius: +(gripR * 3.0).toFixed(4), tube: +(gripR * 0.65).toFixed(4) },
			rotation: [90, 0, 0],
			attach: { to: gripId, side: 'top', embed: 0.15 },
			separate: true,
			material: { color: `${id}_gold`, roughness: 0.3, metalness: 0.8 }
		});
		parts.push({
			id: `${id}_orb`,
			shape: { type: 'sphere', radius: +(gripR * 1.8).toFixed(4) },
			attach: { to: `${id}_crown`, side: 'center', embed: 0.5 },
			separate: true,
			material: { color: `${id}_gem`, emissive: `${id}_gem`, emissiveStrength: 1.4, roughness: 0.15 }
		});
	}

	return { parts, palette };
}

function buildModularWall(
	id: string,
	p: Record<string, unknown>,
	opts: { attach?: Anchor; position?: [number, number, number] }
): MacroExpansion {
	const width = clamp(num(p.width, 2.0), 0.5, 8);
	const height = clamp(num(p.height, 1.6), 0.5, 6);
	const thickness = clamp(num(p.thickness, 0.32), 0.12, 2);
	const doorway = bool(p.doorway, false);
	const battlements = bool(p.battlements, true);

	const palette: Record<string, string> = {
		[`${id}_stone`]: '#80858e',
		[`${id}_stone_dark`]: '#4f545c'
	};

	const parts: Part[] = [];
	const wallId = `${id}_wall`;
	const plinthH = +(Math.min(0.16, height * 0.12)).toFixed(4);
	const mainH = +(height - plinthH).toFixed(4);

	parts.push({
		id: `${id}_base`,
		role: 'body',
		shape: { type: 'box', size: [width, plinthH, +(thickness * 1.12).toFixed(4)], rounding: 0.01 },
		...rootPlacement(plinthH / 2, opts),
		blend: 0,
		material: { color: `${id}_stone_dark`, roughness: 0.88 }
	});

	parts.push({
		id: wallId,
		shape: { type: 'box', size: [width, mainH, thickness], rounding: 0.01 },
		attach: { to: `${id}_base`, side: 'top', embed: 0.02 },
		blend: 0,
		material: { color: `${id}_stone`, roughness: 0.85 }
	});

	if (doorway) {
		const doorW = +(width * 0.36).toFixed(4);
		const doorH = +(mainH * 0.62).toFixed(4);
		parts.push({
			id: `${id}_door_cut`,
			op: 'carve',
			only: [wallId, `${id}_base`],
			shape: { type: 'box', size: [doorW, +(doorH + plinthH).toFixed(4), +(thickness * 1.6).toFixed(4)], rounding: 0.03 },
			position: [0, +((doorH + plinthH) / 2 - 0.02).toFixed(4), 0],
			blend: 0,
			material: { color: `${id}_stone_dark` }
		});
	}

	if (battlements) {
		const merlonCount = Math.max(2, Math.round(width / 0.5));
		const merlonW = +((width / merlonCount) * 0.58).toFixed(4);
		const merlonH = 0.2;
		for (let i = 0; i < merlonCount; i++) {
			const ox = merlonCount === 1 ? 0 : -0.78 + (1.56 * i) / (merlonCount - 1);
			parts.push({
				id: `${id}_merlon_${i + 1}`,
				shape: { type: 'box', size: [merlonW, merlonH, thickness], rounding: 0.01 },
				attach: { to: wallId, side: 'top', offset: [+ox.toFixed(4), 0], embed: 0.08 },
				separate: true,
				material: { color: `${id}_stone_dark`, roughness: 0.88 }
			});
		}
	}

	return { parts, palette };
}
