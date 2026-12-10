// @vitest-environment node
// THE KEPT COPY ON DAWN (petition I63-d, 2026-12-04 — `pnpm dawn`, never CI's `test`): a frame from the kept copy is BYTE-EQUAL to the
// whole frame of the same inputs. A ground on a real device (Dawn in Node, the `webgpu` package) drawing into a readable target, a
// desk of several kinds — two sheets (the desk's own test kind: a texture sampled through the view block), the desk's missing face (an
// object whose kind is gone: hatching in the theme's ink), the mat under a plate's dapple, the rulers, a selection's brackets — and a
// host's pass whose picture MOVES each frame (a ring round a sheet, read off the root's view block and lit by the gobo, its gap and its
// colour by the frame's clock):
//  1. N frames from the copy (the first MAKES it) against N whole frames of the same inputs: every byte equal — by day and by night, at
//     a camera off the origin and a zoom that is not 1; and the ring moved between the frames (the frames are not one picture).
//  2. A capture between two frames from the copy (its encoding prepares the root again at its own scale, its marks its own): the next
//     frame makes the copy again and is still the whole frame's, byte for byte.
//  3. THE NUMBERS: a whole frame against a frame from the copy — main-thread ms to the submit, and GPU ms by ICE's
//     own pass instrument (timestamp queries) — on a light desk and on a heavy one. Logged, not asserted beyond what each frame drew.
// Run with pnpm --filter @ice/desk dawn test/kept-copy.dawn.test.ts.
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

/** The moving ring: the sheet's frame (world units) grown `gap` CSS px, `width` wide, its colour; lit by the gobo. */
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
  let a = ring.frame.z;
  let d0 = world - ring.frame.xy;
  let q = vec2f(cos(a) * d0.x + sin(a) * d0.y, cos(a) * d0.y - sin(a) * d0.x);
  let g = ring.half.z / z;
  let d = sdf_round_box(q, ring.half.xy + vec2f(g), ring.frame.w + g) * z;
  let aa = 0.5 / mat_dpr(u);
  let cover = 1.0 - smoothstep(ring.half.w * 0.5 - aa, ring.half.w * 0.5 + aa, abs(d));
  if (cover <= 0.0) { discard; }
  let lit = lit_gobo(u, gobo_tex, gobo_samp, world, 0.0, desk_of(u, world), 0.5);
  let alpha = ring.colour.a * cover;
  return vec4f(ring.colour.rgb * lit * alpha, alpha);
}`;

const PREMUL: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
};

const W = 480;
const H = 320;
const DPR = 2;
const FORMAT: GPUTextureFormat = "rgba8unorm";
/** The camera: off the origin, a zoom that is not 1. */
const CAM = { x: -60, y: -40, zoom: 0.75 };
/** The first sheet, world units — the ring goes round it. */
const SHEET: MarkFrame = { cx: 120, cy: 80, hx: 80, hy: 60, angle: 0, r: 0 };
const PALETTE = { canvasBg: { token: "--bg", css: "#f4f1ea" }, select: { token: "--sel", css: "#4a90d9" } };
/** The rulers printed on the mat, the gobo in the view (a plate's checker dapples it). */
const GRID: GridConfig = { ...DEFAULT_GRID, mat: { ...DEFAULT_MAT_CONFIG, ruler: { ...DEFAULT_MAT_CONFIG.ruler, on: true }, gobo: { ...DEFAULT_MAT_CONFIG.gobo, space: "viewport", blurTexels: 0 } } };
/** The wind's clocks held at a moment that is not the start. */
const MAT = { ...STILL_MAT_FRAME, time: 1.5, goboTime: 0.7, noise: [0.25, 0.5] as const };

let device: GPUDevice;
let target: Target;
let ground: Ground;

/** The ring as a host's pass: its gap and its colour by the frame's clock — a picture that moves each frame. */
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
      const pass: HostPass = {
        prepare(_encoder, frame) {
          const k = (frame.now % 1000) / 1000;
          dev.queue.writeBuffer(buf, 0, new Float32Array([SHEET.cx, SHEET.cy, 0.15, 6, SHEET.hx, SHEET.hy, 4 + 10 * k, 5, 0.9 * k, 0.2, 0.9 * (1 - k), 0.85]));
          return 1;
        },
        draw(p) { p.setPipeline(pipeline); p.setBindGroup(0, group); p.draw(3); },
        dispose: () => { buf.destroy(); },
      };
      return pass;
    },
  };
}

/** The swap chain, read back: a readable target of the view's device size in the frame's format. */
const surfaceOf = (t: Target): Surface => ({
  context: {} as GPUCanvasContext, format: FORMAT,
  fit: () => ({ changed: false, width: t.width, height: t.height, cssWidth: W, cssHeight: H, dpr: DPR }),
  view: () => t.view,
  size: () => ({ w: t.width, h: t.height }),
});

/** The desk: two sheets, a missing face between them; the first sheet selected. */
function deskOf(theme: GroundTheme, n = 0): GroundFrameInputs {
  const objects: SlotObject[] = [
    { kind: "sheet", record: { e: 1, rect: { cx: SHEET.cx, cy: SHEET.cy, w: SHEET.hx * 2, h: SHEET.hy * 2 }, face: undefined }, key: 1 },
    { kind: MISSING_KIND, record: missingFace({ cx: 260, cy: 40, w: 120, h: 70 }, theme), key: 2 },
    { kind: "sheet", record: { e: 3, rect: { cx: 330, cy: 170, w: 150, h: 100 }, face: undefined }, key: 3 },
  ];
  // a heavy desk: `n` more sheets on a lattice, most of them on the view
  for (let i = 0; i < n; i++) objects.push({ kind: "sheet", record: { e: 10 + i, rect: { cx: -50 + (i % 40) * 16, cy: -30 + Math.floor(i / 40) * 18, w: 12, h: 14 }, face: undefined }, key: 10 + i });
  const marks: MarksInput = { ...NO_MARKS({ width: W, height: H, dpr: DPR }), objects: [{ frame: frameOnScreen(SHEET, CAM), style: "brackets", t: 1, alpha: 1, knobs: false }] };
  return { view: { camX: CAM.x, camY: CAM.y, zoom: CAM.zoom, width: W, height: H, dpr: DPR }, mat: MAT, grid: GRID, theme, objects, marks, host: { now: 0, frameOf: () => undefined } };
}
const at = (inputs: GroundFrameInputs, now: number): GroundFrameInputs => ({ ...inputs, host: { now, frameOf: () => undefined } });

/** The kept frame's door (petition I63-d) — asserted present, so a ground without one reads red on it. */
function kept(now: number, inputs: GroundFrameInputs): (GroundStats & { readonly kept?: string }) | undefined {
  const g = ground as unknown as { renderKept?: (i: GroundFrameInputs, now: number) => (GroundStats & { readonly kept?: string }) | undefined };
  expect(typeof g.renderKept, "the ground's kept frame (petition I63-d)").toBe("function");
  return g.renderKept?.(inputs, now);
}

const read = (): Promise<Uint8Array> => readback(device, target.texture, 4);

/** The pixels two frames differ at. */
function differ(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n += 1;
  return n;
}

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "desk dawn: kept copy" })).device;
  target = new Target(device, { format: FORMAT, label: "kept dawn", readable: true }, W * DPR, H * DPR);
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
afterAll(() => { for (const h of ground?.hosts ?? []) h.pass.dispose(); ground?.dispose(); target?.dispose(); device?.destroy(); });

describe("the kept copy on Dawn (petition I63-d)", () => {
  for (const name of ["light", "dark"] as const) {
    it(`by ${name === "light" ? "day" : "night"}: six frames from the copy (the first makes it) are the six whole frames of the same inputs, byte for byte — and the ring moved between them`, async () => {
      const desk = deskOf(themeFrom(name, PALETTE));
      const times = [1000, 1137, 1281, 1402, 1555, 1690];
      const whole: Uint8Array[] = [];
      for (const t of times) { ground.render(at(desk, t)); whole.push(await read()); }
      ground.render(desk);
      const told: string[] = [];
      for (let i = 0; i < times.length; i++) {
        const t = times[i] as number;
        told.push(kept(t, at(desk, t))?.kept ?? "none");
        const px = await read();
        expect(differ(px, whole[i] as Uint8Array), `frame ${i} (${told[i]}) against the whole frame`).toBe(0);
      }
      expect(told).toEqual(["made", "used", "used", "used", "used", "used"]);
      const moved = differ(whole[0] as Uint8Array, whole[1] as Uint8Array);
      console.log(`[kept.dawn] by ${name}: 6 frames from the copy byte for byte the whole; the ring moved ${moved} px between the first two`);
      expect(moved).toBeGreaterThan(500);
    }, 30_000);
  }

  it("a capture between two frames from the copy (the root prepared again at its own scale, its marks its own): the next frame makes the copy again — still the whole frame's, byte for byte", async () => {
    const desk = deskOf(themeFrom("light", PALETTE));
    ground.render(at(desk, 2000));
    const whole = await read();
    ground.render(desk);
    kept(1000, at(desk, 1000));
    await ground.capture(desk, { scale: 0.5, marks: false });
    expect(kept(2000, at(desk, 2000))?.kept).toBe("made");
    expect(differ(await read(), whole)).toBe(0);
  }, 30_000);

  it("THE NUMBERS: a whole frame against a frame from the copy — main-thread ms to the submit and GPU ms by the pass instrument — on a light desk (3 objects) and a heavy one (1,003)", async () => {
    const frames: PassFrame[] = [];
    const instrument = instrumentPasses(device, { onFrame: (f) => { frames.push(f); } });
    const gpuMs = (f: PassFrame): number => (f.passes.length === 0 ? Number.NaN : Math.max(...f.passes.map((p) => p.end)) - Math.min(...f.passes.map((p) => p.begin)));
    const median = (xs: readonly number[]): number => { const s = [...xs].filter((x) => Number.isFinite(x)).sort((a, b) => a - b); return s.length === 0 ? Number.NaN : (s[Math.floor(s.length / 2)] as number); };
    const runs: string[] = [];
    try {
      for (const [label, n] of [["light", 0], ["heavy", 1000]] as const) {
        const desk = deskOf(themeFrom("light", PALETTE), n);
        const N = 40;
        const measure = async (draw: (t: number) => void): Promise<{ js: number; gpu: number }> => {
          const js: number[] = [];
          frames.length = 0;
          for (let i = 0; i < N; i++) {
            const t0 = performance.now();
            draw(3000 + i * 16.7);
            js.push(performance.now() - t0);
            await device.queue.onSubmittedWorkDone();
          }
          for (let i = 0; i < 20 && frames.filter((f) => f.timing === "timed").length < N / 2; i++) await new Promise((r) => setTimeout(r, 10));
          return { js: median(js), gpu: median(frames.filter((f) => f.kind === "frame").map(gpuMs)) };
        };
        const whole = await measure((t) => { ground.render(at(desk, t)); });
        ground.render(desk);
        let made = 0;
        const copy = await measure((t) => { if (kept(t, at(desk, t))?.kept === "made") made += 1; });
        expect(made, "one copy made, the rest used").toBe(1);
        runs.push(`${label} (${desk.objects?.length} objects): whole ${whole.js.toFixed(3)} ms JS, ${whole.gpu.toFixed(3)} ms GPU · from the copy ${copy.js.toFixed(3)} ms JS, ${copy.gpu.toFixed(3)} ms GPU`);
      }
    } finally { instrument.detach(); }
    console.log(`[kept.dawn] THE NUMBERS (medians of 40 frames, ${W * DPR}×${H * DPR} px; GPU by timestamp queries${frames.some((f) => f.timing === "timed") ? "" : " — UNSUPPORTED here"}):\n  ${runs.join("\n  ")}`);
  }, 60_000);
});
