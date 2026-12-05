// THE DRAWER (design-017 §5, §7; design-018 §5) — where the pegboard sits on screen, in CSS px, and how it moves: widgetlab rev 1's
// drawer (`translate(-50%, 112%) → 0` in 340 ms on `cubic-bezier(0.32,0.72,0,1)`, top radius 22) on the desk. A PURE module: the
// tray pass shades the rect it returns, the flux publishes the same rect to core's hit tests, the tests read both.

import { cubicBezierEase, trayScrollMax } from "@ice/kernel";

/** The drawer's numbers (design-017 §7). Lengths are CSS px; times ms. */
export const DRAWER = {
  /** The pegboard's pitch — the research's unit on screen, chosen by eye for a UI board. */
  pitch: 40,
  /** `min(1120 px, 100 % − 32 px)`, snapped DOWN to whole pitches (its sides a solid border — lattice.ts `PEG.border`, D-K3.1). */
  maxWidth: 1120,
  margin: 16,
  /** ≈ 44 % of the view high, clamped. */
  heightFrac: 0.44,
  minHeight: 220,
  maxHeight: 640,
  /**
   * The top corners' radius — a hardboard panel's, about SKÅDIS's ¼ pitch (design-018 §2: widgetlab's 22 read as a card) — and the
   * ARRIS: the board's edge, a quarter-round this wide where its face meets the outline, in the face's own material (the rim retired;
   * D-R1.1 — the thinner end of design-018's 1.5–2: at 2 px the lit top edge read as a thin cream rim again).
   */
  radius: 10,
  arris: 1.5,
  /** The edge's inner shadow on the lamp's side (D-R1.2): black at this alpha just inside the edge, fading over this many px. */
  inner: { alpha: 0.18, width: 3 },
  /**
   * The HEADER (design-018 R4 — James, 2026-09-28: "make the fade stronger and more gap, and design the filters nicely at that empty
   * safe top space instead"): a CLEAR band this high under the face's top edge (inside the arris) where what hangs on the board — the
   * specimens, their shadows and their tags — and the holes are wholly gone: the plain face, on which the bar lays
   * its category chips as label tape (`<TrayBar>`, @ice/react — the handle's `anchor().drawer.header`). The face's portal clip starts
   * this far down, so nothing of the content is even drawn above it.
   */
  header: 48,
  /**
   * The CONTENT's fade under the header (design-018 §4, R4): the specimens, their shadows, their tags and the holes
   * fade in over this band (CSS px, 0.8 pitch) — `smoothstep(top + header, top + header + fade, y)`, `top` the face's top edge — the
   * feather on the face's portal clip (R1's 28 px band at the edge itself, stretched and moved down: D-R4.1). The board does not fade.
   */
  fade: 32,
  /** The slide: widgetlab rev 1's curve. */
  slideMs: 340,
  curve: [0.32, 0.72, 0, 1] as const,
  /** Black over the desk at the full slide: widgetlab's 10 % by day, 40 % by night. */
  dim: { day: 0.1, night: 0.4 },
  /**
   * The shadows on the desk: the ROOM's, round the whole outline (what shows above the drawer: it lies over the desk), and the LAMP's,
   * pushed along its ground direction — each the outline's SDF blurred σ, at α.
   */
  shadow: { room: { sigma: 14, alpha: 0.22 }, lamp: { sigma: 18, alpha: 0.18, push: 8 } },
  /** The rubber band: its asymptote and stiffness (iOS's curve), how long the scroll input must be quiet before it lets go, the settle's spring. */
  band: { max: 72, c: 0.55, letGoMs: 120, hz: 8 },
  /** A specimen's hover lift spring (K5a). */
  hoverHz: 7,
  /** A click's slop. */
  slop: 4,
} as const;

/**
 * The drawer as a HOST sets it (petition I21 — `deskLayer({ tray })`, read at the mount): its FOOT inset, CSS px (default 0) — the lay's
 * visible content ends this far above the board's bottom edge, where a host's chrome floats over the board's own face.
 * There nothing of the content shows and no hole opens — the mirror of the HEADER: the face's portal clip ends at it, the VEIL lays
 * the plain board over it whole and fades out over `footFade` above it — and the scroll's range grows by it, so the last line is
 * still reached. The board itself runs to its edge.
 */
export interface TrayOptions {
  readonly foot?: number;
  /** Fade above the foot inset, CSS px (default 32). Independent of the header; 0 gives a hard edge. */
  readonly footFade?: number;
  /**
   * Petition I64 — THE BOARD: `"hardboard"` (absent) — the tempered hardboard and its punched slots, as ever; `"walnut"` — solid
   * walnut, oiled, its edge an eased quarter-round in its own wood (`WOOD_DRAWER`), round holes drilled blind on a square pitch
   * (lattice.ts `DRILL`), the desk's light and colour law on it by day and by night (tray/wood.ts, shaders/tray/wood.wgsl).
   */
  readonly board?: "hardboard" | "walnut";
  /**
   * Petition I64 — EDGE TO EDGE (the walnut's alone; with the hardboard the mount refuses it — its punched lattice keeps its sawn
   * border): the board spans the view's whole width, square at the top (`WOOD_DRAWER.bleed`), its holes running off both sides evenly;
   * the LAY stays where it lays today (`drawerLay` — the middle, whole pitches, at most 1120).
   */
  readonly bleed?: boolean;
  /**
   * Petition I64-c — the CSS font family the walnut's carved names are cut in (the host's sans: `600 10.5px <family>`, tracked 0.25 —
   * tray/names.ts `NAME`); the walnut's alone. Absent, the desk's own sans. A host that cuts its names itself lends its raster instead
   * (`TRAY_NAMES`).
   */
  readonly nameFont?: string;
}

/**
 * Petition I64 — THE WALNUT BOARD'S DRAWER: its EDGE, an eased quarter-round this wide (CSS px) in the face's own wood, catching the
 * lamp only faintly (`edgeLight` of the relief at the outline: an edge that reads as the board ending, never a rim); no inner shadow;
 * floating, its top corners' radius and its shadows on the desk — the room's round the outline and the lamp's pushed along its ground
 * direction, each the outline's SDF blurred σ at α (the hardboard's are `DRAWER`'s).
 */
export const WOOD_DRAWER = {
  edge: 2,
  edgeLight: 0.35,
  radius: 14,
  shadow: { room: { sigma: 12, alpha: 0.18 }, lamp: { sigma: 16, alpha: 0.12, push: 5 } },
  /** Edge to edge (`bleed`): no corner, and shadows that sit closer — the room's lighter, the lamp's pushed less. */
  bleed: { radius: 0, shadow: { room: { sigma: 10, alpha: 0.16 }, lamp: { sigma: 16, alpha: 0.1, push: 3 } } },
} as const;

/** The drawer's outline as a board draws it: its top corners' radius, its edge's width, the edge's inner shadow, the shadows it casts (CSS px). */
export interface TrayShape {
  readonly radius: number;
  readonly edge: number;
  readonly inner: { readonly alpha: number; readonly width: number };
  readonly shadow: {
    readonly room: { readonly sigma: number; readonly alpha: number };
    readonly lamp: { readonly sigma: number; readonly alpha: number; readonly push: number };
  };
}

/** Does the board run edge to edge (I64)? The walnut's, asked for: the hardboard never does. */
export function bleeds(opts: Pick<TrayOptions, "board" | "bleed"> = {}): boolean {
  return opts.board === "walnut" && opts.bleed === true;
}

/** The shape of the board a host names (I64): the hardboard's `DRAWER` numbers, or the walnut's (`WOOD_DRAWER`) — floating, or edge to edge. */
export function shapeOf(opts: Pick<TrayOptions, "board" | "bleed"> = {}): TrayShape {
  if (opts.board !== "walnut") return { radius: DRAWER.radius, edge: DRAWER.arris, inner: DRAWER.inner, shadow: DRAWER.shadow };
  const B = bleeds(opts) ? WOOD_DRAWER.bleed : WOOD_DRAWER;
  return { radius: B.radius, edge: WOOD_DRAWER.edge, inner: { alpha: 0, width: 0 }, shadow: B.shadow };
}

/**
 * How far the drawer's shadows reach past its outline (CSS px): three of the wider blur's σ and the lamp's push — tray.wgsl's `reach`,
 * one law. Closed, the drawer rests this far below the view, so nothing of it — its shadows included — is on screen (design-018 §5).
 */
export const SHADOW_REACH = 3 * Math.max(DRAWER.shadow.lamp.sigma, DRAWER.shadow.room.sigma) + DRAWER.shadow.lamp.push;

/** A rect on screen, CSS px: the drawer's outline box as drawn (its top-left, its width, its FULL height — the part below the view included). */
export interface DrawerRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The drawer's size in a view: whole pitches wide (≤ 1120, ≤ the view − 32), ≈ 44 % of the view high, clamped. */
export function drawerSize(vw: number, vh: number): { readonly w: number; readonly h: number } {
  const P = DRAWER.pitch;
  const w = P * Math.max(2, Math.floor(Math.min(DRAWER.maxWidth, vw - 2 * DRAWER.margin) / P));
  const h = Math.min(DRAWER.maxHeight, Math.max(DRAWER.minHeight, Math.round(DRAWER.heightFrac * vh)));
  return { w, h };
}

/**
 * The drawer as drawn at slide `p` (0 closed … 1 open): centred on whole CSS px — open, its bottom flush with the view; closed, wholly
 * below it with its shadows' reach (design-018 §5: no lip — at p 0 nothing of the drawer is on screen, and nothing is drawn). Edge to
 * edge (`bleed`, I64) the board spans the view's whole width, at the same height and slide.
 */
export function drawerRect(vw: number, vh: number, p: number, bleed = false): DrawerRect {
  const { w, h } = drawerSize(vw, vh);
  const y = vh + SHADOW_REACH - (h + SHADOW_REACH) * p;
  return bleed ? { x: 0, y, w: vw, h } : { x: Math.round((vw - w) / 2), y, w, h };
}

/**
 * THE LAY's band (petition I64): where the board lays its specimens across, CSS px — its left edge on screen and its width. It is today's
 * drawer (`drawerRect`'s x and width: the middle, whole pitches, at most 1120) whether the board floats or runs edge to edge.
 */
export function drawerLay(vw: number, vh: number): { readonly x: number; readonly w: number } {
  const { w } = drawerSize(vw, vh);
  return { x: Math.round((vw - w) / 2), w };
}

/**
 * What of the board's CONTENT shows at screen `y` under a drawer drawn at `rect` (design-018 §4, R4) — the shaders' law on the CPU (the
 * face's feather in `portal_cover`, `tray_board`'s holes, the tags' draw): 0 above the face and in its header, the
 * smoothstep over `fade` under it, 1 past it — and with a host's `foot` (I21) the same mirrored at the board's bottom edge: 1 down to
 * `footFade` above the foot's line, the smoothstep down to 0 at it, 0 in the foot (`tray_veil`'s two quads, one law). The header lies
 * under the board's edge (`shape`, I64: the walnut's is 2 px; the hardboard's arris by default).
 */
export function contentShown(rect: DrawerRect, y: number, foot = 0, footFade: number = DRAWER.fade, shape: Pick<TrayShape, "edge"> = { edge: DRAWER.arris }): number {
  const t = Math.min(Math.max((y - rect.y - shape.edge - DRAWER.header) / DRAWER.fade, 0), 1);
  const top = t * t * (3 - 2 * t);
  if (!(foot > 0)) return top;
  const line = rect.y + rect.h - foot;
  if (footFade <= 0) return y < line ? top : 0;
  const b = Math.min(Math.max((line - y) / footFade, 0), 1);
  return Math.min(top, b * b * (3 - 2 * b));   // the veil lays the larger of its two ramps' alphas — a short drawer's may meet
}

/** The slide's ease: widgetlab rev 1's `cubic-bezier(0.32,0.72,0,1)`, the exact curve CSS runs (the kernel's). */
export const slideEase: (t: number) => number = cubicBezierEase(...DRAWER.curve);

/**
 * The rubber band (design-017 §3): what a pull of `stretch` px past an end SHOWS — iOS's curve, `B·(1 − 1/(1 + |s|·c/B))`,
 * signed: ever less per px pulled, never past `B`.
 */
export function band(stretch: number): number {
  const B = DRAWER.band.max;
  const a = Math.abs(stretch);
  return Math.sign(stretch) * B * (1 - 1 / (1 + (a * DRAWER.band.c) / B));
}

/**
 * How far the board scrolls before the band (design-017 §8; K5a — K3's 26-row stub retired): the laid content's foot (`TrayContent.bottom`,
 * board px) plus a pitch, less the face the drawer shows (its whole height: the face runs to the outline — design-018 §2 — less a host's
 * `foot` inset, I21: the last line comes to rest a pitch above the foot's line) — kernel `trayScrollMax`; 0 with nothing laid.
 */
export function scrollRange(vw: number, vh: number, bottom: number, foot = 0): number {
  const { h } = drawerSize(vw, vh);
  return trayScrollMax(bottom, h - foot, DRAWER.pitch);
}
