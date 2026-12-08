/** The manual an agent reads (MCP `guide` tool, `clayform guide`). Keep it tight. */

export const GUIDE = `# Clayform — how to build 3D here

You edit a **scene document**; Clayform meshes it, renders it for you, measures it,
rigs it and exports it. You never place vertices.

## Workflow that works
1. \`list_templates\` → \`new_scene\` from the closest template (far better than from scratch).
2. \`render\` (default: front, left, top, three_quarter). Use \`mode: "parts"\` to see which
   part is which — every part gets a color and the legend names it.
3. \`edit\` with a batch of ops. Batches are atomic; errors say which op and why.
4. Read the critics returned by \`edit\`/\`inspect\`. They measure what pictures hide:
   floating or split pieces, buried parts, detail lost to resolution, broken symmetry,
   tipping over, parts that will stretch in animation. Fix every ERROR and WARN.
5. Add clips (\`add_clip\` with a type) → \`preview_motion\` to see frames.
6. Ask \`measure\` when a number matters (a gap, an overlap, a proportion, what part is at a
   pixel), and use \`render { compare: "previous" }\` to see exactly what your last edit changed.
7. Working from a picture? \`compare_reference { image, view }\` scores the silhouette against it and
   names the parts that are too wide or narrow. Fix the biggest difference, compare again.
8. \`export\` (glb for engines; \`triangles\` sets a budget, default keeps shape within 0.4%;
   \`texture: 1024\` bakes colors into a texture for engines that ignore vertex colors;
   \`shading: "toon"\` + \`outline: 0.01\` for a cel look; \`export_kit\` for a set sharing one atlas;
   \`skeleton: "humanoid" | "mixamo" | "unreal"\` names a character's bones for retargeting).
Layouts: \`settle: true\` drops items onto the ground and each other (\`fixed\` items stay put); nothing tips.
9. \`beauty\` for a picture to show people (light: studio sunset overcast night; background transparent;
   \`turntable: {}\` writes an animated PNG). Judge shape with \`render\`, not with this.

## Conventions
Meters. +Y up. The model faces **+Z** (front). The model's own **left is +X**.
Rotations are Euler degrees [x, y, z]. Ground is y=0; with \`settings.ground: "auto"\`
(default) the model is dropped/lifted to stand on it.

## Parts
\`\`\`json
{ "id": "head", "role": "head", "shape": { "type": "sphere", "radius": 0.2 },
  "attach": { "to": "body", "side": "top", "embed": 0.2 }, "blend": 0.05,
  "material": { "color": "skin" } }
\`\`\`
- **shape.type**: sphere{radius} · ellipsoid{radii[3]} · box{size[3], rounding} ·
  capsule{length, radius} (along local Y) · cylinder{height, radius, rounding, sides} ·
  cone{height, radius, topRadius, rounding, sides} · torus{radius, tube} (ring in XZ) ·
  prism{size[3]} (triangle in XY, peak up, extruded along Z) · tube{points[], radius | radii[]}
  (smooth swept tube: tails, limbs, horns) · mesh{src, size?, resolution?} (an imported .glb or
  .obj, baked to a distance field so it blends, carves and anchors like any part; color comes
  from material). \`sides\` makes facets (6 = crystal, 4 = pyramid).
  lathe{profile[[r, y]…], smooth?, shell?, sides?} (spun around Y: vases, columns, bottles; shell =
  open-topped wall: cups, bowls, lamp shades) · extrude{outline[[x, y]…], depth, rounding?, bevel?,
  taper?, smooth?} (signs, gears, keys, shields) · text{text, height, depth} (block letters) ·
  terrain{size[w, d], height, roughness?, scale?, seed?} (a ground tile of hills) ·
  sheet{size[w, h], thickness?, bend?, wave?{amplitude, length}} (really thin: leaves, flags, sails,
  paper, cloth; always its own mesh). mesh{…, keep: true} keeps the file's own triangles.
- **Placement** — one of:
  - \`attach\`: \`{ to, side, offset?, embed?, align? }\` puts the part on another part's surface.
    \`side\` is a world direction you look from: top, bottom, front(+Z), back, left(+X), right, center.
    Without offset it picks the extreme point that way (the tip of a tilted arm).
    \`offset: [u, v]\` slides across that side in -1..1 of the target's half size
    (top/bottom: [x, z] · front/back: [x, y] · left/right: [z, y]).
    \`embed\`: 0 touching, 0.35 default, 1 = center on the surface, negative = gap.
    \`align: true\` points the part's local +Y along the surface normal (horns, spikes, noses).
    Attached parts keep their own rotation; \`position\` adds a world offset after placing.
  - \`parent\`: position/rotation relative to that part, and it follows its rotation.
  - neither: \`position\` is world.
- \`op\`: add (default) · carve (cuts every part listed BEFORE it — order matters) · intersect.
  \`only: "wall"\` (or a list) limits a carve/intersect to those parts, wherever they are listed.
- \`blend\`: smooth-merge radius (m) with everything before it. 0 = hard seam. \`chamfer\`: 45° flat CAD bevel width (m) on unions, carves, or intersects.
- \`edges\`: per-part \`"auto" | "soft" | "sharp"\` + \`creaseAngle\` (deg) so hard-surface armor/weapons stay razor-sharp on smooth organic bodies.
- \`mirror: true\` adds a twin across X named \`id.m\`. Parts attached to a mirrored part are
  mirrored too (set \`mirror: false\` to stop that).
- \`material.preset: { kind, scale?, accent?, relief? }\` names a surface: wood planks brick stone
  cobbles tiles metal rust fabric leather grass bark marble sand glass water chrome car_paint velvet crystal_gem ceramic.
- \`material\`: color (#hex or palette key), roughness, metalness, emissive, emissiveStrength, plus hyper-real glTF PBR:
  \`opacity\` (0..1), \`transmission\` (0..1 refractive glass/water), \`ior\` (1..2.6), \`thickness\` (m) + \`attenuationColor\`
  (volume absorption), \`clearcoat\` + \`clearcoatRoughness\`, \`sheen\` + \`sheenColor\`, \`iridescence\`, and procedural
  \`weathering: { edgeWear?, wearColor?, cavityDirt?, dirtColor?, moss?, mossColor?, scale? }\` (SDF curvature + AO wear/grime).
- \`decals: [{ src, side?, offset?, size?, rotation?, opacity? }]\` projects PNG logos/emblems/tattoos onto any part face.
- \`repeat: { count, step?, turn?, axis?, around?, rows?, path?, alignPath?, closed? }\` copies a part linearly, radially, or
  along a 3D Catmull-Rom \`path: [[x,y,z]…]\` with parallel-transport frames (chains, spines, cables, bridges).
- \`wrap: { onto, offset?, align? }\` shrinkwraps a part onto another part's exact SDF surface (belts, shoulder pads, decals).
- \`fur: { count, length, width?, taper?, gravity?, curl?, color?, tipColor?, where?: "up"|"all", seed? }\` spawns 3D tapered hair/fur/grass cards bound to the part's bone.
- \`scatter: { on, count, where?, minGap?, scale?, seed? }\` spreads copies over another part (spikes, rivets, rocks and trees on terrain).
- \`separate: true\` meshes it on its own (wheels, rotors, held props; glass/transparent parts separate automatically). Otherwise all parts fuse.
- \`pattern\`: { kind: spots|stripes|noise|gradient, color, scale, amount, axis: x|y|z|around }.
- \`detail\`: { amount, scale } bumpy surface (rock, bark, foliage).
- \`role\`: body, head, leg, arm, tail, wing, wheel, rotor, eye, ear … animation reads it.
- \`ik: { pole?: [x, y, z], twist?: 0..1 }\` steers elbow/knee bend direction (e.g. backward bird knees) and forearm axial twist; 3+ arm chains solve 3D FABRIK automatically.
- \`pivot\`: joint location for animation (default: the attach point).
- \`hidden: true\` keeps a part as an invisible anchor.

## Sculpting (anchored, no brushes)
\`\`\`json
{ "id": "cheek", "kind": "inflate", "at": { "to": "head", "side": "front", "offset": [0.5, -0.2] },
  "radius": 0.06, "amount": 0.015, "mirror": true }
\`\`\`
kinds: inflate · dent · flatten (cuts \`amount\` deep, plane from the surface normal or \`normal\`) ·
crease (smooth groove from \`at\` to \`to\`) · panel_line (crisp square-walled hard-surface sci-fi seam) ·
chamfer (flat 45° beveled edge cut from \`at\` to \`to\`) · noise (omit \`at\` for global).
\`at\` can also be \`{ "point": [x, y, z] }\`.

## Animation (intent, keyframes & MoCap retargeting)
\`{ "id": "walk", "type": "walk", "speed": 1, "amplitude": 1 }\` — loops: idle walk run hop
fly swim drive spin hover wave nod; one-shots: attack jump sit turn die, and reach point pickup
look (\`at\`: [x, y, z] or a part id; \`lookAt\` on any clip keeps the head on it); blend (\`from\`, \`to\`:
a crossfade that ends where \`to\` starts); keyframes. Legs pair by side (bipeds alternate,
quadrupeds trot diagonally) and walks plant the feet (export has extras.speed: move the
character at it). Segmented \`body\` chains counter-twist and breathe automatically.
\`retarget_animation { scene, anim_path | bvh_text, clip_id? }\` imports external \`.bvh\` MoCap or Mixamo/Quaternius \`.glb\` clips directly onto any Clayform character with automatic T-pose/A-pose alignment and stride scaling.
\`tracks: [{ part, keys: [{ t, rotation: [deg], offset: [m] }] }]\` layers keyframes on top
(or alone with type "keyframes"). Rotations turn a part about its pivot in world axes.
Faces: \`expressions: [{ id, preset?: blink|smile|frown|open_mouth|surprise, parts?: { id: changes },
sculpts? }]\` become morph targets; clips \`blink\`, \`talk\`, \`expression\` (\`expression: id\`) play them and
\`face: { smile: 1 }\` holds one on any clip. Presets need role "eye" / a "mouth" part; eyes blended
into the face streak when they close (make their whites and pupils \`separate\`). \`curve\` bends a part.
\`cloth: { pin?, wind?, amplitude?, wavelength?, collide?, gravity? }\` on a sheet (or separate part) ripples it in every clip;
\`collide: true\` projects cloth vertices outside the character's SDF body so capes/skirts drape without clipping through legs!

## Effects, Lights & Cameras
- **Effects**: \`{ "id": "flame", "preset": "fire" }\` — presets: fire smoke sparks magic explosion dust snow rain bubbles heal.
- **Lights (\`lights\`)**: \`{ id, type: "directional"|"point"|"spot", color?, intensity?, position?, target?, range?, innerConeAngle?, outerConeAngle? }\` — exported via \`KHR_lights_punctual\` and rendered in \`beauty\` & \`@s1444/clayform/studio\`.
- **Cameras (\`cameras\`)**: \`{ id, type?: "perspective"|"orthographic", position, target?, fov?, zoom?, near?, far? }\` — exported as glTF camera nodes.

## Edit ops
add_part{part, after?} · add_library_part{name, id, attach, size?, mirror?, color?} (see list_parts) ·
add_macro{kind, id, params?, attach?, position?} (\`building\`, \`vehicle\`, \`foliage\`, \`weapon\`,
\`modular_wall\`, \`biome_tile\`, \`ui_3d_icon\`; see \`list_macros\`) ·
import_svg{id, svg, size?, depth?, bevel?, rounding?, material?, attach?, position?} (2D \`<svg>\` or
path \`d\` → beveled 3D extrude with automatic hole carving) ·
update_part{id, set} · remove_part{id, cascade?} · rename_part{id, to} ·
duplicate_part{id, as, set?} · add_sculpt / update_sculpt / remove_sculpt ·
add_clip / update_clip / remove_clip · add_effect / update_effect / remove_effect ·
add_light / remove_light / set_lights · add_camera / remove_camera / set_cameras ·
set_settings{set} · set_palette{set} · set_meta{name?, notes?, style?, category?} · replace{scene}.
\`auto_fix\` applies \`suggested_ops\` emitted by critics automatically.
A style (a .style.json shared by a pack) supplies palette keys, material defaults and height
ranges per category; critics flag colors and sizes that drift from it.
\`set\` merges objects, replaces arrays, and \`null\` removes a field.
\`socket: "hand_r"\` on any part exports \`SOCKET_hand_r\` (and \`_l\` on mirrors) for attaching weapons/hats in game engines.

## Settings
resolution (cells on the longest axis, default 96; raise for thin parts) · edges soft|sharp
(sharp keeps real corners: crates, blades, buildings, robots) · skinning blend|smooth (\`smooth\` runs
multi-bone heat diffusion across limb/spine joints) · uvMode charts|conformal (\`conformal\` runs LSCM
harmonic seam unwrapping) · ground auto|none · symmetry "x" · budget · gridSnap · screenHeight · ao · rig auto|none.

## Retopology, Web, 2.5D & Game Engine Pipelines
- **Quad Retopology & High-to-Low Baking (\`retopo_scene\`)**: builds a clean quad-dominant low-poly mesh
  (\`<scene>_quad.obj\`) and bakes the high-res SDF normal, AO, weathering & ORM maps onto conformal LSCM UVs (\`<scene>_retopo.glb\`).
- **Optional GPU Physical Studio (\`@s1444/clayform/studio\`)**: upgrades Three.js / R3F / Threlte scenes to
  \`MeshPhysicalMaterial\` (screen-space refractive transmission, clearcoat, sheen, iridescence, 2048px PCF soft shadows & Halton subpixel accumulation).
- **Web Hero & Canvas Components (\`export_web\`)**: \`format: "svelte" | "threlte" | "react" | "r3f" | "html"\`
  with \`interaction: "cursor-follow" | "scroll-rotate" | "hover-bounce" | "exploded" | "orbit"\`.
- **Playable Game Prefabs (\`export_prefab\`)**: writes \`<slug>.glb\` + Godot 4 \`<slug>.tscn\` + \`<slug>.gd\`
  (\`CharacterBody3D\`/\`RigidBody3D\` synced to planted \`walk_speed\` + \`attach_to_socket\`) or Unity \`Controller.cs\`.
- **Live Engine Sync & Packs**: \`sync_engine\` writes engine-named collision hulls + sidecars; \`create_asset_pack\` builds multi-asset biome kits.
- **2.5D Sprite Sheets (\`bake_spritesheet\`)**: 1/4/8-direction isometric or pixel-art PNG + 2D normal map + Godot 4 \`.tres\`.
- **Destruction & External Meshes**: \`fracture_scene\` exports Voronoi debris GLBs; \`rig_imported_mesh\` auto-rigs static \`.glb\`/\`.obj\` meshes.

## Layouts
\`set_layout\` places many scenes or templates together: items with a position, yaw and scale,
patterns (row, grid, circle, scatter), plus \`lights\` and \`cameras\`. \`render_layout\` checks overlaps;
\`export_layout { instanced: true }\` writes one instanced scene-graph GLB where each distinct mesh is stored once.

## Tips
- Recolor with the palette: change \`palette.skin\` once.
- Proportions come from templates or \`add_macro\`; stretch with \`scale\` rather than rewriting shapes.
- Thin parts (< 2 cells) vanish: raise resolution or mark them separate (or run \`auto_fix\`).
- A carve only cuts parts listed before it — put parts that must stay whole after the carve (or set \`only\`).
- Parts that move on their own (legs, arms, wings, tails) must not touch unrelated parts.
`;
