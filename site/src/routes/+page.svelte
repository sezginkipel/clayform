<script lang="ts">
	import { DEFAULT_DESCRIPTION, INSTALL, NPM, REPO, SITE_NAME, SITE_URL, VERSION } from '$lib/meta';

	let { data } = $props();
	type ClientTab = 'claude' | 'cursor' | 'vscode' | 'windsurf' | 'cli';
	let activeClient = $state<ClientTab>('claude');
	let copied = $state(false);
	let copiedPromptIdx = $state<number | null>(null);

	const CLIENT_SNIPPETS: Record<ClientTab, { label: string; cmd: string; hint: string }> = {
		claude: {
			label: 'Claude Code',
			cmd: INSTALL,
			hint: 'Adds all 30 Clayform MCP tools directly to Claude Code.'
		},
		cursor: {
			label: 'Cursor',
			cmd: 'npx -y @s1444/clayform init-agent --target cursor',
			hint: 'Writes .cursor/mcp.json + .cursor/rules/clayform.mdc automatically.'
		},
		vscode: {
			label: 'VS Code',
			cmd: 'npx -y @s1444/clayform init-agent --target vscode',
			hint: 'Writes .vscode/mcp.json for GitHub Copilot Agent Mode.'
		},
		windsurf: {
			label: 'Windsurf',
			cmd: 'npx -y @s1444/clayform init-agent --target windsurf',
			hint: 'Writes .windsurf/rules/clayform.md and MCP config.'
		},
		cli: {
			label: '10s CLI Demo',
			cmd: 'npx -y @s1444/clayform create "weathered cyberpunk robot with glass visor and chamfer" -o mech.glb',
			hint: 'Zero setup — builds a Khronos-valid GLB on CPU in seconds.'
		}
	};

	const STARTER_PROMPTS = [
		{
			title: 'Weathered Cyberpunk Mech',
			tag: 'Hard-Surface + Edge-Wear',
			prompt: 'weathered cyberpunk robot with glass visor and chamfer'
		},
		{
			title: 'Refractive Glass Potion',
			tag: 'IOR 1.52 + Clearcoat',
			prompt: 'cobalt glass potion bottle with studio lighting'
		},
		{
			title: 'Royal Knight + Fur & Cape',
			tag: '3D Fur + Collision Cloth',
			prompt: 'royal knight with velvet cape and fur'
		},
		{
			title: 'Forest Biome Tile',
			tag: 'Parametric Macro',
			prompt: 'forest biome tile with studio lighting'
		}
	];

	async function copy() {
		try {
			await navigator.clipboard.writeText(CLIENT_SNIPPETS[activeClient].cmd);
			copied = true;
			setTimeout(() => (copied = false), 1800);
		} catch {
			copied = false;
		}
	}

	async function copyPrompt(idx: number, text: string) {
		try {
			await navigator.clipboard.writeText(`Use Clayform quick_create to build: "${text}", then render a beauty preview and export a GLB.`);
			copiedPromptIdx = idx;
			setTimeout(() => (copiedPromptIdx = null), 1800);
		} catch {
			copiedPromptIdx = null;
		}
	}

	const pageTitle = 'Clayform — Headless 3D Workshop & MCP Server for AI Agents, Games & Web';
	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'WebSite',
				'@id': `${SITE_URL}/#website`,
				name: SITE_NAME,
				url: SITE_URL,
				description: DEFAULT_DESCRIPTION,
				inLanguage: 'en'
			},
			{
				'@type': 'SoftwareApplication',
				'@id': `${SITE_URL}/#software`,
				name: SITE_NAME,
				applicationCategory: 'DeveloperApplication',
				applicationSubCategory: '3D Modeling & Animation MCP Server',
				operatingSystem: 'Windows, macOS, Linux (Node.js >= 20)',
				softwareVersion: VERSION,
				license: 'https://www.apache.org/licenses/LICENSE-2.0',
				url: SITE_URL,
				downloadUrl: NPM,
				codeRepository: REPO,
				image: `${SITE_URL}/og-card.png`,
				description: DEFAULT_DESCRIPTION,
				offers: {
					'@type': 'Offer',
					price: '0',
					priceCurrency: 'USD'
				},
				featureList: [
					'One-shot deterministic Prompt-to-3D (quick_create MCP tool & clayform create CLI) at $0 API cost',
					'Hyper-realistic glTF 2.0 PBR: refractive glass transmission, IOR, volume absorption, clearcoat, sheen, iridescence & SDF curvature weathering',
					'Clean quad-dominant retopology (exportQuadObj), Conformal LSCM UV unwrapping, PNG decals & High-to-Low normal/ORM baking',
					'Smooth heat-diffusion multi-bone skinning, pole-target & 3D FABRIK IK, external .bvh MoCap & Mixamo .glb animation retargeting',
					'Procedural 3D hair/fur/grass cards, SDF body-collision cloth, 3D Catmull-Rom curve arrays, surface shrinkwrap & 45-deg CAD chamfers',
					'Zero-GPU core (@s1444/clayform & /browser) + optional @s1444/clayform/studio GPU Three.js physical rendering tier',
					'Playable Godot 4 (.tscn + .gd) & Unity (Controller.cs) prefabs, instanced multi-node scene graphs, and Svelte/Threlte/React/R3F web heroes'
				],
				potentialAction: {
					'@type': 'ViewAction',
					name: 'Open Clayform 3D Browser Studio',
					target: `${SITE_URL}/play`
				}
			}
		]
	});

	const edit = `// new_scene { "name": "Goblin", "template": "biped" }, then one edit:
[
  { "op": "set_palette", "set": { "skin": "#7fb04a", "shirt": "#6b4a2b", "pants": "#3d3322" } },
  { "op": "update_part", "id": "hair", "set": { "hidden": true } },
  { "op": "add_part", "part": {
      "id": "ear", "role": "ear", "shape": { "type": "cone", "height": 0.16, "radius": 0.045 },
      "attach": { "to": "head", "side": "left", "offset": [0, 0.2], "align": true, "embed": 0.2 },
      "rotation": [0, 0, -25], "mirror": true, "material": { "color": "skin" } } }
]`;
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={DEFAULT_DESCRIPTION} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={DEFAULT_DESCRIPTION} />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={DEFAULT_DESCRIPTION} />
	{@html `<script type="application/ld+json">${jsonLd}</script>`}
</svelte:head>

<main id="main">
	<section class="lead">
		<p class="eyebrow">Open source · v{VERSION} · 30 MCP Tools · Zero-GPU Core + Optional Physical GPU Studio · Apache-2.0</p>
		<h1>Headless 3D modeling, retopology and animation — built for AI agents, games and the web.</h1>
		<p class="sub">
			No Blender, no GPU server, no API fees. Author semantic 3D scenes with refractive glass, clearcoat, SDF curvature weathering, fur cards,
			and collision cloth. Quad-retopologize and bake normal maps, retarget <code>.bvh</code> &amp; Mixamo <code>.glb</code> animations, and export
			Khronos-valid glTF, playable Godot/Unity prefabs, or Svelte, Threlte, React &amp; R3F components.
		</p>

		<div class="client-tabs" role="tablist" aria-label="Install method">
			{#each (Object.keys(CLIENT_SNIPPETS) as ClientTab[]) as key (key)}
				<button
					type="button"
					role="tab"
					aria-selected={activeClient === key}
					class:active={activeClient === key}
					onclick={() => {
						activeClient = key;
						copied = false;
					}}
				>
					{CLIENT_SNIPPETS[key].label}
				</button>
			{/each}
		</div>
		<div class="install">
			<code aria-label="Install command">{CLIENT_SNIPPETS[activeClient].cmd}</code>
			<button type="button" data-agent-action="copy-install" onclick={copy}>{copied ? 'Copied' : 'Copy'}</button>
		</div>
		<p class="install-hint">{CLIENT_SNIPPETS[activeClient].hint}</p>

		<div class="cta-row">
			<a class="cta-primary" href="/play" data-agent-action="open-playground">Try Live 3D Studio (No Install) →</a>
			<a class="cta-secondary" href="/docs/realism">Physical PBR &amp; Retopo Guide</a>
			<a class="cta-secondary" href="/benchmark">10/10 Blender Parity</a>
		</div>
	</section>

	{#if data.shots.realism}
		<section class="realism-strip" aria-labelledby="realism-title">
			<div class="strip-head">
				<h2 id="realism-title">One-shot Prompt-to-3D + Physical PBR</h2>
				<a href="/play">Generate your own in /play →</a>
			</div>
			<img
				src={data.shots.realism}
				alt="Four real Clayform beauty renders: cobalt glass potion with IOR and clearcoat, weathered cyberpunk robot with CAD chamfer, royal knight with 3D fur cards and velvet cape, and forest biome tile macro"
				width="1368"
				height="404"
			/>
			<div class="prompt-grid">
				{#each STARTER_PROMPTS as item, idx (item.title)}
					<article class="prompt-card">
						<span class="prompt-tag">{item.tag}</span>
						<h3>{item.title}</h3>
						<p class="prompt-text">"{item.prompt}"</p>
						<div class="prompt-actions">
							<a href={`/play?prompt=${encodeURIComponent(item.prompt)}`} data-agent-action="launch-prompt">Open in 3D →</a>
							<button type="button" onclick={() => copyPrompt(idx, item.prompt)}>
								{copiedPromptIdx === idx ? 'Copied MCP prompt' : 'Copy MCP prompt'}
							</button>
						</div>
					</article>
				{/each}
			</div>
		</section>
	{/if}

	<section class="sheet" aria-labelledby="sheet-title">
		<h2 id="sheet-title" class="visually-hidden">The templates</h2>
		<ul>
			{#each data.templates as t (t.id)}
				<li>
					<a href={`/docs/templates#${t.anchor}`} title={t.title}>
						<img src={t.src} alt={`${t.title}, rendered by Clayform`} width="256" height="256" loading="lazy" />
						<span>{t.id}</span>
					</a>
				</li>
			{/each}
		</ul>
		<p class="caption">
			{data.templates.length} templates, each passing every critic, all drawn by Clayform's own renderer. Agents start from the closest
			one and edit it — or <a href="/play">try all 47 templates live in the browser 3D Playground</a>.
		</p>
	</section>

	<section class="flow" aria-labelledby="flow-title">
		<h2 id="flow-title">One edit, four looks at it</h2>
		<ol>
			<li class="step">
				<div class="step-head"><span class="n">1</span><h3>The agent edits the scene</h3></div>
				<p>Parts attach to each other by side, so nothing floats. Mirrored parts make their own twin.</p>
				<pre><code>{edit}</code></pre>
			</li>
			<li class="step">
				<div class="step-head"><span class="n">2</span><h3>It looks, and it knows which part is which</h3></div>
				<p><code>render</code> returns the shaded model; <code>mode: "parts"</code> paints every part its own colour with a legend.</p>
				<div class="pair">
					<img src={data.shots.goblin} alt="The goblin, shaded, front and three-quarter views" loading="lazy" />
					<img src={data.shots.parts} alt="The goblin with each part in its own colour" loading="lazy" />
				</div>
			</li>
			<li class="step">
				<div class="step-head"><span class="n">3</span><h3>It animates by intent</h3></div>
				<p>
					<code>walk</code> finds the legs, plants the feet and swings the arms. The ears follow through on a spring. The export carries
					the walking speed so the feet stay put in your engine.
				</p>
				<img src={data.shots.walk} alt="Six frames of the goblin walking" loading="lazy" />
			</li>
			<li class="step">
				<div class="step-head"><span class="n">4</span><h3>It exports for the game</h3></div>
				<p>
					glTF with materials, a skin and every clip, reduced to a triangle budget, with LODs, convex colliders named for your engine,
					and a baked texture atlas if your engine ignores vertex colours. The Khronos validator checks every kind of export in the
					test suite.
				</p>
			</li>
		</ol>
	</section>

	<section class="actions" aria-labelledby="actions-title">
		<h2 id="actions-title">Game actions from roles</h2>
		<p>
			<code>attack</code>, <code>jump</code>, <code>sit</code>, <code>turn</code> and <code>die</code> work on any model with legs, arms or a
			head, because they are built from what each part is, not from keyframes.
		</p>
		<img src={data.shots.actions} alt="Film strips of the biped attacking, jumping, sitting, turning and falling over" loading="lazy" />
	</section>

	{#if data.showcase.length}
		<section class="made" aria-labelledby="made-title">
			<h2 id="made-title">Made with it</h2>
			{#each data.showcase as e (e.slug)}
				<a class="made-shot" href="/showcase">
					<img src={e.image} alt={e.imageAlt} loading="lazy" />
				</a>
				<p>
					<strong>{e.name}</strong>: {e.clayform}
					<a href="/showcase">See the showcase</a>
				</p>
			{/each}
		</section>
	{/if}

	<section class="more" aria-labelledby="more-title">
		<h2 id="more-title">Full Blender-grade production depth — zero-GPU core, optional GPU physical studio</h2>
		<dl>
			<div>
				<dt><a href="/docs/realism#1-physical-gltf-pbr-materials-khr_materials_">Hyper-Real Physical PBR</a></dt>
				<dd>Refractive <code>transmission</code>, <code>ior</code>, Beer-Lambert <code>volume</code>, <code>clearcoat</code>, <code>sheen</code>, <code>iridescence</code>, and 21 surface presets (<code>glass</code>, <code>car_paint</code>, <code>velvet</code>, …).</dd>
			</div>
			<div>
				<dt><a href="/docs/realism#3-clean-quad-dominant-retopology--high-to-low-poly-normal-baking">Quad Retopo &amp; Normal Bake</a></dt>
				<dd><code>retopo_scene</code> relaxes quad-dominant edge loops (<code>exportQuadObj</code>) and bakes High-to-Low tangent-space normal, AO, and ORM maps.</dd>
			</div>
			<div>
				<dt><a href="/docs/realism#4-conformal-lscm-uvs--projected-png-decals">Conformal UVs &amp; PNG Decals</a></dt>
				<dd>Harmonic LSCM seam unwrapping (<code>uvMode: "conformal"</code>) for low-stretch curved surfaces plus bilinear RGBA <code>decals</code> projection.</dd>
			</div>
			<div>
				<dt><a href="/docs/realism#6-external-bvh-mocap--mixamo-glb-animation-retargeting">BVH &amp; Mixamo Retargeting</a></dt>
				<dd>Import external <code>.bvh</code> MoCap or Mixamo/Quaternius <code>.glb</code> animations with automatic T-pose alignment and anti-foot-slide stride scaling.</dd>
			</div>
			<div>
				<dt><a href="/docs/realism#2-procedural-sdf-curvature-edge-wear-cavity-dirt--hard-surface-cad">Curvature Weathering &amp; CAD</a></dt>
				<dd>Analytic SDF Laplacian curvature edge-wear, cavity dirt &amp; moss, 45° <code>chamfer</code> Booleans, <code>panel_line</code> sculpts, and per-part <code>creaseAngle</code>.</dd>
			</div>
			<div>
				<dt><a href="/docs/realism#5-curve-arrays-repeatpath-surface-shrinkwrap-wrap-fur-cards--collision-cloth">Fur, Cloth, Splines &amp; Wrap</a></dt>
				<dd>3D skinned hair/fur/grass cards, SDF body-collision cloth drape, 3D Catmull-Rom <code>repeat.path</code> splines, and <code>wrap</code> surface shrinkwrap.</dd>
			</div>
			<div>
				<dt><a href="/docs/realism#7-optional-gpu-hyper-realistic-studio-s1444clayformstudio">Optional GPU Studio Tier</a></dt>
				<dd><code>@s1444/clayform/studio</code> upgrades Three.js / R3F / Threlte to refractive <code>MeshPhysicalMaterial</code>, 2048px soft shadows, and <code>KHR_lights_punctual</code>.</dd>
			</div>
			<div>
				<dt><a href="/docs/web">Web Heroes &amp; SVG → 3D</a></dt>
				<dd>Export interactive Svelte 5, Threlte, React, R3F, or HTML 3D components and extrude 2D <code>&lt;svg&gt;</code> logos with automatic hole carving.</dd>
			</div>
			<div>
				<dt><a href="/docs/godot">Playable Prefabs &amp; 2.5D Sprites</a></dt>
				<dd>Godot 4 (<code>.tscn</code> + <code>.gd</code>) &amp; Unity (<code>Controller.cs</code>) prefabs, instanced multi-node layout GLBs, 8-dir sprite sheets, and Voronoi fracture.</dd>
			</div>
		</dl>
		<p class="source">
			Read the <a href="/docs">documentation</a> or the <a href={REPO} target="_blank" rel="noopener noreferrer">source on GitHub</a>.
		</p>
	</section>
</main>

<style>
	main {
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 var(--s5);
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.lead {
		padding: var(--s9) 0 var(--s7);
		max-width: 880px;
	}
	.eyebrow {
		margin: 0 0 var(--s4);
		font-size: 14px;
		color: var(--ink-3);
	}
	h1 {
		margin: 0;
		font-size: clamp(34px, 5.2vw, 58px);
		line-height: 1.06;
		letter-spacing: -0.025em;
		font-weight: 700;
	}
	.sub {
		margin: var(--s5) 0 0;
		font-size: 19px;
		line-height: 1.55;
		color: var(--ink-2);
		max-width: 64ch;
	}
	.install {
		margin-top: var(--s6);
		display: flex;
		align-items: stretch;
		max-width: 760px;
		border: 1px solid var(--ink);
		border-radius: var(--radius);
		overflow: hidden;
	}
	.install code {
		flex: 1;
		min-width: 0;
		padding: var(--s3) var(--s4);
		font-size: 15px;
		overflow-x: auto;
		white-space: nowrap;
		background: var(--paper);
		display: flex;
		align-items: center;
	}
	.install button {
		font: inherit;
		font-size: 15px;
		font-weight: 600;
		border: 0;
		border-left: 1px solid var(--ink);
		background: var(--blue);
		color: #fff;
		padding: 0 var(--s5);
		min-height: 48px;
		cursor: pointer;
		white-space: nowrap;
	}
	.install button:hover {
		background: #15317a;
	}
	.then {
		margin: var(--s4) 0 0;
		color: var(--ink-2);
		font-size: 15px;
	}
	.then em {
		font-style: normal;
		color: var(--ink);
	}
	.then a {
		margin-left: var(--s2);
		font-weight: 600;
	}

	/* the contact sheet: renders edge to edge, no card chrome */
	.sheet ul {
		list-style: none;
		margin: 0 calc(-1 * var(--s5));
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
		gap: 1px;
		background: var(--line);
		border-block: 1px solid var(--line);
	}
	.sheet li a {
		display: block;
		position: relative;
		background: #f3f3f1;
		text-decoration: none;
		border-radius: 0;
	}
	.sheet img {
		display: block;
		width: 100%;
		aspect-ratio: 1;
	}
	.sheet li span {
		position: absolute;
		left: 6px;
		bottom: 4px;
		font-family: var(--mono);
		font-size: 11px;
		color: var(--ink-3);
	}
	.sheet li a:hover {
		background: var(--blue-wash);
	}
	.sheet li a:hover span {
		color: var(--ink);
	}
	.caption {
		margin: var(--s3) 0 0;
		font-size: 14px;
		color: var(--ink-3);
	}

	section h2 {
		font-size: 28px;
		letter-spacing: -0.015em;
		line-height: 1.2;
		margin: 0 0 var(--s5);
	}
	.flow {
		padding-top: var(--s9);
	}
	.flow ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s7);
	}
	.step {
		min-width: 0;
		border-left: 2px solid var(--line);
		padding-left: var(--s5);
	}
	.step-head {
		display: flex;
		align-items: baseline;
		gap: var(--s3);
	}
	.n {
		font-family: var(--mono);
		font-size: 13px;
		color: #fff;
		background: var(--blue);
		width: 24px;
		height: 24px;
		border-radius: 50%;
		display: inline-grid;
		place-items: center;
		margin-left: calc(-1 * var(--s5) - 13px);
		flex: none;
	}
	.step h3 {
		margin: 0;
		font-size: 20px;
		line-height: 1.3;
	}
	.step p {
		margin: var(--s2) 0 var(--s4);
		color: var(--ink-2);
		max-width: 70ch;
	}
	.step pre {
		margin: 0;
		max-width: 100%;
		background: var(--wash);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: var(--s4);
		overflow-x: auto;
		font-size: 13px;
		line-height: 1.55;
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
		gap: var(--s3);
	}
	.pair > * {
		min-width: 0;
		width: 100%;
	}
	.flow img,
	.actions img {
		border: 1px solid var(--line);
		border-radius: var(--radius);
		display: block;
	}
	.actions,
	.made,
	.more {
		padding-top: var(--s9);
	}
	.made-shot {
		display: block;
		border-radius: var(--radius);
	}
	.made-shot:hover {
		background: none;
	}
	.made img {
		display: block;
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	.made p {
		color: var(--ink-2);
		max-width: 70ch;
		margin: var(--s4) 0 0;
	}
	.made strong {
		color: var(--ink);
	}
	.made p a {
		margin-left: var(--s2);
		font-weight: 600;
	}
	.actions p {
		color: var(--ink-2);
		max-width: 70ch;
		margin: 0 0 var(--s5);
	}
	.more dl {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
		gap: 0 var(--s7);
	}
	.more dl div {
		min-width: 0;
		padding: var(--s4) 0;
		border-top: 1px solid var(--line);
	}
	.more dt {
		font-weight: 600;
		font-size: 17px;
	}
	.more dd {
		margin: var(--s1) 0 0;
		color: var(--ink-2);
	}
	.source {
		margin-top: var(--s6);
		color: var(--ink-2);
	}
	.client-tabs {
		margin-top: var(--s6);
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.client-tabs button {
		font: inherit;
		font-size: 13px;
		font-weight: 600;
		padding: 6px 12px;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		background: var(--paper);
		color: var(--ink-2);
		cursor: pointer;
	}
	.client-tabs button.active {
		background: var(--ink);
		border-color: var(--ink);
		color: #fff;
	}
	.install {
		margin-top: 8px;
	}
	.install-hint {
		margin: 8px 0 0;
		font-size: 13px;
		color: var(--ink-3);
	}
	.cta-row {
		margin-top: var(--s5);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	.cta-primary {
		display: inline-flex;
		align-items: center;
		padding: 10px 18px;
		border-radius: var(--radius);
		background: var(--blue);
		color: #fff;
		font-weight: 600;
		font-size: 15px;
		text-decoration: none;
	}
	.cta-primary:hover {
		background: #15317a;
	}
	.cta-secondary {
		display: inline-flex;
		align-items: center;
		padding: 9px 14px;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		color: var(--ink);
		background: #fff;
		font-size: 14px;
		font-weight: 500;
		text-decoration: none;
	}
	.cta-secondary:hover {
		border-color: var(--ink);
	}
	.realism-strip {
		padding: var(--s6) 0 var(--s7);
		border-top: 1px solid var(--rule);
	}
	.strip-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: var(--s4);
	}
	.strip-head h2 {
		margin: 0;
		font-size: 24px;
	}
	.strip-head a {
		font-weight: 600;
		font-size: 14px;
		color: var(--blue);
		text-decoration: none;
	}
	.realism-strip img {
		width: 100%;
		height: auto;
		display: block;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		background: var(--paper);
	}
	.prompt-grid {
		margin-top: var(--s5);
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: var(--s4);
	}
	.prompt-card {
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		padding: var(--s4);
		background: #fff;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.prompt-tag {
		font-size: 12px;
		font-weight: 600;
		color: var(--blue);
	}
	.prompt-card h3 {
		margin: 0;
		font-size: 16px;
		color: var(--ink);
	}
	.prompt-text {
		margin: 0;
		font-size: 13px;
		color: var(--ink-2);
		line-height: 1.45;
		flex: 1;
	}
	.prompt-actions {
		margin-top: 8px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		flex-wrap: wrap;
	}
	.prompt-actions a {
		font-size: 13px;
		font-weight: 600;
		color: var(--blue);
		text-decoration: none;
	}
	.prompt-actions button {
		font: inherit;
		font-size: 12px;
		padding: 5px 9px;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		background: var(--paper);
		color: var(--ink);
		cursor: pointer;
	}
	.prompt-actions button:hover {
		border-color: var(--ink);
	}
	@media (max-width: 640px) {
		main {
			padding: 0 var(--s4);
		}
		.lead {
			padding: var(--s6) 0 var(--s6);
		}
		.sub {
			font-size: 17px;
		}
		.sheet ul {
			margin: 0 calc(-1 * var(--s4));
			grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
		}
		.install {
			flex-direction: column;
		}
		.install code {
			white-space: normal;
			overflow-wrap: anywhere;
			line-height: 1.5;
		}
		.install button {
			border-left: 0;
			border-top: 1px solid var(--ink);
		}
		.flow,
		.actions,
		.made,
		.more {
			padding-top: var(--s7);
		}
		section h2 {
			font-size: 24px;
		}
		.step {
			margin-left: 12px;
			padding-left: var(--s4);
		}
		.n {
			margin-left: calc(-1 * var(--s4) - 13px);
		}
		.step h3 {
			font-size: 18px;
		}
		.step pre {
			padding: var(--s3);
			font-size: 12px;
		}
	}
</style>
