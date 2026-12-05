// @vitest-environment node
// EDGE TO EDGE (petition I64, slice I64-b): a board that spans the view lays its specimens where a floating board lays them. The pose
// seam's `lay` is the lay's band on screen — its left edge and width, CSS px: the lattice law lays across the band's width, a pointer's
// board point is read from the band's left edge (the hover, a take's grab point and its home), and the drawer's own rect — the whole
// view — is what a pointer is over (a press beside the band is the board's, never the desk's). Absent, the band is the drawer's own
// x and width, as every frame before I64. Through the REAL stack; the pose is the renderer's word.
import { layTray, specimenFit } from "@ice/kernel";
import { describe, expect, it } from "vitest";
import {
  Camera,
  createCanvasEngine,
  defineQuery,
  defineWidget,
  type Entity,
  NO_MODS,
  openTray,
  Position,
  PrefabId,
  Size,
  specimensOf,
  Tray,
  TrayContent,
  TrayPress,
  type TrayScreenFrame,
  trayEntity,
  trayOpen,
  Viewport,
  type WidgetType,
  widgets,
} from "../src";

// One widget type per FILE (global registry; no test reset).
const WIDE: WidgetType = widgets.get("bleed:wide") ?? defineWidget({
  type: "bleed:wide", object: { name: "wide" }, defaultSize: { w: 300, h: 200 },
  tray: { label: "Wide", category: "paper", order: 0, hang: { w: 160, h: 120, accessory: "hook", pegs: [[-1, -0.5], [1, -0.5]] } },
});
const SMALL: WidgetType = widgets.get("bleed:small") ?? defineWidget({
  type: "bleed:small", object: { name: "small" }, defaultSize: { w: 100, h: 100 },
  tray: { label: "Small", category: "paper", order: 1, hang: { w: 80, h: 80, accessory: "clip", pegs: [[0, -0.5]] } },
});

const VP = { w: 800, h: 600, dpr: 1 };
const hangOf = (t: WidgetType) => { if (t.tray === undefined) throw new Error(`${t.type} hangs nothing`); return t.tray.hang; };
const ITEMS = [{ type: WIDE.type, hang: hangOf(WIDE), category: "paper", order: 0 }, { type: SMALL.type, hang: hangOf(SMALL), category: "paper", order: 1 }];

/** The drawer edge to edge — the view's whole width — its lay's band, when given, `lay`. */
function rig(lay?: { readonly x: number; readonly w: number }) {
  const ce = createCanvasEngine({ widgets: [WIDE, SMALL] });
  ce.docs.create();
  ce.world.setResource(Viewport, VP);
  ce.world.setResource(Camera, { x: 0, y: 0, zoom: 1, gesturing: false });
  let now = 1000;
  const step = (n = 1): void => { for (let i = 0; i < n; i++) { now += 16; ce.step(now); } };
  const shown = (): number => { const e = trayEntity(ce.world); return e === undefined ? 0 : ce.world.read(e, Tray).scroll; };
  const frame = (): TrayScreenFrame => ({ x: 0, y: trayOpen(ce.world) ? 348 : 588, w: 800, h: 252, p: trayOpen(ce.world) ? 1 : 0, max: 0, pitch: 40, scroll: shown(), ...(lay !== undefined ? { lay } : {}) } as TrayScreenFrame);
  ce.stack.trayPose.current = { frame };
  const tray = (): Entity => { const e = trayEntity(ce.world); if (e === undefined) throw new Error("no tray"); return e; };
  const laid = (type: string) => {
    const e = specimensOf(ce.world, tray()).find((s) => ce.world.read(s, PrefabId).id === type);
    if (e === undefined) throw new Error(`no ${type} specimen`);
    return { at: ce.world.read(e, Position), size: ce.world.read(e, Size) };
  };
  const mouse = (kind: "down" | "move" | "up", x: number, y: number, buttons: number): void => {
    ce.stack.queue.enqueue({ kind, pointerId: "mouse", device: "mouse", screenX: x, screenY: y, buttons, mods: NO_MODS });
    step();
  };
  const readPress = (e: Entity) => ce.world.read(e, TrayPress);
  const press = () => { let got: ReturnType<typeof readPress> | undefined; ce.world.query(defineQuery([TrayPress])).each((b) => { for (const r of b) got = readPress(b.entity(r)); }); return got; };
  step(3);
  openTray(ce.world);
  step(2);
  return { ce, world: ce.world, step, tray, laid, mouse, press };
}

describe("edge to edge: the lay's band (petition I64-b)", () => {
  it("lays across the band's width, not the board's — each specimen where a floating board of the band's width lays it; the content says the band's width", () => {
    const r = rig({ x: 40, w: 720 });
    const want = layTray(ITEMS, 720, 40);
    for (const q of want.placed) {
      expect(r.laid(q.type).at).toEqual({ x: q.x, y: q.y });
      expect(r.laid(q.type).size).toEqual({ w: q.w, h: q.h });
    }
    expect(r.world.read(r.tray(), TrayContent).width).toBe(720);
    expect(r.world.read(r.tray(), TrayContent).bottom).toBe(want.bottom);
  });

  it("reads a pointer's board point from the band's left edge — the hover near a specimen's right end, a press there takes it, its grab point and home on the band — and a press beside the band is the board's", () => {
    const r = rig({ x: 40, w: 720 });
    const { at, size } = r.laid(WIDE.type);
    // 6 px in from the specimen's right end, on screen: the band's left edge plus its board point
    const x = 40 + at.x + size.w - 6;
    const y = 348 + at.y + size.h / 2;
    r.mouse("move", x, y, 0);
    expect(r.world.read(r.tray(), Tray).hover).toBe(WIDE.type);
    r.mouse("down", x, y, 1);
    const fit = specimenFit({ x: at.x, y: at.y, w: size.w, h: size.h }, WIDE.defaultSize);
    const p = r.press();
    expect(p?.kind).toBe("specimen");
    expect(p?.type).toBe(WIDE.type);
    expect(p?.homeX).toBe(40 + fit.x + fit.w / 2);
    expect(p?.u).toBeCloseTo(Math.min(Math.max((x - 40 - fit.x) / fit.w, 0), 1), 12);
    r.mouse("up", x, y, 0);
    // beside the band, on the board (its left end: the view's): the board's press — the drawer stays out
    r.mouse("move", 12, 520, 0);
    r.mouse("down", 12, 520, 1);
    expect(r.press()?.kind).toBe("board");
    r.mouse("up", 12, 520, 0);
    expect(trayOpen(r.world)).toBe(true);
  });

  it("with no band, the drawer's own x and width are the lay's — as every frame before (a floating board's)", () => {
    const r = rig();
    const want = layTray(ITEMS, 800, 40);
    for (const q of want.placed) expect(r.laid(q.type).at).toEqual({ x: q.x, y: q.y });
    expect(r.world.read(r.tray(), TrayContent).width).toBe(800);
  });
});
