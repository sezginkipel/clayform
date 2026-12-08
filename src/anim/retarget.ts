/**
 * External Motion Capture & Engine Animation Retargeting (`.bvh` and `.glb`).
 *
 * Pure isomorphic TypeScript (zero `node:*` imports — runs identically in browser
 * WebGL playground, Cloudflare Workers, CLI, and MCP server):
 * - `parseBvh`: parses BioVision Hierarchy (`.bvh`) skeletons and motion frames
 *   (CMU MoCap, Mixamo BVH, Blender BVH, Rokoko, Captury).
 * - `extractGlbClips`: extracts skeletal node hierarchies and keyframe clips from
 *   binary glTF 2.0 (`.glb`) files (Mixamo, Quaternius, KayKit, ReadyPlayerMe, Blockbench).
 * - `retargetToScene`: fuzzy-matches humanoid/creature bone names onto Clayform parts
 *   (including mirrored `.m` limbs), aligns bind-pose limb vectors (T-pose vs A-pose /
 *   arms-down), scales hip root translation by leg-length ratio to eliminate foot sliding,
 *   and outputs a standard Clayform `keyframes` `Clip`.
 */

import { compile, type Prim } from '../core/compile.js';
import {
	DEG,
	add,
	clamp,
	len,
	norm,
	qAxisAngle,
	qConj,
	qFromTo,
	qIdentity,
	qMul,
	qNormalize,
	qRotate,
	qSlerp,
	sub,
	type Quat,
	type V3
} from '../core/math.js';
import type { Clip, Scene } from '../core/schema.js';

type TrackItem = NonNullable<Clip['tracks']>[number];
type KeyItem = TrackItem['keys'][number];

export interface SourceBone {
	name: string;
	parent: number;
	/** Rest translation relative to parent */
	restPos: V3;
	/** Rest rotation relative to parent */
	restRot: Quat;
}

export interface SourceBoneTrack {
	bone: number;
	times: number[];
	rotations?: Quat[];
	translations?: V3[];
}

export interface SourceAnimation {
	name: string;
	duration: number;
	fps: number;
	bones: SourceBone[];
	tracks: SourceBoneTrack[];
}

export interface RetargetOptions {
	/** Clip ID to create/replace in `scene.clips` (defaults to sanitized source name) */
	clipId?: string;
	/** Playback speed multiplier (default 1) */
	speed?: number;
	/** Maximum keyframes per track (clamped to 2..256 for schema compatibility, default 120) */
	maxKeyframes?: number;
	/** Optional explicit map of `{ clayformPartId: sourceBoneName }` overrides */
	boneMap?: Record<string, string>;
}

export interface RetargetResult {
	scene: Scene;
	clip: Clip;
	/** Clayform part ID (e.g. `body`, `leg`, `leg.m`, `arm`, `arm.m`) -> matched source bone name */
	mappedBones: Record<string, string>;
	/** Scale factor applied to root hip translations (`clayLegLen / sourceLegLen`) */
	strideScale: number;
}

/* ----------------------------------------------------- Quaternion -> Clayform XYZ Euler */

/**
 * Exact inverse of `qEuler([rx, ry, rz]) = qx * qy * qz` (intrinsic XYZ degrees).
 */
export function quatToClayEuler(qIn: Quat): V3 {
	const [x, y, z, w] = qNormalize(qIn);
	const r00 = 1 - 2 * (y * y + z * z);
	const r01 = 2 * (x * y - w * z);
	const r02 = clamp(2 * (x * z + w * y), -1, 1);
	const r11 = 1 - 2 * (x * x + z * z);
	const r12 = 2 * (y * z - w * x);
	const r21 = 2 * (y * z + w * x);
	const r22 = 1 - 2 * (x * x + y * y);

	const ry = Math.asin(r02);
	let rx: number;
	let rz: number;
	if (Math.abs(r02) < 0.99999) {
		rx = Math.atan2(-r12, r22);
		rz = Math.atan2(-r01, r00);
	} else {
		rx = Math.atan2(r21, r11);
		rz = 0;
	}
	const round2 = (rad: number) => Math.round((rad / DEG) * 100) / 100;
	return [round2(rx), round2(ry), round2(rz)];
}

/* ----------------------------------------------------- BVH Parser */

export function parseBvh(text: string, defaultName = 'mocap'): SourceAnimation {
	const tokens = text
		.replace(/\r/g, ' ')
		.split(/\s+/)
		.filter((t) => t.length > 0);
	let cur = 0;
	const peek = () => tokens[cur];
	const next = () => {
		if (cur >= tokens.length) throw new Error('unexpected end of BVH file');
		return tokens[cur++];
	};
	const nextNum = () => {
		const v = Number(next());
		if (!Number.isFinite(v)) throw new Error('expected numeric value in BVH');
		return v;
	};

	if (peek()?.toUpperCase() === 'HIERARCHY') next();

	const bones: SourceBone[] = [];
	const channelLayout: { bone: number; channels: string[] }[] = [];

	const readNode = (parent: number) => {
		const kind = next().toUpperCase();
		if (kind === 'END') {
			// "End Site { OFFSET x y z }"
			next(); // "Site"
			if (next() !== '{') throw new Error('expected "{" after End Site');
			let endOff: V3 = [0, 0, 0];
			while (peek() !== '}') {
				const kw = next().toUpperCase();
				if (kw === 'OFFSET') endOff = [nextNum(), nextNum(), nextNum()];
			}
			next(); // "}"
			// Store synthetic end-site bone so limb rest direction vectors are exact!
			if (parent >= 0 && len(endOff) > 1e-6) {
				bones.push({
					name: `${bones[parent].name}__end`,
					parent,
					restPos: endOff,
					restRot: qIdentity()
				});
			}
			return;
		}
		if (kind !== 'ROOT' && kind !== 'JOINT') {
			throw new Error(`expected ROOT or JOINT in BVH, got "${kind}"`);
		}
		const rawName = next();
		if (next() !== '{') throw new Error(`expected "{" after ${kind} ${rawName}`);
		const boneIdx = bones.length;
		bones.push({ name: rawName, parent, restPos: [0, 0, 0], restRot: qIdentity() });

		while (peek() !== '}') {
			const kw = peek().toUpperCase();
			if (kw === 'OFFSET') {
				next();
				bones[boneIdx].restPos = [nextNum(), nextNum(), nextNum()];
			} else if (kw === 'CHANNELS') {
				next();
				const count = Math.round(nextNum());
				const chs: string[] = [];
				for (let i = 0; i < count; i++) chs.push(next());
				channelLayout.push({ bone: boneIdx, channels: chs });
			} else if (kw === 'JOINT' || kw === 'END') {
				readNode(boneIdx);
			} else {
				next();
			}
		}
		next(); // "}"
	};

	while (cur < tokens.length && peek().toUpperCase() !== 'MOTION') {
		readNode(-1);
	}
	if (cur >= tokens.length || next().toUpperCase() !== 'MOTION') {
		throw new Error('BVH missing MOTION section');
	}

	// "Frames: N"
	let frames = 0;
	let frameTime = 1 / 30;
	while (cur < tokens.length) {
		const kw = peek().toUpperCase();
		if (kw.startsWith('FRAMES')) {
			next();
			if (peek() === ':') next();
			frames = Math.round(nextNum());
		} else if (kw === 'FRAME') {
			next();
			const subKw = next().toUpperCase(); // "TIME:" or "TIME"
			if (!subKw.endsWith(':') && peek() === ':') next();
			frameTime = nextNum();
			break;
		} else {
			break;
		}
	}
	if (frames <= 0) throw new Error('BVH MOTION has 0 frames');
	const fps = Math.max(1, Math.min(120, Math.round(1 / Math.max(1e-4, frameTime))));
	const times = Array.from({ length: frames }, (_, f) => f * frameTime);

	const totalChannels = channelLayout.reduce((s, c) => s + c.channels.length, 0);
	const tracksData = channelLayout.map((cl) => ({
		bone: cl.bone,
		channels: cl.channels,
		hasRot: cl.channels.some((c) => /rotation$/i.test(c)),
		hasPos: cl.channels.some((c) => /position$/i.test(c)),
		rotations: [] as Quat[],
		translations: [] as V3[]
	}));

	for (let f = 0; f < frames; f++) {
		if (cur + totalChannels > tokens.length) break;
		for (const td of tracksData) {
			let q = qIdentity();
			const pos: V3 = [bones[td.bone].restPos[0], bones[td.bone].restPos[1], bones[td.bone].restPos[2]];
			for (const ch of td.channels) {
				const val = nextNum();
				const lc = ch.toLowerCase();
				if (lc === 'xposition') pos[0] = val;
				else if (lc === 'yposition') pos[1] = val;
				else if (lc === 'zposition') pos[2] = val;
				else if (lc === 'xrotation') q = qMul(q, qAxisAngle([1, 0, 0], val * DEG));
				else if (lc === 'yrotation') q = qMul(q, qAxisAngle([0, 1, 0], val * DEG));
				else if (lc === 'zrotation') q = qMul(q, qAxisAngle([0, 0, 1], val * DEG));
			}
			if (td.hasRot) td.rotations.push(qNormalize(q));
			if (td.hasPos) td.translations.push(pos);
		}
	}

	const actualFrames = tracksData[0]?.rotations.length || tracksData[0]?.translations.length || 0;
	const trimmedTimes = times.slice(0, actualFrames);
	const tracks: SourceBoneTrack[] = tracksData.map((td) => ({
		bone: td.bone,
		times: trimmedTimes,
		...(td.hasRot ? { rotations: td.rotations } : {}),
		...(td.hasPos ? { translations: td.translations } : {})
	}));

	return {
		name: defaultName,
		duration: trimmedTimes.length > 1 ? trimmedTimes[trimmedTimes.length - 1] : frameTime,
		fps,
		bones,
		tracks
	};
}

/* ----------------------------------------------------- GLB Animation Extractor */

interface GltfAccessor {
	bufferView?: number;
	byteOffset?: number;
	componentType: number;
	count: number;
	type: string;
	normalized?: boolean;
}

interface GltfBufferView {
	buffer: number;
	byteOffset?: number;
	byteLength: number;
	byteStride?: number;
}

export function extractGlbClips(glbBytes: Uint8Array): SourceAnimation[] {
	if (glbBytes.byteLength < 20) throw new Error('invalid GLB: buffer too short');
	const dv = new DataView(glbBytes.buffer, glbBytes.byteOffset, glbBytes.byteLength);
	const magic = dv.getUint32(0, true);
	if (magic !== 0x46546c67) throw new Error('invalid GLB: bad magic header');
	const version = dv.getUint32(4, true);
	if (version !== 2) throw new Error(`unsupported GLB version ${version}`);

	let offset = 12;
	let jsonText = '';
	let binChunk: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
	while (offset + 8 <= glbBytes.byteLength) {
		const chunkLen = dv.getUint32(offset, true);
		const chunkType = dv.getUint32(offset + 4, true);
		const start = offset + 8;
		if (chunkType === 0x4e4f534a) {
			jsonText = new TextDecoder().decode(glbBytes.subarray(start, start + chunkLen));
		} else if (chunkType === 0x004e4942) {
			binChunk = glbBytes.subarray(start, start + chunkLen);
		}
		offset = start + chunkLen;
	}
	if (!jsonText) throw new Error('invalid GLB: missing JSON chunk');
	const gltf = JSON.parse(jsonText) as {
		nodes?: { name?: string; children?: number[]; translation?: V3; rotation?: Quat }[];
		accessors?: GltfAccessor[];
		bufferViews?: GltfBufferView[];
		animations?: {
			name?: string;
			samplers: { input: number; output: number; interpolation?: string }[];
			channels: { sampler: number; target: { node?: number; path: string } }[];
		}[];
	};

	const nodes = gltf.nodes ?? [];
	const parents = new Int32Array(nodes.length).fill(-1);
	nodes.forEach((n, idx) => {
		for (const c of n.children ?? []) if (c >= 0 && c < nodes.length) parents[c] = idx;
	});

	const bones: SourceBone[] = nodes.map((n, idx) => ({
		name: n.name ?? `node_${idx}`,
		parent: parents[idx],
		restPos: n.translation ? [n.translation[0], n.translation[1], n.translation[2]] : [0, 0, 0],
		restRot: n.rotation ? qNormalize([n.rotation[0], n.rotation[1], n.rotation[2], n.rotation[3]]) : qIdentity()
	}));

	const typeComps: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
	const readAccessor = (accIdx: number): number[][] => {
		const acc = gltf.accessors?.[accIdx];
		if (!acc || acc.bufferView === undefined) return [];
		const bv = gltf.bufferViews?.[acc.bufferView];
		if (!bv) return [];
		const comps = typeComps[acc.type] ?? 1;
		const compBytes =
			acc.componentType === 5126 ? 4 : acc.componentType === 5123 || acc.componentType === 5122 ? 2 : 1;
		const stride = bv.byteStride ?? comps * compBytes;
		const base = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
		const view = new DataView(binChunk.buffer, binChunk.byteOffset, binChunk.byteLength);
		const out: number[][] = [];
		for (let i = 0; i < acc.count; i++) {
			const row: number[] = [];
			for (let c = 0; c < comps; c++) {
				const p = base + i * stride + c * compBytes;
				let v = 0;
				if (acc.componentType === 5126) v = view.getFloat32(p, true);
				else if (acc.componentType === 5122) {
					v = view.getInt16(p, true);
					if (acc.normalized) v = Math.max(-1, v / 32767);
				} else if (acc.componentType === 5123) {
					v = view.getUint16(p, true);
					if (acc.normalized) v = v / 65535;
				} else if (acc.componentType === 5120) {
					v = view.getInt8(p);
					if (acc.normalized) v = Math.max(-1, v / 127);
				} else if (acc.componentType === 5121) {
					v = view.getUint8(p);
					if (acc.normalized) v = v / 255;
				}
				row.push(v);
			}
			out.push(row);
		}
		return out;
	};

	const results: SourceAnimation[] = [];
	for (let ai = 0; ai < (gltf.animations ?? []).length; ai++) {
		const anim = gltf.animations![ai];
		const byNode = new Map<number, { rotTimes?: number[]; rots?: Quat[]; posTimes?: number[]; pos?: V3[] }>();
		let maxT = 0;
		let sampleDt = 1 / 30;

		for (const ch of anim.channels) {
			if (ch.target.node === undefined) continue;
			const samp = anim.samplers[ch.sampler];
			if (!samp) continue;
			const times = readAccessor(samp.input).map((r) => r[0]);
			if (!times.length) continue;
			maxT = Math.max(maxT, times[times.length - 1]);
			if (times.length >= 2) sampleDt = Math.min(sampleDt, Math.max(1 / 120, (times[times.length - 1] - times[0]) / (times.length - 1)));
			const vals = readAccessor(samp.output);
			const isStep = samp.interpolation === 'CUBICSPLINE';
			const pickRow = (k: number) => (isStep ? vals[k * 3 + 1] : vals[k]);

			let entry = byNode.get(ch.target.node);
			if (!entry) byNode.set(ch.target.node, (entry = {}));
			if (ch.target.path === 'rotation') {
				entry.rotTimes = times;
				entry.rots = times.map((_, k) => {
					const r = pickRow(k) ?? [0, 0, 0, 1];
					return qNormalize([r[0], r[1], r[2], r[3]]);
				});
			} else if (ch.target.path === 'translation') {
				entry.posTimes = times;
				entry.pos = times.map((_, k) => {
					const r = pickRow(k) ?? [0, 0, 0];
					return [r[0], r[1], r[2]] as V3;
				});
			}
		}

		// Resample each node onto a common uniform timeline
		const fps = clamp(Math.round(1 / Math.max(1e-3, sampleDt)), 12, 60);
		const duration = Math.max(1 / fps, maxT);
		const frameCount = Math.max(2, Math.round(duration * fps) + 1);
		const commonTimes = Array.from({ length: frameCount }, (_, i) => (i / (frameCount - 1)) * duration);

		const sampleQuatAt = (ts: number[], qs: Quat[], t: number): Quat => {
			if (t <= ts[0]) return qs[0];
			if (t >= ts[ts.length - 1]) return qs[qs.length - 1];
			let i = 0;
			while (i + 1 < ts.length - 1 && ts[i + 1] < t) i++;
			const u = (t - ts[i]) / Math.max(1e-6, ts[i + 1] - ts[i]);
			return qSlerp(qs[i], qs[i + 1], clamp(u, 0, 1));
		};
		const sampleVecAt = (ts: number[], vs: V3[], t: number): V3 => {
			if (t <= ts[0]) return vs[0];
			if (t >= ts[ts.length - 1]) return vs[vs.length - 1];
			let i = 0;
			while (i + 1 < ts.length - 1 && ts[i + 1] < t) i++;
			const u = clamp((t - ts[i]) / Math.max(1e-6, ts[i + 1] - ts[i]), 0, 1);
			return [
				vs[i][0] + (vs[i + 1][0] - vs[i][0]) * u,
				vs[i][1] + (vs[i + 1][1] - vs[i][1]) * u,
				vs[i][2] + (vs[i + 1][2] - vs[i][2]) * u
			];
		};

		const tracks: SourceBoneTrack[] = [];
		for (const [bone, entry] of byNode) {
			tracks.push({
				bone,
				times: commonTimes,
				...(entry.rots && entry.rotTimes ? { rotations: commonTimes.map((t) => sampleQuatAt(entry.rotTimes!, entry.rots!, t)) } : {}),
				...(entry.pos && entry.posTimes ? { translations: commonTimes.map((t) => sampleVecAt(entry.posTimes!, entry.pos!, t)) } : {})
			});
		}

		results.push({
			name: anim.name || `clip_${ai}`,
			duration,
			fps,
			bones,
			tracks
		});
	}
	return results;
}

/* ----------------------------------------------------- Semantic Skeleton Matching & Retargeting */

type SemanticSlot =
	| 'hips'
	| 'spine'
	| 'chest'
	| 'neck'
	| 'head'
	| 'arm_l'
	| 'forearm_l'
	| 'hand_l'
	| 'arm_r'
	| 'forearm_r'
	| 'hand_r'
	| 'leg_l'
	| 'shin_l'
	| 'foot_l'
	| 'leg_r'
	| 'shin_r'
	| 'foot_r'
	| 'tail';

function normalizeBoneToken(raw: string): { clean: string; side: 'l' | 'r' | null } {
	// Strip namespace prefixes like "mixamorig:", "Armature|", " Bip01 "
	let s = raw.replace(/^.*[:|]/, '').trim();
	// Check ".m" Clayform convention or Mixamo/Blender/Unity left/right tokens
	let side: 'l' | 'r' | null = null;
	if (/\.m$/i.test(s)) {
		side = 'r';
		s = s.replace(/\.m$/i, '');
	}
	const low = s.toLowerCase();
	if (!side) {
		if (/(^|[_\-. ])(left|l)([_\-.0-9]|$)/i.test(low) || /^left/i.test(low) || /[_\-.]l$/i.test(low)) side = 'l';
		else if (/(^|[_\-. ])(right|r)([_\-.0-9]|$)/i.test(low) || /^right/i.test(low) || /[_\-.]r$/i.test(low)) side = 'r';
	}
	const clean = low
		.replace(/^mixamorig[0-9]*[_:]?/i, '')
		.replace(/^bip0[0-9][_\s]*/i, '')
		.replace(/(^|[_\-. ])(left|right)([_\-. ]|$)/gi, '_')
		.replace(/[_\-. ](l|r)$/i, '')
		.replace(/^(l|r)[_\-. ]/i, '')
		.replace(/[^a-z0-9]/g, '');
	return { clean, side };
}

function classifySourceBone(rawName: string): SemanticSlot | null {
	if (/__end$/.test(rawName)) return null;
	const { clean, side } = normalizeBoneToken(rawName);
	if (/^(hips|pelvis|hip|waist|cog|center)$/.test(clean)) return 'hips';
	if (/^(chest|upperchest|spine2|spine02|thorax|ribcage)$/.test(clean)) return 'chest';
	if (/^(spine|spine1|spine01|abdomen|torso|body)$/.test(clean)) return 'spine';
	if (/^neck/.test(clean)) return 'neck';
	if (/^head/.test(clean)) return 'head';
	if (/^tail/.test(clean)) return 'tail';

	if (/(forearm|lowerarm|elbow)/.test(clean)) return side === 'r' ? 'forearm_r' : side === 'l' ? 'forearm_l' : null;
	if (/(upperarm|arm|shoulder)/.test(clean) && !/clavicle|collar/.test(clean)) {
		if (/shoulder/.test(clean) && !/^arm$/.test(clean)) return null; // skip clavicle if distinct from upperarm
		return side === 'r' ? 'arm_r' : side === 'l' ? 'arm_l' : null;
	}
	if (/^(hand|wrist)/.test(clean)) return side === 'r' ? 'hand_r' : side === 'l' ? 'hand_l' : null;

	if (/(leg|shin|calf|lowerleg|knee)/.test(clean) && !/(upleg|upperleg|thigh)/.test(clean)) {
		// Note: in Mixamo "LeftUpLeg" is thigh and "LeftLeg" is shin! Wait: in simple rigs "leg_l" might be thigh if there's no upleg!
		// Handled contextually in mapSourceSlots below.
		if (/(shin|calf|lowerleg|knee)/.test(clean)) return side === 'r' ? 'shin_r' : side === 'l' ? 'shin_l' : null;
	}
	if (/(upleg|upperleg|thigh)/.test(clean)) return side === 'r' ? 'leg_r' : side === 'l' ? 'leg_l' : null;
	if (/^leg[0-9]*$/.test(clean)) return side === 'r' ? 'leg_r' : side === 'l' ? 'leg_l' : null;
	if (/^(foot|ankle)/.test(clean)) return side === 'r' ? 'foot_r' : side === 'l' ? 'foot_l' : null;
	return null;
}

function mapSourceSlots(bones: SourceBone[]): Map<SemanticSlot, number> {
	const slots = new Map<SemanticSlot, number>();
	const hasUpLeg = bones.some((b) => /(upleg|upperleg|thigh)/i.test(b.name));

	bones.forEach((b, idx) => {
		if (/__end$/.test(b.name)) return;
		const { clean, side } = normalizeBoneToken(b.name);
		// Mixamo convention: LeftUpLeg = thigh ('leg_l'), LeftLeg = shin ('shin_l')!
		if (hasUpLeg && /^leg[0-9]*$/.test(clean) && side) {
			const shinSlot: SemanticSlot = side === 'r' ? 'shin_r' : 'shin_l';
			if (!slots.has(shinSlot)) slots.set(shinSlot, idx);
			return;
		}
		const sl = classifySourceBone(b.name);
		if (sl && !slots.has(sl)) slots.set(sl, idx);
	});
	// Fallback: if no explicit 'hips' found, use root bone 0 if it has translation or children
	if (!slots.has('hips') && bones.length > 0 && !/__end$/.test(bones[0].name)) {
		slots.set('hips', 0);
	}
	return slots;
}

function classifyClayPrim(p: Prim, all: Prim[], cx: number): SemanticSlot | null {
	const isLeft = p.pivot[0] >= cx - 1e-4; // Clayform faces +Z: +X is model's left, -X is model's right!
	const side: 'l' | 'r' = isLeft ? 'l' : 'r';
	const parent = p.parent >= 0 ? all[p.parent] : null;
	const baseId = p.id.replace(/\.m$/, '').toLowerCase();

	if (p.role === 'body') {
		if (!parent || parent.role !== 'body') {
			if (/chest|rib|thorax/.test(baseId)) return 'chest';
			return 'hips';
		}
		if (/chest|upper/.test(baseId)) return 'chest';
		return 'spine';
	}
	if (p.role === 'head') {
		if (/neck/.test(baseId)) return 'neck';
		return 'head';
	}
	if (p.role === 'tail') return 'tail';
	if (p.role === 'arm') {
		if (parent?.role === 'arm') {
			const grand = parent.parent >= 0 ? all[parent.parent] : null;
			if (grand?.role === 'arm' || /hand|wrist|palm/.test(baseId)) return side === 'l' ? 'hand_l' : 'hand_r';
			return side === 'l' ? 'forearm_l' : 'forearm_r';
		}
		return side === 'l' ? 'arm_l' : 'arm_r';
	}
	if (p.role === 'leg') {
		if (parent?.role === 'leg') {
			const grand = parent.parent >= 0 ? all[parent.parent] : null;
			if (grand?.role === 'leg' || /foot|boot|shoe|paw/.test(baseId)) return side === 'l' ? 'foot_l' : 'foot_r';
			return side === 'l' ? 'shin_l' : 'shin_r';
		}
		return side === 'l' ? 'leg_l' : 'leg_r';
	}
	if (/foot|boot|shoe/.test(baseId) && parent?.role === 'leg') {
		return side === 'l' ? 'foot_l' : 'foot_r';
	}
	if (/hand|fist|glove/.test(baseId) && parent?.role === 'arm') {
		return side === 'l' ? 'hand_l' : 'hand_r';
	}
	if (/neck/.test(baseId)) return 'neck';
	return null;
}

function sanitizeClipId(name: string): string {
	const s = name
		.toLowerCase()
		.replace(/[^a-z0-9_]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, 40);
	if (!s) return 'retargeted';
	return /^[a-z]/.test(s) ? s : `clip_${s}`;
}

/**
 * Retarget a parsed `.bvh` or `.glb` `SourceAnimation` onto any Clayform `Scene`.
 * Returns an updated `Scene` copy with the new `keyframes` clip appended (or replaced by ID).
 */
export function retargetToScene(scene: Scene, source: SourceAnimation, opts: RetargetOptions = {}): RetargetResult {
	const c = compile(scene);
	const prims = c.prims.filter((p) => p.op === 'add' && !p.hidden);
	const cx = prims.length ? prims.reduce((s, p) => s + p.pivot[0], 0) / prims.length : 0;

	// 1. Compute source rest world positions & rest world rotations
	const nBones = source.bones.length;
	const srcRestWorldRot: Quat[] = new Array(nBones);
	const srcRestWorldPos: V3[] = new Array(nBones);
	for (let i = 0; i < nBones; i++) {
		const b = source.bones[i];
		if (b.parent >= 0 && b.parent < i) {
			srcRestWorldRot[i] = qNormalize(qMul(srcRestWorldRot[b.parent], b.restRot));
			srcRestWorldPos[i] = add(srcRestWorldPos[b.parent], qRotate(srcRestWorldRot[b.parent], b.restPos));
		} else {
			srcRestWorldRot[i] = b.restRot;
			srcRestWorldPos[i] = [b.restPos[0], b.restPos[1], b.restPos[2]];
		}
	}

	// Primary child of each source bone (to determine limb direction in bind pose)
	const srcPrimaryChild = new Int32Array(nBones).fill(-1);
	for (let i = 0; i < nBones; i++) {
		const p = source.bones[i].parent;
		if (p >= 0 && srcPrimaryChild[p] < 0) srcPrimaryChild[p] = i;
	}

	// 2. Match Clayform parts to source bones
	const srcSlots = mapSourceSlots(source.bones);
	const primToBone = new Map<number, number>();
	const mappedBones: Record<string, string> = {};

	for (const p of prims) {
		// Explicit user override?
		const overrideName = opts.boneMap?.[p.id];
		if (overrideName) {
			const bi = source.bones.findIndex((b) => b.name.toLowerCase() === overrideName.toLowerCase());
			if (bi >= 0) {
				primToBone.set(p.index, bi);
				mappedBones[p.id] = source.bones[bi].name;
				continue;
			}
		}
		// Exact name match?
		const exact = source.bones.findIndex((b) => !/__end$/.test(b.name) && b.name.toLowerCase() === p.id.toLowerCase());
		if (exact >= 0) {
			primToBone.set(p.index, exact);
			mappedBones[p.id] = source.bones[exact].name;
			continue;
		}
		const slot = classifyClayPrim(p, c.prims, cx);
		if (!slot) continue;
		let bi = srcSlots.get(slot);
		// Fallbacks: if Clayform has a single body ('hips') and source also has 'spine', hips gets hips; if source only had 'spine', map hips->spine
		if (bi === undefined && slot === 'hips') bi = srcSlots.get('spine');
		if (bi === undefined && slot === 'spine') bi = srcSlots.get('chest');
		if (bi !== undefined) {
			primToBone.set(p.index, bi);
			mappedBones[p.id] = source.bones[bi].name;
		}
	}

	// 3. Compute leg-length ratio for root hip translation stride scaling
	let srcMinY = Infinity;
	for (let i = 0; i < nBones; i++) srcMinY = Math.min(srcMinY, srcRestWorldPos[i][1]);
	const hipsBone = srcSlots.get('hips') ?? 0;
	const srcHipHeight = Math.max(1e-3, (srcRestWorldPos[hipsBone]?.[1] ?? 1) - (Number.isFinite(srcMinY) ? srcMinY : 0));

	let clayMinY = Infinity;
	for (const p of prims) clayMinY = Math.min(clayMinY, p.min[1]);
	const hipsPrim = prims.find((p) => primToBone.get(p.index) === hipsBone) ?? prims.find((p) => p.role === 'body') ?? prims[0];
	const clayHipHeight = hipsPrim ? Math.max(0.05, hipsPrim.pivot[1] - (Number.isFinite(clayMinY) ? clayMinY : 0)) : 1;
	const strideScale = Math.round((clayHipHeight / srcHipHeight) * 10000) / 10000;

	// 4. Compute bind-pose limb direction alignment R_align per mapped limb part
	const alignRot = new Map<number, Quat>();
	for (const [pi, bi] of primToBone) {
		const p = c.prims[pi];
		if (p.role !== 'arm' && p.role !== 'leg') {
			alignRot.set(pi, qIdentity());
			continue;
		}
		const srcChild = srcPrimaryChild[bi];
		if (srcChild < 0) {
			alignRot.set(pi, qIdentity());
			continue;
		}
		const vSrc = sub(srcRestWorldPos[srcChild], srcRestWorldPos[bi]);
		if (len(vSrc) < 1e-5) {
			alignRot.set(pi, qIdentity());
			continue;
		}
		const clayChild = prims.find((ch) => ch.parent === pi && ch.role === p.role);
		const clayTarget = clayChild
			? clayChild.pivot
			: ([(p.min[0] + p.max[0]) / 2, p.role === 'leg' ? p.min[1] : (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2] as V3);
		const vClay = sub(clayTarget, p.pivot);
		if (len(vClay) < 1e-4) {
			alignRot.set(pi, qIdentity());
			continue;
		}
		// Only align when bind directions differ meaningfully (> 15 deg, e.g. T-pose vs A-pose/hanging arms)
		const nSrc = norm(vSrc);
		const nClay = norm(vClay);
		const cosA = nSrc[0] * nClay[0] + nSrc[1] * nClay[1] + nSrc[2] * nClay[2];
		alignRot.set(pi, cosA < 0.965 ? qFromTo(nClay, nSrc) : qIdentity());
	}

	// 5. Choose subsampled frame indices (<= maxKeyframes, max 256 per schema)
	const trackByBone = new Map<number, SourceBoneTrack>();
	for (const tr of source.tracks) trackByBone.set(tr.bone, tr);
	const refTimes = source.tracks[0]?.times ?? [0, Math.max(0.1, source.duration)];
	const totalFrames = refTimes.length;
	const maxKeys = clamp(Math.round(opts.maxKeyframes ?? 120), 2, 256);
	const frameIndices: number[] = [];
	if (totalFrames <= maxKeys) {
		for (let f = 0; f < totalFrames; f++) frameIndices.push(f);
	} else {
		for (let k = 0; k < maxKeys; k++) {
			frameIndices.push(Math.round((k / (maxKeys - 1)) * (totalFrames - 1)));
		}
	}
	const speed = Math.max(0.05, opts.speed ?? 1);

	// 6. Evaluate source world rotations & root offsets per selected frame, then emit hierarchical Clayform tracks
	const tracksOut = new Map<number, KeyItem[]>();
	for (const pi of primToBone.keys()) tracksOut.set(pi, []);

	const hipsRestTranslation = trackByBone.get(hipsBone)?.translations?.[0] ?? source.bones[hipsBone]?.restPos ?? [0, 0, 0];

	for (const f of frameIndices) {
		const t = Math.round(((refTimes[f] ?? 0) / speed) * 10000) / 10000;

		// Forward kinematics on source skeleton at frame f
		const srcAnimWorldRot: Quat[] = new Array(nBones);
		for (let i = 0; i < nBones; i++) {
			const b = source.bones[i];
			const tr = trackByBone.get(i);
			const localRot = tr?.rotations?.[f] ?? b.restRot;
			srcAnimWorldRot[i] =
				b.parent >= 0 && b.parent < i ? qNormalize(qMul(srcAnimWorldRot[b.parent], localRot)) : localRot;
		}

		// Compute Clayform joint world rotations in dependency order (c.prims is topological: parents before children)
		const clayWorldRot: Quat[] = c.prims.map(() => qIdentity());
		for (const p of c.prims) {
			const parentWorld = p.parent >= 0 ? clayWorldRot[p.parent] : qIdentity();
			const bi = primToBone.get(p.index);
			if (bi === undefined) {
				clayWorldRot[p.index] = parentWorld;
				continue;
			}
			// World delta of source bone from bind pose, pre-aligned from Clayform bind direction
			const deltaWorld = qMul(srcAnimWorldRot[bi], qConj(srcRestWorldRot[bi]));
			const targetWorld = qNormalize(qMul(deltaWorld, alignRot.get(p.index) ?? qIdentity()));
			const localClay = qNormalize(qMul(qConj(parentWorld), targetWorld));
			clayWorldRot[p.index] = qNormalize(qMul(parentWorld, localClay));

			const key: KeyItem = { t, rotation: quatToClayEuler(localClay) };
			if (p === hipsPrim && bi === hipsBone) {
				const rawPos = trackByBone.get(bi)?.translations?.[f];
				if (rawPos) {
					const dx = (rawPos[0] - hipsRestTranslation[0]) * strideScale;
					const dy = (rawPos[1] - hipsRestTranslation[1]) * strideScale;
					const dz = (rawPos[2] - hipsRestTranslation[2]) * strideScale;
					const r3 = (v: number) => Math.round(v * 10000) / 10000;
					if (Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4 || Math.abs(dz) > 1e-4) {
						key.offset = [r3(dx), r3(dy), r3(dz)];
					}
				}
			}
			tracksOut.get(p.index)!.push(key);
		}
	}

	const tracks: TrackItem[] = [];
	for (const [pi, keys] of tracksOut) {
		if (!keys.length) continue;
		tracks.push({ part: c.prims[pi].id, keys });
	}

	const clipId = sanitizeClipId(opts.clipId ?? source.name);
	const duration = Math.max(0.1, Math.round((source.duration / speed) * 1000) / 1000);
	const clip: Clip = {
		id: clipId,
		type: 'keyframes',
		duration,
		fps: clamp(Math.round(source.fps), 4, 60),
		tracks
	};

	const existing = (scene.clips ?? []).filter((cl) => cl.id !== clipId);
	const nextScene: Scene = {
		...scene,
		clips: [...existing, clip]
	};

	return {
		scene: nextScene,
		clip,
		mappedBones,
		strideScale
	};
}
