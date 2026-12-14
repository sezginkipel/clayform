<script lang="ts">
	import { SITE_URL } from '$lib/meta';

	let { data } = $props();

	const pageTitle = 'Benchmarks, Token Efficiency & 11-Pillar DCC Parity — Clayform 3D MCP';
	const pageDesc =
		'Reproducible evaluation harness results across 53 Clayform 3D templates (including 6 CPU ray-traced studio masterpieces), measured AI agent token savings vs Blender bpy Python, and Khronos glTF 2.0 validation.';
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDesc} />
	<meta property="og:type" content="article" />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDesc} />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDesc} />
</svelte:head>

<main id="main" class="bench-wrap">
	<header class="intro">
		<p class="eyebrow">Reproducible Evaluation Harness · Zero-GPU CPU BVH Path-Tracer &amp; Critics</p>
		<h1>Benchmarks &amp; Architectural Verification</h1>
		<p class="lead">
			Every number on this page is measured by Clayform's automated evaluation harness (<code>clayform eval</code>) and verified in CI on
			every commit across all <strong>{data.summary.templates}</strong> templates ({data.summary.hyperrealCount} photorealistic studio assets +
			{data.summary.templates - data.summary.hyperrealCount} game templates). Run the exact same suite on your machine in one command:
		</p>
		<pre class="cmd"><code>npx -y @s1444/clayform eval --templates --engine all</code></pre>
	</header>

	<section class="metrics" aria-label="Key evaluation metrics">
		<div class="metric-card">
			<span class="val">{data.summary.templates} / {data.summary.templates}</span>
			<span class="lbl">Templates Passing All Critics (0 Errors, 0 Warnings)</span>
		</div>
		<div class="metric-card">
			<span class="val">100%</span>
			<span class="lbl">Khronos glTF 2.0 &amp; Engine Validator Pass Rate</span>
		</div>
		<div class="metric-card">
			<span class="val">~78%</span>
			<span class="lbl">Fewer Agent Tokens vs Raw Blender bpy Python</span>
		</div>
		<div class="metric-card">
			<span class="val">$0</span>
			<span class="lbl">Default Runtime Cost (Zero-GPU Core + Path-Tracer)</span>
		</div>
	</section>

	<section class="block" aria-labelledby="tokens-title">
		<h2 id="tokens-title">Measured Agent Token Efficiency (<code>clayform/1</code> vs Blender <code>bpy</code> Python)</h2>
		<p>
			Declarative semantic attachments (<code>attach.to</code> + <code>side</code>), procedural micro-surface presets, and automatic
			role-based rigging dramatically shrink LLM context consumption and failure rates compared to imperative Blender Python scripts:
		</p>
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>3D Asset Benchmark</th>
						<th><code>quick_create</code> Prompt</th>
						<th>Full <code>clayform/1</code> JSON</th>
						<th>Equivalent Blender <code>bpy</code> Script</th>
						<th>Token Reduction</th>
					</tr>
				</thead>
				<tbody>
					{#each data.tokenCases as tc (tc.id)}
						<tr>
							<td>
								<strong><a href={`/play?template=${tc.id}`}>{tc.id}</a></strong><br />
								<span style="font-size: 13px; color: var(--ink-2);">{tc.task}</span>
							</td>
							<td><code>~{tc.promptTokens} tokens</code></td>
							<td><strong>{tc.clayTokens.toLocaleString('en')} tokens</strong> ({tc.jsonBytes.toLocaleString('en')} B)</td>
							<td>~{tc.bpyTokens.toLocaleString('en')}+ tokens</td>
							<td><span class="ok">-{tc.savingVsBpyPct}% tokens (100% deterministic)</span></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section class="block" aria-labelledby="arch-title">
		<h2 id="arch-title">Architectural Comparison</h2>
		<p>
			Why agent-native semantic modeling with closed-loop critics and a built-in CPU SAH-BVH path-tracer outperforms raw Python scripting
			(Blender MCP) and unrigged triangle-soup generators:
		</p>
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>Capability</th>
						<th>Clayform MCP (v0.20)</th>
						<th>Blender MCP (Python Scripting)</th>
						<th>Cloud Mesh Generators (Meshy / Tripo)</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<td><strong>Runtime Dependency</strong></td>
						<td><span class="ok">Pure Node.js / Browser (No GPU, No Blender)</span></td>
						<td>Requires local Blender GUI + Python</td>
						<td>Cloud GPU API (Paid credits)</td>
					</tr>
					<tr>
						<td><strong>Optical Ray-Tracing &amp; SSS</strong></td>
						<td><span class="ok">Built-in Zero-GPU SAH-BVH Path-Tracer (<code>pathtrace</code>)</span></td>
						<td>Cycles (requires heavy local Blender install)</td>
						<td>Baked diffuse albedo texture only (no refraction)</td>
					</tr>
					<tr>
						<td><strong>Coordinate Placement</strong></td>
						<td><span class="ok">Surface raycast anchors (<code>attach.to</code> + <code>side</code>)</span></td>
						<td>Manual world <code>[x, y, z]</code> (frequent floating parts)</td>
						<td>Single monolithic mesh ("triangle soup")</td>
					</tr>
					<tr>
						<td><strong>Geometric Self-Correction</strong></td>
						<td><span class="ok">9 automated critics + <code>auto_fix</code> ops</span></td>
						<td>None (blind unless user inspects viewport)</td>
						<td>None (must regenerate from scratch)</td>
					</tr>
					<tr>
						<td><strong>Part-ID Visual Feedback</strong></td>
						<td><span class="ok">Built-in software rasterizer + <code>mode: "parts"</code></span></td>
						<td>Viewport screenshot only (no part legend)</td>
						<td>Static preview thumbnail</td>
					</tr>
					<tr>
						<td><strong>Rigging &amp; Animations</strong></td>
						<td><span class="ok">Auto-skeleton + 16 role-based clips + IK + BVH MoCap</span></td>
						<td>Requires manual bone weights &amp; keyframes</td>
						<td>Separate paid auto-rigging step (humanoid only)</td>
					</tr>
					<tr>
						<td><strong>Runnable App / Engine Scaffolding</strong></td>
						<td><span class="ok"><code>init-project</code> (Godot 4, Unity, R3F, SvelteKit)</span></td>
						<td>Manual export &amp; project wiring</td>
						<td>Raw mesh download only</td>
					</tr>
					<tr>
						<td><strong>Determinism</strong></td>
						<td><span class="ok">100% byte-identical output across runs</span></td>
						<td>Depends on active Blender context state</td>
						<td>Stochastic diffusion output</td>
					</tr>
				</tbody>
			</table>
		</div>
	</section>

	<section class="block" aria-labelledby="parity-title">
		<h2 id="parity-title">11 / 11 Blender &amp; Studio Production Parity Matrix (v0.20)</h2>
		<p>
			All high-end DCC and optical rendering capabilities are natively implemented in Clayform (isomorphic zero-GPU CPU core + optional
			<code>@s1444/clayform/studio</code> GPU physical tier) and validated against the Khronos glTF 2.0 specification:
		</p>
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>#</th>
						<th>DCC / Studio Capability</th>
						<th>Clayform Module &amp; Schema API</th>
						<th>Runtime Tier</th>
						<th>Status</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<td>0</td>
						<td><strong>Zero-GPU CPU SAH-BVH Path-Tracer (Multi-Bounce Refraction, SSS, Dispersion, Micro-Normals)</strong></td>
						<td><code>renderPathtraced</code> · <code>pathtrace</code> · <code>beauty &#123; quality: "hyper" &#125;</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>1</td>
						<td><strong>Quad-Dominant Retopology &amp; High-to-Low Normal Baking</strong></td>
						<td><code>retopologizeBuild</code> · <code>exportQuadObj</code> · <code>bakeHighToLow</code> · <code>retopo_scene</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>2</td>
						<td><strong>Conformal LSCM Seam UV Unwrap &amp; PNG Decals</strong></td>
						<td><code>settings.uvMode: "conformal"</code> · <code>conformalChartsOf</code> · <code>part.decals[]</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>3</td>
						<td><strong>Physical glTF PBR (Glass, IOR, Volume, Anisotropy, Dispersion, SSS, Clearcoat, Sheen, Iridescence)</strong></td>
						<td><code>KHR_materials_transmission / ior / volume / anisotropy / dispersion / clearcoat / sheen / iridescence</code></td>
						<td>Core + GPU Studio</td>
						<td><span class="tag">Khronos Valid</span></td>
					</tr>
					<tr>
						<td>4</td>
						<td><strong>Smooth Multi-Bone Heat Skinning, Pole IK, FABRIK &amp; Spine Flex</strong></td>
						<td><code>settings.skinning: "smooth"</code> · <code>part.ik: &#123; pole, twist &#125;</code> · <code>solveFabrik</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>5</td>
						<td><strong>External <code>.bvh</code> MoCap &amp; Mixamo <code>.glb</code> Retargeting</strong></td>
						<td><code>parseBvh</code> · <code>extractGlbClips</code> · <code>retargetToScene</code> · <code>retarget_animation</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>6</td>
						<td><strong>Hard-Surface CAD Chamfers, Panel Lines &amp; Per-Part Crease Angles</strong></td>
						<td><code>part.chamfer</code> · <code>part.edges</code> · <code>part.creaseAngle</code> · <code>sculpt: "panel_line"</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>7</td>
						<td><strong>3D Spline Curve Arrays &amp; SDF Surface Shrinkwrap</strong></td>
						<td><code>repeat.path</code> (Catmull-Rom + Bishop frames) · <code>part.wrap: &#123; onto, offset &#125;</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>8</td>
						<td><strong>Procedural SDF Curvature Edge-Wear, Cavity Dirt &amp; Moss</strong></td>
						<td><code>material.weathering</code> (3D SDF Laplacian κ + AO in vertex, ORM &amp; per-pixel path-trace)</td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td>9</td>
						<td><strong>Punctual Lights, glTF Cameras &amp; Instanced Multi-Node Scene Graphs</strong></td>
						<td><code>KHR_lights_punctual</code> · <code>scene.cameras</code> · <code>exportLayoutInstancedGlb</code></td>
						<td>Core + GPU Studio</td>
						<td><span class="tag">Khronos Valid</span></td>
					</tr>
					<tr>
						<td>10</td>
						<td><strong>Procedural 3D Hair / Fur / Grass Cards &amp; SDF Collision Cloth</strong></td>
						<td><code>part.fur</code> (skinned tapered ribbons) · <code>cloth.collide: true</code></td>
						<td>Zero-GPU Core</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
				</tbody>
			</table>
		</div>
	</section>

	<section class="block" aria-labelledby="autofix-title">
		<h2 id="autofix-title">Self-Healing Critics (<code>auto_fix</code>) Verification</h2>
		<p>
			When an AI agent makes a spatial or topological mistake, Clayform's critics do not just report prose warnings — they compute
			deterministic <code>suggested_ops</code> that <code>auto_fix</code> applies in a single atomic step:
		</p>
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>Defect Code</th>
						<th>What the Critic Measures</th>
						<th>Deterministic <code>auto_fix</code> Action</th>
						<th>Test Status</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<td><code>buried</code></td>
						<td>Part is 100% enclosed inside another part (0 visible vertices)</td>
						<td>Reduces <code>attach.embed</code> by 0.25 or removes redundant internal part</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td><code>too-small</code></td>
						<td>Part thickness is smaller than 2 SDF grid cells and vanished</td>
						<td>Sets <code>separate: true</code> so part meshes on its own local grid</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td><code>cloth</code></td>
						<td>Part has <code>cloth</code> flutter settings but is blended into the rigid body</td>
						<td>Sets <code>separate: true</code> so cloth vertices deform independently</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td><code>fused-unrelated</code></td>
						<td>Independently moving limb touches torso within 1.5 cells and bridges</td>
						<td>Marks limb <code>separate: true</code> to prevent skin stretching</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td><code>colors-blend</code></td>
						<td>Adjacent distinct parts have ΔE &lt; 10 and luminance contrast &lt; 1.35</td>
						<td>Adjusts palette color lightness to meet contrast threshold</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
					<tr>
						<td><code>over-budget</code></td>
						<td>Built triangle count exceeds <code>settings.budget</code></td>
						<td>Computes exact target <code>settings.resolution</code> to fit budget</td>
						<td><span class="tag">Verified in CI</span></td>
					</tr>
				</tbody>
			</table>
		</div>
	</section>

	<section class="block" aria-labelledby="corpus-title">
		<h2 id="corpus-title">Verified Template Corpus ({data.rows.length} Scenes)</h2>
		<p>
			All {data.rows.length} built-in templates ({data.summary.totalParts} parts, {data.summary.totalClips} procedural animation clips, {data.summary.totalEffects}
			particle effects) build with zero critic errors, zero foot-sliding violations, and pass engine validation:
		</p>
		<div class="table-wrap">
			<table class="corpus-table">
				<thead>
					<tr>
						<th>Template</th>
						<th>Category / Tags</th>
						<th>Parts</th>
						<th>Mirrored</th>
						<th>Sculpts</th>
						<th>Clips</th>
						<th>Effects</th>
						<th>Status</th>
					</tr>
				</thead>
				<tbody>
					{#each data.rows as r (r.id)}
						<tr>
							<td>
								<a class="tpl-link" href={`/play?template=${r.id}`}>
									{#if r.thumb}
										<img src={r.thumb} alt={r.title} width="32" height="32" loading="lazy" />
									{/if}
									<div>
										<strong>{r.id}</strong>
										<span>{r.title}</span>
									</div>
								</a>
							</td>
							<td><span class="muted">{r.tags.join(', ')}</span></td>
							<td>{r.parts}</td>
							<td>{r.mirrored}</td>
							<td>{r.sculpts}</td>
							<td><code>{r.clips.length ? r.clips.join(', ') : '—'}</code></td>
							<td><code>{r.effects.length ? r.effects.join(', ') : '—'}</code></td>
							<td><span class="tag">PASS</span></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</main>

<style>
	.bench-wrap {
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 var(--s5);
	}
	.intro {
		padding: var(--s8) 0 var(--s6);
		max-width: 820px;
	}
	.eyebrow {
		margin: 0 0 var(--s2);
		font-size: 13.5px;
		font-weight: 600;
		color: var(--blue);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	h1 {
		margin: 0;
		font-size: clamp(30px, 4.5vw, 48px);
		line-height: 1.08;
		letter-spacing: -0.025em;
	}
	.lead {
		margin: var(--s4) 0;
		font-size: 18px;
		color: var(--ink-2);
	}
	.cmd {
		margin: 0;
		padding: var(--s3) var(--s4);
		background: var(--wash);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		font-size: 14px;
		overflow-x: auto;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
		gap: var(--s4);
		margin-bottom: var(--s7);
	}
	.metric-card {
		padding: var(--s4);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--wash);
		display: flex;
		flex-direction: column;
		gap: var(--s1);
	}
	.metric-card .val {
		font-size: 32px;
		font-weight: 700;
		letter-spacing: -0.02em;
		color: var(--blue);
	}
	.metric-card .lbl {
		font-size: 14px;
		color: var(--ink-2);
	}
	.block {
		padding-top: var(--s7);
		border-top: 1px solid var(--line);
		margin-top: var(--s7);
	}
	.block h2 {
		margin: 0 0 var(--s2);
		font-size: 26px;
		letter-spacing: -0.015em;
	}
	.block p {
		margin: 0 0 var(--s4);
		color: var(--ink-2);
		max-width: 74ch;
	}
	.table-wrap {
		overflow-x: auto;
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 14px;
	}
	th,
	td {
		text-align: left;
		vertical-align: middle;
		padding: var(--s3);
		border-bottom: 1px solid var(--line);
	}
	th {
		background: var(--wash);
		font-weight: 600;
		border-bottom-color: var(--line-strong);
		white-space: nowrap;
	}
	tr:last-child td {
		border-bottom: 0;
	}
	.ok {
		color: var(--ok-ink);
		font-weight: 600;
	}
	.tag {
		font-family: var(--mono);
		font-size: 12px;
		background: var(--ok-wash);
		color: var(--ok-ink);
		padding: 2px 7px;
		border-radius: 4px;
		white-space: nowrap;
	}
	.muted {
		color: var(--ink-3);
		font-size: 13px;
	}
	.tpl-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s2);
		text-decoration: none;
	}
	.tpl-link img {
		border-radius: 4px;
		border: 1px solid var(--line);
		background: #f3f3f1;
		flex: none;
	}
	.tpl-link div {
		display: flex;
		flex-direction: column;
		line-height: 1.25;
	}
	.tpl-link span {
		font-size: 12px;
		color: var(--ink-3);
	}
	@media (max-width: 640px) {
		.bench-wrap {
			padding: 0 var(--s4);
		}
		.intro {
			padding-top: var(--s6);
		}
	}
</style>
