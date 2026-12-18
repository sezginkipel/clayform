/**
 * Procedural Shader-Node PBR Material Graph Baker (`bakeProceduralMaterial`, `MATERIAL_RECIPES`).
 *
 * Brings Blender's Shader Editor multi-layer procedural PBR maps to zero-GPU TypeScript:
 * Composes `base`, `voronoi_cracks`, `fbm_grunge`, `brick_grid`, `hex_panel`, and
 * `height_moss` layers into seamless tileable PNG texture sets:
 * - `albedoPng` (sRGB baseColor)
 * - `normalPng` (tangent-space OpenGL normal map computed from height gradient)
 * - `ormPng` (glTF Occlusion / Roughness / Metalness packed RGB)
 *
 * Pure isomorphic TypeScript — zero `node:*` imports.
 */

import { hexToRgb } from './core/math.js';
import { encodePng } from './render/png.js';

export type MaterialLayerNode =
	| { kind: 'base'; color: string; roughness: number; metalness: number }
	| { kind: 'voronoi_cracks'; scale: number; depth: number; color: string; roughness?: number }
	| { kind: 'fbm_grunge'; scale: number; strength: number; color: string; roughnessDelta?: number }
	| { kind: 'brick_grid'; cols: number; rows: number; mortarWidth: number; mortarColor: string; bevel: number }
	| { kind: 'hex_panel'; scale: number; lineColor: string; emissiveGlow?: number; depth: number }
	| { kind: 'height_moss'; threshold: number; color: string; roughness?: number };

export interface MaterialGraphSpec {
	name: string;
	seed?: number;
	normalStrength?: number;
	layers: MaterialLayerNode[];
}

export interface ProceduralMaterialMaps {
	name: string;
	size: number;
	albedoPng: Uint8Array;
	normalPng: Uint8Array;
	ormPng: Uint8Array;
}

function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
	const px = ((ix % period) + period) % period;
	const py = ((iy % period) + period) % period;
	let n = Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041);
	n = (n ^ (n >>> 13)) * 1274126177;
	return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileableNoise(u: number, v: number, period: number, seed: number): number {
	const x = u * period;
	const y = v * period;
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	const fx = x - ix;
	const fy = y - iy;
	const sx = fx * fx * (3 - 2 * fx);
	const sy = fy * fy * (3 - 2 * fy);
	const a = hash2Periodic(ix, iy, period, seed);
	const b = hash2Periodic(ix + 1, iy, period, seed);
	const c = hash2Periodic(ix, iy + 1, period, seed);
	const d = hash2Periodic(ix + 1, iy + 1, period, seed);
	return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function tileableFbm(u: number, v: number, basePeriod: number, seed: number): number {
	let sum = 0;
	let amp = 0.5;
	let norm = 0;
	let p = Math.max(2, Math.round(basePeriod));
	for (let o = 0; o < 4; o++) {
		sum += tileableNoise(u, v, p, seed + o * 53) * amp;
		norm += amp;
		amp *= 0.5;
		p *= 2;
	}
	return sum / norm;
}

/** Tileable 2D Voronoi F2 - F1 edge distance (0 on crack seams, >0 inside cells). */
function tileableVoronoiEdge(u: number, v: number, cells: number, seed: number): number {
	const n = Math.max(2, Math.round(cells));
	const x = u * n;
	const y = v * n;
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	let f1 = 99;
	let f2 = 99;
	for (let dy = -1; dy <= 1; dy++) {
		for (let dx = -1; dx <= 1; dx++) {
			const cx = ix + dx + hash2Periodic(ix + dx, iy + dy, n, seed);
			const cy = iy + dy + hash2Periodic(ix + dx, iy + dy, n, seed + 911);
			const d = Math.hypot(x - cx, y - cy);
			if (d < f1) {
				f2 = f1;
				f1 = d;
			} else if (d < f2) {
				f2 = d;
			}
		}
	}
	return f2 - f1;
}

function hexEdgeDist(u: number, v: number, scale: number): number {
	const s = Math.max(2, Math.round(scale));
	let x = u * s;
	let y = v * s * 1.1547;
	const row = Math.floor(y);
	if (row % 2 !== 0) x += 0.5;
	const fx = Math.abs((x - Math.floor(x)) - 0.5);
	const fy = Math.abs((y - Math.floor(y)) - 0.5);
	const d = Math.max(fx, fx * 0.5 + fy * 0.866025);
	return Math.max(0, 0.5 - d);
}

export const MATERIAL_RECIPES: Record<string, MaterialGraphSpec> = {
	dungeon_stone: {
		name: 'Dungeon Flagstone & Moss',
		seed: 42,
		normalStrength: 2.8,
		layers: [
			{ kind: 'base', color: '#64748b', roughness: 0.82, metalness: 0.04 },
			{ kind: 'brick_grid', cols: 4, rows: 8, mortarWidth: 0.06, mortarColor: '#1e293b', bevel: 0.14 },
			{ kind: 'voronoi_cracks', scale: 7, depth: 0.45, color: '#334155', roughness: 0.94 },
			{ kind: 'fbm_grunge', scale: 8, strength: 0.28, color: '#475569', roughnessDelta: 0.08 },
			{ kind: 'height_moss', threshold: 0.42, color: '#3f6212', roughness: 0.88 }
		]
	},
	rusted_hull: {
		name: 'Weathered Armor & Rust Patches',
		seed: 108,
		normalStrength: 2.2,
		layers: [
			{ kind: 'base', color: '#475569', roughness: 0.36, metalness: 0.85 },
			{ kind: 'brick_grid', cols: 2, rows: 2, mortarWidth: 0.025, mortarColor: '#0f172a', bevel: 0.06 },
			{ kind: 'fbm_grunge', scale: 6, strength: 0.58, color: '#9a3412', roughnessDelta: 0.48 }
		]
	},
	cyber_hex: {
		name: 'Cybernetic Hex Shielding',
		seed: 77,
		normalStrength: 2.5,
		layers: [
			{ kind: 'base', color: '#1e293b', roughness: 0.28, metalness: 0.78 },
			{ kind: 'hex_panel', scale: 8, lineColor: '#38bdf8', depth: 0.35 }
		]
	},
	ancient_gold: {
		name: 'Hammered Temple Gold',
		seed: 19,
		normalStrength: 1.8,
		layers: [
			{ kind: 'base', color: '#eab308', roughness: 0.26, metalness: 0.94 },
			{ kind: 'voronoi_cracks', scale: 10, depth: 0.22, color: '#854d0e', roughness: 0.55 },
			{ kind: 'fbm_grunge', scale: 12, strength: 0.2, color: '#ca8a04', roughnessDelta: 0.12 }
		]
	},
	lava_basalt: {
		name: 'Cracked Volcanic Basalt',
		seed: 303,
		normalStrength: 3.1,
		layers: [
			{ kind: 'base', color: '#1f2937', roughness: 0.88, metalness: 0.06 },
			{ kind: 'voronoi_cracks', scale: 6, depth: 0.75, color: '#f97316', roughness: 0.4 },
			{ kind: 'fbm_grunge', scale: 10, strength: 0.3, color: '#111827', roughnessDelta: 0.06 }
		]
	},
	mossy_ruin: {
		name: 'Overgrown Limestone Ruin',
		seed: 64,
		normalStrength: 2.4,
		layers: [
			{ kind: 'base', color: '#cbd5e1', roughness: 0.78, metalness: 0.02 },
			{ kind: 'voronoi_cracks', scale: 5, depth: 0.35, color: '#64748b', roughness: 0.9 },
			{ kind: 'height_moss', threshold: 0.48, color: '#15803d', roughness: 0.85 }
		]
	}
};

/** Bake seamless `albedoPng`, tangent-space `normalPng`, and `ormPng` from a recipe name or custom `MaterialGraphSpec`. */
export function bakeProceduralMaterial(
	recipeOrSpec: string | MaterialGraphSpec,
	size = 256
): ProceduralMaterialMaps {
	const spec: MaterialGraphSpec =
		typeof recipeOrSpec === 'string'
			? (MATERIAL_RECIPES[recipeOrSpec] ?? MATERIAL_RECIPES.dungeon_stone)
			: recipeOrSpec;
	const S = Math.max(32, Math.min(2048, Math.round(size)));
	const seed = spec.seed ?? 42;

	const albedo = new Uint8Array(S * S * 4);
	const orm = new Uint8Array(S * S * 4);
	const heightField = new Float32Array(S * S);

	for (let y = 0; y < S; y++) {
		const v = y / S;
		for (let x = 0; x < S; x++) {
			const u = x / S;
			const idx = y * S + x;

			let r = 0.5, g = 0.5, b = 0.5;
			let rough = 0.75;
			let metal = 0.05;
			let h = 0.5;
			let ao = 1.0;

			for (const layer of spec.layers) {
				if (layer.kind === 'base') {
					const c = hexToRgb(layer.color);
					r = c[0];
					g = c[1];
					b = c[2];
					rough = layer.roughness;
					metal = layer.metalness;
					h = 0.6;
				} else if (layer.kind === 'brick_grid') {
					const row = Math.floor(v * layer.rows);
					const stag = row % 2 === 1 ? 0.5 / layer.cols : 0;
					const bu = ((u + stag) * layer.cols) % 1;
					const bv = (v * layer.rows) % 1;
					const edgeDist = Math.min(bu, 1 - bu, bv, 1 - bv);
					if (edgeDist < layer.mortarWidth) {
						const mc = hexToRgb(layer.mortarColor);
						r = mc[0];
						g = mc[1];
						b = mc[2];
						h -= 0.28;
						ao *= 0.62;
						rough = Math.min(1, rough + 0.15);
					} else if (edgeDist < layer.mortarWidth + layer.bevel) {
						const t = (edgeDist - layer.mortarWidth) / Math.max(1e-4, layer.bevel);
						h -= (1 - t) * 0.14;
						ao *= 0.8 + 0.2 * t;
					}
				} else if (layer.kind === 'voronoi_cracks') {
					const edge = tileableVoronoiEdge(u, v, layer.scale, seed + 17);
					const crackW = 0.08;
					if (edge < crackW) {
						const t = 1 - edge / crackW;
						const cc = hexToRgb(layer.color);
						const w = t * layer.depth;
						r = r * (1 - w) + cc[0] * w;
						g = g * (1 - w) + cc[1] * w;
						b = b * (1 - w) + cc[2] * w;
						h -= w * 0.35;
						ao *= 1 - w * 0.45;
						if (layer.roughness !== undefined) rough = rough * (1 - w) + layer.roughness * w;
					}
				} else if (layer.kind === 'fbm_grunge') {
					const n = tileableFbm(u, v, layer.scale, seed + 71);
					const mask = Math.max(0, Math.min(1, (n - 0.38) * 2.4)) * layer.strength;
					const gc = hexToRgb(layer.color);
					r = r * (1 - mask) + gc[0] * mask;
					g = g * (1 - mask) + gc[1] * mask;
					b = b * (1 - mask) + gc[2] * mask;
					h += (n - 0.5) * 0.12 * layer.strength;
					rough = Math.max(0.04, Math.min(1, rough + (layer.roughnessDelta ?? 0) * mask));
					if ((layer.roughnessDelta ?? 0) > 0.25) metal *= 1 - mask * 0.75;
				} else if (layer.kind === 'hex_panel') {
					const d = hexEdgeDist(u, v, layer.scale);
					if (d < 0.055) {
						const t = 1 - d / 0.055;
						const lc = hexToRgb(layer.lineColor);
						r = r * (1 - t) + lc[0] * t;
						g = g * (1 - t) + lc[1] * t;
						b = b * (1 - t) + lc[2] * t;
						h -= t * layer.depth * 0.3;
						ao *= 1 - t * 0.25;
					}
				} else if (layer.kind === 'height_moss') {
					const n = tileableFbm(u, v, 7, seed + 313);
					if (n > layer.threshold && h < 0.58) {
						const w = Math.min(1, (n - layer.threshold) * 3.2);
						const mc = hexToRgb(layer.color);
						r = r * (1 - w) + mc[0] * w;
						g = g * (1 - w) + mc[1] * w;
						b = b * (1 - w) + mc[2] * w;
						rough = rough * (1 - w) + (layer.roughness ?? 0.88) * w;
						metal *= 1 - w;
						h += w * 0.06;
					}
				}
			}

			heightField[idx] = h;
			const p = idx * 4;
			albedo[p] = Math.max(0, Math.min(255, Math.round(r * 255)));
			albedo[p + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
			albedo[p + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
			albedo[p + 3] = 255;

			orm[p] = Math.max(0, Math.min(255, Math.round(ao * 255)));
			orm[p + 1] = Math.max(0, Math.min(255, Math.round(rough * 255)));
			orm[p + 2] = Math.max(0, Math.min(255, Math.round(metal * 255)));
			orm[p + 3] = 255;
		}
	}

	// Compute tangent-space normal map from wrapped finite differences of heightField
	const normalRgba = new Uint8Array(S * S * 4);
	const strength = (spec.normalStrength ?? 2.4) * (S / 128);
	for (let y = 0; y < S; y++) {
		const ym = (y - 1 + S) % S;
		const yp = (y + 1) % S;
		for (let x = 0; x < S; x++) {
			const xm = (x - 1 + S) % S;
			const xp = (x + 1) % S;
			const dhdx = (heightField[y * S + xp] - heightField[y * S + xm]) * 0.5 * strength;
			const dhdy = (heightField[yp * S + x] - heightField[ym * S + x]) * 0.5 * strength;
			let nx = -dhdx;
			let ny = dhdy;
			let nz = 1.0;
			const len = Math.hypot(nx, ny, nz) || 1;
			nx /= len;
			ny /= len;
			nz /= len;
			const p = (y * S + x) * 4;
			normalRgba[p] = Math.round((nx * 0.5 + 0.5) * 255);
			normalRgba[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
			normalRgba[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
			normalRgba[p + 3] = 255;
		}
	}

	return {
		name: spec.name,
		size: S,
		albedoPng: encodePng(albedo, S, S),
		normalPng: encodePng(normalRgba, S, S),
		ormPng: encodePng(orm, S, S)
	};
}
