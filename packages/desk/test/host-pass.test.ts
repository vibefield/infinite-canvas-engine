// @vitest-environment node
// A HOST'S PASS IN THE GROUND (petition I63, slice I63-a): a host's own drawing inside the desk's frame — after every object, the live
// insides and the rulers, before the desk's marks and the drawer — on the fake device (test/fake-gpu.ts: the frame's render passes log
// what they are told). The ground holds the hosts in registration order (`Ground.hosts`, `FramePasses.hosts`) and asks each, per
// target, to prepare before the target's pass begins and to draw into it; it names nothing of what a host draws.
//  1. THE ORDER: the kind's run, the rulers, the host, then the marks; a host that prepares nothing draws nothing; the scissor and the
//     viewport are the whole attachment again after it; what one target hands the host (`HostFrame`).
//  2. THE BOUNDARY (the ground's half): a host's throw — in its prepare, in its draw, with a pass of its own left open — is handed to the
//     kind boundary's own call for hosts (`RenderBoundary.host`), the frame goes on and submits, nothing is left open; with no boundary the
//     throw leaves the frame. A GPU error a host's prepare or draw raises is caught in a validation scope of its own and is the host's,
//     never the device's uncaptured (unwatched with the boundary's scopes off, as the kinds').
//  3. THE HELD FRAME: the targets `copy` (only when its stamp moved), `hand` and `frame`, each with its own view; a host's `copyStamp`
//     remakes the copy.
//  4. THE CAPTURE: the target `capture`, the presented clock, the scaled dpr, the capture's own word on the marks.
//  5. The pencil's band, exported: `selectionGeometry` and `frameOnScreen` from the root barrel.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Ground, type GroundFrameInputs, type RenderBoundary } from "../src/ground";
import type { HostFrame, HostPass } from "../src/host-pass";
import { HOLD_SHADER_FILES, holdShaders } from "../src/hold/shaders";
import * as desk from "../src/index";
import type { KindPass, KindProgram } from "../src/kind";
import { DEFAULT_GRID } from "../src/mat/grid";
import { DEFAULT_MAT_CONFIG } from "../src/mat/layout";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { type MarkFrame, type MarksInput, NO_MARKS, unselectedMarks } from "../src/marks/layout";
import { MARKS_SHADER_FILES, marksShaders } from "../src/marks/shaders";
import { shaderText } from "../src/shaders";
import { themeFrom } from "../src/theme";
import { fakeDevice, fakeSurface, installGpuFlags } from "./fake-gpu";

const VIEW = { camX: -40, camY: -30, zoom: 1.5, width: 1200, height: 800, dpr: 2 };
const THEME = themeFrom("light", { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } });
/** The rulers printed on the mat, so the order shows them above the objects. */
const GRID = { ...DEFAULT_GRID, mat: { ...DEFAULT_MAT_CONFIG, ruler: { ...DEFAULT_MAT_CONFIG.ruler, on: true } } };
/** The sheet's silhouette in world units, and on screen under the view's camera. */
const SHEET: MarkFrame = { cx: 300, cy: 200, hx: 80, hy: 60, angle: 0, r: 4 };
const ON_SCREEN: MarkFrame = { cx: (300 + 40) * 1.5, cy: (200 + 30) * 1.5, hx: 120, hy: 90, angle: 0, r: 6 };
/** The sheet selected: its brackets, at rest. */
const MARKED: MarksInput = { ...NO_MARKS({ width: 1200, height: 800, dpr: 2 }), objects: [{ frame: ON_SCREEN, style: "brackets", t: 1, alpha: 1, knobs: false }] };

/** A kind whose run pushes a debug group naming its range (and its target), so the log shows where it drew. */
const sheetKind = (): KindProgram => {
  const pass = (): KindPass => {
    let target = "frame";
    return {
      spawn: pass,
      prepare: (_e, slot, records) => { target = slot.target ?? "frame"; return records.length; },
      drawRange: (p, first, end) => { p.pushDebugGroup(`kind sheet ${target} ${first}-${end}`); p.popDebugGroup(); },
      dispose: () => {},
    };
  };
  return { name: "sheet", stratum: "things", create: async () => pass() };
};

/** What a probe host does when asked, and what it was handed. */
interface Probe {
  readonly pass: HostPass;
  /** Every frame it was handed, in order. */
  readonly frames: HostFrame[];
  /** How much it prepares (0: nothing to draw). */
  count: number;
  /** A call that throws on purpose, and how: `open` begins a pass of its own on the encoder and pushes a debug group in it first. */
  throws?: "prepare" | "draw" | "open" | "copyStamp" | "gpu-prepare" | "gpu-draw" | undefined;
  stamp: string | undefined;
  disposed: number;
}

/**
 * A host that draws one instanced quad with its own pipeline `host/<name>`, narrowing the scissor and the viewport as it draws; `device`
 * the one it makes a module on when a GPU error is asked of it (a WGSL the fake device refuses).
 */
function probeHost(name: string, device?: () => GPUDevice): Probe {
  const probe: Probe = {
    frames: [], count: 1, stamp: undefined, disposed: 0,
    pass: {
      prepare(encoder, frame) {
        probe.frames.push(frame);
        if (probe.throws === "prepare") throw new Error(`${name}: its prepare throws on purpose`);
        if (probe.throws === "gpu-prepare") device?.().createShaderModule({ code: BROKEN, label: `host/${name}` });
        if (probe.throws === "open") {
          const own = encoder.beginRenderPass({ label: `host/${name}/own`, colorAttachments: [] });
          own.pushDebugGroup(`host/${name}/own`);
          throw new Error(`${name}: its prepare throws mid-pass on purpose`);
        }
        return probe.count;
      },
      draw(pass) {
        pass.setPipeline({ label: `host/${name}` } as GPURenderPipeline);
        pass.setScissorRect(10, 10, 20, 20);
        pass.setViewport(5, 5, 50, 50, 0, 1);
        if (probe.throws === "draw") { pass.pushDebugGroup(`host/${name}/rows`); throw new Error(`${name}: its draw throws on purpose`); }
        if (probe.throws === "gpu-draw") device?.().createShaderModule({ code: BROKEN, label: `host/${name}` });
        pass.draw(6, 1, 0, 0);
      },
      copyStamp: () => { if (probe.throws === "copyStamp") throw new Error(`${name}: its copyStamp throws on purpose`); return probe.stamp ?? ""; },
      dispose: () => { probe.disposed += 1; },
    },
  };
  return probe;
}

/** A WGSL the fake device refuses (a validation error raised into the innermost validation scope open when it is made). */
const BROKEN = "fn host_broken() { nothing_declares_this; }";

/**
 * A ground of the sheet kind on the fake device, with the marks and the hand; `boundary` the kind boundary a host hands it — its words
 * recorded: a kind's (`kind call: …`) and a host's (`host name call: …`) — and its GPU scopes (`scopes`, the desk's: the slot's).
 */
async function groundOf(opts: { readonly boundary?: boolean; readonly scopes?: RenderBoundary["scopes"] } = {}) {
  const log: string[] = [];
  const fake = fakeDevice(log, { refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined) });
  const threw: string[] = [];
  const said = (err: unknown): string => (err instanceof Error ? err.message : String(err));
  const boundary: RenderBoundary = {
    threw: (kind, call, err) => { threw.push(`${kind} ${call}: ${said(err)}`); },
    host: (name, call, err) => { threw.push(`host ${name} ${call}: ${said(err)}`); },
    scopes: opts.scopes ?? "slot", device: fake.device,
    gpu: (kind, error) => { threw.push(`gpu ${kind}: ${error.message}`); },
    gpuIn: (kinds, error) => { threw.push(`gpu one of ${kinds.join(", ")}: ${error.message}`); },
  };
  const ground = await Ground.create({
    device: fake.device, surface: fakeSurface(2400, 1600), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds: [sheetKind()],
    marks: marksShaders(shaderText(MARKS_SHADER_FILES)), hold: holdShaders(shaderText(HOLD_SHADER_FILES)),
    ...(opts.boundary === true ? { boundary } : {}),
  });
  ground.grid = GRID;
  return { ground, log, threw, fake };
}

/** The ground's host passes (petition I63) — none at first — then `probe` registered under `name`. */
function attach(ground: Ground, name: string, probe: Probe): void {
  const hosts = (ground as unknown as { hosts?: { name: string; pass: HostPass }[] }).hosts;
  expect(hosts, "the ground's host passes, in registration order (petition I63)").toEqual([]);
  hosts?.push({ name, pass: probe.pass });
}

/** The host inputs a reflector hands the ground: the flush's clock and the objects' frames as drawn. */
const host = (now: number, held?: { readonly entity: number; readonly e: number }) => ({ now, frameOf: (e: number) => (e === 7 ? SHEET : undefined), ...(held !== undefined ? { held } : {}) });
const rest: GroundFrameInputs = { view: VIEW, grid: GRID, theme: THEME, objects: [{ kind: "sheet", record: { id: "a" }, key: 7 }], marks: MARKED, host: host(1234.5) } as GroundFrameInputs;
const heldAt = (stamp: string, e = 1): GroundFrameInputs => ({
  ...rest,
  held: { object: { kind: "sheet", record: { id: "a" }, key: 7 }, view: { ...VIEW, camX: 10, camY: 20, zoom: 2.5 }, grid: DEFAULT_GRID, e, blur: 14, dim: 0.3, filter: { saturate: 1, brightness: 1 }, light: THEME.matLight, stamp },
  host: host(2000, { entity: 7, e }),
} as GroundFrameInputs);

/** Where each line first appears in the log at or after `from` (−1: nowhere). */
const at = (log: readonly string[], line: string, from = 0): number => log.indexOf(line, from);

describe("a host's pass in the ground (petition I63, I63-a)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  it("THE ORDER: the kind's run, the rulers, the host, then the marks — the scissor and the viewport whole again after it", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    const log = g.log;
    const kind = at(log, "debug kind sheet frame 0-1");
    const host = at(log, "pipeline host/test");
    const marks = at(log, "pipeline marks");
    const rulers = log.lastIndexOf("pipeline mat/mat", host);
    expect(kind, log.join("\n")).toBeGreaterThan(0);
    expect(rulers, "the rulers after the kind's run").toBeGreaterThan(kind);
    expect(host, "the host after the rulers").toBeGreaterThan(rulers);
    expect(marks, "the marks after the host").toBeGreaterThan(host);
    // after its draw, before the marks: the whole attachment again, the scissor and the viewport
    expect(log.slice(at(log, "draw 6,1,0,0", host) + 1, marks)).toEqual(["scissor 0,0,2400,1600", "viewport 0,0,2400,1600"]);
    // one prepare, for the frame
    expect(probe.frames).toHaveLength(1);
  });

  it("what a target hands the host at rest: the frame's target, clock, view, size, light, theme and marks — and each object's frame as drawn", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    const f = probe.frames[0] as HostFrame;
    expect({ target: f.target, now: f.now, view: f.view, size: f.size, light: f.light, theme: f.theme, marks: f.marks, capture: f.capture, held: f.held })
      .toEqual({ target: "frame", now: 1234.5, view: VIEW, size: { w: 2400, h: 1600 }, light: THEME.matLight, theme: THEME, marks: MARKED, capture: undefined, held: undefined });
    expect(f.frameOf(7)).toEqual(SHEET);
    expect(f.frameOf(8)).toBeUndefined();
  });

  it("a host that prepares nothing draws nothing: no host pipeline in the frame", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    probe.count = 0;
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    expect(probe.frames.map((f) => f.target)).toEqual(["frame"]);
    expect(g.log).not.toContain("pipeline host/test");
    expect(at(g.log, "pipeline marks")).toBeGreaterThan(0);
  });

  it("THE BOUNDARY: a prepare that throws is handed to the boundary's own call for hosts — the frame goes on and submits, the kind and the marks drew, nothing is drawn of the host", async () => {
    const g = await groundOf({ boundary: true });
    const probe = probeHost("test");
    probe.throws = "prepare";
    attach(g.ground, "test", probe);
    const submits = g.fake.queue.submits;
    expect(() => g.ground.render(rest)).not.toThrow();
    expect(g.threw).toEqual(["host test prepare: test: its prepare throws on purpose"]);
    expect(g.fake.queue.submits - submits).toBe(1);
    expect(g.log).toContain("debug kind sheet frame 0-1");
    expect(g.log).toContain("pipeline marks");
    expect(g.log).not.toContain("pipeline host/test");
    expect(g.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
  });

  it("…a prepare that throws with a pass of its own left open: the pass is closed, the frame's encoder stays usable", async () => {
    const g = await groundOf({ boundary: true });
    const probe = probeHost("test");
    probe.throws = "open";
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    expect(g.threw).toEqual(["host test prepare: test: its prepare throws mid-pass on purpose"]);
    expect(g.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
    expect(g.log).toContain("pipeline marks");
  });

  it("…a draw that throws inside a debug group of its own: popped back, the scissor and the viewport whole again, the marks drawn over", async () => {
    const g = await groundOf({ boundary: true });
    const probe = probeHost("test");
    probe.throws = "draw";
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    expect(g.threw).toEqual(["host test draw: test: its draw throws on purpose"]);
    expect(g.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
    const host = at(g.log, "pipeline host/test");
    const marks = at(g.log, "pipeline marks");
    expect(marks).toBeGreaterThan(host);
    expect(g.log.slice(host, marks)).toContain("debug end");
    expect(g.log.slice(marks - 2, marks)).toEqual(["scissor 0,0,2400,1600", "viewport 0,0,2400,1600"]);
  });

  it("…with no boundary (a unit's ground, the oracle's) a host's throw leaves the frame, as the desk's own passes' do", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    probe.throws = "prepare";
    attach(g.ground, "test", probe);
    expect(() => g.ground.render(rest)).toThrow("test: its prepare throws on purpose");
  });

  it("THE GPU SCOPE: a GPU error a host's prepare raises is caught in a validation scope of its own — the host's, told once the device answers, never the device's uncaptured; the frame drew", async () => {
    const g = await groundOf({ boundary: true });
    const probe = probeHost("test", () => g.fake.device);
    probe.throws = "gpu-prepare";
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    await new Promise((r) => setTimeout(r, 0));
    expect(g.threw).toEqual(["host test prepare: a GPU error in its own scope — GPUValidationError: Error while parsing WGSL: unresolved value 'nothing_declares_this'"]);
    expect(g.fake.uncaptured).toEqual([]);
    expect(g.log).toContain("debug kind sheet frame 0-1");
    expect(g.log).toContain("pipeline host/test");
  });

  it("…and one its draw raises, in the open pass: the host's too", async () => {
    const g = await groundOf({ boundary: true });
    const probe = probeHost("test", () => g.fake.device);
    probe.throws = "gpu-draw";
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    await new Promise((r) => setTimeout(r, 0));
    expect(g.threw).toEqual(["host test draw: a GPU error in its own scope — GPUValidationError: Error while parsing WGSL: unresolved value 'nothing_declares_this'"]);
    expect(g.fake.uncaptured).toEqual([]);
  });

  it("…with the boundary's scopes off, a host is watched no more than a kind is: the error is the device's", async () => {
    const g = await groundOf({ boundary: true, scopes: "off" });
    const probe = probeHost("test", () => g.fake.device);
    probe.throws = "gpu-prepare";
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    await new Promise((r) => setTimeout(r, 0));
    expect(g.threw).toEqual([]);
    expect(g.fake.uncaptured.map((e) => e.message)).toEqual(["Error while parsing WGSL: unresolved value 'nothing_declares_this'"]);
  });

  it("THE HELD FRAME: `copy` (only when the stamp moved), `hand`, then `frame` — each target's own view and size, no marks, the hand's carry", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    attach(g.ground, "test", probe);
    g.ground.render(heldAt("s1"));
    const seen = (): unknown[] => probe.frames.map((f) => ({ target: f.target, view: f.view, size: f.size, marks: f.marks, held: f.held, now: f.now }));
    const held = { entity: 7, e: 1 };
    expect(seen()).toEqual([
      { target: "copy", view: { ...VIEW, dpr: 1 }, size: { w: 1200, h: 800 }, marks: undefined, held, now: 2000 },
      { target: "hand", view: { ...VIEW, camX: 10, camY: 20, zoom: 2.5 }, size: { w: 2400, h: 1600 }, marks: undefined, held, now: 2000 },
      { target: "frame", view: VIEW, size: { w: 2400, h: 1600 }, marks: undefined, held, now: 2000 },
    ]);
    expect(probe.frames[1]?.light).toBe(THEME.matLight);
    // each drawn into its own pass: the copy's, the hand's, the frame's (over the composite)
    const passes = ["pass hold/copy", "pass hold/hand", "pass hold"].map((p) => at(g.log, p));
    const draws = g.log.flatMap((l, i) => (l === "pipeline host/test" ? [i] : []));
    expect(draws).toHaveLength(3);
    expect(draws[0]).toBeGreaterThan(passes[0] as number);
    expect(draws[0]).toBeLessThan(passes[1] as number);
    expect(draws[1]).toBeGreaterThan(passes[1] as number);
    expect(draws[1]).toBeLessThan(passes[2] as number);
    expect(draws[2]).toBeGreaterThan(passes[2] as number);
    // the next held frame on the same stamp: the copy stands — the hand and the frame alone
    probe.frames.length = 0;
    g.ground.render(heldAt("s1"));
    expect(probe.frames.map((f) => f.target)).toEqual(["hand", "frame"]);
    expect(g.ground.heldCopies()).toBe(1);
  });

  it("…a host's `copyStamp` is joined to the copy's: a new one remakes the copy (`heldCopies()` + 1), the same one keeps it", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    probe.stamp = "a";
    attach(g.ground, "test", probe);
    g.ground.render(heldAt("s1"));
    expect(g.ground.heldCopies()).toBe(1);
    probe.frames.length = 0;
    g.ground.render(heldAt("s1"));
    expect(probe.frames.map((f) => f.target)).toEqual(["hand", "frame"]);
    expect(g.ground.heldCopies()).toBe(1);
    probe.frames.length = 0;
    probe.stamp = "b";
    g.ground.render(heldAt("s1"));
    expect(probe.frames.map((f) => f.target)).toEqual(["copy", "hand", "frame"]);
    expect(g.ground.heldCopies()).toBe(2);
  });

  it("…a `copyStamp` that throws is the host's: handed to the boundary, the host draws nothing more this frame, the held frame drawn", async () => {
    const g = await groundOf({ boundary: true });
    const probe = probeHost("test");
    probe.throws = "copyStamp";
    attach(g.ground, "test", probe);
    const submits = g.fake.queue.submits;
    g.ground.render(heldAt("s1"));
    expect(g.threw).toEqual(["host test copyStamp: test: its copyStamp throws on purpose"]);
    expect(probe.frames).toEqual([]);
    expect(g.fake.queue.submits - submits).toBe(2);   // the copy's submit and the frame's
    expect(g.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
  });

  it("THE CAPTURE: the target `capture`, the presented frame's clock, the capture's dpr and size, its own word on the marks — the selection's marks gone with `marks: false`", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    attach(g.ground, "test", probe);
    g.ground.render(rest);
    probe.frames.length = 0;
    await g.ground.capture(rest, { scale: 0.5, marks: false });
    await g.ground.capture(rest);
    const scaled = { ...VIEW, dpr: 1 };
    expect(probe.frames.map((f) => ({ target: f.target, now: f.now, view: f.view, size: f.size, capture: f.capture }))).toEqual([
      { target: "capture", now: 1234.5, view: scaled, size: { w: 1200, h: 800 }, capture: { marks: false } },
      { target: "capture", now: 1234.5, view: VIEW, size: { w: 2400, h: 1600 }, capture: { marks: true } },
    ]);
    expect(probe.frames[0]?.marks).toEqual(unselectedMarks({ ...MARKED, view: { ...MARKED.view, dpr: 1 } }));
    expect(probe.frames[1]?.marks).toEqual(MARKED);
    expect(probe.frames[0]?.frameOf(7)).toEqual(SHEET);
  });

  it("…a held frame's capture: its last pass is the capture's, with the capture's word", async () => {
    const g = await groundOf();
    const probe = probeHost("test");
    attach(g.ground, "test", probe);
    g.ground.render(heldAt("s1"));
    probe.frames.length = 0;
    await g.ground.capture(heldAt("s1"), { marks: false });
    expect(probe.frames.map((f) => [f.target, f.capture])).toEqual([["hand", undefined], ["capture", { marks: false }]]);
  });

  it("the pencil's band, exported from the root barrel: `selectionGeometry` and `frameOnScreen`", () => {
    const api = desk as unknown as Record<string, unknown>;
    expect([typeof api.selectionGeometry, typeof api.frameOnScreen]).toEqual(["function", "function"]);
  });
});
