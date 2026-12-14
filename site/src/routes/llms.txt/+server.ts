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

- **Install MCP Server (38 Tools)**: \`${INSTALL}\`
- **Auto-Detect Repo & Configure All IDEs (Cursor / Claude / VS Code / Windsurf)**: \`npx -y @s1444/clayform init-agent\`
- **Scan Repo Framework & Recommended Export Path**: \`npx -y @s1444/clayform scan\`
- **One-Shot Prompt-to-3D CLI ($0 API Cost)**: \`npx -y @s1444/clayform create "medieval knight with cape and sword" -o knight.glb\`
- **1-Call Multi-Tier Game/Web Variants + 1-Draw-Call Atlas**: \`npx -y @s1444/clayform variants chest --count 4 --atlas 1024 -o ./loot-chests\`
- **Playable Godot 4 (.tscn + .gd) & Unity (Controller.cs) Prefabs**: \`npx -y @s1444/clayform prefab knight -o ./actors/knight --engine godot\`
- **Interactive 3D Web Hero (Svelte 5 / Threlte / Next.js / R3F / HTML + Scroll-Story & Part Hotspots)**: \`npx -y @s1444/clayform web robot -o RobotHero.svelte --interaction scroll-story\`
- **2D SVG Brand Logo → Beveled 3D Mesh**: \`npx -y @s1444/clayform svg logo.svg -o logo.glb --depth 0.08\`
- **8-Direction 2.5D Pixel-Art Sprite Sheet + Normal Map + Godot .tres**: \`npx -y @s1444/clayform spritesheet dragon --directions 8 --pixel-art\`
- **One-Command Runnable Starter Project (Godot 4 / Unity / R3F / SvelteKit)**: \`npx -y @s1444/clayform init-project --stack godot -o ./my-game\`
- **Browser & Edge SDK (Zero-GPU)**: \`import { quickCreate, generateVariants, exportWebComponent, exportPrefab, buildScene, exportGlb } from '@s1444/clayform/browser'\`
- **Interactive 3D Browser Studio (53 Templates)**: ${SITE_URL}/play
- **Stateless Edge Agent & MCP JSON-RPC 2.0 API**: ${SITE_URL}/api/agent
- **OpenAPI 3.1 Specification**: ${SITE_URL}/openapi.json
- **Token Savings Benchmark (~78% Fewer Tokens vs Blender bpy)**: ${SITE_URL}/benchmark
- **npm Package**: ${NPM}
- **GitHub Repository**: ${REPO}
- **Full LLM Corpus**: ${SITE_URL}/llms-full.txt
- **Supported Targets**: Godot 4 (.tscn + .gd + SpriteFrames), Unity (Humanoid + Controller.cs), Unreal Engine 5, SvelteKit, Threlte, Next.js/React, React Three Fiber, Astro, three.js

${sections}
`;

	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
}
