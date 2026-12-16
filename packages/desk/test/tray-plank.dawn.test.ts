// @vitest-environment node
// THE PLANK ON DAWN (petition I66 — `pnpm dawn`, never CI's `test`): a wood board's header laid as a plank over it, drawn by the veil's
// own pipeline on a real device — Dawn in Node, the `webgpu` package — and read back:
//  1. opaque from under the board's top edge to its line, and under the line its SHADOW alone, black at `plankShadow` (its CPU twin),
//     gone `PLANK.shadow.reach` under it — at dpr 1 and 2; the host's foot keeps its own fade under it;
//  2. STILL: the plank's pixels are the same at any scroll of the board under it, byte for byte;
//  3. NO SEAM AT REST: unscrolled, nothing under the plank's line, and the plank's pixels are the board's own, byte for byte;
//  4. without the plank the teak's veil is the walnut's ramp, as ever (`contentShown`).
// Run with pnpm --filter @ice/desk dawn test/tray-plank.dawn.test.ts.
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
import { contentShown, DRAWER, drawerRect, PLANK, plankShadow, WOOD_DRAWER } from "../src/tray/drawer";
import { TrayPass } from "../src/tray/pass";
import { trayShaders } from "../src/tray/shaders";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#3080ff" } };
const DAY = themeFrom("light", PALETTE);
const VW = 640;
const VH = 480;

let device: GPUDevice;
let mat: CuttingMat;
let tray: TrayPass;

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "tray plank" })).device;
  mat = await CuttingMat.create(device, "rgba8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
  tray = await TrayPass.create(device, "rgba8unorm", trayShaders(shaderText, { walnut: true }), mat);
});

afterAll(() => { tray?.dispose(); mat?.dispose(); device?.destroy(); });

/** The board alone (no veil), over a clear target, read back: `VW × VH` CSS px at `dpr`. */
async function board(dpr: number, scroll: number, tray0: Record<string, unknown>): Promise<Uint8Array> {
  const target = new Target(device, { format: "rgba8unorm", readable: true }, VW * dpr, VH * dpr);
  try {
    device.pushErrorScope("validation");
    tray.prepare({ camX: 0, camY: 0, zoom: 1, width: VW, height: VH, dpr }, DAY, DEFAULT_GRID, STILL_MAT_FRAME, { p: 1, scroll, ...tray0 } as Parameters<TrayPass["prepare"]>[4]);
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

/** The veil alone (the plank and its shadow, or the veil's ramp) over a clear target, read back: `VW × VH` CSS px at `dpr`. */
async function veil(dpr: number, scroll: number, tray0: Record<string, unknown>): Promise<Uint8Array> {
  const target = new Target(device, { format: "rgba8unorm", readable: true }, VW * dpr, VH * dpr);
  try {
    device.pushErrorScope("validation");
    tray.prepare({ camX: 0, camY: 0, zoom: 1, width: VW, height: VH, dpr }, DAY, DEFAULT_GRID, STILL_MAT_FRAME, { p: 1, scroll, ...tray0 } as Parameters<TrayPass["prepare"]>[4]);
    const encoder = device.createCommandEncoder();
    const pass = beginPass(encoder, target.view, [0, 0, 0, 0]);
    tray.drawVeil(pass);
    pass.end();
    device.queue.submit([encoder.finish()]);
    const px = await readback(device, target.texture, 4);
    expect(await device.popErrorScope()).toBeNull();
    return px;
  } finally { target.dispose(); }
}

describe("the plank on Dawn (petition I66)", () => {
  it.each([1, 2])("is opaque to its line and lays its shadow under it, held to its CPU twin, at dpr %s", async (dpr) => {
    const px = await veil(dpr, 37, { board: "teak", bleed: true, plank: true, foot: 4, footFade: 4 });
    const rect = drawerRect(VW, VH, 1, true);
    const line = rect.y + WOOD_DRAWER.edge + DRAWER.header;
    const x = Math.floor((VW * dpr) / 2);
    const alpha = (row: number): number => px[(row * VW * dpr + x) * 4 + 3] as number;
    // the plank: wholly opaque from under the board's top edge to a device px above its line
    for (let row = Math.ceil((rect.y + WOOD_DRAWER.edge + 1) * dpr); (row + 1) / dpr <= line - 1 / dpr; row++) expect(alpha(row), `row ${row}`).toBe(255);
    // its shadow: black at the CPU's alpha (the pixel's centre), from the line's next pixel to its reach
    for (let row = Math.ceil(line * dpr) + 1; row < Math.ceil((line + PLANK.shadow.reach + 2) * dpr); row++) {
      const d = (row + 0.5) / dpr - line;
      expect(Math.abs(alpha(row) - Math.round(plankShadow(d) * 255)), `row ${row}, ${d.toFixed(2)} under the line`).toBeLessThanOrEqual(1);
      const k = (row * VW * dpr + x) * 4;
      expect([px[k], px[k + 1], px[k + 2]], `row ${row}: black, premultiplied`).toEqual([0, 0, 0]);
    }
    // past its reach and above the foot: nothing
    for (let row = Math.ceil((line + PLANK.shadow.reach + 2) * dpr); (row + 0.5) / dpr < rect.y + rect.h - 4 - 4 - 1; row += 7) expect(alpha(row), `row ${row}`).toBe(0);
    // the foot keeps its own fade (I21): whole in the 4 px border, its 4 px ramp above
    for (let row = Math.ceil((rect.y + rect.h - 12) * dpr); row < VH * dpr; row++) {
      const y = (row + 0.5) / dpr;
      expect(Math.abs(alpha(row) - Math.round((1 - contentShown(rect, y, 4, 4, { edge: WOOD_DRAWER.edge }, true)) * 255)), `foot row ${row}`).toBeLessThanOrEqual(1);
    }
  });

  it("stands still while the board scrolls under it: its pixels are the same at any scroll, byte for byte", async () => {
    const rect = drawerRect(VW, VH, 1, true);
    const line = rect.y + WOOD_DRAWER.edge + DRAWER.header;
    for (const dpr of [1, 2]) {
      const a = await veil(dpr, 37, { board: "teak", bleed: true, plank: true });
      const b = await veil(dpr, 12_345.5, { board: "teak", bleed: true, plank: true });
      const rows = Math.floor(line * dpr) - 1;
      const start = Math.ceil(rect.y * dpr) * VW * dpr * 4;
      expect(Buffer.compare(Buffer.from(a.subarray(start, rows * VW * dpr * 4)), Buffer.from(b.subarray(start, rows * VW * dpr * 4))), `dpr ${dpr}`).toBe(0);
    }
  });

  it("shows no seam at rest: nothing under its line, and its pixels the board's own, byte for byte", async () => {
    const rect = drawerRect(VW, VH, 1, true);
    const line = rect.y + WOOD_DRAWER.edge + DRAWER.header;
    for (const dpr of [1, 2]) {
      const tray0 = { board: "teak", bleed: true, plank: true };
      const v = await veil(dpr, 0, tray0);
      const x = Math.floor((VW * dpr) / 2);
      for (let row = Math.ceil(line * dpr); row < Math.ceil((line + PLANK.shadow.reach + 2) * dpr); row++) expect(v[(row * VW * dpr + x) * 4 + 3], `row ${row}`).toBe(0);
      const b = await board(dpr, 0, tray0);
      const start = Math.ceil((rect.y + 1) * dpr) * VW * dpr * 4;
      const end = (Math.floor(line * dpr) - 1) * VW * dpr * 4;
      expect(Buffer.compare(Buffer.from(v.subarray(start, end)), Buffer.from(b.subarray(start, end))), `dpr ${dpr}`).toBe(0);
    }
  });

  it("without the plank the teak's veil is the ramp it always was", async () => {
    const px = await veil(1, 37, { board: "teak", bleed: true });
    const rect = drawerRect(VW, VH, 1, true);
    const x = Math.floor(VW / 2);
    for (let row = Math.ceil(rect.y + WOOD_DRAWER.edge + 1); row < rect.y + WOOD_DRAWER.edge + DRAWER.header + DRAWER.fade + 4; row++) {
      const want = Math.round((1 - contentShown(rect, row + 0.5, 0, DRAWER.fade, { edge: WOOD_DRAWER.edge })) * 255);
      expect(Math.abs((px[(row * VW + x) * 4 + 3] as number) - want), `row ${row}`).toBeLessThanOrEqual(1);
    }
  });
});
