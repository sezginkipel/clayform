# Clayform (`@s1444/clayform`)

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-sezginkipel-clayform-411dbdfb/badge.svg)](https://www.tensorblock.co/mcp/servers/github-sezginkipel-clayform-411dbdfb)

[![npm version](https://img.shields.io/npm/v/@s1444/clayform?color=1c3f94&label=npm)](https://www.npmjs.com/package/@s1444/clayform)
[![npm downloads](https://img.shields.io/npm/dm/@s1444/clayform?color=17532f)](https://www.npmjs.com/package/@s1444/clayform)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/sezginkipel/clayform/blob/main/LICENSE)
[![Node >=20](https://img.shields.io/badge/node-%3E%3D20-339933)](https://nodejs.org)
[![Live 3D Studio](https://img.shields.io/badge/Live%203D%20Studio-Try%20in%20Browser-1c3f94)](https://clayform.sadelabs.site/play)

**The 3D engine & MCP server built for AI coding agents — ship rigged game assets and interactive 3D websites straight from Claude Code, Cursor, VS Code, or Windsurf.**

AI agents fail at 3D when forced to write blind Blender Python scripts or raw vertex buffers. Clayform gives your agent **semantic surface anchors** (`attach: { to: "head", side: "top" }`), **color-coded part-ID vision** (`mode: "parts"`), **automatic repo stack detection** (`scan_project`), and **9 self-healing critics** (`auto_fix`) — so one prompt ships playable **Godot 4 & Unity prefabs**, **1-draw-call multi-tier variant packs**, **8-direction 2.5D pixel-art sprite sheets**, or **interactive Svelte, Next.js & React Three Fiber 3D web heroes** at `$0` API cost.

**[Try Live 3D Studio (No Install) →](https://clayform.sadelabs.site/play)** · **[Free Browser 3D Tools](https://clayform.sadelabs.site/tools)** · **[53 Free 3D Templates](https://clayform.sadelabs.site/templates)** · **[Docs](https://clayform.sadelabs.site/docs)** · **[~78% Token Savings Benchmark](https://clayform.sadelabs.site/benchmark)**

![Clayform MCP Workflow: 1. Agent Part-ID Vision, 2. Playable Rigged Game Prefabs, 3. 1-Call Multi-Tier Game Variants, 4. 3D Websites & SVG-to-3D](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/agent-workflows.png)

*Every image in this README is rendered 100% locally on CPU by Clayform's own zero-GPU software renderer and verified in CI.*

---

## Connect to Your AI Coding Agent in 10 Seconds (50 MCP Tools)

### Auto-Detect Your Repo & Configure All IDEs (Cursor, Claude, VS Code, Windsurf)
```bash
# Detects Godot 4, Unity, Unreal, SvelteKit, Threlte, Next.js, R3F, or Astro automatically:
npx -y @s1444/clayform init-agent
```

### Claude Code (One Command)
```bash
claude mcp add clayform -- npx -y @s1444/clayform mcp
```

### Or Paste Into `.cursor/mcp.json`, `.vscode/mcp.json`, or `claude_desktop_config.json`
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

---

## What You Ask Your Agent → What Lands in Your Repo

### For Game Developers (`Godot 4 · Unity · Unreal · 2.5D`)
1. **Playable Character Prefab + Equipment Sockets:**
   > *"Scan this project with Clayform, build a medieval knight with a sword socket on `hand_r` and `walk` + `attack` clips, fix any critic warnings, and export a playable Godot 4 prefab."*
   - **Writes:** `knight.glb` + `knight.tscn` + `knight.gd` (walk-speed calibrated — zero foot sliding!) + `SOCKET_hand_r`.
2. **4 Enemy or Loot Tiers in 1 Draw Call:**
   > *"Run Clayform `generate_variants` on `chest` with `themes: ["common", "frost", "ember", "arcane"]` and `shared_atlas: 1024`."*
   - **Writes:** 4 `.glb` variants + `atlas.png` (1-draw-call shared PBR atlas) + `variants.json` loot table + `variants_sheet.png`.
3. **8-Direction 2.5D Sprite Sheet + 2D Normal Map:**
   > *"Load `dragon` in Clayform and run `bake_spritesheet` with `directions: 8, pixel_art: true, normal_map: true`."*
   - **Writes:** `spritesheet.png` + `spritesheet_n.png` (dynamic 2D lighting) + `spritesheet.json` + Godot `spritesheet.tres`.

### For 3D Website & SaaS Builders (`Svelte 5 · Next.js · R3F · Threlte · Astro`)
1. **2D Brand SVG Logo → Interactive `<80 KB` 3D Hero:**
   > *"Extrude our `logo.svg` into a beveled 3D mesh with Clayform `import_svg` and export a Svelte 5 (or Next.js `'use client'`) component with `cursor-follow`."*
   - **Writes:** `LogoHero.svelte` / `LogoHero.tsx` (`IntersectionObserver` auto-pause, `prefers-reduced-motion`, zero backend cost).
2. **Scroll-Story 3D Product Tour + Part-Anchored HTML Hotspots:**
   > *"Build a robot mascot in Clayform and call `export_web` with `interaction: "scroll-story"` and `hotspots` on `head` and `torso`."*
   - **Writes:** Drop-in component with 360° scroll keyframes and projected HTML callout badges — zero manual `[x, y, z]` coordinate guessing!

---

## Why AI Agents Succeed With Clayform (Where Blind Blender Python Fails)

| Bottleneck for AI agents & devs | How Clayform solves it |
|---|---|
| Raw `[x, y, z]` coordinates cause floating parts | Parts **attach by semantic surface side** (`attach: { to: "head", side: "top" }`), **shrinkwrap** (`wrap`), or follow 3D **splines** (`repeat.path`) — using **~78% fewer tokens** than Blender `bpy`. |
| Agents are blind to which mesh is which | `render({ mode: "parts" })` paints every part a distinct ID color with a legend; **9 self-healing critics** (`auto_fix`) repair buried, floating, low-contrast, or off-grid parts automatically. |
| Rigging, MoCap & animation take hours | Automatic role-based skeletons + **16 procedural game clips** (`walk`, `run`, `attack`, `jump`, `fly`, …) + **`.bvh` / Mixamo `.glb` retargeting** + static `.glb`/`.obj` auto-rigging. |
| Scaling content (rarities, enemies, props) | **`generate_variants`** + **`create_asset_pack`** emit cohesive multi-tier variants & biome packs sharing a **single 1-draw-call PBR atlas**. |
| Last-mile wiring into engines & web apps | **`scan_project`** auto-detects your repo; **`export_prefab`** writes Godot `.tscn`+`.gd` & Unity `Controller.cs`; **`export_web`** writes `.svelte`, `.threlte.svelte`, `.tsx`, `.r3f.tsx` & `.html`; **`init-project`** scaffolds full runnable apps. |

![The verified Clayform starter templates, rendered by Clayform's built-in software renderer](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/gallery.png)

---

## Closed-Loop Agent Vision in Action

```jsonc
// new_scene { "name": "Goblin", "template": "biped" }
// edit — one atomic batch:
[
  { "op": "set_palette", "set": { "skin": "#7fb04a", "shirt": "#6b4a2b", "pants": "#3d3322" } },
  { "op": "update_part", "id": "hair", "set": { "hidden": true } },
  { "op": "add_part", "part": {
      "id": "ear", "role": "ear", "shape": { "type": "cone", "height": 0.16, "radius": 0.045 },
      "attach": { "to": "head", "side": "left", "offset": [0, 0.2], "align": true, "embed": 0.2 },
      "rotation": [0, 0, -25], "mirror": true, "blend": 0.02, "material": { "color": "skin" } } }
]
```

| `render` (shaded) | `render` with `mode: "parts"` (agent part-ID vision) |
|---|---|
| ![Goblin, shaded](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/goblin.png) | ![Goblin, one color per part with a legend](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/goblin-parts.png) |

`preview_motion { "clip": "walk" }` & `preview_effect` (`fire` flipbook):

![Six frames of the goblin's walk cycle](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/goblin-walk.png)
![Eight frames of a baked fire flipbook](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/fire.png)

---

## CLI & Isomorphic SDKs (Node.js, Browser & Edge Workers)

```bash
# Auto-detect your repo & configure Claude, Cursor, VS Code, Windsurf
npx -y @s1444/clayform init-agent
npx -y @s1444/clayform scan

# Instant prompt-to-3D, 4-tier game variants, or full runnable starter project
npx -y @s1444/clayform create "medieval knight with cape and sword" -o knight.glb
npx -y @s1444/clayform variants chest --count 4 --atlas 1024 -o ./loot-chests
npx -y @s1444/clayform init-project --stack godot -o ./my-godot-game
npx -y @s1444/clayform demo -o ./clayform-demo

# Playable Godot 4 (.glb + .tscn + .gd) or Unity (.glb + Controller.cs) prefab
npx -y @s1444/clayform prefab knight -o ./godot/actors/knight --engine godot --skeleton humanoid

# Convert 2D SVG logo to 3D, or export Svelte / Next.js / R3F / Threlte interactive 3D hero
npx -y @s1444/clayform svg logo.svg -o logo.glb --depth 0.08
npx -y @s1444/clayform web robot -o RobotHero.svelte --interaction scroll-story

# 8-direction 2.5D pixel-art sprite sheet + normal map + Godot .tres, or Voronoi fracture
npx -y @s1444/clayform spritesheet dragon -o ./sprites --directions 8 --tile 64 --pixel-art
npx -y @s1444/clayform fracture barrel -o ./barrel-damage --chunks 6 --engine godot

# Retarget .bvh MoCap or Mixamo .glb, or bake High-to-Low quad retopo normal maps
npx -y @s1444/clayform retarget knight dance.bvh -o knight_dance.glb --clip-id dance
npx -y @s1444/clayform retopo knight -o knight_low.glb --res 36 --high 112 --texture 1024

# Declarative Geometry Nodes, Playable Worlds/Dungeons + NavMesh, Physics Shatter & Universal Mesh Doctor / 3D Print
npx -y @s1444/clayform geonodes suspension_bridge -o bridge.glb --param sag=1.2
npx -y @s1444/clayform world fantasy_outpost -o ./outpost-level
npx -y @s1444/clayform dungeon crypt --rooms 6 -o ./crypt-dungeon
npx -y @s1444/clayform shatter chest -o chest_shatter.glb --chunks 8
npx -y @s1444/clayform doctor ai_raw_scan.stl -o ./repaired --triangles 4000 --rig biped --3mf

# 1-Call Closed-Loop Autopilot, Character Wardrobe, 16-Bit WAV SFX, Apple AR .usdz & Blender 4.x Python
npx -y @s1444/clayform autopilot knight --target godot --equip iron_helm,knight_sword,kite_shield --nla --sfx -o ./knight-ready
npx -y @s1444/clayform equip knight --wardrobe -o ./knight-wardrobe
npx -y @s1444/clayform sfx knight --surface stone -o ./knight-sfx
npx -y @s1444/clayform usdz chronograph_watch -o watch.usdz
npx -y @s1444/clayform blender knight -o knight.blender.py
```

```html
<!-- Drop an interactive 3D Clayform model onto any webpage with 2 lines of HTML: -->
<script type="module" src="https://clayform.sadelabs.site/embed.js"></script>
<clayform-viewer template="knight" clip="walk" height="420px"></clayform-viewer>
```

```ts
import { quickCreate, generateVariants, exportWebComponent, buildScene } from '@s1444/clayform/browser';

// 1. Prompt-to-3D + 4 critic-verified game tiers (runs in Node, browser, or Cloudflare Worker)
const { scene } = quickCreate('medieval treasure chest');
const { variants, manifest, contactSheetPng } = generateVariants(scene, { count: 4 });

// 2. Export an interactive React / Next.js 3D hero with scroll-story & part hotspots
const hero = exportWebComponent(buildScene(scene), {
  format: 'react',
  interaction: 'scroll-story',
  hotspots: [{ part: 'lid', label: 'Reinforced Iron Lid' }]
});
```

---

## MCP Tools (50 Tools)

| Tool | What it does |
|---|---|
| `autopilot_asset` · `scan_project` · `create_starter_project` | 1-call closed-loop creation + equipment + self-healing critics + export + SFX + 4-panel proof PNG, repo stack auto-detection, and runnable `godot`/`unity`/`r3f`/`sveltekit` project scaffolding |
| `quick_create` · `generate_variants` · `sketch_to_3d` | One-shot prompt-to-3D (`$0` API cost), 1-call multi-tier variants + 1-draw-call shared atlas, and 2D PNG sketch → editable `clayform/1` |
| `equip_character` | Modular character customization: attach 16 weapons, shields, helmets, hats, collision capes & backpacks onto `SOCKET_*` slots, or export multi-class RPG wardrobe kits |
| `eval_geograph` · `build_world` · `build_dungeon` | Declarative `clayform-graph/1` Geometry Nodes, outdoor heightfield worlds, and constraint-solved indoor 3D modular dungeons — all with A*-verified walkable NavMesh (`_navmesh.glb` + Godot `.tscn`) |
| `bake_sfx` | Zero-cost 44.1 kHz 16-bit PCM `.wav` game & 3D web SFX synthesizer (12 physical/FM presets) + frame-synced Godot/Unity/WebAudio animation cue sheets |
| `export_usdz` · `export_blender` | Spec-compliant 64-byte aligned Apple AR / Vision Pro `.usdz` (`UsdPreviewSurface`) and clean editable Blender 4.x Python (`bpy`) scene scripts (`.blender.py`) |
| `doctor_mesh` | Universal `.glb`/`.obj`/`.stl` Mesh Doctor (weld, center/ground, decimate, LODs, colliders, auto-rig) + physical 3D printing `.stl` & `.3mf` |
| `mix_animations` · `bake_physics` | Non-Linear Animation (NLA) layered locomotion + action mixer (`run` + `attack`) + Godot/Unity state machines, and rigid-body Voronoi shatter `.glb` baker |
| `guide` · `list_templates` · `list_parts` · `list_macros` | Scene manual/JSON Schema, 53 verified templates, 19 snap-on library parts, and 7 parametric macros (`building`, `vehicle`, `foliage`, `weapon`, `modular_wall`, `biome_tile`, `ui_3d_icon`) |
| `new_scene` · `list_scenes` · `get_scene` · `import_scene` | Workspace scene lifecycle & world-space part inspection |
| `edit` · `auto_fix` · `history` | Atomic edits (`add_part`, `add_macro`, `import_svg`, sculpts, clips, effects, lights, cameras) + automatic critic repair + undo/redo |
| `render` · `inspect` · `measure` · `compare_reference` | Shaded & color-coded `mode: "parts"` views, 9 spatial/motion critics, exact surface distances, and reference IoU fitting |
| `export_prefab` · `sync_engine` | Playable Godot 4 (`.tscn` + `.gd`) / Unity (`Controller.cs`) prefabs and live engine sync with collision hulls |
| `export_web` | Interactive `.svelte`, `.threlte.svelte`, `.tsx`, `.r3f.tsx`, and `.html` 3D heroes (`cursor-follow`, `scroll-story`, part `hotspots`) |
| `bake_spritesheet` · `fracture_scene` | 8-direction 2.5D sprite sheets + 2D normal maps (`_n.png`) + `.tres`, and 3D Voronoi destruction states |
| `retarget_animation` · `rig_imported_mesh` · `generate_part` | `.bvh` MoCap & Mixamo `.glb` retargeting, static mesh auto-rigging, and local/BYOK external mesh bridge |
| `retopo_scene` · `export` · `export_kit` · `create_asset_pack` | Quad retopology (`.obj` quads) + Conformal LSCM UVs + High-to-Low normal baking, Khronos `.glb`, shared atlases, and biome packs |
| `preview_motion` · `preview_effect` · `beauty` · `pathtrace` | Animation clip strips, VFX flipbooks, shadow-mapped turntables, and studio preview renders |
| `set_layout` · `render_layout` · `export_layout` | Multi-object world assembly with gravity settling, overlap checks, and GPU-instanced `.glb` export |

## Proven in Real Games

Projects built with Clayform are featured at [clayform.sadelabs.site/showcase](https://clayform.sadelabs.site/showcase), including [Cargo Century](https://cargocentury.sadelabs.site) — a browser transport tycoon whose 118+ buildings, industries, stations, trees, and vehicles are authored as Clayform scenes.

![Cargo Century's Clayform models](https://raw.githubusercontent.com/sezginkipel/clayform/main/docs/showcase/cargo-century.png)

## License

[Apache-2.0](https://github.com/sezginkipel/clayform/blob/main/LICENSE) © Sezgin Kipel
