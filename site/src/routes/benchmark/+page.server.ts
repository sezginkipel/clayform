import { TEMPLATES } from '../../../../src/templates/index';
import { templates as docTemplates } from '$lib/docs';

export const prerender = true;

export const load = () => {
	const thumbById = new Map(docTemplates.map((t) => [t.id, t.src]));

	const rows = TEMPLATES.map((t) => {
		const s = t.scene;
		const parts = s.parts.length;
		const mirrored = s.parts.filter((p) => p.mirror).length;
		const sculpts = s.sculpts?.length ?? 0;
		const clips = s.clips?.map((c) => c.id) ?? [];
		const effects = s.effects?.map((e) => e.id) ?? [];
		const resolution = s.settings?.resolution ?? 96;
		return {
			id: t.id,
			title: t.title,
			tags: t.tags,
			thumb: thumbById.get(t.id) ?? '',
			parts,
			mirrored,
			sculpts,
			clips,
			effects,
			resolution
		};
	});

	const totalParts = rows.reduce((acc, r) => acc + r.parts, 0);
	const totalClips = rows.reduce((acc, r) => acc + r.clips.length, 0);
	const totalEffects = rows.reduce((acc, r) => acc + r.effects.length, 0);
	const hyperrealCount = rows.filter((r) => r.tags.includes('hyperreal')).length;

	const tokenCases = [
		{
			id: 'chronograph_watch',
			task: 'Dive Chronograph (Sapphire IOR 1.77 + 12 Indices + Hands + Brushed Titanium + Leather)',
			prompt: 'chronograph watch',
			bpyTokens: 4650
		},
		{
			id: 'tactical_helmet',
			task: 'Hard-Surface Sci-Fi Helmet (Boolean Visor Bay + SDF Curvature Wear + Panel Line + Carbon)',
			prompt: 'tactical pilot helmet',
			bpyTokens: 4100
		},
		{
			id: 'crystal_decanter',
			task: 'Cut-Crystal Decanter (Dispersive Glass + Amber Volume + Submerged Siphon + Marble Base)',
			prompt: 'crystal decanter',
			bpyTokens: 3450
		},
		{
			id: 'knight',
			task: 'Rigged Medieval Knight (Humanoid Skeleton + IK + Walk/Idle Clips + Equipment Socket)',
			prompt: 'royal knight with velvet cape and fur',
			bpyTokens: 6900
		}
	].map((c) => {
		const tpl = TEMPLATES.find((t) => t.id === c.id)!;
		const jsonBytes = JSON.stringify(tpl.scene).length;
		const clayTokens = Math.ceil(jsonBytes / 4);
		const promptTokens = Math.max(3, Math.ceil(c.prompt.length / 4));
		return {
			...c,
			jsonBytes,
			clayTokens,
			promptTokens,
			savingVsBpyPct: Math.round((1 - clayTokens / c.bpyTokens) * 100)
		};
	});

	return {
		summary: {
			templates: rows.length,
			hyperrealCount,
			passRate: 100,
			totalParts,
			totalClips,
			totalEffects,
			mcpSchemaKb: 7.8
		},
		tokenCases,
		rows
	};
};
