// THE WALNUT BOARD's entries (petition I64). Laid AFTER the hardboard's entry, tray-pass.wgsl, token for token, in one entry text
// (src/tray/shaders.ts): the walnut's pipelines draw on the hardboard's own quads — `vs` and `vs_veil`, one law of where the drawer
// draws — with its bindings 0–4 (`u`, `t`, `noise_tex`, `noise_samp`, `hash_tex`). This adds the walnut's block, its carved names (I64-c:
// their atlas, the names placed this frame, the boxes no hole is drilled in) and its fragments: the board under the specimens, the names
// in it, and its veil over them.

@group(0) @binding(5) var<uniform> w: WoodUniforms;
@group(0) @binding(6) var names_tex: texture_2d<f32>;
@group(0) @binding(7) var<storage, read> names: array<TrayName>;
@group(0) @binding(8) var<storage, read> keep: array<vec4f>;

// 1 where the hole nearest a pixel (`frag`, device px) may be drilled; 0 where its centre lies in one of the boxes the holes keep off —
// a name's, grown by a hole's reach and its air (src/tray/names.ts `nameKeepOut`), or a host's clear rect.
fn wood_open(frag: vec2f) -> f32 {
  let n = u32(w.names.z);
  if (n == 0u) { return 1.0; }
  let p = frag / t.view.z;
  let h = wood_hole(t, w, wood_point(t, p));
  if (length(h.d) > w.drill.x + w.drill.y + 1.0) { return 1.0; }
  let c = p - h.d;
  for (var i = 0u; i < n; i++) {
    let k = keep[i];
    if (c.x >= k.x && c.x <= k.z && c.y >= k.y && c.y <= k.w) { return 0.0; }
  }
  return 1.0;
}

@fragment
fn fs_wood(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  return wood_drawer(u, t, w, pos.xy, noise_tex, noise_samp, hash_tex, wood_open(pos.xy));
}

struct NameOut {
  @builtin(position) pos: vec4f,
  @location(0) texel: vec2f,
  @location(1) @interpolate(flat) scale: f32,
}

// A name's quad: its cell on screen (device px), the texel under each corner (`scale` texels a device px).
@vertex
fn vs_name(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> NameOut {
  var corners = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));
  let k = corners[vi % 6u];
  let r = names[ii];
  let css = (r.at.xy + k * r.at.zw) / t.view.z;
  var out: NameOut;
  out.pos = vec4f(css.x / t.view.x * 2.0 - 1.0, 1.0 - css.y / t.view.y * 2.0, 0.0, 1.0);
  out.texel = r.cell.xy + k * r.at.zw * r.cell.z;
  out.scale = r.cell.z;
  return out;
}

// A name's cover at a texel of the atlas.
fn name_cover(texel: vec2f) -> f32 {
  return textureSampleLevel(names_tex, noise_samp, texel / w.names.xy, 0.0).r;
}

// A pixel of a name: the carved wood where it covers (the board's own wood, cut and filled), nothing where it does not — the board
// drawn under it shows there. Its slope one device px either way turns the cut's walls (per CSS px: half the difference × the dpr).
@fragment
fn fs_name(in: NameOut) -> @location(0) vec4f {
  let c = name_cover(in.texel);
  if (c <= 0.002) { discard; }
  let d = in.scale;
  let g = vec2f(name_cover(in.texel + vec2f(d, 0.0)) - name_cover(in.texel - vec2f(d, 0.0)), name_cover(in.texel + vec2f(0.0, d)) - name_cover(in.texel - vec2f(0.0, d))) * 0.5 * t.view.z;
  var bn = vec3f(0.5);
  if (u.night.x > 0.0) { bn = textureSampleLevel(noise_tex, noise_samp, in.pos.xy * u.noise.z + u.noise.xy, 0.0).rgb; }
  return vec4f(wood_carved(hash_tex, u, t, w, in.pos.xy / t.view.z, 1.0 / t.view.z, bn.y, c, g), 1.0);
}

@fragment
fn fs_wood_veil(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  return wood_veil(u, t, w, pos.xy, noise_tex, noise_samp, hash_tex);
}
