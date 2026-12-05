// @vitest-environment node
// EDGE TO EDGE ON DAWN (petition I64, slice I64-b — `pnpm dawn`, never CI's `test`): the walnut board drawn the view's whole width on a
// real device (Dawn in Node, the `webgpu` package) and read back, held to its CPU twin (src/tray/wood.ts):
//  1. its holes run off both sides evenly — the grid centred on the view's centre line, every column drilled where it falls, the two
//     at the view's sides cut by them alike; each hole's floor the twin's;
//  2. no corner: square at the top, the plain wood runs to the view's top-left.
// Run with pnpm --filter @ice/desk dawn test/tray-bleed.dawn.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { create, globals } from "webgpu";
import { acquire } from "../src/engine/device";
import { beginPass, readback, Target } from "../src/engine/target";
import { DEFAULT_GRID } from "../src/mat/grid";
import { STILL_MAT_FRAME } from "../src/mat/layout";
import { CuttingMat } from "../src/mat/mat-pass";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { shaderText } from "../src/shaders";
import { type Palette, themeFrom } from "../src/theme";
import { DRAWER, drawerRect } from "../src/tray/drawer";
import { carry, pointAt } from "../src/tray/lattice";
import { hashTexels, TrayPass } from "../src/tray/pass";
import { trayShaders } from "../src/tray/shaders";
import { woodAt, woodHole, woodHoleShade } from "../src/tray/wood";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#3080ff" } };
const DAY = themeFrom("light", PALETTE);
const P = DRAWER.pitch;
/** 648 × 480: the view's centre line at 324, so the hole columns fall at 4, 44, … 644 — the two outermost cut by the view's sides. */
const VW = 648;
const VH = 480;
const TEXELS = hashTexels();

let device: GPUDevice;
let mat: CuttingMat;
let tray: TrayPass;

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "tray walnut edge to edge" })).device;
  mat = await CuttingMat.create(device, "rgba8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
  tray = await TrayPass.create(device, "rgba8unorm", trayShaders(shaderText, { walnut: true }), mat);
});

afterAll(() => { tray?.dispose(); mat?.dispose(); device?.destroy(); });

/** The walnut board edge to edge alone at a scroll, read back: `VW × VH` CSS px at `dpr`, rows tight. */
async function draw(dpr: number, scroll: number): Promise<Uint8Array> {
  const target = new Target(device, { format: "rgba8unorm", readable: true }, VW * dpr, VH * dpr);
  try {
    device.pushErrorScope("validation");
    tray.prepare({ camX: 0, camY: 0, zoom: 1, width: VW, height: VH, dpr }, DAY, DEFAULT_GRID, STILL_MAT_FRAME, { p: 1, scroll, board: "walnut", bleed: true } as Parameters<TrayPass["prepare"]>[4]);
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

describe("the walnut board edge to edge on Dawn (petition I64-b)", () => {
  it("runs its holes off both sides evenly: every column drilled where it falls, the two at the view's sides alike, each floor the twin's", async () => {
    const dpr = 2;
    const px = await draw(dpr, 0);
    const open = drawerRect(VW, VH, 1);
    const cx = VW / 2;
    // the device px nearest a CSS point, and the twin's colour there (the wood × a drilled hole's floor)
    const at = (x: number, y: number) => {
      const col = Math.floor(x * dpr);
      const row = Math.floor(y * dpr);
      const sx = (col + 0.5) / dpr;
      const pt = pointAt(0, (row + 0.5) / dpr - open.y, P, carry(0, P));
      const wood = woodAt(TEXELS, sx - cx, pt.R, pt.fy, 1 / dpr);
      const h = woodHole(sx - cx, pt.R, pt.fy, P);
      const shade = woodHoleShade(h.dx, h.dy, 1 / dpr);
      const o = (row * VW * dpr + col) * 4;
      return Math.max(...[0, 1, 2].map((i) => Math.abs((px[o + i] as number) - Math.round((wood[i] as number) * shade * 255))));
    };
    const y = open.y + 3.5 * P;   // a drilled row's centres
    const columns: number[] = [];
    for (let k = -8; k <= 8; k++) columns.push(cx + k * P);
    expect(columns[0]).toBe(4);
    expect(columns.at(-1)).toBe(644);
    for (const x of columns) expect(at(x, y), `the hole at ${x}`).toBeLessThanOrEqual(2);
    // the two cut by the view's sides: their floors just inside the board's eased edge (2 px), one each side
    expect(at(2.75, y)).toBeLessThanOrEqual(2);
    expect(at(VW - 2.75, y)).toBeLessThanOrEqual(2);
  });

  it("has no corner: square at the top, the plain wood runs to the view's top-left and top-right", async () => {
    const dpr = 2;
    const px = await draw(dpr, 0);
    const open = drawerRect(VW, VH, 1);
    for (const x of [3.25, VW - 3.25]) {
      const col = Math.floor(x * dpr);
      const row = Math.floor((open.y + 3.25) * dpr);
      const pt = pointAt(0, (row + 0.5) / dpr - open.y, P, carry(0, P));
      const wood = woodAt(TEXELS, (col + 0.5) / dpr - VW / 2, pt.R, pt.fy, 1 / dpr);
      const o = (row * VW * dpr + col) * 4;
      expect(px[o + 3]).toBe(255);
      for (let i = 0; i < 3; i++) expect(Math.abs((px[o + i] as number) - Math.round((wood[i] as number) * 255))).toBeLessThanOrEqual(2);
    }
  });
});
