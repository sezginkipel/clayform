<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
	import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
	import {
		applyOps,
		bakeHighToLow,
		bakeRigidBodyDestruction,
		bakeSpriteSheet,
		buildScene,
		critique,
		emptyScene,
		equipCharacter,
		evaluateGeoGraph,
		export3mf,
		exportBlenderScript,
		exportGlb,
		exportPrefab,
		exportQuadObj,
		exportStl,
		exportUsdz,
		exportWebComponent,
		extractFixes,
		extractGlbClips,
		fractureBuild,
		generateVariants,
		GEO_GRAPH_PRESETS,
		mixLayeredClip,
		parseBvh,
		parseScene,
		quickCreate,
		renderPathtraced,
		renderViralShowcase,
		retargetToScene,
		retopologizeBuild,
		type Build,
		type Issue,
		type MacroKind,
		type PrefabEngine,
		type Scene,
		type VariantThemeId,
		type WebExportFormat,
		type WebInteractionPreset
	} from '../../../../src/browser.js';
	import {
		applyStudioLighting,
		configureHyperRealRenderer,
		createStudioSoftboxEnvTexture,
		upgradeToHyperRealMaterials,
		type StudioRigPreset
	} from '../../../../src/studio.js';
	import { SITE_URL } from '$lib/meta';

	let { data } = $props();

	let selectedTemplateId = $state('knight');
	let quickPrompt = $state('royal knight with velvet cape and sword');
	let isRaytracing = $state(false);
	let sceneJson = $state('');
	let parseError = $state('');
	let statusNotice = $state('');
	let buildState = $state<'idle' | 'loading' | 'success' | 'error'>('idle');
	let activeClip = $state('walk');
	let isPaused = $state(false);
	let speed = $state(1.0);
	let showWire = $state(false);
	let showPartColors = $state(false);
	let showSockets = $state(true);
	let showBounds = $state(false);
	let fracturedPreview = $state(false);
	let liveHeroTilt = $state(false);
	let hyperRealStudio = $state(true);
	let studioRig = $state<StudioRigPreset>('product_glass');
	let embedMode = $state(false);
	let selectedPartId = $state('');

	type DrawerTab = 'none' | 'geonodes' | 'variants' | 'web' | 'prefab' | 'retopo' | 'mocap' | 'svg' | 'byok';
	let activeDrawer = $state<DrawerTab>('none');

	// Geometry Nodes live parametric state
	let geoPresetKey = $state('suspension_bridge');
	let geoParams = $state<Record<string, number | string | boolean>>({});

	// Web Hero Export options
	let webFormat = $state<WebExportFormat>('svelte');
	let webInteraction = $state<WebInteractionPreset>('cursor-follow');
	let webIncludeHotspots = $state(true);

	// Multi-tier Variant Generator options
	let variantCount = $state(4);

	// Game Engine Prefab options
	let prefabEngine = $state<PrefabEngine>('godot');

	// Retopo & High-to-Low Bake options
	let retopoRes = $state(34);
	let retopoHighRes = $state(96);
	let retopoTexSize = $state(512);

	// BVH / GLB MoCap Retargeting options
	const SAMPLE_BVH = `HIERARCHY
ROOT Hips
{
  OFFSET 0.00 0.90 0.00
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Spine
  {
    OFFSET 0.00 0.22 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT Head
    {
      OFFSET 0.00 0.28 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site { OFFSET 0.00 0.16 0.00 }
    }
    JOINT LeftArm
    {
      OFFSET 0.20 0.18 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site { OFFSET 0.00 -0.35 0.00 }
    }
    JOINT RightArm
    {
      OFFSET -0.20 0.18 0.00
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site { OFFSET 0.00 -0.35 0.00 }
    }
  }
  JOINT LeftUpLeg
  {
    OFFSET 0.10 0.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    End Site { OFFSET 0.00 -0.48 0.00 }
  }
  JOINT RightUpLeg
  {
    OFFSET -0.10 0.00 0.00
    CHANNELS 3 Zrotation Xrotation Yrotation
    End Site { OFFSET 0.00 -0.48 0.00 }
  }
}
MOTION
Frames: 9
Frame Time: 0.15
0.0 0.90 0.0  0 0 0    0 0 0    0 0 0     12 -25 0   -135 -20 0   0 -15 0    0 15 0
0.0 0.84 0.0  4 -6 10  -3 8 -8  -5 6 12   22 -35 0   -150 -10 15  6 20 0    -6 -20 0
0.0 0.92 0.0  0 4 0    0 -4 0   0 -8 0    18 -15 0   -120 -10 -15 0 -18 0    0 18 0
0.0 0.83 0.0  -4 -6 -10 3 8 8   5 6 -12   24 -35 0   -155 -15 18  -6 -22 0   6 22 0
0.0 0.95 0.0  0 0 0    0 -6 0   -8 0 0    130 -15 10 -130 -15 -10 8 -28 0   -8 -28 0
0.0 0.85 0.0  3 -5 8   -2 6 -6  0 4 10    35 -20 0   -145 -10 12  0 22 0     0 -22 0
0.0 0.91 0.0  -3 3 -8  2 -3 6   0 -4 -10  20 -30 0   -125 -10 -12 0 -18 0    0 18 0
0.0 0.86 0.0  2 -4 5   -1 4 -4  0 2 5     15 -22 0   -140 -15 8   4 12 0    -4 -12 0
0.0 0.90 0.0  0 0 0    0 0 0    0 0 0     12 -25 0   -135 -20 0   0 -15 0    0 15 0`;

	let bvhInput = $state(SAMPLE_BVH);
	let retargetClipId = $state('mocap_victory');

	// SVG-to-3D converter options
	let svgInput = $state(
		`<svg viewBox="0 0 100 100">\n  <path d="M55 8 L20 56 H48 L42 92 L80 44 H52 Z" />\n</svg>`
	);
	let svgDepth = $state(0.09);
	let svgColor = $state('#2563eb');

	// BYOK / Local AI Mesh bridge options
	let byokProvider = $state<'local' | 'meshy' | 'tripo'>('local');
	let byokEndpoint = $state('http://127.0.0.1:8000');
	let byokKey = $state('');
	let byokPrompt = $state('ornate dragon-crest shield');
	let byokPartId = $state('crest_shield');
	let byokAttachTo = $state('arm');

	let undoStack: string[] = $state([]);
	let redoStack: string[] = $state([]);

	let stats = $state({
		parts: 0,
		mirrored: 0,
		triangles: 0,
		buildMs: 0,
		sockets: [] as string[],
		clips: [] as string[],
		fixCount: 0,
		issues: [] as { severity: 'error' | 'warn' | 'ok'; text: string }[]
	});

	let currentScene: Scene | null = null;
	let currentBuild: Build | null = null;
	let currentIssues: Issue[] = [];
	let debounceTimer: ReturnType<typeof setTimeout> | null = null;

	let viewportEl: HTMLDivElement | undefined = $state();
	let viewerApi: {
		loadBuild: (b: Build, fractured: boolean) => void;
		setOptions: (opts: {
			wire: boolean;
			partColors: boolean;
			sockets: boolean;
			bounds: boolean;
			clip: string;
			paused: boolean;
			speed: number;
			hyperReal: boolean;
			rigPreset: StudioRigPreset;
		}) => void;
	} | null = $state(null);

	function toggleDrawer(tab: DrawerTab) {
		activeDrawer = activeDrawer === tab ? 'none' : tab;
	}

	function selectTemplate(id: string, pushUndo = false) {
		const found = data.templates.find((t) => t.id === id);
		if (!found) return;
		if (pushUndo && sceneJson) {
			undoStack = [...undoStack.slice(-25), sceneJson];
			redoStack = [];
		}
		fracturedPreview = false;
		selectedTemplateId = id;
		const cloned = JSON.parse(JSON.stringify(found.scene));
		sceneJson = JSON.stringify(cloned, null, 2);
		activeClip = cloned.clips?.[0]?.id ?? '';
		compileAndRender(sceneJson);
	}

	function pushEdit(nextObj: Scene, label: string) {
		undoStack = [...undoStack.slice(-25), sceneJson];
		redoStack = [];
		sceneJson = JSON.stringify(nextObj, null, 2);
		compileAndRender(sceneJson);
		flashStatus(label);
	}

	function undo() {
		if (!undoStack.length) return;
		const prev = undoStack[undoStack.length - 1];
		undoStack = undoStack.slice(0, -1);
		redoStack = [...redoStack, sceneJson];
		sceneJson = prev;
		compileAndRender(sceneJson);
	}

	function redo() {
		if (!redoStack.length) return;
		const next = redoStack[redoStack.length - 1];
		redoStack = redoStack.slice(0, -1);
		undoStack = [...undoStack, sceneJson];
		sceneJson = next;
		compileAndRender(sceneJson);
	}

	function flashStatus(msg: string) {
		statusNotice = msg;
		setTimeout(() => {
			if (statusNotice === msg) statusNotice = '';
		}, 3000);
	}

	function scheduleCompile(raw: string) {
		if (debounceTimer) clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => compileAndRender(raw), 180);
	}

	function compileAndRender(raw: string) {
		buildState = 'loading';
		let parsedJson: unknown;
		try {
			parsedJson = JSON.parse(raw);
		} catch (e) {
			parseError = e instanceof Error ? e.message : 'Invalid JSON syntax';
			buildState = 'error';
			return;
		}
		const res = parseScene(parsedJson);
		if (!res.ok) {
			parseError = res.error;
			buildState = 'error';
			return;
		}
		parseError = '';
		currentScene = res.scene;
		try {
			// Interactive SDF resolution capped at 56 in browser for instant ~35ms rebuilds
			const previewRes = Math.min(res.scene.settings?.resolution ?? 52, 56);
			const built = buildScene(res.scene, { resolution: previewRes });
			currentBuild = built;
			const rep = critique(built);
			currentIssues = rep.issues;
			const fixes = extractFixes(rep);

			const uiIssues: { severity: 'error' | 'warn' | 'ok'; text: string }[] = rep.issues.map((iss) => ({
				severity: iss.severity === 'error' ? 'error' : 'warn',
				text: `[${iss.code}] ${iss.message}`
			}));
			if (!uiIssues.length) {
				uiIssues.push({
					severity: 'ok',
					text: 'All critics passed: watertight SDF mesh grounded at y = 0, ready for glTF / Engine / Web export'
				});
			}

			const socks = built.compiled.prims
				.filter((p) => p.part.socket)
				.map((p) => `SOCKET_${p.twin ? `${p.part.socket}_l` : p.part.socket}`);
			const clipsList = (res.scene.clips ?? []).map((c) => c.id);
			if (activeClip && !clipsList.includes(activeClip)) {
				activeClip = clipsList[0] ?? '';
			}

			stats = {
				parts: res.scene.parts.filter((p) => !p.hidden).length,
				mirrored: built.compiled.prims.filter((p) => p.twin).length,
				triangles: rep.stats.triangles,
				buildMs: rep.stats.buildMs,
				sockets: socks,
				clips: clipsList,
				fixCount: fixes.length,
				issues: uiIssues
			};

			viewerApi?.loadBuild(built, fracturedPreview);
			buildState = 'success';
		} catch (e) {
			parseError = e instanceof Error ? e.message : String(e);
			buildState = 'error';
		}
	}

	function runAutoFix() {
		if (!currentScene || !currentBuild) return;
		const fixes = extractFixes(critique(currentBuild));
		if (!fixes.length) {
			flashStatus('Scene already clean — no automatic fixes needed');
			return;
		}
		const applied = applyOps(currentScene, fixes);
		if (!applied.ok) {
			parseError = applied.error;
			return;
		}
		pushEdit(applied.scene, `Applied ${fixes.length} automatic critic fix(es)`);
	}

	function runQuickPrompt(text?: string) {
		const p = (text ?? quickPrompt).trim();
		if (!p) return;
		try {
			const created = quickCreate(p, { resolution: 52 });
			fracturedPreview = false;
			hyperRealStudio = true;
			activeClip = created.scene.clips?.[0]?.id ?? '';
			pushEdit(created.scene, created.summary);
		} catch (err) {
			parseError = err instanceof Error ? err.message : String(err);
		}
	}

	function applyPreset(kind: 'goblin' | 'sockets' | 'cyberpunk' | 'actions') {
		if (!currentScene) return;
		if (kind === 'goblin') {
			const biped = data.templates.find((t) => t.id === 'biped')!.scene;
			const applied = applyOps(biped, [
				{ op: 'set_meta', name: 'Goblin Scout' },
				{ op: 'set_palette', set: { skin: '#7fb04a', shirt: '#6b4a2b', pants: '#3d3322' } },
				{ op: 'update_part', id: 'hair', set: { hidden: true } },
				{
					op: 'add_part',
					part: {
						id: 'ear',
						role: 'ear',
						shape: { type: 'cone', height: 0.16, radius: 0.045 },
						attach: { to: 'head', side: 'left', offset: [0, 0.2], align: true, embed: 0.2 },
						rotation: [0, 0, -25],
						mirror: true,
						material: { color: 'skin' }
					}
				}
			]);
			if (applied.ok) {
				selectedTemplateId = 'biped';
				fracturedPreview = false;
				pushEdit(applied.scene, 'Applied Goblin Scout edit');
			}
		} else if (kind === 'sockets') {
			const target = currentScene.parts.find((p) => p.id === 'hand' || p.role === 'arm' || p.role === 'head');
			if (!target) {
				flashStatus('No hand/arm/head part found on this scene');
				return;
			}
			const applied = applyOps(currentScene, [
				{ op: 'update_part', id: target.id, set: { socket: target.role === 'head' ? 'head_mount' : 'hand_r' } }
			]);
			if (applied.ok) {
				showSockets = true;
				pushEdit(applied.scene, `Added SOCKET_ node on "${target.id}"`);
			}
		} else if (kind === 'cyberpunk') {
			const pal = { ...(currentScene.palette ?? {}) };
			const hues = ['#0f172a', '#2563eb', '#06b6d4', '#f43f5e', '#eab308', '#e2e8f0'];
			Object.keys(pal).forEach((k, i) => {
				pal[k] = hues[i % hues.length];
			});
			const applied = applyOps(currentScene, [{ op: 'set_palette', set: pal }]);
			if (applied.ok) pushEdit(applied.scene, 'Recolored scene palette');
		} else if (kind === 'actions') {
			const existing = new Set((currentScene.clips ?? []).map((c) => c.id));
			const ops = (['idle', 'walk', 'attack', 'jump', 'die'] as const)
				.filter((id) => !existing.has(id))
				.map((id) => ({ op: 'add_clip', clip: { id, type: id } }));
			if (!ops.length) {
				flashStatus('All 5 action clips already exist');
				return;
			}
			const applied = applyOps(currentScene, ops);
			if (applied.ok) {
				activeClip = 'attack';
				pushEdit(applied.scene, 'Added procedural game action clips');
			}
		}
	}

	function insertMacro(kind: MacroKind) {
		const base = emptyScene(`Macro ${kind}`);
		const res = applyOps(base, [{ op: 'add_macro', kind, id: kind === 'modular_wall' ? 'wall' : kind }]);
		if (!res.ok) {
			parseError = res.error;
			return;
		}
		if (kind === 'vehicle') {
			res.scene.clips = [{ id: 'drive', type: 'drive' }];
			activeClip = 'drive';
		} else {
			activeClip = '';
		}
		fracturedPreview = false;
		pushEdit(res.scene, `Built parametric "${kind}" macro (${res.scene.parts.length} editable parts)`);
	}

	function convertSvgToScene() {
		const base = emptyScene('SVG 3D Extrude');
		base.settings = { resolution: 64, edges: 'sharp' };
		const res = applyOps(base, [
			{
				op: 'import_svg',
				id: 'svg_logo',
				svg: svgInput,
				size: 0.65,
				depth: Number(svgDepth) || 0.09,
				bevel: 0.006,
				rounding: 0.005,
				material: { color: svgColor, roughness: 0.3, metalness: 0.2 }
			}
		]);
		if (!res.ok) {
			parseError = res.error;
			return;
		}
		fracturedPreview = false;
		activeClip = '';
		pushEdit(res.scene, `Converted 2D SVG into ${res.scene.parts.length} 3D part(s)`);
	}

	function toggleFracturePreview() {
		fracturedPreview = !fracturedPreview;
		if (currentBuild && viewerApi) {
			viewerApi.loadBuild(currentBuild, fracturedPreview);
			flashStatus(fracturedPreview ? 'Previewing 3D Voronoi fractured debris chunks' : 'Restored intact model view');
		}
	}

	function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
		const copy = new Uint8Array(bytes.byteLength);
		copy.set(bytes);
		const blob = new Blob([copy.buffer], { type: mime });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = filename;
		a.click();
		URL.revokeObjectURL(a.href);
	}

	function downloadGlb() {
		if (!currentScene) return;
		const fullRes = Math.min(currentScene.settings?.resolution ?? 72, 96);
		const b = buildScene(currentScene, { resolution: fullRes });
		const targetBuild = fracturedPreview ? fractureBuild(b, { chunks: 6 }) : b;
		const glb = exportGlb(targetBuild, {
			collision: 'parts',
			naming: 'godot',
			...(fracturedPreview ? { rig: false } : {})
		}).glb;
		const slug = (currentScene.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(glb, `${slug}${fracturedPreview ? '-destroyed' : ''}.glb`, 'model/gltf-binary');
		flashStatus(`Exported ${slug}.glb (${(glb.byteLength / 1024).toFixed(0)} KB)`);
	}

	function downloadRaytracedPng() {
		if (!currentScene || isRaytracing) return;
		isRaytracing = true;
		statusNotice = 'Ray-tracing 512×512 studio photo on CPU SAH-BVH (multi-bounce refraction + micro-PBR)...';
		const sceneSnap = currentScene;
		setTimeout(() => {
			try {
				const t0 = performance.now();
				const fullRes = Math.min(sceneSnap.settings?.resolution ?? 84, 92);
				const b = buildScene(sceneSnap, { resolution: fullRes });
				const envMap =
					studioRig === 'cinematic_rim' ? 'dramatic_dark' : studioRig === 'cyber_neon' ? 'cyber_neon' : 'studio';
				const bgMode = studioRig === 'cinematic_rim' || studioRig === 'cyber_neon' ? 'dark' : 'studio';
				const shot = renderPathtraced(b, {
					width: 512,
					height: 512,
					samples: 3,
					env: envMap,
					background: bgMode,
					yaw: 30,
					pitch: 18,
					clip: activeClip || undefined
				});
				const slug = (sceneSnap.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
				downloadBytes(shot.png, `${slug}-raytraced.png`, 'image/png');
				flashStatus(
					`Ray-traced ${slug}-raytraced.png (512×512, 3 spp) on CPU in ${((performance.now() - t0) / 1000).toFixed(1)}s`
				);
			} catch (e) {
				parseError = e instanceof Error ? e.message : String(e);
			} finally {
				isRaytracing = false;
			}
		}, 35);
	}

	function applyHyperPreset(kind: 'glass_potion' | 'weathered_mech' | 'furry_creature' | 'spline_wrap') {
		fracturedPreview = false;
		hyperRealStudio = true;
		if (kind === 'glass_potion') {
			studioRig = 'product_glass';
			const scene: Scene = {
				format: 'clayform/1',
				name: 'Hyper-Real Glass Elixir',
				settings: { resolution: 68, uvMode: 'conformal' },
				parts: [
					{
						id: 'pedestal',
						shape: { type: 'cylinder', height: 0.08, radius: 0.24, rounding: 0.015 },
						position: [0, 0.04, 0],
						chamfer: 0.01,
						edges: 'sharp',
						material: { color: '#1e293b', preset: { kind: 'ceramic' }, roughness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.05 }
					},
					{
						id: 'elixir_core',
						shape: { type: 'sphere', radius: 0.145 },
						position: [0, 0.25, 0],
						separate: true,
						material: { color: '#38bdf8', emissive: '#0284c7', emissiveStrength: 1.6, roughness: 0.15, iridescence: 0.7 }
					},
					{
						id: 'flask_glass',
						shape: { type: 'sphere', radius: 0.19 },
						position: [0, 0.25, 0],
						separate: true,
						material: {
							color: '#e0f2fe',
							preset: { kind: 'glass' },
							roughness: 0.03,
							transmission: 0.95,
							ior: 1.52,
							thickness: 0.18,
							attenuationColor: '#7dd3fc',
							clearcoat: 0.8,
							clearcoatRoughness: 0.03
						}
					},
					{
						id: 'neck_glass',
						shape: { type: 'cylinder', height: 0.14, radius: 0.065, rounding: 0.01 },
						attach: { to: 'flask_glass', side: 'top', embed: 0.2 },
						separate: true,
						material: {
							color: '#e0f2fe',
							roughness: 0.03,
							transmission: 0.94,
							ior: 1.52,
							thickness: 0.1,
							attenuationColor: '#7dd3fc'
						}
					},
					{
						id: 'cork_stopper',
						shape: { type: 'cone', height: 0.09, radius: 0.052, topRadius: 0.062, rounding: 0.01 },
						attach: { to: 'neck_glass', side: 'top', embed: 0.35 },
						separate: true,
						material: { color: '#b45309', preset: { kind: 'wood' }, roughness: 0.78 }
					},
					{
						id: 'gold_collar',
						shape: { type: 'torus', radius: 0.07, tube: 0.014 },
						wrap: { onto: 'neck_glass', offset: 0.004 },
						position: [0, 0.45, 0],
						separate: true,
						material: { color: '#fbbf24', preset: { kind: 'chrome' }, metalness: 0.96, roughness: 0.14 }
					}
				],
				lights: [
					{ id: 'key', type: 'spot', color: '#fffbeb', intensity: 7.5, position: [2.2, 3.2, 2.4], target: [0, 0.3, 0], innerConeAngle: 18, outerConeAngle: 42 },
					{ id: 'rim_cyan', type: 'spot', color: '#38bdf8', intensity: 6.0, position: [-2.0, 2.2, -2.2], target: [0, 0.3, 0], innerConeAngle: 18, outerConeAngle: 42 }
				],
				cameras: [{ id: 'hero', type: 'perspective', position: [0.9, 0.75, 1.35], target: [0, 0.28, 0], fov: 35 }],
				clips: [{ id: 'hover', type: 'hover', amplitude: 0.4 }]
			};
			activeClip = 'hover';
			pushEdit(scene, 'Loaded Hyper-Real Refractive Glass Elixir (KHR_materials_transmission + volume + clearcoat)');
		} else if (kind === 'weathered_mech') {
			studioRig = 'cinematic_rim';
			const robot = JSON.parse(JSON.stringify(data.templates.find((t) => t.id === 'robot')!.scene)) as Scene;
			robot.name = 'Battle-Worn Heavy Mech';
			robot.settings = { ...(robot.settings ?? {}), skinning: 'smooth', uvMode: 'conformal' };
			for (const p of robot.parts) {
				if (p.op === undefined || p.op === 'add') {
					p.chamfer = 0.012;
					p.edges = 'sharp';
					p.creaseAngle = 35;
					p.material = {
						...(p.material ?? {}),
						clearcoat: 0.45,
						clearcoatRoughness: 0.18,
						weathering: {
							edgeWear: 0.85,
							wearColor: '#f1f5f9',
							cavityDirt: 0.65,
							dirtColor: '#292524',
							moss: 0.12
						}
					};
				}
			}
			const torso = robot.parts.find((p) => p.role === 'body') ?? robot.parts[0];
			if (torso) {
				robot.sculpts = [
					...(robot.sculpts ?? []),
					{
						id: 'armor_seam',
						kind: 'panel_line',
						at: { to: torso.id, side: 'front', offset: [-0.55, 0.12] },
						to: { to: torso.id, side: 'front', offset: [0.55, 0.12] },
						radius: 0.012,
						amount: 0.008
					}
				];
			}
			selectedTemplateId = 'robot';
			activeClip = robot.clips?.[0]?.id ?? 'walk';
			pushEdit(robot, 'Applied SDF Curvature Edge-Wear, Cavity Dirt, 45° Chamfers & Hard-Surface Panel Lines');
		} else if (kind === 'furry_creature') {
			studioRig = 'turntable_hdri';
			const quad = JSON.parse(JSON.stringify(data.templates.find((t) => t.id === 'quadruped')!.scene)) as Scene;
			quad.name = 'Furry Highland Beast';
			quad.settings = { ...(quad.settings ?? {}), skinning: 'smooth' };
			const bodyPart = quad.parts.find((p) => p.role === 'body') ?? quad.parts[0];
			if (bodyPart) {
				bodyPart.fur = {
					count: 140,
					length: 0.085,
					width: 0.02,
					gravity: 0.38,
					curl: 0.25,
					color: '#92400e',
					tipColor: '#fde68a',
					where: 'up',
					seed: 7
				};
				bodyPart.material = { ...(bodyPart.material ?? {}), sheen: 0.65, sheenColor: '#fef3c7' };
			}
			selectedTemplateId = 'quadruped';
			activeClip = quad.clips?.[0]?.id ?? 'walk';
			pushEdit(quad, 'Spawned 140 skinned 3D fur cards + velvet sheen + smooth multi-bone heat skinning');
		} else if (kind === 'spline_wrap') {
			studioRig = 'product_glass';
			const scene: Scene = {
				format: 'clayform/1',
				name: 'Spline Chain & Shrinkwrap',
				settings: { resolution: 64 },
				parts: [
					{
						id: 'core_orb',
						shape: { type: 'sphere', radius: 0.24 },
						position: [0, 0.34, 0],
						material: { color: '#1d4ed8', preset: { kind: 'car_paint' }, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.5 }
					},
					{
						id: 'wrapped_stud',
						shape: { type: 'cylinder', height: 0.035, radius: 0.045, rounding: 0.008 },
						position: [0, 0.34, 0.38],
						wrap: { onto: 'core_orb', offset: 0.006, align: true },
						repeat: { count: 8, around: 'core_orb' },
						separate: true,
						material: { color: '#fbbf24', metalness: 0.92, roughness: 0.18 }
					},
					{
						id: 'spline_link',
						shape: { type: 'torus', radius: 0.042, tube: 0.013 },
						separate: true,
						repeat: {
							count: 16,
							alignPath: true,
							closed: true,
							path: [
								[0.36, 0.16, 0],
								[0.25, 0.36, 0.25],
								[0, 0.54, 0.36],
								[-0.25, 0.36, 0.25],
								[-0.36, 0.16, 0],
								[-0.25, 0.36, -0.25],
								[0, 0.54, -0.36],
								[0.25, 0.36, -0.25]
							]
						},
						material: { color: '#e2e8f0', preset: { kind: 'chrome' }, metalness: 0.96, roughness: 0.12 }
					}
				],
				clips: [{ id: 'spin', type: 'spin', speed: 0.6 }]
			};
			activeClip = 'spin';
			pushEdit(scene, 'Built 3D Catmull-Rom Spline Array (repeat.path) + SDF Surface Shrinkwrap (wrap)');
		}
	}

	function downloadQuadObj() {
		if (!currentScene) return;
		const retopo = retopologizeBuild(currentScene, { targetResolution: retopoRes });
		const obj = exportQuadObj(retopo);
		const slug = (currentScene.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(new TextEncoder().encode(obj), `${slug}_quad.obj`, 'text/plain;charset=utf-8');
		flashStatus(`Exported ${slug}_quad.obj (${retopo.quadCount.toLocaleString('en')} clean 4-vertex quads)`);
	}

	function downloadHighToLowGlb() {
		if (!currentScene) return;
		const baked = bakeHighToLow(currentScene, {
			targetResolution: retopoRes,
			highResolution: retopoHighRes,
			textureSize: retopoTexSize
		});
		const slug = (currentScene.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(baked.glb, `${slug}_retopo_baked.glb`, 'model/gltf-binary');
		flashStatus(
			`Baked High(${retopoHighRes})→Low(${retopoRes}) ${slug}_retopo_baked.glb (${baked.quadCount} quads · ${baked.atlas.charts} Conformal LSCM charts + tangent normal/ORM)`
		);
	}

	function runRetargetBvhText() {
		if (!currentScene) return;
		try {
			const src = parseBvh(bvhInput, retargetClipId || 'mocap_victory');
			const res = retargetToScene(currentScene, src, { clipId: retargetClipId || 'mocap_victory' });
			const boneCount = Object.keys(res.mappedBones).length;
			activeClip = res.clip.id;
			isPaused = false;
			pushEdit(
				res.scene,
				`Retargeted BVH → clip "${res.clip.id}" (${boneCount} bones matched, strideScale ${res.strideScale})`
			);
		} catch (e) {
			parseError = e instanceof Error ? e.message : String(e);
		}
	}

	async function handleAnimFileUpload(ev: Event) {
		const input = ev.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file || !currentScene) return;
		try {
			const clipStem = file.name.replace(/\.(bvh|glb)$/i, '').replace(/[^a-z0-9_]+/gi, '_').toLowerCase() || 'imported_mocap';
			let src;
			if (/\.glb$/i.test(file.name)) {
				const buf = new Uint8Array(await file.arrayBuffer());
				const clips = extractGlbClips(buf);
				if (!clips.length) throw new Error(`No animation clips found in ${file.name}`);
				src = clips[0];
			} else {
				const txt = await file.text();
				bvhInput = txt;
				src = parseBvh(txt, clipStem);
			}
			retargetClipId = clipStem;
			const res = retargetToScene(currentScene, src, { clipId: clipStem });
			activeClip = res.clip.id;
			isPaused = false;
			pushEdit(
				res.scene,
				`Retargeted "${file.name}" → clip "${res.clip.id}" (${Object.keys(res.mappedBones).length} bones matched)`
			);
		} catch (e) {
			parseError = e instanceof Error ? e.message : String(e);
		} finally {
			input.value = '';
		}
	}

	function buildAutoHotspots(scene: Scene) {
		if (!webIncludeHotspots) return undefined;
		const visible = scene.parts.filter((p) => !p.hidden && (p.op ?? 'add') === 'add');
		return visible.slice(0, 2).map((p) => ({
			part: p.id,
			label: p.id.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
		}));
	}

	function downloadWebHero() {
		if (!currentScene) return;
		const b = buildScene(currentScene, { resolution: 56 });
		const hotspots = buildAutoHotspots(currentScene);
		const out = exportWebComponent(b, {
			format: webFormat,
			interaction: webInteraction,
			clip: activeClip || undefined,
			hotspots
		});
		downloadBytes(new TextEncoder().encode(out.code), out.filename, 'text/plain;charset=utf-8');
		flashStatus(
			`Exported ${out.filename} (${webInteraction}${out.resolvedHotspots?.length ? `, ${out.resolvedHotspots.length} part hotspots` : ''})`
		);
	}

	async function copyWebHero() {
		if (!currentScene) return;
		const b = buildScene(currentScene, { resolution: 52 });
		const hotspots = buildAutoHotspots(currentScene);
		const out = exportWebComponent(b, {
			format: webFormat,
			interaction: webInteraction,
			clip: activeClip || undefined,
			hotspots
		});
		await navigator.clipboard.writeText(out.code);
		flashStatus(`Copied ${out.filename} code to clipboard`);
	}

	function previewVariantTheme(theme: VariantThemeId) {
		if (!currentScene) return;
		const res = generateVariants(currentScene, {
			themes: [theme],
			resolution: 48,
			renderSheet: false
		});
		const entry = res.variants[0];
		if (!entry) return;
		pushEdit(entry.scene, `Applied "${entry.title}" (Tier ${entry.tier}) multi-tier variant`);
	}

	function downloadVariantsBundle() {
		if (!currentScene) return;
		const count = Math.max(2, Math.min(8, Math.round(variantCount || 4)));
		const res = generateVariants(currentScene, {
			count,
			resolution: 44,
			tileSize: 240
		});
		const slug = (currentScene.name || 'asset').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		if (res.contactSheetPng.length) {
			downloadBytes(res.contactSheetPng, `${slug}-variants-sheet.png`, 'image/png');
		}
		const manifest = JSON.stringify(res.manifest, null, 2);
		setTimeout(() => {
			downloadBytes(new TextEncoder().encode(manifest), `${slug}-variants.json`, 'application/json');
		}, 180);
		flashStatus(`Generated ${res.variants.length} critic-verified variants (${slug}-variants-sheet.png + variants.json)`);
	}

	function loadGeoPreset(key: string) {
		geoPresetKey = key;
		const preset = GEO_GRAPH_PRESETS[key];
		if (!preset) return;
		const defaults: Record<string, number | string | boolean> = {};
		for (const [k, def] of Object.entries(preset.params)) {
			defaults[k] = def.default;
		}
		geoParams = defaults;
		const evaluated = evaluateGeoGraph(preset, defaults);
		fracturedPreview = false;
		activeClip = '';
		selectedPartId = '';
		pushEdit(evaluated.scene, `Evaluated Geometry Nodes preset "${preset.name}" (${evaluated.generatedParts} parts)`);
	}

	function updateGeoParam(key: string, nextVal: number | string | boolean) {
		const preset = GEO_GRAPH_PRESETS[geoPresetKey];
		if (!preset) return;
		geoParams = { ...geoParams, [key]: nextVal };
		const evaluated = evaluateGeoGraph(preset, geoParams);
		sceneJson = JSON.stringify(evaluated.scene, null, 2);
		compileAndRender(sceneJson);
	}

	function downloadPhysicsShatter() {
		if (!currentBuild) return;
		const sim = bakeRigidBodyDestruction(currentBuild, { chunks: 7, duration: 1.8 });
		const slug = (currentScene?.name || 'prop').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(sim.glb, `${slug}-physics-shatter.glb`, 'model/gltf-binary');
		flashStatus(`Baked ${sim.chunkCount}-chunk Voronoi rigid-body shatter physics (${sim.frames} frames) → ${slug}-physics-shatter.glb`);
	}

	function applyNlaRunAttack() {
		if (!currentScene) return;
		try {
			const mixed = mixLayeredClip(currentScene, {
				baseClip: 'run',
				upperClip: 'attack',
				id: 'run_attack_nla'
			});
			activeClip = mixed.clipId;
			pushEdit(mixed.scene, `Layered NLA "${mixed.clipId}" (run legs + attack upper body, ${mixed.trackCount} bone tracks)`);
		} catch (e) {
			parseError = e instanceof Error ? e.message : String(e);
		}
	}

	function downloadShowcaseCard() {
		if (!currentBuild) return;
		const card = renderViralShowcase(currentBuild, { promptLabel: quickPrompt });
		const slug = (currentScene?.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(card.png, `${slug}-clayform-showcase.png`, 'image/png');
		flashStatus(`Exported 1200×675 4-panel social showcase card (${slug}-clayform-showcase.png)`);
	}

	function downloadPrintFile(fmt: 'stl' | '3mf') {
		if (!currentBuild) return;
		const slug = (currentScene?.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		if (fmt === 'stl') {
			const bytes = exportStl(currentBuild, { scaleMm: 100, name: currentScene?.name });
			downloadBytes(bytes, `${slug}.stl`, 'model/stl');
			flashStatus(`Exported watertight 3D print ${slug}.stl (100mm scale)`);
		} else {
			const bytes = export3mf(currentBuild, { scaleMm: 100, name: currentScene?.name });
			downloadBytes(bytes, `${slug}.3mf`, 'model/3mf');
			flashStatus(`Exported Bambu/PrusaSlicer ${slug}.3mf package`);
		}
	}

	function downloadUsdz() {
		if (!currentBuild) return;
		const slug = (currentScene?.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		const bytes = exportUsdz(currentBuild, { sceneName: currentScene?.name });
		downloadBytes(bytes, `${slug}.usdz`, 'model/vnd.usdz+zip');
		flashStatus(`Exported 64-byte aligned Apple AR / Vision Pro ${slug}.usdz`);
	}

	function downloadBlenderPy() {
		if (!currentScene) return;
		const slug = (currentScene.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		const code = exportBlenderScript(currentScene, { collectionName: currentScene.name });
		downloadBytes(new TextEncoder().encode(code), `${slug}.blender.py`, 'text/x-python;charset=utf-8');
		flashStatus(`Exported editable Blender 4.x Python script ${slug}.blender.py`);
	}

	function applyEquipmentLoadout() {
		if (!currentScene) return;
		const eq = equipCharacter(currentScene, {
			items: ['iron_helm', 'knight_sword', 'kite_shield', 'hero_cape'],
			bodyBuild: 'heroic',
			accentColor: '#1c3f94'
		});
		pushEdit(eq.scene, `Equipped modular helm, sword, shield & collision cape (${eq.sockets.join(', ')})`);
	}

	function manipulateSelectedPart(
		action:
			| { kind: 'scale'; factor: number }
			| { kind: 'rotateY'; delta: number }
			| { kind: 'nudge'; axis: 0 | 1 | 2; delta: number }
			| { kind: 'color'; hex: string }
			| { kind: 'delete' }
	) {
		if (!currentScene || !selectedPartId) return;
		const part = currentScene.parts.find((p) => p.id === selectedPartId);
		if (!part) return;

		if (action.kind === 'delete') {
			const applied = applyOps(currentScene, [{ op: 'remove_part', id: selectedPartId }]);
			if (applied.ok) {
				const removed = selectedPartId;
				selectedPartId = '';
				pushEdit(applied.scene, `Removed part "${removed}"`);
			}
			return;
		}

		const next: Scene = JSON.parse(JSON.stringify(currentScene));
		const target = next.parts.find((p) => p.id === selectedPartId);
		if (!target) return;

		if (action.kind === 'scale') {
			const cur = typeof target.scale === 'number' ? target.scale : Array.isArray(target.scale) ? target.scale[0] : 1;
			target.scale = Number(Math.max(0.15, Math.min(5, cur * action.factor)).toFixed(3));
			pushEdit(next, `Scaled "${selectedPartId}" → ${target.scale}×`);
		} else if (action.kind === 'rotateY') {
			const r = target.rotation ?? [0, 0, 0];
			target.rotation = [r[0], Number((r[1] + action.delta).toFixed(1)), r[2]];
			pushEdit(next, `Rotated "${selectedPartId}" Y → ${target.rotation[1]}°`);
		} else if (action.kind === 'nudge') {
			if (target.attach) {
				const off = target.attach.offset ?? [0, 0];
				const idx = action.axis === 1 ? 1 : 0;
				const nextOff: [number, number] = [off[0], off[1]];
				nextOff[idx] = Number(Math.max(-1.5, Math.min(1.5, nextOff[idx] + action.delta * 2)).toFixed(3));
				target.attach = { ...target.attach, offset: nextOff };
			} else {
				const p = target.position ?? [0, 0, 0];
				const np: [number, number, number] = [p[0], p[1], p[2]];
				np[action.axis] = Number((np[action.axis] + action.delta).toFixed(3));
				target.position = np;
			}
			pushEdit(next, `Moved "${selectedPartId}"`);
		} else if (action.kind === 'color') {
			target.material = { ...(target.material ?? {}), color: action.hex };
			pushEdit(next, `Colored "${selectedPartId}" → ${action.hex}`);
		}
	}

	function downloadSpriteSheet() {
		if (!currentBuild) return;
		const res = bakeSpriteSheet(currentBuild, {
			clips: activeClip ? [activeClip] : undefined,
			frames: activeClip ? 4 : 1,
			directions: 8,
			tileSize: 64,
			pixelArt: true
		});
		const slug = (currentScene?.name || 'sprite').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(res.png, `${slug}-spritesheet.png`, 'image/png');
		if (res.normalPng) {
			setTimeout(() => downloadBytes(res.normalPng!, `${slug}-spritesheet_n.png`, 'image/png'), 220);
		}
		flashStatus(`Baked 8-dir sprite sheet (${res.width}×${res.height}px) + 2D normal map`);
	}

	function downloadClayJson() {
		if (!currentScene) return;
		const slug = (currentScene.name || 'scene').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(new TextEncoder().encode(sceneJson), `${slug}.clay.json`, 'application/json');
		flashStatus(`Downloaded ${slug}.clay.json`);
	}

	function downloadPrefab() {
		if (!currentScene) return;
		const fullRes = Math.min(currentScene.settings?.resolution ?? 68, 88);
		const b = buildScene(currentScene, { resolution: fullRes });
		const res = exportPrefab(b, { engine: prefabEngine });
		res.files.forEach((f, idx) => {
			setTimeout(() => {
				const bytes = typeof f.content === 'string' ? new TextEncoder().encode(f.content) : f.content;
				const mime = f.filename.endsWith('.glb') ? 'model/gltf-binary' : 'text/plain;charset=utf-8';
				downloadBytes(bytes, f.filename, mime);
			}, idx * 180);
		});
		flashStatus(
			`Exported ${prefabEngine.toUpperCase()} playable ${res.kind} prefab (${res.files.map((f) => f.filename).join(', ')})`
		);
	}

	async function shareSceneUrl() {
		try {
			const encoded = btoa(encodeURIComponent(sceneJson));
			const url = `${SITE_URL}/play#s=${encoded}`;
			window.history.replaceState(null, '', `#s=${encoded}`);
			await navigator.clipboard.writeText(url);
			flashStatus('Shareable scene link copied to clipboard');
		} catch {
			flashStatus('Scene too large for URL hash — use Download .clay.json');
		}
	}

	async function copyMcpCommand() {
		const snippet = JSON.stringify(
			{
				tool: 'generate_part',
				arguments: {
					scene: selectedTemplateId,
					id: byokPartId,
					prompt: byokPrompt,
					provider: byokProvider,
					...(byokProvider === 'local' ? { endpoint: byokEndpoint } : { api_key: byokKey || '<YOUR_API_KEY>' }),
					attach: { to: byokAttachTo, side: 'front', embed: 0.2 }
				}
			},
			null,
			2
		);
		await navigator.clipboard.writeText(snippet);
		flashStatus('Copied generate_part MCP payload');
	}

	$effect(() => {
		const opts = {
			wire: showWire,
			partColors: showPartColors,
			sockets: showSockets,
			bounds: showBounds,
			clip: activeClip,
			paused: isPaused,
			speed,
			hyperReal: hyperRealStudio,
			rigPreset: studioRig
		};
		if (viewerApi) {
			viewerApi.setOptions(opts);
		}
	});

	onMount(() => {
		if (!viewportEl) return;

		const initW = Math.max(320, viewportEl.clientWidth || 640);
		const initH = Math.max(320, viewportEl.clientHeight || 480);

		const renderer = new THREE.WebGLRenderer({ antialias: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		renderer.setSize(initW, initH);
		configureHyperRealRenderer(renderer, THREE, { exposure: 1.2, shadows: true });
		viewportEl.appendChild(renderer.domElement);

		const scene3d = new THREE.Scene();
		scene3d.background = new THREE.Color(0xf4f6f8);
		const pmrem = new THREE.PMREMGenerator(renderer);
		pmrem.compileEquirectangularShader();
		const defaultEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
		let studioEnvRT: THREE.WebGLRenderTarget | null = null;
		let activeEnvRig: string = '';
		scene3d.environment = defaultEnvTex;

		const camera = new THREE.PerspectiveCamera(35, initW / initH, 0.01, 200);
		camera.position.set(0.65, 0.48, 0.9);

		const controls = new OrbitControls(camera, renderer.domElement);
		controls.enableDamping = true;
		controls.dampingFactor = 0.06;
		controls.target.set(0, 0.22, 0);

		const sun = new THREE.DirectionalLight(0xffffff, 2.0);
		sun.position.set(2.5, 4.5, 3.0);
		sun.castShadow = true;
		scene3d.add(sun);

		const ground = new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.ShadowMaterial({ opacity: 0.18 }));
		ground.rotation.x = -Math.PI / 2;
		ground.receiveShadow = true;
		scene3d.add(ground);

		const grid = new THREE.GridHelper(12, 48, 0xc9d0d7, 0xe2e6ea);
		scene3d.add(grid);

		const gltfLoader = new GLTFLoader();
		let modelRoot: THREE.Group | null = null;
		let colliderGroup: THREE.Group | null = null;
		let socketGroup: THREE.Group | null = null;
		let studioLightsGroup: THREE.Object3D | null = null;
		let lastLoadedBuild: Build | null = null;
		let lastFramedName = '';
		let lastFractured = false;
		let mixer: THREE.AnimationMixer | null = null;
		let gltfClips: THREE.AnimationClip[] = [];
		let viewportVisible = true;

		let curOpts = {
			wire: showWire,
			partColors: showPartColors,
			sockets: showSockets,
			bounds: showBounds,
			clip: activeClip,
			paused: isPaused,
			speed,
			hyperReal: hyperRealStudio,
			rigPreset: studioRig
		};

		function refreshStudioLighting(sceneDoc: Scene) {
			if (studioLightsGroup) {
				scene3d.remove(studioLightsGroup);
				studioLightsGroup = null;
			}
			if (curOpts.hyperReal) {
				sun.visible = false;
				if (activeEnvRig !== curOpts.rigPreset) {
					studioEnvRT?.dispose();
					const eq = createStudioSoftboxEnvTexture(THREE as any, curOpts.rigPreset) as unknown as THREE.Texture;
					studioEnvRT = pmrem.fromEquirectangular(eq);
					eq.dispose();
					activeEnvRig = curOpts.rigPreset;
				}
				scene3d.environment = studioEnvRT ? studioEnvRT.texture : defaultEnvTex;
				scene3d.background = new THREE.Color(
					curOpts.rigPreset === 'cinematic_rim' ? 0x1e2430 : curOpts.rigPreset === 'cyber_neon' ? 0x151926 : 0xf1f4f8
				);
				const applied = applyStudioLighting(scene3d as any, sceneDoc, THREE as any, {
					preset: curOpts.rigPreset,
					shadowMapSize: 2048
				});
				studioLightsGroup = applied.group as unknown as THREE.Object3D;
				renderer.toneMappingExposure = applied.exposure;
			} else {
				sun.visible = true;
				scene3d.environment = defaultEnvTex;
				scene3d.background = new THREE.Color(0xf4f6f8);
				renderer.toneMappingExposure = 1.05;
			}
		}

		const PART_PALETTE = [
			new THREE.Color('#2563eb'),
			new THREE.Color('#dc2626'),
			new THREE.Color('#16a34a'),
			new THREE.Color('#d97706'),
			new THREE.Color('#9333ea'),
			new THREE.Color('#0891b2'),
			new THREE.Color('#db2777'),
			new THREE.Color('#4f46e5')
		];

		function syncClipPlayback() {
			if (!mixer) return;
			mixer.stopAllAction();
			if (!curOpts.clip || !gltfClips.length) return;
			const found = gltfClips.find((c) => c.name === curOpts.clip) ?? gltfClips[0];
			if (found) {
				const action = mixer.clipAction(found);
				action.play();
			}
		}

		function applyVisualFlags() {
			if (modelRoot) {
				let meshIdx = 0;
				modelRoot.traverse((obj: any) => {
					if (obj.isMesh && obj.material) {
						const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
						for (const mat of mats) {
							mat.wireframe = curOpts.wire;
							if (!mat.userData.origVertexColors) {
								mat.userData.origVertexColors = mat.vertexColors;
								mat.userData.origColor = mat.color.clone();
							}
							if (curOpts.partColors) {
								mat.vertexColors = false;
								mat.color.copy(PART_PALETTE[meshIdx % PART_PALETTE.length]);
							} else {
								mat.vertexColors = mat.userData.origVertexColors;
								mat.color.copy(mat.userData.origColor);
							}
							mat.needsUpdate = true;
						}
						meshIdx++;
					}
				});
			}
			if (colliderGroup) colliderGroup.visible = curOpts.bounds;
			if (socketGroup) socketGroup.visible = curOpts.sockets;
		}

		function loadBuild(b: Build, fractured: boolean) {
			lastLoadedBuild = b;
			lastFractured = fractured;
			const renderBuild = fractured ? fractureBuild(b, { chunks: 6 }) : b;
			// If fractured, slightly separate chunks outward so fracture seams are clearly visible
			if (fractured) {
				const cx = (renderBuild.min[0] + renderBuild.max[0]) * 0.5;
				const cy = (renderBuild.min[1] + renderBuild.max[1]) * 0.5;
				const cz = (renderBuild.min[2] + renderBuild.max[2]) * 0.5;
				for (const m of renderBuild.meshes) {
					let mx = 0, my = 0, mz = 0;
					const vn = m.positions.length / 3 || 1;
					for (let i = 0; i < m.positions.length; i += 3) {
						mx += m.positions[i];
						my += m.positions[i + 1];
						mz += m.positions[i + 2];
					}
					const dx = (mx / vn - cx) * 0.18;
					const dy = Math.max(0, (my / vn - cy) * 0.18);
					const dz = (mz / vn - cz) * 0.18;
					for (let i = 0; i < m.positions.length; i += 3) {
						m.positions[i] += dx;
						m.positions[i + 1] += dy;
						m.positions[i + 2] += dz;
					}
				}
			}

			const glbBytes = exportGlb(renderBuild, {
				collision: 'parts',
				naming: 'godot',
				...(fractured ? { rig: false } : {})
			}).glb;

			const ab = glbBytes.buffer.slice(glbBytes.byteOffset, glbBytes.byteOffset + glbBytes.byteLength) as ArrayBuffer;
			gltfLoader.parse(
				ab,
				'',
				(gltf) => {
					if (modelRoot) scene3d.remove(modelRoot);
					if (colliderGroup) scene3d.remove(colliderGroup);
					if (socketGroup) scene3d.remove(socketGroup);
					mixer = null;

					modelRoot = gltf.scene;
					colliderGroup = new THREE.Group();
					socketGroup = new THREE.Group();

					const toExtractColliders: THREE.Object3D[] = [];
					modelRoot.traverse((node: any) => {
						if (typeof node.name === 'string' && node.name.endsWith('-convcolonly')) {
							toExtractColliders.push(node);
						} else if (typeof node.name === 'string' && node.name.startsWith('SOCKET_')) {
							const axes = new THREE.AxesHelper(0.14);
							const dotMesh = new THREE.Mesh(
								new THREE.SphereGeometry(0.022, 12, 12),
								new THREE.MeshBasicMaterial({ color: 0xe11d48 })
							);
							node.add(axes);
							node.add(dotMesh);
							axes.visible = curOpts.sockets;
							dotMesh.visible = curOpts.sockets;
						} else if (node.isMesh) {
							node.castShadow = true;
							node.receiveShadow = true;
						}
					});

					for (const colNode of toExtractColliders) {
						colNode.parent?.remove(colNode);
						colNode.traverse((c: any) => {
							if (c.isMesh) {
								c.material = new THREE.MeshBasicMaterial({ color: 0x0891b2, wireframe: true });
							}
						});
						colliderGroup.add(colNode);
					}

					if (curOpts.hyperReal) {
						upgradeToHyperRealMaterials(modelRoot as any, b.compiled.scene, THREE as any);
					}
					refreshStudioLighting(b.compiled.scene);

					scene3d.add(modelRoot);
					scene3d.add(colliderGroup);
					scene3d.add(socketGroup);

					// Frame camera target & distance proportionally whenever a different scene loads
					const box = new THREE.Box3().setFromObject(modelRoot);
					if (isFinite(box.min.y) && isFinite(box.max.y)) {
						const center = new THREE.Vector3();
						box.getCenter(center);
						const sphere = new THREE.Sphere();
						box.getBoundingSphere(sphere);
						const r = Math.max(0.14, sphere.radius);
						const sceneKey = b.compiled.scene.name || 'model';
						if (sceneKey !== lastFramedName) {
							const dir = camera.position.clone().sub(controls.target);
							if (dir.lengthSq() < 1e-4) dir.set(0.55, 0.36, 0.78);
							dir.normalize();
							controls.target.copy(center);
							camera.position.copy(center).addScaledVector(dir, r * 2.85);
							controls.update();
							lastFramedName = sceneKey;
						} else {
							controls.target.set(center.x, center.y, center.z);
						}
					}

					gltfClips = gltf.animations ?? [];
					if (gltfClips.length && !fractured) {
						mixer = new THREE.AnimationMixer(modelRoot);
						syncClipPlayback();
					}
					applyVisualFlags();
				},
				(err) => {
					parseError = err instanceof Error ? err.message : String(err);
				}
			);
		}

		function setOptions(opts: typeof curOpts) {
			const prevClip = curOpts.clip;
			const prevHyper = curOpts.hyperReal;
			const prevRig = curOpts.rigPreset;
			curOpts = opts;
			if (opts.hyperReal !== prevHyper && lastLoadedBuild) {
				loadBuild(lastLoadedBuild, lastFractured);
				return;
			}
			if (opts.rigPreset !== prevRig && lastLoadedBuild) {
				refreshStudioLighting(lastLoadedBuild.compiled.scene);
			}
			if (modelRoot) {
				modelRoot.traverse((n: any) => {
					if (n.parent?.name?.startsWith('SOCKET_')) n.visible = opts.sockets;
				});
			}
			applyVisualFlags();
			if (opts.clip !== prevClip) syncClipPlayback();
		}

		viewerApi = { loadBuild, setOptions };

		// Initialize scene from URL hash (#s=...), ?prompt=..., or ?template=...
		const hash = window.location.hash;
		const params = new URLSearchParams(window.location.search);
		embedMode = params.get('embed') === '1';
		const queryPrompt = params.get('prompt');
		const queryTpl = params.get('template');
		if (hash.startsWith('#s=')) {
			try {
				const decoded = decodeURIComponent(atob(hash.slice(3)));
				const parsed = JSON.parse(decoded);
				sceneJson = JSON.stringify(parsed, null, 2);
				activeClip = parsed.clips?.[0]?.id ?? '';
				compileAndRender(sceneJson);
			} catch {
				selectTemplate('knight');
			}
		} else if (queryPrompt) {
			quickPrompt = queryPrompt;
			runQuickPrompt(queryPrompt);
		} else if (queryTpl) {
			selectTemplate(data.templates.some((t) => t.id === queryTpl) ? queryTpl : 'knight');
		} else if (hash.startsWith('#template=')) {
			const tid = decodeURIComponent(hash.slice('#template='.length));
			selectTemplate(data.templates.some((t) => t.id === tid) ? tid : 'knight');
		} else {
			selectTemplate('knight');
		}

		let pointerNX = 0;
		let pointerNY = 0;
		let downX = 0;
		let downY = 0;
		const raycaster = new THREE.Raycaster();
		const ndc = new THREE.Vector2();

		const onPointerDown = (e: PointerEvent) => {
			downX = e.clientX;
			downY = e.clientY;
		};
		const onPointerUp = (e: PointerEvent) => {
			if (!viewportEl || !modelRoot || !currentBuild) return;
			if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return; // was orbit drag
			const rect = viewportEl.getBoundingClientRect();
			ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
			ndc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
			raycaster.setFromCamera(ndc, camera);
			const hits = raycaster.intersectObject(modelRoot, true);
			if (!hits.length) {
				selectedPartId = '';
				return;
			}
			const pt = hits[0].point;
			// Map grounded hit coordinate back to compiled Prim space (subtract build.offset)
			const wx = pt.x - currentBuild.offset[0];
			const wy = pt.y - currentBuild.offset[1];
			const wz = pt.z - currentBuild.offset[2];
			let bestPart = '';
			let bestDist = Infinity;
			for (const p of currentBuild.compiled.prims) {
				if (p.part.hidden || p.part.op === 'carve') continue;
				const cx = Math.max(p.min[0], Math.min(p.max[0], wx));
				const cy = Math.max(p.min[1], Math.min(p.max[1], wy));
				const cz = Math.max(p.min[2], Math.min(p.max[2], wz));
				const d = Math.hypot(wx - cx, wy - cy, wz - cz);
				if (d < bestDist) {
					bestDist = d;
					bestPart = p.part.id;
				}
			}
			if (bestPart) {
				selectedPartId = bestPart;
			}
		};

		const onPointerMove = (e: PointerEvent) => {
			if (!viewportEl) return;
			const rect = viewportEl.getBoundingClientRect();
			pointerNX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
			pointerNY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
		};
		viewportEl.addEventListener('pointerdown', onPointerDown, { passive: true });
		viewportEl.addEventListener('pointerup', onPointerUp, { passive: true });
		viewportEl.addEventListener('pointermove', onPointerMove, { passive: true });

		let lastTime = performance.now();
		renderer.setAnimationLoop((now: number) => {
			if (!viewportVisible || document.hidden) {
				lastTime = now;
				return;
			}
			const dt = Math.min(0.05, (now - lastTime) / 1000);
			lastTime = now;
			if (mixer && !curOpts.paused) {
				mixer.update(dt * curOpts.speed);
			}
			if (modelRoot) {
				if (liveHeroTilt) {
					modelRoot.rotation.y += (pointerNX * 0.55 - modelRoot.rotation.y) * 0.08;
					modelRoot.rotation.x += (pointerNY * 0.25 - modelRoot.rotation.x) * 0.08;
				} else {
					modelRoot.rotation.y *= 0.85;
					modelRoot.rotation.x *= 0.85;
				}
			}
			controls.update();
			renderer.render(scene3d, camera);
		});

		const onResize = () => {
			if (!viewportEl) return;
			const w = Math.max(320, viewportEl.clientWidth || 640);
			const h = Math.max(320, viewportEl.clientHeight || 480);
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			renderer.setSize(w, h);
		};
		window.addEventListener('resize', onResize);
		const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
		ro?.observe(viewportEl);

		const io =
			typeof IntersectionObserver !== 'undefined'
				? new IntersectionObserver((entries) => {
						viewportVisible = entries.some((e) => e.isIntersecting);
					})
				: null;
		io?.observe(viewportEl);

		return () => {
			viewportEl?.removeEventListener('pointerdown', onPointerDown);
			viewportEl?.removeEventListener('pointerup', onPointerUp);
			viewportEl?.removeEventListener('pointermove', onPointerMove);
			window.removeEventListener('resize', onResize);
			ro?.disconnect();
			io?.disconnect();
			renderer.setAnimationLoop(null);
			renderer.dispose();
		};
	});

	const pageTitle = 'Interactive 3D Agent Studio — Geometry Nodes, Click-to-Edit, Game Prefabs & 3D Websites';
	const pageDesc =
		'Zero-install browser 3D studio powered by @s1444/clayform/browser. Click any part in 3D to edit directly, tweak live Geometry Nodes sliders, bake Voronoi destruction physics, export .stl/.3mf 3D prints, Godot 4 / Unity prefabs, or Svelte 5 / R3F web heroes.';
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDesc} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDesc} />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDesc} />
</svelte:head>

<main id="main" class="play-wrap" class:embed-only={embedMode} data-state={buildState}>
	{#if !embedMode}
	<header class="play-top">
		<div>
			<h1>Interactive 3D Agent Studio — Games, Worlds &amp; Websites</h1>
			<p>
				Click any part directly in the 3D viewport to edit, tweak live <strong>Geometry Nodes</strong> sliders, bake
				<strong>Voronoi destruction physics</strong>, or export playable Godot 4 / Unity prefabs, <code>.stl/.3mf</code> 3D prints, and
				Svelte 5 / Next.js / R3F web components.
			</p>
		</div>
		<div class="top-actions">
			<button type="button" class="btn primary" data-agent-action="export-glb" onclick={downloadGlb}>Download .glb</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'geonodes'}
				data-agent-action="toggle-geonodes"
				onclick={() => {
					toggleDrawer('geonodes');
					if (activeDrawer === 'geonodes' && !Object.keys(geoParams).length) loadGeoPreset(geoPresetKey);
				}}
			>
				Geometry Nodes
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'variants'}
				data-agent-action="toggle-variants"
				onclick={() => toggleDrawer('variants')}
			>
				Multi-Tier Variants
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'prefab'}
				data-agent-action="toggle-prefab-export"
				onclick={() => toggleDrawer('prefab')}
			>
				Godot / Unity Prefab
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'web'}
				data-agent-action="toggle-web-export"
				onclick={() => toggleDrawer('web')}
			>
				Web / R3F / Threlte
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'svg'}
				data-agent-action="toggle-svg-to-3d"
				onclick={() => toggleDrawer('svg')}
			>
				SVG → 3D
			</button>
			<button type="button" class="btn" data-agent-action="bake-physics-shatter" onclick={downloadPhysicsShatter}>
				Physics Shatter .glb
			</button>
			<button type="button" class="btn" data-agent-action="bake-spritesheet" onclick={downloadSpriteSheet}>
				2.5D Sprite Sheet
			</button>
			<button type="button" class="btn" data-agent-action="export-3mf" onclick={() => downloadPrintFile('3mf')}>
				3D Print (.3mf)
			</button>
			<button type="button" class="btn" data-agent-action="export-usdz" onclick={downloadUsdz}>
				Apple AR (.usdz)
			</button>
			<button type="button" class="btn" data-agent-action="export-blender-py" onclick={downloadBlenderPy}>
				Blender 4.x (.py)
			</button>
			<button type="button" class="btn" data-agent-action="equip-loadout" onclick={applyEquipmentLoadout}>
				+ Equip Loadout
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'mocap'}
				data-agent-action="toggle-mocap"
				onclick={() => toggleDrawer('mocap')}
			>
				Retarget .bvh / .glb
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'retopo'}
				data-agent-action="toggle-retopo"
				onclick={() => toggleDrawer('retopo')}
			>
				Quad Retopo &amp; Bake
			</button>
			<button type="button" class="btn" data-agent-action="showcase-card" onclick={downloadShowcaseCard}>
				4-Panel Proof PNG
			</button>
			<button
				type="button"
				class="btn"
				disabled={isRaytracing}
				data-agent-action="pathtrace-png"
				onclick={downloadRaytracedPng}
			>
				{isRaytracing ? 'Rendering PNG...' : 'Studio PNG'}
			</button>
			<button type="button" class="btn" data-agent-action="share-url" onclick={shareSceneUrl}>Share Link</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'byok'}
				data-agent-action="toggle-byok"
				onclick={() => toggleDrawer('byok')}
			>
				AI Mesh (Local / BYOK)
			</button>
		</div>
	</header>

	<form
		class="quick-bar"
		onsubmit={(e) => {
			e.preventDefault();
			runQuickPrompt();
		}}
	>
		<label class="quick-label" for="quick-prompt-input">Prompt → 3D (Zero API Cost)</label>
		<input
			id="quick-prompt-input"
			type="text"
			bind:value={quickPrompt}
			placeholder='Try: "armored goblin scout with spear", "cyberpunk mech boss", "emerald loot chest", "gold lightning 3D SaaS icon"'
		/>
		<button type="submit" class="btn primary" data-agent-action="quick-create">Generate 3D</button>
	</form>
	{/if}

	{#if statusNotice}
		<div class="notice" role="status" aria-live="polite">{statusNotice}</div>
	{/if}

	{#if activeDrawer === 'geonodes'}
		{@const activeGeo = GEO_GRAPH_PRESETS[geoPresetKey]}
		<section class="byok-panel" aria-label="Parametric Geometry Nodes Generator">
			<div class="byok-head">
				<h2>Declarative Geometry Nodes &amp; Parametric Sliders (<code>eval_geograph</code>)</h2>
				<span class="badge">clayform-graph/1 · Real-Time Catenary, Ivy &amp; Booleans</span>
			</div>
			<p>
				Select a parametric generator graph and drag any parameter slider — catenary cables, helical stairs, space-colonization climbing
				ivy, and boolean panels re-evaluate deterministically into <code>clayform/1</code> parts.
			</p>
			<div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;">
				{#each Object.entries(GEO_GRAPH_PRESETS) as [key, g] (key)}
					<button
						type="button"
						class="chip"
						style={geoPresetKey === key ? 'background:#1c3f94;color:#fff;border-color:#1c3f94;' : ''}
						onclick={() => loadGeoPreset(key)}
					>
						{g.name}
					</button>
				{/each}
			</div>
			{#if activeGeo}
				<div class="byok-grid">
					{#each Object.entries(activeGeo.params) as [pKey, pDef] (pKey)}
						<label>
							<span>{pDef.label ?? pKey}: <code>{geoParams[pKey] ?? pDef.default}</code></span>
							{#if pDef.type === 'number'}
								<input
									type="range"
									min={pDef.min}
									max={pDef.max}
									step={pDef.step ?? 0.05}
									value={Number(geoParams[pKey] ?? pDef.default)}
									oninput={(e) => updateGeoParam(pKey, Number((e.currentTarget as HTMLInputElement).value))}
								/>
							{:else if pDef.type === 'color'}
								<input
									type="color"
									value={String(geoParams[pKey] ?? pDef.default)}
									oninput={(e) => updateGeoParam(pKey, (e.currentTarget as HTMLInputElement).value)}
									style="height: 36px; padding: 2px;"
								/>
							{/if}
						</label>
					{/each}
				</div>
			{/if}
		</section>
	{/if}

	{#if activeDrawer === 'variants'}
		<section class="byok-panel" aria-label="Multi-Tier Game and Web Variant Generator">
			<div class="byok-head">
				<h2>One-Call Multi-Tier Game &amp; Web Variant Generator (<code>generate_variants</code>)</h2>
				<span class="badge">Critic-Verified · Optional 1-Draw-Call Atlas</span>
			</div>
			<p>
				Derive 2–8 accessible, distinct loot/enemy rarity tiers or A/B web colorways from any character, prop, or 3D icon in a single
				call — complete with a side-by-side contact sheet PNG and <code>variants.json</code> manifest.
			</p>
			<div class="byok-grid">
				<label>
					<span>Batch Size (2–8 Tiers)</span>
					<input type="number" min="2" max="8" step="1" bind:value={variantCount} />
				</label>
				<div style="grid-column: span 2;">
					<span style="display: block; font-size: 12px; font-weight: 600; color: var(--muted); margin-bottom: 6px;">
						Live 1-Click Tier Preview on Current Asset
					</span>
					<div style="display: flex; flex-wrap: wrap; gap: 6px;">
						<button type="button" class="chip" onclick={() => previewVariantTheme('common')}>Common Iron</button>
						<button type="button" class="chip" onclick={() => previewVariantTheme('frost')}>Frostborn (Rare)</button>
						<button type="button" class="chip" onclick={() => previewVariantTheme('ember')}>Emberforge (Rare)</button>
						<button type="button" class="chip" onclick={() => previewVariantTheme('emerald')}>Venomwood (Uncommon)</button>
						<button type="button" class="chip" onclick={() => previewVariantTheme('arcane')}>Arcane Void (Epic)</button>
						<button type="button" class="chip" onclick={() => previewVariantTheme('obsidian')}>Obsidian Shadow (Epic)</button>
						<button type="button" class="chip" onclick={() => previewVariantTheme('royal')}>Royal Sun (Legendary)</button>
						<button type="button" class="chip" onclick={() => previewVariantTheme('cyber')}>Neon Synth (Mythic)</button>
					</div>
				</div>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="download-variants" onclick={downloadVariantsBundle}>
					Generate &amp; Download {variantCount}-Variant Sheet (.png + variants.json)
				</button>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'retopo'}
		<section class="byok-panel" aria-label="Quad-Dominant Retopology and High-to-Low Normal Baking">
			<div class="byok-head">
				<h2>Clean Quad-Dominant Retopology &amp; High-to-Low Poly Normal Bake (<code>retopo_scene</code>)</h2>
				<span class="badge">Conformal LSCM UVs · 4-Vertex Quad .OBJ</span>
			</div>
			<p>
				Relax coarse edge loops tangentially onto the exact SDF surface to export a subdivision-ready 4-vertex Wavefront
				<code>.obj</code> quad mesh, or bake high-resolution SDF normal, AO, weathering, and ORM maps onto a low-poly game
				<code>.glb</code>.
			</p>
			<div class="byok-grid">
				<label>
					<span>Target Quad Grid Resolution</span>
					<input type="number" min="18" max="64" step="2" bind:value={retopoRes} />
				</label>
				<label>
					<span>High-Poly Bake SDF Resolution</span>
					<input type="number" min="64" max="140" step="8" bind:value={retopoHighRes} />
				</label>
				<label>
					<span>Conformal Atlas Resolution (px)</span>
					<select bind:value={retopoTexSize}>
						<option value={512}>512 × 512 (Fast)</option>
						<option value={1024}>1024 × 1024 (Production)</option>
					</select>
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="bake-high-to-low" onclick={downloadHighToLowGlb}>
					Bake &amp; Download High→Low .glb
				</button>
				<button type="button" class="btn" data-agent-action="download-quad-obj" onclick={downloadQuadObj}>
					Download Clean Quad .obj
				</button>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'mocap'}
		<section class="byok-panel" aria-label="External BVH and Mixamo GLB Animation Retargeting">
			<div class="byok-head">
				<h2>External <code>.bvh</code> MoCap &amp; Mixamo <code>.glb</code> Animation Retargeting (<code>retarget_animation</code>)</h2>
				<span class="badge">T-Pose / A-Pose Auto-Align · Anti-Foot-Slide Stride Scale</span>
			</div>
			<p>
				Retarget external motion-capture <code>.bvh</code> or animated Mixamo / Quaternius <code>.glb</code> files directly onto the active
				Clayform character rig right in your browser.
			</p>
			<div class="byok-grid">
				<label style="grid-column: span 2;">
					<span>BVH Motion Capture Data</span>
					<textarea class="svg-box" rows="4" bind:value={bvhInput}></textarea>
				</label>
				<label>
					<span>Target Clip ID &amp; File Upload (<code>.bvh</code> / <code>.glb</code>)</span>
					<input type="text" bind:value={retargetClipId} placeholder="mocap_victory" />
					<input type="file" accept=".bvh,.glb" onchange={handleAnimFileUpload} style="margin-top: 6px; font-size: 13px;" />
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="retarget-bvh" onclick={runRetargetBvhText}>
					Retarget &amp; Play on Current Character
				</button>
				<button
					type="button"
					class="chip"
					onclick={() => {
						bvhInput = SAMPLE_BVH;
						retargetClipId = 'mocap_victory';
						runRetargetBvhText();
					}}>Sample MoCap: Victory Wave &amp; Squat</button
				>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'web'}
		<section class="byok-panel" aria-label="Export Interactive Web Component">
			<div class="byok-head">
				<h2>Export Interactive 3D Hero Component (<code>export_web</code>)</h2>
				<span class="badge">Scroll-Story · Part Hotspots · Zero Server Cost</span>
			</div>
			<p>
				Generate a drop-in Svelte 5, Threlte, React / Next.js (<code>'use client'</code>), React Three Fiber, or Custom Element HTML
				snippet with embedded <code>.glb</code>, part-anchored 3D HTML callout hotspots, <code>IntersectionObserver</code> auto-pause, and
				<code>prefers-reduced-motion</code> support.
			</p>
			<div class="byok-grid">
				<label>
					<span>Target Framework</span>
					<select bind:value={webFormat}>
						<option value="svelte">Svelte 5 Standalone (.svelte)</option>
						<option value="threlte">Threlte Canvas Group (.threlte.svelte)</option>
						<option value="react">React / Next.js Standalone (.tsx)</option>
						<option value="r3f">React Three Fiber Group (.r3f.tsx)</option>
						<option value="html">Plain HTML Custom Element (.html)</option>
					</select>
				</label>
				<label>
					<span>Hero Interaction Preset</span>
					<select bind:value={webInteraction}>
						<option value="cursor-follow">Cursor Follow (Smooth Tilt)</option>
						<option value="scroll-story">Scroll-Story Keyframes (360° + Zoom + Explode)</option>
						<option value="scroll-rotate">Scroll Turntable (360° on Scroll)</option>
						<option value="hover-bounce">Hover Bounce + Gentle Spin</option>
						<option value="exploded">Exploded Parts View (Hover / Scroll)</option>
						<option value="orbit">Continuous Turntable</option>
					</select>
				</label>
				<label>
					<span>Part-Anchored HTML Callout Hotspots</span>
					<div class="inline-inputs" style="align-items: center; min-height: 38px;">
						<input type="checkbox" bind:checked={webIncludeHotspots} style="width: 18px; height: 18px;" />
						<span style="font-size: 13px; color: var(--fg);">Auto-anchor HTML badges to semantic Part IDs</span>
					</div>
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="download-web-component" onclick={downloadWebHero}>
					Download
					{webFormat === 'threlte'
						? '.threlte.svelte'
						: webFormat === 'r3f'
							? '.r3f.tsx'
							: webFormat === 'svelte'
								? '.svelte'
								: webFormat === 'react'
									? '.tsx'
									: '.html'}
				</button>
				<button type="button" class="btn" data-agent-action="copy-web-component" onclick={copyWebHero}>Copy Component Code</button>
				<button type="button" class="btn" onclick={downloadClayJson}>Download .clay.json</button>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'prefab'}
		<section class="byok-panel" aria-label="Export Playable Game Engine Prefab">
			<div class="byok-head">
				<h2>Export Playable Game Prefab &amp; Controller (<code>export_prefab</code>)</h2>
				<span class="badge">Anti-Foot-Slide Walk Speed · Socket Helpers</span>
			</div>
			<p>
				Export a ready-to-play <code>.glb</code> together with a Godot 4 <code>.tscn</code> scene + <code>.gd</code> GDScript controller
				(<code>CharacterBody3D</code> / <code>RigidBody3D</code> + <code>CapsuleShape3D</code>) or a Unity C#
				<code>CharacterController</code> script calibrated to Clayform's planted gait speed.
			</p>
			<div class="byok-grid">
				<label>
					<span>Game Engine</span>
					<select bind:value={prefabEngine}>
						<option value="godot">Godot 4 (.glb + .tscn + .gd controller)</option>
						<option value="unity">Unity (.glb + Controller.cs MonoBehaviour)</option>
					</select>
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="download-prefab" onclick={downloadPrefab}>
					Download {prefabEngine === 'godot' ? 'Godot 4 Prefab Bundle' : 'Unity Prefab Bundle'}
				</button>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'svg'}
		<section class="byok-panel" aria-label="Convert 2D SVG to 3D">
			<div class="byok-head">
				<h2>2D SVG Logo / Icon → Beveled 3D Mesh (<code>import_svg</code>)</h2>
				<span class="badge">Auto Hole-Carving + Bevel</span>
			</div>
			<p>
				Paste any <code>&lt;svg&gt;</code> icon, brand mark, or path string. Inner contours automatically carve real holes.
			</p>
			<div class="byok-grid">
				<label style="grid-column: span 2;">
					<span>SVG Markup or Path <code>d="..."</code></span>
					<textarea class="svg-box" rows="3" bind:value={svgInput}></textarea>
				</label>
				<label>
					<span>Extrude Depth (m) &amp; Color</span>
					<div class="inline-inputs">
						<input type="number" step="0.01" min="0.02" max="1" bind:value={svgDepth} />
						<input type="color" bind:value={svgColor} style="padding: 2px; height: 38px;" />
					</div>
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="convert-svg" onclick={convertSvgToScene}>
					Extrude SVG in 3D
				</button>
				<button
					type="button"
					class="chip"
					onclick={() => {
						svgInput = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="18"/></svg>`;
						convertSvgToScene();
					}}>Sample: Ring Badge (Hole Carve)</button
				>
				<button
					type="button"
					class="chip"
					onclick={() => {
						svgInput = `<svg viewBox="0 0 100 100"><path d="M50 8 L86 24 V52 C86 74 70 88 50 95 C30 88 14 74 14 52 V24 Z"/><circle cx="50" cy="48" r="14"/></svg>`;
						convertSvgToScene();
					}}>Sample: Emblem Shield</button
				>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'byok'}
		<section class="byok-panel" aria-label="Local and BYOK 3D Mesh Generator">
			<div class="byok-head">
				<h2>Hybrid AI Mesh + Procedural Rig Bridge (<code>generate_part</code>)</h2>
				<span class="badge">Free Local GPU or Bring-Your-Own-Key</span>
			</div>
			<p>
				Generate an organic 3D part using a free local open-weight model (TRELLIS / Hunyuan3D / TripoSR) or your own Meshy / Tripo3D API
				key, and attach it directly onto a rigged Clayform character. Keys stay strictly on your machine.
			</p>
			<div class="byok-grid">
				<label>
					<span>Provider</span>
					<select bind:value={byokProvider}>
						<option value="local">Local Open-Weight Server (Free, $0)</option>
						<option value="meshy">Meshy API (BYOK — Your Own Key)</option>
						<option value="tripo">Tripo3D API (BYOK — Your Own Key)</option>
					</select>
				</label>
				{#if byokProvider === 'local'}
					<label>
						<span>Local Endpoint URL</span>
						<input type="url" bind:value={byokEndpoint} placeholder="http://127.0.0.1:8000" />
					</label>
				{:else}
					<label>
						<span>Your {byokProvider === 'meshy' ? 'Meshy' : 'Tripo3D'} API Key (BYOK)</span>
						<input type="password" bind:value={byokKey} placeholder="Enter your personal API key..." />
					</label>
				{/if}
				<label>
					<span>Part ID &amp; Attach Target</span>
					<div class="inline-inputs">
						<input type="text" bind:value={byokPartId} placeholder="part_id" />
						<input type="text" bind:value={byokAttachTo} placeholder="attach to (e.g. head)" />
					</div>
				</label>
				<label>
					<span>3D Prompt</span>
					<input type="text" bind:value={byokPrompt} placeholder="ornate dragon-crest shield" />
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" onclick={copyMcpCommand}>Copy MCP Tool Call</button>
				<span class="hint">Run in Claude Code / Cursor via <code>generate_part</code> — zero platform fees.</span>
			</div>
		</section>
	{/if}

	<div class="workspace">
		<section class="editor-pane" aria-label="Scene editor">
			<div class="pane-bar">
				<label class="tpl-select">
					<span>Template ({data.templates.length})</span>
					<select
						data-agent-action="select-template"
						value={selectedTemplateId}
						onchange={(e) => selectTemplate((e.currentTarget as HTMLSelectElement).value, true)}
					>
						{#each data.templates as t (t.id)}
							<option value={t.id}>{t.id} — {t.title}</option>
						{/each}
					</select>
				</label>
				<div class="undo-group">
					{#if stats.fixCount > 0}
						<button type="button" class="btn sm primary" data-agent-action="auto-fix" onclick={runAutoFix}>
							Auto-Fix ({stats.fixCount})
						</button>
					{/if}
					<button type="button" class="btn sm" disabled={!undoStack.length} onclick={undo}>Undo</button>
					<button type="button" class="btn sm" disabled={!redoStack.length} onclick={redo}>Redo</button>
				</div>
			</div>

			<div class="presets-bar">
				<span class="preset-label">Agent Workflows:</span>
				<button type="button" class="chip" data-agent-action="tpl-knight" onclick={() => selectTemplate('knight', true)}>
					Knight + Socket
				</button>
				<button type="button" class="chip" data-agent-action="tpl-dragon" onclick={() => selectTemplate('dragon', true)}>
					Boss Dragon
				</button>
				<button type="button" class="chip" data-agent-action="tpl-mech" onclick={() => selectTemplate('robot_mech', true)}>
					Robot Mech
				</button>
				<button type="button" class="chip" data-agent-action="tpl-chest" onclick={() => selectTemplate('chest', true)}>
					Loot Chest
				</button>
				<button type="button" class="chip" data-agent-action="tpl-web-icon" onclick={() => insertMacro('ui_3d_icon')}>
					3D Web Icon
				</button>
				<button type="button" class="chip" data-agent-action="tpl-biome" onclick={() => insertMacro('biome_tile')}>
					Biome Tile
				</button>
			</div>

			<div class="presets-bar">
				<span class="preset-label">PBR &amp; Modifiers:</span>
				<button type="button" class="chip" data-agent-action="preset-glass-potion" onclick={() => applyHyperPreset('glass_potion')}>
					Glass Elixir (Refractive)
				</button>
				<button type="button" class="chip" data-agent-action="preset-weathered-mech" onclick={() => applyHyperPreset('weathered_mech')}>
					Weathered Mech + Panel Lines
				</button>
				<button type="button" class="chip" data-agent-action="preset-furry-creature" onclick={() => applyHyperPreset('furry_creature')}>
					3D Fur Cards + Sheen
				</button>
				<button type="button" class="chip" data-agent-action="preset-spline-wrap" onclick={() => applyHyperPreset('spline_wrap')}>
					Spline Array + Shrinkwrap
				</button>
			</div>

			<div class="presets-bar">
				<span class="preset-label">Agent edits:</span>
				<button type="button" class="chip" data-agent-action="preset-goblin" onclick={() => applyPreset('goblin')}>
					Goblin from Biped
				</button>
				<button type="button" class="chip" data-agent-action="preset-sockets" onclick={() => applyPreset('sockets')}>
					+ Socket
				</button>
				<button type="button" class="chip" data-agent-action="preset-palette" onclick={() => applyPreset('cyberpunk')}>
					Recolor
				</button>
				<button type="button" class="chip" data-agent-action="preset-actions" onclick={() => applyPreset('actions')}>
					+ Action Clips
				</button>
			</div>

			<div class="presets-bar">
				<span class="preset-label">Parametric macros:</span>
				<button type="button" class="chip" data-agent-action="macro-ui-icon" onclick={() => insertMacro('ui_3d_icon')}>
					+ SaaS 3D Icon
				</button>
				<button type="button" class="chip" data-agent-action="macro-biome" onclick={() => insertMacro('biome_tile')}>
					+ Biome Tile
				</button>
				<button type="button" class="chip" data-agent-action="macro-building" onclick={() => insertMacro('building')}>
					+ Building
				</button>
				<button type="button" class="chip" data-agent-action="macro-vehicle" onclick={() => insertMacro('vehicle')}>
					+ Vehicle
				</button>
				<button type="button" class="chip" data-agent-action="macro-foliage" onclick={() => insertMacro('foliage')}>
					+ Foliage
				</button>
				<button type="button" class="chip" data-agent-action="macro-weapon" onclick={() => insertMacro('weapon')}>
					+ Weapon
				</button>
				<button type="button" class="chip" data-agent-action="macro-wall" onclick={() => insertMacro('modular_wall')}>
					+ Dungeon Wall
				</button>
			</div>

			<textarea
				class="json-input"
				aria-label="Clayform scene JSON document"
				spellcheck="false"
				bind:value={sceneJson}
				oninput={(e) => scheduleCompile((e.currentTarget as HTMLTextAreaElement).value)}
			></textarea>

			{#if parseError}
				<p class="error-box" role="alert">{parseError}</p>
			{/if}
		</section>

		<section class="viewer-pane" aria-label="3D viewport and diagnostics">
			<div class="viewer-toolbar">
				<div class="toggle-group">
					<button
						type="button"
						class="btn sm"
						aria-pressed={hyperRealStudio}
						data-agent-action="toggle-hyper-real-studio"
						onclick={() => (hyperRealStudio = !hyperRealStudio)}
					>
						Physical GPU Studio
					</button>
					{#if hyperRealStudio}
						<select
							aria-label="Studio lighting rig"
							data-agent-action="select-studio-rig"
							bind:value={studioRig}
							style="height: 36px; font-size: 13px; border: 1px solid var(--line-strong); border-radius: var(--radius); padding: 0 8px; background: var(--paper); color: var(--ink);"
						>
							<option value="product_glass">Rig: Product Glass</option>
							<option value="cinematic_rim">Rig: Cinematic Rim</option>
							<option value="turntable_hdri">Rig: Turntable HDRI</option>
							<option value="cyber_neon">Rig: Cyber Neon</option>
						</select>
					{/if}
					<button
						type="button"
						class="btn sm"
						aria-pressed={liveHeroTilt}
						data-agent-action="toggle-hero-tilt"
						onclick={() => (liveHeroTilt = !liveHeroTilt)}
					>
						Cursor Tilt
					</button>
					<button type="button" class="btn sm" aria-pressed={showWire} onclick={() => (showWire = !showWire)}>Wireframe</button>
					<button type="button" class="btn sm" aria-pressed={showPartColors} onclick={() => (showPartColors = !showPartColors)}>
						Mesh IDs
					</button>
					<button type="button" class="btn sm" aria-pressed={showSockets} onclick={() => (showSockets = !showSockets)}>
						Sockets ({stats.sockets.length})
					</button>
					<button type="button" class="btn sm" aria-pressed={showBounds} onclick={() => (showBounds = !showBounds)}>
						Colliders
					</button>
					<button
						type="button"
						class="btn sm"
						aria-pressed={fracturedPreview}
						data-agent-action="toggle-fracture"
						onclick={toggleFracturePreview}
					>
						Voronoi Fracture
					</button>
				</div>

				{#if stats.clips.length && !fracturedPreview}
					<div class="clip-group">
						<select aria-label="Animation clip" bind:value={activeClip}>
							<option value="">Rest Pose</option>
							{#each stats.clips as c (c)}
								<option value={c}>Clip: {c}</option>
							{/each}
						</select>
						<button type="button" class="btn sm" onclick={() => (isPaused = !isPaused)}>
							{isPaused ? 'Play' : 'Pause'}
						</button>
						<button
							type="button"
							class="btn sm"
							onclick={() => (speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : speed === 0.25 ? 2 : 1)}
						>
							{speed}x
						</button>
						<button
							type="button"
							class="btn sm"
							data-agent-action="mix-nla-run-attack"
							title="Layer upper-body attack over lower-body run (NLA)"
							onclick={applyNlaRunAttack}
						>
							+ NLA Run+Attack
						</button>
					</div>
				{/if}
			</div>

			{#if selectedPartId && !embedMode}
				<div class="part-inspector" role="region" aria-label="Selected 3D part direct manipulation">
					<span>Selected Part: <code>{selectedPartId}</code></span>
					<input
						type="color"
						aria-label="Selected part color"
						value="#2563eb"
						onchange={(e) => manipulateSelectedPart({ kind: 'color', hex: (e.currentTarget as HTMLInputElement).value })}
						style="width:28px;height:28px;padding:1px;border:1px solid var(--line);border-radius:6px;cursor:pointer;"
					/>
					<button type="button" class="btn sm" onclick={() => manipulateSelectedPart({ kind: 'scale', factor: 1.12 })}>Scale +</button>
					<button type="button" class="btn sm" onclick={() => manipulateSelectedPart({ kind: 'scale', factor: 0.89 })}>Scale −</button>
					<button type="button" class="btn sm" onclick={() => manipulateSelectedPart({ kind: 'rotateY', delta: 15 })}>Rot +15°</button>
					<button type="button" class="btn sm" onclick={() => manipulateSelectedPart({ kind: 'rotateY', delta: -15 })}>Rot −15°</button>
					<button type="button" class="btn sm" onclick={() => manipulateSelectedPart({ kind: 'nudge', axis: 1, delta: 0.04 })}>Up</button>
					<button type="button" class="btn sm" onclick={() => manipulateSelectedPart({ kind: 'nudge', axis: 1, delta: -0.04 })}>Down</button>
					<button type="button" class="btn sm" onclick={() => manipulateSelectedPart({ kind: 'delete' })}>Delete</button>
					<button type="button" class="btn sm" onclick={() => (selectedPartId = '')}>Close</button>
				</div>
			{:else if !embedMode}
				<div class="part-hint">Tip: Click any part directly on the 3D model to scale, rotate, recolor, nudge, or delete it (writes back to JSON).</div>
			{/if}

			<div class="viewport" bind:this={viewportEl}></div>

			{#if !embedMode}
			<div class="diagnostics">
				<div class="stats-row">
					<span><strong>{stats.parts}</strong> parts ({stats.mirrored} mirrored)</span>
					<span>·</span>
					<span><strong>{stats.triangles.toLocaleString('en')}</strong> SDF tris</span>
					<span>·</span>
					<span>built in <strong>{stats.buildMs} ms</strong></span>
					<span>·</span>
					<span><strong>{stats.sockets.length}</strong> sockets</span>
					<span>·</span>
					<span><strong>{stats.clips.length}</strong> clips</span>
				</div>
				{#each stats.issues as iss, i (i)}
					<p class="issue {iss.severity}">{iss.text}</p>
				{/each}
			</div>
			{/if}
		</section>
	</div>
</main>

<style>
	.play-wrap {
		max-width: 1360px;
		margin: 0 auto;
		padding: var(--s5);
	}
	.play-wrap.embed-only {
		padding: 0;
		max-width: none;
	}
	.play-wrap.embed-only :global(.editor-pane) {
		display: none;
	}
	.play-wrap.embed-only :global(.workspace) {
		grid-template-columns: 1fr;
	}
	.part-inspector {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		padding: 8px 12px;
		background: #eff6ff;
		border-bottom: 1px solid #bfdbfe;
		font-size: 12.5px;
		color: #1e3a8a;
	}
	.part-hint {
		padding: 6px 12px;
		background: #f9fafb;
		border-bottom: 1px solid var(--line);
		font-size: 12px;
		color: #6b7280;
	}
	.play-top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s4);
		margin-bottom: var(--s4);
	}
	h1 {
		margin: 0;
		font-size: clamp(26px, 3.6vw, 36px);
		letter-spacing: -0.02em;
	}
	.play-top p {
		margin: var(--s1) 0 0;
		color: var(--ink-2);
		max-width: 68ch;
		font-size: 15px;
	}
	.top-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s2);
	}
	.btn {
		font: inherit;
		font-size: 14px;
		font-weight: 600;
		min-height: 40px;
		padding: 0 var(--s4);
		border: 1px solid var(--line-strong);
		background: var(--paper);
		color: var(--ink);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.btn:hover:not(:disabled) {
		background: var(--wash);
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}
	.btn.primary {
		background: var(--blue);
		border-color: var(--blue);
		color: #fff;
	}
	.btn.primary:hover {
		background: #15317a;
	}
	.btn[aria-pressed='true'] {
		background: var(--blue-wash);
		border-color: var(--blue);
		color: var(--blue);
	}
	.btn.sm {
		min-height: 36px;
		padding: 0 var(--s3);
		font-size: 13px;
	}
	.notice {
		background: var(--ok-wash);
		color: var(--ok-ink);
		border: 1px solid #bfdcc9;
		border-radius: var(--radius);
		padding: var(--s2) var(--s4);
		font-size: 14px;
		font-weight: 600;
		margin-bottom: var(--s4);
	}
	.byok-panel {
		background: var(--wash);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		padding: var(--s4);
		margin-bottom: var(--s4);
	}
	.byok-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s2);
	}
	.byok-head h2 {
		margin: 0;
		font-size: 18px;
	}
	.badge {
		font-family: var(--mono);
		font-size: 12px;
		background: var(--ok-wash);
		color: var(--ok-ink);
		padding: 2px 8px;
		border-radius: 4px;
	}
	.byok-panel p {
		margin: var(--s2) 0 var(--s3);
		font-size: 14px;
		color: var(--ink-2);
	}
	.byok-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: var(--s3);
	}
	.byok-grid label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 13px;
		font-weight: 600;
	}
	.byok-grid input,
	.byok-grid select,
	.svg-box {
		font: inherit;
		font-size: 13.5px;
		min-height: 38px;
		padding: 6px var(--s3);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--paper);
	}
	.svg-box {
		font-family: var(--mono);
		font-size: 12px;
	}
	.inline-inputs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--s2);
	}
	.byok-foot {
		margin-top: var(--s3);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s2);
	}
	.hint {
		font-size: 13px;
		color: var(--ink-3);
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		gap: var(--s4);
		align-items: stretch;
	}
	.editor-pane,
	.viewer-pane {
		min-width: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--paper);
		display: flex;
		flex-direction: column;
	}
	.pane-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s2);
		padding: var(--s3);
		border-bottom: 1px solid var(--line);
		background: var(--wash);
	}
	.tpl-select {
		display: flex;
		align-items: center;
		gap: var(--s2);
		font-size: 13.5px;
		font-weight: 600;
		flex: 1;
		min-width: 0;
	}
	.tpl-select select {
		font: inherit;
		font-size: 14px;
		min-height: 38px;
		padding: 0 var(--s3);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--paper);
		flex: 1;
		min-width: 0;
	}
	.undo-group {
		display: flex;
		gap: var(--s1);
	}
	.presets-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s2);
		padding: var(--s2) var(--s3);
		border-bottom: 1px solid var(--line);
	}
	.preset-label {
		font-size: 12.5px;
		color: var(--ink-3);
		font-weight: 600;
	}
	.chip {
		font: inherit;
		font-size: 12.5px;
		padding: 4px 10px;
		min-height: 32px;
		border: 1px solid var(--blue-line);
		background: var(--blue-wash);
		color: var(--blue);
		font-weight: 600;
		border-radius: 999px;
		cursor: pointer;
	}
	.chip:hover {
		background: #dce5f7;
	}
	.json-input {
		flex: 1;
		width: 100%;
		min-height: 460px;
		border: 0;
		padding: var(--s3);
		font-family: var(--mono);
		font-size: 12.5px;
		line-height: 1.5;
		color: var(--ink);
		background: var(--paper);
		resize: vertical;
	}
	.json-input:focus {
		outline: none;
	}
	.error-box {
		margin: 0;
		padding: var(--s2) var(--s3);
		background: #fef2f2;
		color: #991b1b;
		border-top: 1px solid #fecaca;
		font-family: var(--mono);
		font-size: 12px;
		white-space: pre-wrap;
	}
	.viewer-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s2);
		padding: var(--s3);
		border-bottom: 1px solid var(--line);
		background: var(--wash);
	}
	.toggle-group,
	.clip-group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s1);
	}
	.clip-group select {
		font: inherit;
		font-size: 13px;
		min-height: 36px;
		padding: 0 var(--s2);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--paper);
	}
	.viewport {
		width: 100%;
		height: 500px;
		position: relative;
		background: #f4f6f8;
	}
	.diagnostics {
		padding: var(--s3);
		border-top: 1px solid var(--line);
		background: var(--wash);
		font-size: 13px;
	}
	.stats-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s2);
		color: var(--ink-2);
		font-family: var(--mono);
		font-size: 12.5px;
	}
	.issue {
		margin: var(--s2) 0 0;
		padding: 4px 8px;
		border-radius: 4px;
		font-size: 12.5px;
	}
	.issue.ok {
		background: var(--ok-wash);
		color: var(--ok-ink);
	}
	.issue.warn {
		background: #fef3c7;
		color: #92400e;
	}
	.issue.error {
		background: #fee2e2;
		color: #991b1b;
	}
	.quick-bar {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		margin-bottom: var(--s4);
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		background: var(--paper);
		flex-wrap: wrap;
	}
	.quick-label {
		font-size: 13px;
		font-weight: 600;
		color: var(--ink);
		white-space: nowrap;
	}
	.quick-bar input {
		flex: 1;
		min-width: 220px;
		font: inherit;
		font-size: 14px;
		padding: 8px 10px;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		background: #fff;
		color: var(--ink);
	}
	.quick-bar input:focus {
		outline: 2px solid var(--blue);
		outline-offset: -1px;
	}
	@media (max-width: 960px) {
		.workspace {
			grid-template-columns: minmax(0, 1fr);
		}
		.viewport {
			height: 380px;
		}
		.json-input {
			min-height: 320px;
		}
	}
	@media (max-width: 640px) {
		.play-wrap {
			padding: var(--s4);
		}
		.top-actions {
			width: 100%;
		}
		.top-actions .btn {
			flex: 1;
		}
	}
</style>
