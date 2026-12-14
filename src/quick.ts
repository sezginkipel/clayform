/**
 * Deterministic Zero-Cost Prompt-to-3D Quick Scene Composer (`quickCreate`).
 *
 * Turns a short natural-language description (e.g. "weathered cyberpunk knight with
 * glass visor and fur cloak", "crystal potion bottle with studio lighting",
 * "volcanic biome tile", "gold lightning 3D SaaS icon") into a validated,
 * critic-clean `clayform/1` scene using the 47 verified templates, 7 parametric
 * macros, physical PBR presets, SDF curvature weathering, fur cards, collision
 * cloth, and punctual studio lighting — with zero LLM or GPU API calls.
 */

import { applyOps } from './core/ops.js';
import { parseScene, type Material, type Part, type Scene, type SceneCamera, type SceneLight } from './core/schema.js';
import { expandMacro, type MacroKind } from './macros.js';
import { getTemplate, TEMPLATES } from './templates/index.js';

export interface QuickCreateOptions {
	/** Optional scene name override. */
	name?: string;
	/** Optional resolution override (default keeps base resolution). */
	resolution?: number;
}

export interface QuickCreateResult {
	scene: Scene;
	/** Which template or macro served as the structural base. */
	base: string;
	/** Human-readable list of modifiers applied from the prompt. */
	applied: string[];
	/** Concise one-line summary for CLI / MCP / UI display. */
	summary: string;
}

interface ColorTheme {
	keywords: string[];
	label: string;
	primary: string;
	secondary: string;
	accent: string;
	emissive?: string;
}

const COLOR_THEMES: ColorTheme[] = [
	{
		keywords: ['cyberpunk', 'neon', 'synthwave', 'sci-fi', 'scifi', 'futuristic'],
		label: 'cyberpunk neon palette',
		primary: '#1f2937',
		secondary: '#334155',
		accent: '#06b6d4',
		emissive: '#22d3ee'
	},
	{
		keywords: ['gold', 'golden', 'royal', 'gilded', 'brass'],
		label: 'gilded gold palette',
		primary: '#d97706',
		secondary: '#f59e0b',
		accent: '#fef3c7'
	},
	{
		keywords: ['emerald', 'jade', 'forest', 'toxic', 'slime', 'green'],
		label: 'emerald palette',
		primary: '#15803d',
		secondary: '#166534',
		accent: '#4ade80'
	},
	{
		keywords: ['crimson', 'ruby', 'blood', 'lava', 'fire', 'red'],
		label: 'crimson palette',
		primary: '#b91c1c',
		secondary: '#7f1d1d',
		accent: '#fb923c'
	},
	{
		keywords: ['cobalt', 'sapphire', 'ice', 'frost', 'frozen', 'ocean', 'blue'],
		label: 'cobalt ice palette',
		primary: '#1d4ed8',
		secondary: '#1e3a8a',
		accent: '#38bdf8'
	},
	{
		keywords: ['obsidian', 'stealth', 'shadow', 'noir', 'black', 'dark'],
		label: 'obsidian stealth palette',
		primary: '#18181b',
		secondary: '#27272a',
		accent: '#a1a1aa'
	},
	{
		keywords: ['arcane', 'magic', 'violet', 'purple', 'amethyst', 'mystic'],
		label: 'arcane violet palette',
		primary: '#6d28d9',
		secondary: '#4c1d95',
		accent: '#c084fc',
		emissive: '#a855f7'
	},
	{
		keywords: ['ivory', 'marble', 'pearl', 'white', 'snow', 'clean'],
		label: 'ivory porcelain palette',
		primary: '#f1f5f9',
		secondary: '#cbd5e1',
		accent: '#3b82f6'
	}
];

const TEMPLATE_SYNONYMS: Array<{ id: string; words: string[] }> = [
	{ id: 'chronograph_watch', words: ['watch', 'chronograph', 'timepiece', 'wristwatch', 'rolex', 'horology'] },
	{ id: 'vintage_camera', words: ['camera', 'rangefinder', 'dslr', 'mirrorless', 'leica', 'lens'] },
	{ id: 'crystal_decanter', words: ['decanter', 'perfume', 'parfum', 'flakon', 'whiskey', 'bourbon', 'carafe'] },
	{ id: 'tactical_helmet', words: ['helmet', 'pilot helmet', 'tactical helmet', 'spartan', 'visor helmet'] },
	{ id: 'jade_guardian', words: ['jade', 'statue', 'sculpture', 'figurine', 'totem', 'foo dog'] },
	{ id: 'studio_headphones', words: ['headphones', 'headset', 'earphones', 'audiophile'] },
	{ id: 'knight', words: ['knight', 'paladin', 'warrior', 'armor', 'armour', 'medieval', 'crusader'] },
	{ id: 'robot', words: ['robot', 'mech', 'mecha', 'android', 'droid', 'cyborg', 'bot', 'automaton'] },
	{ id: 'wizard', words: ['wizard', 'mage', 'sorcerer', 'witch', 'warlock', 'necromancer'] },
	{ id: 'dragon', words: ['dragon', 'wyvern', 'drake', 'serpent', 'monster', 'boss'] },
	{ id: 'potion', words: ['potion', 'bottle', 'flask', 'elixir', 'vial', 'perfume'] },
	{ id: 'crystal', words: ['crystal', 'gem', 'diamond', 'shard', 'mineral', 'jewel'] },
	{ id: 'sword', words: ['sword', 'blade', 'katana', 'dagger', 'claymore'] },
	{ id: 'shield', words: ['shield', 'buckler', 'aegis'] },
	{ id: 'chest', words: ['chest', 'treasure', 'lootbox', 'crate', 'trunk'] },
	{ id: 'barrel', words: ['barrel', 'keg', 'cask', 'drum'] },
	{ id: 'house', words: ['house', 'cottage', 'cabin', 'home', 'tavern', 'hut'] },
	{ id: 'tower', words: ['tower', 'keep', 'turret', 'watchtower', 'castle', 'lighthouse'] },
	{ id: 'truck', words: ['truck', 'lorry', 'pickup', 'van', 'hauler'] },
	{ id: 'car', words: ['car', 'sedan', 'coupe', 'sportscar', 'sports car', 'racecar', 'vehicle'] },
	{ id: 'rocket', words: ['rocket', 'spaceship', 'starship', 'shuttle', 'spacecraft'] },
	{ id: 'boat', words: ['boat', 'ship', 'yacht', 'kayak', 'vessel'] },
	{ id: 'cat', words: ['cat', 'kitten', 'feline', 'panther', 'tiger', 'lion'] },
	{ id: 'quadruped', words: ['dog', 'wolf', 'hound', 'fox', 'horse', 'bear', 'quadruped', 'animal', 'beast'] },
	{ id: 'bird', words: ['bird', 'eagle', 'owl', 'crow', 'hawk', 'raven', 'phoenix'] },
	{ id: 'penguin', words: ['penguin'] },
	{ id: 'chicken', words: ['chicken', 'rooster', 'hen', 'duck'] },
	{ id: 'fish', words: ['fish', 'shark', 'whale', 'koi', 'dolphin'] },
	{ id: 'frog', words: ['frog', 'toad'] },
	{ id: 'teddy', words: ['teddy', 'plush', 'plushie', 'toy', 'mascot'] },
	{ id: 'ghost', words: ['ghost', 'spirit', 'phantom', 'wraith'] },
	{ id: 'slime', words: ['slime', 'blob', 'jelly', 'ooze'] },
	{ id: 'snowman', words: ['snowman', 'frosty'] },
	{ id: 'tree', words: ['tree', 'oak', 'forest'] },
	{ id: 'pine', words: ['pine', 'fir', 'spruce', 'evergreen'] },
	{ id: 'mushroom', words: ['mushroom', 'toadstool', 'fungi'] },
	{ id: 'cactus', words: ['cactus', 'succulent'] },
	{ id: 'rock', words: ['rock', 'boulder', 'stone', 'cliff'] },
	{ id: 'lantern', words: ['lantern', 'lamp'] },
	{ id: 'lamppost', words: ['lamppost', 'streetlight'] },
	{ id: 'torch', words: ['torch', 'brazier'] },
	{ id: 'campfire', words: ['campfire', 'bonfire', 'firepit'] },
	{ id: 'cup', words: ['cup', 'mug', 'goblet', 'chalice', 'vase', 'glassware', 'glass'] },
	{ id: 'chair', words: ['chair', 'throne', 'stool', 'seat'] },
	{ id: 'table', words: ['table', 'desk', 'bench', 'altar'] },
	{ id: 'tent', words: ['tent', 'camp', 'pavilion'] },
	{ id: 'well', words: ['well', 'fountain'] },
	{ id: 'flagpole', words: ['flagpole', 'flag', 'banner', 'standard'] },
	{ id: 'signpost', words: ['signpost', 'sign'] },
	{ id: 'meadow', words: ['meadow', 'field', 'clearing'] },
	{ id: 'biped', words: ['character', 'hero', 'human', 'person', 'avatar', 'biped', 'goblin', 'elf', 'orc', 'pirate', 'astronaut'] }
];

function hasAny(text: string, words: string[]): boolean {
	return words.some((w) => {
		const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(text);
	});
}

function makeTitle(prompt: string, fallback: string): string {
	const cleaned = prompt
		.replace(/[^\w\s-]/g, ' ')
		.trim()
		.split(/\s+/)
		.slice(0, 5)
		.join(' ');
	if (!cleaned) return fallback;
	return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function buildMacroScene(kind: MacroKind, params: Record<string, unknown>, name: string): Scene {
	const expanded = expandMacro(kind, kind, params);
	const parsed = parseScene({
		format: 'clayform/1',
		name,
		palette: expanded.palette,
		settings: { resolution: 52, skinning: 'smooth', uvMode: 'conformal' },
		parts: expanded.parts
	});
	if (!parsed.ok) throw new Error(`quickCreate macro validation failed: ${parsed.error}`);
	return parsed.scene;
}

function selectBase(prompt: string, customName?: string): { scene: Scene; base: string } {
	const lower = prompt.toLowerCase();

	// 1. Check explicit macro intents first (SaaS 3D icon, biome tile, modular wall, multi-floor building, axe/hammer/staff)
	if (hasAny(lower, ['saas icon', '3d icon', 'app icon', 'ui icon', 'badge icon', 'logo icon']) || (hasAny(lower, ['icon']) && hasAny(lower, ['lightning', 'shield', 'spark', 'analytics', 'card', 'saas', 'ui']))) {
		const glyph = hasAny(lower, ['shield', 'security'])
			? 'shield'
			: hasAny(lower, ['spark', 'ai', 'star'])
				? 'spark'
				: hasAny(lower, ['analytics', 'chart', 'bar'])
					? 'analytics'
					: hasAny(lower, ['card', 'wallet', 'pay'])
						? 'card'
						: 'lightning';
		return {
			scene: buildMacroScene('ui_3d_icon', { glyph }, customName ?? makeTitle(prompt, `3D ${glyph} Icon`)),
			base: `macro:ui_3d_icon(${glyph})`
		};
	}

	if (hasAny(lower, ['biome', 'tile', 'terrain tile', 'island', 'diorama'])) {
		const theme = hasAny(lower, ['volcanic', 'lava', 'magma'])
			? 'volcanic'
			: hasAny(lower, ['desert', 'sand', 'arid'])
				? 'desert'
				: hasAny(lower, ['snow', 'winter', 'arctic', 'ice'])
					? 'snow'
					: 'forest';
		return {
			scene: buildMacroScene('biome_tile', { theme }, customName ?? makeTitle(prompt, `${theme} Biome Tile`)),
			base: `macro:biome_tile(${theme})`
		};
	}

	if (hasAny(lower, ['modular wall', 'castle wall', 'dungeon wall', 'fortress wall'])) {
		return {
			scene: buildMacroScene('modular_wall', { doorway: hasAny(lower, ['door', 'arch', 'gate']) }, customName ?? makeTitle(prompt, 'Modular Wall')),
			base: 'macro:modular_wall'
		};
	}

	if (hasAny(lower, ['axe', 'battleaxe', 'hammer', 'warhammer', 'staff', 'wand'])) {
		const style = hasAny(lower, ['axe', 'battleaxe']) ? 'axe' : hasAny(lower, ['hammer', 'warhammer']) ? 'hammer' : 'staff';
		return {
			scene: buildMacroScene('weapon', { style }, customName ?? makeTitle(prompt, `Stylized ${style}`)),
			base: `macro:weapon(${style})`
		};
	}

	if (hasAny(lower, ['skyscraper', 'apartment', 'pagoda', 'building', 'office'])) {
		const roof = hasAny(lower, ['pagoda']) ? 'pagoda' : hasAny(lower, ['flat', 'modern', 'office', 'skyscraper']) ? 'flat' : 'gable';
		const floors = hasAny(lower, ['skyscraper', 'tall']) ? 4 : hasAny(lower, ['pagoda']) ? 3 : 2;
		return {
			scene: buildMacroScene('building', { floors, roof }, customName ?? makeTitle(prompt, 'Stylized Building')),
			base: `macro:building(${floors}F,${roof})`
		};
	}

	// 2. Prioritized synonym & studio masterpiece match across all 53 templates
	for (const entry of TEMPLATE_SYNONYMS) {
		if (hasAny(lower, entry.words)) {
			const tpl = getTemplate(entry.id);
			if (tpl) {
				const clone = structuredClone(tpl.scene);
				clone.name = customName ?? makeTitle(prompt, tpl.title);
				return { scene: clone, base: `template:${tpl.id}` };
			}
		}
	}

	// 3. Direct template ID match (longest IDs first so compound names win over short substrings)
	for (const tpl of [...TEMPLATES].sort((a, b) => b.id.length - a.id.length)) {
		if (hasAny(lower, [tpl.id, tpl.id.replace(/_/g, ' ')])) {
			const clone = structuredClone(tpl.scene);
			clone.name = customName ?? makeTitle(prompt, tpl.title);
			return { scene: clone, base: `template:${tpl.id}` };
		}
	}

	// 4. Sensible default: knight for hero/generic prompts, cup/potion if "glass" alone
	const fallbackId = hasAny(lower, ['glass', 'transparent', 'refractive', 'liquid']) ? 'potion' : 'knight';
	const fallback = getTemplate(fallbackId)!;
	const clone = structuredClone(fallback.scene);
	clone.name = customName ?? makeTitle(prompt, fallback.title);
	return { scene: clone, base: `template:${fallbackId}` };
}

function patchPartMaterial(part: Part, patch: Partial<Material>): void {
	part.material = { ...(part.material ?? {}), ...patch };
}

/**
 * Create a complete, validated `clayform/1` scene from a single natural-language prompt.
 * Runs 100% deterministically on CPU with zero external API calls.
 */
export function quickCreate(prompt: string, opts: QuickCreateOptions = {}): QuickCreateResult {
	const text = (prompt || '').trim() || 'weathered medieval knight with studio lighting';
	const lower = text.toLowerCase();
	const { scene, base } = selectBase(text, opts.name);
	const applied: string[] = [];

	// Always enable v0.18 conformal UVs + smooth skinning for high quality
	scene.settings = {
		...(scene.settings ?? {}),
		skinning: 'smooth',
		uvMode: 'conformal',
		...(opts.resolution ? { resolution: opts.resolution } : {})
	};

	// 1. Color palette theme
	const theme = COLOR_THEMES.find((t) => hasAny(lower, t.keywords));
	if (theme) {
		const keys = Object.keys(scene.palette ?? {});
		if (keys.length > 0) {
			const pal = { ...(scene.palette ?? {}) };
			keys.forEach((k, idx) => {
				if (/eye|glow|visor|core|gem|accent|light/i.test(k)) {
					pal[k] = theme.accent;
				} else if (idx === 0) {
					pal[k] = theme.primary;
				} else if (idx === 1) {
					pal[k] = theme.secondary;
				}
			});
			scene.palette = pal;
		} else if (scene.parts[0]) {
			patchPartMaterial(scene.parts[0], { color: theme.primary });
		}
		if (theme.emissive) {
			const glowPart = scene.parts.find((p) => /visor|eye|light|core|gem|flame|crystal/i.test(p.id));
			if (glowPart) {
				patchPartMaterial(glowPart, { color: theme.emissive, emissive: theme.emissive, emissiveStrength: 2.2 });
			}
		}
		applied.push(theme.label);
	}

	// 2. Physical PBR material presets (KHR_materials_*)
	const primaryParts = scene.parts.filter((p) => !p.op || p.op === 'add');
	const heroPart =
		primaryParts.find((p) => /bottle|body|torso|chassis|hull|blade|gem|crystal|cup|visor/i.test(p.id)) ??
		primaryParts[0];

	if (hasAny(lower, ['glass', 'crystal', 'transparent', 'refractive', 'translucent'])) {
		const isCrystal = hasAny(lower, ['crystal', 'diamond', 'gem']);
		const glassTarget =
			primaryParts.find((p) => /bottle|visor|window|windshield|crystal|gem|cup|lantern/i.test(p.id)) ?? heroPart;
		if (glassTarget) {
			patchPartMaterial(glassTarget, {
				preset: { kind: isCrystal ? 'crystal_gem' : 'glass' },
				roughness: 0.04,
				transmission: 0.92,
				ior: isCrystal ? 2.1 : 1.52,
				thickness: 0.14,
				attenuationColor: theme?.accent ?? '#38bdf8',
				clearcoat: 0.65,
				clearcoatRoughness: 0.04
			});
			applied.push(isCrystal ? 'refractive crystal PBR (IOR 2.1)' : 'refractive glass PBR (IOR 1.52)');
		}
	} else if (hasAny(lower, ['chrome', 'mirror', 'polished metal', 'metallic', 'steel'])) {
		if (heroPart) {
			patchPartMaterial(heroPart, {
				preset: { kind: 'chrome' },
				metalness: 0.98,
				roughness: 0.08,
				clearcoat: 0.3
			});
			applied.push('chrome metallic PBR');
		}
	} else if (hasAny(lower, ['car paint', 'glossy', 'lacquer', 'clearcoat', 'ceramic', 'porcelain'])) {
		const isCeramic = hasAny(lower, ['ceramic', 'porcelain']);
		if (heroPart) {
			patchPartMaterial(heroPart, {
				preset: { kind: isCeramic ? 'ceramic' : 'car_paint' },
				clearcoat: 1.0,
				clearcoatRoughness: 0.05
			});
			applied.push(isCeramic ? 'glazed ceramic clearcoat' : 'automotive clearcoat PBR');
		}
	} else if (hasAny(lower, ['velvet', 'cloth', 'fabric', 'plush'])) {
		if (heroPart) {
			patchPartMaterial(heroPart, {
				preset: { kind: 'velvet' },
				sheen: 0.85,
				sheenColor: theme?.accent ?? '#e2e8f0'
			});
			applied.push('velvet sheen PBR');
		}
	}

	if (hasAny(lower, ['iridescent', 'holographic', 'rainbow', 'opal', 'pearl'])) {
		if (heroPart) {
			patchPartMaterial(heroPart, { iridescence: 0.85 });
			applied.push('thin-film iridescence');
		}
	}

	// 3. Hard-surface CAD chamfers & sharp creases
	if (hasAny(lower, ['cad', 'chamfer', 'bevel', 'hard-surface', 'mech', 'mecha', 'sci-fi', 'cyberpunk', 'robot', 'armored'])) {
		if (heroPart) {
			heroPart.chamfer = heroPart.chamfer ?? 0.014;
			heroPart.edges = 'sharp';
			heroPart.creaseAngle = 35;
			applied.push('45° CAD chamfer & sharp creases');
		}
	}

	// 4. Procedural SDF curvature weathering (edge-wear, cavity dirt, moss)
	const wantsWeathering = hasAny(lower, ['weathered', 'worn', 'rusty', 'aged', 'battle', 'gritty', 'ancient', 'damaged']);
	const wantsMoss = hasAny(lower, ['moss', 'mossy', 'overgrown', 'ruined', 'forest']);
	if ((wantsWeathering || wantsMoss) && heroPart) {
		patchPartMaterial(heroPart, {
			weathering: {
				edgeWear: wantsWeathering ? 0.72 : 0.25,
				wearColor: '#e2e8f0',
				cavityDirt: wantsWeathering ? 0.58 : 0.35,
				dirtColor: '#292524',
				moss: wantsMoss ? 0.65 : 0.1
			}
		});
		applied.push(wantsMoss ? 'SDF curvature edge-wear + moss' : 'SDF curvature edge-wear + cavity dirt');
	}

	// 5. Procedural 3D fur / hair cards
	if (hasAny(lower, ['fur', 'furry', 'fluffy', 'hairy', 'shaggy', 'mane', 'woolly']) && heroPart) {
		heroPart.fur = {
			count: 72,
			length: 0.065,
			width: 0.016,
			gravity: 0.32,
			curl: 0.22,
			where: 'up'
		};
		applied.push('3D skinned fur cards');
	}

	// 6. Colliding cloth cape (only on characters that have a torso/body part and no existing cape)
	if (hasAny(lower, ['cape', 'cloak', 'mantle'])) {
		const torso = scene.parts.find((p) => p.role === 'body' || p.id === 'torso' || p.id === 'body');
		if (torso && !scene.parts.some((p) => p.id === 'quick_cape')) {
			const capeOp = applyOps(scene, [
				{
					op: 'add_part',
					part: {
						id: 'quick_cape',
						separate: true,
						parent: torso.id,
						shape: { type: 'sheet', size: [0.34, 0.52], thickness: 0.016, bend: 14 },
						attach: { to: torso.id, side: 'back', offset: [0, 0.28], embed: 0.02 },
						cloth: { pin: 'top', amplitude: 0.055, wind: 4, collide: true, gravity: 0.18 },
						material: {
							color: theme?.primary ?? '#991b1b',
							preset: { kind: 'velvet' },
							sheen: 0.75,
							sheenColor: theme?.accent ?? '#fca5a5'
						}
					}
				}
			]);
			if (capeOp.ok) {
				scene.parts = capeOp.scene.parts;
				applied.push('SDF body-collision cloth cape');
			}
		}
	}

	// 7. Punctual studio lighting & hero camera
	const isNeon = hasAny(lower, ['cyberpunk', 'neon', 'synthwave', 'night']);
	const isSunset = hasAny(lower, ['sunset', 'warm', 'golden', 'lava', 'volcanic']);
	const wantsLights = hasAny(lower, ['studio', 'lighting', 'cinematic', 'dramatic', 'neon', 'sunset', 'glass', 'crystal', 'showcase']) || applied.length > 0;
	if (wantsLights && (!scene.lights || scene.lights.length === 0)) {
		const lights: SceneLight[] = isNeon
			? [
					{ id: 'cyan_key', type: 'spot', color: '#22eeff', intensity: 8.5, position: [2.4, 3.0, 2.2], target: [0, 0.7, 0], innerConeAngle: 18, outerConeAngle: 42 },
					{ id: 'magenta_rim', type: 'spot', color: '#ff33aa', intensity: 8.0, position: [-2.4, 2.5, -2.0], target: [0, 0.7, 0], innerConeAngle: 18, outerConeAngle: 44 }
				]
			: isSunset
				? [
						{ id: 'warm_key', type: 'directional', color: '#ffd2a6', intensity: 3.2, position: [2.8, 3.4, 2.2], target: [0, 0.7, 0] },
						{ id: 'cool_rim', type: 'directional', color: '#7dd3fc', intensity: 1.5, position: [-2.4, 2.4, -2.6], target: [0, 0.7, 0] }
					]
				: [
						{ id: 'studio_key', type: 'directional', color: '#fff8ef', intensity: 3.2, position: [2.6, 4.0, 2.6], target: [0, 0.7, 0] },
						{ id: 'studio_rim', type: 'spot', color: '#cfe3ff', intensity: 5.5, position: [-1.2, 3.0, -2.4], target: [0, 0.7, 0], innerConeAngle: 18, outerConeAngle: 40 }
					];
		const cameras: SceneCamera[] = [
			{ id: 'hero_cam', type: 'perspective', position: [1.65, 1.15, 2.15], target: [0, 0.65, 0], fov: 36 }
		];
		scene.lights = lights;
		scene.cameras = cameras;
		applied.push(isNeon ? 'cyber-neon punctual lights + camera' : 'studio punctual lights + hero camera');
	}

	const parsed = parseScene(scene);
	if (!parsed.ok) throw new Error(`quickCreate scene validation failed: ${parsed.error}`);
	const validated = parsed.scene;
	const summary = `Created "${validated.name}" from ${base}${applied.length ? ` with ${applied.join(', ')}` : ''}.`;
	return { scene: validated, base, applied, summary };
}
