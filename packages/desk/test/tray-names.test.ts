// @vitest-environment node
// THE CARVED NAMES (petition I64, slice I64-c — the walnut board, `deskLayer({ tray: { board: "walnut", nameFont } })`): every
// specimen's name carved into the wood and filled, ALWAYS — the label as given, the host's sans at 600 10.5 px tracked 0.25, centred
// where the hardboard's tape is centred and half a px lower; the cut 0.16 deep, its walls lit by the board's lamp (relief 0.6), the fill
// bone at 0.92 of the cover taking the grain's tone a little; no hole drilled within the hole's reach and 2 px of air (7.2) of a name's
// box (its width × 12). The tape and the pill stay the hardboard's. Text is cut into an ATLAS by a raster the host lends or the desk's
// own canvas under host/ (the RASTER SEAM: no DOM below it). Here, without a GPU:
//  1. the numbers, the face, the packing of an atlas, where a name sits this frame, the boxes holes keep off, the carved colour;
//  2. the pass on the fake device: the names drawn in the board — after it, before the specimens, under the face — the atlas uploaded
//     when it moves, the board's block counting the boxes; none without an atlas, none on the hardboard; the walnut lays no tape;
//  3. the mount: the names cut with the raster the host lends at the frame's ratio; the desk's own canvas raster cuts nothing in Node
//     (no canvas) — the board drawn without names, honestly; a `nameFont` that is not a family, or one without the walnut, refused.
import { createCanvasEngine, p } from "@ice/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drawTray, tagsOf } from "../src/ground";
import { deskLayer } from "../src/host/layer";
import * as desk from "../src/index";
import type { KindPass } from "../src/kind";
import type { ObjectKind, ObjectRect } from "../src/kinds/world";
import { service } from "../src/kit/services";
import { DEFAULT_GRID } from "../src/mat/grid";
import { STILL_MAT_FRAME } from "../src/mat/layout";
import { CuttingMat } from "../src/mat/mat-pass";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { defineObject } from "../src/object";
import { shaderText } from "../src/shaders";
import { type Palette, rgb, themeFrom } from "../src/theme";
import { DRAWER } from "../src/tray/drawer";
import * as trayLayout from "../src/tray/layout";
import { TrayPass } from "../src/tray/pass";
import { trayShaders } from "../src/tray/shaders";
import type { TraySpecimenFrame } from "../src/tray/specimens";
import { fakeDevice, installGpuFlags, recordingPass } from "./fake-gpu";
import { fakePage } from "./fake-page";
import { mountLayer } from "./layer-mount";
import { blockAtlas, blockRaster } from "./names-fixture";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } };
const DAY = themeFrom("light", PALETTE);
const P = DRAWER.pitch;
/** The names' halves, from the barrel (`@ice/desk`): what a host and a still read. */
const W = desk as unknown as Record<string, unknown> & typeof desk;
/** A function of the barrel's by its name, called (the slice's own: absent at its base, so reached by name). */
const call = <T>(name: string, ...a: unknown[]): T => (W[name] as (...b: unknown[]) => T)(...a);
type Cell = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ax: number; readonly ay: number; readonly width: number };
type Placed = { readonly label: string; readonly cx: number; readonly cy: number; readonly cell: Cell };
type Box = { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
const f32At = (bytes: Uint8Array, byte: number, k = 0): number => new DataView(bytes.buffer, bytes.byteOffset).getFloat32(byte + 4 * k, true);
/** A specimen as the board drew it — what the names read of it: its label and its rect on screen. */
const drawnAt = (label: string, x0: number, x1: number, y1: number): TraySpecimenFrame => ({ label, screen: { x0, y0: y1 - 80, x1, y1 } }) as unknown as TraySpecimenFrame;

describe("the carved names' numbers, face and atlas (petition I64-c)", () => {
  it("are cut in the host's sans at 600 10.5 px tracked 0.25; a box 12 high; 0.45 pitch under the specimen's foot and half a px lower; the cut 0.16 deep in relief 0.6, the bone fill at 0.92", () => {
    expect(W.NAME).toEqual({ weight: 600, size: 10.5, tracking: 0.25, box: 12, below: 0.45, drop: 0.5, air: 2 });
    expect(call<string>("nameFont", "Inter, sans-serif", 2)).toBe("600 21px Inter, sans-serif");
    expect(call<string>("nameFont", "Inter")).toBe("600 10.5px Inter");
    expect(W.NAME_LOOK).toEqual({ ink: rgb("#eee5d5"), cover: 0.92, cut: 0.16, relief: 0.6 });
  });

  it("packs every label once, left to right in rows no wider than asked, each cell its ink's reach and 2 texels of air, its anchor on a whole texel", () => {
    expect(W.packNames).toBeTypeOf("function");
    const m = (label: string, half: number, width: number) => ({ label, left: half, right: half, ascent: 7, descent: 7, width });
    const packed = call<{ cells: Map<string, Cell>; width: number; height: number }>("packNames", [m("Note", 22, 22), m("Pad", 16, 16), m("Note", 22, 22), m("Calendar", 46, 46)], 2, 128);
    expect([...packed.cells.keys()]).toEqual(["Note", "Pad", "Calendar"]);
    expect(packed.cells.get("Note")).toEqual({ x: 0, y: 0, w: 48, h: 18, ax: 24, ay: 9, width: 22 });
    expect(packed.cells.get("Pad")).toEqual({ x: 48, y: 0, w: 36, h: 18, ax: 18, ay: 9, width: 16 });
    // 84 + 96 > 128: the next row
    expect(packed.cells.get("Calendar")).toEqual({ x: 0, y: 18, w: 96, h: 18, ax: 48, ay: 9, width: 46 });
    expect([packed.width, packed.height]).toEqual([96, 36]);
  });

  it("sits each drawn specimen's name centred under it — 0.45 pitch under its foot, half a px lower — on the device grid; a label the atlas lacks is not cut", () => {
    expect(W.namesOf).toBeTypeOf("function");
    const atlas = blockAtlas(["Note", "Pad"], 2);
    const placed = call<Placed[]>("namesOf", [drawnAt("Note", 300, 380, 381.5), drawnAt("Pad", 500.3, 560.3, 381.5), drawnAt("Clock", 600, 700, 381.5)], atlas, 2);
    expect(placed.map((n) => [n.label, n.cx, n.cy])).toEqual([["Note", 340, 381.5 + 0.45 * P + 0.5], ["Pad", 530.5, 400]]);
    expect(placed[0]?.cell).toBe(atlas.cells.get("Note"));
  });

  it("keeps every hole off a name: its box — its width × 12, centred on it — grown by the hole's reach and 2 px of air (7.2)", () => {
    expect(W.nameKeepOut).toBeTypeOf("function");
    const atlas = blockAtlas(["Note"], 2);
    const [box] = call<Box[]>("nameKeepOut", call<Placed[]>("namesOf", [drawnAt("Note", 300, 380, 381.5)], atlas, 2));
    const reach = 3.8 + 1.4 + 2;
    expect(box?.x0).toBeCloseTo(340 - 11 - reach, 12);
    expect(box?.x1).toBeCloseTo(340 + 11 + reach, 12);
    expect(box?.y0).toBeCloseTo(400 - 6 - reach, 12);
    expect(box?.y1).toBeCloseTo(400 + 6 + reach, 12);
  });

  it("carves the wood: cut 0.16 deep under the cover, filled bone at 0.92 of it — the fill taking the grain's tone a little; uncut, the wood", () => {
    expect(W.carvedAt).toBeTypeOf("function");
    const early = rgb("#6b4d3a");
    const ink = rgb("#eee5d5");
    const got = call<readonly number[]>("carvedAt", early, 1);
    for (let i = 0; i < 3; i++) {
      const alb = (early[i] as number) * 0.84;
      const fill = (ink[i] as number) * (0.95 + 0.05 * 0.84);
      expect(got[i]).toBeCloseTo(alb + (fill - alb) * 0.92, 12);
    }
    expect(call<readonly number[]>("carvedAt", early, 0)).toEqual(early);
  });
});

describe("the carved names on a fake device (tray/pass.ts, ground.ts `drawTray`)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  async function made() {
    const log: string[] = [];
    const { device } = fakeDevice(log);
    const writes: { label: string; bytes: Uint8Array }[] = [];
    const textures: string[] = [];
    (device.queue as { writeBuffer: unknown }).writeBuffer = (buf: { label: string }, _off: number, data: Uint8Array) => { writes.push({ label: buf.label, bytes: new Uint8Array(data) }); };
    (device.queue as { writeTexture: unknown }).writeTexture = (dst: { texture: { label: string } }) => { textures.push(dst.texture.label); };
    const mat = await CuttingMat.create(device, "bgra8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
    const tray = await TrayPass.create(device, "bgra8unorm", trayShaders(shaderText, { walnut: true }), mat);
    const view = { camX: 0, camY: 0, zoom: 1, width: 1200, height: 800, dpr: 2 };
    const frame = (inputs: object) => tray.prepare(view, DAY, DEFAULT_GRID, STILL_MAT_FRAME, inputs as Parameters<TrayPass["prepare"]>[4]);
    const draw = (): string[] => { log.length = 0; drawTray(recordingPass(log), { w: 2400, h: 1600 }, 2, tray, [], null); return [...log]; };
    return { tray, log, writes, textures, frame, draw };
  }

  it("draws a walnut frame's names in the board — after it, before what hangs on it, one quad each under the face — and the veil over them", async () => {
    const m = await made();
    const atlas = blockAtlas(["Note", "Pad"], 2);
    m.frame({ p: 1, scroll: 0, board: "walnut", names: atlas, specimens: [drawnAt("Note", 300, 380, 701.5), drawnAt("Pad", 500, 560, 701.5)] });
    const log = m.draw();
    const at = log.indexOf("debug tray/walnut/names");
    expect(at).toBeGreaterThan(log.indexOf("debug tray/walnut"));
    expect(log[at - 1]?.startsWith("scissor ")).toBe(true);
    expect(log[at - 1]).not.toBe("scissor 0,0,2400,1600");
    expect(log.slice(at, at + 5)).toEqual(["debug tray/walnut/names", "pipeline tray/walnut/names", "group 0 tray/walnut", "draw 6,2,0,0", "debug end"]);
    expect(log.indexOf("debug tray/walnut/veil")).toBeGreaterThan(at);
    expect(m.tray.laid).toMatchObject({ board: "walnut", names: 2 });
  });

  it("uploads the atlas when it moves — never while it stands — and counts the boxes holes keep off in the board's block", async () => {
    const m = await made();
    const atlas = blockAtlas(["Note", "Pad"], 2);
    const specimens = [drawnAt("Note", 300, 380, 701.5), drawnAt("Pad", 500, 560, 701.5)];
    m.frame({ p: 1, scroll: 0, board: "walnut", names: atlas, specimens });
    m.frame({ p: 1, scroll: 3, board: "walnut", names: atlas, specimens });
    expect(m.textures.filter((t) => t === "tray/walnut/names")).toHaveLength(1);
    m.frame({ p: 1, scroll: 3, board: "walnut", names: blockAtlas(["Note", "Pad", "Clock"], 2), specimens });
    expect(m.textures.filter((t) => t === "tray/walnut/names")).toHaveLength(2);
    const WU = (trayLayout as Record<string, unknown>).WoodUniforms as { slots: Record<string, { byte: number }> };
    const wood = m.writes.filter((x) => x.label === "tray/walnut/uniforms").at(-1)?.bytes as Uint8Array;
    expect(f32At(wood, WU.slots.names?.byte ?? -1, 2)).toBe(2);
    expect(m.writes.some((x) => x.label === "tray/walnut/keep")).toBe(true);
    expect(m.writes.some((x) => x.label === "tray/walnut/names")).toBe(true);
  });

  it("draws no names without an atlas, nor on the hardboard; the walnut lays no tape — the hardboard's as ever", async () => {
    const m = await made();
    const specimens = [drawnAt("Note", 300, 380, 701.5)];
    m.frame({ p: 1, scroll: 0, board: "walnut", specimens });
    expect(m.draw().some((l) => l.includes("tray/walnut/names"))).toBe(false);
    expect(m.tray.laid).toMatchObject({ names: 0 });
    m.frame({ p: 1, scroll: 0, names: blockAtlas(["Note"], 2), specimens });
    expect(m.draw().some((l) => l.includes("names"))).toBe(false);
    expect(tagsOf({ p: 1, scroll: 0, board: "walnut", specimens } as Parameters<typeof tagsOf>[0])).toEqual([]);
    expect(tagsOf({ p: 1, scroll: 0, specimens })).toEqual([{ label: "Note", x: 340, y: 701.5 + 0.45 * P }]);
  });
});

// objects of the test's own (`desk-never-imports-objects`), each with a name
const pass = (): KindPass => ({ spawn: () => pass(), prepare: (_e, _s, records) => records.length, drawRange: () => {}, dispose: () => {} });
const SHEET: ObjectKind<ObjectRect, object> = {
  name: "i64-sheet", stratum: "things", reach: 0, create: async () => pass(), resolve: (c) => c.rect, record: () => ({}),
  hit: (G, x, y) => (Math.abs(x - G.cx) <= G.w / 2 && Math.abs(y - G.cy) <= G.h / 2 ? "content" : null),
};
const SHEETS = ["Sheet", "Card", "Pad"].map((label, i) =>
  defineObject({
    type: `i64.sheet${i}`, version: 1, props: { word: p.string({ default: "" }) }, size: { w: 160, h: 120 }, kind: SHEET,
    tray: { label, category: "paper", order: i, hang: { w: 110, h: 110, accessory: "hook", pegs: [[0, -0.5]] } },
  }),
);

describe("the carved names at the mount", () => {
  it("are cut with the raster the host lends — every hung label at the frame's ratio — and drawn in the walnut; no tape", async () => {
    expect(W.TRAY_NAMES).toBeDefined();
    const raster = blockRaster();
    const m = await mountLayer(SHEETS, { w: 1200, h: 800, dpr: 1 }, { tray: { board: "walnut", nameFont: "Inter" } as never, services: [service(W.TRAY_NAMES as never, raster)] });
    try {
      m.toSleep();
      m.log.length = 0;
      m.handle.tray.open();
      m.toSleep();
      expect(raster.asked.at(-1)).toEqual({ labels: ["Card", "Pad", "Sheet"], ratio: 1 });
      expect(m.log).toContain("pipeline tray/walnut/names");
      const s = m.handle.tray.state();
      expect(s.tags).toBe(0);
      expect((s.laid as { names?: number } | null)?.names).toBe(3);
    } finally { m.dispose(); }
  });

  it("in Node the desk's own raster has no canvas: it cuts nothing, and the walnut is drawn without names, honestly", async () => {
    expect(W.nameRaster).toBeTypeOf("function");
    expect(call<{ atlas(labels: readonly string[], ratio: number): unknown }>("nameRaster", { family: "Inter" }).atlas(["Note"], 1)).toBeNull();
    const m = await mountLayer(SHEETS, { w: 1200, h: 800, dpr: 1 }, { tray: { board: "walnut" } as never });
    try {
      m.toSleep();
      m.handle.tray.open();
      m.toSleep();
      expect(m.log).toContain("pipeline tray/walnut");
      expect(m.log.some((l) => l.includes("tray/walnut/names"))).toBe(false);
      expect(m.handle.tray.state().tags).toBe(0);
    } finally { m.dispose(); }
  });

  it("refuses a nameFont that is not a family, or one without the walnut, by its name, before it touches the page", () => {
    for (const tray of [{ board: "walnut", nameFont: "" }, { board: "walnut", nameFont: 12 }, { nameFont: "Inter" }]) {
      const ce = createCanvasEngine({});
      const page = fakePage();
      expect(() => deskLayer({ theme: DAY, palette: PALETTE, tray: tray as never })({ host: { container: page.container } as never, world: ce.world })).toThrow("tray.nameFont");
      expect(page.children).toEqual([]);
      ce.dispose();
    }
  });
});
