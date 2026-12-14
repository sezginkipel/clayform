/**
 * Renders the 1200×630 OpenGraph social preview card (`site/static/og-card.png`)
 * focused on AI Coding Agents, Game Developers, and 3D Website Builders.
 *
 * Run: npx tsx scripts/og-card.ts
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

const W = 1200;
const H = 630;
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
fillRect(0, 0, 14, H, [28, 63, 148]);
fillRect(52, 50, 424, 530, [255, 255, 255]);
fillRect(52, 50, 424, 2, [201, 208, 215]);
fillRect(52, 578, 424, 2, [201, 208, 215]);
fillRect(52, 50, 2, 530, [201, 208, 215]);
fillRect(474, 50, 2, 530, [201, 208, 215]);

fillRect(84, 84, 348, 28, [28, 63, 148]);
drawText(buf, W, H, 96, 91, 'MCP 3D ENGINE FOR AI AGENTS', [255, 255, 255], 2);

drawText(buf, W, H, 84, 144, 'CLAYFORM', [17, 20, 24], 7);
drawText(buf, W, H, 84, 218, 'SHIP 3D FOR GAMES', [28, 63, 148], 3);
drawText(buf, W, H, 84, 250, '+ WEBSITES WITH AI', [28, 63, 148], 3);

drawText(buf, W, H, 84, 306, 'PART-ID VISION + 9 CRITICS', [59, 66, 74], 2);
drawText(buf, W, H, 84, 332, 'GODOT + UNITY PLAYABLE PREFABS', [59, 66, 74], 2);
drawText(buf, W, H, 84, 358, 'SVELTE, NEXT.JS + R3F 3D HEROES', [59, 66, 74], 2);
drawText(buf, W, H, 84, 384, 'SVG TO 3D, VARIANTS + SPRITES', [59, 66, 74], 2);
drawText(buf, W, H, 84, 412, 'NO BLENDER. ZERO API COST.', [23, 83, 47], 2);

fillRect(84, 462, 368, 74, [237, 241, 250]);
fillRect(84, 462, 4, 74, [28, 63, 148]);
drawText(buf, W, H, 100, 478, 'CLAUDE . CURSOR . VSCODE . CLI', [28, 63, 148], 2);
drawText(buf, W, H, 100, 508, 'CLAYFORM.SADELABS.SITE', [92, 100, 109], 2);

const T = 216;
const gap = 14;
const startX = 504;
const startY = 50;

const knightBuild = buildScene(getTemplate('knight')!.scene);
const tiles: Array<{ label: string; data: Uint8Array }> = [
	{
		label: 'PART-ID VISION',
		data: renderTiles(knightBuild, { views: ['three_quarter'], mode: 'parts', size: T }).tiles[0].data
	},
	{
		label: 'RIGGED KNIGHT',
		data: decodePng(renderBeauty(knightBuild, { size: T, light: 'studio', clip: 'attack', time: 0.35 }).png).data
	},
	{
		label: 'MECH + SOCKETS',
		data: decodePng(renderBeauty(buildScene(getTemplate('robot')!.scene), { size: T, light: 'studio' }).png).data
	},
	{
		label: 'BOSS DRAGON',
		data: decodePng(renderBeauty(buildScene(getTemplate('dragon')!.scene), { size: T, light: 'sunset' }).png).data
	},
	{
		label: 'BIOME TILE',
		data: decodePng(renderBeauty(buildScene(quickCreate('forest biome tile', { resolution: 52 }).scene), { size: T, light: 'studio' }).png).data
	},
	{
		label: '3D WEB ICON',
		data: decodePng(renderBeauty(buildScene(quickCreate('gold lightning 3D SaaS icon', { resolution: 60 }).scene), { size: T, light: 'studio' }).png).data
	}
];

tiles.forEach((item, i) => {
	const col = i % 3;
	const row = Math.floor(i / 3);
	const ox = startX + col * (T + gap);
	const oy = startY + row * (T + gap);
	fillRect(ox - 2, oy - 2, T + 4, T + 4, [201, 208, 215]);
	for (let y = 0; y < T; y++) {
		buf.set(item.data.subarray(y * T * 4, (y + 1) * T * 4), ((oy + y) * W + ox) * 4);
	}
	fillRect(ox + 6, oy + T - 24, item.label.length * 12 + 12, 18, [255, 255, 255]);
	drawText(buf, W, H, ox + 12, oy + T - 21, item.label, [28, 63, 148], 2);
});

fillRect(startX, startY + 2 * (T + gap) + 12, 3 * T + 2 * gap, 42, [232, 243, 236]);
drawText(buf, W, H, startX + 16, startY + 2 * (T + gap) + 26, '38 MCP TOOLS . 53 TEMPLATES . 78% FEWER TOKENS', [23, 83, 47], 2);

const out = 'site/static/og-card.png';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePng(buf, W, H));
console.log(`wrote ${out} (${W}x${H})`);
