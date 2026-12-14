/**
 * The Clayform scene document.
 *
 * This is the single source of truth an agent edits. It is deliberately
 * semantic: parts have ids and roles, they attach to each other by side
 * ("the horn sits on the head's top") instead of raw coordinates, sculpting is
 * anchored the same way, and animation is described as intent ("walk") rather
 * than keyframes. Everything else (meshing, rigging, baking) is derived.
 *
 * Conventions: meters, +Y up, the model faces +Z (front), the model's own
 * left is +X. Rotations are Euler degrees applied X, then Y, then Z.
 */

import { z } from 'zod';
import { PRESETS } from './materials.js';
import { migrate } from './migrate.js';
import { Style, loadStyle } from './style.js';

export const FORMAT = 'clayform/1';

const num = z.number().finite();
const pos = num.positive();
export const Vec3 = z.tuple([num, num, num]);
export type Vec3 = z.infer<typeof Vec3>;

export const Id = z
	.string()
	.regex(/^[a-z][a-z0-9_]{0,47}$/, 'ids are lowercase snake_case: start with a letter, then letters, digits or _ (max 48)');

export const Color = z
	.string()
	.regex(/^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|[a-z][a-z0-9_]{0,31})$/, 'use #rrggbb, #rgb or a palette key such as "skin"');

/* ------------------------------------------------------------------ shapes */

export const Shape = z.discriminatedUnion('type', [
	z.strictObject({ type: z.literal('sphere'), radius: pos }),
	z.strictObject({ type: z.literal('ellipsoid'), radii: z.tuple([pos, pos, pos]) }),
	z.strictObject({
		type: z.literal('box'),
		size: z.tuple([pos, pos, pos]).describe('full width, height, depth'),
		rounding: num.min(0).optional().describe('edge radius in meters')
	}),
	z.strictObject({
		type: z.literal('capsule'),
		length: pos.describe('total length along local Y including both caps'),
		radius: pos
	}),
	z.strictObject({
		type: z.literal('cylinder'),
		height: pos.describe('along local Y'),
		radius: pos,
		rounding: num.min(0).optional(),
		sides: z.number().int().min(3).max(16).optional().describe('faceted: 6 = hexagonal prism (crystals, pencils, tiles); default round')
	}),
	z.strictObject({
		type: z.literal('cone'),
		height: pos.describe('along local Y, base at the bottom'),
		radius: pos.describe('base radius'),
		topRadius: num.min(0).optional().describe('0 = pointed (default)'),
		rounding: num.min(0).optional(),
		sides: z.number().int().min(3).max(16).optional().describe('faceted: 4 = pyramid, 6 = crystal point; default round')
	}),
	z.strictObject({
		type: z.literal('torus'),
		radius: pos.describe('ring radius, ring lies in the local XZ plane'),
		tube: pos
	}),
	z.strictObject({
		type: z.literal('prism'),
		size: z.tuple([pos, pos, pos]).describe('triangular cross-section in XY (peak on top), extruded along Z — roofs, blades'),
		rounding: num.min(0).optional()
	}),
	z.strictObject({
		type: z.literal('mesh'),
		src: z.string().min(1).max(500).describe('path to a .glb or .obj (absolute, or relative to where the server runs / the workspace)'),
		size: pos.optional().describe('scale so the longest axis is this many meters; default keeps the file\'s units'),
		resolution: z.number().int().min(16).max(160).optional().describe('distance grid cells on the longest axis (default 64)'),
		keep: z.boolean().optional().describe('keep the file\'s own triangles (fine and sharp detail survives) instead of rebuilding it from the distance grid; it is then always a separate mesh')
	}),
	z.strictObject({
		type: z.literal('sheet'),
		size: z.tuple([pos, pos]).describe('width (local X) and height (local Y); the sheet faces +Z'),
		thickness: pos.optional().describe('meters (default 0.004): leaves, paper, cloth, flags, sails, cards'),
		bend: num.min(-340).max(340).optional().describe('total curl in degrees along its height, toward +Z (negative: toward -Z)'),
		wave: z.strictObject({ amplitude: num.min(0), length: pos }).optional().describe('ripples across its width, like a flag or a curtain')
	}),
	z.strictObject({
		type: z.literal('lathe'),
		profile: z
			.array(z.tuple([num.min(0), num]))
			.min(2)
			.max(64)
			.describe('[radius, height] points from bottom to top, spun around local Y — vases, bottles, columns, lamp shades, chess pieces'),
		sides: z.number().int().min(3).max(16).optional().describe('faceted around Y (6 = hexagonal); default round'),
		smooth: z.boolean().optional().describe('run a smooth curve through the points instead of straight segments'),
		shell: pos.optional().describe('wall thickness: an open-topped wall along the profile instead of a solid — cups, bowls, vases, lamp shades, bells')
	}),
	z.strictObject({
		type: z.literal('extrude'),
		outline: z.array(z.tuple([num, num])).min(3).max(128).describe('closed [x, y] outline in local XY (no crossings), pushed out along local Z — signs, gears, keys, shields, panels'),
		depth: pos.describe('thickness along Z'),
		rounding: num.min(0).optional().describe('round every edge by this radius'),
		bevel: num.min(0).optional().describe('45° chamfer on the front and back rims'),
		taper: num.min(0.05).max(4).optional().describe('the front face is this many times the back face (1 = straight)'),
		smooth: z.boolean().optional().describe('run a smooth closed curve through the points instead of straight segments')
	}),
	z.strictObject({
		type: z.literal('text'),
		text: z.string().min(1).max(40).regex(/^[A-Za-z0-9 .,:;!?'"()+\-/#&%*=<>_]+$/, 'letters, digits, spaces and common punctuation'),
		height: pos.describe('letter height in meters'),
		depth: pos.describe('extrusion along Z'),
		rounding: num.min(0).optional().describe('soften the block letters (default a sixth of a stroke)')
	}),
	z.strictObject({
		type: z.literal('terrain'),
		size: z.tuple([pos, pos]).describe('width (X) and depth (Z)'),
		height: pos.describe('highest hills above the base'),
		base: pos.optional().describe('solid thickness under the lowest point (default 0.3 × height)'),
		scale: pos.optional().describe('feature size of the hills in meters (default a third of the width)'),
		roughness: num.min(0).max(1).optional().describe('0 = smooth rolling hills, 1 = broken rocky ground (default 0.4)'),
		seed: z.number().int().optional().describe('another seed, another landscape')
	}),
	z.strictObject({
		type: z.literal('tube'),
		points: z.array(Vec3).min(2).max(64).describe('local points of a smooth swept tube — tails, limbs, horns, tentacles'),
		radius: z.union([pos, z.array(pos).min(2).max(64)]).describe('one radius, or one per point for tapering')
	})
]);
export type Shape = z.infer<typeof Shape>;

/* ------------------------------------------------------------------ anchors */

export const SIDES = ['top', 'bottom', 'front', 'back', 'left', 'right', 'center'] as const;
export const Side = z.enum(SIDES);
export type Side = z.infer<typeof Side>;

export const Anchor = z.strictObject({
	to: Id.describe('id of the part to attach to'),
	side: Side.describe('world direction you look at the target from: top=+Y bottom=-Y front=+Z back=-Z left=+X (the model\'s left) right=-X; center = its center'),
	offset: z
		.tuple([num.min(-1).max(1), num.min(-1).max(1)])
		.optional()
		.describe('slide across that side, -1..1 of the target\'s half size in world axes (top/bottom: [x, z]; front/back: [x, y]; left/right: [z, y])'),
	embed: num.min(-1).max(1.5).optional().describe('how deep this part sinks in: 0 = just touching, 1 = its center sits on the surface, default 0.35, negative = gap'),
	align: z.boolean().optional().describe('rotate this part so its local +Y points along the surface normal (horns, legs, spikes)')
});
export type Anchor = z.infer<typeof Anchor>;

export const Point = z.strictObject({ point: Vec3.describe('world position') });
export const Target = z.union([Anchor, Point]);
export type Target = z.infer<typeof Target>;

/* ---------------------------------------------------------------- materials */

export const Weathering = z.strictObject({
	edgeWear: num.min(0).max(1).optional().describe('0..1 convex curvature wear exposing bright/scuffed edges'),
	wearColor: Color.optional().describe('edge wear color (default brighter/metallic base)'),
	wearRoughness: num.min(0).max(1).optional().describe('roughness on worn edges'),
	wearMetalness: num.min(0).max(1).optional().describe('metalness on worn edges'),
	cavityDirt: num.min(0).max(1).optional().describe('0..1 dirt/grime accumulated in concave crevices and occluded cavities'),
	dirtColor: Color.optional().describe('crevice dirt color (default dark earth #2b241e)'),
	dirtRoughness: num.min(0).max(1).optional().describe('roughness inside dirty crevices (default 0.94)'),
	moss: num.min(0).max(1).optional().describe('0..1 top-down moss/dust/snow layer on upward-facing normals'),
	mossColor: Color.optional().describe('top-down layer color (default moss #4a6b34)')
});
export type Weathering = z.infer<typeof Weathering>;

export const Material = z.strictObject({
	color: Color.optional().describe('#rrggbb, #rgb or a palette key; default a warm clay'),
	roughness: num.min(0).max(1).optional().describe('0 = mirror, 1 = matte (default 0.75)'),
	metalness: num.min(0).max(1).optional().describe('0 = dielectric (default), 1 = metal'),
	emissive: Color.optional().describe('glow color'),
	emissiveStrength: num.min(0).max(20).optional().describe('glow multiplier (default 1; >1 exports KHR_materials_emissive_strength)'),
	opacity: num.min(0).max(1).optional().describe('alpha opacity 0..1 (default 1; <1 exports glTF alphaMode BLEND)'),
	transmission: num.min(0).max(1).optional().describe('physical refractive glass/water transmission 0..1 (exports KHR_materials_transmission)'),
	ior: num.min(1).max(2.6).optional().describe('index of refraction (water 1.333, glass 1.52, crystal 2.15; exports KHR_materials_ior)'),
	thickness: num.min(0).max(5).optional().describe('volumetric glass/liquid thickness in meters (exports KHR_materials_volume)'),
	attenuationColor: Color.optional().describe('absorption tint inside volumetric glass/liquid'),
	clearcoat: num.min(0).max(1).optional().describe('lacquer / car-paint / wet clearcoat layer 0..1 (exports KHR_materials_clearcoat)'),
	clearcoatRoughness: num.min(0).max(1).optional().describe('roughness of the clearcoat layer 0..1 (default 0.04)'),
	sheen: num.min(0).max(1).optional().describe('velvet / microfiber grazing sheen 0..1 (exports KHR_materials_sheen)'),
	sheenColor: Color.optional().describe('sheen tint color'),
	iridescence: num.min(0).max(1).optional().describe('thin-film soap/visor/crystal iridescence 0..1 (exports KHR_materials_iridescence)'),
	subsurface: num.min(0).max(1).optional().describe('translucent subsurface light scattering 0..1 for jade, skin, wax, marble, porcelain, leaves'),
	subsurfaceColor: Color.optional().describe('internal subsurface scatter tint color (default warmer/richer base color)'),
	anisotropy: num.min(0).max(1).optional().describe('directional brushed-metal / spun-dial highlight stretch 0..1 (exports KHR_materials_anisotropy)'),
	anisotropyRotation: num.min(-180).max(180).optional().describe('anisotropy brush angle in degrees -180..180'),
	dispersion: num.min(0).max(2).optional().describe('chromatic prism dispersion in crystal/diamond glass 0..2 (exports KHR_materials_dispersion)'),
	weathering: Weathering.optional().describe('procedural SDF curvature edge-wear, cavity dirt, and top-down moss/dust'),
	preset: z
		.strictObject({
			kind: z.enum(PRESETS).describe('wood, planks, brick, stone, cobbles, tiles, metal, rust, fabric, leather, grass, bark, marble, sand, glass, water, chrome, car_paint, velvet, crystal_gem, ceramic, brushed_metal, carbon_fiber, knurled, anodized, damascus, jade, amber'),
			scale: pos.optional().describe('feature size in meters (a brick, a board, a stone); each kind has a sensible default'),
			accent: Color.optional().describe('the second colour (mortar, grout, rust, grain); default derived from the base colour'),
			relief: num.min(0).max(1).optional().describe('how deep the grooves read: crevice shading, and the normal map in textured exports (default 0.6)')
		})
		.optional()
		.describe('a named surface: the colour becomes that material, with its grooves and, in textured exports, its relief and shine')
});
export type Material = z.infer<typeof Material>;

export const Decal = z.strictObject({
	src: z.string().min(1).max(150_000).describe('PNG path, memory asset name, or data:image/png;base64,... projected onto this part'),
	side: Side.describe('which face of the part to project the image onto (front, top, left, right, back, bottom)'),
	offset: z.tuple([num.min(-1).max(1), num.min(-1).max(1)]).optional().describe('slide across the face in -1..1'),
	size: z.union([pos, z.tuple([pos, pos])]).optional().describe('width (or [width, height]) in meters on the surface'),
	rotation: num.min(-360).max(360).optional().describe('in-plane rotation in degrees'),
	opacity: num.min(0).max(1).optional().describe('decal opacity 0..1 (default 1)')
});
export type Decal = z.infer<typeof Decal>;

export const Fur = z.strictObject({
	count: z.number().int().min(1).max(4000).describe('number of hair/fur/grass cards or strands sprouted across this part'),
	length: pos.max(4).describe('strand length in meters'),
	width: pos.max(1).optional().describe('base ribbon/card width in meters (default 0.18 × length)'),
	taper: num.min(0).max(1).optional().describe('tip narrowing 0..1 (1 = pointed tip, default 0.85)'),
	curl: num.min(0).max(3).optional().describe('helical wave/curl amount along each strand (default 0.2)'),
	gravity: num.min(-2).max(2).optional().describe('downward droop factor (default 0.35; negative bends upward like flames/crests)'),
	color: Color.optional().describe('root color (default inherits part material color)'),
	tipColor: Color.optional().describe('tip gradient color (default slightly lighter than root)'),
	where: z.enum(['up', 'all']).optional().describe('up: top/mane surfaces; all (default): entire part surface'),
	seed: z.number().int().optional()
});
export type Fur = z.infer<typeof Fur>;

export const Wrap = z.strictObject({
	onto: Id.describe('target part id whose SDF surface this part (or curve array) shrinkwraps onto'),
	offset: num.min(-1).max(1).optional().describe('clearance above the target surface in meters (default 0 = flush)'),
	align: z.boolean().optional().describe('rotate the part so its local +Y follows the target surface normal (default true)')
});
export type Wrap = z.infer<typeof Wrap>;

export const IkConfig = z.strictObject({
	pole: Vec3.optional().describe('world-space IK pole target vector steering knee/elbow bend direction (e.g. [0, 0.5, 1] for knees forward)'),
	twist: num.min(0).max(1).optional().describe('forearm/thigh axial twist distribution 0..1 (default 0.5)')
});
export type IkConfig = z.infer<typeof IkConfig>;

export const Pattern = z.strictObject({
	kind: z.enum(['spots', 'stripes', 'noise', 'gradient']).describe('spots (Worley cells), stripes, noise blotches, gradient along an axis'),
	color: Color.describe('the second color painted by the pattern'),
	scale: pos.optional().describe('feature size in meters (spots/stripes/noise); for gradient the height it fades over'),
	amount: num.min(0).max(1).optional().describe('0..1 how strongly the pattern color shows (default 1)'),
	axis: z.enum(['x', 'y', 'z', 'around']).optional().describe('stripes/gradient direction in the part\'s local axes; around = vertical staves around local Y. default y')
});

export const Detail = z.strictObject({
	amount: num.min(0).max(0.5).describe('surface displacement in meters (rock, bark, lumps)'),
	scale: pos.describe('feature size in meters')
});

export const PIVOTS = ['center', 'top', 'bottom', 'front', 'back', 'left', 'right', 'attach'] as const;

export const Part = z.strictObject({
	id: Id.describe('unique snake_case id; a mirror twin is id + ".m" (exported to glTF as id_mirror)'),
	role: z
		.string()
		.regex(/^[a-z][a-z0-9_]{0,31}$/)
		.optional()
		.describe('semantic role used by animation and critics: body, head, leg, arm, tail, wing, wheel, rotor, eye, ear, horn, prop …'),
	label: z.string().max(80).optional().describe('free text for people'),
	shape: Shape.describe('see Shapes'),
	position: Vec3.optional().describe('relative to parent; with attach it is an extra world offset'),
	rotation: Vec3.optional().describe('Euler degrees XYZ'),
	scale: z.union([pos, z.tuple([pos, pos, pos])]).optional().describe('uniform or per local axis; the easy way to stretch a template part'),
	parent: Id.optional().describe('position/rotation are relative to this part and follow its rotation (ignored when attach is set)'),
	attach: Anchor.optional().describe('place on another part\'s surface; the part keeps its own rotation (use align to point it along the surface normal)'),
	op: z.enum(['add', 'carve', 'intersect']).optional().describe('add (default) merges, carve cuts away, intersect keeps only the overlap'),
	only: z.union([Id, z.array(Id).min(1).max(32)]).optional().describe('carve/intersect: cut only these parts (and their mirror twins) instead of everything listed before — a window through one wall, a roof clipped to its own box'),
	blend: num.min(0).max(1).optional().describe('smooth merge radius in meters with everything before it; 0 = hard seam'),
	chamfer: num.min(0).max(0.5).optional().describe('hard-surface 45° bevel width in meters along Boolean add/carve/intersect seams'),
	edges: z.enum(['auto', 'soft', 'sharp']).optional().describe('per-part hard-surface override: sharp keeps crisp CAD corners on this part even when the rest of the character is soft'),
	creaseAngle: num.min(5).max(120).optional().describe('dihedral angle threshold in degrees for splitting sharp normals on this part (default 40)'),
	cloth: z
		.strictObject({
			pin: z.enum(['left', 'right', 'top', 'bottom']).optional().describe('the edge held still, in the part\'s own frame: a flag at its pole (left, the default for role "flag"), a cape at the shoulders (top, the default otherwise)'),
			wind: num.min(0).max(30).optional().describe('m/s (default 4): how fast the waves run and how big they get; 0 keeps it still'),
			amplitude: num.min(0).max(2).optional().describe('meters the free edge swings at most (default a tenth of its length at wind 4)'),
			wavelength: pos.optional().describe('meters from one crest to the next (default seven tenths of its length)'),
			collide: z.boolean().optional().describe('repel cloth vertices out of the body SDF so capes and skirts drape without clipping (default true)'),
			gravity: num.min(0).max(5).optional().describe('natural drape sag in meters toward -Y (default 0.04)')
		})
		.optional()
		.describe('flutter & collision drape: a separate part (a sheet: flag, cape, sail, banner) ripples in every clip, baked as morph targets'),
	curve: num.min(-2).max(2).optional().describe('bend the part along its local X: both ends rise this many meters above the middle (a smiling mouth, an arched brow, a banana); negative drops them'),
	wrap: Wrap.optional().describe('shrinkwrap this part (or curve array) onto another part\'s SDF surface'),
	fur: Fur.optional().describe('sprout procedural hair, fur, or grass cards/strands across this part\'s surface'),
	decals: z.array(Decal).max(16).optional().describe('projected PNG image decals / logos stamped onto this part'),
	ik: IkConfig.optional().describe('inverse-kinematics pole vector and axial twist settings for limb chains'),
	material: Material.optional().describe('see Material'),
	pattern: Pattern.optional().describe('see Pattern'),
	detail: Detail.optional().describe('see Detail'),
	mirror: z.boolean().optional().describe('add a mirrored twin across X (id + ".m")'),
	repeat: z
		.strictObject({
			count: z.number().int().min(2).max(256).describe('how many in all, the part itself included'),
			step: Vec3.optional().describe('world offset from one to the next (meters)'),
			turn: num.min(-360).max(360).optional().describe('degrees each one turns from the last, around `axis` through the centre of `around`'),
			axis: z.enum(['x', 'y', 'z']).optional().describe('axis of the turn (default y)'),
			around: Id.optional().describe('part whose centre the turn goes around (default the part this one attaches to, else the world origin)'),
			rows: z.strictObject({ count: z.number().int().min(2).max(64), step: Vec3 }).optional().describe('a second direction: the whole row repeated this many times (a grid of windows)'),
			path: z.array(Vec3).min(2).max(128).optional().describe('3D spline control points [x, y, z] — arrays copies evenly by arc-length along a smooth Catmull-Rom curve (chains, cables, tracks, vines, trim)'),
			alignPath: z.boolean().optional().describe('orient each copy along the curve\'s parallel-transport tangent frame (default true when path is set)'),
			closed: z.boolean().optional().describe('close the 3D path into a continuous loop (belts, necklaces, tank treads)')
		})
		.optional()
		.describe('copies of this part and everything on it: window grids, fence posts, stairs, spokes, columns, or curve arrays along a 3D path (ids id.2, id.3 …)'),
	scatter: z
		.strictObject({
			on: Id.describe('the part whose surface the copies are spread over'),
			count: z.number().int().min(1).max(256),
			where: z.enum(['up', 'all']).optional().describe('up (default): surfaces facing up, like ground or a roof; all: every side'),
			align: z.boolean().optional().describe('stand each copy along the surface normal (default true); false keeps them upright'),
			embed: num.min(-1).max(1.5).optional().describe('how deep each copy sinks in (default 0.35, as in attach)'),
			minGap: num.min(0).optional().describe('keep copies at least this far apart (meters)'),
			scale: z.tuple([pos, pos]).optional().describe('random size range, e.g. [0.7, 1.3]'),
			spin: z.boolean().optional().describe('random turn around each copy\'s own up axis (default true)'),
			seed: z.number().int().optional()
		})
		.optional()
		.describe('spread copies of this part over another part\'s surface: spikes on a back, rivets, flowers and rocks on terrain, moss on a roof'),
	separate: z.boolean().optional().describe('mesh on its own instead of fusing into the body (wheels, props that spin, held items)'),
	pivot: z.union([z.enum(PIVOTS), Vec3]).optional().describe('joint location for animation; default: attach point, else top for legs/arms, else center'),
	socket: z
		.string()
		.regex(/^[a-z][a-z0-9_]{0,31}$/)
		.optional()
		.describe('name an engine attachment socket at this part (e.g. "hand_r", "hand_l", "head", "back", "weapon"); exported to glTF as an empty node named "SOCKET_<name>" under this part or its bone, ready for runtime equipment in Godot, Unity, or Unreal'),
	hidden: z.boolean().optional().describe('not meshed; still usable as an anchor or joint')
});
export type Part = z.infer<typeof Part>;

/* -------------------------------------------------------------------- sculpt */

export const Sculpt = z.strictObject({
	id: Id.describe('unique sculpt id'),
	kind: z.enum(['inflate', 'dent', 'flatten', 'crease', 'noise', 'chamfer', 'panel_line']).describe('inflate/dent push out/in, flatten cuts a plane, crease cuts a soft groove, panel_line cuts a crisp hard-surface CAD seam from at to to, chamfer bevels an edge from at to to, noise roughens'),
	at: Target.optional().describe('where; required except for a global noise'),
	to: Target.optional().describe('crease / panel_line / chamfer end point'),
	radius: pos.describe('area of influence in meters'),
	amount: num.min(0).max(1).describe('meters: push for inflate/dent/noise, groove depth for crease/panel_line, how deep flatten/chamfer cuts'),
	normal: Vec3.optional().describe('flatten plane normal; default: the surface normal at `at`'),
	scale: pos.optional().describe('noise feature size'),
	mirror: z.boolean().optional().describe('also apply at the mirrored position across X')
});
export type Sculpt = z.infer<typeof Sculpt>;

/* --------------------------------------------------------------- expressions */

export const EXPRESSION_PRESETS = ['blink', 'smile', 'frown', 'open_mouth', 'surprise'] as const;

export const Expression = z.strictObject({
	id: Id.describe('expression id, becomes the morph target name'),
	preset: z
		.enum(EXPRESSION_PRESETS)
		.optional()
		.describe('start from a built-in face: blink (needs eye parts), smile, frown, open_mouth, surprise (need a mouth part: role or id "mouth")'),
	parts: z
		.record(
			z.string(),
			Part.pick({ shape: true, position: true, rotation: true, scale: true, blend: true, curve: true })
				.extend({ attach: Anchor.partial().optional() })
				.partial()
		)
		.optional()
		.describe('how parts change with this expression, merged like update_part (shape, position, rotation, scale, attach, blend, curve)'),
	sculpts: z.array(Sculpt).max(16).optional().describe('sculpts added with this expression (a dent for a dimple, an inflate for a cheek)')
});
export type Expression = z.infer<typeof Expression>;

/* ----------------------------------------------------------------- animation */

export const CLIP_TYPES = ['idle', 'walk', 'run', 'hop', 'fly', 'swim', 'drive', 'spin', 'hover', 'wave', 'nod', 'attack', 'jump', 'sit', 'turn', 'die', 'reach', 'point', 'pickup', 'look', 'blink', 'talk', 'expression', 'wind', 'blend', 'keyframes'] as const;

export const Key = z.strictObject({
	t: num.min(0).describe('seconds'),
	rotation: Vec3.optional().describe('degrees around the part\'s pivot, world axes'),
	offset: Vec3.optional().describe('meters, added to rest position')
});

export const Track = z.strictObject({ part: z.string().describe('part id (twins: "id.m")'), keys: z.array(Key).min(1).max(256).describe('keys sorted by t; eased in and out') });

export const Clip = z.strictObject({
	id: Id.describe('clip id, becomes the glTF animation name'),
	type: z.enum(CLIP_TYPES).describe('the motion intent; see Clip types'),
	speed: num.min(0.05).max(10).optional().describe('cycle speed multiplier'),
	amplitude: num.min(0).max(4).optional().describe('motion size multiplier'),
	duration: num.min(0.1).max(60).optional().describe('seconds; default one natural cycle'),
	target: Id.optional().describe('part to drive for wave/nod/spin/attack/reach/point/pickup (default: auto)'),
	at: z
		.union([Vec3, Id])
		.optional()
		.describe('reach/point/pickup/look: where, as a world point [x, y, z] in meters (the model stands on y=0 and faces +Z) or a part id (its center)'),
	lookAt: z
		.union([Vec3, Id])
		.optional()
		.describe('keep the head turned to this point or part through the whole clip, on top of its own motion'),
	expression: Id.optional().describe('expression: the one to show (fades in, holds, fades out); blink/talk: the one to use (default: the blink / open_mouth expression)'),
	face: z.record(z.string(), num.min(0).max(1)).optional().describe('hold expressions at these weights through the whole clip, e.g. { "smile": 1 } to walk smiling'),
	from: Id.optional().describe('blend: the clip to fade out of'),
	to: Id.optional().describe('blend: the clip to fade into; the blend ends where that clip starts, so play it next'),
	tracks: z.array(Track).max(128).optional().describe('keyframes (type "keyframes") or layered on top of a procedural clip'),
	fps: z.number().int().min(4).max(60).optional().describe('sample rate for export (default 30)'),
	secondary: z.boolean().optional().describe('springy follow-through on tails, ears and antennas, driven by how the body moves (default true)')
});
export type Clip = z.infer<typeof Clip>;

/* ------------------------------------------------------------------- effects */

export const EFFECT_PRESETS = ['fire', 'smoke', 'sparks', 'magic', 'explosion', 'dust', 'snow', 'rain', 'bubbles', 'heal'] as const;

const Range = z.tuple([num, num]);

export const Effect = z.strictObject({
	id: Id.describe('effect id'),
	preset: z.enum(EFFECT_PRESETS).optional().describe('starting parameters; every other field overrides it'),
	count: z.number().int().min(1).max(4000).optional().describe('particles alive at once (approx.)'),
	lifetime: Range.optional().describe('seconds [min, max]'),
	speed: Range.optional().describe('m/s [min, max]'),
	direction: Vec3.optional().describe('main emission direction (default up)'),
	spread: num.min(0).max(180).optional().describe('cone half-angle in degrees'),
	gravity: num.min(-50).max(50).optional().describe('m/s² along -Y (negative floats up)'),
	drag: num.min(0).max(10).optional().describe('linear drag, 1/s'),
	size: Range.optional().describe('particle size in meters [start, end]'),
	colors: z.array(Color).min(1).max(8).optional().describe('color over life'),
	alpha: Range.optional().describe('opacity [start, end]'),
	emitter: z
		.strictObject({ shape: z.enum(['point', 'sphere', 'disc', 'box']), size: num.min(0).optional() })
		.optional()
		.describe('where particles are born: point, sphere, disc (flat, XZ) or box, with a size in meters'),
	blend: z.enum(['additive', 'alpha']).optional().describe('additive for glowing effects, alpha for smoke and dust'),
	burst: z.boolean().optional().describe('emit everything at t=0 instead of continuously'),
	duration: num.min(0.1).max(10).optional().describe('seconds baked'),
	frames: z.number().int().min(1).max(64).optional().describe('flipbook frames (default 16)'),
	tile: z.number().int().min(32).max(512).optional().describe('flipbook tile size in px'),
	seed: z.number().int().optional().describe('change for a different but repeatable variation'),
	at: Target.optional().describe('where it sits on the model (preview only)')
});
export type Effect = z.infer<typeof Effect>;

/* --------------------------------------------------------------------- scene */

export const Settings = z.strictObject({
	resolution: z.number().int().min(16).max(256).optional().describe('cells along the longest axis (detail vs. triangles), default 96'),
	ground: z.enum(['auto', 'none']).optional().describe('auto lifts/drops the model so it stands on y=0 (default)'),
	symmetry: z.enum(['x', 'none']).optional().describe('declare mirror symmetry so critics check it'),
	budget: z.number().int().min(100).max(2_000_000).optional().describe('triangle budget for critics'),
	screenHeight: z.number().int().min(16).max(2048).optional().describe('how tall the model appears in the game, in pixels; critics flag details a player cannot see at that size'),
	gridSnap: pos.max(64).optional().describe('modular tile step in meters (e.g. 1 or 2); critics check that the horizontal footprint snaps to multiples of this step for Godot GridMap / Unity Tilemap'),
	ao: z.boolean().optional().describe('compute ambient occlusion into vertex shading (default true)'),
	edges: z.enum(['soft', 'sharp']).optional().describe('soft (default) rounds edges to the cell size, good for organic shapes; sharp keeps real corners and edges (crates, blades, buildings, robots)'),
	skinning: z.enum(['blend', 'smooth']).optional().describe('blend (default): weights within seam blend radius; smooth: heat-diffusion multi-bone skinning across connected limb/spine joints'),
	uvMode: z.enum(['charts', 'conformal']).optional().describe('charts (default): fast 6-axis planar projection; conformal: harmonic LSCM seam unwrapping for low-distortion curved textures'),
	rig: z.enum(['auto', 'none']).optional().describe('auto: skeleton from parts when clips exist')
});
export type Settings = z.infer<typeof Settings>;

export const SceneLight = z.strictObject({
	id: Id.describe('light id, exported via KHR_lights_punctual'),
	type: z.enum(['directional', 'point', 'spot']).describe('punctual light kind'),
	color: Color.optional().describe('light color (default #ffffff)'),
	intensity: num.min(0).max(100_000).optional().describe('luminous intensity (candela for point/spot, lux for directional; default 2.5)'),
	position: Vec3.optional().describe('world position in meters (default [2, 3, 2])'),
	target: Vec3.optional().describe('world point directional/spot lights aim toward (default [0, 0.5, 0])'),
	range: pos.optional().describe('cutoff distance in meters for point/spot lights'),
	innerConeAngle: num.min(0).max(89).optional().describe('spot inner cone half-angle in degrees (default 20)'),
	outerConeAngle: num.min(1).max(90).optional().describe('spot outer cone half-angle in degrees (default 38)')
});
export type SceneLight = z.infer<typeof SceneLight>;

export const SceneCamera = z.strictObject({
	id: Id.describe('camera id, exported as a glTF camera node'),
	type: z.enum(['perspective', 'orthographic']).optional().describe('projection mode (default perspective)'),
	position: Vec3.describe('camera eye position in meters'),
	target: Vec3.optional().describe('look-at target in meters (default [0, 0.5, 0])'),
	fov: num.min(5).max(150).optional().describe('vertical field of view in degrees for perspective cameras (default 38)'),
	zoom: pos.optional().describe('half-height magnification in meters for orthographic cameras (default 1.0)'),
	near: pos.optional().describe('near clip plane in meters (default 0.01)'),
	far: pos.optional().describe('far clip plane in meters (default 100)')
});
export type SceneCamera = z.infer<typeof SceneCamera>;

export const Scene = z.strictObject({
	format: z.literal(FORMAT).describe('document version'),
	name: z.string().min(1).max(80).describe('display name; also the glTF scene name'),
	notes: z.string().max(2000).optional().describe('free text: intent, constraints, what to keep'),
	palette: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,31}$/, 'palette names are lowercase snake_case, like skin or wood_dark'), z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'palette colors are #rrggbb or #rgb')).optional().describe('named colors parts refer to — recolor a model by editing one entry'),
	style: z.union([z.string().min(1).max(500), Style]).optional().describe('a style sheet (path to a .style.json, or inline) shared across a pack: palette, material defaults, settings, height ranges'),
	category: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/).optional().describe('what this is in the pack (character, prop, building …); the style checks its height'),
	settings: Settings.optional().describe('see Settings'),
	parts: z.array(Part).max(256).describe('in blend order: blend and carve act on the parts listed before them'),
	sculpts: z.array(Sculpt).max(128).optional().describe('applied in order after all parts'),
	expressions: z.array(Expression).max(16).optional().describe('faces the model can make, exported as morph targets; clips blink, talk and show them'),
	clips: z.array(Clip).max(32).optional().describe('animations; the rig is built automatically'),
	effects: z.array(Effect).max(16).optional().describe('particle effects baked to flipbooks'),
	lights: z.array(SceneLight).max(16).optional().describe('punctual lights exported into glTF via KHR_lights_punctual and rendered in beauty / studio views'),
	cameras: z.array(SceneCamera).max(16).optional().describe('framed glTF cameras exported into the scene graph')
});
export type Scene = z.infer<typeof Scene>;

/* ---------------------------------------------------------------- integrity */

export interface Problem {
	path: string;
	message: string;
}

/**
 * Cross-reference checks zod cannot express: unique ids, references that
 * exist, no parent/attach cycles, palette keys that resolve.
 */
export function integrity(s: Scene): Problem[] {
	const out: Problem[] = [];
	const ids = new Set<string>();
	s.parts.forEach((p, i) => {
		if (ids.has(p.id)) out.push({ path: `parts[${i}].id`, message: `duplicate part id "${p.id}"` });
		ids.add(p.id);
	});
	let stylePalette: Record<string, string> = {};
	if (s.style) {
		try {
			stylePalette = loadStyle(s.style).palette ?? {};
		} catch (e) {
			out.push({ path: 'style', message: e instanceof Error ? e.message : String(e) });
		}
	}
	const colorOk = (c: string | undefined) => !c || c.startsWith('#') || (s.palette && c in s.palette) || c in stylePalette;
	s.parts.forEach((p, i) => {
		const ref = p.attach?.to ?? p.parent;
		if (ref && !ids.has(ref)) out.push({ path: `parts[${i}]`, message: `"${p.id}" refers to unknown part "${ref}"` });
		if (ref === p.id) out.push({ path: `parts[${i}]`, message: `"${p.id}" cannot attach to itself` });
		for (const c of [
			p.material?.color,
			p.material?.emissive,
			p.material?.attenuationColor,
			p.material?.sheenColor,
			p.material?.weathering?.wearColor,
			p.material?.weathering?.dirtColor,
			p.material?.weathering?.mossColor,
			p.fur?.color,
			p.fur?.tipColor,
			p.pattern?.color
		])
			if (!colorOk(c)) out.push({ path: `parts[${i}].material`, message: `palette has no color "${c}" — add it to palette or use #rrggbb` });
		if (p.wrap) {
			if (!ids.has(p.wrap.onto)) out.push({ path: `parts[${i}].wrap.onto`, message: `"${p.id}" wraps onto unknown part "${p.wrap.onto}"` });
			else if (p.wrap.onto === p.id) out.push({ path: `parts[${i}].wrap.onto`, message: `"${p.id}" cannot wrap onto itself` });
		}
		if (p.shape.type === 'tube' && Array.isArray(p.shape.radius) && p.shape.radius.length !== p.shape.points.length)
			out.push({ path: `parts[${i}].shape.radius`, message: `tube has ${p.shape.points.length} points but ${p.shape.radius.length} radii` });
		if (p.repeat?.around && !ids.has(p.repeat.around)) out.push({ path: `parts[${i}].repeat.around`, message: `"${p.id}" turns around unknown part "${p.repeat.around}"` });
		if (p.scatter) {
			if (!ids.has(p.scatter.on)) out.push({ path: `parts[${i}].scatter.on`, message: `"${p.id}" is scattered on unknown part "${p.scatter.on}"` });
			else if (p.scatter.on === p.id) out.push({ path: `parts[${i}].scatter.on`, message: `"${p.id}" cannot be scattered on itself` });
			if (p.repeat) out.push({ path: `parts[${i}]`, message: `"${p.id}" has both repeat and scatter — pick one` });
			if (p.scatter.scale && p.scatter.scale[0] > p.scatter.scale[1]) out.push({ path: `parts[${i}].scatter.scale`, message: 'scale is [smallest, largest]' });
		}
		if (p.only) {
			if (!p.op || p.op === 'add') out.push({ path: `parts[${i}].only`, message: `"only" limits a carve or an intersect — give "${p.id}" op "carve" or "intersect", or remove "only"` });
			for (const t of Array.isArray(p.only) ? p.only : [p.only]) {
				if (!ids.has(t)) out.push({ path: `parts[${i}].only`, message: `"${p.id}" cuts unknown part "${t}"` });
				else if (t === p.id) out.push({ path: `parts[${i}].only`, message: `"${p.id}" cannot cut itself` });
			}
		}
		if (p.shape.type === 'capsule' && p.shape.length < p.shape.radius * 2)
			out.push({ path: `parts[${i}].shape.length`, message: `capsule length must be at least 2 × radius (${(p.shape.radius * 2).toFixed(3)})` });
	});
	// cycles
	const byId = new Map(s.parts.map((p) => [p.id, p]));
	for (const p of s.parts) {
		const seen = new Set<string>();
		let cur: Part | undefined = p;
		while (cur) {
			if (seen.has(cur.id)) {
				out.push({ path: 'parts', message: `attach/parent cycle through "${p.id}"` });
				break;
			}
			seen.add(cur.id);
			const next: string | undefined = cur.attach?.to ?? cur.parent;
			cur = next ? byId.get(next) : undefined;
		}
	}
	const refTarget = (t: Target | undefined, path: string) => {
		if (t && 'to' in t && !ids.has(t.to)) out.push({ path, message: `unknown part "${t.to}"` });
	};
	const sids = new Set<string>();
	(s.sculpts ?? []).forEach((sc, i) => {
		if (sids.has(sc.id)) out.push({ path: `sculpts[${i}].id`, message: `duplicate sculpt id "${sc.id}"` });
		sids.add(sc.id);
		refTarget(sc.at, `sculpts[${i}].at`);
		refTarget(sc.to, `sculpts[${i}].to`);
		if (!sc.at && sc.kind !== 'noise') out.push({ path: `sculpts[${i}].at`, message: `${sc.kind} needs "at"` });
		if ((sc.kind === 'crease' || sc.kind === 'panel_line' || sc.kind === 'chamfer') && !sc.to)
			out.push({ path: `sculpts[${i}].to`, message: `${sc.kind} needs "to" (end point)` });
	});
	const xids = new Set<string>();
	(s.expressions ?? []).forEach((e, i) => {
		if (xids.has(e.id)) out.push({ path: `expressions[${i}].id`, message: `duplicate expression id "${e.id}"` });
		xids.add(e.id);
		for (const id of Object.keys(e.parts ?? {})) if (!ids.has(id)) out.push({ path: `expressions[${i}].parts.${id}`, message: `unknown part "${id}"` });
		e.sculpts?.forEach((sc, j) => {
			refTarget(sc.at, `expressions[${i}].sculpts[${j}].at`);
			refTarget(sc.to, `expressions[${i}].sculpts[${j}].to`);
		});
		if (!e.preset && !e.sculpts?.length && !Object.keys(e.parts ?? {}).length) out.push({ path: `expressions[${i}]`, message: 'an expression needs a preset, parts or sculpts' });
	});
	const cids = new Set<string>();
	(s.clips ?? []).forEach((c, i) => {
		if (cids.has(c.id)) out.push({ path: `clips[${i}].id`, message: `duplicate clip id "${c.id}"` });
		cids.add(c.id);
		if (c.target && !ids.has(c.target)) out.push({ path: `clips[${i}].target`, message: `unknown part "${c.target}"` });
		for (const k of ['at', 'lookAt'] as const) {
			const v = c[k];
			if (typeof v === 'string' && !ids.has(v.replace(/\.m$/, ''))) out.push({ path: `clips[${i}].${k}`, message: `unknown part "${v}"` });
		}
		c.tracks?.forEach((t, j) => {
			if (!ids.has(t.part.replace(/\.m$/, ''))) out.push({ path: `clips[${i}].tracks[${j}]`, message: `unknown part "${t.part}"` });
		});
		if (c.type === 'keyframes' && !c.tracks?.length) out.push({ path: `clips[${i}]`, message: 'keyframes clip needs tracks' });
		const exprIds = new Set((s.expressions ?? []).map((e) => e.id));
		if (c.expression && !exprIds.has(c.expression)) out.push({ path: `clips[${i}].expression`, message: `unknown expression "${c.expression}"` });
		if (c.type === 'expression' && !c.expression) out.push({ path: `clips[${i}]`, message: 'expression clip needs "expression"' });
		for (const k of Object.keys(c.face ?? {})) if (!exprIds.has(k)) out.push({ path: `clips[${i}].face.${k}`, message: `unknown expression "${k}"` });
		if (c.type === 'blink' && !c.expression && !(s.expressions ?? []).some((e) => e.preset === 'blink' || e.id === 'blink'))
			out.push({ path: `clips[${i}]`, message: 'blink needs an expression to use: add { "id": "blink", "preset": "blink" } to expressions' });
		if (c.type === 'talk' && !c.expression && !(s.expressions ?? []).some((e) => e.preset === 'open_mouth' || e.id === 'open_mouth'))
			out.push({ path: `clips[${i}]`, message: 'talk needs an expression to use: add { "id": "open_mouth", "preset": "open_mouth" } to expressions' });
		if (c.type === 'blend') {
			for (const k of ['from', 'to'] as const) {
				const ref = c[k];
				const other = (s.clips ?? []).find((x) => x.id === ref);
				if (!ref) out.push({ path: `clips[${i}].${k}`, message: `blend needs "${k}" — the id of another clip` });
				else if (!other) out.push({ path: `clips[${i}].${k}`, message: `no clip "${ref}" to blend ${k}` });
				else if (other.type === 'blend') out.push({ path: `clips[${i}].${k}`, message: `"${ref}" is itself a blend — blend between two ordinary clips` });
			}
		}
	});
	const eids = new Set<string>();
	(s.effects ?? []).forEach((e, i) => {
		if (eids.has(e.id)) out.push({ path: `effects[${i}].id`, message: `duplicate effect id "${e.id}"` });
		eids.add(e.id);
		refTarget(e.at, `effects[${i}].at`);
		e.colors?.forEach((c) => {
			if (!colorOk(c)) out.push({ path: `effects[${i}].colors`, message: `palette has no color "${c}"` });
		});
	});
	const lids = new Set<string>();
	(s.lights ?? []).forEach((l, i) => {
		if (lids.has(l.id)) out.push({ path: `lights[${i}].id`, message: `duplicate light id "${l.id}"` });
		lids.add(l.id);
		if (!colorOk(l.color)) out.push({ path: `lights[${i}].color`, message: `palette has no color "${l.color}"` });
		if (l.innerConeAngle !== undefined && l.outerConeAngle !== undefined && l.innerConeAngle >= l.outerConeAngle)
			out.push({ path: `lights[${i}].innerConeAngle`, message: 'innerConeAngle must be smaller than outerConeAngle' });
	});
	const camIds = new Set<string>();
	(s.cameras ?? []).forEach((cam, i) => {
		if (camIds.has(cam.id)) out.push({ path: `cameras[${i}].id`, message: `duplicate camera id "${cam.id}"` });
		camIds.add(cam.id);
	});
	return out;
}

export function formatZodError(err: z.ZodError): string {
	return err.issues
		.slice(0, 12)
		.map((i) => `• ${i.path.join('.') || '(root)'}: ${i.message}`)
		.join('\n');
}

/** `migrated` lists the upgrades applied when the document was written in an older format. */
export type ParseResult = { ok: true; scene: Scene; migrated?: string[] } | { ok: false; error: string };

export function parseScene(input: unknown): ParseResult {
	const m = migrate(input, FORMAT);
	if (!m.ok) return { ok: false, error: m.error };
	const r = Scene.safeParse(m.doc);
	if (!r.success) return { ok: false, error: formatZodError(r.error) };
	const probs = integrity(r.data);
	if (probs.length) return { ok: false, error: probs.map((p) => `• ${p.path}: ${p.message}`).join('\n') };
	return m.steps.length ? { ok: true, scene: r.data, migrated: m.steps } : { ok: true, scene: r.data };
}

export function emptyScene(name: string): Scene {
	return { format: FORMAT, name, settings: {}, parts: [], sculpts: [], clips: [], effects: [] };
}
