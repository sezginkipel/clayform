# Clayform (`@s1444/clayform`)

[![npm version](https://img.shields.io/npm/v/@s1444/clayform?color=1c3f94&label=npm)](https://www.npmjs.com/package/@s1444/clayform)
[![npm downloads](https://img.shields.io/npm/dm/@s1444/clayform?color=17532f)](https://www.npmjs.com/package/@s1444/clayform)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/sezginkipel/clayform/blob/main/LICENSE)
[![Node >=20](https://img.shields.io/badge/node-%3E%3D20-339933)](https://nodejs.org)
[![Live 3D Studio](https://img.shields.io/badge/Live%203D%20Studio-Try%20in%20Browser-1c3f94)](https://clayform.sadelabs.site/play)

**The headless 3D workshop, CPU BVH path-tracer & MCP server for AI agents, game developers, and web builders — no Blender, no GPU required.**

Create, sculpt, quad-retopologize, unwrap Conformal LSCM UVs, bake High-to-Low normal/ORM maps, ray-trace studio photos with multi-bounce glass refraction, prism dispersion, volumetric subsurface scattering & per-pixel micro-surface PBR (`brushed_metal`, `carbon_fiber`, `knurled`, `jade`, `amber`, `glass`, `clearcoat`, `iridescence`, SDF curvature weathering), retarget `.bvh` MoCap & Mixamo `.glb` animations, and scaffold runnable **Godot 4 / Unity / React Three Fiber / SvelteKit** projects in one command. Core runs 100% CPU at `$0` API cost; optional `@s1444/clayform/studio` unlocks WebGL2/WebGPU refractive `MeshPhysicalMaterial` + procedural HDR softbox IBL + 2048px soft-shadow light rigs in Three.js.

**[Try Live 3D Studio (No Install) →](https://clayform.sadelabs.site/play)** · **[Docs](https://clayform.sadelabs.site/docs)** · **[10/10 Blender Parity & Token Benchmarks](https://clayform.sadelabs.site/benchmark)** · **[Showcase](https://clayform.sadelabs.site/showcase)**

![Clayform v0.20 zero-GPU CPU BVH path-traced studio showcase: Chronograph Watch, Rangefinder Camera, Cut-Crystal Decanter, Tactical Pilot Helmet, Imperial Jade Guardian, and Planar Headphones](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/hyperreal-gallery.png)

*Every image above is ray-traced 100% on CPU by Clayform's own zero-GPU SAH-BVH path-tracer (`renderPathtraced`) from pure declarative `clayform/1` scenes — no Blender, no external textures, no GPU.*

---

## Try It in 10 Seconds (Zero Setup)

Ray-trace a studio product photo, build a Khronos-validated `.glb` from a prompt, or scaffold a runnable 3D project — no GPU, no API key:

```bash
# 1. CPU BVH ray-traced photorealistic studio render (refractive sapphire glass + brushed titanium)
npx -y @s1444/clayform pathtrace chronograph_watch -o watch.png --size 768 --samples 4

# 2. One-shot prompt-to-3D (zero LLM/API fees, deterministic CPU)
npx -y @s1444/clayform create "weathered tactical pilot helmet with glass visor" -o helmet.glb --preview helmet.png

# 3. Scaffold a complete runnable 3D app (r3f | sveltekit | godot | unity)
npx -y @s1444/clayform init-project --stack r3f --template chronograph_watch -o ./my-3d-app
```

---

## Connect to Your AI Coding Agent (MCP — 36 Tools)

### Claude Code
```bash
claude mcp add clayform -- npx -y @s1444/clayform mcp
```

### Cursor, VS Code (Copilot), Windsurf & Claude Desktop
Scaffold `.cursor/mcp.json`, `.vscode/mcp.json`, `.mcp.json`, `.cursor/rules/clayform.mdc`, `.claude/skills/clayform/SKILL.md`, and `.windsurf/rules/clayform.md` automatically:

```bash
npx -y @s1444/clayform init-agent --stack godot      # or unity | unreal | sveltekit | nextjs | threejs
```

Or paste directly into your MCP config (`.cursor/mcp.json`, `claude_desktop_config.json`, or `.mcp.json`):

```json
{
  "mcpServers": {
    "clayform": {
      "command": "npx",
      "args": ["-y", "@s1444/clayform", "mcp"]
    }
  }
}
```

### Copy-Paste These 3 Prompts Right Away

1. **Photorealistic Product + Ray-Traced Studio Shot:**
   > *"Load `chronograph_watch` (or `crystal_decanter`) in Clayform, customize its palette, run `pathtrace` with `samples: 6` to render a studio PNG, and export a Khronos-valid `.glb`."*
2. **Runnable R3F / SvelteKit / Godot Starter Project:**
   > *"Use Clayform `create_starter_project` with `stack: "r3f"` and `template: "vintage_camera"` to scaffold a ready-to-run interactive 3D product showcase."*
3. **Game Asset + Retopo + MoCap Retargeting:**
   > *"Use Clayform `quick_create` to build a weathered medieval knight with velvet cape and fur, retarget `dance.bvh` with `retarget_animation`, run `retopo_scene`, and export a playable Godot 4 prefab."*

---

## Why Clayform Instead of Driving Blender Blind

| Problem for AI agents & devs | Clayform's answer |
|---|---|
| Raw coordinates cause floating parts | Parts **attach** by semantic side (`"on head, top"`), **shrinkwrap** (`wrap`) onto SDF surfaces, or array along 3D Catmull-Rom **spline paths** (`repeat.path`) with parallel-transport frames (`~10×` fewer tokens than raw Blender `bpy` Python). |
| True optical & micro-surface realism on CPU | **Zero-GPU SAH-BVH Hybrid Path-Tracer** (`pathtrace`): multi-bounce Snell refraction through glass onto watch dials/liquids, RGB prism `dispersion`, volumetric `subsurface` scattering (`jade`, `amber`), anisotropic GGX (`brushed_metal`), 28 micro-surface presets (`carbon_fiber`, `knurled`, `damascus`, `leather`), and **SDF curvature edge-wear + cavity dirt**. |
| Sculpted SDFs need clean game topology | **`retopo_scene` / `bakeHighToLow`** relaxes quad-dominant edge loops (`exportQuadObj`), unwraps **Conformal LSCM UVs**, and bakes High-to-Low tangent-space normal, AO, and ORM maps. |
| Rich character deformation & MoCap | **Smooth heat-diffusion multi-bone skinning**, pole-target & **3D FABRIK** multi-bone IK, segmented spine breathing, **3D fur/hair cards**, **SDF body-collision cloth**, and **`.bvh` / Mixamo `.glb` animation retargeting**. |
| Headless CI/Agents vs. GPU Studio | Core `@s1444/clayform` & `/browser` (including `renderPathtraced`) run 100% zero-GPU anywhere; optional **`@s1444/clayform/studio`** upgrades Three.js / R3F / Threlte to refractive `MeshPhysicalMaterial`, procedural HDR softbox IBL, and 2048px PCF soft shadows. |
| Last-mile output for Web & Engines | **`create_starter_project`** (`godot`, `unity`, `r3f`, `sveltekit`), **`export_web`** (`.svelte`, `.threlte.svelte`, `.tsx`, `.r3f.tsx`, `.html`), **`export_prefab`** (Godot 4 `.tscn`+`.gd` & Unity `Controller.cs`), 8-dir 2.5D sprite sheets, and Voronoi fracture states. |

![ Clayform prompt-to-3D + physical PBR showcase ](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/showcase-realism.png)

---

## Node.js, Browser & Optional GPU Studio SDKs

- **`@s1444/clayform`** — Full Node.js SDK + CLI + MCP server + CPU BVH path-tracer + starter project generator (zero GPU).
- **`@s1444/clayform/browser`** — Pure isomorphic TypeScript for browsers, Vite, SvelteKit, Next.js, Web Workers & Cloudflare Workers (zero `node:*` imports, zero GPU — includes `renderPathtraced`!).
- **`@s1444/clayform/studio`** — Optional GPU physical rendering tier for Three.js (`>= 0.160.0`): refractive/anisotropic/dispersive `MeshPhysicalMaterial`, procedural HDR softbox `createStudioSoftboxEnvTexture`, 2048px PCF soft-shadow `STUDIO_LIGHT_RIGS`, and Halton subpixel supersampling.

```ts
import { getTemplate, buildScene, renderPathtraced, bakeHighToLow } from '@s1444/clayform/browser';

// 1. CPU SAH-BVH ray-traced studio render (multi-bounce sapphire glass refraction + micro-normals)
const watch = getTemplate('chronograph_watch')!.scene;
const { png } = renderPathtraced(buildScene(watch), { width: 768, height: 768, samples: 6, env: 'studio' });

// 2. Quad-dominant retopology + High-to-Low normal/AO/ORM map bake on Conformal LSCM UVs
const { glb, quadObj, quadCount } = bakeHighToLow(watch, { targetResolution: 40, highResolution: 112 });
```

---

## What an Agent Edits & Sees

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

`preview_motion { "clip": "walk" }` & `preview_effect` (`fire` flipbook):

![Six frames of the goblin's walk cycle](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/goblin-walk.png)
![Eight frames of a baked fire flipbook](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/fire.png)

---

## CLI Cheat Sheet

```bash
# CPU BVH path-traced studio render, prompt-to-3D & full runnable starter apps
npx @s1444/clayform pathtrace chronograph_watch -o watch.png --size 768 --samples 6 --env studio
npx @s1444/clayform init-project --stack r3f --template vintage_camera -o ./camera-showcase
npx @s1444/clayform create "gold lightning 3D SaaS icon" -o icon.glb
npx @s1444/clayform demo -o ./clayform-demo

# Quad retopo + Conformal LSCM UVs + High-to-Low normal/ORM bake (+ 4-vertex quad .obj)
npx @s1444/clayform retopo knight -o knight_low.glb --res 36 --high 112 --texture 1024

# Retarget .bvh MoCap or Mixamo .glb onto any Clayform character
npx @s1444/clayform retarget knight dance.bvh -o knight_dance.glb --clip-id dance

# Convert 2D SVG logo into beveled 3D glTF, or export Svelte / React / R3F / Threlte hero
npx @s1444/clayform svg logo.svg -o logo.glb --depth 0.08
npx @s1444/clayform web chronograph_watch -o WatchHero.r3f.tsx --interaction cursor-follow

# Playable Godot 4 (.glb + .tscn + .gd) or Unity (.glb + Controller.cs) prefab
npx @s1444/clayform prefab knight -o ./godot/actors/knight --engine godot --skeleton humanoid

# 8-direction 2.5D sprite sheet + normal map + Godot .tres, or Voronoi fracture chunks
npx @s1444/clayform spritesheet knight -o ./sprites --directions 8 --tile 64 --pixel-art
npx @s1444/clayform fracture barrel -o ./barrel-damage --chunks 6 --engine godot
```

## MCP Tools (36 Tools)

| Tool | What it does |
|---|---|
| `pathtrace` | Zero-GPU CPU SAH-BVH ray-tracer / path-tracer: multi-bounce glass refraction, prism dispersion, volumetric SSS, per-pixel micro-normals, HDR softboxes & DoF |
| `quick_create` | One-shot deterministic prompt-to-3D scene scaffold with physical PBR, weathering, fur/cloth & studio lighting |
| `create_starter_project` | Scaffolds a complete runnable `godot`, `unity`, `r3f`, or `sveltekit` 3D project pre-loaded with any Clayform asset |
| `guide` | Complete scene manual & JSON Schema |
| `list_templates` · `list_parts` · `list_macros` | 53 verified templates (6 hyper-real studio masterpieces + 47 game templates), 19 snap-on library parts, and 7 parametric macros |
| `new_scene` · `list_scenes` · `get_scene` · `import_scene` | Workspace scene lifecycle & world-space inspection |
| `edit` · `auto_fix` · `history` | Atomic batches (parts, macros, SVGs, sculpts, clips, effects, punctual lights, cameras) + automatic critic repair + undo/redo/snapshots |
| `retopo_scene` | Quad-dominant retopology (`.obj` quads) + Conformal LSCM UVs + High-to-Low normal/AO/ORM map baking |
| `retarget_animation` | External `.bvh` MoCap & Mixamo/Quaternius `.glb` animation import and anti-foot-slide retargeting |
| `render` · `beauty` · `preview_motion` · `preview_effect` | Multi-view sheets, refractive/punctual-lit `beauty` turntables (`quality: "standard" \| "hyper"`), clip strips, and VFX flipbooks |
| `inspect` · `measure` · `compare_reference` | Geometric/motion critics, exact surface distances & pixel picking, and single/multi-view reference image IoU fitting |
| `export` · `export_kit` · `create_asset_pack` | Khronos-valid `.glb` (with `KHR_materials_anisotropy`, `KHR_materials_dispersion`, `transmission`, `volume`, `clearcoat`, `sheen`, `iridescence`) / quad `.obj`, shared PBR atlases, and biome packs |
| `export_web` | Interactive `.svelte`, `.threlte.svelte`, `.tsx`, `.r3f.tsx`, and `.html` 3D hero components |
| `export_prefab` · `sync_engine` | Playable Godot 4 (`.tscn` + `.gd`) / Unity (`Controller.cs`) prefabs and live project sync with engine colliders |
| `bake_spritesheet` · `fracture_scene` | 8-direction 2.5D sprite sheets + 2D normal maps (`_n.png`) + `.tres`, and 3D Voronoi destruction states |
| `rig_imported_mesh` · `generate_part` | Auto-rig static `.glb`/`.obj` meshes onto procedural skeletons, or bridge free local (`TripoSR`/`TRELLIS`) & BYOK (`Meshy`/`Tripo`) 3D generators |
| `set_layout` · `render_layout` · `export_layout` | Multi-object scene assembly with gravity settling, overlap checks, and **instanced scene-graph `.glb`** export |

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
