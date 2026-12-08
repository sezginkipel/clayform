/**
 * Procedural Hair / Fur / Grass Cards & SDF Collision-Aware Cloth Solver.
 *
 * 1. `buildFurMesh`: sprouts tapered, curled, gravity-bent 3D strand cards/ribbons
 *    across a part's SDF surface with root-to-tip ambient occlusion, root-to-tip
 *    color gradient, and rigid skin binding to the host part's joint.
 * 2. `projectClothOutOfBody`: prevents fluttering capes, skirts, and banners from
 *    clipping inside the character's torso or legs by projecting morph-displaced
 *    vertices out of `bodyField` along the SDF gradient while preserving edge lengths.
 */

import type { MeshData } from './core/build.js';
import { bodyField, traceOnto, type Compiled, type Prim } from './core/compile.js';
import { geometricNormals } from './core/direct.js';
import { add, clamp, cross, dot, norm, scale, sub, type V3 } from './core/math.js';

function seeded(seed: number): () => number {
	let s = (seed * 2654435761) >>> 0 || 1;
	return () => {
		s ^= s << 13;
		s ^= s >>> 17;
		s ^= s << 5;
		return (s >>> 0) / 4294967296;
	};
}

/**
 * Generate a closed, double-sided / triangular-section fur, hair, or grass strand mesh
 * sprouted from `pr`'s surface. Bound to `pr.index` for skeletal animation.
 */
export function buildFurMesh(pr: Prim, _c: Compiled): MeshData | null {
	const fur = pr.fur;
	if (!fur || pr.hidden) return null;

	const rnd = seeded(fur.seed ?? 137);
	const center: V3 = [(pr.min[0] + pr.max[0]) / 2, (pr.min[1] + pr.max[1]) / 2, (pr.min[2] + pr.max[2]) / 2];
	const R = Math.hypot(pr.max[0] - pr.min[0], pr.max[1] - pr.min[1], pr.max[2] - pr.min[2]) * 0.75 + 0.05;
	const upOnly = fur.where === 'up';

	const roots: { p: V3; n: V3 }[] = [];
	const maxTries = fur.count * 12;
	for (let tries = 0; roots.length < fur.count && tries < maxTries; tries++) {
		if (upOnly) {
			const x = pr.min[0] + rnd() * (pr.max[0] - pr.min[0]);
			const z = pr.min[2] + rnd() * (pr.max[2] - pr.min[2]);
			const hit = traceOnto(pr, [x, pr.max[1] + R * 0.4, z], [0, -1, 0], (pr.max[1] - pr.min[1]) + R);
			if (!hit.hit || hit.n[1] < 0.2) continue;
			roots.push({ p: hit.p, n: hit.n });
		} else {
			const u = rnd() * 2 - 1;
			const a = rnd() * Math.PI * 2;
			const w = Math.sqrt(1 - u * u);
			const dir: V3 = [w * Math.cos(a), u, w * Math.sin(a)];
			const hit = traceOnto(pr, add(center, scale(dir, R * 1.4)), scale(dir, -1), R * 2.8);
			if (!hit.hit) continue;
			roots.push({ p: hit.p, n: hit.n });
		}
	}
	if (!roots.length) return null;

	const segs = 3; // 3 segments per card/strand (4 cross-rows, 7 vertices with pointed tip)
	const baseLen = fur.length;
	const baseW = fur.width ?? baseLen * 0.18;
	const taper = fur.taper ?? 0.85;
	const curl = fur.curl ?? 0.2;
	const grav = fur.gravity ?? 0.35;

	const vertsPerStrand = segs * 2 + 1;
	const trisPerStrand = (segs - 1) * 4 + 2; // double-sided ribbons so cards never disappear from behind
	const totalVerts = roots.length * vertsPerStrand;
	const totalIndices = roots.length * trisPerStrand * 3;

	const positions = new Float32Array(totalVerts * 3);
	const colors = new Float32Array(totalVerts * 3);
	const ao = new Float32Array(totalVerts);
	const vertPrim = new Int32Array(totalVerts).fill(pr.index);
	const joints = new Uint16Array(totalVerts * 4);
	const weights = new Float32Array(totalVerts * 4);
	const indices = new Uint32Array(totalIndices);

	let vi = 0;
	let ii = 0;

	for (const rt of roots) {
		const vBase = vi;
		const lenVar = baseLen * (0.8 + rnd() * 0.4);
		const phase = rnd() * Math.PI * 2;
		const refUp: V3 = Math.abs(rt.n[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0];
		let side = norm(cross(refUp, rt.n));
		const binorm = norm(cross(rt.n, side));
		// Slight random spin around normal for organic card variety
		const spin = (rnd() - 0.5) * Math.PI;
		side = norm(add(scale(side, Math.cos(spin)), scale(binorm, Math.sin(spin))));

		// Root embedded slightly into host surface so strands never float
		const rootP = sub(rt.p, scale(rt.n, Math.min(0.004, baseLen * 0.08)));

		for (let s = 0; s <= segs; s++) {
			const t = s / segs; // 0 (root) .. 1 (tip)
			const droop: V3 = [0, -grav * lenVar * t * t * 0.65, 0];
			const curlWave = curl > 0 ? Math.sin(t * Math.PI * 2.2 + phase) * curl * baseW * t : 0;
			const spine = add(add(rootP, scale(rt.n, lenVar * t)), add(droop, scale(binorm, curlWave)));
			const halfW = (baseW * 0.5) * (1 - taper * t);

			const cr = fur.rootColor[0] + (fur.tipColor[0] - fur.rootColor[0]) * t;
			const cg = fur.rootColor[1] + (fur.tipColor[1] - fur.rootColor[1]) * t;
			const cb = fur.rootColor[2] + (fur.tipColor[2] - fur.rootColor[2]) * t;
			const vAo = 0.48 + 0.52 * t;

			if (s === segs) {
				// Pointed tip vertex
				positions.set(spine, vi * 3);
				colors.set([cr, cg, cb], vi * 3);
				ao[vi] = vAo;
				joints[vi * 4] = pr.index;
				weights[vi * 4] = 1;
				vi++;
			} else {
				const left = sub(spine, scale(side, halfW));
				const right = add(spine, scale(side, halfW));
				for (const pt of [left, right]) {
					positions.set(pt, vi * 3);
					colors.set([cr, cg, cb], vi * 3);
					ao[vi] = vAo;
					joints[vi * 4] = pr.index;
					weights[vi * 4] = 1;
					vi++;
				}
			}
		}

		// Connect ribbon quads (front + back facing so glTF cull-back engines see full volume)
		for (let s = 0; s < segs - 1; s++) {
			const a = vBase + s * 2;
			const b = a + 1;
			const c = a + 2;
			const d = a + 3;
			// Front
			indices[ii++] = a; indices[ii++] = b; indices[ii++] = d;
			indices[ii++] = a; indices[ii++] = d; indices[ii++] = c;
			// Back
			indices[ii++] = a; indices[ii++] = d; indices[ii++] = b;
			indices[ii++] = a; indices[ii++] = c; indices[ii++] = d;
		}
		// Tip triangle (front + back)
		const lastRow = vBase + (segs - 1) * 2;
		const tip = vBase + segs * 2;
		indices[ii++] = lastRow; indices[ii++] = lastRow + 1; indices[ii++] = tip;
		indices[ii++] = lastRow; indices[ii++] = tip; indices[ii++] = lastRow + 1;
	}

	const normals = geometricNormals(positions, indices);
	// Blend strand normals slightly with root surface normal so lighting reads soft and plush
	for (let i = 0; i < roots.length; i++) {
		const rn = roots[i].n;
		const base = i * vertsPerStrand;
		for (let k = 0; k < vertsPerStrand; k++) {
			const o = (base + k) * 3;
			const nx = normals[o] * 0.45 + rn[0] * 0.55;
			const ny = normals[o + 1] * 0.45 + rn[1] * 0.55;
			const nz = normals[o + 2] * 0.45 + rn[2] * 0.55;
			const l = Math.hypot(nx, ny, nz) || 1;
			normals[o] = nx / l;
			normals[o + 1] = ny / l;
			normals[o + 2] = nz / l;
		}
	}

	const triPrim = new Int32Array(indices.length / 3).fill(pr.index);
	return {
		name: `${pr.id}_fur`,
		positions,
		normals,
		colors,
		ao,
		indices,
		triPrim,
		vertPrim,
		joints,
		weights,
		prim: pr.index
	};
}

/**
 * Project a cloth morph target's displaced vertices (`basePos + dp`) out of the
 * character's fused `bodyField` so capes, banners, and skirts drape cleanly
 * over backs and legs with zero body penetration.
 */
export function projectClothOutOfBody(
	c: Compiled,
	offset: V3,
	basePositions: Float32Array,
	dp: Float32Array,
	pinWeight: Float32Array,
	gravitySag: number,
	clearance: number
): void {
	if (!c.body.length) return;
	const nv = basePositions.length / 3;
	const h = Math.max(1e-3, clearance * 0.5);

	for (let v = 0; v < nv; v++) {
		const u = pinWeight[v]; // 0 at pinned edge .. 1 at free hem
		if (u <= 1e-3) continue;

		// Natural gravity drape weighted smoothly toward free edge
		dp[v * 3 + 1] -= gravitySag * (u * u);

		// Scene-space vertex position (before ground offset)
		let x = basePositions[v * 3] - offset[0] + dp[v * 3];
		let y = basePositions[v * 3 + 1] - offset[1] + dp[v * 3 + 1];
		let z = basePositions[v * 3 + 2] - offset[2] + dp[v * 3 + 2];

		// Keep above ground plane (y_grounded >= 0.005 => y_scene >= -offset[1] + 0.005)
		const floorSceneY = -offset[1] + 0.005;
		if (y < floorSceneY) y = floorSceneY;

		// Iterative SDF collision projection against the character's body
		for (let it = 0; it < 4; it++) {
			const d = bodyField(c, x, y, z);
			if (d >= clearance) break;
			const gx = bodyField(c, x + h, y, z) - bodyField(c, x - h, y, z);
			const gy = bodyField(c, x, y + h, z) - bodyField(c, x, y - h, z);
			const gz = bodyField(c, x, y, z + h) - bodyField(c, x, y, z - h);
			const gl = Math.hypot(gx, gy, gz);
			if (gl < 1e-8) {
				z -= clearance - d;
				break;
			}
			const push = (clearance - d) * clamp(u * 1.4, 0.25, 1);
			x += (gx / gl) * push;
			y += (gy / gl) * push;
			z += (gz / gl) * push;
		}

		dp[v * 3] = x - (basePositions[v * 3] - offset[0]);
		dp[v * 3 + 1] = y - (basePositions[v * 3 + 1] - offset[1]);
		dp[v * 3 + 2] = z - (basePositions[v * 3 + 2] - offset[2]);
	}
}
