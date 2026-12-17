// The DESK BUILDER — the world's objects as the ground's records (design-015 §4.4; D2a-world, D2b).
// B3a's frame builder re-aimed: one call per frame the reflector paints, every OBJECT Active in
// the current nav frame, in paint order, becomes the record its kind's pass draws — through the
// kind's own world half (kinds/world.ts): the builder hands each entity to its kind as an
// `ObjectContext` and takes back a geometry and a record; the geometry is kept per entity for the
// pick source (compose/pick.ts), so what is clicked is what was drawn (§4.5).
//
// FACTS vs FLUX (design-013 §3, design-015 §2.3). The facts are the world's, read and never
// written: `Position`/`Size` (ICE's top-left, converted to the centred rect every law reads —
// `rectOf`, the one place), the widget type's prop groups, `Selected`, `Grab` (THE lift signal),
// the sibling order, `Active`. They are CACHED per entity and refreshed from the change journal
// (`changed()` pulls it): an unchanged entity costs the world no read on a frame (the 09-23
// profile's lesson — never a whole-component read in the hot loop). The flux is here, per entity,
// outside the world: the prototype's springs (`SPRINGS` — the hold's lift, the hover's rise, the
// selection ring), advanced by the frame's dt and SNAPPED when settled (B7's trap: every spring
// snaps, or the desk never idles); and the DELETE GHOST — an entity the journal reports removed
// keeps its last rect, props and flux and fades over `ghostMs` in its last paint position, then is
// forgotten. No ECS machinery for any of it: a board at rest carries no per-entity state. An INSERT GHOST (core's tray adoption,
// K5b) is in a hand from birth: born lifted, its lift held until it lands; it leaves with no delete fade — promoted, its twin
// takes its place in the same flush and lands with its lift; flown home, it has shrunk to nothing — and while another presenter
// draws it (the tray's carry: its grow out of the lifted copy, its shrink home — `presented`) it is none of the root's rows.
//
// PAINT ORDER: `compareStackOrder` (the stratum first — D2a-core — then the sibling sequence), the
// `Grab` set LAST (S1's rule: a carried object paints over what it crosses; the ground draws strata
// in order whatever the list says, so a held sheet still lies under every thing). The hover comes
// from the local MOUSE pointer's `TouchesExact` edge — the exact hit, never the dead-band `Targets`
// (the B9 pairing) — compared per tick. Dirt is PULLED: a `coarse: false` collector over the facts
// above plus every object kind's props components and the tags; the sibling order's stamp; the
// hover target. The camera and the viewport are the reflector's to poll (`resourceStamp`).
//
// THE NESTED DESKS (D2b; MINIMAT.md §3–§5, the prototype's `deskInputs` line for line): a
// container drawn in a slot gets its INSIDE — its `ChildOf` children, their rects' bounds as the
// content, the view through the kind's `face` (`insideViewOfFace`: the flight's own numbers, so
// the far LOD and the live inside agree to the bit), the children as their kinds chip them — and,
// past the gate (`presence > 0`, depth < 4, the `PORTAL_CAP` largest faces first), a LIVE slot:
// the children built under the inside's camera, recursing. Inside members lie at REST (nothing
// inside is hovered, held or selected; a note put in lands flat, as the prototype's did). THE
// FLIGHT (design-006; `NavTransition`): the departed desk — the frame's `Retained` widgets in
// their sibling order — under `departedCameraOf`, an ENTER as one tree through the face (`at` =
// the container's index among the departed objects), an EXIT and a FROZEN flight as two whole
// slots, the opacities and the lamp HANDOVER `flightPresent`/`flightLights`, the dressing
// (`lodZoom`: the arriving desk for its landing, the departed for the cut). THE RE-DRESSING
// (`NavRedress`, a zoom-through's cut): 320 ms in log space, smoothstep, the lamp on the same
// ramp. THE CUT FRAME (D-D2b.7): while the flight holds at p = 0 no spring advances — the
// departed desk IS its pre-cut frame to the bit (B7 extended to the flux). And THE SEAM
// (`navFace`, design-015 §9): a container's face AS DRAWN this frame — at rest when it is not in
// the frame — with the inside's arrival, embedding, camera, presence and cover test, for core's nav.
//
// The builder is pure with respect to the GPU: it makes records; the reflector hands them to
// `Ground.render`. PAN IS O(1) in the world: nothing here is stored per object in the ECS.

import {
  Active,
  BoardRoot,
  ChildOf,
  Container,
  compareStackOrder,
  createSiblingOrderIndex,
  currentNavFrame,
  DEFAULT_STRATUM_BAND,
  defineQuery,
  departedCameraOf,
  Grab,
  Held,
  HeldTool,
  InsertGhost,
  HeldView,
  heldEntity,
  LocalPointer,
  Locked,
  type MarqueeBuffer,
  type NavFace,
  NavRedress,
  NavTransition,
  NO_ENTITY,
  Pointer,
  Position,
  PrefabId,
  Resizable,
  Retained,
  Selected,
  Size,
  type StackOrderReader,
  Stratum,
  TouchesExact,
  Viewport,
  WidgetEquipped,
  widgetTypeFor,
  type Component,
  type Entity,
  type Tag,
  type WidgetType,
  type World,
} from "@ice/core";
import type { KindFaults } from "../faults";
import type { HeldFrameInputs, OutgoingInputs, PortalInputs, SlotObject } from "../ground";
import { carryOf, HELD_USER_REST, heldCamera, heldFocus, heldFrame, heldPose, HOLD, type HoldReserves, homePose, naturalCap, progressOf, readingTarget } from "../hold/pose";
import { FLUX_REST, type InsideContext, type KindLocal, numberProp, type ObjectContext, type ObjectFlux, type ObjectKind, type ObjectRect, rectFrame, rectOf, type RungContext } from "../kinds/world";
import { MISSING_OBJECT } from "../missing/object";
import type { MarkFrame, MarksInput } from "../marks/layout";
import { createMarksCollector, type MarkRow, type SelectionAnchor } from "./marks";
import type { GridConfig } from "../mat/grid";
import type { MatFrame, SlotLight } from "../mat/layout";
import { type ChildShape, finishOf, flightLights, flightPresent, insidePresent, type InsideView, insideViewOfFace } from "../kit/inside";
import { boundsOf, type CameraState, FIT, type Rect, solveFlightStart } from "../nav/flight";
import { clipOf, faceCovers, PORTAL_CAP, PORTAL_GATE, type Presentation } from "../nav/portal";
import { type Lamp, lampOf } from "../mat/lamp";
import { objectKindOf } from "../object";
import { type ObjectSprings, SPRINGS, settled, spring } from "../kit/springs";
import type { GroundTheme } from "../theme";

/** The view a frame is built for: CSS px and the dpr the canvas is at. */
export interface BuildViewport { readonly width: number; readonly height: number; readonly dpr: number }

export interface DeskBuilderOptions {
  /**
   * The OBJECT widget types this desk may hold: their prop groups join the change journal and
   * their kinds' `reach` the pick pad. An object of a type not listed still draws (its kind is found
   * off the widget type) but its props are refreshed only on a Position/Size/tag change — unless the
   * boundary is on (`faults`, the layer's): then its kind must be one the listed types name, the set
   * the desk was MOUNTED with and its ground compiled (petition I25), or it wears the missing face.
   */
  readonly objects: readonly WidgetType[];
  /** The objects' springs (springs.ts `SPRINGS`). */
  readonly springs?: ObjectSprings;
  /** A deleted object's fade, ms (the prototype's 0.22 s). */
  readonly ghostMs?: number;
  /** The cull margin past the view, CSS px (the prototype's 200). */
  readonly marginPx?: number;
  /** The re-dressing after a zoom-through cut, ms (PORTAL.md §9's 320). */
  readonly redressMs?: number;
  /**
   * The kinds' own state on this desk by kind name (kinds/world.ts `KindLocal` — the note's writing,
   * D2c): threaded into every context of the kind as `ctx.local`, and told when an entity is FORGOTTEN
   * (its ghost faded, it left the frame, it died unseen) so what it held — a raster's rect — goes back.
   */
  readonly locals?: ReadonlyMap<string, KindLocal>;
  /** The interaction stack's marquee preview (out of the ECS — design-003 §5.7): the vellum the marks draw (D4a). */
  readonly marquee?: () => MarqueeBuffer | undefined;
  /**
   * The engine's spatial index (design-015 §2.5; D6): the cull's broad phase — the frame's objects within the view, its margin and the
   * kinds' reach, asked with a hysteresis band so a pan asks it again only when the view leaves the last answer. Absent (a test, a bare
   * host), every member is tested.
   */
  readonly spatial?: SpatialSource;
  /** The hand's reserves (petition I20 — `deskLayer({ hold })`): where the reading fit keeps clear of the host's chrome; `HOLD`'s by default. */
  readonly hold?: HoldReserves;
  /**
   * THE KIND BOUNDARY (petition I24, faults.ts): every call into a kind's world half — `resolve`, `record` (and what a remake asks with
   * them: `face`, `frame`, `rung`, its desk state's `landed`), `chip`, `hit`, the hand's, a ghost's, `lifted` and `veils` — is caught at the
   * kind: the throw is a strike, the object it was made for is left out of this frame (its record reset, made afresh next time), and
   * the frame goes on. A MISSING kind's objects — and an object whose type has no kind — are drawn by the missing face
   * (`MISSING_OBJECT`) under their kind's name; nothing of a missing kind is called again. Absent (a unit, a bare host): as before — a
   * throw is the caller's, and an object whose type has no kind is not drawn.
   */
  readonly faults?: KindFaults;
}

/**
 * What the builder asks of the spatial index: the entries whose rects meet a world AABB (kernel's `SpatialIndex.search`), and how
 * many it holds — core clears it at a nav cut and refills it on the NEXT tick's `spatialSync` (design-004 §7), so a build in which it
 * holds fewer entries than the frame has members culls linearly and asks again next build.
 */
export interface SpatialSource {
  search(bounds: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }): readonly { readonly id: Entity }[];
  readonly size?: number;
}

/**
 * The builder's PER-ENTITY WORK in a build — the O(1)-pan witness (design-015 §2.5, §11.4: "no per-entity work — a counter
 * proves it"; D6). A camera move over a settled desk must leave every count at 0 but the cull's `visited`, which is the
 * spatial index's answer, never the desk's population.
 */
export interface BuildWork {
  /** Entities the membership query yielded (the frame's objects walked). */
  readonly queried: number;
  /** Members the cull walked, every slot. */
  readonly visited: number;
  /** Members sorted into paint order (0 = the last order stood). */
  readonly sorted: number;
  /** A kind's `resolve` — every slot's rows, the chips, the ghosts, the hand and its riders. */
  readonly resolved: number;
  /** A kind's `record`. */
  readonly recorded: number;
  /** Records REUSED from the last build — nothing about them changed (D6). */
  readonly reused: number;
  /** A kind's `rung` read (K6b): of each drawn object of a kind with one, on a frame its slot's zoom or the dpr moved — a remake only when it moved. */
  readonly rungs: number;
  /**
   * Why records were remade (K6b, a rig's witness — the zoom's): the object had none (it came on screen), its RUNG moved, a `rezoom`
   * kind's zoom moved, its kind's own state was restless (a board's density raised). Counted per cause: one remake may count twice.
   */
  readonly fresh: number;
  readonly rerung: number;
  readonly rezoomed: number;
  readonly restless: number;
  /** Chips a container's face could not draw (K8a): the child's chip named no finish of the container's `faceLaw` — left out, never redressed. */
  readonly unchipped: number;
}
type MutableWork = { -readonly [K in keyof BuildWork]: number };
const ZERO_WORK: BuildWork = { queried: 0, visited: 0, sorted: 0, resolved: 0, recorded: 0, reused: 0, rungs: 0, fresh: 0, rerung: 0, rezoomed: 0, restless: 0, unchipped: 0 };

export interface DeskBuilderStats {
  /** Objects Active in the frame this build saw. */
  readonly active: number;
  /** Objects drawn in the root slot — within the view and its margin, plus the ghosts. */
  readonly objects: number;
  /** Objects off screen this build (the root slot). */
  readonly culled: number;
  /** Deleted objects still fading. */
  readonly ghosts: number;
  /** Live insides built this frame, every depth (the departed desk's included). */
  readonly portals: number;
  /** True after a build while any spring or ghost is still moving, or a re-dressing ramp runs. */
  readonly live: boolean;
  /** This build's per-entity work (D6). */
  readonly work: BuildWork;
  /** The work of every build since the builder was made — a rig diffs two readings. */
  readonly totals: BuildWork;
  /** Under `verify(true)`: reused records that a fresh resolve would NOT have made — the persistent path's own witness; 0 or a bug. */
  readonly mismatches: number;
}

/** What can dirty the builder: a journaled world write, a despawn, a document reset, the sibling order, the hover target, the marks' own facts (the snap's chrome, the vellum, a drag meeting tape, the gestures — D4a). */
export type DeskWakeReason = "world" | "removed" | "reset" | "order" | "hover" | "marks";
const WAKE_REASONS: readonly DeskWakeReason[] = ["world", "removed", "reset", "order", "hover", "marks"];

/** The springs a host may pin: each present key holds that spring at the value. */
export type FluxPin = Partial<Pick<ObjectFlux, "lift" | "hover">>;

/** What a build may be told beyond the camera (a harness's pins, the reflector's clocks). */
export interface BuildOptions {
  /** The frame's clock, ms (`FrameInfo.now`) — the re-dressing ramp's. */
  readonly now?: number;
  /** The mat's clocks and tilt for every slot this frame (the reflector's ambient frame). */
  readonly mat?: MatFrame;
  /** Live insides on (the default). Off, every face draws its far LOD alone (the oracle's `portals: false`). */
  readonly portals?: boolean;
  /** A pinned root dressing (the oracle's `lodZoom`). */
  readonly lodZoom?: number;
  /** Hold every spring and ghost where it is — a still of a moving frame (a rig's flight pin). */
  readonly freeze?: boolean;
  /** Hold the re-dressing ramp at its start (the prototype harness's `redressPinned`). */
  readonly holdRedress?: boolean;
  /** THE HAND PINNED (D4b — a still of the opening): the carry amount held at `e`, the kind's open motion snapped to `open` (default: open past 42 %). */
  readonly hold?: HoldPin;
  /** The kinds whose own state moved this tick (their `local.tick` wanted a frame — a print gliding, ink drying): their records are remade (D6). */
  readonly restless?: ReadonlySet<string>;
  /** Objects another presenter draws this frame (K5b — the tray's carry: an insert ghost growing out of the lifted copy, or shrinking home): none of the root's rows, no marks, their springs still run. */
  readonly presented?: ReadonlySet<Entity>;
}

export interface HoldPin { readonly e: number; readonly open?: boolean }

/**
 * The object IN HAND as the last build made it (design-015 §8; D4b): the entity, whether the pickup has settled and whether
 * it is flying home (the fact already gone), the frame the pose seam publishes (core's `HeldScreenFrame`, CSS px), what the
 * ground draws (`GroundFrameInputs.held` less its `stamp` — the reflector adds the camera's and the viewport's stamps), and the
 * desk's own change count `deskSeq` — everything the desk copy depends on, never the held object's own facts.
 */
export interface HeldBuild {
  readonly entity: Entity;
  /** The carry amount this frame, 0 on the desk … 1 in hand (also `inputs.e` — here for the witnesses). */
  readonly e: number;
  readonly settled: boolean;
  readonly landing: boolean;
  readonly frame: { readonly cx: number; readonly cy: number; readonly hx: number; readonly hy: number; readonly s: number; readonly settled: boolean };
  readonly inputs: Omit<HeldFrameInputs, "stamp">;
  readonly deskSeq: number;
}

export interface BuiltDesk {
  /** The root slot's objects in paint order — what `SlotInputs.objects` takes. */
  readonly objects: readonly SlotObject[];
  /** The root slot's live insides (MINIMAT.md §3). */
  readonly portals: readonly PortalInputs[];
  /** The current frame's grid: the root's, or the entered mini mat's inside grid. */
  readonly grid: GridConfig;
  /** The root's dressing: a flight's landing, a re-dressing's ramp, a pin — absent = its own zoom. */
  readonly lodZoom?: number;
  /** The root's presentation while a flight is on. */
  readonly present?: Presentation;
  /** The root's lamp while it is handed over (a flight, a re-dressing after a cut in). */
  readonly light?: SlotLight;
  /** The departed desk while a flight is on. */
  readonly outgoing?: OutgoingInputs;
  /** The desk's chrome this frame (stratum 5 — `GroundFrameInputs.marks`, D4a): the root slot's, the current frame's desk. */
  readonly marks: MarksInput;
  /** The object in hand, or flying home (D4b): out of `objects` and of the marks, drawn as a slot of its own over the desk out of focus. */
  readonly held?: HeldBuild;
  readonly stats: DeskBuilderStats;
}

export interface DeskBuilder {
  /**
   * Advance every on-screen object's springs by `dt` SECONDS and build this frame's records under
   * `cam` and `vp`: `theme` and `grid` are the root's; `looks` is each kind's `theme()` result by
   * kind name (the reflector keeps them per theme); `opts` the clocks and a harness's pins.
   */
  build(cam: CameraState, vp: BuildViewport, dt: number, theme: GroundTheme, grid: GridConfig, looks: ReadonlyMap<string, unknown>, opts?: BuildOptions): BuiltDesk;
  /** True while a spring, a ghost or a re-dressing ramp still moves after the last build — the reflector paints again. */
  live(): boolean;
  /**
   * PULL the world's dirt: did any fact a build reads change since the last pull — an object's
   * position, size or props, its Grab, its selection, the Active set, a despawn, a document reset,
   * the sibling order, the hover target? Call it every tick (it drains the journal); `wakes()` names
   * what changed.
   */
  changed(): boolean;
  /** How many times each fact has dirtied the builder since creation. */
  wakes(): Readonly<Record<DeskWakeReason, number>>;
  /** The last build's geometry for an entity — the pick source's mirror; `undefined` = not drawn (unseen, culled, gone). */
  geometryOf(e: Entity): unknown | undefined;
  /**
   * An object's silhouette as the marks go around it (petition I63 — what a host's pass is told, `HostFrame.frameOf`): its kind's
   * `frame` on the geometry last resolved in the ROOT slot, else its rect — WORLD units, kept with its record (a culled object keeps
   * its last); `undefined` for one this desk never resolved there, one whose resolve threw, and one gone.
   */
  markFrameOf(e: Entity): MarkFrame | undefined;
  /** The kind an entity draws by, once the builder has met it. */
  kindOf(e: Entity): ObjectKind | undefined;
  /** The last build's flux for an entity (the rig's witness). */
  fluxOf(e: Entity): ObjectFlux | undefined;
  /** The last build's view of a container's inside — its camera, presence and clip under the slot it was drawn in (a rig's witness). */
  insideViewOf(e: Entity): InsideView | undefined;
  /**
   * THE SEAM's answer (design-015 §9): the container's face under the host camera `cam` — AS DRAWN
   * when it was built in the current frame this frame, at REST otherwise (the frame's own container,
   * an exit's) — with the inside's arrival, embedding, camera, presence and cover test. `undefined`:
   * not a container kind, or a face with no area.
   */
  navFace(container: Entity, cam: CameraState): NavFace | undefined;
  /**
   * A per-entity asset the host pins — a committed raster, a note's greeked writing (`ObjectContext.asset`);
   * `undefined` unpins. Kept BY ENTITY, met or not: a pin made in the same task as the spawn (the parity
   * scene's ink, before the entity's facts are readable) waits for the first build. Dirties the builder.
   */
  pin(e: Entity, asset: unknown): void;
  /**
   * Pin an object's springs for a STILL (a parity scene's `held` = `{ lift: 1 }` — never a `Grab`,
   * which would also carry it to the top of the paint order): each pinned spring SITS at its
   * target, snapped, whatever the facts say; the unpinned ones keep following them. `undefined`
   * unpins. Dirties the builder. Flux, never a world fact.
   */
  pinFlux(e: Entity, targets: FluxPin | undefined): void;
  /** Every flux pin lifted. */
  clearFlux(): void;
  /**
   * TRY ON (petition I68): draw `entities` as if their props read `props` — those names alone, over the world's own facts, until the next
   * call; `undefined` (or no entity) takes it off. Flux, never a world fact: nothing is written, no peer sees it, no act or menu reads it.
   * A name its type does not declare, and a value of another kind than the prop's own, is passed over. Dirties the builder.
   */
  tryOn(entities: readonly Entity[], props: Readonly<Record<string, unknown>> | undefined): void;
  /** The widest `reach` among the desk's kinds, world units — the pick source's pad. */
  reach(): number;
  /** The selection menu's anchor as of the last build: the marks' box around the selection on screen, whether a gesture is on (D4a). */
  anchor(): SelectionAnchor;
  /**
   * A drag a host refused on `e` outside core's move — a print's own carry (D3w): a taped object gives, as a core drag that
   * meets the tape makes it give (D4a). The next `changed()` reports it.
   */
  meetTape(e: Entity): void;
  /** The object in hand as of the last build (D4b) — what the pose seam answers from; undefined = nothing held or flying home. */
  hand(): HeldBuild | undefined;
  /**
   * A point of the held object's own frame (core's `HeldPointer`: its open extent's units, centred) as a DESK point, through the
   * pose the last build drew (the frame on screen, then the held slot's camera) — undefined unless `e` is in hand (D3t-a).
   */
  heldToWorld(e: Entity, x: number, y: number): readonly [number, number] | undefined;
  /**
   * A DESK point into the held slot's world for the object in hand or FLYING HOME (D7 #11): the pose the last build drew, through
   * the desk camera of that build. The pick asks the kind's mirror there — the held geometry is resolved under the held slot's own
   * camera, so a desk point tested against it raw picked nothing where the object is drawn. Undefined unless `e` is the hand's.
   */
  heldPoint(e: Entity, wx: number, wy: number): readonly [number, number] | undefined;
  /** The held kind's part under such a point — its `hit` on the geometry it was drawn with in hand; null over nothing (the pose seam's `part`, D3t-a). */
  heldPart(e: Entity, x: number, y: number): string | null;
  /**
   * What is under a world point of `e` as the last build drew it (the pick source's mirror, design-015 §4.5): its kind's `hit` on that
   * geometry — or, drawn as the MISSING face (petition I24), its box. `null`: a miss (a kind whose `hit` throws takes a strike and misses
   * — the pick goes on to the next object down); `undefined`: not drawn (unseen, culled, its kind gone missing since).
   */
  hitAt(e: Entity, wx: number, wy: number): string | null | undefined;
  /** The objects the last build painted LIFTED by their kind's own state (D3t-a — a print carried or in the air): above their siblings, asked first by the pick. */
  lifted(): readonly Entity[];
  /** An entity a kind's state veiled in the last build (D3t-c — a note gone with its month): not drawn, never picked. */
  veiled(e: Entity): boolean;
  /** The last build's paint rank of `e` in the ROOT slot (D6 — a kind's residency asks it); undefined = not drawn there. */
  rankOf(e: Entity): number | undefined;
  /** Was `e` drawn in the last build — its record made or reused in ANY slot, the root's, an inside's, the hand's (K6b: the raster queue lets go of an ask whose object is not)? */
  shows(e: Entity): boolean;
  /** `e`'s record remade at the next build, and the desk woken (K6b — a raster LANDED on it: its record says where its ink is). */
  remake(e: Entity): void;
  /** Every record remade at the next build (a kind's law changed under them — `tuneLaw`). */
  invalidate(): void;
  /** Check every reused record against a fresh resolve each build (`stats().mismatches`) — a rig's witness, dear per frame. */
  verify(on: boolean): void;
  stats(): DeskBuilderStats;
  dispose(): void;
}

interface ObjectState {
  /** Its kind — `MISSING_OBJECT` when its type has none (petition I24). */
  readonly kind: ObjectKind;
  /** Its widget type; undefined when no catalog on this desk holds its type (it is the missing face's). */
  readonly widget: WidgetType | undefined;
  /** Its geometry and record were made by the MISSING FACE (petition I24): its kind is missing, or it has none. */
  face: boolean;
  /** The cached facts — refreshed on the journal's word, never per frame. */
  rect: ObjectRect;
  props: Record<string, unknown>;
  selected: boolean;
  grabbed: boolean;
  /** Taped down (`Locked`) and resizable (`Resizable`) — what the marks read (D4a). */
  locked: boolean;
  resizable: boolean;
  band: number;
  dirty: boolean;
  /** The springs: value and velocity (the ring's is gone — D6; the kinds are handed ring 0 since D4a). */
  lift: number;
  liftV: number;
  hover: number;
  hoverV: number;
  /** The last build's geometry and record; null when not drawn (culled, unseen). */
  geometry: unknown | null;
  record: unknown | null;
  /** The last build's view of its inside (a container), null when none. */
  inside: InsideView | null;
  /** Where it was drawn last: the current frame's root slot, a live inside, the departed desk. */
  slot: "root" | "inside" | "departed";
  /** The object painted right after it in the last build — where a ghost of it keeps its place (the indices shift when it leaves; a neighbour does not). */
  next: Entity | undefined;
  /** The build that last saw it in the frame. */
  seen: number;
  /** PERSISTENT RECORDS (design-015 §4.3; D6): its rank in the frame's paint order (−1 = not a member), its membership and its tier as last read. */
  rank: number;
  active: boolean;
  lifted: boolean;
  /** The record must be remade: its facts were refreshed, a child or its container changed, an asset or a flux pin moved, a law changed. */
  stale: boolean;
  /**
   * What the record was made with beyond the facts: the tape's give, the container's content bounds, and — a `rezoom` kind — its
   * SLOT's zoom (an inside's is its host's face's, not the root camera's); a `rung` kind's (K6b): the rung it was made at, and the
   * zoom that rung was last read at.
   */
  give: number;
  content: Rect | null;
  zoom: number;
  rung: number;
  /** Its kind's word on what has landed on it, as its record was last made (`KindLocal.landed`; D7). */
  landed: number;
  /** An insert ghost (K5b): in a hand from birth — lifted until it lands — and gone without a delete fade. */
  readonly insert: boolean;
  /** The marks' row for the record as made (the root slot). */
  markRow: MarkRow | null;
}

interface Ghost {
  readonly kind: ObjectKind;
  readonly rect: ObjectRect;
  readonly props: Readonly<Record<string, unknown>>;
  readonly flux: ObjectFlux;
  readonly band: number;
  /** The object it was painted just before; absent = it was its band's last. */
  readonly next: Entity | undefined;
  readonly asset: unknown;
  /** The fade's progress, 0 … 1 gone. */
  del: number;
}

interface Row {
  readonly entity: Entity | undefined;
  readonly kind: string;
  readonly record: unknown;
  readonly band: number;
  /** A ghost's row: the entity it fades for (its record's key is that entity negated — D6). */
  readonly ghostOf?: Entity;
}

/** One slot's build: its rows in paint order, its live insides, its containers' geometry by entity. */
interface SlotBuild {
  readonly rows: Row[];
  readonly portals: PortalInputs[];
  readonly culled: number;
}

const EMPTY_STATS: DeskBuilderStats = { active: 0, objects: 0, culled: 0, ghosts: 0, portals: 0, live: false, work: ZERO_WORK, totals: ZERO_WORK, mismatches: 0 };
const GHOST_MS = 220;
const MARGIN_PX = 200;
const REDRESS_MS = 320;
/** The host belt: a live inside's insides show live to this depth (the prototype's `depth < 4`). */
const PORTAL_DEPTH = 4;

// An object: a widget (PrefabId, Position, Size) Active in the current nav frame — the same membership the cull and the pick use.
const membersQ = defineQuery([Position, Size, PrefabId, Active]);
// The departed frame's widgets while a flight is on (nav-flight.ts `retainDeparted`).
const retainedQ = defineQuery([Position, Size, PrefabId, Retained]);
// The local pointers; the MOUSE one's exact hit is the hover.
const localPointersQ = defineQuery([Pointer, LocalPointer]);

/** The prop groups of the object types, deduplicated — what joins the journal. */
function propComponents(objects: readonly WidgetType[]): Component[] {
  const out = new Set<Component>();
  for (const w of objects) for (const g of w.groups) out.add(g.component);
  return [...out];
}

/** One spring's frame: pinned = it sits at its target (a still); else advanced by `dt` and SNAPPED when settled. Returns [x, v, still moving]. */
function advance(x: number, v: number, target: number, hz: number, damp: number, dt: number, pinned: boolean): [number, number, boolean] {
  if (pinned) return [target, 0, false];
  const [nx, nv] = spring(x, v, target, hz, damp, dt);
  return settled(nx, nv, target) ? [target, 0, false] : [nx, nv, true];
}

/** Smooth at both ends; exactly 0 at or below `a` and 1 at or above `b`. */
const smoothstep = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Two records the same, value for value (D6's `verify`): plain objects and arrays by their entries, typed arrays by their elements,
 * numbers with NaN equal to NaN, anything else — a picture's texture, a class instance — by identity.
 */
export function sameRecord(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Number.isNaN(a) && Number.isNaN(b);
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || a.constructor !== b.constructor) return false;
    const x = a as unknown as ArrayLike<number>;
    const y = b as unknown as ArrayLike<number>;
    if (x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i] && !(Number.isNaN(x[i]) && Number.isNaN(y[i]))) return false;
    return true;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameRecord(a[i], b[i])) return false;
    return true;
  }
  const pa = Object.getPrototypeOf(a);
  if (pa !== Object.prototype && pa !== null) return false;   // a class instance: identity alone
  if (Object.getPrototypeOf(b) !== pa) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.hasOwn(b, k) || !sameRecord((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  return true;
}
/** `from` → `to` in log space at `u` (PORTAL.md §9: the re-dressing eases the dressing's ZOOM, so it looks like a zoom). */
const lodEase = (from: number, to: number, u: number): number => (u >= 1 ? to : u <= 0 ? from : Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * u));

export function createDeskBuilder(world: World, opts: DeskBuilderOptions): DeskBuilder {
  const S = opts.springs ?? SPRINGS;
  /** The one context every `rung` read is handed (K6b): filled afresh before each read, never kept by a kind. */
  const rungCtx: { -readonly [K in keyof RungContext]: RungContext[K] } = { entity: NO_ENTITY, rect: { cx: 0, cy: 0, w: 0, h: 0 }, props: {}, zoom: 1, dpr: 1, local: undefined, px: 0 };
  const locals = opts.locals;
  const faults = opts.faults;
  /**
   * The entity is gone from this desk for good: its kind's own state lets go of it (D2c) — inside the kind boundary (M24 LT3): a `forget`
   * that throws is a strike against the kind, and the desk lets go of the rest.
   */
  const forget = (kind: ObjectKind, e: Entity): void => {
    const local = locals?.get(kind.name);
    if (local?.forget === undefined) return;
    if (faults === undefined) { local.forget(e); return; }
    try { local.forget(e); } catch (err) { faults.strike(kind.name, "forget", err, e); }
  };
  /**
   * What DRAWS an object of `kind` (petition I24): the kind — or, the kind missing (refused at create, quarantined) or none at all, the
   * missing face. One size test while nothing is missing.
   */
  const drawerOf = (kind: ObjectKind): ObjectKind => (kind === MISSING_OBJECT || faults?.missing(kind.name) === true ? MISSING_OBJECT : kind);
  /**
   * A throw out of `kind`'s world half (petition I24): under the boundary, a strike — the caller leaves the object out of this frame;
   * without one, the caller's, as before.
   */
  const fault = (kind: ObjectKind, call: string, err: unknown, e?: Entity): void => {
    if (faults === undefined) throw err;
    faults.strike(kind.name, call, err, e);
  };
  /** The types met with no kind on this desk, said once each (petition I24 — their objects wear the missing face). */
  const kindless = new Set<string>();
  /**
   * THE KIND SET (petition I25): the kinds this desk was MOUNTED with — its `objects`' kinds, by name, what the ground compiled at the
   * mount — and the types met whose kind is none of them (registered after the mount), said once each.
   */
  const mounted = new Set<string>();
  for (const w of opts.objects) { const k = objectKindOf(w); if (k !== undefined) mounted.add(k.name); }
  const unmounted = new Set<string>();
  /** The kinds whose desk state veils (D3t-c), and their names beside them — refilled at each build, never reallocated. */
  const veilers: KindLocal[] = [];
  const veilerNames: string[] = [];
  /** Does `st`'s kind's desk state draw `e` LIFTED (D3t-a)? A missing kind's state is gone (no word); one that throws takes a strike and says no (petition I24). */
  const liftedBy = (st: ObjectState, e: Entity): boolean => {
    const local = locals?.get(st.kind.name);
    if (local?.lifted === undefined) return false;
    try { return local.lifted(e) === true; } catch (err) { fault(st.kind, "lifted", err, e); return false; }
  };
  const ghostS = (opts.ghostMs ?? GHOST_MS) / 1000;
  const marginPx = opts.marginPx ?? MARGIN_PX;
  const redressMs = opts.redressMs ?? REDRESS_MS;
  const reserves = opts.hold ?? HOLD;
  const order = createSiblingOrderIndex(world);
  const states = new Map<Entity, ObjectState>();
  const ghosts = new Map<Entity, Ghost>();
  const pins = new Map<Entity, FluxPin>();
  /** The hosts' pinned assets by entity (a committed raster) — outside the state, so a pin outlives a state the builder has not made yet. */
  const assets = new Map<Entity, unknown>();
  /** What the objects are tried on in (petition I68): by entity, the props drawn over its own — outside the state, as the assets are. */
  const tried = new Map<Entity, Readonly<Record<string, unknown>>>();
  /** Each parent's children in sibling order, cached against the parent's order stamp (strata's per-parent `orderStamp`). */
  const kids = new Map<Entity, { stamp: number; list: Entity[] }>();
  const wakes = Object.fromEntries(WAKE_REASONS.map((r) => [r, 0])) as Record<DeskWakeReason, number>;
  let stats: DeskBuilderStats = EMPTY_STATS;
  /** This build's work and every build's (D6) — counted at the call sites, snapshotted into `stats`. */
  const work: MutableWork = { ...ZERO_WORK };
  const totals: MutableWork = { ...ZERO_WORK };
  /**
   * PERSISTENT RECORDS (design-015 §4.3; D6). The frame's paint-ordered `list` stands until the membership or the order moves
   * (`listDirty`: a spawn, a despawn, an Active flip, a reset; `orderDirty`: the sibling order, a stratum, a Grab, a kind lifting
   * an object); the cull's `candidates` — the spatial index's answer inside `queryRect`, in rank order — stand until the view leaves
   * the rect or the world moves (`worldGen`); a row's record stands until its facts, its flux, its children, its look or its zoom
   * rung move. `remakeAll` for a build: the theme, the grid, the looks or the frame changed, or a law was tuned (`invalidate`).
   */
  let listDirty = true;
  let orderDirty = false;
  /** The states the journal marked since the last build — re-read at the build's start, before the list is decided. */
  const dirtyStates = new Set<Entity>();
  let list: Entity[] = [];
  let candidates: Entity[] | null = null;
  let queryRect: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  let worldGen = 0;
  let candGen = -1;
  let invalidated = true;
  let lastDpr = Number.NaN;
  let verifying = false;
  let mismatches = 0;
  let disposed = false;
  let seq = 0;
  const spatial = opts.spatial;
  /** A wake the world does not carry (a pin): `changed()` reports it once. */
  let woke = false;
  let lastHover: Entity | undefined;
  let mouse: Entity | undefined;
  /** The widest reach: the listed types' kinds, and any kind met since. */
  let reach = 0;
  /** The re-dressing ramp: the epoch seen and the clock it started at. */
  let redressEpoch = 0;
  let redressStart = 0;
  /** The nav frame of the last build: a change drops the ghosts (they belong to the desk they died in). */
  let lastFrame: Entity | undefined;
  /** The last build's root grid, looks and theme — what a container resolves at REST with when the seam asks between builds. */
  let lastGrid: GridConfig | undefined;
  let lastLooks: ReadonlyMap<string, unknown> | undefined;
  let lastTheme: GroundTheme | undefined;
  const kindsSeen = new Set<ObjectKind>();
  const meet = (kind: ObjectKind): void => {
    if (kindsSeen.has(kind)) return;
    kindsSeen.add(kind);
    if (kind.reach > reach) reach = kind.reach;
  };
  for (const w of opts.objects) { const k = objectKindOf(w); if (k !== undefined) meet(k); }
  // The journal of every fact a build reads — value writes, adds, removals and despawns of the components, membership flips
  // of the tags. `coarse: false`: every writer of these goes through the store (core's attestation, the ground's precedent).
  const readsC: Component[] = [];
  const readsT: Tag[] = [];
  for (const k of kindsSeen) { readsC.push(...(k.reads?.components ?? [])); readsT.push(...(k.reads?.tags ?? [])); }
  const marks = createMarksCollector(world, opts.marquee !== undefined ? { marquee: opts.marquee } : {});
  const collector = world.changes.collect({
    components: [Position, Size, PrefabId, Grab, HeldView, HeldTool, ...propComponents(opts.objects), ...readsC],
    tags: [Selected, Active, Container, Locked, WidgetEquipped, Retained, Held, ...readsT],
    coarse: false,
  });
  /**
   * THE HAND (design-015 §8; D4b): the one object in hand or flying home — its clock (`p` over 560 ms up, 440 ms home after a
   * 140 ms close lead), its carry `e` (the island ease of `p`; home from `e0` where the put-down caught it), and the kind's
   * openness as of the last build (the flight home starts once it is under 0.35, the landing once under 0.02). Flux — the FACT
   * is core's `Held`; this outlives it by the flight home.
   */
  let hand: { entity: Entity; dir: 1 | -1; p: number; e: number; e0: number; closeT: number; openness: number } | null = null;
  let lastHand: HeldBuild | undefined;
  /** The desk camera of the last build — what `heldPoint` maps a desk point to the screen through (D7 #11). */
  let lastCam: CameraState | undefined;
  /** What the last build painted lifted by its kind's own word (D3t-a) — the pick asks these first. */
  let liftedList: readonly Entity[] = [];
  /** What the kinds' states veiled in the last build (D3t-c) — the pick answers `outside` for them. */
  let veiledList: ReadonlySet<Entity> = new Set();
  /**
   * The held object's own frame → the screen (the frame the pose seam published) → the desk (the held slot's camera): the pose
   * the last build DREW, as core mapped the pointer through it (D3t-a). Undefined unless `e` is in hand.
   */
  const heldToWorld = (e: Entity, x: number, y: number): readonly [number, number] | undefined => {
    const h = lastHand;
    if (h === undefined || h.entity !== e || h.landing) return undefined;
    const v = h.inputs.view;
    return [v.camX + (h.frame.cx + x * h.frame.s) / v.zoom, v.camY + (h.frame.cy + y * h.frame.s) / v.zoom];
  };
  /** A desk point → the screen (the last build's desk camera) → the held slot's world (its view): where the hand's object is DRAWN, held or flying home. */
  const heldPoint = (e: Entity, wx: number, wy: number): readonly [number, number] | undefined => {
    const h = lastHand;
    const cam = lastCam;
    if (h === undefined || h.entity !== e || cam === undefined) return undefined;
    const v = h.inputs.view;
    return [v.camX + ((wx - cam.x) * cam.zoom) / v.zoom, v.camY + ((wy - cam.y) * cam.zoom) / v.zoom];
  };
  /** The desk's change count — everything the blurred copy behind the hand depends on; a change to the held object alone never bumps it. */
  let deskSeq = 0;
  /** The desk's own flux moved in the last build (a ghost, a row's spring, a ramp, a flight): the frame it settles on bumps the count too. */
  let deskWasMoving = false;
  const inverseCarry = progressOf;
  // The comparator's reader: the stratum from the cache (stamped at equip, cached at first sight), the rest the world's.
  const reader: StackOrderReader = {
    get<T>(e: Entity, c: Component<T>): T | undefined {
      if ((c as Component) === (Stratum as Component)) { const st = states.get(e); return st === undefined ? world.get(e, c) : ({ band: st.band } as unknown as T); }
      return world.get(e, c);
    },
  };

  /** The local mouse pointer's exact hit, if it is one of ours — none while something is in hand (the desk behind is inert, D4b). */
  const hoverTarget = (): Entity | undefined => {
    if (hand !== null) return undefined;
    if (mouse === undefined || !world.isAlive(mouse)) {
      mouse = undefined;
      world.query(localPointersQ).each((b) => { for (const r of b) { const p = b.entity(r); if (world.read(p, Pointer).device === "mouse") mouse = p; } });
    }
    if (mouse === undefined) return undefined;
    const t = world.getRelation(mouse, TouchesExact);
    return t !== undefined && states.has(t) ? t : undefined;
  };

  /** Read the facts into the cache; the record is stale after. A membership or tier fact that moved (Active, Grab, the stratum) dirties the frame's list or its order (D6). */
  const refresh = (e: Entity, st: ObjectState): void => {
    const x = world.readField(e, Position, "x") ?? 0;
    const y = world.readField(e, Position, "y") ?? 0;
    const w = world.readField(e, Size, "w") ?? 0;
    const h = world.readField(e, Size, "h") ?? 0;
    st.rect = rectOf({ x, y }, { w, h });
    const props: Record<string, unknown> = {};
    for (const g of st.widget?.groups ?? []) {
      const v = world.get(e, g.component) as Record<string, unknown> | undefined;
      if (v !== undefined) for (const name of Object.keys(g.fields)) props[name] = v[name];
    }
    // what it is tried on in (petition I68): drawn over its facts, name for name, each a value of its prop's own kind
    const on = tried.get(e);
    if (on !== undefined) for (const [name, value] of Object.entries(on)) if (Object.hasOwn(props, name) && typeof value === typeof props[name]) props[name] = value;
    st.props = props;
    st.selected = world.hasTag(e, Selected);
    const grabbed = world.has(e, Grab);
    if (grabbed !== st.grabbed) orderDirty = true;
    st.grabbed = grabbed;
    st.locked = world.hasTag(e, Locked);
    st.resizable = world.hasTag(e, Resizable);
    const band = world.get(e, Stratum)?.band ?? DEFAULT_STRATUM_BAND;
    if (band !== st.band) orderDirty = true;
    st.band = band;
    const active = world.hasTag(e, Active);
    if (active !== st.active) listDirty = true;
    st.active = active;
    st.dirty = false;
    st.stale = true;
  };

  /**
   * Meet an entity: its widget type through the engine's catalog, its kind off the binding. No `PrefabId`: not an object, nothing. A type
   * with NO KIND on this desk — no catalog holds it (a document from a desk with more kinds), or it binds none (VibeField's ghost stubs) —
   * is the missing face's under the boundary (petition I24; said once a type), and nothing without one, as before. So is a type whose
   * kind the desk was not MOUNTED with (petition I25 — registered after the mount): the ground never compiled it, and a record handed it
   * would throw the frame; said once a type, naming the remount that draws it.
   */
  const enter = (e: Entity): ObjectState | undefined => {
    if (!world.isAlive(e)) return undefined;
    const id = world.get(e, PrefabId)?.id;
    if (typeof id !== "string") return undefined;
    const widget = widgetTypeFor(world, id);
    let kind = objectKindOf(widget);
    if (kind !== undefined && faults !== undefined && !mounted.has(kind.name)) {
      if (!unmounted.has(id)) { unmounted.add(id); console.warn(`[ice] desk: the type "${id}" has a kind ("${kind.name}") this desk was not mounted with — a desk's kinds are compiled at its mount, and a type registered after it adds none: its objects are drawn as missing; remount to draw it (petition I25)`); }
      kind = MISSING_OBJECT;
    }
    if (kind === undefined) {
      if (faults === undefined) return undefined;
      kind = MISSING_OBJECT;
      if (!kindless.has(id)) { kindless.add(id); console.warn(`[ice] desk: the type "${id}" has no kind on this desk — its objects are drawn as missing (petition I24)`); }
    }
    meet(kind);
    const insert = world.has(e, InsertGhost);
    const st: ObjectState = {
      kind, widget, face: false, rect: { cx: 0, cy: 0, w: 0, h: 0 }, props: {}, selected: false, grabbed: false, locked: false, resizable: false, band: DEFAULT_STRATUM_BAND, dirty: true,
      lift: insert ? 1 : 0, liftV: 0, hover: 0, hoverV: 0, geometry: null, record: null, inside: null, slot: "root", next: undefined, seen: 0,
      rank: -1, active: false, lifted: false, stale: true, give: 0, content: null, zoom: Number.NaN, rung: 0, landed: 0, markRow: null, insert,
    };
    states.set(e, st);
    return st;
  };

  /**
   * Insert ghosts that left this tick (K5b), by type and rect with their lift: the twin a promotion projects in the same flush, met
   * where its ghost was, LANDS with that lift — the drop settles as any release does, never a snap to the mat. Kept for the tick's
   * build alone (cleared as the next pull begins).
   */
  const landing: { readonly type: string; readonly rect: ObjectRect; readonly lift: number; readonly liftV: number }[] = [];

  /** The state for an entity, met and fresh — or undefined when it is not an object. */
  const stateOf = (e: Entity): ObjectState | undefined => {
    const had = states.get(e);
    const st = had ?? enter(e);
    if (st === undefined) return undefined;
    if (st.dirty) refresh(e, st);
    if (had === undefined && landing.length > 0 && !st.insert) {
      const i = landing.findIndex((l) => l.type === st.widget?.type && Math.abs(l.rect.cx - st.rect.cx) < 0.5 && Math.abs(l.rect.cy - st.rect.cy) < 0.5);
      const l = landing[i];
      if (l !== undefined) { st.lift = l.lift; st.liftV = l.liftV; landing.splice(i, 1); }
    }
    return st;
  };

  /** An entity the journal reports gone: a ghost at its last paint, if it was ever drawn in the root slot. */
  const ghostOf = (e: Entity, st: ObjectState): void => {
    if (st.geometry === null || st.slot !== "root") return;
    ghosts.set(e, { kind: st.kind, rect: st.rect, props: st.props, flux: { lift: st.lift, hover: st.hover, ring: 0, fade: 1 }, band: st.band, next: st.next, asset: assets.get(e), del: 0 });
  };

  /** An object's flux as the kinds are handed it: its springs, the ring 0 (retired at D4a — the marks draw the selection; its spring gone at D6). */
  const fluxOf = (st: ObjectState): ObjectFlux => ({ lift: st.lift, hover: st.hover, ring: 0, fade: 1 });

  /**
   * A parent's children that are objects, in sibling order (strata's ordered `ChildOf`), the strata
   * bands ascending within — the inside's paint order (sheets under things) — cached against the
   * parent's order stamp; every cache is dropped when the journal reports a removal or a reset.
   */
  const childrenOf = (parent: Entity): Entity[] => {
    const stamp = world.orderStamp(parent, ChildOf);
    const hit = kids.get(parent);
    if (hit !== undefined && hit.stamp === stamp) return hit.list;
    const list: Entity[] = [];
    for (const c of world.getReverse(parent, ChildOf)) if (stateOf(c) !== undefined) list.push(c);
    const band = (e: Entity): number => states.get(e)?.band ?? DEFAULT_STRATUM_BAND;
    list.sort((a, b) => band(a) - band(b));   // stable: the sibling sequence within a band
    kids.set(parent, { stamp, list });
    return list;
  };

  /** The bounds of a container's children — the inside's content (`contentOf`); null = empty. */
  const contentOf = (container: Entity): Rect | null => {
    const rects: Rect[] = [];
    for (const c of childrenOf(container)) {
      const st = stateOf(c);
      if (st === undefined) continue;
      rects.push({ x: st.rect.cx - st.rect.w / 2, y: st.rect.cy - st.rect.h / 2, width: st.rect.w, height: st.rect.h });
    }
    return boundsOf(rects);
  };

  const viewportOf = (): { readonly width: number; readonly height: number } => {
    const vp = world.getResource(Viewport);
    return { width: vp?.w ?? 0, height: vp?.h ?? 0 };
  };

  /** The frame's grid: the root's for the board root, a container kind's `insideGrid` for a mini mat entered. */
  const frameGridOf = (frame: Entity | undefined, root: GridConfig, looks: ReadonlyMap<string, unknown>): GridConfig => {
    if (frame === undefined || !world.isAlive(frame) || !world.hasTag(frame, Container)) return root;
    const st = stateOf(frame);
    const kind = st === undefined ? undefined : drawerOf(st.kind);   // a missing container draws no inside of its own (petition I24)
    if (st === undefined || kind?.insideGrid === undefined) return root;
    try { return kind.insideGrid({ props: st.props, look: looks.get(kind.name) }, root); } catch (err) { fault(kind, "insideGrid", err, frame); return root; }
  };

  /** THE SEAM's answer (design-015 §9) — see `DeskBuilder.navFace`. A missing container has no face: nothing to enter (petition I24). */
  const navFace = (container: Entity, cam: CameraState): NavFace | undefined => {
    const st = stateOf(container);
    const kind = st === undefined ? undefined : drawerOf(st.kind);
    if (st === undefined || kind?.face === undefined) return undefined;
    // as DRAWN when it was built in the current frame this frame; at REST otherwise (the frame's own container, an exit's)
    let face: Rect | undefined;
    try {
      let G: unknown;
      if (st.seen === seq && st.geometry !== null && st.slot === "root" && !st.face) G = st.geometry;
      else {
        const grid = lastGrid;
        const theme = lastTheme;
        if (grid === undefined || theme === undefined) return undefined;
        const vp = world.getResource(Viewport);
        const view: ObjectContext["view"] = { camX: cam.x, camY: cam.y, zoom: cam.zoom, width: vp?.w ?? 0, height: vp?.h ?? 0, dpr: vp?.dpr ?? 1 };
        const local = locals?.get(kind.name);
        const ctx: ObjectContext = { entity: container, rect: st.rect, props: st.props, flux: FLUX_REST, look: lastLooks?.get(kind.name), theme, lamp: lampOf(grid.mat.plane), view, grid, dt: 0, ...(local !== undefined ? { local } : {}) };
        G = kind.resolve(ctx);
      }
      face = kind.face(G);
    } catch (err) { fault(kind, "face", err, container); return undefined; }
    if (face === undefined) return undefined;
    const vpSize = viewportOf();
    const view = insideViewOfFace(face, st.kind.faceLaw?.radius ?? 0, contentOf(container), cam, vpSize, FIT, PORTAL_GATE);
    if (view === null) return undefined;
    return { face, arrival: view.arrival, affine: view.M, camera: view.cam, presence: view.presence, covers: (marginPx: number) => faceCovers(view.clip, vpSize, marginPx) };
  };

  return {
    build(cam, vp, dt0, theme, grid, looks, bopts = {}) {
      if (disposed) return { objects: [], portals: [], grid, marks: marks.frame({ rows: [], cam, view: vp, dt: 0, night: false, rulers: null }), stats: EMPTY_STATS };
      seq += 1;
      lastCam = cam;
      work.queried = 0; work.visited = 0; work.sorted = 0; work.resolved = 0; work.recorded = 0; work.reused = 0; work.rungs = 0; work.fresh = 0; work.rerung = 0; work.rezoomed = 0; work.restless = 0; work.unchipped = 0;
      const now = bopts.now ?? 0;
      const portalsOn = bopts.portals !== false;
      const restless = bopts.restless;
      const presented = bopts.presented;
      const nav = world.getResource(NavTransition);
      const flying = nav?.active === true;
      /**
       * THE DESK ITSELF MOVING this frame (D4b): a row's spring, a ghost fading, a re-dressing ramp, a flight — anything the blurred
       * copy behind the hand would show. It bumps `deskSeq` at the end of the build, so the copy follows the desk while it moves
       * and is reused only once it stands still (the spec's "rendered once when the pick-up settles"). Found by the world rig: a
       * copy made while a cleared scene's ghosts were still fading kept them for the whole hold.
       */
      let deskMoving = flying;
      /** Something landed on a desk object this build (`KindLocal.landed`; D7): the copy behind the hand is made again, once. */
      let deskLanded = false;
      // the cut frame (D-D2b.7) and a harness's freeze: no spring advances — the departed desk IS its pre-cut frame
      const dt = bopts.freeze === true || (flying && nav.p === 0) ? 0 : dt0;
      const lamp: Lamp = lampOf(grid.mat.plane);
      const vpSize = { width: vp.width, height: vp.height };
      const ordinals = order.ordinals();
      const hover = hoverTarget();
      const frame = currentNavFrame(world);
      // a nav cut changes the desk under the camera: a ghost of the desk left would fade in the wrong desk's units (the prototype has
      // no ghost across desks) — the ghosts go with the frame, and so does every record (D6: another desk's records are another desk's)
      const frameChanged = frame !== lastFrame;
      if (frameChanged) { ghosts.clear(); lastFrame = frame; listDirty = true; }
      // REMAKE ALL (D6): the theme, the grid or the looks are other objects than the last build's (the reflector remakes them on a
      // change), a law was tuned (`invalidate`), the frame changed — inputs beyond a record's own facts and flux moved
      const remakeAll = invalidated || frameChanged || theme !== lastTheme || grid !== lastGrid || looks !== lastLooks;
      invalidated = false;
      lastGrid = grid;
      lastLooks = looks;
      lastTheme = theme;
      // the zoom rung (D6): a kind whose record reads the view's zoom or dpr (`rezoom`) is remade when they move; a pan moves neither. The
      // zoom is the SLOT's (an inside's camera is its host's face's, which a lift or the content moves with the root camera still) — each
      // record keeps the zoom it was made at; the dpr is the frame's
      const redpr = vp.dpr !== lastDpr;
      /** A `rung` kind's word on `e` under its slot's camera (K6b), through the one scratch context — a zoom asks it of every drawn object. */
      const rungOf = (kind: ObjectKind, e: Entity, st: ObjectState, cam: CameraState): number => {
        work.rungs += 1;
        const r = st.rect;
        rungCtx.entity = e; rungCtx.rect = r; rungCtx.props = st.props; rungCtx.zoom = cam.zoom; rungCtx.dpr = vp.dpr; rungCtx.local = locals?.get(kind.name);
        rungCtx.px = Math.hypot(r.cx - (cam.x + vp.width / (2 * cam.zoom)), r.cy - (cam.y + vp.height / (2 * cam.zoom))) * cam.zoom;
        return kind.rung?.(rungCtx) ?? 0;
      };
      lastDpr = vp.dpr;
      const frameGrid = frameGridOf(frame, grid, looks);
      let portalsCount = 0;
      let live = false;
      /** The root slot's objects as the marks go around them (D4a) — the inside and departed slots add none. */
      const markRows: MarkRow[] = [];

      /**
       * One object's springs advanced by `dt` — the hold's lift (Grab), the hover's rise (the exact hit, never while held) — each
       * snapped when settled; a host's pin (`pinFlux`) holds a spring AT its value, a still. The selection's ring has no spring
       * (D6): the marks draw the selection since D4a, and a spring feeding a retired zero kept the desk live after every selection.
       * Returns whether a VALUE moved this frame: the record was made with the old one and is remade.
       */
      const stepSprings = (e: Entity, st: ObjectState): boolean => {
        const pin = pins.get(e);
        const lift0 = st.lift;
        const hover0 = st.hover;
        let moving: boolean;
        // a spring AT REST on its target is advanced to itself, still (K7a): it is left as it stands — no step, no tuple — so a pan
        // over a thousand objects at rest steps none of their springs
        const liftTo = pin?.lift ?? (st.grabbed || st.insert ? 1 : 0);
        if (st.lift !== liftTo || st.liftV !== 0) {
          [st.lift, st.liftV, moving] = advance(st.lift, st.liftV, liftTo, S.liftHz, S.liftDamp, dt, pin?.lift !== undefined);
          if (moving) { live = true; deskMoving = true; }
        }
        const hoverTo = pin?.hover ?? (hover === e && !st.grabbed ? 1 : 0);
        if (st.hover !== hoverTo || st.hoverV !== 0) {
          [st.hover, st.hoverV, moving] = advance(st.hover, st.hoverV, hoverTo, S.liftHz, S.liftDamp, dt, pin?.hover !== undefined);
          if (moving) { live = true; deskMoving = true; }
        }
        return st.lift !== lift0 || st.hover !== hover0;
      };

      /** One object's context for a slot: its springs as stepped this frame (`springs`) or at rest (an inside's members, a chip, the hand). */
      const contextOf = (e: Entity, st: ObjectState, view: ObjectContext["view"], slotGrid: GridConfig, slotLamp: Lamp, springs: boolean, rect: ObjectRect = st.rect): ObjectContext => {
        // the kinds' own selection ring is retired — the marks draw the selection (D4a): they are handed ring 0, so a selected
        // object's pixels are the unselected object's
        const flux: ObjectFlux = springs ? fluxOf(st) : FLUX_REST;
        const asset = assets.get(e);
        const local = locals?.get(st.kind.name);
        return { entity: e, rect, props: st.props, flux, look: looks.get(st.kind.name), theme, lamp: slotLamp, view, grid: slotGrid, dt, ...(asset !== undefined ? { asset } : {}), ...(local !== undefined ? { local } : {}) };
      };

      /** A container's children as chips (each resolved at rest in the inside's own units) under the inside's camera. */
      const chipsOf = (e: Entity, st: ObjectState, ctx: ObjectContext, view: InsideView | null, slotGrid: GridConfig): ChildShape[] => {
        const chips: ChildShape[] = [];
        if (view === null) return chips;
        // this container's face law (K8a — its own `faceLaw`): at most its `chips`, in the finishes it draws — a chip in none of them
        // is not drawn, and counted; a container that declares none draws no chips
        const cap = st.kind.faceLaw?.chips ?? 0;
        const finishes = st.kind.faceLaw?.finishes ?? [];
        const insideGrid = st.kind.insideGrid?.({ props: st.props, look: ctx.look }, slotGrid) ?? slotGrid;
        const insideLamp = lampOf(insideGrid.mat.plane);
        const insideView: ObjectContext["view"] = { camX: view.cam.x, camY: view.cam.y, zoom: view.cam.zoom, width: vp.width, height: vp.height, dpr: vp.dpr };
        for (const c of childrenOf(e)) {
          if (chips.length >= cap) break;
          const cst = stateOf(c);
          // a missing kind's child, or one with no kind, has no chip (petition I24): the missing face draws none
          const ckind = cst === undefined ? undefined : drawerOf(cst.kind);
          if (cst === undefined || ckind?.chip === undefined) continue;
          const cctx = contextOf(c, cst, insideView, insideGrid, insideLamp, false);
          work.resolved += 1;
          let chip: ChildShape | null;
          try { chip = ckind.chip(ckind.resolve(cctx), cctx); } catch (err) { fault(ckind, "chip", err, c); continue; }
          if (chip === null) continue;
          const finish = finishOf(chip.finish, finishes);
          if (finish === undefined) { work.unchipped += 1; continue; }
          chips.push(finish === chip.finish ? chip : { ...chip, finish });
        }
        return chips;
      };

      /**
       * A container's inside for its record (D2b): its content, its view through its face under the slot's camera, its children as
       * chips — and the candidate for a live slot when the gate lets it through. Kept on the state (D6): the content the record was
       * made with, and the view, which a pan moves even when the record stands (`insideViewOf`).
       */
      const insideOf = (e: Entity, st: ObjectState, kind: ObjectKind, G: unknown, ctx: ObjectContext, slotCam: CameraState, slotGrid: GridConfig): InsideContext | undefined => {
        const face = kind.face?.(G);
        if (face === undefined) { st.inside = null; st.content = null; return undefined; }
        const content = contentOf(e);
        const view = insideViewOfFace(face, kind.faceLaw?.radius ?? 0, content, slotCam, vpSize, FIT, PORTAL_GATE);
        st.inside = view;
        st.content = content;
        return { content, view, chips: chipsOf(e, st, ctx, view, slotGrid) };
      };

      /** Under `verify`: a reused record against a fresh resolve of the same state — a difference is a staleness the law above missed. */
      const checkReuse = (e: Entity, st: ObjectState, kind: ObjectKind, view: ObjectContext["view"], slotGrid: GridConfig, slotLamp: Lamp, springs: boolean, give: number, slotCam: CameraState): void => {
        const r = st.rect;
        const drawn = give === 0 ? r : { ...r, cx: r.cx + give / slotCam.zoom };
        const ctx = contextOf(e, st, view, slotGrid, slotLamp, springs, drawn);
        try {
          const G = kind.resolve(ctx);
          const face = kind.face?.(G);
          const inside: InsideContext | undefined = face === undefined ? undefined : { content: st.content, view: st.inside, chips: chipsOf(e, st, ctx, st.inside, slotGrid) };
          const R = kind.record(G, inside === undefined ? ctx : { ...ctx, inside });
          if (!sameRecord(R, st.record)) mismatches += 1;
        } catch (err) { fault(kind, "record", err, e); }
      };

      /**
       * Build one slot: `members` in paint order under `slotCam`, culled against the view and its margin (plus each kind's reach);
       * each container gets its inside, and the live insides that pass the gate — depth < 4, `presence > 0`, not the flight's `skip`
       * — are built through their faces, the largest first up to the cap, recursing. A row's RECORD is reused while nothing that made
       * it moved (D6): its facts (`stale`), its flux (a spring this frame), a law or a look (`remakeAll`), its zoom rung (a kind that
       * reads it), a kind whose own state is restless, a composite (its resolve steps its own motion), the tape's give, its slot.
       */
      const buildSlot = (members: readonly Entity[], slotCam: CameraState, slotGrid: GridConfig, slot: ObjectState["slot"], depth: number, skip: Entity | undefined, redressOut: { frame: Entity; from: number; u: number } | undefined): SlotBuild => {
        const slotLamp = lampOf(slotGrid.mat.plane);
        const view: ObjectContext["view"] = { camX: slotCam.x, camY: slotCam.y, zoom: slotCam.zoom, width: vp.width, height: vp.height, dpr: vp.dpr };
        const m = marginPx / slotCam.zoom;
        const x0 = slotCam.x - m;
        const y0 = slotCam.y - m;
        const x1 = slotCam.x + vp.width / slotCam.zoom + m;
        const y1 = slotCam.y + vp.height / slotCam.zoom + m;
        const rows: Row[] = [];
        const cands: { at: number; e: Entity; view: InsideView; grid: GridConfig }[] = [];
        let culled = 0;
        // the root's and the departed desk's objects run their springs; an inside's members lie at rest
        const springs = slot !== "inside";
        for (let i = 0; i < members.length; i++) {
          const e = members[i] as Entity;
          work.visited += 1;
          const st = stateOf(e);
          if (st === undefined) continue;
          const prevSlot = st.slot;
          st.seen = seq;
          st.slot = slot;
          st.next = slot === "root" ? members[i + 1] : undefined;
          // the object in hand (or flying home) is drawn as a slot of its own over the desk, never among the desk's rows nor its marks (D4b)
          if (hand !== null && hand.e > 0 && (e === hand.entity || handRiders.has(e)) && slot === "root") continue;
          // another presenter draws it this frame (K5b — the tray's carry): none of the root's rows nor its marks; its springs run on,
          // so it rejoins the desk at the lift it has
          if (slot === "root" && presented?.has(e) === true) { stepSprings(e, st); st.geometry = null; st.record = null; st.inside = null; continue; }
          // veiled by a kind's own state (D3t-c — a stuck note whose month the calendar is not showing): not drawn, never picked, no marks
          if (veiledNow.has(e) && !st.grabbed) { st.geometry = null; st.record = null; st.inside = null; continue; }
          // what draws it (petition I24): its kind, or — the kind missing, or none — the missing face, under the kind's name (while
          // nothing is missing, one field read: a kindless object's kind IS the face)
          const kind = (faults?.size ?? 0) === 0 ? st.kind : drawerOf(st.kind);
          const face = kind === MISSING_OBJECT;
          const r = st.rect;
          const hx = r.w / 2 + kind.reach;
          const hy = r.h / 2 + kind.reach;
          if (r.cx + hx < x0 || r.cx - hx > x1 || r.cy + hy < y0 || r.cy - hy > y1) { st.geometry = null; st.record = null; st.inside = null; culled += 1; continue; }
          // a drag that met the tape shivers the object by its give (CSS px → world) — in the root slot alone, where the marks are (D4a)
          const give = slot === "root" ? marks.giveOf(e) : 0;
          const fluxMoved = springs ? stepSprings(e, st) : false;
          const fresh = st.record === null || st.geometry === null;
          let remake = fresh || st.stale || remakeAll || fluxMoved || prevSlot !== slot || give !== st.give || st.face !== face
            || kind.composite === true || restless?.has(kind.name) === true;
          if (fresh) work.fresh += 1;
          if (restless?.has(kind.name) === true) work.restless += 1;
          let G: unknown;
          let R: unknown;
          // THE KIND'S BOUNDARY (petition I24): a throw out of anything the kind is asked here is a strike, and the object is left out
          // of this frame — its record reset (made afresh next time), no row, no marks — while the frame goes on
          let call = "rung";
          try {
            // the zoom (D6; K6b): a `rung` kind is remade only when its rung moved — a zoom within the rung remakes and writes nothing, the
            // zoom it was read at kept — and a `rezoom` kind (it reads the zoom continuously) on any move
            if (!remake && (redpr || slotCam.zoom !== st.zoom)) {
              if (kind.rung !== undefined) {
                if (rungOf(kind, e, st, slotCam) !== st.rung) { remake = true; work.rerung += 1; }
                else st.zoom = slotCam.zoom;
              } else if (kind.rezoom === true) { remake = true; work.rezoomed += 1; }
            }
            if (!remake) {
              G = st.geometry;
              R = st.record;
              work.reused += 1;
              // a container's inside this frame: its view under the slot camera moves with a pan even when its record stands
              if (kind.face !== undefined) {
                call = "face";
                const shown = kind.face(G);
                st.inside = shown === undefined ? null : insideViewOfFace(shown, kind.faceLaw?.radius ?? 0, st.content, slotCam, vpSize, FIT, PORTAL_GATE);
              }
              if (verifying) checkReuse(e, st, kind, view, slotGrid, slotLamp, springs, give, slotCam);
            } else {
              const drawn = give === 0 ? r : { ...r, cx: r.cx + give / slotCam.zoom };
              const ctx = contextOf(e, st, view, slotGrid, slotLamp, springs, drawn);
              work.resolved += 1;
              call = "resolve";
              G = kind.resolve(ctx);
              call = "face";
              const inside = insideOf(e, st, kind, G, ctx, slotCam, slotGrid);
              work.recorded += 1;
              call = "record";
              R = kind.record(G, inside === undefined ? ctx : { ...ctx, inside });
              // something LANDED on it since its record was last made (a picture, a replay, tiles — not a running motion): the desk behind
              // the hand looks different though no fact moved, and its blurred copy must be made again (D7)
              call = "landed";
              const landed = face ? 0 : (locals?.get(kind.name)?.landed?.(e) ?? 0);
              if (landed !== st.landed) { st.landed = landed; deskLanded = true; }
              call = "rung";
              const rung = kind.rung === undefined ? 0 : rungOf(kind, e, st, slotCam);
              // the marks go around what was drawn: the kind's frame on the geometry just resolved, ICE's rect (D4a) — kept with the record
              call = "frame";
              const markRow = slot === "root"
                ? { entity: e, frame: kind.frame?.(G) ?? rectFrame(drawn), rect: { x0: r.cx - r.w / 2, y0: r.cy - r.h / 2, x1: r.cx + r.w / 2, y1: r.cy + r.h / 2 }, selected: st.selected, locked: st.locked, grabbed: st.grabbed, resizable: st.resizable }
                : null;
              st.geometry = G;
              st.record = R;
              st.stale = false;
              st.give = give;
              st.zoom = slotCam.zoom;
              st.rung = rung;
              st.face = face;
              st.markRow = markRow;
            }
          } catch (err) {
            st.geometry = null; st.record = null; st.inside = null; st.markRow = null; st.stale = true;
            fault(kind, call, err, e);
            continue;
          }
          const at = rows.length;
          rows.push({ entity: e, kind: st.kind.name, record: R, band: st.band });
          if (slot === "root" && st.markRow !== null) markRows.push(st.markRow);
          const iv = st.inside;
          if (iv !== null && portalsOn && depth < PORTAL_DEPTH && e !== skip && iv.presence > 0) {
            let inner = slotGrid;
            try { inner = kind.insideGrid?.({ props: st.props, look: looks.get(kind.name) }, slotGrid) ?? slotGrid; } catch (err) { fault(kind, "insideGrid", err, e); continue; }
            cands.push({ at, e, view: iv, grid: inner });
          }
        }
        // the live insides: the largest faces first, up to the cap (MINIMAT.md §3), each a slot of its own through its face
        cands.sort((a, b) => b.view.clip.hx * b.view.clip.hy - a.view.clip.hx * a.view.clip.hy);
        const portals: PortalInputs[] = [];
        for (const c of cands.slice(0, PORTAL_CAP)) {
          const sub = buildSlot(childrenOf(c.e), c.view.cam, c.grid, "inside", depth + 1, undefined, undefined);
          portalsCount += 1;
          // a desk cut out of by a zoom-through is still dressed and lit as it left itself, handing both to this desk over the ramp (MINIMAT.md §4)
          const redress = redressOut !== undefined && redressOut.frame === c.e ? redressOut : undefined;
          portals.push({
            view: { camX: c.view.cam.x, camY: c.view.cam.y, zoom: c.view.cam.zoom, width: vp.width, height: vp.height, dpr: vp.dpr, box: c.view.box },
            ...(bopts.mat !== undefined ? { mat: bopts.mat } : {}),
            lodZoom: redress === undefined ? c.view.arrival.zoom : lodEase(redress.from, c.view.arrival.zoom, redress.u),
            present: insidePresent(c.view),
            ...(redress !== undefined ? { light: { a: c.view.cam, b: slotCam, t: redress.u } } : {}),
            grid: c.grid,
            objects: sub.rows.map((r) => ({ kind: r.kind, record: r.record, ...(r.entity !== undefined ? { key: r.entity as number } : {}) })),
            ...(sub.portals.length ? { portals: sub.portals } : {}),
            at: c.at,
          });
        }
        return { rows, portals, culled };
      };

      // THE RE-DRESSING (a zoom-through cut): its ramp from the clock it was first seen at; a harness may hold it at 0
      const redress = world.getResource(NavRedress);
      let redressIn: { from: number; u: number; frame: Entity } | undefined;
      let redressOut: { frame: Entity; from: number; u: number } | undefined;
      if (redress !== undefined && redress.epoch > 0 && !flying) {
        if (redress.epoch !== redressEpoch) { redressEpoch = redress.epoch; redressStart = now; }
        const u = bopts.holdRedress === true ? 0 : smoothstep(0, 1, Math.min(1, (now - redressStart) / Math.max(redressMs, 1)));
        if (u < 1) {
          live = true;
          deskMoving = true;
          if (redress.kind === "in") redressIn = { from: redress.from, u, frame: redress.frame };
          else redressOut = { frame: redress.frame, from: redress.from, u };
        }
      }

      // THE HAND (design-015 §8; D4b): the fact is `Held` — picked up, the clock starts (or resumes from where a put-down caught it);
      // let go, it flies home from where it is. A harness pins the carry for a still. The object is resolved ONCE, in its own slot
      // under the pose's camera (its extent to the reading size, no dapple, the day's light by night as the carry rises), never
      // among the desk's rows; landed — home and shut — it is the desk's again this very frame, and the brackets lock back on.
      // what the kinds' own states veil (D3t-c — a note stuck to a day of a month its calendar is not showing): asked row by row, so a
      // pad drawn earlier in this very build (the pads stratum paints first) has already said which of its notes go with its month
      // (the kinds that veil at all, gathered once a build: a row asks each by index — no iterator a row, K7a)
      // (a veiler that throws takes a strike and veils nothing — petition I24: its name rides beside it for the strike, in the builder's
      // two lists, refilled each build: nothing is allocated a kind)
      veilers.length = 0;
      veilerNames.length = 0;
      if (locals !== undefined) for (const name of locals.keys()) { const local = locals.get(name) as KindLocal; if (local.veils !== undefined) { veilers.push(local); veilerNames.push(name); } }
      const veiledNow = {
        has: (e: Entity): boolean => {
          for (let i = 0; i < veilers.length; i++) {
            const name = veilerNames[i] as string;
            if (faults?.missing(name) === true) continue;   // gone missing during this build: its state is let go
            try { if ((veilers[i] as KindLocal).veils?.().has(e) === true) return true; } catch (err) { if (faults === undefined) throw err; faults.strike(name, "veils", err, e); }
          }
          return false;
        },
      };
      /** What rides with the object in hand (D3t-c — its stuck notes): drawn in the hand's slot, never on the desk behind. */
      const handRiders = new Set<Entity>();
      const heldNow = heldEntity(world);
      if (heldNow !== undefined) {
        if (hand === null || hand.entity !== heldNow) hand = { entity: heldNow, dir: 1, p: 0, e: 0, e0: 0, closeT: 0, openness: 0 };
        else if (hand.dir < 0) { hand.dir = 1; hand.p = inverseCarry(hand.e); hand.closeT = 0; }
      } else if (hand !== null && hand.dir > 0) { hand.dir = -1; hand.p = 0; hand.e0 = hand.e; hand.closeT = 0; }
      let heldBuild: HeldBuild | undefined;
      if (hand !== null) {
        const hst = world.isAlive(hand.entity) ? stateOf(hand.entity) : undefined;
        // (a missing kind is never in a hand — petition I24: the missing face does not open; it lies on the desk)
        const binding = hst === undefined || drawerOf(hst.kind) === MISSING_OBJECT ? undefined : hst.kind.open;
        if (hst === undefined || binding === undefined) hand = null;   // gone (deleted, undone) or no opening after all: nothing is in the hand
        else {
          const pin = bopts.hold;
          const hdt = bopts.freeze === true ? 0 : dt0;
          let openTarget: boolean;
          if (pin !== undefined) { hand.dir = 1; hand.e = Math.min(Math.max(pin.e, 0), 1); hand.p = inverseCarry(hand.e); openTarget = pin.open ?? hand.p >= HOLD.openAt; }
          else if (hand.dir > 0) { hand.p = Math.min(1, hand.p + hdt / (HOLD.inMs / 1000)); hand.e = carryOf(hand.p); openTarget = hand.p >= HOLD.openAt; }
          else {
            // putting it down: it shuts first (the lead, or once the cover is under 0.35), then flies home and lands softly
            hand.closeT += hdt;
            if (hand.closeT >= HOLD.closeLead || hand.openness < 0.35) { hand.p = Math.min(1, hand.p + hdt / (HOLD.outMs / 1000)); hand.e = (1 - carryOf(hand.p)) * hand.e0; }
            openTarget = false;
          }
          // LANDED once home (p ≥ 1, the carry at 0): the cover's last hundredth shuts on the desk (D-D4b); a carry pinned at 0 is
          // the rest frame — the object rides the desk's rows this frame, byte for byte
          if (hand.dir < 0 && hand.p >= 1) hand = null;
          else if (hand.e > 0) { try {
            const extentLocal = binding.extent({ rect: hst.rect, props: hst.props });
            const angle = numberProp(hst.props, "angle", 0);
            // the extent turned with the object about its centre — where it lies on the desk (the home pose); in hand the turn lets go
            const ox = extentLocal.cx - hst.rect.cx;
            const oy = extentLocal.cy - hst.rect.cy;
            const ca = Math.cos(angle);
            const sa = Math.sin(angle);
            const extentWorld: ObjectRect = { cx: hst.rect.cx + ca * ox - sa * oy, cy: hst.rect.cy + sa * ox + ca * oy, w: extentLocal.w, h: extentLocal.h };
            // a spread read one page at a time on a phone: the page in view is the kind's (D3t-b — flux, the view glides)
            const face = binding.spread === true ? (binding.page?.({ entity: hand.entity, local: locals?.get(hst.kind.name) }) ?? 0) : 0;
            // THE CAP (petition I55, 2026-11-19): a kind that says its extent's own pixels (`open.natural` — the print's picture) is
            // never read past 1:1 device pixels of them at the frame's dpr — a small picture opens at its own size; the user's zoom
            // (`user`, below) rides on top. None said: Infinity, the fit as before. Read in this try: a throw is the extent's strike
            const cap = naturalCap(extentLocal, binding.natural?.({ rect: hst.rect, props: hst.props }), vp.dpr);
            const target = readingTarget(extentLocal, vpSize, binding.spread === true, face, reserves, cap);
            const user = world.get(hand.entity, HeldView) ?? HELD_USER_REST;
            const pose = heldPose(homePose(extentWorld, angle, cam), target, user, hand.e);
            const { cam: heldCam, grow } = heldCamera(pose, hst.rect, extentLocal, cam.zoom, binding.pose === "eye", vpSize);
            const heldView: ObjectContext["view"] = { camX: heldCam.x, camY: heldCam.y, zoom: heldCam.zoom, width: vp.width, height: vp.height, dpr: vp.dpr };
            const heldGrid: GridConfig = { ...frameGrid, mat: { ...frameGrid.mat, gobo: { ...frameGrid.mat.gobo, opacity: 0 } } };   // dapple 0 in hand
            const base = contextOf(hand.entity, hst, heldView, heldGrid, lampOf(heldGrid.mat.plane), false);
            const props = typeof hst.props.angle === "number" ? { ...hst.props, angle: pose.angle } : hst.props;
            const snap = pin !== undefined || bopts.freeze === true;
            const hctx: ObjectContext = { ...base, props, held: { e: hand.e, open: openTarget, grow, snap } };
            work.resolved += 1; work.recorded += 1;
            const G = hst.kind.resolve(hctx);
            const R = hst.kind.record(G, hctx);
            hst.geometry = G;
            hst.record = R;
            hst.stale = true;   // made under the hand's camera and openness: the desk's record of it is made afresh when it lands
            hst.inside = null;
            hst.slot = "root";
            hst.seen = seq;
            // a kind with no cover (the whiteboard, the desk calendar — no `openness`) has nothing of its own to open: its carry is its
            // whole motion, and it reads shut (0) for the flight home's lead. Only a kind that declares the motion can keep it live (D7)
            const openness = binding.openness?.(hctx);
            hand.openness = openness ?? 0;
            const settledNow = pin !== undefined ? hand.e >= 1 : hand.dir > 0 && hand.p >= 1;
            const coverMoving = openness !== undefined && (openTarget ? openness < 1 - 1e-3 : openness > 1e-3);
            if (pin === undefined && (hand.dir < 0 || hand.p < 1 || coverMoving)) live = true;
            // what rides with it (D3t-c — `riders`: a calendar's stuck notes, "they ride along, as when you carry the pad"): each drawn in
            // the hand's slot under the same camera, at rest, over it — and out of the desk behind while it is in hand
            const riders: SlotObject[] = [];
            const typeId = world.get(hand.entity, PrefabId)?.id;
            for (const rider of typeof typeId === "string" ? (widgetTypeFor(world, typeId)?.riders?.(world, hand.entity) ?? []) : []) {
              const rst = veiledNow.has(rider) ? undefined : stateOf(rider);
              if (rst === undefined) continue;
              const rkind = drawerOf(rst.kind);   // a missing kind's rider rides as the missing face (petition I24)
              const rctx = contextOf(rider, rst, heldView, heldGrid, lampOf(heldGrid.mat.plane), false);
              work.resolved += 1; work.recorded += 1;
              let record: unknown;
              try { record = rkind.record(rkind.resolve(rctx), rctx); } catch (err) { fault(rkind, "record", err, rider); continue; }
              riders.push({ kind: rst.kind.name, record, key: rider as number });
              handRiders.add(rider);
            }
            heldBuild = {
              entity: hand.entity, e: hand.e, settled: settledNow, landing: hand.dir < 0,
              frame: { ...heldFrame(pose, extentLocal, target.single, face), settled: settledNow },
              inputs: { object: { kind: hst.kind.name, record: R, key: hand.entity as number }, ...(riders.length > 0 ? { riders } : {}), view: heldView, grid: heldGrid, e: hand.e, ...heldFocus(hand.e, vpSize, theme) },
              deskSeq,
            };
          } catch (err) {
            // the held kind threw (petition I24): a strike, and nothing in the hand this frame — the object lies on the desk again,
            // its record made afresh; the fact (`Held`) is core's, so the next frame picks it up again (a third strike: missing, never held)
            const held = hand?.entity;
            hst.geometry = null; hst.record = null; hst.inside = null; hst.stale = true;
            hand = null;
            heldBuild = undefined;
            handRiders.clear();
            fault(hst.kind, "record", err, held);
          } }
        }
      }

      // THE DIRT, first (D6): every state the journal marked is re-read now, so a membership or tier fact that moved — Active, a Grab,
      // the stratum — dirties the frame's list or its order BEFORE this build decides them (a Grab added this tick paints last this frame)
      for (const e of dirtyStates) { const st = states.get(e); if (st?.dirty === true) refresh(e, st); }
      dirtyStates.clear();
      // THE LIFTED TIER (D3t-a — what a kind's own state draws LIFTED: a print in a hand, in the air, flying home): the kind's word,
      // asked of what was lifted last build and, while a kind's state is restless, of every object of that kind (D6 — never of every
      // object every frame); a host that gives no word on restlessness (a test, a bare host) has every object asked. A change re-sorts.
      if (locals !== undefined) {
        const check = (e: Entity, st: ObjectState): void => {
          const v = !st.grabbed && liftedBy(st, e);
          if (v !== st.lifted) { st.lifted = v; orderDirty = true; }
        };
        if (restless === undefined) { for (const [e, st] of states) if (st.rank >= 0) check(e, st); }
        else {
          for (const e of liftedList) { const st = states.get(e); if (st !== undefined) check(e, st); }
          if (restless.size > 0) for (const [e, st] of states) if (restless.has(st.kind.name) && !st.lifted && st.rank >= 0) check(e, st);
        }
      }
      // THE LIST (D6): every object Active in the frame in paint order — the carried set last (a core drag's `Grab`, the lifted) —
      // rebuilt only when the membership moved, re-sorted only when the order did; a camera move walks none of it
      let listRebuilt = false;
      if (listDirty) {
        const tiers: [Entity[], Entity[]] = [[], []];
        world.query(membersQ).each((b) => {
          for (const r of b) {
            const e = b.entity(r);
            work.queried += 1;
            const st = stateOf(e);
            if (st === undefined) continue;
            st.active = true;
            st.lifted = !st.grabbed && liftedBy(st, e);
            (st.grabbed || st.lifted ? tiers[1] : tiers[0]).push(e);
          }
        });
        for (const t of tiers) { work.sorted += t.length; t.sort((a, b) => compareStackOrder(reader, ordinals, a, b)); }
        list = [...tiers[0], ...tiers[1]];
        listDirty = false;
        orderDirty = false;
        for (const st of states.values()) st.rank = -1;
        list.forEach((e, i) => { (states.get(e) as ObjectState).rank = i; });
        candidates = null;
        listRebuilt = true;
      } else if (orderDirty) {
        const tiers: [Entity[], Entity[]] = [[], []];
        for (const e of list) { const st = states.get(e); if (st !== undefined) (st.grabbed || st.lifted ? tiers[1] : tiers[0]).push(e); }
        for (const t of tiers) { work.sorted += t.length; t.sort((a, b) => compareStackOrder(reader, ordinals, a, b)); }
        list = [...tiers[0], ...tiers[1]];
        orderDirty = false;
        list.forEach((e, i) => { (states.get(e) as ObjectState).rank = i; });
        candidates?.sort((a, b) => (states.get(a) as ObjectState).rank - (states.get(b) as ObjectState).rank);
      }
      liftedList = list.filter((e) => states.get(e)?.lifted === true);
      // THE CULL (design-015 §2.5; D6): the frame's objects within the view, its margin and the kinds' reach — asked of the spatial
      // index with a hysteresis band (the margin again), so a pan asks again only when the view leaves the last answer or the world
      // moved; the exact test per candidate is `buildSlot`'s. Without an index, every member is a candidate (a test, a bare host).
      let rootMembers: readonly Entity[] = list;
      // the index lags the world by a tick after a nav cut (cleared, refilled next `spatialSync`): fewer entries than members = not this build
      if (spatial !== undefined && spatial.size !== undefined && spatial.size < list.length) candidates = null;
      else if (spatial !== undefined) {
        const m = marginPx / cam.zoom;
        const need = { minX: cam.x - m - reach, minY: cam.y - m - reach, maxX: cam.x + vp.width / cam.zoom + m + reach, maxY: cam.y + vp.height / cam.zoom + m + reach };
        const q = queryRect;
        if (candidates === null || candGen !== worldGen || q === null || need.minX < q.minX || need.minY < q.minY || need.maxX > q.maxX || need.maxY > q.maxY) {
          queryRect = { minX: need.minX - m, minY: need.minY - m, maxX: need.maxX + m, maxY: need.maxY + m };
          const found: Entity[] = [];
          for (const hit of spatial.search(queryRect)) { const st = states.get(hit.id); if (st !== undefined && st.rank >= 0) found.push(hit.id); }
          found.sort((a, b) => (states.get(a) as ObjectState).rank - (states.get(b) as ObjectState).rank);
          candidates = found;
          candGen = worldGen;
        }
        rootMembers = candidates;
      }
      // the root slot: the current frame's desk under the camera
      const root = buildSlot(rootMembers, cam, frameGrid, "root", 0, undefined, redressOut);
      const rows = root.rows;
      const drawnRows = rows.length;
      // the ghosts: each fades where it was — just before the object that followed it, else at its band's end — then is forgotten
      const rootView: ObjectContext["view"] = { camX: cam.x, camY: cam.y, zoom: cam.zoom, width: vp.width, height: vp.height, dpr: vp.dpr };
      const rootLamp = lampOf(frameGrid.mat.plane);
      for (const [e, g] of ghosts) {
        // a ghost fades on the frame's own clock, held or not: a held clock (a pinned flight) must not keep a deleted object on the desk
        g.del = Math.min(g.del + dt0 / ghostS, 1);
        if (g.del >= 1) { ghosts.delete(e); forget(g.kind, e); continue; }
        live = true;
        deskMoving = true;
        const local = locals?.get(g.kind.name);
        const ctx: ObjectContext = { entity: e, rect: g.rect, props: g.props, flux: { ...g.flux, ring: 0, fade: 1 - g.del }, look: looks.get(g.kind.name), theme, lamp: rootLamp, view: rootView, grid: frameGrid, dt, ...(g.asset !== undefined ? { asset: g.asset } : {}), ...(local !== undefined ? { local } : {}) };
        work.resolved += 1; work.recorded += 1;
        // a missing kind's ghost fades as the missing face (petition I24); a ghost whose kind throws takes a strike and is let go
        const gkind = drawerOf(g.kind);
        let record: unknown;
        try { record = gkind.record(gkind.resolve(ctx), ctx); } catch (err) { ghosts.delete(e); forget(g.kind, e); fault(gkind, "record", err, e); continue; }
        const row: Row = { entity: undefined, kind: g.kind.name, record, band: g.band, ghostOf: e };
        let at = g.next === undefined ? -1 : rows.findIndex((q) => q.entity === g.next);
        if (at < 0) { at = rows.length; for (let i = 0; i < rows.length; i++) { if ((rows[i] as Row).band > row.band) { at = i; break; } } }
        rows.splice(at, 0, row);
        // a ghost before a live inside's mini mat shifts that inside's `at`
        for (let i = 0; i < root.portals.length; i++) { const p = root.portals[i] as PortalInputs; if (p.at >= at) root.portals[i] = { ...p, at: p.at + 1 }; }
      }

      // THE FLIGHT: the departed desk beside the arriving one
      let present: Presentation | undefined;
      let light: SlotLight | undefined;
      let lodZoom: number | undefined = bopts.lodZoom;
      let outgoing: OutgoingInputs | undefined;
      if (flying) {
        const entering = nav.kind === "enter";
        const outCam = departedCameraOf(nav, cam);
        // the departed frame's desk: its Retained widgets in their sibling order (the frame's parent: the board root, or the container left)
        const departedFrame = nav.fromFrame;
        const root0 = world.getResource(BoardRoot)?.root;
        const parent = departedFrame !== (0 as Entity) && world.isAlive(departedFrame) ? departedFrame : root0;
        let members: Entity[];
        if (parent !== undefined && world.isAlive(parent)) members = childrenOf(parent).filter((e) => world.hasTag(e, Retained));
        else { members = []; world.query(retainedQ).each((b) => { for (const r of b) members.push(b.entity(r)); }); }
        const departedGrid = frameGridOf(parent !== undefined && world.hasTag(parent, Container) ? parent : undefined, grid, looks);
        // the container the flight is through: entered (its inside is the arriving desk) or left (the arriving desk's live inside shows the same pixels)
        const container = entering ? nav.toFrame : nav.fromFrame;
        const departed = buildSlot(members, outCam, departedGrid, "departed", 0, entering ? container : undefined, undefined);
        // the face lives in the PARENT desk: the departed one on enter, the arriving one on exit. A frozen flight has none — it is a dissolve.
        let clip: Presentation["portal"] | undefined;
        let at = -1;
        if (!nav.frozen) {
          const cst = states.get(container);
          const face = cst !== undefined && cst.geometry !== null && cst.seen === seq ? cst.kind.face?.(cst.geometry) : undefined;
          if (face !== undefined) clip = clipOf(face, cst?.kind.faceLaw?.radius ?? 0, entering ? outCam : cam);
          if (entering) at = departed.rows.findIndex((r) => r.entity === container);
        }
        const f = { kind: nav.kind, p: nav.p, frozen: nav.frozen };
        const pres = flightPresent(f, clip, PORTAL_GATE);
        const lights = flightLights(f, cam, outCam);
        present = pres.incoming;
        light = lights.incoming;
        lodZoom = nav.c1z;   // the arriving desk is dressed for its landing (PORTAL.md §9)
        outgoing = {
          view: { camX: outCam.x, camY: outCam.y, zoom: outCam.zoom, width: vp.width, height: vp.height, dpr: vp.dpr },
          ...(bopts.mat !== undefined ? { mat: bopts.mat } : {}),
          lodZoom: nav.fromZ,   // the departed desk keeps the dressing it had at the cut
          present: pres.outgoing,
          ...(lights.outgoing !== undefined ? { light: lights.outgoing } : {}),
          grid: departedGrid,
          objects: departed.rows.map((r) => ({ kind: r.kind, record: r.record, ...(r.entity !== undefined ? { key: r.entity as number } : {}) })),
          ...(departed.portals.length ? { portals: departed.portals } : {}),
          order: entering ? "under" : "over",
          ...(at >= 0 && clip !== undefined ? { at } : {}),
        };
      } else if (redressIn !== undefined) {
        // cut INTO by a zoom-through: the desk is dressed as its face showed it and lit by the desk it was cut from, easing to its own (MINIMAT.md §4)
        lodZoom = lodEase(redressIn.from, cam.zoom, redressIn.u);
        const face = navFace(redressIn.frame, cam);
        if (face !== undefined) light = { a: solveFlightStart(face.affine, cam), b: cam, t: redressIn.u };
      }

      // an object that left the frame without dying (a nav cut) is forgotten, no ghost: it was not deleted — its kind lets go of it (D2c).
      // Asked only when the membership moved this build (D6): a state not drawn this build and not a member of the frame — nor under
      // one to the portal depth (an inside's objects), nor kept by a flight (the departed desk's Retained members are drawn) — goes
      if (listRebuilt) {
        const kept = new Set<Entity>(list);
        const under = (e: Entity): boolean => { let p: Entity | undefined = e; for (let d = 0; d <= PORTAL_DEPTH && p !== undefined; d++) { if (kept.has(p)) return true; p = world.isAlive(p) ? world.getRelation(p, ChildOf) : undefined; } return false; };
        for (const [e, st] of states) if (st.seen !== seq && !under(e)) { states.delete(e); forget(st.kind, e); }
      }
      // the records with their keys (D6, design-015 §4.3): an object's entity, a ghost's entity negated — what the passes keep a slot by
      const objects: SlotObject[] = rows.map((r) => ({ kind: r.kind, record: r.record, key: r.entity !== undefined ? (r.entity as number) : -(r.ghostOf as number) }));
      // the pick's word on what was veiled, as this build left it
      const veiledSet = new Set<Entity>();
      for (let i = 0; i < veilers.length; i++) {
        const name = veilerNames[i] as string;
        const local = veilers[i] as KindLocal;
        if (locals?.get(name) !== local) continue;   // gone missing during this build (petition I24): its state is let go
        try { for (const e of local.veils?.() ?? []) veiledSet.add(e); } catch (err) { if (faults === undefined) throw err; faults.strike(name, "veils", err); }
      }
      veiledList = veiledSet;
      // the marks: the root slot's rows under the root camera — the current frame's desk — and its grid's rulers (an entered mini mat prints none) (D4a)
      const ruler = frameGrid.mat.ruler;
      const marked = marks.frame({ rows: markRows, cam, view: vp, dt, night: theme.name === "dark", rulers: ruler.on ? { margin: ruler.margin, band: ruler.band } : null });
      live ||= marks.live();
      // the desk moved under the hand, this frame or the last: the blurred copy's count moves with it (the hand's own motion never
      // does). The last frame too — a ghost leaves, a spring snaps to its target, a ramp ends — on a frame that reads still, and the
      // copy must take that frame, not the one before it.
      if (deskMoving || deskWasMoving || deskLanded) { deskSeq += 1; if (heldBuild !== undefined) heldBuild = { ...heldBuild, deskSeq }; }
      deskWasMoving = deskMoving;
      lastHand = heldBuild;
      totals.queried += work.queried; totals.visited += work.visited; totals.sorted += work.sorted; totals.resolved += work.resolved; totals.recorded += work.recorded; totals.reused += work.reused; totals.rungs += work.rungs; totals.fresh += work.fresh; totals.rerung += work.rerung; totals.rezoomed += work.rezoomed; totals.restless += work.restless; totals.unchipped += work.unchipped;
      stats = { active: list.length, objects: objects.length, culled: list.length - drawnRows, ghosts: ghosts.size, portals: portalsCount, live, work: { ...work }, totals: { ...totals }, mismatches };
      return {
        objects,
        portals: root.portals,
        grid: frameGrid,
        ...(lodZoom !== undefined ? { lodZoom } : {}),
        ...(present !== undefined ? { present } : {}),
        ...(light !== undefined ? { light } : {}),
        ...(outgoing !== undefined ? { outgoing } : {}),
        marks: marked,
        ...(heldBuild !== undefined ? { held: heldBuild } : {}),
        stats,
      };
    },
    live: () => stats.live,
    changed() {
      if (disposed) return false;
      landing.length = 0;   // the last tick's promoted ghosts: their twins were met in its build, or never will be
      const delta = collector.drain();
      const wokeNow = woke;
      let any = woke;
      woke = false;
      // the desk copy behind the hand (D4b) stands while the only change is the held object's own (its HeldView, its tool, its
      // facts — and, D3t-a, its DATA children: a stroke laid on the board in hand): every other dirt below bumps `deskSeq`
      const heldE = hand?.entity ?? heldEntity(world);
      const ownOfHeld = (e: Entity): boolean => e === heldE || (heldE !== undefined && world.isAlive(e) && world.getRelation(e, ChildOf) === heldE && !states.has(e));
      let deskDirt = wokeNow;
      /** Every fact re-read at the next build (a reset, a coarse write): every state dirty, the frame's list rebuilt (D6). */
      const dirtyAll = (): void => { for (const [e, st] of states) { st.dirty = true; dirtyStates.add(e); } listDirty = true; };
      if (delta.reset) { wakes.reset += 1; dirtyAll(); kids.clear(); any = true; deskDirt = true; }
      if (delta.changed.length > 0 || delta.coarse.length > 0) {
        wakes.world += 1;
        any = true;
        for (const e of delta.changed) {
          const st = states.get(e);
          if (st !== undefined) { st.dirty = true; dirtyStates.add(e); }
          // a newcomer to the frame (a spawn, an Active flip): the frame's list is rebuilt (D6)
          else if (world.isAlive(e) && (world.hasTag(e, Active) || world.hasTag(e, Retained))) listDirty = true;
          // its container's inside moved with it (D6): the container's record — its chips, its content — is made afresh
          const p = world.isAlive(e) ? world.getRelation(e, ChildOf) : undefined;
          if (p !== undefined) { const ps = states.get(p); if (ps !== undefined) ps.stale = true; }
          if (!ownOfHeld(e)) deskDirt = true;
        }
        if (delta.coarse.length > 0) { dirtyAll(); deskDirt = true; }
      }
      if (delta.removed.length > 0) {
        kids.clear();
        listDirty = true;
        for (const e of delta.removed) {
          const st = states.get(e);
          if (st === undefined) continue;
          if (st.insert) {
            // an insert ghost leaves without a delete fade (K5b): promoted, its twin lands in its place with its lift; flown home, it has shrunk to nothing
            landing.push({ type: st.widget?.type ?? "", rect: st.rect, lift: st.lift, liftV: st.liftV });
            forget(st.kind, e);
          } else {
            ghostOf(e, st);   // the ghost takes the asset with it
            if (!ghosts.has(e)) forget(st.kind, e);   // never drawn in the root: nothing fades, the kind lets go now (D2c)
          }
          states.delete(e);
          pins.delete(e);
          assets.delete(e);
          tried.delete(e);
          wakes.removed += 1;
          any = true;
          deskDirt = true;
        }
      }
      if (order.stale()) { wakes.order += 1; orderDirty = true; any = true; deskDirt = true; }
      const h = hoverTarget();
      if (h !== lastHover) { lastHover = h; wakes.hover += 1; any = true; deskDirt = true; }
      if (marks.changed()) { wakes.marks += 1; any = true; deskDirt = true; }
      if (deskDirt) deskSeq += 1;
      if (any) worldGen += 1;
      return any;
    },
    wakes: () => ({ ...wakes }),
    geometryOf: (e) => states.get(e)?.geometry ?? undefined,
    markFrameOf: (e) => states.get(e)?.markRow?.frame,
    kindOf: (e) => states.get(e)?.kind,
    fluxOf: (e) => { const st = states.get(e); return st === undefined ? undefined : fluxOf(st); },
    insideViewOf: (e) => states.get(e)?.inside ?? undefined,
    navFace,
    pin(e, asset) {
      if (asset === undefined) { if (!assets.delete(e)) return; } else assets.set(e, asset);
      const st = states.get(e);
      if (st !== undefined) st.stale = true;   // its record is remade at the next build; the facts need no re-read
      woke = true;
      wakes.world += 1;
    },
    pinFlux(e, targets) {
      if (targets === undefined) { if (!pins.delete(e)) return; } else pins.set(e, targets);
      const st = states.get(e);
      if (st !== undefined) st.stale = true;
      woke = true;
      wakes.world += 1;
    },
    clearFlux() {
      if (pins.size === 0) return;
      for (const e of pins.keys()) { const st = states.get(e); if (st !== undefined) st.stale = true; }
      pins.clear();
      woke = true;
      wakes.world += 1;
    },
    tryOn(entities, props) {
      const next = props === undefined ? [] : entities;
      if (tried.size === 0 && next.length === 0) return;
      const moved = new Set<Entity>([...tried.keys(), ...next]);
      tried.clear();
      if (props !== undefined) for (const e of next) tried.set(e, props);
      // the facts are read again at the next build, the tried ones laid over them (or off)
      for (const e of moved) { const st = states.get(e); if (st !== undefined) { st.dirty = true; dirtyStates.add(e); } }
      woke = true;
      wakes.world += 1;
    },
    reach: () => reach,
    anchor: () => marks.anchor(),
    meetTape: (e) => marks.refused(e),
    hand: () => lastHand,
    heldToWorld: (e, x, y) => heldToWorld(e, x, y),
    heldPoint: (e, wx, wy) => heldPoint(e, wx, wy),
    lifted: () => liftedList,
    veiled: (e) => veiledList.has(e),
    rankOf(e) {
      const st = states.get(e);
      return st !== undefined && st.seen === seq && st.record !== null && st.slot === "root" && st.rank >= 0 ? st.rank : undefined;
    },
    shows(e) {
      const st = states.get(e);
      return st !== undefined && st.seen === seq && st.record !== null;
    },
    remake(e) {
      const st = states.get(e);
      if (st === undefined) return;
      st.stale = true;
      woke = true;
      wakes.world += 1;
    },
    invalidate() { invalidated = true; woke = true; wakes.world += 1; },
    verify(on) { verifying = on; },
    heldPart(e, x, y) {
      const w = heldToWorld(e, x, y);
      const st = states.get(e);
      if (w === undefined || st === undefined || st.geometry === null || st.face) return null;
      try { return st.kind.hit(st.geometry, w[0], w[1]); } catch (err) { fault(st.kind, "hit", err, e); return null; }
    },
    hitAt(e, wx, wy) {
      const st = states.get(e);
      if (st === undefined || st.geometry === null) return undefined;
      // drawn as the missing face: its box (petition I24); a kind gone missing since its record was made is not drawn as anything yet
      if (st.face) return MISSING_OBJECT.hit(st.geometry as ObjectRect, wx, wy);
      if (drawerOf(st.kind) === MISSING_OBJECT) return undefined;
      try { return st.kind.hit(st.geometry, wx, wy); } catch (err) { fault(st.kind, "hit", err, e); return null; }
    },
    stats: () => stats,
    dispose() {
      disposed = true;
      marks.dispose();
      collector.dispose();
      states.clear();
      ghosts.clear();
      pins.clear();
      assets.clear();
      tried.clear();
      kids.clear();
    },
  };
}

/** The flux of an object nobody has met: at rest. */
export { FLUX_REST };
