// THE CARVED NAMES (petition I64, 2026-12-05) — the walnut board's names on the CPU. On that board every specimen's name is carved into
// the wood and filled, always: the label as given, the host's sans at 600 10.5 px tracked 0.25 (`tray.nameFont`), centred where the
// hardboard's tape is centred and half a px lower; the cut 0.16 deep, its walls lit by the board's lamp (relief 0.6), the fill bone at
// 0.92 of the cover taking the grain's tone a little; no hole drilled within 7.2 px of a name's box (its width × 12). Here: those
// numbers, the face, the ATLAS the pass reads (cut by the RASTER SEAM — a host's raster, lent as `TRAY_NAMES` (a Node host's, a
// test's), or the desk's own canvas, host/names.ts; nothing below the seam touches a DOM), the atlas's packing, where each name sits in
// a frame, the boxes no hole is drilled in, and the carved colour (shaders/tray/wood.wgsl `wood_carved`'s albedo, on the CPU). A PURE
// module.

import { serviceKey } from "../kit/services";
import { type RGB, rgb, TEAK, WALNUT } from "../theme";
import { DRAWER, type WoodBoard } from "./drawer";
import { DRILL } from "./lattice";
import { WALNUT_LOOK } from "./wood";

/**
 * The names' numbers: the face's `weight` and `size` (CSS px) and its `tracking` (letter spacing, CSS px); the BOX a name keeps the
 * holes off (its width × `box` CSS px, centred on it); where it sits — centred under its specimen, `below` pitches under its foot (the
 * hardboard's tape's centre) and `drop` CSS px lower; the texels of `air` round each cell of the atlas.
 */
export const NAME = { weight: 600, size: 10.5, tracking: 0.25, box: 12, below: 0.45, drop: 0.5, air: 2 } as const;

/** The carved look (theme.ts `WALNUT`): the fill's bytes (sRGB 0…1) and its share of the cover, the cut's depth, the walls' relief. */
export const NAME_LOOK: NameLook = { ink: rgb(WALNUT.ink.css), cover: WALNUT.cover, cut: WALNUT.cut, relief: WALNUT.relief };

/** A carved look (I64, I66): the fill's bytes (sRGB 0…1) and its share of the cover, the cut's depth, the walls' relief. */
export interface NameLook {
  readonly ink: RGB;
  readonly cover: number;
  readonly cut: number;
  readonly relief: number;
}

/** The carved look on the teak (theme.ts `TEAK`, petition I66): its near-white fill, its shallower cut. */
export const TEAK_NAME_LOOK: NameLook = { ink: rgb(TEAK.ink.css), cover: TEAK.cover, cut: TEAK.cut, relief: TEAK.relief };

/** The carved look of a wood board by its name (I64, I66). */
export function nameLook(board: WoodBoard): NameLook {
  return board === "teak" ? TEAK_NAME_LOOK : NAME_LOOK;
}

/** The CSS font a name is cut in, at `ratio` texels a CSS px: the host's `family` at the names' weight and size. */
export function nameFont(family: string, ratio = 1): string {
  return `${NAME.weight} ${NAME.size * ratio}px ${family}`;
}

/** A label as a raster measured it, texels about its anchor (centred, on its middle): its ink's reach left, right, up and down (whole), its advance (CSS px). */
export interface NameMeasure {
  readonly label: string;
  readonly left: number;
  readonly right: number;
  readonly ascent: number;
  readonly descent: number;
  readonly width: number;
}

/** One name's cell in the atlas, texels: its rect, its anchor in it (the name's centre — a whole texel's corner), and the label's width (CSS px). */
export interface NameCell {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  readonly width: number;
}

/** The names' ATLAS: r8 coverage `width × height` texels, rows tight; the `ratio` it was cut at (texels a CSS px); each label's cell. */
export interface NamesAtlas {
  readonly width: number;
  readonly height: number;
  readonly ratio: number;
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly cells: ReadonlyMap<string, NameCell>;
}

/**
 * THE RASTER SEAM: what cuts the names. `atlas` cuts every label at `ratio` texels a CSS px into one atlas — the SAME object while the
 * labels and the ratio stand (the pass uploads an atlas when it moves) — or answers null while it cannot (its face not landed yet; no
 * canvas in this realm): the board is drawn without names, honestly. `onVersion`, when it has one, tells when an atlas it could not cut
 * can be cut now — the desk asks again.
 */
export interface NameRaster {
  atlas(labels: readonly string[], ratio: number): NamesAtlas | null;
  onVersion?(fn: () => void): () => void;
}

/** The raster a host LENDS for the names (`deskLayer({ services: [service(TRAY_NAMES, raster)] })`): absent, the desk's own canvas cuts them. */
export const TRAY_NAMES = serviceKey<NameRaster>("tray.names");

/**
 * The atlas's cells for `measures` (each label once, in their order): each its ink's reach and `NAME.air` texels round it, its anchor
 * on a whole texel, laid left to right in rows no wider than `maxWidth` texels (a cell wider than that has a row of its own). The size
 * is the rows' extent; `ratio` is carried for the atlas.
 */
export function packNames(measures: readonly NameMeasure[], ratio: number, maxWidth = 2048): { readonly width: number; readonly height: number; readonly ratio: number; readonly cells: ReadonlyMap<string, NameCell> } {
  const A = NAME.air;
  const cells = new Map<string, NameCell>();
  let x = 0;
  let y = 0;
  let row = 0;
  let width = 1;
  for (const m of measures) {
    if (cells.has(m.label)) continue;
    const w = m.left + m.right + 2 * A;
    const h = m.ascent + m.descent + 2 * A;
    if (x > 0 && x + w > maxWidth) { y += row; x = 0; row = 0; }
    cells.set(m.label, { x, y, w, h, ax: A + m.left, ay: A + m.ascent, width: m.width });
    x += w;
    row = Math.max(row, h);
    width = Math.max(width, x);
  }
  return { width, height: Math.max(1, y + row), ratio, cells };
}

/** A name placed this frame: its label, its centre on screen (CSS px, on the frame's device grid), its cell. */
export interface PlacedName {
  readonly label: string;
  readonly cx: number;
  readonly cy: number;
  readonly cell: NameCell;
}

/**
 * Where each drawn specimen's name sits this frame: centred under it, `NAME.below` pitches under its foot and `NAME.drop` lower — its
 * centre on the device grid, so the atlas's texels fall on the screen's pixels. A label the atlas has no cell for is not cut.
 */
export function namesOf(specimens: readonly { readonly label: string; readonly screen: { readonly x0: number; readonly x1: number; readonly y1: number } }[], atlas: NamesAtlas, dpr: number): PlacedName[] {
  const out: PlacedName[] = [];
  for (const s of specimens) {
    const cell = atlas.cells.get(s.label);
    if (cell === undefined) continue;
    const cx = (s.screen.x0 + s.screen.x1) / 2;
    const cy = s.screen.y1 + NAME.below * DRAWER.pitch + NAME.drop;
    out.push({ label: s.label, cx: Math.round(cx * dpr) / dpr, cy: Math.round(cy * dpr) / dpr, cell });
  }
  return out;
}

/** A box on screen no hole's centre falls in, CSS px. */
export interface KeepOut {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** The boxes the holes keep off: each name's box (its width × `NAME.box`, centred on it) grown by a hole's reach and its air (`DRILL`). */
export function nameKeepOut(names: readonly PlacedName[]): KeepOut[] {
  const reach = DRILL.radius + DRILL.chamfer + DRILL.air;
  return names.map((n) => {
    const hx = n.cell.width / 2 + reach;
    const hy = NAME.box / 2 + reach;
    return { x0: n.cx - hx, y0: n.cy - hy, x1: n.cx + hx, y1: n.cy + hy };
  });
}

/**
 * Petition I64-f — the boxes a HOST clears (`handle.tray.clear`): its rects, CSS px from the drawer's top-left — fixed to the drawer,
 * so they slide with it and never scroll with the board — on screen where the drawer is drawn (`at`, its top-left), each grown as a
 * name's box is (a hole's reach and its air): no part of a hole within it.
 */
export function clearKeepOut(rects: readonly KeepOut[], at: { readonly x: number; readonly y: number }): KeepOut[] {
  const reach = DRILL.radius + DRILL.chamfer + DRILL.air;
  return rects.map((r) => ({ x0: at.x + r.x0 - reach, y0: at.y + r.y0 - reach, x1: at.x + r.x1 + reach, y1: at.y + r.y1 + reach }));
}

/**
 * The CARVED colour of the wood under a name's `cover` (0…1; sRGB in and out, as wood.ts `woodAt` gives it): cut — darkened by the
 * cut's depth — then filled at the cover's share, the fill taking the grain's tone a little (its share of the wood's own over the
 * earlywood). On a flat floor (the inside of a letter) lit by the lamp it is drawn at exactly these bytes by day.
 */
export function carvedAt(wood: RGB, cover: number, look: NameLook = NAME_LOOK, early: RGB = WALNUT_LOOK.early): RGB {
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const alb = (wood[i] as number) * (1 - look.cut * cover);
    const fill = (look.ink[i] as number) * (0.95 + 0.05 * (alb / Math.max(early[i] as number, 0.05)));
    out[i] = alb + (fill - alb) * cover * look.cover;
  }
  return out as unknown as RGB;
}
