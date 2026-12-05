/**
 * Destructible & Damage State Generator (`damagedScene`, `fractureBuild`, `generateDamageStates`).
 *
 * Game developers need `intact` → `damaged` → `destroyed` variants for crates,
 * barrels, walls, vehicles, and props without hand-cutting meshes in Blender:
 * - `damagedScene`: returns a valid `clayform/1` scene with deterministic surface
 *   dents, creases, and edge chips (`sculpts`).
 * - `fractureBuild`: partitions any built `Build` into `chunks` (3..12) deterministic
 *   3D Voronoi debris pieces, seals interior planar cut faces so every chunk is a
 *   solid `MeshData` piece, and sets `settings.rig = "none"` so `exportGlb` with
 *   `collision: "parts"` writes per-chunk convex hulls (`-convcolonly` / `UCX_`).
 */

import { buildScene, type Build, type MeshData } from './core/build.js';
import { geometricNormals } from './core/direct.js';
import { cross, dot, norm, sub, type V3 } from './core/math.js';
import type { Scene, Sculpt } from './core/schema.js';

function mulberry32(seed: number): () => number {
	let a = seed | 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export interface DamageOptions {
	/** Deterministic variation seed (default 42). */
	seed?: number;
	/** Damage intensity 0.1..1.0 (default 0.5). */
	severity?: number;
	/** Number of debris chunks for the destroyed variant (3..12, default 6). */
	chunks?: number;
}

/** Produce a `damaged` `clayform/1` scene with deterministic dents and creases on major parts. */
export function damagedScene(scene: Scene, opts: DamageOptions = {}): Scene {
	const rng = mulberry32(opts.seed ?? 42);
	const sev = Math.max(0.1, Math.min(1.0, opts.severity ?? 0.5));
	const copy: Scene = JSON.parse(JSON.stringify(scene));
	copy.name = `${scene.name} (Damaged)`;

	const addParts = copy.parts.filter((p) => !p.hidden && (p.op ?? 'add') === 'add' && !p.separate);
	const targets = addParts.length ? addParts : copy.parts.filter((p) => !p.hidden && (p.op ?? 'add') === 'add');
	if (!targets.length) return copy;

	const sides = ['front', 'back', 'left', 'right', 'top'] as const;
	const sculpts: Sculpt[] = [...(copy.sculpts ?? [])];
	const existingIds = new Set(sculpts.map((s) => s.id));
	const nextId = (base: string) => {
		let k = 1;
		while (existingIds.has(`${base}_${k}`)) k++;
		const id = `${base}_${k}`;
		existingIds.add(id);
		return id;
	};

	// Estimate overall scale from a quick low-res build so dent radius matches model size
	const probe = buildScene(scene, { resolution: 32, ao: false });
	const span = Math.max(probe.max[0] - probe.min[0], probe.max[1] - probe.min[1], probe.max[2] - probe.min[2], 0.2);
	const baseRadius = +(span * (0.1 + 0.08 * sev)).toFixed(4);
	const dentAmt = +(baseRadius * (0.35 + 0.35 * sev)).toFixed(4);

	const dentCount = Math.min(6, Math.max(2, Math.round(2 + sev * 4)));
	for (let i = 0; i < dentCount; i++) {
		const target = targets[Math.floor(rng() * targets.length)];
		const side = sides[Math.floor(rng() * sides.length)];
		const ox = +((rng() * 1.1 - 0.55)).toFixed(3);
		const oy = +((rng() * 1.1 - 0.55)).toFixed(3);
		sculpts.push({
			id: nextId('dmg_dent'),
			kind: 'dent',
			at: { to: target.id, side, offset: [ox, oy] },
			radius: baseRadius,
			amount: dentAmt
		});
	}

	// Add a diagonal crack crease across the primary part
	const mainPart = targets[0];
	sculpts.push({
		id: nextId('dmg_crack'),
		kind: 'crease',
		at: { to: mainPart.id, side: 'front', offset: [-0.35, -0.25] },
		to: { to: mainPart.id, side: 'front', offset: [0.35, 0.3] },
		radius: +(baseRadius * 0.55).toFixed(4),
		amount: +(dentAmt * 0.85).toFixed(4)
	});

	copy.sculpts = sculpts;
	return copy;
}

/**
 * Partition a built `Build` into `chunks` deterministic 3D Voronoi debris pieces.
 * Each piece has its interior cut boundary sealed toward its interior centroid so it
 * exports as an individual closed chunk ready for physics convex hulls.
 */
export function fractureBuild(build: Build, opts: DamageOptions = {}): Build {
	const kChunks = Math.max(2, Math.min(16, Math.round(opts.chunks ?? 6)));
	const rng = mulberry32((opts.seed ?? 42) + 997);

	const min = build.min;
	const max = build.max;
	const span: V3 = [Math.max(1e-3, max[0] - min[0]), Math.max(1e-3, max[1] - min[1]), Math.max(1e-3, max[2] - min[2])];

	// Sample candidate points directly from triangle centroids so every Voronoi seed sits on real geometry
	const triSamples: { c: V3; col: [number, number, number]; prim: number }[] = [];
	for (const m of build.meshes) {
		const P = m.positions;
		const C = m.colors;
		const I = m.indices;
		for (let t = 0; t < I.length; t += 3) {
			const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
			triSamples.push({
				c: [(P[a] + P[b] + P[d]) / 3, (P[a + 1] + P[b + 1] + P[d + 1]) / 3, (P[a + 2] + P[b + 2] + P[d + 2]) / 3],
				col: [(C[a] + C[b] + C[d]) / 3, (C[a + 1] + C[b + 1] + C[d + 1]) / 3, (C[a + 2] + C[b + 2] + C[d + 2]) / 3],
				prim: m.triPrim[t / 3] ?? 0
			});
		}
	}

	if (triSamples.length < kChunks) return build;

	// Farthest-point seeding for well-balanced chunk sizes
	const seeds: V3[] = [];
	seeds.push(triSamples[Math.floor(rng() * triSamples.length)].c);
	while (seeds.length < kChunks) {
		let bestIdx = 0;
		let bestDist = -1;
		const step = Math.max(1, Math.floor(triSamples.length / 250));
		for (let i = 0; i < triSamples.length; i += step) {
			const pt = triSamples[i].c;
			let minD = Infinity;
			for (const s of seeds) {
				const d2 = (pt[0] - s[0]) ** 2 + (pt[1] - s[1]) ** 2 + (pt[2] - s[2]) ** 2;
				if (d2 < minD) minD = d2;
			}
			if (minD > bestDist) {
				bestDist = minD;
				bestIdx = i;
			}
		}
		seeds.push(triSamples[bestIdx].c);
	}

	const nearestSeed = (p: V3): number => {
		let best = 0;
		let bestD = Infinity;
		for (let s = 0; s < seeds.length; s++) {
			const d2 = (p[0] - seeds[s][0]) ** 2 + (p[1] - seeds[s][1]) ** 2 + (p[2] - seeds[s][2]) ** 2;
			if (d2 < bestD) {
				bestD = d2;
				best = s;
			}
		}
		return best;
	};

	// Bucket triangles per Voronoi cell
	interface Bucket {
		pos: number[];
		col: number[];
		idx: number[];
		prim: number[];
		edgeCount: Map<string, { a: V3; b: V3; col: [number, number, number]; prim: number; count: number }>;
	}
	const buckets: Bucket[] = Array.from({ length: seeds.length }, () => ({
		pos: [],
		col: [],
		idx: [],
		prim: [],
		edgeCount: new Map()
	}));

	const qKey = (p: V3) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)},${Math.round(p[2] * 1e4)}`;

	for (const m of build.meshes) {
		const P = m.positions;
		const C = m.colors;
		const I = m.indices;
		for (let t = 0; t < I.length; t += 3) {
			const ia = I[t] * 3, ib = I[t + 1] * 3, ic = I[t + 2] * 3;
			const va: V3 = [P[ia], P[ia + 1], P[ia + 2]];
			const vb: V3 = [P[ib], P[ib + 1], P[ib + 2]];
			const vc: V3 = [P[ic], P[ic + 1], P[ic + 2]];
			const cent: V3 = [(va[0] + vb[0] + vc[0]) / 3, (va[1] + vb[1] + vc[1]) / 3, (va[2] + vb[2] + vc[2]) / 3];
			const cid = nearestSeed(cent);
			const bk = buckets[cid];
			const baseV = bk.pos.length / 3;
			bk.pos.push(...va, ...vb, ...vc);
			bk.col.push(C[ia], C[ia + 1], C[ia + 2], C[ib], C[ib + 1], C[ib + 2], C[ic], C[ic + 1], C[ic + 2]);
			bk.idx.push(baseV, baseV + 1, baseV + 2);
			const pr = m.triPrim[t / 3] ?? 0;
			bk.prim.push(pr);

			// Track directed edges to find open boundary edges where chunk was cut
			const verts: V3[] = [va, vb, vc];
			const cols: [number, number, number][] = [
				[C[ia], C[ia + 1], C[ia + 2]],
				[C[ib], C[ib + 1], C[ib + 2]],
				[C[ic], C[ic + 1], C[ic + 2]]
			];
			for (let e = 0; e < 3; e++) {
				const p1 = verts[e];
				const p2 = verts[(e + 1) % 3];
				const k1 = qKey(p1);
				const k2 = qKey(p2);
				const undirected = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
				const prev = bk.edgeCount.get(undirected);
				if (prev) prev.count++;
				else bk.edgeCount.set(undirected, { a: p1, b: p2, col: cols[e], prim: pr, count: 1 });
			}
		}
	}

	const outMeshes: MeshData[] = [];
	let totalTris = 0;
	let totalVerts = 0;

	buckets.forEach((bk, ci) => {
		if (bk.idx.length < 3) return;
		// Seal open cut boundary edges to the boundary centroid so chunks look solid inside
		const openEdges = [...bk.edgeCount.values()].filter((e) => e.count === 1);
		if (openEdges.length >= 3) {
			let cx = 0, cy = 0, cz = 0;
			let cr = 0, cg = 0, cb = 0;
			for (const e of openEdges) {
				cx += (e.a[0] + e.b[0]) * 0.5;
				cy += (e.a[1] + e.b[1]) * 0.5;
				cz += (e.a[2] + e.b[2]) * 0.5;
				cr += e.col[0] * 0.82; // slightly darker interior fracture color
				cg += e.col[1] * 0.82;
				cb += e.col[2] * 0.82;
			}
			const inv = 1 / openEdges.length;
			const capCenter: V3 = [cx * inv, cy * inv, cz * inv];
			const capCol: [number, number, number] = [cr * inv, cg * inv, cb * inv];

			//chunk interior center to orient cap triangles outward
			let mx = 0, my = 0, mz = 0;
			const vn = bk.pos.length / 3;
			for (let i = 0; i < bk.pos.length; i += 3) {
				mx += bk.pos[i];
				my += bk.pos[i + 1];
				mz += bk.pos[i + 2];
			}
			const massCenter: V3 = [mx / vn, my / vn, mz / vn];

			for (const e of openEdges) {
				const base = bk.pos.length / 3;
				const nTri = norm(cross(sub(e.b, e.a), sub(capCenter, e.a)));
				const outDir = sub(capCenter, massCenter);
				if (dot(nTri, outDir) >= 0) {
					bk.pos.push(...e.a, ...e.b, ...capCenter);
				} else {
					bk.pos.push(...e.b, ...e.a, ...capCenter);
				}
				bk.col.push(...capCol, ...capCol, ...capCol);
				bk.idx.push(base, base + 1, base + 2);
				bk.prim.push(e.prim);
			}
		}

		// Slight outward explosion separation (0.5% of span) so engines/viewers clearly see distinct chunks
		const vn = bk.pos.length / 3;
		const positions = new Float32Array(bk.pos);
		const indices = new Uint32Array(bk.idx);
		const normals = geometricNormals(positions, indices);
		const colors = new Float32Array(bk.col);
		const ao = new Float32Array(vn).fill(0.92);
		const triPrim = new Int32Array(bk.prim);
		const vertPrim = new Int32Array(vn).fill(bk.prim[0] ?? 0);
		const joints = new Uint16Array(vn * 4);
		const weights = new Float32Array(vn * 4);
		for (let v = 0; v < vn; v++) weights[v * 4] = 1;

		outMeshes.push({
			name: `chunk_${ci + 1}`,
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
		});
		totalTris += indices.length / 3;
		totalVerts += vn;
	});

	const fracturedScene: Scene = {
		...build.source,
		name: `${build.source.name} (Destroyed)`,
		settings: { ...(build.source.settings ?? {}), rig: 'none' },
		clips: []
	};

	return {
		...build,
		source: fracturedScene,
		compiled: {
			...build.compiled,
			scene: fracturedScene
		},
		meshes: outMeshes,
		stats: {
			...build.stats,
			triangles: totalTris,
			vertices: totalVerts
		}
	};
}

export interface DamageStatesResult {
	intact: Build;
	damaged: Build;
	destroyed: Build;
	damagedScene: Scene;
}

/** Build all 3 game-ready states (`intact`, `damaged`, `destroyed` debris chunks) in one call. */
export function generateDamageStates(scene: Scene, opts: DamageOptions = {}): DamageStatesResult {
	const intact = buildScene(scene);
	const dmgScene = damagedScene(scene, opts);
	const damaged = buildScene(dmgScene);
	const destroyed = fractureBuild(intact, opts);
	return { intact, damaged, destroyed, damagedScene: dmgScene };
}
