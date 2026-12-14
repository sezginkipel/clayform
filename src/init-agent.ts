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
- Use \`export_web\` with \`format: "svelte"\` or \`"threlte"\` and \`interaction: "cursor-follow" | "scroll-rotate" | "hover-bounce" | "exploded"\` to generate drop-in 3D hero components, or import \`@s1444/clayform/browser\` + optional \`@s1444/clayform/studio\` client-side.
- Convert 2D brand SVGs/icons into beveled 3D hero assets with \`edit\` op \`import_svg\`.`,
	nextjs: `- Target stack: **Next.js / React**.
- Use \`export_web\` with \`format: "react"\` or \`"r3f"\` (\`'use client'\` TypeScript / React Three Fiber component) and \`interaction: "cursor-follow" | "scroll-rotate" | "exploded"\` for zero-friction 3D landing page heroes.
- Convert 2D SVG logos/icons into beveled 3D meshes with \`import_svg\`.`,
	threejs: `- Target stack: **Three.js / WebGL2**.
- Export Khronos-valid \`.glb\` with \`export\` (supports \`KHR_materials_transmission\`, \`ior\`, \`volume\`, \`clearcoat\`, \`sheen\`, \`iridescence\`, \`KHR_lights_punctual\`) and upgrade loaded scenes with optional \`@s1444/clayform/studio\`.`,
	generic: `- Export binary glTF 2.0 (\`.glb\`) via \`export\`, retopologize & bake normal maps via \`retopo_scene\`, retarget \`.bvh\`/\`.glb\` MoCap via \`retarget_animation\`, live-sync to Godot/Unity/Unreal via \`sync_engine\`, or generate Svelte/React/R3F/Threlte/HTML 3D components via \`export_web\`.`
};

function coreInstructions(stack: ProjectStack): string {
	return `## Clayform 3D Agent Workflow

Always use the **Clayform MCP** tools instead of writing raw vertex buffers or guessing 3D coordinates blindly:

1. **Fast start — one-shot \`quick_create\`, templates, or macros**:
   - Call \`quick_create\` with a natural-language description (e.g. \`"weathered cyberpunk knight with glass visor and cape"\`) to scaffold a critic-clean scene with physical PBR, weathering, and studio lighting in one call.
   - Or call \`list_templates\` (47 verified templates) + \`new_scene\`, or \`edit\` with \`{ "op": "add_macro", "kind": "building" | "vehicle" | "foliage" | "weapon" | "modular_wall" | "biome_tile" | "ui_3d_icon", ... }\`.
   - To turn a 2D icon or brand SVG into 3D, use \`{ "op": "import_svg", "id": "logo", "svg": "<svg>...</svg>", "depth": 0.08, "bevel": 0.006 }\`.
2. **Place parts semantically, never floating**:
   - Attach parts via \`attach: { "to": "<part>", "side": "top|bottom|left|right|front|back", "embed": 0.25 }\`, \`wrap\` (SDF shrinkwrap), \`repeat.path\` (3D splines), and \`mirror: true\`.
3. **Inspect visually & run self-healing critics**:
   - After every \`edit\`, read the critic output and call \`render\` (use \`mode: "parts"\` for IDs) or \`beauty\` for shadow-mapped studio shots.
   - If critics suggest fixes (\`buried\`, \`too-small\`, \`cloth\`, \`colors-blend\`, \`over-budget\`, \`off-grid\`), call \`auto_fix\`.
4. **Retopology, PBR, MoCap & destruction**:
   - Use \`retopo_scene\` for quad-dominant low-poly topology + Conformal LSCM UVs + High-to-Low normal/AO/ORM map baking.
   - Use \`retarget_animation\` to import external \`.bvh\` MoCap or Mixamo \`.glb\` animations onto any character.
   - Need to animate an external static \`.glb\`/\`.obj\`? Call \`rig_imported_mesh\`. Need destructible props? Call \`fracture_scene\`.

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
