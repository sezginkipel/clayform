#!/usr/bin/env node
/**
 * clayform mcp [--workspace dir]            start the MCP server on stdio
 * clayform serve [--port 8787] [--token T]   MCP over streamable HTTP, one workspace per session
 * clayform templates                        list templates
 * clayform new <template> [-o file]         write a template as a scene file
 * clayform render <scene> [-o png] [--views a,b] [--mode parts] [--size 384]
 * clayform inspect <scene>                  critics + part summary
 * clayform export <scene> [-o out.glb] [--triangles N] [--texture 1024] [--shading flat|toon]
 * clayform kit <scene...> [-o dir] [--atlas 2048]   several models sharing one texture
 * clayform motion <scene> <clip> [-o png] [--view left]
 * clayform effect <scene> <effect> [-o png]
 * clayform view <scene|template|file.glb>    local three.js viewer (plays clips)
 * clayform guide                            print the agent manual
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { buildRig, critiqueClip, sampleClip } from './anim/rig.js';
import { expressionReport } from './anim/morph.js';
import { buildScene } from './core/build.js';
import { buildSceneAsync } from './core/parallel.js';
import { parseScene, type Scene } from './core/schema.js';
import { simplifyBuild } from './core/simplify.js';
import { applyOps } from './core/ops.js';
import { critique, extractFixes, formatReport } from './critic/critics.js';
import { exportGlb, exportObj } from './export/gltf.js';
import { validateEngineGlb } from './export/validate-engine.js';
import { GUIDE } from './guide.js';
import { renderClipStrip } from './render/motion.js';
import { LIGHTS, renderBeauty, renderTurntable, type LightPreset } from './render/beauty.js';
import type { RenderMode } from './render/raster.js';
import { renderSheet, type View } from './render/views.js';
import { describe } from './session.js';
import { getTemplate, TEMPLATES } from './templates/index.js';
import { VERSION } from './version.js';
import { bakeEffect, resolveEffect } from './vfx/effects.js';

const argv = process.argv.slice(2);
const cmd = argv[0];
const flags = new Map<string, string>();
const pos: string[] = [];
for (let i = 1; i < argv.length; i++) {
	const a = argv[i];
	if (a.startsWith('--')) flags.set(a.slice(2), argv[i + 1]?.startsWith('-') || argv[i + 1] === undefined ? 'true' : argv[++i]);
	else if (a === '-o') flags.set('out', argv[++i]);
	else pos.push(a);
}

function loadScene(path: string | undefined): Scene {
	if (!path) die('missing scene file (a .clay.json) or template id');
	const t = getTemplate(path!);
	if (t) return t.scene;
	let raw: unknown;
	try {
		raw = JSON.parse(readFileSync(path!, 'utf8'));
	} catch (e) {
		die(`cannot read ${path}: ${(e as Error).message}`);
	}
	const r = parseScene(raw);
	if (!r.ok) die(`${path} is not a valid scene:\n${r.error}`);
	return (r as { ok: true; scene: Scene }).scene;
}

function die(m: string): never {
	process.stderr.write(m + '\n');
	process.exit(1);
}

/** Like loadScene but throws instead of exiting (watch mode keeps running). */
function loadSceneSoft(path: string): Scene {
	const t = getTemplate(path);
	if (t) return t.scene;
	const r = parseScene(JSON.parse(readFileSync(path, 'utf8')));
	if (!r.ok) throw new Error(r.error);
	return r.scene;
}

const stem = (p: string) => basename(p).replace(/\.clay\.json$|\.json$/i, '');

/** The look flags shared by export and kit. */
function lookFlags() {
	const shading = flags.get('shading');
	if (shading && !['smooth', 'flat', 'toon'].includes(shading)) die('--shading is smooth, flat or toon');
	const num = (k: string) => (flags.has(k) ? Number(flags.get(k)) : undefined);
	return {
		shading: shading as 'smooth' | 'flat' | 'toon' | undefined,
		bands: num('bands'),
		outline: num('outline'),
		collision: flags.get('collision') as 'parts' | 'hull' | undefined,
		naming: flags.get('engine') as 'godot' | 'unreal' | 'unity' | undefined
	};
}

async function main() {
	switch (cmd) {
		case 'mcp': {
			const { serveStdio } = await import('./mcp/server.js');
			await serveStdio(flags.get('workspace'));
			return;
		}
		case 'serve': {
			const { serveHttp } = await import('./mcp/http.js');
			const num = (k: string) => (flags.has(k) ? Number(flags.get(k)) : undefined);
			const h = await serveHttp({
				port: num('port'),
				host: flags.get('host'),
				workspace: flags.get('workspace'),
				token: flags.get('token') ?? process.env.CLAYFORM_TOKEN,
				maxSessions: num('max-sessions'),
				idleMinutes: num('idle'),
				keep: flags.has('keep')
			});
			console.log(`Clayform MCP over HTTP at ${h.url}${flags.get('token') ?? process.env.CLAYFORM_TOKEN ? ' (bearer token required)' : ''} · one workspace per session`);
			return;
		}
		case 'templates':
			for (const t of TEMPLATES) console.log(`${t.id.padEnd(10)} ${t.title} — ${t.description}`);
			return;
		case 'new': {
			const t = getTemplate(pos[0] ?? '');
			if (!t) die(`unknown template "${pos[0] ?? ''}" — run: clayform templates`);
			const out = flags.get('out') ?? `${t!.id}.clay.json`;
			writeFileSync(out, JSON.stringify(t!.scene, null, 2));
			console.log(`wrote ${out}`);
			return;
		}
		case 'render': {
			const scene = loadScene(pos[0]);
			const b = await buildSceneAsync(scene);
			const views = flags.get('views')?.split(',').map((v) => v.trim()) as View[] | undefined;
			const sheet = renderSheet(b, { views, mode: (flags.get('mode') as RenderMode) ?? 'shaded', size: Number(flags.get('size') ?? 384) });
			const out = flags.get('out') ?? `${stem(pos[0]!)}.png`;
			writeFileSync(out, sheet.png);
			console.log(`wrote ${out} (${sheet.views.join(', ')})`);
			if (sheet.legend.length) console.log(sheet.legend.map((l) => `${l.id}=${l.color}`).join(' '));
			console.log(formatReport(critique(b)));
			return;
		}
		case 'beauty': {
			const scene = loadScene(pos[0]);
			const b = await buildSceneAsync(scene);
			const num = (k: string) => (flags.has(k) ? Number(flags.get(k)) : undefined);
			const light = flags.get('light') as LightPreset | undefined;
			if (light && !LIGHTS.includes(light)) die(`--light is ${LIGHTS.join(', ')}`);
			const turns = flags.has('turntable');
			const common = { size: num('size'), light, background: flags.get('background'), yaw: num('yaw'), pitch: num('pitch'), clip: flags.get('clip') };
			const out = flags.get('out') ?? `${stem(pos[0]!)}-${turns ? 'turntable' : 'beauty'}.png`;
			try {
				if (turns) {
					const r = renderTurntable(b, { ...common, frames: num('turntable') || undefined, seconds: num('seconds') });
					writeFileSync(out, r.png);
					console.log(`wrote ${out} · animated PNG, ${r.frames} frames of ${r.width}px, ${(r.png.length / 1024).toFixed(0)} KB`);
				} else {
					const r = renderBeauty(b, { ...common, time: num('time') });
					writeFileSync(out, r.png);
					console.log(`wrote ${out} · ${r.width}px`);
				}
			} catch (e) {
				die((e as Error).message);
			}
			return;
		}
		case 'inspect': {
			const scene = loadScene(pos[0]);
			const b = await buildSceneAsync(scene);
			console.log(describe(scene) + '\n\n' + formatReport(critique(b)));
			if (scene.clips?.length) {
				const rig = buildRig(b);
				for (const c of scene.clips) {
					const m = critiqueClip(b, rig, sampleClip(b, rig, c), scene.settings?.ground !== 'none');
					console.log(`clip ${c.id}: lowest ${(m.minY * 100).toFixed(1)} cm ${m.issues.join(' ')}`);
				}
			}
			const r = critique(b);
			process.exitCode = r.ok ? 0 : 2;
			return;
		}
		case 'export': {
			const scene = loadScene(pos[0]);
			const full = await buildSceneAsync(scene);
			const tri = flags.get('triangles');
			const b = await simplifyBuild(full, tri ? { triangles: Number(tri) } : {});
			const out = flags.get('out') ?? `${stem(pos[0]!)}.glb`;
			if (out.toLowerCase().endsWith('.obj')) writeFileSync(out, exportObj(b));
			else {
				const lods = [];
				for (const f of (flags.get('lods') ?? '').split(',').filter(Boolean).map(Number)) lods.push(await simplifyBuild(full, { triangles: Math.max(100, Math.round(b.stats.triangles * f)) }));
				const skeleton = flags.get('skeleton');
				if (skeleton && !['parts', 'humanoid', 'mixamo', 'unreal'].includes(skeleton)) die('--skeleton is parts, humanoid, mixamo or unreal');
				let r;
				try {
					r = exportGlb(b, { lods, texture: flags.has('texture') ? Number(flags.get('texture')) : undefined, skeleton: skeleton as 'parts' | undefined, ...lookFlags() });
				} catch (e) {
					die((e as Error).message);
				}
				writeFileSync(out, r.glb);
				const face = expressionReport(b, r.expressions);
				if (face) console.log(face.slice(3).split(' · ').join('\n'));
				if (r.atlas) console.log(`texture ${r.atlas.size}px · ${r.atlas.charts} charts · ${Math.round(r.atlas.coverage * 100)}% used · ${Math.round(r.atlas.texelsPerMeter)} texels per meter`);
			}
			console.log(`wrote ${out} · ${b.stats.triangles} triangles (from ${full.stats.triangles})`);
			if ((b as { simplified?: { overBudget: boolean } }).simplified?.overBudget) console.log(`over the ${tri}-triangle budget: ${b.meshes.length} meshes cannot go lower without losing parts (each keeps at least 12)`);
			return;
		}
		case 'kit': {
			if (!pos.length) die('usage: clayform kit <scene|template> [more …] [-o dir] [--atlas 2048] [--triangles N] [--embed]');
			const { exportKit } = await import('./export/kit.js');
			const { mkdirSync } = await import('node:fs');
			const dir = flags.get('out') ?? 'kit';
			const tri = flags.get('triangles');
			const items = [];
			for (const ref of pos) {
				const full = await buildSceneAsync(loadScene(ref));
				items.push({ name: stem(ref), build: await simplifyBuild(full, tri ? { triangles: Number(tri) } : {}) });
			}
			const kit = exportKit(items, { atlas: flags.has('atlas') ? Number(flags.get('atlas')) : undefined, embed: flags.has('embed'), ...lookFlags() });
			mkdirSync(dir, { recursive: true });
			if (!flags.has('embed')) writeFileSync(`${dir}/atlas.png`, kit.atlas.png);
			if (!flags.has('embed') && kit.atlas.normalPng) {
				writeFileSync(`${dir}/atlas_normal.png`, kit.atlas.normalPng);
				writeFileSync(`${dir}/atlas_orm.png`, kit.atlas.ormPng!);
			}
			for (const f of kit.files) writeFileSync(`${dir}/${f.name}.glb`, f.result.glb);
			console.log(`wrote ${kit.files.length} models to ${dir}/ · atlas ${kit.atlas.size}px, ${kit.atlas.charts} charts, ${Math.round(kit.atlas.coverage * 100)}% used`);
			return;
		}
		case 'motion': {
			const scene = loadScene(pos[0]);
			const clip = pos[1] ?? scene.clips?.[0]?.id;
			if (!clip) die('this scene has no clips');
			const b = await buildSceneAsync(scene);
			const s = renderClipStrip(b, clip!, { view: (flags.get('view') as View) ?? 'left', frames: Number(flags.get('frames') ?? 6) });
			const out = flags.get('out') ?? `${stem(pos[0]!)}-${clip}.png`;
			writeFileSync(out, s.png);
			console.log(`wrote ${out}`);
			return;
		}
		case 'effect': {
			const scene = loadScene(pos[0]);
			const id = pos[1] ?? scene.effects?.[0]?.id;
			const e = scene.effects?.find((x) => x.id === id);
			if (!e) die('this scene has no such effect');
			const fb = bakeEffect(resolveEffect(scene, e!));
			const out = flags.get('out') ?? `${stem(pos[0]!)}-${id}.png`;
			writeFileSync(out, fb.sheet);
			writeFileSync(out.replace(/\.png$/i, '') + '.json', JSON.stringify(fb.meta, null, 2));
			writeFileSync(out.replace(/\.png$/i, '') + '.preview.png', fb.preview);
			console.log(`wrote ${out}, its .json and .preview.png`);
			return;
		}
		case 'view': {
			const { serveViewer, readGlb } = await import('./viewer.js');
			const target = pos[0];
			if (!target) die('usage: clayform view <scene.clay.json | template | model.glb> [--port 5231] [--watch]');
			const isGlb = target!.toLowerCase().endsWith('.glb');
			let lastDiag: { ok: boolean; triangles: number; issues: string[]; sockets: string[] } | undefined;
			const make = async () => {
				if (isGlb) return readGlb(target!);
				const scene = loadSceneSoft(target!);
				const full = await buildSceneAsync(scene);
				const rep = critique(full);
				const b = await simplifyBuild(full, flags.get('triangles') ? { triangles: Number(flags.get('triangles')) } : {});
				lastDiag = {
					ok: rep.ok,
					triangles: b.stats.triangles,
					issues: rep.issues.filter((i) => i.severity !== 'info').map((i) => `${i.severity.toUpperCase()} [${i.code}] ${i.message}`),
					sockets: b.compiled.prims.map((p) => p.part.socket).filter(Boolean) as string[]
				};
				return exportGlb(b, { naming: (flags.get('engine') as any) ?? 'plain', collision: 'parts' }).glb;
			};
			const initialGlb = await make();
			const model = { glb: initialGlb, version: 1, error: '', diagnostics: lastDiag };
			const title = isGlb ? stem(target!) : loadSceneSoft(target!).name;
			const url = await serveViewer(model, title, Number(flags.get('port') ?? 5231));
			console.log(`viewing ${title} at ${url}${flags.has('watch') ? ' — watching for changes' : ''} (Ctrl+C to stop)`);
			if (flags.has('watch') && !getTemplate(target!)) {
				const { watchFile } = await import('node:fs');
				let busy = false;
				watchFile(target!, { interval: 400 }, async () => {
					if (busy) return;
					busy = true;
					try {
						model.glb = await make();
						model.diagnostics = lastDiag;
						model.error = '';
						model.version++;
						console.log(`reloaded (${new Date().toLocaleTimeString()})`);
					} catch (e) {
						model.error = e instanceof Error ? e.message.split(/\n/).slice(0, 3).join(' ') : String(e);
						console.log(`kept the last good version: ${model.error}`);
					} finally {
						busy = false;
					}
				});
			}
			return;
		}
		case 'eval': {
			const { evaluateBenchmarkFolder, evaluateTemplates, formatEvalReport } = await import('./eval.js');
			const engine = (flags.get('engine') ?? 'all') as 'godot' | 'unity' | 'unreal' | 'all';
			const isTemplates = flags.has('templates') || (!pos[0] && !flags.has('bench'));
			let summary;
			console.log(`Running Clayform evaluation harness (target engine: ${engine})...\n`);
			if (isTemplates) {
				const filter = flags.get('templates') && flags.get('templates') !== 'true'
					? flags.get('templates')!.split(',').map((s) => s.trim())
					: pos.length ? pos : undefined;
				summary = await evaluateTemplates(engine, filter);
			} else {
				const dir = pos[0] ?? 'bench';
				summary = await evaluateBenchmarkFolder(dir, 'bench/prompts.json', engine);
			}

			const md = formatEvalReport(summary);
			console.log(md);
			if (flags.get('out')) {
				writeFileSync(flags.get('out')!, md);
				console.log(`Wrote evaluation report to ${flags.get('out')}`);
			}
			if (flags.has('json')) {
				const jsonOut = flags.get('json-out') ?? 'eval-summary.json';
				writeFileSync(jsonOut, JSON.stringify(summary, null, 2));
				console.log(`Wrote JSON summary to ${jsonOut}`);
			}
			if (summary.failed > 0) process.exit(1);
			return;
		}
		case 'compare': {
			const { fitReference } = await import('./reference.js');
			const scene = loadScene(pos[0]);
			if (!pos[1]) die('usage: clayform compare <scene|template> <reference.png> [--view front] [-o overlay.png]');
			const fit = fitReference(await buildSceneAsync(scene), pos[1], (flags.get('view') as View) ?? 'front');
			const out = flags.get('out') ?? `${stem(pos[0]!)}-fit.png`;
			writeFileSync(out, fit.overlay);
			console.log(`IoU ${fit.iou.toFixed(2)} · overlay ${out}\n${fit.advice.map((a) => '• ' + a).join('\n')}`);
			return;
		}
		case 'layout': {
			const { buildLayout, critiqueLayout, describeLayout, exportLayoutInstancedGlb, mergeBuilds, parseLayout } = await import('./layout.js');
			if (!pos[0]) die('usage: clayform layout <file.layout.json> [--render out.png] [--export out.glb] [--instanced] [--triangles N]');
			const parsed = parseLayout(JSON.parse(readFileSync(pos[0]!, 'utf8')));
			if (!parsed.ok) die(parsed.error);
			const resolveRef = (ref: string) => loadSceneSoft(ref);
			const lb = buildLayout((parsed as { ok: true; layout: import('./layout.js').Layout }).layout, resolveRef);
			console.log(describeLayout(lb));
			for (const i of critiqueLayout(lb)) console.log(`${i.severity.toUpperCase()} [${i.code}] ${i.message}`);
			if (flags.get('render')) {
				writeFileSync(flags.get('render')!, renderSheet(lb.merged, { views: ['top', 'three_quarter'], size: 420 }).png);
				console.log(`wrote ${flags.get('render')}`);
			}
			if (flags.get('export')) {
				const simplified = new Map();
				for (const [ref, b] of lb.builds) simplified.set(ref, await simplifyBuild(b, flags.get('triangles') ? { triangles: Number(flags.get('triangles')) } : {}));
				if (flags.has('instanced')) {
					const inst = exportLayoutInstancedGlb({ ...lb, builds: simplified });
					writeFileSync(flags.get('export')!, inst.glb);
					console.log(`wrote instanced ${flags.get('export')} (${inst.stats.instances} instances sharing ${inst.stats.meshes} meshes · ${(inst.stats.bytes / 1024).toFixed(1)} KB)`);
				} else {
					writeFileSync(flags.get('export')!, exportGlb(mergeBuilds(lb, simplified), { rig: false }).glb);
					console.log(`wrote ${flags.get('export')}`);
				}
			}
			return;
		}
		case 'migrate': {
			if (!pos[0]) die('usage: clayform migrate <scene.clay.json> [-o out.clay.json]');
			let raw: unknown;
			try {
				raw = JSON.parse(readFileSync(pos[0]!, 'utf8'));
			} catch (e) {
				die(`cannot read ${pos[0]}: ${(e as Error).message}`);
			}
			const r = parseScene(raw);
			if (!r.ok) die(`${pos[0]} cannot be upgraded:\n${r.error}`);
			const ok = r as { ok: true; scene: Scene; migrated?: string[] };
			if (!ok.migrated) {
				console.log(`${pos[0]} is already ${ok.scene.format}; nothing to do`);
				return;
			}
			const out = flags.get('out') ?? pos[0]!;
			writeFileSync(out, JSON.stringify(ok.scene, null, 2));
			console.log(`wrote ${out}\n${ok.migrated.map((m) => '• ' + m).join('\n')}`);
			return;
		}
		case 'auto-fix': {
			const scene = loadScene(pos[0]);
			const b = await buildSceneAsync(scene);
			const rep = critique(b);
			const fixes = extractFixes(rep);
			if (!fixes.length) {
				console.log(`no automatic fixes needed or available for ${pos[0]}`);
				return;
			}
			const r = applyOps(scene, fixes);
			if (!r.ok) die(`failed to apply fixes: ${r.error}`);
			const out = flags.get('out') ?? pos[0]!;
			writeFileSync(out, JSON.stringify(r.scene, null, 2));
			console.log(`applied ${fixes.length} fix(es) to ${out}:\n${r.changes.join('\n')}`);
			return;
		}
		case 'validate-engine': {
			if (!pos[0]) die('usage: clayform validate-engine <file.glb> [--engine godot|unity|unreal]');
			const buf = readFileSync(pos[0]);
			const engine = (flags.get('engine') ?? 'all') as 'godot' | 'unity' | 'unreal' | 'all';
			const res = validateEngineGlb(buf, engine);
			console.log(`\nValidating ${pos[0]} for ${res.engine.toUpperCase()} compatibility:\n`);
			for (const ch of res.checks) {
				console.log(`  ${ch.passed ? '✓' : '✗'} ${ch.name}: ${ch.message}`);
			}
			const s = res.summary;
			console.log(`\nSummary:`);
			console.log(`  Meshes: ${s.meshes} · Materials: ${s.materials} · Bones: ${s.joints}`);
			if (s.sockets.length) console.log(`  Sockets: ${s.sockets.join(', ')}`);
			if (s.animations.length) console.log(`  Animations: ${s.animations.join(', ')}`);
			if (s.morphTargets.length) console.log(`  Morph Targets: ${s.morphTargets.join(', ')}`);
			if (s.colliders.length) console.log(`  Colliders: ${s.colliders.join(', ')}`);
			console.log(`\nResult: ${res.ok ? 'COMPATIBLE' : 'ISSUES DETECTED'}\n`);
			if (!res.ok) process.exit(1);
			return;
		}
		case 'sync': {
			const { syncToEngineProject } = await import('./export/engine-sync.js');
			const target = pos[0];
			const projectDir = pos[1];
			if (!target || !projectDir) {
				die('usage: clayform sync <scene.clay.json|template> <engine_project_dir> [--engine godot|unity|unreal] [--watch]');
			}
			const engine = (flags.get('engine') ?? 'godot') as 'godot' | 'unity' | 'unreal';
			const runSync = async () => {
				const scene = loadSceneSoft(target);
				const full = await buildSceneAsync(scene);
				const res = await syncToEngineProject(full, {
					projectDir,
					assetName: flags.get('name') ?? stem(target),
					engine,
					subdir: flags.get('subdir'),
					skeleton: flags.get('skeleton') as any,
					collision: (flags.get('collision') as any) ?? 'parts',
					triangles: flags.has('triangles') ? Number(flags.get('triangles')) : undefined,
					texture: flags.has('texture') ? Number(flags.get('texture')) : undefined,
					shading: flags.get('shading') as any
				});
				console.log(
					`[${new Date().toLocaleTimeString()}] synced → ${res.glbPath} (${(res.bytes / 1024).toFixed(0)} KB · ${res.triangles} tris · ${res.validation.ok ? 'engine valid' : 'warnings'})`
				);
			};
			await runSync();
			if (flags.has('watch') && !getTemplate(target)) {
				const { watchFile } = await import('node:fs');
				let busy = false;
				console.log(`watching ${target} for changes → live syncing to ${engine.toUpperCase()} project at ${projectDir}...`);
				watchFile(target, { interval: 400 }, async () => {
					if (busy) return;
					busy = true;
					try {
						await runSync();
					} catch (e) {
						console.error(`sync error: ${e instanceof Error ? e.message : String(e)}`);
					} finally {
						busy = false;
					}
				});
			}
			return;
		}
		case 'pack': {
			const { buildAssetPack } = await import('./pack.js');
			const { Workspace } = await import('./session.js');
			if (!pos[0]) die('usage: clayform pack <pack.json> [-o dir]');
			const spec = JSON.parse(readFileSync(pos[0], 'utf8'));
			const ws = new Workspace();
			const res = await buildAssetPack(ws, spec, flags.get('out'));
			console.log(`built pack "${res.name}" in ${res.dir} (${res.assets.length} assets · atlas ${res.atlasSize}px, ${(res.atlasCoverage * 100).toFixed(1)}% used)`);
			for (const a of res.assets) {
				console.log(`  • ${a.id}.glb (${(a.bytes / 1024).toFixed(0)} KB, ${a.triangles} tris)${a.autoFixed ? ` [${a.autoFixed} auto-fixed]` : ''}`);
			}
			return;
		}
		case 'svg': {
			const { svgToParts } = await import('./svg.js');
			const { emptyScene } = await import('./core/schema.js');
			if (!pos[0]) die('usage: clayform svg <icon.svg> [-o out.clay.json|out.glb] [--size 0.5] [--depth 0.08] [--color #2563eb]');
			const svgText = readFileSync(pos[0], 'utf8');
			const id = stem(pos[0]).replace(/[^a-z0-9_]+/gi, '_').toLowerCase() || 'icon';
			const scene = emptyScene(stem(pos[0]));
			scene.parts = svgToParts(svgText, {
				id,
				size: flags.has('size') ? Number(flags.get('size')) : 0.5,
				depth: flags.has('depth') ? Number(flags.get('depth')) : 0.08,
				bevel: flags.has('bevel') ? Number(flags.get('bevel')) : undefined,
				rounding: flags.has('rounding') ? Number(flags.get('rounding')) : undefined,
				material: flags.has('color') ? { color: flags.get('color')! } : { color: '#2563eb', roughness: 0.35, metalness: 0.15 }
			});
			const out = flags.get('out') ?? `${id}.clay.json`;
			if (out.endsWith('.glb')) {
				const b = await simplifyBuild(await buildSceneAsync(scene));
				writeFileSync(out, exportGlb(b).glb);
			} else {
				writeFileSync(out, JSON.stringify(scene, null, 2) + '\n');
			}
			console.log(`wrote ${out} (${scene.parts.length} extruded part${scene.parts.length === 1 ? '' : 's'})`);
			return;
		}
		case 'macros': {
			const { MACROS } = await import('./macros.js');
			for (const m of MACROS) {
				console.log(`${m.kind.padEnd(14)} ${m.summary}`);
				for (const [k, v] of Object.entries(m.params)) console.log(`                 -- ${k}: ${v}`);
			}
			return;
		}
		case 'web': {
			const { exportWebComponent } = await import('./export/web.js');
			if (!pos[0]) die('usage: clayform web <scene|template> [-o Hero.svelte|Hero.tsx|Hero.r3f.tsx|Hero.threlte.svelte|hero.html] [--format html|svelte|react|r3f|threlte] [--interaction cursor-follow|scroll-rotate|hover-bounce|exploded|orbit]');
			const scene = loadSceneSoft(pos[0]);
			const b = await simplifyBuild(await buildSceneAsync(scene), flags.has('triangles') ? { triangles: Number(flags.get('triangles')) } : {});
			const outOpt = flags.get('out');
			const fmt = (flags.get('format') ??
				(outOpt?.endsWith('.threlte.svelte')
					? 'threlte'
					: outOpt?.endsWith('.r3f.tsx')
						? 'r3f'
						: outOpt?.endsWith('.svelte')
							? 'svelte'
							: outOpt?.endsWith('.tsx') || outOpt?.endsWith('.jsx')
								? 'react'
								: 'html')) as 'html' | 'svelte' | 'react' | 'r3f' | 'threlte';
			const res = exportWebComponent(b, {
				format: fmt,
				interaction: (flags.get('interaction') ?? 'cursor-follow') as any,
				componentName: flags.get('name'),
				clip: flags.get('clip'),
				background: flags.get('background')
			});
			const dst = outOpt ?? res.filename;
			writeFileSync(dst, res.code, 'utf8');
			console.log(`wrote ${dst} (${fmt.toUpperCase()} 3D hero component · ${(res.code.length / 1024).toFixed(1)} KB)`);
			return;
		}
		case 'prefab': {
			const { exportPrefab } = await import('./export/prefab.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			if (!pos[0]) die('usage: clayform prefab <scene|template> [-o dir] [--engine godot|unity] [--kind character|prop|vehicle] [--skeleton humanoid|mixamo|unreal]');
			const scene = loadSceneSoft(pos[0]);
			const b = await simplifyBuild(await buildSceneAsync(scene), flags.has('triangles') ? { triangles: Number(flags.get('triangles')) } : {});
			const engine = (flags.get('engine') ?? 'godot') as 'godot' | 'unity';
			const res = exportPrefab(b, {
				engine,
				kind: flags.get('kind') as any,
				slug: flags.get('slug') ?? stem(pos[0]),
				godotResDir: flags.get('res-dir'),
				skeleton: flags.get('skeleton') as any
			});
			const dir = flags.get('out') ?? `${res.slug}-prefab`;
			mkdirSync(dir, { recursive: true });
			for (const f of res.files) {
				const dst = join(dir, f.filename);
				if (typeof f.content === 'string') writeFileSync(dst, f.content, 'utf8');
				else writeFileSync(dst, f.content);
			}
			console.log(`wrote ${engine.toUpperCase()} ${res.kind} prefab (${res.files.map((f) => f.filename).join(', ')}) → ${dir}`);
			return;
		}
		case 'spritesheet': {
			const { bakeSpriteSheet } = await import('./export/spritesheet.js');
			const { mkdirSync } = await import('node:fs');
			if (!pos[0]) die('usage: clayform spritesheet <scene|template> [-o dir] [--directions 8] [--tile 64] [--pitch 30] [--pixel-art]');
			const scene = loadSceneSoft(pos[0]);
			const b = await buildSceneAsync(scene);
			const res = bakeSpriteSheet(b, {
				directions: (Number(flags.get('directions') ?? 8) as 1 | 4 | 8),
				tileSize: Number(flags.get('tile') ?? 64),
				pitch: Number(flags.get('pitch') ?? 30),
				frames: flags.has('frames') ? Number(flags.get('frames')) : undefined,
				pixelArt: flags.has('pixel-art')
			});
			const dir = flags.get('out') ?? `${stem(pos[0])}-sprites`;
			mkdirSync(dir, { recursive: true });
			writeFileSync(`${dir}/spritesheet.png`, res.png);
			if (res.normalPng) writeFileSync(`${dir}/spritesheet_n.png`, res.normalPng);
			writeFileSync(`${dir}/spritesheet.json`, JSON.stringify(res.atlasJson, null, 2));
			writeFileSync(`${dir}/spritesheet.tres`, res.godotTres);
			console.log(`baked ${res.frames.length} sprite tiles (${res.width}×${res.height}px + normal map + Godot .tres) → ${dir}`);
			return;
		}
		case 'fracture': {
			const { generateDamageStates } = await import('./fracture.js');
			const { mkdirSync } = await import('node:fs');
			if (!pos[0]) die('usage: clayform fracture <scene|template> [-o dir] [--chunks 6] [--engine godot|unity|unreal]');
			const scene = loadSceneSoft(pos[0]);
			const s = stem(pos[0]);
			const dir = flags.get('out') ?? `${s}-damage`;
			mkdirSync(dir, { recursive: true });
			const naming = (flags.get('engine') ?? 'godot') as 'godot' | 'unity' | 'unreal' | 'plain';
			const states = generateDamageStates(scene, {
				chunks: Number(flags.get('chunks') ?? 6),
				severity: Number(flags.get('severity') ?? 0.5)
			});
			writeFileSync(`${dir}/${s}_intact.glb`, exportGlb(await simplifyBuild(states.intact), { collision: 'parts', naming }).glb);
			writeFileSync(`${dir}/${s}_damaged.glb`, exportGlb(await simplifyBuild(states.damaged), { collision: 'parts', naming }).glb);
			writeFileSync(`${dir}/${s}_destroyed.glb`, exportGlb(states.destroyed, { collision: 'parts', naming, rig: false }).glb);
			console.log(`wrote ${s}_intact.glb, ${s}_damaged.glb, and ${s}_destroyed.glb (${states.destroyed.meshes.length} chunks) → ${dir}`);
			return;
		}
		case 'autorig': {
			const { loadTriMesh } = await import('./core/meshload.js');
			const { rigImportedMesh } = await import('./anim/autorig-mesh.js');
			if (!pos[0]) die('usage: clayform autorig <mesh.glb|mesh.obj> [-o rigged.glb] [--archetype biped|quadruped|vehicle] [--skeleton humanoid|mixamo|unreal]');
			const tri = loadTriMesh(pos[0]);
			const rigged = rigImportedMesh(tri, {
				name: stem(pos[0]),
				archetype: (flags.get('archetype') ?? 'biped') as any,
				color: flags.get('color')
			});
			const out = flags.get('out') ?? `${stem(pos[0])}_rigged.glb`;
			const glb = exportGlb(rigged, { rig: true, skeleton: (flags.get('skeleton') ?? 'parts') as any });
			writeFileSync(out, glb.glb);
			console.log(`auto-rigged ${pos[0]} → ${out} (${glb.stats.joints} joints · ${glb.stats.animations} clips · ${glb.stats.sockets} sockets)`);
			return;
		}
		case 'retopo': {
			const { bakeHighToLow, exportQuadObj, retopologizeBuild } = await import('./core/retopo.js');
			if (!pos[0]) die('usage: clayform retopo <scene|template> [-o out.glb|out.obj] [--res 36] [--high 112] [--texture 1024]');
			const scene = loadSceneSoft(pos[0]);
			const targetResolution = flags.has('res') ? Number(flags.get('res')) : 36;
			const out = flags.get('out') ?? `${stem(pos[0])}_retopo.glb`;
			if (out.endsWith('.obj')) {
				const r = retopologizeBuild(scene, { targetResolution });
				writeFileSync(out, exportQuadObj(r), 'utf8');
				console.log(`wrote quad-dominant OBJ ${out} (${r.quadCount.toLocaleString('en')} quads + ${r.triangleCount.toLocaleString('en')} tris)`);
			} else {
				const baked = bakeHighToLow(scene, {
					targetResolution,
					highResolution: flags.has('high') ? Number(flags.get('high')) : 112,
					textureSize: flags.has('texture') ? Number(flags.get('texture')) : 1024
				});
				writeFileSync(out, baked.glb);
				const quadPath = out.replace(/\.glb$/i, '_quad.obj');
				writeFileSync(quadPath, baked.quadObj, 'utf8');
				console.log(`wrote high-to-low baked ${out} (${(baked.glb.byteLength / 1024).toFixed(1)} KB, ${baked.atlas.charts} conformal charts) + ${quadPath} (${baked.quadCount} quads)`);
			}
			return;
		}
		case 'retarget': {
			const { extractGlbClips, parseBvh, retargetToScene } = await import('./anim/retarget.js');
			if (!pos[0] || !pos[1]) die('usage: clayform retarget <scene|template> <anim.bvh|anim.glb> [-o out.glb|out.clay.json] [--clip-id mocap] [--speed 1]');
			const scene = loadSceneSoft(pos[0]);
			const animFile = pos[1];
			let sourceAnim;
			if (/\.glb$/i.test(animFile)) {
				const clips = extractGlbClips(new Uint8Array(readFileSync(animFile)));
				if (!clips.length) die(`no animations found in ${animFile}`);
				sourceAnim = clips[0];
			} else {
				sourceAnim = parseBvh(readFileSync(animFile, 'utf8'), stem(animFile));
			}
			const retargeted = retargetToScene(scene, sourceAnim, {
				clipId: flags.get('clip-id'),
				speed: flags.has('speed') ? Number(flags.get('speed')) : 1
			});
			const out = flags.get('out') ?? `${stem(pos[0])}_${retargeted.clip.id}.glb`;
			if (out.endsWith('.json')) {
				writeFileSync(out, JSON.stringify(retargeted.scene, null, 2) + '\n', 'utf8');
			} else {
				const b = await simplifyBuild(await buildSceneAsync(retargeted.scene));
				writeFileSync(out, exportGlb(b, { rig: true }).glb);
			}
			console.log(`retargeted ${animFile} → ${out} (clip "${retargeted.clip.id}", ${Object.keys(retargeted.mappedBones).length} mapped bones, strideScale ${retargeted.strideScale})`);
			return;
		}
		case 'init-agent': {
			const { generateAgentConfigs } = await import('./init-agent.js');
			const { scanProjectContext } = await import('./project-scan.js');
			const { mkdirSync } = await import('node:fs');
			const { dirname, join } = await import('node:path');
			const rootDir = flags.get('dir') ?? '.';
			const detected = scanProjectContext(rootDir);
			const chosenStack = (flags.get('stack') ?? detected.initAgentStack) as any;
			if (!flags.has('stack') && detected.detectedFramework !== 'generic') {
				console.log(`auto-detected ${detected.frameworkLabel} → configuring agent rules for "${chosenStack}"`);
			}
			const files = generateAgentConfigs({
				target: (flags.get('target') ?? 'all') as any,
				stack: chosenStack
			});
			for (const f of files) {
				const dst = join(rootDir, f.relativePath);
				mkdirSync(dirname(dst), { recursive: true });
				writeFileSync(dst, f.content, 'utf8');
				console.log(`wrote ${dst}`);
			}
			return;
		}
		case 'scan': {
			const { scanProjectContext } = await import('./project-scan.js');
			const info = scanProjectContext(pos[0] ?? flags.get('dir') ?? '.');
			console.log(`Detected stack : ${info.frameworkLabel} (${info.detectedFramework})`);
			console.log(`Asset folder   : ${info.recommendedAssetDir}`);
			console.log(`Export format  : ${info.recommendedFormat}`);
			console.log(`Recommended MCP: ${info.recommendedExportTool} (budget ~${info.triangleBudgetHint} tris)`);
			for (const step of info.agentRecipe) console.log(`  → ${step}`);
			return;
		}
		case 'variants': {
			const { generateVariants } = await import('./variants.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			if (!pos[0]) die('usage: clayform variants <scene|template> [--count 4] [--themes common,frost,ember,arcane] [--atlas 1024] [-o ./variants]');
			const sceneDoc = loadSceneSoft(pos[0]);
			const themes = flags.get('themes')?.split(',').map((s) => s.trim()).filter(Boolean) as any;
			const count = flags.has('count') ? Number(flags.get('count')) : 4;
			const sharedAtlasSize = flags.has('atlas') ? Number(flags.get('atlas')) : undefined;
			const dir = flags.get('out') ?? `./${stem(pos[0])}-variants`;
			mkdirSync(dir, { recursive: true });
			const batch = generateVariants(sceneDoc, {
				count,
				themes,
				sharedAtlasSize,
				slug: stem(pos[0])
			});
			for (const v of batch.variants) {
				writeFileSync(join(dir, v.sceneFilename), JSON.stringify(v.scene, null, 2) + '\n', 'utf8');
				writeFileSync(join(dir, v.glbFilename), v.glb);
			}
			if (batch.kit) {
				writeFileSync(join(dir, 'atlas.png'), batch.kit.atlas.png);
				for (const item of batch.kit.files) {
					writeFileSync(join(dir, `${item.name}_kit.glb`), item.result.glb);
				}
			}
			writeFileSync(join(dir, 'variants.json'), JSON.stringify(batch.manifest, null, 2) + '\n', 'utf8');
			writeFileSync(join(dir, 'variants_sheet.png'), batch.contactSheetPng);
			console.log(`generated ${batch.variants.length} critic-verified variants (${batch.variants.map((v) => v.theme).join(', ')}) → ${dir}/`);
			console.log(`  → variants_sheet.png (${batch.contactSheetWidth}×${batch.contactSheetHeight}) + variants.json${batch.kit ? ' + shared 1-draw-call atlas.png' : ''}`);
			return;
		}
		case 'create': {
			const { quickCreate } = await import('./quick.js');
			const promptText = pos.join(' ').trim();
			if (!promptText) die('usage: clayform create "<prompt>" [-o out.glb|out.clay.json] [--preview out.png] [--res 56]');
			const res = flags.has('res') ? Number(flags.get('res')) : undefined;
			const created = quickCreate(promptText, { name: flags.get('name'), resolution: res });
			const defaultSlug = created.scene.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model';
			const out = flags.get('out') ?? `${defaultSlug}.glb`;
			if (out.endsWith('.json')) {
				writeFileSync(out, JSON.stringify(created.scene, null, 2) + '\n', 'utf8');
				console.log(`${created.summary}\nwrote ${out}`);
			} else {
				const b = await simplifyBuild(await buildSceneAsync(created.scene));
				const g = exportGlb(b, { rig: true });
				writeFileSync(out, g.glb);
				console.log(`${created.summary}\nwrote ${out} (${(g.glb.byteLength / 1024).toFixed(1)} KB, ${g.stats.triangles.toLocaleString('en')} tris)`);
				if (flags.has('preview')) {
					const shot = renderBeauty(b, { light: 'studio', size: 640 });
					writeFileSync(flags.get('preview')!, shot.png);
					console.log(`wrote preview ${flags.get('preview')}`);
				}
			}
			return;
		}
		case 'demo': {
			const { exportPrefab } = await import('./export/prefab.js');
			const { exportWebComponent } = await import('./export/web.js');
			const { generateVariants } = await import('./variants.js');
			const { quickCreate } = await import('./quick.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			const dir = flags.get('out') ?? './clayform-demo';
			mkdirSync(dir, { recursive: true });

			// 1. Playable Game Character Prefab (Godot 4 .glb + .tscn + .gd)
			const knight = loadSceneSoft('knight');
			const knightBuild = await simplifyBuild(await buildSceneAsync(knight));
			const prefab = exportPrefab(knightBuild, { engine: 'godot', slug: 'knight' });
			for (const f of prefab.files) {
				const outPath = join(dir, f.filename);
				if (typeof f.content === 'string') writeFileSync(outPath, f.content, 'utf8');
				else writeFileSync(outPath, f.content);
			}
			console.log(`✓ Game Prefab: knight.glb + knight.tscn + knight.gd (walkSpeed ${prefab.walkSpeed} m/s, sockets: ${prefab.sockets.join(', ')})`);

			// 2. 4-Tier Loot Variants + Contact Sheet PNG
			const chestVars = generateVariants(loadSceneSoft('chest'), { count: 4, slug: 'loot_chest' });
			writeFileSync(join(dir, 'loot_variants.png'), chestVars.contactSheetPng);
			writeFileSync(join(dir, 'loot_variants.json'), JSON.stringify(chestVars.manifest, null, 2) + '\n', 'utf8');
			console.log(`✓ 4 Game Variants: loot_variants.png + loot_variants.json (${chestVars.variants.map((v) => v.theme).join(', ')})`);

			// 3. Interactive 3D Web Hero Component (single-file HTML with cursor-follow + part hotspots)
			const iconScene = quickCreate('gold lightning 3D SaaS icon').scene;
			const iconBuild = await simplifyBuild(await buildSceneAsync(iconScene));
			const webHero = exportWebComponent(iconBuild, {
				format: 'html',
				interaction: 'cursor-follow',
				hotspots: [{ part: iconScene.parts[0]?.id ?? 'base', label: 'Zero-Backend 3D Hero' }]
			});
			writeFileSync(join(dir, 'hero-3d.html'), webHero.code, 'utf8');
			console.log(`✓ 3D Web Hero: hero-3d.html (${(webHero.code.length / 1024).toFixed(1)} KB drop-in interactive Custom Element)`);

			console.log(`\nAgent × Game × Web demo bundle ready in ${dir}/\nTip: open hero-3d.html in any browser, or run "npx @s1444/clayform view ${join(dir, 'knight.glb')}"`);
			return;
		}
		case 'pathtrace': {
			const { renderPathtraced } = await import('./render/pathtrace.js');
			if (!pos[0]) die('usage: clayform pathtrace <scene|template> [-o out.png] [--size 768] [--samples 4] [--env studio|dramatic_dark|sunset|cyber_neon] [--background studio|transparent|#rrggbb] [--yaw 34] [--pitch 20] [--aperture 0.01]');
			const sceneDoc = loadSceneSoft(pos[0]);
			const b = await buildSceneAsync(sceneDoc);
			const size = flags.has('size') ? Number(flags.get('size')) : 768;
			const samples = flags.has('samples') ? Number(flags.get('samples')) : 4;
			const out = flags.get('out') ?? `${stem(pos[0])}_raytraced.png`;
			const shot = renderPathtraced(b, {
				width: size,
				height: size,
				samples,
				env: (flags.get('env') ?? 'studio') as any,
				background: flags.get('background') ?? 'studio',
				yaw: flags.has('yaw') ? Number(flags.get('yaw')) : 34,
				pitch: flags.has('pitch') ? Number(flags.get('pitch')) : 20,
				aperture: flags.has('aperture') ? Number(flags.get('aperture')) : 0,
				clip: flags.get('clip'),
				time: flags.has('time') ? Number(flags.get('time')) : undefined,
				cameraId: flags.get('camera')
			});
			writeFileSync(out, shot.png);
			console.log(`wrote CPU ray-traced studio photo ${out} (${shot.width}×${shot.height}, ${samples} spp)`);
			return;
		}
		case 'init-project': {
			const { createStarterProject } = await import('./starter.js');
			const { mkdirSync } = await import('node:fs');
			const { dirname, join } = await import('node:path');
			const stack = (flags.get('stack') ?? pos[0] ?? 'r3f') as any;
			if (!['godot', 'unity', 'r3f', 'sveltekit'].includes(stack)) {
				die('usage: clayform init-project [--stack godot|unity|r3f|sveltekit] [--template knight] [-o ./my-3d-app]');
			}
			const dir = flags.get('out') ?? `./clayform-${stack}-starter`;
			const res = await createStarterProject({
				stack,
				template: flags.get('template'),
				projectName: flags.get('name')
			});
			for (const f of res.files) {
				const dst = join(dir, f.relativePath);
				mkdirSync(dirname(dst), { recursive: true });
				if (typeof f.content === 'string') writeFileSync(dst, f.content, 'utf8');
				else writeFileSync(dst, f.content);
			}
			console.log(`Scaffolded ${res.stack} starter "${res.projectName}" (${res.files.length} files) in ${dir}/`);
			for (const step of res.nextSteps) console.log(`  → ${step}`);
			return;
		}
		case 'guide':
			console.log(GUIDE);
			return;
		case 'geonodes': {
			const { evaluateGeoGraph, GEO_GRAPH_PRESETS } = await import('./geonodes.js');
			const target = pos[0] ?? 'list';
			if (target === 'list') {
				for (const [k, g] of Object.entries(GEO_GRAPH_PRESETS)) {
					console.log(`${k} — ${g.name} (params: ${Object.keys(g.params).join(', ')})`);
				}
				return;
			}
			const graphDoc = GEO_GRAPH_PRESETS[target] ?? JSON.parse(readFileSync(target, 'utf8'));
			const overrides: Record<string, number | string | boolean> = {};
			if (flags.has('params')) {
				Object.assign(overrides, JSON.parse(flags.get('params')!));
			}
			const evaluated = evaluateGeoGraph(graphDoc, overrides);
			const out = flags.get('out') ?? `${target.replace(/[^a-z0-9_-]/gi, '_')}.glb`;
			if (out.endsWith('.json')) {
				writeFileSync(out, JSON.stringify(evaluated.scene, null, 2) + '\n', 'utf8');
				console.log(`evaluated ${evaluated.nodeCount} nodes → ${evaluated.generatedParts} parts → ${out}`);
			} else {
				const b = await simplifyBuild(await buildSceneAsync(evaluated.scene));
				const g = exportGlb(b, { collision: 'parts', naming: 'godot' });
				writeFileSync(out, g.glb);
				console.log(`evaluated ${evaluated.nodeCount} nodes → ${g.stats.triangles.toLocaleString('en')} tris → ${out}`);
			}
			return;
		}
		case 'doctor':
		case 'print': {
			const { doctorMesh } = await import('./mesh-doctor.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			if (!pos[0]) die('usage: clayform doctor <mesh.glb|mesh.obj|mesh.stl|template> [-o ./doctored] [--triangles 4000] [--autorig biped|quadruped|vehicle] [--scale-mm 100]');
			let inputBytes: Uint8Array;
			let nameStem = stem(pos[0]);
			let formatHint: 'glb' | 'obj' | 'stl' | undefined;
			const tpl = TEMPLATES.find((t) => t.id === pos[0]);
			if (tpl) {
				const b = await buildSceneAsync(tpl.scene, { resolution: 56 });
				inputBytes = exportGlb(b).glb;
				nameStem = tpl.id;
				formatHint = 'glb';
			} else {
				inputBytes = new Uint8Array(readFileSync(pos[0]));
				const low = pos[0].toLowerCase();
				if (low.endsWith('.glb')) formatHint = 'glb';
				else if (low.endsWith('.obj')) formatHint = 'obj';
				else if (low.endsWith('.stl')) formatHint = 'stl';
			}
			const res = await doctorMesh(inputBytes, {
				name: nameStem,
				formatHint,
				targetTriangles: flags.has('triangles') ? Number(flags.get('triangles')) : undefined,
				targetHeight: flags.has('height') ? Number(flags.get('height')) : undefined,
				autoRig: flags.get('autorig') as any,
				engineNaming: (flags.get('engine') as any) ?? 'godot',
				printScaleMm: flags.has('scale-mm') ? Number(flags.get('scale-mm')) : 100
			});
			const outDir = flags.get('out') ?? `./${nameStem}-doctored`;
			mkdirSync(outDir, { recursive: true });
			writeFileSync(join(outDir, `${nameStem}.glb`), res.glb);
			writeFileSync(join(outDir, `${nameStem}.stl`), res.stl);
			writeFileSync(join(outDir, `${nameStem}.3mf`), res.threemf);
			console.log(res.summary);
			console.log(`wrote ${outDir}/${nameStem}.glb, ${nameStem}.stl, ${nameStem}.3mf`);
			return;
		}
		case 'world': {
			const { buildWorld, WORLD_PRESETS } = await import('./world.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			const target = pos[0] ?? 'fantasy_outpost';
			const spec = WORLD_PRESETS[target] ?? JSON.parse(readFileSync(target, 'utf8'));
			const built = buildWorld(spec);
			const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'world';
			const dir = flags.get('out') ?? `./${slug}`;
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, `${slug}.glb`), built.glb);
			writeFileSync(join(dir, `${slug}_navmesh.glb`), built.navmeshGlb);
			writeFileSync(join(dir, `${slug}.tscn`), built.godotTscn, 'utf8');
			writeFileSync(join(dir, `${slug}.html`), built.playableHtml, 'utf8');
			console.log(`built world "${spec.name}" → ${dir}/ (${built.navMesh.walkableTriangles} walkable NavMesh tris, A* path: ${built.pathCheck.reachable ? `${built.pathCheck.distanceMeters}m` : 'blocked'})`);
			return;
		}
		case 'shatter': {
			const { bakeRigidBodyDestruction } = await import('./anim/nla-physics.js');
			if (!pos[0]) die('usage: clayform shatter <scene|template> [-o out_shatter.glb] [--chunks 7]');
			const sceneDoc = loadSceneSoft(pos[0]);
			const built = await buildSceneAsync(sceneDoc, { resolution: 52 });
			const sim = bakeRigidBodyDestruction(built, {
				chunks: flags.has('chunks') ? Number(flags.get('chunks')) : 7
			});
			const out = flags.get('out') ?? `${stem(pos[0])}_shatter.glb`;
			writeFileSync(out, sim.glb);
			console.log(`baked ${sim.chunkCount}-chunk Voronoi rigid-body destruction (${sim.frames} frames) → ${out}`);
			return;
		}
		case 'sketch': {
			const { sketchToScene } = await import('./sketch-to-3d.js');
			if (!pos[0]) die('usage: clayform sketch <drawing.png> [-o out.clay.json|out.glb] [--mode auto|stack|lathe|biped]');
			const pngBytes = new Uint8Array(readFileSync(pos[0]));
			const res = sketchToScene(pngBytes, {
				name: stem(pos[0]),
				mode: (flags.get('mode') as any) ?? 'auto'
			});
			const out = flags.get('out') ?? `${stem(pos[0])}.clay.json`;
			if (out.endsWith('.glb')) {
				const b = await simplifyBuild(await buildSceneAsync(res.scene));
				writeFileSync(out, exportGlb(b, { rig: true }).glb);
			} else {
				writeFileSync(out, JSON.stringify(res.scene, null, 2) + '\n', 'utf8');
			}
			console.log(`reconstructed 3D scene (${res.detectedMode}, IoU ${res.iou}) → ${out}`);
			return;
		}
		case 'showcase-card': {
			const { renderViralShowcase } = await import('./showcase-card.js');
			if (!pos[0]) die('usage: clayform showcase-card <scene|template> [-o showcase.png] [--prompt "..."]');
			const sceneDoc = loadSceneSoft(pos[0]);
			const card = renderViralShowcase(sceneDoc, { promptLabel: flags.get('prompt') });
			const out = flags.get('out') ?? `${stem(pos[0])}-showcase.png`;
			writeFileSync(out, card.png);
			console.log(`wrote 1200×675 4-panel showcase card → ${out}`);
			return;
		}
		case 'equip': {
			const { equipCharacter, generateWardrobeKit, EQUIPMENT_CATALOG } = await import('./character-kit.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			if (!pos[0] || pos[0] === 'list') {
				for (const item of Object.values(EQUIPMENT_CATALOG)) {
					console.log(`${item.id} [${item.slot}] — ${item.title}`);
				}
				return;
			}
			const sceneDoc = loadSceneSoft(pos[0]);
			if (flags.has('wardrobe')) {
				const kit = await generateWardrobeKit(sceneDoc, {
					slug: stem(pos[0]),
					engine: (flags.get('engine') as any) ?? 'godot'
				});
				const dir = flags.get('out') ?? `./${kit.slug}-wardrobe`;
				mkdirSync(dir, { recursive: true });
				for (const l of kit.loadouts) {
					writeFileSync(join(dir, l.glbFilename), l.glb);
					writeFileSync(join(dir, l.sceneFilename), JSON.stringify(l.scene, null, 2) + '\n', 'utf8');
				}
				writeFileSync(join(dir, 'wardrobe.json'), JSON.stringify(kit.manifest, null, 2) + '\n', 'utf8');
				writeFileSync(join(dir, kit.engineScript.filename), kit.engineScript.code, 'utf8');
				console.log(`exported ${kit.loadouts.length}-loadout wardrobe kit → ${dir}/`);
				return;
			}
			const items = (flags.get('items') ?? 'iron_helm,knight_sword,kite_shield')
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean) as any;
			const eq = equipCharacter(sceneDoc, {
				items,
				bodyBuild: (flags.get('build') as any) ?? 'balanced',
				accentColor: flags.get('accent')
			});
			const out = flags.get('out') ?? `${stem(pos[0])}_equipped.glb`;
			if (out.endsWith('.json')) {
				writeFileSync(out, JSON.stringify(eq.scene, null, 2) + '\n', 'utf8');
			} else {
				const b = await simplifyBuild(await buildSceneAsync(eq.scene));
				writeFileSync(out, exportGlb(b, { rig: true }).glb);
			}
			console.log(`equipped ${eq.equipped.length} modular items (sockets: ${eq.sockets.join(', ')}) → ${out}`);
			return;
		}
		case 'dungeon': {
			const { buildDungeon, DUNGEON_PRESETS } = await import('./dungeon.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			const target = (pos[0] ?? flags.get('theme') ?? 'crypt') as keyof typeof DUNGEON_PRESETS;
			const baseSpec = DUNGEON_PRESETS[target] ?? DUNGEON_PRESETS.crypt;
			const spec = {
				...baseSpec,
				...(flags.has('rooms') ? { rooms: Number(flags.get('rooms')) } : {}),
				...(flags.has('seed') ? { seed: Number(flags.get('seed')) } : {})
			};
			const built = buildDungeon(spec);
			const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'dungeon';
			const dir = flags.get('out') ?? `./${slug}`;
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, `${slug}.glb`), built.glb);
			writeFileSync(join(dir, `${slug}_navmesh.glb`), built.navmeshGlb);
			writeFileSync(join(dir, `${slug}.tscn`), built.godotTscn, 'utf8');
			writeFileSync(join(dir, `${slug}.html`), built.playableHtml, 'utf8');
			console.log(`built modular 3D dungeon "${spec.name}" (${built.rooms.length} rooms, A* ${built.exitPath.distanceMeters}m) → ${dir}/`);
			return;
		}
		case 'sfx': {
			const { synthesizeSfx, bakeClipAudioCueSheet, SFX_PRESETS } = await import('./sfx.js');
			const { mkdirSync } = await import('node:fs');
			const { join } = await import('node:path');
			const target = pos[0] ?? 'list';
			if (target === 'list') {
				for (const p of Object.values(SFX_PRESETS)) {
					console.log(`${p.id} (${p.defaultDuration}s) — ${p.title}: ${p.description}`);
				}
				return;
			}
			if (target in SFX_PRESETS) {
				const sfx = synthesizeSfx(target as any, {
					pitch: flags.has('pitch') ? Number(flags.get('pitch')) : undefined,
					duration: flags.has('duration') ? Number(flags.get('duration')) : undefined
				});
				const out = flags.get('out') ?? `${target}.wav`;
				writeFileSync(out, sfx.wav);
				console.log(`synthesized 16-bit PCM WAV ${out} (${sfx.duration}s @ ${sfx.sampleRate} Hz)`);
				return;
			}
			const sceneDoc = loadSceneSoft(target);
			const sheet = bakeClipAudioCueSheet(sceneDoc, { surface: (flags.get('surface') as any) ?? 'stone' });
			const dir = flags.get('out') ?? `./${stem(target)}-sfx`;
			mkdirSync(dir, { recursive: true });
			for (const w of sheet.wavFiles) writeFileSync(join(dir, w.filename), w.wav);
			writeFileSync(join(dir, `${stem(target)}_audio_cues.gd`), sheet.godotScript, 'utf8');
			writeFileSync(join(dir, `${stem(target)}_audio_cues.cs`), sheet.unityScript, 'utf8');
			writeFileSync(join(dir, `${stem(target)}_audio_cues.js`), sheet.webAudioJs, 'utf8');
			console.log(`baked ${sheet.wavFiles.length} .wav files & ${sheet.cues.length} animation cues → ${dir}/`);
			return;
		}
		case 'usdz': {
			const { exportUsdz } = await import('./export/usdz-blender.js');
			if (!pos[0]) die('usage: clayform usdz <scene|template> [-o model.usdz] [--triangles 6000]');
			const sceneDoc = loadSceneSoft(pos[0]);
			const b = await simplifyBuild(await buildSceneAsync(sceneDoc), {
				triangles: flags.has('triangles') ? Number(flags.get('triangles')) : 6000
			});
			const usdz = exportUsdz(b, { sceneName: sceneDoc.name });
			const out = flags.get('out') ?? `${stem(pos[0])}.usdz`;
			writeFileSync(out, usdz);
			console.log(`wrote 64-byte aligned Apple AR / Vision Pro USDZ → ${out} (${(usdz.byteLength / 1024).toFixed(1)} KB)`);
			return;
		}
		case 'blender': {
			const { exportBlenderScript } = await import('./export/usdz-blender.js');
			if (!pos[0]) die('usage: clayform blender <scene|template> [-o model.blender.py] [--clear]');
			const sceneDoc = loadSceneSoft(pos[0]);
			const py = exportBlenderScript(sceneDoc, {
				collectionName: sceneDoc.name,
				clearExistingScene: flags.has('clear')
			});
			const out = flags.get('out') ?? `${stem(pos[0])}.blender.py`;
			writeFileSync(out, py, 'utf8');
			console.log(`wrote editable Blender 4.x Python scene script → ${out}`);
			return;
		}
		case 'autopilot': {
			const { autopilotAsset } = await import('./autopilot.js');
			const { mkdirSync } = await import('node:fs');
			const { dirname, join } = await import('node:path');
			const promptOrTpl = pos.join(' ').trim();
			if (!promptOrTpl) die('usage: clayform autopilot "<prompt|template>" [--target godot|unity|svelte|react|usdz|blender|glb] [--equip iron_helm,knight_sword] [--sfx] [-o ./out]');
			const isTpl = TEMPLATES.some((t) => t.id === promptOrTpl);
			const equip = flags.get('equip')?.split(',').map((s) => s.trim()).filter(Boolean) as any;
			const res = await autopilotAsset({
				template: isTpl ? promptOrTpl : undefined,
				prompt: isTpl ? undefined : promptOrTpl,
				target: (flags.get('target') as any) ?? 'godot',
				equip,
				mixLocomotionAttack: flags.has('nla'),
				includeSfx: flags.has('sfx'),
				maxTriangles: flags.has('triangles') ? Number(flags.get('triangles')) : 4500
			});
			const dir = flags.get('out') ?? `./${res.audit.slug}-${res.audit.target}`;
			mkdirSync(dir, { recursive: true });
			for (const f of res.files) {
				const dst = join(dir, f.filename);
				mkdirSync(dirname(dst), { recursive: true });
				if (typeof f.content === 'string') writeFileSync(dst, f.content, 'utf8');
				else writeFileSync(dst, f.content);
			}
			console.log(res.summary);
			console.log(`wrote bundle → ${dir}/`);
			return;
		}
		case '--version':
		case '-v':
		case 'version':
			console.log(VERSION);
			return;
		default:
			console.log(`clayform ${VERSION} — agent-native 3D workshop & 50-tool MCP server for games and websites

  clayform mcp [--workspace dir]        start the MCP server (stdio) for Claude Code, Cursor, VS Code, Windsurf
  clayform init-agent [--target cursor|claude|vscode|windsurf|all] [--stack godot|unity|unreal|sveltekit|nextjs|threejs]
                                        auto-detects your repo stack and writes MCP + agent rule files
  clayform scan [dir]                   detect repo engine/framework and print recommended 3D export recipe
  clayform autopilot "<prompt|template>" [--target godot|unity|svelte|react|usdz|blender|glb] [--equip ...] [--sfx] [-o dir]
                                        1-call closed-loop creation + self-healing critics + export + 4-panel proof card
  clayform create "<prompt>" [-o out.glb|out.clay.json] [--preview out.png]   instant zero-cost prompt-to-3D asset
  clayform equip <scene|template|list> [--items iron_helm,knight_sword,kite_shield] [--wardrobe] [-o out.glb]
  clayform dungeon [crypt|scifi_station|castle_keep|cyber_arena] [--rooms 6] [-o dir]   modular 3D dungeon + NavMesh
  clayform sfx <list|preset|scene> [-o out.wav|dir] [--surface stone|grass|metal]       16-bit WAV SFX & animation cues
  clayform usdz <scene|template> [-o out.usdz]                                          64-byte aligned Apple AR / Vision Pro
  clayform blender <scene|template> [-o out.blender.py]                                 editable Blender 4.x Python script
  clayform geonodes [list|<preset|graph.json>] [-o out.glb|out.clay.json] [--params '{"sag":0.5}']   Geometry Nodes graph
  clayform doctor <file.glb|.obj|.stl|template> [-o dir] [--triangles N] [--autorig biped]           repair + LODs + .stl/.3mf
  clayform world [fantasy_outpost|island_sanctuary|<world.json>] [-o dir]                            terrain + walkable NavMesh + Godot .tscn
  clayform shatter <scene|template> [-o out_shatter.glb] [--chunks 7]                                baked rigid-body Voronoi physics GLB
  clayform sketch <drawing.png> [-o out.clay.json|out.glb] [--mode auto|stack|lathe|biped]           zero-cost 2D PNG sketch to 3D
  clayform showcase-card <scene|template> [-o showcase.png]                                          1200x675 4-panel social proof card
  clayform variants <scene|template> [--count 4] [--themes common,frost,ember,arcane] [--atlas 1024] [-o ./variants]
                                        generate multi-tier game/web variants + contact sheet + variants.json
  clayform demo [-o ./clayform-demo]    generate a Godot prefab + 4 loot variants + interactive 3D web hero in seconds
  clayform init-project [--stack godot|unity|r3f|sveltekit] [--template knight] [-o ./my-3d-app]
  clayform templates                    list all 53 templates (including 6 hyper-real studio assets)
  clayform macros                       list parametric macro builders (building, vehicle, foliage, weapon, modular_wall, biome_tile, ui_3d_icon)
  clayform new <template> [-o file]     write a template as a .clay.json
  clayform svg <icon.svg> [-o out.clay.json|out.glb] [--size 0.5] [--depth 0.08]   convert 2D SVG icon/logo to 3D
  clayform web <scene|template> [-o Hero.svelte|Hero.tsx|Hero.r3f.tsx|Hero.threlte.svelte|hero.html] [--interaction cursor-follow|scroll-rotate|hover-bounce|exploded]
  clayform prefab <scene|template> [-o dir] [--engine godot|unity] [--kind character|prop|vehicle]   playable .tscn + .gd / C# controller
  clayform retopo <scene|template> [-o out.glb|out.obj] [--res 36] [--high 112] [--texture 1024]     quad retopo + high-to-low normal bake
  clayform retarget <scene|template> <anim.bvh|anim.glb> [-o out.glb|out.clay.json] [--clip-id id]   retarget BVH MoCap or Mixamo GLB
  clayform spritesheet <scene|template> [-o dir] [--directions 8] [--tile 64] [--pixel-art]   2.5D sprites + normal map + Godot .tres
  clayform fracture <scene|template> [-o dir] [--chunks 6] [--engine godot|unity|unreal]      intact/damaged/destroyed Voronoi chunks
  clayform autorig <mesh.glb|.obj> [-o rigged.glb] [--archetype biped|quadruped|vehicle] [--skeleton humanoid|mixamo|unreal]
  clayform render <scene|template> [-o out.png] [--views front,left] [--mode parts] [--size 384]
  clayform beauty <scene|template> [-o out.png] [--light studio|sunset|overcast|night] [--background transparent|#rrggbb]
                 [--size 1024] [--yaw 35] [--pitch 18] [--clip walk] [--turntable 36 --seconds 4]   presentation render
  clayform inspect <scene|template>     part summary + critics (exit 2 on errors)
  clayform export <scene|template> [-o out.glb|.obj] [--triangles N] [--lods 0.5,0.2] [--collision parts|hull] [--engine godot|unreal|unity]
                 [--texture 1024] [--shading flat|toon] [--bands 3] [--outline 0.01] [--skeleton humanoid|mixamo|unreal]
  clayform sync <scene> <project_dir> [--engine godot|unity|unreal] [--watch]   live-sync GLB + sidecar into game engine
  clayform pack <pack.json> [-o dir]    build a multi-asset biome kit with shared atlas and settled layout
  clayform kit <scene|template> [more …] [-o dir] [--atlas 2048] [--embed]   one shared texture atlas
  clayform motion <scene> [clip] [-o out.png] [--view left]
  clayform effect <scene> [effect] [-o out.png]
  clayform auto-fix <scene> [-o out.clay.json]   automatically apply fixes suggested by critics
  clayform validate-engine <file.glb> [--engine godot|unity|unreal]   verify bones, sockets and anims
  clayform eval [--templates] [--bench dir] [--engine godot|unity|unreal]   automated test harness
  clayform view <scene|template|file.glb> [--port 5231] [--watch]   three.js viewer, live reload
  clayform compare <scene> <ref.png> [--view front] [-o overlay.png]   fit to a reference image
  clayform layout <file.layout.json> [--render out.png] [--export out.glb] [--instanced]   place many objects
  clayform migrate <scene.clay.json> [-o out]   upgrade a file written in an older format
  clayform guide                        the manual agents read`);
	}
}

main().catch((e) => die(e instanceof Error ? e.stack ?? e.message : String(e)));
