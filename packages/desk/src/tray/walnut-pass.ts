// THE WALNUT BOARD'S GPU HALF (petition I64, 2026-12-05) — what tray/pass.ts draws a frame that names the walnut with: its program's three
// pipelines on one layout (the BOARD under the specimens, its carved NAMES in it, its VEIL over them — on the hardboard's quads), its own
// block (`WoodUniforms`: the wood, the drill, the names' look), and the carved names' resources (I64-c): their ATLAS (an r8 texture,
// uploaded when the atlas the frame hands moves), the names PLACED this frame (a storage array, one quad each — tray/names.ts `namesOf`)
// and the BOXES no hole is drilled in (a storage array the board's fragment reads: each name's, grown by a hole's reach and its air, and
// a host's clear rects). Each is uploaded only when its bytes move. The tray's own blocks, its samplers and its hash texture are the
// TrayPass's, bound in the same group at 0–4.

import { bindLayout, renderPipeline, storageBuffer, uniformBuffer } from "../engine/pipeline";
import { type ComposeOptions, compile, compose } from "../engine/shader";
import type { StructBuffer } from "../engine/struct";
import { DRAWER, PLANK, plankSeam, WOOD_DRAWER, type WoodBoard } from "./drawer";
import { DRILL } from "./lattice";
import { TrayNameStruct, WoodUniforms } from "./layout";
import { type KeepOut, nameKeepOut, nameLook, type NamesAtlas, namesOf } from "./names";
import { type WoodBand, woodLook } from "./wood";

type WoodField = (typeof WoodUniforms.fields)[number][0];
type NameField = (typeof TrayNameStruct.fields)[number][0];

const BLEND_PREMUL: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
};

/** A band of the wood as the walnut's block holds it: its cells a CSS px across, then n and d (n/d cells a pitch), —. */
const bandValues = (b: WoodBand): number[] => [b.x, b.n, b.d, 0];

/** The names and boxes a storage array is first made for (it doubles when a frame needs more). */
const FIRST = 16;

/** What the walnut's frame is handed: the device ratio, whether it runs edge to edge, the names' atlas and the specimens as drawn, a host's clear boxes. */
export interface WalnutFrame {
  readonly dpr: number;
  /** The wood (I64, I66): the walnut's look or the teak's — one program, the block's bytes. Absent, the walnut. */
  readonly board?: WoodBoard;
  readonly bleed: boolean;
  /** The header laid as a plank over the board (I66 — `TrayOptions.plank`), where the veil faded the board's top. */
  readonly plank?: boolean;
  /** The board's shown scroll (CSS px): the plank's seam comes in over its first `PLANK.reveal` (I66). */
  readonly scroll?: number;
  readonly atlas?: NamesAtlas | undefined;
  readonly specimens: readonly { readonly label: string; readonly screen: { readonly x0: number; readonly x1: number; readonly y1: number } }[];
  readonly clear?: readonly KeepOut[];
}

export class WalnutPass {
  private readonly device: GPUDevice;
  readonly layout: GPUBindGroupLayout;
  readonly pipeline: GPURenderPipeline;
  readonly namesPipeline: GPURenderPipeline;
  readonly veilPipeline: GPURenderPipeline;
  private readonly buf: GPUBuffer;
  private readonly block = WoodUniforms.alloc(1);
  private readonly sentBlock = new Uint8Array(WoodUniforms.size);
  private sent = false;
  private names: StructBuffer<NameField> = TrayNameStruct.alloc(FIRST) as StructBuffer<NameField>;
  private namesBuf: GPUBuffer;
  private keepBytes = new Float32Array(FIRST * 4);
  private keepBuf: GPUBuffer;
  private atlasTex: GPUTexture;
  private atlas: NamesAtlas | null = null;
  /** The names placed by the last prepare, and the boxes it kept the holes off (screen CSS px). */
  private placed = 0;
  private boxes: readonly KeepOut[] = [];
  /** Bumped whenever a resource the group binds is made again (the group is remade). */
  private made = 0;

  private constructor(device: GPUDevice, layout: GPUBindGroupLayout, pipelines: readonly [GPURenderPipeline, GPURenderPipeline, GPURenderPipeline]) {
    this.device = device;
    this.layout = layout;
    [this.pipeline, this.namesPipeline, this.veilPipeline] = pipelines;
    this.buf = uniformBuffer(device, WoodUniforms.size, "tray/walnut/uniforms");
    this.namesBuf = storageBuffer(device, TrayNameStruct.size * FIRST, "tray/walnut/names");
    this.keepBuf = storageBuffer(device, 16 * FIRST, "tray/walnut/keep");
    this.atlasTex = this.texture(1, 1);
  }

  /** The walnut's program's pipelines (I64): the board and the veil on the hardboard's quads (`vs`, `vs_veil`), the names' quads (`vs_name`). */
  static async create(device: GPUDevice, format: GPUTextureFormat, src: ComposeOptions): Promise<WalnutPass> {
    const module = await compile(device, compose(src));
    const layout = bindLayout(device, [
      { binding: 0, stages: ["fragment"], buffer: "uniform" },
      { binding: 1, stages: ["vertex", "fragment"], buffer: "uniform" },
      { binding: 2, stages: ["fragment"], texture: "float" },
      { binding: 3, stages: ["fragment"], sampler: "filtering" },
      { binding: 4, stages: ["fragment"], texture: "float" },
      { binding: 5, stages: ["fragment"], buffer: "uniform" },
      { binding: 6, stages: ["fragment"], texture: "float" },
      { binding: 7, stages: ["vertex", "fragment"], buffer: "read-only-storage" },
      { binding: 8, stages: ["fragment"], buffer: "read-only-storage" },
    ], "tray/walnut");
    const pl = device.createPipelineLayout({ label: "tray/walnut", bindGroupLayouts: [layout] });
    const pipelines = await Promise.all([
      renderPipeline(device, { label: "tray/walnut", layout: pl, module, format, blend: BLEND_PREMUL, vertex: "vs", fragment: "fs_wood" }),
      renderPipeline(device, { label: "tray/walnut/names", layout: pl, module, format, blend: BLEND_PREMUL, vertex: "vs_name", fragment: "fs_name" }),
      renderPipeline(device, { label: "tray/walnut/veil", layout: pl, module, format, blend: BLEND_PREMUL, vertex: "vs_veil", fragment: "fs_wood_veil" }),
    ]);
    return new WalnutPass(device, layout, pipelines as [GPURenderPipeline, GPURenderPipeline, GPURenderPipeline]);
  }

  private texture(w: number, h: number): GPUTexture {
    return this.device.createTexture({ label: "tray/walnut/names", size: [w, h], format: "r8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  }

  /**
   * The walnut's half of a frame, before its pass begins: the names placed from the specimens as drawn (when the frame hands an atlas —
   * its texture uploaded when the atlas moves), the boxes no hole is drilled in, and the block — the wood (tray/wood.ts `WALNUT_LOOK`),
   * the eased edge's light, the drill (lattice.ts `DRILL`: the hole and its floor, the first drilled row, half a pitch in from each side
   * — none edge to edge, where the holes run off both sides), the names' look. Returns the names placed.
   */
  prepare(frame: WalnutFrame, pitch: number): number {
    const placed = frame.atlas === undefined ? [] : namesOf(frame.specimens, frame.atlas, frame.dpr);
    if (frame.atlas !== undefined && placed.length > 0) this.upload(frame.atlas);
    const boxes = [...nameKeepOut(placed), ...(frame.clear ?? [])];
    // each cell on screen: its anchor at the name's centre (device px — on the grid), `k` device px a texel (1 when cut at the frame's ratio)
    const k = frame.atlas === undefined ? 1 : frame.dpr / frame.atlas.ratio;
    this.place(placed.map((n) => ({ at: [n.cx * frame.dpr - n.cell.ax * k, n.cy * frame.dpr - n.cell.ay * k, n.cell.w * k, n.cell.h * k], cell: [n.cell.x, n.cell.y, 1 / k, 0] })), boxes);
    this.placed = placed.length;
    this.boxes = boxes;
    const board = frame.board ?? "walnut";
    const look = woodLook(board);
    const name = nameLook(board);
    const plank = frame.plank === true;
    const B = look.bands;
    const G = look.grain;
    const atlas = this.atlas;
    const values: Partial<Record<WoodField, number | readonly number[]>> = {
      early: [...look.early, look.ring], late: [...look.late, look.share], pore: [...look.pore, look.pores],
      figure: [look.warp, look.tone, look.streak, look.seed],
      offset: [look.offset[0], look.offset[1], WOOD_DRAWER.edgeLight, 0],
      bands: [B.drift, B.drift3, B.ringNoise, B.rings, B.streak, B.tone, B.pores].flatMap(bandValues),
      // the first drilled row: the least whose centre, (row + ½) pitches down, lies at or below the header and its fade — under a
      // plank (I66), the least whose chamfer clears the plank's line by the drill's air
      drill: [DRILL.radius, DRILL.chamfer, DRILL.depth, Math.ceil((plank ? DRAWER.header + WOOD_DRAWER.edge + DRILL.radius + DRILL.chamfer + DRILL.air : DRILL.top) / pitch - 0.5)],
      drill2: [frame.bleed ? -1 : DRILL.margin, 0, 0, 0],
      floor: [look.floor[0], look.floor[1], look.wall[0], look.wall[1]],
      names: [atlas?.width ?? 1, atlas?.height ?? 1, boxes.length, 0],
      ink: [...name.ink, name.cover],
      carve: [name.cut, name.relief, 0, 0],
      plank: [plank ? 1 : 0, PLANK.shadow.alpha, PLANK.shadow.reach, PLANK.shadow.contact],
      plank2: [PLANK.shadow.contactReach, PLANK.edge, plank ? plankSeam(frame.scroll ?? 0) : 0, 0],
      // a grain of its own (I66, the teak's), or none — all 0, the walnut's rings
      grain: G === null ? [0, 0, 0, 0] : [G.jitter, G.half, G.soft, G.breaks],
      grain2: G === null ? [0, 0, 0, 0] : [G.floor, G.span, G.curve, G.breakAcross],
      grain3: G === null ? [0, 0, 0, 0] : [G.poreFrom, G.poreTo, 0, 0],
    };
    this.block.set(values);
    const bytes = this.block.view();
    let same = this.sent;
    for (let i = 0; same && i < bytes.length; i++) if (bytes[i] !== this.sentBlock[i]) same = false;
    if (!same) {
      this.sentBlock.set(bytes);
      this.sent = true;
      this.device.queue.writeBuffer(this.buf, 0, bytes);
    }
    return this.placed;
  }

  /** The atlas to its texture when it moved (a new atlas object): made again when its size changed. */
  private upload(atlas: NamesAtlas): void {
    if (atlas === this.atlas) return;
    const was = this.atlas;
    if (was === null || was.width !== atlas.width || was.height !== atlas.height) {
      this.atlasTex.destroy();
      this.atlasTex = this.texture(atlas.width, atlas.height);
      this.made += 1;
    }
    this.device.queue.writeTexture({ texture: this.atlasTex }, atlas.bytes, { bytesPerRow: atlas.width }, [atlas.width, atlas.height]);
    this.atlas = atlas;
  }

  /** The names' records and the boxes to their storage arrays, each grown (doubled) when a frame needs more. */
  private place(records: readonly Partial<Record<NameField, readonly number[]>>[], boxes: readonly KeepOut[]): void {
    if (records.length > this.names.count) {
      let n = this.names.count;
      while (n < records.length) n *= 2;
      this.names = TrayNameStruct.alloc(n) as StructBuffer<NameField>;
      this.namesBuf.destroy();
      this.namesBuf = storageBuffer(this.device, TrayNameStruct.size * n, "tray/walnut/names");
      this.made += 1;
    }
    if (boxes.length * 4 > this.keepBytes.length) {
      let n = this.keepBytes.length / 4;
      while (n < boxes.length) n *= 2;
      this.keepBytes = new Float32Array(n * 4);
      this.keepBuf.destroy();
      this.keepBuf = storageBuffer(this.device, 16 * n, "tray/walnut/keep");
      this.made += 1;
    }
    for (let i = 0; i < records.length; i++) this.names.set(records[i] as Partial<Record<NameField, readonly number[]>>, i);
    if (records.length > 0) this.device.queue.writeBuffer(this.namesBuf, 0, this.names.view(records.length));
    boxes.forEach((b, i) => this.keepBytes.set([b.x0, b.y0, b.x1, b.y1], i * 4));
    if (boxes.length > 0) this.device.queue.writeBuffer(this.keepBuf, 0, this.keepBytes, 0, boxes.length * 4);
  }

  /** The walnut's own resources at bindings 5–8 (after the tray's 0–4), and how many times they were made (a new one remakes the group). */
  resources(): { readonly made: number; readonly entries: readonly (GPUBuffer | GPUTextureView)[] } {
    return { made: this.made, entries: [this.buf, this.atlasTex.createView(), this.namesBuf, this.keepBuf] };
  }

  /** The names placed by the last prepare. */
  get named(): number { return this.placed; }

  /** The boxes the last prepare kept the holes off (screen CSS px): the names' first, then a host's (I64-f). */
  get kept(): readonly KeepOut[] { return this.boxes; }

  dispose(): void { this.buf.destroy(); this.namesBuf.destroy(); this.keepBuf.destroy(); this.atlasTex.destroy(); }
}
