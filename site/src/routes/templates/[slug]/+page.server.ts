import { error } from '@sveltejs/kit';
import { TEMPLATES } from '../../../../../src/templates/index';
import { templates as docTemplates } from '$lib/docs';

export const prerender = true;

export const entries = () => TEMPLATES.map((t) => ({ slug: t.id }));

export const load = ({ params }: { params: { slug: string } }) => {
	const found = TEMPLATES.find((t) => t.id === params.slug);
	if (!found) throw error(404, `Unknown 3D template "${params.slug}"`);

	const thumbById = new Map(docTemplates.map((t) => [t.id, t.src]));
	const jsonStr = JSON.stringify(found.scene, null, 2);
	const tokensEst = Math.max(40, Math.round(JSON.stringify(found.scene).length / 4));

	const related = TEMPLATES.filter(
		(other) => other.id !== found.id && other.tags.some((tag) => found.tags.includes(tag))
	)
		.slice(0, 6)
		.map((r) => ({
			id: r.id,
			title: r.title,
			thumb: thumbById.get(r.id) ?? '',
			tags: r.tags
		}));

	return {
		template: {
			id: found.id,
			title: found.title,
			description: found.description,
			tags: found.tags,
			thumb: thumbById.get(found.id) ?? '',
			scene: found.scene,
			jsonStr,
			tokensEst,
			parts: found.scene.parts
				.filter((p) => !p.hidden)
				.map((p) => ({
					id: p.id,
					role: p.role ?? 'part',
					shape: p.shape.type,
					mirror: Boolean(p.mirror),
					socket: p.socket ? `SOCKET_${p.socket}` : ''
				})),
			clips: (found.scene.clips ?? []).map((c) => ({ id: c.id, type: c.type })),
			sockets: found.scene.parts.filter((p) => p.socket).map((p) => `SOCKET_${p.socket}`)
		},
		related
	};
};
