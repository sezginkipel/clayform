/**
 * One-Command Agent Onboarding (`generateAgentConfigs`).
 *
 * `npx @s1444/clayform init-agent` scaffolds tailored instructions and MCP configuration
 * for Cursor (`.cursor/rules/clayform.mdc`), Claude Code (`.claude/skills/clayform/SKILL.md`),
 * `AGENTS.md`, and `.mcp.json` — customized to the developer's game engine or web framework.
 */

export type AgentTarget = 'cursor' | 'claude' | 'agents-md' | 'mcp-json' | 'all';
export type ProjectStack = 'godot' | 'unity' | 'unreal' | 'sveltekit' | 'nextjs' | 'threejs' | 'generic';

export interface AgentConfigFile {
	relativePath: string;
	content: string;
}

const STACK_NOTES: Record<ProjectStack, string> = {
	godot: `- Target engine: **Godot 4**.
- Prefer \`sync_engine\` with \`engine: "godot"\` (or \`clayform sync <scene> --engine godot --project . --watch\`) so \`-convcolonly\` collision hulls and \`.glb.import\` sidecars are written automatically.
- For 2D / 2.5D isometric scenes, use \`bake_spritesheet\` to emit \`spritesheet.png\`, \`spritesheet_n.png\` (CanvasTexture normal map), and \`spritesheet.tres\` (\`SpriteFrames\`).
- For modular GridMap levels, set \`settings.gridSnap\` (e.g. \`2\`) so the \`off-grid\` critic enforces seamless tile boundaries.`,
	unity: `- Target engine: **Unity**.
- Prefer \`sync_engine\` with \`engine: "unity"\` and \`skeleton: "humanoid"\` for characters so Mecanim Humanoid retargeting maps automatically, plus \`_collider\` hulls and \`.clayform.json\` metadata.
- Use \`socket\` on hand/head parts (\`SOCKET_hand_r\`) to attach weapons in prefabs.`,
	unreal: `- Target engine: **Unreal Engine 5**.
- Prefer \`sync_engine\` with \`engine: "unreal"\` and \`skeleton: "unreal"\` so \`UCX_\` convex collision hulls and UE5 Mannequin bone names import cleanly.`,
	sveltekit: `- Target stack: **SvelteKit (Svelte 5)**.
- Use \`export_web\` with \`format: "svelte"\` and \`interaction: "cursor-follow" | "scroll-rotate" | "hover-bounce" | "exploded"\` to generate drop-in Svelte 5 3D hero components, or import \`@s1444/clayform/browser\` client-side.
- Convert 2D brand SVGs/icons into beveled 3D hero assets with \`edit\` op \`import_svg\` or \`svg_to_3d\`.`,
	nextjs: `- Target stack: **Next.js / React**.
- Use \`export_web\` with \`format: "react"\` (\`'use client'\` TypeScript component) and \`interaction: "cursor-follow" | "scroll-rotate" | "exploded"\` for zero-friction 3D landing page heroes.
- Convert 2D SVG logos/icons into beveled 3D meshes with \`import_svg\` or \`svg_to_3d\`.`,
	threejs: `- Target stack: **Three.js / WebGL**.
- Export optimized binary glTF 2.0 (\`.glb\`) with \`export\` or use \`@s1444/clayform/browser\` directly in the browser to build procedural scenes dynamically.`,
	generic: `- Export binary glTF 2.0 (\`.glb\`) via \`export\`, live-sync to Godot/Unity/Unreal via \`sync_engine\`, bake 2.5D sprite sheets + normal maps via \`bake_spritesheet\`, or generate Svelte/React/HTML 3D hero components via \`export_web\`.`
};

function coreInstructions(stack: ProjectStack): string {
	return `## Clayform 3D Agent Workflow

Always use the **Clayform MCP** tools instead of writing raw vertex buffers or guessing 3D coordinates blindly:

1. **Start from a template or parametric macro**:
   - Call \`list_templates\` (47 verified templates) and \`new_scene\`, OR use \`edit\` with \`{ "op": "add_macro", "kind": "building" | "vehicle" | "foliage" | "weapon" | "modular_wall", ... }\` to scaffold complex assets with 70% fewer tokens.
   - To turn a 2D icon or brand SVG into 3D, use \`{ "op": "import_svg", "id": "logo", "svg": "<svg>...</svg>", "depth": 0.08, "bevel": 0.006 }\`.
2. **Place parts semantically, never floating**:
   - Attach parts via \`attach: { "to": "<part>", "side": "top|bottom|left|right|front|back", "embed": 0.25 }\` and \`mirror: true\` for symmetric pairs.
3. **Inspect visually & run self-healing critics**:
   - After every \`edit\`, read the critic output and call \`render\` (use \`mode: "parts"\` to see part IDs).
   - If critics suggest fixes (\`buried\`, \`too-small\`, \`cloth\`, \`colors-blend\`, \`over-budget\`, \`off-grid\`), call \`auto_fix\`.
4. **Rigging, sockets & destruction**:
   - Add \`role\` (\`body\`, \`head\`, \`arm\`, \`leg\`, \`wing\`, \`tail\`, \`wheel\`) + \`clips\` (\`idle\`, \`walk\`, \`run\`, \`attack\`, \`jump\`, \`die\`, \`drive\`).
   - Need to animate an external static \`.glb\`/\`.obj\`? Call \`rig_imported_mesh\`.
   - Need destructible props? Call \`fracture_scene\` for \`intact\`, \`damaged\`, and \`destroyed\` Voronoi chunks.

### Stack-Specific Rules
${STACK_NOTES[stack]}`;
}

export function generateAgentConfigs(opts: { target?: AgentTarget; stack?: ProjectStack } = {}): AgentConfigFile[] {
	const target = opts.target ?? 'all';
	const stack = opts.stack ?? 'generic';
	const body = coreInstructions(stack);
	const files: AgentConfigFile[] = [];

	if (target === 'cursor' || target === 'all') {
		files.push({
			relativePath: '.cursor/rules/clayform.mdc',
			content: `---\ndescription: 3D modeling, rigging, sprite-baking, game engine sync, and interactive web 3D components with Clayform MCP\nglobs: ["**/*.clay.json", "**/*.glb", "**/*.svelte", "**/*.tsx", "**/*.gd", "**/*.cs"]\nalwaysApply: false\n---\n\n${body}\n`
		});
	}

	if (target === 'claude' || target === 'all') {
		files.push({
			relativePath: '.claude/skills/clayform/SKILL.md',
			content: `---\nname: clayform-3d\ndescription: Create, sculpt, rig, animate, fracture, bake 2.5D sprite sheets, sync to Godot/Unity/Unreal, or export interactive React/Svelte/HTML 3D hero models using Clayform MCP.\n---\n\n${body}\n`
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
			content: `${JSON.stringify(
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
			)}\n`
		});
	}

	return files;
}
