// THE KEPT COPY of the desk's own picture (petition I63-d, 2026-12-04): a texture of the swap chain's size and format holding what a
// frame's `drawFrame` drew over the clear colour — the mat, the objects, their live insides, the rulers, a departed desk — so a frame
// in which only a host's pass moved lays it back and draws only what comes after it (the hosts, the marks). It is LAID by one
// full-screen triangle that `textureLoad`s each texel: an 8-bit texel read is its value over 255 and written back to the same format
// rounds to the same byte, so the frame's attachment holds, texel for texel, what drawing the desk again would have left there. (The
// canvas is configured without `COPY_DST` — host/surface.ts — so no `copyTextureToTexture`.) The pipeline is the device's per format,
// made on first use, as the mips' is (kit/mips.ts); the texture is made by the first frame that needs it, at the canvas's size, and
// let go once unused for `LAYER_IDLE_MS` — the canvas-sized targets' own law (kit/layer.ts) — at a size change, and with its ground.
// Its label is `kept/desk`, so the memory ledger counts it under `kept` (gpu-memory.ts). Whether the picture it holds is still the
// desk's is the ground's to say (`Ground.renderKept`, ground.ts): this module keeps the texels, nothing of the frame.
//
// THE FRAME BENEATH THE OVER PASSES (petition I65, 2026-12-06) is the same thing kept for another reason: the whole presented frame
// drawn into a texture of the canvas's size and format, laid on the swap chain the same way, its texels read by a host's over passes
// (over-pass.ts) — a copy of its own, labelled `over/beneath` (the ledger's `over` row).

import { formatBlock } from "./gpu-memory";
import { LAYER_IDLE_MS } from "./kit/layer";

const WGSL = /* wgsl */ `
@group(0) @binding(0) var desk: texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0))[i];
  return vec4f(p, 0.0, 1.0);
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f { return textureLoad(desk, vec2i(at.xy), 0); }
`;

const pipes = new WeakMap<GPUDevice, { module: GPUShaderModule; byFormat: Map<GPUTextureFormat, GPURenderPipeline> }>();

/** The device's lay pipeline for `format`, made on first use (no blend: the copy's texels are written as they are). */
function layPipe(device: GPUDevice, format: GPUTextureFormat): GPURenderPipeline {
  let c = pipes.get(device);
  if (c === undefined) {
    c = { module: device.createShaderModule({ label: "kept/lay", code: WGSL }), byFormat: new Map() };
    pipes.set(device, c);
  }
  let pipe = c.byFormat.get(format);
  if (pipe === undefined) {
    pipe = device.createRenderPipeline({ label: "kept/lay", layout: "auto", vertex: { module: c.module, entryPoint: "vs" }, fragment: { module: c.module, entryPoint: "fs", targets: [{ format }] } });
    c.byFormat.set(format, pipe);
  }
  return pipe;
}

/**
 * The kept copy's texels and their life (petition I63-d). `stale` — the picture it holds is no longer the one a frame would draw (a
 * whole frame drawn since, a capture or a quarantine that prepared the root again): the next frame from it draws the desk into it
 * first. `usedAt` — when a frame last used it (the host's clock): its let-go is `usedAt + LAYER_IDLE_MS`.
 */
export class KeptCopy {
  readonly device: GPUDevice;
  readonly format: GPUTextureFormat;
  /** Its texture's label: the memory ledger's row is its prefix (`kept/desk`; the frame beneath the over passes' `over/beneath`). */
  readonly label: string;
  stale = true;
  usedAt = Number.NEGATIVE_INFINITY;
  /** Copies drawn so far — a making frame each (a witness: one per settled picture under a moving host). */
  made = 0;
  private texture: GPUTexture | null = null;
  private target: GPUTextureView | null = null;
  private group: GPUBindGroup | null = null;
  private w = 0;
  private h = 0;

  constructor(device: GPUDevice, format: GPUTextureFormat, label = "kept/desk") { this.device = device; this.format = format; this.label = label; }

  /** Holds a texture of `size` (device px). */
  fits(size: { readonly w: number; readonly h: number }): boolean { return this.texture !== null && this.w === size.w && this.h === size.h; }

  /** The texture made (again) at `size` — the old one let go first — and marked stale: what the caller draws into (`view`). */
  make(size: { readonly w: number; readonly h: number }): GPUTextureView {
    this.release();
    const pipe = layPipe(this.device, this.format);
    const texture = this.device.createTexture({ label: this.label, size: [size.w, size.h], format: this.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.texture = texture;
    this.target = texture.createView();
    this.group = this.device.createBindGroup({ label: "kept/lay", layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }] });
    this.w = size.w;
    this.h = size.h;
    this.stale = true;
    return this.target;
  }

  /** The view a making frame draws the desk into (its texture's, made by `make`). */
  view(): GPUTextureView {
    if (this.target === null) throw new Error("kept copy: no texture — `make` it first");
    return this.target;
  }

  /** Lay the copy over the whole of `pass`'s attachment (the copy's size): one triangle, every texel as stored. */
  lay(pass: GPURenderPassEncoder): void {
    if (this.group === null) throw new Error("kept copy: no texture to lay");
    pass.setViewport(0, 0, this.w, this.h, 0, 1);
    pass.setScissorRect(0, 0, this.w, this.h);
    pass.setPipeline(layPipe(this.device, this.format));
    pass.setBindGroup(0, this.group);
    pass.draw(3);
  }

  /** The texture's logical bytes now (0 with none) — the memory ledger's rule (gpu-memory.ts `formatBlock`). */
  bytes(): number {
    if (this.texture === null) return 0;
    const b = formatBlock(this.format);
    return Math.ceil(this.w / b.w) * Math.ceil(this.h / b.h) * b.bytes;
  }

  /** Let go once unused for `ms` (the host's clock): `now` at or past `usedAt + ms`. */
  idle(now: number, ms: number = LAYER_IDLE_MS): void { if (this.texture !== null && now >= this.usedAt + ms) this.release(); }

  /** When `idle` next lets it go — a time the host registers (K7a); ∞ with no texture. */
  idleAt(ms: number = LAYER_IDLE_MS): number { return this.texture === null ? Number.POSITIVE_INFINITY : this.usedAt + ms; }

  /** The texture let go: the next frame from the copy makes one and draws the desk into it. */
  release(): void {
    this.texture?.destroy();
    this.texture = null;
    this.target = null;
    this.group = null;
    this.w = 0;
    this.h = 0;
    this.stale = true;
  }
}
