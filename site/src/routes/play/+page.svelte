<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
	import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
	import {
		applyOps,
		bakeSpriteSheet,
		buildScene,
		critique,
		emptyScene,
		exportGlb,
		exportPrefab,
		exportWebComponent,
		extractFixes,
		fractureBuild,
		parseScene,
		type Build,
		type Issue,
		type MacroKind,
		type PrefabEngine,
		type Scene,
		type WebExportFormat,
		type WebInteractionPreset
	} from '../../../../src/browser.js';
	import { SITE_URL } from '$lib/meta';

	let { data } = $props();

	let selectedTemplateId = $state('knight');
	let sceneJson = $state('');
	let parseError = $state('');
	let statusNotice = $state('');
	let buildState = $state<'idle' | 'loading' | 'success' | 'error'>('idle');
	let activeClip = $state('walk');
	let isPaused = $state(false);
	let speed = $state(1.0);
	let showWire = $state(false);
	let showPartColors = $state(false);
	let showSockets = $state(true);
	let showBounds = $state(false);
	let fracturedPreview = $state(false);
	let liveHeroTilt = $state(false);

	type DrawerTab = 'none' | 'web' | 'prefab' | 'svg' | 'byok';
	let activeDrawer = $state<DrawerTab>('none');

	// Web Hero Export options
	let webFormat = $state<WebExportFormat>('svelte');
	let webInteraction = $state<WebInteractionPreset>('cursor-follow');

	// Game Engine Prefab options
	let prefabEngine = $state<PrefabEngine>('godot');

	// SVG-to-3D converter options
	let svgInput = $state(
		`<svg viewBox="0 0 100 100">\n  <path d="M55 8 L20 56 H48 L42 92 L80 44 H52 Z" />\n</svg>`
	);
	let svgDepth = $state(0.09);
	let svgColor = $state('#2563eb');

	// BYOK / Local AI Mesh bridge options
	let byokProvider = $state<'local' | 'meshy' | 'tripo'>('local');
	let byokEndpoint = $state('http://127.0.0.1:8000');
	let byokKey = $state('');
	let byokPrompt = $state('ornate dragon-crest shield');
	let byokPartId = $state('crest_shield');
	let byokAttachTo = $state('arm');

	let undoStack: string[] = $state([]);
	let redoStack: string[] = $state([]);

	let stats = $state({
		parts: 0,
		mirrored: 0,
		triangles: 0,
		buildMs: 0,
		sockets: [] as string[],
		clips: [] as string[],
		fixCount: 0,
		issues: [] as { severity: 'error' | 'warn' | 'ok'; text: string }[]
	});

	let currentScene: Scene | null = null;
	let currentBuild: Build | null = null;
	let currentIssues: Issue[] = [];
	let debounceTimer: ReturnType<typeof setTimeout> | null = null;

	let viewportEl: HTMLDivElement | undefined = $state();
	let viewerApi: {
		loadBuild: (b: Build, fractured: boolean) => void;
		setOptions: (opts: {
			wire: boolean;
			partColors: boolean;
			sockets: boolean;
			bounds: boolean;
			clip: string;
			paused: boolean;
			speed: number;
		}) => void;
	} | null = $state(null);

	function toggleDrawer(tab: DrawerTab) {
		activeDrawer = activeDrawer === tab ? 'none' : tab;
	}

	function selectTemplate(id: string, pushUndo = false) {
		const found = data.templates.find((t) => t.id === id);
		if (!found) return;
		if (pushUndo && sceneJson) {
			undoStack = [...undoStack.slice(-25), sceneJson];
			redoStack = [];
		}
		fracturedPreview = false;
		selectedTemplateId = id;
		const cloned = JSON.parse(JSON.stringify(found.scene));
		sceneJson = JSON.stringify(cloned, null, 2);
		activeClip = cloned.clips?.[0]?.id ?? '';
		compileAndRender(sceneJson);
	}

	function pushEdit(nextObj: Scene, label: string) {
		undoStack = [...undoStack.slice(-25), sceneJson];
		redoStack = [];
		sceneJson = JSON.stringify(nextObj, null, 2);
		compileAndRender(sceneJson);
		flashStatus(label);
	}

	function undo() {
		if (!undoStack.length) return;
		const prev = undoStack[undoStack.length - 1];
		undoStack = undoStack.slice(0, -1);
		redoStack = [...redoStack, sceneJson];
		sceneJson = prev;
		compileAndRender(sceneJson);
	}

	function redo() {
		if (!redoStack.length) return;
		const next = redoStack[redoStack.length - 1];
		redoStack = redoStack.slice(0, -1);
		undoStack = [...undoStack, sceneJson];
		sceneJson = next;
		compileAndRender(sceneJson);
	}

	function flashStatus(msg: string) {
		statusNotice = msg;
		setTimeout(() => {
			if (statusNotice === msg) statusNotice = '';
		}, 3000);
	}

	function scheduleCompile(raw: string) {
		if (debounceTimer) clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => compileAndRender(raw), 180);
	}

	function compileAndRender(raw: string) {
		buildState = 'loading';
		let parsedJson: unknown;
		try {
			parsedJson = JSON.parse(raw);
		} catch (e) {
			parseError = e instanceof Error ? e.message : 'Invalid JSON syntax';
			buildState = 'error';
			return;
		}
		const res = parseScene(parsedJson);
		if (!res.ok) {
			parseError = res.error;
			buildState = 'error';
			return;
		}
		parseError = '';
		currentScene = res.scene;
		try {
			// Interactive SDF resolution capped at 56 in browser for instant ~35ms rebuilds
			const previewRes = Math.min(res.scene.settings?.resolution ?? 52, 56);
			const built = buildScene(res.scene, { resolution: previewRes });
			currentBuild = built;
			const rep = critique(built);
			currentIssues = rep.issues;
			const fixes = extractFixes(rep);

			const uiIssues: { severity: 'error' | 'warn' | 'ok'; text: string }[] = rep.issues.map((iss) => ({
				severity: iss.severity === 'error' ? 'error' : 'warn',
				text: `[${iss.code}] ${iss.message}`
			}));
			if (!uiIssues.length) {
				uiIssues.push({
					severity: 'ok',
					text: 'All critics passed: watertight SDF mesh grounded at y = 0, ready for glTF / Engine / Web export'
				});
			}

			const socks = built.compiled.prims
				.filter((p) => p.part.socket)
				.map((p) => `SOCKET_${p.twin ? `${p.part.socket}_l` : p.part.socket}`);
			const clipsList = (res.scene.clips ?? []).map((c) => c.id);
			if (activeClip && !clipsList.includes(activeClip)) {
				activeClip = clipsList[0] ?? '';
			}

			stats = {
				parts: res.scene.parts.filter((p) => !p.hidden).length,
				mirrored: built.compiled.prims.filter((p) => p.twin).length,
				triangles: rep.stats.triangles,
				buildMs: rep.stats.buildMs,
				sockets: socks,
				clips: clipsList,
				fixCount: fixes.length,
				issues: uiIssues
			};

			viewerApi?.loadBuild(built, fracturedPreview);
			buildState = 'success';
		} catch (e) {
			parseError = e instanceof Error ? e.message : String(e);
			buildState = 'error';
		}
	}

	function runAutoFix() {
		if (!currentScene || !currentBuild) return;
		const fixes = extractFixes(critique(currentBuild));
		if (!fixes.length) {
			flashStatus('Scene already clean — no automatic fixes needed');
			return;
		}
		const applied = applyOps(currentScene, fixes);
		if (!applied.ok) {
			parseError = applied.error;
			return;
		}
		pushEdit(applied.scene, `Applied ${fixes.length} automatic critic fix(es)`);
	}

	function applyPreset(kind: 'goblin' | 'sockets' | 'cyberpunk' | 'actions') {
		if (!currentScene) return;
		if (kind === 'goblin') {
			const biped = data.templates.find((t) => t.id === 'biped')!.scene;
			const applied = applyOps(biped, [
				{ op: 'set_meta', name: 'Goblin Scout' },
				{ op: 'set_palette', set: { skin: '#7fb04a', shirt: '#6b4a2b', pants: '#3d3322' } },
				{ op: 'update_part', id: 'hair', set: { hidden: true } },
				{
					op: 'add_part',
					part: {
						id: 'ear',
						role: 'ear',
						shape: { type: 'cone', height: 0.16, radius: 0.045 },
						attach: { to: 'head', side: 'left', offset: [0, 0.2], align: true, embed: 0.2 },
						rotation: [0, 0, -25],
						mirror: true,
						material: { color: 'skin' }
					}
				}
			]);
			if (applied.ok) {
				selectedTemplateId = 'biped';
				fracturedPreview = false;
				pushEdit(applied.scene, 'Applied Goblin Scout edit');
			}
		} else if (kind === 'sockets') {
			const target = currentScene.parts.find((p) => p.id === 'hand' || p.role === 'arm' || p.role === 'head');
			if (!target) {
				flashStatus('No hand/arm/head part found on this scene');
				return;
			}
			const applied = applyOps(currentScene, [
				{ op: 'update_part', id: target.id, set: { socket: target.role === 'head' ? 'head_mount' : 'hand_r' } }
			]);
			if (applied.ok) {
				showSockets = true;
				pushEdit(applied.scene, `Added SOCKET_ node on "${target.id}"`);
			}
		} else if (kind === 'cyberpunk') {
			const pal = { ...(currentScene.palette ?? {}) };
			const hues = ['#0f172a', '#2563eb', '#06b6d4', '#f43f5e', '#eab308', '#e2e8f0'];
			Object.keys(pal).forEach((k, i) => {
				pal[k] = hues[i % hues.length];
			});
			const applied = applyOps(currentScene, [{ op: 'set_palette', set: pal }]);
			if (applied.ok) pushEdit(applied.scene, 'Recolored scene palette');
		} else if (kind === 'actions') {
			const existing = new Set((currentScene.clips ?? []).map((c) => c.id));
			const ops = (['idle', 'walk', 'attack', 'jump', 'die'] as const)
				.filter((id) => !existing.has(id))
				.map((id) => ({ op: 'add_clip', clip: { id, type: id } }));
			if (!ops.length) {
				flashStatus('All 5 action clips already exist');
				return;
			}
			const applied = applyOps(currentScene, ops);
			if (applied.ok) {
				activeClip = 'attack';
				pushEdit(applied.scene, 'Added procedural game action clips');
			}
		}
	}

	function insertMacro(kind: MacroKind) {
		const base = emptyScene(`Macro ${kind}`);
		const res = applyOps(base, [{ op: 'add_macro', kind, id: kind === 'modular_wall' ? 'wall' : kind }]);
		if (!res.ok) {
			parseError = res.error;
			return;
		}
		if (kind === 'vehicle') {
			res.scene.clips = [{ id: 'drive', type: 'drive' }];
			activeClip = 'drive';
		} else {
			activeClip = '';
		}
		fracturedPreview = false;
		pushEdit(res.scene, `Built parametric "${kind}" macro (${res.scene.parts.length} editable parts)`);
	}

	function convertSvgToScene() {
		const base = emptyScene('SVG 3D Extrude');
		base.settings = { resolution: 64, edges: 'sharp' };
		const res = applyOps(base, [
			{
				op: 'import_svg',
				id: 'svg_logo',
				svg: svgInput,
				size: 0.65,
				depth: Number(svgDepth) || 0.09,
				bevel: 0.006,
				rounding: 0.005,
				material: { color: svgColor, roughness: 0.3, metalness: 0.2 }
			}
		]);
		if (!res.ok) {
			parseError = res.error;
			return;
		}
		fracturedPreview = false;
		activeClip = '';
		pushEdit(res.scene, `Converted 2D SVG into ${res.scene.parts.length} 3D part(s)`);
	}

	function toggleFracturePreview() {
		fracturedPreview = !fracturedPreview;
		if (currentBuild && viewerApi) {
			viewerApi.loadBuild(currentBuild, fracturedPreview);
			flashStatus(fracturedPreview ? 'Previewing 3D Voronoi fractured debris chunks' : 'Restored intact model view');
		}
	}

	function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
		const copy = new Uint8Array(bytes.byteLength);
		copy.set(bytes);
		const blob = new Blob([copy.buffer], { type: mime });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = filename;
		a.click();
		URL.revokeObjectURL(a.href);
	}

	function downloadGlb() {
		if (!currentScene) return;
		const fullRes = Math.min(currentScene.settings?.resolution ?? 72, 96);
		const b = buildScene(currentScene, { resolution: fullRes });
		const targetBuild = fracturedPreview ? fractureBuild(b, { chunks: 6 }) : b;
		const glb = exportGlb(targetBuild, {
			collision: 'parts',
			naming: 'godot',
			...(fracturedPreview ? { rig: false } : {})
		}).glb;
		const slug = (currentScene.name || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(glb, `${slug}${fracturedPreview ? '-destroyed' : ''}.glb`, 'model/gltf-binary');
		flashStatus(`Exported ${slug}.glb (${(glb.byteLength / 1024).toFixed(0)} KB)`);
	}

	function downloadWebHero() {
		if (!currentScene) return;
		const b = buildScene(currentScene, { resolution: 56 });
		const out = exportWebComponent(b, {
			format: webFormat,
			interaction: webInteraction,
			clip: activeClip || undefined
		});
		downloadBytes(new TextEncoder().encode(out.code), out.filename, 'text/plain;charset=utf-8');
		flashStatus(`Exported ${out.filename} (${webInteraction})`);
	}

	async function copyWebHero() {
		if (!currentScene) return;
		const b = buildScene(currentScene, { resolution: 52 });
		const out = exportWebComponent(b, {
			format: webFormat,
			interaction: webInteraction,
			clip: activeClip || undefined
		});
		await navigator.clipboard.writeText(out.code);
		flashStatus(`Copied ${out.filename} code to clipboard`);
	}

	function downloadSpriteSheet() {
		if (!currentBuild) return;
		const res = bakeSpriteSheet(currentBuild, {
			clips: activeClip ? [activeClip] : undefined,
			frames: activeClip ? 4 : 1,
			directions: 8,
			tileSize: 64,
			pixelArt: true
		});
		const slug = (currentScene?.name || 'sprite').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(res.png, `${slug}-spritesheet.png`, 'image/png');
		if (res.normalPng) {
			setTimeout(() => downloadBytes(res.normalPng!, `${slug}-spritesheet_n.png`, 'image/png'), 220);
		}
		flashStatus(`Baked 8-dir sprite sheet (${res.width}×${res.height}px) + 2D normal map`);
	}

	function downloadClayJson() {
		if (!currentScene) return;
		const slug = (currentScene.name || 'scene').toLowerCase().replace(/[^a-z0-9]+/g, '-');
		downloadBytes(new TextEncoder().encode(sceneJson), `${slug}.clay.json`, 'application/json');
		flashStatus(`Downloaded ${slug}.clay.json`);
	}

	function downloadPrefab() {
		if (!currentScene) return;
		const fullRes = Math.min(currentScene.settings?.resolution ?? 68, 88);
		const b = buildScene(currentScene, { resolution: fullRes });
		const res = exportPrefab(b, { engine: prefabEngine });
		res.files.forEach((f, idx) => {
			setTimeout(() => {
				const bytes = typeof f.content === 'string' ? new TextEncoder().encode(f.content) : f.content;
				const mime = f.filename.endsWith('.glb') ? 'model/gltf-binary' : 'text/plain;charset=utf-8';
				downloadBytes(bytes, f.filename, mime);
			}, idx * 180);
		});
		flashStatus(
			`Exported ${prefabEngine.toUpperCase()} playable ${res.kind} prefab (${res.files.map((f) => f.filename).join(', ')})`
		);
	}

	async function shareSceneUrl() {
		try {
			const encoded = btoa(encodeURIComponent(sceneJson));
			const url = `${SITE_URL}/play#s=${encoded}`;
			window.history.replaceState(null, '', `#s=${encoded}`);
			await navigator.clipboard.writeText(url);
			flashStatus('Shareable scene link copied to clipboard');
		} catch {
			flashStatus('Scene too large for URL hash — use Download .clay.json');
		}
	}

	async function copyMcpCommand() {
		const snippet = JSON.stringify(
			{
				tool: 'generate_part',
				arguments: {
					scene: selectedTemplateId,
					id: byokPartId,
					prompt: byokPrompt,
					provider: byokProvider,
					...(byokProvider === 'local' ? { endpoint: byokEndpoint } : { api_key: byokKey || '<YOUR_API_KEY>' }),
					attach: { to: byokAttachTo, side: 'front', embed: 0.2 }
				}
			},
			null,
			2
		);
		await navigator.clipboard.writeText(snippet);
		flashStatus('Copied generate_part MCP payload');
	}

	$effect(() => {
		const opts = {
			wire: showWire,
			partColors: showPartColors,
			sockets: showSockets,
			bounds: showBounds,
			clip: activeClip,
			paused: isPaused,
			speed
		};
		if (viewerApi) {
			viewerApi.setOptions(opts);
		}
	});

	onMount(() => {
		if (!viewportEl) return;

		const initW = Math.max(320, viewportEl.clientWidth || 640);
		const initH = Math.max(320, viewportEl.clientHeight || 480);

		const renderer = new THREE.WebGLRenderer({ antialias: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		renderer.setSize(initW, initH);
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.shadowMap.enabled = true;
		viewportEl.appendChild(renderer.domElement);

		const scene3d = new THREE.Scene();
		scene3d.background = new THREE.Color(0xf4f6f8);
		scene3d.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

		const camera = new THREE.PerspectiveCamera(35, initW / initH, 0.01, 200);
		camera.position.set(1.6, 1.2, 2.2);

		const controls = new OrbitControls(camera, renderer.domElement);
		controls.enableDamping = true;
		controls.dampingFactor = 0.06;
		controls.target.set(0, 0.55, 0);

		const sun = new THREE.DirectionalLight(0xffffff, 2.0);
		sun.position.set(2.5, 4.5, 3.0);
		sun.castShadow = true;
		scene3d.add(sun);

		const ground = new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.ShadowMaterial({ opacity: 0.18 }));
		ground.rotation.x = -Math.PI / 2;
		ground.receiveShadow = true;
		scene3d.add(ground);

		const grid = new THREE.GridHelper(12, 48, 0xc9d0d7, 0xe2e6ea);
		scene3d.add(grid);

		const gltfLoader = new GLTFLoader();
		let modelRoot: THREE.Group | null = null;
		let colliderGroup: THREE.Group | null = null;
		let socketGroup: THREE.Group | null = null;
		let mixer: THREE.AnimationMixer | null = null;
		let gltfClips: THREE.AnimationClip[] = [];
		let viewportVisible = true;

		let curOpts = {
			wire: showWire,
			partColors: showPartColors,
			sockets: showSockets,
			bounds: showBounds,
			clip: activeClip,
			paused: isPaused,
			speed
		};

		const PART_PALETTE = [
			new THREE.Color('#2563eb'),
			new THREE.Color('#dc2626'),
			new THREE.Color('#16a34a'),
			new THREE.Color('#d97706'),
			new THREE.Color('#9333ea'),
			new THREE.Color('#0891b2'),
			new THREE.Color('#db2777'),
			new THREE.Color('#4f46e5')
		];

		function syncClipPlayback() {
			if (!mixer) return;
			mixer.stopAllAction();
			if (!curOpts.clip || !gltfClips.length) return;
			const found = gltfClips.find((c) => c.name === curOpts.clip) ?? gltfClips[0];
			if (found) {
				const action = mixer.clipAction(found);
				action.play();
			}
		}

		function applyVisualFlags() {
			if (modelRoot) {
				let meshIdx = 0;
				modelRoot.traverse((obj: any) => {
					if (obj.isMesh && obj.material) {
						const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
						for (const mat of mats) {
							mat.wireframe = curOpts.wire;
							if (!mat.userData.origVertexColors) {
								mat.userData.origVertexColors = mat.vertexColors;
								mat.userData.origColor = mat.color.clone();
							}
							if (curOpts.partColors) {
								mat.vertexColors = false;
								mat.color.copy(PART_PALETTE[meshIdx % PART_PALETTE.length]);
							} else {
								mat.vertexColors = mat.userData.origVertexColors;
								mat.color.copy(mat.userData.origColor);
							}
							mat.needsUpdate = true;
						}
						meshIdx++;
					}
				});
			}
			if (colliderGroup) colliderGroup.visible = curOpts.bounds;
			if (socketGroup) socketGroup.visible = curOpts.sockets;
		}

		function loadBuild(b: Build, fractured: boolean) {
			const renderBuild = fractured ? fractureBuild(b, { chunks: 6 }) : b;
			// If fractured, slightly separate chunks outward so fracture seams are clearly visible
			if (fractured) {
				const cx = (renderBuild.min[0] + renderBuild.max[0]) * 0.5;
				const cy = (renderBuild.min[1] + renderBuild.max[1]) * 0.5;
				const cz = (renderBuild.min[2] + renderBuild.max[2]) * 0.5;
				for (const m of renderBuild.meshes) {
					let mx = 0, my = 0, mz = 0;
					const vn = m.positions.length / 3 || 1;
					for (let i = 0; i < m.positions.length; i += 3) {
						mx += m.positions[i];
						my += m.positions[i + 1];
						mz += m.positions[i + 2];
					}
					const dx = (mx / vn - cx) * 0.18;
					const dy = Math.max(0, (my / vn - cy) * 0.18);
					const dz = (mz / vn - cz) * 0.18;
					for (let i = 0; i < m.positions.length; i += 3) {
						m.positions[i] += dx;
						m.positions[i + 1] += dy;
						m.positions[i + 2] += dz;
					}
				}
			}

			const glbBytes = exportGlb(renderBuild, {
				collision: 'parts',
				naming: 'godot',
				...(fractured ? { rig: false } : {})
			}).glb;

			const ab = glbBytes.buffer.slice(glbBytes.byteOffset, glbBytes.byteOffset + glbBytes.byteLength) as ArrayBuffer;
			gltfLoader.parse(
				ab,
				'',
				(gltf) => {
					if (modelRoot) scene3d.remove(modelRoot);
					if (colliderGroup) scene3d.remove(colliderGroup);
					if (socketGroup) scene3d.remove(socketGroup);
					mixer = null;

					modelRoot = gltf.scene;
					colliderGroup = new THREE.Group();
					socketGroup = new THREE.Group();

					const toExtractColliders: THREE.Object3D[] = [];
					modelRoot.traverse((node: any) => {
						if (typeof node.name === 'string' && node.name.endsWith('-convcolonly')) {
							toExtractColliders.push(node);
						} else if (typeof node.name === 'string' && node.name.startsWith('SOCKET_')) {
							const axes = new THREE.AxesHelper(0.14);
							const dotMesh = new THREE.Mesh(
								new THREE.SphereGeometry(0.022, 12, 12),
								new THREE.MeshBasicMaterial({ color: 0xe11d48 })
							);
							node.add(axes);
							node.add(dotMesh);
							axes.visible = curOpts.sockets;
							dotMesh.visible = curOpts.sockets;
						} else if (node.isMesh) {
							node.castShadow = true;
							node.receiveShadow = true;
						}
					});

					for (const colNode of toExtractColliders) {
						colNode.parent?.remove(colNode);
						colNode.traverse((c: any) => {
							if (c.isMesh) {
								c.material = new THREE.MeshBasicMaterial({ color: 0x0891b2, wireframe: true });
							}
						});
						colliderGroup.add(colNode);
					}

					scene3d.add(modelRoot);
					scene3d.add(colliderGroup);
					scene3d.add(socketGroup);

					// Frame camera target nicely on model height
					const box = new THREE.Box3().setFromObject(modelRoot);
					if (isFinite(box.min.y) && isFinite(box.max.y)) {
						const h = Math.max(0.2, box.max.y - box.min.y);
						controls.target.set(0, h * 0.48, 0);
					}

					gltfClips = gltf.animations ?? [];
					if (gltfClips.length && !fractured) {
						mixer = new THREE.AnimationMixer(modelRoot);
						syncClipPlayback();
					}
					applyVisualFlags();
				},
				(err) => {
					parseError = err instanceof Error ? err.message : String(err);
				}
			);
		}

		function setOptions(opts: typeof curOpts) {
			const prevClip = curOpts.clip;
			curOpts = opts;
			if (modelRoot) {
				modelRoot.traverse((n: any) => {
					if (n.parent?.name?.startsWith('SOCKET_')) n.visible = opts.sockets;
				});
			}
			applyVisualFlags();
			if (opts.clip !== prevClip) syncClipPlayback();
		}

		viewerApi = { loadBuild, setOptions };

		// Initialize scene from URL hash (#s=...) or template query (?template=...)
		const hash = window.location.hash;
		const queryTpl = new URLSearchParams(window.location.search).get('template');
		if (hash.startsWith('#s=')) {
			try {
				const decoded = decodeURIComponent(atob(hash.slice(3)));
				const parsed = JSON.parse(decoded);
				sceneJson = JSON.stringify(parsed, null, 2);
				activeClip = parsed.clips?.[0]?.id ?? '';
				compileAndRender(sceneJson);
			} catch {
				selectTemplate('knight');
			}
		} else if (queryTpl) {
			selectTemplate(data.templates.some((t) => t.id === queryTpl) ? queryTpl : 'knight');
		} else if (hash.startsWith('#template=')) {
			const tid = decodeURIComponent(hash.slice('#template='.length));
			selectTemplate(data.templates.some((t) => t.id === tid) ? tid : 'knight');
		} else {
			selectTemplate('knight');
		}

		let pointerNX = 0;
		let pointerNY = 0;
		const onPointerMove = (e: PointerEvent) => {
			if (!viewportEl) return;
			const rect = viewportEl.getBoundingClientRect();
			pointerNX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
			pointerNY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
		};
		viewportEl.addEventListener('pointermove', onPointerMove, { passive: true });

		let lastTime = performance.now();
		renderer.setAnimationLoop((now: number) => {
			if (!viewportVisible || document.hidden) {
				lastTime = now;
				return;
			}
			const dt = Math.min(0.05, (now - lastTime) / 1000);
			lastTime = now;
			if (mixer && !curOpts.paused) {
				mixer.update(dt * curOpts.speed);
			}
			if (modelRoot) {
				if (liveHeroTilt) {
					modelRoot.rotation.y += (pointerNX * 0.55 - modelRoot.rotation.y) * 0.08;
					modelRoot.rotation.x += (pointerNY * 0.25 - modelRoot.rotation.x) * 0.08;
				} else {
					modelRoot.rotation.y *= 0.85;
					modelRoot.rotation.x *= 0.85;
				}
			}
			controls.update();
			renderer.render(scene3d, camera);
		});

		const onResize = () => {
			if (!viewportEl) return;
			const w = Math.max(320, viewportEl.clientWidth || 640);
			const h = Math.max(320, viewportEl.clientHeight || 480);
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			renderer.setSize(w, h);
		};
		window.addEventListener('resize', onResize);
		const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
		ro?.observe(viewportEl);

		const io =
			typeof IntersectionObserver !== 'undefined'
				? new IntersectionObserver((entries) => {
						viewportVisible = entries.some((e) => e.isIntersecting);
					})
				: null;
		io?.observe(viewportEl);

		return () => {
			viewportEl?.removeEventListener('pointermove', onPointerMove);
			window.removeEventListener('resize', onResize);
			ro?.disconnect();
			io?.disconnect();
			renderer.setAnimationLoop(null);
			renderer.dispose();
		};
	});

	const pageTitle = '3D Playground — Clayform real-time SDF, SVG-to-3D, Web Hero, R3F, Threlte & Game Prefab Studio';
	const pageDesc =
		'Zero-install browser 3D studio powered by @s1444/clayform/browser. Build SDF meshes, convert 2D SVGs to 3D, expand 7 parametric macros, bake 8-direction sprite sheets, and export glTF (.glb), Godot (.tscn + .gd), Unity (.cs), Svelte, React, R3F, or Threlte components.';
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDesc} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDesc} />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDesc} />
</svelte:head>

<main id="main" class="play-wrap" data-state={buildState}>
	<header class="play-top">
		<div>
			<h1>Interactive 3D Studio</h1>
			<p>
				Powered live by <code>@s1444/clayform/browser</code>: real SDF meshing, procedural IK &amp; animations, SVG-to-3D extrusion,
				8-direction sprite baking, Voronoi fracture, Godot/Unity prefabs, and Svelte / React / R3F / Threlte export.
			</p>
		</div>
		<div class="top-actions">
			<button type="button" class="btn primary" data-agent-action="export-glb" onclick={downloadGlb}>Download .glb</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'web'}
				data-agent-action="toggle-web-export"
				onclick={() => toggleDrawer('web')}
			>
				Web / R3F / Threlte
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'prefab'}
				data-agent-action="toggle-prefab-export"
				onclick={() => toggleDrawer('prefab')}
			>
				Godot / Unity Prefab
			</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'svg'}
				data-agent-action="toggle-svg-to-3d"
				onclick={() => toggleDrawer('svg')}
			>
				SVG → 3D
			</button>
			<button type="button" class="btn" data-agent-action="bake-spritesheet" onclick={downloadSpriteSheet}>
				2.5D Sprite Sheet
			</button>
			<button type="button" class="btn" data-agent-action="share-url" onclick={shareSceneUrl}>Share Link</button>
			<button
				type="button"
				class="btn"
				aria-pressed={activeDrawer === 'byok'}
				data-agent-action="toggle-byok"
				onclick={() => toggleDrawer('byok')}
			>
				AI Mesh (Local / BYOK)
			</button>
		</div>
	</header>

	{#if statusNotice}
		<div class="notice" role="status" aria-live="polite">{statusNotice}</div>
	{/if}

	{#if activeDrawer === 'web'}
		<section class="byok-panel" aria-label="Export Interactive Web Component">
			<div class="byok-head">
				<h2>Export Interactive 3D Hero Component (<code>export_web</code>)</h2>
				<span class="badge">Zero Runtime Server Cost · CWV Ready</span>
			</div>
			<p>
				Generate a drop-in Svelte 5, Threlte, React / Next.js (<code>'use client'</code>), React Three Fiber, or Custom Element HTML
				snippet with embedded <code>.glb</code>, <code>IntersectionObserver</code> auto-pause, and <code>prefers-reduced-motion</code>
				support.
			</p>
			<div class="byok-grid">
				<label>
					<span>Target Framework</span>
					<select bind:value={webFormat}>
						<option value="svelte">Svelte 5 Standalone (.svelte)</option>
						<option value="threlte">Threlte Canvas Group (.threlte.svelte)</option>
						<option value="react">React / Next.js Standalone (.tsx)</option>
						<option value="r3f">React Three Fiber Group (.r3f.tsx)</option>
						<option value="html">Plain HTML Custom Element (.html)</option>
					</select>
				</label>
				<label>
					<span>Hero Interaction Preset</span>
					<select bind:value={webInteraction}>
						<option value="cursor-follow">Cursor Follow (Smooth Tilt)</option>
						<option value="scroll-rotate">Scroll Turntable (360° on Scroll)</option>
						<option value="hover-bounce">Hover Bounce + Gentle Spin</option>
						<option value="exploded">Exploded Parts View (Hover / Scroll)</option>
						<option value="orbit">Continuous Turntable</option>
					</select>
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="download-web-component" onclick={downloadWebHero}>
					Download
					{webFormat === 'threlte'
						? '.threlte.svelte'
						: webFormat === 'r3f'
							? '.r3f.tsx'
							: webFormat === 'svelte'
								? '.svelte'
								: webFormat === 'react'
									? '.tsx'
									: '.html'}
				</button>
				<button type="button" class="btn" data-agent-action="copy-web-component" onclick={copyWebHero}>Copy Component Code</button>
				<button type="button" class="btn" onclick={downloadClayJson}>Download .clay.json</button>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'prefab'}
		<section class="byok-panel" aria-label="Export Playable Game Engine Prefab">
			<div class="byok-head">
				<h2>Export Playable Game Prefab &amp; Controller (<code>export_prefab</code>)</h2>
				<span class="badge">Anti-Foot-Slide Walk Speed · Socket Helpers</span>
			</div>
			<p>
				Export a ready-to-play <code>.glb</code> together with a Godot 4 <code>.tscn</code> scene + <code>.gd</code> GDScript controller
				(<code>CharacterBody3D</code> / <code>RigidBody3D</code> + <code>CapsuleShape3D</code>) or a Unity C#
				<code>CharacterController</code> script calibrated to Clayform's planted gait speed.
			</p>
			<div class="byok-grid">
				<label>
					<span>Game Engine</span>
					<select bind:value={prefabEngine}>
						<option value="godot">Godot 4 (.glb + .tscn + .gd controller)</option>
						<option value="unity">Unity (.glb + Controller.cs MonoBehaviour)</option>
					</select>
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="download-prefab" onclick={downloadPrefab}>
					Download {prefabEngine === 'godot' ? 'Godot 4 Prefab Bundle' : 'Unity Prefab Bundle'}
				</button>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'svg'}
		<section class="byok-panel" aria-label="Convert 2D SVG to 3D">
			<div class="byok-head">
				<h2>2D SVG Logo / Icon → Beveled 3D Mesh (<code>import_svg</code>)</h2>
				<span class="badge">Auto Hole-Carving + Bevel</span>
			</div>
			<p>
				Paste any <code>&lt;svg&gt;</code> icon, brand mark, or path string. Inner contours automatically carve real holes.
			</p>
			<div class="byok-grid">
				<label style="grid-column: span 2;">
					<span>SVG Markup or Path <code>d="..."</code></span>
					<textarea class="svg-box" rows="3" bind:value={svgInput}></textarea>
				</label>
				<label>
					<span>Extrude Depth (m) &amp; Color</span>
					<div class="inline-inputs">
						<input type="number" step="0.01" min="0.02" max="1" bind:value={svgDepth} />
						<input type="color" bind:value={svgColor} style="padding: 2px; height: 38px;" />
					</div>
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" data-agent-action="convert-svg" onclick={convertSvgToScene}>
					Extrude SVG in 3D
				</button>
				<button
					type="button"
					class="chip"
					onclick={() => {
						svgInput = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="18"/></svg>`;
						convertSvgToScene();
					}}>Sample: Ring Badge (Hole Carve)</button
				>
				<button
					type="button"
					class="chip"
					onclick={() => {
						svgInput = `<svg viewBox="0 0 100 100"><path d="M50 8 L86 24 V52 C86 74 70 88 50 95 C30 88 14 74 14 52 V24 Z"/><circle cx="50" cy="48" r="14"/></svg>`;
						convertSvgToScene();
					}}>Sample: Emblem Shield</button
				>
			</div>
		</section>
	{/if}

	{#if activeDrawer === 'byok'}
		<section class="byok-panel" aria-label="Local and BYOK 3D Mesh Generator">
			<div class="byok-head">
				<h2>Hybrid AI Mesh + Procedural Rig Bridge (<code>generate_part</code>)</h2>
				<span class="badge">Free Local GPU or Bring-Your-Own-Key</span>
			</div>
			<p>
				Generate an organic 3D part using a free local open-weight model (TRELLIS / Hunyuan3D / TripoSR) or your own Meshy / Tripo3D API
				key, and attach it directly onto a rigged Clayform character. Keys stay strictly on your machine.
			</p>
			<div class="byok-grid">
				<label>
					<span>Provider</span>
					<select bind:value={byokProvider}>
						<option value="local">Local Open-Weight Server (Free, $0)</option>
						<option value="meshy">Meshy API (BYOK — Your Own Key)</option>
						<option value="tripo">Tripo3D API (BYOK — Your Own Key)</option>
					</select>
				</label>
				{#if byokProvider === 'local'}
					<label>
						<span>Local Endpoint URL</span>
						<input type="url" bind:value={byokEndpoint} placeholder="http://127.0.0.1:8000" />
					</label>
				{:else}
					<label>
						<span>Your {byokProvider === 'meshy' ? 'Meshy' : 'Tripo3D'} API Key (BYOK)</span>
						<input type="password" bind:value={byokKey} placeholder="Enter your personal API key..." />
					</label>
				{/if}
				<label>
					<span>Part ID &amp; Attach Target</span>
					<div class="inline-inputs">
						<input type="text" bind:value={byokPartId} placeholder="part_id" />
						<input type="text" bind:value={byokAttachTo} placeholder="attach to (e.g. head)" />
					</div>
				</label>
				<label>
					<span>3D Prompt</span>
					<input type="text" bind:value={byokPrompt} placeholder="ornate dragon-crest shield" />
				</label>
			</div>
			<div class="byok-foot">
				<button type="button" class="btn primary" onclick={copyMcpCommand}>Copy MCP Tool Call</button>
				<span class="hint">Run in Claude Code / Cursor via <code>generate_part</code> — zero platform fees.</span>
			</div>
		</section>
	{/if}

	<div class="workspace">
		<section class="editor-pane" aria-label="Scene editor">
			<div class="pane-bar">
				<label class="tpl-select">
					<span>Template ({data.templates.length})</span>
					<select
						data-agent-action="select-template"
						value={selectedTemplateId}
						onchange={(e) => selectTemplate((e.currentTarget as HTMLSelectElement).value, true)}
					>
						{#each data.templates as t (t.id)}
							<option value={t.id}>{t.id} — {t.title}</option>
						{/each}
					</select>
				</label>
				<div class="undo-group">
					{#if stats.fixCount > 0}
						<button type="button" class="btn sm primary" data-agent-action="auto-fix" onclick={runAutoFix}>
							Auto-Fix ({stats.fixCount})
						</button>
					{/if}
					<button type="button" class="btn sm" disabled={!undoStack.length} onclick={undo}>Undo</button>
					<button type="button" class="btn sm" disabled={!redoStack.length} onclick={redo}>Redo</button>
				</div>
			</div>

			<div class="presets-bar">
				<span class="preset-label">Agent edits:</span>
				<button type="button" class="chip" data-agent-action="preset-goblin" onclick={() => applyPreset('goblin')}>
					Goblin from Biped
				</button>
				<button type="button" class="chip" data-agent-action="preset-sockets" onclick={() => applyPreset('sockets')}>
					+ Socket
				</button>
				<button type="button" class="chip" data-agent-action="preset-palette" onclick={() => applyPreset('cyberpunk')}>
					Recolor
				</button>
				<button type="button" class="chip" data-agent-action="preset-actions" onclick={() => applyPreset('actions')}>
					+ Action Clips
				</button>
			</div>

			<div class="presets-bar">
				<span class="preset-label">Parametric macros:</span>
				<button type="button" class="chip" data-agent-action="macro-ui-icon" onclick={() => insertMacro('ui_3d_icon')}>
					+ SaaS 3D Icon
				</button>
				<button type="button" class="chip" data-agent-action="macro-biome" onclick={() => insertMacro('biome_tile')}>
					+ Biome Tile
				</button>
				<button type="button" class="chip" data-agent-action="macro-building" onclick={() => insertMacro('building')}>
					+ Building
				</button>
				<button type="button" class="chip" data-agent-action="macro-vehicle" onclick={() => insertMacro('vehicle')}>
					+ Vehicle
				</button>
				<button type="button" class="chip" data-agent-action="macro-foliage" onclick={() => insertMacro('foliage')}>
					+ Foliage
				</button>
				<button type="button" class="chip" data-agent-action="macro-weapon" onclick={() => insertMacro('weapon')}>
					+ Weapon
				</button>
				<button type="button" class="chip" data-agent-action="macro-wall" onclick={() => insertMacro('modular_wall')}>
					+ Dungeon Wall
				</button>
			</div>

			<textarea
				class="json-input"
				aria-label="Clayform scene JSON document"
				spellcheck="false"
				bind:value={sceneJson}
				oninput={(e) => scheduleCompile((e.currentTarget as HTMLTextAreaElement).value)}
			></textarea>

			{#if parseError}
				<p class="error-box" role="alert">{parseError}</p>
			{/if}
		</section>

		<section class="viewer-pane" aria-label="3D viewport and diagnostics">
			<div class="viewer-toolbar">
				<div class="toggle-group">
					<button
						type="button"
						class="btn sm"
						aria-pressed={liveHeroTilt}
						data-agent-action="toggle-hero-tilt"
						onclick={() => (liveHeroTilt = !liveHeroTilt)}
					>
						Cursor Tilt
					</button>
					<button type="button" class="btn sm" aria-pressed={showWire} onclick={() => (showWire = !showWire)}>Wireframe</button>
					<button type="button" class="btn sm" aria-pressed={showPartColors} onclick={() => (showPartColors = !showPartColors)}>
						Mesh IDs
					</button>
					<button type="button" class="btn sm" aria-pressed={showSockets} onclick={() => (showSockets = !showSockets)}>
						Sockets ({stats.sockets.length})
					</button>
					<button type="button" class="btn sm" aria-pressed={showBounds} onclick={() => (showBounds = !showBounds)}>
						Colliders
					</button>
					<button
						type="button"
						class="btn sm"
						aria-pressed={fracturedPreview}
						data-agent-action="toggle-fracture"
						onclick={toggleFracturePreview}
					>
						Voronoi Fracture
					</button>
				</div>

				{#if stats.clips.length && !fracturedPreview}
					<div class="clip-group">
						<select aria-label="Animation clip" bind:value={activeClip}>
							<option value="">Rest Pose</option>
							{#each stats.clips as c (c)}
								<option value={c}>Clip: {c}</option>
							{/each}
						</select>
						<button type="button" class="btn sm" onclick={() => (isPaused = !isPaused)}>
							{isPaused ? 'Play' : 'Pause'}
						</button>
						<button
							type="button"
							class="btn sm"
							onclick={() => (speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : speed === 0.25 ? 2 : 1)}
						>
							{speed}x
						</button>
					</div>
				{/if}
			</div>

			<div class="viewport" bind:this={viewportEl}></div>

			<div class="diagnostics">
				<div class="stats-row">
					<span><strong>{stats.parts}</strong> parts ({stats.mirrored} mirrored)</span>
					<span>·</span>
					<span><strong>{stats.triangles.toLocaleString('en')}</strong> SDF tris</span>
					<span>·</span>
					<span>built in <strong>{stats.buildMs} ms</strong></span>
					<span>·</span>
					<span><strong>{stats.sockets.length}</strong> sockets</span>
					<span>·</span>
					<span><strong>{stats.clips.length}</strong> clips</span>
				</div>
				{#each stats.issues as iss, i (i)}
					<p class="issue {iss.severity}">{iss.text}</p>
				{/each}
			</div>
		</section>
	</div>
</main>

<style>
	.play-wrap {
		max-width: 1360px;
		margin: 0 auto;
		padding: var(--s5);
	}
	.play-top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s4);
		margin-bottom: var(--s4);
	}
	h1 {
		margin: 0;
		font-size: clamp(26px, 3.6vw, 36px);
		letter-spacing: -0.02em;
	}
	.play-top p {
		margin: var(--s1) 0 0;
		color: var(--ink-2);
		max-width: 68ch;
		font-size: 15px;
	}
	.top-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s2);
	}
	.btn {
		font: inherit;
		font-size: 14px;
		font-weight: 600;
		min-height: 40px;
		padding: 0 var(--s4);
		border: 1px solid var(--line-strong);
		background: var(--paper);
		color: var(--ink);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.btn:hover:not(:disabled) {
		background: var(--wash);
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}
	.btn.primary {
		background: var(--blue);
		border-color: var(--blue);
		color: #fff;
	}
	.btn.primary:hover {
		background: #15317a;
	}
	.btn[aria-pressed='true'] {
		background: var(--blue-wash);
		border-color: var(--blue);
		color: var(--blue);
	}
	.btn.sm {
		min-height: 36px;
		padding: 0 var(--s3);
		font-size: 13px;
	}
	.notice {
		background: var(--ok-wash);
		color: var(--ok-ink);
		border: 1px solid #bfdcc9;
		border-radius: var(--radius);
		padding: var(--s2) var(--s4);
		font-size: 14px;
		font-weight: 600;
		margin-bottom: var(--s4);
	}
	.byok-panel {
		background: var(--wash);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		padding: var(--s4);
		margin-bottom: var(--s4);
	}
	.byok-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s2);
	}
	.byok-head h2 {
		margin: 0;
		font-size: 18px;
	}
	.badge {
		font-family: var(--mono);
		font-size: 12px;
		background: var(--ok-wash);
		color: var(--ok-ink);
		padding: 2px 8px;
		border-radius: 4px;
	}
	.byok-panel p {
		margin: var(--s2) 0 var(--s3);
		font-size: 14px;
		color: var(--ink-2);
	}
	.byok-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: var(--s3);
	}
	.byok-grid label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 13px;
		font-weight: 600;
	}
	.byok-grid input,
	.byok-grid select,
	.svg-box {
		font: inherit;
		font-size: 13.5px;
		min-height: 38px;
		padding: 6px var(--s3);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--paper);
	}
	.svg-box {
		font-family: var(--mono);
		font-size: 12px;
	}
	.inline-inputs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--s2);
	}
	.byok-foot {
		margin-top: var(--s3);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s2);
	}
	.hint {
		font-size: 13px;
		color: var(--ink-3);
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		gap: var(--s4);
		align-items: stretch;
	}
	.editor-pane,
	.viewer-pane {
		min-width: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--paper);
		display: flex;
		flex-direction: column;
	}
	.pane-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s2);
		padding: var(--s3);
		border-bottom: 1px solid var(--line);
		background: var(--wash);
	}
	.tpl-select {
		display: flex;
		align-items: center;
		gap: var(--s2);
		font-size: 13.5px;
		font-weight: 600;
		flex: 1;
		min-width: 0;
	}
	.tpl-select select {
		font: inherit;
		font-size: 14px;
		min-height: 38px;
		padding: 0 var(--s3);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--paper);
		flex: 1;
		min-width: 0;
	}
	.undo-group {
		display: flex;
		gap: var(--s1);
	}
	.presets-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s2);
		padding: var(--s2) var(--s3);
		border-bottom: 1px solid var(--line);
	}
	.preset-label {
		font-size: 12.5px;
		color: var(--ink-3);
		font-weight: 600;
	}
	.chip {
		font: inherit;
		font-size: 12.5px;
		padding: 4px 10px;
		min-height: 32px;
		border: 1px solid var(--blue-line);
		background: var(--blue-wash);
		color: var(--blue);
		font-weight: 600;
		border-radius: 999px;
		cursor: pointer;
	}
	.chip:hover {
		background: #dce5f7;
	}
	.json-input {
		flex: 1;
		width: 100%;
		min-height: 460px;
		border: 0;
		padding: var(--s3);
		font-family: var(--mono);
		font-size: 12.5px;
		line-height: 1.5;
		color: var(--ink);
		background: var(--paper);
		resize: vertical;
	}
	.json-input:focus {
		outline: none;
	}
	.error-box {
		margin: 0;
		padding: var(--s2) var(--s3);
		background: #fef2f2;
		color: #991b1b;
		border-top: 1px solid #fecaca;
		font-family: var(--mono);
		font-size: 12px;
		white-space: pre-wrap;
	}
	.viewer-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s2);
		padding: var(--s3);
		border-bottom: 1px solid var(--line);
		background: var(--wash);
	}
	.toggle-group,
	.clip-group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s1);
	}
	.clip-group select {
		font: inherit;
		font-size: 13px;
		min-height: 36px;
		padding: 0 var(--s2);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--paper);
	}
	.viewport {
		width: 100%;
		height: 500px;
		position: relative;
		background: #f4f6f8;
	}
	.diagnostics {
		padding: var(--s3);
		border-top: 1px solid var(--line);
		background: var(--wash);
		font-size: 13px;
	}
	.stats-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s2);
		color: var(--ink-2);
		font-family: var(--mono);
		font-size: 12.5px;
	}
	.issue {
		margin: var(--s2) 0 0;
		padding: 4px 8px;
		border-radius: 4px;
		font-size: 12.5px;
	}
	.issue.ok {
		background: var(--ok-wash);
		color: var(--ok-ink);
	}
	.issue.warn {
		background: #fef3c7;
		color: #92400e;
	}
	.issue.error {
		background: #fee2e2;
		color: #991b1b;
	}
	@media (max-width: 960px) {
		.workspace {
			grid-template-columns: minmax(0, 1fr);
		}
		.viewport {
			height: 380px;
		}
		.json-input {
			min-height: 320px;
		}
	}
	@media (max-width: 640px) {
		.play-wrap {
			padding: var(--s4);
		}
		.top-actions {
			width: 100%;
		}
		.top-actions .btn {
			flex: 1;
		}
	}
</style>
