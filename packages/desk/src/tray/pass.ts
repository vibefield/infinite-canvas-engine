// THE TRAY PASS — the pegboard drawer on the GPU (design-017 §5–§6; K3): one pipeline, one draw of one quad in the ROOT's render pass
// after the marks — the view whole while the desk is dimmed (the dim, the drawer's shadows, the board: each pixel drawn once); shut
// (p 0) it lies wholly below the view with its shadows and NOTHING is laid, uploaded or drawn (design-018 §5) — where tray.wgsl shades the
// research board in closed form to its edge (the arris, design-018 §2). Its light is the DESK's: a block of the mat's own struct carrying the theme's light, the
// root grid's shadow grade and the frame's blue-noise offset (so `shade_mat` / `night_mat` are the mat's functions, not copies),
// and the research's HOME lamp (D-K3.4). That block is the tray's OWN, never a slot's view block: K-L3 binds a slot's kinds, and the
// drawer is screen-space chrome drawn in no slot — the desk's camera, box, clocks, portal chain and presence are nothing to it, only
// the light's words are — so its program asks the kit for the struct and the mat's light by name (shaders.ts) and binds its own.
// It samples the root mat's blue noise (rebinding when the mat's assets change) and
// its own HASH texture — every value-noise octave's four lattice corners pre-gathered in one texel (`hashTexels`), made once.
// Both blocks are uploaded only when they change. Labelled `tray/pegboard` (the pipeline, the bind group, a debug group).
// Petition I64: the WALNUT board, a program of its own made beside the hardboard's when the mount asks (tray/shaders.ts) — the same two
// blocks and bindings, its own GPU half beside them (tray/walnut-pass.ts: its block, its carved names) — drawn when a frame names it
// (`board: "walnut"`); labelled `tray/walnut`. A frame draws ONE board; the hardboard's program, its blocks' bytes and its draws are what
// they were.

import { bindGroup, bindLayout, renderPipeline, uniformBuffer } from "../engine/pipeline";
import { compile, compose } from "../engine/shader";
import type { View } from "../lattice/lod";
import type { GridConfig } from "../mat/grid";
import { type MatFrame, MatUniforms, NOISE_SIZE } from "../mat/layout";
import type { MatPass } from "../kit/view";
import { lightValues } from "../mat/night";
import type { GroundTheme } from "../theme";
import { bleeds, DRAWER, type DrawerRect, drawerRect, planked, shapeOf, type TrayOptions, WOOD_DRAWER, type WoodBoard, woodBoard } from "./drawer";
import { carry, PEG } from "./lattice";
import { HASH_SIZE, hashTexels } from "./hash";
import { TrayUniforms } from "./layout";
import { TRAY_LOOK } from "./look";
import { clearKeepOut, type KeepOut, type NamesAtlas } from "./names";
import type { TrayShaders } from "./shaders";
import type { TrayCarriedFrame, TraySpecimenFrame } from "./specimens";
import { WalnutPass } from "./walnut-pass";

/** The tray this frame (the renderer's flux — design-017 §3): where the slide is, and the SHOWN scroll. */
export interface TrayFrameInputs extends Omit<TrayOptions, "nameFont"> {
  /** The slide as drawn: 0 closed (wholly off the view — nothing drawn) … 1 open. */
  readonly p: number;
  /** The SHOWN scroll — CSS px of board past its top, the band included; any size (its whole rows are carried on the CPU). */
  readonly scroll: number;
  /** The specimens this frame (tray/specimens.ts), drawn by their own kinds. */
  readonly specimens?: readonly TraySpecimenFrame[];
  /** K5b: what is CARRIED this frame (tray/carry.ts) — the lifted copy, a ghost growing out of it or shrinking home — over the drawer, whole. */
  readonly carried?: readonly TrayCarriedFrame[];
  /**
   * Petition I64-c — the walnut's carved NAMES' atlas, every hung label cut at the frame's ratio (tray/names.ts, the raster seam): each
   * drawn specimen's name is carved where the frame draws it. Absent (no raster, its face not landed), the board has no names.
   */
  readonly names?: NamesAtlas;
  /**
   * Petition I64-f — a host's CLEAR rects (`handle.tray.clear`), CSS px from the drawer's top-left: no hole is drilled in them (each
   * grown as a name's box is); fixed to the drawer — they slide with it, never scroll with the board. The walnut's alone.
   */
  readonly clear?: readonly KeepOut[];
}

// the pre-gathered noise, its home tray/hash.ts since petition I64 (the walnut's CPU half reads it too)
export { HASH_SIZE, hashTexels } from "./hash";

type TrayField = (typeof TrayUniforms.fields)[number][0];
type MatField = (typeof MatUniforms.fields)[number][0];

const BLEND_PREMUL: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
};

/**
 * What the last prepare laid (a rig's and a check's witness): the rect, the carry, the dim — and a host's foot inset (I21), when it has one;
 * the board, when it is the walnut (I64), its edge's width and the names it carved this frame (I64-c).
 */
export interface TrayLaid {
  readonly rect: DrawerRect;
  readonly rowBase: number;
  readonly frac: number;
  readonly dim: number;
  readonly foot?: number;
  readonly board?: WoodBoard;
  readonly edge?: number;
  readonly names?: number;
  /** The boxes the walnut kept its holes off this frame (I64-c, I64-f — screen CSS px): its names' first, then a host's clear rects. */
  readonly keep?: readonly KeepOut[];
}

/** A band of F cycles per pitch at a footprint of `fp` pitches per device px: kept while a cycle spans ≥ 4 px, gone at 2 (tray.wgsl's fade). */
export function keep(fp: number, F: number): number {
  const x = Math.min(Math.max((fp * F - 0.25) / 0.25, 0), 1);
  return 1 - x * x * (3 - 2 * x);
}

export class TrayPass {
  private readonly device: GPUDevice;
  private readonly mat: MatPass;
  private readonly pipeline: GPURenderPipeline;
  /** The VEIL (design-018 rev 5): the plain board laid over everything the drawer holds at its top — its own entries on the same layout. */
  private readonly veilPipeline: GPURenderPipeline;
  private readonly layout: GPUBindGroupLayout;
  private readonly sampler: GPUSampler;
  private readonly trayBuf: GPUBuffer;
  private readonly lightBuf: GPUBuffer;
  private readonly hash: GPUTexture;
  private readonly tray = TrayUniforms.alloc(1);
  private readonly light = MatUniforms.alloc(1);
  private readonly sentTray = new Uint8Array(TrayUniforms.size);
  private readonly sentLight = new Uint8Array(MatUniforms.size);
  private sent = false;
  /** The quads the last prepare laid: 0 while the drawer is shut (p 0) — then it draws nothing. */
  private quads = 0;
  /** A host's foot inset this frame (I21): the veil lays a second quad, over the foot, in its one draw. */
  private foot = 0;
  private group: GPUBindGroup | null = null;
  private boundAssets = -1;
  private last: TrayLaid | null = null;
  /** The walnut board's GPU half (I64; tray/walnut-pass.ts) — null on a ground whose mount asked for none. */
  private readonly wood: WalnutPass | null;
  /** Its group: the tray's bindings and the walnut's, made again when the mat's assets or the walnut's resources are. */
  private woodGroup: GPUBindGroup | null = null;
  private woodBound = "";
  /** The board the last prepare laid (I64). */
  private board: "hardboard" | WoodBoard = "hardboard";
  private constructor(device: GPUDevice, mat: MatPass, pipelines: readonly [GPURenderPipeline, GPURenderPipeline], layout: GPUBindGroupLayout, wood: WalnutPass | null) {
    this.device = device;
    this.mat = mat;
    [this.pipeline, this.veilPipeline] = pipelines;
    this.layout = layout;
    this.wood = wood;
    this.sampler = device.createSampler({ label: "tray/pegboard/noise", magFilter: "linear", minFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" });
    this.trayBuf = uniformBuffer(device, TrayUniforms.size, "tray/pegboard/uniforms");
    this.lightBuf = uniformBuffer(device, MatUniforms.size, "tray/pegboard/light");
    this.hash = device.createTexture({ label: "tray/pegboard/hash", size: [HASH_SIZE, HASH_SIZE], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture: this.hash }, hashTexels(), { bytesPerRow: HASH_SIZE * 4 }, [HASH_SIZE, HASH_SIZE]);
  }

  /**
   * The pipeline on `format`, sampling `mat`'s blue noise (the root's: its assets are every slot's) — and, when `src` carries the walnut's
   * program (I64, `trayShaders(text, { walnut: true })`), the walnut's GPU half beside it.
   */
  static async create(device: GPUDevice, format: GPUTextureFormat, src: TrayShaders, mat: MatPass): Promise<TrayPass> {
    const { walnut, ...board } = src;
    const module = await compile(device, compose(board));
    const layout = bindLayout(device, [
      { binding: 0, stages: ["fragment"], buffer: "uniform" },
      { binding: 1, stages: ["vertex", "fragment"], buffer: "uniform" },
      { binding: 2, stages: ["fragment"], texture: "float" },
      { binding: 3, stages: ["fragment"], sampler: "filtering" },
      { binding: 4, stages: ["fragment"], texture: "float" },
    ], "tray/pegboard");
    const pl = device.createPipelineLayout({ label: "tray/pegboard", bindGroupLayouts: [layout] });
    const [pipelines, wood] = await Promise.all([
      Promise.all([
        renderPipeline(device, { label: "tray/pegboard", layout: pl, module, format, blend: BLEND_PREMUL }),
        renderPipeline(device, { label: "tray/pegboard/veil", layout: pl, module, format, blend: BLEND_PREMUL, vertex: "vs_veil", fragment: "fs_veil" }),
      ]),
      walnut === undefined ? null : WalnutPass.create(device, format, walnut),
    ]);
    return new TrayPass(device, mat, pipelines as [GPURenderPipeline, GPURenderPipeline], layout, wood);
  }

  /**
   * Lay the drawer out for this frame and upload what changed (before the frame's pass begins): the view, the theme's light, the
   * root grid's grade, the frame's noise offset. Returns the quads that will draw: one (the view whole while it dims) — none while
   * the drawer is shut (p 0: it and its shadows lie below the view — nothing is uploaded, nothing drawn; design-018 §5).
   */
  prepare(view: View & { readonly dpr: number }, theme: GroundTheme, grid: GridConfig, frame: MatFrame | undefined, inputs: TrayFrameInputs): number {
    const P = DRAWER.pitch;
    const p = Math.min(Math.max(inputs.p, 0), 1);
    const walnut = woodBoard(inputs.board);
    if (walnut && this.wood === null) throw new Error("[ice] tray: a wood board needs its program — the ground's tray made from trayShaders(text, { walnut: true }) (petitions I64, I66)");
    const wood: WoodBoard | null = woodBoard(inputs.board) ? inputs.board : null;
    this.board = wood ?? "hardboard";
    const bleed = bleeds(inputs);
    const rect = drawerRect(view.width, view.height, p, bleed);
    const { rowBase, frac } = carry(inputs.scroll, P);
    const foot = inputs.foot !== undefined && inputs.foot > 0 ? inputs.foot : 0;
    this.foot = foot;
    const said = wood !== null ? { board: wood, edge: WOOD_DRAWER.edge } : {};
    if (p <= 0) {
      this.last = { rect, rowBase, frac, dim: 0, ...(foot > 0 ? { foot } : {}), ...said, ...(walnut ? { names: 0, keep: [] } : {}) };
      this.quads = 0;
      return 0;
    }
    const shape = shapeOf(inputs);
    const L = TRAY_LOOK.lamp;
    const g = Math.hypot(L[0], L[1]) || 1;
    const S = shape.shadow.lamp;
    const Rm = shape.shadow.room;
    const fp = 1 / (P * view.dpr);
    const dim = (DRAWER.dim.day + (DRAWER.dim.night - DRAWER.dim.day) * Math.min(Math.max(theme.matLight.night, 0), 1)) * p;
    const T = TRAY_LOOK;
    // the board's outline, its carry, its dim, its lamp and shadows and its fades — both boards'; then each board's own
    const values: Partial<Record<TrayField, number | readonly number[]>> = {
      view: [view.width, view.height, view.dpr, P],
      rect: [rect.x, rect.y, rect.w, rect.h],
      rowBase, frac, fp, dim,
      shape: [shape.radius, shape.edge, shape.inner.alpha, shape.inner.width],
      lamp: [L[0], L[1], L[2], T.lampSize],
      room: [Rm.sigma, Rm.alpha, 0, 0],
      shadow: [S.sigma, S.alpha, (-L[0] / g) * S.push, (-L[1] / g) * S.push],
      fade: [DRAWER.fade, DRAWER.header, foot, Math.max(0, inputs.footFade ?? DRAWER.fade)],
      ...(walnut ? {} : {
        hole: [PEG.holeR, PEG.holeHalf, PEG.rimK, PEG.border],
        depth: [PEG.thick, PEG.gap, PEG.colPhase, PEG.rowPhase],
        face: [...T.face, 0], faceSrgb: [...T.faceSrgb, 0], edge: [...T.edge, 0],
        cavity: [T.cavity.edge, T.cavity.heart, T.cavity.width, 0],
        keepFace: [keep(fp, 6 * Math.sqrt(10)), 0, keep(fp, 85), keep(fp, 190)],
        // the flecks fade by their cell; their strokes are anti-aliased in the shader (tray.wgsl `peg_flecks`)
        keepFine: [keep(fp, 210), keep(fp, 42), keep(fp, 105), 0],
        keepEdge: [keep(fp, 9), keep(fp, 18), keep(fp, 36), 0],
      }),
    };
    this.tray.set(values);
    // the walnut's own (I64): its block, and its carved names where the frame draws its specimens
    // — and a host's clear rects (I64-f) on screen where the drawer is drawn this frame
    const named = this.wood !== null && walnut ? this.wood.prepare({ dpr: view.dpr, ...(wood !== null ? { board: wood } : {}), bleed, plank: planked(inputs), scroll: inputs.scroll, atlas: inputs.names, specimens: inputs.specimens ?? [], clear: clearKeepOut(inputs.clear ?? [], rect) }, P) : 0;
    const gobo = grid.mat.gobo;
    const noise = frame?.noise ?? [0, 0];
    const light: Partial<Record<MatField, number | readonly number[]>> = {
      gobo: [gobo.opacity, gobo.blurTexels, gobo.shadeMix, gobo.darkFloor],
      grade: [gobo.saturate, 0, 0, 0],
      noise: [noise[0], noise[1], 1 / NOISE_SIZE, 0],
      ...lightValues(theme.matLight),
    };
    this.light.set(light);
    this.upload(this.trayBuf, this.tray.view(), this.sentTray);
    this.upload(this.lightBuf, this.light.view(), this.sentLight);
    this.sent = true;
    this.last = { rect, rowBase, frac, dim, ...(foot > 0 ? { foot } : {}), ...said, ...(walnut ? { names: named, keep: this.wood?.kept ?? [] } : {}) };
    this.quads = 1;
    return 1;
  }

  /** A block to the GPU only when its bytes moved since the last upload (a drawer at rest costs no write). */
  private upload(buf: GPUBuffer, bytes: Uint8Array<ArrayBuffer>, sent: Uint8Array): void {
    let same = this.sent;
    for (let i = 0; same && i < bytes.length; i++) if (bytes[i] !== sent[i]) same = false;
    if (same) return;
    sent.set(bytes);
    this.device.queue.writeBuffer(buf, 0, bytes);
  }

  /** A pipeline and the group, bound (the group remade when the mat's assets change) — the walnut's own group for its pipelines (I64). */
  private bind(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline): void {
    const wood = this.board !== "hardboard" ? this.wood : null;
    if (wood !== null) {
      const own = wood.resources();
      const key = `${this.mat.assetVersion}|${own.made}`;
      if (this.woodGroup === null || this.woodBound !== key) {
        this.woodGroup = bindGroup(this.device, wood.layout, [this.lightBuf, this.trayBuf, this.mat.noiseTexture.createView(), this.sampler, this.hash.createView(), ...own.entries], "tray/walnut");
        this.woodBound = key;
      }
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, this.woodGroup);
      return;
    }
    if (this.group === null || this.boundAssets !== this.mat.assetVersion) {
      this.group = bindGroup(this.device, this.layout, [this.lightBuf, this.trayBuf, this.mat.noiseTexture.createView(), this.sampler, this.hash.createView()], "tray/pegboard");
      this.boundAssets = this.mat.assetVersion;
    }
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, this.group);
  }

  /**
   * The drawer UNDER its specimens into the open pass — over everything drawn so far (the caller left the scissor on the whole view):
   * the dim, the drawer's shadows, and the board to its edge — the walnut's when the frame names it (I64).
   */
  draw(pass: GPURenderPassEncoder): void {
    if (this.quads === 0) return;
    const wood = this.board !== "hardboard" ? this.wood : null;
    pass.pushDebugGroup(wood !== null ? "tray/walnut" : "tray/pegboard");
    this.bind(pass, wood !== null ? wood.pipeline : this.pipeline);
    pass.draw(6, 1, 0, 0);
    pass.popDebugGroup();
  }

  /**
   * Petition I64-c — THE CARVED NAMES, in the walnut board: after it and before what hangs on it (so the specimens' shadows fall over
   * them and the veil fades them as it fades the specimens), under the caller's scissor (the drawer's face) — one quad a name.
   */
  drawNames(pass: GPURenderPassEncoder): void {
    const wood = this.board !== "hardboard" ? this.wood : null;
    if (this.quads === 0 || wood === null || wood.named === 0) return;
    pass.pushDebugGroup("tray/walnut/names");
    this.bind(pass, wood.namesPipeline);
    pass.draw(6, wood.named, 0, 0);
    pass.popDebugGroup();
  }

  /**
   * THE VEIL (design-018 rev 5) — LAST, over everything the drawer holds (the caller left the scissor on the whole view): the plain board
   * whole in the header and fading out over its ramp, so what hangs there and the holes behind it fade into the board together — a
   * specimen never turns see-through over a hole. One quad — and with a host's foot (I21) a second, over the foot, in the same draw.
   */
  drawVeil(pass: GPURenderPassEncoder): void {
    if (this.quads === 0) return;
    const wood = this.board !== "hardboard" ? this.wood : null;
    pass.pushDebugGroup(wood !== null ? "tray/walnut/veil" : "tray/pegboard/veil");
    this.bind(pass, wood !== null ? wood.veilPipeline : this.veilPipeline);
    pass.draw(this.foot > 0 ? 12 : 6, 1, 0, 0);
    pass.popDebugGroup();
  }

  /** What the last prepare laid (a rig's witness). */
  get laid(): TrayLaid | null { return this.last; }

  dispose(): void { this.trayBuf.destroy(); this.lightBuf.destroy(); this.hash.destroy(); this.wood?.dispose(); }
}
