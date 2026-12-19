import type { RequestHandler } from './$types';
import {
	applyOps,
	buildDungeon,
	buildScene,
	createStarterProject,
	critique,
	DUNGEON_PRESETS,
	emptyScene,
	equipCharacter,
	evaluateGeoGraph,
	expandMacro,
	exportBlenderScript,
	exportPrefab,
	exportQuadObj,
	exportWebComponent,
	extractFixes,
	generateVariants,
	GEO_GRAPH_PRESETS,
	getTemplate,
	LIBRARY,
	MACROS,
	parseBvh,
	parseScene,
	quickCreate,
	retargetToScene,
	retopologizeBuild,
	svgToParts,
	TEMPLATES,
	VERSION,
	type DungeonTheme,
	type EquipmentItemId,
	type MacroKind,
	type PrefabEngine,
	type PrefabKind,
	type StarterStack,
	type VariantThemeId,
	type WebExportFormat,
	type WebHotspot,
	type WebInteractionPreset
} from '../../../../../src/browser.js';
import { INSTALL, NPM, REPO, SITE_NAME, SITE_URL } from '$lib/meta';

export const prerender = false;

const CORS_HEADERS = {
	'content-type': 'application/json; charset=utf-8',
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, POST, OPTIONS',
	'access-control-allow-headers': 'content-type'
};

const MCP_TOOLS = [
	{
		name: 'quick_create',
		description:
			'One-shot deterministic Prompt-to-3D scene scaffold ($0 API cost): turns a natural-language prompt into a validated clayform/1 scene.',
		inputSchema: {
			type: 'object',
			required: ['prompt'],
			properties: {
				prompt: { type: 'string' },
				name: { type: 'string' },
				resolution: { type: 'number' }
			}
		}
	},
	{
		name: 'generate_variants',
		description:
			'Generate 2..8 critic-verified game/web variants (common, frost, ember, arcane, emerald, royal, obsidian, cyber) with variants.json loot/enemy table.',
		inputSchema: {
			type: 'object',
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' },
				count: { type: 'number' },
				themes: {
					type: 'array',
					items: { type: 'string', enum: ['common', 'frost', 'ember', 'arcane', 'emerald', 'royal', 'obsidian', 'cyber'] }
				}
			}
		}
	},
	{
		name: 'list_templates',
		description: 'List all 53 verified Clayform 3D starter templates with tags and descriptions.',
		inputSchema: { type: 'object', properties: { tag: { type: 'string' } } }
	},
	{
		name: 'list_macros',
		description: 'List parametric 3D macro builders (building, vehicle, foliage, weapon, modular_wall, biome_tile, ui_3d_icon).',
		inputSchema: { type: 'object', properties: {} }
	},
	{
		name: 'expand_macro',
		description: 'Generate a complete clayform/1 scene from a parametric macro builder and run critics.',
		inputSchema: {
			type: 'object',
			required: ['kind'],
			properties: {
				kind: {
					type: 'string',
					enum: ['building', 'vehicle', 'foliage', 'weapon', 'modular_wall', 'biome_tile', 'ui_3d_icon']
				},
				id: { type: 'string' },
				params: { type: 'object' }
			}
		}
	},
	{
		name: 'svg_to_3d',
		description: 'Convert 2D <svg> markup or SVG path d="..." into a beveled 3D clayform/1 scene (with automatic hole carving).',
		inputSchema: {
			type: 'object',
			required: ['svg'],
			properties: {
				id: { type: 'string' },
				svg: { type: 'string' },
				size: { type: 'number' },
				depth: { type: 'number' },
				color: { type: 'string' }
			}
		}
	},
	{
		name: 'inspect_scene',
		description: 'Parse, build, and run geometric & readability critics (+ suggested_ops) on a clayform/1 scene or template ID.',
		inputSchema: {
			type: 'object',
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' },
				auto_fix: { type: 'boolean' }
			}
		}
	},
	{
		name: 'export_web',
		description:
			'Generate a single-file Svelte 5 (.svelte), React (.tsx), React Three Fiber (.r3f.tsx), Threlte (.threlte.svelte), or Custom Element (.html) interactive 3D hero component with cursor-follow, scroll-story keyframes, and part-anchored HTML hotspots.',
		inputSchema: {
			type: 'object',
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' },
				format: { type: 'string', enum: ['svelte', 'react', 'r3f', 'threlte', 'html'] },
				interaction: { type: 'string', enum: ['cursor-follow', 'scroll-rotate', 'scroll-story', 'hover-bounce', 'exploded', 'orbit'] },
				hotspots: {
					type: 'array',
					items: {
						type: 'object',
						required: ['part', 'label'],
						properties: { part: { type: 'string' }, label: { type: 'string' }, detail: { type: 'string' } }
					}
				}
			}
		}
	},
	{
		name: 'export_prefab',
		description:
			'Generate a ready-to-play Godot 4 (.tscn + .gd) or Unity (Controller.cs) prefab script calibrated to Clayform walk speed.',
		inputSchema: {
			type: 'object',
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' },
				engine: { type: 'string', enum: ['godot', 'unity'] },
				kind: { type: 'string', enum: ['character', 'prop', 'vehicle'] }
			}
		}
	},
	{
		name: 'retopo_scene',
		description:
			'Retopologize a clayform/1 scene or template into clean 4-vertex quad-dominant topology with tangential SDF relaxation and export Wavefront quad .obj.',
		inputSchema: {
			type: 'object',
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' },
				target_resolution: { type: 'number' }
			}
		}
	},
	{
		name: 'retarget_bvh',
		description:
			'Retarget a BioVision .bvh motion-capture string onto any clayform/1 character template or scene with T-pose alignment and anti-foot-slide stride scaling.',
		inputSchema: {
			type: 'object',
			required: ['bvh'],
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' },
				bvh: { type: 'string' },
				clip_id: { type: 'string' },
				speed: { type: 'number' }
			}
		}
	},
	{
		name: 'create_starter_project',
		description:
			'Scaffold a complete runnable 3D starter project (godot, unity, r3f, or sveltekit) pre-loaded with any Clayform template or scene.',
		inputSchema: {
			type: 'object',
			required: ['stack'],
			properties: {
				stack: { type: 'string', enum: ['godot', 'unity', 'r3f', 'sveltekit'] },
				template: { type: 'string' },
				project_name: { type: 'string' }
			}
		}
	},
	{
		name: 'eval_geograph',
		description:
			'Evaluate a declarative Geometry Nodes preset (suspension_bridge, spiral_staircase, overgrown_pillar, scifi_corridor, castle_rampart, cable_rack) into a clayform/1 scene.',
		inputSchema: {
			type: 'object',
			properties: {
				preset: {
					type: 'string',
					enum: ['suspension_bridge', 'spiral_staircase', 'overgrown_pillar', 'scifi_corridor', 'castle_rampart', 'cable_rack']
				},
				params: { type: 'object' }
			}
		}
	},
	{
		name: 'equip_character',
		description:
			'Equip modular weapons, shields, helmets, hats, collision capes, backpacks, or pauldrons onto any template or scene with SOCKET_* tags.',
		inputSchema: {
			type: 'object',
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' },
				items: { type: 'array', items: { type: 'string' } },
				body_build: { type: 'string', enum: ['balanced', 'heroic', 'stout', 'agile'] }
			}
		}
	},
	{
		name: 'build_dungeon',
		description:
			'Solve a connected 3D modular indoor dungeon (crypt, scifi_station, castle_keep, cyber_arena) with A* spawn-to-exit path proof and Godot 4 .tscn.',
		inputSchema: {
			type: 'object',
			properties: {
				theme: { type: 'string', enum: ['crypt', 'scifi_station', 'castle_keep', 'cyber_arena'] },
				rooms: { type: 'number' },
				seed: { type: 'number' }
			}
		}
	},
	{
		name: 'export_blender',
		description: 'Translate any clayform/1 scene or template into an editable Blender 4.x Python (bpy) scene script.',
		inputSchema: {
			type: 'object',
			properties: {
				template: { type: 'string' },
				scene: { type: 'object' }
			}
		}
	}
];

async function executeAction(name: string, args: Record<string, any> = {}): Promise<Record<string, unknown>> {
	switch (name) {
		case 'list_templates': {
			const tag = typeof args.tag === 'string' ? args.tag.toLowerCase() : '';
			const items = TEMPLATES.filter((t) => !tag || t.tags.some((x) => x.toLowerCase().includes(tag))).map((t) => ({
				id: t.id,
				title: t.title,
				tags: t.tags,
				description: t.description,
				parts: t.scene.parts.length,
				clips: (t.scene.clips ?? []).map((c) => c.id)
			}));
			return { count: items.length, templates: items };
		}
		case 'list_macros': {
			return { macros: MACROS, libraryPartsCount: LIBRARY.length };
		}
		case 'expand_macro': {
			const kind = String(args.kind ?? 'building') as MacroKind;
			const id = typeof args.id === 'string' && args.id ? args.id : kind;
			const exp = expandMacro(kind, id, (args.params as Record<string, unknown>) ?? {});
			const scene = emptyScene(`Macro ${kind}`);
			scene.palette = exp.palette;
			scene.parts = exp.parts;
			const built = buildScene(scene, { resolution: 48 });
			const report = critique(built);
			return { scene, report };
		}
		case 'svg_to_3d': {
			if (typeof args.svg !== 'string' || !args.svg.trim()) throw new Error('svg string is required');
			const id = typeof args.id === 'string' && args.id ? args.id : 'svg_logo';
			const scene = emptyScene('SVG 3D Model');
			scene.settings = { resolution: 56, edges: 'sharp' };
			scene.parts = svgToParts(args.svg, {
				id,
				size: typeof args.size === 'number' ? args.size : 0.5,
				depth: typeof args.depth === 'number' ? args.depth : 0.08,
				material: { color: typeof args.color === 'string' ? args.color : '#2563eb', roughness: 0.3, metalness: 0.2 }
			});
			const built = buildScene(scene, { resolution: 48 });
			return { scene, report: critique(built) };
		}
		case 'inspect_scene': {
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			}
			let built = buildScene(targetScene, { resolution: 48 });
			let report = critique(built);
			const fixes = extractFixes(report);
			if (args.auto_fix && fixes.length > 0) {
				const fixed = applyOps(targetScene, fixes);
				if (fixed.ok) {
					targetScene = fixed.scene;
					built = buildScene(targetScene, { resolution: 48 });
					report = critique(built);
				}
			}
			return { scene: targetScene, report, suggested_ops: fixes };
		}
		case 'export_web': {
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else if (args.scene) {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			} else {
				targetScene = getTemplate('robot')!.scene;
			}
			const built = buildScene(targetScene, { resolution: 44 });
			const out = exportWebComponent(built, {
				format: (args.format as WebExportFormat) ?? 'svelte',
				interaction: (args.interaction as WebInteractionPreset) ?? 'cursor-follow',
				hotspots: Array.isArray(args.hotspots) ? (args.hotspots as WebHotspot[]) : undefined
			});
			return {
				format: out.format,
				filename: out.filename,
				bytes: out.code.length,
				resolvedHotspots: out.resolvedHotspots,
				code: out.code
			};
		}
		case 'generate_variants': {
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else if (args.scene) {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			} else {
				targetScene = getTemplate('chest')!.scene;
			}
			const batch = generateVariants(targetScene, {
				count: typeof args.count === 'number' ? Math.max(2, Math.min(6, args.count)) : 4,
				themes: Array.isArray(args.themes) ? (args.themes as VariantThemeId[]) : undefined,
				resolution: 40,
				tileSize: 128
			});
			return {
				manifest: batch.manifest,
				variants: batch.variants.map((v) => ({
					id: v.id,
					theme: v.theme,
					title: v.title,
					tier: v.tier,
					triangles: v.triangles,
					scene: v.scene
				}))
			};
		}
		case 'export_prefab': {
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else if (args.scene) {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			} else {
				targetScene = getTemplate('knight')!.scene;
			}
			const built = buildScene(targetScene, { resolution: 44 });
			const out = exportPrefab(built, {
				engine: (args.engine as PrefabEngine) ?? 'godot',
				kind: args.kind as PrefabKind | undefined
			});
			return {
				engine: out.engine,
				kind: out.kind,
				slug: out.slug,
				walkSpeed: out.walkSpeed,
				sockets: out.sockets,
				clips: out.clips,
				scripts: out.files
					.filter((f) => typeof f.content === 'string')
					.map((f) => ({ filename: f.filename, content: f.content }))
			};
		}
		case 'retopo_scene': {
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else if (args.scene) {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			} else {
				targetScene = getTemplate('knight')!.scene;
			}
			const res = Math.max(16, Math.min(64, Number(args.target_resolution ?? 32)));
			const retopo = retopologizeBuild(targetScene, { targetResolution: res });
			const quadObj = exportQuadObj(retopo);
			return {
				quadCount: retopo.quadCount,
				triangleCount: retopo.triangleCount,
				quadRatio: Number(((retopo.quadCount * 2) / Math.max(1, retopo.triangleCount)).toFixed(3)),
				quadObjPreview: quadObj.slice(0, 2400),
				quadObjBytes: quadObj.length
			};
		}
		case 'retarget_bvh': {
			if (typeof args.bvh !== 'string' || !args.bvh.trim()) throw new Error('bvh string is required');
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else if (args.scene) {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			} else {
				targetScene = getTemplate('knight')!.scene;
			}
			const src = parseBvh(args.bvh, typeof args.clip_id === 'string' ? args.clip_id : 'mocap');
			const retargeted = retargetToScene(targetScene, src, {
				clipId: typeof args.clip_id === 'string' ? args.clip_id : undefined,
				speed: typeof args.speed === 'number' ? args.speed : 1
			});
			return {
				clipId: retargeted.clip.id,
				duration: retargeted.clip.duration,
				fps: retargeted.clip.fps,
				strideScale: retargeted.strideScale,
				mappedBones: retargeted.mappedBones,
				trackCount: retargeted.clip.tracks?.length ?? 0,
				scene: retargeted.scene
			};
		}
		case 'quick_create': {
			const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : '';
			if (!prompt) throw new Error('prompt is required');
			const created = quickCreate(prompt, {
				name: typeof args.name === 'string' ? args.name : undefined,
				resolution: typeof args.resolution === 'number' ? Math.max(24, Math.min(96, args.resolution)) : 48
			});
			return {
				summary: created.summary,
				base: created.base,
				applied: created.applied,
				scene: created.scene
			};
		}
		case 'create_starter_project': {
			const stack = (args.stack as StarterStack) ?? 'godot';
			if (!['godot', 'unity', 'r3f', 'sveltekit'].includes(stack)) {
				throw new Error('stack must be one of: godot, unity, r3f, sveltekit');
			}
			const res = await createStarterProject({
				stack,
				template: typeof args.template === 'string' ? args.template : 'knight',
				projectName: typeof args.project_name === 'string' ? args.project_name : undefined
			});
			return {
				stack: res.stack,
				projectName: res.projectName,
				nextSteps: res.nextSteps,
				files: res.files.map((f) => ({
					relativePath: f.relativePath,
					isBinary: typeof f.content !== 'string',
					bytes: typeof f.content === 'string' ? f.content.length : f.content.byteLength,
					...(typeof f.content === 'string' ? { content: f.content } : {})
				}))
			};
		}
		case 'eval_geograph': {
			const presetKey = typeof args.preset === 'string' ? args.preset : 'suspension_bridge';
			const graph = GEO_GRAPH_PRESETS[presetKey] ?? GEO_GRAPH_PRESETS.suspension_bridge;
			const evaluated = evaluateGeoGraph(graph, (args.params as Record<string, number | string | boolean>) ?? {});
			return {
				preset: presetKey,
				nodeCount: evaluated.nodeCount,
				partCount: evaluated.scene.parts.length,
				scene: evaluated.scene
			};
		}
		case 'equip_character': {
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else if (args.scene) {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			} else {
				targetScene = getTemplate('knight')!.scene;
			}
			const eq = equipCharacter(targetScene, {
				items: Array.isArray(args.items) ? (args.items as EquipmentItemId[]) : ['iron_helm', 'knight_sword', 'kite_shield'],
				bodyBuild: (args.body_build as any) ?? 'balanced'
			});
			return {
				bodyBuild: eq.bodyBuild,
				sockets: eq.sockets,
				equipped: eq.equipped,
				scene: eq.scene
			};
		}
		case 'build_dungeon': {
			const theme = (args.theme as DungeonTheme) ?? 'crypt';
			const baseSpec = DUNGEON_PRESETS[theme] ?? DUNGEON_PRESETS.crypt;
			const built = buildDungeon({
				...baseSpec,
				...(typeof args.rooms === 'number' ? { rooms: args.rooms } : {}),
				...(typeof args.seed === 'number' ? { seed: args.seed } : {})
			});
			return {
				theme: built.theme,
				rooms: built.rooms,
				walkableCells: built.walkableCells,
				allRoomsConnected: built.allRoomsConnected,
				exitPath: built.exitPath,
				stats: built.stats,
				godotTscn: built.godotTscn
			};
		}
		case 'export_blender': {
			let targetScene;
			if (typeof args.template === 'string') {
				const tpl = getTemplate(args.template);
				if (!tpl) throw new Error(`Unknown template "${args.template}"`);
				targetScene = tpl.scene;
			} else if (args.scene) {
				const parsed = parseScene(args.scene);
				if (!parsed.ok) throw new Error(parsed.error);
				targetScene = parsed.scene;
			} else {
				targetScene = getTemplate('knight')!.scene;
			}
			const script = exportBlenderScript(targetScene);
			return {
				name: targetScene.name,
				bytes: script.length,
				blenderPythonScript: script
			};
		}
		default:
			throw new Error(`Unknown action/tool "${name}". Available: ${MCP_TOOLS.map((t) => t.name).join(', ')}`);
	}
}

export const OPTIONS: RequestHandler = async () => new Response(null, { status: 204, headers: CORS_HEADERS });

export const GET: RequestHandler = async () => {
	return new Response(
		JSON.stringify(
			{
				name: SITE_NAME,
				version: VERSION,
				protocol: ['rest', 'mcp-jsonrpc-2.0', 'a2a-0.3.0'],
				installLocalMcp: INSTALL,
				npm: NPM,
				repository: REPO,
				browserSdk: '@s1444/clayform/browser',
				studioSdk: '@s1444/clayform/studio',
				endpoints: {
					agentCard: `${SITE_URL}/.well-known/agent.json`,
					agent: `${SITE_URL}/api/agent`,
					openapi: `${SITE_URL}/openapi.json`,
					llms: `${SITE_URL}/llms.txt`,
					llmsFull: `${SITE_URL}/llms-full.txt`,
					playground: `${SITE_URL}/play`,
					tools: `${SITE_URL}/tools`,
					dungeonGenerator: `${SITE_URL}/tools/dungeon-generator`,
					sfxForge: `${SITE_URL}/tools/sfx-forge`,
					templates: `${SITE_URL}/templates`,
					embedScript: `${SITE_URL}/embed.js`,
					benchmarks: `${SITE_URL}/benchmark`
				},
				counts: {
					templates: TEMPLATES.length,
					libraryParts: LIBRARY.length,
					macros: MACROS.length,
					localMcpTools: 50
				},
				tools: MCP_TOOLS
			},
			null,
			2
		),
		{ headers: CORS_HEADERS }
	);
};

export const POST: RequestHandler = async ({ request }) => {
	let body: Record<string, any>;
	try {
		body = await request.json();
	} catch {
		return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400, headers: CORS_HEADERS });
	}

	// MCP JSON-RPC 2.0 mode
	if (body.jsonrpc === '2.0' && typeof body.method === 'string') {
		const id = body.id ?? null;
		try {
			if (body.method === 'initialize') {
				return new Response(
					JSON.stringify({
						jsonrpc: '2.0',
						id,
						result: {
							protocolVersion: '2024-11-05',
							capabilities: { tools: {} },
							serverInfo: { name: 'clayform-edge-agent', version: VERSION }
						}
					}),
					{ headers: CORS_HEADERS }
				);
			}
			if (body.method === 'tools/list') {
				return new Response(JSON.stringify({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } }), { headers: CORS_HEADERS });
			}
			if (body.method === 'tools/call') {
				const toolName = String(body.params?.name ?? '');
				const toolArgs = (body.params?.arguments as Record<string, any>) ?? {};
				const out = await executeAction(toolName, toolArgs);
				return new Response(
					JSON.stringify({
						jsonrpc: '2.0',
						id,
						result: {
							content: [{ type: 'text', text: JSON.stringify(out, null, 2) }]
						}
					}),
					{ headers: CORS_HEADERS }
				);
			}
			return new Response(
				JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${body.method}` } }),
				{ status: 404, headers: CORS_HEADERS }
			);
		} catch (e) {
			return new Response(
				JSON.stringify({
					jsonrpc: '2.0',
					id,
					result: {
						isError: true,
						content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }]
					}
				}),
				{ headers: CORS_HEADERS }
			);
		}
	}

	// Simple REST mode: { action: "expand_macro", ... }
	try {
		const action = String(body.action ?? 'list_templates');
		const result = await executeAction(action, body);
		return new Response(JSON.stringify({ ok: true, result }, null, 2), { headers: CORS_HEADERS });
	} catch (e) {
		return new Response(
			JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }),
			{ status: 400, headers: CORS_HEADERS }
		);
	}
};
