import { SITE_NAME, SITE_URL, VERSION } from '$lib/meta';

export const prerender = true;

export const GET = () => {
	const spec = {
		openapi: '3.1.0',
		info: {
			title: `${SITE_NAME} Agent & Web 3D API`,
			version: VERSION,
			description:
				'Stateless REST and MCP JSON-RPC 2.0 Edge endpoint for Clayform (50 local stdio MCP tools / Edge Web & Game 3D toolkit): list 53 verified 3D templates, run closed-loop prompt-to-3D (quick_create), evaluate Geometry Nodes (eval_geograph), equip modular character armor/weapons (equip_character), solve connected 3D dungeons (build_dungeon), synthesize procedural 16-bit WAV audio cues, export Apple AR .usdz & Blender 4.x .blender.py scripts, export Godot 4 / Unity prefabs, and generate Svelte 5, Threlte, React, R3F, or HTML 3D hero components.',
			license: {
				name: 'Apache-2.0',
				url: 'https://www.apache.org/licenses/LICENSE-2.0'
			}
		},
		servers: [{ url: SITE_URL, description: 'Production Edge Worker' }],
		paths: {
			'/.well-known/agent.json': {
				get: {
					operationId: 'getA2AAgentCard',
					summary: 'Return A2A Agent Discovery Card with capabilities, skills, and MCP instructions',
					responses: {
						'200': {
							description: 'A2A Agent Card JSON',
							content: { 'application/json': { schema: { type: 'object' } } }
						}
					}
				}
			},
			'/api/agent': {
				get: {
					operationId: 'getAgentManifest',
					summary: 'Return capability manifest, template list, macros, and MCP JSON-RPC 2.0 instructions',
					responses: {
						'200': {
							description: 'Agent capability manifest',
							content: { 'application/json': { schema: { type: 'object' } } }
						}
					}
				},
				post: {
					operationId: 'callAgentOrMcp',
					summary: 'Execute REST agent actions or MCP JSON-RPC 2.0 (initialize, tools/list, tools/call)',
					requestBody: {
						required: true,
						content: {
							'application/json': {
								schema: {
									type: 'object',
									description: 'Either an MCP JSON-RPC 2.0 envelope ({ jsonrpc: "2.0", id, method, params }) or a REST action ({ action, ... })'
								}
							}
						}
					},
					responses: {
						'200': {
							description: 'Action or JSON-RPC 2.0 result',
							content: { 'application/json': { schema: { type: 'object' } } }
						}
					}
				}
			},
			'/llms.txt': {
				get: {
					operationId: 'getLlmsSummary',
					summary: 'Concise LLM index of Clayform documentation, CLI, MCP tools, and routes',
					responses: { '200': { description: 'Markdown/plain summary', content: { 'text/plain': { schema: { type: 'string' } } } } }
				}
			},
			'/llms-full.txt': {
				get: {
					operationId: 'getLlmsFullCorpus',
					summary: 'Complete Clayform documentation corpus for LLM context ingestion',
					responses: { '200': { description: 'Full documentation text', content: { 'text/plain': { schema: { type: 'string' } } } } }
				}
			}
		}
	};

	return new Response(JSON.stringify(spec, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'access-control-allow-origin': '*'
		}
	});
};
