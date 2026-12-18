<script lang="ts">
	import {
		bakeSpriteSheet,
		buildScene,
		TEMPLATES,
		type SpriteDirections,
		type SpriteSheetResult
	} from '../../../../../src/browser.js';
	import { SITE_URL } from '$lib/meta';

	let templateId = $state('knight');
	let directions = $state<SpriteDirections>(8);
	let tileSize = $state(64);
	let frames = $state(4);
	let pixelArt = $state(true);
	let sheetUrl = $state('');
	let normalUrl = $state('');
	let baked = $state<SpriteSheetResult | null>(null);
	let statusState = $state<'idle' | 'loading' | 'success' | 'error'>('idle');

	const animatedTemplates = TEMPLATES.filter((t) => (t.scene.clips?.length ?? 0) > 0);

	function bakeNow() {
		statusState = 'loading';
		const tpl = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
		const b = buildScene(tpl.scene, { resolution: 48 });
		const clip = tpl.scene.clips?.[0]?.id;
		const res = bakeSpriteSheet(b, {
			clips: clip ? [clip] : undefined,
			frames: clip ? frames : 1,
			directions,
			tileSize,
			pixelArt
		});
		baked = res;
		if (sheetUrl) URL.revokeObjectURL(sheetUrl);
		if (normalUrl) URL.revokeObjectURL(normalUrl);
		sheetUrl = URL.createObjectURL(new Blob([res.png as BlobPart], { type: 'image/png' }));
		if (res.normalPng) {
			normalUrl = URL.createObjectURL(new Blob([res.normalPng as BlobPart], { type: 'image/png' }));
		}
		statusState = 'success';
	}

	function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
		const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1200);
	}

	$effect(() => {
		if (typeof window !== 'undefined' && statusState === 'idle') {
			bakeNow();
		}
	});

	const pageTitle = 'Free 3D to 2.5D Isometric Pixel-Art Sprite Sheet & 2D Normal Map Baker | Clayform';
	const pageDesc =
		'Bake 4- or 8-direction animated 2.5D isometric pixel-art sprite sheets paired with a dynamic 2D normal map and Godot 4 SpriteFrames (.tres) directly in your browser.';
	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'Clayform 3D to 2.5D Pixel-Art Sprite Sheet Baker',
		url: `${SITE_URL}/tools/sprite-baker`,
		applicationCategory: 'GameApplication',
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
	<nav class="crumbs"><a href="/tools">Free 3D Tools</a> <span>/</span> <span>2.5D Sprite Sheet Baker</span></nav>
	<h1>3D to 2.5D Isometric Pixel-Art Sprite Sheet &amp; Normal Map Baker</h1>
	<p class="lead">
		Turn rigged 3D characters into crisp multi-angle 2D sprite sheets with synchronized <strong>tangent-space 2D normal maps</strong>
		(for real-time <code>PointLight2D</code> lighting in Godot 4 &amp; Unity 2D) plus a ready-to-import Godot <code>.tres</code> resource.
	</p>

	<section class="controls">
		<label class="field">
			<span>Rigged 3D Character / Asset</span>
			<select bind:value={templateId} onchange={bakeNow}>
				{#each animatedTemplates as t (t.id)}
					<option value={t.id}>{t.title} ({t.id})</option>
				{/each}
			</select>
		</label>
		<label class="field">
			<span>Directions</span>
			<select bind:value={directions} onchange={bakeNow}>
				<option value={4}>4 Cardinal Directions</option>
				<option value={8}>8 Isometric Directions</option>
			</select>
		</label>
		<label class="field">
			<span>Tile Resolution</span>
			<select bind:value={tileSize} onchange={bakeNow}>
				<option value={32}>32 × 32 px (Retro)</option>
				<option value={64}>64 × 64 px (HD Pixel)</option>
				<option value={96}>96 × 96 px (Crisp Isometric)</option>
			</select>
		</label>
		<label class="field">
			<span>Frames / Cycle</span>
			<input type="number" min="2" max="8" step="1" bind:value={frames} onchange={bakeNow} />
		</label>
		<button type="button" class="btn primary" data-agent-action="bake-sprites" onclick={bakeNow}>Bake Sprite Sheet</button>
	</section>

	{#if baked}
		<div class="sheets-grid">
			<article class="sheet-card">
				<div class="card-head">
					<h2>Albedo Sprite Sheet ({baked.width} × {baked.height} px)</h2>
					<button
						type="button"
						class="btn primary sm"
						onclick={() => downloadBytes(baked!.png, `${templateId}-spritesheet.png`, 'image/png')}
					>
						Download .png
					</button>
				</div>
				<div class="checker">
					<img src={sheetUrl} alt="Baked 8-direction albedo sprite sheet" class="pixelated" />
				</div>
			</article>

			{#if normalUrl && baked.normalPng}
				<article class="sheet-card">
					<div class="card-head">
						<h2>2D Normal Map (Dynamic 2D Lighting)</h2>
						<button
							type="button"
							class="btn sm"
							onclick={() => downloadBytes(baked!.normalPng!, `${templateId}-spritesheet_n.png`, 'image/png')}
						>
							Download _n.png
						</button>
					</div>
					<div class="checker">
						<img src={normalUrl} alt="Baked 2D normal map sprite sheet" class="pixelated" />
					</div>
				</article>
			{/if}
		</div>

		{#if baked.godotTres}
			<div class="dl-bar">
				<button
					type="button"
					class="btn"
					onclick={() =>
						downloadBytes(new TextEncoder().encode(baked!.godotTres!), `${templateId}-sprites.tres`, 'text/plain;charset=utf-8')}
				>
					Download Godot 4 SpriteFrames (.tres)
				</button>
				<button
					type="button"
					class="btn"
					onclick={() =>
						downloadBytes(
							new TextEncoder().encode(JSON.stringify(baked!.atlasJson, null, 2)),
							`${templateId}-sprites.json`,
							'application/json'
						)}
				>
					Download Frame Atlas (.json)
				</button>
			</div>
		{/if}
	{/if}

	<aside class="cli-callout">
		<strong>Automate 2.5D sprite baking with your AI coding agent:</strong>
		<code>npx -y @s1444/clayform spritesheet knight --directions 8 --tile 64 --pixel-art -o ./sprites</code>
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
		font-size: clamp(1.7rem, 2.7vw + 0.5rem, 2.4rem);
		margin: 0 0 10px;
		color: #111827;
	}
	.lead {
		color: #4b5563;
		max-width: 74ch;
		line-height: 1.6;
		margin: 0 0 22px;
	}
	.controls {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
		gap: 12px;
		align-items: end;
		padding: 18px;
		border: 1px solid #e5e7eb;
		border-radius: 14px;
		background: #ffffff;
		margin-bottom: 22px;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		font-weight: 600;
		color: #374151;
	}
	select,
	input {
		min-height: 40px;
		border: 1px solid #d1d5db;
		border-radius: 8px;
		padding: 6px 10px;
		font-size: 13.5px;
		background: #ffffff;
	}
	.sheets-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
		gap: 20px;
	}
	.sheet-card {
		border: 1px solid #e5e7eb;
		border-radius: 14px;
		padding: 16px;
		background: #ffffff;
	}
	.card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 12px;
	}
	.card-head h2 {
		font-size: 15px;
		margin: 0;
	}
	.checker {
		background: #f3f4f6;
		border: 1px solid #e5e7eb;
		border-radius: 10px;
		padding: 12px;
		overflow: auto;
		display: flex;
		justify-content: center;
	}
	.pixelated {
		image-rendering: pixelated;
		max-width: 100%;
		height: auto;
	}
	.dl-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 16px;
	}
	.btn {
		min-height: 40px;
		padding: 8px 14px;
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
	.btn.sm {
		min-height: 34px;
		padding: 4px 10px;
		font-size: 12px;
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
