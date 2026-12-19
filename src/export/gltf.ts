/**
 * Build → binary glTF 2.0 (.glb).
 *
 * One glTF mesh per Clayform mesh (fused body + each separate part), one
 * primitive per material (roughness / metalness / emission), vertex colors in
 * COLOR_0 (linear, optionally with baked ambient occlusion). When the scene
 * has clips the export is skinned: joints are the parts' pivots under a
 * `root` joint and every clip becomes a glTF animation.
 *
 * With `texture` the colors go into a baked atlas (TEXCOORD_0 + baseColorTexture)
 * instead of COLOR_0, for engines whose default materials ignore vertex colors.
 * `shading` gives faceted (flat) or banded unlit (toon) looks, `outline` adds
 * an inverted-hull rim.
 */

import { clothTargets, meshMorphs, morphIds } from '../anim/morph.js';
import { boneName, exportLocals, humanoidSkeleton, partsSkeleton, type ExportSkeleton, type SkeletonNaming } from '../anim/humanoid.js';
import type { Build, MeshData } from '../core/build.js';
import { cross, hexToRgb, m4Compose, m4Invert, norm, qIdentity, qNormalize, srgbToLinear, sub, type Quat, type V3 } from '../core/math.js';
import type { SceneCamera, SceneLight } from '../core/schema.js';
import { buildRig, sampleClip, type Rig, type SampledClip } from '../anim/rig.js';
import { VERSION } from '../version.js';
import { convexHull } from './hull.js';
import { bakeAtlas, flatten, outlineMesh, toonColors, type Atlas, type Shading } from './texture.js';

export interface GlbOptions {
	/** multiply ambient occlusion into vertex colors (default true) */
	bakeAo?: boolean;
	/** force skinning even without clips */
	rig?: boolean;
	/** only these clip ids (default: all) */
	clips?: string[];
	/** lower levels of detail (already simplified builds of the same scene), exported as <name>_LOD1, _LOD2 … */
	lods?: Build[];
	/** collision shapes: one convex hull per part (parts), one for the whole model (hull), or none */
	collision?: 'none' | 'parts' | 'hull';
	/** how collision nodes are named for the target engine */
	naming?: 'godot' | 'unreal' | 'unity' | 'plain';
	/** bake the colors into a square texture of this many pixels (e.g. 1024) instead of vertex colors */
	texture?: number;
	/** UV unwrap algorithm when baking textures: 'charts' or 'conformal' */
	uvMode?: 'charts' | 'conformal';
	/** optional high-resolution SDF build for High-to-Low tangent-space normal & AO map baking */
	highBuild?: Build;
	/** smooth (default), flat (faceted normals) or toon (banded light baked in, unlit material) */
	shading?: Shading;
	/** light steps for toon shading (default 3) */
	bands?: number;
	/** inverted-hull outline this many meters wide (toon look); 0 = none */
	outline?: number;
	/** bone names: one per part (default), or the standard humanoid set for retargeting (Unity Humanoid, Mixamo, Unreal) */
	skeleton?: SkeletonNaming;
	/** a shared atlas baked from `glbMeshes` of several builds (kits); `first` is this build's first mesh in it */
	atlas?: { atlas: Atlas; first: number; uri?: string };
}

/** The meshes an export writes, in atlas order: every level of detail, each after shading. */
export function glbMeshes(b: Build, opts: Pick<GlbOptions, 'lods' | 'shading' | 'bands' | 'texture' | 'atlas'> = {}): { mesh: MeshData; build: Build }[] {
	const out: { mesh: MeshData; build: Build }[] = [];
	const textured = !!(opts.texture || opts.atlas);
	for (const lb of [b, ...(opts.lods ?? [])])
		for (const m of lb.meshes) {
			let x = opts.shading === 'flat' ? flatten(m) : m;
			// toon without a texture: bands go into the vertex colors (with a texture they are baked per texel)
			if (opts.shading === 'toon' && !textured) x = toonColors(x, opts.bands ?? 3);
			out.push({ mesh: x, build: lb });
		}
	return out;
}

export interface GlbResult {
	glb: Uint8Array;
	json: Record<string, unknown>;
	stats: { meshes: number; primitives: number; materials: number; triangles: number; joints: number; animations: number; bytes: number; lods: number; colliders: number; texture: number; charts: number; outlines: number; sockets: number };
	/** the baked atlas when `texture` was set */
	atlas?: Atlas;
	/** each expression exported as a morph target: how many vertices it moves (base level) and how far at most, in meters */
	expressions?: { id: string; vertices: number; max: number }[];
}

export const GLTF_FLOAT = 5126, GLTF_USHORT = 5123, GLTF_UINT = 5125;
export const GLTF_ARRAY_BUFFER = 34962, GLTF_ELEMENT_ARRAY_BUFFER = 34963;
const FLOAT = GLTF_FLOAT, USHORT = GLTF_USHORT, UINT = GLTF_UINT;
const ARRAY_BUFFER = GLTF_ARRAY_BUFFER, ELEMENT_ARRAY_BUFFER = GLTF_ELEMENT_ARRAY_BUFFER;

/** Compute a unit quaternion orienting glTF local `-Z` toward `to - from` with upright `+Y` horizon (zero roll). */
export function aimMinusZRotation(from: V3, to: V3): Quat {
	const delta = sub(to, from);
	const dLen = Math.hypot(delta[0], delta[1], delta[2]);
	const fwd: V3 = dLen > 1e-6 ? [delta[0] / dLen, delta[1] / dLen, delta[2] / dLen] : [0, 0, -1];
	const zAxis: V3 = [-fwd[0], -fwd[1], -fwd[2]];
	const upRef: V3 = Math.abs(zAxis[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
	const xAxis = norm(cross(upRef, zAxis));
	const yAxis = norm(cross(zAxis, xAxis));

	// 3x3 rotation matrix columns = (xAxis, yAxis, zAxis) -> unit quaternion
	const m00 = xAxis[0], m01 = yAxis[0], m02 = zAxis[0];
	const m10 = xAxis[1], m11 = yAxis[1], m12 = zAxis[1];
	const m20 = xAxis[2], m21 = yAxis[2], m22 = zAxis[2];
	const tr = m00 + m11 + m22;
	let q: Quat;
	if (tr > 0) {
		const s = Math.sqrt(tr + 1.0) * 2;
		q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s];
	} else if (m00 > m11 && m00 > m22) {
		const s = Math.sqrt(1.0 + m00 - m11 - m22) * 2;
		q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
	} else if (m11 > m22) {
		const s = Math.sqrt(1.0 + m11 - m00 - m22) * 2;
		q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
	} else {
		const s = Math.sqrt(1.0 + m22 - m00 - m11) * 2;
		q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
	}
	return qNormalize(q).map((v) => Math.fround(v)) as Quat;
}

export class BinWriter {
	chunks: Uint8Array[] = [];
	length = 0;
	views: Record<string, unknown>[] = [];
	accessors: Record<string, unknown>[] = [];

	private push(bytes: Uint8Array, target?: number): number {
		const pad = (4 - (this.length % 4)) % 4;
		if (pad) {
			this.chunks.push(new Uint8Array(pad));
			this.length += pad;
		}
		const view: Record<string, unknown> = { buffer: 0, byteOffset: this.length, byteLength: bytes.byteLength };
		if (target) view.target = target;
		this.chunks.push(bytes);
		this.length += bytes.byteLength;
		this.views.push(view);
		return this.views.length - 1;
	}

	accessor(data: Float32Array | Uint16Array | Uint32Array, type: string, componentType: number, opts: { target?: number; minmax?: boolean; normalized?: boolean } = {}): number {
		const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type] ?? 1;
		const view = this.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), opts.target);
		const acc: Record<string, unknown> = { bufferView: view, componentType, count: data.length / comps, type };
		if (opts.normalized) acc.normalized = true;
		if (opts.minmax) {
			const min = new Array(comps).fill(Infinity), max = new Array(comps).fill(-Infinity);
			for (let i = 0; i < data.length; i++) {
				const c = i % comps;
				if (data[i] < min[c]) min[c] = data[i];
				if (data[i] > max[c]) max[c] = data[i];
			}
			acc.min = min.map((v) => Math.fround(v));
			acc.max = max.map((v) => Math.fround(v));
		}
		this.accessors.push(acc);
		return this.accessors.length - 1;
	}

	raw(bytes: Uint8Array): number {
		return this.push(bytes);
	}

	bytes(): Uint8Array {
		const pad = (4 - (this.length % 4)) % 4;
		const out = new Uint8Array(this.length + pad);
		let o = 0;
		for (const c of this.chunks) {
			out.set(c, o);
			o += c.byteLength;
		}
		return out;
	}
}

export function exportGlb(b: Build, opts: GlbOptions = {}): GlbResult {
	const scene = b.compiled.scene;
	const prims = b.compiled.prims;
	const bakeAo = opts.bakeAo ?? true;
	const clipDefs = (scene.clips ?? []).filter((c) => !opts.clips || opts.clips.includes(c.id));
	const wantRig = scene.settings?.rig !== 'none' && (opts.rig || clipDefs.length > 0 || (!!opts.skeleton && opts.skeleton !== 'parts'));
	const rig: Rig | null = wantRig ? buildRig(b) : null;
	const w = new BinWriter();
	const shading = opts.shading ?? 'smooth';
	const toon = shading === 'toon';
	const prepared = glbMeshes(b, opts);
	let atlas: Atlas | undefined = opts.atlas?.atlas;
	const first = opts.atlas?.first ?? 0;
	if (!atlas && opts.texture)
		atlas = bakeAtlas(prepared, {
			size: opts.texture,
			bakeAo,
			toonBands: toon ? opts.bands ?? 3 : 0,
			uvMode: opts.uvMode,
			highBuild: opts.highBuild
		});
	const extensionsUsed = new Set<string>();
	// relief and shine maps travel with the atlas when parts use material presets (toon is unlit: it has no use for them)
	const withMaps = !!(atlas?.normalPng && atlas.ormPng) && !toon;

	/* --------------------------------------------------------- materials */
	const materials: Record<string, unknown>[] = [];
	const matIndex = new Map<string, number>();
	let usesEmissiveStrength = false;
	const materialFor = (pi: number, isFurMesh = false): number => {
		const p = prims[pi];
		const hasVolume = !!(p && !toon && p.thickness > 0 && (p.transmission > 0 || p.opacity < 1));
		const doubleSided = isFurMesh || !!(p && (p.part.cloth || ((p.opacity < 1 || p.transmission > 0) && !hasVolume)));
		const key = p
			? [
					p.roughness.toFixed(2),
					p.metalness.toFixed(2),
					p.emissive ? p.emissive.map((c) => c.toFixed(3)).join(',') : '-',
					p.emissiveStrength.toFixed(2),
					p.opacity.toFixed(3),
					p.transmission.toFixed(3),
					p.ior.toFixed(3),
					p.thickness.toFixed(3),
					p.attenuationColor ? p.attenuationColor.map((c) => c.toFixed(3)).join(',') : '-',
					p.clearcoat.toFixed(3),
					p.clearcoatRoughness.toFixed(3),
					p.sheen.toFixed(3),
					p.sheenColor ? p.sheenColor.map((c) => c.toFixed(3)).join(',') : '-',
					p.iridescence.toFixed(3),
					p.anisotropy.toFixed(3),
					p.anisotropyRotation.toFixed(2),
					p.dispersion.toFixed(3),
					doubleSided ? '2s' : '1s'
				].join('|')
			: 'default';
		const hit = matIndex.get(key);
		if (hit !== undefined) return hit;

		const opacity = p?.opacity ?? 1;
		const effMetal = p ? (p.transmission > 0 ? Math.min(p.metalness, Math.max(0, 1 - p.transmission)) : p.metalness) : 0;
		const pbr: Record<string, unknown> = {
			baseColorFactor: [1, 1, 1, opacity],
			metallicFactor: toon ? 0 : effMetal,
			roughnessFactor: toon ? 1 : p?.roughness ?? 0.75
		};
		if (atlas) pbr.baseColorTexture = { index: 0 };
		if (withMaps) {
			// roughness and metalness come from the ORM map (G, B); the factors multiply it, so they are 1
			pbr.metallicFactor = p && p.transmission > 0 ? 0 : 1;
			pbr.roughnessFactor = 1;
			pbr.metallicRoughnessTexture = { index: 2 };
		}
		const m: Record<string, unknown> = {
			name: p
				? p.transmission > 0
					? `glass_${materials.length}`
					: p.emissive
						? `glow_${materials.length}`
						: p.metalness > 0.5
							? `metal_${materials.length}`
							: `surface_${materials.length}`
				: 'surface',
			pbrMetallicRoughness: pbr,
			...(withMaps ? { normalTexture: { index: 1 } } : {}),
			...(opacity < 1 ? { alphaMode: 'BLEND' } : {}),
			...(doubleSided ? { doubleSided: true } : {})
		};
		const ext: Record<string, unknown> = {};
		if (p?.emissive) {
			m.emissiveFactor = p.emissive.map(srgbToLinear);
			if (p.emissiveStrength > 1 && !toon) {
				ext.KHR_materials_emissive_strength = { emissiveStrength: p.emissiveStrength };
				usesEmissiveStrength = true;
			}
		}
		if (p && !toon) {
			if (p.transmission > 0) {
				ext.KHR_materials_transmission = { transmissionFactor: p.transmission };
				extensionsUsed.add('KHR_materials_transmission');
			}
			if (Math.abs(p.ior - 1.5) > 1e-3 || p.transmission > 0) {
				ext.KHR_materials_ior = { ior: p.ior };
				extensionsUsed.add('KHR_materials_ior');
			}
			if (p.thickness > 0 && (p.transmission > 0 || p.opacity < 1)) {
				const vol: Record<string, unknown> = { thicknessFactor: p.thickness };
				if (p.attenuationColor) vol.attenuationColor = p.attenuationColor.map(srgbToLinear);
				ext.KHR_materials_volume = vol;
				extensionsUsed.add('KHR_materials_volume');
			}
			if (p.clearcoat > 0) {
				ext.KHR_materials_clearcoat = {
					clearcoatFactor: p.clearcoat,
					clearcoatRoughnessFactor: p.clearcoatRoughness
				};
				extensionsUsed.add('KHR_materials_clearcoat');
			}
			if (p.sheen > 0) {
				const baseSheen = p.sheenColor ?? p.color;
				ext.KHR_materials_sheen = {
					sheenColorFactor: baseSheen.map((v) => srgbToLinear(v) * p.sheen),
					sheenRoughnessFactor: p.roughness
				};
				extensionsUsed.add('KHR_materials_sheen');
			}
			if (p.iridescence > 0) {
				ext.KHR_materials_iridescence = {
					iridescenceFactor: p.iridescence,
					iridescenceIor: 1.3
				};
				extensionsUsed.add('KHR_materials_iridescence');
			}
			if (p.anisotropy > 0) {
				ext.KHR_materials_anisotropy = {
					anisotropyStrength: p.anisotropy,
					...(p.anisotropyRotation !== 0 ? { anisotropyRotation: +((p.anisotropyRotation * Math.PI) / 180).toFixed(5) } : {})
				};
				extensionsUsed.add('KHR_materials_anisotropy');
			}
			if (p.dispersion > 0 && p.transmission > 0) {
				ext.KHR_materials_dispersion = {
					dispersion: p.dispersion
				};
				extensionsUsed.add('KHR_materials_dispersion');
			}
		}
		if (toon) {
			// the light is already in the colors
			ext.KHR_materials_unlit = {};
			extensionsUsed.add('KHR_materials_unlit');
		}
		if (Object.keys(ext).length) m.extensions = ext;
		materials.push(m);
		matIndex.set(key, materials.length - 1);
		return materials.length - 1;
	};

	/* ------------------------------------------------------------ meshes */
	const meshes: Record<string, unknown>[] = [];
	const nodes: Record<string, unknown>[] = [];
	const sceneNodes: number[] = [];
	let triangles = 0, primitiveCount = 0;

	let outlineMaterial = -1;
	// expressions: every mesh an expression moves carries all of them as morph targets, in the scene's order
	const exprIds = morphIds(b);
	const morphMeshes = new Map<number, number>(); // mesh index -> target count
	const clothIds = new Set(clothTargets(b).flatMap((c) => c.ids));
	const morphStats = new Map<string, { vertices: number; max: number }>();
	const writeMesh = (src: MeshData, am?: { remap: Uint32Array; uv: Float32Array; indices: Uint32Array; tangents: Float32Array }, forceMaterial?: number, owner?: Build) => {
		// with an atlas, vertices are split along chart seams
		const m: MeshData = am ? remapMesh(src, am.remap, am.indices) : src;
		const n = m.positions.length / 3;
		const safeNormals = new Float32Array(n * 3);
		for (let v = 0; v < n; v++) {
			const nx = m.normals[v * 3];
			const ny = m.normals[v * 3 + 1];
			const nz = m.normals[v * 3 + 2];
			const len = Math.hypot(nx, ny, nz);
			if (len > 1e-6 && Number.isFinite(len)) {
				safeNormals[v * 3] = nx / len;
				safeNormals[v * 3 + 1] = ny / len;
				safeNormals[v * 3 + 2] = nz / len;
			} else {
				safeNormals[v * 3 + 1] = 1;
			}
		}
		const attrs: Record<string, number> = {
			POSITION: w.accessor(m.positions, 'VEC3', FLOAT, { target: ARRAY_BUFFER, minmax: true }),
			NORMAL: w.accessor(safeNormals, 'VEC3', FLOAT, { target: ARRAY_BUFFER })
		};
		if (am) attrs.TEXCOORD_0 = w.accessor(am.uv, 'VEC2', FLOAT, { target: ARRAY_BUFFER });
		// our own tangents, matching how the normal map was baked, so no engine has to guess the frame
		if (am && withMaps) attrs.TANGENT = w.accessor(am.tangents, 'VEC4', FLOAT, { target: ARRAY_BUFFER });
		if (!am && forceMaterial === undefined) {
			const col = new Float32Array(n * 4);
			for (let v = 0; v < n; v++) {
				const ao = Math.min(1, Math.max(0, bakeAo ? m.ao[v] : 1));
				col[v * 4] = Math.min(1, Math.max(0, srgbToLinear(Math.min(1, Math.max(0, m.colors[v * 3]))) * ao));
				col[v * 4 + 1] = Math.min(1, Math.max(0, srgbToLinear(Math.min(1, Math.max(0, m.colors[v * 3 + 1]))) * ao));
				col[v * 4 + 2] = Math.min(1, Math.max(0, srgbToLinear(Math.min(1, Math.max(0, m.colors[v * 3 + 2]))) * ao));
				col[v * 4 + 3] = 1;
			}
			attrs.COLOR_0 = w.accessor(col, 'VEC4', FLOAT, { target: ARRAY_BUFFER });
		}
		if (rig) {
			const J = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
			for (let v = 0; v < n; v++) {
				let s = 0;
				for (let k = 0; k < 4; k++) s += m.weights[v * 4 + k];
				for (let k = 0; k < 4; k++) {
					const wt = s > 0 ? m.weights[v * 4 + k] / s : k === 0 ? 1 : 0;
					J[v * 4 + k] = wt > 0 ? rig.byPrim.get(m.joints[v * 4 + k]) ?? 0 : 0;
					Wt[v * 4 + k] = wt;
				}
			}
			attrs.JOINTS_0 = w.accessor(J, 'VEC4', USHORT, { target: ARRAY_BUFFER });
			attrs.WEIGHTS_0 = w.accessor(Wt, 'VEC4', FLOAT, { target: ARRAY_BUFFER });
		}
		// group triangles by material
		const isFur = src.name.endsWith('_fur');
		const groups = new Map<number, number[]>();
		for (let t = 0; t < m.indices.length / 3; t++) {
			const mi = forceMaterial ?? materialFor(m.triPrim[t], isFur);
			let g = groups.get(mi);
			if (!g) groups.set(mi, (g = []));
			g.push(m.indices[t * 3], m.indices[t * 3 + 1], m.indices[t * 3 + 2]);
		}
		let targets: Record<string, number>[] | undefined;
		if (owner && exprIds.length) {
			const found = meshMorphs(owner, src);
			if (found.some((t) => t.moved > 0)) {
				targets = exprIds.map((id) => {
					const t = found.find((x) => x.id === id)!;
					const st = morphStats.get(id) ?? { vertices: 0, max: 0 };
					if (owner === b) morphStats.set(id, { vertices: st.vertices + t.moved, max: Math.max(st.max, t.max) });
					// seams split vertices for the atlas: each copy moves like the vertex it came from
					const pick = (a: Float32Array) => (am ? Float32Array.from({ length: n * 3 }, (_, i) => a[am.remap[Math.floor(i / 3)] * 3 + (i % 3)]) : a);
					return {
						POSITION: w.accessor(pick(t.dp), 'VEC3', FLOAT, { target: ARRAY_BUFFER, minmax: true }),
						NORMAL: w.accessor(pick(t.dn), 'VEC3', FLOAT, { target: ARRAY_BUFFER })
					};
				});
			}
		}
		const primitives = [...groups.entries()].map(([mi, idx]) => {
			primitiveCount++;
			const arr = n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
			return { attributes: attrs, indices: w.accessor(arr, 'SCALAR', n > 65535 ? UINT : USHORT, { target: ELEMENT_ARRAY_BUFFER }), material: mi, mode: 4, ...(targets ? { targets } : {}) };
		});
		triangles += m.indices.length / 3;
		meshes.push({ name: exportName(m.name), primitives, ...(targets ? { weights: exprIds.map(() => 0), extras: { targetNames: exprIds } } : {}) });
		if (targets) morphMeshes.set(meshes.length - 1, exprIds.length);
		return meshes.length - 1;
	};

	// Engines treat "." specially in animation paths (three.js strips it), so twins
	// export as "<id>_mirror"; collisions with a real part id get a number.
	const taken = new Set<string>();
	const safeName = (n: string) => {
		const base = n.replace(/\.m$/, '_mirror').replace(/[^A-Za-z0-9_-]/g, '_');
		let name = base, i = 2;
		while (taken.has(name)) name = `${base}${i++}`;
		taken.add(name);
		return name;
	};
	for (const p of prims) if (!p.twin) taken.add(p.id);
	const nameOf = new Map<string, string>();
	const exportName = (n: string) => {
		if (!nameOf.has(n)) nameOf.set(n, prims.some((p) => p.id === n && !p.twin) || n === 'root' || n === 'body' ? n : safeName(n));
		return nameOf.get(n)!;
	};

	/* --------------------------------------------------------- skeleton */
	let skinIndex = -1;
	let ibmAcc = -1;
	const jointNode: number[] = [];
	const boneNaming = opts.skeleton ?? 'parts';
	const skel: ExportSkeleton | null = rig ? (boneNaming === 'parts' ? partsSkeleton(rig) : humanoidSkeleton(b, rig)) : null;
	if (skel && boneNaming !== 'parts' && skel.missing.length)
		throw new Error(`a ${boneNaming} skeleton needs a body with a head, two arms, and two legs or a robe to the ground; this model has no place for ${skel.missing.join(', ')} (export with skeleton "parts" instead)`);
	const locals = skel ? exportLocals(skel) : [];
	if (rig && skel) {
		// standard names first, so a part called "Head" does not take the bone's name
		for (const jt of skel.joints) if (jt.bone) taken.add(boneName(jt.bone, boneNaming));
		skel.joints.forEach((jt, i) => {
			const name = jt.bone ? boneName(jt.bone, boneNaming) : jt.joint >= 0 ? exportName(rig.joints[jt.joint].name) : safeName(jt.name ?? 'bone');
			nodes.push({ name, translation: locals[i] });
			jointNode.push(nodes.length - 1);
		});
		skel.joints.forEach((_, i) => {
			const kids = skel.joints.map((k, ki) => (k.parent === i ? jointNode[ki] : -1)).filter((x) => x >= 0);
			if (kids.length) nodes[jointNode[i]].children = kids;
		});
		const ibm = new Float32Array(skel.joints.length * 16);
		skel.joints.forEach((jt, i) => ibm.set(m4Invert(m4Compose(jt.rest, qIdentity())), i * 16));
		ibmAcc = w.accessor(ibm, 'MAT4', FLOAT);
		skinIndex = 0;
		sceneNodes.push(jointNode[0]);
	}

	const levels = [b, ...(opts.lods ?? [])];
	const lodNodes: number[] = [];
	let k = 0, outlines = 0;
	levels.forEach((lb, li) => {
		for (let mi = 0; mi < lb.meshes.length; mi++, k++) {
			const m = prepared[k].mesh;
			if (!m.positions.length || !m.indices.length) continue;
			const mesh = writeMesh(m, atlas?.meshes[first + k], undefined, prepared[k].build);
			const base = exportName(m.name) + (rig ? '_mesh' : '');
			const node: Record<string, unknown> = { name: levels.length > 1 ? `${base}_LOD${li}` : base, mesh };
			if (rig) node.skin = skinIndex;
			nodes.push(node);
			lodNodes.push(nodes.length - 1);
			if (opts.outline && opts.outline > 0) {
				if (outlineMaterial < 0) {
					materials.push({ name: 'outline', pbrMetallicRoughness: { baseColorFactor: [0.02, 0.02, 0.025, 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } });
					extensionsUsed.add('KHR_materials_unlit');
					outlineMaterial = materials.length - 1;
				}
				const om = writeMesh(outlineMesh(m, opts.outline), undefined, outlineMaterial);
				const onode: Record<string, unknown> = { name: levels.length > 1 ? `${base}_outline_LOD${li}` : `${base}_outline`, mesh: om };
				if (rig) onode.skin = skinIndex;
				nodes.push(onode);
				lodNodes.push(nodes.length - 1);
				outlines++;
			}
		}
	});
	// static LODs sit under one parent so importers that build LOD groups (Unity) find siblings
	if (levels.length > 1 && !rig) {
		nodes.push({ name: `${exportName(scene.name.replace(/s+/g, '_'))}_LODs`, children: lodNodes });
		sceneNodes.push(nodes.length - 1);
	} else sceneNodes.push(...lodNodes);

	/* --------------------------------------------------------- collision */
	let colliders = 0;
	if (opts.collision && opts.collision !== 'none') {
		const groups = new Map<string, [number, number, number][]>();
		for (const m of b.meshes)
			for (let v = 0; v < m.positions.length / 3; v++) {
				const owner =
					opts.collision === 'hull'
						? 'model'
						: m.prim >= 0
							? prims[m.prim].id
							: m.name !== 'body'
								? m.name
								: prims[m.vertPrim[v]]?.id ?? 'body';
				const list = groups.get(owner) ?? [];
				list.push([m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]]);
				groups.set(owner, list);
			}
		const naming = opts.naming ?? 'plain';
		let n = 0;
		for (const [owner, pts] of groups) {
			// engines cap convex colliders at 255 vertices; coarsen until it fits
			let hull = convexHull(pts);
			for (const cells of [10, 7, 5]) if (hull && hull.positions.length / 3 > 255) hull = convexHull(pts, cells);
			if (!hull) continue;
			const pos = w.accessor(hull.positions, 'VEC3', FLOAT, { target: ARRAY_BUFFER, minmax: true });
			const idx = hull.positions.length / 3 > 65535 ? new Uint32Array(hull.indices) : new Uint16Array(hull.indices);
			const ind = w.accessor(idx, 'SCALAR', idx instanceof Uint32Array ? UINT : USHORT, { target: ELEMENT_ARRAY_BUFFER });
			const nm = exportName(owner);
			const name =
				naming === 'godot' ? `${nm}-convcolonly`
				: naming === 'unreal' ? `UCX_body_${String(n).padStart(2, '0')}`
				: naming === 'unity' ? `${nm}_collider`
				: `${nm}_collision`;
			meshes.push({ name, primitives: [{ attributes: { POSITION: pos }, indices: ind, mode: 4 }] });
			nodes.push({ name, mesh: meshes.length - 1 });
			sceneNodes.push(nodes.length - 1);
			n++;
		}
		colliders = n;
	}

	/* ----------------------------------------------------------- sockets */
	let sockets = 0;
	for (const p of prims) {
		const sockName = p.part.socket;
		if (!sockName) continue;
		const name = p.twin ? (sockName.endsWith('_r') ? sockName.replace(/_r$/, '_l') : `${sockName}_mirror`) : sockName;
		const nodeName = `SOCKET_${name}`;
		if (taken.has(nodeName)) continue;
		taken.add(nodeName);

		const pivotWorld: [number, number, number] = [
			+((p.min[0] + p.max[0]) / 2).toFixed(4),
			+((p.min[1] + p.max[1]) / 2).toFixed(4),
			+((p.min[2] + p.max[2]) / 2).toFixed(4)
		];

		if (rig && skel) {
			const ji = skel.joints.findIndex(
				(jt) => (jt.joint >= 0 && rig.joints[jt.joint].name === p.id) || (jt.bone && boneName(jt.bone, boneNaming) === exportName(p.id))
			);
			if (ji >= 0) {
				const parentJoint = skel.joints[ji];
				const relTrans: [number, number, number] = [
					+(pivotWorld[0] - parentJoint.rest[0]).toFixed(4),
					+(pivotWorld[1] - parentJoint.rest[1]).toFixed(4),
					+(pivotWorld[2] - parentJoint.rest[2]).toFixed(4)
				];
				const sockNodeIdx = nodes.length;
				nodes.push({ name: nodeName, translation: relTrans });
				const pNode = nodes[jointNode[ji]] as { children?: number[] };
				pNode.children = [...(pNode.children ?? []), sockNodeIdx];
				sockets++;
				continue;
			}
		}

		const sockNodeIdx = nodes.length;
		nodes.push({ name: nodeName, translation: pivotWorld });
		sceneNodes.push(sockNodeIdx);
		sockets++;
	}

	/* ------------------------------------------------------- animations */
	const animations: Record<string, unknown>[] = [];
	if (rig) {
		for (const def of clipDefs) {
			const clip: SampledClip = sampleClip(b, rig, def);
			const input = w.accessor(new Float32Array(clip.times), 'SCALAR', FLOAT, { minmax: true });
			const samplers: Record<string, unknown>[] = [];
			const channels: Record<string, unknown>[] = [];
			for (const ch of clip.channels) {
				const node = jointNode[ch.joint];
				const rot = new Float32Array(ch.rot.length * 4);
				ch.rot.forEach((q, i) => rot.set(q, i * 4));
				samplers.push({ input, output: w.accessor(rot, 'VEC4', FLOAT), interpolation: 'LINEAR' });
				channels.push({ sampler: samplers.length - 1, target: { node, path: 'rotation' } });
				if (ch.off.some((o) => o[0] || o[1] || o[2])) {
					const base = locals[ch.joint];
					const tr = new Float32Array(ch.off.length * 3);
					ch.off.forEach((o, i) => tr.set([base[0] + o[0], base[1] + o[1], base[2] + o[2]] as V3, i * 3));
					samplers.push({ input, output: w.accessor(tr, 'VEC3', FLOAT), interpolation: 'LINEAR' });
					channels.push({ sampler: samplers.length - 1, target: { node, path: 'translation' } });
				}
				if (ch.scl) {
					const sc = new Float32Array(ch.scl.length * 3);
					ch.scl.forEach((s, i) => sc.set(s, i * 3));
					samplers.push({ input, output: w.accessor(sc, 'VEC3', FLOAT), interpolation: 'LINEAR' });
					channels.push({ sampler: samplers.length - 1, target: { node, path: 'scale' } });
				}
			}
			// the face: one weights channel per mesh node that has morph targets
			if (clip.morph && morphMeshes.size) {
				const f = clip.times.length;
				const out = new Float32Array(f * exprIds.length);
				exprIds.forEach((id, ti) => {
					const wts = clip.morph![id];
					if (wts) for (let i = 0; i < f; i++) out[i * exprIds.length + ti] = wts[i];
				});
				const sampler = samplers.push({ input, output: w.accessor(out, 'SCALAR', FLOAT), interpolation: 'LINEAR' }) - 1;
				nodes.forEach((nd, ni) => {
					if (typeof nd.mesh === 'number' && morphMeshes.has(nd.mesh)) channels.push({ sampler, target: { node: ni, path: 'weights' } });
				});
			}
			// planted gaits walk at a set speed: an engine moving the character at it keeps the feet from sliding
			if (channels.length) animations.push({ name: clip.id, samplers, channels, ...(clip.speed > 0 ? { extras: { speed: Number(clip.speed.toFixed(4)) } } : {}) });
		}
	}

	/* ------------------------------------------------- lights & cameras */
	const { khrLights, gltfCameras } = appendGltfLightsAndCameras(
		scene.lights,
		scene.cameras,
		scene.palette,
		nodes,
		sceneNodes,
		safeName
	);
	if (khrLights.length) extensionsUsed.add('KHR_lights_punctual');

	/* ----------------------------------------------------------- texture */
	let images: Record<string, unknown>[] | undefined;
	if (atlas) {
		const img = (png: Uint8Array, name: string, uri?: string) => (uri ? { uri, name } : { bufferView: w.raw(png), mimeType: 'image/png', name });
		const uri = opts.atlas?.uri;
		images = [img(atlas.png, 'atlas', uri)];
		if (withMaps) images.push(img(atlas.normalPng!, 'atlas_normal', uri && mapUri(uri, 'normal')), img(atlas.ormPng!, 'atlas_orm', uri && mapUri(uri, 'orm')));
	}

	/* -------------------------------------------------------------- json */
	const bin = w.bytes();
	const json: Record<string, unknown> = {
		asset: { version: '2.0', generator: `Clayform ${VERSION}` },
		scene: 0,
		scenes: [{ name: scene.name, nodes: sceneNodes }],
		nodes,
		meshes,
		materials,
		accessors: w.accessors,
		bufferViews: w.views,
		buffers: [{ byteLength: bin.byteLength }]
	};
	if (rig) {
		json.skins = [{ name: 'rig', joints: jointNode, inverseBindMatrices: ibmAcc, skeleton: jointNode[0] }];
	}
	if (animations.length) json.animations = animations;
	if (gltfCameras.length) json.cameras = gltfCameras;
	if (khrLights.length) json.extensions = { KHR_lights_punctual: { lights: khrLights } };
	if (images) {
		json.images = images;
		// clamp: charts sit right at the edge of the atlas in places
		json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
		json.textures = images.map((_, i) => ({ source: i, sampler: 0 }));
	}
	if (usesEmissiveStrength) extensionsUsed.add('KHR_materials_emissive_strength');
	if (extensionsUsed.size) json.extensionsUsed = [...extensionsUsed];

	const glb = packGlb(json, bin);
	return {
		glb,
		json,
		stats: {
			meshes: meshes.length,
			primitives: primitiveCount,
			materials: materials.length,
			triangles,
			joints: skel?.joints.length ?? 0,
			animations: animations.length,
			bytes: glb.byteLength,
			lods: levels.length,
			colliders,
			texture: atlas?.size ?? 0,
			charts: atlas && !opts.atlas ? atlas.charts : 0,
			outlines,
			sockets
		},
		atlas: opts.atlas ? undefined : atlas,
		...(exprIds.length ? { expressions: exprIds.filter((id) => !clothIds.has(id)).map((id) => ({ id, vertices: morphStats.get(id)?.vertices ?? 0, max: morphStats.get(id)?.max ?? 0 })) } : {})
	};
}

/** Shared helper for appending `KHR_lights_punctual` lights and `cameras` to a glTF node graph. */
export function appendGltfLightsAndCameras(
	lights: SceneLight[] | undefined,
	cameras: SceneCamera[] | undefined,
	palette: Record<string, string> | undefined,
	nodes: Record<string, unknown>[],
	sceneNodes: number[],
	safeName: (n: string) => string
): { khrLights: Record<string, unknown>[]; gltfCameras: Record<string, unknown>[] } {
	const khrLights: Record<string, unknown>[] = [];
	for (const l of lights ?? []) {
		const hex = !l.color ? '#ffffff' : l.color.startsWith('#') ? l.color : (palette?.[l.color] ?? '#ffffff');
		const rgb = hexToRgb(hex).map(srgbToLinear);
		const def: Record<string, unknown> = {
			name: l.id,
			type: l.type,
			color: [Math.fround(rgb[0]), Math.fround(rgb[1]), Math.fround(rgb[2])],
			intensity: l.intensity ?? 2.5
		};
		if (l.range !== undefined && l.type !== 'directional') def.range = l.range;
		if (l.type === 'spot') {
			const inner = ((l.innerConeAngle ?? 20) * Math.PI) / 180;
			const outer = Math.min(Math.PI / 2 - 1e-4, Math.max(inner + 0.01, ((l.outerConeAngle ?? 38) * Math.PI) / 180));
			def.spot = { innerConeAngle: inner, outerConeAngle: outer };
		}
		const lightIdx = khrLights.push(def) - 1;
		const pos: V3 = l.position ?? [2, 3, 2];
		const tgt: V3 = l.target ?? [0, 0.5, 0];
		const node: Record<string, unknown> = {
			name: safeName(`light_${l.id}`),
			translation: pos,
			...(l.type !== 'point' ? { rotation: aimMinusZRotation(pos, tgt) } : {}),
			extensions: { KHR_lights_punctual: { light: lightIdx } }
		};
		nodes.push(node);
		sceneNodes.push(nodes.length - 1);
	}

	const gltfCameras: Record<string, unknown>[] = [];
	for (const cam of cameras ?? []) {
		const kind = cam.type ?? 'perspective';
		const znear = cam.near ?? 0.01;
		const zfar = Math.max(znear + 0.1, cam.far ?? 100);
		const camDef: Record<string, unknown> =
			kind === 'orthographic'
				? {
						name: cam.id,
						type: 'orthographic',
						orthographic: { xmag: cam.zoom ?? 1, ymag: cam.zoom ?? 1, znear, zfar }
					}
				: {
						name: cam.id,
						type: 'perspective',
						perspective: { yfov: ((cam.fov ?? 38) * Math.PI) / 180, znear, zfar }
					};
		const camIdx = gltfCameras.push(camDef) - 1;
		const tgt: V3 = cam.target ?? [0, 0.5, 0];
		nodes.push({
			name: safeName(`camera_${cam.id}`),
			camera: camIdx,
			translation: cam.position,
			rotation: aimMinusZRotation(cam.position, tgt)
		});
		sceneNodes.push(nodes.length - 1);
	}

	return { khrLights, gltfCameras };
}

/** Where a kit's normal or ORM map lives next to its atlas: atlas.png → atlas_normal.png. */
export function mapUri(uri: string, kind: 'normal' | 'orm'): string {
	return uri.replace(/(\.png)?$/i, `_${kind}.png`);
}

function remapMesh(m: MeshData, remap: Uint32Array, indices: Uint32Array): MeshData {
	const n = remap.length;
	const pick = <T extends Float32Array | Uint16Array | Int32Array>(src: T, stride: number, make: (n: number) => T): T => {
		const out = make(n * stride);
		for (let v = 0; v < n; v++) for (let k = 0; k < stride; k++) out[v * stride + k] = src[remap[v] * stride + k];
		return out;
	};
	return {
		...m,
		positions: pick(m.positions, 3, (x) => new Float32Array(x)),
		normals: pick(m.normals, 3, (x) => new Float32Array(x)),
		colors: pick(m.colors, 3, (x) => new Float32Array(x)),
		ao: pick(m.ao, 1, (x) => new Float32Array(x)),
		vertPrim: pick(m.vertPrim, 1, (x) => new Int32Array(x)),
		joints: pick(m.joints, 4, (x) => new Uint16Array(x)),
		weights: pick(m.weights, 4, (x) => new Float32Array(x)),
		indices
	};
}

export function packGlb(json: Record<string, unknown>, bin: Uint8Array): Uint8Array {
	let text = new TextEncoder().encode(JSON.stringify(json));
	const jpad = (4 - (text.length % 4)) % 4;
	if (jpad) {
		const t = new Uint8Array(text.length + jpad);
		t.set(text);
		t.fill(0x20, text.length);
		text = t;
	}
	const total = 12 + 8 + text.length + 8 + bin.length;
	const out = new Uint8Array(total);
	const dv = new DataView(out.buffer);
	dv.setUint32(0, 0x46546c67, true);
	dv.setUint32(4, 2, true);
	dv.setUint32(8, total, true);
	dv.setUint32(12, text.length, true);
	dv.setUint32(16, 0x4e4f534a, true);
	out.set(text, 20);
	dv.setUint32(20 + text.length, bin.length, true);
	dv.setUint32(24 + text.length, 0x004e4942, true);
	out.set(bin, 28 + text.length);
	return out;
}

/** Wavefront OBJ with per-vertex colors (static geometry only). */
export function exportObj(b: Build): string {
	const lines = [`# Clayform — ${b.compiled.scene.name}`];
	let base = 1;
	for (const m of b.meshes) {
		lines.push(`o ${m.name}`);
		const n = m.positions.length / 3;
		for (let v = 0; v < n; v++)
			lines.push(`v ${m.positions[v * 3].toFixed(5)} ${m.positions[v * 3 + 1].toFixed(5)} ${m.positions[v * 3 + 2].toFixed(5)} ${m.colors[v * 3].toFixed(4)} ${m.colors[v * 3 + 1].toFixed(4)} ${m.colors[v * 3 + 2].toFixed(4)}`);
		for (let v = 0; v < n; v++) lines.push(`vn ${m.normals[v * 3].toFixed(4)} ${m.normals[v * 3 + 1].toFixed(4)} ${m.normals[v * 3 + 2].toFixed(4)}`);
		for (let t = 0; t < m.indices.length; t += 3) {
			const a = m.indices[t] + base, c = m.indices[t + 1] + base, d = m.indices[t + 2] + base;
			lines.push(`f ${a}//${a} ${c}//${c} ${d}//${d}`);
		}
		base += n;
	}
	return lines.join('\n') + '\n';
}
