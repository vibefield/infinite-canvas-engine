// @vitest-environment node
// THE CARVED NAMES ON DAWN (petition I64, slice I64-c — `pnpm dawn`, never CI's `test`): the walnut board and its names drawn as the
// ground draws them (`drawTray`: the board, its names under the face, the veil) on a real device — Dawn in Node, the `webgpu` package —
// and read back, held to the CPU twin (src/tray/wood.ts, src/tray/names.ts). No DOM: the names are cut by the test's own raster, each
// letter a solid block (test/names-fixture.ts) — the atlas a host's canvas would hand the pass. A name sits on a hole's centre:
//  1. inside its letters the wood is cut and filled (the twin's carved colour), around them the wood untouched;
//  2. no hole is drilled within 7.2 px of its box — the hole under it plain wood — and the holes beyond it are drilled;
//  3. the cut's walls are lit by the board's lamp: the wall that faces it lighter than the letter's floor, the one turned away darker;
//  4. by night the names are moonlit with the wood: the desk's night chain of the carved colour, the rods' snow aside.
// Run with pnpm --filter @ice/desk dawn test/tray-names.dawn.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { create, globals } from "webgpu";
import { acquire } from "../src/engine/device";
import { beginPass, readback, Target } from "../src/engine/target";
import { drawTray } from "../src/ground";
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
import { TRAY_LOOK } from "../src/tray/look";
import { hashTexels, TrayPass } from "../src/tray/pass";
import { trayShaders } from "../src/tray/shaders";
import type { TraySpecimenFrame } from "../src/tray/specimens";
import { woodAt, woodHole, woodHoleShade } from "../src/tray/wood";
import { BLOCK, blockAtlas } from "./names-fixture";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#3080ff" } };
const DAY = themeFrom("light", PALETTE);
const NIGHT = themeFrom("dark", PALETTE);
const P = DRAWER.pitch;
/** 680 × 480: the board floats 640 wide at x 20, its top at 260; the holes' columns at 340 ± 40k, a drilled row's centres at 400. */
const VW = 680;
const VH = 480;
const DPR = 2;
const TEXELS = hashTexels();
/** The names' halves, from the barrel. */
const W = desk as unknown as Record<string, unknown>;
type RGB = readonly [number, number, number];
const carvedAt = (wood: RGB, cover: number): RGB => (W.carvedAt as (w: RGB, c: number) => RGB)(wood, cover);
/** "Note" under a specimen whose foot is at 381.5: its centre at (340, 400) — a hole's — its blocks 329 … 351 across, 396.5 … 403.5 down. */
const NOTE = { label: "Note", screen: { x0: 300, y0: 301.5, x1: 380, y1: 381.5 } } as unknown as TraySpecimenFrame;
const BLOCKS = [0, 1, 2, 3].map((k) => 329 + k * (BLOCK.w + BLOCK.gap));

let device: GPUDevice;
let mat: CuttingMat;
let tray: TrayPass;

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "tray walnut names" })).device;
  mat = await CuttingMat.create(device, "rgba8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
  tray = await TrayPass.create(device, "rgba8unorm", trayShaders(shaderText, { walnut: true }), mat);
});

afterAll(() => { tray?.dispose(); mat?.dispose(); device?.destroy(); });

/** The walnut board with "Note" cut in it, as the ground draws it (the board, the names under the face, the veil), read back. */
async function draw(theme: GroundTheme = DAY): Promise<Uint8Array> {
  const target = new Target(device, { format: "rgba8unorm", readable: true }, VW * DPR, VH * DPR);
  try {
    device.pushErrorScope("validation");
    tray.prepare({ camX: 0, camY: 0, zoom: 1, width: VW, height: VH, dpr: DPR }, theme, DEFAULT_GRID, STILL_MAT_FRAME, { p: 1, scroll: 0, board: "walnut", names: blockAtlas(["Note"], DPR), specimens: [NOTE] } as Parameters<TrayPass["prepare"]>[4]);
    const encoder = device.createCommandEncoder();
    const pass = beginPass(encoder, target.view, [0, 0, 0, 0]);
    drawTray(pass, { w: VW * DPR, h: VH * DPR }, DPR, tray, [], null);
    pass.end();
    device.queue.submit([encoder.finish()]);
    const px = await readback(device, target.texture, 4);
    expect(await device.popErrorScope()).toBeNull();
    return px;
  } finally { target.dispose(); }
}

/** The device px at CSS (x, y): its offset in the read-back, and the twin's wood at its centre (its board point under the scroll 0). */
function at(x: number, y: number): { o: number; wood: RGB; hole: { dx: number; dy: number } } {
  const col = Math.floor(x * DPR);
  const row = Math.floor(y * DPR);
  const open = drawerRect(VW, VH, 1);
  const sx = (col + 0.5) / DPR - (open.x + open.w / 2);
  const pt = pointAt(0, (row + 0.5) / DPR - open.y, P, carry(0, P));
  const h = woodHole(sx, pt.R, pt.fy, P);
  return { o: (row * VW * DPR + col) * 4, wood: woodAt(TEXELS, sx, pt.R, pt.fy, 1 / DPR) as RGB, hole: { dx: h.dx, dy: h.dy } };
}
const off = (px: Uint8Array, o: number, want: RGB): number => Math.max(...[0, 1, 2].map((i) => Math.abs((px[o + i] as number) - Math.round((want[i] as number) * 255))));
const lum = (px: Uint8Array, o: number): number => 0.2126 * (px[o] as number) + 0.7152 * (px[o + 1] as number) + 0.0722 * (px[o + 2] as number);

describe("the carved names on Dawn (petition I64-c)", () => {
  it("carves each name into the wood: inside its letters the twin's carved colour, around them the wood untouched", async () => {
    expect(W.carvedAt).toBeTypeOf("function");
    const px = await draw();
    let n = 0;
    // every letter's inside, a device px clear of its walls
    for (const x0 of BLOCKS) {
      for (let x = x0 + 1 / DPR; x < x0 + BLOCK.w - 1 / DPR; x += 1 / DPR) {
        for (let y = 396.5 + 1 / DPR; y < 403.5 - 1 / DPR; y += 1 / DPR) {
          const p = at(x + 0.01, y + 0.01);
          expect(off(px, p.o, carvedAt(p.wood, 1)), `inside a letter at (${x}, ${y})`).toBeLessThanOrEqual(2);
          n += 1;
        }
      }
    }
    expect(n).toBeGreaterThan(80);
    // around the name, past its walls: the wood
    for (const [x, y] of [[326.25, 400.25], [354.25, 400.25], [340.25, 394.25], [340.25, 406.25]] as const) {
      const p = at(x, y);
      expect(off(px, p.o, p.wood), `beside the name at (${x}, ${y})`).toBeLessThanOrEqual(2);
    }
  });

  it("keeps the holes off it — none within 7.2 px of its box, the hole under it plain wood — and drills those beyond", async () => {
    expect(W.carvedAt).toBeTypeOf("function");
    const px = await draw();
    // the hole at (340, 400), between the second and third letters: the plain wood where its floor would be
    const under = at(340.25, 400.25);
    expect(off(px, under.o, under.wood)).toBeLessThanOrEqual(2);
    // beyond the box (321.8 … 358.2 across, 386.8 … 413.2 down): their floors the twin's
    for (const [x, y] of [[300.25, 400.25], [380.25, 400.25], [340.25, 360.25], [340.25, 440.25]] as const) {
      const p = at(x, y);
      const shade = woodHoleShade(p.hole.dx, p.hole.dy, 1 / DPR);
      expect(shade).toBeLessThan(0.95);
      expect(off(px, p.o, p.wood.map((c) => c * shade) as unknown as RGB), `the hole at (${x}, ${y})`).toBeLessThanOrEqual(2);
    }
  });

  it("lights the cut's walls by the board's lamp: the wall that faces it lighter than the letter's floor, the one turned away darker", async () => {
    expect(W.carvedAt).toBeTypeOf("function");
    const px = await draw();
    const toward = Math.sign(TRAY_LOOK.lamp[0]);
    expect(toward).not.toBe(0);
    for (const x0 of BLOCKS) {
      const left = lum(px, at(x0 + 0.25, 400.25).o);
      const floor = lum(px, at(x0 + 2.25, 400.25).o);
      const right = lum(px, at(x0 + BLOCK.w - 0.25, 400.25).o);
      // the left wall faces +x (into the cut from its left edge), the right wall −x
      expect((left - floor) * toward, `the left wall of ${x0}`).toBeGreaterThan(2);
      expect((right - floor) * toward, `the right wall of ${x0}`).toBeLessThan(-2);
    }
  });

  it("is moonlit with the wood by night: the desk's night chain of the carved colour, the rods' snow aside", async () => {
    expect(W.carvedAt).toBeTypeOf("function");
    const px = await draw(NIGHT);
    let worst = 0;
    for (const x0 of BLOCKS) {
      for (const x of [x0 + 1.25, x0 + 2.25]) {
        for (const y of [398.25, 400.25, 402.25]) {
          const p = at(x, y);
          const want = nightAppearance(NIGHT.matLight, linear(carvedAt(p.wood, 1) as [number, number, number]), 1);
          for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs((px[p.o + i] as number) / 255 - (want[i] as number)));
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(NIGHT.matLight.snow / 2 + 2 / 255);
  });
});
