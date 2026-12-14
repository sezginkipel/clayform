/**
 * Material presets: surfaces an agent names instead of paints. Each preset
 * is a function of the point on the part (in its own frame, so the pattern
 * moves with it) and of the surface direction, giving
 *
 *   mix     how much of the accent colour shows (0 = base colour)
 *   height  relief, 0 (in a groove) to 1 (on top), for normal maps and crevice shading
 *   rough   roughness here, or null to keep the material's
 *   metal   metalness here, or null to keep the material's
 *   shade   a darkening multiplier for variation between bricks, stones, boards (1 = none)
 *
 * Vertex colours use mix and height, so the renders an agent looks at show
 * the preset; baked textures add the relief as a normal map and the
 * roughness and metalness as a map of their own.
 */

import { fbm3, noise3 } from './sdf.js';
import type { V3 } from './math.js';

export const PRESETS = [
	'wood', 'planks', 'brick', 'stone', 'cobbles', 'tiles', 'metal', 'rust',
	'fabric', 'leather', 'grass', 'bark', 'marble', 'sand',
	'glass', 'water', 'chrome', 'car_paint', 'velvet', 'crystal_gem', 'ceramic',
	'brushed_metal', 'carbon_fiber', 'knurled', 'anodized', 'damascus', 'jade', 'amber'
] as const;
export type PresetKind = (typeof PRESETS)[number];

export interface PresetSample {
	mix: number;
	height: number;
	rough: number | null;
	metal: number | null;
	shade?: number;
}

export interface PresetPhysical {
	roughness?: number;
	metalness?: number;
	transmission?: number;
	ior?: number;
	thickness?: number;
	clearcoat?: number;
	clearcoatRoughness?: number;
	sheen?: number;
	iridescence?: number;
	subsurface?: number;
	anisotropy?: number;
	dispersion?: number;
}

/** Physical PBR defaults activated automatically when a material uses one of the hyper-real presets. */
export function presetPhysicalDefaults(kind: PresetKind | undefined): PresetPhysical {
	switch (kind) {
		case 'glass':
			return { roughness: 0.03, metalness: 0, transmission: 0.94, ior: 1.52, thickness: 0.12, clearcoat: 0.4, clearcoatRoughness: 0.02 };
		case 'water':
			return { roughness: 0.05, metalness: 0, transmission: 0.9, ior: 1.333, thickness: 0.35 };
		case 'crystal_gem':
			return { roughness: 0.02, metalness: 0, transmission: 0.9, ior: 2.15, thickness: 0.22, iridescence: 0.38, clearcoat: 0.85, clearcoatRoughness: 0.02, dispersion: 0.45 };
		case 'chrome':
			return { roughness: 0.04, metalness: 1.0, clearcoat: 0.35, clearcoatRoughness: 0.03 };
		case 'car_paint':
			return { roughness: 0.22, metalness: 0.68, clearcoat: 1.0, clearcoatRoughness: 0.03 };
		case 'ceramic':
			return { roughness: 0.12, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.04, subsurface: 0.18 };
		case 'velvet':
			return { roughness: 0.88, metalness: 0, sheen: 0.95 };
		case 'brushed_metal':
			return { roughness: 0.22, metalness: 1.0, anisotropy: 0.82 };
		case 'carbon_fiber':
			return { roughness: 0.28, metalness: 0.25, clearcoat: 0.95, clearcoatRoughness: 0.05, anisotropy: 0.45 };
		case 'knurled':
			return { roughness: 0.32, metalness: 0.96 };
		case 'anodized':
			return { roughness: 0.26, metalness: 0.92, clearcoat: 0.22, clearcoatRoughness: 0.18 };
		case 'damascus':
			return { roughness: 0.18, metalness: 0.98, anisotropy: 0.55 };
		case 'jade':
			return { roughness: 0.14, metalness: 0, clearcoat: 0.78, clearcoatRoughness: 0.05, subsurface: 0.88, ior: 1.66 };
		case 'amber':
			return { roughness: 0.06, metalness: 0, transmission: 0.86, ior: 1.55, thickness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.04, subsurface: 0.35 };
		default:
			return {};
	}
}

/** Feature size in meters when none is given. */
export const PRESET_SCALE: Record<PresetKind, number> = {
	wood: 0.05, planks: 0.18, brick: 0.25, stone: 0.3, cobbles: 0.15, tiles: 0.2, metal: 0.05, rust: 0.2,
	fabric: 0.02, leather: 0.014, grass: 0.12, bark: 0.06, marble: 0.35, sand: 0.3,
	glass: 0.25, water: 0.18, chrome: 0.08, car_paint: 0.03, velvet: 0.02, crystal_gem: 0.12, ceramic: 0.15,
	brushed_metal: 0.012, carbon_fiber: 0.008, knurled: 0.009, anodized: 0.015, damascus: 0.022, jade: 0.08, amber: 0.09
};

/** The accent a preset uses when none is given, derived from the base colour. */
export function defaultAccent(kind: PresetKind, base: [number, number, number]): [number, number, number] {
	const k = (f: number) => base.map((c) => Math.max(0, Math.min(1, c * f))) as [number, number, number];
	const lift = (f: number) => base.map((c) => Math.max(0, Math.min(1, c + (1 - c) * f))) as [number, number, number];
	switch (kind) {
		case 'brick':
		case 'tiles':
		case 'stone':
		case 'cobbles':
			return [0.78, 0.76, 0.72]; // mortar and grout
		case 'rust':
			return [0.55, 0.29, 0.16];
		case 'grass':
			return [0.72, 0.68, 0.36]; // dry patches
		case 'marble':
			return k(0.55);
		case 'glass':
		case 'water':
		case 'crystal_gem':
		case 'chrome':
		case 'amber':
			return lift(0.45);
		case 'car_paint':
		case 'velvet':
		case 'ceramic':
		case 'brushed_metal':
		case 'anodized':
			return lift(0.24);
		case 'carbon_fiber':
			return lift(0.18);
		case 'knurled':
		case 'damascus':
			return k(0.52);
		case 'jade':
			return lift(0.36);
		default:
			return k(0.62);
	}
}

const frac = (x: number) => x - Math.floor(x);
const smooth = (a: number, b: number, x: number) => {
	const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
function hash(i: number, j: number, k = 0): number {
	let h = (i * 374761393 + j * 668265263 + k * 1274126177) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Worley noise in 2D: distance to the nearest and second-nearest feature point, and the nearest cell's id. */
function worley(x: number, y: number): { f1: number; f2: number; id: number } {
	const xi = Math.floor(x), yi = Math.floor(y);
	let f1 = 9, f2 = 9, id = 0;
	for (let j = -1; j <= 1; j++)
		for (let i = -1; i <= 1; i++) {
			const cx = xi + i, cy = yi + j;
			const px = cx + hash(cx, cy, 1), py = cy + hash(cx, cy, 2);
			const d = Math.hypot(px - x, py - y);
			if (d < f1) {
				f2 = f1;
				f1 = d;
				id = hash(cx, cy, 3);
			} else if (d < f2) f2 = d;
		}
	return { f1, f2, id };
}

/**
 * Two surface coordinates for patterns that lie on faces (bricks, tiles,
 * planks): the plane across the surface's dominant direction, with the
 * vertical kept as the second axis on walls.
 */
function faceUV(l: V3, n: V3): [number, number] {
	const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
	if (ay >= ax && ay >= az) return [l[0], l[2]]; // floors and roofs
	return ax > az ? [l[2], l[1]] : [l[0], l[1]]; // walls: along the wall, then up
}

export function samplePreset(kind: PresetKind, l: V3, n: V3, scale: number): PresetSample {
	const s = 1 / scale;
	const [x, y, z] = [l[0] * s, l[1] * s, l[2] * s];
	switch (kind) {
		case 'wood': {
			// growth rings around the part's own Y axis, wobbled by noise
			const r = Math.hypot(x, z) + fbm3(x * 0.6, y * 0.15, z * 0.6) * 1.2;
			const ring = frac(r);
			const grain = smooth(0.55, 0.95, ring);
			return { mix: grain * 0.8 + noise3(x * 4, y * 0.3, z * 4) * 0.15, height: 1 - grain * 0.4, rough: null, metal: null };
		}
		case 'planks': {
			const [u, v] = faceUV(l, n);
			const row = Math.floor(v * s);
			const along = u * s * 0.25 + hash(row, 7) * 3; // boards four widths long, staggered
			const gapV = Math.min(frac(v * s), 1 - frac(v * s));
			const gapU = Math.min(frac(along), 1 - frac(along));
			const gap = Math.min(smooth(0, 0.05, gapV), smooth(0, 0.02, gapU));
			const tone = hash(row, Math.floor(along));
			const grain = noise3(u * s * 12, v * s * 1.5 + row * 3.1, 0.5) * 0.3;
			return { mix: Math.max(1 - gap, grain), height: gap, rough: null, metal: null, shade: 0.85 + tone * 0.25 };
		}
		case 'brick': {
			const [u, v] = faceUV(l, n);
			const bh = 0.4; // brick height relative to length
			const row = Math.floor(v * s / bh);
			const off = row % 2 ? 0.5 : 0;
			const fu = frac(u * s + off), fv = frac((v * s) / bh);
			const mortar = 1 - Math.min(smooth(0, 0.06, Math.min(fu, 1 - fu)), smooth(0, 0.12, Math.min(fv, 1 - fv)));
			// base = brick, accent = mortar; each brick a little darker or lighter than the next
			const tone = hash(row, Math.floor(u * s + off));
			return { mix: mortar, height: 1 - mortar, rough: null, metal: null, shade: 0.82 + tone * 0.3 };
		}
		case 'stone':
		case 'cobbles': {
			const [u, v] = faceUV(l, n);
			const w = worley(u * s, v * s);
			const edge = w.f2 - w.f1;
			const joint = 1 - smooth(0.02, kind === 'cobbles' ? 0.18 : 0.1, edge);
			const dome = kind === 'cobbles' ? Math.max(0, 1 - w.f1 * 1.4) : 0.8 + noise3(u * s * 3, v * s * 3, w.id * 10) * 0.2;
			return { mix: joint, height: (1 - joint) * dome, rough: null, metal: null, shade: 0.8 + w.id * 0.35 };
		}
		case 'tiles': {
			const [u, v] = faceUV(l, n);
			const fu = frac(u * s), fv = frac(v * s);
			const grout = 1 - Math.min(smooth(0, 0.05, Math.min(fu, 1 - fu)), smooth(0, 0.05, Math.min(fv, 1 - fv)));
			return { mix: grout, height: 1 - grout, rough: grout > 0.5 ? 0.9 : 0.2, metal: null };
		}
		case 'metal': {
			// brushed along the part's X
			const streak = noise3(x * 0.3, y * 30, z * 30);
			return { mix: streak * 0.25, height: 0.5 + streak * 0.1, rough: 0.28 + streak * 0.15, metal: 1 };
		}
		case 'rust': {
			const blotch = smooth(0.45, 0.6, fbm3(x, y, z));
			return { mix: blotch, height: 0.5 + blotch * 0.3 * noise3(x * 8, y * 8, z * 8), rough: 0.35 + blotch * 0.55, metal: 1 - blotch * 0.9 };
		}
		case 'fabric': {
			const [u, v] = faceUV(l, n);
			const warp = Math.sin(u * s * Math.PI * 2), weft = Math.sin(v * s * Math.PI * 2);
			const weave = (warp * weft + 1) / 2;
			return { mix: weave * 0.3, height: weave, rough: 0.95, metal: 0 };
		}
		case 'leather': {
			const w = worley(x + z * 0.7, y + z * 0.3);
			const crease = 1 - smooth(0.02, 0.12, w.f2 - w.f1);
			return { mix: crease * 0.5 + w.id * 0.1, height: 1 - crease * 0.6, rough: 0.6, metal: 0 };
		}
		case 'grass': {
			const patch = smooth(0.55, 0.75, fbm3(x * 0.5, y * 0.5, z * 0.5));
			const blades = noise3(x * 10, y * 3, z * 10);
			return { mix: patch * 0.8, height: blades, rough: 0.95, metal: 0 };
		}
		case 'bark': {
			// ridges running up the part's Y
			const a = Math.atan2(z, x) * 3 + fbm3(x, y * 0.25, z) * 3;
			const ridge = (Math.sin(a * 2) + 1) / 2;
			const cracks = 1 - smooth(0.1, 0.3, ridge);
			return { mix: cracks, height: ridge, rough: 0.95, metal: 0 };
		}
		case 'marble': {
			const vein = Math.abs(Math.sin((x + y * 0.5 + fbm3(x, y, z) * 4) * Math.PI));
			const line = 1 - smooth(0.0, 0.12, vein);
			return { mix: line, height: 0.5, rough: 0.12, metal: 0 };
		}
		case 'sand': {
			const ripple = (Math.sin((x + fbm3(x * 0.3, 0, z * 0.3) * 2) * Math.PI * 2) + 1) / 2;
			const grain = noise3(x * 40, y * 40, z * 40);
			return { mix: ripple * 0.3 + grain * 0.15, height: ripple * 0.7 + grain * 0.3, rough: 1, metal: 0 };
		}
		case 'glass': {
			const sheen = Math.max(0, 1 - Math.abs(n[2])) * 0.28 + noise3(x * 0.5, y * 0.5, z * 0.5) * 0.04;
			return { mix: sheen, height: 0.5, rough: 0.04, metal: 0 };
		}
		case 'water': {
			const wave = (Math.sin(x * Math.PI * 2 + fbm3(x, y, z) * 3) + Math.cos(z * Math.PI * 2)) * 0.25 + 0.5;
			return { mix: wave * 0.35, height: wave, rough: 0.06, metal: 0 };
		}
		case 'chrome': {
			const band = (Math.sin((y * 0.8 + n[1] * 1.5) * Math.PI) + 1) * 0.18;
			return { mix: band, height: 0.5, rough: 0.05, metal: 1 };
		}
		case 'car_paint': {
			// metallic flake micro-sparkle under clearcoat
			const flake = noise3(x * 24, y * 24, z * 24);
			return { mix: flake * 0.18, height: 0.5 + flake * 0.02, rough: 0.22, metal: 0.65 };
		}
		case 'velvet': {
			const nap = noise3(x * 16, y * 16, z * 16);
			const rim = Math.pow(1 - Math.abs(n[2]), 1.6) * 0.45;
			return { mix: Math.min(1, rim + nap * 0.15), height: 0.5 + nap * 0.25, rough: 0.9, metal: 0 };
		}
		case 'crystal_gem': {
			const w = worley(x + y * 0.4, z - y * 0.4);
			const facet = smooth(0.05, 0.45, w.f2 - w.f1);
			return { mix: (1 - facet) * 0.4 + w.id * 0.2, height: facet, rough: 0.03, metal: 0, shade: 0.9 + w.id * 0.2 };
		}
		case 'ceramic': {
			const glaze = noise3(x * 2, y * 2, z * 2) * 0.08;
			return { mix: glaze, height: 0.5 + glaze * 0.15, rough: 0.14, metal: 0 };
		}
		case 'brushed_metal': {
			// Fine micron-scale directional brush grooves along surface tangent
			const [u, v] = faceUV(l, n);
			const fine = Math.sin(v * s * 18 + noise3(u * s * 0.8, v * s * 6, 0.3) * 2.5) * 0.5 + 0.5;
			const micro = noise3(u * s * 0.4, v * s * 28, 1.7);
			const h = 0.5 + (fine - 0.5) * 0.35 + (micro - 0.5) * 0.25;
			return { mix: (fine * 0.5 + micro * 0.5) * 0.22, height: h, rough: 0.16 + micro * 0.12, metal: 1 };
		}
		case 'carbon_fiber': {
			// 2x2 diagonal twill weave: alternating warp/weft fiber tows
			const [u, v] = faceUV(l, n);
			const cu = u * s * 2, cv = v * s * 2;
			const iu = Math.floor(cu), iv = Math.floor(cv);
			const fu = frac(cu), fv = frac(cv);
			const isWarp = ((iu + iv) & 3) < 2;
			const arch = isWarp
				? Math.sin(fu * Math.PI) * (0.85 + 0.15 * Math.sin(fv * Math.PI * 6))
				: Math.sin(fv * Math.PI) * (0.85 + 0.15 * Math.sin(fu * Math.PI * 6));
			return { mix: isWarp ? 0.12 + arch * 0.22 : 0.48 + arch * 0.28, height: arch, rough: isWarp ? 0.2 : 0.34, metal: 0.22, shade: isWarp ? 1.05 : 0.82 };
		}
		case 'knurled': {
			// Machined 45° diamond cross-hatch grip pyramids
			const [u, v] = faceUV(l, n);
			const d1 = Math.abs(frac((u + v) * s * 1.4) * 2 - 1);
			const d2 = Math.abs(frac((u - v) * s * 1.4) * 2 - 1);
			const pyramid = Math.min(d1, d2);
			return { mix: (1 - pyramid) * 0.45, height: pyramid, rough: 0.24 + (1 - pyramid) * 0.35, metal: 0.96, shade: 0.78 + pyramid * 0.32 };
		}
		case 'anodized': {
			// Bead-blasted satin aluminum micro-sparkle
			const spark = noise3(x * 22, y * 22, z * 22);
			const grain = noise3(x * 45, y * 45, z * 45);
			return { mix: spark * 0.14, height: 0.5 + (grain - 0.5) * 0.22, rough: 0.22 + spark * 0.1, metal: 0.92 };
		}
		case 'damascus': {
			// Folded forged steel contour bands
			const warp = fbm3(x * 0.85, y * 0.55, z * 0.85) * 4.2;
			const band = Math.sin((x * 1.6 + y * 0.9 + warp) * Math.PI * 2) * 0.5 + 0.5;
			const etched = smooth(0.38, 0.62, band);
			return { mix: 1 - etched, height: 0.35 + etched * 0.65, rough: 0.12 + (1 - etched) * 0.24, metal: 0.98, shade: 0.75 + etched * 0.32 };
		}
		case 'jade': {
			// Translucent waxy nephrite/jadeite internal mineral clouding
			const cloud = fbm3(x * 1.1, y * 1.1, z * 1.1);
			const vein = smooth(0.58, 0.78, fbm3(x * 2.4 + 3, y * 2.4, z * 2.4));
			return { mix: cloud * 0.38 + vein * 0.35, height: 0.5 + cloud * 0.08, rough: 0.12 + cloud * 0.06, metal: 0, shade: 0.88 + cloud * 0.2 };
		}
		case 'amber': {
			// Deep organic resin with internal golden swirl inclusions
			const swirl = fbm3(x * 1.4, y * 1.4, z * 1.4);
			const bubble = smooth(0.72, 0.86, noise3(x * 5, y * 5, z * 5));
			return { mix: swirl * 0.32 + bubble * 0.4, height: 0.5 + bubble * 0.06, rough: 0.05 + bubble * 0.05, metal: 0 };
		}
	}
}
