// THE WALNUT BOARD (petition I64, 2026-12-05) — the drawer's other board, a host's choice at the mount (`deskLayer({ tray: { board:
// "walnut" } })`), after the petition's reference board (kind-pegboard.js `BOARD_GLSL`: `wood_albedo`, `bd_face`, `bd_edge`,
// `bd_drawer`, `bd_veil`) in the desk's own structure: oiled walnut, matte, through the desk's colour law (by day a flat face lit by
// the lamp is drawn at its configured bytes; by night the Moon's and the eye's, `night_mat`); its edge an eased quarter-round in its own
// wood; round holes drilled BLIND on a square pitch, their chamfers and floors lit by the board's lamp. Composed AFTER tray.wgsl, whose
// carry (`tray_point`), floor division, outline, blur and colour law (`tray_colour`) it calls by name. A PURE module: the blocks arrive
// as parameters — `u` the mat's struct carrying the desk's light, `t` the tray's (src/tray/layout.ts: the view, the rect, the carry,
// the dim, the shape, the lamp, the shadows, the fades), `w` the wood's (`WoodUniforms`) — and so do the textures.
//
// A board point: x CSS px across from the board's CENTRE LINE (the holes' columns are centred there, and the grain is anchored with
// them, so the wood under the lay stays put while the view's width moves); down the board the carry's whole row R (i32) and its
// fraction fy. Every band of the wood is read on a lattice of n/d cells a PITCH (`w.bands`), so R = d·Q + r gives n·Q whole cells
// exactly and only (r + fy + off / P)·n/d is a float: the wood is exact at any scroll (src/tray/wood.ts is this arithmetic on the CPU).

// ---- the carried lattice
// A band's row down the board: its whole cells and the fraction of one.
struct WoodY { i: i32, f: f32 }

// Band `b` (its cells a CSS px across; n, d — n/d cells a pitch) at a board point (R, fy) moved `off` CSS px down it.
fn wood_y(R: i32, fy: f32, off: f32, b: vec4f, P: f32) -> WoodY {
  let d = i32(b.z);
  let q = peg_floor_div(R, d);
  let v = (f32(R - q * d) + fy + off / P) * b.y / b.z;
  let k = floor(v);
  return WoodY(i32(b.y) * q + i32(k), v - k);
}

// The next octave's row: twice the cells, moved `add` cells.
fn wood_twice(y: WoodY, add: f32) -> WoodY {
  let v = 2.0 * y.f + add;
  let k = floor(v);
  return WoodY(2 * y.i + i32(k), v - k);
}

// Value noise at x cells across and a carried row, on the smoothstep fade: its four corners PRE-GATHERED in one texel of the tray's
// hash texture (src/tray/hash.ts), read at the seed's offset as `peg_vnoise` reads it.
fn wood_noise(ht: texture_2d<f32>, x: f32, y: WoodY, seed: u32) -> f32 {
  let ix = floor(x);
  let f = vec2f(x - ix, y.f);
  let s = f * f * (3.0 - 2.0 * f);
  let k = textureLoad(ht, vec2u((u32(i32(ix)) + seed) & 255u, (u32(y.i) + ((seed * 2654435761u) >> 24u)) & 255u), 0);
  return mix(mix(k.r, k.g, s.x), mix(k.b, k.a, s.x), s.y);
}

// `octaves` of it, each twice the cells of the last and moved `shift` cells, its seed stepped by `sstep`: normalised to 0 … 1.
fn wood_fbm(ht: texture_2d<f32>, x0: f32, y0: WoodY, seed: u32, octaves: i32, sstep: u32, shift: vec2f) -> f32 {
  var x = x0;
  var y = y0;
  var a = 0.5;
  var sum = 0.0;
  var norm = 0.0;
  for (var k = 0; k < octaves; k++) {
    sum += a * wood_noise(ht, x, y, seed + u32(k) * sstep);
    norm += a;
    x = 2.0 * x + shift.x;
    y = wood_twice(y, shift.y);
    a *= 0.5;
  }
  return sum / norm;
}

// ---- the wood
// THE WOOD at a board point: rift-sawn, oiled and matte — the RINGS, thin bands of latewood at an uneven pitch, each its own strength
// (the hash texture at its ring), wandering with the grain's drift; long STREAKS of colour along the grain; the board's slow TONE; open
// PORES as short dashes along it, faded where a dash is under ~2 device px. sRGB, as the configured bytes are. `fpx`: CSS px a device px.
// A GRAIN OF ITS OWN (I66, the teak's: `w.grain*`, src/tray/wood.ts `WoodGrain`; a line's half width > 0 marks it, all 0 none): each ring
// drawn as a LINE at its own place across the ring, its strength on a curve and broken along the grain (a noise read along x at the
// ring's own row), its pores at a threshold of their own. Without one, the walnut's rings, as the walnut drew them.
fn wood_albedo(ht: texture_2d<f32>, t: TrayUniforms, w: WoodUniforms, x: f32, R: i32, fy: f32, fpx: f32) -> vec3f {
  let P = t.view.w;
  let s = u32(w.figure.w);
  let gx = x + w.offset.x;
  let oy = w.offset.y;
  let drift = w.figure.x * (18.0 * (wood_fbm(ht, gx * w.bands[0].x, wood_y(R, fy, oy, w.bands[0], P), s, 5, 101u, vec2f(17.3, 9.1)) - 0.5)
    + 5.0 * (wood_fbm(ht, gx * w.bands[1].x, wood_y(R, fy, oy, w.bands[1], P), s + 7u, 3, 131u, vec2f(5.3, 11.9)) - 0.5));
  let dy = oy + drift;
  let ring = w.early.w;
  let rn = wood_noise(ht, gx * w.bands[2].x, wood_y(R, fy, dy, w.bands[2], P), s + 3u);
  let rc = wood_y(R, fy, dy + 1.7 * ring * (rn - 0.5), w.bands[3], P);
  let pn = wood_noise(ht, gx * w.bands[6].x, wood_y(R, fy, dy, w.bands[6], P), s + 91u);
  let h = textureLoad(ht, vec2u((u32(rc.i) + s + 5u) & 255u, 17u), 0).r;
  var late: f32;
  var pore: f32;
  if (w.grain.y > 0.0) {
    // I66, a grain of its own: each ring a LINE at its own place across the ring, its strength on a curve and broken along the grain
    let g = w.grain;
    let g2 = w.grain2;
    let broken = wood_noise(ht, gx * g2.w, WoodY(rc.i, 0.0), s + 211u);
    let strength = (g2.x + g2.y * mix(h, h * h, g2.z)) * mix(1.0, smoothstep(0.3, 0.7, broken), g.w);
    let c = 0.5 + g.x * (textureLoad(ht, vec2u((u32(rc.i) + s + 9u) & 255u, 29u), 0).r - 0.5);
    let d = abs(rc.f - c) * ring;
    let band = (1.0 - smoothstep(g.y - 0.5 * fpx, g.y + g.z + 0.5 * fpx, d)) * strength;
    late = mix(0.25, band, smoothstep(2.5, 6.0, ring / fpx));
    pore = smoothstep(w.grain3.x, w.grain3.y, pn) * smoothstep(0.55, 1.3, 1.0 / fpx) * (0.6 + 0.4 * late);
  } else {
    // the walnut's: latewood at each ring's end, every ring its own strength along its whole length; a few short pores
    let strength = 0.4 + 0.6 * h;
    let aa = fpx / ring * 1.5;
    let band = smoothstep(1.0 - 0.24 - aa, 1.0 - 0.24 * 0.4, rc.f) * (1.0 - smoothstep(1.0 - aa * 0.5, 1.0, rc.f)) * strength;
    late = mix(0.25, band, smoothstep(2.5, 6.0, ring / fpx));
    pore = smoothstep(0.86, 0.97, pn) * smoothstep(0.55, 1.3, 1.0 / fpx) * (0.6 + 0.4 * late);
  }
  let st = wood_fbm(ht, gx * w.bands[4].x, wood_y(R, fy, dy, w.bands[4], P), s + 31u, 3, 131u, vec2f(5.3, 11.9)) - 0.5;
  let tone = wood_fbm(ht, gx * w.bands[5].x, wood_y(R, fy, oy, w.bands[5], P), s + 57u, 3, 131u, vec2f(5.3, 11.9)) - 0.5;
  var col = mix(w.early.rgb, w.late.rgb, late * w.late.w);
  col *= 1.0 + w.figure.z * 2.0 * st;
  col *= 1.0 + w.figure.y * 2.0 * tone;
  return clamp(mix(col, w.pore.rgb, pore * w.pore.w), vec3f(0.0), vec3f(1.0));
}

// A surface of the board under its lamp: the relief only brightens — `(N·L / L_z)^(1/2.2)`, a flat face exactly 1 — and a normal turned
// from the lamp takes the room's grade (`gobo` the Lambert term), so a face turned away reads as a shadow does, never black. Matte: no
// glint. sRGB in (the configured bytes, as the paper's law takes them), the colour on screen out, through the desk's colour law.
fn wood_lit(u: MatUniforms, t: TrayUniforms, srgb: vec3f, n: vec3f, noise: f32) -> vec3f {
  let L = t.lamp.xyz;
  let lam = clamp(dot(n, L) / max(L.z, 1.0e-3), 0.0, 1.6);
  return tray_colour(u, clamp(srgb * pow(max(lam, 1.0), 1.0 / 2.2), vec3f(0.0), vec3f(1.0)), min(lam, 1.0), noise);
}

// ---- the carved names (I64-c)
// The CARVED wood at a pixel of a name (`p` CSS px): `c` the name's cover there, `g` its slope (cover per CSS px) — the wood cut
// `w.carve.x` deep under the cover, the cut's walls turned by the slope × the relief (`w.carve.y`) and lit by the board's lamp, the fill
// (`w.ink`) laid at its share of the cover, taking the grain's tone a little (src/tray/names.ts `carvedAt` is its albedo on the CPU).
fn wood_carved(ht: texture_2d<f32>, u: MatUniforms, t: TrayUniforms, w: WoodUniforms, p: vec2f, fpx: f32, noise: f32, c: f32, g: vec2f) -> vec3f {
  let b = wood_point(t, p);
  let n = normalize(vec3f(g * w.carve.y, 1.0));
  var alb = wood_albedo(ht, t, w, b.x, b.R, b.fy, fpx) * (1.0 - w.carve.x * c);
  alb = mix(alb, w.ink.rgb * (0.95 + 0.05 * (alb / max(w.early.rgb, vec3f(0.05)))), c * w.ink.w);
  return wood_lit(u, t, alb, n, noise);
}

// ---- the board
// The board point under a pixel (CSS px): x from the board's centre line, the carry's row and its fraction.
struct WoodPoint { x: f32, R: i32, fy: f32 }
fn wood_point(t: TrayUniforms, p: vec2f) -> WoodPoint {
  let pt = tray_point(t, p);
  return WoodPoint(p.x - t.rect.x - 0.5 * t.rect.z, pt.R, pt.fy);
}

// The hole nearest a board point on the drill's square grid — its column (⌊x / P + ½⌋: half up, never `round`'s ties to even), its row
// the carry's own (centres at the middle of each pitch), the point's offset from its centre (CSS px) — and whether the board's LAW drills
// it: its centre at or below the first drilled row and, on a board that floats, `w.drill2.x` in from each side (< 0: none).
struct WoodHole { col: f32, row: i32, d: vec2f, law: bool }
fn wood_hole(t: TrayUniforms, w: WoodUniforms, b: WoodPoint) -> WoodHole {
  let P = t.view.w;
  let col = floor(b.x / P + 0.5);
  let sides = (w.drill2.x < 0.0) || (abs(col * P) <= 0.5 * t.rect.z - w.drill2.x);
  return WoodHole(col, b.R, vec2f(b.x - col * P, (b.fy - 0.5) * P), (b.R >= i32(w.drill.w)) && sides);
}

// The board's FACE at a pixel (`p` CSS px): the wood, and the hole drilled there — `open` 1 where holes are drilled, 0 none (the veil's
// plain board, or a hole kept off). A hole: its chamfer, a 45° ring turned to the hole's axis, lit by the lamp; inside, its floor lit where
// the lamp's ray clears the rim (`depth` along the lamp's ground direction), else the board's shade, darker at the wall.
fn wood_face(ht: texture_2d<f32>, u: MatUniforms, t: TrayUniforms, w: WoodUniforms, p: vec2f, fpx: f32, noise: f32, open: f32) -> vec3f {
  let b = wood_point(t, p);
  var n = vec3f(0.0, 0.0, 1.0);
  var shade = 1.0;
  if (open > 0.0) {
    let h = wood_hole(t, w, b);
    let rr = length(h.d);
    let R = w.drill.x;
    let C = w.drill.y;
    if (h.law && (rr < R + C + fpx)) {
      let dir = h.d / max(rr, 1.0e-4);
      let ring = smoothstep(R - 0.5 * fpx, R + 0.5 * fpx, rr) * (1.0 - smoothstep(R + C - 0.5 * fpx, R + C + 0.5 * fpx, rr));
      n = normalize(mix(n, normalize(vec3f(-dir, 1.0)), ring * open));
      let inside = 1.0 - smoothstep(R - 0.5 * fpx, R + 0.5 * fpx, rr);
      let lg = t.lamp.xy / max(t.lamp.z, 1.0e-3);
      let lit = 1.0 - smoothstep(R - fpx, R + fpx, length(h.d + lg * w.drill.z));
      let wall = mix(w.floor.z, w.floor.w, 1.0 - smoothstep(0.0, R, rr));
      shade = mix(1.0, mix(w.floor.x, w.floor.y, lit) * wall, inside * open);
    }
  }
  return wood_lit(u, t, wood_albedo(ht, t, w, b.x, b.R, b.fy, fpx), n, noise) * shade;
}

// THE EDGE: an eased quarter-round `t.shape.y` wide where the face meets the outline, in the face's own wood; its normal turns toward the
// outline's outward direction, `w.offset.z` of the way at the outline — it catches the lamp only faintly: an edge that reads as the board
// ending, never a rim drawn round it. `o`: the outline's distance there (−edge … 0).
fn wood_edge(ht: texture_2d<f32>, u: MatUniforms, t: TrayUniforms, w: WoodUniforms, p: vec2f, o: f32, fpx: f32, noise: f32) -> vec3f {
  let e = 0.5;
  let gx = tray_outline(t, p + vec2f(e, 0.0)) - tray_outline(t, p - vec2f(e, 0.0));
  let gy = tray_outline(t, p + vec2f(0.0, e)) - tray_outline(t, p - vec2f(0.0, e));
  let g = vec2f(gx, gy) / max(length(vec2f(gx, gy)), 1.0e-6);
  let s = clamp(1.0 + o / max(t.shape.y, 1.0e-3), 0.0, 1.0) * w.offset.z;
  let n = vec3f(s * g, sqrt(max(1.0 - s * s, 0.0)));
  let b = wood_point(t, p);
  return wood_lit(u, t, wood_albedo(ht, t, w, b.x, b.R, b.fy, fpx), n, noise);
}

// A pixel INSIDE the drawer's outline (`o` its distance there), premultiplied: the edge within `t.shape.y` of the outline, the face inside
// it with its holes at `open` — blended across the pixel where they meet. (The hardboard's inner shadow is not the walnut's.)
fn wood_inside(ht: texture_2d<f32>, u: MatUniforms, t: TrayUniforms, w: WoodUniforms, p: vec2f, fpx: f32, o: f32, noise: f32, open: f32) -> vec4f {
  let k = clamp(0.5 + (o + t.shape.y) / fpx, 0.0, 1.0);
  var col = vec4f(0.0);
  if (k > 0.0) { col = vec4f(wood_edge(ht, u, t, w, p, o, fpx, noise), 1.0); }
  if (k < 1.0) { col = mix(vec4f(wood_face(ht, u, t, w, p, fpx, noise, open), 1.0), col, k); }
  return col;
}

// One pixel of the walnut drawer UNDER its specimens (`frag` in device px), the view whole: the dim over the desk, the drawer's shadows on
// it — the room's round the outline, the lamp's pushed along its ground direction — and the board to the outline, its holes at `open`.
// Premultiplied, each pixel drawn once (tray.wgsl `tray_drawer`'s law).
fn wood_drawer(u: MatUniforms, t: TrayUniforms, w: WoodUniforms, frag: vec2f, noise_tex: texture_2d<f32>, noise_samp: sampler, ht: texture_2d<f32>, open: f32) -> vec4f {
  let p = frag / t.view.z;
  let fpx = 1.0 / t.view.z;
  let dim = vec4f(0.0, 0.0, 0.0, t.dim);
  let reach = 3.0 * max(t.shadow.x, t.room.x) + length(t.shadow.zw);
  if ((p.x < t.rect.x - reach) || (p.x > t.rect.x + t.rect.z + reach) || (p.y < t.rect.y - reach)) { return dim; }
  // the blue noise is the NIGHT's (the rods' snow): by day the board takes none, and a scrolled board is then the same pixels, moved
  var bn = vec3f(0.5);
  if (u.night.x > 0.0) { bn = textureSampleLevel(noise_tex, noise_samp, frag * u.noise.z + u.noise.xy, 0.0).rgb; }
  let o = tray_outline(t, p);
  let cover = clamp(0.5 - o / fpx, 0.0, 1.0);
  var under = dim;
  if (cover < 1.0) {
    let room = t.room.y * tray_blur(o, t.room.x);
    let lamp = t.shadow.y * tray_blur(tray_outline(t, p - t.shadow.zw), t.shadow.x);
    under = vec4f(0.0, 0.0, 0.0, 1.0 - (1.0 - room) * (1.0 - lamp) * (1.0 - t.dim));
  }
  if (cover <= 0.0) { return under; }
  return wood_inside(ht, u, t, w, p, fpx, o, bn.y, open) * cover + under * (1.0 - cover);
}

// THE PLANK (petition I66): the header laid as a plank of the same wood OVER the board — its wood the board's own as the board lies
// unscrolled, so at rest the plank and the board are one face with no seam, and still while the board scrolls under it, so what
// scrolls up slides under it whole. From the board's top edge to its LINE (the header's foot, `line`): the board's face and top edge
// as they lie unscrolled (`wood_inside` on the block with its carry at 0, no hole); its SEAM (`w.plank2.z`: 0 at rest … 1 once the
// board has scrolled `PLANK.reveal`) — its lower edge an eased quarter-round `w.plank2.y` wide turned down, from the lamp, and under
// the line its SHADOW on the board and on what hangs there, black at `w.plank.y` at the line and gone `w.plank.z` under it, with a
// CONTACT line, `w.plank.w` more, gone in `w.plank2.x`. Premultiplied, the plank over its shadow across the line's pixel. `o`: the
// outline's distance at `p` (< 0 inside).
fn wood_plank(ht: texture_2d<f32>, u: MatUniforms, t: TrayUniforms, w: WoodUniforms, p: vec2f, fpx: f32, o: f32, noise: f32, line: f32) -> vec4f {
  let d = p.y - line;
  let seam = w.plank2.z;
  let shadow = seam * (w.plank.y * (1.0 - smoothstep(0.0, w.plank.z, d)) + w.plank.w * (1.0 - smoothstep(0.0, w.plank2.x, d)));
  let under = vec4f(0.0, 0.0, 0.0, select(0.0, shadow, d >= 0.0));
  let cov = clamp(0.5 - d / fpx, 0.0, 1.0);
  if (cov <= 0.0) { return under; }
  // the board as it lies unscrolled: the plank's wood, still
  var t0 = t;
  t0.rowBase = 0;
  t0.frac = 0.0;
  var col = wood_inside(ht, u, t0, w, p, fpx, o, noise, 0.0);
  // its lower edge, turned from the lamp as the seam comes in
  let lo = clamp(1.0 + d / max(w.plank2.y, 1.0e-3), 0.0, 1.0) * seam;
  if (lo > 0.0) {
    let s = 0.9 * lo * lo;
    let b = wood_point(t0, p);
    col = vec4f(wood_lit(u, t0, wood_albedo(ht, t0, w, b.x, b.R, b.fy, fpx), vec3f(0.0, s, sqrt(max(1.0 - s * s, 0.0))), noise), 1.0);
  }
  return col * cov + under * (1.0 - cov);
}

// THE VEIL (tray.wgsl `tray_veil`'s law): the PLAIN board — the wood with no hole — and its edge, laid OVER everything the drawer holds,
// whole in the header and fading out over the ramp below it; with a host's foot inset (I21) the same mirrored at the board's foot. Only
// pixels wholly inside the outline (its antialiased rim is the drawer's). Under a PLANK (I66, `w.plank.x`) the header is the plank's
// and its shadow's (`wood_plank`), and only the foot is the veil's.
fn wood_veil(u: MatUniforms, t: TrayUniforms, w: WoodUniforms, frag: vec2f, noise_tex: texture_2d<f32>, noise_samp: sampler, ht: texture_2d<f32>) -> vec4f {
  let p = frag / t.view.z;
  let fpx = 1.0 / t.view.z;
  let foot = t.rect.y + t.shape.y + t.fade.y;
  let plank = w.plank.x > 0.5;
  var a = select(1.0 - smoothstep(foot, foot + t.fade.x, p.y), 0.0, plank);
  if (t.fade.z > 0.0) {
    let line = t.rect.y + t.rect.w - t.fade.z;
    var bottom = step(line, p.y);
    if (t.fade.w > 0.0) { bottom = smoothstep(line - t.fade.w, line, p.y); }
    a = max(a, bottom);
  }
  let o = tray_outline(t, p);
  if (o > -0.5 * fpx) { return vec4f(0.0); }
  let head = plank && (p.y < foot + max(w.plank.z, w.plank2.x) + fpx);
  if ((a <= 0.0) && !head) { return vec4f(0.0); }
  var bn = vec3f(0.5);
  if (u.night.x > 0.0) { bn = textureSampleLevel(noise_tex, noise_samp, frag * u.noise.z + u.noise.xy, 0.0).rgb; }
  if (head) {
    let top = wood_plank(ht, u, t, w, p, fpx, o, bn.y, foot);
    if (a <= 0.0) { return top; }
    return top + wood_inside(ht, u, t, w, p, fpx, o, bn.y, 0.0) * a * (1.0 - top.a);
  }
  return wood_inside(ht, u, t, w, p, fpx, o, bn.y, 0.0) * a;
}
