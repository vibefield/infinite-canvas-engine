// @vitest-environment node
// THE WALNUT BOARD (petition I64, slice I64-a — `deskLayer({ tray: { board: "walnut" } })`): the drawer's other board, a host's choice
// at the mount. Oiled walnut under the desk's light, its edge an eased quarter-round in its own wood (the rim, the inner shadow and the
// side bands gone), round holes drilled BLIND one a pitch on a square grid centred on the board's centre line, its own shadows; a
// program of its own beside the hardboard's, whose text does not move. Here, without a GPU:
//  1. the numbers — the wood, the drawer's edge and shadows, the drill — are the petition's;
//  2. the CPU half (tray/wood.ts — wood.wgsl's arithmetic): every band of the wood on a lattice of n/d cells a pitch, carried exactly at
//     any scroll; a scroll of Δ moves the wood by exactly Δ; the nearest hole of a point and the board's law of which it drills;
//  3. the program (tray/shaders.ts): the walnut's, composed beside the hardboard's — the hardboard's byte for byte as before;
//  4. the pass on the fake device: a walnut frame draws the walnut's board and its veil, its blocks carrying the walnut's shape,
//     shadows and wood; a hardboard frame on the same ground draws as ever; a walnut frame on a ground without its program is refused;
//  5. the flux and the face: the walnut's edge under the header — the header 48 under its 2 px edge, the face's clip and the veil's;
//  6. the mount: `deskLayer({ tray: { board } })` draws its board and refuses a board it does not know, by its name.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createCanvasEngine } from "@ice/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compose } from "../src/engine/shader";
import { Ground, type GroundFrameInputs } from "../src/ground";
import { deskLayer } from "../src/host/layer";
import * as desk from "../src/index";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { KIT_WGSL_FILES } from "../src/kit/wgsl";
import { shaderText } from "../src/shaders";
import { type Palette, rgb, themeFrom } from "../src/theme";
import { contentShown, DRAWER, drawerRect } from "../src/tray/drawer";
import { createTrayFlux } from "../src/tray/flux";
import { carry, pointAt } from "../src/tray/lattice";
import * as trayLayout from "../src/tray/layout";
import { TrayUniforms } from "../src/tray/layout";
import { HASH_SIZE, hashTexels } from "../src/tray/pass";
import { TRAY_SHADER_FILES, trayShaders } from "../src/tray/shaders";
import { TRAY_LOOK } from "../src/tray/look";
import { faceClip } from "../src/tray/specimens";
import { fakeDevice, fakeSurface, installGpuFlags } from "./fake-gpu";
import { fakePage } from "./fake-page";
import { mountLayer } from "./layer-mount";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } };
const DAY = themeFrom("light", PALETTE);
const P = DRAWER.pitch;
/** The walnut's CPU half and numbers, from the barrel (`@ice/desk`): what a host and a still read. */
const W = desk as unknown as Record<string, unknown> & typeof desk;
/** The f32 a uniform block holds at a field (and its `k`th component). */
const f32At = (bytes: Uint8Array, byte: number, k = 0): number => new DataView(bytes.buffer, bytes.byteOffset).getFloat32(byte + 4 * k, true);

describe("the walnut's numbers (petition I64 — the wood, the drawer's edge and shadows, the drill)", () => {
  it("the wood is walnut, oiled: its early and late bytes, the latewood's share 0.55, its pores 0.32, rings every 12 px wandering 1.2 rings, the tone and the streaks 0.09, seed 7 at (311, 97); the names bone at 0.92, cut 0.16 deep in relief 0.6", () => {
    expect(W.WALNUT).toMatchObject({
      early: { css: "#6b4d3a" }, late: { css: "#4b3426" }, pore: { css: "#2e1f17" }, ink: { css: "#eee5d5" },
      share: 0.55, pores: 0.32, ring: 12, warp: 1.2, tone: 0.09, streak: 0.09, seed: 7, offset: [311, 97], cover: 0.92, relief: 0.6, cut: 0.16,
    });
  });

  it("the drawer: an eased edge 2 px wide lit at 0.35 of the relief, no rim and no inner shadow; floating, corners 14 and the shadows σ 12 α 0.18 and σ 16 α 0.12 pushed 5", () => {
    expect(W.WOOD_DRAWER).toMatchObject({ edge: 2, edgeLight: 0.35, radius: 14, shadow: { room: { sigma: 12, alpha: 0.18 }, lamp: { sigma: 16, alpha: 0.12, push: 5 } } });
    expect(W.shapeOf).toBeTypeOf("function");
    expect(W.shapeOf({ board: "walnut" })).toEqual({ radius: 14, edge: 2, inner: { alpha: 0, width: 0 }, shadow: { room: { sigma: 12, alpha: 0.18 }, lamp: { sigma: 16, alpha: 0.12, push: 5 } } });
    // the hardboard's, as ever
    expect(W.shapeOf({})).toEqual({ radius: DRAWER.radius, edge: DRAWER.arris, inner: DRAWER.inner, shadow: DRAWER.shadow });
  });

  it("the drill: Ø 7.6 with a 1.4 chamfer, 5 deep, its floor 0.46 … 0.86 by the lamp and 0.70 … 0.92 toward its middle; the first row under the header and its fade (80), half a pitch in from a side", () => {
    expect(W.DRILL).toEqual({ radius: 3.8, chamfer: 1.4, depth: 5, floor: [0.46, 0.86], wall: [0.7, 0.92], top: DRAWER.header + DRAWER.fade, margin: P / 2, air: 2 });
  });
});

describe("the wood's lattice (tray/wood.ts — wood.wgsl's arithmetic on the CPU)", () => {
  it("reads every band on a lattice of n/d cells a pitch — the reference's own frequencies, a CSS px down the board as a fraction", () => {
    expect(W.woodBands).toBeTypeOf("function");
    expect(W.woodBands(12, P)).toEqual({
      drift: { x: 0.0013, n: 4, d: 25 }, drift3: { x: 0.0052, n: 12, d: 25 }, ringNoise: { x: 0.0007, n: 23, d: 30 }, rings: { x: 0, n: 10, d: 3 },
      streak: { x: 0.004, n: 48, d: 5 }, tone: { x: 0.0016, n: 7, d: 50 }, pores: { x: 0.07, n: 50, d: 1 },
    });
  });

  it("carries each band exactly: d rows further down a band is n cells further at the very same fraction — 10⁶ and 2²⁸ rows down", () => {
    expect(W.woodY).toBeTypeOf("function");
    const bands = Object.values(W.woodBands(12, P));
    for (const b of bands) {
      for (const m of [1, 1_000_000, 2 ** 28 / 64]) {
        for (const [R, fy, off] of [[0, 0.1, 97], [3, 0.55, 97 - 13.25], [-2, 0.9, 120.5], [11, 0, 84]] as const) {
          const near = W.woodY(R, fy, off, b, P);
          const far = W.woodY(R + m * b.d, fy, off, b, P);
          expect(far.i - near.i).toBe(m * b.n);
          expect(far.f).toBe(near.f);
        }
      }
    }
  });

  it("is continuous down the board: across a row's boundary a band's cell and fraction run on", () => {
    expect(W.woodBands).toBeTypeOf("function");
    for (const b of Object.values(W.woodBands(12, P))) {
      const before = W.woodY(1_000_006, 1 - 2 ** -20, 97, b, P);
      const after = W.woodY(1_000_007, 0, 97, b, P);
      expect(Math.abs(after.i + after.f - (before.i + before.f))).toBeLessThan(1e-4 * b.n);
    }
  });

  it("a scroll of Δ moves the wood by Δ: under a pixel, the wood that was Δ px lower — at any depth, to the ninth digit", () => {
    expect(W.woodAt).toBeTypeOf("function");
    const texels = hashTexels();
    for (const S of [0, 13.3, 1e6 * P + 5.5]) {
      for (const d of [1, 17, 40, 123.25]) {
        for (const [x, y] of [[-300.5, 3.5], [0, 120], [212.25, 351]] as const) {
          const moved = pointAt(0, y, P, carry(S + d, P));
          const there = pointAt(0, y + d, P, carry(S, P));
          // the two carries split the same depth into whole rows and a fraction apart (a million rows down, a double's fraction of
          // the row holds ~10 digits), so they agree to the ninth — a byte of the face is 1/255
          const a = W.woodAt(texels, x, moved.R, moved.fy, 0.5);
          const b = W.woodAt(texels, x, there.R, there.fy, 0.5);
          for (let i = 0; i < 3; i++) expect(Math.abs((a[i] as number) - (b[i] as number))).toBeLessThan(1e-9);
        }
      }
    }
  });

  it("is walnut lit flat: its bytes stay between the pores' and the earlywood's, darker where the latewood runs — never the hardboard's", () => {
    expect(W.woodAt).toBeTypeOf("function");
    const texels = hashTexels();
    expect(texels.length).toBe(HASH_SIZE * HASH_SIZE * 4);
    const early = rgb("#6b4d3a");
    const pore = rgb("#2e1f17");
    let sum = 0;
    let n = 0;
    for (let y = 0; y < 200; y += 3) {
      for (let x = -400; x < 400; x += 7) {
        const pt = pointAt(0, y, P, carry(0, P));
        const c = W.woodAt(texels, x, pt.R, pt.fy, 0.5) as readonly [number, number, number];
        for (let i = 0; i < 3; i++) {
          expect(c[i]).toBeGreaterThanOrEqual(Math.min(pore[i] as number, early[i] as number) * 0.8 - 1e-9);
          expect(c[i]).toBeLessThanOrEqual((early[i] as number) * 1.25 + 1e-9);
        }
        sum += c[0];
        n += 1;
      }
    }
    expect(sum / n).toBeLessThan(TRAY_LOOK.faceSrgb[0] * 0.6);
  });

  it("finds a point's nearest hole on the square grid — its column from the centre line, its row the carry's, its centre at the row's middle — and drills by the board's law", () => {
    expect(W.woodHole).toBeTypeOf("function");
    expect(W.woodHole(0, 5, 0.5, P)).toEqual({ col: 0, row: 5, dx: 0, dy: 0 });
    expect(W.woodHole(-61, 9, 0.2, P)).toEqual({ col: -2, row: 9, dx: 19, dy: -12 });
    expect(W.woodHole(19.9, 1e6, 0.99, P)).toEqual({ col: 0, row: 1e6, dx: 19.9, dy: 19.6 });
    expect(W.woodHole(20, 0, 0, P).col).toBe(1);   // half up, never `round`'s ties to even
    // the first drilled row: its centre at or below the header and its fade (80 px from the board's top at scroll 0) — row 2
    expect(W.woodDrilled({ col: 0, row: 1 }, 1120, P)).toBe(false);
    expect(W.woodDrilled({ col: 0, row: 2 }, 1120, P)).toBe(true);
    expect(W.woodDrilled({ col: 0, row: 1e6 }, 1120, P)).toBe(true);
    // half a pitch in from each side of a board that floats: 1120 wide, the outermost centres ±540
    expect(W.woodDrilled({ col: 13, row: 4 }, 1120, P)).toBe(true);
    expect(W.woodDrilled({ col: -13, row: 4 }, 1120, P)).toBe(true);
    expect(W.woodDrilled({ col: 14, row: 4 }, 1120, P)).toBe(false);
    const wgsl = readFileSync(resolve(import.meta.dirname, "../shaders/tray/wood.wgsl"), "utf8");
    expect(wgsl).not.toMatch(/\bround\s*\(/);
  });
});

describe("the walnut's program (tray/shaders.ts)", () => {
  it("is made beside the hardboard's when the mount asks — the kit, the tray's record and the wood's, tray.wgsl by name, the hardboard's entry for its layout and quads", () => {
    expect(Object.values(TRAY_SHADER_FILES).filter((f) => !f.startsWith("tray/"))).toEqual([]);
    const c = trayShaders(shaderText, { walnut: true }) as ReturnType<typeof trayShaders> & { walnut?: Parameters<typeof compose>[0] };
    expect(c.walnut).toBeDefined();
    const w = c.walnut as Parameters<typeof compose>[0];
    expect((w.structs ?? []).map((s) => s.name)).toEqual(["MatUniforms", "TrayUniforms", "WoodUniforms", "TrayName"]);
    expect((w.modules ?? []).map((m) => m.label)).toEqual([KIT_WGSL_FILES.sdf, KIT_WGSL_FILES.light, "tray/tray.wgsl", "tray/wood.wgsl"]);
    // a module declares no binding (engine/shader.ts), so the hardboard's entry is laid first in the walnut's, token for token
    const files = shaderText({ trayPass: "tray/tray-pass.wgsl", woodPass: "tray/wood-pass.wgsl" });
    expect(w.entry.label).toBe("tray/tray-pass.wgsl + tray/wood-pass.wgsl");
    expect(w.entry.text).toBe(`${files.trayPass}\n${files.woodPass}`);
    expect(() => compose(w)).not.toThrow();
  });

  it("leaves the hardboard's program as it was, byte for byte — asked for or not, the walnut's is a text of its own", () => {
    const plain = compose(trayShaders(shaderText));
    const { walnut: _walnut, ...board } = trayShaders(shaderText, { walnut: true }) as ReturnType<typeof trayShaders> & { walnut?: unknown };
    expect(compose(board).code).toBe(plain.code);
    expect("walnut" in trayShaders(shaderText)).toBe(false);
  });
});

describe("the walnut board on a fake device (tray/pass.ts)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  async function mount(walnut = true) {
    const log: string[] = [];
    const { device } = fakeDevice(log);
    const writes: { label: string; bytes: Uint8Array }[] = [];
    (device.queue as { writeBuffer: unknown }).writeBuffer = (buf: { label: string }, _off: number, data: Uint8Array) => { writes.push({ label: buf.label, bytes: new Uint8Array(data) }); };
    const ground = await Ground.create({ device, surface: fakeSurface(2400, 1600), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds: [], tray: trayShaders(shaderText, { walnut }) });
    const view = { camX: 0, camY: 0, zoom: 1, width: 1200, height: 800, dpr: 2 };
    const frame = (tray: GroundFrameInputs["tray"]): GroundFrameInputs => ({ view, theme: DAY, ...(tray !== undefined ? { tray } : {}) });
    const last = (label: string): Uint8Array => { const w = writes.filter((x) => x.label === label).at(-1); if (w === undefined) throw new Error(`no upload to ${label}`); return w.bytes; };
    return { ground, log, writes, frame, last };
  }

  it("draws a walnut frame with the walnut's program — its board, then its veil, one quad each — and a hardboard frame with the hardboard's, on one ground", async () => {
    const { ground, log, frame } = await mount();
    ground.render(frame({ p: 1, scroll: 0, board: "walnut" } as GroundFrameInputs["tray"]));
    const at = log.indexOf("debug tray/walnut");
    expect(at).toBeGreaterThanOrEqual(0);
    expect(log.slice(at, at + 11)).toEqual(["debug tray/walnut", "pipeline tray/walnut", "group 0 tray/walnut", "draw 6,1,0,0", "debug end", "scissor 0,0,2400,1600",
      "debug tray/walnut/veil", "pipeline tray/walnut/veil", "group 0 tray/walnut", "draw 6,1,0,0", "debug end"]);
    expect(log.some((l) => l.includes("tray/pegboard"))).toBe(false);
    expect(ground.tray?.laid).toMatchObject({ board: "walnut", edge: 2 });
    log.length = 0;
    ground.render(frame({ p: 1, scroll: 0 }));
    expect(log.filter((l) => l.startsWith("pipeline tray/"))).toEqual(["pipeline tray/pegboard", "pipeline tray/pegboard/veil"]);
  });

  it("carries the walnut's shape and shadows in the tray's block, and its wood, drill and carry in its own — uploaded only when they move", async () => {
    const { ground, frame, writes, last } = await mount();
    ground.render(frame({ p: 1, scroll: 1e6 * P + 17, board: "walnut" } as GroundFrameInputs["tray"]));
    const t = last("tray/pegboard/uniforms");
    const S = TrayUniforms.slots;
    expect([0, 1, 2, 3].map((k) => f32At(t, S.shape.byte, k))).toEqual([14, 2, 0, 0]);
    expect([0, 1].map((k) => f32At(t, S.room.byte, k))).toEqual([12, Math.fround(0.18)]);
    const L = TRAY_LOOK.lamp;
    const g = Math.hypot(L[0], L[1]);
    expect([0, 1, 2, 3].map((k) => f32At(t, S.shadow.byte, k))).toEqual([16, Math.fround(0.12), Math.fround((-L[0] / g) * 5), Math.fround((-L[1] / g) * 5)]);
    expect(new DataView(t.buffer).getInt32(S.rowBase.byte, true)).toBe(1e6);
    const WU = (trayLayout as Record<string, unknown>).WoodUniforms as typeof TrayUniforms | undefined;
    expect(WU).toBeDefined();
    const w = last("tray/walnut/uniforms");
    const WS = (WU as unknown as { slots: Record<string, { byte: number }> }).slots;
    const early = rgb("#6b4d3a");
    expect([0, 1, 2, 3].map((k) => f32At(w, WS.early?.byte ?? -1, k))).toEqual([...early.map(Math.fround), 12]);
    expect([0, 1, 2, 3].map((k) => f32At(w, WS.drill?.byte ?? -1, k))).toEqual([Math.fround(3.8), Math.fround(1.4), 5, 2]);
    expect(f32At(w, WS.drill2?.byte ?? -1, 0)).toBe(20);   // floating: half a pitch in from each side
    const n = writes.filter((x) => x.label === "tray/walnut/uniforms").length;
    ground.render(frame({ p: 1, scroll: 1e6 * P + 17, board: "walnut" } as GroundFrameInputs["tray"]));
    expect(writes.filter((x) => x.label === "tray/walnut/uniforms").length).toBe(n);
  });

  it("refuses a walnut frame on a ground made without the walnut's program, by its reason", async () => {
    const { ground, frame } = await mount(false);
    expect(() => ground.render(frame({ p: 1, scroll: 0, board: "walnut" } as GroundFrameInputs["tray"]))).toThrow(/walnut/);
  });
});

describe("the walnut's edge under the header (the flux, the face's clip, the veil's law)", () => {
  it("lays the header 48 under the walnut's 2 px edge: core is told the head, the face's clip starts there, the content shows from there", () => {
    const f = createTrayFlux({ board: "walnut" } as Parameters<typeof createTrayFlux>[0]);
    f.read({ open: true, scroll: 0, stretch: 0 });
    f.step(0, 1200, 800);
    expect(f.step(400, 1200, 800)).toEqual({ p: 1, scroll: 0, board: "walnut" });
    expect(f.frame()?.head).toBe(2 + DRAWER.header);
    expect(W.shapeOf).toBeTypeOf("function");
    const shape = W.shapeOf({ board: "walnut" });
    const rect = drawerRect(1200, 800, 1);
    const clip = (faceClip as (...a: unknown[]) => ReturnType<typeof faceClip>)(rect, 800, 0, shape);
    expect(clip.cy - clip.hy).toBe(rect.y + 2 + DRAWER.header);
    expect(clip.hx).toBe(rect.w / 2 - 2);
    expect(clip.r).toBe(14 - 2);
    const shown = contentShown as (...a: unknown[]) => number;
    expect(shown(rect, rect.y + 2 + DRAWER.header, 0, DRAWER.fade, shape)).toBe(0);
    expect(shown(rect, rect.y + 2 + DRAWER.header + DRAWER.fade, 0, DRAWER.fade, shape)).toBe(1);
  });
});

describe("the mount (deskLayer({ tray: { board } }))", () => {
  it("draws the board the host names: the walnut's program made at the mount, its board and veil drawn when the drawer comes out", async () => {
    const m = await mountLayer([], { w: 1200, h: 800, dpr: 1 }, { tray: { board: "walnut" } as never });
    try {
      m.toSleep();
      m.log.length = 0;
      m.handle.tray.open();
      m.toSleep();
      expect(m.log).toContain("pipeline tray/walnut");
      expect(m.log).toContain("pipeline tray/walnut/veil");
      expect(m.log.some((l) => l.includes("tray/pegboard"))).toBe(false);
    } finally { m.dispose(); }
  });

  it("refuses a board it does not know, by its name, before it touches the page", () => {
    for (const board of ["oak", 1, ""]) {
      const ce = createCanvasEngine({});
      const page = fakePage();
      expect(() => deskLayer({ theme: DAY, palette: PALETTE, tray: { board } as never })({ host: { container: page.container } as never, world: ce.world })).toThrow("tray.board");
      expect(page.children).toEqual([]);
      ce.dispose();
    }
  });
});
