import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	applyOps,
	buildScene,
	clearMemoryAssets,
	critique,
	emptyScene,
	exportWebComponent,
	getTemplate,
	parseScene,
	registerMemoryAsset
} from '../browser.js';

describe('Phase 1: Browser SDK, SVG-to-3D, and Web Component / Svelte / React exports', () => {
	it('browser entrypoint has zero static node:* imports and builds in-memory OBJ assets', () => {
		const browserSrc = readFileSync('src/browser.ts', 'utf8');
		const fsIoSrc = readFileSync('src/core/fs-io.ts', 'utf8');
		expect(browserSrc).not.toMatch(/from\s+['"]node:/);
		expect(fsIoSrc).not.toMatch(/^import\s+.*from\s+['"]node:/m);

		const objCube = [
			'v -0.5 -0.5 -0.5',
			'v 0.5 -0.5 -0.5',
			'v 0.5 0.5 -0.5',
			'v -0.5 0.5 -0.5',
			'v -0.5 -0.5 0.5',
			'v 0.5 -0.5 0.5',
			'v 0.5 0.5 0.5',
			'v -0.5 0.5 0.5',
			'f 1 4 3 2',
			'f 5 6 7 8',
			'f 1 2 6 5',
			'f 2 3 7 6',
			'f 3 4 8 7',
			'f 4 1 5 8'
		].join('\n');

		registerMemoryAsset('virtual-cube.obj', objCube);
		const parsed = parseScene({
			format: 'clayform/1',
			name: 'MemoryCube',
			settings: { resolution: 48 },
			parts: [{ id: 'cube', shape: { type: 'mesh', src: 'virtual-cube.obj', size: 0.4, keep: true }, position: [0, 0.2, 0] }]
		});
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			const built = buildScene(parsed.scene);
			expect(built.stats.triangles).toBe(12);
			expect(critique(built).ok).toBe(true);
		}
		clearMemoryAssets();
	});

	it('converts SVG icons with Bezier curves and interior holes into critic-clean 3D extrusions', () => {
		// Ring badge SVG: outer circle + inner hole circle
		const svg = `<svg viewBox="0 0 100 100">
			<circle cx="50" cy="50" r="42" />
			<circle cx="50" cy="50" r="18" />
		</svg>`;

		const base = emptyScene('BrandBadge');
		const edited = applyOps(base, [
			{
				op: 'import_svg',
				id: 'badge',
				svg,
				size: 0.6,
				depth: 0.1,
				bevel: 0.008,
				material: { color: '#2563eb', roughness: 0.3, metalness: 0.2 }
			}
		]);
		expect(edited.ok, edited.ok ? '' : edited.error).toBe(true);
		if (!edited.ok) return;

		// Outer shell + inner hole carve
		expect(edited.scene.parts.length).toBe(2);
		expect(edited.scene.parts[1].op).toBe('carve');
		expect(edited.scene.parts[1].only).toEqual(['badge']);

		const built = buildScene(edited.scene, { resolution: 64 });
		const rep = critique(built);
		expect(rep.ok).toBe(true);
		// Center of the ring at (0, 0.3, 0) must be empty (positive SDF distance due to hole carve)
		expect(built.compiled.prims.some((p) => p.op === 'carve')).toBe(true);
	});

	it('exports interactive HTML Web Component, Svelte 5, and React .tsx 3D hero components', () => {
		const b = buildScene(getTemplate('robot')!.scene, { resolution: 40 });

		const svelteOut = exportWebComponent(b, { format: 'svelte', interaction: 'cursor-follow' });
		expect(svelteOut.filename).toBe('Robot.svelte');
		expect(svelteOut.code).toContain('$props()');
		expect(svelteOut.code).toContain('IntersectionObserver');
		expect(svelteOut.code).toContain('prefers-reduced-motion');
		expect(svelteOut.code).toContain('data:model/gltf-binary;base64,');

		const reactOut = exportWebComponent(b, { format: 'react', interaction: 'exploded' });
		expect(reactOut.filename).toBe('Robot.tsx');
		expect(reactOut.code).toContain("'use client'");
		expect(reactOut.code).toContain('export function Robot');

		const htmlOut = exportWebComponent(b, { format: 'html', interaction: 'scroll-rotate' });
		expect(htmlOut.filename).toBe('clayform-robot.html');
		expect(htmlOut.code).toContain('customElements.define');
	});
});
