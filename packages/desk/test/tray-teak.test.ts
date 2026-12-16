// @vitest-environment node
// THE TEAK BOARD AND ITS PLANK (petition I66 — `deskLayer({ tray: { board: "teak", plank: true } })`): a second wood beside the walnut —
// light honey teak, its grain rough (each ring a line of its own), its holes' floors darker on the light wood, its names near white —
// drawn by the walnut's own program from its own block's bytes; and, on either wood, the header laid as a PLANK over the board, still while the board scrolls,
// whose lower edge casts its shadow on the board and on what hangs under it, where the veil faded the content into the board. Here,
// without a GPU:
//  1. the numbers: `TEAK`, `TEAK_LOOK`, `woodLook`, `TEAK_NAME_LOOK`, `nameLook`, `PLANK`, `plankShadow`; the teak's own grain (2026-12-16):
//     its bands and its lines, the walnut's wood as it was (its twin's colour pinned at six points), and the pattern studied off the
//     reference — no period across the grain, its lines broken along it — on the CPU twin;
//  2. which boards are wood (`woodBoard`), edge to edge (`bleeds`), planked (`planked`) and their shape (`shapeOf`) — the teak's the walnut's;
//  3. the CPU's content law (`contentShown`): under a plank the content is hidden to the line and whole under it — no fade;
//  4. the flux: the frame inputs name the teak and the plank;
//  5. the pass on the fake device: the wood's block carries the teak's look, its names' look, its floors and its grain (the walnut's
//     none), the plank's numbers, and the first drilled row the plank allows;
//  6. the mount: the teak is drawn by the wood's program, the anchor says it; a plank without a wood board, or one that is not a
//     boolean, is refused by its name before the page is touched; a board that is neither is refused naming all three.
import { createCanvasEngine } from "@ice/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Ground } from "../src/ground";
import { deskLayer } from "../src/host/layer";
import * as desk from "../src/index";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { shaderText } from "../src/shaders";
import { type Palette, TEAK, themeFrom, WALNUT } from "../src/theme";
import { contentShown, DRAWER, drawerRect, PLANK, planked, plankSeam, plankShadow, shapeOf, WOOD_DRAWER, woodBoard } from "../src/tray/drawer";
import { createTrayFlux } from "../src/tray/flux";
import { DRILL } from "../src/tray/lattice";
import { WoodUniforms } from "../src/tray/layout";
import { NAME_LOOK, nameLook, TEAK_NAME_LOOK } from "../src/tray/names";
import { trayShaders } from "../src/tray/shaders";
import { hashTexels } from "../src/tray/hash";
import { TEAK_LOOK, WALNUT_LOOK, woodAt, woodLook } from "../src/tray/wood";
import { fakeDevice, fakeSurface, installGpuFlags } from "./fake-gpu";
import { fakePage } from "./fake-page";
import { mountLayer } from "./layer-mount";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } };
const DAY = themeFrom("light", PALETTE);
const f32At = (bytes: Uint8Array, byte: number, k = 0): number => new DataView(bytes.buffer, bytes.byteOffset).getFloat32(byte + 4 * k, true);
const byte = (css: string, i: number): number => Number.parseInt(css.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;

describe("the teak and the plank: their numbers (petition I66)", () => {
  it("is light honey teak: its bytes, a fine rough grain, broad tone, darker floors, its names near white and cut shallower", () => {
    expect([TEAK.early.css, TEAK.late.css, TEAK.pore.css, TEAK.ink.css]).toEqual(["#cd864a", "#a65f2b", "#7a4521", "#fdf8ee"]);
    expect({ share: TEAK.share, pores: TEAK.pores, ring: TEAK.ring, warp: TEAK.warp, tone: TEAK.tone, streak: TEAK.streak }).toEqual({ share: 0.9, pores: 0.3, ring: 9, warp: 3.4, tone: 0.1, streak: 0.09 });
    // finer rings than the walnut's, wandering further
    expect(TEAK.ring).toBeLessThan(WALNUT.ring);
    expect(TEAK.warp).toBeGreaterThan(WALNUT.warp);
    expect({ cover: TEAK.cover, cut: TEAK.cut, relief: TEAK.relief }).toEqual({ cover: 0.96, cut: 0.12, relief: 0.6 });
    expect([TEAK.floor, TEAK.wall]).toEqual([[0.2, 0.34], [0.72, 0.92]]);
    expect(TEAK.floor[1]).toBeLessThan(DRILL.floor[1]);
  });

  it("is read by the walnut's law: its look parsed, its bands on the drawer's pitch; a wood's look and names' look by its name", () => {
    expect(TEAK_LOOK.early.map((c) => Math.round(c * 255))).toEqual([0xcd, 0x86, 0x4a]);
    expect(TEAK_LOOK.late[0]).toBeCloseTo(byte(TEAK.late.css, 0), 9);
    expect(TEAK_LOOK.bands.rings).toEqual(desk.woodBands(TEAK.ring, DRAWER.pitch).rings);
    expect(TEAK_LOOK.bands).toEqual(desk.woodBands(TEAK.ring, DRAWER.pitch, TEAK.grain));
    expect([TEAK_LOOK.floor, TEAK_LOOK.wall]).toEqual([TEAK.floor, TEAK.wall]);
    expect([WALNUT_LOOK.floor, WALNUT_LOOK.wall]).toEqual([DRILL.floor, DRILL.wall]);
    expect([woodLook("teak"), woodLook("walnut")]).toEqual([TEAK_LOOK, WALNUT_LOOK]);
    expect(TEAK_NAME_LOOK).toEqual({ ink: TEAK_LOOK.early.length === 3 ? [byte(TEAK.ink.css, 0), byte(TEAK.ink.css, 1), byte(TEAK.ink.css, 2)] : [], cover: 0.96, cut: 0.12, relief: 0.6 });
    expect([nameLook("teak"), nameLook("walnut")]).toEqual([TEAK_NAME_LOOK, NAME_LOOK]);
  });

  it("shows no seam at rest and brings it in over the first 12 px of scroll", () => {
    expect(PLANK.reveal).toBe(12);
    expect([plankSeam(-30), plankSeam(0), plankSeam(12), plankSeam(1e6)]).toEqual([0, 0, 1, 1]);
    expect(plankSeam(6)).toBeCloseTo(0.5, 9);
    expect(plankShadow(0, 0)).toBe(0);
    expect(plankShadow(0, plankSeam(6))).toBeCloseTo(0.5 * plankShadow(0), 9);
  });

  it("lays the plank's shadow black at 0.25 at its line, with a contact line 0.12 more, gone 11 under it — read off the petition's reference", () => {
    expect(PLANK).toEqual({ reveal: 12, edge: 1.5, shadow: { alpha: 0.25, reach: 11, contact: 0.12, contactReach: 1.5 } });
    expect(plankShadow(-0.5)).toBe(0);
    expect(plankShadow(0)).toBeCloseTo(0.37, 9);
    expect(plankShadow(1.5)).toBeCloseTo(0.25 * (1 - (3 * (1.5 / 11) ** 2 - 2 * (1.5 / 11) ** 3)), 9);
    expect(plankShadow(11)).toBe(0);
    for (let d = 0; d < 11; d += 0.5) expect(plankShadow(d + 0.5)).toBeLessThan(plankShadow(d));
  });
});

describe("the teak's own grain (petition I66, 2026-12-16)", () => {
  it("draws its rings as lines of its own, rougher than the walnut's; the walnut has none", () => {
    expect(TEAK.grain).toEqual({
      drift: [0.0007, 1, 400], drift3: [0.0028, 3, 250], streak: [0.008, 1, 4], pores: [0.08, 1, 1], poreFrom: 0.72, poreTo: 0.95,
      jitter: 0.6, half: 0.65, soft: 0.5, floor: 0.2, span: 0.8, curve: 1, breaks: 0.6, breakAcross: 0.01,
    });
    expect([TEAK_LOOK.grain, WALNUT_LOOK.grain]).toEqual([TEAK.grain, null]);
    // a line has a width — the program's mark of a grain of its own (wood.wgsl: `w.grain.y > 0`)
    expect(TEAK.grain.half).toBeGreaterThan(0);
    // a line's reach (its half, soft edge and half a device px at dpr 1) stays inside its ring wherever its jitter puts it
    expect(0.5 * TEAK.grain.jitter * TEAK.ring + TEAK.grain.half + TEAK.grain.soft + 0.5).toBeLessThan(0.5 * TEAK.ring);
  });

  it("names its own drift, streaks and pores; its rings, their noise and its tone are on the walnut's law", () => {
    const P = DRAWER.pitch;
    const walnutLaw = desk.woodBands(TEAK.ring, P);
    const own = TEAK_LOOK.bands;
    expect([own.ringNoise, own.rings, own.tone]).toEqual([walnutLaw.ringNoise, walnutLaw.rings, walnutLaw.tone]);
    // n/d cells a pitch: the drift 1/400 a px → 1/10 a pitch, 3/250 → 12/25, the streaks 1/4 → 10, the pores 1 → 40
    expect([own.drift, own.drift3, own.streak, own.pores]).toEqual([
      { x: 0.0007, n: 1, d: 10 }, { x: 0.0028, n: 12, d: 25 }, { x: 0.008, n: 10, d: 1 }, { x: 0.08, n: 40, d: 1 },
    ]);
    // the walnut's, as they were
    expect(WALNUT_LOOK.bands).toEqual(desk.woodBands(WALNUT.ring, P));
  });

  it("leaves the walnut's wood as it was: its twin's colour at six points, pinned from the twin before the teak's grain", () => {
    const T = hashTexels();
    const pins: [number, number, number, number, [number, number, number]][] = [
      [0.25, 3, 0.5, 1, [0.3854343071064735, 0.27505214104505876, 0.20580910150338427]],
      [-311.7, 17, 0.13, 0.5, [0.4378689042460784, 0.3151019217471779, 0.23734949949787426]],
      [402.2, 250, 0.91, 1, [0.39450398638382717, 0.2828694217572456, 0.2128993896506067]],
      [37.5, 998_403, 0.5, 0.5, [0.39326757962017306, 0.2811187439806656, 0.21063337025921072]],
      [-120, 61, 0.66, 1, [0.4213052464882549, 0.30318228018313675, 0.2283710681898952]],
      [811.3, 1234, 0.2, 0.5, [0.3840332533620584, 0.2762804415759677, 0.20805996495255724]],
    ];
    for (const [x, R, fy, fpx, rgb] of pins) expect([...woodAt(T, x, R, fy, fpx, WALNUT_LOOK)]).toEqual(rgb);
  });

  describe("its pattern, on the CPU twin (as the reference was measured: the detail, L less its 21 px box mean)", () => {
    // 800 × 400 CSS px of each wood at dpr 1, three rows under the board's top
    function detail(look: typeof TEAK_LOOK): { across: (k: number) => number; along: (k: number) => number } {
      const T = hashTexels();
      const W = 800;
      const H = 400;
      const P = DRAWER.pitch;
      const L = new Float64Array(W * H);
      for (let y = 0; y < H; y++) {
        const yy = 3 * P + y + 0.5;
        const R = Math.floor(yy / P);
        for (let x = 0; x < W; x++) {
          const c = woodAt(T, x - W / 2 + 0.5, R, yy / P - R, 1, look);
          L[y * W + x] = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        }
      }
      // the 21 × 21 box mean, clamped at the sides (two passes of a running sum)
      const r = 10;
      const at = (a: Float64Array, x: number, y: number): number => a[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))] as number;
      const A = new Float64Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let k = -r; k <= r; k++) sum += at(L, x + k, y); A[y * W + x] = sum / (2 * r + 1); }
      const D = new Float64Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let k = -r; k <= r; k++) sum += at(A, x, y + k); D[y * W + x] = (L[y * W + x] as number) - sum / (2 * r + 1); }
      let d2 = 0;
      for (const v of D) d2 += v * v;
      return {
        across: (k) => { let sum = 0; for (let y = 0; y + k < H; y++) for (let x = 0; x < W; x++) sum += (D[y * W + x] as number) * (D[(y + k) * W + x] as number); return ((sum / d2) * H) / (H - k); },
        along: (k) => { let sum = 0; for (let y = 0; y < H; y++) for (let x = 0; x + k < W; x++) sum += (D[y * W + x] as number) * (D[y * W + x + k] as number); return ((sum / d2) * W) / (W - k); },
      };
    }
    const teak = detail(TEAK_LOOK);
    const walnut = detail(WALNUT_LOOK);

    it("has no period across the grain: the walnut's detail comes back a ring down, the teak's lines at their uneven pitch do not", () => {
      expect(walnut.across(WALNUT.ring)).toBeGreaterThan(0.3);
      for (let k = TEAK.ring - 3; k <= TEAK.ring + 5; k++) expect(teak.across(k)).toBeLessThan(0.15);
      expect(Math.abs(teak.across(2 * TEAK.ring))).toBeLessThan(0.1);
    });

    it("breaks its lines along the grain: 64 px along, the teak's detail is half the walnut's or less", () => {
      expect(walnut.along(64)).toBeGreaterThan(0.6);
      expect(teak.along(64)).toBeLessThan(0.45);
      expect(teak.along(64)).toBeLessThan(0.5 * walnut.along(64) + 0.05);
    });
  });
});

describe("the boards a host names (petition I66)", () => {
  it("knows the walnut and the teak for wood, the hardboard not; the teak's shape is the walnut's, floating or edge to edge", () => {
    expect([woodBoard("walnut"), woodBoard("teak"), woodBoard("hardboard"), woodBoard(undefined)]).toEqual([true, true, false, false]);
    expect(shapeOf({ board: "teak" })).toEqual(shapeOf({ board: "walnut" }));
    expect(shapeOf({ board: "teak", bleed: true })).toEqual(shapeOf({ board: "walnut", bleed: true }));
    expect(shapeOf({ board: "teak", bleed: true }).radius).toBe(WOOD_DRAWER.bleed.radius);
    expect([desk.bleeds({ board: "teak", bleed: true }), desk.bleeds({ board: "teak" })]).toEqual([true, false]);
  });

  it("lays a plank on a wood board asked for one, never on the hardboard", () => {
    expect([planked({ board: "teak", plank: true }), planked({ board: "walnut", plank: true }), planked({ board: "teak" }), planked({ plank: true }), planked({ board: "hardboard", plank: true })]).toEqual([true, true, false, false, false]);
  });
});

describe("the content under a plank, on the CPU (contentShown)", () => {
  it("is hidden to the plank's line and whole under it — no fade; the veil's ramp stands where no plank is", () => {
    const rect = drawerRect(1180, 780, 1);
    const line = rect.y + WOOD_DRAWER.edge + DRAWER.header;
    const shape = { edge: WOOD_DRAWER.edge };
    expect(contentShown(rect, line - 0.5, 0, DRAWER.fade, shape, true)).toBe(0);
    expect(contentShown(rect, line, 0, DRAWER.fade, shape, true)).toBe(1);
    expect(contentShown(rect, line + 1, 0, DRAWER.fade, shape, true)).toBe(1);
    // without the plank: the ramp over `DRAWER.fade` under the header, as ever
    expect(contentShown(rect, line + 1, 0, DRAWER.fade, shape)).toBeGreaterThan(0);
    expect(contentShown(rect, line + 1, 0, DRAWER.fade, shape)).toBeLessThan(0.05);
    // a host's foot keeps its own fade under a plank
    expect(contentShown(rect, rect.y + rect.h - 4 - 2, 4, 4, shape, true)).toBeCloseTo(0.5, 9);
  });
});

describe("the flux (petition I66)", () => {
  it("names the teak and its plank on the frame's inputs, and never a plank it was not asked for", () => {
    const flux = createTrayFlux({ board: "teak", bleed: true, plank: true, foot: 4, footFade: 4 });
    flux.read({ open: true, scroll: 0, stretch: 0 });
    flux.step(0, 1180, 780);
    expect(flux.step(400, 1180, 780)).toEqual({ p: 1, scroll: 0, foot: 4, footFade: 4, board: "teak", bleed: true, plank: true });
    expect(flux.frame()).toMatchObject({ x: 0, w: 1180, head: 2 + DRAWER.header });
    const bare = createTrayFlux({ board: "teak" });
    bare.read({ open: true, scroll: 0, stretch: 0 });
    bare.step(0, 1180, 780);
    expect(bare.step(400, 1180, 780)).toEqual({ p: 1, scroll: 0, board: "teak" });
  });
});

describe("the teak on a fake device (tray/pass.ts, tray/walnut-pass.ts)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  async function block(tray: Record<string, unknown>, scroll = 0): Promise<Uint8Array> {
    const log: string[] = [];
    const { device } = fakeDevice(log);
    const writes: { label: string; bytes: Uint8Array }[] = [];
    (device.queue as { writeBuffer: unknown }).writeBuffer = (buf: { label: string }, _off: number, data: Uint8Array) => { writes.push({ label: buf.label, bytes: new Uint8Array(data) }); };
    const ground = await Ground.create({ device, surface: fakeSurface(2400, 1600), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds: [], tray: trayShaders(shaderText, { walnut: true }) });
    ground.render({ view: { camX: 0, camY: 0, zoom: 1, width: 1200, height: 800, dpr: 2 }, theme: DAY, tray: { p: 1, scroll, ...tray } as never });
    const w = writes.filter((x) => x.label === "tray/walnut/uniforms").at(-1);
    if (w === undefined) throw new Error("no upload to the wood's block");
    expect(ground.tray?.laid?.board).toBe(tray.board);
    return w.bytes;
  }
  const S = WoodUniforms.slots;
  const vec = (b: Uint8Array, slot: { byte: number }): number[] => [0, 1, 2, 3].map((k) => f32At(b, slot.byte, k));

  it("hands the wood's program the teak's look, its names' look and its floors; the walnut's are as they were", async () => {
    const teak = await block({ board: "teak", bleed: true });
    expect(vec(teak, S.early).slice(0, 3).map((c) => Math.round(c * 255))).toEqual([0xcd, 0x86, 0x4a]);
    expect(f32At(teak, S.early.byte, 3)).toBe(TEAK.ring);
    expect(f32At(teak, S.late.byte, 3)).toBeCloseTo(TEAK.share, 6);
    expect(vec(teak, S.ink)[3]).toBeCloseTo(TEAK.cover, 6);
    expect(vec(teak, S.carve).slice(0, 2).map((v) => Math.round(v * 100) / 100)).toEqual([TEAK.cut, TEAK.relief]);
    expect(vec(teak, S.floor).map((v) => Math.round(v * 100) / 100)).toEqual([0.2, 0.34, 0.72, 0.92]);
    // its own grain (2026-12-16): its lines, their strength and breaks, its pores' threshold; the walnut's block has none, all 0
    const g = TEAK.grain;
    const near = (v: number[]): number[] => v.map((x) => Math.round(x * 1e4) / 1e4);
    expect(near(vec(teak, S.grain))).toEqual([g.jitter, g.half, g.soft, g.breaks]);
    expect(near(vec(teak, S.grain2))).toEqual([g.floor, g.span, g.curve, g.breakAcross]);
    expect(near(vec(teak, S.grain3))).toEqual([g.poreFrom, g.poreTo, 0, 0]);
    const walnut = await block({ board: "walnut", bleed: true });
    expect(vec(walnut, S.early).slice(0, 3).map((c) => Math.round(c * 255))).toEqual([0x6b, 0x4d, 0x3a]);
    expect(vec(walnut, S.floor).map((v) => Math.round(v * 100) / 100)).toEqual([...DRILL.floor, ...DRILL.wall]);
    expect([...vec(walnut, S.grain), ...vec(walnut, S.grain2), ...vec(walnut, S.grain3)]).toEqual(Array(12).fill(0));
  });

  it("lays the plank when asked — its shadow's numbers, its seam none at rest and whole once scrolled — and drills the row the plank clears", async () => {
    const planked = await block({ board: "teak", bleed: true, plank: true });
    expect(vec(planked, S.plank).map((v) => Math.round(v * 100) / 100)).toEqual([1, 0.25, 11, 0.12]);
    expect(vec(planked, S.plank2)).toEqual([1.5, 1.5, 0, 0]);
    expect(vec(await block({ board: "teak", bleed: true, plank: true }, 37), S.plank2)).toEqual([1.5, 1.5, 1, 0]);
    expect(f32At(await block({ board: "teak", bleed: true, plank: true }, 6), S.plank2.byte, 2)).toBeCloseTo(0.5, 6);
    // the first drilled row: under the plank the least whose chamfer clears its line by the drill's air (its centre 60 down), else
    // the veil's (under the header and its fade: 100 down)
    expect(f32At(planked, S.drill.byte, 3)).toBe(1);
    const veiled = await block({ board: "teak", bleed: true });
    expect(f32At(veiled, S.plank.byte, 0)).toBe(0);
    expect(f32At(veiled, S.drill.byte, 3)).toBe(2);
  });
});

describe("the teak and its plank at the mount", () => {
  it("draws the teak with the wood's program; the anchor says its header where the plank lies", async () => {
    const m = await mountLayer([], { w: 1200, h: 800, dpr: 1 }, { tray: { board: "teak", bleed: true, plank: true } as never });
    try {
      m.toSleep();
      m.log.length = 0;
      m.handle.tray.open();
      m.toSleep();
      expect(m.log).toContain("pipeline tray/walnut");
      const d = m.handle.tray.anchor().drawer as unknown as { x: number; w: number; header: { h: number } } | null;
      expect(d).toMatchObject({ x: 0, w: 1200, header: { h: DRAWER.header } });
    } finally { m.dispose(); }
  });

  it("refuses a plank without a wood board, or one that is not a boolean, by its name, before it touches the page", () => {
    for (const tray of [{ plank: true }, { board: "hardboard", plank: true }, { board: "teak", plank: "yes" }, { board: "walnut", plank: 1 }]) {
      const ce = createCanvasEngine({});
      const page = fakePage();
      expect(() => deskLayer({ theme: DAY, palette: PALETTE, tray: tray as never })({ host: { container: page.container } as never, world: ce.world })).toThrow("tray.plank");
      expect(page.children).toEqual([]);
      ce.dispose();
    }
  });

  it("refuses a board that is none of the three, naming all three", () => {
    const ce = createCanvasEngine({});
    const page = fakePage();
    expect(() => deskLayer({ theme: DAY, palette: PALETTE, tray: { board: "oak" } as never })({ host: { container: page.container } as never, world: ce.world })).toThrow('"hardboard", "walnut" or "teak"');
    ce.dispose();
  });
});
