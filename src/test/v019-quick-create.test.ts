import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildScene } from '../core/build.js';
import { critique } from '../critic/critics.js';
import { generateAgentConfigs } from '../init-agent.js';
import { quickCreate } from '../quick.js';

describe('v0.19.0 — Zero-Cost Prompt-to-3D (quickCreate), Multi-IDE Onboarding & MCP Registry', () => {
	it('creates a weathered cyberpunk robot with glass visor, CAD chamfer, and studio lights', () => {
		const res = quickCreate('weathered cyberpunk robot with glass visor and chamfer', { resolution: 40 });
		expect(res.base).toBe('template:robot');
		expect(res.scene.lights?.length).toBeGreaterThan(0);
		expect(res.scene.cameras?.length).toBeGreaterThan(0);
		expect(res.scene.settings?.uvMode).toBe('conformal');
		expect(res.scene.settings?.skinning).toBe('smooth');
		const torso = res.scene.parts.find((p) => p.id === 'torso');
		expect(torso?.chamfer).toBeGreaterThan(0);
		expect(torso?.material?.weathering?.edgeWear).toBeGreaterThan(0.5);
		const build = buildScene(res.scene);
		const errors = critique(build).issues.filter((i) => i.severity === 'error');
		expect(errors).toEqual([]);
	});

	it('creates a refractive glass potion bottle with KHR_materials_transmission', () => {
		const res = quickCreate('cobalt glass potion bottle with studio lighting', { resolution: 40 });
		expect(res.base).toBe('template:potion');
		const bottle = res.scene.parts.find((p) => p.id === 'bottle');
		expect(bottle?.material?.transmission).toBeGreaterThan(0.8);
		expect(bottle?.material?.ior).toBeCloseTo(1.52, 2);
		const build = buildScene(res.scene);
		expect(build.stats.triangles).toBeGreaterThan(50);
	});

	it('creates a knight with 3D fur cards and SDF body-collision cloth cape', () => {
		const res = quickCreate('royal knight with velvet cape and fur', { resolution: 40 });
		expect(res.base).toBe('template:knight');
		const cape = res.scene.parts.find((p) => p.id === 'quick_cape');
		expect(cape?.cloth?.collide).toBe(true);
		const body = res.scene.parts.find((p) => p.id === 'body');
		expect(body?.fur?.count).toBeGreaterThan(20);
		const build = buildScene(res.scene);
		expect(build.stats.triangles).toBeGreaterThan(100);
	});

	it('routes macro prompts to biome_tile and ui_3d_icon cleanly', () => {
		const tile = quickCreate('forest biome tile with studio lighting', { resolution: 36 });
		expect(tile.base).toBe('macro:biome_tile(forest)');
		expect(buildScene(tile.scene).stats.triangles).toBeGreaterThan(50);

		const icon = quickCreate('gold lightning 3D SaaS icon', { resolution: 36 });
		expect(icon.base).toBe('macro:ui_3d_icon(lightning)');
		expect(buildScene(icon.scene).stats.triangles).toBeGreaterThan(50);
	});

	it('scaffolds MCP and rule files for Cursor, Claude Code, VS Code Copilot, and Windsurf', () => {
		const files = generateAgentConfigs({ target: 'all', stack: 'godot' });
		const paths = files.map((f) => f.relativePath);
		expect(paths).toContain('.cursor/mcp.json');
		expect(paths).toContain('.cursor/rules/clayform.mdc');
		expect(paths).toContain('.vscode/mcp.json');
		expect(paths).toContain('.claude/skills/clayform/SKILL.md');
		expect(paths).toContain('.windsurf/rules/clayform.md');
		expect(paths).toContain('.mcp.json');
		expect(paths).toContain('CLAYFORM-AGENTS.md');
		const vscode = JSON.parse(files.find((f) => f.relativePath === '.vscode/mcp.json')!.content);
		expect(vscode.servers.clayform.command).toBe('npx');
	});

	it('ships a valid official MCP Registry server.json manifest matching package.json version', () => {
		const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
		const manifest = JSON.parse(readFileSync(resolve('server.json'), 'utf8'));
		expect(manifest.version).toBe(pkg.version);
		expect(manifest.packages[0].identifier).toBe('@s1444/clayform');
		expect(manifest.packages[0].version).toBe(pkg.version);
		expect(manifest.packages[0].transport.type).toBe('stdio');
	});
});
