<script lang="ts">
	import { DEFAULT_DESCRIPTION, INSTALL, NPM, REPO, SITE_NAME, SITE_URL, VERSION } from '$lib/meta';

	let { data } = $props();
	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(INSTALL);
			copied = true;
			setTimeout(() => (copied = false), 1800);
		} catch {
			copied = false;
		}
	}

	const pageTitle = 'Clayform — a 3D workshop for AI agents';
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
					'Model, sculpt, rig and animate 3D assets from declarative JSON parts',
					'Browser SDK (@s1444/clayform/browser) + Svelte 5 / React / HTML 3D hero component export',
					'2D SVG logo & icon to beveled 3D extrusion with automatic hole carving',
					'8-direction 2.5D isometric sprite sheet + 2D normal map + Godot 4 SpriteFrames baker',
					'3D Voronoi fracture & damage states + static mesh auto-rigging',
					'47 verified starter templates, 5 parametric macros, and 28 modular parts'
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
		<p class="eyebrow">Open source · Node + Browser SDK &amp; MCP server · Apache-2.0</p>
		<h1>Let your agent model, rig and animate in 3D — for games and the web.</h1>
		<p class="sub">
			The agent writes a scene in named parts, inspects renders and self-healing critics, and exports rigged glTF for Godot, Unity &amp;
			Unreal, 8-direction 2.5D sprite sheets, or interactive Svelte &amp; React 3D hero components. No Blender, no GPU.
		</p>
		<div class="install">
			<code aria-label="Install command">{INSTALL}</code>
			<button type="button" data-agent-action="copy-install" onclick={copy}>{copied ? 'Copied' : 'Copy the command'}</button>
		</div>
		<p class="then">
			Then ask for something: <em>"Make a goblin from the biped template, green skin, pointy ears, with a walk cycle."</em>
			<a href="/play" data-agent-action="open-playground">Open 3D Studio →</a>
			<a href="/benchmark">Benchmarks</a>
			<a href="/docs/getting-started">Getting started</a>
		</p>
	</section>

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
		<h2 id="more-title">Built for game devs, AI modelers, and web builders</h2>
		<dl>
			<div>
				<dt><a href="/play">Browser SDF Studio</a></dt>
				<dd>Real-time <code>@s1444/clayform/browser</code> SDF meshing, IK clips, SVG-to-3D extrusion, and Voronoi fracture right in the browser.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools#export_web">Web Hero Components</a></dt>
				<dd>Export interactive Svelte 5, React (<code>.tsx</code>), or Custom Element 3D heroes with <code>cursor-follow</code>, <code>scroll-rotate</code>, and <code>exploded</code> presets.</dd>
			</div>
			<div>
				<dt><a href="/docs/cli-and-library">SVG → 3D Extrude</a></dt>
				<dd>Turn any 2D brand <code>&lt;svg&gt;</code> icon or logo into a beveled, rounded 3D asset with automatic interior hole carving.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools#bake_spritesheet">2.5D Sprite + Normal Baker</a></dt>
				<dd>Bake 8-direction isometric or pixel-art sprite sheets, 2D lighting normal maps (<code>_n.png</code>), and Godot 4 <code>.tres</code> resources on CPU.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools#fracture_scene">Voronoi Fracture &amp; Damage</a></dt>
				<dd>Generate <code>intact</code>, <code>damaged</code>, and sealed 3D Voronoi <code>destroyed</code> debris chunks with engine convex colliders.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools#list_macros">Smart Parametric Macros</a></dt>
				<dd><code>building</code>, <code>vehicle</code>, <code>foliage</code>, <code>weapon</code>, and <code>modular_wall</code> builders cut agent token usage by ~70%.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools#rig_imported_mesh">Static Mesh Auto-Rig</a></dt>
				<dd>Bind any static <code>.glb</code> or <code>.obj</code> mesh onto a humanoid, quadruped, or vehicle rig with <code>SOCKET_hand</code> and clips.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools#sync_engine">Live Engine Sync + GridSnap</a></dt>
				<dd>Live-sync validated <code>.glb</code> + sidecars into Godot 4, Unity &amp; Unreal, with <code>gridSnap</code> critics for modular tilemaps.</dd>
			</div>
			<div>
				<dt><a href="/benchmark">Verified Benchmarks</a></dt>
				<dd>47 templates, 28 modular parts, self-healing <code>auto_fix</code> critics, and <code>clayform init-agent</code> for Cursor &amp; Claude Code.</dd>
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
