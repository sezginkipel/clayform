/**
 * Multi-Variant Asset & Tier Generator (`generateVariants`).
 *
 * Game developers and 3D web builders constantly ask AI agents for cohesive
 * variations of a base model: enemy ranks, loot/chest rarities (Common, Frost,
 * Ember, Arcane, Royal, Obsidian), team colors, or A/B landing-page themes.
 *
 * `generateVariants` deterministically derives N critic-clean `clayform/1`
 * variants with accessible high-contrast palettes, proportional scale/glow
 * accents, a labeled side-by-side contact sheet PNG, a structured game/web
 * `manifest` (`variants.json`), and optional 1-draw-call shared texture atlas
 * export via `exportKit`.
 *
 * Pure isomorphic TypeScript — zero `node:*` imports, runs in Node, browsers,
 * and edge workers.
 */

import { buildScene, type Build } from './core/build.js';
import { applyOps } from './core/ops.js';
import type { Scene } from './core/schema.js';
import { critique, extractFixes, type Report } from './critic/critics.js';
import { exportGlb } from './export/gltf.js';
import { exportKit, type KitResult } from './export/kit.js';
import { drawText } from './render/font.js';
import { encodePng } from './render/png.js';
import { renderTiles } from './render/views.js';

export type VariantThemeId =
	| 'common'
	| 'frost'
	| 'ember'
	| 'arcane'
	| 'emerald'
	| 'royal'
	| 'obsidian'
	| 'cyber';

export interface VariantThemeSpec {
	id: VariantThemeId;
	title: string;
	tier: number;
	primary: string;
	secondary: string;
	accent: string;
	trim: string;
	emissive?: string;
	scale: number;
}

export const VARIANT_THEMES: Record<VariantThemeId, VariantThemeSpec> = {
	common: {
		id: 'common',
		title: 'Ironclad Common',
		tier: 1,
		primary: '#64748b',
		secondary: '#334155',
		accent: '#cbd5e1',
		trim: '#94a3b8',
		scale: 1.0
	},
	frost: {
		id: 'frost',
		title: 'Glacial Frost',
		tier: 2,
		primary: '#2563eb',
		secondary: '#1e3a8a',
		accent: '#bae6fd',
		trim: '#e2e8f0',
		emissive: '#38bdf8',
		scale: 1.02
	},
	ember: {
		id: 'ember',
		title: 'Volcanic Ember',
		tier: 3,
		primary: '#dc2626',
		secondary: '#451a03',
		accent: '#fbbf24',
		trim: '#78350f',
		emissive: '#f97316',
		scale: 1.04
	},
	arcane: {
		id: 'arcane',
		title: 'Arcane Mythic',
		tier: 4,
		primary: '#7c3aed',
		secondary: '#2e1065',
		accent: '#f0abfc',
		trim: '#cbd5e1',
		emissive: '#c084fc',
		scale: 1.06
	},
	emerald: {
		id: 'emerald',
		title: 'Verdant Ranger',
		tier: 2,
		primary: '#15803d',
		secondary: '#14532d',
		accent: '#fde047',
		trim: '#78350f',
		scale: 1.0
	},
	royal: {
		id: 'royal',
		title: 'Gilded Royal',
		tier: 5,
		primary: '#1d4ed8',
		secondary: '#172554',
		accent: '#f59e0b',
		trim: '#fef3c7',
		emissive: '#fbbf24',
		scale: 1.08
	},
	obsidian: {
		id: 'obsidian',
		title: 'Obsidian Elite',
		tier: 4,
		primary: '#27272a',
		secondary: '#09090b',
		accent: '#ef4444',
		trim: '#a1a1aa',
		emissive: '#ef4444',
		scale: 1.05
	},
	cyber: {
		id: 'cyber',
		title: 'Neon Cyber',
		tier: 3,
		primary: '#0f172a',
		secondary: '#1e293b',
		accent: '#22d3ee',
		trim: '#94a3b8',
		emissive: '#06b6d4',
		scale: 1.03
	}
};

export const DEFAULT_VARIANT_ORDER: VariantThemeId[] = [
	'common',
	'frost',
	'ember',
	'arcane',
	'royal',
	'emerald',
	'obsidian',
	'cyber'
];

export interface VariantOptions {
	/** Number of variants to generate when `themes` is omitted (2..8, default 4). */
	count?: number;
	/** Explicit theme IDs to generate (overrides `count`). */
	themes?: VariantThemeId[];
	/** SDF build resolution per variant (default 56 for fast batch generation). */
	resolution?: number;
	/** Tile size in pixels for the side-by-side contact sheet PNG (default 240). */
	tileSize?: number;
	/** Render the side-by-side PNG contact sheet (default true; set false for instant in-browser theme preview). */
	renderSheet?: boolean;
	/** Optional shared texture atlas size (e.g. 1024) to also pack all variants into a 1-draw-call kit (`exportKit`). */
	sharedAtlasSize?: number;
	/** Base filename stem (default slugified scene name). */
	slug?: string;
}

export interface VariantItem {
	id: string;
	theme: VariantThemeId;
	title: string;
	tier: number;
	glbFilename: string;
	sceneFilename: string;
	scene: Scene;
	glb: Uint8Array;
	triangles: number;
	sockets: string[];
	clips: string[];
	palette: Record<string, string>;
	report: Report;
}

export interface VariantManifestEntry {
	id: string;
	theme: VariantThemeId;
	title: string;
	tier: number;
	scale: number;
	glb: string;
	scene: string;
	triangles: number;
	sockets: string[];
	clips: string[];
	palette: Record<string, string>;
}

export interface VariantBatchResult {
	baseName: string;
	slug: string;
	variants: VariantItem[];
	manifest: {
		generator: string;
		baseScene: string;
		sharedAtlas?: string;
		variants: VariantManifestEntry[];
	};
	contactSheetPng: Uint8Array;
	contactSheetWidth: number;
	contactSheetHeight: number;
	kit?: KitResult;
}

function toSlug(s: string): string {
	return (
		s
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '_')
			.replace(/^_+|_+$/g, '') || 'asset'
	);
}

function hexLuminance(hex: string): number {
	const h = hex.replace('#', '');
	if (h.length !== 6) return 0.5;
	const r = parseInt(h.slice(0, 2), 16) / 255;
	const g = parseInt(h.slice(2, 4), 16) / 255;
	const b = parseInt(h.slice(4, 6), 16) / 255;
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function applyThemeToScene(base: Scene, spec: VariantThemeSpec, slug: string): Scene {
	const clone: Scene = JSON.parse(JSON.stringify(base));
	clone.name = `${base.name} (${spec.title})`;

	// Remap named palette entries by semantic role / luminance rank so skin/eyes stay readable
	const nextPalette: Record<string, string> = { ...(clone.palette ?? {}) };
	const palKeys = Object.keys(nextPalette);
	if (palKeys.length > 0) {
		for (let i = 0; i < palKeys.length; i++) {
			const k = palKeys[i];
			const kl = k.toLowerCase();
			if (kl.includes('eye') || kl.includes('pupil')) {
				nextPalette[k] = spec.emissive ?? '#111827';
			} else if (kl.includes('skin') || kl.includes('face')) {
				// Keep organic skin distinct from armor/cloth
				continue;
			} else if (kl.includes('gold') || kl.includes('accent') || kl.includes('gem') || kl.includes('glow') || kl.includes('visor')) {
				nextPalette[k] = spec.accent;
			} else if (kl.includes('dark') || kl.includes('boot') || kl.includes('pants') || kl.includes('handle') || kl.includes('wood')) {
				nextPalette[k] = spec.secondary;
			} else if (kl.includes('trim') || kl.includes('blade') || kl.includes('steel') || kl.includes('metal')) {
				nextPalette[k] = spec.trim;
			} else {
				nextPalette[k] = i % 2 === 0 ? spec.primary : spec.secondary;
			}
		}
		clone.palette = nextPalette;
	} else {
		clone.palette = {
			primary: spec.primary,
			secondary: spec.secondary,
			accent: spec.accent,
			trim: spec.trim
		};
	}

	// Also remap parts that used inline hex colors directly
	const addParts = clone.parts.filter((p) => p.op === undefined || p.op === 'add');
	addParts.forEach((p, idx) => {
		const idLow = p.id.toLowerCase();
		const col = p.material?.color;
		if (col && col.startsWith('#')) {
			const lum = hexLuminance(col);
			let mapped = spec.primary;
			if (idLow.includes('eye') || idLow.includes('visor') || idLow.includes('gem') || idLow.includes('core') || idLow.includes('crystal')) {
				mapped = spec.accent;
			} else if (lum < 0.22) {
				mapped = spec.secondary;
			} else if (lum > 0.72) {
				mapped = spec.accent;
			} else {
				mapped = idx % 3 === 0 ? spec.primary : idx % 3 === 1 ? spec.secondary : spec.trim;
			}
			p.material = { ...(p.material ?? {}), color: mapped };
		}
		if (
			spec.emissive &&
			(idLow.includes('visor') || idLow.includes('gem') || idLow.includes('rune') || idLow.includes('core') || idLow.includes('crystal') || p.material?.emissive)
		) {
			p.material = {
				...(p.material ?? {}),
				emissive: spec.emissive,
				emissiveStrength: Math.max(p.material?.emissiveStrength ?? 1.4, 1.5)
			};
		}
		// Subtle root scale progression for higher rarity tiers on unattached root parts
		if (!p.attach && idx === 0 && spec.scale !== 1.0) {
			const cur = p.scale;
			if (typeof cur === 'number') p.scale = +(cur * spec.scale).toFixed(3);
			else if (Array.isArray(cur)) p.scale = [+(cur[0] * spec.scale).toFixed(3), +(cur[1] * spec.scale).toFixed(3), +(cur[2] * spec.scale).toFixed(3)];
		}
	});

	void slug;
	return clone;
}

export function generateVariants(baseScene: Scene, opts: VariantOptions = {}): VariantBatchResult {
	const chosenIds: VariantThemeId[] =
		opts.themes && opts.themes.length > 0
			? opts.themes
			: DEFAULT_VARIANT_ORDER.slice(0, Math.max(2, Math.min(8, opts.count ?? 4)));
	const res = Math.max(28, Math.min(112, opts.resolution ?? 56));
	const tileSize = Math.max(128, Math.min(512, opts.tileSize ?? 240));
	const slug = opts.slug ? toSlug(opts.slug) : toSlug(baseScene.name || 'model');

	const builds: { name: string; build: Build }[] = [];
	const variants: VariantItem[] = [];

	for (const themeId of chosenIds) {
		const spec = VARIANT_THEMES[themeId] ?? VARIANT_THEMES.common;
		let vScene = applyThemeToScene(baseScene, spec, slug);
		let built = buildScene(vScene, { resolution: res });
		let report = critique(built);
		const fixes = extractFixes(report);
		if (fixes.length > 0) {
			const fixed = applyOps(vScene, fixes);
			if (fixed.ok) {
				vScene = fixed.scene;
				built = buildScene(vScene, { resolution: res });
				report = critique(built);
			}
		}

		const varId = `${slug}_${themeId}`;
		const glbFilename = `${varId}.glb`;
		const sceneFilename = `${varId}.clay.json`;
		const glb = exportGlb(built, { collision: 'parts', naming: 'godot' }).glb;
		const sockets = vScene.parts
			.filter((p) => p.socket)
			.flatMap((p) => (p.mirror ? [`SOCKET_${p.socket}`, `SOCKET_${p.socket}_l`] : [`SOCKET_${p.socket}`]));
		const clips = (vScene.clips ?? []).map((c) => c.id);

		builds.push({ name: varId, build: built });
		variants.push({
			id: varId,
			theme: themeId,
			title: spec.title,
			tier: spec.tier,
			glbFilename,
			sceneFilename,
			scene: vScene,
			glb,
			triangles: built.stats.triangles,
			sockets,
			clips,
			palette: vScene.palette ?? {},
			report
		});
	}

	// Render side-by-side contact sheet PNG with clean header labels
	const cols = Math.min(4, variants.length);
	const rows = Math.ceil(variants.length / cols);
	const headerH = 26;
	const sheetW = opts.renderSheet === false ? 0 : cols * tileSize;
	const sheetH = opts.renderSheet === false ? 0 : rows * (tileSize + headerH);
	let contactSheetPng: Uint8Array = new Uint8Array(0);

	if (opts.renderSheet !== false) {
		const pixels = new Uint8Array(sheetW * sheetH * 4).fill(249);
		for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;

		variants.forEach((v, idx) => {
			const b = builds[idx].build;
			const tile = renderTiles(b, { views: ['three_quarter'], size: tileSize }).tiles[0];
			const col = idx % cols;
			const row = Math.floor(idx / cols);
			const ox = col * tileSize;
			const oy = row * (tileSize + headerH);

			// Header bar
			for (let y = 0; y < headerH; y++) {
				for (let x = 0; x < tileSize; x++) {
					const p = ((oy + y) * sheetW + (ox + x)) * 4;
					const border = y === headerH - 1 || x === tileSize - 1;
					pixels[p] = border ? 220 : 241;
					pixels[p + 1] = border ? 224 : 245;
					pixels[p + 2] = border ? 230 : 249;
					pixels[p + 3] = 255;
				}
			}
			const label = `T${v.tier} ${v.theme.toUpperCase()}`;
			drawText(pixels, sheetW, sheetH, ox + 8, oy + 7, label, [28, 63, 148], 1);

			for (let y = 0; y < tileSize; y++) {
				const srcStart = y * tileSize * 4;
				const dstStart = ((oy + headerH + y) * sheetW + ox) * 4;
				pixels.set(tile.data.subarray(srcStart, srcStart + tileSize * 4), dstStart);
			}
		});

		contactSheetPng = encodePng(pixels, sheetW, sheetH);
	}

	const kit =
		opts.sharedAtlasSize && opts.sharedAtlasSize >= 128
			? exportKit(builds, { atlas: opts.sharedAtlasSize, collision: 'parts', naming: 'godot' })
			: undefined;

	const manifest = {
		generator: 'clayform/variants-1',
		baseScene: baseScene.name,
		...(kit ? { sharedAtlas: 'atlas.png' } : {}),
		variants: variants.map((v) => ({
			id: v.id,
			theme: v.theme,
			title: v.title,
			tier: v.tier,
			scale: VARIANT_THEMES[v.theme]?.scale ?? 1.0,
			glb: v.glbFilename,
			scene: v.sceneFilename,
			triangles: v.triangles,
			sockets: v.sockets,
			clips: v.clips,
			palette: v.palette
		}))
	};

	return {
		baseName: baseScene.name,
		slug,
		variants,
		manifest,
		contactSheetPng,
		contactSheetWidth: sheetW,
		contactSheetHeight: sheetH,
		kit
	};
}
