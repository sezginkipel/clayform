import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	buildScene,
	decodePng,
	exportWebComponent,
	generateAgentConfigs,
	generateVariants,
	getTemplate,
	resolveWebHotspots,
	scanProjectContext
} from '../index.js';
import { createServer } from '../mcp/server.js';

describe('v0.21 — AI coding agent × game dev × 3D web workflows', () => {
	it('registers all 38 MCP tools including generate_variants and scan_project', () => {
		const dir = mkdtempSync(join(tmpdir(), 'clayform-v021-mcp-'));
		try {
			const { server } = createServer(dir);
			const registered = Object.keys((server as any)._registeredTools ?? {});
			expect(registered.length).toBeGreaterThanOrEqual(38);
			expect(registered).toContain('generate_variants');
			expect(registered).toContain('scan_project');
			expect(registered).toContain('export_web');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('generates 4 critic-clean multi-tier variants, contact sheet PNG, and optional 1-draw-call shared atlas', () => {
		const chest = getTemplate('chest');
		expect(chest).toBeTruthy();

		const batch = generateVariants(chest!.scene, {
			count: 4,
			resolution: 40,
			tileSize: 180,
			sharedAtlasSize: 256
		});

		expect(batch.variants.length).toBe(4);
		expect(batch.variants.map((v) => v.theme)).toEqual(['common', 'frost', 'ember', 'arcane']);
		for (const v of batch.variants) {
			const errors = v.report.issues.filter((i) => i.severity === 'error');
			expect(errors.length).toBe(0);
			expect(v.triangles).toBeGreaterThan(50);
			expect(v.glb.byteLength).toBeGreaterThan(200);
		}
		expect(batch.manifest.variants[3].scale).toBeGreaterThan(batch.manifest.variants[0].scale);

		const decodedSheet = decodePng(batch.contactSheetPng);
		expect(decodedSheet.width).toBe(180 * 4);
		expect(decodedSheet.height).toBe(180 + 26);

		expect(batch.kit).toBeDefined();
		expect(batch.kit!.files.length).toBe(4);
		const decodedAtlas = decodePng(batch.kit!.atlas.png);
		expect(decodedAtlas.width).toBe(256);
		expect(decodedAtlas.height).toBe(256);
	});

	it('exports scroll-story keyframes and part-anchored 3D HTML hotspots across all 5 web targets', () => {
		const robot = getTemplate('robot')!.scene;
		const built = buildScene(robot, { resolution: 40 });
		const resolved = resolveWebHotspots(built, [
			{ part: 'head', label: 'Optical Head', detail: 'Dual camera sensors' },
			{ part: 'torso', label: 'Core Chassis' }
		]);
		expect(resolved.length).toBe(2);
		expect(resolved[0].part).toBe('head');
		expect(resolved[0].anchor[1]).toBeGreaterThan(resolved[1].anchor[1]);

		for (const format of ['svelte', 'react', 'html'] as const) {
			const out = exportWebComponent(built, {
				format,
				interaction: 'scroll-story',
				hotspots: [{ part: 'head', label: 'Optical Head', detail: 'Dual camera sensors' }],
				scrollStages: [
					{ progress: 0, yaw: 0, pitch: 5, zoom: 1, explode: 0 },
					{ progress: 0.5, yaw: 90, pitch: 15, zoom: 0.9, explode: 0.2 },
					{ progress: 1, yaw: 180, pitch: -5, zoom: 1.05, explode: 0 }
				]
			});
			expect(out.resolvedHotspots.length).toBe(1);
			expect(out.code).toContain('SCROLL_STAGES');
			expect(out.code).toContain('Optical Head');
			expect(out.code).toContain('dataset.clayformHotspot');
		}

		for (const composableFormat of ['r3f', 'threlte'] as const) {
			const out = exportWebComponent(built, {
				format: composableFormat,
				interaction: 'scroll-story'
			});
			expect(out.code).toContain('SCROLL_STAGES');
		}
	});

	it('scans repositories to auto-detect Godot 4, Unity, SvelteKit/Threlte, and Next.js/R3F workflows', () => {
		const root = mkdtempSync(join(tmpdir(), 'clayform-v021-scan-'));
		try {
			// 1. Godot 4
			const godotDir = join(root, 'godot');
			mkdirSync(godotDir, { recursive: true });
			writeFileSync(join(godotDir, 'project.godot'), '[application]\nconfig/name="Dungeon"\nconfig/features=PackedStringArray("4.3")\n');
			const godotScan = scanProjectContext(godotDir);
			expect(godotScan.detectedFramework).toBe('godot-4');
			expect(godotScan.initAgentStack).toBe('godot');
			expect(godotScan.recommendedExportTool).toBe('export_prefab');

			// 2. Unity
			const unityDir = join(root, 'unity');
			mkdirSync(join(unityDir, 'Assets'), { recursive: true });
			mkdirSync(join(unityDir, 'ProjectSettings'), { recursive: true });
			const unityScan = scanProjectContext(unityDir);
			expect(unityScan.detectedFramework).toBe('unity');
			expect(unityScan.initAgentStack).toBe('unity');

			// 3. SvelteKit + Threlte
			const threlteDir = join(root, 'threlte');
			mkdirSync(threlteDir, { recursive: true });
			writeFileSync(
				join(threlteDir, 'package.json'),
				JSON.stringify({ dependencies: { '@sveltejs/kit': '^2.0.0', '@threlte/core': '^8.0.0', three: '^0.170.0' } })
			);
			const threlteScan = scanProjectContext(threlteDir);
			expect(threlteScan.detectedFramework).toBe('threlte');
			expect(threlteScan.initAgentStack).toBe('sveltekit');
			expect(threlteScan.recommendedFormat).toContain('threlte');

			// 4. Next.js + R3F
			const r3fDir = join(root, 'r3f');
			mkdirSync(r3fDir, { recursive: true });
			writeFileSync(
				join(r3fDir, 'package.json'),
				JSON.stringify({ dependencies: { next: '^15.0.0', '@react-three/fiber': '^9.0.0', three: '^0.170.0' } })
			);
			const r3fScan = scanProjectContext(r3fDir);
			expect(r3fScan.detectedFramework).toBe('r3f');
			expect(r3fScan.initAgentStack).toBe('nextjs');
			expect(r3fScan.recommendedFormat).toContain('r3f');

			// 5. IDE agent rules teach scan_project + generate_variants + scroll-story
			const configs = generateAgentConfigs({ target: 'all', stack: 'sveltekit' });
			const combined = configs.map((c) => c.content).join('\n');
			expect(combined).toContain('scan_project');
			expect(combined).toContain('generate_variants');
			expect(combined).toContain('scroll-story');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
