// @vitest-environment node
// A HELD SET (petition I64, slice I64-d — `setTrayOnly(world, types, { hold: true })`): a host may hold a set while it searches, so a set
// that hangs nothing — an empty list, or types the frame does not hang — shows an EMPTY face (no specimen: the holes and the wood) instead
// of being dropped and showing every object. While it stands the category reads "", `trayOnly` says it (an empty one too), the focus
// walks what hangs of it (nothing: ""), `ops.layFromTray` refuses what it leaves out and a take whose specimen it leaves out is put back.
// Clearing it shows every object, as today. A set asked without the hold keeps I54's drop rule. Through the REAL stack; the pose is the
// renderer's word.
import { layTray } from "@ice/kernel";
import { describe, expect, it } from "vitest";
import {
  Camera,
  createCanvasEngine,
  defineWidget,
  type Entity,
  focusTray,
  openTray,
  PrefabId,
  setTrayCategory,
  setTrayOnly,
  specimensOf,
  Tray,
  TrayContent,
  type TrayScreenFrame,
  trayCategory,
  trayEntity,
  trayOnly,
  trayOpen,
  Viewport,
  type WidgetType,
  widgets,
} from "../src";

// One widget type per FILE (global registry; no test reset).
const PAD: WidgetType = widgets.get("hold:pad") ?? defineWidget({
  type: "hold:pad", object: { name: "pad" }, defaultSize: { w: 200, h: 200 },
  tray: { label: "Pad", category: "paper", order: 0, hang: { w: 120, h: 120, accessory: "hook", pegs: [[-1, -0.5], [1, -0.5]] } },
});
const CLIP: WidgetType = widgets.get("hold:clip") ?? defineWidget({
  type: "hold:clip", object: { name: "clip" }, defaultSize: { w: 100, h: 100 },
  tray: { label: "Clip", category: "tools", order: 0, hang: { w: 80, h: 80, accessory: "clip", pegs: [[0, -0.5]] } },
});

const VP = { w: 800, h: 600, dpr: 1 };
/** The setter with the hold (the slice's own: absent at its base, where the third argument is not read). */
const hold = (world: Parameters<typeof setTrayOnly>[0], types: readonly string[] | null): void => (setTrayOnly as unknown as (w: unknown, t: readonly string[] | null, o: { hold: boolean }) => void)(world, types, { hold: true });

function rig() {
  const ce = createCanvasEngine({ widgets: [PAD, CLIP] });
  ce.docs.create();
  ce.world.setResource(Viewport, VP);
  ce.world.setResource(Camera, { x: 0, y: 0, zoom: 1, gesturing: false });
  let now = 1000;
  const step = (n = 1): void => { for (let i = 0; i < n; i++) { now += 16; ce.step(now); } };
  const shown = (): number => { const e = trayEntity(ce.world); return e === undefined ? 0 : ce.world.read(e, Tray).scroll; };
  const frame = (): TrayScreenFrame => ({ x: 40, y: trayOpen(ce.world) ? 348 : 588, w: 720, h: 252, p: trayOpen(ce.world) ? 1 : 0, max: 0, pitch: 40, scroll: shown(), face: 252 });
  ce.stack.trayPose.current = { frame };
  const tray = (): Entity => { const e = trayEntity(ce.world); if (e === undefined) throw new Error("no tray"); return e; };
  const hung = (): string[] => specimensOf(ce.world, tray()).map((e) => ce.world.read(e, PrefabId).id).sort();
  step(3);
  openTray(ce.world);
  step(2);
  return { ce, world: ce.world, step, tray, hung };
}

describe("a held set (petition I64-d)", () => {
  it("stands whatever the frame hangs of it — empty, or ids no entry names: the face empty, the category \"\", the set as asked; without the hold such a set is dropped", () => {
    const r = rig();
    expect(r.hung()).toEqual(["hold:clip", "hold:pad"]);
    setTrayCategory(r.world, "tools");
    r.step(2);
    hold(r.world, []);
    r.step(2);
    expect(r.hung()).toEqual([]);
    expect(trayOnly(r.world)).toEqual([]);
    expect(trayCategory(r.world)).toBe("");
    expect(r.world.read(r.tray(), Tray).hold).toBe(true);
    expect(r.world.read(r.tray(), TrayContent).order).toBe("[]");
    hold(r.world, ["hold:nothing"]);
    r.step(2);
    expect(r.hung()).toEqual([]);
    expect(trayOnly(r.world)).toEqual(["hold:nothing"]);
    // the same ids without the hold: dropped at the next lay (I54's rule), every object again
    setTrayOnly(r.world, ["hold:nothing"]);
    r.step(2);
    expect(trayOnly(r.world)).toBeNull();
    expect(r.world.read(r.tray(), Tray).hold).toBe(false);
    expect(r.hung()).toEqual(["hold:clip", "hold:pad"]);
  });

  it("lays what hangs of it where the law lays them alone; cleared, every object — the category before it not restored", () => {
    const r = rig();
    hold(r.world, ["hold:pad", "hold:nothing"]);
    r.step(2);
    expect(r.hung()).toEqual(["hold:pad"]);
    const want = layTray([{ type: PAD.type, hang: PAD.tray?.hang as never, category: "paper", order: 0 }], 720, 40).placed;
    expect(JSON.parse(r.world.read(r.tray(), TrayContent).order)).toEqual(want.map((q) => q.type));
    setTrayOnly(r.world, null);
    r.step(2);
    expect(r.hung()).toEqual(["hold:clip", "hold:pad"]);
    expect([trayOnly(r.world), trayCategory(r.world), r.world.read(r.tray(), Tray).hold]).toEqual([null, "", false]);
  });

  it("the focus walks what hangs of it — nothing: \"\"; ops.layFromTray refuses what it leaves out, at once", () => {
    const r = rig();
    expect(focusTray(r.world, "first")).not.toBe("");
    hold(r.world, []);
    r.step(2);
    expect(r.world.read(r.tray(), Tray).focus).toBe("");
    expect(focusTray(r.world, "next")).toBe("");
    expect(focusTray(r.world, "last")).toBe("");
    // refused on the facts — before any step has moved the lay's record
    setTrayOnly(r.world, null);
    r.step(2);
    hold(r.world, ["hold:clip"]);
    expect(r.ce.ops.layFromTray("hold:pad", { x: 0, y: 0 })).toBeUndefined();
  });
});
