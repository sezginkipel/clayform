/**
 * SVG → 3D Extrude converter (`svgToParts`, `parseSvgContours`).
 *
 * Parses SVG `<path d="...">` (M/L/H/V/C/S/Q/T/A/Z, relative & absolute),
 * `<rect>`, `<circle>`, `<ellipse>`, `<polygon>`, `<polyline>`, or a bare `d`
 * path string into clean 2D contours in Clayform's +Y-up frame, automatically
 * detects inner holes via signed polygon area + point-in-polygon containment
 * (turning holes into `carve` parts scoped with `only`), and decimates contours
 * to fit `clayform/1`'s `extrude.outline` limit (<= 128 vertices).
 */

import type { Anchor, Material, Part } from './core/schema.js';
import type { Pt } from './core/shapes2d.js';

export interface SvgTo3DOptions {
	/** Base part id; extra shells become `<id>_2`, holes become `<id>_hole_1`, etc. */
	id: string;
	/** Target longest XY dimension in meters (default 0.5). */
	size?: number;
	/** Extrusion thickness along local Z in meters (default 0.08). */
	depth?: number;
	/** Edge rounding radius in meters (default 0.008). */
	rounding?: number;
	/** 45° rim chamfer in meters (default 0.006). */
	bevel?: number;
	/** Front-to-back taper ratio (default 1). */
	taper?: number;
	/** Material applied to solid shells. */
	material?: Material;
	/** Optional attachment anchor for the primary shell; sibling shells parent to it. */
	attach?: Anchor;
	/** Optional explicit world position when not attached (defaults to standing on y=0). */
	position?: [number, number, number];
	/** Optional rotation [rx, ry, rz] in degrees. */
	rotation?: [number, number, number];
	/** Mark extruded shells `separate: true` so sharp vector silhouettes never melt into neighbors. */
	separate?: boolean;
}

/** Signed area of a closed 2D polygon (>0 counter-clockwise, <0 clockwise). */
function signedArea(pts: Pt[]): number {
	let a = 0;
	for (let i = 0, n = pts.length; i < n; i++) {
		const [x1, y1] = pts[i];
		const [x2, y2] = pts[(i + 1) % n];
		a += x1 * y2 - x2 * y1;
	}
	return a * 0.5;
}

function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
	const [px, py] = pt;
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [xi, yi] = poly[i];
		const [xj, yj] = poly[j];
		const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-12) + xi;
		if (intersect) inside = !inside;
	}
	return inside;
}

/** Ramer-Douglas-Peucker simplification on a closed contour so vertex count stays <= maxPts. */
function rdpOpen(pts: Pt[], eps: number): Pt[] {
	if (pts.length <= 2) return pts;
	const [ax, ay] = pts[0];
	const [bx, by] = pts[pts.length - 1];
	const dx = bx - ax;
	const dy = by - ay;
	const len2 = dx * dx + dy * dy;
	let maxDist = -1;
	let split = 0;
	for (let i = 1; i < pts.length - 1; i++) {
		const [px, py] = pts[i];
		let d2: number;
		if (len2 < 1e-12) {
			d2 = (px - ax) ** 2 + (py - ay) ** 2;
		} else {
			const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
			d2 = (px - (ax + t * dx)) ** 2 + (py - (ay + t * dy)) ** 2;
		}
		if (d2 > maxDist) {
			maxDist = d2;
			split = i;
		}
	}
	if (Math.sqrt(maxDist) > eps) {
		const left = rdpOpen(pts.slice(0, split + 1), eps);
		const right = rdpOpen(pts.slice(split), eps);
		return [...left.slice(0, -1), ...right];
	}
	return [pts[0], pts[pts.length - 1]];
}

function cleanContour(raw: Pt[], maxPts = 112): Pt[] {
	// Drop consecutive near-duplicates
	const dedup: Pt[] = [];
	for (const p of raw) {
		if (!dedup.length || Math.hypot(p[0] - dedup[dedup.length - 1][0], p[1] - dedup[dedup.length - 1][1]) > 1e-5) {
			dedup.push(p);
		}
	}
	if (dedup.length > 1 && Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) <= 1e-5) {
		dedup.pop();
	}
	if (dedup.length < 3) return [];
	if (dedup.length <= maxPts) return dedup;

	// Find bbox diagonal for adaptive tolerance
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	for (const [x, y] of dedup) {
		if (x < minX) minX = x;
		if (x > maxX) maxX = x;
		if (y < minY) minY = y;
		if (y > maxY) maxY = y;
	}
	const diag = Math.hypot(maxX - minX, maxY - minY) || 1;
	let lo = diag * 0.0005;
	let hi = diag * 0.08;
	let best = dedup;
	for (let iter = 0; iter < 12; iter++) {
		const mid = (lo + hi) * 0.5;
		const half = Math.floor(dedup.length / 2);
		const c1 = rdpOpen(dedup.slice(0, half + 1), mid);
		const c2 = rdpOpen([...dedup.slice(half), dedup[0]], mid);
		const merged = [...c1.slice(0, -1), ...c2.slice(0, -1)];
		if (merged.length <= maxPts && merged.length >= 3) {
			best = merged;
			hi = mid;
		} else if (merged.length < 3) {
			hi = mid;
		} else {
			lo = mid;
		}
	}
	if (best.length > maxPts) {
		const step = best.length / maxPts;
		const sampled: Pt[] = [];
		for (let i = 0; i < maxPts; i++) sampled.push(best[Math.floor(i * step)]);
		return sampled;
	}
	return best;
}

function sampleCubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps = 8): Pt[] {
	const out: Pt[] = [];
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const mt = 1 - t;
		out.push([
			mt ** 3 * p0[0] + 3 * mt ** 2 * t * p1[0] + 3 * mt * t ** 2 * p2[0] + t ** 3 * p3[0],
			mt ** 3 * p0[1] + 3 * mt ** 2 * t * p1[1] + 3 * mt * t ** 2 * p2[1] + t ** 3 * p3[1]
		]);
	}
	return out;
}

function sampleQuad(p0: Pt, p1: Pt, p2: Pt, steps = 6): Pt[] {
	const out: Pt[] = [];
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const mt = 1 - t;
		out.push([
			mt ** 2 * p0[0] + 2 * mt * t * p1[0] + t ** 2 * p2[0],
			mt ** 2 * p0[1] + 2 * mt * t * p1[1] + t ** 2 * p2[1]
		]);
	}
	return out;
}

/** SVG elliptical arc parameterization (W3C SVG 1.1 F.6.5). */
function sampleArc(p0: Pt, rxIn: number, ryIn: number, xAxisRotDeg: number, largeArc: number, sweep: number, p1: Pt, steps = 12): Pt[] {
	let rx = Math.abs(rxIn);
	let ry = Math.abs(ryIn);
	if (rx < 1e-8 || ry < 1e-8 || (Math.abs(p0[0] - p1[0]) < 1e-8 && Math.abs(p0[1] - p1[1]) < 1e-8)) return [p1];

	const phi = (xAxisRotDeg * Math.PI) / 180;
	const cosPhi = Math.cos(phi);
	const sinPhi = Math.sin(phi);
	const dx2 = (p0[0] - p1[0]) / 2;
	const dy2 = (p0[1] - p1[1]) / 2;
	const x1p = cosPhi * dx2 + sinPhi * dy2;
	const y1p = -sinPhi * dx2 + cosPhi * dy2;

	const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
	if (lambda > 1) {
		const s = Math.sqrt(lambda);
		rx *= s;
		ry *= s;
	}

	const rx2 = rx * rx;
	const ry2 = ry * ry;
	const x1p2 = x1p * x1p;
	const y1p2 = y1p * y1p;
	const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
	const den = rx2 * y1p2 + ry2 * x1p2 || 1e-12;
	const sign = largeArc === sweep ? -1 : 1;
	const coef = sign * Math.sqrt(num / den);
	const cxp = (coef * (rx * y1p)) / ry;
	const cyp = (coef * (-ry * x1p)) / rx;

	const cx = cosPhi * cxp - sinPhi * cyp + (p0[0] + p1[0]) / 2;
	const cy = sinPhi * cxp + cosPhi * cyp + (p0[1] + p1[1]) / 2;

	const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
		const dot = ux * vx + uy * vy;
		const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1e-12;
		const ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
		return ux * vy - uy * vx < 0 ? -ang : ang;
	};

	const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
	let dTheta = vecAngle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
	if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
	if (sweep && dTheta < 0) dTheta += Math.PI * 2;

	const n = Math.max(4, Math.ceil((Math.abs(dTheta) / (Math.PI * 2)) * steps * 2));
	const out: Pt[] = [];
	for (let i = 1; i <= n; i++) {
		const a = theta1 + (dTheta * i) / n;
		const x = rx * Math.cos(a);
		const y = ry * Math.sin(a);
		out.push([cosPhi * x - sinPhi * y + cx, sinPhi * x + cosPhi * y + cy]);
	}
	return out;
}

/** Parse a single SVG `<path d="...">` string into one or more raw 2D contours (SVG Y-down space). */
export function parsePathD(d: string): Pt[][] {
	const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
	if (!tokens) return [];

	const contours: Pt[][] = [];
	let cur: Pt[] = [];
	let x = 0, y = 0;
	let startX = 0, startY = 0;
	let lastCtrlX = 0, lastCtrlY = 0;
	let lastCmd = '';
	let idx = 0;

	const hasNum = () => idx < tokens.length && !/^[a-zA-Z]$/.test(tokens[idx]);
	const nextNum = () => Number(tokens[idx++]);

	const flush = () => {
		if (cur.length >= 3) contours.push(cur);
		cur = [];
	};

	while (idx < tokens.length) {
		const tok = tokens[idx];
		let cmd = lastCmd;
		if (/^[a-zA-Z]$/.test(tok)) {
			cmd = tok;
			idx++;
		} else if (!cmd) {
			break;
		}

		const rel = cmd === cmd.toLowerCase();
		const upper = cmd.toUpperCase();

		if (upper === 'Z') {
			x = startX;
			y = startY;
			flush();
			lastCmd = cmd;
			continue;
		}

		if (upper === 'M') {
			flush();
			const mx = nextNum() + (rel ? x : 0);
			const my = nextNum() + (rel ? y : 0);
			x = startX = mx;
			y = startY = my;
			cur.push([x, y]);
			while (hasNum()) {
				x = nextNum() + (rel ? x : 0);
				y = nextNum() + (rel ? y : 0);
				cur.push([x, y]);
			}
			lastCtrlX = x;
			lastCtrlY = y;
		} else if (upper === 'L') {
			while (hasNum()) {
				x = nextNum() + (rel ? x : 0);
				y = nextNum() + (rel ? y : 0);
				cur.push([x, y]);
			}
			lastCtrlX = x;
			lastCtrlY = y;
		} else if (upper === 'H') {
			while (hasNum()) {
				x = nextNum() + (rel ? x : 0);
				cur.push([x, y]);
			}
			lastCtrlX = x;
			lastCtrlY = y;
		} else if (upper === 'V') {
			while (hasNum()) {
				y = nextNum() + (rel ? y : 0);
				cur.push([x, y]);
			}
			lastCtrlX = x;
			lastCtrlY = y;
		} else if (upper === 'C') {
			while (hasNum()) {
				const x1 = nextNum() + (rel ? x : 0);
				const y1 = nextNum() + (rel ? y : 0);
				const x2 = nextNum() + (rel ? x : 0);
				const y2 = nextNum() + (rel ? y : 0);
				const ex = nextNum() + (rel ? x : 0);
				const ey = nextNum() + (rel ? y : 0);
				cur.push(...sampleCubic([x, y], [x1, y1], [x2, y2], [ex, ey]));
				lastCtrlX = x2;
				lastCtrlY = y2;
				x = ex;
				y = ey;
			}
		} else if (upper === 'S') {
			while (hasNum()) {
				const x1 = 'CScs'.includes(lastCmd) ? 2 * x - lastCtrlX : x;
				const y1 = 'CScs'.includes(lastCmd) ? 2 * y - lastCtrlY : y;
				const x2 = nextNum() + (rel ? x : 0);
				const y2 = nextNum() + (rel ? y : 0);
				const ex = nextNum() + (rel ? x : 0);
				const ey = nextNum() + (rel ? y : 0);
				cur.push(...sampleCubic([x, y], [x1, y1], [x2, y2], [ex, ey]));
				lastCtrlX = x2;
				lastCtrlY = y2;
				x = ex;
				y = ey;
				lastCmd = cmd;
			}
		} else if (upper === 'Q') {
			while (hasNum()) {
				const x1 = nextNum() + (rel ? x : 0);
				const y1 = nextNum() + (rel ? y : 0);
				const ex = nextNum() + (rel ? x : 0);
				const ey = nextNum() + (rel ? y : 0);
				cur.push(...sampleQuad([x, y], [x1, y1], [ex, ey]));
				lastCtrlX = x1;
				lastCtrlY = y1;
				x = ex;
				y = ey;
			}
		} else if (upper === 'T') {
			while (hasNum()) {
				const x1 = 'QTqt'.includes(lastCmd) ? 2 * x - lastCtrlX : x;
				const y1 = 'QTqt'.includes(lastCmd) ? 2 * y - lastCtrlY : y;
				const ex = nextNum() + (rel ? x : 0);
				const ey = nextNum() + (rel ? y : 0);
				cur.push(...sampleQuad([x, y], [x1, y1], [ex, ey]));
				lastCtrlX = x1;
				lastCtrlY = y1;
				x = ex;
				y = ey;
				lastCmd = cmd;
			}
		} else if (upper === 'A') {
			while (hasNum()) {
				const rx = nextNum();
				const ry = nextNum();
				const rot = nextNum();
				const large = nextNum();
				const sweep = nextNum();
				const ex = nextNum() + (rel ? x : 0);
				const ey = nextNum() + (rel ? y : 0);
				cur.push(...sampleArc([x, y], rx, ry, rot, large, sweep, [ex, ey]));
				x = lastCtrlX = ex;
				y = lastCtrlY = ey;
			}
		} else {
			idx++;
		}
		lastCmd = cmd;
	}
	flush();
	return contours;
}

function attrNum(tag: string, name: string, fallback = 0): number {
	const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag);
	return m ? Number(m[1]) || fallback : fallback;
}

function attrStr(tag: string, name: string): string | null {
	const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag);
	return m ? m[1] : null;
}

/** Extract normalized, centered +Y-up contours from SVG markup or a raw SVG `d` path string. */
export function parseSvgContours(svgOrPath: string, targetSize = 0.5): Pt[][] {
	const trimmed = svgOrPath.trim();
	const rawContours: Pt[][] = [];

	if (!trimmed.includes('<')) {
		rawContours.push(...parsePathD(trimmed));
	} else {
		for (const m of trimmed.matchAll(/<path\b[^>]*>/gi)) {
			const d = attrStr(m[0], 'd');
			if (d) rawContours.push(...parsePathD(d));
		}
		for (const m of trimmed.matchAll(/<rect\b[^>]*>/gi)) {
			const tag = m[0];
			const x = attrNum(tag, 'x', 0);
			const y = attrNum(tag, 'y', 0);
			const w = attrNum(tag, 'width', 0);
			const h = attrNum(tag, 'height', 0);
			if (w > 0 && h > 0) {
				rawContours.push([
					[x, y],
					[x + w, y],
					[x + w, y + h],
					[x, y + h]
				]);
			}
		}
		for (const m of trimmed.matchAll(/<(circle|ellipse)\b[^>]*>/gi)) {
			const tag = m[0];
			const isCircle = m[1].toLowerCase() === 'circle';
			const cx = attrNum(tag, 'cx', 0);
			const cy = attrNum(tag, 'cy', 0);
			const rx = isCircle ? attrNum(tag, 'r', 0) : attrNum(tag, 'rx', 0);
			const ry = isCircle ? rx : attrNum(tag, 'ry', 0);
			if (rx > 0 && ry > 0) {
				const pts: Pt[] = [];
				for (let i = 0; i < 32; i++) {
					const a = (i / 32) * Math.PI * 2;
					pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
				}
				rawContours.push(pts);
			}
		}
		for (const m of trimmed.matchAll(/<(polygon|polyline)\b[^>]*>/gi)) {
			const ptsStr = attrStr(m[0], 'points');
			if (!ptsStr) continue;
			const nums = ptsStr.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)?.map(Number) ?? [];
			const pts: Pt[] = [];
			for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
			if (pts.length >= 3) rawContours.push(pts);
		}
	}

	if (!rawContours.length) {
		throw new Error('no closed contours found in SVG — provide an <svg> with <path>, <rect>, <circle>, <ellipse>, or <polygon>, or a raw SVG path string');
	}

	// Flip Y (SVG is +Y down, Clayform is +Y up), center, and scale longest axis to targetSize
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	for (const c of rawContours) {
		for (const [x, y] of c) {
			const fy = -y;
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (fy < minY) minY = fy;
			if (fy > maxY) maxY = fy;
		}
	}
	const cx = (minX + maxX) / 2;
	const cy = (minY + maxY) / 2;
	const span = Math.max(maxX - minX, maxY - minY, 1e-9);
	const k = targetSize / span;

	const out: Pt[][] = [];
	for (const c of rawContours) {
		const scaled: Pt[] = c.map(([x, y]) => [+((x - cx) * k).toFixed(5), +((-y - cy) * k).toFixed(5)]);
		const cleaned = cleanContour(scaled, 112);
		if (cleaned.length >= 3 && Math.abs(signedArea(cleaned)) > 1e-7) {
			out.push(cleaned);
		}
	}
	if (!out.length) {
		throw new Error('SVG contours collapsed to zero area after normalization — check that paths enclose a shape');
	}
	return out;
}

/**
 * Convert an SVG icon, logo, or path string into `clayform/1` `extrude` parts,
 * automatically carving interior holes (even-odd containment) out of their host shells.
 */
export function svgToParts(svgOrPath: string, opts: SvgTo3DOptions): Part[] {
	const size = opts.size ?? 0.5;
	const depth = opts.depth ?? 0.08;
	const rounding = opts.rounding ?? Math.min(0.008, depth * 0.18);
	const bevel = opts.bevel ?? Math.min(0.006, depth * 0.14);
	const contours = parseSvgContours(svgOrPath, size);

	// Sort largest area first so outer shells come before inner holes
	const items = contours
		.map((pts) => ({ pts, area: Math.abs(signedArea(pts)) }))
		.sort((a, b) => b.area - a.area);

	// Determine containment depth (even = solid shell, odd = hole inside nearest enclosing shell)
	const depthLevel: number[] = new Array(items.length).fill(0);
	const hostIdx: number[] = new Array(items.length).fill(-1);
	for (let i = 0; i < items.length; i++) {
		const probe = items[i].pts[0];
		for (let j = i - 1; j >= 0; j--) {
			if (pointInPolygon(probe, items[j].pts)) {
				depthLevel[i]++;
				if (hostIdx[i] < 0) hostIdx[i] = j;
			}
		}
	}

	// Find total Y min so default placement stands cleanly at y=0
	let minY = Infinity;
	for (const it of items) for (const [, y] of it.pts) if (y < minY) minY = y;
	const defaultPos: [number, number, number] = opts.position ?? [0, Number.isFinite(minY) ? +(-minY).toFixed(4) : size / 2, 0];

	const parts: Part[] = [];
	const partIdForIdx = new Map<number, string>();
	let shellSeq = 0;
	let holeSeq = 0;

	// Emit solid shells first
	for (let i = 0; i < items.length; i++) {
		if (depthLevel[i] % 2 !== 0) continue;
		shellSeq++;
		const pid = shellSeq === 1 ? opts.id : `${opts.id}_${shellSeq}`;
		partIdForIdx.set(i, pid);
		const isRoot = shellSeq === 1;
		const part: Part = {
			id: pid,
			shape: {
				type: 'extrude',
				outline: items[i].pts,
				depth,
				...(rounding > 0 ? { rounding } : {}),
				...(bevel > 0 ? { bevel } : {}),
				...(opts.taper && opts.taper !== 1 ? { taper: opts.taper } : {})
			},
			...(isRoot && opts.attach
				? { attach: opts.attach }
				: isRoot
					? { position: defaultPos }
					: { parent: opts.id }),
			...(isRoot && opts.rotation ? { rotation: opts.rotation } : {}),
			...(opts.separate !== false ? { separate: true } : {}),
			...(opts.material ? { material: opts.material } : {})
		};
		parts.push(part);
	}

	// Emit holes as slightly deeper carve extrudes scoped via `only` to their enclosing solid shell
	for (let i = 0; i < items.length; i++) {
		if (depthLevel[i] % 2 === 0) continue;
		holeSeq++;
		// Walk up to nearest solid ancestor
		let host = hostIdx[i];
		while (host >= 0 && depthLevel[host] % 2 !== 0) host = hostIdx[host];
		const targetShellId = host >= 0 ? partIdForIdx.get(host) : opts.id;
		if (!targetShellId) continue;

		// When a shell is `separate: true`, carves only cut fused body unless the shell is not separate!
		// Wait: let's make sure any shell that has a hole does NOT set `separate: true` (or if separate is desired, keep blend: 0)!
		const hostPart = parts.find((p) => p.id === targetShellId);
		if (hostPart && hostPart.separate) {
			delete hostPart.separate;
			hostPart.blend = 0;
		}

		parts.push({
			id: `${opts.id}_hole_${holeSeq}`,
			op: 'carve',
			only: [targetShellId],
			parent: targetShellId,
			blend: 0,
			shape: {
				type: 'extrude',
				outline: items[i].pts,
				depth: +(depth * 1.35).toFixed(4)
			},
			...(opts.material ? { material: opts.material } : {})
		});
	}

	return parts;
}
