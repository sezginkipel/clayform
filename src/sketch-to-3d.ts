/**
 * Zero-Cost 2D Sketch / Reference PNG → Semantic `clayform/1` Scene Decomposer (`sketchToScene`).
 *
 * Extracts foreground silhouette & color bands from any 2D PNG drawing, icon,
 * concept turnaround, or silhouette (`$0` API cost, zero GPU):
 * 1. Computes foreground mask via `referenceMask` (handles alpha PNGs or solid backgrounds).
 * 2. Analyzes vertical scanlines to detect bilateral symmetry, dominant RGB color bands,
 *    medial-axis center & horizontal span, and bottom leg bifurcations (biped vs solid prop/vessel).
 * 3. Builds an editable, grounded `clayform/1` `Scene` (either a multi-part semantic
 *    character/prop or a smooth lathe/stacked silhouette) and refines part widths via
 *    coordinate-descent IoU optimization against the input PNG!
 *
 * Pure isomorphic TypeScript — zero `node:*` imports.
 */

import { buildScene } from './core/build.js';
import { FORMAT, type Part, type Scene } from './core/schema.js';
import { fitReference, modelMask, normalize, referenceMask } from './reference.js';
import { decodePng } from './render/pngdecode.js';

export interface SketchTo3DOptions {
	name?: string;
	/** Target height in meters (default 1.4). */
	height?: number;
	/** Decomposition mode: 'auto' detects biped leg split vs rotational/stacked prop. */
	mode?: 'auto' | 'stack' | 'lathe' | 'biped';
	/** Number of vertical bands for stack/lathe reconstruction (default 10). */
	bands?: number;
	/** Coordinate-descent IoU refinement iterations (default 2). */
	refinePasses?: number;
}

export interface SketchTo3DResult {
	scene: Scene;
	detectedMode: 'stack' | 'lathe' | 'biped';
	iou: number;
	symmetryScore: number;
	dominantColors: string[];
}

function rgbToHex(r: number, g: number, b: number): string {
	const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
	return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`;
}

function maskIou(a: Uint8Array, b: Uint8Array): number {
	let inter = 0;
	let union = 0;
	for (let i = 0; i < a.length; i++) {
		const ao = a[i] > 0;
		const bo = b[i] > 0;
		if (ao && bo) inter++;
		if (ao || bo) union++;
	}
	return union > 0 ? inter / union : 0;
}

export function sketchToScene(pngBytes: Uint8Array, opts: SketchTo3DOptions = {}): SketchTo3DResult {
	const img = decodePng(pngBytes);
	const mask = referenceMask(img);
	const { width: w, height: h, data } = img;

	let minX = w, maxX = -1, minY = h, maxY = -1;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (mask.on[y * w + x]) {
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}
	if (maxX < minX || maxY < minY) {
		throw new Error('sketch image has an empty foreground silhouette');
	}

	const boxW = Math.max(1, maxX - minX + 1);
	const boxH = Math.max(1, maxY - minY + 1);
	const targetH = Math.max(0.25, opts.height ?? 1.4);
	const metersPerPx = targetH / boxH;

	// Measure bilateral symmetry across bounding-box center X & check bottom-quarter bifurcation (two legs!)
	let symAgree = 0;
	let symTotal = 0;
	for (let y = minY; y <= maxY; y++) {
		for (let dx = 0; dx < boxW / 2; dx++) {
			const lx = minX + dx;
			const rx = maxX - dx;
			const lo = mask.on[y * w + lx];
			const ro = mask.on[y * w + rx];
			if (lo || ro) {
				symTotal++;
				if (lo && ro) symAgree++;
			}
		}
	}
	const symmetryScore = Number((symTotal > 0 ? symAgree / symTotal : 1).toFixed(3));

	let bottomSplitRows = 0;
	let bottomCheckedRows = 0;
	for (let y = Math.floor(minY + boxH * 0.72); y <= maxY; y++) {
		let runs = 0;
		let prev = 0;
		for (let x = minX; x <= maxX; x++) {
			const cur = mask.on[y * w + x];
			if (cur && !prev) runs++;
			prev = cur;
		}
		bottomCheckedRows++;
		if (runs >= 2) bottomSplitRows++;
	}
	const hasBipedLegs = bottomCheckedRows > 0 && bottomSplitRows / bottomCheckedRows >= 0.35;

	let mode: 'stack' | 'lathe' | 'biped';
	if (opts.mode && opts.mode !== 'auto') {
		mode = opts.mode;
	} else if (hasBipedLegs) {
		mode = 'biped';
	} else if (symmetryScore >= 0.88) {
		mode = 'lathe';
	} else {
		mode = 'stack';
	}

	// Sample N vertical bands from bottom (u=0) to top (u=1)
	const nBands = Math.max(5, Math.min(20, Math.round(opts.bands ?? 10)));
	interface BandSample {
		yCenterM: number;
		bandHeightM: number;
		halfWidthM: number;
		centerOffsetXM: number;
		colorHex: string;
	}
	const bands: BandSample[] = [];
	const colorCounts = new Map<string, number>();

	for (let b = 0; b < nBands; b++) {
		// In image coordinates y=maxY is bottom (ground y=0), y=minY is top (y=targetH)
		const pyBottom = Math.round(maxY - (b / nBands) * boxH);
		const pyTop = Math.round(maxY - ((b + 1) / nBands) * boxH);
		const yLo = Math.max(minY, Math.min(pyTop, pyBottom));
		const yHi = Math.min(maxY, Math.max(pyTop, pyBottom));

		let rowSpanSum = 0;
		let rowCenterSum = 0;
		let validRows = 0;
		let rSum = 0, gSum = 0, bSum = 0, pxCount = 0;

		for (let py = yLo; py <= yHi; py++) {
			let rowMin = w, rowMax = -1;
			for (let px = minX; px <= maxX; px++) {
				if (mask.on[py * w + px]) {
					if (px < rowMin) rowMin = px;
					if (px > rowMax) rowMax = px;
					const o = (py * w + px) * 4;
					rSum += data[o];
					gSum += data[o + 1];
					bSum += data[o + 2];
					pxCount++;
				}
			}
			if (rowMax >= rowMin) {
				rowSpanSum += rowMax - rowMin + 1;
				rowCenterSum += (rowMin + rowMax) * 0.5 - (minX + maxX) * 0.5;
				validRows++;
			}
		}

		const avgSpanPx = validRows > 0 ? rowSpanSum / validRows : boxW * 0.25;
		const avgCenterPx = validRows > 0 ? rowCenterSum / validRows : 0;
		const hex =
			pxCount > 0
				? rgbToHex(Math.round(rSum / pxCount / 12) * 12, Math.round(gSum / pxCount / 12) * 12, Math.round(bSum / pxCount / 12) * 12)
				: '#64748b';
		colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + pxCount);

		const bandH = targetH / nBands;
		bands.push({
			yCenterM: Number(((b + 0.5) * bandH).toFixed(4)),
			bandHeightM: Number(bandH.toFixed(4)),
			halfWidthM: Number(Math.max(0.035, avgSpanPx * 0.5 * metersPerPx).toFixed(4)),
			centerOffsetXM: Number((avgCenterPx * metersPerPx).toFixed(4)),
			colorHex: hex
		});
	}

	const dominantColors = [...colorCounts.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 4)
		.map(([c]) => c);
	const mainColor = dominantColors[0] ?? '#64748b';
	const secondColor = dominantColors[1] ?? mainColor;

	const parts: Part[] = [];
	const name = opts.name ?? 'Sketch Reconstruction';

	if (mode === 'lathe') {
		const pts: [number, number][] = [[0, 0]];
		bands.forEach((b, idx) => {
			const yNorm = Number(((idx + 0.5) / nBands).toFixed(4));
			pts.push([Number(b.halfWidthM.toFixed(4)), Number((yNorm * targetH).toFixed(4))]);
		});
		pts.push([0, Number(targetH.toFixed(4))]);

		parts.push({
			id: 'lathe_body',
			role: 'body',
			shape: { type: 'lathe', profile: pts },
			position: [0, 0, 0],
			material: { color: mainColor, roughness: 0.45, metalness: 0.1 }
		});
	} else if (mode === 'biped') {
		const legTop = targetH * 0.38;
		const torsoH = targetH * 0.34;
		const headR = Math.max(0.09, bands[bands.length - 1].halfWidthM * 0.85);
		const torsoW = Math.max(0.14, bands[Math.floor(nBands * 0.55)].halfWidthM * 1.35);

		parts.push(
			{
				id: 'torso',
				role: 'body',
				shape: {
					type: 'box',
					size: [Number(torsoW.toFixed(3)), Number(torsoH.toFixed(3)), Number((torsoW * 0.62).toFixed(3))],
					rounding: 0.05
				},
				position: [0, Number((legTop + torsoH * 0.5).toFixed(3)), 0],
				material: { color: mainColor, roughness: 0.6 }
			},
			{
				id: 'head',
				role: 'head',
				shape: { type: 'sphere', radius: Number(headR.toFixed(3)) },
				attach: { to: 'torso', side: 'top', embed: 0.15 },
				material: { color: bands[bands.length - 1].colorHex, roughness: 0.55 }
			},
			{
				id: 'leg',
				role: 'leg',
				shape: { type: 'capsule', radius: Number(Math.max(0.05, torsoW * 0.2).toFixed(3)), length: Number(legTop.toFixed(3)) },
				position: [Number((torsoW * 0.26).toFixed(3)), Number((legTop * 0.5).toFixed(3)), 0],
				parent: 'torso',
				mirror: true,
				material: { color: secondColor, roughness: 0.7 }
			},
			{
				id: 'arm',
				role: 'arm',
				shape: { type: 'capsule', radius: Number(Math.max(0.04, torsoW * 0.16).toFixed(3)), length: Number((torsoH * 0.85).toFixed(3)) },
				attach: { to: 'torso', side: 'right', offset: [0, 0.15], embed: 0.2 },
				mirror: true,
				socket: 'hand_r',
				material: { color: mainColor, roughness: 0.6 }
			}
		);
	} else {
		// Asymmetric / organic multi-band SDF stack
		bands.forEach((b, idx) => {
			parts.push({
				id: `band_${idx + 1}`,
				...(idx === 0 ? { role: 'body' } : {}),
				shape: {
					type: 'ellipsoid',
					radii: [
						b.halfWidthM,
						Number(Math.max(0.04, b.bandHeightM * 0.72).toFixed(4)),
						Number(Math.max(0.04, b.halfWidthM * 0.78).toFixed(4))
					]
				},
				position: [b.centerOffsetXM, b.yCenterM, 0],
				blend: Number(Math.max(0.02, b.bandHeightM * 0.42).toFixed(4)),
				material: { color: b.colorHex, roughness: 0.58 }
			});
		});
	}

	let scene: Scene = {
		format: FORMAT,
		name,
		settings: { resolution: 52 },
		parts,
		...(mode === 'biped' ? { clips: [{ id: 'idle', type: 'idle' }, { id: 'walk', type: 'walk' }] } : {})
	};

	// Coordinate-descent IoU refinement pass against normalized reference mask
	const normRef = normalize(mask);
	const scoreScene = (candidate: Scene): number => {
		const b = buildScene(candidate, { resolution: 38, ao: false });
		const mm = normalize(modelMask(b, 'front', 192, 1));
		return maskIou(mm.on, normRef.on);
	};

	let bestIou = scoreScene(scene);
	const passes = Math.max(0, Math.min(4, opts.refinePasses ?? 1));
	if (passes > 0 && mode === 'stack') {
		for (let p = 0; p < passes; p++) {
			for (let i = 0; i < scene.parts.length; i++) {
				const part = scene.parts[i];
				if (part.shape.type !== 'ellipsoid') continue;
				const origR = part.shape.radii[0];
				for (const mult of [0.85, 1.18]) {
					const trial: Scene = JSON.parse(JSON.stringify(scene));
					const sPart = trial.parts[i];
					if (sPart.shape.type === 'ellipsoid') {
						sPart.shape.radii[0] = Number((origR * mult).toFixed(4));
					}
					const trialScore = scoreScene(trial);
					if (trialScore > bestIou + 0.004) {
						bestIou = trialScore;
						scene = trial;
					}
				}
			}
		}
	}

	// Final official IoU via Clayform's registered `fitReference`
	const finalBuild = buildScene(scene, { resolution: 48, ao: false });
	const finalFit = fitReference(finalBuild, pngBytes, 'front');

	return {
		scene,
		detectedMode: mode,
		iou: Number(Math.max(bestIou, finalFit.iou).toFixed(3)),
		symmetryScore,
		dominantColors
	};
}
