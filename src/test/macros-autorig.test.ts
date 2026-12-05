import { describe, expect, it } from 'vitest';
// @ts-expect-error — gltf-validator ships without TS declarations
import validator from 'gltf-validator';
import { applyOps } from '../core/ops.js';
import { buildScene } from '../core/build.js';
import { emptyScene } from '../core/schema.js';
import { readGlb } from '../core/meshload.js';
import { critique } from '../critic/critics.js';
import { exportGlb } from '../export/gltf.js';
import { rigImportedMesh } from '../anim/autorig-mesh.js';
import { fitMultiView, silhouettePng } from '../reference.js';
import { generateAgentConfigs } from '../init-agent.js';
import { getTemplate } from '../templates/index.js';
import type { MacroKind } from '../macros.js';

describe('Phase 3: Smart Parametric Macros, Auto-Rig Imported Mesh, Multi-View Fit, and init-agent', () => {
	const kinds: MacroKind[] = ['building', 'vehicle', 'foliage', 'weapon', 'modular_wall'];

	for (const kind of kinds) {
		it(`macro "${kind}" expands, builds, and passes critics with zero errors`, () => {
			const base = emptyScene(`Macro_${kind}`);
			const res = applyOps(base, [{ op: 'add_macro', kind, id: 'm1' }]);
			expect(res.ok, res.ok ? '' : res.error).toBe(true);
			if (!res.ok) return;

			const built = buildScene(res.scene, { resolution: 56 });
			const rep = critique(built);
			const errs = rep.issues.filter((i) => i.severity === 'error');
			expect(errs).toEqual([]);
		});
	}

	it('auto-rigs a static unrigged GLB mesh with humanoid bones, hand socket, and walk/attack clips', async () => {
		// Export biped as a purely static mesh (rig: false), then read its raw triangles back via readGlb
		const staticGlb = exportGlb(buildScene(getTemplate('biped')!.scene, { resolution: 40 }), { rig: false }).glb;
		const rawTriMesh = readGlb(staticGlb);

		const riggedBuild = rigImportedMesh(rawTriMesh, {
			name: 'AutoRiggedHero',
			archetype: 'biped',
			targetSize: 1.75
		});

		const out = exportGlb(riggedBuild, { rig: true, skeleton: 'humanoid' });
		expect(out.stats.joints).toBeGreaterThan(8);
		expect(out.stats.animations).toBeGreaterThanOrEqual(5);
		expect(out.stats.sockets).toBeGreaterThanOrEqual(2);

		const vReport = await validator.validateBytes(out.glb);
		expect(vReport.issues.numErrors).toBe(0);
	});

	it('computes 3D multi-view reference fit and suggests scale ops when width/depth differ', () => {
		const targetScene = getTemplate('chest')!.scene;
		const targetBuild = buildScene(targetScene, { resolution: 48 });
		const frontPng = silhouettePng(targetBuild, 'front');
		const leftPng = silhouettePng(targetBuild, 'left');

		// Make a narrower chest and fit against the wider reference silhouettes
		const narrowRes = applyOps(targetScene, [{ op: 'update_part', id: 'box', set: { scale: [0.65, 1, 0.7] } }]);
		expect(narrowRes.ok).toBe(true);
		if (!narrowRes.ok) return;

		const narrowBuild = buildScene(narrowRes.scene, { resolution: 48 });
		const mv = fitMultiView(narrowBuild, { front: frontPng, side: leftPng });
		expect(mv.combinedIou).toBeGreaterThan(0.4);
		expect(mv.suggested_ops.length).toBeGreaterThan(0);
	});

	it('generates Cursor, Claude Skill, AGENTS.md, and .mcp.json onboarding configs', () => {
		const files = generateAgentConfigs({ target: 'all', stack: 'godot' });
		const paths = files.map((f) => f.relativePath);
		expect(paths).toContain('.cursor/rules/clayform.mdc');
		expect(paths).toContain('.claude/skills/clayform/SKILL.md');
		expect(paths).toContain('CLAYFORM-AGENTS.md');
		expect(paths).toContain('.mcp.json');
		expect(files[0].content).toContain('Godot 4');
	});
});
