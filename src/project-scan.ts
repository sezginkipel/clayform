/**
 * Automatic Project Context Scanner (`scanProjectContext`).
 *
 * When an AI coding agent (Claude Code, Cursor, VS Code Copilot, Windsurf)
 * runs inside a user's existing game or web repository, `scan_project` /
 * `clayform scan` detects the exact engine or web framework, recommends the
 * canonical asset directory, triangle budget, and exact Clayform MCP workflow
 * — eliminating back-and-forth setup questions.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectStack } from './init-agent.js';

export type DetectedFramework =
	| 'godot-4'
	| 'unity'
	| 'unreal'
	| 'threlte'
	| 'sveltekit'
	| 'r3f'
	| 'nextjs'
	| 'astro'
	| 'threejs'
	| 'generic';

export interface ProjectScanResult {
	rootDir: string;
	detectedFramework: DetectedFramework;
	initAgentStack: ProjectStack;
	frameworkLabel: string;
	recommendedAssetDir: string;
	recommendedExportTool: 'export_prefab' | 'sync_engine' | 'export_web' | 'export';
	recommendedFormat: string;
	triangleBudgetHint: number;
	signals: string[];
	agentRecipe: string[];
}

export function scanProjectContext(dir = '.'): ProjectScanResult {
	const rootDir = resolve(dir);
	const signals: string[] = [];

	// 1. Godot 4 (`project.godot`)
	if (existsSync(join(rootDir, 'project.godot'))) {
		signals.push('project.godot');
		return {
			rootDir,
			detectedFramework: 'godot-4',
			initAgentStack: 'godot',
			frameworkLabel: 'Godot Engine 4',
			recommendedAssetDir: 'assets/3d',
			recommendedExportTool: 'export_prefab',
			recommendedFormat: 'godot (.glb + .tscn + .gd)',
			triangleBudgetHint: 4500,
			signals,
			agentRecipe: [
				'Call `quick_create` or `new_scene` + `edit` to build the asset, then inspect with `render` (`mode: "parts"`) and `auto_fix`.',
				'Call `export_prefab` with `{ engine: "godot", dir: "assets/3d" }` for playable CharacterBody3D/RigidBody3D `.tscn` + `.gd` scripts calibrated to walk speed (zero foot sliding).',
				'Need enemy/loot tiers? Call `generate_variants` with `shared_atlas: 1024` for 1-draw-call batching. Need 2.5D sprites? Call `bake_spritesheet` for `.png` + `_n.png` + `SpriteFrames .tres`.'
			]
		};
	}

	// 2. Unity (`ProjectSettings/ProjectVersion.txt` + `Assets`)
	if (existsSync(join(rootDir, 'Assets')) && existsSync(join(rootDir, 'ProjectSettings'))) {
		signals.push('Assets/', 'ProjectSettings/');
		return {
			rootDir,
			detectedFramework: 'unity',
			initAgentStack: 'unity',
			frameworkLabel: 'Unity Engine',
			recommendedAssetDir: 'Assets/Models/Clayform',
			recommendedExportTool: 'export_prefab',
			recommendedFormat: 'unity (.glb + Controller.cs)',
			triangleBudgetHint: 6000,
			signals,
			agentRecipe: [
				'Call `quick_create` or `new_scene` + `edit` (add `socket: "hand_r"` on hands for weapon attachment).',
				'Call `export_prefab` with `{ engine: "unity", skeleton: "humanoid", dir: "Assets/Models/Clayform" }` for Mecanim Humanoid bones and `Controller.cs`.',
				'Need Mixamo or `.bvh` MoCap? Call `retarget_animation` before exporting.'
			]
		};
	}

	// 3. Unreal Engine (`.uproject` file in root)
	try {
		const entries = existsSync(rootDir) ? readdirSync(rootDir) : [];
		const uproj = entries.find((f) => f.endsWith('.uproject'));
		if (uproj) {
			signals.push(uproj);
			return {
				rootDir,
				detectedFramework: 'unreal',
				initAgentStack: 'unreal',
				frameworkLabel: 'Unreal Engine 5',
				recommendedAssetDir: 'Content/Clayform',
				recommendedExportTool: 'sync_engine',
				recommendedFormat: 'unreal (.glb with UCX_ convex colliders & UE5 skeleton)',
				triangleBudgetHint: 12000,
				signals,
				agentRecipe: [
					'Build or customize the model with `quick_create` / `edit`, then run `retopo_scene` if normal/ORM maps are needed.',
					'Call `sync_engine` with `{ engine: "unreal", skeleton: "unreal", project_dir: "." }` to emit `UCX_` collision hulls and UE5 Mannequin bone names.'
				]
			};
		}
	} catch {
		// ignore unreadable dir
	}

	// 4. Web / Node projects (`package.json`)
	const pkgPath = join(rootDir, 'package.json');
	if (existsSync(pkgPath)) {
		try {
			const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
				dependencies?: Record<string, string>;
				devDependencies?: Record<string, string>;
			};
			const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };

			if (deps['@threlte/core']) {
				signals.push('package.json:@threlte/core');
				return {
					rootDir,
					detectedFramework: 'threlte',
					initAgentStack: 'sveltekit',
					frameworkLabel: 'SvelteKit + Threlte 3D',
					recommendedAssetDir: 'src/lib/components/3d',
					recommendedExportTool: 'export_web',
					recommendedFormat: 'threlte (.threlte.svelte)',
					triangleBudgetHint: 4000,
					signals,
					agentRecipe: [
						'Build a 3D hero or extrude a 2D SVG brand mark via `edit` op `import_svg`.',
						'Call `export_web` with `{ format: "threlte", interaction: "cursor-follow", path: "src/lib/components/3d/HeroModel.threlte.svelte" }` to mount inside your `<Canvas>`.'
					]
				};
			}

			if (deps['@sveltejs/kit'] || deps['svelte']) {
				signals.push(deps['@sveltejs/kit'] ? 'package.json:@sveltejs/kit' : 'package.json:svelte');
				return {
					rootDir,
					detectedFramework: 'sveltekit',
					initAgentStack: 'sveltekit',
					frameworkLabel: 'SvelteKit / Svelte 5',
					recommendedAssetDir: 'src/lib/components/3d',
					recommendedExportTool: 'export_web',
					recommendedFormat: 'svelte (.svelte standalone 3D hero + hotspots)',
					triangleBudgetHint: 3500,
					signals,
					agentRecipe: [
						'Create a 3D model via `quick_create` or extrude a 2D `.svg` logo with `import_svg`.',
						'Call `export_web` with `{ format: "svelte", interaction: "cursor-follow" | "scroll-story", hotspots: [{ part: "...", label: "..." }], path: "src/lib/components/3d/Hero3D.svelte" }`.'
					]
				};
			}

			if (deps['@react-three/fiber']) {
				signals.push('package.json:@react-three/fiber');
				const outDir = existsSync(join(rootDir, 'src')) ? 'src/components/3d' : 'components/3d';
				return {
					rootDir,
					detectedFramework: 'r3f',
					initAgentStack: 'nextjs',
					frameworkLabel: 'React + React Three Fiber (R3F)',
					recommendedAssetDir: outDir,
					recommendedExportTool: 'export_web',
					recommendedFormat: 'r3f (.r3f.tsx)',
					triangleBudgetHint: 4000,
					signals,
					agentRecipe: [
						'Scaffold or edit the 3D scene via `quick_create` / `edit` (or `import_svg` for 2D logos).',
						`Call \`export_web\` with \`{ format: "r3f", interaction: "cursor-follow", path: "${outDir}/HeroModel.r3f.tsx" }\` to mount inside your R3F \`<Canvas>\`.`
					]
				};
			}

			if (deps['next'] || deps['react']) {
				signals.push(deps['next'] ? 'package.json:next' : 'package.json:react');
				const outDir = existsSync(join(rootDir, 'src')) ? 'src/components/3d' : 'components/3d';
				return {
					rootDir,
					detectedFramework: 'nextjs',
					initAgentStack: 'nextjs',
					frameworkLabel: deps['next'] ? 'Next.js / React' : 'React',
					recommendedAssetDir: outDir,
					recommendedExportTool: 'export_web',
					recommendedFormat: 'react (\'use client\' .tsx with cursor-follow / scroll-story / hotspots)',
					triangleBudgetHint: 3500,
					signals,
					agentRecipe: [
						'Create a 3D asset via `quick_create` or extrude an `<svg>` logo with `import_svg`.',
						`Call \`export_web\` with \`{ format: "react", interaction: "cursor-follow" | "scroll-story", hotspots: [...], path: "${outDir}/Hero3D.tsx" }\` (requires \`three\` installed).`
					]
				};
			}

			if (deps['astro']) {
				signals.push('package.json:astro');
				return {
					rootDir,
					detectedFramework: 'astro',
					initAgentStack: 'threejs',
					frameworkLabel: 'Astro',
					recommendedAssetDir: 'src/components/3d',
					recommendedExportTool: 'export_web',
					recommendedFormat: 'html (<clayform-model> Custom Element, zero npm deps)',
					triangleBudgetHint: 3500,
					signals,
					agentRecipe: [
						'Build the 3D hero or extrude an SVG logo in Clayform.',
						'Call `export_web` with `{ format: "html", interaction: "cursor-follow" | "scroll-story" }` for a zero-dependency Custom Element snippet.'
					]
				};
			}

			if (deps['three']) {
				signals.push('package.json:three');
				return {
					rootDir,
					detectedFramework: 'threejs',
					initAgentStack: 'threejs',
					frameworkLabel: 'Three.js Web App',
					recommendedAssetDir: 'public/models',
					recommendedExportTool: 'export',
					recommendedFormat: 'glb (glTF 2.0 + optional @s1444/clayform/studio)',
					triangleBudgetHint: 5000,
					signals,
					agentRecipe: [
						'Create the 3D scene and export a `.glb` into `public/models/` via `export`, or generate a Custom Element via `export_web` (`format: "html"`).'
					]
				};
			}
		} catch {
			// ignore malformed package.json
		}
	}

	return {
		rootDir,
		detectedFramework: 'generic',
		initAgentStack: 'generic',
		frameworkLabel: 'Generic Workspace (No Engine/Framework Detected Yet)',
		recommendedAssetDir: 'assets/3d',
		recommendedExportTool: 'export',
		recommendedFormat: 'glb | export_prefab (godot/unity) | export_web (svelte/react/r3f/threlte/html)',
		triangleBudgetHint: 4500,
		signals,
		agentRecipe: [
			'Starting a brand-new project? Call `create_starter_project` (`stack: "godot" | "unity" | "r3f" | "sveltekit"`).',
			'Building standalone 3D assets? Call `quick_create` → `render` (`mode: "parts"`) → `auto_fix` → `export` / `generate_variants`.'
		]
	};
}
