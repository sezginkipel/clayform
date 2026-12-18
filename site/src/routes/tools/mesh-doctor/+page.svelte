<script lang="ts">
	import {
		buildScene,
		doctorMesh,
		exportGlb,
		getTemplate,
		renderBeauty,
		type AutoRigArchetype,
		type MeshDoctorResult
	} from '../../../../../src/browser.js';
	import { SITE_URL } from '$lib/meta';

	let targetTriangles = $state(2400);
	let engineNaming = $state<'godot' | 'unity' | 'unreal'>('godot');
	let autoRig = $state<'' | AutoRigArchetype>('');
	let printScaleMm = $state(100);
	let uploadedBytes = $state<Uint8Array | null>(null);
	let uploadedName = $state('knight_sample');
	let formatHint = $state<'glb' | 'obj' | 'stl'>('glb');
	let result = $state<MeshDoctorResult | null>(null);
	let previewUrl = $state('');
	let errorMsg = $state('');
	let statusState = $state<'idle' | 'loading' | 'success' | 'error'>('idle');

	async function runDoctor(bytes?: Uint8Array, name?: string, hint?: 'glb' | 'obj' | 'stl') {
		statusState = 'loading';
		errorMsg = '';
		try {
			let src = bytes ?? uploadedBytes;
			if (!src) {
				const tpl = getTemplate('knight')!;
				const b = buildScene(tpl.scene, { resolution: 52 });
				src = exportGlb(b).glb;
				uploadedBytes = src;
			}
			const res = await doctorMesh(src, {
				name: name ?? uploadedName,
				formatHint: hint ?? formatHint,
				targetTriangles,
				engineNaming,
				autoRig: autoRig || undefined,
				printScaleMm
			});
			result = res;
			const shot = renderBeauty(res.build, { size: 380, light: 'studio' });
			if (previewUrl) URL.revokeObjectURL(previewUrl);
			previewUrl = URL.createObjectURL(new Blob([shot.png as BlobPart], { type: 'image/png' }));
			statusState = 'success';
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : String(e);
			statusState = 'error';
		}
	}

	async function onUpload(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!f) return;
		const buf = new Uint8Array(await f.arrayBuffer());
		const low = f.name.toLowerCase();
		formatHint = low.endsWith('.stl') ? 'stl' : low.endsWith('.obj') ? 'obj' : 'glb';
		uploadedName = f.name.replace(/\.[^.]+$/, '') || 'repaired_mesh';
		uploadedBytes = buf;
		await runDoctor(buf, uploadedName, formatHint);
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
			void runDoctor();
		}
	});

	const pageTitle = 'Free Online GLB / OBJ / STL Mesh Doctor, Optimizer, Auto-Rigger & 3MF Exporter | Clayform';
	const pageDesc =
		'Inspect, repair, center & ground pivot, decimate triangles with Meshopt, generate Godot/Unity/Unreal colliders, auto-rig static 3D meshes, and export .glb, .stl, and .3mf 100% locally in your browser.';
	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'Clayform Universal 3D Mesh Doctor',
		url: `${SITE_URL}/tools/mesh-doctor`,
		applicationCategory: 'DeveloperApplication',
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
	<nav class="crumbs"><a href="/tools">Free 3D Tools</a> <span>/</span> <span>Mesh Doctor</span></nav>
	<h1>Universal 3D Mesh Doctor — Repair, Optimize, Auto-Rig &amp; 3D Print (.GLB / .OBJ / .STL / .3MF)</h1>
	<p class="lead">
		Drop any external <code>.glb</code>, <code>.obj</code>, or <code>.stl</code> file (from Meshy, Tripo, Sketchfab, Blender, or CAD).
		Welds split vertices, strips degenerate slivers, checks 3D-print watertightness, grounds pivot at <code>y = 0</code>, decimates
		triangles, adds engine colliders + LODs, and optionally auto-rigs characters — <strong>zero server upload</strong>.
	</p>

	<div class="split">
		<section class="panel">
			<label class="field">
				<span>Drop or Select <code>.glb</code>, <code>.obj</code>, or <code>.stl</code></span>
				<input type="file" accept=".glb,.obj,.stl" onchange={onUpload} />
			</label>

			<div class="row2">
				<label class="field">
					<span>Target Triangle Budget</span>
					<input type="number" min="100" max="200000" step="200" bind:value={targetTriangles} />
				</label>
				<label class="field">
					<span>Collider Engine Naming</span>
					<select bind:value={engineNaming}>
						<option value="godot">Godot 4 (-convcolonly)</option>
						<option value="unity">Unity (_collider)</option>
						<option value="unreal">Unreal 5 (UCX_)</option>
					</select>
				</label>
			</div>

			<div class="row2">
				<label class="field">
					<span>Auto-Rig Static Mesh</span>
					<select bind:value={autoRig}>
						<option value="">Keep Static (+ LOD1 &amp; LOD2)</option>
						<option value="biped">Auto-Rig Biped (Walk/Run/Attack)</option>
						<option value="quadruped">Auto-Rig Quadruped</option>
						<option value="vehicle">Auto-Rig 4-Wheel Vehicle</option>
					</select>
				</label>
				<label class="field">
					<span>3D Print Scale (mm per meter)</span>
					<input type="number" min="10" max="1000" step="10" bind:value={printScaleMm} />
				</label>
			</div>

			<button type="button" class="btn primary" data-agent-action="run-mesh-doctor" onclick={() => runDoctor()}>
				Repair &amp; Optimize Mesh
			</button>

			{#if errorMsg}
				<p class="err" role="alert">{errorMsg}</p>
			{/if}

			{#if result}
				<div class="diag-box">
					<h2>Topology &amp; Readiness Report</h2>
					<table>
						<thead>
							<tr>
								<th>Metric</th>
								<th>Before</th>
								<th>After Doctor</th>
							</tr>
						</thead>
						<tbody>
							<tr>
								<td>Triangles</td>
								<td>{result.before.triangles.toLocaleString('en')}</td>
								<td><strong>{result.after.triangles.toLocaleString('en')}</strong></td>
							</tr>
							<tr>
								<td>Grounded at y = 0</td>
								<td>{result.before.grounded ? 'Yes' : `No (${result.before.pivotOffset[1]}m)`}</td>
								<td><strong>{result.after.grounded ? 'Yes (y = 0)' : 'No'}</strong></td>
							</tr>
							<tr>
								<td>Centered X/Z Origin</td>
								<td>{result.before.centeredXZ ? 'Yes' : 'Off-center'}</td>
								<td><strong>{result.after.centeredXZ ? 'Centered' : 'Custom'}</strong></td>
							</tr>
							<tr>
								<td>Watertight (3D Print)</td>
								<td>{result.before.watertight ? 'Watertight' : `${result.before.openBoundaryEdges} open edges`}</td>
								<td><strong>{result.after.watertight ? 'Watertight Manifold' : `${result.after.openBoundaryEdges} open edges`}</strong></td>
							</tr>
						</tbody>
					</table>
				</div>
			{/if}
		</section>

		<section class="panel">
			<div class="preview-frame">
				{#if previewUrl}
					<img src={previewUrl} alt="Repaired 3D mesh preview" width="360" height="360" />
				{:else}
					<span>Inspecting 3D mesh...</span>
				{/if}
			</div>
			{#if result}
				<p class="stats">{result.summary}</p>
				<div class="dl-grid">
					<button
						type="button"
						class="btn primary"
						data-agent-action="dl-doctored-glb"
						onclick={() => downloadBytes(result!.glb, `${uploadedName}-doctored.glb`, 'model/gltf-binary')}
					>
						Download .glb (Game/Web)
					</button>
					<button
						type="button"
						class="btn"
						data-agent-action="dl-doctored-3mf"
						onclick={() => downloadBytes(result!.threemf, `${uploadedName}.3mf`, 'model/3mf')}
					>
						Download .3mf (Bambu/Prusa)
					</button>
					<button
						type="button"
						class="btn"
						data-agent-action="dl-doctored-stl"
						onclick={() => downloadBytes(result!.stl, `${uploadedName}.stl`, 'model/stl')}
					>
						Download .stl (3D Print)
					</button>
				</div>
			{/if}
		</section>
	</div>

	<aside class="cli-callout">
		<strong>Run Mesh Doctor from Claude Code, Cursor, or Terminal:</strong>
		<code>npx -y @s1444/clayform doctor raw-character.glb --triangles 3500 --autorig biped</code>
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
		margin: 0 0 24px;
	}
	.split {
		display: grid;
		grid-template-columns: 1.15fr 0.85fr;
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
	input[type='number'],
	select {
		min-height: 40px;
		border: 1px solid #d1d5db;
		border-radius: 8px;
		padding: 6px 10px;
		font-size: 13.5px;
		background: #ffffff;
	}
	.row2 {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.diag-box h2 {
		font-size: 15px;
		margin: 4px 0 8px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}
	th,
	td {
		padding: 8px 10px;
		border-bottom: 1px solid #e5e7eb;
		text-align: left;
	}
	th {
		background: #f9fafb;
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
		font-size: 13px;
		color: #4b5563;
		margin: 0;
	}
	.dl-grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: 8px;
	}
	.btn {
		min-height: 42px;
		padding: 8px 14px;
		border-radius: 9px;
		border: 1px solid #d1d5db;
		background: #ffffff;
		color: #111827;
		font-size: 13.5px;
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
