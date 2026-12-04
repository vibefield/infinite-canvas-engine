// @vitest-environment node
// A HOST'S PASS ON DAWN (petition I63, slice I63-c — `pnpm dawn`, never CI's `test`): a fixture host whose WGSL composes the kit's `view`,
// `sdf` and `light` pieces — a RING round a selected sheet, in world units, read off the root's view block — made through the ground's
// own door (`createHostPass`) and drawn through `encodeFrame` (the capture's encoding, read back) on a real device, Dawn in Node (the
// `webgpu` package):
//  1. a host that draws nothing — or draws only transparent — leaves the frame byte for byte the frame without hosts;
//  2. the ring changes the frame only inside its band (a CPU mirror of its distance, as the oracle's `marksCheck` mirrors the marks),
//     and where the pencil's brackets cover it the bytes are the marks pass's own: the host lies UNDER the desk's marks;
//  3. at two cameras the ring stays on the sheet (it reads `u`'s camera and `mat_zoom`);
//  4. under a plate, its `lit_gobo` read differs from fully lit where the gobo shades — the host sees the mat's dapple.
// The sheet is its frame alone (the desk's tests name no reference kind): the marks and the ring go round it on the bare mat.
// Run with pnpm --filter @ice/desk dawn test/host-pass.dawn.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { create, globals } from "webgpu";
import { acquire } from "../src/engine/device";
import { bindGroup, bindLayout, renderPipeline, uniformBuffer } from "../src/engine/pipeline";
import { compile, compose } from "../src/engine/shader";
import { captureFrame, createHostPass, type FramePasses, type GroundFrameInputs } from "../src/ground";
import type { HostPass, HostPassProgram } from "../src/host-pass";
import { kitWgsl } from "../src/kit/wgsl";
import { DEFAULT_GRID } from "../src/mat/grid";
import { DEFAULT_MAT_CONFIG } from "../src/mat/layout";
import { frameOnScreen, type MarkFrame, type MarksInput, NO_MARKS } from "../src/marks/layout";
import { MarksPass } from "../src/marks/pass";
import { MARKS_SHADER_FILES, marksShaders } from "../src/marks/shaders";
import { shaderText } from "../src/shaders";
import { createStillDesk, STILL_PALETTE, type StillDesk } from "../src/still";
import { themeFrom } from "../src/theme";

/** The ring: the sheet's frame (world units: centre, turn, corner; half extents) grown `gap` CSS px, `width` CSS px wide; its colour; whether the lamp's dapple lights it. */
const RING = `
struct Ring { frame: vec4f, half: vec4f, colour: vec4f, mode: vec4f }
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
  var lit = 1.0;
  if (ring.mode.x > 0.5) { lit = lit_gobo(u, gobo_tex, gobo_samp, world, 0.0, desk_of(u, world), 0.5); }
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
const GAP = 6;
const WIDTH = 5;
/** The sheet, world units. */
const SHEET: MarkFrame = { cx: 120, cy: 80, hx: 80, hy: 60, angle: 0.2, r: 4 };
const THEME = themeFrom("light", STILL_PALETTE);

/** What the fixture ring draws this frame. */
interface RingLook { colour: readonly [number, number, number, number]; lit: boolean; draws: boolean }

let device: GPUDevice;
let desk: StillDesk;
let marks: MarksPass;

/** The fixture host: its pipeline over the kit's pieces, the root's view block and gobo bound, its ring in a uniform of its own. */
function ringProgram(look: RingLook): HostPassProgram {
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
      const buf = uniformBuffer(dev, 64, "host/ring");
      let group: GPUBindGroup | null = null;
      const pass: HostPass = {
        prepare() {
          if (!look.draws) return 0;
          const [r, g, b, a] = look.colour;
          dev.queue.writeBuffer(buf, 0, new Float32Array([SHEET.cx, SHEET.cy, SHEET.angle, SHEET.r, SHEET.hx, SHEET.hy, GAP, WIDTH, r, g, b, a, look.lit ? 1 : 0, 0, 0, 0]));
          group = bindGroup(dev, layout, [mat.view, mat.silhouette, sampler, buf], "host/ring");
          return 1;
        },
        draw(p) {
          if (group === null) return;
          p.setPipeline(pipeline);
          p.setBindGroup(0, group);
          p.draw(3);
        },
        dispose: () => { buf.destroy(); },
      };
      return pass;
    },
  };
}

async function made(look: RingLook): Promise<HostPass> {
  const m = await createHostPass(device, "rgba8unorm", desk.mat, ringProgram(look));
  if ("refused" in m) throw new Error(m.refused);
  return m.pass;
}

/** The selected sheet's brackets on screen under `cam`. */
const marked = (cam: { readonly x: number; readonly y: number; readonly zoom: number }): MarksInput => ({
  ...NO_MARKS({ width: W, height: H, dpr: DPR }),
  objects: [{ frame: frameOnScreen(SHEET, cam), style: "brackets", t: 1, alpha: 1, knobs: false }],
});

/** One frame through the capture's encoding — `hosts` drawn, the sheet's marks when `selected` — read back, RGBA. */
async function frame(cam: { readonly x: number; readonly y: number; readonly zoom: number }, hosts: readonly HostPass[], selected: boolean, grid = DEFAULT_GRID): Promise<Uint8Array> {
  const inputs: GroundFrameInputs = {
    view: { camX: cam.x, camY: cam.y, zoom: cam.zoom, width: W, height: H, dpr: DPR }, grid, theme: THEME, objects: [],
    ...(selected ? { marks: marked(cam) } : {}),
    host: { now: 0, frameOf: () => SHEET },
  };
  const passes: FramePasses = { root: desk.root, pool: desk.pool, grid, marks, hold: null, tray: null, traySlots: null, hosts: hosts.map((pass) => ({ name: "ring", pass })) };
  const shot = await captureFrame(device, passes, "rgba8unorm", inputs, { stamp: null, stats: null, copies: 0 });
  if (shot === undefined) throw new Error("the device was lost");
  return shot.bytes;
}

/** The CPU mirror of the ring's distance (primitives.wgsl `sdf_round_box`, its corner clamped), CSS px from its middle line, at device pixel (x, y). */
function ringDistance(cam: { readonly x: number; readonly y: number; readonly zoom: number }, x: number, y: number): number {
  const z = cam.zoom;
  const wx = cam.x + (x + 0.5) / (DPR * z) - SHEET.cx;
  const wy = cam.y + (y + 0.5) / (DPR * z) - SHEET.cy;
  const c = Math.cos(SHEET.angle);
  const s = Math.sin(SHEET.angle);
  const qx = c * wx + s * wy;
  const qy = c * wy - s * wx;
  const g = GAP / z;
  const bx = SHEET.hx + g;
  const by = SHEET.hy + g;
  const r = Math.min(Math.max(SHEET.r + g, 0), Math.min(bx, by));
  const ax = Math.abs(qx) - bx + r;
  const ay = Math.abs(qy) - by + r;
  const d = Math.hypot(Math.max(ax, 0), Math.max(ay, 0)) + Math.min(Math.max(ax, ay), 0) - r;
  return d * z;
}

/** Each pixel two frames differ at. */
function differ(a: Uint8Array, b: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < W * DPR * H * DPR; i++) {
    const k = i * 4;
    if (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2] || a[k + 3] !== b[k + 3]) out.push(i);
  }
  return out;
}

const PX_W = W * DPR;
/** The band the ring may touch: its half-width, half a device px of its edge's smoothing, and half a device px of f32's against f64's. */
const REACH = WIDTH / 2 + 1 / DPR;

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "desk dawn: host pass" })).device;
  desk = await createStillDesk({ device, format: "rgba8unorm", kinds: [] });
  marks = await MarksPass.create(device, "rgba8unorm", marksShaders(shaderText(MARKS_SHADER_FILES)), desk.mat);
});
afterAll(() => { marks?.dispose(); desk?.dispose(); device?.destroy(); });

const CAM = { x: -40, y: -30, zoom: 1 };
const INK: RingLook["colour"] = [0.9, 0.15, 0.55, 0.85];

describe("a host's pass on Dawn (petition I63)", () => {
  it("a host that draws nothing — or only transparent — leaves the frame byte for byte the frame without hosts", async () => {
    const none = await frame(CAM, [], true);
    const idle = await made({ colour: INK, lit: false, draws: false });
    const clear = await made({ colour: [0.9, 0.15, 0.55, 0], lit: false, draws: true });
    expect(differ(await frame(CAM, [idle], true), none)).toEqual([]);
    expect(differ(await frame(CAM, [clear], true), none)).toEqual([]);
    idle.dispose();
    clear.dispose();
  }, 30_000);

  it("the ring changes the frame only inside its band — and where the pencil covers it, the bytes are the marks pass's: the host lies under the marks", async () => {
    const ring = await made({ colour: INK, lit: false, draws: true });
    const bare = await frame(CAM, [], false);
    const ringed = await frame(CAM, [ring], false);
    const markedOnly = await frame(CAM, [], true);
    const both = await frame(CAM, [ring], true);
    const changed = differ(bare, ringed);
    const outside = changed.filter((i) => Math.abs(ringDistance(CAM, i % PX_W, Math.floor(i / PX_W))) > REACH);
    console.log(`[host.dawn] the ring: ${changed.length} px changed, ${outside.length} outside its band`);
    expect(changed.length).toBeGreaterThan(2000);
    expect(outside).toEqual([]);
    // the pencil's own pixels inside the band: the marks alone are the pencil's colour there, and the ring drew there too
    const pencil = [121, 181, 248];
    const covered: number[] = [];
    for (const i of changed) {
      const k = i * 4;
      if (pencil.every((v, c) => Math.abs((markedOnly[k + c] as number) - v) <= 1) && markedOnly[k + 3] === 255) covered.push(i);
    }
    const over = covered.filter((i) => [0, 1, 2, 3].some((c) => both[i * 4 + c] !== markedOnly[i * 4 + c]));
    console.log(`[host.dawn] the pencil over the ring: ${covered.length} px, ${over.length} not the marks' own`);
    expect(covered.length).toBeGreaterThan(8);
    expect(over).toEqual([]);
    ring.dispose();
  }, 30_000);

  it("at two cameras the ring stays on the sheet: its pixels in its band under each, about the sheet's centre on screen", async () => {
    const ring = await made({ colour: INK, lit: false, draws: true });
    // (each camera keeps the whole ring on the view, so its pixels' centre is the sheet's)
    for (const cam of [CAM, { x: -60, y: -40, zoom: 0.6 }]) {
      const changed = differ(await frame(cam, [], false), await frame(cam, [ring], false));
      const outside = changed.filter((i) => Math.abs(ringDistance(cam, i % PX_W, Math.floor(i / PX_W))) > REACH);
      const cx = changed.reduce((s, i) => s + (i % PX_W) + 0.5, 0) / changed.length / DPR;
      const cy = changed.reduce((s, i) => s + Math.floor(i / PX_W) + 0.5, 0) / changed.length / DPR;
      const at = frameOnScreen(SHEET, cam);
      console.log(`[host.dawn] at zoom ${cam.zoom}: ${changed.length} px, ${outside.length} outside; centre (${cx.toFixed(2)}, ${cy.toFixed(2)}) against the sheet's (${at.cx.toFixed(2)}, ${at.cy.toFixed(2)})`);
      expect(changed.length).toBeGreaterThan(1000);
      expect(outside).toEqual([]);
      expect(Math.abs(cx - at.cx)).toBeLessThan(1);
      expect(Math.abs(cy - at.cy)).toBeLessThan(1);
    }
    ring.dispose();
  }, 30_000);

  it("under a plate, the ring's `lit_gobo` read differs from fully lit where the gobo shades; with no plate it is fully lit", async () => {
    const grid = { ...DEFAULT_GRID, mat: { ...DEFAULT_MAT_CONFIG, gobo: { ...DEFAULT_MAT_CONFIG.gobo, space: "viewport" as const, blurTexels: 0 } } };
    const flat = await made({ colour: [1, 1, 1, 1], lit: false, draws: true });
    const lit = await made({ colour: [1, 1, 1, 1], lit: true, draws: true });
    expect(differ(await frame(CAM, [flat], false, grid), await frame(CAM, [lit], false, grid))).toEqual([]);
    // a plate with shadow edges across the view (viewport-gobo.dawn.test.ts's checker)
    const plate = new Uint8Array(512 * 512 * 4);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) plate.set([((x >> 4) + (y >> 4)) % 2 ? 210 : 35, 96, 128, 64], (y * 512 + x) * 4);
    desk.mat.setPlate("c", plate);
    desk.mat.setPlate("b", plate);
    const shaded = differ(await frame(CAM, [flat], false, grid), await frame(CAM, [lit], false, grid));
    console.log(`[host.dawn] under the plate: ${shaded.length} of the ring's px read the dapple`);
    expect(shaded.length).toBeGreaterThan(200);
    flat.dispose();
    lit.dispose();
  }, 30_000);
});
