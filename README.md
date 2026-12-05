# Clayform (`@s1444/clayform`)

**An agent-native 3D workshop & zero-cost browser SDK for AI agents, web builders, and game developers.**

Agents and developers model, sculpt, rig, animate, extrude 2D SVGs, bake 8-direction sprite sheets, fracture destructible props, and export game-ready glTF, playable Godot 4 / Unity prefabs, or interactive Svelte / React / React Three Fiber / Threlte 3D hero components — all from a compact semantic scene document. No Blender, no GPU, and zero server or API fees.

**Website & Docs:** [clayform.sadelabs.site](https://clayform.sadelabs.site) · **Live 3D Studio:** [clayform.sadelabs.site/play](https://clayform.sadelabs.site/play) · **Benchmarks:** [clayform.sadelabs.site/benchmark](https://clayform.sadelabs.site/benchmark) · **Showcase:** [clayform.sadelabs.site/showcase](https://clayform.sadelabs.site/showcase)

![The 47 verified Clayform templates, rendered by Clayform's built-in software renderer](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/gallery.png)

*Every image in this README is a real Clayform software render, verified automatically in CI.*

## Why Clayform

Connecting an LLM to a traditional 3D tool leaves the model writing blind vertex coordinates with no way to judge floating limbs, buried geometry, or foot sliding. Clayform replaces raw coordinates with a self-verifying semantic medium:

| Problem for AI agents & devs | Clayform's answer |
|---|---|
| Raw coordinates cause floating parts | Parts **attach** to surfaces by semantic side (`"on head, top"`), sink in by `embed`, and mirror automatically across X. |
| Agents can't tell parts apart | Every part has an `id`, semantic `role` (`head`, `leg`, `wheel`), and optional engine `socket` (`SOCKET_hand_r`). `mode: "parts"` paints each part a distinct color with a printed legend. |
| Headless environments have no GPU | A pure-TypeScript **software rasterizer** renders multi-view sheets, film strips, 8-direction 2.5D sprite sheets + 2D normal maps, and shadow-mapped `beauty` turntables on CPU. |
| Pictures hide geometric bugs | **Self-healing critics** detect floating islands, buried parts, broken symmetry, tipping center-of-mass, `gridSnap` drift, and budget overruns — emitting atomic `suggested_ops` (`auto_fix`). |
| Websites need interactive 3D without bloat | **`export_web`** emits drop-in **Svelte 5** (`.svelte`), **Threlte** (`.threlte.svelte`), **React / Next.js** (`.tsx`), **React Three Fiber** (`.r3f.tsx`), and **HTML Custom Element** components with `cursor-follow`, `scroll-rotate`, `IntersectionObserver` pause, and `prefers-reduced-motion`. |
| Game engines need more than a static mesh | Exports Khronos-validated `.glb` with humanoid/Mixamo/Unreal skeletons, engine colliders (`-convcolonly`, `_collider`, `UCX_`), Voronoi destruction chunks, and playable **Godot 4 (`.tscn` + `.gd`)** & **Unity (`Controller.cs`)** prefabs calibrated against foot sliding. |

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

## Parametric Macros & 2D SVG → 3D

Instead of authoring dozens of primitives by hand, expand any of the **7 parametric macros** (`building`, `vehicle`, `foliage`, `weapon`, `modular_wall`, `biome_tile`, `ui_3d_icon`) into editable `clayform/1` parts, or convert any 2D `<svg>` icon/logo (with automatic interior hole carving) straight into beveled 3D:

```bash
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

## MCP tools (27 tools)

| Tool | What it does |
|---|---|
| `guide` | Complete scene manual & JSON Schema |
| `list_templates` · `list_parts` · `list_macros` | 47 verified templates, 19 snap-on library parts, and 7 parametric macros (`building`, `vehicle`, `foliage`, `weapon`, `modular_wall`, `biome_tile`, `ui_3d_icon`) |
| `new_scene` · `list_scenes` · `get_scene` · `import_scene` | Workspace scene lifecycle & world-space inspection |
| `edit` · `auto_fix` · `history` | Atomic batches (`add_part`, `add_macro`, `import_svg`, `update_part`, sculpts, clips, effects) + automatic critic repair + undo/redo/snapshots |
| `render` · `beauty` · `preview_motion` · `preview_effect` | Multi-view sheets (`shaded`, `parts`, `clay`, `normals`, `depth`), shadow-mapped turntables, clip strips, and VFX flipbooks |
| `inspect` · `measure` · `compare_reference` | Geometric/motion critics, exact surface distances & pixel picking, and single/multi-view reference image IoU fitting |
| `export` · `export_kit` · `create_asset_pack` | Khronos-valid `.glb` / `.obj`, shared PBR texture atlases, and physics-settled biome packs |
| `export_web` | Interactive `.svelte`, `.threlte.svelte`, `.tsx`, `.r3f.tsx`, and `.html` 3D hero components |
| `export_prefab` · `sync_engine` | Playable Godot 4 (`.tscn` + `.gd`) / Unity (`Controller.cs`) prefabs and live project sync with engine colliders |
| `bake_spritesheet` · `fracture_scene` | 8-direction 2.5D sprite sheets + 2D normal maps (`_n.png`) + `.tres`, and 3D Voronoi destruction states |
| `rig_imported_mesh` · `generate_part` | Auto-rig static `.glb`/`.obj` meshes onto procedural skeletons, or bridge free local (`TripoSR`/`TRELLIS`) & BYOK (`Meshy`/`Tripo`) 3D generators |
| `set_layout` · `render_layout` · `export_layout` | Multi-object scene assembly with gravity settling and collision checks |

## Node.js & Browser SDK (`@s1444/clayform` & `@s1444/clayform/browser`)

Use `@s1444/clayform` in Node.js, or `@s1444/clayform/browser` in browsers, Vite, SvelteKit, Next.js, Web Workers, and Cloudflare Workers (zero `node:*` dependencies):

```ts
import {
  getTemplate,
  buildScene,
  critique,
  exportGlb,
  exportWebComponent,
  exportPrefab
} from '@s1444/clayform/browser';

const build = buildScene(getTemplate('knight')!.scene, { resolution: 64 });
console.log(critique(build).issues);

const glb = exportGlb(build, { skeleton: 'humanoid', collision: 'parts', naming: 'godot' }).glb;
const hero = exportWebComponent(build, { format: 'svelte', interaction: 'cursor-follow' });
const prefab = exportPrefab(build, { engine: 'godot' }); // knight.glb + knight.tscn + knight.gd
```

## Showcase

Projects built with Clayform are featured at [clayform.sadelabs.site/showcase](https://clayform.sadelabs.site/showcase), including [Cargo Century](https://cargocentury.sadelabs.site) — a browser transport tycoon whose 118 buildings, industries, stations, trees, and vehicles are authored as Clayform scenes.

![Cargo Century's Clayform models](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/showcase/cargo-century.png)

## Documentation

Read the full interactive documentation at [clayform.sadelabs.site/docs](https://clayform.sadelabs.site/docs):

- [Getting started](https://clayform.sadelabs.site/docs/getting-started) · [Concepts](https://clayform.sadelabs.site/docs/concepts) · [MCP tools](https://clayform.sadelabs.site/docs/mcp-tools) · [Critics](https://clayform.sadelabs.site/docs/critics)
- [3D for Websites (Svelte, React, R3F, Threlte & SVG)](https://clayform.sadelabs.site/docs/web) · [Godot 4](https://clayform.sadelabs.site/docs/godot) · [Unity](https://clayform.sadelabs.site/docs/unity) · [Unreal Engine 5](https://clayform.sadelabs.site/docs/unreal)
- [Animation](https://clayform.sadelabs.site/docs/animation) · [Effects](https://clayform.sadelabs.site/docs/effects) · [Export](https://clayform.sadelabs.site/docs/export) · [CLI and library](https://clayform.sadelabs.site/docs/cli-and-library)
- [Scene reference](https://clayform.sadelabs.site/docs/reference) · [Templates](https://clayform.sadelabs.site/docs/templates) · [Part library](https://clayform.sadelabs.site/docs/parts) · [Format stability](https://clayform.sadelabs.site/docs/format)

## Development

```bash
npm test          # 350+ tests including Khronos glTF validator & verified docs examples
npm run check     # TypeScript strict typecheck
npm run build     # Build dist/ (Node, Browser, CLI, MCP)
```

## License

[Apache-2.0](https://github.com/sezginkipel/clayform/blob/main/LICENSE) © Sezgin Kipel
