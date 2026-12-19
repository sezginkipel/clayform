<script lang="ts">
	import {
		buildScene,
		export3mf,
		exportBlenderScript,
		exportGlb,
		exportPrefab,
		exportStl,
		exportUsdz,
		exportWebComponent
	} from '../../../../../src/browser.js';
	import { SITE_URL } from '$lib/meta';

	let { data } = $props();
	let notice = $state('');

	function flash(msg: string) {
		notice = msg;
		setTimeout(() => {
			if (notice === msg) notice = '';
		}, 3200);
	}

	function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
		const blob = new Blob([bytes as BlobPart], { type: mime });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1200);
	}

	function downloadFormat(
		kind: 'glb' | 'usdz' | 'blender' | 'stl' | '3mf' | 'godot' | 'unity' | 'svelte' | 'react' | 'json'
	) {
		const tpl = data.template;
		if (kind === 'json') {
			downloadBytes(new TextEncoder().encode(tpl.jsonStr), `${tpl.id}.clay.json`, 'application/json');
			flash(`Downloaded ${tpl.id}.clay.json`);
			return;
		}
		if (kind === 'blender') {
			const py = exportBlenderScript(tpl.scene, { collectionName: tpl.title });
			downloadBytes(new TextEncoder().encode(py), `${tpl.id}.blender.py`, 'text/x-python;charset=utf-8');
			flash(`Downloaded editable Blender 4.x script ${tpl.id}.blender.py`);
			return;
		}
		const b = buildScene(tpl.scene, { resolution: 64 });
		if (kind === 'glb') {
			const glb = exportGlb(b, { collision: 'parts', naming: 'godot', rig: true }).glb;
			downloadBytes(glb, `${tpl.id}.glb`, 'model/gltf-binary');
			flash(`Downloaded ${tpl.id}.glb (${(glb.byteLength / 1024).toFixed(1)} KB)`);
		} else if (kind === 'usdz') {
			const usdz = exportUsdz(b, { sceneName: tpl.title });
			downloadBytes(usdz, `${tpl.id}.usdz`, 'model/vnd.usdz+zip');
			flash(`Downloaded Apple AR / Vision Pro ${tpl.id}.usdz`);
		} else if (kind === 'stl') {
			const stl = exportStl(b, { scaleMm: 100, name: tpl.title });
			downloadBytes(stl, `${tpl.id}.stl`, 'model/stl');
			flash(`Downloaded watertight 3D print ${tpl.id}.stl`);
		} else if (kind === '3mf') {
			const tmf = export3mf(b, { scaleMm: 100, name: tpl.title });
			downloadBytes(tmf, `${tpl.id}.3mf`, 'model/3mf');
			flash(`Downloaded Bambu/PrusaSlicer ${tpl.id}.3mf`);
		} else if (kind === 'godot' || kind === 'unity') {
			const res = exportPrefab(b, { engine: kind, slug: tpl.id });
			res.files.forEach((f, idx) => {
				setTimeout(() => {
					const bytes = typeof f.content === 'string' ? new TextEncoder().encode(f.content) : f.content;
					downloadBytes(bytes, f.filename, f.filename.endsWith('.glb') ? 'model/gltf-binary' : 'text/plain;charset=utf-8');
				}, idx * 180);
			});
			flash(`Downloaded ${kind.toUpperCase()} playable prefab bundle`);
		} else if (kind === 'svelte' || kind === 'react') {
			const web = exportWebComponent(b, {
				format: kind,
				interaction: 'cursor-follow',
				clip: tpl.clips[0]?.id
			});
			downloadBytes(new TextEncoder().encode(web.code), web.filename, 'text/plain;charset=utf-8');
			flash(`Downloaded interactive ${web.filename}`);
		}
	}

	async function copyText(val: string, label: string) {
		await navigator.clipboard.writeText(val);
		flash(`Copied ${label} to clipboard`);
	}

	const pageTitle = $derived(
		`${data.template.title} (${data.template.id}) — Free 3D GLB, USDZ, Godot, Unity, STL & React/Svelte Model | Clayform`
	);
	const pageDesc = $derived(
		`Download ${data.template.title}: ${data.template.description} Free open-source 3D .glb, Apple AR .usdz, Blender 4.x .py, .stl/.3mf 3D print, Godot 4 .tscn prefab, Unity C#, Svelte 5 & React Three Fiber hero.`
	);
	const embedSnippet = $derived(
		`<script type="module" src="${SITE_URL}/embed.js"><` +
			`/script>\n<clayform-viewer template="${data.template.id}" height="380"></clayform-viewer>`
	);
	const agentPrompt = $derived(
		`Using Clayform MCP, run autopilot_asset from template "${data.template.id}", customize its equipment and colors, generate 4 rarity variants with generate_variants, and export it for my project.`
	);
	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': '3DModel',
			name: data.template.title,
			description: data.template.description,
			url: `${SITE_URL}/templates/${data.template.id}`,
			license: 'https://www.apache.org/licenses/LICENSE-2.0',
			encodingFormat: ['model/gltf-binary', 'model/vnd.usdz+zip', 'model/stl', 'model/3mf', 'application/json'],
			keywords: data.template.tags.join(', ')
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

<main id="main" class="detail-wrap">
	<nav class="crumbs" aria-label="Breadcrumb">
		<a href="/templates">Templates</a>
		<span>/</span>
		<span>{data.template.id}</span>
	</nav>

	{#if notice}
		<div class="notice" role="status" aria-live="polite">{notice}</div>
	{/if}

	<section class="hero-grid">
		<div class="preview-box">
			{#if data.template.thumb}
				<img src={data.template.thumb} alt={`${data.template.title} 3D render`} width="380" height="380" />
			{:else}
				<div class="fallback-preview">{data.template.title}</div>
			{/if}
			<a class="btn primary wide" href={`/play?template=${data.template.id}`} data-agent-action="open-in-studio">
				Open Live in 3D Studio (/play)
			</a>
		</div>

		<div class="info-box">
			<div class="tags">
				{#each data.template.tags as tag (tag)}
					<span class="tag">{tag}</span>
				{/each}
				<span class="tag">Apache-2.0 Free</span>
			</div>
			<h1>{data.template.title}</h1>
			<p class="lead">{data.template.description}</p>

			<dl class="specs">
				<div>
					<dt>Template ID</dt>
					<dd><code>{data.template.id}</code></dd>
				</div>
				<div>
					<dt>Semantic Parts</dt>
					<dd>{data.template.parts.length} parts</dd>
				</div>
				<div>
					<dt>Animations</dt>
					<dd>{data.template.clips.length ? data.template.clips.map((c) => c.id).join(', ') : 'Static prop'}</dd>
				</div>
				<div>
					<dt>Context Size</dt>
					<dd>~{data.template.tokensEst} tokens</dd>
				</div>
			</dl>

			<h2>One-Click Free Downloads (10 Formats Built in Browser)</h2>
			<div class="dl-grid">
				<button type="button" class="btn primary" data-agent-action="dl-glb" onclick={() => downloadFormat('glb')}>
					Download .glb (glTF 2.0)
				</button>
				<button type="button" class="btn" data-agent-action="dl-usdz" onclick={() => downloadFormat('usdz')}>
					Apple AR / Vision Pro (.usdz)
				</button>
				<button type="button" class="btn" data-agent-action="dl-godot" onclick={() => downloadFormat('godot')}>
					Godot 4 Prefab (.tscn + .gd)
				</button>
				<button type="button" class="btn" data-agent-action="dl-unity" onclick={() => downloadFormat('unity')}>
					Unity Prefab (.glb + .cs)
				</button>
				<button type="button" class="btn" data-agent-action="dl-svelte" onclick={() => downloadFormat('svelte')}>
					Svelte 5 3D Hero (.svelte)
				</button>
				<button type="button" class="btn" data-agent-action="dl-react" onclick={() => downloadFormat('react')}>
					React / Next.js Hero (.tsx)
				</button>
				<button type="button" class="btn" data-agent-action="dl-blender" onclick={() => downloadFormat('blender')}>
					Blender 4.x Script (.blender.py)
				</button>
				<button type="button" class="btn" data-agent-action="dl-stl" onclick={() => downloadFormat('stl')}>
					3D Print (.stl)
				</button>
				<button type="button" class="btn" data-agent-action="dl-3mf" onclick={() => downloadFormat('3mf')}>
					Bambu / Prusa (.3mf)
				</button>
				<button type="button" class="btn" data-agent-action="dl-json" onclick={() => downloadFormat('json')}>
					Source (.clay.json)
				</button>
			</div>
		</div>
	</section>

	<section class="code-cards">
		<article class="code-card">
			<div class="card-top">
				<h2>Remix with Claude Code / Cursor / VS Code</h2>
				<button type="button" class="btn sm" onclick={() => copyText(agentPrompt, 'agent prompt')}>Copy Prompt</button>
			</div>
			<pre><code>{agentPrompt}</code></pre>
		</article>

		<article class="code-card">
			<div class="card-top">
				<h2>Embed Live on Any Webpage (<code>&lt;clayform-viewer&gt;</code>)</h2>
				<button type="button" class="btn sm" onclick={() => copyText(embedSnippet, 'embed snippet')}>Copy HTML</button>
			</div>
			<pre><code>{embedSnippet}</code></pre>
		</article>
	</section>

	<section class="parts-sec">
		<h2>Semantic Part Hierarchy ({data.template.parts.length} Addressable Parts)</h2>
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>Part ID</th>
						<th>Role</th>
						<th>Primitive</th>
						<th>Symmetry</th>
						<th>Engine Socket</th>
					</tr>
				</thead>
				<tbody>
					{#each data.template.parts as p (p.id)}
						<tr>
							<td><code>{p.id}</code></td>
							<td>{p.role}</td>
							<td>{p.shape}</td>
							<td>{p.mirror ? 'Mirrored (±X)' : 'Single'}</td>
							<td>{p.socket ? p.socket : '—'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	{#if data.related.length}
		<section class="related-sec">
			<h2>Related 3D Templates</h2>
			<div class="rel-grid">
				{#each data.related as r (r.id)}
					<a class="rel-card" href={`/templates/${r.id}`}>
						{#if r.thumb}
							<img src={r.thumb} alt={r.title} width="120" height="120" loading="lazy" />
						{/if}
						<strong>{r.title}</strong>
						<code>{r.id}</code>
					</a>
				{/each}
			</div>
		</section>
	{/if}
</main>

<style>
	.detail-wrap {
		max-width: 1080px;
		margin: 0 auto;
		padding: 28px 20px 72px;
	}
	.crumbs {
		display: flex;
		gap: 8px;
		font-size: 14px;
		color: #6b7280;
		margin-bottom: 20px;
	}
	.crumbs a {
		color: #1c3f94;
		text-decoration: none;
	}
	.notice {
		padding: 10px 14px;
		border-radius: 8px;
		background: #ecfdf5;
		border: 1px solid #a7f3d0;
		color: #065f46;
		font-size: 14px;
		margin-bottom: 18px;
	}
	.hero-grid {
		display: grid;
		grid-template-columns: minmax(260px, 380px) 1fr;
		gap: 32px;
		align-items: start;
	}
	@media (max-width: 800px) {
		.hero-grid {
			grid-template-columns: 1fr;
		}
	}
	.preview-box {
		border: 1px solid #e5e7eb;
		border-radius: 16px;
		background: #f9fafb;
		padding: 18px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}
	.preview-box img {
		width: 100%;
		height: auto;
		object-fit: contain;
	}
	.fallback-preview {
		height: 240px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: #4b5563;
		font-weight: 600;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 10px;
	}
	.tag {
		font-size: 12px;
		padding: 3px 9px;
		border-radius: 999px;
		background: #f3f4f6;
		color: #374151;
	}
	.info-box h1 {
		font-size: clamp(1.75rem, 2.6vw + 0.5rem, 2.5rem);
		margin: 0 0 10px;
		color: #111827;
	}
	.lead {
		font-size: 16px;
		line-height: 1.6;
		color: #4b5563;
		margin: 0 0 20px;
	}
	.specs {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 12px;
		padding: 14px;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		background: #f9fafb;
		margin: 0 0 22px;
	}
	.specs dt {
		font-size: 12px;
		color: #6b7280;
		margin-bottom: 3px;
	}
	.specs dd {
		margin: 0;
		font-size: 14px;
		font-weight: 600;
		color: #111827;
	}
	.info-box h2 {
		font-size: 16px;
		margin: 0 0 10px;
	}
	.dl-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
		gap: 8px;
	}
	.btn {
		min-height: 42px;
		padding: 8px 12px;
		border-radius: 9px;
		border: 1px solid #d1d5db;
		background: #ffffff;
		color: #111827;
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		text-decoration: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.btn.primary {
		background: #1c3f94;
		border-color: #1c3f94;
		color: #ffffff;
	}
	.btn.wide {
		width: 100%;
	}
	.btn.sm {
		min-height: 34px;
		padding: 4px 10px;
		font-size: 12px;
	}
	.code-cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 18px;
		margin-top: 36px;
	}
	.code-card {
		border: 1px solid #e5e7eb;
		border-radius: 14px;
		padding: 18px;
		background: #ffffff;
	}
	.card-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 10px;
	}
	.card-top h2 {
		font-size: 15px;
		margin: 0;
	}
	.code-card pre {
		margin: 0;
		padding: 12px;
		background: #f9fafb;
		border: 1px solid #e5e7eb;
		border-radius: 8px;
		font-size: 12.5px;
		overflow-x: auto;
		white-space: pre-wrap;
	}
	.parts-sec,
	.related-sec {
		margin-top: 40px;
	}
	.parts-sec h2,
	.related-sec h2 {
		font-size: 18px;
		margin: 0 0 14px;
	}
	.table-wrap {
		overflow-x: auto;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 14px;
	}
	th,
	td {
		text-align: left;
		padding: 10px 14px;
		border-bottom: 1px solid #e5e7eb;
	}
	th {
		background: #f9fafb;
		font-weight: 600;
		color: #374151;
	}
	.rel-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 12px;
	}
	.rel-card {
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		padding: 12px;
		background: #ffffff;
		text-decoration: none;
		color: #111827;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		text-align: center;
	}
	.rel-card img {
		width: 100px;
		height: 100px;
		object-fit: contain;
	}
	.rel-card code {
		font-size: 12px;
		color: #6b7280;
	}
</style>
