// @vitest-environment node
// A HOST'S OVER PASS ON DAWN (petition I65, 2026-12-06 — `pnpm dawn`, never CI's `test`): a pass drawn last, over the whole frame,
// handed the frame beneath it as a texture. A ground on a real device (Dawn in Node, the `webgpu` package) drawing into a readable
// target: two sheets (the desk's own test kind), the missing face, the mat under a plate's dapple, the rulers, a selection's brackets and
// a host's pass (a ring round the first sheet, lit by the gobo) — at a camera off the origin and a zoom that is not 1, at a dpr of 2:
//  1. with no over pass, and with one that answers 0 (its first frame lays the texture alone, the next is today's): every byte the
//     frame's;
//  2. with one that draws nothing visible (it answers 1, sets a pipeline and draws no pixel): every byte the frame's — the lay is
//     exact — by day and by night, through the whole frame, the kept copy's frame and a frame in which only the over pass moved;
//  3. with one that READS `beneath` (swaps two channels inside a rect): every pixel outside the rect is the frame's, every pixel inside
//     the frame's with red and blue swapped; and one that records a pass of its own in `prepare` (a rect of `beneath` mirrored into a
//     texture of its own, laid back in its draw): inside, the frame mirrored;
//  4. THE NUMBERS: a whole frame with no over pass, with the seam alone, with the channel swap over a line of chrome; a frame in which
//     only the over pass moved; a host-only frame from the kept copy without and with it — main-thread ms to the submit and GPU ms by
//     ICE's own pass instrument (timestamp queries), on a light desk and a heavy one. Logged, not asserted beyond what each frame drew.
// Run with pnpm --filter @ice/desk dawn test/over-pass.dawn.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { create, globals } from "webgpu";
import { acquire, type Surface } from "../src/engine/device";
import { bindGroup, bindLayout, renderPipeline, uniformBuffer } from "../src/engine/pipeline";
import { compile, compose } from "../src/engine/shader";
import { readback, Target } from "../src/engine/target";
import { createHostPass, Ground, type GroundFrameInputs, type GroundStats, type SlotObject } from "../src/ground";
import type { HostPass, HostPassProgram } from "../src/host-pass";
import { kitWgsl } from "../src/kit/wgsl";
import { DEFAULT_GRID, type GridConfig } from "../src/mat/grid";
import { DEFAULT_MAT_CONFIG, STILL_MAT_FRAME } from "../src/mat/layout";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { frameOnScreen, type MarkFrame, type MarksInput, NO_MARKS } from "../src/marks/layout";
import { MARKS_SHADER_FILES, marksShaders } from "../src/marks/shaders";
import { missingFace } from "../src/missing/layout";
import { MISSING_KIND } from "../src/missing/object";
import { instrumentPasses, type PassFrame } from "../src/pass-instrument";
import { shaderText } from "../src/shaders";
import { type GroundTheme, themeFrom } from "../src/theme";
import { sheetKind } from "./sheet";

/** The host's ring round the first sheet (world units off the root's view block), lit by the gobo — the frame beneath carries a host's pixels. */
const RING = `
struct Ring { frame: vec4f, half: vec4f, colour: vec4f }
@group(0) @binding(0) var<uniform> u: MatUniforms;
@group(0) @binding(1) var gobo_tex: texture_2d<f32>;
@group(0) @binding(2) var gobo_samp: sampler;
@group(0) @binding(3) var<uniform> ring: Ring;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(p[i], 0.0, 1.0);
}
@fragment fn fs(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  let z = mat_zoom(u);
  let world = u.cam.xy + frag.xy / (mat_dpr(u) * z);
  let d = sdf_round_box(world - ring.frame.xy, ring.half.xy + vec2f(ring.half.z / z), ring.frame.w + ring.half.z / z) * z;
  let aa = 0.5 / mat_dpr(u);
  let cover = 1.0 - smoothstep(ring.half.w * 0.5 - aa, ring.half.w * 0.5 + aa, abs(d));
  if (cover <= 0.0) { discard; }
  let lit = lit_gobo(u, gobo_tex, gobo_samp, world, 0.0, desk_of(u, world), 0.5);
  let alpha = ring.colour.a * cover;
  return vec4f(ring.colour.rgb * lit * alpha, alpha);
}`;

/** A full-screen triangle every over pass below draws with (the fragment says which pixels it writes). */
const TRIANGLE = `
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(p[i], 0.0, 1.0);
}`;
/** No pixel: every fragment discarded. */
const NOTHING = `${TRIANGLE}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f { discard; return vec4f(at.xy, 0.0, 1.0); }`;
/** Inside the rect (device px, x0 y0 x1 y1): `beneath`'s texel with red and blue swapped; outside, nothing. */
const SWAP = `${TRIANGLE}
@group(0) @binding(0) var beneath: texture_2d<f32>;
@group(0) @binding(1) var<uniform> rect: vec4f;
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  if (at.x < rect.x || at.y < rect.y || at.x >= rect.z || at.y >= rect.w) { discard; }
  return textureLoad(beneath, vec2i(at.xy), 0).bgra;
}`;
/** The mirror's own pass: its texture (the rect's size) filled with the rect of `beneath`, mirrored left to right. */
const MIRROR_OWN = `${TRIANGLE}
@group(0) @binding(0) var beneath: texture_2d<f32>;
@group(0) @binding(1) var<uniform> rect: vec4f;
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = vec2i(at.xy);
  return textureLoad(beneath, vec2i(i32(rect.z) - 1 - p.x, i32(rect.y) + p.y), 0);
}`;
/** The mirror's draw: its own texture laid into the rect, texel for texel. */
const MIRROR_LAY = `${TRIANGLE}
@group(0) @binding(0) var own: texture_2d<f32>;
@group(0) @binding(1) var<uniform> rect: vec4f;
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  if (at.x < rect.x || at.y < rect.y || at.x >= rect.z || at.y >= rect.w) { discard; }
  return textureLoad(own, vec2i(at.xy) - vec2i(rect.xy), 0);
}`;

const PREMUL: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
};

const W = 480;
const H = 320;
const DPR = 2;
const FORMAT: GPUTextureFormat = "rgba8unorm";
const CAM = { x: -60, y: -40, zoom: 0.75 };
const SHEET: MarkFrame = { cx: 120, cy: 80, hx: 80, hy: 60, angle: 0, r: 0 };
const PALETTE = { canvasBg: { token: "--bg", css: "#f4f1ea" }, select: { token: "--sel", css: "#4a90d9" } };
const GRID: GridConfig = { ...DEFAULT_GRID, mat: { ...DEFAULT_MAT_CONFIG, ruler: { ...DEFAULT_MAT_CONFIG.ruler, on: true }, gobo: { ...DEFAULT_MAT_CONFIG.gobo, space: "viewport", blurTexels: 0 } } };
const MAT = { ...STILL_MAT_FRAME, time: 1.5, goboTime: 0.7, noise: [0.25, 0.5] as const };
/** The rect an over pass reads (device px): over the first sheet, its ring and the marks. */
const RECT = { x0: 60, y0: 40, x1: 420, y1: 300 } as const;
/** A line of chrome, 300 × 52 CSS px at dpr 2, for the numbers. */
const LINE = { x0: 330, y0: 520, x1: 930, y1: 624 } as const;

/** An over pass's frame and pass as this file reads them (petition I65 — `OverFrame`, `OverPass`). */
interface OverFrameSeen { readonly now: number; readonly size: { readonly w: number; readonly h: number }; readonly beneath: GPUTextureView }
interface OverPassSeen { prepare(encoder: GPUCommandEncoder, frame: OverFrameSeen): number; draw(pass: GPURenderPassEncoder): void; dispose(): void }
interface SeatSeen { readonly name: string; readonly pass: OverPassSeen; rests: boolean }
interface OverWord { readonly beneath: "made" | "used"; readonly drawn: number }
type Stats = (GroundStats & { readonly kept?: string; readonly over?: OverWord }) | undefined;
/** The ground's over passes (petition I65) — asserted present, so a ground without them reads red on it. */
interface OverGround { readonly overs: SeatSeen[]; renderOver(inputs: GroundFrameInputs, now: number): Stats; renderKept(inputs: GroundFrameInputs, now: number): Stats }

let device: GPUDevice;
let target: Target;
let ground: Ground;
const over = (): OverGround => {
  const g = ground as unknown as Partial<OverGround>;
  expect(Array.isArray(g.overs), "the ground's over passes (petition I65)").toBe(true);
  return g as OverGround;
};

function ringProgram(): HostPassProgram {
  return {
    name: "ring",
    async create(dev, format, mat) {
      const module = await compile(dev, compose(kitWgsl(["view", "sdf", "light"], { entry: { label: "host/ring", text: RING } })));
      const layout = bindLayout(dev, [
        { binding: 0, stages: ["fragment"], buffer: "uniform" },
        { binding: 1, stages: ["fragment"], texture: "float" },
        { binding: 2, stages: ["fragment"], sampler: "filtering" },
        { binding: 3, stages: ["fragment"], buffer: "uniform" },
      ], "host/ring");
      const pipeline = await renderPipeline(dev, { label: "host/ring", layout: dev.createPipelineLayout({ bindGroupLayouts: [layout] }), module, format, blend: PREMUL });
      const sampler = dev.createSampler({ label: "host/ring", magFilter: "linear", minFilter: "linear", addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge" });
      const buf = uniformBuffer(dev, 48, "host/ring");
      const group = bindGroup(dev, layout, [mat.view, mat.silhouette, sampler, buf], "host/ring");
      dev.queue.writeBuffer(buf, 0, new Float32Array([SHEET.cx, SHEET.cy, 0, 6, SHEET.hx, SHEET.hy, 8, 5, 0.4, 0.2, 0.6, 0.85]));
      const pass: HostPass = { prepare: () => 1, draw(p) { p.setPipeline(pipeline); p.setBindGroup(0, group); p.draw(3); }, dispose: () => { buf.destroy(); } };
      return pass;
    },
  };
}

/** A pipeline of one full-screen fragment, no blend (the texel written as it is), its group 0 a texture and a rect. */
async function lensPipe(code: string, label: string): Promise<{ readonly pipeline: GPURenderPipeline; readonly layout: GPUBindGroupLayout }> {
  const layout = bindLayout(device, [{ binding: 0, stages: ["fragment"], texture: "float" }, { binding: 1, stages: ["fragment"], buffer: "uniform" }], label);
  const module = await compile(device, compose({ entry: { label, text: code } }));
  const pipeline = await renderPipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), module, format: FORMAT });
  return { pipeline, layout };
}

/** The over pass that answers `answer` and draws no pixel (a pipeline set, every fragment discarded). */
async function nothingPass(answer: () => number): Promise<OverPassSeen> {
  const module = await compile(device, compose({ entry: { label: "over/nothing", text: NOTHING } }));
  const pipeline = await renderPipeline(device, { label: "over/nothing", layout: device.createPipelineLayout({ bindGroupLayouts: [] }), module, format: FORMAT });
  return { prepare: () => answer(), draw(p) { p.setPipeline(pipeline); p.draw(3); }, dispose: () => {} };
}

/** The seam alone: an over pass that answers 1 and records nothing in its draw — what the texture and the lay cost. */
const seamPass: OverPassSeen = { prepare: () => 1, draw: () => {}, dispose: () => {} };

/** The channel swap inside `rect`, reading `beneath` (its group made again when the frame hands another view). */
async function swapPass(rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }): Promise<OverPassSeen> {
  const { pipeline, layout } = await lensPipe(SWAP, "over/swap");
  const buf = uniformBuffer(device, 16, "over/swap");
  device.queue.writeBuffer(buf, 0, new Float32Array([rect.x0, rect.y0, rect.x1, rect.y1]));
  let seen: GPUTextureView | null = null;
  let group: GPUBindGroup | null = null;
  return {
    prepare(_encoder, frame) {
      if (frame.beneath !== seen) { seen = frame.beneath; group = bindGroup(device, layout, [frame.beneath, buf], "over/swap"); }
      return 1;
    },
    draw(p) { p.setPipeline(pipeline); p.setBindGroup(0, group as GPUBindGroup); p.draw(3); },
    dispose: () => { buf.destroy(); },
  };
}

/** The mirror: its own pass in `prepare` (the rect of `beneath` mirrored into its own texture), laid back into the rect in its draw. */
async function mirrorPass(): Promise<OverPassSeen> {
  const own = await lensPipe(MIRROR_OWN, "over/mirror own");
  const lay = await lensPipe(MIRROR_LAY, "over/mirror");
  const w = RECT.x1 - RECT.x0;
  const h = RECT.y1 - RECT.y0;
  const texture = device.createTexture({ label: "over/mirror", size: [w, h], format: FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const buf = uniformBuffer(device, 16, "over/mirror");
  device.queue.writeBuffer(buf, 0, new Float32Array([RECT.x0, RECT.y0, RECT.x1, RECT.y1]));
  const layGroup = bindGroup(device, lay.layout, [texture.createView(), buf], "over/mirror");
  let seen: GPUTextureView | null = null;
  let read: GPUBindGroup | null = null;
  return {
    prepare(encoder, frame) {
      if (frame.beneath !== seen) { seen = frame.beneath; read = bindGroup(device, own.layout, [frame.beneath, buf], "over/mirror own"); }
      const p = encoder.beginRenderPass({ label: "over/mirror own", colorAttachments: [{ view: texture.createView(), loadOp: "clear", clearValue: { r: 0, g: 0, b: 0, a: 0 }, storeOp: "store" }] });
      p.setPipeline(own.pipeline);
      p.setBindGroup(0, read as GPUBindGroup);
      p.draw(3);
      p.end();
      return 1;
    },
    draw(p) { p.setPipeline(lay.pipeline); p.setBindGroup(0, layGroup); p.draw(3); },
    dispose: () => { texture.destroy(); buf.destroy(); },
  };
}

const surfaceOf = (t: Target): Surface => ({
  context: {} as GPUCanvasContext, format: FORMAT,
  fit: () => ({ changed: false, width: t.width, height: t.height, cssWidth: W, cssHeight: H, dpr: DPR }),
  view: () => t.view,
  size: () => ({ w: t.width, h: t.height }),
});

/** The desk: two sheets, a missing face between them; the first sheet selected; `n` more sheets for a heavy desk. */
function deskOf(theme: GroundTheme, n = 0): GroundFrameInputs {
  const objects: SlotObject[] = [
    { kind: "sheet", record: { e: 1, rect: { cx: SHEET.cx, cy: SHEET.cy, w: SHEET.hx * 2, h: SHEET.hy * 2 }, face: undefined }, key: 1 },
    { kind: MISSING_KIND, record: missingFace({ cx: 260, cy: 40, w: 120, h: 70 }, theme), key: 2 },
    { kind: "sheet", record: { e: 3, rect: { cx: 330, cy: 170, w: 150, h: 100 }, face: undefined }, key: 3 },
  ];
  for (let i = 0; i < n; i++) objects.push({ kind: "sheet", record: { e: 10 + i, rect: { cx: -50 + (i % 40) * 16, cy: -30 + Math.floor(i / 40) * 18, w: 12, h: 14 }, face: undefined }, key: 10 + i });
  const marks: MarksInput = { ...NO_MARKS({ width: W, height: H, dpr: DPR }), objects: [{ frame: frameOnScreen(SHEET, CAM), style: "brackets", t: 1, alpha: 1, knobs: false }] };
  return { view: { camX: CAM.x, camY: CAM.y, zoom: CAM.zoom, width: W, height: H, dpr: DPR }, mat: MAT, grid: GRID, theme, objects, marks, host: { now: 0, frameOf: () => undefined } };
}
const at = (inputs: GroundFrameInputs, now: number): GroundFrameInputs => ({ ...inputs, host: { now, frameOf: () => undefined } });

const read = (): Promise<Uint8Array> => readback(device, target.texture, 4);
/** The pixels two frames differ at. */
function differ(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n += 1;
  return n;
}
const inRect = (x: number, y: number): boolean => x >= RECT.x0 && x < RECT.x1 && y >= RECT.y0 && y < RECT.y1;
/** The frame with no over pass, read back (the over passes stood down for it and put back). */
async function plain(desk: GroundFrameInputs): Promise<Uint8Array> {
  const seats = over().overs.splice(0);
  ground.render(desk);
  const px = await read();
  over().overs.push(...seats);
  return px;
}

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "desk dawn: over pass" })).device;
  target = new Target(device, { format: FORMAT, label: "over dawn", readable: true }, W * DPR, H * DPR);
  ground = await Ground.create({ device, surface: surfaceOf(target), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds: [sheetKind], marks: marksShaders(shaderText(MARKS_SHADER_FILES)) });
  ground.grid = GRID;
  const plate = new Uint8Array(512 * 512 * 4);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) plate.set([((x >> 4) + (y >> 4)) % 2 ? 210 : 35, 96, 128, 64], (y * 512 + x) * 4);
  ground.mat.setPlate("c", plate);
  ground.mat.setPlate("b", plate);
  const ring = await createHostPass(device, FORMAT, ground.mat, ringProgram());
  if ("refused" in ring) throw new Error(ring.refused);
  ground.hosts.push({ name: "ring", pass: ring.pass });
});
afterAll(() => {
  for (const h of ground?.hosts ?? []) h.pass.dispose();
  for (const o of (ground as unknown as { overs?: SeatSeen[] } | undefined)?.overs ?? []) o.pass.dispose();
  ground?.dispose();
  target?.dispose();
  device?.destroy();
});

describe("a host's over pass on Dawn (petition I65)", () => {
  it("with no over pass, and with one that answers 0 — its first frame laying the texture alone, the next today's — every byte the frame's", async () => {
    const o = over();
    const desk = deskOf(themeFrom("light", PALETTE));
    const want = await plain(desk);
    const seat: SeatSeen = { name: "zero", pass: await nothingPass(() => 0), rests: false };
    o.overs.push(seat);
    try {
      const first = ground.render(desk) as Stats;
      expect(first?.over).toEqual({ beneath: "made", drawn: 0 });
      expect(differ(await read(), want), "the frame that asked it: the lay alone").toBe(0);
      expect(seat.rests).toBe(true);
      const next = ground.render(desk) as Stats;
      expect(next?.over, "it rests: today's frame").toBeUndefined();
      expect(differ(await read(), want)).toBe(0);
    } finally { o.overs.length = 0; }
  }, 30_000);

  for (const name of ["light", "dark"] as const) {
    it(`by ${name === "light" ? "day" : "night"}: one that draws nothing visible leaves every byte the frame's — the whole frame, the kept copy's frame, a frame in which only it moved`, async () => {
      const o = over();
      const desk = deskOf(themeFrom(name, PALETTE));
      const want = await plain(desk);
      o.overs.push({ name: "nothing", pass: await nothingPass(() => 1), rests: false });
      try {
        const told: string[] = [];
        const whole = ground.render(at(desk, 1000)) as Stats;
        told.push(`whole ${whole?.over?.beneath}`);
        expect(differ(await read(), want), "the whole frame").toBe(0);
        const kept = o.renderKept(at(desk, 1016), 1016);
        told.push(`kept ${kept?.kept} ${kept?.over?.beneath}`);
        expect(differ(await read(), want), "the kept copy's frame").toBe(0);
        const used = o.renderKept(at(desk, 1032), 1032);
        told.push(`kept ${used?.kept} ${used?.over?.beneath}`);
        expect(differ(await read(), want)).toBe(0);
        for (const t of [1048, 1064]) {
          const only = o.renderOver(at(desk, t), t);
          told.push(`over ${only?.over?.beneath}`);
          expect(differ(await read(), want), "only the over pass moved").toBe(0);
        }
        expect(told).toEqual(["whole made", "kept made made", "kept used made", "over used", "over used"]);
        console.log(`[over.dawn] by ${name}: ${told.length} frames with an over pass that draws nothing, each byte for byte the frame without it (${W * DPR}×${H * DPR}, zoom ${CAM.zoom}, dpr ${DPR})`);
      } finally { for (const s of o.overs.splice(0)) s.pass.dispose(); }
    }, 30_000);
  }

  it("one that READS `beneath` — red and blue swapped inside a rect: outside, every pixel the frame's; inside, the frame's with its channels swapped — whole and from the over pass alone", async () => {
    const o = over();
    const desk = deskOf(themeFrom("light", PALETTE));
    const want = await plain(desk);
    o.overs.push({ name: "swap", pass: await swapPass(RECT), rests: false });
    try {
      for (const draw of [() => ground.render(at(desk, 2000)), () => o.renderOver(at(desk, 2016), 2016)]) {
        draw();
        const got = await read();
        let outside = 0;
        let inside = 0;
        let changed = 0;
        for (let y = 0; y < H * DPR; y++) {
          for (let x = 0; x < W * DPR; x++) {
            const i = (y * W * DPR + x) * 4;
            if (!inRect(x, y)) { if (got[i] !== want[i] || got[i + 1] !== want[i + 1] || got[i + 2] !== want[i + 2] || got[i + 3] !== want[i + 3]) outside += 1; continue; }
            if (got[i] !== want[i + 2] || got[i + 1] !== want[i + 1] || got[i + 2] !== want[i] || got[i + 3] !== want[i + 3]) inside += 1;
            if (want[i] !== want[i + 2]) changed += 1;
          }
        }
        expect(outside, "outside the rect: the frame").toBe(0);
        expect(inside, "inside: the frame's, red and blue swapped").toBe(0);
        expect(changed, "the rect is not grey: the swap shows").toBeGreaterThan(1000);
      }
    } finally { for (const s of o.overs.splice(0)) s.pass.dispose(); }
  }, 30_000);

  it("…and one that records a pass of its own in `prepare` (a rect of `beneath` mirrored into its texture, laid back): inside, the frame mirrored left to right; outside, the frame", async () => {
    const o = over();
    const desk = deskOf(themeFrom("dark", PALETTE));
    const want = await plain(desk);
    o.overs.push({ name: "mirror", pass: await mirrorPass(), rests: false });
    try {
      ground.render(at(desk, 3000));
      const got = await read();
      let outside = 0;
      let inside = 0;
      for (let y = 0; y < H * DPR; y++) {
        for (let x = 0; x < W * DPR; x++) {
          const i = (y * W * DPR + x) * 4;
          const j = inRect(x, y) ? (y * W * DPR + (RECT.x0 + RECT.x1 - 1 - x)) * 4 : i;
          if (got[i] !== want[j] || got[i + 1] !== want[j + 1] || got[i + 2] !== want[j + 2] || got[i + 3] !== want[j + 3]) {
            if (inRect(x, y)) inside += 1;
            else outside += 1;
          }
        }
      }
      expect(outside).toBe(0);
      expect(inside, "inside: the frame mirrored").toBe(0);
      expect(differ(got, want), "the mirror shows").toBeGreaterThan(1000);
    } finally { for (const s of o.overs.splice(0)) s.pass.dispose(); }
  }, 30_000);

  it("THE NUMBERS: a whole frame with no over pass, with the seam alone, with a channel swap over a line of chrome; only the over pass moved; a host-only frame from the kept copy without and with it — on a light desk (3 objects) and a heavy one (1,003)", async () => {
    const o = over();
    const frames: PassFrame[] = [];
    const instrument = instrumentPasses(device, { onFrame: (f) => { frames.push(f); } });
    const gpuMs = (f: PassFrame): number => (f.passes.length === 0 ? Number.NaN : Math.max(...f.passes.map((p) => p.end)) - Math.min(...f.passes.map((p) => p.begin)));
    const median = (xs: readonly number[]): number => { const s = [...xs].filter((x) => Number.isFinite(x)).sort((a, b) => a - b); return s.length === 0 ? Number.NaN : (s[Math.floor(s.length / 2)] as number); };
    const swap = await swapPass(LINE);
    const runs: string[] = [];
    try {
      for (const [label, n] of [["light", 0], ["heavy", 1000]] as const) {
        const desk = deskOf(themeFrom("light", PALETTE), n);
        const N = 40;
        const measure = async (draw: (t: number) => Stats): Promise<{ js: number; gpu: number }> => {
          const js: number[] = [];
          frames.length = 0;
          for (let i = 0; i < N; i++) {
            const t0 = performance.now();
            const stats = draw(3000 + i * 16.7);
            js.push(performance.now() - t0);
            expect(stats, "each frame drawn").toBeDefined();
            await device.queue.onSubmittedWorkDone();
          }
          for (let i = 0; i < 20 && frames.filter((f) => f.timing === "timed").length < N / 2; i++) await new Promise((r) => setTimeout(r, 10));
          return { js: median(js), gpu: median(frames.filter((f) => f.kind === "frame").map(gpuMs)) };
        };
        const row = (what: string, m: { js: number; gpu: number }): string => `${what} ${m.js.toFixed(3)} ms JS, ${m.gpu.toFixed(3)} ms GPU`;
        const cells: string[] = [];
        o.overs.length = 0;
        cells.push(row("whole, no over pass:", await measure((t) => ground.render(at(desk, t)))));
        ground.render(desk);
        cells.push(row("host-only from the copy, no over pass:", await measure((t) => o.renderKept(at(desk, t), t))));
        o.overs.push({ name: "seam", pass: seamPass, rests: false });
        cells.push(row("whole + the seam alone:", await measure((t) => ground.render(at(desk, t)))));
        o.overs.length = 0;
        o.overs.push({ name: "swap", pass: swap, rests: false });
        cells.push(row("whole + a swap over a line:", await measure((t) => ground.render(at(desk, t)))));
        ground.render(desk);
        cells.push(row("host-only from the copy + the swap:", await measure((t) => o.renderKept(at(desk, t), t))));
        cells.push(row("only the over pass moved:", await measure((t) => o.renderOver(at(desk, t), t))));
        o.overs.length = 0;
        runs.push(`${label} (${desk.objects?.length} objects): ${cells.join(" · ")}`);
      }
    } finally { instrument.detach(); swap.dispose(); o.overs.length = 0; }
    console.log(`[over.dawn] THE NUMBERS (medians of 40 frames, ${W * DPR}×${H * DPR} px; GPU by timestamp queries${frames.some((f) => f.timing === "timed") ? "" : " — UNSUPPORTED here"}):\n  ${runs.join("\n  ")}`);
  }, 120_000);
});
