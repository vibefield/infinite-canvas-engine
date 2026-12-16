// @vitest-environment node
// THE KEPT COPY IN THE GROUND (petition I63-d, 2026-12-04): while nothing of the desk's own picture moved since its last whole frame and
// only a host's pass is due, a frame is the kept copy of the desk's own picture (the clear colour and everything `drawFrame` draws),
// then the hosts' passes and the marks, each from its newest inputs — no kind's `prepare`, no object drawn. On the fake device
// (test/fake-gpu.ts: the frame's render passes log what they are told):
//  1. THE MAKING FRAME: the first host-only frame after a whole one prepares the last whole frame's inputs again (no build: the same
//     records) and draws the desk's own picture into the copy (`kept`), then the `ground` pass lays the copy, the hosts, the marks.
//  2. A USED FRAME: no kind's `prepare`, no `kept` pass — the copy laid, the hosts drawn over it, the marks over them; one submit.
//  3. ONLY THE PLAIN FRAME, ONLY THE SAME PICTURE: no copy before a whole frame, none for inputs whose picture is not the last whole
//     frame's, none in hand, none while the drawer draws, none over a host's underlays — the ground says so (undefined) and submits
//     nothing; the caller draws the frame whole.
//  4. STALE: a whole frame, a capture, a quarantine and a new canvas size each make the next host-only frame a making one.
//  5. THE TEXTURE: made at the first host-only frame, the canvas's size and format, `kept/desk`; let go once unused for the idle time
//     (`LAYER_IDLE_MS`, its due a registered time), at a size change and with the ground.
//  6. THE WATCH: a host's throw and its GPU error on the copy path go to the boundary's `host`, as on the whole path.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Ground, type GroundFrameInputs, type GroundStats, type RenderBoundary } from "../src/ground";
import type { HostPass } from "../src/host-pass";
import { HOLD_SHADER_FILES, holdShaders } from "../src/hold/shaders";
import type { KindPass, KindProgram } from "../src/kind";
import { LAYER_IDLE_MS } from "../src/kit/layer";
import { DEFAULT_GRID } from "../src/mat/grid";
import { MAT_SHADER_FILES, matShaders } from "../src/mat/shaders";
import { type MarksInput, NO_MARKS } from "../src/marks/layout";
import { MARKS_SHADER_FILES, marksShaders } from "../src/marks/shaders";
import { shaderText } from "../src/shaders";
import type { Surface } from "../src/engine/device";
import { themeFrom } from "../src/theme";
import { fakeDevice, installGpuFlags } from "./fake-gpu";

const VIEW = { camX: -40, camY: -30, zoom: 1.5, width: 1200, height: 800, dpr: 2 };
const THEME = themeFrom("light", { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } });
const MARKED: MarksInput = { ...NO_MARKS({ width: 1200, height: 800, dpr: 2 }), objects: [{ frame: { cx: 510, cy: 345, hx: 120, hy: 90, angle: 0, r: 6 }, style: "brackets", t: 1, alpha: 1, knobs: false }] };
/** A WGSL the fake device refuses (a validation error raised into the innermost validation scope open when it is made). */
const BROKEN = "fn host_broken() { nothing_declares_this; }";

/** The kind's prepares, counted (every slot, every target). */
const prepared = { n: 0 };
/** A kind whose run pushes a debug group naming its range, so the log shows where it drew. */
const sheetKind = (): KindProgram => {
  const pass = (): KindPass => ({
    spawn: pass,
    prepare: (_e, _slot, records) => { prepared.n += 1; return records.length; },
    drawRange: (p, first, end) => { p.pushDebugGroup(`kind sheet ${first}-${end}`); p.popDebugGroup(); },
    dispose: () => {},
  });
  return { name: "sheet", stratum: "things", create: async () => pass() };
};

/** A host that draws one quad with its own pipeline; `throws` its fault on purpose; what it was told, by `now`. */
interface Probe { readonly pass: HostPass; readonly nows: number[]; throws?: "prepare" | "gpu" | undefined }
function probeHost(name: string, device: () => GPUDevice): Probe {
  const probe: Probe = {
    nows: [],
    pass: {
      prepare(_encoder, frame) {
        probe.nows.push(frame.now);
        if (probe.throws === "prepare") throw new Error(`${name}: its prepare throws on purpose`);
        if (probe.throws === "gpu") device().createShaderModule({ code: BROKEN, label: `host/${name}` });
        return 1;
      },
      draw(pass) { pass.setPipeline({ label: `host/${name}` } as GPURenderPipeline); pass.draw(6, 1, 0, 0); },
      dispose: () => {},
    },
  };
  return probe;
}

/** A swap chain whose drawing buffer a test resizes. */
function surfaceOf(size: { w: number; h: number }): Surface {
  return {
    context: {} as GPUCanvasContext, format: "bgra8unorm",
    fit: () => ({ changed: false, width: size.w, height: size.h, cssWidth: size.w, cssHeight: size.h, dpr: 1 }),
    view: () => ({ label: "swap" }) as unknown as GPUTextureView,
    size: () => ({ w: size.w, h: size.h }),
  };
}

/** Every texture the device made: its descriptor and whether it was destroyed. */
interface Made { readonly label: string; readonly size: readonly number[]; readonly format: string; readonly usage: number; destroyed: boolean }

/** A ground of the sheet kind with the marks and the hand, a probe host `test` standing, its boundary's words recorded. */
async function groundOf(size = { w: 2400, h: 1600 }) {
  const log: string[] = [];
  const fake = fakeDevice(log, { refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined) });
  const made: Made[] = [];
  const own = fake.device.createTexture.bind(fake.device);
  (fake.device as unknown as { createTexture: (d: GPUTextureDescriptor) => GPUTexture }).createTexture = (d) => {
    const t = own(d);
    const row: Made = { label: d.label ?? "", size: [...(d.size as number[])], format: d.format, usage: d.usage, destroyed: false };
    made.push(row);
    return { ...t, destroy: () => { row.destroyed = true; } } as GPUTexture;
  };
  const threw: string[] = [];
  const said = (err: unknown): string => (err instanceof Error ? err.message : String(err));
  const boundary: RenderBoundary = {
    threw: (kind, call, err) => { threw.push(`${kind} ${call}: ${said(err)}`); },
    host: (name, call, err) => { threw.push(`host ${name} ${call}: ${said(err)}`); },
    scopes: "slot", device: fake.device, gpu: () => {}, gpuIn: () => {},
  };
  const ground = await Ground.create({
    device: fake.device, surface: surfaceOf(size), mat: matShaders(shaderText(MAT_SHADER_FILES)), kinds: [sheetKind()],
    marks: marksShaders(shaderText(MARKS_SHADER_FILES)), hold: holdShaders(shaderText(HOLD_SHADER_FILES)), boundary,
  });
  const probe = probeHost("test", () => fake.device);
  ground.hosts.push({ name: "test", pass: probe.pass });
  return { ground, log, threw, fake, made, probe, size };
}

/** The ground's door to the kept copy (petition I63-d) — asserted present, so a ground without one reads red on it. */
interface KeptGround {
  renderKept(inputs: GroundFrameInputs, now: number): (GroundStats & { readonly kept?: "made" | "used" }) | undefined;
  idleKept(now: number): void;
  keptIdleAt(): number;
  kept(): { readonly made: number; readonly bytes: number };
}
function keptOf(ground: Ground): KeptGround {
  const g = ground as unknown as Partial<KeptGround>;
  expect(typeof g.renderKept, "the ground's kept frame (petition I63-d)").toBe("function");
  return g as KeptGround;
}

const host = (now: number) => ({ now, frameOf: () => undefined });
const rest: GroundFrameInputs = { view: VIEW, grid: DEFAULT_GRID, theme: THEME, objects: [{ kind: "sheet", record: { id: "a" }, key: 7 }], marks: MARKED, host: host(1000) };
/** The same picture, a later clock: what the reflector hands a host-only frame. */
const later = (inputs: GroundFrameInputs, now: number): GroundFrameInputs => ({ ...inputs, host: host(now) });
/** The log from the last `pass` line it holds at or after `from`. */
const passes = (log: readonly string[], from = 0): string[] => log.slice(from).filter((l) => l.startsWith("pass "));

describe("the kept copy in the ground (petition I63-d)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  it("THE MAKING FRAME: the first host-only frame after a whole one prepares the same inputs again, draws the desk into the copy, then lays it, the host, the marks — one submit", async () => {
    const g = await groundOf();
    g.ground.render(rest);
    const k = keptOf(g.ground);
    const from = g.log.length;
    const before = { prepared: prepared.n, submits: g.fake.queue.submits };
    const stats = k.renderKept(later(rest, 1016), 1016);
    expect(stats?.kept).toBe("made");
    expect(stats?.kinds).toEqual({ sheet: 1 });
    expect(prepared.n - before.prepared, "the kinds prepared once again (no build: the same records)").toBe(1);
    expect(g.fake.queue.submits - before.submits).toBe(1);
    const log = g.log.slice(from);
    expect(passes(log)).toEqual(["pass kept", "pass ground"]);
    const ground = log.indexOf("pass ground");
    expect(log.indexOf("debug kind sheet 0-1"), "the desk's own picture drawn into the copy").toBeLessThan(ground);
    const lay = log.indexOf("pipeline kept/lay", ground);
    const hostAt = log.indexOf("pipeline host/test", ground);
    const marks = log.indexOf("pipeline marks", ground);
    expect(lay, log.join("\n")).toBeGreaterThan(ground);
    expect(log[lay + 2], "one full-screen triangle").toBe("draw 3");
    expect(hostAt, "the host over the copy").toBeGreaterThan(lay);
    expect(marks, "the marks over the host").toBeGreaterThan(hostAt);
    expect(log.slice(ground).some((l) => l.startsWith("debug kind")), "no object drawn in the frame's own pass").toBe(false);
    expect(g.probe.nows.at(-1), "the host told this frame's clock").toBe(1016);
    expect(k.kept().made).toBe(1);
  });

  it("A USED FRAME: no kind's prepare, no `kept` pass — the copy laid, the host over it, the marks over them; one submit", async () => {
    const g = await groundOf();
    g.ground.render(rest);
    const k = keptOf(g.ground);
    k.renderKept(later(rest, 1016), 1016);
    for (const now of [1032, 1048, 1064]) {
      const from = g.log.length;
      const before = { prepared: prepared.n, submits: g.fake.queue.submits };
      const stats = k.renderKept(later(rest, now), now);
      expect(stats?.kept).toBe("used");
      expect(stats?.kinds, "the stats of the frame the copy holds").toEqual({ sheet: 1 });
      expect(prepared.n - before.prepared).toBe(0);
      expect(g.fake.queue.submits - before.submits).toBe(1);
      const log = g.log.slice(from);
      expect(passes(log)).toEqual(["pass ground"]);
      expect(log.filter((l) => l.startsWith("pipeline")), log.join("\n")).toEqual(["pipeline kept/lay", "pipeline host/test", "pipeline marks"]);
      expect(g.probe.nows.at(-1)).toBe(now);
    }
    expect(k.kept().made).toBe(1);
  });

  it("ONLY THE PLAIN FRAME AND THE SAME PICTURE: before a whole frame, another picture, in hand, the drawer drawing, a host's underlay — no copy, nothing submitted", async () => {
    const g = await groundOf();
    const k = keptOf(g.ground);
    const submits = (): number => g.fake.queue.submits;
    let n = submits();
    expect(k.renderKept(later(rest, 1), 1), "no whole frame drawn yet").toBeUndefined();
    g.ground.render(rest);
    n = submits();
    const others: [string, GroundFrameInputs][] = [
      ["another picture (its own objects)", { ...rest, objects: [{ kind: "sheet", record: { id: "a" }, key: 7 }], host: host(2) }],
      ["the camera moved", { ...rest, view: { ...VIEW, camX: 0 }, host: host(2) }],
      ["an object in hand", { ...rest, held: { object: { kind: "sheet", record: {}, key: 7 }, view: VIEW, grid: DEFAULT_GRID, e: 1, blur: 14, dim: 0.3, filter: { saturate: 1, brightness: 1 }, light: THEME.matLight, stamp: "s" }, host: host(2) }],
      ["a host's underlay", { ...rest, underlays: [{ draw: () => {} }], host: host(2) }],
    ];
    for (const [why, inputs] of others) expect(k.renderKept(inputs, 2), why).toBeUndefined();
    expect(submits(), "nothing submitted for a refusal").toBe(n);
    // the drawer: present at a slide of 0 (shut) the frame may be kept; open, never
    const shut: GroundFrameInputs = { ...rest, tray: { p: 0, scroll: 0 } };
    g.ground.render(shut);
    expect(k.renderKept(later(shut, 3), 3)?.kept, "the drawer shut: no part of the frame").toBe("made");
    const open: GroundFrameInputs = { ...rest, tray: { p: 0.5, scroll: 0 } };
    g.ground.render(open);
    expect(k.renderKept(later(open, 4), 4), "the drawer drawing").toBeUndefined();
  });

  it("STALE: a whole frame, a capture and a quarantine each make the next host-only frame a making one", async () => {
    const g = await groundOf();
    const k = keptOf(g.ground);
    g.ground.render(rest);
    expect(k.renderKept(later(rest, 1), 1)?.kept).toBe("made");
    expect(k.renderKept(later(rest, 2), 2)?.kept).toBe("used");
    // a whole frame of the same picture: the copy is of an older frame — made again
    g.ground.render(rest);
    expect(k.renderKept(later(rest, 3), 3)?.kept).toBe("made");
    expect(k.renderKept(later(rest, 4), 4)?.kept).toBe("used");
    // a capture prepares the root again (its view block, the marks' buffers): the next host-only frame makes the copy again
    await g.ground.capture(rest, { scale: 0.5, marks: false });
    expect(k.renderKept(later(rest, 5), 5)?.kept).toBe("made");
    expect(k.renderKept(later(rest, 6), 6)?.kept).toBe("used");
    // a quarantine swaps the passes the copy was drawn with
    g.ground.quarantine("sheet");
    expect(k.renderKept(later(rest, 7), 7)?.kept).toBe("made");
    expect(k.kept().made).toBe(4);
  });

  it("THE TEXTURE: made at the first host-only frame — the canvas's size and format, `kept/desk` — let go once unused for the idle time, at a new size and with the ground", async () => {
    const g = await groundOf();
    const k = keptOf(g.ground);
    g.ground.render(rest);
    const keptTextures = (): Made[] => g.made.filter((m) => m.label === "kept/desk");
    expect(keptTextures(), "none before a host-only frame").toEqual([]);
    expect(k.kept().bytes).toBe(0);
    expect(k.keptIdleAt()).toBe(Number.POSITIVE_INFINITY);
    k.renderKept(later(rest, 1000), 1000);
    const [first] = keptTextures();
    expect(first).toMatchObject({ size: [2400, 1600], format: "bgra8unorm", usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, destroyed: false });
    expect(k.kept().bytes).toBe(2400 * 1600 * 4);
    k.renderKept(later(rest, 1100), 1100);
    expect(k.keptIdleAt(), "its let-go: the last use + the idle time").toBe(1100 + LAYER_IDLE_MS);
    k.idleKept(1100 + LAYER_IDLE_MS - 1);
    expect(first?.destroyed).toBe(false);
    k.idleKept(1100 + LAYER_IDLE_MS);
    expect(first?.destroyed, "let go after the idle time").toBe(true);
    expect(k.kept().bytes).toBe(0);
    expect(k.keptIdleAt()).toBe(Number.POSITIVE_INFINITY);
    // made again at the next host-only frame (a making one: the picture is drawn again)
    expect(k.renderKept(later(rest, 9000), 9000)?.kept).toBe("made");
    const second = keptTextures()[1];
    expect(second?.destroyed).toBe(false);
    // the canvas resized: the whole frame at the new size lets the old copy go at once; the next host-only frame makes one its size
    g.size.w = 1800;
    g.size.h = 1200;
    g.ground.render(rest);
    expect(second?.destroyed, "let go at a size change").toBe(true);
    expect(k.renderKept(later(rest, 9100), 9100)?.kept).toBe("made");
    const third = keptTextures()[2];
    expect(third?.size).toEqual([1800, 1200]);
    g.ground.dispose();
    expect(third?.destroyed, "let go with the ground").toBe(true);
    // NOTHING LEAKS: every copy made was let go
    expect(keptTextures().every((m) => m.destroyed)).toBe(true);
  });

  it("…a canvas resized between two host-only frames: the copy is never laid at another size — the next is a making frame at the new size", async () => {
    const g = await groundOf();
    const k = keptOf(g.ground);
    g.ground.render(rest);
    k.renderKept(later(rest, 1), 1);
    g.size.w = 2000;
    expect(k.renderKept(later(rest, 2), 2)?.kept).toBe("made");
    const textures = g.made.filter((m) => m.label === "kept/desk");
    expect(textures.map((m) => [m.size[0], m.destroyed])).toEqual([[2400, true], [2000, false]]);
  });

  it("THE WATCH: on the copy path a host's throw and its GPU error go to the boundary's `host`; the frame goes on and submits", async () => {
    const g = await groundOf();
    const k = keptOf(g.ground);
    g.ground.render(rest);
    k.renderKept(later(rest, 1), 1);
    g.probe.throws = "prepare";
    const n = g.fake.queue.submits;
    expect(k.renderKept(later(rest, 2), 2)?.kept).toBe("used");
    expect(g.fake.queue.submits).toBe(n + 1);
    expect(g.threw).toEqual(["host test prepare: test: its prepare throws on purpose"]);
    g.probe.throws = "gpu";
    k.renderKept(later(rest, 3), 3);
    await new Promise((r) => setTimeout(r, 0));
    expect(g.threw.at(-1)).toBe("host test prepare: a GPU error in its own scope — GPUValidationError: Error while parsing WGSL: unresolved value 'nothing_declares_this'");
    expect(g.fake.uncaptured).toEqual([]);
  });
});
