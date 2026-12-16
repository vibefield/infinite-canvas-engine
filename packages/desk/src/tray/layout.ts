// The tray's own record (tray.wgsl `t`) — the block the pass writes beside its light block (tray/pass.ts) and the struct its
// program composes after the kit's (tray/shaders.ts): a pass's records in its layout.ts, as the marks and the kinds keep theirs.

import { defineStruct } from "../engine/struct";

/** The tray's own block (tray.wgsl `t`). */
export const TrayUniforms = defineStruct("TrayUniforms", [
  ["view", "vec4f"],     // the view: CSS width, height, dpr, the pitch (CSS px)
  ["rect", "vec4f"],     // the drawer as drawn (drawer.ts `drawerRect`): left, top, width, full height — CSS px
  ["rowBase", "i32"],    // THE CARRY (lattice.ts): the shown scroll's whole rows…
  ["frac", "f32"],       // …and the fraction of a row, the only part of the scroll in an f32
  ["fp", "f32"],         // pitches per device px — the footprint every band fades by
  ["dim", "f32"],        // the dim's alpha this frame
  ["shape", "vec4f"],    // the top corners' radius, the arris (the board's edge) — CSS px; its inner shadow's alpha, its width (CSS px)
  ["hole", "vec4f"],     // the stadium's radius and straight half-length, the rim fillet k, the solid side border — pitches
  ["depth", "vec4f"],    // the board's thickness, its height off the mat — pitches; the phase: columns, rows
  ["lamp", "vec4f"],     // the unit direction to the lamp (x right, y down, z toward the eye), its angular radius (rad)
  ["room", "vec4f"],     // the room's shadow round the outline: σ, α — CSS px; —, —
  ["shadow", "vec4f"],   // the lamp's shadow: σ, α, its push along the lamp's ground direction (x, y) — CSS px
  ["face", "vec4f"],     // the tempered face, linear
  ["faceSrgb", "vec4f"], // …and its configured byte (sRGB): the plain face's colour lit flat
  ["edge", "vec4f"],     // the punched fibre, linear
  ["cavity", "vec4f"],   // the room's light on the mat in a hole: at its edge, at its heart, over what width (pitches)
  ["keepFace", "vec4f"], // each band's share at this footprint (tray.wgsl, the research's fade): the face's grain (≈ 19 a pitch), —, 85, 190…
  ["keepFine", "vec4f"], // …its 210 (bump) · 42 · 105 (flecks)…
  ["keepEdge", "vec4f"], // …and the punched fibre's 9 · 18 · 36
  ["fade", "vec4f"],      // the content's fade under the header (design-018 §4, R4): its band F, the clear header H above it, CSS px; a host's foot inset (I21; 0 none); its fade band, CSS px
]);

/**
 * Petition I64 — THE WALNUT BOARD'S own block (wood.wgsl `w`), beside the tray's (whose view, rect, carry, dim, shape, lamp, shadows
 * and fades it shares): the wood's look and bands (tray/wood.ts `WALNUT_LOOK`), the drill (lattice.ts `DRILL`).
 */
export const WoodUniforms = defineStruct("WoodUniforms", [
  ["early", "vec4f"],           // the earlywood (sRGB), the rings' pitch (CSS px)
  ["late", "vec4f"],            // the latewood (sRGB), its share
  ["pore", "vec4f"],            // the pores (sRGB), their share
  ["figure", "vec4f"],          // the grain's wander (rings), the tone's share, the streaks', the board's seed
  ["offset", "vec4f"],          // the wood's offsets across and down (CSS px), the edge's light (its share of the relief at the outline), —
  ["bands", "array<vec4f, 7>"], // each band, in wood.ts `WoodBands`' order: its cells a CSS px across, then n and d (n/d cells a pitch), —
  ["drill", "vec4f"],           // a hole's radius, its chamfer, its depth (CSS px), the first drilled row
  ["drill2", "vec4f"],          // the side margin (CSS px in from each side; < 0 — none), —, —, —
  ["floor", "vec4f"],           // a hole's floor: in the board's shade, lit; at its wall, at its middle
  ["names", "vec4f"],           // I64-c: the names' atlas (texels, w and h); the boxes no hole is drilled in (their count); —
  ["ink", "vec4f"],             // the carved names' fill (sRGB), its share of the cover
  ["carve", "vec4f"],           // the cut's depth (the wood darkened under the cover), its walls' relief; —, —
  ["plank", "vec4f"],           // I66: the plank (1 laid, 0 the veil), its shadow's alpha at its line, the shadow's reach (CSS px), the contact's alpha
  ["plank2", "vec4f"],          // I66: the contact's reach, the plank's lower edge (CSS px), its seam (0 at rest … 1, `plankSeam`), —
  ["grain", "vec4f"],           // I66: a grain of its own (tray/wood.ts `WoodGrain`; all 0 — none, the walnut's rings): its lines' jitter, half width, soft edge, breaks
  ["grain2", "vec4f"],          // I66: its lines' strength — floor, span, curve —; the breaks' cells a CSS px across
  ["grain3", "vec4f"],          // I66: its pores' threshold, from and to; —, —
]);

/**
 * Petition I64-c — one carved NAME as the walnut's names pipeline reads it (a storage array, by instance): its cell on screen and in the
 * names' atlas (src/tray/names.ts `namesOf`, placed by tray/pass.ts).
 */
export const TrayNameStruct = defineStruct("TrayName", [
  ["at", "vec4f"],              // the cell on screen, device px: its top-left (x, y), its size (w, h)
  ["cell", "vec4f"],            // the cell in the atlas, texels: its top-left (x, y); texels a device px (the atlas's ratio over the frame's); —
]);
