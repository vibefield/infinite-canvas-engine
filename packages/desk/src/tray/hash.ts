// THE TRAY'S PRE-GATHERED NOISE (design-017 §6.7) — the hash texture both boards read their value noise from: the hardboard's
// bands (tray.wgsl `peg_vnoise`) and, since petition I64, the walnut's (wood.wgsl `wood_noise`, tray/wood.ts its CPU twin). A PURE
// module (moved out of tray/pass.ts, which re-exports it, so the walnut's CPU half reads it without the pass).

/** The research's pcg (shader.js `pcg`), in 32-bit integer arithmetic. */
function pcg(v: number): number {
  const s = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
}

/** The hash texture's side: the noise tiles every 256 lattice cells (for a band of F per pitch, every 256/F pitches). */
export const HASH_SIZE = 256;

/**
 * The PRE-GATHERED noise (design-017 §6.7), 256² rgba8 — each texel the four corners one value-noise lookup interpolates, so a band is
 * ONE load: texel (i, j) holds the research's hash of lattice points (i, j), (i+1, j), (i, j+1), (i+1, j+1) (`pcg(i ^ pcg(j))`, its
 * top 8 bits), wrapping at the side; each band reads it at its own offset. It tiles every 256 cells of a band's lattice.
 */
export function hashTexels(): Uint8Array<ArrayBuffer> {
  const N = HASH_SIZE;
  const h = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) { const r = pcg(j); for (let i = 0; i < N; i++) h[j * N + i] = pcg((i ^ r) >>> 0) >>> 24; }
  const out = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const i1 = (i + 1) % N;
      const j1 = (j + 1) % N;
      const o = (j * N + i) * 4;
      out[o] = h[j * N + i] as number;
      out[o + 1] = h[j * N + i1] as number;
      out[o + 2] = h[j1 * N + i] as number;
      out[o + 3] = h[j1 * N + i1] as number;
    }
  }
  return out;
}
