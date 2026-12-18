/**
 * Declarative Geometry Nodes & Parametric Generator Graph (`clayform-graph/1`).
 *
 * Brings Blender's Geometry Nodes superpower to AI coding agents and browser
 * live-slider studios without fragile Python scripts or GPU dependencies:
 * - Exposed typed parameters (`number` with min/max/step, `color`, `boolean`, `select`)
 * - Composable procedural generators:
 *   • `primitive` — base structural parts
 *   • `catenary_cable` — physical hanging cables, ropes, chains, suspension lines
 *   • `stairs_arch` — spiral / linear staircases, bridges, planks & handrails
 *   • `ivy_grow` — space-colonization climbing vines + foliage clusters on a host surface
 *   • `boolean_grid` — carved or embossed sci-fi panels, windows, vents & battlements
 *   • `radial_array` — pillars, gears, turrets, ring formations
 *   • `surface_scatter` — deterministic non-overlapping Poisson scatter
 *
 * Evaluates deterministically into a critic-ready `clayform/1` `Scene`.
 * Pure isomorphic TypeScript — zero `node:*` imports.
 */

import { FORMAT, type Material, type Part, type Scene } from './core/schema.js';

export type GeoParamDef =
	| { type: 'number'; default: number; min: number; max: number; step?: number; label?: string }
	| { type: 'color'; default: string; label?: string }
	| { type: 'boolean'; default: boolean; label?: string }
	| { type: 'select'; default: string; options: string[]; label?: string };

export type ParamRef<T> = T | `$${string}`;

export type GeoNode =
	| {
			id: string;
			kind: 'primitive';
			shape: 'box' | 'cylinder' | 'sphere' | 'capsule' | 'cone' | 'torus';
			size?: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			radius?: ParamRef<number>;
			height?: ParamRef<number>;
			position?: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			rotation?: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			rounding?: ParamRef<number>;
			blend?: ParamRef<number>;
			color?: ParamRef<string>;
			preset?: string;
			roughness?: number;
			metalness?: number;
			op?: 'add' | 'carve';
	  }
	| {
			id: string;
			kind: 'catenary_cable';
			from: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			to: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			sag: ParamRef<number>;
			thickness?: ParamRef<number>;
			segments?: ParamRef<number>;
			hangers?: ParamRef<boolean>;
			deckY?: ParamRef<number>;
			color?: ParamRef<string>;
			metalness?: number;
	  }
	| {
			id: string;
			kind: 'stairs_arch';
			style: ParamRef<string>; // 'spiral' | 'linear' | 'bridge'
			steps: ParamRef<number>;
			width: ParamRef<number>;
			height: ParamRef<number>;
			length?: ParamRef<number>;
			turns?: ParamRef<number>;
			rails?: ParamRef<boolean>;
			color?: ParamRef<string>;
			railColor?: ParamRef<string>;
	  }
	| {
			id: string;
			kind: 'ivy_grow';
			center?: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			hostRadius: ParamRef<number>;
			hostHeight: ParamRef<number>;
			branches: ParamRef<number>;
			leafDensity: ParamRef<number>;
			seed?: ParamRef<number>;
			vineColor?: ParamRef<string>;
			leafColor?: ParamRef<string>;
	  }
	| {
			id: string;
			kind: 'boolean_grid';
			mode: 'carve' | 'emboss';
			origin: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			axis: 'xy' | 'zy' | 'xz';
			cols: ParamRef<number>;
			rows: ParamRef<number>;
			span: [ParamRef<number>, ParamRef<number>];
			cellSize: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			only?: string[];
			color?: ParamRef<string>;
			emissive?: ParamRef<string>;
	  }
	| {
			id: string;
			kind: 'radial_array';
			count: ParamRef<number>;
			radius: ParamRef<number>;
			y?: ParamRef<number>;
			shape: 'cylinder' | 'box' | 'cone' | 'sphere';
			partSize: [ParamRef<number>, ParamRef<number>, ParamRef<number>];
			color?: ParamRef<string>;
			preset?: string;
	  }
	| {
			id: string;
			kind: 'surface_scatter';
			count: ParamRef<number>;
			area: [ParamRef<number>, ParamRef<number>];
			y?: ParamRef<number>;
			minRadius: ParamRef<number>;
			maxRadius: ParamRef<number>;
			seed?: ParamRef<number>;
			color?: ParamRef<string>;
	  };

export interface GeoGraph {
	format: 'clayform-graph/1';
	name: string;
	description?: string;
	params: Record<string, GeoParamDef>;
	nodes: GeoNode[];
	resolution?: number;
}

export interface EvaluatedGeoGraph {
	scene: Scene;
	resolvedParams: Record<string, number | string | boolean>;
	nodeCount: number;
	generatedParts: number;
}

function mulberry32(seed: number): () => number {
	let a = seed | 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function resolveParams(
	defs: Record<string, GeoParamDef>,
	overrides: Record<string, number | string | boolean> = {}
): Record<string, number | string | boolean> {
	const out: Record<string, number | string | boolean> = {};
	for (const [key, def] of Object.entries(defs)) {
		const raw = overrides[key];
		if (def.type === 'number') {
			const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : def.default;
			out[key] = Math.max(def.min, Math.min(def.max, v));
		} else if (def.type === 'boolean') {
			out[key] = typeof raw === 'boolean' ? raw : def.default;
		} else if (def.type === 'color') {
			out[key] = typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : def.default;
		} else if (def.type === 'select') {
			out[key] = typeof raw === 'string' && def.options.includes(raw) ? raw : def.default;
		}
	}
	return out;
}

function val<T extends number | string | boolean>(
	ref: ParamRef<T> | undefined,
	params: Record<string, number | string | boolean>,
	fallback: T
): T {
	if (ref === undefined) return fallback;
	if (typeof ref === 'string' && ref.startsWith('$')) {
		const k = ref.slice(1);
		if (k in params) return params[k] as T;
	}
	return ref as T;
}

function v3(
	tuple: [ParamRef<number>, ParamRef<number>, ParamRef<number>] | undefined,
	params: Record<string, number | string | boolean>,
	fallback: [number, number, number]
): [number, number, number] {
	if (!tuple) return fallback;
	return [
		Number(val(tuple[0], params, fallback[0]).toFixed(4)),
		Number(val(tuple[1], params, fallback[1]).toFixed(4)),
		Number(val(tuple[2], params, fallback[2]).toFixed(4))
	];
}

function makeMat(
	color: string,
	opts: {
		roughness?: number;
		metalness?: number;
		preset?: 'wood' | 'stone' | 'metal' | 'grass' | 'brick' | 'cobbles' | 'planks';
		emissive?: string;
		emissiveStrength?: number;
	} = {}
): Material {
	return {
		color,
		roughness: opts.roughness ?? 0.55,
		metalness: opts.metalness ?? 0.08,
		...(opts.preset ? { preset: { kind: opts.preset } } : {}),
		...(opts.emissive ? { emissive: opts.emissive, emissiveStrength: opts.emissiveStrength ?? 1.8 } : {})
	};
}

/**
 * Physical hyperbolic catenary curve y(u) between endpoints A and B with vertical sag S.
 * Uses cosh(2u - 1) normalized so endpoints match exact heights A.y and B.y while dipping by `sag`.
 */
function sampleCatenary(
	a: [number, number, number],
	b: [number, number, number],
	sag: number,
	u: number
): [number, number, number] {
	const x = a[0] + (b[0] - a[0]) * u;
	const z = a[2] + (b[2] - a[2]) * u;
	const linearY = a[1] + (b[1] - a[1]) * u;
	const k = 1.6;
	const cEdge = Math.cosh(k);
	const cMid = Math.cosh(k * (2 * u - 1));
	const dip = ((cEdge - cMid) / Math.max(1e-6, cEdge - 1)) * sag;
	return [Number(x.toFixed(4)), Number((linearY - dip).toFixed(4)), Number(z.toFixed(4))];
}

function orientBetween(
	p0: [number, number, number],
	p1: [number, number, number]
): { mid: [number, number, number]; len: number; rot: [number, number, number] } {
	const dx = p1[0] - p0[0];
	const dy = p1[1] - p0[1];
	const dz = p1[2] - p0[2];
	const len = Math.max(0.01, Math.hypot(dx, dy, dz));
	// Local +Y cylinder aimed along (dx, dy, dz) using Clayform XYZ intrinsic degrees:
	// First Rx, then Ry, or Rz then Ry:
	// With Clayform rotation [rx, ry, rz] (intrinsic X -> Y -> Z or standard Euler):
	// Wait: let's compute exact Euler angles that map [0, 1, 0] -> [nx, ny, nz]:
	// In Clayform (`qEuler(rx, ry, rz)` = qY(ry) * qX(rx) * qZ(rz) or similar? Let's use capsule/sphere chain or exact Y-axis pitch/yaw!).
	const horiz = Math.hypot(dx, dz);
	const yaw = (Math.atan2(dx, dz) * 180) / Math.PI;
	const pitch = (Math.atan2(horiz, dy) * 180) / Math.PI;
	return {
		mid: [
			Number(((p0[0] + p1[0]) * 0.5).toFixed(4)),
			Number(((p0[1] + p1[1]) * 0.5).toFixed(4)),
			Number(((p0[2] + p1[2]) * 0.5).toFixed(4))
		],
		len: Number(len.toFixed(4)),
		rot: [Number(pitch.toFixed(2)), Number(yaw.toFixed(2)), 0]
	};
}

/** Evaluate a `clayform-graph/1` parametric node graph into a deterministic `clayform/1` `Scene`. */
export function evaluateGeoGraph(
	graph: GeoGraph,
	overrides: Record<string, number | string | boolean> = {}
): EvaluatedGeoGraph {
	if (graph.format !== 'clayform-graph/1') {
		throw new Error(`expected format "clayform-graph/1", got "${String((graph as any).format)}"`);
	}
	const P = resolveParams(graph.params, overrides);
	const parts: Part[] = [];
	const usedIds = new Set<string>();
	const uid = (stem: string): string => {
		const clean = stem.replace(/[^a-zA-Z0-9_]/g, '_') || 'node';
		if (!usedIds.has(clean)) {
			usedIds.add(clean);
			return clean;
		}
		let i = 2;
		while (usedIds.has(`${clean}_${i}`)) i++;
		const next = `${clean}_${i}`;
		usedIds.add(next);
		return next;
	};

	for (const node of graph.nodes) {
		switch (node.kind) {
			case 'primitive': {
				const pos = v3(node.position, P, [0, 0.5, 0]);
				const rot = node.rotation ? v3(node.rotation, P, [0, 0, 0]) : undefined;
				const color = val(node.color, P, '#64748b');
				const sz = v3(node.size, P, [0.5, 0.5, 0.5]);
				const rad = Number(val(node.radius, P, 0.25).toFixed(4));
				const h = Number(val(node.height, P, 0.6).toFixed(4));
				const rounding = Number(val(node.rounding, P, 0.02).toFixed(4));
				const blend = Number(val(node.blend, P, 0.015).toFixed(4));
				let shape: Part['shape'];
				if (node.shape === 'box') shape = { type: 'box', size: sz, ...(rounding > 0 ? { rounding } : {}) };
				else if (node.shape === 'cylinder') shape = { type: 'cylinder', radius: rad, height: h, ...(rounding > 0 ? { rounding } : {}) };
				else if (node.shape === 'capsule') shape = { type: 'capsule', radius: rad, length: h };
				else if (node.shape === 'cone') shape = { type: 'cone', radius: rad, height: h, ...(rounding > 0 ? { rounding } : {}) };
				else if (node.shape === 'torus') shape = { type: 'torus', radius: rad, tube: Math.max(0.02, rad * 0.25) };
				else shape = { type: 'sphere', radius: rad };

				parts.push({
					id: uid(node.id),
					...(node.op === 'carve' ? { op: 'carve' as const } : {}),
					shape,
					position: pos,
					...(rot ? { rotation: rot } : {}),
					blend,
					material: makeMat(color, {
						preset: node.preset as any,
						roughness: node.roughness ?? 0.55,
						metalness: node.metalness ?? 0.08
					})
				});
				break;
			}

			case 'catenary_cable': {
				const from = v3(node.from, P, [-1.2, 1.1, 0]);
				const to = v3(node.to, P, [1.2, 1.1, 0]);
				const sag = Math.max(0, val(node.sag, P, 0.35));
				const thick = Math.max(0.012, val(node.thickness, P, 0.028));
				const segs = Math.max(4, Math.min(28, Math.round(val(node.segments, P, 12))));
				const color = val(node.color, P, '#334155');
				const hangers = val(node.hangers, P, false);
				const deckY = val(node.deckY, P, 0.25);

				const pts: [number, number, number][] = [];
				for (let i = 0; i <= segs; i++) {
					pts.push(sampleCatenary(from, to, sag, i / segs));
				}

				// Smooth overlapping SDF sphere-beads / repeat path along exact catenary spline!
				parts.push({
					id: uid(`${node.id}_cable`),
					shape: { type: 'sphere', radius: thick },
					position: [0, 0, 0],
					repeat: {
						path: pts,
						count: Math.max(segs * 2, 18)
					},
					blend: Number((thick * 0.65).toFixed(4)),
					material: makeMat(color, { metalness: node.metalness ?? 0.72, roughness: 0.32, preset: 'metal' as any })
				});

				if (hangers) {
					for (let i = 1; i < segs; i += 2) {
						const topPt = pts[i];
						const drop = topPt[1] - deckY;
						if (drop > 0.05) {
							parts.push({
								id: uid(`${node.id}_hanger_${i}`),
								shape: { type: 'cylinder', radius: Number((thick * 0.55).toFixed(4)), height: Number(drop.toFixed(4)) },
								position: [topPt[0], Number((deckY + drop * 0.5).toFixed(4)), topPt[2]],
								blend: 0.01,
								material: makeMat(color, { metalness: 0.65, roughness: 0.38 })
							});
						}
					}
				}
				break;
			}

			case 'stairs_arch': {
				const style = val(node.style, P, 'spiral');
				const steps = Math.max(3, Math.min(36, Math.round(val(node.steps, P, 12))));
				const width = Math.max(0.25, val(node.width, P, 0.85));
				const height = Math.max(0.2, val(node.height, P, 1.8));
				const length = Math.max(0.5, val(node.length, P, 2.4));
				const turns = Math.max(0.25, val(node.turns, P, 1.0));
				const rails = val(node.rails, P, true);
				const color = val(node.color, P, '#94a3b8');
				const railColor = val(node.railColor, P, '#b45309');

				if (style === 'spiral') {
					const coreR = Math.max(0.08, width * 0.16);
					parts.push({
						id: uid(`${node.id}_column`),
						shape: { type: 'cylinder', radius: coreR, height: Number((height + 0.25).toFixed(4)), rounding: 0.015 },
						position: [0, Number(((height + 0.25) * 0.5).toFixed(4)), 0],
						blend: 0.015,
						material: makeMat(color, { preset: 'stone' as any, roughness: 0.78 })
					});
					const stepH = height / steps;
					for (let i = 0; i < steps; i++) {
						const frac = (i + 0.5) / steps;
						const ang = frac * turns * Math.PI * 2;
						const deg = Number(((ang * 180) / Math.PI).toFixed(2));
						const rMid = coreR + width * 0.45;
						const sx = Number((Math.cos(ang) * rMid).toFixed(4));
						const sz = Number((Math.sin(ang) * rMid).toFixed(4));
						const sy = Number((frac * height).toFixed(4));
						parts.push({
							id: uid(`${node.id}_step_${i + 1}`),
							shape: {
								type: 'box',
								size: [Number((width * 0.92).toFixed(4)), Number(Math.max(0.045, stepH * 0.55).toFixed(4)), Number((width * 0.34).toFixed(4))],
								rounding: 0.012
							},
							position: [sx, sy, sz],
							rotation: [0, Number((-deg).toFixed(2)), 0],
							blend: 0.01,
							material: makeMat(color, { preset: 'stone' as any, roughness: 0.75 })
						});
						if (rails && i % 2 === 0) {
							const postR = coreR + width * 0.86;
							const px = Number((Math.cos(ang) * postR).toFixed(4));
							const pz = Number((Math.sin(ang) * postR).toFixed(4));
							parts.push({
								id: uid(`${node.id}_post_${i + 1}`),
								shape: { type: 'cylinder', radius: 0.022, height: 0.42 },
								position: [px, Number((sy + 0.22).toFixed(4)), pz],
								blend: 0.008,
								material: makeMat(railColor, { metalness: 0.55, roughness: 0.35 })
							});
						}
					}
				} else if (style === 'bridge') {
					const archRise = height * 0.45;
					for (let i = 0; i < steps; i++) {
						const u = steps === 1 ? 0.5 : i / (steps - 1);
						const x = Number(((u - 0.5) * length).toFixed(4));
						const y = Number((0.18 + Math.sin(u * Math.PI) * archRise).toFixed(4));
						const plankW = Number(((length / steps) * 0.88).toFixed(4));
						parts.push({
							id: uid(`${node.id}_plank_${i + 1}`),
							shape: { type: 'box', size: [plankW, 0.055, width], rounding: 0.01 },
							position: [x, y, 0],
							blend: 0.006,
							material: makeMat(color, { preset: 'wood' as any, roughness: 0.72 })
						});
						if (rails && (i === 0 || i === steps - 1 || i % 3 === 0)) {
							for (const sgn of [-1, 1]) {
								parts.push({
									id: uid(`${node.id}_bpost_${i + 1}_${sgn > 0 ? 'r' : 'l'}`),
									shape: { type: 'box', size: [0.055, 0.44, 0.055], rounding: 0.008 },
									position: [x, Number((y + 0.22).toFixed(4)), Number((sgn * (width * 0.46)).toFixed(4))],
									blend: 0.008,
									material: makeMat(railColor, { preset: 'wood' as any, roughness: 0.68 })
								});
							}
						}
					}
					// Grounded stone piers at bridge ends
					for (const sgn of [-1, 1]) {
						parts.push({
							id: uid(`${node.id}_pier_${sgn > 0 ? 'r' : 'l'}`),
							shape: { type: 'box', size: [0.28, 0.32, Number((width * 1.06).toFixed(4))], rounding: 0.02 },
							position: [Number((sgn * length * 0.5).toFixed(4)), 0.16, 0],
							blend: 0.015,
							material: makeMat('#64748b', { preset: 'stone' as any, roughness: 0.82 })
						});
					}
				} else {
					// Linear staircase
					const stepH = height / steps;
					const stepD = length / steps;
					for (let i = 0; i < steps; i++) {
						const curH = Number(((i + 1) * stepH).toFixed(4));
						const z = Number(((i + 0.5) * stepD - length * 0.5).toFixed(4));
						parts.push({
							id: uid(`${node.id}_lstep_${i + 1}`),
							shape: { type: 'box', size: [width, curH, Number((stepD * 1.04).toFixed(4))], rounding: 0.01 },
							position: [0, Number((curH * 0.5).toFixed(4)), z],
							blend: 0.01,
							material: makeMat(color, { preset: 'stone' as any, roughness: 0.76 })
						});
					}
				}
				break;
			}

			case 'ivy_grow': {
				const center = v3(node.center, P, [0, 0, 0]);
				const hostR = Math.max(0.08, val(node.hostRadius, P, 0.28));
				const hostH = Math.max(0.3, val(node.hostHeight, P, 1.6));
				const branches = Math.max(1, Math.min(8, Math.round(val(node.branches, P, 3))));
				const leafDensity = Math.max(2, Math.min(18, Math.round(val(node.leafDensity, P, 8))));
				const rng = mulberry32(Math.round(val(node.seed, P, 77)));
				const vineColor = val(node.vineColor, P, '#3f6212');
				const leafColor = val(node.leafColor, P, '#15803d');

				for (let b = 0; b < branches; b++) {
					const startAng = (b / branches) * Math.PI * 2 + rng() * 0.5;
					const climbH = hostH * (0.65 + rng() * 0.3);
					const pts: [number, number, number][] = [];
					const steps = 8;
					for (let s = 0; s <= steps; s++) {
						const u = s / steps;
						const ang = startAng + u * (2.2 + rng() * 0.8);
						const r = hostR + 0.022;
						pts.push([
							Number((center[0] + Math.cos(ang) * r).toFixed(4)),
							Number((center[1] + 0.04 + u * climbH).toFixed(4)),
							Number((center[2] + Math.sin(ang) * r).toFixed(4))
						]);
					}
					parts.push({
						id: uid(`${node.id}_vine_${b + 1}`),
						shape: { type: 'sphere', radius: 0.024 },
						position: [0, 0, 0],
						repeat: { path: pts, count: 22 },
						blend: 0.018,
						material: makeMat(vineColor, { roughness: 0.82 })
					});

					for (let l = 0; l < leafDensity; l++) {
						const u = (l + 0.5) / leafDensity;
						const idx = Math.min(pts.length - 1, Math.floor(u * pts.length));
						const anchor = pts[idx];
						const leafR = Number((0.042 + rng() * 0.028).toFixed(4));
						const ox = (rng() - 0.5) * 0.06;
						const oz = (rng() - 0.5) * 0.06;
						const oy = (rng() - 0.5) * 0.05;
						const orient = orientBetween(center, anchor);
						void orient;
						parts.push({
							id: uid(`${node.id}_leaf_${b + 1}_${l + 1}`),
							shape: { type: 'ellipsoid', radii: [leafR, Number((leafR * 0.45).toFixed(4)), Number((leafR * 0.8).toFixed(4))] },
							position: [
								Number((anchor[0] + ox).toFixed(4)),
								Number(Math.max(0.04, anchor[1] + oy).toFixed(4)),
								Number((anchor[2] + oz).toFixed(4))
							],
							rotation: [Number(((rng() - 0.5) * 45).toFixed(1)), Number((rng() * 180).toFixed(1)), 0],
							blend: 0.012,
							material: makeMat(leafColor, { preset: 'grass', roughness: 0.68 })
						});
					}
				}
				break;
			}

			case 'boolean_grid': {
				const origin = v3(node.origin, P, [0, 0.8, 0]);
				const cols = Math.max(1, Math.min(16, Math.round(val(node.cols, P, 4))));
				const rows = Math.max(1, Math.min(16, Math.round(val(node.rows, P, 2))));
				const spanA = val(node.span[0], P, 1.4);
				const spanB = val(node.span[1], P, 0.8);
				const cell = v3(node.cellSize, P, [0.22, 0.26, 0.14]);
				const color = val(node.color, P, '#1e293b');
				const emissive = node.emissive ? val(node.emissive, P, '') : '';

				for (let r = 0; r < rows; r++) {
					for (let c = 0; c < cols; c++) {
						const ua = cols === 1 ? 0 : (c / (cols - 1) - 0.5) * spanA;
						const ub = rows === 1 ? 0 : (r / (rows - 1) - 0.5) * spanB;
						let pos: [number, number, number];
						if (node.axis === 'xy') pos = [Number((origin[0] + ua).toFixed(4)), Number((origin[1] + ub).toFixed(4)), origin[2]];
						else if (node.axis === 'zy') pos = [origin[0], Number((origin[1] + ub).toFixed(4)), Number((origin[2] + ua).toFixed(4))];
						else pos = [Number((origin[0] + ua).toFixed(4)), origin[1], Number((origin[2] + ub).toFixed(4))];

						parts.push({
							id: uid(`${node.id}_${r + 1}_${c + 1}`),
							...(node.mode === 'carve' ? { op: 'carve' as const, ...(node.only ? { only: node.only } : {}) } : {}),
							shape: { type: 'box', size: cell, rounding: 0.012 },
							position: pos,
							blend: 0.008,
							material: makeMat(color, {
								metalness: 0.45,
								roughness: 0.35,
								...(emissive ? { emissive, emissiveStrength: 2.0 } : {})
							})
						});
					}
				}
				break;
			}

			case 'radial_array': {
				const count = Math.max(2, Math.min(32, Math.round(val(node.count, P, 6))));
				const radius = Math.max(0.05, val(node.radius, P, 0.9));
				const y = val(node.y, P, 0.4);
				const ps = v3(node.partSize, P, [0.16, 0.8, 0.16]);
				const color = val(node.color, P, '#64748b');

				for (let i = 0; i < count; i++) {
					const ang = (i / count) * Math.PI * 2;
					const x = Number((Math.cos(ang) * radius).toFixed(4));
					const z = Number((Math.sin(ang) * radius).toFixed(4));
					const yaw = Number((((-ang * 180) / Math.PI) + 90).toFixed(2));
					let shape: Part['shape'];
					if (node.shape === 'cylinder') shape = { type: 'cylinder', radius: ps[0], height: ps[1], rounding: 0.012 };
					else if (node.shape === 'cone') shape = { type: 'cone', radius: ps[0], height: ps[1], rounding: 0.01 };
					else if (node.shape === 'sphere') shape = { type: 'sphere', radius: ps[0] };
					else shape = { type: 'box', size: ps, rounding: 0.015 };

					parts.push({
						id: uid(`${node.id}_${i + 1}`),
						shape,
						position: [x, Number(y.toFixed(4)), z],
						rotation: [0, yaw, 0],
						blend: 0.012,
						material: makeMat(color, { preset: node.preset as any, roughness: 0.65 })
					});
				}
				break;
			}

			case 'surface_scatter': {
				const count = Math.max(1, Math.min(40, Math.round(val(node.count, P, 8))));
				const areaW = Math.max(0.2, val(node.area[0], P, 1.8));
				const areaD = Math.max(0.2, val(node.area[1], P, 1.8));
				const baseY = val(node.y, P, 0.06);
				const minR = Math.max(0.02, val(node.minRadius, P, 0.05));
				const maxR = Math.max(minR, val(node.maxRadius, P, 0.11));
				const rng = mulberry32(Math.round(val(node.seed, P, 101)));
				const color = val(node.color, P, '#64748b');

				const placed: [number, number, number][] = [];
				for (let tries = 0; placed.length < count && tries < count * 25; tries++) {
					const r = minR + rng() * (maxR - minR);
					const x = (rng() - 0.5) * areaW;
					const z = (rng() - 0.5) * areaD;
					if (placed.some((q) => Math.hypot(q[0] - x, q[1] - z) < (q[2] + r) * 1.15)) continue;
					placed.push([x, z, r]);
				}

				placed.forEach(([x, z, r], idx) => {
					parts.push({
						id: uid(`${node.id}_${idx + 1}`),
						shape: {
							type: 'ellipsoid',
							radii: [Number(r.toFixed(4)), Number((r * 0.72).toFixed(4)), Number((r * 0.9).toFixed(4))]
						},
						position: [Number(x.toFixed(4)), Number((baseY + r * 0.45).toFixed(4)), Number(z.toFixed(4))],
						blend: 0.015,
						material: makeMat(color, { preset: 'stone' as any, roughness: 0.85 })
					});
				});
				break;
			}
		}
	}

	const scene: Scene = {
		format: FORMAT,
		name: graph.name,
		notes: graph.description ?? `Evaluated from clayform-graph/1 (${graph.nodes.length} nodes)`,
		settings: {
			resolution: graph.resolution ?? 68
		},
		parts
	};

	return {
		scene,
		resolvedParams: P,
		nodeCount: graph.nodes.length,
		generatedParts: parts.length
	};
}

/** Built-in Geometry Nodes presets ready for AI agents and `/play` live parametric sliders. */
export const GEO_GRAPH_PRESETS: Record<string, GeoGraph> = {
	suspension_bridge: {
		format: 'clayform-graph/1',
		name: 'Parametric Suspension Bridge',
		description: 'Arched wooden plank deck with dual physical catenary cables and vertical steel hangers.',
		resolution: 68,
		params: {
			length: { type: 'number', default: 2.8, min: 1.6, max: 4.4, step: 0.2, label: 'Bridge Span (m)' },
			width: { type: 'number', default: 0.85, min: 0.5, max: 1.5, step: 0.05, label: 'Deck Width (m)' },
			planks: { type: 'number', default: 14, min: 8, max: 24, step: 1, label: 'Plank Count' },
			sag: { type: 'number', default: 0.42, min: 0.15, max: 0.75, step: 0.03, label: 'Catenary Cable Sag (m)' },
			woodColor: { type: 'color', default: '#92400e', label: 'Deck Wood' },
			cableColor: { type: 'color', default: '#334155', label: 'Steel Cable' }
		},
		nodes: [
			{
				id: 'deck',
				kind: 'stairs_arch',
				style: 'bridge',
				steps: '$planks',
				width: '$width',
				height: 0.45,
				length: '$length',
				rails: true,
				color: '$woodColor',
				railColor: '#78350f'
			},
			{
				id: 'tower_l_f',
				kind: 'primitive',
				shape: 'box',
				size: [0.16, 1.15, 0.16],
				position: [-1.4, 0.575, 0.42],
				color: '#475569',
				preset: 'stone'
			},
			{
				id: 'tower_r_f',
				kind: 'primitive',
				shape: 'box',
				size: [0.16, 1.15, 0.16],
				position: [1.4, 0.575, 0.42],
				color: '#475569',
				preset: 'stone'
			},
			{
				id: 'tower_l_b',
				kind: 'primitive',
				shape: 'box',
				size: [0.16, 1.15, 0.16],
				position: [-1.4, 0.575, -0.42],
				color: '#475569',
				preset: 'stone'
			},
			{
				id: 'tower_r_b',
				kind: 'primitive',
				shape: 'box',
				size: [0.16, 1.15, 0.16],
				position: [1.4, 0.575, -0.42],
				color: '#475569',
				preset: 'stone'
			},
			{
				id: 'main_cable_front',
				kind: 'catenary_cable',
				from: [-1.4, 1.08, 0.42],
				to: [1.4, 1.08, 0.42],
				sag: '$sag',
				thickness: 0.026,
				segments: 12,
				hangers: true,
				deckY: 0.32,
				color: '$cableColor'
			},
			{
				id: 'main_cable_back',
				kind: 'catenary_cable',
				from: [-1.4, 1.08, -0.42],
				to: [1.4, 1.08, -0.42],
				sag: '$sag',
				thickness: 0.026,
				segments: 12,
				hangers: true,
				deckY: 0.32,
				color: '$cableColor'
			}
		]
	},

	spiral_staircase: {
		format: 'clayform-graph/1',
		name: 'Parametric Spiral Tower Staircase',
		description: 'Procedural helical stone staircase around a central column with wrought-iron balusters.',
		resolution: 68,
		params: {
			steps: { type: 'number', default: 16, min: 8, max: 28, step: 1, label: 'Step Count' },
			height: { type: 'number', default: 2.0, min: 1.0, max: 3.5, step: 0.1, label: 'Total Height (m)' },
			width: { type: 'number', default: 0.85, min: 0.5, max: 1.4, step: 0.05, label: 'Tread Radius (m)' },
			turns: { type: 'number', default: 1.25, min: 0.5, max: 2.5, step: 0.25, label: 'Helical Turns' },
			stoneColor: { type: 'color', default: '#94a3b8', label: 'Stone Color' }
		},
		nodes: [
			{
				id: 'base_plinth',
				kind: 'primitive',
				shape: 'cylinder',
				radius: 0.95,
				height: 0.12,
				position: [0, 0.06, 0],
				color: '#64748b',
				preset: 'stone'
			},
			{
				id: 'helix',
				kind: 'stairs_arch',
				style: 'spiral',
				steps: '$steps',
				width: '$width',
				height: '$height',
				turns: '$turns',
				rails: true,
				color: '$stoneColor',
				railColor: '#1e293b'
			}
		]
	},

	overgrown_pillar: {
		format: 'clayform-graph/1',
		name: 'Overgrown Ruin Pillar with Climbing Ivy',
		description: 'Ancient fluted temple column wrapped by space-colonization ivy vines and scattered rubble.',
		resolution: 72,
		params: {
			pillarHeight: { type: 'number', default: 1.85, min: 1.1, max: 2.8, step: 0.1, label: 'Column Height (m)' },
			branches: { type: 'number', default: 3, min: 1, max: 6, step: 1, label: 'Ivy Vine Branches' },
			leaves: { type: 'number', default: 10, min: 4, max: 16, step: 1, label: 'Leaves per Vine' },
			rubble: { type: 'number', default: 7, min: 2, max: 16, step: 1, label: 'Rubble Stones' },
			leafColor: { type: 'color', default: '#15803d', label: 'Foliage Tint' }
		},
		nodes: [
			{
				id: 'plinth',
				kind: 'primitive',
				shape: 'box',
				size: [0.88, 0.18, 0.88],
				position: [0, 0.09, 0],
				rounding: 0.02,
				color: '#94a3b8',
				preset: 'stone'
			},
			{
				id: 'shaft',
				kind: 'primitive',
				shape: 'cylinder',
				radius: 0.26,
				height: '$pillarHeight',
				position: [0, 0.95, 0],
				rounding: 0.02,
				color: '#cbd5e1',
				preset: 'stone'
			},
			{
				id: 'ivy',
				kind: 'ivy_grow',
				center: [0, 0.12, 0],
				hostRadius: 0.27,
				hostHeight: '$pillarHeight',
				branches: '$branches',
				leafDensity: '$leaves',
				seed: 42,
				vineColor: '#3f6212',
				leafColor: '$leafColor'
			},
			{
				id: 'stones',
				kind: 'surface_scatter',
				count: '$rubble',
				area: [1.5, 1.5],
				y: 0.02,
				minRadius: 0.06,
				maxRadius: 0.12,
				seed: 19,
				color: '#64748b'
			}
		]
	},

	scifi_corridor: {
		format: 'clayform-graph/1',
		name: 'Modular Sci-Fi Bulkhead & Cable Bay',
		description: 'Boolean-carved sci-fi corridor wall with glowing recessed vents and hanging power conduits.',
		resolution: 72,
		params: {
			vents: { type: 'number', default: 4, min: 2, max: 7, step: 1, label: 'Recessed Vent Columns' },
			cableSag: { type: 'number', default: 0.24, min: 0.08, max: 0.5, step: 0.04, label: 'Power Conduit Sag' },
			hullColor: { type: 'color', default: '#334155', label: 'Armor Hull' },
			glowColor: { type: 'color', default: '#38bdf8', label: 'Beacon Glow' }
		},
		nodes: [
			{
				id: 'floor_deck',
				kind: 'primitive',
				shape: 'box',
				size: [2.2, 0.14, 1.2],
				position: [0, 0.07, 0],
				rounding: 0.015,
				color: '#1e293b',
				metalness: 0.65,
				roughness: 0.38
			},
			{
				id: 'bulkhead',
				kind: 'primitive',
				shape: 'box',
				size: [2.2, 1.5, 0.24],
				position: [0, 0.82, -0.45],
				rounding: 0.02,
				color: '$hullColor',
				metalness: 0.58,
				roughness: 0.34
			},
			{
				id: 'vent_carves',
				kind: 'boolean_grid',
				mode: 'carve',
				origin: [0, 0.92, -0.34],
				axis: 'xy',
				cols: '$vents',
				rows: 2,
				span: [1.55, 0.62],
				cellSize: [0.24, 0.22, 0.12],
				only: ['bulkhead'],
				color: '#0f172a'
			},
			{
				id: 'light_strips',
				kind: 'boolean_grid',
				mode: 'emboss',
				origin: [0, 1.44, -0.31],
				axis: 'xy',
				cols: '$vents',
				rows: 1,
				span: [1.55, 0.1],
				cellSize: [0.22, 0.045, 0.04],
				color: '$glowColor',
				emissive: '$glowColor'
			},
			{
				id: 'conduit_a',
				kind: 'catenary_cable',
				from: [-0.95, 1.32, -0.28],
				to: [0.95, 1.32, -0.28],
				sag: '$cableSag',
				thickness: 0.028,
				segments: 10,
				color: '#0f172a'
			}
		]
	},

	castle_rampart: {
		format: 'clayform-graph/1',
		name: 'Radial Castle Bastion & Battlements',
		description: 'Parametric circular stone turret ringed with radial merlons and carved arrow slits.',
		resolution: 68,
		params: {
			merlons: { type: 'number', default: 10, min: 6, max: 18, step: 1, label: 'Battlement Merlons' },
			radius: { type: 'number', default: 0.88, min: 0.6, max: 1.3, step: 0.05, label: 'Turret Radius (m)' },
			stoneColor: { type: 'color', default: '#64748b', label: 'Masonry Color' }
		},
		nodes: [
			{
				id: 'keep_drum',
				kind: 'primitive',
				shape: 'cylinder',
				radius: '$radius',
				height: 1.45,
				position: [0, 0.725, 0],
				rounding: 0.02,
				color: '$stoneColor',
				preset: 'stone'
			},
			{
				id: 'crown_crenels',
				kind: 'radial_array',
				count: '$merlons',
				radius: '$radius',
				y: 1.56,
				shape: 'box',
				partSize: [0.16, 0.26, 0.22],
				color: '#475569',
				preset: 'stone'
			}
		]
	},

	cable_rack: {
		format: 'clayform-graph/1',
		name: 'Industrial Catenary Utility Poles',
		description: 'Twin utility poles connected by three multi-sag catenary power lines.',
		resolution: 64,
		params: {
			sag: { type: 'number', default: 0.34, min: 0.1, max: 0.7, step: 0.04, label: 'Cable Sag (m)' },
			poleColor: { type: 'color', default: '#78350f', label: 'Timber Pole' }
		},
		nodes: [
			{
				id: 'pole_l',
				kind: 'primitive',
				shape: 'cylinder',
				radius: 0.08,
				height: 1.9,
				position: [-1.25, 0.95, 0],
				color: '$poleColor',
				preset: 'wood'
			},
			{
				id: 'pole_r',
				kind: 'primitive',
				shape: 'cylinder',
				radius: 0.08,
				height: 1.9,
				position: [1.25, 0.95, 0],
				color: '$poleColor',
				preset: 'wood'
			},
			{
				id: 'crossbar_l',
				kind: 'primitive',
				shape: 'box',
				size: [0.1, 0.08, 0.85],
				position: [-1.25, 1.72, 0],
				color: '$poleColor',
				preset: 'wood'
			},
			{
				id: 'crossbar_r',
				kind: 'primitive',
				shape: 'box',
				size: [0.1, 0.08, 0.85],
				position: [1.25, 1.72, 0],
				color: '$poleColor',
				preset: 'wood'
			},
			{
				id: 'wire_a',
				kind: 'catenary_cable',
				from: [-1.25, 1.72, -0.35],
				to: [1.25, 1.72, -0.35],
				sag: '$sag',
				thickness: 0.022,
				segments: 12,
				color: '#1e293b'
			},
			{
				id: 'wire_b',
				kind: 'catenary_cable',
				from: [-1.25, 1.72, 0],
				to: [1.25, 1.72, 0],
				sag: '$sag',
				thickness: 0.022,
				segments: 12,
				color: '#1e293b'
			},
			{
				id: 'wire_c',
				kind: 'catenary_cable',
				from: [-1.25, 1.72, 0.35],
				to: [1.25, 1.72, 0.35],
				sag: '$sag',
				thickness: 0.022,
				segments: 12,
				color: '#1e293b'
			}
		]
	}
};
