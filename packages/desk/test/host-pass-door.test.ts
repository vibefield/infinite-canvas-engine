// A HOST'S PASS ON A DESK LAYER (petition I63, slice I63-b): `DeskLayerHandle.hostPass(program)` and the door it hands back — on a desk
// layer as a host mounts it (test/layer-mount.ts: a fake device whose passes log what they are told, the engine's frame gate stepped as
// the sleeping loop steps it), over a sheet kind of the test's own and a probe host:
//  1. THE DOOR'S LIFE: `pending` until the ground is here, made once on the desk's device, the frame's format and the root's mat, then
//     `ready` and drawn from the next frame (a sleeping loop woken, `desk:host`); a name is unique on a desk; `refused` at create — a
//     throw, a rejection, a GPU error in its scope — and drawn never.
//  2. SLEEP AND WAKE (the loop simulated as dom/loop.ts drives it, on a display of its own clock): a host due `Infinity` lets the desk
//     sleep — no step, no submit; due at a time draws ONE frame then (a timed step); due now draws every step; paced at three quarters
//     of a 60 Hz frame it draws on every second vsync of a 120 Hz display; its door's `wake` draws one frame; a wake inside a step asks
//     one more frame and no tail of its own.
//  3. THE STRIKES: a host's throw is struck after the frame, its third makes the door `struck` and disposes the pass — never the kinds';
//     a GPU error its prepare raises is its own strike (a scope of its own), never the layer's `degraded`; and a host and a kind are two
//     things by construction — a kind named `host:x` beside a host named `x`, each struck on its own. `due(now).hosts` names each host's due.
//  4. THE CAPTURE: the target `capture`, the presented frame's clock, the capture's word — and no frame counted.
//  5. THE END: removed (after the frame in flight, never inside one), the layer disposed, the device lost — disposed once, `ended`.
//  6. THE HELD FRAME'S VIEW BLOCK (host-pass.ts's first hazard): the root view block holds the hand's camera when the frame's pass runs,
//     and the host's `frame` target is handed the desk's.
import type { Entity, WidgetType } from "@ice/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Ground, type GroundFrameInputs } from "../src/ground";
import type { HostFrame, HostPass, HostPassDoor, HostPassProgram } from "../src/host-pass";
import type { DeskLayerHandle } from "../src/host/layer";
import { HOLD_SHADER_FILES, holdShaders } from "../src/hold/shaders";
import type { KindPass } from "../src/kind";
import type { ObjectKind, ObjectRect } from "../src/kinds/world";
import { DEFAULT_GRID } from "../src/mat/grid";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { defineObject } from "../src/object";
import { shaderText } from "../src/shaders";
import { themeFrom } from "../src/theme";
import { fakeDevice, fakeSurface, installGpuFlags } from "./fake-gpu";
import { type LayerMount, type MountOptions, mountLayer } from "./layer-mount";

const sheetPass = (): KindPass => ({ spawn: sheetPass, prepare: (_e, _s, records) => records.length, drawRange: () => {}, dispose: () => {} });
const SHEET_KIND: ObjectKind<ObjectRect, object> = { name: "sheet", stratum: "things", reach: 0, create: async () => sheetPass(), resolve: (c) => c.rect, record: () => ({}), hit: () => null };
const Sheet: WidgetType = defineObject({ type: "test.sheet", version: 1, props: {}, size: { w: 200, h: 120 }, kind: SHEET_KIND, interaction: { selectable: true, movable: true } });
/** A kind NAMED like a host's fault once was (`host:x`) — its pass's prepare throws every frame: a kind, never a host (petition I63). */
const twinPass = (): KindPass => ({ spawn: twinPass, prepare: () => { throw new Error("the kind host:x: its prepare throws on purpose"); }, drawRange: () => {}, dispose: () => {} });
const Twin: WidgetType = defineObject({ type: "test.host-x", version: 1, props: {}, size: { w: 200, h: 120 }, kind: { ...SHEET_KIND, name: "host:x", create: async () => twinPass() }, interaction: { selectable: true, movable: true } });
/** A WGSL the fake device refuses (a validation error raised into the scope open when it is made). */
const BROKEN = "fn host_broken() { nothing_declares_this; }";

/** A probe host: what it was made with and handed, what it does when asked. */
interface Probe {
  readonly program: HostPassProgram;
  readonly made: { readonly device: GPUDevice; readonly format: GPUTextureFormat; readonly mat: unknown }[];
  readonly frames: HostFrame[];
  disposed: number;
  /** When it next needs a frame (absent on the pass when undefined). */
  due: ((now: number) => number) | undefined;
  /** Its create's fault, on purpose. */
  create?: "throw" | "reject" | "gpu" | undefined;
  /** A call that throws on purpose, every time (`gpu`: its prepare raises a GPU validation error — a WGSL the device refuses). */
  throws?: "prepare" | "draw" | "due" | "gpu" | undefined;
  /** Something it does inside its prepare (its door's wake, its remove). */
  inside?: (() => void) | undefined;
}

function probeHost(name = "test"): Probe {
  const probe: Probe = { made: [], frames: [], disposed: 0, due: undefined, program: undefined as unknown as HostPassProgram };
  let device: GPUDevice | undefined;
  const pass: HostPass = {
    prepare(_encoder, frame) {
      probe.frames.push(frame);
      probe.inside?.();
      if (probe.throws === "prepare") throw new Error(`${name}: its prepare throws on purpose`);
      if (probe.throws === "gpu") device?.createShaderModule({ code: BROKEN, label: `host/${name}` });
      return 1;
    },
    draw(p) {
      if (probe.throws === "draw") throw new Error(`${name}: its draw throws on purpose`);
      p.setPipeline({ label: `host/${name}` } as GPURenderPipeline);
      p.draw(6, 1, 0, 0);
    },
    due(now) {
      if (probe.throws === "due") throw new Error(`${name}: its due throws on purpose`);
      return probe.due === undefined ? Number.POSITIVE_INFINITY : probe.due(now);
    },
    dispose() { probe.disposed += 1; },
  };
  (probe as { program: HostPassProgram }).program = {
    name,
    create(dev, format, mat) {
      device = dev;
      probe.made.push({ device: dev, format, mat });
      if (probe.create === "throw") throw new Error(`${name}: its create throws on purpose`);
      if (probe.create === "reject") return Promise.reject(new Error(`${name}: its create rejects on purpose`));
      if (probe.create === "gpu") dev.createShaderModule({ code: BROKEN, label: `host/${name}` });
      return Promise.resolve(pass);
    },
  };
  return probe;
}

/** The handle's host pass door (petition I63), its moves told into `told` (`state` or `state: reason`). */
function doorOf(handle: DeskLayerHandle, program: HostPassProgram, told: string[] = []): HostPassDoor {
  const api = handle as unknown as { hostPass?: (p: HostPassProgram) => HostPassDoor };
  expect(typeof api.hostPass, "the handle's host pass door (petition I63)").toBe("function");
  const door = (api.hostPass as (p: HostPassProgram) => HostPassDoor)(program);
  door.onStatus((state, reason) => { told.push(reason === undefined ? state : `${state}: ${reason}`); });
  return door;
}

/** The frames a desk drew: whole, and — since petition I63-d — from its kept copy, a host's pass alone moving. */
const drawnOf = (handle: DeskLayerHandle): number => handle.redraws() + ((handle.stats() as unknown as { kept?: { frames: number } }).kept?.frames ?? 0);

/** The microtasks and a turn: a create's promise settled, a loss told. */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const hostsOf = (desk: LayerMount): readonly { readonly name: string }[] | undefined => (desk.handle.ground() as unknown as { hosts?: { name: string }[] } | null)?.hosts;

/**
 * The desk host's SLEEPING LOOP (dom/loop.ts) on a display of its own clock: a vsync every `period` ms; after a step the gate's word —
 * the next vsync, a time (a timer, then the first vsync at or past it: a timed rise) or a wake. `performance.now()` reads the clock.
 */
function display(desk: LayerMount, period: number) {
  const frame = desk.ce.engine.frame;
  const clock = { t: performance.now() };
  vi.spyOn(performance, "now").mockImplementation(() => clock.t);
  let asleep = false;
  let until = Number.POSITIVE_INFINITY;
  let heard = false;
  frame.onWake(() => { heard = true; });
  const steps: number[] = [];
  const drew: number[] = [];
  const step = (): void => {
    const before = drawnOf(desk.handle);
    desk.ce.engine.step(clock.t);
    steps.push(clock.t);
    if (drawnOf(desk.handle) !== before) drew.push(clock.t);
    const due = frame.nextStep(clock.t);
    if (due <= clock.t) return;
    asleep = true;
    until = due;
    frame.sleeping(true);
  };
  return {
    clock, steps, drew,
    asleep: () => asleep,
    /** `n` vsyncs: a step at each the loop is awake for. */
    run(n: number): void {
      for (let i = 0; i < n; i++) {
        clock.t += period;
        if (asleep) {
          if (heard) { asleep = false; frame.sleeping(false); }
          else if (until <= clock.t) { asleep = false; frame.sleeping(false, true); }
          else continue;
        }
        heard = false;
        step();
      }
    },
    /** Vsyncs until the loop sleeps (a cap: it never did). */
    toSleep(cap = 400): number { for (let n = 1; n <= cap; n++) { this.run(1); if (asleep) return n; } return cap + 1; },
  };
}

const HZ120 = 1000 / 120;

describe("a host's pass on a desk layer (petition I63, I63-b)", () => {
  const mounts: LayerMount[] = [];
  const mount = async (opts: MountOptions = {}): Promise<LayerMount> => { const d = await mountLayer([Sheet], { w: 1200, h: 800, dpr: 2 }, opts); mounts.push(d); return d; };
  afterEach(() => { vi.restoreAllMocks(); for (const d of mounts.splice(0)) d.dispose(); });

  it("THE DOOR'S LIFE: asked before the ground, `pending`; made ONCE on the desk's device, the frame's format and the root's mat once it is here; then `ready`, a sleeping loop woken, drawn from the next frame", async () => {
    const probe = probeHost();
    const told: string[] = [];
    let door: HostPassDoor | undefined;
    const desk = await mount({ mounted: (h) => { door = doorOf(h, probe.program, told); expect(door.status()).toBe("pending"); } });
    await settle();
    expect(probe.made).toHaveLength(1);
    const ground = desk.handle.ground() as Ground;
    expect(probe.made[0]?.device).toBe(desk.handle.device());
    expect(probe.made[0]?.format).toBe("bgra8unorm");
    expect(probe.made[0]?.mat).toBe(ground.mat);
    expect(door?.status()).toBe("ready");
    expect(told).toEqual(["ready"]);
    expect(hostsOf(desk)?.map((h) => h.name)).toEqual(["test"]);
    expect(desk.ce.engine.frame.sleepStats().wakes["desk:host"]).toBeGreaterThanOrEqual(1);
    desk.ce.ops.spawnWidget("test.sheet", { x: 100, y: 100 });
    expect(desk.toSleep()).toBeLessThan(400);
    expect(probe.frames.map((f) => f.target).every((t) => t === "frame")).toBe(true);
    expect(probe.frames.length).toBeGreaterThan(0);
    expect(desk.log).toContain("pipeline host/test");
  });

  it("asked once the desk is ready: made at once, `ready`, drawn in the frame it wakes — a name is unique on a desk, free again once its door ends", async () => {
    const desk = await mount();
    expect(desk.toSleep()).toBeLessThan(400);
    const probe = probeHost();
    const told: string[] = [];
    const door = doorOf(desk.handle, probe.program, told);
    expect(() => doorOf(desk.handle, probeHost().program)).toThrow(/"test"/);
    await settle();
    expect(told).toEqual(["ready"]);
    const redraws = drawnOf(desk.handle);
    expect(desk.toSleep()).toBeLessThan(400);
    expect(drawnOf(desk.handle) - redraws).toBe(1);
    expect(probe.frames.map((f) => f.target)).toEqual(["frame"]);
    expect(() => doorOf(desk.handle, { name: "", create: probeHost().program.create })).toThrow();
    door.remove();
    const again = doorOf(desk.handle, probeHost().program);
    await settle();
    expect(again.status()).toBe("ready");
  });

  it("REFUSED at create — a create that throws, one that rejects, one whose scope caught a GPU error: told with the reason, said once, never drawn, a pass made let go", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const desk = await mount({ refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined) });
    const cases = [["throw", "throws"], ["reject", "rejects"], ["gpu", ""]] as const;
    for (const [fault, word] of cases) {
      const probe = probeHost(`refused-${fault}`);
      probe.create = fault;
      const told: string[] = [];
      const door = doorOf(desk.handle, probe.program, told);
      await settle();
      expect(door.status()).toBe("refused");
      expect(told).toHaveLength(1);
      expect(told[0]).toMatch(fault === "gpu" ? /^refused: refused at create — a GPU error while its pass was made: .*nothing_declares_this/ : new RegExp(`^refused: refused at create — refused-${fault}: its create ${word} on purpose$`));
      expect(probe.disposed).toBe(fault === "gpu" ? 1 : 0);
      door.wake();
      expect(desk.toSleep()).toBeLessThan(400);
      expect(probe.frames).toEqual([]);
    }
    expect(hostsOf(desk)).toEqual([]);
    expect(error.mock.calls.filter((c) => String(c[0]).includes("host pass"))).toHaveLength(3);
  });

  it("THE STRIKES: a prepare that throws is struck after its frame — the third makes the door `struck`, the pass disposed and drawn no more; the frames submit and no kind is struck", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const desk = await mount();
    desk.ce.ops.spawnWidget("test.sheet", { x: 100, y: 100 });
    expect(desk.toSleep()).toBeLessThan(400);
    const probe = probeHost();
    probe.throws = "prepare";
    const told: string[] = [];
    const door = doorOf(desk.handle, probe.program, told);
    await settle();
    expect(desk.toSleep()).toBeLessThan(400);   // the ready frame: strike 1
    door.wake();
    expect(desk.toSleep()).toBeLessThan(400);   // strike 2
    expect(door.status()).toBe("ready");
    door.wake();
    expect(desk.toSleep()).toBeLessThan(400);   // strike 3
    expect(told).toEqual(["ready", "struck: its `prepare` threw (strike 3 of 3): test: its prepare throws on purpose"]);
    expect(probe.disposed).toBe(1);
    expect(hostsOf(desk)).toEqual([]);
    const asked = probe.frames.length;
    door.wake();
    expect(desk.toSleep()).toBeLessThan(400);
    expect(probe.frames.length).toBe(asked);
    expect(desk.handle.status()).toEqual({ state: "ready" });
    expect(desk.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
  });

  it("…a `due` that throws is a strike too, and is never due meanwhile", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const desk = await mount();
    const probe = probeHost();
    const told: string[] = [];
    doorOf(desk.handle, probe.program, told);
    await settle();
    probe.throws = "due";
    expect(desk.toSleep()).toBeLessThan(400);
    expect(told.at(-1)).toBe("struck: its `due` threw (strike 3 of 3): test: its due throws on purpose");
    expect(probe.disposed).toBe(1);
  });

  it("…a GPU error its prepare raises is ITS strike — a validation scope of its own over the call — and the third makes it `struck`: the kinds drew, the layer never `degraded`", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const desk = await mount({ refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined), uncaptured: true });
    desk.ce.ops.spawnWidget("test.sheet", { x: 100, y: 100 });
    expect(desk.toSleep()).toBeLessThan(400);
    const probe = probeHost();
    const told: string[] = [];
    const door = doorOf(desk.handle, probe.program, told);
    await settle();
    probe.throws = "gpu";
    // each error is answered after its frame (the scope is read when the device answers), struck at the next flush's head
    for (let i = 0; i < 3 && door.status() === "ready"; i++) { door.wake(); expect(desk.toSleep()).toBeLessThan(400); await settle(); }
    expect(desk.toSleep()).toBeLessThan(400);
    expect(told.at(-1)).toBe("struck: its `prepare` threw (strike 3 of 3): a GPU error in its own scope — GPUValidationError: Error while parsing WGSL: unresolved value 'nothing_declares_this'");
    expect(probe.disposed).toBe(1);
    expect(desk.handle.status()).toEqual({ state: "ready" });
    expect(desk.handle.stats().frame?.kinds.sheet).toBe(1);
  });

  it("A HOST AND A KIND ARE TWO THINGS: a kind named `host:x` beside a host named `x`, each throwing in its prepare — the kind goes MISSING and the host `struck`, each on its own strikes, with its own reason", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const desk = await mountLayer([Sheet, Twin], { w: 1200, h: 800, dpr: 2 });
    mounts.push(desk);
    desk.ce.ops.spawnWidget(Twin.type, { x: 100, y: 100 });
    const probe = probeHost("x");
    probe.throws = "prepare";
    const told: string[] = [];
    const door = doorOf(desk.handle, probe.program, told);
    await settle();
    for (let i = 0; i < 3; i++) { door.wake(); expect(desk.toSleep()).toBeLessThan(400); }
    expect(desk.handle.status().faults).toEqual([{ kind: "host:x", reason: "its `prepare` threw (strike 3 of 3): the kind host:x: its prepare throws on purpose" }]);
    expect(told).toEqual(["ready", "struck: its `prepare` threw (strike 3 of 3): x: its prepare throws on purpose"]);
  });

  it("`due(now).hosts` names each host's due — `Infinity` while it is still, its time when it says one — `at` counts it, and a door ended leaves it", async () => {
    const desk = await mount();
    const still = probeHost("still");
    const timed = probeHost("timed");
    doorOf(desk.handle, still.program);
    const door = doorOf(desk.handle, timed.program);
    await settle();
    expect(desk.toSleep()).toBeLessThan(400);
    const now = performance.now();
    timed.due = () => now + 5000;
    type Due = ReturnType<DeskLayerHandle["due"]> & { readonly hosts?: Readonly<Record<string, number>> };
    const due = desk.handle.due(now) as Due;
    expect(due.hosts).toEqual({ still: Number.POSITIVE_INFINITY, timed: now + 5000 });
    expect(due.at).toBe(now + 5000);
    door.remove();
    expect((desk.handle.due(now) as Due).hosts).toEqual({ still: Number.POSITIVE_INFINITY });
  });

  it("SLEEP: a host due `Infinity` lets the loop sleep after the tail — no step and no submit while it sleeps, none from a step taken anyway", async () => {
    const desk = await mount();
    desk.ce.ops.spawnWidget("test.sheet", { x: 100, y: 100 });
    const probe = probeHost();
    doorOf(desk.handle, probe.program);
    await settle();
    const d = display(desk, HZ120);
    expect(d.toSleep()).toBeLessThan(400);
    const submits = desk.handle.submits();
    const total = submits?.total() ?? -1;
    const steps = desk.ce.engine.frame.sleepStats().steps;
    const redraws = drawnOf(desk.handle);
    d.run(240);
    expect(desk.ce.engine.frame.sleepStats().steps - steps).toBe(0);
    for (let i = 0; i < 240; i++) { d.clock.t += HZ120; desk.ce.engine.step(d.clock.t); }   // rig:idle's 240 frames, stepped anyway
    expect(submits?.total()).toBe(total);
    expect(drawnOf(desk.handle)).toBe(redraws);
  });

  it("a host due at a TIME draws exactly one frame then — a timed step — and sleeps again", async () => {
    const desk = await mount();
    const probe = probeHost();
    doorOf(desk.handle, probe.program);
    await settle();
    const d = display(desk, HZ120);
    expect(d.toSleep()).toBeLessThan(400);
    const at = d.clock.t + 2400;
    let drawnAt = Number.NaN;
    probe.due = () => (Number.isNaN(drawnAt) ? at : Number.POSITIVE_INFINITY);
    probe.inside = () => { if (d.clock.t >= at) drawnAt = d.clock.t; };
    // the gate learns the time at its next word: a wake from outside (as a host says its model moved), its frame and tail first
    desk.ce.engine.frame.wake("test");
    d.toSleep();
    const timed = desk.ce.engine.frame.sleepStats().timed;
    const redraws = drawnOf(desk.handle);
    d.run(Math.ceil(3000 / HZ120));
    expect(desk.ce.engine.frame.sleepStats().timed - timed).toBe(1);
    expect(drawnOf(desk.handle) - redraws).toBe(1);
    expect(drawnAt).toBeGreaterThanOrEqual(at);
    expect(drawnAt).toBeLessThan(at + HZ120);
    expect(d.asleep()).toBe(true);
  });

  it("a host due NOW draws every step; still again, the tail and sleep", async () => {
    const desk = await mount();
    const probe = probeHost();
    const door = doorOf(desk.handle, probe.program);
    await settle();
    const d = display(desk, HZ120);
    expect(d.toSleep()).toBeLessThan(400);
    let moving = true;
    probe.due = (now) => (moving ? now : Number.POSITIVE_INFINITY);
    door.wake();
    const from = d.steps.length;
    d.run(30);
    expect(d.steps.length - from).toBe(30);
    expect(d.drew.slice(-30)).toEqual(d.steps.slice(-30));
    moving = false;
    expect(d.toSleep()).toBeLessThan(10);
  });

  it("PACED at three quarters of a 60 Hz frame, on a 120 Hz display: drawn on every second vsync, the loop asleep between", async () => {
    const desk = await mount();
    const probe = probeHost();
    const door = doorOf(desk.handle, probe.program);
    await settle();
    const d = display(desk, HZ120);
    expect(d.toSleep()).toBeLessThan(400);
    let last = Number.NEGATIVE_INFINITY;
    probe.inside = () => { last = d.clock.t; };
    probe.due = () => last + 0.75 * (1000 / 60);
    door.wake();
    d.run(80);
    const gaps = d.drew.slice(-20).slice(1).map((t, i) => t - (d.drew.slice(-20)[i] as number));
    expect(gaps.every((g) => Math.abs(g - 2 * HZ120) < 1e-6), gaps.join(", ")).toBe(true);
    // asleep between: past the wake's tail, a step is taken only for a frame
    expect(d.steps.slice(-30)).toEqual(d.drew.slice(-30));
  });

  it("its door's WAKE while asleep draws one frame (`desk:host`); a wake INSIDE a step is counted nowhere and asks one more frame, no tail of its own", async () => {
    const desk = await mount();
    const probe = probeHost();
    const door = doorOf(desk.handle, probe.program);
    await settle();
    const d = display(desk, HZ120);
    expect(d.toSleep()).toBeLessThan(400);
    const wakes = (): number => desk.ce.engine.frame.sleepStats().wakes["desk:host"] ?? 0;
    // from outside: one frame, the tail, asleep
    let w = wakes();
    let steps = d.steps.length;
    let drew = d.drew.length;
    door.wake();
    expect(wakes() - w).toBe(1);
    expect(d.toSleep()).toBeLessThan(10);
    expect(d.drew.length - drew).toBe(1);
    const alone = d.steps.length - steps;
    // …and once more, the host waking itself inside the frame it draws: not counted, one more frame and one more step — no tail
    let once = true;
    probe.inside = () => { if (once) { once = false; door.wake(); } };
    w = wakes();
    steps = d.steps.length;
    drew = d.drew.length;
    door.wake();
    expect(d.toSleep()).toBeLessThan(10);
    expect(wakes() - w).toBe(1);
    expect(d.drew.length - drew).toBe(2);
    expect(d.steps.length - steps).toBe(alone + 1);
  });

  it("THE CAPTURE: the target `capture`, the presented frame's clock, the capture's word on the marks — no frame counted", async () => {
    vi.stubGlobal("ImageData", class { constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {} });
    vi.stubGlobal("createImageBitmap", async (img: { width: number; height: number }) => ({ width: img.width, height: img.height, close() {} }));
    const desk = await mount();
    desk.ce.ops.spawnWidget("test.sheet", { x: 100, y: 100 });
    const probe = probeHost();
    doorOf(desk.handle, probe.program);
    await settle();
    expect(desk.toSleep()).toBeLessThan(400);
    const presented = probe.frames.at(-1) as HostFrame;
    const redraws = drawnOf(desk.handle);
    probe.frames.length = 0;
    expect(await desk.handle.capture({ marks: false, scale: 0.5 })).toMatchObject({ width: 1200, height: 800 });
    expect(probe.frames.map((f) => [f.target, f.now, f.view.dpr, f.capture])).toEqual([["capture", presented.now, 1, { marks: false }]]);
    expect(drawnOf(desk.handle)).toBe(redraws);
  });

  it("REMOVED: `ended`, disposed once, drawn no more; idempotent — and asked inside the frame it is drawn in, disposed after that frame, never inside it", async () => {
    const desk = await mount();
    const probe = probeHost();
    const told: string[] = [];
    const door = doorOf(desk.handle, probe.program, told);
    await settle();
    expect(desk.toSleep()).toBeLessThan(400);
    door.remove();
    door.remove();
    expect(told).toEqual(["ready", "ended: removed"]);
    expect(probe.disposed).toBe(1);
    expect(hostsOf(desk)).toEqual([]);
    const asked = probe.frames.length;
    door.wake();
    desk.ce.engine.frame.wake("test");
    expect(desk.toSleep()).toBeLessThan(400);
    expect(probe.frames.length).toBe(asked);
    // inside its own frame
    const inner = probeHost("inner");
    const innerDoor = doorOf(desk.handle, inner.program);
    await settle();
    let disposedInside = -1;
    inner.inside = () => { innerDoor.remove(); disposedInside = inner.disposed; };
    innerDoor.wake();
    expect(desk.toSleep()).toBeLessThan(400);
    expect(disposedInside).toBe(0);
    expect(inner.disposed).toBe(1);
    expect(innerDoor.status()).toBe("ended");
    expect(desk.log).toContain("pipeline host/inner");
  });

  it("THE END: the layer disposed — `ended`, the pass disposed once; a door asked of a disposed desk is `ended`", async () => {
    const desk = await mount();
    const probe = probeHost();
    const told: string[] = [];
    doorOf(desk.handle, probe.program, told);
    await settle();
    desk.handle.dispose();
    expect(probe.disposed).toBe(1);
    expect(told).toEqual(["ready", "ended: the desk was disposed"]);
    const late = probeHost("late");
    const door = doorOf(desk.handle, late.program);
    expect(door.status()).toBe("ended");
    expect(late.made).toEqual([]);
  });

  it("THE DEVICE LOST: the layer ends — every host's pass disposed once, its door `ended` with the loss", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let lose: (info: GPUDeviceLostInfo) => void = () => {};
    const lost = new Promise<GPUDeviceLostInfo>((r) => { lose = r; });
    const desk = await mount({ lost });
    const probe = probeHost();
    const told: string[] = [];
    const door = doorOf(desk.handle, probe.program, told);
    await settle();
    lose({ reason: "unknown", message: "the GPU process went away" } as GPUDeviceLostInfo);
    await settle();
    expect(desk.handle.status().state).toBe("failed");
    expect(probe.disposed).toBe(1);
    expect(door.status()).toBe("ended");
    expect(told).toEqual(["ready", "ended: the device was lost: unknown: the GPU process went away"]);
    door.remove();
    expect(probe.disposed).toBe(1);
  });
});

describe("the held frame's view block (petition I63, host-pass.ts's first hazard)", () => {
  it("when the frame's pass runs, the root view block holds the HAND's camera — the host's `frame` target is handed the desk's", async () => {
    const undo = installGpuFlags();
    try {
      const fake = fakeDevice();
      const theme = themeFrom("light", { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } });
      const ground = await Ground.create({ device: fake.device, surface: fakeSurface(2400, 1600), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds: [{ name: "sheet", stratum: "things", create: async () => sheetPass() }], hold: holdShaders(shaderText(HOLD_SHADER_FILES)) });
      // the camera the root view block holds at each submit (`MatUniforms.cam`, its first four floats)
      const atSubmit: number[][] = [];
      const queue = fake.device.queue as unknown as { submit: (b: unknown[]) => void };
      const submit = queue.submit.bind(queue);
      queue.submit = (b) => { const bytes = ground.mat.viewBytes; atSubmit.push([...new Float32Array(bytes.buffer, bytes.byteOffset, 3)]); submit(b); };
      const frames: HostFrame[] = [];
      const pass: HostPass = { prepare: (_e, f) => { frames.push(f); return 1; }, draw: () => {}, dispose: () => {} };
      const hosts = (ground as unknown as { hosts?: { name: string; pass: HostPass }[] }).hosts;
      expect(hosts, "the ground's host passes (petition I63)").toEqual([]);
      hosts?.push({ name: "test", pass });
      const desk = { camX: -40, camY: -30, zoom: 1.5, width: 1200, height: 800, dpr: 2 };
      const hand = { camX: 10, camY: 20, zoom: 2.5, width: 1200, height: 800, dpr: 2 };
      const object = { kind: "sheet", record: {}, key: 7 };
      const inputs = { view: desk, theme, objects: [object], held: { object, view: hand, grid: DEFAULT_GRID, e: 1, blur: 14, dim: 0.3, filter: { saturate: 1, brightness: 1 }, light: theme.matLight, stamp: "s" }, host: { now: 1, frameOf: () => undefined, held: { entity: 7 as Entity as number, e: 1 } } } as GroundFrameInputs;
      ground.render(inputs);
      expect(atSubmit).toEqual([[desk.camX, desk.camY, desk.zoom], [hand.camX, hand.camY, hand.zoom]]);   // the copy's submit, then the hand's and the frame's one
      expect(frames.map((f) => [f.target, f.view.camX, f.view.camY, f.view.zoom])).toEqual([["copy", -40, -30, 1.5], ["hand", 10, 20, 2.5], ["frame", -40, -30, 1.5]]);
      ground.dispose();
    } finally { undo(); }
  });
});
