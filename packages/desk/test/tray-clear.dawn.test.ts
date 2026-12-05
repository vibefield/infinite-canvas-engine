// @vitest-environment node
// THE HOST'S CLEAR RECTS ON DAWN (petition I64, slice I64-f — `pnpm dawn`, never CI's `test`): the walnut board drawn as the ground draws
// it on a real device — Dawn in Node, the `webgpu` package — with a host's clear rect over a hole, read back and held to the CPU twin
// (src/tray/wood.ts): the hole under the rect is plain wood, and the holes beyond it — past the rect grown by the hole's reach and 2 px
// of air (7.2) — are drilled. Run with pnpm --filter @ice/desk dawn test/tray-clear.dawn.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { create, globals } from "webgpu";
import { acquire } from "../src/engine/device";
import { beginPass, readback, Target } from "../src/engine/target";
import { drawTray } from "../src/ground";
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
/** 680 × 480: the board floats 640 wide at x 20, its top at 260; the holes' columns at 340 ± 40k, a drilled row's centres at 400. */
const VW = 680;
const VH = 480;
const DPR = 2;
const TEXELS = hashTexels();
type RGB = readonly [number, number, number];
const OPEN = drawerRect(VW, VH, 1);
/** A host's words over the hole at (340, 400): 320 … 360 across, 390 … 410 down on screen — from the drawer's top-left. */
const WORDS = { x0: 320 - OPEN.x, y0: 390 - OPEN.y, x1: 360 - OPEN.x, y1: 410 - OPEN.y };

let device: GPUDevice;
let mat: CuttingMat;
let tray: TrayPass;

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "tray walnut clear" })).device;
  mat = await CuttingMat.create(device, "rgba8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
  tray = await TrayPass.create(device, "rgba8unorm", trayShaders(shaderText, { walnut: true }), mat);
});

afterAll(() => { tray?.dispose(); mat?.dispose(); device?.destroy(); });

/** The walnut board with the host's rect cleared, as the ground draws it, read back. */
async function draw(): Promise<Uint8Array> {
  const target = new Target(device, { format: "rgba8unorm", readable: true }, VW * DPR, VH * DPR);
  try {
    device.pushErrorScope("validation");
    tray.prepare({ camX: 0, camY: 0, zoom: 1, width: VW, height: VH, dpr: DPR }, DAY, DEFAULT_GRID, STILL_MAT_FRAME, { p: 1, scroll: 0, board: "walnut", clear: [WORDS] } as Parameters<TrayPass["prepare"]>[4]);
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

/** The device px at CSS (x, y): its offset in the read-back, the twin's wood at its centre and the nearest hole's offset from it. */
function at(x: number, y: number): { o: number; wood: RGB; hole: { dx: number; dy: number } } {
  const col = Math.floor(x * DPR);
  const row = Math.floor(y * DPR);
  const sx = (col + 0.5) / DPR - (OPEN.x + OPEN.w / 2);
  const pt = pointAt(0, (row + 0.5) / DPR - OPEN.y, P, carry(0, P));
  const h = woodHole(sx, pt.R, pt.fy, P);
  return { o: (row * VW * DPR + col) * 4, wood: woodAt(TEXELS, sx, pt.R, pt.fy, 1 / DPR) as RGB, hole: { dx: h.dx, dy: h.dy } };
}
const off = (px: Uint8Array, o: number, want: RGB): number => Math.max(...[0, 1, 2].map((i) => Math.abs((px[o + i] as number) - Math.round((want[i] as number) * 255))));

describe("the host's clear rects on Dawn (petition I64-f)", () => {
  it("drills no hole under a host's rect — the hole there plain wood — and drills those beyond it", async () => {
    const px = await draw();
    const under = at(340.25, 400.25);
    expect(woodHoleShade(under.hole.dx, under.hole.dy, 1 / DPR)).toBeLessThan(0.95);
    expect(off(px, under.o, under.wood), "the hole under the rect").toBeLessThanOrEqual(2);
    // beyond the rect grown (312.8 … 367.2 across, 382.8 … 417.2 down): their floors the twin's
    for (const [x, y] of [[300.25, 400.25], [380.25, 400.25], [340.25, 360.25], [340.25, 440.25]] as const) {
      const p = at(x, y);
      const shade = woodHoleShade(p.hole.dx, p.hole.dy, 1 / DPR);
      expect(shade).toBeLessThan(0.95);
      expect(off(px, p.o, p.wood.map((c) => c * shade) as unknown as RGB), `the hole at (${x}, ${y})`).toBeLessThanOrEqual(2);
    }
  });
});
