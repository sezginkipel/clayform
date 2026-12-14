/**
 * `@s1444/clayform/studio` — Optional GPU Hyper-Realistic Rendering & Physical Studio Tier.
 *
 * Core `@s1444/clayform` and `@s1444/clayform/browser` remain 100% zero-GPU and isomorphic.
 * Import `@s1444/clayform/studio` alongside peer `three` (>= 0.160.0) in WebGL2 / WebGPU
 * apps, React Three Fiber, Threlte, or headless GPU capture pipelines to unlock:
 * - True screen-space refractive transmission, IOR, Beer-Lambert volume attenuation (`KHR_materials_transmission` + `volume`)
 * - Physical dual-lobe clearcoat (`car_paint`, `ceramic`), velvet cloth sheen, and thin-film iridescence
 * - Physical 2048px PCF soft-shadow light rigs (`STUDIO_LIGHT_RIGS`) & `scene.lights` / `scene.cameras` instantiation
 * - Sub-pixel Halton camera jitter accumulation for offline-grade supersampled studio captures
 */

import { compile, resolveColor, type Prim } from './core/compile.js';
import { presetPhysicalDefaults } from './core/materials.js';
import type { RGB, V3 } from './core/math.js';
import type { Scene, SceneCamera, SceneLight } from './core/schema.js';

/* ------------------------------------------- Structural Three.js Peer Types */
/* Structural interfaces keep core builds independent of a hard `three` install while remaining type-safe with `import * as THREE from 'three'`. */

export interface ThreeColorLike {
	setRGB(r: number, g: number, b: number): this;
}

export interface ThreeVector3Like {
	set(x: number, y: number, z: number): this;
	copy?(v: { x: number; y: number; z: number }): this;
}

export interface ThreeObject3DLike {
	name: string;
	position: ThreeVector3Like;
	castShadow?: boolean;
	receiveShadow?: boolean;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	material?: any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	geometry?: { attributes?: Record<string, any> };
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	add(...child: any[]): any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	remove?(...child: any[]): any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	traverse(cb: (obj: any) => void): void;
	lookAt?(x: number, y: number, z: number): void;
}

export interface ThreeLightLike extends ThreeObject3DLike {
	intensity: number;
	distance?: number;
	angle?: number;
	penumbra?: number;
	target?: ThreeObject3DLike;
	shadow?: {
		mapSize: { width: number; height: number };
		bias: number;
		normalBias?: number;
		radius?: number;
		camera?: {
			near: number;
			far: number;
			left?: number;
			right?: number;
			top?: number;
			bottom?: number;
			updateProjectionMatrix?: () => void;
		};
	};
}

export interface ThreeCameraLike extends ThreeObject3DLike {
	near: number;
	far: number;
	fov?: number;
	aspect?: number;
	updateProjectionMatrix(): void;
	setViewOffset?(fullWidth: number, fullHeight: number, x: number, y: number, width: number, height: number): void;
	clearViewOffset?(): void;
}

export interface ThreeRendererLike {
	toneMapping?: number;
	toneMappingExposure?: number;
	outputColorSpace?: string;
	shadowMap?: { enabled: boolean; type?: number };
}

export interface ThreeNamespaceLike {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	Color: new (...args: any[]) => ThreeColorLike;
	Group: new () => ThreeObject3DLike;
	Object3D: new () => ThreeObject3DLike;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	MeshPhysicalMaterial: new (params?: any) => any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	DirectionalLight: new (color?: any, intensity?: number) => ThreeLightLike;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	PointLight: new (color?: any, intensity?: number, distance?: number, decay?: number) => ThreeLightLike;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	SpotLight: new (color?: any, intensity?: number, distance?: number, angle?: number, penumbra?: number, decay?: number) => ThreeLightLike;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	HemisphereLight?: new (skyColor?: any, groundColor?: any, intensity?: number) => ThreeObject3DLike;
	PerspectiveCamera: new (fov?: number, aspect?: number, near?: number, far?: number) => ThreeCameraLike;
	OrthographicCamera: new (left: number, right: number, top: number, bottom: number, near?: number, far?: number) => ThreeCameraLike;
	DoubleSide?: number;
	FrontSide?: number;
	ACESFilmicToneMapping?: number;
	PCFSoftShadowMap?: number;
	SRGBColorSpace?: string;
}

/* ------------------------------------------- Studio Light Rigs */

export type StudioRigPreset = 'product_glass' | 'cinematic_rim' | 'turntable_hdri' | 'cyber_neon';

export const STUDIO_LIGHT_RIGS: Record<StudioRigPreset, { exposure: number; lights: SceneLight[] }> = {
	product_glass: {
		exposure: 1.22,
		lights: [
			{ id: 'key_softbox', type: 'directional', color: '#fff8ef', intensity: 3.4, position: [2.6, 4.2, 2.8], target: [0, 0.7, 0] },
			{ id: 'fill_cool', type: 'directional', color: '#cfe3ff', intensity: 1.35, position: [-3.0, 2.2, 1.8], target: [0, 0.6, 0] },
			{ id: 'caustic_rim', type: 'spot', color: '#ffffff', intensity: 6.5, position: [-0.8, 3.2, -2.6], target: [0, 0.8, 0], innerConeAngle: 18, outerConeAngle: 42 }
		]
	},
	cinematic_rim: {
		exposure: 1.15,
		lights: [
			{ id: 'warm_key', type: 'spot', color: '#ffd2a6', intensity: 8.0, position: [2.8, 3.4, 2.2], target: [0, 0.75, 0], innerConeAngle: 20, outerConeAngle: 44 },
			{ id: 'azure_back', type: 'directional', color: '#6ea8ff', intensity: 2.6, position: [-2.4, 2.6, -2.8], target: [0, 0.8, 0] },
			{ id: 'bounce_low', type: 'point', color: '#ffe6cc', intensity: 1.2, position: [0, 0.35, 1.8], range: 5 }
		]
	},
	turntable_hdri: {
		exposure: 1.18,
		lights: [
			{ id: 'sun_key', type: 'directional', color: '#fffaf2', intensity: 3.0, position: [3.0, 4.8, 3.2], target: [0, 0.6, 0] },
			{ id: 'sky_fill', type: 'directional', color: '#dce8ff', intensity: 1.4, position: [-3.2, 2.8, 1.5], target: [0, 0.5, 0] },
			{ id: 'back_kicker', type: 'directional', color: '#fff0dd', intensity: 1.6, position: [0.4, 2.5, -3.4], target: [0, 0.7, 0] }
		]
	},
	cyber_neon: {
		exposure: 1.25,
		lights: [
			{ id: 'cyan_key', type: 'spot', color: '#22eeff', intensity: 9.0, position: [2.5, 2.8, 2.2], target: [0, 0.75, 0], innerConeAngle: 18, outerConeAngle: 42 },
			{ id: 'magenta_rim', type: 'spot', color: '#ff33aa', intensity: 9.5, position: [-2.5, 2.6, -2.0], target: [0, 0.75, 0], innerConeAngle: 18, outerConeAngle: 44 },
			{ id: 'top_white', type: 'directional', color: '#eef2ff', intensity: 1.2, position: [0, 4.5, 0.8], target: [0, 0.5, 0] }
		]
	}
};

/* ------------------------------------------- Renderer Configuration */

export function configureHyperRealRenderer(
	renderer: ThreeRendererLike,
	THREE: ThreeNamespaceLike,
	opts: { exposure?: number; shadows?: boolean } = {}
): void {
	if (THREE.ACESFilmicToneMapping !== undefined) renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = opts.exposure ?? 1.18;
	if (THREE.SRGBColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;
	if (renderer.shadowMap && (opts.shadows ?? true)) {
		renderer.shadowMap.enabled = true;
		if (THREE.PCFSoftShadowMap !== undefined) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	}
}

/* ------------------------------------------- Physical Material Upgrade */

export interface UpgradeMaterialOptions {
	envMapIntensity?: number;
	shadows?: boolean;
}

function pickRepresentativePrim(meshName: string, matName: string, prims: Prim[]): Prim | undefined {
	const cleanMesh = meshName.replace(/_mesh(_LOD\d+)?$/, '').replace(/_fur$/, '').replace(/_mirror$/, '.m');
	const byExact = prims.find((p) => p.id === cleanMesh || p.id.replace(/\.m$/, '_mirror') === cleanMesh);
	if (byExact) return byExact;

	if (matName.startsWith('glass_')) return prims.find((p) => p.transmission > 0);
	if (matName.startsWith('glow_')) return prims.find((p) => p.emissive !== null);
	if (matName.startsWith('metal_')) return prims.find((p) => p.metalness > 0.5);

	// Pick the prim with the richest physical features in the fused body
	return (
		prims.find((p) => p.transmission > 0 || p.clearcoat > 0 || p.sheen > 0 || p.iridescence > 0) ??
		prims[0]
	);
}

/**
 * Upgrade every mesh in a loaded Three.js glTF root into full `THREE.MeshPhysicalMaterial`
 * with refractive transmission, IOR, Beer-Lambert volume attenuation, clearcoat, sheen,
 * thin-film iridescence, and shadow casting/receiving.
 */
export function upgradeToHyperRealMaterials(
	root: ThreeObject3DLike,
	sceneDoc: Scene,
	THREE: ThreeNamespaceLike,
	opts: UpgradeMaterialOptions = {}
): { upgraded: number; transmissive: number; clearcoated: number } {
	const compiled = compile(sceneDoc);
	const prims = compiled.prims;
	const envMapIntensity = opts.envMapIntensity ?? 1.55;
	const shadows = opts.shadows ?? true;

	let upgraded = 0;
	let transmissive = 0;
	let clearcoated = 0;

	root.traverse((obj) => {
		if (!obj.material) return;
		if (shadows) {
			obj.castShadow = true;
			obj.receiveShadow = true;
		}
		const hasVertexColors = !!obj.geometry?.attributes?.color;
		const isFur = obj.name.includes('_fur');

		const upgradeOne = (oldMat: Record<string, unknown>): Record<string, unknown> => {
			const matName = typeof oldMat.name === 'string' ? oldMat.name : '';
			if (matName === 'outline') return oldMat;

			const pr = pickRepresentativePrim(obj.name || '', matName, prims);
			const presetPhys = pr?.preset ? presetPhysicalDefaults(pr.preset.kind) : {};

			const transmission = pr?.transmission ?? presetPhys.transmission ?? (typeof oldMat.transmission === 'number' ? oldMat.transmission : 0);
			const ior = pr?.ior ?? presetPhys.ior ?? (typeof oldMat.ior === 'number' ? oldMat.ior : 1.5);
			const thickness = pr?.thickness ?? presetPhys.thickness ?? (typeof oldMat.thickness === 'number' ? oldMat.thickness : 0);
			const clearcoat = pr?.clearcoat ?? presetPhys.clearcoat ?? (typeof oldMat.clearcoat === 'number' ? oldMat.clearcoat : 0);
			const clearcoatRoughness =
				pr?.clearcoatRoughness ?? presetPhys.clearcoatRoughness ?? (typeof oldMat.clearcoatRoughness === 'number' ? oldMat.clearcoatRoughness : 0.08);
			const sheen = pr?.sheen ?? presetPhys.sheen ?? (typeof oldMat.sheen === 'number' ? oldMat.sheen : 0);
			const iridescence = pr?.iridescence ?? presetPhys.iridescence ?? (typeof oldMat.iridescence === 'number' ? oldMat.iridescence : 0);
			const anisotropy = pr?.anisotropy ?? presetPhys.anisotropy ?? 0;
			const anisotropyRotation = pr?.anisotropyRotation ? (pr.anisotropyRotation * Math.PI) / 180 : 0;
			const dispersion = pr?.dispersion ?? presetPhys.dispersion ?? 0;
			const subsurface = pr?.subsurface ?? presetPhys.subsurface ?? 0;
			const opacity = pr?.opacity ?? (typeof oldMat.opacity === 'number' ? oldMat.opacity : 1);

			// Subsurface translucent materials (jade, wax, marble, porcelain) map cleanly to physical volume transmission + scattering attenuation in WebGL2
			const effectiveTransmission = transmission > 0 ? transmission : subsurface > 0.15 ? Math.min(0.68, subsurface * 0.65) : 0;
			const effectiveThickness = effectiveTransmission > 0 ? Math.max(0.14, thickness || (subsurface > 0 ? 0.35 : 0.12)) : thickness;

			const params: Record<string, unknown> = {
				name: matName || 'clayform_physical',
				vertexColors: hasVertexColors || Boolean(oldMat.vertexColors),
				roughness:
					subsurface > 0.15 && transmission === 0
						? Math.max(0.18, pr?.roughness ?? 0.25)
						: typeof oldMat.roughness === 'number'
							? oldMat.roughness
							: (pr?.roughness ?? 0.65),
				metalness: effectiveTransmission > 0 ? 0 : typeof oldMat.metalness === 'number' ? oldMat.metalness : (pr?.metalness ?? 0),
				envMapIntensity,
				ior,
				transmission: effectiveTransmission,
				thickness: effectiveThickness,
				clearcoat,
				clearcoatRoughness,
				sheen,
				sheenRoughness: pr?.roughness ?? 0.65,
				iridescence,
				iridescenceIOR: 1.3
			};

			if (anisotropy > 0) {
				params.anisotropy = anisotropy;
				params.anisotropyRotation = anisotropyRotation;
			}
			if (dispersion > 0 && effectiveTransmission > 0) {
				params.dispersion = dispersion;
			}

			if (oldMat.color) params.color = oldMat.color;
			if (oldMat.map) params.map = oldMat.map;
			if (oldMat.normalMap) params.normalMap = oldMat.normalMap;
			if (oldMat.roughnessMap) params.roughnessMap = oldMat.roughnessMap;
			if (oldMat.metalnessMap) params.metalnessMap = oldMat.metalnessMap;
			if (oldMat.aoMap) params.aoMap = oldMat.aoMap;
			if (oldMat.emissive) params.emissive = oldMat.emissive;
			if (typeof oldMat.emissiveIntensity === 'number') params.emissiveIntensity = oldMat.emissiveIntensity;

			const attCol = pr?.attenuationColor ?? (subsurface > 0 ? (pr?.subsurfaceColor ?? pr?.color ?? null) : null);
			if (attCol && effectiveTransmission > 0) {
				params.attenuationColor = new THREE.Color().setRGB(attCol[0], attCol[1], attCol[2]);
				params.attenuationDistance = subsurface > 0 && transmission === 0 ? 0.18 : Math.max(0.15, effectiveThickness * 2.5 || 0.5);
			}
			if (sheen > 0) {
				const sc: RGB = pr?.sheenColor ?? pr?.color ?? [0.9, 0.9, 0.95];
				params.sheenColor = new THREE.Color().setRGB(sc[0], sc[1], sc[2]);
			}
			if (opacity < 1) {
				params.transparent = true;
				params.opacity = opacity;
			}
			if ((isFur || opacity < 1 || effectiveTransmission > 0 || oldMat.side === THREE.DoubleSide) && THREE.DoubleSide !== undefined) {
				params.side = THREE.DoubleSide;
			}

			if (effectiveTransmission > 0) {
				transmissive++;
				obj.castShadow = opacity > 0.65 && effectiveTransmission < 0.75;
			}
			if (clearcoat > 0) clearcoated++;
			upgraded++;
			return new THREE.MeshPhysicalMaterial(params);
		};

		if (Array.isArray(obj.material)) {
			obj.material = obj.material.map(upgradeOne);
		} else {
			obj.material = upgradeOne(obj.material);
		}
	});

	return { upgraded, transmissive, clearcoated };
}

/**
 * Generates a high-contrast equirectangular photography studio softbox environment `DataTexture`
 * (key octabox, tall rim stripbox, overhead scrim, darkroom contrast horizon) for Three.js `PMREMGenerator.fromEquirectangular`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createStudioSoftboxEnvTexture(THREE: any, preset: StudioRigPreset = 'product_glass', width = 256, height = 128): any {
	if (!THREE.DataTexture) return null;
	const data = new Uint8Array(width * height * 4);
	const isNeon = preset === 'cyber_neon';
	const isRim = preset === 'cinematic_rim';

	const keyCol: RGB = isNeon ? [0.2, 0.92, 1.0] : isRim ? [1.0, 0.82, 0.62] : [1.0, 0.97, 0.93];
	const rimCol: RGB = isNeon ? [1.0, 0.22, 0.72] : [0.68, 0.82, 1.0];

	for (let y = 0; y < height; y++) {
		const v = 1 - (y + 0.5) / height;
		const theta = (1 - v) * Math.PI;
		const sinT = Math.sin(theta), cosT = Math.cos(theta);
		for (let x = 0; x < width; x++) {
			const u = (x + 0.5) / width;
			const phi = (u * 2 - 1) * Math.PI;
			const dx = sinT * Math.cos(phi);
			const dy = cosT;
			const dz = sinT * Math.sin(phi);

			// Dark studio contrast dome + subtle horizon bounce
			const dome = Math.max(0, dy) * 0.16 + 0.06;
			const horizon = Math.exp(-Math.pow((dy - 0.03) / 0.12, 2)) * 0.22;
			let r = dome + horizon;
			let g = dome + horizon * 1.03;
			let b = dome * 1.08 + horizon * 1.1;

			// Key Octabox around (0.58, 0.65, 0.48)
			const kd = dx * 0.58 + dy * 0.65 + dz * 0.48;
			if (kd > 0.84) {
				const k = Math.min(1, (kd - 0.84) / 0.05);
				r += keyCol[0] * 1.35 * k;
				g += keyCol[1] * 1.35 * k;
				b += keyCol[2] * 1.35 * k;
			}
			// Tall Rim Stripbox around (-0.68, 0.35, -0.62)
			if (Math.abs(dx + 0.68) < 0.16 && dz < -0.35 && dy > -0.1 && dy < 0.78) {
				r += rimCol[0] * 1.15;
				g += rimCol[1] * 1.15;
				b += rimCol[2] * 1.15;
			}
			// Overhead Scrim
			if (dy > 0.88) {
				const topK = (dy - 0.88) / 0.12;
				r += 0.85 * topK;
				g += 0.87 * topK;
				b += 0.92 * topK;
			}

			const o = (y * width + x) * 4;
			data[o] = Math.min(255, Math.round(Math.pow(Math.min(1, r / 1.45), 1 / 2.2) * 255));
			data[o + 1] = Math.min(255, Math.round(Math.pow(Math.min(1, g / 1.45), 1 / 2.2) * 255));
			data[o + 2] = Math.min(255, Math.round(Math.pow(Math.min(1, b / 1.45), 1 / 2.2) * 255));
			data[o + 3] = 255;
		}
	}

	const tex = new THREE.DataTexture(data, width, height);
	if (THREE.EquirectangularReflectionMapping !== undefined) tex.mapping = THREE.EquirectangularReflectionMapping;
	if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
}

/* ------------------------------------------- Studio Lights & Cameras */

export function applyStudioLighting(
	parent: ThreeObject3DLike,
	sceneDoc: Scene,
	THREE: ThreeNamespaceLike,
	opts: { preset?: StudioRigPreset; shadowMapSize?: number } = {}
): { group: ThreeObject3DLike; lights: ThreeLightLike[]; exposure: number } {
	const presetDef = STUDIO_LIGHT_RIGS[opts.preset ?? 'product_glass'];
	const lightDefs = sceneDoc.lights?.length ? sceneDoc.lights : presetDef.lights;
	const shadowSize = opts.shadowMapSize ?? 2048;

	const group = new THREE.Group();
	group.name = 'clayform_studio_lights';

	if (THREE.HemisphereLight) {
		const hemi = new THREE.HemisphereLight(0xf5f8ff, 0xd8d2c9, 0.65);
		hemi.name = 'studio_hemisphere';
		group.add(hemi);
	}

	const spawned: ThreeLightLike[] = [];
	lightDefs.forEach((l, idx) => {
		const rgb = resolveColor(sceneDoc, l.color, '#ffffff');
		const col = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2]);
		const pos: V3 = l.position ?? [2, 3, 2];
		const tgt: V3 = l.target ?? [0, 0.6, 0];
		const intensity = l.intensity ?? 2.5;

		let light: ThreeLightLike;
		if (l.type === 'point') {
			light = new THREE.PointLight(col, intensity, l.range ?? 0, 2);
		} else if (l.type === 'spot') {
			const outerRad = ((l.outerConeAngle ?? 38) * Math.PI) / 180;
			const innerRad = ((l.innerConeAngle ?? 20) * Math.PI) / 180;
			const penumbra = Math.max(0.05, Math.min(1, (outerRad - innerRad) / Math.max(0.05, outerRad)));
			light = new THREE.SpotLight(col, intensity, l.range ?? 0, outerRad, penumbra, 1.5);
		} else {
			light = new THREE.DirectionalLight(col, intensity);
		}

		light.name = `light_${l.id}`;
		light.position.set(pos[0], pos[1], pos[2]);
		if (light.target) {
			light.target.position.set(tgt[0], tgt[1], tgt[2]);
			group.add(light.target);
		}

		// Primary key & rim lights cast crisp soft shadows
		if (idx < 2 && light.shadow) {
			light.castShadow = true;
			light.shadow.mapSize.width = shadowSize;
			light.shadow.mapSize.height = shadowSize;
			light.shadow.bias = -0.0004;
			if (light.shadow.normalBias !== undefined) light.shadow.normalBias = 0.015;
			if (light.shadow.radius !== undefined) light.shadow.radius = 2.5;
			if (light.shadow.camera && l.type === 'directional') {
				light.shadow.camera.near = 0.2;
				light.shadow.camera.far = 20;
				light.shadow.camera.left = -3.5;
				light.shadow.camera.right = 3.5;
				light.shadow.camera.top = 3.5;
				light.shadow.camera.bottom = -3.5;
				light.shadow.camera.updateProjectionMatrix?.();
			}
		}

		group.add(light);
		spawned.push(light);
	});

	parent.add(group);
	return { group, lights: spawned, exposure: presetDef.exposure };
}

export function buildStudioCameras(
	sceneDoc: Scene,
	THREE: ThreeNamespaceLike,
	aspect = 1
): { id: string; camera: ThreeCameraLike; target: V3 }[] {
	return (sceneDoc.cameras ?? []).map((c: SceneCamera) => {
		const near = c.near ?? 0.01;
		const far = Math.max(near + 0.1, c.far ?? 100);
		const target: V3 = c.target ?? [0, 0.5, 0];
		let cam: ThreeCameraLike;
		if (c.type === 'orthographic') {
			const h = c.zoom ?? 1;
			const w = h * aspect;
			cam = new THREE.OrthographicCamera(-w, w, h, -h, near, far);
		} else {
			cam = new THREE.PerspectiveCamera(c.fov ?? 38, aspect, near, far);
		}
		cam.name = `camera_${c.id}`;
		cam.position.set(c.position[0], c.position[1], c.position[2]);
		cam.lookAt?.(target[0], target[1], target[2]);
		cam.updateProjectionMatrix();
		return { id: c.id, camera: cam, target };
	});
}

/* ------------------------------------------- Sub-Pixel Halton Accumulation */

function halton(index: number, base: number): number {
	let f = 1;
	let r = 0;
	let i = index;
	while (i > 0) {
		f /= base;
		r += f * (i % base);
		i = Math.floor(i / base);
	}
	return r;
}

/**
 * Apply sub-pixel Halton (2, 3) jitter to a Three.js camera for multi-frame progressive
 * supersampling / path-traced accumulation captures (`sampleIndex = 0` resets to center).
 */
export function applySubpixelCameraJitter(
	camera: ThreeCameraLike,
	sampleIndex: number,
	width: number,
	height: number
): [number, number] {
	if (sampleIndex <= 0) {
		camera.clearViewOffset?.();
		return [0, 0];
	}
	const jx = halton(sampleIndex, 2) - 0.5;
	const jy = halton(sampleIndex, 3) - 0.5;
	camera.setViewOffset?.(width, height, jx, jy, width, height);
	return [jx, jy];
}
