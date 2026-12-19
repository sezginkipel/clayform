/**
 * Browser & Edge Worker entrypoint (`@s1444/clayform/browser`).
 *
 * Pure TypeScript/JavaScript with zero `node:*` imports — runs directly in
 * browsers, Vite/Next.js/SvelteKit client bundles, Web Workers, and Cloudflare Workers.
 */

export * from './core/schema.js';
export { applyOps, Op, merge, type OpResult } from './core/ops.js';
export { compile, sampleCurveFrames, evaluateWeathering, type Compiled, type Prim } from './core/compile.js';
export { buildScene, diffuseSkinWeights, type Build, type BuildOptions, type MeshData } from './core/build.js';
export { retopologizeBuild, exportQuadObj, bakeHighToLow, type RetopoOptions, type QuadMesh, type RetopoResult, type HighToLowResult } from './core/retopo.js';
export { registerMemoryAsset, unregisterMemoryAsset, clearMemoryAssets } from './core/fs-io.js';
export { readGlb, readObj, type TriMesh } from './core/meshload.js';
export { critique, extractFixes, formatReport, type Issue, type Report } from './critic/critics.js';
export { buildRig, sampleClip, poseMeshes, critiqueClip, type Rig, type SampledClip } from './anim/rig.js';
export { solveFabrik, twoBoneArm, twoBoneLeg } from './anim/ik.js';
export { parseBvh, extractGlbClips, retargetToScene, quatToClayEuler, type SourceAnimation, type SourceBone, type SourceBoneTrack, type RetargetOptions, type RetargetResult } from './anim/retarget.js';
export { humanoidSkeleton, boneName, REQUIRED_BONES, type Bone, type SkeletonNaming, type ExportSkeleton } from './anim/humanoid.js';
export { rigImportedMesh, type AutoRigOptions, type AutoRigArchetype } from './anim/autorig-mesh.js';
export { exportGlb, exportObj, aimMinusZRotation, type GlbOptions, type GlbResult } from './export/gltf.js';
export { conformalChartsOf, sampleDecalsAt, loadDecalImage, sampleHighFieldNormalAndAo, type ConformalChart } from './export/unwrap.js';
export {
	exportWebComponent,
	resolveWebHotspots,
	DEFAULT_SCROLL_STAGES,
	type WebExportFormat,
	type WebInteractionPreset,
	type WebHotspot,
	type WebScrollStage,
	type ResolvedWebHotspot,
	type WebExportOptions,
	type WebExportResult
} from './export/web.js';
export { exportPrefab, type PrefabEngine, type PrefabKind, type PrefabExportOptions, type PrefabExportResult, type PrefabFile } from './export/prefab.js';
export { bakeSpriteSheet, type SpriteSheetOptions, type SpriteSheetResult, type SpriteDirections, type SpriteFrameMeta } from './export/spritesheet.js';
export { bakeAtlas, flatten, outlineMesh, toonColors, type Atlas, type AtlasMesh, type AtlasSource, type AtlasOptions, type Shading } from './export/texture.js';
export { validateEngineGlb, type EngineValidation } from './export/validate-engine.js';
export { renderSheet, renderTiles, cameraFor, VIEWS, DEFAULT_VIEWS, type View, type Sheet, type SheetOptions } from './render/views.js';
export { renderBeauty, renderTurntable, LIGHTS, type BeautyOptions, type TurntableOptions, type LightPreset } from './render/beauty.js';
export { renderPathtraced, type PathtraceOptions, type StudioEnvPreset } from './render/pathtrace.js';
export { renderClipStrip } from './render/motion.js';
export { encodePng } from './render/png.js';
export { decodePng } from './render/pngdecode.js';
export { bakeEffect, resolveEffect, PRESETS as EFFECT_PRESETS_TABLE, type Flipbook } from './vfx/effects.js';
export { buildFurMesh, projectClothOutOfBody } from './hair-cloth.js';
export { Layout, parseLayout, expandLayout, buildLayout, critiqueLayout, describeLayout, exportLayoutInstancedGlb, type LayoutBuild, type Placed, type InstancedLayoutGlbResult } from './layout.js';
export { svgToParts, parseSvgContours, parsePathD, type SvgTo3DOptions } from './svg.js';
export { expandMacro, MACROS, type MacroKind, type MacroDescriptor, type MacroExpansion } from './macros.js';
export { damagedScene, fractureBuild, generateDamageStates, type DamageOptions, type DamageStatesResult } from './fracture.js';
export { fitReference, fitMultiView, silhouettePng, type MultiViewFit } from './reference.js';
export { measureBetween, measurePart, measureRatio, partAtPixel } from './measure.js';
export { TEMPLATES, getTemplate, type Template } from './templates/index.js';
export { HYPERREAL_TEMPLATES } from './templates/hyperreal.js';
export { LIBRARY, expandLibraryPart } from './library/parts.js';
export { quickCreate, type QuickCreateOptions, type QuickCreateResult } from './quick.js';
export {
	generateVariants,
	VARIANT_THEMES,
	DEFAULT_VARIANT_ORDER,
	type VariantThemeId,
	type VariantThemeSpec,
	type VariantOptions,
	type VariantItem,
	type VariantManifestEntry,
	type VariantBatchResult
} from './variants.js';
export { createStarterProject, type StarterStack, type StarterProjectOptions, type StarterProjectResult, type StarterFile } from './starter.js';
export { generateAgentConfigs, type AgentTarget, type ProjectStack, type AgentConfigFile } from './init-agent.js';
export {
	evaluateGeoGraph,
	GEO_GRAPH_PRESETS,
	type GeoGraph,
	type GeoNode,
	type GeoParamDef,
	type EvaluatedGeoGraph
} from './geonodes.js';
export {
	readStl,
	exportStl,
	export3mf,
	weldTriMesh,
	inspectExternalMesh,
	doctorMesh,
	type MeshDiagnosis,
	type MeshDoctorOptions,
	type MeshDoctorResult
} from './mesh-doctor.js';
export {
	buildWorld,
	sampleWorldHeight,
	WORLD_PRESETS,
	type WorldSpec,
	type WorldPropSpec,
	type WorldPathSpec,
	type TerrainPreset,
	type NavMeshResult,
	type PathVerification,
	type BuiltWorld
} from './world.js';
export {
	mixLayeredClip,
	bakeRigidBodyDestruction,
	exportStateMachine,
	type LayeredMixOptions,
	type PhysicsDestructionOptions,
	type PhysicsDestructionResult
} from './anim/nla-physics.js';
export { sketchToScene, type SketchTo3DOptions, type SketchTo3DResult } from './sketch-to-3d.js';
export {
	bakeProceduralMaterial,
	MATERIAL_RECIPES,
	type MaterialLayerNode,
	type MaterialGraphSpec,
	type ProceduralMaterialMaps
} from './material-graph.js';
export { renderViralShowcase, type ViralShowcaseOptions, type ViralShowcaseResult } from './showcase-card.js';
export {
	equipCharacter,
	generateWardrobeKit,
	EQUIPMENT_CATALOG,
	type EquipmentSlot,
	type BodyBuildPreset,
	type EquipmentItemId,
	type EquipmentDescriptor,
	type EquipCharacterOptions,
	type EquipCharacterResult,
	type WardrobeKitOptions,
	type WardrobeLoadoutEntry,
	type WardrobeKitResult
} from './character-kit.js';
export {
	buildDungeon,
	DUNGEON_PRESETS,
	type DungeonTheme,
	type DungeonSpec,
	type DungeonRoom,
	type BuiltDungeon
} from './dungeon.js';
export {
	synthesizeSfx,
	bakeClipAudioCueSheet,
	encodeWavPcm16,
	SFX_PRESETS,
	type SfxPresetId,
	type SfxPresetMeta,
	type SynthesizeSfxOptions,
	type SynthesizedSfx,
	type ClipAudioCue,
	type ClipAudioCueSheet
} from './sfx.js';
export {
	exportUsda,
	exportUsdz,
	packAlignedUsdz,
	exportBlenderScript,
	type UsdzExportOptions,
	type BlenderScriptOptions
} from './export/usdz-blender.js';
export {
	autopilotAsset,
	type AutopilotTarget,
	type AutopilotOptions,
	type AutopilotFile,
	type AutopilotAudit,
	type AutopilotResult
} from './autopilot.js';
export { VERSION } from './version.js';
