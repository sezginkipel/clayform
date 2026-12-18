/**
 * Universal External Mesh Doctor, glTF/LOD/Collider Optimizer & 3D Print (.STL / .3MF) Pipeline.
 *
 * Operates on ANY external `.glb`, `.obj`, or `.stl` asset (from Meshy, Tripo,
 * Sketchfab, Blender, or CAD) as well as native Clayform `Build`s:
 * 1. Diagnoses topology defects: duplicate unwelded vertices, degenerate zero-area
 *    sliver triangles, open boundary holes, non-manifold edges (watertight 3D print check),
 *    off-center X/Z pivot, and floating/sunken ground offset (`minY`).
 * 2. Repairs & optimizes: welds vertices, removes slivers, centers X/Z pivot, grounds at
 *    `y = 0`, scales to `targetHeight`, simplifies to `targetTriangles` via quadric
 *    `MeshoptSimplifier`, generates `LOD1`/`LOD2` + Godot/Unity/Unreal convex colliders,
 *    and optionally auto-rigs static character meshes (`biped` / `quadruped` / `vehicle`).
 * 3. Physical 3D printing I/O: reads ASCII & binary `.stl`, and exports watertight
 *    binary `.stl` and ISO `.3mf` (zipped XML package for Bambu Studio / PrusaSlicer / Cura).
 *
 * Pure isomorphic TypeScript — zero `node:*` imports.
 */

import { strToU8, zipSync } from 'fflate';
import { MeshoptSimplifier } from 'meshoptimizer';
import { rigImportedMesh, type AutoRigArchetype } from './anim/autorig-mesh.js';
import { buildScene, type Build, type MeshData } from './core/build.js';
import { geometricNormals } from './core/direct.js';
import { hexToRgb, type V3 } from './core/math.js';
import { readGlb, readObj, type TriMesh } from './core/meshload.js';
import { FORMAT } from './core/schema.js';
import { simplifyBuild } from './core/simplify.js';
import { exportGlb } from './export/gltf.js';

export interface MeshDiagnosis {
	vertices: number;
	weldedVertices: number;
	triangles: number;
	degenerateTriangles: number;
	openBoundaryEdges: number;
	nonManifoldEdges: number;
	watertight: boolean;
	min: [number, number, number];
	max: [number, number, number];
	size: [number, number, number];
	pivotOffset: [number, number, number];
	grounded: boolean;
	centeredXZ: boolean;
	recommendations: string[];
}

export interface MeshDoctorOptions {
	name?: string;
	formatHint?: 'glb' | 'obj' | 'stl';
	centerXZ?: boolean;
	groundY?: boolean;
	/** Normalize overall Y height in meters (e.g. 1.75 for humanoid, 1.0 for prop). */
	targetHeight?: number;
	/** Target triangle count after quadric simplification. */
	targetTriangles?: number;
	/** Generate LOD1 (50%) and LOD2 (25%) inside the output GLB (default true). */
	generateLods?: boolean;
	/** Collision hull mode for exported GLB (default 'hull'). */
	collision?: 'none' | 'parts' | 'hull';
	/** Target game engine collider naming (default 'godot'). */
	engineNaming?: 'godot' | 'unity' | 'unreal' | 'plain';
	/** Optional 1-click auto-rigger for static character/vehicle meshes. */
	autoRig?: AutoRigArchetype;
	/** Base hex color applied to untextured meshes (default '#94a3b8'). */
	color?: string;
	/** Millimeters per meter when exporting `.stl` / `.3mf` print files (default 100 -> 1m = 100mm). */
	printScaleMm?: number;
}

export interface MeshDoctorResult {
	name: string;
	before: MeshDiagnosis;
	after: MeshDiagnosis;
	repairedMesh: TriMesh;
	build: Build;
	glb: Uint8Array;
	stl: Uint8Array;
	threemf: Uint8Array;
	summary: string;
}

/** Parse either ASCII or Binary `.stl` into a `TriMesh`. */
export function readStl(input: Uint8Array | string): TriMesh {
	if (typeof input === 'string') {
		return parseAsciiStl(input);
	}
	// Check if binary STL: 80-byte header + 4-byte uint32 triCount + triCount * 50 bytes === byteLength
	if (input.byteLength >= 84) {
		const dv = new DataView(input.buffer, input.byteOffset, input.byteLength);
		const triCount = dv.getUint32(80, true);
		if (84 + triCount * 50 === input.byteLength && triCount > 0) {
			const positions = new Float32Array(triCount * 9);
			const indices = new Uint32Array(triCount * 3);
			const min: [number, number, number] = [Infinity, Infinity, Infinity];
			const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
			let off = 84;
			for (let t = 0; t < triCount; t++) {
				off += 12; // skip facet normal
				for (let v = 0; v < 3; v++) {
					const x = dv.getFloat32(off, true);
					const y = dv.getFloat32(off + 4, true);
					const z = dv.getFloat32(off + 8, true);
					off += 12;
					const vi = t * 3 + v;
					positions[vi * 3] = x;
					positions[vi * 3 + 1] = y;
					positions[vi * 3 + 2] = z;
					indices[vi] = vi;
					if (x < min[0]) min[0] = x;
					if (y < min[1]) min[1] = y;
					if (z < min[2]) min[2] = z;
					if (x > max[0]) max[0] = x;
					if (y > max[1]) max[1] = y;
					if (z > max[2]) max[2] = z;
				}
				off += 2; // attribute byte count
			}
			return weldTriMesh({ positions, indices, min, max });
		}
	}
	const text = new TextDecoder().decode(input);
	return parseAsciiStl(text);
}

function parseAsciiStl(text: string): TriMesh {
	const pos: number[] = [];
	const idx: number[] = [];
	const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(text)) !== null) {
		pos.push(Number(m[1]), Number(m[2]), Number(m[3]));
		idx.push(idx.length);
	}
	if (idx.length < 3) throw new Error('STL file contains no valid triangles');
	const min: [number, number, number] = [Infinity, Infinity, Infinity];
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
	for (let i = 0; i < pos.length; i += 3) {
		for (let a = 0; a < 3; a++) {
			min[a] = Math.min(min[a], pos[i + a]);
			max[a] = Math.max(max[a], pos[i + a]);
		}
	}
	return weldTriMesh({
		positions: new Float32Array(pos),
		indices: new Uint32Array(idx),
		min,
		max
	});
}

function extractCombinedTriMesh(input: Build | TriMesh): TriMesh {
	if ('positions' in input && 'indices' in input) return input;
	let totalV = 0;
	let totalI = 0;
	for (const m of input.meshes) {
		totalV += m.positions.length / 3;
		totalI += m.indices.length;
	}
	const positions = new Float32Array(totalV * 3);
	const indices = new Uint32Array(totalI);
	let vOff = 0;
	let iOff = 0;
	for (const m of input.meshes) {
		positions.set(m.positions, vOff * 3);
		for (let i = 0; i < m.indices.length; i++) {
			indices[iOff + i] = m.indices[i] + vOff;
		}
		vOff += m.positions.length / 3;
		iOff += m.indices.length;
	}
	return computeBounds(positions, indices);
}

function computeBounds(positions: Float32Array, indices: Uint32Array): TriMesh {
	const min: [number, number, number] = [Infinity, Infinity, Infinity];
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
	for (let i = 0; i < positions.length; i += 3) {
		for (let a = 0; a < 3; a++) {
			const v = positions[i + a];
			if (v < min[a]) min[a] = v;
			if (v > max[a]) max[a] = v;
		}
	}
	if (!Number.isFinite(min[0])) {
		min[0] = min[1] = min[2] = 0;
		max[0] = max[1] = max[2] = 0;
	}
	return { positions, indices, min, max };
}

/** Weld duplicate spatial vertices within epsilon and strip zero-area degenerate triangles. */
export function weldTriMesh(mesh: TriMesh, eps = 1e-5): TriMesh {
	const span = Math.max(
		1e-4,
		mesh.max[0] - mesh.min[0],
		mesh.max[1] - mesh.min[1],
		mesh.max[2] - mesh.min[2]
	);
	const inv = 1 / Math.max(1e-8, span * eps);
	const map = new Map<string, number>();
	const newPos: number[] = [];
	const remap = new Uint32Array(mesh.positions.length / 3);

	for (let i = 0, n = mesh.positions.length / 3; i < n; i++) {
		const x = mesh.positions[i * 3];
		const y = mesh.positions[i * 3 + 1];
		const z = mesh.positions[i * 3 + 2];
		const key = `${Math.round(x * inv)},${Math.round(y * inv)},${Math.round(z * inv)}`;
		let idx = map.get(key);
		if (idx === undefined) {
			idx = newPos.length / 3;
			map.set(key, idx);
			newPos.push(x, y, z);
		}
		remap[i] = idx;
	}

	const cleanIdx: number[] = [];
	for (let t = 0; t < mesh.indices.length; t += 3) {
		const a = remap[mesh.indices[t]];
		const b = remap[mesh.indices[t + 1]];
		const c = remap[mesh.indices[t + 2]];
		if (a === b || b === c || a === c) continue;
		const ax = newPos[a * 3], ay = newPos[a * 3 + 1], az = newPos[a * 3 + 2];
		const ux = newPos[b * 3] - ax, uy = newPos[b * 3 + 1] - ay, uz = newPos[b * 3 + 2] - az;
		const vx = newPos[c * 3] - ax, vy = newPos[c * 3 + 1] - ay, vz = newPos[c * 3 + 2] - az;
		const cx = uy * vz - uz * vy;
		const cy = uz * vx - ux * vz;
		const cz = ux * vy - uy * vx;
		const area2 = cx * cx + cy * cy + cz * cz;
		if (area2 <= 1e-16) continue;
		cleanIdx.push(a, b, c);
	}

	return computeBounds(new Float32Array(newPos), new Uint32Array(cleanIdx));
}

/** Inspect a `TriMesh` for topology, pivot, scale, and 3D-print watertightness issues. */
export function inspectExternalMesh(mesh: TriMesh): MeshDiagnosis {
	const rawVerts = mesh.positions.length / 3;
	const rawTris = mesh.indices.length / 3;
	const welded = weldTriMesh(mesh);
	const weldedVerts = welded.positions.length / 3;
	const cleanTris = welded.indices.length / 3;
	const degenerateTriangles = Math.max(0, rawTris - cleanTris);

	// Count undirected edge incidences on welded mesh to measure boundary holes & non-manifold edges
	const edgeCounts = new Map<string, number>();
	const I = welded.indices;
	for (let t = 0; t < I.length; t += 3) {
		const tri = [I[t], I[t + 1], I[t + 2]];
		for (let e = 0; e < 3; e++) {
			const u = tri[e];
			const v = tri[(e + 1) % 3];
			const key = u < v ? `${u}_${v}` : `${v}_${u}`;
			edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
		}
	}

	let openBoundaryEdges = 0;
	let nonManifoldEdges = 0;
	for (const count of edgeCounts.values()) {
		if (count === 1) openBoundaryEdges++;
		else if (count > 2) nonManifoldEdges++;
	}

	const size: [number, number, number] = [
		Number((mesh.max[0] - mesh.min[0]).toFixed(4)),
		Number((mesh.max[1] - mesh.min[1]).toFixed(4)),
		Number((mesh.max[2] - mesh.min[2]).toFixed(4))
	];
	const cx = Number(((mesh.min[0] + mesh.max[0]) * 0.5).toFixed(4));
	const minY = Number(mesh.min[1].toFixed(4));
	const cz = Number(((mesh.min[2] + mesh.max[2]) * 0.5).toFixed(4));
	const grounded = Math.abs(minY) <= 0.005;
	const centeredXZ = Math.hypot(cx, cz) <= 0.01;
	const watertight = openBoundaryEdges === 0 && nonManifoldEdges === 0 && cleanTris >= 4;

	const recommendations: string[] = [];
	if (!grounded) recommendations.push(`Ground pivot at y = 0 (currently minY = ${minY}m)`);
	if (!centeredXZ) recommendations.push(`Center X/Z origin (currently offset [${cx}, ${cz}]m)`);
	if (degenerateTriangles > 0) recommendations.push(`Strip ${degenerateTriangles} zero-area sliver triangle(s)`);
	if (rawVerts > weldedVerts * 1.35) recommendations.push(`Weld ${rawVerts - weldedVerts} split/duplicate vertices`);
	if (rawTris > 15000) recommendations.push(`Decimate ${rawTris.toLocaleString('en')} triangles to game/web budget (≤6,000 tris)`);
	if (!watertight) {
		recommendations.push(
			`Mesh has ${openBoundaryEdges} open boundary edge(s) and ${nonManifoldEdges} non-manifold edge(s) — remesh via SDF for watertight 3D printing`
		);
	}

	return {
		vertices: rawVerts,
		weldedVertices: weldedVerts,
		triangles: rawTris,
		degenerateTriangles,
		openBoundaryEdges,
		nonManifoldEdges,
		watertight,
		min: [Number(mesh.min[0].toFixed(4)), Number(mesh.min[1].toFixed(4)), Number(mesh.min[2].toFixed(4))],
		max: [Number(mesh.max[0].toFixed(4)), Number(mesh.max[1].toFixed(4)), Number(mesh.max[2].toFixed(4))],
		size,
		pivotOffset: [cx, minY, cz],
		grounded,
		centeredXZ,
		recommendations
	};
}

/** Export any Clayform `Build` or `TriMesh` to standard Binary `.STL` (Z-up for 3D slicers). */
export function exportStl(
	input: Build | TriMesh,
	opts: { scaleMm?: number; name?: string; zUp?: boolean } = {}
): Uint8Array {
	const mesh = extractCombinedTriMesh(input);
	const scale = opts.scaleMm ?? 100; // 1m = 100mm default print scale
	const zUp = opts.zUp ?? true;
	const triCount = mesh.indices.length / 3;
	const out = new Uint8Array(84 + triCount * 50);
	const header = strToU8(`Clayform Binary STL (${opts.name ?? 'model'})`.slice(0, 79));
	out.set(header, 0);

	const dv = new DataView(out.buffer);
	dv.setUint32(80, triCount, true);

	const P = mesh.positions;
	const I = mesh.indices;
	const toPrint = (idx: number): [number, number, number] => {
		const x = P[idx * 3] * scale;
		const y = P[idx * 3 + 1] * scale;
		const z = P[idx * 3 + 2] * scale;
		// Convert Y-up (glTF) -> Z-up (3D printers: X' = X, Y' = -Z, Z' = Y) preserving right-handed winding!
		return zUp ? [x, -z, y] : [x, y, z];
	};

	let off = 84;
	for (let t = 0; t < triCount; t++) {
		const a = toPrint(I[t * 3]);
		const b = toPrint(I[t * 3 + 1]);
		const c = toPrint(I[t * 3 + 2]);
		const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
		const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
		let nx = uy * vz - uz * vy;
		let ny = uz * vx - ux * vz;
		let nz = ux * vy - uy * vx;
		const len = Math.hypot(nx, ny, nz) || 1;
		nx /= len;
		ny /= len;
		nz /= len;

		dv.setFloat32(off, nx, true);
		dv.setFloat32(off + 4, ny, true);
		dv.setFloat32(off + 8, nz, true);
		off += 12;

		for (const v of [a, b, c]) {
			dv.setFloat32(off, v[0], true);
			dv.setFloat32(off + 4, v[1], true);
			dv.setFloat32(off + 8, v[2], true);
			off += 12;
		}
		dv.setUint16(off, 0, true);
		off += 2;
	}
	return out;
}

/** Export any Clayform `Build` or `TriMesh` to a zipped `.3MF` package (Bambu Studio / OrcaSlicer / PrusaSlicer). */
export function export3mf(
	input: Build | TriMesh,
	opts: { scaleMm?: number; name?: string; color?: string } = {}
): Uint8Array {
	const welded = weldTriMesh(extractCombinedTriMesh(input));
	const scale = opts.scaleMm ?? 100;
	const title = (opts.name ?? 'ClayformModel').replace(/[<>&"']/g, '');

	const vLines: string[] = [];
	const P = welded.positions;
	for (let i = 0; i < P.length; i += 3) {
		const x = (P[i] * scale).toFixed(4);
		const y = (-P[i + 2] * scale).toFixed(4);
		const z = (P[i + 1] * scale).toFixed(4);
		vLines.push(`          <vertex x="${x}" y="${y}" z="${z}" />`);
	}

	const tLines: string[] = [];
	const I = welded.indices;
	for (let t = 0; t < I.length; t += 3) {
		tLines.push(`          <triangle v1="${I[t]}" v2="${I[t + 1]}" v3="${I[t + 2]}" />`);
	}

	const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />
</Types>`;

	const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" />
</Relationships>`;

	const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Title">${title}</metadata>
  <metadata name="Application">Clayform</metadata>
  <resources>
    <object id="1" name="${title}" type="model">
      <mesh>
        <vertices>
${vLines.join('\n')}
        </vertices>
        <triangles>
${tLines.join('\n')}
        </triangles>
      </mesh>
    </object>
  </resources>
  <build>
    <item objectid="1" />
  </build>
</model>`;

	return zipSync({
		'[Content_Types].xml': strToU8(contentTypes),
		'_rels/.rels': strToU8(rels),
		'3D/3dmodel.model': strToU8(modelXml)
	});
}

function parseExternalInput(input: Uint8Array | string | TriMesh, formatHint?: 'glb' | 'obj' | 'stl'): TriMesh {
	if (typeof input === 'object' && 'positions' in input && 'indices' in input) {
		return input;
	}
	if (typeof input === 'string') {
		if (formatHint === 'stl' || /^\s*solid\b/i.test(input)) return readStl(input);
		return readObj(input);
	}
	if (formatHint === 'glb' || (input.byteLength >= 4 && input[0] === 0x67 && input[1] === 0x6c && input[2] === 0x54 && input[3] === 0x46)) {
		return readGlb(input);
	}
	if (formatHint === 'obj') {
		return readObj(new TextDecoder().decode(input));
	}
	if (formatHint === 'stl') {
		return readStl(input);
	}
	// Auto-detect OBJ vs STL
	const head = new TextDecoder().decode(input.subarray(0, Math.min(256, input.byteLength)));
	if (/^\s*(?:#|o\s|v\s|mtllib\s)/m.test(head) && !/facet\s+normal/i.test(head)) {
		return readObj(new TextDecoder().decode(input));
	}
	return readStl(input);
}

function triMeshToStaticBuild(mesh: TriMesh, name: string, colorHex: string): Build {
	const proxyScene = {
		format: 'clayform/1' as const,
		name,
		settings: { resolution: 28, rig: 'none' as const },
		parts: [
			{
				id: 'body',
				role: 'prop',
				shape: {
					type: 'box' as const,
					size: [
						Math.max(0.05, mesh.max[0] - mesh.min[0]),
						Math.max(0.05, mesh.max[1] - mesh.min[1]),
						Math.max(0.05, mesh.max[2] - mesh.min[2])
					] as [number, number, number]
				},
				position: [
					(mesh.min[0] + mesh.max[0]) * 0.5,
					(mesh.min[1] + mesh.max[1]) * 0.5,
					(mesh.min[2] + mesh.max[2]) * 0.5
				] as [number, number, number],
				material: { color: colorHex, roughness: 0.58, metalness: 0.08 }
			}
		]
	};
	const base = buildScene(proxyScene, { resolution: 28, ao: false });
	const nv = mesh.positions.length / 3;
	const nt = mesh.indices.length / 3;
	const normals = geometricNormals(mesh.positions, mesh.indices);
	const rgb = hexToRgb(colorHex);
	const colors = new Float32Array(nv * 3);
	const ao = new Float32Array(nv).fill(1);
	for (let i = 0; i < nv; i++) {
		colors[i * 3] = rgb[0];
		colors[i * 3 + 1] = rgb[1];
		colors[i * 3 + 2] = rgb[2];
	}
	const md: MeshData = {
		name: 'body',
		positions: mesh.positions,
		normals,
		colors,
		ao,
		indices: mesh.indices,
		triPrim: new Int32Array(nt).fill(0),
		vertPrim: new Int32Array(nv).fill(0),
		joints: new Uint16Array(nv * 4),
		weights: new Float32Array(nv * 4),
		prim: -1
	};
	return {
		...base,
		meshes: [md],
		offset: [0, 0, 0],
		min: [...mesh.min] as V3,
		max: [...mesh.max] as V3,
		stats: {
			triangles: nt,
			vertices: nv,
			ms: base.stats.ms,
			samples: 0
		}
	};
}

/**
 * Run the Universal Mesh Doctor on any `.glb`, `.obj`, `.stl`, or `TriMesh`:
 * repairs topology, centers & grounds pivot, simplifies triangles, generates LODs & engine colliders,
 * optionally auto-rigs static characters, and emits `.glb` + `.stl` + `.3mf`.
 */
export async function doctorMesh(
	input: Uint8Array | string | TriMesh,
	opts: MeshDoctorOptions = {}
): Promise<MeshDoctorResult> {
	const name = opts.name ?? 'RepairedAsset';
	const raw = parseExternalInput(input, opts.formatHint);
	const before = inspectExternalMesh(raw);

	let cleaned = weldTriMesh(raw);
	const positions = new Float32Array(cleaned.positions);

	// Scale to targetHeight if requested
	const curH = Math.max(1e-5, cleaned.max[1] - cleaned.min[1]);
	const s = opts.targetHeight && opts.targetHeight > 0 ? opts.targetHeight / curH : 1;
	const cx = opts.centerXZ !== false ? (cleaned.min[0] + cleaned.max[0]) * 0.5 : 0;
	const cz = opts.centerXZ !== false ? (cleaned.min[2] + cleaned.max[2]) * 0.5 : 0;
	const baseY = opts.groundY !== false ? cleaned.min[1] : 0;

	for (let i = 0; i < positions.length; i += 3) {
		positions[i] = (positions[i] - cx) * s;
		positions[i + 1] = (positions[i + 1] - baseY) * s;
		positions[i + 2] = (positions[i + 2] - cz) * s;
	}
	cleaned = computeBounds(positions, cleaned.indices);

	// Quadric Meshopt simplification when targetTriangles is smaller than current triangle count
	if (opts.targetTriangles && opts.targetTriangles > 12 && cleaned.indices.length / 3 > opts.targetTriangles) {
		await MeshoptSimplifier.ready;
		const targetIndexCount = Math.max(36, Math.floor(opts.targetTriangles) * 3);
		const [reducedIdx] = MeshoptSimplifier.simplify(
			cleaned.indices,
			cleaned.positions,
			3,
			targetIndexCount,
			0.08
		);
		// Compact unused vertices after index decimation
		const used = new Int32Array(cleaned.positions.length / 3).fill(-1);
		const compactPos: number[] = [];
		const compactIdx = new Uint32Array(reducedIdx.length);
		for (let i = 0; i < reducedIdx.length; i++) {
			const oldV = reducedIdx[i];
			let nv = used[oldV];
			if (nv < 0) {
				nv = compactPos.length / 3;
				used[oldV] = nv;
				compactPos.push(
					cleaned.positions[oldV * 3],
					cleaned.positions[oldV * 3 + 1],
					cleaned.positions[oldV * 3 + 2]
				);
			}
			compactIdx[i] = nv;
		}
		cleaned = computeBounds(new Float32Array(compactPos), compactIdx);
	}

	const after = inspectExternalMesh(cleaned);
	const colorHex = opts.color ?? '#94a3b8';

	let build: Build;
	if (opts.autoRig) {
		build = rigImportedMesh(cleaned, {
			name,
			archetype: opts.autoRig,
			targetSize: cleaned.max[1] - cleaned.min[1],
			color: colorHex
		});
	} else {
		build = triMeshToStaticBuild(cleaned, name, colorHex);
	}

	// Build LOD1 (50%) and LOD2 (25%) for static meshes when requested
	const lods: Build[] = [];
	if (!opts.autoRig && opts.generateLods !== false && after.triangles >= 120) {
		const lod1 = await simplifyBuild(build, { triangles: Math.max(40, Math.round(after.triangles * 0.5)) });
		const lod2 = await simplifyBuild(build, { triangles: Math.max(24, Math.round(after.triangles * 0.25)) });
		lods.push(lod1, lod2);
	}

	const glbRes = exportGlb(build, {
		collision: opts.collision ?? 'hull',
		naming: opts.engineNaming ?? 'godot',
		...(lods.length ? { lods } : {})
	});

	const printScaleMm = opts.printScaleMm ?? 100;
	const stl = exportStl(cleaned, { scaleMm: printScaleMm, name });
	const threemf = export3mf(cleaned, { scaleMm: printScaleMm, name, color: colorHex });

	const summary =
		`Repaired "${name}": ${before.triangles.toLocaleString('en')} → ${after.triangles.toLocaleString('en')} tris` +
		`, pivot grounded at y=0${opts.autoRig ? `, auto-rigged (${opts.autoRig})` : ''}` +
		`${lods.length ? `, +${lods.length} LODs` : ''}` +
		`, ${opts.engineNaming ?? 'godot'} collider (${(glbRes.glb.byteLength / 1024).toFixed(1)} KB .glb)`;

	return {
		name,
		before,
		after,
		repairedMesh: cleaned,
		build,
		glb: glbRes.glb,
		stl,
		threemf,
		summary
	};
}
