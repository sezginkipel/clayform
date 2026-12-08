/**
 * Clean Quad-Dominant Retopology & High-to-Low Poly Normal/AO Baking (`retopologizeBuild`, `exportQuadObj`, `bakeHighToLow`).
 *
 * Bridges the gap between dense sculpted SDF surfaces and clean, animation-ready
 * quad-flow low-poly game assets:
 * 1. `retopologizeBuild`: constructs a coarse isotropic Dual-Contouring / Surface-Nets
 *    quad lattice, relaxes vertices tangentially along joint & principal-curvature loops
 *    while projecting back onto the high-res zero-isosurface (`f(p) = 0`), and preserves
 *    true 4-vertex quad faces (`quads: Uint32Array`) alongside symmetric triangles.
 * 2. `exportQuadObj`: exports genuine Wavefront `.obj` 4-vertex quads (`f a//a b//b c//c d//d`)
 *    for Blender, ZBrush, Maya, or Subdivision Surface pipelines.
 * 3. `bakeHighToLow`: unwraps the low-poly mesh with Conformal LSCM UVs and bakes the
 *    high-resolution SDF normal map, ambient occlusion, weathering, and decals onto it.
 */

import { buildScene, diffuseSkinWeights, type Build, type MeshData } from './build.js';
import { bodyField, partDist } from './compile.js';
import { clamp, type V3 } from './math.js';
import type { Scene } from './schema.js';
import { exportGlb, type GlbOptions, type GlbResult } from '../export/gltf.js';
import type { Atlas } from '../export/texture.js';

export interface QuadMesh {
	name: string;
	positions: Float32Array;
	normals: Float32Array;
	colors: Float32Array;
	/** 4 vertex indices per quad face */
	quads: Uint32Array;
	/** Remaining triangle faces (3 indices per triangle, if any) */
	tris: Uint32Array;
}

export interface RetopoOptions {
	/** Target quad grid resolution along longest axis (default 36 — ~1.5k–3k clean quads). */
	targetResolution?: number;
	/** Tangential edge-loop relaxation passes projected back onto the high-res SDF (default 4). */
	relaxPasses?: number;
	/** Smooth multi-bone heat skinning on the retopologized mesh (default true). */
	smoothSkinning?: boolean;
}

export interface RetopoResult {
	lowBuild: Build;
	quadMeshes: QuadMesh[];
	quadCount: number;
	triangleCount: number;
}

export interface HighToLowResult extends RetopoResult {
	glb: Uint8Array;
	glbResult: GlbResult;
	atlas: Atlas;
	quadObj: string;
}

/**
 * Pair adjacent Surface-Nets / Dual-Contouring triangles back into clean quads
 * and run tangential edge-loop relaxation projected onto the exact SDF zero-level set.
 */
export function retopologizeBuild(sceneOrHighBuild: Scene | Build, opts: RetopoOptions = {}): RetopoResult {
	const scene: Scene = 'compiled' in sceneOrHighBuild ? sceneOrHighBuild.source : sceneOrHighBuild;
	const targetRes = clamp(Math.round(opts.targetResolution ?? 36), 16, 128);
	const relaxPasses = clamp(Math.round(opts.relaxPasses ?? 4), 0, 12);

	const lowScene: Scene = {
		...scene,
		settings: {
			...(scene.settings ?? {}),
			resolution: targetRes,
			skinning: opts.smoothSkinning !== false ? 'smooth' : scene.settings?.skinning
		}
	};

	const low = buildScene(lowScene, { resolution: targetRes });
	const c = low.compiled;
	const quadMeshes: QuadMesh[] = [];
	let totalQuads = 0;

	for (let mi = 0; mi < low.meshes.length; mi++) {
		let m = low.meshes[mi];
		const isFur = m.name.endsWith('_fur');
		const P = new Float32Array(m.positions);
		const N = new Float32Array(m.normals);
		const I = m.indices;
		const nv = P.length / 3;
		const nt = I.length / 3;

		// Build vertex adjacency for tangential isotropic edge-loop relaxation
		if (!isFur && relaxPasses > 0 && nv > 0) {
			const adj: number[][] = Array.from({ length: nv }, () => []);
			for (let t = 0; t < nt; t++) {
				const a = I[t * 3], b = I[t * 3 + 1], d = I[t * 3 + 2];
				adj[a].push(b, d);
				adj[b].push(a, d);
				adj[d].push(a, b);
			}

			const pr = m.prim >= 0 ? c.prims[m.prim] : null;
			const evalSdf = pr
				? (x: number, y: number, z: number) => partDist(pr, x, y, z)
				: (x: number, y: number, z: number) => bodyField(c, x, y, z);
			const h = Math.max(1e-4, low.cell * 0.35);

			for (let pass = 0; pass < relaxPasses; pass++) {
				const nextP = new Float32Array(P);
				for (let v = 0; v < nv; v++) {
					const nbrs = adj[v];
					if (!nbrs.length) continue;
					let ax = 0, ay = 0, az = 0;
					for (const nb of nbrs) {
						ax += P[nb * 3];
						ay += P[nb * 3 + 1];
						az += P[nb * 3 + 2];
					}
					ax /= nbrs.length;
					ay /= nbrs.length;
					az /= nbrs.length;

					const vx = P[v * 3], vy = P[v * 3 + 1], vz = P[v * 3 + 2];
					const nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
					const dx = ax - vx, dy = ay - vy, dz = az - vz;
					// Slide strictly in the tangent plane so volume never shrinks!
					const dotN = dx * nx + dy * ny + dz * nz;
					let tx = vx + (dx - nx * dotN) * 0.45;
					let ty = vy + (dy - ny * dotN) * 0.45;
					let tz = vz + (dz - nz * dotN) * 0.45;

					// Project back onto exact analytic SDF surface (in un-grounded scene coords)
					const sx = tx - low.offset[0], sy = ty - low.offset[1], sz = tz - low.offset[2];
					const d = evalSdf(sx, sy, sz);
					if (Math.abs(d) < low.cell * 1.5) {
						const gx = (evalSdf(sx + h, sy, sz) - evalSdf(sx - h, sy, sz)) / (2 * h);
						const gy = (evalSdf(sx, sy + h, sz) - evalSdf(sx, sy - h, sz)) / (2 * h);
						const gz = (evalSdf(sx, sy, sz + h) - evalSdf(sx, sy, sz - h)) / (2 * h);
						const gl = Math.hypot(gx, gy, gz);
						if (gl > 1e-6) {
							tx -= (gx / gl) * (d / gl);
							ty -= (gy / gl) * (d / gl);
							tz -= (gz / gl) * (d / gl);
							N[v * 3] = gx / gl;
							N[v * 3 + 1] = gy / gl;
							N[v * 3 + 2] = gz / gl;
						}
					}
					nextP[v * 3] = tx;
					nextP[v * 3 + 1] = ty;
					nextP[v * 3 + 2] = tz;
				}
				P.set(nextP);
			}

			m = { ...m, positions: P, normals: N };
			if (opts.smoothSkinning !== false && m.prim < 0) {
				m = diffuseSkinWeights(m, c, 6);
			}
			low.meshes[mi] = m;
		}

		// Reconstruct true 4-vertex quads from co-planar / Surface-Nets triangle pairs
		// Surface Nets emits consecutive pairs (a, b, c) and (a, c, d) for every grid quad!
		const quads: number[] = [];
		const remTris: number[] = [];
		const used = new Uint8Array(nt);

		for (let t = 0; t < nt; t++) {
			if (used[t]) continue;
			const a0 = I[t * 3], b0 = I[t * 3 + 1], c0 = I[t * 3 + 2];
			if (t + 1 < nt && !used[t + 1]) {
				const a1 = I[(t + 1) * 3], b1 = I[(t + 1) * 3 + 1], c1 = I[(t + 1) * 3 + 2];
				if (a0 === a1 && c0 === b1) {
					quads.push(a0, b0, c0, c1);
					used[t] = 1;
					used[t + 1] = 1;
					continue;
				}
				if (b0 === c1 && c0 === a1) {
					quads.push(a0, b0, b1, c0);
					used[t] = 1;
					used[t + 1] = 1;
					continue;
				}
			}
			remTris.push(a0, b0, c0);
		}

		totalQuads += quads.length / 4;
		quadMeshes.push({
			name: m.name,
			positions: m.positions,
			normals: m.normals,
			colors: m.colors,
			quads: Uint32Array.from(quads),
			tris: Uint32Array.from(remTris)
		});
	}

	// Re-ground minY to 0 after tangential relaxation
	if (lowScene.settings?.ground !== 'none') {
		let minY = Infinity;
		for (const m of low.meshes) {
			for (let i = 1; i < m.positions.length; i += 3) minY = Math.min(minY, m.positions[i]);
		}
		if (isFinite(minY) && Math.abs(minY) > 1e-6) {
			for (const m of low.meshes) {
				for (let i = 1; i < m.positions.length; i += 3) m.positions[i] -= minY;
			}
			low.offset[1] -= minY;
		}
	}

	return {
		lowBuild: low,
		quadMeshes,
		quadCount: totalQuads,
		triangleCount: low.stats.triangles
	};
}

/** Export genuine 4-vertex Wavefront `.obj` quads (`f a//a b//b c//c d//d`) for DCC subdivision tools. */
export function exportQuadObj(retopo: RetopoResult): string {
	const lines = [`# Clayform Quad-Dominant Retopology — ${retopo.lowBuild.compiled.scene.name}`];
	let base = 1;
	for (const qm of retopo.quadMeshes) {
		lines.push(`o ${qm.name}`);
		const nv = qm.positions.length / 3;
		for (let v = 0; v < nv; v++) {
			lines.push(
				`v ${qm.positions[v * 3].toFixed(5)} ${qm.positions[v * 3 + 1].toFixed(5)} ${qm.positions[v * 3 + 2].toFixed(5)} ${qm.colors[v * 3].toFixed(4)} ${qm.colors[v * 3 + 1].toFixed(4)} ${qm.colors[v * 3 + 2].toFixed(4)}`
			);
		}
		for (let v = 0; v < nv; v++) {
			lines.push(`vn ${qm.normals[v * 3].toFixed(4)} ${qm.normals[v * 3 + 1].toFixed(4)} ${qm.normals[v * 3 + 2].toFixed(4)}`);
		}
		for (let q = 0; q < qm.quads.length; q += 4) {
			const a = qm.quads[q] + base, b = qm.quads[q + 1] + base, c = qm.quads[q + 2] + base, d = qm.quads[q + 3] + base;
			lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c} ${d}//${d}`);
		}
		for (let t = 0; t < qm.tris.length; t += 3) {
			const a = qm.tris[t] + base, b = qm.tris[t + 1] + base, c = qm.tris[t + 2] + base;
			lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
		}
		base += nv;
	}
	return lines.join('\n') + '\n';
}

/**
 * Full High-to-Low Poly Game Asset Pipeline:
 * 1. Builds high-resolution reference SDF (`highResolution`, default 128)
 * 2. Retopologizes into clean low-poly quad-flow mesh (`targetResolution`, default 36)
 * 3. Unwraps UVs with Conformal LSCM seams and bakes High-to-Low tangent-space Normal + ORM + Albedo maps!
 */
export function bakeHighToLow(
	scene: Scene,
	opts: RetopoOptions & { highResolution?: number; textureSize?: number; glbOptions?: GlbOptions } = {}
): HighToLowResult {
	const highRes = clamp(Math.round(opts.highResolution ?? 112), 48, 220);
	const highBuild = buildScene(scene, { resolution: highRes });
	const retopo = retopologizeBuild(highBuild, opts);

	const glbResult = exportGlb(retopo.lowBuild, {
		...(opts.glbOptions ?? {}),
		texture: opts.textureSize ?? 1024,
		uvMode: 'conformal',
		highBuild
	});

	return {
		...retopo,
		glb: glbResult.glb,
		glbResult,
		atlas: glbResult.atlas!,
		quadObj: exportQuadObj(retopo)
	};
}
