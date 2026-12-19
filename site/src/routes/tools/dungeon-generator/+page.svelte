<script lang="ts">
	import { onMount } from 'svelte';
	import {
		buildDungeon,
		DUNGEON_PRESETS,
		type BuiltDungeon,
		type DungeonTheme
	} from '../../../../../src/browser.js';
	import { SITE_URL } from '$lib/meta';

	let theme = $state<DungeonTheme>('crypt');
	let rooms = $state(6);
	let gridSize = $state(22);
	let tileSize = $state(2.4);
	let seed = $state(101);
	let showNavMesh = $state(true);
	let statusState = $state<'idle' | 'loading' | 'success' | 'error'>('idle');
	let built = $state<BuiltDungeon | null>(null);
	let canvasEl = $state<HTMLCanvasElement | null>(null);

	let rebuildViewer: ((d: BuiltDungeon, nav: boolean) => void) | null = null;

	function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
		const blob = new Blob([bytes as BlobPart], { type: mime });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1200);
	}

	function generate() {
		statusState = 'loading';
		const preset = DUNGEON_PRESETS[theme];
		const d = buildDungeon({
			...preset,
			theme,
			rooms,
			gridCols: gridSize,
			gridRows: gridSize,
			tileSize,
			seed
		});
		built = d;
		statusState = 'success';
		if (rebuildViewer) rebuildViewer(d, showNavMesh);
	}

	function randomizeSeed() {
		seed = Math.floor(100 + Math.random() * 8900);
		generate();
	}

	onMount(() => {
		let disposed = false;
		let visible = true;
		let raf = 0;

		(async () => {
			const THREE = await import('three');
			const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
			const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
			if (disposed || !canvasEl) return;

			const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true });
			renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
			const scene = new THREE.Scene();
			scene.background = new THREE.Color('#0f172a');
			scene.add(new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 1.05));
			const dir = new THREE.DirectionalLight(0xffffff, 0.85);
			dir.position.set(14, 24, 14);
			scene.add(dir);

			const camera = new THREE.PerspectiveCamera(44, 16 / 10, 0.1, 250);
			camera.position.set(18, 22, 20);
			const controls = new OrbitControls(camera, canvasEl);
			controls.enableDamping = true;

			let rootGroup = new THREE.Group();
			scene.add(rootGroup);
			const loader = new GLTFLoader();

			const resize = () => {
				if (!canvasEl) return;
				const rect = canvasEl.parentElement?.getBoundingClientRect();
				const w = Math.max(280, rect?.width ?? 640);
				const h = Math.max(320, rect?.height ?? 420);
				camera.aspect = w / h;
				camera.updateProjectionMatrix();
				renderer.setSize(w, h, false);
			};
			resize();
			window.addEventListener('resize', resize);

			const io = new IntersectionObserver((entries) => {
				visible = entries[0]?.isIntersecting ?? true;
			});
			io.observe(canvasEl);

			rebuildViewer = (d: BuiltDungeon, nav: boolean) => {
				scene.remove(rootGroup);
				rootGroup = new THREE.Group();
				scene.add(rootGroup);

				const glbCopy = d.glb.slice().buffer;
				loader.parse(glbCopy, '', (gltf) => {
					rootGroup.add(gltf.scene);
				});

				if (nav) {
					const navCopy = d.navmeshGlb.slice().buffer;
					loader.parse(navCopy, '', (gltf) => {
						gltf.scene.traverse((child: any) => {
							if (child.isMesh && child.material) {
								child.material = new THREE.MeshBasicMaterial({
									color: 0x10b981,
									transparent: true,
									opacity: 0.26,
									wireframe: false
								});
							}
						});
						gltf.scene.position.y = 0.04;
						rootGroup.add(gltf.scene);
					});
				}

				if (d.exitPath.waypoints.length >= 2) {
					const pts = d.exitPath.waypoints.map((p) => new THREE.Vector3(p[0], 0.22, p[2]));
					const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
					const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
					rootGroup.add(new THREE.Line(lineGeo, lineMat));
				}
			};

			generate();

			const tick = () => {
				if (disposed) return;
				raf = requestAnimationFrame(tick);
				if (!visible || document.hidden) return;
				controls.update();
				renderer.render(scene, camera);
			};
			tick();

			return () => {
				window.removeEventListener('resize', resize);
				io.disconnect();
				renderer.dispose();
			};
		})();

		return () => {
			disposed = true;
			cancelAnimationFrame(raf);
		};
	});

	const pageTitle = 'Free 3D Modular Dungeon Generator — GLB, Walkable NavMesh & Godot 4 .tscn | Clayform';
	const pageDesc =
		'Generate connected 3D dungeons, sci-fi stations, castle keeps, and tactical arenas in your browser. Auto-carved doorways, glTF point lights, A*-verified walkable NavMesh, Godot 4 .tscn, and playable HTML5 export.';

	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: pageTitle,
		description: pageDesc,
		url: `${SITE_URL}/tools/dungeon-generator`,
		applicationCategory: 'DeveloperApplication',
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

<main id="main" class="tool-wrap" data-state={statusState}>
	<nav class="crumbs" aria-label="Breadcrumb">
		<a href="/tools">Free 3D Tools</a>
		<span>/</span>
		<span>3D Dungeon &amp; NavMesh Architect</span>
	</nav>

	<header class="head">
		<h1>3D Modular Dungeon &amp; Walkable NavMesh Generator</h1>
		<p>
			Constraint-solved indoor 3D levels built 100% locally in your browser. Guarantees 100% room connectivity with carved doorway lintels,
			<code>KHR_lights_punctual</code> wall torches, an indoor walkable NavMesh (<code>_navmesh.glb</code>), and A* spawn-to-exit path verification.
		</p>
	</header>

	<div class="workspace">
		<section class="controls" aria-label="Dungeon parameters">
			<label>
				<span>Architectural Theme</span>
				<select
					bind:value={theme}
					onchange={generate}
					data-agent-action="select-dungeon-theme"
				>
					<option value="crypt">Obsidian Crypt (Torches + Chests)</option>
					<option value="scifi_station">Orbital Sci-Fi Station (Cyan Lights + Robots)</option>
					<option value="castle_keep">Royal Castle Keep (Amber Sconces + Knights)</option>
					<option value="cyber_arena">Cyber Tactical Arena (Neon Grid)</option>
				</select>
			</label>

			<label>
				<span>Connected Rooms: <strong>{rooms}</strong></span>
				<input type="range" min="3" max="10" step="1" bind:value={rooms} onchange={generate} />
			</label>

			<label>
				<span>Grid Footprint: <strong>{gridSize} × {gridSize} tiles</strong></span>
				<input type="range" min="16" max="32" step="2" bind:value={gridSize} onchange={generate} />
			</label>

			<label>
				<span>Metric Tile Size: <strong>{tileSize.toFixed(1)} m</strong></span>
				<input type="range" min="2.0" max="3.4" step="0.2" bind:value={tileSize} onchange={generate} />
			</label>

			<label>
				<span>Deterministic Seed</span>
				<div class="seed-row">
					<input type="number" bind:value={seed} onchange={generate} />
					<button type="button" class="btn" data-agent-action="randomize-dungeon-seed" onclick={randomizeSeed}>
						New Seed
					</button>
				</div>
			</label>

			<label class="check-row">
				<input
					type="checkbox"
					bind:checked={showNavMesh}
					onchange={() => {
						if (built && rebuildViewer) rebuildViewer(built, showNavMesh);
					}}
				/>
				<span>Overlay walkable NavMesh &amp; A* path</span>
			</label>

			{#if built}
				<div class="stats-card" role="status" aria-live="polite">
					<div><strong>{built.rooms.length} Rooms</strong> · {built.walkableCells} walkable tiles</div>
					<div><strong>A* Spawn → Exit:</strong> {built.exitPath.reachable ? `Verified (${built.exitPath.distanceMeters} m)` : 'Blocked'}</div>
					<div><strong>Geometry:</strong> {built.stats.architectureTriangles.toLocaleString('en')} tris · {built.stats.lightCount} glTF lights</div>
				</div>

				<div class="dl-stack">
					<button
						type="button"
						class="btn primary"
						data-agent-action="download-dungeon-glb"
						onclick={() => downloadBytes(built!.glb, `${theme}_dungeon.glb`, 'model/gltf-binary')}
					>
						Download 3D Dungeon (.glb)
					</button>
					<button
						type="button"
						class="btn"
						data-agent-action="download-dungeon-navmesh"
						onclick={() => downloadBytes(built!.navmeshGlb, `${theme}_dungeon_navmesh.glb`, 'model/gltf-binary')}
					>
						Download Walkable NavMesh (_navmesh.glb)
					</button>
					<button
						type="button"
						class="btn"
						data-agent-action="download-dungeon-godot"
						onclick={() =>
							downloadBytes(new TextEncoder().encode(built!.godotTscn), `${theme}_dungeon.tscn`, 'text/plain;charset=utf-8')}
					>
						Download Godot 4 Level (.tscn)
					</button>
					<button
						type="button"
						class="btn"
						data-agent-action="download-dungeon-html"
						onclick={() =>
							downloadBytes(new TextEncoder().encode(built!.playableHtml), `${theme}_dungeon.html`, 'text/html;charset=utf-8')}
					>
						Download Playable HTML5 Explorer (.html)
					</button>
				</div>
			{/if}
		</section>

		<section class="viewport-wrap" aria-label="3D Dungeon Preview">
			<canvas bind:this={canvasEl}></canvas>
			<div class="viewport-caption">
				Drag to orbit · Scroll to zoom · Cyan line = A* shortest walkable path from <code>SPAWN_player</code> to <code>TRIGGER_exit</code>
			</div>
		</section>
	</div>

	<aside class="cli-callout">
		<strong>Automate dungeon generation inside Claude Code, Cursor, or CLI:</strong>
		<code>npx -y @s1444/clayform dungeon {theme} --rooms {rooms} --seed {seed} -o ./levels/{theme}</code>
	</aside>
</main>

<style>
	.tool-wrap {
		max-width: 1120px;
		margin: 0 auto;
		padding: 36px 20px 72px;
	}
	.crumbs {
		display: flex;
		gap: 8px;
		font-size: 13.5px;
		color: #6b7280;
		margin-bottom: 16px;
	}
	.crumbs a {
		color: #1c3f94;
		text-decoration: none;
	}
	.head h1 {
		font-size: clamp(1.75rem, 2.8vw + 0.5rem, 2.5rem);
		line-height: 1.12;
		letter-spacing: -0.025em;
		margin: 0 0 10px;
		color: #111827;
	}
	.head p {
		color: #4b5563;
		max-width: 72ch;
		line-height: 1.6;
		margin: 0 0 28px;
	}
	.workspace {
		display: grid;
		grid-template-columns: 340px 1fr;
		gap: 22px;
		align-items: start;
	}
	@media (max-width: 860px) {
		.workspace {
			grid-template-columns: 1fr;
		}
	}
	.controls {
		background: #ffffff;
		border: 1px solid #e5e7eb;
		border-radius: 16px;
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13.5px;
		color: #374151;
	}
	select,
	input[type='number'] {
		min-height: 40px;
		border: 1px solid #d1d5db;
		border-radius: 10px;
		padding: 6px 10px;
		font-size: 14px;
		background: #ffffff;
		color: #111827;
	}
	.seed-row {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 8px;
	}
	.check-row {
		flex-direction: row;
		align-items: center;
		gap: 8px;
		cursor: pointer;
	}
	.stats-card {
		background: #f9fafb;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		padding: 12px;
		font-size: 13px;
		color: #374151;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.dl-stack {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.btn {
		min-height: 42px;
		padding: 8px 14px;
		border-radius: 10px;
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
	.viewport-wrap {
		border: 1px solid #e5e7eb;
		border-radius: 16px;
		overflow: hidden;
		background: #0f172a;
		min-height: 480px;
		display: flex;
		flex-direction: column;
	}
	.viewport-wrap canvas {
		width: 100%;
		height: 460px;
		display: block;
	}
	.viewport-caption {
		padding: 10px 14px;
		font-size: 12.5px;
		background: #f9fafb;
		color: #4b5563;
		border-top: 1px solid #e5e7eb;
	}
	.cli-callout {
		margin-top: 24px;
		padding: 16px 20px;
		background: #f9fafb;
		border: 1px solid #e5e7eb;
		border-radius: 14px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13.5px;
	}
	.cli-callout code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		color: #111827;
		word-break: break-all;
	}
</style>
