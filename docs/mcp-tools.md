# MCP tools

The server speaks MCP over stdio (`clayform mcp`). Tools return text, and `render`,
`preview_motion` and `preview_effect` also return PNG images. Errors come back as tool errors
with the reason and a fix, never as a crash.

## Hosting over HTTP

`clayform serve` speaks MCP over streamable HTTP instead of stdio, for a server that several
agents or people use:

```bash
CLAYFORM_TOKEN=change-me clayform serve --port 8787
```

```bash
claude mcp add --transport http clayform http://127.0.0.1:8787/mcp --header "Authorization: Bearer change-me"
```

- **One workspace per session.** Each MCP session gets its own folder under
  `<workspace>/sessions/<id>` (default workspace `.clayform-hosted`), so sessions never see each
  other's scenes. The folder is removed when the client ends the session, or after `--idle`
  minutes without a request (default 30). `--keep` keeps the folders.
- **Paths stay inside it.** Every path a tool is given (export paths, `import_scene`, reference
  images, mesh sources and style sheets named in a scene, scene files named in a layout) is
  resolved inside the session's folder. Anything that points outside is refused with a message
  saying so, and an edit that would reach outside is taken back.
- **A token for anything public.** With `--token` (or `CLAYFORM_TOKEN`) every request needs
  `Authorization: Bearer <token>`. The server refuses to listen on a non-loopback address
  without one. On loopback it also checks the `Host` header, which blocks DNS-rebinding pages.
- **Limits.** At most `--max-sessions` sessions at once (default 16). Builds are CPU-heavy, so
  put a hosted server behind whatever rate limiting you already use.

## `guide`

`{ topic?: "manual" | "schema" }`. The agent manual, or the full JSON Schema. Read it once per session.

## `list_templates`

No arguments. One line per template: id, title, tags, what to change. See [templates](templates.md).

## `list_parts`

`{ query? }`. Search the [part library](parts.md). Add a part with the `add_library_part` edit op.

## `new_scene`

`{ name, template? }`. Creates a scene (id = a slug of the name) and returns a part summary
with resolved world positions plus the critics.

## `list_scenes` · `get_scene`

`get_scene { scene, format?: "summary" | "json" }`. The summary lists each part with shape, placement,
world center and size. `json` returns the document.

## `edit`

`{ scene, ops: Op[], render?: boolean }`. Applies ops in order, **all or nothing**. It returns what
changed and the critics, plus a three-quarter image when `render: true`.

| op | fields |
|---|---|
| `add_part` | `part`, `after?` (a part id, or `"start"`) |
| `add_library_part` | `name`, `id`, `attach`, `size?`, `mirror?`, `color?`, `after?` |
| `update_part` | `id`, `set` |
| `remove_part` | `id`, `cascade?` (also remove parts attached to it) |
| `rename_part` | `id`, `to` (references follow) |
| `duplicate_part` | `id`, `as`, `set?` |
| `add_sculpt` · `update_sculpt` · `remove_sculpt` | `sculpt` / `id`, `set` / `id` |
| `add_clip` · `update_clip` · `remove_clip` | `clip` / `id`, `set` / `id` |
| `add_effect` · `update_effect` · `remove_effect` | `effect` / `id`, `set` / `id` |
| `add_light` · `remove_light` · `set_lights` | `light` / `id` / `lights` (`KHR_lights_punctual` directional, point, spot) |
| `add_camera` · `remove_camera` · `set_cameras` | `camera` / `id` / `cameras` (glTF perspective & orthographic camera nodes) |
| `set_settings` | `set` (`resolution`, `edges`, `skinning: "blend"\|"smooth"`, `uvMode: "charts"\|"conformal"`, `gridSnap`, …) |
| `set_palette` | `set` (a `null` value removes a color) |
| `set_meta` | `name?`, `notes?` |
| `replace` | `scene` (a whole document) |

`set` merges objects, replaces arrays, and `null` removes a field. Giving a new `shape.type`
replaces the shape.

<!-- verify: ops quadruped -->
```json
[
  { "op": "update_part", "id": "tail", "set": { "shape": { "radius": [0.05, 0.045, 0.03] } } },
  { "op": "duplicate_part", "id": "ear", "as": "ear_tuft", "set": { "shape": { "radii": [0.02, 0.05, 0.015] }, "attach": { "embed": 0.9 } } },
  { "op": "add_clip", "clip": { "id": "happy", "type": "hop", "speed": 1.4 } }
]
```

A failing batch returns, for example:

```
nothing was changed:
op 1 (remove_part): no part "ghost"
```

## `render`

`{ scene, views?, mode?, size? }`

- `views`: `front`, `back`, `left`, `right`, `top`, `bottom`, `three_quarter`,
  `three_quarter_back`, or `{ "yaw": deg, "pitch": deg }`. The default is front, left, top,
  three-quarter. Front, side and top views are orthographic (for proportions), and the
  three-quarter views are perspective.
- `mode`: `shaded` (default), `parts` (a color per part, with a legend in the image and in the
  text), `clay`, `normals`, `depth`.
- `size`: tile size in pixels, 128–768.

Add `compare: "previous"` to see the state before the last edit (top row) and now (bottom row)
with one camera. The text lists which parts were added, removed or changed.

## `beauty`

`{ scene, light?, background?, size?, yaw?, pitch?, clip?, time?, turntable?, path? }`

A picture to show people: a README, a store page, a [showcase](showcase.md) entry. Use `render`
to judge shape, because it keeps the grid and the part colors.

- `light`: `studio` (default), `sunset` (a low warm sun with long shadows), `overcast` (soft, low
  contrast) or `night` (cool and dim, so glowing parts carry the picture).
- `background`: `preset` (the light's own gradient, with a floor that fades into it),
  `transparent` (the model and its shadow over nothing, for compositing), or a `#rrggbb` color.
- Shadows come from a shadow map, so parts shade each other (a roof over a wall, a hat brim over a
  face) and the ground shadow is soft and follows the real shape. Ambient occlusion is the
  per-vertex occlusion every build bakes.
- `yaw` and `pitch` place the camera (default 35° and 18°). The framing fits the model's box.
- `clip` and `time` pose the model at a moment of a clip.
- `turntable: { frames?: 36, seconds?: 4 }` writes one full turn as an animated PNG. It plays in
  every browser, on GitHub and on store pages, and it keeps full color and transparency; anything
  that does not know APNG shows the first frame. With a `clip`, the model plays it while the camera
  turns. The framing is fixed for the whole turn.

![The house in sunset light and the knight on a transparent background](beauty.png)

![A turntable of the robot template, an animated PNG](turntable.png)

## `compare_reference`

`{ scene, image, view? }`. Fits the model to a reference PNG seen from `view` (default
`front`): an IoU score, an overlay image, and sentences naming the parts that are too wide or
narrow. See [matching a reference](matching-a-reference.md).

## `measure`

`{ scene, queries: Query[] }`. Exact answers instead of judging from a picture. Meters, in the
grounded world the renders show.

| query | answers |
|---|---|
| `{ "between": ["hand", "leg"] }` | the surface-to-surface distance and closest points; a negative number is how deep they overlap. It is measured on the parts' own shapes, so it works for parts that blend together |
| `{ "part": "head" }` | size, center, bounds, and whether it touches the ground |
| `{ "ratio": ["head", "body"], "axis": "y" }` | size of one over the other along `x`, `y`, `z` or `max` |
| `{ "pixel": { "view": "front", "x": 190, "y": 60, "size": 384 } }` | which part is at that pixel of a `render` tile of that view and size |

Real output for the robot template, for the queries `[{"part":"head"}, {"ratio":["head","torso"],"axis":"x"}, {"between":["claw","leg"]}]`:

```
head: size 34.0 cm × 26.4 cm × 28.2 cm, center [0, 0.9475, 0.0009], from [-0.1702, 0.8157, -0.1401] to [0.1702, 1.0792, 0.1419]
head / torso along x: 0.7329 (34.0 cm / 46.4 cm)
claw to leg: 9.5 cm apart, closest points [0.2702, 0.3513, -0.0066] and [0.175, 0.3513, -0.0066]
```

## `inspect`

`{ scene }`. The part summary, [critics](critics.md), and a ground-contact check for every clip.

## `preview_motion`

`{ scene, clip, frames?, view? }`. A film strip of a clip (default 6 frames from the left)
with frame times, the joints that move, and the lowest point reached.

## `preview_effect`

`{ scene, effect }`. Up to 8 baked frames on a background that suits the blend mode.

## `export`

`{ scene, format?, path?, triangles?, effect?, bakeAo?, lods?, collision?, engine?, texture?, shading?, bands?, outline? }`.
See [levels of detail and collision](export.md#levels-of-detail-and-collision),
[textures](export.md#textures) and [flat, toon and outlines](export.md#flat-toon-and-outlines).

| format | writes |
|---|---|
| `glb` (default) | meshes, materials, vertex colors; a skin and animations when the scene has clips |
| `obj` | static geometry with vertex colors |
| `json` | the scene document |
| `flipbook` | an effect as a sprite sheet PNG plus a JSON of frames, fps and blend |

Triangles are reduced while keeping the shape within 0.4% of its size, or down to `triangles`
if given. See [export](export.md).

## `export_kit`

`{ scenes, dir?, atlas?, triangles?, embed?, shading?, bands?, outline?, collision?, engine? }`.
Separate GLBs that share one texture atlas, plus `atlas.png`. Returns the atlas image. See [kits](export.md#kits).

## `history`

`{ scene, action: "undo" | "redo" | "snapshot" | "restore" | "list", label? }`. Every `edit`
is one undo step. Snapshots are named and also saved to disk.

## `import_scene`

`{ path? , json?, name? }`. Loads a `.clay.json` into the workspace.

## `auto_fix`

`{ scene }`. Extracts and atomically applies non-conflicting `suggested_ops` returned by the geometric and readability critics (`buried`, `too-small`, `cloth`, `colors-blend`, `over-budget`), then returns the updated critic report.

## `generate_part`

`{ scene, id, prompt, provider?, api_key?, endpoint?, role?, attach?, size?, keep?, socket? }`.
Generates a detailed 3D mesh from a text prompt or image URL and attaches it into the procedural scene as a `shape: { type: "mesh" }` part:

- **`provider: "local"` (default, 100% free):** Calls a local open-weight server (`TripoSR`, `Hunyuan3D`, `TRELLIS`) at `endpoint` or `CLAYFORM_3D_ENDPOINT`.
- **`provider: "meshy"` or `"tripo"` (BYOK / pay-as-you-use):** Uses the caller's own `api_key` parameter (or `MESHY_API_KEY` / `TRIPO_API_KEY` env var). Zero shared or hosted API keys are required.

## `sync_engine`

`{ scene, engine: "godot" | "unity" | "unreal", project_dir, subdir?, triangles?, lods?, collision?, skeleton?, texture? }`.
Exports an engine-configured `.glb` with collision hulls (`-convcolonly` for Godot 4, `_collider` for Unity, `UCX_` for Unreal), writes engine sidecars (`.glb.import` for Godot 4, `.clayform.json` manifest for Unity/Unreal), and runs `validateEngineExport`.

## `create_asset_pack`

`{ name, assets, dir?, style?, palette?, shading?, outline?, atlas?, triangles?, collision?, engine?, auto_fix? }`.
Builds a cohesive multi-asset biome or world pack sharing one `clayform-style/1` stylesheet, runs `auto_fix` on each asset, bakes a single shared PBR texture atlas (`atlas.png`), and exports both individual `.glb` files and a physics-settled showcase layout (`<name>_layout.glb` + `pack_preview.png`).

## `list_macros`

Lists parametric 3D macro builders (`building`, `vehicle`, `foliage`, `weapon`, `modular_wall`, `biome_tile`, `ui_3d_icon`) that expand into ordinary editable `clayform/1` parts inside `edit` via `{ "op": "add_macro", "kind": "...", "id": "...", "params": { ... } }`, saving ~70% of agent tokens.
`edit` also accepts `{ "op": "import_svg", "id": "logo", "svg": "<svg>...</svg>", "depth": 0.08, "bevel": 0.006 }` to extrude 2D SVG icons/logos into beveled 3D parts (with automatic interior hole carving).

## `export_web`

`{ scene, format?: "html" | "svelte" | "threlte" | "react" | "r3f", interaction?: "cursor-follow" | "scroll-rotate" | "scroll-story" | "hover-bounce" | "exploded" | "orbit", hotspots?: [{ part, label, detail? }], scroll_stages?: [{ progress, yaw, pitch?, zoom?, explode? }], embed_glb?, path? }`.
Generates a single-file interactive 3D hero or scene-graph component (`<clayform-model>` HTML Custom Element, Svelte 5 `.svelte`, Threlte `.threlte.svelte`, React/Next.js `'use client'` `.tsx`, or React Three Fiber `.r3f.tsx`) with `IntersectionObserver` auto-pause, `prefers-reduced-motion` support, scroll-driven camera keyframes (`scroll-story`), and semantic part-anchored HTML callout pins (`hotspots` — pass the part ID and label, zero 3D coordinate math). See [3D for websites](web.md).

## `bake_spritesheet`

`{ scene, clips?, frames?, directions?: 1 | 4 | 8, tile_size?, pitch?, ortho?, pixel_art?, color_levels?, outline?, normal_map?, dir? }`.
Software-rasterizes any 3D model and its animation clips across up to 8 isometric/orthographic directions into `spritesheet.png`, a camera-space 2D lighting normal map `spritesheet_n.png`, `spritesheet.json`, and a Godot 4 `SpriteFrames` `spritesheet.tres` resource.

## `fracture_scene`

`{ scene, chunks?, severity?, seed?, engine?, dir? }`.
Exports three game-ready destructible variants (`<scene>_intact.glb`, `<scene>_damaged.glb`, and `<scene>_destroyed.glb` with sealed 3D Voronoi debris chunks and per-chunk convex collision hulls).

## `rig_imported_mesh`

`{ mesh_path, name?, archetype?: "biped" | "quadruped" | "vehicle", target_size?, color?, skeleton?: "parts" | "humanoid" | "mixamo" | "unreal", path? }`.
Normalizes and grounds any static `.glb` or `.obj` mesh, binds smooth 4-bone skin weights onto a proportional rig with `SOCKET_hand` / `SOCKET_head`, and exports an animated `.glb`.

## `export_prefab`

`{ scene, engine?: "godot" | "unity", kind?: "character" | "prop" | "vehicle", slug?, godot_res_dir?, skeleton?, triangles?, dir? }`.
Exports a ready-to-play game prefab bundle: `<slug>.glb` together with a Godot 4 `<slug>.tscn` (`CharacterBody3D` or `RigidBody3D` + `CapsuleShape3D`) and `<slug>.gd` controller calibrated to Clayform's planted gait speed (`extras.speed`, zero foot sliding) with `attach_to_socket`, or a Unity `<Pascal>Controller.cs` `MonoBehaviour`.

## `retopo_scene`

`{ scene, target_resolution?, high_resolution?, texture?, relax_passes?, dir? }`.
Retopologizes a sculpted SDF scene into a clean quad-dominant low-poly mesh with tangential edge-loop relaxation projected onto the zero-level set, smooth heat-diffused multi-bone skin weights, Conformal LSCM UV unwrapping, and baked High-to-Low tangent-space normal, AO, weathering, and ORM maps (`<scene>_retopo.glb`, `<scene>_quad.obj`, `<scene>_normal.png`, `<scene>_orm.png`, `<scene>_albedo.png`). See [hyper-realism & retopology](realism.md).

## `retarget_animation`

`{ scene, anim_path?, bvh_text?, clip_id?, speed? }`.
Imports an external `.bvh` motion-capture file (path or inline `bvh_text`) or an animated `.glb` file (Mixamo, Quaternius, KayKit), automatically maps humanoid/creature bones onto the Clayform rig (aligning T-pose vs A-pose limb vectors and scaling root hip stride by leg-length ratio to eliminate foot sliding), saves the clip on the scene, and returns a rendered 5-frame motion preview strip.

## `quick_create`

`{ prompt, name?, resolution? }`.
One-shot deterministic Prompt-to-3D scaffold (`0` API cost, runs 100% locally on CPU). Turns a natural-language description (e.g. `"medieval knight with velvet cape"`, `"forest biome tile"`, `"gold lightning 3D SaaS icon"`, `"weathered cyberpunk robot"`) into a validated `clayform/1` scene, saves it in the workspace, and returns a 2-view PNG preview + critic report.

## `pathtrace`

`{ scene, size?, samples?, env?: "studio" | "dramatic_dark" | "sunset" | "cyber_neon", background?, yaw?, pitch?, aperture?, clip?, time?, camera?, path? }`.
Zero-GPU CPU SAH-BVH studio ray-tracer (`renderPathtraced`) for high-detail preview renders with multi-bounce glass refraction, subsurface scattering, and studio softboxes.

## `create_starter_project`

`{ stack: "godot" | "unity" | "r3f" | "sveltekit", scene?, template?, project_name?, dir? }`.
Scaffolds a complete, runnable 3D starter project (`godot`, `unity`, `r3f`, or `sveltekit`) pre-loaded with a Clayform asset and multi-IDE MCP config.

## `generate_variants`

`{ scene, count?, themes?: ("common" | "frost" | "ember" | "arcane" | "emerald" | "royal" | "obsidian" | "cyber")[], shared_atlas?, dir? }`.
Derives 2..8 critic-verified game or web variants from any workspace scene or built-in template ID in a single call. Emits individual `.glb` and `.clay.json` files, a `variants.json` loot/enemy/theme manifest, a labeled side-by-side `variants_sheet.png` preview, and an optional `atlas.png` shared PBR texture atlas (`shared_atlas: 1024`) so all variants render in **1 draw call**.

## `scan_project`

`{ dir? }`.
Inspects an existing repository (`project.godot`, Unity `Assets/`, Unreal `.uproject`, or `package.json` for SvelteKit, Threlte, Next.js, React Three Fiber, Astro, Three.js) and returns the exact recommended asset output folder, export tool/format, triangle budget, and step-by-step Clayform MCP recipe.

## `eval_geograph`

`{ preset?: "suspension_bridge" | "spiral_staircase" | "overgrown_pillar" | "scifi_corridor" | "castle_rampart" | "cable_rack", graph?, params?, scene_id?, seed? }`.
Evaluates a declarative Geometry Nodes graph (`clayform-graph/1` — `primitive`, `catenary_cable`, `helical_stairs`, `ivy_growth` space-colonization foliage, `boolean_grid`, `radial_array`, `scatter_on_surface`, `curve_array`) or built-in preset into a workspace `clayform/1` scene and returns a rendered preview.

## `doctor_mesh`

`{ mesh_path, target_triangles?, target_height?, auto_rig?: "none" | "biped" | "quadruped" | "vehicle", lods?, colliders?, print_3mf?, print_stl?, print_scale_mm?, dir? }`.
Universal External Mesh Doctor & Physical 3D Print pipeline: ingests any `.glb`, `.obj`, or `.stl` (ASCII/binary, including Meshy/Tripo/Rodin/Blender exports), welds open cracks, strips degenerate slivers, reports watertight manifold health, centers X/Z pivot and grounds to `y = 0`, decimates to `target_triangles`, generates `LOD1`/`LOD2` + convex collision hulls, optionally auto-rigs, and exports Khronos `.glb` plus physical 3D-printable `.stl` and zipped ISO `.3mf` files.

## `build_world`

`{ preset?: "fantasy_outpost" | "island_sanctuary", spec?, export_godot?, export_html?, dir? }`.
Composes a complete playable 3D world (`clayform-world/1`) with multi-octave heightfield terrain, carved roads and rivers, height/slope biome splatting, grounded prop scattering, slope-filtered walkable NavMesh extraction (`<slug>_navmesh.glb`), and A* `SPAWN_player` → `TRIGGER_goal` reachability verification, plus optional Godot 4 `.tscn` (`NavigationRegion3D`) and standalone playable HTML5 world export.

## `mix_animations`

`{ scene, base_clip, overlay_clip, clip_id?, mask_preset?: "upper_body" | "lower_body" | "head_and_arms" | "full", weight?, engine_script?: "godot" | "unity", script_path? }`.
Non-Linear Animation (NLA) layered clip mixer: blends a base locomotion clip (e.g. `run`) with an upper-body action clip (e.g. `attack`) using bone-group masks, saves the composite clip on the scene, optionally writes a Godot `.gd` or Unity `.cs` state machine script, and returns a 5-frame motion strip.

## `bake_physics`

`{ scene, chunks?, duration?, fps?, impulse?, gravity?, restitution?, seed?, path? }`.
Zero-GPU rigid-body Voronoi destruction baker: fractures any workspace scene or template into 3D chunks and simulates deterministic radial blast impulse, gravity, ground plane bounce, friction, and angular spin into a Khronos-valid keyframe-animated `.glb` + 5-frame motion preview strip.

## `sketch_to_3d`

`{ id, image_path, mode?: "auto" | "stack" | "lathe" | "biped", height? }`.
Zero-cost 2D PNG silhouette / concept sketch → editable `clayform/1` scene decomposer with bilateral symmetry & biped-leg detection and coordinate-descent IoU refinement.

## `equip_character`

`{ scene, items?: ("iron_helm" | "wizard_hat" | "cyber_visor" | "royal_crown" | "knight_sword" | "arcane_staff" | "plasma_blade" | "battle_hammer" | "kite_shield" | "buckler_shield" | "lantern_offhand" | "hero_cape" | "adventurer_pack" | "jetpack" | "plate_pauldrons" | "utility_belt")[], body_build?: "balanced" | "heroic" | "stout" | "agile", accent_color?, wardrobe_kit?, engine?: "godot" | "unity", dir? }`.
Attaches modular weapons, shields, helmets, hats, collision cloth capes, backpacks, jetpacks, and pauldrons onto semantic slots (`SOCKET_*`), adjusts character proportions, or exports a multi-loadout RPG wardrobe kit (`wardrobe.json` + Godot 4 `.gd` / Unity `.cs` runtime loadout switcher).

## `build_dungeon`

`{ theme?: "crypt" | "scifi_station" | "castle_keep" | "cyber_arena", rooms?, grid_cols?, grid_rows?, tile_size?, seed?, spec?, dir? }`.
Constraint-solved 3D modular indoor dungeon & level architect (`clayform-dungeon/1`): guarantees 100% room connectivity via MST + loop corridors, carves doorway lintel arches, places `KHR_lights_punctual` wall torches and props, extracts an indoor walkable NavMesh (`_navmesh.glb`), verifies A* `SPAWN_player` → `TRIGGER_exit` reachability, and exports `.glb`, Godot 4 `.tscn` (`NavigationRegion3D` + `OmniLight3D`), and a standalone playable HTML5 3D explorer.

## `bake_sfx`

`{ preset?: "footstep_stone" | "footstep_grass" | "footstep_metal" | "sword_swing" | "sword_hit_armor" | "chest_open" | "voronoi_shatter" | "laser_blast" | "jump_whoosh" | "coin_pickup" | "ui_hover_chime" | "ambient_dungeon_drone", scene?, surface?: "stone" | "grass" | "metal", pitch?, duration?, dir? }`.
Synthesizes zero-cost 44.1 kHz 16-bit PCM `.wav` game and 3D web sound effects or inspects a workspace scene/template's animation clips (`walk`, `run`, `attack`, `jump`, `die`) to emit frame-synced `.wav` cues + Godot 4 `AudioStreamPlayer3D` `.gd`, Unity `AnimationEvents` `.cs`, and WebAudio `.js` triggers.

## `export_usdz`

`{ scene, triangles?, path? }`.
Exports any workspace scene or template as a spec-compliant, uncompressed **64-byte aligned** Universal Scene Description (`.usdz`) archive with `UsdPreviewSurface` PBR materials — ready for Apple iOS Safari `<a rel="ar">` Quick Look, visionOS / Apple Vision Pro, and 3D product pages.

## `export_blender`

`{ scene, clear_existing?, path? }`.
Translates any semantic `clayform/1` scene or template into a clean, human-editable Blender 4.x Python (`bpy`) scene script (`.blender.py`) with named Collections, Principled BSDF PBR materials, Boolean `carve` modifiers, Bevel modifiers, and punctual lights.

## `autopilot_asset`

`{ prompt?, scene?, name?, target?: "godot" | "unity" | "svelte" | "react" | "r3f" | "threlte" | "html" | "usdz" | "blender" | "glb", equip?, body_build?, mix_locomotion_attack?, include_sfx?, max_triangles?, dir? }`.
1-call closed-loop autonomous director: scaffolds or loads a scene, equips modular armor/weapons, optionally mixes NLA `run` + `attack`, runs up to 3 self-healing critic passes (`critique` → `extractFixes` → `applyOps`), simplifies to `max_triangles`, synthesizes matched `.wav` audio cues, writes the target engine/web/AR/Blender bundle, and returns a `1200×675` 4-panel visual proof card.

