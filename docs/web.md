# 3D for websites

Clayform lets AI agents and frontend developers ship interactive, accessible, Core Web Vitals-friendly 3D hero models and icons into **SvelteKit**, **Threlte**, **React / Next.js**, **React Three Fiber**, **Astro**, and plain HTML without Blender or runtime server costs.

## Five web component targets (`export_web`)

Use the `export_web` MCP tool, `clayform web` CLI command, or `exportWebComponent()` from `@s1444/clayform/browser`:

| Format | Output file | Best for |
|---|---|---|
| `svelte` | `Model.svelte` | Standalone Svelte 5 hero block with `$props()`, `IntersectionObserver` pause, and `prefers-reduced-motion` |
| `threlte` | `Model.threlte.svelte` | Composable `<T.Group>` + `useTask` component that mounts inside an existing `@threlte/core` `<Canvas>` |
| `react` | `Model.tsx` | Standalone Next.js / React `'use client'` component with automatic WebGL disposal |
| `r3f` | `Model.r3f.tsx` | Composable `<group>` + `useFrame` component that mounts inside an existing `@react-three/fiber` `<Canvas>` |
| `html` | `clayform-model.html` | Zero-bundler Custom Element (`<clayform-model>`) with an ES module `importmap` |

```bash
npx @s1444/clayform web robot -o src/lib/RobotHero.svelte --interaction cursor-follow
npx @s1444/clayform web robot -o src/lib/RobotNode.threlte.svelte --interaction hover-bounce
npx @s1444/clayform web robot -o components/RobotHero.tsx --interaction scroll-rotate
npx @s1444/clayform web robot -o components/RobotNode.r3f.tsx --interaction cursor-follow
```

## Built-in hero interaction presets & part-anchored HTML hotspots

Every exported component supports six zero-config interaction modes while automatically pausing its render loop when scrolled off-screen (`IntersectionObserver`) and honoring `prefers-reduced-motion: reduce`:

- **`cursor-follow` (default)**: Smoothly tilts the 3D model toward the visitor's pointer.
- **`scroll-story`**: Interpolates multi-stage `scrollStages` keyframes (`yaw`, `pitch`, `zoom`, and `explode`) across page scroll progress for Apple/Stripe-style product storytelling.
- **`scroll-rotate`**: Turns 360° smoothly in proportion to page scroll progress.
- **`hover-bounce`**: Gentle idle turntable with a spring bounce on pointer hover.
- **`exploded`**: Radially separates multi-part meshes on hover or scroll to reveal internal structure.
- **`orbit`**: Continuous calm turntable spin.

### Part-anchored HTML callout hotspots (`hotspots`)

Agents never need to guess `[x, y, z]` hotspot coordinates. Pass semantic Clayform part IDs (`hotspots: [{ part: "head", label: "Optical Sensor" }]`), and `export_web` resolves exact centered 3D anchors from the compiled SDF parts and projects accessible HTML callout badges over the 3D canvas in `.svelte`, `.tsx`, and `.html`.


## SaaS 3D hero badges (`ui_3d_icon` macro)

Generate modern rounded-squircle 3D SaaS icons (`lightning`, `shield`, `spark`, `analytics`, `card`) in a single op:

<!-- verify: ops rock -->
```json
[
  {
    "op": "add_macro",
    "kind": "ui_3d_icon",
    "id": "badge",
    "params": { "glyph": "lightning", "size": 0.72, "accent": "#2563eb" },
    "position": [0.9, 0.36, 0]
  }
]
```

## Converting 2D SVG icons & logos to 3D (`import_svg`)

Paste any `<svg>` markup or SVG path `d="..."` string (including cubic/quadratic Beziers and arcs). Clayform normalizes the contours, simplifies dense curves, extrudes outer shapes with optional `bevel` and `rounding`, and automatically carves interior holes using `op: "carve"` + `only`:

```ts
import { emptyScene, svgToParts, buildScene, exportWebComponent } from '@s1444/clayform/browser';

const scene = emptyScene('Brand Mark');
scene.parts = svgToParts('<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="18"/></svg>', {
  id: 'brand',
  size: 0.65,
  depth: 0.1,
  bevel: 0.008,
  material: { color: '#2563eb', roughness: 0.25, metalness: 0.15 }
});

const hero = exportWebComponent(buildScene(scene, { resolution: 64 }), {
  format: 'svelte',
  interaction: 'cursor-follow'
});
```
