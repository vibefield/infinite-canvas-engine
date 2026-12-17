/**
 * @ice/core — schema+prefabs+sovereignty · phase groups/pipeline · L0–L4 systems ·
 * scene systems · doc kit · publish step · engine facade · reflector registry.
 * Import wall: strata-ecs + @ice/kernel ONLY — never react/dom/three (enforced).
 */
// Informational only; must track packages/ice/package.json version on publish.
export const CORE_VERSION = "0.11.0";

export { defineSchemaOnce, hmrInvalidateOnSchemaChange } from "./boot/hmr";

// Strata surface re-exported for downstream packages: dom/react/desk reach
// strata ONLY through core (design-002 §6 — strata is core's sole runtime
// dependency; the import walls make a direct dep a CI failure).
export {
  All,
  Any,
  Not,
  Related,
  createWorld,
  defineQuery,
  defineSystem,
  defineTickSystem,
  enumOf,
  field,
  // Query-only for apps (`Not(Local)` = remote presence peers); strata-owned,
  // auto-applied by the ephemeral store on spawn, never transmitted.
  Local,
} from "@vibecook/strata-ecs";
export type {
  Batch,
  Component,
  Condition,
  Entity,
  OrderPlace,
  Pipeline,
  Query,
  Relation,
  Resource,
  System,
  SystemCtx,
  Tag,
  TickSystem,
  World,
} from "@vibecook/strata-ecs";

// Schema wrappers (record metadata, delegate to strata) + registries.
export {
  defineComponent,
  defineRelation,
  defineResource,
  defineTag,
  schemaMeta,
  type ComponentMeta,
  type RawSchema,
  type RelationMeta,
  type ResourceMeta,
} from "./schema/meta";

// Prefabs — sovereignty at the entity level (design-001 §2).
// (__resetPrefabsForTests is deliberately NOT re-exported — test-only, import from the module.)
export {
  definePrefab,
  init,
  PrefabId,
  prefabs,
  type ComponentInit,
  type FieldWrite,
  type Prefab,
  type PrefabClass,
  type PrefabDef,
} from "./schema/prefab";

// Spawn routing (the class IS the spawn path).
export { instantiate, type EphSpawner, type SpawnTarget } from "./engine/instantiate";

// The frame contract (design-002): FrameInfo clock, phase-group pipeline,
// reflector registry, and the engine facade that owns step(now).
export { FrameInfo, setFrameInfo } from "./engine/frame-info";
export { createPipelineRegistry, PHASE_GROUPS, type AnySystem, type PhaseGroup, type PipelineRegistry } from "./engine/pipeline";
export {
  createReflectorRegistry,
  type ReflectorDef,
  type ReflectorObserve,
  type ReflectorQuerySpec,
  type ReflectorRegistry,
} from "./engine/reflectors";
export {
  createEngine,
  type Engine,
  type EngineOpts,
  type FrameTelemetry,
  type PublishHook,
  type SystemRunRecord,
} from "./engine/engine";
export { createFrameControl, SETTLE_CAP, SLEEP_TAIL, type FrameControl, type SleepStats } from "./engine/frame-control";
export { interactionPending } from "./interaction/wakes";
// The guest runtime (petition I14): the named frame slot for work the engine
// did not write, under a circuit breaker. The behavior framework compiles onto
// it (design-009); hosts reach it as `engine.guests`.
export {
  createGuestRegistry,
  GUEST_BUDGET,
  type GuestFactory,
  type GuestFrame,
  type GuestGeneration,
  type GuestInstance,
  type GuestLedgerRecord,
  type GuestRegistry,
  type GuestRegistryOpts,
  type GuestRun,
  type GuestSpec,
  type GuestStatus,
} from "./engine/guests";

// --- The behavior framework (design-009): ICE's SECOND product surface -------
// `defineWidget` (faces) · `defineBehavior` (logic + state) · `defineTool`
// (input policy). `store:` routes everything — where data lives, who sees it,
// what survives, which write vocabulary the hooks receive, at which cadence.
export { behaviors, defineBehavior, describeBehavior } from "./behavior/define-behavior";
// The runtime itself, for IMPERATIVE hosts (2026-09-06, design-013 D7).
// `createCanvasEngine` builds one and registers the app's behaviours into it,
// so a facade app never names this; a host that drives the raw engine — the
// rigs, a headless trace — needs the factory to have a runtime to register
// into at all.
export { createBehaviorRuntime } from "./behavior/runtime";
export type {
  BehaviorPresence,
  BehaviorRegistrationOptions,
  BehaviorRuntime,
  BehaviorRuntimeOpts,
  BehaviorSession,
} from "./behavior/runtime";
export {
  BEHAVIOR_DEFAULT_PHASE,
  BEHAVIOR_PHASES,
  type AnyBehaviorAttachSpec,
  type AnyBehaviorDef,
  type BehaviorAttachSpec,
  type BehaviorChanges,
  type BehaviorCtxBase,
  type BehaviorCtxFor,
  type BehaviorDescription,
  type BehaviorFrame,
  type BehaviorHandle,
  type BehaviorHookName,
  type BehaviorHooks,
  type BehaviorPhase,
  type BehaviorPropDescription,
  type BehaviorQuery,
  type BehaviorQuerySpec,
  type BehaviorRead,
  type BehaviorReadDescription,
  type BehaviorSchema,
  type BehaviorSpec,
  type BehaviorStore,
  type BehaviorTx,
  type BehaviorWorld,
  type DataOf,
  type DurableBehaviorCtx,
  type EphemeralBehaviorCtx,
  type PeerFacet,
  type RuntimeBehaviorCtx,
} from "./behavior/types";
export { compileBehavior, isDurableEligible, type CompiledBehavior } from "./behavior/compile";
export {
  behaviorMarkerKey,
  classifyBehaviorVersion,
  docBehaviorVersion,
  stampBehaviorMarker,
  BEHAVIOR_MARKER_PREFIX,
  type BehaviorMeta,
  type BehaviorVerdict,
} from "./behavior/migrate";
// The testing rig ships WITH the framework, not after it (design-009 §7).
export {
  createBehaviorHarness,
  type BehaviorHarness,
  type BehaviorHarnessOpts,
  type HarnessCommit,
} from "./behavior/harness";

// Write-path guards.
export { devGuardsEnabled, setDevGuards } from "./guards/dev";
export { createLiveWriter, type LiveWriter, type LiveWriterOpts } from "./guards/live-writer";
export { guardedTransaction, type GuardedTx, type GuardedTxOpts } from "./guards/guarded-tx";
export { writeRuntimeResource } from "./guards/resource-writer";

// The component/tag/relation/resource catalog (design-001 §5, faithful transcription).
export * from "./catalog";

// Engine helpers: PhaseSet + Just* markers (design-003 §4.2), version stamps (design-002 §4).
export * from "./helpers/phase-set";
export * from "./helpers/version-stamps";
// The drain-in-runIf idiom (petition I15): a change-collector gate that stashes
// its delta for the body, so a skipped system stamps NOTHING (design-002 §4's
// guard rule). Engine-internal since M6; exported because every derived
// consumer outside core — plugin systems, and the behavior framework's own
// delivery loop — needs exactly this and would otherwise hand-roll it.
export * from "./helpers/churn-guard";
// Catalog-adjacent ops (app-handler write paths).
export * from "./ops/arrange";
export * from "./ops/selection";
export * from "./ops/cascade";
export * from "./ops/claims";
export * from "./ops/gestures";
export * from "./ops/point-pick";
// Sibling order (petition 8): THE per-frame stacking source — frame parent,
// pull-based ordinal cache, and the one comparator paint/pick/drop share.
export * from "./ops/sibling-order";
// Port-schema → kernel PortSlot resolution (2026-07-16: exported for a wires
// pass — rendered and picked anchors agree by construction).
export { portSlots, portSlotOf } from "./ops/port-geometry";

// The interaction stack (design-003): input queue, commit seam, install.
export { createInputQueue, NO_MODS, type InputEvent, type InputEventKind, type InputMods, type InputQueue } from "./input/queue";
export {
  createRecordingCommitSink,
  type CommitIntent,
  type CommitCreate,
  type CommitOrder,
  type CommitReparent,
  type CommitSink,
  type CommitWrite,
} from "./engine/commit-sink";
export {
  ensureCanvasSurface,
  installInteractionCore,
  installInteractionStack,
  type InteractionCore,
  type InteractionCoreOpts,
  type InteractionStack,
} from "./interaction/install";
export { anyGestureNonTerminal, isMidGesture } from "./interaction/gesture-status";
export type { MarqueeBuffer } from "./systems/l3-marquee";
export { DEFAULT_SPAWN_PROFILES, type SingleKindName, type SpawnProfiles } from "./systems/l2-recognize";
export { createCursorSync } from "./systems/l4-cursor";
// M8 node-editor core (design-004 §6, design-003 §5.8): wire sync, port
// materialization, connect gesture + its out-of-ECS preview buffer.
export { createWireSync, type WireSyncSystem } from "./systems/l1-wires";
export { createPortMaterialize } from "./systems/l3-ports";
export {
  createConnectSystems,
  type ConnectSystems,
  type WirePreviewBuffer,
} from "./systems/l3-connect";

// The doc kit (design-001 §6, design-005 §6): envelope, version gate, sessions.
export {
  ENGINE_SCHEMA_VERSION,
  ENVELOPE_MAGIC,
  ENVELOPE_VERSION,
  EnvelopeError,
  decodeEnvelope,
  encodeEnvelope,
  type EnvelopeHeader,
} from "./doc/envelope";
export {
  gateVerdict,
  readEnvelopeVersionReport,
  readDocVersionReport,
  stampEngineMeta,
  type DocVersionScope,
  type DocVersionReport,
  type GateVerdict,
} from "./doc/version-gate";
export { type CommitExtender, createDocCommitSink, createReadOnlyCommitSink } from "./doc/doc-commit-sink";
// Durable undo/redo availability resource (strata plan-undo U2) — re-exported
// so react's useUndoStatus takes the typed observeResource path (the import
// wall forbids react reaching @vibecook/strata-ecs/durable directly).
export { DurableUndoStatus } from "@vibecook/strata-ecs/durable";
export type { DurableUndoStatusValue } from "@vibecook/strata-ecs/durable";
export {
  createDocSession,
  openDocSession,
  type DocSession,
  type DocSessionOpts,
  type OpenDocResult,
} from "./doc/doc-kit";
export { runMigrations, type MigrationCtx, type MigrationOutcome } from "./doc/migrate";

// The widget runtime core (design-005 §2 + design-004 §2): props DSL,
// defineWidget compiler, equip, spawn, the cull.
export { p, type JsonShape, type PropSpec, type PropsDecl, type StandardSchemaV1 } from "./widget/props";
export {
  WidgetEquipped,
  defineWidget,
  renames,
  widgets,
  type WidgetDef,
  type WidgetGroup,
  type WidgetInteraction,
  type WidgetContainerDef,
  type WidgetContainerEntry,
  type WidgetPortalInsets,
  type WidgetPortDecl,
  type WidgetBehaviorDecl,
  type WidgetBehaviorEntry,
  type WidgetRename,
  type WidgetRenameEntry,
  type WidgetType,
  type TrayEntry,
  trayTakeProps,
} from "./widget/define-widget";
// design-015 §8 (D3t-a): the held bar's tools — a mode (`HeldTool`, the tool in hand) or an action (an op), with its keys
export { type HeldGlyph, type HeldToolApi, type HeldToolDef, type HeldToolState, type HeldToolStateContext, isHeldGlyph, type KeyChord, keyMatches, matchHeldTool, readHeldToolState } from "./widget/held-tools";
// petition I62: an act (a menu act, a held tool's action) may be a CHOICE — its choices now, and the one a host took, held to them
export { isSwatch } from "./widget/swatch";
export { type ActChoice, type ActChoiceField, type ActChoiceTaken, type ActChoiceTries, readActChoices, takenChoice } from "./widget/act-choices";
// petition I61: an act's state now — disabled, its glyph, its label, a swatch — and the seam core reads the desk's state through
export {
  type MenuActionApi,
  type MenuActionDef,
  type MenuActionState,
  type MenuActionStateContext,
  type MenuStateSlot,
  type MenuStateSource,
  menuActionsFor,
  readMenuActionState,
} from "./widget/menu-actions";
export type { MenuActionRange, RunMenuActionOpts } from "./widget/menu-actions";

// --- Canvas SDK: typed frame definitions, engine authority, and placement ---
export {
  DefaultCanvasType,
  ROOT_CANVAS_META_KEY,
  canvasIdentityOf,
  canvasPackId,
  canvasTypes,
  contributeCanvasCatalog,
  defineCanvasType,
  encodeCanvasIdentity,
  parseCanvasIdentity,
  sameCanvasIdentity,
  type CanvasCatalogSection,
  type CanvasCatalogContribution,
  type CanvasPlacementDef,
  type CanvasType,
  type CanvasTypeDef,
  type CanvasTypeIdentity,
} from "./canvas/define-canvas-type";
export {
  defineContainer,
  type ContainerDef,
  type ContainerIngressDef,
} from "./canvas/define-container";
export {
  bindEngineCatalog,
  compileEngineCatalog,
  dataPrefabFor,
  durablePrefabFor,
  engineCatalogFor,
  resolveToolFor,
  toolTypeFor,
  widgetTypeFor,
  type EngineCatalog,
  type EngineCatalogCompileOpts,
} from "./canvas/engine-catalog";
export {
  createPlacementAuthority,
  type PlacementAuthority,
  type PlacementAuthorityOpts,
  type PlacementDecision,
  type PlacementReason,
} from "./canvas/placement";
export {
  CanvasIntentScope,
  CanvasSession,
  createCanvasSessionController,
  type CanvasSessionController,
  type CanvasSessionValue,
} from "./canvas/session";
export {
  collectCanvasDiagnostics,
  type CanvasDiagnostic,
  type CanvasDiagnosticCode,
  type CanvasDiagnosticSnapshot,
} from "./canvas/diagnostics";
export {
  resolveFrameChildren,
  resolveFrameView,
  resolvePortal,
  type CanvasRect,
  type FrameChildrenOpts,
  type ResolvedFrameView,
  type ResolvedPortal,
} from "./canvas/frame-view";
// Where an object that comes with no pointer lands (petition I57): the world's reader over the kernel's `freeSlot`.
export { resolveFreeSlot, type FreeSlotQuery, type ResolvedFreeSlot } from "./canvas/free-slot";
export {
  defineFrameProjection,
  frameProjections,
  type CanvasPreviewDeclaration,
  type FrameProjection,
  type FrameProjectionChildRef,
  type FrameProjectionContext,
  type FrameProjectionDef,
  type FrameProjectionRelationRow,
} from "./canvas/frame-projection";
export {
  createFramePreviewStore,
  FRAME_PREVIEW_DEFAULT_BYTES,
  FRAME_PREVIEW_DEFAULT_CHILDREN,
  FRAME_PREVIEW_MAX_BYTES,
  FRAME_PREVIEW_MAX_CHILDREN,
  FRAME_PREVIEW_MIN_BYTES,
  type FramePreviewBudgets,
  type FramePreviewChild,
  type FramePreviewSnapshot,
  type FramePreviewStats,
  type FramePreviewStore,
  type FramePreviewStoreOpts,
  type FramePreviewValidity,
} from "./canvas/frame-preview";
export {
  createPresentationTransitionCoordinator,
  type FrameSwitchDescriptor,
  type FrameSwitchRequest,
  type PreparedFrameSwitch,
  type PresentationMotion,
  type PresentationPlane,
  type PresentationReleaseReason,
  type PresentationRetainer,
  type PresentationTransitionAdapter,
  type PresentationTransitionCoordinator,
  type PresentationTransitionFrame,
  type PresentationTransitionStats,
} from "./canvas/presentation-transition";
export {
  canvasRuntimeExtensions,
  defineCanvasRuntimeExtension,
  defineFrameBehavior,
  frameBehaviorPackId,
  frameBehaviors,
  type CanvasReadFacet,
  type CanvasRuntimeChanges,
  type CanvasRuntimeExtension,
  type CanvasRuntimeExtensionContext,
  type CanvasRuntimeExtensionDef,
  type CanvasScopedReader,
  type CanvasSemanticMigration,
  type CanvasSemanticMigrationContext,
  type ExistingPlacementPosture,
  type FrameBehavior,
  type FrameBehaviorDef,
  type FrameBehaviorWriteContext,
} from "./canvas/extensions";
export { createWidgetEquipSystem } from "./widget/equip";
export { attachSpawnBehaviors, attachSpawnParent, spawnWidget, widgetSpawnInits, type SpawnWidgetOpts } from "./widget/spawn";
// The frame pick source (design-014, B3b): the ground layer's hit test on the interaction stack — and what the stack's exact pick
// out of the tick answers (`InteractionStack.pickAt`, petition I27).
export type { FramePickSlot, FramePickSource, PointPick } from "./systems/l1-pick";
export { setWidgetProps } from "./widget/set-props";
export { createWidgetRuntime, installWidgetRuntime, type WidgetRuntime } from "./widget/mount-store";

// Reviewed default constants (citations point at the owning design sections).
export * from "./settings/defaults";
// (The ground-layer pass configs — GridConfig, WiresConfig, SnapGuidesConfig, GridMagnetConfig and their
// DEFAULT_*s — left at design-015 D7: nothing read them after D5b; the desk's grid is its own, `@ice/desk`'s GridConfig.)

// --- M4 camera slice (design-003 §5 item 9 + simulate tail) ---
// Sole exception to the no-barrel-edit rule: the camera-sim factory + its
// runtime resource, exported so the DOM demo and integration can wire them.
// `WheelZoomStep` (design-015 §9, D2a-core): this frame's wheel zoom, for the
// systems after cameraControl (D2b's zoom-through).
export { CameraInertia, CameraZoomStep, WheelZoomStep, createCameraSystems, type CameraSystems } from "./systems/camera-sim";

// --- M5 app-facing doc kit slice (design-005 §6.5–6.6): autosave + dumb relay ---
export {
  restoreAutosave,
  startAutosave,
  type Autosave,
  type AutosaveOpts,
  type AutosaveState,
  type AutosaveStatus,
  type AutosaveStorageRead,
  type AutosaveStorageWrite,
  type CancelScheduled,
  type RestoreResult,
} from "./doc/autosave";
export {
  attachBroadcastRelay,
  type BroadcastRelay,
  type BroadcastRelayOpts,
  type RelayChannel,
} from "./doc/broadcast-relay";

// --- chrome + breakpoints (design-004 §5 chrome, §8 LOD; measurement left at design-015 D5b) ---
export { createBreakpointSystem, createSelectionChromeSystem } from "./systems/chrome";

// --- M8 nested canvas (design-004 §7): membership, nav ops, integrity ---
export {
  createActiveMembership,
  createNestedCanvas,
  currentNavEntry,
  currentNavFrame,
  type NavOpts,
  type NestedCanvas,
  type NestedCanvasOpts,
} from "./nav/nested-canvas";
// design-015 §9 (D2b): the nav geometry seam — the renderer's word on a container's DRAWN face
// (`stack.navGeometry`), core's fallback, the in-tick nav request and the re-dressing fact.
export {
  defaultArrivalCamera,
  fallbackNavFace,
  type NavFace,
  type NavGeometrySlot,
  type NavGeometrySource,
  NavIntent,
  NavRedress,
  resolveNavFace,
  smoothstep,
  staticFace,
} from "./nav/nav-geometry";
export { createNavTap, NavTapMemo, type NavTapOpts } from "./systems/nav-tap";
// design-015 §8 (D4b): the held input — the pose seam (`stack.heldPose`), the hand's numbers, the held object.
export { createHeldInput, heldEntity, HOLD_INPUT, type HeldPoseSlot, type HeldPoseSource, type HeldScreenFrame } from "./systems/held";
export { createPressWheel } from "./systems/press-wheel";
// design-017 (K3): the pegboard tray's input — the pose seam (`stack.trayPose`), its numbers, the band's arithmetic — and its ops;
// design-018 §6 (R2): its category (the filter) and the categories its frame hangs; petition I54: the set it lays across them, and
// the types it does not hang.
export { createTrayInput, createTrayLay, hungTypes, layBandOf, scrollBy, specimensOf, TRAY_INPUT, type TrayPoseSlot, type TrayPoseSource, type TrayScreenFrame } from "./systems/tray";
export { closeTray, ensureTray, focusTray, openTray, scrollTray, setTrayCategory, setTrayHidden, setTrayOnly, toggleTray, trayCategories, trayCategory, type TrayCategory, trayEntity, trayEntryCount, trayFocus, type TrayFocusMove, trayHidden, trayHung, trayOnly, trayOpen } from "./ops/tray";
export { createZoomThrough, type ZoomThroughOpts } from "./systems/zoom-through";
// design-006 T1: the flight resource (T2's reflector consumes it) + system factory.
export {
  abortNavFlight,
  createNavFlight,
  departedCameraOf,
  type DepartedCameraInputs,
  navFlightActive,
  NavTransition,
  publishNavCut,
  startNavFlight,
  type NavTransitionIdentity,
} from "./systems/nav-flight";

// --- M9 presence layer (design-005 §6.5, design-001 §5.6) ---
export {
  attachPresence,
  createPresencePublish,
  createRemoteCursorsSystem,
  DEFAULT_PRESENCE_TTL_MS,
  installPresence,
  presenceCanvasOf,
  type InstallPresenceOpts,
  type PresenceOpts,
  type PresencePublishOpts,
  type PresenceSession,
  type RemoteCursorsOpts,
} from "./presence";

// --- M9 transport/bootstrap kit (design-005 §6.5): join protocol + byte channels ---
export {
  joinDoc,
  offerBase,
  type BootstrapClock,
  type JoinDocOpts,
  type JoinResult,
} from "./doc/bootstrap";
export {
  broadcastChannelByteChannel,
  webSocketByteChannel,
  type ByteChannel,
  type OwnedByteChannel,
  type WebSocketLike,
} from "./doc/channels";

// --- M10 published facade (design-005 §3-§4): tools + createCanvasEngine ---
export {
  createDrawTool,
  defineTool,
  tools,
  type CanvasDragRoute,
  type Tool,
  type ToolDef,
  type ToolGates,
  type ToolRoute,
  type WidgetDragRoute,
} from "./tools/define-tool";
export {
  createCanvasEngine,
  type CanvasDocs,
  type CanvasEngine,
  type CanvasEngineOpts,
  type CurrentCanvasScope,
  type StageControl,
  type CanvasOps,
  type LookAtOpts,
} from "./facade/create-canvas-engine";
export { createDrawBehavior } from "./systems/l3-draw";

// --- the GPU device door (design-012 §4, slimmed at design-015 D5b and D7) ---
// `acquireCompositorDevice` is the one WebGPU touch in core: the engine's device,
// passed as `createCanvasEngine({ compositorDevice })`, the desk draws with. The
// surface vocabulary, the infra trio (Band · Demand · Residency), the residency
// module, three's backend-texture read and the three standard surface
// behaviours that used to follow it here left with the DOM/GPU presentation
// choice (design-015 §1: nothing presents anywhere but the desk).
export {
  acquireCompositorDevice,
  GpuUnavailableError,
  type AcquireDeviceOpts,
  type EngineGpu,
  type GpuUncapturedError,
} from "./surface/gpu-device";
