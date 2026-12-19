# Changelog

## 0.23.0 — 2026-12-19

1-call autonomous closed-loop Autopilot Director, modular character wardrobe & equipment kitbashing, constraint-solved 3D modular dungeons with indoor walkable NavMeshes, zero-cost procedural 16-bit `.wav` game & web audio SFX synthesis, Apple AR / Vision Pro `.usdz` & editable Blender 4.x `.blender.py` round-trip exporters, A2A `/.well-known/agent.json`, and 2 new browser tools (**50 MCP tools total**):

- **1-Call Closed-Loop Autonomous Asset Director (`autopilotAsset`, `autopilot_asset` MCP tool, `clayform autopilot`)**: executes prompt/template creation, modular character equipment, NLA `run` + `attack` layering, up to 3 iterative self-healing critic passes (`critique` -> `extractFixes` -> `applyOps`), triangle-budget simplification, matched `.wav` audio cue synthesis, target bundle export (`godot`, `unity`, `svelte`, `react`, `r3f`, `threlte`, `html`, `usdz`, `blender`, `glb`), and a `1200×675` 4-panel proof card in a single call.
- **Modular Character Wardrobe & Equipment Kitbasher (`equipCharacter`, `generateWardrobeKit`, `EQUIPMENT_CATALOG`, `equip_character` MCP tool, `clayform equip`)**: attaches 16 modular weapons, shields, helmets, hats, collision cloth capes, backpacks, jetpacks, and pauldrons onto semantic slots with automatic `SOCKET_*` tagging, body proportion presets (`balanced`, `heroic`, `stout`, `agile`), and multi-loadout RPG wardrobe kits (`wardrobe.json` + Godot 4 `.gd` / Unity `.cs` runtime loadout switchers).
- **Constraint-Solved 3D Modular Dungeon & Interior Level Architect (`buildDungeon`, `DUNGEON_PRESETS`, `build_dungeon` MCP tool, `clayform dungeon`)**: grid-exact indoor level generator (`crypt`, `scifi_station`, `castle_keep`, `cyber_arena`) with MST + loop room connectivity, auto-carved doorway lintel arches, `KHR_lights_punctual` wall torches, props, walkable indoor NavMesh (`_navmesh.glb`), deterministic A* `SPAWN_player` -> `TRIGGER_exit` path verification, Godot 4 `.tscn` (`NavigationRegion3D` + `OmniLight3D`), and standalone playable HTML5 3D dungeon explorer.
- **Procedural 16-Bit `.wav` Game & 3D Web Audio SFX + Animation Cue Baker (`synthesizeSfx`, `bakeClipAudioCueSheet`, `SFX_PRESETS`, `bake_sfx` MCP tool, `clayform sfx`)**: zero-cost, zero-dependency 44.1 kHz 16-bit PCM RIFF `.wav` synthesizer across 12 physical/FM/modal presets (`footstep_stone`, `footstep_grass`, `footstep_metal`, `sword_swing`, `sword_hit_armor`, `chest_open`, `voronoi_shatter`, `laser_blast`, `jump_whoosh`, `coin_pickup`, `ui_hover_chime`, `ambient_dungeon_drone`) plus frame-synced animation cue sheets for Godot 4, Unity, and WebAudio.
- **Apple AR / Vision Pro `.usdz` & Editable Blender 4.x `.blender.py` Exporters (`exportUsdz`, `exportUsda`, `exportBlenderScript`, `export_usdz` & `export_blender` MCP tools, `clayform usdz` & `clayform blender`)**: 64-byte aligned uncompressed Pixar/Apple `.usdz` (`UsdPreviewSurface`) for iOS Safari `<a rel="ar">` Quick Look & visionOS, plus human-editable Blender 4.x Python (`bpy`) scene scripts with Collections, Principled BSDF materials, Boolean carve modifiers, and punctual lights (**50 MCP tools total**).
- **New Free Browser 3D Tools, A2A Discovery & 10-Format Template Downloads (`site/`)**: adds `/tools/dungeon-generator` (live Three.js 3D dungeon + NavMesh builder), `/tools/sfx-forge` (live waveform + browser `.wav` audio synthesizer), A2A Agent Discovery Card (`/.well-known/agent.json`), and 1-click `.usdz` + `.blender.py` downloads in `/play` and across all 53 `/templates/[slug]` pages.

## 0.22.0 — 2026-12-18

Blender-caliber procedural authoring, external mesh repair, 3D printing, playable 3D worlds with walkable NavMeshes, NLA animation layering & rigid-body destruction physics, zero-login browser 3D tools, `<clayform-viewer>` Web Component, 53 SEO template pages, and official VS Code / Cursor extension:

- **Declarative Geometry Nodes & Parametric Generator Graph (`evaluateGeoGraph`, `GEO_GRAPH_PRESETS`, `eval_geograph` MCP tool, `clayform geonodes`)**: zero-`node:*` `clayform-graph/1` procedural graph engine with catenary cables/suspension bridges, helical stairs, space-colonization climbing ivy & foliage, boolean panel grids, radial arrays, Poisson surface scatter, 6 built-in presets (`suspension_bridge`, `spiral_staircase`, `overgrown_pillar`, `scifi_corridor`, `castle_rampart`, `cable_rack`), and live parametric sliders in `/play`.
- **Universal External Mesh Doctor & Physical 3D Printing Pipeline (`doctorMesh`, `readStl`, `exportStl`, `export3mf`, `doctor_mesh` MCP tool, `clayform doctor` / `clayform print`)**: ingests any external `.glb`, `.obj`, or ASCII/binary `.stl` (Meshy, Tripo, Rodin, Sketchfab, Blender), welds open cracks, strips degenerate slivers, diagnoses watertight manifold status, centers X/Z pivot and grounds to `y = 0`, decimates via `MeshoptSimplifier`, generates `LOD1`/`LOD2` + convex collision hulls, optionally auto-rigs, and exports Khronos `.glb` plus physical 3D-printable binary `.stl` and zipped ISO `.3mf` packages.
- **Playable 3D World & Walkable NavMesh Composer (`buildWorld`, `WORLD_PRESETS`, `build_world` MCP tool, `clayform world`)**: composes `clayform-world/1` playable levels with multi-octave heightfield terrain, carved roads/rivers, biome splatting, grounded prop scattering, slope-filtered walkable NavMesh extraction (`_navmesh.glb`), and deterministic A* `SPAWN_player` → `TRIGGER_goal` reachability verification, exporting multi-node `.glb`, Godot 4 `.tscn` (`NavigationRegion3D`), and single-file playable HTML5 3D worlds.
- **Non-Linear Animation (NLA) Layered Mixer & Rigid-Body Voronoi Physics Baker (`mixLayeredClip`, `exportStateMachine`, `bakeRigidBodyDestruction`, `mix_animations` & `bake_physics` MCP tools, `clayform shatter`)**: layers locomotion + upper-body action clips (`run` + `attack`) with bone-group masks, emits Godot `.gd` / Unity `.cs` state machines, and bakes deterministic radial blast + gravity + ground-bounce Voronoi destruction directly into Khronos-valid animated `.glb` clips.
- **2D Sketch → 3D Decomposer, Procedural PBR Material Graph & Viral 4-Panel Showcase Cards (`sketchToScene`, `bakeProceduralMaterial`, `renderViralShowcase`, `sketch_to_3d` MCP tool, `clayform sketch` & `clayform showcase-card`)**: zero-cost PNG silhouette-to-`clayform/1` decomposition (**44 MCP tools total**), 6 procedural PBR material recipes (`albedoPng`, `normalPng`, `ormPng`), and `1200×675` 4-panel proof card generation.
- **Interactive Viewport Part Picking, Free Browser 3D Tools, `<clayform-viewer>` Embed, 53 Template Pages & VS Code Extension**: adds click-to-select 3D raycast part manipulation & `?embed=1` mode in `/play`, drop-in `<clayform-viewer>` Web Component (`/embed.js`), 3 zero-login browser tools (`/tools/svg-to-3d`, `/tools/mesh-doctor`, `/tools/sprite-baker`), 53 indexable `/templates/[slug]` pages with `Schema.org/3DModel` & 8 downloads each, `glama.json`, and `vscode-clayform/`.

## 0.21.0 — 2026-12-15

Agent-native workflow automation for AI coding agents, game developers, and 3D website builders: automatic repo stack detection (`scan_project`), 1-call multi-tier variant & 1-draw-call atlas generation (`generate_variants`), scroll-story & part-anchored HTML hotspots for 3D web heroes (`export_web`), and an Agent × Game × Web landing page & studio experience:

- **One-Call Multi-Tier Game & Web Variants (`generateVariants`, `generate_variants` MCP tool, `clayform variants`)**: deterministically derives `2..8` critic-verified variants (`common`, `frost`, `ember`, `arcane`, `emerald`, `royal`, `obsidian`, `cyber`) from any template or workspace scene with accessible high-contrast palettes, tier scale/glow progression, a labeled contact-sheet preview PNG, a structured `variants.json` loot/enemy/A-B manifest, and optional `shared_atlas` packing (`exportKit`) so all variants render in **1 draw call**.
- **Automatic Repository Stack & Path Scanner (`scanProjectContext`, `scan_project` MCP tool, `clayform scan`, auto-detecting `clayform init-agent`)**: inspects `project.godot`, Unity `Assets/`, Unreal `.uproject`, and `package.json` (`@sveltejs/kit`, `@threlte/core`, `next`, `@react-three/fiber`, `astro`, `three`) to return the exact recommended output folder, format, triangle budget, and Clayform MCP recipe — and configures IDE rules automatically when `clayform init-agent` is run without `--stack` (**38 MCP tools total**).
- **Scroll-Story Keyframes & Part-Anchored HTML Hotspots (`exportWebComponent` / `export_web`)**: adds `interaction: "scroll-story"` (`scrollStages` multi-keyframe yaw/pitch/zoom/explode interpolation across page scroll) and `hotspots: [{ part: "head", label: "..." }]` (`resolveWebHotspots` resolves semantic Clayform part IDs to exact 3D anchors and projects accessible HTML callout pins over the 3D canvas in `.svelte`, `.tsx`, and `.html` — zero manual `[x, y, z]` coordinate guessing for agents).
- **Agent-First Landing Page (`/`), `/play` Workflow Studio & README**: refocused around how AI coding agents (Claude Code, Cursor, VS Code Copilot, Windsurf) pair with game developers and 3D website builders to ship rigged prefabs, variants, 2.5D sprites, and interactive web heroes in seconds.

## 0.20.0 — 2026-12-15

True zero-GPU CPU SAH-BVH path-tracer / ray-tracer, per-pixel 3D micro-surface PBR, volumetric subsurface scattering, anisotropic brushed metals, prism dispersion, 6 photorealistic studio templates, and 1-command runnable Godot / Unity / R3F / SvelteKit starter projects:

- **Zero-GPU CPU SAH-BVH Hybrid Path-Tracer (`renderPathtraced`, `renderBeauty({ quality: "hyper" })`, `pathtrace` MCP tool, `clayform pathtrace`)**: solves the single-layer software rasterizer limits by tracing multi-bounce Snell's Law refraction through layered glass and submerged liquids/watch dials, Total Internal Reflection, Beer-Lambert volumetric absorption, RGB prism dispersion, per-pixel 3D procedural micro-normal & micro-roughness finite differences, anisotropic GGX metals, thin-film iridescence, volumetric thickness subsurface scattering, HDR multi-panel softbox IBL, colored caustic floor shadows, rough-glossy floor reflections, thin-lens Depth of Field (`aperture`), and ACES Filmic tone mapping — 100% on CPU (Node.js, browser & edge workers).
- **7 Precision Micro-Surface Presets & Khronos Extensions (`KHR_materials_anisotropy`, `KHR_materials_dispersion`, `subsurface`)**: expands built-in material presets to **28** with `brushed_metal`, `carbon_fiber`, `knurled`, `anodized`, `damascus`, `jade`, and `amber`, plus `subsurface`, `subsurfaceColor`, `anisotropy`, `anisotropyRotation`, and `dispersion` across `clayform/1`, glTF 2.0 export, CPU path-tracing, and `@s1444/clayform/studio` (including procedural HDR `createStudioSoftboxEnvTexture` for Three.js `PMREMGenerator`).
- **6 Photorealistic Industrial, Optical & Subsurface Masterpiece Templates (`53` verified templates total)**: adds `chronograph_watch` (sapphire `IOR 1.77` dome refracting gold/crimson hands & sub-dials), `vintage_camera` (rainbow coated front lens over dark iris + knurled dials & leatherette), `crystal_decanter` (cut dispersive crystal with golden-amber liquid volume & diamond stopper), `tactical_helmet` (curvature titanium edge-wear, carbon twill mandibles & cyan HUD behind iridescent visor), `jade_guardian` (carved emerald nephrite with volumetric `subsurface` glow across thin horns/fins), and `studio_headphones` (carbon-fiber cups, knurled copper open-back grilles, velvet earpads & leather arch) — all passing every Clayform critic with `0` errors and `0` warnings.
- **One-Command Runnable Starter Project Generator (`createStarterProject`, `create_starter_project` MCP tool, `clayform init-project`)**: scaffolds complete runnable **Godot 4** (`project.godot` + `main.tscn` + prefab), **Unity** (`Assets/Clayform/` + `ClayformStudioBootstrap.cs`), **React Three Fiber** (Vite + R3F + `@s1444/clayform/studio`), and **SvelteKit 5** (Three.js + `@s1444/clayform/studio`) projects in seconds (now **32 MCP tools**).
- **Live Browser Studio (`/play`) & Quantitative Token Benchmarks (`/benchmark`)**: defaults `/play` to `chronograph_watch` with HDR softbox PMREM reflections, a 6-template Hyper-Real Showcase bar, and in-browser CPU BVH **Ray-Trace Photo (PNG)** export, plus measured token-efficiency benchmarks comparing Clayform vs raw Blender `bpy` Python.

## 0.19.0 — 2026-12-14

Zero-friction adoption, instant deterministic Prompt-to-3D (`quick_create`), multi-IDE MCP onboarding, and MCP Registry discovery:

- **One-Shot Deterministic Prompt-to-3D (`quickCreate`, `quick_create` MCP tool, `clayform create`, `clayform demo`)**: converts natural-language descriptions (e.g. `"weathered cyberpunk robot with glass visor and chamfer"`, `"cobalt glass potion bottle with studio lighting"`, `"forest biome tile"`, `"gold lightning 3D SaaS icon"`) into validated `clayform/1` scenes with physical PBR, SDF curvature weathering, fur cards, colliding cloth capes, and punctual studio lighting — 100% locally on CPU at `$0` API cost (now 30 MCP tools).
- **Multi-IDE Zero-Friction Setup (`init-agent`)**: generates `.cursor/mcp.json`, `.cursor/rules/clayform.mdc`, `.vscode/mcp.json`, `.mcp.json`, `.claude/skills/clayform/SKILL.md`, `.windsurf/rules/clayform.md`, and `CLAYFORM-AGENTS.md` in one command.
- **MCP Registry & Directory Manifests**: adds official `server.json` (Model Context Protocol Registry schema) and `smithery.yaml` for one-click discovery across MCP directories.
- **Website & Browser Studio (`/`, `/play`)**: adds multi-IDE copy-paste MCP setup tabs (`Claude Code`, `Cursor`, `VS Code`, `Windsurf`, `CLI`), copyable starter prompts with one-click `/play?prompt=...` launchers, a live Prompt-to-3D Quick Create bar inside `/play`, and real v0.19 beauty renders (`docs/showcase-realism.png` + refreshed `og-card.png`).

## 0.18.0 — 2026-12-08

Full 10-pillar Blender production parity, hyper-realistic physical glTF PBR, quad retopology & High-to-Low normal baking, Conformal LSCM UVs & PNG decals, external `.bvh` / Mixamo `.glb` animation retargeting, hair/fur cards, SDF collision cloth, punctual lights & cameras, and optional `@s1444/clayform/studio` GPU rendering tier:

- **Quad-Dominant Retopology & High-to-Low Normal/AO Baking (`retopologizeBuild`, `exportQuadObj`, `bakeHighToLow`, `retopo_scene` MCP tool & `clayform retopo`)**: builds a clean quad-dominant low-poly mesh with tangential edge-loop relaxation projected onto the exact zero-isosurface, exports genuine 4-vertex Wavefront `.obj` quads (`f a//a b//b c//c d//d`), and bakes high-resolution SDF tangent-space normal, AO, weathering, and ORM maps onto low-poly UVs.
- **Conformal LSCM Seam UV Unwrapping & Projected PNG Decals (`settings.uvMode: "conformal"`, `conformalChartsOf`, `part.decals`)**: segments curved organic surfaces along 55° dihedral seams, relaxes interior UVs with cotangent-weighted harmonic LSCM iterations, and projects bilinear-filtered RGBA PNG decals (`data:image/png;base64,...`, memory assets, or local files) onto any part face.
- **Hyper-Realistic Physical glTF PBR Materials (`KHR_materials_*`)**: adds `opacity`, `transmission`, `ior`, `thickness`, `attenuationColor`, `clearcoat`, `clearcoatRoughness`, `sheen`, `sheenColor`, and `iridescence` with Khronos-validated `KHR_materials_transmission`, `KHR_materials_ior`, `KHR_materials_volume`, `KHR_materials_clearcoat`, `KHR_materials_sheen`, and `KHR_materials_iridescence` export, CPU beauty refraction/clearcoat shading, and 7 new surface presets (`glass`, `water`, `chrome`, `car_paint`, `velvet`, `crystal_gem`, `ceramic`).
- **Smooth Heat-Diffusion Skinning, Pole-Target IK, 3D FABRIK & Segmented Spine Flex (`settings.skinning: "smooth"`, `part.ik`, `solveFabrik`)**: diffuses multi-bone skin weights across ancestor/descendant limb graphs without cross-limb bleeding, adds explicit knee/elbow `pole` targets & forearm `twist`, solves N-bone chains (`>= 3` segments) via 3D FABRIK, and adds counter-twist & breathing on segmented `body` spines.
- **External `.bvh` MoCap & `.glb` (Mixamo / Quaternius) Animation Retargeting (`parseBvh`, `extractGlbClips`, `retargetToScene`, `retarget_animation` MCP tool & `clayform retarget`)**: pure isomorphic retargeter that fuzzy-matches humanoid/creature bone hierarchies (including `.m` mirrors), aligns T-pose vs A-pose limb vectors so arms never cross, and scales root hip stride by leg-length ratio to prevent foot sliding.
- **Hard-Surface / CAD Controls (`part.chamfer`, `part.edges`, `part.creaseAngle`, `sculpt.kind: "panel_line" | "chamfer"`)**: 45° chamfered Boolean unions/carves/intersects, per-part sharp crease angles alongside smooth organic bodies, and crisp square-walled sci-fi panel lines.
- **3D Spline Curve Arrays & SDF Surface Shrinkwrap (`repeat.path`, `part.wrap`)**: distributes parts along 3D Catmull-Rom splines with twist-free parallel-transport Bishop frames (`alignPath`, `closed`) and snaps armor/belts/badges onto any target part's exact SDF surface.
- **Procedural SDF Curvature Edge-Wear, Cavity Dirt & Top-Down Moss (`material.weathering`)**: evaluates analytic 3D SDF Laplacian mean curvature $\kappa$ and multi-step AO to paint exposed metal scratches on convex ridges, grime in crevices, and moss/snow on upward faces across both vertex colors and baked PBR albedo/ORM maps.
- **Punctual Lights (`KHR_lights_punctual`), glTF Cameras & Instanced Layout Scene Graphs (`scene.lights`, `scene.cameras`, `exportLayoutInstancedGlb`)**: exports directional/point/spot lights and perspective/orthographic cameras into glTF 2.0, renders them in `beauty`, and writes multi-object layouts where each distinct mesh is stored once and instanced via transform nodes.
- **Procedural Hair / Fur / Grass Cards & SDF Body-Collision Cloth (`part.fur`, `cloth.collide`)**: generates double-sided tapered, curled, gravity-drooped 3D strand cards bound to host joints, and projects fluttering cloth morphs outside the character's SDF body to prevent leg/torso clipping.
- **Optional GPU Hyper-Realistic Studio (`@s1444/clayform/studio`) & Live Studio Upgrade (`/play`)**: zero-cost optional subpath using peer `three` (`MeshPhysicalMaterial`, 2048px PCF soft-shadow `STUDIO_LIGHT_RIGS`, Halton subpixel accumulation), now live in `/play` with a 1-click Hyper-Real Studio toggle, Glass/Mech/Fur/Curve presets, BVH/GLB MoCap retargeting drawer, and Quad `.obj` export.

## 0.17.0 — 2026-12-05

Playable Godot 4 / Unity prefab bundles, React Three Fiber (`.r3f.tsx`) & Threlte (`.threlte.svelte`) scene components, `biome_tile` & `ui_3d_icon` parametric macros, live interactive hero cursor-tilt in `/play`, and full npm README visual rendering:

- **Playable Game Engine Prefabs (`export_prefab` MCP tool, `exportPrefab`, & `clayform prefab`)**: bridges the last-mile gap between `.glb` and playable gameplay by generating `<slug>.glb` alongside a Godot 4 `<slug>.tscn` (`CharacterBody3D` / `RigidBody3D` + `CapsuleShape3D`) and `<slug>.gd` controller calibrated to Clayform's planted gait speed (`extras.speed`, zero foot sliding) with `attach_to_socket` helpers, or a Unity `<Pascal>Controller.cs` `MonoBehaviour`.
- **React Three Fiber & Threlte Scene Graph Exporters (`export_web --format r3f|threlte`)**: extends `exportWebComponent` beyond standalone canvases so 3D models mount cleanly inside existing `@react-three/fiber` `<Canvas>` (`useFrame`) and `@threlte/core` `<Canvas>` (`T`, `useTask`) apps with `cursor-follow`, `scroll-rotate`, `hover-bounce`, and `orbit` presets.
- **New Parametric Macros (`biome_tile` & `ui_3d_icon`)**: `biome_tile` builds `forest`, `desert`, `snow`, and `volcanic` terrain tiles with scattered props, rocks, and a `SOCKET_spawn` anchor; `ui_3d_icon` builds rounded squircle 3D SaaS landing-page badges (`lightning`, `shield`, `spark`, `analytics`, `card`) ready for web hero export.
- **Interactive Studio & Edge Agent Upgrades (`/play` & `/api/agent`)**: added live `Cursor Tilt` preview in the Three.js viewport, 1-click Godot/Unity Prefab downloads, R3F/Threlte export options, `+ SaaS 3D Icon` / `+ Biome Tile` chips, and `export_prefab` on `/api/agent`.
- **npm Package Documentation & Discoverability**: fixed relative image URLs in `README.md` to absolute GitHub raw URLs so all renders display on `npmjs.com`, updated imports to `@s1444/clayform` / `@s1444/clayform/browser`, added `docs/web.md`, and expanded npm keywords.

## 0.16.0 — 2026-12-05

Browser SDK, Web Hero components, SVG-to-3D extrusion, 2.5D sprite + normal map baking, Voronoi fracture, parametric macros, static mesh auto-rigging, modular `gridSnap` critic, and `clayform init-agent`:

- **Browser & Edge Worker SDK (`@s1444/clayform/browser`)**: decoupled filesystem I/O via `registerMemoryAsset` so `buildScene`, `critique`, `exportGlb`, `applyOps`, `svgToParts`, `expandMacro`, `bakeSpriteSheet`, and `exportWebComponent` run directly in browsers, Vite/SvelteKit/Next.js bundles, and Cloudflare Workers with zero `node:*` imports. Upgraded `/play` to run the real SDF + rigged glTF engine live in the browser.
- **Interactive Web Hero Exporters (`export_web` & `clayform web`)**: single-file Svelte 5 (`.svelte`), React / Next.js (`'use client'` `.tsx`), and Custom Element (`.html`) 3D hero components with `cursor-follow`, `scroll-rotate`, `hover-bounce`, `exploded`, and `orbit` presets, `IntersectionObserver` auto-pause, and `prefers-reduced-motion` support.
- **2D SVG Icon / Logo → 3D Extrude (`import_svg` op & `clayform svg`)**: parses `<svg>` paths/shapes (including cubic/quadratic Beziers and elliptical arcs), decimates contours cleanly, and carves interior holes automatically via `carve` + `only`.
- **8-Direction 2.5D Sprite Sheet + 2D Normal Map Baker (`bake_spritesheet` & `clayform spritesheet`)**: renders 1/4/8-direction isometric or orthographic sprite sheets, camera-space 2D lighting normal maps (`spritesheet_n.png`), JSON frame metadata, and Godot 4 `SpriteFrames` (`spritesheet.tres`) on CPU, with optional pixel-art quantization and 1px silhouette outlines.
- **Destructible & Voronoi Fracture States (`fracture_scene` & `clayform fracture`)**: generates `intact`, `damaged` (`dent`/`crease` sculpts), and `destroyed` (sealed 3D Voronoi debris chunks with per-chunk engine convex colliders).
- **Modular Tilemap `gridSnap` Critic**: `settings.gridSnap` checks horizontal tile footprints for Godot `GridMap` / Unity `Tilemap` and emits self-healing `suggested_ops`.
- **Smart Parametric Macros (`add_macro` op, `list_macros`, `clayform macros`)**: `building`, `vehicle`, `foliage`, `weapon`, and `modular_wall` builders expand into editable `clayform/1` parts while cutting agent token usage by ~70%.
- **Static Mesh Auto-Rigging (`rig_imported_mesh` & `clayform autorig`) & Multi-View Fit (`fitMultiView`)**: binds static `.glb`/`.obj` meshes onto `biped`/`quadruped`/`vehicle` skeletons (`parts`/`humanoid`/`mixamo`/`unreal`) with `SOCKET_hand` and procedural clips, and adds front+side 3D proportion fitting.
- **One-Command Agent Onboarding (`clayform init-agent`) & Edge Agent API (`/api/agent`, `/openapi.json`)**: scaffolds Cursor `.mdc`, Claude `SKILL.md`, `CLAYFORM-AGENTS.md`, and `.mcp.json` tailored per game engine or web stack.

## 0.15.0 — 2026-10-24

Self-healing critics, equipment sockets, live game engine sync, multi-asset biome packs, hybrid AI + procedural rig bridge (free local / BYOK), and the browser 3D playground:

- **Self-healing critics** (`auto_fix` MCP tool & `clayform auto-fix`): geometric and readability critics now emit actionable `suggested_ops` (`separate: true` for cloth or thin parts, embed adjustments for buried parts, accessible palette contrast fixes for `colors-blend`, and target resolution for `over-budget`) that can be applied atomically.
- **Equipment sockets** (`socket` on parts): exports `SOCKET_<name>` attachment nodes bound to character joints or static parts in `.glb` (with automatic `_l` / `_mirror` naming on mirrored twins).
- **Live game engine sync bridge** (`sync_engine` MCP tool & `clayform sync --watch`): syncs `.glb` models with engine-specific collision hulls (`-convcolonly` + `.glb.import` sidecar for Godot 4, `_collider` + `.clayform.json` for Unity, `UCX_` + `.clayform.json` for Unreal Engine) directly into a game project and runs `validateEngineExport`.
- **Multi-asset biome & world pack generator** (`create_asset_pack` MCP tool & `clayform pack`): builds a cohesive pack of assets sharing a `clayform-style/1` stylesheet, runs `auto_fix`, bakes a single shared PBR texture atlas (`exportKit`), and exports a physics-settled showcase layout (`<pack>_layout.glb` + `pack_preview.png`).
- **Zero-cost / BYOK hybrid AI mesh + rig bridge** (`generate_part` MCP tool & `generate3DMesh`): attaches external 3D meshes from a free local open-weight endpoint (`provider: "local"`, `CLAYFORM_3D_ENDPOINT` or `endpoint`) or a user-supplied BYOK API key (`provider: "meshy"` or `"tripo"`, `api_key`) directly onto procedural skeletons and sockets.
- **Interactive 3D diagnostic viewer & browser playground** (`clayform view` & `https://clayform.sadelabs.site/play`): live bone/socket/collider overlays, slow-motion playback, expression sliders, and a zero-install WebGL playground with client-side `.glb` export and `/benchmark` verification matrix.

## 0.14.0 — 2026-09-29

Presentation and physics: pictures to show people, and layouts that settle.

- **Beauty renders** (#50): the `beauty` tool and `clayform beauty` render a presentation picture.
  It has four lighting presets (studio, sunset, overcast, night), soft shadows from a shadow map
  (parts shade each other, and the ground shadow follows the real shape), a clean floor that fades
  into the background or a transparent background, and a framing fitted to the model.
  `turntable` writes a full turn as an animated PNG, optionally playing a clip. Ordinary `render`
  output is unchanged, pixel for pixel.
- **Settling layouts** (#51): `"settle": true` drops every item straight down onto the ground or
  onto the first surface below it, measured on its triangles. A cup lands on a table's top, crates
  placed in one spot stack, and nothing floats or passes through. `fixed` items stay put and still
  hold things up. Items do not rotate or slide: one whose weight is over an edge is reported
  (`item-tips`) instead. The report lists what rests on what.

## 0.13.0 — 2026-09-29

Characters that act: standard bones for retargeting, reach and look, faces that blink and talk, cloth that moves.

- **Humanoid bone names** (#47): `skeleton: "humanoid" | "mixamo" | "unreal"` on export (and
  `--skeleton`) names a character's joints the way Unity Humanoid, Mixamo and Unreal's retargeter
  look for them. Parts are found by role and side. A spine, a forearm on a one-piece arm, a shin on
  a one-piece leg, and legs under a robe are added as bones with nothing bound to them, so the model
  moves as before. Rest positions are checked against the part-named export. Six templates map.
  Models that are not humanoid are refused with the bones that could not be placed.
- **Reach, point, pick up, look** (#48): new clip types. `at` is a world point or a part. An arm
  in two parts bends at the elbow (3D two-bone IK) and touches the point with its fingertip; a
  one-piece arm aims at it. `pickup` bends at the hip joints just far enough to reach the ground,
  feet planted. `look` turns the head and eyes, and `lookAt` holds a gaze through any clip.
- Planted feet now stay flat under any lean or turn above them, not only the leg's own swing.
- **Expressions** (#46): `expressions` are faces written as part changes and sculpts, with presets
  `blink`, `smile`, `frown`, `open_mouth` and `surprise`. They export as glTF morph targets
  (`extras.targetNames`). New clips `blink`, `talk` and `expression`, and `face` on any clip,
  animate their weights, and motion strips show them. Vertices ride with their part and settle onto
  the new surface, so untouched parts stay still and a mouth's color follows its corners. The
  critic warns when a blink closes eyes that are blended into the face.
- **`curve`** bends any part along its local X (a smile, an arched brow, a banana).
- **Cloth** (#49): `cloth: { pin?, wind?, amplitude?, wavelength? }` on a sheet (or any separate
  part) ripples it in every clip as a wave running from the pinned edge. It exports as four morph
  targets whose weights stay between 0 and 1, and loops fit whole waves. The new `wind` clip plays
  only that, and the flagpole template now uses it. Capes and cloth also swing behind the body on
  a spring. Blends carry face and cloth weights across.

## 0.12.0 — 2026-09-29

Materials and detail: surfaces an agent names instead of paints, and relief that costs no triangles.

- **Material presets** (#44): `material.preset: { kind, scale?, accent?, relief? }` with fourteen
  kinds: wood, planks, brick, stone, cobbles, tiles, metal, rust, fabric, leather, grass, bark,
  marble, sand. The colour becomes that material, with grooves shaded, per-brick and per-stone
  tone, and patterns that follow each face and move with the part. They show in the renders an
  agent looks at.
- **Normal and ORM maps** (#45): textured exports of parts with presets carry a tangent-space
  normal map baked from the relief, a metallic-roughness map (rust is rough and not metallic,
  tiles glossy and grout matte), and explicit `TANGENT`s built from each chart, so no engine has
  to guess the frame. The validator reports no errors or warnings. The test suite rebuilds the
  normal the way glTF defines it and checks it leans down the relief on faces pointing every way;
  flipping the encoding makes that test fail.
- Kits write `atlas_normal.png` and `atlas_orm.png` next to `atlas.png`.

## 0.11.0 — 2026-09-29

Shapes an agent can describe: the things Blender users model by hand, as a few numbers.

- **Lathe** (#37): a `[radius, height]` profile spun around Y, optionally `smooth`, faceted with
  `sides`, or as an open-topped wall with `shell` (cups, bowls, lamp shades, bells).
- **Extrude** (#38): a 2D outline pushed along Z with `rounding`, a `bevel` chamfer and a `taper`
  (signs, gears, keys, shields, panels).
- **Sheets** (#39): leaves, flags, sails, paper and cloth meshed directly, as thin as asked, with
  `bend` and `wave`. Closed (front, back, rim) and mirrored correctly.
- **Repeat and scatter** (#40): copies of a part and everything on it along a step, around a
  centre or in rows (window grids, columns, spokes), or spread over another part's surface with a
  gap, a size range and a seed (rocks and trees on terrain, spikes, leaves on a crown). Copies join
  the rig, so repeated legs walk.
- **Text** (#41): block letters for signs and labels.
- **Terrain** (#42): a heightfield ground tile of hills with height, roughness, scale and seed.
- **Kept meshes** (#43): `mesh { keep: true }` places a file's own triangles like a part (the
  example crate: 12 triangles instead of about 110,000 rebuilt from the grid).
- Four new templates use them: cup, sign post, flag pole and meadow tile (47 in all).
- Smooth profiles use centripetal Catmull-Rom, which never folds back on unevenly spaced points.

## 0.10.0 — 2026-09-29

Budgets that hold. Everything here came from building the 146 models of Cargo Century with Clayform.

- **One error for the whole model.** Simplification now measures error against the whole model's
  size and raises one shared error until the budget fits, instead of splitting the budget by raw
  triangle counts. A budget with room to spare gets a finer model than the default.
- **Sharp edges simplify.** Flat faces collapse across sharp edges when the error allows, so a
  tilted box reaches 12 triangles and a pyramid 6 (they used to stay near 90 and 180). Sharp
  meshes get exact face normals back afterwards. The cottage template now goes from 149,804 to
  2,116 triangles by default.
- **Nothing vanishes.** A part the error would prune away (a window, a bolt) is kept as its
  simplest shape. A budget that cannot be met without dropping parts is reported
  (`simplified.overBudget`, and a line in the export message).
- **Crisp colours at hard seams.** Two parts' colours mix only where their seam is blended, so
  paint does not bleed from a door onto a wall and painted parts no longer need to be `separate`.
- **`only` on carve and intersect** cuts just the parts it names (and their twins): a window
  through one wall of two, a roof clipped to its own box.
- On Cargo Century's 146 models with the game's own budgets: models more than 5% over budget went
  from 85 to 34 and the set from 29% to 15% over. Vehicles went from 51 over to 9; the other 25
  are houses with 52 to 125 separate parts and a 150-triangle budget.

## 0.9.0 — 2026-09-29

Part of the 1.0 work: the format is frozen, the tools can be hosted, and the docs have a site.

- **`clayform/1` is frozen.** Valid documents stay valid and build the same model in every later
  version. New optional fields can still be added; anything else bumps the format and ships a
  migration. `parseScene` walks old files up the migration chain and says what changed, a file
  from a newer Clayform is refused with a way forward, and `clayform migrate` writes the upgrade
  to disk. A frozen corpus of every template, the README goblin, the example layout and style
  must parse and build in every release. See docs/format.md. (#19)
- **MCP over HTTP.** `clayform serve` hosts the tools over streamable HTTP. Each session gets its
  own workspace folder, removed when the session ends or goes idle, and every path a tool is
  given (exports, imports, reference images, mesh sources, style sheets, layout scene files) must
  stay inside it, including inside build workers. A bearer token is required off loopback, and
  loopback checks the Host header. (#21)
- **Documentation site.** `site/` builds the docs from `docs/*.md` with SvelteKit for Cloudflare:
  the real renders, a contact sheet of every template, and a mark on each example the test suite
  checks. The build fails on any broken link or anchor, and CI runs it. (#20, not deployed yet)
- An edit whose scene no longer builds is now taken back instead of saved.

## 0.8.0 — 2026-09-29

- **Planted feet.** Walks and runs move each foot along the ground while it is down and swing
  it forward through the air. Legs with knees use two-bone IK. Rigid legs turn at the hip while
  the root drops just enough for the feet to reach, and the swinging leg tips outward to clear
  the ground. Boots and paws stay level. The walking speed is exported as the animation's
  `extras.speed`, and the motion critic follows the sole from touchdown to lift-off and reports
  sliding. On the templates' walks a foot moves at most 0.3 cm while it is down, except the baby
  dragon's right front foot at 1.1 cm. (#7)
- **Follow-through.** Tails, ears, antennas and hair trail behind the body on a damped spring,
  baked into the clip. Loops still loop. `secondary: false` turns it off. (#9)
- **Game actions.** `attack`, `jump`, `sit`, `turn` and `die`, built from roles so any model gets
  them, each with a film-strip test on the biped and the quadruped. `sit` and `die` keep the
  lowest point on the ground the whole way. (#10)
- **Blends.** A `blend` clip crossfades from one clip into another and ends exactly where the
  second one starts. The animation docs say how to blend the clips in Godot, Unity and Unreal
  (walk and run share a phase). (#8)
- The knight and the baby dragon have an attack. Their held sword and staff now ride on the
  hand, and a held item on a mirrored arm is no longer doubled.
- Fixes: leg angles near straight-down no longer flip the quaternion sign between frames, and
  sampled rotations stay in one hemisphere so engines never interpolate the long way round.

## 0.7.0 — 2026-09-29

- **Baked textures.** `texture: 1024` (CLI `--texture 1024`) unwraps the model into charts that
  each face one axis, packs them into one atlas, and paints every texel from the parts at that
  point. Patterns come out sharper than vertex colors, and engines whose default materials
  ignore vertex colors show the real colors. The GLB gets `TEXCOORD_0` and an embedded PNG. (#16)
- **Kits.** `export_kit` / `clayform kit a b c -o kit` writes separate GLBs that all point at one
  shared `atlas.png`, so an engine loads one texture for the whole set. `embed` puts a copy in
  each file instead. (#17)
- **Flat and toon shading, outlines.** `shading: "flat"` gives faceted low-poly normals.
  `shading: "toon"` bakes the light into `bands` steps and marks the materials unlit.
  `outline: 0.01` adds an inverted-hull rim that follows the skin. (#18)
- The test suite checks that the atlas color at every vertex's UV matches the vertex color, that
  gutters are filled, that kit models never share a texel, and that every combination passes the
  Khronos validator with no errors or warnings. The toon, outlined and textured walk was checked
  playing in three.js.

## 0.6.0 — 2026-09-28

- **Style sheets.** A `clayform-style/1` file holds a pack's palette, material defaults, resolution,
  edge style and height range per category. Scenes point at it with `style`, and critics flag colors
  outside the palette, local overrides and models outside their category's height range. (#31)
- **Part library.** 28 ready parts (eyes, ears, horns, wings, wheels, doors, hats …) placed with one
  `add_library_part` edit and searched with `list_parts`. See docs/parts.md. (#12)
- **Layouts.** A `clayform-layout/1` file places many scenes by hand or by pattern (row, grid,
  circle, scatter with a minimum gap). `set_layout`, `render_layout` and `export_layout` build it
  into one GLB, and the layout critic flags items that overlap or float. (#11)
- **LODs and colliders.** `--lods 0.5,0.2` adds lower-detail meshes, `--collision parts|hull` adds
  convex hulls (at most 255 vertices each), and `--engine godot|unreal|unity` names them so the
  engine picks them up on import. (#14)
- **Parallel builds.** Large scenes are sampled, meshed and shaded on worker threads, with the same
  output as a serial build. The cottage at resolution 160 builds in 1.3 s instead of 3.2 s.
  Blocks far from any surface are skipped, which speeds up serial builds too.
  `CLAYFORM_WORKERS=0` turns the workers off. (#5)
- **43 templates.** 24 new ones: knight, wizard, cat, frog, penguin, teddy bear, ghost, baby dragon,
  chicken, pickup truck, propeller plane, sailboat, rocket, castle tower, well, lamp post, tent,
  pine, potted cactus, campfire, table, chair, round shield and lantern. All of them pass the
  critics and their clips pass the motion check. (#13)
- Rotors spin around their thinnest axis, so a propeller facing forward turns around Z.
- The fused-parts critic no longer flags a part that rides on its ancestor (a hat brim and the
  head under it).

The per-engine import guides (#15) moved to v1.0: they need Godot, Unity and Unreal installed to be
tested, and an untested guide is not worth shipping.

## 0.5.0 — 2026-09-28

- **Colors that blend together.** Touching parts whose colors are meant to differ but are too close
  to tell apart (ΔE under 10 and contrast under 1.35:1) are flagged with a lighter or darker
  suggestion. Parts given the same base color on purpose are left alone. (#27)
- **Details too small for the game camera.** Set `settings.screenHeight` to how tall the model is
  on screen, and parts that cover fewer than 4 pixels at that size are named. (#28)
- **Same silhouette from every side.** Creatures whose front and side silhouettes overlap by more
  than 93% get a warning with ideas for side-view depth. Round props get a note instead. (#29)
- Updated to TypeScript 7, Vitest 5 and the current CI actions.

## 0.4.0 — 2026-09-28

- **`compare_reference`** fits the model to a sketch or photo seen from one side. The reference is
  registered onto the model by the scale and shift that overlap them best, so a change to one part
  stays at that part. It returns an IoU score, an overlay (orange = only in the reference, blue =
  only in the model) and sentences that name the parts that are too wide or narrow. (#25, #26)
- Reference backgrounds are found by a flood fill from the border, so light areas inside the object
  still count as the object.
- `clayform compare <scene> <reference.png>` does the same from the command line.
- A PNG decoder (8-bit gray, RGB, RGBA and palette images).

## 0.3.0 — 2026-09-28

- **Sharp edges.** `settings.edges: "sharp"` places vertices by dual contouring, so box corners land
  on the corner (0.05 cells away instead of 1.15) and normals split where faces meet steeply. The
  house, chest, sword, robot and crystal templates use it. (#22)
- **`measure` tool.** Surface distance between parts (negative when they overlap, even when
  they blend together), part size and bounds, ratios, and which part is at a pixel of a render. (#23)
- **`render { compare: "previous" }`** shows the state before the last edit above the current one,
  with one camera, and lists what changed. (#24)

## 0.2.0 — 2026-09-28

- **Imported meshes as parts.** A `mesh` shape loads a `.glb` or `.obj`, bakes it into a distance
  grid and from then on it attaches, blends, carves, mirrors and goes through the critics like
  any other part. Open meshes are kept as a thin shell, with a warning. (#2)
- **Clips are checked for parts passing through each other.** `inspect` and `preview_motion` say
  which parts collide, when, and how deep. Overlaps that already exist at rest are ignored. (#4)
- **`clayform view --watch`** reloads the viewer when the scene file changes, keeps the last good
  version when an edit is invalid, and shows the error. (#6)
- Palette errors now say what a valid name and color look like.
- Docs: getting started, concepts, MCP tools, critics, animation, effects, export, CLI and library,
  architecture, FAQ. The scene reference, template catalog and `schema/clayform.schema.json` are
  generated from the code, and every docs example marked `verify` runs in the test suite.
- Every scene field has a description, both in the JSON Schema and in what agents read.

## 0.1.0 — 2026-09-28

First public release.

- Semantic scene document (`clayform/1`): parts with ids and roles, `attach` by world side with
  extreme-point anchors, `embed`, `align`, `mirror` (inherited by attached children), `parent`,
  `separate`; `add` / `carve` / `intersect` with smooth `blend`; patterns, surface detail, palette.
- Shapes: sphere, ellipsoid, box, capsule, cylinder and cone (optionally faceted), torus, prism, swept tube.
- Anchored sculpts: inflate, dent, flatten, crease, noise.
- Signed-distance meshing with block-culled surface nets.
- Software renderer: named orthographic and perspective views, ground with key and contact shadows,
  parts view with legend, clay, normals and depth modes, labelled sheets.
- Critics: floating and split pieces, buried and too-small parts, thin parts, separate-part gaps,
  symmetry, tipping, triangle budget, fused independently-moving parts.
- Automatic rig and clips (idle, walk, run, hop, fly, swim, drive, spin, hover, wave, nod,
  keyframes) with role-based gaits; CPU skinning, film strips, motion checks.
- Effects: fire, smoke, sparks, magic, explosion, dust, snow, rain, bubbles, heal, as flipbook + JSON.
- Export: GLB (materials, vertex colors, skin, animations, emissive strength) and OBJ;
  meshoptimizer simplification to a triangle budget.
- MCP server with 13 tools, CLI, `clayform view` (three.js), 19 templates.
