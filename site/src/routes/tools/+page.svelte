<script lang="ts">
	import { SITE_URL } from '$lib/meta';

	const tools = [
		{
			href: '/tools/svg-to-3d',
			title: '2D SVG to 3D GLB, STL, React & Svelte Converter',
			tag: 'Web 3D & 3D Print',
			desc: 'Paste or upload any 2D SVG logo or icon. Automatically carves inner contour holes, bevels edges, and exports .glb, watertight .stl/.3mf for 3D printing, or interactive Svelte 5 / Next.js hero components.'
		},
		{
			href: '/tools/mesh-doctor',
			title: 'GLB / OBJ / STL Mesh Doctor, Optimizer & Auto-Rigger',
			tag: 'Game Dev & Slicers',
			desc: 'Inspect and repair any external 3D file in your browser: weld vertices, check watertightness, center & ground pivot at y=0, decimate triangles via Meshopt, add Godot/Unity colliders, auto-rig characters, and export .glb / .stl / .3mf.'
		},
		{
			href: '/tools/dungeon-generator',
			title: '3D Modular Dungeon & Walkable NavMesh Architect',
			tag: 'Godot 4 & Level Design',
			desc: 'Solve connected multi-room 3D dungeons, sci-fi stations, and castle keeps with carved doorway arches, KHR_lights_punctual torches, an A*-verified walkable NavMesh (_navmesh.glb), Godot 4 .tscn, and playable HTML5 export.'
		},
		{
			href: '/tools/sprite-baker',
			title: '3D to 2.5D Isometric Pixel-Art Sprite Sheet & Normal Map Baker',
			tag: '2D & Isometric Games',
			desc: 'Turn rigged 3D characters and props into crisp 4- or 8-direction animated pixel-art sprite sheets paired with a tangent-space 2D normal map (spritesheet_n.png) and Godot 4 SpriteFrames (.tres).'
		},
		{
			href: '/tools/sfx-forge',
			title: 'Procedural Game & 3D Web Audio SFX Synthesizer (.wav)',
			tag: 'Audio & Animation Cues',
			desc: 'Synthesize royalty-free 44.1 kHz 16-bit PCM .wav footsteps, sword clashes, Voronoi shatter impacts, and 3D UI chimes — plus frame-synced Godot 4 / Unity animation audio cue scripts.'
		},
		{
			href: '/play',
			title: 'Full 3D Agent Studio — Geometry Nodes, Wardrobe, USDZ & Physics',
			tag: 'All-in-One Studio',
			desc: 'Interactive 3D viewport with click-to-select part picking, modular character equipment, Geometry Nodes sliders, Voronoi rigid-body shatter physics, Apple AR .usdz, and Blender 4.x .py export.'
		}
	];

	const pageTitle = 'Free Online 3D & Game Dev Tools — SVG to 3D, Mesh Doctor, Dungeon NavMesh, Sprite & SFX Baker | Clayform';
	const pageDesc =
		'Zero-login, 100% client-side 3D tools powered by @s1444/clayform/browser: SVG to 3D, GLB/OBJ/STL Mesh Doctor, 3D Modular Dungeon + NavMesh generator, 2.5D Sprite Baker, and 16-bit WAV Game SFX synthesizer.';

	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'ItemList',
		name: pageTitle,
		description: pageDesc,
		url: `${SITE_URL}/tools`,
		itemListElement: tools.map((t, i) => ({
			'@type': 'ListItem',
			position: i + 1,
			name: t.title,
			url: `${SITE_URL}${t.href}`
		}))
	});
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDesc} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDesc} />
	{@html `<script type="application/ld+json">${jsonLd}</script>`}
</svelte:head>

<main id="main" class="tools-wrap">
	<header class="head">
		<h1>Free Browser 3D Tools for Game Developers &amp; Web Builders</h1>
		<p>
			Every tool runs <strong>100% locally in your browser</strong> via <code>@s1444/clayform/browser</code> — zero account required,
			zero file uploads to external servers, and zero cost. Need to automate any of these inside your repo? Connect the same engine to
			<strong>Claude Code, Cursor, VS Code, or Windsurf</strong> with one command: <code>npx -y @s1444/clayform init-agent</code>.
		</p>
	</header>

	<section class="grid" aria-label="Free 3D online tools">
		{#each tools as tool (tool.href)}
			<article class="card">
				<span class="pill">{tool.tag}</span>
				<h2><a href={tool.href}>{tool.title}</a></h2>
				<p>{tool.desc}</p>
				<a class="btn primary" href={tool.href} data-agent-action={`open-${tool.href.replace(/\//g, '-')}`}>Open Free Tool</a>
			</article>
		{/each}
	</section>
</main>

<style>
	.tools-wrap {
		max-width: 1080px;
		margin: 0 auto;
		padding: 44px 20px 76px;
	}
	.head h1 {
		font-size: clamp(1.9rem, 3vw + 0.5rem, 2.8rem);
		line-height: 1.1;
		letter-spacing: -0.025em;
		margin: 0 0 12px;
		color: #111827;
	}
	.head p {
		color: #4b5563;
		max-width: 72ch;
		line-height: 1.6;
		margin: 0 0 32px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
		gap: 20px;
	}
	.card {
		border: 1px solid #e5e7eb;
		border-radius: 16px;
		padding: 24px;
		background: #ffffff;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.pill {
		align-self: flex-start;
		font-size: 12px;
		font-weight: 600;
		padding: 3px 10px;
		border-radius: 999px;
		background: #f3f4f6;
		color: #1c3f94;
	}
	.card h2 {
		font-size: 19px;
		line-height: 1.28;
		margin: 0;
	}
	.card h2 a {
		color: #111827;
		text-decoration: none;
	}
	.card p {
		margin: 0;
		color: #4b5563;
		font-size: 14.5px;
		line-height: 1.55;
		flex: 1;
	}
	.btn {
		min-height: 42px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 8px 16px;
		border-radius: 10px;
		font-size: 14px;
		font-weight: 600;
		text-decoration: none;
	}
	.btn.primary {
		background: #1c3f94;
		color: #ffffff;
	}
</style>
