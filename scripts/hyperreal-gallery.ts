/**
 * Verifies all 6 hyper-realistic showcase templates against Clayform's geometric & readability
 * critics and renders a 3×2 CPU BVH path-traced studio showcase sheet (`docs/hyperreal-gallery.png`).
 *
 * Run: npx tsx scripts/hyperreal-gallery.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildScene } from '../src/core/build.js';
import { parseScene } from '../src/core/schema.js';
import { critique } from '../src/critic/critics.js';
import { drawText } from '../src/render/font.js';
import { renderPathtraced, type StudioEnvPreset } from '../src/render/pathtrace.js';
import { encodePng } from '../src/render/png.js';
import { getTemplate } from '../src/templates/index.js';

const ITEMS: Array<{
	id: string;
	badge: string;
	sub: string;
	env: StudioEnvPreset;
	yaw: number;
	pitch: number;
	fov?: number;
}> = [
	{
		id: 'chronograph_watch',
		badge: 'CHRONOGRAPH WATCH',
		sub: 'SAPPHIRE IOR 1.77 + BRUSHED TITANIUM',
		env: 'dramatic_dark',
		yaw: 24,
		pitch: 16,
		fov: 26
	},
	{
		id: 'vintage_camera',
		badge: 'RANGEFINDER CAMERA',
		sub: 'COATED IRIDESCENT OPTIC + KNURLED',
		env: 'studio',
		yaw: 30,
		pitch: 17,
		fov: 27
	},
	{
		id: 'crystal_decanter',
		badge: 'CUT-CRYSTAL DECANTER',
		sub: 'AMBER VOLUME + DISPERSION + CAUSTICS',
		env: 'dramatic_dark',
		yaw: 28,
		pitch: 18,
		fov: 27
	},
	{
		id: 'tactical_helmet',
		badge: 'TACTICAL PILOT HELMET',
		sub: 'CURVATURE EDGE-WEAR + CARBON + VISOR',
		env: 'studio',
		yaw: 30,
		pitch: 14,
		fov: 27
	},
	{
		id: 'jade_guardian',
		badge: 'IMPERIAL JADE GUARDIAN',
		sub: 'VOLUMETRIC SUBSURFACE SCATTERING',
		env: 'studio',
		yaw: 32,
		pitch: 17,
		fov: 27
	},
	{
		id: 'studio_headphones',
		badge: 'PLANAR HEADPHONES',
		sub: 'CARBON TWILL + KNURLED COPPER + VELVET',
		env: 'studio',
		yaw: 28,
		pitch: 16,
		fov: 27
	}
];

const TILE = 440;
const GAP = 20;
const PAD = 24;
const HEADER = 48;
const W = PAD * 2 + 3 * TILE + 2 * GAP;
const H = PAD * 2 + HEADER + 2 * TILE + GAP;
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

fillRect(0, 0, W, H, [246, 248, 250]);
drawText(buf, W, H, PAD, 20, 'CLAYFORM V0.20 - ZERO-GPU CPU BVH PATH-TRACER + MICRO-SURFACE PBR + REFRACTION + SSS', [17, 20, 24], 2);

for (let i = 0; i < ITEMS.length; i++) {
	const item = ITEMS[i];
	const tpl = getTemplate(item.id);
	if (!tpl) throw new Error(`Missing template: ${item.id}`);
	const parsed = parseScene(tpl.scene);
	if (!parsed.ok) throw new Error(`${item.id} schema error:\n${parsed.error}`);

	const t0 = performance.now();
	const build = buildScene(parsed.scene);
	const rep = critique(build);
	const problems = rep.issues.filter((iss) => iss.severity === 'error' || iss.severity === 'warn');
	if (problems.length > 0) {
		console.warn(`[CRITIC] ${item.id}:`);
		for (const p of problems) console.warn(`  - [${p.severity}] ${p.code}: ${p.message}`);
	} else {
		console.log(`[CLEAN] ${item.id}: ${build.stats.triangles.toLocaleString('en')} tris (${(performance.now() - t0).toFixed(0)} ms)`);
	}

	const rt0 = performance.now();
	const shot = renderPathtraced(build, {
		width: TILE,
		height: TILE,
		samples: 4,
		maxBounces: 5,
		env: item.env,
		yaw: item.yaw,
		pitch: item.pitch,
		fov: item.fov ?? 27
	});
	console.log(`  ray-traced ${item.id} (${TILE}x${TILE}, 4 spp) in ${(performance.now() - rt0).toFixed(0)} ms`);

	const col = i % 3;
	const row = Math.floor(i / 3);
	const ox = PAD + col * (TILE + GAP);
	const oy = PAD + HEADER + row * (TILE + GAP);
	fillRect(ox - 1, oy - 1, TILE + 2, TILE + 2, [203, 213, 225]);
	for (let y = 0; y < TILE; y++) {
		buf.set(shot.data.subarray(y * TILE * 4, (y + 1) * TILE * 4), ((oy + y) * W + ox) * 4);
	}

	const isDark = item.env === 'dramatic_dark' || item.env === 'cyber_neon';
	const pillBg: [number, number, number] = isDark ? [15, 23, 42] : [255, 255, 255];
	const pillTitle: [number, number, number] = isDark ? [248, 250, 252] : [17, 24, 39];
	const pillSub: [number, number, number] = isDark ? [125, 211, 252] : [28, 63, 148];

	fillRect(ox + 10, oy + TILE - 44, TILE - 20, 34, pillBg);
	drawText(buf, W, H, ox + 16, oy + TILE - 40, item.badge, pillTitle, 2);
	drawText(buf, W, H, ox + 16, oy + TILE - 23, item.sub, pillSub, 1);
}

const out = 'docs/hyperreal-gallery.png';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePng(buf, W, H));
console.log(`wrote ${out} (${W}x${H})`);
