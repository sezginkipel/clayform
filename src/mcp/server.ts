/**
 * Clayform MCP server (stdio).
 *
 *   claude mcp add clayform -- npx -y clayform mcp
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Workspace } from '../session.js';
import { VERSION } from '../version.js';
import { Tools } from './tools.js';

const scene = z.string().describe('scene id (from new_scene / list_scenes)');
const view = z.union([z.string(), z.object({ yaw: z.number(), pitch: z.number().optional() })]);

export function createServer(workspaceDir?: string): { server: McpServer; tools: Tools } {
	const ws = new Workspace(workspaceDir);
	const t = new Tools(ws);
	const server = new McpServer(
		{ name: 'clayform', version: VERSION },
		{
			instructions:
				'Clayform builds 3D models, animations and effects from a semantic scene document. Start with `guide` once, then `list_templates` → `new_scene` → `render` → `edit` (read the critics it returns) → `preview_motion` / `preview_effect` → `export`.'
		}
	);

	server.registerTool('guide', {
		title: 'Read the Clayform manual',
		description: 'How scenes, parts, anchors, sculpts, clips and effects work, plus the edit ops. Read once before building. topic "schema" returns the full JSON Schema.',
		inputSchema: { topic: z.enum(['manual', 'schema']).optional() }
	}, (a) => t.guide(a));

	server.registerTool('list_templates', {
		title: 'List starting templates',
		description: 'Hand-tuned starting points (characters, animals, vehicles, buildings, nature, props). Editing the closest template beats writing proportions from scratch.',
		inputSchema: {}
	}, () => t.listTemplates());

	server.registerTool('list_parts', {
		title: 'Find reusable parts',
		description: 'Search the part library (eyes, ears, noses, horns, tails, wings, limbs, wheels, windows, doors, hats, backpacks …). Add one with the edit op add_library_part.',
		inputSchema: { query: z.string().optional().describe('a word like eye, tail, vehicle, robot') }
	}, (a) => t.listParts(a));

	server.registerTool('new_scene', {
		title: 'Create a scene',
		description: 'Create a scene, optionally from a template. Returns its id, a part summary with world positions, and critics.',
		inputSchema: { name: z.string().min(1).max(80), template: z.string().optional().describe('template id from list_templates') }
	}, (a) => t.newScene(a));

	server.registerTool('list_scenes', { title: 'List scenes', description: 'Scenes in this workspace.', inputSchema: {} }, () => t.listScenes());

	server.registerTool('get_scene', {
		title: 'Read a scene',
		description: 'summary: parts with resolved world centers and sizes (default). json: the full document.',
		inputSchema: { scene, format: z.enum(['summary', 'json']).optional() }
	}, (a) => t.getScene(a));

	server.registerTool('edit', {
		title: 'Edit a scene (atomic batch)',
		description:
			'Apply ops in order; all or nothing. Ops: add_part{part,after?} add_library_part{name,id,attach,size?,mirror?,color?} update_part{id,set} remove_part{id,cascade?} rename_part{id,to} duplicate_part{id,as,set?} add_sculpt{sculpt} update_sculpt{id,set} remove_sculpt{id} add_clip{clip} update_clip{id,set} remove_clip{id} add_effect{effect} update_effect{id,set} remove_effect{id} set_settings{set} set_palette{set} set_meta{name?,notes?} replace{scene}. `set` merges objects, replaces arrays, null removes. Returns what changed and the critics. See guide for part/sculpt/clip/effect fields.',
		inputSchema: {
			scene,
			ops: z.array(z.record(z.string(), z.unknown())).min(1).max(200).describe('e.g. [{"op":"update_part","id":"head","set":{"shape":{"radius":0.24}}}]'),
			render: z.boolean().optional().describe('also return a three-quarter render')
		}
	}, (a) => t.edit(a));

	server.registerTool('render', {
		title: 'Look at the model',
		description: 'Render a labelled sheet. Default views: front, left, top, three_quarter. Views: front back left right top bottom three_quarter three_quarter_back or {yaw, pitch}. mode: shaded (default) · parts (one color per part + legend, to see what is what) · clay · normals · depth. Also returns the critics.',
		inputSchema: {
			scene,
			views: z.array(view).max(8).optional(),
			mode: z.enum(['shaded', 'parts', 'clay', 'normals', 'depth']).optional(),
			size: z.number().int().min(128).max(768).optional().describe('tile size in px'),
			compare: z.enum(['previous']).optional().describe('"previous": the state before the last edit (top row) and now (bottom row), same camera, plus which parts changed')
		}
	}, (a) => t.render(a));

	server.registerTool('beauty', {
		title: 'Presentation render',
		description: 'A picture to show people, not to judge shape (use render for that): a lighting preset (studio, sunset, overcast, night), soft shadows from a shadow map, a clean floor or a transparent background. turntable: {frames, seconds} writes a full turn as an animated PNG (plays in browsers, GitHub and store pages). Writes the file and returns the image.',
		inputSchema: {
			scene,
			light: z.enum(['studio', 'sunset', 'overcast', 'night']).optional(),
			background: z.union([z.enum(['preset', 'transparent']), z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)]).optional().describe('preset (the light gradient, default), transparent (model + shadow only), or a color'),
			size: z.number().int().min(128).max(1536).optional().describe('px, square (default 1024; 480 for a turntable, at most 768)'),
			yaw: z.number().optional().describe('camera around the model, degrees (default 35; 0 = front)'),
			pitch: z.number().min(-10).max(80).optional().describe('camera height, degrees (default 18)'),
			clip: z.string().optional().describe('pose from this clip (a turntable plays it while turning)'),
			time: z.number().min(0).optional().describe('seconds into the clip for a still'),
			turntable: z.object({ frames: z.number().int().min(4).max(120).optional(), seconds: z.number().min(0.5).max(30).optional() }).optional(),
			path: z.string().optional().describe('where to write the .png (default exports/<scene>-beauty.png)')
		}
	}, (a) => t.beauty(a));

	server.registerTool('compare_reference', {
		title: 'Compare with a reference image (single or multi-view)',
		description: 'Fit the model to a reference picture (concept sketch, photo, turnaround). Pass `image` for one view, or also pass `side_image` (left view PNG) for 3D multi-view fitting that returns concrete `suggested_ops` scale edits.',
		inputSchema: {
			scene,
			image: z.string().describe('path to front/target .png'),
			side_image: z.string().optional().describe('optional path to left-side .png for 3D multi-view auto-fit'),
			view: z.enum(['front', 'back', 'left', 'right', 'top']).optional()
		}
	}, (a) => t.compareReference(a));

	server.registerTool('measure', {
		title: 'Measure exactly',
		description: 'Exact answers instead of guessing from pictures. queries: {between: [a, b]} surface distance (negative = overlap depth) and closest points · {part: id} size, center, bounds, ground contact · {ratio: [a, b], axis: x|y|z|max} size of a over b · {pixel: {view, x, y, size?}} which part is at that pixel of a render tile. Meters, grounded world.',
		inputSchema: { scene, queries: z.array(z.record(z.string(), z.unknown())).min(1).max(40) }
	}, (a) => t.measure(a));

	server.registerTool('inspect', {
		title: 'Measure the model',
		description: 'Part summary + critics (floating/split pieces, buried or vanished parts, thin detail, symmetry, tipping, triangle budget, parts that will stretch in animation) + a check of every clip.',
		inputSchema: { scene }
	}, (a) => t.inspect(a));

	server.registerTool('auto_fix', {
		title: 'Auto-fix critic issues',
		description: 'Automatically apply suggested edits from critics (embed depths for buried parts, separate flags for cloth/unrelated fused parts, contrast adjustments, resolution for budget). Returns the applied ops and updated report.',
		inputSchema: { scene }
	}, (a) => t.autoFix(a));

	server.registerTool('preview_motion', {
		title: 'See a clip as frames',
		description: 'Render a clip as a labelled film strip (default 6 frames from the left side) and report ground contact.',
		inputSchema: { scene, clip: z.string(), frames: z.number().int().min(2).max(12).optional(), view: view.optional() }
	}, (a) => t.previewMotion(a));

	server.registerTool('preview_effect', {
		title: 'See an effect',
		description: 'Bake an effect and show up to 8 frames.',
		inputSchema: { scene, effect: z.string() }
	}, (a) => t.previewEffect(a));

	server.registerTool('export', {
		title: 'Export',
		description: 'glb (default: meshes, materials, vertex colors, skin + animations when clips exist) · obj · json (the scene) · flipbook (an effect as sprite sheet PNG + JSON). Triangles are reduced within 0.4% of the shape unless `triangles` sets a budget. Default path: <workspace>/exports/.',
		inputSchema: {
			scene,
			format: z.enum(['glb', 'obj', 'json', 'flipbook']).optional(),
			path: z.string().optional(),
			triangles: z.number().int().min(100).max(2_000_000).optional(),
			effect: z.string().optional(),
			bakeAo: z.boolean().optional().describe('multiply ambient occlusion into vertex colors (default true)'),
			lods: z.array(z.number().gt(0).lt(1)).max(4).optional().describe('extra levels of detail as fractions of the triangle count, e.g. [0.5, 0.2] → <name>_LOD1, _LOD2'),
			collision: z.enum(['none', 'parts', 'hull']).optional().describe('convex collision shapes: one per part (parts, a compound collider), one for the whole model (hull)'),
			engine: z.enum(['godot', 'unreal', 'unity', 'plain']).optional().describe('name collision nodes the way that engine picks them up (godot: -convcolonly, unreal: UCX_, unity: _collider)'),
			skeleton: z
				.enum(['parts', 'humanoid', 'mixamo', 'unreal'])
				.optional()
				.describe('bone names: one per part (default), or the standard humanoid set so Unity Humanoid, Mixamo or Unreal retarget clips onto the character (needs a body, head, two arms, two legs or a robe to the ground)'),
			texture: z.number().int().min(64).max(8192).optional().describe('bake colors into a texture of this many pixels (e.g. 1024) with UVs, for engines whose default material ignores vertex colors'),
			uv_mode: z.enum(['charts', 'conformal']).optional().describe('UV unwrapping mode when baking textures: charts (fast 6-axis planar) or conformal (harmonic LSCM seam-cut)'),
			quad_obj: z.boolean().optional().describe('when format is "obj", export clean 4-vertex quad-dominant Wavefront .obj faces via retopologizeBuild'),
			shading: z.enum(['smooth', 'flat', 'toon']).optional().describe('smooth (default) · flat: faceted low-poly normals · toon: light baked in bands, unlit material'),
			bands: z.number().int().min(2).max(8).optional().describe('light steps for toon shading (default 3)'),
			outline: z.number().min(0).max(0.2).optional().describe('inverted-hull outline this many meters wide, e.g. 0.01 (toon look)'),
		}
	}, (a) => t.exportScene(a));

	server.registerTool('export_kit', {
		title: 'Export a kit',
		description: 'Export several scenes as separate GLBs that share one texture atlas (atlas.png next to them, or embedded in each with embed). Engines load the texture once and can batch the whole kit. Returns the atlas image.',
		inputSchema: {
			scenes: z.array(z.string()).min(1).max(64),
			dir: z.string().optional().describe('output folder (default <workspace>/exports/kit)'),
			atlas: z.number().int().min(64).max(8192).optional().describe('atlas size in pixels (default 2048)'),
			triangles: z.number().int().min(100).max(2_000_000).optional().describe('triangle budget per scene'),
			embed: z.boolean().optional(),
			shading: z.enum(['smooth', 'flat', 'toon']).optional().describe('smooth (default) · flat: faceted low-poly normals · toon: light baked in bands, unlit material'),
			bands: z.number().int().min(2).max(8).optional().describe('light steps for toon shading (default 3)'),
			outline: z.number().min(0).max(0.2).optional().describe('inverted-hull outline this many meters wide, e.g. 0.01 (toon look)'),
			collision: z.enum(['none', 'parts', 'hull']).optional(),
			engine: z.enum(['godot', 'unreal', 'unity', 'plain']).optional()
		}
	}, (a) => t.exportKit(a));

	server.registerTool('set_layout', {
		title: 'Place many objects',
		description: 'Create or replace a layout: many scenes or templates placed together (a street, a dungeon corner, a forest patch). layout = { format: "clayform-layout/1", name, settle: true (drop items onto the ground and each other), items: [{ id, scene, position: [x, z] or [x, y, z], rotation (yaw deg), scale, fixed (stays put with settle) }], patterns: [{ id, scene, type: row|grid|circle|scatter, count, spacing, columns, radius, area: [w, d], origin: [x, z], direction, rotate: none|random|face_center|face_out|deg, scaleJitter, minGap, seed }], lights?: [...], cameras?: [...] }. scene is a workspace scene id, a template id or a .clay.json path.',
		inputSchema: { name: z.string().min(1).max(80), layout: z.record(z.string(), z.unknown()) }
	}, (a) => t.setLayout(a));

	server.registerTool('render_layout', {
		title: 'Look at a layout',
		description: 'Render a layout (default views: top and three_quarter) and check it: items that pass through each other, items lifted off the ground.',
		inputSchema: { layout: z.string(), views: z.array(view).max(6).optional(), size: z.number().int().min(128).max(768).optional(), mode: z.enum(['shaded', 'parts', 'clay']).optional() }
	}, (a) => t.renderLayout(a));

	server.registerTool('export_layout', {
		title: 'Export a layout',
		description: 'Write the whole layout as one GLB. Set instanced: true to store each distinct scene mesh once and emit transform nodes per instance (90% smaller multi-object GLBs) plus KHR_lights_punctual and cameras.',
		inputSchema: {
			layout: z.string(),
			path: z.string().optional(),
			triangles: z.number().int().min(100).max(2_000_000).optional(),
			instanced: z.boolean().optional().describe('share one glTF mesh per distinct scene across all placed instance nodes')
		}
	}, (a) => t.exportLayout(a));

	server.registerTool('history', {
		title: 'Undo, redo, snapshots',
		description: 'undo · redo · snapshot{label} · restore{label} · list. Every edit is one undo step.',
		inputSchema: { scene, action: z.enum(['undo', 'redo', 'snapshot', 'restore', 'list']), label: z.string().max(60).optional() }
	}, (a) => t.history(a));

	server.registerTool('import_scene', {
		title: 'Import a scene',
		description: 'Load a .clay.json file (path) or a scene document (json) into the workspace.',
		inputSchema: { path: z.string().optional(), json: z.unknown().optional(), name: z.string().optional() }
	}, (a) => t.importScene(a));

	server.registerTool('generate_part', {
		title: 'Generate a 3D mesh part (Local GPU or BYOK)',
		description:
			'Generate an organic 3D mesh from a text prompt or image and attach it as a part in the scene. Zero-cost by default: uses a local open-weight model server (provider: "local", CLAYFORM_3D_ENDPOINT) or Bring-Your-Own-Key (BYOK) via api_key for "meshy" or "tripo".',
		inputSchema: {
			scene,
			id: z.string().min(1).max(60).describe('part id to add to the scene'),
			prompt: z.string().optional().describe('text prompt describing the part'),
			image: z.string().optional().describe('image URL or data URI'),
			provider: z.enum(['local', 'meshy', 'tripo']).optional().describe('local (free local server, default) · meshy (BYOK) · tripo (BYOK)'),
			api_key: z.string().optional().describe('your own API key when using meshy or tripo (BYOK)'),
			endpoint: z.string().optional().describe('local server URL when using provider: "local" (default http://127.0.0.1:8000)'),
			size: z.number().positive().max(20).optional().describe('longest axis in meters (default 0.4)'),
			keep: z.boolean().optional().describe('true = keep raw triangles; false = bake into SDF so it blends/sculpts'),
			role: z.string().optional(),
			attach: z
				.object({
					to: z.string(),
					side: z.string().optional(),
					offset: z.array(z.number()).optional(),
					align: z.boolean().optional(),
					embed: z.number().optional()
				})
				.optional(),
			socket: z.string().optional(),
			color: z.string().optional()
		}
	}, (a) => t.generatePart(a));

	server.registerTool('sync_engine', {
		title: 'Sync scene into a Godot, Unity or Unreal project',
		description:
			'Export the scene directly into a game engine project directory with engine-specific collision hulls (-convcolonly / UCX_ / _collider), LODs, humanoid bones, and sidecar files (.glb.import for Godot 4, .clayform.json for Unity/Unreal), then validate engine compatibility.',
		inputSchema: {
			scene,
			project_dir: z.string().describe('path to the Godot, Unity, or Unreal project root'),
			engine: z.enum(['godot', 'unity', 'unreal']),
			asset_name: z.string().optional().describe('file stem (defaults to scene id)'),
			subdir: z.string().optional().describe('subfolder inside project_dir (defaults to assets/models, Assets/Models, or Content/Models)'),
			skeleton: z.enum(['parts', 'humanoid', 'mixamo', 'unreal']).optional(),
			collision: z.enum(['none', 'parts', 'hull']).optional(),
			lods: z.array(z.number().gt(0).lt(1)).max(4).optional(),
			triangles: z.number().int().min(100).max(2_000_000).optional(),
			texture: z.number().int().min(64).max(8192).optional(),
			shading: z.enum(['smooth', 'flat', 'toon']).optional()
		}
	}, (a) => t.syncEngine(a));

	server.registerTool('create_asset_pack', {
		title: 'Build a multi-asset world/biome kit',
		description:
			'Build a cohesive pack of multiple 3D assets sharing a unified style sheet, auto-fix critic issues, bake a single shared PBR texture atlas, and export both individual engine-ready GLBs and a settled showcase layout.',
		inputSchema: {
			name: z.string().min(1).max(80),
			style: z.union([z.string(), z.record(z.string(), z.unknown())]).optional().describe('shared clayform-style/1 document or path'),
			assets: z
				.array(
					z.object({
						id: z.string().min(1),
						template: z.string().optional(),
						scene: z.string().optional(),
						category: z.string().optional(),
						ops: z.array(z.record(z.string(), z.unknown())).optional()
					})
				)
				.min(1)
				.max(64),
			dir: z.string().optional(),
			atlas: z.number().int().min(64).max(8192).optional(),
			triangles: z.number().int().min(100).max(2_000_000).optional(),
			shading: z.enum(['smooth', 'flat', 'toon']).optional(),
			bands: z.number().int().min(2).max(8).optional(),
			outline: z.number().min(0).max(0.2).optional(),
			collision: z.enum(['none', 'parts', 'hull']).optional(),
			engine: z.enum(['godot', 'unity', 'unreal', 'plain']).optional(),
			embed: z.boolean().optional(),
			autoFix: z.boolean().optional()
		}
	}, (a) => t.createAssetPack(a as any));

	server.registerTool('list_macros', {
		title: 'List parametric macro builders',
		description: 'List high-level parametric builders (building, vehicle, foliage, weapon, modular_wall) usable in edit via { "op": "add_macro", ... }.',
		inputSchema: {}
	}, () => t.listMacros());

	server.registerTool('export_web', {
		title: 'Export interactive Web / Svelte / React / R3F / Threlte 3D hero component',
		description:
			'Export a scene as a drop-in HTML Web Component (<clayform-model>), Svelte 5 (.svelte), React/Next.js (.tsx), React Three Fiber (.r3f.tsx), or Threlte (.threlte.svelte) component with built-in interactive presets (cursor-follow, scroll-rotate, scroll-story, hover-bounce, exploded, orbit), semantic part-anchored HTML hotspot callout pins, IntersectionObserver auto-pause, and prefers-reduced-motion compliance.',
		inputSchema: {
			scene,
			format: z.enum(['html', 'svelte', 'react', 'r3f', 'threlte']).optional().describe('html (default custom element) · svelte · react (.tsx) · r3f (.r3f.tsx) · threlte (.threlte.svelte)'),
			interaction: z.enum(['cursor-follow', 'scroll-rotate', 'scroll-story', 'hover-bounce', 'exploded', 'orbit']).optional(),
			hotspots: z
				.array(z.object({ part: z.string(), label: z.string(), detail: z.string().optional() }))
				.optional()
				.describe('semantic part callout pins projected onto HTML overlay badges (pass part id + label — no 3D coordinates needed)'),
			scroll_stages: z
				.array(
					z.object({
						progress: z.number().min(0).max(1),
						yaw: z.number(),
						pitch: z.number().optional(),
						zoom: z.number().optional(),
						explode: z.number().min(0).max(1).optional()
					})
				)
				.optional()
				.describe('optional scroll keyframes for interaction: "scroll-story"'),
			component_name: z.string().optional(),
			clip: z.string().optional(),
			background: z.string().optional().describe('transparent (default) or CSS color'),
			auto_rotate: z.number().min(0).max(5).optional(),
			embed_glb: z.boolean().optional().describe('embed binary glTF as base64 data URI (default true)'),
			triangles: z.number().int().min(100).max(200_000).optional(),
			shading: z.enum(['smooth', 'flat', 'toon']).optional(),
			outline: z.number().min(0).max(0.2).optional(),
			path: z.string().optional()
		}
	}, (a) => t.exportWeb(a));

	server.registerTool('bake_spritesheet', {
		title: 'Bake 2.5D isometric / pixel-art sprite sheet + 2D normal map',
		description:
			'Render any 3D model and its animation clips across 1, 4, or 8 directions into an RGBA sprite sheet PNG, a camera-space 2D Normal Map PNG (_n.png), JSON frame metadata, and a Godot 4 SpriteFrames .tres resource.',
		inputSchema: {
			scene,
			clips: z.array(z.string()).optional(),
			frames: z.number().int().min(1).max(24).optional(),
			directions: z.union([z.literal(1), z.literal(4), z.literal(8)]).optional().describe('1 (S) · 4 (S,W,N,E) · 8 (isometric 8-way, default)'),
			tile_size: z.number().int().min(16).max(512).optional().describe('tile px (default 64)'),
			pitch: z.number().min(-10).max(85).optional().describe('camera elevation degrees (30 = isometric, 0 = side-view, 45 = top-down)'),
			ortho: z.boolean().optional().describe('orthographic projection (default true)'),
			pixel_art: z.boolean().optional().describe('crisp 1x nearest-neighbor + palette quantization + 1px dark outline'),
			color_levels: z.number().int().min(0).max(64).optional(),
			outline: z.boolean().optional(),
			normal_map: z.boolean().optional().describe('also bake spritesheet_n.png for 2D lighting (default true)'),
			dir: z.string().optional()
		}
	}, (a) => t.bakeSpritesheet(a));

	server.registerTool('fracture_scene', {
		title: 'Generate intact, damaged, and Voronoi-fractured destroyed states',
		description:
			'Produce three game-ready destructible variants (<scene>_intact.glb, <scene>_damaged.glb, <scene>_destroyed.glb) with sealed 3D Voronoi debris chunks and engine-named convex collision hulls.',
		inputSchema: {
			scene,
			chunks: z.number().int().min(2).max(16).optional().describe('number of debris chunks (default 6)'),
			severity: z.number().min(0.1).max(1).optional().describe('dent/crack damage intensity 0.1..1.0 (default 0.5)'),
			seed: z.number().int().optional(),
			engine: z.enum(['godot', 'unity', 'unreal', 'plain']).optional(),
			dir: z.string().optional()
		}
	}, (a) => t.fractureScene(a));

	server.registerTool('rig_imported_mesh', {
		title: 'Auto-rig a static .glb or .obj mesh with procedural clips and sockets',
		description:
			'Normalize and ground an external static .glb/.obj mesh, bind smooth 4-bone skinning weights onto a proportional biped, quadruped, or vehicle rig (with SOCKET_hand / SOCKET_head), and export an animated .glb (parts, humanoid, mixamo, or unreal skeleton).',
		inputSchema: {
			mesh_path: z.string().describe('path to static .glb or .obj file'),
			name: z.string().optional(),
			archetype: z.enum(['biped', 'quadruped', 'vehicle']).optional(),
			target_size: z.number().positive().max(20).optional(),
			color: z.string().optional(),
			skeleton: z.enum(['parts', 'humanoid', 'mixamo', 'unreal']).optional(),
			path: z.string().optional()
		}
	}, (a) => t.rigImportedMeshTool(a));

	server.registerTool('export_prefab', {
		title: 'Export playable Godot 4 (.tscn + .gd) or Unity (.cs) prefab bundle',
		description:
			'Export a ready-to-play game prefab bundle: <slug>.glb plus Godot 4 <slug>.tscn (CharacterBody3D/RigidBody3D + CapsuleShape3D) and <slug>.gd controller calibrated to Clayform walk speed (zero foot sliding) + socket attachment helper, or Unity <Pascal>Controller.cs.',
		inputSchema: {
			scene,
			engine: z.enum(['godot', 'unity']).optional().describe('godot (default: .glb + .tscn + .gd) · unity (.glb + Controller.cs)'),
			kind: z.enum(['character', 'prop', 'vehicle']).optional().describe('auto-detected from clips and wheel roles when omitted'),
			slug: z.string().optional(),
			godot_res_dir: z.string().optional().describe('res:// directory path inside Godot (default "res://assets/clayform")'),
			skeleton: z.enum(['parts', 'humanoid', 'mixamo', 'unreal']).optional(),
			triangles: z.number().int().min(100).max(200_000).optional(),
			dir: z.string().optional()
		}
	}, (a) => t.exportPrefabTool(a));

	server.registerTool('retopo_scene', {
		title: 'Quad-dominant retopology & high-to-low normal/ORM baking',
		description:
			'Retopologize a sculpted SDF scene into a clean quad-dominant low-poly mesh with tangential edge-loop relaxation, smooth multi-bone heat skinning, conformal LSCM UV unwrapping, and baked High-to-Low tangent-space normal, AO, weathering, and ORM maps (<scene>_retopo.glb + <scene>_quad.obj).',
		inputSchema: {
			scene,
			target_resolution: z.number().int().min(16).max(96).optional().describe('low-poly quad grid resolution (default 36)'),
			high_resolution: z.number().int().min(64).max(220).optional().describe('high-poly SDF resolution for normal/AO baking (default 112)'),
			texture: z.number().int().min(128).max(4096).optional().describe('atlas size in pixels (default 1024)'),
			relax_passes: z.number().int().min(0).max(16).optional().describe('tangential SDF-projected quad relaxation passes (default 4)'),
			dir: z.string().optional()
		}
	}, (a) => t.retopoScene(a));

	server.registerTool('retarget_animation', {
		title: 'Import and retarget external .bvh MoCap or .glb (Mixamo/Quaternius) animations',
		description:
			'Import a .bvh motion-capture file (path or inline bvh_text) or an animated .glb file (Mixamo, Quaternius, KayKit), automatically match humanoid/creature bones onto the Clayform scene rig (aligning T-pose vs A-pose limb vectors and scaling hip stride to prevent foot sliding), save the clip into the scene, and render a motion preview strip.',
		inputSchema: {
			scene,
			anim_path: z.string().optional().describe('path to .bvh or .glb animation file'),
			bvh_text: z.string().optional().describe('inline .bvh motion-capture text'),
			clip_id: z.string().optional().describe('clip id to save on the scene (defaults to animation name or "mocap")'),
			speed: z.number().min(0.05).max(10).optional().describe('playback speed multiplier (default 1)')
		}
	}, (a) => t.retargetAnimation(a));

	server.registerTool('quick_create', {
		title: 'One-shot deterministic prompt-to-3D scene scaffold',
		description:
			'Create a complete, critic-clean clayform/1 scene from a single natural-language description (e.g. "chronograph dive watch", "vintage rangefinder camera", "cut-crystal decanter", "weathered tactical helmet"). Runs 100% locally with zero API fees, saves the scene in the workspace, and renders an immediate multi-view preview.',
		inputSchema: {
			prompt: z.string().min(2).describe('natural-language description of the 3D asset, materials, weathering, fur/cloth, and lighting'),
			name: z.string().optional().describe('optional scene id/name override'),
			resolution: z.number().int().min(24).max(160).optional().describe('optional SDF grid resolution')
		}
	}, (a) => t.quickCreateScene(a));

	server.registerTool('pathtrace', {
		title: 'Zero-GPU CPU BVH physical studio ray-tracer / path-tracer',
		description:
			'Render a photorealistic studio photograph of a scene using Clayform\'s CPU BVH hybrid path-tracer: multi-bounce Snell\'s Law glass/liquid refraction, chromatic dispersion, per-pixel procedural micro-bump normals (brushed metal, carbon fiber, knurling, leather), volumetric subsurface scattering (jade, amber, wax), anisotropic GGX, HDR softbox studio IBL, colored glass caustic shadows, and thin-lens depth of field.',
		inputSchema: {
			scene,
			size: z.number().int().min(128).max(2048).optional().describe('square image resolution in pixels (default 768)'),
			samples: z.number().int().min(1).max(16).optional().describe('stratified rays per pixel (default 4)'),
			env: z.enum(['studio', 'dramatic_dark', 'sunset', 'cyber_neon']).optional().describe('HDR studio softbox rig (default "studio")'),
			background: z.string().optional().describe('"studio" (default), "transparent", or "#rrggbb"'),
			yaw: z.number().optional().describe('camera yaw in degrees (default 34)'),
			pitch: z.number().optional().describe('camera pitch in degrees (default 20)'),
			aperture: z.number().min(0).max(0.2).optional().describe('thin-lens depth-of-field aperture radius in meters (default 0)'),
			clip: z.string().optional(),
			time: z.number().optional(),
			camera_id: z.string().optional(),
			path: z.string().optional().describe('optional output .png file path')
		}
	}, (a) => t.pathtraceScene(a));

	server.registerTool('create_starter_project', {
		title: 'Scaffold a complete runnable Godot 4, Unity 6, React Three Fiber, or SvelteKit 3D project',
		description:
			'Generate a ready-to-run starter project directory preloaded with a Khronos-validated Clayform 3D .glb, playable controller or @s1444/clayform/studio physical renderer, main scene, and multi-IDE MCP configuration.',
		inputSchema: {
			stack: z.enum(['godot', 'unity', 'r3f', 'sveltekit']).describe('target game engine or web framework'),
			scene: z.string().optional().describe('existing workspace scene id or template id (defaults to tactical_helmet for engines, chronograph_watch for web)'),
			dir: z.string().optional().describe('output project directory (default "./clayform-<stack>-starter")'),
			project_name: z.string().optional()
		}
	}, (a) => t.createStarterProjectTool(a));

	server.registerTool('generate_variants', {
		title: 'Generate multi-tier game/web 3D variants + contact sheet + variants.json (+ optional 1-draw-call shared atlas)',
		description:
			'Derive 2..8 critic-clean variants (common, frost, ember, arcane, emerald, royal, obsidian, cyber) from any workspace scene or template ID in one call. Writes individual .glb + .clay.json files, a variants.json loot/enemy/A-B manifest, a labeled contact-sheet preview PNG, and an optional shared texture atlas (atlas.png) so all variants render in 1 draw call.',
		inputSchema: {
			scene: z.string().describe('workspace scene id or built-in template id (e.g. "knight", "chest", "robot", "sword")'),
			count: z.number().int().min(2).max(8).optional().describe('number of variants when themes is omitted (default 4)'),
			themes: z
				.array(z.enum(['common', 'frost', 'ember', 'arcane', 'emerald', 'royal', 'obsidian', 'cyber']))
				.optional()
				.describe('explicit variant themes to generate'),
			shared_atlas: z.number().int().min(128).max(4096).optional().describe('optional shared PBR atlas size in px (e.g. 1024) for 1-draw-call batching'),
			dir: z.string().optional().describe('output directory inside workspace')
		}
	}, (a) => t.generateVariantsTool(a));

	server.registerTool('scan_project', {
		title: 'Auto-detect project engine / web framework and recommend exact 3D export path & workflow',
		description:
			'Inspect a repository directory (Godot 4 project.godot, Unity Assets/, Unreal .uproject, SvelteKit, Threlte, Next.js, React Three Fiber, Astro, Three.js) and return the exact recommended asset folder, export format, triangle budget, and Clayform MCP tool sequence.',
		inputSchema: {
			dir: z.string().optional().describe('project directory to inspect (defaults to workspace root ".")')
		}
	}, (a) => t.scanProjectTool(a));

	server.registerTool('eval_geograph', {
		title: 'Evaluate a parametric Geometry Nodes graph (clayform-graph/1) into a 3D workspace scene',
		description:
			'Run a built-in parametric Geometry Nodes preset (suspension_bridge, spiral_staircase, overgrown_pillar, scifi_corridor, castle_rampart, cable_rack) or custom clayform-graph/1 node graph (catenary cables, climbing ivy, boolean panel grids, radial arrays, spiral stairs) with parameter overrides, save as a critic-checked workspace scene, and return a visual preview.',
		inputSchema: {
			id: z.string().describe('target workspace scene id to create/overwrite'),
			preset: z
				.enum(['suspension_bridge', 'spiral_staircase', 'overgrown_pillar', 'scifi_corridor', 'castle_rampart', 'cable_rack'])
				.optional()
				.describe('built-in Geometry Nodes preset'),
			graph: z.record(z.string(), z.unknown()).optional().describe('custom clayform-graph/1 JSON document (when preset is omitted)'),
			params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional().describe('parameter slider overrides (e.g. { "sag": 0.5, "steps": 20 })')
		}
	}, (a) => t.evalGeoGraphTool(a));

	server.registerTool('doctor_mesh', {
		title: 'Universal Mesh Doctor: inspect, repair, optimize, auto-rig & export .glb / .stl / .3mf',
		description:
			'Inspect and repair any external .glb, .obj, or .stl file (or existing workspace scene / template): weld vertices, strip degenerate slivers, check watertight 3D print readiness, center X/Z pivot, ground at y=0, decimate to target triangle budget, generate LOD1/LOD2 + Godot/Unity/Unreal colliders, optionally auto-rig static character meshes, and write .glb + .stl + .3mf.',
		inputSchema: {
			source: z.string().describe('path to an external .glb / .obj / .stl file, OR a workspace scene / template id'),
			out_dir: z.string().optional().describe('output directory for repaired .glb, .stl, and .3mf'),
			target_triangles: z.number().int().min(36).max(500_000).optional().describe('target triangle budget after quadric Meshopt decimation'),
			target_height: z.number().min(0.05).max(100).optional().describe('normalize Y height in meters (e.g. 1.75 for humanoid)'),
			engine: z.enum(['godot', 'unity', 'unreal', 'plain']).optional().describe('collider naming convention (default godot)'),
			auto_rig: z.enum(['biped', 'quadruped', 'vehicle']).optional().describe('optional 1-click auto-rigger for static character/vehicle meshes'),
			print_scale_mm: z.number().min(1).max(2000).optional().describe('millimeters per meter for .stl / .3mf 3D print files (default 100)')
		}
	}, (a) => t.doctorMeshTool(a));

	server.registerTool('build_world', {
		title: 'Compose a playable 3D terrain world with roads, biome props, walkable NavMesh & Godot/HTML5 export',
		description:
			'Build a multi-asset 3D level (clayform-world/1) with heightfield terrain (hills, canyon, island, crater, flat), carved roads/rivers, grounded biome scatter, automatic slope-filtered walkable NavMesh, A* spawn-to-goal path verification, multi-node .glb, Godot 4 .tscn (NavigationRegion3D), and single-file playable HTML5 world.',
		inputSchema: {
			preset: z.enum(['fantasy_outpost', 'island_sanctuary']).optional().describe('built-in playable world preset'),
			spec: z.record(z.string(), z.unknown()).optional().describe('custom clayform-world/1 JSON specification'),
			dir: z.string().optional().describe('output directory for world.glb, world_navmesh.glb, world.tscn, and world.html')
		}
	}, (a) => t.buildWorldTool(a));

	server.registerTool('mix_animations', {
		title: 'NLA Layered Animation Mixer & Godot/Unity State Machine Generator',
		description:
			'Layer an upper-body action clip (e.g. attack, wave) onto a lower-body locomotion clip (e.g. run, walk) with smooth spine feathering, chest breathing, and optional facial expression weights, saving the mixed clip on the workspace scene and optionally emitting a Godot 4 .gd or Unity .cs state-machine script.',
		inputSchema: {
			scene: z.string().describe('workspace scene id or template id'),
			base_clip: z.string().describe('lower-body locomotion clip id or type (e.g. "run" or "walk")'),
			upper_clip: z.string().describe('upper-body action clip id or type (e.g. "attack" or "wave")'),
			output_id: z.string().optional().describe('id for the new mixed clip (default "<base>_<upper>_mix")'),
			upper_weight: z.number().min(0).max(1).optional().describe('upper-body override weight 0..1 (default 1.0)'),
			engine_script: z.enum(['godot', 'unity']).optional().describe('also emit a ready-to-attach Godot .gd or Unity .cs animation state machine')
		}
	}, (a) => t.mixAnimationsTool(a));

	server.registerTool('bake_physics', {
		title: 'Bake zero-GPU 3D Voronoi rigid-body destruction physics into an animated .glb',
		description:
			'Shatter any workspace scene or template into 3..14 solid 3D Voronoi debris chunks, simulate outward blast impulse + gravity + ground bounce + angular tumble, and export a single Khronos-valid animated .glb ("shatter" clip) that plays in any engine or browser without runtime physics.',
		inputSchema: {
			scene: z.string().describe('workspace scene id or template id (e.g. "chest", "crate", "modular_wall")'),
			chunks: z.number().int().min(3).max(14).optional().describe('number of Voronoi debris chunks (default 7)'),
			blast_speed: z.number().min(0.2).max(20).optional().describe('outward explosion speed in m/s (default 2.6)'),
			duration: z.number().min(0.5).max(6).optional().describe('baked clip duration in seconds (default 1.8)'),
			path: z.string().optional().describe('output .glb path')
		}
	}, (a) => t.bakePhysicsTool(a));

	server.registerTool('sketch_to_3d', {
		title: 'Decompose a 2D PNG sketch or silhouette into an editable clayform/1 3D workspace scene ($0 API cost)',
		description:
			'Extract foreground silhouette, symmetry, color bands, and limb structure from a 2D PNG concept sketch or icon, fit an editable grounded clayform/1 scene with coordinate-descent IoU refinement, save it into the workspace, and render a visual preview.',
		inputSchema: {
			id: z.string().describe('target workspace scene id to create'),
			image_path: z.string().describe('path to a 2D PNG image with transparent or plain background'),
			mode: z.enum(['auto', 'stack', 'lathe', 'biped']).optional().describe('reconstruction archetype (default auto)'),
			height: z.number().min(0.25).max(10).optional().describe('target model height in meters (default 1.4)')
		}
	}, (a) => t.sketchTo3DTool(a));

	const EQUIP_IDS = [
		'iron_helm',
		'wizard_hat',
		'cyber_visor',
		'royal_crown',
		'knight_sword',
		'arcane_staff',
		'plasma_blade',
		'battle_hammer',
		'kite_shield',
		'buckler_shield',
		'lantern_offhand',
		'hero_cape',
		'adventurer_pack',
		'jetpack',
		'plate_pauldrons',
		'utility_belt'
	] as const;

	server.registerTool('equip_character', {
		title: 'Modular Character Customization, Weapon/Armor Attachment & RPG Wardrobe Kitbasher',
		description:
			'Equip modular weapons, shields, helmets, hats, collision cloth capes, backpacks, jetpacks, and pauldrons onto any workspace character or template (automatically anchored to semantic slots + SOCKET_* nodes), adjust body proportions (balanced, heroic, stout, agile), or export a multi-loadout RPG wardrobe kit (.glb + wardrobe.json + Godot/Unity script).',
		inputSchema: {
			scene: z.string().describe('workspace scene id or template id (e.g. "knight", "biped", "robot", "wizard")'),
			items: z.array(z.enum(EQUIP_IDS)).optional().describe('modular equipment items to attach'),
			body_build: z.enum(['balanced', 'heroic', 'stout', 'agile']).optional().describe('character proportion preset'),
			accent_color: z.string().optional().describe('hex color for armor/weapon trim or cape (e.g. "#1c3f94")'),
			wardrobe_kit: z.boolean().optional().describe('if true, exports a 3-class modular RPG wardrobe kit (.glb + wardrobe.json + engine script)'),
			engine: z.enum(['godot', 'unity']).optional().describe('engine script format when wardrobe_kit is true (default godot)'),
			dir: z.string().optional().describe('output folder when wardrobe_kit is true')
		}
	}, (a) => t.equipCharacterTool(a));

	server.registerTool('build_dungeon', {
		title: 'Constraint-Solved Modular 3D Dungeon & Interior Level Architect with Walkable NavMesh',
		description:
			'Generate a complete grid-snapped 3D indoor dungeon / sci-fi station / castle keep / tactical arena (clayform-dungeon/1) with guaranteed MST+loop room connectivity, auto-carved doorway arches, KHR_lights_punctual wall torches, props, walkable indoor NavMesh (_navmesh.glb), A* spawn-to-exit path proof, Godot 4 .tscn (NavigationRegion3D + OmniLight3D), and standalone playable HTML5 3D dungeon explorer.',
		inputSchema: {
			theme: z.enum(['crypt', 'scifi_station', 'castle_keep', 'cyber_arena']).optional().describe('architectural theme preset (default crypt)'),
			rooms: z.number().int().min(3).max(12).optional().describe('number of connected rooms (default 5)'),
			grid_cols: z.number().int().min(14).max(48).optional().describe('grid width in tiles (default 22)'),
			grid_rows: z.number().int().min(14).max(48).optional().describe('grid depth in tiles (default 22)'),
			tile_size: z.number().min(1.5).max(5).optional().describe('metric tile step in meters (default 2.4)'),
			seed: z.number().int().optional().describe('deterministic layout seed'),
			spec: z.record(z.string(), z.unknown()).optional().describe('optional full clayform-dungeon/1 JSON override'),
			dir: z.string().optional().describe('output directory for <slug>.glb, <slug>_navmesh.glb, <slug>.tscn, and <slug>.html')
		}
	}, (a) => t.buildDungeonTool(a));

	server.registerTool('bake_sfx', {
		title: 'Synthesize 16-bit .wav Game & 3D Web Audio SFX or Animation-Synced Cue Sheets ($0 API cost)',
		description:
			'Procedurally synthesize crisp 44.1 kHz 16-bit PCM .wav sound effects (footstep_stone, footstep_grass, footstep_metal, sword_swing, sword_hit_armor, chest_open, voronoi_shatter, laser_blast, jump_whoosh, coin_pickup, ui_hover_chime, ambient_dungeon_drone) OR inspect a workspace scene/template to bake frame-synced animation audio cues + Godot 4 / Unity / WebAudio trigger scripts.',
		inputSchema: {
			preset: z
				.enum([
					'footstep_stone',
					'footstep_grass',
					'footstep_metal',
					'sword_swing',
					'sword_hit_armor',
					'chest_open',
					'voronoi_shatter',
					'laser_blast',
					'jump_whoosh',
					'coin_pickup',
					'ui_hover_chime',
					'ambient_dungeon_drone'
				])
				.optional()
				.describe('single .wav SFX preset to synthesize'),
			scene: z.string().optional().describe('workspace scene id or template id to bake a full animation-synced .wav cue sheet + engine scripts'),
			surface: z.enum(['stone', 'grass', 'metal']).optional().describe('footstep surface material when baking scene cues (default stone)'),
			pitch: z.number().min(0.4).max(2.5).optional().describe('pitch multiplier (default 1.0)'),
			duration: z.number().min(0.08).max(6).optional().describe('override duration in seconds'),
			dir: z.string().optional().describe('output directory or .wav path')
		}
	}, (a) => t.bakeSfxTool(a));

	server.registerTool('export_usdz', {
		title: 'Export 64-Byte Aligned Apple AR Quick Look & Vision Pro .usdz Model',
		description:
			'Export any workspace scene or template as a spec-compliant, uncompressed 64-byte aligned Universal Scene Description (.usdz) archive with UsdPreviewSurface PBR materials — ready for iOS Safari <a rel="ar"> Quick Look, visionOS / Apple Vision Pro, and 3D e-commerce.',
		inputSchema: {
			scene: z.string().describe('workspace scene id or template id'),
			triangles: z.number().int().min(200).max(200000).optional().describe('target simplified triangle budget (default 6000)'),
			path: z.string().optional().describe('output .usdz file path')
		}
	}, (a) => t.exportUsdzTool(a));

	server.registerTool('export_blender', {
		title: 'Export Clean Editable Blender 4.x Python (bpy) Scene Script (.blender.py)',
		description:
			'Translate any semantic clayform/1 scene or template into a clean, human-editable Blender 4.x Python script (.blender.py) with named Collections, Principled BSDF PBR materials, Boolean carve modifiers, Bevel modifiers, and punctual lights — enabling seamless AI Agent -> Blender artist handoff.',
		inputSchema: {
			scene: z.string().describe('workspace scene id or template id'),
			clear_existing: z.boolean().optional().describe('reset Blender scene before building collection (default false)'),
			path: z.string().optional().describe('output .blender.py file path')
		}
	}, (a) => t.exportBlenderTool(a));

	server.registerTool('autopilot_asset', {
		title: '1-Call Autonomous Closed-Loop 3D Asset Director (Create + Equip + Heal + Export + SFX + Proof Card)',
		description:
			'Execute the entire closed-loop Clayform pipeline in 1 tool call: create from prompt or template, attach modular armor/weapons, layer NLA run+attack animation, run up to 3 self-healing critic passes, enforce triangle budget, synthesize matched .wav audio cues, write the target bundle (godot, unity, svelte, react, r3f, threlte, html, usdz, blender, or glb), and return a 1200x675 4-panel visual proof card.',
		inputSchema: {
			prompt: z.string().optional().describe('natural-language 3D asset description (if not starting from template/scene)'),
			scene: z.string().optional().describe('existing workspace scene id or template id to start from'),
			name: z.string().optional().describe('display name for the asset'),
			target: z
				.enum(['godot', 'unity', 'svelte', 'react', 'r3f', 'threlte', 'html', 'usdz', 'blender', 'glb'])
				.optional()
				.describe('target engine, web framework, AR, or DCC export format (default glb)'),
			equip: z.array(z.enum(EQUIP_IDS)).optional().describe('optional modular equipment items to attach'),
			body_build: z.enum(['balanced', 'heroic', 'stout', 'agile']).optional().describe('optional character body proportion preset'),
			mix_locomotion_attack: z.boolean().optional().describe('layer run + attack into an NLA combat clip (default false)'),
			include_sfx: z.boolean().optional().describe('synthesize matched 16-bit .wav audio cues + engine script (default false)'),
			max_triangles: z.number().int().min(300).max(100000).optional().describe('target triangle budget (default 4500)'),
			dir: z.string().optional().describe('output directory for the exported bundle')
		}
	}, (a) => t.autopilotAssetTool(a));

	return { server, tools: t };
}

export async function serveStdio(workspaceDir?: string) {
	const { server } = createServer(workspaceDir);
	await server.connect(new StdioServerTransport());
}
