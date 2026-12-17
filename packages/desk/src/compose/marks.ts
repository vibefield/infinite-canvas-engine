// The desk's MARKS from the world (design-015 §7, stratum 5; D4a) — the builder's chrome half. FACTS are
// the world's, read and never written: `Selected`, `Locked`, `Grab`, `Resizable` (the builder caches
// them per entity), core's snap chrome (`GuideLine { axis, at }` · `SpacingBar`, pooled runtime entities
// the snap system keeps), the marquee's out-of-ECS preview (`MarqueeBuffer`, handed in by the host), the
// mouse pointer's screen point, the gestures (`Camera.gesturing`, an active `Drag`). FLUX is here, per
// entity and for the desk, stepped by the frame's dt and snapped at its ends (B7's trap): each object's
// lock-on (180 ms, eased on `--vf-ease-lift` by the layout) and presence (in and out over 120 ms); several's
// union (220 ms) and presence (120 ms); the vellum's fold onto the union (240 ms, island ease) when the
// marquee lets go; the laser's strike (160 ms) on a NEW alignment; the tape pressed (240 ms, the second
// strip 60 ms later) and lifted (160 ms); and the tape's GIVE — a drag that meets a taped object shivers
// it 2.2 px for 360 ms and settles (*Marks on the Mat*: "a taped object refuses a drag with a 2 px give";
// D2a-core already refuses the move itself): core's move meets the tape here, and a kind that carries itself
// (the print, D3w) tells the collector of the drag it refused (`refused`). `assembleMarks` (marks/assemble.ts)
// turns it all into the frame's marks — the oracle's stills run through the same rule. Nothing here writes
// the world.

import {
  type ActChoice,
  Camera,
  Captures,
  defineQuery,
  Drag,
  Editing,
  GestureActive,
  GuideLine,
  type HeldGlyph,
  isSwatch,
  LocalPointer,
  type MenuActionDef,
  type MenuActionState,
  menuActionsFor,
  Locked,
  type MarqueeBuffer,
  Pointer,
  PointerScreen,
  RoutedMove,
  Selected,
  SpacingBar,
  type Entity,
  type World,
} from "@ice/core";
import { assembleMarks, type MarkedObject } from "../marks/assemble";
import type { HeldToolDef, HeldToolState } from "../kinds/world";
import type { RangeBox } from "../kit/editor";
import { laserKey, type WorldBar, type WorldGuide } from "../marks/laser";
import { type MarkBox, type MarkFrame, type MarksInput, selectionBox } from "../marks/layout";
import { MARKS } from "../theme";

/** One object as the builder hands it to the marks: its drawn frame and rect (world), the facts it cached. */
export interface MarkRow {
  readonly entity: Entity;
  readonly frame: MarkFrame;
  /** ICE's rect: Position (top-left) + Size, world units. */
  readonly rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly selected: boolean;
  readonly locked: boolean;
  readonly grabbed: boolean;
  readonly resizable: boolean;
}

/** What the selection menu is placed from (the desk handle publishes it): the marks' box around the selection ON SCREEN, CSS px. */
export interface SelectionAnchor {
  /** The brackets' box (6 out) for one object, the union's (10 out) for several — null when nothing is selected. */
  readonly box: MarkBox | null;
  readonly count: number;
  /** Every selected object is taped (the menu offers "Lift the tape"). */
  readonly locked: boolean;
  /** A gesture is on (a drag, a vellum, a pan, a pinch): the menu steps aside. */
  readonly gesturing: boolean;
  /**
   * A note is being written (core's `Editing` — the one focused editor, D2c), or the one editor is lent to a part whose lease names an
   * object of the selection (`EditorLease.entity`, petition I60 — an ink part stamps no `Editing`; the desk layer adds it): the menu
   * steps aside as for a gesture — unless it comes to the words selected there (`words`, petition I60); the brackets stay.
   */
  readonly editing: boolean;
  /** The view it was placed in, CSS px, and whether the rulers are printed (the menu flips below their band). */
  readonly view: { readonly width: number; readonly height: number };
  readonly rulers: { readonly margin: number; readonly band: number } | null;
  /** An object is IN HAND (design-015 §8, D4b): the menu travels to the foot and becomes the held bar — Send · the kind's tools · Done. Absent = nothing held. */
  readonly held?: HeldAnchor;
  /**
   * The selection's KIND ACTS (K8a — its types' `defineObject({ menu })`): those every selected object's type declares, as plain data
   * (the op stays on the type — the menu runs one through `ops.runMenuAction`). Absent: none (nothing selected declares any). Never a
   * words act (petition I60 — those are `words.menu`'s).
   */
  readonly menu?: readonly MenuSlot[];
  /**
   * The WORDS selected while a part is written (petition I60 — "the selection bar comes to the words"): present while the one editor is
   * lent to an object's part — the object its lease names (`EditorLease.entity`), else the one being written (core's `Editing`) — the
   * range is not empty and the part can say where it lies (its lease's `rangeBox`), and no press the editor claimed is down (the bar
   * waits for the release), nothing is in hand and the drawer is shut. Absent otherwise.
   */
  readonly words?: WordsAnchor;
  /**
   * A CARET's place while a part is written and NO words are selected (petition I60 — a host's right-click rows at a caret: Paste,
   * Select all): present while the one editor is lent to an object's part (as for `words`), the range is empty, the lease says where
   * its caret stands (`EditorLease.caretBox`), no press the editor claimed is down, nothing is in hand and the drawer is shut. Never
   * together with `words`. Absent otherwise.
   */
  readonly caret?: CaretAnchor;
}

/** A caret's place on screen (petition I60): its box through the camera (CSS px, as `box` — as wide as the part said, the line's height), its object, its text index. */
export interface CaretAnchor {
  readonly box: MarkBox;
  readonly entity: Entity;
  readonly at: number;
}

/**
 * The words the menu comes to (petition I60): where they are on screen, whose they are, which they are, and what the object's kind
 * offers for them — plain data; the ops stay on the type (`ops.runMenuAction(id, taken?, { range: { entity, from, to } })`).
 */
export interface WordsAnchor {
  /** The words' box on screen, CSS px (as `box`): the part's world box (`rangeBox`) through the camera — it follows a pan and a zoom. */
  readonly box: MarkBox;
  /** The object being written: the one the lease names (`EditorLease.entity`), else the one core's `Editing` marks. */
  readonly entity: Entity;
  /** The range selected, text indices of the lent text: `from` < `to`. */
  readonly from: number;
  readonly to: number;
  /**
   * The object's WORDS acts (`on: "words"`) as slots, each as it stands for the range (its `state` and `choices` read over it, I61 and
   * I62): disabled, a toggle's `pressed`, its choices now with the current one marked.
   */
  readonly menu: readonly MenuSlot[];
}

/**
 * The hand as the menu takes it (D4b): the kind's tools that take a slot in the bar (its `open.tools`, D3t-a: live), the mode
 * in hand (core's `HeldTool` — the one slot marked), whether the object is flying home (the bar hides) and whether the pickup
 * has settled.
 */
export interface HeldAnchor {
  readonly tools: readonly HeldSlot[];
  readonly active: string;
  readonly landing: boolean;
  readonly settled: boolean;
  /**
   * The held bar's TRAVEL (M1), ms, as the host set it (`deskLayer({ hold: { travelMs } })`, petition I20): the bar travels to the
   * foot over it and back. Absent — the host set none — the bar keeps its own.
   */
  readonly travelMs?: number;
  /** The kind's WORD in hand (petition I22 — its `open.readout`): "Page 2", "September". Absent — the kind says none (or none now). */
  readonly readout?: string;
}

/** A kind's act as the selection menu shows it (K8a): plain data — the op stays on the widget type (`ops.runMenuAction`). */
export interface MenuSlot {
  readonly id: string;
  /** Its name as its kind says it NOW (petition I61), else the declared one. */
  readonly label: string;
  readonly glyph?: HeldGlyph;
  readonly keys?: string;
  /** A colour the slot shows instead of its glyph (a phone's finish), CSS — what its kind says now (petition I61). */
  readonly swatch?: string;
  /**
   * `false`: its kind says the act is DISABLED now (petition I61): the menu shows it dim and `aria-disabled`, and
   * `ops.runMenuAction` does nothing for it — its press, its key. Absent: live.
   */
  readonly enabled?: false;
  /**
   * The act is a CHOICE (petition I62): its choices now, plain data — the host draws them as rows (the current one marked, a field
   * under a taken row) and takes one through `ops.runMenuAction(id, taken)`. Absent: one op.
   */
  readonly choices?: readonly ActChoice[];
  /**
   * A TOGGLE's state now (petition I60 — its kind's `state`, `MenuActionState.pressed`): `true` on, `false` off — present whenever the
   * kind says it, so a host shows `aria-pressed` and tells a toggle from a plain act. Absent: not a toggle (or nothing said).
   */
  readonly pressed?: boolean;
}

/**
 * An act's choices with the KIND's colours (petition I67 — `ObjectKind.choiceSwatches`): each choice that says no swatch of its own takes
 * the one the kind's look names for it (`<act>.<choice>`). The very array when nothing is filled, or there is none.
 */
export function swatched(act: string, choices: readonly ActChoice[] | undefined, colours: Readonly<Record<string, string>>): readonly ActChoice[] | undefined {
  if (choices === undefined || !choices.some((c) => c.swatch === undefined && isSwatch(colours[`${act}.${c.id}`]))) return choices;
  return choices.map((c) => {
    const css = colours[`${act}.${c.id}`];
    return c.swatch === undefined && isSwatch(css) ? { ...c, swatch: css } : c;
  });
}

/** A selection's kind acts as the menu's slots (K8a): every act its types all declare (core's `menuActionsFor`), as plain data. */
export function menuSlots(
  acts: readonly MenuActionDef[],
  stateOf?: (act: MenuActionDef) => MenuActionState | undefined,
  choicesOf?: (act: MenuActionDef) => readonly ActChoice[] | undefined,
): MenuSlot[] {
  return acts.map((a) => {
    // what its kind says of it NOW (petition I61): disabled, another glyph, another label, a swatch; and its choices (I62)
    const now = stateOf?.(a);
    const choices = choicesOf?.(a);
    const glyph = now?.glyph ?? a.glyph;
    return {
      id: a.id,
      label: now?.label ?? a.label,
      ...(glyph !== undefined ? { glyph } : {}),
      ...(a.keys !== undefined ? { keys: a.keys } : {}),
      ...(now?.swatch !== undefined ? { swatch: now.swatch } : {}),
      ...(now?.enabled === false ? { enabled: false as const } : {}),
      ...(choices !== undefined ? { choices } : {}),
      ...(now?.pressed !== undefined ? { pressed: now.pressed } : {}),
    };
  });
}

/**
 * The anchor with the selection's KIND ACTS (K8a): every act all the selected objects' types declare (`menuOf` reads an object's
 * type's `menu`), as the menu's slots — the anchor unchanged when nothing is selected or no act is shared.
 */
export function withKindActs(
  a: SelectionAnchor,
  selected: readonly Entity[],
  menuOf: (e: Entity) => readonly MenuActionDef[],
  stateOf?: (act: MenuActionDef) => MenuActionState | undefined,
  choicesOf?: (act: MenuActionDef) => readonly ActChoice[] | undefined,
): SelectionAnchor {
  if (a.count === 0) return a;
  const menu = menuSlots(menuActionsFor(selected, menuOf), stateOf, choicesOf);
  return menu.length === 0 ? a : { ...a, menu };
}

/**
 * The WORDS as the anchor carries them (petition I60): the part's world box through the camera — CSS px, as the selection's `box` —
 * the range, and the object's words acts (`acts`, its type's `on: "words"` ones) as slots, `stateOf` and `choicesOf` reading each for
 * the range. Undefined when the part says no box for it, or one that is not a finite box.
 */
export function wordsAnchor(input: {
  readonly entity: Entity;
  readonly from: number;
  readonly to: number;
  readonly box: RangeBox | undefined;
  readonly cam: { readonly x: number; readonly y: number; readonly zoom: number };
  readonly acts: readonly MenuActionDef[];
  readonly stateOf?: (act: MenuActionDef) => MenuActionState | undefined;
  readonly choicesOf?: (act: MenuActionDef) => readonly ActChoice[] | undefined;
}): WordsAnchor | undefined {
  const b = input.box;
  if (b === undefined || ![b.x, b.y, b.w, b.h].every(Number.isFinite) || b.w < 0 || b.h < 0) return undefined;
  const { cam } = input;
  const z = cam.zoom;
  return {
    box: { x0: (b.x - cam.x) * z, y0: (b.y - cam.y) * z, x1: (b.x + b.w - cam.x) * z, y1: (b.y + b.h - cam.y) * z },
    entity: input.entity, from: input.from, to: input.to,
    menu: menuSlots(input.acts, input.stateOf, input.choicesOf),
  };
}

/** A caret's place as the anchor carries it (petition I60): the part's world box through the camera — undefined for none, or one that is not a finite box. */
export function caretAnchor(input: { readonly entity: Entity; readonly at: number; readonly box: RangeBox | undefined; readonly cam: { readonly x: number; readonly y: number; readonly zoom: number } }): CaretAnchor | undefined {
  const b = input.box;
  if (b === undefined || ![b.x, b.y, b.w, b.h].every(Number.isFinite) || b.w < 0 || b.h < 0) return undefined;
  const { cam } = input;
  const z = cam.zoom;
  return { box: { x0: (b.x - cam.x) * z, y0: (b.y - cam.y) * z, x1: (b.x + b.w - cam.x) * z, y1: (b.y + b.h - cam.y) * z }, entity: input.entity, at: input.at };
}

/**
 * A tool's slot as the bar shows it: plain data (the op stays on the widget type — the bar uses a tool through `ops.useHeldTool`).
 * Its `label` and `glyph` are what its kind says NOW (petition I49 — the tool's `state`, read each time the anchor is recomposed),
 * else the declared ones.
 */
export interface HeldSlot {
  readonly id: string;
  readonly label: string;
  /** `mode` · `action`; absent = declared only (dim). */
  readonly kind?: "mode" | "action";
  readonly hint?: string;
  /** Its glyph (core's `HeldGlyph`, K8a): a name of the bar's set, or the tool's own drawing (`{ path }`) — plain data either way. */
  readonly glyph?: HeldGlyph;
  /** A colour the slot shows instead of its glyph (a marker's ink), CSS. */
  readonly swatch?: string;
  /**
   * `false`: its kind says the tool is DISABLED now (petition I49 — ‹ back with no history): the bar shows it dim and `aria-disabled`,
   * and `ops.useHeldTool` does nothing for it — its press, its keys. Absent: live.
   */
  readonly enabled?: false;
  /** The action is a CHOICE (petition I62): its choices now, plain data, taken through `ops.useHeldTool(id, taken)`. Absent: one op. */
  readonly choices?: readonly ActChoice[];
  /**
   * A SWITCH's state now (petition I67 — its kind's `state`, `HeldToolState.pressed`): `true` on, `false` off — present whenever the kind
   * says it. A mode says none: the mode in hand is `HeldAnchor.active`. Absent: not a switch (or nothing said).
   */
  readonly pressed?: boolean;
}

/**
 * The slots a kind's tools take in the bar: every tool not keys-only, as plain data, its swatch from the kind's look — and what its
 * kind says of it NOW (petition I49 — `stateOf`: the tool's `state`, read by the caller with the kind's desk state): disabled, another
 * glyph, another label.
 */
export function heldSlots(
  tools: readonly HeldToolDef[],
  swatches: Readonly<Record<string, string>> = {},
  stateOf?: (tool: HeldToolDef) => HeldToolState | undefined,
  choicesOf?: (tool: HeldToolDef) => readonly ActChoice[] | undefined,
): HeldSlot[] {
  return tools.filter((t) => t.bar !== false).map((t) => {
    const now = stateOf?.(t);
    const choices = choicesOf?.(t);
    const glyph = now?.glyph ?? t.glyph;
    return {
      id: t.id, label: now?.label ?? t.label,
      ...(t.kind !== undefined ? { kind: t.kind } : {}),
      ...(t.hint !== undefined ? { hint: t.hint } : {}),
      ...(glyph !== undefined ? { glyph } : {}),
      ...(swatches[t.id] !== undefined ? { swatch: swatches[t.id] as string } : {}),
      ...(now?.enabled === false ? { enabled: false as const } : {}),
      ...(choices !== undefined ? { choices } : {}),
      ...(now?.pressed !== undefined ? { pressed: now.pressed } : {}),
    };
  });
}

export interface MarksFrameInput {
  readonly rows: readonly MarkRow[];
  readonly cam: { readonly x: number; readonly y: number; readonly zoom: number };
  readonly view: { readonly width: number; readonly height: number; readonly dpr: number };
  readonly dt: number;
  readonly night: boolean;
  readonly rulers: { readonly margin: number; readonly band: number } | null;
}

export interface MarksCollector {
  /** PULL what the marks read outside the builder's journal — the snap's chrome, the vellum, a drag meeting tape, the gestures; true when any changed (a wake). */
  changed(): boolean;
  /** This frame's marks: the clocks stepped by `dt`, the state assembled. */
  frame(input: MarksFrameInput): MarksInput;
  /** A clock still moves: the next frame paints too. */
  live(): boolean;
  /** The tape's give on an entity this frame, CSS px along x (0 at rest) — the builder shifts the object by it. */
  giveOf(e: Entity): number;
  /**
   * A drag refused on `e` outside core's move — a print's own carry (D3w: a print is not core-movable, so no core drag of
   * it ever meets the tape here): a taped `e` gives, as a core drag meeting tape makes it give. The next `changed()` wakes.
   */
  refused(e: Entity): void;
  /** The selection menu's anchor, as of the last frame. */
  anchor(): SelectionAnchor;
  dispose(): void;
}

interface Clocks { lockT: number; lockA: number; selected: boolean; tapeT: number; tapeA: number; locked: boolean; give: number }

const guidesQ = defineQuery([GuideLine]);
const barsQ = defineQuery([SpacingBar]);
const dragsQ = defineQuery([Drag, GestureActive]);
const movesQ = defineQuery([Drag, GestureActive, RoutedMove]);
const pointersQ = defineQuery([Pointer, LocalPointer, PointerScreen]);
const selectedQ = defineQuery([Selected]);
const editingQ = defineQuery([Editing]);

const NO_ANCHOR: SelectionAnchor = { box: null, count: 0, locked: false, gesturing: false, editing: false, view: { width: 0, height: 0 }, rulers: null };
const step = (x: number, to: number, dt: number, ms: number): number => (to > x ? Math.min(to, x + (dt * 1000) / ms) : Math.max(to, x - (dt * 1000) / ms));

export function createMarksCollector(world: World, opts: { readonly marquee?: () => MarqueeBuffer | undefined } = {}): MarksCollector {
  const C = MARKS.clocks;
  const clocks = new Map<Entity, Clocks>();
  let unionT = 1;
  let unionA = 0;
  let several = false;
  let fold: { rect: MarkBox; t: number } | null = null;
  let strike = 0;
  let key = "";
  let lastMarquee: MarkBox | null = null;   // the vellum's last rect on screen (what a fold starts from)
  let snapshot = "";
  let live = false;
  let anchor: SelectionAnchor = NO_ANCHOR;
  const seenDrags = new Set<Entity>();
  let mouse: Entity | undefined;

  const pointerScreen = (): { x: number; y: number } | null => {
    if (mouse === undefined || !world.isAlive(mouse)) {
      mouse = undefined;
      world.query(pointersQ).each((b) => { for (const r of b) { const p = b.entity(r); if (world.read(p, Pointer).device === "mouse") mouse = p; } });
    }
    const s = mouse === undefined ? undefined : world.get(mouse, PointerScreen);
    return s === undefined ? null : { x: s.x, y: s.y };
  };
  const readGuides = (): { guides: WorldGuide[]; bars: WorldBar[] } => {
    const guides: WorldGuide[] = [];
    const bars: WorldBar[] = [];
    world.query(guidesQ).each((b) => { for (const r of b) { const g = world.read(b.entity(r), GuideLine); guides.push({ axis: g.axis, at: g.at }); } });
    world.query(barsQ).each((b) => { for (const r of b) { const s = world.read(b.entity(r), SpacingBar); bars.push({ axis: s.axis, from: s.from, to: s.to, perp: s.perp, gap: s.gap }); } });
    return { guides, bars };
  };
  const clockOf = (e: Entity): Clocks => {
    let c = clocks.get(e);
    if (c === undefined) { c = { lockT: 0, lockA: 0, selected: false, tapeT: 0, tapeA: 0, locked: false, give: -1 }; clocks.set(e, c); }
    return c;
  };
  /** A taped object met by a drag gives: its clock from 0. */
  const give = (e: Entity): void => { if (!world.hasTag(e, Locked)) return; clockOf(e).give = 0; live = true; };
  /** A refusal a host told of since the last `changed()` (a print's carry). */
  let told = false;
  /** A drag that meets tape: every taped object it would carry — the one it grabbed, and the selection it grabbed into — gives. */
  const meetTape = (rec: Entity): void => {
    const grabbed = world.getRelation(rec, Captures);
    if (grabbed === undefined || !world.isAlive(grabbed)) return;
    if (world.hasTag(grabbed, Selected)) {
      world.query(selectedQ).each((b) => { for (const r of b) give(b.entity(r)); });
    } else give(grabbed);
  };

  return {
    changed() {
      const { guides, bars } = readGuides();
      const m = opts.marquee?.();
      const rect = m?.rect ?? null;
      const cam = world.getResource(Camera);
      let drags = 0;
      world.query(dragsQ).each((b) => { drags += b.count; });
      let editing = 0;
      world.query(editingQ).each((b) => { editing += b.count; });
      // a drag that has just started meets the tape it would carry
      const now = new Set<Entity>();
      world.query(movesQ).each((b) => { for (const r of b) now.add(b.entity(r)); });
      let met = false;
      for (const rec of now) if (!seenDrags.has(rec)) { meetTape(rec); met = true; }
      seenDrags.clear();
      for (const rec of now) seenDrags.add(rec);
      const p = rect === null ? null : pointerScreen();
      const next = `${laserKey(guides, bars)}|${rect === null ? "" : `${rect.x},${rect.y},${rect.w},${rect.h},${m?.hits.length ?? 0},${p?.x ?? ""},${p?.y ?? ""}`}|${drags}|${cam?.gesturing === true ? 1 : 0}|${editing}`;
      const any = next !== snapshot || met || told;
      told = false;
      snapshot = next;
      return any;
    },
    frame(input) {
      const { cam, dt } = input;
      const z = cam.zoom;
      live = false;
      // the snap's facts, and a NEW alignment's strike
      const { guides, bars } = readGuides();
      const k = laserKey(guides, bars);
      if (k !== key) { if (guides.length + bars.length > 0) strike = 1; key = k; }
      if (strike > 0) { strike = step(strike, 0, dt, C.strike); live ||= strike > 0; }
      // the vellum: its world rect while drawn; when it lets go, the fold begins from where it was on screen
      const m = opts.marquee?.();
      const q = m?.rect ?? null;
      const marquee = q === null ? null : { rect: { x0: q.x, y0: q.y, x1: q.x + q.w, y1: q.y + q.h }, pointer: pointerScreen() };
      if (q !== null) { lastMarquee = { x0: (q.x - cam.x) * z, y0: (q.y - cam.y) * z, x1: (q.x + q.w - cam.x) * z, y1: (q.y + q.h - cam.y) * z }; fold = null; }
      else if (lastMarquee !== null) { fold = { rect: lastMarquee, t: 0 }; lastMarquee = null; }
      else if (fold !== null) { fold.t = step(fold.t, 1, dt, C.fold); if (fold.t >= 1) fold = null; }
      live ||= fold !== null;
      // each object's clocks: the lock-on and its presence, the tape's press and lift, the give
      const seen = new Set<Entity>();
      const objects: MarkedObject[] = [];
      let count = 0;
      let allTaped = true;
      for (const row of input.rows) {
        seen.add(row.entity);
        const c = clockOf(row.entity);
        if (row.selected && !c.selected) c.lockT = 0;
        c.selected = row.selected;
        if (row.selected) { c.lockT = step(c.lockT, 1, dt, C.lockOn); c.lockA = step(c.lockA, 1, dt, C.leave); }
        else c.lockA = step(c.lockA, 0, dt, C.leave);
        if (row.locked && !c.locked) c.tapeT = 0;
        c.locked = row.locked;
        const pressEnd = (C.tapePress + C.tapeStagger) / 1000;
        if (row.locked) { c.tapeT = Math.min(c.tapeT + dt, pressEnd); c.tapeA = 1; }
        else c.tapeA = step(c.tapeA, 0, dt, C.tapeLift);
        // the give ends: one more frame, so the object is drawn at rest (its geometry was resolved with this frame's give)
        if (c.give >= 0) { c.give += dt; if (c.give >= C.give / 1000) { c.give = -1; live = true; } }
        live ||= (row.selected && (c.lockT < 1 || c.lockA < 1)) || (!row.selected && c.lockA > 0) || (row.locked && c.tapeT < pressEnd) || (!row.locked && c.tapeA > 0) || c.give >= 0;
        if (row.selected) { count += 1; allTaped &&= row.locked; }
        const press = (row.locked ? [c.tapeT * 1000 / C.tapePress, (c.tapeT * 1000 - C.tapeStagger) / C.tapePress] : [1, 1]) as [number, number];
        objects.push({
          frame: row.frame, rect: row.rect, selected: row.selected, locked: row.locked, moving: row.grabbed, resizable: row.resizable,
          lock: { t: c.lockT, a: c.lockA }, tape: { press: [Math.min(1, Math.max(0, press[0])), Math.min(1, Math.max(0, press[1]))], a: c.tapeA },
        });
      }
      for (const e of clocks.keys()) if (!seen.has(e)) clocks.delete(e);
      // several's union: its lock-on from the moment there are several, its presence in and out
      if (count > 1 && !several) unionT = 0;
      several = count > 1;
      unionT = step(unionT, 1, dt, C.union);
      unionA = step(unionA, several ? 1 : 0, dt, C.unionFade);
      live ||= (several && unionT < 1) || (several ? unionA < 1 : unionA > 0);
      const marks = assembleMarks({ view: input.view, cam, night: input.night, objects, union: { t: unionT, a: unionA }, marquee, fold, guides, bars, strike, ruler: input.rulers });
      // the menu's anchor: the marks' box around the selection as drawn
      let drags = 0;
      world.query(dragsQ).each((b) => { drags += b.count; });
      const frames = objects.filter((o) => o.selected).map((o) => ({ ...o.frame, cx: (o.frame.cx - cam.x) * z, cy: (o.frame.cy - cam.y) * z, hx: o.frame.hx * z, hy: o.frame.hy * z, r: o.frame.r * z }));
      anchor = {
        box: selectionBox(frames), count, locked: count > 0 && allTaped,
        gesturing: drags > 0 || marquee !== null || world.getResource(Camera)?.gesturing === true,
        editing: world.firstOf(editingQ) !== undefined,
        view: { width: input.view.width, height: input.view.height }, rulers: input.rulers,
      };
      return marks;
    },
    live: () => live,
    giveOf(e) {
      const c = clocks.get(e);
      if (c === undefined || c.give < 0) return 0;
      const t = c.give;
      return Math.sin(t * MARKS.give.rate) * MARKS.give.px * (1 - (t * 1000) / C.give);
    },
    refused(e) {
      if (!world.isAlive(e) || !world.hasTag(e, Locked)) return;
      give(e);
      told = true;
    },
    anchor: () => anchor,
    dispose() { clocks.clear(); seenDrags.clear(); },
  };
}
