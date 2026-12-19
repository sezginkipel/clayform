import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
	GEO_GRAPH_PRESETS,
	MATERIAL_RECIPES,
	WORLD_PRESETS,
	bakeProceduralMaterial,
	bakeRigidBodyDestruction,
	buildScene,
	buildWorld,
	decodePng,
	doctorMesh,
	encodePng,
	evaluateGeoGraph,
	export3mf,
	exportStateMachine,
	exportStl,
	getTemplate,
	mixLayeredClip,
	parseScene,
	readStl,
	renderViralShowcase,
	sketchToScene
} from '../index.js';
import { createServer } from '../mcp/server.js';

const require = createRequire(import.meta.url);
const gltfValidator = require('gltf-validator');

describe('v0.22 — Blender-rivaling geometry nodes, mesh doctor, 3D printing, playable worlds & NLA physics', () => {
	it('registers all 44 MCP tools including eval_geograph, doctor_mesh, build_world, mix_animations, bake_physics, and sketch_to_3d', () => {
		const dir = mkdtempSync(join(tmpdir(), 'clayform-v022-mcp-'));
		try {
			const { server } = createServer(dir);
			const registered = Object.keys((server as any)._registeredTools ?? {});
			expect(registered.length).toBeGreaterThanOrEqual(44);
			for (const tool of [
				'eval_geograph',
				'doctor_mesh',
				'build_world',
				'mix_animations',
				'bake_physics',
				'sketch_to_3d'
			]) {
				expect(registered).toContain(tool);
			}
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('evaluates all 6 declarative Geometry Nodes presets into valid clayform/1 scenes and respects live parameter overrides', () => {
		for (const [id, graph] of Object.entries(GEO_GRAPH_PRESETS)) {
			const evaluated = evaluateGeoGraph(graph);
			const parsed = parseScene(evaluated.scene);
			expect(parsed.ok, `preset ${id} failed schema parse: ${!parsed.ok ? parsed.error : ''}`).toBe(true);
			expect(evaluated.scene.parts.length).toBeGreaterThanOrEqual(2);
		}

		const bridgeDefault = evaluateGeoGraph(GEO_GRAPH_PRESETS.suspension_bridge);
		const bridgeHighDeck = evaluateGeoGraph(GEO_GRAPH_PRESETS.suspension_bridge, { planks: 22, sag: 1.4 });
		expect(bridgeHighDeck.scene.parts.length).toBeGreaterThan(bridgeDefault.scene.parts.length);
	});

	it('repairs, centers, grounds, decimates, auto-rigs, and exports Khronos-valid GLB + binary STL + zipped 3MF via doctorMesh', async () => {
		const chest = getTemplate('chest');
		expect(chest).toBeTruthy();
		const built = buildScene(chest!.scene, { resolution: 34, ao: false });

		const stlBytes = exportStl(built, { scaleMm: 100 });
		expect(stlBytes.byteLength).toBeGreaterThan(84);

		const parsedStl = readStl(stlBytes);
		expect(parsedStl.indices.length / 3).toBeGreaterThan(50);

		const threemfDirect = export3mf(built, { scaleMm: 100 });
		// 3MF is a ZIP archive starting with 'PK' (0x50, 0x4b)
		expect(threemfDirect[0]).toBe(0x50);
		expect(threemfDirect[1]).toBe(0x4b);

		const report = await doctorMesh(stlBytes, {
			name: 'doctored_chest',
			formatHint: 'stl',
			targetHeight: 1.2,
			targetTriangles: 600,
			generateLods: true,
			collision: 'hull',
			autoRig: 'biped'
		});

		expect(report.after.grounded).toBe(true);
		expect(report.after.centeredXZ).toBe(true);
		expect(report.after.size[1]).toBeCloseTo(1.2, 1);
		expect(report.threemf[0]).toBe(0x50);
		expect(report.threemf[1]).toBe(0x4b);

		const glbValidation = await gltfValidator.validateBytes(report.glb);
		expect(glbValidation.issues.numErrors).toBe(0);
	});

	it('composes a playable 3D world with walkable NavMesh, A* spawn-to-goal verification, Godot 4 .tscn, HTML5 world, and Khronos-valid GLBs', async () => {
		const world = buildWorld({
			...WORLD_PRESETS.fantasy_outpost,
			grid: 32
		});

		expect(world.navMesh.walkableTriangles).toBeGreaterThan(100);
		expect(world.pathCheck.reachable).toBe(true);
		expect(world.pathCheck.waypoints.length).toBeGreaterThanOrEqual(2);
		expect(world.placedProps.length).toBeGreaterThan(3);
		expect(world.godotTscn).toContain('NavigationRegion3D');
		expect(world.playableHtml).toContain('<!doctype html>');

		const worldGlbReport = await gltfValidator.validateBytes(world.glb);
		expect(worldGlbReport.issues.numErrors).toBe(0);

		const navGlbReport = await gltfValidator.validateBytes(world.navmeshGlb);
		expect(navGlbReport.issues.numErrors).toBe(0);
	});

	it('layers NLA run + attack clips, generates Godot/Unity state machines, and bakes rigid-body Voronoi shatter into a Khronos-valid animated GLB', async () => {
		const knight = getTemplate('knight');
		expect(knight).toBeTruthy();

		const mixed = mixLayeredClip(knight!.scene, {
			id: 'run_attack',
			baseClip: 'run',
			upperClip: 'attack',
			upperWeight: 0.9
		});
		expect(mixed.clipId).toBe('run_attack');
		expect(mixed.trackCount).toBeGreaterThan(2);
		expect(parseScene(mixed.scene).ok).toBe(true);

		const gdScript = exportStateMachine(mixed.scene, 'godot');
		const csScript = exportStateMachine(mixed.scene, 'unity');
		expect(gdScript.code).toContain('AnimationPlayer');
		expect(csScript.code).toContain('MonoBehaviour');

		const chestBuild = buildScene(getTemplate('chest')!.scene, { resolution: 32, ao: false });
		const sim = bakeRigidBodyDestruction(chestBuild, {
			chunks: 5,
			duration: 1.0,
			fps: 16
		});
		expect(sim.chunkCount).toBeGreaterThanOrEqual(3);
		expect(sim.frames).toBeGreaterThanOrEqual(10);

		const simReport = await gltfValidator.validateBytes(sim.glb);
		expect(simReport.issues.numErrors).toBe(0);
	});

	it('reconstructs clayform/1 from a 2D silhouette PNG, bakes procedural PBR material maps, and renders a 1200x675 4-panel showcase card', () => {
		// Draw a symmetric vase/goblet silhouette on a 64x64 transparent PNG
		const W = 64;
		const H = 64;
		const rgba = new Uint8Array(W * H * 4);
		for (let y = 8; y < 58; y++) {
			const u = (y - 8) / 50;
			const halfW = Math.round(6 + Math.sin(u * Math.PI) * 12);
			for (let x = 32 - halfW; x <= 32 + halfW; x++) {
				const o = (y * W + x) * 4;
				rgba[o] = 196;
				rgba[o + 1] = 122;
				rgba[o + 2] = 68;
				rgba[o + 3] = 255;
			}
		}
		const sketchPng = encodePng(rgba, W, H);
		const recon = sketchToScene(sketchPng, { name: 'Sketch Vase', refinePasses: 1 });
		expect(parseScene(recon.scene).ok).toBe(true);
		expect(recon.iou).toBeGreaterThan(0.25);

		const maps = bakeProceduralMaterial(MATERIAL_RECIPES.dungeon_stone, 64);
		expect(decodePng(maps.albedoPng).width).toBe(64);
		expect(decodePng(maps.normalPng).width).toBe(64);
		expect(decodePng(maps.ormPng).width).toBe(64);

		const card = renderViralShowcase(getTemplate('knight')!.scene, {
			title: 'Knight Guardian',
			promptLabel: 'medieval knight with shield and sword',
			resolution: 36
		});
		expect(card.width).toBe(1200);
		expect(card.height).toBe(675);
		const decodedCard = decodePng(card.png);
		expect(decodedCard.width).toBe(1200);
		expect(decodedCard.height).toBe(675);
	});
});
