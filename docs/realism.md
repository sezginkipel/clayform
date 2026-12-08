# Hyper-Realism, Retopology & Motion Retargeting

Clayform combines deterministic zero-GPU procedural geometry with studio-grade physical glTF 2.0 materials, quad-dominant retopology, conformal LSCM UV unwrapping, procedural SDF curvature weathering, hair/fur cards, SDF collision cloth, and `.bvh` / Mixamo `.glb` motion retargeting — plus an optional GPU WebGL2/WebGPU physical studio tier (`@s1444/clayform/studio`).

## 1. Physical glTF PBR Materials (`KHR_materials_*`)

Every part's `material` supports refractive glass, liquid volume absorption, dual-lobe clearcoat, velvet sheen, and thin-film iridescence — exported cleanly as standard Khronos glTF 2.0 extensions (`KHR_materials_transmission`, `KHR_materials_ior`, `KHR_materials_volume`, `KHR_materials_clearcoat`, `KHR_materials_sheen`, `KHR_materials_iridescence`) and rendered in both CPU beauty shots and `@s1444/clayform/studio`:

<!-- verify: ops potion -->
```json
[
  {
    "op": "update_part",
    "id": "bottle",
    "set": {
      "material": {
        "color": "#d8f3ff",
        "preset": { "kind": "glass" },
        "roughness": 0.04,
        "transmission": 0.94,
        "ior": 1.52,
        "thickness": 0.14,
        "attenuationColor": "#38bdf8",
        "clearcoat": 0.6,
        "clearcoatRoughness": 0.04
      }
    }
  },
  {
    "op": "add_light",
    "light": {
      "id": "studio_key",
      "type": "spot",
      "color": "#fff7ed",
      "intensity": 6.5,
      "position": [2.2, 3.2, 2.4],
      "target": [0, 0.2, 0],
      "innerConeAngle": 18,
      "outerConeAngle": 40
    }
  },
  {
    "op": "add_camera",
    "camera": {
      "id": "product_hero",
      "type": "perspective",
      "position": [0.8, 0.5, 1.1],
      "target": [0, 0.15, 0],
      "fov": 36
    }
  }
]
```

Built-in physical surface presets include `glass`, `water`, `chrome`, `car_paint`, `velvet`, `crystal_gem`, and `ceramic` alongside the 14 classic procedural material presets.

## 2. Procedural SDF Curvature Edge-Wear, Cavity Dirt & Hard-Surface CAD

Clayform evaluates the analytic 3D SDF Laplacian mean curvature $\kappa$ and multi-step ambient occlusion directly on the implicit field — painting exposed bare-metal edge scratches on convex ridges ($\kappa > 0$), grime in occluded crevices, and moss/snow on upward-facing surfaces, while hard-surface parts use 45° `chamfer` Booleans, per-part `edges: "sharp"` + `creaseAngle`, and crisp `panel_line` sculpts:

<!-- verify: ops robot -->
```json
[
  {
    "op": "update_part",
    "id": "torso",
    "set": {
      "chamfer": 0.015,
      "edges": "sharp",
      "creaseAngle": 35,
      "material": {
        "weathering": {
          "edgeWear": 0.75,
          "wearColor": "#e2e8f0",
          "cavityDirt": 0.6,
          "dirtColor": "#292524",
          "moss": 0.15
        }
      }
    }
  },
  {
    "op": "add_sculpt",
    "sculpt": {
      "id": "chest_seam",
      "kind": "panel_line",
      "at": { "to": "torso", "side": "front", "offset": [-0.38, -0.28] },
      "to": { "to": "torso", "side": "front", "offset": [0.38, -0.28] },
      "radius": 0.012,
      "amount": 0.008
    }
  },
  {
    "op": "set_settings",
    "set": {
      "skinning": "smooth",
      "uvMode": "conformal"
    }
  }
]
```

## 3. Clean Quad-Dominant Retopology & High-to-Low Poly Normal Baking

Dense sculpted SDF surfaces can be retopologized into clean quad-dominant low-poly game meshes with tangential edge-loop relaxation projected onto the exact zero-isosurface, smooth heat-diffused multi-bone skin weights, Conformal LSCM UVs, and baked High-to-Low tangent-space normal, AO, and ORM maps:

```bash
# CLI: bake high-res (112) detail onto a clean quad-flow low-poly GLB + Wavefront 4-vertex quad OBJ
npx @s1444/clayform retopo knight -o knight_low.glb --res 36 --high 112 --texture 1024
```

```ts
import { getTemplate, bakeHighToLow } from '@s1444/clayform/browser';

const knight = getTemplate('knight')!.scene;
const { glb, quadObj, quadCount, atlas } = bakeHighToLow(knight, {
  targetResolution: 36,
  highResolution: 112,
  textureSize: 1024
});
```

## 4. Conformal LSCM UVs & Projected PNG Decals

Set `settings.uvMode: "conformal"` (or pass `uvMode: "conformal"` to `exportGlb` / `bakeAtlas`) to segment curved organic surfaces along 55° dihedral seams and relax interior UVs with cotangent-weighted harmonic LSCM iterations. Attach PNG logos, tattoos, or heraldic emblems to any part via `part.decals`:

```json
{
  "decals": [
    {
      "src": "data:image/png;base64,...",
      "side": "front",
      "size": [0.18, 0.18],
      "offset": [0, 0.1],
      "opacity": 0.95
    }
  ]
}
```

## 5. Curve Arrays (`repeat.path`), Surface Shrinkwrap (`wrap`), Fur Cards & Collision Cloth

- **3D Spline Curve Array (`repeat.path`)**: Distribute links, vertebrae, cables, or bridge planks along a 3D Catmull-Rom spline with twist-free parallel-transport Bishop frames (`alignPath: true`, `closed: true`).
- **Surface Shrinkwrap (`wrap`)**: Snap belts, armor plates, vines, or badges directly onto another part's exact SDF surface (`wrap: { onto: "torso", offset: 0.005, align: true }`).
- **Procedural Hair / Fur / Grass Cards (`fur`)**: Spawn double-sided tapered, curled, gravity-drooped 3D strand cards skinned directly to the host bone (`fur: { count: 96, length: 0.08, gravity: 0.35, curl: 0.25, where: "up" }`).
- **SDF Body-Collision Cloth (`cloth.collide`)**: Add `collide: true` and `gravity: 0.2` on any `cloth` cape or skirt so fluttering cloth vertices project outside the character's SDF body without clipping through legs.

## 6. External `.bvh` MoCap & Mixamo `.glb` Animation Retargeting

Import any BioVision `.bvh` motion-capture file or Mixamo / Quaternius / KayKit `.glb` animation onto any Clayform character. `retargetToScene` fuzzy-matches humanoid/creature bone names (including mirrored `.m` limbs), aligns T-pose vs A-pose rest limb vectors so arms never cross, and scales root hip translation by leg-length ratio to prevent foot sliding:

```bash
npx @s1444/clayform retarget knight dance.bvh -o knight_dance.glb --clip-id dance
```

```ts
import { getTemplate, parseBvh, retargetToScene, buildScene, exportGlb } from '@s1444/clayform/browser';

const source = parseBvh(bvhString, 'victory_dance');
const { scene, clip, mappedBones, strideScale } = retargetToScene(getTemplate('knight')!.scene, source);
const { glb } = exportGlb(buildScene(scene), { rig: true });
```

## 7. Optional GPU Hyper-Realistic Studio (`@s1444/clayform/studio`)

Core `@s1444/clayform` runs 100% zero-GPU on any CPU, CI runner, or edge worker. When running inside a WebGL2 / WebGPU app with peer `three` (`>= 0.160.0`), import `@s1444/clayform/studio` to upgrade loaded glTF scenes into full refractive `THREE.MeshPhysicalMaterial` with 2048px PCF soft-shadow studio light rigs (`STUDIO_LIGHT_RIGS`) and sub-pixel Halton accumulation:

```ts
import * as THREE from 'three';
import {
  configureHyperRealRenderer,
  upgradeToHyperRealMaterials,
  applyStudioLighting,
  buildStudioCameras
} from '@s1444/clayform/studio';

configureHyperRealRenderer(renderer, THREE, { exposure: 1.2, shadows: true });
upgradeToHyperRealMaterials(gltf.scene, clayScene, THREE);
applyStudioLighting(threeScene, clayScene, THREE, { preset: 'product_glass' });
```
