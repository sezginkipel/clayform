import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — gltf-validator ships without TS declarations
import gltfValidator from 'gltf-validator';
import {
	buildScene,
	createStarterProject,
	critique,
	decodePng,
	exportGlb,
	FORMAT,
	getTemplate,
	HYPERREAL_TEMPLATES,
	quickCreate,
	renderBeauty,
	renderPathtraced,
	type Scene
} from '../index.js';
import { createServer } from '../mcp/server.js';

describe('v0.20 — zero-GPU CPU SAH-BVH path-tracer, photoreal templates & starter project generator', () => {
	it('registers pathtrace and create_starter_project MCP tools', () => {
		const dir = mkdtempSync(join(tmpdir(), 'clayform-v020-'));
		try {
			const { server } = createServer(dir);
			const registered = Object.keys((server as any)._registeredTools ?? {});
			expect(registered.length).toBeGreaterThanOrEqual(36);
			expect(registered).toContain('pathtrace');
			expect(registered).toContain('create_starter_project');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('traces multi-bounce Snell refraction through a refractive glass shell onto an interior colored core', () => {
		const scene: Scene = {
			format: FORMAT,
			name: 'Refractive Probe',
			settings: { resolution: 56 },
			parts: [
				{
					id: 'red_core',
					shape: { type: 'sphere', radius: 0.12 },
					position: [0, 0.22, 0],
					separate: true,
					material: { color: '#ef4444', roughness: 0.25 }
				},
				{
					id: 'glass_dome',
					shape: { type: 'sphere', radius: 0.2 },
					position: [0, 0.22, 0],
					separate: true,
					material: {
						color: '#f8fafc',
						preset: { kind: 'glass' },
						transmission: 0.96,
						ior: 1.52,
						dispersion: 0.35,
						roughness: 0.03
					}
				}
			]
		};
		const built = buildScene(scene);
		const shot = renderPathtraced(built, { width: 96, height: 96, samples: 2, env: 'studio', yaw: 0, pitch: 5 });
		expect(shot.width).toBe(96);
		expect(shot.height).toBe(96);
		const img = decodePng(shot.png);
		// Center pixel looks directly through the clear glass dome at the crimson core: red channel must exceed blue channel
		const cx = 48;
		const cy = 48;
		const idx = (cy * 96 + cx) * 4;
		expect(img.data[idx]).toBeGreaterThan(img.data[idx + 2] + 25);

		// Also verify renderBeauty({ quality: 'hyper' }) delegates cleanly to the CPU BVH path-tracer
		const hyperBeauty = renderBeauty(built, { size: 128, quality: 'hyper', samples: 1 });
		expect(hyperBeauty.width).toBe(128);
		expect(hyperBeauty.png.byteLength).toBeGreaterThan(800);
	});

	it('evaluates volumetric subsurface scattering across thin translucent jade geometry', () => {
		const mk = (subsurface: number): Scene => ({
			format: FORMAT,
			name: 'Jade Slab',
			settings: { resolution: 48 },
			parts: [
				{
					id: 'thin_fin',
					shape: { type: 'box', size: [0.24, 0.28, 0.03], rounding: 0.01 },
					position: [0, 0.16, 0],
					material: {
						color: '#064e3b',
						preset: { kind: 'jade' },
						subsurface,
						subsurfaceColor: '#34d399',
						roughness: 0.14
					}
				}
			]
		});
		const opaque = decodePng(renderPathtraced(buildScene(mk(0)), { width: 64, height: 64, samples: 1, yaw: 10, pitch: 10 }).png);
		const translucent = decodePng(
			renderPathtraced(buildScene(mk(0.95)), { width: 64, height: 64, samples: 1, yaw: 10, pitch: 10 }).png
		);
		const mid = (32 * 64 + 32) * 4;
		// Green channel at center of thin jade slab should brighten noticeably with volumetric SSS enabled
		expect(translucent.data[mid + 1]).toBeGreaterThan(opaque.data[mid + 1] + 15);
	});

	it('validates all 6 hyper-realistic studio templates (0 critic issues + Khronos glTF 2.0 valid with anisotropy & dispersion)', async () => {
		expect(HYPERREAL_TEMPLATES.length).toBe(6);
		for (const tpl of HYPERREAL_TEMPLATES) {
			const built = buildScene(tpl.scene);
			const report = critique(built);
			const problems = report.issues.filter((i) => i.severity === 'error' || i.severity === 'warn');
			expect(problems, `${tpl.id} critic issues: ${JSON.stringify(problems)}`).toHaveLength(0);

			const { glb } = exportGlb(built);
			const val = await gltfValidator.validateBytes(glb);
			expect(val.issues.numErrors, `${tpl.id} glTF errors: ${JSON.stringify(val.issues.messages)}`).toBe(0);
		}

		// Verify KHR_materials_anisotropy & KHR_materials_dispersion appear in exported glTF JSON when used
		const watchGlb = exportGlb(buildScene(getTemplate('chronograph_watch')!.scene, { resolution: 44 })).glb;
		const decanterGlb = exportGlb(buildScene(getTemplate('crystal_decanter')!.scene, { resolution: 44 })).glb;
		const textWatch = new TextDecoder().decode(watchGlb);
		const textDecanter = new TextDecoder().decode(decanterGlb);
		expect(textWatch).toContain('KHR_materials_anisotropy');
		expect(textWatch).toContain('KHR_materials_transmission');
		expect(textDecanter).toContain('KHR_materials_dispersion');
	});

	it('routes natural-language prompts to hyper-real templates via quickCreate', () => {
		expect(quickCreate('luxury mechanical chronograph watch').base).toBe('template:chronograph_watch');
		expect(quickCreate('vintage rangefinder camera').base).toBe('template:vintage_camera');
		expect(quickCreate('cut crystal perfume decanter').base).toBe('template:crystal_decanter');
	});

	it('scaffolds complete runnable starter projects for godot, unity, r3f, and sveltekit', async () => {
		for (const stack of ['godot', 'unity', 'r3f', 'sveltekit'] as const) {
			const res = await createStarterProject({ stack, template: 'studio_headphones', projectName: `demo-${stack}` });
			expect(res.stack).toBe(stack);
			expect(res.files.length).toBeGreaterThanOrEqual(4);
			expect(res.nextSteps.length).toBeGreaterThan(0);
			const hasGlb = res.files.some((f) => f.relativePath.endsWith('.glb') && f.content instanceof Uint8Array && f.content.byteLength > 500);
			expect(hasGlb).toBe(true);
		}
	});
});
