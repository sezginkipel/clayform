import { DEFAULT_DESCRIPTION, INSTALL, NPM, REPO, SITE_NAME, SITE_URL, VERSION } from '$lib/meta';

export const prerender = true;

export const GET = () => {
	const card = {
		protocolVersion: '0.3.0',
		name: SITE_NAME,
		description: DEFAULT_DESCRIPTION,
		url: `${SITE_URL}/api/agent`,
		version: VERSION,
		documentationUrl: `${SITE_URL}/docs`,
		provider: {
			organization: 'SadeLabs',
			url: SITE_URL
		},
		capabilities: {
			streaming: false,
			pushNotifications: false,
			stateTransitionHistory: false,
			mcpJsonRpc: true,
			localStdioMcpCommand: 'npx -y @s1444/clayform mcp',
			localMcpToolsCount: 50
		},
		defaultInputModes: ['application/json', 'text/plain'],
		defaultOutputModes: ['application/json', 'model/gltf-binary', 'model/vnd.usdz+zip', 'audio/wav'],
		authentication: {
			schemes: ['none']
		},
		discovery: {
			openapi: `${SITE_URL}/openapi.json`,
			llmsTxt: `${SITE_URL}/llms.txt`,
			llmsFullTxt: `${SITE_URL}/llms-full.txt`,
			npmPackage: NPM,
			repository: REPO,
			claudeInstall: INSTALL
		},
		skills: [
			{
				id: 'autopilot_3d_asset',
				name: 'Autonomous Closed-Loop 3D Asset & Prefab Director',
				description:
					'Generate, equip, self-heal via 9 spatial critics, simplify, and export rigged Godot 4 / Unity prefabs, Svelte/React/R3F 3D web heroes, Apple AR .usdz, and Blender 4.x .py scripts.',
				tags: ['3d', 'gltf', 'usdz', 'godot', 'unity', 'svelte', 'react-three-fiber', 'blender']
			},
			{
				id: 'modular_dungeons_and_worlds',
				name: 'Playable 3D Worlds, Modular Dungeons & Walkable NavMesh',
				description:
					'Compose outdoor heightfield worlds and grid-solved indoor 3D dungeons with KHR_lights_punctual lighting, walkable NavMesh (_navmesh.glb), A* reachability proofs, and Godot 4 .tscn levels.',
				tags: ['level-design', 'dungeon-generator', 'navmesh', 'godot']
			},
			{
				id: 'mesh_doctor_and_3d_printing',
				name: 'Universal GLB/OBJ/STL Mesh Doctor & 3MF/STL Slicer Pipeline',
				description:
					'Weld, repair, center, ground, decimate, auto-rig, and convert external 3D meshes into game-ready GLBs or physical 3D-printable .stl and .3mf packages.',
				tags: ['mesh-repair', 'stl', '3mf', '3d-printing', 'autorig']
			},
			{
				id: 'procedural_game_sfx',
				name: 'Procedural 16-Bit WAV Game & Web Audio SFX Synthesizer',
				description:
					'Synthesize zero-cost 44.1 kHz 16-bit PCM .wav footsteps, combat hits, chimes, shatter impacts, and animation-synced Godot/Unity/WebAudio cue sheets.',
				tags: ['audio', 'wav', 'sfx', 'gamedev']
			}
		]
	};

	return new Response(JSON.stringify(card, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'access-control-allow-origin': '*',
			'cache-control': 'public, max-age=3600'
		}
	});
};
