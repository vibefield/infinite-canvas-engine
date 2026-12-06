// A HOST'S OVER PASS ON A DESK LAYER (petition I65, 2026-12-06): `DeskLayerHandle.overPass(program)` and the door it hands back — on a
// desk layer as a host mounts it (test/layer-mount.ts: a fake device whose passes log what they are told, the engine's frame gate
// stepped as the sleeping loop steps it), over a sheet kind of the test's own, a probe over pass and, where a row needs one, a host's
// pass under it:
//  1. THE DOOR'S LIFE: `pending` until the ground is here, made once on the desk's device, the frame's format and the root's mat, then
//     `ready` and drawn from the next frame (a sleeping loop woken, `desk:over`); a name unique among a host's passes, under and over;
//     `refused` at create; `due(now).overs` names it; its door's `wake` draws one frame; removed, the layer disposed, the device lost —
//     `ended`, disposed once.
//  2. ONLY THE OVER PASS MOVED (rule 5): its wake alone lays the texture again — no build, no kind's or host's prepare, one submit —
//     and every input beneath (the kept copy's list, a host's wake, the hand) draws the texture again in the frame it lands in.
//  3. THE KEPT COPY STANDS (rule 6): a host-only frame is the kept copy laid into the texture, the over pass over it.
//  4. ONLY THE PRESENTED FRAME (rule 7): a capture asks no over pass; in hand the presented pass gets it, the copy and the hand never.
//  5. TODAY'S FRAME (rule 4): one that answers 0 rests — every frame after its first is today's until it is woken.
//  6. THE TEXTURE (rule 8): in the memory ledger (`over`), let go at its idle time (a registered time, `due(now).beneath`), at a
//     resize, with the last over pass removed, with a lost device; nothing leaks.
//  7. THE WATCH (rule 9): a throw in `prepare`, in `draw`, a GPU error in its own pass — the third ends it, the next frame is today's,
//     the layer never `degraded`, no kind struck.
//  8. THE NUMBERS (node, the fake device): a step's main-thread cost, whole and from the kept copy, without and with an over pass, and
//     a step in which only the over pass moved.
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
const BROKEN = "fn over_broken() { nothing_declares_this; }";

/** An over pass's frame, pass and program as this test reads them (petition I65 — `OverFrame`, `OverPass`, `OverPassProgram`). */
interface OverFrameSeen {
  readonly now: number;
  readonly view: { readonly camX: number; readonly camY: number; readonly zoom: number; readonly dpr: number };
  readonly size: { readonly w: number; readonly h: number };
  readonly beneath: GPUTextureView;
}
interface OverPassSeen { prepare(encoder: GPUCommandEncoder, frame: OverFrameSeen): number; draw(pass: GPURenderPassEncoder): void; due?(now: number): number; dispose(): void }
interface OverProgramSeen { readonly name: string; create(device: GPUDevice, format: GPUTextureFormat, mat: unknown): Promise<OverPassSeen> }

/** A probe over pass: what it was made with and told; what it answers and does when asked. */
interface OverProbe {
  readonly program: OverProgramSeen;
  readonly made: { readonly device: GPUDevice; readonly format: GPUTextureFormat; readonly mat: unknown }[];
  readonly frames: OverFrameSeen[];
  disposed: number;
  answer: number;
  due: ((now: number) => number) | undefined;
  create?: "throw" | "reject" | "gpu" | undefined;
  /** A call that throws on purpose every time (`gpu`: a GPU validation error raised inside a pass of its own, in its prepare). */
  throws?: "prepare" | "draw" | "gpu" | undefined;
  inside?: (() => void) | undefined;
}
function overProbe(name = "top"): OverProbe {
  const probe: OverProbe = { made: [], frames: [], disposed: 0, answer: 1, due: undefined, program: undefined as unknown as OverProgramSeen };
  let device: GPUDevice | undefined;
  const pass: OverPassSeen = {
    prepare(encoder, frame) {
      probe.frames.push(frame);
      probe.inside?.();
      if (probe.throws === "prepare") throw new Error(`${name}: its prepare throws on purpose`);
      if (probe.throws === "gpu") {
        const own = encoder.beginRenderPass({ label: `${name}/own`, colorAttachments: [{ view: { label: `${name}/own view` } as unknown as GPUTextureView, loadOp: "clear", storeOp: "store" }] });
        device?.createShaderModule({ code: BROKEN, label: `over/${name}` });
        own.end();
      }
      return probe.answer;
    },
    draw(p) {
      if (probe.throws === "draw") throw new Error(`${name}: its draw throws on purpose`);
      p.setPipeline({ label: `over/${name}` } as GPURenderPipeline);
      p.draw(3);
    },
    due: (now) => (probe.due === undefined ? Number.POSITIVE_INFINITY : probe.due(now)),
    dispose() { probe.disposed += 1; },
  };
  (probe as { program: OverProgramSeen }).program = {
    name,
    create(dev, format, mat) {
      device = dev;
      probe.made.push({ device: dev, format, mat });
      if (probe.create === "throw") throw new Error(`${name}: its create throws on purpose`);
      if (probe.create === "reject") return Promise.reject(new Error(`${name}: its create rejects on purpose`));
      if (probe.create === "gpu") dev.createShaderModule({ code: BROKEN, label: `over/${name}` });
      return Promise.resolve(pass);
    },
  };
  return probe;
}

/** A host's pass under the over pass (petition I63): its prepares counted. */
function hostProbe(name = "mid"): { readonly program: HostPassProgram; asked: number } {
  const probe = { asked: 0, program: undefined as unknown as HostPassProgram };
  const pass: HostPass = { prepare: () => { probe.asked += 1; return 1; }, draw(p) { p.setPipeline({ label: `host/${name}` } as GPURenderPipeline); p.draw(6, 1, 0, 0); }, dispose() {} };
  probe.program = { name, create: () => Promise.resolve(pass) };
  return probe;
}

/** The handle's over pass door (petition I65), its moves told into `told` (`state` or `state: reason`). */
function overDoorOf(handle: DeskLayerHandle, program: OverProgramSeen, told: string[] = []): HostPassDoor {
  const api = handle as unknown as { overPass?: (p: OverProgramSeen) => HostPassDoor };
  expect(typeof api.overPass, "the handle's over pass door (petition I65)").toBe("function");
  const door = (api.overPass as (p: OverProgramSeen) => HostPassDoor)(program);
  door.onStatus((state, reason) => { told.push(reason === undefined ? state : `${state}: ${reason}`); });
  return door;
}

/** What the layer says of the over pass (petition I65): the last frame's word, its counts, its due rows. */
interface OverWord { readonly beneath: "made" | "used"; readonly drawn: number }
const frameOver = (desk: LayerMount): OverWord | undefined => (desk.handle.stats().frame as unknown as { over?: OverWord } | null)?.over;
const frameKept = (desk: LayerMount): string => (desk.handle.stats().frame as unknown as { kept?: string } | null)?.kept ?? "whole";
interface OverCount { readonly frames: number; readonly made: number; readonly bytes: number }
const overCount = (desk: LayerMount): OverCount => {
  const o = (desk.handle.stats() as unknown as { over?: OverCount }).over;
  expect(o, "the layer's word on its over passes (stats().over, petition I65)").toBeDefined();
  return o as OverCount;
};
type Due = ReturnType<DeskLayerHandle["due"]> & { readonly overs?: Readonly<Record<string, number>>; readonly beneath?: number };
/** Every frame a desk drew: whole, from the kept copy (I63-d), and with only its over passes moved (I65). */
const drawnOf = (desk: LayerMount): number => {
  const s = desk.handle.stats() as unknown as { kept?: { frames: number }; over?: { frames: number } };
  return desk.handle.redraws() + (s.kept?.frames ?? 0) + (s.over?.frames ?? 0);
};

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const mounts: LayerMount[] = [];
afterEach(() => { for (const m of mounts.splice(0)) m.dispose(); vi.restoreAllMocks(); faulty.on = false; kindDoors.wants = false; });

/** The display's clock (`performance.now()` reads it): each step a 60 Hz frame later. */
const clock = { t: 0 };

/**
 * A desk with one sheet at rest, a host's pass `mid` under (when asked for) and an over pass `top` standing, asleep. `tick`: one step a
 * frame later; `rest`: steps until the gate says sleep; `over`: the over pass's door's word and a step.
 */
async function deskWithOver(opts: MountOptions = {}, more: { readonly host?: boolean; readonly answer?: number; readonly before?: (desk: LayerMount) => void } = {}) {
  clock.t = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => clock.t);
  const desk = await mountLayer([Sheet], { w: 1200, h: 800, dpr: 2 }, opts);
  mounts.push(desk);
  const tick = (): boolean => { clock.t += 1000 / 60; return desk.step(); };
  const rest = (cap = 2000): number => { for (let n = 1; n <= cap; n++) if (tick()) return n; return cap + 1; };
  const e = desk.ce.ops.spawnWidget(Sheet.type, { x: 100, y: 100 }) as Entity;
  expect(rest()).toBeLessThan(400);
  more.before?.(desk);
  const host = more.host === true ? hostProbe() : undefined;
  const hostDoor = host === undefined ? undefined : (desk.handle as unknown as { hostPass(p: HostPassProgram): HostPassDoor }).hostPass(host.program);
  const probe = overProbe();
  if (more.answer !== undefined) probe.answer = more.answer;
  const door = overDoorOf(desk.handle, probe.program);
  await settle();
  expect(rest()).toBeLessThan(400);
  const over = (): void => { door.wake(); tick(); };
  return { desk, e, door, probe, host, hostDoor, over, tick, rest };
}

describe("a host's over pass on a desk layer (petition I65)", () => {
  it("THE DOOR'S LIFE: asked before the ground, `pending`; made ONCE on the desk's device, the frame's format and the root's mat; then `ready`, a sleeping loop woken (`desk:over`), drawn from the next frame over the whole frame", async () => {
    const probe = overProbe();
    const told: string[] = [];
    let door: HostPassDoor | undefined;
    const desk = await mountLayer([Sheet], { w: 1200, h: 800, dpr: 2 }, { mounted: (h) => { door = overDoorOf(h, probe.program, told); expect(door.status()).toBe("pending"); } });
    mounts.push(desk);
    await settle();
    expect(probe.made).toHaveLength(1);
    const ground = desk.handle.ground() as unknown as { mat: unknown; overs?: { name: string }[] };
    expect(probe.made[0]?.device).toBe(desk.handle.device());
    expect(probe.made[0]?.format).toBe("bgra8unorm");
    expect(probe.made[0]?.mat).toBe(ground.mat);
    expect(door?.status()).toBe("ready");
    expect(told).toEqual(["ready"]);
    expect(ground.overs?.map((o) => o.name)).toEqual(["top"]);
    expect(desk.ce.engine.frame.sleepStats().wakes["desk:over"]).toBeGreaterThanOrEqual(1);
    desk.ce.ops.spawnWidget("test.sheet", { x: 100, y: 100 });
    expect(desk.toSleep()).toBeLessThan(400);
    expect(probe.frames.length).toBeGreaterThan(0);
    expect(probe.frames.every((f) => f.view.camX === 0 && f.size.w === 2400 && f.size.h === 1600)).toBe(true);
    const last = desk.log.lastIndexOf("pass over");
    expect(last, desk.log.slice(-20).join("\n")).toBeGreaterThan(desk.log.lastIndexOf("pass ground"));
    expect(desk.log.slice(last)).toContain("pipeline over/top");
  });

  it("a name is unique among a host's passes, under and over, while its door stands — free again once it ends; a program with no name or no `create` throws", async () => {
    const desk = await mountLayer([Sheet], { w: 1200, h: 800, dpr: 2 });
    mounts.push(desk);
    expect(desk.toSleep()).toBeLessThan(400);
    const door = overDoorOf(desk.handle, overProbe("x").program);
    expect(() => overDoorOf(desk.handle, overProbe("x").program)).toThrow(/"x"/);
    const hostPass = (desk.handle as unknown as { hostPass(p: HostPassProgram): HostPassDoor }).hostPass;
    expect(() => hostPass(hostProbe("x").program), "a host's pass of the same name").toThrow(/"x"/);
    expect(() => overDoorOf(desk.handle, { name: "", create: overProbe().program.create })).toThrow();
    expect(() => overDoorOf(desk.handle, { name: "y" } as unknown as OverProgramSeen)).toThrow(/"y"/);
    await settle();
    door.remove();
    const again = overDoorOf(desk.handle, overProbe("x").program);
    await settle();
    expect(again.status()).toBe("ready");
  });

  it("REFUSED at create — a create that throws, one that rejects, one whose scope caught a GPU error: told with the reason, said once, never asked, a pass made let go", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const desk = await mountLayer([Sheet], { w: 1200, h: 800, dpr: 2 }, { refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined) });
    mounts.push(desk);
    for (const [fault, word] of [["throw", "throws"], ["reject", "rejects"], ["gpu", ""]] as const) {
      const probe = overProbe(`refused-${fault}`);
      probe.create = fault;
      const told: string[] = [];
      const door = overDoorOf(desk.handle, probe.program, told);
      await settle();
      expect(door.status()).toBe("refused");
      expect(told[0]).toMatch(fault === "gpu" ? /^refused: refused at create — a GPU error while its pass was made: .*nothing_declares_this/ : new RegExp(`^refused: refused at create — refused-${fault}: its create ${word} on purpose$`));
      expect(probe.disposed).toBe(fault === "gpu" ? 1 : 0);
      door.wake();
      expect(desk.toSleep()).toBeLessThan(400);
      expect(probe.frames).toEqual([]);
    }
    expect(desk.log.includes("pass over")).toBe(false);
    expect(error.mock.calls.filter((c) => String(c[0]).includes("over pass"))).toHaveLength(3);
  });

  it("`due(now).overs` names each over pass's due — `Infinity` still, its time when it says one — `at` counts it, a door ended leaves it; `due(now).beneath` is the texture's let-go", async () => {
    const { desk, door, probe, over } = await deskWithOver();
    over();
    const now = performance.now();
    probe.due = () => now + 1;
    const due = desk.handle.due(now) as Due;
    expect(due.overs).toEqual({ top: now + 1 });
    expect(due.hosts, "an over pass is no host's row").toEqual({});
    expect(due.at).toBe(now + 1);
    expect(due.beneath, "the last frame an over pass drew + the idle time").toBe(now + LAYER_IDLE_MS);
    door.remove();
    expect((desk.handle.due(now) as Due).overs).toEqual({});
  });

  it("ITS DOOR'S WAKE draws ONE frame from the texture — no build, no kind's or host's prepare, one `over` pass, one submit; `stats().over` and `perf().over` count it", async () => {
    const { desk, host, over } = await deskWithOver({}, { host: true });
    over();
    for (let i = 0; i < 3; i++) {
      const before = { drawn: drawnOf(desk), redraws: desk.handle.redraws(), totals: desk.handle.stats().totals, prepared: prepared.n, host: host?.asked, submits: desk.gpu.queue.submits, frames: overCount(desk).frames, log: desk.log.length };
      over();
      expect(frameOver(desk)).toEqual({ beneath: "used", drawn: 1 });
      expect(drawnOf(desk) - before.drawn, "one frame").toBe(1);
      expect(desk.handle.redraws(), "no whole frame").toBe(before.redraws);
      expect(desk.handle.stats().totals, "no build").toEqual(before.totals);
      expect(prepared.n, "no kind's prepare").toBe(before.prepared);
      expect(host?.asked, "no host's prepare").toBe(before.host);
      expect(desk.gpu.queue.submits - before.submits).toBe(1);
      expect(overCount(desk).frames - before.frames).toBe(1);
      const log = desk.log.slice(before.log);
      expect(log.filter((l) => l.startsWith("pass ")), log.join("\n")).toEqual(["pass over"]);
      expect(log.filter((l) => l.startsWith("pipeline "))).toEqual(["pipeline kept/lay", "pipeline over/top"]);
    }
    const perf = desk.handle.perf() as unknown as { over?: number; overMs?: number };
    expect(perf.over).toBeGreaterThanOrEqual(4);
    expect(perf.overMs).toBeGreaterThanOrEqual(0);
  });

  it("…a `due` now draws every step from the texture; still again, the tail and sleep", async () => {
    const { desk, probe, door, tick } = await deskWithOver();
    let moving = true;
    probe.due = (now) => (moving ? now : Number.POSITIVE_INFINITY);
    door.wake();
    tick();
    const from = { drawn: drawnOf(desk), redraws: desk.handle.redraws() };
    for (let i = 0; i < 20; i++) expect(tick(), "awake while it is due").toBe(false);
    expect(drawnOf(desk) - from.drawn).toBe(20);
    expect(desk.handle.redraws()).toBe(from.redraws);
    expect(frameOver(desk)?.beneath).toBe("used");
    moving = false;
    let n = 0;
    while (!tick() && n < 20) n += 1;
    expect(n).toBeLessThan(10);
  });

  /** Each input beneath the over pass (the kept copy's list, reflector.ts's dirt; a host's wake; the hand): its change, between two frames of the over pass. */
  const inputs: [string, (d: Awaited<ReturnType<typeof deskWithOver>>) => void | Promise<void>][] = [
    ["an object's place — a journaled world write", ({ desk, e }) => { desk.ce.world.edit(e).set(Position, { x: 160, y: 120 }); }],
    ["an object despawned", ({ desk, e, tick }) => { desk.ce.ops.setSelection([e]); tick(); desk.ce.ops.deleteSelection(); }],
    ["the sibling order", ({ desk, e, tick }) => { desk.ce.ops.spawnWidget(Sheet.type, { x: 120, y: 110 }); tick(); tick(); desk.ce.ops.reorder([e], "top"); }],
    ["the marks: the selection", ({ desk, e }) => { desk.ce.ops.setSelection([e]); }],
    ["a record remade (`KindHost.remake`)", ({ e }) => { kindDoors.host?.remake?.(e); }],
    ["an asset pinned", ({ desk, e }) => { desk.handle.pinAsset(e, { picture: 1 }); }],
    ["a spring pinned", ({ desk, e }) => { desk.handle.pinFlux(e, { lift: 0.5 }); }],
    ["the camera", ({ desk }) => { desk.ce.world.setResource(Camera, { x: 12, y: -8, zoom: 1.25, gesturing: false }); }],
    ["the viewport's size", ({ desk }) => { desk.ce.world.setResource(Viewport, { w: 1100, h: 800, dpr: 2 }); }],
    ["the pixel ratio", ({ desk }) => { desk.ce.world.setResource(Viewport, { w: 1200, h: 800, dpr: 1.5 }); }],
    ["the wind live", ({ desk }) => { desk.handle.setAmbient("live"); }],
    ["the mat frame moved with the wind still (the tilt's snap)", ({ desk }) => {
      const amb = desk.handle.ambient();
      const step = amb.step.bind(amb);
      vi.spyOn(amb, "step").mockImplementation((dt, now, pointer) => {
        const r = step(dt, now, pointer);
        return { frame: { ...r.frame, goboMatrix: r.frame.goboMatrix.map((v, i) => (i === 0 ? v + 1e-3 : v)) }, live: false };
      });
    }],
    ["the theme", ({ desk }) => { desk.handle.setTheme(themeFrom("dark", { canvasBg: { token: "--bg", css: "#101010" }, select: { token: "--sel", css: "#3080ff" } })); }],
    ["the grid: the mat's config", ({ desk }) => { desk.handle.configureMat({ ruler: { ...DEFAULT_MAT_CONFIG.ruler, on: true } }); }],
    ["the grid: the fade-in", ({ desk }) => { desk.handle.configureFadeIn([DEFAULT_GRID.fadeIn[0] + 1, DEFAULT_GRID.fadeIn[1] + 1]); }],
    ["a pin: the mat's noise", ({ desk }) => { desk.handle.setNoise(new Uint8Array(128 * 128 * 4)); }],
    ["a pin: the live insides off", ({ desk }) => { desk.handle.setPortals(false); }],
    ["a pin: the springs frozen", ({ desk }) => { desk.handle.freeze(true); }],
    ["a pin: the ambient pinned", ({ desk }) => { desk.handle.pinMat({ time: 3, goboTime: 2 }); }],
    ["the ambient's mode", ({ desk }) => { desk.handle.setAmbient("idle"); }],
    ["a kind's tick that wants a frame", ({ desk }) => { kindDoors.wants = true; desk.ce.engine.frame.wake("test:kind"); }],
    ["a live face's redraw (`KindHost.redraw`)", () => { kindDoors.host?.redraw?.(); }],
    ["the drawer", ({ desk }) => { desk.handle.tray.open(); }],
    ["a kind quarantined", ({ desk, e, tick }) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "error").mockImplementation(() => {});
      faulty.on = true;
      for (let i = 0; i < 3; i++) { desk.ce.world.edit(e).set(Position, { x: 100 + i, y: 100 }); tick(); }
      expect(desk.handle.status().faults?.map((f) => f.kind)).toEqual(["sheet"]);
    }],
    ["a host's pass woken (its door's word)", ({ hostDoor }) => { hostDoor?.wake(); }],
    ["the hand: an object picked up", ({ desk, e }) => { desk.ce.ops.open(e); }],
  ];

  for (const [what, change] of inputs) {
    it(`ONLY THE OVER PASS MOVED · ${what}: the frame it lands in draws the texture again ("made"); the over pass's wake alone lays it again ("used")`, async () => {
      const d = await deskWithOver({}, { host: true });
      const { desk, host, over, rest } = d;
      over();
      over();
      expect(frameOver(desk)?.beneath).toBe("used");
      const made = overCount(desk).made;
      await change(d);
      over();
      expect(frameOver(desk), "the frame it lands in").toEqual({ beneath: "made", drawn: 1 });
      expect(overCount(desk).made).toBeGreaterThan(made);
      if (what.startsWith("the wind live") || what.startsWith("the ambient's mode")) desk.handle.setAmbient("still");
      expect(rest()).toBeLessThan(2000);
      faulty.on = false;
      const before = { redraws: desk.handle.redraws(), totals: desk.handle.stats().totals, prepared: prepared.n, host: host?.asked };
      over();
      expect(frameOver(desk), "its wake alone").toEqual({ beneath: "used", drawn: 1 });
      expect(desk.handle.redraws()).toBe(before.redraws);
      expect(desk.handle.stats().totals).toEqual(before.totals);
      expect(prepared.n).toBe(before.prepared);
      expect(host?.asked).toBe(before.host);
    });
  }

  it("THE KEPT COPY STANDS: a host-only frame is the kept copy laid into the texture (its `ground` pass: the copy, the host) and the over pass over it (`over`: the texture laid, the over pass) — no build, no kind's prepare, one submit", async () => {
    const { desk, hostDoor, over, tick } = await deskWithOver({}, { host: true });
    over();
    hostDoor?.wake();
    tick();
    for (let i = 0; i < 3; i++) {
      const before = { redraws: desk.handle.redraws(), totals: desk.handle.stats().totals, prepared: prepared.n, submits: desk.gpu.queue.submits, log: desk.log.length };
      hostDoor?.wake();
      tick();
      expect(frameKept(desk)).toBe("used");
      expect(frameOver(desk)).toEqual({ beneath: "made", drawn: 1 });
      expect(desk.handle.redraws()).toBe(before.redraws);
      expect(desk.handle.stats().totals).toEqual(before.totals);
      expect(prepared.n).toBe(before.prepared);
      expect(desk.gpu.queue.submits - before.submits).toBe(1);
      const log = desk.log.slice(before.log);
      expect(log.filter((l) => l.startsWith("pass ")), log.join("\n")).toEqual(["pass ground", "pass over"]);
      expect(log.filter((l) => l.startsWith("pipeline "))).toEqual(["pipeline kept/lay", "pipeline host/mid", "pipeline kept/lay", "pipeline over/top"]);
    }
  });

  it("ONLY THE PRESENTED FRAME: a capture asks no over pass and draws none; in hand the presented pass gets it — the desk's view — the copy and the hand never", async () => {
    vi.stubGlobal("ImageData", class { constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {} });
    vi.stubGlobal("createImageBitmap", async (img: { width: number; height: number }) => ({ width: img.width, height: img.height, close() {} }));
    const { desk, e, probe, tick, over } = await deskWithOver();
    over();
    const asked = probe.frames.length;
    const from = desk.log.length;
    expect(await desk.handle.capture({ scale: 0.5 })).toMatchObject({ width: 1200, height: 800 });
    const shot = desk.log.slice(from);
    expect(shot.filter((l) => l.startsWith("pass ")), shot.join("\n")).toEqual(["pass ground"]);
    expect(probe.frames.length, "a capture asks none").toBe(asked);
    // in hand: every held frame's presented pass gets it, told the desk's own view, never the hand's
    desk.ce.ops.open(e);
    for (let i = 0; i < 40 && desk.handle.hand() === undefined; i++) tick();
    expect(desk.handle.hand()).toBeDefined();
    const heldFrom = desk.log.length;
    const heldAsked = probe.frames.length;
    tick();
    const held = desk.log.slice(heldFrom);
    expect(held.filter((l) => l.startsWith("pass ")).slice(-3), held.join("\n")).toEqual(["pass hold/hand", "pass hold", "pass over"]);
    expect(probe.frames.length - heldAsked, "once a held frame").toBe(1);
    const cam = desk.ce.world.getResource(Camera);
    expect(probe.frames.at(-1)?.view.camX).toBe(cam?.x);
    expect(probe.frames.at(-1)?.view.zoom).toBe(cam?.zoom);
  });

  it("TODAY'S FRAME: one that answers 0 is asked in its first frame (the texture laid alone), then rests — every frame after is today's, `pass ground` alone, one submit, the texture let go — until its wake asks it again", async () => {
    const { desk, e, probe, door, tick } = await deskWithOver({ gpuLedger: true }, { answer: 0 });
    const row = (): { textures: number } | undefined => desk.handle.gpuMemory()?.read().byLabel.over;
    expect(probe.frames.length, "asked in its first frame").toBe(1);
    expect(row()?.textures ?? 0, "the texture it was given, let go: no over pass ever drew in it").toBe(0);
    for (let i = 0; i < 3; i++) {
      const before = { submits: desk.gpu.queue.submits, log: desk.log.length, asked: probe.frames.length };
      desk.ce.world.edit(e).set(Position, { x: 110 + i, y: 100 });
      tick();
      const log = desk.log.slice(before.log);
      expect(log.filter((l) => l.startsWith("pass ")), log.join("\n")).toEqual(["pass ground"]);
      expect(log.includes("pipeline kept/lay")).toBe(false);
      expect(desk.gpu.queue.submits - before.submits).toBe(1);
      expect(probe.frames.length).toBe(before.asked);
      expect(frameOver(desk), "no over pass asked").toBeUndefined();
      expect(row()?.textures ?? 0).toBe(0);
    }
    // woken: asked again
    probe.answer = 1;
    door.wake();
    tick();
    expect(probe.frames.length).toBe(2);
    expect(frameOver(desk)).toEqual({ beneath: "made", drawn: 1 });
  });

  it("THE TEXTURE: none until an over pass is asked; counted in the memory ledger (`over`); let go once none has drawn for the idle time — a registered time, so a sleeping desk lets it go; nothing leaks", async () => {
    const seen: { row?: unknown } = {};
    const row = (desk: LayerMount): { bytes: number; textures: number } | undefined => desk.handle.gpuMemory()?.read().byLabel.over;
    const { desk, over, tick } = await deskWithOver({ gpuLedger: true }, { before: (d) => { seen.row = row(d); } });
    const due = (): number => (desk.handle.due(performance.now()) as Due).beneath ?? Number.NaN;
    expect(seen.row, "no texture before an over pass").toBeUndefined();
    over();
    expect(row(desk)).toEqual({ bytes: 2400 * 1600 * 4, textures: 1, buffers: 0 });
    expect(overCount(desk).bytes).toBe(2400 * 1600 * 4);
    expect(Number.isFinite(due())).toBe(true);
    expect(desk.handle.due(performance.now()).at, "the desk is due when it lets the texture go").toBeLessThanOrEqual(due());
    clock.t = due();
    desk.step();
    expect(row(desk)?.textures ?? 0).toBe(0);
    expect(due()).toBe(Number.POSITIVE_INFINITY);
    // NOTHING LEAKS: twenty rounds of a whole frame and two of the over pass alone hold one texture at most
    for (let i = 0; i < 20; i++) {
      desk.ce.world.setResource(Camera, { x: i, y: 0, zoom: 1, gesturing: false });
      tick();
      over();
      over();
      expect(row(desk)?.textures).toBe(1);
    }
  });

  it("THE TEXTURE · let go at a resize (the frame at the new size makes one its size), when the last over pass is removed, and with a lost device", async () => {
    let lose: (info: GPUDeviceLostInfo) => void = () => {};
    const lost = new Promise<GPUDeviceLostInfo>((r) => { lose = r; });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { desk, door, over, tick, rest } = await deskWithOver({ gpuLedger: true, lost });
    const row = (): { bytes: number; textures: number } | undefined => desk.handle.gpuMemory()?.read().byLabel.over;
    over();
    expect(row()?.bytes).toBe(2400 * 1600 * 4);
    desk.ce.world.setResource(Viewport, { w: 1000, h: 700, dpr: 2 });
    tick();
    expect(row()).toEqual({ bytes: 2000 * 1400 * 4, textures: 1, buffers: 0 });
    expect(rest()).toBeLessThan(400);
    door.remove();
    tick();
    expect(row()?.textures ?? 0, "let go with the last over pass").toBe(0);
    const again = overDoorOf(desk.handle, overProbe("again").program);
    await settle();
    expect(rest()).toBeLessThan(400);
    expect(again.status()).toBe("ready");
    expect(row()?.textures).toBe(1);
    lose({ reason: "unknown", message: "the test lost it" } as GPUDeviceLostInfo);
    await settle();
    await settle();
    expect(row()?.textures ?? 0, "let go with the lost device").toBe(0);
  });

  for (const fault of ["prepare", "draw", "gpu"] as const) {
    it(`THE WATCH · ${fault === "gpu" ? "a GPU error in its own pass" : `a throw in its ${fault}`}: struck on the third, disposed — the next frame is today's; the layer never \`degraded\`, no kind struck`, async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { desk, door, probe, over, tick } = await deskWithOver({ refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined), uncaptured: true });
      const told: string[] = [];
      door.onStatus((state, reason) => { told.push(reason === undefined ? state : `${state}: ${reason}`); });
      probe.throws = fault;
      for (let i = 0; i < 3 && door.status() === "ready"; i++) { over(); await settle(); }
      tick();
      const reason = fault === "gpu" ? "its `prepare` threw (strike 3 of 3): a GPU error in its own scope — GPUValidationError: Error while parsing WGSL: unresolved value 'nothing_declares_this'" : `its \`${fault}\` threw (strike 3 of 3): top: its ${fault} throws on purpose`;
      expect(told.at(-1)).toBe(`struck: ${reason}`);
      expect(probe.disposed).toBe(1);
      expect(desk.handle.status()).toEqual({ state: "ready" });
      expect((desk.handle.due(performance.now()) as Due).overs).toEqual({});
      // the next frame: today's
      const from = desk.log.length;
      desk.ce.world.setResource(Camera, { x: 5, y: 5, zoom: 1, gesturing: false });
      tick();
      const log = desk.log.slice(from);
      expect(log.filter((l) => l.startsWith("pass ")), log.join("\n")).toEqual(["pass ground"]);
      expect(frameOver(desk)).toBeUndefined();
      expect(desk.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
    });
  }

  it("THE END: removed inside its own frame — disposed after it, never inside; the layer disposed and the device lost — `ended`, disposed once", async () => {
    const { desk, door, probe, over } = await deskWithOver();
    let disposedInside = -1;
    probe.inside = () => { door.remove(); disposedInside = probe.disposed; };
    over();
    expect(disposedInside).toBe(0);
    expect(probe.disposed).toBe(1);
    expect(door.status()).toBe("ended");
    const told: string[] = [];
    const late = overProbe("late");
    const lateDoor = overDoorOf(desk.handle, late.program, told);
    await settle();
    desk.handle.dispose();
    expect(late.disposed).toBe(1);
    expect(told).toEqual(["ready", "ended: the desk was disposed"]);
    expect(overDoorOf(desk.handle, overProbe("after").program).status()).toBe("ended");
    expect(lateDoor.status()).toBe("ended");
  });

  it("…the device lost: every over pass disposed once, its door `ended` with the loss", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let lose: (info: GPUDeviceLostInfo) => void = () => {};
    const lost = new Promise<GPUDeviceLostInfo>((r) => { lose = r; });
    const { desk, door, probe } = await deskWithOver({ lost });
    const told: string[] = [];
    door.onStatus((state, reason) => { told.push(reason === undefined ? state : `${state}: ${reason}`); });
    lose({ reason: "unknown", message: "the GPU process went away" } as GPUDeviceLostInfo);
    await settle();
    expect(desk.handle.status().state).toBe("failed");
    expect(probe.disposed).toBe(1);
    expect(told).toEqual(["ended: the device was lost: unknown: the GPU process went away"]);
  });

  it("THE NUMBERS (measured, not asserted beyond what each step drew): a step's main-thread cost on the fake device — whole and from the kept copy, without and with an over pass, and with only the over pass moved", async () => {
    const { desk, e, door, probe, hostDoor, tick } = await deskWithOver({}, { host: true });
    for (let i = 0; i < 40; i++) desk.ce.ops.spawnWidget(Sheet.type, { x: 300 + (i % 8) * 90, y: 100 + Math.floor(i / 8) * 80 });
    tick();
    const wall = (): number => Number(process.hrtime.bigint()) / 1e6;
    const timed = (n: number, before: () => void): { ms: number; drawn: number } => {
      let ms = 0;
      const drawn = drawnOf(desk);
      for (let i = 0; i < n; i++) { before(); const t0 = wall(); tick(); ms += wall() - t0; }
      return { ms: ms / n, drawn: drawnOf(desk) - drawn };
    };
    let x = 100;
    const move = (): void => { x += 1; desk.ce.world.edit(e).set(Position, { x, y: 100 }); };
    for (let i = 0; i < 20; i++) tick();
    const rows: string[] = [];
    const cell = (what: string, r: { ms: number; drawn: number }, n: number): void => { expect(r.drawn, what).toBe(n); rows.push(`${what} ${(r.ms * 1000).toFixed(1)} µs`); };
    // at rest first (it answers 0: today's frames), then drawing, then at rest again — the order's own drift said by the two rest rows
    const answer = (n: number): void => { probe.answer = n; door.wake(); tick(); tick(); };
    answer(0);
    cell("whole, over at rest", timed(300, move), 300);
    cell("from the copy, over at rest", timed(300, () => hostDoor?.wake()), 300);
    answer(1);
    cell("whole + over", timed(300, move), 300);
    cell("from the copy + over", timed(300, () => hostDoor?.wake()), 300);
    cell("only the over pass", timed(300, () => door.wake()), 300);
    answer(0);
    cell("whole, over at rest again", timed(300, move), 300);
    console.log(`[over] main thread a step, fake device, 41 sheets and a host's pass (the engine's step: core's systems, the desk's flush): ${rows.join(" · ")}`);
  });
});
