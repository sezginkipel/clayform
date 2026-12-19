/**
 * Zero-Cost Procedural Game & 3D Web Audio SFX Synthesizer + Animation Cue Sheet Baker
 * (`synthesizeSfx`, `bakeClipAudioCueSheet`, `SFX_PRESETS`).
 *
 * AI coding agents can generate rigged 3D characters, animations, chests, and interactive
 * 3D web heroes with Clayform — but previously shipped silent prefabs because LLMs cannot
 * synthesize `.wav` files directly.
 *
 * This module synthesizes crisp 44.1 kHz 16-bit PCM RIFF `.wav` sound effects using physical
 * modal synthesis, FM metallic transients, filtered noise bursts, and Doppler sweeps —
 * AND inspects Clayform animation clips (`walk`, `run`, `attack`, `jump`, `die`) to emit
 * frame-accurate engine audio cue scripts for Godot 4, Unity, and WebAudio!
 *
 * Pure isomorphic TypeScript — zero `node:*` imports, zero external dependencies.
 */

import type { Scene } from './core/schema.js';
import { VERSION } from './version.js';

export type SfxPresetId =
	| 'footstep_stone'
	| 'footstep_grass'
	| 'footstep_metal'
	| 'sword_swing'
	| 'sword_hit_armor'
	| 'chest_open'
	| 'voronoi_shatter'
	| 'laser_blast'
	| 'jump_whoosh'
	| 'coin_pickup'
	| 'ui_hover_chime'
	| 'ambient_dungeon_drone';

export interface SfxPresetMeta {
	id: SfxPresetId;
	title: string;
	category: 'locomotion' | 'combat' | 'interaction' | 'destruction' | 'web_ui' | 'ambience';
	defaultDuration: number;
	description: string;
}

export interface SynthesizeSfxOptions {
	duration?: number;
	sampleRate?: number;
	/** Pitch multiplier (0.5 .. 2.0, default 1.0). */
	pitch?: number;
	/** Deterministic seed for subtle organic variation across footsteps/impacts (default 42). */
	seed?: number;
	/** Master peak gain 0..1 (default 0.88). */
	gain?: number;
}

export interface SynthesizedSfx {
	preset: SfxPresetId;
	wav: Uint8Array;
	sampleRate: number;
	duration: number;
	samples: number;
	peakAmplitude: number;
	/** 96 normalized envelope buckets (0..1) for instant UI waveform rendering. */
	waveformEnvelope: number[];
}

export interface ClipAudioCue {
	clipId: string;
	timeSec: number;
	normalizedTime: number;
	event: string;
	preset: SfxPresetId;
	wavFilename: string;
}

export interface ClipAudioCueSheet {
	cues: ClipAudioCue[];
	wavFiles: { filename: string; preset: SfxPresetId; wav: Uint8Array; duration: number }[];
	godotScript: string;
	unityScript: string;
	webAudioJs: string;
}

export const SFX_PRESETS: Record<SfxPresetId, SfxPresetMeta> = {
	footstep_stone: {
		id: 'footstep_stone',
		title: 'Footstep — Dungeon Stone',
		category: 'locomotion',
		defaultDuration: 0.22,
		description: 'Crisp boot-heel transient with low stone floor modal thud.'
	},
	footstep_grass: {
		id: 'footstep_grass',
		title: 'Footstep — Forest Grass',
		category: 'locomotion',
		defaultDuration: 0.24,
		description: 'Soft dual-envelope high-frequency foliage brush.'
	},
	footstep_metal: {
		id: 'footstep_metal',
		title: 'Footstep — Sci-Fi Grate',
		category: 'locomotion',
		defaultDuration: 0.28,
		description: 'Inharmonic metallic catwalk ring + boot impact.'
	},
	sword_swing: {
		id: 'sword_swing',
		title: 'Melee Weapon Whoosh',
		category: 'combat',
		defaultDuration: 0.34,
		description: 'Doppler resonant bandpass air sweep for sword or staff swings.'
	},
	sword_hit_armor: {
		id: 'sword_hit_armor',
		title: 'Blade Impact on Plate Armor',
		category: 'combat',
		defaultDuration: 0.45,
		description: 'Sharp FM steel clash with shimmering modal overtones.'
	},
	chest_open: {
		id: 'chest_open',
		title: 'Treasure Chest Latch & Triad',
		category: 'interaction',
		defaultDuration: 0.85,
		description: 'Mechanical iron latch click followed by a warm 3-note discovery chime.'
	},
	voronoi_shatter: {
		id: 'voronoi_shatter',
		title: 'Voronoi Debris Shatter',
		category: 'destruction',
		defaultDuration: 0.95,
		description: 'Initial fracture crack + 7 staggered bouncing stone/crate shard impacts.'
	},
	laser_blast: {
		id: 'laser_blast',
		title: 'Sci-Fi Plasma / Laser Shot',
		category: 'combat',
		defaultDuration: 0.36,
		description: 'Fast exponential FM pitch-drop blaster pulse.'
	},
	jump_whoosh: {
		id: 'jump_whoosh',
		title: 'Character Jump Launch',
		category: 'locomotion',
		defaultDuration: 0.32,
		description: 'Upward pitch glide with subtle cloth rustle.'
	},
	coin_pickup: {
		id: 'coin_pickup',
		title: 'Loot / Coin Pickup Chime',
		category: 'interaction',
		defaultDuration: 0.42,
		description: 'Crisp two-note B5 -> E6 bell harmonic.'
	},
	ui_hover_chime: {
		id: 'ui_hover_chime',
		title: '3D Web Hero Micro-Chime',
		category: 'web_ui',
		defaultDuration: 0.26,
		description: 'Subtle glass/studio harmonic tactile click for interactive 3D website hotspots.'
	},
	ambient_dungeon_drone: {
		id: 'ambient_dungeon_drone',
		title: 'Atmospheric Sub-Harmonic Drone',
		category: 'ambience',
		defaultDuration: 2.0,
		description: 'Smoothly faded dark Fifth drone (D2 + A2) with slow air movement.'
	}
};

function mulberry32(seed: number): () => number {
	let a = seed | 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Encode mono Float32 PCM (-1..1) into a standard 16-bit RIFF WAVE byte buffer. */
export function encodeWavPcm16(pcm: Float32Array, sampleRate: number): Uint8Array {
	const numSamples = pcm.length;
	const dataBytes = numSamples * 2;
	const buf = new ArrayBuffer(44 + dataBytes);
	const dv = new DataView(buf);
	const u8 = new Uint8Array(buf);

	const writeAscii = (offset: number, s: string) => {
		for (let i = 0; i < s.length; i++) u8[offset + i] = s.charCodeAt(i);
	};

	writeAscii(0, 'RIFF');
	dv.setUint32(4, 36 + dataBytes, true);
	writeAscii(8, 'WAVE');
	writeAscii(12, 'fmt ');
	dv.setUint32(16, 16, true); // PCM chunk size
	dv.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
	dv.setUint16(22, 1, true); // NumChannels = 1 (Mono)
	dv.setUint32(24, sampleRate, true);
	dv.setUint32(28, sampleRate * 2, true); // ByteRate
	dv.setUint16(32, 2, true); // BlockAlign
	dv.setUint16(34, 16, true); // BitsPerSample
	writeAscii(36, 'data');
	dv.setUint32(40, dataBytes, true);

	let off = 44;
	for (let i = 0; i < numSamples; i++) {
		const clamped = Math.max(-1, Math.min(1, pcm[i]));
		const s16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
		dv.setInt16(off, s16, true);
		off += 2;
	}
	return u8;
}

/**
 * Synthesize a deterministic 16-bit `.wav` sound effect from one of 12 physics-inspired presets.
 */
export function synthesizeSfx(preset: SfxPresetId, opts: SynthesizeSfxOptions = {}): SynthesizedSfx {
	const meta = SFX_PRESETS[preset] ?? SFX_PRESETS.footstep_stone;
	const sampleRate = Math.max(8000, Math.min(48000, Math.round(opts.sampleRate ?? 44100)));
	const duration = Math.max(0.08, Math.min(6.0, opts.duration ?? meta.defaultDuration));
	const pitch = Math.max(0.4, Math.min(2.5, opts.pitch ?? 1.0));
	const gain = Math.max(0.05, Math.min(1.0, opts.gain ?? 0.88));
	const rng = mulberry32(opts.seed ?? 42);
	const jitter = 0.96 + rng() * 0.08;
	const pMul = pitch * jitter;

	const N = Math.max(64, Math.round(duration * sampleRate));
	const pcm = new Float32Array(N);

	// State variables for simple SVF bandpass/lowpass filtering
	let lp = 0;
	let bp = 0;

	for (let i = 0; i < N; i++) {
		const t = i / sampleRate;
		const u = i / N;
		const white = rng() * 2 - 1;
		let s = 0;

		switch (preset) {
			case 'footstep_stone': {
				const thud = Math.sin(2 * Math.PI * 95 * pMul * t * Math.exp(-t * 14)) * Math.exp(-t * 28);
				const click = white * Math.exp(-t * 95);
				lp += 0.22 * (white - lp);
				const grit = (white - lp) * Math.exp(-t * 42) * 0.55;
				s = thud * 0.85 + click * 0.55 + grit;
				break;
			}
			case 'footstep_grass': {
				const env1 = Math.sin(Math.min(1, t / 0.07) * Math.PI) * Math.exp(-t * 14);
				const env2 = t > 0.06 ? Math.exp(-(t - 0.06) * 22) * 0.6 : 0;
				lp += 0.14 * (white - lp);
				const hp = white - lp;
				s = hp * (env1 + env2);
				break;
			}
			case 'footstep_metal': {
				const modes = [420, 685, 1140, 1790];
				let ring = 0;
				for (let m = 0; m < modes.length; m++) {
					ring += Math.sin(2 * Math.PI * modes[m] * pMul * t) * Math.exp(-t * (16 + m * 7)) * (0.4 / (m + 1));
				}
				const impact = white * Math.exp(-t * 80) * 0.6;
				s = ring + impact;
				break;
			}
			case 'sword_swing': {
				// Resonant state-variable bandpass sweep (280 Hz -> 1400 Hz -> 360 Hz)
				const sweepHz = (260 + Math.sin(Math.pow(u, 0.75) * Math.PI) * 1250) * pMul;
				const f = Math.min(0.75, (2 * Math.sin((Math.PI * sweepHz) / sampleRate)));
				const q = 0.24;
				lp = lp + f * bp;
				const hp = white - lp - q * bp;
				bp = f * hp + bp;
				const env = Math.sin(u * Math.PI) * Math.exp(-t * 2.4);
				s = bp * env * 1.6;
				break;
			}
			case 'sword_hit_armor': {
				const mod = Math.sin(2 * Math.PI * 1340 * pMul * t) * Math.exp(-t * 22) * 4.5;
				const clang =
					Math.sin(2 * Math.PI * 580 * pMul * t + mod) * Math.exp(-t * 11) * 0.55 +
					Math.sin(2 * Math.PI * 930 * pMul * t + mod * 0.6) * Math.exp(-t * 15) * 0.35 +
					Math.sin(2 * Math.PI * 2180 * pMul * t) * Math.exp(-t * 26) * 0.25;
				const burst = white * Math.exp(-t * 110) * 0.75;
				s = clang + burst;
				break;
			}
			case 'chest_open': {
				// 0..0.14s iron latch + creak; 0.16s+ C5 - E5 - G5 chime triad
				if (t < 0.15) {
					const click = white * Math.exp(-t * 90) * 0.6;
					const creak = Math.sin(2 * Math.PI * (190 + 60 * Math.sin(t * 75)) * pMul * t) * Math.exp(-t * 14) * 0.45;
					s = click + creak;
				} else {
					const notes = [523.25, 659.25, 783.99];
					const starts = [0.15, 0.26, 0.37];
					for (let n = 0; n < 3; n++) {
						const dt = t - starts[n];
						if (dt >= 0) {
							s +=
								(Math.sin(2 * Math.PI * notes[n] * pMul * dt) +
									0.3 * Math.sin(2 * Math.PI * notes[n] * 2 * pMul * dt)) *
								Math.exp(-dt * 5.2) *
								0.38;
						}
					}
				}
				break;
			}
			case 'voronoi_shatter': {
				// Primary blast crack at t=0 + 7 staggered bouncing shard impacts
				s = (white * Math.exp(-t * 35) + Math.sin(2 * Math.PI * 82 * pMul * t) * Math.exp(-t * 14)) * 0.85;
				const shardOffsets = [0.06, 0.13, 0.21, 0.29, 0.41, 0.54, 0.71];
				for (let k = 0; k < shardOffsets.length; k++) {
					const dt = t - shardOffsets[k];
					if (dt >= 0 && dt < 0.18) {
						const freq = (320 + k * 145) * pMul;
						const amp = 0.45 * Math.pow(0.84, k);
						s += (Math.sin(2 * Math.PI * freq * dt) * Math.exp(-dt * 38) + white * Math.exp(-dt * 95) * 0.5) * amp;
					}
				}
				break;
			}
			case 'laser_blast': {
				// Integrated exponential frequency drop: f(t) = f0 * exp(-k*t) -> phase = 2*pi*(f0/k)*(1 - exp(-k*t))
				const f0 = 1480 * pMul;
				const k = 11.5;
				const phase = 2 * Math.PI * (f0 / k) * (1 - Math.exp(-k * t));
				const sub = Math.sin(phase * 0.5) * 0.35;
				const main = Math.tanh(Math.sin(phase) * 1.9) * 0.75;
				s = (main + sub) * Math.exp(-t * 6.5);
				break;
			}
			case 'jump_whoosh': {
				const phase = 2 * Math.PI * (140 * t + 360 * t * t) * pMul;
				lp += 0.18 * (white - lp);
				s = Math.sin(phase) * Math.sin(u * Math.PI) * 0.55 + lp * Math.sin(u * Math.PI) * 0.45;
				break;
			}
			case 'coin_pickup': {
				const n1 = Math.sin(2 * Math.PI * 987.77 * pMul * t) * Math.exp(-t * 14) * 0.6;
				const dt2 = t - 0.075;
				const n2 =
					dt2 >= 0
						? (Math.sin(2 * Math.PI * 1318.51 * pMul * dt2) +
								0.25 * Math.sin(2 * Math.PI * 2637.02 * pMul * dt2)) *
							Math.exp(-dt2 * 7.5) *
							0.75
						: 0;
				s = n1 + n2;
				break;
			}
			case 'ui_hover_chime': {
				const f = 1046.5 * pMul;
				s =
					(Math.sin(2 * Math.PI * f * t) * 0.65 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.25) *
					Math.exp(-t * 16);
				break;
			}
			case 'ambient_dungeon_drone': {
				const fade = Math.min(1, t / 0.18) * Math.min(1, (duration - t) / 0.22);
				const lfo = 0.85 + 0.15 * Math.sin(2 * Math.PI * 0.8 * t);
				lp += 0.03 * (white - lp);
				const d2 = Math.sin(2 * Math.PI * 73.42 * pMul * t) * 0.48;
				const a2 = Math.sin(2 * Math.PI * 110.0 * pMul * t) * 0.32;
				const d3 = Math.sin(2 * Math.PI * 146.83 * pMul * t + Math.sin(2 * Math.PI * 1.5 * t) * 0.4) * 0.18;
				s = (d2 + a2 + d3 + lp * 0.35) * lfo * fade;
				break;
			}
		}

		// Anti-click 3ms micro-fade at boundaries
		const edgeFade = Math.min(1, i / (0.003 * sampleRate), (N - 1 - i) / (0.004 * sampleRate));
		pcm[i] = s * edgeFade;
	}

	// Normalize to target master gain
	let maxAbs = 0;
	for (let i = 0; i < N; i++) {
		const a = Math.abs(pcm[i]);
		if (a > maxAbs) maxAbs = a;
	}
	const normScale = maxAbs > 1e-5 ? gain / maxAbs : 1;
	for (let i = 0; i < N; i++) {
		pcm[i] *= normScale;
	}

	// Compute 96-bucket peak envelope for UI visualization
	const buckets = 96;
	const waveformEnvelope: number[] = [];
	const step = Math.max(1, Math.floor(N / buckets));
	for (let b = 0; b < buckets; b++) {
		const start = b * step;
		const end = Math.min(N, start + step);
		let peak = 0;
		for (let i = start; i < end; i++) {
			const a = Math.abs(pcm[i]);
			if (a > peak) peak = a;
		}
		waveformEnvelope.push(Number(peak.toFixed(3)));
	}

	return {
		preset,
		wav: encodeWavPcm16(pcm, sampleRate),
		sampleRate,
		duration: Number((N / sampleRate).toFixed(3)),
		samples: N,
		peakAmplitude: Number((maxAbs > 1e-5 ? gain : 0).toFixed(3)),
		waveformEnvelope
	};
}

/**
 * Inspect all animation clips on a `clayform/1` `Scene` and bake a frame-accurate `.wav`
 * audio cue sheet + Godot 4 / Unity / WebAudio event triggers.
 */
export function bakeClipAudioCueSheet(
	scene: Scene,
	opts: { surface?: 'stone' | 'grass' | 'metal'; seed?: number } = {}
): ClipAudioCueSheet {
	const surface = opts.surface ?? 'stone';
	const stepPreset: SfxPresetId =
		surface === 'grass' ? 'footstep_grass' : surface === 'metal' ? 'footstep_metal' : 'footstep_stone';

	const clips = scene.clips?.length
		? scene.clips
		: [
				{ id: 'walk', type: 'walk' as const, duration: 1.0 },
				{ id: 'attack', type: 'attack' as const, duration: 0.8 }
			];

	const cues: ClipAudioCue[] = [];
	const neededPresets = new Set<SfxPresetId>();

	for (const clip of clips) {
		const dur = clip.duration ?? (clip.type === 'run' ? 0.68 : clip.type === 'walk' ? 1.0 : 0.85);
		const kind = clip.type;
		const idLow = clip.id.toLowerCase();

		if (kind === 'walk' || kind === 'run' || idLow.includes('walk') || idLow.includes('run')) {
			neededPresets.add(stepPreset);
			cues.push(
				{
					clipId: clip.id,
					normalizedTime: 0.25,
					timeSec: Number((dur * 0.25).toFixed(3)),
					event: 'foot_plant_left',
					preset: stepPreset,
					wavFilename: `${stepPreset}.wav`
				},
				{
					clipId: clip.id,
					normalizedTime: 0.75,
					timeSec: Number((dur * 0.75).toFixed(3)),
					event: 'foot_plant_right',
					preset: stepPreset,
					wavFilename: `${stepPreset}.wav`
				}
			);
		}
		if (kind === 'attack' || idLow.includes('attack') || idLow.includes('mix')) {
			neededPresets.add('sword_swing');
			neededPresets.add('sword_hit_armor');
			cues.push(
				{
					clipId: clip.id,
					normalizedTime: 0.22,
					timeSec: Number((dur * 0.22).toFixed(3)),
					event: 'weapon_swing',
					preset: 'sword_swing',
					wavFilename: 'sword_swing.wav'
				},
				{
					clipId: clip.id,
					normalizedTime: 0.48,
					timeSec: Number((dur * 0.48).toFixed(3)),
					event: 'weapon_strike_apex',
					preset: 'sword_hit_armor',
					wavFilename: 'sword_hit_armor.wav'
				}
			);
		}
		if (kind === 'jump' || kind === 'hop') {
			neededPresets.add('jump_whoosh');
			neededPresets.add(stepPreset);
			cues.push(
				{
					clipId: clip.id,
					normalizedTime: 0.08,
					timeSec: Number((dur * 0.08).toFixed(3)),
					event: 'jump_takeoff',
					preset: 'jump_whoosh',
					wavFilename: 'jump_whoosh.wav'
				},
				{
					clipId: clip.id,
					normalizedTime: 0.88,
					timeSec: Number((dur * 0.88).toFixed(3)),
					event: 'jump_land',
					preset: stepPreset,
					wavFilename: `${stepPreset}.wav`
				}
			);
		}
		if (kind === 'die') {
			neededPresets.add('voronoi_shatter');
			cues.push({
				clipId: clip.id,
				normalizedTime: 0.62,
				timeSec: Number((dur * 0.62).toFixed(3)),
				event: 'collapse_impact',
				preset: 'voronoi_shatter',
				wavFilename: 'voronoi_shatter.wav'
			});
		}
	}

	if (neededPresets.size === 0) {
		neededPresets.add('ui_hover_chime');
		cues.push({
			clipId: clips[0]?.id ?? 'idle',
			normalizedTime: 0,
			timeSec: 0,
			event: 'interact',
			preset: 'ui_hover_chime',
			wavFilename: 'ui_hover_chime.wav'
		});
	}

	const wavFiles = [...neededPresets].map((preset, idx) => {
		const sfx = synthesizeSfx(preset, { seed: (opts.seed ?? 42) + idx * 17 });
		return {
			filename: `${preset}.wav`,
			preset,
			wav: sfx.wav,
			duration: sfx.duration
		};
	});

	const slug = (scene.name || 'Actor').replace(/[^a-zA-Z0-9]/g, '') || 'Actor';
	const godotScript = `extends AudioStreamPlayer3D
class_name ${slug}AudioCues
## Generated by Clayform v${VERSION} — plays frame-synced 3D spatial .wav cues alongside AnimationPlayer clips.

const STREAMS := {
${wavFiles.map((w) => `\t"${w.preset}": preload("res://sfx/${w.filename}")`).join(',\n')}
}

func play_cue(preset_id: String, pitch_jitter: float = 0.06) -> void:
	if not STREAMS.has(preset_id):
		return
	stream = STREAMS[preset_id]
	pitch_scale = randf_range(1.0 - pitch_jitter, 1.0 + pitch_jitter)
	play()
`;

	const unityScript = `using UnityEngine;

/// <summary>
/// Generated by Clayform v${VERSION} — attach to character root and trigger via AnimationEvents (${cues.map((c) => `${c.clipId}@${c.timeSec}s`).join(', ')}).
/// </summary>
[RequireComponent(typeof(AudioSource))]
public class ${slug}AudioCues : MonoBehaviour
{
    public AudioSource source;
${wavFiles.map((w) => `    public AudioClip ${w.preset};`).join('\n')}

    public void PlayCue(string presetId)
    {
        if (source == null) source = GetComponent<AudioSource>();
        source.pitch = Random.Range(0.94f, 1.06f);
        switch (presetId)
        {
${wavFiles.map((w) => `            case "${w.preset}": if (${w.preset} != null) source.PlayOneShot(${w.preset}); break;`).join('\n')}
        }
    }
}
`;

	const webAudioJs = `// Generated by Clayform v${VERSION} — zero-dependency WebAudio cue player
export const CLAYFORM_AUDIO_CUES = ${JSON.stringify(cues, null, 2)};
`;

	return {
		cues,
		wavFiles,
		godotScript,
		unityScript,
		webAudioJs
	};
}
