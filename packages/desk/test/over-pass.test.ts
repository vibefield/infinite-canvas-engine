// @vitest-environment node
// A HOST'S OVER PASS IN THE GROUND (petition I65, 2026-12-06): a pass drawn LAST, over the whole frame, handed the frame beneath it as a
// texture (`beneath`). On the fake device (test/fake-gpu.ts: the frame's render passes log what they are told; each pass's attachment is
// read off its descriptor here):
//  1. TODAY'S FRAME: with no over pass, and with one that rests, a frame is today's — the `ground` pass into the swap chain, no texture,
//     one submit. A pass that answers 0 is asked once (the texture is chosen before it answers: that frame lays it alone — the cut's
//     cost) and then RESTS: every frame after is today's until its host stirs it.
//  2. THE REST FRAME with one that draws: the frame's last pass into the texture (`over/beneath`), each over pass's `prepare` — its own
//     passes there, after the frame's — then ONE pass `over` into the swap chain: the texture laid whole, the over passes' `draw`s. One
//     submit. Its frame: the clock, this frame's view, size, light and theme, and `beneath` — the texture's view.
//  3. THE KEPT FRAME (I63-d) and THE HELD FRAME: the kept copy's `ground` pass, and the held frame's LAST pass (never the copy's or the
//     hand's), into the texture, then the `over` pass. A capture draws no over pass and asks none.
//  4. ONLY THE OVER PASSES MOVED (`renderOver`): no kind's, host's or marks' prepare, no `ground` pass — the texture laid again and the
//     over passes over it, one submit; refused (nothing submitted) whenever the texture may not hold the frame beneath.
//  5. THE TEXTURE: made by the first frame that needs it, the canvas's size and format, `over/beneath`; let go once no over pass has
//     drawn for the idle time (`LAYER_IDLE_MS`, a registered time), at a size change, when none stands, with the ground. Nothing leaks.
//  6. THE WATCH: a throw in `prepare`, in `draw`, a GPU error raised in its own pass — the boundary's `host`, under its name; the frame
//     goes on and submits, nothing left open.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
const HAND = { camX: 10, camY: 20, zoom: 2.5, width: 1200, height: 800, dpr: 2 };
const THEME = themeFrom("light", { canvasBg: { token: "--bg", css: "#fafafa" }, select: { token: "--sel", css: "#4a90d9" } });
const MARKED: MarksInput = { ...NO_MARKS({ width: 1200, height: 800, dpr: 2 }), objects: [{ frame: { cx: 510, cy: 345, hx: 120, hy: 90, angle: 0, r: 6 }, style: "brackets", t: 1, alpha: 1, knobs: false }] };
/** A WGSL the fake device refuses (a validation error raised into the innermost validation scope open when it is made). */
const BROKEN = "fn over_broken() { nothing_declares_this; }";

/** An over pass's frame as this test reads it (petition I65 — `OverFrame`). */
interface OverFrameSeen {
  readonly now: number;
  readonly view: { readonly camX: number; readonly camY: number; readonly zoom: number; readonly width: number; readonly height: number; readonly dpr: number };
  readonly size: { readonly w: number; readonly h: number };
  readonly light: unknown;
  readonly theme: unknown;
  readonly beneath: GPUTextureView;
}
interface OverPassSeen { prepare(encoder: GPUCommandEncoder, frame: OverFrameSeen): number; draw(pass: GPURenderPassEncoder): void; dispose(): void }
/** An over pass's seat on the ground (`OverSeat`): its name, its pass, and whether it rests (it answered 0 when last asked). */
interface SeatSeen { readonly name: string; readonly pass: OverPassSeen; rests: boolean }
interface OverWord { readonly beneath: "made" | "used"; readonly drawn: number }
/** The ground's over passes (petition I65) — asserted present, so a ground without them reads red on it. */
interface OverGround {
  readonly overs: SeatSeen[];
  renderOver(inputs: GroundFrameInputs, now: number): (GroundStats & { readonly over?: OverWord }) | undefined;
  renderKept(inputs: GroundFrameInputs, now: number): (GroundStats & { readonly over?: OverWord }) | undefined;
  idleOver(now: number): void;
  overIdleAt(): number;
  over(): { readonly made: number; readonly bytes: number };
}
function overOf(ground: Ground): OverGround {
  const g = ground as unknown as Partial<OverGround>;
  expect(Array.isArray(g.overs), "the ground's over passes (petition I65)").toBe(true);
  return g as OverGround;
}
const overWord = (stats: GroundStats | undefined): OverWord | undefined => (stats as (GroundStats & { readonly over?: OverWord }) | undefined)?.over;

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

/** An over pass of the test's: what it was told; `answer` its prepare's; `own` — it records a pass of its own there; `throws` its fault. */
interface OverProbe {
  readonly pass: OverPassSeen;
  readonly frames: OverFrameSeen[];
  answer: number;
  own: boolean;
  throws?: "prepare" | "draw" | "gpu" | undefined;
}
function overProbe(name: string, device: () => GPUDevice): OverProbe {
  const probe: OverProbe = {
    frames: [], answer: 1, own: false,
    pass: {
      prepare(encoder, frame) {
        probe.frames.push(frame);
        if (probe.own || probe.throws === "gpu" || probe.throws === "prepare") {
          // a pass of its own, reading `beneath` (its fault raised inside it, or thrown with it left open)
          const p = encoder.beginRenderPass({ label: `${name}/own`, colorAttachments: [{ view: { label: `${name}/own view` } as unknown as GPUTextureView, loadOp: "clear", storeOp: "store" }] });
          p.pushDebugGroup(`${name} reads ${(frame.beneath as unknown as { label: string }).label}`);
          if (probe.throws === "gpu") device().createShaderModule({ code: BROKEN, label: `over/${name}` });
          if (probe.throws === "prepare") throw new Error(`${name}: its prepare throws on purpose`);
          p.popDebugGroup();
          p.end();
        }
        return probe.answer;
      },
      draw(pass) {
        if (probe.throws === "draw") throw new Error(`${name}: its draw throws on purpose`);
        pass.setPipeline({ label: `over/${name}` } as GPURenderPipeline);
        pass.draw(3);
      },
      dispose: () => {},
    },
  };
  return probe;
}

/** A host's pass that draws one quad (petition I63) — its prepares counted. */
function hostProbe(name: string): { readonly pass: HostPass; asked: number } {
  const probe = {
    asked: 0,
    pass: {
      prepare: () => { probe.asked += 1; return 1; },
      draw(p: GPURenderPassEncoder) { p.setPipeline({ label: `host/${name}` } as GPURenderPipeline); p.draw(6, 1, 0, 0); },
      dispose: () => {},
    } as HostPass,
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

/** A ground of the sheet kind with the marks and the hand and a host's pass `mid` standing; each render pass's attachment recorded (`into`). */
async function groundOf(size = { w: 2400, h: 1600 }) {
  const log: string[] = [];
  const into: string[] = [];
  const fake = fakeDevice(log, { refuse: (code) => (code === BROKEN ? "unresolved value 'nothing_declares_this'" : undefined) });
  const made: Made[] = [];
  const dev = fake.device as unknown as { createTexture: (d: GPUTextureDescriptor) => GPUTexture; createCommandEncoder: (d?: GPUCommandEncoderDescriptor) => GPUCommandEncoder };
  const texture = dev.createTexture.bind(dev);
  dev.createTexture = (d) => {
    const t = texture(d);
    const row: Made = { label: d.label ?? "", size: [...(d.size as number[])], format: d.format, usage: d.usage, destroyed: false };
    made.push(row);
    return { ...t, destroy: () => { row.destroyed = true; } } as GPUTexture;
  };
  const encoderOf = dev.createCommandEncoder.bind(dev);
  dev.createCommandEncoder = (d) => {
    const enc = encoderOf(d);
    const begin = enc.beginRenderPass.bind(enc);
    enc.beginRenderPass = (desc) => {
      into.push(((desc.colorAttachments as readonly GPURenderPassColorAttachment[])[0]?.view as unknown as { label: string }).label);
      return begin(desc);
    };
    return enc;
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
  const host = hostProbe("mid");
  ground.hosts.push({ name: "mid", pass: host.pass });
  const top = overProbe("top", () => fake.device);
  /** What one call drew: its log, its passes and their attachments, its submits. */
  const frame = <T>(fn: () => T): { readonly result: T; readonly log: string[]; readonly passes: string[]; readonly into: string[]; readonly submits: number } => {
    const at = { log: log.length, into: into.length, submits: fake.queue.submits };
    const result = fn();
    const slice = log.slice(at.log);
    return { result, log: slice, passes: slice.filter((l) => l.startsWith("pass ")), into: into.slice(at.into), submits: fake.queue.submits - at.submits };
  };
  return { ground, log, into, threw, fake, made, host, top, size, frame };
}

const host = (now: number) => ({ now, frameOf: () => undefined });
const rest: GroundFrameInputs = { view: VIEW, grid: DEFAULT_GRID, theme: THEME, objects: [{ kind: "sheet", record: { id: "a" }, key: 7 }], marks: MARKED, host: host(1000) };
/** The same picture, a later clock: what the reflector hands a frame in which only a host's pass, or an over pass, moved. */
const later = (inputs: GroundFrameInputs, now: number): GroundFrameInputs => ({ ...inputs, host: host(now) });
const HELD_OBJECT = { kind: "sheet", record: {}, key: 7 };
const held: GroundFrameInputs = { view: VIEW, grid: DEFAULT_GRID, theme: THEME, objects: [HELD_OBJECT], held: { object: HELD_OBJECT, view: HAND, grid: DEFAULT_GRID, e: 1, blur: 14, dim: 0.3, filter: { saturate: 1, brightness: 1 }, light: THEME.matLight, stamp: "s" }, host: { now: 2000, frameOf: () => undefined, held: { entity: 7, e: 1 } } };
const BENEATH = "over/beneath view";
const beneathTextures = (made: readonly Made[]): Made[] => made.filter((m) => m.label === "over/beneath");

describe("a host's over pass in the ground (petition I65)", () => {
  const undo: (() => void)[] = [];
  beforeAll(() => { undo.push(installGpuFlags()); });
  afterAll(() => { for (const u of undo.splice(0)) u(); });

  it("TODAY'S FRAME: no over pass, and one that rests — the `ground` pass into the swap chain, no texture, one submit; one that answers 0 is asked once, then rests until it is stirred", async () => {
    const g = await groundOf();
    const o = overOf(g.ground);
    g.ground.render(rest);
    const today = g.frame(() => g.ground.render(rest));
    expect(today.passes).toEqual(["pass ground"]);
    expect(today.into).toEqual(["swap"]);
    expect(today.submits).toBe(1);
    // a seat that rests: the frame is today's, line for line, and the pass is not asked
    const seat: SeatSeen = { name: "top", pass: g.top.pass, rests: true };
    o.overs.push(seat);
    const resting = g.frame(() => g.ground.render(rest));
    expect(resting.log).toEqual(today.log);
    expect(resting.into).toEqual(["swap"]);
    expect(resting.submits).toBe(1);
    expect(g.top.frames).toEqual([]);
    expect(overWord(resting.result), "no over pass asked: the stats say none").toBeUndefined();
    // one that answers 0: asked once — the texture chosen before it answers, so that frame lays it with nothing over it — then it rests
    seat.rests = false;
    g.top.answer = 0;
    const first = g.frame(() => g.ground.render(rest));
    expect(first.passes).toEqual(["pass ground", "pass over"]);
    expect(first.into).toEqual([BENEATH, "swap"]);
    expect(first.log.filter((l) => l.startsWith("pipeline")).slice(-1), "the lay alone over it").toEqual(["pipeline kept/lay"]);
    expect(overWord(first.result)).toEqual({ beneath: "made", drawn: 0 });
    expect(g.top.frames).toHaveLength(1);
    expect(seat.rests, "it answered 0: it rests").toBe(true);
    const textures = beneathTextures(g.made).length;
    for (let i = 0; i < 3; i++) {
      const after = g.frame(() => g.ground.render(rest));
      expect(after.log, `frame ${i} after it rests: today's`).toEqual(today.log);
      expect(after.into).toEqual(["swap"]);
      expect(after.submits).toBe(1);
    }
    expect(g.top.frames, "not asked while it rests").toHaveLength(1);
    expect(beneathTextures(g.made)).toHaveLength(textures);
    // stirred (its door's wake, its due): asked again, and drawn
    seat.rests = false;
    g.top.answer = 1;
    const again = g.frame(() => g.ground.render(rest));
    expect(again.passes).toEqual(["pass ground", "pass over"]);
    expect(again.log).toContain("pipeline over/top");
    expect(seat.rests).toBe(false);
  });

  it("THE REST FRAME: the frame's last pass into the texture, then ONE `over` pass into the swap chain — the texture laid (one triangle), the over pass over it; one submit; its frame told", async () => {
    const g = await groundOf();
    g.ground.render(rest);   // (a ground's first frame runs the mat's wind once: the rows below read a frame after it)
    const o = overOf(g.ground);
    o.overs.push({ name: "top", pass: g.top.pass, rests: false });
    const f = g.frame(() => g.ground.render(rest));
    expect(f.passes).toEqual(["pass ground", "pass over"]);
    expect(f.into).toEqual([BENEATH, "swap"]);
    expect(f.submits).toBe(1);
    const at = f.log.indexOf("pass over");
    const beneath = f.log.slice(0, at);
    const over = f.log.slice(at);
    // the frame beneath: the objects, the host's pass, the marks — all of it in the texture
    expect(beneath.some((l) => l.startsWith("debug kind sheet"))).toBe(true);
    expect(beneath).toContain("pipeline host/mid");
    expect(beneath).toContain("pipeline marks");
    // over it: the texture laid whole, then the over pass
    expect(over.filter((l) => l.startsWith("pipeline")), over.join("\n")).toEqual(["pipeline kept/lay", "pipeline over/top"]);
    expect(over[over.indexOf("pipeline kept/lay") + 2], "one full-screen triangle").toBe("draw 3");
    expect(overWord(f.result)).toEqual({ beneath: "made", drawn: 1 });
    expect(f.result.kinds).toEqual({ sheet: 1 });
    const told = g.top.frames.at(-1) as OverFrameSeen;
    expect(told.now).toBe(1000);
    expect(told.view).toBe(VIEW);
    expect(told.size).toEqual({ w: 2400, h: 1600 });
    expect(told.light).toBe(THEME.matLight);
    expect(told.theme).toBe(THEME);
    expect((told.beneath as unknown as { label: string }).label, "the texture the frame was drawn into").toBe(BENEATH);
  });

  it("…its prepare's own pass: recorded after the frame's pass and before the `over` pass, its frame's `beneath` the texture drawn into", async () => {
    const g = await groundOf();
    g.ground.render(rest);   // (a ground's first frame runs the mat's wind once: the rows below read a frame after it)
    overOf(g.ground).overs.push({ name: "top", pass: g.top.pass, rests: false });
    g.top.own = true;
    const f = g.frame(() => g.ground.render(rest));
    expect(f.passes).toEqual(["pass ground", "pass top/own", "pass over"]);
    expect(f.into).toEqual([BENEATH, "top/own view", "swap"]);
    expect(f.log).toContain(`debug top reads ${BENEATH}`);
    expect(f.submits).toBe(1);
    expect(g.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
  });

  it("…several over passes: each asked, in registration order, every one handed the SAME `beneath` — no chain — and drawn in that order over the one lay", async () => {
    const g = await groundOf();
    g.ground.render(rest);   // (a ground's first frame runs the mat's wind once: the rows below read a frame after it)
    const second = overProbe("second", () => g.fake.device);
    overOf(g.ground).overs.push({ name: "top", pass: g.top.pass, rests: false }, { name: "second", pass: second.pass, rests: false });
    const f = g.frame(() => g.ground.render(rest));
    expect(f.passes).toEqual(["pass ground", "pass over"]);
    const over = f.log.slice(f.log.indexOf("pass over"));
    expect(over.filter((l) => l.startsWith("pipeline"))).toEqual(["pipeline kept/lay", "pipeline over/top", "pipeline over/second"]);
    expect(second.frames.at(-1)?.beneath).toBe(g.top.frames.at(-1)?.beneath);
    expect(overWord(f.result)?.drawn).toBe(2);
  });

  it("THE KEPT FRAME (I63-d): the kept copy laid into the texture with the host and the marks, then the `over` pass — no kind's prepare once the copy is made", async () => {
    const g = await groundOf();
    const o = overOf(g.ground);
    o.overs.push({ name: "top", pass: g.top.pass, rests: false });
    g.ground.render(rest);
    const making = g.frame(() => o.renderKept(later(rest, 1016), 1016));
    expect(making.passes).toEqual(["pass kept", "pass ground", "pass over"]);
    expect(making.into).toEqual(["kept/desk view", BENEATH, "swap"]);
    expect(making.result?.kept).toBe("made");
    expect(overWord(making.result)).toEqual({ beneath: "made", drawn: 1 });
    const before = prepared.n;
    const used = g.frame(() => o.renderKept(later(rest, 1032), 1032));
    expect(used.passes).toEqual(["pass ground", "pass over"]);
    expect(used.into).toEqual([BENEATH, "swap"]);
    expect(used.submits).toBe(1);
    expect(prepared.n).toBe(before);
    const ground = used.log.slice(0, used.log.indexOf("pass over"));
    expect(ground.filter((l) => l.startsWith("pipeline"))).toEqual(["pipeline kept/lay", "pipeline host/mid", "pipeline marks"]);
    expect(used.result?.kept).toBe("used");
    expect(overWord(used.result)).toEqual({ beneath: "made", drawn: 1 });
    expect(g.top.frames.at(-1)?.now).toBe(1032);
  });

  it("THE HELD FRAME: the copy and the hand draw no over pass; the frame's LAST pass — the presented one — into the texture, then `over` into the swap chain, in its submit", async () => {
    const g = await groundOf();
    overOf(g.ground).overs.push({ name: "top", pass: g.top.pass, rests: false });
    const f = g.frame(() => g.ground.render(held));
    expect(f.passes.slice(-3)).toEqual(["pass hold/hand", "pass hold", "pass over"]);
    expect(f.into.slice(-3)).toEqual(["hold/hand view", BENEATH, "swap"]);
    expect(f.into.filter((v) => v === BENEATH), "the copy and the hand are their own targets").toHaveLength(1);
    expect(f.submits, "the copy's own submit, then the hand's and the frame's one").toBe(2);
    expect(g.top.frames).toHaveLength(1);
    expect(g.top.frames[0]?.view, "the presented frame's view, never the hand's").toBe(VIEW);
    expect(overWord(f.result)).toEqual({ beneath: "made", drawn: 1 });
  });

  it("A CAPTURE draws no over pass and asks none — at rest and in hand; the presented frames go on drawing it", async () => {
    const g = await groundOf();
    overOf(g.ground).overs.push({ name: "top", pass: g.top.pass, rests: false });
    g.ground.render(rest);
    const asked = g.top.frames.length;
    const shot = g.frame(() => g.ground.capture(rest, { scale: 0.5 }));
    await shot.result;
    expect(shot.passes).toEqual(["pass ground"]);
    expect(shot.into).toEqual(["capture/still view"]);
    expect(shot.log.some((l) => l.startsWith("pipeline over/"))).toBe(false);
    g.ground.render(held);
    const heldShot = g.frame(() => g.ground.capture(held));
    await heldShot.result;
    expect(heldShot.passes.at(-1)).toBe("pass capture");
    expect(heldShot.into.includes(BENEATH)).toBe(false);
    expect(g.top.frames.length, "asked by the two presented frames alone").toBe(asked + 1);
  });

  it("ONLY THE OVER PASSES MOVED (`renderOver`): no kind's, host's or marks' prepare and no `ground` pass — the texture laid again, the over passes over it; one submit", async () => {
    const g = await groundOf();
    const o = overOf(g.ground);
    o.overs.push({ name: "top", pass: g.top.pass, rests: false });
    g.ground.render(rest);
    const marks = vi.spyOn(g.ground.marks as NonNullable<Ground["marks"]>, "prepare");
    for (const now of [1016, 1032, 1048]) {
      const before = { prepared: prepared.n, host: g.host.asked, marks: marks.mock.calls.length };
      const f = g.frame(() => o.renderOver(later(rest, now), now));
      expect(f.passes).toEqual(["pass over"]);
      expect(f.into).toEqual(["swap"]);
      expect(f.submits).toBe(1);
      expect(f.log.filter((l) => l.startsWith("pipeline"))).toEqual(["pipeline kept/lay", "pipeline over/top"]);
      expect(prepared.n, "no kind's prepare").toBe(before.prepared);
      expect(g.host.asked, "no host's prepare").toBe(before.host);
      expect(marks.mock.calls.length, "no marks laid").toBe(before.marks);
      expect(overWord(f.result)).toEqual({ beneath: "used", drawn: 1 });
      expect(f.result?.kinds, "the stats of the picture beneath").toEqual({ sheet: 1 });
      expect(g.top.frames.at(-1)?.now).toBe(now);
    }
    // …after a kept frame and after a held frame too: the texture holds what they presented
    o.renderKept(later(rest, 1100), 1100);
    expect(overWord(o.renderOver(later(rest, 1116), 1116))?.beneath).toBe("used");
    g.ground.render(held);
    expect(overWord(o.renderOver(later(held, 2016), 2016))?.beneath).toBe("used");
    marks.mockRestore();
  });

  it("…refused, nothing submitted, whenever the texture may not hold the frame beneath: before a frame drew into it, after one drawn without it, another picture, a new size, a capture, a quarantine, no over pass to ask", async () => {
    const g = await groundOf();
    const o = overOf(g.ground);
    const seat: SeatSeen = { name: "top", pass: g.top.pass, rests: false };
    o.overs.push(seat);
    const refused = (why: string, inputs: GroundFrameInputs): void => {
      const f = g.frame(() => o.renderOver(inputs, 1));
      expect(f.result, why).toBeUndefined();
      expect(f.submits, why).toBe(0);
    };
    refused("no frame drawn yet", later(rest, 1));
    g.ground.render(rest);
    refused("another picture (its own camera)", { ...rest, view: { ...VIEW, camX: 0 } });
    // a frame drawn WITHOUT the texture (the seat rests): the texture no longer holds what is on screen
    seat.rests = true;
    g.ground.render(rest);
    seat.rests = false;
    refused("a frame drawn without it since", later(rest, 1));
    g.ground.render(rest);
    expect(o.renderOver(later(rest, 2), 2)?.over?.beneath).toBe("used");
    await g.ground.capture(rest, { scale: 0.5, marks: false });
    refused("a capture since (it prepared the root again)", later(rest, 3));
    g.ground.render(rest);
    g.ground.quarantine("sheet");
    refused("a quarantine since", later(rest, 4));
    g.ground.render(rest);
    g.size.w = 2000;
    refused("the canvas resized", later(rest, 5));
    g.ground.render(rest);
    o.overs.length = 0;
    refused("no over pass to ask", later(rest, 6));
  });

  it("THE TEXTURE: made by the first frame that asks an over pass — `over/beneath`, the canvas's size and format — let go once none has drawn for the idle time, at a new size, when none stands, with the ground; nothing leaks", async () => {
    const g = await groundOf();
    const o = overOf(g.ground);
    const seat: SeatSeen = { name: "top", pass: g.top.pass, rests: false };
    g.ground.render(rest);
    expect(beneathTextures(g.made), "none before an over pass").toEqual([]);
    expect(o.over().bytes).toBe(0);
    expect(o.overIdleAt()).toBe(Number.POSITIVE_INFINITY);
    o.overs.push(seat);
    g.ground.render(later(rest, 1000));
    const [first] = beneathTextures(g.made);
    expect(first).toMatchObject({ size: [2400, 1600], format: "bgra8unorm", usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, destroyed: false });
    expect(o.over()).toEqual({ made: 1, bytes: 2400 * 1600 * 4 });
    o.renderOver(later(rest, 1100), 1100);
    expect(o.overIdleAt(), "its let-go: the last frame an over pass drew + the idle time").toBe(1100 + LAYER_IDLE_MS);
    // a frame in which it answers 0 draws into the texture, but no over pass drew: the let-go stands
    g.top.answer = 0;
    g.ground.render(later(rest, 1200));
    expect(o.overIdleAt()).toBe(1100 + LAYER_IDLE_MS);
    o.idleOver(1100 + LAYER_IDLE_MS - 1);
    expect(first?.destroyed).toBe(false);
    o.idleOver(1100 + LAYER_IDLE_MS);
    expect(first?.destroyed, "let go after the idle time").toBe(true);
    expect(o.over().bytes).toBe(0);
    expect(o.overIdleAt()).toBe(Number.POSITIVE_INFINITY);
    // made again by the next frame that asks it
    seat.rests = false;
    g.top.answer = 1;
    g.ground.render(later(rest, 9000));
    const second = beneathTextures(g.made)[1];
    expect(second?.destroyed).toBe(false);
    // the canvas resized: the frame at the new size lets the old texture go at once and draws into one its size
    g.size.w = 1800;
    g.size.h = 1200;
    g.ground.render(later(rest, 9100));
    expect(second?.destroyed, "let go at a size change").toBe(true);
    const third = beneathTextures(g.made)[2];
    expect(third?.size).toEqual([1800, 1200]);
    // the last over pass gone: let go at the next word, whatever the time
    o.overs.length = 0;
    o.idleOver(9101);
    expect(third?.destroyed, "let go when none stands").toBe(true);
    o.overs.push(seat);
    g.ground.render(later(rest, 9200));
    const fourth = beneathTextures(g.made)[3];
    g.ground.dispose();
    expect(fourth?.destroyed, "let go with the ground").toBe(true);
    // NOTHING LEAKS: every texture made was let go
    expect(beneathTextures(g.made).every((m) => m.destroyed)).toBe(true);
  });

  it("THE WATCH: a throw in `prepare` (its own pass left open), in `draw`, a GPU error raised in its own pass — each the boundary's `host`, under its name; the frame goes on, the texture laid, one submit, nothing left open", async () => {
    const g = await groundOf();
    g.ground.render(rest);   // (a ground's first frame runs the mat's wind once: the rows below read a frame after it)
    const o = overOf(g.ground);
    o.overs.push({ name: "top", pass: g.top.pass, rests: false });
    g.top.throws = "prepare";
    const a = g.frame(() => g.ground.render(rest));
    expect(g.threw).toEqual(["host top prepare: top: its prepare throws on purpose"]);
    expect(a.submits).toBe(1);
    expect(a.passes).toEqual(["pass ground", "pass top/own", "pass over"]);
    expect(a.log.some((l) => l.startsWith("pipeline over/top")), "drawn nothing more this frame").toBe(false);
    g.top.throws = "draw";
    const b = g.frame(() => g.ground.render(rest));
    expect(g.threw.at(-1)).toBe("host top draw: top: its draw throws on purpose");
    expect(b.submits).toBe(1);
    g.top.throws = "gpu";
    g.ground.render(rest);
    await new Promise((r) => setTimeout(r, 0));
    expect(g.threw.at(-1)).toBe("host top prepare: a GPU error in its own scope — GPUValidationError: Error while parsing WGSL: unresolved value 'nothing_declares_this'");
    expect(g.fake.uncaptured).toEqual([]);
    expect(g.log.filter((l) => l.startsWith("invalid:"))).toEqual([]);
    expect(g.threw.filter((t) => !t.startsWith("host top"))).toEqual([]);
  });
});
