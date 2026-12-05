/**
 * 2.5D Isometric / Orthographic / Pixel-Art Sprite Sheet + Normal Map Baker (`bakeSpriteSheet`).
 *
 * Turns any 3D Clayform scene and its animation clips (`walk`, `attack`, `idle`, `die`…)
 * into multi-directional RGBA sprite sheets + matching Normal Map sprite sheets (`_n.png`)
 * for 2D dynamic lighting in Godot 4 (`CanvasTexture` + `SpriteFrames` `.tres`), Unity URP 2D,
 * or HTML5 canvas games — 100% CPU software-rasterized, zero GPU required.
 */

import { buildRig, poseMeshes, sampleClip } from '../anim/rig.js';
import type { Build } from '../core/build.js';
import { cross, dot, norm, sub, type V3 } from '../core/math.js';
import { encodePng } from '../render/png.js';
import { rasterize, type Camera, type Drawable } from '../render/raster.js';
import { shadesOf } from '../render/views.js';

export type SpriteDirections = 1 | 4 | 8;

export interface SpriteSheetOptions {
	/** Clip IDs to bake (default: all clips on the scene, or a static ["idle"] pose if none). */
	clips?: string[];
	/** Frames per clip (default: 6 for animated clips, 1 for static). */
	frames?: number;
	/** Cardinal/diagonal camera directions: 1 (S), 4 (S, W, N, E), or 8 (S, SW, W, NW, N, NE, E, SE). Default 8. */
	directions?: SpriteDirections;
	/** Tile width & height in pixels (default 64; 32..256). */
	tileSize?: number;
	/** Camera elevation pitch in degrees: 30 = isometric/dimetric, 0 = side-scroller, 45 = top-down RPG (default 30). */
	pitch?: number;
	/** Orthographic projection (default true — standard for 2D/isometric tilemaps). */
	ortho?: boolean;
	/** Pixel-art mode: crisp 1× nearest-neighbor rasterization + optional color quantization + 1px dark outline. */
	pixelArt?: boolean;
	/** Quantize RGB channels per step (e.g. 16 = retro 12-bit/15-bit palette feel; 0 = full color). */
	colorLevels?: number;
	/** Add a 1px dark silhouette outline around opaque sprite pixels (default: true when pixelArt is true). */
	outline?: boolean;
	/** Also bake a camera-space Normal Map sheet (`normalPng`) for 2D dynamic lighting (default true). */
	normalMap?: boolean;
}

export interface SpriteFrameMeta {
	clip: string;
	direction: string;
	yaw: number;
	frame: number;
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface SpriteSheetResult {
	png: Uint8Array;
	normalPng?: Uint8Array;
	width: number;
	height: number;
	tileSize: number;
	columns: number;
	rows: number;
	fps: number;
	frames: SpriteFrameMeta[];
	atlasJson: Record<string, unknown>;
	godotTres: string;
}

const DIR_TABLE: Record<SpriteDirections, { name: string; yaw: number }[]> = {
	1: [{ name: 's', yaw: 0 }],
	4: [
		{ name: 's', yaw: 0 },
		{ name: 'w', yaw: -90 },
		{ name: 'n', yaw: 180 },
		{ name: 'e', yaw: 90 }
	],
	8: [
		{ name: 's', yaw: 0 },
		{ name: 'sw', yaw: -45 },
		{ name: 'w', yaw: -90 },
		{ name: 'nw', yaw: -135 },
		{ name: 'n', yaw: 180 },
		{ name: 'ne', yaw: 135 },
		{ name: 'e', yaw: 90 },
		{ name: 'se', yaw: 45 }
	]
};

function makeSpriteCamera(yawDeg: number, pitchDeg: number, min: V3, max: V3, ortho: boolean): Camera {
	const c: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
	const ex = max[0] - min[0];
	const ey = max[1] - min[1];
	const ez = max[2] - min[2];
	const R = Math.max(1e-3, Math.hypot(ex, ey, ez) / 2);
	const yaw = (yawDeg * Math.PI) / 180;
	const pitch = (pitchDeg * Math.PI) / 180;
	const dir: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
	const up: V3 = Math.abs(dir[1]) > 0.98 ? [0, 0, -1] : [0, 1, 0];
	if (ortho) {
		return {
			eye: [c[0] + dir[0] * R * 4, c[1] + dir[1] * R * 4, c[2] + dir[2] * R * 4],
			target: c,
			up,
			ortho: true,
			fov: 30,
			halfHeight: R * 1.12
		};
	}
	const fov = 30;
	const dist = (R / Math.sin((fov * Math.PI) / 360)) * 1.08;
	return {
		eye: [c[0] + dir[0] * dist, c[1] + dir[1] * dist, c[2] + dir[2] * dist],
		target: c,
		up,
		ortho: false,
		fov,
		halfHeight: R * 1.12
	};
}

/** Render a camera-space 2D normal map tile ([128,128,255] = facing viewer, +X right, +Y up in Godot/Unity). */
function renderCameraSpaceNormals(draws: Drawable[], cam: Camera, tileSize: number): Uint8Array {
	const N = tileSize * tileSize;
	const depth = new Float32Array(N).fill(Infinity);
	const out = new Uint8Array(N * 4);
	// Fill neutral flat normal with alpha 0 so bilinear filtering never bleeds black
	for (let p = 0; p < N; p++) {
		out[p * 4] = 128;
		out[p * 4 + 1] = 128;
		out[p * 4 + 2] = 255;
		out[p * 4 + 3] = 0;
	}

	const f = norm(sub(cam.target, cam.eye));
	const r = norm(cross(f, cam.up));
	const u = cross(r, f);
	const tanH = Math.tan((cam.fov * Math.PI) / 360);

	for (const d of draws) {
		const P = d.positions;
		const VN = d.normals;
		const idx = d.indices;
		for (let t = 0; t < idx.length; t += 3) {
			const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
			const proj = (vi: number): [number, number, number] => {
				const dx = P[vi] - cam.eye[0], dy = P[vi + 1] - cam.eye[1], dz = P[vi + 2] - cam.eye[2];
				const cz = dx * f[0] + dy * f[1] + dz * f[2];
				const cx = dx * r[0] + dy * r[1] + dz * f[2] * 0 + dz * r[2];
				const cy = dx * u[0] + dy * u[1] + dz * u[2];
				const sx = cam.ortho ? cx / cam.halfHeight : cx / (Math.max(1e-4, cz) * tanH);
				const sy = cam.ortho ? cy / cam.halfHeight : cy / (Math.max(1e-4, cz) * tanH);
				return [(sx * 0.5 + 0.5) * tileSize, (0.5 - sy * 0.5) * tileSize, cz];
			};
			const a = proj(i0), b = proj(i1), c = proj(i2);
			if (a[2] <= 0 || b[2] <= 0 || c[2] <= 0) continue;
			const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
			if (Math.abs(area) < 1e-9) continue;
			const ia = 1 / area;
			const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
			const x1 = Math.min(tileSize - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
			const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
			const y1 = Math.min(tileSize - 1, Math.ceil(Math.max(a[1], b[1], c[1])));

			for (let py = y0; py <= y1; py++) {
				for (let px = x0; px <= x1; px++) {
					const sx = px + 0.5, sy = py + 0.5;
					const w0 = ((b[0] - sx) * (c[1] - sy) - (c[0] - sx) * (b[1] - sy)) * ia;
					const w1 = ((c[0] - sx) * (a[1] - sy) - (a[0] - sx) * (c[1] - sy)) * ia;
					const w2 = 1 - w0 - w1;
					if (w0 < 0 || w1 < 0 || w2 < 0) continue;
					const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
					const pi = py * tileSize + px;
					if (z >= depth[pi]) continue;
					depth[pi] = z;

					const wn = norm([
						VN[i0] * w0 + VN[i1] * w1 + VN[i2] * w2,
						VN[i0 + 1] * w0 + VN[i1 + 1] * w1 + VN[i2 + 1] * w2,
						VN[i0 + 2] * w0 + VN[i1 + 2] * w1 + VN[i2 + 2] * w2
					]);
					// Camera-space normal: +X right, +Y up, +Z toward viewer (-f)
					const nx = dot(wn, r);
					const ny = dot(wn, u);
					const nz = Math.max(0, -dot(wn, f));
					out[pi * 4] = Math.round((nx * 0.5 + 0.5) * 255);
					out[pi * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
					out[pi * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
					out[pi * 4 + 3] = 255;
				}
			}
		}
	}
	return out;
}

function postProcessPixelTile(rgba: Uint8Array, size: number, levels: number, addOutline: boolean): void {
	if (levels > 1) {
		const step = 255 / (levels - 1);
		for (let i = 0; i < rgba.length; i += 4) {
			if (rgba[i + 3] < 128) {
				rgba[i] = rgba[i + 1] = rgba[i + 2] = rgba[i + 3] = 0;
			} else {
				rgba[i] = Math.round(Math.round(rgba[i] / step) * step);
				rgba[i + 1] = Math.round(Math.round(rgba[i + 1] / step) * step);
				rgba[i + 2] = Math.round(Math.round(rgba[i + 2] / step) * step);
				rgba[i + 3] = 255;
			}
		}
	}
	if (addOutline) {
		const copy = rgba.slice();
		const isOpaque = (x: number, y: number) => x >= 0 && x < size && y >= 0 && y < size && copy[(y * size + x) * 4 + 3] >= 128;
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				const q = (y * size + x) * 4;
				if (copy[q + 3] >= 128) continue;
				if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
					rgba[q] = 24;
					rgba[q + 1] = 24;
					rgba[q + 2] = 32;
					rgba[q + 3] = 255;
				}
			}
		}
	}
}

export function bakeSpriteSheet(b: Build, opts: SpriteSheetOptions = {}): SpriteSheetResult {
	const tileSize = Math.max(16, Math.min(512, Math.round(opts.tileSize ?? 64)));
	const dirCount: SpriteDirections = opts.directions ?? 8;
	const dirs = DIR_TABLE[dirCount] ?? DIR_TABLE[8];
	const pitch = opts.pitch ?? 30;
	const ortho = opts.ortho !== false;
	const pixelArt = !!opts.pixelArt;
	const levels = opts.colorLevels ?? (pixelArt ? 12 : 0);
	const addOutline = opts.outline ?? pixelArt;
	const wantNormal = opts.normalMap !== false;

	const sceneClips = b.compiled.scene.clips ?? [];
	const selectedClipIds = opts.clips?.length ? opts.clips : sceneClips.map((c) => c.id);

	// Prepare pose sequences: each entry is { clipId, poses: Drawable[][] }
	const sequences: { clipId: string; poses: Drawable[][] }[] = [];
	const allMin: V3 = [...b.min] as V3;
	const allMax: V3 = [...b.max] as V3;

	if (selectedClipIds.length > 0 && sceneClips.length > 0) {
		const rig = buildRig(b);
		for (const cid of selectedClipIds) {
			const def = sceneClips.find((c) => c.id === cid);
			if (!def) throw new Error(`unknown clip "${cid}" (scene clips: ${sceneClips.map((c) => c.id).join(', ')})`);
			const sampled = sampleClip(b, rig, def);
			const fCount = Math.max(1, Math.min(24, opts.frames ?? 6));
			const indices = Array.from({ length: fCount }, (_, i) =>
				fCount === 1 ? 0 : Math.min(sampled.times.length - 1, Math.round((i / fCount) * (sampled.times.length - 1)))
			);
			const poses = indices.map((fi) => poseMeshes(b, rig, sampled, fi));
			for (const ms of poses) {
				for (const m of ms) {
					for (let i = 0; i < m.positions.length; i += 3) {
						for (let a = 0; a < 3; a++) {
							allMin[a] = Math.min(allMin[a], m.positions[i + a]);
							allMax[a] = Math.max(allMax[a], m.positions[i + a]);
						}
					}
				}
			}
			sequences.push({ clipId: cid, poses });
		}
	} else {
		sequences.push({ clipId: 'idle', poses: [b.meshes] });
	}

	const maxCols = Math.max(...sequences.map((s) => s.poses.length));
	const totalRows = sequences.length * dirs.length;
	const width = maxCols * tileSize;
	const height = totalRows * tileSize;

	const colorSheet = new Uint8Array(width * height * 4);
	const normalSheet = wantNormal ? new Uint8Array(width * height * 4) : undefined;
	if (normalSheet) {
		for (let p = 0; p < width * height; p++) {
			normalSheet[p * 4] = 128;
			normalSheet[p * 4 + 1] = 128;
			normalSheet[p * 4 + 2] = 255;
			normalSheet[p * 4 + 3] = 0;
		}
	}

	const shades = shadesOf(b);
	const framesMeta: SpriteFrameMeta[] = [];
	let row = 0;

	for (const seq of sequences) {
		for (const d of dirs) {
			const cam = makeSpriteCamera(d.yaw, pitch, allMin, allMax, ortho);
			for (let col = 0; col < seq.poses.length; col++) {
				const draws = seq.poses[col];
				const tile = rasterize(draws, shades, cam, {
					width: tileSize,
					height: tileSize,
					mode: 'shaded',
					ground: false,
					groundY: 0,
					gridStep: 1,
					groundRadius: 1,
					groundCenter: [0, 0],
					shadow: false,
					ssaa: pixelArt ? 1 : 2,
					background: 'transparent'
				});
				if (pixelArt || levels > 1 || addOutline) {
					postProcessPixelTile(tile.data, tileSize, levels, addOutline);
				}

				const ox = col * tileSize;
				const oy = row * tileSize;
				for (let y = 0; y < tileSize; y++) {
					colorSheet.set(tile.data.subarray(y * tileSize * 4, (y + 1) * tileSize * 4), ((oy + y) * width + ox) * 4);
				}

				if (normalSheet) {
					const nTile = renderCameraSpaceNormals(draws, cam, tileSize);
					for (let y = 0; y < tileSize; y++) {
						normalSheet.set(nTile.subarray(y * tileSize * 4, (y + 1) * tileSize * 4), ((oy + y) * width + ox) * 4);
					}
				}

				framesMeta.push({
					clip: seq.clipId,
					direction: d.name,
					yaw: d.yaw,
					frame: col,
					x: ox,
					y: oy,
					w: tileSize,
					h: tileSize
				});
			}
			row++;
		}
	}

	const fps = 8;
	const atlasJson: Record<string, unknown> = {
		generator: 'clayform',
		name: b.compiled.scene.name,
		width,
		height,
		tileSize,
		directions: dirs.map((d) => d.name),
		pitch,
		ortho,
		pixelArt,
		hasNormalMap: wantNormal,
		fps,
		animations: Object.fromEntries(
			sequences.flatMap((seq) =>
				dirs.map((d) => [
					`${seq.clipId}_${d.name}`,
					framesMeta
						.filter((f) => f.clip === seq.clipId && f.direction === d.name)
						.map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h }))
				])
			)
		),
		frames: framesMeta
	};

	// Build Godot 4 SpriteFrames .tres text resource
	const animBlocks = sequences.flatMap((seq) =>
		dirs.map((d) => {
			const animFrames = framesMeta.filter((f) => f.clip === seq.clipId && f.direction === d.name);
			const subRefs = animFrames
				.map((_, idx) => `{\n"duration": 1.0,\n"texture": SubResource("AtlasTexture_${seq.clipId}_${d.name}_${idx}")\n}`)
				.join(', ');
			return `{\n"frames": [${subRefs}],\n"loop": true,\n"name": &"${seq.clipId}_${d.name}",\n"speed": ${fps}.0\n}`;
		})
	);

	const subResources = framesMeta
		.map(
			(f) =>
				`[sub_resource type="AtlasTexture" id="AtlasTexture_${f.clip}_${f.direction}_${f.frame}"]\natlas = ExtResource("1_sheet")\nregion = Rect2(${f.x}, ${f.y}, ${f.w}, ${f.h})`
		)
		.join('\n\n');

	const godotTres = [
		'[gd_resource type="SpriteFrames" load_steps=2 format=3]',
		'',
		'[ext_resource type="Texture2D" path="res://spritesheet.png" id="1_sheet"]',
		'',
		subResources,
		'',
		'[resource]',
		`animations = [${animBlocks.join(', ')}]`,
		''
	].join('\n');

	return {
		png: encodePng(colorSheet, width, height),
		...(normalSheet ? { normalPng: encodePng(normalSheet, width, height) } : {}),
		width,
		height,
		tileSize,
		columns: maxCols,
		rows: totalRows,
		fps,
		frames: framesMeta,
		atlasJson,
		godotTres
	};
}
