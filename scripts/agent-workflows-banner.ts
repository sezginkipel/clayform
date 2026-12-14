/**
 * Renders the 4-panel Agent × Game Dev × 3D Web workflow banner (`docs/agent-workflows.png`)
 * showing Clayform's real differentiators:
 *   1. AGENT VISION (`mode: "parts"` color-coded part IDs — no blind coordinates)
 *   2. GAME READY (`knight` rigged + action pose + Godot/Unity prefab + sockets)
 *   3. 1-CALL VARIANTS (`generateVariants` 4-tier loot chests in 2×2 subgrid)
 *   4. 3D WEB & BIOMES (3D SaaS web hero icon + forest biome tile)
 *
 * Run: npx tsx scripts/agent-workflows-banner.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildScene } from '../src/core/build.js';
import { quickCreate } from '../src/quick.js';
import { renderBeauty } from '../src/render/beauty.js';
import { drawText } from '../src/render/font.js';
import { encodePng } from '../src/render/png.js';
import { decodePng } from '../src/render/pngdecode.js';
import { renderTiles } from '../src/render/views.js';
import { getTemplate } from '../src/templates/index.js';
import { generateVariants } from '../src/variants.js';

const TILE = 328;
const GAP = 16;
const PAD = 20;
const TOP_H = 44;
const CARD_FOOTER = 46;
const W = PAD * 2 + TILE * 4 + GAP * 3; // 1400
const H = TOP_H + TILE + CARD_FOOTER + PAD; // 438
const buf = new Uint8Array(W * H * 4);

function fillRect(x0: number, y0: number, w: number, h: number, rgb: [number, number, number]) {
	for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++) {
		for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) {
			const o = (y * W + x) * 4;
			buf[o] = rgb[0];
			buf[o + 1] = rgb[1];
			buf[o + 2] = rgb[2];
			buf[o + 3] = 255;
		}
	}
}

function blitRgba(src: Uint8Array, sw: number, sh: number, dx: number, dy: number) {
	for (let y = 0; y < sh; y++) {
		if (dy + y < 0 || dy + y >= H) continue;
		for (let x = 0; x < sw; x++) {
			if (dx + x < 0 || dx + x >= W) continue;
			const si = (y * sw + x) * 4;
			const di = ((dy + y) * W + (dx + x)) * 4;
			const a = src[si + 3] / 255;
			buf[di] = Math.round(src[si] * a + buf[di] * (1 - a));
			buf[di + 1] = Math.round(src[si + 1] * a + buf[di + 1] * (1 - a));
			buf[di + 2] = Math.round(src[si + 2] * a + buf[di + 2] * (1 - a));
			buf[di + 3] = 255;
		}
	}
}

fillRect(0, 0, W, H, [249, 250, 251]);
drawText(buf, W, H, PAD, 15, 'CLAYFORM MCP WORKFLOW - AI AGENT VISION + RIGGED GAME PREFABS + VARIANTS + 3D WEB', [17, 24, 39], 2);

const knightBuild = buildScene(getTemplate('knight')!.scene);

// Panel 1: Agent Part-ID Vision (`mode: "parts"`)
const p1Tile = renderTiles(knightBuild, { views: ['three_quarter'], mode: 'parts', size: TILE }).tiles[0];

// Panel 2: Rigged Game Prefab (`knight` in `attack` clip beauty shot)
const p2Png = decodePng(renderBeauty(knightBuild, { size: TILE, light: 'studio', clip: 'attack', time: 0.36, yaw: 32, pitch: 18 }).png);

// Panel 3: 1-Call 4-Tier Game Variants (2×2 grid of `chest` variants)
const half = TILE / 2; // 164
const chestBatch = generateVariants(getTemplate('chest')!.scene, {
	themes: ['common', 'frost', 'ember', 'arcane'],
	resolution: 56,
	tileSize: half
});
const p3Data = new Uint8Array(TILE * TILE * 4).fill(244);
for (let i = 3; i < p3Data.length; i += 4) p3Data[i] = 255;
chestBatch.variants.forEach((v, idx) => {
	const vb = buildScene(v.scene, { resolution: 56 });
	const shot = decodePng(renderBeauty(vb, { size: half, light: 'studio', yaw: 32, pitch: 20 }).png);
	const cx = (idx % 2) * half;
	const cy = Math.floor(idx / 2) * half;
	for (let y = 0; y < half; y++) {
		p3Data.set(shot.data.subarray(y * half * 4, (y + 1) * half * 4), ((cy + y) * TILE + cx) * 4);
	}
	drawText(p3Data, TILE, TILE, cx + 6, cy + 6, v.theme.toUpperCase(), [28, 63, 148], 1);
});

// Panel 4: 3D Web SaaS Icon & SVG-to-3D Hero (`ui_3d_icon` lightning)
const webIconScene = quickCreate('gold lightning 3D SaaS icon', { resolution: 64 }).scene;
const p4Png = decodePng(renderBeauty(buildScene(webIconScene), { size: TILE, light: 'studio', yaw: 26, pitch: 18 }).png);

const cards = [
	{
		step: '1. AGENT PART-ID VISION',
		sub: '9 SELF-HEALING CRITICS + NO FLOATING',
		data: p1Tile.data
	},
	{
		step: '2. PLAYABLE GAME PREFABS',
		sub: 'GODOT .TSCN/.GD + UNITY .CS + SOCKETS',
		data: p2Png.data
	},
	{
		step: '3. 1-CALL GAME VARIANTS',
		sub: 'LOOT/ENEMY TIERS + 1-DRAW-CALL ATLAS',
		data: p3Data
	},
	{
		step: '4. 3D WEBSITES + SVG TO 3D',
		sub: 'SVELTE, NEXT.JS, R3F + PART HOTSPOTS',
		data: p4Png.data
	}
];

cards.forEach((c, idx) => {
	const ox = PAD + idx * (TILE + GAP);
	const oy = TOP_H;
	fillRect(ox - 1, oy - 1, TILE + 2, TILE + CARD_FOOTER + 2, [209, 213, 219]);
	fillRect(ox, oy, TILE, TILE + CARD_FOOTER, [255, 255, 255]);
	blitRgba(c.data, TILE, TILE, ox, oy);
	fillRect(ox, oy + TILE, TILE, 1, [229, 231, 235]);
	drawText(buf, W, H, ox + 10, oy + TILE + 9, c.step, [17, 24, 39], 2);
	drawText(buf, W, H, ox + 10, oy + TILE + 29, c.sub, [28, 63, 148], 1);
});

const out = 'docs/agent-workflows.png';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePng(buf, W, H));
console.log(`wrote ${out} (${W}x${H})`);
