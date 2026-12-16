// @vitest-environment node
// THE TEAK ON DAWN (petition I66 — `pnpm dawn`, never CI's `test`): the teak drawn by the wood's own program (shaders/tray/wood.wgsl,
// wood_albedo's second arm: a grain of its own) on a real device — Dawn in Node, the `webgpu` package — and read back, held to its CPU
// twin (src/tray/wood.ts `woodAt` with `TEAK_LOOK`) and to itself:
//  1. by day the face is the teak's own bytes — the twin's colour at every pixel clear of a hole and of the edge, at dpr 1 and 2;
//  2. by night the face is the desk's night chain of the twin's teak (the rods' snow aside);
//  3. EXACT AT ANY SCROLL: 115,200 rows down — a whole tile of every band of the teak — the face's pixels are the top's, byte for byte.
// Run with pnpm --filter @ice/desk dawn test/tray-teak.dawn.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { create, globals } from "webgpu";
import { acquire } from "../src/engine/device";
import { beginPass, readback, Target } from "../src/engine/target";
import { DEFAULT_GRID } from "../src/mat/grid";
import { STILL_MAT_FRAME } from "../src/mat/layout";
import { CuttingMat } from "../src/mat/mat-pass";
import { linear, nightAppearance } from "../src/mat/night";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { shaderText } from "../src/shaders";
import { type GroundTheme, type Palette, themeFrom } from "../src/theme";
import { DRAWER, drawerRect } from "../src/tray/drawer";
import { carry, DRILL, pointAt } from "../src/tray/lattice";
import { hashTexels, TrayPass } from "../src/tray/pass";
import { trayShaders } from "../src/tray/shaders";
import { TEAK_LOOK, woodAt, woodHole } from "../src/tray/wood";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#3080ff" } };
const DAY = themeFrom("light", PALETTE);
const NIGHT = themeFrom("dark", PALETTE);
const P = DRAWER.pitch;
const VW = 680;
const VH = 480;
const TEXELS = hashTexels();
/** A hole's reach from its centre: the drill's radius, its chamfer. */
const REACH = DRILL.radius + DRILL.chamfer;

let device: GPUDevice;
let mat: CuttingMat;
let tray: TrayPass;

beforeAll(async () => {
  Object.assign(globalThis, globals);
  device = (await acquire({ gpu: create([]), label: "tray teak" })).device;
  mat = await CuttingMat.create(device, "rgba8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
  tray = await TrayPass.create(device, "rgba8unorm", trayShaders(shaderText, { walnut: true }), mat);
});

afterAll(() => { tray?.dispose(); mat?.dispose(); device?.destroy(); });

/** The teak alone (no veil, no specimens) at a scroll, read back: `VW × VH` CSS px at `dpr`, rows tight. */
async function draw(dpr: number, scroll: number, theme: GroundTheme = DAY): Promise<Uint8Array> {
  const target = new Target(device, { format: "rgba8unorm", readable: true }, VW * dpr, VH * dpr);
  try {
    device.pushErrorScope("validation");
    tray.prepare({ camX: 0, camY: 0, zoom: 1, width: VW, height: VH, dpr }, theme, DEFAULT_GRID, STILL_MAT_FRAME, { p: 1, scroll, board: "teak" } as Parameters<TrayPass["prepare"]>[4]);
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

/** Every face pixel `step` device px apart, clear of the edge and of every hole's reach: its device px, its board point. */
function* face(dpr: number, scroll: number, step: number): Generator<{ o: number; x: number; R: number; fy: number }> {
  const rect = drawerRect(VW, VH, 1);
  const c = carry(scroll, P);
  const cx = rect.x + rect.w / 2;
  for (let row = Math.ceil((rect.y + 6) * dpr); row < VH * dpr; row += step) {
    const y = (row + 0.5) / dpr;
    const pt = pointAt(0, y - rect.y, P, c);
    for (let col = Math.ceil((rect.x + 6) * dpr); col < (rect.x + rect.w - 6) * dpr; col += step) {
      const x = (col + 0.5) / dpr - cx;
      const h = woodHole(x, pt.R, pt.fy, P);
      if (Math.hypot(h.dx, h.dy) < REACH + 2 / dpr) continue;
      yield { o: (row * VW * dpr + col) * 4, x, R: pt.R, fy: pt.fy };
    }
  }
}

describe("the teak on Dawn (petition I66)", () => {
  it.each([1, 2])("by day its face is the teak's own bytes — the CPU twin's at every pixel clear of a hole and the edge — at dpr %s", async (dpr) => {
    const px = await draw(dpr, 37.5);
    expect(tray.laid).toMatchObject({ board: "teak" });
    let worst = 0;
    let n = 0;
    let lines = 0;
    for (const p of face(dpr, 37.5, 2)) {
      const wood = woodAt(TEXELS, p.x, p.R, p.fy, 1 / dpr, TEAK_LOOK);
      for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs((px[p.o + i] as number) - Math.round((wood[i] as number) * 255)));
      // a pixel on a line or a fibre: darker than the earlywood
      if ((wood[1] as number) < TEAK_LOOK.early[1] - 0.04) lines += 1;
      n += 1;
    }
    expect(n).toBeGreaterThan(5000);
    expect(lines).toBeGreaterThan(n * 0.03);
    expect(worst).toBeLessThanOrEqual(2);
  });

  it("by night its face is the desk's night chain of the teak — moonlit with the mat (the rods' snow aside)", async () => {
    const px = await draw(1, 37.5, NIGHT);
    const snow = NIGHT.matLight.snow;
    let worst = 0;
    let n = 0;
    for (const p of face(1, 37.5, 3)) {
      const want = nightAppearance(NIGHT.matLight, linear(woodAt(TEXELS, p.x, p.R, p.fy, 1, TEAK_LOOK) as unknown as [number, number, number]), 1);
      for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs((px[p.o + i] as number) / 255 - (want[i] as number)));
      n += 1;
    }
    expect(n).toBeGreaterThan(2000);
    expect(worst).toBeLessThanOrEqual(snow / 2 + 2 / 255);
  });

  it("is exact at any scroll: 115,200 rows down — a whole tile of every band of the teak — its face is the top's, byte for byte", async () => {
    // every band of n/d cells a pitch tiles every d·256/gcd(n, 256) rows; the teak's (its drift 1/10 and 12/25, the rings' noise 46/45,
    // its rings 40/9, its streaks 10, the tone 7/50, its pores 40): 2560, 1600, 5760, 288, 128, 12,800 and 32 rows, all of which divide 115,200
    const B = TEAK_LOOK.bands;
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    for (const b of Object.values(B)) expect(115_200 % ((b.d * 256) / gcd(b.n, 256))).toBe(0);
    const dpr = 2;
    const top = await draw(dpr, 10);
    expect(tray.laid).toMatchObject({ board: "teak" });
    const deep = await draw(dpr, 10 + 115_200 * P);
    expect(tray.laid?.rowBase).toBe(115_200);
    const rect = drawerRect(VW, VH, 1);
    const from = Math.ceil((rect.y + DRAWER.header + DRAWER.fade + P) * dpr) * VW * dpr * 4;
    let differ = 0;
    for (let i = from; i < top.length; i++) if (top[i] !== deep[i]) differ += 1;
    expect(top.length - from).toBeGreaterThan(VW * dpr * 4 * 100);
    expect(differ).toBe(0);
  });
});
