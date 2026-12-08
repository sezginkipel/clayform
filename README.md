# Clayform (`@s1444/clayform`)

**An agent-native 3D workshop, zero-cost browser SDK & optional GPU physical studio for AI agents, web builders, and game developers.**

Agents and developers model, sculpt, quad-retopologize, bake High-to-Low normal/ORM maps, unwrap Conformal LSCM UVs, project PNG decals, weather edges with SDF curvature, retarget `.bvh` MoCap & Mixamo `.glb` animations, grow 3D fur/grass cards, drape SDF-colliding cloth, extrude 2D SVGs, and export hyper-realistic glTF 2.0 (`KHR_materials_transmission`, `ior`, `volume`, `clearcoat`, `sheen`, `iridescence`, `KHR_lights_punctual`), playable Godot 4 / Unity prefabs, or interactive Svelte / React / R3F / Threlte 3D components. Core runs 100% CPU with zero server or API fees; optional `@s1444/clayform/studio` unlocks GPU refractive `MeshPhysicalMaterial` + 2048px soft-shadow light rigs in Three.js.

**Website & Docs:** [clayform.sadelabs.site](https://clayform.sadelabs.site) · **Live 3D Studio:** [clayform.sadelabs.site/play](https://clayform.sadelabs.site/play) · **Benchmarks:** [clayform.sadelabs.site/benchmark](https://clayform.sadelabs.site/benchmark) · **Showcase:** [clayform.sadelabs.site/showcase](https://clayform.sadelabs.site/showcase)

![The 47 verified Clayform templates, rendered by Clayform's built-in software renderer](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/gallery.png)

*Every image in this README is a real Clayform software render, verified automatically in CI.*

## Why Clayform

Connecting an LLM to a traditional 3D tool leaves the model writing blind vertex coordinates with no way to judge floating limbs, buried geometry, or foot sliding. Clayform replaces raw coordinates with a self-verifying semantic medium — now with full Blender-grade production parity:

| Problem for AI agents & devs | Clayform's answer |
|---|---|
| Raw coordinates cause floating parts | Parts **attach** by semantic side (`"on head, top"`), **shrinkwrap** (`wrap`) onto SDF surfaces, or array along 3D Catmull-Rom **spline paths** (`repeat.path`) with parallel-transport frames. |
| Hyper-realistic materials & weathering | Full Khronos physical PBR (`transmission`, `ior`, `thickness`, `attenuationColor`, `clearcoat`, `sheen`, `iridescence`), 21 surface presets (`glass`, `water`, `chrome`, `car_paint`, `velvet`, `crystal_gem`, `ceramic`, …), **PNG decals**, and **SDF curvature edge-wear + cavity dirt + moss**. |
| Sculpted SDFs need clean game topology | **`retopo_scene` / `bakeHighToLow`** relaxes quad-dominant edge loops (`exportQuadObj`), unwraps **Conformal LSCM UVs**, and bakes High-to-Low tangent-space normal, AO, and ORM maps. |
| Rich character deformation & MoCap | **Smooth heat-diffusion multi-bone skinning**, pole-target & **3D FABRIK** multi-bone IK, segmented spine breathing, **3D fur/hair cards**, **SDF body-collision cloth**, and **`.bvh` / Mixamo `.glb` animation retargeting** (`retarget_animation`). |
| Headless environments vs. GPU studio | Core `@s1444/clayform` & `/browser` run 100% zero-GPU anywhere; optional **`@s1444/clayform/studio`** upgrades Three.js / R3F / Threlte to refractive `MeshPhysicalMaterial`, 2048px PCF soft shadows, and Halton subpixel accumulation. |
| Websites & game engines need last-mile output | **`export_web`** (`.svelte`, `.threlte.svelte`, `.tsx`, `.r3f.tsx`, `.html`), **`export_prefab`** (Godot 4 `.tscn`+`.gd` & Unity `Controller.cs`), **instanced multi-node layout `.glb`s** with `KHR_lights_punctual` & cameras, 8-dir 2.5D sprite sheets, and Voronoi fracture states. |

## Quick start (MCP Server & Agent Setup)

Requires Node 20+. Add Clayform to Claude Code, Cursor, Windsurf, or any MCP client:

```bash
claude mcp add clayform -- npx -y @s1444/clayform mcp
```

Or scaffold project-tailored agent rules (`.cursor/rules/clayform.mdc`, `.claude/skills/clayform/SKILL.md`, `CLAYFORM-AGENTS.md`, and `.mcp.json`) into your Godot, Unity, Unreal, SvelteKit, or Next.js repo in one command:

```bash
npx -y @s1444/clayform init-agent --stack sveltekit
npx -y @s1444/clayform init-agent --stack godot
```

To host multi-session MCP over streamable HTTP: `npx @s1444/clayform serve --port 8787`.

## What an agent edits

```jsonc
// new_scene { "name": "Goblin", "template": "biped" }
// edit — one atomic batch:
[
  { "op": "set_palette", "set": { "skin": "#7fb04a", "shirt": "#6b4a2b", "pants": "#3d3322" } },
  { "op": "update_part", "id": "hair", "set": { "hidden": true } },
  { "op": "add_part", "part": {
      "id": "ear", "role": "ear", "shape": { "type": "cone", "height": 0.16, "radius": 0.045 },
      "attach": { "to": "head", "side": "left", "offset": [0, 0.2], "align": true, "embed": 0.2 },
      "rotation": [0, 0, -25], "mirror": true, "blend": 0.02, "material": { "color": "skin" } } },
  { "op": "update_part", "id": "nose", "set": {
      "shape": { "type": "cone", "height": 0.09, "radius": 0.03 },
      "attach": { "to": "head", "side": "front", "offset": [0, -0.1], "align": true, "embed": 0.2 } } }
]
```

| `render` | `render` with `mode: "parts"` |
|---|---|
| ![Goblin, shaded](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/goblin.png) | ![Goblin, one color per part with a legend](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/goblin-parts.png) |

`preview_motion { "clip": "walk" }`:

![Six frames of the goblin's walk cycle](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/goblin-walk.png)

`preview_effect` on the torch template's `fire` preset:

![Eight frames of a baked fire flipbook](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/fire.png)

## Retopology, MoCap Retargeting, Macros & 2D SVG → 3D

```bash
# Quad-dominant retopology + Conformal LSCM UVs + High-to-Low normal/AO/ORM map bake (+ 4-vertex quad .obj)
npx @s1444/clayform retopo knight -o knight_low.glb --res 36 --high 112 --texture 1024

# Retarget an external .bvh MoCap or Mixamo .glb animation onto any Clayform character
npx @s1444/clayform retarget knight dance.bvh -o knight_dance.glb --clip-id dance

# Convert a 2D SVG brand mark into a beveled 3D glTF
npx @s1444/clayform svg logo.svg -o logo.glb --depth 0.08

# Export an interactive Svelte 5, Threlte, React, or React Three Fiber hero component
npx @s1444/clayform web robot -o RobotHero.svelte --interaction cursor-follow
npx @s1444/clayform web robot -o RobotHero.r3f.tsx --interaction hover-bounce

# Export a playable Godot 4 (.glb + .tscn + .gd) or Unity (.glb + Controller.cs) character prefab
npx @s1444/clayform prefab knight -o ./godot/actors/knight --engine godot --skeleton humanoid

# Bake an 8-direction 2.5D isometric sprite sheet + 2D lighting normal map + Godot .tres
npx @s1444/clayform spritesheet knight -o ./sprites --directions 8 --tile 64 --pixel-art

# Generate intact, battle-damaged, and 3D Voronoi fractured debris states with convex colliders
npx @s1444/clayform fracture barrel -o ./barrel-damage --chunks 6 --engine godot
```

## MCP tools (29 tools)

| Tool | What it does |
|---|---|
| `guide` | Complete scene manual & JSON Schema |
| `list_templates` · `list_parts` · `list_macros` | 47 verified templates, 19 snap-on library parts, and 7 parametric macros (`building`, `vehicle`, `foliage`, `weapon`, `modular_wall`, `biome_tile`, `ui_3d_icon`) |
| `new_scene` · `list_scenes` · `get_scene` · `import_scene` | Workspace scene lifecycle & world-space inspection |
| `edit` · `auto_fix` · `history` | Atomic batches (parts, macros, SVGs, sculpts, clips, effects, punctual lights, cameras) + automatic critic repair + undo/redo/snapshots |
| `retopo_scene` | Quad-dominant retopology (`.obj` quads) + Conformal LSCM UVs + High-to-Low normal/AO/ORM map baking |
| `retarget_animation` | External `.bvh` MoCap & Mixamo/Quaternius `.glb` animation import and anti-foot-slide retargeting |
| `render` · `beauty` · `preview_motion` · `preview_effect` | Multi-view sheets, refractive/punctual-lit shadow-mapped `beauty` turntables, clip strips, and VFX flipbooks |
| `inspect` · `measure` · `compare_reference` | Geometric/motion critics, exact surface distances & pixel picking, and single/multi-view reference image IoU fitting |
| `export` · `export_kit` · `create_asset_pack` | Khronos-valid `.glb` (with `KHR_materials_*`, `KHR_lights_punctual`, cameras, conformal UVs) / quad `.obj`, shared PBR atlases, and biome packs |
| `export_web` | Interactive `.svelte`, `.threlte.svelte`, `.tsx`, `.r3f.tsx`, and `.html` 3D hero components |
| `export_prefab` · `sync_engine` | Playable Godot 4 (`.tscn` + `.gd`) / Unity (`Controller.cs`) prefabs and live project sync with engine colliders |
| `bake_spritesheet` · `fracture_scene` | 8-direction 2.5D sprite sheets + 2D normal maps (`_n.png`) + `.tres`, and 3D Voronoi destruction states |
| `rig_imported_mesh` · `generate_part` | Auto-rig static `.glb`/`.obj` meshes onto procedural skeletons, or bridge free local (`TripoSR`/`TRELLIS`) & BYOK (`Meshy`/`Tripo`) 3D generators |
| `set_layout` · `render_layout` · `export_layout` | Multi-object scene assembly with gravity settling, overlap checks, and **instanced scene-graph `.glb`** export |

## Node.js, Browser & Optional GPU Studio SDKs

- **`@s1444/clayform`** — Full Node.js SDK + CLI + MCP server (zero GPU).
- **`@s1444/clayform/browser`** — Pure isomorphic TypeScript for browsers, Vite, SvelteKit, Next.js, Web Workers & Cloudflare Workers (zero `node:*` imports, zero GPU).
- **`@s1444/clayform/studio`** — Optional GPU physical rendering tier for Three.js (`>= 0.160.0`): upgrades scenes to refractive `MeshPhysicalMaterial`, spawns 2048px PCF soft-shadow studio light rigs (`STUDIO_LIGHT_RIGS`), and provides Halton subpixel supersampling.

```ts
import {
  getTemplate,
  buildScene,
  bakeHighToLow,
  parseBvh,
  retargetToScene,
  exportGlb
} from '@s1444/clayform/browser';

// 1. Retarget external BVH MoCap onto any template
const { scene } = retargetToScene(getTemplate('knight')!.scene, parseBvh(bvhText, 'combo'));

// 2. Retopologize to clean quads + bake High-to-Low normal & ORM maps on Conformal LSCM UVs
const { glb, quadObj, quadCount } = bakeHighToLow(scene, { targetResolution: 36, highResolution: 112 });
```

## Showcase

Projects built with Clayform are featured at [clayform.sadelabs.site/showcase](https://clayform.sadelabs.site/showcase), including [Cargo Century](https://cargocentury.sadelabs.site) — a browser transport tycoon whose 118 buildings, industries, stations, trees, and vehicles are authored as Clayform scenes.

![Cargo Century's Clayform models](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/showcase/cargo-century.png)

## Documentation

Read the full interactive documentation at [clayform.sadelabs.site/docs](https://clayform.sadelabs.site/docs):

- [Getting started](https://clayform.sadelabs.site/docs/getting-started) · [Concepts](https://clayform.sadelabs.site/docs/concepts) · [Hyper-Realism, Retopo & MoCap](https://clayform.sadelabs.site/docs/realism) · [MCP tools](https://clayform.sadelabs.site/docs/mcp-tools)
- [3D for Websites (Svelte, React, R3F, Threlte & SVG)](https://clayform.sadelabs.site/docs/web) · [Godot 4](https://clayform.sadelabs.site/docs/godot) · [Unity](https://clayform.sadelabs.site/docs/unity) · [Unreal Engine 5](https://clayform.sadelabs.site/docs/unreal)
- [Critics](https://clayform.sadelabs.site/docs/critics) · [Animation](https://clayform.sadelabs.site/docs/animation) · [Effects](https://clayform.sadelabs.site/docs/effects) · [Export](https://clayform.sadelabs.site/docs/export) · [CLI and library](https://clayform.sadelabs.site/docs/cli-and-library)
- [Scene reference](https://clayform.sadelabs.site/docs/reference) · [Templates](https://clayform.sadelabs.site/docs/templates) · [Part library](https://clayform.sadelabs.site/docs/parts) · [Format stability](https://clayform.sadelabs.site/docs/format)

## Development

```bash
npm test          # 360+ tests including Khronos glTF validator & verified docs examples
npm run check     # TypeScript strict typecheck
npm run build     # Build dist/ (Node, Browser, Studio, CLI, MCP)
```

## License

[Apache-2.0](https://github.com/sezginkipel/clayform/blob/main/LICENSE) © Sezgin Kipel
