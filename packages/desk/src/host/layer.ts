// The DESK LAYER — what a host mounts (design-015 §3, plan D-D0.6; D2a-world): `deskLayer(opts)`
// returns a factory structurally assignable to `@ice/dom`'s `LayerFactory` (D5b: `createDeskHost`,
// wrapped by `@ice/react`'s `<Desk layer={deskLayer({ … })}>`, mounts the desk exactly as
// `<InfiniteCanvas ground={…}>` mounted the ground until D5 turned the host into `<Desk>` by
// deletion). This is the host half — the one module beside host/surface.ts that may touch the DOM:
// it prepends its canvas to the container, draws with the ENGINE's device when the context carries one (D7: one device
// per engine) and otherwise acquires its OWN (`navigator.gpu`, or the `gpu` handed in),
// makes the swap chain (the submit instrument waits to be asked for — K2), compiles the
// ground from the app's object kinds (`Ground.create` — `available()` is false until it resolves),
// reads the OS's reduced-motion preference into the ambient, and hands the DOM-free reflector
// (compose/reflector.ts) what it needs: a `ground()` slot, a canvas sizer. It registers ONE
// reflector, sets the interaction stack's pick source (`framePick.current`) over the kinds' mirrors
// and clears it at dispose, and registers the `ground` transition plane so a nav flight can prepare.
//
// The parity hooks live on the HANDLE, never in durable props (the brief's pinned detail):
// `pinMat` (the clocks, the plate, the gobo's opacity, the wind), `pinAsset` (a kind's own asset on one
// object — a note's greeked writing; K8a: the kind's shape, never the desk's), `setPlate` / `setNoise` / `setGlyphs` (the product never
// fed the mat before — the render map's finding #2; the blue noise is the desk's own, the plates
// are the app's generated ones), `configureMat` (the rulers as the app's mat config). Instruments:
// `submits()`, `stats()`, `wakes()`, `geometryOf`, `fluxOf`, `lastInputs`.
//
// The TEXT (D2c, design-015 §6.1): each object kind's own state on this desk (`kind.local(host)` —
// the note's WRITING, over the root paper pass's pages and the app's text raster, `opts.text`) is made
// here and threaded through the builder; the ONE focused editor — the DESK's since K8a (host/editor.ts), made whatever kinds
// are registered — sits in the container and is LEASED by the text parts the objects declare (`defineObject({ host: { text } })`:
// the note's body writes through the note's typing session into `opts.docs`; the layer names no kind). The
// drawing reflector is wrapped, not changed: before it, every kind's local is ticked on ONE clock
// (`performance.now()` — the rAF clock lags wall time headless) and may wake an `ink` frame (a wipe,
// a blink, a face landing); after it, the editor follows the part it is lent to. A committed raster is
// pinned through the writing, so a note that leaves the desk gives its rect back (the page-slot leak).
//
// And the desk's chrome (D4a): the ground is made with the marks pass, the builder reads the interaction
// stack's marquee preview through the context's `readMarquee`, and the handle's `selection` is the one
// source a screen-space selection menu is placed from — the marks' box around the selection as drawn,
// published after every frame it changed.

import { Camera, closeTray, defineQuery, Editing, type Entity, focusTray, frameParent, heldEntity, InsertGhost, type FramePickSlot, type HeldPoseSlot, type HeldPoseSource, HeldTool, type HeldToolDef, type HeldToolState, type MarqueeBuffer, type MenuActionDef, type MenuActionRange, type MenuActionState, menuActionsFor, type MenuStateSlot, type MenuStateSource, type NavFace, type NavGeometrySlot, NavTransition, NO_ENTITY, openTray, type PointPick, PrefabId, type PresentationTransitionAdapter, readActChoices, readHeldToolState, readMenuActionState, type ReflectorDef, scrollTray, selectedEntities, setTrayCategory, setTrayHidden, setTrayOnly, toggleTray, Tray, trayCategories, trayCategory, type TrayCategory, trayEntity, trayEntryCount, trayFocus, type TrayFocusMove, trayHidden, trayOnly, trayOpen, type TrayPoseSlot, type TrayPoseSource, type TrayScreenFrame, Viewport, type WidgetType, type World } from "@ice/core";
import { screenToWorld } from "@ice/kernel";
import { flightCamera } from "../nav/flight";
import { type Ambient, type AmbientMode, type AmbientPin, createAmbient } from "../compose/ambient";
import { createDeskBuilder, type DeskBuilder, type HeldBuild, type HoldPin, type SpatialSource } from "../compose/builder";
import { type BudgetStats, createRasterBudget } from "../engine/budget";
import { createRasterQueue, type RasterQueueStats } from "../engine/rasters";
import type { RecordStoreStats } from "../engine/records";
import { HOLD, type HoldOptions, type HoldReserves } from "../hold/pose";
import { createHeldFold } from "../hold/told";
import { HOLD_SHADER_FILES, holdShaders } from "../hold/shaders";
import { type CaretAnchor, caretAnchor, heldSlots, type SelectionAnchor, type WordsAnchor, withKindActs, wordsAnchor } from "../compose/marks";
import { createPickSource } from "../compose/pick";
import { createDeskReflector, type DeskReflector, type DeskReflectorStats, type DeskWakes, looksOf } from "../compose/reflector";
import { acquire, adopt, type Gpu, type GpuOptions } from "../engine/device";
import { createKindFaults, faultText, KIND_MISSING, KIND_STRIKES, type KindFault } from "../faults";
import { type CaptureBytes, type CaptureOptions, checkCapture, createHostPass, Ground, type GroundFrameInputs, type OverSeat, type RenderBoundary } from "../ground";
import type { HostPass, HostPassDoor, HostPassProgram, HostPassState } from "../host-pass";
import type { MatPass } from "../kit/view";
import type { OverPass, OverPassProgram } from "../over-pass";
import type { KindProgram } from "../kind";
import type { ObjectFlux, ObjectKind } from "../kinds/world";
import { DEFAULT_GRID, type GridConfig } from "../mat/grid";
import type { GlyphAtlasMeta, MatConfig, PlateName } from "../mat/layout";
import { MAT_SHADER_FILES, matShaders } from "../mat/shaders";
import { MARKS_SHADER_FILES, marksShaders } from "../marks/shaders";
import { driversOf, hostOf, objectKindOf } from "../object";
import type { ObjectSprings } from "../kit/springs";
import { blueNoise } from "../assets/blue-noise.gen";
import type { KindDriver, KindLocal, ObjectDomHost } from "../kinds/world";
import { worldChildren } from "../compose/children";
import { BLOB_STORE, type BlobStore, PICTURE_DECODER } from "../kit/blobs";
import { createServices, type Lent, service } from "../kit/services";
import { nameRaster } from "./names";
import { decodePicture } from "./picture";
import { NO_DOCS, type TypingDocs } from "../docs";
import { TEXT_RASTER, type TextRaster } from "../kit/raster";
import { HAND_FACES, type HandFaces } from "../kit/hand-faces";
import type { DeskEditor, RangeBox, TextPart } from "../kit/editor";
import { createDeskEditor } from "./editor";
import type { InsideView } from "../kit/inside";
import { shaderText } from "../shaders";
import { instrumentMemory, type MemoryLedger } from "../gpu-memory";
import { createGpuProfiler, type GpuProfiler } from "../gpu-profiler";
import { instrumentSubmits, type SubmitInstrument } from "../submit-instrument";
import type { GroundTheme, Palette } from "../theme";
import { surface } from "./surface";
import { DRAWER, shapeOf, type TrayOptions } from "../tray/drawer";
import { TRAY_NAMES } from "../tray/names";
import type { TrayFluxState, TrayPin } from "../tray/flux";
import type { TrayLaid } from "../tray/pass";
import { trayShaders } from "../tray/shaders";

export interface DeskLayerOptions {
  /** The theme in force at the mount (the app's `themeFrom(name, palette)`). */
  readonly theme: GroundTheme;
  /** The app's palette — what each kind's `theme()` reads its look from (`PaperPalette`, `MiniMatPalette`). */
  readonly palette: Palette;
  /**
   * The OBJECT widget types this desk draws, beyond the engine catalog's own: their kinds are registered
   * with the ground and join the builder's journal. The catalog's object types are always included.
   */
  readonly objects?: readonly WidgetType[];
  /** Render-only kinds to register beside the objects' (a program with no world half yet). */
  readonly kinds?: readonly KindProgram[];
  /** The ambient policy (design-015 §4.6): `idle` by default. */
  readonly ambient?: AmbientMode;
  /** How long after the last touch the wind blows, ms (20 000). */
  readonly ambientIdleMs?: number;
  /** The root's grid at the mount: the mat's config (its gobo, its rulers) and the lattice's fade-in. */
  readonly grid?: GridConfig;
  /**
   * THE HAND as the host's chrome needs it (petition I20), read at the mount: the held object's reading fit keeps `top` CSS px under
   * the view's top (`HOLD.top`, 56 — a phone keeps `HOLD.topPhone`) and `band` above its foot (`HOLD.band`, 72 — the held bar's band),
   * and the held bar travels `travelMs` (M1; the bar is the host's — the anchor carries it, `HeldAnchor.travelMs`; absent, the bar's
   * own). Each a finite number ≥ 0; absent, `HOLD`'s.
   */
  readonly hold?: HoldOptions;
  /**
   * THE DRAWER as the host's chrome needs it (petition I21), read at the mount: its `foot` inset, CSS px (0) — the pegboard's laid
   * content ends this far above the board's bottom edge (the face's clip ends there, the veil lays the plain board over it and feathers
   * out over `DRAWER.fade` above it — the header's mirror), where a host's line floats over the board; the scroll's range grows by it,
   * so the last line is still reached; the board runs to its edge. A finite number ≥ 0; absent, 0. And (petition I64) its `board`:
   * `"walnut"` — the walnut's program is made at the mount beside the hardboard's and the drawer draws it; absent or `"hardboard"`, the
   * hardboard as ever; anything else is refused here, by its name. With the walnut: `bleed` (edge to edge) and `nameFont` (the family its
   * carved names are cut in — the desk's own canvas cuts them, unless the host lends its own raster as `TRAY_NAMES`).
   */
  readonly tray?: TrayOptions;
  /**
   * THE ROOM'S OTHER PEOPLE (petition I26), read at the mount: `false` — the host draws its peers itself (VibeField draws each by
   * face, from `usePresencePeers`), so the host the layer is mounted in (`@ice/dom`'s `createDeskHost`, `<Desk>`) mounts no remote
   * cursors — no plane, no reflector; the layer says so on its handle (`DeskLayerHandle.cursors`). The presence session,
   * `usePresencePeers` and the local OS and open-hand cursors are untouched. Absent or `true`, the host draws them, as ever.
   */
  readonly cursors?: boolean;
  /** The objects' springs (springs.ts `SPRINGS`): the builder reads these numbers every frame, so a host that keeps the object may tune them live (the dev panel — D5a). */
  readonly springs?: ObjectSprings;
  /** The device pixel ratio the canvas is capped at (2). */
  readonly maxDpr?: number;
  /** Where the layer acquires its OWN device when the engine has none (`engine.compositorDevice` — then it draws with that): `navigator.gpu` unless a host hands another. */
  readonly gpu?: GPU;
  /**
   * Called once with the device the layer draws with, before the layer makes or submits anything on it: its OWN when it acquired one,
   * else the ENGINE's (`engine.compositorDevice` — shared: told it as well, never the layer's to destroy).
   */
  readonly onDevice?: (device: GPUDevice) => void;
  /** The layer's name in the reflector roster. */
  readonly name?: string;
  /** The app's text raster (`inkRaster({ faces: penFaces({ … }) })`, D2c): absent, no note is written live — the pinned rasters only. */
  readonly text?: TextRaster;
  /**
   * The app's hand FACES (petition I59 — the desk's pen: `handFaces({ faces: { caveat: { json, bin }, … } })`, the baked `ice-hand/1`
   * atlases by URL): lent to every kind as `HAND_FACES`, and the desk woken whenever one lands (its `onVersion`, as `text`'s). Absent,
   * no kind writes with the pen: every sheet keeps its raster road.
   */
  readonly hand?: HandFaces;
  /** The document a note's typing session commits into — the facade's `engine.docs` (D2c); absent, typing stays runtime-only. */
  readonly docs?: TypingDocs;
  /** A typing session ends after this long without input, ms (1000). */
  readonly idleMs?: number;
  /** The app's byte store (D3w, D-D12): a print's picture by the hash its `blob` prop names; absent, prints draw their paper alone. */
  readonly blobs?: BlobStore;
  /**
   * More SERVICES the host lends its kinds (K8a, kit/services.ts), each under its key — `service(KEY, value)` — beside the three it
   * lends by name (`text` → `TEXT_RASTER`, `blobs` → `BLOB_STORE`, and `PICTURE_DECODER`, the desk's own decode). A plugin kind
   * `use`s one by its key; a name lent twice (here, or by an object's DOM half) is a mount error.
   */
  readonly services?: readonly Lent[];
  /**
   * THE RASTER BUDGET (D6, design-015 §11.4), bytes: what every kind's raster caches may hold together — a board's ink (its strokes
   * are the truth; evicted, it replays when next drawn), a notebook page's CPU raster, the calendar's tiles. The least recently used
   * off-screen raster goes first. Default 192 MB.
   */
  readonly rasterBudget?: number;
  /**
   * THE FRAME'S RASTER BUDGET (K6b, design-016 §6), ms: what one frame spends making the rasters the kinds asked of the queue
   * (engine/rasters.ts — a note's ink at a new band, a board's strokes on coming on screen); the rest wait their turn, their old
   * raster standing. Default `RASTER_BUDGET_MS` (4).
   */
  readonly rasterMs?: number;
  /**
   * Keep the device's LIVE GPU MEMORY by label from the boot on (gpu-memory.ts, design-016 §4 — the profiler's memory table): a
   * map entry per texture or buffer MADE, nothing per frame. Off by default (D-K2.2): a resource made before the ledger cannot be
   * found after it (WebGPU has no enumeration), so it is the one instrument a host decides on at the mount.
   */
  readonly gpuLedger?: boolean;
}

/**
 * The raster budget a host does not size: 256 MB — D6's 192 (about ten whiteboards' ink at the law's density, the notebook's
 * eight page rasters and the calendar's tiles beside them) and 64 more since the PICTURES joined it (K6a, K-L4): their
 * thumbnail array (1.4 MB a picture, always kept) and the details a frame binds — each its print's chain from the finest level
 * it samples, so together at most about four texels a device pixel of the prints on screen (≈ 82 MB were prints to tile a
 * 2400 × 1600 screen), where before every picture's whole chain stood outside any budget.
 */
export const DEFAULT_RASTER_BUDGET = 256 * 1024 * 1024;

/**
 * How many frames each kind's prepare keeps a GPU error scope of its own after a slot's scope caught an error with more than one kind
 * asked (M24 LT3, ground.ts `RenderBoundary.scopes`): two seconds at 60 — an error a kind raises every frame is named on the next.
 */
const KIND_SCOPE_FRAMES = 120;

/** The pinned still a parity scene states: the clocks, the plate and the gobo's opacity, the wind (0 = a still). */
export interface MatPin extends AmbientPin {
  readonly plate?: PlateName;
  readonly opacity?: number;
  readonly wind?: number;
}

/**
 * The layer's honest state: `pending` until the device and the pipelines are here; `ready`; `degraded` — the device reported an error
 * nobody captured (out of memory, a validation or an internal error): the desk still draws what it can, but a frame — or every frame,
 * an attachment left invalid — may be lost, and the state never reads `ready` again on its own (D7); `failed` — no desk (refused, or
 * the device lost). `message` names the cause.
 *
 * `faults` (petition I24) — the KINDS this desk draws as MISSING, each its name and why, in the order they went: refused at create (a
 * pass that would not compile, a pipeline that failed validation) or quarantined at three strikes (a `resolve`, `record`, `chip`, `hit`,
 * `tick` or `due` that threw; in hand a `held` or `cursor`; the render half's calls — a pass's `prepare`, `drawRange` and the rest —
 * a driver's `follow`, a desk state's `forget` or `keeps`, and a GPU error raised in a kind's `prepare` — src/faults.ts, ground.ts
 * `RenderBoundary`; a strike loses no frame). Absent while none is. One kind's fault is that kind's: the state does not move for it
 * (`ready` stays `ready`), its objects wear the desk's missing face, nothing of it is called again. Each is said ONCE — the status
 * moves when a kind goes missing (`onStatus` hears it; a kind refused at the boot rides the boot's own `ready`), never again for it.
 */
export interface DeskLayerStatus { readonly state: "pending" | "ready" | "degraded" | "failed"; readonly message?: string; readonly faults?: readonly KindFault[] }

/** The mount context — the fields of `@ice/dom`'s `LayerContext` this layer reads, mirrored structurally (dom never imports the desk). */
export interface DeskLayerContext {
  readonly host: { readonly container: HTMLElement };
  readonly world: World;
  readonly framePick?: FramePickSlot;
  /**
   * The interaction stack's exact pick out of the tick (`stack.pickAt`, petition I27 — what a press at a screen point would touch now,
   * through `framePick` above): the handle's `pick` answers a host through it. Absent (a bare host), `pick` answers null.
   */
  readonly pickAt?: (sx: number, sy: number) => PointPick | undefined;
  /** The nav geometry seam (design-015 §9, D2b): the desk sets its word on its containers' drawn faces here, clears it at dispose. */
  readonly navGeometry?: NavGeometrySlot;
  /** The held pose seam (design-015 §8, D4b): the desk publishes where the object in hand is ON SCREEN as it drew it; core's held input maps every pointer through it. */
  readonly heldPose?: HeldPoseSlot;
  /** The tray pose seam (design-017 §4, K3): the desk publishes where the pegboard drawer is ON SCREEN as it drew it; core's tray input hit-tests through it. */
  readonly trayPose?: TrayPoseSlot;
  /** The menu state seam (petition I61): the desk answers its kinds' state on it; core's `ops.runMenuAction` reads an act's state through it. */
  readonly menuState?: MenuStateSlot;
  readonly transitions?: { register(adapter: PresentationTransitionAdapter): () => void };
  readonly catalog?: { widgetTypes(): readonly WidgetType[] };
  /** The interaction stack's marquee preview (`stack.marqueeBuffer`, out of the ECS): the vellum the marks draw (D4a). */
  readonly readMarquee?: () => MarqueeBuffer;
  /** The engine's spatial index (`stack.index`; design-015 §2.5, D6): the cull's broad phase. Absent, every member is tested. */
  readonly spatial?: SpatialSource;
  /** The engine's device (`engine.compositorDevice`, D7): the layer draws with it and never acquires its own — ONE device per engine. */
  readonly gpu?: { readonly adapter: GPUAdapter; readonly device: GPUDevice };
  /**
   * The engine's frame gate (K7a — the SLEEP, `@ice/core` frame-control.ts): the layer registers the desk's wake (when its reflector,
   * its kinds and its drivers are next due), wakes a sleeping loop for what arrives outside a step, and on a step a registered time
   * alone started (`settled`) asks only what is due. Absent (a headless host): every part is asked every step, as before.
   */
  readonly frame?: {
    wake(reason: string): void;
    wakeWhen(name: string, due: (now: number) => number): () => void;
    settled(): boolean;
  };
  /**
   * The engine's ops the layer runs on its host's word (petition I37): the tray's keyboard lay — and (M24 LT3) the hand put down when its
   * object's kind goes missing. Absent (a bare host), `tray.lay` throws and such an object stays in hand, wearing the missing face.
   */
  readonly ops?: { layFromTray(type: string, at: { readonly x: number; readonly y: number }): Entity | undefined; putDown?(): void };
}

/** The selection menu's source (D4a): the marks' anchor as of the last frame, and a subscription that fires when it changes. */
export interface SelectionSource {
  anchor(): SelectionAnchor;
  subscribe(listener: () => void): () => void;
}

/**
 * The object under a screen point as the desk's own pick resolves it (petition I27 — `DeskLayerHandle.pick`): what a press there
 * touches, so what a primary click there selects — the host selects it through the engine's ops (`ops.setSelection([entity])`) and
 * reads its acts off the selection's anchor.
 */
export interface PickResult {
  readonly entity: Entity;
  /** Its object type (its `PrefabId`) — what the host names it by and finds its type with (`engine.catalog.widget(type)`). */
  readonly type: string;
  /**
   * The canvas it lies in — the frame the pick is made in: the board root on the root desk, the container entered (a mini mat whose
   * desk is the view); `NO_ENTITY` in a world with no document.
   */
  readonly canvas: Entity;
  /**
   * Its kind's PART under the point (design-014): `""` the object itself — its body or its frame, which a click selects; a named part
   * (the calendar's roll, corner and foot) is the kind's own — a click there works the part and selects nothing.
   */
  readonly part: string;
}


/**
 * The desk's MAIN-THREAD time (D6): every flush of the layer's reflector — the kinds' ticks, the pull, the build and the
 * render when a frame is due — counted and timed since the mount; `frames` are the flushes that drew, `frameMs` their share.
 * At rest a tick that draws nothing must cost next to nothing (design-015 §11.4: ≤ 0.1 ms of main thread per second).
 */
export interface DeskLayerPerf {
  readonly ticks: number;
  readonly ms: number;
  readonly frames: number;
  readonly frameMs: number;
  /**
   * Of `frames` and `frameMs`: the frames drawn from the KEPT COPY (petition I63-d — a host's pass alone moved: no build, no kind
   * asked) and their main-thread ms; the rest were whole.
   */
  readonly kept: number;
  readonly keptMs: number;
  /**
   * Of `frames` and `frameMs`: the frames in which only the OVER PASSES moved (petition I65 — the texture beneath laid again: no build,
   * no kind's or host's prepare) and their main-thread ms.
   */
  readonly over: number;
  readonly overMs: number;
  /** Each kind's `tick`, asked (K7a): at rest a kind is asked only when it is due — the registered-wake witness. */
  readonly kindTicks: Readonly<Record<string, number>>;
  /** The drivers asked (`idle`, then `follow`): none on a step a registered time alone started (K7a). */
  readonly driverAsks: number;
  /** The mount's own cost as its boot went (petition I25). */
  readonly boot: DeskLayerBoot;
}

/**
 * THE MOUNT'S COST (petition I25 — a desk's kinds are compiled at its mount, so a host that changes them remounts, and may veil it):
 * the boot's milestones, ms since the mount (the factory's call, on `performance.now()`'s clock), each absent until it happens — for
 * good on a boot that failed. `device`: the device in hand (the adapter and the device asked for, or the engine's adopted); `compiled`:
 * the passes compiled (`Ground.create` resolved — the status `ready`); `presented`: the first frame's GPU work done
 * (`queue.onSubmittedWorkDone()` after its submit — the compositor's from then).
 */
export interface DeskLayerBoot {
  readonly device?: number;
  readonly compiled?: number;
  readonly presented?: number;
}

/**
 * The pegboard tray's door (design-017; K3) — the app's `a` and a rig's hand: the facts through core's tray ops (the one writer beside
 * the tray's input), the flux's pins and its state.
 */
/** A specimen as the last frame drew it (K5a — the tray door's witness): its type, kind, tag and rect on screen (CSS px), the scale its kind drew it at. */
export interface TraySpecimenSeen {
  readonly type: string;
  readonly kind: string;
  readonly label: string;
  readonly screen: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly zoom: number;
  /** K5b: its object as drawn on screen (the fit inside the hang). */
  readonly object: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
}

/** What the tray carried in the last frame drawn (K5b — the door's witness): its type and phase, the ghost it presents (absent: the copy), its object's rect on screen, its scale. */
export interface TrayCarriedSeen {
  readonly type: string;
  readonly phase: string;
  readonly ghost?: number;
  readonly screen: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly zoom: number;
}

/**
 * Where the tray's BAR is placed from (design-018 §5 — `<TrayBar>`, @ice/react, reads it structurally): the drawer as the last frame
 * DREW it — its outline's top-left and width, its slide, its HEADER (R4) — the view, the hand, the category model its chips show, and
 * the theme's night. A fact the bar follows is never a pixel it guesses: the pill rides `drawer.y` exactly, frame by frame, and the
 * chips lie in the header as drawn.
 */
export interface TrayAnchor {
  /** The drawer is out (the fact: its slide may still be on its way). */
  readonly open: boolean;
  /**
   * The drawer's outline as drawn this frame (CSS px; its bottom runs on under the view) and its slide — null before its first frame, or
   * while a pin hides it — and its HEADER (design-018 R4, `DRAWER.header`): the clear band under the edge's inside, from `y` for `h`,
   * where nothing of the board's content shows and the bar lays its chips. Petition I64: edge to edge, its LAY — the band the specimens
   * hang across, its left edge and width (the middle, where a floating board lays); absent on a floating drawer, whose own x and w it is.
   */
  readonly drawer: { readonly x: number; readonly y: number; readonly w: number; readonly p: number; readonly header: { readonly y: number; readonly h: number }; readonly lay?: { readonly x: number; readonly w: number } } | null;
  readonly view: { readonly width: number; readonly height: number };
  /** The theme's night, 0 day … 1 the Moon (`MatLight.night`): the bar's label tape steps back by it as the specimens' tags do (design-018 R4). */
  readonly night: number;
  /** An object is IN HAND (not flying home): the selection menu has the view's foot — the bar steps aside. */
  readonly held: boolean;
  /** How many entries the drawer's frame hangs, every category (0: nothing to offer here — the bar steps aside); a type the host hides counts none (I54), so with every type hidden it is 0. */
  readonly entries: number;
  /** The category the drawer shows ("" all — and while a set stands, I54) and the categories its frame hangs, in the lay's order (design-018 §6). */
  readonly category: string;
  readonly categories: readonly TrayCategory[];
  /**
   * Petition I54 — THE SET the drawer lays across its categories (`tray.only`), AS ASKED: its types, sorted — null with none. What
   * hangs of it (ids that hang nothing left out) is the lay's record — `focus` walks it — and `entries` counts the frame's whole hang.
   * A host's token ("4 new") rides it and drops when it turns null: the host cleared it, or the lay dropped it — a frame that hangs
   * none of it (a container entered that takes none, kinds this desk was not mounted with) drops the set for good, and the host says
   * it again. While it stands, `category` reads "" and `categories`/`entries` stay the frame's whole hang (a host's chips may quiet
   * themselves). A HELD set (petition I64, `tray.only(types, { hold: true })`) is never dropped: it reads as asked, [] for an empty one.
   */
  readonly only: readonly string[] | null;
  /**
   * Petition I37 — the board's KEYBOARD FOCUS: the focused specimen's type (`id`) and its object as the last frame drew it (`rect`,
   * CSS px — the fit inside its hang, what a press there grabs; null while the drawer is not drawn), scrolled into the board's face
   * when the focus moved to it; null with nothing focused — so null too until the board is first laid (the step after the desk's
   * first drawn frame: `focus` has no order to walk before it, and a host asks again after it). The desk draws no ring: the host
   * does, from `rect`.
   */
  readonly focused: { readonly id: string; readonly rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } | null } | null;
  /**
   * Petition I64 — THE HOVERED SPECIMEN: the type of the specimen the pointer is over (`id` — core's `Tray.hover`) and its object as the
   * last frame drew it (`rect`, CSS px — the fit inside its hang; null while it is not drawn), as `focused` says the focused one; null
   * with none under the pointer, or the drawer shut. Published after each frame that moved it, so a host draws its chip from it.
   */
  readonly hovered: { readonly id: string; readonly rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } | null } | null;
}

export interface DeskTrayDoor {
  /** Open the drawer: refused (false) while an object is in hand; gestures in flight cancel. */
  open(): boolean;
  close(): void;
  /** Open or close; returns whether it is open now. */
  toggle(): boolean;
  isOpen(): boolean;
  /** The board's scroll, CSS px past its top — set when given (any value: a rig's 10⁶ rows down), and returned. */
  scroll(px?: number): number;
  /** The facts and the flux as of now, the drawer as last drawn (the pose seam's answer) and what the pass last laid. */
  state(): TrayFluxState & { readonly frame: TrayScreenFrame | undefined; readonly laid: TrayLaid | null; readonly specimens: readonly TraySpecimenSeen[]; readonly tags: number; readonly slots: number; readonly carried: readonly TrayCarriedSeen[]; readonly presented: readonly number[] };
  /** Pin the drawer for a still — the slide, the band, or hidden; `null` unpins. */
  pin(pin: TrayPin | null): void;
  /**
   * design-018 §6 — the category the drawer shows ("" all): set when given (core's `setTrayCategory` — the lay lays only its
   * entries, the board starts at its top, and it falls back to all when the frame hangs none of it), and returned. While a SET stands
   * (`only`, petition I54) the set wins: the category reads "", and one asked meanwhile is written back "" by the next lay.
   */
  category(id?: string): string;
  /** design-018 §6 — the categories the drawer's frame hangs, in the lay's order: each its id, its label and its count (a host's chips). */
  categories(): readonly TrayCategory[];
  /**
   * Petition I54 — THE SET: the object types the drawer lays, across their categories — set when given (core's `setTrayOnly`;
   * `null`, or an empty list, clears it), and returned AS ASKED (sorted; null — none). The board hangs only the set's types the frame
   * hangs, in the lay's (category, order, type) order — no tape per category is drawn; the set wins over the category (which reads ""
   * while it stands — so clearing the set shows every object, never the category before it); `categories()` and `anchor().entries` stay
   * the frame's whole hang. A move of the set re-lays from the next step and starts the board at its top — then scrolls a focus that
   * still hangs back into the face, the least that shows it; a focus that no longer hangs is let go. THE DROP: a frame that hangs none
   * of the set — ids no entry names, every one hidden, a container entered that takes none of them, kinds this desk was not mounted
   * with (I38) — drops it at the next lay, for good (the category's own rule): the host says it again. So a host says a set over NEW
   * kinds only once the desk that draws them is mounted (I25) and `subscribe` reports them (`anchor().entries`, `categories`). After
   * every set asked here, the next frame publishes the anchor whatever moved: `subscribe` is told the board's answer — `anchor().only`
   * the set, or null when it was dropped — and `focus` walks the lay's record from then, so a host focuses the set's first specimen
   * there. Never durable: a desk remounted on one engine keeps it; a new world — a new engine, a document switch — starts with none.
   * Petition I64 — `{ hold: true }`: the host HOLDS the set — it stands whatever the frame hangs of it, never dropped: an empty list,
   * or types the frame does not hang, lays an EMPTY face (no specimen, the board's wood and holes), `anchor().only` saying it ([] for
   * the empty one), the category "" and `focus` walking what hangs (nothing: ""); `null` clears it.
   * Throws unless `types` is null or an array of strings, and `hold` absent or a boolean.
   */
  only(types?: readonly string[] | null, opts?: { readonly hold?: boolean }): readonly string[] | null;
  /**
   * Petition I54 — THE HIDDEN: the object types the board does not hang while the desk still draws them — set when given (core's
   * `setTrayHidden`, the fact `Tray.hidden`; `[]` hides none), and returned (sorted). A hidden type gets no specimen, so no hover, no
   * press and no take (one in flight is put back; `lay` refuses it at once), no count and no category it alone would fill; with every
   * type hidden `anchor().entries` is 0. Its objects on the desk draw, select, duplicate and work as before. A change re-lays from the
   * next step, the board's scroll kept (clamped if the range shrank under it); a focus on a type now hidden is let go. Never durable: a
   * desk remounted on one engine keeps it; a new world — a new engine, a document switch — starts with none, and a host that keeps a
   * person's switches says them again for it. Throws unless `types` is an array of strings.
   */
  hide(types?: readonly string[]): readonly string[];
  /**
   * Petition I64-f — THE HOST'S CLEAR RECTS: rects on the walnut's face where no hole is drilled (the host's own words on the board),
   * CSS px from the drawer's top-left (`anchor().drawer`'s x and y) — fixed to the drawer: they slide with it and never scroll with
   * the board; each kept off as a carved name's box is (grown by a hole's reach and 2 px of air). Set when given (`null`, or `[]`,
   * clears them), returned as they stand; the next frame keeps them (`state().laid.keep`). Never durable. Throws unless `rects` is null
   * or an array of `{ x0, y0, x1, y1 }`, four finite numbers with x0 ≤ x1 and y0 ≤ y1 — and for a rect on the hardboard, whose holes
   * are its own (the walnut's alone: `deskLayer({ tray: { board: "walnut" } })`).
   */
  clear(rects?: readonly { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }[] | null): readonly { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }[];
  /** design-018 §5 — what the bar is placed from, as of the last frame drawn. */
  anchor(): TrayAnchor;
  /**
   * design-018 §5 — tell `listener` after each frame that moved what `anchor()` says: the drawer as drawn (its slide, frame by frame),
   * open or shut, the category or the categories, the hand, the entries, the view, the focus (I37), the set (I54) — and after every set
   * asked through `only` (I54), the next frame whatever moved, so a host hears the board's answer even when the set was dropped at
   * once. Never at rest: no frame, no call.
   */
  subscribe(listener: () => void): () => void;
  /**
   * Petition I37 — THE BOARD'S KEYBOARD FOCUS (core's `focusTray`): `next`/`prev` along the specimens the lay hangs, in its order (row
   * by row, across the categories when the drawer shows all or a set, petition I54; from none `next` is the first and `prev` the last; the ends stay),
   * `first`/`last`, or a type by its id (one the board does not hang changes nothing). Returns the focused type ("" — nothing hung).
   * The board scrolls the specimen into its face by the next frame, and `anchor().focused` then says where it is drawn. The order
   * is the lay's record (`TrayContent.order`): until the board is first laid — the step after the desk's first drawn frame, the
   * drawer shut or out — there is none, so `focus` answers "" and moves nothing; a host asks again after it (`subscribe` is told
   * when the board is laid: `anchor().entries` turns non-zero).
   */
  focus(to: TrayFocusMove | string): string;
  /**
   * Petition I37 — LAY the tray's own take (`ops.layFromTray`): `id` — the focused specimen when absent — CENTRED on `at`: CSS px of
   * the view (`space: "screen"`, the default — the space `pick` and `capture` take; the view's centre when `at` is absent) or a world
   * point of the current frame (`space: "world"`). What a drag-off's drop makes — the type at its natural size, the entry's take
   * props, ONE undo step, selected — and the board folds as a handed take's does. Undefined when refused: nothing focused, a type the
   * board does not hang now, an object in hand. Throws without the engine's ops in the mount context (`createDeskHost` hands them),
   * on a malformed point, and as `ops.spawnWidget` does (a read-only document).
   */
  lay(id?: string, opts?: { readonly at?: { readonly x: number; readonly y: number }; readonly space?: "screen" | "world" }): Entity | undefined;
}

export interface DeskLayerHandle {
  /** The drawing reflector — the facade registers it right after the plane transform, where the ground layer has always gone. */
  readonly reflector: ReflectorDef & { available(): boolean };
  dispose(): void;
  /**
   * Whether the host mounts the room's other people's cursors (petition I26): `deskLayer({ cursors })` as read at the mount, `true`
   * when absent — `@ice/dom`'s `createDeskHost` reads it off the handle (its structural `LayerHandle.cursors`) before it registers them.
   */
  readonly cursors: boolean;
  /** The canvas in the ground slot. */
  readonly canvas: HTMLCanvasElement;
  /** The device is acquired and `Ground.create` resolved. */
  available(): boolean;
  status(): DeskLayerStatus;
  /**
   * Told each time `status()` moves — the boot's end, an uncaptured error, the device lost after the boot (K9: a host says so on
   * its page; a desk that just ended leaves no canvas behind). Returns the unsubscribe; `dispose` drops every listener.
   */
  onStatus(listener: (status: DeskLayerStatus) => void): () => void;
  /** The device the layer draws with once it is here — the engine's when the context carries one (D7: one device per engine), else the layer's own. */
  device(): GPUDevice | undefined;
  /** The ground once made (a rig's door to a pass: `ground()?.pass("paper")`). */
  ground(): Ground | null;
  /** The theme changed (and, with it, the palette): the looks are remade, the next frame re-renders. */
  setTheme(theme: GroundTheme, palette?: Palette): void;
  /**
   * THE CAPTURE DOOR (petition I23 — the covers' still, the thumbnails, "Send to…"): the desk as the LAST PRESENTED frame showed
   * it — the same camera, theme, selection marks, hand and tray (what to hide is the host's, by its own doors, before the call) —
   * as an `ImageBitmap` of `rect` (CSS px of the view; the whole view when absent) at the view's dpr × `scale` (1; a thumbnail
   * asks 0.25). `marks: false` (petition I40 — "Send to…"'s still of the objects) draws THAT capture without the selection's marks
   * (`unselectedMarks`: no brackets, knobs, union, vellum, guides or rulers' extent; a taped object's tape stays), so a selected
   * object comes out as it looks unselected — the selection, the world and the presented frame untouched (no clear-and-restore,
   * no blink a peer could see). Inside: that frame's inputs drawn ONCE MORE into a readable texture at the asked size and read back
   * (`Ground.capture`) — never a copy kept of every frame, never a frame: the swap chain is not touched, the loop is not woken, no
   * frame is counted (`redraws()`, `perf().frames`), and the memory ledger shows the still and its readback as a `capture` line of
   * its own while they live and nothing after. Taken while the frame gate holds (`engine.frame.freeze`), it is the parked frame;
   * live, the most recent. `undefined`, never a throw, while `status()` is `failed` or `degraded`, before the first frame has been
   * presented, or when the device is lost mid-copy (a malformed option throws at the call). Captures serialize; one asked for the
   * same picture (equal options, no frame since) while another is in flight resolves to that one's bitmap.
   */
  capture(opts?: CaptureOptions): Promise<ImageBitmap | undefined>;
  /**
   * A HOST'S PASS on this desk (petition I63): made on the desk's device once the ground is here (a call before it waits for it), drawn
   * in every frame from the next after it is ready — over every object, the live insides and the rulers, under the desk's marks and the
   * drawer, in every target a frame or a capture draws (host-pass.ts: the program, what each target hands it, its two hazards). Made in
   * an error scope of its own (what its `create` does before its first await): a throw, a rejection or a GPU error there REFUSES it. Its
   * `due` joins the desk's registered wake (a host due now draws every step, one due at a time draws a frame then, one due never lets the
   * desk sleep; `due(now).hosts` names it), and its door's `wake` draws a frame. A throw in a call of its pass, and a GPU error its
   * `prepare` or `draw` raises (each in a validation scope of its own), is a STRIKE against it — never against a kind, whatever its name,
   * nor the layer's `degraded`: the third makes the door `struck`, the pass leaves the frame and is disposed. Removed, the layer disposed or its device lost: disposed
   * after the frame in flight, its door `ended`. A desk remounted is a new desk: the host asks again. A name is unique on a desk while
   * its door stands (refused, struck and ended doors free it): a second throws, as do a program with no name or no `create`; a door asked
   * of a desk disposed or failed is `ended` from the start.
   */
  hostPass(program: HostPassProgram): HostPassDoor;
  /**
   * A HOST'S OVER PASS on this desk (petition I65, over-pass.ts): drawn LAST, over the whole presented frame — the desk's own picture,
   * the hosts' passes, the marks, the drawer, in a held frame the hand's composite — and handed that frame as a texture (`beneath`) to
   * read. Made, watched and ended as a host's pass is (`hostPass`), on a door of the same shape: `pending` until the ground is here,
   * `ready` and drawn from the next frame, `refused` at create, `struck` on its third strike, `ended` — removed, the layer disposed or
   * its device lost. Its `due` joins the desk's registered wake (`due(now).overs` names it) and its door's `wake` draws a frame; while
   * only it moves, the frame lays the texture beneath it again — no build, no kind's or host's prepare. Only the presented frame draws
   * it: a capture never does. A pass that answers 0 RESTS: the desk's own frames ask it no more, and are today's — no texture, no
   * second pass — until its door's `wake` or its `due` asks it. A name is unique on a desk among its host's passes, under and over,
   * while its door stands (their faults are said by it); a second throws, as do a program with no name or no `create`; a door asked of a
   * desk disposed or failed is `ended` from the start.
   */
  overPass(program: OverPassProgram): HostPassDoor;
  /**
   * THE DESK'S PICK (petition I27 — a host's right-click selects the object under the pointer before it grows the menu): the object
   * at `point` (CSS px of the view, the container's top-left at 0, 0 — a pointer event's client point less the container's rect) as
   * the desk's own pick resolves it. Inside: the interaction stack's exact pick (`stack.pickAt`, through the mount context) — the one
   * body a press's `TouchesExact` is written by, never a second hit path — so the answer is what a primary click there selects: the
   * topmost object by stratum and sibling order through its kind's mirror on the last frame's geometry, its PART reported; on a live
   * mini mat's face the mini mat (its inside's objects are no members of this frame — entered, they pick with it as their canvas).
   * Synchronous; reads the last frame's world — no redraw, no wake, no write; it never selects (the host decides). `null` over the
   * bare mat and its rulers (printed on it), over what is not an object (a resize handle), while an object is in hand or the
   * pegboard drawer is out (the desk inert to the pointer — D4b, design-017 §4), before the first frame, and while `status()` is
   * `pending` or `failed` (`degraded` picks: the desk still draws, a click still selects). A point that is not two finite numbers throws.
   */
  pick(point: { readonly x: number; readonly y: number }): PickResult | null;
  /** The mat's config over the current one (the rulers, the gobo): the root's grid. */
  configureMat(mat: Partial<MatConfig>): void;
  /** The lattice's fade-in window. */
  configureFadeIn(fadeIn: GridConfig["fadeIn"]): void;
  /** A 512² rgba8 plate into slot `c` or `b` — the app's generated plates (never the study's). */
  setPlate(name: PlateName, bytes: Uint8Array<ArrayBuffer>): void;
  /** The 128² blue-noise tile; the desk's own is uploaded at the mount. */
  setNoise(bytes: Uint8Array<ArrayBuffer>): void;
  /** The rulers' and the mini mats' glyph atlas (RULER.md). */
  setGlyphs(bytes: Uint8Array<ArrayBuffer>, meta: GlyphAtlasMeta): void;
  /** Pin the mat for a still (a parity scene): the clocks, the plate, the gobo's opacity; `wind` > 0 unpins the clocks. `null` unpins everything. */
  pinMat(pin: MatPin | null): void;
  /**
   * Pin a kind's own ASSET on an object for a still (K8a — generic: the kind reads it as `ctx.asset`, in a shape the KIND defines —
   * the note's greeked writing is `{ greek }`, `PaperAsset`; the desk never knows it); `undefined` unpins. Until K8a this door was
   * `pinGreek`, a note's writing stated by its shape (`GreekPin`) — the one kind-shaped door on the handle.
   */
  pinAsset(entity: Entity, asset: unknown): void;
  /** Pin an object's spring targets for a still (a scene's `held` = `{ lift: 1 }`, never a `Grab`); `undefined` unpins. */
  pinFlux(entity: Entity, targets: Partial<Pick<ObjectFlux, "lift" | "hover">> | undefined): void;
  /** Every flux pin lifted. */
  clearFlux(): void;
  /** Live insides on or off (the oracle's `portals: false` — every face draws its far LOD alone). */
  setPortals(on: boolean): void;
  /**
   * A kind's LAW, live (D5a — the dev panel's door): every object of `kind` resolves under `law` from the next build and the
   * root's pass (its slots after it) draws with it; a kind with no live law ignores it. The host owns the law it hands in.
   */
  tuneLaw(kind: string, law: unknown): void;
  /** Pin the root's dressing (the oracle's `lodZoom`); `null` unpins. */
  pinLodZoom(zoom: number | null): void;
  /** Hold every spring and ghost where it is — a still of a moving frame (a rig's flight pin). */
  freeze(on: boolean): void;
  /** Hold the re-dressing ramp at its start (the prototype harness's `redressPinned`). */
  holdRedress(on: boolean): void;
  /** THE HAND PINNED for a still (D4b): the carry amount at `e`, the kind's open motion snapped; `null` unpins. The object itself is picked up through `ops.open`. */
  pinHold(pin: HoldPin | null): void;
  /** The object in hand as of the last frame (D4b) — a rig's witness: its carry, its frame on screen, whether settled or flying home. */
  hand(): HeldBuild | undefined;
  /** THE SEAM's answer for a container under the camera (the live one unless given) — a rig's witness (`DeskBuilder.navFace`). */
  navFace(entity: Entity, cam?: { readonly x: number; readonly y: number; readonly zoom: number }): NavFace | undefined;
  /** The last build's view of a container's inside (a rig's witness). */
  insideViewOf(entity: Entity): InsideView | undefined;
  /**
   * The camera of the flight on now at progress `p` (the prototype's `flightAt`: the endpoints c0 and c1 themselves,
   * `flightCamera` between) — what a rig's flight pin writes each tick; `undefined` when no flight drives.
   */
  flightCameraAt(p: number): { readonly x: number; readonly y: number; readonly zoom: number } | undefined;
  /** The ambient policy, live: the mode, the idle window. */
  setAmbient(mode: AmbientMode, idleMs?: number): void;
  ambient(): Ambient;
  /** The submit instrument on the layer's device — installed the first time it is asked for (K2, D-K2.1: never asked, the queue carries no wrapper), counting from then; undefined before the device. */
  submits(): SubmitInstrument | undefined;
  /** The layer's own main-thread time since the mount (D6, design-015 §11.4's idle gate): a rig diffs two readings. And the boot's milestones (`boot`, petition I25). */
  perf(): DeskLayerPerf;
  /** The raster budget's ledger (D6): what the kinds' caches hold, by owner, against the cap; the evictions so far. */
  memory(): BudgetStats;
  /** The frame's raster queue (K6b): the asks waiting and held, the runs, the turns, their ms and the most a turn spent. */
  rasters(): RasterQueueStats;
  /** The device's live GPU memory by label (K2) — kept only under `gpuLedger: true`, from the boot; undefined otherwise or before the device. */
  gpuMemory(): MemoryLedger | undefined;
  /**
   * THE GPU PROFILER (K2, design-016 §4) on the layer's device — made on first ask, UNARMED (nothing installed) until `arm()`:
   * each drawn frame's GPU span and passes, its draws by kind, pipelines, bind groups, uploads, and the ledger's memory; the
   * layer's flush is its boundary. Undefined before the device.
   */
  profiler(): GpuProfiler | undefined;
  /** The kinds' persistent record stores' counters by kind (D6, design-015 §4.3) — the root passes'; a rig diffs two readings. */
  records(): Readonly<Record<string, RecordStoreStats>>;
  redraws(): number;
  stats(): DeskReflectorStats;
  wakes(): DeskWakes;
  /**
   * The desk's registered wake taken apart (K7a — "why is the desk awake?"): when each part is next due, on `performance.now()`'s
   * clock (`Infinity`: never on its own) — the reflector's, the drivers' (now while one follows), a kind woken, each kind's `due`,
   * the tray's layers' let-go (`tray`, K7a over K5a) and the raster queue's waiting asks (`rasters`, K6b: now while any wait). A
   * MISSING kind (petition I24) is a row of `kinds` whatever it declares: `KIND_MISSING` (−1 — no time; it is never due, nothing of
   * it runs), and `at` never counts it. `hosts` (petition I63): each host's pass that stands, by its name — its own `due`, `Infinity`
   * while it is made or says none; a door refused, struck or ended is no row. `kept` (petition I63-d): when the kept copy of the desk is
   * let go — its last frame + `LAYER_IDLE_MS`; `Infinity` while none is held. `overs` (petition I65): each over pass that stands, by its
   * name, as `hosts` names a host's pass; `beneath`: when the texture beneath them is let go — the last frame one of them drew +
   * `LAYER_IDLE_MS`; `Infinity` while none is held.
   */
  due(now: number): { readonly at: number; readonly reflector: number; readonly drivers: number; readonly following: readonly string[]; readonly woken: readonly string[]; readonly kinds: Readonly<Record<string, number>>; readonly hosts: Readonly<Record<string, number>>; readonly overs: Readonly<Record<string, number>>; readonly tray: number; readonly kept: number; readonly beneath: number; readonly rasters: number };
  geometryOf(e: Entity): unknown | undefined;
  fluxOf(e: Entity): ObjectFlux | undefined;
  lastInputs(): GroundFrameInputs | null;
  /** The frame dirty and not yet drawn, or a kind still moving on its own (a print in the air — D3w): a rig's settle witness. */
  dirty(): boolean;
  readonly builder: DeskBuilder;
  /** A kind's own state on this desk by kind name (D3w: a print's body, a book's or a pad's pinned pose) — `undefined` when it keeps none. */
  local(name: string): KindLocal | undefined;
  /** The desk's ONE focused editor (D2c; the desk's since K8a — made at the mount whatever kinds are registered, leased by every kind that takes text). */
  editor(): DeskEditor;
  /**
   * A kind's DRIVER on this desk by object type (D-D7-A.3) — what the object declared in `defineObject` (the note's typing, the
   * board's pen, the notebook's hand, the print's carry, the calendar's writing + hand + DOM half), or undefined. A rig casts to
   * the kind's own driver type (`PaperDriver`, `CalendarDriver`); the desk itself never names one.
   */
  driver(type: string): KindDriver | undefined;
  /** Where the selection menu goes (D4a): the marks' box around the selection, published after each frame it moved. */
  readonly selection: SelectionSource;
  /** The pegboard tray's door (design-017; K3). */
  readonly tray: DeskTrayDoor;
  /**
   * The DOM-free reflector behind `reflector` — named `desk`, never `compose`: react's retired
   * `GroundLayerHandle.compose?` was the ground's COMPOSE handle (the composited profile read its
   * `sourceCanvas` seam off it, until D5b), and the desk was never one. The slot stays absent.
   */
  readonly desk: DeskReflector;
}

export type DeskLayerFactory = (ctx: DeskLayerContext) => DeskLayerHandle;

/** The object kinds behind widget types, deduplicated by name. */
function kindsOf(types: readonly WidgetType[], extra: readonly KindProgram[]): { kinds: KindProgram[]; objectKinds: ObjectKind[] } {
  const byName = new Map<string, KindProgram>();
  const objectKinds: ObjectKind[] = [];
  for (const t of types) {
    const k = objectKindOf(t);
    if (k === undefined || byName.has(k.name)) continue;
    byName.set(k.name, k);
    objectKinds.push(k);
  }
  for (const k of extra) if (!byName.has(k.name)) byName.set(k.name, k);
  return { kinds: [...byName.values()], objectKinds };
}

/**
 * A captured still's bytes as the page SHOWS them (I23): the swap chain's channel order turned to RGBA (`bgra8unorm` on most
 * canvases — `getPreferredCanvasFormat`), alpha 255 on every pixel (the canvas is configured `opaque`: the screen never reads the
 * frame's alpha, so the still carries none), and no colour-space conversion or premultiplication on the way in — the bitmap's
 * bytes ARE the frame's, as the oracle's parity holds the page's pixels to Dawn's.
 */
function bitmapOf(c: CaptureBytes): Promise<ImageBitmap> {
  const n = c.width * c.height * 4;
  const rgba = new Uint8ClampedArray(n);
  const b = c.bytes;
  const bgra = c.format.startsWith("bgra");
  for (let i = 0; i < n; i += 4) {
    rgba[i] = b[bgra ? i + 2 : i] as number;
    rgba[i + 1] = b[i + 1] as number;
    rgba[i + 2] = b[bgra ? i : i + 2] as number;
    rgba[i + 3] = 255;
  }
  return createImageBitmap(new ImageData(rgba, c.width, c.height), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}

/** The kinds told, once a page, that a local `tick` with no `due` keeps the desk awake (K9: nothing else would tell a plugin's author). */
const toldAwake = new Set<string>();
function tellAwake(kind: string): void {
  if (toldAwake.has(kind)) return;
  toldAwake.add(kind);
  console.warn(`[ice] desk: the kind "${kind}" declares a local \`tick\` and no \`due\` — it is due every frame, so the desk never sleeps. Declare \`KindLocal.due(now)\`: now while it moves, a later time, or Infinity until a fact, an input or \`KindHost.wake\` moves it (design-016 K7a).`);
}

/**
 * The kinds told, once a page, that a call the selection's anchor makes of them threw — their `open.readout` (I22: the held bar kept
 * their tools and showed no word), their `open.swatches` (I24: the tools kept, their slots without a swatch) or a tool's `state` (I49:
 * the tool as declared — live, its own glyph and label; said once a tool). Contained at the CALL,
 * never a strike against the kind (petition I24's ladder counts what draws the desk): the anchor is recomposed at the HOST's rate — every
 * `selection.anchor()` read besides the frame's publish — and only while the object is in hand, so strikes counted here would let a
 * host's reads decide when a kind goes, and would retire every such kind with its object in hand; and neither call draws the desk.
 */
const toldAnchor = new Set<string>();
function tellAnchor(kind: string, call: "readout" | "swatches", err: unknown): void {
  const key = `${call} ${kind}`;
  if (toldAnchor.has(key)) return;
  toldAnchor.add(key);
  const kept = call === "readout" ? "no word (petition I22)" : "no swatches (petition I24)";
  console.error(`[ice] desk: the kind "${kind}"'s \`open.${call}\` threw — the anchor carries its held tools and ${kept}; said once a page`, err);
}
/** …and a held tool's `state` (petition I49): the tool stands as declared; said once a tool a page. */
function tellToolState(kind: string, tool: string, err: unknown): void {
  const key = `state ${kind} ${tool}`;
  if (toldAnchor.has(key)) return;
  toldAnchor.add(key);
  console.error(`[ice] desk: the kind "${kind}"'s held tool "${tool}" threw in its \`state\` — the tool stands as declared: live, its own glyph and label (petition I49); said once a page`, err);
}

/** …and a menu act's `state` (petition I61): the act stands as declared; said once an act a page. */
function tellMenuState(kind: string, act: string, err: unknown): void {
  const key = `menu ${kind} ${act}`;
  if (toldAnchor.has(key)) return;
  toldAnchor.add(key);
  console.error(`[ice] desk: the kind "${kind}"'s menu act "${act}" threw in its \`state\` — the act stands as declared: live, its own glyph and label (petition I61); said once a page`, err);
}

/** …and an act's or a tool's `choices` (petition I62): it stands as one op; said once an act a page. */
function tellChoices(kind: string, act: string, err: unknown): void {
  const key = `choices ${kind} ${act}`;
  if (toldAnchor.has(key)) return;
  toldAnchor.add(key);
  console.error(`[ice] desk: the kind "${kind}"'s act "${act}" threw in its \`choices\` — it stands as one op (petition I62); said once a page`, err);
}

/** …and a lease's `rangeBox` (petition I60): the menu does not come to that part's words while it throws; said once a part a page. */
function tellRangeBox(part: string, err: unknown): void {
  const key = `rangeBox ${part}`;
  if (toldAnchor.has(key)) return;
  toldAnchor.add(key);
  console.error(`[ice] desk: the lease on the text part "${part}" threw in its \`rangeBox\` — the selection menu does not come to its words (petition I60); said once a page`, err);
}
/** The one object being written (core's `Editing` — the one focused editor's claim, D2c). */
const editingQ = defineQuery([Editing]);

/** A host's length or time for the desk's chrome (I20, I21): a finite number ≥ 0, or the mount refuses it by its name. */
function hostNumber(name: string, v: number | undefined): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`[ice] deskLayer: \`${name}\` is ${String(v)} — a finite number ≥ 0 (CSS px, or ms for a time)`);
  return v;
}

/** The board a host names (petition I64): the hardboard (absent) or the walnut — anything else refused at the mount, by its name. */
function boardOf(board: unknown): TrayOptions["board"] {
  if (board === undefined || board === "hardboard" || board === "walnut") return board;
  throw new Error(`[ice] deskLayer: \`tray.board\` is ${JSON.stringify(board) ?? String(board)} — "hardboard" or "walnut"`);
}

/** The face the walnut's names are cut in as a host names it (petition I64-c): a CSS font family, and the walnut's alone. */
function nameFontOf(family: unknown, board: TrayOptions["board"]): string | undefined {
  if (family === undefined) return undefined;
  if (typeof family !== "string" || family.trim() === "") throw new Error(`[ice] deskLayer: \`tray.nameFont\` is ${JSON.stringify(family) ?? String(family)} — a CSS font family`);
  if (board !== "walnut") throw new Error("[ice] deskLayer: `tray.nameFont` is the face the walnut board's names are carved in — name `tray.board: \"walnut\"` with it (the hardboard's tape keeps its own)");
  return family;
}

/**
 * A host's clear rects as it asks them (petition I64-f): null, or an array of `{ x0, y0, x1, y1 }` — four finite numbers, in order —
 * and on the walnut alone (an empty list is none on either board). Refused by its name, before anything is kept.
 */
function clearRectsOf(rects: unknown, board: TrayOptions["board"]): readonly { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }[] | null {
  if (rects === null) return null;
  const said = (): string => JSON.stringify(rects) ?? String(rects);
  const rect = (r: unknown): r is { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } => {
    if (typeof r !== "object" || r === null) return false;
    const q = r as Record<string, unknown>;
    const n = [q.x0, q.y0, q.x1, q.y1];
    return n.every((v) => typeof v === "number" && Number.isFinite(v)) && (q.x0 as number) <= (q.x1 as number) && (q.y0 as number) <= (q.y1 as number);
  };
  if (!Array.isArray(rects) || !rects.every(rect)) {
    throw new Error(`[ice] tray.clear: the rects are ${said()} — null, or an array of { x0, y0, x1, y1 }: CSS px from the drawer's top-left, four finite numbers, x0 ≤ x1 and y0 ≤ y1`);
  }
  if (rects.length > 0 && board !== "walnut") {
    throw new Error("[ice] tray.clear: a clear rect keeps the walnut board's holes off a host's words — mount it with `tray.board: \"walnut\"` (the hardboard's holes are its own)");
  }
  return rects;
}

/** Edge to edge as a host asks it (petition I64): a boolean, and the walnut's alone — the hardboard keeps its sawn border. */
function bleedOf(bleed: unknown, board: TrayOptions["board"]): boolean {
  if (bleed === undefined || bleed === false) return false;
  if (bleed !== true) throw new Error(`[ice] deskLayer: \`tray.bleed\` is ${JSON.stringify(bleed) ?? String(bleed)} — a boolean`);
  if (board !== "walnut") throw new Error("[ice] deskLayer: `tray.bleed` runs the walnut board edge to edge — name `tray.board: \"walnut\"` with it (the hardboard keeps its sawn border)");
  return true;
}

/** The hand as the host set it (I20): the reserves the builder fits by (undefined: `HOLD`'s) and the bar's travel the anchor carries. */
function holdOf(hold: HoldOptions | undefined): { readonly reserves: HoldReserves | undefined; readonly travelMs: number | undefined } {
  const top = hostNumber("hold.top", hold?.top);
  const band = hostNumber("hold.band", hold?.band);
  return { reserves: top === undefined && band === undefined ? undefined : { top: top ?? HOLD.top, band: band ?? HOLD.band }, travelMs: hostNumber("hold.travelMs", hold?.travelMs) };
}

/**
 * A HOST'S PASS as its desk keeps it (petition I63) — or a host's OVER PASS (petition I65, `kind` "over"): its program and name, its
 * state, its pass once made, the strikes it has taken, who hears its door — and whether its create was asked (once, the ground here).
 * An over pass's `seat` on the ground (`Ground.overs`) is made with its pass and kept while it stands, so whether it rests survives a
 * seating.
 */
interface HostDoorState {
  readonly name: string;
  /** Which of a host's passes: `host` — drawn inside the frame (`Ground.hosts`); `over` — over the whole of it (`Ground.overs`). */
  readonly kind: "host" | "over";
  readonly program: { readonly name: string; create(device: GPUDevice, format: GPUTextureFormat, mat: MatPass): Promise<HostPass | OverPass> };
  state: HostPassState;
  pass: HostPass | OverPass | null;
  seat: OverSeat | null;
  strikes: number;
  asked: boolean;
  readonly heard: Set<(state: HostPassState, reason?: string) => void>;
}

export function deskLayer(opts: DeskLayerOptions): DeskLayerFactory {
  return (ctx) => {
    // THE MOUNT'S COST (petition I25): the boot's milestones, ms from here
    const mountedAt = performance.now();
    const boot: { -readonly [K in keyof DeskLayerBoot]: DeskLayerBoot[K] } = {};
    const { host, world } = ctx;
    const doc = host.container.ownerDocument;
    const view = doc.defaultView;
    // the OBJECT types: the catalog's, plus the app's — their kinds are the ground's registry
    const types = new Set<WidgetType>([...(ctx.catalog?.widgetTypes() ?? []).filter((t) => t.object !== undefined), ...(opts.objects ?? [])]);
    const { kinds, objectKinds } = kindsOf([...types], opts.kinds ?? []);
    // every kind's look from the palette BEFORE the mount touches the page (D7): an incomplete palette throws HERE, leaving no canvas,
    // no listener, no builder behind (the reflector remakes the looks it keeps; this pass only proves they can be made) — and so does
    // a host's malformed number for the hand or the drawer (I20, I21)
    looksOf(objectKinds, opts.palette, opts.theme);
    const hold = holdOf(opts.hold);
    const foot = hostNumber("tray.foot", opts.tray?.foot);
    const footFade = hostNumber("tray.footFade", opts.tray?.footFade);
    const board = boardOf(opts.tray?.board);
    const bleed = bleedOf(opts.tray?.bleed, board);
    const nameFamily = nameFontOf(opts.tray?.nameFont, board);
    /** The drawer as the host set it (I21, I64), as the reflector, its flux and the anchor read it. */
    const trayOpts: TrayOptions = { ...(foot !== undefined ? { foot } : {}), ...(footFade !== undefined ? { footFade } : {}), ...(board === "walnut" ? { board } : {}), ...(bleed ? { bleed } : {}) };
    const cursors = opts.cursors !== false;   // the host's word on the room's other people (I26), told it on the handle
    const canvas = doc.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.left = "0";
    canvas.style.top = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.pointerEvents = "none";   // the router owns picking; the canvas is never a DOM hit target
    host.container.prepend(canvas);   // the container's first child: everything screen-space paints over it

    let ground: Ground | null = null;
    let ownDevice: GPUDevice | null = null;
    let drawDevice: GPUDevice | null = null;   // the device the layer draws with: its own, or the engine's (D7)
    let instrument: SubmitInstrument | undefined;
    let asked = false;     // the rigs' door asked for the submit instrument: it stays for the layer's life
    let holds = 0;         // the profiler's arms hold it too
    let ledger: MemoryLedger | undefined;
    let profiler: GpuProfiler | undefined;
    let status: DeskLayerStatus = { state: "pending" };
    const statusHeard = new Set<(status: DeskLayerStatus) => void>();
    /** THE KIND BOUNDARY (petition I24, faults.ts): every kind's faults on this desk — the builder, the pick, the tray and the ticks report to it. */
    const faults = createKindFaults();
    /**
     * …and the RENDER HALF's (design-019 §8, M24 LT3 — ground.ts `RenderBoundary`): a kind's pass that throws in a frame (or a capture's), a
     * GPU error raised in its `prepare`, a `keeps` or an eviction asked while the budget trims — each waits here and is struck once the work it broke is
     * done (a quarantine swaps the passes a frame is drawn with, and forgets the budget's charges a trim is walking): at the next flush's
     * head and at the end of the flush that raised it.
     */
    const unstruck: { readonly kind: string; readonly call: string; readonly err: unknown }[] = [];
    const strikeLater = (kind: string, call: string, err: unknown): void => { unstruck.push({ kind, call, err }); };
    const strikeNow = (): void => {
      for (const u of unstruck.splice(0)) faults.strike(u.kind, u.call, u.err);
      for (const u of hostUnstruck.splice(0)) { const d = hostDoors.find((h) => h.name === u.name); if (d !== undefined) strikeHost(d, u.call, u.err); }
    };

    // THE HOSTS' PASSES (petition I63, host-pass.ts) and OVER PASSES (petition I65, over-pass.ts): each door in registration order while
    // it stands — a door leaves the list when it ends (refused, struck, ended), so its name is free again; one list, one namespace (their
    // faults reach the ground's boundary by name). The ground draws the passes that are ready (`Ground.hosts`, `Ground.overs`, set
    // between frames by `seatHosts`); a door removed INSIDE a frame (from a host's own call, or a capture's) leaves after it (`letGoAfter`)
    const hostDoors: HostDoorState[] = [];
    /** Inside a frame — the flush's render, a capture's encoding: a pass is never disposed in one (`HostPassDoor.remove`). */
    let inFrame = false;
    const letGoAfter: HostDoorState[] = [];
    /** A host's throws and GPU errors (the ground's `RenderBoundary.host`), struck once their frame is done, with the kinds'. */
    const hostUnstruck: { readonly name: string; readonly call: string; readonly err: unknown }[] = [];
    /** The ground's hosts and over passes made again from the doors that stand ready, in registration order — between frames. */
    const seatHosts = (): void => {
      const g = ground;
      if (g === null) return;
      g.hosts.length = 0;
      g.overs.length = 0;
      for (const d of hostDoors) {
        if (d.state !== "ready" || d.pass === null) continue;
        if (d.seat !== null) g.overs.push(d.seat);
        else g.hosts.push({ name: d.name, pass: d.pass as HostPass });   // (a door of kind `host`: its program made a `HostPass`)
      }
    };
    /** A door's move, told to whoever hears it (a listener's throw said and contained: the desk goes on); an end takes it off the list. */
    const moveHost = (d: HostDoorState, state: HostPassState, reason?: string): void => {
      d.state = state;
      if (state !== "pending" && state !== "ready") { const i = hostDoors.indexOf(d); if (i >= 0) hostDoors.splice(i, 1); }
      for (const l of [...d.heard]) {
        try { l(state, reason); } catch (err) { console.error(`[ice] desk: a listener of the ${d.kind} pass "${d.name}" threw — the desk goes on`, err); }
      }
    };
    /** A host's pass let go — the host's own code: a throw there is said and never stops the rest. */
    const disposeHost = (d: HostDoorState): void => {
      const p = d.pass;
      d.pass = null;
      if (p === null) return;
      try { p.dispose(); } catch (err) { console.error(`[ice] desk: the ${d.kind} pass "${d.name}" threw in its dispose`, err); }
    };
    /** Out of the frame and disposed — after the frame in flight, never inside one. */
    const retireHost = (d: HostDoorState): void => {
      if (inFrame) { letGoAfter.push(d); return; }
      seatHosts();
      disposeHost(d);
    };
    /** What a frame left to let go (a door removed inside it). */
    const letGoNow = (): void => {
      if (letGoAfter.length === 0) return;
      seatHosts();
      for (const d of letGoAfter.splice(0)) disposeHost(d);
    };
    /** A door ENDED — removed, the layer disposed, its device lost: told why, its pass retired. A door already over: nothing. */
    const endHost = (d: HostDoorState, reason: string): void => {
      if (d.state !== "pending" && d.state !== "ready") return;
      moveHost(d, "ended", reason);
      retireHost(d);
    };
    /** Every door standing, ended (the layer's end): why, the layer's status message or the caller's word. */
    const endHosts = (reason: string): void => { for (const d of [...hostDoors]) endHost(d, reason); };
    /**
     * One STRIKE against a host's pass or over pass (petitions I63, I65 — a kind's ladder, `KIND_STRIKES`; never a kind's strike): said on
     * the console, and the third makes its door `struck` — its pass out of the frame and disposed, said once — and the desk draws a frame
     * without it.
     */
    const strikeHost = (d: HostDoorState, call: string, err: unknown): void => {
      if (d.state !== "ready") return;
      d.strikes += 1;
      if (d.strikes < KIND_STRIKES) {
        console.warn(`[ice] desk: the ${d.kind} pass "${d.name}" threw in its \`${call}\` — strike ${d.strikes} of ${KIND_STRIKES}; the frame goes on without it`, err);
        return;
      }
      const reason = `its \`${call}\` threw (strike ${d.strikes} of ${KIND_STRIKES}): ${faultText(err)}`;
      console.error(`[ice] desk: the ${d.kind} pass "${d.name}" is STRUCK — ${reason}. Nothing of it is drawn or called again (petition ${d.kind === "over" ? "I65" : "I63"}).`);
      moveHost(d, "struck", reason);
      retireHost(d);
      compose.wake(d.kind);
    };
    /**
     * When the hosts' passes (or only those of one `kind`) next need a frame: each one's `due` (absent: never on its own), asked as a
     * kind's is — a throw a strike, never due.
     */
    const hostsDue = (now: number, kind?: HostDoorState["kind"]): number => {
      let t = Number.POSITIVE_INFINITY;
      for (let i = 0; i < hostDoors.length; i++) {
        const d = hostDoors[i] as HostDoorState;
        if (kind !== undefined && d.kind !== kind) continue;
        const at = hostDue(d, now);
        if (hostDoors[i] !== d) i -= 1;   // (struck asking: off the list)
        else if (at < t) t = at;
      }
      return t;
    };
    /**
     * The over passes due now, STIRRED (petition I65): one that rests (it answered 0) is asked by this frame again — its `due` at or
     * before now says it has something to draw. Whether any was due: the frame is then owed (`wake("over")`).
     */
    const stirOvers = (now: number): boolean => {
      let any = false;
      for (const d of [...hostDoors]) {
        if (d.kind !== "over" || hostDue(d, now) > now || d.seat === null || !hostDoors.includes(d)) continue;
        d.seat.rests = false;
        any = true;
      }
      return any;
    };
    /** One door's `due` (`Infinity` while it is made, or says none) — a throw a strike, never due. */
    const hostDue = (d: HostDoorState, now: number): number => {
      if (d.state !== "ready" || d.pass?.due === undefined) return Number.POSITIVE_INFINITY;
      try { return d.pass.due(now); } catch (err) { strikeHost(d, "due", err); return Number.POSITIVE_INFINITY; }
    };
    /** A door's pass made (petition I63 — `createHostPass`, its own error scope) on the ground in hand, once: `ready` and drawn from the next frame, or `refused`. */
    const makeHost = (d: HostDoorState): void => {
      const g = ground;
      if (g === null || d.asked) return;
      d.asked = true;
      void createHostPass(g.device, g.surface.format, g.mat, d.program).then((made) => {
        if ("refused" in made) {
          if (d.state !== "pending") return;
          console.error(`[ice] desk: the ${d.kind} pass "${d.name}" is ${made.refused} — the desk draws on without it (petition ${d.kind === "over" ? "I65" : "I63"}).`);
          moveHost(d, "refused", made.refused);
          return;
        }
        // removed, or the desk ended, while it was made: let go of it at once
        if (d.state !== "pending" || ground !== g) { d.pass = made.pass; disposeHost(d); return; }
        d.pass = made.pass;
        // an over pass's seat on the ground: asked by its first frame (it rests only once it answers 0)
        if (d.kind === "over") d.seat = { name: d.name, pass: made.pass as OverPass, rests: false };
        moveHost(d, "ready");
        seatHosts();
        compose.wake(d.kind);
      });
    };
    /** The ground's boundary (made with the ground) — its GPU scopes the slot's, each kind's own until `kindScopesUntil` frames are drawn after a slot's caught an error no one kind owns. */
    let renderBoundary: RenderBoundary | undefined;
    let kindScopesUntil = 0;
    /** Every move of the status goes through here, and `onStatus`'s listeners hear it (K9) — carrying the missing kinds once any is (I24). */
    const setStatus = (next: DeskLayerStatus): void => {
      const { faults: _was, ...rest } = next;
      status = faults.size > 0 ? { ...rest, faults: faults.list() } : rest;
      for (const l of [...statusHeard]) l(status);
    };
    let disposed = false;
    let ended = false;
    let grid: GridConfig = opts.grid ?? DEFAULT_GRID;

    // reduced motion ⇒ still (design-015 §4.6), read from the OS at the mount and followed live
    const motionQuery = view?.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
    const ambient = createAmbient({
      ...(opts.ambient !== undefined ? { mode: opts.ambient } : {}),
      ...(opts.ambientIdleMs !== undefined ? { idleMs: opts.ambientIdleMs } : {}),
      reducedMotion: motionQuery?.matches === true,
    });
    const syncMotion = (): void => { ambient.configure({ reducedMotion: motionQuery?.matches === true }); compose.wake("ambient"); };

    // each kind's own state on this desk (the note's writing): made once, over its root pass once the ground is here — and told what
    // the builder DRAWS (D6, `KindHost.drawn`: the builder is made after the locals, so the word is bound late)
    const locals = new Map<string, KindLocal>();
    const children = worldChildren(world);   // …and its DATA children (D3w): the host reads them, never the kind
    // THE SERVICES (K8a, kit/services.ts — an open registry by key): the host's own — its text raster, the picture decoder, its byte
    // store, whatever the app lends (`opts.services`) — then what each object's DOM half LENDS (`ObjectHost.lend`: the calendar's
    // print raster, in the host's hand, D3t-c), in registration order, each handed what is lent so far; every kind's world half and
    // every DOM half `use`s any of them by key. A name lent twice throws here, at the mount, naming both lenders
    const services = createServices([
      ...(opts.text !== undefined ? [service(TEXT_RASTER, opts.text)] : []),
      ...(opts.hand !== undefined ? [service(HAND_FACES, opts.hand)] : []),
      service(PICTURE_DECODER, decodePicture),
      ...(opts.blobs !== undefined ? [service(BLOB_STORE, opts.blobs)] : []),
      ...(opts.services ?? []),
    ]);
    for (const t of types) {
      const lend = hostOf(t)?.lend;
      // …handed the desk's wake for a service whose work LANDS later (K7a — a sleeping loop steps and every kind is asked again)
      if (lend !== undefined) services.lend(lend({ use: services.use, wake: () => ctx.frame?.wake("desk:service") }), `the object "${t.type}"`);
    }
    // the walnut's carved names (I64-c): cut by the raster the host lends (`TRAY_NAMES` — a Node host's, a test's) or the desk's own canvas
    const names = board === "walnut" ? (services.use(TRAY_NAMES) ?? nameRaster({ ...(nameFamily !== undefined ? { family: nameFamily } : {}), document: doc })) : undefined;
    const drawn = (e: Entity): number | undefined => builder.rankOf(e);   // `builder` is made just below; the word is only asked at a tick
    // THE REGISTERED WAKES (K7a): the kinds a wake named since their last tick
    const frame = ctx.frame;
    const woken = new Set<string>();
    const wakeKind = (name: string): void => { woken.add(name); frame?.wake("desk:kind"); };
    // THE RASTER BUDGET (D6): one ledger for every kind's raster caches; trimmed once a tick by each kind's word on what is on screen
    const budget = createRasterBudget(opts.rasterBudget ?? DEFAULT_RASTER_BUDGET);
    // THE FRAME'S RASTER QUEUE (K6b): the kinds' re-rasters under one budget a frame, its turn once a tick before the build; an ask
    // whose object the last build did not draw is let go (the builder's word, bound late as `drawn` is)
    // …and the TRAY's (K5b): a specimen drawn with its kind's desk state (`tray.local` — a note's word) asks as a desk note does; its
    // ask is run, not let go, and its raster's landing wakes the frame that shows it (the builder holds no specimen to remake)
    const rasters = createRasterQueue({ ...(opts.rasterMs !== undefined ? { budgetMs: opts.rasterMs } : {}), shows: (e) => builder.shows(e) || compose.trayShows(e) });
    const remake = (e: Entity): void => { builder.remake(e); if (compose.trayShows(e)) compose.wake("ink"); };
    // M24 LT1 (design-019 §3.3–§3.5): a frame drawn again with no record remade — the reflector dirtied as a driver's and a DOM half's
    // `wake` dirty it, a sleeping loop woken; the object's durable key, the document's (strata's `DurableStore.keyOf` through the
    // session the host lends); and the frames drawn, the reflector's count — a kind's sight's frame boundary. `compose` is made just
    // below, after the locals: a kind that asks either while its `local()` runs finds no frame yet (0) and nothing to draw
    let composed = false;
    const redraw = (): void => { if (composed) compose.wake("ink"); };
    // the document a driver writes into and a key is read from (D7 #1; the drivers below take it too)
    const docs: TypingDocs = opts.docs ?? NO_DOCS;
    const keyOf = (e: Entity): string | undefined => docs.current()?.store.keyOf(e);
    const frames = (): number => (composed ? compose.redraws() : 0);
    for (const k of objectKinds) {
      const local = k.local?.({ pass: () => ground?.pass(k.name), use: services.use, children, drawn, budget, rasters, remake, wake: () => wakeKind(k.name), redraw, keyOf, frames });
      if (local === undefined) continue;
      locals.set(k.name, local);
      if (local.tick !== undefined && local.due === undefined) tellAwake(k.name);
    }
    /** The kinds whose `keeps` threw in the trim being walked (M24 LT3): asked no more in it — their keys are not kept — and struck once, after it. */
    const keepsThrew = new Set<string>();
    /** …and whose eviction threw in it: the trim goes on, the kind struck once, after it. */
    const evictThrew = new Set<string>();
    const evicted = (owner: string, err: unknown): void => { if (evictThrew.has(owner)) return; evictThrew.add(owner); strikeLater(owner, "evict", err); };
    const keeps = (owner: string, key: string): boolean => {
      const local = locals.get(owner);
      if (local?.keeps === undefined || keepsThrew.has(owner)) return false;
      try { return local.keeps(key); } catch (err) { keepsThrew.add(owner); strikeLater(owner, "keeps", err); return false; }
    };
    const readMarquee = ctx.readMarquee;
    const builder = createDeskBuilder(world, { objects: [...types], locals, faults, ...(opts.springs !== undefined ? { springs: opts.springs } : {}), ...(readMarquee !== undefined ? { marquee: readMarquee } : {}), ...(ctx.spatial !== undefined ? { spatial: ctx.spatial } : {}), ...(hold.reserves !== undefined ? { hold: hold.reserves } : {}) });
    // the object types by name (K8a): what an object provides and what acts its type declares are read off its PrefabId
    const typeNamed = new Map([...types].map((t) => [t.type, t] as const));
    // the selection's KIND ACTS (K8a): what every selected object's type declares (`defineObject({ menu })`), read off its PrefabId
    const menuOf = (e: Entity): readonly MenuActionDef[] => { const id = world.isAlive(e) ? world.get(e, PrefabId)?.id : undefined; return typeof id === "string" ? (typeNamed.get(id)?.menu ?? []) : []; };
    /** An object's props as the world holds them now — its type's groups' cells, flat: what a held tool's act reads (`HeldToolApi.props`). */
    const propsOf = (e: Entity): Readonly<Record<string, unknown>> => {
      const id = world.isAlive(e) ? world.get(e, PrefabId)?.id : undefined;
      const props: Record<string, unknown> = {};
      for (const g of (typeof id === "string" ? typeNamed.get(id)?.groups : undefined) ?? []) Object.assign(props, (world.get(e, g.component) as Record<string, unknown> | undefined) ?? {});
      return props;
    };
    // the kind's WORD in hand (I22): its `open.readout` — a string, or read off the world, the object's props and the kind's desk state
    // each time the anchor is recomposed; a throw is the kind's, caught here (the anchor keeps its tools, no word) and said once —
    // never a strike (I24: `tellAnchor` says why)
    const readoutOf = (kind: ObjectKind | undefined, e: Entity): string | undefined => {
      const r = kind?.open?.readout;
      if (r === undefined || kind === undefined) return undefined;
      let word: unknown = r;
      if (typeof r === "function") {
        try { word = r({ world, entity: e, props: () => propsOf(e), local: locals.get(kind.name) }); }
        catch (err) { tellAnchor(kind.name, "readout", err); return undefined; }
      }
      return typeof word === "string" && word.length > 0 ? word : undefined;
    };
    // the bar's slots' colours (D3t-a) from the kind's look — caught as the word is (I24): a throw leaves the slots their glyphs, said once
    const swatchesOf = (kind: ObjectKind | undefined): Readonly<Record<string, string>> => {
      if (kind?.open?.swatches === undefined) return {};
      try { return kind.open.swatches(compose.look(kind.name)); }
      catch (err) { tellAnchor(kind.name, "swatches", err); return {}; }
    };
    // what the kind says of a held tool NOW (I49): its `state`, read off the world, the object's props and the kind's desk state —
    // each time the anchor is recomposed, and when core uses the tool (the pose seam's `toolState`); a throw is caught as the word's
    // is and said once — the tool as declared
    const toolStateOf = (kind: ObjectKind | undefined, tool: HeldToolDef, e: Entity): HeldToolState | undefined => {
      if (kind === undefined || tool.state === undefined) return undefined;
      return readHeldToolState(tool, { world, entity: e, props: () => propsOf(e), local: locals.get(kind.name) }, (err) => { tellToolState(kind.name, tool.id, err); });
    };
    // the selection menu's source: the anchor published whenever a frame moved it — the marks' word, and the hand's (D4b: with an
    // object in hand the menu travels to the foot and becomes the held bar; it hides while the object flies home). D3t-a: the kind's
    // tools as the bar's slots (their swatches from the kind's look) and the mode in hand — core's `HeldTool`, the one slot marked;
    // I20: the bar's travel when the host set one; I22: the kind's word in hand when it says one; I49: each tool as its kind says it
    // is now — disabled, another glyph, another label
    // what the kind says of a menu act NOW (I61): its `state`, read over the selected objects of the type whose declaration names the
    // act (core's `menuActionsFor` keeps the first type's), their props and the kind's desk state — each time the anchor is recomposed,
    // and when core runs the act (the menu state seam); a throw is caught and said once — the act as declared. I60: a WORDS act is read
    // over the object being written alone (`selected` = [it]) and the range selected (`range`, on its context)
    const menuReadsOf = (selected: readonly Entity[], range?: MenuActionRange) => {
      const first = selected[0];
      if (first === undefined) return undefined;
      const kind = builder.kindOf(first);
      const typeId = world.get(first, PrefabId)?.id;
      const own = selected.filter((e) => world.get(e, PrefabId)?.id === typeId);
      const local = kind === undefined ? undefined : locals.get(kind.name);
      const name = kind?.name ?? String(typeId);
      const ctx = { world, entities: own, props: (e: Entity) => propsOf(e), local, ...(range !== undefined ? { range } : {}) };
      return {
        state: (act: MenuActionDef): MenuActionState | undefined => readMenuActionState(act, ctx, (err) => { tellMenuState(name, act.id, err); }),
        // …and its choices now (I62), read over the same objects with the same desk state; a throw is said once — one op
        choices: (act: MenuActionDef) => readActChoices(act, ctx, (err) => { tellChoices(name, act.id, err); }),
      };
    };
    // …and a held tool's choices now (I62), read as its state is (I49): off the object's props and the kind's desk state
    const toolChoicesOf = (kind: ObjectKind | undefined, tool: HeldToolDef, e: Entity) => {
      if (kind === undefined || tool.choices === undefined) return undefined;
      return readActChoices(tool, { world, entity: e, props: () => propsOf(e), local: locals.get(kind.name) }, (err) => { tellChoices(kind.name, tool.id, err); });
    };
    /** The ONE editor, once it is made (below, after the drivers): until then there are no words. */
    const editorRef: { current?: DeskEditor } = {};
    // THE WORDS (petition I60 — "the selection bar comes to the words"): while the one editor is lent to an object's part — the object
    // its lease names (`entity`), else the one being written (core's `Editing`: a plugin's part may keep its draft in its own state and
    // never stamp it) — no press the editor claimed is down, the range is not empty and the part says where it lies (its lease's
    // `rangeBox`), the anchor carries them: their box through the camera, the object's words acts as slots, each read for the range now
    // through the menu's own door (`menuReadsOf`: its state and its choices, I61 and I62). A `rangeBox` that throws is caught here and
    // said once (no words), never a strike
    const wordsOf = (): WordsAnchor | undefined => {
      const ed = editorRef.current;
      const lease = ed?.lease();
      if (ed === undefined || lease?.rangeBox === undefined || ed.pressing()) return undefined;
      const from = Math.min(ed.element.selectionStart, ed.element.selectionEnd);
      const to = Math.max(ed.element.selectionStart, ed.element.selectionEnd);
      const named = typeof lease.entity === "number" ? lease.entity : undefined;
      const entity = to > from ? (named ?? world.firstOf(editingQ)) : undefined;
      const cam = world.getResource(Camera);
      if (entity === undefined || !world.isAlive(entity) || cam === undefined) return undefined;
      let box: RangeBox | undefined;
      try { box = lease.rangeBox(from, to); } catch (err) { tellRangeBox(lease.part ?? "(unnamed)", err); return undefined; }
      const reads = menuReadsOf([entity], { entity, from, to });
      return wordsAnchor({ entity, from, to, box, cam, acts: menuActionsFor([entity], menuOf, "words"), ...(reads !== undefined ? { stateOf: reads.state, choicesOf: reads.choices } : {}) });
    };
    // A CARET's place (petition I60 — a host's right-click rows at a caret): as the words are found, but for an EMPTY range, from the
    // lease's `caretBox`; one that throws is caught and said once, as `rangeBox`
    const caretOf = (): CaretAnchor | undefined => {
      const ed = editorRef.current;
      const lease = ed?.lease();
      if (ed === undefined || lease?.caretBox === undefined || ed.pressing()) return undefined;
      const at = ed.element.selectionStart;
      if (ed.element.selectionEnd !== at) return undefined;
      const entity = typeof lease.entity === "number" ? lease.entity : world.firstOf(editingQ);
      const cam = world.getResource(Camera);
      if (entity === undefined || !world.isAlive(entity) || cam === undefined) return undefined;
      let box: RangeBox | undefined;
      try { box = lease.caretBox(at); } catch (err) { tellRangeBox(lease.part ?? "(unnamed)", err); return undefined; }
      return caretAnchor({ entity, at, box, cam });
    };
    /**
     * The one editor is lent to a part whose lease NAMES an object of the selection (`EditorLease.entity`, petition I60): it is being
     * written though no `Editing` is stamped (an ink part's draft) — the menu steps aside for it as for core's claim, and through the
     * press that selects its words.
     */
    const lentToSelected = (): boolean => {
      const named = editorRef.current?.lease()?.entity;
      return typeof named === "number" && world.isAlive(named) && selectedEntities(world).includes(named);
    };
    const anchorOf = (): SelectionAnchor => {
      const marked = builder.anchor();
      const a = marked.editing || !lentToSelected() ? marked : { ...marked, editing: true };
      // the pegboard tray is out (design-017 §4): the desk under it is inert, so the menu has nothing to act on — it steps away
      if (trayOpen(world)) return { ...a, box: null, count: 0 };
      const h = builder.hand();
      if (h === undefined) {
        const selected = selectedEntities(world);
        const reads = menuReadsOf(selected);
        const kinds = withKindActs(a, selected, menuOf, reads?.state, reads?.choices);
        // I60: the WORDS selected while a part is written, with the object's words acts
        const words = wordsOf();
        if (words !== undefined) return { ...kinds, words };
        const caret = caretOf();
        return caret === undefined ? kinds : { ...kinds, caret };
      }
      const kind = builder.kindOf(h.entity);
      const swatches = swatchesOf(kind);
      const active = world.isAlive(h.entity) ? (world.get(h.entity, HeldTool)?.id ?? "") : "";
      const readout = readoutOf(kind, h.entity);
      return { ...a, held: { tools: heldSlots(kind?.open?.tools ?? [], swatches, (t) => toolStateOf(kind, t, h.entity), (t) => toolChoicesOf(kind, t, h.entity)), active, landing: h.landing, settled: h.settled, ...(hold.travelMs !== undefined ? { travelMs: hold.travelMs } : {}), ...(readout !== undefined ? { readout } : {}) } };
    };
    const listeners = new Set<() => void>();
    let published = "";
    const publish = (): void => {
      const a = anchorOf();
      const key = JSON.stringify(a);
      if (key === published) return;
      published = key;
      for (const l of [...listeners]) l();
    };
    // the tray bar's source (design-018 §5): the drawer as the last frame drew it, and what its chips show — published after each frame
    // that moved it, as the menu's anchor is (the slide is drawn frame by frame, so the bar rides it exactly; at rest nothing is drawn)
    // the board's keyboard focus (I37): the focused specimen's object as the last frame drew it (none drawn: the drawer shut, or no frame)
    /** A specimen by its type and its object as the last frame drew it (null while it is not drawn) — what `focused` and `hovered` say. */
    const specimenOf = (id: string): NonNullable<TrayAnchor["focused"]> => {
      const seen = compose.traySpecimens().find((f) => f.type === id);
      return { id, rect: seen === undefined ? null : { x0: seen.object.x0, y0: seen.object.y0, x1: seen.object.x1, y1: seen.object.y1 } };
    };
    const focusedOf = (): TrayAnchor["focused"] => {
      const id = trayFocus(world);
      return id === "" ? null : specimenOf(id);
    };
    // the hovered specimen (I64): the pointer's, while the drawer is out (core's hover, "" — none)
    const hoveredOf = (): TrayAnchor["hovered"] => {
      const e = trayEntity(world);
      const id = e === undefined || !trayOpen(world) ? "" : (world.get(e, Tray)?.hover ?? "");
      return id === "" ? null : specimenOf(id);
    };
    const trayAnchorOf = (): TrayAnchor => {
      const f = compose.tray.frame();
      const vp = world.getResource(Viewport);
      const h = builder.hand();
      return {
        open: trayOpen(world),
        drawer: f === undefined ? null : { x: f.x, y: f.y, w: f.w, p: f.p, header: { y: f.y + shapeOf(trayOpts).edge, h: DRAWER.header }, ...(f.lay !== undefined ? { lay: f.lay } : {}) },
        view: { width: vp?.w ?? 0, height: vp?.h ?? 0 },
        night: compose.theme().matLight.night,
        held: h !== undefined && !h.landing,
        entries: trayEntryCount(world),
        category: trayCategory(world),
        categories: trayCategories(world),
        only: trayOnly(world),
        focused: focusedOf(),
        hovered: hoveredOf(),
      };
    };
    const trayListeners = new Set<() => void>();
    let trayPublished = "";
    const publishTray = (): void => {
      const key = JSON.stringify(trayAnchorOf());
      if (key === trayPublished) return;
      trayPublished = key;
      for (const l of [...trayListeners]) l();
    };
    // the boot's `presented` (I25): the FIRST frame drawn, its GPU work done — asked once, of the queue it was submitted on (a unit's
    // stub queue may have no `onSubmittedWorkDone`; every WebGPU queue does)
    let presenting = false;
    const firstFrame = (): void => {
      if (presenting) return;
      presenting = true;
      const queue = drawDevice?.queue;
      if (typeof queue?.onSubmittedWorkDone !== "function") return;
      queue.onSubmittedWorkDone().then(() => { boot.presented ??= performance.now() - mountedAt; }, () => {});
    };
    /** The flush's clock (`performance.now()` at its start — the ONE clock the kinds are ticked on): what the hosts' passes are told (petition I63). */
    let flushNow = 0;
    const compose = createDeskReflector({
      onFrame: () => { publish(); publishTray(); firstFrame(); },
      now: () => flushNow,
      world, builder, kinds: objectKinds, ambient, faults,
      ground: () => ground,
      attach: { resize: (w, h) => { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } } },
      theme: opts.theme, palette: opts.palette, grid, locals,
      ...(opts.maxDpr !== undefined ? { maxDpr: opts.maxDpr } : {}),
      ...(Object.keys(trayOpts).length > 0 ? { tray: trayOpts } : {}),
      ...(names !== undefined ? { names } : {}),
      ...(opts.name !== undefined ? { name: opts.name } : {}),
      // a frame asked for outside the flush — a pin, an ink landing, the ground arriving, a theme: a sleeping loop wakes (K7a)
      onWake: (reason) => frame?.wake(`desk:${reason}`),
    });
    composed = true;   // the kinds' `redraw` and `frames` reach it from here (M24 LT1)
    // a names' face that lands after a frame was drawn without it (I64-c): the board is drawn again, its names cut
    const namesLanded = names?.onVersion?.(() => compose.wake("tray"));
    motionQuery?.addEventListener("change", syncMotion);   // armed once `compose` exists (D7: never a listener over a binding in its TDZ)

    // THE KINDS' DRIVERS (D7 #5, D-D7-A.3): each object declared its own in `defineObject` — a pen, a carry, a leaf, the calendar's
    // writing and hand, the note's typing — and the host makes them here from what it lends, never naming a kind; a third-party
    // openable kind with held tools gets its driver the same way. Ticked before the kinds' clocks; idle ones skipped (D7 #14)
    const drivers = new Map<string, KindDriver>();
    /** Each driver's kind, by object type — a MISSING kind's drivers are parked (petition I24: they follow nothing; disposed with the layer). */
    const driverKinds = new Map<string, string>();
    const parked: KindDriver[] = [];
    // an INSERT GHOST (core's tray adoption, K5b) is no kind's to drive: its drag is core's until it lands (a print's carry, a pad's
    // hand, a note's typing never take it) — the twin it becomes is theirs
    const ofKind = (e: Entity, name: string): boolean => builder.kindOf(e)?.name === name && !world.has(e, InsertGhost);
    const kindNamed = (name: string): ((e: Entity) => boolean) | undefined => (objectKinds.some((k) => k.name === name) ? (e) => ofKind(e, name) : undefined);
    // …and by what an object PROVIDES (K8a): its type's keys, read off its `PrefabId` — undefined when no type on this desk provides it;
    // an insert ghost provides nothing to a driver (K5b's law above: the calendar never pins the ghost, only the twin it becomes)
    const providing = (key: string): ((e: Entity) => boolean) | undefined =>
      [...types].some((t) => t.provides.includes(key)) ? (e) => { const id = world.isAlive(e) && !world.has(e, InsertGhost) ? world.get(e, PrefabId)?.id : undefined; return typeof id === "string" && typeNamed.get(id)?.provides.includes(key) === true; } : undefined;
    for (const t of types) {
      const make = driversOf(t);
      const k = objectKindOf(t);
      if (make === undefined || k === undefined) continue;
      const d = make({
        world, docs, local: locals.get(k.name), look: () => compose.look(k.name), isKind: (e) => ofKind(e, k.name), kind: kindNamed, provides: providing,
        geometryOf: (e) => builder.geometryOf(e), heldToWorld: (e, x, y) => builder.heldToWorld(e, x, y), hand: () => builder.hand(),
        refused: (e) => builder.meetTape(e), wake: () => compose.wake("ink"),
      });
      if (d !== undefined) { drivers.set(t.type, d); driverKinds.set(t.type, k.name); }
    }
    const driver = (type: string): KindDriver | undefined => drivers.get(type);
    // THE ONE FOCUSED EDITOR (D2c; the DESK's since K8a — host/editor.ts): made here whatever kinds are registered, and LEASED by
    // every kind that takes text; a tap is routed to the text parts the objects declare, in registration order
    const textParts: TextPart[] = [];
    const editor = createDeskEditor({ container: host.container, world, parts: () => textParts, wake: () => compose.wake("ink"), ...(opts.idleMs !== undefined ? { idleMs: opts.idleMs } : {}) });
    editorRef.current = editor;   // the anchor's words read its lease, its range and its press (petition I60)
    // THE OBJECTS' DOM HALVES (K4b, `defineObject({ host })`), in screen space: each object declared its own and the host builds them
    // from what it lends, never naming a kind — their TEXT PARTS first (K8a: the note's body, the calendar's day line), then every
    // half that mounts (the calendar's days and pen lease the editor, D3t-c)
    const domHost = (t: WidgetType): ObjectDomHost => {
      const k = objectKindOf(t);
      return {
        container: host.container, world, docs, use: services.use, editor, object: t, driver: drivers.get(t.type), look: () => (k === undefined ? undefined : compose.look(k.name)),
        geometryOf: (e) => builder.geometryOf(e), hand: () => builder.hand(), heldToWorld: (e, x, y) => builder.heldToWorld(e, x, y),
        wake: () => compose.wake("ink"), ...(opts.idleMs !== undefined ? { idleMs: opts.idleMs } : {}),
      };
    };
    for (const t of types) textParts.push(...(hostOf(t)?.text?.(domHost(t)) ?? []));
    for (const t of types) hostOf(t)?.mount?.(domHost(t));
    // the drawing reflector, wrapped: the kinds' flux ticked before it on one clock, the editor placed after it
    let moving = false;
    /** A driver had something to follow at the last ask (K7a): the desk is due every frame until each is idle again. */
    let following = false;
    const kindTicks: Record<string, number> = {};
    const perf = { ticks: 0, ms: 0, frames: 0, frameMs: 0, kept: 0, keptMs: 0, over: 0, overMs: 0, driverAsks: 0 };
    // the kinds whose own state moved (D6): their records are remade this build; the rest stand — told every tick, an empty set
    // included (no word at all would make the builder ask every object whether a kind lifts it). ONE set, cleared a tick (K7a)
    const restless = new Set<string>();
    /** The hand's input, folded once a frame for the object in hand's kind (M24 LT2). */
    const told = createHeldFold(world);
    const inner = compose.reflector;
    const reflector: ReflectorDef & { available(): boolean } = {
      ...inner,
      flush(w) {
        const now = performance.now();
        const drawn = compose.redraws();
        const keptBefore = compose.kept();
        const aboveBefore = compose.above();
        // THE REGISTERED WAKES (K7a): a step the loop took for a registered time alone (`settled` — nothing woke it, the tail long
        // run) asks no driver (they follow input, and none came) and ticks only the kinds due now or woken; any other step asks
        // every part, as before. A desk at rest takes no step at all — the loop sleeps (dom/loop.ts).
        const timeAlone = frame?.settled() === true && woken.size === 0 && !compose.dirty();
        // what the last frame's kinds broke, struck now — before anything of theirs is asked again (M24 LT3); each kind's own GPU scope
        // given back to the slot's once its frames are drawn
        strikeNow();
        if (renderBoundary?.scopes === "kind" && compose.redraws() >= kindScopesUntil) renderBoundary.scopes = "slot";
        if (!timeAlone) {
          following = false;
          for (const [type, d] of drivers) {
            perf.driverAsks += 1;
            // THE KIND'S BOUNDARY (M24 LT3): a driver's `idle` or `follow` that throws is a strike against its kind, the others follow
            let call = "idle";
            try {
              if (d.idle?.() !== true) { following = true; call = "follow"; d.follow(now); }
            } catch (err) { faults.strike(driverKinds.get(type) ?? type, call, err); }
          }
        }
        // THE HAND'S INPUT, TOLD (design-019 §5, M24 LT2 — hold/told.ts): what the hand did with the object in hand this frame, folded
        // from core's facts and told to its kind before its tick — never a second input path. A `held` that throws is a strike
        for (const { entity, events } of told.step()) {
          const k = builder.kindOf(entity);
          const local = k === undefined ? undefined : locals.get(k.name);
          if (k === undefined || local?.held === undefined || faults.missing(k.name)) continue;
          try { local.held(entity, events); } catch (err) { faults.strike(k.name, "held", err, entity); }
        }
        let want = false;
        restless.clear();
        for (const [name, local] of locals) {
          if (local.tick === undefined) continue;
          // THE KIND'S BOUNDARY (petition I24): a `due` or a `tick` that throws is a strike, and the kind is not ticked this step
          let call = "due";
          try {
            if (timeAlone && !woken.has(name) && (local.due?.(now) ?? now) > now) continue;
            kindTicks[name] = (kindTicks[name] ?? 0) + 1;
            call = "tick";
            if (local.tick(now)) { want = true; restless.add(name); }
          } catch (err) { faults.strike(name, call, err); }
        }
        woken.clear();
        ground?.idleTray();   // the tray's own slots let their layers go once undrawn a while, as the kinds' ticks do the root's (D-K6a.3, K5a)
        ground?.idleKept(now);   // …and the kept copy of the desk once no frame has used it a while (petition I63-d)
        ground?.idleOver(now);   // …and the texture beneath the over passes once none has drawn a while, or none stands (petition I65)
        // the raster queue's turn (K6b): after the ticks (a kind's tick may ask), before the build — a raster laid now has its record
        // remade in this build (`remake`), so no frame draws a record whose ink moved under it
        if (rasters.size > 0) rasters.drain();
        if (want) compose.wake("ink");
        // a host's pass due now draws this frame (petition I63) — asked as a kind's `due` is, after the kinds' ticks — and an over pass due
        // now draws this frame over the frame beneath, asked whether or not it rests (petition I65)
        if (hostDoors.length > 0) {
          if (hostsDue(now, "host") <= now) compose.wake("host");
          if (stirOvers(now)) compose.wake("over");
        }
        compose.restless(restless);
        moving = want;   // D3w: a kind's own motion (a print in the air) keeps the desk from reading quiet between its frames
        flushNow = now;   // the clock the hosts' passes are told this frame (`HostFrame.now`)
        inFrame = true;
        try { inner.flush(w); } finally { inFrame = false; }
        letGoNow();   // a host's pass removed inside the frame: let go now that it is drawn
        editor.follow();
        keepsThrew.clear();
        evictThrew.clear();
        budget.trim(keeps, evicted);   // over the cap: the least recently used off-screen rasters go (O(1) when under it)
        strikeNow();   // what this frame's kinds broke in their passes, and a `keeps` the trim asked (M24 LT3)
        const drew = compose.redraws() !== drawn;
        // a frame from the kept copy (petition I63-d): drawn, but nothing of the desk moved — no raster's word changes; and one in which
        // only the over passes moved (petition I65), the same
        const kept = compose.kept() !== keptBefore;
        const above = compose.above() !== aboveBefore;
        // a frame drawn: what is drawn moved, and a raster no longer drawn may be evicted — the asks held for room try again (K6b)
        if (drew) rasters.wake();
        // …and so do rasters still waiting their turn (K6b; those held for room do not: nothing moves until room is made)
        if (rasters.size > 0) moving = true;
        // the desk's own main-thread time (D6): this flush, and whether it drew
        const spent = performance.now() - now;
        perf.ticks += 1; perf.ms += spent;
        if (drew || kept || above) { perf.frames += 1; perf.frameMs += spent; }
        if (kept) { perf.kept += 1; perf.keptMs += spent; }
        if (above) { perf.over += 1; perf.overMs += spent; }
        profiler?.flushed(spent);   // the GPU profiler's frame boundary (K2): returns at once unless armed
      },
    };

    // THE DESK'S REGISTERED WAKE (K7a, `@ice/core` frame-control.ts): after every step the loop asks when the desk is next due — now
    // while a driver follows or a kind was woken, else the soonest of the reflector's (a frame owed, the wind still moving) and each
    // kind's own `due` (a motion now, a blink or a layer's release later, nothing at all); a face landing wakes it
    /** A kind's `due` asked through the boundary (petition I24): a throw is a strike (its name found by its state — only then), never due. */
    const dueOf = (local: KindLocal, now: number): number => {
      try { return local.due?.(now) ?? now; } catch (err) {
        for (const [name, l] of locals) if (l === local) { faults.strike(name, "due", err); break; }
        return Number.POSITIVE_INFINITY;
      }
    };
    const deskDue = (now: number): number => {
      let t = following || woken.size > 0 ? now : compose.due(now);
      // each kind asked AFTER the step (its draw may have landed something); a kind that never said when is due every frame
      for (const local of locals.values()) {
        if (local.tick === undefined) continue;
        const d = dueOf(local, now);
        if (d < t) t = d;
      }
      // the tray's layers (K5a): their release is a TIME — the last tray draw + LAYER_IDLE_MS — so a desk asleep since the drawer
      // shut still gives them back (the tick that polled them no longer comes); the frame's raster queue: asks waiting their turn are
      // due NOW (K6b — it drains over a zoom's next frames), those held for room are not (a drawn frame or a release wakes them)
      const tray = ground?.trayIdleAt() ?? Number.POSITIVE_INFINITY;
      if (tray < t) t = tray;
      // …and the kept copy's (petition I63-d): its let-go is a TIME too — a desk asleep since its host stopped still gives it back — and
      // the texture beneath the over passes' (petition I65), the same
      const kept = ground?.keptIdleAt() ?? Number.POSITIVE_INFINITY;
      if (kept < t) t = kept;
      const beneath = ground?.overIdleAt() ?? Number.POSITIVE_INFINITY;
      if (beneath < t) t = beneath;
      if (rasters.size > 0) t = now;
      // the hosts' passes and over passes (petitions I63, I65): each one's own `due` — now while it moves, a later time, or never until its
      // door's `wake`
      if (hostDoors.length > 0) { const h = hostsDue(now); if (h < t) t = h; }
      return t;
    };
    const stopWake = frame?.wakeWhen("desk", deskDue);
    const stopText = opts.text?.onVersion?.(() => frame?.wake("desk:text"));
    const stopHand = opts.hand?.onVersion?.(() => frame?.wake("desk:hand"));

    /**
     * A kind gone MISSING (petition I24) STOPS COSTING, not merely drawing (design-009 §16.7's word for a suspended behavior): its desk
     * state's `dispose` called and the state let go (no tick, no `due`, no word asked of it again), its drivers parked (disposed with
     * the layer), its raster asks dropped and its charges forgotten, its passes swapped for the missing face in every slot and disposed
     * (the ground's quarantine) — and the desk woken, so the next frame draws its objects in the missing face.
     */
    const retire = (name: string): void => {
      const local = locals.get(name);
      locals.delete(name);
      woken.delete(name);
      for (const [type, kind] of driverKinds) {
        const d = drivers.get(type);
        if (kind === name && d !== undefined) { drivers.delete(type); parked.push(d); }
      }
      rasters.clear(name);
      budget.forget(name);
      try { local?.dispose?.(); } catch (err) { console.error(`[ice] desk: the missing kind "${name}"'s desk state threw in its dispose`, err); }
      ground?.quarantine(name);
      compose.wake("ink");
      // its object IN HAND is put down (M24 LT3): nothing of the kind is asked again — its `held` told nothing, its `up` to no one — and
      // the hand lets go cleanly, once the step that struck it is done (an op writes the world; a reflector never does)
      const h = heldEntity(world);
      if (h !== undefined && builder.kindOf(h)?.name === name) queueMicrotask(() => { if (heldEntity(world) === h) ctx.ops?.putDown?.(); });
    };
    // said ONCE (petition I24): the status moves with the kind named (a kind refused at the boot rides the boot's own `ready`)
    faults.subscribe((f) => {
      retire(f.kind);
      if (status.state !== "pending") setStatus(status);
    });

    // the pick source (design-015 §4.5): the kinds' mirrors on the builder's geometry — set now, `undefined` for what it cannot see yet (B9)
    const pick = createPickSource(builder, { moving: () => moving });
    const framePick = ctx.framePick;
    if (framePick !== undefined) framePick.current = pick;
    // the nav geometry seam (design-015 §9): the desk's word on its containers' faces AS DRAWN — core's nav, the zoom-through and the
    // drop-into read it; the cut is exact only on the face as drawn
    const navSource = { face: (container: Entity, cam: { readonly x: number; readonly y: number; readonly zoom: number }) => builder.navFace(container, cam) };
    const navGeometry = ctx.navGeometry;
    if (navGeometry !== undefined) navGeometry.current = navSource;
    // the held pose seam (design-015 §8, D4b): where the object in hand is on screen, as the last frame drew it — the frame the
    // builder made; nothing while it flies home (the desk is the desk's again)
    const poseSource: HeldPoseSource = {
      frame: (e) => { const h = builder.hand(); return h !== undefined && h.entity === e && !h.landing ? h.frame : undefined; },
      // …and which of the kind's parts is under a point of it (D3t-a): its `hit` on the geometry drawn in hand
      part: (e, x, y) => builder.heldPart(e, x, y),
      // …and (design-019 §5, M24 LT2) the kind's cursor over one of its named parts — its `open.cursor`, through the kind's boundary
      cursor: (e, part) => {
        const k = builder.kindOf(e);
        const open = k?.open;
        if (k === undefined || open?.cursor === undefined || faults.missing(k.name)) return undefined;
        try { return open.cursor({ entity: e, part, local: locals.get(k.name) }); } catch (err) { faults.strike(k.name, "cursor", err, e); return undefined; }
      },
      // …and (petition I49) what the kind says of its tool `id` now: core's `ops.useHeldTool` does nothing for one it says is disabled
      toolState: (e, id) => {
        const k = builder.kindOf(e);
        const tool = k?.open?.tools?.find((t) => t.id === id);
        return tool === undefined ? undefined : toolStateOf(k, tool, e);
      },
    };
    const heldPose = ctx.heldPose;
    if (heldPose !== undefined) heldPose.current = poseSource;
    // the menu state seam (petition I61): a kind's state on this desk, which core's `ops.runMenuAction` reads an act's `state` with
    const menuSource: MenuStateSource = {
      local: (e) => {
        const k = builder.kindOf(e);
        return k === undefined ? undefined : locals.get(k.name);
      },
    };
    const menuState = ctx.menuState;
    if (menuState !== undefined) menuState.current = menuSource;
    // the tray pose seam (design-017 §4): the drawer as the last frame drew it — its rect mid-slide, the layout's scroll range — and
    // (petition I38) what the tray can draw: core's lay hangs only the kinds this desk was mounted with, so a kind it cannot draw
    // leaves no invisible hang to press, no count, no chip
    const traySource: TrayPoseSource = { frame: () => compose.tray.frame(), draws: (type) => compose.drawsType(type) };
    const trayPose = ctx.trayPose;
    if (trayPose !== undefined) trayPose.current = traySource;
    // the ground plane's transition adapter: prepared the moment it is asked — the desk's second slot is built from the world (D2b)
    const detachTransition = ctx.transitions?.register({ id: "@ice/desk", plane: "ground", prepare: () => null }) ?? null;

    const fail = (what: string, e: unknown): void => {
      console.error(`[ice] desk: ${what}`, e);
      setStatus({ state: "failed", message: `${what}: ${e instanceof Error ? e.message : String(e)}` });
    };
    /** The layer is over (a lost device): nothing renders again, the canvas leaves, `available()` is false. */
    const endLayer = (): void => {
      if (ended) return;
      ended = true;
      // the hosts' passes first, on the ground they draw in (petition I63): each disposed, its door ended with why the layer is over
      endHosts(status.message ?? "the desk ended");
      const g = ground;
      ground = null;
      g?.dispose();
      canvas.remove();
    };
    const gpu = opts.gpu ?? (typeof navigator !== "undefined" ? navigator.gpu : undefined);
    const events: Pick<GpuOptions, "onLost" | "onError"> = {
          onLost: (info) => { if (disposed || ended) return; fail("the device was lost", new Error(`${info.reason}: ${info.message}`)); endLayer(); },
          onError: (error) => {
            console.error("[ice] desk: uncaptured GPU error", error.message);
            // never silent: a lost submit leaves the desk black while nothing else says so (D7) — a failed layer stays failed
            if (status.state !== "failed") setStatus({ state: "degraded", message: `an uncaptured GPU error — ${error.constructor?.name ?? "GPUError"}: ${error.message}` });
          },
    };
    // ONE device per engine (D7): the ENGINE's device when it has one — drawn with, never destroyed here (the app owns it);
    // otherwise the layer's own
    const shared = ctx.gpu;
    const device: Promise<Gpu> = shared !== undefined
      ? Promise.resolve(adopt(shared.adapter, shared.device, events))
      : gpu === undefined
        ? Promise.reject(new Error("WebGPU is unavailable here (no navigator.gpu)"))
        : acquire({ gpu, label: "desk", ...events });
    const booted: Promise<void> = device.then(async (g) => {
          if (disposed) { if (shared === undefined) g.device.destroy(); throw new Error("disposed before the device arrived"); }
          boot.device = performance.now() - mountedAt;
          drawDevice = g.device;
          if (shared === undefined) ownDevice = g.device;
          if (opts.gpuLedger === true) ledger = instrumentMemory(g.device);   // before the ground makes anything
          opts.onDevice?.(g.device);
          // each kind's pass in its own error scope (petition I24): a kind refused there is MISSING — the rest boot; a GPU error the
          // kinds' window caught that no kind raises alone is the device's, as it would have been
          // …and the render half's kind boundary (M24 LT3): its throws and its kinds' GPU errors struck after the frame, the loop woken for
          // them; a GPU error a slot's scope caught with more than one kind asked is said, and each kind's own scope kept a while — a repeat
          // is the kind's
          const boundary: RenderBoundary = {
            threw: strikeLater,
            // a host's pass (petition I63) through a call of its own: its strikes are its door's, never a kind's — struck once its frame
            // is done; a GPU error answered after the frame wakes a sleeping desk for it, as a kind's does
            host: (name, call, err) => {
              hostUnstruck.push({ name, call, err });
              if (!inFrame) frame?.wake("desk:host");
            },
            scopes: "slot",
            device: g.device,
            gpu: (kind, error) => {
              strikeLater(kind, "prepare", new Error(`a GPU error in its own scope — ${error.constructor?.name ?? "GPUError"}: ${error.message}`));
              frame?.wake("desk:gpu");   // struck at the next flush's head: a sleeping desk takes one
            },
            gpuIn: (names, error) => {
              console.warn(`[ice] desk: a GPU error in the prepare of one of ${names.map((n) => `"${n}"`).join(", ")} — each kind's own scope kept for the next ${KIND_SCOPE_FRAMES} frames, a repeat is its strike: ${error.constructor?.name ?? "GPUError"}: ${error.message}`);
              boundary.scopes = "kind";
              kindScopesUntil = compose.redraws() + KIND_SCOPE_FRAMES;
            },
          };
          renderBoundary = boundary;
          const made = await Ground.create({ device: g.device, surface: surface(g.device, canvas), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds, marks: marksShaders(shaderText(MARKS_SHADER_FILES)), hold: holdShaders(shaderText(HOLD_SHADER_FILES)), tray: trayShaders(shaderText, { walnut: board === "walnut" }), boundary, ...(events.onError !== undefined ? { onError: events.onError } : {}) });
          if (disposed || ended) { made.dispose(); return; }
          boot.compiled = performance.now() - mountedAt;
          made.mat.setNoise(blueNoise());   // the desk's own noise; the plates are the app's (`setPlate`)
          made.grid = grid;
          // the kinds refused at create: missing from the first frame, said once — with the boot's own `ready` (the status is still pending)
          for (const f of made.faults()) faults.refuse(f.kind, f.reason);
          // …and a kind QUARANTINED while the ground was made (its desk state's `tick` or `due` threw three times in the boot's frames —
          // they run from the mount on; rig:remount's broken generation): its `retire` found no ground, so the ground is told now — its
          // pass swapped out of every slot for the missing face and disposed, never handed a record (a no-op for a kind refused here)
          for (const f of faults.list()) made.quarantine(f.kind);
          ground = made;
          if (status.state === "pending") setStatus({ state: "ready" });   // an error while it booted keeps its word
          compose.ready();
          // the hosts' passes asked before the ground was here (petition I63): made now, in registration order
          for (const d of hostDoors) makeHost(d);
        });
    booted.catch((e: unknown) => {
      if (disposed) return;
      fail("no desk — the adapter, the device or the pipelines were refused", e);
      endHosts(status.message ?? "no desk");   // (petition I63: a host's pass asked of a desk that never came is ended with its reason)
    });

    const setGrid = (next: GridConfig): void => { grid = next; if (ground !== null) ground.grid = next; compose.configureGrid(next); };

    // THE CAPTURE DOOR (petition I23): the GPU half is the ground's (`Ground.capture` — the last frame's inputs drawn once more into a
    // readable still, read back); this half is the page's — the bytes as an `ImageBitmap` — and the door's honesty: nothing while the
    // desk is not `ready` or no frame has been presented, never a throw for a GPU condition. Captures SERIALIZE (one still at a time
    // on the device: a second asked meanwhile waits, and reads the frame that is most recent when its turn comes); one asked for the
    // same picture as the one in flight — equal options, the same frame — shares its answer (two covers rising together, one bitmap).
    let capturing: { readonly key: string; readonly inputs: GroundFrameInputs | null; readonly promise: Promise<ImageBitmap | undefined> } | null = null;
    let captures: Promise<unknown> = Promise.resolve();
    const captureKey = (o: CaptureOptions): string => JSON.stringify([o.scale ?? 1, o.rect === undefined ? null : [o.rect.x, o.rect.y, o.rect.width, o.rect.height], o.marks !== false]);
    const capture = (opts: CaptureOptions = {}): Promise<ImageBitmap | undefined> => {
      checkCapture(opts);   // a malformed option throws HERE, at the call
      const key = captureKey(opts);
      const asked = compose.lastInputs();
      const same = capturing;
      if (same !== null && same.key === key && same.inputs === asked) return same.promise;
      const run: Promise<ImageBitmap | undefined> = captures.then(async () => {
        // honest undefined: the layer ended or was disposed; no desk (`failed`); a desk that may be losing frames (`degraded`); no
        // frame presented yet (the boot's `pending`, or a ready desk that has not drawn — a viewport not yet written)
        const g = ground;
        const inputs = compose.lastInputs();   // the most recent frame when its turn comes
        if (disposed || ended || g === null || status.state !== "ready" || inputs === null) return undefined;
        // its encoding is a frame to the hosts' passes (petition I63): one removed inside it is let go after it
        let shot: Promise<CaptureBytes | undefined>;
        inFrame = true;
        try { shot = g.capture(inputs, opts); } finally { inFrame = false; }
        letGoNow();
        const bytes = await shot;
        return bytes === undefined ? undefined : await bitmapOf(bytes);
      }).finally(() => { if (capturing?.promise === run) capturing = null; });
      capturing = { key, inputs: asked, promise: run };
      captures = run.catch(() => undefined);   // a refusal never stalls the next capture
      return run;
    };

    // THE DESK'S PICK (petition I27): the stack's exact pick (`ctx.pickAt` — what a press touches, through this layer's pick source
    // above), answered for an object of the frame. Nothing with no desk as last drawn — no ground (it is here only while the status
    // is `ready` or `degraded`: pending, failed, ended and disposed have none) or no frame drawn yet — and nothing while the desk is
    // inert to the pointer: an object in hand (D4b — a click there is the hand's; on the soft desk it puts the object down). The
    // drawer's inertness is the stack's own rule
    const pickAt = ctx.pickAt;
    const pickPoint = (point: { readonly x: number; readonly y: number }): PickResult | null => {
      if (typeof point?.x !== "number" || typeof point.y !== "number" || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        throw new Error(`[ice] desk: pick — the point is ${JSON.stringify(point) ?? String(point)}: { x, y } in CSS px of the view, two finite numbers`);
      }
      if (pickAt === undefined || ground === null || compose.lastInputs() === null || heldEntity(world) !== undefined) return null;
      const hit = pickAt(point.x, point.y);
      // an object has a type: a resize handle, a port, a wire — the frame's chrome — has none, and a click there selects nothing
      const type = hit === undefined ? undefined : world.get(hit.entity, PrefabId)?.id;
      if (hit === undefined || typeof type !== "string") return null;
      return { entity: hit.entity, type, canvas: frameParent(world) ?? NO_ENTITY, part: hit.part };
    };

    // A HOST'S PASS (petition I63) or OVER PASS (petition I65): its door — the program checked at the call, its pass made once the ground
    // is here; a name unique among the host's passes, under and over, while its door stands
    const openDoor = (kind: HostDoorState["kind"], program: HostPassProgram | OverPassProgram): HostPassDoor => {
      const call = kind === "over" ? "overPass" : "hostPass";
      const name = program?.name;
      if (typeof name !== "string" || name.length === 0) throw new Error(`[ice] desk: ${call} — the program needs a name: its pipeline's label is \`${kind}/<name>\`, its faults are said under it`);
      if (typeof program.create !== "function") throw new Error(`[ice] desk: ${call} — the program "${name}" has no \`create\``);
      const standing = hostDoors.find((d) => d.name === name);
      if (standing !== undefined) throw new Error(`[ice] desk: ${call} — a ${standing.kind} pass named "${name}" stands on this desk: a name is unique on a desk among its host's passes, under and over, while its door stands`);
      const d: HostDoorState = { name, kind, program, state: "pending", pass: null, seat: null, strikes: 0, asked: false, heard: new Set() };
      const door: HostPassDoor = {
        status: () => d.state,
        onStatus(listener) { d.heard.add(listener); return () => { d.heard.delete(listener); }; },
        // (an over pass that rests is asked by the frame its host wakes — petition I65)
        wake() { if (d.state !== "ready") return; if (d.seat !== null) d.seat.rests = false; compose.wake(kind); },
        remove() {
          const drawn = d.state === "ready";
          endHost(d, "removed");
          if (drawn) compose.wake(kind);   // a frame without it
        },
      };
      // a desk over (disposed, ended, failed): the door is over from the start
      if (disposed || ended || status.state === "failed") { d.state = "ended"; return door; }
      hostDoors.push(d);
      makeHost(d);
      return door;
    };
    const hostPass = (program: HostPassProgram): HostPassDoor => openDoor("host", program);
    const overPass = (program: OverPassProgram): HostPassDoor => openDoor("over", program);

    return {
      reflector,
      cursors,
      canvas,
      hostPass,
      overPass,
      available: () => ground !== null && (status.state === "ready" || status.state === "degraded"),
      status: () => status,
      onStatus(listener) { statusHeard.add(listener); return () => { statusHeard.delete(listener); }; },
      device: () => drawDevice ?? undefined,
      ground: () => ground,
      setTheme: (t, p) => compose.setTheme(t, p),
      capture,
      pick: pickPoint,
      configureMat: (mat) => setGrid({ ...grid, mat: { ...grid.mat, ...mat, ...(mat.gobo !== undefined ? { gobo: { ...grid.mat.gobo, ...mat.gobo } } : {}), ...(mat.ruler !== undefined ? { ruler: { ...grid.mat.ruler, ...mat.ruler } } : {}) } }),
      configureFadeIn: (fadeIn) => setGrid({ ...grid, fadeIn }),
      setPlate(name, bytes) { ground?.mat.setPlate(name, bytes); compose.wake("pin"); },
      setNoise(bytes) { ground?.mat.setNoise(bytes); compose.wake("pin"); },
      setGlyphs(bytes, meta) { ground?.mat.setGlyphs(bytes, meta); compose.wake("pin"); },
      pinMat(pin) {
        if (pin === null) { ambient.pin(null); compose.wake("pin"); return; }
        const still = (pin.wind ?? 0) <= 0;
        ambient.pin(still ? { ...(pin.time !== undefined ? { time: pin.time } : {}), ...(pin.goboTime !== undefined ? { goboTime: pin.goboTime } : {}), ...(pin.noise !== undefined ? { noise: pin.noise } : {}) } : null);
        if (pin.plate !== undefined || pin.opacity !== undefined) {
          setGrid({ ...grid, mat: { ...grid.mat, gobo: { ...grid.mat.gobo, ...(pin.plate !== undefined ? { plate: pin.plate } : {}), ...(pin.opacity !== undefined ? { opacity: pin.opacity } : {}) } } });
        }
        compose.wake("pin");
      },
      pinAsset(entity, asset) {
        // the kind's own asset rides the builder (`ctx.asset`) — the note's greeked lines; its committed raster lives in its writing since D2c
        builder.pin(entity, asset);
        compose.wake("pin");
      },
      pinFlux(entity, targets) { builder.pinFlux(entity, targets); compose.wake("pin"); },
      clearFlux() { builder.clearFlux(); compose.wake("pin"); },
      pinHold: (pin) => compose.pinBuild({ hold: pin }),
      hand: () => builder.hand(),
      setPortals: (on) => compose.pinBuild({ portals: on }),
      tuneLaw(kind, law) {
        if (faults.missing(kind)) return;   // nothing of a missing kind is called again (petition I24)
        for (const t of types) { const k = objectKindOf(t); if (k?.name === kind) k.tune?.(law); }
        ground?.root.kinds.get(kind)?.pass.setLaw?.(law);
        builder.invalidate();   // every record was made under the old law (D6)
        compose.wake("pin");
      },
      pinLodZoom: (zoom) => compose.pinBuild({ lodZoom: zoom }),
      freeze: (on) => compose.pinBuild({ freeze: on }),
      holdRedress: (on) => compose.pinBuild({ holdRedress: on }),
      navFace(entity, cam) {
        const c = cam ?? world.getResource(Camera) ?? { x: 0, y: 0, zoom: 1 };
        return builder.navFace(entity, { x: c.x, y: c.y, zoom: c.zoom });
      },
      insideViewOf: (e) => builder.insideViewOf(e),
      flightCameraAt(p) {
        const t = world.getResource(NavTransition);
        const vp = world.getResource(Viewport);
        if (t === undefined || !t.active || vp === undefined) return undefined;
        const c0 = { x: t.c0x, y: t.c0y, zoom: t.c0z };
        const c1 = { x: t.c1x, y: t.c1y, zoom: t.c1z };
        return p <= 0 ? c0 : p >= 1 ? c1 : flightCamera(c0, c1, p, vp.w, vp.h);
      },
      setAmbient(mode, idleMs) { ambient.configure({ mode, ...(idleMs !== undefined ? { idleMs } : {}) }); compose.wake("ambient"); },
      ambient: () => ambient,
      submits() {
        // armed by the first ask (D-K2.1): a window's count needs it armed before the window opens, which asking does
        if (drawDevice !== null && !disposed) { asked = true; instrument ??= instrumentSubmits(drawDevice); }
        return instrument;
      },
      profiler() {
        if (profiler === undefined && drawDevice !== null && !disposed) {
          const d = drawDevice;
          profiler = createGpuProfiler({
            device: d,
            // held while the profiler is armed; off again at its release unless the rigs' door asked for it
            submits: {
              hold: () => { holds += 1; instrument ??= instrumentSubmits(d); return instrument; },
              release: () => { holds -= 1; if (holds === 0 && !asked) { instrument?.detach(); instrument = undefined; } },
            },
            ledger: () => ledger,
          });
        }
        return profiler;
      },
      perf: () => ({ ...perf, kindTicks: { ...kindTicks }, boot: { ...boot } }),
      memory: () => budget.stats(),
      rasters: () => rasters.stats(),
      gpuMemory: () => ledger,
      records: () => {
        const out: Record<string, RecordStoreStats> = {};
        for (const k of objectKinds) { const s = ground?.pass(k.name)?.records?.(); if (s !== undefined) out[k.name] = s; }
        return out;
      },
      redraws: () => compose.redraws(),
      stats: () => compose.stats(),
      wakes: () => compose.wakes(),
      due: (now) => {
        const kinds: Record<string, number> = {};
        for (const [name, local] of locals) if (local.tick !== undefined) kinds[name] = dueOf(local, now);
        // a MISSING kind is a row whatever it declared (petition I24): no time — never due, nothing of it runs
        for (const f of faults.list()) kinds[f.kind] = KIND_MISSING;
        // the drivers with something to follow NOW (their `idle` asked — a rig's question, never the loop's)
        const busy: string[] = [];
        for (const [type, d] of drivers) if (d.idle?.() !== true) busy.push(type);
        // each host's pass and over pass that stands, by its name (petitions I63, I65): its own `due` — `Infinity` while it is made, or says none
        const hosts: Record<string, number> = {};
        const overs: Record<string, number> = {};
        for (const d of [...hostDoors]) { const at = hostDue(d, now); if (hostDoors.includes(d)) (d.kind === "over" ? overs : hosts)[d.name] = at; }
        return { at: deskDue(now), reflector: compose.due(now), drivers: following ? now : Number.POSITIVE_INFINITY, following: busy, woken: [...woken], kinds, hosts, overs, tray: ground?.trayIdleAt() ?? Number.POSITIVE_INFINITY, kept: ground?.keptIdleAt() ?? Number.POSITIVE_INFINITY, beneath: ground?.overIdleAt() ?? Number.POSITIVE_INFINITY, rasters: rasters.size > 0 ? now : Number.POSITIVE_INFINITY };
      },
      geometryOf: (e) => builder.geometryOf(e),
      fluxOf: (e) => builder.fluxOf(e),
      lastInputs: () => compose.lastInputs(),
      // a kind still moving on its own is one DUE now (K7a): the last tick's want goes stale once the loop sleeps on its drawn frame
      dirty: () => {
        if (compose.dirty() || woken.size > 0) return true;
        const now = performance.now();
        for (const local of locals.values()) if (local.tick !== undefined && dueOf(local, now) <= now) return true;
        return hostDoors.length > 0 && hostsDue(now) <= now;   // …and a host's pass or an over pass still moving (petitions I63, I65)
      },
      builder,
      local: (name) => locals.get(name),
      editor: () => editor,
      driver,
      selection: {
        anchor: () => anchorOf(),
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
      },
      desk: compose,
      tray: {
        open: () => openTray(world),
        close: () => closeTray(world),
        toggle: () => toggleTray(world),
        isOpen: () => trayOpen(world),
        scroll(px) {
          if (px !== undefined) scrollTray(world, px);
          const e = trayEntity(world);
          return e === undefined ? 0 : (world.get(e, Tray)?.scroll ?? 0);
        },
        state: () => ({
          ...compose.tray.state(), frame: compose.tray.frame(), laid: ground?.tray?.laid ?? null,
          // K5a: the specimens as the last frame drew them — each on screen, the scale its kind drew it at — its tags, its slots
          specimens: compose.traySpecimens().map((f) => ({ type: f.type, kind: f.kind, label: f.label, screen: f.screen, zoom: f.view.zoom, object: f.object })),
          tags: ground?.marks?.tagsLaid.length ?? 0,
          slots: ground?.traySlots?.size ?? 0,
          // K5b: what the tray carried last frame — the copy, a ghost growing or flying home — and the ghosts it drew for the desk
          carried: compose.trayCarried().map((f) => ({ type: f.type, phase: f.phase, ...(f.ghost !== undefined ? { ghost: f.ghost } : {}), screen: f.screen, zoom: f.view.zoom })),
          presented: [...compose.carry.presented()],
        }),
        pin(pin) { compose.tray.pin(pin); compose.wake("pin"); },
        category(id) {
          if (id !== undefined) setTrayCategory(world, id);
          return trayCategory(world);
        },
        categories: () => trayCategories(world),
        // petition I54: the set laid across the categories, and the types the board does not hang — the world's facts, core's ops
        only(types, opts) {
          if (types !== undefined) {
            const hold = opts?.hold;
            if (hold !== undefined && typeof hold !== "boolean") throw new Error(`[ice] tray.only: \`hold\` is ${JSON.stringify(hold) ?? String(hold)} — a boolean`);
            setTrayOnly(world, types, { hold: hold === true });
            // the host is TOLD the board's answer: the next frame publishes the anchor whatever moved — a set the frame hangs none of
            // is dropped by the next lay with nothing re-laid and nothing drawn, and a host's token waits on `subscribe` for it
            trayPublished = "";
            compose.wake("tray");
          }
          return trayOnly(world);
        },
        hide(types) {
          if (types !== undefined) setTrayHidden(world, types);
          return trayHidden(world);
        },
        clear(rects) {
          if (rects !== undefined) {
            compose.tray.clear(clearRectsOf(rects, board));
            compose.wake("tray");
          }
          return compose.tray.state().clear;
        },
        anchor: () => trayAnchorOf(),
        subscribe(listener) { trayListeners.add(listener); return () => { trayListeners.delete(listener); }; },
        focus: (to) => focusTray(world, to),
        lay(id, o = {}) {
          const ops = ctx.ops;
          if (ops === undefined) throw new Error("[ice] desk: tray.lay — the mount context has no engine ops (`createDeskHost` hands them: `LayerContext.ops`)");
          const space = o.space ?? "screen";
          if (space !== "screen" && space !== "world") throw new Error(`[ice] desk: tray.lay — space is "screen" or "world" (got ${String(space)})`);
          const vp = world.getResource(Viewport);
          const point = o.at ?? { x: (vp?.w ?? 0) / 2, y: (vp?.h ?? 0) / 2 };
          if (typeof point?.x !== "number" || typeof point.y !== "number" || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
            throw new Error(`[ice] desk: tray.lay — the point is ${JSON.stringify(point) ?? String(point)}: { x, y }, two finite numbers`);
          }
          const type = id ?? trayFocus(world);
          if (type === "") return undefined;
          const cam = world.getResource(Camera) ?? { x: 0, y: 0, zoom: 1 };
          return ops.layFromTray(type, space === "world" ? point : screenToWorld(point.x, point.y, cam));
        },
      },
      dispose() {
        disposed = true;
        endHosts("the desk was disposed");   // the hosts' passes (petition I63), before the ground they draw in
        stopWake?.();
        stopText?.();
        stopHand?.();
        namesLanded?.();
        listeners.clear();
        trayListeners.clear();
        statusHeard.clear();
        for (const d of [...drivers.values(), ...parked]) d.dispose?.();   // the calendar's disposes its DOM half (a missing kind's parked ones too)
        editor.dispose();
        for (const local of locals.values()) local.dispose?.();
        motionQuery?.removeEventListener("change", syncMotion);
        if (framePick !== undefined && framePick.current === pick) framePick.current = null;
        if (navGeometry !== undefined && navGeometry.current === navSource) navGeometry.current = null;
        if (heldPose !== undefined && heldPose.current === poseSource) heldPose.current = null;
        if (menuState !== undefined && menuState.current === menuSource) menuState.current = null;
        if (trayPose !== undefined && trayPose.current === traySource) trayPose.current = null;
        detachTransition?.();
        compose.dispose();
        builder.dispose();
        canvas.remove();
        ground?.dispose();
        ground = null;
        profiler?.dispose();
        instrument?.detach();   // the engine's device goes on without the layer's wrappers
        instrument = undefined;
        ledger?.detach();
        if (ownDevice !== null) { ownDevice.destroy(); ownDevice = null; }   // the layer's own device: destroyed last
      },
    };
  };
}
