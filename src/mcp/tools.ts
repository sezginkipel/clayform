/**
 * Tool handlers shared by the MCP server (and usable programmatically).
 * Each returns MCP content blocks: text for facts, PNG images for eyes.
 */

import type { SkeletonNaming } from '../anim/humanoid.js';
import { expressionReport } from '../anim/morph.js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { buildRig, critiqueClip, sampleClip } from '../anim/rig.js';
import { extractGlbClips, parseBvh, retargetToScene } from '../anim/retarget.js';
import { bakeHighToLow, exportQuadObj, retopologizeBuild } from '../core/retopo.js';
import { simplifyBuild } from '../core/simplify.js';
import { critique, extractFixes, formatReport } from '../critic/critics.js';
import { exportGlb, exportObj } from '../export/gltf.js';
import { exportKit } from '../export/kit.js';
import type { Shading } from '../export/texture.js';
import { GUIDE } from '../guide.js';
import { renderClipStrip } from '../render/motion.js';
import { renderBeauty, renderTurntable, type LightPreset } from '../render/beauty.js';

type BeautyArgs = { scene: string; light?: LightPreset; background?: string; size?: number; yaw?: number; pitch?: number; clip?: string; time?: number; camera_id?: string; path?: string; turntable?: { frames?: number; seconds?: number } };
import { renderSheet, VIEWS, type View } from '../render/views.js';
import type { RenderMode } from '../render/raster.js';
import { describe, Workspace } from '../session.js';
import { TEMPLATES } from '../templates/index.js';
import { bakeEffect, resolveEffect } from '../vfx/effects.js';
import { measureBetween, measurePart, measureRatio, partAtPixel } from '../measure.js';
import { fitReference, fitMultiView } from '../reference.js';
import { findLibraryParts } from '../library/parts.js';
import { critiqueLayout, describeLayout, exportLayoutInstancedGlb, mergeBuilds } from '../layout.js';
import type { Build } from '../core/build.js';
import { userPath } from '../core/files.js';
import { loadTriMesh, resolveAsset } from '../core/meshload.js';
import { buildSceneAsync } from '../core/parallel.js';
import { renderTiles } from '../render/views.js';
import { drawText } from '../render/font.js';
import { encodePng } from '../render/png.js';
import type { Scene as SceneDoc } from '../core/schema.js';
import { z } from 'zod';
import { Scene } from '../core/schema.js';
import { generate3DMesh } from '../geometry/provider.js';
import { syncToEngineProject, type TargetEngine } from '../export/engine-sync.js';
import { buildAssetPack, type AssetPackSpec } from '../pack.js';
import { MACROS } from '../macros.js';
import { quickCreate } from '../quick.js';
import { renderPathtraced, type StudioEnvPreset } from '../render/pathtrace.js';
import { createStarterProject, type StarterStack } from '../starter.js';
import { generateVariants, type VariantThemeId } from '../variants.js';
import { scanProjectContext } from '../project-scan.js';
import { exportWebComponent, type WebExportFormat, type WebHotspot, type WebInteractionPreset, type WebScrollStage } from '../export/web.js';
import { exportPrefab, type PrefabEngine, type PrefabKind } from '../export/prefab.js';
import { bakeSpriteSheet, type SpriteDirections } from '../export/spritesheet.js';
import { generateDamageStates } from '../fracture.js';
import { rigImportedMesh, type AutoRigArchetype } from '../anim/autorig-mesh.js';
import { evaluateGeoGraph, GEO_GRAPH_PRESETS, type GeoGraph } from '../geonodes.js';
import { doctorMesh, export3mf, exportStl } from '../mesh-doctor.js';
import { buildWorld, WORLD_PRESETS, type WorldSpec } from '../world.js';
import { bakeRigidBodyDestruction, exportStateMachine, mixLayeredClip } from '../anim/nla-physics.js';
import { sketchToScene } from '../sketch-to-3d.js';
import {
	equipCharacter,
	generateWardrobeKit,
	EQUIPMENT_CATALOG,
	type BodyBuildPreset,
	type EquipmentItemId
} from '../character-kit.js';
import { buildDungeon, DUNGEON_PRESETS, type DungeonSpec, type DungeonTheme } from '../dungeon.js';
import { bakeClipAudioCueSheet, SFX_PRESETS, synthesizeSfx, type SfxPresetId } from '../sfx.js';
import { exportBlenderScript, exportUsdz } from '../export/usdz-blender.js';
import { autopilotAsset, type AutopilotTarget } from '../autopilot.js';

export type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
export interface Result {
	content: Content[];
	isError?: boolean;
	[k: string]: unknown;
}

const text = (t: string): Content => ({ type: 'text', text: t });
const png = (b: Uint8Array): Content => ({ type: 'image', data: Buffer.from(b).toString('base64'), mimeType: 'image/png' });
const fail = (m: string): Result => ({ content: [text(m)], isError: true });

function wrap(fn: () => Result | Promise<Result>): Promise<Result> {
	return Promise.resolve()
		.then(fn)
		.catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
}

function parseViews(v: unknown): View[] | undefined {
	if (!Array.isArray(v) || !v.length) return undefined;
	return v.map((x) => {
		if (typeof x === 'string') {
			if (!(VIEWS as readonly string[]).includes(x)) throw new Error(`unknown view "${x}" — use ${VIEWS.join(', ')} or { yaw, pitch }`);
			return x as View;
		}
		if (x && typeof x === 'object' && 'yaw' in x) return { yaw: Number((x as { yaw: number }).yaw), pitch: Number((x as { pitch?: number }).pitch ?? 20) };
		throw new Error('a view is a name or { yaw, pitch }');
	});
}

/** An honest line when a triangle budget could not be met without dropping parts. */
function overBudget(b: { simplified?: { overBudget: boolean }; meshes: unknown[]; stats: { triangles: number } }, budget?: number): string {
	if (!budget || !b.simplified?.overBudget) return '';
	return `\nover the ${budget.toLocaleString('en')}-triangle budget: ${b.meshes.length} meshes cannot go lower without losing parts (each keeps at least 12 triangles) — merge small separate parts into the body, or raise the budget`;
}

export class Tools {
	constructor(readonly ws: Workspace) {}

	guide(args: { topic?: string }): Promise<Result> {
		return wrap(async () => {
			if (args.topic === 'schema') return { content: [text(JSON.stringify(z.toJSONSchema(Scene), null, 1))] };
			return { content: [text(GUIDE)] };
		});
	}

	listTemplates(): Promise<Result> {
		return wrap(() => ({
			content: [text(TEMPLATES.map((t) => `${t.id} — ${t.title} [${t.tags.join(', ')}]: ${t.description}`).join('\n'))]
		}));
	}

	newScene(args: { name: string; template?: string }): Promise<Result> {
		return wrap(async () => {
			const { id, scene } = this.ws.create(args.name, args.template);
			const b = await this.ws.buildAsync(id);
			return { content: [text(`created scene "${id}"${args.template ? ` from template ${args.template}` : ''}\n\n${describe(scene)}\n\n${formatReport(critique(b))}`)] };
		});
	}

	listParts(args: { query?: string }): Promise<Result> {
		return wrap(async () => {
			const list = findLibraryParts(args.query);
			if (!list.length) return { content: [text(`no library part matches "${args.query}" — try eye, ear, tail, wheel, window, hat`)] };
			return { content: [text(list.map((p) => `${p.name} — ${p.description} [${p.tags.join(', ')}] · usual side: ${p.side}${p.pair ? ' · mirrored pair' : ''}`).join('\n') + '\n\nAdd one with edit: {"op":"add_library_part","name":"eye_cartoon","id":"eye","attach":{"to":"head","offset":[0.4,0.1]}}')] };
		});
	}

	listScenes(): Promise<Result> {
		return wrap(async () => {
			const l = this.ws.list();
			return { content: [text(l.length ? l.map((s) => `${s.id} — "${s.name}" · ${s.parts} parts · ${s.clips} clips · ${s.effects} effects`).join('\n') : 'no scenes yet — call new_scene (list_templates shows starting points)')] };
		});
	}

	getScene(args: { scene: string; format?: 'summary' | 'json' }): Promise<Result> {
		return wrap(async () => {
			const s = this.ws.get(args.scene);
			return { content: [text(args.format === 'json' ? JSON.stringify(s, null, 1) : describe(s))] };
		});
	}

	edit(args: { scene: string; ops: unknown[]; render?: boolean }): Promise<Result> {
		return wrap(async () => {
			if (!Array.isArray(args.ops) || !args.ops.length) return fail('ops must be a non-empty array — see guide (Edit ops)');
			const r = this.ws.edit(args.scene, args.ops);
			if (!r.ok) return fail(`nothing was changed:\n${r.error}`);
			let b;
			try {
				b = await this.ws.buildAsync(args.scene);
			} catch (e) {
				// an edit that cannot build (a missing mesh file, a path outside the workspace) is taken back
				this.ws.undo(args.scene);
				return fail(`nothing was changed — the edited scene does not build:\n${e instanceof Error ? e.message : String(e)}`);
			}
			const rep = critique(b);
			const out: Content[] = [text(`${r.changes.join('\n')}\n\n${formatReport(rep)}`)];
			if (args.render) out.push(png(renderSheet(b, { views: ['three_quarter'], size: 384 }).png));
			return { content: out };
		});
	}

	render(args: { scene: string; views?: unknown; mode?: RenderMode; size?: number; compare?: 'previous' }): Promise<Result> {
		return wrap(async () => {
			if (args.compare === 'previous') return this.compare(args);
			const b = await this.ws.buildAsync(args.scene);
			const views = parseViews(args.views);
			const size = Math.max(128, Math.min(768, Math.round(args.size ?? (views && views.length === 1 ? 512 : 384))));
			const sheet = renderSheet(b, { views, mode: args.mode ?? 'shaded', size });
			const rep = critique(b);
			const lines = [`views: ${sheet.views.join(', ')} (left→right, top→bottom)`];
			if (sheet.legend.length) lines.push(`parts: ${sheet.legend.map((l) => `${l.id}=${l.color}`).join(' ')}`);
			lines.push(formatReport(rep));
			return { content: [png(sheet.png), text(lines.join('\n'))] };
		});
	}

	beauty(args: BeautyArgs): Promise<Result> {
		return wrap(async () => {
			const b = await this.ws.buildAsync(args.scene);
			const turn = args.turntable;
			const size = Math.max(128, Math.min(turn ? 768 : 1536, Math.round(args.size ?? (turn ? 480 : 1024))));
			const out = args.path ? userPath(args.path) : resolve(`${this.ws.exportsDir()}/${args.scene}-${turn ? 'turntable' : 'beauty'}.png`);
			mkdirSync(dirname(out), { recursive: true });
			const common = { size, light: args.light, background: args.background, yaw: args.yaw, pitch: args.pitch, clip: args.clip };
			if (turn) {
				const r = renderTurntable(b, { ...common, frames: turn.frames, seconds: turn.seconds });
				writeFileSync(out, r.png);
				// the file is the animation; show its first frame here
				const still = renderBeauty(b, { ...common, size: Math.min(size, 512) });
				return { content: [png(still.png), text(`wrote ${out} · animated PNG, ${r.frames} frames of ${size}px, ${(r.delay / 1000).toFixed(3)} s each, ${(r.png.length / 1024).toFixed(0)} KB (shown: the first frame)`)] };
			}
			const r = renderBeauty(b, { ...common, time: args.time });
			writeFileSync(out, r.png);
			return { content: [png(r.png), text(`wrote ${out} · ${size}px, ${args.light ?? 'studio'} light${args.background === 'transparent' ? ', transparent background' : ''}`)] };
		});
	}

	private async compare(args: { scene: string; views?: unknown; mode?: RenderMode; size?: number }): Promise<Result> {
		const before = this.ws.previous(args.scene);
		if (!before) return fail('there is no earlier version to compare with — this scene has not been edited yet (or the edits were undone)');
		const after = this.ws.get(args.scene);
		const bb = await buildSceneAsync(before), ba = await this.ws.buildAsync(args.scene);
		const views = parseViews(args.views) ?? ['front', 'three_quarter'];
		const size = Math.max(128, Math.min(512, Math.round(args.size ?? 300)));
		// one camera for both states
		const bounds = {
			min: [0, 1, 2].map((a) => Math.min(bb.min[a], ba.min[a])) as [number, number, number],
			max: [0, 1, 2].map((a) => Math.max(bb.max[a], ba.max[a])) as [number, number, number]
		};
		const rows = [bb, ba].map((b) => renderTiles(b, { views, size, mode: args.mode ?? 'shaded', bounds }).tiles);
		const gap = 4, W = views.length * size + (views.length - 1) * gap, H = size * 2 + gap;
		const buf = new Uint8Array(W * H * 4).fill(250);
		rows.forEach((tiles, r) =>
			tiles.forEach((t, i) => {
				const ox = i * (size + gap), oy = r * (size + gap);
				for (let y = 0; y < size; y++) buf.set(t.data.subarray(y * size * 4, (y + 1) * size * 4), ((oy + y) * W + ox) * 4);
				drawText(buf, W, H, ox + 8, oy + 8, `${r ? 'after' : 'before'} ${typeof views[i] === 'string' ? views[i] : 'custom'}`, [70, 70, 76], 2);
			})
		);
		for (let i = 3; i < buf.length; i += 4) buf[i] = 255;
		return { content: [png(encodePng(buf, W, H)), text(`top row: before the last edit · bottom row: now\n${changedParts(before, after)}\n${formatReport(critique(ba))}`)] };
	}

	measure(args: { scene: string; queries: unknown[] }): Promise<Result> {
		return wrap(async () => {
			if (!Array.isArray(args.queries) || !args.queries.length) return fail('queries must be a non-empty array, e.g. [{"between":["hand","leg"]}]');
			const b = await this.ws.buildAsync(args.scene);
			const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
			const lines = args.queries.map((q, i) => {
				const Q = q as Record<string, any>;
				try {
					if (Array.isArray(Q.between)) {
						const r = measureBetween(b, String(Q.between[0]), String(Q.between[1]));
						return r.distance < 0
							? `${r.a} and ${r.b} overlap by ${cm(-r.distance)} (deepest near [${r.pointA.join(', ')}])`
							: `${r.a} to ${r.b}: ${cm(r.distance)} apart, closest points [${r.pointA.join(', ')}] and [${r.pointB.join(', ')}]`;
					}
					if (typeof Q.part === 'string') {
						const r = measurePart(b, Q.part);
						return `${r.id}: size ${r.size.map(cm).join(' × ')}, center [${r.center.join(', ')}], from [${r.min.join(', ')}] to [${r.max.join(', ')}]${r.touchesGround ? ', touches the ground' : ''}${r.visible ? '' : ' — not visible (buried or too small), bounds are its shape'}`;
					}
					if (Array.isArray(Q.ratio)) {
						const axis = (Q.axis ?? 'y') as 'x' | 'y' | 'z' | 'max';
						const r = measureRatio(b, String(Q.ratio[0]), String(Q.ratio[1]), axis);
						return `${Q.ratio[0]} / ${Q.ratio[1]} along ${axis}: ${r.ratio} (${cm(r.a)} / ${cm(r.b)})`;
					}
					if (Q.pixel && typeof Q.pixel === 'object') {
						const view = parseViews([Q.pixel.view ?? 'front'])![0];
						const id = partAtPixel(b, view, Number(Q.pixel.x), Number(Q.pixel.y), Number(Q.pixel.size ?? 384));
						return `pixel (${Q.pixel.x}, ${Q.pixel.y}) in ${Q.pixel.view ?? 'front'} at ${Q.pixel.size ?? 384} px: ${id ?? 'background'}`;
					}
					return `query ${i}: use one of {between: [a, b]}, {part: id}, {ratio: [a, b], axis}, {pixel: {view, x, y, size}}`;
				} catch (e) {
					return `query ${i}: ${e instanceof Error ? e.message : String(e)}`;
				}
			});
			return { content: [text(lines.join('\n'))] };
		});
	}

	compareReference(args: { scene: string; image: string; side_image?: string; view?: unknown }): Promise<Result> {
		return wrap(async () => {
			const b = await this.ws.buildAsync(args.scene);
			if (args.side_image) {
				const mv = fitMultiView(b, { front: resolveAsset(args.image), side: resolveAsset(args.side_image) });
				const opsNote = mv.suggested_ops.length
					? `\nsuggested_ops (${mv.suggested_ops.length}):\n${JSON.stringify(mv.suggested_ops, null, 2)}`
					: '\nsuggested_ops: none (front & side proportions agree within 12%)';
				return {
					content: [
						png(mv.front.overlay),
						png(mv.side.overlay),
						text(
							`multi-view fit — combined IoU ${mv.combinedIou.toFixed(2)} (front ${mv.front.iou.toFixed(2)}, left ${mv.side.iou.toFixed(2)})\nfront:\n${mv.front.advice.map((a) => '• ' + a).join('\n')}\nside:\n${mv.side.advice.map((a) => '• ' + a).join('\n')}${opsNote}`
						)
					]
				};
			}
			const view = parseViews([args.view ?? 'front'])![0];
			const fit = fitReference(b, resolveAsset(args.image), view);
			return {
				content: [
					png(fit.overlay),
					text(`fit against ${args.image} (${typeof view === 'string' ? view : 'custom'} view): IoU ${fit.iou.toFixed(2)} — gray both, orange only in the reference, blue only in the model\n${fit.advice.map((a) => '• ' + a).join('\n')}\nFix the biggest difference first, then compare again: the score should go up.`)
				]
			};
		});
	}

	setLayout(args: { name: string; layout: unknown }): Promise<Result> {
		return wrap(async () => {
			const { id } = this.ws.setLayout(args.name, args.layout);
			const lb = this.ws.buildLayout(id);
			const issues = critiqueLayout(lb);
			return { content: [text(`saved layout "${id}"\n${describeLayout(lb)}\n${issues.length ? issues.map((i) => `${i.severity.toUpperCase()} [${i.code}] ${i.message}`).join('\n') : 'no overlaps'}`)] };
		});
	}

	renderLayout(args: { layout: string; views?: unknown; size?: number; mode?: 'shaded' | 'parts' | 'clay' }): Promise<Result> {
		return wrap(async () => {
			const lb = this.ws.buildLayout(args.layout);
			const views = parseViews(args.views) ?? ['top', 'three_quarter'];
			const sheet = renderSheet(lb.merged, { views, size: Math.max(128, Math.min(768, args.size ?? 420)), mode: args.mode ?? 'shaded' });
			const issues = critiqueLayout(lb);
			return {
				content: [
					png(sheet.png),
					text(`${describeLayout(lb)}\nviews: ${sheet.views.join(', ')}\n${issues.length ? issues.map((i) => `${i.severity.toUpperCase()} [${i.code}] ${i.message}`).join('\n') : 'no overlaps'}`)
				]
			};
		});
	}

	exportLayout(args: { layout: string; path?: string; triangles?: number; instanced?: boolean }): Promise<Result> {
		return wrap(async () => {
			const lb = this.ws.buildLayout(args.layout);
			const simplified = new Map<string, Build>();
			for (const [ref, b] of lb.builds) simplified.set(ref, await simplifyBuild(b, args.triangles ? { triangles: args.triangles } : {}));
			const out = args.path ? userPath(args.path) : resolve(`${this.ws.exportsDir()}/${args.layout}.glb`);
			mkdirSync(dirname(out), { recursive: true });
			if (args.instanced) {
				const inst = exportLayoutInstancedGlb({ ...lb, builds: simplified });
				writeFileSync(out, inst.glb);
				return {
					content: [
						text(
							`wrote instanced ${out} · ${(inst.stats.bytes / 1024).toFixed(1)} KB · ${inst.stats.instances} instances sharing ${inst.stats.meshes} unique meshes across ${inst.stats.uniqueScenes} scenes (${inst.stats.nodes} scene-graph nodes)`
						)
					]
				};
			}
			const merged = mergeBuilds(lb, simplified);
			const r = exportGlb(merged, { rig: false });
			writeFileSync(out, r.glb);
			return { content: [text(`wrote ${out} · ${(r.stats.bytes / 1024).toFixed(0)} KB · ${lb.placed.length} items · ${r.stats.triangles.toLocaleString('en')} triangles`)] };
		});
	}

	inspect(args: { scene: string }): Promise<Result> {
		return wrap(async () => {
			const scene = this.ws.get(args.scene);
			const b = await this.ws.buildAsync(args.scene);
			const rep = critique(b);
			const lines = [describe(scene), '', formatReport(rep)];
			const clips = scene.clips ?? [];
			if (clips.length) {
				const rig = buildRig(b);
				for (const c of clips) {
					const m = critiqueClip(b, rig, sampleClip(b, rig, c), scene.settings?.ground !== 'none');
					lines.push(`clip ${c.id}: lowest point ${(m.minY * 100).toFixed(1)} cm${m.issues.length ? '\n  ' + m.issues.join('\n  ') : ''}`);
				}
			}
			return { content: [text(lines.join('\n'))] };
		});
	}

	autoFix(args: { scene: string }): Promise<Result> {
		return wrap(async () => {
			const b = await this.ws.buildAsync(args.scene);
			const rep = critique(b);
			const fixes = extractFixes(rep);
			if (!fixes.length) {
				return { content: [text(`no automatic fixes available for "${args.scene}" — either no issues have suggestions or the model is already clean\n\n${formatReport(rep)}`)] };
			}
			const r = this.ws.edit(args.scene, fixes);
			if (!r.ok) return fail(`failed to apply automatic fixes:\n${r.error}`);
			let nextB;
			try {
				nextB = await this.ws.buildAsync(args.scene);
			} catch (e) {
				this.ws.undo(args.scene);
				return fail(`auto-fix caused build failure, rolled back:\n${e instanceof Error ? e.message : String(e)}`);
			}
			const nextRep = critique(nextB);
			return {
				content: [
					text(`applied ${fixes.length} automatic fix${fixes.length === 1 ? '' : 'es'}:\n${r.changes.join('\n')}\n\n${formatReport(nextRep)}`)
				]
			};
		});
	}

	previewMotion(args: { scene: string; clip: string; frames?: number; view?: unknown }): Promise<Result> {
		return wrap(async () => {
			const b = await this.ws.buildAsync(args.scene);
			const view = parseViews(args.view ? [args.view] : undefined)?.[0];
			const s = renderClipStrip(b, args.clip, { frames: args.frames ?? 6, view: view ?? 'left', size: 220 });
			const m = critiqueClip(b, s.rig, s.clip, b.compiled.scene.settings?.ground !== 'none');
			const moving = s.clip.channels.map((c) => s.rig.joints[c.joint].name).join(', ');
			return {
				content: [
					png(s.png),
					text(`clip ${args.clip}: ${s.clip.duration.toFixed(2)} s at ${s.clip.fps} fps, frames at ${s.times.map((t) => t.toFixed(2)).join(', ')} s\nmoving: ${moving || 'nothing'}\nlowest point ${(m.minY * 100).toFixed(1)} cm${m.issues.length ? '\n' + m.issues.join('\n') : ''}`)
				]
			};
		});
	}

	previewEffect(args: { scene: string; effect: string }): Promise<Result> {
		return wrap(async () => {
			const scene = this.ws.get(args.scene);
			const e = scene.effects?.find((x) => x.id === args.effect);
			if (!e) return fail(`no effect "${args.effect}"${scene.effects?.length ? ` — effects: ${scene.effects.map((x) => x.id).join(', ')}` : ' — add one with add_effect'}`);
			const fb = bakeEffect(resolveEffect(scene, e));
			return { content: [png(fb.preview), text(`${fb.meta.frames} frames, ${fb.meta.fps} fps, ${fb.meta.loop ? 'looping' : 'one-shot'}, ${fb.meta.blend} blend, ${fb.stats.peakAlive} particles at peak, tile covers ${fb.meta.metersPerTile} m`)] };
		});
	}

	exportScene(args: { scene: string; format?: 'glb' | 'obj' | 'json' | 'flipbook'; path?: string; triangles?: number; effect?: string; bakeAo?: boolean; lods?: number[]; collision?: 'none' | 'parts' | 'hull'; engine?: 'godot' | 'unreal' | 'unity' | 'plain'; texture?: number; uv_mode?: 'charts' | 'conformal'; quad_obj?: boolean; shading?: Shading; bands?: number; outline?: number; skeleton?: SkeletonNaming }): Promise<Result> {
		return wrap(async () => {
			const scene = this.ws.get(args.scene);
			const fmt = args.format ?? 'glb';
			const out = args.path ? userPath(args.path) : resolve(`${this.ws.exportsDir()}/${args.scene}${fmt === 'flipbook' ? `-${args.effect ?? 'effect'}.png` : `.${fmt}`}`);
			mkdirSync(dirname(out), { recursive: true });
			if (fmt === 'json') {
				writeFileSync(out, JSON.stringify(scene, null, 2));
				return { content: [text(`wrote ${out}`)] };
			}
			if (fmt === 'flipbook') {
				const id = args.effect ?? scene.effects?.[0]?.id;
				const e = scene.effects?.find((x) => x.id === id);
				if (!e) return fail('this scene has no effect to export — pass effect: "<id>"');
				const fb = bakeEffect(resolveEffect(scene, e));
				writeFileSync(out, fb.sheet);
				const meta = out.replace(/\.png$/i, '') + '.json';
				writeFileSync(meta, JSON.stringify(fb.meta, null, 2));
				return { content: [text(`wrote ${out} (${fb.meta.columns}×${fb.meta.rows} tiles of ${fb.meta.tile}px) and ${meta}`)] };
			}
			const full = await this.ws.buildAsync(args.scene);
			if (fmt === 'obj' && args.quad_obj) {
				const retopo = retopologizeBuild(scene);
				writeFileSync(out, exportQuadObj(retopo));
				return { content: [text(`wrote quad-dominant OBJ ${out} · ${retopo.quadCount.toLocaleString('en')} quads + ${retopo.triangleCount.toLocaleString('en')} residual tris`)] };
			}
			const b = await simplifyBuild(full, args.triangles ? { triangles: args.triangles } : {});
			if (fmt === 'obj') {
				writeFileSync(out, exportObj(b));
				return { content: [text(`wrote ${out} · ${b.stats.triangles.toLocaleString('en')} triangles (from ${full.stats.triangles.toLocaleString('en')})`)] };
			}
			const lods = [];
			for (const f of args.lods ?? []) lods.push(await simplifyBuild(full, { triangles: Math.max(100, Math.round(b.stats.triangles * f)) }));
			let r;
			try {
				r = exportGlb(b, { bakeAo: args.bakeAo, lods, collision: args.collision, naming: args.engine, texture: args.texture, uvMode: args.uv_mode, shading: args.shading, bands: args.bands, outline: args.outline, skeleton: args.skeleton });
			} catch (e) {
				return fail((e as Error).message);
			}
			writeFileSync(out, r.glb);
			const s = r.stats;
			const tex = r.atlas ? ` · ${r.atlas.size}px texture (${r.atlas.charts} charts, ${Math.round(r.atlas.coverage * 100)}% used, ${Math.round(r.atlas.texelsPerMeter)} texels/m)` : '';
			const look = `${args.shading && args.shading !== 'smooth' ? ` · ${args.shading} shading` : ''}${s.outlines ? ` · outline` : ''}`;
			return {
				content: [text(`wrote ${out} · ${(s.bytes / 1024).toFixed(0)} KB · ${s.triangles.toLocaleString('en')} triangles (from ${full.stats.triangles.toLocaleString('en')}) · ${s.meshes} meshes · ${s.materials} materials${s.joints ? ` · ${s.joints} joints` : ''}${s.animations ? ` · ${s.animations} animations` : ''}${s.lods > 1 ? ` · ${s.lods} levels of detail (${[b, ...lods].map((x) => x.stats.triangles).join(' / ')} triangles)` : ''}${s.colliders ? ` · ${s.colliders} convex colliders` : ''}${tex}${look}${overBudget(b, args.triangles)}${expressionReport(b, r.expressions)}`)]
			};
		});
	}

	exportKit(args: { scenes: string[]; dir?: string; atlas?: number; triangles?: number; embed?: boolean; shading?: Shading; bands?: number; outline?: number; collision?: 'none' | 'parts' | 'hull'; engine?: 'godot' | 'unreal' | 'unity' | 'plain' }): Promise<Result> {
		return wrap(async () => {
			if (!args.scenes.length) return fail('list the scenes that belong to the kit');
			const items = [];
			for (const id of args.scenes) {
				this.ws.get(id);
				const full = await this.ws.buildAsync(id);
				items.push({ name: id, build: await simplifyBuild(full, args.triangles ? { triangles: args.triangles } : {}) });
			}
			const kit = exportKit(items, { atlas: args.atlas, embed: args.embed, shading: args.shading, bands: args.bands, outline: args.outline, collision: args.collision, naming: args.engine });
			const dir = args.dir ? userPath(args.dir) : resolve(`${this.ws.exportsDir()}/kit`);
			mkdirSync(dir, { recursive: true });
			if (!args.embed) writeFileSync(`${dir}/atlas.png`, kit.atlas.png);
			if (!args.embed && kit.atlas.normalPng) {
				writeFileSync(`${dir}/atlas_normal.png`, kit.atlas.normalPng);
				writeFileSync(`${dir}/atlas_orm.png`, kit.atlas.ormPng!);
			}
			for (const f of kit.files) writeFileSync(`${dir}/${f.name}.glb`, f.result.glb);
			const lines = kit.files.map((f) => `  ${f.name}.glb · ${(f.result.stats.bytes / 1024).toFixed(0)} KB · ${f.result.stats.triangles.toLocaleString('en')} triangles`);
			return { content: [png(kit.atlas.png), text(`wrote ${kit.files.length} models to ${dir}${args.embed ? ' (atlas embedded in each)' : ' + atlas.png'}\natlas ${kit.atlas.size}px · ${kit.atlas.charts} charts · ${Math.round(kit.atlas.coverage * 100)}% used · ${Math.round(kit.atlas.texelsPerMeter)} texels/m\n${lines.join('\n')}`)] };
		});
	}

	history(args: { scene: string; action: 'undo' | 'redo' | 'snapshot' | 'restore' | 'list'; label?: string }): Promise<Result> {
		return wrap(async () => {
			const id = args.scene;
			switch (args.action) {
				case 'undo':
					return { content: [text(this.ws.undo(id) ? `undone · ${JSON.stringify(this.ws.history(id))}` : 'nothing to undo')] };
				case 'redo':
					return { content: [text(this.ws.redo(id) ? `redone · ${JSON.stringify(this.ws.history(id))}` : 'nothing to redo')] };
				case 'snapshot':
					if (!args.label) return fail('snapshot needs a label');
					this.ws.snapshot(id, args.label);
					return { content: [text(`saved snapshot "${args.label}"`)] };
				case 'restore':
					if (!args.label) return fail('restore needs a label');
					return this.ws.restore(id, args.label) ? { content: [text(`restored "${args.label}" (undo brings back the previous state)`)] } : fail(`no snapshot "${args.label}" — snapshots: ${this.ws.snapshots(id).join(', ') || 'none'}`);
				case 'list':
					return { content: [text(`snapshots: ${this.ws.snapshots(id).join(', ') || 'none'} · ${JSON.stringify(this.ws.history(id))}`)] };
			}
		});
	}

	importScene(args: { path?: string; json?: unknown; name?: string }): Promise<Result> {
		return wrap(async () => {
			const r = args.path ? this.ws.load(args.path) : this.ws.import(typeof args.json === 'string' ? JSON.parse(args.json) : args.json, args.name);
			return { content: [text(`imported as "${r.id}"\n\n${describe(r.scene)}`)] };
		});
	}

	generatePart(args: {
		scene: string;
		id: string;
		prompt?: string;
		image?: string;
		provider?: 'local' | 'meshy' | 'tripo';
		api_key?: string;
		endpoint?: string;
		size?: number;
		keep?: boolean;
		role?: string;
		attach?: { to: string; side?: string; offset?: number[]; align?: boolean; embed?: number };
		socket?: string;
		color?: string;
	}): Promise<Result> {
		return wrap(async () => {
			this.ws.get(args.scene);
			const provider = args.provider ?? 'local';
			const res = await generate3DMesh(provider, {
				prompt: args.prompt,
				image: args.image,
				apiKey: args.api_key,
				endpoint: args.endpoint
			});
			const safeId = args.id.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'generated_part';
			const meshDir = resolve(this.ws.dir, 'meshes');
			mkdirSync(meshDir, { recursive: true });
			const meshFile = resolve(meshDir, `${safeId}.glb`);
			writeFileSync(meshFile, res.glbBytes);

			const part: Record<string, unknown> = {
				id: safeId,
				shape: {
					type: 'mesh',
					src: meshFile,
					size: args.size ?? 0.4,
					...(args.keep !== undefined ? { keep: args.keep } : {})
				}
			};
			if (args.role) part.role = args.role;
			if (args.attach) part.attach = args.attach;
			if (args.socket) part.socket = args.socket;
			if (args.color) part.material = { color: args.color };

			const edited = this.ws.edit(args.scene, [{ op: 'add_part', part }]);
			if (!edited.ok) return fail(edited.error);
			const b = await this.ws.buildAsync(args.scene);
			const rep = critique(b);
			return {
				content: [
					text(
						`generated part "${safeId}" via ${res.provider} (${res.latencyMs} ms, ${res.costUsd > 0 ? `BYOK ~$${res.costUsd.toFixed(2)}` : 'free local'}) → ${meshFile}\n\n${describe(this.ws.get(args.scene))}\n\n${formatReport(rep)}`
					)
				]
			};
		});
	}

	syncEngine(args: {
		scene: string;
		project_dir: string;
		engine: TargetEngine;
		asset_name?: string;
		subdir?: string;
		skeleton?: SkeletonNaming;
		collision?: 'none' | 'parts' | 'hull';
		lods?: number[];
		triangles?: number;
		texture?: number;
		shading?: Shading;
	}): Promise<Result> {
		return wrap(async () => {
			const full = await this.ws.buildAsync(args.scene);
			const res = await syncToEngineProject(full, {
				projectDir: args.project_dir,
				assetName: args.asset_name ?? args.scene,
				engine: args.engine,
				subdir: args.subdir,
				skeleton: args.skeleton,
				collision: args.collision,
				lods: args.lods,
				triangles: args.triangles,
				texture: args.texture,
				shading: args.shading
			});
			const v = res.validation;
			const checks = v.checks.map((c) => `  ${c.passed ? '✓' : '✗'} ${c.name}: ${c.message}`).join('\n');
			return {
				content: [
					text(
						`synced "${args.scene}" to ${res.engine.toUpperCase()} project → ${res.glbPath} (${(res.bytes / 1024).toFixed(0)} KB · ${res.triangles.toLocaleString('en')} triangles)${res.sidecarPath ? `\nsidecar: ${res.sidecarPath}` : ''}\n\nEngine validation (${v.ok ? 'PASSED' : 'ISSUES'}):\n${checks}`
					)
				]
			};
		});
	}

	createAssetPack(args: AssetPackSpec & { dir?: string }): Promise<Result> {
		return wrap(async () => {
			const summary = await buildAssetPack(this.ws, args, args.dir);
			const lines = summary.assets.map(
				(a) =>
					`  ${a.id}.glb · ${(a.bytes / 1024).toFixed(0)} KB · ${a.triangles.toLocaleString('en')} tris · ${a.ok ? 'critics OK' : `${a.issues.length} issue(s)`}${a.autoFixed ? ` (${a.autoFixed} auto-fixed)` : ''}`
			);
			return {
				content: [
					png(summary.previewPng),
					text(
						`built asset pack "${summary.name}" in ${summary.dir}\nshared atlas: ${summary.atlasSize}px (${(summary.atlasCoverage * 100).toFixed(1)}% coverage)\nsettled pack layout: ${summary.layoutGlbPath}\nassets (${summary.assets.length}):\n${lines.join('\n')}`
					)
				]
			};
		});
	}

	listMacros(): Promise<Result> {
		return wrap(async () => {
			const lines = MACROS.map(
				(m) =>
					`• ${m.kind}: ${m.summary}\n  params: ${Object.entries(m.params)
						.map(([k, v]) => `${k} (${v})`)
						.join('; ')}`
			);
			return {
				content: [
					text(
						`Parametric Macro Builders (use in edit via { "op": "add_macro", "kind": "...", "id": "...", "params": {...} }):\n\n${lines.join('\n\n')}`
					)
				]
			};
		});
	}

	exportWeb(args: {
		scene: string;
		format?: WebExportFormat;
		interaction?: WebInteractionPreset;
		hotspots?: WebHotspot[];
		scroll_stages?: WebScrollStage[];
		component_name?: string;
		clip?: string;
		background?: string;
		auto_rotate?: number;
		embed_glb?: boolean;
		triangles?: number;
		shading?: Shading;
		outline?: number;
		path?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const full = await this.ws.buildAsync(args.scene);
			const simplified = await simplifyBuild(full, args.triangles ? { triangles: args.triangles } : {});
			const res = exportWebComponent(simplified, {
				format: args.format ?? 'html',
				interaction: args.interaction ?? 'cursor-follow',
				hotspots: args.hotspots,
				scrollStages: args.scroll_stages,
				componentName: args.component_name,
				clip: args.clip,
				background: args.background,
				autoRotate: args.auto_rotate,
				embedGlb: args.embed_glb !== false,
				glbOptions: {
					...(args.shading ? { shading: args.shading } : {}),
					...(args.outline ? { outline: args.outline } : {})
				}
			});
			const out = args.path ? userPath(args.path) : resolve(`${this.ws.exportsDir()}/${res.filename}`);
			mkdirSync(dirname(out), { recursive: true });
			writeFileSync(out, res.code, 'utf8');
			if (args.embed_glb === false) {
				const glbOut = out.replace(/\.(threlte\.svelte|r3f\.tsx|svelte|tsx|html)$/i, '.glb');
				writeFileSync(glbOut, res.glbBytes);
			}
			const hsNote = res.resolvedHotspots.length
				? ` · ${res.resolvedHotspots.length} part-anchored hotspots (${res.resolvedHotspots.map((h) => h.part).join(', ')})`
				: '';
			return {
				content: [
					text(
						`exported ${res.format.toUpperCase()} interactive 3D hero component → ${out} (${(res.code.length / 1024).toFixed(1)} KB, interaction: ${args.interaction ?? 'cursor-follow'}${hsNote})`
					)
				]
			};
		});
	}

	bakeSpritesheet(args: {
		scene: string;
		clips?: string[];
		frames?: number;
		directions?: SpriteDirections;
		tile_size?: number;
		pitch?: number;
		ortho?: boolean;
		pixel_art?: boolean;
		color_levels?: number;
		outline?: boolean;
		normal_map?: boolean;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const b = await this.ws.buildAsync(args.scene);
			const res = bakeSpriteSheet(b, {
				clips: args.clips,
				frames: args.frames,
				directions: args.directions ?? 8,
				tileSize: args.tile_size ?? 64,
				pitch: args.pitch ?? 30,
				ortho: args.ortho !== false,
				pixelArt: args.pixel_art,
				colorLevels: args.color_levels,
				outline: args.outline,
				normalMap: args.normal_map !== false
			});
			const outDir = args.dir ? userPath(args.dir) : resolve(`${this.ws.exportsDir()}/${args.scene}-sprites`);
			mkdirSync(outDir, { recursive: true });
			const sheetPath = resolve(outDir, 'spritesheet.png');
			const jsonPath = resolve(outDir, 'spritesheet.json');
			const tresPath = resolve(outDir, 'spritesheet.tres');
			writeFileSync(sheetPath, res.png);
			writeFileSync(jsonPath, JSON.stringify(res.atlasJson, null, 2), 'utf8');
			writeFileSync(tresPath, res.godotTres, 'utf8');
			let normalPath = '';
			if (res.normalPng) {
				normalPath = resolve(outDir, 'spritesheet_n.png');
				writeFileSync(normalPath, res.normalPng);
			}
			const blocks: Content[] = [png(res.png)];
			if (res.normalPng) blocks.push(png(res.normalPng));
			blocks.push(
				text(
					`baked ${args.directions ?? 8}-direction sprite sheet (${res.width}×${res.height}px, ${res.frames.length} tiles at ${res.tileSize}px) → ${outDir}\nfiles: spritesheet.png${normalPath ? ', spritesheet_n.png (2D normal map)' : ''}, spritesheet.json, spritesheet.tres (Godot 4 SpriteFrames)`
				)
			);
			return { content: blocks };
		});
	}

	fractureScene(args: {
		scene: string;
		chunks?: number;
		severity?: number;
		seed?: number;
		engine?: 'godot' | 'unity' | 'unreal' | 'plain';
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const src = this.ws.get(args.scene);
			const states = generateDamageStates(src, {
				chunks: args.chunks ?? 6,
				severity: args.severity ?? 0.5,
				seed: args.seed ?? 42
			});
			const naming = args.engine ?? 'godot';
			const outDir = args.dir ? userPath(args.dir) : resolve(`${this.ws.exportsDir()}/${args.scene}-damage`);
			mkdirSync(outDir, { recursive: true });

			const intactGlb = exportGlb(await simplifyBuild(states.intact), { collision: 'parts', naming });
			const damagedGlb = exportGlb(await simplifyBuild(states.damaged), { collision: 'parts', naming });
			const destroyedGlb = exportGlb(states.destroyed, { collision: 'parts', naming, rig: false });

			writeFileSync(resolve(outDir, `${args.scene}_intact.glb`), intactGlb.glb);
			writeFileSync(resolve(outDir, `${args.scene}_damaged.glb`), damagedGlb.glb);
			writeFileSync(resolve(outDir, `${args.scene}_destroyed.glb`), destroyedGlb.glb);

			const preview = renderSheet(states.destroyed, { views: ['three_quarter', 'top'], size: 320 });
			return {
				content: [
					png(preview.png),
					text(
						`exported 3 destructible states for "${args.scene}" → ${outDir}\n• ${args.scene}_intact.glb (${intactGlb.stats.triangles} tris)\n• ${args.scene}_damaged.glb (${damagedGlb.stats.triangles} tris)\n• ${args.scene}_destroyed.glb (${states.destroyed.meshes.length} Voronoi debris chunks · ${destroyedGlb.stats.colliders} convex colliders for ${naming})`
					)
				]
			};
		});
	}

	rigImportedMeshTool(args: {
		mesh_path: string;
		name?: string;
		archetype?: AutoRigArchetype;
		target_size?: number;
		color?: string;
		skeleton?: SkeletonNaming;
		path?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const triMesh = loadTriMesh(args.mesh_path);
			const rigged = rigImportedMesh(triMesh, {
				name: args.name ?? 'RiggedCharacter',
				archetype: args.archetype ?? 'biped',
				targetSize: args.target_size,
				color: args.color
			});
			const exported = exportGlb(rigged, {
				rig: true,
				skeleton: args.skeleton ?? 'parts'
			});
			const stem = (args.name ?? 'rigged_mesh').toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
			const out = args.path ? userPath(args.path) : resolve(`${this.ws.exportsDir()}/${stem}.glb`);
			mkdirSync(dirname(out), { recursive: true });
			writeFileSync(out, exported.glb);

			const firstClip = rigged.compiled.scene.clips?.[1]?.id ?? rigged.compiled.scene.clips?.[0]?.id ?? 'walk';
			const strip = renderClipStrip(rigged, firstClip, { frames: 5, view: 'left' });
			return {
				content: [
					png(strip.png),
					text(
						`auto-rigged static mesh "${args.mesh_path}" (${args.archetype ?? 'biped'}, skeleton: ${args.skeleton ?? 'parts'}) → ${out}\njoints: ${exported.stats.joints} · animations: ${exported.stats.animations} · sockets: ${exported.stats.sockets} · triangles: ${exported.stats.triangles.toLocaleString('en')}`
					)
				]
			};
		});
	}

	exportPrefabTool(args: {
		scene: string;
		engine?: PrefabEngine;
		kind?: PrefabKind;
		slug?: string;
		godot_res_dir?: string;
		skeleton?: SkeletonNaming;
		triangles?: number;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const full = await this.ws.buildAsync(args.scene);
			const simplified = await simplifyBuild(full, args.triangles ? { triangles: args.triangles } : {});
			const res = exportPrefab(simplified, {
				engine: args.engine ?? 'godot',
				kind: args.kind,
				slug: args.slug ?? args.scene,
				godotResDir: args.godot_res_dir,
				skeleton: args.skeleton
			});
			const outDir = args.dir ? userPath(args.dir) : resolve(`${this.ws.exportsDir()}/${res.slug}-prefab`);
			mkdirSync(outDir, { recursive: true });
			for (const f of res.files) {
				const dst = resolve(outDir, f.filename);
				if (typeof f.content === 'string') {
					writeFileSync(dst, f.content, 'utf8');
				} else {
					writeFileSync(dst, f.content);
				}
			}
			const fileNames = res.files.map((f) => f.filename).join(', ');
			return {
				content: [
					text(
						`exported ${res.engine.toUpperCase()} playable ${res.kind} prefab → ${outDir}\nfiles: ${fileNames}\nwalkSpeed: ${res.walkSpeed.toFixed(3)} m/s (anti-foot-slide calibrated) · clips: ${res.clips.join(', ') || 'none'} · sockets: ${res.sockets.join(', ') || 'none'}`
					)
				]
			};
		});
	}

	retopoScene(args: {
		scene: string;
		target_resolution?: number;
		high_resolution?: number;
		texture?: number;
		relax_passes?: number;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const sceneDoc = this.ws.get(args.scene);
			const baked = bakeHighToLow(sceneDoc, {
				targetResolution: args.target_resolution ?? 36,
				highResolution: args.high_resolution ?? 112,
				textureSize: args.texture ?? 1024,
				relaxPasses: args.relax_passes ?? 4
			});
			const outDir = args.dir ? userPath(args.dir) : resolve(`${this.ws.exportsDir()}/${args.scene}-retopo`);
			mkdirSync(outDir, { recursive: true });
			const glbPath = resolve(outDir, `${args.scene}_retopo.glb`);
			const objPath = resolve(outDir, `${args.scene}_quad.obj`);
			writeFileSync(glbPath, baked.glb);
			writeFileSync(objPath, baked.quadObj, 'utf8');
			if (baked.atlas.normalPng) writeFileSync(resolve(outDir, `${args.scene}_normal.png`), baked.atlas.normalPng);
			if (baked.atlas.ormPng) writeFileSync(resolve(outDir, `${args.scene}_orm.png`), baked.atlas.ormPng);
			writeFileSync(resolve(outDir, `${args.scene}_albedo.png`), baked.atlas.png);

			const preview = renderSheet(baked.lowBuild, { views: ['front', 'three_quarter'], size: 320 });
			const blocks: Content[] = [png(preview.png)];
			if (baked.atlas.normalPng) blocks.push(png(baked.atlas.normalPng));
			blocks.push(
				text(
					`quad-retopologized & high-to-low baked "${args.scene}" → ${outDir}\n• ${args.scene}_retopo.glb (${(baked.glb.byteLength / 1024).toFixed(1)} KB, conformal LSCM UVs + tangent normal/ORM maps)\n• ${args.scene}_quad.obj (${baked.quadCount.toLocaleString('en')} clean quads + ${baked.triangleCount.toLocaleString('en')} residual tris)\n• atlas: ${baked.atlas.size}px (${baked.atlas.charts} conformal charts, ${Math.round(baked.atlas.coverage * 100)}% coverage)`
				)
			);
			return { content: blocks };
		});
	}

	retargetAnimation(args: {
		scene: string;
		anim_path?: string;
		bvh_text?: string;
		clip_id?: string;
		speed?: number;
	}): Promise<Result> {
		return wrap(async () => {
			if (!args.anim_path && !args.bvh_text) {
				return fail('provide either anim_path (path to .bvh or .glb file) or bvh_text (inline BVH string)');
			}
			const sceneDoc = this.ws.get(args.scene);
			let sourceAnim;
			if (args.bvh_text) {
				sourceAnim = parseBvh(args.bvh_text, args.clip_id ?? 'mocap');
			} else {
				const p = userPath(args.anim_path!);
				if (/\.glb$/i.test(p)) {
					const clips = extractGlbClips(new Uint8Array(readFileSync(p)));
					if (!clips.length) return fail(`no animations found in GLB "${args.anim_path}"`);
					sourceAnim = args.clip_id ? (clips.find((c) => c.name === args.clip_id) ?? clips[0]) : clips[0];
				} else {
					sourceAnim = parseBvh(readFileSync(p, 'utf8'), args.clip_id ?? 'mocap');
				}
			}

			const retargeted = retargetToScene(sceneDoc, sourceAnim, {
				clipId: args.clip_id,
				speed: args.speed
			});
			const exists = (sceneDoc.clips ?? []).some((c) => c.id === retargeted.clip.id);
			const op = exists
				? { op: 'update_clip', id: retargeted.clip.id, set: retargeted.clip }
				: { op: 'add_clip', clip: retargeted.clip };
			const ed = this.ws.edit(args.scene, [op]);
			if (!ed.ok) return fail(`retarget clip validation failed:\n${ed.error}`);

			const b = await this.ws.buildAsync(args.scene);
			const strip = renderClipStrip(b, retargeted.clip.id, { frames: 5, view: 'front', size: 220 });
			const pairs = Object.entries(retargeted.mappedBones)
				.map(([clay, src]) => `${clay}←${src}`)
				.join(', ');
			return {
				content: [
					png(strip.png),
					text(
						`retargeted animation → clip "${retargeted.clip.id}" (${(retargeted.clip.duration ?? sourceAnim.duration).toFixed(2)}s @ ${retargeted.clip.fps ?? sourceAnim.fps} fps, strideScale: ${retargeted.strideScale})\nmapped bones (${Object.keys(retargeted.mappedBones).length}): ${pairs || 'none'}`
					)
				]
			};
		});
	}

	quickCreateScene(args: { prompt: string; name?: string; resolution?: number }): Promise<Result> {
		return wrap(async () => {
			const created = quickCreate(args.prompt, { name: args.name, resolution: args.resolution });
			const { id, scene } = this.ws.import(created.scene, args.name ?? created.scene.name);
			const b = await this.ws.buildAsync(id);
			const rep = critique(b);
			const sheet = renderSheet(b, { views: ['front', 'three_quarter'], size: 320 });
			return {
				content: [
					png(sheet.png),
					text(`${created.summary}\nscene id: "${id}"\n\n${describe(scene)}\n\n${formatReport(rep)}`)
				]
			};
		});
	}

	pathtraceScene(args: {
		scene: string;
		size?: number;
		samples?: number;
		env?: StudioEnvPreset;
		background?: string;
		yaw?: number;
		pitch?: number;
		aperture?: number;
		clip?: string;
		time?: number;
		camera_id?: string;
		path?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const b = await this.ws.buildAsync(args.scene);
			const size = args.size ?? 768;
			const samples = args.samples ?? 4;
			const t0 = performance.now();
			const shot = renderPathtraced(b, {
				width: size,
				height: size,
				samples,
				env: args.env ?? 'studio',
				background: args.background ?? 'studio',
				yaw: args.yaw ?? 34,
				pitch: args.pitch ?? 20,
				aperture: args.aperture ?? 0,
				clip: args.clip,
				time: args.time,
				cameraId: args.camera_id
			});
			let saved = '';
			if (args.path) {
				const dst = userPath(args.path);
				mkdirSync(dirname(dst), { recursive: true });
				writeFileSync(dst, shot.png);
				saved = `\nsaved to ${args.path}`;
			}
			return {
				content: [
					png(shot.png),
					text(`CPU BVH path-traced "${args.scene}" (${shot.width}×${shot.height}, ${samples} spp, env: ${args.env ?? 'studio'}) in ${(performance.now() - t0).toFixed(0)} ms${saved}`)
				]
			};
		});
	}

	createStarterProjectTool(args: {
		stack: StarterStack;
		scene?: string;
		dir?: string;
		project_name?: string;
	}): Promise<Result> {
		return wrap(async () => {
			let customScene: SceneDoc | undefined;
			let tplId: string | undefined = args.scene;
			if (args.scene && !TEMPLATES.some((t) => t.id === args.scene)) {
				customScene = this.ws.get(args.scene);
				tplId = undefined;
			}
			const res = await createStarterProject({
				stack: args.stack,
				template: tplId,
				scene: customScene,
				projectName: args.project_name
			});
			const outDir = userPath(args.dir ?? `./clayform-${args.stack}-starter`);
			for (const f of res.files) {
				const dst = resolve(outDir, f.relativePath);
				mkdirSync(dirname(dst), { recursive: true });
				if (typeof f.content === 'string') writeFileSync(dst, f.content, 'utf8');
				else writeFileSync(dst, f.content);
			}
			return {
				content: [
					text(`Scaffolded ${res.stack} starter project "${res.projectName}" (${res.files.length} files) in ${outDir}\n${res.nextSteps.map((s) => `→ ${s}`).join('\n')}`)
				]
			};
		});
	}

	generateVariantsTool(args: {
		scene: string;
		count?: number;
		themes?: VariantThemeId[];
		shared_atlas?: number;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const baseScene = TEMPLATES.find((t) => t.id === args.scene)?.scene ?? this.ws.get(args.scene);
			const batch = generateVariants(baseScene, {
				count: args.count,
				themes: args.themes,
				sharedAtlasSize: args.shared_atlas,
				slug: args.scene
			});
			const outDir = args.dir ? userPath(args.dir) : resolve(`${this.ws.exportsDir()}/${batch.slug}-variants`);
			mkdirSync(outDir, { recursive: true });
			for (const v of batch.variants) {
				writeFileSync(resolve(outDir, v.sceneFilename), `${JSON.stringify(v.scene, null, 2)}\n`, 'utf8');
				writeFileSync(resolve(outDir, v.glbFilename), v.glb);
			}
			if (batch.kit) {
				writeFileSync(resolve(outDir, 'atlas.png'), batch.kit.atlas.png);
				for (const item of batch.kit.files) {
					writeFileSync(resolve(outDir, `${item.name}_kit.glb`), item.result.glb);
				}
			}
			writeFileSync(resolve(outDir, 'variants.json'), `${JSON.stringify(batch.manifest, null, 2)}\n`, 'utf8');
			writeFileSync(resolve(outDir, 'variants_sheet.png'), batch.contactSheetPng);

			const blocks: Content[] = [png(batch.contactSheetPng)];
			if (batch.kit) blocks.push(png(batch.kit.atlas.png));
			blocks.push(
				text(
					`generated ${batch.variants.length} critic-verified variants for "${args.scene}" → ${outDir}\n` +
						batch.variants.map((v) => `• ${v.glbFilename} (${v.title} · Tier ${v.tier} · ${v.triangles.toLocaleString('en')} tris)`).join('\n') +
						`\nmanifest: variants.json${batch.kit ? ' · 1-draw-call shared atlas: atlas.png' : ''}`
				)
			);
			return { content: blocks };
		});
	}

	scanProjectTool(args: { dir?: string }): Promise<Result> {
		return wrap(async () => {
			const targetDir = args.dir ? userPath(args.dir) : this.ws.dir;
			const info = scanProjectContext(targetDir);
			return {
				content: [
					text(
						`Detected stack: ${info.frameworkLabel} (${info.detectedFramework})\n` +
							`Recommended asset dir: ${info.recommendedAssetDir}\n` +
							`Recommended tool & format: ${info.recommendedExportTool} → ${info.recommendedFormat}\n` +
							`Suggested triangle budget: ~${info.triangleBudgetHint} tris\n` +
							`Workflow:\n${info.agentRecipe.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
					)
				]
			};
		});
	}

	evalGeoGraphTool(args: {
		id: string;
		preset?: string;
		graph?: Record<string, unknown>;
		params?: Record<string, number | string | boolean>;
	}): Promise<Result> {
		return wrap(async () => {
			const graphDoc: GeoGraph = args.preset
				? GEO_GRAPH_PRESETS[args.preset]
				: (args.graph as unknown as GeoGraph);
			if (!graphDoc) {
				throw new Error(
					`provide preset (${Object.keys(GEO_GRAPH_PRESETS).join(', ')}) or a clayform-graph/1 graph object`
				);
			}
			const evaluated = evaluateGeoGraph(graphDoc, args.params ?? {});
			const { id, scene } = this.ws.put(args.id, evaluated.scene);
			const built = await this.ws.buildAsync(id, 56);
			const sheet = renderSheet(built, { views: ['three_quarter', 'front'], size: 320 });
			return {
				content: [
					png(sheet.png),
					text(
						`evaluated Geometry Nodes graph "${scene.name}" → scene "${id}" (${evaluated.nodeCount} nodes → ${evaluated.generatedParts} parts, ${built.stats.triangles.toLocaleString('en')} tris)\n` +
							`params: ${JSON.stringify(evaluated.resolvedParams)}\n\n` +
							formatReport(critique(built))
					)
				]
			};
		});
	}

	doctorMeshTool(args: {
		source: string;
		out_dir?: string;
		target_triangles?: number;
		target_height?: number;
		engine?: 'godot' | 'unity' | 'unreal' | 'plain';
		auto_rig?: AutoRigArchetype;
		print_scale_mm?: number;
	}): Promise<Result> {
		return wrap(async () => {
			let inputBytes: Uint8Array;
			let stemName = args.source.replace(/\\/g, '/').split('/').pop()?.replace(/\.[^.]+$/, '') || 'asset';
			let formatHint: 'glb' | 'obj' | 'stl' | undefined;

			const tpl = TEMPLATES.find((t) => t.id === args.source);
			if (tpl) {
				const b = await buildSceneAsync(tpl.scene, { resolution: 56 });
				inputBytes = exportGlb(b).glb;
				stemName = tpl.id;
				formatHint = 'glb';
			} else {
				try {
					const wsScene = this.ws.get(args.source);
					const b = await buildSceneAsync(wsScene, { resolution: 56 });
					inputBytes = exportGlb(b).glb;
					stemName = args.source;
					formatHint = 'glb';
				} catch {
					const file = userPath(args.source);
					inputBytes = new Uint8Array(readFileSync(file));
					const low = file.toLowerCase();
					if (low.endsWith('.glb')) formatHint = 'glb';
					else if (low.endsWith('.obj')) formatHint = 'obj';
					else if (low.endsWith('.stl')) formatHint = 'stl';
				}
			}

			const res = await doctorMesh(inputBytes, {
				name: stemName,
				formatHint,
				targetTriangles: args.target_triangles,
				targetHeight: args.target_height,
				engineNaming: args.engine ?? 'godot',
				autoRig: args.auto_rig,
				printScaleMm: args.print_scale_mm ?? 100
			});

			const outDir = args.out_dir ? userPath(args.out_dir) : resolve(`${this.ws.exportsDir()}/${stemName}-doctored`);
			mkdirSync(outDir, { recursive: true });
			writeFileSync(resolve(outDir, `${stemName}.glb`), res.glb);
			writeFileSync(resolve(outDir, `${stemName}.stl`), res.stl);
			writeFileSync(resolve(outDir, `${stemName}.3mf`), res.threemf);

			const preview = renderSheet(res.build, { views: ['three_quarter', 'front'], size: 300 });
			return {
				content: [
					png(preview.png),
					text(
						`${res.summary}\n` +
							`Before: ${res.before.triangles} tris, watertight=${res.before.watertight}, grounded=${res.before.grounded}, centeredXZ=${res.before.centeredXZ}\n` +
							`After:  ${res.after.triangles} tris, watertight=${res.after.watertight}, grounded=${res.after.grounded}, centeredXZ=${res.after.centeredXZ}\n` +
							`Wrote: ${outDir}/${stemName}.glb, ${stemName}.stl, ${stemName}.3mf`
					)
				]
			};
		});
	}

	buildWorldTool(args: {
		preset?: 'fantasy_outpost' | 'island_sanctuary';
		spec?: Record<string, unknown>;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const worldSpec: WorldSpec = args.spec
				? (args.spec as unknown as WorldSpec)
				: (WORLD_PRESETS[args.preset ?? 'fantasy_outpost'] ?? WORLD_PRESETS.fantasy_outpost);
			const built = buildWorld(worldSpec);
			const slug = worldSpec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'world';
			const outDir = args.dir ? userPath(args.dir) : resolve(`${this.ws.exportsDir()}/${slug}`);
			mkdirSync(outDir, { recursive: true });
			writeFileSync(resolve(outDir, `${slug}.glb`), built.glb);
			writeFileSync(resolve(outDir, `${slug}_navmesh.glb`), built.navmeshGlb);
			writeFileSync(resolve(outDir, `${slug}.tscn`), built.godotTscn, 'utf8');
			writeFileSync(resolve(outDir, `${slug}.html`), built.playableHtml, 'utf8');

			return {
				content: [
					text(
						`Built playable 3D world "${worldSpec.name}" → ${outDir}\n` +
							`• Terrain: ${built.stats.terrainTriangles.toLocaleString('en')} tris + ${built.stats.propInstances} grounded biome props\n` +
							`• Walkable NavMesh: ${built.navMesh.walkableTriangles.toLocaleString('en')} tris (${Math.round(built.navMesh.coverageRatio * 100)}% walkable)\n` +
							`• A* Path Verification (SPAWN_player → TRIGGER_goal): ${built.pathCheck.reachable ? `REACHABLE (${built.pathCheck.distanceMeters}m across ${built.pathCheck.waypoints.length} waypoints)` : 'BLOCKED'}\n` +
							`• Files: ${slug}.glb, ${slug}_navmesh.glb, ${slug}.tscn (Godot 4 NavigationRegion3D), ${slug}.html`
					)
				]
			};
		});
	}

	mixAnimationsTool(args: {
		scene: string;
		base_clip: string;
		upper_clip: string;
		output_id?: string;
		upper_weight?: number;
		engine_script?: 'godot' | 'unity';
	}): Promise<Result> {
		return wrap(async () => {
			const baseScene = this.ws.resolveScene(args.scene);
			const mixed = mixLayeredClip(baseScene, {
				id: args.output_id,
				baseClip: args.base_clip,
				upperClip: args.upper_clip,
				upperWeight: args.upper_weight
			});
			const { id, scene } = this.ws.put(args.scene, mixed.scene);
			let scriptInfo = '';
			if (args.engine_script) {
				const sm = exportStateMachine(scene, args.engine_script);
				const outPath = resolve(this.ws.exportsDir(), sm.filename);
				writeFileSync(outPath, sm.code, 'utf8');
				scriptInfo = `\nwrote ${args.engine_script} state machine: ${outPath}`;
			}
			return {
				content: [
					text(
						`mixed NLA layered clip "${mixed.clipId}" (${args.base_clip} lower-body + ${args.upper_clip} upper-body, ${mixed.trackCount} bone tracks) on scene "${id}"${scriptInfo}`
					)
				]
			};
		});
	}

	bakePhysicsTool(args: {
		scene: string;
		chunks?: number;
		blast_speed?: number;
		duration?: number;
		path?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const sceneDoc = this.ws.resolveScene(args.scene);
			const built = await buildSceneAsync(sceneDoc, { resolution: 52 });
			const sim = bakeRigidBodyDestruction(built, {
				chunks: args.chunks,
				blastSpeed: args.blast_speed,
				duration: args.duration
			});
			const slug = args.scene.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'prop';
			const outPath = args.path ? userPath(args.path) : resolve(this.ws.exportsDir(), `${slug}_shatter.glb`);
			mkdirSync(dirname(outPath), { recursive: true });
			writeFileSync(outPath, sim.glb);
			return {
				content: [
					text(
						`baked rigid-body Voronoi destruction (${sim.chunkCount} debris chunks, ${sim.frames} frames / ${sim.duration}s, clip "${sim.clipName}") → ${outPath} (${(sim.glb.byteLength / 1024).toFixed(1)} KB)`
					)
				]
			};
		});
	}

	sketchTo3DTool(args: {
		id: string;
		image_path: string;
		mode?: 'auto' | 'stack' | 'lathe' | 'biped';
		height?: number;
	}): Promise<Result> {
		return wrap(async () => {
			const pngBytes = new Uint8Array(readFileSync(userPath(args.image_path)));
			const res = sketchToScene(pngBytes, {
				name: args.id,
				mode: args.mode ?? 'auto',
				height: args.height
			});
			const { id } = this.ws.put(args.id, res.scene);
			const built = await this.ws.buildAsync(id, 52);
			const sheet = renderSheet(built, { views: ['front', 'three_quarter'], size: 300 });
			return {
				content: [
					png(sheet.png),
					text(
						`reconstructed "${id}" from 2D sketch (${res.detectedMode} mode, IoU ${res.iou}, symmetry ${res.symmetryScore}, colors ${res.dominantColors.join(', ')})\n\n` +
							formatReport(critique(built))
					)
				]
			};
		});
	}

	equipCharacterTool(args: {
		scene: string;
		items?: EquipmentItemId[];
		body_build?: BodyBuildPreset;
		accent_color?: string;
		wardrobe_kit?: boolean;
		engine?: 'godot' | 'unity';
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const baseScene = this.ws.resolveScene(args.scene);
			if (args.wardrobe_kit) {
				const kit = await generateWardrobeKit(baseScene, {
					slug: args.scene,
					engine: args.engine ?? 'godot'
				});
				const outDir = args.dir ? userPath(args.dir) : resolve(this.ws.exportsDir(), `${kit.slug}-wardrobe`);
				mkdirSync(outDir, { recursive: true });
				for (const l of kit.loadouts) {
					writeFileSync(resolve(outDir, l.glbFilename), l.glb);
					writeFileSync(resolve(outDir, l.sceneFilename), JSON.stringify(l.scene, null, 2) + '\n', 'utf8');
				}
				writeFileSync(resolve(outDir, 'wardrobe.json'), JSON.stringify(kit.manifest, null, 2) + '\n', 'utf8');
				writeFileSync(resolve(outDir, kit.engineScript.filename), kit.engineScript.code, 'utf8');
				return {
					content: [
						text(
							`exported ${kit.loadouts.length}-loadout modular RPG wardrobe kit → ${outDir}\n` +
								kit.loadouts.map((l) => `• ${l.name}: ${l.glbFilename} (${l.triangles} tris, items: ${l.items.join(', ')})`).join('\n') +
								`\n• Manifest & Controller: wardrobe.json, ${kit.engineScript.filename}`
						)
					]
				};
			}

			const equipped = equipCharacter(baseScene, {
				items: args.items ?? ['iron_helm', 'knight_sword', 'kite_shield'],
				bodyBuild: args.body_build ?? 'balanced',
				accentColor: args.accent_color
			});
			const { id } = this.ws.put(args.scene, equipped.scene);
			const built = await this.ws.buildAsync(id, 52);
			const sheet = renderSheet(built, { views: ['front', 'three_quarter'], size: 300 });
			return {
				content: [
					png(sheet.png),
					text(
						`equipped "${id}" (build: ${equipped.bodyBuild}, sockets: ${equipped.sockets.join(', ') || 'none'})\n` +
							equipped.equipped.map((e) => `• [${e.slot}] ${EQUIPMENT_CATALOG[e.itemId]?.title ?? e.itemId} → host "${e.hostPart}" (${e.partIds.join(', ')})`).join('\n') +
							'\n\n' +
							formatReport(critique(built))
					)
				]
			};
		});
	}

	buildDungeonTool(args: {
		theme?: DungeonTheme;
		rooms?: number;
		grid_cols?: number;
		grid_rows?: number;
		tile_size?: number;
		seed?: number;
		spec?: Record<string, unknown>;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			const theme = args.theme ?? 'crypt';
			const basePreset = DUNGEON_PRESETS[theme] ?? DUNGEON_PRESETS.crypt;
			const spec: DungeonSpec = args.spec
				? (args.spec as unknown as DungeonSpec)
				: {
						...basePreset,
						...(args.rooms !== undefined ? { rooms: args.rooms } : {}),
						...(args.grid_cols !== undefined ? { gridCols: args.grid_cols } : {}),
						...(args.grid_rows !== undefined ? { gridRows: args.grid_rows } : {}),
						...(args.tile_size !== undefined ? { tileSize: args.tile_size } : {}),
						...(args.seed !== undefined ? { seed: args.seed } : {})
					};
			const built = buildDungeon(spec);
			const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'dungeon';
			const outDir = args.dir ? userPath(args.dir) : resolve(this.ws.exportsDir(), slug);
			mkdirSync(outDir, { recursive: true });
			writeFileSync(resolve(outDir, `${slug}.glb`), built.glb);
			writeFileSync(resolve(outDir, `${slug}_navmesh.glb`), built.navmeshGlb);
			writeFileSync(resolve(outDir, `${slug}.tscn`), built.godotTscn, 'utf8');
			writeFileSync(resolve(outDir, `${slug}.html`), built.playableHtml, 'utf8');

			return {
				content: [
					text(
						`built modular 3D dungeon "${spec.name}" (theme: ${built.theme}) → ${outDir}\n` +
							`• Layout: ${built.rooms.length} rooms (${built.gridCols}×${built.gridRows} grid @ ${built.tileSize}m), ${built.walkableCells} walkable tiles, ${built.stats.lightCount} KHR_lights_punctual torches, ${built.stats.propCount} props\n` +
							`• Connectivity: allRoomsConnected=${built.allRoomsConnected} · A* SPAWN_player → TRIGGER_exit: ${built.exitPath.reachable ? `REACHABLE (${built.exitPath.distanceMeters}m)` : 'BLOCKED'}\n` +
							`• Files: ${slug}.glb, ${slug}_navmesh.glb (${built.stats.navmeshTriangles} tris), ${slug}.tscn (Godot 4 NavigationRegion3D + OmniLight3D), ${slug}.html`
					)
				]
			};
		});
	}

	bakeSfxTool(args: {
		preset?: SfxPresetId;
		scene?: string;
		surface?: 'stone' | 'grass' | 'metal';
		pitch?: number;
		duration?: number;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			if (args.scene) {
				const sceneDoc = this.ws.resolveScene(args.scene);
				const slug = args.scene.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'actor';
				const sheet = bakeClipAudioCueSheet(sceneDoc, { surface: args.surface });
				const outDir = args.dir ? userPath(args.dir) : resolve(this.ws.exportsDir(), `${slug}-sfx`);
				mkdirSync(outDir, { recursive: true });
				for (const w of sheet.wavFiles) {
					writeFileSync(resolve(outDir, w.filename), w.wav);
				}
				writeFileSync(resolve(outDir, `${slug}_audio_cues.gd`), sheet.godotScript, 'utf8');
				writeFileSync(resolve(outDir, `${slug}_audio_cues.cs`), sheet.unityScript, 'utf8');
				writeFileSync(resolve(outDir, `${slug}_audio_cues.js`), sheet.webAudioJs, 'utf8');
				return {
					content: [
						text(
							`baked ${sheet.wavFiles.length} 16-bit .wav SFX files & ${sheet.cues.length} animation audio cues for "${args.scene}" → ${outDir}\n` +
								sheet.cues.map((c) => `• [${c.clipId} @ ${c.timeSec}s] ${c.event} → ${c.wavFilename}`).join('\n')
						)
					]
				};
			}

			const preset = args.preset ?? 'footstep_stone';
			const sfx = synthesizeSfx(preset, { pitch: args.pitch, duration: args.duration });
			const outPath = args.dir
				? userPath(args.dir.endsWith('.wav') ? args.dir : `${args.dir}/${preset}.wav`)
				: resolve(this.ws.exportsDir(), `${preset}.wav`);
			mkdirSync(dirname(outPath), { recursive: true });
			writeFileSync(outPath, sfx.wav);
			return {
				content: [
					text(
						`synthesized 16-bit PCM WAV "${preset}" (${SFX_PRESETS[preset].title}, ${sfx.duration}s @ ${sfx.sampleRate} Hz, ${(sfx.wav.byteLength / 1024).toFixed(1)} KB) → ${outPath}`
					)
				]
			};
		});
	}

	exportUsdzTool(args: { scene: string; triangles?: number; path?: string }): Promise<Result> {
		return wrap(async () => {
			const sceneDoc = this.ws.resolveScene(args.scene);
			const built = await simplifyBuild(await buildSceneAsync(sceneDoc), { triangles: args.triangles ?? 6000 });
			const usdz = exportUsdz(built, { sceneName: sceneDoc.name });
			const slug = args.scene.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'model';
			const outPath = args.path ? userPath(args.path) : resolve(this.ws.exportsDir(), `${slug}.usdz`);
			mkdirSync(dirname(outPath), { recursive: true });
			writeFileSync(outPath, usdz);
			return {
				content: [
					text(
						`exported 64-byte aligned Apple AR Quick Look / Vision Pro USDZ → ${outPath} (${(usdz.byteLength / 1024).toFixed(1)} KB, ${built.stats.triangles.toLocaleString('en')} tris)`
					)
				]
			};
		});
	}

	exportBlenderTool(args: { scene: string; clear_existing?: boolean; path?: string }): Promise<Result> {
		return wrap(async () => {
			const sceneDoc = this.ws.resolveScene(args.scene);
			const script = exportBlenderScript(sceneDoc, {
				collectionName: sceneDoc.name,
				clearExistingScene: args.clear_existing
			});
			const slug = args.scene.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'model';
			const outPath = args.path ? userPath(args.path) : resolve(this.ws.exportsDir(), `${slug}.blender.py`);
			mkdirSync(dirname(outPath), { recursive: true });
			writeFileSync(outPath, script, 'utf8');
			return {
				content: [
					text(
						`exported editable Blender 4.x Python (bpy) scene script → ${outPath} (${(script.length / 1024).toFixed(1)} KB, ${sceneDoc.parts.length} parts)`
					)
				]
			};
		});
	}

	autopilotAssetTool(args: {
		prompt?: string;
		scene?: string;
		name?: string;
		target?: AutopilotTarget;
		equip?: EquipmentItemId[];
		body_build?: BodyBuildPreset;
		mix_locomotion_attack?: boolean;
		include_sfx?: boolean;
		max_triangles?: number;
		dir?: string;
	}): Promise<Result> {
		return wrap(async () => {
			let baseScene: SceneDoc | undefined;
			if (args.scene) {
				baseScene = this.ws.resolveScene(args.scene);
			}
			const res = await autopilotAsset({
				prompt: args.prompt,
				scene: baseScene,
				name: args.name,
				target: args.target ?? 'glb',
				equip: args.equip,
				bodyBuild: args.body_build,
				mixLocomotionAttack: args.mix_locomotion_attack,
				includeSfx: args.include_sfx,
				maxTriangles: args.max_triangles,
				renderProofCard: true
			});

			const { id } = this.ws.put(res.audit.slug, res.scene);
			const outDir = args.dir ? userPath(args.dir) : resolve(this.ws.exportsDir(), `${res.audit.slug}-${res.audit.target}`);
			mkdirSync(outDir, { recursive: true });
			for (const f of res.files) {
				const dst = resolve(outDir, f.filename);
				mkdirSync(dirname(dst), { recursive: true });
				if (typeof f.content === 'string') writeFileSync(dst, f.content, 'utf8');
				else writeFileSync(dst, f.content);
			}

			const blocks: Content[] = [];
			if (res.proofCardPng) blocks.push(png(res.proofCardPng));
			blocks.push(text(`${res.summary}\n  Workspace: "${id}" · Output folder: ${outDir}`));
			return { content: blocks };
		});
	}
}

/** JSON with sorted keys, so two equal parts compare equal whatever order their fields were written in. */
function stable(v: unknown): string {
	if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
	if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
	return JSON.stringify(v);
}

function changedParts(before: SceneDoc, after: SceneDoc): string {
	const b = new Map(before.parts.map((p) => [p.id, stable(p)]));
	const a = new Map(after.parts.map((p) => [p.id, stable(p)]));
	const added = [...a.keys()].filter((k) => !b.has(k));
	const removed = [...b.keys()].filter((k) => !a.has(k));
	const changed = [...a.keys()].filter((k) => b.has(k) && b.get(k) !== a.get(k));
	const other = (['sculpts', 'clips', 'effects', 'lights', 'cameras', 'palette', 'settings'] as const).filter((k) => stable(before[k] ?? null) !== stable(after[k] ?? null));
	const bits = [
		added.length ? `added ${added.join(', ')}` : '',
		removed.length ? `removed ${removed.join(', ')}` : '',
		changed.length ? `changed ${changed.join(', ')}` : '',
		other.length ? `also changed: ${other.join(', ')}` : ''
	].filter(Boolean);
	return bits.length ? bits.join(' · ') : 'no part changed';
}
