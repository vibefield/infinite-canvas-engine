// THE WALNUT BOARD's entries (petition I64). Laid AFTER the hardboard's entry, tray-pass.wgsl, token for token, in one entry text
// (src/tray/shaders.ts): the walnut's pipelines draw on the hardboard's own quads — `vs` and `vs_veil`, one law of where the drawer
// draws — with its bindings 0–4 (`u`, `t`, `noise_tex`, `noise_samp`, `hash_tex`). This adds only the walnut's block and its two
// fragments: the board under the specimens, and its veil over them.

@group(0) @binding(5) var<uniform> w: WoodUniforms;

@fragment
fn fs_wood(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  return wood_drawer(u, t, w, pos.xy, noise_tex, noise_samp, hash_tex, 1.0);
}

@fragment
fn fs_wood_veil(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  return wood_veil(u, t, w, pos.xy, noise_tex, noise_samp, hash_tex);
}
