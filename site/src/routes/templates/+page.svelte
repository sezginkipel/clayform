<script lang="ts">
	import { SITE_URL } from '$lib/meta';

	let { data } = $props();
	let query = $state('');
	let activeTag = $state('all');

	const filtered = $derived(
		data.templates.filter((t) => {
			if (activeTag !== 'all' && !t.tags.includes(activeTag)) return false;
			if (!query.trim()) return true;
			const q = query.trim().toLowerCase();
			return (
				t.id.toLowerCase().includes(q) ||
				t.title.toLowerCase().includes(q) ||
				t.description.toLowerCase().includes(q) ||
				t.tags.some((tag) => tag.toLowerCase().includes(q))
			);
		})
	);

	const pageTitle = $derived(
		`Free 3D Models & Rigged Game/Web Templates (${data.templates.length} Assets) — Clayform`
	);
	const pageDesc =
		'Browse 53 open-source, critic-verified 3D characters, monsters, props, vehicles, buildings, and PBR objects. Download free .glb, .stl, .3mf, Godot 4 .tscn, Unity C#, Svelte 5, or React Three Fiber components.';

	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'CollectionPage',
			name: pageTitle,
			description: pageDesc,
			url: `${SITE_URL}/templates`,
			numberOfItems: data.templates.length
		})
	);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDesc} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDesc} />
	{@html `<script type="application/ld+json">${jsonLd}</script>`}
</svelte:head>

<main id="main" class="tpl-page">
	<header class="head">
		<h1>53 Free 3D Game &amp; Web Models — Ready for AI Agents, Godot, Unity &amp; Three.js</h1>
		<p>
			Every model below is an open-source, watertight <code>clayform/1</code> 3D scene verified by 9 geometric &amp; motion critics.
			Open any asset to download <strong>.glb</strong>, <strong>.stl / .3mf</strong> (3D print), <strong>Godot 4 prefab</strong>,
			<strong>Unity prefab</strong>, or <strong>Svelte 5 / React / R3F</strong> hero code — or remix it with Claude Code &amp; Cursor.
		</p>

		<div class="filters">
			<input
				type="search"
				bind:value={query}
				placeholder="Search knight, dragon, mech, chest, vehicle, watch..."
				aria-label="Filter 3D templates"
				data-agent-action="filter-templates"
			/>
			<div class="tag-row" role="tablist" aria-label="Filter by category">
				<button type="button" class="chip" class:active={activeTag === 'all'} onclick={() => (activeTag = 'all')}>
					All ({data.templates.length})
				</button>
				{#each data.allTags as tag (tag)}
					<button type="button" class="chip" class:active={activeTag === tag} onclick={() => (activeTag = tag)}>
						{tag}
					</button>
				{/each}
			</div>
		</div>
	</header>

	<section class="grid" aria-label="3D model templates">
		{#each filtered as t (t.id)}
			<article class="card">
				<a href={`/templates/${t.id}`} class="thumb-link">
					{#if t.thumb}
						<img src={t.thumb} alt={`${t.title} 3D model render`} width="220" height="220" loading="lazy" />
					{:else}
						<div class="thumb-fallback">{t.id}</div>
					{/if}
				</a>
				<div class="body">
					<div class="title-row">
						<h2><a href={`/templates/${t.id}`}>{t.title}</a></h2>
						<code>{t.id}</code>
					</div>
					<p>{t.description}</p>
					<div class="meta">
						<span>{t.partsCount} parts</span>
						{#if t.clips.length}
							<span>{t.clips.length} anims ({t.clips.slice(0, 3).join(', ')})</span>
						{:else}
							<span>Static + Colliders</span>
						{/if}
					</div>
					<div class="actions">
						<a class="btn primary" href={`/templates/${t.id}`} data-agent-action={`inspect-${t.id}`}>Download &amp; Specs</a>
						<a class="btn" href={`/play?template=${t.id}`} data-agent-action={`open-play-${t.id}`}>Open in 3D Studio</a>
					</div>
				</div>
			</article>
		{/each}
	</section>
</main>

<style>
	.tpl-page {
		max-width: 1120px;
		margin: 0 auto;
		padding: 40px 20px 72px;
	}
	.head h1 {
		font-size: clamp(1.85rem, 3vw + 0.5rem, 2.75rem);
		line-height: 1.12;
		letter-spacing: -0.025em;
		margin: 0 0 12px;
		color: #111827;
	}
	.head p {
		color: #4b5563;
		max-width: 72ch;
		line-height: 1.6;
		margin: 0 0 24px;
	}
	.filters {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-bottom: 28px;
	}
	.filters input {
		width: 100%;
		max-width: 460px;
		min-height: 42px;
		padding: 8px 14px;
		border: 1px solid #d1d5db;
		border-radius: 10px;
		font-size: 15px;
		background: #ffffff;
		color: #111827;
	}
	.tag-row {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.chip {
		min-height: 36px;
		padding: 6px 12px;
		border-radius: 999px;
		border: 1px solid #e5e7eb;
		background: #f9fafb;
		color: #374151;
		font-size: 13px;
		font-weight: 500;
		cursor: pointer;
	}
	.chip.active {
		background: #1c3f94;
		border-color: #1c3f94;
		color: #ffffff;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
		gap: 18px;
	}
	.card {
		display: flex;
		flex-direction: column;
		border: 1px solid #e5e7eb;
		border-radius: 14px;
		background: #ffffff;
		overflow: hidden;
	}
	.thumb-link {
		display: flex;
		align-items: center;
		justify-content: center;
		background: #f9fafb;
		border-bottom: 1px solid #e5e7eb;
		aspect-ratio: 1 / 1;
		text-decoration: none;
	}
	.thumb-link img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.thumb-fallback {
		font-family: ui-monospace, monospace;
		font-size: 15px;
		color: #4b5563;
	}
	.body {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		flex: 1;
	}
	.title-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}
	.title-row h2 {
		font-size: 17px;
		margin: 0;
	}
	.title-row h2 a {
		color: #111827;
		text-decoration: none;
	}
	.title-row code {
		font-size: 12px;
		color: #6b7280;
	}
	.body p {
		margin: 0;
		font-size: 14px;
		color: #4b5563;
		line-height: 1.5;
		flex: 1;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		font-size: 12px;
		color: #6b7280;
	}
	.meta span {
		background: #f3f4f6;
		padding: 2px 8px;
		border-radius: 6px;
	}
	.actions {
		display: flex;
		gap: 8px;
		margin-top: 4px;
	}
	.btn {
		flex: 1;
		min-height: 40px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 6px 10px;
		border-radius: 8px;
		border: 1px solid #d1d5db;
		background: #ffffff;
		color: #111827;
		font-size: 13px;
		font-weight: 600;
		text-decoration: none;
		text-align: center;
	}
	.btn.primary {
		background: #1c3f94;
		border-color: #1c3f94;
		color: #ffffff;
	}
</style>
