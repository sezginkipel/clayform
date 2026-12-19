/**
 * Constraint-Solved Modular 3D Dungeon & Interior Level Architect (`clayform-dungeon/1`,
 * `buildDungeon`, `DUNGEON_PRESETS`).
 *
 * Complements outdoor heightfield worlds (`buildWorld`) with grid-exact indoor / architectural
 * level generation for RPGs, roguelikes, isometric action games, and 3D websites:
 * 1. Places non-overlapping rectangular rooms on an exact metric grid (`tileSize = 2.4m`)
 *    and connects 100% of rooms via an L-corridor Minimum Spanning Tree + loop corridor.
 * 2. Generates modular floor slabs, perimeter walls with auto-carved doorway openings & lintel
 *    arches, corner pillars, wall sconces with real glTF `KHR_lights_punctual` point lights,
 *    and grounded props (treasure chests, barrels, crystals).
 * 3. Extracts an exact indoor walkable NavMesh (`navmeshGlb`) and runs A* path verification
 *    from `SPAWN_player` to `TRIGGER_exit` and every loot room (`allRoomsConnected: true`).
 * 4. Exports Khronos-valid `.glb` + `_navmesh.glb`, Godot 4 `.tscn` (`NavigationRegion3D` +
 *    `OmniLight3D` torches + `Marker3D` spawns), and a standalone playable HTML5 3D explorer.
 *
 * Pure isomorphic TypeScript — zero `node:*` imports.
 */

import { buildScene, type Build } from './core/build.js';
import { geometricNormals } from './core/direct.js';
import { hexToRgb, srgbToLinear, type V3 } from './core/math.js';
import type { SceneLight } from './core/schema.js';
import {
	BinWriter,
	GLTF_ARRAY_BUFFER,
	GLTF_ELEMENT_ARRAY_BUFFER,
	GLTF_FLOAT,
	GLTF_UINT,
	appendGltfLightsAndCameras,
	packGlb
} from './export/gltf.js';
import { TEMPLATES } from './templates/index.js';
import { VERSION } from './version.js';

export type DungeonTheme = 'crypt' | 'scifi_station' | 'castle_keep' | 'cyber_arena';

export interface DungeonSpec {
	format: 'clayform-dungeon/1';
	name: string;
	theme?: DungeonTheme;
	gridCols?: number;
	gridRows?: number;
	rooms?: number;
	tileSize?: number;
	wallHeight?: number;
	seed?: number;
}

export interface DungeonRoom {
	id: number;
	role: 'spawn' | 'combat' | 'treasure' | 'exit';
	x: number;
	z: number;
	w: number;
	h: number;
	centerCell: [number, number];
	centerWorld: V3;
}

export interface BuiltDungeon {
	spec: DungeonSpec;
	theme: DungeonTheme;
	gridCols: number;
	gridRows: number;
	tileSize: number;
	rooms: DungeonRoom[];
	walkableCells: number;
	allRoomsConnected: boolean;
	exitPath: {
		reachable: boolean;
		distanceMeters: number;
		waypoints: V3[];
	};
	placedProps: { id: string; templateId: string; position: V3; rotationY: number }[];
	lights: SceneLight[];
	spawnPoint: V3;
	exitPoint: V3;
	glb: Uint8Array;
	navmeshGlb: Uint8Array;
	godotTscn: string;
	playableHtml: string;
	stats: {
		architectureTriangles: number;
		navmeshTriangles: number;
		propCount: number;
		lightCount: number;
	};
}

export const DUNGEON_PRESETS: Record<DungeonTheme, DungeonSpec> = {
	crypt: {
		format: 'clayform-dungeon/1',
		name: 'Forgotten Obsidian Crypt',
		theme: 'crypt',
		gridCols: 22,
		gridRows: 22,
		rooms: 5,
		tileSize: 2.2,
		wallHeight: 2.8,
		seed: 101
	},
	scifi_station: {
		format: 'clayform-dungeon/1',
		name: 'Orbital Research Deck 7',
		theme: 'scifi_station',
		gridCols: 24,
		gridRows: 22,
		rooms: 6,
		tileSize: 2.4,
		wallHeight: 3.0,
		seed: 204
	},
	castle_keep: {
		format: 'clayform-dungeon/1',
		name: 'Highland Royal Stronghold',
		theme: 'castle_keep',
		gridCols: 24,
		gridRows: 24,
		rooms: 6,
		tileSize: 2.4,
		wallHeight: 3.2,
		seed: 309
	},
	cyber_arena: {
		format: 'clayform-dungeon/1',
		name: 'Neon Tactical Grid Arena',
		theme: 'cyber_arena',
		gridCols: 20,
		gridRows: 20,
		rooms: 5,
		tileSize: 2.5,
		wallHeight: 2.9,
		seed: 418
	}
};

interface ThemePalette {
	floorA: [number, number, number];
	floorB: [number, number, number];
	corridor: [number, number, number];
	wall: [number, number, number];
	trim: [number, number, number];
	lightHex: string;
	treasureProp: string;
	combatProp: string;
}

const THEME_PALETTES: Record<DungeonTheme, ThemePalette> = {
	crypt: {
		floorA: hexToRgb('#3f4451'),
		floorB: hexToRgb('#323743'),
		corridor: hexToRgb('#2c303a'),
		wall: hexToRgb('#4f5666'),
		trim: hexToRgb('#6c7486'),
		lightHex: '#ff9d42',
		treasureProp: 'chest',
		combatProp: 'barrel'
	},
	scifi_station: {
		floorA: hexToRgb('#475569'),
		floorB: hexToRgb('#334155'),
		corridor: hexToRgb('#1e293b'),
		wall: hexToRgb('#64748b'),
		trim: hexToRgb('#38bdf8'),
		lightHex: '#38bdf8',
		treasureProp: 'crystal',
		combatProp: 'robot'
	},
	castle_keep: {
		floorA: hexToRgb('#6b635b'),
		floorB: hexToRgb('#59524b'),
		corridor: hexToRgb('#4d4640'),
		wall: hexToRgb('#7d756d'),
		trim: hexToRgb('#b45309'),
		lightHex: '#fbbf24',
		treasureProp: 'chest',
		combatProp: 'knight'
	},
	cyber_arena: {
		floorA: hexToRgb('#1f2937'),
		floorB: hexToRgb('#111827'),
		corridor: hexToRgb('#1e3a8a'),
		wall: hexToRgb('#374151'),
		trim: hexToRgb('#22d3ee'),
		lightHex: '#22d3ee',
		treasureProp: 'crystal',
		combatProp: 'barrel'
	}
};

function mulberry32(seed: number): () => number {
	let a = seed | 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

class MeshAccumulator {
	pos: number[] = [];
	col: number[] = [];
	idx: number[] = [];

	addBox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, rgb: [number, number, number]): void {
		const hx = sx * 0.5;
		const hy = sy * 0.5;
		const hz = sz * 0.5;
		const faces: [number, number, number][][] = [
			// +Y top
			[
				[cx - hx, cy + hy, cz - hz],
				[cx - hx, cy + hy, cz + hz],
				[cx + hx, cy + hy, cz + hz],
				[cx + hx, cy + hy, cz - hz]
			],
			// -Y bottom
			[
				[cx - hx, cy - hy, cz + hz],
				[cx - hx, cy - hy, cz - hz],
				[cx + hx, cy - hy, cz - hz],
				[cx + hx, cy - hy, cz + hz]
			],
			// +Z front
			[
				[cx - hx, cy - hy, cz + hz],
				[cx + hx, cy - hy, cz + hz],
				[cx + hx, cy + hy, cz + hz],
				[cx - hx, cy + hy, cz + hz]
			],
			// -Z back
			[
				[cx + hx, cy - hy, cz - hz],
				[cx - hx, cy - hy, cz - hz],
				[cx - hx, cy + hy, cz - hz],
				[cx + hx, cy + hy, cz - hz]
			],
			// +X right
			[
				[cx + hx, cy - hy, cz + hz],
				[cx + hx, cy - hy, cz - hz],
				[cx + hx, cy + hy, cz - hz],
				[cx + hx, cy + hy, cz + hz]
			],
			// -X left
			[
				[cx - hx, cy - hy, cz - hz],
				[cx - hx, cy - hy, cz + hz],
				[cx - hx, cy + hy, cz + hz],
				[cx - hx, cy + hy, cz - hz]
			]
		];

		const shade = [1.0, 0.72, 0.92, 0.88, 0.95, 0.85];
		for (let f = 0; f < 6; f++) {
			const base = this.pos.length / 3;
			const sh = shade[f];
			for (const v of faces[f]) {
				this.pos.push(v[0], v[1], v[2]);
				this.col.push(
					Math.min(1, rgb[0] * sh),
					Math.min(1, rgb[1] * sh),
					Math.min(1, rgb[2] * sh)
				);
			}
			this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
		}
	}

	build(): { positions: Float32Array; normals: Float32Array; colors: Float32Array; indices: Uint32Array } {
		const positions = new Float32Array(this.pos);
		const colors = new Float32Array(this.col);
		const indices = new Uint32Array(this.idx);
		const normals = geometricNormals(positions, indices);
		return { positions, normals, colors, indices };
	}
}

interface GlbMeshNodeInput {
	name: string;
	positions: Float32Array;
	normals: Float32Array;
	colors: Float32Array;
	indices: Uint32Array;
	translation?: V3;
	rotationYDeg?: number;
}

function packDungeonGlb(
	sceneName: string,
	meshNodes: GlbMeshNodeInput[],
	markers: { name: string; position: V3 }[],
	lights: SceneLight[]
): Uint8Array {
	const w = new BinWriter();
	const meshes: Record<string, unknown>[] = [];
	const gltfNodes: Record<string, unknown>[] = [];
	const sceneNodes: number[] = [];
	const extensionsUsed = new Set<string>();
	const safeName = (s: string) => s.replace(/[^a-zA-Z0-9_]/g, '_');

	for (const n of meshNodes) {
		const nv = n.positions.length / 3;
		if (nv === 0 || n.indices.length === 0) continue;

		const safeNormals = new Float32Array(nv * 3);
		const linColors = new Float32Array(nv * 3);
		for (let i = 0; i < nv; i++) {
			const nx = n.normals[i * 3];
			const ny = n.normals[i * 3 + 1];
			const nz = n.normals[i * 3 + 2];
			const len = Math.hypot(nx, ny, nz);
			if (len > 1e-6) {
				safeNormals[i * 3] = nx / len;
				safeNormals[i * 3 + 1] = ny / len;
				safeNormals[i * 3 + 2] = nz / len;
			} else {
				safeNormals[i * 3 + 1] = 1;
			}
			linColors[i * 3] = Math.min(1, Math.max(0, srgbToLinear(n.colors[i * 3])));
			linColors[i * 3 + 1] = Math.min(1, Math.max(0, srgbToLinear(n.colors[i * 3 + 1])));
			linColors[i * 3 + 2] = Math.min(1, Math.max(0, srgbToLinear(n.colors[i * 3 + 2])));
		}

		const posAcc = w.accessor(n.positions, 'VEC3', GLTF_FLOAT, { target: GLTF_ARRAY_BUFFER, minmax: true });
		const nrmAcc = w.accessor(safeNormals, 'VEC3', GLTF_FLOAT, { target: GLTF_ARRAY_BUFFER });
		const colAcc = w.accessor(linColors, 'VEC3', GLTF_FLOAT, { target: GLTF_ARRAY_BUFFER });
		const idxAcc = w.accessor(n.indices, 'SCALAR', GLTF_UINT, { target: GLTF_ELEMENT_ARRAY_BUFFER });

		const meshIdx =
			meshes.push({
				name: safeName(n.name),
				primitives: [
					{
						attributes: { POSITION: posAcc, NORMAL: nrmAcc, COLOR_0: colAcc },
						indices: idxAcc,
						material: 0
					}
				]
			}) - 1;

		const nodeObj: Record<string, unknown> = { name: safeName(n.name), mesh: meshIdx };
		if (n.translation) nodeObj.translation = n.translation;
		const rad = ((n.rotationYDeg ?? 0) * Math.PI) / 180;
		if (Math.abs(rad) > 1e-5) {
			nodeObj.rotation = [0, Number(Math.sin(rad * 0.5).toFixed(6)), 0, Number(Math.cos(rad * 0.5).toFixed(6))];
		}
		gltfNodes.push(nodeObj);
		sceneNodes.push(gltfNodes.length - 1);
	}

	for (const mk of markers) {
		gltfNodes.push({ name: safeName(mk.name), translation: mk.position });
		sceneNodes.push(gltfNodes.length - 1);
	}

	const { khrLights, gltfCameras } = appendGltfLightsAndCameras(
		lights,
		[{ id: 'dungeon_iso', type: 'perspective', position: [14, 16, 16], target: [0, 0.8, 0], fov: 42 }],
		undefined,
		gltfNodes,
		sceneNodes,
		safeName
	);
	if (khrLights.length) extensionsUsed.add('KHR_lights_punctual');

	const bytes = w.bytes();
	const json: Record<string, unknown> = {
		asset: { version: '2.0', generator: `Clayform ${VERSION}` },
		scene: 0,
		scenes: [{ name: sceneName, nodes: sceneNodes }],
		nodes: gltfNodes,
		meshes,
		materials: [
			{
				name: 'DungeonArchitecturePBR',
				pbrMetallicRoughness: { metallicFactor: 0.12, roughnessFactor: 0.74 }
			}
		],
		accessors: w.accessors,
		bufferViews: w.views,
		buffers: [{ byteLength: bytes.byteLength }]
	};
	if (gltfCameras.length) json.cameras = gltfCameras;
	if (khrLights.length) json.extensions = { KHR_lights_punctual: { lights: khrLights } };
	if (extensionsUsed.size) json.extensionsUsed = [...extensionsUsed];

	return packGlb(json, bytes);
}

function solveGridAStar(
	grid: Uint8Array,
	cols: number,
	rows: number,
	start: [number, number],
	goal: [number, number],
	cellToWorld: (cx: number, cz: number) => V3
): { reachable: boolean; distanceMeters: number; waypoints: V3[] } {
	const total = cols * rows;
	const sIdx = start[1] * cols + start[0];
	const gIdx = goal[1] * cols + goal[0];
	if (!grid[sIdx] || !grid[gIdx]) return { reachable: false, distanceMeters: 0, waypoints: [] };

	const gScore = new Float32Array(total).fill(Infinity);
	const parent = new Int32Array(total).fill(-1);
	const closed = new Uint8Array(total);
	gScore[sIdx] = 0;
	const open: number[] = [sIdx];
	const dirs = [
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1]
	];

	while (open.length > 0) {
		let bestI = 0;
		let bestF = Infinity;
		for (let i = 0; i < open.length; i++) {
			const idx = open[i];
			const cx = idx % cols;
			const cz = (idx / cols) | 0;
			const f = gScore[idx] + Math.abs(cx - goal[0]) + Math.abs(cz - goal[1]);
			if (f < bestF) {
				bestF = f;
				bestI = i;
			}
		}
		const cur = open[bestI];
		open[bestI] = open[open.length - 1];
		open.pop();
		if (cur === gIdx) break;
		if (closed[cur]) continue;
		closed[cur] = 1;

		const cx = cur % cols;
		const cz = (cur / cols) | 0;
		for (const [ox, oz] of dirs) {
			const tx = cx + ox;
			const tz = cz + oz;
			if (tx < 0 || tz < 0 || tx >= cols || tz >= rows) continue;
			const nIdx = tz * cols + tx;
			if (!grid[nIdx] || closed[nIdx]) continue;
			const tent = gScore[cur] + 1;
			if (tent < gScore[nIdx]) {
				gScore[nIdx] = tent;
				parent[nIdx] = cur;
				open.push(nIdx);
			}
		}
	}

	if (!Number.isFinite(gScore[gIdx])) return { reachable: false, distanceMeters: 0, waypoints: [] };

	const cells: [number, number][] = [];
	let cur = gIdx;
	while (cur >= 0) {
		cells.push([cur % cols, (cur / cols) | 0]);
		cur = parent[cur];
	}
	cells.reverse();

	const waypoints = cells.map(([cx, cz]) => cellToWorld(cx, cz));
	let dist = 0;
	for (let i = 1; i < waypoints.length; i++) {
		dist += Math.hypot(
			waypoints[i][0] - waypoints[i - 1][0],
			waypoints[i][2] - waypoints[i - 1][2]
		);
	}
	return {
		reachable: true,
		distanceMeters: Number(dist.toFixed(2)),
		waypoints
	};
}

/**
 * Solve and construct a complete playable 3D modular dungeon / interior level with auto-carved
 * doorways, `KHR_lights_punctual` lighting, indoor walkable NavMesh, A* connectivity proof,
 * Godot 4 `.tscn`, and standalone playable HTML5 3D explorer.
 */
export function buildDungeon(spec: DungeonSpec): BuiltDungeon {
	if (spec.format !== 'clayform-dungeon/1') {
		throw new Error(`expected format "clayform-dungeon/1", got "${String((spec as any).format)}"`);
	}
	const theme = spec.theme ?? 'crypt';
	const pal = THEME_PALETTES[theme] ?? THEME_PALETTES.crypt;
	const cols = Math.max(14, Math.min(48, Math.round(spec.gridCols ?? 22)));
	const rows = Math.max(14, Math.min(48, Math.round(spec.gridRows ?? 22)));
	const targetRooms = Math.max(3, Math.min(12, Math.round(spec.rooms ?? 5)));
	const tile = Math.max(1.5, Math.min(5.0, spec.tileSize ?? 2.4));
	const wallH = Math.max(2.0, Math.min(6.0, spec.wallHeight ?? 2.9));
	const rng = mulberry32(spec.seed ?? 101);

	const x0 = -cols * tile * 0.5;
	const z0 = -rows * tile * 0.5;
	const cellToWorld = (cx: number, cz: number, y = 0): V3 => [
		Number((x0 + (cx + 0.5) * tile).toFixed(3)),
		Number(y.toFixed(3)),
		Number((z0 + (cz + 0.5) * tile).toFixed(3))
	];

	// 0 = void, 1 = room floor, 2 = corridor floor
	const cells = new Uint8Array(cols * rows);
	const roomSpecs: { x: number; z: number; w: number; h: number }[] = [];

	for (let attempt = 0; attempt < targetRooms * 45 && roomSpecs.length < targetRooms; attempt++) {
		const rw = 3 + Math.floor(rng() * 3); // 3..5 tiles
		const rh = 3 + Math.floor(rng() * 3);
		const rx = 1 + Math.floor(rng() * Math.max(1, cols - rw - 2));
		const rz = 1 + Math.floor(rng() * Math.max(1, rows - rh - 2));

		const overlaps = roomSpecs.some(
			(r) => rx - 1 < r.x + r.w && rx + rw + 1 > r.x && rz - 1 < r.z + r.h && rz + rh + 1 > r.z
		);
		if (overlaps) continue;
		roomSpecs.push({ x: rx, z: rz, w: rw, h: rh });
		for (let zz = rz; zz < rz + rh; zz++) {
			for (let xx = rx; xx < rx + rw; xx++) {
				cells[zz * cols + xx] = 1;
			}
		}
	}

	// Fallback guarantee: at least 3 rooms even on cramped grids
	if (roomSpecs.length < 3) {
		const defaults = [
			{ x: 1, z: 1, w: 3, h: 3 },
			{ x: Math.floor(cols * 0.42), z: Math.floor(rows * 0.42), w: 4, h: 4 },
			{ x: cols - 5, z: rows - 5, w: 3, h: 3 }
		];
		for (const d of defaults) {
			if (roomSpecs.length >= 3) break;
			roomSpecs.push(d);
			for (let zz = d.z; zz < d.z + d.h; zz++) {
				for (let xx = d.x; xx < d.x + d.w; xx++) {
					cells[zz * cols + xx] = 1;
				}
			}
		}
	}

	// Sort rooms diagonally top-left -> bottom-right so room[0] = spawn and room[last] = exit
	roomSpecs.sort((a, b) => a.x + a.z - (b.x + b.z));

	const rooms: DungeonRoom[] = roomSpecs.map((r, idx) => {
		const cx = Math.floor(r.x + r.w * 0.5);
		const cz = Math.floor(r.z + r.h * 0.5);
		const role: DungeonRoom['role'] =
			idx === 0
				? 'spawn'
				: idx === roomSpecs.length - 1
					? 'exit'
					: idx % 2 === 1
						? 'treasure'
						: 'combat';
		return {
			id: idx + 1,
			role,
			x: r.x,
			z: r.z,
			w: r.w,
			h: r.h,
			centerCell: [cx, cz],
			centerWorld: cellToWorld(cx, cz, 0)
		};
	});

	// Connect rooms via Prim's Minimum Spanning Tree + 1 loop edge for tactical flanking
	const carveCorridor = (a: [number, number], b: [number, number]) => {
		let [cx, cz] = a;
		const [tx, tz] = b;
		while (cx !== tx) {
			if (cells[cz * cols + cx] === 0) cells[cz * cols + cx] = 2;
			cx += cx < tx ? 1 : -1;
		}
		while (cz !== tz) {
			if (cells[cz * cols + cx] === 0) cells[cz * cols + cx] = 2;
			cz += cz < tz ? 1 : -1;
		}
		if (cells[cz * cols + cx] === 0) cells[cz * cols + cx] = 2;
	};

	const connected = new Set<number>([0]);
	while (connected.size < rooms.length) {
		let bestFrom = 0;
		let bestTo = -1;
		let bestDist = Infinity;
		for (const i of connected) {
			for (let j = 0; j < rooms.length; j++) {
				if (connected.has(j)) continue;
				const d =
					Math.abs(rooms[i].centerCell[0] - rooms[j].centerCell[0]) +
					Math.abs(rooms[i].centerCell[1] - rooms[j].centerCell[1]);
				if (d < bestDist) {
					bestDist = d;
					bestFrom = i;
					bestTo = j;
				}
			}
		}
		if (bestTo < 0) break;
		carveCorridor(rooms[bestFrom].centerCell, rooms[bestTo].centerCell);
		connected.add(bestTo);
	}
	if (rooms.length >= 4) {
		carveCorridor(rooms[1].centerCell, rooms[rooms.length - 1].centerCell);
	}

	// Build modular architecture geometry + doorway arches + pillars
	const arch = new MeshAccumulator();
	const wallThick = tile * 0.14;
	const floorThick = 0.18;
	let walkableCells = 0;

	const isOpen = (cx: number, cz: number): boolean => {
		if (cx < 0 || cz < 0 || cx >= cols || cz >= rows) return false;
		return cells[cz * cols + cx] > 0;
	};

	for (let cz = 0; cz < rows; cz++) {
		for (let cx = 0; cx < cols; cx++) {
			const kind = cells[cz * cols + cx];
			if (kind === 0) continue;
			walkableCells++;

			const [wx, , wz] = cellToWorld(cx, cz, 0);
			const checker = (cx + cz) % 2 === 0;
			const floorCol = kind === 2 ? pal.corridor : checker ? pal.floorA : pal.floorB;
			arch.addBox(wx, -floorThick * 0.5, wz, tile * 0.99, floorThick, tile * 0.99, floorCol);

			// Perimeter walls on any neighbor that is void (0)
			const nNorth = isOpen(cx, cz - 1);
			const nSouth = isOpen(cx, cz + 1);
			const nWest = isOpen(cx - 1, cz);
			const nEast = isOpen(cx + 1, cz);

			if (!nNorth) {
				arch.addBox(wx, wallH * 0.5, wz - tile * 0.5 + wallThick * 0.5, tile, wallH, wallThick, pal.wall);
			} else if (kind === 1 && cells[(cz - 1) * cols + cx] === 2) {
				// Carved doorway lintel arch between room and corridor!
				arch.addBox(wx, wallH - 0.25, wz - tile * 0.5, tile * 0.96, 0.5, wallThick * 1.3, pal.trim);
			}

			if (!nSouth) {
				arch.addBox(wx, wallH * 0.5, wz + tile * 0.5 - wallThick * 0.5, tile, wallH, wallThick, pal.wall);
			} else if (kind === 1 && cells[(cz + 1) * cols + cx] === 2) {
				arch.addBox(wx, wallH - 0.25, wz + tile * 0.5, tile * 0.96, 0.5, wallThick * 1.3, pal.trim);
			}

			if (!nWest) {
				arch.addBox(wx - tile * 0.5 + wallThick * 0.5, wallH * 0.5, wz, wallThick, wallH, tile, pal.wall);
			} else if (kind === 1 && cells[cz * cols + (cx - 1)] === 2) {
				arch.addBox(wx - tile * 0.5, wallH - 0.25, wz, wallThick * 1.3, 0.5, tile * 0.96, pal.trim);
			}

			if (!nEast) {
				arch.addBox(wx + tile * 0.5 - wallThick * 0.5, wallH * 0.5, wz, wallThick, wallH, tile, pal.wall);
			} else if (kind === 1 && cells[cz * cols + (cx + 1)] === 2) {
				arch.addBox(wx + tile * 0.5, wallH - 0.25, wz, wallThick * 1.3, 0.5, tile * 0.96, pal.trim);
			}
		}
	}

	// Add corner pillars, punctual lights, and room props (avoiding room centerCell so A* never blocks!)
	const lights: SceneLight[] = [];
	const placedProps: BuiltDungeon['placedProps'] = [];
	const propObstacleCells = new Set<number>();
	const builtPropCache = new Map<string, Build>();

	const getPropBuild = (tplId: string): Build => {
		let b = builtPropCache.get(tplId);
		if (!b) {
			const tpl = TEMPLATES.find((t) => t.id === tplId) ?? TEMPLATES[0];
			b = buildScene(tpl.scene, { resolution: 34 });
			builtPropCache.set(tplId, b);
		}
		return b;
	};

	for (const room of rooms) {
		// Corner trim pillars inside each room
		const corners: [number, number][] = [
			[x0 + room.x * tile + wallThick, z0 + room.z * tile + wallThick],
			[x0 + (room.x + room.w) * tile - wallThick, z0 + room.z * tile + wallThick],
			[x0 + room.x * tile + wallThick, z0 + (room.z + room.h) * tile - wallThick],
			[x0 + (room.x + room.w) * tile - wallThick, z0 + (room.z + room.h) * tile - wallThick]
		];
		for (const [px, pz] of corners) {
			arch.addBox(px, wallH * 0.52, pz, wallThick * 1.6, wallH * 1.04, wallThick * 1.6, pal.trim);
		}

		// Punctual room sconce / overhead light (glTF KHR_lights_punctual max 16)
		if (lights.length < 14) {
			lights.push({
				id: `room_light_${room.id}`,
				type: 'point',
				color: pal.lightHex,
				intensity: 18,
				range: tile * Math.max(room.w, room.h) * 1.4,
				position: [room.centerWorld[0], Number((wallH * 0.82).toFixed(2)), room.centerWorld[2]]
			});
		}

		// Place props in corner interior cell of treasure/combat rooms (never blocking center or doorways)
		if (room.role === 'treasure' || room.role === 'combat') {
			const propCellX = room.x;
			const propCellZ = room.z;
			// Ensure none of its 4 neighbors is a corridor doorway
			const nearCorridor =
				cells[Math.max(0, propCellZ - 1) * cols + propCellX] === 2 ||
				cells[propCellZ * cols + Math.max(0, propCellX - 1)] === 2;
			if (!nearCorridor && (propCellX !== room.centerCell[0] || propCellZ !== room.centerCell[1])) {
				const tplId = room.role === 'treasure' ? pal.treasureProp : pal.combatProp;
				placedProps.push({
					id: `${room.role}_${room.id}`,
					templateId: tplId,
					position: cellToWorld(propCellX, propCellZ, 0),
					rotationY: 45
				});
				propObstacleCells.add(propCellZ * cols + propCellX);
			}
		}
	}

	// Build indoor walkable NavMesh (every open cell not occupied by a solid prop)
	const navWalkable = new Uint8Array(cols * rows);
	const navPos: number[] = [];
	const navCol: number[] = [];
	const navIdx: number[] = [];

	for (let cz = 0; cz < rows; cz++) {
		for (let cx = 0; cx < cols; cx++) {
			const cellIdx = cz * cols + cx;
			if (cells[cellIdx] === 0 || propObstacleCells.has(cellIdx)) continue;
			navWalkable[cellIdx] = 1;
			const [wx, , wz] = cellToWorld(cx, cz, 0.03);
			const h = tile * 0.48;
			const base = navPos.length / 3;
			navPos.push(
				wx - h, 0.03, wz - h,
				wx - h, 0.03, wz + h,
				wx + h, 0.03, wz + h,
				wx + h, 0.03, wz - h
			);
			for (let k = 0; k < 4; k++) navCol.push(0.15, 0.72, 0.48);
			navIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
		}
	}

	// Verify 100% room connectivity & spawn -> exit A* path
	const spawnRoom = rooms[0];
	const exitRoom = rooms[rooms.length - 1];
	let allRoomsConnected = true;
	for (let i = 1; i < rooms.length; i++) {
		const check = solveGridAStar(navWalkable, cols, rows, spawnRoom.centerCell, rooms[i].centerCell, (cx, cz) =>
			cellToWorld(cx, cz, 0.05)
		);
		if (!check.reachable) allRoomsConnected = false;
	}
	const exitPath = solveGridAStar(navWalkable, cols, rows, spawnRoom.centerCell, exitRoom.centerCell, (cx, cz) =>
		cellToWorld(cx, cz, 0.05)
	);

	const archBuilt = arch.build();
	const glbMeshNodes: GlbMeshNodeInput[] = [
		{
			name: 'DungeonArchitecture',
			positions: archBuilt.positions,
			normals: archBuilt.normals,
			colors: archBuilt.colors,
			indices: archBuilt.indices
		}
	];

	for (const pr of placedProps) {
		const b = getPropBuild(pr.templateId);
		const m0 = b.meshes[0];
		if (m0) {
			glbMeshNodes.push({
				name: `Prop_${pr.id}`,
				positions: m0.positions,
				normals: m0.normals,
				colors: m0.colors,
				indices: m0.indices,
				translation: pr.position,
				rotationYDeg: pr.rotationY
			});
		}
	}

	const spawnPoint = spawnRoom.centerWorld;
	const exitPoint = exitRoom.centerWorld;
	const markers: { name: string; position: V3 }[] = [
		{ name: 'SPAWN_player', position: spawnPoint },
		{ name: 'TRIGGER_exit', position: exitPoint }
	];
	rooms
		.filter((r) => r.role === 'combat')
		.forEach((r, idx) => {
			markers.push({ name: `SPAWN_enemy_${idx + 1}`, position: r.centerWorld });
		});

	const glb = packDungeonGlb(spec.name, glbMeshNodes, markers, lights);

	const navPositions = new Float32Array(navPos);
	const navIndices = new Uint32Array(navIdx);
	const navNormals = geometricNormals(navPositions, navIndices);
	const navColors = new Float32Array(navCol);
	const navmeshGlb = packDungeonGlb(
		`${spec.name}_NavMesh`,
		[
			{
				name: 'WalkableNavMesh',
				positions: navPositions,
				normals: navNormals,
				colors: navColors,
				indices: navIndices
			}
		],
		[],
		[]
	);

	const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'dungeon';
	const [lr, lg, lb] = hexToRgb(pal.lightHex);
	const godotLights = lights
		.map(
			(l, i) => `[node name="TorchLight_${i + 1}" type="OmniLight3D" parent="."]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, ${l.position?.[0] ?? 0}, ${l.position?.[1] ?? 2.2}, ${l.position?.[2] ?? 0})
light_color = Color(${lr.toFixed(3)}, ${lg.toFixed(3)}, ${lb.toFixed(3)}, 1)
light_energy = 1.8
omni_range = ${(l.range ?? 8).toFixed(2)}`
		)
		.join('\n\n');

	const godotTscn = `[gd_scene load_steps=4 format=3]

[ext_resource type="PackedScene" path="res://${slug}.glb" id="1_dungeon"]
[ext_resource type="PackedScene" path="res://${slug}_navmesh.glb" id="2_nav"]

[sub_resource type="NavigationMesh" id="NavigationMesh_1"]

[node name="${spec.name.replace(/[^a-zA-Z0-9_]/g, '') || 'DungeonLevel'}" type="Node3D"]

[node name="Architecture" parent="." instance=ExtResource("1_dungeon")]

[node name="NavigationRegion3D" type="NavigationRegion3D" parent="."]
navigation_mesh = SubResource("NavigationMesh_1")

[node name="NavMeshSource" parent="NavigationRegion3D" instance=ExtResource("2_nav")]

[node name="SPAWN_player" type="Marker3D" parent="."]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, ${spawnPoint[0]}, ${spawnPoint[1]}, ${spawnPoint[2]})

[node name="TRIGGER_exit" type="Marker3D" parent="."]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, ${exitPoint[0]}, ${exitPoint[1]}, ${exitPoint[2]})

${godotLights}
`;

	// Embed base64 GLB into a standalone zero-install HTML5 3D dungeon explorer
	let binStr = '';
	for (let i = 0; i < glb.length; i++) binStr += String.fromCharCode(glb[i]);
	const b64 = typeof btoa === 'function' ? btoa(binStr) : Buffer.from(glb).toString('base64');

	const playableHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${spec.name} — Clayform Playable 3D Dungeon</title>
<style>
  html, body { margin: 0; height: 100%; background: #0f172a; color: #f8fafc; font-family: system-ui, sans-serif; overflow: hidden; }
  #hud { position: fixed; top: 14px; left: 14px; background: rgba(15,23,42,0.84); border: 1px solid rgba(148,163,184,0.28); border-radius: 10px; padding: 10px 14px; font-size: 13px; z-index: 10; }
  #hud strong { display: block; font-size: 14px; margin-bottom: 3px; }
  canvas { display: block; width: 100%; height: 100%; }
</style>
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
  }
}
</script>
</head>
<body>
<div id="hud">
  <strong>${spec.name} (${rooms.length} Rooms · A* Verified ${exitPath.distanceMeters}m)</strong>
  <span>Drag to orbit · Scroll to zoom · WASD to move explorer marker</span>
</div>
<canvas id="c"></canvas>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f172a');
scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.9));

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(16, 20, 18);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;

const player = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.32, 0.75, 6, 12),
  new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 })
);
player.position.set(${spawnPoint[0]}, 0.7, ${spawnPoint[2]});
scene.add(player);

const raw = atob('${b64}');
const bytes = new Uint8Array(raw.length);
for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
new GLTFLoader().parse(bytes.buffer, '', (gltf) => {
  scene.add(gltf.scene);
});

const keys = new Set();
window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  const spd = 0.12;
  if (keys.has('w')) player.position.z -= spd;
  if (keys.has('s')) player.position.z += spd;
  if (keys.has('a')) player.position.x -= spd;
  if (keys.has('d')) player.position.x += spd;
  controls.update();
  renderer.render(scene, camera);
}
animate();
</script>
</body>
</html>`;

	return {
		spec,
		theme,
		gridCols: cols,
		gridRows: rows,
		tileSize: tile,
		rooms,
		walkableCells,
		allRoomsConnected,
		exitPath,
		placedProps,
		lights,
		spawnPoint,
		exitPoint,
		glb,
		navmeshGlb,
		godotTscn,
		playableHtml,
		stats: {
			architectureTriangles: archBuilt.indices.length / 3,
			navmeshTriangles: navIndices.length / 3,
			propCount: placedProps.length,
			lightCount: lights.length
		}
	};
}
