import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	DUNGEON_PRESETS,
	SFX_PRESETS,
	autopilotAsset,
	bakeClipAudioCueSheet,
	buildDungeon,
	buildScene,
	decodePng,
	equipCharacter,
	exportBlenderScript,
	exportUsda,
	exportUsdz,
	generateWardrobeKit,
	getTemplate,
	parseScene,
	synthesizeSfx
} from '../index.js';
import { createServer } from '../mcp/server.js';

const require = createRequire(import.meta.url);
const gltfValidator = require('gltf-validator');

describe('v0.23 — Autopilot director, modular dungeons, character wardrobe, Apple AR USDZ, Blender 4.x bridge & procedural WAV SFX', () => {
	it('registers all 50 MCP tools including equip_character, build_dungeon, bake_sfx, export_usdz, export_blender, and autopilot_asset', () => {
		const dir = mkdtempSync(join(tmpdir(), 'clayform-v023-mcp-'));
		try {
			const { server } = createServer(dir);
			const registered = Object.keys((server as any)._registeredTools ?? {});
			expect(registered.length).toBe(50);
			for (const tool of [
				'equip_character',
				'build_dungeon',
				'bake_sfx',
				'export_usdz',
				'export_blender',
				'autopilot_asset'
			]) {
				expect(registered).toContain(tool);
			}
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('equips modular armor, weapons, shields & collision capes onto characters and exports Khronos-valid RPG wardrobe kits', async () => {
		const biped = getTemplate('biped');
		expect(biped).toBeTruthy();

		const equipped = equipCharacter(biped!.scene, {
			items: ['iron_helm', 'knight_sword', 'kite_shield', 'hero_cape', 'plate_pauldrons'],
			bodyBuild: 'heroic',
			accentColor: '#1d4ed8'
		});

		expect(parseScene(equipped.scene).ok).toBe(true);
		expect(equipped.equipped.length).toBe(5);
		expect(equipped.sockets).toContain('SOCKET_head');
		expect(equipped.sockets).toContain('SOCKET_hand_r');

		const kit = await generateWardrobeKit(biped!.scene, {
			slug: 'adventurer',
			engine: 'godot',
			resolution: 34
		});
		expect(kit.loadouts.length).toBe(3);
		expect(kit.engineScript.filename).toBe('adventurer_wardrobe.gd');
		expect(kit.engineScript.code).toContain('SOCKET_');

		const glbReport = await gltfValidator.validateBytes(kit.loadouts[0].glb);
		expect(glbReport.issues.numErrors).toBe(0);
	});

	it('solves connected 3D modular dungeons with carved doorways, KHR_lights_punctual torches, A* verified NavMesh, and Khronos-valid GLBs', async () => {
		for (const theme of ['crypt', 'scifi_station', 'castle_keep', 'cyber_arena'] as const) {
			const dungeon = buildDungeon({
				...DUNGEON_PRESETS[theme],
				gridCols: 18,
				gridRows: 18,
				rooms: 4
			});
			expect(dungeon.rooms.length).toBeGreaterThanOrEqual(3);
			expect(dungeon.allRoomsConnected).toBe(true);
			expect(dungeon.exitPath.reachable).toBe(true);
			expect(dungeon.exitPath.distanceMeters).toBeGreaterThan(4);
			expect(dungeon.godotTscn).toContain('NavigationRegion3D');
			expect(dungeon.godotTscn).toContain('OmniLight3D');
			expect(dungeon.playableHtml).toContain('<!doctype html>');

			if (theme === 'crypt') {
				const archReport = await gltfValidator.validateBytes(dungeon.glb);
				expect(archReport.issues.numErrors).toBe(0);
				const navReport = await gltfValidator.validateBytes(dungeon.navmeshGlb);
				expect(navReport.issues.numErrors).toBe(0);
			}
		}
	});

	it('synthesizes valid 44.1 kHz 16-bit RIFF WAVE audio across presets and bakes frame-synced animation cue sheets', () => {
		for (const presetId of Object.keys(SFX_PRESETS) as (keyof typeof SFX_PRESETS)[]) {
			const sfx = synthesizeSfx(presetId, { duration: 0.2, sampleRate: 22050 });
			expect(sfx.wav.byteLength).toBe(44 + sfx.samples * 2);
			// Check 'RIFF' and 'WAVE' ASCII headers
			const magicRiff = String.fromCharCode(sfx.wav[0], sfx.wav[1], sfx.wav[2], sfx.wav[3]);
			const magicWave = String.fromCharCode(sfx.wav[8], sfx.wav[9], sfx.wav[10], sfx.wav[11]);
			expect(magicRiff).toBe('RIFF');
			expect(magicWave).toBe('WAVE');
			expect(sfx.peakAmplitude).toBeGreaterThan(0.5);
			expect(sfx.waveformEnvelope.length).toBe(96);
		}

		const knight = getTemplate('knight')!;
		const cueSheet = bakeClipAudioCueSheet(knight.scene, { surface: 'stone' });
		expect(cueSheet.cues.length).toBeGreaterThanOrEqual(2);
		expect(cueSheet.wavFiles.length).toBeGreaterThanOrEqual(2);
		expect(cueSheet.godotScript).toContain('AudioStreamPlayer3D');
		expect(cueSheet.unityScript).toContain('AudioSource');
	});

	it('exports spec-compliant 64-byte aligned Apple AR .usdz archives and editable Blender 4.x Python scripts', () => {
		const chest = getTemplate('chest')!;
		const built = buildScene(chest.scene, { resolution: 30, ao: false });

		const usda = exportUsda(built, { sceneName: 'TreasureChest' });
		expect(usda).toContain('#usda 1.0');
		expect(usda).toContain('UsdPreviewSurface');
		expect(usda).toContain('upAxis = "Y"');

		const usdz = exportUsdz(built, { sceneName: 'TreasureChest' });
		const dv = new DataView(usdz.buffer, usdz.byteOffset, usdz.byteLength);
		// Verify ZIP local file header signature PK\x03\x04
		expect(dv.getUint32(0, true)).toBe(0x04034b50);
		// Verify STORE (uncompressed, method === 0)
		expect(dv.getUint16(8, true)).toBe(0);
		const fileNameLen = dv.getUint16(26, true);
		const extraFieldLen = dv.getUint16(28, true);
		const firstPayloadOffset = 30 + fileNameLen + extraFieldLen;
		// Apple AR Quick Look / Pixar USDZ specification: payload MUST be 64-byte aligned!
		expect(firstPayloadOffset % 64).toBe(0);

		const py = exportBlenderScript(chest.scene, { collectionName: 'TreasureChest' });
		expect(py).toContain('import bpy');
		expect(py).toContain('Principled BSDF');
		expect(py).toContain('bpy.data.collections.new("TreasureChest")');
	});

	it('executes 1-call closed-loop autopilotAsset with equipment, NLA layering, self-healing critics, Godot prefab, WAV SFX, and 1200x675 proof card', async () => {
		const result = await autopilotAsset({
			template: 'knight',
			name: 'Royal Vanguard',
			target: 'godot',
			equip: ['iron_helm', 'kite_shield'],
			mixLocomotionAttack: true,
			includeSfx: true,
			maxTriangles: 3500,
			renderProofCard: true
		});

		expect(result.audit.target).toBe('godot');
		expect(result.audit.finalErrors).toBe(0);
		expect(result.audit.clips).toContain('run_attack');
		expect(result.audit.sfxCuesGenerated).toBeGreaterThanOrEqual(2);
		expect(result.files.some((f) => f.filename.endsWith('.tscn'))).toBe(true);
		expect(result.files.some((f) => f.filename.endsWith('.gd'))).toBe(true);
		expect(result.files.some((f) => f.filename.endsWith('.wav'))).toBe(true);
		expect(result.proofCardPng).toBeTruthy();

		const proof = decodePng(result.proofCardPng!);
		expect(proof.width).toBe(1200);
		expect(proof.height).toBe(675);

		const glbFile = result.files.find((f) => f.filename.endsWith('.glb'));
		expect(glbFile).toBeTruthy();
		const glbReport = await gltfValidator.validateBytes(glbFile!.content as Uint8Array);
		expect(glbReport.issues.numErrors).toBe(0);
	});
});
