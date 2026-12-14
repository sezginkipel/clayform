/**
 * `src/templates/hyperreal.ts` — 6 Photorealistic Industrial, Optical, Hard-Surface & Subsurface Templates.
 *
 * Unlike the 47 stylized game-pawn templates, these 6 studio-grade assets showcase
 * multi-layer optical refraction (domed sapphire crystals over watch dials, coated camera
 * optics over iris housings, amber liquid & siphon tubes inside cut-crystal decanters),
 * sub-millimeter procedural micro-surfaces (`brushed_metal`, `carbon_fiber`, `knurled`,
 * `anodized`, `leather`, `jade`, `amber`, `velvet`), SDF curvature edge-wear, and
 * volumetric subsurface scattering. Every template passes all geometric & readability critics.
 */

import { FORMAT, type Scene } from '../core/schema.js';
import type { Template } from './index.js';

const S = (name: string, rest: Omit<Scene, 'format' | 'name'>): Scene => ({ format: FORMAT, name, ...rest });

/* 1. Mechanical Dive Chronograph Watch */
const chronographWatch = S('Mechanical Dive Chronograph', {
	notes: 'Luxury 316L brushed-titanium chronograph watch on an angled walnut display plinth: domed refractive sapphire crystal over 12 chrome markers, recessed sub-dials, luminous hands, ceramic bezel, and knurled crown.',
	palette: {
		walnut: '#3b2417',
		titanium: '#cbd5e1',
		chrome: '#f8fafc',
		bezel_navy: '#0f2547',
		dial_navy: '#102a52',
		gold: '#eab308',
		crimson: '#ef4444',
		leather: '#291a13',
		sapphire: '#eef8ff'
	},
	settings: { resolution: 112, skinning: 'smooth', uvMode: 'conformal' },
	parts: [
		{
			id: 'plinth_base',
			role: 'body',
			shape: { type: 'box', size: [0.36, 0.042, 0.3], rounding: 0.008 },
			position: [0, 0.021, 0],
			edges: 'sharp',
			creaseAngle: 35,
			material: { color: 'walnut', preset: { kind: 'wood', scale: 0.045 }, clearcoat: 0.65, clearcoatRoughness: 0.08 }
		},
		{
			id: 'plinth_riser',
			shape: { type: 'box', size: [0.15, 0.16, 0.12], rounding: 0.014 },
			attach: { to: 'plinth_base', side: 'top', offset: [0, -0.08], embed: 0.25 },
			rotation: [-18, 0, 0],
			chamfer: 0.008,
			material: { color: '#1e293b', preset: { kind: 'anodized' } }
		},
		{
			id: 'strap_cuff',
			shape: { type: 'cylinder', height: 0.115, radius: 0.102, rounding: 0.022 },
			position: [0, 0.185, -0.052],
			rotation: [0, 0, 90],
			separate: true,
			material: { color: 'leather', preset: { kind: 'leather', scale: 0.012, relief: 0.75 } }
		},
		{
			id: 'watch_case',
			shape: { type: 'cylinder', height: 0.056, radius: 0.162, rounding: 0.01 },
			position: [0, 0.215, 0.052],
			rotation: [72, 0, 0],
			separate: true,
			edges: 'sharp',
			creaseAngle: 38,
			material: { color: 'titanium', preset: { kind: 'brushed_metal' }, anisotropy: 0.88 }
		},
		{
			id: 'lug_upper',
			shape: { type: 'box', size: [0.036, 0.075, 0.042], rounding: 0.006 },
			position: [0.095, 0.335, 0.012],
			rotation: [-18, 0, 0],
			mirror: true,
			separate: true,
			edges: 'sharp',
			material: { color: 'titanium', preset: { kind: 'brushed_metal' }, anisotropy: 0.82 }
		},
		{
			id: 'lug_lower',
			shape: { type: 'box', size: [0.036, 0.075, 0.042], rounding: 0.006 },
			position: [0.095, 0.092, 0.092],
			rotation: [-18, 0, 0],
			mirror: true,
			separate: true,
			edges: 'sharp',
			material: { color: 'titanium', preset: { kind: 'brushed_metal' }, anisotropy: 0.82 }
		},
		{
			id: 'ceramic_bezel',
			shape: { type: 'torus', radius: 0.148, tube: 0.02 },
			position: [0, 0.223, 0.077],
			rotation: [72, 0, 0],
			separate: true,
			material: { color: 'bezel_navy', preset: { kind: 'ceramic' }, clearcoat: 1.0, clearcoatRoughness: 0.03 }
		},
		{
			id: 'crown_wheel',
			shape: { type: 'cylinder', height: 0.028, radius: 0.026, rounding: 0.004 },
			position: [0.174, 0.215, 0.052],
			rotation: [0, 0, 90],
			separate: true,
			material: { color: 'gold', preset: { kind: 'knurled', scale: 0.006, relief: 0.85 } }
		},
		{
			id: 'chrono_pusher_top',
			shape: { type: 'cylinder', height: 0.026, radius: 0.015, rounding: 0.004 },
			position: [0.162, 0.278, 0.032],
			rotation: [0, 0, 68],
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'chrono_pusher_bot',
			shape: { type: 'cylinder', height: 0.026, radius: 0.015, rounding: 0.004 },
			position: [0.162, 0.152, 0.072],
			rotation: [0, 0, 112],
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'sunburst_dial',
			shape: { type: 'cylinder', height: 0.012, radius: 0.132 },
			position: [0, 0.222, 0.074],
			rotation: [72, 0, 0],
			separate: true,
			material: { color: 'dial_navy', metalness: 0.78, roughness: 0.22, anisotropy: 0.92, anisotropyRotation: 45 }
		},
		{
			id: 'subdial_ring',
			shape: { type: 'cylinder', height: 0.014, radius: 0.034, rounding: 0.002 },
			position: [0.056, 0.224, 0.078],
			rotation: [72, 0, 0],
			mirror: true,
			separate: true,
			material: { color: 'titanium', preset: { kind: 'brushed_metal' } }
		},
		{
			id: 'index_12',
			shape: { type: 'box', size: [0.018, 0.012, 0.032], rounding: 0.002 },
			position: [0, 0.322, 0.046],
			rotation: [72, 0, 0],
			separate: true,
			material: { color: 'gold', preset: { kind: 'chrome' } }
		},
		{
			id: 'index_6',
			shape: { type: 'box', size: [0.014, 0.012, 0.028], rounding: 0.002 },
			position: [0, 0.124, 0.11],
			rotation: [72, 0, 0],
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'index_side',
			shape: { type: 'box', size: [0.028, 0.012, 0.014], rounding: 0.002 },
			position: [0.104, 0.224, 0.078],
			rotation: [72, 0, 0],
			mirror: true,
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'hand_hour',
			shape: { type: 'box', size: [0.014, 0.008, 0.072], rounding: 0.002 },
			position: [-0.024, 0.252, 0.071],
			rotation: [72, 34, 0],
			separate: true,
			material: { color: 'gold', preset: { kind: 'chrome' } }
		},
		{
			id: 'hand_minute',
			shape: { type: 'box', size: [0.011, 0.008, 0.105], rounding: 0.002 },
			position: [0.036, 0.262, 0.069],
			rotation: [72, -38, 0],
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'hand_chrono',
			shape: { type: 'box', size: [0.006, 0.008, 0.118], rounding: 0.001 },
			position: [0.014, 0.244, 0.077],
			rotation: [72, -14, 0],
			separate: true,
			material: { color: 'crimson', metalness: 0.35, roughness: 0.2, clearcoat: 0.8 }
		},
		{
			id: 'sapphire_crystal',
			shape: { type: 'ellipsoid', radii: [0.136, 0.024, 0.136] },
			position: [0, 0.229, 0.095],
			rotation: [72, 0, 0],
			separate: true,
			material: {
				color: 'sapphire',
				preset: { kind: 'glass' },
				roughness: 0.018,
				transmission: 0.95,
				ior: 1.77,
				thickness: 0.03,
				attenuationColor: '#f0f9ff',
				iridescence: 0.26,
				clearcoat: 0.9,
				clearcoatRoughness: 0.02
			}
		}
	],
	lights: [
		{ id: 'watch_key', type: 'spot', color: '#fff8ef', intensity: 7.2, position: [1.8, 2.6, 2.2], target: [0, 0.22, 0.05], innerConeAngle: 18, outerConeAngle: 40 },
		{ id: 'watch_rim', type: 'directional', color: '#bae6fd', intensity: 2.2, position: [-2.0, 1.8, -1.8], target: [0, 0.22, 0] }
	]
});

/* 2. Classic Rangefinder Camera */
const vintageCamera = S('Rangefinder Camera', {
	notes: 'Machined satin-aluminum and pebble-grain leatherette rangefinder camera with knurled dials, optical viewfinder, and a multi-element coated glass prime lens with thin-film anti-reflective iridescence.',
	palette: {
		leather: '#1c1917',
		aluminum: '#e2e8f0',
		dark_barrel: '#18181b',
		chrome: '#f8fafc',
		shutter_red: '#dc2626',
		lens_coat: '#a5f3fc',
		amber_vf: '#fde68a'
	},
	settings: { resolution: 112, uvMode: 'conformal' },
	parts: [
		{
			id: 'base_plate',
			role: 'body',
			shape: { type: 'box', size: [0.46, 0.028, 0.162], rounding: 0.012 },
			position: [0, 0.014, 0],
			edges: 'sharp',
			creaseAngle: 35,
			material: { color: 'aluminum', preset: { kind: 'brushed_metal' }, anisotropy: 0.85 }
		},
		{
			id: 'leather_chassis',
			shape: { type: 'box', size: [0.448, 0.178, 0.152], rounding: 0.024 },
			attach: { to: 'base_plate', side: 'top', embed: 0.08 },
			material: { color: 'leather', preset: { kind: 'leather', scale: 0.011, relief: 0.82 } }
		},
		{
			id: 'grip_bolster',
			shape: { type: 'capsule', length: 0.155, radius: 0.036 },
			position: [-0.185, 0.112, 0.064],
			blend: 0.012,
			material: { color: 'leather', preset: { kind: 'leather', scale: 0.011, relief: 0.82 } }
		},
		{
			id: 'top_deck',
			shape: { type: 'box', size: [0.456, 0.068, 0.158], rounding: 0.014 },
			position: [0, 0.228, 0],
			separate: true,
			edges: 'sharp',
			creaseAngle: 36,
			material: { color: 'aluminum', preset: { kind: 'anodized' } }
		},
		{
			id: 'viewfinder_bezel',
			shape: { type: 'box', size: [0.072, 0.038, 0.018], rounding: 0.004 },
			position: [0.145, 0.23, 0.078],
			separate: true,
			edges: 'sharp',
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'viewfinder_glass',
			shape: { type: 'box', size: [0.058, 0.026, 0.012], rounding: 0.002 },
			position: [0.145, 0.23, 0.084],
			separate: true,
			material: { color: 'amber_vf', preset: { kind: 'glass' }, transmission: 0.9, ior: 1.54, iridescence: 0.65 }
		},
		{
			id: 'shutter_dial',
			shape: { type: 'cylinder', height: 0.026, radius: 0.038, rounding: 0.004 },
			position: [-0.105, 0.274, 0.012],
			separate: true,
			material: { color: 'aluminum', preset: { kind: 'knurled', scale: 0.006, relief: 0.85 } }
		},
		{
			id: 'exposure_dial',
			shape: { type: 'cylinder', height: 0.022, radius: 0.028, rounding: 0.003 },
			position: [-0.182, 0.272, 0.028],
			separate: true,
			material: { color: 'dark_barrel', preset: { kind: 'knurled', scale: 0.005, relief: 0.85 } }
		},
		{
			id: 'shutter_release',
			shape: { type: 'cylinder', height: 0.018, radius: 0.016, rounding: 0.004 },
			position: [-0.182, 0.288, 0.028],
			separate: true,
			material: { color: 'shutter_red', preset: { kind: 'car_paint' }, clearcoat: 1.0 }
		},
		{
			id: 'rewind_crank',
			shape: { type: 'cylinder', height: 0.03, radius: 0.03, rounding: 0.005 },
			position: [0.175, 0.276, 0],
			separate: true,
			material: { color: 'chrome', preset: { kind: 'knurled', scale: 0.006 } }
		},
		{
			id: 'lens_bayonet',
			shape: { type: 'cylinder', height: 0.024, radius: 0.108, rounding: 0.004 },
			position: [0.02, 0.118, 0.084],
			rotation: [90, 0, 0],
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'lens_barrel',
			shape: { type: 'cylinder', height: 0.115, radius: 0.098, rounding: 0.008 },
			position: [0.02, 0.118, 0.148],
			rotation: [90, 0, 0],
			separate: true,
			material: { color: 'dark_barrel', preset: { kind: 'anodized' } }
		},
		{
			id: 'focus_collar',
			shape: { type: 'cylinder', height: 0.044, radius: 0.103, rounding: 0.004 },
			position: [0.02, 0.118, 0.142],
			rotation: [90, 0, 0],
			separate: true,
			material: { color: 'aluminum', preset: { kind: 'knurled', scale: 0.007, relief: 0.9 } }
		},
		{
			id: 'lens_hood_rim',
			shape: { type: 'torus', radius: 0.088, tube: 0.012 },
			position: [0.02, 0.118, 0.204],
			rotation: [90, 0, 0],
			separate: true,
			material: { color: 'chrome', preset: { kind: 'brushed_metal' } }
		},
		{
			id: 'iris_chamber',
			shape: { type: 'cylinder', height: 0.016, radius: 0.078 },
			position: [0.02, 0.118, 0.186],
			rotation: [90, 0, 0],
			separate: true,
			material: { color: '#09090b', roughness: 0.92, metalness: 0.1 }
		},
		{
			id: 'aperture_iris',
			shape: { type: 'torus', radius: 0.036, tube: 0.018 },
			position: [0.02, 0.118, 0.193],
			rotation: [90, 0, 0],
			separate: true,
			material: { color: '#3f3f46', preset: { kind: 'brushed_metal' } }
		},
		{
			id: 'coated_front_element',
			shape: { type: 'ellipsoid', radii: [0.08, 0.022, 0.08] },
			position: [0.02, 0.118, 0.202],
			rotation: [90, 0, 0],
			separate: true,
			material: {
				color: 'lens_coat',
				preset: { kind: 'glass' },
				roughness: 0.015,
				transmission: 0.93,
				ior: 1.62,
				thickness: 0.04,
				attenuationColor: '#bae6fd',
				iridescence: 0.92,
				clearcoat: 1.0,
				clearcoatRoughness: 0.015
			}
		}
	]
});

/* 3. Cut-Crystal Elixir Decanter */
const crystalDecanter = S('Cut-Crystal Elixir Decanter', {
	notes: 'Octagonal cut-crystal parfum & elixir decanter on a polished Nero marble coaster, housing a refractive golden-amber liquid volume, submerged glass siphon tube, knurled brass collar, and dispersive diamond-cut stopper.',
	palette: {
		marble: '#1e293b',
		crystal: '#f0f9ff',
		amber: '#d97706',
		brass: '#eab308',
		gold_trim: '#fde047'
	},
	settings: { resolution: 110, uvMode: 'conformal' },
	parts: [
		{
			id: 'marble_coaster',
			role: 'body',
			shape: { type: 'box', size: [0.36, 0.028, 0.28], rounding: 0.008 },
			position: [0, 0.014, 0],
			edges: 'sharp',
			creaseAngle: 35,
			material: { color: 'marble', preset: { kind: 'marble', scale: 0.18 }, clearcoat: 0.92, clearcoatRoughness: 0.04 }
		},
		{
			id: 'brass_plaque',
			shape: { type: 'box', size: [0.11, 0.014, 0.026], rounding: 0.003 },
			position: [0, 0.03, 0.115],
			separate: true,
			edges: 'sharp',
			material: { color: 'brass', preset: { kind: 'brushed_metal' } }
		},
		{
			id: 'crystal_vessel',
			shape: {
				type: 'lathe',
				sides: 8,
				profile: [
					[0.115, 0.0],
					[0.138, 0.05],
					[0.146, 0.19],
					[0.092, 0.28],
					[0.046, 0.31],
					[0.046, 0.37]
				]
			},
			position: [0, 0.028, 0],
			separate: true,
			edges: 'sharp',
			creaseAngle: 22,
			material: {
				color: 'crystal',
				preset: { kind: 'crystal_gem' },
				roughness: 0.018,
				transmission: 0.94,
				ior: 1.65,
				thickness: 0.18,
				attenuationColor: '#e0f2fe',
				dispersion: 0.55,
				clearcoat: 1.0,
				clearcoatRoughness: 0.015
			}
		},
		{
			id: 'amber_liquid',
			shape: {
				type: 'lathe',
				sides: 8,
				profile: [
					[0.088, 0.026],
					[0.112, 0.065],
					[0.116, 0.175],
					[0.082, 0.225]
				]
			},
			position: [0, 0.028, 0],
			separate: true,
			material: {
				color: 'amber',
				preset: { kind: 'amber' },
				roughness: 0.04,
				transmission: 0.88,
				ior: 1.39,
				thickness: 0.16,
				attenuationColor: '#b45309',
				subsurface: 0.42
			}
		},
		{
			id: 'siphon_stem',
			shape: { type: 'cylinder', height: 0.29, radius: 0.008 },
			position: [0.008, 0.21, 0],
			rotation: [0, 0, 4],
			separate: true,
			material: { color: '#ffffff', preset: { kind: 'glass' }, transmission: 0.9, ior: 1.52 }
		},
		{
			id: 'knurled_collar',
			shape: { type: 'cylinder', height: 0.052, radius: 0.052, rounding: 0.005 },
			position: [0, 0.405, 0],
			separate: true,
			material: { color: 'brass', preset: { kind: 'knurled', scale: 0.006, relief: 0.88 } }
		},
		{
			id: 'atomizer_nozzle',
			shape: { type: 'cylinder', height: 0.024, radius: 0.012, rounding: 0.003 },
			position: [0, 0.412, 0.054],
			rotation: [90, 0, 0],
			separate: true,
			material: { color: 'gold_trim', preset: { kind: 'chrome' } }
		},
		{
			id: 'diamond_stopper',
			shape: {
				type: 'lathe',
				sides: 8,
				profile: [
					[0.032, 0.0],
					[0.078, 0.055],
					[0.068, 0.105],
					[0.002, 0.145]
				]
			},
			position: [0, 0.43, 0],
			separate: true,
			edges: 'sharp',
			creaseAngle: 20,
			material: {
				color: 'crystal',
				preset: { kind: 'crystal_gem' },
				roughness: 0.015,
				transmission: 0.93,
				ior: 2.12,
				dispersion: 0.9,
				iridescence: 0.42,
				clearcoat: 1.0
			}
		}
	]
});

/* 4. Hard-Surface Sci-Fi Tactical Pilot Helmet */
const tacticalHelmet = S('Hard-Surface Tactical Pilot Helmet', {
	notes: 'Aerospace hard-surface pilot helmet with SDF curvature bare-titanium edge-wear, CAD chamfers, panel-line armor grooves, carbon-fiber mandible guards, internal cyan HUD bar, and curved smoked-gold iridescent refractive visor.',
	palette: {
		armor: '#52637a',
		carbon: '#1f242d',
		titanium: '#e2e8f0',
		visor_gold: '#f59e0b',
		hud_cyan: '#38bdf8',
		stand: '#334155'
	},
	settings: { resolution: 112, symmetry: 'x', uvMode: 'conformal' },
	parts: [
		{
			id: 'bust_pedestal',
			role: 'body',
			shape: {
				type: 'lathe',
				profile: [
					[0.16, 0.0],
					[0.15, 0.03],
					[0.085, 0.06],
					[0.078, 0.16]
				]
			},
			position: [0, 0, 0],
			material: { color: 'stand', metalness: 0.55, roughness: 0.36 }
		},
		{
			id: 'cranium_shell',
			role: 'head',
			shape: { type: 'ellipsoid', radii: [0.19, 0.21, 0.235] },
			position: [0, 0.29, 0],
			chamfer: 0.012,
			material: {
				color: 'armor',
				metalness: 0.48,
				roughness: 0.34,
				clearcoat: 0.35,
				clearcoatRoughness: 0.14,
				weathering: {
					edgeWear: 0.88,
					wearColor: '#f8fafc',
					wearRoughness: 0.18,
					wearMetalness: 0.96,
					cavityDirt: 0.62,
					dirtColor: '#0f172a'
				}
			}
		},
		{
			id: 'visor_cavity',
			shape: { type: 'box', size: [0.32, 0.125, 0.18], rounding: 0.025 },
			position: [0, 0.305, 0.165],
			op: 'carve',
			only: ['cranium_shell'],
			chamfer: 0.01,
			material: { color: '#09090b', roughness: 0.85 }
		},
		{
			id: 'dorsal_ridge',
			shape: { type: 'box', size: [0.068, 0.048, 0.29], rounding: 0.01 },
			position: [0, 0.485, -0.02],
			rotation: [-10, 0, 0],
			chamfer: 0.012,
			edges: 'sharp',
			creaseAngle: 35,
			material: {
				color: 'armor',
				preset: { kind: 'brushed_metal' },
				weathering: { edgeWear: 0.85, wearColor: '#f8fafc', cavityDirt: 0.45 }
			}
		},
		{
			id: 'mandible_guard',
			shape: { type: 'box', size: [0.075, 0.095, 0.165], rounding: 0.016 },
			position: [0.128, 0.205, 0.105],
			rotation: [8, 22, -10],
			mirror: true,
			separate: true,
			edges: 'sharp',
			creaseAngle: 38,
			material: { color: 'carbon', preset: { kind: 'carbon_fiber', scale: 0.009 } }
		},
		{
			id: 'chin_vent',
			shape: { type: 'box', size: [0.11, 0.062, 0.065], rounding: 0.012 },
			position: [0, 0.175, 0.195],
			separate: true,
			edges: 'sharp',
			material: { color: 'titanium', preset: { kind: 'knurled', scale: 0.007 } }
		},
		{
			id: 'comms_ear_pod',
			shape: { type: 'cylinder', height: 0.036, radius: 0.068, rounding: 0.008 },
			position: [0.188, 0.285, -0.015],
			rotation: [0, 0, 90],
			mirror: true,
			separate: true,
			material: { color: 'titanium', preset: { kind: 'brushed_metal' } }
		},
		{
			id: 'tactical_rail',
			shape: { type: 'box', size: [0.022, 0.026, 0.12], rounding: 0.003 },
			position: [0.186, 0.365, 0.035],
			rotation: [-12, 8, 0],
			mirror: true,
			separate: true,
			edges: 'sharp',
			material: { color: 'carbon', preset: { kind: 'knurled', scale: 0.008 } }
		},
		{
			id: 'internal_hud_reticle',
			shape: { type: 'box', size: [0.16, 0.016, 0.012], rounding: 0.003 },
			position: [0, 0.312, 0.135],
			separate: true,
			material: { color: 'hud_cyan', emissive: 'hud_cyan', emissiveStrength: 2.8 }
		},
		{
			id: 'iridescent_visor',
			shape: { type: 'ellipsoid', radii: [0.172, 0.078, 0.125] },
			position: [0, 0.308, 0.132],
			separate: true,
			material: {
				color: 'visor_gold',
				preset: { kind: 'glass' },
				roughness: 0.02,
				transmission: 0.84,
				ior: 1.58,
				thickness: 0.04,
				attenuationColor: '#f59e0b',
				iridescence: 0.88,
				clearcoat: 1.0,
				clearcoatRoughness: 0.02
			}
		}
	],
	sculpts: [
		{
			id: 'temple_panel_seam',
			kind: 'panel_line',
			at: { to: 'cranium_shell', side: 'top', offset: [0.35, 0.45] },
			to: { to: 'cranium_shell', side: 'top', offset: [0.45, -0.55] },
			radius: 0.008,
			amount: 0.006
		}
	]
});

/* 5. Imperial Jade Guardian Sculpture (Subsurface Scattering Showcase) */
const jadeGuardian = S('Imperial Jade Guardian Sculpture', {
	notes: 'Translucent carved emerald-nephrite guardian sculpture mounted on a turned walnut and brushed-brass gallery plinth — engineered to showcase volumetric subsurface light scattering across thin carved crests and horns.',
	palette: {
		jade: '#10b981',
		jade_glow: '#6ee7b7',
		walnut: '#3b2316',
		brass: '#eab308',
		pearl: '#ecfdf5'
	},
	settings: { resolution: 112, symmetry: 'x', uvMode: 'conformal' },
	parts: [
		{
			id: 'gallery_plinth',
			role: 'body',
			shape: {
				type: 'lathe',
				smooth: true,
				profile: [
					[0.21, 0.0],
					[0.215, 0.025],
					[0.185, 0.048],
					[0.19, 0.072]
				]
			},
			position: [0, 0, 0],
			separate: true,
			material: { color: 'walnut', preset: { kind: 'wood', scale: 0.04 }, clearcoat: 0.72, clearcoatRoughness: 0.06 }
		},
		{
			id: 'brass_collar_ring',
			shape: { type: 'torus', radius: 0.182, tube: 0.009 },
			position: [0, 0.074, 0],
			separate: true,
			material: { color: 'brass', preset: { kind: 'brushed_metal' } }
		},
		{
			id: 'guardian_torso',
			shape: { type: 'capsule', length: 0.24, radius: 0.105 },
			position: [0, 0.22, -0.015],
			rotation: [-32, 0, 0],
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.92, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'guardian_chest',
			shape: { type: 'ellipsoid', radii: [0.118, 0.115, 0.108] },
			position: [0, 0.285, 0.042],
			blend: 0.045,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.92, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'guardian_head',
			role: 'head',
			shape: { type: 'ellipsoid', radii: [0.098, 0.095, 0.112] },
			position: [0, 0.415, 0.068],
			blend: 0.035,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.92, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'guardian_snout',
			shape: { type: 'box', size: [0.105, 0.068, 0.085], rounding: 0.022 },
			position: [0, 0.398, 0.155],
			blend: 0.025,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.94, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'translucent_horn',
			shape: {
				type: 'tube',
				points: [
					[0, 0, 0],
					[0.03, 0.07, -0.055],
					[0.014, 0.12, -0.13]
				],
				radius: [0.024, 0.016, 0.007]
			},
			position: [0.058, 0.475, 0.065],
			mirror: true,
			blend: 0.018,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.98, subsurfaceColor: 'jade_glow', clearcoat: 0.88 }
		},
		{
			id: 'cheek_fin',
			shape: { type: 'prism', size: [0.095, 0.075, 0.016], rounding: 0.005 },
			position: [0.105, 0.415, 0.055],
			rotation: [12, 35, -18],
			mirror: true,
			blend: 0.015,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.98, subsurfaceColor: 'jade_glow', clearcoat: 0.88 }
		},
		{
			id: 'dorsal_fin_crest',
			shape: { type: 'prism', size: [0.18, 0.095, 0.018], rounding: 0.005 },
			position: [0, 0.355, -0.065],
			rotation: [-28, 90, 0],
			blend: 0.018,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.98, subsurfaceColor: 'jade_glow', clearcoat: 0.88 }
		},
		{
			id: 'haunch_leg',
			shape: { type: 'ellipsoid', radii: [0.058, 0.092, 0.085] },
			position: [0.092, 0.155, -0.055],
			mirror: true,
			blend: 0.03,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.9, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'front_pillar_leg',
			shape: { type: 'capsule', length: 0.185, radius: 0.036 },
			position: [0.078, 0.175, 0.088],
			rotation: [8, 0, 0],
			mirror: true,
			blend: 0.025,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.92, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'guardian_paw',
			shape: { type: 'ellipsoid', radii: [0.044, 0.026, 0.054] },
			position: [0.078, 0.092, 0.105],
			mirror: true,
			blend: 0.02,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.92, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'tail_plume',
			shape: {
				type: 'tube',
				points: [
					[0, 0.135, -0.105],
					[0, 0.215, -0.168],
					[0, 0.315, -0.142]
				],
				radius: [0.034, 0.042, 0.018]
			},
			blend: 0.025,
			material: { color: 'jade', preset: { kind: 'jade' }, subsurface: 0.96, subsurfaceColor: 'jade_glow', clearcoat: 0.85 }
		},
		{
			id: 'crystal_orb',
			shape: { type: 'sphere', radius: 0.046 },
			position: [0, 0.118, 0.115],
			separate: true,
			material: {
				color: 'pearl',
				preset: { kind: 'crystal_gem' },
				transmission: 0.9,
				ior: 1.78,
				dispersion: 0.45,
				clearcoat: 1.0
			}
		}
	]
});

/* 6. Reference Planar Studio Headphones */
const studioHeadphones = S('Reference Planar Headphones', {
	notes: 'Open-back planar-magnetic reference headphones resting on an anodized aluminum desk stand: carbon-fiber earcup housings, knurled copper-gold acoustic grilles, plush velvet memory-foam earpads, brushed spring-steel arch, and full-grain leather suspension strap.',
	palette: {
		aluminum: '#cbd5e1',
		slate: '#1e293b',
		carbon: '#18181b',
		copper: '#d97706',
		leather: '#9a5b32',
		velvet: '#27272a',
		chrome: '#f8fafc'
	},
	settings: { resolution: 110, uvMode: 'conformal' },
	parts: [
		{
			id: 'stand_foot',
			role: 'body',
			shape: { type: 'cylinder', height: 0.024, radius: 0.145, rounding: 0.006 },
			position: [0, 0.012, 0],
			material: { color: 'slate', preset: { kind: 'anodized' } }
		},
		{
			id: 'stand_column',
			shape: { type: 'capsule', length: 0.42, radius: 0.016 },
			position: [0, 0.23, -0.045],
			rotation: [6, 0, 0],
			blend: 0.014,
			material: { color: 'aluminum', preset: { kind: 'brushed_metal' }, anisotropy: 0.85 }
		},
		{
			id: 'stand_saddle',
			shape: { type: 'cylinder', height: 0.095, radius: 0.026, rounding: 0.008 },
			position: [0, 0.445, -0.015],
			rotation: [90, 0, 0],
			blend: 0.012,
			material: { color: 'slate', preset: { kind: 'anodized' } }
		},
		{
			id: 'headband_arch',
			shape: {
				type: 'tube',
				points: [
					[-0.142, 0.315, 0.01],
					[-0.128, 0.425, 0.01],
					[0, 0.486, 0.01],
					[0.128, 0.425, 0.01],
					[0.142, 0.315, 0.01]
				],
				radius: 0.012
			},
			separate: true,
			material: { color: 'chrome', preset: { kind: 'brushed_metal' }, anisotropy: 0.9 }
		},
		{
			id: 'leather_strap',
			shape: {
				type: 'tube',
				points: [
					[-0.122, 0.335, 0.01],
					[-0.092, 0.425, 0.01],
					[0, 0.462, 0.01],
					[0.092, 0.425, 0.01],
					[0.122, 0.335, 0.01]
				],
				radius: 0.016
			},
			separate: true,
			material: { color: 'leather', preset: { kind: 'leather', scale: 0.012, relief: 0.8 } }
		},
		{
			id: 'yoke_rod',
			shape: { type: 'capsule', length: 0.105, radius: 0.009 },
			position: [0.142, 0.275, 0.01],
			mirror: true,
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'earcup_ring',
			shape: { type: 'cylinder', height: 0.044, radius: 0.088, rounding: 0.01 },
			position: [0.128, 0.222, 0.01],
			rotation: [0, 0, 82],
			mirror: true,
			separate: true,
			material: { color: 'carbon', preset: { kind: 'carbon_fiber', scale: 0.008 } }
		},
		{
			id: 'open_back_grille',
			shape: { type: 'cylinder', height: 0.048, radius: 0.068, rounding: 0.004 },
			position: [0.132, 0.222, 0.01],
			rotation: [0, 0, 82],
			mirror: true,
			separate: true,
			material: { color: 'copper', preset: { kind: 'knurled', scale: 0.006, relief: 0.92 } }
		},
		{
			id: 'driver_trim_ring',
			shape: { type: 'torus', radius: 0.072, tube: 0.007 },
			position: [0.15, 0.224, 0.01],
			rotation: [0, 0, 82],
			mirror: true,
			separate: true,
			material: { color: 'chrome', preset: { kind: 'chrome' } }
		},
		{
			id: 'velvet_earpad',
			shape: { type: 'torus', radius: 0.068, tube: 0.024 },
			position: [0.095, 0.218, 0.01],
			rotation: [0, 0, 82],
			mirror: true,
			separate: true,
			material: { color: 'velvet', preset: { kind: 'velvet' }, sheen: 0.96, sheenColor: '#cbd5e1' }
		}
	]
});

export const HYPERREAL_TEMPLATES: Omit<Template, 'description'>[] = [
	{
		id: 'chronograph_watch',
		title: 'Mechanical Dive Chronograph',
		tags: ['hyperreal', 'product', 'watch', 'glass', 'metal', 'prop'],
		scene: chronographWatch
	},
	{
		id: 'vintage_camera',
		title: 'Rangefinder Camera',
		tags: ['hyperreal', 'product', 'camera', 'glass', 'leather', 'prop'],
		scene: vintageCamera
	},
	{
		id: 'crystal_decanter',
		title: 'Cut-Crystal Elixir Decanter',
		tags: ['hyperreal', 'product', 'glass', 'crystal', 'liquid', 'prop'],
		scene: crystalDecanter
	},
	{
		id: 'tactical_helmet',
		title: 'Hard-Surface Pilot Helmet',
		tags: ['hyperreal', 'sci-fi', 'helmet', 'armor', 'weathered', 'glass'],
		scene: tacticalHelmet
	},
	{
		id: 'jade_guardian',
		title: 'Imperial Jade Guardian Sculpture',
		tags: ['hyperreal', 'sculpture', 'jade', 'subsurface', 'creature', 'art'],
		scene: jadeGuardian
	},
	{
		id: 'studio_headphones',
		title: 'Reference Planar Headphones',
		tags: ['hyperreal', 'product', 'audio', 'carbon', 'velvet', 'prop'],
		scene: studioHeadphones
	}
];
