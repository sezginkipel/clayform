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

- **Install MCP Server (36 Tools)**: \`${INSTALL}\`
- **Zero-GPU CPU BVH Path-Tracer CLI**: \`npx -y @s1444/clayform pathtrace chronograph_watch -o watch.png --size 768 --samples 6\`
- **One-Command Runnable Starter Project (R3F / SvelteKit / Godot 4 / Unity)**: \`npx -y @s1444/clayform init-project --stack r3f --template chronograph_watch -o ./my-3d-app\`
- **One-Shot Prompt-to-3D CLI (Zero API Cost)**: \`npx -y @s1444/clayform create "weathered tactical pilot helmet with glass visor" -o helmet.glb\`
- **10-Second Showcase Demo**: \`npx -y @s1444/clayform demo\`
- **One-Command Agent Rules (Cursor / Claude / VS Code / Windsurf)**: \`npx -y @s1444/clayform init-agent --stack godot|unity|sveltekit|nextjs\`
- **Browser & Edge SDK (Zero-GPU, includes CPU Path-Tracer)**: \`import { renderPathtraced, quickCreate, buildScene, exportGlb, bakeHighToLow, parseBvh, retargetToScene, createStarterProject } from '@s1444/clayform/browser'\`
- **Optional GPU Physical Studio SDK**: \`import { upgradeToHyperRealMaterials, createStudioSoftboxEnvTexture, applyStudioLighting, configureHyperRealRenderer } from '@s1444/clayform/studio'\`
- **Quad Retopo & High-to-Low Normal Bake**: \`npx -y @s1444/clayform retopo knight -o knight_low.glb --res 36 --high 112 --texture 1024\`
- **BVH MoCap & Mixamo GLB Animation Retargeting**: \`npx -y @s1444/clayform retarget knight dance.bvh -o knight_dance.glb --clip-id dance\`
- **Interactive 3D Browser Studio (53 Templates)**: ${SITE_URL}/play
- **Stateless Edge Agent & MCP JSON-RPC 2.0 API**: ${SITE_URL}/api/agent
- **OpenAPI 3.1 Specification**: ${SITE_URL}/openapi.json
- **Benchmarks, Token Efficiency & 11-Pillar Parity Matrix**: ${SITE_URL}/benchmark
- **Playable Godot 4 / Unity Prefabs**: \`npx -y @s1444/clayform prefab knight -o ./actors/knight --engine godot\`
- **Live Engine Sync**: \`npx -y @s1444/clayform sync knight ./my-godot-game --engine godot --watch\`
- **2.5D Isometric Sprite + Normal Map Baker**: \`npx -y @s1444/clayform spritesheet knight --directions 8 --pixel-art\`
- **Web Hero Export (Svelte 5 / Threlte / React / R3F / HTML)**: \`npx -y @s1444/clayform web chronograph_watch -o WatchHero.svelte --interaction cursor-follow\`
- **npm Package**: ${NPM}
- **GitHub Repository**: ${REPO}
- **Full LLM Corpus**: ${SITE_URL}/llms-full.txt
- **Supported Targets**: Godot 4 (.tscn + .gd + SpriteFrames), Unity (Humanoid + Controller.cs), Unreal Engine 5, Blender (4-vertex Quad .obj + glTF 2.0 KHR_materials_*), SvelteKit, Threlte, Next.js/React, React Three Fiber, three.js

${sections}
`;

	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
}
