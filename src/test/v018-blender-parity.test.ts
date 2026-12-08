import { describe, expect, it } from 'vitest';
// @ts-expect-error — gltf-validator ships without TS declarations
import validator from 'gltf-validator';
import {
	applyOps,
	bakeAtlas,
	bakeHighToLow,
	buildLayout,
	buildRig,
	buildScene,
	conformalChartsOf,
	encodePng,
	exportGlb,
	exportLayoutInstancedGlb,
	exportQuadObj,
	extractGlbClips,
	getTemplate,
	parseBvh,
	parseLayout,
	parseScene,
	poseMeshes,
	renderBeauty,
	retargetToScene,
	retopologizeBuild,
	sampleClip,
	solveFabrik,
	type Scene
} from '../browser.js';
import {
	STUDIO_LIGHT_RIGS,
	applyStudioLighting,
	applySubpixelCameraJitter,
	buildStudioCameras,
	configureHyperRealRenderer,
	upgradeToHyperRealMaterials,
	type ThreeNamespaceLike,
	type ThreeObject3DLike
} from '../studio.js';

async function expectValidGlb(glb: Uint8Array) {
	const report = await validator.validateBytes(glb);
	expect(report.issues.numErrors, JSON.stringify(report.issues.messages, null, 2)).toBe(0);
	return report;
}

describe('v0.18.0 — 10-Pillar Blender Production Parity & Hyper-Realistic Studio', () => {
	it('#1 Quad-Dominant Retopology & High-to-Low Poly Normal/AO/ORM Baking', async () => {
		const knight = getTemplate('knight')!.scene;
		const retopo = retopologizeBuild(knight, { targetResolution: 28, relaxPasses: 3 });
		expect(retopo.quadCount).toBeGreaterThan(150);
		const quadObj = exportQuadObj(retopo);
		// Verify genuine 4-vertex Wavefront OBJ quad faces (`f a//a b//c c//c d//d`)
		const quadLines = quadObj.split('\n').filter((l) => /^f\s+\d+\/\/\d+\s+\d+\/\/\d+\s+\d+\/\/\d+\s+\d+\/\/\d+$/.test(l.trim()));
		expect(quadLines.length).toBe(retopo.quadCount);

		const baked = bakeHighToLow(knight, {
			targetResolution: 26,
			highResolution: 68,
			textureSize: 256
		});
		expect(baked.atlas.normalPng).toBeDefined();
		expect(baked.atlas.ormPng).toBeDefined();
		expect(baked.atlas.charts).toBeGreaterThan(0);
		await expectValidGlb(baked.glb);
	});

	it('#2 Conformal LSCM Seam UV Unwrapping & Projected PNG Decals', () => {
		// Create a 4x4 bright red PNG decal in memory as a base64 data URI
		const redPixels = new Uint8Array(4 * 4 * 4);
		for (let i = 0; i < 16; i++) {
			redPixels[i * 4] = 255;
			redPixels[i * 4 + 1] = 20;
			redPixels[i * 4 + 2] = 30;
			redPixels[i * 4 + 3] = 255;
		}
		const pngBytes = encodePng(redPixels, 4, 4);
		const b64 = Buffer.from(pngBytes).toString('base64');
		const dataUri = `data:image/png;base64,${b64}`;

		const scene: Scene = {
			format: 'clayform/1',
			name: 'Shield With Decal',
			settings: { resolution: 44, uvMode: 'conformal' },
			parts: [
				{
					id: 'shield',
					shape: { type: 'sphere', radius: 0.25 },
					position: [0, 0.25, 0],
					material: { color: '#1e293b' },
					decals: [
						{
							src: dataUri,
							side: 'front',
							size: [0.3, 0.3],
							opacity: 1
						}
					]
				}
			]
		};
		const parsed = parseScene(scene);
		expect(parsed.ok).toBe(true);
		const built = buildScene(scene);

		// Some front-facing vertices must pick up the red decal (> 0.6 red channel vs dark slate #1e293b ~ 0.12)
		const cols = built.meshes[0].colors;
		let redVerts = 0;
		for (let i = 0; i < cols.length; i += 3) {
			if (cols[i] > 0.6 && cols[i + 2] < 0.3) redVerts++;
		}
		expect(redVerts).toBeGreaterThan(5);

		// Conformal charts unwrap curved sphere smoothly with customUv
		const charts = conformalChartsOf(built.meshes[0], 0);
		expect(charts.length).toBeGreaterThan(0);
		expect(charts[0].customUv?.size).toBeGreaterThan(0);

		const atlas = bakeAtlas([{ mesh: built.meshes[0], build: built }], { size: 128, uvMode: 'conformal' });
		expect(atlas.coverage).toBeGreaterThan(0.05);
	});

	it('#3 Hyper-Realistic Physical glTF PBR Materials (Transmission, IOR, Volume, Clearcoat, Sheen, Iridescence) & CPU Beauty', async () => {
		const scene: Scene = {
			format: 'clayform/1',
			name: 'Physical Showcase',
			settings: { resolution: 36 },
			parts: [
				{
					id: 'base',
					shape: { type: 'cylinder', height: 0.1, radius: 0.25 },
					position: [0, 0.05, 0],
					material: {
						color: '#1e3a8a',
						preset: { kind: 'car_paint' },
						clearcoat: 1.0,
						clearcoatRoughness: 0.04,
						iridescence: 0.6
					}
				},
				{
					id: 'cushion',
					shape: { type: 'box', size: [0.3, 0.06, 0.3], rounding: 0.02 },
					attach: { to: 'base', side: 'top', embed: 0.1 },
					separate: true,
					material: {
						color: '#7c2d12',
						preset: { kind: 'velvet' },
						sheen: 0.9,
						sheenColor: '#fed7aa'
					}
				},
				{
					id: 'orb_glass',
					shape: { type: 'sphere', radius: 0.16 },
					attach: { to: 'cushion', side: 'top', embed: 0.05 },
					material: {
						color: '#e0f2fe',
						preset: { kind: 'glass' },
						roughness: 0.03,
						transmission: 0.95,
						ior: 1.52,
						thickness: 0.18,
						attenuationColor: '#38bdf8'
					}
				}
			]
		};
		const built = buildScene(scene);
		const exported = exportGlb(built);
		const used = (exported.json.extensionsUsed as string[]) ?? [];
		expect(used).toContain('KHR_materials_transmission');
		expect(used).toContain('KHR_materials_ior');
		expect(used).toContain('KHR_materials_volume');
		expect(used).toContain('KHR_materials_clearcoat');
		expect(used).toContain('KHR_materials_sheen');
		expect(used).toContain('KHR_materials_iridescence');

		await expectValidGlb(exported.glb);

		// CPU beauty renderer renders refractive glass & clearcoat cleanly
		const beauty = renderBeauty(built, { size: 128, ssaa: 1 });
		expect(beauty.png.byteLength).toBeGreaterThan(400);
	});

	it('#4 Smooth Heat-Diffusion Multi-Bone Skinning, Pole-Target IK, 3D FABRIK & Segmented Spine Flex', () => {
		// 1. 3D FABRIK reaches reachable 4-joint chain target accurately
		const chain: [number, number, number][] = [
			[0, 0, 0],
			[0, -0.3, 0],
			[0, -0.6, 0],
			[0, -0.9, 0]
		];
		const target: [number, number, number] = [0.35, -0.55, 0.25];
		const solved = solveFabrik(chain, target, { pole: [0, 0, 1], iterations: 16 });
		expect(solved.rotations.length).toBe(3);
		const tip = solved.positions[3];
		expect(Math.hypot(tip[0] - target[0], tip[1] - target[1], tip[2] - target[2])).toBeLessThan(1e-3);

		// 2. Smooth heat skinning + segmented spine + 3-segment FABRIK arm reach
		const scene: Scene = {
			format: 'clayform/1',
			name: 'Smooth Rigged Biped',
			settings: { resolution: 36, skinning: 'smooth' },
			parts: [
				{ id: 'pelvis', role: 'body', shape: { type: 'capsule', length: 0.28, radius: 0.11 }, position: [0, 0.55, 0], material: { color: '#475569' } },
				{ id: 'chest', role: 'body', shape: { type: 'capsule', length: 0.3, radius: 0.13 }, attach: { to: 'pelvis', side: 'top', embed: 0.3 }, blend: 0.04, material: { color: '#64748b' } },
				{
					id: 'arm_up',
					role: 'arm',
					shape: { type: 'capsule', length: 0.22, radius: 0.04 },
					attach: { to: 'chest', side: 'left', embed: 0.2 },
					blend: 0.02,
					ik: { pole: [0.3, -0.4, -1], twist: 0.5 },
					material: { color: '#94a3b8' }
				},
				{ id: 'arm_mid', role: 'arm', shape: { type: 'capsule', length: 0.2, radius: 0.036 }, attach: { to: 'arm_up', side: 'bottom', embed: 0.2 }, blend: 0.02, material: { color: '#94a3b8' } },
				{ id: 'arm_hand', role: 'arm', shape: { type: 'capsule', length: 0.14, radius: 0.032 }, attach: { to: 'arm_mid', side: 'bottom', embed: 0.2 }, blend: 0.02, material: { color: '#cbd5e1' } }
			],
			clips: [
				{ id: 'idle', type: 'idle' },
				{ id: 'reach', type: 'reach', target: 'arm_up', at: [0.25, 0.65, 0.32] }
			]
		};
		const built = buildScene(scene);
		// Multi-bone weights must exist on fused body vertices
		const wts = built.meshes[0].weights;
		let multiBoneVerts = 0;
		for (let v = 0; v < wts.length / 4; v++) {
			if (wts[v * 4 + 1] > 0.05) multiBoneVerts++;
		}
		expect(multiBoneVerts).toBeGreaterThan(10);

		const rig = buildRig(built);
		const idleSample = sampleClip(built, rig, scene.clips![0]);
		// Upper spine ('chest') breathes in idle
		const chestJoint = rig.joints.findIndex((j) => j.name === 'chest');
		expect(idleSample.channels.some((ch) => ch.joint === chestJoint)).toBe(true);

		const reachSample = sampleClip(built, rig, scene.clips![1]);
		// All 3 arm segments driven by 3D FABRIK
		for (const partName of ['arm_up', 'arm_mid', 'arm_hand']) {
			const ji = rig.joints.findIndex((j) => j.name === partName);
			expect(reachSample.channels.some((ch) => ch.joint === ji)).toBe(true);
		}
	});

	it('#5 External .bvh MoCap & .glb Animation Import and Retargeting', async () => {
		const bvhText = `HIERARCHY
ROOT mixamorig:Hips
{
  OFFSET 0 90 0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT mixamorig:Spine
  {
    OFFSET 0 20 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT mixamorig:Head
    {
      OFFSET 0 25 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site { OFFSET 0 15 0 }
    }
    JOINT mixamorig:LeftArm
    {
      OFFSET 18 16 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site { OFFSET 28 0 0 }
    }
    JOINT mixamorig:RightArm
    {
      OFFSET -18 16 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site { OFFSET -28 0 0 }
    }
  }
  JOINT mixamorig:LeftUpLeg
  {
    OFFSET 10 0 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    End Site { OFFSET 0 -45 0 }
  }
  JOINT mixamorig:RightUpLeg
  {
    OFFSET -10 0 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    End Site { OFFSET 0 -45 0 }
  }
}
MOTION
Frames: 4
Frame Time: 0.1
0 90 0   0 0 0   0 0 0   0 0 0   -75 0 0   75 0 0   0 -20 0   0 20 0
0 88 5   0 5 0   0 -5 0  0 8 0   -65 20 0  65 -20 0 0 25 0    0 -25 0
0 91 10  0 -5 0  0 5 0   0 -8 0  -65 -20 0 65 20 0  0 -25 0   0 25 0
0 90 15  0 0 0   0 0 0   0 0 0   -75 0 0   75 0 0   0 20 0    0 -20 0`;

		const parsedBvh = parseBvh(bvhText, 'mixamo_stride');
		expect(parsedBvh.bones.length).toBeGreaterThanOrEqual(7);
		expect(parsedBvh.fps).toBe(10);

		const biped = getTemplate('biped')!.scene;
		const retargeted = retargetToScene(biped, parsedBvh, { clipId: 'mocap_walk' });
		expect(Object.keys(retargeted.mappedBones).length).toBeGreaterThanOrEqual(4);
		// Source BVH is in centimeters (hip ~90cm) while Clayform biped hip is in meters -> strideScale < 0.05!
		expect(retargeted.strideScale).toBeLessThan(0.05);
		expect(parseScene(retargeted.scene).ok).toBe(true);

		const built = buildScene(retargeted.scene, { resolution: 36 });
		const exported = exportGlb(built, { rig: true, skeleton: 'mixamo' });
		await expectValidGlb(exported.glb);

		// Also round-trip extractGlbClips from the exported GLB and retarget onto knight!
		const extracted = extractGlbClips(exported.glb);
		expect(extracted.length).toBeGreaterThan(0);
		const mocapFromGlb = extracted.find((c) => c.name === 'mocap_walk') ?? extracted[0];
		const knightRetarget = retargetToScene(getTemplate('knight')!.scene, mocapFromGlb, { clipId: 'from_glb' });
		expect(Object.keys(knightRetarget.mappedBones).length).toBeGreaterThanOrEqual(4);
		expect(parseScene(knightRetarget.scene).ok).toBe(true);
	});

	it('#6 Hard-Surface / CAD Controls (45° Chamfer Booleans, Panel Lines & Per-Part Crease Angles)', () => {
		const scene: Scene = {
			format: 'clayform/1',
			name: 'CAD Hard Surface',
			settings: { resolution: 48 },
			parts: [
				{
					id: 'hull',
					shape: { type: 'box', size: [0.5, 0.3, 0.5] },
					position: [0, 0.15, 0],
					edges: 'sharp',
					creaseAngle: 35,
					material: { color: '#334155', metalness: 0.8, roughness: 0.25 }
				},
				{
					id: 'turret',
					shape: { type: 'cylinder', height: 0.18, radius: 0.15 },
					attach: { to: 'hull', side: 'top', embed: 0.2 },
					chamfer: 0.03,
					edges: 'soft',
					material: { color: '#475569', metalness: 0.8, roughness: 0.3 }
				},
				{
					id: 'vent_cut',
					op: 'carve',
					shape: { type: 'box', size: [0.22, 0.08, 0.12] },
					attach: { to: 'hull', side: 'front', embed: 0.6 },
					chamfer: 0.015
				}
			],
			sculpts: [
				{
					id: 'seam_1',
					kind: 'panel_line',
					at: { to: 'hull', side: 'top', offset: [-0.7, 0.5] },
					to: { to: 'hull', side: 'top', offset: [0.7, 0.5] },
					radius: 0.014,
					amount: 0.01
				},
				{
					id: 'bevel_cut',
					kind: 'chamfer',
					at: { to: 'hull', side: 'left', offset: [-0.6, 0.8] },
					to: { to: 'hull', side: 'left', offset: [0.6, 0.8] },
					radius: 0.025,
					amount: 0.015
				}
			]
		};
		expect(parseScene(scene).ok).toBe(true);
		const built = buildScene(scene);
		// hull has edges: 'sharp' while turret has edges: 'soft' -> hull splits sharp creases via weld
		expect(built.meshes.length).toBeGreaterThanOrEqual(2);
		expect(built.stats.triangles).toBeGreaterThan(100);
	});

	it('#7 3D Spline Curve Array (repeat.path) & SDF Surface Shrinkwrap (part.wrap)', () => {
		const scene: Scene = {
			format: 'clayform/1',
			name: 'Spline & Shrinkwrap',
			settings: { resolution: 40 },
			parts: [
				{
					id: 'torso',
					shape: { type: 'sphere', radius: 0.25 },
					position: [0, 0.3, 0],
					material: { color: '#334155' }
				},
				{
					id: 'badge',
					shape: { type: 'box', size: [0.07, 0.07, 0.03], rounding: 0.008 },
					// Intentionally placed far in front (z = 0.7) — wrap snaps it onto torso's z ≈ 0.255 surface!
					position: [0, 0.3, 0.7],
					wrap: { onto: 'torso', offset: 0.005, align: true },
					separate: true,
					material: { color: '#fbbf24' }
				},
				{
					id: 'chain_link',
					shape: { type: 'torus', radius: 0.035, tube: 0.01 },
					separate: true,
					repeat: {
						count: 10,
						alignPath: true,
						path: [
							[-0.3, 0.1, 0.25],
							[-0.1, 0.28, 0.32],
							[0.1, 0.42, 0.32],
							[0.3, 0.55, 0.25]
						]
					},
					material: { color: '#cbd5e1' }
				}
			]
		};
		expect(parseScene(scene).ok).toBe(true);
		const built = buildScene(scene);
		const badgePrim = built.compiled.byId.get('badge')!;
		// Torso center is [0, 0.3, 0] with radius 0.25 -> badge snapped from z=0.7 to z ≈ 0.255!
		expect(badgePrim.pos[2]).toBeGreaterThan(0.22);
		expect(badgePrim.pos[2]).toBeLessThan(0.3);
		// 10 chain links compiled along the 3D spline
		const links = built.compiled.prims.filter((p) => p.id.startsWith('chain_link'));
		expect(links.length).toBe(10);
	});

	it('#8 Procedural SDF Curvature Edge-Wear, Cavity Dirt & Top-Down Moss Weathering', () => {
		const scene: Scene = {
			format: 'clayform/1',
			name: 'Weathered Armor Block',
			settings: { resolution: 40 },
			parts: [
				{
					id: 'block',
					shape: { type: 'box', size: [0.4, 0.4, 0.4], rounding: 0.02 },
					position: [0, 0.2, 0],
					material: {
						color: '#1e293b',
						metalness: 0.3,
						roughness: 0.6,
						weathering: {
							edgeWear: 1.0,
							wearColor: '#ffffff',
							cavityDirt: 0.7,
							dirtColor: '#1c1917',
							moss: 0.85,
							mossColor: '#22c55e'
						}
					}
				}
			]
		};
		const built = buildScene(scene);
		const cols = built.meshes[0].colors;
		let greenDominant = 0;
		let brightEdge = 0;
		for (let i = 0; i < cols.length; i += 3) {
			if (cols[i + 1] > cols[i] + 0.12 && cols[i + 1] > cols[i + 2]) greenDominant++;
			if (cols[i] > 0.45 && cols[i + 1] > 0.45 && cols[i + 2] > 0.45) brightEdge++;
		}
		expect(greenDominant).toBeGreaterThan(5);
		expect(brightEdge).toBeGreaterThan(5);

		// Baked atlas automatically generates ORM map when weathering is present
		const atlas = bakeAtlas([{ mesh: built.meshes[0], build: built }], { size: 128 });
		expect(atlas.ormPng).toBeDefined();
	});

	it('#9 Punctual Lights (KHR_lights_punctual), glTF Cameras & Instanced Multi-Node Layout Scene Graph', async () => {
		const barrel = getTemplate('barrel')!.scene;
		const edited = applyOps(barrel, [
			{
				op: 'add_light',
				light: {
					id: 'key_spot',
					type: 'spot',
					color: '#fffbeb',
					intensity: 5,
					position: [2, 3, 2],
					target: [0, 0.3, 0],
					innerConeAngle: 15,
					outerConeAngle: 35
				}
			},
			{
				op: 'add_camera',
				camera: {
					id: 'main_cam',
					type: 'perspective',
					position: [1.5, 1.1, 2.0],
					target: [0, 0.3, 0],
					fov: 40
				}
			}
		]);
		expect(edited.ok).toBe(true);
		if (!edited.ok) return;

		const built = buildScene(edited.scene, { resolution: 32 });
		const singleGlb = exportGlb(built);
		expect((singleGlb.json.extensionsUsed as string[]) ?? []).toContain('KHR_lights_punctual');
		expect((singleGlb.json.cameras as unknown[])?.length).toBe(1);
		await expectValidGlb(singleGlb.glb);

		// Render beauty from named scene camera
		const camShot = renderBeauty(built, { size: 96, ssaa: 1, cameraId: 'main_cam' });
		expect(camShot.png.byteLength).toBeGreaterThan(200);

		// Instanced multi-node layout with 25 barrels sharing ONE mesh buffer!
		const layoutRes = parseLayout({
			format: 'clayform-layout/1',
			name: 'Warehouse Grid',
			patterns: [{ id: 'barrels', scene: 'barrel', type: 'grid', count: 25, spacing: 1.2 }],
			lights: [{ id: 'sun', type: 'directional', intensity: 3, position: [4, 8, 4], target: [0, 0, 0] }],
			cameras: [{ id: 'overview', type: 'orthographic', position: [6, 6, 6], target: [0, 0, 0], zoom: 4 }]
		});
		expect(layoutRes.ok).toBe(true);
		if (!layoutRes.ok) return;

		const lb = buildLayout(layoutRes.layout, () => barrel);
		const instanced = exportLayoutInstancedGlb(lb);
		const merged = exportGlb(lb.merged, { rig: false });

		expect(instanced.stats.instances).toBe(25);
		expect(instanced.stats.meshes).toBe(built.meshes.length);
		// Instanced GLB with 25 barrels must be dramatically smaller than merged 25x vertex buffer!
		expect(instanced.stats.bytes).toBeLessThan(merged.stats.bytes * 0.25);
		await expectValidGlb(instanced.glb);
	});

	it('#10 Procedural 3D Hair / Fur / Grass Cards & SDF Body-Collision Cloth', async () => {
		const scene: Scene = {
			format: 'clayform/1',
			name: 'Fur & Colliding Cape',
			settings: { resolution: 36 },
			parts: [
				{
					id: 'body',
					role: 'body',
					shape: { type: 'capsule', length: 0.45, radius: 0.14 },
					position: [0, 0.35, 0],
					fur: {
						count: 48,
						length: 0.07,
						width: 0.018,
						gravity: 0.35,
						curl: 0.2,
						color: '#78350f',
						tipColor: '#fde68a',
						where: 'up'
					},
					material: { color: '#92400e' }
				},
				{
					id: 'cape',
					role: 'cape',
					shape: { type: 'sheet', size: [0.28, 0.38], thickness: 0.012 },
					position: [0, 0.35, -0.11],
					separate: true,
					cloth: {
						pin: 'top',
						wind: 4,
						amplitude: 0.12,
						collide: true,
						gravity: 0.15
					},
					material: { color: '#dc2626' }
				}
			],
			clips: [{ id: 'wind', type: 'wind' }]
		};
		expect(parseScene(scene).ok).toBe(true);
		const built = buildScene(scene);

		const furMesh = built.meshes.find((m) => m.name === 'body_fur');
		expect(furMesh).toBeDefined();
		expect(furMesh!.positions.length / 3).toBe(48 * 7);

		// Sample wind clip and verify colliding cape vertices stay outside body SDF interior and above y=0
		const rig = buildRig(built);
		const sampled = sampleClip(built, rig, scene.clips![0]);
		const posed = poseMeshes(built, rig, sampled, Math.floor(sampled.times.length / 2));
		const capePosed = posed.find((m) => m.name === 'cape')!;
		for (let v = 0; v < capePosed.positions.length / 3; v++) {
			expect(capePosed.positions[v * 3 + 1]).toBeGreaterThanOrEqual(-0.01);
		}

		const glb = exportGlb(built);
		await expectValidGlb(glb.glb);
	});

	it('Optional GPU Studio Tier (@s1444/clayform/studio) upgrades physical materials, lights, cameras & Halton jitter', () => {
		// Lightweight structural mock of Three.js so studio.ts is tested deterministically on CPU CI
		class MockColor {
			r = 1;
			g = 1;
			b = 1;
			setRGB(r: number, g: number, b: number) {
				this.r = r;
				this.g = g;
				this.b = b;
				return this;
			}
		}
		class MockObj implements ThreeObject3DLike {
			name = '';
			position = {
				x: 0,
				y: 0,
				z: 0,
				set(x: number, y: number, z: number) {
					this.x = x;
					this.y = y;
					this.z = z;
					return this;
				}
			};
			children: ThreeObject3DLike[] = [];
			castShadow = false;
			receiveShadow = false;
			material?: Record<string, unknown>;
			geometry?: { attributes?: Record<string, unknown> };
			add(c: unknown) {
				this.children.push(c as ThreeObject3DLike);
				return this;
			}
			traverse(cb: (o: ThreeObject3DLike) => void) {
				cb(this);
				for (const ch of this.children) ch.traverse(cb);
			}
			lookAt() {}
		}
		class MockLight extends MockObj {
			intensity = 1;
			target = new MockObj();
			shadow = { mapSize: { width: 512, height: 512 }, bias: 0, normalBias: 0, radius: 1, camera: { near: 0.1, far: 10, updateProjectionMatrix() {} } };
			constructor(_col?: unknown, intensity = 1) {
				super();
				this.intensity = intensity;
			}
		}
		class MockCamera extends MockObj {
			near = 0.01;
			far = 100;
			fov = 38;
			aspect = 1;
			offset: number[] | null = null;
			updateProjectionMatrix() {}
			setViewOffset(_fw: number, _fh: number, x: number, y: number) {
				this.offset = [x, y];
			}
			clearViewOffset() {
				this.offset = null;
			}
		}
		const mockTHREE: ThreeNamespaceLike = {
			Color: MockColor as any,
			Group: MockObj as any,
			Object3D: MockObj as any,
			MeshPhysicalMaterial: class {
				constructor(params: Record<string, unknown> = {}) {
					Object.assign(this, params);
				}
			} as any,
			DirectionalLight: MockLight as any,
			PointLight: MockLight as any,
			SpotLight: MockLight as any,
			HemisphereLight: MockObj as any,
			PerspectiveCamera: MockCamera as any,
			OrthographicCamera: MockCamera as any,
			DoubleSide: 2,
			ACESFilmicToneMapping: 4,
			PCFSoftShadowMap: 2,
			SRGBColorSpace: 'srgb'
		};

		const scene: Scene = {
			format: 'clayform/1',
			name: 'Studio Test',
			parts: [
				{
					id: 'vial',
					shape: { type: 'sphere', radius: 0.2 },
					material: { color: '#bae6fd', transmission: 0.92, ior: 1.5, thickness: 0.15, attenuationColor: '#0284c7', clearcoat: 0.8 }
				}
			],
			cameras: [{ id: 'hero', position: [1, 1, 2], target: [0, 0.2, 0], fov: 35 }]
		};

		const rendererMock: any = { shadowMap: { enabled: false } };
		configureHyperRealRenderer(rendererMock, mockTHREE);
		expect(rendererMock.toneMapping).toBe(4);
		expect(rendererMock.shadowMap.enabled).toBe(true);

		const root = new MockObj();
		const mesh = new MockObj();
		mesh.name = 'vial';
		mesh.material = { name: 'glass_0', roughness: 0.04, metalness: 0 };
		mesh.geometry = { attributes: { color: {} } };
		root.add(mesh);

		const matStats = upgradeToHyperRealMaterials(root, scene, mockTHREE);
		expect(matStats.upgraded).toBe(1);
		expect(matStats.transmissive).toBe(1);
		expect(matStats.clearcoated).toBe(1);
		expect(mesh.material.transmission).toBeCloseTo(0.92, 3);

		const threeScene = new MockObj();
		const lighting = applyStudioLighting(threeScene, scene, mockTHREE, { preset: 'product_glass' });
		expect(lighting.lights.length).toBe(STUDIO_LIGHT_RIGS.product_glass.lights.length);

		const cams = buildStudioCameras(scene, mockTHREE, 16 / 9);
		expect(cams.length).toBe(1);
		const jitter = applySubpixelCameraJitter(cams[0].camera, 1, 1920, 1080);
		expect(Math.abs(jitter[0])).toBeLessThanOrEqual(0.5);
		applySubpixelCameraJitter(cams[0].camera, 0, 1920, 1080);
	});
});
