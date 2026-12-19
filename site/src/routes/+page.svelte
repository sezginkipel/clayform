<script lang="ts">
	import { DEFAULT_DESCRIPTION, INSTALL, NPM, REPO, SITE_NAME, SITE_URL, VERSION } from '$lib/meta';

	let { data } = $props();
	type ClientTab = 'claude' | 'cursor' | 'vscode' | 'windsurf' | 'autodetect' | 'starter';
	let activeClient = $state<ClientTab>('claude');
	let copied = $state(false);
	let copiedRecipeIdx = $state<number | null>(null);

	const CLIENT_SNIPPETS: Record<ClientTab, { label: string; cmd: string; hint: string }> = {
		claude: {
			label: 'Claude Code',
			cmd: INSTALL,
			hint: 'Connects all 50 Clayform MCP tools to Claude Code — zero Blender install, zero API keys.'
		},
		cursor: {
			label: 'Cursor',
			cmd: 'npx -y @s1444/clayform init-agent --target cursor',
			hint: 'Auto-detects your repo (Godot, Unity, SvelteKit, Next.js, R3F) and writes .cursor/mcp.json + .cursor/rules/clayform.mdc.'
		},
		vscode: {
			label: 'VS Code',
			cmd: 'npx -y @s1444/clayform init-agent --target vscode',
			hint: 'Writes .vscode/mcp.json for GitHub Copilot Agent Mode.'
		},
		windsurf: {
			label: 'Windsurf',
			cmd: 'npx -y @s1444/clayform init-agent --target windsurf',
			hint: 'Writes .windsurf/rules/clayform.md and MCP config tailored to your stack.'
		},
		autodetect: {
			label: 'All IDEs (Auto-Detect)',
			cmd: 'npx -y @s1444/clayform init-agent',
			hint: 'Scans package.json / project.godot / Assets/ and configures Claude, Cursor, VS Code & Windsurf in one command.'
		},
		starter: {
			label: 'New 3D App',
			cmd: 'npx -y @s1444/clayform init-project --stack godot -o ./my-game',
			hint: 'Scaffolds a ready-to-run godot, unity, r3f, or sveltekit 3D project with MCP pre-wired.'
		}
	};

	const AGENT_WORKFLOWS = [
		{
			audience: 'Game Dev · 1-Call Autopilot + Audio SFX',
			title: 'Equipped Character Prefab + Frame-Synced .wav SFX',
			prompt:
				'Run Clayform autopilot_asset for a medieval knight targeting godot with equip: ["iron_helm", "knight_sword", "kite_shield"], mix_locomotion_attack: true, and include_sfx: true.',
			outputs: 'knight.glb · knight.tscn · knight.gd · sfx/*.wav · knight_audio_cues.gd · proof.png',
			playHref: '/play?template=knight'
		},
		{
			audience: 'Game Dev · Godot 4 & Level Design',
			title: 'Connected 3D Modular Dungeon + Walkable NavMesh',
			prompt:
				'Use Clayform build_dungeon with theme: "crypt" and rooms: 6 to generate a connected 3D dungeon with carved doorway arches, point lights, walkable NavMesh, and Godot 4 .tscn.',
			outputs: 'dungeon.glb · dungeon_navmesh.glb · dungeon.tscn (NavigationRegion3D) · dungeon.html',
			playHref: '/tools/dungeon-generator'
		},
		{
			audience: 'Game Dev · 1-Call Content Scaling',
			title: '4 Enemy or Loot Rarity Tiers in 1 Draw Call',
			prompt:
				'Use Clayform generate_variants on chest with themes common, frost, ember, and arcane and shared_atlas: 1024 so all 4 tiers batch in one draw call with variants.json.',
			outputs: '4 × .glb · atlas.png (shared PBR atlas) · variants.json · variants_sheet.png',
			playHref: '/play?template=chest'
		},
		{
			audience: 'Game Dev · 2D / 2.5D Isometric',
			title: '8-Direction Pixel-Art Sprite Sheet + Normal Map',
			prompt:
				'Load dragon in Clayform and run bake_spritesheet with directions: 8, pixel_art: true, and normal_map: true for Godot 4 dynamic 2D lighting.',
			outputs: 'spritesheet.png · spritesheet_n.png · spritesheet.json · spritesheet.tres',
			playHref: '/play?template=dragon'
		},
		{
			audience: '3D Web & Apple AR · SvelteKit, Next.js, R3F & Vision Pro',
			title: '2D SVG Logo → Interactive 3D Web Hero + Apple AR .usdz',
			prompt:
				'Extrude our brand SVG logo into a beveled 3D mesh with Clayform import_svg, export a Svelte 5 (or Next.js) hero with cursor-follow, and export a 64-byte aligned .usdz for iOS Quick Look.',
			outputs: 'BrandHero.svelte / .tsx (<80 KB) · brand_logo.usdz · brand_logo.blender.py',
			playHref: '/play?prompt=gold%20lightning%203D%20SaaS%20icon'
		},
		{
			audience: '3D Web · Product & SaaS Storytelling',
			title: 'Scroll-Story 3D Model + Part-Anchored Hotspots',
			prompt:
				'Build a robot mascot in Clayform and call export_web with interaction: "scroll-story" and hotspots anchored to head and torso — no manual 3D coordinates.',
			outputs: 'RobotHero.tsx / .svelte with 360° scroll keyframes + projected HTML callout pins',
			playHref: '/play?template=robot'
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

	async function copyRecipe(idx: number, text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copiedRecipeIdx = idx;
			setTimeout(() => (copiedRecipeIdx = null), 1800);
		} catch {
			copiedRecipeIdx = null;
		}
	}

	const pageTitle = 'Clayform — The 3D Engine & MCP Server Built for AI Coding Agents, Game Devs & 3D Websites';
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
				applicationSubCategory: 'Agent-Native 3D Modeling, Game Asset & Web 3D MCP Server',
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
					'Agent-native semantic 3D scene format (attach.to + side), color-coded Part-ID visual feedback (mode: "parts"), and 9 self-healing critics (auto_fix)',
					'Automatic repository context detection (scan_project & init-agent) for Godot 4, Unity, Unreal, SvelteKit, Threlte, Next.js, React Three Fiber, and Astro',
					'Playable Godot 4 (.tscn + .gd) & Unity (Controller.cs) prefabs with planted walk-speed calibration, equipment SOCKET_* nodes, and engine collision hulls',
					'One-call multi-tier variant generator (generate_variants) with variants.json loot/enemy tables and 1-draw-call shared PBR texture atlases',
					'Interactive 3D Website Hero exporter (export_web) for Svelte 5, Threlte, React/Next.js, R3F & HTML with cursor-follow, scroll-story keyframes, part-anchored HTML hotspots, and 2D SVG-to-3D extrusion',
					'8-direction 2.5D pixel-art sprite sheet + 2D normal map baker, Voronoi destruction states, quad retopology, and .bvh / Mixamo animation retargeting'
				],
				potentialAction: {
					'@type': 'ViewAction',
					name: 'Open Clayform Interactive 3D Studio',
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
		<p class="eyebrow">Open source · v{VERSION} · 50 MCP Tools · Autopilot · Modular Dungeons &amp; Worlds · Mesh Doctor · USDZ &amp; WAV SFX</p>
		<h1>Your AI coding agent can now build, rig, animate, and ship 3D — straight into your game or website.</h1>
		<p class="sub">
			AI agents fail at 3D when forced to write blind Blender Python scripts or raw vertex math. Clayform gives your agent
			<strong>semantic surface anchors</strong>, <strong>color-coded part vision</strong>, <strong>declarative Geometry Nodes</strong>,
			<strong>walkable NavMesh worlds</strong>, and <strong>9 self-healing critics</strong> — shipping playable
			<strong>Godot 4 &amp; Unity prefabs</strong>, <code>.stl/.3mf</code> prints, or interactive <strong>Svelte, Next.js &amp; R3F 3D web heroes</strong>.
		</p>

		<div class="client-tabs" role="tablist" aria-label="Connect Clayform to your AI coding agent">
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
			<a class="cta-secondary" href="/tools">Free Browser 3D Tools</a>
			<a class="cta-secondary" href="/templates">53 Free 3D Models</a>
			<a class="cta-secondary" href="/benchmark">~78% Token Savings Benchmark</a>
		</div>
	</section>

	{#if data.shots.workflows}
		<section class="pillars-section" aria-labelledby="pillars-title">
			<div class="strip-head">
				<h2 id="pillars-title">Built for how developers actually work with AI agents</h2>
				<a href="/play">Test every tool in the browser →</a>
			</div>
			<img
				class="workflow-banner"
				src={data.shots.workflows}
				alt="Clayform 4-step agent workflow: 1. Color-coded Part-ID agent vision with 9 self-healing critics, 2. Playable rigged Godot and Unity character prefabs with sockets, 3. One-call multi-tier loot variants with shared atlas, and 4. Interactive 3D SaaS web hero icons"
				width="1400"
				height="438"
			/>

			<div class="pillars-grid">
				<article class="pillar-card">
					<span class="pillar-kicker">1 · For AI Coding Agents</span>
					<h3>Closed-loop spatial vision — zero floating parts</h3>
					<p>
						Instead of guessing raw <code>[x, y, z]</code> coordinates, agents attach parts by surface side
						(<code>attach: &#123; to: "head", side: "top" &#125;</code>), inspect color-coded part IDs via
						<code>render(&#123; mode: "parts" &#125;)</code>, and fix overlap, contrast, or budget issues automatically with
						<code>auto_fix</code> — using <strong>~78% fewer tokens</strong> than Blender <code>bpy</code>.
					</p>
					<ul class="pillar-list">
						<li><code>scan_project</code> auto-detects your repo stack &amp; output path</li>
						<li>9 geometric, motion &amp; readability critics with atomic undo</li>
						<li>100% deterministic CPU output — runs in CI, headless, or browser</li>
					</ul>
				</article>

				<article class="pillar-card">
					<span class="pillar-kicker">2 · For Game Developers</span>
					<h3>Prompt in your IDE → playable asset in Godot, Unity or 2.5D</h3>
					<p>
						Skip the export-import headache. Your agent generates rigged characters, enemies, props, and modular tiles that drop straight
						into your game loop with controllers, colliders, and animation clips already wired.
					</p>
					<ul class="pillar-list">
						<li><code>export_prefab</code>: Godot 4 <code>.tscn</code> + <code>.gd</code> &amp; Unity <code>Controller.cs</code> (zero foot sliding)</li>
						<li><code>generate_variants</code>: 4–8 rarity/enemy tiers + <code>variants.json</code> + 1-draw-call shared atlas</li>
						<li><code>bake_spritesheet</code> (8-dir 2.5D + normal map + <code>.tres</code>), <code>fracture_scene</code> &amp; <code>.bvh</code>/Mixamo retargeting</li>
					</ul>
				</article>

				<article class="pillar-card">
					<span class="pillar-kicker">3 · For 3D Website Builders</span>
					<h3>Interactive 3D heroes &amp; SVG logos in Svelte, Next.js &amp; R3F</h3>
					<p>
						Add interactive 3D to SaaS landing pages and product tours without hiring a WebGL specialist or paying cloud 3D API fees.
						Tell your agent what you want — it writes a clean, self-contained component into <code>src/components/</code>.
					</p>
					<ul class="pillar-list">
						<li><code>import_svg</code>: extrudes any 2D <code>&lt;svg&gt;</code> icon or brand mark with automatic hole carving</li>
						<li><code>export_web</code>: <code>.svelte</code>, <code>.threlte.svelte</code>, <code>.tsx</code>, <code>.r3f.tsx</code> &amp; Custom Element HTML</li>
						<li><code>cursor-follow</code>, <code>scroll-story</code> keyframes &amp; part-anchored HTML <code>hotspots</code> (no coordinate math)</li>
					</ul>
				</article>
			</div>
		</section>
	{/if}

	<section class="recipes-section" aria-labelledby="recipes-title">
		<div class="strip-head">
			<h2 id="recipes-title">What you ask your agent → what lands in your repo</h2>
			<a href="/docs/mcp-tools">All 50 MCP tools →</a>
		</div>
		<p class="section-lead">
			Copy any prompt below into <strong>Claude Code</strong>, <strong>Cursor</strong>, <strong>VS Code Copilot</strong>, or
			<strong>Windsurf</strong> after adding the Clayform MCP server — or open the result directly in the live browser studio.
		</p>
		<div class="prompt-grid">
			{#each AGENT_WORKFLOWS as item, idx (item.title)}
				<article class="prompt-card">
					<span class="prompt-tag">{item.audience}</span>
					<h3>{item.title}</h3>
					<p class="prompt-text">"{item.prompt}"</p>
					<p class="prompt-outputs"><strong>Writes:</strong> <code>{item.outputs}</code></p>
					<div class="prompt-actions">
						<a href={item.playHref} data-agent-action="launch-workflow">Open in 3D Studio →</a>
						<button type="button" data-agent-action="copy-workflow-prompt" onclick={() => copyRecipe(idx, item.prompt)}>
							{copiedRecipeIdx === idx ? 'Copied prompt' : 'Copy agent prompt'}
						</button>
					</div>
				</article>
			{/each}
		</div>
	</section>

	<section class="flow" aria-labelledby="flow-title">
		<h2 id="flow-title">How an agent builds without ever opening Blender</h2>
		<ol>
			<li class="step">
				<div class="step-head"><span class="n">1</span><h3>The agent edits semantically — nothing floats</h3></div>
				<p>Parts attach to each other by surface side (<code>top</code>, <code>front</code>, <code>left</code>). Mirrored parts generate their own twin automatically.</p>
				<pre><code>{edit}</code></pre>
			</li>
			<li class="step">
				<div class="step-head"><span class="n">2</span><h3>It sees its work — and knows which part is which</h3></div>
				<p>
					<code>render</code> returns multi-angle orthographic + perspective views; <code>mode: "parts"</code> paints every part a distinct
					color with a legend, while 9 critics flag buried, floating, low-contrast, or over-budget parts with <code>auto_fix</code> repairs.
				</p>
				<div class="pair">
					<img src={data.shots.goblin} alt="The goblin, shaded, front and three-quarter views" loading="lazy" />
					<img src={data.shots.parts} alt="The goblin with each part in its own colour and part-ID legend" loading="lazy" />
				</div>
			</li>
			<li class="step">
				<div class="step-head"><span class="n">3</span><h3>It animates by role — or retargets Mixamo &amp; .bvh MoCap</h3></div>
				<p>
					<code>walk</code>, <code>run</code>, <code>attack</code>, <code>jump</code>, and <code>idle</code> find the legs, plant the feet
					on the ground, swing the arms, and bounce secondary parts on springs — or <code>retarget_animation</code> maps any external
					<code>.bvh</code> / Mixamo <code>.glb</code> clip onto the rig.
				</p>
				<img src={data.shots.walk} alt="Six frames of the goblin walking with planted feet" loading="lazy" />
			</li>
			<li class="step">
				<div class="step-head"><span class="n">4</span><h3>It ships straight to your engine or web component folder</h3></div>
				<p>
					Khronos-validated <code>.glb</code> with skinning, morphs, <code>SOCKET_*</code> attachment points, LODs, engine-named convex
					colliders, playable Godot/Unity controllers, 1-draw-call shared texture atlases, or single-file Svelte / React / R3F components.
				</p>
			</li>
		</ol>
	</section>

	<section class="actions" aria-labelledby="actions-title">
		<h2 id="actions-title">16 procedural game actions from part roles</h2>
		<p>
			<code>attack</code>, <code>jump</code>, <code>sit</code>, <code>turn</code>, <code>die</code>, <code>fly</code>, <code>swim</code>,
			and <code>drive</code> work on bipeds, quadrupeds, spiders, birds, and vehicles alike — driven by part roles, zero manual keyframing.
		</p>
		<img src={data.shots.actions} alt="Film strips of the biped attacking, jumping, sitting, turning and falling over" loading="lazy" />
	</section>

	<section class="sheet" aria-labelledby="sheet-title">
		<div class="strip-head" style="margin-bottom: var(--s4);">
			<h2 id="sheet-title">{data.templates.length} free 3D models &amp; starter templates</h2>
			<a href="/templates">Browse all {data.templates.length} download pages →</a>
		</div>
		<ul>
			{#each data.templates as t (t.id)}
				<li>
					<a href={`/templates/${t.id}`} title={`Download ${t.title} (.glb, .stl, Godot, Unity, React, Svelte)`}>
						<img src={t.src} alt={`${t.title}, rendered by Clayform`} width="256" height="256" loading="lazy" />
						<span>{t.id}</span>
					</a>
				</li>
			{/each}
		</ul>
		<p class="caption">
			Every template passes all 9 Clayform critics and Khronos glTF 2.0 validation. Click any model above to download
			<code>.glb</code>, <code>.stl/.3mf</code>, Godot 4 <code>.tscn</code>, Unity C#, or Svelte/React hero components — or
			<a href="/tools">use our free browser 3D tools →</a>
		</p>
	</section>

	{#if data.showcase.length}
		<section class="made" aria-labelledby="made-title">
			<h2 id="made-title">Proven in real browser &amp; indie games</h2>
			{#each data.showcase as e (e.slug)}
				<a class="made-shot" href="/showcase">
					<img src={e.image} alt={e.imageAlt} loading="lazy" />
				</a>
				<p>
					<strong>{e.name}</strong>: {e.clayform}
					<a href="/showcase">See the showcase →</a>
				</p>
			{/each}
		</section>
	{/if}

	<section class="more" aria-labelledby="more-title">
		<h2 id="more-title">Blender-caliber 3D capabilities, designed from scratch for AI agents</h2>
		<dl>
			<div>
				<dt><a href="/play">Declarative Geometry Nodes</a></dt>
				<dd><code>eval_geograph</code> evaluates parametric <code>clayform-graph/1</code> catenary bridges, spiral stairs, climbing ivy, and boolean sci-fi corridors with live sliders.</dd>
			</div>
			<div>
				<dt><a href="/tools/mesh-doctor">Universal Mesh Doctor &amp; 3D Print</a></dt>
				<dd><code>doctor_mesh</code> repairs external <code>.glb</code>, <code>.obj</code> &amp; <code>.stl</code> files: grounds pivots, decimates via Meshopt, adds LODs/colliders, auto-rigs, and exports <code>.stl</code> &amp; <code>.3mf</code>.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools">Playable Worlds &amp; Walkable NavMesh</a></dt>
				<dd><code>build_world</code> composes heightfield terrains, carved roads/rivers, biome scatter, slope-filtered walkable NavMeshes (A* verified), and Godot 4 <code>.tscn</code> levels.</dd>
			</div>
			<div>
				<dt><a href="/docs/animation">NLA Layering &amp; Physics Shatter</a></dt>
				<dd><code>mix_animations</code> layers upper-body attacks onto running legs; <code>bake_physics</code> bakes 3D Voronoi rigid-body shatter &amp; bounce into animated <code>.glb</code>s.</dd>
			</div>
			<div>
				<dt><a href="/docs/godot">Godot 4, Unity &amp; Unreal Sync</a></dt>
				<dd><code>export_prefab</code> &amp; <code>sync_engine</code> emit <code>.tscn</code> + <code>.gd</code>, <code>Controller.cs</code>, <code>-convcolonly</code> / <code>UCX_</code> colliders, and Humanoid/Mixamo/UE5 bone names.</dd>
			</div>
			<div>
				<dt><a href="/docs/web">Svelte, Next.js, R3F &amp; <code>&lt;clayform-viewer&gt;</code></a></dt>
				<dd><code>export_web</code> generates interactive 3D heroes with <code>cursor-follow</code>, <code>scroll-story</code> keyframes, part-anchored HTML <code>hotspots</code>, plus 1-line <code>/embed.js</code>.</dd>
			</div>
			<div>
				<dt><a href="/docs/mcp-tools">1-Call Multi-Tier Variants</a></dt>
				<dd><code>generate_variants</code> creates 2–8 critic-clean enemy/loot/theme tiers with <code>variants.json</code> and a 1-draw-call shared PBR atlas.</dd>
			</div>
			<div>
				<dt><a href="/tools/svg-to-3d">2D SVG &amp; PNG Sketch → 3D</a></dt>
				<dd><code>import_svg</code> extrudes vector logos with hole carving; <code>sketch_to_3d</code> reconstructs editable 3D scenes from 2D PNG silhouettes at $0 API cost.</dd>
			</div>
			<div>
				<dt><a href="/tools/sprite-baker">2.5D Sprite Sheets &amp; Quad Retopo</a></dt>
				<dd><code>bake_spritesheet</code> renders 8-way pixel-art sheets + 2D normal maps + Godot <code>.tres</code>; <code>retopo_scene</code> outputs 4-vertex <code>.obj</code> quads &amp; LSCM normal maps.</dd>
			</div>
		</dl>
		<p class="source">
			Read the <a href="/docs">documentation</a>, use the <a href="/tools">free online 3D tools</a>, compare token benchmarks on
			<a href="/benchmark">/benchmark</a>, or star the <a href={REPO} target="_blank" rel="noopener noreferrer">source on GitHub</a>.
		</p>
	</section>
</main>

<style>
	main {
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 var(--s5);
	}
	.lead {
		padding: var(--s9) 0 var(--s7);
		max-width: 920px;
	}
	.eyebrow {
		margin: 0 0 var(--s4);
		font-size: 14px;
		color: var(--ink-3);
	}
	h1 {
		margin: 0;
		font-size: clamp(34px, 5vw, 54px);
		line-height: 1.08;
		letter-spacing: -0.025em;
		font-weight: 700;
	}
	.sub {
		margin: var(--s5) 0 0;
		font-size: 19px;
		line-height: 1.55;
		color: var(--ink-2);
		max-width: 68ch;
	}
	.sub strong {
		color: var(--ink);
		font-weight: 600;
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
		display: flex;
		align-items: stretch;
		max-width: 780px;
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

	.pillars-section,
	.recipes-section {
		padding: var(--s7) 0;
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
		font-size: 26px;
	}
	.strip-head a {
		font-weight: 600;
		font-size: 14px;
		color: var(--blue);
		text-decoration: none;
	}
	.section-lead {
		margin: 0 0 var(--s5);
		color: var(--ink-2);
		max-width: 72ch;
		font-size: 16px;
		line-height: 1.55;
	}
	.workflow-banner {
		width: 100%;
		height: auto;
		display: block;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		background: var(--paper);
	}
	.pillars-grid {
		margin-top: var(--s5);
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
		gap: var(--s4);
	}
	.pillar-card {
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		padding: var(--s5);
		background: #fff;
		display: flex;
		flex-direction: column;
		gap: var(--s2);
	}
	.pillar-kicker {
		font-family: var(--mono);
		font-size: 12px;
		font-weight: 600;
		color: var(--blue);
	}
	.pillar-card h3 {
		margin: 0;
		font-size: 19px;
		line-height: 1.3;
		color: var(--ink);
	}
	.pillar-card p {
		margin: 0;
		font-size: 14px;
		line-height: 1.55;
		color: var(--ink-2);
	}
	.pillar-list {
		margin: var(--s2) 0 0;
		padding-left: 18px;
		font-size: 13px;
		line-height: 1.55;
		color: var(--ink-2);
		display: grid;
		gap: 4px;
	}

	.prompt-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		gap: var(--s4);
	}
	.prompt-card {
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		padding: var(--s4);
		background: #fff;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.prompt-tag {
		font-size: 12px;
		font-weight: 600;
		color: var(--blue);
	}
	.prompt-card h3 {
		margin: 0;
		font-size: 17px;
		color: var(--ink);
	}
	.prompt-text {
		margin: 0;
		font-size: 13.5px;
		color: var(--ink-2);
		line-height: 1.5;
		flex: 1;
	}
	.prompt-outputs {
		margin: 0;
		padding-top: 6px;
		border-top: 1px solid var(--line);
		font-size: 12.5px;
		color: var(--ink-2);
	}
	.prompt-outputs code {
		font-size: 12px;
	}
	.prompt-actions {
		margin-top: 4px;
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
		padding: 5px 10px;
		border: 1px solid var(--rule);
		border-radius: var(--radius);
		background: var(--paper);
		color: var(--ink);
		cursor: pointer;
	}
	.prompt-actions button:hover {
		border-color: var(--ink);
	}

	.sheet {
		padding-top: var(--s8);
	}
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
		padding-top: var(--s8);
		border-top: 1px solid var(--rule);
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
	}
</style>
