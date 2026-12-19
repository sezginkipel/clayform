<script lang="ts">
	import {
		bakeClipAudioCueSheet,
		getTemplate,
		SFX_PRESETS,
		synthesizeSfx,
		type SfxPresetId,
		type SynthesizedSfx
	} from '../../../../../src/browser.js';
	import { SITE_URL } from '$lib/meta';

	const presetList = Object.values(SFX_PRESETS);

	let activePreset = $state<SfxPresetId>('sword_hit_armor');
	let pitch = $state(1.0);
	let duration = $state(SFX_PRESETS.sword_hit_armor.defaultDuration);
	let seed = $state(42);
	let characterTemplate = $state('knight');
	let surface = $state<'stone' | 'grass' | 'metal'>('stone');

	const synthesized = $derived<SynthesizedSfx>(
		synthesizeSfx(activePreset, {
			pitch,
			duration,
			seed
		})
	);

	const cueSheet = $derived.by(() => {
		const tpl = getTemplate(characterTemplate) ?? getTemplate('knight')!;
		return bakeClipAudioCueSheet(tpl.scene, { surface, seed });
	});

	function selectPreset(id: SfxPresetId) {
		activePreset = id;
		duration = SFX_PRESETS[id].defaultDuration;
		playCurrent();
	}

	function playWavBytes(wavBytes: Uint8Array) {
		const blob = new Blob([wavBytes as BlobPart], { type: 'audio/wav' });
		const url = URL.createObjectURL(blob);
		const audio = new Audio(url);
		audio.play().catch(() => {});
		audio.addEventListener('ended', () => URL.revokeObjectURL(url), { once: true });
	}

	function playCurrent() {
		playWavBytes(synthesized.wav);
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

	const pageTitle = 'Free Procedural Game SFX & 3D Animation WAV Sound Generator | Clayform';
	const pageDesc =
		'Synthesize royalty-free 44.1 kHz 16-bit .wav game & 3D website sound effects (footsteps, sword clashes, Voronoi shatter, UI chimes) and animation-synced Godot 4 / Unity audio cue scripts in your browser.';

	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: pageTitle,
		description: pageDesc,
		url: `${SITE_URL}/tools/sfx-forge`,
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

<main id="main" class="sfx-wrap">
	<nav class="crumbs" aria-label="Breadcrumb">
		<a href="/tools">Free 3D Tools</a>
		<span>/</span>
		<span>Procedural Game &amp; 3D Web SFX Forge</span>
	</nav>

	<header class="head">
		<h1>Procedural Game &amp; 3D Web Audio SFX Synthesizer (.wav)</h1>
		<p>
			AI coding agents ship rigged 3D characters, destructible props, and web heroes — and now synthesize matched
			<strong>44.1 kHz 16-bit PCM <code>.wav</code></strong> audio cues at <code>$0</code> API cost, 100% locally on CPU.
		</p>
	</header>

	<div class="grid">
		<section class="panel" aria-label="SFX Preset Library">
			<h2>1. Pick a Physical / FM Sound Preset</h2>
			<div class="preset-grid">
				{#each presetList as p (p.id)}
					<button
						type="button"
						class="preset-btn"
						class:active={activePreset === p.id}
						data-agent-action={`sfx-preset-${p.id}`}
						onclick={() => selectPreset(p.id)}
					>
						<strong>{p.title}</strong>
						<span>{p.category} · {p.defaultDuration}s</span>
					</button>
				{/each}
			</div>
		</section>

		<section class="panel" aria-label="Waveform & Parameters">
			<h2>2. Preview Waveform &amp; Download 16-Bit .wav</h2>
			<p class="desc">{SFX_PRESETS[activePreset].description}</p>

			<div class="wave-box" aria-label="Synthesized audio waveform envelope">
				<svg viewBox="0 0 288 84" preserveAspectRatio="none">
					{#each synthesized.waveformEnvelope as amp, idx (idx)}
						{@const h = Math.max(2, amp * 74)}
						<rect x={idx * 3} y={(84 - h) * 0.5} width="2" height={h} rx="1" fill="#1c3f94" />
					{/each}
				</svg>
			</div>

			<div class="sliders">
				<label>
					<span>Pitch Multiplier: <strong>{pitch.toFixed(2)}×</strong></span>
					<input type="range" min="0.55" max="1.85" step="0.05" bind:value={pitch} />
				</label>
				<label>
					<span>Duration: <strong>{duration.toFixed(2)} s</strong></span>
					<input type="range" min="0.12" max="2.5" step="0.04" bind:value={duration} />
				</label>
				<label>
					<span>Variation Seed: <strong>{seed}</strong></span>
					<input type="range" min="1" max="500" step="1" bind:value={seed} />
				</label>
			</div>

			<div class="action-row">
				<button type="button" class="btn primary" data-agent-action="play-sfx" onclick={playCurrent}>
					Play Sound in Browser
				</button>
				<button
					type="button"
					class="btn"
					data-agent-action="download-wav"
					onclick={() => downloadBytes(synthesized.wav, `${activePreset}.wav`, 'audio/wav')}
				>
					Download {activePreset}.wav ({(synthesized.wav.byteLength / 1024).toFixed(1)} KB)
				</button>
			</div>

			<hr class="sep" />

			<h2>3. Animation-Synced Character Cue Sheet</h2>
			<div class="cue-controls">
				<label>
					<span>3D Character Template</span>
					<select bind:value={characterTemplate}>
						<option value="knight">Medieval Knight (walk, attack)</option>
						<option value="robot">Sci-Fi Robot</option>
						<option value="dragon">Dragon</option>
						<option value="biped">Humanoid Biped</option>
					</select>
				</label>
				<label>
					<span>Footstep Surface</span>
					<select bind:value={surface}>
						<option value="stone">Dungeon Stone</option>
						<option value="grass">Forest Grass</option>
						<option value="metal">Sci-Fi Metal Grate</option>
					</select>
				</label>
			</div>

			<ul class="cue-list">
				{#each cueSheet.cues as cue (`${cue.clipId}-${cue.timeSec}-${cue.event}`)}
					<li>
						<code>{cue.clipId} @ {cue.timeSec}s</code> → <strong>{cue.event}</strong> (<code>{cue.wavFilename}</code>)
					</li>
				{/each}
			</ul>

			<div class="action-row">
				<button
					type="button"
					class="btn"
					data-agent-action="download-godot-audio-script"
					onclick={() =>
						downloadBytes(
							new TextEncoder().encode(cueSheet.godotScript),
							`${characterTemplate}_audio_cues.gd`,
							'text/plain;charset=utf-8'
						)}
				>
					Godot 4 AudioStreamPlayer3D (.gd)
				</button>
				<button
					type="button"
					class="btn"
					data-agent-action="download-unity-audio-script"
					onclick={() =>
						downloadBytes(
							new TextEncoder().encode(cueSheet.unityScript),
							`${characterTemplate}_audio_cues.cs`,
							'text/plain;charset=utf-8'
						)}
				>
					Unity AnimationEvents (.cs)
				</button>
			</div>
		</section>
	</div>

	<aside class="cli-callout">
		<strong>Automate SFX &amp; animation audio cues via Clayform MCP or CLI:</strong>
		<code>npx -y @s1444/clayform sfx {characterTemplate} --surface {surface} -o ./sfx</code>
	</aside>
</main>

<style>
	.sfx-wrap {
		max-width: 1100px;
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
	.grid {
		display: grid;
		grid-template-columns: 1fr 1.1fr;
		gap: 22px;
	}
	@media (max-width: 860px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
	.panel {
		background: #ffffff;
		border: 1px solid #e5e7eb;
		border-radius: 16px;
		padding: 22px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.panel h2 {
		font-size: 17px;
		margin: 0;
		color: #111827;
	}
	.desc {
		margin: 0;
		font-size: 14px;
		color: #4b5563;
	}
	.preset-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
		gap: 10px;
	}
	.preset-btn {
		text-align: left;
		padding: 11px 13px;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		background: #f9fafb;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.preset-btn strong {
		font-size: 13.5px;
		color: #111827;
	}
	.preset-btn span {
		font-size: 12px;
		color: #6b7280;
	}
	.preset-btn.active {
		border-color: #1c3f94;
		background: #eff6ff;
	}
	.wave-box {
		background: #f9fafb;
		border: 1px solid #e5e7eb;
		border-radius: 12px;
		padding: 12px;
		height: 104px;
	}
	.wave-box svg {
		width: 100%;
		height: 100%;
		display: block;
	}
	.sliders {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 5px;
		font-size: 13.5px;
		color: #374151;
	}
	select {
		min-height: 40px;
		border: 1px solid #d1d5db;
		border-radius: 10px;
		padding: 6px 10px;
		font-size: 14px;
		background: #ffffff;
	}
	.action-row {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.btn {
		min-height: 42px;
		padding: 8px 15px;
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
	.sep {
		border: 0;
		border-top: 1px solid #e5e7eb;
		margin: 6px 0;
	}
	.cue-controls {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.cue-list {
		margin: 0;
		padding-left: 18px;
		font-size: 13px;
		color: #374151;
		display: flex;
		flex-direction: column;
		gap: 4px;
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
	}
</style>
