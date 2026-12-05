// @vitest-environment node
// THE WALNUT BOARD ON DAWN (petition I64, slice I64-a — `pnpm dawn`, never CI's `test`): the walnut's own program (shaders/tray/
// wood.wgsl, wood-pass.wgsl) drawn on a real device — Dawn in Node, the `webgpu` package — and read back, held to its CPU twin
// (src/tray/wood.ts) and to itself:
//  1. by day the face is the wood's own bytes — the twin's colour at every pixel clear of a hole's chamfer and of the edge, at dpr 1
//     and 2 (a flat lit face is drawn at its bytes: the paper's law) — and inside a drilled hole, the twin's wood × its floor's shade;
//  2. the drill's law on the pixels: no hole in the two rows under the header, none within half a pitch of a side;
//  3. by night the face is the desk's night chain of the twin's wood (the rods' snow aside);
//  4. EXACT AT ANY SCROLL: 998,400 rows down — a whole tile of every band of the wood — the face's pixels are the top's, byte for byte.
// Run with pnpm --filter @ice/desk dawn test/tray-wood.dawn.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { create, globals } from "webgpu";
import { acquire } from "../src/engine/device";
import { beginPass, readback, Target } from "../src/engine/target";
import * as desk from "../src/index";
import { DEFAULT_GRID } from "../src/mat/grid";
import { STILL_MAT_FRAME } from "../src/mat/layout";
import { CuttingMat } from "../src/mat/mat-pass";
import { linear, nightAppearance } from "../src/mat/night";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { shaderText } from "../src/shaders";
import { type GroundTheme, type Palette, themeFrom } from "../src/theme";
import { DRAWER, drawerRect } from "../src/tray/drawer";
import { carry, pointAt } from "../src/tray/lattice";
import { hashTexels, TrayPass } from "../src/tray/pass";
import { trayShaders } from "../src/tray/shaders";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#3080ff" } };
const DAY = themeFrom("light", PALETTE);
const NIGHT = themeFrom("dark", PALETTE);
const P = DRAWER.pitch;
/** 680 × 480: the board floats 640 wide (16 pitches), so a hole's column falls on each side — and is not drilled there. */
const VW = 680;
const VH = 480;
/** The walnut's CPU half, from the barrel. */
const W = desk as unknown as Record<string, (...a: never[]) => unknown> & typeof desk;
type RGB = readonly [number, number, number];
const woodAt = (x: number, R: number, fy: number, fpx: number): RGB => (W.woodAt as unknown as (t: Uint8Array, x: number, R: number, fy: number, fpx: number) => RGB)(TEXELS, x, R, fy, fpx);
const holeOf = (x: number, R: number, fy: number) => (W.woodHole as unknown as (x: number, R: number, fy: number, p: number) => { col: number; row: number; dx: number; dy: number })(x, R, fy, P);
const TEXELS = hashTexels();
/** A hole's reach from its centre: the drill's radius, its chamfer. */
const REACH = 3.8 + 1.4;

let device: GPUDevice;
let mat: CuttingMat;
let tray: TrayPass;

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "tray walnut" })).device;
  mat = await CuttingMat.create(device, "rgba8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
  tray = await TrayPass.create(device, "rgba8unorm", trayShaders(shaderText, { walnut: true }), mat);
});

afterAll(() => { tray?.dispose(); mat?.dispose(); device?.destroy(); });

/** The walnut board alone (no veil, no specimens) at a scroll, read back: `VW × VH` CSS px at `dpr`, rows tight. */
async function draw(dpr: number, scroll: number, theme: GroundTheme = DAY): Promise<Uint8Array> {
  const target = new Target(device, { format: "rgba8unorm", readable: true }, VW * dpr, VH * dpr);
  try {
    device.pushErrorScope("validation");
    tray.prepare({ camX: 0, camY: 0, zoom: 1, width: VW, height: VH, dpr }, theme, DEFAULT_GRID, STILL_MAT_FRAME, { p: 1, scroll, board: "walnut" } as Parameters<TrayPass["prepare"]>[4]);
    const encoder = device.createCommandEncoder();
    const pass = beginPass(encoder, target.view, [0, 0, 0, 0]);
    tray.draw(pass);
    pass.end();
    device.queue.submit([encoder.finish()]);
    const px = await readback(device, target.texture, 4);
    expect(await device.popErrorScope()).toBeNull();
    return px;
  } finally { target.dispose(); }
}

/** Every face pixel `step` device px apart, clear of the edge: its device px, its board point (x from the centre line, the carry). */
function* face(dpr: number, scroll: number, step: number, below = 6): Generator<{ o: number; x: number; R: number; fy: number }> {
  const rect = drawerRect(VW, VH, 1);
  const c = carry(scroll, P);
  const cx = rect.x + rect.w / 2;
  for (let row = Math.ceil((rect.y + below) * dpr); row < VH * dpr; row += step) {
    const y = (row + 0.5) / dpr;
    const pt = pointAt(0, y - rect.y, P, c);
    for (let col = Math.ceil((rect.x + 6) * dpr); col < (rect.x + rect.w - 6) * dpr; col += step) {
      yield { o: (row * VW * dpr + col) * 4, x: (col + 0.5) / dpr - cx, R: pt.R, fy: pt.fy };
    }
  }
}

describe("the walnut board on Dawn (petition I64)", () => {
  it.each([1, 2])("by day its face is the wood's own bytes — the CPU twin's at every pixel clear of a chamfer and the edge — at dpr %s", async (dpr) => {
    expect(W.woodAt).toBeTypeOf("function");
    const px = await draw(dpr, 37.5);
    expect(tray.laid).toMatchObject({ board: "walnut" });
    let worst = 0;
    let n = 0;
    let holes = 0;
    for (const p of face(dpr, 37.5, 2)) {
      const h = holeOf(p.x, p.R, p.fy);
      const r = Math.hypot(h.dx, h.dy);
      const drilled = (W.woodDrilled as unknown as (h: { col: number; row: number }, w: number, p: number) => boolean)(h, drawerRect(VW, VH, 1).w, P);
      if (drilled && r < REACH + 2 / dpr && r > 3.8 - 1 / dpr) continue;   // the chamfer: its ring of light is the HSB chain's, not the twin's
      const wood = woodAt(p.x, p.R, p.fy, 1 / dpr);
      const shade = drilled && r <= 3.8 - 1 / dpr ? (W.woodHoleShade as unknown as (dx: number, dy: number, fpx: number) => number)(h.dx, h.dy, 1 / dpr) : 1;
      if (shade < 1) holes += 1;
      for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs((px[p.o + i] as number) - Math.round((wood[i] as number) * shade * 255)));
      n += 1;
    }
    expect(n).toBeGreaterThan(5000);
    expect(holes).toBeGreaterThan(50);
    expect(worst).toBeLessThanOrEqual(2);
  });

  it("drills no hole in the two rows under the header, nor within half a pitch of a side: there the face is the plain wood", async () => {
    expect(W.woodAt).toBeTypeOf("function");
    const dpr = 2;
    const px = await draw(dpr, 0);
    const rect = drawerRect(VW, VH, 1);
    const cx = rect.x + rect.w / 2;
    const at = (x: number, y: number): number => (Math.floor(y * dpr) * VW * dpr + Math.floor(x * dpr)) * 4;
    const plain = (sx: number, sy: number): number => {
      const pt = pointAt(0, Math.floor(sy * dpr) / dpr + 0.5 / dpr - rect.y, P, carry(0, P));
      const w = woodAt(Math.floor(sx * dpr) / dpr + 0.5 / dpr - cx, pt.R, pt.fy, 1 / dpr);
      const o = at(sx, sy);
      return Math.max(...[0, 1, 2].map((i) => Math.abs((px[o + i] as number) - Math.round((w[i] as number) * 255))));
    };
    // the would-be centres of rows 0 and 1 (20 and 60 under the board's top): plain wood
    for (const row of [0, 1]) for (const col of [-3, 0, 4]) expect(plain(cx + col * P, rect.y + (row + 0.5) * P)).toBeLessThanOrEqual(2);
    // row 2's centre (100): a hole — its floor far darker than the wood
    const o = at(cx, rect.y + 2.5 * P);
    const pt = pointAt(0, 2.5 * P, P, carry(0, P));
    const w = woodAt(0.25, pt.R, pt.fy, 1 / dpr);
    expect((px[o] as number) / 255).toBeLessThan((w[0] as number) * 0.6);
    // the sides: the board floats 640 wide — the columns at ±280 drilled, those on the sides themselves (±320) not: 4 px inside a side,
    // where such a hole's chamfer would lie, the plain wood
    expect(rect.w).toBe(640);
    for (const s of [-1, 1]) {
      const o7 = at(cx + s * 7 * P, rect.y + 3.5 * P);
      const w7 = woodAt(s * 7 * P + 0.25, 3, 0.5 + 0.25 / P, 1 / dpr);
      expect((px[o7] as number) / 255).toBeLessThan((w7[0] as number) * 0.6);
      expect(plain(cx + s * (8 * P - 4), rect.y + 3.5 * P)).toBeLessThanOrEqual(2);
    }
  });

  it("by night its face is the desk's night chain of the wood — moonlit with the mat (the rods' snow aside)", async () => {
    expect(W.woodAt).toBeTypeOf("function");
    const px = await draw(1, 37.5, NIGHT);
    const snow = NIGHT.matLight.snow;
    let worst = 0;
    let n = 0;
    for (const p of face(1, 37.5, 3)) {
      const h = holeOf(p.x, p.R, p.fy);
      if (Math.hypot(h.dx, h.dy) < REACH + 2) continue;
      const want = nightAppearance(NIGHT.matLight, linear(woodAt(p.x, p.R, p.fy, 1) as [number, number, number]), 1);
      for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs((px[p.o + i] as number) / 255 - (want[i] as number)));
      n += 1;
    }
    expect(n).toBeGreaterThan(2000);
    expect(worst).toBeLessThanOrEqual(snow / 2 + 2 / 255);
  });

  it("is exact at any scroll: 998,400 rows down — a whole tile of every band of the wood — its face is the top's, byte for byte", async () => {
    expect(W.woodAt).toBeTypeOf("function");
    const dpr = 2;
    const top = await draw(dpr, 10);
    expect(tray.laid).toMatchObject({ board: "walnut" });
    const deep = await draw(dpr, 10 + 998_400 * P);
    expect(tray.laid?.rowBase).toBe(998_400);
    // below the rows the top leaves undrilled (its first drilled row's reach): every row of the face
    const rect = drawerRect(VW, VH, 1);
    const from = Math.ceil((rect.y + DRAWER.header + DRAWER.fade + P) * dpr) * VW * dpr * 4;
    let differ = 0;
    for (let i = from; i < top.length; i++) if (top[i] !== deep[i]) differ += 1;
    expect(top.length - from).toBeGreaterThan(VW * dpr * 4 * 100);
    expect(differ).toBe(0);
  });
});
