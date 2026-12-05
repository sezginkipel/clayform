import { describe, expect, it } from 'vitest';
// @ts-expect-error — gltf-validator ships without TS declarations
import validator from 'gltf-validator';
import {
	applyOps,
	buildScene,
	critique,
	emptyScene,
	exportPrefab,
	exportWebComponent,
	getTemplate
} from '../browser.js';

describe('v0.17.0 — biome_tile & ui_3d_icon macros, R3F/Threlte exporters, and Godot/Unity prefabs', () => {
	it('expands biome_tile macro across themes with zero critic errors and SOCKET_spawn', () => {
		for (const theme of ['forest', 'desert', 'snow', 'volcanic'] as const) {
			const base = emptyScene(`Biome ${theme}`);
			const r = applyOps(base, [
				{ op: 'add_macro', kind: 'biome_tile', id: 'tile', params: { theme, size: 4, props: 4, seed: 5 } }
			]);
			expect(r.ok).toBe(true);
			if (!r.ok) continue;

			const b = buildScene(r.scene, { resolution: 48 });
			const rep = critique(b);
			const errors = rep.issues.filter((i) => i.severity === 'error');
			expect(errors.map((e) => e.message)).toEqual([]);
			expect(b.compiled.prims.some((p) => p.part.socket === 'spawn')).toBe(true);
		}
	});

	it('expands ui_3d_icon macro across all SaaS glyphs with zero critic errors', () => {
		for (const glyph of ['lightning', 'shield', 'spark', 'analytics', 'card'] as const) {
			const base = emptyScene(`Icon ${glyph}`);
			const r = applyOps(base, [
				{ op: 'add_macro', kind: 'ui_3d_icon', id: 'hero_badge', params: { glyph, accent: '#2563eb' } }
			]);
			expect(r.ok).toBe(true);
			if (!r.ok) continue;

			const b = buildScene(r.scene, { resolution: 48 });
			const rep = critique(b);
			const errors = rep.issues.filter((i) => i.severity === 'error');
			expect(errors.map((e) => e.message)).toEqual([]);
		}
	});

	it('exports React Three Fiber (.r3f.tsx) and Threlte (.threlte.svelte) scene-graph components', () => {
		const b = buildScene(getTemplate('robot')!.scene, { resolution: 40 });

		const r3f = exportWebComponent(b, { format: 'r3f', interaction: 'cursor-follow' });
		expect(r3f.filename).toBe('Robot.r3f.tsx');
		expect(r3f.code).toContain('@react-three/fiber');
		expect(r3f.code).toContain('useFrame');
		expect(r3f.code).toContain('prefers-reduced-motion');

		const threlte = exportWebComponent(b, { format: 'threlte', interaction: 'hover-bounce' });
		expect(threlte.filename).toBe('Robot.threlte.svelte');
		expect(threlte.code).toContain('@threlte/core');
		expect(threlte.code).toContain('useTask');
		expect(threlte.code).toContain('<T.Group');
	});

	it('exports playable Godot 4 (.tscn + .gd) and Unity (Controller.cs) prefabs with Khronos-valid GLBs', async () => {
		const knightScene = getTemplate('knight')!.scene;
		const withSocket = applyOps(knightScene, [
			{ op: 'update_part', id: 'blade', set: { socket: 'weapon_tip' } }
		]);
		expect(withSocket.ok).toBe(true);
		if (!withSocket.ok) return;

		const b = buildScene(withSocket.scene, { resolution: 44 });

		const godot = exportPrefab(b, { engine: 'godot', slug: 'knight_hero' });
		expect(godot.kind).toBe('character');
		expect(godot.walkSpeed).toBeGreaterThan(0);
		expect(godot.sockets).toContain('SOCKET_weapon_tip');
		expect(godot.files.map((f) => f.filename).sort()).toEqual([
			'knight_hero.gd',
			'knight_hero.glb',
			'knight_hero.tscn'
		]);

		const gd = godot.files.find((f) => f.filename === 'knight_hero.gd')!.content as string;
		const tscn = godot.files.find((f) => f.filename === 'knight_hero.tscn')!.content as string;
		const glb = godot.files.find((f) => f.filename === 'knight_hero.glb')!.content as Uint8Array;
		expect(gd).toContain('extends CharacterBody3D');
		expect(gd).toContain(`walk_speed: float = ${godot.walkSpeed.toFixed(3)}`);
		expect(gd).toContain('func attach_to_socket');
		expect(tscn).toContain('CapsuleShape3D');
		expect(tscn).toContain('res://assets/clayform/knight_hero.glb');

		const report = await validator.validateBytes(glb);
		expect(report.issues.numErrors).toBe(0);

		const unity = exportPrefab(b, { engine: 'unity', slug: 'knight_hero' });
		const cs = unity.files.find((f) => f.filename === 'KnightHeroController.cs')!.content as string;
		expect(cs).toContain('public class KnightHeroController : MonoBehaviour');
		expect(cs).toContain(`WalkSpeed = ${unity.walkSpeed.toFixed(3)}f`);
		expect(cs).toContain('public Transform GetSocket(string socketName)');
	});
});
