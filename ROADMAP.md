# Roadmap

Clayform is built around one idea: agents and developers edit semantic meaning, and Clayform turns it into verifiable, game-ready and web-ready 3D geometry they can inspect, measure, retopologize, and animate — zero-GPU at the core, with an optional GPU physical studio tier when you want WebGL2/WebGPU refraction and soft shadows.

Progress is tracked in [GitHub milestones](https://github.com/sezginkipel/clayform/milestones) and [CHANGELOG.md](./CHANGELOG.md).

## Completed Releases

- **✅ v0.1 – v0.9 (Core Workshop, Critics, Rigging, Format Freeze & Hosted HTTP MCP):** Semantic `clayform/1` scene document, SDF + dual contouring sharp edges, software renderer, geometric/motion/readability critics, automatic skeleton & intent clips (`walk`, `run`, `attack`, `jump`, `sit`, `turn`, `die`), VFX flipbooks, reference IoU matching, LODs & engine collision hulls, texture atlas baking, `clayform serve` sandboxed HTTP MCP, and live documentation site at [clayform.sadelabs.site](https://clayform.sadelabs.site).
- **✅ v0.10 – v0.15 (Budgets, Shapes, Humanoid Rig, Beauty, Self-Healing & Hybrid AI Bridge):** Joint-error triangle budgets, lathe/extrude/text/terrain/sheet/repeat/scatter shapes, `humanoid`/`mixamo`/`unreal` skeletons, `expressions` morph targets, `cloth` waves, shadow-mapped `beauty` renders & APNG turntables, gravity `settle`, self-healing `auto_fix`, `SOCKET_*` equipment sockets, `sync_engine`, `create_asset_pack`, and zero-cost local / BYOK `generate_part`.
- **✅ v0.16 – v0.17 (Browser SDK, Web Heroes, Playable Engine Prefabs & Macros):** Zero-`node:*` `@s1444/clayform/browser`, 2D SVG → 3D with automatic hole carving, interactive Svelte 5 / Threlte / React / React Three Fiber / HTML `export_web`, playable Godot 4 (`.tscn` + `.gd`) & Unity (`Controller.cs`) `export_prefab`, 8-direction 2.5D sprite sheets + normal maps, 3D Voronoi fracture, static mesh `rig_imported_mesh`, 7 parametric macros (`building`, `vehicle`, `foliage`, `weapon`, `modular_wall`, `biome_tile`, `ui_3d_icon`), and live `/play` browser 3D studio.
- **✅ v0.18 (10/10 Blender Production Parity & Optional GPU Studio):** Quad-dominant retopology (`exportQuadObj`) + High-to-Low normal/AO/ORM baking (`retopo_scene`), Conformal LSCM seam UVs + PNG decals, Khronos physical glTF 2.0 PBR (`KHR_materials_transmission`, `ior`, `volume`, `clearcoat`, `sheen`, `iridescence`) + 7 physical presets, smooth heat-diffusion skinning + pole-target & 3D FABRIK IK, `.bvh` MoCap & Mixamo `.glb` retargeting (`retarget_animation`), 45° CAD chamfers + `panel_line`, 3D Catmull-Rom curve arrays + SDF shrinkwrap, analytic SDF curvature edge-wear/cavity/moss weathering, `KHR_lights_punctual` + glTF cameras + instanced multi-node layout GLBs, 3D fur cards + SDF body-collision cloth, and optional `@s1444/clayform/studio`.
- **✅ v0.19 (Zero-Friction Onboarding, Prompt-to-3D & MCP Registry):** Deterministic zero-cost `quick_create` MCP tool & `clayform create` / `clayform demo` CLI, multi-IDE `init-agent` (Cursor, Claude Code, VS Code Copilot, Windsurf), official MCP Registry `server.json` & `smithery.yaml`, live Prompt-to-3D bar in `/play`, and multi-IDE quickstart on the website.

## Next Toward v1.0

- **Published multi-model benchmark suite:** Automated `clayform eval` scorecards comparing agent pass-rates, token cost, and critic error rates across open and frontier LLMs.
- **Community template & macro packs:** Curated sci-fi, fantasy, architectural, and UI 3D icon packs contributed via PRs and showcased at [clayform.sadelabs.site/showcase](https://clayform.sadelabs.site/showcase).
- **In-engine verified Godot 4.4 / Unity 6 / Unreal 5.5 sample repos:** One-click starter repositories demonstrating live `clayform sync --watch`, prefab controllers, and socket weapon swapping.
- **MCP Registry & directory distribution:** Official listing across the Model Context Protocol Registry, Smithery, Glama, and awesome-mcp directories.

Ideas, showcase submissions, and requests: [open an issue](https://github.com/sezginkipel/clayform/issues).
