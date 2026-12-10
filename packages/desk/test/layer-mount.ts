// A DESK LAYER as a host mounts it, in Node, over object types of a test's own (M24 LT1 — the objects package's `desk-mount.ts`,
// whose desk is the six reference kinds, made generic: the desk's own units may not name them): the layer on a fake device whose
// passes log what they are told, over an engine with `objects` and a document open, the engine's frame gate handed in — and
// stepped as the SLEEPING loop steps it (a step, then `nextStep`).

import { createCanvasEngine, Viewport, type WidgetType } from "@ice/core";
import { vi } from "vitest";
import { deskLayer, type DeskLayerHandle } from "../src/host/layer";
import type { Lent } from "../src/kit/services";
import { type Palette, themeFrom } from "../src/theme";
import type { TrayOptions } from "../src/tray/drawer";
import { type FakeGpu, fakeDevice, installGpuFlags } from "./fake-gpu";
import { fakePage } from "./fake-page";

const PALETTE: Palette = { canvasBg: { token: "--bg", css: "#101010" }, select: { token: "--sel", css: "#3080ff" } };

export interface LayerMount {
  readonly ce: ReturnType<typeof createCanvasEngine>;
  readonly handle: DeskLayerHandle;
  /** Every render pass the device began (`pass <label>`) and what it was told. */
  readonly log: string[];
  /** The fake device: what reached its queue, the errors no scope caught. */
  readonly gpu: FakeGpu;
  /** One step as the sleeping loop takes it; true when the gate then says sleep. */
  step(): boolean;
  /** Steps until the gate says sleep; how many it took (`cap + 1`: it never did). */
  toSleep(cap?: number): number;
  dispose(): void;
}

/** A mount's own device and moment (petition I63's units): the device's loss, a shader it refuses, a word to the handle before its boot. */
export interface MountOptions {
  /** The device's `lost` — a test resolves it to lose the device (absent: never lost). */
  readonly lost?: Promise<GPUDeviceLostInfo>;
  /** A shader the device refuses (fake-gpu.ts `FakeDeviceOptions.refuse`). */
  readonly refuse?: (code: string) => string | undefined;
  /** Told the handle as the layer is made, before its device and its passes arrive. */
  readonly mounted?: (handle: DeskLayerHandle) => void;
  /** The device tells the layer the errors no scope caught (its `uncapturederror` listeners — the layer's `degraded`); absent, nobody hears them. */
  readonly uncaptured?: boolean;
  /** The drawer as the host sets it at the mount (`deskLayer({ tray })` — petition I21's foot, I64's board); absent, the layer's own. */
  readonly tray?: TrayOptions;
  /** More services the host lends (`deskLayer({ services })` — I64's names raster, a Node host's own). */
  readonly services?: readonly Lent[];
  /** The layer keeps its memory ledger from the boot (`deskLayer({ gpuLedger: true })`). */
  readonly gpuLedger?: boolean;
}

export async function mountLayer(objects: readonly WidgetType[], view: { readonly w: number; readonly h: number; readonly dpr: number } = { w: 1200, h: 800, dpr: 1 }, opts: MountOptions = {}): Promise<LayerMount> {
  const undo: (() => void)[] = [installGpuFlags()];
  const log: string[] = [];
  const fake = fakeDevice(log, opts.refuse !== undefined ? { refuse: opts.refuse } : {});
  const { device } = fake;
  Object.assign(device, { ...(opts.uncaptured === true ? {} : { addEventListener: () => {} }), lost: opts.lost ?? new Promise(() => {}), destroy: () => {} });
  const adapter = { features: new Set<string>(), requestDevice: async () => device };
  const gpu = { requestAdapter: async () => adapter, getPreferredCanvasFormat: () => "bgra8unorm" } as unknown as GPU;
  const context = { configure: () => {}, unconfigure: () => {}, getCurrentTexture: () => ({ createView: () => ({ label: "swap" }), width: 1, height: 1 }) };
  const canvas = { style: {}, width: 1, height: 1, clientWidth: 1, clientHeight: 1, getContext: () => context, remove: () => {} };
  const page = fakePage();
  const doc = page.container.ownerDocument as unknown as { createElement(tag: string): unknown };
  const element = doc.createElement.bind(doc);
  doc.createElement = (tag: string) => (tag === "canvas" ? canvas : element(tag));
  vi.stubGlobal("navigator", { gpu });
  undo.push(() => vi.unstubAllGlobals());
  const ce = createCanvasEngine({ widgets: [...objects] });
  ce.docs.create();
  ce.world.setResource(Viewport, { w: view.w, h: view.h, dpr: view.dpr });
  // the wind STILL (a camera move is a touch, and under the default `idle` ambient a touch blows the wind for its window — every step
  // a frame — as the rigs hold it still): only the kinds' own motion and their wakes draw
  const handle = deskLayer({ gpu, theme: themeFrom("light", PALETTE), palette: PALETTE, objects: [...objects], docs: ce.docs, ambient: "still", ...(opts.tray !== undefined ? { tray: opts.tray } : {}), ...(opts.services !== undefined ? { services: opts.services } : {}), ...(opts.gpuLedger === true ? { gpuLedger: true } : {}) })({
    host: { container: page.container as unknown as HTMLElement }, world: ce.world, frame: ce.engine.frame, catalog: ce.catalog,
    framePick: ce.stack.framePick, navGeometry: ce.stack.navGeometry, heldPose: ce.stack.heldPose, trayPose: ce.stack.trayPose, spatial: ce.stack.index,
  });
  undo.push(ce.engine.registerReflector(handle.reflector));
  opts.mounted?.(handle);
  for (let i = 0; i < 100 && handle.status().state === "pending"; i++) await new Promise((r) => setTimeout(r, 5));
  const step = (): boolean => {
    ce.engine.step(performance.now());
    const t = performance.now();
    return ce.engine.frame.nextStep(t) > t;
  };
  return {
    ce, handle, log, gpu: fake, step,
    toSleep(cap = 400) { for (let n = 1; n <= cap; n++) if (step()) return n; return cap + 1; },
    dispose() { handle.dispose(); ce.dispose(); for (const u of undo.splice(0).reverse()) u(); },
  };
}
