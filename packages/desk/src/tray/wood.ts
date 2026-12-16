// THE WALNUT BOARD on the CPU (petition I64, 2026-12-05) — shaders/tray/wood.wgsl's arithmetic, number for number: the wood's look
// (theme.ts `WALNUT`, parsed), every band of the wood on a lattice of n/d cells a PITCH with its row CARRIED exactly — the board's whole
// rows an integer, only their small rest a float, so the wood is as exact 10⁶ rows down as at the top (the hardboard's lattice keeps
// the same law, lattice.ts) — the value noise read from the pre-gathered hash texels (hash.ts), the wood's colour; the hole nearest a
// point, the board's law of which holes it drills, and the shade of a drilled hole's floor. A PURE module: the pass reads its look and
// bands, the tests hold the GPU to it.
//
// A board point: `x` CSS px across from the board's CENTRE LINE (the holes' columns are centred there, and the grain is anchored there
// with them, so the wood under the lay stays put while the view's width moves), and down the board the carry's whole row `R` and its
// fraction `fy` (lattice.ts `pointAt`).

import { type RGB, rgb, TEAK, WALNUT } from "../theme";
import { DRAWER, type WoodBoard } from "./drawer";
import { HASH_SIZE } from "./hash";
import { DRILL } from "./lattice";
import { TRAY_LOOK } from "./look";

/** A band of the wood: its cells a CSS px ACROSS the board (`x`), and DOWN it `n/d` cells a pitch — a rational, so the carry keeps its lattice exact. */
export interface WoodBand {
  readonly x: number;
  readonly n: number;
  readonly d: number;
}

/**
 * The wood's bands, after the petition's reference `wood_albedo` (kind-pegboard.js): the grain's broad and finer WANDER (the drift's
 * two fbms), the rings' uneven pitch (`ringNoise`), the RINGS, the STREAKS along the grain, the board's slow TONE, the PORES.
 */
export interface WoodBands {
  readonly drift: WoodBand;
  readonly drift3: WoodBand;
  readonly ringNoise: WoodBand;
  readonly rings: WoodBand;
  readonly streak: WoodBand;
  readonly tone: WoodBand;
  readonly pores: WoodBand;
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** A band of `x` cells a CSS px across and `num/den` a CSS px down, on a board of `pitch` CSS px a row: n/d cells a pitch, reduced. */
function band(x: number, num: number, den: number, pitch: number): WoodBand {
  const n = pitch * num;
  const g = gcd(n, den);
  return { x, n: n / g, d: den / g };
}

/** A band as a look names it: `[across, num, den]` — cells a CSS px across, and `num/den` cells a CSS px down (I66). */
export type WoodBandSpec = readonly [number, number, number];

/**
 * The bands of a wood whose rings stand `ring` CSS px apart (a whole number) on a board of `pitch` CSS px a row — the reference's own
 * frequencies, each a CSS px down the board as a fraction: the drift's 1/250 and 3/250, the rings' noise 0.23 a ring, the rings, the
 * streaks' 6/25, the tone's 7/2000, the pores' 5/4. A grain of its own (I66, the teak's `WoodGrain`) names its drift, its streaks and its
 * pores; the rest are the walnut's.
 */
export function woodBands(ring: number, pitch: number, own?: Pick<WoodGrain, "drift" | "drift3" | "streak" | "pores">): WoodBands {
  const of = (spec: WoodBandSpec | undefined, x: number, num: number, den: number): WoodBand => (spec === undefined ? band(x, num, den, pitch) : band(spec[0], spec[1], spec[2], pitch));
  return {
    drift: of(own?.drift, 0.0013, 1, 250),
    drift3: of(own?.drift3, 0.0052, 3, 250),
    ringNoise: band(0.0007, 23, 100 * ring, pitch),
    rings: band(0, 1, ring, pitch),
    streak: of(own?.streak, 0.004, 6, 25),
    tone: band(0.0016, 7, 2000, pitch),
    pores: of(own?.pores, 0.07, 5, 4),
  };
}

/**
 * I66 — A GRAIN OF ITS OWN (theme.ts `TEAK.grain`; the walnut has none): its drift's, streaks' and pores' bands, its pores' threshold,
 * and its rings drawn as LINES — each ring's line at its own place across the ring (`jitter`, of a ring), `half` wide each side and
 * `soft` more (CSS px), its strength `floor + span × mix(h, h², curve)` from its ring's hash `h`, broken along the grain by `breaks` on
 * cells `breakAcross` a CSS px (wood.wgsl `wood_albedo`'s second arm).
 */
export interface WoodGrain {
  readonly drift: WoodBandSpec;
  readonly drift3: WoodBandSpec;
  readonly streak: WoodBandSpec;
  readonly pores: WoodBandSpec;
  readonly poreFrom: number;
  readonly poreTo: number;
  readonly jitter: number;
  readonly half: number;
  readonly soft: number;
  readonly floor: number;
  readonly span: number;
  readonly curve: number;
  readonly breaks: number;
  readonly breakAcross: number;
}

/** A wood's look as the walnut's pass and its twin read it: theme.ts's bytes parsed (sRGB 0…1), its figure, its bands on the drawer's pitch. */
export interface WoodLook {
  readonly early: RGB;
  readonly late: RGB;
  readonly pore: RGB;
  /** The latewood's and the pores' shares; the rings' pitch (CSS px); the grain's wander (rings); the tone's and the streaks' shares. */
  readonly share: number;
  readonly pores: number;
  readonly ring: number;
  readonly warp: number;
  readonly tone: number;
  readonly streak: number;
  /** The board's seed, and its wood's offsets across and down (CSS px). */
  readonly seed: number;
  readonly offset: readonly [number, number];
  readonly bands: WoodBands;
  /** A drilled hole's floor — in the board's shade, lit — and its wall's darkening — at the wall, at the middle (lattice.ts `DRILL`'s by default). */
  readonly floor: readonly [number, number];
  readonly wall: readonly [number, number];
  /** I66 — the grain of its own (the teak's), or none: the walnut's rings, latewood at each ring's end. */
  readonly grain: WoodGrain | null;
}

/** THE WALNUT (theme.ts `WALNUT`), as the pass and its twin read it. */
export const WALNUT_LOOK: WoodLook = {
  early: rgb(WALNUT.early.css),
  late: rgb(WALNUT.late.css),
  pore: rgb(WALNUT.pore.css),
  share: WALNUT.share,
  pores: WALNUT.pores,
  ring: WALNUT.ring,
  warp: WALNUT.warp,
  tone: WALNUT.tone,
  streak: WALNUT.streak,
  seed: WALNUT.seed,
  offset: WALNUT.offset,
  bands: woodBands(WALNUT.ring, DRAWER.pitch),
  floor: DRILL.floor,
  wall: DRILL.wall,
  grain: null,
};

/** THE TEAK (theme.ts `TEAK`, petition I66), as the pass and its twin read it — the walnut's law, its own numbers, and its own grain. */
export const TEAK_LOOK: WoodLook = {
  early: rgb(TEAK.early.css),
  late: rgb(TEAK.late.css),
  pore: rgb(TEAK.pore.css),
  share: TEAK.share,
  pores: TEAK.pores,
  ring: TEAK.ring,
  warp: TEAK.warp,
  tone: TEAK.tone,
  streak: TEAK.streak,
  seed: TEAK.seed,
  offset: TEAK.offset,
  bands: woodBands(TEAK.ring, DRAWER.pitch, TEAK.grain),
  floor: TEAK.floor,
  wall: TEAK.wall,
  grain: TEAK.grain,
};

/** The look of a wood board by its name (I64, I66). */
export function woodLook(board: WoodBoard): WoodLook {
  return board === "teak" ? TEAK_LOOK : WALNUT_LOOK;
}

/** A band's row down the board: its whole cells `i` (an integer) and the fraction of one `f`, in [0, 1). */
export interface WoodY {
  readonly i: number;
  readonly f: number;
}

/**
 * Band `b`'s row at a board point — its carried row `R` and fraction `fy` — moved `off` CSS px down it: R = d·Q + r, so n·Q whole cells
 * exactly, and only the rest, (r + fy + off / pitch)·n/d, a float (wood.wgsl `wood_y`).
 */
export function woodY(R: number, fy: number, off: number, b: WoodBand, pitch: number): WoodY {
  const q = Math.floor(R / b.d);
  const v = ((R - q * b.d + fy + off / pitch) * b.n) / b.d;
  const k = Math.floor(v);
  return { i: b.n * q + k, f: v - k };
}

/** The next octave's row: twice the cells, moved `add` cells (wood.wgsl `wood_twice`). */
function twice(y: WoodY, add: number): WoodY {
  const v = 2 * y.f + add;
  const k = Math.floor(v);
  return { i: 2 * y.i + k, f: v - k };
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (lo: number, hi: number, x: number): number => {
  const t = Math.min(Math.max((x - lo) / (hi - lo), 0), 1);
  return t * t * (3 - 2 * t);
};

/** A texel's channel `c` of the pre-gathered hash (0…1), at (i, j) wrapping at the side. */
const texel = (texels: Uint8Array, i: number, j: number, c: number): number => (texels[((j & (HASH_SIZE - 1)) * HASH_SIZE + (i & (HASH_SIZE - 1))) * 4 + c] as number) / 255;

/** Value noise at `x` cells across and a carried row, on the smoothstep fade: its four corners pre-gathered in one texel, read at the seed's offset (wood.wgsl `wood_noise`). */
function noise(texels: Uint8Array, x: number, y: WoodY, seed: number): number {
  const ix = Math.floor(x);
  const fx = x - ix;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = y.f * y.f * (3 - 2 * y.f);
  const i = ix + seed;
  const j = y.i + (Math.imul(seed, 2654435761) >>> 24);
  return mix(mix(texel(texels, i, j, 0), texel(texels, i, j, 1), sx), mix(texel(texels, i, j, 2), texel(texels, i, j, 3), sx), sy);
}

/** `octaves` of it, each twice the last's cells and moved `(ax, ay)` cells, its seed stepped by `step`: normalised to 0 … 1 (wood.wgsl `wood_fbm`). */
function fbm(texels: Uint8Array, x0: number, y0: WoodY, seed: number, octaves: number, step: number, ax: number, ay: number): number {
  let x = x0;
  let y = y0;
  let a = 0.5;
  let sum = 0;
  let norm = 0;
  for (let k = 0; k < octaves; k++) {
    sum += a * noise(texels, x, y, seed + k * step);
    norm += a;
    x = 2 * x + ax;
    y = twice(y, ay);
    a *= 0.5;
  }
  return sum / norm;
}

/**
 * THE WOOD at a board point (wood.wgsl `wood_albedo`): rift-sawn, oiled and matte — the RINGS, thin bands of latewood at an uneven pitch,
 * each its own strength, wandering with the grain's drift; long STREAKS of colour along the grain; the board's slow TONE; open PORES as
 * short dashes along it, faded where a dash is under ~2 device px. sRGB 0…1, as the configured bytes are: a flat face lit by the lamp is
 * drawn at exactly these. `texels`: the pre-gathered hash (hash.ts `hashTexels`); `fpx`: CSS px a device px.
 */
export function woodAt(texels: Uint8Array, x: number, R: number, fy: number, fpx: number, look: WoodLook = WALNUT_LOOK): RGB {
  const P = DRAWER.pitch;
  const B = look.bands;
  const s = look.seed;
  const gx = x + look.offset[0];
  const oy = look.offset[1];
  const drift = look.warp * (18 * (fbm(texels, gx * B.drift.x, woodY(R, fy, oy, B.drift, P), s, 5, 101, 17.3, 9.1) - 0.5)
    + 5 * (fbm(texels, gx * B.drift3.x, woodY(R, fy, oy, B.drift3, P), s + 7, 3, 131, 5.3, 11.9) - 0.5));
  const dy = oy + drift;
  const ring = look.ring;
  const rn = noise(texels, gx * B.ringNoise.x, woodY(R, fy, dy, B.ringNoise, P), s + 3);
  const rc = woodY(R, fy, dy + 1.7 * ring * (rn - 0.5), B.rings, P);
  const pn = noise(texels, gx * B.pores.x, woodY(R, fy, dy, B.pores, P), s + 91);
  const G = look.grain;
  let late: number;
  let pore: number;
  if (G === null) {
    // the walnut's: latewood at each ring's end, every ring its own strength along its whole length; a few short pores
    const strength = 0.4 + 0.6 * texel(texels, rc.i + s + 5, 17, 0);
    const aa = (fpx / ring) * 1.5;
    const band = smoothstep(1 - 0.24 - aa, 1 - 0.24 * 0.4, rc.f) * (1 - smoothstep(1 - aa * 0.5, 1, rc.f)) * strength;
    late = mix(0.25, band, smoothstep(2.5, 6, ring / fpx));
    pore = smoothstep(0.86, 0.97, pn) * smoothstep(0.55, 1.3, 1 / fpx) * (0.6 + 0.4 * late);
  } else {
    // I66, a grain of its own: each ring a LINE at its own place across the ring, its strength on a curve and broken along the grain
    const h = texel(texels, rc.i + s + 5, 17, 0);
    const broken = noise(texels, gx * G.breakAcross, { i: rc.i, f: 0 }, s + 211);
    const strength = (G.floor + G.span * mix(h, h * h, G.curve)) * mix(1, smoothstep(0.3, 0.7, broken), G.breaks);
    const c = 0.5 + G.jitter * (texel(texels, rc.i + s + 9, 29, 0) - 0.5);
    const d = Math.abs(rc.f - c) * ring;
    const band = (1 - smoothstep(G.half - 0.5 * fpx, G.half + G.soft + 0.5 * fpx, d)) * strength;
    late = mix(0.25, band, smoothstep(2.5, 6, ring / fpx));
    pore = smoothstep(G.poreFrom, G.poreTo, pn) * smoothstep(0.55, 1.3, 1 / fpx) * (0.6 + 0.4 * late);
  }
  const st = fbm(texels, gx * B.streak.x, woodY(R, fy, dy, B.streak, P), s + 31, 3, 131, 5.3, 11.9) - 0.5;
  const tone = fbm(texels, gx * B.tone.x, woodY(R, fy, oy, B.tone, P), s + 57, 3, 131, 5.3, 11.9) - 0.5;
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    let c = mix(look.early[i] as number, look.late[i] as number, late * look.share);
    c *= 1 + look.streak * 2 * st;
    c *= 1 + look.tone * 2 * tone;
    out[i] = Math.min(Math.max(mix(c, look.pore[i] as number, pore * look.pores), 0), 1);
  }
  return out as unknown as RGB;
}

/** The hole nearest a board point: its column (from the centre line) and row, and the point's offset from its centre (CSS px). */
export interface WoodHole {
  readonly col: number;
  readonly row: number;
  readonly dx: number;
  readonly dy: number;
}

/**
 * The hole nearest a board point on the drill's square grid (wood.wgsl `wood_hole`): its column `⌊x / pitch + ½⌋` (half up — WGSL's
 * `round` ties to even, so neither side uses it), its row the carry's own (centres at the middle of each pitch).
 */
export function woodHole(x: number, R: number, fy: number, pitch: number): WoodHole {
  const col = Math.floor(x / pitch + 0.5);
  return { col, row: R, dx: x - col * pitch, dy: (fy - 0.5) * pitch };
}

/**
 * Does the board's law drill hole (col, row) on a board `width` CSS px wide? Its centre at or below `DRILL.top` under the board's top
 * (the first rows, under the header and its fade, are bare) and — on a board that floats — at least `DRILL.margin` in from each side.
 * (Where a name or a host's rect keeps it off is the frame's, not the law's.)
 */
export function woodDrilled(hole: { readonly col: number; readonly row: number }, width: number, pitch: number): boolean {
  if ((hole.row + 0.5) * pitch < DRILL.top) return false;
  return Math.abs(hole.col * pitch) <= width / 2 - DRILL.margin;
}

/**
 * The shade of a drilled hole's floor at an offset from its centre, inside the hole (wood.wgsl `wood_face`): lit where the lamp's ray
 * clears the rim — the floor `DRILL.depth` down along the lamp's ground direction (`lamp`, the unit direction to it) — else the board's
 * shade, darker at the wall; 1 outside the hole, its edge eased over a device px (`fpx` CSS px).
 */
export function woodHoleShade(dx: number, dy: number, fpx: number, lamp: readonly [number, number, number] = TRAY_LOOK.lamp): number {
  const R = DRILL.radius;
  const rr = Math.hypot(dx, dy);
  const inside = 1 - smoothstep(R - 0.5 * fpx, R + 0.5 * fpx, rr);
  const lz = Math.max(lamp[2], 1e-3);
  const lit = 1 - smoothstep(R - fpx, R + fpx, Math.hypot(dx + (lamp[0] / lz) * DRILL.depth, dy + (lamp[1] / lz) * DRILL.depth));
  const wall = mix(DRILL.wall[0], DRILL.wall[1], 1 - smoothstep(0, R, rr));
  return mix(1, mix(DRILL.floor[0], DRILL.floor[1], lit) * wall, inside);
}
