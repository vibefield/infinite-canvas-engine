// THE SPECIMENS ON THE BOARD (design-017 §8; K5a) — each kind hung on the tray, drawn by its OWN kind's pass (K-L3's per-slot machinery:
// no kind learns about the tray). A specimen is its object at its natural size (the widget's `defaultSize` — what its kind draws it at;
// the photo, the notebook and the calendar size themselves by their laws, never by their rect) seen through the drawer at the scale its
// hang asks: its slot's view block is the DRAWER'S CAMERA — the face's top-left, the shown scroll, the band in it — scaled about the
// specimen (zoom = hang ÷ natural), so a scroll of Δ moves it Δ on screen exactly as it moves the board. Its lamp is the board's (the
// research's HOME lamp, D-K3.4): its shadow falls on the board. Its hover is the kinds' own `lift` and `hover`
// (flux — the tray's springs). A PURE module for the frames; `TraySlots` holds the GPU half — one slot per specimen, each kind's pass
// SPAWNED from the root's, a composite kind's (root only, D-D18) made from its program the first time the tray shows one.

import { specimenFit, type TrayAccessory } from "@ice/kernel";
import type { KindFaults } from "../faults";
import type { GridConfig } from "../mat/grid";
import type { Lamp } from "../mat/lamp";
import type { SlotKind, SlotSet } from "../ground";
import type { KindPass, KindProgram } from "../kind";
import { LAYER_IDLE_MS } from "../kit/layer";
import type { ObjectContext, ObjectKind } from "../kinds/world";
import { missingFace } from "../missing/layout";
import type { MissingFaces } from "../missing/pass";
import { spawnInside, swapToMissing } from "../missing/slots";
import type { View } from "../lattice/lod";
import type { PortalClip, Presentation } from "../nav/portal";
import type { GroundTheme } from "../theme";
import { type CarryPose, carryView } from "./carry";
import { DRAWER, type DrawerRect, type TrayShape } from "./drawer";
import { TRAY_LOOK } from "./look";

/** A specimen as the renderer reads it — from the world (the reflector), or a still's scene (the oracle). */
export interface TraySpecimen {
  /** A stable key for the kind's persistent records (the world's entity; a still's index). */
  readonly key: number;
  readonly type: string;
  readonly kind: ObjectKind;
  /** The object's own size — the size its kind draws it at (the widget's `defaultSize`). */
  readonly natural: { readonly w: number; readonly h: number };
  /** Where it hangs, board px (x from the drawer's left edge, y down from the board's top at scroll 0): its `Position` and `Size`. */
  readonly rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  readonly props: Readonly<Record<string, unknown>>;
  /** Layout metadata from the entry. Mounting hardware is not rendered. */
  readonly accessory: TrayAccessory;
  readonly pegs: readonly (readonly [number, number])[];
  readonly label: string;
  /** K5b (D-K5b.3): its kind's desk state, when its entry draws it with it (`tray.local`) — the face that lives there. */
  readonly local?: unknown;
  /** A per-specimen asset (a still's committed raster — the oracle's; the product's writing pins its own). */
  readonly asset?: unknown;
}

/** One specimen this frame: its kind's record under its own view block, where it is on screen, and its tag. */
export interface TraySpecimenFrame {
  readonly type: string;
  /** The kind's registry name, and the record its `record` made for this frame. */
  readonly kind: string;
  readonly record: unknown;
  readonly key: number;
  /** Its slot's camera: the drawer's, scaled about it. */
  readonly view: View & { readonly dpr: number };
  readonly grid: GridConfig;
  /** Its rect on screen, CSS px. */
  readonly screen: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  /** Its OBJECT as drawn on screen (the kernel's fit inside the hang), CSS px (K5b — what a take grabs, where one put back lands). */
  readonly object: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly label: string;
}

/**
 * The drawer this frame, as its flux drew it: the rect and the SHOWN scroll (the band in it) — and a host's foot inset (I21), when it has
 * one; the board's shape (I64 — its corners and its edge, `shapeOf`), when it is not the hardboard's; the lay's band (I64 — its left
 * edge on screen, where the specimens hang from, `drawerLay`), when the board runs edge to edge.
 */
export interface TrayDrawn {
  readonly rect: DrawerRect;
  readonly scroll: number;
  readonly foot?: number;
  readonly shape?: Pick<TrayShape, "radius" | "edge">;
  readonly lay?: { readonly x: number; readonly w: number };
}

/** What building the frames needs of the desk: the view, the theme, the root's grid, the kinds' looks, each specimen's hover lift (0 … 1). */
export interface TraySpecimenEnv {
  readonly view: { readonly width: number; readonly height: number; readonly dpr: number };
  readonly theme: GroundTheme;
  readonly grid: GridConfig;
  readonly looks: ReadonlyMap<string, unknown>;
  readonly lift: (type: string) => number;
  /**
   * THE KIND BOUNDARY (petition I24, faults.ts): a MISSING kind's specimen is recorded as the missing face, and a kind whose `resolve`
   * or `record` throws here takes a strike and its specimen is left out of this frame. Absent (the oracle's stills): a throw is the caller's.
   */
  readonly faults?: KindFaults;
}

/**
 * One specimen's or carried copy's record by its kind, through the boundary: the missing face for a missing kind; the kind's own
 * record otherwise — or, when it throws under a boundary, a strike and `undefined` (the frame goes on without it).
 */
function recordOf(kind: ObjectKind, ctx: ObjectContext, faults: KindFaults | undefined): unknown {
  if (faults === undefined) return kind.record(kind.resolve(ctx), ctx);
  if (faults.missing(kind.name)) return missingFace(ctx.rect, ctx.theme, ctx.flux.fade);
  try { return kind.record(kind.resolve(ctx), ctx); } catch (err) { faults.strike(kind.name, "record", err, ctx.entity); return undefined; }
}

/**
 * The FACE the specimens show through: the outline inside the board's edge (the arris — design-018 §2: nothing hangs over it), its foot
 * past the view's, its top the HEADER's foot (design-018 R4: `DRAWER.header` under the edge, where nothing of them shows — the bar's
 * chips lie there) — with NO feather (design-018 rev 5): a specimen is opaque to the clip's top, and the VEIL (tray.wgsl `tray_veil`)
 * lays the plain board over it there — whole in the header, fading out over `DRAWER.fade` — so it fades into the board and never
 * turns see-through over a hole (R1–R4's feather let the holes show through it). (Its top corners keep the arris's inner radius, under
 * the veil's whole.) A host's `foot` inset (I21) ends it that far above the board's bottom edge, the veil's foot quad over it there. The
 * edge and the corners are the board's (`shape`, I64 — the walnut's 2 px edge and its corners; the hardboard's arris by default).
 */
export function faceClip(rect: DrawerRect, vh: number, foot = 0, shape: Pick<TrayShape, "radius" | "edge"> = { radius: DRAWER.radius, edge: DRAWER.arris }): PortalClip {
  const a = shape.edge;
  const x0 = rect.x + a;
  const x1 = rect.x + rect.w - a;
  const y0 = rect.y + a + DRAWER.header;
  const y1 = foot > 0 ? rect.y + rect.h - foot : Math.max(vh, rect.y + rect.h) + shape.radius;
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, r: Math.max(shape.radius - a, 0) };
}

/** The tray's grid: the root's with no gobo dapple (D-K3.6 — the drawer lies above the desk; the wind would wake it). */
export function trayGrid(grid: GridConfig): GridConfig {
  return { ...grid, mat: { ...grid.mat, gobo: { ...grid.mat.gobo, opacity: 0 } } };
}

/** How high over a specimen the board's lamp stands, in the specimen's own units per its size — far enough that its light is the lamp's direction. */
const LAMP_FAR = 40;

/** The board's lamp over a point, in the specimen's own units: along the HOME lamp's direction, far off (its light parallel, as the board's is). */
function lampOver(cx: number, cy: number, size: number): Lamp {
  const L = TRAY_LOOK.lamp;
  const h = LAMP_FAR * size;
  return { x: cx + (L[0] / L[2]) * h, y: cy + (L[1] / L[2]) * h, h };
}

/**
 * The specimens this frame: each culled where it cannot show (its rect and its reach outside the face), else resolved and recorded by
 * its OWN kind — its object at its natural size, centred on its world origin, under the drawer's camera scaled about it — with the
 * board's lamp, the tray's grid, the kind's look, its hover (the kinds' `lift`, a share of the hold's, and `hover`), no local and no
 * asset (a specimen writes nothing into a kind's state on the desk) — unless its entry draws it with its kind's desk state (K5b, D-K5b.3:
 * `tray.local` — a note's writing, a print's pictures), whose records the reflector lets go of as the specimen goes.
 */
export function specimenFrames(specimens: readonly TraySpecimen[], drawn: TrayDrawn, env: TraySpecimenEnv): TraySpecimenFrame[] {
  const out: TraySpecimenFrame[] = [];
  const P = DRAWER.pitch;
  const grid = trayGrid(env.grid);
  const { width, height, dpr } = env.view;
  const face = faceClip(drawn.rect, height, drawn.foot, drawn.shape);
  // a specimen's board x is from the lay's left edge (I64: the drawer's own, unless the board runs edge to edge)
  const lx = drawn.lay?.x ?? drawn.rect.x;
  for (const s of specimens) {
    const x0 = lx + s.rect.x;
    const y0 = drawn.rect.y + s.rect.y - drawn.scroll;
    const reach = P * 2;
    if (y0 + s.rect.h + reach < face.cy - face.hy || y0 - reach > Math.min(height, face.cy + face.hy)) continue;
    // the kernel's fit (K5b — core's grab point reads the same law): the smaller ratio, centred in the hang
    const fit = specimenFit(s.rect, s.natural);
    const zoom = fit.zoom;
    const cx = x0 + s.rect.w / 2;
    const cy = y0 + s.rect.h / 2;
    const view = { camX: -cx / zoom, camY: -cy / zoom, zoom, width, height, dpr };
    const h = Math.min(Math.max(env.lift(s.type), 0), 1);
    const ctx: ObjectContext = {
      entity: s.key as ObjectContext["entity"],
      rect: { cx: 0, cy: 0, w: s.natural.w, h: s.natural.h },
      props: s.props,
      flux: { lift: TRAY_LOOK.hoverLift * h, hover: h, ring: 0, fade: 1 },
      look: env.looks.get(s.kind.name),
      theme: env.theme,
      lamp: lampOver(0, 0, Math.max(s.natural.w, s.natural.h)),
      view,
      grid,
      dt: 0,
      ...(s.local !== undefined ? { local: s.local } : {}),
      ...(s.asset !== undefined ? { asset: s.asset } : {}),
    };
    const record = recordOf(s.kind, ctx, env.faults);
    if (record === undefined) continue;
    out.push({
      type: s.type, kind: s.kind.name, record, key: s.key, view, grid,
      screen: { x0, y0, x1: x0 + s.rect.w, y1: y0 + s.rect.h },
      object: { x0: lx + fit.x, y0: drawn.rect.y + fit.y - drawn.scroll, x1: lx + fit.x + fit.w, y1: drawn.rect.y + fit.y + fit.h - drawn.scroll },
      label: s.label,
    });
  }
  return out;
}

/** A carried object this frame (K5b — tray/carry.ts): its kind's record under its pose's view, the slot it is drawn in, where it is on screen. */
export interface TrayCarriedFrame {
  /** Its slot's key in `TraySlots` — one per type, apart from the specimens' (a copy and its specimen draw in the same frame). */
  readonly slot: string;
  readonly type: string;
  readonly kind: string;
  readonly record: unknown;
  readonly key: number;
  readonly view: View & { readonly dpr: number };
  readonly grid: GridConfig;
  readonly phase: CarryPose["phase"];
  /** The insert ghost it presents (absent: the lifted copy). */
  readonly ghost?: number;
  /** Its object's rect on screen, CSS px. */
  readonly screen: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
}

/** What a carried pose is drawn from: its kind, its rect in its own units (the world's for a ghost — top-left; its natural size about the origin for a copy), its props, its key, the desk's lamp in those units, the kind's desk state. */
export interface TrayCarriedSource {
  readonly kind: ObjectKind;
  readonly rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  readonly props: Readonly<Record<string, unknown>>;
  readonly key: number;
  readonly lamp: Lamp;
  readonly local?: unknown;
}

/** The slot a carried type draws in. */
export const carrySlot = (type: string): string => `carry:${type}`;

/**
 * A carried pose as its kind records it: its view (`carryView` — the object's grab point at the pose's pivot, at its scale), the tray's
 * grid (no dapple: it lies above the desk, D-K3.6), the pose's lift, the desk's lamp where the object is — so the copy lifted off the
 * board and the ghost it becomes are lit alike, and coincide at the hand-off. Through the boundary (`env.faults`, petition I24): a
 * missing kind's copy is the missing face; a kind that throws here takes a strike and the copy is not drawn this frame (undefined).
 */
export function carriedFrame(pose: CarryPose, src: TrayCarriedSource, env: Omit<TraySpecimenEnv, "lift">): TrayCarriedFrame | undefined {
  const v = carryView(pose, src.rect);
  const view = { camX: v.camX, camY: v.camY, zoom: v.zoom, width: env.view.width, height: env.view.height, dpr: env.view.dpr };
  const grid = trayGrid(env.grid);
  const r = src.rect;
  const ctx: ObjectContext = {
    entity: src.key as ObjectContext["entity"],
    rect: { cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: r.w, h: r.h },
    props: src.props,
    flux: { lift: pose.lift, hover: 0, ring: 0, fade: 1 },
    look: env.looks.get(src.kind.name),
    theme: env.theme,
    lamp: src.lamp,
    view,
    grid,
    dt: 0,
    ...(src.local !== undefined ? { local: src.local } : {}),
  };
  const record = recordOf(src.kind, ctx, env.faults);
  if (record === undefined) return undefined;
  const x0 = (r.x - v.camX) * v.zoom;
  const y0 = (r.y - v.camY) * v.zoom;
  return {
    slot: carrySlot(pose.type), type: pose.type, kind: src.kind.name, record, key: src.key, view, grid, phase: pose.phase,
    ...(pose.ghost !== undefined ? { ghost: pose.ghost } : {}),
    screen: { x0, y0, x1: x0 + r.w * v.zoom, y1: y0 + r.h * v.zoom },
  };
}

/** The presentation every specimen's slot is drawn through: whole, clipped to the face. */
export function facePresent(drawn: TrayDrawn, vh: number): Presentation {
  return { opacity: 1, portal: faceClip(drawn.rect, vh, drawn.foot, drawn.shape) };
}

/**
 * THE TRAY'S SLOTS (the GPU half): one per specimen type, each its own view block (the mat spawned from the root's — K-L3) and its kind's
 * pass: SPAWNED from the root's (its buffers on the shared pipelines), or — a composite kind, root only by D-D18 (its spawned pass draws
 * nothing) — made from the kind's program on the slot's mat, once, the first time the tray shows one (`warm`; async, so the specimen
 * shows from the frame after it is made — `onReady` asks for that frame). Freed with the ground.
 */
export class TraySlots {
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly root: SlotSet;
  private readonly programs: ReadonlyMap<string, KindProgram>;
  private readonly slots = new Map<string, SlotSet>();
  private readonly making = new Set<string>();
  private disposed = false;

  constructor(device: GPUDevice, format: GPUTextureFormat, root: SlotSet, programs: readonly KindProgram[]) {
    this.device = device;
    this.format = format;
    this.root = root;
    this.programs = new Map(programs.map((p) => [p.name, p] as const));
  }

  /** The slot of a specimen `type` of kind `kind`: spawned at once for a kind that spawns; undefined while a composite kind's pass is made. */
  get(type: string, kind: string): SlotSet | undefined {
    const had = this.slots.get(type);
    if (had !== undefined) return had;
    const own = this.root.kinds.get(kind);
    if (own === undefined || own.composite === true) return undefined;
    const mat = this.root.mat.spawn();
    const slot: SlotSet = { mat, kinds: new Map<string, SlotKind>([[kind, { ...own, pass: spawnInside(this.root, own, mat) }]]) };
    this.slots.set(type, slot);
    return slot;
  }

  /** Make the passes of the composite kinds among `wanted` ([type, kind]) not made yet; `onReady` when each is (a frame is due). */
  warm(wanted: readonly (readonly [string, string])[], onReady: () => void): void {
    for (const [type, kind] of wanted) {
      if (this.slots.has(type) || this.making.has(type)) continue;
      const own = this.root.kinds.get(kind);
      const program = this.programs.get(kind);
      if (own?.composite !== true || program === undefined) continue;
      this.making.add(type);
      const mat = this.root.mat.spawn();
      void program.create(this.device, this.format, mat).then((pass) => {
        this.making.delete(type);
        // disposed meanwhile — or the kind went MISSING (petition I24: the root's entry is no longer its pass): the pass is let go
        if (this.disposed || this.root.kinds.get(kind)?.pass !== own.pass) { pass.dispose(); mat.dispose(); return; }
        this.slots.set(type, { mat, kinds: new Map<string, SlotKind>([[kind, { ...own, pass }]]) });
        onReady();
      }, (err: unknown) => { this.making.delete(type); mat.dispose(); console.error(`desk: the tray's ${kind} pass could not be made`, err); });
    }
  }

  /** Every composite kind's pass among `wanted`, made now — a still's host (the oracle) waits for them. */
  async ready(wanted: readonly (readonly [string, string])[]): Promise<void> {
    let pending = 0;
    await new Promise<void>((resolve) => {
      this.warm(wanted, () => { pending -= 1; if (pending <= 0) resolve(); });
      pending = this.making.size;
      if (pending === 0) resolve();
    });
    for (const [type, kind] of wanted) this.get(type, kind);
  }

  /**
   * Each slot's passes let go of what they make again at their next draw when none of their objects was drawn within `ms` (D-K6a.3
   * — the notebook's and the calendar's layers, a few seconds after the drawer shuts); asked every tick, drawing or not.
   */
  idle(ms: number = LAYER_IDLE_MS): void {
    const b = this.root.boundary;
    for (const s of this.slots.values()) {
      for (const k of s.kinds.values()) {
        if (b === undefined) { k.pass.idle?.(ms); continue; }
        try { k.pass.idle?.(ms); } catch (err) { b.threw(k.name, "idle", err); }   // the kind's (M24 LT3): the others let go as ever
      }
    }
  }

  /** When `idle` next lets a layer go — the soonest slot's (K7a: the host's registered time wake); ∞ — nothing to let go. */
  idleAt(ms: number = LAYER_IDLE_MS): number {
    const b = this.root.boundary;
    let t = Number.POSITIVE_INFINITY;
    for (const s of this.slots.values()) {
      for (const k of s.kinds.values()) {
        if (b === undefined) { t = Math.min(t, k.pass.idleAt?.(ms) ?? Number.POSITIVE_INFINITY); continue; }
        try { t = Math.min(t, k.pass.idleAt?.(ms) ?? Number.POSITIVE_INFINITY); } catch (err) { b.threw(k.name, "idleAt", err); }
      }
    }
    return t;
  }

  /**
   * Kind `name` went MISSING (petition I24 — the ground's quarantine): its entry in every slot made so far becomes the desk's missing
   * faces on the slot's mat (a slot made from now on spawns the root's entry, which is already the face's). Returns the passes the
   * entries held; the ground lets them go.
   */
  quarantine(name: string, faces: MissingFaces | undefined): KindPass[] {
    const gone: KindPass[] = [];
    for (const s of this.slots.values()) { const p = swapToMissing(s, name, faces); if (p !== undefined) gone.push(p); }
    return gone;
  }

  /** The slots made so far (a rig's witness). */
  get size(): number { return this.slots.size; }

  dispose(): void {
    this.disposed = true;
    for (const s of this.slots.values()) { s.mat.dispose(); for (const k of s.kinds.values()) k.pass.dispose(); }
    this.slots.clear();
  }
}
