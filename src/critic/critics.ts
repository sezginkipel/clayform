/**
 * Critics: measurable checks for the things a language model is worst at
 * judging from a picture — disconnected pieces, parts swallowed by other
 * parts, detail lost to resolution, broken symmetry, models that would tip
 * over, and triangle budgets. Every issue names the parts involved and says
 * what to change.
 */

import { expressionNotes, expressionProblems } from '../anim/morph.js';
import { bodyField, primDist } from '../core/compile.js';
import { colorBlend, sameSilhouette, tinyDetail } from './readability.js';
import { styleDrift } from '../core/style.js';
import type { Build, MeshData } from '../core/build.js';
import type { V3 } from '../core/math.js';
import type { Op } from '../core/ops.js';

export type Severity = 'error' | 'warn' | 'info';

export interface Issue {
	severity: Severity;
	code: string;
	message: string;
	parts?: string[];
	at?: V3;
	suggested_ops?: Op[];
}

export interface Report {
	ok: boolean;
	issues: Issue[];
	stats: {
		triangles: number;
		vertices: number;
		size: V3;
		height: number;
		islands: number;
		buildMs: number;
		cell: number;
		centerOfMass: V3 | null;
		watertight: boolean;
	};
}

const r3 = (v: V3): V3 => [+v[0].toFixed(3), +v[1].toFixed(3), +v[2].toFixed(3)];

export function critique(b: Build): Report {
	const c = b.compiled;
	const issues: Issue[] = [];
	for (const w of c.warnings) issues.push({ severity: 'warn', code: 'placement', message: w });
	for (const m of expressionProblems(b)) issues.push({ severity: 'error', code: 'expression', message: m });
	for (const m of expressionNotes(b)) issues.push({ severity: 'warn', code: 'expression', message: m });
	for (const pr of c.prims)
		if (pr.part.cloth && !pr.separate && !pr.twin)
			issues.push({
				severity: 'warn',
				code: 'cloth',
				message: `${pr.partId} has cloth but is blended into the body, so it cannot flutter; set "separate": true (sheets always are)`,
				parts: [pr.partId],
				suggested_ops: [{ op: 'update_part', id: pr.partId, set: { separate: true } }]
			});

	const body = b.meshes.find((m) => m.prim < 0);
	const idOf = (i: number) => c.prims[i]?.id ?? String(i);

	/* ------------------------------------------------------------ islands */
	let islands = 0;
	let watertight = true;
	if (body) {
		const w = welded(body);
		const comps = components(body, w);
		islands = comps.length;
		const mainParts = new Set(comps[0] ? [...comps[0].prims.keys()] : []);
		for (const comp of comps.slice(1)) {
			const who = [...comp.prims.entries()].sort((a, z) => z[1] - a[1]).map(([p]) => idOf(p));
			if (comp.tris < 16) {
				issues.push({ severity: 'info', code: 'speck', message: `a tiny loose fragment (${comp.tris} triangles) near ${who[0]} — usually two surfaces almost touching; add blend or embed`, parts: who.slice(0, 1), at: r3(comp.center) });
				continue;
			}
			const split = [...comp.prims.keys()].filter((p) => mainParts.has(p)).map(idOf);
			issues.push({
				severity: 'error',
				code: 'floating',
				message: split.length
					? `${split.join(', ')} ${split.length > 1 ? 'are' : 'is'} cut into separate pieces (with ${who.filter((w) => !split.includes(w)).slice(0, 3).join(', ') || 'nothing else'} in the loose piece) — a carve or gap splits the body; check carve order (a carve cuts every part listed before it) or add blend`
					: `${who.slice(0, 3).join(', ')} ${who.length > 1 ? 'are' : 'is'} not connected to the rest of the body — use attach, raise embed, or mark it separate if it should be its own mesh`,
				parts: split.length ? split : who.slice(0, 3),
				at: r3(comp.center)
			});
		}
		const open = openEdges(body, w);
		watertight = open.bad === 0;
		if (open.bad / Math.max(1, open.total) > 0.002)
			issues.push({ severity: 'info', code: 'open-edges', message: `${open.bad} non-manifold edges (${((open.bad / open.total) * 100).toFixed(2)}%) where surfaces meet within one cell; harmless for games, raise resolution if you need a watertight print` });
	}

	/* ---------------------------------------------- hidden / lost parts */
	const shown = new Set<number>();
	for (const m of b.meshes) for (const p of m.vertPrim) shown.add(p);
	for (const p of c.prims) {
		if (p.hidden || p.op !== 'add') continue;
		const ext = Math.min(p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]);
		const cell = p.separate ? Math.min(b.cell, ext / 20) : b.cell;
		if (!shown.has(p.index)) {
			if (ext < cell * 2)
				issues.push({
					severity: 'error',
					code: 'too-small',
					message: `${p.id} (${(ext * 100).toFixed(1)} cm thick) is smaller than two cells (${(cell * 100).toFixed(1)} cm) and vanished — raise settings.resolution or make it separate`,
					parts: [p.id],
					suggested_ops: [{ op: 'update_part', id: p.id, set: { separate: true } }]
				});
			else {
				const embed = p.part.attach?.embed ?? 0.35;
				issues.push({
					severity: 'error',
					code: 'buried',
					message: `${p.id} is completely inside other parts, nothing of it is visible — move it outward, lower its embed, or remove it`,
					parts: [p.id],
					suggested_ops: p.part.attach
						? [{ op: 'update_part', id: p.id, set: { attach: { embed: Math.max(0.05, +(embed - 0.25).toFixed(2)) } } }]
						: [{ op: 'remove_part', id: p.id }]
				});
			}
		} else if (!p.separate && ext < cell * 2.5) {
			issues.push({ severity: 'warn', code: 'thin', message: `${p.id} is only ${(ext / cell).toFixed(1)} cells thick and will look lumpy — raise resolution or make it separate`, parts: [p.id] });
		}
	}

	/* ------------------------------- unrelated parts fused (animation) */
	if (body && (c.scene.clips?.length ?? 0) > 0) {
		const movers = new Set(['leg', 'arm', 'wing', 'tail', 'head', 'wheel', 'rotor', 'ear']);
		// z is an ancestor of a and nothing between them moves on its own: one rigid piece (a hat on a head)
		const rides = (a: number, z: number) => {
			for (let p = c.prims[a]; p && p.parent >= 0; p = c.prims[p.parent]) {
				if (p.parent === z) return true;
				if (movers.has(p.role)) return false;
			}
			return false;
		};
		const related = (a: number, z: number) => {
			const A = c.prims[a], Z = c.prims[z];
			return a === z || rides(a, z) || rides(z, a) || (A.parent >= 0 && A.parent === Z.parent && !['leg', 'arm', 'wing', 'tail'].includes(A.role) && !['leg', 'arm', 'wing', 'tail'].includes(Z.role));
		};
		const pairs = new Map<string, number>();
		const adds = c.body.filter((p) => p.op === 'add');
		const step = Math.max(1, Math.floor(body.positions.length / 3 / 6000));
		for (let v = 0; v < body.positions.length / 3; v += step) {
			const x = body.positions[v * 3], y = body.positions[v * 3 + 1] - b.offset[1], z = body.positions[v * 3 + 2];
			const dom = body.vertPrim[v];
			for (const q of adds) {
				if (related(dom, q.index)) continue;
				// only matters if one of them (or an ancestor) moves on its own
				const moves = (i: number) => {
					for (let p = c.prims[i]; p; p = c.prims[p.parent]) {
						if (movers.has(p.role)) return true;
						if (p.parent < 0) break;
					}
					return false;
				};
				if (!moves(dom) && !moves(q.index)) continue;
				// surface nets puts crease vertices ~1 cell off; within 1.5 cells the surfaces are one
				if (primDist(q, x, y, z) < b.cell * 1.5) {
					const key = [idOf(dom), q.id].sort().join(' + ');
					pairs.set(key, (pairs.get(key) ?? 0) + 1);
				}
			}
		}
		for (const [k, n] of [...pairs.entries()].sort((a, z) => z[1] - a[1]).slice(0, 4)) {
			if (n < 6) continue;
			const parts = k.split(' + ');
			issues.push({
				severity: 'warn',
				code: 'fused-unrelated',
				message: `${k} touch and fuse into one surface but move independently — the bridge will stretch when animated; move them apart (more than their blend radius) or make one separate`,
				parts,
				suggested_ops: [{ op: 'update_part', id: parts[1], set: { separate: true } }]
			});
		}
	}

	/* ---------------------------------------------- separate: touching? */
	if (body) {
		for (const m of b.meshes) {
			if (m.prim < 0) continue;
			const pr = c.prims[m.prim];
			let best = Infinity;
			const others = c.prims.filter((o) => o.separate && !o.hidden && o.op === 'add' && o.index !== pr.index);
			const step = Math.max(1, Math.floor(m.positions.length / 3 / 400));
			for (let v = 0; v < m.positions.length / 3; v += step) {
				const x = m.positions[v * 3], y = m.positions[v * 3 + 1] - b.offset[1], z = m.positions[v * 3 + 2];
				let d = bodyField(c, x, y, z);
				for (const o of others) d = Math.min(d, primDist(o, x, y, z));
				if (d < best) best = d;
			}
			const groundTouch = minY(m) < b.cell * 1.5;
			if (best > b.cell * 2 && !groundTouch)
				issues.push({ severity: 'warn', code: 'separate-gap', message: `${pr.id} (separate) does not touch the body — the gap is ${(best * 100).toFixed(1)} cm`, parts: [pr.id] });
		}
	}

	/* ------------------------------------------------------------ ground */
	if (c.scene.settings?.ground === 'none' && isFinite(b.min[1])) {
		if (b.min[1] > b.cell * 1.5) issues.push({ severity: 'info', code: 'above-ground', message: `lowest point is ${(b.min[1] * 100).toFixed(1)} cm above y=0 (ground: none)` });
		if (b.min[1] < -b.cell * 1.5) issues.push({ severity: 'info', code: 'below-ground', message: `model reaches ${(b.min[1] * 100).toFixed(1)} cm below y=0 (ground: none)` });
	}

	/* ---------------------------------------------------------- symmetry */
	if (c.scene.settings?.symmetry === 'x' && body) {
		const per = new Map<number, { sum: number; n: number }>();
		let sum = 0, n = 0;
		const step = Math.max(1, Math.floor(body.positions.length / 3 / 3000));
		for (let v = 0; v < body.positions.length / 3; v += step) {
			const x = body.positions[v * 3], y = body.positions[v * 3 + 1] - b.offset[1], z = body.positions[v * 3 + 2];
			const d = Math.abs(bodyField(c, -x, y, z));
			sum += d;
			n++;
			const p = body.vertPrim[v];
			const e = per.get(p) ?? { sum: 0, n: 0 };
			e.sum += d;
			e.n++;
			per.set(p, e);
		}
		const mean = sum / Math.max(1, n);
		// a single lopsided ear vanishes in the global mean — judge parts too
		const lopsided = [...per.entries()].filter(([, e]) => e.n >= 12 && e.sum / e.n > b.cell * 1.5);
		if (mean > b.cell * 0.75 || lopsided.length) {
			const worst = [...per.entries()].filter(([, e]) => e.n >= 12).map(([p, e]) => ({ id: idOf(p), m: e.sum / e.n })).sort((a, z) => z.m - a.m).filter((w) => w.m > b.cell).slice(0, 4);
			issues.push({
				severity: 'warn',
				code: 'asymmetric',
				message: `declared X symmetry is off by ${(mean * 100).toFixed(1)} cm on average; worst: ${worst.map((w) => `${w.id} (${(w.m * 100).toFixed(1)} cm)`).join(', ') || 'spread out'} — use mirror: true instead of hand-placing both sides`,
				parts: worst.map((w) => w.id)
			});
		}
	}

	/* --------------------------------------------------------- stability */
	const com = centerOfMass(b.meshes);
	if (com && c.scene.settings?.ground !== 'none') {
		const contacts: [number, number][] = [];
		const touching = new Map<number, number>();
		for (const m of b.meshes)
			for (let v = 0; v < m.positions.length / 3; v++)
				if (m.positions[v * 3 + 1] < b.cell * 1.2) {
					contacts.push([m.positions[v * 3], m.positions[v * 3 + 2]]);
					touching.set(m.vertPrim[v], (touching.get(m.vertPrim[v]) ?? 0) + 1);
				}
		if (contacts.length >= 3) {
			const hull = convexHull(contacts);
			const inside = pointInHull([com[0], com[2]], hull);
			if (!inside && hull.length >= 3) {
				const cx = hull.reduce((s, p) => s + p[0], 0) / hull.length, cz = hull.reduce((s, p) => s + p[1], 0) / hull.length;
				const dir = Math.abs(com[0] - cx) > Math.abs(com[2] - cz) ? (com[0] > cx ? '+x (its left)' : '-x (its right)') : com[2] > cz ? '+z (forward)' : '-z (backward)';
				const who = [...touching.entries()].sort((a, z) => z[1] - a[1]).map(([p]) => idOf(p));
				issues.push({
					severity: 'warn',
					code: 'tips-over',
					message: `only ${who.slice(0, 4).join(', ')} touch${who.length === 1 ? 'es' : ''} the ground and the center of mass is outside that footprint — it would tip toward ${dir}. If a small part hangs lower than the base, raise it; otherwise widen the base`,
					parts: who.slice(0, 4)
				});
			}
		}
	}

	/* ------------------------------------------------------------- style */
	for (const d of styleDrift(b.source, b.max[1] - b.min[1])) issues.push({ severity: 'warn', ...d });

	/* ------------------------------------------------------- readability */
	issues.push(...colorBlend(b));
	if (c.scene.settings?.screenHeight) issues.push(...tinyDetail(b, c.scene.settings.screenHeight));
	issues.push(...sameSilhouette(b));

	/* ------------------------------------------------------------ budget */
	const budget = c.scene.settings?.budget;
	if (budget && b.stats.triangles > budget) {
		const res = c.scene.settings?.resolution ?? 96;
		const suggest = Math.max(16, Math.floor(res * Math.sqrt(budget / b.stats.triangles)));
		issues.push({
			severity: 'warn',
			code: 'over-budget',
			message: `${b.stats.triangles} triangles is over the budget of ${budget}; resolution ${suggest} would fit`,
			suggested_ops: [{ op: 'set_settings', set: { resolution: suggest } }]
		});
	}

	const size: V3 = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];

	/* --------------------------------------------------------- grid snap */
	const snap = c.scene.settings?.gridSnap;
	if (snap && size[0] > 0 && size[2] > 0) {
		const tol = Math.max(b.cell * 1.6, snap * 0.03);
		const targetX = Math.max(snap, Math.round(size[0] / snap) * snap);
		const targetZ = Math.max(snap, Math.round(size[2] / snap) * snap);
		// Check dominant horizontal span (or both for square/room tiles)
		const checkX = size[0] >= snap * 0.65 && Math.abs(size[0] - targetX) > tol;
		const checkZ = size[2] >= snap * 0.65 && Math.abs(size[2] - targetZ) > tol;
		if (checkX || checkZ) {
			const rootPart = b.source.parts.find((p) => !p.attach && !p.parent && (p.op ?? 'add') === 'add');
			const rawScale = rootPart?.scale;
			const curScale: [number, number, number] =
				typeof rawScale === 'number' ? [rawScale, rawScale, rawScale] : rawScale ?? [1, 1, 1];
			const nextScale: [number, number, number] = [
				checkX ? +((curScale[0] * targetX) / size[0]).toFixed(4) : curScale[0],
				curScale[1],
				checkZ ? +((curScale[2] * targetZ) / size[2]).toFixed(4) : curScale[2]
			];
			issues.push({
				severity: 'warn',
				code: 'off-grid',
				message: `footprint ${size[0].toFixed(3)} × ${size[2].toFixed(3)} m misses gridSnap ${snap} m (nearest tile: ${checkX ? targetX.toFixed(2) : size[0].toFixed(2)} × ${checkZ ? targetZ.toFixed(2) : size[2].toFixed(2)} m) — tiles will leave seams or overlap in GridMap/Tilemap`,
				...(rootPart ? { parts: [rootPart.id], suggested_ops: [{ op: 'update_part', id: rootPart.id, set: { scale: nextScale } }] } : {})
			});
		}
	}
	return {
		ok: !issues.some((i) => i.severity === 'error'),
		issues,
		stats: {
			triangles: b.stats.triangles,
			vertices: b.stats.vertices,
			size: r3(size),
			height: +size[1].toFixed(3),
			islands,
			buildMs: b.stats.ms,
			cell: +b.cell.toFixed(4),
			centerOfMass: com ? r3(com) : null,
			watertight
		}
	};
}

/** Collect non-conflicting suggested edit operations across issues */
export function extractFixes(r: Report): Op[] {
	const ops: Op[] = [];
	const seenParts = new Set<string>();
	let seenSettings = false;
	for (const iss of r.issues) {
		if (!iss.suggested_ops) continue;
		for (const op of iss.suggested_ops) {
			if (op.op === 'update_part') {
				if (seenParts.has(op.id)) continue;
				seenParts.add(op.id);
				ops.push(op);
			} else if (op.op === 'set_settings') {
				if (seenSettings) continue;
				seenSettings = true;
				ops.push(op);
			} else {
				ops.push(op);
			}
		}
	}
	return ops;
}

export function formatReport(r: Report): string {
	const s = r.stats;
	const lines = [
		`size ${s.size.map((v) => v.toFixed(2)).join(' × ')} m · ${s.triangles.toLocaleString('en')} triangles · ${s.islands} body island${s.islands === 1 ? '' : 's'} · built in ${s.buildMs} ms`
	];
	if (!r.issues.length) lines.push('critics: no issues found');
	for (const i of r.issues) {
		lines.push(`${i.severity.toUpperCase()} [${i.code}] ${i.message}`);
		if (i.suggested_ops?.length) {
			lines.push(`  💡 fix: ${i.suggested_ops.map((op) => JSON.stringify(op)).join('; ')}`);
		}
	}
	const fixes = extractFixes(r);
	if (fixes.length > 0) {
		lines.push(`👉 ${fixes.length} automatic fix(es) available (run auto_fix to apply)`);
	}
	return lines.join('\n');
}

/* ------------------------------------------------------------ helpers */

function minY(m: MeshData) {
	let y = Infinity;
	for (let i = 1; i < m.positions.length; i += 3) y = Math.min(y, m.positions[i]);
	return y;
}

interface Comp {
	tris: number;
	prims: Map<number, number>;
	center: V3;
}

/** Vertex index with sharp-edge splits undone, so a split edge still counts as connected. */
function welded(m: MeshData): { at: (i: number) => number; n: number } {
	if (!m.weld) return { at: (i) => i, n: m.positions.length / 3 };
	const w = m.weld;
	let n = 0;
	for (let i = 0; i < w.length; i++) if (w[i] + 1 > n) n = w[i] + 1;
	return { at: (i) => w[i], n };
}

function components(m: MeshData, w = welded(m)): Comp[] {
	const { at: W, n } = w;
	const parent = new Int32Array(n);
	for (let i = 0; i < n; i++) parent[i] = i;
	const find = (x: number): number => {
		while (parent[x] !== x) {
			parent[x] = parent[parent[x]];
			x = parent[x];
		}
		return x;
	};
	const idx = m.indices;
	for (let t = 0; t < idx.length; t += 3) {
		const a = find(W(idx[t])), b = find(W(idx[t + 1]));
		parent[b] = a;
		parent[find(W(idx[t + 2]))] = a;
	}
	const map = new Map<number, Comp & { sx: number; sy: number; sz: number; nv: number }>();
	for (let t = 0; t < idx.length / 3; t++) {
		const root = find(W(idx[t * 3]));
		let e = map.get(root);
		if (!e) {
			e = { tris: 0, prims: new Map(), center: [0, 0, 0], sx: 0, sy: 0, sz: 0, nv: 0 };
			map.set(root, e);
		}
		e.tris++;
		e.prims.set(m.triPrim[t], (e.prims.get(m.triPrim[t]) ?? 0) + 1);
		const v = idx[t * 3];
		e.sx += m.positions[v * 3];
		e.sy += m.positions[v * 3 + 1];
		e.sz += m.positions[v * 3 + 2];
		e.nv++;
	}
	return [...map.values()]
		.map((e) => ({ tris: e.tris, prims: e.prims, center: [e.sx / e.nv, e.sy / e.nv, e.sz / e.nv] as V3 }))
		.sort((a, b) => b.tris - a.tris);
}

function openEdges(m: MeshData, w = welded(m)): { bad: number; total: number } {
	const edges = new Map<number, number>();
	const { at: W, n } = w;
	const idx = m.indices;
	for (let t = 0; t < idx.length; t += 3)
		for (let e = 0; e < 3; e++) {
			const a = W(idx[t + e]), b = W(idx[t + ((e + 1) % 3)]);
			const k = a < b ? a * n + b : b * n + a;
			edges.set(k, (edges.get(k) ?? 0) + 1);
		}
	let bad = 0;
	for (const v of edges.values()) if (v !== 2) bad++;
	return { bad, total: edges.size };
}

/** Volume centroid of closed meshes (divergence theorem). */
function centerOfMass(meshes: MeshData[]): V3 | null {
	let vol = 0, cx = 0, cy = 0, cz = 0;
	for (const m of meshes) {
		const P = m.positions, I = m.indices;
		for (let t = 0; t < I.length; t += 3) {
			const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
			const ax = P[a], ay = P[a + 1], az = P[a + 2];
			const bx = P[b], by = P[b + 1], bz = P[b + 2];
			const qx = P[c], qy = P[c + 1], qz = P[c + 2];
			const v = (ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx)) / 6;
			vol += v;
			cx += v * (ax + bx + qx) / 4;
			cy += v * (ay + by + qy) / 4;
			cz += v * (az + bz + qz) / 4;
		}
	}
	if (Math.abs(vol) < 1e-12) return null;
	return [cx / vol, cy / vol, cz / vol];
}

function convexHull(pts: [number, number][]): [number, number][] {
	const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	if (p.length < 3) return p;
	const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
	const lower: [number, number][] = [];
	for (const q of p) {
		while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
		lower.push(q);
	}
	const upper: [number, number][] = [];
	for (let i = p.length - 1; i >= 0; i--) {
		const q = p[i];
		while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
		upper.push(q);
	}
	upper.pop();
	lower.pop();
	return lower.concat(upper);
}

function pointInHull(q: [number, number], h: [number, number][]): boolean {
	if (h.length < 3) return false;
	for (let i = 0; i < h.length; i++) {
		const a = h[i], b = h[(i + 1) % h.length];
		if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) < -1e-9) return false;
	}
	return true;
}
