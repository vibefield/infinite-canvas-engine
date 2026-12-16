// THE KEPT COPY ON A DESK LAYER (petition I63-d, 2026-12-04): a host's pass due, and nothing of the desk's own picture moved since its
// last whole frame — the frame is the kept copy, the hosts and the marks: no build, no kind's `prepare`, one submit, and the layer says
// so (`stats().frame.kept`, `stats().kept`, `perf().kept`). On a desk layer as a host mounts it (test/layer-mount.ts: a fake device whose
// passes log what they are told, the engine's frame gate stepped as the sleeping loop steps it), over a sheet kind of the test's own:
//  1. A HOST-ONLY FRAME: the first after a whole frame MAKES the copy (its kinds prepared again, no build), the next ones USE it.
//  2. STALE BY EVERYTHING THE PICTURE READS (every input the desk's own picture reads, one row each): the frame a change lands in is
//     whole, and the next host-only frame makes a NEW copy.
//  3. ONLY THE PLAIN FRAME: in hand every frame is whole; a capture is drawn as before and the next host-only frame makes the copy again.
//  4. THE TEXTURE'S LIFE: none until a host-only frame; counted in the memory ledger (`kept`); let go once unused for the idle time —
//     its due a registered time (`due(now).kept`), so a sleeping desk lets it go — at a resize, with a lost device; nothing leaks.
//  5. THE WATCH: a host's GPU error on the copy path is its strike (the third makes it `struck`), the layer never `degraded`.
import type { Entity, WidgetType } from "@ice/core";
import { Camera, Position, Viewport } from "@ice/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostPass, HostPassDoor, HostPassProgram } from "../src/host-pass";
import type { DeskLayerHandle } from "../src/host/layer";
import type { KindPass } from "../src/kind";
import type { KindHost, ObjectKind, ObjectRect } from "../src/kinds/world";
import { LAYER_IDLE_MS } from "../src/kit/layer";
import { DEFAULT_GRID } from "../src/mat/grid";
import { DEFAULT_MAT_CONFIG } from "../src/mat/layout";
import { defineObject } from "../src/object";
import { themeFrom } from "../src/theme";
import { type LayerMount, type MountOptions, mountLayer } from "./layer-mount";

/** The sheet kind's prepares, counted; and its desk state's doors, kept for the rows that use them. */
const prepared = { n: 0 };
const kindDoors: { host?: KindHost; wants: boolean } = { wants: false };
/** The kind's prepare throws while this is set (a quarantine's row). */
const faulty = { on: false };
const sheetPass = (): KindPass => ({
  spawn: sheetPass,
  prepare: (_e, _s, records) => { if (faulty.on) throw new Error("the sheet throws on purpose"); prepared.n += 1; return records.length; },
  drawRange: () => {}, dispose: () => {},
});
const SHEET_KIND: ObjectKind<ObjectRect, object> = {
  name: "sheet", stratum: "things", reach: 0, create: async () => sheetPass(), resolve: (c) => c.rect, record: () => ({}), hit: () => null,
  open: { extent: (c) => c.rect },
  local: (host) => { kindDoors.host = host; return { tick: () => { const w = kindDoors.wants; kindDoors.wants = false; return w; }, due: () => (kindDoors.wants ? 0 : Number.POSITIVE_INFINITY) }; },
};
const Sheet: WidgetType = defineObject({ type: "test.sheet", version: 1, props: {}, size: { w: 200, h: 120 }, kind: SHEET_KIND, interaction: { selectable: true, movable: true } });
/** A WGSL the fake device refuses (a validation error raised into the scope open when it is made). */
const BROKEN = "fn host_broken() { nothing_declares_this; }";

/** A host whose pass draws one quad; `gpu` — its prepare raises a GPU validation error; `due` — when it next needs a frame. */
function probeHost(name = "test"): { readonly program: HostPassProgram; gpu: boolean; due: (now: number) => number } {
  const probe = { gpu: false, due: (_now: number) => Number.POSITIVE_INFINITY, program: undefined as unknown as HostPassProgram };
  let device: GPUDevice | undefined;
  const pass: HostPass = {
    prepare() { if (probe.gpu) device?.createShaderModule({ code: BROKEN, label: `host/${name}` }); return 1; },
    draw(p) { p.setPipeline({ label: `host/${name}` } as GPURenderPipeline); p.draw(6, 1, 0, 0); },
    due: (now) => probe.due(now),
    dispose() {},
  };
  probe.program = { name, create: (dev) => { device = dev; return Promise.resolve(pass); } };
  return probe;
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** What the layer says of its frames from the kept copy (petition I63-d) — asserted present, so a layer without it reads red on it. */
interface KeptWord { readonly frames: number; readonly made: number; readonly bytes: number }
const keptOf = (desk: LayerMount): KeptWord => {
  const k = (desk.handle.stats() as unknown as { kept?: KeptWord }).kept;
  expect(k, "the layer's word on its kept copy (stats().kept, petition I63-d)").toBeDefined();
  return k as KeptWord;
};
/** What the last frame drawn was: `made` / `used` from the copy, `whole` without it. */
const lastFrame = (desk: LayerMount): string => (desk.handle.stats().frame as unknown as { kept?: string } | null)?.kept ?? "whole";

const mounts: LayerMount[] = [];
afterEach(() => { for (const m of mounts.splice(0)) m.dispose(); vi.restoreAllMocks(); faulty.on = false; kindDoors.wants = false; });

/** The display's clock (`performance.now()` reads it): each step a 60 Hz frame later, so a spring, a ramp or the hold's lift settles. */
const clock = { t: 0 };

/**
 * A desk with one sheet at rest — `before` told it then, while no host stands — and a host's pass `test` standing, asleep. `tick`: one
 * step a frame later; `rest`: steps until the gate says sleep; `host`: the door's word, as a host's moving mark says it, and a step.
 */
async function deskWithHost(opts: MountOptions = {}, before?: (desk: LayerMount) => void) {
  clock.t = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => clock.t);
  const desk = await mountLayer([Sheet], { w: 1200, h: 800, dpr: 2 }, opts);
  mounts.push(desk);
  const tick = (): boolean => { clock.t += 1000 / 60; return desk.step(); };
  const rest = (cap = 2000): number => { for (let n = 1; n <= cap; n++) if (tick()) return n; return cap + 1; };
  const e = desk.ce.ops.spawnWidget(Sheet.type, { x: 100, y: 100 }) as Entity;
  expect(rest()).toBeLessThan(400);
  before?.(desk);
  const probe = probeHost();
  const api = desk.handle as unknown as { hostPass(p: HostPassProgram): HostPassDoor };
  const door = api.hostPass(probe.program);
  await settle();
  expect(rest()).toBeLessThan(400);
  const host = (): void => { door.wake(); tick(); };
  return { desk, e, door, probe, host, tick, rest };
}

describe("the kept copy on a desk layer (petition I63-d)", () => {
  it("A HOST-ONLY FRAME: the first after a whole frame makes the copy (its kinds prepared again, no build), the next use it — no build, no kind's prepare, one submit each", async () => {
    const { desk, host } = await deskWithHost();
    host();   // (the host's own first frame — made ready — may already have made it)
    host();
    expect(lastFrame(desk)).toBe("used");
    for (let i = 0; i < 3; i++) {
      const before = { redraws: desk.handle.redraws(), totals: desk.handle.stats().totals, prepared: prepared.n, submits: desk.gpu.queue.submits, kept: keptOf(desk).frames, log: desk.log.length };
      host();
      expect(lastFrame(desk)).toBe("used");
      expect(desk.handle.redraws(), "no whole frame").toBe(before.redraws);
      expect(desk.handle.stats().totals, "no build").toEqual(before.totals);
      expect(prepared.n - before.prepared, "no kind's prepare").toBe(0);
      expect(desk.gpu.queue.submits - before.submits, "one submit").toBe(1);
      expect(keptOf(desk).frames - before.kept).toBe(1);
      const log = desk.log.slice(before.log);
      expect(log.filter((l) => l.startsWith("pass ")), log.join("\n")).toEqual(["pass ground"]);
      expect(log.filter((l) => l.startsWith("pipeline "))).toEqual(["pipeline kept/lay", "pipeline host/test"]);
    }
    // the desk's own perf counts it a frame, and a kept one
    const perf = desk.handle.perf() as unknown as { kept?: number; keptMs?: number; frames: number };
    expect(perf.kept).toBeGreaterThanOrEqual(4);
    expect(perf.keptMs).toBeGreaterThanOrEqual(0);
  });

  it("…the frame that makes it: after a whole frame, the next host-only frame prepares the kinds once (the same records, no build) and draws `kept` then `ground`", async () => {
    const { desk, e, host } = await deskWithHost();
    host();
    desk.ce.world.edit(e).set(Position, { x: 140, y: 100 });
    desk.step();
    expect(lastFrame(desk)).toBe("whole");
    const before = { redraws: desk.handle.redraws(), totals: desk.handle.stats().totals, prepared: prepared.n, made: keptOf(desk).made, log: desk.log.length };
    host();
    expect(lastFrame(desk)).toBe("made");
    expect(keptOf(desk).made - before.made).toBe(1);
    expect(desk.handle.redraws()).toBe(before.redraws);
    expect(desk.handle.stats().totals).toEqual(before.totals);
    expect(prepared.n - before.prepared).toBe(1);
    expect(desk.log.slice(before.log).filter((l) => l.startsWith("pass "))).toEqual(["pass kept", "pass ground"]);
  });

  /** Each input of the desk's own picture (reflector.ts's dirt, ground.ts's own belt): its change, made between two host-only frames. */
  const inputs: [string, (d: Awaited<ReturnType<typeof deskWithHost>>) => void | Promise<void>][] = [
    ["1 · an object's place — a journaled world write", ({ desk, e }) => { desk.ce.world.edit(e).set(Position, { x: 160, y: 120 }); }],
    ["3 · an object despawned", ({ desk, e, tick }) => { desk.ce.ops.setSelection([e]); tick(); desk.ce.ops.deleteSelection(); }],
    ["4 · the sibling order", ({ desk, e, tick }) => { desk.ce.ops.spawnWidget(Sheet.type, { x: 120, y: 110 }); tick(); tick(); desk.ce.ops.reorder([e], "top"); }],
    ["6 · the marks' facts: the selection", ({ desk, e }) => { desk.ce.ops.setSelection([e]); }],
    ["7 · a record remade (a raster landed — `KindHost.remake`)", ({ e }) => { kindDoors.host?.remake?.(e); }],
    ["7 · an asset pinned", ({ desk, e }) => { desk.handle.pinAsset(e, { picture: 1 }); }],
    ["7 · a spring pinned", ({ desk, e }) => { desk.handle.pinFlux(e, { lift: 0.5 }); }],
    ["8 · the camera", ({ desk }) => { desk.ce.world.setResource(Camera, { x: 12, y: -8, zoom: 1.25, gesturing: false }); }],
    ["9 · the viewport's size", ({ desk }) => { desk.ce.world.setResource(Viewport, { w: 1100, h: 800, dpr: 2 }); }],
    ["9 · the pixel ratio", ({ desk }) => { desk.ce.world.setResource(Viewport, { w: 1200, h: 800, dpr: 1.5 }); }],
    ["12 · the wind live", ({ desk }) => { desk.handle.setAmbient("live"); }],
    ["13 · the mat frame moved with the wind still (the tilt's snap: no wake, `live` false)", ({ desk }) => {
      const amb = desk.handle.ambient();
      const step = amb.step.bind(amb);
      // from this step on the gobo's matrix stands a hair off the last frame's — moved once, and still
      vi.spyOn(amb, "step").mockImplementation((dt, now, pointer) => {
        const r = step(dt, now, pointer);
        return { frame: { ...r.frame, goboMatrix: r.frame.goboMatrix.map((v, i) => (i === 0 ? v + 1e-3 : v)) }, live: false };
      });
    }],
    ["14 · the theme", ({ desk }) => { desk.handle.setTheme(themeFrom("dark", { canvasBg: { token: "--bg", css: "#101010" }, select: { token: "--sel", css: "#3080ff" } })); }],
    ["15 · the grid: the mat's config", ({ desk }) => { desk.handle.configureMat({ ruler: { ...DEFAULT_MAT_CONFIG.ruler, on: true } }); }],
    ["15 · the grid: the fade-in", ({ desk }) => { desk.handle.configureFadeIn([DEFAULT_GRID.fadeIn[0] + 1, DEFAULT_GRID.fadeIn[1] + 1]); }],
    ["16 · a pin: the mat's noise", ({ desk }) => { desk.handle.setNoise(new Uint8Array(128 * 128 * 4)); }],
    ["16 · a pin: the live insides off", ({ desk }) => { desk.handle.setPortals(false); }],
    ["16 · a pin: the springs frozen", ({ desk }) => { desk.handle.freeze(true); }],
    ["16 · a pin: the ambient pinned", ({ desk }) => { desk.handle.pinMat({ time: 3, goboTime: 2 }); }],
    ["17 · the ambient's mode", ({ desk }) => { desk.handle.setAmbient("idle"); }],
    ["18 · a kind's tick that wants a frame", ({ desk }) => { kindDoors.wants = true; desk.ce.engine.frame.wake("test:kind"); }],
    ["18 · a live face's redraw (`KindHost.redraw`)", () => { kindDoors.host?.redraw?.(); }],
    ["19 · the drawer's own word", ({ desk }) => { desk.handle.tray.open(); }],
    ["22 · a kind quarantined (its objects the missing face from now on)", ({ desk, e, tick }) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "error").mockImplementation(() => {});
      faulty.on = true;
      // three whole frames, each the kind's strike; struck the third, it goes missing at the next flush's head
      for (let i = 0; i < 3; i++) { desk.ce.world.edit(e).set(Position, { x: 100 + i, y: 100 }); tick(); }
      expect(desk.handle.status().faults?.map((f) => f.kind)).toEqual(["sheet"]);
    }],
  ];

  for (const [what, change] of inputs) {
    it(`STALE · ${what}: the frame it lands in is whole, and the next host-only frame makes a NEW copy`, async () => {
      const d = await deskWithHost();
      const { desk, host, rest } = d;
      host();
      host();
      expect(lastFrame(desk)).toBe("used");
      const made = keptOf(desk).made;
      const redraws = desk.handle.redraws();
      await change(d);
      host();
      expect(desk.handle.redraws(), "a whole frame").toBeGreaterThan(redraws);
      expect(lastFrame(desk)).toBe("whole");
      // the desk settles (a ramp, a spring; the wind stilled again), then the host alone moves: a new copy
      if (what.startsWith("12") || what.startsWith("17")) desk.handle.setAmbient("still");
      expect(rest()).toBeLessThan(2000);
      faulty.on = false;
      host();
      if (desk.handle.tray.isOpen()) { expect(lastFrame(desk), "the drawer drawing: whole").toBe("whole"); return; }
      expect(lastFrame(desk)).toBe("made");
      expect(keptOf(desk).made).toBe(made + 1);
      host();
      expect(lastFrame(desk)).toBe("used");
    });
  }

  it("ONLY THE PLAIN FRAME · in hand: every frame is whole, a host standing; put down, the next host-only frame makes a new copy", async () => {
    const { desk, e, host, tick, rest } = await deskWithHost();
    host();
    desk.ce.ops.open(e);
    for (let i = 0; i < 40 && desk.handle.hand() === undefined; i++) tick();
    expect(desk.handle.hand()).toBeDefined();
    const made = keptOf(desk).made;
    for (let i = 0; i < 5; i++) { host(); expect(lastFrame(desk), "held").toBe("whole"); }
    expect(rest()).toBeLessThan(2000);
    for (let i = 0; i < 3; i++) { host(); expect(lastFrame(desk), "held, at rest").toBe("whole"); }
    expect(keptOf(desk).made).toBe(made);
    desk.ce.ops.putDown();
    expect(rest()).toBeLessThan(2000);
    host();
    expect(lastFrame(desk)).toBe("made");
  });

  it("ONLY THE PLAIN FRAME · a capture is drawn as before (no copy laid in it), and the next host-only frame makes the copy again", async () => {
    const { desk, host } = await deskWithHost();
    host();
    host();
    const made = keptOf(desk).made;
    const from = desk.log.length;
    await desk.handle.capture().catch(() => undefined);
    const shot = desk.log.slice(from);
    expect(shot.filter((l) => l.startsWith("pass ")), shot.join("\n")).toEqual(["pass ground"]);
    expect(shot.includes("pipeline kept/lay"), "the capture lays no copy").toBe(false);
    host();
    expect(lastFrame(desk)).toBe("made");
    expect(keptOf(desk).made).toBe(made + 1);
  });

  it("THE TEXTURE: none until a host-only frame; counted in the memory ledger; let go once unused for the idle time — a registered time, so a sleeping desk lets it go", async () => {
    const seen: { row?: unknown; due?: number } = {};
    const row = (desk: LayerMount): { bytes: number; textures: number } | undefined => desk.handle.gpuMemory()?.read().byLabel.kept;
    const dueOf = (desk: LayerMount): number => (desk.handle.due(performance.now()) as unknown as { kept?: number }).kept ?? Number.NaN;
    const { desk, host, tick } = await deskWithHost({ gpuLedger: true }, (d) => { seen.row = row(d); seen.due = dueOf(d); });
    const due = (): number => dueOf(desk);
    expect(seen.row, "no copy before a host's pass").toBeUndefined();
    expect(seen.due).toBe(Number.POSITIVE_INFINITY);
    host();
    host();
    expect(row(desk)).toEqual({ bytes: 2400 * 1600 * 4, textures: 1, buffers: 0 });
    expect(keptOf(desk).bytes).toBe(2400 * 1600 * 4);
    const usedAt = due() - LAYER_IDLE_MS;
    expect(Number.isFinite(usedAt)).toBe(true);
    expect(desk.handle.due(performance.now()).at, "the desk is due when it lets the copy go").toBeLessThanOrEqual(due());
    // the clock at the let-go: the step the loop takes for it lets the copy go
    clock.t = due();
    desk.step();
    expect(row(desk)?.textures ?? 0).toBe(0);
    expect(keptOf(desk).bytes).toBe(0);
    expect(due()).toBe(Number.POSITIVE_INFINITY);
    // NOTHING LEAKS: twenty rounds of a whole frame and two host-only frames hold one copy at most
    for (let i = 0; i < 20; i++) {
      desk.ce.world.setResource(Camera, { x: i, y: 0, zoom: 1, gesturing: false });
      tick();
      host();
      host();
      expect(row(desk)?.textures).toBe(1);
    }
    const ledger = desk.handle.gpuMemory()?.read();
    expect(ledger?.byLabel.kept?.textures).toBe(1);
  });

  it("THE TEXTURE · at a resize the old copy is let go with the whole frame at the new size; with a lost device the layer ends and it is let go", async () => {
    let lose: (info: GPUDeviceLostInfo) => void = () => {};
    const lost = new Promise<GPUDeviceLostInfo>((r) => { lose = r; });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { desk, host, tick, rest } = await deskWithHost({ gpuLedger: true, lost });
    const row = (): { bytes: number; textures: number } | undefined => desk.handle.gpuMemory()?.read().byLabel.kept;
    host();
    host();
    expect(row()?.bytes).toBe(2400 * 1600 * 4);
    desk.ce.world.setResource(Viewport, { w: 1000, h: 700, dpr: 2 });
    tick();
    expect(row()?.textures ?? 0, "let go at the resize").toBe(0);
    expect(rest()).toBeLessThan(400);
    host();
    expect(row()?.bytes).toBe(2000 * 1400 * 4);
    lose({ reason: "unknown", message: "the test lost it" } as GPUDeviceLostInfo);
    await settle();
    await settle();
    expect(row()?.textures ?? 0, "let go with the lost device").toBe(0);
  });

  it("THE LOOP'S QUIET STEP (measured, not changed): a step with the desk awake and nothing due draws and submits nothing; its main-thread cost beside a frame from the copy and a whole one", async () => {
    const { desk, e, probe, tick } = await deskWithHost();
    for (let i = 0; i < 40; i++) desk.ce.ops.spawnWidget(Sheet.type, { x: 300 + (i % 8) * 90, y: 100 + Math.floor(i / 8) * 80 });
    tick();
    const wall = (): number => Number(process.hrtime.bigint()) / 1e6;
    const timed = (n: number, before: () => void): { ms: number; submits: number; drawn: number } => {
      let ms = 0;
      const submits = desk.gpu.queue.submits;
      const drawn = desk.handle.redraws() + keptOf(desk).frames;
      for (let i = 0; i < n; i++) { before(); const t0 = wall(); tick(); ms += wall() - t0; }
      return { ms: ms / n, submits: desk.gpu.queue.submits - submits, drawn: desk.handle.redraws() + keptOf(desk).frames - drawn };
    };
    for (let i = 0; i < 20; i++) tick();   // warm
    // quiet: the host due later, nothing of the desk moved — the loop steps (it is inside SLEEP_TAIL of a due, frame-control.ts), nothing drawn
    probe.due = () => clock.t + 1e6;
    const quiet = timed(300, () => {});
    expect(quiet.submits).toBe(0);
    expect(quiet.drawn).toBe(0);
    // a frame from the copy: the host due now, every step
    probe.due = (now) => now;
    const copy = timed(300, () => {});
    expect(copy.submits).toBe(300);
    expect(lastFrame(desk)).toBe("used");
    // a whole frame: an object moved every step
    probe.due = () => Number.POSITIVE_INFINITY;
    let x = 100;
    const whole = timed(300, () => { x += 1; desk.ce.world.edit(e).set(Position, { x, y: 100 }); });
    expect(whole.drawn).toBe(300);
    console.log(`[kept] main thread a step, fake device, 41 sheets (the engine's step: core's systems, the desk's flush): quiet ${(quiet.ms * 1000).toFixed(1)} µs · from the copy ${(copy.ms * 1000).toFixed(1)} µs · whole ${(whole.ms * 1000).toFixed(1)} µs`);
  });

  it("THE WATCH: a host's GPU error on the copy path is its own strike — the third makes it `struck`; the layer never `degraded`, the kinds unasked", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { desk, door, probe, host } = await deskWithHost({ refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined), uncaptured: true });
    host();
    host();
    const told: string[] = [];
    door.onStatus((state, reason) => { told.push(reason === undefined ? state : `${state}: ${reason}`); });
    probe.gpu = true;
    const before = prepared.n;
    for (let i = 0; i < 3 && door.status() === "ready"; i++) { host(); expect(lastFrame(desk)).not.toBe("whole"); await settle(); }
    desk.step();
    expect(told.at(-1)).toBe("struck: its `prepare` threw (strike 3 of 3): a GPU error in its own scope — GPUValidationError: Error while parsing WGSL: unresolved value 'nothing_declares_this'");
    expect(desk.handle.status()).toEqual({ state: "ready" });
    expect(prepared.n, "no kind asked on the copy path").toBe(before);
    expect((desk.handle.due(performance.now()) as unknown as { hosts: Record<string, number> }).hosts, "a struck host is no row").toEqual({});
  });
});
