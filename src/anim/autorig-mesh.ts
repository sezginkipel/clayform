/**
 * Auto-Rig Imported Static Meshes (`rigImportedMesh`).
 *
 * Takes any static `.glb` or `.obj` `TriMesh` (from a local AI generator,
 * Meshy/Tripo BYOK, or legacy asset store), normalizes and grounds it on y=0,
 * fits a proportional Clayform skeleton (`biped`, `quadruped`, or `vehicle`)
 * matched to its exact 3D bounding box, assigns smooth 4-joint skinning weights
 * (`JOINTS_0` / `WEIGHTS_0`) per vertex, attaches equipment sockets (`SOCKET_hand_r`,
 * `SOCKET_head`), and produces a full Clayform `Build` ready for `exportGlb`
 * (including `humanoid` / `mixamo` / `unreal` retargeting and `walk`/`run`/`attack`/`jump`/`die` clips!).
 */

import { buildScene, type Build, type MeshData } from '../core/build.js';
import { geometricNormals } from '../core/direct.js';
import { hexToRgb, type V3 } from '../core/math.js';
import type { TriMesh } from '../core/meshload.js';
import { FORMAT, type Clip, type Scene } from '../core/schema.js';

export type AutoRigArchetype = 'biped' | 'quadruped' | 'vehicle';

export interface AutoRigOptions {
	name?: string;
	archetype?: AutoRigArchetype;
	/** Target height (or length for vehicles) in meters (default 1.7 for biped, 1.0 for quadruped, 1.6 for vehicle). */
	targetSize?: number;
	/** Base sRGB hex color applied when imported mesh has no vertex colors (default "#cbd5e1"). */
	color?: string;
	/** Clip types to attach automatically (default: idle, walk, run, attack, jump, die for characters; drive for vehicle). */
	clips?: ('idle' | 'walk' | 'run' | 'attack' | 'jump' | 'die' | 'drive')[];
}

function makeProxyScene(name: string, archetype: AutoRigArchetype, ext: V3, clipsWanted?: AutoRigOptions['clips']): Scene {
	const [w, h, d] = ext;

	if (archetype === 'vehicle') {
		const clips: Clip[] = (clipsWanted ?? ['drive']).map((t) => ({ id: t, type: t }));
		const wheelR = Math.max(0.06, Math.min(h * 0.28, d * 0.16));
		return {
			format: FORMAT,
			name,
			settings: { resolution: 32 },
			parts: [
				{
					id: 'chassis',
					role: 'body',
					shape: { type: 'box', size: [w * 0.85, Math.max(0.1, h - wheelR), d * 0.92] },
					position: [0, wheelR + (h - wheelR) / 2, 0]
				},
				{
					id: 'wheel_front',
					role: 'wheel',
					shape: { type: 'cylinder', radius: wheelR, height: Math.max(0.05, w * 0.18) },
					rotation: [0, 0, 90],
					position: [w * 0.42, wheelR, d * 0.3],
					parent: 'chassis',
					mirror: true,
					separate: true
				},
				{
					id: 'wheel_back',
					role: 'wheel',
					shape: { type: 'cylinder', radius: wheelR, height: Math.max(0.05, w * 0.18) },
					rotation: [0, 0, 90],
					position: [w * 0.42, wheelR, -d * 0.3],
					parent: 'chassis',
					mirror: true,
					separate: true
				}
			],
			clips
		};
	}

	if (archetype === 'quadruped') {
		const clips: Clip[] = (clipsWanted ?? ['idle', 'walk', 'run', 'jump', 'die']).map((t) => ({ id: t, type: t }));
		const legH = h * 0.46;
		const bodyY = legH + h * 0.18;
		return {
			format: FORMAT,
			name,
			settings: { resolution: 32 },
			parts: [
				{
					id: 'torso',
					role: 'body',
					shape: { type: 'capsule', length: Math.max(0.2, d * 0.62), radius: Math.max(0.06, w * 0.28) },
					rotation: [90, 0, 0],
					position: [0, bodyY, 0]
				},
				{
					id: 'head',
					role: 'head',
					socket: 'head',
					shape: { type: 'sphere', radius: Math.max(0.06, h * 0.16) },
					attach: { to: 'torso', side: 'front', offset: [0, 0.35], embed: 0.25 }
				},
				{
					id: 'tail',
					role: 'tail',
					shape: { type: 'capsule', length: Math.max(0.12, d * 0.28), radius: Math.max(0.02, w * 0.08) },
					rotation: [-55, 0, 0],
					attach: { to: 'torso', side: 'back', offset: [0, 0.2], embed: 0.25 }
				},
				{
					id: 'leg_front',
					role: 'leg',
					shape: { type: 'capsule', length: legH, radius: Math.max(0.03, w * 0.1) },
					attach: { to: 'torso', side: 'bottom', offset: [0.55, 0.55], embed: 0.15 },
					mirror: true
				},
				{
					id: 'leg_back',
					role: 'leg',
					shape: { type: 'capsule', length: legH, radius: Math.max(0.03, w * 0.1) },
					attach: { to: 'torso', side: 'bottom', offset: [0.55, -0.55], embed: 0.15 },
					mirror: true
				}
			],
			clips
		};
	}

	// Default: humanoid biped matched to [w, h, d]
	const clips: Clip[] = (clipsWanted ?? ['idle', 'walk', 'run', 'attack', 'jump', 'die']).map((t) => ({ id: t, type: t }));
	const legLen = h * 0.46;
	const torsoH = h * 0.3;
	const headR = Math.max(0.06, h * 0.11);
	const armSpan = Math.max(w * 0.32, h * 0.26);

	return {
		format: FORMAT,
		name,
		settings: { resolution: 32 },
		parts: [
			{
				id: 'torso',
				role: 'body',
				shape: { type: 'capsule', length: torsoH, radius: Math.max(0.06, Math.min(w * 0.22, d * 0.38)) },
				position: [0, legLen + torsoH * 0.5, 0]
			},
			{
				id: 'head',
				role: 'head',
				socket: 'head',
				shape: { type: 'sphere', radius: headR },
				attach: { to: 'torso', side: 'top', embed: 0.15 }
			},
			{
				id: 'arm',
				role: 'arm',
				shape: { type: 'capsule', length: armSpan * 0.58, radius: Math.max(0.025, h * 0.04) },
				rotation: [0, 0, -45],
				attach: { to: 'torso', side: 'left', offset: [0, 0.55], embed: 0.2 },
				mirror: true
			},
			{
				id: 'forearm',
				role: 'arm',
				socket: 'hand',
				shape: { type: 'capsule', length: armSpan * 0.52, radius: Math.max(0.022, h * 0.035) },
				rotation: [0, 0, -55],
				attach: { to: 'arm', side: 'bottom', embed: 0.2 }
			},
			{
				id: 'thigh',
				role: 'leg',
				shape: { type: 'capsule', length: legLen * 0.54, radius: Math.max(0.035, h * 0.055) },
				attach: { to: 'torso', side: 'bottom', offset: [0.48, 0], embed: 0.15 },
				mirror: true
			},
			{
				id: 'shin',
				role: 'leg',
				shape: { type: 'capsule', length: legLen * 0.52, radius: Math.max(0.03, h * 0.045) },
				attach: { to: 'thigh', side: 'bottom', embed: 0.18 }
			}
		],
		clips
	};
}

/** Distance from point P to segment A–B. */
function distToSegment(px: number, py: number, pz: number, a: V3, b: V3): number {
	const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
	const apx = px - a[0], apy = py - a[1], apz = pz - a[2];
	const len2 = abx * abx + aby * aby + abz * abz;
	const t = len2 > 1e-9 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / len2)) : 0;
	return Math.hypot(apx - abx * t, apy - aby * t, apz - abz * t);
}

/**
 * Automatically rig a static `TriMesh` into an animated, socket-equipped Clayform `Build`.
 */
export function rigImportedMesh(rawMesh: TriMesh, opts: AutoRigOptions = {}): Build {
	// Compact unreferenced vertices (common when multi-primitive GLBs share one POSITION buffer)
	const remap = new Int32Array(rawMesh.positions.length / 3).fill(-1);
	const cPos: number[] = [];
	const cIdx: number[] = [];
	for (let t = 0; t < rawMesh.indices.length; t += 3) {
		const i0 = rawMesh.indices[t], i1 = rawMesh.indices[t + 1], i2 = rawMesh.indices[t + 2];
		if (i0 === i1 || i1 === i2 || i2 === i0) continue;
		const mapV = (oldV: number) => {
			if (remap[oldV] >= 0) return remap[oldV];
			const nv = cPos.length / 3;
			remap[oldV] = nv;
			cPos.push(rawMesh.positions[oldV * 3], rawMesh.positions[oldV * 3 + 1], rawMesh.positions[oldV * 3 + 2]);
			return nv;
		};
		cIdx.push(mapV(i0), mapV(i1), mapV(i2));
	}
	const mesh: TriMesh = cIdx.length
		? { positions: new Float32Array(cPos), indices: new Uint32Array(cIdx), min: rawMesh.min, max: rawMesh.max }
		: rawMesh;

	const archetype: AutoRigArchetype = opts.archetype ?? 'biped';
	const name = opts.name ?? 'RiggedMesh';
	const defaultTarget = archetype === 'biped' ? 1.7 : archetype === 'quadruped' ? 1.0 : 1.6;
	const targetSize = opts.targetSize ?? defaultTarget;

	const rawExt: V3 = [
		Math.max(1e-5, mesh.max[0] - mesh.min[0]),
		Math.max(1e-5, mesh.max[1] - mesh.min[1]),
		Math.max(1e-5, mesh.max[2] - mesh.min[2])
	];
	// Scale by height for biped/quadruped, or longest horizontal axis for vehicle
	const refSpan = archetype === 'vehicle' ? Math.max(rawExt[0], rawExt[2]) : rawExt[1];
	const k = targetSize / refSpan;
	const cx = (mesh.min[0] + mesh.max[0]) * 0.5;
	const cz = (mesh.min[2] + mesh.max[2]) * 0.5;
	const minY = mesh.min[1];

	const vn = mesh.positions.length / 3;
	const positions = new Float32Array(mesh.positions.length);
	const scaledMin: V3 = [Infinity, Infinity, Infinity];
	const scaledMax: V3 = [-Infinity, -Infinity, -Infinity];

	for (let i = 0; i < mesh.positions.length; i += 3) {
		const x = (mesh.positions[i] - cx) * k;
		const y = (mesh.positions[i + 1] - minY) * k; // grounded at y = 0
		const z = (mesh.positions[i + 2] - cz) * k;
		positions[i] = x;
		positions[i + 1] = y;
		positions[i + 2] = z;
		if (x < scaledMin[0]) scaledMin[0] = x;
		if (y < scaledMin[1]) scaledMin[1] = y;
		if (z < scaledMin[2]) scaledMin[2] = z;
		if (x > scaledMax[0]) scaledMax[0] = x;
		if (y > scaledMax[1]) scaledMax[1] = y;
		if (z > scaledMax[2]) scaledMax[2] = z;
	}

	const ext: V3 = [
		Math.max(0.08, scaledMax[0] - scaledMin[0]),
		Math.max(0.08, scaledMax[1] - scaledMin[1]),
		Math.max(0.08, scaledMax[2] - scaledMin[2])
	];

	const proxyScene = makeProxyScene(name, archetype, ext, opts.clips);
	const proxyBuild = buildScene(proxyScene, { resolution: 32, ao: false });
	const prims = proxyBuild.compiled.prims;

	// Build bone segments from each prim's pivot to its center/opposite end for smooth skinning
	const boneSegs = prims.map((pr) => {
		const center: V3 = [(pr.min[0] + pr.max[0]) * 0.5, (pr.min[1] + pr.max[1]) * 0.5, (pr.min[2] + pr.max[2]) * 0.5];
		const tip: V3 = [
			center[0] + (center[0] - pr.pivot[0]) * 0.85,
			center[1] + (center[1] - pr.pivot[1]) * 0.85,
			center[2] + (center[2] - pr.pivot[2]) * 0.85
		];
		const radius = Math.max(0.04, Math.min(pr.max[0] - pr.min[0], pr.max[1] - pr.min[1], pr.max[2] - pr.min[2]) * 0.65);
		return { index: pr.index, a: pr.pivot, b: tip, radius, signX: Math.sign(center[0]) };
	});

	const joints = new Uint16Array(vn * 4);
	const weights = new Float32Array(vn * 4);
	const vertPrim = new Int32Array(vn);
	const sigma = Math.max(0.05, Math.max(...ext) * 0.09);

	for (let v = 0; v < vn; v++) {
		const vx = positions[v * 3];
		const vy = positions[v * 3 + 1];
		const vz = positions[v * 3 + 2];

		const scored: { idx: number; w: number }[] = [];
		for (const seg of boneSegs) {
			// Prevent left limbs from grabbing right-side vertices across x=0
			if (seg.signX !== 0 && vx * seg.signX < -ext[0] * 0.04) continue;
			const d = Math.max(0, distToSegment(vx, vy, vz, seg.a, seg.b) - seg.radius * 0.35);
			const w = Math.exp(-(d * d) / (2 * sigma * sigma)) + 1e-6 / (1 + d * 10);
			scored.push({ idx: seg.index, w });
		}
		scored.sort((a, b) => b.w - a.w);
		const top = scored.slice(0, 4);
		// Keep weights concentrated on top 2 joints for crisp limb bends without candy-wrapper collapse
		if (top.length > 2) {
			top[2].w *= 0.15;
			if (top[3]) top[3].w *= 0.05;
		}
		const sum = top.reduce((acc, it) => acc + it.w, 0) || 1;
		vertPrim[v] = top[0]?.idx ?? 0;
		for (let j = 0; j < 4; j++) {
			if (top[j]) {
				joints[v * 4 + j] = top[j].idx;
				weights[v * 4 + j] = top[j].w / sum;
			}
		}
	}

	const indices = new Uint32Array(mesh.indices);
	const normals = geometricNormals(positions, indices);
	const rgb = hexToRgb(opts.color ?? '#cbd5e1');
	const colors = new Float32Array(vn * 3);
	for (let v = 0; v < vn; v++) {
		colors[v * 3] = rgb[0];
		colors[v * 3 + 1] = rgb[1];
		colors[v * 3 + 2] = rgb[2];
	}
	const ao = new Float32Array(vn).fill(0.95);
	const triCount = indices.length / 3;
	const triPrim = new Int32Array(triCount);
	for (let t = 0; t < triCount; t++) {
		triPrim[t] = vertPrim[indices[t * 3]] ?? 0;
	}

	const riggedMesh: MeshData = {
		name: 'body',
		positions,
		normals,
		colors,
		ao,
		indices,
		triPrim,
		vertPrim,
		joints,
		weights,
		prim: -1
	};

	return {
		...proxyBuild,
		meshes: [riggedMesh],
		min: scaledMin,
		max: scaledMax,
		stats: {
			...proxyBuild.stats,
			triangles: triCount,
			vertices: vn
		}
	};
}
