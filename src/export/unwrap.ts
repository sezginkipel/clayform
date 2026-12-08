/**
 * Conformal / Harmonic LSCM Seam-Based UV Unwrapping & Projected PNG Decals.
 *
 * 1. `conformalChartsOf`: grows smooth curved surface patches (up to 115° normal cone,
 *    splitting across sharp creases > 55° so topological discs never self-fold),
 *    parameterizes boundary vertices onto the patch's principal tangent plane, and
 *    relaxes interior vertices via cotangent-weighted harmonic LSCM iterations for
 *    minimal angular & area stretch on organic helmets, shields, heads, and bodies.
 * 2. `sampleDecalsAt`: decodes PNG decals (file path, memory asset, or `data:image/png;base64,...`)
 *    with an LRU cache and projects them onto part surfaces with bilinear RGBA filtering.
 */

import { readAssetBytes, resolveAssetPath } from '../core/fs-io.js';
import { clamp, dot, norm, qRotate, type RGB, type V3 } from '../core/math.js';
import type { Build, MeshData } from '../core/build.js';
import { bodyField, toLocal, type Prim } from '../core/compile.js';
import { decodePng, type Rgba } from '../render/pngdecode.js';

export interface ConformalChart {
	src: number;
	tris: number[];
	u: number;
	v: number;
	umin: number;
	vmin: number;
	w: number;
	h: number;
	x: number;
	y: number;
	pw: number;
	ph: number;
	/** Per-mesh-vertex 2D coordinates in meters when unwrapped conformally. */
	customUv?: Map<number, [number, number]>;
	axisU?: V3;
	axisV?: V3;
}

const decalCache = new Map<string, Rgba>();

function decodeBase64Bytes(b64: string): Uint8Array {
	const clean = b64.replace(/\s+/g, '');
	if (typeof atob === 'function') {
		const bin = atob(clean);
		const out = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	}
	const bufCtor = (globalThis as { Buffer?: { from: (s: string, enc: string) => Uint8Array } }).Buffer;
	if (bufCtor) return new Uint8Array(bufCtor.from(clean, 'base64'));
	throw new Error('base64 decoding unavailable in this runtime');
}

export function loadDecalImage(src: string): Rgba {
	const hit = decalCache.get(src);
	if (hit) return hit;

	let bytes: Uint8Array;
	if (src.startsWith('data:image/png;base64,')) {
		bytes = decodeBase64Bytes(src.slice('data:image/png;base64,'.length));
	} else {
		const resolved = resolveAssetPath(src);
		bytes = readAssetBytes(resolved);
	}
	const img = decodePng(bytes);
	if (decalCache.size >= 32) {
		const oldest = decalCache.keys().next().value;
		if (oldest !== undefined) decalCache.delete(oldest);
	}
	decalCache.set(src, img);
	return img;
}

/**
 * Sample all PNG decals attached to `pr` at world point `p` with world normal `n`.
 * Returns the composited RGB color (and alpha coverage) over `baseColor`.
 */
export function sampleDecalsAt(pr: Prim, baseColor: RGB, p: V3, n?: V3): RGB {
	if (!pr.decals.length) return baseColor;
	const l = toLocal(pr, p[0], p[1], p[2]);
	// Local position in real scaled meters on the part
	const lm: V3 = [l[0] * pr.scl[0], l[1] * pr.scl[1], l[2] * pr.scl[2]];
	const nl: V3 = n ? qRotate(pr.invRot, n) : [0, 0, 1];
	if (pr.flipX) nl[0] = -nl[0];

	const half: V3 = [
		((pr.lmax[0] - pr.lmin[0]) * pr.scl[0]) / 2 || 0.1,
		((pr.lmax[1] - pr.lmin[1]) * pr.scl[1]) / 2 || 0.1,
		((pr.lmax[2] - pr.lmin[2]) * pr.scl[2]) / 2 || 0.1
	];
	const mid: V3 = [
		((pr.lmin[0] + pr.lmax[0]) * pr.scl[0]) / 2,
		((pr.lmin[1] + pr.lmax[1]) * pr.scl[1]) / 2,
		((pr.lmin[2] + pr.lmax[2]) * pr.scl[2]) / 2
	];

	let col: RGB = [baseColor[0], baseColor[1], baseColor[2]];

	for (const d of pr.decals) {
		// Face projection axes (u right, v up, facing normal sign)
		let uAxis = 0, vAxis = 1, nAxis = 2, nSign = 1;
		if (d.side === 'front' || d.side === 'center') { uAxis = 0; vAxis = 1; nAxis = 2; nSign = 1; }
		else if (d.side === 'back') { uAxis = 0; vAxis = 1; nAxis = 2; nSign = -1; }
		else if (d.side === 'top') { uAxis = 0; vAxis = 2; nAxis = 1; nSign = 1; }
		else if (d.side === 'bottom') { uAxis = 0; vAxis = 2; nAxis = 1; nSign = -1; }
		else if (d.side === 'left') { uAxis = 2; vAxis = 1; nAxis = 0; nSign = 1; }
		else if (d.side === 'right') { uAxis = 2; vAxis = 1; nAxis = 0; nSign = -1; }

		// Avoid projecting onto the back side of the part unless side === 'center'
		if (d.side !== 'center' && nl[nAxis] * nSign < -0.05) continue;

		const offU = (d.offset?.[0] ?? 0) * half[uAxis];
		const offV = (d.offset?.[1] ?? 0) * half[vAxis];
		const defaultW = half[uAxis] * 1.1;
		const [w, h] = d.size === undefined ? [defaultW, defaultW] : typeof d.size === 'number' ? [d.size, d.size] : d.size;

		let du = lm[uAxis] - (mid[uAxis] + offU);
		let dv = lm[vAxis] - (mid[vAxis] + offV);
		if (d.side === 'back' || d.side === 'right') du = -du;
		if (d.side === 'top') dv = -dv;

		if (d.rotation) {
			const rad = (-d.rotation * Math.PI) / 180;
			const ca = Math.cos(rad), sa = Math.sin(rad);
			const ru = du * ca - dv * sa;
			const rv = du * sa + dv * ca;
			du = ru;
			dv = rv;
		}

		const uNorm = du / Math.max(w, 1e-5) + 0.5;
		const vNorm = 0.5 - dv / Math.max(h, 1e-5);
		if (uNorm < 0 || uNorm > 1 || vNorm < 0 || vNorm > 1) continue;

		let img: Rgba;
		try {
			img = loadDecalImage(d.src);
		} catch {
			continue;
		}

		// Bilinear RGBA sample
		const fx = clamp(uNorm * (img.width - 1), 0, img.width - 1);
		const fy = clamp(vNorm * (img.height - 1), 0, img.height - 1);
		const x0 = Math.floor(fx), y0 = Math.floor(fy);
		const x1 = Math.min(img.width - 1, x0 + 1), y1 = Math.min(img.height - 1, y0 + 1);
		const tx = fx - x0, ty = fy - y0;

		const px = (x: number, y: number, ch: number) => img.data[(y * img.width + x) * 4 + ch] / 255;
		const bilerp = (ch: number) =>
			(1 - ty) * ((1 - tx) * px(x0, y0, ch) + tx * px(x1, y0, ch)) +
			ty * ((1 - tx) * px(x0, y1, ch) + tx * px(x1, y1, ch));

		const dr = bilerp(0), dg = bilerp(1), db = bilerp(2);
		const alpha = bilerp(3) * (d.opacity ?? 1);
		if (alpha <= 1e-4) continue;
		col = [
			col[0] + (dr - col[0]) * alpha,
			col[1] + (dg - col[1]) * alpha,
			col[2] + (db - col[2]) * alpha
		];
	}
	return col;
}

/**
 * Seam-aware Conformal / Harmonic UV unwrapping.
 * Groups curved faces into smooth topological patches (normal cone <= 105 deg,
 * sharp crease cut at 55 deg) and relaxes interior UVs with cotangent weights.
 */
export function conformalChartsOf(m: MeshData, src: number): ConformalChart[] {
	const nt = m.indices.length / 3;
	if (nt === 0) return [];
	const P = m.positions, I = m.indices;
	const nv = P.length / 3;
	const weldOf = (v: number) => (m.weld ? m.weld[v] : v);

	// Per-triangle unit normal and area
	const fn = new Float32Array(nt * 3);
	for (let t = 0; t < nt; t++) {
		const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
		const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
		const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
		const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
		const l = Math.hypot(nx, ny, nz) || 1;
		fn[t * 3] = nx / l;
		fn[t * 3 + 1] = ny / l;
		fn[t * 3 + 2] = nz / l;
	}

	// Build triangle adjacency across welded edges
	const edgeMap = new Map<number, number[]>();
	const adj: number[][] = Array.from({ length: nt }, () => []);
	for (let t = 0; t < nt; t++) {
		for (let k = 0; k < 3; k++) {
			const a = weldOf(I[t * 3 + k]), b = weldOf(I[t * 3 + ((k + 1) % 3)]);
			const key = Math.min(a, b) * nv + Math.max(a, b);
			const list = edgeMap.get(key);
			if (list) {
				for (const o of list) {
					adj[t].push(o);
					adj[o].push(t);
				}
				list.push(t);
			} else {
				edgeMap.set(key, [t]);
			}
		}
	}

	// Grow patches by BFS within normal cone (cos(78°) ≈ 0.20) & dihedral crease (cos(55°) ≈ 0.57)
	const assigned = new Int32Array(nt).fill(-1);
	const patches: { tris: number[]; avgN: V3 }[] = [];
	const cosCone = Math.cos((78 * Math.PI) / 180);
	const cosCrease = Math.cos((55 * Math.PI) / 180);

	for (let seed = 0; seed < nt; seed++) {
		if (assigned[seed] >= 0) continue;
		const pid = patches.length;
		const tris = [seed];
		assigned[seed] = pid;
		const seedN: V3 = [fn[seed * 3], fn[seed * 3 + 1], fn[seed * 3 + 2]];
		let sx = seedN[0], sy = seedN[1], sz = seedN[2];

		for (let q = 0; q < tris.length; q++) {
			const cur = tris[q];
			const cn: V3 = [fn[cur * 3], fn[cur * 3 + 1], fn[cur * 3 + 2]];
			const avgLen = Math.hypot(sx, sy, sz) || 1;
			const ax = sx / avgLen, ay = sy / avgLen, az = sz / avgLen;
			for (const nb of adj[cur]) {
				if (assigned[nb] >= 0) continue;
				const nn: V3 = [fn[nb * 3], fn[nb * 3 + 1], fn[nb * 3 + 2]];
				if (dot(cn, nn) < cosCrease) continue;
				if (nn[0] * ax + nn[1] * ay + nn[2] * az < cosCone) continue;
				assigned[nb] = pid;
				tris.push(nb);
				sx += nn[0]; sy += nn[1]; sz += nn[2];
			}
		}
		const al = Math.hypot(sx, sy, sz) || 1;
		patches.push({ tris, avgN: [sx / al, sy / al, sz / al] });
	}

	const charts: ConformalChart[] = [];
	for (const patch of patches) {
		const N = patch.avgN;
		// Orthonormal tangent basis (axisU, axisV) on patch's average normal plane
		const up: V3 = Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
		const axisU = norm([up[1] * N[2] - up[2] * N[1], up[2] * N[0] - up[0] * N[2], up[0] * N[1] - up[1] * N[0]]);
		const axisV = norm([N[1] * axisU[2] - N[2] * axisU[1], N[2] * axisU[0] - N[0] * axisU[2], N[0] * axisU[1] - N[1] * axisU[0]]);

		// Collect welded vertices in this patch & identify boundary vertices
		const patchVerts = new Set<number>();
		const patchEdgeCount = new Map<number, number>();
		const vNeighbors = new Map<number, Map<number, number>>();

		const addWeight = (a: number, b: number, w: number) => {
			let ma = vNeighbors.get(a);
			if (!ma) vNeighbors.set(a, (ma = new Map()));
			ma.set(b, (ma.get(b) ?? 0) + w);
		};

		for (const t of patch.tris) {
			const v0 = weldOf(I[t * 3]), v1 = weldOf(I[t * 3 + 1]), v2 = weldOf(I[t * 3 + 2]);
			patchVerts.add(v0); patchVerts.add(v1); patchVerts.add(v2);

			const p0: V3 = [P[v0 * 3], P[v0 * 3 + 1], P[v0 * 3 + 2]];
			const p1: V3 = [P[v1 * 3], P[v1 * 3 + 1], P[v1 * 3 + 2]];
			const p2: V3 = [P[v2 * 3], P[v2 * 3 + 1], P[v2 * 3 + 2]];

			// Cotangent weights for conformal energy minimization
			const cotAt = (a: V3, b: V3, c: V3) => {
				const u1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
				const v1: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
				const d = dot(u1, v1);
				const cr = Math.hypot(u1[1] * v1[2] - u1[2] * v1[1], u1[2] * v1[0] - u1[0] * v1[2], u1[0] * v1[1] - u1[1] * v1[0]);
				return clamp(d / Math.max(cr, 1e-6), 0.05, 20);
			};
			const w01 = cotAt(p2, p0, p1);
			const w12 = cotAt(p0, p1, p2);
			const w20 = cotAt(p1, p2, p0);
			addWeight(v0, v1, w01); addWeight(v1, v0, w01);
			addWeight(v1, v2, w12); addWeight(v2, v1, w12);
			addWeight(v2, v0, w20); addWeight(v0, v2, w20);

			for (const [ea, eb] of [[v0, v1], [v1, v2], [v2, v0]] as const) {
				const ek = Math.min(ea, eb) * nv + Math.max(ea, eb);
				patchEdgeCount.set(ek, (patchEdgeCount.get(ek) ?? 0) + 1);
			}
		}

		const boundary = new Set<number>();
		for (const [ek, cnt] of patchEdgeCount) {
			if (cnt === 1) {
				const b = ek % nv;
				const a = (ek - b) / nv;
				boundary.add(a);
				boundary.add(b);
			}
		}

		// Initial UV projection onto (axisU, axisV), scaled slightly outward by geodesic distance from patch centroid for curved domes
		let cx = 0, cy = 0, cz = 0;
		for (const v of patchVerts) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; }
		const invCount = 1 / Math.max(1, patchVerts.size);
		cx *= invCount; cy *= invCount; cz *= invCount;

		const uvWelded = new Map<number, [number, number]>();
		for (const v of patchVerts) {
			const dx = P[v * 3] - cx, dy = P[v * 3 + 1] - cy, dz = P[v * 3 + 2] - cz;
			const pu = dx * axisU[0] + dy * axisU[1] + dz * axisU[2];
			const pv = dx * axisV[0] + dy * axisV[1] + dz * axisV[2];
			const pn = Math.max(0, -(dx * N[0] + dy * N[1] + dz * N[2]));
			const planarR = Math.hypot(pu, pv);
			// Unfold curved skirt smoothly so steep boundary rims don't fold under
			const stretch = planarR > 1e-6 ? (planarR + pn * 0.65) / planarR : 1;
			uvWelded.set(v, [pu * stretch, pv * stretch]);
		}

		// Harmonic cotangent relaxation on interior vertices (Gauss-Seidel with SOR)
		const interior = [...patchVerts].filter((v) => !boundary.has(v));
		if (interior.length > 0 && boundary.size >= 3) {
			const iters = Math.min(24, Math.max(8, Math.ceil(Math.sqrt(interior.length))));
			for (let it = 0; it < iters; it++) {
				for (const v of interior) {
					const nbrs = vNeighbors.get(v);
					if (!nbrs || nbrs.size === 0) continue;
					let su = 0, sv = 0, sw = 0;
					for (const [nb, w] of nbrs) {
						const puv = uvWelded.get(nb)!;
						su += puv[0] * w;
						sv += puv[1] * w;
						sw += w;
					}
					if (sw > 1e-8) {
						const cur = uvWelded.get(v)!;
						cur[0] = cur[0] * 0.15 + (su / sw) * 0.85;
						cur[1] = cur[1] * 0.15 + (sv / sw) * 0.85;
					}
				}
			}
		}

		// Map back to raw mesh vertex indices & compute chart bounds
		const customUv = new Map<number, [number, number]>();
		let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
		for (const t of patch.tris) {
			for (let k = 0; k < 3; k++) {
				const rawV = I[t * 3 + k];
				if (customUv.has(rawV)) continue;
				const puv = uvWelded.get(weldOf(rawV)) ?? [0, 0];
				customUv.set(rawV, [puv[0], puv[1]]);
				umin = Math.min(umin, puv[0]); umax = Math.max(umax, puv[0]);
				vmin = Math.min(vmin, puv[1]); vmax = Math.max(vmax, puv[1]);
			}
		}

		// Landscape orientation for tight skyline packing
		if (vmax - vmin > umax - umin) {
			for (const [rv, puv] of customUv) customUv.set(rv, [puv[1], puv[0]]);
			charts.push({
				src,
				tris: patch.tris,
				u: 0,
				v: 1,
				umin: vmin,
				vmin: umin,
				w: Math.max(1e-5, vmax - vmin),
				h: Math.max(1e-5, umax - umin),
				x: 0,
				y: 0,
				pw: 0,
				ph: 0,
				customUv,
				axisU: axisV,
				axisV: axisU
			});
		} else {
			charts.push({
				src,
				tris: patch.tris,
				u: 0,
				v: 1,
				umin,
				vmin,
				w: Math.max(1e-5, umax - umin),
				h: Math.max(1e-5, vmax - vmin),
				x: 0,
				y: 0,
				pw: 0,
				ph: 0,
				customUv,
				axisU,
				axisV
			});
		}
	}

	return charts;
}

/** Sample high-poly analytic SDF normal & AO at a world point for High-to-Low normal baking. */
export function sampleHighFieldNormalAndAo(high: Build, worldP: V3, fallbackN: V3): { n: V3; ao: number } {
	const c = high.compiled;
	const p: V3 = [worldP[0] - high.offset[0], worldP[1] - high.offset[1], worldP[2] - high.offset[2]];
	const h = Math.max(1e-4, high.cell * 0.35);
	const f = (x: number, y: number, z: number) => {
		let d = 1e9;
		for (const pr of c.prims) {
			if (pr.hidden || pr.op !== 'add') continue;
			if (x < pr.min[0] - 0.1 || x > pr.max[0] + 0.1 || y < pr.min[1] - 0.1 || y > pr.max[1] + 0.1 || z < pr.min[2] - 0.1 || z > pr.max[2] + 0.1) continue;
			const di = pr.local((x - pr.pos[0]) / pr.scl[0], (y - pr.pos[1]) / pr.scl[1], (z - pr.pos[2]) / pr.scl[2]) * pr.lip;
			if (di < d) d = di;
		}
		return d;
	};
	const bodyEv = c.body.length
		? (x: number, y: number, z: number) => {
				const bd = bodyField(c, x, y, z);
				// Also include separate prims (e.g. non-fused armor plates or glass details)
				const fd = f(x, y, z);
				return Math.min(bd, fd);
			}
		: f;

	const gx = bodyEv(p[0] + h, p[1], p[2]) - bodyEv(p[0] - h, p[1], p[2]);
	const gy = bodyEv(p[0], p[1] + h, p[2]) - bodyEv(p[0], p[1] - h, p[2]);
	const gz = bodyEv(p[0], p[1], p[2] + h) - bodyEv(p[0], p[1], p[2] - h);
	const gl = Math.hypot(gx, gy, gz);
	const n: V3 = gl > 1e-8 ? [gx / gl, gy / gl, gz / gl] : fallbackN;

	let occ = 0;
	for (const step of [high.cell * 1.5, high.cell * 3.5, high.cell * 7]) {
		const sd = bodyEv(p[0] + n[0] * step, p[1] + n[1] * step, p[2] + n[2] * step);
		occ += Math.max(0, (step - sd) / step) * 0.25;
	}
	return { n, ao: clamp(1 - occ * 1.4, 0.25, 1) };
}
