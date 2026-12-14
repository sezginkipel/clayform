import pkg from '../../../package.json';

export const VERSION: string = pkg.version;
export const SITE_NAME = 'Clayform';
export const SITE_URL = 'https://clayform.sadelabs.site';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-card.png`;
export const DEFAULT_OG_ALT =
	'Clayform — The 3D engine & MCP server built for AI coding agents: ship rigged Godot/Unity prefabs, multi-tier variants, 2.5D sprite sheets, and Svelte/React/R3F 3D web heroes without Blender';
export const DEFAULT_DESCRIPTION =
	'Clayform gives AI coding agents (Claude Code, Cursor, VS Code, Windsurf) semantic part attachment, part-ID vision, and 9 self-healing critics to build, rig, animate, and ship 3D assets directly into Godot 4, Unity, Unreal, SvelteKit, Next.js, R3F, and Threlte — no Blender, $0 API cost.';
export const REPO = 'https://github.com/sezginkipel/clayform';
export const NPM = 'https://www.npmjs.com/package/@s1444/clayform';
export const INSTALL = 'claude mcp add clayform -- npx -y @s1444/clayform mcp';

