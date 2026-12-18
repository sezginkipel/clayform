<script lang="ts">
	import {
		buildScene,
		emptyScene,
		export3mf,
		exportGlb,
		exportStl,
		exportWebComponent,
		renderBeauty,
		svgToParts,
		type Build
	} from '../../../../../src/browser.js';
	import { SITE_URL } from '$lib/meta';

	let svgText = $state(
		`<svg viewBox="0 0 100 100"><path d="M50 8 L86 24 V52 C86 74 70 88 50 95 C30 88 14 74 14 52 V24 Z"/><circle cx="50" cy="48" r="15"/></svg>`
	);
	let depth = $state(0.14);
	let bevel = $state(0.015);
	let color = $state('#2563eb');
	let previewUrl = $state('');
	let statsText = $state('');
	let errorMsg = $state('');
	let statusState = $state<'idle' | 'loading' | 'success' | 'error'>('idle');
	let latestBuild: Build | null = null;

	function rebuild() {
		statusState = 'loading';
		errorMsg = '';
		try {
			const scene = emptyScene('SVG 3D Extrusion');
			scene.parts = svgToParts(svgText, {
				id: 'logo',
				size: 0.9,
				depth,
				bevel,
				material: { color, roughness: 0.3, metalness: 0.15 }
			});
			const b = buildScene(scene, { resolution: 58 });
			latestBuild = b;
			const shot = renderBeauty(b, { size: 420, light: 'studio', yaw: 28, pitch: 18 });
			if (previewUrl) URL.revokeObjectURL(previewUrl);
			previewUrl = URL.createObjectURL(new Blob([shot.png as BlobPart], { type: 'image/png' }));
			statsText = `${scene.parts.length} SDF contour part(s) · ${b.stats.triangles.toLocaleString('en')} watertight triangles`;
			statusState = 'success';
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : String(e);
			statusState = 'error';
		}
	}

	async function onFileUpload(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!f) return;
		svgText = await f.text();
		rebuild();
	}

	function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
		const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1200);
	}

	function exportAs(kind: 'glb' | 'stl' | '3mf' | 'svelte' | 'react') {
		if (!latestBuild) rebuild();
		if (!latestBuild) return;
		if (kind === 'glb') {
			downloadBytes(exportGlb(latestBuild).glb, 'svg-logo-3d.glb', 'model/gltf-binary');
		} else if (kind === 'stl') {
			downloadBytes(exportStl(latestBuild, { scaleMm: 100, name: 'SvgLogo3D' }), 'svg-logo-3d.stl', 'model/stl');
		} else if (kind === '3mf') {
			downloadBytes(export3mf(latestBuild, { scaleMm: 100, name: 'SvgLogo3D' }), 'svg-logo-3d.3mf', 'model/3mf');
		} else {
			const web = exportWebComponent(latestBuild, { format: kind, interaction: 'cursor-follow' });
			downloadBytes(new TextEncoder().encode(web.code), web.filename, 'text/plain;charset=utf-8');
		}
	}

	$effect(() => {
		if (typeof window !== 'undefined' && !previewUrl && statusState === 'idle') {
			rebuild();
		}
	});

	const pageTitle = 'Free SVG to 3D Converter Online — Export GLB, STL (3D Print), React & Svelte | Clayform';
	const pageDesc =
		'Convert any 2D SVG logo, icon, or path into a beveled, watertight 3D mesh right in your browser. Automatic inner-hole carving + 1-click .glb, .stl, .3mf, Svelte 5, or Next.js/React export.';
	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'Clayform SVG to 3D Converter',
		url: `${SITE_URL}/tools/svg-to-3d`,
		applicationCategory: 'DesignApplication',
		operatingSystem: 'Any',
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
	});
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDesc} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDesc} />
	{@html `<script type="application/ld+json">${jsonLd}</script>`}
</svelte:head>

<main id="main" class="tool-page" data-state={statusState}>
	<nav class="crumbs"><a href="/tools">Free 3D Tools</a> <span>/</span> <span>SVG to 3D</span></nav>
	<h1>Convert 2D SVG to 3D GLB, STL, React &amp; Svelte — Free in Browser</h1>
	<p class="lead">
		Upload an <code>.svg</code> file or paste SVG markup. Inner shapes automatically carve real boolean holes, and the output is a
		watertight SDF mesh ready for <strong>Three.js / Svelte / Next.js websites</strong>, <strong>Godot / Unity</strong>, or
		<strong>Bambu / PrusaSlicer 3D printing</strong>.
	</p>

	<div class="split">
		<section class="panel">
			<label class="field">
				<span>Upload <code>.svg</code> File or Paste Markup</span>
				<input type="file" accept=".svg,image/svg+xml" onchange={onFileUpload} />
			</label>
			<label class="field">
				<span>SVG Code or Path</span>
				<textarea rows="6" bind:value={svgText}></textarea>
			</label>
			<div class="row3">
				<label class="field">
					<span>Extrude Depth (m)</span>
					<input type="number" min="0.03" max="0.6" step="0.02" bind:value={depth} />
				</label>
				<label class="field">
					<span>Edge Bevel (m)</span>
					<input type="number" min="0" max="0.06" step="0.005" bind:value={bevel} />
				</label>
				<label class="field">
					<span>3D Material Color</span>
					<input type="color" bind:value={color} style="height: 42px; padding: 3px;" />
				</label>
			</div>
			<div class="samples">
				<button
					type="button"
					class="chip"
					onclick={() => {
						svgText = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="18"/></svg>`;
						rebuild();
					}}>Sample: Hollow Ring</button
				>
				<button
					type="button"
					class="chip"
					onclick={() => {
						svgText = `<svg viewBox="0 0 100 100"><path d="M56 6 L18 56 H48 L42 94 L82 44 H52 Z"/></svg>`;
						rebuild();
					}}>Sample: Lightning Bolt</button
				>
				<button type="button" class="btn primary" data-agent-action="rebuild-svg-3d" onclick={rebuild}>Convert to 3D</button>
			</div>
			{#if errorMsg}
				<p class="err" role="alert">{errorMsg}</p>
			{/if}
		</section>

		<section class="panel preview-panel">
			<div class="preview-frame">
				{#if previewUrl}
					<img src={previewUrl} alt="3D extruded SVG preview" width="380" height="380" />
				{:else}
					<span>Rendering 3D mesh...</span>
				{/if}
			</div>
			{#if statsText}
				<p class="stats">{statsText}</p>
			{/if}
			<div class="dl-grid">
				<button type="button" class="btn primary" data-agent-action="dl-svg-glb" onclick={() => exportAs('glb')}>Download .glb</button>
				<button type="button" class="btn" data-agent-action="dl-svg-svelte" onclick={() => exportAs('svelte')}>Svelte 5 (.svelte)</button>
				<button type="button" class="btn" data-agent-action="dl-svg-react" onclick={() => exportAs('react')}>React / Next.js (.tsx)</button>
				<button type="button" class="btn" data-agent-action="dl-svg-stl" onclick={() => exportAs('stl')}>3D Print (.stl)</button>
				<button type="button" class="btn" data-agent-action="dl-svg-3mf" onclick={() => exportAs('3mf')}>Slicer (.3mf)</button>
			</div>
		</section>
	</div>

	<aside class="cli-callout">
		<strong>Automate SVG-to-3D inside Claude Code, Cursor, or CI:</strong>
		<code>npx -y @s1444/clayform svg logo.svg -o logo.glb --depth 0.12</code>
	</aside>
</main>

<style>
	.tool-page {
		max-width: 1080px;
		margin: 0 auto;
		padding: 28px 20px 72px;
	}
	.crumbs {
		font-size: 14px;
		color: #6b7280;
		margin-bottom: 14px;
	}
	.crumbs a {
		color: #1c3f94;
		text-decoration: none;
	}
	h1 {
		font-size: clamp(1.75rem, 2.8vw + 0.5rem, 2.5rem);
		margin: 0 0 10px;
		color: #111827;
	}
	.lead {
		color: #4b5563;
		max-width: 72ch;
		line-height: 1.6;
		margin: 0 0 24px;
	}
	.split {
		display: grid;
		grid-template-columns: 1.1fr 0.9fr;
		gap: 24px;
	}
	@media (max-width: 820px) {
		.split {
			grid-template-columns: 1fr;
		}
	}
	.panel {
		border: 1px solid #e5e7eb;
		border-radius: 16px;
		padding: 20px;
		background: #ffffff;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		font-weight: 600;
		color: #374151;
	}
	textarea,
	input[type='number'] {
		border: 1px solid #d1d5db;
		border-radius: 8px;
		padding: 8px 10px;
		font-family: ui-monospace, monospace;
		font-size: 13px;
	}
	.row3 {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}
	.samples {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.chip {
		min-height: 36px;
		padding: 6px 12px;
		border-radius: 999px;
		border: 1px solid #e5e7eb;
		background: #f9fafb;
		font-size: 12.5px;
		cursor: pointer;
	}
	.preview-frame {
		aspect-ratio: 1 / 1;
		background: #f9fafb;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}
	.preview-frame img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.stats {
		margin: 0;
		font-size: 13px;
		color: #4b5563;
		text-align: center;
	}
	.dl-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
		gap: 8px;
	}
	.btn {
		min-height: 40px;
		padding: 8px 12px;
		border-radius: 8px;
		border: 1px solid #d1d5db;
		background: #ffffff;
		color: #111827;
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
	}
	.btn.primary {
		background: #1c3f94;
		border-color: #1c3f94;
		color: #ffffff;
	}
	.err {
		color: #dc2626;
		background: #fef2f2;
		padding: 8px 12px;
		border-radius: 8px;
		margin: 0;
		font-size: 13px;
	}
	.cli-callout {
		margin-top: 28px;
		padding: 16px 20px;
		border-radius: 12px;
		background: #f9fafb;
		border: 1px solid #e5e7eb;
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
		font-size: 14px;
	}
</style>
