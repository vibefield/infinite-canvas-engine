// @vitest-environment node
// THE HOST'S CLEAR RECTS (petition I64, slice I64-f — `handle.tray.clear(rects)`): a host names rects on the walnut's face where no hole
// is drilled (its own words on the board), CSS px from the drawer's top-left — FIXED TO THE DRAWER: they slide with it and never scroll
// with the board. Each is kept off as a name's box is: grown by the hole's reach and 2 px of air (7.2). Here, without a GPU:
//  1. the pass on the fake device: each rect on screen where the drawer is drawn this frame, grown, in the boxes the board's fragment
//     reads (the names' first); the board's block counts them; nothing on the hardboard;
//  2. the door: what stands is returned (and the flux's state says it), the next frame's pass keeps it; `null` clears; a rect that is
//     not four finite numbers in order is refused by its name; on the hardboard a rect is refused (its holes are its own).
import { p } from "@ice/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { KindPass } from "../src/kind";
import type { ObjectKind, ObjectRect } from "../src/kinds/world";
import { DEFAULT_GRID } from "../src/mat/grid";
import { STILL_MAT_FRAME } from "../src/mat/layout";
import { CuttingMat } from "../src/mat/mat-pass";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { defineObject } from "../src/object";
import { shaderText } from "../src/shaders";
import { type Palette, themeFrom } from "../src/theme";
import { drawerRect } from "../src/tray/drawer";
import * as trayLayout from "../src/tray/layout";
import { TrayPass } from "../src/tray/pass";
import type { TraySpecimenFrame } from "../src/tray/specimens";
import { trayShaders } from "../src/tray/shaders";
import { fakeDevice, installGpuFlags } from "./fake-gpu";
import { mountLayer } from "./layer-mount";
import { blockAtlas } from "./names-fixture";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } };
const DAY = themeFrom("light", PALETTE);
/** A hole's reach (its radius and chamfer) and the air beyond it: how far a box is grown. */
const REACH = 3.8 + 1.4 + 2;
type Box = { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
const grown = (r: Box, at: { readonly x: number; readonly y: number }): number[] => [at.x + r.x0 - REACH, at.y + r.y0 - REACH, at.x + r.x1 + REACH, at.y + r.y1 + REACH];
const f32At = (bytes: Uint8Array, byte: number, k = 0): number => new DataView(bytes.buffer, bytes.byteOffset).getFloat32(byte + 4 * k, true);
const floats = (bytes: Uint8Array): number[] => [...new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))];
const near = (xs: readonly number[]): number[] => xs.map((x) => Math.round(x * 1e3) / 1e3);
/** A specimen as the board drew it — what the names read of it: its label and its rect on screen. */
const drawnAt = (label: string, x0: number, x1: number, y1: number): TraySpecimenFrame => ({ label, screen: { x0, y0: y1 - 80, x1, y1 } }) as unknown as TraySpecimenFrame;
const WORDS: Box = { x0: 100, y0: 60, x1: 300, y1: 90 };

describe("the host's clear rects on a fake device (tray/pass.ts)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  async function made() {
    const { device } = fakeDevice([]);
    const writes: { label: string; bytes: Uint8Array }[] = [];
    (device.queue as { writeBuffer: unknown }).writeBuffer = (buf: { label: string }, _off: number, data: ArrayBufferView, dataOff = 0, size?: number) => {
      const all = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const unit = data instanceof Float32Array ? 4 : 1;
      writes.push({ label: buf.label, bytes: new Uint8Array(all.slice(dataOff * unit, size === undefined ? undefined : (dataOff + size) * unit)) });
    };
    (device.queue as { writeTexture: unknown }).writeTexture = () => {};
    const mat = await CuttingMat.create(device, "bgra8unorm", matShaders(shaderText(MAT_SHADER_FILES)));
    const tray = await TrayPass.create(device, "bgra8unorm", trayShaders(shaderText, { walnut: true }), mat);
    const view = { camX: 0, camY: 0, zoom: 1, width: 1200, height: 800, dpr: 2 };
    const frame = (inputs: object) => { writes.length = 0; tray.prepare(view, DAY, DEFAULT_GRID, STILL_MAT_FRAME, inputs as Parameters<TrayPass["prepare"]>[4]); };
    const kept = (): number[] | undefined => { const k = writes.filter((x) => x.label === "tray/walnut/keep").at(-1); return k === undefined ? undefined : near(floats(k.bytes)); };
    const counted = (): number | undefined => {
      const WU = (trayLayout as Record<string, unknown>).WoodUniforms as { slots: Record<string, { byte: number }> };
      const wood = writes.filter((x) => x.label === "tray/walnut/uniforms").at(-1)?.bytes;
      return wood === undefined ? undefined : f32At(wood, WU.slots.names?.byte ?? -1, 2);
    };
    return { tray, writes, frame, kept, counted };
  }

  it("keeps each on screen where the drawer is drawn — from its top-left, grown as a name's box (7.2) — fixed to it: it slides with it and never scrolls with the board", async () => {
    const m = await made();
    m.frame({ p: 1, scroll: 0, board: "walnut", clear: [WORDS] });
    expect(m.kept()).toEqual(near(grown(WORDS, drawerRect(1200, 800, 1))));
    expect(m.counted()).toBe(1);
    // scrolled two lines: where it was
    m.frame({ p: 1, scroll: 80, board: "walnut", clear: [WORDS] });
    expect(m.kept()).toEqual(near(grown(WORDS, drawerRect(1200, 800, 1))));
    // half slid: with the drawer
    m.frame({ p: 0.5, scroll: 0, board: "walnut", clear: [WORDS] });
    expect(m.kept()).toEqual(near(grown(WORDS, drawerRect(1200, 800, 0.5))));
    // edge to edge: from the view's left
    m.frame({ p: 1, scroll: 0, board: "walnut", bleed: true, clear: [WORDS] });
    expect(m.kept()).toEqual(near(grown(WORDS, drawerRect(1200, 800, 1, true))));
    expect(drawerRect(1200, 800, 1, true).x).toBe(0);
  });

  it("keeps the names' boxes first, then the host's — the block counting both; none cleared, the names' alone; on the hardboard, nothing", async () => {
    const m = await made();
    const specimens = [drawnAt("Note", 300, 380, 701.5)];
    const other: Box = { x0: 400, y0: 10, x1: 420, y1: 30 };
    m.frame({ p: 1, scroll: 0, board: "walnut", names: blockAtlas(["Note"], 2), specimens, clear: [WORDS, other] });
    const at = drawerRect(1200, 800, 1);
    const kept = m.kept() ?? [];
    expect(kept.slice(4, 12)).toEqual(near([...grown(WORDS, at), ...grown(other, at)]));
    expect(m.counted()).toBe(3);
    m.frame({ p: 1, scroll: 0, board: "walnut", names: blockAtlas(["Note"], 2), specimens });
    expect(m.counted()).toBe(1);
    m.frame({ p: 1, scroll: 0, clear: [WORDS] });
    expect(m.writes.some((x) => x.label.startsWith("tray/walnut"))).toBe(false);
  });
});

// objects of the test's own (`desk-never-imports-objects`)
const pass = (): KindPass => ({ spawn: () => pass(), prepare: (_e, _s, records) => records.length, drawRange: () => {}, dispose: () => {} });
const SHEET: ObjectKind<ObjectRect, object> = {
  name: "i64f-sheet", stratum: "things", reach: 0, create: async () => pass(), resolve: (c) => c.rect, record: () => ({}),
  hit: (G, x, y) => (Math.abs(x - G.cx) <= G.w / 2 && Math.abs(y - G.cy) <= G.h / 2 ? "content" : null),
};
const SHEETS = [0, 1].map((i) =>
  defineObject({
    type: `i64f.sheet${i}`, version: 1, props: { word: p.string({ default: "" }) }, size: { w: 160, h: 120 }, kind: SHEET,
    tray: { label: `S${i}`, category: "a", order: i, hang: { w: 110, h: 110, accessory: "hook", pegs: [[0, -0.5]] } },
  }),
);
type Clear = (rects?: readonly Box[] | null) => readonly Box[];

describe("the host's clear rects at the door (petition I64-f)", () => {
  it("are kept as asked — returned, the flux's state saying them — and the next frame keeps the holes off them; null clears", async () => {
    const m = await mountLayer(SHEETS, { w: 1200, h: 800, dpr: 1 }, { tray: { board: "walnut" } as never });
    try {
      expect(m.handle.tray.clear).toBeTypeOf("function");
      const clear = m.handle.tray.clear as unknown as Clear;
      let clock = performance.now();
      const settle = (n = 40): void => { for (let i = 0; i < n; i++) { clock += 16; m.ce.engine.step(clock); } };
      m.handle.tray.open();
      settle();
      expect(clear()).toEqual([]);
      expect(clear([WORDS])).toEqual([WORDS]);
      expect((m.handle.tray.state() as unknown as { clear?: readonly Box[] }).clear).toEqual([WORDS]);
      settle(2);
      const d = m.handle.tray.anchor().drawer;
      const laid = m.handle.tray.state().laid as unknown as { keep?: readonly Box[] } | null;
      expect(laid?.keep?.map((b) => near([b.x0, b.y0, b.x1, b.y1]))).toEqual([near(grown(WORDS, { x: d?.x ?? Number.NaN, y: d?.y ?? Number.NaN }))]);
      expect(clear(null)).toEqual([]);
      settle(2);
      expect((m.handle.tray.state().laid as unknown as { keep?: readonly Box[] } | null)?.keep).toEqual([]);
    } finally { m.dispose(); }
  });

  it("refuses a rect that is not four finite numbers in order, by its name, keeping what stood; on the hardboard a rect is refused — none is []", async () => {
    const m = await mountLayer(SHEETS, { w: 1200, h: 800, dpr: 1 }, { tray: { board: "walnut" } as never });
    try {
      expect(m.handle.tray.clear).toBeTypeOf("function");
      const clear = m.handle.tray.clear as unknown as Clear;
      clear([WORDS]);
      for (const bad of [[{ x0: 0, y0: 0, x1: 10 }], [{ x0: 0, y0: 0, x1: 10, y1: Number.NaN }], [{ x0: 10, y0: 0, x1: 0, y1: 10 }], "rects", [null]]) {
        expect(() => clear(bad as never)).toThrow("tray.clear");
      }
      expect(clear()).toEqual([WORDS]);
    } finally { m.dispose(); }
    const h = await mountLayer(SHEETS);
    try {
      expect(h.handle.tray.clear).toBeTypeOf("function");
      const clear = h.handle.tray.clear as unknown as Clear;
      expect(() => clear([WORDS])).toThrow("tray.clear");
      expect(clear([])).toEqual([]);
      expect(clear(null)).toEqual([]);
    } finally { h.dispose(); }
  });
});
