import pkg from '../../../package.json';

export const VERSION: string = pkg.version;
export const SITE_NAME = 'Clayform';
export const SITE_URL = 'https://clayform.sadelabs.site';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-card.png`;
export const DEFAULT_OG_ALT =
	'Clayform — Zero-GPU CPU BVH path-tracer, refractive glass, subsurface scattering, micro-surface PBR, quad retopology, MoCap retargeting & MCP server for AI agents';
export const DEFAULT_DESCRIPTION =
	'Clayform gives AI agents and developers a zero-GPU CPU BVH path-tracer, refractive glTF 2.0 PBR, volumetric subsurface scattering, 28 micro-surface presets, quad retopology, BVH/Mixamo retargeting, and 1-command Godot 4, Unity, R3F & SvelteKit starter projects.';
export const REPO = 'https://github.com/sezginkipel/clayform';
export const NPM = 'https://www.npmjs.com/package/@s1444/clayform';
export const INSTALL = 'claude mcp add clayform -- npx -y @s1444/clayform mcp';

