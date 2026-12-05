// @vitest-environment node
// EDGE TO EDGE (petition I64, slice I64-b — `deskLayer({ tray: { board: "walnut", bleed: true } })`): the walnut board spans the view,
// its top corners square, its shadows the room's σ 10 α 0.16 and the lamp's σ 16 α 0.10 pushed 3; the LAY stays where it lays today
// (the middle, whole pitches, at most 1120); the holes run off both sides evenly. Everything that reads the drawer's rect follows the
// board's — the pose seam core hit-tests (its band `lay` where the specimens hang), the face's clip, the pass, the anchor (which says
// the lay's band too). Here, without a GPU:
//  1. the numbers and the geometry: `WOOD_DRAWER.bleed`, `shapeOf`, `drawerRect(…, bleed)`, `drawerLay`, `bleeds`;
//  2. the flux: the drawer the view's width, the lay's band in the pose seam; the frame inputs name the bleed;
//  3. the specimens hang on the band (`TrayDrawn.lay`): their screen rects and their objects from its left edge;
//  4. the pass on the fake device: the board's rect the view's, its shape and shadows the bleed's, no side margin for the drill;
//  5. the mount: the anchor says the board and the lay's band; a bleed without the walnut, or a bleed that is not a boolean, is refused
//     by its name before the page is touched.
import { createCanvasEngine } from "@ice/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Ground, type GroundFrameInputs } from "../src/ground";
import { deskLayer } from "../src/host/layer";
import * as desk from "../src/index";
import type { ObjectContext, ObjectKind } from "../src/kinds/world";
import { DEFAULT_GRID } from "../src/mat/grid";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { shaderText } from "../src/shaders";
import { type Palette, themeFrom } from "../src/theme";
import { DRAWER, drawerRect, drawerSize } from "../src/tray/drawer";
import { createTrayFlux } from "../src/tray/flux";
import { TrayUniforms, WoodUniforms } from "../src/tray/layout";
import { TRAY_LOOK } from "../src/tray/look";
import { trayShaders } from "../src/tray/shaders";
import { specimenFrames, type TraySpecimen } from "../src/tray/specimens";
import { fakeDevice, fakeSurface, installGpuFlags } from "./fake-gpu";
import { fakePage } from "./fake-page";
import { mountLayer } from "./layer-mount";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } };
const DAY = themeFrom("light", PALETTE);
/** The bleed's halves, from the barrel (`@ice/desk`): what a host reads. */
const W = desk as unknown as Record<string, unknown> & typeof desk;
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
const rectOf = (vw: number, vh: number, p: number, bleed: boolean): Rect => (drawerRect as unknown as (vw: number, vh: number, p: number, b: boolean) => Rect)(vw, vh, p, bleed);
const layOf = (vw: number, vh: number): { x: number; w: number } => (W.drawerLay as (vw: number, vh: number) => { x: number; w: number })(vw, vh);
const f32At = (bytes: Uint8Array, byte: number, k = 0): number => new DataView(bytes.buffer, bytes.byteOffset).getFloat32(byte + 4 * k, true);

describe("edge to edge: the numbers and the geometry (petition I64-b)", () => {
  it("square at the top, the shadows the room's σ 10 α 0.16 and the lamp's σ 16 α 0.10 pushed 3 — the walnut's alone", () => {
    expect(W.WOOD_DRAWER).toMatchObject({ bleed: { radius: 0, shadow: { room: { sigma: 10, alpha: 0.16 }, lamp: { sigma: 16, alpha: 0.1, push: 3 } } } });
    const shapeOf = W.shapeOf as (o: object) => unknown;
    expect(shapeOf({ board: "walnut", bleed: true })).toEqual({ radius: 0, edge: 2, inner: { alpha: 0, width: 0 }, shadow: { room: { sigma: 10, alpha: 0.16 }, lamp: { sigma: 16, alpha: 0.1, push: 3 } } });
    expect(shapeOf({ board: "walnut", bleed: false })).toEqual(shapeOf({ board: "walnut" }));
    // the hardboard has no bleed: its shape is its own, asked or not
    expect(shapeOf({ bleed: true })).toEqual(shapeOf({}));
    expect(W.bleeds).toBeTypeOf("function");
    const bleeds = W.bleeds as (o: object) => boolean;
    expect([bleeds({ board: "walnut", bleed: true }), bleeds({ board: "walnut" }), bleeds({ bleed: true }), bleeds({})]).toEqual([true, false, false, false]);
  });

  it("the board spans the view at every slide; the lay's band is today's drawer — the middle, whole pitches, at most 1120", () => {
    for (const [vw, vh] of [[1180, 780], [1440, 900], [700, 500]] as const) {
      const { h } = drawerSize(vw, vh);
      for (const p of [0, 0.5, 1]) {
        const floating = drawerRect(vw, vh, p);
        expect(rectOf(vw, vh, p, true)).toEqual({ x: 0, y: floating.y, w: vw, h });
        expect(rectOf(vw, vh, p, false)).toEqual(floating);
      }
      const open = drawerRect(vw, vh, 1);
      expect(W.drawerLay).toBeTypeOf("function");
      expect(layOf(vw, vh)).toEqual({ x: open.x, w: open.w });
    }
    expect(layOf(1180, 780)).toEqual({ x: 30, w: 1120 });
    expect(layOf(1440, 900)).toEqual({ x: 160, w: 1120 });
    expect(layOf(700, 500)).toEqual({ x: 30, w: 640 });
  });
});

describe("edge to edge: the flux and the specimens", () => {
  it("the flux draws the drawer the view's width and tells core the lay's band; its frame inputs name the bleed; a floating walnut's frame has no band", () => {
    const f = createTrayFlux({ board: "walnut", bleed: true } as Parameters<typeof createTrayFlux>[0]);
    f.read({ open: true, scroll: 0, stretch: 0 });
    f.step(0, 1180, 780);
    expect(f.step(400, 1180, 780)).toEqual({ p: 1, scroll: 0, board: "walnut", bleed: true });
    expect(f.frame()).toMatchObject({ x: 0, w: 1180, lay: { x: 30, w: 1120 }, head: 2 + DRAWER.header });
    const floating = createTrayFlux({ board: "walnut" });
    floating.read({ open: true, scroll: 0, stretch: 0 });
    floating.step(0, 1180, 780);
    floating.step(400, 1180, 780);
    expect(floating.frame()).not.toHaveProperty("lay");
  });

  it("hangs each specimen on the band — its screen rect and its object from the band's left edge, not the board's", () => {
    const seen: ObjectContext[] = [];
    const kind = {
      name: "fake", stratum: "things", reach: 0,
      create: async () => { throw new Error("not drawn here"); },
      resolve: (ctx: ObjectContext) => { seen.push(ctx); return ctx; },
      record: (_G: unknown, ctx: ObjectContext) => ({ at: ctx.view }),
      hit: () => null,
    } as unknown as ObjectKind;
    const s: TraySpecimen = { key: 7, type: "t:fake", kind, natural: { w: 400, h: 200 }, rect: { x: 100, y: 80, w: 160, h: 80 }, props: {}, accessory: "hook", pegs: [[-1, -0.5], [1, -0.5]], label: "Fake" };
    const open = drawerRect(1180, 780, 1);
    const rect = { x: 0, y: open.y, w: 1180, h: open.h };   // the board edge to edge
    const drawn = { rect, scroll: 0, lay: { x: 30, w: 1120 } } as Parameters<typeof specimenFrames>[1];
    const [f] = specimenFrames([s], drawn, { view: { width: 1180, height: 780, dpr: 2 }, theme: DAY, grid: DEFAULT_GRID, looks: new Map(), lift: () => 0 });
    if (f === undefined) throw new Error("no frame");
    expect(f.screen).toEqual({ x0: 130, y0: rect.y + 80, x1: 290, y1: rect.y + 160 });
    // the fit (160 × 80 holds 400 × 200 at 0.4): its object centred in the hang
    expect(f.object.x0).toBe(30 + 100);
    expect(f.view.camX * -f.view.zoom).toBeCloseTo(30 + 100 + 80, 9);
  });
});

describe("edge to edge on a fake device (tray/pass.ts)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  it("lays the board the view's width, square, with the bleed's shadows — and the drill no side margin: its holes run off both sides", async () => {
    const log: string[] = [];
    const { device } = fakeDevice(log);
    const writes: { label: string; bytes: Uint8Array }[] = [];
    (device.queue as { writeBuffer: unknown }).writeBuffer = (buf: { label: string }, _off: number, data: Uint8Array) => { writes.push({ label: buf.label, bytes: new Uint8Array(data) }); };
    const ground = await Ground.create({ device, surface: fakeSurface(2400, 1600), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds: [], tray: trayShaders(shaderText, { walnut: true }) });
    const view = { camX: 0, camY: 0, zoom: 1, width: 1200, height: 800, dpr: 2 };
    ground.render({ view, theme: DAY, tray: { p: 1, scroll: 0, board: "walnut", bleed: true } as GroundFrameInputs["tray"] });
    const last = (label: string): Uint8Array => { const w = writes.filter((x) => x.label === label).at(-1); if (w === undefined) throw new Error(`no upload to ${label}`); return w.bytes; };
    const t = last("tray/pegboard/uniforms");
    const S = TrayUniforms.slots;
    const open = drawerRect(1200, 800, 1);
    expect([0, 1, 2, 3].map((k) => f32At(t, S.rect.byte, k))).toEqual([0, open.y, 1200, open.h]);
    expect([0, 1, 2, 3].map((k) => f32At(t, S.shape.byte, k))).toEqual([0, 2, 0, 0]);
    expect([0, 1].map((k) => f32At(t, S.room.byte, k))).toEqual([10, Math.fround(0.16)]);
    const L = TRAY_LOOK.lamp;
    const g = Math.hypot(L[0], L[1]);
    expect([0, 1, 2, 3].map((k) => f32At(t, S.shadow.byte, k))).toEqual([16, Math.fround(0.1), Math.fround((-L[0] / g) * 3), Math.fround((-L[1] / g) * 3)]);
    expect(f32At(last("tray/walnut/uniforms"), WoodUniforms.slots.drill2.byte, 0)).toBeLessThan(0);
    expect(ground.tray?.laid?.rect).toEqual({ x: 0, y: open.y, w: 1200, h: open.h });
  });
});

describe("edge to edge at the mount", () => {
  it("draws the walnut across the view; the anchor says the board's rect and the lay's band", async () => {
    const m = await mountLayer([], { w: 1200, h: 800, dpr: 1 }, { tray: { board: "walnut", bleed: true } as never });
    try {
      m.toSleep();
      m.log.length = 0;
      m.handle.tray.open();
      m.toSleep();
      expect(m.log).toContain("pipeline tray/walnut");
      const d = m.handle.tray.anchor().drawer as unknown as { x: number; w: number; lay: { x: number; w: number } } | null;
      expect(d).toMatchObject({ x: 0, w: 1200, lay: { x: 40, w: 1120 } });
    } finally { m.dispose(); }
  });

  it("refuses a bleed without the walnut, or one that is not a boolean, by its name, before it touches the page", () => {
    for (const tray of [{ bleed: true }, { board: "hardboard", bleed: true }, { board: "walnut", bleed: "yes" }, { board: "walnut", bleed: 1 }]) {
      const ce = createCanvasEngine({});
      const page = fakePage();
      expect(() => deskLayer({ theme: DAY, palette: PALETTE, tray: tray as never })({ host: { container: page.container } as never, world: ce.world })).toThrow("tray.bleed");
      expect(page.children).toEqual([]);
      ce.dispose();
    }
  });
});
