/** Clayform as a library. */

export * from './core/schema.js';
export { applyOps, Op, merge } from './core/ops.js';
export { compile, type Compiled, type Prim } from './core/compile.js';
export { buildScene, type Build, type BuildOptions, type MeshData } from './core/build.js';
export { buildSceneAsync } from './core/parallel.js';
export { simplifyBuild, type SimplifyOptions } from './core/simplify.js';
export { critique, formatReport, type Issue, type Report } from './critic/critics.js';
export { renderSheet, renderTiles, cameraFor, VIEWS, DEFAULT_VIEWS, type View, type Sheet, type SheetOptions } from './render/views.js';
export { renderClipStrip } from './render/motion.js';
export { encodePng } from './render/png.js';
export { bakeAtlas, flatten, outlineMesh, toonColors, type Atlas, type AtlasMesh, type AtlasSource, type Shading } from './export/texture.js';
export { exportKit, type KitItem, type KitOptions, type KitResult } from './export/kit.js';
export { buildRig, sampleClip, poseMeshes, critiqueClip, type Rig, type SampledClip } from './anim/rig.js';
export { humanoidSkeleton, boneName, REQUIRED_BONES, type Bone, type SkeletonNaming, type ExportSkeleton } from './anim/humanoid.js';
export { exportGlb, exportObj, type GlbOptions, type GlbResult } from './export/gltf.js';
export { bakeEffect, resolveEffect, PRESETS as EFFECT_PRESETS_TABLE, type Flipbook } from './vfx/effects.js';
export { TEMPLATES, getTemplate, type Template } from './templates/index.js';
export { Workspace, describe } from './session.js';
export { GUIDE } from './guide.js';
export { fitReference, fitMultiView, silhouettePng, type MultiViewFit } from './reference.js';
export { measureBetween, measurePart, measureRatio, partAtPixel } from './measure.js';
export { decodePng } from './render/pngdecode.js';
export { syncToEngineProject, type EngineSyncOptions, type EngineSyncResult, type TargetEngine } from './export/engine-sync.js';
export { buildAssetPack, type AssetPackSpec, type AssetPackSummary, type PackAssetEntry } from './pack.js';
export { generate3DMesh, PROVIDERS, Local3DProvider, MeshyProvider, TripoProvider, type Generate3DInput, type ImageTo3DProvider, type ProviderResult } from './geometry/provider.js';
export { registerMemoryAsset, unregisterMemoryAsset, clearMemoryAssets } from './core/fs-io.js';
export { readGlb, readObj, loadTriMesh, type TriMesh } from './core/meshload.js';
export { extractFixes } from './critic/critics.js';
export { svgToParts, parseSvgContours, parsePathD, type SvgTo3DOptions } from './svg.js';
export { expandMacro, MACROS, type MacroKind, type MacroDescriptor, type MacroExpansion } from './macros.js';
export { exportWebComponent, type WebExportFormat, type WebInteractionPreset, type WebExportOptions, type WebExportResult } from './export/web.js';
export { exportPrefab, type PrefabEngine, type PrefabKind, type PrefabExportOptions, type PrefabExportResult, type PrefabFile } from './export/prefab.js';
export { bakeSpriteSheet, type SpriteSheetOptions, type SpriteSheetResult, type SpriteDirections, type SpriteFrameMeta } from './export/spritesheet.js';
export { damagedScene, fractureBuild, generateDamageStates, type DamageOptions, type DamageStatesResult } from './fracture.js';
export { rigImportedMesh, type AutoRigOptions, type AutoRigArchetype } from './anim/autorig-mesh.js';
export { generateAgentConfigs, type AgentTarget, type ProjectStack, type AgentConfigFile } from './init-agent.js';
export { VERSION } from './version.js';


