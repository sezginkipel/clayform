/**
 * Renders the 1200×630 OpenGraph social preview card (`site/static/og-card.png`)
 * featuring Clayform v0.20's 6 CPU BVH ray-traced hyper-realistic showcase assets.
 *
 * Run: npx tsx scripts/og-card.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildScene } from '../src/core/build.js';
import { drawText } from '../src/render/font.js';
import { renderPathtraced, type StudioEnvPreset } from '../src/render/pathtrace.js';
import { encodePng } from '../src/render/png.js';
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

fillRect(84, 86, 312, 28, [28, 63, 148]);
drawText(buf, W, H, 96, 93, 'ZERO-GPU 3D + RAY-TRACER', [255, 255, 255], 2);

drawText(buf, W, H, 84, 146, 'CLAYFORM', [17, 20, 24], 7);
drawText(buf, W, H, 84, 220, 'HYPER-REAL 3D FOR', [28, 63, 148], 3);
drawText(buf, W, H, 84, 252, 'AI AGENTS + DEVS', [28, 63, 148], 3);

drawText(buf, W, H, 84, 308, 'CPU BVH PATH-TRACER + SSS', [59, 66, 74], 2);
drawText(buf, W, H, 84, 334, 'GLASS REFRACTION + MICRO-PBR', [59, 66, 74], 2);
drawText(buf, W, H, 84, 360, 'QUAD RETOPO + MOCAP RETARGET', [59, 66, 74], 2);
drawText(buf, W, H, 84, 386, 'GODOT, UNITY, R3F + SVELTE', [59, 66, 74], 2);
drawText(buf, W, H, 84, 412, 'NO BLENDER. ZERO API COST.', [23, 83, 47], 2);

fillRect(84, 462, 360, 74, [237, 241, 250]);
fillRect(84, 462, 4, 74, [28, 63, 148]);
drawText(buf, W, H, 100, 478, 'NPX -Y @S1444/CLAYFORM', [28, 63, 148], 2);
drawText(buf, W, H, 100, 508, 'CLAYFORM.SADELABS.SITE', [92, 100, 109], 2);

const picks: Array<{ id: string; label: string; env: StudioEnvPreset; yaw: number; pitch: number }> = [
	{ id: 'chronograph_watch', label: 'WATCH', env: 'dramatic_dark', yaw: 24, pitch: 16 },
	{ id: 'vintage_camera', label: 'CAMERA', env: 'studio', yaw: 30, pitch: 17 },
	{ id: 'crystal_decanter', label: 'CRYSTAL', env: 'dramatic_dark', yaw: 28, pitch: 18 },
	{ id: 'tactical_helmet', label: 'HELMET', env: 'studio', yaw: 30, pitch: 14 },
	{ id: 'jade_guardian', label: 'JADE SSS', env: 'studio', yaw: 32, pitch: 17 },
	{ id: 'studio_headphones', label: 'AUDIO', env: 'studio', yaw: 28, pitch: 16 }
];

const T = 216;
const gap = 14;
const startX = 504;
const startY = 50;

picks.forEach((p, i) => {
	const t = getTemplate(p.id)!;
	const b = buildScene(t.scene);
	const shot = renderPathtraced(b, { width: T, height: T, samples: 4, env: p.env, yaw: p.yaw, pitch: p.pitch, fov: 27 });
	const col = i % 3;
	const row = Math.floor(i / 3);
	const ox = startX + col * (T + gap);
	const oy = startY + row * (T + gap);
	fillRect(ox - 2, oy - 2, T + 4, T + 4, [201, 208, 215]);
	for (let y = 0; y < T; y++) {
		buf.set(shot.data.subarray(y * T * 4, (y + 1) * T * 4), ((oy + y) * W + ox) * 4);
	}
	const dark = p.env === 'dramatic_dark';
	fillRect(ox + 6, oy + T - 24, p.label.length * 12 + 14, 18, dark ? [15, 23, 42] : [255, 255, 255]);
	drawText(buf, W, H, ox + 12, oy + T - 21, p.label, dark ? [248, 250, 252] : [28, 63, 148], 2);
});

fillRect(startX, startY + 2 * (T + gap) + 12, 3 * T + 2 * gap, 42, [232, 243, 236]);
drawText(buf, W, H, startX + 18, startY + 2 * (T + gap) + 26, '53 TEMPLATES . 32 MCP TOOLS . BROWSER 3D STUDIO', [23, 83, 47], 2);

const out = 'site/static/og-card.png';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePng(buf, W, H));
console.log(`wrote ${out} (${W}x${H})`);
