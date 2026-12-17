/**
 * `<SelectionMenu>` — the desk's selection menu (design-015 §7, *Marks on the Mat*'s "ink bar"; D4a):
 * the ONE piece of DOM beside the focused editor that the desk keeps (design-015 §2's law), in SCREEN
 * space — one element tree, one plain transform, never a camera's. It is placed from the anchor the
 * desk publishes (`source`, structurally the desk handle's `selection`: the marks' box around the
 * selection as DRAWN — the brackets 6 px out, the union 10 px out), 10 px above it, centred; it flips
 * below when it would cross the top ruler's band (or the view's top) and keeps 16 px from the sides.
 * It steps aside for any gesture (a drag, a vellum, a pan, a pinch) — and while a note is being written
 * (the one focused editor has the keys) — in 90 ms, and comes back 200 ms after (180 ms in). Its acts are an app-extensible list: ICE ships Duplicate (gone
 * when the selection is all tape — "a copy of a taped thing is not taped"), Tape it down / Lift the tape,
 * More (every act with its key), and Delete alone past a rule, colourless until the pointer arms it red;
 * an app adds its own (VibeField: Send to agent, first). The glyphs are DESIGN.md §13's drawings and the
 * page's six, inline SVG, currentColor. The ink is the whiteboard tray's (94 % ink, cream glyphs, brass
 * hairlines, the lamp's shadow falling lower left) — CSS custom properties an app may re-point.
 *
 * THE WORDS' ROW (petition I60 — "the selection bar comes to the words"): while the anchor carries words selected in a part being
 * written, with acts for them (`words`), the bar is their row — placed over the words by the same rules, not stepped aside for the
 * writing, a press on it keeping the editor's focus. A words act is a cell, dim while its kind says it is disabled (I61); a TOGGLE is
 * shown pressed — on or off (`aria-pressed`); a CHOICE act's cell swaps the row for its choices (I62's), Back first, the current one
 * marked, a rule where the group changes. A words act runs through the engine with the words as the anchor says them at the press
 * (`ops.runMenuAction(id, taken?, { range })`). The selection's kind acts show a toggle pressed too.
 *
 * `@ice/react` never imports the desk: the source is read structurally, as the ground layer is.
 */
import { heldEntity, Locked, PrefabId, selectedEntities, type CanvasEngine, type Entity } from "@ice/core";
import { type ReactElement, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCanvasEngine } from "./engine-context";

/** A screen rect, CSS px. */
export interface SelectionMenuBox { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/** What the menu is placed from — the desk handle's `selection.anchor()`, mirrored structurally. */
export interface SelectionMenuAnchor {
  /** The marks' box around the selection on screen (null: nothing selected, or none of it drawn). */
  readonly box: SelectionMenuBox | null;
  readonly count: number;
  /** Every selected object is taped. */
  readonly locked: boolean;
  /** A gesture is on: the menu steps aside. */
  readonly gesturing: boolean;
  /** A note is being written (the one focused editor): the menu steps aside as for a gesture. */
  readonly editing?: boolean;
  readonly view: { readonly width: number; readonly height: number };
  /** The rulers printed along the top and left (their margin and band, CSS px), or null. */
  readonly rulers: { readonly margin: number; readonly band: number } | null;
  /**
   * An object is IN HAND (design-015 §8, D4b): the menu travels to the foot of the view and changes role (M1) — one element,
   * not a second toolbar — Send stays first, the kind's tools take the middle, Done ends the bar. `landing`: the object is
   * flying home — the bar steps aside and comes back above the object 200 ms after it lands. `active` (D3t-a): the mode in
   * hand — core's `HeldTool` — the one slot marked. `travelMs` (petition I20): the travel the host set on the desk
   * (`deskLayer({ hold: { travelMs } })`) — the bar travels over it, to the foot and back; absent, `SELECTION_MENU.travelMs`.
   */
  readonly held?: { readonly tools: readonly SelectionMenuTool[]; readonly active?: string; readonly landing: boolean; readonly settled: boolean; readonly travelMs?: number };
  /**
   * The selection's KIND ACTS (design-016 K8a — the desk's `MenuSlot`s, mirrored structurally): what every selected object's type
   * declares (`defineObject({ menu })`); the menu shows them first among its acts and runs one through `ops.runMenuAction`.
   */
  readonly menu?: readonly SelectionMenuAct[];
  /**
   * The WORDS selected in a part being written (petition I60 — the desk's `WordsAnchor`, mirrored structurally): with acts for them
   * (`words.menu` not empty) the bar is their row, placed over `words.box`; absent — or with none — the menu is as before.
   */
  readonly words?: SelectionMenuWords;
}

/** A kind's act as the desk publishes it (its `MenuSlot`, mirrored structurally — K8a): plain data; the op stays on the widget type. */
export interface SelectionMenuAct {
  readonly id: string;
  readonly label: string;
  readonly glyph?: SelectionGlyph;
  readonly keys?: string;
  /** A colour shown instead of the glyph (petition I61 — a phone's finish), as a held marker shows its ink. */
  readonly swatch?: string;
  /** `false`: its kind says the act is DISABLED now (petition I61): shown dim and `aria-disabled`, its press doing nothing. */
  readonly enabled?: false;
  /** The act is a CHOICE (petition I62): pressed, it lists these; taking one runs the act with it. */
  readonly choices?: readonly SelectionMenuChoice[];
  /** A TOGGLE's state (petition I60): shown pressed (`aria-pressed`, on in cream) when true, off when false; absent — not a toggle. */
  readonly pressed?: boolean;
}

/** The WORDS the menu comes to (petition I60 — the desk's `WordsAnchor`, mirrored structurally): their box, the object, the range, its words acts. */
export interface SelectionMenuWords {
  /** The words' box on screen, CSS px (as `box`). */
  readonly box: SelectionMenuBox;
  /** The object being written — what a words act's run names (`ops.runMenuAction(id, taken?, { range: { entity, from, to } })`). */
  readonly entity: Entity;
  readonly from: number;
  readonly to: number;
  /** The object's words acts, each as it stands for the range. */
  readonly menu: readonly SelectionMenuAct[];
}

/** The words' row is the bar's (petition I60): words with acts for them, and nothing in hand (the hand wins). */
const wordsRowOf = (a: SelectionMenuAnchor): SelectionMenuWords | undefined => (a.held === undefined && a.words !== undefined && a.words.menu.length > 0 ? a.words : undefined);

/**
 * One choice of an act or a tool that is a choice (petition I62 — core's `ActChoice`, mirrored structurally): a row of the list, the
 * current one checked, a rule where its group changes. A choice that asks for values (`fields`) is taken here with their values now —
 * this menu draws no fields; a host that draws its own bar draws them (VibeField's).
 */
export interface SelectionMenuChoice {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly swatch?: string;
  /** Its own drawing (petition I67): shown where it has no swatch. */
  readonly glyph?: SelectionGlyph;
  readonly current?: boolean;
  readonly group?: string;
  readonly fields?: readonly unknown[];
}

/**
 * A glyph the bar draws (K8a — core's `HeldGlyph`, mirrored structurally): a NAME of its set (`SELECTION_GLYPHS`), or a tool's OWN
 * drawing — SVG path data in the 24-unit box, stroked 2 units in the bar's ink (`currentColor`) as the set's are, or filled.
 */
export type SelectionGlyph = string | { readonly path: string; readonly fill?: boolean };

/**
 * A slot of the held bar as the desk publishes it (its `HeldSlot`, mirrored structurally — D3t-a): a `mode` (pressed, it
 * becomes the tool in hand) or an `action` (pressed, it runs its op), both through `ops.useHeldTool`; no `kind` = declared
 * only, shown dim and inert. `swatch`: a colour shown instead of the glyph (a marker's ink). `glyph` (K8a): a name of the bar's
 * set or the tool's own drawing — a plugin kind's tool draws its own; a name the bar does not draw is MARKED missing (its label's
 * initial, `data-glyph-missing`, one console error), never drawn as another glyph. `enabled: false` (petition I49 — the kind's word
 * on its tool NOW: ‹ back with no history): shown dim and `aria-disabled`, its press doing nothing (and `ops.useHeldTool` refuses it
 * — its keys too); `label` and `glyph` are already what the kind says now (↻ reload → ✕ stop). `pressed` (petition I67): the action is a
 * switch, shown pressed — on or off (`aria-pressed`, on in cream).
 */
export interface SelectionMenuTool {
  readonly id: string;
  readonly label: string;
  readonly kind?: "mode" | "action";
  readonly hint?: string;
  readonly glyph?: SelectionGlyph;
  readonly swatch?: string;
  readonly enabled?: false;
  /** An action that is a CHOICE (petition I62): pressed, it lists these; taking one uses the tool with it. */
  readonly choices?: readonly SelectionMenuChoice[];
  /** A SWITCH's state (petition I67): on or off; absent, not one. */
  readonly pressed?: boolean;
}

/** The anchor's source — the desk handle's `selection` (anchor + a subscription that fires when it moves). */
export interface SelectionMenuSource {
  anchor(): SelectionMenuAnchor;
  subscribe(listener: () => void): () => void;
}

/** What an act is told about the selection. */
export interface SelectionState {
  readonly count: number;
  readonly locked: boolean;
}

export interface SelectionAction {
  readonly id: string;
  /** Its name — the button's accessible label and its tip; may read the selection ("Lift the tape"). */
  readonly label: string | ((s: SelectionState) => string);
  /** A glyph from `SELECTION_GLYPHS` by name, or any node — or one read off the selection (the lock opens when it is taped). */
  readonly glyph: string | ReactNode | ((s: SelectionState) => string | ReactNode);
  /** The key that does the same, shown in the tip and in More (e.g. "⌘D"). */
  readonly keys?: string;
  /** `lead` sits first (the app's own act — Send), `main` in the middle, `end` alone past a rule (Delete). */
  readonly place?: "lead" | "main" | "end";
  /** `danger`: colourless until the pointer arms it red. */
  readonly tone?: "danger";
  /** A text button (the lead act's label beside its glyph). */
  readonly text?: boolean;
  /** Shown for this selection (default: always). */
  readonly when?: (s: SelectionState) => boolean;
  /** Pressed-looking (the lock turns solid cream while the selection is taped). */
  readonly on?: (s: SelectionState) => boolean;
  /** Disabled now (petition I61 — a kind's act its kind says is disabled): shown dim and `aria-disabled`, its press doing nothing. */
  readonly disabled?: (s: SelectionState) => boolean;
  run(engine: CanvasEngine, s: SelectionState): void;
}

/**
 * The menu's numbers (*Marks on the Mat* §14): 40 tall, 10 above the marks, 16 from the sides, 8 from the view's top and foot;
 * away 90 ms, back 200 ms after, in 180 ms. The held bar (§8, D4b): centred in the 72 px band at the foot, the travel 340 ms — or the
 * host's, when the anchor carries one (`held.travelMs`, petition I20).
 */
export const SELECTION_MENU = { height: 40, gap: 10, margin: 16, edge: 8, awayMs: 90, backMs: 200, inMs: 180, outMs: 120, foot: 72, travelMs: 340 } as const;

const clamp = (x: number, a: number, b: number): number => Math.min(Math.max(x, a), Math.max(a, b));

/**
 * Where the menu goes (desk.js `positionMenu`, number for number): centred on the anchor, `gap` above it; below it when
 * there is no room above (under the top ruler's band) and more below; `margin` from the sides, `edge` from the top and foot.
 * `sheet` = the height of an open sheet that must fit too. Null when there is nothing to anchor to. With an object IN HAND
 * (D4b) the bar sits centred in the band at the foot of the view, whatever the selection's box. With WORDS that carry acts (petition
 * I60) it is placed over the words' box by the same rules, whatever is selected.
 */
export function placeSelectionMenu(anchor: SelectionMenuAnchor, size: { readonly w: number; readonly h: number }, sheet = 0): { readonly x: number; readonly y: number; readonly below: boolean } | null {
  const M = SELECTION_MENU;
  const { width: W, height: H } = anchor.view;
  if (anchor.held !== undefined && !anchor.held.landing) {
    return { x: clamp(W / 2 - size.w / 2, M.margin, W - size.w - M.margin), y: H - M.foot + (M.foot - size.h) / 2, below: false };
  }
  const words = wordsRowOf(anchor);
  const b = words !== undefined ? words.box : anchor.box;
  if (b === null || (words === undefined && anchor.count === 0)) return null;
  let x = (b.x0 + b.x1) / 2 - size.w / 2;
  let y = b.y0 - M.gap - size.h;
  const top = anchor.rulers !== null ? anchor.rulers.margin + anchor.rulers.band + M.edge : M.edge;
  const yBelow = b.y1 + M.gap;
  const roomAbove = y - sheet - top;
  const roomBelow = H - M.edge - (yBelow + size.h + sheet);
  let below = false;
  if (roomAbove < 0 && roomBelow > roomAbove) { y = yBelow; below = true; }
  x = clamp(x, M.margin, W - size.w - M.margin);
  y = clamp(y, M.edge, H - size.h - M.edge);
  return { x, y, below };
}

// ---------------------------------------------------------------- the glyphs (the desk-chrome page's paths, objects.js `GLYPH`)

const stroke = (children: ReactNode): ReactNode => <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</g>;
/** DESIGN.md §13's drawings the bar uses and the six *Marks on the Mat* adds — 24-unit boxes, one 2-unit stroke, currentColor. */
export const SELECTION_GLYPHS: Readonly<Record<string, ReactNode>> = {
  agents: stroke(<><circle cx="12" cy="12" r="3" /><circle cx="12" cy="4.5" r="2" /><circle cx="5.5" cy="15.75" r="2" /><circle cx="18.5" cy="15.75" r="2" /></>),
  chevron: stroke(<path d="M9.5 6l6 6-6 6" />),
  trash: stroke(<path d="M4.5 6.5h15M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5M6.5 6.5l.9 12.2a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8l.9-12.2M10 10.5v6M14 10.5v6" />),
  duplicate: stroke(<><rect x="8.5" y="8.5" width="12" height="12" rx="3" /><path d="M15.5 8.5V6.5a3 3 0 0 0-3-3h-6a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h2" /></>),
  lock: stroke(<><rect x="4.5" y="10.5" width="15" height="10" rx="3" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" /></>),
  unlock: stroke(<><rect x="4.5" y="10.5" width="15" height="10" rx="3" /><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5M12 14.5v2" /></>),
  ellipsis: <path fill="currentColor" fillRule="evenodd" d="M3.7 10.4h1.9a0.7 0.7 0 0 1 0.7 0.7v1.9a0.7 0.7 0 0 1 -0.7 0.7h-1.9a0.7 0.7 0 0 1 -0.7 -0.7v-1.9a0.7 0.7 0 0 1 0.7 -0.7ZM11.05 10.4h1.9a0.7 0.7 0 0 1 0.7 0.7v1.9a0.7 0.7 0 0 1 -0.7 0.7h-1.9a0.7 0.7 0 0 1 -0.7 -0.7v-1.9a0.7 0.7 0 0 1 0.7 -0.7ZM18.4 10.4h1.9a0.7 0.7 0 0 1 0.7 0.7v1.9a0.7 0.7 0 0 1 -0.7 0.7h-1.9a0.7 0.7 0 0 1 -0.7 -0.7v-1.9a0.7 0.7 0 0 1 0.7 -0.7Z" />,
  // the held bar's (design-015 §8, D4b): the kinds' declared tools and Done — the same 24-box, one 2-unit stroke
  "chevron-left": stroke(<path d="M14.5 6l-6 6 6 6" />),
  pen: stroke(<><path d="M5 19l1.2-4.2L15.6 5.4a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L9.2 17.8z" /><path d="M13.5 7.5l3 3" /></>),
  eraser: stroke(<><path d="M4.5 15.5l7-7a2 2 0 0 1 2.8 0l4.2 4.2a2 2 0 0 1 0 2.8l-4 4H9.3l-4.8-4z" /><path d="M9 19.5h11" /></>),
  undo: stroke(<><path d="M8.5 7.5H15a4.5 4.5 0 0 1 0 9H7" /><path d="M11 4.5l-3.5 3 3.5 3" /></>),
  redo: stroke(<><path d="M15.5 7.5H9a4.5 4.5 0 0 0 0 9h8" /><path d="M13 4.5l3.5 3-3.5 3" /></>),
  today: stroke(<><rect x="4.5" y="6" width="15" height="13.5" rx="2.5" /><path d="M4.5 10.5h15M8.5 4v3.5M15.5 4v3.5" /><circle cx="12" cy="15" r="1.4" /></>),
  check: stroke(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  // the ink acts' (petition I60 — `inkActs`' default names): a highlighter's chisel over its stripe, a line through an S, a line under a
  // U, a T with the x of its marks taken off
  highlighter: stroke(<path d="M5 20h14M8.5 16.5l-1.5-1.5 8-8a1.8 1.8 0 0 1 2.5 0l.5.5a1.8 1.8 0 0 1 0 2.5l-8 8z" />),
  strike: stroke(<path d="M5 12h14M16 7.5C15.3 6 13.8 5 12 5c-2.2 0-4 1.3-4 3.1 0 1.3.9 2.3 2.4 2.9M8 16.5c.7 1.5 2.2 2.5 4 2.5 2.2 0 4-1.3 4-3.1 0-.7-.3-1.4-.8-1.9" />),
  underline: stroke(<path d="M7.5 4.5v6a4.5 4.5 0 0 0 9 0v-6M5.5 20h13" />),
  "clear-marks": stroke(<path d="M4.5 5h11M10 5v14M14.5 14.5l5 5M19.5 14.5l-5 5" />),
  // the reference objects' acts (petition I67): the whiteboard's wipe and its marker's tip, the mini mat's vinyl (a sample, two strokes of
  // its grain)
  wipe: stroke(<path d="M20.5 11.5V7A2.5 2.5 0 0 0 18 4.5H6A2.5 2.5 0 0 0 3.5 7v8A2.5 2.5 0 0 0 6 17.5h6.5M16 15.5l5 5M21 15.5l-5 5" />),
  tip: stroke(<path d="M4 18c3-6 5-9 8-9s1 6 4 6 3-3 4-6" />),
  vinyl: stroke(<path d="M6.5 5h11A1.5 1.5 0 0 1 19 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5v-11A1.5 1.5 0 0 1 6.5 5ZM5 13l8-8M11 19l8-8" />),
};
function Glyph({ glyph, size = 16 }: { readonly glyph: string | ReactNode; readonly size?: number }): ReactElement {
  const body = typeof glyph === "string" ? SELECTION_GLYPHS[glyph] : glyph;
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">{body}</svg>;
}

/** Is this glyph a DRAWING (`{ path }`) rather than a name or a node? */
const isDrawing = (g: unknown): g is { readonly path: string; readonly fill?: boolean } => typeof g === "object" && g !== null && typeof (g as { path?: unknown }).path === "string";
/** A drawing in the bar's hand: the path in the 24-unit box, stroked like the set's (or filled). */
const drawn = (g: { readonly path: string; readonly fill?: boolean }): ReactNode => (g.fill === true ? <path fill="currentColor" fillRule="evenodd" d={g.path} /> : stroke(<path d={g.path} />));
/** A glyph a tool named that the bar cannot draw: its label's initial, unmistakably not a glyph of the set (K8a — never "ellipsis"). */
const initial = (label: string): ReactNode => <text x="12" y="16.5" textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor">{(label.trim()[0] ?? "?").toUpperCase()}</text>;
/** Each missing name said once, loudly: a declaration error, not a look. */
const missingSaid = new Set<string>();

/** A kind act's glyph as the menu draws it (K8a): its drawing, a name of the set, or — a name the set lacks, or none — its initial, the missing name said once. */
function actGlyph(k: SelectionMenuAct): ReactNode {
  return toolGlyph({ id: k.id, label: k.label, ...(k.glyph !== undefined ? { glyph: k.glyph } : {}) }).node;
}

/** A words choice as its cell draws it (petition I60, over I62's choice): its swatch as a dot in the kind's colour, its own drawing (I67), else its initial. */
function choiceFace(c: SelectionMenuChoice): ReactNode {
  if (c.swatch !== undefined) return <i data-swatch={c.swatch} style={{ background: c.swatch }} />;
  return <Glyph glyph={toolGlyph({ id: c.id, label: c.label, ...(c.glyph !== undefined ? { glyph: c.glyph } : {}) }).node} />;
}

/** An act as the bar draws it: the app's or ICE's — or a kind's (its slot kept: petition I60's toggle). */
type BarAction = SelectionAction & { readonly slot?: SelectionMenuAct };

/** A held tool's glyph as the bar draws it — and whether a NAME it gave is missing from the set. */
function toolGlyph(t: SelectionMenuTool): { readonly node: ReactNode; readonly missing: string | undefined } {
  const g = t.glyph;
  if (isDrawing(g)) return { node: drawn(g), missing: undefined };
  if (typeof g === "string" && g in SELECTION_GLYPHS) return { node: SELECTION_GLYPHS[g], missing: undefined };
  if (typeof g === "string" && !missingSaid.has(g)) {
    missingSaid.add(g);
    console.error(`[ice] the held tool "${t.id}" names the glyph "${g}", which the bar does not draw — declare its drawing (\`glyph: { path }\`) or a name of SELECTION_GLYPHS`);
  }
  // no glyph at all, or a name the bar does not know: the tool's initial — honest, and never another tool's glyph
  return { node: initial(t.label), missing: typeof g === "string" ? g : undefined };
}

// ---------------------------------------------------------------- the acts ICE ships

/** ICE's own acts, in the bar's order: Duplicate (not for tape), Tape it down / Lift the tape, More, and Delete past a rule. */
export function defaultSelectionActions(): SelectionAction[] {
  return [
    { id: "duplicate", label: "Duplicate", glyph: "duplicate", keys: "⌘D", when: (s) => !s.locked, run: (e) => { e.ops.duplicateSelection(); } },
    {
      id: "tape", label: (s) => (s.locked ? "Lift the tape" : "Tape it down"), glyph: (s) => (s.locked ? "unlock" : "lock"), keys: "⇧⌘L", on: (s) => s.locked,
      run: (e, s) => { e.ops.setLocked(selectedEntities(e.world), !s.locked); },
    },
    { id: "more", label: "More", glyph: "ellipsis", run: () => {} },
    { id: "delete", label: "Delete", glyph: "trash", keys: "⌫", place: "end", tone: "danger", run: (e) => { e.ops.deleteSelection(); } },
  ];
}

const labelOf = (a: SelectionAction, s: SelectionState): string => (typeof a.label === "function" ? a.label(s) : a.label);
const glyphOf = (a: SelectionAction, s: SelectionState): string | ReactNode => (typeof a.glyph === "function" ? a.glyph(s) : a.glyph);

// ---------------------------------------------------------------- the ink (desk.css `.sel-menu`, the tray's material)

/** The desk's INK as CSS custom properties — the menu's and, since design-018 §5, the tray bar's (`<TrayBar>`): one set of values; an app re-points them on either island. */
export const DESK_INK = "--ice-menu-ink:rgb(16 9 4 / .94);--ice-menu-ink-solid:rgb(16 9 4);--ice-menu-cream:rgb(255 237 215);--ice-menu-cream-rgb:255 237 215;--ice-menu-brass:rgb(196 165 116);--ice-menu-hair:rgb(196 165 116 / .24);--ice-menu-rule:rgb(196 165 116 / .34);--ice-menu-danger:rgb(255 69 58);--ice-menu-danger-bg:rgb(255 69 58 / .16);--ice-menu-shadow:-1px 2px 3px rgb(14 26 10 / .25),-8px 14px 32px rgb(14 26 10 / .38)";

const STYLE = `
[data-ice-selection-menu]{${DESK_INK};position:absolute;left:0;top:0;z-index:20;will-change:transform,opacity;font:500 12.5px/1 var(--ice-menu-font,system-ui,-apple-system,sans-serif);user-select:none}
[data-ice-selection-menu] .ice-sm-bar{position:relative;display:flex;align-items:center;gap:2px;height:40px;padding:4px;box-sizing:border-box;white-space:nowrap;border-radius:20px;background:var(--ice-menu-ink);color:var(--ice-menu-cream);box-shadow:inset 0 0 0 1px var(--ice-menu-hair),var(--ice-menu-shadow)}
[data-ice-selection-menu] button{appearance:none;border:0;margin:0;padding:0;background:none;color:inherit;font:inherit;cursor:pointer}
[data-ice-selection-menu] .ice-sm-btn{width:32px;height:32px;border-radius:16px;display:grid;place-items:center;color:rgb(var(--ice-menu-cream-rgb) / .86);transition:background 120ms ease,color 120ms ease,transform 120ms ease}
[data-ice-selection-menu] .ice-sm-btn:hover{background:rgb(var(--ice-menu-cream-rgb) / .09);color:var(--ice-menu-cream)}
[data-ice-selection-menu] .ice-sm-btn:active{transform:scale(.95);background:rgb(var(--ice-menu-cream-rgb) / .15)}
[data-ice-selection-menu] .ice-sm-btn[data-on="true"]{background:var(--ice-menu-cream);color:var(--ice-menu-ink-solid)}
[data-ice-selection-menu] .ice-sm-btn[data-tone="danger"]:hover{color:var(--ice-menu-danger);background:var(--ice-menu-danger-bg)}
[data-ice-selection-menu] .ice-sm-text{height:32px;padding:0 9px;border-radius:16px;display:inline-flex;align-items:center;gap:7px;color:var(--ice-menu-cream);background:rgb(var(--ice-menu-cream-rgb) / .08);transition:background 120ms ease,transform 120ms ease}
[data-ice-selection-menu] .ice-sm-text:hover{background:rgb(var(--ice-menu-cream-rgb) / .15)}
[data-ice-selection-menu] .ice-sm-text:active{transform:scale(.97)}
[data-ice-selection-menu] .ice-sm-text svg:last-child{transform:rotate(-90deg);opacity:.55;margin-left:-1px;transition:transform 240ms cubic-bezier(.25,1,.3,1)}
[data-ice-selection-menu][data-below="true"] .ice-sm-text svg:last-child{transform:rotate(90deg)}
[data-ice-selection-menu] .ice-sm-rule{flex:none;width:0;height:22px;margin:0 4px;border-left:1px dashed var(--ice-menu-rule)}
[data-ice-selection-menu] .ice-sm-sheet{position:absolute;left:0;min-width:208px;padding:6px;box-sizing:border-box;border-radius:14px;background:var(--ice-menu-ink);color:var(--ice-menu-cream);box-shadow:inset 0 0 0 1px var(--ice-menu-hair),var(--ice-menu-shadow)}
[data-ice-selection-menu] .ice-sm-item{display:flex;width:100%;align-items:center;justify-content:space-between;gap:16px;padding:8px 10px;border-radius:8px;text-align:left}
[data-ice-selection-menu] .ice-sm-item:hover{background:rgb(var(--ice-menu-cream-rgb) / .09)}
[data-ice-selection-menu] .ice-sm-item[data-tone="danger"]:hover{color:var(--ice-menu-danger);background:var(--ice-menu-danger-bg)}
[data-ice-selection-menu] .ice-sm-item kbd{font:500 11px/1 var(--ice-menu-mono,ui-monospace,monospace);color:var(--ice-menu-brass)}
[data-ice-selection-menu] .ice-sm-btn.is-dim{color:rgb(var(--ice-menu-cream-rgb) / .38);cursor:default}
[data-ice-selection-menu] .ice-sm-btn.is-dim:hover{background:none;color:rgb(var(--ice-menu-cream-rgb) / .38)}
[data-ice-selection-menu] .ice-sm-btn.is-dim:active{transform:none;background:none}
[data-ice-selection-menu][data-held="true"] .ice-sm-text svg:last-child{display:none}
[data-ice-selection-menu] .ice-sm-ink{width:28px;height:32px;border-radius:14px;display:grid;place-items:center}
[data-ice-selection-menu] .ice-sm-ink i{width:12px;height:12px;border-radius:50%;box-shadow:inset 0 0 0 1px rgb(255 255 255 / .16);transition:transform 160ms cubic-bezier(.3,1.4,.5,1),box-shadow 160ms ease}
[data-ice-selection-menu] .ice-sm-ink:hover i{transform:scale(1.18)}
[data-ice-selection-menu] .ice-sm-ink.is-dim{opacity:.38;cursor:default}
[data-ice-selection-menu] .ice-sm-ink.is-dim:hover i{transform:none}
[data-ice-selection-menu] .ice-sm-ink[data-on="true"] i{box-shadow:0 0 0 2px var(--ice-menu-ink-solid),0 0 0 3.5px var(--ice-menu-cream)}
`;

export interface SelectionMenuProps {
  /** Where to go — the desk handle's `selection`. */
  readonly source: SelectionMenuSource;
  /** The acts, in the bar's order within their places (default: `defaultSelectionActions()`); an app prepends its own. */
  readonly actions?: readonly SelectionAction[];
  /** The engine the acts run on (default: the `EngineProvider`'s — the one `<Desk>` is mounted under). */
  readonly engine?: CanvasEngine;
}

/** Which row the bar is: the held bar (D4b), the words' (petition I60), or the selection's. */
type Row = "held" | "words" | "objects";
interface Shown { readonly count: number; readonly locked: boolean; readonly visible: boolean; readonly gesturing: boolean; readonly held: boolean; readonly tools: string; readonly active: string; readonly menu: string; readonly row: Row; readonly words: string }
const shownOf = (a: SelectionMenuAnchor): Shown => {
  const held = a.held !== undefined && !a.held.landing;
  // flying home the bar steps aside as for a gesture — and comes back 200 ms after the landing
  const landing = a.held?.landing === true;
  // (I49: a slot is drawn again when its kind says another state of it — disabled, another label, another glyph)
  const tools = held ? (a.held?.tools ?? []).map((t) => `${t.id}:${t.kind ?? ""}:${t.swatch ?? ""}:${t.enabled === false ? "off" : ""}:${choicesKey(t.choices)}:${t.label}:${glyphKey(t.glyph)}:${t.pressed === undefined ? "" : String(t.pressed)}`).join("|") : "";
  // (I61: an act is drawn again when its kind says another state of it — disabled, another label, another glyph, a swatch)
  // (I60: …and a toggle's pressed)
  const menu = (a.menu ?? []).map(actKey).join("|");
  // the words' row (I60): words selected in the part being written, with acts for them — the bar comes to them, never aside for the writing
  const wordsRow = wordsRowOf(a);
  const words = wordsRow === undefined ? "" : wordsRow.menu.map(actKey).join("|");
  const row: Row = held ? "held" : wordsRow !== undefined ? "words" : "objects";
  return {
    count: a.count, locked: a.locked, visible: (a.count > 0 && a.box !== null) || held || wordsRow !== undefined,
    gesturing: a.gesturing || (a.editing === true && wordsRow === undefined) || landing, held, tools, active: held ? (a.held?.active ?? "") : "", menu, row, words,
  };
};
/** A glyph's key: its name, or its drawing. */
const glyphKey = (g: SelectionGlyph | undefined): string => (typeof g === "object" ? `${g.path}${g.fill === true ? "#" : ""}` : (g ?? ""));
/** A kind's act's key (I61, I62; I60's pressed and keys): drawn again when what it shows moves. */
function actKey(m: SelectionMenuAct): string {
  return `${m.id}:${m.label}:${m.swatch ?? ""}:${m.enabled === false ? "off" : ""}:${glyphKey(m.glyph)}:${choicesKey(m.choices)}:${m.pressed === undefined ? "" : String(m.pressed)}:${m.keys ?? ""}`;
}
/** A list's key (I62): each choice's id, label, hint, swatch, drawing (I67), group and mark, so a list is drawn again when what it says changes. */
function choicesKey(choices: readonly SelectionMenuChoice[] | undefined): string {
  return (choices ?? []).map((c) => `${c.id}=${c.label}/${c.hint ?? ""}/${c.swatch ?? ""}/${glyphKey(c.glyph)}/${c.group ?? ""}/${c.current === true ? "*" : ""}`).join(",");
}
const sameShown = (a: Shown, b: Shown): boolean => a.count === b.count && a.locked === b.locked && a.visible === b.visible && a.gesturing === b.gesturing && a.held === b.held && a.tools === b.tools && a.active === b.active && a.menu === b.menu && a.row === b.row && a.words === b.words;
/** The one element's transitions: the opacity's, and — while the bar travels between the selection and the foot (M1), over `travelMs` — the transform's. */
const transitionOf = (away: boolean, visible: boolean, traveling: boolean, travelMs: number = SELECTION_MENU.travelMs): string => {
  const M = SELECTION_MENU;
  const opacity = away ? `opacity ${M.awayMs}ms ease-out` : visible ? `opacity ${M.inMs}ms ease-out` : `opacity ${M.outMs}ms ease-out, visibility 0s linear ${M.outMs}ms`;
  return traveling ? `${opacity}, transform ${travelMs}ms cubic-bezier(.25,1,.3,1)` : opacity;
};

export function SelectionMenu({ source, actions, engine: given }: SelectionMenuProps): ReactElement | null {
  const provided = useOptionalEngine();
  const engine = given ?? provided;
  const acts = useMemo(() => actions ?? defaultSelectionActions(), [actions]);
  const root = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState<Shown>(() => shownOf(source.anchor()));
  const [away, setAway] = useState(false);
  const [open, setOpen] = useState(false);
  /**
   * The act or tool whose CHOICES are listed (petition I62), or null — one list at a time, More's or a choice's. A words act's (I60:
   * `of: "words"`) take the words' row itself, Back first.
   */
  const [choosing, setChoosing] = useState<{ readonly of: "act" | "tool" | "words"; readonly id: string } | null>(null);
  const [below, setBelow] = useState(false);
  const [traveling, setTraveling] = useState(false);
  const tools = useRef<readonly SelectionMenuTool[]>(source.anchor().held?.tools ?? []);
  const kindActs = useRef<readonly SelectionMenuAct[]>(source.anchor().menu ?? []);
  /** The words as the anchor last said them (petition I60): a words act runs on these at its press, never on the words a render saw. */
  const wordsRef = useRef<SelectionMenuWords | undefined>(wordsRowOf(source.anchor()));
  const heldRef = useRef(shown.held);
  const travelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The travel the anchor last told while something was in hand (I20) — the way back keeps it after the hand is gone. */
  const travel = useRef<number>(source.anchor().held?.travelMs ?? SELECTION_MENU.travelMs);

  // placement: written straight to the one element's transform on every anchor the desk publishes (no render per frame)
  const placeRef = useRef<() => void>(() => {});
  placeRef.current = (): void => {
    const el = root.current;
    const a = source.anchor();
    const next = shownOf(a);
    if (next.held) tools.current = a.held?.tools ?? [];
    if (a.held !== undefined) travel.current = a.held.travelMs ?? SELECTION_MENU.travelMs;
    kindActs.current = a.menu ?? [];
    wordsRef.current = wordsRowOf(a);
    setShown((prev) => (sameShown(prev, next) ? prev : next));
    if (el === null) return;
    // THE TRAVEL (M1, D4b): the bar changes place and role — the transform's transition must be on BEFORE the new place is
    // written, or the bar jumps (desk.js `morphBar`); it stays on for the travel and no longer, so a moving selection still
    // places instantly. Its length is the host's when the anchor carries one (I20)
    if (next.held !== heldRef.current) {
      heldRef.current = next.held;
      el.style.transition = transitionOf(away, next.visible, true, travel.current);
      setTraveling(true);
      if (travelTimer.current !== null) clearTimeout(travelTimer.current);
      travelTimer.current = setTimeout(() => { travelTimer.current = null; setTraveling(false); }, travel.current);
    }
    const bar = el.firstElementChild as HTMLElement | null;
    const sheet = el.querySelector<HTMLElement>(".ice-sm-sheet");
    // a bar not laid out yet (0 tall) is placed as the 40 it will be
    const p = placeSelectionMenu(a, { w: bar?.offsetWidth ?? 0, h: bar?.offsetHeight || SELECTION_MENU.height }, sheet?.offsetHeight ?? 0);
    if (p === null) return;
    el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    el.dataset.below = String(p.below);
    setBelow((prev) => (prev === p.below ? prev : p.below));
  };
  useEffect(() => () => { if (travelTimer.current !== null) clearTimeout(travelTimer.current); }, []);
  useLayoutEffect(() => {
    const run = (): void => placeRef.current();
    run();
    return source.subscribe(run);
  }, [source]);
  // re-place after the bar's contents change size (a taped selection drops Duplicate; More opens; the bar becomes the held bar; the
  // words' row comes, or a words choice act's choices take the row)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the placement follows what was rendered — these are its triggers, not its inputs
  useLayoutEffect(() => { placeRef.current(); }, [shown.count, shown.locked, shown.visible, shown.held, shown.tools, shown.menu, shown.row, shown.words, choosing, open]);
  // the choices close when the row changes under them (I60): the words go (a press on the writing), the hand takes the bar
  // biome-ignore lint/correctness/useExhaustiveDependencies: the row is the trigger, not an input
  useEffect(() => { setChoosing(null); }, [shown.row]);

  // a gesture: away in 90 ms at once; back 200 ms after the hand lets go
  useEffect(() => {
    if (shown.gesturing) { setAway(true); setOpen(false); setChoosing(null); return; }
    const t = setTimeout(() => setAway(false), SELECTION_MENU.backMs);
    return () => clearTimeout(t);
  }, [shown.gesturing]);
  // a new selection closes More
  // biome-ignore lint/correctness/useExhaustiveDependencies: the count is the trigger, not an input
  useEffect(() => { setOpen(false); setChoosing(null); }, [shown.count]);

  if (engine === undefined) return null;
  const state: SelectionState = { count: shown.count, locked: shown.locked };
  const visible = shown.visible;
  // the selection's KIND ACTS (K8a) first among the main acts: each runs its op through the engine, on the types that declare it
  // (I61: each as its kind says it is now — its swatch for its glyph, dim and inert while disabled)
  // (I60: a toggle shown pressed, on or off)
  const kinds: BarAction[] = kindActs.current.map((k) => ({
    id: `kind.${k.id}`, label: k.label,
    glyph: k.swatch !== undefined ? <circle cx="12" cy="12" r="6" fill={k.swatch} /> : actGlyph(k),
    ...(k.keys !== undefined ? { keys: k.keys } : {}),
    ...(k.enabled === false ? { disabled: () => true } : {}),
    ...(k.pressed !== undefined ? { slot: k, on: () => k.pressed === true } : {}),
    // a choice act (I62) lists its choices; one op runs at once
    run: (e) => { if (k.choices !== undefined) setChoosing({ of: "act", id: k.id }); else e.ops.runMenuAction(k.id); },
  }));
  const listed: BarAction[] = [...kinds, ...acts].filter((a) => a.when === undefined || a.when(state));
  const at = (place: "lead" | "main" | "end") => listed.filter((a) => (a.place ?? "main") === place);
  const button = (a: BarAction): ReactElement => {
    const label = labelOf(a, state);
    const tip = a.keys !== undefined ? `${label} (${a.keys})` : label;
    const off = a.disabled?.(state) === true;
    const run = (): void => { if (off) return; setChoosing(null); if (a.id === "more") { setOpen((o) => !o); return; } setOpen(false); a.run(engine, state); };
    if (a.text === true) {
      return (
        <button key={a.id} type="button" className="ice-sm-text" data-act={a.id} aria-label={label} title={tip} onClick={run}>
          <Glyph glyph={glyphOf(a, state)} />
          <span>{label}</span>
          <Glyph glyph="chevron" size={12} />
        </button>
      );
    }
    return (
      <button key={a.id} type="button" className={`ice-sm-btn${off ? " is-dim" : ""}`} aria-disabled={off ? "true" : undefined} data-act={a.id} data-on={a.on?.(state) === true ? "true" : undefined} data-tone={a.tone} data-glyph={typeof glyphOf(a, state) === "string" ? (glyphOf(a, state) as string) : undefined} aria-label={label} title={tip} aria-pressed={a.slot?.pressed} aria-haspopup={a.id === "more" ? "menu" : undefined} aria-expanded={a.id === "more" ? open : undefined} onClick={run}>
        <Glyph glyph={glyphOf(a, state)} />
      </button>
    );
  };
  const lead = at("lead");
  const main = at("main");
  const end = at("end");
  const opacity = visible && !away ? 1 : 0;
  // THE HELD BAR (design-015 §8, D4b): Send stays first, the kind's tools take the middle, Done ends it. D3t-a: a slot is LIVE —
  // pressed, it uses its tool through the engine (`ops.useHeldTool`: a mode becomes the tool in hand, an action runs its op); the
  // mode in hand is marked in cream, the tray's own ink (*Marks on the Mat* Q-f: never `--hot`), and only it; a tool declared with
  // no kind stays dim and inert
  const slot = (t: SelectionMenuTool): ReactElement => {
    const tip = t.hint !== undefined ? `${t.label} (${t.hint})` : t.label;
    const g = toolGlyph(t);
    const glyph = <Glyph glyph={g.node} />;
    if (t.kind === undefined) {
      return (
        <button key={t.id} type="button" className="ice-sm-btn is-dim" data-tool={t.id} data-glyph-missing={g.missing} aria-label={t.label} aria-disabled="true" title={tip} tabIndex={-1}>
          {glyph}
        </button>
      );
    }
    // the mode in hand, or a switch its kind says is on (I67)
    const on = t.kind === "mode" ? t.id === shown.active : t.pressed === true;
    // I49: a tool its kind says is DISABLED now — dim, `aria-disabled`, its press doing nothing (it keeps its place and the focus:
    // the next anchor may say it is live again)
    const off = t.enabled === false;
    return (
      <button
        key={t.id} type="button" className={`${t.swatch !== undefined ? "ice-sm-ink" : "ice-sm-btn"}${off ? " is-dim" : ""}`} data-tool={t.id} data-kind={t.kind} data-glyph-missing={g.missing}
        data-on={on ? "true" : undefined} aria-pressed={t.kind === "mode" || t.pressed !== undefined ? on : undefined} aria-disabled={off ? "true" : undefined} aria-label={t.label} title={tip}
        onClick={off ? undefined : () => { setOpen(false); if (t.choices !== undefined) setChoosing({ of: "tool", id: t.id }); else engine.ops.useHeldTool(t.id); }}
      >
        {t.swatch !== undefined ? <i style={{ background: t.swatch }} /> : glyph}
      </button>
    );
  };
  const done = (
    <button key="done" type="button" className="ice-sm-text" data-act="done" aria-label="Done" title={escapeOwned(engine) ? "Done" : "Done (Esc)"} onClick={() => { setOpen(false); engine.ops.putDown(); }}>
      <Glyph glyph="check" />
      <span>Done</span>
    </button>
  );
  // THE WORDS' ROW (petition I60): the words' acts, each a cell — dim while disabled (I61), a toggle pressed, a choice act opening its
  // choices in the row (I62's) — run through the engine on the words as the anchor says them at the press
  const runWords = (id: string, taken?: { readonly id: string }): void => {
    const w = wordsRef.current;
    if (w === undefined) return;
    engine.ops.runMenuAction(id, taken, { range: { entity: w.entity, from: w.from, to: w.to } });
  };
  const wordsActs = shown.row === "words" ? (wordsRef.current?.menu ?? []) : [];
  const cell = (k: SelectionMenuAct): ReactElement => {
    const off = k.enabled === false;
    return (
      <button
        key={k.id} type="button" className={`ice-sm-btn${off ? " is-dim" : ""}`} data-act={`word.${k.id}`} data-on={k.pressed === true ? "true" : undefined} aria-pressed={k.pressed}
        aria-disabled={off ? "true" : undefined} aria-haspopup={k.choices !== undefined ? "true" : undefined} aria-label={k.label} title={k.keys !== undefined ? `${k.label} (${k.keys})` : k.label}
        onClick={() => { if (off) return; if (k.choices !== undefined) { setChoosing({ of: "words", id: k.id }); return; } runWords(k.id); }}
      >
        {k.swatch !== undefined ? <Glyph glyph={<circle cx="12" cy="12" r="6" fill={k.swatch} />} /> : <Glyph glyph={actGlyph(k)} />}
      </button>
    );
  };
  // A WORDS CHOICE ACT'S ROW (I60, over I62's choices): Back first, then its choices as the anchor last said them — the current one
  // marked, a rule where the group changes; a choice runs the act with it on the words, and the row's own acts come back
  const chooser = choosing?.of === "words" ? wordsActs.find((k) => k.id === choosing.id && k.choices !== undefined) : undefined;
  const choiceRow = (k: SelectionMenuAct): ReactElement => {
    const list = k.choices ?? [];
    return (
      <>
        <button key="back" type="button" className="ice-sm-btn" data-act="back" aria-label="Back" title="Back" onClick={() => { setChoosing(null); }}>
          <Glyph glyph="chevron-left" />
        </button>
        <span className="ice-sm-rule" aria-hidden="true" />
        {list.map((c, i) => (
          <button
            key={c.id} type="button" className={c.swatch !== undefined ? "ice-sm-ink" : "ice-sm-btn"} data-choice={c.id} data-group-start={i > 0 && list[i - 1]?.group !== c.group ? "true" : undefined}
            data-on={c.current === true ? "true" : undefined} aria-pressed={c.current === true} aria-label={c.label} title={c.hint !== undefined ? `${c.label} (${c.hint})` : c.label}
            onClick={() => { setChoosing(null); runWords(k.id, { id: c.id }); }}
          >
            {choiceFace(c)}
          </button>
        ))}
      </>
    );
  };
  return (
    <div
      ref={root}
      data-ice-selection-menu=""
      data-canvas-interactive=""
      data-away={String(away)}
      data-visible={String(visible)}
      data-held={String(shown.held)}
      role="toolbar"
      aria-label={shown.held ? "In hand" : shown.row === "words" ? "Words" : "Selection"}
      aria-hidden={!visible}
      // a press on the words' row keeps the editor's focus (petition I60): no focus moves to a cell, so the field holds the words selected
      onPointerDown={(e) => { e.stopPropagation(); if (shown.row === "words") e.preventDefault(); }}
      onMouseDown={shown.row === "words" ? (e) => { e.preventDefault(); } : undefined}
      style={{
        opacity,
        visibility: visible ? "visible" : "hidden",
        pointerEvents: opacity === 1 ? "auto" : "none",
        transition: transitionOf(away, visible, traveling, travel.current),
      }}
    >
      <div className="ice-sm-bar" data-row={shown.row}>
        {chooser !== undefined ? choiceRow(chooser) : shown.row === "words" ? wordsActs.map(cell) : shown.held ? (
          <>
            {lead.map(button)}
            {lead.length > 0 ? <span className="ice-sm-rule" aria-hidden="true" /> : null}
            {tools.current.map(slot)}
            {tools.current.length > 0 ? <span className="ice-sm-rule" aria-hidden="true" /> : null}
            {done}
          </>
        ) : (
          <>
            {lead.map(button)}
            {lead.length > 0 && main.length > 0 ? <span className="ice-sm-rule" aria-hidden="true" /> : null}
            {main.map(button)}
            {end.length > 0 && lead.length + main.length > 0 ? <span className="ice-sm-rule" aria-hidden="true" /> : null}
            {end.map(button)}
          </>
        )}
      </div>
      {choosing !== null && choosing.of !== "words" ? (() => {
        // a choice's list (I62): the act's or the tool's choices as the anchor last said them, the current one checked, a rule where
        // the group changes; taking one runs it through the engine and closes the list
        const of = choosing.of === "act" ? kindActs.current.find((k) => k.id === choosing.id) : tools.current.find((t) => t.id === choosing.id);
        const list = of?.choices ?? [];
        const take = (c: SelectionMenuChoice): void => {
          setChoosing(null);
          if (choosing.of === "act") engine.ops.runMenuAction(choosing.id, { id: c.id });
          else engine.ops.useHeldTool(choosing.id, { id: c.id });
        };
        return (
          <div className="ice-sm-sheet" role="menu" aria-label={of?.label} data-choices={choosing.id} style={below || shown.held ? { top: "calc(100% + 6px)" } : { bottom: "calc(100% + 6px)" }}>
            {list.map((c, i) => (
              <button key={c.id} type="button" role="menuitemradio" aria-checked={c.current === true} className="ice-sm-item" data-choice={c.id} data-group-start={i > 0 && list[i - 1]?.group !== c.group ? "true" : undefined} onClick={() => { take(c); }}>
                <span>{c.current === true ? "✓ " : ""}{c.swatch !== undefined ? <i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, marginRight: 6, background: c.swatch }} /> : c.glyph !== undefined ? <i style={{ display: "inline-block", marginRight: 6, verticalAlign: "-3px" }}>{choiceFace(c)}</i> : null}{c.label}</span>
                {c.hint !== undefined ? <kbd>{c.hint}</kbd> : null}
              </button>
            ))}
          </div>
        );
      })() : null}
      {open && shown.row === "objects" ? (
        <div className="ice-sm-sheet" role="menu" style={below ? { top: "calc(100% + 6px)" } : { bottom: "calc(100% + 6px)" }}>
          {listed.filter((a) => a.id !== "more").map((a) => (
            <button key={a.id} type="button" role="menuitem" className="ice-sm-item" data-act={a.id} data-tone={a.tone} onClick={() => { setOpen(false); a.run(engine, state); }}>
              <span>{labelOf(a, state)}</span>
              {a.keys !== undefined ? <kbd>{a.keys}</kbd> : null}
            </button>
          ))}
        </div>
      ) : null}
      <style>{STYLE}</style>
    </div>
  );
}

/** The object in hand's kind owns Esc (design-019 §5, M24 LT2 — its type's `heldEscape`): Done's tip names no key then — Esc is the kind's. */
function escapeOwned(engine: CanvasEngine): boolean {
  const held = heldEntity(engine.world);
  const typeId = held === undefined ? undefined : engine.world.get(held, PrefabId)?.id;
  return typeof typeId === "string" && engine.catalog.widget(typeId)?.heldEscape === "kind";
}

/** The provider's engine when there is one (the menu may also be mounted outside an `EngineProvider` with `engine` given). */
function useOptionalEngine(): CanvasEngine | undefined {
  try {
    return useCanvasEngine();
  } catch {
    return undefined;
  }
}

/** Is every selected widget taped? (for an app's own acts) */
export function selectionTaped(engine: CanvasEngine): boolean {
  const sel = selectedEntities(engine.world);
  return sel.length > 0 && sel.every((e) => engine.world.hasTag(e, Locked));
}
