/**
 * Web Component, Svelte 5, and React / Next.js 3D Hero Exporters (`exportWebComponent`).
 *
 * Lets AI website builders (Cursor, Claude Code, SvelteKit, Next.js, Astro, plain HTML)
 * drop a 3D Clayform model directly into a landing page with built-in Web Hero
 * interactions (`orbit`, `cursor-follow`, `scroll-rotate`, `hover-bounce`, `exploded`),
 * `IntersectionObserver` auto-pause (CWV friendly), and `prefers-reduced-motion` compliance.
 */

import type { Build } from '../core/build.js';
import { exportGlb, type GlbOptions } from './gltf.js';

export type WebExportFormat = 'html' | 'svelte' | 'react' | 'r3f' | 'threlte';
export type WebInteractionPreset = 'orbit' | 'cursor-follow' | 'scroll-rotate' | 'hover-bounce' | 'exploded';

export interface WebExportOptions {
	format: WebExportFormat;
	/** Component / custom element identifier (default derived from scene name). */
	componentName?: string;
	/** Built-in web hero interaction preset (default "cursor-follow"). */
	interaction?: WebInteractionPreset;
	/** Default animation clip to play if present (e.g. "idle" or "walk"). */
	clip?: string;
	/** Canvas background CSS color or "transparent" (default "transparent"). */
	background?: string;
	/** Auto-turntable speed in rad/s when idle (default 0.35; 0 disables). */
	autoRotate?: number;
	/** Embed `.glb` as base64 data URI so the output is 100% single-file drop-in (default true). */
	embedGlb?: boolean;
	/** External `.glb` URL path when `embedGlb: false` (e.g. "/models/hero.glb"). */
	glbUrl?: string;
	/** Optional glTF export options (shading, outline, bakeAo). */
	glbOptions?: GlbOptions;
}

export interface WebExportResult {
	format: WebExportFormat;
	filename: string;
	code: string;
	glbBytes: Uint8Array;
}

function toBase64(bytes: Uint8Array): string {
	let binary = '';
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk) {
		binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
	}
	if (typeof btoa === 'function') return btoa(binary);
	const bufCtor = (globalThis as { Buffer?: { from: (b: Uint8Array) => { toString: (enc: string) => string } } }).Buffer;
	return bufCtor ? bufCtor.from(bytes).toString('base64') : '';
}

function toPascalCase(name: string): string {
	const cleaned = name
		.replace(/[^a-zA-Z0-9]+/g, ' ')
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
		.join('');
	return cleaned && /^[A-Za-z]/.test(cleaned) ? cleaned : `Clayform${cleaned || 'Model'}`;
}

function toKebabCase(name: string): string {
	const slug = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return slug.includes('-') ? slug : `clayform-${slug || 'model'}`;
}

/** Shared runtime logic embedded inside generated Svelte/React/WebComponent files. */
function viewerBootBody(srcExpr: string, opts: { interaction: WebInteractionPreset; clip: string; bg: string; autoRotate: number }): string {
	return `
	const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: ${opts.bg === 'transparent'} });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	container.appendChild(renderer.domElement);

	const scene = new THREE.Scene();
	${opts.bg !== 'transparent' ? `scene.background = new THREE.Color(${JSON.stringify(opts.bg)});` : ''}

	const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 100);
	const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
	keyLight.position.set(2.4, 4.2, 3.2);
	const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.9);
	fillLight.position.set(-2.5, 1.8, -1.5);
	const ambLight = new THREE.AmbientLight(0xffffff, 0.65);
	scene.add(keyLight, fillLight, ambLight);

	const pivot = new THREE.Group();
	scene.add(pivot);

	let mixer = null;
	const childRest = [];
	let pointerX = 0, pointerY = 0, hovered = false, scrollProgress = 0, visible = true;

	const resize = () => {
		const w = Math.max(64, container.clientWidth || 320);
		const h = Math.max(64, container.clientHeight || 320);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		renderer.setSize(w, h, false);
	};
	resize();
	const ro = new ResizeObserver(resize);
	ro.observe(container);

	const io = new IntersectionObserver((entries) => {
		visible = entries.some((e) => e.isIntersecting);
	});
	io.observe(container);

	const onPointerMove = (e) => {
		const rect = container.getBoundingClientRect();
		pointerX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
		pointerY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
	};
	const onScroll = () => {
		const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
		scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
	};
	const onEnter = () => { hovered = true; };
	const onLeave = () => { hovered = false; pointerX = 0; pointerY = 0; };

	window.addEventListener('pointermove', onPointerMove, { passive: true });
	window.addEventListener('scroll', onScroll, { passive: true });
	container.addEventListener('pointerenter', onEnter);
	container.addEventListener('pointerleave', onLeave);

	const loader = new GLTFLoader();
	loader.load(${srcExpr}, (gltf) => {
		const root = gltf.scene;
		const box = new THREE.Box3().setFromObject(root);
		const center = box.getCenter(new THREE.Vector3());
		const size = box.getSize(new THREE.Vector3());
		const radius = Math.max(0.1, size.length() * 0.5);
		root.position.sub(center);
		pivot.add(root);

		camera.position.set(radius * 1.35, radius * 0.7, radius * 2.15);
		camera.lookAt(0, 0, 0);

		root.children.forEach((ch) => {
			const dir = ch.position.clone();
			if (dir.lengthSq() < 1e-5) dir.set(0, 1, 0);
			childRest.push({ node: ch, pos: ch.position.clone(), dir: dir.normalize().multiplyScalar(radius * 0.45) });
		});

		if (gltf.animations && gltf.animations.length > 0 && !prefersReduced) {
			mixer = new THREE.AnimationMixer(root);
			const chosen = gltf.animations.find((a) => a.name === ${JSON.stringify(opts.clip)}) || gltf.animations[0];
			mixer.clipAction(chosen).play();
		}
	});

	let last = performance.now();
	let bouncePhase = 0;
	const mode = ${JSON.stringify(opts.interaction)};
	const spin = prefersReduced ? 0 : ${opts.autoRotate};

	renderer.setAnimationLoop((now) => {
		if (!visible || document.hidden) { last = now; return; }
		const dt = Math.min(0.05, (now - last) / 1000);
		last = now;
		if (mixer) mixer.update(dt);

		if (!prefersReduced) {
			if (mode === 'cursor-follow') {
				pivot.rotation.y += (pointerX * 0.55 - pivot.rotation.y) * 0.08;
				pivot.rotation.x += (pointerY * 0.28 - pivot.rotation.x) * 0.08;
			} else if (mode === 'scroll-rotate') {
				pivot.rotation.y = scrollProgress * Math.PI * 2;
			} else if (mode === 'hover-bounce') {
				pivot.rotation.y += dt * spin;
				bouncePhase = hovered ? bouncePhase + dt * 7 : bouncePhase * 0.9;
				pivot.position.y = hovered ? Math.abs(Math.sin(bouncePhase)) * 0.08 : pivot.position.y * 0.88;
			} else if (mode === 'exploded') {
				const t = hovered ? 1 : scrollProgress;
				pivot.rotation.y += dt * spin;
				for (const item of childRest) {
					item.node.position.lerpVectors(item.pos, item.pos.clone().add(item.dir), t);
				}
			} else {
				pivot.rotation.y += dt * spin;
			}
		}
		renderer.render(scene, camera);
	});

	const dispose = () => {
		renderer.setAnimationLoop(null);
		ro.disconnect();
		io.disconnect();
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('scroll', onScroll);
		container.removeEventListener('pointerenter', onEnter);
		container.removeEventListener('pointerleave', onLeave);
		renderer.dispose();
		if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
	};`;
}

export function exportWebComponent(build: Build, opts: WebExportOptions): WebExportResult {
	const glbBytes = exportGlb(build, opts.glbOptions ?? {}).glb;
	const interaction = opts.interaction ?? 'cursor-follow';
	const clip = opts.clip ?? build.compiled.scene.clips?.[0]?.id ?? '';
	const bg = opts.background ?? 'transparent';
	const autoRotate = opts.autoRotate ?? 0.35;
	const embed = opts.embedGlb !== false;
	const pascal = toPascalCase(opts.componentName ?? build.compiled.scene.name);
	const tagName = toKebabCase(opts.componentName ?? build.compiled.scene.name);
	const dataUri = embed ? `data:model/gltf-binary;base64,${toBase64(glbBytes)}` : opts.glbUrl ?? `./${tagName}.glb`;

	if (opts.format === 'svelte') {
		const code = `<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

	let {
		src = ${JSON.stringify(dataUri)},
		class: className = '',
		ariaLabel = ${JSON.stringify(`${build.compiled.scene.name} 3D model`)}
	}: { src?: string; class?: string; ariaLabel?: string } = $props();

	let container: HTMLDivElement | undefined = $state();

	onMount(() => {
		if (!container) return;${viewerBootBody('src', { interaction, clip, bg, autoRotate })}
		return dispose;
	});
</script>

<div
	bind:this={container}
	class={className}
	role="img"
	aria-label={ariaLabel}
	data-clayform-model=${JSON.stringify(build.compiled.scene.name)}
	data-interaction=${JSON.stringify(interaction)}
	style="width: 100%; height: 100%; min-height: 320px; position: relative; overflow: hidden;"
></div>
`;
		return { format: 'svelte', filename: `${pascal}.svelte`, code, glbBytes };
	}

	if (opts.format === 'react') {
		const code = `'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface ${pascal}Props {
	src?: string;
	className?: string;
	style?: React.CSSProperties;
	ariaLabel?: string;
}

const DEFAULT_MODEL_SRC = ${JSON.stringify(dataUri)};

export function ${pascal}({
	src = DEFAULT_MODEL_SRC,
	className,
	style,
	ariaLabel = ${JSON.stringify(`${build.compiled.scene.name} 3D model`)}
}: ${pascal}Props) {
	const containerRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;${viewerBootBody('src', { interaction, clip, bg, autoRotate })}
		return dispose;
	}, [src]);

	return (
		<div
			ref={containerRef}
			className={className}
			role="img"
			aria-label={ariaLabel}
			data-clayform-model=${JSON.stringify(build.compiled.scene.name)}
			data-interaction=${JSON.stringify(interaction)}
			style={{ width: '100%', height: '100%', minHeight: 320, position: 'relative', overflow: 'hidden', ...style }}
		/>
	);
}

export default ${pascal};
`;
		return { format: 'react', filename: `${pascal}.tsx`, code, glbBytes };
	}

	if (opts.format === 'r3f') {
		const code = `'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type ${pascal}R3FProps = ThreeElements['group'] & {
	src?: string;
	clip?: string;
	interaction?: ${JSON.stringify(interaction)} | 'orbit' | 'cursor-follow' | 'scroll-rotate' | 'hover-bounce' | 'exploded';
	autoRotate?: number;
};

const DEFAULT_MODEL_SRC = ${JSON.stringify(dataUri)};

/**
 * Mounts inside an existing \`@react-three/fiber\` \`<Canvas>\` scene graph.
 */
export function ${pascal}({
	src = DEFAULT_MODEL_SRC,
	clip = ${JSON.stringify(clip)},
	interaction = ${JSON.stringify(interaction)},
	autoRotate = ${autoRotate},
	children,
	...groupProps
}: ${pascal}R3FProps) {
	const pivotRef = useRef<THREE.Group | null>(null);
	const mixerRef = useRef<THREE.AnimationMixer | null>(null);
	const [sceneRoot, setSceneRoot] = useState<THREE.Group | null>(null);
	const [hovered, setHovered] = useState(false);
	const bounceRef = useRef(0);

	useEffect(() => {
		let cancelled = false;
		const loader = new GLTFLoader();
		loader.load(src, (gltf) => {
			if (cancelled) return;
			const root = gltf.scene;
			const box = new THREE.Box3().setFromObject(root);
			root.position.sub(box.getCenter(new THREE.Vector3()));
			setSceneRoot(root);

			const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			if (gltf.animations?.length && !reduced) {
				const mixer = new THREE.AnimationMixer(root);
				const chosen = gltf.animations.find((a) => a.name === clip) || gltf.animations[0];
				mixer.clipAction(chosen).play();
				mixerRef.current = mixer;
			}
		});
		return () => {
			cancelled = true;
			mixerRef.current?.stopAllAction();
			mixerRef.current = null;
		};
	}, [src, clip]);

	useFrame((state, delta) => {
		const pivot = pivotRef.current;
		if (!pivot) return;
		const dt = Math.min(0.05, delta);
		mixerRef.current?.update(dt);

		const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduced) return;

		if (interaction === 'cursor-follow') {
			pivot.rotation.y += (state.pointer.x * 0.55 - pivot.rotation.y) * 0.08;
			pivot.rotation.x += (-state.pointer.y * 0.28 - pivot.rotation.x) * 0.08;
		} else if (interaction === 'scroll-rotate' && typeof window !== 'undefined') {
			const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
			pivot.rotation.y = (window.scrollY / maxScroll) * Math.PI * 2;
		} else if (interaction === 'hover-bounce') {
			pivot.rotation.y += dt * autoRotate;
			bounceRef.current = hovered ? bounceRef.current + dt * 7 : bounceRef.current * 0.9;
			pivot.position.y = hovered ? Math.abs(Math.sin(bounceRef.current)) * 0.08 : pivot.position.y * 0.88;
		} else {
			pivot.rotation.y += dt * autoRotate;
		}
	});

	return (
		<group
			{...groupProps}
			data-clayform-model=${JSON.stringify(build.compiled.scene.name)}
			onPointerOver={() => setHovered(true)}
			onPointerOut={() => setHovered(false)}
		>
			<group ref={pivotRef}>
				{sceneRoot && <primitive object={sceneRoot} />}
				{children}
			</group>
		</group>
	);
}

export default ${pascal};
`;
		return { format: 'r3f', filename: `${pascal}.r3f.tsx`, code, glbBytes };
	}

	if (opts.format === 'threlte') {
		const code = `<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { T, useTask } from '@threlte/core';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

	let {
		src = ${JSON.stringify(dataUri)},
		clip = ${JSON.stringify(clip)},
		interaction = ${JSON.stringify(interaction)},
		autoRotate = ${autoRotate},
		position = [0, 0, 0] as [number, number, number],
		rotation = [0, 0, 0] as [number, number, number],
		scale = 1 as number | [number, number, number],
		children
	} = $props();

	let pivot = $state<THREE.Group | undefined>();
	let sceneRoot = $state<THREE.Group | undefined>();
	let mixer: THREE.AnimationMixer | null = null;
	let pointerX = 0;
	let pointerY = 0;
	let hovered = false;
	let bouncePhase = 0;

	onMount(() => {
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const onMove = (e: PointerEvent) => {
			pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
			pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
		};
		window.addEventListener('pointermove', onMove, { passive: true });

		const loader = new GLTFLoader();
		loader.load(src, (gltf) => {
			const root = gltf.scene;
			const box = new THREE.Box3().setFromObject(root);
			root.position.sub(box.getCenter(new THREE.Vector3()));
			sceneRoot = root;

			if (gltf.animations?.length && !reduced) {
				mixer = new THREE.AnimationMixer(root);
				const chosen = gltf.animations.find((a) => a.name === clip) || gltf.animations[0];
				mixer.clipAction(chosen).play();
			}
		});

		return () => {
			window.removeEventListener('pointermove', onMove);
			mixer?.stopAllAction();
			mixer = null;
		};
	});

	useTask((delta) => {
		if (!pivot) return;
		const dt = Math.min(0.05, delta);
		mixer?.update(dt);

		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		if (interaction === 'cursor-follow') {
			pivot.rotation.y += (pointerX * 0.55 - pivot.rotation.y) * 0.08;
			pivot.rotation.x += (pointerY * 0.28 - pivot.rotation.x) * 0.08;
		} else if (interaction === 'scroll-rotate') {
			const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
			pivot.rotation.y = (window.scrollY / maxScroll) * Math.PI * 2;
		} else if (interaction === 'hover-bounce') {
			pivot.rotation.y += dt * autoRotate;
			bouncePhase = hovered ? bouncePhase + dt * 7 : bouncePhase * 0.9;
			pivot.position.y = hovered ? Math.abs(Math.sin(bouncePhase)) * 0.08 : pivot.position.y * 0.88;
		} else {
			pivot.rotation.y += dt * autoRotate;
		}
	});
</script>

<!-- Mounts inside an existing @threlte/core <Canvas> -->
<T.Group
	{position}
	{rotation}
	{scale}
	onpointerenter={() => { hovered = true; }}
	onpointerleave={() => { hovered = false; }}
>
	<T.Group bind:ref={pivot}>
		{#if sceneRoot}
			<T is={sceneRoot} />
		{/if}
		{@render children?.()}
	</T.Group>
</T.Group>
`;
		return { format: 'threlte', filename: `${pascal}.threlte.svelte`, code, glbBytes };
	}

	// Standalone <clayform-model> Custom Element HTML snippet
	const code = `<!-- Clayform Web Component (${build.compiled.scene.name} · interaction: ${interaction}) -->
<${tagName}
	role="img"
	aria-label=${JSON.stringify(`${build.compiled.scene.name} 3D model`)}
	style="display: block; width: 100%; height: 420px;"
></${tagName}>

<script type="importmap">
{
	"imports": {
		"three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
		"three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
	}
}
</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODEL_SRC = ${JSON.stringify(dataUri)};

class ${pascal}Element extends HTMLElement {
	connectedCallback() {
		const container = this;${viewerBootBody('this.getAttribute("src") || MODEL_SRC', { interaction, clip, bg, autoRotate })}
		this._dispose = dispose;
	}
	disconnectedCallback() {
		if (this._dispose) this._dispose();
	}
}

if (!customElements.get(${JSON.stringify(tagName)})) {
	customElements.define(${JSON.stringify(tagName)}, ${pascal}Element);
}
</script>
`;
	return { format: 'html', filename: `${tagName}.html`, code, glbBytes };
}
