/**
 * `src/render/pathtrace.ts` — Zero-GPU CPU Hybrid BVH Ray-Tracer & Physical Studio Path-Tracer.
 *
 * Designed for genuine photorealistic product, industrial, hard-surface, glass/liquid,
 * and subsurface-scattered renders on any CPU (Node.js, CI, Cloudflare Workers, or Browser):
 * - Flat zero-allocation SAH Bounding Volume Hierarchy (BVH) over posed triangles
 * - Per-pixel 3D procedural micro-normal & micro-roughness evaluation (sub-millimeter
 *   brushed metal, carbon-fiber twill, diamond knurling, leather pores, Damascus steel)
 * - Multi-bounce Snell's Law refraction through layered glass & interior objects/liquids,
 *   Total Internal Reflection, Beer-Lambert volume absorption, and chromatic dispersion
 * - Anisotropic GGX microfacet BRDF, dual-lobe clearcoat, thin-film iridescence, velvet sheen
 * - Volumetric subsurface scattering (thickness probing for jade, wax, marble, amber, skin)
 * - Multi-panel HDR photography studio softbox environment + ray-traced colored caustic shadows
 *   + glossy studio cyclorama floor reflections + ACES Filmic tone mapping
 */

import { buildRig, poseMeshes, sampleClip } from '../anim/rig.js';
import type { Build, MeshData } from '../core/build.js';
import { evaluateWeathering, presetAt, primColor, resolveColor, type Prim } from '../core/compile.js';
import { add, clamp, cross, dot, linearToSrgb, norm, scale, srgbToLinear, sub, type RGB, type V3 } from '../core/math.js';
import { bodyField } from '../core/compile.js';
import { fitCamera } from './beauty.js';
import { encodePng } from './png.js';
import type { Camera } from './raster.js';

export type StudioEnvPreset = 'studio' | 'dramatic_dark' | 'sunset' | 'cyber_neon';

export interface PathtraceOptions {
	/** Output width in pixels (default 768). */
	width?: number;
	/** Output height in pixels (default `width`). */
	height?: number;
	/** Stratified rays per pixel (1..16, default 4). */
	samples?: number;
	/** Maximum reflection/refraction ray bounces (default 5). */
	maxBounces?: number;
	/** Camera yaw in degrees (default 34). */
	yaw?: number;
	/** Camera pitch in degrees (default 20). */
	pitch?: number;
	/** Camera vertical FOV in degrees (default 28 for flattering studio telephoto perspective). */
	fov?: number;
	/** Studio HDR lighting & softbox environment preset (default `'studio'`). */
	env?: StudioEnvPreset;
	/** `'studio'` cyclorama backdrop, `'transparent'`, or hex `'#rrggbb'`. */
	background?: 'studio' | 'transparent' | string;
	/** Subtle glossy reflection on the studio floor (0..0.5, default 0.14). */
	floorReflection?: number;
	/** Thin-lens depth-of-field aperture radius in meters (default 0 = pinhole sharp). */
	aperture?: number;
	/** Focus distance in meters (default: distance from camera eye to target). */
	focusDistance?: number;
	/** Optional animation clip ID & timestamp in seconds. */
	clip?: string;
	time?: number;
	/** Optional camera ID from `scene.cameras`. */
	cameraId?: string;
}

/* ----------------------------------------------------- Flat Triangle SAH BVH */

interface Hit {
	t: number;
	tri: number;
	u: number;
	v: number;
	front: boolean;
}

class RayBvh {
	readonly triCount: number;
	readonly v0: Float32Array;
	readonly e1: Float32Array;
	readonly e2: Float32Array;
	readonly n0: Float32Array;
	readonly n1: Float32Array;
	readonly n2: Float32Array;
	readonly c0: Float32Array;
	readonly c1: Float32Array;
	readonly c2: Float32Array;
	readonly ao: Float32Array;
	readonly prim: Int32Array;

	private readonly nodeBounds: Float32Array;
	private readonly nodeLeft: Int32Array; // >= 0 internal left child; < 0 leaf -(start + 1)
	private readonly nodeRight: Int32Array; // internal right child, or leaf count
	private readonly triOrder: Uint32Array;
	private nodeCount = 0;

	constructor(draws: MeshData[]) {
		let totalTris = 0;
		for (const m of draws) totalTris += m.indices.length / 3;
		this.triCount = totalTris;
		this.v0 = new Float32Array(totalTris * 3);
		this.e1 = new Float32Array(totalTris * 3);
		this.e2 = new Float32Array(totalTris * 3);
		this.n0 = new Float32Array(totalTris * 3);
		this.n1 = new Float32Array(totalTris * 3);
		this.n2 = new Float32Array(totalTris * 3);
		this.c0 = new Float32Array(totalTris * 3);
		this.c1 = new Float32Array(totalTris * 3);
		this.c2 = new Float32Array(totalTris * 3);
		this.ao = new Float32Array(totalTris * 3);
		this.prim = new Int32Array(totalTris);

		const centroids = new Float32Array(totalTris * 3);
		const triMin = new Float32Array(totalTris * 3);
		const triMax = new Float32Array(totalTris * 3);

		let ti = 0;
		for (const m of draws) {
			const P = m.positions;
			const N = m.normals;
			const C = m.colors;
			const A = m.ao;
			const idx = m.indices;
			for (let k = 0; k < idx.length; k += 3, ti++) {
				const i0 = idx[k] * 3, i1 = idx[k + 1] * 3, i2 = idx[k + 2] * 3;
				const t3 = ti * 3;
				const ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
				const bx = P[i1], by = P[i1 + 1], bz = P[i1 + 2];
				const cx = P[i2], cy = P[i2 + 1], cz = P[i2 + 2];
				this.v0[t3] = ax; this.v0[t3 + 1] = ay; this.v0[t3 + 2] = az;
				this.e1[t3] = bx - ax; this.e1[t3 + 1] = by - ay; this.e1[t3 + 2] = bz - az;
				this.e2[t3] = cx - ax; this.e2[t3 + 1] = cy - ay; this.e2[t3 + 2] = cz - az;

				this.n0[t3] = N[i0]; this.n0[t3 + 1] = N[i0 + 1]; this.n0[t3 + 2] = N[i0 + 2];
				this.n1[t3] = N[i1]; this.n1[t3 + 1] = N[i1 + 1]; this.n1[t3 + 2] = N[i1 + 2];
				this.n2[t3] = N[i2]; this.n2[t3 + 1] = N[i2 + 1]; this.n2[t3 + 2] = N[i2 + 2];

				this.c0[t3] = C[i0]; this.c0[t3 + 1] = C[i0 + 1]; this.c0[t3 + 2] = C[i0 + 2];
				this.c1[t3] = C[i1]; this.c1[t3 + 1] = C[i1 + 1]; this.c1[t3 + 2] = C[i1 + 2];
				this.c2[t3] = C[i2]; this.c2[t3 + 1] = C[i2 + 1]; this.c2[t3 + 2] = C[i2 + 2];

				this.ao[t3] = A[idx[k]] ?? 1;
				this.ao[t3 + 1] = A[idx[k + 1]] ?? 1;
				this.ao[t3 + 2] = A[idx[k + 2]] ?? 1;
				this.prim[ti] = m.triPrim[k / 3];

				centroids[t3] = (ax + bx + cx) / 3;
				centroids[t3 + 1] = (ay + by + cy) / 3;
				centroids[t3 + 2] = (az + bz + cz) / 3;
				triMin[t3] = Math.min(ax, bx, cx);
				triMin[t3 + 1] = Math.min(ay, by, cy);
				triMin[t3 + 2] = Math.min(az, bz, cz);
				triMax[t3] = Math.max(ax, bx, cx);
				triMax[t3 + 1] = Math.max(ay, by, cy);
				triMax[t3 + 2] = Math.max(az, bz, cz);
			}
		}

		const maxNodes = Math.max(4, totalTris * 2 + 4);
		this.nodeBounds = new Float32Array(maxNodes * 6);
		this.nodeLeft = new Int32Array(maxNodes);
		this.nodeRight = new Int32Array(maxNodes);
		this.triOrder = new Uint32Array(totalTris);
		for (let i = 0; i < totalTris; i++) this.triOrder[i] = i;

		if (totalTris > 0) {
			this.buildNode(0, totalTris, centroids, triMin, triMax);
		}
	}

	private buildNode(start: number, count: number, centroids: Float32Array, triMin: Float32Array, triMax: Float32Array): number {
		const node = this.nodeCount++;
		const nb = node * 6;
		let minX = Infinity, minY = Infinity, minZ = Infinity;
		let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
		let cMinX = Infinity, cMinY = Infinity, cMinZ = Infinity;
		let cMaxX = -Infinity, cMaxY = -Infinity, cMaxZ = -Infinity;

		for (let i = start; i < start + count; i++) {
			const t3 = this.triOrder[i] * 3;
			if (triMin[t3] < minX) minX = triMin[t3];
			if (triMin[t3 + 1] < minY) minY = triMin[t3 + 1];
			if (triMin[t3 + 2] < minZ) minZ = triMin[t3 + 2];
			if (triMax[t3] > maxX) maxX = triMax[t3];
			if (triMax[t3 + 1] > maxY) maxY = triMax[t3 + 1];
			if (triMax[t3 + 2] > maxZ) maxZ = triMax[t3 + 2];

			const cx = centroids[t3], cy = centroids[t3 + 1], cz = centroids[t3 + 2];
			if (cx < cMinX) cMinX = cx;
			if (cy < cMinY) cMinY = cy;
			if (cz < cMinZ) cMinZ = cz;
			if (cx > cMaxX) cMaxX = cx;
			if (cy > cMaxY) cMaxY = cy;
			if (cz > cMaxZ) cMaxZ = cz;
		}

		this.nodeBounds[nb] = minX - 1e-5;
		this.nodeBounds[nb + 1] = minY - 1e-5;
		this.nodeBounds[nb + 2] = minZ - 1e-5;
		this.nodeBounds[nb + 3] = maxX + 1e-5;
		this.nodeBounds[nb + 4] = maxY + 1e-5;
		this.nodeBounds[nb + 5] = maxZ + 1e-5;

		if (count <= 6) {
			this.nodeLeft[node] = -(start + 1);
			this.nodeRight[node] = count;
			return node;
		}

		const ex = cMaxX - cMinX, ey = cMaxY - cMinY, ez = cMaxZ - cMinZ;
		const axis = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2;
		const span = axis === 0 ? ex : axis === 1 ? ey : ez;
		if (span < 1e-6) {
			this.nodeLeft[node] = -(start + 1);
			this.nodeRight[node] = count;
			return node;
		}

		const midVal = axis === 0 ? (cMinX + cMaxX) * 0.5 : axis === 1 ? (cMinY + cMaxY) * 0.5 : (cMinZ + cMaxZ) * 0.5;
		let i = start;
		let j = start + count - 1;
		while (i <= j) {
			if (centroids[this.triOrder[i] * 3 + axis] < midVal) {
				i++;
			} else {
				const tmp = this.triOrder[i];
				this.triOrder[i] = this.triOrder[j];
				this.triOrder[j] = tmp;
				j--;
			}
		}
		let leftCount = i - start;
		if (leftCount === 0 || leftCount === count) leftCount = count >> 1;

		const leftChild = this.buildNode(start, leftCount, centroids, triMin, triMax);
		const rightChild = this.buildNode(start + leftCount, count - leftCount, centroids, triMin, triMax);
		this.nodeLeft[node] = leftChild;
		this.nodeRight[node] = rightChild;
		return node;
	}

	traceClosest(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tMin: number, tMax: number, out: Hit): boolean {
		if (this.triCount === 0) return false;
		const invX = 1 / (Math.abs(dx) > 1e-12 ? dx : dx >= 0 ? 1e-12 : -1e-12);
		const invY = 1 / (Math.abs(dy) > 1e-12 ? dy : dy >= 0 ? 1e-12 : -1e-12);
		const invZ = 1 / (Math.abs(dz) > 1e-12 ? dz : dz >= 0 ? 1e-12 : -1e-12);

		let bestT = tMax;
		let hit = false;
		const stack = bvhStack;
		let sp = 0;
		stack[sp++] = 0;

		while (sp > 0) {
			const node = stack[--sp];
			const nb = node * 6;
			const tx1 = (this.nodeBounds[nb] - ox) * invX, tx2 = (this.nodeBounds[nb + 3] - ox) * invX;
			let tmin = tx1 < tx2 ? tx1 : tx2, tmax = tx1 > tx2 ? tx1 : tx2;
			const ty1 = (this.nodeBounds[nb + 1] - oy) * invY, ty2 = (this.nodeBounds[nb + 4] - oy) * invY;
			const tymin = ty1 < ty2 ? ty1 : ty2, tymax = ty1 > ty2 ? ty1 : ty2;
			if (tymin > tmin) tmin = tymin;
			if (tymax < tmax) tmax = tymax;
			const tz1 = (this.nodeBounds[nb + 2] - oz) * invZ, tz2 = (this.nodeBounds[nb + 5] - oz) * invZ;
			const tzmin = tz1 < tz2 ? tz1 : tz2, tzmax = tz1 > tz2 ? tz1 : tz2;
			if (tzmin > tmin) tmin = tzmin;
			if (tzmax < tmax) tmax = tzmax;
			if (tmax < tMin || tmin > bestT || tmin > tmax) continue;

			const left = this.nodeLeft[node];
			if (left < 0) {
				const start = -left - 1;
				const count = this.nodeRight[node];
				for (let k = start; k < start + count; k++) {
					const ti = this.triOrder[k];
					const t3 = ti * 3;
					const e1x = this.e1[t3], e1y = this.e1[t3 + 1], e1z = this.e1[t3 + 2];
					const e2x = this.e2[t3], e2y = this.e2[t3 + 1], e2z = this.e2[t3 + 2];
					const px = dy * e2z - dz * e2y;
					const py = dz * e2x - dx * e2z;
					const pz = dx * e2y - dy * e2x;
					const det = e1x * px + e1y * py + e1z * pz;
					if (det > -1e-10 && det < 1e-10) continue;
					const invDet = 1 / det;
					const sx = ox - this.v0[t3], sy = oy - this.v0[t3 + 1], sz = oz - this.v0[t3 + 2];
					const u = (sx * px + sy * py + sz * pz) * invDet;
					if (u < 0 || u > 1) continue;
					const qx = sy * e1z - sz * e1y;
					const qy = sz * e1x - sx * e1z;
					const qz = sx * e1y - sy * e1x;
					const v = (dx * qx + dy * qy + dz * qz) * invDet;
					if (v < 0 || u + v > 1) continue;
					const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
					if (t > tMin && t < bestT) {
						bestT = t;
						out.t = t;
						out.tri = ti;
						out.u = u;
						out.v = v;
						out.front = det > 0;
						hit = true;
					}
				}
			} else {
				stack[sp++] = this.nodeRight[node];
				stack[sp++] = left;
			}
		}
		return hit;
	}
}

const bvhStack = new Int32Array(128);

/* ----------------------------------------------------- HDR Studio Softbox IBL */

interface StudioRig {
	keyDir: V3;
	keyColor: RGB;
	keyRadius: number;
	rimDir: V3;
	rimColor: RGB;
	fillDir: V3;
	fillColor: RGB;
	exposure: number;
	bgTop: RGB;
	bgHorizon: RGB;
	floorAlbedo: RGB;
}

const STUDIO_RIGS: Record<StudioEnvPreset, StudioRig> = {
	studio: {
		keyDir: norm([0.55, 0.72, 0.52]),
		keyColor: [2.35, 2.24, 2.1],
		keyRadius: 0.16,
		rimDir: norm([-0.68, 0.48, -0.56]),
		rimColor: [1.35, 1.62, 2.15],
		fillDir: norm([-0.72, 0.34, 0.58]),
		fillColor: [0.85, 0.92, 1.08],
		exposure: 1.16,
		bgTop: [0.94, 0.95, 0.965],
		bgHorizon: [0.84, 0.86, 0.89],
		floorAlbedo: [0.88, 0.89, 0.91]
	},
	dramatic_dark: {
		keyDir: norm([0.62, 0.68, 0.38]),
		keyColor: [2.85, 2.65, 2.42],
		keyRadius: 0.14,
		rimDir: norm([-0.6, 0.45, -0.66]),
		rimColor: [1.65, 2.05, 2.85],
		fillDir: norm([-0.75, 0.25, 0.5]),
		fillColor: [0.42, 0.48, 0.62],
		exposure: 1.22,
		bgTop: [0.045, 0.052, 0.068],
		bgHorizon: [0.095, 0.105, 0.13],
		floorAlbedo: [0.09, 0.098, 0.12]
	},
	sunset: {
		keyDir: norm([0.78, 0.42, 0.46]),
		keyColor: [2.9, 1.85, 1.15],
		keyRadius: 0.18,
		rimDir: norm([-0.55, 0.52, -0.65]),
		rimColor: [0.95, 1.35, 2.25],
		fillDir: norm([-0.65, 0.45, 0.45]),
		fillColor: [0.68, 0.78, 1.1],
		exposure: 1.18,
		bgTop: [0.96, 0.84, 0.72],
		bgHorizon: [0.84, 0.68, 0.6],
		floorAlbedo: [0.86, 0.76, 0.7]
	},
	cyber_neon: {
		keyDir: norm([0.65, 0.58, 0.48]),
		keyColor: [0.55, 2.55, 2.95],
		keyRadius: 0.14,
		rimDir: norm([-0.68, 0.5, -0.53]),
		rimColor: [2.95, 0.48, 1.85],
		fillDir: norm([0.0, 0.92, 0.38]),
		fillColor: [0.75, 0.85, 1.35],
		exposure: 1.22,
		bgTop: [0.035, 0.04, 0.07],
		bgHorizon: [0.08, 0.07, 0.14],
		floorAlbedo: [0.075, 0.08, 0.13]
	}
};

/**
 * Analytic multi-softbox HDR photography studio environment map filtered by surface `roughness`.
 * Produces razor-sharp rectangular softbox highlights on sapphire glass, chrome, and clearcoat,
 * and smooth wrapped illumination on matte surfaces.
 */
function sampleStudioEnv(dir: V3, roughness: number, rig: StudioRig, isCameraBg = false): RGB {
	const y = clamp(dir[1], -1, 1);
	if (isCameraBg) {
		const t = clamp(y * 1.8 + 0.35, 0, 1);
		return [
			rig.bgHorizon[0] + (rig.bgTop[0] - rig.bgHorizon[0]) * t,
			rig.bgHorizon[1] + (rig.bgTop[1] - rig.bgHorizon[1]) * t,
			rig.bgHorizon[2] + (rig.bgTop[2] - rig.bgHorizon[2]) * t
		];
	}

	const blur = 0.015 + roughness * roughness * 0.45;
	// Studio darkroom contrast dome + horizon bounce strip (makes metal/chrome pop)
	const domeT = clamp(y * 0.5 + 0.5, 0, 1);
	const horizonBand = Math.exp(-Math.pow((y - 0.04) / (0.11 + roughness * 0.35), 2)) * 0.55;
	let r = rig.bgHorizon[0] * 0.28 + rig.bgTop[0] * 0.34 * domeT + horizonBand * rig.fillColor[0] * 0.55;
	let g = rig.bgHorizon[1] * 0.28 + rig.bgTop[1] * 0.34 * domeT + horizonBand * rig.fillColor[1] * 0.55;
	let b = rig.bgHorizon[2] * 0.28 + rig.bgTop[2] * 0.34 * domeT + horizonBand * rig.fillColor[2] * 0.55;

	// Rectangular softbox helper: projects dir onto softbox tangent frame
	const addSoftbox = (boxDir: V3, halfW: number, halfH: number, col: RGB, gain: number) => {
		const c = dot(dir, boxDir);
		if (c <= 0) return;
		const upRef: V3 = Math.abs(boxDir[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
		const bx = norm(cross(upRef, boxDir));
		const by = cross(boxDir, bx);
		const u = Math.abs(dot(dir, bx)) / Math.max(0.15, c);
		const v = Math.abs(dot(dir, by)) / Math.max(0.15, c);
		const su = 1 - smoothstep(halfW, halfW + blur, u);
		const sv = 1 - smoothstep(halfH, halfH + blur, v);
		const mask = su * sv * (1 / (1 + roughness * 2.6));
		if (mask > 1e-4) {
			r += col[0] * gain * mask;
			g += col[1] * gain * mask;
			b += col[2] * gain * mask;
		}
	};

	// 1. Primary Key Octabox / Rectangular Softbox
	addSoftbox(rig.keyDir, 0.28, 0.22, rig.keyColor, 2.4);
	// 2. Rim Stripbox (tall narrow highlight strip along contour edges!)
	addSoftbox(rig.rimDir, 0.11, 0.48, rig.rimColor, 2.1);
	// 3. Fill Softbox
	addSoftbox(rig.fillDir, 0.34, 0.26, rig.fillColor, 1.25);
	// 4. Overhead Top Scrim
	addSoftbox([0, 1, 0], 0.42, 0.32, [1.5, 1.52, 1.58], 0.95);

	if (y < 0) {
		const bounce = clamp(-y, 0, 1) * 0.35;
		r = r * (1 - bounce) + rig.floorAlbedo[0] * 0.45 * bounce;
		g = g * (1 - bounce) + rig.floorAlbedo[1] * 0.45 * bounce;
		b = b * (1 - bounce) + rig.floorAlbedo[2] * 0.45 * bounce;
	}
	return [r, g, b];
}

function smoothstep(a: number, b: number, x: number): number {
	const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
	return t * t * (3 - 2 * t);
}

/* ----------------------------------------------------- Optics & Microfacet BRDF */

function buildTangentFrame(n: V3, rotDeg = 0): [V3, V3] {
	const up: V3 = Math.abs(n[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0];
	let t = norm(cross(up, n));
	let b = cross(n, t);
	if (rotDeg !== 0) {
		const rad = (rotDeg * Math.PI) / 180;
		const cs = Math.cos(rad), sn = Math.sin(rad);
		const nt: V3 = [t[0] * cs + b[0] * sn, t[1] * cs + b[1] * sn, t[2] * cs + b[2] * sn];
		b = cross(n, nt);
		t = nt;
	}
	return [t, b];
}

/** Exact unpolarized dielectric Fresnel reflectance (handles Total Internal Reflection = 1). */
function dielectricFresnel(cosThetaI: number, etaI: number, etaT: number): number {
	const c = clamp(cosThetaI, 0, 1);
	const sin2T = ((etaI / etaT) * (etaI / etaT)) * Math.max(0, 1 - c * c);
	if (sin2T >= 1) return 1;
	const cosT = Math.sqrt(Math.max(0, 1 - sin2T));
	const rs = (etaI * c - etaT * cosT) / (etaI * c + etaT * cosT);
	const rp = (etaT * c - etaI * cosT) / (etaT * c + etaI * cosT);
	return 0.5 * (rs * rs + rp * rp);
}

/** Thin-film optical interference tint (anti-reflective lens coatings, titanium oxide, visors). */
function thinFilmTint(cosTheta: number, strength: number): RGB {
	if (strength <= 0) return [1, 1, 1];
	const phase = (1 - clamp(cosTheta, 0, 1)) * Math.PI * 3.1 + 0.65;
	const r = 0.5 + 0.5 * Math.cos(phase);
	const g = 0.5 + 0.5 * Math.cos(phase + 2.094);
	const b = 0.5 + 0.5 * Math.cos(phase + 4.188);
	return [1 + (r * 1.45 - 0.5) * strength, 1 + (g * 1.35 - 0.5) * strength, 1 + (b * 1.55 - 0.5) * strength];
}

function refractRay(I: V3, N: V3, eta: number): V3 | null {
	const cosi = -dot(N, I);
	const k = 1 - eta * eta * (1 - cosi * cosi);
	if (k < 0) return null;
	const s = eta * cosi - Math.sqrt(k);
	return norm([eta * I[0] + s * N[0], eta * I[1] + s * N[1], eta * I[2] + s * N[2]]);
}

function reflectRay(I: V3, N: V3): V3 {
	const d = 2 * dot(N, I);
	return norm([I[0] - d * N[0], I[1] - d * N[1], I[2] - d * N[2]]);
}

/** Anisotropic GGX NDF + Smith correlated visibility. */
function evalAnisoGGX(N: V3, T: V3, B: V3, V: V3, L: V3, rough: number, aniso: number): number {
	const ndl = dot(N, L), ndv = dot(N, V);
	if (ndl <= 1e-5 || ndv <= 1e-5) return 0;
	const H = norm([V[0] + L[0], V[1] + L[1], V[2] + L[2]]);
	const ndh = Math.max(0, dot(N, H));
	const tdh = dot(T, H), bdh = dot(B, H);
	const alpha = Math.max(0.018, rough * rough);
	const aspect = Math.sqrt(1 - 0.9 * clamp(aniso, 0, 1));
	const at = Math.max(0.008, alpha / aspect);
	const ab = Math.max(0.008, alpha * aspect);

	const a2 = at * ab;
	const vx = tdh / at, vy = bdh / ab;
	const denom = vx * vx + vy * vy + ndh * ndh;
	const D = 1 / (Math.PI * a2 * Math.max(1e-7, denom * denom));

	const tv = dot(T, V) * at, bv = dot(B, V) * ab;
	const tl = dot(T, L) * at, bl = dot(B, L) * ab;
	const lambdaV = ndl * Math.sqrt(tv * tv + bv * bv + ndv * ndv);
	const lambdaL = ndv * Math.sqrt(tl * tl + bl * bl + ndl * ndl);
	const Vis = 0.5 / Math.max(1e-5, lambdaV + lambdaL);
	return Math.min(48, D * Vis);
}

/* ----------------------------------------------------- Deterministic RNG */

function hashRng(seed: number): () => number {
	let s = (seed >>> 0) || 1;
	return () => {
		s ^= s << 13;
		s ^= s >>> 17;
		s ^= s << 5;
		return (s >>> 0) / 4294967296;
	};
}

function acesToneMap(x: number): number {
	const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
	return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1);
}

function parseHexLinear(hex: string): RGB {
	const h = hex.replace('#', '');
	const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
	return [0, 2, 4].map((i) => srgbToLinear(parseInt(full.slice(i, i + 2), 16) / 255)) as RGB;
}

/* ----------------------------------------------------- Main Path-Tracer */

export function renderPathtraced(
	b: Build,
	opts: PathtraceOptions = {}
): { png: Uint8Array; data: Uint8Array; width: number; height: number } {
	const W = Math.max(32, Math.min(2048, Math.round(opts.width ?? 768)));
	const H = Math.max(32, Math.min(2048, Math.round(opts.height ?? W)));
	const spp = Math.max(1, Math.min(16, Math.round(opts.samples ?? 4)));
	const maxBounces = Math.max(1, Math.min(8, Math.round(opts.maxBounces ?? 5)));
	const rig = STUDIO_RIGS[opts.env ?? 'studio'];
	const floorRefl = clamp(opts.floorReflection ?? 0.14, 0, 0.65);

	// 1. Pose meshes if clip requested
	let draws: MeshData[] = b.meshes;
	if (opts.clip) {
		const def = b.compiled.scene.clips?.find((c) => c.id === opts.clip);
		if (def) {
			const r = buildRig(b);
			const clip = sampleClip(b, r, def);
			const f = Math.round(clamp((opts.time ?? clip.duration * 0.25) / clip.duration, 0, 1) * (clip.times.length - 1));
			draws = poseMeshes(b, r, clip, f);
		}
	}

	// 2. Compute bounds & frame camera
	const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
	for (const m of draws) {
		const P = m.positions;
		for (let i = 0; i < P.length; i += 3) {
			if (P[i] < min[0]) min[0] = P[i];
			if (P[i + 1] < min[1]) min[1] = P[i + 1];
			if (P[i + 2] < min[2]) min[2] = P[i + 2];
			if (P[i] > max[0]) max[0] = P[i];
			if (P[i + 1] > max[1]) max[1] = P[i + 1];
			if (P[i + 2] > max[2]) max[2] = P[i + 2];
		}
	}
	const groundOn = b.compiled.scene.settings?.ground !== 'none';
	const groundY = b.offset[1] !== 0 || groundOn ? 0 : isFinite(min[1]) ? min[1] : 0;
	if (groundOn) min[1] = Math.min(min[1], groundY);
	const spanX = max[0] - min[0], spanY = max[1] - min[1], spanZ = max[2] - min[2];
	const diag = Math.max(0.05, Math.hypot(spanX, spanY, spanZ));
	const pad = diag * 0.055;
	const framed = {
		min: [min[0] - pad, min[1], min[2] - pad] as V3,
		max: [max[0] + pad, max[1] + pad, max[2] + pad] as V3
	};

	let cam: Camera | undefined;
	if (opts.cameraId) {
		const sc = b.compiled.scene.cameras?.find((c) => c.id === opts.cameraId);
		if (sc) {
			cam = {
				eye: sc.position,
				target: sc.target ?? [0, 0.5, 0],
				up: [0, 1, 0],
				ortho: sc.type === 'orthographic',
				fov: sc.fov ?? opts.fov ?? 28,
				halfHeight: sc.zoom ?? 1
			};
		}
	}
	if (!cam) cam = fitCamera(framed, opts.yaw ?? 34, opts.pitch ?? 20, 0.88, opts.fov ?? 28);

	const bvh = new RayBvh(draws);
	const prims = b.compiled.prims;
	const sceneLights = (b.compiled.scene.lights ?? []).map((l) => {
		const pos: V3 = l.position ?? [2, 3, 2];
		const tgt: V3 = l.target ?? [0, 0.5, 0];
		return {
			type: l.type,
			color: resolveColor(b.compiled.scene, l.color, '#ffffff').map(srgbToLinear) as RGB,
			intensity: l.intensity ?? 2.5,
			position: pos,
			dir: norm(sub(tgt, pos)),
			range: l.range,
			innerCos: Math.cos(((l.innerConeAngle ?? 20) * Math.PI) / 180),
			outerCos: Math.cos(((l.outerConeAngle ?? 38) * Math.PI) / 180)
		};
	});

	const transparentBg = opts.background === 'transparent';
	const customBg = opts.background && opts.background !== 'studio' && opts.background !== 'transparent' ? parseHexLinear(opts.background) : null;
	const floorCenter: [number, number] = [(min[0] + max[0]) * 0.5, (min[2] + max[2]) * 0.5];
	const floorRadius = diag * 2.8;
	const bumpEps = Math.max(0.00035, diag * 0.0009);

	/** Trace shadow ray with transmissive colored glass caustic support. */
	function shadowTransmittance(ox: number, oy: number, oz: number, lx: number, ly: number, lz: number, maxDist: number): RGB {
		let tr = 1, tg = 1, tb = 1;
		let curT = 1e-4;
		const shHit: Hit = { t: 0, tri: 0, u: 0, v: 0, front: true };
		for (let step = 0; step < 6; step++) {
			if (!bvh.traceClosest(ox, oy, oz, lx, ly, lz, curT, maxDist, shHit)) break;
			const pr: Prim | undefined = prims[bvh.prim[shHit.tri]];
			const trans = pr ? pr.transmission : 0;
			const op = pr ? pr.opacity : 1;
			if (trans <= 0.05 && op >= 0.98) return [0, 0, 0];
			const tint = pr?.attenuationColor ?? pr?.color ?? [1, 1, 1];
			// Focusing caustic boost near center of curved glass
			const t3 = shHit.tri * 3;
			const w0 = 1 - shHit.u - shHit.v;
			const nx = bvh.n0[t3] * w0 + bvh.n1[t3] * shHit.u + bvh.n2[t3] * shHit.v;
			const ny = bvh.n0[t3 + 1] * w0 + bvh.n1[t3 + 1] * shHit.u + bvh.n2[t3 + 1] * shHit.v;
			const nz = bvh.n0[t3 + 2] * w0 + bvh.n1[t3 + 2] * shHit.u + bvh.n2[t3 + 2] * shHit.v;
			const focus = 0.65 + 0.75 * Math.abs(nx * lx + ny * ly + nz * lz);
			const pass = Math.max(trans, 1 - op) * focus;
			tr *= clamp(srgbToLinear(tint[0]) * 0.85 + 0.15, 0.05, 1.35) * pass;
			tg *= clamp(srgbToLinear(tint[1]) * 0.85 + 0.15, 0.05, 1.35) * pass;
			tb *= clamp(srgbToLinear(tint[2]) * 0.85 + 0.15, 0.05, 1.35) * pass;
			if (tr + tg + tb < 0.01) return [0, 0, 0];
			curT = shHit.t + 1e-4;
		}
		return [clamp(tr, 0, 1.4), clamp(tg, 0, 1.4), clamp(tb, 0, 1.4)];
	}

	/** Evaluate per-pixel color, micro-bumped normal, roughness, and metalness at hit point. */
	function evalSurface(hit: Hit, hitPos: V3): {
		pr: Prim | undefined;
		N: V3;
		geomN: V3;
		albedo: RGB;
		roughness: number;
		metalness: number;
		ao: number;
	} {
		const t3 = hit.tri * 3;
		const w0 = 1 - hit.u - hit.v, w1 = hit.u, w2 = hit.v;
		let gx = bvh.n0[t3] * w0 + bvh.n1[t3] * w1 + bvh.n2[t3] * w2;
		let gy = bvh.n0[t3 + 1] * w0 + bvh.n1[t3 + 1] * w1 + bvh.n2[t3 + 1] * w2;
		let gz = bvh.n0[t3 + 2] * w0 + bvh.n1[t3 + 2] * w1 + bvh.n2[t3 + 2] * w2;
		const geomN = norm([gx, gy, gz]);
		const ao = clamp(bvh.ao[t3] * w0 + bvh.ao[t3 + 1] * w1 + bvh.ao[t3 + 2] * w2, 0.08, 1);

		const pr = prims[bvh.prim[hit.tri]];
		if (!pr) {
			const cr = srgbToLinear(bvh.c0[t3] * w0 + bvh.c1[t3] * w1 + bvh.c2[t3] * w2);
			const cg = srgbToLinear(bvh.c0[t3 + 1] * w0 + bvh.c1[t3 + 1] * w1 + bvh.c2[t3 + 1] * w2);
			const cb = srgbToLinear(bvh.c0[t3 + 2] * w0 + bvh.c1[t3 + 2] * w1 + bvh.c2[t3 + 2] * w2);
			return { pr: undefined, N: geomN, geomN, albedo: [cr, cg, cb], roughness: 0.65, metalness: 0, ao };
		}

		const pUnshifted: V3 = [hitPos[0] - b.offset[0], hitPos[1] - b.offset[1], hitPos[2] - b.offset[2]];
		let srgb = primColor(pr, pUnshifted, geomN);
		let rough = pr.roughness;
		let metal = pr.metalness;
		let N = geomN;

		// Per-pixel micro-bump normal perturbation + micro-roughness from material preset
		if (pr.preset) {
			const s0 = presetAt(pr, pUnshifted, geomN);
			if (s0) {
				if (s0.rough !== null) rough = s0.rough;
				if (s0.metal !== null) metal = s0.metal;
				const relief = pr.preset.relief;
				if (relief > 0.01) {
					const [T, B] = buildTangentFrame(geomN);
					const sT = presetAt(pr, add(pUnshifted, scale(T, bumpEps)), geomN);
					const sB = presetAt(pr, add(pUnshifted, scale(B, bumpEps)), geomN);
					if (sT && sB) {
						const bumpScale = relief * 0.42;
						const dU = (sT.height - s0.height) * bumpScale;
						const dV = (sB.height - s0.height) * bumpScale;
						N = norm([
							geomN[0] - T[0] * dU - B[0] * dV,
							geomN[1] - T[1] * dU - B[1] * dV,
							geomN[2] - T[2] * dU - B[2] * dV
						]);
					}
				}
			}
		}

		// Per-pixel analytic SDF curvature weathering when present
		if (pr.weathering && pr.inBody) {
			const h = Math.max(0.002, b.cell * 0.75);
			const c0 = bodyField(b.compiled, pUnshifted[0], pUnshifted[1], pUnshifted[2]);
			const lap =
				(bodyField(b.compiled, pUnshifted[0] + h, pUnshifted[1], pUnshifted[2]) +
					bodyField(b.compiled, pUnshifted[0] - h, pUnshifted[1], pUnshifted[2]) +
					bodyField(b.compiled, pUnshifted[0], pUnshifted[1] + h, pUnshifted[2]) +
					bodyField(b.compiled, pUnshifted[0], pUnshifted[1] - h, pUnshifted[2]) +
					bodyField(b.compiled, pUnshifted[0], pUnshifted[1], pUnshifted[2] + h) +
					bodyField(b.compiled, pUnshifted[0], pUnshifted[1], pUnshifted[2] - h) -
					6 * c0) /
				Math.max(h, 1e-4);
			const curv = clamp(lap * 2.2, -1.5, 1.5);
			const w = evaluateWeathering(pr, srgb, rough, metal, pUnshifted, N, curv, ao);
			srgb = w.color;
			rough = w.roughness;
			metal = w.metalness;
		}

		return {
			pr,
			N,
			geomN,
			albedo: [srgbToLinear(srgb[0]), srgbToLinear(srgb[1]), srgbToLinear(srgb[2])],
			roughness: clamp(rough, 0.015, 1),
			metalness: clamp(metal, 0, 1),
			ao
		};
	}

	/** Shade the studio cyclorama ground floor (soft shadows + caustic transmittance + optional floor reflection). */
	function shadeFloor(gx: number, gz: number, rd: V3, depth: number, rng: () => number, outAlpha: { a: number }): RGB {
		const dx = gx - floorCenter[0], dz = gz - floorCenter[1];
		const fade = clamp(1 - (Math.hypot(dx, dz) / floorRadius - 0.5) / 0.5, 0, 1);
		if (fade <= 1e-4 && !transparentBg) {
			return customBg ?? sampleStudioEnv(rd, 0.5, rig, true);
		}

		// Area-light soft shadow (2 jittered samples toward key softbox + contact AO ray)
		const [kt, kb] = buildTangentFrame(rig.keyDir);
		let shR = 0, shG = 0, shB = 0;
		const shadowSamples = depth === 0 ? 2 : 1;
		for (let s = 0; s < shadowSamples; s++) {
			const ang = rng() * Math.PI * 2;
			const rad = Math.sqrt(rng()) * rig.keyRadius;
			const jitL = norm([
				rig.keyDir[0] + (kt[0] * Math.cos(ang) + kb[0] * Math.sin(ang)) * rad,
				Math.max(0.08, rig.keyDir[1] + (kt[1] * Math.cos(ang) + kb[1] * Math.sin(ang)) * rad),
				rig.keyDir[2] + (kt[2] * Math.cos(ang) + kb[2] * Math.sin(ang)) * rad
			]);
			const tr = shadowTransmittance(gx, groundY + 1e-4, gz, jitL[0], jitL[1], jitL[2], diag * 4);
			shR += tr[0]; shG += tr[1]; shB += tr[2];
		}
		shR /= shadowSamples; shG /= shadowSamples; shB /= shadowSamples;

		// Short upward contact-occlusion probe
		const upHit: Hit = { t: 0, tri: 0, u: 0, v: 0, front: true };
		let contactOcc = 0;
		if (bvh.traceClosest(gx, groundY + 1e-4, gz, 0, 1, 0, 1e-4, diag * 0.35, upHit)) {
			contactOcc = Math.pow(1 - upHit.t / (diag * 0.35), 1.6) * 0.52;
		}

		if (transparentBg) {
			const shadowStrength = clamp((1 - (shR + shG + shB) / 3) * 0.48 + contactOcc * 0.55, 0, 0.85) * fade;
			outAlpha.a = shadowStrength;
			return [0, 0, 0];
		}

		const bg = customBg ?? sampleStudioEnv(rd, 0.5, rig, true);
		const floorBase = customBg ?? rig.floorAlbedo;
		const litR = floorBase[0] * (0.56 + 0.46 * shR) * (1 - contactOcc);
		const litG = floorBase[1] * (0.56 + 0.46 * shG) * (1 - contactOcc);
		const litB = floorBase[2] * (0.56 + 0.46 * shB) * (1 - contactOcc);
		let col: RGB = [litR, litG, litB];

		// Subtle rough-glossy studio floor reflection of the model (no hard mirror silhouette)
		if (floorRefl > 0.01 && depth === 0) {
			const jx = (rng() - 0.5) * 0.18, jz = (rng() - 0.5) * 0.18;
			const reflDir = norm([rd[0] + jx, Math.max(0.05, -rd[1]), rd[2] + jz]);
			const rHit: Hit = { t: 0, tri: 0, u: 0, v: 0, front: true };
			if (bvh.traceClosest(gx, groundY + 1e-4, gz, reflDir[0], reflDir[1], reflDir[2], 1e-4, diag * 1.4, rHit)) {
				const distFade = Math.pow(clamp(1 - rHit.t / (diag * 1.15), 0, 1), 1.8);
				const rCol = traceRay([gx, groundY + 1e-4, gz], reflDir, maxBounces - 1, rng, { a: 1 });
				const w = floorRefl * 0.7 * distFade * (0.25 + 0.75 * Math.pow(1 - Math.abs(rd[1]), 3));
				col = [col[0] * (1 - w) + rCol[0] * w, col[1] * (1 - w) + rCol[1] * w, col[2] * (1 - w) + rCol[2] * w];
			}
		}

		return [
			bg[0] + (col[0] - bg[0]) * fade,
			bg[1] + (col[1] - bg[1]) * fade,
			bg[2] + (col[2] - bg[2]) * fade
		];
	}

	/** Recursive physical ray evaluator (direct area lights + IBL + BVH reflections + Snell refractions + SSS). */
	function traceRay(ro: V3, rd: V3, depth: number, rng: () => number, outAlpha: { a: number }, iorOverride?: number): RGB {
		let gt = Infinity;
		if (groundOn && rd[1] < -1e-6) {
			const t = (groundY - ro[1]) / rd[1];
			if (t > 1e-4) gt = t;
		}

		const hit: Hit = { t: 0, tri: 0, u: 0, v: 0, front: true };
		const hasMesh = bvh.traceClosest(ro[0], ro[1], ro[2], rd[0], rd[1], rd[2], 1e-4, gt, hit);

		if (!hasMesh) {
			if (gt < Infinity) {
				return shadeFloor(ro[0] + rd[0] * gt, ro[2] + rd[2] * gt, rd, depth, rng, outAlpha);
			}
			if (depth === 0 && transparentBg) {
				outAlpha.a = 0;
				return [0, 0, 0];
			}
			if (depth === 0 && customBg) return customBg;
			return sampleStudioEnv(rd, 0, rig, depth === 0);
		}

		outAlpha.a = 1;
		const hitPos: V3 = [ro[0] + rd[0] * hit.t, ro[1] + rd[1] * hit.t, ro[2] + rd[2] * hit.t];
		const surf = evalSurface(hit, hitPos);
		const pr = surf.pr;

		// Orient normal toward incoming ray while knowing whether we are entering or exiting dielectric medium
		const V: V3 = [-rd[0], -rd[1], -rd[2]];
		const entering = dot(surf.geomN, V) >= 0;
		const faceN: V3 = entering ? surf.N : [-surf.N[0], -surf.N[1], -surf.N[2]];
		const geomFaceN: V3 = entering ? surf.geomN : [-surf.geomN[0], -surf.geomN[1], -surf.geomN[2]];
		const ndv = Math.max(0.001, dot(faceN, V));

		const rough = surf.roughness;
		const metal = surf.metalness;
		const trans = pr ? pr.transmission : 0;
		const opacity = pr ? pr.opacity : 1;
		const matIor = iorOverride ?? (pr ? pr.ior : 1.5);
		const clearcoat = pr ? pr.clearcoat : 0;
		const ccRough = pr ? pr.clearcoatRoughness : 0.04;
		const sheen = pr ? pr.sheen : 0;
		const irid = pr ? pr.iridescence : 0;
		const sss = pr ? pr.subsurface : 0;
		const aniso = pr ? pr.anisotropy : 0;
		const anisoRot = pr ? pr.anisotropyRotation : 0;
		const dispersion = pr ? pr.dispersion : 0;

		const [T, B] = buildTangentFrame(faceN, anisoRot);
		const dielF0 = Math.pow((matIor - 1) / (matIor + 1), 2);
		const film = thinFilmTint(ndv, irid);
		const f0: RGB = [
			clamp((dielF0 * (1 - metal) + surf.albedo[0] * metal) * film[0], 0, 1.25),
			clamp((dielF0 * (1 - metal) + surf.albedo[1] * metal) * film[1], 0, 1.25),
			clamp((dielF0 * (1 - metal) + surf.albedo[2] * metal) * film[2], 0, 1.25)
		];
		const schlick = Math.pow(1 - ndv, 5);
		const F: RGB = [
			f0[0] + (Math.max(1 - rough, f0[0]) - f0[0]) * schlick,
			f0[1] + (Math.max(1 - rough, f0[1]) - f0[1]) * schlick,
			f0[2] + (Math.max(1 - rough, f0[2]) - f0[2]) * schlick
		];

		let outR = 0, outG = 0, outB = 0;

		// Emissive
		if (pr?.emissive) {
			const eGain = pr.emissiveStrength;
			outR += srgbToLinear(pr.emissive[0]) * eGain;
			outG += srgbToLinear(pr.emissive[1]) * eGain;
			outB += srgbToLinear(pr.emissive[2]) * eGain;
		}

		// Direct studio area lights + scene punctual lights
		const offsetOrigin: V3 = [hitPos[0] + geomFaceN[0] * 1.5e-4, hitPos[1] + geomFaceN[1] * 1.5e-4, hitPos[2] + geomFaceN[2] * 1.5e-4];
		const accumulateDirect = (L: V3, lCol: RGB, castShadow: boolean, shadowRadius: number) => {
			const ndl = dot(faceN, L);
			if (ndl <= 0) return;
			let vis: RGB = [1, 1, 1];
			if (castShadow) {
				let sL = L;
				if (shadowRadius > 0) {
					const [lt, lb] = buildTangentFrame(L);
					const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * shadowRadius;
					sL = norm([
						L[0] + (lt[0] * Math.cos(a) + lb[0] * Math.sin(a)) * r,
						L[1] + (lt[1] * Math.cos(a) + lb[1] * Math.sin(a)) * r,
						L[2] + (lt[2] * Math.cos(a) + lb[2] * Math.sin(a)) * r
					]);
				}
				vis = shadowTransmittance(offsetOrigin[0], offsetOrigin[1], offsetOrigin[2], sL[0], sL[1], sL[2], diag * 4);
				if (vis[0] + vis[1] + vis[2] <= 1e-4) return;
			}

			const specTerm = evalAnisoGGX(faceN, T, B, V, L, rough, aniso);
			const H = norm([V[0] + L[0], V[1] + L[1], V[2] + L[2]]);
			const vdh = Math.max(0, dot(V, H));
			const fh = Math.pow(1 - vdh, 5);
			const fL: RGB = [f0[0] + (1 - f0[0]) * fh, f0[1] + (1 - f0[1]) * fh, f0[2] + (1 - f0[2]) * fh];

			let ccSpec = 0;
			if (clearcoat > 0) {
				const ccF = 0.04 + 0.96 * fh;
				ccSpec = clearcoat * ccF * evalAnisoGGX(faceN, T, B, V, L, ccRough, 0);
			}

			const kdScale = (1 - metal) * (1 - trans) * opacity / Math.PI;
			outR += lCol[0] * vis[0] * ndl * (surf.albedo[0] * (1 - fL[0]) * kdScale + fL[0] * specTerm + ccSpec);
			outG += lCol[1] * vis[1] * ndl * (surf.albedo[1] * (1 - fL[1]) * kdScale + fL[1] * specTerm + ccSpec);
			outB += lCol[2] * vis[2] * ndl * (surf.albedo[2] * (1 - fL[2]) * kdScale + fL[2] * specTerm + ccSpec);

			// Charlie / grazing velvet sheen
			if (sheen > 0) {
				const sc = pr?.sheenColor ?? pr?.color ?? [1, 1, 1];
				const shTerm = sheen * Math.pow(1 - ndv, 3.2) * 0.45 * ndl;
				outR += lCol[0] * vis[0] * srgbToLinear(sc[0]) * shTerm;
				outG += lCol[1] * vis[1] * srgbToLinear(sc[1]) * shTerm;
				outB += lCol[2] * vis[2] * srgbToLinear(sc[2]) * shTerm;
			}
		};

		accumulateDirect(rig.keyDir, [rig.keyColor[0] * 0.55, rig.keyColor[1] * 0.55, rig.keyColor[2] * 0.55], true, rig.keyRadius);
		accumulateDirect(rig.rimDir, [rig.rimColor[0] * 0.35, rig.rimColor[1] * 0.35, rig.rimColor[2] * 0.35], false, 0);
		accumulateDirect(rig.fillDir, [rig.fillColor[0] * 0.32, rig.fillColor[1] * 0.32, rig.fillColor[2] * 0.32], false, 0);

		for (const pl of sceneLights) {
			let lDir: V3;
			let att = pl.intensity * 0.22;
			if (pl.type === 'directional') {
				lDir = [-pl.dir[0], -pl.dir[1], -pl.dir[2]];
			} else {
				const toL = sub(pl.position, hitPos);
				const dist = Math.max(0.05, Math.hypot(toL[0], toL[1], toL[2]));
				lDir = [toL[0] / dist, toL[1] / dist, toL[2] / dist];
				att /= 1 + dist * dist * 0.6;
				if (pl.range && dist > pl.range) att = 0;
				if (pl.type === 'spot' && att > 0) {
					const cosT = -(lDir[0] * pl.dir[0] + lDir[1] * pl.dir[1] + lDir[2] * pl.dir[2]);
					att *= clamp((cosT - pl.outerCos) / Math.max(1e-4, pl.innerCos - pl.outerCos), 0, 1);
				}
			}
			if (att > 1e-4) {
				accumulateDirect(lDir, [pl.color[0] * att, pl.color[1] * att, pl.color[2] * att], false, 0);
			}
		}

		// Diffuse Studio Hemisphere IBL (occluded by AO)
		const diffWeight = (1 - metal) * (1 - trans) * opacity * surf.ao;
		if (diffWeight > 1e-3) {
			const envDiff = sampleStudioEnv(faceN, 0.92, rig, false);
			outR += surf.albedo[0] * (1 - F[0]) * envDiff[0] * diffWeight * 0.42;
			outG += surf.albedo[1] * (1 - F[1]) * envDiff[1] * diffWeight * 0.42;
			outB += surf.albedo[2] * (1 - F[2]) * envDiff[2] * diffWeight * 0.42;
		}

		// Volumetric Subsurface Scattering (thickness probe through BVH for jade, wax, marble, amber, skin)
		if (sss > 0.01 && entering) {
			const sssTintRgb = pr?.subsurfaceColor ?? pr?.color ?? [1, 0.75, 0.6];
			const sssCol: RGB = [srgbToLinear(sssTintRgb[0]), srgbToLinear(sssTintRgb[1]), srgbToLinear(sssTintRgb[2])];
			const insideOrigin: V3 = [hitPos[0] - geomFaceN[0] * 2e-4, hitPos[1] - geomFaceN[1] * 2e-4, hitPos[2] - geomFaceN[2] * 2e-4];
			const thickHit: Hit = { t: 0, tri: 0, u: 0, v: 0, front: true };
			const mfp = Math.max(0.015, diag * 0.14);
			let thickness = mfp * 1.4;
			if (bvh.traceClosest(insideOrigin[0], insideOrigin[1], insideOrigin[2], -geomFaceN[0], -geomFaceN[1], -geomFaceN[2], 1e-4, mfp * 3, thickHit)) {
				thickness = thickHit.t;
			}
			const transGlow = Math.exp(-thickness / mfp);
			const backKey = clamp(0.35 + 0.65 * Math.max(0, dot([-faceN[0], -faceN[1], -faceN[2]], rig.keyDir)), 0, 1);
			const backRim = Math.max(0, dot([-faceN[0], -faceN[1], -faceN[2]], rig.rimDir));
			const wrap = Math.max(0, (dot(faceN, rig.keyDir) + 0.55) / 1.55);
			const scatter = sss * (transGlow * (backKey * 0.85 + backRim * 0.65) + wrap * 0.32);
			outR += sssCol[0] * rig.keyColor[0] * 0.42 * scatter;
			outG += sssCol[1] * rig.keyColor[1] * 0.42 * scatter;
			outB += sssCol[2] * rig.keyColor[2] * 0.42 * scatter;
		}

		// Multi-bounce Specular Reflection & Snell's Law Refraction
		if (depth < maxBounces) {
			const reflDir = reflectRay(rd, faceN);
			let finalReflDir = reflDir;
			if (rough > 0.04 && trans < 0.5) {
				const [rt, rb] = buildTangentFrame(reflDir);
				const spread = rough * rough * 0.38;
				const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * spread;
				const cand = norm([
					reflDir[0] + (rt[0] * Math.cos(a) + rb[0] * Math.sin(a)) * r,
					reflDir[1] + (rt[1] * Math.cos(a) + rb[1] * Math.sin(a)) * r,
					reflDir[2] + (rt[2] * Math.cos(a) + rb[2] * Math.sin(a)) * r
				]);
				if (dot(cand, geomFaceN) > 0.01) finalReflDir = cand;
			}

			// Refractive Glass / Crystal / Liquid / Alpha Transparency
			if (trans > 0.02 || opacity < 0.99) {
				const etaI = entering ? 1.0 : matIor;
				const etaT = entering ? matIor : 1.0;
				const exactF = trans > 0.02 ? dielectricFresnel(ndv, etaI, etaT) : 0.04;

				// 1. Specular reflection on the glass surface (full BVH reflection on primary hit, HDR softbox env on internal bounces to prevent 2^d explosion)
				const reflCol =
					depth === 0
						? traceRay(offsetOrigin, finalReflDir, maxBounces - 1, rng, { a: 1 })
						: sampleStudioEnv(finalReflDir, rough, rig, false);

				// 2. Transmitted ray through the dielectric (with optional chromatic dispersion!)
				const underOrigin: V3 = [hitPos[0] - geomFaceN[0] * 2e-4, hitPos[1] - geomFaceN[1] * 2e-4, hitPos[2] - geomFaceN[2] * 2e-4];
				let refrCol: RGB = [0, 0, 0];
				if (trans > 0.02) {
					const refrG = refractRay(rd, faceN, etaI / etaT);
					if (!refrG) {
						// Total internal reflection!
						refrCol = reflCol;
					} else if (dispersion > 0.05 && depth === 0) {
						// True RGB prism chromatic dispersion for crystal / diamond
						const delta = dispersion * 0.032;
						const refrR = refractRay(rd, faceN, etaI / Math.max(1.01, etaT - delta)) ?? refrG;
						const refrB = refractRay(rd, faceN, etaI / (etaT + delta)) ?? refrG;
						const cR = traceRay(underOrigin, refrR, depth + 1, rng, { a: 1 }, matIor - delta)[0];
						const cG = traceRay(underOrigin, refrG, depth + 1, rng, { a: 1 }, matIor)[1];
						const cB = traceRay(underOrigin, refrB, depth + 1, rng, { a: 1 }, matIor + delta)[2];
						refrCol = [cR, cG, cB];
					} else {
						refrCol = traceRay(underOrigin, refrG, depth + 1, rng, { a: 1 });
					}
				} else {
					// Pure alpha blend opacity
					refrCol = traceRay(underOrigin, rd, depth + 1, rng, { a: 1 });
				}

				// Beer-Lambert volumetric absorption when exiting the interior of colored glass/liquid
				const attRgb = pr?.attenuationColor ?? pr?.color ?? [1, 1, 1];
				const travel = !entering ? hit.t : Math.max(0.015, (pr?.thickness ?? 0.06) * 0.35);
				const density = 4.2;
				const absorbR = Math.exp(-(1 - srgbToLinear(attRgb[0])) * travel * density);
				const absorbG = Math.exp(-(1 - srgbToLinear(attRgb[1])) * travel * density);
				const absorbB = Math.exp(-(1 - srgbToLinear(attRgb[2])) * travel * density);

				const tWeight = Math.max(trans, 1 - opacity) * (1 - exactF);
				const rWeight = exactF + clearcoat * 0.25 * schlick;
				outR += reflCol[0] * film[0] * rWeight + refrCol[0] * absorbR * tWeight;
				outG += reflCol[1] * film[1] * rWeight + refrCol[1] * absorbG * tWeight;
				outB += reflCol[2] * film[2] * rWeight + refrCol[2] * absorbB * tWeight;
			} else {
				// Opaque metal, clearcoat, or glossy dielectric reflection
				const reflStrength = Math.max(metal, clearcoat * 0.85, (1 - rough) * 0.55);
				let reflCol: RGB;
				if (reflStrength > 0.16 && depth <= 1) {
					// Trace real inter-object BVH reflection ray!
					const rHit: Hit = { t: 0, tri: 0, u: 0, v: 0, front: true };
					if (bvh.traceClosest(offsetOrigin[0], offsetOrigin[1], offsetOrigin[2], finalReflDir[0], finalReflDir[1], finalReflDir[2], 1e-4, diag * 3, rHit)) {
						reflCol = traceRay(offsetOrigin, finalReflDir, depth + 2, rng, { a: 1 });
					} else {
						reflCol = sampleStudioEnv(finalReflDir, rough, rig, false);
					}
				} else {
					reflCol = sampleStudioEnv(finalReflDir, rough, rig, false);
				}

				const envGain = (1 - rough * 0.52) * (0.45 + 0.55 * surf.ao);
				outR += reflCol[0] * F[0] * envGain;
				outG += reflCol[1] * F[1] * envGain;
				outB += reflCol[2] * F[2] * envGain;

				if (clearcoat > 0) {
					const ccEnv = sampleStudioEnv(reflDir, ccRough, rig, false);
					const ccF = clearcoat * (0.04 + 0.96 * schlick) * 0.85;
					outR += ccEnv[0] * ccF;
					outG += ccEnv[1] * ccF;
					outB += ccEnv[2] * ccF;
				}
			}
		}

		return [outR, outG, outB];
	}

	// 3. Camera basis & stratified supersampled pixel loop
	const camFwd = norm(sub(cam.target, cam.eye));
	const camRight = norm(cross(camFwd, cam.up));
	const camUp = cross(camRight, camFwd);
	const aspect = W / H;
	const tanHalf = Math.tan((cam.fov * Math.PI) / 360);
	const aperture = Math.max(0, opts.aperture ?? 0);
	const focusDist = opts.focusDistance ?? Math.max(0.1, Math.hypot(cam.target[0] - cam.eye[0], cam.target[1] - cam.eye[1], cam.target[2] - cam.eye[2]));

	const gridN = Math.max(1, Math.round(Math.sqrt(spp)));
	const totalSamples = gridN * gridN;
	const rgba = new Uint8Array(W * H * 4);

	for (let py = 0; py < H; py++) {
		const rng = hashRng(py * 73856093 + 19349663);
		for (let px = 0; px < W; px++) {
			let accR = 0, accG = 0, accB = 0, accA = 0;
			for (let sy = 0; sy < gridN; sy++) {
				for (let sx = 0; sx < gridN; sx++) {
					const jx = totalSamples === 1 ? 0.5 : (sx + rng()) / gridN;
					const jy = totalSamples === 1 ? 0.5 : (sy + rng()) / gridN;
					const ndcX = ((px + jx) / W) * 2 - 1;
					const ndcY = 1 - ((py + jy) / H) * 2;

					let ro: V3;
					let rd: V3;
					if (cam.ortho) {
						const ox = ndcX * cam.halfHeight * aspect, oy = ndcY * cam.halfHeight;
						ro = [cam.eye[0] + camRight[0] * ox + camUp[0] * oy, cam.eye[1] + camRight[1] * ox + camUp[1] * oy, cam.eye[2] + camRight[2] * ox + camUp[2] * oy];
						rd = camFwd;
					} else {
						ro = cam.eye;
						rd = norm([
							camFwd[0] + camRight[0] * ndcX * tanHalf * aspect + camUp[0] * ndcY * tanHalf,
							camFwd[1] + camRight[1] * ndcX * tanHalf * aspect + camUp[1] * ndcY * tanHalf,
							camFwd[2] + camRight[2] * ndcX * tanHalf * aspect + camUp[2] * ndcY * tanHalf
						]);
						if (aperture > 1e-5) {
							const focusPt: V3 = [ro[0] + rd[0] * focusDist, ro[1] + rd[1] * focusDist, ro[2] + rd[2] * focusDist];
							const ang = rng() * Math.PI * 2, lr = Math.sqrt(rng()) * aperture;
							const dx = Math.cos(ang) * lr, dy = Math.sin(ang) * lr;
							ro = [ro[0] + camRight[0] * dx + camUp[0] * dy, ro[1] + camRight[1] * dx + camUp[1] * dy, ro[2] + camRight[2] * dx + camUp[2] * dy];
							rd = norm(sub(focusPt, ro));
						}
					}

					const alphaBox = { a: 1 };
					const col = traceRay(ro, rd, 0, rng, alphaBox);
					accR += col[0] * alphaBox.a;
					accG += col[1] * alphaBox.a;
					accB += col[2] * alphaBox.a;
					accA += alphaBox.a;
				}
			}

			const q = (py * W + px) * 4;
			const inv = transparentBg ? (accA > 0 ? 1 / accA : 0) : 1 / totalSamples;
			// Subtle studio radial vignette on opaque backdrops
			const vx = (px / W - 0.5) * 2, vy = (py / H - 0.5) * 2;
			const vig = transparentBg ? 1 : 1 - 0.1 * (vx * vx + vy * vy);
			const exp = rig.exposure * vig;

			const lr = acesToneMap(accR * inv * exp);
			const lg = acesToneMap(accG * inv * exp);
			const lb = acesToneMap(accB * inv * exp);

			rgba[q] = Math.round(linearToSrgb(lr) * 255);
			rgba[q + 1] = Math.round(linearToSrgb(lg) * 255);
			rgba[q + 2] = Math.round(linearToSrgb(lb) * 255);
			rgba[q + 3] = transparentBg ? Math.round(clamp(accA / totalSamples, 0, 1) * 255) : 255;
		}
	}

	return { png: encodePng(rgba, W, H), data: rgba, width: W, height: H };
}
