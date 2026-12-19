/**
 * 1-Call Closed-Loop Autonomous 3D Asset Director (`autopilotAsset`).
 *
 * Condenses a 6-step AI agent loop (`quick_create` -> `equip_character` -> `mix_animations`
 * -> iterative `inspect` + `auto_fix` -> `simplifyBuild` -> `export_prefab` / `export_web` /
 * `export_usdz` / `bake_sfx` + 4-panel visual proof card) into a single deterministic,
 * self-verifying pipeline.
 *
 * Pure isomorphic TypeScript — zero `node:*` imports (runs in Node, Browser & Edge Workers).
 */

import { mixLayeredClip } from './anim/nla-physics.js';
import { equipCharacter, type BodyBuildPreset, type EquipmentItemId } from './character-kit.js';
import { buildScene } from './core/build.js';
import { applyOps } from './core/ops.js';
import { parseScene, type Scene } from './core/schema.js';
import { simplifyBuild } from './core/simplify.js';
import { critique, extractFixes } from './critic/critics.js';
import { exportGlb } from './export/gltf.js';
import { exportPrefab } from './export/prefab.js';
import { exportBlenderScript, exportUsdz } from './export/usdz-blender.js';
import { exportWebComponent, type WebInteractionPreset } from './export/web.js';
import { quickCreate } from './quick.js';
import { bakeClipAudioCueSheet } from './sfx.js';
import { renderViralShowcase } from './showcase-card.js';
import { getTemplate } from './templates/index.js';

export type AutopilotTarget =
	| 'godot'
	| 'unity'
	| 'svelte'
	| 'react'
	| 'r3f'
	| 'threlte'
	| 'html'
	| 'usdz'
	| 'blender'
	| 'glb';

export interface AutopilotOptions {
	prompt?: string;
	template?: string;
	scene?: Scene;
	name?: string;
	slug?: string;
	target?: AutopilotTarget;
	equip?: EquipmentItemId[];
	bodyBuild?: BodyBuildPreset;
	accentColor?: string;
	/** Automatically layer `run` + `attack` into an NLA combat locomotion clip when character has legs/arms. */
	mixLocomotionAttack?: boolean;
	/** Maximum iterative self-healing critic passes (default 3). */
	maxHealPasses?: number;
	/** Target simplified triangle budget (default 4500). */
	maxTriangles?: number;
	/** Web interaction preset when target is svelte/react/r3f/threlte/html (default 'cursor-follow'). */
	webInteraction?: WebInteractionPreset;
	/** Synthesize matched 16-bit `.wav` audio cues + engine audio script (default false). */
	includeSfx?: boolean;
	/** Render the 1200x675 4-panel visual proof card PNG (default true). */
	renderProofCard?: boolean;
}

export interface AutopilotFile {
	filename: string;
	content: string | Uint8Array;
	mime: string;
}

export interface AutopilotAudit {
	target: AutopilotTarget;
	slug: string;
	healPassesRun: number;
	healedOpsApplied: number;
	initialErrors: number;
	initialWarnings: number;
	finalErrors: number;
	finalWarnings: number;
	triangles: number;
	vertices: number;
	clips: string[];
	sockets: string[];
	equippedItems: EquipmentItemId[];
	sfxCuesGenerated: number;
}

export interface AutopilotResult {
	scene: Scene;
	audit: AutopilotAudit;
	files: AutopilotFile[];
	proofCardPng?: Uint8Array;
	summary: string;
}

/**
 * Execute the full closed-loop Clayform creation, equipment, self-healing critic loop,
 * triangle-budget simplification, multi-engine/web/AR/Blender export, and audio cue synthesis.
 */
export async function autopilotAsset(opts: AutopilotOptions): Promise<AutopilotResult> {
	const target: AutopilotTarget = opts.target ?? 'glb';

	// 1. Acquire initial semantic clayform/1 scene
	let working: Scene;
	if (opts.scene) {
		const parsed = parseScene(opts.scene);
		if (!parsed.ok) throw new Error(`Invalid input scene: ${parsed.error}`);
		working = parsed.scene;
	} else if (opts.template) {
		const tpl = getTemplate(opts.template);
		if (!tpl) throw new Error(`Unknown template "${opts.template}"`);
		working = JSON.parse(JSON.stringify(tpl.scene));
	} else if (opts.prompt && opts.prompt.trim().length > 0) {
		working = quickCreate(opts.prompt.trim(), { name: opts.name }).scene;
	} else {
		working = JSON.parse(JSON.stringify(getTemplate('knight')!.scene));
	}

	if (opts.name) working.name = opts.name;

	// 2. Optional modular character equipment & proportion kitbashing
	let sockets: string[] = [];
	const equippedItems: EquipmentItemId[] = [];
	if ((opts.equip && opts.equip.length > 0) || (opts.bodyBuild && opts.bodyBuild !== 'balanced')) {
		const eq = equipCharacter(working, {
			items: opts.equip,
			bodyBuild: opts.bodyBuild,
			accentColor: opts.accentColor
		});
		working = eq.scene;
		sockets = eq.sockets;
		for (const item of eq.equipped) equippedItems.push(item.itemId);
	}

	// 3. Optional NLA locomotion + attack clip mix
	if (opts.mixLocomotionAttack) {
		const hasLimbs = working.parts.some((p) => p.role === 'leg' || p.role === 'arm' || /leg|arm/i.test(p.id));
		if (hasLimbs) {
			working = mixLayeredClip(working, {
				id: 'run_attack',
				baseClip: 'run',
				upperClip: 'attack',
				upperWeight: 0.9
			}).scene;
		}
	}

	// 4. Closed-loop self-healing critic passes
	const maxPasses = Math.max(0, Math.min(5, opts.maxHealPasses ?? 3));
	let initialErrors = 0;
	let initialWarnings = 0;
	let finalErrors = 0;
	let finalWarnings = 0;
	let healPassesRun = 0;
	let healedOpsApplied = 0;

	for (let pass = 0; pass <= maxPasses; pass++) {
		const checkBuild = buildScene(working, { resolution: 44, ao: false });
		const report = critique(checkBuild);
		const errs = report.issues.filter((i) => i.severity === 'error').length;
		const warns = report.issues.filter((i) => i.severity === 'warn').length;
		if (pass === 0) {
			initialErrors = errs;
			initialWarnings = warns;
		}
		finalErrors = errs;
		finalWarnings = warns;

		if (pass === maxPasses || (errs === 0 && warns === 0)) break;
		const fixes = extractFixes(report);
		if (fixes.length === 0) break;

		const applied = applyOps(working, fixes);
		if (!applied.ok) break;
		working = applied.scene;
		healPassesRun++;
		healedOpsApplied += fixes.length;
	}

	// 5. Final production build & triangle budget simplification
	const maxTriangles = Math.max(300, opts.maxTriangles ?? 4500);
	const rawBuild = buildScene(working, { resolution: working.settings?.resolution ?? 56 });
	const prodBuild = await simplifyBuild(rawBuild, { triangles: maxTriangles });

	const slug =
		(opts.slug ?? working.name ?? 'asset')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '_')
			.replace(/^_|_$/g, '') || 'asset';

	const files: AutopilotFile[] = [
		{
			filename: `${slug}.clay.json`,
			content: JSON.stringify(working, null, 2) + '\n',
			mime: 'application/json'
		}
	];

	// 6. Target-specific production export
	if (target === 'godot' || target === 'unity') {
		const prefab = exportPrefab(prodBuild, { engine: target, slug });
		sockets = prefab.sockets.length ? prefab.sockets : sockets;
		for (const f of prefab.files) {
			files.push({
				filename: f.filename,
				content: f.content,
				mime: typeof f.content === 'string' ? 'text/plain;charset=utf-8' : 'model/gltf-binary'
			});
		}
	} else if (target === 'svelte' || target === 'react' || target === 'r3f' || target === 'threlte' || target === 'html') {
		const web = exportWebComponent(prodBuild, {
			format: target,
			interaction: opts.webInteraction ?? 'cursor-follow'
		});
		const extMap: Record<string, string> = {
			svelte: '.svelte',
			threlte: '.threlte.svelte',
			react: '.tsx',
			r3f: '.r3f.tsx',
			html: '.html'
		};
		const pascal = slug.replace(/(^|_)([a-z])/g, (_, __, c: string) => c.toUpperCase());
		files.push({
			filename: target === 'html' ? `${slug}-hero.html` : `${pascal}Hero${extMap[target]}`,
			content: web.code,
			mime: target === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'
		});
	} else if (target === 'usdz') {
		const usdz = exportUsdz(prodBuild, { sceneName: working.name });
		const glb = exportGlb(prodBuild, { rig: true }).glb;
		files.push(
			{ filename: `${slug}.usdz`, content: usdz, mime: 'model/vnd.usdz+zip' },
			{ filename: `${slug}.glb`, content: glb, mime: 'model/gltf-binary' }
		);
	} else if (target === 'blender') {
		const py = exportBlenderScript(working, { collectionName: working.name });
		const glb = exportGlb(prodBuild, { rig: true }).glb;
		files.push(
			{ filename: `${slug}.blender.py`, content: py, mime: 'text/x-python;charset=utf-8' },
			{ filename: `${slug}.glb`, content: glb, mime: 'model/gltf-binary' }
		);
	} else {
		const glb = exportGlb(prodBuild, { rig: true, collision: 'hull', naming: 'godot' });
		files.push({ filename: `${slug}.glb`, content: glb.glb, mime: 'model/gltf-binary' });
	}

	// 7. Optional procedural 16-bit WAV audio cues synced to clips
	let sfxCuesGenerated = 0;
	if (opts.includeSfx) {
		const cueSheet = bakeClipAudioCueSheet(working);
		sfxCuesGenerated = cueSheet.cues.length;
		for (const w of cueSheet.wavFiles) {
			files.push({
				filename: `sfx/${w.filename}`,
				content: w.wav,
				mime: 'audio/wav'
			});
		}
		if (target === 'unity') {
			files.push({ filename: `${slug}_audio_cues.cs`, content: cueSheet.unityScript, mime: 'text/plain;charset=utf-8' });
		} else if (target === 'godot' || target === 'glb') {
			files.push({ filename: `${slug}_audio_cues.gd`, content: cueSheet.godotScript, mime: 'text/plain;charset=utf-8' });
		} else {
			files.push({ filename: `${slug}_audio_cues.js`, content: cueSheet.webAudioJs, mime: 'text/javascript;charset=utf-8' });
		}
	}

	// 8. Optional 4-panel visual proof card
	let proofCardPng: Uint8Array | undefined;
	if (opts.renderProofCard !== false) {
		proofCardPng = renderViralShowcase(working, {
			title: working.name,
			promptLabel: opts.prompt ?? `${target.toUpperCase()} autopilot build`,
			resolution: 40
		}).png;
		files.push({
			filename: `${slug}_proof.png`,
			content: proofCardPng,
			mime: 'image/png'
		});
	}

	const clips = (working.clips ?? []).map((c) => c.id);
	if (sockets.length === 0) {
		sockets = prodBuild.compiled.prims.filter((pr) => pr.part.socket).map((pr) => `SOCKET_${pr.part.socket}`);
	}

	const audit: AutopilotAudit = {
		target,
		slug,
		healPassesRun,
		healedOpsApplied,
		initialErrors,
		initialWarnings,
		finalErrors,
		finalWarnings,
		triangles: prodBuild.stats.triangles,
		vertices: prodBuild.stats.vertices,
		clips,
		sockets: [...new Set(sockets)],
		equippedItems,
		sfxCuesGenerated
	};

	const summary =
		`Autopilot "${working.name}" -> ${target.toUpperCase()} (${files.length} files: ${files.map((f) => f.filename).join(', ')})\n` +
		`  Geometry : ${audit.triangles.toLocaleString('en')} tris · ${audit.vertices.toLocaleString('en')} verts\n` +
		`  Critics  : ${initialErrors}E/${initialWarnings}W -> ${finalErrors}E/${finalWarnings}W (${healedOpsApplied} auto-healed ops across ${healPassesRun} pass(es))\n` +
		`  Rig/Audio: clips [${clips.join(', ') || 'static'}] · sockets [${audit.sockets.join(', ') || 'none'}] · ${sfxCuesGenerated} audio cue(s)`;

	return {
		scene: working,
		audit,
		files,
		proofCardPng,
		summary
	};
}
