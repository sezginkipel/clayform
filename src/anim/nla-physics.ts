/**
 * Non-Linear Animation Mixer (NLA Upper/Lower Body Layering) & Zero-GPU Rigid-Body
 * Voronoi Destruction Physics Baker (`mixLayeredClip`, `bakeRigidBodyDestruction`, `exportStateMachine`).
 *
 * 1. `mixLayeredClip`: Combines a base locomotion clip (e.g. `run` / `walk` on root & legs)
 *    with an upper-body action clip (e.g. `attack` / `wave` on torso, spine, head, arms, weapons)
 *    plus optional additive breathing and facial expression weights (`face`) into a clean
 *    `keyframes` `Clip` on the `clayform/1` `Scene`.
 * 2. `bakeRigidBodyDestruction`: Splits any `Build` into 3D Voronoi debris chunks (`fractureBuild`),
 *    simulates deterministic rigid-body blast impulse + gravity (-9.81 m/s²) + ground restitution
 *    bounce + angular tumble + sleep damping, and packs a Khronos-valid animated `.glb` where every
 *    chunk animates via glTF `translation` & `rotation` tracks (zero runtime physics engine required!).
 * 3. `exportStateMachine`: Emits ready-to-drop Godot 4 `AnimationTree` GDScript or Unity C#
 *    `Animator` controller code wired to the scene's clips.
 *
 * Pure isomorphic TypeScript — zero `node:*` imports.
 */

import { buildScene, type Build } from '../core/build.js';
import { qAxisAngle, qIdentity, qMul, qNormalize, qSlerp, srgbToLinear, type Quat, type V3 } from '../core/math.js';
import type { Clip, Scene } from '../core/schema.js';
type ClipTrack = NonNullable<Clip['tracks']>[number];
import {
	BinWriter,
	GLTF_ARRAY_BUFFER,
	GLTF_ELEMENT_ARRAY_BUFFER,
	GLTF_FLOAT,
	GLTF_UINT,
	packGlb
} from '../export/gltf.js';
import { fractureBuild } from '../fracture.js';
import { VERSION } from '../version.js';
import { quatToClayEuler } from './retarget.js';
import { buildRig, sampleClip, type Channel } from './rig.js';

export interface LayeredMixOptions {
	/** Output clip ID added to `scene.clips` (default `${baseClip}_${upperClip}_mix`). */
	id?: string;
	/** Base locomotion clip ID or clip type (e.g. `'run'` or `'walk'`). */
	baseClip: string;
	/** Upper-body override clip ID or clip type (e.g. `'attack'` or `'wave'`). */
	upperClip: string;
	/** Blend weight 0..1 for upper-body override (default 1.0). */
	upperWeight?: number;
	/** Optional additive chest/head breathing amplitude in degrees (default 2.0). */
	breathingDeg?: number;
	/** Optional constant facial expression weights during the mixed clip, e.g. `{ smile: 0.8 }`. */
	face?: Record<string, number>;
	/** Sample rate in keyframes/sec written into the merged clip (default 15 for compact JSON). */
	sampleFps?: number;
}

export interface PhysicsDestructionOptions {
	/** Number of 3D Voronoi debris chunks (3..14, default 7). */
	chunks?: number;
	/** Deterministic random seed (default 42). */
	seed?: number;
	/** Simulation duration in seconds (default 1.8). */
	duration?: number;
	/** Keyframe sample rate in Hz (default 24). */
	fps?: number;
	/** Outward explosion impulse speed in m/s (default 2.6). */
	blastSpeed?: number;
	/** Upward pop velocity in m/s (default 2.2). */
	upwardBoost?: number;
	/** Gravity in m/s² (default 9.81). */
	gravity?: number;
	/** Ground bounce restitution 0..0.9 (default 0.34). */
	restitution?: number;
	/** Delay before shattering in seconds so frame 0 starts intact (default 0.12). */
	intactLeadIn?: number;
}

export interface PhysicsDestructionResult {
	glb: Uint8Array;
	chunkCount: number;
	frames: number;
	duration: number;
	clipName: string;
}

function mulberry32(seed: number): () => number {
	let a = seed | 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function isUpperBodyPart(id: string, role?: string): boolean {
	const r = (role ?? '').toLowerCase();
	const n = id.toLowerCase();
	if (r === 'leg' || r === 'foot' || r === 'wheel') return false;
	if (n.includes('leg') || n.includes('thigh') || n.includes('shin') || n.includes('calf') || n.includes('foot') || n.includes('boot') || n.includes('hip')) {
		return false;
	}
	if (
		r === 'arm' ||
		r === 'hand' ||
		r === 'head' ||
		r === 'wing' ||
		r === 'prop' ||
		r === 'horn' ||
		r === 'ear' ||
		n.includes('arm') ||
		n.includes('hand') ||
		n.includes('shoulder') ||
		n.includes('head') ||
		n.includes('neck') ||
		n.includes('chest') ||
		n.includes('spine') ||
		n.includes('torso') ||
		n.includes('sword') ||
		n.includes('weapon') ||
		n.includes('shield')
	) {
		return true;
	}
	return false;
}

function resolveOrSynthClip(scene: Scene, idOrType: string): Clip {
	const found = (scene.clips ?? []).find((c) => c.id === idOrType);
	if (found) return found;
	return { id: idOrType, type: idOrType as any };
}

function evalChannelAt(ch: Channel | undefined, u: number): { rot: Quat; off: V3 } {
	if (!ch || ch.rot.length === 0) return { rot: qIdentity(), off: [0, 0, 0] };
	const n = ch.rot.length;
	if (n === 1) return { rot: ch.rot[0], off: ch.off[0] ?? [0, 0, 0] };
	const f = Math.max(0, Math.min(1, u)) * (n - 1);
	const i0 = Math.floor(f);
	const i1 = Math.min(n - 1, i0 + 1);
	const t = f - i0;
	const rot = qSlerp(ch.rot[i0], ch.rot[i1], t);
	const o0 = ch.off[i0] ?? [0, 0, 0];
	const o1 = ch.off[i1] ?? [0, 0, 0];
	return {
		rot,
		off: [o0[0] + (o1[0] - o0[0]) * t, o0[1] + (o1[1] - o0[1]) * t, o0[2] + (o1[2] - o0[2]) * t]
	};
}

/**
 * Layer an upper-body clip (`attack`, `wave`, etc.) onto a lower-body locomotion clip (`run`, `walk`, etc.)
 * and return a new `clayform/1` `Scene` containing the baked NLA `keyframes` clip.
 */
export function mixLayeredClip(scene: Scene, opts: LayeredMixOptions): { scene: Scene; clipId: string; trackCount: number } {
	const built = buildScene(scene, { resolution: 36, ao: false });
	const rig = buildRig(built);
	const baseSpec = resolveOrSynthClip(scene, opts.baseClip);
	const upperSpec = resolveOrSynthClip(scene, opts.upperClip);

	const baseSampled = sampleClip(built, rig, baseSpec);
	const upperSampled = sampleClip(built, rig, upperSpec);

	const duration = Number(Math.max(baseSampled.duration, upperSampled.duration, 0.4).toFixed(3));
	const fps = Math.max(8, Math.min(30, Math.round(opts.sampleFps ?? 15)));
	const steps = Math.max(4, Math.round(duration * fps));
	const upperW = Math.max(0, Math.min(1, opts.upperWeight ?? 1.0));
	const breathDeg = opts.breathingDeg ?? 2.0;

	const baseByJoint = new Map<number, Channel>();
	for (const ch of baseSampled.channels) baseByJoint.set(ch.joint, ch);
	const upperByJoint = new Map<number, Channel>();
	for (const ch of upperSampled.channels) upperByJoint.set(ch.joint, ch);

	const tracks: ClipTrack[] = [];
	const prims = built.compiled.prims;

	for (let j = 1; j < rig.joints.length; j++) {
		const joint = rig.joints[j];
		const prim = joint.prim >= 0 ? prims[joint.prim] : undefined;
		if (!prim) continue;

		const bCh = baseByJoint.get(j);
		const uCh = upperByJoint.get(j);
		if (!bCh && !uCh) continue;

		const upper = isUpperBodyPart(joint.name, prim.role);
		// Spine/torso gets 0.65 feather blend so waist twists smoothly between running legs & swinging arms
		const isTorso = prim.role === 'body' || joint.name.includes('torso') || joint.name.includes('body');
		const w = upper ? (isTorso ? upperW * 0.65 : upperW) : 0;

		const keys: ClipTrack['keys'] = [];
		let hasMotion = false;
		for (let s = 0; s <= steps; s++) {
			const u = s / steps;
			const t = Number((u * duration).toFixed(4));
			const bVal = evalChannelAt(bCh, u);
			const uVal = evalChannelAt(uCh, u);

			let rot = w > 0 ? qSlerp(bVal.rot, uVal.rot, w) : bVal.rot;
			if (isTorso && Math.abs(breathDeg) > 0.05) {
				const breathQ = qAxisAngle([1, 0, 0], (Math.sin(u * Math.PI * 2) * breathDeg * Math.PI) / 180);
				rot = qNormalize(qMul(rot, breathQ));
			}
			const off: V3 = isTorso || !upper ? bVal.off : [
				bVal.off[0] * (1 - w) + uVal.off[0] * w,
				bVal.off[1] * (1 - w) + uVal.off[1] * w,
				bVal.off[2] * (1 - w) + uVal.off[2] * w
			];

			const eul = quatToClayEuler(rot);
			const rotClean: V3 = [Number(eul[0].toFixed(2)), Number(eul[1].toFixed(2)), Number(eul[2].toFixed(2))];
			const offClean: V3 = [Number(off[0].toFixed(4)), Number(off[1].toFixed(4)), Number(off[2].toFixed(4))];
			if (Math.hypot(...rotClean) > 0.15 || Math.hypot(...offClean) > 0.001) hasMotion = true;

			keys.push({
				t,
				rotation: rotClean,
				...(Math.hypot(...offClean) > 0.0005 ? { offset: offClean } : {})
			});
		}

		if (hasMotion) {
			tracks.push({ part: joint.name, keys });
		}
	}

	const rawId = opts.id ?? `${opts.baseClip}_${opts.upperClip}_mix`;
	const clipId = rawId.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]+/, 'mix_');
	const nextScene: Scene = JSON.parse(JSON.stringify(scene));
	const clips = (nextScene.clips ?? []).filter((c) => c.id !== clipId);
	clips.push({
		id: clipId,
		type: 'keyframes',
		duration,
		fps: 30,
		...(opts.face ? { face: opts.face } : {}),
		tracks
	});
	nextScene.clips = clips;

	return {
		scene: nextScene,
		clipId,
		trackCount: tracks.length
	};
}

/**
 * Voronoi-fracture any `Build` and simulate deterministic 3D rigid-body blast + gravity + bounce +
 * angular tumble, baking every chunk's trajectory directly into a Khronos-valid animated `.glb`!
 */
export function bakeRigidBodyDestruction(
	build: Build,
	opts: PhysicsDestructionOptions = {}
): PhysicsDestructionResult {
	const chunksRequested = Math.max(3, Math.min(14, Math.round(opts.chunks ?? 7)));
	const rng = mulberry32(opts.seed ?? 42);
	const fractured = fractureBuild(build, { chunks: chunksRequested, seed: opts.seed ?? 42 });

	const duration = Math.max(0.5, Math.min(6.0, opts.duration ?? 1.8));
	const fps = Math.max(12, Math.min(60, Math.round(opts.fps ?? 24)));
	const frames = Math.max(6, Math.round(duration * fps)) + 1;
	const dt = duration / (frames - 1);
	const leadIn = Math.max(0, Math.min(duration * 0.4, opts.intactLeadIn ?? 0.12));
	const gravity = opts.gravity ?? 9.81;
	const restitution = Math.max(0.05, Math.min(0.85, opts.restitution ?? 0.34));
	const blastSpeed = opts.blastSpeed ?? 2.6;
	const upwardBoost = opts.upwardBoost ?? 2.2;

	const modelCenter: V3 = [
		(fractured.min[0] + fractured.max[0]) * 0.5,
		(fractured.min[1] + fractured.max[1]) * 0.5,
		(fractured.min[2] + fractured.max[2]) * 0.5
	];

	interface SimChunk {
		name: string;
		localPositions: Float32Array;
		normals: Float32Array;
		colors: Float32Array;
		indices: Uint32Array;
		restCenter: V3;
		bottomRadius: number;
		radius: number;
		pos: V3;
		vel: V3;
		rot: Quat;
		angAxis: V3;
		angSpeed: number;
		transTrack: Float32Array;
		rotTrack: Float32Array;
	}

	const simChunks: SimChunk[] = [];
	fractured.meshes.forEach((m, idx) => {
		const nv = m.positions.length / 3;
		if (nv < 3 || m.indices.length < 3) return;
		let cx = 0, cy = 0, cz = 0;
		let minY = Infinity;
		for (let i = 0; i < nv; i++) {
			cx += m.positions[i * 3];
			cy += m.positions[i * 3 + 1];
			cz += m.positions[i * 3 + 2];
			if (m.positions[i * 3 + 1] < minY) minY = m.positions[i * 3 + 1];
		}
		cx /= nv;
		cy /= nv;
		cz /= nv;

		const localPos = new Float32Array(nv * 3);
		let maxR = 0.04;
		for (let i = 0; i < nv; i++) {
			const lx = m.positions[i * 3] - cx;
			const ly = m.positions[i * 3 + 1] - cy;
			const lz = m.positions[i * 3 + 2] - cz;
			localPos[i * 3] = lx;
			localPos[i * 3 + 1] = ly;
			localPos[i * 3 + 2] = lz;
			const d = Math.hypot(lx, ly, lz);
			if (d > maxR) maxR = d;
		}
		const bottomRadius = Math.max(0.03, Math.min(maxR * 0.65, cy - minY));

		// Outward blast vector from model center
		let dx = cx - modelCenter[0];
		let dy = cy - modelCenter[1] * 0.6;
		let dz = cz - modelCenter[2];
		const dl = Math.hypot(dx, dy, dz) || 1;
		dx /= dl;
		dy /= dl;
		dz /= dl;

		const speedScale = blastSpeed * (0.7 + rng() * 0.65);
		const ax = rng() - 0.5, ay = rng() - 0.5, az = rng() - 0.5;
		const al = Math.hypot(ax, ay, az) || 1;

		simChunks.push({
			name: `Debris_${idx + 1}`,
			localPositions: localPos,
			normals: m.normals,
			colors: m.colors,
			indices: m.indices,
			restCenter: [cx, cy, cz],
			bottomRadius,
			radius: maxR * 0.55,
			pos: [cx, cy, cz],
			vel: [dx * speedScale, Math.max(0.4, dy * speedScale + upwardBoost * (0.6 + rng() * 0.6)), dz * speedScale],
			rot: qIdentity(),
			angAxis: [ax / al, ay / al, az / al],
			angSpeed: (3.5 + rng() * 6.5) * (rng() > 0.5 ? 1 : -1),
			transTrack: new Float32Array(frames * 3),
			rotTrack: new Float32Array(frames * 4)
		});
	});

	const times = new Float32Array(frames);
	for (let f = 0; f < frames; f++) {
		const t = f * dt;
		times[f] = Number(t.toFixed(5));

		if (t > leadIn) {
			const subSteps = 3;
			const h = dt / subSteps;
			for (let sub = 0; sub < subSteps; sub++) {
				for (const c of simChunks) {
					c.vel[1] -= gravity * h;
					c.pos[0] += c.vel[0] * h;
					c.pos[1] += c.vel[1] * h;
					c.pos[2] += c.vel[2] * h;

					// Ground collision & friction damping
					if (c.pos[1] < c.bottomRadius) {
						c.pos[1] = c.bottomRadius;
						if (c.vel[1] < 0) {
							c.vel[1] = Math.abs(c.vel[1]) > 0.45 ? -c.vel[1] * restitution : 0;
						}
						c.vel[0] *= 0.86;
						c.vel[2] *= 0.86;
						c.angSpeed *= 0.82;
					}

					if (Math.abs(c.angSpeed) > 0.03) {
						const dq = qAxisAngle(c.angAxis, c.angSpeed * h);
						c.rot = qNormalize(qMul(dq, c.rot));
					}
				}

				// Soft sphere-sphere debris separation so chunks don't pile on the exact same point
				for (let i = 0; i < simChunks.length; i++) {
					for (let j = i + 1; j < simChunks.length; j++) {
						const a = simChunks[i], b = simChunks[j];
						const dx = b.pos[0] - a.pos[0];
						const dy = b.pos[1] - a.pos[1];
						const dz = b.pos[2] - a.pos[2];
						const dist = Math.hypot(dx, dy, dz);
						const minSep = (a.radius + b.radius) * 0.72;
						if (dist > 1e-5 && dist < minSep) {
							const push = (minSep - dist) * 0.35;
							const nx = dx / dist, ny = dy / dist, nz = dz / dist;
							a.pos[0] -= nx * push;
							b.pos[0] += nx * push;
							a.pos[2] -= nz * push;
							b.pos[2] += nz * push;
							if (a.pos[1] > a.bottomRadius) a.pos[1] -= ny * push * 0.5;
							if (b.pos[1] > b.bottomRadius) b.pos[1] += ny * push * 0.5;
						}
					}
				}
			}
		}

		for (const c of simChunks) {
			c.transTrack[f * 3] = c.pos[0];
			c.transTrack[f * 3 + 1] = c.pos[1];
			c.transTrack[f * 3 + 2] = c.pos[2];
			const q = qNormalize(c.rot);
			c.rotTrack[f * 4] = q[0];
			c.rotTrack[f * 4 + 1] = q[1];
			c.rotTrack[f * 4 + 2] = q[2];
			c.rotTrack[f * 4 + 3] = q[3];
		}
	}

	// Pack Khronos-valid glTF 2.0 binary (.glb) with mesh nodes + keyframe animation!
	const w = new BinWriter();
	const meshes: Record<string, unknown>[] = [];
	const nodes: Record<string, unknown>[] = [];
	const samplers: Record<string, unknown>[] = [];
	const channels: Record<string, unknown>[] = [];

	const timeAcc = w.accessor(times, 'SCALAR', GLTF_FLOAT, { minmax: true });

	simChunks.forEach((c) => {
		const nv = c.localPositions.length / 3;
		const safeNormals = new Float32Array(nv * 3);
		const linColors = new Float32Array(nv * 3);

		for (let i = 0; i < nv; i++) {
			const nx = c.normals[i * 3], ny = c.normals[i * 3 + 1], nz = c.normals[i * 3 + 2];
			const len = Math.hypot(nx, ny, nz);
			if (len > 1e-6) {
				safeNormals[i * 3] = nx / len;
				safeNormals[i * 3 + 1] = ny / len;
				safeNormals[i * 3 + 2] = nz / len;
			} else {
				safeNormals[i * 3 + 1] = 1;
			}
			linColors[i * 3] = Math.min(1, Math.max(0, srgbToLinear(c.colors[i * 3])));
			linColors[i * 3 + 1] = Math.min(1, Math.max(0, srgbToLinear(c.colors[i * 3 + 1])));
			linColors[i * 3 + 2] = Math.min(1, Math.max(0, srgbToLinear(c.colors[i * 3 + 2])));
		}

		const posAcc = w.accessor(c.localPositions, 'VEC3', GLTF_FLOAT, { target: GLTF_ARRAY_BUFFER, minmax: true });
		const nrmAcc = w.accessor(safeNormals, 'VEC3', GLTF_FLOAT, { target: GLTF_ARRAY_BUFFER });
		const colAcc = w.accessor(linColors, 'VEC3', GLTF_FLOAT, { target: GLTF_ARRAY_BUFFER });
		const idxAcc = w.accessor(c.indices, 'SCALAR', GLTF_UINT, { target: GLTF_ELEMENT_ARRAY_BUFFER });

		const meshIdx =
			meshes.push({
				name: c.name,
				primitives: [{ attributes: { POSITION: posAcc, NORMAL: nrmAcc, COLOR_0: colAcc }, indices: idxAcc, material: 0 }]
			}) - 1;

		const nodeIdx =
			nodes.push({
				name: c.name,
				mesh: meshIdx,
				translation: c.restCenter,
				rotation: [0, 0, 0, 1]
			}) - 1;

		const trAcc = w.accessor(c.transTrack, 'VEC3', GLTF_FLOAT);
		const rtAcc = w.accessor(c.rotTrack, 'VEC4', GLTF_FLOAT);

		const trSampler = samplers.push({ input: timeAcc, output: trAcc, interpolation: 'LINEAR' }) - 1;
		const rtSampler = samplers.push({ input: timeAcc, output: rtAcc, interpolation: 'LINEAR' }) - 1;

		channels.push({ sampler: trSampler, target: { node: nodeIdx, path: 'translation' } });
		channels.push({ sampler: rtSampler, target: { node: nodeIdx, path: 'rotation' } });
	});

	const binBytes = w.bytes();
	const clipName = 'shatter';
	const gltfJson: Record<string, unknown> = {
		asset: { version: '2.0', generator: `Clayform ${VERSION}` },
		scene: 0,
		scenes: [{ name: `${build.source.name}_Shatter`, nodes: nodes.map((_, i) => i) }],
		nodes,
		meshes,
		materials: [
			{
				name: 'DebrisMaterial',
				pbrMetallicRoughness: { metallicFactor: 0.08, roughnessFactor: 0.72 }
			}
		],
		animations: [{ name: clipName, samplers, channels }],
		accessors: w.accessors,
		bufferViews: w.views,
		buffers: [{ byteLength: binBytes.byteLength }]
	};

	return {
		glb: packGlb(gltfJson, binBytes),
		chunkCount: simChunks.length,
		frames,
		duration,
		clipName
	};
}

/** Generate Godot 4 `AnimationTree` GDScript or Unity `Animator` C# state-machine wiring for all clips on a scene. */
export function exportStateMachine(
	scene: Scene,
	engine: 'godot' | 'unity' = 'godot'
): { filename: string; code: string } {
	const clips = (scene.clips ?? []).map((c) => c.id);
	const idle = clips.find((c) => c.includes('idle')) ?? clips[0] ?? 'idle';
	const walk = clips.find((c) => c.includes('walk')) ?? idle;
	const run = clips.find((c) => c.includes('run')) ?? walk;
	const attack = clips.find((c) => c.includes('mix') || c.includes('attack')) ?? '';
	const slug = (scene.name || 'Character').replace(/[^a-zA-Z0-9]/g, '') || 'Character';

	if (engine === 'godot') {
		return {
			filename: `${slug.toLowerCase()}_anim_state_machine.gd`,
			code: `extends Node
class_name ${slug}AnimStateMachine
## Generated by Clayform v${VERSION} — wires AnimationPlayer clips (${clips.join(', ') || 'idle'}) into a clean state controller.

@export var animation_player: AnimationPlayer
var current_state: StringName = &"${idle}"

func transition_to(next_state: StringName, blend_time: float = 0.16) -> void:
	if not animation_player or current_state == next_state:
		return
	if animation_player.has_animation(next_state):
		current_state = next_state
		animation_player.play(next_state, blend_time)

func update_locomotion(horizontal_speed: float, is_attacking: bool = false) -> void:
${attack ? `\tif is_attacking:\n\t\ttransition_to(&"${attack}", 0.10)\n\t\treturn\n` : ''}	if horizontal_speed > 3.2:
		transition_to(&"${run}", 0.15)
	elif horizontal_speed > 0.15:
		transition_to(&"${walk}", 0.18)
	else:
		transition_to(&"${idle}", 0.22)
`
		};
	}

	return {
		filename: `${slug}AnimStateMachine.cs`,
		code: `using UnityEngine;

/// <summary>
/// Generated by Clayform v${VERSION} — cross-fades glTF Animator states (${clips.join(', ') || 'idle'}).
/// </summary>
public class ${slug}AnimStateMachine : MonoBehaviour
{
    public Animator animator;
    private string _currentState = "${idle}";

    public void TransitionTo(string stateName, float crossFadeSeconds = 0.16f)
    {
        if (animator == null || _currentState == stateName) return;
        _currentState = stateName;
        animator.CrossFadeInFixedTime(stateName, crossFadeSeconds);
    }

    public void UpdateLocomotion(float horizontalSpeed, bool isAttacking = false)
    {
${attack ? `        if (isAttacking) { TransitionTo("${attack}", 0.10f); return; }\n` : ''}        if (horizontalSpeed > 3.2f) TransitionTo("${run}", 0.15f);
        else if (horizontalSpeed > 0.15f) TransitionTo("${walk}", 0.18f);
        else TransitionTo("${idle}", 0.22f);
    }
}
`
	};
}
