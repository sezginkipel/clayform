import { describe, expect, it } from 'vitest';
// @ts-expect-error — gltf-validator ships without TS declarations
import validator from 'gltf-validator';
import { applyOps } from '../core/ops.js';
import { buildScene } from '../core/build.js';
import { parseScene } from '../core/schema.js';
import { critique, extractFixes } from '../critic/critics.js';
import { decodePng } from '../render/pngdecode.js';
import { bakeSpriteSheet } from '../export/spritesheet.js';
import { exportGlb } from '../export/gltf.js';
import { generateDamageStates } from '../fracture.js';
import { getTemplate } from '../templates/index.js';

describe('Phase 2: 2.5D Sprite Sheet + Normal Map Baker, GridSnap Critic, and Voronoi Fracture', () => {
	it('bakes an 8-direction isometric sprite sheet + camera-space 2D normal map + Godot .tres', () => {
		const knight = buildScene(getTemplate('knight')!.scene, { resolution: 40 });
		const res = bakeSpriteSheet(knight, {
			clips: ['walk'],
			frames: 4,
			directions: 8,
			tileSize: 48,
			pixelArt: true
		});

		expect(res.columns).toBe(4);
		expect(res.rows).toBe(8);
		expect(res.width).toBe(4 * 48);
		expect(res.height).toBe(8 * 48);
		expect(res.frames.length).toBe(32);
		expect(res.godotTres).toContain('[gd_resource type="SpriteFrames"');
		expect(res.godotTres).toContain('&"walk_sw"');

		const colorDecoded = decodePng(res.png);
		expect(colorDecoded.width).toBe(res.width);
		expect(colorDecoded.height).toBe(res.height);

		expect(res.normalPng).toBeDefined();
		const normDecoded = decodePng(res.normalPng!);
		// Corner pixel (0, 0) is transparent background with neutral flat normal [128, 128, 255, 0]
		expect(normDecoded.data[0]).toBe(128);
		expect(normDecoded.data[1]).toBe(128);
		expect(normDecoded.data[2]).toBe(255);
		expect(normDecoded.data[3]).toBe(0);

		// Verify there are opaque normal pixels inside the sheet
		let opaqueNormals = 0;
		for (let i = 3; i < normDecoded.data.length; i += 4) {
			if (normDecoded.data[i] === 255) opaqueNormals++;
		}
		expect(opaqueNormals).toBeGreaterThan(200);
	});

	it('flags off-grid modular tile footprints and snaps them onto gridSnap via suggested_ops', () => {
		const parsed = parseScene({
			format: 'clayform/1',
			name: 'MisalignedWall',
			settings: { resolution: 64, gridSnap: 2, edges: 'sharp' },
			parts: [
				{
					id: 'wall',
					shape: { type: 'box', size: [1.72, 1.5, 0.3] },
					position: [0, 0.75, 0],
					material: { color: '#80858e' }
				}
			]
		});
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;

		const b1 = buildScene(parsed.scene);
		const r1 = critique(b1);
		const offGrid = r1.issues.find((i) => i.code === 'off-grid');
		expect(offGrid).toBeDefined();

		const fixes = extractFixes(r1);
		expect(fixes.length).toBeGreaterThan(0);
		const fixed = applyOps(parsed.scene, fixes);
		expect(fixed.ok).toBe(true);
		if (!fixed.ok) return;

		const b2 = buildScene(fixed.scene);
		const r2 = critique(b2);
		expect(r2.issues.find((i) => i.code === 'off-grid')).toBeUndefined();
		expect(Math.abs(b2.max[0] - b2.min[0] - 2.0)).toBeLessThan(b2.cell * 2);
	});

	it('generates intact, damaged, and Voronoi-fractured destroyed states passing gltf-validator', async () => {
		const chest = getTemplate('chest')!.scene;
		const states = generateDamageStates(chest, { chunks: 5, severity: 0.6, seed: 7 });

		expect(states.damaged.source.sculpts!.length).toBeGreaterThan((chest.sculpts ?? []).length);
		expect(states.destroyed.meshes.length).toBe(5);

		const glbRes = exportGlb(states.destroyed, { collision: 'parts', naming: 'godot', rig: false });
		expect(glbRes.stats.colliders).toBeGreaterThanOrEqual(5);

		const vReport = await validator.validateBytes(glbRes.glb);
		expect(vReport.issues.numErrors).toBe(0);
	});
});
