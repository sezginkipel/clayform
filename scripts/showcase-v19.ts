/**
 * Renders a real 4-panel horizontal showcase strip (docs/showcase-realism.png)
 * demonstrating v0.18/v0.19 capabilities via Clayform's own software beauty renderer:
 *   1. Refractive Glass & Clearcoat Potion
 *   2. Weathered Cyberpunk Mech (SDF Curvature Edge-Wear + 45° CAD Chamfer)
 *   3. 3D Fur Cards & Velvet Cloak Knight
 *   4. Volcanic Biome Tile Macro
 *
 * Run: npx tsx scripts/showcase-v19.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildScene } from '../src/core/build.js';
import { quickCreate } from '../src/quick.js';
import { renderBeauty } from '../src/render/beauty.js';
import { drawText } from '../src/render/font.js';
import { encodePng } from '../src/render/png.js';
import { decodePng } from '../src/render/pngdecode.js';

const TILE = 320;
const GAP = 16;
const PAD = 20;
const HEADER = 44;
const ITEMS = [
	{
		label: 'GLASS + IOR + CLEARCOAT',
		prompt: 'cobalt glass potion bottle with studio lighting',
		light: 'studio' as const
	},
	{
		label: 'EDGE-WEAR + CAD CHAMFER',
		prompt: 'weathered cyberpunk robot with glass visor and chamfer',
		light: 'studio' as const
	},
	{
		label: 'FUR CARDS + CAPE',
		prompt: 'royal knight with velvet cape and fur',
		light: 'sunset' as const
	},
	{
		label: 'BIOME TILE MACRO',
		prompt: 'forest biome tile with studio lighting',
		light: 'studio' as const
	}
];

const W = PAD * 2 + ITEMS.length * TILE + (ITEMS.length - 1) * GAP;
const H = PAD * 2 + HEADER + TILE;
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

fillRect(0, 0, W, H, [244, 246, 248]);
drawText(buf, W, H, PAD, 18, 'CLAYFORM V0.19 - ONE-SHOT QUICK CREATE + PHYSICAL PBR + BEAUTY RENDER', [17, 20, 24], 2);

ITEMS.forEach((item, i) => {
	const created = quickCreate(item.prompt, { resolution: 56 });
	const build = buildScene(created.scene);
	const shot = renderBeauty(build, { light: item.light, size: TILE, background: '#ffffff', yaw: 34, pitch: 18 });
	const rgba = decodePng(shot.png).data;
	const ox = PAD + i * (TILE + GAP);
	const oy = PAD + HEADER;
	fillRect(ox - 1, oy - 1, TILE + 2, TILE + 2, [201, 208, 215]);
	for (let y = 0; y < TILE; y++) {
		buf.set(rgba.subarray(y * TILE * 4, (y + 1) * TILE * 4), ((oy + y) * W + ox) * 4);
	}
	fillRect(ox + 8, oy + TILE - 26, Math.min(TILE - 16, item.label.length * 12 + 16), 20, [28, 63, 148]);
	drawText(buf, W, H, ox + 14, oy + TILE - 23, item.label, [255, 255, 255], 2);
});

const out = 'docs/showcase-realism.png';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePng(buf, W, H));
console.log(`wrote ${out} (${W}x${H})`);
