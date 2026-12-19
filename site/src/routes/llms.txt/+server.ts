import { nav, pageBySlug } from '$lib/docs';
import { DEFAULT_DESCRIPTION, INSTALL, NPM, REPO, SITE_URL, VERSION } from '$lib/meta';

export const prerender = true;

export function GET() {
	const sections = nav
		.map((group) => {
			const items = group.items
				.map((item) => {
					const page = pageBySlug.get(item.slug);
					const url = item.slug ? `${SITE_URL}/docs/${item.slug}` : `${SITE_URL}/docs`;
					return `- [${item.title}](${url}): ${page?.description ?? ''}`;
				})
				.join('\n');
			return `## ${group.name}\n\n${items}`;
		})
		.join('\n\n');

	const body = `# Clayform (v${VERSION})

> ${DEFAULT_DESCRIPTION}

Clayform is an open-source (Apache-2.0) Node.js library, CLI, and Model Context Protocol (MCP) server (` + '`@s1444/clayform`' + `) that gives AI coding agents a complete 3D modeling, sculpting, rigging, procedural animation, and glTF 2.0 export workshop with zero GPU or Blender dependency.

## Quick Facts & Install

- **Install MCP Server (50 Tools)**: \`${INSTALL}\`
- **Auto-Detect Repo & Configure All IDEs (Cursor / Claude / VS Code / Windsurf)**: \`npx -y @s1444/clayform init-agent\`
- **Scan Repo Framework & Recommended Export Path**: \`npx -y @s1444/clayform scan\`
- **1-Call Autonomous Closed-Loop Autopilot (Create + Equip + Heal + Export + SFX + Proof PNG)**: \`npx -y @s1444/clayform autopilot "medieval knight" --target godot --equip iron_helm,knight_sword,kite_shield --sfx\`
- **One-Shot Prompt-to-3D CLI ($0 API Cost)**: \`npx -y @s1444/clayform create "medieval knight with cape and sword" -o knight.glb\`
- **Modular Character Wardrobe & Equipment Kitbasher**: \`npx -y @s1444/clayform equip knight --wardrobe -o ./knight-wardrobe\`
- **Constraint-Solved Modular 3D Dungeon + Walkable NavMesh + Godot .tscn**: \`npx -y @s1444/clayform dungeon crypt --rooms 6 -o ./crypt-level\`
- **Procedural 16-Bit WAV Game & Web SFX + Animation Cue Baker**: \`npx -y @s1444/clayform sfx knight --surface stone -o ./sfx\`
- **Apple AR / Vision Pro 64-Byte Aligned .usdz & Blender 4.x .blender.py**: \`npx -y @s1444/clayform usdz knight -o knight.usdz\` · \`npx -y @s1444/clayform blender knight -o knight.blender.py\`
- **Declarative Geometry Nodes (clayform-graph/1)**: \`npx -y @s1444/clayform geonodes suspension_bridge -o bridge.glb\`
- **Universal Mesh Doctor (.glb/.obj/.stl → Repaired GLB + LODs + Colliders + .STL/.3MF 3D Print)**: \`npx -y @s1444/clayform doctor raw.glb --triangles 3500 --autorig biped\`
- **Playable 3D Terrain World + Walkable NavMesh + Godot .tscn**: \`npx -y @s1444/clayform world fantasy_outpost -o ./outpost\`
- **Zero-GPU Voronoi Rigid-Body Destruction Physics Baker**: \`npx -y @s1444/clayform shatter chest -o chest_shatter.glb\`
- **1-Call Multi-Tier Game/Web Variants + 1-Draw-Call Atlas**: \`npx -y @s1444/clayform variants chest --count 4 --atlas 1024 -o ./loot-chests\`
- **Playable Godot 4 (.tscn + .gd) & Unity (Controller.cs) Prefabs**: \`npx -y @s1444/clayform prefab knight -o ./actors/knight --engine godot\`
- **Interactive 3D Web Hero (Svelte 5 / Threlte / Next.js / R3F / HTML + Scroll-Story & Part Hotspots)**: \`npx -y @s1444/clayform web robot -o RobotHero.svelte --interaction scroll-story\`
- **Embeddable 3D Viewer Web Component**: \`<script type="module" src="${SITE_URL}/embed.js"></script><clayform-viewer template="knight"></clayform-viewer>\`
- **Free Browser 3D Tools (SVG-to-3D, Mesh Doctor, 3D Dungeon Architect, 2.5D Sprite Baker, WAV SFX Forge)**: ${SITE_URL}/tools
- **53 Indexable Free 3D Template Pages (10 Download Formats Each)**: ${SITE_URL}/templates
- **Interactive 3D Browser Studio**: ${SITE_URL}/play
- **A2A Agent Discovery Card**: ${SITE_URL}/.well-known/agent.json
- **Stateless Edge Agent & MCP JSON-RPC 2.0 API**: ${SITE_URL}/api/agent
- **OpenAPI 3.1 Specification**: ${SITE_URL}/openapi.json
- **Token Savings Benchmark (~78% Fewer Tokens vs Blender bpy)**: ${SITE_URL}/benchmark
- **npm Package**: ${NPM}
- **GitHub Repository**: ${REPO}
- **Full LLM Corpus**: ${SITE_URL}/llms-full.txt
- **Supported Targets**: Godot 4 (.tscn + .gd + NavigationRegion3D + OmniLight3D + SpriteFrames), Unity (Humanoid + Controller.cs), Unreal Engine 5, Apple AR Quick Look / visionOS (.usdz), Blender 4.x (.blender.py), Bambu/PrusaSlicer (.stl + .3mf), SvelteKit, Threlte, Next.js/React, React Three Fiber, Astro, three.js

${sections}
`;

	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
}
