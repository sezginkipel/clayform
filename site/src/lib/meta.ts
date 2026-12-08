import pkg from '../../../package.json';

export const VERSION: string = pkg.version;
export const SITE_NAME = 'Clayform';
export const SITE_URL = 'https://clayform.sadelabs.site';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-card.png`;
export const DEFAULT_OG_ALT = 'Clayform — Open-source 3D modeling, hyper-realistic physical PBR, quad retopology, MoCap retargeting, and glTF export workshop for AI agents';
export const DEFAULT_DESCRIPTION =
	'Clayform lets AI agents and developers model, sculpt, quad-retopologize, bake High-to-Low normal maps, retarget BVH/Mixamo animations, and export hyper-realistic glTF 2.0, Godot/Unity prefabs, and Svelte/React/R3F/Threlte 3D components. Zero-GPU core + optional @s1444/clayform/studio.';
export const REPO = 'https://github.com/sezginkipel/clayform';
export const NPM = 'https://www.npmjs.com/package/@s1444/clayform';
export const INSTALL = 'claude mcp add clayform -- npx -y @s1444/clayform mcp';

