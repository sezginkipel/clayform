/**
 * One-Command Agent Onboarding (`generateAgentConfigs`).
 *
 * `npx @s1444/clayform init-agent` scaffolds tailored instructions and MCP configuration
 * for Cursor (`.cursor/rules/clayform.mdc`), Claude Code (`.claude/skills/clayform/SKILL.md`),
 * `AGENTS.md`, and `.mcp.json` — customized to the developer's game engine or web framework.
 */

export type AgentTarget = 'cursor' | 'claude' | 'vscode' | 'windsurf' | 'agents-md' | 'mcp-json' | 'all';
export type ProjectStack = 'godot' | 'unity' | 'unreal' | 'sveltekit' | 'nextjs' | 'threejs' | 'generic';

export interface AgentConfigFile {
	relativePath: string;
	content: string;
}

const STACK_NOTES: Record<ProjectStack, string> = {
	godot: `- Target engine: **Godot 4**.
- Use \`export_prefab\` with \`engine: "godot"\` to emit a playable \`.glb\` + \`.tscn\` + \`.gd\` bundle calibrated to \`extras.speed\`, or \`sync_engine\` (\`clayform sync <scene> --engine godot --project . --watch\`) for \`-convcolonly\` hulls and \`.glb.import\` sidecars.
- For 2D / 2.5D isometric scenes, use \`bake_spritesheet\` to emit \`spritesheet.png\`, \`spritesheet_n.png\` (CanvasTexture normal map), and \`spritesheet.tres\` (\`SpriteFrames\`).
- For modular GridMap levels, set \`settings.gridSnap\` (e.g. \`2\`) so the \`off-grid\` critic enforces seamless tile boundaries.`,
	unity: `- Target engine: **Unity**.
- Use \`export_prefab\` (\`engine: "unity"\`, \`skeleton: "humanoid"\`) or \`sync_engine\` for Mecanim Humanoid retargeting, \`Controller.cs\`, \`_collider\` hulls, and \`.clayform.json\` metadata.
- Use \`socket\` on hand/head parts (\`SOCKET_hand_r\`) to attach weapons in prefabs.`,
	unreal: `- Target engine: **Unreal Engine 5**.
- Prefer \`sync_engine\` with \`engine: "unreal"\` and \`skeleton: "unreal"\` so \`UCX_\` convex collision hulls and UE5 Mannequin bone names import cleanly.`,
	sveltekit: `- Target stack: **SvelteKit (Svelte 5)**.
- Use \`export_web\` with \`format: "svelte"\` or \`"threlte"\`, \`interaction: "cursor-follow" | "scroll-story" | "scroll-rotate" | "hover-bounce" | "exploded"\`, and optional \`hotspots: [{ part: "...", label: "..." }]\` to generate drop-in 3D hero components, or import \`@s1444/clayform/browser\` client-side.
- Convert 2D brand SVGs/icons into beveled 3D hero assets with \`edit\` op \`import_svg\`.`,
	nextjs: `- Target stack: **Next.js / React**.
- Use \`export_web\` with \`format: "react"\` or \`"r3f"\` (\`'use client'\` TypeScript / React Three Fiber component), \`interaction: "cursor-follow" | "scroll-story" | "exploded"\`, and optional \`hotspots\` for zero-friction 3D landing page heroes.
- Convert 2D SVG logos/icons into beveled 3D meshes with \`import_svg\`.`,
	threejs: `- Target stack: **Three.js / WebGL2**.
- Export Khronos-valid \`.glb\` with \`export\` (supports \`KHR_materials_*\`, \`KHR_lights_punctual\`) and upgrade loaded scenes with optional \`@s1444/clayform/studio\`.`,
	generic: `- Run \`scan_project\` first to auto-detect Godot 4, Unity, Unreal, SvelteKit, Threlte, Next.js, R3F, or Astro and pick the right output folder and format automatically.`
};

function coreInstructions(stack: ProjectStack): string {
	return `## Clayform 3D Agent Workflow

Always use the **Clayform MCP** tools instead of writing raw vertex buffers or blind Blender Python scripts:

1. **Auto-detect repo & fast start**:
   - Call \`scan_project\` to detect the project's game engine or web framework and target asset folder.
   - Call \`quick_create\` with a natural-language description, \`eval_geograph\` for parametric Geometry Nodes (suspension bridges, spiral stairs, climbing ivy, sci-fi corridors, catenary cables), \`sketch_to_3d\` for 2D PNG sketches, or \`list_templates\` (53 verified templates) + \`new_scene\`.
2. **Place parts semantically, never floating**:
   - Attach parts via \`attach: { "to": "<part>", "side": "top|bottom|left|right|front|back", "embed": 0.25 }\`, \`wrap\` (SDF shrinkwrap), \`repeat.path\` (3D splines), and \`mirror: true\`.
3. **Inspect visually & run self-healing critics**:
   - After every \`edit\`, read the critic output and call \`render\` with \`mode: "parts"\` so every part is color-coded with an ID legend.
   - If critics suggest fixes (\`buried\`, \`too-small\`, \`cloth\`, \`colors-blend\`, \`over-budget\`, \`off-grid\`), call \`auto_fix\`.
4. **Ship to Games, Dungeons, Worlds, 3D Websites, Apple AR, Blender, or 3D Printers in one call**:
   - **1-Call Autonomous Autopilot**: Call \`autopilot_asset\` to create, equip, layer NLA \`run\`+\`attack\`, run 3 self-healing critic passes, decimate to triangle budget, synthesize \`.wav\` audio cues, and export Godot/Unity/Svelte/React/USDZ/Blender bundles + a 4-panel proof PNG in a single tool call.
   - **Modular Character Wardrobe & Equipment**: Call \`equip_character\` to attach swords, shields, staves, helmets, hats, collision capes, backpacks, or pauldrons onto semantic slots (\`SOCKET_*\`) or generate multi-class RPG wardrobe kits.
   - **Playable 3D Worlds & Modular Indoor Dungeons**: Call \`build_world\` for outdoor heightfield levels or \`build_dungeon\` for grid-exact indoor dungeons (\`crypt\`, \`scifi_station\`, \`castle_keep\`, \`cyber_arena\`) with auto-carved doorway arches, \`KHR_lights_punctual\` torches, verified walkable NavMesh, Godot 4 \`.tscn\`, and playable HTML5 worlds.
   - **Procedural Game & Web Audio SFX**: Call \`bake_sfx\` to synthesize 44.1 kHz 16-bit \`.wav\` footsteps, weapon swings, armor hits, chest chimes, Voronoi shatter, or frame-synced animation cue sheets.
   - **External Mesh Doctor & 3D Printing**: Call \`doctor_mesh\` on any existing \`.glb\`, \`.obj\`, or \`.stl\` to weld/clean topology, center & ground pivot, decimate triangles, add LODs + colliders, auto-rig characters, and emit \`.glb\`, \`.stl\`, and \`.3mf\`.
   - **Multi-tier variants, Engine Prefabs, Web Heroes, Apple AR USDZ & Blender 4.x**: Call \`generate_variants\` (\`shared_atlas: 1024\`), \`export_prefab\`, \`mix_animations\`, \`bake_physics\`, \`bake_spritesheet\`, \`export_web\`, \`export_usdz\` (64-byte aligned Apple AR / Vision Pro \`.usdz\`), or \`export_blender\` (editable Blender 4.x \`.blender.py\` script).

### Stack-Specific Rules
${STACK_NOTES[stack]}`;
}

const MCP_STDIO_JSON = `${JSON.stringify(
	{
		mcpServers: {
			clayform: {
				command: 'npx',
				args: ['-y', '@s1444/clayform', 'mcp']
			}
		}
	},
	null,
	2
)}\n`;

const VSCODE_MCP_JSON = `${JSON.stringify(
	{
		servers: {
			clayform: {
				type: 'stdio',
				command: 'npx',
				args: ['-y', '@s1444/clayform', 'mcp']
			}
		}
	},
	null,
	2
)}\n`;

export function generateAgentConfigs(opts: { target?: AgentTarget; stack?: ProjectStack } = {}): AgentConfigFile[] {
	const target = opts.target ?? 'all';
	const stack = opts.stack ?? 'generic';
	const body = coreInstructions(stack);
	const files: AgentConfigFile[] = [];

	if (target === 'cursor' || target === 'all') {
		files.push({
			relativePath: '.cursor/rules/clayform.mdc',
			content: `---\ndescription: 3D modeling, physical PBR, quad retopo, MoCap retargeting, sprite-baking, game engine sync, and interactive web 3D components with Clayform MCP\nglobs: ["**/*.clay.json", "**/*.glb", "**/*.svelte", "**/*.tsx", "**/*.gd", "**/*.cs"]\nalwaysApply: false\n---\n\n${body}\n`
		});
		files.push({
			relativePath: '.cursor/mcp.json',
			content: MCP_STDIO_JSON
		});
	}

	if (target === 'claude' || target === 'all') {
		files.push({
			relativePath: '.claude/skills/clayform/SKILL.md',
			content: `---\nname: clayform-3d\ndescription: Create, sculpt, quad-retopologize, rig, retarget .bvh/Mixamo animations, fracture, bake 2.5D sprite sheets, sync to Godot/Unity/Unreal, or export interactive React/Svelte/R3F/Threlte 3D models using Clayform MCP.\n---\n\n${body}\n`
		});
	}

	if (target === 'vscode' || target === 'all') {
		files.push({
			relativePath: '.vscode/mcp.json',
			content: VSCODE_MCP_JSON
		});
	}

	if (target === 'windsurf' || target === 'all') {
		files.push({
			relativePath: '.windsurf/rules/clayform.md',
			content: `# Clayform 3D MCP Rules\n\n${body}\n`
		});
	}

	if (target === 'agents-md' || target === 'all') {
		files.push({
			relativePath: 'CLAYFORM-AGENTS.md',
			content: `# Clayform 3D Art & Asset Pipeline\n\n${body}\n`
		});
	}

	if (target === 'mcp-json' || target === 'all') {
		files.push({
			relativePath: '.mcp.json',
			content: MCP_STDIO_JSON
		});
	}

	return files;
}
