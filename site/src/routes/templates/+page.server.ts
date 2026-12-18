import { TEMPLATES } from '../../../../src/templates/index';
import { templates as docTemplates } from '$lib/docs';

export const prerender = true;

export const load = () => {
	const thumbById = new Map(docTemplates.map((t) => [t.id, t.src]));
	const allTags = [...new Set(TEMPLATES.flatMap((t) => t.tags))].sort();
	return {
		allTags,
		templates: TEMPLATES.map((t) => ({
			id: t.id,
			title: t.title,
			tags: t.tags,
			description: t.description,
			thumb: thumbById.get(t.id) ?? '',
			partsCount: t.scene.parts.filter((p) => !p.hidden).length,
			clips: (t.scene.clips ?? []).map((c) => c.id),
			sockets: t.scene.parts.filter((p) => p.socket).map((p) => `SOCKET_${p.socket}`)
		}))
	};
};
